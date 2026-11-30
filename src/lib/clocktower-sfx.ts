"use client";

import type { ClocktowerSfxSignal } from "./clocktower-physics";
import { juice, triggerJuice } from "./juiceHelper";
import { soundManager } from "./soundManager";

/**
 * Clocktower 2.5D audio adapter backed by the shared Sliper SoundManager & Juice Helper.
 * Routes collisions through the master DynamicsCompressorNode, pentatonic peg chains,
 * mechanical gear ticks, screen shake, flash, and mobile haptics.
 */
class ClocktowerAudio {
  get muted(): boolean {
    return soundManager.getSettings().muted;
  }

  set muted(value: boolean) {
    soundManager.updateSettings({ muted: value });
  }

  playSignal(signal: ClocktowerSfxSignal) {
    if (signal.kind === "clink") {
      soundManager.play("peg_hit", {
        intensity: Math.max(0.45, signal.intensity),
        ...(signal.pitchStep !== undefined ? { pitchStep: signal.pitchStep } : {}),
        gameId: "clocktower",
      });
      return;
    }

    if (signal.kind === "gear") {
      soundManager.play("gear_tick", {
        intensity: Math.max(0.55, signal.intensity),
        ...(signal.pitchStep !== undefined ? { pitchStep: signal.pitchStep } : {}),
        gameId: "clocktower",
      });
      return;
    }

    if (signal.kind === "bumper") {
      juice.bumper(null, { intensity: Math.max(0.65, signal.intensity) });
      return;
    }

    if (signal.kind === "bucket") {
      triggerJuice({
        sound: "bucket_dump",
        soundOptions: { intensity: Math.max(0.75, signal.intensity), gameId: "clocktower" },
        shake: { intensity: 6.5, durationMs: 210 },
        flash: { color: "#F59E0B", opacity: 0.16, durationMs: 160 },
        vibrate: 24,
      });
      return;
    }

    if (signal.kind === "lift") {
      soundManager.play("wind_lift", {
        intensity: Math.max(0.6, signal.intensity),
        gameId: "clocktower",
      });
      return;
    }

    if (signal.kind === "finish") {
      soundManager.play("peg_hit", { intensity: 0.9, pitchStep: 10, gameId: "clocktower" });
    }
  }

  playStartChime() {
    soundManager.resetComboState();
    soundManager.play("start_chime", { intensity: 0.9, gameId: "clocktower" });
  }
}

export const clocktowerSfx = new ClocktowerAudio();
