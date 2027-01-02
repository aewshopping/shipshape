// Tiny synthesised sound effects (no audio files needed).

import { asleep, onSleep } from './awake.js';

/** Seconds the sound takes to die away, before the whole of it's stopped. */
const HUSH = 0.3;

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.noise = null;
    this.lastShot = 0;
    onSleep(() => this.#heed());
    // (Some phones will only start it again at a touch.)
    if (typeof document !== 'undefined') document.addEventListener('pointerdown', () => { if (this.enabled && this.ctx && this.ctx.state !== 'running') this.#heed(); }, true);
  }

  /**
   * Have the sound going only while it's on and there's somebody there to hear it. The surf never ends of itself, and sounding it costs a phone's battery
   * as much when it can't be heard as when it can: turned down to nothing isn't enough, it must be stopped.
   */
  #heed() {
    if (!this.ctx) return;
    clearTimeout(this.hushing);
    if (asleep()) this.ctx.suspend();
    else if (this.enabled) this.ctx.resume().catch(() => {});
    else this.hushing = setTimeout(() => this.ctx.suspend(), HUSH * 1000);
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { this.#heed(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.7 : 0;
    this.master.connect(this.ctx.destination);

    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.#ambience();
    this.#heed();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.7 : 0, this.ctx.currentTime, 0.05);
    this.#heed();
  }

  #noiseSource() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.loopStart = Math.random();
    return src;
  }

  #ambience() {
    // Gentle surf: filtered noise with a slow swell.
    const src = this.#noiseSource();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(lp).connect(g).connect(this.master);
    src.start();
    lfo.start();
  }

  boom(volume = 1, distance = 0) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShot < 0.03) return;
    this.lastShot = now;
    const far = Math.min(1, distance / 400);
    const vol = volume * (1 - far * 0.6);

    const src = this.#noiseSource();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400 * (1 - far * 0.6), now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.55 * vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    src.connect(lp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 1);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.4);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.6 * vol, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  /** A shell going off under water `wait` seconds from now: a deep thump, then the column of water coming down. */
  plume(wait = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + wait;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.5);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(og).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.65);
    const src = this.#noiseSource();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 1.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 1.7);
  }

  /** A magazine going up: a crack, then a long roll dying away. `size`: 1 for a frigate's. */
  explosion(size = 1) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const long = 3.2 * size;
    const src = this.#noiseSource();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + long * 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(1.1, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.35, now + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, now + long);
    src.connect(lp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + long + 0.1);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 1.2 * size);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.8, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 1.5 * size);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 1.6 * size);
  }

  /** A crackle from a fire, `volume` by how big it is. */
  crackle(volume = 0.5) {
    if (!this.ctx || !this.enabled) return;
    const src = this.#noiseSource();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400 + Math.random() * 2600;
    bp.Q.value = 2;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16 * volume, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05 + Math.random() * 0.06);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.15);
  }

  /** A whole crew cheering, `times` over: a dozen voices, none of them in tune, from a shout up to a roar. */
  huzza(times = 1) {
    if (!this.ctx || !this.enabled) return;
    for (let n = 0; n < times; n++) {
      const at = this.ctx.currentTime + 0.3 + n * 1.5;
      for (let k = 0; k < 12; k++) {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain(), pitch = 105 + Math.random() * 120, late = Math.random() * 0.1;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(pitch, at + late);
        osc.frequency.linearRampToValueAtTime(pitch * 1.35, at + late + 0.25);
        osc.frequency.linearRampToValueAtTime(pitch * 1.1, at + late + 1);
        g.gain.setValueAtTime(0.0001, at + late);
        g.gain.exponentialRampToValueAtTime(0.05, at + late + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, at + late + 1.1);
        for (const [f, q] of [[640, 4], [1150, 5]]) { // (the throat's two notes, as near "ah" as makes no matter)
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = f * (0.9 + Math.random() * 0.2);
          bp.Q.value = q;
          osc.connect(bp).connect(g);
        }
        g.connect(this.master);
        osc.start(at);
        osc.stop(at + 1.4);
      }
    }
  }

  splash(volume = 0.5) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.#noiseSource();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 700;
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.25 * volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.5);
  }

  crack(volume = 0.8) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.#noiseSource();
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.4 * volume, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    src.connect(hp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.2);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.2);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.35 * volume, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Canvas tearing. */
  rip(volume = 0.6) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.#noiseSource();
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.25);
    bp.Q.value = 2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.35 * volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    src.connect(bp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.32);
  }

  /** A distant musket shot: a short, dry crack. */
  musket(distance = 0) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const volume = 0.12 / (1 + distance / 120);
    const src = this.#noiseSource();
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2000 + Math.random() * 800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    src.connect(hp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.1);
  }

  /** A ball burying itself in the ground, or a hull driving up a beach: a dull, low blow. */
  thud(volume = 0.7) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.#noiseSource();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.4 * volume, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    src.connect(lp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.4);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.2);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.35 * volume, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Timber crunching under a ram. */
  crunch() {
    if (!this.ctx || !this.enabled) return;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => this.crack(1), i * 60);
    }
    this.boom(0.6, 0);
  }

  /** An iron shell knocking down a flight of steps: a dull ring and a thump, the fainter the deeper it is. */
  clank(volume = 1) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    for (const [hz, loud, long] of [[310, 0.16, 0.22], [517, 0.1, 0.14], [846, 0.05, 0.09]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz * (0.94 + 0.12 * volume), now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(loud * volume, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + long);
      osc.connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + long + 0.02);
    }
    this.thud(0.6 * volume);
  }

  /** Steel on steel: cutlasses meeting hand to hand. */
  clash(volume = 0.5) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.#noiseSource();
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.2 * volume, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    src.connect(hp).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.08);
    // The ring of the blades, slightly out of tune with each other.
    for (const f of [2400 + Math.random() * 600, 3700 + Math.random() * 500]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = f;
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.exponentialRampToValueAtTime(0.05 * volume, now + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      o.connect(og).connect(this.master);
      o.start(now);
      o.stop(now + 0.4);
    }
  }

  bell() {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    for (const [f, v] of [[880, 0.12], [1320, 0.05], [2210, 0.03]]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(v, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      o.connect(g).connect(this.master);
      o.start(now);
      o.stop(now + 1.3);
    }
  }
}
