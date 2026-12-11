import type { BgmMoodId } from "../gameAudioConfig";
import { midiToHz, SynthKit } from "./synthKit";

/**
 * Procedural background loops. Each mood is a short (4-bar) minimal pattern built from a few
 * soft instruments, low-passed and mixed quietly so it stays easy on the ears during long
 * table sessions. A real audio file dropped at `public/audio/bgm/<key>.*` replaces the loop.
 */

export interface MoodStep {
  kit: SynthKit;
  out: AudioNode;
  /** Step index within the loop. */
  step: number;
  /** Absolute AudioContext time of this step. */
  time: number;
  /** Seconds per step. */
  stepDur: number;
  /** 0..1 tension layer level (adds density / rhythm when high). */
  intensity: number;
}

export interface BgmMood {
  bpm: number;
  /** Steps per beat (4 = sixteenth notes). */
  stepsPerBeat: number;
  loopSteps: number;
  /** Lowpass cutoff (Hz) for the whole mood bus — keeps loops warm and non-fatiguing. */
  cutoff: number;
  play(s: MoodStep): void;
}

// ───────────────────────── Instruments ─────────────────────────

function pad(s: MoodStep, notes: readonly number[], steps: number, gain: number, attack = 0.6) {
  const duration = steps * s.stepDur;
  for (const midi of notes) {
    const freq = midiToHz(midi);
    s.kit.tone(s.out, { start: s.time, freq, duration, type: "sine", peak: gain, attack });
    s.kit.tone(s.out, {
      start: s.time,
      freq: freq * 1.004,
      duration,
      type: "triangle",
      peak: gain * 0.45,
      attack: attack * 1.2,
    });
  }
}

function pluck(
  s: MoodStep,
  midi: number,
  gain: number,
  decay = 0.3,
  type: OscillatorType = "triangle",
  at = s.time,
) {
  s.kit.tone(s.out, {
    start: at,
    freq: midiToHz(midi),
    duration: decay,
    type,
    peak: gain,
    attack: 0.004,
  });
}

function bell(s: MoodStep, midi: number, gain: number, decay = 0.9, at = s.time) {
  const freq = midiToHz(midi);
  s.kit.tone(s.out, { start: at, freq, duration: decay, type: "sine", peak: gain, attack: 0.003 });
  s.kit.tone(s.out, {
    start: at,
    freq: freq * 2.76,
    duration: decay * 0.35,
    type: "sine",
    peak: gain * 0.28,
    attack: 0.002,
  });
}

function marimba(s: MoodStep, midi: number, gain: number, at = s.time) {
  const freq = midiToHz(midi);
  s.kit.tone(s.out, { start: at, freq, duration: 0.5, type: "sine", peak: gain, attack: 0.003 });
  s.kit.tone(s.out, {
    start: at,
    freq: freq * 4,
    duration: 0.08,
    type: "sine",
    peak: gain * 0.25,
    attack: 0.001,
  });
}

function rhodes(s: MoodStep, notes: readonly number[], gain: number, decay = 2) {
  for (const midi of notes) {
    const freq = midiToHz(midi);
    s.kit.tone(s.out, {
      start: s.time,
      freq,
      duration: decay,
      type: "sine",
      peak: gain,
      attack: 0.01,
    });
    s.kit.tone(s.out, {
      start: s.time,
      freq: freq * 2,
      duration: decay * 0.4,
      type: "triangle",
      peak: gain * 0.22,
      attack: 0.006,
    });
  }
}

function bass(s: MoodStep, midi: number, steps: number, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: midiToHz(midi),
    duration: Math.max(0.08, steps * s.stepDur),
    type: "triangle",
    peak: gain,
    attack: 0.01,
    filter: { type: "lowpass", freq: 700 },
  });
}

function stab(s: MoodStep, notes: readonly number[], gain: number, at = s.time, decay = 0.14) {
  for (const midi of notes) {
    s.kit.tone(s.out, {
      start: at,
      freq: midiToHz(midi),
      duration: decay,
      type: "triangle",
      peak: gain,
      attack: 0.004,
    });
  }
}

function kick(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 120,
    freqEnd: 44,
    duration: 0.18,
    type: "sine",
    peak: gain,
    attack: 0.003,
  });
}

