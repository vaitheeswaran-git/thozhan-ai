const STARTED_AT = Date.now();

export function getEnv(key) {
  return String(process.env[key] || '').trim();
}

export function hasKey(key) {
  const val = getEnv(key);
  return Boolean(val) && !val.toLowerCase().startsWith('your-');
}

export function buildProvidersSummary() {
  return [
    {
      id: 'openai',
      name: 'OpenAI',
      envVar: 'OPENAI_API_KEY',
      connected: hasKey('OPENAI_API_KEY'),
      capabilities: ['Chat', 'Reasoning', 'Vision', 'Image Studio']
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      envVar: 'GEMINI_API_KEY',
      connected: hasKey('GEMINI_API_KEY'),
      capabilities: ['Chat', 'Fast Inference', 'Reasoning', 'Documents']
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude',
      envVar: 'ANTHROPIC_API_KEY',
      connected: hasKey('ANTHROPIC_API_KEY'),
      capabilities: ['Chat', 'Creative Writing', 'Code', 'Analysis']
    }
  ];
}

export function resolveModel(modelId = 'thozhan-smart') {
  const openai = hasKey('OPENAI_API_KEY');
  const gemini = hasKey('GEMINI_API_KEY');
  const claude = hasKey('ANTHROPIC_API_KEY');

  const id = String(modelId || 'thozhan-smart').toLowerCase();

  if (id === 'thozhan-fast') {
    if (gemini) return { id, name: 'Thozhan Fast', badge: 'Ultra-Low Latency', description: 'Rapid answers, quick summaries, and crisp everyday tasks.', providerId: 'gemini', provider: 'Google Gemini', upstreamModel: getEnv('THOZHAN_FAST_MODEL') || 'gemini-2.0-flash', connected: true, mode: 'connected' };
    if (openai) return { id, name: 'Thozhan Fast', badge: 'Ultra-Low Latency', description: 'Rapid answers, quick summaries, and crisp everyday tasks.', providerId: 'openai', provider: 'OpenAI', upstreamModel: getEnv('THOZHAN_FAST_MODEL') || 'gpt-4o-mini', connected: true, mode: 'connected' };
    if (claude) return { id, name: 'Thozhan Fast', badge: 'Ultra-Low Latency', description: 'Rapid answers, quick summaries, and crisp everyday tasks.', providerId: 'anthropic', provider: 'Anthropic Claude', upstreamModel: getEnv('THOZHAN_FAST_MODEL') || 'claude-3-5-haiku-latest', connected: true, mode: 'connected' };
    return { id, name: 'Thozhan Fast', badge: 'Ultra-Low Latency', description: 'Rapid answers, quick summaries, and crisp everyday tasks.', providerId: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-fast-sim', connected: false, mode: 'demo' };
  }

  if (id === 'thozhan-reasoning') {
    if (openai) return { id, name: 'Thozhan Reasoning', badge: 'Deep Logic', description: 'Step-by-step analytical reasoning for math, architecture, and debugging.', providerId: 'openai', provider: 'OpenAI', upstreamModel: getEnv('THOZHAN_REASONING_MODEL') || 'o3-mini', connected: true, mode: 'connected' };
    if (claude) return { id, name: 'Thozhan Reasoning', badge: 'Deep Logic', description: 'Step-by-step analytical reasoning for math, architecture, and debugging.', providerId: 'anthropic', provider: 'Anthropic Claude', upstreamModel: getEnv('THOZHAN_REASONING_MODEL') || 'claude-3-7-sonnet-latest', connected: true, mode: 'connected' };
    if (gemini) return { id, name: 'Thozhan Reasoning', badge: 'Deep Logic', description: 'Step-by-step analytical reasoning for math, architecture, and debugging.', providerId: 'gemini', provider: 'Google Gemini', upstreamModel: getEnv('THOZHAN_REASONING_MODEL') || 'gemini-2.5-pro-preview-03-25', connected: true, mode: 'connected' };
    return { id, name: 'Thozhan Reasoning', badge: 'Deep Logic', description: 'Step-by-step analytical reasoning for math, architecture, and debugging.', providerId: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-reasoning-sim', connected: false, mode: 'demo' };
  }

  if (id === 'thozhan-creative') {
    if (claude) return { id, name: 'Thozhan Creative', badge: 'Expressive Studio', description: 'Nuanced storytelling, copywriting, brainstorming, and design ideation.', providerId: 'anthropic', provider: 'Anthropic Claude', upstreamModel: getEnv('THOZHAN_CREATIVE_MODEL') || 'claude-3-5-sonnet-latest', connected: true, mode: 'connected' };
    if (openai) return { id, name: 'Thozhan Creative', badge: 'Expressive Studio', description: 'Nuanced storytelling, copywriting, brainstorming, and design ideation.', providerId: 'openai', provider: 'OpenAI', upstreamModel: getEnv('THOZHAN_CREATIVE_MODEL') || 'gpt-4o', connected: true, mode: 'connected' };
    if (gemini) return { id, name: 'Thozhan Creative', badge: 'Expressive Studio', description: 'Nuanced storytelling, copywriting, brainstorming, and design ideation.', providerId: 'gemini', provider: 'Google Gemini', upstreamModel: getEnv('THOZHAN_CREATIVE_MODEL') || 'gemini-2.0-flash', connected: true, mode: 'connected' };
    return { id, name: 'Thozhan Creative', badge: 'Expressive Studio', description: 'Nuanced storytelling, copywriting, brainstorming, and design ideation.', providerId: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-creative-sim', connected: false, mode: 'demo' };
  }

  if (openai) return { id: 'thozhan-smart', name: 'Thozhan Smart', badge: 'Flagship All-Rounder', description: 'Balanced intelligence for coding, research, writing, and daily workflows.', providerId: 'openai', provider: 'OpenAI', upstreamModel: getEnv('THOZHAN_SMART_MODEL') || 'gpt-4o', connected: true, mode: 'connected' };
  if (claude) return { id: 'thozhan-smart', name: 'Thozhan Smart', badge: 'Flagship All-Rounder', description: 'Balanced intelligence for coding, research, writing, and daily workflows.', providerId: 'anthropic', provider: 'Anthropic Claude', upstreamModel: getEnv('THOZHAN_SMART_MODEL') || 'claude-3-5-sonnet-latest', connected: true, mode: 'connected' };
  if (gemini) return { id: 'thozhan-smart', name: 'Thozhan Smart', badge: 'Flagship All-Rounder', description: 'Balanced intelligence for coding, research, writing, and daily workflows.', providerId: 'gemini', provider: 'Google Gemini', upstreamModel: getEnv('THOZHAN_SMART_MODEL') || 'gemini-2.0-flash', connected: true, mode: 'connected' };
  return { id: 'thozhan-smart', name: 'Thozhan Smart', badge: 'Flagship All-Rounder', description: 'Balanced intelligence for coding, research, writing, and daily workflows.', providerId: 'demo', provider: 'Demo Simulator', upstreamModel: 'thozhan-smart-sim', connected: false, mode: 'demo' };
}

export function buildModelsPayload() {
  return ['thozhan-smart', 'thozhan-fast', 'thozhan-reasoning', 'thozhan-creative'].map(resolveModel);
}

export function getHealthPayload() {
  return {
    status: 'ok',
    service: 'THOZHAN AI Backend (Vercel Serverless)',
    uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
    providers: buildProvidersSummary()
  };
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

export function initSse(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Content-Type-Options': 'nosniff'
  });
}

export function writeSse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function streamConnectedProvider(binding, customSystem, messages, onDelta) {
  const sys = (customSystem || '').trim() || 'You are THOZHAN AI ("Your Intelligent AI Companion"), a helpful, friendly, and deeply capable AI assistant. Format responses cleanly in Markdown.';

  if (binding.providerId === 'openai') {
    await streamOpenAI(binding.upstreamModel, sys, messages, onDelta);
  } else if (binding.providerId === 'gemini') {
    await streamGemini(binding.upstreamModel, sys, messages, onDelta);
  } else if (binding.providerId === 'anthropic') {
    await streamAnthropic(binding.upstreamModel, sys, messages, onDelta);
  }
}

async function iterateSseLines(response, onDataLine) {
  if (!response.ok || !response.body) {
    const errTxt = await response.text().catch(() => '');
    throw new Error(`Provider HTTP ${response.status}${errTxt ? `: ${errTxt.slice(0, 220)}` : ''}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('data: ')) {
        onDataLine(trimmed.slice(6).trim());
      }
    }
  }
}

async function streamOpenAI(model, systemPrompt, messages, onDelta) {
  const baseUrl = (getEnv('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getEnv('OPENAI_API_KEY')}`
    },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [{ role: 'system', content: systemPrompt }, ...messages]
    })
  });

  await iterateSseLines(resp, (payload) => {
    if (payload === '[DONE]') return;
    try {
      const parsed = JSON.parse(payload);
      const content = parsed?.choices?.[0]?.delta?.content;
      if (content) onDelta(content);
    } catch { /* skip */ }
  });
}

