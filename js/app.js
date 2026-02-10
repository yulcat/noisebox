// ============================================
// Noisebox — App Logic, UI, Presets, Timer
// ============================================
import { AudioEngine } from './audio.js';

// --- Sound Definitions ---
const SOUNDS = [
  { id: 'rain',     icon: '🌧️', name: 'Rain',     color: '#60a5fa' },
  { id: 'thunder',  icon: '⚡',  name: 'Thunder',  color: '#a78bfa' },
  { id: 'ocean',    icon: '🌊',  name: 'Ocean',    color: '#22d3ee' },
  { id: 'fire',     icon: '🔥',  name: 'Fire',     color: '#fb923c' },
  { id: 'wind',     icon: '🌬️', name: 'Wind',     color: '#93c5fd' },
  { id: 'birds',    icon: '🐦',  name: 'Birds',    color: '#4ade80' },
  { id: 'crickets', icon: '🦗',  name: 'Crickets', color: '#a3e635' },
  { id: 'white',    icon: '📻',  name: 'White',    color: '#cbd5e1' },
  { id: 'pink',     icon: '💗',  name: 'Pink',     color: '#f472b6' },
  { id: 'brown',    icon: '🟤',  name: 'Brown',    color: '#d97706' },
];

// --- Presets ---
const PRESETS = {
  'Rainy Night': { rain: 0.6, thunder: 0.3, wind: 0.15 },
  'Ocean Breeze': { ocean: 0.7, wind: 0.2, birds: 0.15 },
  'Campfire': { fire: 0.7, crickets: 0.3, wind: 0.1 },
  'Forest': { birds: 0.4, wind: 0.2, crickets: 0.15 },
  'Deep Focus': { brown: 0.5, rain: 0.2 },
  'Sleep': { pink: 0.4, ocean: 0.2 },
  'Summer Night': { crickets: 0.5, wind: 0.1, brown: 0.15 },
};

// --- Knob SVG constants ---
const KNOB_RADIUS = 22;
const KNOB_CIRCUMFERENCE = 2 * Math.PI * KNOB_RADIUS;
const KNOB_ARC = KNOB_CIRCUMFERENCE * 0.75; // 270 degrees

// --- State ---
let engine = null;
let volumes = {};
let masterVolume = 80;
let activePreset = null;
let timerMinutes = 0;
let timerEnd = null;
let timerInterval = null;
let isDragging = null;
let dragStartY = 0;
let dragStartValue = 0;

// --- Visualizer ---
let canvas, canvasCtx;
let particles = [];
const MAX_PARTICLES = 150;

// --- Init ---
async function init() {
  engine = new AudioEngine();

  // Load saved state
  loadState();

  // Build UI
  buildSoundGrid();
  buildPresets();
  setupMasterVolume();
  setupTimer();
  setupVisualizer();

  // First interaction initializes audio
  document.body.addEventListener('click', initAudio, { once: true });
  document.body.addEventListener('touchstart', initAudio, { once: true });
}

async function initAudio() {
  if (engine.initialized) return;
  await engine.init();

  // Apply saved volumes
  engine.setMasterVolume(masterVolume / 100);
  for (const [id, vol] of Object.entries(volumes)) {
    engine.setVolume(id, vol);
  }
}

