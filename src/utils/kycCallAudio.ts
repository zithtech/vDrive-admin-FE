// Lightweight Web Audio ringtone & ringback generator with zero external audio asset dependencies

type ToneMode = "incoming" | "ringback";

class KycCallAudioController {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private mode: ToneMode | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playPulse(mode: ToneMode) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);

      if (mode === "incoming") {
        // Two-note pleasant alert chime for incoming driver Video KYC request
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.setValueAtTime(880, now + 0.16); // A5
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.66);
      } else {
        // Subtle dual-tone phone ringback pulse for Admin -> Driver outbound ringing
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(480, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        osc1.connect(gain);
        osc2.connect(gain);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.92);
        osc2.stop(now + 0.92);
      }
    } catch {
      // Autoplay blocked before user gesture
    }
  }

  start(mode: ToneMode) {
    if (this.mode === mode && this.timer !== null) return;
    this.stop();
    this.mode = mode;
    this.playPulse(mode);
    const intervalMs = mode === "incoming" ? 2600 : 3200;
    this.timer = window.setInterval(() => {
      this.playPulse(mode);
    }, intervalMs);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** True while a tone is looping (a real call is ringing). */
  isRinging(): boolean {
    return this.timer !== null;
  }

  /** One chime for the Settings "play sample" button; ignores mute, never interrupts a real ring. */
  sample() {
    if (this.timer !== null) return;
    const wasMuted = this.muted;
    this.muted = false;
    this.playPulse("incoming");
    this.muted = wasMuted;
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.mode = null;
  }
}

export const kycCallAudio = new KycCallAudioController();
