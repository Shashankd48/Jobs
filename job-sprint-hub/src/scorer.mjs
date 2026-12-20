/**
 * Matches job listings against Shashank Dubey's verified skill profile
 * and maps each role to the highest-converting ATS CV in ATS Friendly/.
 */

export const CV_RECOMMENDATIONS = {
  NESTJS: {
    role: 'NestJS Developer',
    file: 'CV_Shashank_Dubey_NestJS_Developer.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_NestJS_Developer.pdf',
  },
  NODEJS: {
    role: 'Senior Node.js Engineer',
    file: 'CV_Shashank_Dubey_Senior_NodeJS_Engineer.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_Senior_NodeJS_Engineer.pdf',
  },
  BACKEND: {
    role: 'Senior Backend Engineer',
    file: 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf',
  },
  LEAD: {
    role: 'Backend Technical Lead',
    file: 'CV_Shashank_Dubey_Backend_Technical_Lead.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_Backend_Technical_Lead.pdf',
  },
  MERN: {
    role: 'MERN Stack Developer',
    file: 'CV_Shashank_Dubey_MERN_Stack_Developer.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_MERN_Stack_Developer.pdf',
  },
  FULLSTACK: {
    role: 'Senior Full-Stack Engineer',
    file: 'CV_Shashank_Dubey_Senior_Full_Stack_Engineer.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_Senior_Full_Stack_Engineer.pdf',
  },
  ARCHITECT: {
    role: 'Solution Architect',
    file: 'CV_Shashank_Dubey_Solution_Architect.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_Solution_Architect.pdf',
  },
  AI_FULLSTACK: {
    role: 'AI Full-Stack Engineer',
    file: 'CV_Shashank_Dubey_AI_Full_Stack_Engineer.pdf',
    path: 'd:\\Projects\\Jobs\\ATS Friendly\\CV_Shashank_Dubey_AI_Full_Stack_Engineer.pdf',
  },
};

const POSITIVE_SIGNALS = [
  { re: /\bnest\.?js\b/i, weight: 20, label: 'NestJS' },
  { re: /\bnode\.?js\b/i, weight: 16, label: 'Node.js' },
  { re: /\btypescript\b/i, weight: 13, label: 'TypeScript' },
  { re: /\bexpress\.?js\b|\bexpress\b/i, weight: 7, label: 'Express.js' },
  { re: /\bpostgresql\b|\bpostgres\b/i, weight: 6, label: 'PostgreSQL' },
  { re: /\bmongodb\b|\bmongoose\b/i, weight: 7, label: 'MongoDB' },
  { re: /\bmysql\b|\bmssql\b|\bsql server\b/i, weight: 4, label: 'MySQL/MSSQL' },
  { re: /\bredis\b|\bmemcached\b/i, weight: 6, label: 'Redis' },
  { re: /\btypeorm\b/i, weight: 6, label: 'TypeORM' },
  { re: /\bmicroservices?\b/i, weight: 5, label: 'Microservices' },
  { re: /\bmulti[- ]?tenant\b|\bsaas\b/i, weight: 6, label: 'Multi-Tenant SaaS' },
  { re: /\bsocket\.?io\b|\bwebsockets?\b/i, weight: 5, label: 'WebSockets/Socket.IO' },
  { re: /\baws\b|\bec2\b|\brds\b|\bs3\b|\blambda\b|\bsqs\b/i, weight: 5, label: 'AWS' },
  { re: /\bazure\b/i, weight: 4, label: 'Azure' },
  { re: /\bdocker\b|\bci\/cd\b|\bjenkins\b|\bgithub actions\b/i, weight: 4, label: 'Docker/CI-CD' },
  { re: /\breact(?:\.js)?\b|\bnext\.?js\b/i, weight: 5, label: 'React/Next.js' },
  { re: /\bmern\b/i, weight: 9, label: 'MERN' },
  { re: /\brest(?:ful)?\s*apis?\b/i, weight: 4, label: 'REST APIs' },
  { re: /\bbackend\b|\bback[- ]?end\b/i, weight: 8, label: 'Backend' },
  { re: /\bsenior\b|\blead\b|\bprincipal\b|\barchitect\b/i, weight: 6, label: 'Senior/Lead' },
  { re: /\bfintech\b|\btrading\b|\bcrypto\b|\bbinance\b|\bexchange\b/i, weight: 4, label: 'Fintech/Trading' },
  { re: /\bllm\b|\bclaude\b|\banthropic\b|\bgemini\b|\bopenai\b|\bmcp\b/i, weight: 4, label: 'AI/LLM' },
  { re: /\bddd\b|\bdomain[- ]driven\b|\boutbox\b|\bcasl\b/i, weight: 5, label: 'DDD/Architecture' },
];

