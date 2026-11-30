"use client";

import { soundManager } from "../soundManager";

export type ArcadeSfxKind = "shutter" | "lockTick" | "capture" | "pop" | "countdown" | "fanfare";

/**
 * Snap Pang 3D audio adapter backed by the shared Sliper SoundManager.
 * Preserves existing call sites while syncing mute/volume and master compression globally.
 */
class ArcadeSfx {
  get muted(): boolean {
    return soundManager.getSettings().muted;
  }

  set muted(value: boolean) {
    soundManager.updateSettings({ muted: value });
  }

  play(kind: ArcadeSfxKind) {
    switch (kind) {
      case "shutter":
        soundManager.play("shutter", { gameId: "snap-pang" });
        return;
      case "lockTick":
        // Metal clank whose pitch climbs on consecutive locks (combo feedback).
        soundManager.play("metal_clank", { intensity: 0.7, gameId: "snap-pang" });
        return;
      case "capture":
        soundManager.play("capture", { gameId: "snap-pang" });
        return;
      case "pop":
        soundManager.play("pop", { gameId: "snap-pang" });
        return;
      case "countdown":
        soundManager.play("countdown_tick", { gameId: "snap-pang" });
        return;
      case "fanfare":
        soundManager.play("slot_win", { gameId: "snap-pang" });
        return;
    }
  }
}

export const snapSfx = new ArcadeSfx();
