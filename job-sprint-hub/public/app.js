let state = null;
let selectedDay = null;
let activeTab = 'queue';

const $ = (id) => document.getElementById(id);

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add('hidden'), 3000);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function switchTab(name) {
  activeTab = name;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

document.querySelectorAll('.tab').forEach((b) => {
  b.addEventListener('click', () => switchTab(b.dataset.tab));
});

$('card-revision').addEventListener('click', () => switchTab('prep'));

function renderKPIs() {
  const { dbInfo, sprint, settings, todayLog, prepItems, revisionQueue, dailyQueue, jobs, pipelineCounts } = state;
  $('db-pill').textContent = dbInfo?.connected ? `MongoDB: ${dbInfo.database}` : 'MongoDB: Disconnected';
  $('countdown-pill').textContent = `${sprint.daysLeft} Days Left (LWD: 31 Dec 2026 • Available Jan 1)`;

  const applyPct = Math.min(100, Math.round((todayLog.appliedCount / settings.dailyApplyTarget) * 100));
  $('kpi-apply').textContent = `${todayLog.appliedCount} / ${settings.dailyApplyTarget}`;
  $('bar-apply').style.width = `${applyPct}%`;
  $('kpi-apply-meta').textContent = `Total Applied: ${pipelineCounts?.totalApplied || 0} • Queue ready: ${dailyQueue.length}`;

  const outPct = Math.min(100, Math.round((todayLog.outreachCount / settings.dailyOutreachTarget) * 100));
  $('kpi-outreach').textContent = `${todayLog.outreachCount} / ${settings.dailyOutreachTarget}`;
  $('bar-outreach').style.width = `${outPct}%`;

  const todayItems = prepItems.filter((p) => p.day === sprint.sprintDay);
  const todayDone = todayItems.filter((p) => p.status === 'done').length;
  const codingDone = todayItems.filter((p) => p.category === 'Coding' && p.status === 'done').length;
  const sdDone = todayItems.filter((p) => p.category === 'System Design' && p.status === 'done').length;
  const behDone = todayItems.filter((p) => p.category === 'Leadership' && p.status === 'done').length;
  const prepPct = todayItems.length ? Math.round((todayDone / todayItems.length) * 100) : 0;

  $('kpi-prep-title').textContent = `Today's Prep (Day ${sprint.sprintDay})`;
  $('kpi-prep').textContent = `${todayDone} / ${todayItems.length}`;
  $('bar-prep').style.width = `${prepPct}%`;
  $('kpi-prep-meta').textContent = `Coding: ${codingDone}/2 • SysDesign: ${sdDone}/1 • STAR: ${behDone}/1`;

  $('kpi-revision').textContent = String(revisionQueue.length);

  $('badge-queue').textContent = String(dailyQueue.length);
  $('badge-pipeline').textContent = String(jobs.filter((j) => j.status !== 'skipped').length);
  $('badge-prep').textContent = `${todayDone}/${todayItems.length}`;

  $('last-sync-text').textContent = state.lastRefreshAt
    ? `Last synced: ${new Date(state.lastRefreshAt).toLocaleString()}`
    : 'Not synced yet';
}

function renderJobCard(j) {
  const scoreClass = j.score >= 75 ? 'score-high' : j.score >= 55 ? 'score-mid' : 'score-low';
  const cvFile = j.recommendedCv?.file || 'CV_Shashank_Dubey_Senior_Backend_Engineer_ATS.pdf';
  const cvRole = j.recommendedCv?.role || 'Senior Backend Engineer';
  const dateStr = j.publishedAt ? new Date(j.publishedAt).toLocaleDateString() : '';

  return `
    <article class="job-card" data-id="${esc(j.id)}">
      <div class="job-top">
        <div>
          <h3 class="job-title">${esc(j.title)}</h3>
          <div class="job-meta">
            <strong>${esc(j.company)}</strong> • ${esc(j.location)} • ${esc(j.source)}
            ${j.salary ? ` • <strong>${esc(j.salary)}</strong>` : ''}
            ${dateStr ? ` • ${esc(dateStr)}` : ''}
          </div>
        </div>
        <div class="score-pill ${scoreClass}">${j.score}% Match</div>
      </div>

      <div class="tags">
        <span class="tag ${j.applied ? 'tag-elig' : 'tag-restricted'}">${j.applied ? 'Applied ✓' : 'Not Applied'}</span>
        <span class="tag ${j.eligible ? 'tag-elig' : 'tag-restricted'}">${esc(j.eligibilityTag)}</span>
        <span class="tag tag-cv">Use CV: ${esc(cvRole)}</span>
        ${j.appliedAt ? `<span class="tag">Applied: ${esc(new Date(j.appliedAt).toLocaleDateString())}</span>` : ''}
        ${(j.matchedSignals || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
      </div>

      <p class="job-desc">${esc(j.description)}</p>

      <div class="job-actions">
        <a class="btn btn-primary btn-sm" href="${esc(j.url)}" target="_blank" rel="noopener">Open &amp; Apply</a>
        <a class="btn btn-secondary btn-sm" href="/api/cv/${encodeURIComponent(cvFile)}" target="_blank" rel="noopener">Preview CV</a>
        <button class="btn btn-secondary btn-sm act-copy-outreach">Copy Outreach Pitch</button>
        <button class="btn ${j.applied ? 'btn-secondary' : 'btn-success'} btn-sm act-toggle-applied">${j.applied ? 'Undo Applied' : 'Mark Applied ✓'}</button>
        <button class="btn btn-warn btn-sm act-outreach">${j.outreachSent ? 'Outreach Sent ✓' : 'Mark Outreach Sent'}</button>
        <select class="act-select-status" aria-label="Status">
          ${['new', 'saved', 'applied', 'interviewing', 'offer', 'rejected', 'skipped']
            .map((s) => `<option value="${s}" ${j.status === s ? 'selected' : ''}>${s.toUpperCase()}</option>`)
            .join('')}
        </select>
      </div>

      <div class="notes-row">
        <input class="note-input" type="text" value="${esc(j.notes || '')}" placeholder="Add follow-up date, recruiter name, or interview notes..." />
        <button class="btn btn-secondary btn-sm act-save-note">Save Note</button>
      </div>
    </article>
  `;
}

function attachJobCardEvents(container) {
  container.querySelectorAll('.job-card').forEach((card) => {
    const id = card.dataset.id;
    const job = state.jobs.find((x) => x.id === id);
    if (!job) return;

    card.querySelector('.act-copy-outreach')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(job.outreachDraft || '');
      showToast(`Copied outreach pitch for ${job.company}!`);
    });

    card.querySelector('.act-toggle-applied')?.addEventListener('click', async () => {
      const nextApplied = !job.applied;
      await api(`/api/jobs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          applied: nextApplied,
          appliedCv: nextApplied ? job.recommendedCv?.file : null,
        }),
      });
      showToast(nextApplied ? `Marked Applied: ${job.title}` : `Unmarked Applied: ${job.title}`);
      await reloadDashboard();
    });

    card.querySelector('.act-outreach')?.addEventListener('click', async () => {
      await api(`/api/jobs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ outreachSent: !job.outreachSent }),
      });
      showToast(job.outreachSent ? 'Outreach unmarked' : 'Logged outreach message!');
      await reloadDashboard();
    });

    card.querySelector('.act-select-status')?.addEventListener('change', async (e) => {
      await api(`/api/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
      showToast(`Status updated to ${e.target.value}`);
      await reloadDashboard();
    });

    card.querySelector('.act-save-note')?.addEventListener('click', async () => {
      const notes = card.querySelector('.note-input').value;
      await api(`/api/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ notes }) });
      showToast('Note saved');
    });
  });
}

