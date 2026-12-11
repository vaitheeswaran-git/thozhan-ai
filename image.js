import { getEnv, hasKey, readJsonBody } from '../_lib/providers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const prompt = String(body.prompt || 'Futuristic neon neural horizon');
  const style = String(body.style || 'Cinematic');
  const aspectRatio = String(body.aspectRatio || '1:1');

  if (hasKey('OPENAI_API_KEY')) {
    try {
      const baseUrl = (getEnv('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const size = aspectRatio === '16:9' ? '1792x1024' : aspectRatio === '9:16' ? '1024x1792' : '1024x1024';

      const resp = await fetch(`${baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getEnv('OPENAI_API_KEY')}`
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: `${style} style: ${prompt}`,
          n: 1,
          size,
          response_format: 'b64_json'
        })
      });

      const data = await resp.json();
      if (!resp.ok) {
        res.status(502).json({ error: data?.error?.message || `Upstream HTTP ${resp.status}` });
        return;
      }

      const first = data?.data?.[0];
      res.status(200).json({
        mode: 'connected',
        provider: 'OpenAI DALL-E 3',
        imageDataUrl: `data:image/png;base64,${first.b64_json}`,
        revisedPrompt: first.revised_prompt || prompt,
        style,
        aspectRatio
      });
      return;
    } catch (err) {
      res.status(502).json({ error: `Connected image generation failed: ${err.message}` });
      return;
    }
  }

  const str = `${prompt}|${style}|${aspectRatio}`;
  let seed = 0;
  for (let i = 0; i < str.length; i++) {
    seed = ((seed << 5) - seed + str.charCodeAt(i)) | 0;
  }

  res.status(200).json({
    mode: 'demo',
    provider: 'Thozhan Studio Canvas (Demo Placeholder)',
    prompt,
    style,
    aspectRatio,
    seed: Math.abs(seed)
  });
}
