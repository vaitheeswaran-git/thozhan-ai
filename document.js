import {
  generateDemoDocumentReply,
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
  const action = String(body.action || 'summarize');
  const fileName = String(body.fileName || 'document.txt');
  let docText = String(body.documentText || '');
  const question = String(body.question || '');
  const modelId = String(body.modelId || 'thozhan-smart');

  if (docText.length > 24000) docText = `${docText.slice(0, 24000)}\n...[truncated]`;
  const binding = resolveModel(modelId);
  initSse(res);

  try {
    writeSse(res, { meta: { mode: binding.mode, provider: binding.provider } });

    if (binding.connected) {
      const instruction = `Document Name: ${fileName}\nAction: ${action}\n${question ? `User Question: ${question}\n` : ''}\nDocument Content:\n"""\n${docText}\n"""\n\nProvide a clear, well-structured Markdown response grounded strictly in the document content.`;
      await streamConnectedProvider(
        binding,
        'You are Thozhan Document AI. Analyze uploaded documents accurately and clearly.',
        [{ role: 'user', content: instruction }],
        (delta) => writeSse(res, { delta })
      );
    } else {
      const reply = generateDemoDocumentReply(action, fileName, docText, question);
      await streamDemoText(reply, 12, res);
    }

    writeSse(res, { done: true, mode: binding.mode, provider: binding.provider });
  } catch (err) {
    writeSse(res, { error: err?.message || 'Document analysis error' });
  } finally {
    res.end();
  }
}
