import { z } from "zod";

export const MAFIA_MIN_PLAYERS = 4;
export const MAFIA_MAX_PLAYERS = 20;

export const MAFIA_NIGHT_SECONDS = [15, 20, 30] as const;
export const MAFIA_DAY_SECONDS = [60, 90, 120, 180] as const;
export const MAFIA_VOTE_SECONDS = [20, 30, 45] as const;

export const MAFIA_ROLE_REVEAL_MS = 8_000;
export const MAFIA_DAWN_MS = 6_000;
export const MAFIA_DEFENSE_MS = 15_000;
export const MAFIA_FINAL_VOTE_MS = 15_000;
export const MAFIA_VERDICT_MS = 6_000;

export type MafiaRole = "mafia" | "police" | "doctor" | "jester" | "citizen";
export type MafiaTeam = "mafia" | "citizens" | "jester";
export type MafiaStage =
  | "lobby"
  | "role-reveal"
  | "night"
  | "dawn"
  | "day"
  | "vote"
  | "defense"
  | "final-vote"
  | "verdict"
  | "result"
  | "aborted";

export const MAFIA_ROLE_META: Record<
  MafiaRole,
  {
    name: string;
    team: MafiaTeam;
    emoji: string;
    headline: string;
    mission: string;
    nightPrompt: string;
    tone: "crimson" | "blue" | "emerald" | "amber" | "slate";
  }
> = {
  mafia: {
    name: "마피아",
    team: "mafia",
    emoji: "🕶️",
    headline: "어둠 속의 설계자",
    mission: "정체를 숨기고 매일 밤 시민을 제거해 마피아 수가 시민 이상이 되게 만드세요.",
    nightPrompt: "오늘 밤 제거할 대상을 선택하세요. 동료 마피아와 표를 맞출 수 있어요.",
    tone: "crimson",
  },
  police: {
    name: "경찰",
    team: "citizens",
    emoji: "🕵️",
    headline: "진실의 추적자",
    mission: "매일 밤 한 명을 조사해 마피아를 찾아내고 낮 토론에서 시민을 이끄세요.",
    nightPrompt: "마피아로 의심되는 한 명을 선택하면 즉시 조사 결과를 확인할 수 있어요.",
    tone: "blue",
  },
  doctor: {
    name: "의사",
    team: "citizens",
    emoji: "🩺",
    headline: "생명의 수호자",
    mission: "매일 밤 마피아의 표적이 될 사람을 예측해 치료하세요. 연속 2박 같은 사람은 불가해요.",
    nightPrompt: "오늘 밤 보호할 사람을 선택하세요. 마피아의 공격을 막아낼 수 있어요.",
    tone: "emerald",
  },
  jester: {
    name: "광대",
    team: "jester",
    emoji: "🃏",
    headline: "혼돈의 트릭스터",
    mission: "어느 편도 아니에요! 낮 최종 투표로 내가 처형당하는 순간 단독 승리해요.",
    nightPrompt: "밤에는 조용히 쉬며 내일 낮에 의심받을 완벽한 연기를 준비하세요.",
    tone: "amber",
  },
  citizen: {
    name: "시민",
    team: "citizens",
    emoji: "🏘️",
    headline: "마을의 목격자",
    mission: "말투와 투표 흐름을 읽고 토론과 투표로 모든 마피아를 찾아내세요.",
    nightPrompt: "눈을 감고 기다리는 동안, 옆 사람이 눈치채지 못하게 ‘밤 확인’ 버튼을 눌러두세요.",
    tone: "slate",
  },
};

export interface MafiaSettings {
  nightSeconds: (typeof MAFIA_NIGHT_SECONDS)[number];
  daySeconds: (typeof MAFIA_DAY_SECONDS)[number];
  voteSeconds: (typeof MAFIA_VOTE_SECONDS)[number];
  includeJester: boolean;
  revealRoleOnDeath: boolean;
}

export const DEFAULT_MAFIA_SETTINGS: MafiaSettings = {
  nightSeconds: 20,
  daySeconds: 90,
  voteSeconds: 30,
  includeJester: true,
  revealRoleOnDeath: true,
};

