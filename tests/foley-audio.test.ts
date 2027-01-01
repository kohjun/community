import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { FOLEY_CUES, FOLEY_RATE } from "../src/domain/foley";
import { packFoley, unpackFoley, FoleyPlayback } from "../src/lib/foley-audio";
import { validateRecording } from "../src/server/foley-audio";

test("all 16 effects use a bounded mono sample window independent of input device rate", () => {
  for (const rate of [44100, 48000]) {
    for (const cue of FOLEY_CUES) {
      const samples = Float32Array.from(
        { length: (rate * cue.duration) / 1000 },
        (_, i) => Math.sin((2 * Math.PI * i * 340) / rate) * 0.5,
      );
      const bytes = packFoley(samples, cue.duration);
      assert.equal(bytes.length, (cue.duration * FOLEY_RATE) / 1000);
      assert.doesNotThrow(() => validateRecording(cue.id, bytes));
      assert.throws(() => validateRecording(cue.id, bytes.subarray(1)));
      const decoded = unpackFoley(bytes);
      assert.equal(decoded.length, bytes.length);
      assert.equal(Math.abs(decoded[0]!), 0);
      assert.equal(Math.abs(decoded.at(-1)!), 0);
      assert.ok(decoded.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));
      let squared = 0;
      for (let i = 200; i < decoded.length - 200; i++) {
        squared += (decoded[i]! - 0.87 * Math.sin((2 * Math.PI * 340 * i) / FOLEY_RATE)) ** 2;
      }
      assert.ok(Math.sqrt(squared / decoded.length) < 0.07);
    }
  }
  assert.throws(() => packFoley(new Float32Array(48000), 1000), /작아요/);
});

test("the browser microphone processor posts only the scheduled window once, even across buffer boundaries", () => {
  let Processor!: new (options: { processorOptions: { frames: number; startFrame: number } }) => {
    process: (inputs: Float32Array[][]) => boolean;
  };
  const messages: number[][] = [];
  const ctx = {
    currentFrame: 0,
    AudioWorkletProcessor: class {
      port = { postMessage: (v: Float32Array) => messages.push(Array.from(v)) };
    },
    registerProcessor: (name: string, ctor: typeof Processor) => {
      assert.equal(name, "foley-recorder");
      Processor = ctor;
    },
  };
  runInNewContext(readFileSync("public/foley-recorder.js", "utf8"), ctx);
  const processor = new Processor({ processorOptions: { frames: 6, startFrame: 7 } });
  for (let i = 0; i < 4; i++) {
    ctx.currentFrame = i * 4;
    const keep = processor.process([[Float32Array.from([0, 1, 2, 3], (x) => x + i * 4)]]);
    assert.equal(keep, i < 3);
  }
  assert.deepEqual(messages, [[7, 8, 9, 10, 11, 12]]);
});

test("late playback resumes part-way through the active sound and never queues finished clips", () => {
  const events: number[][] = [];
  const saved = Object.getOwnPropertyDescriptor(globalThis, "window");
  class Context {
    state = "running";
    currentTime = 5;
    createBuffer() {
      return { copyToChannel() {} };
    }
    createBufferSource() {
      return {
        connect() {},
        disconnect() {},
        stop() {},
        start: (at: number, offset: number) => events.push([at, offset]),
      };
    }
    async close() {}
  }
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { AudioContext: Context },
    });
    const player = new FoleyPlayback();
    player.unlock();
    const data = new Uint8Array(16000).fill(128);
    const tracks = [0, 3000, 6000].map((at) => ({ at, bytes: data }));
    assert.ok(player.schedule(tracks, performance.now() - 3200));
    assert.equal(events.length, 2);
    assert.equal(events[0]![0], 5);
    assert.ok(events[0]![1]! >= 0.19);
    assert.ok(Math.abs(events[1]![0]! + events[0]![1]! - 8) < 0.001);
    player.dispose();
  } finally {
    if (saved) Object.defineProperty(globalThis, "window", saved);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
