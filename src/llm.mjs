// LLM adapter (OpenAI-compatible /chat/completions) with real token metering
// and a hard output-token cap. Falls back to a deterministic mock when no
// API key is configured so the whole system runs offline.
import { config } from './config.mjs';
import { costOfTokens } from './guard.mjs';

export async function complete({ system, prompt, maxTokens = 512, json = false }) {
  const llm = config.llm;
  if (!llm.apiKey) return mockComplete(prompt, maxTokens);

  const body = {
    model: llm.model,
    messages: [
      { role: 'system', content: system || 'You are a precise assistant. Answer only what is asked.' },
      { role: 'user', content: prompt },
    ],
    max_tokens: maxTokens,
    temperature: 0.2,
    stream: false,
  };
  if (json) body.response_format = { type: 'json_object' };

  const res = await fetch(llm.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LLM HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  const usage = data.usage || {};
  const inTok = usage.prompt_tokens || 0;
  const outTok = usage.completion_tokens || 0;
  const cost = costOfTokens(inTok, outTok);
  return { text: data.choices?.[0]?.message?.content || '', inTok, outTok, cost, mock: false };
}

function mockComplete(prompt, maxTokens) {
  const text = prompt
    .split(/\s+/)
    .slice(0, Math.min(60, maxTokens / 2))
    .join(' ');
  const outTok = Math.ceil(text.length / 4) || 4;
  return { text: `[mock] ${text}`, inTok: Math.ceil(prompt.length / 4), outTok, cost: 0, mock: true };
}