async function streamGemini(model, systemPrompt, messages, onDelta) {
  const apiKey = getEnv('GEMINI_API_KEY');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents
    })
  });

  await iterateSseLines(resp, (payload) => {
    try {
      const parsed = JSON.parse(payload);
      const parts = parsed?.candidates?.[0]?.content?.parts || [];
      for (const p of parts) {
        if (p?.text) onDelta(p.text);
      }
    } catch { /* skip */ }
  });
}

async function streamAnthropic(model, systemPrompt, messages, onDelta) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': getEnv('ANTHROPIC_API_KEY'),
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system: systemPrompt,
      stream: true,
      messages: messages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content
      }))
    })
  });

  await iterateSseLines(resp, (payload) => {
    try {
      const parsed = JSON.parse(payload);
      if (parsed?.type === 'content_block_delta' && parsed?.delta?.text) {
        onDelta(parsed.delta.text);
      }
    } catch { /* skip */ }
  });
}

export async function streamDemoText(fullText, delayMs, res) {
  const tokens = String(fullText || '').match(/\S+\s*|\n+/g) || [fullText];
  const wait = Math.min(Math.max(Number(delayMs) || 0, 0), 80);
  for (const tok of tokens) {
    writeSse(res, { delta: tok });
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
}

function truncate(s, max) {
  const clean = String(s || '').replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max)}...`;
}

export function generateDemoChatReply(binding, messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const lower = lastUser.toLowerCase();

  let persona = '';
  if (binding.id === 'thozhan-reasoning') {
    persona = `> **Reasoning Trace (\`${binding.name}\` • Demo Mode):** Breaking the problem into structured hypotheses, edge cases, and verification steps.\n\n`;
  } else if (binding.id === 'thozhan-creative') {
    persona = `> **Creative Studio (\`${binding.name}\` • Demo Mode):** Crafting an expressive, vivid response.\n\n`;
  }

  if (/\b(code|python|javascript|typescript|react|function|api|sql|bug)\b/.test(lower)) {
    const lang = lower.includes('python') ? 'python' : lower.includes('sql') ? 'sql' : 'typescript';
    const snippet = lang === 'python'
      ? "```python\nfrom dataclasses import dataclass\nfrom typing import List\n\n@dataclass\nclass CompanionTask:\n    title: str\n    priority: int = 1\n    completed: bool = False\n\ndef prioritize_tasks(tasks: List[CompanionTask]) -> List[CompanionTask]:\n    \"\"\"Return active tasks ordered by highest priority first.\"\"\"\n    active = [t for t in tasks if not t.completed]\n    return sorted(active, key=lambda t: t.priority, reverse=True)\n```"
      : lang === 'sql'
        ? "```sql\nSELECT\n    u.id,\n    u.display_name,\n    COUNT(c.id) AS active_conversations,\n    MAX(c.updated_at) AS last_active\nFROM users u\nLEFT JOIN conversations c ON c.user_id = u.id AND c.archived = FALSE\nGROUP BY u.id, u.display_name\nORDER BY last_active DESC\nLIMIT 20;\n```"
        : "```typescript\nexport interface StreamChunk {\n  delta?: string;\n  done?: boolean;\n  mode: 'connected' | 'demo';\n}\n\nexport async function streamThozhanReply(\n  prompt: string,\n  onToken: (text: string) => void,\n  signal?: AbortSignal\n): Promise<void> {\n  const res = await fetch('/api/chat/stream', {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify({ modelId: 'thozhan-smart', messages: [{ role: 'user', content: prompt }] }),\n    signal\n  });\n  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);\n}\n```";

    return `${persona}Here is a clean, production-oriented solution tailored to your request:\n\n${snippet}\n\n### Key Design Highlights\n- **Type safety & clarity:** Explicit contracts prevent subtle runtime mismatches.\n- **Edge-case handling:** Handles empty inputs, cancellations, and boundary states cleanly.\n- **Next step:** Open **Code Assistant** in the sidebar to debug, refactor, or switch across 11 languages.\n\n_Running in Demo Placeholder mode. Add \`OPENAI_API_KEY\`, \`GEMINI_API_KEY\`, or \`ANTHROPIC_API_KEY\` in Vercel Environment Variables to switch to live model inference._`;
  }

  if (/\b(plan|roadmap|strategy|startup|business|launch)\b/.test(lower)) {
    return `${persona}### Strategic Action Blueprint\n\nHere is a focused execution roadmap tailored to your prompt:\n\n| Phase | Focus Area | Key Deliverable | Success Metric |\n| :--- | :--- | :--- | :--- |\n| **Phase 1: Foundation** | Core value & positioning | Sharp ICP & flagship workflow | First 10 power users |\n| **Phase 2: Velocity** | Onboarding & retention loops | Guided first-run + templates | >40% weekly return rate |\n| **Phase 3: Scale** | Ecosystem & integrations | API hooks & team workspaces | Organic referral growth |\n\nWant me to turn this into a 30-day sprint checklist or pitch outline?`;
  }

  const contextNote = messages.length > 2
    ? `I'm keeping full track of our **${messages.length}-message** conversation context. `
    : '';

  return `${persona}Hey! I'm **Thozhan**, your intelligent AI companion. ${contextNote}Here is a structured breakdown for:\n\n> **Your Prompt:** ${truncate(lastUser, 180)}\n\n### 1. Core Perspective\nApproaching this effectively comes down to balancing **clarity of intent**, **practical execution**, and **measurable feedback**. Start with the smallest version that proves the concept, then iterate.\n\n### 2. Explore THOZHAN Tools\n- **Image Studio:** Generate artwork with custom styles & aspect ratios.\n- **Document AI:** Upload PDFs or text files for instant summaries & Q&A.\n- **Web Research & Code Assistant:** Compile sourced reports or debug multi-language code.\n\n_Streamed by \`${binding.name}\` **Demo Placeholder**. Add an API key in Vercel Environment Variables to enable connected cloud inference._`;
}

