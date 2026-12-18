import { TEXT_PROVIDERS, IMAGE_PROVIDERS } from './ai-models.js';

const BILLING_CLASSES = new Set(['subscription', 'free', 'paid']);

function getStage(comic, stage, providers) {
  const providerId = comic[`${stage}Provider`];
  const modelId = comic[`${stage}Model`];
  const prefix = `${providerId}:`;
  const model = comic[`${stage}ModelName`] ||
    (providerId && modelId?.startsWith(prefix) ? modelId.slice(prefix.length) : modelId);
  if (!model && !providerId) return null;
  const billing = comic[`${stage}Billing`];
  return {
    model: model || null,
    provider: providers.find(provider => provider.id === providerId)?.name || providerId || null,
    billing: BILLING_CLASSES.has(billing) ? billing : null,
  };
}

function timestamp(value) {
  return value == null || value === '' || typeof value === 'boolean' ? NaN : Number(value);
}

// Show only facts that were recorded, without guessing billing or elapsed time for older comics.
export function getComicGenerationInfo(comic = {}) {
  const text = getStage(comic, 'text', TEXT_PROVIDERS);
  const image = getStage(comic, 'image', IMAGE_PROVIDERS);
  if (text) {
    const { textUsage:usage, textPrice:price } = comic;
    if (usage) text.usage = usage;
    if (price) text.price = price;
    if (usage && price) {
      const { input, cachedInput = 0, cacheWrite = 0, output } = usage;
      const nonCached = Math.max(0, input - cachedInput);
      const cost = (nonCached * price.input + cachedInput * price.cacheRead +
        cacheWrite * price.cacheWrite + output * price.output) / 1e6;
      if (Number.isFinite(cost)) text.apiCostUsd = cost;
    }
  }
  if (image && comic.imageUnitPrice) {
    const unitPrice = comic.imageUnitPrice;
    const count = Array.isArray(comic.pages) && comic.pages.length
      ? comic.pages.reduce((sum, page) => sum + (page.panels || []).filter(panel => panel.artwork).length, 0)
      : comic.panelCount;
    image.unitPrice = unitPrice;
    if (Number.isFinite(count)) image.imageCount = count;
    if (Number.isFinite(unitPrice.amount) && count > 0) {
      image.pollenCost = { count, unit:unitPrice.amount, total:count * unitPrice.amount };
    }
  }
  const total = Number(comic.durationMs);
  const started = timestamp(comic.startedAt);
  const finished = timestamp(comic.finishedAt);
  const durationMs = Number.isFinite(total) && total > 0 ? total
    : Number.isFinite(started) && Number.isFinite(finished) && finished >= started ? finished - started
      : null;
  return { text, image, durationMs, missing: !text && !image && durationMs === null };
}
