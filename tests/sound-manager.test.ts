import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { setImmediate as settleAudio } from "node:timers/promises";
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
  gain = new MockAudioParam();
}

class MockBufferSourceNode extends MockNode {
  buffer: unknown = null;
  loop = false;
  playbackRate = new MockAudioParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  start(time: number) {
    this.startedAt = time;
  }
  stop(time: number) {
    this.stoppedAt = time;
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

  it("keeps the selected game track in sync through phase changes and mute", async () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const stage = soundManager.requestBgm("mafia", { variant: "day" });
    const context = soundManager.requestBgm("mafia", { scope: "context" });
    assert.equal(soundManager.getSelectedBgmKey(), "mafia-day");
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

  it("keeps the five game sound sets separate from shared room cues", () => {
    const sets: Record<string, SoundEventKey[]> = {
      racing: ["countdown_beep", "start_chime", "metal_clank", "wind_lift", "fanfare_win"],
      "ice-brawl": ["countdown_beep", "start_chime", "wind_lift", "fanfare_win"],
      witness: ["countdown_beep", "shutter", "vote_lock", "correct_chime", "wrong_buzz"],
      "secret-mission": ["start_chime", "reveal_sting", "fanfare_win"],
      foley: ["morph_pop", "combo_sparkle", "vote_lock"],
    };
    const files = Object.entries(sets).flatMap(([game, cues]) =>
      cues.flatMap((key) => [`sfx/${game}/${key}.mp3`, `sfx/${key}.mp3`]),
    );
    setGameAudioFilesForTesting(files);
    try {
      for (const [game, cues] of Object.entries(sets)) {
        for (const key of cues) {
          const file = `/audio/sfx/${game}/${key}.mp3`;
          assert.ok(existsSync("public" + file), file);
          assert.equal(resolveSfxFile(key, game), file);
          assert.equal(resolveSfxFile(key, "lobby"), `/audio/sfx/${key}.mp3`);
        }
      }
    } finally {
      setGameAudioFilesForTesting(null);
    }
  });

  it("retains the start animation without a second GO or a recorder cue", (t) => {
    const play = t.mock.method(soundManager, "play", () => true);
    const reset = t.mock.method(soundManager, "resetComboState");
    juice.start({ silent: true });
    assert.equal(reset.mock.callCount(), 1);
    assert.equal(play.mock.callCount(), 0);
    juice.start();
    assert.equal(play.mock.calls[0]?.arguments[0], "start_chime");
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

  it("plays the recorded first hit, coalesces loading hits and transposes successive combos", async (t) => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const now = performance.now();
    t.mock.method(performance, "now", () => now);
    const sources = t.mock.method(MockAudioContext.prototype, "createBufferSource");
    const oscillators = t.mock.method(MockAudioContext.prototype, "createOscillator");
    const fetch = t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(8)));
    setGameAudioFilesForTesting(["sfx/peg_hit.mp3", "sfx/countdown_beep.mp3"]);
    t.after(() => setGameAudioFilesForTesting(null));

    const playHit = () => soundManager.play("peg_hit", { throttleMs: 0 });
    playHit();
    playHit();
    assert.equal(oscillators.mock.callCount(), 0);
    await settleAudio();
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(sources.mock.callCount(), 1);
    const hitRate = sources.mock.calls[0]!.result!.playbackRate.value;
    assert.equal(hitRate, computePegHitFrequency(1) / computePegHitFrequency(0));
    playHit();
    assert.ok(sources.mock.calls[1]!.result!.playbackRate.value > hitRate);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(oscillators.mock.callCount(), 0);

    soundManager.play("countdown_beep", { remainingSeconds: 1, throttleMs: 0 });
    await settleAudio();
    const finalBeeps = sources.mock.calls.slice(2).map((call) => call.result!);
    const urgent = computeBeepProfile(1);
    assert.equal(finalBeeps.length, urgent.count);
    finalBeeps.forEach((source, index) => {
      assert.equal(source.startedAt, index * urgent.spacing);
      assert.equal(source.stoppedAt, index * urgent.spacing + urgent.duration);
      assert.ok(source.playbackRate.value > 1);
    });
  });

  it("discards a still-loading cue when muted or superseded by a later action", async (t) => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const firstAt = performance.now();
    let now = firstAt;
    t.mock.method(performance, "now", () => now);
    const sources = t.mock.method(MockAudioContext.prototype, "createBufferSource");
    const pending = new Map<string, (response: Response) => void>();
    t.mock.method(
      globalThis,
      "fetch",
      (url: RequestInfo | URL) =>
        new Promise<Response>((resolve) => pending.set(String(url), resolve)),
    );
    setGameAudioFilesForTesting(["sfx/card_flip.ogg", "sfx/vote_lock.ogg"]);
    t.after(() => setGameAudioFilesForTesting(null));

    soundManager.play("card_flip");
    now += 100;
    soundManager.play("vote_lock");
    pending.get("/audio/sfx/vote_lock.ogg")!(new Response(new Uint8Array(8)));
    await settleAudio();
    pending.get("/audio/sfx/card_flip.ogg")!(new Response(new Uint8Array(8)));
    await settleAudio();
    assert.equal(sources.mock.callCount(), 1);

    setGameAudioFilesForTesting(["sfx/glass_clink.ogg"]);
    soundManager.play("glass_clink");
    soundManager.updateSettings({ muted: true });
    soundManager.updateSettings({ muted: false });
    pending.get("/audio/sfx/glass_clink.ogg")!(new Response(new Uint8Array(8)));
    await settleAudio();
    assert.equal(sources.mock.callCount(), 1);
  });