function renderQueue() {
  const el = $('queue-list');
  if (!state.dailyQueue.length) {
    el.innerHTML = `<div class="box"><p>No unreviewed matching jobs left in today's top queue! Click <strong>Refresh Live Jobs</strong>, lower minimum match score in Targets, or check <strong>India Portals &amp; JD Analyzer</strong>.</p></div>`;
    return;
  }
  el.innerHTML = state.dailyQueue.map(renderJobCard).join('');
  attachJobCardEvents(el);
}

function renderPipeline() {
  const sources = [...new Set(state.jobs.map((j) => j.source))].sort();
  const sel = $('filter-source');
  const prevVal = sel.value || 'all';
  sel.innerHTML = `<option value="all">All Sources</option>` + sources.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
  sel.value = sources.includes(prevVal) ? prevVal : 'all';

  const q = $('filter-search').value.trim().toLowerCase();
  const appFilter = $('filter-applied').value;
  const st = $('filter-status').value;
  const src = sel.value;
  const includeRestricted = $('filter-restricted').checked;

  const filtered = state.jobs.filter((j) => {
    if (!includeRestricted && !j.eligible) return false;
    if (appFilter === 'true' && !j.applied) return false;
    if (appFilter === 'false' && j.applied) return false;
    if (st !== 'all' && j.status !== st) return false;
    if (st === 'all' && j.status === 'skipped') return false;
    if (src !== 'all' && j.source !== src) return false;
    if (q) {
      const hay = `${j.title} ${j.company} ${j.description} ${(j.matchedSignals || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const c = state.pipelineCounts || {};
  $('pipeline-summary').textContent =
    `Applied: ${c.totalApplied || 0} • Not Applied: ${c.totalNotApplied || 0} • Saved: ${c.saved || 0} • Interviewing: ${c.interviewing || 0} • Offer: ${c.offer || 0} • Showing ${filtered.length}`;

  const el = $('pipeline-list');
  el.innerHTML = filtered.slice(0, 80).map(renderJobCard).join('') || '<div class="box">No jobs match your filters.</div>';
  attachJobCardEvents(el);
}

function renderPrepCard(item) {
  return `
    <article class="prep-card status-${esc(item.status)}" data-id="${esc(item.id)}">
      <div class="prep-top">
        <span class="cat-badge">Day ${item.day} • ${esc(item.category)}</span>
        <span class="muted small">~${item.estMins} min • ${esc(item.status.replace('_', ' ').toUpperCase())}</span>
      </div>
      <h4 class="prep-title">${esc(item.title)}</h4>
      <p class="muted small">${esc(item.focus)}</p>
      <div class="drill-box"><strong>Mock Drill:</strong> ${esc(item.drillPrompt)}</div>
      <textarea class="prep-notes" placeholder="Write key points, solution notes, or gaps to revise...">${esc(item.notes || '')}</textarea>
      <div class="btn-row">
        <button class="btn btn-success btn-sm act-prep-status" data-status="done">Done ✓</button>
        <button class="btn btn-warn btn-sm act-prep-status" data-status="needs_revision">Needs Revision</button>
        <button class="btn btn-secondary btn-sm act-prep-status" data-status="pending">Reset</button>
        <button class="btn btn-secondary btn-sm act-prep-save">Save Notes</button>
      </div>
    </article>
  `;
}

function attachPrepEvents(container) {
  container.querySelectorAll('.prep-card').forEach((card) => {
    const id = card.dataset.id;
    card.querySelectorAll('.act-prep-status').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const notes = card.querySelector('.prep-notes').value;
        await api(`/api/prep/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: btn.dataset.status, notes }),
        });
        showToast(`Updated prep status: ${btn.dataset.status.replace('_', ' ')}`);
        await reloadDashboard();
      });
    });
    card.querySelector('.act-prep-save')?.addEventListener('click', async () => {
      const notes = card.querySelector('.prep-notes').value;
      await api(`/api/prep/${id}`, { method: 'PATCH', body: JSON.stringify({ notes }) });
      showToast('Prep notes saved');
    });
  });
}

