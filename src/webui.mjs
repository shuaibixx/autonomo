// Storefront: single-page web tool. Upload -> pay (prepaid credits) ->
// automatic fulfillment -> download. Vanilla JS, no framework.
export function storefrontHtml(mockMode) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Autonomo — PDF 转 Excel · 自动数据处理服务</title>
<meta name="description" content="上传 PDF 自动转 Excel 表格，$1/次。另有 CSV 清洗、JSON 转换、摘要、翻译等自动服务。">
<style>
:root{--green:#0a7d3c;--ink:#111;--muted:#666;--line:#e1e4e8;--bg:#f6f8fa}
*{box-sizing:border-box} body{margin:0;font-family:system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;color:var(--ink);line-height:1.6}
.wrap{max-width:880px;margin:0 auto;padding:32px 20px 80px}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:14px}
.logo{font-weight:800;font-size:1.3rem} .badge{font-size:.75rem;background:var(--bg);border:1px solid var(--line);border-radius:99px;padding:3px 10px;color:var(--muted)}
.hero{margin:36px 0 24px} h1{font-size:2.1rem;margin:0 0 8px} .sub{color:var(--muted);font-size:1.05rem}
.card{border:1px solid var(--line);border-radius:14px;padding:24px;margin:18px 0;background:#fff}
.card h2{margin:0 0 6px;font-size:1.15rem} .price{color:var(--green);font-weight:800}
.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
input[type=text],input[type=email]{flex:1;min-width:220px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;font-size:.95rem}
.file-zone{border:2px dashed var(--line);border-radius:12px;padding:26px;text-align:center;color:var(--muted);cursor:pointer;margin:14px 0}
.file-zone:hover{border-color:var(--green);color:var(--ink)}
.btn{background:var(--green);color:#fff;border:0;border-radius:8px;padding:11px 22px;font-size:.95rem;cursor:pointer;text-decoration:none;display:inline-block}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--line)}
.status{margin-top:14px;padding:12px 14px;border-radius:8px;background:var(--bg);display:none;word-break:break-all}
.status.show{display:block}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.mini{border:1px solid var(--line);border-radius:12px;padding:16px}
.mini h3{margin:0 0 4px;font-size:1rem} .mini p{margin:0 0 8px;color:var(--muted);font-size:.85rem;min-height:2.6em}
footer{margin-top:48px;color:var(--muted);font-size:.85rem;border-top:1px solid var(--line);padding-top:14px}
a{color:var(--green)}
</style>
</head>
<body><div class="wrap">
<header><span class="logo">🟢 Autonomo</span><span class="badge" id="mode">${mockMode ? '演示模式' : '正式运营'}</span></header>

<div class="hero">
  <h1>PDF 转 Excel，上传即得</h1>
  <p class="sub">把 PDF 里的表格变成真正的 .xlsx 文件，<b>$1/次</b>，全自动处理、邮箱送达。另有 4 个数据处理服务。</p>
</div>

<div class="card">
  <h2>📄 PDF → Excel <span class="price">$1.00/次</span></h2>
  <div class="file-zone" id="zone">点击选择 PDF 文件（≤10MB，文字型 PDF）</div>
  <input type="file" id="file" accept=".pdf,application/pdf" style="display:none">
  <div class="row">
    <input type="email" id="email" placeholder="接收结果的邮箱（可选）">
    <input type="text" id="account" placeholder="账户标识（如你的邮箱/昵称）">
    <button class="btn" id="go" disabled>转换 ($1)</button>
  </div>
  <div class="status" id="status"></div>
</div>

<div class="card">
  <h2>💰 充值</h2>
  <p class="sub">预付点数，先充后用；余额不足时下单会自动跳转充值，付款后任务自动执行。</p>
  <div class="row">
    <button class="btn" id="topup1">充值 $1</button>
    <button class="btn" id="topup10">充值 $10</button>
    <span id="credits" style="color:var(--muted)"></span>
  </div>
</div>

<div class="card">
  <h2>🛠 其他服务</h2>
  <div class="grid" id="services"></div>
</div>

<footer>Autonomo · 全自动交付 · 预付点数 · <a href="/openapi.json">API 文档</a> · <a href="/admin/ledger">账本</a></footer>
</div>

<script>
const $ = (s) => document.querySelector(s);
let accountId = localStorage.getItem('autonomo_account') || '';
$('#account').value = accountId;
$('#account').addEventListener('input', e => { accountId = e.target.value.trim(); localStorage.setItem('autonomo_account', accountId); });
let fileB64 = null, fileName = null;

$('#zone').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async () => {
  const f = $('#file').files[0];
  if (!f) return;
  if (f.size > 10*1024*1024) { setStatus('文件超过 10MB', true); return; }
  fileName = f.name;
  fileB64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(f); });
  $('#zone').textContent = '已选择: ' + f.name + ' (' + (f.size/1024).toFixed(0) + ' KB)';
  $('#go').disabled = false;
});