function hat(s: MoodStep, gain: number, at = s.time, decay = 0.035) {
  s.kit.noiseBurst(s.out, {
    start: at,
    duration: decay,
    filterType: "highpass",
    freq: 7200,
    peak: gain,
    attack: 0.001,
  });
}

function brush(s: MoodStep, gain: number, at = s.time) {
  s.kit.noiseBurst(s.out, {
    start: at,
    duration: 0.14,
    freq: 2600,
    q: 0.7,
    peak: gain,
    attack: 0.01,
  });
}

function tick(s: MoodStep, freq: number, gain: number, at = s.time) {
  s.kit.noiseBurst(s.out, { start: at, duration: 0.02, freq, q: 6, peak: gain, attack: 0.001 });
}

function thump(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 62,
    freqEnd: 40,
    duration: 0.16,
    type: "sine",
    peak: gain,
    attack: 0.004,
  });
}

const bar = (s: MoodStep) => Math.floor(s.step / 16) % 4;
const beatStep = (s: MoodStep) => s.step % 16;
const swing = (s: MoodStep, amount = 0.34) => s.time + s.stepDur * amount;

// ───────────────────────── Moods ─────────────────────────

/** Clocktower: music-box arpeggio over an escapement tick (I–vi–IV–V in C). */
const clockwork: BgmMood = {
  bpm: 96,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 4200,
  play(s) {
    const chords = [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ] as const;
    const roots = [36, 45, 41, 43];
    const b = bar(s);
    const i = beatStep(s);
    const chord = chords[b]!;
    if (i === 0) {
      bass(s, roots[b]!, 7, 0.06);
      pad(s, chord, 16, 0.014, 0.8);
    }
    if (i === 8) bass(s, roots[b]! + 7, 6, 0.042);
    if (i % 2 === 0) {
      const order = [0, 1, 2, 1, 2, 0, 1, 2];
      const lift = i === 14 ? 24 : 12;
      bell(s, chord[order[i / 2]!]! + lift, 0.034, 0.7);
    }
    if (i % 4 === 0) tick(s, i % 8 === 0 ? 2500 : 1800, 0.013);
    if (s.intensity > 0.6 && i % 2 === 1) tick(s, 3200, 0.006);
  },
};

/** Snap Pang: bouncy octave bass + bright offbeat arps; tension adds hats and claps. */
const arcade: BgmMood = {
  bpm: 120,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 5200,
  play(s) {
    const chords = [
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
    ] as const;
    const roots = [36, 43, 45, 41];
    const b = bar(s);
    const i = beatStep(s);
    if (i % 2 === 0) {
      s.kit.tone(s.out, {
        start: s.time,
        freq: midiToHz(roots[b]! + (i % 4 === 2 ? 12 : 0)),
        duration: s.stepDur * 1.6,
        type: "square",
        peak: 0.032,
        attack: 0.004,
        filter: { type: "lowpass", freq: 820 },
      });
    }
    if (i % 4 === 0) kick(s, 0.075);
    if (i % 4 === 2) pluck(s, chords[b]![(i / 2) % 3]! + 12, 0.032, 0.18);
    if (i === 14 && b % 2 === 1) bell(s, chords[b]![2]! + 24, 0.02, 0.5);
    if (s.intensity > 0.5) {
      hat(s, i % 2 === 1 ? 0.018 : 0.009);
      if (i === 4 || i === 12)
        s.kit.noiseBurst(s.out, { start: s.time, duration: 0.1, freq: 1500, q: 0.8, peak: 0.04 });
    }
  },
};

/** Mafia night: low drone, sparse minor piano drops, faint heartbeat under tension. */
const noirNight: BgmMood = {
  bpm: 60,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 1900,
  play(s) {
    const roots = [38, 34, 31, 33];
    const melody = [
      [74, 69, 72],
      [70, 74, 77],
      [67, 70, 74],
      [73, 76, 69],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i === 0) pad(s, [roots[b]! + 12, roots[b]! + 19], 16, 0.026, 1.4);
    const slot = [0, 6, 11].indexOf(i);
    if (slot >= 0) bell(s, melody[b]![slot]!, 0.028, 1.6);
    if (s.intensity > 0.4 && (i === 0 || i === 3)) thump(s, 0.07 * s.intensity);
  },
};

