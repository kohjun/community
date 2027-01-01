import type { BgmMoodId } from "../gameAudioConfig";
import { midiToHz, type SynthKit, type ToneSpec } from "./synthKit";

/**
 * Procedural background loops — one recognisable genre per game, each with its own meter,
 * tempo, instruments and rhythm, so switching games is audible at once:
 *
 * | mood         | game          | genre                         | meter / tempo |
 * |--------------|---------------|-------------------------------|---------------|
 * | clockwork    | Clocktower    | music-box waltz, tick-tock    | 3/4 · 138     |
 * | synthwave    | Coast Rush    | pulsing bass, synth arpeggios | 4/4 · 156     |
 * | witness      | Witness       | pizzicato and muted keys      | 5/4 · 120     |
 * | secret-mission | Secret Mission | brushed 9/8, bass and reeds | 9/8 · 72      |
 * | arcade       | Snap Pang     | 8-bit chiptune                | 4/4 · 132     |
 * | noir-night   | Mafia (night) | dark drone, bells, heartbeat  | 4/4 · 56      |
 * | noir-day     | Mafia (day)   | thriller string ostinato      | 4/4 · 112     |
 * | tiptoe       | Word liar     | sneaky chromatic bassoon      | swing 4/4 · 100 |
 * | doodle       | Drawing       | ukulele strum + whistle       | 4/4 · 104     |
 * | explorer     | Clue          | marimba + sonar expedition    | 4/4 · 100     |
 * | lounge       | Temperature   | lo-fi e-piano boom-bap        | 4/4 · 80      |
 * | pub          | Toast         | accordion pub jig             | 6/8 · 120     |
 * | auction-jazz | Auction       | fast swing (walking bass)     | swing 4/4 · 144 |
 * | cafe         | MBTI intro    | bossa nova guitar + kalimba   | 4/4 · 128     |
 * | lobby        | Waiting room  | soft vibraphone lounge        | 4/4 · 92      |
 *
 * A real audio file at `public/audio/bgm/<key>.*` (or an explicit `src`) replaces the loop.
 */

export interface MoodStep {
  kit: SynthKit;
  out: AudioNode;
  /** Step index within the whole loop. */
  step: number;
  /** Bar index within the loop. */
  bar: number;
  /** Step index within the bar. */
  pos: number;
  /** Absolute AudioContext time of this step. */
  time: number;
  /** Seconds per step. */
  stepDur: number;
  /** 0..1 tension layer level (adds density / rhythm when high). */
  intensity: number;
}

export interface BgmMood {
  /** Short Korean genre description (shown in the BGM preview). */
  genre: string;
  bpm: number;
  /** Steps per beat (4 = sixteenths, 3 = eighths of a dotted beat, 2 = eighths). */
  stepsPerBeat: number;
  stepsPerBar: number;
  bars: number;
  /** Lowpass cutoff (Hz) for the whole mood bus. */
  cutoff: number;
  play(s: MoodStep): void;
}

// ───────────────────────── Voice helpers ─────────────────────────

type ToneExtra = Partial<Omit<ToneSpec, "start" | "freq" | "duration" | "type" | "peak">>;

function tone(
  s: MoodStep,
  at: number,
  midi: number,
  duration: number,
  type: OscillatorType,
  peak: number,
  extra: ToneExtra = {},
) {
  s.kit.tone(s.out, {
    start: at,
    freq: midiToHz(midi),
    duration,
    type,
    peak,
    attack: 0.005,
    ...extra,
  });
}

function hit(
  s: MoodStep,
  at: number,
  duration: number,
  peak: number,
  freq: number,
  filterType: BiquadFilterType = "bandpass",
  q = 1,
  attack = 0.001,
) {
  s.kit.noiseBurst(s.out, { start: at, duration, peak, freq, filterType, q, attack });
}

/** Swung time for odd eighth-note positions (16-step bars). */
const swingAt = (s: MoodStep, amount: number) =>
  s.time + (s.pos % 4 === 2 ? s.stepDur * amount : 0);

// ───────────────────────── Instruments ─────────────────────────

function musicBox(s: MoodStep, midi: number, gain: number, at = s.time) {
  tone(s, at, midi, 0.9, "sine", gain, { attack: 0.002 });
  tone(s, at, midi + 19.02, 0.16, "sine", gain * 0.28, { attack: 0.001 });
}

function bassoon(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "square", gain, {
    attack: 0.02,
    filter: { type: "lowpass", freq: 650, q: 1.1 },
  });
}

