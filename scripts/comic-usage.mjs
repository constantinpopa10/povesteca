const fields = ['input', 'cachedInput', 'cacheWrite', 'output', 'reasoningOutput'];

export function addComicUsage(total, usage) {
  if (!fields.some(field => Number.isFinite(usage?.[field]))) return total;
  return Object.fromEntries(fields.map(field => [
    field, (total?.[field] ?? 0) + (Number.isFinite(usage[field]) ? usage[field] : 0),
  ]));
}

export function outputWithReasoning(output, reasoning) {
  return Number.isFinite(output) || Number.isFinite(reasoning)
    ? (Number.isFinite(output) ? output : 0) + (Number.isFinite(reasoning) ? reasoning : 0)
    : undefined;
}