/** Mafia day: tense pizzicato ostinato in D minor (i–VI–iv–V). */
const noirDay: BgmMood = {
  bpm: 84,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 2600,
  play(s) {
    const chords = [
      [62, 65, 69],
      [58, 62, 65],
      [55, 58, 62],
      [57, 61, 64],
    ] as const;
    const roots = [38, 34, 31, 33];
    const b = bar(s);
    const i = beatStep(s);
    if (i % 2 === 0) {
      const order = [0, 1, 2, 1, 0, 1, 2, 1];
      pluck(s, chords[b]![order[i / 2]!]! + 12, 0.034, 0.12);
    }
    if (i === 0 || i === 8) bass(s, roots[b]!, 6, 0.06);
    if (i === 12) bass(s, roots[b]! + 7, 3, 0.04);
    if (s.intensity > 0.5) {
      hat(s, 0.007, s.time, 0.05);
      if (i === 14) thump(s, 0.06);
    }
  },
};

/** Word liar: sneaky staccato bass walk with tip-toe offbeat plucks (E minor). */
const tiptoe: BgmMood = {
  bpm: 90,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 2400,
  play(s) {
    const walk = [
      [40, 43, 45, 47],
      [40, 43, 45, 46],
      [38, 40, 43, 45],
      [47, 46, 45, 43],
    ];
    const high = [
      [76, 71, 76, 74],
      [76, 71, 74, 71],
      [74, 71, 74, 69],
      [71, 74, 75, 76],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i % 4 === 0) bass(s, walk[b]![i / 4]!, 1.3, 0.07);
    if (i % 4 === 2) pluck(s, high[b]![(i - 2) / 4]!, 0.028, 0.09, "sine");
    if (s.intensity > 0.5 && i % 2 === 1) tick(s, 5200, 0.006);
  },
};

/** Drawing: lo-fi major-7 plucks with a lazy swing (IVmaj7–iii7–ii7–Imaj7). */
const doodle: BgmMood = {
  bpm: 92,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 3200,
  play(s) {
    const chords = [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
    ] as const;
    const roots = [41, 40, 38, 36];
    const b = bar(s);
    const i = beatStep(s);
    const chord = chords[b]!;
    if (i === 0) pad(s, chord, 16, 0.011, 0.5);
    if (i === 0) bass(s, roots[b]!, 6, 0.058);
    if (i === 10) bass(s, roots[b]!, 4, 0.042);
    if (i === 0 || i === 8) kick(s, 0.045);
    if (i === 4 || i === 12) brush(s, 0.022);
    if (i % 2 === 0) {
      const order = [0, 2, 1, 3, 2, 1, 3, 2];
      const at = i % 4 === 2 ? swing(s) : s.time;
      pluck(s, chord[order[i / 2]!]! + 12, 0.026, 0.26, "triangle", at);
    }
    if (i % 4 === 2) hat(s, 0.009, swing(s));
  },
};

/** Clue: airy suspended pads and soft marimba steps — curious explorer mood. */
const explorer: BgmMood = {
  bpm: 80,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 3000,
  play(s) {
    const chords = [
      [60, 62, 67],
      [59, 62, 67],
      [57, 60, 64],
      [53, 57, 60],
    ] as const;
    const roots = [36, 35, 33, 29];
    const line = [
      [72, 76, 79, 76],
      [74, 79, 74, 71],
      [72, 76, 81, 76],
      [69, 72, 77, 72],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i === 0) {
      pad(s, chords[b]!, 16, 0.018, 1.2);
      bass(s, roots[b]!, 12, 0.042);
    }
    if (i % 4 === 0) marimba(s, line[b]![i / 4]!, 0.032);
    if (i === 10 && b % 2 === 0) marimba(s, line[b]![2]! + 12, 0.016);
  },
};

/** Temperature: warm Rhodes chords and round bass (Ebmaj7–Cm7–Abmaj7–Bb7). */
const lounge: BgmMood = {
  bpm: 72,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 2400,
  play(s) {
    const chords = [
      [63, 67, 70, 74],
      [60, 63, 67, 70],
      [56, 60, 63, 67],
      [58, 62, 65, 68],
    ] as const;
    const roots = [39, 36, 32, 34];
    const b = bar(s);
    const i = beatStep(s);
    if (i === 0) {
      rhodes(s, chords[b]!, 0.018, 2.4);
      bass(s, roots[b]!, 10, 0.058);
    }
    if (i === 6) rhodes(s, chords[b]!, 0.01, 1.4);
    if (i === 12) bass(s, roots[b]! + 7, 3, 0.04);
    if (i % 4 === 2) hat(s, 0.005, s.time, 0.06);
  },
};

