import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_STATE_PATH = path.join(__dirname, '..', 'data', 'sprint-state.json');

export const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
export const MONGODB_DB = process.env.MONGODB_DB || 'shashank_job_sprint';

export function getTodayKey() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export const DEFAULT_SETTINGS = {
  dailyApplyTarget: 15,
  dailyOutreachTarget: 5,
  dailyCodingTarget: 2,
  dailySystemDesignTarget: 1,
  dailyBehavioralTarget: 1,
  deadlineDate: '2026-12-31',
  availableFrom: '2027-01-01',
  minScoreThreshold: 42,
};

export const DEFAULT_COMPANIES = [
  { provider: 'lever', slug: 'cred', name: 'CRED' },
  { provider: 'greenhouse', slug: 'gitlab', name: 'GitLab' },
];

let client = null;
let db = null;

export function normDedupeKey(company, title) {
  return `${String(company || '').toLowerCase().replace(/[^a-z0-9]+/g, '')}::${String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
}

export async function connectDb() {
  if (db) return db;
  client = new MongoClient(MONGODB_URI);
  await client.connect();
  db = client.db(MONGODB_DB);

  const jobs = db.collection('jobs');
  const prep = db.collection('prep_progress');
  const logs = db.collection('daily_logs');
  const meta = db.collection('app_meta');

  await Promise.all([
    jobs.createIndex({ id: 1 }, { unique: true }),
    jobs.createIndex({ dedupeKey: 1 }),
    jobs.createIndex({ applied: 1, status: 1, eligible: 1, score: -1 }),
    prep.createIndex({ id: 1 }, { unique: true }),
    logs.createIndex({ dateKey: 1 }, { unique: true }),
  ]);

  // Ensure config doc exists
  const existingCfg = await meta.findOne({ _id: 'config' });
  if (!existingCfg) {
    await meta.insertOne({
      _id: 'config',
      settings: { ...DEFAULT_SETTINGS },
      customCompanies: [...DEFAULT_COMPANIES],
      lastRefreshAt: null,
      lastRefreshSummary: null,
    });
  }

  await migrateLegacyJsonIfNeeded(db);
  return db;
}

export async function closeDb() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

export async function getCollections() {
  const database = await connectDb();
  return {
    db: database,
    jobs: database.collection('jobs'),
    prep: database.collection('prep_progress'),
    logs: database.collection('daily_logs'),
    meta: database.collection('app_meta'),
  };
}

async function migrateLegacyJsonIfNeeded(database) {
  const jobsCol = database.collection('jobs');
  const existingCount = await jobsCol.countDocuments();
  if (existingCount > 0 || !fs.existsSync(LEGACY_STATE_PATH)) return;

  try {
    const raw = JSON.parse(fs.readFileSync(LEGACY_STATE_PATH, 'utf8'));
    if (Array.isArray(raw.jobs) && raw.jobs.length > 0) {
      const ops = raw.jobs.map((j) => {
        const applied = ['applied', 'interviewing', 'offer'].includes(j.status) || Boolean(j.applied);
        return {
          updateOne: {
            filter: { id: j.id },
            update: {
              $setOnInsert: {
                ...j,
                applied,
                appliedCv: j.appliedCv || (applied ? j.recommendedCv?.file || null : null),
                dedupeKey: j.dedupeKey || normDedupeKey(j.company, j.title),
                updatedAt: new Date().toISOString(),
              },
            },
            upsert: true,
          },
        };
      });
      await jobsCol.bulkWrite(ops, { ordered: false });
    }

    if (raw.prepProgress && typeof raw.prepProgress === 'object') {
      const prepOps = Object.entries(raw.prepProgress).map(([id, p]) => ({
        updateOne: {
          filter: { id },
          update: { $setOnInsert: { id, ...p } },
          upsert: true,
        },
      }));
      if (prepOps.length) await database.collection('prep_progress').bulkWrite(prepOps, { ordered: false });
    }

    if (raw.dailyLogs && typeof raw.dailyLogs === 'object') {
      const logOps = Object.entries(raw.dailyLogs).map(([dateKey, l]) => ({
        updateOne: {
          filter: { dateKey },
          update: { $setOnInsert: { dateKey, ...l } },
          upsert: true,
        },
      }));
      if (logOps.length) await database.collection('daily_logs').bulkWrite(logOps, { ordered: false });
    }

    await database.collection('app_meta').updateOne(
      { _id: 'config' },
      {
        $set: {
          settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
          customCompanies: Array.isArray(raw.customCompanies) ? raw.customCompanies : DEFAULT_COMPANIES,
          lastRefreshAt: raw.lastRefreshAt || null,
          lastRefreshSummary: raw.lastRefreshSummary || null,
        },
      },
      { upsert: true }
    );
    console.log(`[MongoStore] Migrated ${raw.jobs?.length || 0} jobs from sprint-state.json into ${MONGODB_DB}`);
  } catch (err) {
    console.error('[MongoStore] Legacy migration skipped:', err.message);
  }
}

export async function getConfig() {
  const { meta } = await getCollections();
  const doc = await meta.findOne({ _id: 'config' });
  return {
    settings: { ...DEFAULT_SETTINGS, ...(doc?.settings || {}) },
    customCompanies: Array.isArray(doc?.customCompanies) ? doc.customCompanies : [...DEFAULT_COMPANIES],
    lastRefreshAt: doc?.lastRefreshAt || null,
    lastRefreshSummary: doc?.lastRefreshSummary || null,
  };
}

export async function ensureDailyLog(dateKey = getTodayKey()) {
  const { logs } = await getCollections();
  await logs.updateOne(
    { dateKey },
    {
      $setOnInsert: {
        dateKey,
        appliedCount: 0,
        outreachCount: 0,
        codingDone: 0,
        systemDesignDone: 0,
        behavioralDone: 0,
        revisionDone: 0,
      },
    },
    { upsert: true }
  );
  return logs.findOne({ dateKey }, { projection: { _id: 0 } });
}
