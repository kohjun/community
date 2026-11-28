import { z } from "zod";

export const CLOCKTOWER_MIN_ENTRIES = 2;
export const CLOCKTOWER_MAX_ENTRIES = 30;
export const CLOCKTOWER_MIN_PLAYERS = 2;
export const CLOCKTOWER_MAX_PLAYERS = 30;

export const CLOCKTOWER_WIN_RULES = ["first", "last", "top-n", "bottom-n", "ranking"] as const;
export type ClocktowerWinRule = (typeof CLOCKTOWER_WIN_RULES)[number];

export const CLOCKTOWER_COURSE_STYLES = ["classic", "chaos", "turbo"] as const;
export type ClocktowerCourseStyle = (typeof CLOCKTOWER_COURSE_STYLES)[number];

export const CLOCKTOWER_INPUT_MODES = ["members", "custom"] as const;
export type ClocktowerInputMode = (typeof CLOCKTOWER_INPUT_MODES)[number];

export const CLOCKTOWER_WIN_RULE_META: Record<
  ClocktowerWinRule,
  {
    label: string;
    shortLabel: string;
    emoji: string;
    description: string;
    focusTarget: "leader" | "laggard";
  }
> = {
  first: {
    label: "1등 당첨",
    shortLabel: "1등 당첨",
    emoji: "👑",
    description: "가장 먼저 결승 게이트를 통과한 1명(항목)이 당첨돼요. 메뉴·우승자 뽑기에 딱!",
    focusTarget: "leader",
  },
  last: {
    label: "꼴등 당첨",
    shortLabel: "꼴등 당첨",
    emoji: "💸",
    description: "가장 마지막까지 남은 1명이 당첨돼요. 술값·커피 내기와 벌칙자 뽑기에 최고!",
    focusTarget: "laggard",
  },
  "top-n": {
    label: "상위 N명 당첨",
    shortLabel: "상위 N명",
    emoji: "🎯",
    description: "가장 먼저 도착한 N명을 한 번에 뽑아요. 팀장·선발 인원 뽑기에 좋아요.",
    focusTarget: "leader",
  },
  "bottom-n": {
    label: "하위 N명 당첨",
    shortLabel: "하위 N명",
    emoji: "🔥",
    description: "가장 늦게 도착한 N명이 당첨돼요. 벌칙 멤버 여러 명 정할 때 추천해요.",
    focusTarget: "laggard",
  },
  ranking: {
    label: "전체 순위 정하기",
    shortLabel: "전체 순위",
    emoji: "📋",
    description: "도착 순서대로 1위부터 끝까지 전체 순위표를 정해요. 발표·청소·자리 순서에 딱!",
    focusTarget: "leader",
  },
};

export const CLOCKTOWER_COURSE_META: Record<
  ClocktowerCourseStyle,
  {
    label: string;
    emoji: string;
    badge: string;
    description: string;
  }
> = {
  classic: {
    label: "클래식 시계탑",
    emoji: "⚙️",
    badge: "밸런스 · 약 18~24초",
    description: "톱니바퀴, 무게 시소, 뒤집히는 바가지가 균형 있게 배치된 대표 코스예요.",
  },
  chaos: {
    label: "혼돈의 기어",
    emoji: "🌀",
    badge: "대역전 · 약 22~30초",
    description: "고속 역회전 기어, 더블 바가지, 바람 리프트까지 막판 뒤집기가 속출해요.",
  },
  turbo: {
    label: "초고속 드롭",
    emoji: "⚡",
    badge: "스피드 · 약 12~17초",
    description: "빠르게 쏟아져 내리는 단기 결전 코스! 점심 메뉴나 즉석 내기에 딱이에요.",
  },
};

export interface ClocktowerPreset {
  id: string;
  label: string;
  emoji: string;
  defaultRule: ClocktowerWinRule;
  entries: readonly string[];
}

