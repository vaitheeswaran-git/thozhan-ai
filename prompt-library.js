import { escapeHtml } from '../markdown.js';
import { getBuiltinPrompts, uid } from '../storage.js';

export function initPromptLibrary({ container, getState, save, onUsePrompt, onToast }) {
  let activeCategory = 'All';
  let query = '';

  container.innerHTML = `
    <div class="tool-page">
      <div class="tool-inner">
        <div class="tool-header-card">
          <div class="tool-title-group">
            <h2>Thozhan <span class="gradient-text">Prompt Library</span></h2>
            <p>Launch curated high-impact prompts or save your own reusable prompt templates.</p>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <input id="lib-search-input" class="ui-input" style="width:230px;" placeholder="Filter prompts..." />
          </div>
        </div>

        <div class="tool-panel">
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
            <div id="lib-cat-chips" class="chip-group"></div>
          </div>

          <details style="margin-top:4px; padding:12px; border-radius:12px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle);">
            <summary style="cursor:pointer; font-weight:700; font-size:13.5px;">+ Save New Custom Prompt</summary>
            <div style="display:grid; gap:10px; margin-top:12px;">
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <input id="lib-new-title" class="ui-input" style="flex:1;" placeholder="Prompt title" />
                <select id="lib-new-cat" class="ui-select" style="width:160px;">
                  <option>Coding</option>
                  <option>Productivity</option>
                  <option>Creative</option>
                  <option>Business</option>
                  <option>Learning</option>
                </select>
              </div>
              <textarea id="lib-new-body" class="ui-textarea" rows="3" placeholder="Enter reusable prompt template..."></textarea>
              <button id="lib-save-btn" class="primary-btn" style="width:fit-content;" type="button">Save to Library</button>
            </div>
          </details>
        </div>

        <div id="lib-grid" class="prompt-cards-grid"></div>
      </div>
    </div>
  `;

  const searchEl = container.querySelector('#lib-search-input');
  const catsEl = container.querySelector('#lib-cat-chips');
  const gridEl = container.querySelector('#lib-grid');
  const saveBtn = container.querySelector('#lib-save-btn');
  const titleEl = container.querySelector('#lib-new-title');
  const catEl = container.querySelector('#lib-new-cat');
  const bodyEl = container.querySelector('#lib-new-body');

  function allPrompts() {
    return [...getState().customPrompts, ...getBuiltinPrompts()];
  }

  function render() {
    const items = allPrompts();
    const cats = ['All', ...new Set(items.map((i) => i.category))];

    catsEl.innerHTML = cats.map((c) => `
      <button type="button" class="ui-chip ${c === activeCategory ? 'active' : ''}" data-lib-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>
    `).join('');

    catsEl.querySelectorAll('[data-lib-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        activeCategory = b.dataset.libCat;
        render();
      });
    });

    const filtered = items.filter((p) => {
      const catOk = activeCategory === 'All' || p.category === activeCategory;
      const qOk = !query || p.title.toLowerCase().includes(query) || p.prompt.toLowerCase().includes(query);
      return catOk && qOk;
    });

    gridEl.innerHTML = filtered.map((p) => `
      <div class="prompt-lib-card">
        <div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
            <span class="suggested-card-tag">${escapeHtml(p.category)}</span>
            ${p.custom ? `<button type="button" class="chat-mini-btn" data-del-prompt="${p.id}" title="Delete">🗑️</button>` : ''}
          </div>
          <h4 style="margin:0 0 6px; font-size:15px;">${escapeHtml(p.title)}</h4>
          <p style="margin:0; font-size:13px; color:var(--text-secondary);">${escapeHtml(p.prompt)}</p>
        </div>
        <div style="display:flex; gap:8px; margin-top:6px;">
          <button type="button" class="primary-btn" style="flex:1; padding:8px 12px; font-size:13px;" data-use-prompt="${p.id}">Use in Chat</button>
          <button type="button" class="secondary-btn" data-copy-prompt="${p.id}">Copy</button>
        </div>
      </div>
    `).join('');

    gridEl.querySelectorAll('[data-use-prompt]').forEach((b) => {
      b.addEventListener('click', () => {
        const found = allPrompts().find((x) => x.id === b.dataset.usePrompt);
        if (found) onUsePrompt(found.prompt);
      });
    });

    gridEl.querySelectorAll('[data-copy-prompt]').forEach((b) => {
      b.addEventListener('click', async () => {
        const found = allPrompts().find((x) => x.id === b.dataset.copyPrompt);
        if (!found) return;
        await navigator.clipboard.writeText(found.prompt);
        onToast('Prompt copied');
      });
    });

    gridEl.querySelectorAll('[data-del-prompt]').forEach((b) => {
      b.addEventListener('click', () => {
        const state = getState();
        state.customPrompts = state.customPrompts.filter((x) => x.id !== b.dataset.delPrompt);
        save();
        render();
      });
    });
  }

  searchEl.addEventListener('input', () => {
    query = searchEl.value.trim().toLowerCase();
    render();
  });

  saveBtn.addEventListener('click', () => {
    const title = titleEl.value.trim();
    const prompt = bodyEl.value.trim();
    if (!title || !prompt) {
      onToast('Provide both a title and prompt text.');
      return;
    }
    const state = getState();
    state.customPrompts.unshift({
      id: uid('cp'),
      category: catEl.value,
      title,
      prompt,
      custom: true
    });
    save();
    titleEl.value = '';
    bodyEl.value = '';
    render();
    onToast('Custom prompt saved');
  });

  render();
}
