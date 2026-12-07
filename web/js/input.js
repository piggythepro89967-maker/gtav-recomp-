// Maps keyboard + mouse + Gamepad API (standard mapping) to an Xbox 360 XINPUT_GAMEPAD-shaped state,
// which is what the recompiled game's runtime expects. Pure functions are unit-tested in Node.
export const XB = { UP:0x1, DOWN:0x2, LEFT:0x4, RIGHT:0x8, START:0x10, BACK:0x20, LS:0x40, RS:0x80,
                    LB:0x100, RB:0x200, A:0x1000, B:0x2000, X:0x4000, Y:0x8000 };
const PAD_BTN = [XB.A, XB.B, XB.X, XB.Y, XB.LB, XB.RB, 0, 0, XB.BACK, XB.START, XB.LS, XB.RS, XB.UP, XB.DOWN, XB.LEFT, XB.RIGHT];
export const DEADZONE = { left: 7849, right: 8689 };   // XInput's documented constants
export const DEFAULT_KEYS = {
  lsUp:'KeyW', lsDown:'KeyS', lsLeft:'KeyA', lsRight:'KeyD', a:'Space', b:'KeyC', x:'KeyR', y:'KeyE',
  lb:'KeyQ', rb:'KeyF', lt:'ShiftLeft', rt:'Mouse0', ls:'KeyV', rs:'KeyG', start:'Escape', back:'Tab',
  up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight',
  rsUp:'', rsDown:'', rsLeft:'', rsRight:'' };
// Chromebook preset: no mouse buttons needed (trackpads lack easy right/middle click), keyboard look on IJKL.
export const KEY_PRESETS = { standard: DEFAULT_KEYS,
  chromebook: { ...DEFAULT_KEYS, lt:'KeyZ', rt:'KeyX', rsUp:'KeyI', rsDown:'KeyK', rsLeft:'KeyJ', rsRight:'KeyL', start:'KeyP', back:'KeyO' } };
export const ACTION_LABELS = { lsUp:'Move forward', lsDown:'Move back', lsLeft:'Move left', lsRight:'Move right', a:'A / Jump', b:'B', x:'X / Reload', y:'Y / Enter vehicle',
  lb:'LB', rb:'RB', lt:'LT / Aim', rt:'RT / Fire', ls:'L3', rs:'R3', start:'Start / Menu', back:'Back', up:'D-pad up', down:'D-pad down', left:'D-pad left', right:'D-pad right', rsUp:'Look up', rsDown:'Look down', rsLeft:'Look left', rsRight:'Look right' };

const dz = (v, d) => { const m = Math.abs(v); return m < d ? 0 : v; };
const stick = (x, y, d) => { // standard-mapping axes are -1..1, y down; XInput y is up
  let sx = Math.round(x * 32767), sy = Math.round(-y * 32767);
  if (Math.hypot(sx, sy) < d) sx = sy = 0; return [Math.max(-32768, Math.min(32767, sx)), Math.max(-32768, Math.min(32767, sy))]; };

export function emptyState() { return { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 }; }

export function padToState(pad) {
  const s = emptyState(); if (!pad) return s;
  pad.buttons.forEach((b, i) => { if (b.pressed && PAD_BTN[i]) s.buttons |= PAD_BTN[i]; });
  s.lt = Math.round((pad.buttons[6]?.value || 0) * 255); s.rt = Math.round((pad.buttons[7]?.value || 0) * 255);
  [s.lx, s.ly] = stick(pad.axes[0] || 0, pad.axes[1] || 0, DEADZONE.left);
  [s.rx, s.ry] = stick(pad.axes[2] || 0, pad.axes[3] || 0, DEADZONE.right);
  return s;
}
export function keysToState(down, keys = DEFAULT_KEYS, mouse = { dx: 0, dy: 0 }) {
  const s = emptyState(), on = a => !!keys[a] && down.has(keys[a]);
  const map = { a:XB.A, b:XB.B, x:XB.X, y:XB.Y, lb:XB.LB, rb:XB.RB, ls:XB.LS, rs:XB.RS, start:XB.START, back:XB.BACK, up:XB.UP, down:XB.DOWN, left:XB.LEFT, right:XB.RIGHT };
  for (const [a, bit] of Object.entries(map)) if (on(a)) s.buttons |= bit;
  s.lt = on('lt') ? 255 : 0; s.rt = on('rt') ? 255 : 0;
  s.lx = (on('lsRight') ? 32767 : 0) - (on('lsLeft') ? 32767 : 0);
  s.ly = (on('lsUp') ? 32767 : 0) - (on('lsDown') ? 32767 : 0);
  if (s.lx && s.ly) { s.lx = Math.round(s.lx * 0.7071); s.ly = Math.round(s.ly * 0.7071); }
  const kx = (on('rsRight') ? 32767 : 0) - (on('rsLeft') ? 32767 : 0), ky = (on('rsUp') ? 32767 : 0) - (on('rsDown') ? 32767 : 0);
  s.rx = kx || Math.max(-32768, Math.min(32767, Math.round(mouse.dx * 1500)));
  s.ry = ky || Math.max(-32768, Math.min(32767, Math.round(-mouse.dy * 1500)));
  return s;
}
export function mergeStates(a, b) {
  const big = (x, y) => Math.abs(x) >= Math.abs(y) ? x : y;
  return { buttons: a.buttons | b.buttons, lt: Math.max(a.lt, b.lt), rt: Math.max(a.rt, b.rt),
           lx: big(a.lx, b.lx), ly: big(a.ly, b.ly), rx: big(a.rx, b.rx), ry: big(a.ry, b.ry) };
}

export class InputManager {
  constructor(target, keys = DEFAULT_KEYS) {
    this.keys = { ...keys }; this.down = new Set(); this.mouse = { dx: 0, dy: 0 }; this.target = target; this.capture = null;
    addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); this.capture(e.code); return; } this.down.add(e.code); if (this.active && e.code !== 'F11') e.preventDefault(); });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    target.addEventListener('mousedown', e => this.down.add('Mouse' + e.button));
    addEventListener('mouseup', e => this.down.delete('Mouse' + e.button));
    addEventListener('mousemove', e => { if (document.pointerLockElement === target) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; } });
  }
  get padCount() { return [...(navigator.getGamepads?.() || [])].filter(Boolean).length; }
  poll() {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    const m = { dx: this.mouse.dx / 20, dy: this.mouse.dy / 20 }; this.mouse.dx = this.mouse.dy = 0;
    return mergeStates(padToState(pad), keysToState(this.down, this.keys, m));
  }
  rebind(action) { return new Promise(res => { this.capture = code => { this.capture = null; this.keys[action] = code; res(code); }; }); }
}