export const CLOCKTOWER_PRESETS: readonly ClocktowerPreset[] = [
  {
    id: "bet-members",
    label: "커피·술값 내기",
    emoji: "☕",
    defaultRule: "last",
    entries: ["민수", "지연", "현우", "서연", "도윤", "하은"],
  },
  {
    id: "penalty",
    label: "벌칙 룰렛",
    emoji: "🔥",
    defaultRule: "first",
    entries: [
      "노래 1소절 부르기",
      "흑역사 1개 풀기",
      "30초 사투리 쓰기",
      "물 한 잔 원샷",
      "옆 사람 칭찬 3개",
      "애교 멘트 1줄",
      "1라운드 면제권",
      "단체 사진 포즈 지휘",
    ],
  },
  {
    id: "lunch",
    label: "점심·회식 메뉴",
    emoji: "🍽️",
    defaultRule: "first",
    entries: ["김치찌개", "돈까스", "마라탕", "초밥", "국밥", "파스타", "치킨", "삼겹살"],
  },
  {
    id: "afterparty",
    label: "2차 장소 정하기",
    emoji: "🍻",
    defaultRule: "first",
    entries: ["호프집", "코인노래방", "보드게임 카페", "디저트 카페", "이자카야", "야간 산책"],
  },
];

export const CLOCKTOWER_MARBLE_PALETTE = [
  "#38BDF8", // sky
  "#FB7185", // rose
  "#FBBF24", // amber
  "#34D399", // emerald
  "#A78BFA", // violet
  "#FB923C", // orange
  "#2DD4BF", // teal
  "#F472B6", // pink
  "#60A5FA", // blue
  "#A3E635", // lime
  "#E879F9", // fuchsia
  "#F87171", // red
  "#22D3EE", // cyan
  "#FACC15", // yellow
  "#818CF8", // indigo
  "#4ADE80", // green
] as const;

export function clocktowerColorForIndex(index: number): string {
  return CLOCKTOWER_MARBLE_PALETTE[index % CLOCKTOWER_MARBLE_PALETTE.length]!;
}

export interface ClocktowerSettings {
  winRule: ClocktowerWinRule;
  pickCount: number;
  courseStyle: ClocktowerCourseStyle;
  inputMode: ClocktowerInputMode;
  customEntries: string[];
}

export const DEFAULT_CLOCKTOWER_SETTINGS: ClocktowerSettings = {
  winRule: "last",
  pickCount: 1,
  courseStyle: "classic",
  inputMode: "members",
  customEntries: [],
};

const cleanEntry = z
  .string()
  .trim()
  .normalize()
  .min(1)
  .max(24)
  .refine(
    (s) => !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/u.test(s),
    "보이지 않는 문자를 제외해주세요.",
  );

export const clocktowerSettingsFields = {
  clocktowerWinRule: z.enum(CLOCKTOWER_WIN_RULES).default(DEFAULT_CLOCKTOWER_SETTINGS.winRule),
  clocktowerPickCount: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(DEFAULT_CLOCKTOWER_SETTINGS.pickCount),
  clocktowerCourseStyle: z
    .enum(CLOCKTOWER_COURSE_STYLES)
    .default(DEFAULT_CLOCKTOWER_SETTINGS.courseStyle),
  clocktowerInputMode: z
    .enum(CLOCKTOWER_INPUT_MODES)
    .default(DEFAULT_CLOCKTOWER_SETTINGS.inputMode),
  clocktowerCustomEntries: z
    .array(cleanEntry)
    .max(CLOCKTOWER_MAX_ENTRIES)
    .default(DEFAULT_CLOCKTOWER_SETTINGS.customEntries),
};

export function clocktowerSettingsFrom(source: {
  clocktowerWinRule: ClocktowerWinRule;
  clocktowerPickCount: number;
  clocktowerCourseStyle: ClocktowerCourseStyle;
  clocktowerInputMode: ClocktowerInputMode;
  clocktowerCustomEntries: string[];
}): ClocktowerSettings {
  return {
    winRule: source.clocktowerWinRule,
    pickCount: source.clocktowerPickCount,
    courseStyle: source.clocktowerCourseStyle,
    inputMode: source.clocktowerInputMode,
    customEntries: [...source.clocktowerCustomEntries],
  };
}

export interface ClocktowerEntry {
  id: string;
  label: string;
  color: string;
  playerId: string | null;
}

export interface ClocktowerRankingRow {
  entryId: string;
  label: string;
  color: string;
  playerId: string | null;
  rank: number;
  finishMs: number;
  picked: boolean;
}

export type ClocktowerStage = "lobby" | "running" | "result" | "aborted";

export interface ClocktowerState {
  settings: ClocktowerSettings;
  stage: ClocktowerStage;
  runId: string | null;
  phaseId: string;
  seed: number;
  entries: ClocktowerEntry[];
  startedAt: number | null;
  rankings: ClocktowerRankingRow[];
  finishedAt: number | null;
}

