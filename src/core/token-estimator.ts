export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function calculateSavingsPercent(
  compactText: string,
  detailedText: string,
): number {
  const compactTokens = estimateTokens(compactText);
  const detailedTokens = estimateTokens(detailedText);
  if (detailedTokens <= 0) return 0;
  const saved = Math.round(((detailedTokens - compactTokens) / detailedTokens) * 100);
  return Math.max(0, saved);
}
