import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BGM_MOODS, type BgmMood } from "../src/lib/audio/bgmMoods";
import { GAME_AUDIO_CONFIG, type BgmMoodId } from "../src/lib/gameAudioConfig";

interface Voice {
  noise: boolean;
  freq: number;
  type: string;
  peak: number;
}

/** Renders one loop of a mood symbolically (every scheduled voice) through a mock synth kit. */
function render(mood: BgmMood): { voices: Voice[]; seconds: number } {
  const voices: Voice[] = [];
  const kit = {
    ctx: { currentTime: 0 },
    now: 0,
    tone: (_dest: unknown, spec: { freq: number; type: string; peak: number }) =>
      voices.push({ noise: false, freq: spec.freq, type: spec.type, peak: spec.peak }),
    noiseBurst: (_dest: unknown, spec: { freq: number; peak: number }) =>
      voices.push({ noise: true, freq: spec.freq, type: "noise", peak: spec.peak }),
  };
  const stepDur = 60 / mood.bpm / mood.stepsPerBeat;
  const steps = mood.stepsPerBar * mood.bars;
  for (let step = 0; step < steps; step++) {
    mood.play({
      kit: kit as never,
      out: null as never,
      step,
      bar: Math.floor(step / mood.stepsPerBar),
      pos: step % mood.stepsPerBar,
      time: step * stepDur,
      stepDur,
      intensity: 0.3,
    });
  }
  return { voices, seconds: steps * stepDur };
}

function features(mood: BgmMood) {
  const { voices, seconds } = render(mood);
  const tones = voices.filter((v) => !v.noise);
  const weight = tones.reduce((sum, v) => sum + v.peak, 0);
  const byType = new Map<string, number>();
  for (const v of tones) byType.set(v.type, (byType.get(v.type) ?? 0) + v.peak);
  return {
    meter: `${mood.stepsPerBar}/${mood.stepsPerBeat}`,
    bpm: mood.bpm,
    density: tones.length / seconds,
    register:
      tones.reduce((sum, v) => sum + (69 + 12 * Math.log2(v.freq / 440)) * v.peak, 0) / weight,
    dominant: [...byType.entries()].sort((a, b) => b[1] - a[1])[0]![0],
    maxPeak: Math.max(...voices.map((v) => v.peak)),
    voices: voices.length,
  };
}

describe("procedural BGM moods", () => {
  const moods = Object.entries(BGM_MOODS) as [BgmMoodId, BgmMood][];

  it("gives every game soundtrack its own loop", () => {
    // mood → soundtrack keys using it (the legacy MBTI liar mode reuses the word-liar track itself).
    const keysByMood = new Map<string, Set<string>>();
    for (const entry of Object.values(GAME_AUDIO_CONFIG)) {
      for (const track of [entry.bgm, ...Object.values(entry.variants ?? {})]) {
        if (!track || track.mood === null) continue;
        const keys = keysByMood.get(track.mood) ?? new Set<string>();
        keys.add(track.key);
        keysByMood.set(track.mood, keys);
      }
    }
    for (const [mood, keys] of keysByMood) {
      assert.equal(keys.size, 1, `${mood} is shared by ${[...keys].join(", ")}`);
    }
    assert.equal(keysByMood.size, moods.length, "every loop belongs to a soundtrack");
    assert.equal(new Set(moods.map(([, m]) => m.genre)).size, moods.length, "genres must differ");
  });

  it("is audible and non-silent on every bar", () => {
    for (const [id, mood] of moods) {
      const f = features(mood);
      assert.ok(f.voices > mood.bars * 2, `${id} plays too few notes`);
      assert.ok(f.maxPeak >= 0.07 && f.maxPeak <= 0.2, `${id} level ${f.maxPeak}`);
    }
  });

  it("makes every pair of loops clearly different (meter, tempo, timbre, register, density)", () => {
    const rows = moods.map(([id, mood]) => ({ id, ...features(mood) }));
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i]!;
        const b = rows[j]!;
        const differences = [
          a.meter !== b.meter,
          Math.abs(a.bpm - b.bpm) >= 8,
          a.dominant !== b.dominant,
          Math.abs(a.register - b.register) >= 4,
          Math.max(a.density, b.density) / Math.min(a.density, b.density) >= 1.35,
        ].filter(Boolean).length;
        assert.ok(
          differences >= 2,
          `${a.id} vs ${b.id} only differ in ${differences} dimension(s)`,
        );
      }
    }
  });
});
