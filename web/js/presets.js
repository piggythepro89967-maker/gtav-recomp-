// Graphics presets are a CONFIG CONTRACT for a future runtime; no runtime consumes them yet.
export const PRESETS = {
  low:    { renderScale: 0.50, shadowQuality: 'off',    drawDistance: 0.5, textureBudgetMB: 256,  anisotropy: 1, targetFps: 30 },
  medium: { renderScale: 0.75, shadowQuality: 'low',    drawDistance: 0.75, textureBudgetMB: 512,  anisotropy: 4, targetFps: 30 },
  high:   { renderScale: 1.00, shadowQuality: 'medium', drawDistance: 1.0, textureBudgetMB: 1024, anisotropy: 8, targetFps: 60 },
};
// Heuristic only: wasm32 caps at 4 GiB; navigator.deviceMemory is coarse and capped at 8.
export function heapBudgetMB(deviceMemoryGB) {
  const gb = deviceMemoryGB || 4;
  return Math.round(Math.min(3584, Math.max(512, gb * 1024 * 0.45)));
}
export function recommendPreset(env) {
  const vendor = (env.webgpu?.adapter?.vendor || '').toLowerCase();
  const arm = /arm|mali|qualcomm|adreno/.test(vendor) || /arm/i.test(env.ua?.arch || '');
  const cores = env.cores || 2, mem = env.deviceMemoryGB || 4;
  if (arm || cores <= 4 || mem <= 4 || !env.webgpu?.available) return 'low';
  if (cores >= 8 && mem >= 8) return 'medium';   // never auto-select high
  return 'low';
}
export function renderSize(cssW, cssH, dpr, scale) {
  const s = Math.max(0.25, Math.min(1, scale));
  return { width: Math.max(1, Math.round(cssW * dpr * s)), height: Math.max(1, Math.round(cssH * dpr * s)) };
}
