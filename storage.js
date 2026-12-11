const STORAGE_KEY = 'thozhan_ai_state_v1';

const DEFAULT_PROMPTS = [
  {
    id: 'p1',
    category: 'Coding',
    title: 'Design a Scalable API Architecture',
    prompt: 'Design a clean REST + SSE streaming API architecture for a real-time AI companion with rate limiting, auth middleware, and error handling. Include TypeScript code.'
  },
  {
    id: 'p2',
    category: 'Productivity',
    title: '30-Day Product Launch Blueprint',
    prompt: 'Create a 30-day startup launch roadmap with weekly milestones, KPIs, and an organic distribution checklist.'
  },
  {
    id: 'p3',
    category: 'Learning',
    title: 'Explain Complex AI Concepts Simply',
    prompt: 'Explain how Transformer attention, KV caching, and speculative decoding work together using intuitive analogies and a concise summary table.'
  },
  {
    id: 'p4',
    category: 'Creative',
    title: 'Craft SaaS Brand Voice & Taglines',
    prompt: 'Write 5 futuristic, emotionally resonant taglines and hero section copy for an intelligent AI companion platform.'
  },
  {
    id: 'p5',
    category: 'Coding',
    title: 'SQL Analytics Query Optimizer',
    prompt: 'Write an optimized SQL query using CTEs and window functions to compute 7-day rolling retention cohorts and explain the indexing strategy.'
  },
  {
    id: 'p6',
    category: 'Business',
    title: 'Investor Pitch Narrative',
    prompt: 'Structure a crisp 8-slide SaaS investor pitch deck outline covering problem, wedge, moat, traction metrics, and go-to-market.'
  }
];

const DEFAULT_STATE = {
  activeModelId: 'thozhan-smart',
  activeChatId: null,
  chats: [],
  gallery: [],
  customPrompts: [],
  profile: {
    name: 'Explorer',
    role: 'Builder & Creator',
    bio: 'Exploring ideas, code, and creativity with Thozhan AI.',
    avatarInitials: 'EX'
  },
  settings: {
    theme: 'dark',
    glow: 'high',
    systemPrompt: '',
    streamDelayMs: 16
  }
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
      customPrompts: Array.isArray(parsed.customPrompts) ? parsed.customPrompts : []
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function getBuiltinPrompts() {
  return DEFAULT_PROMPTS;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
