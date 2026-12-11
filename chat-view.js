import { postStream } from './api.js';
import { parseDocumentFile } from './doc-parser.js';
import { attachCodeCopyHandlers, escapeHtml, renderMarkdown } from './markdown.js';
import { uid } from './storage.js';

const SUGGESTED_CARDS = [
  {
    tag: 'Engineering',
    title: 'Architect a real-time SSE AI backend',
    sub: 'Design endpoints, streaming, and error recovery',
    prompt: 'Design a clean REST + SSE streaming API architecture for a modern AI companion with TypeScript client examples.'
  },
  {
    tag: 'Strategy',
    title: 'Build a 30-day startup launch roadmap',
    sub: 'Weekly milestones, retention loops, and metrics',
    prompt: 'Create a 30-day product launch plan for a futuristic SaaS startup with concrete weekly milestones and KPIs.'
  },
  {
    tag: 'Writing',
    title: 'Craft a compelling product launch narrative',
    sub: 'Hero copy, taglines, and storytelling',
    prompt: 'Write an inspiring product launch announcement and 3 futuristic taglines for THOZHAN AI.'
  },
  {
    tag: 'Deep Reasoning',
    title: 'Compare SQL window functions vs CTEs',
    sub: 'Query patterns, indexes, and pitfalls',
    prompt: 'Write a SQL query using CTEs and window functions for 7-day user retention and explain how to optimize it.'
  }
];

