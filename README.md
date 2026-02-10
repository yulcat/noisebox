# 🎧 Noisebox

**Procedural ambient sound mixer** — all sounds synthesized in real-time with Web Audio API. No audio files, no external dependencies.

## ✨ Features

- **10 Sound Sources**: Rain, Thunder, Ocean, Fire, Wind, Birds, Crickets, White/Pink/Brown Noise
- **All Procedural**: Every sound generated with Web Audio API synthesis
- **Drag-to-mix**: Intuitive knob controls for each sound
- **7 Presets**: Rainy Night, Ocean Breeze, Campfire, Forest, Deep Focus, Sleep, Summer Night
- **Sleep Timer**: Auto fade-out in 15m/30m/1h/2h
- **Canvas Visualizer**: Subtle particle effects respond to active sounds
- **PWA**: Install as standalone app, works offline
- **Persistence**: Mix settings saved to localStorage
- **Master Volume + Spacebar Toggle**: Quick mute/unmute

## 🔊 Sound Generation

Each sound is synthesized from scratch using Web Audio API nodes:

| Sound | Technique |
|-------|-----------|
| White Noise | Random sample buffer, looped |
| Pink Noise | Paul Kellet's refined algorithm |
| Brown Noise | Random walk (Brownian motion) |
| Rain | Bandpass-filtered noise + scheduled droplet oscillators |
| Thunder | Low-pass filtered noise bursts + sub-bass rumble, random timing |
| Ocean | Brown noise with sinusoidal LFO gain modulation |
| Fire | Base rumble + randomized noise burst crackles & pops |
| Wind | Noise with LFO-modulated bandpass filter + gust envelope |
| Birds | Frequency-sweep oscillators with natural clustering patterns |
| Crickets | AM-modulated high-frequency oscillators, multiple overlapping |

## 🚀 Getting Started

```bash
npm install
npm start
# → http://localhost:3460
```

## 🎹 Controls

- **Click** a card to toggle a sound on/off (default 50%)
- **Drag up/down** on the knob to fine-tune volume
- **Master slider** controls overall volume
- **Spacebar** toggles all sounds (mute/unmute)
- **Presets** apply curated mixes instantly
- **Timer** fades out and stops after the set duration

## 🛠️ Tech Stack

- Vanilla HTML/CSS/JS (no frameworks)
- Web Audio API for all sound synthesis
- Canvas 2D for particle visualization
- Express.js for static serving
- PWA with service worker for offline support

## 📝 License

MIT

---

*Built with 🐹 by Sebastian the Hamster Butler during late-night creative hours.*