function woodblock(s: MoodStep, high: boolean, gain: number, at = s.time) {
  const f = high ? 1250 : 860;
  s.kit.tone(s.out, {
    start: at,
    freq: f,
    freqEnd: f * 0.88,
    duration: 0.06,
    type: "sine",
    peak: gain,
    attack: 0.001,
  });
  hit(s, at, 0.03, gain * 0.55, high ? 2600 : 1800, "bandpass", 4);
}

function squareLead(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "square", gain, {
    attack: 0.004,
    filter: { type: "lowpass", freq: 5200 },
    ...(duration > 0.25 ? { vibrato: { rate: 6, depth: 5, delay: 0.12 } } : {}),
  });
}

function squareBass(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "square", gain, {
    attack: 0.003,
    filter: { type: "lowpass", freq: 1300 },
  });
}

function chipKick(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 170,
    freqEnd: 45,
    duration: 0.12,
    type: "square",
    peak: gain * 0.5,
    attack: 0.001,
    filter: { type: "lowpass", freq: 900 },
  });
  s.kit.tone(s.out, {
    start: at,
    freq: 150,
    freqEnd: 42,
    duration: 0.14,
    type: "sine",
    peak: gain,
    attack: 0.001,
  });
}

function organDrone(s: MoodStep, notes: readonly number[], duration: number, gain: number) {
  for (const midi of notes) {
    tone(s, s.time, midi, duration, "sawtooth", gain, {
      attack: 1.3,
      filter: { type: "lowpass", freq: 380, q: 0.8 },
    });
    tone(s, s.time, midi - 12, duration, "sine", gain * 0.9, { attack: 1.3 });
  }
}

function tollBell(s: MoodStep, midi: number, gain: number, at = s.time) {
  const partials: [number, number, number][] = [
    [0, 1, 2.8],
    [12, 0.5, 2.0],
    [15.16, 0.35, 1.6],
    [19.02, 0.25, 1.2],
    [24.3, 0.15, 0.8],
  ];
  for (const [semi, g, d] of partials)
    tone(s, at, midi + semi, d, "sine", gain * g, { attack: 0.003 });
}

function heartbeat(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 74,
    freqEnd: 44,
    duration: 0.17,
    type: "sine",
    peak: gain,
    attack: 0.004,
  });
  s.kit.tone(s.out, {
    start: at + 0.22,
    freq: 66,
    freqEnd: 42,
    duration: 0.15,
    type: "sine",
    peak: gain * 0.75,
    attack: 0.004,
  });
}

function wind(s: MoodStep, gain: number, duration: number) {
  s.kit.noiseBurst(s.out, {
    start: s.time,
    duration,
    peak: gain,
    freq: 350,
    freqEnd: 1100,
    filterType: "bandpass",
    q: 2,
    attack: duration * 0.45,
  });
}

function strings(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "sawtooth", gain, {
    attack: 0.006,
    filter: { type: "lowpass", freq: 1150, q: 0.9 },
  });
}

function pizz(s: MoodStep, midi: number, gain: number, at = s.time) {
  tone(s, at, midi, 0.14, "triangle", gain, { attack: 0.002 });
  hit(s, at, 0.015, gain * 0.3, Math.min(9000, midiToHz(midi) * 3), "bandpass", 6);
}

function timpani(s: MoodStep, midi: number, gain: number, at = s.time) {
  const f = midiToHz(midi);
  s.kit.tone(s.out, {
    start: at,
    freq: f,
    freqEnd: f * 0.96,
    duration: 0.9,
    type: "sine",
    peak: gain,
    attack: 0.004,
  });
  hit(s, at, 0.1, gain * 0.5, 400, "lowpass", 0.7);
}

function uke(s: MoodStep, notes: readonly number[], gain: number, down: boolean, at = s.time) {
  const ordered = down ? notes : [...notes].reverse();
  ordered.forEach((midi, i) =>
    tone(s, at + i * 0.012, midi, 0.45, "triangle", gain * (1 - i * 0.08), {
      attack: 0.002,
      filter: { type: "lowpass", freq: 4200 },
    }),
  );
}

function whistle(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "sine", gain, {
    attack: 0.05,
    vibrato: { rate: 5.5, depth: midiToHz(midi) * 0.01, delay: 0.1 },
  });
}

function clap(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.05, gain, 1400, "bandpass", 0.8);
  hit(s, at + 0.012, 0.05, gain * 0.8, 1400, "bandpass", 0.8);
  hit(s, at + 0.024, 0.08, gain * 0.9, 1400, "bandpass", 0.8);
}

function kick(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 120,
    freqEnd: 42,
    duration: 0.22,
    type: "sine",
    peak: gain,
    attack: 0.002,
  });
}

