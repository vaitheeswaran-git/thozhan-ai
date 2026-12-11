import {
  generateDemoChatReply,
  initSse,
  readJsonBody,
  resolveModel,
  streamConnectedProvider,
  streamDemoText,
  writeSse
} from '../_lib/providers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const modelId = body.modelId || 'thozhan-smart';
  const systemPrompt = body.systemPrompt || '';
  const demoDelayMs = body.demoDelayMs ?? 14;
  const messages = Array.isArray(body.messages)
    ? body.messages.filter((m) => m && m.content).map((m) => ({ role: String(m.role || 'user'), content: String(m.content) }))
    : [];

  const binding = resolveModel(modelId);
  initSse(res);

  try {
    writeSse(res, {
      meta: {
        modelId: binding.id,
        modelName: binding.name,
        provider: binding.provider,
        mode: binding.mode,
        upstreamModel: binding.upstreamModel
      }
    });

    if (binding.connected) {
      await streamConnectedProvider(binding, systemPrompt, messages, (delta) => writeSse(res, { delta }));
    } else {
      const reply = generateDemoChatReply(binding, messages);
      await streamDemoText(reply, demoDelayMs, res);
    }

    writeSse(res, { done: true, mode: binding.mode, provider: binding.provider });
  } catch (err) {
    writeSse(res, { error: err?.message || 'Streaming error' });
  } finally {
    res.end();
  }
}
