// Approximate order for the bundled models with their recommended settings, not measured timings.
export function comfyuiSpeedRank(model) {
  const name = String(model?.id || '').toLowerCase();
  if (name.includes('dreamshaper8_lcm')) return 0;
  if (name.includes('dreamshaperxl_turbo-lightning')) return 1;
  if (name.includes('dreamshaperxl_turbo') || name === 'comfyui:default') return 2;
  if (name.includes('animagine-xl-3.1')) return 3;
  if (name.includes('z-image-turbo')) return 4;
  if (name.includes('flux1-schnell')) return 5;
  if (name.includes('sd3.5_medium') || name.includes('sd3_5_medium')) return 6;
  if (name.includes('flux1-dev')) return 7;
  return Infinity;
}

export function sortComfyuiByEstimatedSpeed(models) {
  return [...models].sort((a, b) => comfyuiSpeedRank(a) - comfyuiSpeedRank(b));
}
