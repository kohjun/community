export type SoundEventKey =
  // Shared UI / Sli mascot
  | "ui_click"
  | "sli_bounce"
  | "morph_pop"
  | "start_chime"
  | "fanfare_win"
  | "fanfare_penalty"
  // Physics / arcade (Clocktower)
  | "countdown_tick"
  | "peg_hit"
  | "bumper_pop"
  | "gear_tick"
  | "slot_win"
  | "slot_penalty"
  | "bucket_dump"
  | "wind_lift"
  | "metal_clank"
  | "bounce"
  | "roulette_tick"
  // Camera arcade (Snap Pang)
  | "shutter"
  | "capture"
  | "pop"
  // Speed / bomb
  | "heartbeat"
  | "fuse_hiss"
  | "countdown_beep"
  | "explosion"
  // Deduction / vote / psychology
  | "card_flip"
  | "vote_lock"
  | "drumroll"
  | "suspense_chord"
  | "reveal_sting"
  | "glass_clink"
  // Quiz / reflex
  | "correct_chime"
  | "wrong_buzz"
  | "combo_sparkle"
  // Per-game signature cues
  | "coin"
  | "gavel"
  | "scribble"
  | "page_turn"
  | "sonar_ping"
  | "pin_drop"
  | "thermo_tick"
  | "fizz"
  | "night_bell"
  | "dawn_chirp"
  | "sneak_step"
  | "bubble"
  | "chat_ding"
  | "door_chime";

/** Shared effect names, also used as filenames in public/audio/sfx. */
export const SOUND_EVENT_KEYS: readonly SoundEventKey[] = [
  "ui_click",
  "sli_bounce",
  "morph_pop",
  "start_chime",
  "fanfare_win",
  "fanfare_penalty",
  "countdown_tick",
  "peg_hit",
  "bumper_pop",
  "gear_tick",
  "slot_win",
  "slot_penalty",
  "bucket_dump",
  "wind_lift",
  "metal_clank",
  "bounce",
  "roulette_tick",
  "shutter",
  "capture",
  "pop",
  "heartbeat",
  "fuse_hiss",
  "countdown_beep",
  "explosion",
  "card_flip",
  "vote_lock",
  "drumroll",
  "suspense_chord",
  "reveal_sting",
  "glass_clink",
  "correct_chime",
  "wrong_buzz",
  "combo_sparkle",
  "coin",
  "gavel",
  "scribble",
  "page_turn",
  "sonar_ping",
  "pin_drop",
  "thermo_tick",
  "fizz",
  "night_bell",
  "dawn_chirp",
  "sneak_step",
  "bubble",
  "chat_ding",
  "door_chime",
];

/** Procedural (Web Audio) background loop moods. Each maps to a pattern in `audio/bgmMoods.ts`. */
export type BgmMoodId =
  | "clockwork"
  | "synthwave"
  | "ice-rink"
  | "witness"
  | "secret-mission"
  | "arcade"
  | "noir-night"
  | "noir-day"
  | "tiptoe"
  | "doodle"
  | "explorer"
  | "lounge"
  | "pub"
  | "auction-jazz"
  | "cafe"
  | "lobby";

export interface GameBgmTrackConfig {
  /**
   * Track key. Dropping `public/audio/bgm/<key>.mp3` (or .m4a / .webm / .ogg) replaces the
   * procedural loop with that file automatically on the next build / dev-server start.
   */
  key: string;
  /** A null fallback leaves a file-only track silent when it cannot be decoded. */
  mood: BgmMoodId | null;
  /** Explicit file path override (skips the `public/audio/bgm/<key>.*` lookup). */
  src?: string;
  /** Relative track gain (0..1) applied on top of the user's BGM volume. */
  volume?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
}

export interface GameAudioEntry {
  /** Default BGM track for the game. Omit to keep the game silent (e.g. voice-chat spaces). */
  bgm?: GameBgmTrackConfig;
  /** Named alternate tracks (e.g. mafia `night` / `day`) selected via `useGameAudio({ variant })`. */
  variants?: Readonly<Record<string, GameBgmTrackConfig>>;
  /**
   * Optional explicit per-game SFX file overrides. Files dropped at
   * `public/audio/sfx/<gameId>/<key>.mp3` or `public/audio/sfx/<key>.mp3` are picked up automatically.
   */
  sfx?: Partial<Record<SoundEventKey, string>>;
}

const wordLiarAudio: GameAudioEntry = {
  bgm: { key: "word-liar", mood: "tiptoe", volume: 0.42 },
  sfx: {},
};

/**
 * Centralized audio mapping per Sliper web game.
 * The bundled ElevenLabs tracks and effects are resolved from public/audio.
 * Each mood also defines a fallback for unavailable audio.
 */
