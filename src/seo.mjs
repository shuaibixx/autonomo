// Programmatic SEO: every service gets a self-generated landing page with
// pricing, sample request, FAQ and JSON-LD structured data. Pages are served
// from the same origin -> crawlable, indexable, zero extra infra.
import { services } from './services.mjs';

// Long-tail content factory: curated pages targeting real search queries.
export const seoPages = [
  { slug: 'invoice-ocr-to-excel', title: '发票OCR识别转Excel台账 | 增值税/电子发票批量结构化', h1: '发票 OCR 识别，一键转 Excel 台账', desc: '上传发票图片或电子发票PDF，自动识别发票号码、金额、税额、购销方，生成Excel台账。$2/次，全自动交付。', service: 'invoice:ocr', faqs: [['支持哪些发票？', '增值税普通/专用发票、电子发票（文字版PDF）的照片或图片。'], ['数据准确吗？', '识别由视觉大模型完成，建议人工抽查关键金额后使用。']] },
  { slug: 'bank-statement-to-excel', title: '银行流水转Excel表格 | 流水PDF/截图自动转台账', h1: '银行流水转 Excel，对账不再手敲', desc: '上传银行流水截图或PDF，自动提取日期、摘要、收入、支出、余额，生成可筛选的Excel台账。', service: 'invoice:ocr', faqs: [['支持哪些银行？', '主流银行的流水截图/PDF 均可尝试；识别失败自动退款。'], ['流水格式乱能识别吗？', '截图清晰的情况下，大模型可自适应常见版式。']] },
  { slug: 'pdf-to-excel', title: 'PDF转Excel在线工具 | 表格PDF转xlsx文件 $1', h1: 'PDF 转 Excel，上传即得 .xlsx', desc: '文字型 PDF 表格一键转成真正的 Excel 文件，无需安装软件，邮箱送达。', service: 'pdf:toexcel', faqs: [['支持扫描件吗？', '暂不支持图片型扫描件；请使用发票/流水OCR服务。'], ['文件会保存吗？', '结果保留用于下载与邮件交付，不会用于其他用途。']] },
  { slug: 'dianzi-fapiao-zhuan-excel', title: '电子发票转Excel台账 | OFD/PDF电子发票识别', h1: '电子发票转 Excel 台账', desc: '把 PDF 电子发票里的票面信息提取出来，直接变成财务台账的一行。', service: 'invoice:ocr', faqs: [['OFD格式支持吗？', '暂支持PDF电子发票；OFD请先转PDF。'], ['一次能传几张？', '目前一张一次，批量接口在开发中。']] },
  { slug: 'zengzhishui-fapiao-shibie', title: '增值税发票识别 | 票面信息自动提取', h1: '增值税发票识别，拍照即结构化', desc: '拍一张增值税发票，自动输出发票号码、开票日期、销方购方、金额税额。', service: 'invoice:ocr', faqs: [['手抖拍糊了能用吗？', '尽量正对、光线充足；模糊导致识别失败不收费。']] },
  { slug: 'duizhangdan-shibie', title: '对账单识别转表格 | 自动生成对账Excel', h1: '对账单识别，自动生成对账 Excel', desc: '上传对账单图片/PDF，自动提取明细行，生成可直接筛选排序的Excel。', service: 'invoice:ocr', faqs: [['识别失败会扣钱吗？', '不会。失败自动全额退回点数。']] },
  { slug: 'csv-cleaner-online', title: 'CSV在线清洗去重工具 | 免费无广告', h1: 'CSV 清洗：去重、去空格、规范表头', desc: '粘贴CSV即可清洗：统一表头、去首尾空格、删除空行与重复行。$0.05/次。', service: 'csv:clean', faqs: [['支持中文表头吗？', '支持，表头会规范为统一格式。']] },
  { slug: 'json-transform-online', title: 'JSON字段映射转换工具 | $路径模板', h1: 'JSON 转换：用模板把字段映射成新结构', desc: '写一个 $ 路径模板，批量把 JSON 转成目标结构，支持数组与嵌套。', service: 'json:transform', faqs: [['语法难吗？', '模板形如 {"name":"$.user.name"}，十分钟上手。']] },
  { slug: 'text-summarizer-api', title: '文本摘要API | 按次付费长文摘要', h1: '文本摘要 API：$0.15/次，自动交付', desc: '长文一键摘要，接口直连或网页提交，预付点数自动扣费。', service: 'text:summarize', faqs: [['支持中文吗？', '支持，摘要语言跟随原文。']] },
  { slug: 'translation-api', title: '翻译API接口 | 便宜按次付费', h1: '翻译 API：$0.25/次，中文英日等互译', desc: '按次付费的翻译接口，无月费，适合个人与小团队集成。', service: 'text:translate', faqs: [['质量如何？', '基于大模型，日常与商务文本表现良好。']] },
  { slug: 'fapiao-shuzihua', title: '发票数字化台账工具 | 报销票据整理', h1: '发票数字化：报销票据一键变成台账', desc: '财务报销场景：发票拍照 → 结构化字段 → Excel 台账，适合个人与小公司。', service: 'invoice:ocr', faqs: [['有隐私风险吗？', '票据图片仅用于本次识别，不做训练存储。']] },
  { slug: 'bank-flow-reconciliation', title: 'Bank Statement to Excel | Reconciliation Tool', h1: 'Bank statement to Excel — $2 per file', desc: 'Turn bank statement screenshots or PDFs into a clean Excel ledger: date, description, in, out, balance.', service: 'invoice:ocr', faqs: [['Which banks?', 'Most statement layouts; auto refund if extraction fails.']] },
  { slug: 'invoice-ocr-api', title: 'Invoice OCR API | Chinese invoice extraction $2', h1: 'Invoice OCR API for Chinese invoices', desc: 'Extract invoice number, date, seller, buyer, amounts and tax into JSON + Excel. Pay per use.', service: 'invoice:ocr', faqs: [['e-invoice PDF?', 'Text-based e-invoice PDFs are supported; scanned PDFs: upload JPG/PNG.']] },
  { slug: 'pdf-to-excel-api', title: 'PDF to Excel API | $1 per conversion', h1: 'PDF to Excel API — real .xlsx output', desc: 'Convert text-based PDF tables to real .xlsx files. Flat $1 per job, prepaid credits, webhook delivery.', service: 'pdf:toexcel', faqs: [['Output format?', 'Real .xlsx (ExcelJS), downloadable or emailed.']] },
];

