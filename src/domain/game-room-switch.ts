import { GAME_CATALOG, type CatalogGameId } from "./game-catalog";
import { DEFAULT_CLOCKTOWER_SETTINGS } from "./clocktower-game";
import { DEFAULT_DRAWING_CHOICES, DEFAULT_DRAWING_HINTS, DRAWING_MODES } from "./creative-games";
import { DEFAULT_MAFIA_SETTINGS, MAFIA_MAX_PLAYERS, MAFIA_MIN_PLAYERS } from "./mafia-game";
import { SECRET_MAX, SECRET_MIN } from "./secret-mission";
import { FOLEY_MAX, FOLEY_MIN } from "./foley";
import { DEFAULT_SNAP_PANG_SETTINGS, SNAP_PANG_MAX_PLAYERS } from "./snap-pang";
import { DEFAULT_TEMPERATURE_SETTINGS } from "./temperature-game";

export const SWITCHABLE_GAME_IDS = [
  "clocktower",
  "foley",
  "secret-mission",
  "witness",
  "ice-brawl",
  "racing",
  "snap-pang",
  "mafia",
  "drawing",
  "clue",
  "temperature",
  "toast",
  "mbti-intro",
  "auction",
  "word-liar",
  "lobby",
] as const satisfies readonly CatalogGameId[];

export type SwitchableGameId = (typeof SWITCHABLE_GAME_IDS)[number];

export interface SwitchGameCompatibility {
  gameId: SwitchableGameId;
  minPlayers: number;
  maxPlayers: number;
  canSwitch: boolean;
  canStartImmediately: boolean;
  note: string | null;
}

export function switchGameBounds(gameId: SwitchableGameId): {
  minPlayers: number;
  maxPlayers: number;
} {
  if (gameId === "mafia") {
    return { minPlayers: MAFIA_MIN_PLAYERS, maxPlayers: MAFIA_MAX_PLAYERS };
  }
  if (gameId === "secret-mission") {
    return { minPlayers: SECRET_MIN, maxPlayers: SECRET_MAX };
  }
  if (gameId === "foley") return { minPlayers: FOLEY_MIN, maxPlayers: FOLEY_MAX };
  if (
    gameId === "snap-pang" ||
    gameId === "drawing" ||
    gameId === "clue" ||
    gameId === "racing" ||
    gameId === "ice-brawl"
  ) {
    return { minPlayers: 2, maxPlayers: SNAP_PANG_MAX_PLAYERS };
  }
  if (gameId === "lobby" || gameId === "clocktower" || gameId === "witness") {
    return { minPlayers: 2, maxPlayers: 30 };
  }
  return { minPlayers: 3, maxPlayers: 30 };
}

export function switchGameRoomTitle(gameId: SwitchableGameId): string {
  return GAME_CATALOG.find((game) => game.id === gameId)?.roomTitle ?? "오늘의 예능 게임";
}

export function defaultDrawingModeForCount(playerCount: number): "mix" | "live" {
  return playerCount >= DRAWING_MODES.mix.minimum ? "mix" : "live";
}

export function defaultAuctionRoundsForCount(playerCount: number): number {
  return Math.max(12, Math.min(120, playerCount + 1));
}

export const SWITCH_GAME_DEFAULTS = {
  clocktower: DEFAULT_CLOCKTOWER_SETTINGS,
  snapPang: DEFAULT_SNAP_PANG_SETTINGS,
  mafia: DEFAULT_MAFIA_SETTINGS,
  temperature: DEFAULT_TEMPERATURE_SETTINGS,
  toast: { mode: "basic" as const, rounds: 2, answerSeconds: 30 as const },
  auction: { initialMoney: 1000, bidSeconds: 60 as const },
  mbtiIntroMaxRounds: 5,
  wordLiar: { category: "food" as const, mode: "classic" as const },
  drawing: {
    sets: 1,
    seconds: 45 as const,
    scored: true,
    choices: DEFAULT_DRAWING_CHOICES,
    hints: DEFAULT_DRAWING_HINTS,
  },
  clue: { mode: "photo" as const, rounds: 5, seconds: 60 as const, source: "basic" as const },
} as const;

export function evaluateSwitchGameCompatibility(
  gameId: SwitchableGameId,
  context: {
    admittedCount: number;
    allOnlineWithNicknames: boolean;
    hostWaiting: boolean;
  },
): SwitchGameCompatibility {
  const { minPlayers, maxPlayers } = switchGameBounds(gameId);
  if (context.admittedCount > maxPlayers) {
    return {
      gameId,
      minPlayers,
      maxPlayers,
      canSwitch: false,
      canStartImmediately: false,
      note: `최대 ${maxPlayers}명 게임이에요 (현재 ${context.admittedCount}명)`,
    };
  }
  if (gameId === "mbti-intro") {
    return {
      gameId,
      minPlayers,
      maxPlayers,
      canSwitch: true,
      canStartImmediately: false,
      note: "대기실에서 각자 MBTI를 입력한 뒤 시작해요",
    };
  }
  if (context.admittedCount < minPlayers) {
    return {
      gameId,
      minPlayers,
      maxPlayers,
      canSwitch: true,
      canStartImmediately: false,
      note: `최소 ${minPlayers}명이 필요해요 (현재 ${context.admittedCount}명) · 대기실로 전환돼요`,
    };
  }
  if (context.hostWaiting) {
    return {
      gameId,
      minPlayers,
      maxPlayers,
      canSwitch: true,
      canStartImmediately: false,
      note: "호스트 자리가 확정된 뒤 대기실에서 시작할 수 있어요",
    };
  }
  if (!context.allOnlineWithNicknames) {
    return {
      gameId,
      minPlayers,
      maxPlayers,
      canSwitch: true,
      canStartImmediately: false,
      note: "닉네임 미입력 또는 자리 비움 참가자가 있어 대기실로 전환돼요",
    };
  }
  return {
    gameId,
    minPlayers,
    maxPlayers,
    canSwitch: true,
    canStartImmediately: true,
    note: null,
  };
}
