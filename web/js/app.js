import { collectEnvironment, assess } from './compat.js';
import { PRESETS, recommendPreset, renderSize } from './presets.js';
import { InputManager, DEFAULT_KEYS, KEY_PRESETS, ACTION_LABELS } from './input.js';
import { SLOTS, pick, restore, regrant, forget, hashFile, hasPicker, sameHash } from './gamedata.js';
import { createAudio, testTone } from './audio.js';
import { testWebGPU, testWebGL2 } from './renderer-test.js';
import * as diag from './diag.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k === 'class' ? e.className = v : e.setAttribute(k, v);
  for (const c of kids.flat()) e.append(c instanceof Node ? c : document.createTextNode(c ?? '')); return e; };
const KEY = 'recomp.settings.v1';
const settings = Object.assign({ preset: null, renderScale: null, keys: DEFAULT_KEYS }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(settings));
const files = {}; let env, result, audio;
const canvas = $('#stage'); const input = new InputManager(canvas, settings.keys);
diag.install();

// ---------- tabs
const tabs = ['play', 'data', 'graphics', 'controls', 'compat', 'diag'];
function show(t) { tabs.forEach(x => { $('#tab-' + x).classList.toggle('on', x === t); $('#nav-' + x).setAttribute('aria-selected', x === t); }); location.hash = t; }
tabs.forEach(t => $('#nav-' + t).addEventListener('click', () => show(t)));

// ---------- compat
const ICON = { ok: '✔', warn: '▲', fail: '✖', info: 'ℹ' };
function renderCompat() {
  const box = $('#compat-list'); box.replaceChildren(...result.checks.map(c => h('li', { class: 's-' + c.status }, h('b', {}, `${ICON[c.status]} ${c.label}`), h('span', {}, c.detail))));
  $('#prereq').textContent = { blocked: 'BLOCKED', limited: 'LIMITED', candidate: 'PREREQUISITES MET' }[result.prerequisites.level];
  $('#prereq').className = 'badge ' + result.prerequisites.level;
  $('#gameplay-note').textContent = result.gameplay.reason;
  $('#env-summary').textContent = `${env.ua.chromeOS ? 'ChromeOS · ' : ''}${env.cores ?? '?'} cores · ${env.deviceMemoryGB ?? '?'} GB · ${env.webgpu.available ? 'WebGPU' : env.webgl2.available ? 'WebGL2' : 'no GPU API'}`;
}
$('#rerun').addEventListener('click', async () => { env = await collectEnvironment(); result = assess(env); renderCompat(); diag.note('info', 'Compatibility re-run'); });

// ---------- renderer test
$('#rt-run').addEventListener('click', async () => {
  const out = $('#rt-out'), api = $('#rt-api').value; out.textContent = 'Running…';
  const c = $('#rt-canvas'); const sz = renderSize(c.clientWidth, c.clientHeight, devicePixelRatio, currentScale()); c.width = sz.width; c.height = sz.height;
  try { const r = api === 'webgpu' ? await testWebGPU(c) : await testWebGL2(c);
    out.textContent = `${r.api}: ${r.fps} fps avg (${r.avgMs} ms, p95 ${r.p95Ms} ms) @ ${c.width}×${c.height}, ${r.instances} instanced triangles. Synthetic: says nothing about game performance.`; diag.note('info', 'Renderer test', r); }
  catch (e) { out.textContent = 'Failed: ' + e.message; diag.note('error', 'Renderer test failed: ' + e.message); }
});
$('#audio-test').addEventListener('click', async () => { try { audio ??= await createAudio(); await testTone(audio); $('#audio-out').textContent = JSON.stringify(audio.info()); } catch (e) { $('#audio-out').textContent = 'Failed: ' + e.message; diag.note('error', 'Audio: ' + e.message); } });

// ---------- game data
function renderData() {
  $('#data-warn').textContent = hasPicker() ? '' : 'This browser lacks the File System Access API; selections cannot be remembered.';
  $('#slots').replaceChildren(...SLOTS.map(s => { const f = files[s.id];
    const status = h('span', { class: 'mute' }, f ? `${f.file.size.toLocaleString()} bytes` : 'not selected');
    const sha = h('code', { class: 'sha' }), prog = h('progress', { max: 1, value: 0, hidden: '' }), exp = h('input', { placeholder: 'expected SHA-256 (optional)', 'aria-label': 'expected hash' });
    const res = h('span', {});
    return h('div', { class: 'slot' }, h('div', {}, h('b', {}, s.label), h('small', {}, ' ' + s.hint)), status,
      h('div', { class: 'row' },
        h('button', { onclick: async () => { try { files[s.id] = await pick(s.id); diag.note('info', 'Selected ' + s.id, { size: files[s.id].file.size }); renderData(); } catch (e) { if (e.name !== 'AbortError') diag.note('error', 'Pick failed: ' + e.message); } } }, f ? 'Change…' : 'Choose file…'),
        f && h('button', { onclick: async () => { prog.hidden = false; try { const r = await hashFile(f.file, p => prog.value = p); sha.textContent = r.hex; f.hash = r.hex; res.textContent = exp.value ? (sameHash(r.hex, exp.value) ? ' ✔ matches' : ' ✖ DIFFERENT') : ''; diag.note('info', 'Hashed ' + s.id, { sha256: r.hex }); } catch (e) { sha.textContent = 'hash failed: ' + e.message; } prog.hidden = true; } }, 'Compute SHA-256'),
        f && h('button', { class: 'ghost', onclick: async () => { delete files[s.id]; await forget(s.id); renderData(); } }, 'Forget')),
      f && h('div', { class: 'row' }, exp, res), prog, sha); }));
}
async function restoreAll() { for (const s of SLOTS) { const r = await restore(s.id); if (r?.file) files[s.id] = r; else if (r?.needsPermission) files[s.id] = { ...r, file: null }; } renderData(); }
$('#regrant').addEventListener('click', async () => { for (const [id, f] of Object.entries(files)) if (f.needsPermission) try { files[id] = await regrant(f.handle); } catch (e) { diag.note('error', 'Re-grant ' + id + ': ' + e.message); } renderData(); });