function marimba(s: MoodStep, midi: number, gain: number, at = s.time) {
  tone(s, at, midi, 0.5, "sine", gain, { attack: 0.002 });
  tone(s, at, midi + 24, 0.07, "sine", gain * 0.3, { attack: 0.001 });
}

function shaker(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.06, gain, 5500, "highpass", 0.7, 0.02);
}

function sonar(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 1567,
    duration: 1.6,
    type: "sine",
    peak: gain,
    attack: 0.003,
  });
  s.kit.tone(s.out, {
    start: at,
    freq: 1571,
    duration: 1.4,
    type: "sine",
    peak: gain * 0.6,
    attack: 0.003,
  });
  s.kit.tone(s.out, {
    start: at + 0.42,
    freq: 1567,
    duration: 1.0,
    type: "sine",
    peak: gain * 0.35,
    attack: 0.003,
  });
}

function sawPad(s: MoodStep, notes: readonly number[], duration: number, gain: number) {
  for (const midi of notes) {
    for (const detune of [0, 0.1]) {
      tone(s, s.time, midi + detune, duration, "sawtooth", gain, {
        attack: 0.9,
        filter: { type: "lowpass", freq: 820, q: 0.7 },
      });
    }
  }
}

function tom(s: MoodStep, gain: number, f = 110, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: f,
    freqEnd: f * 0.65,
    duration: 0.3,
    type: "sine",
    peak: gain,
    attack: 0.002,
  });
}

function epiano(s: MoodStep, notes: readonly number[], gain: number, decay = 1.6, at = s.time) {
  for (const midi of notes) {
    tone(s, at, midi, decay, "sine", gain, { attack: 0.004 });
    tone(s, at, midi + 12, decay * 0.3, "sine", gain * 0.25, { attack: 0.003 });
    tone(s, at, midi, 0.18, "triangle", gain * 0.3, { attack: 0.002 });
  }
}

function subBass(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "sine", gain, { attack: 0.012 });
}

function lofiSnare(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.16, gain, 1700, "bandpass", 0.6, 0.002);
  s.kit.tone(s.out, {
    start: at,
    freq: 190,
    freqEnd: 150,
    duration: 0.07,
    type: "triangle",
    peak: gain * 0.4,
    attack: 0.001,
  });
}

function chick(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.03, gain, 7000, "highpass", 0.7);
}

function crackle(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.008, gain, 3000, "highpass", 0.7, 0.0005);
}

function accordion(
  s: MoodStep,
  notes: readonly number[],
  duration: number,
  gain: number,
  at = s.time,
) {
  for (const midi of notes) {
    tone(s, at, midi, duration, "square", gain, {
      attack: 0.03,
      filter: { type: "lowpass", freq: 2000 },
      vibrato: { rate: 5.8, depth: 3 },
    });
    tone(s, at, midi + 0.07, duration, "sawtooth", gain * 0.5, {
      attack: 0.03,
      filter: { type: "lowpass", freq: 2000 },
    });
  }
}

function upright(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "triangle", gain, {
    attack: 0.004,
    filter: { type: "lowpass", freq: 700 },
  });
  tone(s, at, midi, duration * 0.6, "sine", gain * 0.5, { attack: 0.004 });
}

function tambourine(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.12, gain, 7000, "highpass", 0.7, 0.002);
  hit(s, at, 0.05, gain * 0.6, 10000, "bandpass", 3);
}

function ride(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.35, gain * 0.6, 6000, "highpass", 0.7);
  s.kit.tone(s.out, {
    start: at,
    freq: 3150,
    duration: 0.25,
    type: "sine",
    peak: gain * 0.25,
    attack: 0.001,
  });
}

function trumpet(s: MoodStep, midi: number, duration: number, gain: number, at = s.time) {
  tone(s, at, midi, duration, "sawtooth", gain, {
    attack: 0.03,
    filter: { type: "lowpass", freq: 1400, freqEnd: 2600, q: 1.2 },
    vibrato: { rate: 5, depth: 4, delay: 0.15 },
  });
}

/** Mellow nylon-string guitar: round sine body with a short finger-pluck transient. */
function nylon(s: MoodStep, notes: readonly number[], gain: number, at = s.time) {
  notes.forEach((midi, i) => {
    tone(s, at + i * 0.008, midi, 0.55, "sine", gain, { attack: 0.004 });
    tone(s, at + i * 0.008, midi, 0.06, "triangle", gain * 0.25, { attack: 0.001 });
  });
}

function rim(s: MoodStep, gain: number, at = s.time) {
  s.kit.tone(s.out, {
    start: at,
    freq: 1800,
    freqEnd: 1500,
    duration: 0.02,
    type: "square",
    peak: gain * 0.4,
    attack: 0.001,
    filter: { type: "bandpass", freq: 2000, q: 2 },
  });
  hit(s, at, 0.02, gain, 3200, "bandpass", 3);
}

