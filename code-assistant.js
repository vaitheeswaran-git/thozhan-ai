import { postStream } from '../api.js';
import { attachCodeCopyHandlers, escapeHtml, renderMarkdown } from '../markdown.js';

const LANGUAGES = ['TypeScript', 'JavaScript', 'Python', 'C#', 'Java', 'C++', 'Go', 'Rust', 'SQL', 'HTML/CSS', 'Bash'];
const ACTIONS = [
  { id: 'generate', label: 'Generate Code' },
  { id: 'debug', label: 'Debug Code' },
  { id: 'explain', label: 'Explain Code' }
];

export function initCodeAssistant({ container, getState, onToast }) {
  let selectedAction = 'generate';
  let lastRaw = '';

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-inner">
        <div class="tool-header-card">
          <div class="tool-title-group">
            <h2>Thozhan <span class="gradient-text">Code Assistant</span></h2>
            <p>Generate production code, diagnose tricky bugs, and get crystal-clear walkthroughs across 11 programming languages.</p>
          </div>
          <select id="code-lang-select" class="ui-select" style="width:180px;"></select>
        </div>

        <div class="tool-grid-2">
          <div class="tool-panel">
            <div>
              <label class="field-label">Mode</label>
              <div id="code-action-chips" class="chip-group"></div>
            </div>

            <div>
              <label class="field-label" for="code-prompt-input">Instructions / Goal</label>
              <textarea id="code-prompt-input" class="ui-textarea" rows="3" placeholder="e.g., Write an async retry utility with exponential backoff and AbortSignal support"></textarea>
            </div>

            <div>
              <label class="field-label" for="code-context-input">Source Code (for Debug / Explain)</label>
              <textarea id="code-context-input" class="ui-textarea" rows="9" style="font-family:var(--font-mono); font-size:13px;" placeholder="Paste your code snippet here..."></textarea>
            </div>

            <button id="code-run-btn" class="primary-btn" type="button">Run Code Assistant</button>
          </div>

          <div class="tool-panel">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <h3 style="margin:0; font-size:16px;">Assistant Output</h3>
              <button id="code-copy-all-btn" class="secondary-btn" type="button">Copy Output</button>
            </div>
            <div id="code-output" style="min-height:420px; padding:14px; border-radius:12px; background:rgba(5,8,18,0.72); border:1px solid var(--border-subtle); overflow-y:auto;">
              <span style="color:var(--text-muted);">Choose a language and mode, enter instructions or paste code, and click <strong>Run Code Assistant</strong>.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const langSelect = container.querySelector('#code-lang-select');
  const actionChips = container.querySelector('#code-action-chips');
  const promptEl = container.querySelector('#code-prompt-input');
  const codeEl = container.querySelector('#code-context-input');
  const runBtn = container.querySelector('#code-run-btn');
  const outputEl = container.querySelector('#code-output');
  const copyBtn = container.querySelector('#code-copy-all-btn');

  langSelect.innerHTML = LANGUAGES.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('');

  function renderChips() {
    actionChips.innerHTML = ACTIONS.map((a) => `
      <button type="button" class="ui-chip ${a.id === selectedAction ? 'active' : ''}" data-code-act="${a.id}">${a.label}</button>
    `).join('');
    actionChips.querySelectorAll('[data-code-act]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedAction = b.dataset.codeAct;
        renderChips();
      });
    });
  }

  runBtn.addEventListener('click', async () => {
    const prompt = promptEl.value.trim();
    const code = codeEl.value.trim();
    if (!prompt && !code) {
      onToast('Enter instructions or paste code first.');
      return;
    }

    lastRaw = '';
    runBtn.disabled = true;
    runBtn.textContent = 'Processing...';
    outputEl.innerHTML = `<div class="streaming-dots"><span></span><span></span><span></span></div>`;

    try {
      await postStream('/api/tools/code', {
        action: selectedAction,
        language: langSelect.value,
        prompt,
        code,
        modelId: getState().activeModelId === 'thozhan-fast' ? 'thozhan-fast' : 'thozhan-reasoning'
      }, {
        onDelta: (delta) => {
          lastRaw += delta;
          outputEl.innerHTML = renderMarkdown(lastRaw);
          attachCodeCopyHandlers(outputEl, () => onToast('Code copied'));
        },
        onError: (err) => {
          outputEl.innerHTML = `<p style="color:#f87171;">Error: ${escapeHtml(err)}</p>`;
        }
      });
    } catch (err) {
      outputEl.innerHTML = `<p style="color:#f87171;">Error: ${escapeHtml(err.message)}</p>`;
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = 'Run Code Assistant';
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastRaw) return;
    await navigator.clipboard.writeText(lastRaw);
    onToast('Code output copied');
  });

  renderChips();
}
