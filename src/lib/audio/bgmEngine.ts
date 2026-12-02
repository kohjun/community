import type { BgmMood } from "./bgmMoods";
import type { SynthKit } from "./synthKit";

/** One playing background track (procedural loop or decoded file). */
export interface BgmVoice {
  readonly trackKey: string;
  readonly kind: "procedural" | "file";
  start(fadeInSec: number): void;
  stop(fadeOutSec: number): void;
  setIntensity(level: number): void;
}

/** Procedural loops are mixed with moderate voice peaks; this brings them to a clear background level. */
const PROCEDURAL_MAKEUP = 2.2;
const LOOKAHEAD_SEC = 0.22;
const PUMP_INTERVAL_MS = 50;

type TimerHandle = ReturnType<typeof setInterval>;

function unrefTimer(handle: unknown): void {
  // Node (unit tests) only: never keep the process alive for audio timers.
  (handle as { unref?: () => void } | null)?.unref?.();
}

function rampOut(param: AudioParam, now: number, fadeSec: number): void {
  try {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(0.0001, param.value), now);
    param.linearRampToValueAtTime(0.0001, now + fadeSec);
  } catch {
    param.value = 0;
  }
}

function disconnectLater(node: AudioNode, afterSec: number): void {
  const handle = setTimeout(
    () => {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    },
    Math.ceil(afterSec * 1000) + 80,
  );
  unrefTimer(handle);
}

/**
 * Lookahead scheduler ("two clocks" pattern): a coarse JS timer queues notes ~220ms ahead on the
 * sample-accurate AudioContext clock, so the loop never drifts or stutters on busy frames.
 */
export class ProceduralBgmVoice implements BgmVoice {
  readonly kind = "procedural" as const;
  private readonly out: GainNode;
  private readonly bus: BiquadFilterNode;
  private timer: TimerHandle | null = null;
  private nextTime = 0;
  private step = 0;
  private stopped = false;
  private intensity = 0;
  private readonly stepDur: number;

  constructor(
    private readonly kit: SynthKit,
    dest: AudioNode,
    private readonly mood: BgmMood,
    readonly trackKey: string,
    private readonly volume: number,
  ) {
    const ctx = kit.ctx;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.bus = ctx.createBiquadFilter();
    this.bus.type = "lowpass";
    this.bus.frequency.setValueAtTime(mood.cutoff, ctx.currentTime);
    this.bus.Q.setValueAtTime(0.5, ctx.currentTime);
    this.bus.connect(this.out);
    this.out.connect(dest);
    this.stepDur = 60 / mood.bpm / mood.stepsPerBeat;
  }

  start(fadeInSec: number): void {
    const ctx = this.kit.ctx;
    const now = ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.linearRampToValueAtTime(
      this.volume * PROCEDURAL_MAKEUP,
      now + Math.max(0.05, fadeInSec),
    );
    this.nextTime = now + 0.06;
    this.pump();
    this.timer = setInterval(() => this.pump(), PUMP_INTERVAL_MS);
    unrefTimer(this.timer);
  }

  setIntensity(level: number): void {
    this.intensity = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  }

  private pump(): void {
    if (this.stopped) return;
    const ctx = this.kit.ctx;
    const now = ctx.currentTime;
    // Resync after a suspension / long main-thread stall instead of bursting missed notes.
    if (this.nextTime < now - 0.25) this.nextTime = now + 0.03;
    const horizon = now + LOOKAHEAD_SEC;
    let guard = 0;
    while (this.nextTime < horizon && guard++ < 24) {
      try {
        const loopStep = this.step % (this.mood.stepsPerBar * this.mood.bars);
        this.mood.play({
          kit: this.kit,
          out: this.bus,
          step: loopStep,
          bar: Math.floor(loopStep / this.mood.stepsPerBar),
          pos: loopStep % this.mood.stepsPerBar,
          time: this.nextTime,
          stepDur: this.stepDur,
          intensity: this.intensity,
        });
      } catch {
        // A single bad note must never break the loop.
      }
      this.nextTime += this.stepDur;
      this.step++;
    }
  }

  stop(fadeOutSec: number): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const fade = Math.max(0.02, fadeOutSec);
    rampOut(this.out.gain, this.kit.ctx.currentTime, fade);
    disconnectLater(this.out, fade + 0.1);
  }
}

/** Looping decoded audio file (Suno / ElevenLabs exports dropped into `public/audio/bgm`). */
export class FileBgmVoice implements BgmVoice {
  readonly kind = "file" as const;
  private readonly source: AudioBufferSourceNode;
  private readonly presence: BiquadFilterNode;
  private readonly out: GainNode;
  private stopped = false;

  constructor(
    private readonly ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    readonly trackKey: string,
    private readonly volume: number,
  ) {
    this.source = ctx.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    this.presence = ctx.createBiquadFilter();
    this.presence.type = "highshelf";
    this.presence.frequency.setValueAtTime(2200, ctx.currentTime);
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.source.connect(this.presence);
    this.presence.connect(this.out);
    this.out.connect(dest);
  }

  start(fadeInSec: number): void {
    const now = this.ctx.currentTime;
    this.out.gain.linearRampToValueAtTime(this.volume, now + Math.max(0.05, fadeInSec));
    this.source.start(now);
  }

  setIntensity(level: number): void {
    // Lift upper percussion during time pressure without changing the loop's tempo or fade.
    const intensity = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
    this.presence.gain.setTargetAtTime(2.5 * intensity, this.ctx.currentTime, 0.2);
  }

  stop(fadeOutSec: number): void {
    if (this.stopped) return;
    this.stopped = true;
    const now = this.ctx.currentTime;
    const fade = Math.max(0.02, fadeOutSec);
    rampOut(this.out.gain, now, fade);
    try {
      this.source.stop(now + fade + 0.05);
    } catch {
      // Already stopped.
    }
    disconnectLater(this.out, fade + 0.1);
  }
}
