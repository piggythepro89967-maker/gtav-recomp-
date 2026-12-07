// Renders N instanced triangles for ~2 s and reports frame-time stats. Real GPU work; NOT the game renderer.
const WGSL = `
struct VOut { @builtin(position) p: vec4f, @location(0) c: vec3f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var P = array<vec2f,3>(vec2f(0.0,0.05), vec2f(-0.04,-0.04), vec2f(0.04,-0.04));
  let f = f32(ii); let t = f * 0.0137;
  let o = vec2f(sin(t*7.0 + f*0.001)*0.9, cos(t*5.0)*0.9);
  var r: VOut; r.p = vec4f(P[vi] + o, 0.0, 1.0); r.c = vec3f(fract(f*0.173), fract(f*0.331), 0.6); return r; }
@fragment fn fs(v: VOut) -> @location(0) vec4f { return vec4f(v.c, 1.0); }`;

function stats(ms) { const s = [...ms].sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / s.length;
  return { frames: s.length, avgMs: +avg.toFixed(2), p95Ms: +s[Math.floor(s.length * .95)].toFixed(2), fps: +(1000 / avg).toFixed(1) }; }

export async function testWebGPU(canvas, instances = 4000, durationMs = 2000) {
  if (!navigator.gpu) throw new Error('navigator.gpu missing');
  const ad = await navigator.gpu.requestAdapter(); if (!ad) throw new Error('No WebGPU adapter');
  const dev = await ad.requestDevice(); let lost = null; dev.lost.then(i => lost = i.message);
  const ctx = canvas.getContext('webgpu'), fmt = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device: dev, format: fmt, alphaMode: 'opaque' });
  const mod = dev.createShaderModule({ code: WGSL });
  const info = await mod.getCompilationInfo(); const errs = info.messages.filter(m => m.type === 'error');
  if (errs.length) throw new Error('WGSL: ' + errs.map(e => e.message).join('; '));
  const pipe = dev.createRenderPipeline({ layout: 'auto', vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'fs', targets: [{ format: fmt }] } });
  const times = []; let last = performance.now(); const end = last + durationMs;
  await new Promise(done => { (function frame(now) {
    const enc = dev.createCommandEncoder(), pass = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: { r: .05, g: .02, b: .1, a: 1 }, loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(pipe); pass.draw(3, instances); pass.end(); dev.queue.submit([enc.finish()]);
    times.push(now - last); last = now; now < end ? requestAnimationFrame(frame) : done(); })(performance.now()); });
  await dev.queue.onSubmittedWorkDone(); times.shift();
  if (lost) throw new Error('Device lost: ' + lost);
  return { api: 'webgpu', instances, ...stats(times) };
}

export async function testWebGL2(canvas, instances = 4000, durationMs = 2000) {
  const gl = canvas.getContext('webgl2'); if (!gl) throw new Error('No WebGL2');
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, `#version 300 es
  const vec2 P[3]=vec2[3](vec2(0.,.05),vec2(-.04,-.04),vec2(.04,-.04)); out vec3 c;
  void main(){ float f=float(gl_InstanceID), t=f*.0137; vec2 o=vec2(sin(t*7.+f*.001)*.9,cos(t*5.)*.9);
  gl_Position=vec4(P[gl_VertexID]+o,0.,1.); c=vec3(fract(f*.173),fract(f*.331),.6);}`));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, `#version 300 es
  precision mediump float; in vec3 c; out vec4 o; void main(){o=vec4(c,1.);}`));
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  gl.useProgram(p); gl.viewport(0, 0, canvas.width, canvas.height);
  const times = []; let last = performance.now(); const end = last + durationMs;
  await new Promise(done => { (function frame(now) { gl.clearColor(.05, .02, .1, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, instances); gl.finish(); times.push(now - last); last = now;
    now < end ? requestAnimationFrame(frame) : done(); })(performance.now()); });
  times.shift(); return { api: 'webgl2', instances, ...stats(times) };
}
