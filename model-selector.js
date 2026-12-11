import { escapeHtml } from './markdown.js';

export function createModelSelector({ getState, save }) {
  const triggerBtn = document.getElementById('model-trigger-btn');
  const menuEl = document.getElementById('model-menu');
  const activeNameEl = document.getElementById('active-model-name');
  const activeBadgeEl = document.getElementById('active-model-badge');

  let models = [
    { id: 'thozhan-smart', name: 'Thozhan Smart', badge: 'Flagship All-Rounder', description: 'Balanced intelligence for coding, research, and daily workflows.', connected: false, mode: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-smart-sim' },
    { id: 'thozhan-fast', name: 'Thozhan Fast', badge: 'Ultra-Low Latency', description: 'Rapid answers, quick summaries, and crisp everyday tasks.', connected: false, mode: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-fast-sim' },
    { id: 'thozhan-reasoning', name: 'Thozhan Reasoning', badge: 'Deep Logic', description: 'Step-by-step analytical reasoning for math, architecture, and debugging.', connected: false, mode: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-reasoning-sim' },
    { id: 'thozhan-creative', name: 'Thozhan Creative', badge: 'Expressive Studio', description: 'Nuanced storytelling, copywriting, brainstorming, and design ideation.', connected: false, mode: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-creative-sim' }
  ];
  let providers = [];

  triggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = menuEl.classList.toggle('open');
    triggerBtn.setAttribute('aria-expanded', String(isOpen));
  });

  document.addEventListener('click', () => {
    menuEl.classList.remove('open');
    triggerBtn.setAttribute('aria-expanded', 'false');
  });

  function setModelsPayload(payload) {
    if (Array.isArray(payload?.models) && payload.models.length) {
      models = payload.models;
    }
    if (Array.isArray(payload?.providers)) {
      providers = payload.providers;
    }
    render();
  }

  function getActiveModel() {
    const state = getState();
    return models.find((m) => m.id === state.activeModelId) || models[0];
  }

  function getProviders() {
    return providers;
  }

  function getModels() {
    return models;
  }

  function render() {
    const state = getState();
    const current = getActiveModel();
    activeNameEl.textContent = current.name;

    if (current.connected) {
      activeBadgeEl.className = 'status-pill connected';
      activeBadgeEl.innerHTML = `<span class="status-dot"></span><span>${escapeHtml(current.provider)}</span>`;
    } else {
      activeBadgeEl.className = 'status-pill demo';
      activeBadgeEl.innerHTML = `<span class="status-dot"></span><span>Demo Placeholder</span>`;
    }

    menuEl.innerHTML = models.map((m) => {
      const selected = m.id === current.id;
      const statusHtml = m.connected
        ? `<span class="status-pill connected"><span class="status-dot"></span>Connected • ${escapeHtml(m.provider)}</span>`
        : `<span class="status-pill demo"><span class="status-dot"></span>Demo Placeholder</span>`;

      return `
        <button class="model-option ${selected ? 'selected' : ''}" type="button" role="option" aria-selected="${selected}" data-model-id="${escapeHtml(m.id)}">
          <div class="model-option-top">
            <span class="model-option-name">${escapeHtml(m.name)}</span>
            ${statusHtml}
          </div>
          <div class="model-option-desc">${escapeHtml(m.description)}</div>
          <div class="model-option-meta">${escapeHtml(m.badge)} • Engine: ${escapeHtml(m.upstreamModel)}</div>
        </button>
      `;
    }).join('');

    menuEl.querySelectorAll('[data-model-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeModelId = btn.dataset.modelId;
        save();
        render();
        menuEl.classList.remove('open');
      });
    });
  }

  render();
  return { setModelsPayload, getActiveModel, getProviders, getModels, render };
}
