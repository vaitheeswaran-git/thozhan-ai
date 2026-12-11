import { postJson } from '../api.js';
import { attachCodeCopyHandlers, escapeHtml, renderMarkdown } from '../markdown.js';

export function initWebResearch({ container, onToast }) {
  let latestReportMd = '';
  let latestTopic = '';

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-inner">
        <div class="tool-header-card">
          <div class="tool-title-group">
            <h2>Thozhan <span class="gradient-text">Web Research</span></h2>
            <p>Search topics, inspect verified source links, organize findings into structured sections, and export full research reports.</p>
          </div>
          <button id="res-export-btn" class="secondary-btn" type="button" disabled>Export Report (.md)</button>
        </div>

        <div class="tool-panel">
          <div style="display:flex; flex-wrap:wrap; gap:10px;">
            <input id="res-topic-input" class="ui-input" style="flex:1; min-width:240px;" placeholder="Enter a research topic... e.g., Solid-State EV Batteries 2026" />
            <select id="res-depth-select" class="ui-select" style="width:190px;">
              <option value="quick">Quick Brief</option>
              <option value="deep" selected>Deep Research Report</option>
              <option value="comparative">Comparative Analysis</option>
            </select>
            <button id="res-run-btn" class="primary-btn" type="button">Research Topic</button>
          </div>
        </div>

        <div id="res-sources-panel" class="tool-panel hidden">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <h3 style="margin:0; font-size:16px;">Retrieved Sources</h3>
            <span id="res-mode-badge" class="status-pill demo">Demo Mode</span>
          </div>
          <div id="res-sources-grid" class="sources-grid"></div>
        </div>

        <div class="tool-panel">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <h3 style="margin:0; font-size:16px;">Structured Research Report</h3>
            <button id="res-copy-btn" class="secondary-btn" type="button">Copy Markdown</button>
          </div>
          <div id="res-report-body" style="min-height:260px; padding:16px; border-radius:12px; background:rgba(5,8,18,0.65); border:1px solid var(--border-subtle);">
            <span style="color:var(--text-muted);">Enter any topic above and click <strong>Research Topic</strong> to compile sources and generate a structured report.</span>
          </div>
        </div>
      </div>
    </div>
  `;

  const topicEl = container.querySelector('#res-topic-input');
  const depthEl = container.querySelector('#res-depth-select');
  const runBtn = container.querySelector('#res-run-btn');
  const exportBtn = container.querySelector('#res-export-btn');
  const copyBtn = container.querySelector('#res-copy-btn');
  const sourcesPanel = container.querySelector('#res-sources-panel');
  const sourcesGrid = container.querySelector('#res-sources-grid');
  const modeBadge = container.querySelector('#res-mode-badge');
  const reportBody = container.querySelector('#res-report-body');

  async function runResearch() {
    const topic = topicEl.value.trim();
    if (!topic) {
      onToast('Enter a topic to research.');
      return;
    }
    runBtn.disabled = true;
    runBtn.textContent = 'Researching...';
    reportBody.innerHTML = `<div class="streaming-dots"><span></span><span></span><span></span></div>`;

    try {
      const data = await postJson('/api/tools/research', { topic, depth: depthEl.value });
      latestTopic = data.topic || topic;
      latestReportMd = data.report || '';

      modeBadge.className = `status-pill ${data.mode === 'connected' ? 'connected' : 'demo'}`;
      modeBadge.textContent = data.mode === 'connected' ? `Connected • ${data.provider}` : 'Demo Synthesizer';

      const sources = data.sources || [];
      sourcesPanel.classList.toggle('hidden', sources.length === 0);
      sourcesGrid.innerHTML = sources.map((s) => `
        <a class="source-card" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">
          <div style="display:flex; justify-content:space-between; gap:8px; font-size:11px; color:var(--accent-cyan-bright);">
            <span>${escapeHtml(s.domain || 'source')}</span>
            <span>${escapeHtml(s.type || 'Source')}</span>
          </div>
          <div style="font-weight:700; font-size:13.5px; color:var(--text-primary);">${escapeHtml(s.title)}</div>
          <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(s.snippet)}</div>
        </a>
      `).join('');

      reportBody.innerHTML = renderMarkdown(latestReportMd);
      attachCodeCopyHandlers(reportBody, () => onToast('Copied'));
      exportBtn.disabled = false;
      onToast('Research report ready');
    } catch (err) {
      reportBody.innerHTML = `<p style="color:#f87171;">Research failed: ${escapeHtml(err.message)}</p>`;
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Research Topic';
    }
  }

  runBtn.addEventListener('click', runResearch);
  topicEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') runResearch(); });

  copyBtn.addEventListener('click', async () => {
    if (!latestReportMd) return;
    await navigator.clipboard.writeText(latestReportMd);
    onToast('Research report copied');
  });

  exportBtn.addEventListener('click', () => {
    if (!latestReportMd) return;
    const blob = new Blob([`# Research Report: ${latestTopic}\n\n${latestReportMd}`], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${latestTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'research'}-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  });
}
