import { detectWasm } from './wasm-features.js';
import { recommendPreset, heapBudgetMB } from './presets.js';

export async function collectEnvironment() {
  const n = navigator, env = {
    secureContext: self.isSecureContext, crossOriginIsolated: !!self.crossOriginIsolated,
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    wasm: detectWasm(), cores: n.hardwareConcurrency || null, deviceMemoryGB: n.deviceMemory || null,
    ua: { chromeOS: /\bCrOS\b/.test(n.userAgent), platform: n.userAgentData?.platform || n.platform, mobile: !!n.userAgentData?.mobile },
    apis: { fsAccess: 'showOpenFilePicker' in self, opfs: !!n.storage?.getDirectory, gamepad: 'getGamepads' in n,
            audioWorklet: typeof AudioWorkletNode !== 'undefined', fullscreen: !!document.documentElement.requestFullscreen,
            keyboardLock: !!n.keyboard?.lock, pointerLock: 'requestPointerLock' in document.documentElement },
    webgpu: { available: false }, webgl2: { available: false }, storage: {},
  };
  try {
    const hi = await n.userAgentData?.getHighEntropyValues(['architecture', 'bitness', 'platformVersion']);
    if (hi) Object.assign(env.ua, { arch: hi.architecture, bitness: hi.bitness, platformVersion: hi.platformVersion });
  } catch {}
  try {
    const ad = n.gpu && await n.gpu.requestAdapter();
    if (ad) {
      const info = ad.info || (ad.requestAdapterInfo && await ad.requestAdapterInfo()) || {};
      env.webgpu = { available: true, isFallback: !!ad.isFallbackAdapter,
        adapter: { vendor: info.vendor, architecture: info.architecture, device: info.device, description: info.description },
        limits: { maxBufferSize: ad.limits.maxBufferSize, maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize },
        features: [...ad.features] };
    }
  } catch (e) { env.webgpu.error = String(e); }
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) { const x = gl.getExtension('WEBGL_debug_renderer_info');
      env.webgl2 = { available: true, maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
                     renderer: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'masked' }; }
  } catch (e) { env.webgl2.error = String(e); }
  try { const s = await n.storage?.estimate(); if (s) env.storage = { quotaGB: +(s.quota / 2**30).toFixed(1), usageGB: +(s.usage / 2**30).toFixed(2) }; } catch {}
  return env;
}

// Pure function (unit-tested in Node). "gameplay" is only true if a runtime build is actually present.
export function assess(env, { runtimePresent = false } = {}) {
  const checks = [], add = (id, label, status, detail) => checks.push({ id, label, status, detail });
  const w = env.wasm || {};
  add('secure', 'Secure context', env.secureContext ? 'ok' : 'fail', env.secureContext ? 'HTTPS/localhost' : 'Needed for WebGPU, file pickers, isolation.');
  add('wasm', 'WebAssembly', w.available ? 'ok' : 'fail', w.available ? `SIMD ${w.simd ? 'yes' : 'no'}, bulk-memory ${w.bulkMemory ? 'yes' : 'no'}, exceptions ${w.exceptions ? 'yes' : 'no'}, memory64 ${w.memory64 ? 'yes' : 'no'}` : 'Unavailable.');
  const thr = env.crossOriginIsolated && env.sharedArrayBuffer && w.threads;
  add('threads', 'Threads (SharedArrayBuffer)', thr ? 'ok' : 'fail', thr ? `${env.cores} logical cores reported` : 'Needs COOP/COEP headers (cross-origin isolation) and wasm atomics; the Xbox 360 target is multi-threaded.');
  const gpuOk = env.webgpu?.available && !env.webgpu.isFallback;
  add('webgpu', 'WebGPU', gpuOk ? 'ok' : (env.webgpu?.available ? 'warn' : 'fail'),
      gpuOk ? [env.webgpu.adapter.vendor, env.webgpu.adapter.architecture].filter(Boolean).join(' / ') || 'adapter present' : env.webgpu?.available ? 'Software/fallback adapter only: too slow.' : 'Not available.');
  add('webgl2', 'WebGL 2 (fallback)', env.webgl2?.available ? 'ok' : 'fail', env.webgl2?.available ? env.webgl2.renderer : 'Not available.');
  const mem = env.deviceMemoryGB;
  add('memory', 'Memory', !mem ? 'warn' : mem >= 8 ? 'ok' : mem >= 4 ? 'warn' : 'fail',
      mem ? `${mem} GB reported (browser caps at 8). Heap budget ≈ ${heapBudgetMB(mem)} MB (heuristic).` : 'Not reported by this browser.');
  add('files', 'Local file access', env.apis?.fsAccess ? 'ok' : 'warn', env.apis?.fsAccess ? 'File System Access API' : 'Fallback <input> only: no persistent handles.');
  const q = env.storage?.quotaGB;
  add('storage', 'Browser storage quota', q == null ? 'info' : q >= 20 ? 'ok' : 'warn',
      q == null ? 'Unknown' : `${q} GB quota. Copying ~16 GB of game files into browser storage ${q >= 20 ? 'may fit' : 'will NOT fit; must stream from the selected files instead'}.`);
  const arm = /arm/i.test(env.ua?.arch || '') || /arm|mali|adreno/i.test(env.webgpu?.adapter?.vendor || '');
  add('cpu', 'CPU architecture', arm ? 'warn' : 'info', arm ? 'ARM: unverified for this project; performance expected far below x86 targets.' : `${env.ua?.arch || 'unknown'}${env.ua?.chromeOS ? ' (ChromeOS)' : ''}`);

  const fail = id => checks.find(c => c.id === id)?.status === 'fail';
  const reasons = [];
  let level = 'candidate';
  if (fail('wasm') || fail('secure') || (fail('webgpu') && fail('webgl2'))) { level = 'blocked'; reasons.push('Missing a hard requirement (WebAssembly / secure context / any GPU API).'); }
  else if (fail('threads') || fail('webgpu') || fail('memory')) { level = 'limited'; reasons.push('Missing threads, WebGPU or enough memory.'); }
  return { prerequisites: { level, reasons }, checks,
    gameplay: runtimePresent ? { available: true, reason: 'Runtime build detected (unverified).' }
      : { available: false, reason: 'No browser build of the game runtime exists yet. This page can verify your device and data, not play the game.' },
    recommendedPreset: recommendPreset(env), heapBudgetMB: heapBudgetMB(env.deviceMemoryGB) };
}
