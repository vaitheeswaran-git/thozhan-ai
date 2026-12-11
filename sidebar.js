import { escapeHtml } from './markdown.js';

export function createSidebar({ getState, save, onSelectChat, onNewChat, onSelectView, onOpenSettings }) {
  const sidebarEl = document.getElementById('sidebar');
  const backdropEl = document.getElementById('sidebar-backdrop');
  const collapseBtn = document.getElementById('collapse-sidebar-btn');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const newChatBtn = document.getElementById('new-chat-btn');
  const searchInput = document.getElementById('chat-search-input');
  const pinnedSection = document.getElementById('pinned-section');
  const pinnedList = document.getElementById('pinned-chat-list');
  const recentList = document.getElementById('recent-chat-list');
  const navButtons = document.querySelectorAll('.nav-tool-btn[data-view]');
  const settingsBtn = document.getElementById('open-settings-btn');
  const profileBtn = document.getElementById('open-profile-btn');

  let searchQuery = '';

  collapseBtn.addEventListener('click', () => {
    sidebarEl.classList.toggle('collapsed');
  });

  function openMobile() {
    sidebarEl.classList.add('mobile-open');
    backdropEl.classList.add('open');
  }

  function closeMobile() {
    sidebarEl.classList.remove('mobile-open');
    backdropEl.classList.remove('open');
  }

  mobileMenuBtn.addEventListener('click', openMobile);
  backdropEl.addEventListener('click', closeMobile);

  newChatBtn.addEventListener('click', () => {
    onNewChat();
    closeMobile();
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderChats();
  });

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveNav(btn.dataset.view);
      onSelectView(btn.dataset.view);
      closeMobile();
    });
  });

  settingsBtn.addEventListener('click', () => {
    onOpenSettings('settings');
    closeMobile();
  });

  profileBtn.addEventListener('click', () => {
    onOpenSettings('profile');
    closeMobile();
  });

  function setActiveNav(viewName) {
    navButtons.forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  }

  function renderProfile() {
    const { profile } = getState();
    document.getElementById('sidebar-avatar').textContent = (profile.avatarInitials || 'EX').slice(0, 2).toUpperCase();
    document.getElementById('sidebar-user-name').textContent = profile.name || 'Explorer';
    document.getElementById('sidebar-user-role').textContent = profile.role || 'Thozhan Workspace';
  }

  function buildChatItem(chat, activeId) {
    const item = document.createElement('div');
    item.className = `chat-item${chat.id === activeId ? ' active' : ''}`;
    item.innerHTML = `
      <span class="chat-item-title" title="${escapeHtml(chat.title)}">${escapeHtml(chat.title)}</span>
      <div class="chat-item-actions">
        <button class="chat-mini-btn ${chat.pinned ? 'pinned' : ''}" data-pin title="${chat.pinned ? 'Unpin' : 'Pin'}">📌</button>
        <button class="chat-mini-btn" data-rename title="Rename">✏️</button>
        <button class="chat-mini-btn" data-delete title="Delete">🗑️</button>
      </div>
    `;

    item.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      onSelectChat(chat.id);
      closeMobile();
    });

    item.querySelector('[data-pin]').addEventListener('click', (e) => {
      e.stopPropagation();
      chat.pinned = !chat.pinned;
      save();
      renderChats();
    });

    item.querySelector('[data-rename]').addEventListener('click', (e) => {
      e.stopPropagation();
      const next = window.prompt('Rename conversation:', chat.title);
      if (next && next.trim()) {
        chat.title = next.trim().slice(0, 64);
        save();
        renderChats();
      }
    });

    item.querySelector('[data-delete]').addEventListener('click', (e) => {
      e.stopPropagation();
      const state = getState();
      state.chats = state.chats.filter((c) => c.id !== chat.id);
      if (state.activeChatId === chat.id) {
        state.activeChatId = state.chats[0]?.id || null;
      }
      save();
      renderChats();
      onSelectChat(state.activeChatId);
    });

    return item;
  }

  function renderChats() {
    const state = getState();
    const filtered = state.chats
      .filter((c) => {
        if (!searchQuery) return true;
        const inTitle = c.title.toLowerCase().includes(searchQuery);
        const inMsg = (c.messages || []).some((m) => (m.content || '').toLowerCase().includes(searchQuery));
        return inTitle || inMsg;
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    const pinned = filtered.filter((c) => c.pinned);
    const recent = filtered.filter((c) => !c.pinned);

    pinnedList.innerHTML = '';
    recentList.innerHTML = '';

    if (pinned.length > 0) {
      pinnedSection.classList.remove('hidden');
      pinned.forEach((c) => pinnedList.appendChild(buildChatItem(c, state.activeChatId)));
    } else {
      pinnedSection.classList.add('hidden');
    }

    if (recent.length === 0 && pinned.length === 0) {
      recentList.innerHTML = `<div style="padding: 8px 10px; font-size: 12.5px; color: var(--text-muted);">${searchQuery ? 'No matching chats' : 'No conversations yet'}</div>`;
    } else {
      recent.forEach((c) => recentList.appendChild(buildChatItem(c, state.activeChatId)));
    }
  }

  return { renderChats, renderProfile, setActiveNav };
}