const PENALTY_SIGNALS = [
  { re: /\b(intern|internship|junior|fresher|entry[- ]level|graduate)\b/i, weight: -35, label: 'Junior/Intern' },
  { re: /\b(ios|swift|objective-c|flutter|kotlin|android developer|unity|unreal|c\+\+|embedded|firmware|rust|golang)\b/i, weight: -32, label: 'Unaligned Stack' },
  { re: /\b(ruby on rails|laravel|wordpress|drupal|salesforce|sap|abap|cobol|mainframe|servicenow|elixir|scala|haskell|erlang)\b/i, weight: -32, label: 'Unaligned Stack' },
  { re: /\b(java|spring boot|\.net|c#|asp\.net|python\/django|django|fastapi)\b/i, weight: -18, label: 'Non-Node Primary' },
  { re: /\b(data scientist|machine learning engineer|mlops|qa engineer|sdet|manual tester|ui\/ux designer|product manager|sales|marketing|recruiter|customer support|database reliability|dba)\b/i, weight: -38, label: 'Non-Target Role' },
];

const NON_INDIA_LOC_RE = /\b(us[- ]only|usa only|u\.s\. only|united states|u\.s\.a\.?|canada|uk|united kingdom|london|europe only|eu only|emea only|latin america|latam|mexico|brazil|argentina|chile|colombia|peru|poland|germany|berlin|france|paris|spain|italy|netherlands|amsterdam|estonia|romania|portugal|australia|new zealand|japan|singapore only|north america|south america|us timezones? only|americas only|cet only|est only|pst only|w2 only|us citizen|green card|work authorization in the (?:us|uk|eu|canada))\b/i;
const INDIA_OR_GLOBAL_LOC_RE = /\b(india|bengaluru|bangalore|noida|gurgaon|gurugram|hyderabad|pune|mumbai|delhi|lucknow|asia|apac|ist|worldwide|anywhere in the world|anywhere|global)\b/i;

export function analyzeLocationEligibility(location = '', description = '', title = '') {
  const locText = `${location}`.trim();
  const titleText = `${title}`.trim();
  const descHead = `${description}`.slice(0, 1200);

  const hasIndiaOrGlobalInLoc = INDIA_OR_GLOBAL_LOC_RE.test(locText);
  const titleCountryLock = /\((?:mexico|brazil|argentina|chile|colombia|peru|canada|us|usa|uk|germany|poland|france|spain|latam|eu|emea|australia)\)/i.test(titleText);
  const locRestricted = NON_INDIA_LOC_RE.test(locText) && !hasIndiaOrGlobalInLoc;
  const descHardRestricted =
    /\b(us[- ]only|usa only|u\.s\. only|latin america only|latam only|europe only|eu only|uk only|canada only|must reside in|must be located in (?:the )?(?:us|usa|uk|canada|europe|eu|latam|brazil|mexico)|authorized to work in the (?:us|united states|uk|canada)|no visa sponsorship)\b/i.test(descHead) &&
    !/\bindia\b|\bworldwide\b|\banywhere in the world\b/i.test(`${locText} ${descHead.slice(0, 400)}`);

  if (titleCountryLock || locRestricted || descHardRestricted) {
    return { eligible: false, tag: 'Region-Restricted', detail: locText || titleText };
  }
  if (/\bindia\b|\bbengaluru|bangalore|noida|gurgaon|gurugram|hyderabad|pune|mumbai|delhi\b/i.test(`${locText} ${descHead.slice(0, 400)}`)) {
    return { eligible: true, tag: 'India / Remote', detail: locText || 'India' };
  }
  if (/\basia\b|\bapac\b/i.test(locText)) {
    return { eligible: true, tag: 'APAC / India Remote', detail: locText };
  }
  if (hasIndiaOrGlobalInLoc || !locText || /^remote$/i.test(locText)) {
    return { eligible: true, tag: 'Remote Global', detail: locText || 'Worldwide / Remote' };
  }
  return { eligible: true, tag: 'Remote (Verify TZ)', detail: locText };
}

export function recommendCV(title = '', text = '') {
  const full = `${title} ${text}`;
  const t = title.toLowerCase();

  if (/\bnestjs\b|\bnest\.js\b/i.test(t) || (/\bnestjs\b/i.test(full) && /\bbackend\b/i.test(t))) {
    return CV_RECOMMENDATIONS.NESTJS;
  }
  if (/\b(?:solution|cloud|serverless|systems?|software)\s+architect\b/i.test(t)) {
    return CV_RECOMMENDATIONS.ARCHITECT;
  }
  if (/\b(tech|technical|engineering)\s*lead\b|\bteam lead\b/i.test(t)) {
    return CV_RECOMMENDATIONS.LEAD;
  }
  if (/\bmern\b/i.test(full)) {
    return CV_RECOMMENDATIONS.MERN;
  }
  if (/\bai\b|\bllm\b|\bgenai\b|\bagent\b/i.test(t) && /\bfull[- ]?stack|engineer|developer\b/i.test(t)) {
    return CV_RECOMMENDATIONS.AI_FULLSTACK;
  }
  if (/\bfull[- ]?stack\b/i.test(t)) {
    return CV_RECOMMENDATIONS.FULLSTACK;
  }
  if (/\bnode\.?js\b|\bnode\b/i.test(t)) {
    return CV_RECOMMENDATIONS.NODEJS;
  }
  if (/\bnestjs\b/i.test(full)) {
    return CV_RECOMMENDATIONS.NESTJS;
  }
  return CV_RECOMMENDATIONS.BACKEND;
}

export function scoreJob({ title = '', company = '', location = '', tags = [], description = '' }) {
  const cleanDesc = stripHtml(description);
  const fullText = `${title}\n${tags.join(' ')}\n${cleanDesc}`;
  const titleText = title;

  let score = 10;
  const matched = [];
  const penalties = [];

  for (const sig of POSITIVE_SIGNALS) {
    if (sig.re.test(titleText)) {
      score += Math.round(sig.weight * 1.35);
      matched.push(sig.label);
    } else if (sig.re.test(fullText)) {
      score += sig.weight;
      matched.push(sig.label);
    }
  }

  for (const pen of PENALTY_SIGNALS) {
    if (pen.re.test(titleText)) {
      score += pen.weight;
      penalties.push(pen.label);
    } else if (pen.re.test(cleanDesc.slice(0, 700)) && pen.weight <= -30) {
      score += Math.round(pen.weight * 0.5);
      penalties.push(pen.label);
    }
  }

  const hasCoreNodeStack = /\b(node\.?js|nestjs|nest\.js|typescript|express\.?js|mern)\b/i.test(fullText);
  if (!hasCoreNodeStack) {
    score -= 28;
  }

  const eligibility = analyzeLocationEligibility(location, cleanDesc, title);
  if (eligibility.eligible && (eligibility.tag === 'India / Remote' || eligibility.tag === 'APAC / India Remote')) {
    score += 6;
  }
  if (!eligibility.eligible) score -= 28;

  const clamped = Math.max(0, Math.min(98, score));
  const recommendedCv = recommendCV(title, fullText);

  return {
    score: clamped,
    matched: [...new Set(matched)].slice(0, 8),
    penalties: [...new Set(penalties)],
    eligibility,
    recommendedCv,
    cleanSnippet: cleanDesc.slice(0, 420).trim(),
  };
}

export function generateOutreachMessage(job, recommendedCv) {
  const roleTitle = job.title || 'Senior Backend Engineer';
  const company = job.company || 'your team';
  const isFullStack = /full[- ]?stack|mern|react|next/i.test(roleTitle);
  const isAI = /ai|llm|genai|agent/i.test(roleTitle);

  let highlight =
    'multi-tenant SaaS systems (3-tier database-per-tenant isolation in NestJS + TypeORM), high-throughput Node.js/TypeScript APIs, Redis caching, Socket.IO real-time pipelines, and AWS/Docker production delivery';
  if (isAI) {
    highlight =
      'full-stack TypeScript platforms (NestJS, Next.js, React) integrating Anthropic Claude SDK, Google Gemini SDK, MCP, and Zod structured outputs, backed by an MCA in AI & ML (2025)';
  } else if (isFullStack) {
    highlight =
      'end-to-end TypeScript platforms across React 19, Next.js 16, Node.js, and NestJS—including multi-tenant SaaS (Matchcare), EdTech (MockHero/Edviro), and fintech trading integrations (Cordly.io)';
  }

  return `Hi ${company} Hiring Team,\n\nI saw your opening for ${roleTitle} and wanted to reach out directly. I'm a Senior Backend Engineer & Team Lead with 6+ years of production experience in Node.js, NestJS, TypeScript, PostgreSQL/MongoDB, Redis, and AWS—currently leading a team of 4–6 engineers.\n\nMost recently, I architected ${highlight}.\n\nI am currently serving my notice period (last working day: 31 Dec 2026) and available to join from 1 January 2027 (remote preferred).\n\nSharing my tailored CV (${recommendedCv?.file || 'Senior Backend Engineer'}) — would welcome a quick 15-minute conversation.\n\nBest regards,\nShashank Dubey\n+91 8765270499 | shashankwork48@gmail.com\nlinkedin.com/in/shashankd48 | github.com/Shashankd48`;
}

export function stripHtml(html = '') {
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
