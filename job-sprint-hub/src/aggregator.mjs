import crypto from 'node:crypto';
import { scoreJob, stripHtml, generateOutreachMessage } from './scorer.mjs';
import { getCollections, getConfig, getTodayKey, normDedupeKey } from './store.mjs';

const FETCH_OPTS = {
  headers: { 'User-Agent': 'ShashankJobSprintHub/1.0 (+local-career-dashboard)' },
};

async function fetchText(url, timeoutMs = 12000) {
  const res = await fetch(url, { ...FETCH_OPTS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchJson(url, timeoutMs = 12000) {
  return JSON.parse(await fetchText(url, timeoutMs));
}

function makeId(source, rawKey) {
  return crypto.createHash('sha1').update(`${source}:${rawKey}`).digest('hex').slice(0, 14);
}

function normalizeJob(raw) {
  const scored = scoreJob(raw);
  return {
    id: makeId(raw.source, raw.externalId || raw.url || `${raw.company}-${raw.title}`),
    dedupeKey: normDedupeKey(raw.company, raw.title),
    source: raw.source,
    title: (raw.title || '').trim(),
    company: (raw.company || 'Unknown').trim(),
    location: (raw.location || 'Remote').trim(),
    salary: raw.salary || '',
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 10) : [],
    url: raw.url,
    publishedAt: raw.publishedAt || new Date().toISOString(),
    description: scored.cleanSnippet,
    fullDescription: stripHtml(raw.description || '').slice(0, 4000),
    score: scored.score,
    matchedSignals: scored.matched,
    penalties: scored.penalties,
    eligible: scored.eligibility.eligible,
    eligibilityTag: scored.eligibility.tag,
    recommendedCv: scored.recommendedCv,
    outreachDraft: generateOutreachMessage(raw, scored.recommendedCv),
  };
}

function parseRssItems(xml, sourceLabel) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const tagVal = (block, tag) => {
    const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    if (!m) return '';
    return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
  };

  return items.map((block) => {
    const fullTitle = stripHtml(tagVal(block, 'title'));
    const colonIdx = fullTitle.indexOf(':');
    const company = colonIdx > 0 ? fullTitle.slice(0, colonIdx).trim() : 'WeWorkRemotely Company';
    const title = colonIdx > 0 ? fullTitle.slice(colonIdx + 1).trim() : fullTitle;
    const region = stripHtml(tagVal(block, 'region')) || 'Anywhere in the World';
    const link = stripHtml(tagVal(block, 'link')) || stripHtml(tagVal(block, 'guid'));
    const pubDate = tagVal(block, 'pubDate');
    const desc = tagVal(block, 'description');

    return {
      source: sourceLabel,
      externalId: link,
      title,
      company,
      location: region,
      url: link,
      publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
      tags: [sourceLabel],
      description: desc,
    };
  });
}

async function fetchRemotive() {
  const data = await fetchJson('https://remotive.com/api/remote-jobs?category=software-dev&limit=60');
  return (data.jobs || []).map((j) => ({
    source: 'Remotive',
    externalId: String(j.id),
    title: j.title,
    company: j.company_name,
    location: j.candidate_required_location || 'Worldwide',
    salary: j.salary || '',
    tags: j.tags || [],
    url: j.url,
    publishedAt: j.publication_date,
    description: j.description,
  }));
}

async function fetchRemoteOK() {
  const data = await fetchJson('https://remoteok.com/api');
  return (Array.isArray(data) ? data.slice(1) : []).map((j) => ({
    source: 'RemoteOK',
    externalId: String(j.id || j.slug),
    title: j.position,
    company: j.company,
    location: j.location || 'Worldwide',
    salary: j.salary_min && j.salary_max ? `$${j.salary_min}–$${j.salary_max}` : '',
    tags: j.tags || [],
    url: j.apply_url || j.url,
    publishedAt: j.date || new Date().toISOString(),
    description: j.description || '',
  }));
}

async function fetchHimalayas() {
  const all = [];
  let cursor = '';
  for (let i = 0; i < 3; i++) {
    const url = 'https://himalayas.app/jobs/api?limit=50' + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const data = await fetchJson(url);
    all.push(...(data.jobs || []));
    cursor = data.nextCursor || '';
    if (!cursor) break;
  }
  return all.map((j) => ({
    source: 'Himalayas',
    externalId: j.guid || j.applicationLink,
    title: j.title,
    company: j.companyName,
    location:
      Array.isArray(j.locationRestrictions) && j.locationRestrictions.length
        ? j.locationRestrictions.join(', ')
        : 'Worldwide',
    salary:
      j.minSalary && j.maxSalary ? `${j.currency || '$'}${j.minSalary}–${j.maxSalary} ${j.salaryPeriod || ''}`.trim() : '',
    tags: [...(j.categories || []), ...(j.seniority || [])],
    url: j.applicationLink || j.guid,
    publishedAt: j.pubDate ? new Date(j.pubDate * 1000).toISOString() : new Date().toISOString(),
    description: `${j.excerpt || ''} ${j.description || ''}`,
  }));
}

async function fetchJobicy() {
  const data = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=50&industry=dev');
  return (data.jobs || []).map((j) => ({
    source: 'Jobicy',
    externalId: String(j.id),
    title: j.jobTitle,
    company: j.companyName,
    location: j.jobGeo || 'Anywhere',
    salary: j.salaryMin && j.salaryMax ? `${j.salaryCurrency || '$'}${j.salaryMin}–${j.salaryMax}` : '',
    tags: [j.jobLevel, ...(j.jobIndustry || [])].filter(Boolean),
    url: j.url,
    publishedAt: j.pubDate || new Date().toISOString(),
    description: `${j.jobExcerpt || ''} ${j.jobDescription || ''}`,
  }));
}

async function fetchWeWorkRemotely() {
  const [be, fsXml] = await Promise.all([
    fetchText('https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss'),
    fetchText('https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss'),
  ]);
  return [
    ...parseRssItems(be, 'WeWorkRemotely-BE'),
    ...parseRssItems(fsXml, 'WeWorkRemotely-FS'),
  ];
}

async function fetchArbeitnow() {
  const data = await fetchJson('https://www.arbeitnow.com/api/job-board-api');
  return (data.data || [])
    .filter((j) => j.remote || /node|nest|typescript|backend|mern/i.test(`${j.title} ${(j.tags || []).join(' ')}`))
    .slice(0, 120)
    .map((j) => ({
      source: 'Arbeitnow',
      externalId: j.slug,
      title: j.title,
      company: j.company_name,
      location: j.remote ? `Remote (${j.location || 'Global'})` : j.location,
      tags: j.tags || [],
      url: j.url,
      publishedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : new Date().toISOString(),
      description: j.description || '',
    }));
}

async function fetchHNWhoIsHiring() {
  const search = await fetchJson(
    'https://hn.algolia.com/api/v1/search_by_date?query=%22Ask%20HN:%20Who%20is%20hiring%22&tags=story'
  );
  const story = (search.hits || []).find((h) => /^Ask HN:\s*Who is hiring/i.test(h.title || ''));
  if (!story) return [];
  const item = await fetchJson(`https://hn.algolia.com/api/v1/items/${story.objectID}`);
  const results = [];
  for (const c of item.children || []) {
    if (!c.text) continue;
    const text = stripHtml(c.text);
    if (!/\b(node\.?js|nest\.?js|typescript|backend|full[- ]?stack|mern)\b/i.test(text)) continue;
    if (!/\bremote\b/i.test(text)) continue;

    const firstLine = c.text.split(/<p>|<br\s*\/?>|\n/i)[0] || '';
    const cleanFirst = stripHtml(firstLine);
    if (!cleanFirst.includes('|') || /^(hi |hey |hello |thanks|location:|for anyone|looking for a job|seeking work|for hire|available for)/i.test(cleanFirst)) {
      continue;
    }
    const parts = cleanFirst.split('|').map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const company = parts[0].slice(0, 50);
    const titlePart = parts.find((p) => /engineer|developer|lead|architect|stack|backend|node/i.test(p));
    const title = titlePart ? titlePart.slice(0, 80) : 'Backend / Full-Stack Engineer (HN Startup)';
    const locPart = parts.find((p) => /remote|india|global|anywhere|worldwide|us|eu|asia|apac|uk|canada|est|pst/i.test(p)) || 'Remote';
    const urlMatch = c.text.match(/href="([^"]+)"/i);
    const applyUrl = urlMatch ? urlMatch[1] : `https://news.ycombinator.com/item?id=${c.id}`;

    results.push({
      source: 'HN WhoIsHiring',
      externalId: String(c.id),
      title,
      company,
      location: locPart.slice(0, 60),
      url: applyUrl,
      publishedAt: c.created_at || new Date().toISOString(),
      tags: ['Startup', 'Direct Hiring'],
      description: text,
    });
  }
  return results;
}

