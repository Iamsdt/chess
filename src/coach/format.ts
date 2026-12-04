/** How the panel writes token counts and costs. Shared by the bubble footer and "What Sage sees". */

export function formatTokens(tokens: number): string {
  return tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens)
}

/** Only for a cost the provider reported: Sage never guesses a price. */
export function formatCost(usd: number): string {
  return `≈ $${usd.toFixed(3)}`
}
