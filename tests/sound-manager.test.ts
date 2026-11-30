import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  GAME_AUDIO_CONFIG,
  SoundManager,
  computeBeepProfile,
  computeClankFrequency,
  computeCountdownFrequency,
  computePegHitFrequency,
  soundManager,
  type SoundEventKey,
} from "../src/lib/soundManager";
import {
  SOUND_EVENT_KEYS,
  resolveBgmFile,
  resolveSfxFile,
  setGameAudioFilesForTesting,
} from "../src/lib/gameAudioConfig";
import { juice, triggerJuice, triggerVibrate } from "../src/lib/juiceHelper";

class MockAudioParam {
  value = 1;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
  }
  setTargetAtTime(v: number) {
    this.value = v;
  }
  cancelScheduledValues() {}
}

class MockNode {
  connectedTo: MockNode[] = [];
  connect(dest: MockNode) {
    this.connectedTo.push(dest);
    return dest;
  }
}

class MockGainNode extends MockNode {
  gain = new MockAudioParam();
}

class MockCompressorNode extends MockNode {
  threshold = new MockAudioParam();
  knee = new MockAudioParam();
  ratio = new MockAudioParam();
  attack = new MockAudioParam();
  release = new MockAudioParam();
}

class MockOscillatorNode extends MockNode {
  type: OscillatorType = "sine";
  frequency = new MockAudioParam();
  started = false;
  stopped = false;
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}

class MockBiquadFilterNode extends MockNode {
  type: BiquadFilterType = "bandpass";
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
}

class MockBufferSourceNode extends MockNode {
  buffer: unknown = null;
  loop = false;
  playbackRate = new MockAudioParam();
  started = false;
  stopped = false;
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}

class MockAudioContext {
  state: AudioContextState = "suspended";
  sampleRate = 44100;
  currentTime = 0;
  destination = new MockNode();
  oscillators: MockOscillatorNode[] = [];
  compressors: MockCompressorNode[] = [];
  resumedCount = 0;

  async resume() {
    this.resumedCount++;
    this.state = "running";
  }

  createGain() {
    return new MockGainNode();
  }

  createDynamicsCompressor() {
    const c = new MockCompressorNode();
    this.compressors.push(c);
    return c;
  }

  createOscillator() {
    const osc = new MockOscillatorNode();
    this.oscillators.push(osc);
    return osc;
  }

  createBiquadFilter() {
    return new MockBiquadFilterNode();
  }

  createBuffer(_channels: number, length: number, sampleRate: number) {
    const arr = new Float32Array(length);
    return {
      sampleRate,
      length,
      getChannelData: () => arr,
    };
  }

  createBufferSource() {
    return new MockBufferSourceNode();
  }

  async decodeAudioData() {
    return this.createBuffer(1, 1024, 44100);
  }
}

function installBrowserMocks() {
  const storage = new Map<string, string>();
  const contexts: MockAudioContext[] = [];
  const vibrates: (number | number[])[] = [];

  class TrackedAudioContext extends MockAudioContext {
    constructor() {
      super();
      contexts.push(this);
    }
  }

  (globalThis as unknown as Record<string, unknown>).window = {
    AudioContext: TrackedAudioContext,
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false }),
    setTimeout: globalThis.setTimeout,
  };

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        vibrates.push(pattern);
        return true;
      },
    },
  });

  return { storage, contexts, vibrates };
}