async function fetchCustomBoard(board) {
  if (board.provider === 'greenhouse') {
    const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs?content=true`);
    return (data.jobs || []).map((j) => ({
      source: `Greenhouse:${board.name}`,
      externalId: String(j.id),
      title: j.title,
      company: board.name,
      location: j.location?.name || 'Remote / India',
      url: j.absolute_url,
      publishedAt: j.updated_at || new Date().toISOString(),
      tags: ['Direct ATS'],
      description: j.content || '',
    }));
  }
  if (board.provider === 'lever') {
    const data = await fetchJson(`https://api.lever.co/v0/postings/${board.slug}?mode=json`);
    return (Array.isArray(data) ? data : []).map((j) => ({
      source: `Lever:${board.name}`,
      externalId: String(j.id),
      title: j.text,
      company: board.name,
      location: j.categories?.location || 'India / Remote',
      url: j.hostedUrl,
      publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : new Date().toISOString(),
      tags: [j.categories?.team, j.workplaceType].filter(Boolean),
      description: j.descriptionPlain || j.description || '',
    }));
  }
  return [];
}

export async function refreshJobs() {
  const { jobs: jobsCol, meta } = await getCollections();
  const cfg = await getConfig();

  const sources = [
    ['HN WhoIsHiring', fetchHNWhoIsHiring],
    ['WeWorkRemotely', fetchWeWorkRemotely],
    ['Remotive', fetchRemotive],
    ['RemoteOK', fetchRemoteOK],
    ['Himalayas', fetchHimalayas],
    ['Jobicy', fetchJobicy],
    ['Arbeitnow', fetchArbeitnow],
    ...(cfg.customCompanies || []).map((b) => [`Board:${b.name}`, () => fetchCustomBoard(b)]),
  ];

  const settled = await Promise.allSettled(sources.map(([, fn]) => fn()));
  const rawJobs = [];
  const sourceStats = [];

  settled.forEach((res, idx) => {
    const name = sources[idx][0];
    if (res.status === 'fulfilled') {
      rawJobs.push(...res.value);
      sourceStats.push({ source: name, status: 'ok', count: res.value.length });
    } else {
      sourceStats.push({ source: name, status: 'error', error: res.reason?.message || 'Failed' });
    }
  });

  const existingDocs = await jobsCol
    .find({}, { projection: { _id: 0, id: 1, dedupeKey: 1, status: 1, applied: 1 } })
    .toArray();
  const existingById = new Map(existingDocs.map((d) => [d.id, d]));
  const existingByKey = new Map(existingDocs.map((d) => [d.dedupeKey, d]));

  const seenKeys = new Set();
  const bulkOps = [];
  const todayKey = getTodayKey();
  const nowIso = new Date().toISOString();
  let newAdded = 0;

  for (const raw of rawJobs) {
    if (!raw.title || !raw.url) continue;
    const norm = normalizeJob(raw);
    if (norm.score < 32 && !/\b(node|nest|mern)\b/i.test(norm.title)) continue;

    if (seenKeys.has(norm.dedupeKey)) continue;
    seenKeys.add(norm.dedupeKey);

    const prev = existingById.get(norm.id) || existingByKey.get(norm.dedupeKey);
    const targetId = prev ? prev.id : norm.id;
    if (!prev) newAdded += 1;

    bulkOps.push({
      updateOne: {
        filter: { id: targetId },
        update: {
          $set: {
            ...norm,
            id: targetId,
            lastSeenDate: todayKey,
            updatedAt: nowIso,
          },
          $setOnInsert: {
            status: 'new',
            applied: false,
            appliedAt: null,
            appliedCv: null,
            outreachSent: false,
            outreachSentAt: null,
            notes: '',
            firstSeenDate: todayKey,
          },
        },
        upsert: true,
      },
    });
  }

  if (bulkOps.length > 0) {
    await jobsCol.bulkWrite(bulkOps, { ordered: false });
  }

  const totalStored = await jobsCol.countDocuments();
  const eligibleMatches = await jobsCol.countDocuments({
    eligible: true,
    score: { $gte: cfg.settings.minScoreThreshold },
  });

  const summary = {
    totalStored,
    newAdded,
    eligibleMatches,
    sourceStats,
  };

  await meta.updateOne(
    { _id: 'config' },
    { $set: { lastRefreshAt: nowIso, lastRefreshSummary: summary } },
    { upsert: true }
  );

  return summary;
}
