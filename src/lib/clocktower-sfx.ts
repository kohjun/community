"use client";

import type { ClocktowerSfxSignal } from "./clocktower-physics";

class ClocktowerAudio {
  private ctx: AudioContext | null = null;
  private lastClinkAt = 0;
  private lastBumperAt = 0;
  muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    offset: number,
    duration: number,
    type: OscillatorType,
    peak: number,
    freqEnd?: number,
  ) {
    const now = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSignal(signal: ClocktowerSfxSignal) {
    const ctx = this.ensure();
    if (!ctx) return;
    const nowMs = performance.now();

    if (signal.kind === "clink") {
      if (nowMs - this.lastClinkAt < 75) return;
      this.lastClinkAt = nowMs;
      const base = 760 + (signal.id % 5) * 90;
      this.tone(
        ctx,
        base,
        0,
        0.055,
        "triangle",
        0.055 * Math.max(0.4, signal.intensity),
        base * 1.25,
      );
      return;
    }

    if (signal.kind === "bumper") {
      if (nowMs - this.lastBumperAt < 85) return;
      this.lastBumperAt = nowMs;
      const base = 520 + (signal.id % 4) * 110;
      this.tone(ctx, base, 0, 0.09, "sine", 0.09 * Math.max(0.5, signal.intensity), base * 1.6);
      this.tone(ctx, base * 1.5, 0.02, 0.07, "triangle", 0.05);
      return;
    }

    if (signal.kind === "bucket") {
      this.tone(ctx, 210, 0, 0.24, "sawtooth", 0.11, 95);
      this.tone(ctx, 420, 0.05, 0.18, "triangle", 0.09, 240);
      return;
    }

    if (signal.kind === "lift") {
      this.tone(ctx, 340, 0, 0.22, "sine", 0.08, 880);
      this.tone(ctx, 510, 0.06, 0.2, "triangle", 0.06, 1120);
      return;
    }

    if (signal.kind === "finish") {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      chord.forEach((f, idx) => {
        this.tone(ctx, f, idx * 0.065, 0.28, "triangle", 0.11);
      });
    }
  }

  playStartChime() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.tone(ctx, 440, 0, 0.11, "triangle", 0.1);
    this.tone(ctx, 659.25, 0.1, 0.16, "triangle", 0.12);
    this.tone(ctx, 880, 0.2, 0.22, "sine", 0.12);
  }
}

export const clocktowerSfx = new ClocktowerAudio();