export function generateDemoDocumentReply(action, fileName, docText, question) {
  const lines = String(docText || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 15);
  const words = (String(docText || '').match(/\b\w+\b/g) || []).length;
  const p1 = lines[0] ? truncate(lines[0], 180) : 'No readable text found.';
  const p2 = lines[1] ? truncate(lines[1], 180) : '';
  const p3 = lines.length > 2 ? truncate(lines[lines.length - 1], 180) : '';

  if (action === 'qa' && question) {
    const keywords = (question.toLowerCase().match(/[a-z0-9]{4,}/g) || []);
    const matches = lines.filter((l) => keywords.some((k) => l.toLowerCase().includes(k))).slice(0, 3);
    const evidence = matches.length ? matches.map((m) => truncate(m, 200)).join('\n- ') : p1;
    return `### Answer from \`${fileName}\`\n\n**Question:** ${question}\n\nBased on the extracted passages (${words} words indexed), here are the most relevant findings:\n\n- ${evidence}\n\n_Demo Placeholder extraction: connect an OpenAI, Gemini, or Anthropic API key in Vercel Environment Variables for deep semantic synthesis._`;
  }

  if (action === 'extract') {
    const figs = [...new Set(String(docText || '').match(/\b(?:\d{4}|\d+%|\$\d[\d,.]*)\b/g) || [])].slice(0, 8);
    return `### Extracted Key Information — \`${fileName}\`\n\n- **Document Volume:** ~${words} words\n- **Detected Metrics / Dates / Figures:** ${figs.length ? figs.join(', ') : 'None explicitly formatted'}\n- **Primary Highlight:** ${p1}\n${p2 ? `- **Secondary Highlight:** ${p2}\n` : ''}\n_Demo Placeholder mode active._`;
  }

  if (action === 'notes') {
    return `### Structured Study & Executive Notes — \`${fileName}\`\n\n#### Section 1: Core Premise\n- ${p1}\n\n#### Section 2: Supporting Points\n${p2 ? `- ${p2}\n` : '- Document focuses on concise thematic points.\n'}${p3 ? `- ${p3}\n` : ''}\n#### Review Checklist\n- [ ] Verify key assumptions against primary metrics\n- [ ] Highlight open questions for follow-up\n`;
  }

  if (action === 'explain') {
    return `### Plain-Language Concept Breakdown — \`${fileName}\`\n\n1. **The Big Picture:** At its core, this document addresses: *${p1}*\n2. **Why It Matters:** Understanding the core relationships in \`${fileName}\` helps turn raw information into clear decisions.\n3. **Mental Model:** Think of the document as a funnel — opening with context, layering evidence, and ending with actionable conclusions.\n`;
  }

  return `### Document Summary — \`${fileName}\`\n\n**Overview:** Indexed **${words} words** from \`${fileName}\`.\n\n- **Opening Focus:** ${p1}\n${p2 ? `- **Key Detail:** ${p2}\n` : ''}${p3 ? `- **Closing Point:** ${p3}\n\n` : '\n'}Ask any specific question below, or use **Extract Key Info**, **Generate Notes**, or **Explain Concepts**!`;
}

