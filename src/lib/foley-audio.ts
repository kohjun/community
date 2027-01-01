import { FOLEY_RATE, type FoleyCue } from "../domain/foley";

export type FoleyTrack = { cueId: number; audio: string | null };

// Area average to 16 kHz mono. A logarithmic 8-bit sample preserves quiet
// voices without sending device-specific containers to the other phones.
export function packFoley(samples: Float32Array, duration: number) {
  const bytes = new Uint8Array((FOLEY_RATE * duration) / 1000);
  const ratio = samples.length / bytes.length;
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  if (!Number.isFinite(peak) || peak < 0.001)
    throw new Error("소리가 너무 작아요. 마이크 가까이에서 다시 녹음해주세요.");
  const volume = Math.min(8, 0.87 / peak);
  for (let i = 0; i < bytes.length; i++) {
    const lo = i * ratio,
      hi = (i + 1) * ratio;
    let sum = 0;
    for (let j = Math.floor(lo); j < hi; j++)
      sum += (samples[j] ?? 0) * (Math.min(hi, j + 1) - Math.max(lo, j));
    const x = Math.min(1, Math.max(-1, (sum / ratio) * volume));
    bytes[i] =
      128 + Math.round((127 * Math.sign(x) * Math.log1p(255 * Math.abs(x))) / Math.log(256));
  }
  return bytes;
}

export function unpackFoley(bytes: Uint8Array) {
  const mono = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const x = Math.max(-1, (bytes[i]! - 128) / 127);
    const fade = Math.min(1, i / 80, (bytes.length - i - 1) / 80);
    mono[i] = ((Math.sign(x) * Math.expm1(Math.abs(x) * Math.log(256))) / 255) * fade;
  }
  return mono;
}

export async function captureFoley(
  ctx: AudioContext,
  cue: FoleyCue,
  signal: AbortSignal,
  onCountdown: (origin: number) => void,
) {
  if (!navigator.mediaDevices?.getUserMedia || !ctx.audioWorklet)
    throw new Error("마이크 녹음을 지원하는 브라우저에서 열어주세요.");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      autoGainControl: false,
      noiseSuppression: false,
      echoCancellation: false,
    },
    video: false,
  });
  const tracks = stream.getTracks();
  const stop = () => tracks.forEach((t) => t.stop());
  signal.addEventListener("abort", stop, { once: true });
  let source: MediaStreamAudioSourceNode | undefined;
  let node: AudioWorkletNode | undefined;
  try {
    signal.throwIfAborted();
    if (!loaded.has(ctx)) {
      await ctx.audioWorklet.addModule("/foley-recorder.js");
      loaded.add(ctx);
    }
    if (ctx.state !== "running") await ctx.resume();
    signal.throwIfAborted();
    source = ctx.createMediaStreamSource(stream);
    const frames = Math.round((cue.duration * ctx.sampleRate) / 1000);
    const startFrame = Math.ceil((ctx.currentTime + 3) * ctx.sampleRate);
    node = new AudioWorkletNode(ctx, "foley-recorder", {
      processorOptions: { startFrame, frames },
      channelCount: 1,
      channelCountMode: "explicit",
    });
    const processor = node;
    const samples = await new Promise<Float32Array>((resolve, reject) => {
      const fail = () =>
        reject(new Error("녹음이 중단됐어요. 마이크 연결을 확인하고 다시 시도해주세요."));
      signal.addEventListener("abort", fail, { once: true });
      tracks[0]?.addEventListener("ended", fail, { once: true });
      processor.onprocessorerror = fail;
      processor.port.onmessage = (event: MessageEvent<Float32Array>) => resolve(event.data);
      processor.connect(ctx.destination);
      source!.connect(processor);
      onCountdown(performance.now() + (startFrame / ctx.sampleRate - ctx.currentTime) * 1000);
    });
    return packFoley(samples, cue.duration);
  } finally {
    stop();
    signal.removeEventListener("abort", stop);
    source?.disconnect();
    node?.disconnect();
    node?.port.close();
  }
}
const loaded = new WeakSet<AudioContext>();

export class FoleyPlayback {
  private sources = new Set<AudioBufferSourceNode>();
  private ctx: AudioContext | null = null;
  unlock() {
    if (!window.AudioContext) throw new Error("소리 재생을 지원하는 브라우저에서 열어주세요.");
    const ctx = (this.ctx ??= new window.AudioContext());
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    return ctx;
  }
  stop() {
    for (const src of this.sources) {
      src.stop();
      src.disconnect();
    }
    this.sources.clear();
  }
  dispose() {
    this.stop();
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
  // Schedule from the same monotonic origin as the film, also on late joins.
  schedule(tracks: { at: number; bytes: Uint8Array }[], origin: number) {
    this.stop();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return false;
    const base = ctx.currentTime + (origin - performance.now()) / 1000;
    for (const { at, bytes } of tracks) {
      const start = base + at / 1000;
      if (start + bytes.length / FOLEY_RATE <= ctx.currentTime) continue;
      const buffer = ctx.createBuffer(1, bytes.length, FOLEY_RATE);
      buffer.copyToChannel(unpackFoley(bytes), 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        src.disconnect();
        this.sources.delete(src);
      };
      this.sources.add(src);
      src.start(Math.max(start, ctx.currentTime), Math.max(0, ctx.currentTime - start));
    }
    return true;
  }
}
