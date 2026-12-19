// Limits are stored by provider and exact model ID; absent entries keep each task's existing default.
export function textTokenLimit(limits, provider, model) {
  const value = limits?.[provider]?.[model];
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function supportsTextTokenLimit(provider) {
  return provider !== 'codex-cli' && provider !== 'antigravity-cli';
}
