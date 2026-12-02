/* Procedural audio engine — no external assets. All sounds synthesised with Web Audio. */

export class AudioSystem {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  ambientGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private started = false;
  private volume = 0.8;
  private ambientNodes: AudioNode[] = [];
  private heartTimer: number | null = null;
  private creakTimer: number | null = null;
  private alarmNodes: AudioNode[] = [];
  private samples = new Map<string, AudioBuffer>();
  private samplesLoading = false;
  muted = false;

  init(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
      this.noiseBuf = this.makeNoise(ctx, 2.0);
      this.started = true;
      this.startAmbient();
      void this.loadSamples();
      void ctx.resume();
    } catch (err) {
      console.warn('Audio unavailable', err);
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.setVolume(this.volume);
  }

  private makeNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private noiseSource(loop = false): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = loop;
    return src;
  }

  private async loadSamples(): Promise<void> {
    if (this.samplesLoading || !this.ctx) return;
    this.samplesLoading = true;
    const groups: Array<{ prefix: string; count: number }> = [
      { prefix: 'footstep_concrete', count: 3 },
      { prefix: 'footstep_tile', count: 2 },
      { prefix: 'footstep_metal', count: 2 },
      { prefix: 'footstep_generic', count: 3 }
    ];
    const one: Record<string, string> = {
      door_open: 'door_open.ogg',
      door_close: 'door_close.ogg',
      door_creak: 'door_creak.ogg',
      metal_click: 'metal_click.ogg',
      metal_latch: 'metal_latch.ogg',
      swing: 'swing.ogg',
      hit: 'hit.ogg',
      impact_heavy: 'impact_heavy.ogg',
      pickup: 'pickup.ogg',
      glass: 'glass.ogg'
    };
    const jobs: Array<Promise<void>> = [];
    for (const group of groups) {
      for (let i = 1; i <= group.count; i++) {
        jobs.push(this.loadOne(`${group.prefix}_${i}`, `assets/audio/kenney/${group.prefix}_${i}.ogg`));
      }
    }
    for (const [key, file] of Object.entries(one)) {
      jobs.push(this.loadOne(key, `assets/audio/kenney/${file}`));
    }
    await Promise.all(jobs);
    this.samplesLoading = false;
  }

  private async loadOne(key: string, path: string): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const res = await fetch(path);
      if (!res.ok) return;
      const data = await res.arrayBuffer();
      const buffer = await new Promise<AudioBuffer | null>((resolve) => {
        ctx.decodeAudioData(data, (b) => resolve(b), () => resolve(null));
      });
      if (buffer) this.samples.set(key, buffer);
    } catch {
      /* sample unavailable — procedural fallback remains */
    }
  }

  private playSample(key: string, gain = 0.3, rate = 1): boolean {
    const ctx = this.ctx;
    const master = this.master;
    const buffer = this.samples.get(key);
    if (!ctx || !master || !buffer) return false;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    g.gain.value = Math.max(0.0001, gain);
    src.connect(g).connect(master);
    src.start();
    return true;
  }

  get sampleCount(): number {
    return this.samples.size;
  }

  private playRandom(prefix: string, count: number, gain: number, rate = 1): boolean {
    const start = Math.floor(Math.random() * count);
    for (let i = 0; i < count; i++) {
      const n = ((start + i) % count) + 1;
      if (this.samples.has(`${prefix}_${n}`)) return this.playSample(`${prefix}_${n}`, gain, rate);
    }
    return false;
  }

  private startAmbient(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const amb = ctx.createGain();
    amb.gain.value = 0.5;
    amb.connect(this.master);
    this.ambientGain = amb;

    // deep electrical hum
    const low = ctx.createOscillator();
    low.type = 'sine';
    low.frequency.value = 49;
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.045;
    low.connect(lowGain).connect(amb);
    low.start();

    const mid = ctx.createOscillator();
    mid.type = 'triangle';
    mid.frequency.value = 98;
    const midGain = ctx.createGain();
    midGain.gain.value = 0.012;
    mid.connect(midGain).connect(amb);
    mid.start();

    // ventilation hiss
    const n = this.noiseSource(true);
    if (n) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 0.6;
      const ng = ctx.createGain();
      ng.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain).connect(ng.gain);
      lfo.start();
      n.connect(bp).connect(ng).connect(amb);
      n.start();
      this.ambientNodes.push(n, lfo);
    }
    this.ambientNodes.push(low, mid);

    // occasional distant creaks
    this.creakTimer = window.setInterval(() => {
      if (!this.ctx || document.hidden) return;
      if (Math.random() < 0.28) this.creak();
    }, 14000);
  }

  stopAmbient(): void {
    for (const n of this.ambientNodes) {
      try {
        (n as OscillatorNode).stop?.();
        (n as AudioBufferSourceNode).stop?.();
      } catch { /* already stopped */ }
      try { n.disconnect(); } catch { /* noop */ }
    }
    this.ambientNodes = [];
    if (this.creakTimer) window.clearInterval(this.creakTimer);
    this.creakTimer = null;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slideTo?: number, delay = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, filterFreq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0): void {
    const src = this.noiseSource();
    if (!src || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterFreq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  footstep(surface: 'metal' | 'concrete' | 'tile' = 'concrete', run = false, vol = 1): void {
    const group = surface === 'metal' ? 'footstep_metal' : surface === 'tile' ? 'footstep_tile' : 'footstep_concrete';
    const count = surface === 'metal' || surface === 'tile' ? 2 : 3;
    if (this.playRandom(group, count, (run ? 0.46 : 0.3) * vol, 0.95 + Math.random() * 0.1)) return;
    const v = (run ? 0.11 : 0.07) * vol;
    const pitch = 0.9 + Math.random() * 0.2;
    if (surface === 'metal') {
      this.noise(0.09, 1900 * pitch, 2.2, v * 0.8, 'bandpass');
      this.tone((run ? 120 : 95) * pitch, 0.07, 'triangle', v * 0.35);
      if (Math.random() < 0.22) this.tone(2200 * pitch, 0.04, 'square', v * 0.08);
    } else if (surface === 'tile') {
      this.noise(0.08, 2600 * pitch, 1.4, v, 'highpass');
    } else {
      this.noise(0.1, 520 * pitch, 0.9, v, 'lowpass');
    }
  }

  doorCreak(): void {
    if (this.playSample('door_creak', 0.16, 0.9 + Math.random() * 0.2)) return;
    const f = 130 + Math.random() * 60;
    this.tone(f, 0.45, 'sawtooth', 0.012, f * 0.68);
    this.noise(0.35, 850, 1.6, 0.009);
  }

  door(open: boolean): void {
    if (this.playSample(open ? 'door_open' : 'door_close', 0.4)) return;
    if (open) {
      this.noise(0.25, 420, 1, 0.14);
      this.tone(85, 0.22, 'square', 0.03, 55);
      this.noise(0.5, 900, 0.7, 0.035, 'bandpass', 0.15);
    } else {
      this.tone(70, 0.2, 'square', 0.05, 42);
      this.noise(0.18, 260, 1, 0.12);
    }
  }

  locked(): void {
    this.tone(140, 0.09, 'square', 0.06);
    this.tone(110, 0.14, 'square', 0.05, undefined, 0.11);
  }

  keypadBeep(ok = false): void {
    this.tone(ok ? 940 : 720, 0.07, 'sine', 0.06);
    if (ok) this.tone(1240, 0.12, 'sine', 0.05, undefined, 0.09);
  }

  pickup(): void {
    if (this.playSample('pickup', 0.24)) return;
    this.tone(660, 0.08, 'sine', 0.05);
    this.tone(990, 0.14, 'sine', 0.045, undefined, 0.07);
  }

  denied(): void {
    this.tone(200, 0.16, 'sawtooth', 0.035, 140);
  }

  hurt(): void {
    if (this.playSample('impact_heavy', 0.34, 0.9 + Math.random() * 0.15)) return;
    this.noise(0.25, 220, 0.7, 0.22, 'lowpass');
    this.tone(65, 0.3, 'sine', 0.1, 40);
  }

  enemyAlert(): void {
    this.tone(420, 0.5, 'sawtooth', 0.05, 120);
    this.noise(0.35, 1200, 1.4, 0.06);
  }

  enemyGrowl(dist = 0): void {
    const v = Math.max(0.015, 0.1 - dist * 0.004);
    this.tone(70, 0.6, 'sawtooth', v, 45);
    this.noise(0.5, 300, 0.8, v * 0.6, 'lowpass');
  }

  enemyWindup(dist = 0): void {
    const v = Math.max(0.02, 0.12 - dist * 0.005);
    this.tone(140, 0.45, 'sawtooth', v * 0.6, 55);
    this.noise(0.35, 680, 1.2, v * 0.35);
  }

  enemySwing(): void {
    if (this.playSample('swing', 0.42, 0.92 + Math.random() * 0.16)) return;
    this.noise(0.18, 1500, 0.7, 0.08, 'bandpass');
    this.tone(95, 0.22, 'square', 0.045, 40);
  }

  alarm(duration = 4): void {
    if (!this.ctx || !this.master) return;
    this.stopAlarm();
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 320;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 1.6;
    const lg = ctx.createGain();
    lg.gain.value = 120;
    lfo.connect(lg).connect(o.frequency);
    g.gain.value = 0.022;
    o.connect(g).connect(this.master);
    o.start();
    lfo.start();
    this.alarmNodes = [o, lfo, g];
    window.setTimeout(() => this.stopAlarm(), duration * 1000);
  }

  stopAlarm(): void {
    for (const n of this.alarmNodes) {
      try { (n as OscillatorNode).stop?.(); } catch { /* noop */ }
      try { n.disconnect(); } catch { /* noop */ }
    }
    this.alarmNodes = [];
  }

  radioStatic(dur = 1.2): void {
    this.noise(dur, 1800, 0.7, 0.05, 'bandpass');
    this.tone(300, dur, 'triangle', 0.012, 260);
  }

  radioBeep(): void {
    this.tone(1250, 0.06, 'sine', 0.045);
    this.tone(880, 0.1, 'sine', 0.04, undefined, 0.1);
  }

  uiClick(): void {
    if (this.playSample('metal_click', 0.08, 1.05)) return;
    this.tone(520, 0.04, 'square', 0.02);
  }

  uiHover(): void {
    this.tone(760, 0.025, 'sine', 0.012);
  }

  powerOn(): void {
    this.tone(55, 1.2, 'sawtooth', 0.04, 110);
    this.noise(0.9, 600, 0.8, 0.06, 'lowpass');
    this.tone(880, 0.1, 'sine', 0.03, undefined, 1.1);
  }

  powerDown(): void {
    this.tone(120, 1.1, 'sawtooth', 0.04, 35);
    this.noise(1.2, 400, 0.6, 0.05, 'lowpass');
  }

  heartbeat(): void {
    this.tone(52, 0.16, 'sine', 0.16, 38);
    this.tone(48, 0.14, 'sine', 0.12, 34, 0.22);
  }

  cameraSwitch(): void {
    this.noise(0.12, 2600, 0.8, 0.03, 'highpass');
    this.tone(1200, 0.03, 'square', 0.02);
  }

  spark(): void {
    this.noise(0.18, 3200, 0.6, 0.07, 'highpass');
    this.tone(1800, 0.05, 'square', 0.03, 600);
  }

  creak(): void {
    const f = 80 + Math.random() * 120;
    this.tone(f, 1.6, 'sawtooth', 0.012, f * 0.6);
    this.noise(1.2, 700, 1.6, 0.008);
  }

  success(): void {
    this.tone(520, 0.12, 'sine', 0.05);
    this.tone(660, 0.12, 'sine', 0.05, undefined, 0.1);
    this.tone(880, 0.24, 'sine', 0.05, undefined, 0.2);
  }

  death(): void {
    this.stopAlarm();
    this.tone(180, 2.2, 'sawtooth', 0.07, 30);
    this.noise(2.0, 300, 0.5, 0.1, 'lowpass');
  }

  sleepFade(): void {
    this.tone(220, 2.5, 'sine', 0.025, 110);
    this.noise(2.5, 240, 0.5, 0.02, 'lowpass');
  }

  startHeartbeatIfLow(low: boolean): void {
    if (low && this.heartTimer === null) {
      this.heartbeat();
      this.heartTimer = window.setInterval(() => this.heartbeat(), 1050);
    } else if (!low && this.heartTimer !== null) {
      window.clearInterval(this.heartTimer);
      this.heartTimer = null;
    }
  }
}

export const audio = new AudioSystem();
