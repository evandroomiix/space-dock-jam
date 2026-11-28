class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    endFreq?: number,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    }

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  playLaunch() {
    this.playTone(240, 0.18, 'triangle', 0.14, 580);
  }

  playBlocked() {
    this.playTone(130, 0.12, 'sawtooth', 0.08, 85);
  }

  playBoard() {
    this.playTone(520, 0.08, 'sine', 0.08, 680);
  }

  playDepart() {
    this.playTone(440, 0.12, 'triangle', 0.12, 660, 0);
    this.playTone(660, 0.18, 'triangle', 0.12, 990, 0.08);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.14, undefined, idx * 0.09);
    });
  }

  playLose() {
    this.playTone(300, 0.2, 'sawtooth', 0.1, 200, 0);
    this.playTone(200, 0.3, 'sawtooth', 0.1, 110, 0.18);
  }
}

export const sfx = new SoundEffects();
