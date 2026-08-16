// Service registry: what Autonomo sells. `kind: deterministic` handlers cost
// (almost) nothing; `kind: llm` handlers are token-metered with hard caps.
// Prices are conservative vs. configured token prices — guard double-checks.
export const services = {
  'csv:clean': {
    id: 'csv:clean',
    name: 'CSV 清洗 (dedupe/trim/headers)',
    kind: 'deterministic',
    priceUsd: 0.05,
    maxTokens: 0,
    estInputText: '',
    description: 'Normalize headers, trim cells, drop empty rows and duplicates.',
    async handler(payload) {
      const csv = payload.csv || payload.text;
      if (!csv || typeof csv !== 'string') return { ok: false, error: 'payload.csv (string) required' };
      const rows = parseCsv(csv).map(r => r.map(c => c.trim()));
      if (!rows.length) return { ok: false, error: 'no rows found' };
      const header = rows[0].map((h, i) => (h || `col_${i + 1}`).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_').replace(/^_|_$/g, ''));
      const seen = new Set();
      const body = [];
      for (const r of rows.slice(1)) {
        if (r.every(c => c === '')) continue;
        const key = JSON.stringify(r);
        if (seen.has(key)) continue;
        seen.add(key);
        body.push(r);
      }
      const out = [header, ...body].map(r => r.map(escapeCsv).join(',')).join('\r\n');
      return { ok: true, output: out, meta: { rowsIn: rows.length, rowsOut: body.length + 1 } };
    },
  },

  'json:transform': {
    id: 'json:transform',
    name: 'JSON 映射转换',
    kind: 'deterministic',
    priceUsd: 0.05,
    maxTokens: 0,
    estInputText: '',
    description: 'Map a JSON array/object to a new shape with $ paths (e.g. "$.user.name", "$.items[0]").',
    async handler(payload) {
      const { data, template } = payload;
      if (data === undefined || template === undefined) return { ok: false, error: 'payload.data and payload.template required' };
      let input;
      try { input = typeof data === 'string' ? JSON.parse(data) : data; }
      catch { return { ok: false, error: 'data is not valid JSON' }; }
      return { ok: true, output: JSON.stringify(mapWithTemplate(input, template), null, 2) };
    },
  },

  'text:summarize': {
    id: 'text:summarize',
    name: '文本摘要',
    kind: 'llm',
    priceUsd: 0.15,
    maxTokens: 400,
    estInputText: '',
    description: 'Summarize text up to ~6k chars. Hard-capped token usage.',
    async handler(payload, llm) {
      const text = payload.text;
      if (!text || typeof text !== 'string') return { ok: false, error: 'payload.text required' };
      const capped = text.slice(0, 6000);
      const r = await llm.complete({
        system: 'Summarize the following text in 3-5 concise sentences in the same language as the input.',
        prompt: capped,
        maxTokens: 400,
      });
      return { ok: true, output: r.text, usage: { inTok: r.inTok, outTok: r.outTok, cost: r.cost, mock: r.mock } };
    },
  },

  'text:translate': {
    id: 'text:translate',
    name: '翻译',
    kind: 'llm',
    priceUsd: 0.25,
    maxTokens: 2000,
    estInputText: '',
    description: 'Translate text (target language via payload.to, default: English).',
    async handler(payload, llm) {
      const text = payload.text;
      const to = payload.to || 'English';
      if (!text || typeof text !== 'string') return { ok: false, error: 'payload.text required' };
      const capped = text.slice(0, 6000);
      const r = await llm.complete({
        system: `You are a professional translator. Translate the text to ${to}. Output only the translation.`,
        prompt: capped,
        maxTokens: 2000,
      });
      return { ok: true, output: r.text, usage: { inTok: r.inTok, outTok: r.outTok, cost: r.cost, mock: r.mock } };
    },
  },

  'invoice:ocr': {
    id: 'invoice:ocr',
    name: '发票 / 银行流水 OCR 结构化',
    kind: 'llm',
    priceUsd: 2.0,
    maxTokens: 4000,
    estInputText: 'x'.repeat(6000),
    visionCostEst: 0.008,
    description: 'Upload a photo of an invoice/bank statement (or an e-invoice PDF). Get structured fields + an .xlsx ledger row.',
    async handler(payload, llm) {
      const b64 = payload.fileBase64;
      const filename = String(payload.filename || 'upload.bin');
      const docType = payload.docType || 'auto';
      if (!b64) return { ok: false, error: 'payload.fileBase64 required' };
      let buf;
      try { buf = Buffer.from(b64, 'base64'); } catch { return { ok: false, error: 'invalid base64' }; }
      if (buf.length > 8 * 1024 * 1024) return { ok: false, error: 'file too large (max 8 MB)' };

      const isPdf = buf.slice(0, 4).toString('ascii') === '%PDF';
      const jpeg = buf[0] === 0xff && buf[1] === 0xd8;
      const png = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      if (!isPdf && !jpeg && !png) return { ok: false, error: 'unsupported file type (need PDF/JPG/PNG)' };

      const sys = 'You extract structured data from Chinese invoices or bank statements. Output ONLY a JSON object {"rows":[["字段","值",...],...]} where the first row is the header. For invoices extract: 发票号码, 开票日期, 销售方, 购买方, 金额, 税额, 价税合计, 项目/货物名称. For bank statements extract one row per transaction: 日期, 摘要, 收入, 支出, 余额. Use only values present in the document.';

      let r;
      if (isPdf) {
        const pdfMod = await import('pdf-parse');
        const pdfParse = pdfMod.default || pdfMod;
        let text = '';
        try { text = String((await pdfParse(buf)).text || ''); }
        catch (e) { return { ok: false, error: 'PDF 解析失败: ' + String(e?.message || e).slice(0, 100) }; }
        if (!text.trim()) return { ok: false, error: '该 PDF 是扫描件（无文字层）。请上传 JPG/PNG 图片，或使用电子发票 PDF。' };
        r = await llm.complete({ system: sys, prompt: text.slice(0, 12000), maxTokens: 4000, json: true });
      } else {
        const mime = jpeg ? 'image/jpeg' : 'image/png';
        r = await llm.completeVision({
          imageBase64: b64, mimeType: mime,
          prompt: sys + (docType === 'auto' ? '' : ` Document type: ${docType}.`),
          maxTokens: 1500, json: true,
        });
      }

      let rows;
      if (r.mock) {
        rows = [['字段', '值'], ['发票号码', '(演示) 12345678'], ['价税合计', '(演示) 100.00'], ['提示', '配置 VISION_API_KEY / LLM_API_KEY 后返回真实识别结果']];
      } else {
        try { rows = JSON.parse(r.text).rows || []; } catch { rows = [['(识别结果)', r.text.slice(0, 500)]]; }
      }
      if (!Array.isArray(rows) || !rows.length) rows = [['(no data detected)']];

      const xlMod = await import('exceljs');
      const ExcelJS = xlMod.default || xlMod;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Sheet1');
      ws.addRows(rows);
      const outBuf = await wb.xlsx.writeBuffer();

      return {
        ok: true,
        output: `识别完成：${rows.length} 行。下载 Excel 台账。`,
        outputFile: {
          buffer: Buffer.from(outBuf),
          filename: filename.replace(/\.[^.]+$/, '') + '.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        usage: { inTok: r.inTok, outTok: r.outTok, cost: r.cost, mock: r.mock },
      };
    },
  },

  'pdf:toexcel': {
    id: 'pdf:toexcel',
    name: 'PDF 转 Excel 表格',
    kind: 'llm',
    priceUsd: 1.0,
    maxTokens: 6000,
    estInputText: 'x'.repeat(15000),
    description: 'Extract tables from a text-based PDF and deliver a real .xlsx file. (Scanned/image PDFs not supported yet.)',
    async handler(payload, llm) {
      const b64 = payload.fileBase64;
      const filename = String(payload.filename || 'document.pdf');
      if (!b64) return { ok: false, error: 'payload.fileBase64 required (PDF as base64)' };
      if (!/^[A-Za-z0-9+/=\s]+$/.test(b64.slice(0, 1000))) return { ok: false, error: 'fileBase64 is not valid base64' };
      let buf;
      try { buf = Buffer.from(b64, 'base64'); } catch { return { ok: false, error: 'invalid base64 data' }; }
      if (buf.length > 10 * 1024 * 1024) return { ok: false, error: 'file too large (max 10 MB)' };

      const pdfMod = await import('pdf-parse');
      const pdfParse = pdfMod.default || pdfMod;
      let text = '';
      try {
        const data = await pdfParse(buf);
        text = String(data.text || '');
      } catch (e) {
        return { ok: false, error: 'PDF 解析失败（扫描件/图片型 PDF 暂不支持）: ' + String(e?.message || e).slice(0, 120) };
      }
      if (!text.trim()) return { ok: false, error: 'no extractable text in this PDF (is it a scanned image?)' };

      const capped = text.slice(0, 15000);
      const r = await llm.complete({
        system: 'You convert extracted PDF text into a spreadsheet table. Output ONLY a JSON object {"rows":[["cell","cell",...],...]}. Infer the table structure; if the text is not tabular, put each line in a single-column row. Keep numbers numeric.',
        prompt: capped,
        maxTokens: 6000,
        json: true,
      });
      let rows;
      try { rows = JSON.parse(r.text).rows || []; } catch {
        rows = capped.split(/\r?\n/).filter(l => l.trim()).map(l => [l.trim()]);
      }
      if (!Array.isArray(rows) || !rows.length) rows = [['(no table detected)']];

      const xlMod = await import('exceljs');
      const ExcelJS = xlMod.default || xlMod;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Sheet1');
      ws.addRows(rows);
      const outBuf = await wb.xlsx.writeBuffer();

      return {
        ok: true,
        output: `PDF converted: ${rows.length} rows x ${(rows[0] || []).length} columns. Download the .xlsx below.`,
        outputFile: {
          buffer: Buffer.from(outBuf),
          filename: filename.replace(/\.pdf$/i, '') + '.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        usage: { inTok: r.inTok, outTok: r.outTok, cost: r.cost, mock: r.mock },
        meta: { chars: text.length },
      };
    },
  },
};

export function listServices() {
  return Object.values(services).map(s => ({
    id: s.id, name: s.name, kind: s.kind, priceUsd: s.priceUsd, description: s.description,
  }));
}

// --- small utilities ---

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

function escapeCsv(v) {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function mapWithTemplate(input, template) {
  if (Array.isArray(template)) return template.map(t => mapWithTemplate(input, t));
  if (template && typeof template === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(template)) out[k] = mapWithTemplate(input, v);
    return out;
  }
  if (typeof template === 'string' && template.startsWith('$')) return resolvePath(input, template.slice(1));
  return template;
}

function resolvePath(obj, path) {
  const segs = path.split('.').flatMap(s => {
    const m = s.match(/^([^\[]+)\[(\d+)\]$/);
    return m ? [m[1], Number(m[2])] : [s];
  });
  let cur = obj;
  for (const seg of segs) {
    if (cur === null || cur === undefined) return null;
    cur = cur[seg];
  }
  return cur === undefined ? null : cur;
}
