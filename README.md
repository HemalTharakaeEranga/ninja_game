# Shadow Blade: 3D Ninja Action & Stealth

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)

A modular **Python (WebAssembly / Pyodide) + Three.js 3D** stealth-action browser game built for static deployment on **GitHub Pages (`github.io`)**.

- **Live GitHub Pages URL (once enabled):** `https://hemaltharakaeranga.github.io/ninja_game/`
- **Repository:** `https://github.com/HemalTharakaeEranga/ninja_game.git`
- **License:** [Apache License, Version 2.0](./LICENSE)

---

## Architecture & Separate File Structure

The core simulation, stealth AI, combat rules, and cryptographic save-state verification are written in **Python 3** (`src/python/`) and executed directly in the browser via **Pyodide (CPython compiled to WebAssembly)** while **Three.js** renders the 3D scene, lighting, billboards, and combat VFX:

```text
ninja_game/
├── .github/workflows/
│   └── deploy-pages.yml      # CI test runner + least-exposure GitHub Pages deployment
├── .nojekyll                 # Ensures GitHub Pages serves __init__.py & all Python files
├── index.html                # CSP + SRI hardened HTML5 entry point (zero inline JS/CSS)
├── LICENSE                   # Apache License 2.0
├── NOTICE                    # Attribution notice
├── css/
│   └── styles.css            # Responsive HUD, splash screen & Choose Mission modal styles
├── js/
│   ├── main.js               # Input controller, HUD, victory modal & 60 FPS loop
│   ├── py_bridge.js          # Pyodide WASM loader + JSON FFI bridge + offline fallback
│   ├── character_rig.js      # Pure 3D articulated skeletal rigs & procedural animator
│   ├── renderer3d.js         # Three.js 3D stages, weather, fire waves & combat VFX
│   ├── audio.js              # Procedural Web Audio API combat & stealth synthesizer
│   └── security.js           # Magic-byte upload validation, safe DOM & storage guards
├── src/python/
│   ├── __init__.py           # WebAssembly JSON FFI entry points
│   ├── engine.py             # Authoritative 60 FPS ShinobiEngine simulation
│   ├── entities.py           # Player, Rival Clan Ninja, Boss & Shuriken dataclasses
│   ├── missions.py           # Immutable (@dataclass(frozen=True)) 3-mission specs
│   └── security.py           # Frame input clamping & HMAC-SHA256 save integrity
├── assets/
│   ├── sprites/              # Alpha-keyed transparent PNG character & weapon sprites
│   ├── ui/                   # Mission select card artwork
│   ├── backgrounds/          # 3D stage backdrops & splash art
│   └── source/               # Master concept & character sheets
├── tools/
│   ├── dev_server.py         # Hardened local HTTP server with strict security headers
│   └── extract_assets.py     # Python (Pillow + NumPy) sprite extraction pipeline
└── tests/
    ├── test_engine.py        # Gameplay physics, stealth, parry, ambush & progression tests
    └── test_security.py      # Input fuzzing, HMAC tamper detection & CSP/XSS static audit
```

---

## Security Patterns Implemented

1. **Strict Content Security Policy (CSP) without `'unsafe-inline'`:**
   - All styles and scripts reside in separate files (`css/styles.css`, `js/*.js`), eliminating inline script/style injection vectors. Only `'wasm-unsafe-eval'` is granted for WebAssembly execution.
2. **Subresource Integrity (SRI):**
   - External CDN scripts (`three.min.js` r128 and `pyodide.js` v0.26.4) are pinned to exact versions and verified with cryptographic `sha384-...` hashes (`crossorigin="anonymous"`).
3. **XSS-Safe DOM Construction:**
   - Zero `innerHTML`, `outerHTML`, `eval()`, or `document.write()` calls anywhere in the codebase; all dynamic UI elements use `document.createElement` and `textContent`.
4. **Magic-Byte & Dimension-Checked File Uploads (`js/security.js`):**
   - Optional custom sprite sheet uploads validate MIME allowlists (`image/png`, `image/jpeg`, `image/webp`), inspect raw binary magic headers (`89 50 4E 47`, `FF D8 FF`, `RIFF..WEBP`) to block disguised SVG/HTML XSS payloads, enforce an 8 MB cap and 4096×4096 pixel ceiling, and immediately revoke blob URLs.
5. **Authoritative Input Clamping & Tamper-Evident Progression (`src/python/security.py`):**
   - Frame deltas (`dt`) are validated against `NaN`/`Inf` and clamped to `[0.0, 0.05]` seconds to prevent time-warp/teleportation bugs.
   - Mission progression saved in `localStorage` is schema-validated against an exact key allowlist and verified via constant-time `hmac.compare_digest` (`SHA-256`).
6. **Least-Exposure Deployment Bundle & Hardened Dev Server:**
   - `.github/workflows/deploy-pages.yml` runs the automated Python test suite first and deploys only runtime web assets (`_site/`), excluding `tests/`, `tools/`, and `assets/source/`.
   - `tools/dev_server.py` enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, dotfile blocking, and canonical path-traversal containment.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| `A` / `D` or `←` / `→` | Run Left / Right |
| `W` / `Space` / `↑` | Jump & 360° Aerial Somersault Flip |
| `S` / `↓` | Drop Down from elevated rooftops / ceiling rafters |
| `Q` | **Shadow Dodge Roll** (i-frames to evade attacks & Boss Fire Waves) |
| `E` | Grapple zip onto overhead ceiling rafters / pagoda eaves |
| `C` / `Shift` | Toggle **Shadow Stealth** (low rooftop crouch & infinite shadow cover) |
| `J` / `Left Click` | **3-Hit Katana Combo** (**3× Critical Ambush Strike** from Stealth!) |
| `K` / `Right Click` | Throw 3D **Iron Star** (Shuriken, auto-recharges up to 5) |
| `L` | **Blade Parry** (blocks damage, deflects fire waves & staggers attackers) |
| `B` | Watch / Close **Mission Briefing** cinematic preview |
| `M` / `Esc` | Open / Close **Choose Mission** screen |
| `V` | Mute / Unmute synthesized sound effects |

---

## Local Testing & Development

### 1. Run the Automated Python Unit & Security Test Suite
```bash
python -m unittest discover -s tests -v
```

### 2. Run the Hardened Local Web Server
```bash
python tools/dev_server.py --host 127.0.0.1 --port 8080
```
Then open **`http://127.0.0.1:8080/`** in your browser.

### 3. Re-generate Sprites & Cards from Source Artwork (Requires Pillow + NumPy)
```bash
python tools/extract_assets.py
```

---

## How to Activate GitHub Pages (`github.io`)

1. Every push to `main` automatically runs [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml), executes the Python test suite, and publishes a clean static web bundle to the **`gh-pages`** branch (compatible with SHA-256 Git repositories).
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**, select branch **`gh-pages`** and folder **`/ (root)`**, and click **Save**.
4. Your game will be live at:
   **`https://hemaltharakaeranga.github.io/ninja_game/`**

---

## License

Copyright 2026 HemalTharakaeEranga. Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE) for details.
