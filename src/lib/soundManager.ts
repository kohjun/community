"use client";

import { useSyncExternalStore } from "react";
import { FileBgmVoice, ProceduralBgmVoice, type BgmVoice } from "./audio/bgmEngine";
import { BGM_MOODS } from "./audio/bgmMoods";
import {
  computeBeepProfile,
  computeClankFrequency,
  computeCountdownFrequency,
  computePegHitFrequency,
  SFX_THROTTLE_MS,
  synthesizeSfx,
} from "./audio/sfxPresets";
import { SynthKit } from "./audio/synthKit";
import {
  GAME_AUDIO_CONFIG,
  resolveBgmFile,
  resolveBgmTrack,
  resolveSfxFile,
  type GameAudioEntry,
  type GameBgmTrackConfig,
  type SoundEventKey,
} from "./gameAudioConfig";

export {
  GAME_AUDIO_CONFIG,
  computeBeepProfile,
  computeClankFrequency,
  computeCountdownFrequency,
  computePegHitFrequency,
  type GameAudioEntry,
  type SoundEventKey,
};

export interface SoundSettings {
  /** Master mute toggle (silences both BGM and SFX immediately). */
  muted: boolean;
  /** Individual BGM toggle (effective value — see `bgmTouched`). */
  bgmEnabled: boolean;
  /** Individual SFX toggle. */
  sfxEnabled: boolean;
  /** BGM volume in [0, 1]. */
  bgmVolume: number;
  /** SFX volume in [0, 1]. */
  sfxVolume: number;
  /** Mobile haptic vibration toggle. */
  hapticsEnabled: boolean;
  /**
   * Whether the user explicitly chose a BGM setting. Until then BGM follows the device role:
   * hosts / solo devices play BGM, room participants default to SFX-only so a table full of
   * phones never plays several unsynced loops at once.
   */
  bgmTouched: boolean;
}

/** Device role used for the participant BGM default. */
export type BgmRole = "solo" | "host" | "player";
export type BgmScope = "context" | "stage" | "preview";

export interface PlaySoundOptions {
  /** Scales perceived loudness in [0.1, 1.5]. Defaults to 0.85. */
  intensity?: number;
  /** Explicit pitch / combo step (auto-climbs for peg_hit, metal_clank, combo_sparkle when omitted). */
  pitchStep?: number;
  /** Remaining countdown seconds for `countdown_tick` / `countdown_beep` (lower = higher, faster). */
  remainingSeconds?: number;
  /** Active game key used for file overrides (`public/audio/sfx/<gameId>/<key>.*`). */
  gameId?: string;
  /** Per-event throttle window in ms (clamped to [0, 1000]). */
  throttleMs?: number;
}

export interface PlayBgmOptions {
  fadeInMs?: number;
  fadeOutMs?: number;
  /** Named track variant from `GAME_AUDIO_CONFIG[gameId].variants`. */
  variant?: string | null;
  /** 0..1 tension layer level for procedural loops. */
  intensity?: number;
  scope?: BgmScope;
}

interface BgmClaim {
  token: number;
  gameId: string;
  variant: string | null;
  intensity: number;
  scope: BgmScope;
}

const STORAGE_KEY = "sliper.audio.settings.v1";
const DEFAULT_THROTTLE_MS = 40;

