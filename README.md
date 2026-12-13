<p align="center">
  <img src="docs/logo.png" alt="MCGym Logo" width="140" />
</p>

# MCViser — Live 3D WebGL Visualizer for Modern Minecraft PvP RL

A zero-dependency browser-based 3D WebGL visualizer for [MCSim](https://github.com/NotFabii/MCSim) and [MCGym-PPO](https://github.com/NotFabii/MCGym-PPO). Watch live training checkpoints, self-play matchups, or head-to-head evaluations in real time with built-in copyright-free voxel assets, natural acoustic foley SFX, drag-and-drop `.zip` Resource Pack hot-swapping, and one-click **read-only** streaming from your local Minecraft installation.

![MCViser Live 3D Visualizer](docs/screenshot.png)
*Live match in MCViser using the optional read-only **Load Local Minecraft Assets** mode (ships with original copyright-free CC0/MIT textures by default).*

---

## Features

- **Live 3D Voxel Arena (Three.js + SSE)**
  - Real-time 20 TPS simulation stream from `MCSim` smoothly interpolated to 60+ FPS across **Sword**, **Axe & Shield**, and **DiaPot** kits.
  - Articulated 64×64 voxel fighter rigs with full 4-piece armor shells, dynamic mainhand items (Sword, Axe, Crossbow, Bow, Splash Potions, Golden Carrots), animated 3D Offhand Shields with Axe-disable feedback, flying 3D arrows & splash potions, red hurt flashes, and hit/crit particles.
  - Auto-discovers live checkpoints from `MCGym-PPO/runs/` (Self-Play, Latest Checkpoint vs. Scripted W-Tapper, or specific checkpoint head-to-head).
- **100% Original Copyright-Free Built-in Assets (MIT / CC0)**
  - Procedurally generated pixel-art textures (`generate_assets.py`) for blocks, skins, armor, sword, HUD hearts, and crit particles.
  - Natural acoustic Web Audio foley SFX (`web/sound.js`) using pink/brown noise, soft attack envelopes, warm low-end thumps, subtle room early reflections, and a gentle master limiter — zero harsh synth waves and zero copyrighted audio files.
- **Drag-and-Drop `.zip` Resource Pack Hot-Swapping**
  - Drop any standard-layout `.zip` resource pack directly into the browser (unpacked strictly client-side with native `DecompressionStream('deflate-raw')`).
  - Automatically composites standard `64×32` armor + leggings onto the `64×64` fighter rig so all 4 armor pieces align pixel-perfectly.
  - Individual `P1 Skin .png` / `P2 Skin .png` upload buttons and one-click template download (`/assets/default_pack.zip`).
- **One-Click Local Minecraft Asset Streaming (Strictly Read-Only, Zero Copies)**
  - Click **Load Local Minecraft Assets** to scan standard local launcher directories (`.minecraft`, PrismLauncher, Modrinth, MultiMC, ATLauncher, CurseForge).
  - Streams textures directly from your existing client `.jar` and `.ogg` combat sounds directly from `assets/objects/` in memory — **zero files are ever copied to disk**.
- **Interactive Settings Overlay (English, Persisted Audio)**
  - **Audio:** Mute toggle (`M`) and master volume slider — automatically saved in `localStorage`.
  - **Matchup & Playback:** Player 1 / Player 2 selector, `0.25×`–`4×` speed, Pause (`Space`), `+1 Tick`, Reset (`R`), deterministic policy toggle.
  - **Camera & Arena:** Spectator Auto-Track, Free Orbit, First-Person P1/P2, Top-Down Tactical, 4 arena block themes, Day/Sunset/Night lighting.
  - **PvP Overlays:** Armor toggle, exact `F3+B` hitboxes (`0.6 × 1.8 × 0.6`), `3.0`-block survival reach rays, velocity/knockback vectors, and crit/hit particles.

---

## Quick Start

1. Generate the built-in copyright-free textures and template `.zip` pack (auto-runs on first server launch if missing):
   ```bash
   python generate_assets.py
   ```
2. Launch the local visualizer server (automatically locates sibling `MCSim` and `MCGym-PPO` directories):
   ```bash
   python server.py --port 8765
   ```
3. Open `http://127.0.0.1:8765` in your browser.

---

## MCGym Ecosystem

- **[MCSim](https://github.com/NotFabii/MCSim)** — Bytecode-accurate CUDA Minecraft 26.4 PvP simulator (>115M env-steps/s).
- **[MCGym-PPO](https://github.com/NotFabii/MCGym-PPO)** — Pure-GPU CUDA-Graphed PPO learner (>500k agent-steps/s).
- **[MCViser](https://github.com/NotFabii/MCViser)** — Live 3D WebGL visualizer (this repo).

## License

Code is licensed under the [MIT License](LICENSE). Built-in procedurally generated textures in `assets/` are released under CC0 / MIT.
