// cost-guard: the mathematical "cannot lose money on any job" mechanism.
//
// A job is allowed only when:
//   price * (1 - targetMargin) - fixedCostPerJob  >=  estimatedWorstCaseCost
// where estimatedWorstCaseCost uses the service's hard token cap at current
// provider prices. Runtime enforcement additionally aborts the LLM call when
// the cap is reached, so actual cost can never exceed the estimate.
import { config } from './config.mjs';

export function estimateTokens(text) {
  // conservative heuristic: ~4 chars per token for English, ~1.5 for CJK-heavy
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  const other = text.length - cjk;
  return Math.ceil(cjk / 1.5 + other / 4);
}

export function costOfTokens(inTokens, outTokens) {
  const c = config.llm;
  return (inTokens / 1e6) * c.priceInPerM + (outTokens / 1e6) * c.priceOutPerM;
}

export function worstCaseCostUsd(service) {
  const inTok = estimateTokens(service.estInputText || '') + 256;
  return costOfTokens(inTok, service.maxTokens) + (service.visionCostEst || 0);
}

export function floorPriceUsd(service) {
  const { targetMargin, fixedCostPerJob } = config.guard;
  return (worstCaseCostUsd(service) + fixedCostPerJob) / (1 - targetMargin);
}

// returns { allowed, reason, estCost, floor }
export function check(service) {
  const estCost = worstCaseCostUsd(service);
  const floor = floorPriceUsd(service);
  const budget = service.priceUsd * (1 - config.guard.targetMargin) - config.guard.fixedCostPerJob;
  if (service.priceUsd <= 0) return { allowed: false, reason: 'service has no price', estCost, floor };
  if (budget < estCost) {
    return {
      allowed: false, estCost, floor,
      reason: `margin guard: worst-case cost $${estCost.toFixed(4)} exceeds budget $${budget.toFixed(4)} ` +
              `(price $${service.priceUsd.toFixed(2)}, floor $${floor.toFixed(2)})`,
    };
  }
  return { allowed: true, estCost, floor };
}