/** Toast: light swing shuffle with offbeat stabs and the odd glass clink (G–Em–C–D). */
const pub: BgmMood = {
  bpm: 100,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 3000,
  play(s) {
    const chords = [
      [67, 71, 74],
      [64, 67, 71],
      [60, 64, 67],
      [62, 66, 69],
    ] as const;
    const walks = [
      [43, 47, 50, 52],
      [40, 43, 47, 45],
      [36, 40, 43, 45],
      [38, 42, 45, 47],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i % 4 === 0) bass(s, walks[b]![i / 4]!, 3, 0.06);
    if (i % 4 === 2) {
      stab(s, chords[b]!, 0.013, swing(s, 0.36));
      hat(s, 0.01, swing(s, 0.36));
    }
    if (i === 14 && b % 2 === 1) bell(s, chords[b]![2]! + 24, 0.018, 0.6);
  },
};

/** Auction: walking bass, brushes and ride over ii–V–I–VI; tension adds ride density. */
const auctionJazz: BgmMood = {
  bpm: 108,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 3200,
  play(s) {
    const chords = [
      [62, 65, 69, 72],
      [55, 59, 62, 65],
      [60, 64, 67, 71],
      [57, 61, 64, 67],
    ] as const;
    const walks = [
      [38, 41, 45, 43],
      [43, 47, 50, 49],
      [36, 40, 43, 44],
      [45, 49, 52, 50],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i % 4 === 0) {
      bass(s, walks[b]![i / 4]!, 3.5, 0.064);
      hat(s, s.intensity > 0.5 ? 0.016 : 0.011, s.time, 0.12);
    }
    if (i % 4 === 2) hat(s, s.intensity > 0.5 ? 0.012 : 0.007, swing(s), 0.09);
    if (i === 4 || i === 12) brush(s, 0.028);
    if (i === 6 || i === 14) stab(s, chords[b]!, 0.011, swing(s), 0.24);
    if (s.intensity > 0.5 && i % 2 === 1) hat(s, 0.005);
  },
};

/** MBTI intro: very soft ninth-chord pads with a slow bell — leaves room for talking. */
const cafe: BgmMood = {
  bpm: 76,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 2200,
  play(s) {
    const chords = [
      [60, 64, 67, 71, 74],
      [57, 60, 64, 67, 71],
      [50, 53, 57, 60, 64],
      [55, 59, 62, 65, 69],
    ] as const;
    const roots = [36, 33, 38, 31];
    const b = bar(s);
    const i = beatStep(s);
    if (i === 0) {
      pad(s, chords[b]!, 16, 0.009, 1.2);
      bass(s, roots[b]!, 14, 0.045);
    }
    if (i === 0 || i === 8) bell(s, chords[b]![chords[b]!.length - 1]! + 12, 0.018, 1.4);
  },
};

/** Waiting room: minimal pentatonic plucks over a soft pad. */
const lobby: BgmMood = {
  bpm: 88,
  stepsPerBeat: 4,
  loopSteps: 64,
  cutoff: 2600,
  play(s) {
    const chords = [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ] as const;
    const notes = [
      [72, 76, 79, 76],
      [69, 72, 76, 72],
      [65, 69, 72, 74],
      [67, 71, 74, 79],
    ];
    const b = bar(s);
    const i = beatStep(s);
    if (i === 0) {
      pad(s, chords[b]!, 16, 0.01, 1);
      bass(s, chords[b]![0]! - 24, 12, 0.04);
    }
    if (i % 4 === 0 && (i !== 12 || b % 2 === 0)) pluck(s, notes[b]![i / 4]!, 0.022, 0.32, "sine");
  },
};

export const BGM_MOODS: Readonly<Record<BgmMoodId, BgmMood>> = {
  clockwork,
  arcade,
  "noir-night": noirNight,
  "noir-day": noirDay,
  tiptoe,
  doodle,
  explorer,
  lounge,
  pub,
  "auction-jazz": auctionJazz,
  cafe,
  lobby,
};
