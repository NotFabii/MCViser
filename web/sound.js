/**
 * MCViser Natural Acoustic Foley Audio Engine:
 *   - 100% original procedural Web Audio API foley (zero copyrighted files, zero harsh synth waves!)
 *   - Uses pre-generated pink/brown foley noise, soft attack envelopes, warm low-end body thumps,
 *     subtle stone-arena early-reflection room reverb, and a gentle master low-pass + compressor.
 *   - Seamless hot-swapping with custom OGG/WAV audio clips loaded from any user ZIP resource pack.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.inputBus = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.65;
    this.customBuffers = {}; // category -> AudioBuffer[]
    this.pinkBuf = null;
    this.brownBuf = null;
    this.lastPlayed = {};    // category -> ms timestamp (anti-spam / 4x speed guard)
    this.captureDest = null;
    this.speakersConnected = true;
  }

  getCaptureStream(muteSpeakers = false) {
    this.ensureContext();
    if (!this.captureDest) {
      this.captureDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this.captureDest);
    }
    if (muteSpeakers && this.speakersConnected) {
      try { this.master.disconnect(this.ctx.destination); } catch (_) {}
      this.speakersConnected = false;
    }
    return this.captureDest.stream;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      // Master signal chain: inputBus -> warm lowpass -> dry + subtle room reverb -> compressor -> master gain
      this.inputBus = this.ctx.createGain();
      this.inputBus.gain.value = 1.0;

      const warmthFilter = this.ctx.createBiquadFilter();
      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.value = 5400;
      warmthFilter.Q.value = 0.5;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0.0 : this.volume;

      // Subtle short stone-courtyard early reflections (makes foley feel physical, not dry/digital)
      const dryGain = this.ctx.createGain();
      dryGain.gain.value = 0.9;
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.14;
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this._buildRoomImpulse(0.16);

      this.inputBus.connect(warmthFilter);
      warmthFilter.connect(dryGain);
      warmthFilter.connect(convolver);
      convolver.connect(wetGain);
      dryGain.connect(compressor);
      wetGain.connect(compressor);
      compressor.connect(this.master);
      this.master.connect(this.ctx.destination);

      this.pinkBuf = this._buildPinkNoiseBuffer(1.2);
      this.brownBuf = this._buildBrownNoiseBuffer(1.2);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildPinkNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const out = buf.getChannelData(0);
    // Paul Kellet's refined pink noise filter (-3 dB/octave natural acoustic rolloff)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  _buildBrownNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const out = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      out[i] = last * 3.0;
    }
    return buf;
  }

  _buildRoomImpulse(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 3.2);
        const w = (Math.random() * 2 - 1) * env;
        lp = lp * 0.65 + w * 0.35;
        d[i] = lp * 0.55;
      }
    }
    return buf;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0.0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0.0, Math.min(1.0, Number(vol)));
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  async loadCustomSounds(soundBufferMap) {
    this.ensureContext();
    this.customBuffers = {};
    for (const [cat, arr] of Object.entries(soundBufferMap)) {
      const decoded = [];
      for (const ab of arr) {
        try {
          const audioBuf = await this.ctx.decodeAudioData(ab.slice(0));
          decoded.push(audioBuf);
        } catch (_) {}
      }
      if (decoded.length > 0) this.customBuffers[cat] = decoded;
    }
  }

  async loadCustomSoundUrls(soundUrlMap) {
    this.ensureContext();
    const nextBuffers = {};
    const queue = [];
    for (const [cat, urls] of Object.entries(soundUrlMap)) {
      nextBuffers[cat] = [];
      for (const url of urls) queue.push([cat, url]);
    }
    // Load in small batches of 3 so we never starve Chrome's 6-connection HTTP/1.1 limit
    for (let i = 0; i < queue.length; i += 3) {
      const batch = queue.slice(i, i + 3);
      await Promise.all(
        batch.map(([cat, url]) =>
          fetch(url)
            .then((r) => (r.ok ? r.arrayBuffer() : null))
            .then((ab) => (ab ? this.ctx.decodeAudioData(ab) : null))
            .then((decoded) => {
              if (decoded) nextBuffers[cat].push(decoded);
            })
            .catch(() => {})
        )
      );
    }
    this.customBuffers = {};
    for (const [cat, list] of Object.entries(nextBuffers)) {
      if (list.length > 0) this.customBuffers[cat] = list;
    }
  }

  clearCustomSounds() {
    this.customBuffers = {};
  }

  _playCustom(cat, gainScale = 1.0, pitchJitter = 0.08) {
    const list = this.customBuffers[cat];
    if (!list || list.length === 0) return false;
    const buf = list[Math.floor(Math.random() * list.length)];
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1.0 + (Math.random() * 2 - 1) * pitchJitter;
    const g = this.ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(this.master);
    src.start();
    return true;
  }

  _playFilteredNoise(buf, now, { filterType = 'bandpass', freqStart = 800, freqEnd = null, q = 0.9, attack = 0.004, dur = 0.08, gain = 0.2 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const maxOff = Math.max(0, buf.duration - dur - 0.05);
    const offset = Math.random() * maxOff;

    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== null) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.inputBus);
    src.start(now, offset, dur + 0.02);
  }

  _playThump(now, { fStart = 120, fEnd = 44, attack = 0.003, dur = 0.075, gain = 0.34 }) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(this.inputBus);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  play(type) {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Rate-limit overlapping sounds so fast playback never turns harsh or repetitive
    const nowMs = performance.now();
    const minGap = {
      step: 190,
      weak: 95,
      sweep: 95,
      nodamage: 110,
      hurt: 90,
      strong: 65,
      knockback: 65,
      crit: 65,
      kill: 250,
      shield_block: 70,
      shield_break: 150,
      bow: 90,
      potion: 90,
      firework: 380,
    }[type] || 60;
    if (nowMs - (this.lastPlayed[type] || 0) < minGap) return;
    this.lastPlayed[type] = nowMs;

    // Prefer custom resource pack sound if loaded
    if (this._playCustom(type, type === 'step' ? 0.22 : 0.8)) return;

    const now = this.ctx.currentTime;
    const jit = 0.93 + Math.random() * 0.14;

    if (type === 'crit') {
      // Crisp, weighty melee crit: warm chesty thump + woody/leather crack + delicate steel shimmer
      this._playThump(now, { fStart: 150 * jit, fEnd: 42, attack: 0.003, dur: 0.095, gain: 0.42 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 1900 * jit, freqEnd: 520, q: 0.85, attack: 0.002, dur: 0.06, gain: 0.34,
      });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'lowpass', freqStart: 620 * jit, freqEnd: 180, q: 0.6, attack: 0.003, dur: 0.085, gain: 0.38,
      });
      // Subtle short steel blade glint (pure damped sines, zero pitch sweep!)
      [1180, 1790].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * jit, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.032, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        osc.connect(g);
        g.connect(this.inputBus);
        osc.start(now);
        osc.stop(now + 0.085);
      });

    } else if (type === 'knockback') {
      // Heavy sprint-knockback impact: deep low-end push + broad air displacement whoosh
      this._playThump(now, { fStart: 138 * jit, fEnd: 35, attack: 0.004, dur: 0.125, gain: 0.50 });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'bandpass', freqStart: 420 * jit, freqEnd: 150, q: 0.7, attack: 0.006, dur: 0.12, gain: 0.45,
      });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'lowpass', freqStart: 1150 * jit, freqEnd: 320, q: 0.6, attack: 0.003, dur: 0.075, gain: 0.24,
      });

    } else if (type === 'strong') {
      // Clean organic sword hit: compact body thump + natural leather/armor slap
      this._playThump(now, { fStart: 122 * jit, fEnd: 46, attack: 0.003, dur: 0.07, gain: 0.34 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'lowpass', freqStart: 1550 * jit, freqEnd: 380, q: 0.65, attack: 0.002, dur: 0.055, gain: 0.26,
      });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'lowpass', freqStart: 480 * jit, freqEnd: 160, q: 0.6, attack: 0.003, dur: 0.065, gain: 0.28,
      });

    } else if (type === 'weak' || type === 'sweep') {
      // Soft realistic air-cutting swoosh (no shrill whistle)
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 880 * jit, freqEnd: 260 * jit, q: 0.85, attack: 0.022, dur: 0.105, gain: 0.12,
      });

    } else if (type === 'nodamage') {
      // Subtle muted armor tap during invulnerability frames
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'bandpass', freqStart: 360 * jit, freqEnd: 180, q: 1.0, attack: 0.002, dur: 0.032, gain: 0.11,
      });

    } else if (type === 'hurt') {
      // Soft secondary armor/cloth rustle offset by 12ms so it layers naturally with the strike
      this._playFilteredNoise(this.pinkBuf, now + 0.012, {
        filterType: 'bandpass', freqStart: 640 * jit, freqEnd: 260, q: 0.8, attack: 0.004, dur: 0.048, gain: 0.085,
      });

    } else if (type === 'step') {
      // Natural quiet stone footstep (soft heel + toe micro-thuds)
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'lowpass', freqStart: 380 * jit, freqEnd: 160, q: 0.7, attack: 0.003, dur: 0.032, gain: 0.075,
      });
      this._playFilteredNoise(this.pinkBuf, now + 0.016, {
        filterType: 'bandpass', freqStart: 920 * jit, freqEnd: 420, q: 0.9, attack: 0.003, dur: 0.026, gain: 0.032,
      });

    } else if (type === 'shield_block') {
      // Solid wooden-iron shield block thud
      this._playThump(now, { fStart: 165 * jit, fEnd: 62, attack: 0.002, dur: 0.08, gain: 0.36 });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'bandpass', freqStart: 520 * jit, freqEnd: 240, q: 1.2, attack: 0.002, dur: 0.055, gain: 0.28,
      });

    } else if (type === 'shield_break') {
      // Crisp axe wood-splinter shield disable crack
      this._playThump(now, { fStart: 190 * jit, fEnd: 48, attack: 0.002, dur: 0.13, gain: 0.45 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 1400 * jit, freqEnd: 320, q: 0.9, attack: 0.002, dur: 0.11, gain: 0.36,
      });
      this._playFilteredNoise(this.pinkBuf, now + 0.035, {
        filterType: 'bandpass', freqStart: 2100 * jit, freqEnd: 600, q: 1.1, attack: 0.002, dur: 0.08, gain: 0.22,
      });

    } else if (type === 'bow') {
      // Taut string release + soft air zip
      this._playThump(now, { fStart: 240 * jit, fEnd: 115, attack: 0.002, dur: 0.07, gain: 0.18 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 1200 * jit, freqEnd: 420, q: 0.9, attack: 0.005, dur: 0.085, gain: 0.16,
      });

    } else if (type === 'potion') {
      // Crisp splash-bottle shimmer + water splash
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'highpass', freqStart: 1800 * jit, freqEnd: 950, q: 0.7, attack: 0.002, dur: 0.12, gain: 0.22,
      });
      [1560, 2140, 2720].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const t = now + idx * 0.014;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * jit, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.038, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
        osc.connect(g); g.connect(this.inputBus);
        osc.start(t); osc.stop(t + 0.075);
      });

    } else if (type === 'mace_smash') {
      // Heavy metallic-stone Mace smash shockwave impact
      this._playThump(now, { fStart: 185 * jit, fEnd: 28, attack: 0.002, dur: 0.24, gain: 0.72 });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'lowpass', freqStart: 950 * jit, freqEnd: 110, q: 0.65, attack: 0.003, dur: 0.22, gain: 0.58,
      });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 1650 * jit, freqEnd: 340, q: 0.85, attack: 0.002, dur: 0.14, gain: 0.36,
      });
      [520, 810, 1280].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * jit, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09 / (idx + 1), now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(g); g.connect(this.inputBus);
        osc.start(now); osc.stop(now + 0.21);
      });

    } else if (type === 'wind_charge') {
      // Crisp pneumatic wind burst whoosh
      this._playThump(now, { fStart: 140 * jit, fEnd: 52, attack: 0.004, dur: 0.11, gain: 0.32 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 1100 * jit, freqEnd: 320, q: 0.75, attack: 0.006, dur: 0.16, gain: 0.36,
      });

    } else if (type === 'firework') {
      // Crisp Firework Rocket ignition hiss & upward air streak
      this._playThump(now, { fStart: 170 * jit, fEnd: 75, attack: 0.003, dur: 0.08, gain: 0.24 });
      this._playFilteredNoise(this.pinkBuf, now, {
        filterType: 'bandpass', freqStart: 2400 * jit, freqEnd: 900, q: 0.9, attack: 0.015, dur: 0.42, gain: 0.28,
      });

    } else if (type === 'totem') {
      // Resonant golden revival chime + warm shimmer
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const t = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(g); g.connect(this.inputBus);
        osc.start(t); osc.stop(t + 0.45);
      });

    } else if (type === 'kill') {
      // Warm, subtle wooden/bell round-end cadence (pleasant, never piercing)
      [293.66, 440.0].forEach((freq, i) => {
        const t = now + i * 0.075;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(g);
        g.connect(this.inputBus);
        osc.start(t);
        osc.stop(t + 0.30);
      });
      this._playFilteredNoise(this.brownBuf, now, {
        filterType: 'lowpass', freqStart: 320, freqEnd: 90, q: 0.6, attack: 0.008, dur: 0.16, gain: 0.22,
      });
    }
  }
}
