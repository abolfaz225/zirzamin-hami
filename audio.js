import { SOUND_FILES } from './config.js';

export class Audio {
  constructor() { this.ctx = null; this.volume = 0.7; this.beat = 0; this.drip = 3; }

  // باید از داخل یک رویداد کلیک/لمس صدا زده شود.
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.ambient();
    }
    this.ctx.resume().catch(() => {});
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; if (this.music) this.music.volume = v; }

  ambient() {
    if (SOUND_FILES.music) {
      this.music = new window.Audio(SOUND_FILES.music);
      this.music.loop = true;
      this.music.volume = this.volume;
      this.music.play().catch(() => {});
      return;
    }
    for (const f of [41, 43.5, 62]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.value = 0.09;
      o.connect(g).connect(this.master);
      o.start();
    }
  }

  suspend() { this.ctx?.suspend().catch(() => {}); this.music?.pause(); }
  resume() { this.ctx?.resume().catch(() => {}); this.music?.play().catch(() => {}); }

  tone(freq, dur, type = 'sine', gain = 0.3, endFreq = freq, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }

  play(name) {
    if (SOUND_FILES[name]) {
      const a = new window.Audio(SOUND_FILES[name]);
      a.volume = this.volume;
      a.play().catch(() => {});
      return;
    }
    if (name === 'pickup') [660, 880, 1320].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.25, f, i * 0.09));
    if (name === 'hurt') this.tone(220, 0.35, 'sawtooth', 0.4, 60);
    if (name === 'door') { this.tone(90, 1.5, 'sawtooth', 0.2, 45); this.tone(600, 0.6, 'square', 0.04, 200); }
    if (name === 'growl') { this.tone(110, 0.9, 'sawtooth', 0.3, 55); this.tone(117, 0.9, 'sawtooth', 0.3, 50); }
    if (name === 'ability') this.tone(300, 0.4, 'square', 0.15, 900);
  }

  // ضربان قلب با نزدیک شدن دشمن، و چکه‌ی آب تصادفی
  update(dt, danger) {
    this.beat -= dt;
    this.drip -= dt;
    if (danger > 0 && this.beat <= 0) {
      this.tone(60, 0.12, 'sine', 0.5 * danger);
      this.tone(52, 0.12, 'sine', 0.35 * danger, 52, 0.18);
      this.beat = 1.1 - danger * 0.6;
    }
    if (this.drip <= 0) {
      this.tone(1400 + Math.random() * 500, 0.09, 'sine', 0.06, 600);
      this.drip = 2 + Math.random() * 6;
    }
  }
}