export const GAME_AUDIO_CONFIG: Record<string, GameAudioEntry> = {
  default: {
    sfx: {},
  },
  clocktower: {
    // The live "Clockwork Chase" soundtrack shipped with the 3D release keeps playing on the 2.5D
    // board (same public URL). The procedural `clockwork` loop is only a fallback if it fails.
    bgm: {
      key: "clocktower",
      mood: "clockwork",
      src: "/games/clocktower/clockwork-chase.mp3",
      volume: 0.42,
      fadeInMs: 900,
      fadeOutMs: 600,
    },
    sfx: {},
  },
  racing: {
    bgm: { key: "racing", mood: "synthwave", volume: 0.4, fadeInMs: 600 },
  },
  "ice-brawl": {
    bgm: { key: "ice-brawl", mood: "ice-rink", volume: 0.38, fadeInMs: 600 },
  },
  witness: {
    bgm: { key: "witness", mood: "witness", volume: 0.34, fadeInMs: 700 },
  },
  "secret-mission": {
    bgm: { key: "secret-mission", mood: "secret-mission", volume: 0.22, fadeInMs: 1300 },
  },
  // Only the waiting room opts in. Recording, screening and replays stay silent.
  foley: {
    variants: {
      lobby: { key: "foley", mood: null, volume: 0.28, fadeInMs: 650, fadeOutMs: 40 },
    },
    sfx: {},
  },
  "snap-pang": {
    bgm: { key: "snap-pang", mood: "arcade", volume: 0.42, fadeInMs: 700 },
    sfx: {},
  },
  mafia: {
    bgm: { key: "mafia-night", mood: "noir-night", volume: 0.5, fadeInMs: 1400 },
    variants: {
      night: { key: "mafia-night", mood: "noir-night", volume: 0.5, fadeInMs: 1400 },
      day: { key: "mafia-day", mood: "noir-day", volume: 0.42, fadeInMs: 900 },
    },
    sfx: {},
  },
  drawing: {
    bgm: { key: "drawing", mood: "doodle", volume: 0.4 },
    sfx: {},
  },
  clue: {
    bgm: { key: "clue", mood: "explorer", volume: 0.42, fadeInMs: 1200 },
    sfx: {},
  },
  temperature: {
    bgm: { key: "temperature", mood: "lounge", volume: 0.42, fadeInMs: 1200 },
    sfx: {},
  },
  toast: {
    bgm: { key: "toast", mood: "pub", volume: 0.4 },
    sfx: {},
  },
  auction: {
    bgm: { key: "auction", mood: "auction-jazz", volume: 0.42 },
    sfx: {},
  },
  "word-liar": wordLiarAudio,
  // Legacy MBTI liar mode shares the word-liar soundscape.
  mbti: wordLiarAudio,
  "mbti-intro": {
    bgm: { key: "mbti-intro", mood: "cafe", volume: 0.32, fadeInMs: 1400 },
    sfx: {},
  },
  lobby: {
    bgm: { key: "lobby", mood: "lobby", volume: 0.3, fadeInMs: 1400 },
    sfx: {},
  },
  // Town has live proximity voice chat; BGM would leak into microphones, so it stays SFX-only.
  town: {
    sfx: {},
  },
};

const AUDIO_EXTENSIONS = ["mp3", "m4a", "webm", "ogg"] as const;

let audioFileOverride: ReadonlySet<string> | null = null;
let audioFileCache: ReadonlySet<string> | null = null;

/**
 * Audio files present under `public/audio` (relative paths such as `bgm/clocktower.mp3`).
 * The list is inlined by `next.config.ts` at build / dev-server start so the client never
 * probes for missing files (no 404 requests, no console noise).
 */
export function availableGameAudioFiles(): ReadonlySet<string> {
  if (audioFileOverride) return audioFileOverride;
  if (audioFileCache) return audioFileCache;
  let files: string[] = [];
  try {
    const raw = process.env.SLIPER_GAME_AUDIO_FILES;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) files = parsed.filter((v): v is string => typeof v === "string");
  } catch {
    files = [];
  }
  audioFileCache = new Set(files);
  return audioFileCache;
}

/** Test hook: replaces the build-time file list (pass `null` to restore). */
export function setGameAudioFilesForTesting(files: readonly string[] | null): void {
  audioFileOverride = files ? new Set(files) : null;
}

function findAudioFile(base: string): string | null {
  const files = availableGameAudioFiles();
  for (const ext of AUDIO_EXTENSIONS) {
    const rel = `${base}.${ext}`;
    if (files.has(rel)) return `/audio/${rel}`;
  }
  return null;
}

/** Resolves the playable file for a BGM track, or `null` to use the procedural loop. */
export function resolveBgmFile(track: GameBgmTrackConfig): string | null {
  if (track.src) return track.src;
  return findAudioFile(`bgm/${track.key}`);
}

/** Resolves a BGM track for a game + optional variant (falls back to the game's default track). */
export function resolveBgmTrack(
  gameId: string,
  variant?: string | null,
): GameBgmTrackConfig | null {
  const entry = GAME_AUDIO_CONFIG[gameId];
  if (!entry) return null;
  if (variant && entry.variants?.[variant]) return entry.variants[variant];
  return entry.bgm ?? null;
}

/** Resolves a custom SFX file: explicit config → `sfx/<gameId>/<key>.*` → `sfx/<key>.*`. */
export function resolveSfxFile(key: SoundEventKey, gameId: string): string | null {
  const explicit = GAME_AUDIO_CONFIG[gameId]?.sfx?.[key] ?? GAME_AUDIO_CONFIG.default?.sfx?.[key];
  if (explicit) return explicit;
  if (gameId && gameId !== "default") {
    const perGame = findAudioFile(`sfx/${gameId}/${key}`);
    if (perGame) return perGame;
  }
  return findAudioFile(`sfx/${key}`);
}
