import { fetchModels } from './api.js';
import { createChatView } from './chat-view.js';
import { createModelSelector } from './model-selector.js';
import { createSidebar } from './sidebar.js';
import { loadState, saveState } from './storage.js';
import { initCodeAssistant } from './tools/code-assistant.js';
import { initDocumentAI } from './tools/document-ai.js';
import { initImageStudio } from './tools/image-studio.js';
import { initPromptLibrary } from './tools/prompt-library.js';
import { createSettingsModal } from './tools/settings-modal.js';
import { initWebResearch } from './tools/web-research.js';

const VIEW_LABELS = {
  chat: 'Chat Workspace',
  'image-studio': 'Image Studio',
  'document-ai': 'Document AI',
  'web-research': 'Web Research',
  'code-assistant': 'Code Assistant',
  'prompt-library': 'Prompt Library'
};

const state = loadState();
const save = () => saveState(state);
const getState = () => state;

const toastEl = document.getElementById('toast');
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

const modelSelector = createModelSelector({ getState, save });

let chatView;
let sidebar;

function switchView(viewName) {
  document.querySelectorAll('.view-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `view-${viewName}`);
  });
  sidebar.setActiveNav(viewName);
  document.getElementById('header-view-pill').textContent = VIEW_LABELS[viewName] || 'Workspace';
}

const settingsModal = createSettingsModal({
  getState,
  save,
  getProviders: modelSelector.getProviders,
  getModels: modelSelector.getModels,
  onProfileUpdated: () => {
    sidebar.renderProfile();
    chatView.render();
  },
  onToast: showToast
});

sidebar = createSidebar({
  getState,
  save,
  onSelectChat: (chatId) => {
    state.activeChatId = chatId;
    save();
    sidebar.renderChats();
    switchView('chat');
    chatView.render();
  },
  onNewChat: () => {
    state.activeChatId = null;
    save();
    sidebar.renderChats();
    switchView('chat');
    chatView.render();
  },
  onSelectView: (viewName) => switchView(viewName),
  onOpenSettings: (tab) => settingsModal.open(tab)
});

chatView = createChatView({
  getState,
  save,
  onChatsChanged: () => sidebar.renderChats(),
  onToast: showToast,
  getActiveModel: modelSelector.getActiveModel
});

document.getElementById('header-settings-btn').addEventListener('click', () => settingsModal.open('settings'));

// Initialize AI Tools
initImageStudio({
  container: document.getElementById('view-image-studio'),
  getState,
  save,
  onToast: showToast
});

initDocumentAI({
  container: document.getElementById('view-document-ai'),
  getState,
  onToast: showToast
});

initWebResearch({
  container: document.getElementById('view-web-research'),
  onToast: showToast
});

initCodeAssistant({
  container: document.getElementById('view-code-assistant'),
  getState,
  onToast: showToast
});

initPromptLibrary({
  container: document.getElementById('view-prompt-library'),
  getState,
  save,
  onUsePrompt: (promptText) => {
    state.activeChatId = null;
    save();
    sidebar.renderChats();
    switchView('chat');
    chatView.render();
    chatView.prefillAndOpen(promptText, false);
    showToast('Prompt loaded into chat');
  },
  onToast: showToast
});

// Initial Render
sidebar.renderProfile();
sidebar.renderChats();
chatView.render();

// Fetch backend model & provider connection status (never exposes API keys)
fetchModels()
  .then((payload) => modelSelector.setModelsPayload(payload))
  .catch(() => {
    showToast('Backend offline — running UI shell');
  });
