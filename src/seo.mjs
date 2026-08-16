// Programmatic SEO: every service gets a self-generated landing page with
// pricing, sample request, FAQ and JSON-LD structured data. Pages are served
// from the same origin -> crawlable, indexable, zero extra infra.
import { services } from './services.mjs';

const FAQS = {
  'csv:clean': [
    ['How is CSV cleaning charged?', 'Flat $0.05 per job, prepaid credits. No subscription, no minimum.'],
    ['Is my data stored?', 'Results are kept for API retrieval only. We do not train models on your data.'],
  ],
  'json:transform': [
    ['What is the mapping syntax?', 'Use $ paths like "$.user.name" or "$.items[0].qty" in a template object.'],
  ],
  'text:summarize': [
    ['How long can the text be?', 'Up to 6,000 characters per job.'],
  ],
  'text:translate': [
    ['Which languages are supported?', 'Any language pair the underlying LLM supports. Pass payload.to for the target.'],
  ],
};

export function landingHtml(service) {
  const faqs = FAQS[service.id] || [];
  const sample = sampleRequest(service.id);
  const price = service.priceUsd.toFixed(2);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${service.name} API — ${price} per job, automated delivery | Autonomo</title>
<meta name="description" content="${service.description} One flat price, automatic delivery, prepaid credits. Try it in 60 seconds.">
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.name + ' API',
    description: service.description,
    provider: { '@type': 'Organization', name: 'Autonomo' },
    offers: { '@type': 'Offer', price, priceCurrency: 'USD' },
  })}</script>
<style>
  body{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:860px;margin:0 auto;padding:32px 20px;line-height:1.6;color:#111}
  h1{font-size:2rem} .price{font-size:1.4rem;color:#0a7d3c;font-weight:700}
  pre{background:#f6f8fa;border:1px solid #e1e4e8;border-radius:8px;padding:14px;overflow-x:auto;font-size:.85rem}
  .cta{display:inline-block;margin-top:16px;background:#0a7d3c;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none}
  details{border:1px solid #e1e4e8;border-radius:8px;padding:10px 14px;margin:8px 0}
</style>
</head>
<body>
<h1>${service.name} API</h1>
<p>${service.description}</p>
<p class="price">$${price} per job &middot; automatic delivery &middot; prepaid credits</p>
<a class="cta" href="/">Get started</a>
<h2>Example</h2>
<pre>${sample}</pre>
${faqs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
<footer style="margin-top:40px;color:#666;font-size:.85rem">
  <a href="/services">All services</a> &middot; <a href="/openapi.json">API docs (OpenAPI)</a>
</footer>
</body></html>`;
}

function sampleRequest(id) {
  const payload = {
    'csv:clean': { csv: 'name,age\nAlice,30\nAlice,30' },
    'json:transform': { data: { user: { name: 'Ada' } }, template: { who: '$.user.name' } },
    'text:summarize': { text: 'Paste up to 6000 characters here...' },
    'text:translate': { text: '你好，世界', to: 'English' },
  }[id] || {};
  return `curl -X POST https://YOUR-DOMAIN/jobs \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify({ accountId: 'YOUR-ACCOUNT', service: id, payload })}'`;
}
