import { escapeHtml } from '../markdown.js';

export function createSettingsModal({ getState, save, getProviders, getModels, onProfileUpdated, onToast }) {
  const overlay = document.getElementById('settings-modal');
  const card = document.getElementById('settings-modal-card');

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  function close() {
    overlay.classList.remove('open');
  }

  function applyThemeSettings() {
    const { settings } = getState();
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark');
    document.documentElement.setAttribute('data-glow', settings.glow || 'high');
  }

  function open(tab = 'settings') {
    const state = getState();
    const providers = getProviders();
    const models = getModels();

    const providersHtml = providers.map((p) => `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle);">
        <div>
          <div style="font-weight:700; font-size:13.5px;">${escapeHtml(p.name)}</div>
          <div style="font-size:11.5px; color:var(--text-muted);">Server Env: <code>${escapeHtml(p.envVar)}</code></div>
        </div>
        <span class="status-pill ${p.connected ? 'connected' : 'demo'}">
          <span class="status-dot"></span>
          ${p.connected ? 'Connected (Live)' : 'Demo Placeholder'}
        </span>
      </div>
    `).join('');

    const modelsHtml = models.map((m) => `
      <div style="display:flex; align-items:center; justify-content:space-between; font-size:12.5px; padding:6px 0; border-bottom:1px solid var(--border-subtle);">
        <span><strong>${escapeHtml(m.name)}</strong> → <code>${escapeHtml(m.upstreamModel)}</code></span>
        <span class="status-pill ${m.connected ? 'connected' : 'demo'}">${m.connected ? escapeHtml(m.provider) : 'Demo'}</span>
      </div>
    `).join('');

    card.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px;">
        <div>
          <h2 id="modal-title" style="margin:0; font-size:20px;">${tab === 'profile' ? 'User Profile' : 'Settings & AI Architecture'}</h2>
          <p style="margin:2px 0 0; font-size:12.5px; color:var(--text-secondary);">THOZHAN AI • Secure Workspace Configuration</p>
        </div>
        <button id="modal-close-btn" class="icon-btn" type="button" aria-label="Close">✕</button>
      </div>

      <div style="display:grid; gap:14px;">
        <div style="padding:14px; border-radius:14px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); display:grid; gap:10px;">
          <div style="font-weight:700; font-size:14px;">Profile Identity</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div>
              <label class="field-label" for="prof-name">Display Name</label>
              <input id="prof-name" class="ui-input" value="${escapeHtml(state.profile.name)}" />
            </div>
            <div>
              <label class="field-label" for="prof-role">Role / Title</label>
              <input id="prof-role" class="ui-input" value="${escapeHtml(state.profile.role)}" />
            </div>
          </div>
          <div>
            <label class="field-label" for="prof-initials">Avatar Initials (2 chars)</label>
            <input id="prof-initials" class="ui-input" maxlength="2" style="width:110px;" value="${escapeHtml(state.profile.avatarInitials)}" />
          </div>
        </div>

        <div style="padding:14px; border-radius:14px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); display:grid; gap:10px;">
          <div style="font-weight:700; font-size:14px;">Appearance & Companion Behavior</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div>
              <label class="field-label" for="set-theme">Theme</label>
              <select id="set-theme" class="ui-select">
                <option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>Cosmic Dark (Default)</option>
                <option value="midnight" ${state.settings.theme === 'midnight' ? 'selected' : ''}>Deep Void</option>
                <option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>Daylight Glass</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="set-glow">Ambient Glow</label>
              <select id="set-glow" class="ui-select">
                <option value="high" ${state.settings.glow === 'high' ? 'selected' : ''}>Futuristic Glow</option>
                <option value="low" ${state.settings.glow === 'low' ? 'selected' : ''}>Minimal Subtle</option>
              </select>
            </div>
          </div>
          <div>
            <label class="field-label" for="set-sys">Custom System Instructions</label>
            <textarea id="set-sys" class="ui-textarea" rows="2" placeholder="Optional custom persona or formatting instructions...">${escapeHtml(state.settings.systemPrompt || '')}</textarea>
          </div>
        </div>

        <div style="padding:14px; border-radius:14px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle); display:grid; gap:10px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="font-weight:700; font-size:14px;">Backend AI Providers (Zero Frontend Keys)</span>
            <span style="font-size:11.5px; color:var(--text-muted);">Configured in server <code>.env</code></span>
          </div>
          ${providersHtml || '<div style="font-size:12.5px; color:var(--text-muted);">Checking backend provider status...</div>'}
          <div style="margin-top:4px;">${modelsHtml}</div>
          <div style="font-size:12px; color:var(--text-secondary);">
            To connect real AI models, copy <code>.env.example</code> to <code>.env</code> in the project root, set <code>OPENAI_API_KEY</code>, <code>GEMINI_API_KEY</code>, or <code>ANTHROPIC_API_KEY</code>, and restart the backend server. Keys never touch the browser.
          </div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap;">
        <button id="export-chats-btn" class="secondary-btn" type="button">Export Chats (.json)</button>
        <div style="display:flex; gap:10px;">
          <button id="modal-cancel-btn" class="secondary-btn" type="button">Close</button>
          <button id="modal-save-btn" class="primary-btn" type="button">Save Changes</button>
        </div>
      </div>
    `;

    card.querySelector('#modal-close-btn').addEventListener('click', close);
    card.querySelector('#modal-cancel-btn').addEventListener('click', close);

    card.querySelector('#export-chats-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(getState().chats, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thozhan-conversations.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    card.querySelector('#modal-save-btn').addEventListener('click', () => {
      const name = card.querySelector('#prof-name').value.trim() || 'Explorer';
      const role = card.querySelector('#prof-role').value.trim() || 'Builder & Creator';
      const initials = (card.querySelector('#prof-initials').value.trim() || name.slice(0, 2)).toUpperCase();

      state.profile.name = name;
      state.profile.role = role;
      state.profile.avatarInitials = initials;
      state.settings.theme = card.querySelector('#set-theme').value;
      state.settings.glow = card.querySelector('#set-glow').value;
      state.settings.systemPrompt = card.querySelector('#set-sys').value.trim();

      save();
      applyThemeSettings();
      onProfileUpdated();
      close();
      onToast('Settings & profile saved');
    });

    overlay.classList.add('open');
  }

  applyThemeSettings();
  return { open, close, applyThemeSettings };
}
