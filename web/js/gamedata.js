// Local game-data selection. Files never leave the device: no network code exists in this module,
// and the page CSP sets connect-src 'self' (no third-party endpoints). Only FileSystemFileHandles
// (references, not contents) are persisted in IndexedDB so the user can re-grant access next visit.
export const SLOTS = [
  { id: 'disc1', label: 'Disc 1 (Install): ISO image', hint: 'Your own Xbox 360 dump' },
  { id: 'disc2', label: 'Disc 2 (Play): ISO image', hint: 'Your own Xbox 360 dump' },
  { id: 'tu', label: 'Title Update 27', hint: 'tu00000009_00000000' },
];
const db = () => new Promise((res, rej) => { const r = indexedDB.open('recomp-handles', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('h', mode), q = fn(t.objectStore('h')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };

export const hasPicker = () => 'showOpenFilePicker' in self;
export async function pick(slot) {
  if (hasPicker()) {
    const [handle] = await showOpenFilePicker({ multiple: false, id: 'recomp-' + slot });
    try { await tx('readwrite', s => s.put(handle, slot)); } catch {}
    return { handle, file: await handle.getFile() };
  }
  return new Promise((res, rej) => { const i = document.createElement('input'); i.type = 'file';
    i.onchange = () => i.files[0] ? res({ handle: null, file: i.files[0] }) : rej(new Error('No file chosen')); i.click(); });
}
export async function restore(slot) {            // returns {file} or {needsPermission:true, handle}
  try {
    const h = await tx('readonly', s => s.get(slot)); if (!h) return null;
    if ((await h.queryPermission({ mode: 'read' })) === 'granted') return { handle: h, file: await h.getFile() };
    return { handle: h, needsPermission: true };
  } catch { return null; }
}
export async function regrant(handle) { if ((await handle.requestPermission({ mode: 'read' })) === 'granted') return { handle, file: await handle.getFile() }; throw new Error('Permission denied'); }
export async function forget(slot) { try { await tx('readwrite', s => s.delete(slot)); } catch {} }

export function hashFile(file, onProgress) {
  return new Promise((res, rej) => {
    const w = new Worker('js/hash-worker.js', { type: 'module' });
    w.onmessage = ({ data }) => { if (data.progress != null) onProgress?.(data.progress); else { w.terminate(); data.error ? rej(new Error(data.error)) : res(data); } };
    w.onerror = e => { w.terminate(); rej(new Error(e.message || 'hash worker failed')); };
    w.postMessage({ file, id: 1 });
  });
}
export const sameHash = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
