"use client";

import { soundManager, type PlaySoundOptions, type SoundEventKey } from "./soundManager";

/**
 * Visual + tactile "juice" utilities shared by every Sliper web game.
 *
 * All overlays are `pointer-events: none`, animate only `transform` / `opacity` (GPU-composited),
 * auto-remove themselves, respect `prefers-reduced-motion`, and are throttled / capped so rapid
 * triggers never stack into frame drops on 390px phones.
 *
 * Overlays render into the nearest `[data-juice-layer]` (see `<JuiceLayer>`), falling back to the
 * legacy `[data-juice-stage]` container. Shakes only ever move an element passed explicitly (or the
 * legacy stage), never a game root that contains sticky docks, maps, canvases or drag targets.
 */

export interface ShakeOptions {
  /** Element to shake; defaults to `[data-juice-stage]` or nothing if none present. */
  target?: HTMLElement | null;
  /** Peak pixel displacement (default 6). */
  intensity?: number;
  /** Animation duration in ms (default 180). */
  durationMs?: number;
}

export interface FlashOptions {
  /** Container / layer to overlay the flash on; defaults to the juice layer or stage. */
  target?: HTMLElement | null;
  /** CSS color for the flash pulse (default "#FFFFFF"). */
  color?: string;
  /** Peak opacity in [0.05, 0.55] (default 0.24). */
  opacity?: number;
  /** Duration in ms (default 170). */
  durationMs?: number;
}

export type VignetteTone = "danger" | "cold" | "warm" | "gold" | "spotlight" | "night";

export interface VignetteOptions {
  layer?: HTMLElement | null;
  tone: VignetteTone;
  /** Peak edge opacity in [0.1, 0.85] (default 0.55). */
  opacity?: number;
  /** Duration of one pulse in ms (default 620). */
  durationMs?: number;
  /** Number of pulses (default 1, max 4). */
  pulses?: number;
}

export type ParticleOrigin = HTMLElement | { x: number; y: number };

export interface ParticleOptions {
  layer?: HTMLElement | null;
  kind: "confetti" | "spark";
  /** Element (center) or fractional point inside the layer (0..1). Defaults: confetti top-center, spark center. */
  origin?: ParticleOrigin | null;
  /** Requested particle count (auto-reduced on narrow screens and capped globally). */
  count?: number;
  colors?: readonly string[];
}

export interface JuiceTriggerOptions {
  sound?: SoundEventKey;
  soundOptions?: PlaySoundOptions;
  shake?: boolean | ShakeOptions;
  flash?: boolean | FlashOptions;
  vignette?: VignetteOptions;
  particles?: ParticleOptions;
  /** Vibration duration(s) in ms (e.g. `18` or `[30, 40, 60]`), or `true` for a default 18ms pulse. */
  vibrate?: boolean | number | readonly number[];
}

/** Haptic vibration presets (ms patterns) tuned to stay subtle on phones. */
export const HAPTICS = {
  tap: 8,
  soft: 12,
  lock: 14,
  medium: 22,
  success: [18, 40, 28],
  fail: [36, 50, 36],
  heavy: [40, 30, 90],
  heartbeat: [14, 90, 10],
} as const;

const TONE_RGB: Record<VignetteTone, string> = {
  danger: "225, 29, 72",
  cold: "37, 99, 235",
  warm: "249, 115, 22",
  gold: "245, 158, 11",
  spotlight: "2, 6, 23",
  night: "30, 27, 75",
};

const CONFETTI_COLORS = ["#F59E0B", "#FB7185", "#34D399", "#60A5FA", "#A78BFA", "#FDE68A"];
const SPARK_COLORS = ["#FFFFFF", "#FDE68A", "#FBBF24"];
const MAX_ACTIVE_PARTICLES = 64;

let lastShakeAt = 0;
let lastFlashAt = 0;
const lastVignetteAt = new Map<VignetteTone, number>();
let activeParticles = 0;

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function resolveStageTarget(explicit?: HTMLElement | null): HTMLElement | null {
  if (explicit) return explicit;
  if (typeof document === "undefined" || typeof document.querySelector !== "function") return null;
  return document.querySelector<HTMLElement>("[data-juice-stage]");
}

interface RegisteredLayer {
  el: HTMLElement;
  /** 2 = container layer inside a game viewport, 1 = full-viewport fallback layer. */
  priority: number;
  seq: number;
}