// ---------- graphics
const currentPreset = () => settings.preset || recommendPreset(env);
const currentScale = () => settings.renderScale ?? PRESETS[currentPreset()].renderScale;
function renderGraphics() {
  const p = currentPreset(), rec = recommendPreset(env);
  $('#preset-btns').replaceChildren(...Object.keys(PRESETS).map(k => h('button', { class: k === p ? 'on' : '', onclick: () => { settings.preset = k; settings.renderScale = null; save(); renderGraphics(); } }, k.toUpperCase() + (k === rec ? ' (suggested)' : ''))));
  const cfg = PRESETS[p]; $('#scale').value = currentScale(); $('#scale-val').textContent = Math.round(currentScale() * 100) + '%';
  $('#preset-cfg').textContent = JSON.stringify({ ...cfg, renderScale: currentScale(), heapBudgetMB: result.heapBudgetMB }, null, 1);
  $('#gfx-warn').textContent = (p === 'high' && rec !== 'high') ? 'HIGH is not recommended for this device and may not run.' : '';
}
$('#scale').addEventListener('input', e => { settings.renderScale = +e.target.value; save(); renderGraphics(); });

// ---------- controls
function renderControls() {
  $('#keys').replaceChildren(...Object.keys(ACTION_LABELS).map(a => { const b = h('button', { class: 'key', onclick: async () => { b.textContent = 'press key…'; const c = await input.rebind(a); settings.keys[a] = c; save(); b.textContent = c; } }, input.keys[a]);
    return h('div', { class: 'keyrow' }, h('span', {}, ACTION_LABELS[a]), b); }));
  $('#reset-keys').onclick = () => { Object.assign(input.keys, DEFAULT_KEYS); settings.keys = { ...DEFAULT_KEYS }; save(); renderControls(); };
  $('#key-preset').onchange = e => { const k = { ...KEY_PRESETS[e.target.value] }; Object.assign(input.keys, k); settings.keys = k; save(); renderControls(); };
}
(function padLoop() { const s = input.poll(); $('#pad-live').textContent = `pads: ${input.padCount} | buttons 0x${s.buttons.toString(16).padStart(4, '0')} | LT ${s.lt} RT ${s.rt} | L(${s.lx},${s.ly}) R(${s.rx},${s.ry})`; requestAnimationFrame(padLoop); })();

// ---------- play / loading
const overlay = $('#loading'), stages = $('#stages');
async function stage(name, fn) { const li = h('li', {}, '… ' + name); stages.append(li);
  try { const r = await fn(); li.textContent = '✔ ' + name + (r ? ': ' + r : ''); return r ?? true; } catch (e) { li.textContent = '✖ ' + name + ': ' + e.message; li.className = 'bad'; diag.note('error', name + ': ' + e.message); throw e; } }
$('#play').addEventListener('click', async () => {
  stages.replaceChildren(); overlay.hidden = false; $('#load-err').textContent = '';
  try {
    await stage('Environment check', async () => { if (result.prerequisites.level === 'blocked') throw new Error(result.prerequisites.reasons.join(' ')); return result.prerequisites.level; });
    await stage('Game data selected', async () => { const miss = SLOTS.filter(s => !files[s.id]?.file); if (miss.length) throw new Error('Missing: ' + miss.map(s => s.id).join(', ') + '. Choose them under Game Data.'); return '3 files (local)'; });
    await stage('Audio output', async () => { audio ??= await createAudio(); return audio.ctx.sampleRate + ' Hz'; });
    const rt = await stage('Game runtime', async () => { try { return await import('../runtime/gtav-runtime.js'); } catch { throw new Error('No runtime build is present on this site. The WebAssembly game runtime has not been built (see docs/WEB_PORT.md).'); } });
    const sz = renderSize(innerWidth, innerHeight, devicePixelRatio, currentScale()); canvas.width = sz.width; canvas.height = sz.height;
    overlay.hidden = true; await stage('Start', () => rt.start({ canvas, audio, files, input, settings: { ...PRESETS[currentPreset()], renderScale: currentScale() }, log: diag.note }));
  } catch (e) { $('#load-err').textContent = e.message; }
});
$('#load-close').addEventListener('click', () => overlay.hidden = true);
$('#fs').addEventListener('click', async () => { try { await $('#stage-wrap').requestFullscreen(); await navigator.keyboard?.lock?.(['Escape']); } catch (e) { diag.note('error', 'Fullscreen: ' + e.message); } });

// ---------- diagnostics
function renderDiag() { $('#log').textContent = diag.entries().map(e => `${e.t.slice(11, 19)} ${e.level.toUpperCase()} ${e.msg}`).join('\n') || '(empty)'; }
document.addEventListener('diag', renderDiag);
$('#export').addEventListener('click', () => diag.download('recomp-diagnostics.json', diag.buildReport(env, result, { settings: { ...settings, keys: undefined }, slots: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, { size: v.file?.size, sha256: v.hash }])) })));

// ---------- boot
(async () => { env = await collectEnvironment(); result = assess(env); renderCompat(); renderGraphics(); renderControls(); renderData(); renderDiag(); show(location.hash.slice(1) || 'play'); restoreAll(); diag.note('info', 'Launcher ready', { prereq: result.prerequisites.level }); })();