function renderPrep() {
  if (!selectedDay) selectedDay = state.sprint.sprintDay;
  const revBox = $('revision-section');
  if (state.revisionQueue.length) {
    revBox.classList.remove('hidden');
    $('revision-list').innerHTML = state.revisionQueue.map(renderPrepCard).join('');
    attachPrepEvents($('revision-list'));
  } else {
    revBox.classList.add('hidden');
  }

  const pillsHtml = Array.from({ length: 14 }, (_, i) => i + 1)
    .map((d) => {
      const cls = ['day-pill'];
      if (d === state.sprint.sprintDay) cls.push('today');
      if (d === selectedDay) cls.push('active');
      return `<button class="${cls.join(' ')}" data-day="${d}">Day ${d}${d === state.sprint.sprintDay ? ' (Today)' : ''}</button>`;
    })
    .join('');
  $('day-pills').innerHTML = pillsHtml;
  $('day-pills').querySelectorAll('.day-pill').forEach((b) => {
    b.addEventListener('click', () => {
      selectedDay = Number(b.dataset.day);
      renderPrep();
    });
  });

  const dayItems = state.prepItems.filter((p) => p.day === selectedDay);
  $('prep-list').innerHTML = dayItems.map(renderPrepCard).join('');
  attachPrepEvents($('prep-list'));
}

