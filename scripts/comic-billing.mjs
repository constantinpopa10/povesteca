// Save the billing class at generation time so later plan or catalog changes cannot relabel a comic.
const PLAN_PROVIDERS = new Set(['codex-cli', 'antigravity-cli', 'minimax-coding-plan']);
const PAY_PER_USE_PROVIDERS = new Set(['deepseek']);

export function comicBillingClass(provider, catalogModel = {}) {
  if (PLAN_PROVIDERS.has(provider)) return 'subscription';
  if (catalogModel.isFree === true || catalogModel.paidOnly === false) return 'free';
  if (catalogModel.paidOnly === true || PAY_PER_USE_PROVIDERS.has(provider)) return 'paid';
  return null;
}
