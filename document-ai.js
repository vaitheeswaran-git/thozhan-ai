import { postStream } from '../api.js';
import { parseDocumentFile } from '../doc-parser.js';
import { attachCodeCopyHandlers, escapeHtml, renderMarkdown } from '../markdown.js';

const SAMPLE_DOC = {
  fileName: 'Q4_AI_Platform_Brief.md',
  type: 'Sample Brief',
  sizeBytes: 1420,
  text: `THOZHAN AI Platform Architecture & Product Brief (Q4 2026)

1. Vision
THOZHAN AI ("Your Intelligent AI Companion") unifies conversational intelligence, multimodal creation, document comprehension, real-time web research, and developer workflows inside one dark-glass SaaS experience.

2. Key Milestones & Metrics
- Latency target: First token under 350ms using SSE streaming.
- Model routing: Supports Thozhan Smart, Thozhan Fast, Thozhan Reasoning, and Thozhan Creative via secure backend environment keys (OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY).
- Security rule: API keys must never be shipped in frontend JavaScript bundles or localStorage.

3. Core Risks & Mitigations
- Risk: Provider downtime or missing credentials. Mitigation: Graceful Demo Placeholder fallback clearly badged in the UI.
- Risk: Large PDF uploads overloading context windows. Mitigation: Client-side extraction + structured chunk truncation to 24,000 chars.`
};

export function initDocumentAI({ container, getState, onToast }) {
  let loadedDoc = null;

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-inner">
        <div class="tool-header-card">
          <div class="tool-title-group">
            <h2>Thozhan <span class="gradient-text">Document AI</span></h2>
            <p>Upload PDF or text documents to summarize, extract key facts, generate structured notes, and ask questions.</p>
          </div>
          <button id="doc-load-sample-btn" class="secondary-btn" type="button">Load Sample Brief</button>
        </div>

        <div class="tool-grid-2">
          <div class="tool-panel">
            <div id="doc-dropzone" class="dropzone" tabindex="0">
              <input id="doc-file-input" type="file" class="hidden" accept=".pdf,.txt,.md,.csv,.json,.log" />
              <div style="font-size:26px; margin-bottom:6px;">📄</div>
              <div style="font-weight:700; font-size:14px;">Drop PDF or text file here</div>
              <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">Supports .pdf, .txt, .md, .csv, .json</div>
            </div>

            <div id="doc-meta-box" class="hidden" style="padding:12px; border-radius:12px; background:rgba(255,255,255,0.04); border:1px solid var(--border-subtle); font-size:13px;"></div>

            <div>
              <label class="field-label">Quick Document Actions</label>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                <button class="secondary-btn" type="button" data-doc-action="summarize">Summarize</button>
                <button class="secondary-btn" type="button" data-doc-action="extract">Extract Key Info</button>
                <button class="secondary-btn" type="button" data-doc-action="notes">Generate Notes</button>
                <button class="secondary-btn" type="button" data-doc-action="explain">Explain Concepts</button>
              </div>
            </div>

            <div>
              <label class="field-label" for="doc-question-input">Ask About This Document</label>
              <textarea id="doc-question-input" class="ui-textarea" rows="3" placeholder="e.g., What are the security rules and latency targets mentioned?"></textarea>
            </div>
            <button id="doc-ask-btn" class="primary-btn" type="button">Ask Document AI</button>
          </div>

          <div class="tool-panel">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <h3 style="margin:0; font-size:16px;">Document Intelligence Output</h3>
              <button id="doc-copy-out-btn" class="secondary-btn" type="button">Copy Output</button>
            </div>
            <div id="doc-output" style="min-height:360px; padding:14px; border-radius:12px; background:rgba(5,8,18,0.65); border:1px solid var(--border-subtle); overflow-y:auto;">
              <span style="color:var(--text-muted);">Upload a document or click <strong>Load Sample Brief</strong>, then choose an action or ask a question.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const dropzone = container.querySelector('#doc-dropzone');
  const fileInput = container.querySelector('#doc-file-input');
  const metaBox = container.querySelector('#doc-meta-box');
  const sampleBtn = container.querySelector('#doc-load-sample-btn');
  const questionEl = container.querySelector('#doc-question-input');
  const askBtn = container.querySelector('#doc-ask-btn');
  const outputEl = container.querySelector('#doc-output');
  const copyBtn = container.querySelector('#doc-copy-out-btn');

  let lastRawOutput = '';

  function setDocument(doc) {
    loadedDoc = doc;
    const words = (doc.text || '').split(/\s+/).filter(Boolean).length;
    metaBox.classList.remove('hidden');
    metaBox.innerHTML = `
      <div style="font-weight:700; color:var(--accent-cyan-bright);">${escapeHtml(doc.fileName)}</div>
      <div style="color:var(--text-secondary); margin-top:4px;">${escapeHtml(doc.type)} • ~${words} words extracted</div>
      <div style="margin-top:6px; font-size:12px; color:var(--text-muted); max-height:60px; overflow:hidden;">${escapeHtml(doc.text.slice(0, 220))}...</div>
    `;
    onToast(`Loaded ${doc.fileName}`);
  }

  async function handleFile(file) {
    if (!file) return;
    try {
      const parsed = await parseDocumentFile(file);
      setDocument(parsed);
    } catch {
      onToast('Failed to parse document');
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    handleFile(fileInput.files?.[0]);
    fileInput.value = '';
  });
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFile(e.dataTransfer.files?.[0]);
  });

  sampleBtn.addEventListener('click', () => setDocument(SAMPLE_DOC));

  async function runDocAction(action, question = '') {
    if (!loadedDoc) {
      onToast('Please upload a document or load the sample first.');
      return;
    }
    lastRawOutput = '';
    outputEl.innerHTML = `<div class="streaming-dots"><span></span><span></span><span></span></div>`;

    try {
      await postStream('/api/tools/document', {
        action,
        fileName: loadedDoc.fileName,
        documentText: loadedDoc.text,
        question,
        modelId: getState().activeModelId
      }, {
        onDelta: (delta) => {
          lastRawOutput += delta;
          outputEl.innerHTML = renderMarkdown(lastRawOutput);
          attachCodeCopyHandlers(outputEl, () => onToast('Code copied'));
        },
        onError: (err) => {
          outputEl.innerHTML = `<p style="color:#f87171;">Error: ${escapeHtml(err)}</p>`;
        }
      });
    } catch (err) {
      outputEl.innerHTML = `<p style="color:#f87171;">Error: ${escapeHtml(err.message)}</p>`;
    }
  }

  container.querySelectorAll('[data-doc-action]').forEach((btn) => {
    btn.addEventListener('click', () => runDocAction(btn.dataset.docAction));
  });

  askBtn.addEventListener('click', () => {
    const q = questionEl.value.trim();
    if (!q) {
      onToast('Enter a question about your document.');
      return;
    }
    runDocAction('qa', q);
  });

  copyBtn.addEventListener('click', async () => {
    if (!lastRawOutput) return;
    await navigator.clipboard.writeText(lastRawOutput);
    onToast('Document analysis copied');
  });
}