function renderPortalsAndCompanies() {
  $('portal-links-list').innerHTML = (state.portalLinks || [])
    .map(
      (p) => `
      <div class="portal-item">
        <div>
          <strong>${esc(p.portal)}</strong> — <span class="muted small">${esc(p.focus)}</span><br/>
          <span class="muted small">Upload: <code>${esc(p.cv)}</code></span>
        </div>
        <a class="btn btn-primary btn-sm" href="${esc(p.url)}" target="_blank" rel="noopener">Open Search</a>
      </div>`
    )
    .join('');

  $('company-chips').innerHTML = (state.customCompanies || [])
    .map(
      (c) => `<span class="chip">${esc(c.name)} (${esc(c.provider)}/${esc(c.slug)}) <button data-slug="${esc(c.slug)}" title="Remove">×</button></span>`
    )
    .join('');

  $('company-chips').querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/companies/${encodeURIComponent(btn.dataset.slug)}`, { method: 'DELETE' });
      await reloadDashboard();
    });
  });
}

async function reloadDashboard() {
  state = await api('/api/dashboard');
  renderKPIs();
  renderQueue();
  renderPipeline();
  renderPrep();
  renderPortalsAndCompanies();
}

$('btn-refresh').addEventListener('click', async () => {
  const btn = $('btn-refresh');
  btn.disabled = true;
  btn.textContent = 'Fetching Live Feeds...';
  try {
    const res = await api('/api/jobs/refresh', { method: 'POST' });
    state = res.dashboard;
    renderKPIs();
    renderQueue();
    renderPipeline();
    const s = res.summary;
    const banner = $('refresh-banner');
    banner.textContent = `Synced ${s.totalStored} jobs (${s.newAdded} new) • ${s.eligibleMatches} eligible high-match jobs ready.`;
    banner.classList.remove('hidden');
    showToast(`Found ${s.eligibleMatches} matching jobs!`);
  } catch (e) {
    showToast(`Refresh failed: ${e.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Refresh Live Jobs';
  }
});

['filter-search', 'filter-applied', 'filter-status', 'filter-source', 'filter-restricted'].forEach((id) => {
  $(id).addEventListener('input', renderPipeline);
  $(id).addEventListener('change', renderPipeline);
});

$('btn-export-csv').addEventListener('click', () => {
  const rows = [['Title', 'Company', 'Location', 'Source', 'Score', 'Applied', 'AppliedDate', 'Status', 'OutreachSent', 'CVUsed', 'URL', 'Notes']];
  for (const j of state.jobs.filter((x) => x.status !== 'skipped')) {
    rows.push([
      j.title,
      j.company,
      j.location,
      j.source,
      j.score,
      j.applied ? 'Yes' : 'No',
      j.appliedAt || '',
      j.status,
      j.outreachSent ? 'Yes' : 'No',
      j.appliedCv || j.recommendedCv?.file || '',
      j.url,
      j.notes || '',
    ]);
  }
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `job-pipeline-${state.sprint.todayKey}.csv`;
  a.click();
});

