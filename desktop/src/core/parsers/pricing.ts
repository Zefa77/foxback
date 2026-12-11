interface ModelPricing {
  inputPerMillion: number;
  cacheReadPerMillion: number;
  outputPerMillion: number;
  contextWindow: number;
}

const DEFAULT_PRICING: ModelPricing = {
  inputPerMillion: 3.0,
  cacheReadPerMillion: 0.3,
  outputPerMillion: 15.0,
  contextWindow: 200_000
};

const MODEL_PRICING: Array<{ match: RegExp; pricing: ModelPricing }> = [
  {
    match: /opus/i,
    pricing: { inputPerMillion: 15.0, cacheReadPerMillion: 1.5, outputPerMillion: 75.0, contextWindow: 200_000 }
  },
  {
    match: /sonnet/i,
    pricing: { inputPerMillion: 3.0, cacheReadPerMillion: 0.3, outputPerMillion: 15.0, contextWindow: 200_000 }
  },
  {
    match: /haiku/i,
    pricing: { inputPerMillion: 0.8, cacheReadPerMillion: 0.08, outputPerMillion: 4.0, contextWindow: 200_000 }
  },
  {
    match: /o3-mini|o4-mini|gpt-4o-mini/i,
    pricing: { inputPerMillion: 1.1, cacheReadPerMillion: 0.55, outputPerMillion: 4.4, contextWindow: 200_000 }
  },
  {
    match: /o3|o1|gpt-5|codex/i,
    pricing: { inputPerMillion: 2.5, cacheReadPerMillion: 1.25, outputPerMillion: 10.0, contextWindow: 200_000 }
  },
  {
    match: /gemini.*flash/i,
    pricing: { inputPerMillion: 0.15, cacheReadPerMillion: 0.0375, outputPerMillion: 0.6, contextWindow: 1_000_000 }
  },
  {
    match: /gemini/i,
    pricing: { inputPerMillion: 1.25, cacheReadPerMillion: 0.31, outputPerMillion: 10.0, contextWindow: 200_000 }
  }
];

function lookupPricing(model: string | undefined): ModelPricing {
  if (!model) return DEFAULT_PRICING;
  for (const entry of MODEL_PRICING) {
    if (entry.match.test(model)) return entry.pricing;
  }
  return DEFAULT_PRICING;
}

export function estimateCostUsd(
  model: string | undefined,
  inputTokens: number,
  cacheReadTokens: number,
  outputTokens: number
): number {
  const safeIn = Number.isFinite(inputTokens) && inputTokens > 0 ? inputTokens : 0;
  const safeCache = Number.isFinite(cacheReadTokens) && cacheReadTokens > 0 ? cacheReadTokens : 0;
  const safeOut = Number.isFinite(outputTokens) && outputTokens > 0 ? outputTokens : 0;
  if (safeIn === 0 && safeCache === 0 && safeOut === 0) return 0;

  const p = lookupPricing(model);
  const cost =
    (safeIn / 1_000_000) * p.inputPerMillion +
    (safeCache / 1_000_000) * p.cacheReadPerMillion +
    (safeOut / 1_000_000) * p.outputPerMillion;
  return Number.isFinite(cost) ? Number(cost.toFixed(4)) : 0;
}

export function estimateContextPercent(model: string | undefined, contextTokens: number): number {
  const safe = Number.isFinite(contextTokens) && contextTokens > 0 ? contextTokens : 0;
  if (safe === 0) return 0;
  const { contextWindow } = lookupPricing(model);
  const pct = Math.min(100, Math.round((safe / contextWindow) * 100));
  return Number.isFinite(pct) ? pct : 0;
}
