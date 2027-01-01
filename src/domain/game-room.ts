import {
  snapPangSettingsFields,
  snapPangPlayerActions,
  snapPangHostActionSchema,
  SNAP_PANG_MAX_PLAYERS,
  type SnapPangView,
} from "./snap-pang";
import {
  clocktowerSettingsFields,
  clocktowerHostActionSchema,
  type ClocktowerView,
} from "./clocktower-game";
import {
  mafiaSettingsFields,
  mafiaPlayerActions,
  mafiaHostActionSchema,
  MAFIA_MIN_PLAYERS,
  MAFIA_MAX_PLAYERS,
  type MafiaView,
} from "./mafia-game";
import { SWITCHABLE_GAME_IDS } from "./game-room-switch";
import { MAX_STEPS } from "./racing-engine";
import type { RacingView } from "./racing-game";
import type { IceBrawlView } from "./ice-brawl";
import { WITNESS_TOTAL, type WitnessView } from "./witness";
import {
  SECRET_MIN,
  SECRET_MAX,
  SECRET_PER_PLAYER,
  type SecretMissionView,
} from "./secret-mission";
import {
  FOLEY_MIN,
  FOLEY_MAX,
  FOLEY_AWARDS,
  FOLEY_CUES,
  FOLEY_FILM_IDS,
  type FoleyView,
} from "./foley";
import {
  DEFAULT_TEMPERATURE_SETTINGS,
  TEMPERATURE_MODES,
  TEMPERATURE_SECONDS,
  type TemperatureView,
} from "./temperature-game";
import type { ToastView } from "./toast-game";
import type { AuctionView } from "./auction-game";
import { WORD_CATEGORY_IDS, WORD_MODES } from "./word-liar";
import type { IntroView } from "./mbti-intro";
import { MBTI_TYPES, type MbtiView } from "./mbti-game";
import { z } from "zod";
import {
  creativeSettingsFields,
  creativePlayerActions,
  DRAWING_MODES,
  CLUE_BASIC_LIMITS,
  type DrawingView,
  type ClueView,
} from "./creative-games";
export const GAME_LEASE_MS = 120_000;
export const GAME_LOBBY_HOST_TIMEOUT_MS = 5 * 60_000;
export const GAME_ROOM_TTL_MS = 24 * 60 * 60 * 1000;
export const GAME_MAX_QUEUE = 100;
export const gameRoomId = z.uuid().transform((s) => s.toLowerCase());
const cleanText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .normalize()
    .min(min)
    .max(max)
    .refine(
      (s) => !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/u.test(s),
      "보이지 않는 문자나 줄바꿈을 제외해주세요.",
    );
export const createGameRoomSchema = z
  .object({
    ...snapPangSettingsFields,
    ...clocktowerSettingsFields,
    ...mafiaSettingsFields,
    ...creativeSettingsFields,
    foleyFilm: z.enum(FOLEY_FILM_IDS).optional(),
    gameType: z
      .enum([
        "clocktower",
        "racing",
        "ice-brawl",
        "witness",
        "secret-mission",
        "foley",
        "snap-pang",
        "mafia",
        "lobby",
        "mbti",
        "mbti-intro",
        "word-liar",
        "auction",
        "toast",
        "temperature",
        "drawing",
        "clue",
      ])
      .default("lobby"),
    temperatureMode: z.enum(TEMPERATURE_MODES).default(DEFAULT_TEMPERATURE_SETTINGS.mode),
    temperatureRounds: z.number().int().min(1).max(10).default(DEFAULT_TEMPERATURE_SETTINGS.rounds),
    temperatureAnswerSeconds: z
      .literal(TEMPERATURE_SECONDS)
      .default(DEFAULT_TEMPERATURE_SETTINGS.answerSeconds),
    toastMode: z.enum(["basic", "target"]).default("basic"),
    toastRounds: z.number().int().min(1).max(10).default(2),
    toastAnswerSeconds: z
      .union([z.literal(15), z.literal(30), z.literal(60), z.literal(90)])
      .default(30),
    auctionRounds: z.number().int().min(4).max(120).default(12),
    auctionInitialMoney: z.number().int().min(500).max(10000).multipleOf(100).default(1000),
    auctionBidSeconds: z
      .union([z.literal(30), z.literal(60), z.literal(90), z.literal(120)])
      .default(60),
    wordCategory: z.enum(WORD_CATEGORY_IDS).default("food"),
    wordMode: z.enum(WORD_MODES).default("classic"),
    maxRounds: z.number().int().min(1).max(10).default(5),
    revealLiar: z.boolean().default(false),
    title: cleanText(2, 60),
    capacity: z.number().int().min(2).max(30).default(8),
    minPlayers: z.number().int().min(2).max(30).default(2),
  })
  .strict()
  .refine((v) => v.minPlayers <= v.capacity, "최소 인원은 정원 이하여야 해요.")
  .refine(
    (v) => v.gameType !== "foley" || (v.minPlayers >= FOLEY_MIN && v.capacity <= FOLEY_MAX),
    `효과음 제작소는 ${FOLEY_MIN}~${FOLEY_MAX}명으로 설정해주세요.`,
  )
  .refine(
    (v) =>
      v.gameType !== "secret-mission" || (v.minPlayers >= SECRET_MIN && v.capacity <= SECRET_MAX),
    `몰래 미션은 ${SECRET_MIN}~${SECRET_MAX}명으로 설정해주세요.`,
  )
  .refine(
    (v) =>
      !["drawing", "clue", "snap-pang", "racing", "ice-brawl"].includes(v.gameType) ||
      (v.capacity <= SNAP_PANG_MAX_PLAYERS &&
        (v.gameType !== "drawing" || v.minPlayers >= DRAWING_MODES[v.drawingMode].minimum)),
    "새 게임은 최대 12명이며 선택한 모드의 최소 인원이 필요해요.",
  )
  .refine(
    (v) =>
      v.gameType !== "clue" ||
      v.clueSource !== "basic" ||
      v.clueMode === "member" ||
      v.clueRounds <= CLUE_BASIC_LIMITS[v.clueMode],
    "기본 거리뷰 문제는 한 게임에 20문제까지예요. 더 많은 문제는 직접 출제로 준비해주세요.",
  )
  .refine(
    (v) =>
      v.gameType !== "mafia" ||
      (v.minPlayers >= MAFIA_MIN_PLAYERS && v.capacity <= MAFIA_MAX_PLAYERS),
    `자동 사회자 마피아는 ${MAFIA_MIN_PLAYERS}~${MAFIA_MAX_PLAYERS}명 범위로 설정해주세요.`,
  )
  .refine(
    (v) => v.gameType !== "auction" || v.auctionRounds > v.minPlayers,
    "경매 라운드 수는 최소 참가 인원보다 많아야 해요.",
  );
