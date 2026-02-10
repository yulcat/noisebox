// ============================================
// Noisebox — Procedural Ambient Sound Engine
// All sounds generated with Web Audio API
// No external audio files needed
// ============================================

// --- Base Generator ---
class SoundGenerator {
  constructor(ctx, masterGain) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    this.output.connect(masterGain);
    this.isPlaying = false;
    this.volume = 0;
    this._nodes = [];
  }

  setVolume(v) {
    this.volume = v;
    const t = this.ctx.currentTime;
    this.output.gain.setTargetAtTime(v, t, 0.08);
    if (v > 0 && !this.isPlaying) this.start();
    if (v === 0 && this.isPlaying) this.stop();
  }

  start() { this.isPlaying = true; }

  stop() {
    this.isPlaying = false;
    this._nodes.forEach(n => { try { n.stop(); } catch(e) {} });
    this._nodes = [];
  }

  _createNoiseBuffer(seconds, generator) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      generator(data, length);
    }
    return buffer;
  }

  _loopBuffer(buffer, destination) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(destination || this.output);
    src.start();
    this._nodes.push(src);
    return src;
  }
}

// --- White Noise ---
class WhiteNoiseGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    const buf = this._createNoiseBuffer(4, (data, len) => {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    });
    this._loopBuffer(buf);
  }
}

// --- Pink Noise (Paul Kellet's refined method) ---
class PinkNoiseGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    const buf = this._createNoiseBuffer(4, (data, len) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    });
    this._loopBuffer(buf);
  }
}

// --- Brown Noise (random walk) ---
class BrownNoiseGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    const buf = this._createNoiseBuffer(4, (data, len) => {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.5;
      }
    });
    this._loopBuffer(buf);
  }
}

// --- Rain (filtered noise + droplet events) ---
class RainGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();

    // Ambient rain: filtered noise
    const buf = this._createNoiseBuffer(6, (data, len) => {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    });

    // Main rain layer: bandpass filtered
    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0.7;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5000;
    bp.Q.value = 0.3;
    rainGain.connect(bp);
    bp.connect(this.output);
    this._loopBuffer(buf, rainGain);

    // High sizzle layer
    const sizzleGain = this.ctx.createGain();
    sizzleGain.gain.value = 0.2;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 9000;
    sizzleGain.connect(hp);
    hp.connect(this.output);
    this._loopBuffer(buf, sizzleGain);

    // Droplet scheduling
    this._dropletLoop();
  }

  _dropletLoop() {
    if (!this.isPlaying) return;
    const t = this.ctx.currentTime;

    // Create a quick droplet sound
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const freq = 2000 + Math.random() * 4000;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.4, t + 0.04);
    g.gain.setValueAtTime(0.03 * Math.random(), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(g);
    g.connect(this.output);
    osc.start(t);
    osc.stop(t + 0.07);

    const next = 20 + Math.random() * 80; // ms
    this._dropTimer = setTimeout(() => this._dropletLoop(), next);
  }

  stop() {
    clearTimeout(this._dropTimer);
    super.stop();
  }
}

// --- Thunder (periodic low rumbles) ---
class ThunderGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    this._scheduleThunder();
  }

  _scheduleThunder() {
    if (!this.isPlaying) return;

    const t = this.ctx.currentTime;
    const duration = 2 + Math.random() * 3;

    // Thunder: filtered noise burst
    const len = Math.ceil(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        data[i] = last * 3.5;
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 150 + Math.random() * 100;

    const g = this.ctx.createGain();
    const intensity = 0.5 + Math.random() * 0.5;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(intensity, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.output);
    src.start(t);
    src.stop(t + duration + 0.1);

    // Sub-bass rumble
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 30 + Math.random() * 20;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.3 * intensity, t + 0.15);
    sg.gain.exponentialRampToValueAtTime(0.001, t + duration * 0.8);
    sub.connect(sg);
    sg.connect(this.output);
    sub.start(t);
    sub.stop(t + duration);

    const next = 8000 + Math.random() * 25000;
    this._timer = setTimeout(() => this._scheduleThunder(), next);
  }

  stop() {
    clearTimeout(this._timer);
    super.stop();
  }
}

