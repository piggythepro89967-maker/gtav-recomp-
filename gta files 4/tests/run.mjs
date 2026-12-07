import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { Sha256 } from '../web/js/sha256.js';
import { detectWasm } from '../web/js/wasm-features.js';
import { assess } from '../web/js/compat.js';
import { recommendPreset, heapBudgetMB, renderSize } from '../web/js/presets.js';
import { padToState, keysToState, mergeStates, XB, DEFAULT_KEYS, KEY_PRESETS } from '../web/js/input.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('sha256 matches node crypto (empty, short, boundary sizes, 5 MB chunked)', () => {
  for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
    const b = randomBytes(len); assert.equal(new Sha256().update(b).digestHex(), createHash('sha256').update(b).digest('hex'), 'len ' + len); }
  const big = randomBytes(5_000_003), s = new Sha256(); for (let i = 0; i < big.length; i += 65537) s.update(big.subarray(i, i + 65537));
  assert.equal(s.digestHex(), createHash('sha256').update(big).digest('hex'));
});
t('wasm feature probes validate in this Node engine', () => {
  const w = detectWasm(); console.log('   node reports:', JSON.stringify(w));
  assert.equal(w.available, true); assert.equal(w.simd, true); assert.equal(w.bulkMemory, true); assert.equal(w.threads, true);
});
const good = { secureContext: true, crossOriginIsolated: true, sharedArrayBuffer: true, wasm: { available: true, simd: true, threads: true, bulkMemory: true, exceptions: true, memory64: false },
  cores: 8, deviceMemoryGB: 8, ua: { chromeOS: true, arch: 'x86' }, apis: { fsAccess: true }, webgpu: { available: true, adapter: { vendor: 'intel' } }, webgl2: { available: true, renderer: 'x' }, storage: { quotaGB: 40 } };
t('capable x86 Chromebook: prerequisites met, but gameplay still NOT claimed', () => {
  const r = assess(good); assert.equal(r.prerequisites.level, 'candidate'); assert.equal(r.gameplay.available, false); assert.equal(r.recommendedPreset, 'medium'); });
t('no cross-origin isolation -> limited', () => { assert.equal(assess({ ...good, crossOriginIsolated: false }).prerequisites.level, 'limited'); });
t('no GPU API at all -> blocked', () => { assert.equal(assess({ ...good, webgpu: { available: false }, webgl2: { available: false } }).prerequisites.level, 'blocked'); });
t('ARM device: low preset, warning, never auto-high', () => {
  const arm = { ...good, ua: { chromeOS: true, arch: 'arm' }, webgpu: { available: true, adapter: { vendor: 'arm' } } };
  assert.equal(recommendPreset(arm), 'low'); assert.equal(assess(arm).checks.find(c => c.id === 'cpu').status, 'warn'); });
t('4 GB device cannot reach medium; quota <20GB warns about copying', () => {
  assert.equal(recommendPreset({ ...good, deviceMemoryGB: 4 }), 'low');
  assert.equal(assess({ ...good, storage: { quotaGB: 9 } }).checks.find(c => c.id === 'storage').status, 'warn'); });
t('heap budget clamps', () => { assert.equal(heapBudgetMB(64), 3584); assert.equal(heapBudgetMB(0.5), 512); assert.equal(heapBudgetMB(8), 3584); assert.equal(heapBudgetMB(6), 2765); });
t('render scale', () => { assert.deepEqual(renderSize(1366, 768, 1, 0.5), { width: 683, height: 384 }); assert.equal(renderSize(10, 10, 1, 0).width, 3); });
t('gamepad -> XInput state', () => {
  const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0.5, -1, 0, 0.05] };
  pad.buttons[0].pressed = true; pad.buttons[12].pressed = true; pad.buttons[7] = { pressed: true, value: 1 };
  const s = padToState(pad); assert.equal(s.buttons, XB.A | XB.UP); assert.equal(s.rt, 255); assert.equal(s.ly, 32767); assert.ok(Math.abs(s.lx - 16384) < 2); assert.equal(s.ry, 0); });
t('keyboard -> XInput, diagonal normalised, merge prefers larger', () => {
  const k = keysToState(new Set(['KeyW', 'KeyD', 'Space']), DEFAULT_KEYS); assert.equal(k.buttons, XB.A); assert.ok(k.lx > 0 && k.lx < 32767 && k.lx === k.ly);
  assert.equal(mergeStates(k, { buttons: XB.B, lt: 0, rt: 0, lx: 32767, ly: 0, rx: 0, ry: 0 }).lx, 32767); });
t('chromebook preset: trigger + look with keyboard only; unbound keys never fire', () => {
  const k = keysToState(new Set(['KeyX', 'KeyL', 'KeyI']), KEY_PRESETS.chromebook); assert.equal(k.rt, 255); assert.equal(k.rx, 32767); assert.equal(k.ry, 32767);
  assert.equal(keysToState(new Set(['']), KEY_PRESETS.standard).rx, 0); });
console.log(`\n${n} test groups passed (Node ${process.version}; browser-only paths NOT covered)`);
