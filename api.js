export async function fetchModels() {
  const res = await fetch('/api/models');
  if (!res.ok) throw new Error('Failed to load models from backend');
  return res.json();
}

export async function fetchHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend health check failed');
  return res.json();
}

/**
 * Reads a Server-Sent Events (SSE) stream from a POST endpoint.
 */
export async function postStream(endpoint, body, handlers, signal) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  });

  if (!res.ok || !res.body) {
    throw new Error(`Server returned HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const block of events) {
      for (const line of block.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (parsed.meta && handlers.onMeta) handlers.onMeta(parsed.meta);
          if (parsed.delta && handlers.onDelta) handlers.onDelta(parsed.delta);
          if (parsed.error && handlers.onError) handlers.onError(parsed.error);
          if (parsed.done && handlers.onDone) handlers.onDone(parsed);
        } catch {
          // Ignore malformed chunk
        }
      }
    }
  }
}

export async function postJson(endpoint, body) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
