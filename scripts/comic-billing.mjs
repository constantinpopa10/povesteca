// Save the billing class at generation time so later plan or catalog changes cannot relabel a comic.
const PLAN_PROVIDERS = new Set(['codex-cli', 'antigravity-cli', 'minimax-coding-plan']);
const PAY_PER_USE_PROVIDERS = new Set(['deepseek']);

export function comicBillingClass(provider, catalogModel = {}, { hasApiKey = false } = {}) {
  if (provider === 'comfyui') return 'free';
  if (PLAN_PROVIDERS.has(provider)) return 'subscription';
  if (provider === 'pollinations') {
    if (hasApiKey || catalogModel?.paidOnly === true) return 'paid';
    return catalogModel?.paidOnly === false ? 'free' : null;
  }
  if (catalogModel?.isFree === true) return 'free';
  if (PAY_PER_USE_PROVIDERS.has(provider)) return 'paid';
  return null;
}