export type GameRoomSettings = z.output<typeof createGameRoomSchema>;
const temperatureTurn = z.number().int().min(1).max(300);
const temperatureValue = z.number().int().min(0).max(100);
const temperatureSubmission = { turn: temperatureTurn, runId: gameRoomId };
const missionSubmission = {
  runId: gameRoomId,
  index: z.number().int().min(0).lt(SECRET_PER_PLAYER),
};
export const gamePlayerActionSchema = z.discriminatedUnion("action", [
  ...snapPangPlayerActions,
  ...mafiaPlayerActions,
  ...creativePlayerActions,
  z.strictObject({
    action: z.literal("foley-vote"),
    runId: gameRoomId,
    votes: z.array(z.number().int().min(0).lt(FOLEY_CUES.length)).length(FOLEY_AWARDS.length),
  }),
  z.strictObject({
    action: z.literal("mission-claim"),
    ...missionSubmission,
    targetId: gameRoomId.nullable(),
  }),
  z.strictObject({
    action: z.literal("mission-confirm"),
    ...missionSubmission,
    playerId: gameRoomId,
    accept: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("witness-answer"),
    runId: gameRoomId,
    turn: z.number().int().min(1).max(WITNESS_TOTAL),
    choice: z.number().int().min(0).max(3),
  }),
  z.strictObject({
    action: z.literal("racing-finish"),
    runId: gameRoomId,
    inputs: z
      .string()
      .max(MAX_STEPS)
      .regex(/^[012]+$/),
  }),
  z.strictObject({
    action: z.literal("temperature-guess"),
    ...temperatureSubmission,
    value: temperatureValue,
  }),
  z.strictObject({
    action: z.literal("temperature-situation"),
    ...temperatureSubmission,
    text: cleanText(2, 160),
    value: temperatureValue,
  }),
  z.strictObject({
    action: z.literal("temperature-order"),
    ...temperatureSubmission,
    order: z.array(gameRoomId).min(2).max(30),
  }),
  z
    .object({
      action: z.literal("toast-question"),
      turn: z.number().int().min(1).max(300),
      question: cleanText(5, 160),
    })
    .strict(),
  z
    .object({
      action: z.literal("toast-answer"),
      turn: z.number().int().min(1).max(300),
      cheers: z.boolean(),
      prediction: z.number().int().min(0).max(30).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("toast-last-word"),
      turn: z.number().int().min(1).max(300),
      targetId: gameRoomId,
    })
    .strict(),
  z
    .object({
      action: z.literal("auction-bid"),
      round: z.number().int().min(1).max(120),
      amount: z.number().int().min(10).max(1_000_000).multipleOf(10),
    })
    .strict(),
  z
    .object({
      action: z.literal("word-guess"),
      cycle: z.number().int().positive(),
      guess: cleanText(1, 40),
    })
    .strict(),
  z
    .object({
      action: z.literal("intro-turn-done"),
      round: z.number().int().positive(),
      turn: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      action: z.literal("intro-profile"),
      nickname: cleanText(2, 16),
      mbti: z.enum(MBTI_TYPES),
      shareAtEnd: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.literal("intro-submit"),
      round: z.number().int().min(1).max(10),
      guesses: z
        .array(z.object({ playerId: gameRoomId, mbti: z.enum(MBTI_TYPES) }).strict())
        .min(1)
        .max(29),
    })
    .strict(),
  z
    .object({
      action: z.literal("mbti-vote"),
      cycle: z.number().int().positive(),
      target: gameRoomId.nullable(),
    })
    .strict(),
  z
    .object({
      action: z.literal("mbti-guess"),
      cycle: z.number().int().positive(),
      guess: z.enum(MBTI_TYPES),
    })
    .strict(),
  z.object({ action: z.literal("nickname"), nickname: cleanText(2, 16) }).strict(),
  z.object({ action: z.literal("ready"), ready: z.boolean() }).strict(),
  z.object({ action: z.literal("leave") }).strict(),
  z.object({ action: z.literal("heartbeat") }).strict(),
]);
const revision = z.number().int().nonnegative();
export const gameHostActionSchema = z.discriminatedUnion("action", [
  snapPangHostActionSchema,
  clocktowerHostActionSchema,
  mafiaHostActionSchema,
  z.strictObject({ action: z.literal("mission-review"), revision }),
  z.strictObject({
    action: z.enum(["foley-screen", "foley-results"]),
    revision,
    runId: gameRoomId,
  }),
  z.strictObject({
    action: z.literal("creative-control"),
    revision,
    phaseId: z.uuid(),
    command: z.enum(["next", "pause", "resume"]),
  }),
  creativePlayerActions[6],
  z.strictObject({
    action: z.enum(["temperature-open", "temperature-skip", "temperature-next"]),
    revision,
    turn: temperatureTurn,
  }),
  z
    .object({
      action: z.literal("settings"),
      settingsVersion: z.string().regex(/^[a-f0-9]{64}$/),
      settings: createGameRoomSchema,
    })
    .strict(),
  z
    .object({ action: z.literal("toast-next"), revision, turn: z.number().int().min(1).max(300) })
    .strict(),
  z
    .object({ action: z.literal("toast-skip"), revision, turn: z.number().int().min(1).max(300) })
    .strict(),
  z
    .object({ action: z.literal("auction-open"), revision, round: z.number().int().positive() })
    .strict(),
  z
    .object({ action: z.literal("auction-close"), revision, round: z.number().int().positive() })
    .strict(),
  z
    .object({ action: z.literal("auction-next"), revision, round: z.number().int().positive() })
    .strict(),
  z.object({ action: z.literal("intro-next-turn"), revision }).strict(),
  z.object({ action: z.literal("intro-next"), revision }).strict(),
  z.object({ action: z.literal("intro-end-round"), revision }).strict(),
  z.object({ action: z.literal("mbti-next"), revision }).strict(),
  z.object({ action: z.literal("mbti-tally"), revision }).strict(),
  z.object({ action: z.literal("start"), revision }).strict(),
  z.object({ action: z.literal("finish"), revision }).strict(),
  z.object({ action: z.literal("reset"), revision }).strict(),
  z
    .object({
      action: z.literal("switch-game"),
      revision,
      gameType: z.enum(SWITCHABLE_GAME_IDS),
      foleyFilm: z.enum(FOLEY_FILM_IDS).optional(),
      startImmediately: z.boolean().default(false),
    })
    .strict(),
  z.object({ action: z.literal("close"), revision }).strict(),
  z.object({ action: z.literal("kick"), revision, playerId: gameRoomId }).strict(),
]);
export type GamePhase = "lobby" | "playing" | "finished" | "closed";

