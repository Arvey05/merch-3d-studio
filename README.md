# Merch 3D Studio

Interactive browser-based 3D mockup studio for **Reversible Lanyards** (`1/2"`, `5/8"`, `3/4"`, `1"` × `32"`) and **T-Shirts** powered by Three.js and Blender `.glb` models.

Zero build step. Runs locally in any modern browser.

## Features

- **Reversible Lanyard Mockup** (`32"` length × `1/2"`, `5/8"`, `3/4"`, or `1"` width):
  - Separate **Front Side** and **Back Side** uploads with independent **Outward / Inward** orientation and 1-click **Swap Front ⇄ Back**.
  - Editable **Bottom Dropper** (below buckle) supporting both **Continuous Wrap** (single strip folded Front → D-ring → Back) and **Separate Front & Back** uploads.
  - Toggleable side-release buckle (custom finishes) and forged metal swivel clasp.
- **T-Shirt Mockup** (`2048 × 2048` 2K print quality):
  - Custom cotton jersey fabric color, optional contrasting sleeves/collar ribbing.
  - Separate **Front Print** and **Back Print** uploads with live **Size**, **X**, and **Y** placement sliders and 1-click **Swap Front ⇄ Back**.
- **Studio & Exports**:
  - 5 PBR lighting presets (**Softbox Studio**, **Dramatic Rim**, **Golden Daylight**, **Neon Cyber**, **Flat / Even**) + exposure & fabric sheen controls.
  - Customizable **Dither Tech** WebGL background (**Bayer 8×8**, **Halftone**, **CRT Scanline**, **Solid**) in any color.
  - **Swap GLB** button to drop in your own custom `.glb` models.
  - **Snapshot PNG** and **Transparent PNG** export for Photoshop / PubMats.

## Quick Start

### Option 1: Windows (One-Click)
Double-click **`Launch Lanyard Studio.bat`** — it starts a local server and opens `http://localhost:8765/index.html`.

### Option 2: Any OS (Terminal)
```bash
git clone https://github.com/Arvey05/merch-3d-studio.git
cd merch-3d-studio
python -m http.server 8765
```
Then open `http://localhost:8765/index.html` in your browser.

> **Tip:** You can also enable **GitHub Pages** on this repo (`Settings → Pages → main / root`) to use it online from any device.

## Controls

| Action | Control |
| --- | --- |
| Orbit 3D view | Left-drag (or `Orbit` tool) |
| Pan freely | Right-drag, Middle-drag, `Shift + Drag`, `Pan` tool, or `WASD` / Arrow keys |
| Zoom | Scroll wheel or `Q` / `E` |
| Focus any part | Double-click directly on the 3D mesh (double-click background to reset) |
| Toggle Auto-Spin | `Space` |
| Reset Camera | `R` |
| Camera Presets | `1` Front · `2` Back · `3` 3/4 Hero · `4` Detail |
