// Delivery: email (minimal SMTPS over TLS, port 465) and webhook callbacks.
// When SMTP is not configured, delivery is recorded and stored for API pickup.
import tls from 'node:tls';
import { config } from './config.mjs';

export async function deliverEmail(to, subject, text, attachments = []) {
  const d = config.delivery;
  if (!to) return { method: 'api', status: 'stored' };
  if (!d.smtpHost) {
    return { method: 'api', status: 'stored', note: 'SMTP not configured; result available via API' };
  }
  const message = buildMime(d.mailFrom, to, subject, text, attachments);
  try {
    await smtpSend(d.smtpHost, d.smtpPort, d.smtpUser, d.smtpPass, d.mailFrom, to, message);
    return { method: 'email', status: 'sent' };
  } catch (e) {
    return { method: 'email', status: 'failed', note: String(e.message || e) };
  }
}

export async function deliverWebhook(url, payload) {
  if (!url) return { method: 'webhook', status: 'skipped' };
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) return { method: 'webhook', status: 'sent', attempt };
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 1000 * attempt));
  }
  return { method: 'webhook', status: 'failed' };
}

function smtpSend(host, port, user, pass, from, to, message) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host, rejectUnauthorized: true }, () => {
      const send = (s) => sock.write(s);
      let stage = 0;
      let buf = '';
      sock.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        while (buf.includes('\r\n')) {
          const idx = buf.indexOf('\r\n');
          const line = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          if (!/^\d{3}/.test(line)) continue;
          const code = Number(line.slice(0, 3));
          if (stage === 0) { send(`EHLO autonomo\r\n`); stage = 1; }
          else if (stage === 1) { send(`AUTH LOGIN\r\n`); stage = 2; }
          else if (stage === 2) { send(Buffer.from(user).toString('base64') + '\r\n'); stage = 3; }
          else if (stage === 3) { send(Buffer.from(pass).toString('base64') + '\r\n'); stage = 4; }
          else if (stage === 4) { send(`MAIL FROM:<${from.replace(/^.*<|>.*$/g, '')}>\r\n`); stage = 5; }
          else if (stage === 5) { send(`RCPT TO:<${to}>\r\n`); stage = 6; }
          else if (stage === 6) { send(`DATA\r\n`); stage = 7; }
          else if (stage === 7) { send(message + '\r\n.\r\n'); stage = 8; }
          else if (stage === 8) { send('QUIT\r\n'); stage = 9; }
          else if (stage === 9) { sock.end(); }
          if (code >= 500 && stage < 9) { sock.destroy(); reject(new Error('SMTP: ' + line)); }
        }
      });
      sock.on('error', reject);
      sock.on('close', () => (stage >= 8 ? resolve() : reject(new Error('SMTP closed early'))));
    });
    sock.on('error', reject);
  });
}

function buildMime(from, to, subject, text, attachments = []) {
  const boundary = '----autonomo_' + Date.now().toString(36);
  const parts = [];
  parts.push(
    `From: ${from}`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text, 'utf8').toString('base64'),
  );
  for (const att of attachments) {
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.contentType || 'application/octet-stream'}; name="${att.filename}"`,
      'Content-Disposition: attachment; filename="' + att.filename + '"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(att.content).toString('base64'),
    );
  }
  parts.push(`--${boundary}--`);
  return parts.join('\r\n');
}
