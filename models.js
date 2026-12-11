import { buildModelsPayload, buildProvidersSummary } from './_lib/providers.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.status(200).json({
    models: buildModelsPayload(),
    providers: buildProvidersSummary()
  });
}
