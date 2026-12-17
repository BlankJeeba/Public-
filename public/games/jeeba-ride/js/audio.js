// Procedural Web Audio API synthesizer for Jeeba Ride (zero external audio files)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambientGain = null;

    this.settings = {
      musicOn: true,
      musicVol: 35,
      sfxOn: true,
      sfxVol: 80,
      ambientOn: true,
    };

    // Continuous nodes
    this.vehicleOsc = null;
    this.vehicleOsc2 = null;
    this.vehicleGain = null;
    this.vehicleFilter = null;

    this.tyreSource = null;
    this.tyreFilter = null;
    this.tyreGain = null;

    this.rainSource = null;
    this.rainFilter = null;
    this.rainGain = null;

    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;

    this.cityOsc = null;
    this.cityGain = null;

    this.subwayOsc = null;
    this.subwayGain = null;

    this.interiorHumOsc = null;
    this.interiorHumGain = null;

    this.musicTimer = 0;
    this.musicStep = 0;
    this.birdTimer = 1.5;
    this.cricketTimer = 0.8;
    this.thunderTimer = 9;
    this.footstepTimer = 0;
    this.mutedByVisibility = false;
  }

  applySettings(s) {
    this.settings = {
      musicOn: s.musicOn,
      musicVol: s.musicVol,
      sfxOn: s.sfxOn,
      sfxVol: s.sfxVol,
      ambientOn: s.ambientOn,
    };
    this.syncGains();
  }

  syncGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const mult = this.mutedByVisibility ? 0 : 1;
    const mVol = this.settings.musicOn ? (this.settings.musicVol / 100) * 0.34 : 0;
    const sVol = this.settings.sfxOn ? (this.settings.sfxVol / 100) * 0.85 : 0;
    const aVol = this.settings.ambientOn && this.settings.sfxOn ? (this.settings.sfxVol / 100) * 0.55 : 0;

    this.masterGain.gain.setTargetAtTime(mult, now, 0.06);
    this.musicGain.gain.setTargetAtTime(mVol, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(sVol, now, 0.06);
    this.ambientGain.gain.setTargetAtTime(aVol, now, 0.12);
  }

  setVisibilityMuted(hidden) {
    this.mutedByVisibility = hidden;
    if (this.ctx) {
      if (hidden && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!hidden && this.ctx.state === 'suspended' && this.unlocked) {
        this.ctx.resume().catch(() => {});
      }
      this.syncGains();
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      comp.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(comp);

      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.connect(this.masterGain);

      this._initLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.syncGains();
  }

  _createNoiseBuffer(seconds = 3) {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * seconds, sr);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.8 + white * 0.28;
    }
    return buf;
  }

  _initLoops() {
    const noiseBuf = this._createNoiseBuffer(3);

    // Vehicle continuous engine/chain sound
    this.vehicleFilter = this.ctx.createBiquadFilter();
    this.vehicleFilter.type = 'lowpass';
    this.vehicleFilter.frequency.value = 260;

    this.vehicleGain = this.ctx.createGain();
    this.vehicleGain.gain.value = 0;

    this.vehicleOsc = this.ctx.createOscillator();
    this.vehicleOsc.type = 'sawtooth';
    this.vehicleOsc.frequency.value = 60;

    this.vehicleOsc2 = this.ctx.createOscillator();
    this.vehicleOsc2.type = 'triangle';
    this.vehicleOsc2.frequency.value = 120;

    this.vehicleOsc.connect(this.vehicleFilter);
    this.vehicleOsc2.connect(this.vehicleFilter);
    this.vehicleFilter.connect(this.vehicleGain);
    this.vehicleGain.connect(this.sfxGain);
    this.vehicleOsc.start();
    this.vehicleOsc2.start();

    // Wet/road tyre hiss
    this.tyreSource = this.ctx.createBufferSource();
    this.tyreSource.buffer = noiseBuf;
    this.tyreSource.loop = true;
    this.tyreFilter = this.ctx.createBiquadFilter();
    this.tyreFilter.type = 'bandpass';
    this.tyreFilter.frequency.value = 1100;
    this.tyreFilter.Q.value = 0.8;
    this.tyreGain = this.ctx.createGain();
    this.tyreGain.gain.value = 0;
    this.tyreSource.connect(this.tyreFilter);
    this.tyreFilter.connect(this.tyreGain);
    this.tyreGain.connect(this.sfxGain);
    this.tyreSource.start();

    // Rain ambience
    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = noiseBuf;
    this.rainSource.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1600;
    this.rainFilter.Q.value = 0.45;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainSource.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain);
    this.rainSource.start();

    // Winter wind
    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = noiseBuf;
    this.windSource.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.9;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ambientGain);
    this.windSource.start();

    // Subtle distant city hum
    this.cityOsc = this.ctx.createOscillator();
    this.cityOsc.type = 'sine';
    this.cityOsc.frequency.value = 54;
    this.cityGain = this.ctx.createGain();
    this.cityGain.gain.value = 0.03;
    this.cityOsc.connect(this.cityGain);
    this.cityGain.connect(this.ambientGain);
    this.cityOsc.start();

    // Subway rumble near subway entrances
    this.subwayOsc = this.ctx.createOscillator();
    this.subwayOsc.type = 'sawtooth';
    this.subwayOsc.frequency.value = 42;
    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 95;
    this.subwayGain = this.ctx.createGain();
    this.subwayGain.gain.value = 0;
    this.subwayOsc.connect(subFilter);
    subFilter.connect(this.subwayGain);
    this.subwayGain.connect(this.ambientGain);
    this.subwayOsc.start();

    // Interior cosy room tone
    this.interiorHumOsc = this.ctx.createOscillator();
    this.interiorHumOsc.type = 'sine';
    this.interiorHumOsc.frequency.value = 92;
    this.interiorHumGain = this.ctx.createGain();
    this.interiorHumGain.gain.value = 0;
    this.interiorHumOsc.connect(this.interiorHumGain);
    this.interiorHumGain.connect(this.ambientGain);
    this.interiorHumOsc.start();
  }

  update(dt, state) {
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Vehicle & tyre sound
    if (state.inInterior || state.paused) {
      this.vehicleGain.gain.setTargetAtTime(0, now, 0.08);
      this.tyreGain.gain.setTargetAtTime(0, now, 0.08);
    } else {
      const speedNorm = Math.min(1, Math.abs(state.speed) / Math.max(1, state.maxSpeed));
      let baseFreq = 70;
      let gain = 0;
      let filterHz = 300;
      if (state.vehicle === 'cycle') {
        // Gentle ticking/whirring pedal hum only while moving
        baseFreq = 120 + speedNorm * 180;
        filterHz = 500 + speedNorm * 900;
        gain = speedNorm > 0.04 ? 0.025 + speedNorm * 0.05 : 0;
      } else if (state.vehicle === 'bike') {
        baseFreq = 58 + speedNorm * 115;
        filterHz = 260 + speedNorm * 650;
        gain = 0.028 + speedNorm * 0.085;
      } else if (state.vehicle === 'motorcycle') {
        baseFreq = 50 + speedNorm * 140;
        filterHz = 380 + speedNorm * 1200;
        gain = 0.05 + speedNorm * 0.14;
      } else {
        // Truck deep diesel rumble
        baseFreq = 36 + speedNorm * 58;
        filterHz = 160 + speedNorm * 320;
        gain = 0.055 + speedNorm * 0.12;
      }

      this.vehicleOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
      this.vehicleOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.06);
      this.vehicleFilter.frequency.setTargetAtTime(filterHz, now, 0.08);
      this.vehicleGain.gain.setTargetAtTime(gain, now, 0.08);

      const wetBoost = state.weather === 'rainy' ? 1.85 : 0.65;
      const tyreTarget = speedNorm > 0.08 ? speedNorm * 0.09 * wetBoost : 0;
      this.tyreFilter.frequency.setTargetAtTime(750 + speedNorm * 1100, now, 0.08);
      this.tyreGain.gain.setTargetAtTime(tyreTarget, now, 0.08);
    }

    // 2. Ambient weather / time / interior / subway
    const muffle = state.inInterior ? 0.25 : 1.0;
    const rainTarget = state.weather === 'rainy' ? 0.24 * muffle : 0;
    const windTarget = state.weather === 'winter' ? 0.15 * muffle : 0;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.35);
    this.windFilter.frequency.setTargetAtTime(290 + Math.sin(now * 0.5) * 90, now, 0.2);

    this.cityGain.gain.setTargetAtTime(state.inInterior ? 0.008 : 0.032, now, 0.25);
    this.interiorHumGain.gain.setTargetAtTime(state.inInterior ? 0.025 : 0, now, 0.2);

    const subProximity = !state.inInterior ? Math.max(0, 1 - (state.nearestSubwayDist ?? 999) / 26) : 0;
    this.subwayGain.gain.setTargetAtTime(subProximity * 0.16, now, 0.15);

    // 3. Occasional outdoor nature & thunder
    if (!state.paused && this.settings.ambientOn && this.settings.sfxOn) {
      if (state.weather === 'summer' && state.time === 'day' && !state.inInterior) {
        this.birdTimer -= dt;
        if (this.birdTimer <= 0) {
          this.birdTimer = 3.5 + Math.random() * 5.5;
          this._playBirdChirp();
        }
      }
      if (state.time === 'night' && state.weather !== 'winter' && !state.inInterior) {
        this.cricketTimer -= dt;
        if (this.cricketTimer <= 0) {
          this.cricketTimer = 1.6 + Math.random() * 2.4;
          this._playCricket();
        }
      }
    }

    // 4. Calm background music arpeggio
    if (!state.paused && this.settings.musicOn && this.settings.musicVol > 0) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 1.15;
        this._playMusicStep(state.time, state.weather);
      }
    }
  }

  playBellOrHorn(vehicle) {
    if (!this.ctx || !this.unlocked || !this.settings.sfxOn) return;
    const now = this.ctx.currentTime;
    if (vehicle === 'cycle') {
      // Classic bright double ring-ring bell
      [0, 0.13].forEach((offset) => {
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc2.type = 'sine';
        osc.frequency.setValueAtTime(1680, now + offset);
        osc2.frequency.setValueAtTime(2520, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.24, now + offset + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.36);
        osc.connect(gain);
        osc2.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + offset);
        osc2.start(now + offset);
        osc.stop(now + offset + 0.38);
        osc2.stop(now + offset + 0.38);
      });
    } else if (vehicle === 'truck') {
      // Deep two-tone air horn
      [146.8, 185.0].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = 620;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
        gain.gain.setValueAtTime(0.18, now + 0.28);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.48);
      });
    } else {
      // Bike / Motorcycle city horn
      const base = vehicle === 'motorcycle' ? 370 : 440;
      [base, base * 1.25].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = 1150;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.28);
      });
    }
  }

  playThunder() {
    if (!this.ctx || !this.unlocked || !this.settings.ambientOn || !this.settings.sfxOn) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(3.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 2.6);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.9);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientGain);
    src.start(now);
    src.stop(now + 3.0);
  }

  playFootstep() {
    if (!this.ctx || !this.unlocked || !this.settings.sfxOn) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playDiscoveryChime(allDone = false) {
    if (!this.ctx || !this.unlocked || !this.settings.sfxOn) return;
    const now = this.ctx.currentTime;
    const notes = allDone ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  playDoorTransition() {
    if (!this.ctx || !this.unlocked || !this.settings.sfxOn) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  _playBirdChirp() {
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((off, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const f = idx === 0 ? 2200 : 2550;
      osc.frequency.setValueAtTime(f, now + off);
      osc.frequency.exponentialRampToValueAtTime(f * 1.32, now + off + 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + off + 0.09);
      gain.gain.setValueAtTime(0.001, now + off);
      gain.gain.linearRampToValueAtTime(0.045, now + off + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + off + 0.1);
      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(now + off);
      osc.stop(now + off + 0.11);
    });
  }

  _playCricket() {
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 4100;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.025, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 0.045);
    }
  }

  _playMusicStep(timeMode, weatherMode) {
    // Soft lofi-ambient electric piano notes
    const chordsDay = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ];
    const chordsNight = [
      [220.0, 261.63, 329.63, 440.0],
      [196.0, 246.94, 293.66, 392.0],
      [164.81, 196.0, 246.94, 329.63],
      [174.61, 220.0, 261.63, 349.23],
    ];
    const bank = timeMode === 'night' || weatherMode === 'rainy' ? chordsNight : chordsDay;
    const chord = bank[Math.floor(this.musicStep / 4) % bank.length];
    const note = chord[this.musicStep % chord.length];
    this.musicStep++;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = note;
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 1.5);
  }
}
