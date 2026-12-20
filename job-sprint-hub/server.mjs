import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  connectDb,
  getCollections,
  getConfig,
  ensureDailyLog,
  getTodayKey,
  normDedupeKey,
  MONGODB_URI,
  MONGODB_DB,
} from './src/store.mjs';
import { refreshJobs } from './src/aggregator.mjs';
import { scoreJob, generateOutreachMessage } from './src/scorer.mjs';
import { PREP_ITEMS } from './src/prepPlan.mjs';
import { getPortalLinks } from './src/portalLinks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const CV_DIR = path.resolve(__dirname, '..', 'ATS Friendly');
const PORT = Number(process.env.PORT || 4747);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
};

const APPLIED_STATUSES = new Set(['applied', 'interviewing', 'offer']);

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2_000_000) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function calcSprintDay() {
  const todayKey = getTodayKey();
  const start = new Date('2026-12-16T00:00:00Z');
  const today = new Date(`${todayKey}T00:00:00Z`);
  const diffDays = Math.floor((today - start) / 86400000) + 1;
  const deadline = new Date('2026-12-31T00:00:00Z');
  const daysLeft = Math.max(0, Math.ceil((deadline - today) / 86400000));
  return {
    todayKey,
    sprintDay: Math.max(1, Math.min(14, diffDays)),
    daysLeft,
  };
}

