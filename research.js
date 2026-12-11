import { readJsonBody, resolveModel, streamConnectedProvider } from '../_lib/providers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const topic = String(body.topic || 'Artificial Intelligence').trim();
  const depth = String(body.depth || 'deep');
  const binding = resolveModel('thozhan-smart');

  const sources = [];
  let liveContext = '';

  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&format=json&srlimit=4`;
    const resp = await fetch(wikiUrl, { headers: { 'User-Agent': 'ThozhanAI/1.0' } });
    if (resp.ok) {
      const json = await resp.json();
      for (const item of json?.query?.search || []) {
        const title = String(item.title || '');
        const snippet = String(item.snippet || '').replace(/<[^>]*>/g, '');
        sources.push({
          title: `${title} — Wikipedia`,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
          domain: 'en.wikipedia.org',
          snippet,
          type: 'Live Web Source'
        });
        liveContext += `- ${title}: ${snippet}\n`;
      }
    }
  } catch { /* fallback below */ }

  if (sources.length === 0) {
    sources.push(
      {
        title: `${topic}: Comprehensive Overview & Technical Brief`,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic.replace(/ /g, '_'))}`,
        domain: 'en.wikipedia.org',
        snippet: `Foundational background, core terminology, and historical evolution of ${topic}.`,
        type: 'Demo Reference'
      },
      {
        title: `Recent Advances & Benchmarks in ${topic}`,
        url: `https://arxiv.org/search/?query=${encodeURIComponent(topic)}&searchtype=all`,
        domain: 'arxiv.org',
        snippet: `Survey of peer-reviewed methodologies, emerging architectures, and open research questions.`,
        type: 'Demo Reference'
      },
      {
        title: `Industry Adoption & Practical Playbook for ${topic}`,
        url: `https://scholar.google.com/scholar?q=${encodeURIComponent(topic)}`,
        domain: 'scholar.google.com',
        snippet: `Comparative analysis of real-world applications, risks, and implementation patterns.`,
        type: 'Demo Reference'
      }
    );
  }

  if (binding.connected) {
    try {
      let report = '';
      const prompt = `Conduct a ${depth} research synthesis on the topic: "${topic}".\nOrganize the report into clean Markdown sections: ## Executive Summary, ## Key Findings, ## Deep Analysis & Trends, ## Risks & Open Questions, and ## Actionable Takeaways.\n${liveContext ? `Incorporate these live retrieved snippets:\n${liveContext}` : ''}`;

      await streamConnectedProvider(
        binding,
        'You are Thozhan Web Research, a rigorous research analyst.',
        [{ role: 'user', content: prompt }],
        (delta) => { report += delta; }
      );

      res.status(200).json({
        mode: 'connected',
        provider: binding.provider,
        topic,
        depth,
        sources,
        report
      });
      return;
    } catch (err) {
      res.status(502).json({ error: err?.message || 'Research synthesis failed' });
      return;
    }
  }

  const report = `## Executive Summary\n**${topic}** represents a rapidly evolving domain where foundational principles meet modern automation, scalability, and real-world adoption.\n\n## Key Findings\n- **Core Drivers:** Demand for higher efficiency, lower latency, and verifiable quality is accelerating innovation around **${topic}**.\n- **Architecture & Workflow Shift:** Teams are moving from fragmented point solutions toward integrated, observable systems.\n- **Quality & Governance:** Clear evaluation benchmarks and human-in-the-loop review remain decisive differentiators.\n\n## Structured Analysis\n### 1. Opportunities & Strengths\nOrganizations adopting structured practices around ${topic} see faster iteration cycles and compounding knowledge reuse.\n\n### 2. Challenges & Trade-offs\nKey bottlenecks include integration complexity, cost predictability at scale, and reliable verification against edge cases.\n\n## Actionable Takeaways\n1. Define measurable baselines before scaling.\n2. Pair primary sources with reproducible validation.\n3. Revisit tooling quarterly as capabilities evolve.\n\n_Generated in Demo Placeholder mode. Connect an AI provider key in Vercel Environment Variables for live AI research synthesis._`;

  res.status(200).json({
    mode: 'demo',
    provider: 'Demo Research Synthesizer',
    topic,
    depth,
    sources,
    report
  });
}
