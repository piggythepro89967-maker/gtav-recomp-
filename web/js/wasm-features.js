// Tiny hand-assembled modules; WebAssembly.validate() tells us if the engine accepts the feature.
const H = [0,97,115,109,1,0,0,0];
export const PROBES = {
  simd:       [...H,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11],
  threads:    [...H,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11],
  bulkMemory: [...H,1,4,1,96,0,0,3,2,1,0,5,3,1,0,1,10,14,1,12,0,65,0,65,0,65,0,252,10,0,0,11],
  exceptions: [...H,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11],
  memory64:   [...H,5,3,1,4,1],
};
export function detectWasm(WA = globalThis.WebAssembly) {
  const out = { available: !!WA };
  for (const [k, bytes] of Object.entries(PROBES)) {
    try { out[k] = !!WA && WA.validate(new Uint8Array(bytes)); } catch { out[k] = false; }
  }
  return out;
}