  it("recovers recorded playback after a transient file failure", async (t) => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const oscillators = t.mock.method(MockAudioContext.prototype, "createOscillator");
    const sources = t.mock.method(MockAudioContext.prototype, "createBufferSource");
    let now = performance.now();
    t.mock.method(performance, "now", () => now);
    const fetch = t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(8)));
    fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
    setGameAudioFilesForTesting(["sfx/slot_win.ogg"]);
    t.after(() => setGameAudioFilesForTesting(null));
    soundManager.play("slot_win");
    await settleAudio();
    assert.ok(oscillators.mock.callCount() > 0);
    const fallbackSources = sources.mock.callCount();
    now += 6000;
    soundManager.play("slot_win");
    await settleAudio();
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(sources.mock.callCount(), fallbackSources + 1);
  });

  it("plays the new game tracks as independent file loops and clears Foley before recording", async (t) => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const games = ["racing", "ice-brawl", "witness", "secret-mission", "foley"];
    const sources = t.mock.method(MockAudioContext.prototype, "createBufferSource");
    const fetched: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string) => {
      fetched.push(String(url));
      return new Response(new Uint8Array(8));
    });
    setGameAudioFilesForTesting(games.map((key) => "bgm/" + key + ".mp3"));
    t.after(() => setGameAudioFilesForTesting(null));
    for (const key of games) {
      const claim = soundManager.requestBgm(key, { scope: "context" });
      if (key === "foley") {
        assert.equal(soundManager.getSelectedBgmKey(), null);
        soundManager.updateBgm(claim, { variant: "lobby" });
      }
      await settleAudio();
      assert.equal(soundManager.getBgmState().trackKey, key);
      assert.equal(soundManager.getBgmState().kind, "file");
      assert.equal(fetched.at(-1), "/audio/bgm/" + key + ".mp3");
      const source = sources.mock.calls.at(-1)!.result!;
      assert.equal(source.loop, true);
      if (key === "foley") {
        soundManager.updateBgm(claim, { variant: null });
        assert.equal(soundManager.getSelectedBgmKey(), null);
        assert.notEqual(source.stoppedAt, null);
        assert.equal(soundManager.getBgmState().trackKey, null);
      }
      soundManager.releaseBgm(claim);
      await settleAudio();
      assert.notEqual(source.stoppedAt, null);
    }
  });

  it("keeps the Foley room quiet when a lobby file is unavailable", () => {
    installBrowserMocks();
    soundManager.unlockAudio();
    setGameAudioFilesForTesting([]);
    const token = soundManager.requestBgm("foley", { variant: "lobby" });
    assert.equal(soundManager.getBgmState().kind, null);
    assert.equal(soundManager.getBgmState().trackKey, null);
    soundManager.releaseBgm(token);
    setGameAudioFilesForTesting(null);
  });

  it("loops decoded music, responds to track intensity and releases the file voice", async (t) => {
    installBrowserMocks();
    soundManager.unlockAudio();
    const sources = t.mock.method(MockAudioContext.prototype, "createBufferSource");
    const filters = t.mock.method(MockAudioContext.prototype, "createBiquadFilter");
    t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array(8)));
    setGameAudioFilesForTesting(["bgm/auction.mp3"]);
    t.after(() => setGameAudioFilesForTesting(null));
    const claim = soundManager.requestBgm("auction", { intensity: 0 });
    await settleAudio();
    assert.equal(soundManager.getBgmState().kind, "file");
    const source = sources.mock.calls[0]!.result!;
    const presence = filters.mock.calls[0]!.result!;
    assert.equal(source.loop, true);
    assert.equal(presence.gain.value, 0);
    soundManager.updateBgm(claim, { intensity: 1 });
    assert.ok(presence.gain.value > 0);
    assert.equal(sources.mock.callCount(), 1);
    soundManager.releaseBgm(claim, { fadeOutMs: 0 });
    await settleAudio();
    assert.notEqual(source.stoppedAt, null);
    assert.equal(soundManager.getBgmState().trackKey, null);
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