export const mafiaSettingsFields = {
  mafiaNightSeconds: z
    .union([z.literal(15), z.literal(20), z.literal(30)])
    .default(DEFAULT_MAFIA_SETTINGS.nightSeconds),
  mafiaDaySeconds: z
    .union([z.literal(60), z.literal(90), z.literal(120), z.literal(180)])
    .default(DEFAULT_MAFIA_SETTINGS.daySeconds),
  mafiaVoteSeconds: z
    .union([z.literal(20), z.literal(30), z.literal(45)])
    .default(DEFAULT_MAFIA_SETTINGS.voteSeconds),
  mafiaIncludeJester: z.boolean().default(DEFAULT_MAFIA_SETTINGS.includeJester),
  mafiaRevealRoleOnDeath: z.boolean().default(DEFAULT_MAFIA_SETTINGS.revealRoleOnDeath),
};

export function mafiaSettingsFrom(source: {
  mafiaNightSeconds: (typeof MAFIA_NIGHT_SECONDS)[number];
  mafiaDaySeconds: (typeof MAFIA_DAY_SECONDS)[number];
  mafiaVoteSeconds: (typeof MAFIA_VOTE_SECONDS)[number];
  mafiaIncludeJester: boolean;
  mafiaRevealRoleOnDeath: boolean;
}): MafiaSettings {
  return {
    nightSeconds: source.mafiaNightSeconds,
    daySeconds: source.mafiaDaySeconds,
    voteSeconds: source.mafiaVoteSeconds,
    includeJester: source.mafiaIncludeJester,
    revealRoleOnDeath: source.mafiaRevealRoleOnDeath,
  };
}

/**
 * Balanced party role distribution for 4..20 players.
 * Jester joins from 6+ players when enabled.
 */
export function mafiaRolePlan(playerCount: number, includeJester: boolean): MafiaRole[] {
  const count = Math.max(MAFIA_MIN_PLAYERS, Math.min(MAFIA_MAX_PLAYERS, playerCount));
  const mafiaCount = count >= 16 ? 4 : count >= 12 ? 3 : count >= 6 ? 2 : 1;
  const roles: MafiaRole[] = [];
  for (let i = 0; i < mafiaCount; i++) roles.push("mafia");
  roles.push("police");
  if (count >= 5) roles.push("doctor");
  if (includeJester && count >= 6 && roles.length < count) roles.push("jester");
  while (roles.length < count) roles.push("citizen");
  return roles;
}

export function mafiaRoleCountsSummary(playerCount: number, includeJester: boolean): string {
  const plan = mafiaRolePlan(playerCount, includeJester);
  const counts: Record<MafiaRole, number> = {
    mafia: 0,
    police: 0,
    doctor: 0,
    jester: 0,
    citizen: 0,
  };
  for (const r of plan) counts[r]++;
  const parts = [`마피아 ${counts.mafia}`, `경찰 ${counts.police}`];
  if (counts.doctor) parts.push(`의사 ${counts.doctor}`);
  if (counts.jester) parts.push(`광대 ${counts.jester}`);
  if (counts.citizen) parts.push(`시민 ${counts.citizen}`);
  return parts.join(" · ");
}

export interface MafiaPlayerState {
  id: string;
  nickname: string;
  alive: boolean;
  eliminatedDay: number | null;
  eliminatedBy: "mafia" | "vote" | null;
}

export interface MafiaPoliceLogEntry {
  day: number;
  targetId: string;
  targetNickname: string;
  isMafia: boolean;
}

export interface MafiaTimelineEvent {
  day: number;
  phase: "night" | "vote" | "result";
  headline: string;
  detail: string;
  tone: "danger" | "saved" | "neutral" | "victory";
}