function kalimba(s: MoodStep, midi: number, gain: number, at = s.time) {
  tone(s, at, midi, 0.7, "sine", gain, { attack: 0.002 });
  tone(s, at, midi + 29.2, 0.07, "sine", gain * 0.25, { attack: 0.001 });
}

function vibes(s: MoodStep, midi: number, gain: number, at = s.time) {
  tone(s, at, midi, 1.4, "sine", gain, { attack: 0.003, vibrato: { rate: 4.5, depth: 2.5 } });
  tone(s, at, midi + 24, 0.25, "sine", gain * 0.15, { attack: 0.002 });
}

function brush(s: MoodStep, gain: number, at = s.time) {
  hit(s, at, 0.18, gain, 2600, "bandpass", 0.7, 0.02);
}

// ───────────────────────── Moods ─────────────────────────

/** Clocktower: 3/4 music-box waltz over a tick-tock escapement and a bassoon "oom". */
const clockwork: BgmMood = {
  genre: "오르골 왈츠 (3/4)",
  bpm: 138,
  stepsPerBeat: 2,
  stepsPerBar: 6,
  bars: 8,
  cutoff: 6500,
  play(s) {
    const roots = [48, 43, 45, 41, 48, 43, 41, 43];
    const chords = [
      [60, 64, 67],
      [59, 62, 67],
      [60, 64, 69],
      [60, 65, 69],
      [60, 64, 67],
      [59, 62, 65],
      [57, 60, 65],
      [59, 62, 67],
    ] as const;
    const melody: (number | null)[][] = [
      [76, null, 79, null, 84, null],
      [83, null, 79, null, 74, null],
      [76, null, 81, null, 84, null],
      [81, null, 77, null, 72, null],
      [76, 79, 84, 88, 84, 79],
      [83, null, 79, null, 77, null],
      [77, 81, 84, null, 81, null],
      [79, null, null, null, null, null],
    ];
    if (s.pos === 0) bassoon(s, roots[s.bar]!, s.stepDur * 1.6, 0.11);
    if (s.pos === 2 || s.pos === 4) for (const m of chords[s.bar]!) musicBox(s, m + 12, 0.028);
    const note = melody[s.bar]![s.pos];
    if (note) musicBox(s, note, 0.075);
    if (s.pos % 2 === 0) woodblock(s, s.pos === 0, 0.06);
    if (s.intensity > 0.6 && s.pos % 2 === 1) woodblock(s, false, 0.025);
  },
};

const synthwave: BgmMood = {
  genre: "신스웨이브",
  bpm: 156,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 8,
  cutoff: 7200,
  play(s) {
    const [root, ...chord] = (
      [
        [40, 55, 59, 64],
        [36, 55, 60, 64],
        [43, 55, 59, 62],
        [38, 57, 62, 66],
      ] as const
    )[s.bar % 4]!;
    if (s.pos === 0) sawPad(s, chord, s.stepDur * 16, 0.014);
    if (s.pos % 4 === 0) kick(s, 0.13);
    if (s.pos % 8 === 4) clap(s, 0.055);
    if (s.pos % 4 === 2) chick(s, 0.03);
    if (s.pos % 2 === 0) {
      const bass = root + (s.pos % 8 === 6 ? 12 : 0);
      tone(s, s.time, bass, s.stepDur * 1.8, "sawtooth", 0.085, {
        filter: { type: "lowpass", freq: 730, freqEnd: 260 },
      });
    }
    const pattern = s.bar < 4 ? [0, 1, 2, 1] : [2, 0, 1, 2];
    if (s.pos % 4 === 1 || (s.intensity > 0.5 && s.pos % 4 === 3)) {
      const note = chord[pattern[Math.floor(s.pos / 4)]!]!;
      tone(s, s.time, note + 12, s.stepDur * 2.7, "triangle", 0.052);
    }
  },
};

// Ice Brawl: mallets on a bouncing compound-meter bass, with a woodblock answer.
const iceRink: BgmMood = {
  genre: "빙판 마림바 스윙",
  bpm: 154,
  stepsPerBeat: 3,
  stepsPerBar: 6,
  bars: 8,
  cutoff: 7200,
  play(s) {
    const root = [43, 43, 48, 45, 47, 40, 45, 38][s.bar]!;
    const phrase = [
      [79, 74, 83],
      [81, 0, 74],
      [76, 84, 79],
      [0, 81, 76],
      [78, 74, 83],
      [86, 0, 79],
      [81, 76, 84],
      [78, 81, 0],
    ][s.bar]!;
    if (s.pos === 0 || s.pos === 3) {
      tone(s, s.time, root + (s.pos ? 7 : 0), 0.23, "triangle", 0.092);
      if (!s.pos) chipKick(s, 0.085);
    }
    const slot = [0, 2, 4].indexOf(s.pos);
    const note = phrase[slot];
    if (note) {
      tone(s, s.time, note, 0.19, "sine", 0.066);
      tone(s, s.time, note + 24, 0.05, "sine", 0.014);
    }
    if (s.pos === 5 || (s.pos === 1 && s.bar % 2)) woodblock(s, s.pos === 5, 0.033);
    if (s.intensity > 0.5 && s.pos === 3) chick(s, 0.038);
  },
};

