import type { SoundEventKey } from "../gameAudioConfig";
import { SynthKit } from "./synthKit";

/**
 * Genre SFX presets synthesized with the Web Audio API (no external files needed).
 *
 * - Physics / arcade: peg_hit, metal_clank (combo pitch climb), bounce, bumper_pop, roulette_tick, gear_tick
 * - Speed / bomb: heartbeat, fuse_hiss, countdown_beep (pitch + repetition accelerate), explosion
 * - Deduction / vote / psychology: card_flip, vote_lock, drumroll, suspense_chord, reveal_sting, glass_clink
 * - Quiz / reflex: correct_chime, wrong_buzz, combo_sparkle
 * - Shared / Sli mascot: sli_bounce, morph_pop, fanfare_win, fanfare_penalty
 */

export interface SfxVoiceOptions {
  pitchStep?: number;
  remainingSeconds?: number;
}

export interface SfxRenderContext {
  kit: SynthKit;
  dest: AudioNode;
  intensity: number;
  options?: SfxVoiceOptions;
}

/** C-major pentatonic frequencies across 3 octaves (C5..A7) for pleasant rising combo chains. */
export const PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32,
  2637.02, 3135.96, 3520.0,
] as const;

/** Combo windows apply equally to recorded hits and the offline synthesizer. */
export const SFX_COMBOS: Partial<Record<SoundEventKey, { resetMs: number; maxStep: number }>> = {
  peg_hit: { resetMs: 480, maxStep: PENTATONIC_HZ.length - 1 },
  metal_clank: { resetMs: 620, maxStep: 12 },
  combo_sparkle: { resetMs: 900, maxStep: PENTATONIC_HZ.length - 4 },
};