export interface MafiaState {
  settings: MafiaSettings;
  stage: MafiaStage;
  runId: string | null;
  phaseId: string;
  day: number;
  roster: MafiaPlayerState[];
  roles: Record<string, MafiaRole>;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  /** Players who tapped "역할 확인" during role-reveal or "밤 확인" / night action. */
  ackedIds: string[];
  /** Mafia kill votes during current night: mafiaPlayerId -> targetPlayerId. */
  mafiaVotes: Record<string, string>;
  /** Doctor protection target during current night. */
  doctorTarget: string | null;
  lastDoctorTarget: string | null;
  /** Police investigation target during current night (at most 1 per night). */
  policeTarget: string | null;
  policeLogs: Record<string, MafiaPoliceLogEntry[]>;
  /** Survivors who requested skipping straight from day discussion to voting. */
  skipToVoteIds: string[];
  /** Day nomination vote: voterId -> targetId or null (abstain). */
  dayVotes: Record<string, string | null>;
  /** Accused player on trial during defense & final-vote. */
  accusedId: string | null;
  accusedVotes: number;
  /** Final execution vote (guilty = true, spare = false). */
  finalVotes: Record<string, boolean>;
  announcement: string;
  announcementDetail: string;
  winner: MafiaTeam | null;
  winnerReason: string | null;
  jesterWinnerId: string | null;
  timeline: MafiaTimelineEvent[];
  finishedAt: number | null;
}

export interface MafiaPlayerPublicView {
  id: string;
  nickname: string;
  alive: boolean;
  eliminatedDay: number | null;
  eliminatedBy: "mafia" | "vote" | null;
  /** Populated ONLY on game end, or on death when revealRoleOnDeath=true, or for self/fellow mafia. */
  role: MafiaRole | null;
}

export interface MafiaView {
  settings: MafiaSettings;
  stage: MafiaStage;
  runId: string | null;
  phaseId: string;
  day: number;
  players: MafiaPlayerPublicView[];
  aliveCount: number;
  endsAt: number | null;
  paused: boolean;
  serverNow: number;
  announcement: string;
  announcementDetail: string;
  myRole: MafiaRole | null;
  myAlive: boolean;
  myAcked: boolean;
  ackedCount: number;
  expectedAckCount: number;
  fellowMafiaIds: string[];
  /** Only populated for alive mafia during night. */
  mafiaNightVotes: Record<string, string>;
  myNightTarget: string | null;
  /** Only populated for doctor so UI disables consecutive self/same-target save. */
  lastDoctorTarget: string | null;
  /** Only populated for police. */
  policeLogs: MafiaPoliceLogEntry[];
  skipVoteCount: number;
  skipVoteNeeded: number;
  mySkippedToVote: boolean;
  dayVoteCount: number;
  myDayVote: string | null | undefined;
  /** Public tally after vote closes (defense / verdict). */
  dayVoteTally: Record<string, number>;
  accusedId: string | null;
  accusedVotes: number;
  finalVoteCount: number;
  finalExpectedCount: number;
  myFinalVote: boolean | null;
  finalGuiltyCount: number;
  finalSpareCount: number;
  winner: MafiaTeam | null;
  winnerReason: string | null;
  jesterWinnerId: string | null;
  timeline: MafiaTimelineEvent[];
}

const uuid = z.uuid().transform((s) => s.toLowerCase());

export const mafiaPlayerActions = [
  z.strictObject({
    action: z.literal("mafia-ack"),
    runId: uuid,
    phaseId: uuid,
  }),
  z.strictObject({
    action: z.literal("mafia-night"),
    runId: uuid,
    phaseId: uuid,
    targetId: uuid,
  }),
  z.strictObject({
    action: z.literal("mafia-skip-day"),
    runId: uuid,
    phaseId: uuid,
  }),
  z.strictObject({
    action: z.literal("mafia-vote"),
    runId: uuid,
    phaseId: uuid,
    targetId: uuid.nullable(),
  }),
  z.strictObject({
    action: z.literal("mafia-defense-done"),
    runId: uuid,
    phaseId: uuid,
  }),
  z.strictObject({
    action: z.literal("mafia-final-vote"),
    runId: uuid,
    phaseId: uuid,
    guilty: z.boolean(),
  }),
] as const;

export const mafiaHostActionSchema = z.strictObject({
  action: z.literal("mafia-control"),
  revision: z.number().int().nonnegative(),
  phaseId: uuid,
  command: z.enum(["next", "pause", "resume"]),
});

export type MafiaPlayerAction = z.output<(typeof mafiaPlayerActions)[number]>;
export type MafiaHostAction = z.output<typeof mafiaHostActionSchema>;