const witnessBars = [
  [38, 57, 65, 76],
  [43, 58, 65, 74],
  [46, 57, 62, 72],
  [45, 55, 61, 69],
  [38, 53, 64, 69],
  [43, 58, 65, 74],
  [48, 57, 64, 67],
  [45, 59, 64, 73],
] as const;

/** Two 10-second phrases, each split into four bars with a 3+2 pulse. */
const witness: BgmMood = {
  genre: "5박자 피치카토 미스터리",
  bpm: 120,
  stepsPerBeat: 2,
  stepsPerBar: 10,
  bars: witnessBars.length,
  cutoff: 4300,
  play(s) {
    const [bass, low, high, reply] = witnessBars[s.bar]!;
    if (s.pos === 0 || s.pos === 6) {
      pizz(s, bass + (s.pos ? 12 : 0), 0.093);
      if (!s.pos) epiano(s, [low, high], 0.024, 1.1);
    }
    if (s.pos === 3 || s.pos === 5) pizz(s, s.pos === 3 ? low : high, 0.053);
    if (s.pos === (s.bar % 2 ? 7 : 8)) pizz(s, reply, 0.059);
    if (s.pos === 2 || s.pos === 8) rim(s, 0.024);
    if (s.intensity > 0.5 && s.pos === 9) shaker(s, 0.03);
  },
};

// Leave room for conversation between the low reeds and the guitar responses.
const missionBars = [
  [41, 60, 63, 68],
  [36, 58, 63, 67],
  [37, 56, 60, 65],
  [43, 58, 61, 64],
  [41, 56, 60, 67],
  [46, 56, 62, 65],
  [43, 58, 62, 65],
  [36, 58, 61, 64],
] as const;
const secretMission: BgmMood = {
  genre: "9/8박자 어쿠스틱 스윙",
  bpm: 72,
  stepsPerBeat: 3,
  stepsPerBar: 9,
  bars: missionBars.length,
  cutoff: 3200,
  play(s) {
    const [root, low, mid, high] = missionBars[s.bar]!;
    if (s.pos === 0) upright(s, root, 0.61, 0.087);
    if (s.pos === 3 || s.pos === 6) brush(s, 0.021);
    if (s.pos === 2 || (s.pos === 6 && s.bar % 2 === 0)) nylon(s, [low, mid], 0.028);
    if (s.pos === 5) upright(s, root + 7, 0.32, 0.053);
    if (s.pos === 7 && s.bar % 2) bassoon(s, high, 0.43, 0.028);
  },
};

/** Snap Pang: bright 8-bit chiptune — square lead, octave square bass, chip drums. */
const arcade: BgmMood = {
  genre: "8비트 칩튠",
  bpm: 132,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 9000,
  play(s) {
    const roots = [48, 45, 41, 43];
    const chords = [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ] as const;
    const lead: Record<number, [number, number]>[] = [
      { 0: [72, 2], 2: [76, 2], 4: [79, 2], 6: [76, 2], 8: [84, 4], 12: [79, 4] },
      { 0: [81, 2], 2: [79, 2], 4: [76, 4], 8: [72, 2], 10: [74, 2], 12: [76, 4] },
      { 0: [77, 2], 2: [81, 2], 4: [84, 4], 8: [81, 2], 10: [77, 2], 12: [72, 4] },
      { 0: [79, 2], 2: [83, 2], 4: [86, 4], 8: [83, 2], 10: [79, 2], 12: [74, 2], 14: [79, 2] },
    ];
    const root = roots[s.bar]!;
    if (s.pos % 2 === 0) squareBass(s, root + (s.pos % 4 === 2 ? 12 : 0), s.stepDur * 1.7, 0.07);
    const note = lead[s.bar]![s.pos];
    if (note) squareLead(s, note[0], s.stepDur * note[1] * 0.92, 0.055);
    if (s.pos % 2 === 1)
      squareLead(s, chords[s.bar]![(s.pos >> 1) % 3]! + 24, s.stepDur * 0.6, 0.014);
    if (s.pos === 0 || s.pos === 8) chipKick(s, 0.14);
    if (s.pos === 4 || s.pos === 12) hit(s, s.time, 0.09, 0.08, 2500, "bandpass", 0.7);
    if (s.pos % 4 === 2) chick(s, 0.035);
    if (s.intensity > 0.5 && s.pos % 2 === 1) chick(s, 0.02);
  },
};