async function buildDashboardPayload() {
  const { jobs: jobsCol, prep: prepCol } = await getCollections();
  const cfg = await getConfig();
  const { todayKey, sprintDay, daysLeft } = calcSprintDay();
  const todayLog = await ensureDailyLog(todayKey);

  const [allJobs, prepDocs] = await Promise.all([
    jobsCol
      .find({}, { projection: { _id: 0 } })
      .sort({ eligible: -1, score: -1, publishedAt: -1 })
      .toArray(),
    prepCol.find({}, { projection: { _id: 0 } }).toArray(),
  ]);

  const prepMap = new Map(prepDocs.map((d) => [d.id, d]));
  const prepWithProgress = PREP_ITEMS.map((item) => {
    const saved = prepMap.get(item.id) || {};
    return {
      ...item,
      status: saved.status || 'pending',
      notes: saved.notes || '',
      updatedAt: saved.updatedAt || null,
    };
  });

  const dailyQueue = allJobs
    .filter(
      (j) =>
        j.eligible &&
        j.score >= cfg.settings.minScoreThreshold &&
        !j.applied &&
        !['skipped', 'rejected'].includes(j.status)
    )
    .slice(0, 20);

  const pipelineCounts = allJobs.reduce(
    (acc, j) => {
      acc[j.status || 'new'] = (acc[j.status || 'new'] || 0) + 1;
      if (j.applied) acc.totalApplied += 1;
      else acc.totalNotApplied += 1;
      return acc;
    },
    { totalApplied: 0, totalNotApplied: 0 }
  );

  return {
    dbInfo: {
      connected: true,
      database: MONGODB_DB,
      uri: MONGODB_URI,
    },
    sprint: { todayKey, sprintDay, daysLeft },
    settings: cfg.settings,
    todayLog,
    lastRefreshAt: cfg.lastRefreshAt,
    lastRefreshSummary: cfg.lastRefreshSummary,
    dailyQueue,
    jobs: allJobs,
    pipelineCounts,
    prepItems: prepWithProgress,
    revisionQueue: prepWithProgress.filter((p) => p.status === 'needs_revision'),
    portalLinks: getPortalLinks(),
    customCompanies: cfg.customCompanies,
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = url.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      const { db, jobs } = await getCollections();
      await db.command({ ping: 1 });
      const totalJobs = await jobs.countDocuments();
      const appliedJobs = await jobs.countDocuments({ applied: true });
      return sendJson(res, 200, { ok: true, database: MONGODB_DB, totalJobs, appliedJobs });
    }

    if (pathname === '/api/dashboard' && req.method === 'GET') {
      return sendJson(res, 200, await buildDashboardPayload());
    }

    if (pathname === '/api/jobs/refresh' && req.method === 'POST') {
      const summary = await refreshJobs();
      return sendJson(res, 200, { ok: true, summary, dashboard: await buildDashboardPayload() });
    }

    if (pathname === '/api/jobs/analyze-jd' && req.method === 'POST') {
      const body = await readBody(req);
      const {
        title = '',
        company = '',
        location = 'Remote',
        url: applyUrl = '',
        description = '',
        save = false,
        status = 'saved',
      } = body;
      if (!title.trim() || !description.trim()) {
        return sendJson(res, 400, { error: 'Title and Job Description are required.' });
      }
      const scored = scoreJob({ title, company, location, description });
      const jobStub = { title, company, location, description };
      const outreachDraft = generateOutreachMessage(jobStub, scored.recommendedCv);

      let savedJob = null;
      if (save) {
        const { jobs: jobsCol, logs: logsCol } = await getCollections();
        const todayKey = getTodayKey();
        await ensureDailyLog(todayKey);
        const nowIso = new Date().toISOString();
        const isApplied = APPLIED_STATUSES.has(status);
        const id = crypto
          .createHash('sha1')
          .update(`manual:${company}:${title}:${Date.now()}`)
          .digest('hex')
          .slice(0, 14);

        savedJob = {
          id,
          dedupeKey: normDedupeKey(company || 'Direct Portal', title),
          source: 'Manual / Portal',
          title: title.trim(),
          company: (company || 'Direct Portal').trim(),
          location: (location || 'Remote').trim(),
          salary: '',
          tags: ['Manual Import'],
          url: applyUrl.trim() || '#',
          publishedAt: nowIso,
          description: scored.cleanSnippet,
          fullDescription: description.slice(0, 4000),
          score: scored.score,
          matchedSignals: scored.matched,
          penalties: scored.penalties,
          eligible: scored.eligibility.eligible,
          eligibilityTag: scored.eligibility.tag,
          recommendedCv: scored.recommendedCv,
          outreachDraft,
          status,
          applied: isApplied,
          appliedAt: isApplied ? nowIso : null,
          appliedCv: isApplied ? scored.recommendedCv.file : null,
          outreachSent: false,
          outreachSentAt: null,
          notes: '',
          firstSeenDate: todayKey,
          lastSeenDate: todayKey,
          updatedAt: nowIso,
        };

        await jobsCol.insertOne({ ...savedJob });
        if (isApplied) {
          await logsCol.updateOne({ dateKey: todayKey }, { $inc: { appliedCount: 1 } });
        }
      }

      return sendJson(res, 200, {
        analysis: { ...scored, outreachDraft },
        savedJob,
      });
    }

    if (pathname.startsWith('/api/jobs/') && req.method === 'PATCH') {
      const id = pathname.slice('/api/jobs/'.length);
      const body = await readBody(req);
      const { jobs: jobsCol, logs: logsCol } = await getCollections();

      const prev = await jobsCol.findOne({ id }, { projection: { _id: 0 } });
      if (!prev) return sendJson(res, 404, { error: 'Job not found' });

      const todayKey = getTodayKey();
      await ensureDailyLog(todayKey);
      const nowIso = new Date().toISOString();
      const updates = { updatedAt: nowIso };
      const logInc = {};

      let nextStatus = body.status || prev.status;
      let nextApplied = typeof body.applied === 'boolean' ? body.applied : prev.applied;

      // Keep boolean `applied` and `status` synchronized cleanly
      if (typeof body.applied === 'boolean' && !body.status) {
        if (body.applied && !APPLIED_STATUSES.has(nextStatus)) {
          nextStatus = 'applied';
        } else if (!body.applied && nextStatus === 'applied') {
          nextStatus = 'saved';
        }
      } else if (body.status && typeof body.applied !== 'boolean') {
        if (APPLIED_STATUSES.has(body.status)) nextApplied = true;
        else if (['new', 'saved', 'skipped'].includes(body.status)) nextApplied = false;
      }

      if (nextApplied !== prev.applied) {
        updates.applied = nextApplied;
        if (nextApplied) {
          updates.appliedAt = prev.appliedAt || nowIso;
          updates.appliedCv = body.appliedCv || prev.appliedCv || prev.recommendedCv?.file || null;
          logInc.appliedCount = 1;
        } else {
          updates.appliedAt = null;
          if (prev.appliedAt && prev.appliedAt.slice(0, 10) === todayKey) {
            logInc.appliedCount = -1;
          }
        }
      }

      if (nextStatus !== prev.status) {
        updates.status = nextStatus;
      }
      if (typeof body.notes === 'string') {
        updates.notes = body.notes;
      }
      if (typeof body.outreachSent === 'boolean' && body.outreachSent !== prev.outreachSent) {
        updates.outreachSent = body.outreachSent;
        updates.outreachSentAt = body.outreachSent ? nowIso : null;
        logInc.outreachCount = body.outreachSent ? 1 : -1;
      }

      await jobsCol.updateOne({ id }, { $set: updates });
      if (Object.keys(logInc).length > 0) {
        await logsCol.updateOne({ dateKey: todayKey }, { $inc: logInc });
        // Clamp daily counters >= 0
        await logsCol.updateOne(
          { dateKey: todayKey, appliedCount: { $lt: 0 } },
          { $set: { appliedCount: 0 } }
        );
        await logsCol.updateOne(
          { dateKey: todayKey, outreachCount: { $lt: 0 } },
          { $set: { outreachCount: 0 } }
        );
      }

      const [updatedJob, updatedLog] = await Promise.all([
        jobsCol.findOne({ id }, { projection: { _id: 0 } }),
        logsCol.findOne({ dateKey: todayKey }, { projection: { _id: 0 } }),
      ]);
      return sendJson(res, 200, { job: updatedJob, todayLog: updatedLog });
    }

    if (pathname.startsWith('/api/prep/') && req.method === 'PATCH') {
      const id = pathname.slice('/api/prep/'.length);
      const item = PREP_ITEMS.find((p) => p.id === id);
      if (!item) return sendJson(res, 404, { error: 'Prep item not found' });

      const body = await readBody(req);
      const { prep: prepCol, logs: logsCol } = await getCollections();
      const prev = (await prepCol.findOne({ id }, { projection: { _id: 0 } })) || {
        status: 'pending',
        notes: '',
      };

      const nextStatus = body.status || prev.status;
      const todayKey = getTodayKey();
      await ensureDailyLog(todayKey);

      if (nextStatus === 'done' && prev.status !== 'done') {
        const inc = {};
        if (item.category === 'Coding') inc.codingDone = 1;
        else if (item.category === 'System Design') inc.systemDesignDone = 1;
        else if (item.category === 'Leadership') inc.behavioralDone = 1;
        if (prev.status === 'needs_revision') inc.revisionDone = 1;
        if (Object.keys(inc).length) {
          await logsCol.updateOne({ dateKey: todayKey }, { $inc: inc });
        }
      }

      const nextDoc = {
        id,
        day: item.day,
        category: item.category,
        status: nextStatus,
        notes: typeof body.notes === 'string' ? body.notes : prev.notes || '',
        updatedAt: new Date().toISOString(),
      };
      await prepCol.updateOne({ id }, { $set: nextDoc }, { upsert: true });

      const updatedLog = await logsCol.findOne({ dateKey: todayKey }, { projection: { _id: 0 } });
      return sendJson(res, 200, { id, progress: nextDoc, todayLog: updatedLog });
    }

    if (pathname === '/api/settings' && req.method === 'PATCH') {
      const body = await readBody(req);
      const { meta } = await getCollections();
      const cfg = await getConfig();
      const nextSettings = { ...cfg.settings };
      for (const k of [
        'dailyApplyTarget',
        'dailyOutreachTarget',
        'dailyCodingTarget',
        'dailySystemDesignTarget',
        'dailyBehavioralTarget',
        'minScoreThreshold',
      ]) {
        if (body[k] !== undefined && Number.isFinite(Number(body[k]))) {
          nextSettings[k] = Math.max(1, Number(body[k]));
        }
      }
      await meta.updateOne({ _id: 'config' }, { $set: { settings: nextSettings } }, { upsert: true });
      return sendJson(res, 200, { settings: nextSettings });
    }

    if (pathname === '/api/companies' && req.method === 'POST') {
      const body = await readBody(req);
      const { provider, slug, name } = body;
      if (!['greenhouse', 'lever'].includes(provider) || !slug) {
        return sendJson(res, 400, { error: 'Valid provider (greenhouse/lever) and slug required.' });
      }
      const { meta } = await getCollections();
      const cfg = await getConfig();
      const cleanSlug = slug.trim().toLowerCase();
      const companies = [...cfg.customCompanies];
      if (!companies.some((c) => c.provider === provider && c.slug === cleanSlug)) {
        companies.push({ provider, slug: cleanSlug, name: (name || cleanSlug).trim() });
        await meta.updateOne({ _id: 'config' }, { $set: { customCompanies: companies } }, { upsert: true });
      }
      return sendJson(res, 200, { customCompanies: companies });
    }

    if (pathname.startsWith('/api/companies/') && req.method === 'DELETE') {
      const slug = decodeURIComponent(pathname.slice('/api/companies/'.length));
      const { meta } = await getCollections();
      const cfg = await getConfig();
      const companies = cfg.customCompanies.filter((c) => c.slug !== slug);
      await meta.updateOne({ _id: 'config' }, { $set: { customCompanies: companies } }, { upsert: true });
      return sendJson(res, 200, { customCompanies: companies });
    }

    if (pathname.startsWith('/api/cv/') && req.method === 'GET') {
      const file = path.basename(decodeURIComponent(pathname.slice('/api/cv/'.length)));
      const fullPath = path.resolve(CV_DIR, file);
      if (!fullPath.startsWith(CV_DIR) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        return res.end('CV not found');
      }
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      return fs.createReadStream(fullPath).pipe(res);
    }

    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safePath = path.resolve(PUBLIC_DIR, rel);
    if (!safePath.startsWith(PUBLIC_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(safePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(safePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Server error' });
  }
});

async function ensureDailyFreshness() {
  try {
    const { jobs: jobsCol } = await getCollections();
    const cfg = await getConfig();
    const todayKey = getTodayKey();
    const lastKey = cfg.lastRefreshAt
      ? new Date(new Date(cfg.lastRefreshAt).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : null;
    const count = await jobsCol.countDocuments();
    if (lastKey !== todayKey || count === 0) {
      console.log(`[JobSprint] Refreshing live feeds into MongoDB (${MONGODB_DB}) for ${todayKey}...`);
      const summary = await refreshJobs();
      console.log('[JobSprint] Refresh complete:', summary);
    }
  } catch (e) {
    console.error('[JobSprint] Auto-refresh error:', e.message);
  }
}

await connectDb();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Job Sprint Hub running at http://localhost:${PORT} (MongoDB: ${MONGODB_DB})`);
  ensureDailyFreshness();
  setInterval(ensureDailyFreshness, 60 * 60 * 1000);
});
