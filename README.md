# Elemental Hand Control 🔮

A real-time dual-element magic orb experience powered by **MediaPipe hand tracking** — running entirely in your browser with no backend required.

## ✨ Features

- **❄️ Left Hand → Ice Orb** — cold blue frost particles, slow elegant drift
- **🔥 Right Hand → Fire Orb** — warm orange embers, rising heat particles
- **Gesture-reactive** — orb responds to:
  - **Open hand** → orb blooms wide, particles drift outward gracefully
  - **Closed fist** → orb compresses into a dense intense core with pulsing rings
  - **Hand depth** → move closer = orb grows, move away = orb shrinks
- **Physics-based** particle simulation with velocity trails
- **Dark cinematic** aesthetic with additive blending

## 🚀 Run Locally

```bash
# Clone
git clone https://github.com/spandankumbhar/Elemental-hand-control.git
cd Elemental-hand-control

# Serve (Python)
python3 -m http.server 8000

# Open
open http://localhost:8000
```

> Requires a webcam and a browser with WebAssembly support (Chrome / Edge / Firefox).

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Hand Tracking | MediaPipe Hand Landmarker (GPU delegate) |
| Rendering | HTML5 Canvas 2D (additive blending) |
| Language | Vanilla JS ES Modules |
| Styling | CSS3 + Google Fonts (Cinzel) |
| Server | None — static files only |

## 📁 Structure

```
├── index.html          # App shell & UI overlays
├── css/
│   └── style.css       # Cinematic dark theme
└── js/
    ├── main.js         # Render loop, hand detection, orb control
    ├── handTracker.js  # MediaPipe wrapper (2-hand, mirrored)
    ├── particles.js    # ElementalOrb — gesture states & particle physics
    └── utils.js        # Math helpers, gesture detection, color palettes
```

## 🎮 Controls

| Gesture | Effect |
|---|---|
| ✋ Open hand (5 fingers spread) | Orb blooms — particles drift wide + bloom wave |
| ✊ Closed fist | Orb compresses — dense intense glow + pulsing rings |
| ↕ Hand depth | Near camera = large bright orb / Far = small dim orb |
| 🤚 Move hand | Particles trail behind with velocity-based lag |