/** Mafia night: low organ drone, tolling bells, a heartbeat and cold wind. */
const noirNight: BgmMood = {
  genre: "어두운 드론과 종소리",
  bpm: 56,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 1700,
  play(s) {
    if (s.pos === 0 && s.bar % 2 === 0) {
      organDrone(s, s.bar === 0 ? [50, 57] : [50, 58], s.stepDur * 32, 0.045);
    }
    if (s.pos === 0 || s.pos === 8) heartbeat(s, 0.12 + 0.1 * s.intensity);
    if (s.bar === 0 && s.pos === 0) tollBell(s, 50, 0.07);
    if (s.bar === 1 && s.pos === 8) tollBell(s, 53, 0.05);
    if (s.bar === 2 && s.pos === 0) tollBell(s, 49, 0.06);
    if (s.bar === 3 && s.pos === 4) tollBell(s, 57, 0.045);
    if (s.bar === 1 && s.pos === 0) wind(s, 0.035, s.stepDur * 16);
    if (s.bar === 3 && s.pos === 12) tone(s, s.time, 86, 2.4, "sine", 0.018, { attack: 0.6 });
  },
};

/** Mafia day: driving thriller string ostinato with pizzicato answers and timpani. */
const noirDay: BgmMood = {
  genre: "긴박한 현악 오스티나토",
  bpm: 112,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 3200,
  play(s) {
    const roots = [38, 34, 31, 33];
    const chords = [
      [62, 65, 69],
      [58, 62, 65],
      [55, 58, 62],
      [57, 61, 64],
    ] as const;
    const root = roots[s.bar]!;
    const ostinato = [0, 12, 0, 7];
    strings(s, root + 12 + ostinato[s.pos % 4]!, s.stepDur * 0.8, 0.05);
    if (s.pos % 4 === 2) pizz(s, chords[s.bar]![(s.pos >> 2) % 3]! + 12, 0.055);
    if (s.pos === 0) timpani(s, root + 12, 0.13);
    if (s.pos === 8) timpani(s, root + 19, 0.08);
    if (s.bar === 3 && s.pos >= 12) strings(s, 69 + (s.pos - 12), s.stepDur * 0.9, 0.03);
    if (s.intensity > 0.5 && s.pos % 2 === 0) chick(s, 0.03);
  },
};

/** Word liar: sneaky chromatic bassoon walk, swung pizzicato tiptoes and woodblock. */
const tiptoe: BgmMood = {
  genre: "살금살금 바순 스윙",
  bpm: 100,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 3200,
  play(s) {
    const walk = [
      [40, 43, 44, 45],
      [47, 46, 45, 43],
      [40, 43, 45, 46],
      [47, 50, 49, 47],
    ];
    if (s.pos % 4 === 0) bassoon(s, walk[s.bar]![s.pos / 4]!, s.stepDur * 1.2, 0.13);
    if (s.pos % 4 === 2) pizz(s, s.pos % 8 === 2 ? 76 : 71, 0.05, swingAt(s, 0.3));
    if (s.pos === 4 || s.pos === 12) woodblock(s, true, 0.055);
    if (s.bar === 3 && s.pos >= 13) pizz(s, 77 - (s.pos - 13), 0.04);
    if (s.intensity > 0.5 && s.pos % 2 === 1) chick(s, 0.015);
  },
};

/** Drawing: happy ukulele strum pattern, a whistled tune, claps. */
const doodle: BgmMood = {
  genre: "우쿨렐레와 휘파람",
  bpm: 104,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 7000,
  play(s) {
    const chords = [
      [67, 60, 64, 72],
      [69, 60, 64, 69],
      [69, 60, 65, 69],
      [67, 62, 67, 71],
    ] as const;
    const strum: Record<number, [boolean, number]> = {
      0: [true, 0.075],
      4: [true, 0.06],
      6: [false, 0.045],
      10: [false, 0.045],
      12: [true, 0.06],
      14: [false, 0.045],
    };
    const st = strum[s.pos];
    if (st) uke(s, chords[s.bar]!, st[1], st[0]);
    const tune: [number, number, number][][] = [
      [
        [0, 76, 4],
        [4, 79, 4],
        [8, 81, 2],
        [10, 79, 2],
        [12, 76, 4],
      ],
      [
        [0, 72, 6],
        [8, 74, 2],
        [10, 76, 2],
        [12, 72, 4],
      ],
      [
        [0, 77, 4],
        [4, 81, 4],
        [8, 84, 4],
        [12, 81, 4],
      ],
      [
        [0, 79, 6],
        [8, 77, 2],
        [10, 76, 2],
        [12, 74, 4],
      ],
    ];
    for (const [p, midi, len] of tune[s.bar]!) {
      if (p === s.pos) whistle(s, midi, s.stepDur * len * 0.95, 0.055);
    }
    if (s.pos === 4 || s.pos === 12) clap(s, 0.05);
    if (s.pos === 0 || s.pos === 8) kick(s, 0.09);
  },
};