// --- Ocean Waves (brown noise + LFO modulation) ---
class OceanGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();

    // Wave base: brown noise
    const buf = this._createNoiseBuffer(8, (data, len) => {
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        data[i] = last * 3.5;
      }
    });

    // Main wave with LFO gain modulation
    const waveGain = this.ctx.createGain();
    waveGain.gain.value = 0.6;

    // LFO for wave rhythm (~0.08Hz = ~12 second period)
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.35;
    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);
    lfo.start();
    this._nodes.push(lfo);

    waveGain.connect(this.output);
    this._loopBuffer(buf, waveGain);

    // Foam/spray layer: high-pass filtered noise with shifted LFO
    const foamBuf = this._createNoiseBuffer(6, (data, len) => {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    });
    const foamGain = this.ctx.createGain();
    foamGain.gain.value = 0.15;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;

    const lfo2 = this.ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.08;
    const lfo2Gain = this.ctx.createGain();
    lfo2Gain.gain.value = 0.12;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(foamGain.gain);
    lfo2.start();
    this._nodes.push(lfo2);

    foamGain.connect(hp);
    hp.connect(this.output);
    this._loopBuffer(foamBuf, foamGain);
  }
}

// --- Fire / Crackling ---
class FireGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();

    // Base rumble: brown noise, low volume
    const baseBuf = this._createNoiseBuffer(4, (data, len) => {
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        data[i] = last * 3.0;
      }
    });
    const baseGain = this.ctx.createGain();
    baseGain.gain.value = 0.25;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    baseGain.connect(lp);
    lp.connect(this.output);
    this._loopBuffer(baseBuf, baseGain);

    // Crackle scheduling
    this._crackleLoop();
  }

  _crackleLoop() {
    if (!this.isPlaying) return;
    const t = this.ctx.currentTime;

    // Short noise burst for crackle
    const dur = 0.01 + Math.random() * 0.04;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800 + Math.random() * 3000;
    bp.Q.value = 1 + Math.random() * 3;

    const g = this.ctx.createGain();
    const vol = 0.05 + Math.random() * 0.2;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.output);
    src.start(t);

    // Occasional pop (louder, lower)
    if (Math.random() < 0.08) {
      const popDur = 0.02 + Math.random() * 0.03;
      const popLen = Math.ceil(this.ctx.sampleRate * popDur);
      const popBuf = this.ctx.createBuffer(1, popLen, this.ctx.sampleRate);
      const popData = popBuf.getChannelData(0);
      for (let i = 0; i < popLen; i++) popData[i] = Math.random() * 2 - 1;

      const popSrc = this.ctx.createBufferSource();
      popSrc.buffer = popBuf;
      const popBp = this.ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.value = 300 + Math.random() * 500;
      popBp.Q.value = 2;
      const popG = this.ctx.createGain();
      popG.gain.setValueAtTime(0.3, t);
      popG.gain.exponentialRampToValueAtTime(0.001, t + popDur + 0.05);
      popSrc.connect(popBp);
      popBp.connect(popG);
      popG.connect(this.output);
      popSrc.start(t);
    }

    const next = 30 + Math.random() * 120;
    this._crackleTimer = setTimeout(() => this._crackleLoop(), next);
  }

  stop() {
    clearTimeout(this._crackleTimer);
    super.stop();
  }
}

// --- Wind ---
class WindGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();

    const buf = this._createNoiseBuffer(6, (data, len) => {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    });

    // Bandpass filter with LFO-modulated frequency
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800;
    bp.Q.value = 0.5;

    // Slow LFO on filter frequency
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.04 + Math.random() * 0.04;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 500;
    lfo.connect(lfoGain);
    lfoGain.connect(bp.frequency);
    lfo.start();
    this._nodes.push(lfo);

    // Secondary slow LFO for volume (gusts)
    const gustLfo = this.ctx.createOscillator();
    gustLfo.type = 'sine';
    gustLfo.frequency.value = 0.025;
    const gustGain = this.ctx.createGain();
    gustGain.gain.value = 0.2;

    const mainGain = this.ctx.createGain();
    mainGain.gain.value = 0.7;
    gustLfo.connect(gustGain);
    gustGain.connect(mainGain.gain);
    gustLfo.start();
    this._nodes.push(gustLfo);

    mainGain.connect(bp);
    bp.connect(this.output);
    this._loopBuffer(buf, mainGain);
  }
}

// --- Birds (scheduled chirps with frequency sweeps) ---
class BirdsGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    this._scheduleChirp();
  }

  _scheduleChirp() {
    if (!this.isPlaying) return;
    const t = this.ctx.currentTime;

    // Pick a random bird type
    const birdType = Math.floor(Math.random() * 3);
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    pan.connect(this.output);

    if (birdType === 0) {
      // Simple chirp: quick frequency sweep
      this._singleChirp(t, pan);
    } else if (birdType === 1) {
      // Double chirp
      this._singleChirp(t, pan);
      this._singleChirp(t + 0.12, pan);
    } else {
      // Trill: rapid sequence of 3-5 notes
      const notes = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) {
        this._singleChirp(t + i * 0.08, pan);
      }
    }

    // Cluster behavior: sometimes rapid, sometimes gaps
    let next;
    if (Math.random() < 0.3) {
      next = 200 + Math.random() * 500; // quick follow-up
    } else {
      next = 800 + Math.random() * 3000; // normal gap
    }
    this._timer = setTimeout(() => this._scheduleChirp(), next);
  }

  _singleChirp(t, dest) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 2000 + Math.random() * 4000;
    const endFreq = baseFreq * (0.6 + Math.random() * 0.8);
    const dur = 0.04 + Math.random() * 0.08;

    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 20), t + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.08, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  stop() {
    clearTimeout(this._timer);
    super.stop();
  }
}