async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { code: r.status, d };
}
function setStatus(msg, err) { const s = $('#status'); s.textContent = msg; s.style.background = err ? '#fdecea' : 'var(--bg)'; s.classList.add('show'); }

async function pollJob(id) {
  for (let i = 0; i < 120; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const r = await fetch('/jobs/' + id);
    const j = await r.json();
    if (j.status === 'done') {
      let html = '✅ 完成！' + (j.output ? ' ' + j.output : '');
      if (j.fileUrl) html += ' <a class="btn" href="' + j.fileUrl + '">下载 Excel</a>';
      setStatus(html);
      refreshCredits();
      return;
    }
    if (j.status === 'failed' || j.status === 'declined') { setStatus('❌ ' + (j.error || j.status), true); return; }
    setStatus('⏳ 处理中… (' + j.status + ')');
  }
  setStatus('⏳ 处理较慢，稍后刷新页面查看', true);
}

$('#go').addEventListener('click', async () => {
  if (!fileB64 || !accountId) { setStatus('请先选择文件并填写账户标识', true); return; }
  $('#go').disabled = true;
  setStatus('⏳ 提交中…');
  const { code, d } = await post('/jobs', {
    accountId, service: 'pdf:toexcel',
    payload: { fileBase64: fileB64, filename: fileName },
    email: $('#email').value.trim() || null,
  });
  if (code === 202) { setStatus('⏳ 已接单，处理中…'); pollJob(d.jobId); return; }
  if (code === 402) {
    setStatus('💳 余额不足，请充值 ' + d.priceUsd + '（任务号 ' + d.jobId + ' 已保留，付款后自动执行）');
    if (d.checkout && d.checkout.mock) {
      const { d: top } = await post('/checkout', { accountId, credits: Math.max(1, Math.ceil(d.priceUsd)) });
      setStatus('✅ 已自动充值，余额 ' + top.credits + '，任务开始执行…');
      pollJob(d.jobId);
    } else if (d.checkout && d.checkout.url) {
      setStatus('💳 <a href="' + d.checkout.url + '" target="_blank">点击完成付款</a>，付款后任务自动执行');
    }
    $('#go').disabled = false;
    return;
  }
  setStatus('❌ ' + (d.error || ('HTTP ' + code)), true);
  $('#go').disabled = false;
});

async function refreshCredits() {
  try {
    const r = await fetch('/health'); const h = await r.json();
    $('#credits').textContent = ' · 系统累计收入 $' + h.stats.revenue + ' / 完成 ' + h.stats.done + ' 单';
  } catch {}
}
async function doTopup(amt) {
  if (!accountId) { setStatus('请先填写账户标识', true); return; }
  const { d } = await post('/checkout', { accountId, credits: amt });
  if (d.url) { window.open(d.url, '_blank'); setStatus('💳 请在打开的页面完成付款，完成后任务自动继续'); }
  else setStatus('✅ 充值成功，余额 ' + d.credits + ' 点');
}
document.getElementById('topup1').addEventListener('click', () => doTopup(1));
document.getElementById('topup10').addEventListener('click', () => doTopup(10));

fetch('/services').then(r => r.json()).then(({ services }) => {
  $('#services').innerHTML = services.map(s =>
    '<div class="mini"><h3>' + s.name + '</h3><p>' + s.description + '</p><b style="color:var(--green)">$' + s.priceUsd.toFixed(2) + '</b> · <a href="/landing/' + s.id + '">详情</a></div>'
  ).join('');
});
refreshCredits();
</script>
</body></html>`;
}
