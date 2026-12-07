# Integrating andrewnakas/gtav-recomp: licence, permission, reuse, engineering plan

## What I could and could not inspect
- Read: the upstream README (GitHub page) and release notes (v0.3.0), plus search snippets about the author's other projects.
- **Not read:** source files, `docs/*`, `NEXT_SESSION_PLAN.md`, `LICENSE` text. GitHub blocks automated page access and my fetch tool refused those sub-URLs. **"Inspect the entire repository" was not done.** To do it, upload a zip of a clone (or `git clone` it yourself and send me `docs/`, `gtav/src/native/`, `loader/`, `NEXT_SESSION_PLAN.md`).
- **I found no GTA V browser/WebAssembly port in this repo.** The README lists Windows, Linux, macOS, iPhone and Android only. The author's *other* repos (Halo and Pilotwings 64 clean-room builds) do ship WebAssembly browser builds, but those are different, much smaller games using a different (asset-regeneration) approach. If the author told you a GTA V web build exists, ask for its link/branch; I cannot confirm it.

## Licence and permission (verify before redistributing)
- README states **GPL-3.0-or-later**, with bundled third-party components under their own licences (carried in `LICENSES/`).
- GPL consequences if you copy upstream code into your site: your combined work must also be GPL-3.0-or-later; publishing it on Render counts as distribution, so you must provide the complete corresponding source (your public GitHub repo does this); keep copyright/licence notices; do not add extra restrictions.
- "Permission" from the developer is **not** needed for GPL use, but it matters for anything outside GPL (e.g. relicensing, using their name/branding, their binaries). **Get it in writing** (email/issue comment) saying exactly what it covers, and save it in the repo.
- Upstream's own rules: no Rockstar/Microsoft code, data or shaders in the repo or releases; **do not share anything built from your discs** (game folder, IPA, Android pack, shader cache). Your Render site must never host a generated `.wasm`, shaders or game files. The build guard enforces this.
- Not covered by any permission: Rockstar assets, Xbox 360 dumps, title update files, third-party components with other licences. Check each one in upstream's `LICENSES/`.

## Reuse matrix (from README only: confirm against source)
| Upstream component | Reusable for browser? | Notes |
|---|---|---|
| Installer/verifier (`loader/install.cpp`, SHA-256 manifest) | Concept + possibly code | Shared by all platforms incl. phones; port core to wasm, or reuse manifest/format knowledge in JS |
| ReXGlue codegen (PPC->C++) | **Yes, runs on user's PC** | Output is the game; must stay local |
| `gtav/fs` freestanding headers | Likely (no OS headers) | Good sign for emscripten builds; unverified |
| Xbox 360 runtime (kernel/fs/audio) | Partly | Needs port to emscripten + sync file reads via FileReaderSync |
| Renderer (plume, Vulkan/MoltenVK) | **No** as-is | No WebGPU backend; needs a new plume backend |
| XenosRecomp shaders -> SPIR-V | Partly | Add SPIR-V->WGSL (naga) offline on the user's PC |
| SDL3 patches / input | Replace | Browser uses Gamepad/Keyboard (already built in `web/js/input.js`) |
| ffmpeg XMA patch | Needs wasm build | |
| Phone "pack" workflow (build on PC, copy to device, shader_cache round-trip) | **Yes, as the model** | Same shape works for a Chromebook: build a wasm pack on a PC, load via file picker |

## Engineering required for real gameplay (none of this exists yet)
1. Emscripten build of the runtime + generated game code (wasm32 vs 4 GiB guest memory question; memory64 fallback).
2. WebGPU backend for the renderer + WGSL translation; memexport/tessellation emulation via compute.
3. Threads (SharedArrayBuffer; COOP/COEP already in `render.yaml`).
4. Synchronous reads of ~16 GB game files from a Worker without copying (FileReaderSync) and ISO (XGD) parsing in the runtime.
5. XMA audio decode in wasm; AudioWorklet sink already built.
6. Performance work. Upstream's best phone result is ~28 fps (cool); typical Chromebooks are weaker. **I cannot promise playable speed.**

## Realistic first milestone
Get *one* thing running in a browser tab on a PC first (e.g. the installer/hash verification compiled to wasm, then the CPU-only boot of the recompiled game with logging), then renderer. Only then target Chromebooks.