export interface ClocktowerView {
  settings: ClocktowerSettings;
  stage: ClocktowerStage;
  runId: string | null;
  phaseId: string;
  seed: number;
  entries: ClocktowerEntry[];
  startedAt: number | null;
  serverNow: number;
  rankings: ClocktowerRankingRow[];
  pickedEntries: ClocktowerRankingRow[];
}

export function parseClocktowerEntriesInput(raw: string): string[] {
  const parts = raw
    .split(/[\n,]+/g)
    .map((item) => item.trim().slice(0, 24))
    .filter(Boolean);
  return parts.slice(0, CLOCKTOWER_MAX_ENTRIES);
}

/**
 * Given entries ordered by arrival (index 0 = 1st place, last = slowest),
 * computes final rankings and marks which entries are selected ("당첨") per winRule.
 */
export function resolveClocktowerOutcome(
  ordered: readonly { entry: ClocktowerEntry; finishMs: number }[],
  winRule: ClocktowerWinRule,
  pickCount: number,
): ClocktowerRankingRow[] {
  const total = ordered.length;
  const clampedPick = Math.max(1, Math.min(total, pickCount));
  return ordered.map((item, idx) => {
    const rank = idx + 1;
    let picked = false;
    if (winRule === "first") picked = rank === 1;
    else if (winRule === "last") picked = rank === total;
    else if (winRule === "top-n") picked = rank <= clampedPick;
    else if (winRule === "bottom-n") picked = rank > total - clampedPick;
    else picked = rank === 1; // ranking mode highlights 1st as lead badge while showing full list
    return {
      entryId: item.entry.id,
      label: item.entry.label,
      color: item.entry.color,
      playerId: item.entry.playerId,
      rank,
      finishMs: Math.max(0, Math.round(item.finishMs)),
      picked,
    };
  });
}

export function clocktowerOutcomeHeadline(
  rankings: readonly ClocktowerRankingRow[],
  winRule: ClocktowerWinRule,
): { headline: string; subline: string } {
  if (rankings.length === 0) {
    return { headline: "시계탑 드롭 완료!", subline: "결과를 확인해보세요." };
  }
  const picked = rankings.filter((r) => r.picked);
  if (winRule === "ranking") {
    const first = rankings[0]!;
    return {
      headline: `1위 ${first.label} · 전체 ${rankings.length}순위 확정`,
      subline: rankings
        .slice(0, 4)
        .map((r) => `${r.rank}위 ${r.label}`)
        .join(" → "),
    };
  }
  if (winRule === "last") {
    const target = picked[0] ?? rankings[rankings.length - 1]!;
    return {
      headline: `💸 꼴등 당첨 · ${target.label}`,
      subline: `1위 ${rankings[0]!.label} (${(rankings[0]!.finishMs / 1000).toFixed(2)}초) · 총 ${rankings.length}개 구슬`,
    };
  }
  if (winRule === "first") {
    const target = picked[0] ?? rankings[0]!;
    return {
      headline: `👑 1등 당첨 · ${target.label}`,
      subline: `${(target.finishMs / 1000).toFixed(2)}초 만에 시계탑 완주 · 총 ${rankings.length}개 구슬`,
    };
  }
  const names = picked.map((p) => p.label).join(", ");
  const prefix = winRule === "top-n" ? `🎯 상위 ${picked.length}명 당첨` : `🔥 하위 ${picked.length}명 당첨`;
  return {
    headline: `${prefix} · ${names}`,
    subline: `총 ${rankings.length}개 구슬 중 ${picked.length}개 선정 완료`,
  };
}

const uuid = z.uuid().transform((s) => s.toLowerCase());

export const clocktowerHostActionSchema = z.strictObject({
  action: z.literal("clocktower-complete"),
  revision: z.number().int().nonnegative(),
  phaseId: uuid,
  orderedIds: z.array(z.string().min(1).max(64)).min(2).max(CLOCKTOWER_MAX_ENTRIES),
  finishTimesMs: z.array(z.number().int().min(0).max(180_000)).min(2).max(CLOCKTOWER_MAX_ENTRIES),
});

export type ClocktowerHostAction = z.output<typeof clocktowerHostActionSchema>;
