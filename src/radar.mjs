// Demand radar: discovers what people are asking for and scores service
// opportunities. Live source = public keyword-suggestion endpoint (free, no
// key). The seed catalog encodes durable demand patterns. Honest limitation:
// serious market volume data needs paid APIs (SerpAPI/Google Trends/etc.) —
// plug them in as additional sources with the same interface.
import { config } from './config.mjs';

const SEED_CATALOG = [
  { keyword: 'csv cleaner online', service: 'csv:clean', baseScore: 60 },
  { keyword: 'csv 去重 清洗', service: 'csv:clean', baseScore: 55 },
  { keyword: 'json transform mapping', service: 'json:transform', baseScore: 45 },
  { keyword: 'json 字段 映射 转换', service: 'json:transform', baseScore: 40 },
  { keyword: 'text summarizer api', service: 'text:summarize', baseScore: 70 },
  { keyword: '文章 摘要 生成', service: 'text:summarize', baseScore: 65 },
  { keyword: 'translation api cheap', service: 'text:translate', baseScore: 50 },
  { keyword: '翻译 接口 便宜', service: 'text:translate', baseScore: 45 },
];

export async function scan() {
  const report = { scannedAt: new Date().toISOString(), opportunities: [], live: !!config.radar.suggestUrl };
  for (const item of SEED_CATALOG) {
    let score = item.baseScore;
    let signals = 0;
    if (config.radar.suggestUrl) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(config.radar.suggestUrl + encodeURIComponent(item.keyword), { signal: ctrl.signal });
        clearTimeout(timer);
        const data = await res.json();
        const list = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
        signals = list.length;
        score += Math.min(signals * 2, 30);
      } catch {
        score += 0; // network hiccup: rely on base score
      }
    }
    report.opportunities.push({ keyword: item.keyword, service: item.service, score: Math.round(score), signals });
  }
  report.opportunities.sort((a, b) => b.score - a.score);
  return report;
}
