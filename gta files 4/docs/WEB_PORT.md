# GTA V RECOMP: Web port status (v0.1)

## Read this first
- **I could not inspect your fork.** GitHub refused automated access to `piggythepro89967-maker/gtav-recomp`, and my shell has no network. So there is **no diff against upstream** here. Zip the repo (or run `git diff upstream/main...HEAD > fork.diff`) and upload it.
- Everything in `web/` is **new and self-contained**; it touches no existing file in your repo. Copy `web/`, `render.yaml`, `tools/guard_no_proprietary.py`, `tests/` in.
- **Nothing here has run in a browser.** Pure logic is unit-tested in Node 22 (11 groups pass). WebGPU/WebGL/audio/file-picker code is written but unexecuted.
- **The game does not run in a browser. No runtime exists.** The Play button runs real preflight stages, then reports that `runtime/gtav-runtime.js` is missing.

## What upstream (andrewnakas/gtav-recomp) actually is
From its README (the only thing I could read): **Xbox 360** GTA V **TU27**, statically recompiled PowerPC->C++ by ReXGlue v0.10.0, compiled locally with bundled clang (811 files, 15-30 min) into a native library; Vulkan renderer (plume; MoltenVK on Apple); XenosRecomp shader translation to SPIR-V; SDL3, ffmpeg patches; installer verifies SHA-256s.
**Data it needs: Xbox 360 Disc 1 + Disc 2 + Title Update 27. Not PC game files.** If you own only the PC version, this project can't use it: tell me which you have.
Requirements upstream states: AVX2 x86-64 or Apple silicon, 8 GB RAM, ~17 GB on disk. Reported speeds: M1 ~45-60 fps; Galaxy S23 FE ~28 fps cool, 14-17 throttled. No Chromebook numbers exist.

## Blockers for "open a website, pick files, play"
1. **Code generation location.** The game library is produced by compiling generated C++ with clang. A browser can't do that realistically. Workable shape: build a `.wasm` pack **on a PC** with Emscripten (as upstream does for phones), copy it to the Chromebook, load it via the file picker (`WebAssembly.compile` of user-chosen bytes; CSP already allows `'wasm-unsafe-eval'`). It must never be hosted on Render. Not attempted: no Emscripten here and no source to build.
2. **Guest memory.** wasm32 caps at 4 GiB. Whether the recompiled code's address model fits is unknown; memory64 is a fallback but slower. Needs source inspection.
3. **Renderer.** plume targets Vulkan/D3D12/Metal; **no WebGPU backend exists**. Needs a new backend plus SPIR-V->WGSL translation of locally generated shaders (done on the user's machine). Xbox 360 features (memexport, tessellation, vertex fetch) may need compute/storage-buffer paths that WebGPU limits on some GPUs. WebGL 2 is not a realistic fallback for this renderer.
4. **Threads.** Needs wasm threads + SharedArrayBuffer => cross-origin isolation (COOP/COEP; configured in `render.yaml`, unverified until deployed).
5. **16 GB of game data.** Browser storage quota may be smaller than that on a Chromebook (the checker reports the real quota). Preferred design: don't copy; read the user-picked files from a Worker using synchronous `FileReaderSync`. Design only, untested. ISO (XGD) parsing would have to run inside the runtime.
6. **Audio.** Xbox 360 audio is XMA; upstream patches ffmpeg to decode it; that decoder would need compiling to wasm.
7. **Performance.** Likely the decisive blocker. Typical Intel/AMD/ARM Chromebooks are well below an M1 or Snapdragon 8 Gen 1, and wasm + WebGPU add overhead. I have no measurements, so I make no claim a given device can play.
Alternative (different project): a PowerPC->wasm JIT in the browser, generated and kept in memory only. It avoids prebuilt packs but is a multi-year emulator effort.

## Stage status
| # | Stage | State |
|---|---|---|
| 1 | Browser compat test | Implemented (`compat.js`); logic Node-tested; not run in Chrome |
| 2 | WebAssembly compile test | Only feature probes (SIMD/threads/bulk/EH/memory64) validated in Node; **no real compile** |
| 3 | Renderer test | WebGPU + WebGL2 synthetic test written; **not executed** |
| 4 | Input and audio | Keyboard/mouse/Gamepad->XInput mapping unit-tested; audio worklet written, untested |
| 5 | Local game data | Picker, remembered handles, streaming SHA-256 (matches Node crypto in tests); browser path untested |
| 6 | Gameplay | **Not started; blocked (above)** |
| 7 | Chromebook optimisation | Detection, low/med/high contract, resolution scale, heap-budget heuristic. **Asset streaming and shader cache not implemented** |
| 8 | Render deployment | `render.yaml` + build-time guard written; **not deployed** |

## Privacy design (verifiable)
- No network code in the launcher; CSP `connect-src 'self'`, only same-origin scripts.
- Only file *handles* are stored (IndexedDB), never contents. Diagnostics export excludes file names and contents.
- `tools/guard_no_proprietary.py` fails the Render build on game-like extensions or any file >8 MB (negative-tested locally).
- Add to `.gitignore`: `*.iso`, `*.wasm` (generated), `shader_cache/`, `runtime/`.

## Runtime contract (what a future runtime must export)
`runtime/gtav-runtime.js` -> `start({ canvas, audio, files:{disc1,disc2,tu}, input, settings, log })`; `input.poll()` returns `{buttons, lt, rt, lx, ly, rx, ry}` in XINPUT layout.

## Deploy (when ready)
Push to GitHub; in Render create a Static Site from `render.yaml`; open devtools -> `crossOriginIsolated` should be `true`. Run the Compatibility tab on the Chromebook and send me the exported JSON.
