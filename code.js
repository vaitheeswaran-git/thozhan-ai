import {
  generateDemoCodeReply,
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
  const action = String(body.action || 'generate');
  const language = String(body.language || 'TypeScript');
  const code = String(body.code || '');
  const prompt = String(body.prompt || '');
  const modelId = String(body.modelId || 'thozhan-reasoning');

  const binding = resolveModel(modelId);
  initSse(res);

  try {
    writeSse(res, { meta: { mode: binding.mode, provider: binding.provider } });

    if (binding.connected) {
      const userPrompt = `Task: ${action}\nLanguage: ${language}\nInstructions: ${prompt}\n\nCode Context:\n\`\`\`\n${code}\n\`\`\``;
      await streamConnectedProvider(
        binding,
        'You are Thozhan Code Assistant, an expert software architect. Use clean fenced code blocks with the target language.',
        [{ role: 'user', content: userPrompt }],
        (delta) => writeSse(res, { delta })
      );
    } else {
      const reply = generateDemoCodeReply(action, language, prompt, code);
      await streamDemoText(reply, 10, res);
    }

    writeSse(res, { done: true, mode: binding.mode, provider: binding.provider });
  } catch (err) {
    writeSse(res, { error: err?.message || 'Code assistant error' });
  } finally {
    res.end();
  }
}