export function isGameLobbyHostExpired(
  room: { phase: GamePhase; lobbyHostExpiresAt: Date | null },
  now: Date,
): boolean {
  return (
    room.phase === "lobby" && room.lobbyHostExpiresAt !== null && room.lobbyHostExpiresAt <= now
  );
}
export type GamePlayerStatus = "waiting" | "admitted" | "left" | "kicked";
export type GameRoomView = {
  snapPang?: SnapPangView | null;
  clocktower?: ClocktowerView | null;
  racing?: RacingView | null;
  iceBrawl?: IceBrawlView | null;
  witness?: WitnessView | null;
  secretMission?: SecretMissionView | null;
  foley?: FoleyView | null;
  mafia?: MafiaView | null;
  drawing?: DrawingView | null;
  clue?: ClueView | null;
  settings?: GameRoomSettings | null;
  settingsVersion?: string | null;
  gameType?: GameRoomSettings["gameType"];
  temperature?: TemperatureView | null;
  toast?: ToastView | null;
  auction?: AuctionView | null;
  mbtiIntro?: IntroView | null;
  mbti?: MbtiView | null;
  id: string;
  title: string;
  capacity: number;
  minPlayers: number;
  phase: GamePhase;
  revision: number;
  round: number;
  startedAt: string | null;
  expiresAt: string;
  isHost: boolean;
  canStart: boolean;
  waitingCount: number;
  readyCount: number;
  viewer: {
    id: string | null;
    status: GamePlayerStatus | "host" | "new";
    nickname: string | null;
    ready: boolean;
    queuePosition: number | null;
  };
  players: { id: string; nickname: string | null; ready: boolean; online: boolean }[];
  waiting: { id: string; position: number }[];
};