const registeredLayers: RegisteredLayer[] = [];
let layerSeq = 0;

/** Registers a mounted `<JuiceLayer>` element as an overlay host. Returns the unregister fn. */
export function registerJuiceLayer(el: HTMLElement, priority: number): () => void {
  const entry: RegisteredLayer = { el, priority, seq: ++layerSeq };
  registeredLayers.push(entry);
  return () => {
    const idx = registeredLayers.indexOf(entry);
    if (idx >= 0) registeredLayers.splice(idx, 1);
  };
}

function topLayer(predicate: (layer: RegisteredLayer) => boolean): HTMLElement | null {
  let best: RegisteredLayer | null = null;
  for (const layer of registeredLayers) {
    if (!predicate(layer) || !layer.el.isConnected) continue;
    if (
      !best ||
      layer.priority > best.priority ||
      (layer.priority === best.priority && layer.seq > best.seq)
    ) {
      best = layer;
    }
  }
  return best?.el ?? null;
}

/**
 * Overlay host resolution: explicit element → game container layer → legacy `[data-juice-stage]`
 * (Clocktower) → full-viewport layer.
 */
function resolveLayer(explicit?: HTMLElement | null): HTMLElement | null {
  if (explicit) return explicit;
  const container = topLayer((l) => l.priority >= 2);
  if (container) return container;
  if (typeof document !== "undefined" && typeof document.querySelector === "function") {
    const stage = document.querySelector<HTMLElement>("[data-juice-stage]");
    if (stage) return stage;
  }
  return topLayer(() => true);
}

/** Appends an absolutely positioned, non-interactive overlay to a layer / stage. */
function mountOverlay(host: HTMLElement): HTMLDivElement {
  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.pointerEvents = "none";
  overlay.style.position = "absolute";
  overlay.style.inset = "0";
  overlay.style.borderRadius = "inherit";
  overlay.style.opacity = "0";
  overlay.style.willChange = "opacity";
  if (host.hasAttribute("data-juice-layer")) {
    overlay.style.zIndex = "1";
  } else {
    // Legacy stage containers: make them a positioning context once.
    if (window.getComputedStyle(host).position === "static") host.style.position = "relative";
    overlay.style.zIndex = "40";
  }
  host.appendChild(overlay);
  return overlay;
}

function animateAndRemove(
  el: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  fallbackMs: number,
): void {
  const cleanup = () => el.remove();
  if (typeof el.animate === "function") {
    try {
      const anim = el.animate(keyframes, options);
      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
      return;
    } catch {
      // Fall through to timeout cleanup.
    }
  }
  window.setTimeout(cleanup, fallbackMs);
}

/** Triggers mobile haptic vibration safely (no-op on unsupported browsers or when muted/disabled). */
export function triggerVibrate(pattern: boolean | number | readonly number[]): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  const settings = soundManager.getSettings();
  if (settings.muted || !settings.hapticsEnabled) return false;
  const normalized = pattern === true ? 18 : pattern === false ? 0 : pattern;
  if (normalized === 0 || (Array.isArray(normalized) && normalized.length === 0)) return false;
  try {
    return navigator.vibrate(typeof normalized === "number" ? normalized : [...normalized]);
  } catch {
    return false;
  }
}