export const DEFAULT_SOUND_SETTINGS: Readonly<SoundSettings> = {
  muted: false,
  bgmEnabled: true,
  sfxEnabled: true,
  bgmVolume: 0.45,
  sfxVolume: 0.8,
  hapticsEnabled: true,
  bgmTouched: false,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function normalizeSettings(raw: Partial<SoundSettings> | null | undefined): SoundSettings {
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  const num = (v: unknown, fallback: number) => (typeof v === "number" ? clamp(v, 0, 1) : fallback);
  return {
    muted: bool(raw?.muted, DEFAULT_SOUND_SETTINGS.muted),
    bgmEnabled: bool(raw?.bgmEnabled, DEFAULT_SOUND_SETTINGS.bgmEnabled),
    sfxEnabled: bool(raw?.sfxEnabled, DEFAULT_SOUND_SETTINGS.sfxEnabled),
    bgmVolume: num(raw?.bgmVolume, DEFAULT_SOUND_SETTINGS.bgmVolume),
    sfxVolume: num(raw?.sfxVolume, DEFAULT_SOUND_SETTINGS.sfxVolume),
    hapticsEnabled: bool(raw?.hapticsEnabled, DEFAULT_SOUND_SETTINGS.hapticsEnabled),
    bgmTouched: bool(raw?.bgmTouched, DEFAULT_SOUND_SETTINGS.bgmTouched),
  };
}

function sameSettings(a: SoundSettings, b: SoundSettings): boolean {
  return (
    a.muted === b.muted &&
    a.bgmEnabled === b.bgmEnabled &&
    a.sfxEnabled === b.sfxEnabled &&
    a.bgmVolume === b.bgmVolume &&
    a.sfxVolume === b.sfxVolume &&
    a.hapticsEnabled === b.hapticsEnabled &&
    a.bgmTouched === b.bgmTouched
  );
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export class SoundManager {
  private static instance: SoundManager | null = null;

  private ctx: AudioContext | null = null;
  private kit: SynthKit | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private duckGain: GainNode | null = null;

  /** Persisted user preferences. */
  private stored: SoundSettings = { ...DEFAULT_SOUND_SETTINGS };
  /** Effective settings snapshot exposed to React (BGM resolved against the device role). */
  private snapshot: SoundSettings = { ...DEFAULT_SOUND_SETTINGS };
  private role: BgmRole = "solo";
  private hydrated = false;
  private listeners = new Set<() => void>();
  private unlockInstalled = false;
  private lifecycleInstalled = false;
  private unlocked = false;
  private pageHidden = false;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;

  private lastPlayedAt = new Map<string, number>();
  private combos = new Map<string, { step: number; at: number }>();

  private activeGameId = "default";
  private bufferCache = new Map<string, AudioBuffer | null>();
  private pendingLoads = new Map<string, Promise<AudioBuffer | null>>();

  private claims: BgmClaim[] = [];
  private selectedBgmKey: string | null = null;
  private claimSeq = 0;
  private legacyClaim: number | null = null;
  private voice: BgmVoice | null = null;
  private voiceTrackKey: string | null = null;
  private voiceLoad = 0;
  private duckReasons = new Map<string, number>();

  private constructor() {
    this.hydrateFromStorage();
  }

  static getInstance(): SoundManager {
    if (!SoundManager.instance) {
      SoundManager.instance = new SoundManager();
    }
    return SoundManager.instance;
  }

  // ───────────────────────── Settings ─────────────────────────

  private hydrateFromStorage(): void {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) this.stored = normalizeSettings(JSON.parse(raw) as Partial<SoundSettings>);
    } catch {
      // Ignore storage access errors in private browsing or restricted contexts.
    }
    this.snapshot = this.computeSnapshot();
  }

  private computeSnapshot(): SoundSettings {
    const bgmEnabled = this.stored.bgmTouched ? this.stored.bgmEnabled : this.role !== "player";
    return { ...this.stored, bgmEnabled };
  }

  private persistSettings(): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.stored));
    } catch {
      // Ignore quota / private browsing errors.
    }
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Never allow subscriber errors to break audio control.
      }
    }
  }

  /** Recomputes the effective snapshot; applies gains / BGM and notifies React when it changed. */
  private refresh(): void {
    const next = this.computeSnapshot();
    if (sameSettings(next, this.snapshot)) return;
    this.snapshot = next;
    this.applyGains();
    this.syncBgm();
    this.emitChange();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.hydrateFromStorage();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSettings = (): SoundSettings => {
    this.hydrateFromStorage();
    return this.snapshot;
  };

  updateSettings(patch: Partial<SoundSettings>): SoundSettings {
    this.hydrateFromStorage();
    const touchesBgm = patch.bgmEnabled !== undefined || patch.bgmVolume !== undefined;
    const next = normalizeSettings({
      ...this.stored,
      ...patch,
      ...(touchesBgm && patch.bgmTouched === undefined ? { bgmTouched: true } : {}),
    });
    if (sameSettings(next, this.stored)) return this.snapshot;
    this.stored = next;
    this.persistSettings();
    this.refresh();
    return this.snapshot;
  }

  toggleMute(): boolean {
    const next = this.updateSettings({ muted: !this.snapshot.muted });
    if (!next.muted && next.sfxEnabled) {
      this.unlockAudio();
      this.play("ui_click", { throttleMs: 0, intensity: 0.75 });
    }
    return next.muted;
  }

  toggleBgm(): boolean {
    return this.updateSettings({ bgmEnabled: !this.snapshot.bgmEnabled }).bgmEnabled;
  }

  toggleSfx(): boolean {
    const next = this.updateSettings({ sfxEnabled: !this.snapshot.sfxEnabled });
    if (next.sfxEnabled && !next.muted) {
      this.unlockAudio();
      this.play("ui_click", { throttleMs: 0, intensity: 0.75 });
    }
    return next.sfxEnabled;
  }

  setBgmVolume(volume: number): void {
    const clamped = clamp(volume, 0, 1);
    this.updateSettings({
      bgmVolume: clamped,
      ...(clamped > 0 && !this.snapshot.bgmEnabled ? { bgmEnabled: true } : {}),
    });
  }

  setSfxVolume(volume: number): void {
    const clamped = clamp(volume, 0, 1);
    this.updateSettings({
      sfxVolume: clamped,
      ...(clamped > 0 && !this.snapshot.sfxEnabled ? { sfxEnabled: true } : {}),
    });
  }

  /** Sets the device role for the participant BGM default (no effect once the user chose). */
  setBgmRole(role: BgmRole): void {
    this.hydrateFromStorage();
    if (this.role === role) return;
    this.role = role;
    this.refresh();
  }

  setActiveGame(gameId: string): void {
    this.activeGameId = gameId || "default";
  }

  // ───────────────────────── Unlock & lifecycle ─────────────────────────

  /**
   * Registers one-time global gesture listeners to unlock iOS Safari & Mobile Chrome audio
   * on the very first user tap, click, or key press, plus page lifecycle listeners.
   */
  installAutoUnlock(): void {
    this.installLifecycle();
    if (this.unlockInstalled || typeof window === "undefined") return;
    this.unlockInstalled = true;

    const gestures = ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const;
    const handleGesture = (event: Event) => {
      if (!event.isTrusted) return;
      if (event.type === "pointerdown" && "pointerType" in event && event.pointerType !== "mouse")
        return;
      this.unlockAudio();
      if (this.ctx?.state === "running") {
        for (const gesture of gestures) window.removeEventListener(gesture, handleGesture, true);
      }
    };

    for (const gesture of gestures) {
      window.addEventListener(gesture, handleGesture, { capture: true, passive: true });
    }
  }

  /**
   * Stops BGM instantly when the tab is hidden / the page is frozen or unloaded, and resumes it
   * when the page becomes visible again (if a game still requests it).
   */
  private installLifecycle(): void {
    if (
      this.lifecycleInstalled ||
      typeof document === "undefined" ||
      typeof window === "undefined"
    ) {
      return;
    }
    this.lifecycleInstalled = true;
    const onVisibility = () => this.setPageHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", () => this.setPageHidden(true));
    window.addEventListener("pageshow", () =>
      this.setPageHidden(document.visibilityState === "hidden"),
    );
    this.pageHidden = document.visibilityState === "hidden";
  }

  private setPageHidden(hidden: boolean): void {
    if (this.pageHidden === hidden) return;
    this.pageHidden = hidden;
    if (this.suspendTimer !== null) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (hidden) {
      this.syncBgm(90);
      // Suspend the whole graph shortly after the fade so no tail leaks while backgrounded.
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        if (this.pageHidden && this.ctx?.state === "running")
          void this.ctx.suspend().catch(() => {});
      }, 220);
      return;
    }
    if (this.ctx?.state === "suspended") void this.ctx.resume().catch(() => {});
    this.syncBgm();
  }

  /** Whether the browser will let us start audio (avoids autoplay warnings before a gesture). */
  private hasUserActivation(): boolean {
    if (this.unlocked) return true;
    if (typeof navigator === "undefined") return false;
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
      .userActivation;
    if (activation && typeof activation.hasBeenActive === "boolean")
      return activation.hasBeenActive;
    return true;
  }

  /**
   * Unlocks Web Audio on iOS Safari / Mobile Chrome by resuming the AudioContext and playing a
   * 1-sample silent buffer inside the user gesture stack. Starts any BGM waiting for a gesture.
   */
  unlockAudio(): boolean {
    const ctx = this.ensureGraph();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended" && !this.pageHidden) {
        void ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        this.unlocked = true;
        this.syncBgm();
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Lazily builds AudioContext → [sfx bus, bgm → duck bus] → compressor → master. */
  private ensureGraph(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        // Brickwall-ish protection so 20+ simultaneous impacts never clip or distort.
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);

        const masterGain = ctx.createGain();
        const sfxGain = ctx.createGain();
        const bgmGain = ctx.createGain();
        const duckGain = ctx.createGain();

        duckGain.connect(bgmGain);
        sfxGain.connect(compressor);
        bgmGain.connect(compressor);
        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        this.ctx = ctx;
        this.kit = new SynthKit(ctx);
        this.masterGain = masterGain;
        this.sfxGain = sfxGain;
        this.bgmGain = bgmGain;
        this.duckGain = duckGain;
        this.applyGains();
        this.applyDuck();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === "suspended" && !this.pageHidden && this.hasUserActivation()) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const s = this.snapshot;
    const masterTarget = s.muted ? 0 : 1;
    const sfxTarget = s.sfxEnabled ? s.sfxVolume : 0;
    const bgmTarget = s.bgmEnabled ? s.bgmVolume : 0;

    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.015);
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.015);
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.03);
    } catch {
      this.masterGain.gain.value = masterTarget;
      this.sfxGain.gain.value = sfxTarget;
      this.bgmGain.gain.value = bgmTarget;
    }
  }

  // ───────────────────────── SFX ─────────────────────────

  /** Checks per-event throttling to prevent distortion on rapid / simultaneous triggers. */
  shouldThrottle(eventKey: string, atMs: number, throttleMs = DEFAULT_THROTTLE_MS): boolean {
    const windowMs = clamp(throttleMs, 0, 1000);
    if (windowMs <= 0) return false;
    const prev = this.lastPlayedAt.get(eventKey);
    if (prev !== undefined && atMs - prev < windowMs) {
      return true;
    }
    this.lastPlayedAt.set(eventKey, atMs);
    return false;
  }

  /** Resets throttle / combo state (call on new rounds). */
  resetComboState(): void {
    this.combos.clear();
    this.lastPlayedAt.clear();
  }

  private comboStep(key: string, resetMs: number, maxStep: number, atMs: number): number {
    const prev = this.combos.get(key);
    const step = prev && atMs - prev.at <= resetMs ? Math.min(maxStep, prev.step + 1) : 0;
    this.combos.set(key, { step, at: atMs });
    return step;
  }

  /**
   * Loads & decodes an audio file. Missing files or decode errors are cached as `null`
   * without logging console errors.
   */
  private async loadAudioBuffer(src: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(src)) {
      return this.bufferCache.get(src) ?? null;
    }
    const inflight = this.pendingLoads.get(src);
    if (inflight) return inflight;

    const ctx = this.ensureGraph();
    if (!ctx || typeof fetch !== "function") {
      this.bufferCache.set(src, null);
      return null;
    }

    const promise = (async () => {
      try {
        const response = await fetch(src, { cache: "force-cache" });
        if (!response.ok) {
          this.bufferCache.set(src, null);
          return null;
        }
        const arrayBuf = await response.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.bufferCache.set(src, decoded);
        return decoded;
      } catch {
        this.bufferCache.set(src, null);
        return null;
      } finally {
        this.pendingLoads.delete(src);
      }
    })();

    this.pendingLoads.set(src, promise);
    return promise;
  }

  /** Plays a sound event (custom file when present, otherwise instant Web Audio synthesis). */
  play(key: SoundEventKey, options?: PlaySoundOptions): boolean {
    this.hydrateFromStorage();
    const s = this.snapshot;
    if (s.muted || !s.sfxEnabled || s.sfxVolume <= 0 || this.pageHidden) return false;
    if (!this.hasUserActivation()) return false;

    const atMs = nowMs();
    const throttleWindow = options?.throttleMs ?? SFX_THROTTLE_MS[key] ?? DEFAULT_THROTTLE_MS;
    if (this.shouldThrottle(key, atMs, throttleWindow)) return false;

    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxGain || !this.kit) return false;

    const intensity = clamp(options?.intensity ?? 0.85, 0.1, 1.5);
    const customSrc = resolveSfxFile(key, options?.gameId ?? this.activeGameId);

    if (customSrc) {
      const cached = this.bufferCache.get(customSrc);
      if (cached) {
        this.playBufferOnSfxBus(ctx, cached, intensity, options?.pitchStep);
        return true;
      }
      if (!this.bufferCache.has(customSrc)) {
        // Prefetch for next time while synthesizing now for zero latency.
        void this.loadAudioBuffer(customSrc);
      }
    }

    try {
      synthesizeSfx(key, {
        kit: this.kit,
        dest: this.sfxGain,
        intensity,
        options: {
          ...(options?.pitchStep !== undefined ? { pitchStep: options.pitchStep } : {}),
          ...(options?.remainingSeconds !== undefined
            ? { remainingSeconds: options.remainingSeconds }
            : {}),
        },
        comboStep: (comboKey, resetMs, maxStep) => this.comboStep(comboKey, resetMs, maxStep, atMs),
      });
    } catch {
      return false;
    }
    return true;
  }

  private playBufferOnSfxBus(
    ctx: AudioContext,
    buffer: AudioBuffer,
    intensity: number,
    pitchStep?: number,
  ): void {
    if (!this.sfxGain) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    if (typeof pitchStep === "number" && pitchStep !== 0) {
      src.playbackRate.setValueAtTime(
        clamp(Math.pow(2, pitchStep / 12), 0.65, 2.0),
        ctx.currentTime,
      );
    }
    gain.gain.setValueAtTime(clamp(intensity, 0.1, 1.3), ctx.currentTime);
    src.connect(gain);
    gain.connect(this.sfxGain);
    src.start(ctx.currentTime);
  }

  // ───────────────────────── BGM ─────────────────────────

  /**
   * Requests BGM for a game. A manual preview overrides the stage track, which overrides the
   * surrounding game track. Within a scope the most recent request wins.
   */
  requestBgm(gameId: string, options?: PlayBgmOptions): number {
    this.hydrateFromStorage();
    this.installLifecycle();
    const token = ++this.claimSeq;
    this.claims.push({
      token,
      gameId,
      variant: options?.variant ?? null,
      intensity: clamp(options?.intensity ?? 0, 0, 1),
      scope: options?.scope ?? "stage",
    });
    this.syncBgm(options?.fadeOutMs);
    return token;
  }

  /** Updates a BGM claim's variant (crossfades) or tension intensity. */
  updateBgm(token: number, patch: { variant?: string | null; intensity?: number }): void {
    const claim = this.claims.find((c) => c.token === token);
    if (!claim) return;
    if (patch.variant !== undefined) claim.variant = patch.variant ?? null;
    if (patch.intensity !== undefined) claim.intensity = clamp(patch.intensity, 0, 1);
    this.syncBgm();
  }

  /**
   * Releases a BGM claim; fades out (or back to the previous claim's track). The reconcile is
   * deferred by a microtask so a keyed remount (release + re-request of the same track in one
   * React commit) keeps the loop playing seamlessly instead of restarting it.
   */
  releaseBgm(token: number, options?: { fadeOutMs?: number }): void {
    const before = this.claims.length;
    this.claims = this.claims.filter((c) => c.token !== token);
    if (this.claims.length === before) return;
    const fadeOutMs = options?.fadeOutMs;
    const reconcile = () => this.syncBgm(fadeOutMs);
    if (typeof queueMicrotask === "function") queueMicrotask(reconcile);
    else void Promise.resolve().then(reconcile);
  }

  /** Legacy single-slot API: plays a game's BGM (procedural loop until a file exists). */
  async playBgm(gameId: string, options?: PlayBgmOptions): Promise<boolean> {
    this.setActiveGame(gameId);
    const previous = this.legacyClaim;
    this.legacyClaim = this.requestBgm(gameId, options);
    if (previous !== null) this.releaseBgm(previous, { fadeOutMs: options?.fadeOutMs ?? 0 });
    return this.voiceTrackKey !== null;
  }

  /** Legacy single-slot API: stops the BGM started with `playBgm`. */
  stopBgm(options?: { fadeOutMs?: number }): void {
    if (this.legacyClaim === null) return;
    const token = this.legacyClaim;
    this.legacyClaim = null;
    this.releaseBgm(token, options);
  }

  /** Drops every BGM request immediately (used on hard teardown). */
  stopAllBgm(options?: { fadeOutMs?: number }): void {
    this.claims = [];
    this.legacyClaim = null;
    this.syncBgm(options?.fadeOutMs ?? 120);
  }

  /** Current BGM state (for debugging / tests). */
  getBgmState(): { trackKey: string | null; kind: BgmVoice["kind"] | null; claims: number } {
    return {
      trackKey: this.voiceTrackKey,
      kind: this.voice?.kind ?? null,
      claims: this.claims.length,
    };
  }

  /** The game soundtrack selected by the current route or stage, including when muted. */
  getSelectedBgmKey = (): string | null => this.selectedBgmKey;

  /**
   * Ducks the BGM bus by `depth` (0 = none, 1 = silent) for a named reason
   * (e.g. "speech" during talking phases, "media" while a quiz clip plays). `null` clears it.
   */
  setBgmDuck(reason: string, depth: number | null): void {
    if (depth === null || depth <= 0) this.duckReasons.delete(reason);
    else this.duckReasons.set(reason, clamp(depth, 0, 1));
    this.applyDuck();
  }

  private applyDuck(): void {
    if (!this.ctx || !this.duckGain) return;
    let depth = 0;
    for (const value of this.duckReasons.values()) depth = Math.max(depth, value);
    const target = Math.max(0.0001, 1 - depth);
    try {
      this.duckGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.duckGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    } catch {
      this.duckGain.gain.value = target;
    }
  }

  private canPlayBgm(): boolean {
    const s = this.snapshot;
    return (
      !s.muted && s.bgmEnabled && s.bgmVolume > 0 && !this.pageHidden && this.hasUserActivation()
    );
  }

  private trackFor(
    claim: BgmClaim | undefined,
  ): { claim: BgmClaim; track: GameBgmTrackConfig } | null {
    if (!claim) return null;
    const track = resolveBgmTrack(claim.gameId, claim.variant);
    return track ? { claim, track } : null;
  }

  private stopVoice(fadeOutMs: number): void {
    this.voiceLoad++;
    this.voiceTrackKey = null;
    const voice = this.voice;
    this.voice = null;
    voice?.stop(clamp(fadeOutMs, 0, 4000) / 1000);
  }

  /** Reconciles the playing voice with the top claim + settings + page visibility. */
  private syncBgm(fadeOutMs?: number): void {
    const latest: Partial<Record<BgmScope, BgmClaim>> = {};
    for (const claim of this.claims) latest[claim.scope] = claim;
    const game = this.trackFor(latest.stage) ?? this.trackFor(latest.context);
    const selected = game?.track.key ?? null;
    if (this.selectedBgmKey !== selected) {
      this.selectedBgmKey = selected;
      this.emitChange();
    }
    const top = this.trackFor(latest.preview) ?? game;
    if (!top || !this.canPlayBgm()) {
      if (this.voiceTrackKey !== null) this.stopVoice(fadeOutMs ?? top?.track.fadeOutMs ?? 450);
      return;
    }
    const { claim, track } = top;
    if (this.voiceTrackKey === track.key) {
      this.voice?.setIntensity(claim.intensity);
      return;
    }
    const ctx = this.ensureGraph();
    if (!ctx || !this.duckGain || !this.kit) return;

    const fadeOut = fadeOutMs ?? track.fadeOutMs ?? 600;
    const fadeInSec = clamp(track.fadeInMs ?? 900, 20, 5000) / 1000;
    const volume = clamp(track.volume ?? 0.45, 0.05, 1);
    this.stopVoice(fadeOut);
    this.voiceTrackKey = track.key;
    const load = this.voiceLoad;

    const startVoice = (voice: BgmVoice) => {
      voice.setIntensity(claim.intensity);
      this.voice = voice;
      voice.start(fadeInSec);
    };
    const procedural = () =>
      new ProceduralBgmVoice(this.kit!, this.duckGain!, BGM_MOODS[track.mood], track.key, volume);

    const fileSrc = resolveBgmFile(track);
    if (!fileSrc) {
      startVoice(procedural());
      return;
    }
    void this.loadAudioBuffer(fileSrc).then((buffer) => {
      if (load !== this.voiceLoad || this.voiceTrackKey !== track.key || !this.duckGain) return;
      startVoice(
        buffer ? new FileBgmVoice(ctx, this.duckGain, buffer, track.key, volume) : procedural(),
      );
    });
  }
}

export const soundManager = SoundManager.getInstance();

/** React hook subscribed to SoundManager settings via useSyncExternalStore (SSR-safe). */
export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(
    soundManager.subscribe,
    soundManager.getSettings,
    () => DEFAULT_SOUND_SETTINGS,
  );
}

export function useSelectedBgmKey(): string | null {
  return useSyncExternalStore(soundManager.subscribe, soundManager.getSelectedBgmKey, () => null);
}
