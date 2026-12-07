const log = []; const MAX = 300;
export function note(level, msg, extra) { log.push({ t: new Date().toISOString(), level, msg: String(msg), extra }); if (log.length > MAX) log.shift(); document.dispatchEvent(new CustomEvent('diag')); }
export const entries = () => log.slice();
export function install() {
  addEventListener('error', e => note('error', e.message, { src: (e.filename || '').split('/').pop(), line: e.lineno }));
  addEventListener('unhandledrejection', e => note('error', 'Unhandled rejection: ' + (e.reason?.message || e.reason)));
}
// Report deliberately excludes file names/paths and file contents: only slot ids, sizes, hashes the user chose to compute.
export function buildReport(env, assessment, extras = {}) {
  return JSON.stringify({ tool: 'recomp-web-launcher/0.1-prototype', when: new Date().toISOString(), userAgent: navigator.userAgent,
    environment: env, assessment, log, ...extras }, null, 2);
}
export function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