$('form-company').addEventListener('submit', async (e) => {
  e.preventDefault();
  await api('/api/companies', {
    method: 'POST',
    body: JSON.stringify({
      provider: $('comp-provider').value,
      slug: $('comp-slug').value,
      name: $('comp-name').value,
    }),
  });
  $('comp-slug').value = '';
  $('comp-name').value = '';
  showToast('Company board added! Click Refresh Live Jobs to fetch.');
  await reloadDashboard();
});

async function runJDAnalysis(save, status = 'saved') {
  const title = $('jd-title').value.trim();
  const description = $('jd-desc').value.trim();
  if (!title || !description) {
    showToast('Please enter Job Title and Job Description');
    return;
  }
  const res = await api('/api/jobs/analyze-jd', {
    method: 'POST',
    body: JSON.stringify({
      title,
      company: $('jd-company').value,
      location: $('jd-location').value,
      url: $('jd-url').value,
      description,
      save,
      status,
    }),
  });
  const a = res.analysis;
  const cv = a.recommendedCv;
  const box = $('jd-result');
  box.classList.remove('hidden');
  box.innerHTML = `
    <div><strong>Match Score:</strong> ${a.score}% | <strong>Eligibility:</strong> ${esc(a.eligibility.tag)}</div>
    <div style="margin-top:6px;"><strong>Best CV to Upload:</strong> <a href="/api/cv/${encodeURIComponent(cv.file)}" target="_blank">${esc(cv.file)}</a> (${esc(cv.role)})</div>
    <div style="margin-top:6px;"><strong>Matched Signals:</strong> ${(a.matched || []).map((x) => `<span class="tag">${esc(x)}</span>`).join(' ') || 'None'}</div>
    ${a.penalties?.length ? `<div style="margin-top:6px;"><strong>Gaps / Penalties:</strong> ${esc(a.penalties.join(', '))}</div>` : ''}
    <div style="margin-top:8px;"><strong>Custom Outreach Pitch:</strong> <button type="button" id="btn-copy-jd-pitch" class="btn btn-secondary btn-sm">Copy Pitch</button></div>
    <div class="outreach-preview">${esc(a.outreachDraft)}</div>
  `;
  $('btn-copy-jd-pitch').addEventListener('click', async () => {
    await navigator.clipboard.writeText(a.outreachDraft);
    showToast('Outreach pitch copied!');
  });
  if (save) {
    showToast(status === 'applied' ? 'Analyzed & logged as Applied!' : 'Analyzed & saved to Pipeline!');
    await reloadDashboard();
  }
}

$('form-jd').addEventListener('submit', (e) => {
  e.preventDefault();
  runJDAnalysis(false);
});
$('btn-jd-save').addEventListener('click', () => runJDAnalysis(true, 'saved'));
$('btn-jd-applied').addEventListener('click', () => runJDAnalysis(true, 'applied'));

$('btn-targets').addEventListener('click', () => {
  const s = state.settings;
  $('set-apply').value = s.dailyApplyTarget;
  $('set-outreach').value = s.dailyOutreachTarget;
  $('set-coding').value = s.dailyCodingTarget;
  $('set-sd').value = s.dailySystemDesignTarget;
  $('set-beh').value = s.dailyBehavioralTarget;
  $('set-minscore').value = s.minScoreThreshold;
  $('modal-targets').showModal();
});
$('btn-close-targets').addEventListener('click', () => $('modal-targets').close());
$('form-targets').addEventListener('submit', async (e) => {
  e.preventDefault();
  await api('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      dailyApplyTarget: $('set-apply').value,
      dailyOutreachTarget: $('set-outreach').value,
      dailyCodingTarget: $('set-coding').value,
      dailySystemDesignTarget: $('set-sd').value,
      dailyBehavioralTarget: $('set-beh').value,
      minScoreThreshold: $('set-minscore').value,
    }),
  });
  $('modal-targets').close();
  showToast('Daily targets updated!');
  await reloadDashboard();
});

reloadDashboard();