export function seoPageHtml(page) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page.title}</title>
<meta name="description" content="${page.desc}">
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: page.h1,
    description: page.desc,
    provider: { '@type': 'Organization', name: 'Autonomo' },
    offers: { '@type': 'Offer', price: services[page.service]?.priceUsd || 1, priceCurrency: 'USD' },
  })}</script>
<style>
body{font-family:system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;max-width:820px;margin:0 auto;padding:36px 20px;line-height:1.7;color:#111}
h1{font-size:1.9rem}.price{color:#0a7d3c;font-weight:800;font-size:1.2rem}
.cta{display:inline-block;margin:18px 0;background:#0a7d3c;color:#fff;padding:13px 26px;border-radius:8px;text-decoration:none;font-size:1.05rem}
details{border:1px solid #e1e4e8;border-radius:8px;padding:10px 14px;margin:8px 0}
footer{margin-top:44px;color:#666;font-size:.85rem;border-top:1px solid #e1e4e8;padding-top:14px}
</style>
</head>
<body>
<h1>${page.h1}</h1>
<p>${page.desc}</p>
<p class="price">$${(services[page.service]?.priceUsd || 1).toFixed(2)}/次 · 预付点数 · 失败自动退款</p>
<a class="cta" href="/">立即使用 →</a>
${page.faqs.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
<footer><a href="/">Autonomo 首页</a> · <a href="/sitemap.xml">站点地图</a> · <a href="/openapi.json">API 文档</a></footer>
</body></html>`;
}

export function sitemapXml(base) {
  const urls = ['/', '/services', '/openapi.json', ...Object.keys(services).map(s => `/landing/${s}`), ...seoPages.map(p => `/s/${p.slug}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${base}${u}</loc></url>`).join('\n')}
</urlset>`;
}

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