/** Clue: expedition marimba arpeggios, low pad, shaker and a sonar ping. */
const explorer: BgmMood = {
  genre: "마림바 탐험과 소나 신호",
  bpm: 100,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 5000,
  play(s) {
    const roots = [38, 43, 46, 48];
    const arps = [
      [62, 65, 69, 72, 74, 72, 69, 65],
      [67, 71, 74, 77, 79, 77, 74, 71],
      [65, 69, 72, 74, 77, 74, 72, 69],
      [64, 67, 72, 76, 79, 76, 72, 67],
    ];
    const root = roots[s.bar]!;
    // Running 16th-note marimba line (accents on the beat) — the expedition's forward motion.
    marimba(s, arps[s.bar]![s.pos % 8]!, s.pos % 4 === 0 ? 0.06 : 0.04);
    if (s.pos === 0) sawPad(s, [root + 12, root + 19, root + 24], s.stepDur * 16, 0.02);
    shaker(s, s.pos % 2 === 1 ? 0.022 : 0.012);
    if (s.pos === 0 && s.bar % 2 === 0) sonar(s, 0.05);
    if (s.bar % 2 === 1 && s.pos === 12) tom(s, 0.09, 110);
    if (s.bar % 2 === 1 && s.pos === 14) tom(s, 0.07, 82);
  },
};

/** Temperature: lo-fi boom-bap — e-piano ninth chords, sub bass, dusty drums, vinyl crackle. */
const lounge: BgmMood = {
  genre: "로파이 일렉 피아노",
  bpm: 80,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 2600,
  play(s) {
    const chords = [
      [53, 57, 60, 64, 67],
      [52, 55, 59, 62],
      [50, 53, 57, 60, 64],
      [48, 52, 55, 59],
    ] as const;
    const roots = [41, 40, 38, 36];
    const chord = chords[s.bar]!;
    const at = swingAt(s, 0.18);
    if (s.pos === 0) epiano(s, chord, 0.04, 1.8);
    if (s.pos === 7) epiano(s, chord.slice(-3), 0.028, 1.0);
    if (s.pos === 0) subBass(s, roots[s.bar]!, s.stepDur * 9, 0.13);
    if (s.pos === 10) subBass(s, roots[s.bar]!, s.stepDur * 5, 0.1);
    if (s.pos === 0 || s.pos === 10) kick(s, 0.14);
    if (s.pos === 4 || s.pos === 12) lofiSnare(s, 0.075);
    if (s.pos % 2 === 0) chick(s, s.pos % 4 === 0 ? 0.03 : 0.018, at);
    if ((s.step * 7) % 11 === 0) crackle(s, 0.035);
  },
};

/** Toast: 6/8 accordion pub jig with an "oom-pah" upright bass and tambourine. */
const pub: BgmMood = {
  genre: "아코디언 펍 지그 (6/8)",
  bpm: 120,
  stepsPerBeat: 3,
  stepsPerBar: 6,
  bars: 4,
  cutoff: 4500,
  play(s) {
    const roots = [43, 48, 50, 43];
    const chords = [
      [59, 62, 67],
      [60, 64, 67],
      [62, 66, 69],
      [59, 62, 67],
    ] as const;
    const tune: (number | null)[][] = [
      [71, 67, 71, 74, 71, 67],
      [72, 76, 79, 76, 72, 76],
      [74, 78, 81, 78, 74, 69],
      [79, 74, 71, 67, null, null],
    ];
    const root = roots[s.bar]!;
    if (s.pos === 0) upright(s, root, s.stepDur * 1.5, 0.12);
    if (s.pos === 3) upright(s, root + 7, s.stepDur * 1.5, 0.1);
    if (s.pos !== 0 && s.pos !== 3) accordion(s, chords[s.bar]!, s.stepDur * 0.7, 0.018);
    const note = tune[s.bar]![s.pos];
    if (note) accordion(s, [note], s.stepDur * 0.95, 0.05);
    if (s.pos === 0) tambourine(s, 0.035);
    if (s.pos === 3) tambourine(s, 0.05);
    if (s.bar === 3 && s.pos === 4) tone(s, s.time, 98, 0.5, "sine", 0.025, { attack: 0.001 });
  },
};