// --- Build Sound Grid ---
function buildSoundGrid() {
  const grid = document.getElementById('soundGrid');
  grid.innerHTML = '';

  for (const sound of SOUNDS) {
    const vol = volumes[sound.id] || 0;
    const isActive = vol > 0;
    const pct = Math.round(vol * 100);
    const dashOffset = KNOB_ARC - (KNOB_ARC * vol);

    const card = document.createElement('div');
    card.className = `sound-card${isActive ? ' active' : ''}`;
    card.dataset.soundId = sound.id;
    card.style.setProperty('--card-color', sound.color);

    card.innerHTML = `
      <div class="sound-icon">${sound.icon}</div>
      <div class="knob-container" data-sound="${sound.id}">
        <svg class="knob-svg" viewBox="0 0 48 48">
          <circle class="knob-track" cx="24" cy="24" r="${KNOB_RADIUS}"
            stroke-dasharray="${KNOB_ARC} ${KNOB_CIRCUMFERENCE}"
          />
          <circle class="knob-fill" cx="24" cy="24" r="${KNOB_RADIUS}"
            stroke-dasharray="${KNOB_ARC} ${KNOB_CIRCUMFERENCE}"
            stroke-dashoffset="${dashOffset}"
            style="stroke: ${sound.color}"
          />
        </svg>
        <span class="knob-value">${pct}</span>
      </div>
      <div class="sound-name">${sound.name}</div>
    `;

    // --- Knob interaction ---
    const knob = card.querySelector('.knob-container');

    const startDrag = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isDragging = sound.id;
      card._didDrag = false;
      const touch = e.touches ? e.touches[0] : e;
      dragStartY = touch.clientY;
      dragStartValue = volumes[sound.id] || 0;
    };

    knob.addEventListener('mousedown', startDrag);
    knob.addEventListener('touchstart', startDrag, { passive: false });

    // Tap to toggle (only if not a drag gesture)
    card.addEventListener('click', (e) => {
      if (card._didDrag) return;
      const current = volumes[sound.id] || 0;
      if (current > 0) {
        setVolume(sound.id, 0);
      } else {
        setVolume(sound.id, 0.5);
      }
    });

    grid.appendChild(card);
  }

  // Global drag handlers
  const onMove = (e) => {
    if (!isDragging) return;
    e.preventDefault();
    const touch = e.touches ? e.touches[0] : e;
    const dy = dragStartY - touch.clientY;
    if (Math.abs(dy) > 3) {
      // Mark as a real drag to prevent click toggle
      const card = document.querySelector(`[data-sound-id="${isDragging}"]`);
      if (card) card._didDrag = true;
    }
    const delta = dy / 150; // 150px = full range
    const newVal = Math.max(0, Math.min(1, dragStartValue + delta));
    setVolume(isDragging, newVal);
  };

  const onEnd = () => {
    if (isDragging) {
      saveState();
      const dragId = isDragging;
      isDragging = null;
      // Prevent subsequent click from toggling
      setTimeout(() => {
        const card = document.querySelector(`[data-sound-id="${dragId}"]`);
        if (card) card._didDrag = false;
      }, 100);
    }
  };

  document.addEventListener('mousemove', onMove);
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('mouseup', onEnd);
  document.addEventListener('touchend', onEnd);
}

// --- Set Volume ---
function setVolume(id, value) {
  value = Math.round(value * 100) / 100;
  volumes[id] = value;

  if (engine.initialized) {
    engine.setVolume(id, value);
  }

  // Update UI
  const card = document.querySelector(`[data-sound-id="${id}"]`);
  if (card) {
    const pct = Math.round(value * 100);
    const fill = card.querySelector('.knob-fill');
    const valEl = card.querySelector('.knob-value');
    const dashOffset = KNOB_ARC - (KNOB_ARC * value);
    fill.style.strokeDashoffset = dashOffset;
    valEl.textContent = pct;

    if (value > 0) {
      card.classList.add('active');
    } else {
      card.classList.remove('active');
    }
  }

  // Clear active preset indicator
  activePreset = null;
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));

  saveState();
}

// --- Presets ---
function buildPresets() {
  const container = document.getElementById('presetButtons');
  container.innerHTML = '';

  // Reset button
  const resetBtn = document.createElement('button');
  resetBtn.className = 'preset-btn';
  resetBtn.textContent = '🔇 Reset';
  resetBtn.addEventListener('click', () => {
    SOUNDS.forEach(s => setVolume(s.id, 0));
    activePreset = null;
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
  });
  container.appendChild(resetBtn);

  for (const [name, config] of Object.entries(PRESETS)) {
    const btn = document.createElement('button');
    btn.className = 'preset-btn';
    btn.textContent = name;
    btn.addEventListener('click', () => {
      // Reset all first
      SOUNDS.forEach(s => setVolume(s.id, 0));
      // Apply preset
      for (const [id, vol] of Object.entries(config)) {
        setVolume(id, vol);
      }
      activePreset = name;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      saveState();
    });
    container.appendChild(btn);
  }
}

// --- Master Volume ---
function setupMasterVolume() {
  const slider = document.getElementById('masterVolume');
  const display = document.getElementById('masterValue');
  slider.value = masterVolume;
  display.textContent = `${masterVolume}%`;

  slider.addEventListener('input', () => {
    masterVolume = parseInt(slider.value);
    display.textContent = `${masterVolume}%`;
    if (engine.initialized) {
      engine.setMasterVolume(masterVolume / 100);
    }
    saveState();
  });
}

// --- Sleep Timer ---
function setupTimer() {
  const buttons = document.querySelectorAll('.timer-btn');
  const display = document.getElementById('timerDisplay');

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const mins = parseInt(btn.dataset.minutes);
      if (mins === 0) {
        clearTimer();
        display.textContent = '';
        return;
      }

      timerMinutes = mins;
      timerEnd = Date.now() + mins * 60 * 1000;

      clearInterval(timerInterval);
      timerInterval = setInterval(updateTimer, 1000);
      updateTimer();
    });
  });
}

