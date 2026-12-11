"use client";

import { useEffect, useId, useRef, type RefObject } from "react";
import { juice } from "./juiceHelper";
import { soundManager, type BgmRole, type BgmScope } from "./soundManager";

export interface UseGameAudioOptions {
  /** Whether this game's BGM should currently play (e.g. stage is not lobby / not finished). */
  active?: boolean;
  /** Named BGM variant (crossfades when it changes), e.g. mafia `night` / `day`. */
  variant?: string | null;
  /** Device role for the participant BGM default (host / solo play BGM, players SFX-only). */
  role?: BgmRole;
  /** Track intensity in [0, 1], e.g. as a deadline approaches. */
  intensity?: number;
  /** 0..1 BGM ducking (e.g. 0.5 during talking phases). */
  duck?: number;
  scope?: BgmScope;
}

/**
 * Binds a game's BGM to the component lifecycle: fades in when active, crossfades on variant
 * changes, and always fades out / releases on unmount, route change, or game switch. Hidden tabs
 * and page unloads are handled centrally by SoundManager.
 */
export function useGameAudio(gameId: string | null | undefined, options: UseGameAudioOptions = {}) {
  const { active = true, variant = null, role, intensity = 0, duck = 0, scope = "stage" } = options;
  const tokenRef = useRef<number | null>(null);
  const latestRef = useRef({ variant, intensity });
  const duckId = useId();

  useEffect(() => {
    latestRef.current = { variant, intensity };
  });

  useEffect(() => {
    if (gameId) soundManager.setActiveGame(gameId);
  }, [gameId]);

  useEffect(() => {
    if (!role) return;
    soundManager.setBgmRole(role);
    return () => soundManager.setBgmRole("solo");
  }, [role]);

  useEffect(() => {
    if (!gameId || !active) return;
    const token = soundManager.requestBgm(gameId, { ...latestRef.current, scope });
    tokenRef.current = token;
    return () => {
      tokenRef.current = null;
      soundManager.releaseBgm(token);
    };
  }, [gameId, active, scope]);

  useEffect(() => {
    if (tokenRef.current !== null) soundManager.updateBgm(tokenRef.current, { variant, intensity });
  }, [variant, intensity]);

  useEffect(() => {
    if (!gameId || !active || duck <= 0) return;
    const reason = `duck:${duckId}`;
    soundManager.setBgmDuck(reason, duck);
    return () => soundManager.setBgmDuck(reason, null);
  }, [gameId, active, duck, duckId]);
}

/**
 * Calls `onChange(next, prev)` only when `value` actually changes after the first commit
 * (and `onMount(value)` once on the first commit, if given).
 * Use primitive keys (e.g. `${phaseId}:${stage}`) so duplicate realtime views, re-renders,
 * StrictMode double effects and keyed remounts never replay a sound.
 */
export function useEdge<T>(
  value: T,
  onChange: (next: T, prev: T) => void,
  onMount?: (value: T) => void,
): void {
  const prevRef = useRef<{ value: T } | null>(null);
  const callbackRef = useRef({ onChange, onMount });

  useEffect(() => {
    callbackRef.current = { onChange, onMount };
  });

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { value };
    if (!prev) callbackRef.current.onMount?.(value);
    else if (!Object.is(prev.value, value)) callbackRef.current.onChange(value, prev.value);
  }, [value]);
}

export interface CountdownCueOptions {
  active: boolean;
  /** Start cueing at this many seconds remaining (default 5). */
  from?: number;
  gameId?: string;
  /** Custom cue (defaults to the accelerating `countdown_beep` + danger vignette). */
  onCue?: (secondsLeft: number) => void;
}

/**
 * Fires one cue per whole second while `seconds` counts down through the last `from` seconds.
 * Derived from the displayed value, so existing timer effects stay untouched; deadline extensions
 * (value jumping back up) never double-fire.
 */
export function useCountdownCue(seconds: number | null | undefined, options: CountdownCueOptions) {
  const { active, from = 5 } = options;
  const lastRef = useRef<number | null>(null);
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    if (!active || seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
      lastRef.current = null;
      return;
    }
    const s = Math.ceil(seconds);
    const prev = lastRef.current;
    lastRef.current = s;
    if (prev === s || s < 1 || s > from) return;
    if (prev !== null && s > prev) return;
    const o = optionsRef.current;
    if (o.onCue) o.onCue(s);
    else juice.beep(s, o.gameId ? { gameId: o.gameId } : undefined);
  }, [active, seconds, from]);
}

/**
 * Schedules short staggered cue sequences (e.g. one chime per correct answer, glasses lighting up
 * one by one). Pending cues are cancelled on unmount and whenever a new sequence starts.
 */
export function useTimedCues(): (
  steps: ReadonlyArray<readonly [delayMs: number, cue: () => void]>,
) => void {
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      for (const timer of timersRef.current) clearTimeout(timer);
      timersRef.current = [];
    },
    [],
  );
  const runRef = useRef((steps: ReadonlyArray<readonly [number, () => void]>) => {
    for (const timer of timersRef.current) clearTimeout(timer);
    timersRef.current = steps.map(([delay, cue]) =>
      setTimeout(
        () => {
          try {
            cue();
          } catch {
            // Cosmetic cue failures must never surface.
          }
        },
        Math.max(0, delay),
      ),
    );
  });
  return runRef.current;
}

/**
 * Fully ducks BGM while any unmuted `<audio>` / `<video>` inside `containerRef` is playing
 * (media events are captured on the container, so no per-element wiring is needed).
 */
export function useMediaDuck(containerRef: RefObject<HTMLElement | null>, enabled = true) {
  const id = useId();
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;
    const reason = `media:${id}`;
    const update = () => {
      const playing = Array.from(el.querySelectorAll<HTMLMediaElement>("audio, video")).some(
        (media) => !media.paused && !media.ended && !media.muted,
      );
      soundManager.setBgmDuck(reason, playing ? 1 : null);
    };
    const events = ["play", "playing", "pause", "ended", "emptied", "volumechange"] as const;
    for (const type of events) el.addEventListener(type, update, true);
    update();
    return () => {
      for (const type of events) el.removeEventListener(type, update, true);
      soundManager.setBgmDuck(reason, null);
    };
  }, [containerRef, enabled, id]);
}