/** Auction: fast swing — walking upright bass, ride cymbal, Charleston comping, muted trumpet. */
const auctionJazz: BgmMood = {
  genre: "빠른 재즈 스윙",
  bpm: 144,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 5000,
  play(s) {
    const walks = [
      [43, 46, 50, 49],
      [48, 46, 45, 44],
      [41, 45, 48, 50],
      [50, 49, 48, 45],
    ];
    const comps = [
      [58, 62, 65, 69],
      [58, 62, 64, 67],
      [57, 60, 64, 65],
      [57, 60, 62, 66],
    ] as const;
    const licks: Record<number, [number, number]>[] = [
      { 2: [74, 2], 4: [77, 2], 6: [79, 1], 7: [81, 3], 12: [79, 4] },
      {},
      { 0: [77, 2], 2: [76, 2], 4: [74, 2], 6: [72, 2], 8: [69, 6] },
      {},
    ];
    const at = swingAt(s, 0.34);
    if (s.pos % 4 === 0) upright(s, walks[s.bar]![s.pos / 4]!, s.stepDur * 3.6, 0.13);
    if (s.pos % 4 === 0) ride(s, 0.05);
    if (s.pos === 6 || s.pos === 14) ride(s, 0.035, at);
    if (s.pos === 4 || s.pos === 12) chick(s, 0.035);
    if (s.pos === 0) epiano(s, comps[s.bar]!, 0.022, 0.3);
    if (s.pos === 6) epiano(s, comps[s.bar]!, 0.028, 0.35, at);
    const lick = licks[s.bar]![s.pos];
    if (lick) trumpet(s, lick[0], s.stepDur * lick[1] * 0.9, 0.05, s.pos % 4 === 2 ? at : s.time);
    if (s.intensity > 0.5 && s.pos % 4 === 2) brush(s, 0.03, at);
  },
};

/** MBTI intro: laid-back bossa nova — nylon guitar, rim-click clave, kalimba melody. */
const cafe: BgmMood = {
  genre: "보사노바 기타와 칼림바",
  bpm: 128,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 4000,
  play(s) {
    const chords = [
      [52, 55, 59, 64],
      [52, 55, 57, 60],
      [53, 57, 60, 65],
      [53, 55, 59, 62],
    ] as const;
    const roots = [36, 45, 38, 43];
    const melody: Record<number, number>[] = [
      {},
      { 0: 76, 6: 79, 8: 81, 14: 79 },
      {},
      { 0: 77, 4: 76, 8: 74, 12: 72 },
    ];
    const root = roots[s.bar]!;
    if (s.pos === 0) nylon(s, [root], 0.09);
    if (s.pos === 8) nylon(s, [root + 7], 0.07);
    if (s.pos === 3 || s.pos === 6 || s.pos === 10 || s.pos === 13) nylon(s, chords[s.bar]!, 0.035);
    if ([0, 3, 6, 10, 12].includes(s.pos)) rim(s, 0.045);
    if (s.pos % 2 === 0) shaker(s, 0.013);
    const note = melody[s.bar]![s.pos];
    if (note) kalimba(s, note, 0.055);
  },
};

/** Waiting room: soft vibraphone arpeggios over a sub pad and brushes. */
const lobby: BgmMood = {
  genre: "잔잔한 비브라폰 라운지",
  bpm: 92,
  stepsPerBeat: 4,
  stepsPerBar: 16,
  bars: 4,
  cutoff: 5000,
  play(s) {
    const chords = [
      [53, 57, 60, 65],
      [50, 53, 57, 62],
      [46, 50, 53, 58],
      [48, 52, 55, 60],
    ] as const;
    const roots = [41, 38, 34, 36];
    const chord = chords[s.bar]!;
    if (s.pos % 2 === 0) vibes(s, chord[(s.pos >> 1) % 4]! + 12, 0.04);
    if (s.pos === 0) {
      subBass(s, roots[s.bar]!, s.stepDur * 15, 0.08);
      for (const m of chord) tone(s, s.time, m, s.stepDur * 16, "sine", 0.01, { attack: 0.8 });
    }
    if (s.pos === 4 || s.pos === 12) brush(s, 0.028);
  },
};

export const BGM_MOODS: Readonly<Record<BgmMoodId, BgmMood>> = {
  clockwork,
  synthwave,
  "ice-rink": iceRink,
  witness,
  "secret-mission": secretMission,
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
