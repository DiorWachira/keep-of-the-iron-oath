// Zero-dependency Web Audio synthesiser: storm, rain, torch crackle, crypt
// drips, steel foley with inharmonic bell ring, chain winches, footsteps on
// stone, water and wood, and a reactive boss choir with drums.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class MedievalAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    this.musicState = 'none';
    this.env = { outdoor: 1, crypt: 0, sanctum: 0 };
    this.crackleTimer = 0;
    this.dripTimer = 0;
    this.nearFire = 0;
  }

  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.amb = ctx.createGain(); this.amb.gain.value = 0.55; this.amb.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0.42; this.music.connect(this.master);
    // Stone-hall reverb from a generated impulse response.
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.8, 2.4);
    this.wet = ctx.createGain(); this.wet.gain.value = 0.35;
    this.reverb.connect(this.wet).connect(this.master);
    this.send = ctx.createGain(); this.send.gain.value = 1; this.send.connect(this.reverb);
    this.white = this.noiseBuffer('white');
    this.brown = this.noiseBuffer('brown');
    this.startAmbience();
    this.ready = true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
  }

  impulse(seconds, decay) {
    const ctx = this.ctx, rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Sparse early reflections, then a dense tail.
        const early = i < rate * 0.08 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 0.8 : 0;
        d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.55) + early;
      }
    }
    return buf;
  }

  noiseBuffer(kind) {
    const ctx = this.ctx, len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return buf;
  }

  // ---------------------------------------------------------------- primitives
  noise({ dur = 0.2, type = 'bandpass', freq = 1000, q = 1, gain = 0.5, attack = 0.002, decay = null, freqEnd = null, dest = this.sfx, send = 0, brown = false, when = 0, pan = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = brown ? this.brown : this.white;
    src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (decay ?? dur));
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    src.connect(f).connect(g);
    node.connect(dest);
    if (send) { const s = ctx.createGain(); s.gain.value = send; node.connect(s).connect(this.send); }
    src.start(t, Math.random() * 1.5);
    src.stop(t + (decay ?? dur) + 0.05);
  }

  tone({ freq = 440, type = 'sine', dur = 0.5, gain = 0.3, attack = 0.003, freqEnd = null, dest = this.sfx, send = 0, when = 0, pan = 0, detune = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    o.connect(g); node.connect(dest);
    if (send) { const s = ctx.createGain(); s.gain.value = send; node.connect(s).connect(this.send); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** Inharmonic partials for struck steel (a bell-like ring). */
  ring(base, partials, { dur = 1.4, gain = 0.25, send = 0.5, pan = 0, when = 0 } = {}) {
    partials.forEach(([ratio, amp, d], i) => this.tone({ freq: base * ratio * (1 + (Math.random() - 0.5) * 0.004), dur: dur * d, gain: gain * amp, send, pan, when, attack: 0.001 + i * 0.0005 }));
  }

  // ---------------------------------------------------------------- ambience
  startAmbience() {
    const ctx = this.ctx;
    const loop = (buf, type, freq, q, gain) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      s.connect(f).connect(g).connect(this.amb);
      s.start();
      return { s, f, g };
    };
    this.wind = loop(this.brown, 'bandpass', 420, 0.7, 0.5);
    this.windHi = loop(this.white, 'bandpass', 1400, 4, 0.03);
    this.rain = loop(this.white, 'highpass', 2600, 0.5, 0.06);
    this.rainLow = loop(this.brown, 'lowpass', 900, 0.5, 0.18);
    this.roomTone = loop(this.brown, 'lowpass', 160, 0.7, 0.0);
  }

  /** Per-frame update: storm gusts, environment blend, crackles, drips, music. */
  tick(dt, { gust = 0, outdoor = 1, crypt = 0, nearFire = 0, time = 0 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const inside = 1 - outdoor;
    this.wind.g.gain.setTargetAtTime((0.25 + gust * 0.6) * (0.25 + outdoor * 0.75), t, 0.3);
    this.wind.f.frequency.setTargetAtTime(300 + gust * 500 + Math.sin(time * 0.7) * 60, t, 0.4);
    this.windHi.g.gain.setTargetAtTime((0.01 + gust * 0.06) * outdoor, t, 0.3);
    this.windHi.f.frequency.setTargetAtTime(1100 + Math.sin(time * 1.3) * 400 + gust * 600, t, 0.2);
    this.rain.g.gain.setTargetAtTime(0.07 * outdoor + 0.008 * inside, t, 0.4);
    this.rainLow.g.gain.setTargetAtTime(0.16 * outdoor + 0.05 * inside, t, 0.4);
    this.rainLow.f.frequency.setTargetAtTime(outdoor > 0.5 ? 900 : 260, t, 0.5);
    this.roomTone.g.gain.setTargetAtTime(0.12 * inside, t, 0.5);
    this.wet.gain.setTargetAtTime(0.18 + inside * 0.35 + crypt * 0.2, t, 0.5);
    // Torch crackle density follows how many flames are near the player.
    this.crackleTimer -= dt;
    if (nearFire > 0.05 && this.crackleTimer <= 0) {
      this.crackleTimer = 0.03 + Math.random() * 0.25 / (0.3 + nearFire);
      const pan = (Math.random() - 0.5) * 0.8;
      this.noise({ dur: 0.02 + Math.random() * 0.03, type: 'bandpass', freq: 1800 + Math.random() * 3500, q: 2, gain: 0.03 + nearFire * 0.07 * Math.random(), dest: this.amb, pan });
      if (Math.random() < 0.08) this.noise({ dur: 0.25, type: 'lowpass', freq: 500, q: 0.5, gain: 0.04 * nearFire, dest: this.amb, attack: 0.05 });
    }
    // Crypt drips.
    if (crypt > 0.5) {
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = 0.6 + Math.random() * 2.2;
        const f = 900 + Math.random() * 1400;
        this.tone({ freq: f, freqEnd: f * 1.9, dur: 0.09, gain: 0.05, dest: this.amb, send: 0.9, pan: (Math.random() - 0.5) });
      }
    }
    this.scheduleMusic();
  }

  // ---------------------------------------------------------------- sfx
  parry(pan = 0) {
    this.noise({ dur: 0.05, type: 'highpass', freq: 3000, q: 0.7, gain: 0.7, pan, send: 0.3 });
    this.ring(520, [[1, 1, 1], [2.37, 0.6, 0.8], [3.96, 0.45, 0.6], [5.41, 0.3, 0.45], [7.1, 0.2, 0.3], [0.5, 0.35, 0.7]], { dur: 1.9, gain: 0.22, send: 0.7, pan });
    this.tone({ freq: 140, freqEnd: 60, dur: 0.18, gain: 0.4, pan });
    // Resonant harmonic bell under the clang.
    this.ring(1046.5, [[1, 1, 1], [2, 0.45, 0.8], [3.01, 0.25, 0.6], [4.2, 0.12, 0.4]], { dur: 2.4, gain: 0.09, send: 0.9, pan });
  }
  block(pan = 0) {
    this.noise({ dur: 0.12, type: 'lowpass', freq: 1600, q: 0.8, gain: 0.55, pan, send: 0.2 });
    this.ring(330, [[1, 1, 0.5], [2.71, 0.5, 0.35]], { dur: 0.5, gain: 0.14, send: 0.3, pan });
    this.tone({ freq: 110, freqEnd: 55, dur: 0.15, gain: 0.35, pan });
  }
  hitMetal(pan = 0, heavy = false) {
    this.noise({ dur: 0.08, type: 'bandpass', freq: 2600, q: 1.2, gain: heavy ? 0.6 : 0.45, pan, send: 0.25 });
    this.ring(heavy ? 240 : 380, [[1, 1, 0.4], [2.9, 0.6, 0.3], [4.4, 0.4, 0.2]], { dur: 0.7, gain: 0.16, send: 0.35, pan });
    this.tone({ freq: heavy ? 90 : 130, freqEnd: 50, dur: 0.14, gain: 0.32, pan });
  }
  hitSpectral(pan = 0) {
    this.tone({ freq: 1200, freqEnd: 300, dur: 0.35, gain: 0.12, type: 'triangle', send: 0.7, pan });
    this.noise({ dur: 0.2, type: 'highpass', freq: 4000, gain: 0.12, pan, send: 0.5 });
  }
  hurt() {
    this.tone({ freq: 160, freqEnd: 55, dur: 0.25, gain: 0.5 });
    this.noise({ dur: 0.2, type: 'lowpass', freq: 900, q: 0.7, gain: 0.5, send: 0.2 });
    this.ring(300, [[1, 0.7, 0.4], [2.6, 0.4, 0.3]], { dur: 0.4, gain: 0.1, send: 0.2 });
  }
  /** Blade whoosh: pitch and brightness follow the swing's speed, with a little random variation. */
  swing({ heavy = false, flame = false, speed = 1 } = {}) {
    const v = Math.max(0.6, Math.min(2.2, speed)) * (0.92 + Math.random() * 0.16);
    const f0 = (heavy ? 380 : 620) * v, f1 = (heavy ? 1700 : 2700) * v;
    const dur = (heavy ? 0.3 : 0.18) / Math.sqrt(v);
    this.noise({ dur, type: 'bandpass', freq: f0, freqEnd: f1, q: 1.6, gain: (heavy ? 0.32 : 0.22) * Math.min(1.3, v), attack: dur * 0.35, send: 0.12 });
    this.noise({ dur: dur * 0.8, type: 'highpass', freq: 3500 * v, gain: 0.05, attack: dur * 0.4 });
    if (flame) this.noise({ dur: 0.5, type: 'lowpass', freq: 300, freqEnd: 1600, q: 0.6, gain: 0.35, attack: 0.05, send: 0.3 });
  }
  /** Armour and flesh under the blade: a low body thud under the steel. */
  impactThud(heavy = false, pan = 0) {
    this.tone({ freq: heavy ? 72 : 96, freqEnd: 40, dur: heavy ? 0.32 : 0.2, gain: heavy ? 0.55 : 0.38, pan });
    this.noise({ dur: 0.12, type: 'lowpass', freq: heavy ? 700 : 1000, q: 0.7, gain: heavy ? 0.4 : 0.28, pan, send: 0.2 });
  }
  shieldBash() {
    this.noise({ dur: 0.14, type: 'bandpass', freq: 380, freqEnd: 900, q: 1.2, gain: 0.2, attack: 0.03 });
    this.ring(900, [[1, 1, 0.25], [2.4, 0.5, 0.2]], { dur: 0.18, gain: 0.03 });
  }
  chargeStart() {
    this.noise({ dur: 0.9, type: 'bandpass', freq: 200, freqEnd: 900, q: 4, gain: 0.12, attack: 0.5, send: 0.3 });
  }
  chargeFull() {
    this.ring(1400, [[1, 1, 1], [2.01, 0.5, 0.7], [3.02, 0.3, 0.5]], { dur: 0.9, gain: 0.07, send: 0.7 });
  }
  step(surface = 'stone', loud = 1, pan = 0) {
    if (surface === 'water') {
      this.noise({ dur: 0.16, type: 'bandpass', freq: 900 + Math.random() * 500, q: 1.1, gain: 0.16 * loud, pan, send: 0.4 });
      this.tone({ freq: 300 + Math.random() * 200, freqEnd: 700, dur: 0.06, gain: 0.03 * loud, when: 0.03, pan });
    } else if (surface === 'wood') {
      this.tone({ freq: 190 + Math.random() * 30, freqEnd: 120, dur: 0.09, gain: 0.18 * loud, pan, send: 0.2 });
      this.noise({ dur: 0.05, type: 'bandpass', freq: 1200, q: 1, gain: 0.07 * loud, pan });
    } else {
      this.noise({ dur: 0.06, type: 'lowpass', freq: 1300 + Math.random() * 400, q: 0.7, gain: 0.12 * loud, pan, send: 0.2 });
      this.tone({ freq: 85, freqEnd: 50, dur: 0.07, gain: 0.12 * loud, pan });
      // Plate armour jingle.
      if (loud > 0.6 && Math.random() < 0.5) this.ring(1800 + Math.random() * 600, [[1, 1, 0.3], [1.7, 0.6, 0.2]], { dur: 0.12, gain: 0.015, send: 0.1, pan });
    }
  }
  heavyStep(pan = 0) {
    this.tone({ freq: 70, freqEnd: 38, dur: 0.22, gain: 0.32, pan, send: 0.3 });
    this.noise({ dur: 0.1, type: 'lowpass', freq: 700, gain: 0.18, pan });
    this.ring(900, [[1, 0.6, 0.2], [2.3, 0.3, 0.15]], { dur: 0.2, gain: 0.03, pan });
  }
  dodge() {
    this.noise({ dur: 0.3, type: 'bandpass', freq: 500, freqEnd: 1500, q: 0.8, gain: 0.18, attack: 0.04 });
    // Plate armour clanking through the roll: take-off, shoulder on stone, recovery.
    for (const [w, g] of [[0.02, 0.6], [0.26, 1], [0.5, 0.7]]) {
      this.ring(700 + Math.random() * 400, [[1, 1, 0.35], [2.7, 0.6, 0.25], [4.1, 0.3, 0.2]], { dur: 0.25, gain: 0.05 * g, when: w });
      this.noise({ dur: 0.06, type: 'bandpass', freq: 2200, q: 1.5, gain: 0.08 * g, when: w });
      this.tone({ freq: 90, freqEnd: 50, dur: 0.1, gain: 0.15 * g, when: w + 0.01 });
    }
  }
  ignite(big = false) {
    this.noise({ dur: big ? 1.4 : 0.9, type: 'lowpass', freq: 200, freqEnd: big ? 3000 : 2200, q: 0.8, gain: big ? 0.5 : 0.35, attack: 0.08, send: 0.4 });
    for (let i = 0; i < 12; i++) this.noise({ dur: 0.03, type: 'bandpass', freq: 2000 + Math.random() * 3000, q: 2, gain: 0.1, when: 0.2 + Math.random() * 0.9 });
  }
  winch(seconds = 3.6) {
    const clicks = Math.floor(seconds * 11);
    for (let i = 0; i < clicks; i++) {
      this.noise({ dur: 0.025, type: 'bandpass', freq: 1800 + (i % 2) * 400, q: 3, gain: 0.12, when: i / 11, send: 0.3 });
      if (i % 3 === 0) this.ring(1400 + Math.random() * 500, [[1, 1, 0.3], [2.2, 0.5, 0.2]], { dur: 0.15, gain: 0.03, when: i / 11 });
    }
    this.tone({ freq: 46, type: 'sawtooth', dur: seconds, gain: 0.05, attack: 0.3, send: 0.2 });
    this.noise({ dur: seconds, type: 'lowpass', freq: 220, gain: 0.12, attack: 0.3, brown: true, send: 0.3 });
    this.gateThud(seconds);
  }
  gateThud(when = 0) {
    this.tone({ freq: 60, freqEnd: 30, dur: 0.6, gain: 0.55, when, send: 0.6 });
    this.noise({ dur: 0.5, type: 'lowpass', freq: 500, gain: 0.4, when, brown: true, send: 0.6 });
  }
  door() {
    this.noise({ dur: 1.6, type: 'bandpass', freq: 300, freqEnd: 180, q: 6, gain: 0.25, attack: 0.2, send: 0.5 });
    this.tone({ freq: 190, freqEnd: 140, type: 'sawtooth', dur: 1.2, gain: 0.03, attack: 0.3, send: 0.4 });
    this.gateThud(1.6);
  }
  lock() { this.ring(800, [[1, 1, 0.3], [2.6, 0.5, 0.2]], { dur: 0.3, gain: 0.12 }); this.noise({ dur: 0.06, type: 'bandpass', freq: 2500, gain: 0.2, when: 0.12 }); }
  bridge() {
    this.tone({ freq: 55, freqEnd: 28, dur: 0.9, gain: 0.6, send: 0.5 });
    this.noise({ dur: 0.8, type: 'lowpass', freq: 600, gain: 0.5, brown: true, send: 0.5 });
    for (let i = 0; i < 8; i++) this.tone({ freq: 150 + Math.random() * 80, freqEnd: 90, dur: 0.1, gain: 0.08, when: 0.05 + i * 0.04 });
  }
  thunder(intensity = 1) {
    const near = intensity > 0.7;
    if (near) this.noise({ dur: 0.35, type: 'highpass', freq: 1500, gain: 0.25 * intensity, dest: this.amb });
    this.noise({ dur: 4.5, type: 'lowpass', freq: 380, freqEnd: 90, q: 0.8, gain: 0.7 * intensity, attack: near ? 0.02 : 0.35, decay: 4.5, brown: true, dest: this.amb, send: 0.5 });
    this.noise({ dur: 2.5, type: 'lowpass', freq: 160, gain: 0.5 * intensity, attack: 0.5, brown: true, dest: this.amb, when: 0.4 });
  }
  key() { [0, 4, 7, 12, 16].forEach((s, i) => this.tone({ freq: NOTE(76 + s), dur: 1.0, gain: 0.08, when: i * 0.07, send: 0.8 })); }
  drink() { for (let i = 0; i < 3; i++) this.tone({ freq: 180, freqEnd: 90, dur: 0.1, gain: 0.15, when: i * 0.18 }); this.tone({ freq: NOTE(69), dur: 1.0, gain: 0.05, when: 0.5, send: 0.6, type: 'triangle' }); }
  shrine() {
    [50, 57, 62, 65, 69].forEach((n, i) => this.tone({ freq: NOTE(n), type: 'triangle', dur: 3.0, gain: 0.06, attack: 0.6, when: i * 0.05, send: 0.9 }));
    this.ignite(false);
  }
  runeRight(step) { this.ring(NOTE(62 + step * 5), [[1, 1, 1], [2, 0.4, 0.6], [3.01, 0.25, 0.4]], { dur: 1.6, gain: 0.12, send: 0.8 }); this.ignite(false); }
  runeWrong() {
    this.noise({ dur: 1.0, type: 'highpass', freq: 2500, freqEnd: 600, gain: 0.3, attack: 0.02, send: 0.4 });
    this.tone({ freq: NOTE(38), type: 'sawtooth', dur: 1.0, gain: 0.08, send: 0.5 });
    this.tone({ freq: NOTE(39), type: 'sawtooth', dur: 1.0, gain: 0.08, send: 0.5 });
  }
  solved() { [62, 66, 69, 74].forEach((n, i) => this.tone({ freq: NOTE(n), type: 'triangle', dur: 2.2, gain: 0.08, when: i * 0.12, send: 0.9 })); }
  death() {
    this.ring(NOTE(38), [[1, 1, 1], [2.76, 0.5, 0.7], [5.4, 0.3, 0.4]], { dur: 5, gain: 0.3, send: 1 });
    this.tone({ freq: NOTE(26), type: 'sawtooth', dur: 4, gain: 0.08, attack: 0.5, send: 0.5 });
  }
  bossRoar() {
    this.tone({ freq: 70, freqEnd: 52, type: 'sawtooth', dur: 2.2, gain: 0.18, attack: 0.15, send: 0.7 });
    this.tone({ freq: 104, freqEnd: 70, type: 'sawtooth', dur: 2.0, gain: 0.1, attack: 0.2, send: 0.7, detune: 12 });
    this.noise({ dur: 2.2, type: 'bandpass', freq: 600, freqEnd: 300, q: 2, gain: 0.25, attack: 0.15, send: 0.7 });
  }
  bossSwing(heavy) { this.noise({ dur: 0.4, type: 'bandpass', freq: 250, freqEnd: 1200, q: 1.2, gain: heavy ? 0.45 : 0.35, attack: 0.06, send: 0.3 }); }
  shockwave() {
    this.tone({ freq: 48, freqEnd: 24, dur: 1.2, gain: 0.8, send: 0.7 });
    this.noise({ dur: 1.0, type: 'lowpass', freq: 1200, freqEnd: 120, gain: 0.55, brown: true, send: 0.6 });
    this.tone({ freq: 900, freqEnd: 120, type: 'triangle', dur: 0.8, gain: 0.08, send: 0.8 });
  }
  pillar() {
    this.noise({ dur: 2.0, type: 'lowpass', freq: 600, freqEnd: 120, gain: 0.6, brown: true, send: 0.7 });
    for (let i = 0; i < 10; i++) this.tone({ freq: 90 + Math.random() * 80, freqEnd: 40, dur: 0.15, gain: 0.15, when: 0.2 + Math.random() * 1.2, send: 0.4 });
  }
  boltCast(pan = 0) { this.tone({ freq: 300, freqEnd: 900, type: 'triangle', dur: 0.5, gain: 0.06, send: 0.8, pan }); }
  boltReflect() { this.parry(); this.tone({ freq: 700, freqEnd: 1800, dur: 0.3, gain: 0.08, send: 0.7 }); }
  lockOn() { this.tone({ freq: 1400, dur: 0.06, gain: 0.04 }); this.tone({ freq: 2100, dur: 0.08, gain: 0.03, when: 0.04 }); }
  telegraph() { this.ring(2600, [[1, 1, 0.5], [1.5, 0.5, 0.4]], { dur: 0.35, gain: 0.05, send: 0.6 }); }
  crit() {
    this.parry();
    this.tone({ freq: 60, freqEnd: 30, dur: 0.8, gain: 0.6, send: 0.5 });
    this.noise({ dur: 0.4, type: 'lowpass', freq: 800, gain: 0.5, send: 0.4 });
  }
  posture() { this.ring(260, [[1, 1, 1], [2.4, 0.6, 0.7], [3.9, 0.4, 0.5]], { dur: 1.8, gain: 0.2, send: 0.8 }); this.tone({ freq: 80, freqEnd: 40, dur: 0.5, gain: 0.5 }); }
  enemyDeath(kind) {
    if (kind === 'wraith') { this.tone({ freq: 900, freqEnd: 120, type: 'triangle', dur: 1.2, gain: 0.12, send: 0.9 }); this.noise({ dur: 1.0, type: 'highpass', freq: 3000, freqEnd: 500, gain: 0.15, send: 0.7 }); }
    else { for (let i = 0; i < 6; i++) this.ring(600 + Math.random() * 900, [[1, 1, 0.4], [2.6, 0.5, 0.3]], { dur: 0.5, gain: 0.06, when: i * 0.12 }); this.gateThud(0.7); }
  }
  ui() { this.tone({ freq: 880, dur: 0.05, gain: 0.03 }); }
  victory() {
    const seq = [[50, 57, 62, 66], [55, 59, 62, 67], [57, 61, 64, 69], [62, 66, 69, 74]];
    seq.forEach((ch, i) => ch.forEach((n) => this.tone({ freq: NOTE(n), type: 'triangle', dur: 2.4, gain: 0.07, attack: 0.15, when: i * 0.9, send: 0.9, dest: this.music })));
    this.ring(NOTE(50), [[1, 1, 1], [2.76, 0.5, 0.7], [5.4, 0.3, 0.4]], { dur: 5, gain: 0.25, send: 1, when: 2.7 });
  }

  // ---------------------------------------------------------------- music
  setMusic(state) {
    if (!this.ctx || state === this.musicState) return;
    this.musicState = state;
    const t = this.ctx.currentTime;
    if (!this.drone) {
      this.drone = [0, 7].map((d) => {
        const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(38 + (d === 7 ? 7 : 0)); o.detune.value = d;
        const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
        const g = this.ctx.createGain(); g.gain.value = 0;
        o.connect(f).connect(g).connect(this.music); o.start();
        return { o, f, g };
      });
    }
    const on = state === 'boss1' || state === 'boss2';
    for (const d of this.drone) {
      d.g.gain.setTargetAtTime(on ? (state === 'boss2' ? 0.07 : 0.05) : 0, t, 0.8);
      d.f.frequency.setTargetAtTime(state === 'boss2' ? 520 : 260, t, 1.0);
    }
    if (on) { this.nextBeat = Math.max(this.nextBeat || 0, t + 0.1); this.beat = this.beat || 0; }
  }

  scheduleMusic() {
    const s = this.musicState;
    if (s !== 'boss1' && s !== 'boss2') return;
    const ctx = this.ctx;
    const bpm = s === 'boss2' ? 96 : 68;
    const spb = 60 / bpm / 2; // eighth notes
    const chords = [[50, 53, 57, 62], [46, 50, 53, 58], [48, 52, 55, 60], [45, 52, 57, 61]];
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const when = this.nextBeat - ctx.currentTime;
      const b = this.beat;
      const bar = Math.floor(b / 8);
      // Choir chord every bar (two in phase two).
      if (b % 8 === 0 || (s === 'boss2' && b % 8 === 4)) {
        const ch = chords[bar % 4];
        const lift = s === 'boss2' ? 12 : 0;
        ch.forEach((n, i) => this.choir(NOTE(n + (i === 3 ? lift : 0)), spb * (s === 'boss2' ? 4 : 8), when, i));
      }
      // Drums.
      const pattern = s === 'boss2' ? [1, 0, 0.5, 0, 1, 0.4, 0.7, 0.5] : [1, 0, 0, 0, 0.7, 0, 0, 0];
      const v = pattern[b % 8];
      if (v > 0) {
        this.tone({ freq: 62, freqEnd: 36, dur: 0.5, gain: 0.35 * v, when, dest: this.music, send: 0.5 });
        this.noise({ dur: 0.18, type: 'lowpass', freq: 400, gain: 0.18 * v, when, dest: this.music, brown: true, send: 0.4 });
      }
      if (s === 'boss2' && b % 4 === 2) this.ring(1200, [[1, 1, 0.3], [2.76, 0.5, 0.2]], { dur: 0.35, gain: 0.04, when, send: 0.6 });
      this.beat++;
      this.nextBeat += spb;
    }
  }

  choir(freq, dur, when, voice) {
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = (voice - 1.5) * 6;
    const vib = ctx.createOscillator(); vib.frequency.value = 5 + voice * 0.3;
    const vg = ctx.createGain(); vg.gain.value = 4; vib.connect(vg).connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + Math.min(1.2, dur * 0.4));
    g.gain.setTargetAtTime(0.0001, t + dur * 0.75, dur * 0.2);
    // "Ah" formants.
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 730; f1.Q.value = 7;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1090; f2.Q.value = 9;
    const mix = ctx.createGain(); mix.gain.value = 1.4;
    o.connect(f1).connect(mix); o.connect(f2).connect(mix);
    mix.connect(g).connect(this.music);
    const s = ctx.createGain(); s.gain.value = 0.8; g.connect(s).connect(this.send);
    o.start(t); vib.start(t); o.stop(t + dur + 1.5); vib.stop(t + dur + 1.5);
  }
}
