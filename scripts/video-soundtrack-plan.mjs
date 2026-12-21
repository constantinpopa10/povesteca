import { VIDEO_SOUNDTRACK_KINDS, validVideoSoundtrack } from '../src/video-soundtrack.js';

// The public catalog does not reliably distinguish music from effects; the admin selects the
// intended kind. Provider and duration are checked without inventing missing pricing information.
export function planSoundtracks(settings, models, clipSeconds, { apiKey, muxAvailable } = {}) {
  if (!validVideoSoundtrack(settings)) return { error:'soundtrack_not_configured' };
  const kinds = VIDEO_SOUNDTRACK_KINDS.filter(kind => settings[kind].enabled);
  // Nothing chosen is allowed: the local clip is then stored without a soundtrack.
  if (!kinds.length) return { tracks:{}, estimatedUsd:0 };
  const tracks = {};
  let cost = 0;
  for (const kind of kinds) {
    const choice = settings[kind];
    // The local ComfyUI workflow generates one synchronized track from the clip frames,
    // so it needs no catalog entry and no API key; its cost is only electricity.
    if (choice.provider === 'comfyui') {
      tracks[kind] = { ...choice, duration:clipSeconds };
      cost = null;
      continue;
    }
    if (choice.provider !== 'pollinations')
      return { error:'soundtrack_provider_unavailable', kind, provider:choice.provider };
    if (!apiKey) return { error:'soundtrack_not_configured', kind, provider:choice.provider };
    const model = models.find(item => item.provider === choice.provider && item.id === choice.model);
    if (!model || model.available === false)
      return { error:'soundtrack_model_unavailable', kind, model:choice.model };
    const wanted = Math.ceil(clipSeconds);
    let duration = wanted;
    if (Array.isArray(model.durations) && model.durations.length) {
      duration = [...model.durations].filter(n => Number.isFinite(n) && n >= clipSeconds)
        .sort((a, b) => a - b)[0];
    } else {
      if (Number.isFinite(model.minSeconds)) duration = Math.max(duration, model.minSeconds);
      if (Number.isFinite(model.maxSeconds) && duration > model.maxSeconds) duration = undefined;
    }
    if (!Number.isFinite(duration))
      return { error:'soundtrack_duration_unavailable', kind, model:choice.model };
    tracks[kind] = { ...choice, duration };
    if (cost !== null) cost = Number.isFinite(model.usdPerSecond) && model.usdPerSecond > 0
      ? cost + duration * model.usdPerSecond : null;
  }
  if (!muxAvailable) return { error:'soundtrack_mux_unavailable' };
  return { tracks, estimatedUsd:cost === null ? null : Math.round(cost * 10000) / 10000 };
}
