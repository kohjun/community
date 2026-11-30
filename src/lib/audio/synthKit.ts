/**
 * Tiny Web Audio voice helpers shared by the SFX presets and the procedural BGM engine.
 * Every voice is a short-lived oscillator / noise burst with its own envelope that stops itself,
 * so nothing has to be cleaned up manually and nodes are garbage-collected after playback.
 */

export interface ToneSpec {
  /** Absolute AudioContext start time (seconds). */
  start: number;
  freq: number;
  freqEnd?: number;
  duration: number;
  type: OscillatorType;
  peak: number;
  attack?: number;
  /** Use a linear (soft) instead of exponential pitch glide. */
  linearGlide?: boolean;
  /** Optional per-voice filter (e.g. a lowpass to soften saw / square waves). */
  filter?: { type: BiquadFilterType; freq: number; freqEnd?: number; q?: number };
  /** Optional pitch vibrato (LFO rate in Hz, depth in Hz). */
  vibrato?: { rate: number; depth: number; delay?: number };
}

export interface NoiseSpec {
  start: number;
  duration: number;
  filterType?: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  peak: number;
  attack?: number;
}

const NOISE_SECONDS = 1.5;

export class SynthKit {
  private noiseBuffer: AudioBuffer | null = null;

  constructor(readonly ctx: AudioContext) {}

  get now(): number {
    return this.ctx.currentTime;
  }

  private noise(): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === this.ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(this.ctx.sampleRate * NOISE_SECONDS);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    return buffer;
  }

  /** Schedules one enveloped oscillator voice. */
  tone(dest: AudioNode, spec: ToneSpec): void {
    const { ctx } = this;
    const start = Math.max(ctx.currentTime, spec.start);
    const attack = Math.max(0.001, spec.attack ?? 0.006);
    const duration = Math.max(attack + 0.01, spec.duration);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = spec.type;
    osc.frequency.setValueAtTime(Math.max(20, spec.freq), start);
    if (spec.freqEnd !== undefined) {
      const end = Math.max(20, spec.freqEnd);
      if (spec.linearGlide) osc.frequency.linearRampToValueAtTime(end, start + duration);
      else osc.frequency.exponentialRampToValueAtTime(end, start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, spec.peak), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    if (spec.filter) {
      const filter = ctx.createBiquadFilter();
      filter.type = spec.filter.type;
      filter.frequency.setValueAtTime(spec.filter.freq, start);
      if (spec.filter.freqEnd !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(30, spec.filter.freqEnd),
          start + duration,
        );
      }
      filter.Q.setValueAtTime(spec.filter.q ?? 0.7, start);
      gain.connect(filter);
      filter.connect(dest);
    } else {
      gain.connect(dest);
    }
    if (spec.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      const lfoStart = start + (spec.vibrato.delay ?? 0);
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(spec.vibrato.rate, lfoStart);
      depth.gain.setValueAtTime(spec.vibrato.depth, lfoStart);
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(lfoStart);
      lfo.stop(start + duration + 0.03);
    }
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  /** Schedules one filtered white-noise burst (clicks, swishes, hats, explosions). */
  noiseBurst(dest: AudioNode, spec: NoiseSpec): void {
    const { ctx } = this;
    const start = Math.max(ctx.currentTime, spec.start);
    const attack = Math.max(0.001, spec.attack ?? 0.003);
    const duration = Math.max(attack + 0.01, spec.duration);
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    src.loop = duration > NOISE_SECONDS - 0.05;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType ?? "bandpass";
    filter.frequency.setValueAtTime(spec.freq, start);
    if (spec.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, spec.freqEnd), start + duration);
    }
    filter.Q.setValueAtTime(spec.q ?? 1, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, spec.peak), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(start);
    src.stop(start + duration + 0.03);
  }
}

/** MIDI note number → frequency (A4 = 69 = 440Hz). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