export function generateDemoCodeReply(action, language, prompt, code) {
  const langTag = String(language || 'typescript').toLowerCase().replace('#', 'sharp').replace('++', 'cpp');
  if (action === 'debug') {
    return `### Bug Diagnosis (\`${language}\`)\n\n1. **Potential Root Cause:** Check for unvalidated null/undefined inputs, off-by-one boundaries, or unhandled async rejections.\n2. **Hardened Fix:**\n\n\`\`\`${langTag}\n${(code || '').trim() || "function safeExecute(input) {\n  if (!input) throw new Error('Input required');\n  return input;\n}"}\n\`\`\`\n\n3. **Verification Tip:** Add a boundary unit test covering empty, null, and malformed payloads.\n`;
  }
  if (action === 'explain') {
    return `### Code Walkthrough (\`${language}\`)\n\n- **Purpose:** Evaluates the input state, transforms data deterministically, and returns a structured result.\n- **Complexity:** Runs linearly relative to input size unless nested loops are present.\n- **Maintainability:** Consider extracting pure helpers and adding explicit error handling.\n`;
  }
  const l = langTag;
  const sample = l.includes('python')
    ? 'def process_request(payload: dict) -> dict:\n    """Process incoming request with validation."""\n    if not payload:\n        raise ValueError("Payload cannot be empty")\n    return {"status": "ok", "items": len(payload)}'
    : l.includes('rust')
      ? 'pub fn normalize_score(value: f64, max: f64) -> Result<f64, &\'static str> {\n    if max <= 0.0 { return Err("max must be positive"); }\n    Ok((value / max).clamp(0.0, 1.0))\n}'
      : l.includes('sql')
        ? "WITH recent_sessions AS (\n  SELECT user_id, COUNT(*) AS sessions\n  FROM chat_sessions\n  WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'\n  GROUP BY user_id\n)\nSELECT * FROM recent_sessions ORDER BY sessions DESC;"
        : 'export function buildThozhanPipeline<T>(items: T[], transform: (item: T) => T): T[] {\n  if (!Array.isArray(items)) return [];\n  return items.map(transform);\n}';

  return `### Generated \`${language}\` Solution\n\nPrompt: *${prompt || 'Clean utility implementation'}*\n\n\`\`\`${langTag}\n${sample}\n\`\`\`\n\n_Demo Placeholder mode active. Connect an AI key in Vercel Environment Variables for custom live code generation._`;
}
