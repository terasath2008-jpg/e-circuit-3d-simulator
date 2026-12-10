class LabSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;

  private buzzerOsc: OscillatorNode | null = null;
  private buzzerGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (mute) {
      this.silenceLoops();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public silenceLoops() {
    if (this.motorGain && this.ctx) {
      this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (this.buzzerGain && this.ctx) {
      this.buzzerGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public playSwitchClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playWireSnap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playShortSpark() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 1.8);
      data[i] = (Math.random() * 2 - 1) * env * (i % 90 < 35 ? 1 : 0.35);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(1.5, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playBurnPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    this.playShortSpark();
  }

  public playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public updateContinuous(maxRpm: number, buzzerVoltage: number, isPlaying: boolean) {
    if (!isPlaying || this.muted || !this.ctx || this.ctx.state !== 'running') {
      this.silenceLoops();
      return;
    }
    const now = this.ctx.currentTime;

    // Motor / Fan Hum
    if (maxRpm > 50) {
      if (!this.motorOsc || !this.motorGain) {
        this.motorOsc = this.ctx.createOscillator();
        this.motorGain = this.ctx.createGain();
        this.motorOsc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        this.motorGain.gain.value = 0;
        this.motorOsc.connect(filter);
        filter.connect(this.motorGain);
        this.motorGain.connect(this.ctx.destination);
        this.motorOsc.start();
      }
      const freq = Math.min(220, 48 + maxRpm * 0.035);
      this.motorOsc.frequency.setTargetAtTime(freq, now, 0.08);
      this.motorGain.gain.setTargetAtTime(Math.min(0.055, maxRpm * 0.00003), now, 0.08);
    } else if (this.motorGain) {
      this.motorGain.gain.setTargetAtTime(0, now, 0.06);
    }

    // Buzzer Tone
    if (buzzerVoltage > 0.6) {
      if (!this.buzzerOsc || !this.buzzerGain) {
        this.buzzerOsc = this.ctx.createOscillator();
        this.buzzerGain = this.ctx.createGain();
        this.buzzerOsc.type = 'square';
        this.buzzerGain.gain.value = 0;
        this.buzzerOsc.connect(this.buzzerGain);
        this.buzzerGain.connect(this.ctx.destination);
        this.buzzerOsc.start();
      }
      const freq = Math.min(1800, 320 + buzzerVoltage * 45);
      this.buzzerOsc.frequency.setTargetAtTime(freq, now, 0.05);
      this.buzzerGain.gain.setTargetAtTime(0.045, now, 0.04);
    } else if (this.buzzerGain) {
      this.buzzerGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }
}

export const soundEngine = new LabSoundEngine();