function updateTimer() {
  const display = document.getElementById('timerDisplay');
  if (!timerEnd) {
    display.textContent = '';
    return;
  }

  const remaining = Math.max(0, timerEnd - Date.now());
  if (remaining <= 0) {
    // Fade out and stop
    display.textContent = 'Fading out...';
    if (engine.initialized) {
      engine.fadeOut(5000).then(() => {
        display.textContent = '';
        // Update UI
        SOUNDS.forEach(s => {
          const card = document.querySelector(`[data-sound-id="${s.id}"]`);
          if (card) {
            card.classList.remove('active');
            card.querySelector('.knob-fill').style.strokeDashoffset = KNOB_ARC;
            card.querySelector('.knob-value').textContent = '0';
          }
        });
        volumes = {};
        saveState();
      });
    }
    clearTimer();
    return;
  }

  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  display.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function clearTimer() {
  timerEnd = null;
  clearInterval(timerInterval);
  timerInterval = null;
}

// --- Persistence ---
function saveState() {
  try {
    localStorage.setItem('noisebox', JSON.stringify({
      volumes,
      masterVolume,
      activePreset,
    }));
  } catch(e) {}
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem('noisebox'));
    if (saved) {
      volumes = saved.volumes || {};
      masterVolume = saved.masterVolume ?? 80;
      activePreset = saved.activePreset || null;
    }
  } catch(e) {}
}

// --- Canvas Visualizer ---
function setupVisualizer() {
  canvas = document.getElementById('visualizer');
  canvasCtx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  requestAnimationFrame(renderLoop);
}

function renderLoop() {
  requestAnimationFrame(renderLoop);

  canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

  // Spawn particles based on active sounds
  const active = SOUNDS.filter(s => (volumes[s.id] || 0) > 0);

  for (const sound of active) {
    const vol = volumes[sound.id] || 0;
    const spawnRate = vol * getSpawnRate(sound.id);

    if (Math.random() < spawnRate && particles.length < MAX_PARTICLES) {
      particles.push(createParticle(sound));
    }
  }

  // Update and draw particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= p.decay;

    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }

    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.gravity || 0;

    const alpha = Math.min(p.life, 1) * 0.6;
    canvasCtx.beginPath();
    canvasCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    canvasCtx.fillStyle = hexToRGBA(p.color, alpha);
    canvasCtx.fill();
  }
}

function getSpawnRate(id) {
  switch (id) {
    case 'rain': return 0.4;
    case 'thunder': return 0.02;
    case 'ocean': return 0.15;
    case 'fire': return 0.3;
    case 'wind': return 0.1;
    case 'birds': return 0.05;
    case 'crickets': return 0.08;
    case 'white': return 0.06;
    case 'pink': return 0.06;
    case 'brown': return 0.06;
    default: return 0.05;
  }
}

function createParticle(sound) {
  const w = canvas.width;
  const h = canvas.height;

  switch (sound.id) {
    case 'rain':
      return {
        x: Math.random() * w, y: -10,
        vx: -0.5, vy: 3 + Math.random() * 4,
        size: 1 + Math.random(), color: sound.color,
        life: 1, decay: 0.005, gravity: 0.02
      };
    case 'thunder':
      return {
        x: Math.random() * w, y: Math.random() * h * 0.3,
        vx: 0, vy: 0,
        size: 30 + Math.random() * 50, color: '#ffffff',
        life: 0.5, decay: 0.05
      };
    case 'ocean':
      return {
        x: Math.random() * w, y: h * 0.7 + Math.random() * h * 0.2,
        vx: 0.5 + Math.random(), vy: Math.sin(Date.now() / 1000) * 0.5,
        size: 2 + Math.random() * 3, color: sound.color,
        life: 1, decay: 0.008
      };
    case 'fire':
      return {
        x: w * 0.3 + Math.random() * w * 0.4, y: h,
        vx: (Math.random() - 0.5) * 0.5, vy: -1 - Math.random() * 2,
        size: 2 + Math.random() * 3, color: Math.random() > 0.5 ? '#fb923c' : '#ef4444',
        life: 1, decay: 0.01
      };
    case 'wind':
      return {
        x: -10, y: Math.random() * h,
        vx: 2 + Math.random() * 3, vy: (Math.random() - 0.5) * 0.3,
        size: 1, color: sound.color,
        life: 1, decay: 0.006
      };
    case 'birds':
      return {
        x: Math.random() * w, y: Math.random() * h * 0.4,
        vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 0.5,
        size: 2, color: sound.color,
        life: 0.8, decay: 0.02
      };
    default:
      return {
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
        size: 1 + Math.random(), color: sound.color,
        life: 0.6, decay: 0.005
      };
  }
}

function hexToRGBA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// --- Keyboard shortcuts ---
document.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    // Toggle all sounds
    const anyActive = SOUNDS.some(s => (volumes[s.id] || 0) > 0);
    if (anyActive) {
      // Mute all (but remember state)
      window._savedVolumes = { ...volumes };
      SOUNDS.forEach(s => setVolume(s.id, 0));
    } else if (window._savedVolumes) {
      // Restore
      for (const [id, vol] of Object.entries(window._savedVolumes)) {
        setVolume(id, vol);
      }
    }
  }
});

// --- Service Worker ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// --- Start ---
init();
