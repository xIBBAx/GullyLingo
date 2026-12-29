# Kling 4.5 Cinematic Video Plate Drop-In Workflow

Gully Lingo's unified stage renderer (`src/stage/CinematicStage.tsx`) automatically upgrades from **Mode B (GPU-accelerated layered 2.5D PixiJS / Canvas 2D)** to **Mode A (Seamless Looping Video Plates)** as soon as video plates are registered—with zero edits to application code.

## 1. File Naming & Directory Layout

Place exported clips inside `public/scenes/<sceneId>/`:

```text
public/scenes/
├── chai/
│   ├── idle-desktop.webm          # Seamless 16:9 ambient loop (recommended: 1344×756, 24–30 fps, muted)
│   ├── idle-desktop.mp4           # H.264 baseline/main fallback with +faststart
│   ├── idle-mobile.webm           # Optional art-directed mobile framing (780×624)
│   ├── idle-mobile.mp4
│   ├── listening-desktop.webm     # Optional attentive listening reaction
│   ├── speaking-desktop.webm      # Optional vendor speaking loop
│   ├── success-desktop.webm       # Optional celebratory pour / nod reaction
│   └── wrong-desktop.webm         # Optional paused kettle / quizzical tilt
├── auto/
│   ├── idle-desktop.webm
│   ├── idle-desktop.mp4
│   └── ...
└── pharmacy/
    ├── idle-desktop.webm
    ├── idle-desktop.mp4
    └── ...
```

Only `idle-desktop.{webm,mp4}` is needed to activate Mode A for a scene. Any omitted state (`listening`, `speaking`, `success`, `wrong`) falls back gracefully to the active `idle` loop with subtle GSAP framing/reaction cues, and any missing or failed clip recovers automatically to Mode B (4-layer 2.5D parallax).

## 2. Recommended Kling 4.5 Export & Transcode Settings

Generate directly from each scene's clean desktop poster (`public/scenes/<sceneId>/poster-desktop.webp`) as the **first and last keyframe** so the loop seam is invisible:

- **No audio track** (`-an`), muted inline playback (`muted`, `playsInline`, `loop`).
- **Desktop target:** `1344×756` (16:9), 4–6 seconds, <= 2.2 MB WebM (VP9 CRF 33) / <= 2.8 MB MP4 (H.264 Main CRF 24 + `faststart`).
- **Mobile target:** `780×624` (5:4), 4–6 seconds, <= 1.2 MB WebM / <= 1.5 MB MP4.

### One-command raw Kling MP4 → WebM + MP4 + Manifest Sync

Drop raw Kling `.mp4` exports into `public/scenes/<sceneId>/raw/idle-desktop.mp4` (and/or `idle-mobile.mp4`), then run:

```bash
npm run sync-video-plates -- --encode
```

Or if you already exported `.webm` and `.mp4` directly into `public/scenes/<sceneId>/`:

```bash
npm run sync-video-plates
```

This scans `public/scenes/*`, reads dimensions/duration via `ffprobe`, and updates `src/media/video-plates.json`. Rebuild with `npm run build` / `npm run site`—no TypeScript or React edits are required.

## 3. Built-In Playback, Bandwidth & Accessibility Guarantees

- **Instant poster-first paint:** The responsive AVIF/WebP poster stays visible underneath until `<video>` fires `loadeddata` / first decoded frame, eliminating black flashes.
- **Lazy per-scene loading:** Inactive scenes never instantiate `<video>` elements or fetch media bytes.
- **Save-Data & reduced-motion aware:** When `prefers-reduced-motion: reduce` or `navigator.connection.saveData === true` is active, video playback stays paused cleanly on the poster frame.
- **Tab visibility & lifecycle hygiene:** Videos pause automatically on `document.hidden` and detach cleanly on scene switches (`src = ''`, `load()`).
- **Automatic failure recovery:** Network 404, decode errors, or blocked autoplay immediately hand control back to Mode B (GPU-accelerated 4-layer 2.5D stage) without flickering or blank frames.
- **GitHub Pages safe:** Every path uses relative `./scenes/...` URLs compatible with subpath hosting (`https://xibbax.github.io/GullyLingo/`) and is excluded from Service Worker upfront precaching so offline city packs remain compact.