// --- Crickets (AM-modulated high frequency) ---
class CricketsGenerator extends SoundGenerator {
  start() {
    if (this.isPlaying) return;
    super.start();
    this._activeCrickets = [];
    // Start 2-3 crickets with different timings
    for (let i = 0; i < 3; i++) {
      this._startCricket(i);
    }
  }

  _startCricket(id) {
    if (!this.isPlaying) return;

    const t = this.ctx.currentTime;
    const dur = 0.5 + Math.random() * 2;

    // Carrier: high-frequency sine
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 4000 + Math.random() * 2000;

    // Amplitude modulation: creates chirp pattern
    const am = this.ctx.createOscillator();
    am.type = 'square';
    am.frequency.value = 12 + Math.random() * 8; // chirp rate

    const amGain = this.ctx.createGain();
    amGain.gain.value = 0;

    const depth = this.ctx.createGain();
    depth.gain.value = 0.06 + Math.random() * 0.04;

    am.connect(amGain.gain);
    osc.connect(amGain);
    amGain.connect(depth);

    // Panning
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    depth.connect(pan);
    pan.connect(this.output);

    // Envelope
    depth.gain.setValueAtTime(0.001, t);
    depth.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.04, t + 0.05);
    depth.gain.setValueAtTime(0.06 + Math.random() * 0.04, t + dur - 0.05);
    depth.gain.linearRampToValueAtTime(0.001, t + dur);

    am.start(t);
    osc.start(t);
    am.stop(t + dur);
    osc.stop(t + dur);

    // Schedule next chirp after a pause
    const pause = 300 + Math.random() * 2000;
    this._activeCrickets[id] = setTimeout(() => this._startCricket(id), (dur * 1000) + pause);
  }

  stop() {
    if (this._activeCrickets) {
      this._activeCrickets.forEach(t => clearTimeout(t));
    }
    super.stop();
  }
}


// ============================================
// Audio Engine — manages all generators
// ============================================
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.generators = {};
    this.initialized = false;
  }

  async init() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Master compressor for smooth mixing
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -24;
    this.compressor.knee.value = 30;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.25;
    this.compressor.connect(this.ctx.destination);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.8;
    this.masterGain.connect(this.compressor);

    this.generators = {
      rain:     new RainGenerator(this.ctx, this.masterGain),
      thunder:  new ThunderGenerator(this.ctx, this.masterGain),
      ocean:    new OceanGenerator(this.ctx, this.masterGain),
      fire:     new FireGenerator(this.ctx, this.masterGain),
      wind:     new WindGenerator(this.ctx, this.masterGain),
      birds:    new BirdsGenerator(this.ctx, this.masterGain),
      crickets: new CricketsGenerator(this.ctx, this.masterGain),
      white:    new WhiteNoiseGenerator(this.ctx, this.masterGain),
      pink:     new PinkNoiseGenerator(this.ctx, this.masterGain),
      brown:    new BrownNoiseGenerator(this.ctx, this.masterGain),
    };

    this.initialized = true;
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  setVolume(name, value) {
    if (this.generators[name]) {
      this.generators[name].setVolume(value);
    }
  }

  setMasterVolume(value) {
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
    }
  }

  getState() {
    const state = {};
    for (const [name, gen] of Object.entries(this.generators)) {
      state[name] = gen.volume;
    }
    return state;
  }

  setState(state) {
    for (const [name, value] of Object.entries(state)) {
      this.setVolume(name, value);
    }
  }

  fadeOut(durationMs = 3000) {
    return new Promise(resolve => {
      const current = this.masterGain.gain.value;
      this.masterGain.gain.setValueAtTime(current, this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + durationMs / 1000);
      setTimeout(() => {
        this.stopAll();
        this.masterGain.gain.value = current;
        resolve();
      }, durationMs);
    });
  }

  stopAll() {
    for (const gen of Object.values(this.generators)) {
      gen.setVolume(0);
    }
  }
}
