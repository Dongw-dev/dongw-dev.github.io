export class Audio {
  private ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  muted = false;

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }

  resume() {
    const c = this.ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain) this.masterGain.gain.value = m ? 0 : 0.5;
  }

  private beep(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.3, sweepTo?: number) {
    const c = this.ensure(); if (!c || !this.masterGain) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (sweepTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), c.currentTime + dur);
    }
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(g).connect(this.masterGain);
    osc.start();
    osc.stop(c.currentTime + dur + 0.02);
  }

  private noise(dur: number, vol = 0.3, filterFreq = 1200) {
    const c = this.ensure(); if (!c || !this.masterGain) return;
    const bufSize = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    src.connect(filt).connect(g).connect(this.masterGain);
    src.start();
    src.stop(c.currentTime + dur + 0.02);
  }

  shoot(kind: 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper') {
    const cfg: Record<string, [number, number, OscillatorType, number, number?, number?]> = {
      pistol: [700, 0.08, 'square', 0.35, 220, 900],
      smg: [520, 0.06, 'square', 0.28, 180, 1100],
      rifle: [620, 0.10, 'sawtooth', 0.40, 140, 1600],
      shotgun: [180, 0.18, 'triangle', 0.45, 60, 800],
      sniper: [320, 0.22, 'sawtooth', 0.55, 80, 2200],
    };
    const [f, d, t, v, s, nf] = cfg[kind];
    this.beep(f, d, t, v, s);
    this.noise(d * 0.6, v * 0.8, nf!);
  }

  hit() {
    this.beep(260, 0.05, 'square', 0.25, 120);
  }

  bodyHit() {
    this.noise(0.08, 0.3, 800);
    this.beep(180, 0.06, 'triangle', 0.15, 80);
  }

  reload() {
    this.beep(380, 0.08, 'square', 0.2);
    setTimeout(() => this.beep(280, 0.06, 'square', 0.18), 120);
  }

  empty() {
    this.beep(1200, 0.03, 'square', 0.18);
  }

  pickup() {
    this.beep(760, 0.08, 'triangle', 0.25, 1200);
  }

  lootOpen() {
    this.beep(520, 0.12, 'sine', 0.2, 320);
  }

  death() {
    this.beep(220, 0.6, 'sawtooth', 0.35, 60);
  }

  extractionStart() {
    this.beep(880, 0.12, 'sine', 0.25);
    setTimeout(() => this.beep(1320, 0.15, 'sine', 0.25), 120);
  }

  extractionDone() {
    this.beep(660, 0.1, 'sine', 0.3);
    setTimeout(() => this.beep(880, 0.1, 'sine', 0.3), 100);
    setTimeout(() => this.beep(1320, 0.2, 'sine', 0.3), 200);
  }

  enemyAlert() {
    this.beep(440, 0.18, 'square', 0.15, 330);
  }

  footstep() {
    this.noise(0.04, 0.08, 400);
  }
}