/** Per-key default throttle windows (ms) so rapid taps / collisions never pile up and clip. */
export const SFX_THROTTLE_MS: Partial<Record<SoundEventKey, number>> = {
  ui_click: 25,
  slot_win: 25,
  slot_penalty: 25,
  countdown_beep: 250,
  heartbeat: 180,
  fuse_hiss: 300,
  explosion: 220,
  drumroll: 700,
  suspense_chord: 900,
  reveal_sting: 250,
  fanfare_win: 600,
  fanfare_penalty: 600,
  card_flip: 60,
  vote_lock: 80,
  correct_chime: 120,
  wrong_buzz: 160,
  start_chime: 300,
  coin: 60,
  gavel: 400,
  scribble: 250,
  page_turn: 200,
  sonar_ping: 400,
  pin_drop: 60,
  thermo_tick: 45,
  fizz: 500,
  night_bell: 1500,
  dawn_chirp: 800,
  sneak_step: 200,
  bubble: 80,
  chat_ding: 150,
  door_chime: 400,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/** Pentatonic frequency for `peg_hit` (exported for unit tests). */
export function computePegHitFrequency(pitchStep: number): number {
  const idx = clamp(Math.floor(pitchStep), 0, PENTATONIC_HZ.length - 1);
  return PENTATONIC_HZ[idx]!;
}

/** `countdown_tick` frequency rising as remaining seconds drop (exported for unit tests). */
export function computeCountdownFrequency(options?: {
  remainingSeconds?: number;
  pitchStep?: number;
}): number {
  if (typeof options?.remainingSeconds === "number" && Number.isFinite(options.remainingSeconds)) {
    const urgency = clamp(10 - options.remainingSeconds, 0, 10);
    return Math.round(520 + urgency * 76);
  }
  const step = clamp(options?.pitchStep ?? 0, 0, 12);
  return Math.round(560 + step * 68);
}

/**
 * `countdown_beep` profile: pitch climbs and beeps repeat faster as the deadline nears
 * (1 beep above 3s, 2 quick beeps at 3..2s, 3 rapid beeps at the last second).
 */
export function computeBeepProfile(remainingSeconds?: number): {
  freq: number;
  count: number;
  spacing: number;
  duration: number;
} {
  const s = clamp(remainingSeconds ?? 5, 0, 10);
  const freq = Math.round(600 + (10 - s) * 62);
  if (s <= 1) return { freq, count: 3, spacing: 0.085, duration: 0.055 };
  if (s <= 3) return { freq, count: 2, spacing: 0.12, duration: 0.065 };
  return { freq, count: 1, spacing: 0, duration: 0.095 };
}

/** Metal clank base frequency climbing in whole tones per combo step. */
export function computeClankFrequency(step: number): number {
  return 520 * Math.pow(2, (clamp(Math.floor(step), 0, 12) * 2) / 12);
}

/** Transpose a recording of the base note to the pitch requested by gameplay. */
export function samplePlaybackRate(key: SoundEventKey, options?: SfxVoiceOptions): number {
  const step = options?.pitchStep ?? 0;
  switch (key) {
    case "peg_hit":
    case "combo_sparkle":
      return computePegHitFrequency(step) / computePegHitFrequency(0);
    case "metal_clank":
      return computeClankFrequency(step) / computeClankFrequency(0);
    case "countdown_tick":
      return computeCountdownFrequency(options) / computeCountdownFrequency();
    case "countdown_beep":
      return computeBeepProfile(options?.remainingSeconds).freq / computeBeepProfile().freq;
    case "roulette_tick":
      return 1 + clamp(step, -6, 12) * 0.045;
    case "gear_tick":
      return 1 + (step % 4) * 0.07;
    default:
      return Math.pow(2, clamp(step, -6, 14) / 12);
  }
}

export function synthesizeSfx(key: SoundEventKey, c: SfxRenderContext): void {
  const { kit, dest, intensity: k, options } = c;
  const t = kit.now;

  switch (key) {
    // ───────────────────────── Shared UI / Sli mascot ─────────────────────────
    case "ui_click": {
      kit.tone(dest, {
        start: t,
        freq: 980,
        freqEnd: 1480,
        duration: 0.042,
        type: "triangle",
        peak: 0.14 * k,
        attack: 0.003,
      });
      kit.noiseBurst(dest, { start: t, duration: 0.022, freq: 3200, q: 2.2, peak: 0.06 * k });
      return;
    }
    case "sli_bounce": {
      kit.tone(dest, {
        start: t,
        freq: 240,
        freqEnd: 690,
        duration: 0.115,
        type: "sine",
        peak: 0.24 * k,
        attack: 0.008,
      });
      kit.tone(dest, {
        start: t + 0.055,
        freq: 520,
        freqEnd: 340,
        duration: 0.09,
        type: "triangle",
        peak: 0.11 * k,
        attack: 0.005,
      });
      return;
    }
    case "morph_pop": {
      kit.tone(dest, {
        start: t,
        freq: 260,
        freqEnd: 980,
        duration: 0.12,
        type: "sine",
        peak: 0.22 * k,
        attack: 0.006,
      });
      kit.tone(dest, {
        start: t + 0.06,
        freq: 980,
        freqEnd: 1620,
        duration: 0.08,
        type: "triangle",
        peak: 0.08 * k,
      });
      kit.noiseBurst(dest, {
        start: t + 0.05,
        duration: 0.05,
        filterType: "highpass",
        freq: 4200,
        peak: 0.05 * k,
      });
      return;
    }
    case "start_chime": {
      [440, 659.25, 880].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.085,
          freq,
          duration: 0.22,
          type: "triangle",
          peak: 0.14 * k,
        });
      });
      return;
    }
    case "fanfare_win": {
      // Bright brass arpeggio resolving into a held C-major chord with a sparkle tail
      [392, 523.25, 659.25].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.09,
          freq,
          duration: 0.17,
          type: "sawtooth",
          peak: 0.085 * k,
          attack: 0.012,
          filter: { type: "lowpass", freq: 2400 },
        });
      });
      [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
        kit.tone(dest, {
          start: t + 0.3,
          freq,
          duration: 0.68,
          type: "sawtooth",
          peak: 0.06 * k,
          attack: 0.02,
          filter: { type: "lowpass", freq: 2800, freqEnd: 1100 },
        });
      });
      kit.tone(dest, { start: t + 0.3, freq: 2093, duration: 0.5, type: "sine", peak: 0.05 * k });
      kit.noiseBurst(dest, {
        start: t + 0.3,
        duration: 0.28,
        filterType: "highpass",
        freq: 6500,
        peak: 0.03 * k,
      });
      return;
    }
    case "fanfare_penalty": {
      // Gentle "wah-wah-wah-waaah" sad trombone (playful, never harsh)
      [311.13, 293.66, 277.18].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.3,
          freq,
          freqEnd: freq * 0.97,
          duration: 0.27,
          type: "sawtooth",
          peak: 0.09 * k,
          attack: 0.03,
          filter: { type: "lowpass", freq: 1100 },
        });
      });
      kit.tone(dest, {
        start: t + 0.9,
        freq: 261.63,
        freqEnd: 246.94,
        duration: 0.95,
        type: "sawtooth",
        peak: 0.1 * k,
        attack: 0.04,
        filter: { type: "lowpass", freq: 1100, freqEnd: 500 },
        vibrato: { rate: 5.5, depth: 6, delay: 0.25 },
      });
      return;
    }

    // ───────────────────────── Physics / arcade ─────────────────────────
    case "countdown_tick": {
      const freq = computeCountdownFrequency(options);
      kit.tone(dest, {
        start: t,
        freq,
        freqEnd: freq * 0.78,
        duration: 0.065,
        type: "triangle",
        peak: 0.16 * k,
        attack: 0.003,
      });
      kit.noiseBurst(dest, { start: t, duration: 0.025, freq: freq * 2.4, q: 4.5, peak: 0.09 * k });
      return;
    }
    case "peg_hit": {
      const base = computePegHitFrequency(options?.pitchStep ?? 0);
      kit.tone(dest, {
        start: t,
        freq: base,
        duration: 0.17,
        type: "sine",
        peak: 0.18 * k,
        attack: 0.003,
      });
      kit.tone(dest, {
        start: t,
        freq: base * 2.756,
        duration: 0.075,
        type: "triangle",
        peak: 0.065 * k,
        attack: 0.002,
      });
      return;
    }
    case "metal_clank": {
      const base = computeClankFrequency(options?.pitchStep ?? 0);
      kit.tone(dest, {
        start: t,
        freq: base,
        duration: 0.22,
        type: "triangle",
        peak: 0.12 * k,
        attack: 0.002,
      });
      kit.tone(dest, {
        start: t,
        freq: base * 2.76,
        duration: 0.12,
        type: "sine",
        peak: 0.06 * k,
        attack: 0.002,
      });
      kit.tone(dest, {
        start: t,
        freq: base * 5.4,
        duration: 0.06,
        type: "sine",
        peak: 0.03 * k,
        attack: 0.001,
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.03,
        freq: Math.min(9000, base * 4),
        q: 6,
        peak: 0.06 * k,
      });
      return;
    }
    case "bounce": {
      kit.tone(dest, {
        start: t,
        freq: 170,
        freqEnd: 460,
        duration: 0.1,
        type: "sine",
        peak: 0.2 * k,
        attack: 0.004,
      });
      kit.tone(dest, {
        start: t + 0.07,
        freq: 460,
        freqEnd: 300,
        duration: 0.08,
        type: "sine",
        peak: 0.07 * k,
      });
      return;
    }
    case "roulette_tick": {
      const mod = samplePlaybackRate(key, options);
      kit.noiseBurst(dest, { start: t, duration: 0.02, freq: 2600 * mod, q: 7, peak: 0.12 * k });
      kit.tone(dest, {
        start: t,
        freq: 1400 * mod,
        freqEnd: 900 * mod,
        duration: 0.022,
        type: "square",
        peak: 0.03 * k,
        attack: 0.001,
        filter: { type: "lowpass", freq: 3200 },
      });
      return;
    }
    case "bumper_pop": {
      kit.tone(dest, {
        start: t,
        freq: 190,
        freqEnd: 68,
        duration: 0.16,
        type: "sine",
        peak: 0.34 * k,
        attack: 0.004,
      });
      kit.tone(dest, {
        start: t + 0.015,
        freq: 360,
        freqEnd: 780,
        duration: 0.11,
        type: "triangle",
        peak: 0.17 * k,
        attack: 0.005,
      });
      kit.noiseBurst(dest, { start: t, duration: 0.035, freq: 1600, q: 1.6, peak: 0.1 * k });
      return;
    }
    case "gear_tick": {
      const mod = samplePlaybackRate(key, options);
      kit.noiseBurst(dest, { start: t, duration: 0.028, freq: 2100 * mod, q: 5.5, peak: 0.14 * k });
      kit.tone(dest, {
        start: t,
        freq: 310 * mod,
        freqEnd: 170 * mod,
        duration: 0.038,
        type: "square",
        peak: 0.07 * k,
        attack: 0.002,
      });
      return;
    }
    case "slot_win": {
      [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.51].forEach((freq, idx, notes) => {
        kit.tone(dest, {
          start: t + idx * 0.065,
          freq,
          duration: idx >= 3 ? 0.42 : 0.22,
          type: idx % 2 === 0 ? "triangle" : "sine",
          peak: (idx === notes.length - 1 ? 0.2 : 0.15) * k,
          attack: 0.008,
        });
      });
      return;
    }
    case "slot_penalty": {
      kit.tone(dest, { start: t, freq: 293.66, duration: 0.62, type: "sine", peak: 0.24 * k });
      kit.tone(dest, {
        start: t,
        freq: 587.33 * 1.189,
        duration: 0.42,
        type: "triangle",
        peak: 0.12 * k,
        attack: 0.004,
      });
      kit.tone(dest, {
        start: t + 0.14,
        freq: 415.3,
        freqEnd: 146.83,
        duration: 0.48,
        type: "sawtooth",
        peak: 0.11 * k,
        attack: 0.02,
      });
      return;
    }
    case "bucket_dump": {
      kit.tone(dest, {
        start: t,
        freq: 230,
        freqEnd: 92,
        duration: 0.24,
        type: "sawtooth",
        peak: 0.13 * k,
        attack: 0.008,
      });
      kit.noiseBurst(dest, { start: t + 0.04, duration: 0.18, freq: 1400, q: 1.2, peak: 0.11 * k });
      return;
    }
    case "wind_lift": {
      kit.tone(dest, {
        start: t,
        freq: 340,
        freqEnd: 920,
        duration: 0.24,
        type: "sine",
        peak: 0.12 * k,
        attack: 0.015,
      });
      kit.tone(dest, {
        start: t + 0.05,
        freq: 510,
        freqEnd: 1240,
        duration: 0.22,
        type: "triangle",
        peak: 0.08 * k,
        attack: 0.015,
      });
      return;
    }

    // ───────────────────────── Camera arcade ─────────────────────────
    case "shutter": {
      kit.tone(dest, {
        start: t,
        freq: 1320,
        freqEnd: 620,
        duration: 0.07,
        type: "triangle",
        peak: 0.16 * k,
      });
      kit.tone(dest, {
        start: t + 0.05,
        freq: 880,
        freqEnd: 1320,
        duration: 0.14,
        type: "sine",
        peak: 0.13 * k,
      });
      return;
    }
    case "capture": {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.08,
          freq,
          duration: idx === 3 ? 0.24 : 0.12,
          type: idx === 3 ? "sine" : "triangle",
          peak: 0.16 * k,
        });
      });
      return;
    }
    case "pop": {
      kit.tone(dest, {
        start: t,
        freq: 220,
        freqEnd: 48,
        duration: 0.22,
        type: "sawtooth",
        peak: 0.22 * k,
      });
      kit.tone(dest, {
        start: t,
        freq: 640,
        freqEnd: 110,
        duration: 0.12,
        type: "square",
        peak: 0.12 * k,
      });
      return;
    }

    // ───────────────────────── Speed / bomb ─────────────────────────
    case "heartbeat": {
      // "Lub-dub" sub-bass pulse
      kit.tone(dest, {
        start: t,
        freq: 78,
        freqEnd: 46,
        duration: 0.17,
        type: "sine",
        peak: 0.34 * k,
        attack: 0.005,
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.05,
        filterType: "lowpass",
        freq: 180,
        peak: 0.08 * k,
      });
      kit.tone(dest, {
        start: t + 0.2,
        freq: 70,
        freqEnd: 42,
        duration: 0.15,
        type: "sine",
        peak: 0.24 * k,
        attack: 0.005,
      });
      return;
    }
    case "fuse_hiss": {
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.46,
        filterType: "highpass",
        freq: 5200,
        peak: 0.06 * k,
        attack: 0.02,
      });
      for (let i = 0; i < 5; i++) {
        kit.noiseBurst(dest, {
          start: t + 0.03 + Math.random() * 0.38,
          duration: 0.016,
          freq: 2800 + Math.random() * 3200,
          q: 4,
          peak: 0.05 * k,
          attack: 0.001,
        });
      }
      return;
    }
    case "countdown_beep": {
      const p = computeBeepProfile(options?.remainingSeconds);
      for (let i = 0; i < p.count; i++) {
        const start = t + i * p.spacing;
        kit.tone(dest, {
          start,
          freq: p.freq,
          duration: p.duration,
          type: "sine",
          peak: 0.11 * k,
          attack: 0.002,
        });
        kit.tone(dest, {
          start,
          freq: p.freq,
          duration: p.duration,
          type: "square",
          peak: 0.035 * k,
          attack: 0.002,
          filter: { type: "lowpass", freq: 2800 },
        });
      }
      return;
    }
    case "explosion": {
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.78,
        filterType: "lowpass",
        freq: 2800,
        freqEnd: 150,
        q: 0.6,
        peak: 0.42 * k,
        attack: 0.004,
      });
      kit.tone(dest, {
        start: t,
        freq: 115,
        freqEnd: 32,
        duration: 0.58,
        type: "sine",
        peak: 0.44 * k,
        attack: 0.004,
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.12,
        freq: 900,
        q: 0.8,
        peak: 0.22 * k,
        attack: 0.001,
      });
      for (let i = 0; i < 4; i++) {
        kit.noiseBurst(dest, {
          start: t + 0.18 + Math.random() * 0.4,
          duration: 0.02,
          freq: 1800 + Math.random() * 2400,
          q: 3,
          peak: 0.04 * k,
          attack: 0.001,
        });
      }
      return;
    }

    // ───────────────────────── Deduction / vote / psychology ─────────────────────────
    case "card_flip": {
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.13,
        freq: 700,
        freqEnd: 3200,
        q: 1.3,
        peak: 0.14 * k,
        attack: 0.01,
      });
      kit.tone(dest, {
        start: t + 0.11,
        freq: 1800,
        duration: 0.03,
        type: "triangle",
        peak: 0.05 * k,
        attack: 0.001,
      });
      return;
    }
    case "vote_lock": {
      kit.tone(dest, {
        start: t,
        freq: 150,
        freqEnd: 55,
        duration: 0.2,
        type: "sine",
        peak: 0.34 * k,
        attack: 0.003,
      });
      kit.tone(dest, {
        start: t,
        freq: 240,
        freqEnd: 160,
        duration: 0.09,
        type: "triangle",
        peak: 0.1 * k,
        attack: 0.002,
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.05,
        filterType: "lowpass",
        freq: 1400,
        peak: 0.12 * k,
        attack: 0.001,
      });
      return;
    }
    case "drumroll": {
      const hits = 18;
      for (let i = 0; i < hits; i++) {
        const progress = i / hits;
        kit.noiseBurst(dest, {
          start: t + 1.0 * Math.pow(progress, 0.8),
          duration: 0.05,
          freq: 1900,
          q: 0.9,
          peak: (0.03 + 0.09 * progress) * k,
          attack: 0.001,
        });
      }
      kit.tone(dest, {
        start: t,
        freq: 98,
        duration: 1.05,
        type: "sine",
        peak: 0.05 * k,
        attack: 0.5,
      });
      return;
    }
    case "suspense_chord": {
      // Diminished cluster with a slow swell (B dim7)
      [123.47, 146.83, 174.61, 207.65].forEach((freq) => {
        kit.tone(dest, {
          start: t,
          freq,
          duration: 1.6,
          type: "sawtooth",
          peak: 0.04 * k,
          attack: 0.38,
          filter: { type: "lowpass", freq: 900 },
        });
      });
      kit.tone(dest, {
        start: t,
        freq: 61.74,
        duration: 1.6,
        type: "sine",
        peak: 0.1 * k,
        attack: 0.4,
      });
      return;
    }
    case "reveal_sting": {
      kit.tone(dest, {
        start: t,
        freq: 98,
        freqEnd: 58,
        duration: 0.38,
        type: "sine",
        peak: 0.34 * k,
        attack: 0.003,
      });
      [220, 261.63, 329.63, 440].forEach((freq) => {
        kit.tone(dest, {
          start: t,
          freq,
          duration: 0.62,
          type: "sawtooth",
          peak: 0.055 * k,
          attack: 0.008,
          filter: { type: "lowpass", freq: 2600, freqEnd: 800 },
        });
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.5,
        filterType: "highpass",
        freq: 3200,
        peak: 0.07 * k,
        attack: 0.002,
      });
      return;
    }
    case "glass_clink": {
      const base = 2350 * samplePlaybackRate(key, options);
      kit.tone(dest, {
        start: t,
        freq: base,
        duration: 0.45,
        type: "sine",
        peak: 0.11 * k,
        attack: 0.001,
      });
      kit.tone(dest, {
        start: t,
        freq: base * 1.53,
        duration: 0.3,
        type: "sine",
        peak: 0.055 * k,
        attack: 0.001,
      });
      kit.tone(dest, {
        start: t,
        freq: base * 2.71,
        duration: 0.18,
        type: "sine",
        peak: 0.035 * k,
        attack: 0.001,
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.02,
        filterType: "highpass",
        freq: 7000,
        peak: 0.05 * k,
        attack: 0.001,
      });
      return;
    }

    // ───────────────────────── Quiz / reflex ─────────────────────────
    case "correct_chime": {
      const shift = Math.pow(2, clamp(options?.pitchStep ?? 0, -6, 12) / 12);
      [1046.5, 1318.51, 1567.98].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.07,
          freq: freq * shift,
          duration: 0.25,
          type: "sine",
          peak: 0.12 * k,
        });
        kit.tone(dest, {
          start: t + idx * 0.07,
          freq: (freq / 2) * shift,
          duration: 0.18,
          type: "triangle",
          peak: 0.045 * k,
        });
      });
      kit.tone(dest, {
        start: t + 0.21,
        freq: 2093 * shift,
        duration: 0.42,
        type: "sine",
        peak: 0.085 * k,
      });
      return;
    }
    case "wrong_buzz": {
      kit.tone(dest, {
        start: t,
        freq: 392,
        freqEnd: 370,
        duration: 0.16,
        type: "triangle",
        peak: 0.12 * k,
        attack: 0.008,
      });
      kit.tone(dest, {
        start: t + 0.16,
        freq: 311.13,
        freqEnd: 261.63,
        duration: 0.3,
        type: "triangle",
        peak: 0.12 * k,
        attack: 0.01,
      });
      kit.tone(dest, {
        start: t + 0.16,
        freq: 311.13,
        freqEnd: 261.63,
        duration: 0.3,
        type: "square",
        peak: 0.025 * k,
        filter: { type: "lowpass", freq: 900 },
      });
      return;
    }
    case "combo_sparkle": {
      const base = clamp(Math.floor(options?.pitchStep ?? 0), 0, PENTATONIC_HZ.length - 4);
      [0, 2, 1, 3].forEach((offset, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.045,
          freq: PENTATONIC_HZ[base + offset]!,
          duration: 0.14,
          type: "sine",
          peak: 0.075 * k,
          attack: 0.002,
        });
      });
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.12,
        filterType: "highpass",
        freq: 8000,
        peak: 0.03 * k,
      });
      return;
    }

    // ───────────────────────── Per-game signature cues ─────────────────────────
    case "coin": {
      // Auction: two-step coin pickup (B5 → E6), bright square through a soft lowpass
      const soft = { type: "lowpass" as const, freq: 4200 };
      kit.tone(dest, {
        start: t,
        freq: 987.77,
        duration: 0.07,
        type: "square",
        peak: 0.07 * k,
        attack: 0.002,
        filter: soft,
      });
      kit.tone(dest, {
        start: t + 0.07,
        freq: 1318.51,
        duration: 0.32,
        type: "square",
        peak: 0.07 * k,
        attack: 0.002,
        filter: soft,
      });
      kit.tone(dest, {
        start: t + 0.07,
        freq: 2637.02,
        duration: 0.18,
        type: "sine",
        peak: 0.04 * k,
        attack: 0.002,
      });
      return;
    }
    case "gavel": {
      // Auction / verdict: two hard wooden knocks ("bang-bang")
      const knocks: [number, number][] = [
        [0, 1],
        [0.2, 0.7],
      ];
      for (const [offset, level] of knocks) {
        kit.tone(dest, {
          start: t + offset,
          freq: 190,
          freqEnd: 82,
          duration: 0.16,
          type: "sine",
          peak: 0.38 * k * level,
          attack: 0.001,
        });
        kit.noiseBurst(dest, {
          start: t + offset,
          duration: 0.07,
          freq: 950,
          q: 2.2,
          peak: 0.24 * k * level,
          attack: 0.001,
        });
        kit.noiseBurst(dest, {
          start: t + offset,
          duration: 0.03,
          filterType: "highpass",
          freq: 3000,
          peak: 0.08 * k * level,
          attack: 0.001,
        });
      }
      return;
    }
    case "scribble": {
      // Drawing: quick pencil strokes on paper
      for (let i = 0; i < 6; i++) {
        const odd = i % 2 === 1;
        kit.noiseBurst(dest, {
          start: t + i * 0.055,
          duration: 0.05,
          freq: odd ? 3600 : 2600,
          freqEnd: odd ? 2400 : 3800,
          q: 3,
          peak: 0.07 * k,
          attack: 0.008,
        });
      }
      return;
    }
    case "page_turn": {
      // Drawing: paper page flip whoosh with a soft landing
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.26,
        freq: 900,
        freqEnd: 4200,
        q: 0.9,
        peak: 0.12 * k,
        attack: 0.05,
      });
      kit.noiseBurst(dest, {
        start: t + 0.24,
        duration: 0.05,
        filterType: "lowpass",
        freq: 700,
        peak: 0.08 * k,
        attack: 0.002,
      });
      return;
    }
    case "sonar_ping": {
      // Clue: sonar / radar ping with a fading echo
      kit.tone(dest, {
        start: t,
        freq: 1567.98,
        duration: 0.9,
        type: "sine",
        peak: 0.13 * k,
        attack: 0.003,
      });
      kit.tone(dest, {
        start: t,
        freq: 1572,
        duration: 0.8,
        type: "sine",
        peak: 0.07 * k,
        attack: 0.003,
      });
      kit.tone(dest, {
        start: t + 0.32,
        freq: 1567.98,
        duration: 0.6,
        type: "sine",
        peak: 0.045 * k,
        attack: 0.003,
      });
      return;
    }
    case "pin_drop": {
      // Clue: a map pin pressed into the board (metal tick + soft thud)
      kit.tone(dest, {
        start: t,
        freq: 2637.02,
        duration: 0.18,
        type: "sine",
        peak: 0.08 * k,
        attack: 0.001,
      });
      kit.tone(dest, {
        start: t,
        freq: 3951.07,
        duration: 0.08,
        type: "sine",
        peak: 0.04 * k,
        attack: 0.001,
      });
      kit.tone(dest, {
        start: t + 0.015,
        freq: 160,
        freqEnd: 90,
        duration: 0.09,
        type: "sine",
        peak: 0.16 * k,
        attack: 0.002,
      });
      return;
    }
    case "thermo_tick": {
      // Temperature: warm glassy thermometer tick; pitchStep (−6..12) follows the dial
      const f = 520 * Math.pow(2, clamp(options?.pitchStep ?? 0, -6, 12) / 12);
      kit.tone(dest, {
        start: t,
        freq: f,
        freqEnd: f * 1.03,
        duration: 0.09,
        type: "sine",
        peak: 0.09 * k,
        attack: 0.002,
      });
      kit.tone(dest, {
        start: t,
        freq: f / 2,
        duration: 0.06,
        type: "triangle",
        peak: 0.04 * k,
        attack: 0.002,
      });
      return;
    }
    case "fizz": {
      // Toast: pour & fizz — hiss plus rising bubble pops
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.55,
        filterType: "highpass",
        freq: 5500,
        peak: 0.05 * k,
        attack: 0.05,
      });
      for (let i = 0; i < 7; i++) {
        const f = 1800 + ((i * 677) % 2200);
        kit.tone(dest, {
          start: t + 0.04 + i * 0.065,
          freq: f,
          freqEnd: f * 1.5,
          duration: 0.035,
          type: "sine",
          peak: 0.045 * k,
          attack: 0.001,
        });
      }
      return;
    }
    case "night_bell": {
      // Mafia: deep church bell toll at nightfall
      const partials: [number, number, number][] = [
        [1, 1, 2.6],
        [2, 0.55, 2.0],
        [2.4, 0.4, 1.6],
        [3, 0.28, 1.2],
        [4.2, 0.18, 0.8],
      ];
      for (const [ratio, level, dur] of partials) {
        kit.tone(dest, {
          start: t,
          freq: 98 * ratio,
          duration: dur,
          type: "sine",
          peak: 0.17 * k * level,
          attack: 0.003,
        });
      }
      kit.noiseBurst(dest, {
        start: t,
        duration: 0.05,
        filterType: "lowpass",
        freq: 900,
        peak: 0.08 * k,
      });
      return;
    }
    case "dawn_chirp": {
      // Mafia: morning bird chirps at dawn
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.16;
        kit.tone(dest, {
          start: at,
          freq: 2600,
          freqEnd: 4300,
          duration: 0.06,
          type: "sine",
          peak: 0.07 * k,
          attack: 0.004,
        });
        kit.tone(dest, {
          start: at + 0.07,
          freq: 4100,
          freqEnd: 3200,
          duration: 0.05,
          type: "sine",
          peak: 0.05 * k,
          attack: 0.004,
        });
      }
      return;
    }
    case "sneak_step": {
      // Word liar: sneaky staccato bassoon "dum-dum"
      const steps: [number, number][] = [
        [0, 82.41],
        [0.14, 98],
      ];
      for (const [offset, f] of steps) {
        kit.tone(dest, {
          start: t + offset,
          freq: f,
          duration: 0.11,
          type: "square",
          peak: 0.11 * k,
          attack: 0.008,
          filter: { type: "lowpass", freq: 700 },
        });
      }
      return;
    }
    case "bubble": {
      // MBTI intro: friendly bubble "blub"
      kit.tone(dest, {
        start: t,
        freq: 380,
        freqEnd: 940,
        duration: 0.09,
        type: "sine",
        peak: 0.16 * k,
        attack: 0.004,
      });
      kit.tone(dest, {
        start: t + 0.05,
        freq: 900,
        freqEnd: 1300,
        duration: 0.05,
        type: "sine",
        peak: 0.05 * k,
        attack: 0.002,
      });
      return;
    }
    case "chat_ding": {
      // Message arrived: soft two-tone ding (E6 → A6)
      kit.tone(dest, {
        start: t,
        freq: 1318.51,
        duration: 0.25,
        type: "sine",
        peak: 0.08 * k,
        attack: 0.002,
      });
      kit.tone(dest, {
        start: t + 0.09,
        freq: 1760,
        duration: 0.35,
        type: "sine",
        peak: 0.07 * k,
        attack: 0.002,
      });
      return;
    }
    case "door_chime": {
      // Lobby: shop-door chime when someone joins (G6 → E6 → C6)
      [1567.98, 1318.51, 1046.5].forEach((freq, idx) => {
        kit.tone(dest, {
          start: t + idx * 0.11,
          freq,
          duration: 0.5,
          type: "sine",
          peak: 0.065 * k,
          attack: 0.002,
        });
        kit.tone(dest, {
          start: t + idx * 0.11,
          freq: freq * 2.76,
          duration: 0.12,
          type: "sine",
          peak: 0.015 * k,
          attack: 0.001,
        });
      });
      return;
    }
  }
}