export function createChatView({ getState, save, onChatsChanged, onToast, getActiveModel }) {
  const welcomeEl = document.getElementById('welcome-screen');
  const suggestedEl = document.getElementById('suggested-prompts');
  const listEl = document.getElementById('message-list');
  const scrollEl = document.getElementById('chat-scroll');
  const inputEl = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  const sendLabel = document.getElementById('send-btn-label');
  const previewsEl = document.getElementById('composer-previews');
  const fileInput = document.getElementById('file-upload-input');
  const imageInput = document.getElementById('image-upload-input');
  const attachFileBtn = document.getElementById('attach-file-btn');
  const attachImageBtn = document.getElementById('attach-image-btn');
  const micBtn = document.getElementById('mic-btn');

  let pendingAttachments = [];
  let activeAbort = null;
  let isStreaming = false;
  let recognition = null;
  let isRecording = false;

  // Render suggested prompt cards
  suggestedEl.innerHTML = SUGGESTED_CARDS.map((c, idx) => `
    <button class="suggested-card" type="button" data-card-idx="${idx}">
      <span class="suggested-card-tag">${escapeHtml(c.tag)}</span>
      <span class="suggested-card-title">${escapeHtml(c.title)}</span>
      <span class="suggested-card-sub">${escapeHtml(c.sub)}</span>
    </button>
  `).join('');

  suggestedEl.querySelectorAll('[data-card-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = SUGGESTED_CARDS[Number(btn.dataset.cardIdx)];
      if (card) sendMessage(card.prompt);
    });
  });

  function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + 'px';
  }

  inputEl.addEventListener('input', autoResize);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming) sendMessage();
    }
  });

  sendBtn.addEventListener('click', () => {
    if (isStreaming && activeAbort) {
      activeAbort.abort();
      return;
    }
    sendMessage();
  });

  attachFileBtn.addEventListener('click', () => fileInput.click());
  attachImageBtn.addEventListener('click', () => imageInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const parsed = await parseDocumentFile(file);
      pendingAttachments.push({
        id: uid('att'),
        kind: 'file',
        name: parsed.fileName,
        content: parsed.text.slice(0, 14000)
      });
      renderPreviews();
      onToast(`Attached ${parsed.fileName}`);
    } catch {
      onToast('Could not read attached file');
    }
  });

  imageInput.addEventListener('change', () => {
    const file = imageInput.files?.[0];
    imageInput.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      pendingAttachments.push({
        id: uid('img'),
        kind: 'image',
        name: file.name,
        dataUrl: String(reader.result || '')
      });
      renderPreviews();
      onToast(`Image attached: ${file.name}`);
    };
    reader.readAsDataURL(file);
  });

  // Voice input via Web Speech API
  micBtn.addEventListener('click', () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      onToast('Voice dictation is not supported in this browser.');
      return;
    }
    if (isRecording && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    isRecording = true;
    micBtn.classList.add('recording');
    onToast('Listening... speak now');

    const baseText = inputEl.value ? inputEl.value + ' ' : '';
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      inputEl.value = baseText + transcript;
      autoResize();
    };
    recognition.onerror = () => {
      isRecording = false;
      micBtn.classList.remove('recording');
    };
    recognition.onend = () => {
      isRecording = false;
      micBtn.classList.remove('recording');
    };
    recognition.start();
  });

  function renderPreviews() {
    if (pendingAttachments.length === 0) {
      previewsEl.classList.add('hidden');
      previewsEl.innerHTML = '';
      return;
    }
    previewsEl.classList.remove('hidden');
    previewsEl.innerHTML = pendingAttachments.map((att) => `
      <div class="preview-pill">
        ${att.kind === 'image' ? `<img src="${att.dataUrl}" alt="${escapeHtml(att.name)}" />` : `<span>📄</span>`}
        <span>${escapeHtml(att.name)}</span>
        <button type="button" data-remove-att="${att.id}" title="Remove" style="color: var(--text-muted); font-weight: 700;">×</button>
      </div>
    `).join('');

    previewsEl.querySelectorAll('[data-remove-att]').forEach((b) => {
      b.addEventListener('click', () => {
        pendingAttachments = pendingAttachments.filter((a) => a.id !== b.dataset.removeAtt);
        renderPreviews();
      });
    });
  }

  function ensureActiveChat(firstPrompt) {
    const state = getState();
    let chat = state.chats.find((c) => c.id === state.activeChatId);
    if (!chat) {
      const cleanTitle = (firstPrompt || 'New Conversation').replace(/\s+/g, ' ').trim().slice(0, 44);
      chat = {
        id: uid('chat'),
        title: cleanTitle || 'New Conversation',
        pinned: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: []
      };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
      save();
      onChatsChanged();
    }
    return chat;
  }

  function setStreamingUi(active) {
    isStreaming = active;
    if (active) {
      sendBtn.classList.add('stop-mode');
      sendLabel.textContent = 'Stop';
    } else {
      sendBtn.classList.remove('stop-mode');
      sendLabel.textContent = 'Send';
    }
  }

  function render() {
    const state = getState();
    const chat = state.chats.find((c) => c.id === state.activeChatId);

    if (!chat || chat.messages.length === 0) {
      welcomeEl.classList.remove('hidden');
      listEl.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }

    welcomeEl.classList.add('hidden');
    listEl.classList.remove('hidden');

    listEl.innerHTML = chat.messages.map((m, idx) => renderMessageHtml(m, idx === chat.messages.length - 1)).join('');
    attachCodeCopyHandlers(listEl, () => onToast('Code copied to clipboard'));

    // Bind message action buttons
    listEl.querySelectorAll('[data-msg-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = chat.messages.find((x) => x.id === btn.dataset.msgCopy);
        if (!msg) return;
        await navigator.clipboard.writeText(msg.content || '');
        onToast('Response copied');
      });
    });

    listEl.querySelectorAll('[data-msg-like]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = chat.messages.find((x) => x.id === btn.dataset.msgLike);
        if (!msg) return;
        msg.feedback = msg.feedback === 'like' ? null : 'like';
        save();
        render();
      });
    });

    listEl.querySelectorAll('[data-msg-dislike]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = chat.messages.find((x) => x.id === btn.dataset.msgDislike);
        if (!msg) return;
        msg.feedback = msg.feedback === 'dislike' ? null : 'dislike';
        save();
        render();
      });
    });

    listEl.querySelectorAll('[data-msg-regen]').forEach((btn) => {
      btn.addEventListener('click', () => regenerateLastResponse());
    });

    scrollEl.scrollTop = scrollEl.scrollHeight;
  }

  function renderMessageHtml(msg, isLast) {
    const state = getState();
    if (msg.role === 'user') {
      const attsHtml = (msg.attachments || []).length
        ? `<div class="message-attachments">${msg.attachments.map((a) =>
            a.kind === 'image'
              ? `<img class="attachment-thumb" src="${a.dataUrl}" alt="${escapeHtml(a.name)}" />`
              : `<span class="attachment-chip">📄 ${escapeHtml(a.name)}</span>`
          ).join('')}</div>`
        : '';

      return `
        <div class="message-row user">
          <div class="message-bubble">
            ${attsHtml}
            <div>${escapeHtml(msg.content).replace(/\n/g, '<br />')}</div>
          </div>
          <div class="user-avatar" style="margin-top: 2px;">${escapeHtml(state.profile.avatarInitials || 'EX')}</div>
        </div>
      `;
    }

    const modeBadge = msg.mode === 'connected'
      ? `<span class="status-pill connected"><span class="status-dot"></span>${escapeHtml(msg.provider || 'Connected')}</span>`
      : `<span class="status-pill demo"><span class="status-dot"></span>Demo Mode</span>`;

    const bodyHtml = msg.streaming && !msg.content
      ? `<div class="streaming-dots"><span></span><span></span><span></span></div>`
      : renderMarkdown(msg.content || '');

    return `
      <div class="message-row assistant" data-message-id="${msg.id}">
        <div class="message-avatar">
          <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
            <path d="M32 10L39 25L54 32L39 39L32 54L25 39L10 32L25 25L32 10Z" fill="#22d3ee"/>
          </svg>
        </div>
        <div class="message-bubble">
          <div class="message-meta-bar">
            <span><strong style="color: var(--text-primary);">${escapeHtml(msg.modelName || 'Thozhan AI')}</strong></span>
            ${modeBadge}
          </div>
          <div class="assistant-content">${bodyHtml}</div>
          ${msg.streaming ? '' : `
            <div class="message-actions">
              <button class="msg-action-btn" type="button" data-msg-copy="${msg.id}" title="Copy response">Copy</button>
              ${isLast ? `<button class="msg-action-btn" type="button" data-msg-regen="${msg.id}" title="Regenerate response">Regenerate</button>` : ''}
              <button class="msg-action-btn ${msg.feedback === 'like' ? 'active-like' : ''}" type="button" data-msg-like="${msg.id}" title="Helpful">👍</button>
              <button class="msg-action-btn ${msg.feedback === 'dislike' ? 'active-dislike' : ''}" type="button" data-msg-dislike="${msg.id}" title="Needs work">👎</button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  async function sendMessage(overridePrompt) {
    const rawText = typeof overridePrompt === 'string' ? overridePrompt : inputEl.value;
    const text = rawText.trim();
    if (!text && pendingAttachments.length === 0) return;

    const atts = [...pendingAttachments];
    if (typeof overridePrompt !== 'string') {
      inputEl.value = '';
      autoResize();
    }
    pendingAttachments = [];
    renderPreviews();

    const chat = ensureActiveChat(text || atts[0]?.name || 'New Chat');
    chat.messages.push({
      id: uid('u'),
      role: 'user',
      content: text || 'Please analyze the attached item.',
      attachments: atts
    });
    chat.updatedAt = Date.now();
    save();
    onChatsChanged();

    await streamAssistantReply(chat);
  }

  async function regenerateLastResponse() {
    if (isStreaming) return;
    const state = getState();
    const chat = state.chats.find((c) => c.id === state.activeChatId);
    if (!chat || chat.messages.length === 0) return;
    if (chat.messages[chat.messages.length - 1].role === 'assistant') {
      chat.messages.pop();
    }
    save();
    await streamAssistantReply(chat);
  }

  async function streamAssistantReply(chat) {
    const state = getState();
    const activeModel = getActiveModel();
    const assistantMsg = {
      id: uid('a'),
      role: 'assistant',
      content: '',
      streaming: true,
      modelName: activeModel?.name || 'Thozhan Smart',
      provider: activeModel?.provider || 'Demo Simulator',
      mode: activeModel?.mode || 'demo',
      feedback: null
    };
    chat.messages.push(assistantMsg);
    render();

    const historyPayload = chat.messages
      .filter((m) => !m.streaming)
      .map((m) => {
        let content = m.content;
        if (m.attachments && m.attachments.length) {
          const attDesc = m.attachments.map((a) =>
            a.kind === 'file'
              ? `\n[Attached File: ${a.name}]\n${a.content}\n[/Attached File]`
              : `\n[Attached Image: ${a.name}]`
          ).join('\n');
          content += attDesc;
        }
        return { role: m.role, content };
      });

    activeAbort = new AbortController();
    setStreamingUi(true);

    try {
      await postStream(
        '/api/chat/stream',
        {
          modelId: state.activeModelId,
          systemPrompt: state.settings.systemPrompt || '',
          demoDelayMs: Number(state.settings.streamDelayMs ?? 16),
          messages: historyPayload
        },
        {
          onMeta: (meta) => {
            assistantMsg.modelName = meta.modelName || assistantMsg.modelName;
            assistantMsg.provider = meta.provider || assistantMsg.provider;
            assistantMsg.mode = meta.mode || assistantMsg.mode;
          },
          onDelta: (delta) => {
            assistantMsg.content += delta;
            const rowContent = listEl.querySelector(`[data-message-id="${assistantMsg.id}"] .assistant-content`);
            if (rowContent) {
              rowContent.innerHTML = renderMarkdown(assistantMsg.content);
              attachCodeCopyHandlers(rowContent, () => onToast('Code copied to clipboard'));
              scrollEl.scrollTop = scrollEl.scrollHeight;
            }
          },
          onError: (errMsg) => {
            assistantMsg.content += `\n\n> **Provider Notice:** ${errMsg}`;
          }
        },
        activeAbort.signal
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        assistantMsg.content += assistantMsg.content ? '\n\n_[Generation stopped]_' : '_[Generation stopped]_';
      } else {
        assistantMsg.content += `\n\n> **Connection Error:** ${err.message}`;
      }
    } finally {
      assistantMsg.streaming = false;
      chat.updatedAt = Date.now();
      activeAbort = null;
      setStreamingUi(false);
      save();
      render();
      onChatsChanged();
    }
  }

  function prefillAndOpen(promptText, autoSend = false) {
    if (autoSend) {
      sendMessage(promptText);
    } else {
      inputEl.value = promptText;
      autoResize();
      inputEl.focus();
    }
  }

  return { render, sendMessage, prefillAndOpen };
}