describe("SoundManager & Juice Helper", () => {
  beforeEach(() => {
    soundManager.updateSettings({
      muted: false,
      bgmEnabled: true,
      sfxEnabled: true,
      bgmVolume: 0.45,
      sfxVolume: 0.8,
      hapticsEnabled: true,
    });
    soundManager.resetComboState();
  });

  it("maintains singleton instance and registers GAME_AUDIO_CONFIG for Sliper games", () => {
    assert.equal(SoundManager.getInstance(), soundManager);
    assert.ok(GAME_AUDIO_CONFIG.default);
    assert.ok(GAME_AUDIO_CONFIG.clocktower);
    assert.ok(GAME_AUDIO_CONFIG["snap-pang"]);
    assert.ok(GAME_AUDIO_CONFIG.mafia);
  });

  it("computes rising pentatonic peg frequencies and urgent countdown frequencies", () => {
    const f0 = computePegHitFrequency(0);
    const f1 = computePegHitFrequency(1);
    const f3 = computePegHitFrequency(3);
    const f8 = computePegHitFrequency(8);
    assert.ok(f0 < f1 && f1 < f3 && f3 < f8);

    const t10 = computeCountdownFrequency({ remainingSeconds: 10 });
    const t5 = computeCountdownFrequency({ remainingSeconds: 5 });
    const t1 = computeCountdownFrequency({ remainingSeconds: 1 });
    assert.ok(t10 < t5 && t5 < t1);
  });

  it("synthesizes all required sound keys through a DynamicsCompressorNode and respects mute/toggles", () => {
    const { storage, contexts } = installBrowserMocks();

    assert.equal(soundManager.unlockAudio(), true);
    const ctx = contexts[contexts.length - 1];
    assert.ok(ctx, "AudioContext should be instantiated");
    assert.ok(ctx.compressors.length >= 1, "Master DynamicsCompressorNode must be wired");

    const requiredEvents: SoundEventKey[] = [
      "ui_click",
      "sli_bounce",
      "countdown_tick",
      "peg_hit",
      "bumper_pop",
      "gear_tick",
      "slot_win",
      "slot_penalty",
    ];

    const beforeOscCount = ctx.oscillators.length;
    for (const key of requiredEvents) {
      const ok = soundManager.play(key, { pitchStep: 3, intensity: 0.85, throttleMs: 0 });
      assert.equal(ok, true, `${key} should play cleanly via Web Audio synthesis`);
    }
    assert.ok(ctx.oscillators.length > beforeOscCount + requiredEvents.length);

    // Master mute immediately blocks playback and persists to localStorage
    soundManager.toggleMute();
    assert.equal(soundManager.getSettings().muted, true);
    assert.equal(soundManager.play("ui_click", { throttleMs: 0 }), false);
    const stored = storage.get("sliper.audio.settings.v1");
    assert.ok(stored && JSON.parse(stored).muted === true);

    // Unmute & disable SFX individually
    soundManager.toggleMute();
    soundManager.toggleSfx();
    assert.equal(soundManager.getSettings().sfxEnabled, false);
    assert.equal(soundManager.play("bumper_pop", { throttleMs: 0 }), false);
  });

  it("throttles rapid simultaneous identical impacts within 40ms", () => {
    assert.equal(soundManager.shouldThrottle("peg_hit", 1000, 40), false);
    assert.equal(soundManager.shouldThrottle("peg_hit", 1015, 40), true);
    assert.equal(soundManager.shouldThrottle("peg_hit", 1039, 40), true);
    assert.equal(soundManager.shouldThrottle("peg_hit", 1045, 40), false);
  });

  it("synthesizes every genre preset key without files", () => {
    const { contexts } = installBrowserMocks();
    soundManager.unlockAudio();
    const ctx = contexts[contexts.length - 1] ?? null;
    for (const key of SOUND_EVENT_KEYS) {
      const ok = soundManager.play(key, { remainingSeconds: 2, throttleMs: 0 });
      assert.equal(ok, true, `${key} should synthesize`);
    }
    if (ctx) assert.ok(ctx.oscillators.length > 0);
  });

  it("accelerates countdown beeps and climbs metal clank combos", () => {
    const calm = computeBeepProfile(5);
    const close = computeBeepProfile(2);
    const last = computeBeepProfile(1);
    assert.ok(calm.freq < close.freq && close.freq < last.freq);
    assert.ok(calm.count < close.count && close.count < last.count);
    assert.ok(computeClankFrequency(0) < computeClankFrequency(3));
  });

  it("falls back to a procedural BGM loop when no file exists and releases it cleanly", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const played = await soundManager.playBgm("snap-pang");
    assert.equal(played, true);
    assert.deepEqual(soundManager.getBgmState(), {
      trackKey: "snap-pang",
      kind: "procedural",
      claims: 1,
    });
    soundManager.stopBgm({ fadeOutMs: 0 });
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, null);
    assert.equal(soundManager.getBgmState().claims, 0);
  });

  it("stacks BGM claims, crossfades variants and returns to the previous track", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const lobby = soundManager.requestBgm("lobby");
    assert.equal(soundManager.getBgmState().trackKey, "lobby");
    const mafia = soundManager.requestBgm("mafia", { variant: "night" });
    assert.equal(soundManager.getBgmState().trackKey, "mafia-night");
    soundManager.updateBgm(mafia, { variant: "day" });
    assert.equal(soundManager.getBgmState().trackKey, "mafia-day");
    soundManager.releaseBgm(mafia, { fadeOutMs: 0 });
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, "lobby");
    soundManager.releaseBgm(lobby, { fadeOutMs: 0 });
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, null);
  });

  it("keeps the loop playing across a keyed remount (release + same-track request)", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const first = soundManager.requestBgm("temperature");
    const before = soundManager.getBgmState();
    soundManager.releaseBgm(first);
    const second = soundManager.requestBgm("temperature");
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, "temperature");
    assert.equal(before.trackKey, "temperature");
    soundManager.releaseBgm(second, { fadeOutMs: 0 });
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, null);
  });

  it("keeps the selected game track in sync through previews, phases and mute", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const stage = soundManager.requestBgm("mafia", { variant: "day" });
    const context = soundManager.requestBgm("mafia", { scope: "context" });
    assert.equal(soundManager.getSelectedBgmKey(), "mafia-day");
    assert.equal(soundManager.getBgmState().trackKey, "mafia-day");

    const preview = soundManager.requestBgm("drawing", { scope: "preview" });
    assert.equal(soundManager.getBgmState().trackKey, "drawing");
    assert.equal(soundManager.getSelectedBgmKey(), "mafia-day");
    soundManager.releaseBgm(preview);
    await Promise.resolve();
    assert.equal(soundManager.getBgmState().trackKey, "mafia-day");

    soundManager.updateSettings({ muted: true });
    soundManager.releaseBgm(stage);
    await Promise.resolve();
    assert.equal(soundManager.getSelectedBgmKey(), "mafia-night");
    assert.equal(soundManager.getBgmState().trackKey, null);

    soundManager.updateSettings({ muted: false });
    assert.equal(soundManager.getBgmState().trackKey, "mafia-night");
    soundManager.releaseBgm(context);
    await Promise.resolve();
    assert.equal(soundManager.getSelectedBgmKey(), null);
  });

  it("keeps BGM off for room participants until they choose, without touching SFX", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    soundManager.updateSettings({ bgmTouched: false });
    soundManager.setBgmRole("player");
    assert.equal(soundManager.getSettings().bgmEnabled, false);
    const token = soundManager.requestBgm("toast");
    assert.equal(soundManager.getBgmState().trackKey, null);
    assert.equal(soundManager.play("ui_click", { throttleMs: 0 }), true);
    soundManager.toggleBgm();
    assert.equal(soundManager.getSettings().bgmEnabled, true);
    assert.equal(soundManager.getSettings().bgmTouched, true);
    assert.equal(soundManager.getBgmState().trackKey, "toast");
    soundManager.releaseBgm(token, { fadeOutMs: 0 });
    await Promise.resolve();
    soundManager.setBgmRole("solo");
  });

  it("resolves dropped-in audio files from the build-time manifest", () => {
    setGameAudioFilesForTesting([
      "bgm/drawing.mp3",
      "sfx/explosion.mp3",
      "sfx/toast/glass_clink.ogg",
    ]);
    try {
      assert.equal(resolveBgmFile(GAME_AUDIO_CONFIG.drawing!.bgm!), "/audio/bgm/drawing.mp3");
      // Clocktower keeps the live production soundtrack via an explicit path.
      assert.equal(
        resolveBgmFile(GAME_AUDIO_CONFIG.clocktower!.bgm!),
        "/games/clocktower/clockwork-chase.mp3",
      );
      assert.equal(resolveBgmFile(GAME_AUDIO_CONFIG.toast!.bgm!), null);
      assert.equal(resolveSfxFile("explosion", "snap-pang"), "/audio/sfx/explosion.mp3");
      assert.equal(resolveSfxFile("glass_clink", "toast"), "/audio/sfx/toast/glass_clink.ogg");
      assert.equal(resolveSfxFile("glass_clink", "auction"), null);
    } finally {
      setGameAudioFilesForTesting(null);
    }
  });

  it("triggers sound + haptics safely via Juice Helper and respects mute/haptics toggles", () => {
    const { vibrates } = installBrowserMocks();
    const res = juice.win();
    assert.equal(res.soundPlayed, true);
    assert.equal(res.vibrated, true);
    assert.deepEqual(vibrates[vibrates.length - 1], [25, 45, 65]);

    const pen = triggerJuice({
      sound: "slot_penalty",
      soundOptions: { throttleMs: 0 },
      vibrate: 50,
    });
    assert.equal(pen.soundPlayed, true);
    assert.equal(pen.vibrated, true);

    // Disable haptics -> vibrate becomes safe no-op
    soundManager.updateSettings({ hapticsEnabled: false });
    assert.equal(triggerVibrate(30), false);
  });
});