/** Applies a short, non-destructive CSS transform shake via Web Animations API. */
export function triggerScreenShake(options?: ShakeOptions): boolean {
  if (typeof window === "undefined" || prefersReducedMotion()) return false;
  const t = now();
  if (t - lastShakeAt < 65) return false;

  const target = resolveStageTarget(options?.target);
  if (!target || typeof target.animate !== "function") return false;

  lastShakeAt = t;
  const px = Math.max(2, Math.min(18, options?.intensity ?? 6));
  const duration = Math.max(80, Math.min(480, options?.durationMs ?? 180));

  try {
    target.animate(
      [
        { transform: "translate3d(0, 0, 0)" },
        { transform: `translate3d(${-px}px, ${px * 0.45}px, 0)` },
        { transform: `translate3d(${px * 0.85}px, ${-px * 0.4}px, 0)` },
        { transform: `translate3d(${-px * 0.55}px, ${-px * 0.25}px, 0)` },
        { transform: `translate3d(${px * 0.3}px, ${px * 0.2}px, 0)` },
        { transform: "translate3d(0, 0, 0)" },
      ],
      { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    return true;
  } catch {
    return false;
  }
}

/** Renders a short translucent flash overlay inside the juice layer / stage and auto-removes it. */
export function triggerScreenFlash(options?: FlashOptions): boolean {
  if (typeof document === "undefined" || prefersReducedMotion()) return false;
  const t = now();
  if (t - lastFlashAt < 75) return false;

  const host = resolveLayer(options?.target);
  if (!host) return false;
  lastFlashAt = t;

  const opacity = Math.max(0.05, Math.min(0.55, options?.opacity ?? 0.24));
  const duration = Math.max(90, Math.min(500, options?.durationMs ?? 170));
  const overlay = mountOverlay(host);
  overlay.style.background = options?.color ?? "#FFFFFF";
  animateAndRemove(
    overlay,
    [{ opacity: 0 }, { opacity, offset: 0.18 }, { opacity: 0 }],
    { duration, easing: "ease-out" },
    duration,
  );
  return true;
}

/** Pulses a colored edge vignette (tension / danger / cold miss / warm hit / spotlight). */
export function triggerVignette(options: VignetteOptions): boolean {
  if (typeof document === "undefined") return false;
  const t = now();
  if (t - (lastVignetteAt.get(options.tone) ?? -Infinity) < 120) return false;
  const host = resolveLayer(options.layer);
  if (!host) return false;
  lastVignetteAt.set(options.tone, t);

  const rgb = TONE_RGB[options.tone];
  const peak = Math.max(0.1, Math.min(0.85, options.opacity ?? 0.55));
  const reduced = prefersReducedMotion();
  const duration = Math.max(200, Math.min(2400, options.durationMs ?? 620));
  const pulses = reduced ? 1 : Math.max(1, Math.min(4, Math.round(options.pulses ?? 1)));
  const overlay = mountOverlay(host);
  overlay.style.background = `radial-gradient(ellipse at center, rgba(${rgb}, 0) 48%, rgba(${rgb}, ${peak}) 100%)`;
  animateAndRemove(
    overlay,
    [{ opacity: 0 }, { opacity: reduced ? 0.6 : 1, offset: 0.3 }, { opacity: 0 }],
    { duration, iterations: pulses, easing: "ease-in-out" },
    duration * pulses,
  );
  return true;
}

function resolveOrigin(
  host: HTMLElement,
  origin: ParticleOrigin | null | undefined,
  fallback: { x: number; y: number },
): { x: number; y: number; width: number; height: number } {
  const rect = host.getBoundingClientRect();
  const width = rect.width || window.innerWidth;
  const height = rect.height || window.innerHeight;
  if (origin && typeof (origin as HTMLElement).getBoundingClientRect === "function") {
    const r = (origin as HTMLElement).getBoundingClientRect();
    return {
      x: r.left + r.width / 2 - rect.left,
      y: r.top + r.height / 2 - rect.top,
      width,
      height,
    };
  }
  const point = (origin as { x: number; y: number } | null | undefined) ?? fallback;
  return { x: point.x * width, y: point.y * height, width, height };
}

/** Bursts lightweight DOM confetti / sparks (transform + opacity only, globally capped). */
export function triggerParticles(options: ParticleOptions): number {
  if (typeof document === "undefined" || typeof window === "undefined" || prefersReducedMotion()) {
    return 0;
  }
  const host = resolveLayer(options.layer);
  if (!host) return 0;
  if (window.getComputedStyle(host).position === "static") host.style.position = "relative";

  const confetti = options.kind === "confetti";
  const geo = resolveOrigin(
    host,
    options.origin,
    confetti ? { x: 0.5, y: 0.12 } : { x: 0.5, y: 0.5 },
  );
  const narrow = geo.width < 520;
  let count = Math.round((options.count ?? (confetti ? 34 : 14)) * (narrow ? 0.6 : 1));
  count = Math.min(count, MAX_ACTIVE_PARTICLES - activeParticles);
  if (count <= 0) return 0;

  const colors = options.colors ?? (confetti ? CONFETTI_COLORS : SPARK_COLORS);
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.setAttribute("aria-hidden", "true");
    const size = confetti ? 5 + Math.random() * 5 : 4 + Math.random() * 4;
    Object.assign(el.style, {
      position: "absolute",
      left: `${geo.x - size / 2}px`,
      top: `${geo.y - size / 2}px`,
      width: `${size}px`,
      height: `${confetti ? size * 1.6 : size}px`,
      borderRadius: confetti ? "2px" : "999px",
      background: colors[i % colors.length]!,
      pointerEvents: "none",
      zIndex: "2",
      willChange: "transform, opacity",
      boxShadow: confetti ? "none" : "0 0 8px rgba(253, 230, 138, 0.9)",
    } satisfies Partial<CSSStyleDeclaration>);
    host.appendChild(el);
    activeParticles++;

    let keyframes: Keyframe[];
    let duration: number;
    if (confetti) {
      const dx = (Math.random() - 0.5) * geo.width * 0.9;
      const rise = -(0.08 + Math.random() * 0.18) * geo.height;
      const fall = (0.45 + Math.random() * 0.5) * geo.height;
      const spin = (Math.random() - 0.5) * 900;
      duration = 1100 + Math.random() * 700;
      keyframes = [
        { transform: "translate3d(0, 0, 0) rotate(0deg)", opacity: 1 },
        {
          transform: `translate3d(${dx * 0.45}px, ${rise}px, 0) rotate(${spin * 0.4}deg)`,
          opacity: 1,
          offset: 0.25,
        },
        { transform: `translate3d(${dx}px, ${fall}px, 0) rotate(${spin}deg)`, opacity: 0 },
      ];
    } else {
      const angle = Math.random() * Math.PI * 2;
      const distance = 28 + Math.random() * 64;
      duration = 380 + Math.random() * 260;
      keyframes = [
        { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 },
        {
          transform: `translate3d(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px, 0) scale(0.2)`,
          opacity: 0,
        },
      ];
    }
    const release = () => {
      activeParticles = Math.max(0, activeParticles - 1);
    };
    const remove = () => {
      if (el.isConnected) {
        el.remove();
        release();
      }
    };
    if (typeof el.animate === "function") {
      try {
        const anim = el.animate(keyframes, {
          duration,
          easing: confetti ? "cubic-bezier(0.2, 0.7, 0.4, 1)" : "cubic-bezier(0.16, 1, 0.3, 1)",
        });
        anim.onfinish = remove;
        anim.oncancel = remove;
      } catch {
        remove();
      }
    }
    // Safety net: never leak nodes even if the animation is interrupted.
    window.setTimeout(remove, duration + 250);
  }
  return count;
}

/** Banner / card pop-in on an existing element (scale + fade, GPU-only). */
export function triggerPop(
  el: HTMLElement | null | undefined,
  options?: { scale?: number; durationMs?: number },
): boolean {
  if (!el || typeof el.animate !== "function" || prefersReducedMotion()) return false;
  const scale = Math.max(1.01, Math.min(1.2, options?.scale ?? 1.06));
  try {
    el.animate(
      [
        { transform: "scale(0.92)", opacity: 0.4 },
        { transform: `scale(${scale})`, opacity: 1, offset: 0.55 },
        { transform: "scale(1)", opacity: 1 },
      ],
      {
        duration: Math.max(160, Math.min(600, options?.durationMs ?? 340)),
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Unified Juice trigger: fires sound + optional shake / flash / vignette / particles / haptics
 * from a single call site.
 */
export function triggerJuice(options: JuiceTriggerOptions): {
  soundPlayed: boolean;
  shook: boolean;
  flashed: boolean;
  vibrated: boolean;
} {
  const soundPlayed = options.sound
    ? soundManager.play(options.sound, options.soundOptions)
    : false;
  const shook = options.shake
    ? triggerScreenShake(options.shake === true ? undefined : options.shake)
    : false;
  const flashed = options.flash
    ? triggerScreenFlash(options.flash === true ? undefined : options.flash)
    : false;
  if (options.vignette) triggerVignette(options.vignette);
  if (options.particles) triggerParticles(options.particles);
  const vibrated = options.vibrate ? triggerVibrate(options.vibrate) : false;

  return { soundPlayed, shook, flashed, vibrated };
}

/** True when `selfId` holds the (possibly shared) best score above zero. */
export function isTopScorer(
  players: ReadonlyArray<{ id: string; score: number }>,
  selfId: string | null | undefined,
): boolean {
  if (!selfId || players.length === 0) return false;
  const best = Math.max(...players.map((p) => p.score));
  return best > 0 && players.some((p) => p.id === selfId && p.score === best);
}

/** Shared call-site options for genre presets. */
export interface FxOptions {
  /** Overlay host (defaults to the mounted `<JuiceLayer>`). */
  layer?: HTMLElement | null;
  /** Element allowed to shake (presets never shake anything implicitly). */
  shake?: HTMLElement | null;
  /** Particle origin (element center or fractional point). */
  origin?: ParticleOrigin | null;
  /** Element to pop-in (banner / result card). */
  pop?: HTMLElement | null;
  gameId?: string;
  intensity?: number;
}

function sfx(key: SoundEventKey, o?: FxOptions, extra?: PlaySoundOptions): boolean {
  return soundManager.play(key, {
    ...(o?.gameId ? { gameId: o.gameId } : {}),
    ...(o?.intensity !== undefined ? { intensity: o.intensity } : {}),
    ...extra,
  });
}

function shakeIf(el: HTMLElement | null | undefined, intensity: number, durationMs: number) {
  if (el) triggerScreenShake({ target: el, intensity, durationMs });
}

/** High-level semantic presets for Sliper web game moments. */
export const juice = {
  // ── Clocktower-era presets (kept for compatibility) ──
  click() {
    return triggerJuice({ sound: "ui_click", vibrate: HAPTICS.tap });
  },
  bounce(target?: HTMLElement | null) {
    return triggerJuice({
      sound: "sli_bounce",
      shake: target ? { target, intensity: 3, durationMs: 120 } : false,
      vibrate: HAPTICS.soft,
    });
  },
  hit(target?: HTMLElement | null, options?: { pitchStep?: number; intensity?: number }) {
    const intensity = options?.intensity ?? 0.8;
    return triggerJuice({
      sound: "peg_hit",
      soundOptions: {
        intensity,
        ...(options?.pitchStep !== undefined ? { pitchStep: options.pitchStep } : {}),
      },
      shake: intensity >= 0.7 ? { target: target ?? null, intensity: 3.5, durationMs: 110 } : false,
      vibrate: intensity >= 0.7 ? 10 : false,
    });
  },
  bumper(target?: HTMLElement | null, options?: { intensity?: number }) {
    const intensity = options?.intensity ?? 0.95;
    return triggerJuice({
      sound: "bumper_pop",
      soundOptions: { intensity },
      shake: { target: target ?? null, intensity: 7 * Math.min(1.3, intensity), durationMs: 180 },
      flash: { target: target ?? null, color: "#79BDFF", opacity: 0.2, durationMs: 150 },
      vibrate: HAPTICS.medium,
    });
  },
  gear(pitchStep?: number) {
    return triggerJuice({
      sound: "gear_tick",
      soundOptions: { intensity: 0.75, ...(pitchStep !== undefined ? { pitchStep } : {}) },
    });
  },
  countdown(remainingSeconds: number, target?: HTMLElement | null) {
    const urgent = remainingSeconds <= 3;
    return triggerJuice({
      sound: "countdown_tick",
      soundOptions: { remainingSeconds, intensity: urgent ? 1.0 : 0.78 },
      shake: urgent && target ? { target, intensity: 3, durationMs: 110 } : false,
      vibrate: urgent ? 15 : false,
    });
  },
  win(target?: HTMLElement | null) {
    const result = triggerJuice({
      sound: "slot_win",
      soundOptions: { intensity: 1.0 },
      shake: { target: target ?? null, intensity: 5, durationMs: 220 },
      flash: { target: target ?? null, color: "#A7D4FF", opacity: 0.28, durationMs: 260 },
      vibrate: [25, 45, 65],
    });
    triggerParticles({
      layer: target ?? null,
      kind: "confetti",
      count: 36,
      colors: ["#0A84FE", "#79BDFF", "#CAE5FF", "#FFFFFF"],
    });
    return result;
  },
  penalty(target?: HTMLElement | null) {
    const result = triggerJuice({
      sound: "slot_penalty",
      soundOptions: { intensity: 1.05 },
      shake: { target: target ?? null, intensity: 11, durationMs: 320 },
      flash: { target: target ?? null, color: "#0A84FE", opacity: 0.32, durationMs: 280 },
      vibrate: [60, 45, 110],
    });
    triggerVignette({ layer: target ?? null, tone: "cold", pulses: 2, durationMs: 520 });
    return result;
  },

  // ── Shared ──
  tap(o?: FxOptions) {
    sfx("ui_click", o, { intensity: o?.intensity ?? 0.7 });
    triggerVibrate(HAPTICS.tap);
  },
  sli(o?: FxOptions) {
    sfx("sli_bounce", o);
    triggerPop(o?.pop);
    triggerVibrate(HAPTICS.soft);
  },
  morph(o?: FxOptions) {
    sfx("morph_pop", o);
    triggerPop(o?.pop);
    if (o?.origin)
      triggerParticles({ layer: o.layer ?? null, kind: "spark", origin: o.origin, count: 10 });
    triggerVibrate(HAPTICS.soft);
  },
  start(o?: FxOptions & { silent?: boolean }) {
    soundManager.resetComboState();
    if (!o?.silent) sfx("start_chime", o);
    triggerScreenFlash({ target: o?.layer ?? null, opacity: 0.18, durationMs: 220 });
    triggerPop(o?.pop);
  },
  celebrate(o?: FxOptions) {
    sfx("fanfare_win", o, { intensity: o?.intensity ?? 0.95 });
    triggerScreenFlash({
      target: o?.layer ?? null,
      color: "#FBBF24",
      opacity: 0.2,
      durationMs: 280,
    });
    triggerParticles({
      layer: o?.layer ?? null,
      kind: "confetti",
      origin: o?.origin ?? null,
      count: 40,
    });
    triggerPop(o?.pop, { scale: 1.08 });
    triggerVibrate(HAPTICS.success);
  },
  /** Final results for no-elimination party games: winners celebrate, others get a warm wrap-up. */
  finish(won: boolean, o?: FxOptions) {
    if (won) {
      juice.celebrate(o);
      return;
    }
    sfx("capture", o, { intensity: o?.intensity ?? 0.7 });
    triggerParticles({
      layer: o?.layer ?? null,
      kind: "confetti",
      origin: o?.origin ?? null,
      count: 18,
    });
    triggerPop(o?.pop);
    triggerVibrate(HAPTICS.soft);
  },
  doom(o?: FxOptions) {
    sfx("fanfare_penalty", o, { intensity: o?.intensity ?? 0.95 });
    triggerVignette({ layer: o?.layer ?? null, tone: "danger", pulses: 2, durationMs: 560 });
    shakeIf(o?.shake, 9, 300);
    triggerPop(o?.pop);
    triggerVibrate(HAPTICS.fail);
  },

  // ── Physics / arcade ──
  clank(o?: FxOptions & { pitchStep?: number }) {
    sfx("metal_clank", o, o?.pitchStep !== undefined ? { pitchStep: o.pitchStep } : undefined);
    if (o?.origin)
      triggerParticles({ layer: o.layer ?? null, kind: "spark", origin: o.origin, count: 8 });
    shakeIf(o?.shake, 3, 110);
    triggerVibrate(10);
  },
  tick(o?: FxOptions & { pitchStep?: number }) {
    sfx("roulette_tick", o, o?.pitchStep !== undefined ? { pitchStep: o.pitchStep } : undefined);
  },

  // ── Speed / bomb ──
  beep(remainingSeconds: number, o?: FxOptions) {
    sfx("countdown_beep", o, {
      remainingSeconds,
      intensity: o?.intensity ?? (remainingSeconds <= 3 ? 0.95 : 0.75),
    });
    if (remainingSeconds <= 3) {
      triggerVignette({
        layer: o?.layer ?? null,
        tone: "danger",
        opacity: remainingSeconds <= 1 ? 0.5 : 0.36,
        durationMs: 520,
      });
      triggerVibrate(10);
    }
  },
  heartbeat(level: number, o?: FxOptions) {
    const l = Math.max(0, Math.min(1, level));
    sfx("heartbeat", o, { intensity: 0.45 + 0.55 * l });
    if (l > 0.3) {
      triggerVignette({
        layer: o?.layer ?? null,
        tone: "danger",
        opacity: 0.2 + 0.35 * l,
        durationMs: 700,
      });
    }
    if (l > 0.6) triggerVibrate(HAPTICS.heartbeat);
  },
  fuse(o?: FxOptions) {
    sfx("fuse_hiss", o);
  },
  explode(o?: FxOptions) {
    sfx("explosion", o, { intensity: o?.intensity ?? 1 });
    shakeIf(o?.shake, 13, 380);
    triggerScreenFlash({ target: o?.layer ?? null, opacity: 0.45, durationMs: 260 });
    triggerVignette({ layer: o?.layer ?? null, tone: "danger", opacity: 0.6, durationMs: 700 });
    triggerParticles({
      layer: o?.layer ?? null,
      kind: "spark",
      origin: o?.origin ?? null,
      count: 22,
    });
    triggerVibrate(HAPTICS.heavy);
  },

  // ── Deduction / vote / psychology ──
  flip(o?: FxOptions) {
    sfx("card_flip", o);
    triggerPop(o?.pop, { scale: 1.04 });
  },
  lock(o?: FxOptions) {
    sfx("vote_lock", o, { intensity: o?.intensity ?? 0.8 });
    triggerPop(o?.pop, { scale: 1.04 });
    triggerVibrate(HAPTICS.lock);
  },
  drumroll(o?: FxOptions) {
    sfx("drumroll", o);
  },
  suspense(o?: FxOptions & { tone?: VignetteTone }) {
    sfx("suspense_chord", o, { intensity: o?.intensity ?? 0.8 });
    triggerVignette({
      layer: o?.layer ?? null,
      tone: o?.tone ?? "spotlight",
      opacity: 0.5,
      durationMs: 1500,
    });
  },
  reveal(o?: FxOptions & { tone?: VignetteTone }) {
    sfx("reveal_sting", o);
    triggerScreenFlash({ target: o?.layer ?? null, opacity: 0.26, durationMs: 240 });
    if (o?.tone) triggerVignette({ layer: o.layer ?? null, tone: o.tone, durationMs: 900 });
    shakeIf(o?.shake, 6, 240);
    triggerPop(o?.pop, { scale: 1.08 });
    triggerVibrate(HAPTICS.medium);
  },
  clink(pitchStep = 0, o?: FxOptions) {
    sfx("glass_clink", o, { pitchStep });
    if (o?.origin)
      triggerParticles({ layer: o.layer ?? null, kind: "spark", origin: o.origin, count: 6 });
  },

  // ── Quiz / reflex ──
  correct(o?: FxOptions & { pitchStep?: number; tone?: VignetteTone }) {
    sfx("correct_chime", o, o?.pitchStep !== undefined ? { pitchStep: o.pitchStep } : undefined);
    triggerParticles({
      layer: o?.layer ?? null,
      kind: "spark",
      origin: o?.origin ?? null,
      count: 14,
    });
    if (o?.tone)
      triggerVignette({ layer: o.layer ?? null, tone: o.tone, opacity: 0.4, durationMs: 800 });
    triggerPop(o?.pop, { scale: 1.07 });
    triggerVibrate(HAPTICS.success);
  },
  wrong(o?: FxOptions & { tone?: VignetteTone }) {
    sfx("wrong_buzz", o, { intensity: o?.intensity ?? 0.7 });
    triggerVignette({
      layer: o?.layer ?? null,
      tone: o?.tone ?? "cold",
      opacity: 0.38,
      durationMs: 700,
    });
    triggerVibrate(HAPTICS.fail);
  },
  /** Plays a game's signature cue with optional pop, sparks, edge tint and haptic. */
  sig(
    key: SoundEventKey,
    o?: FxOptions & {
      pitchStep?: number;
      sparks?: number;
      tone?: VignetteTone;
      haptic?: number | readonly number[];
    },
  ) {
    sfx(key, o, o?.pitchStep !== undefined ? { pitchStep: o.pitchStep } : undefined);
    triggerPop(o?.pop);
    if (o?.sparks)
      triggerParticles({
        layer: o.layer ?? null,
        kind: "spark",
        origin: o.origin ?? null,
        count: o.sparks,
      });
    if (o?.tone)
      triggerVignette({ layer: o.layer ?? null, tone: o.tone, opacity: 0.45, durationMs: 1200 });
    if (o?.haptic) triggerVibrate(o.haptic);
  },
  combo(step: number, o?: FxOptions) {
    sfx("combo_sparkle", o, { pitchStep: step });
    triggerParticles({
      layer: o?.layer ?? null,
      kind: "spark",
      origin: o?.origin ?? null,
      count: 10,
    });
  },
};
