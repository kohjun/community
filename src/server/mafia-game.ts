import { randomUUID } from "node:crypto";
import {
  MAFIA_DAWN_MS,
  MAFIA_DEFENSE_MS,
  MAFIA_FINAL_VOTE_MS,
  MAFIA_MAX_PLAYERS,
  MAFIA_MIN_PLAYERS,
  MAFIA_ROLE_META,
  MAFIA_ROLE_REVEAL_MS,
  MAFIA_VERDICT_MS,
  mafiaRolePlan,
  type MafiaPlayerAction,
  type MafiaPlayerState,
  type MafiaRole,
  type MafiaSettings,
  type MafiaStage,
  type MafiaState,
  type MafiaView,
} from "../domain/mafia-game";
import { AppError } from "./errors";

function shuffleDeck<T>(items: readonly T[], randomFn: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function newMafia(settings: MafiaSettings): MafiaState {
  return {
    settings,
    stage: "lobby",
    runId: null,
    phaseId: randomUUID(),
    day: 1,
    roster: [],
    roles: {},
    endsAt: null,
    pausedRemainingMs: null,
    ackedIds: [],
    mafiaVotes: {},
    doctorTarget: null,
    lastDoctorTarget: null,
    policeTarget: null,
    policeLogs: {},
    skipToVoteIds: [],
    dayVotes: {},
    accusedId: null,
    accusedVotes: 0,
    finalVotes: {},
    announcement: "",
    announcementDetail: "",
    winner: null,
    winnerReason: null,
    jesterWinnerId: null,
    timeline: [],
    finishedAt: null,
  };
}

function alivePlayers(state: MafiaState): MafiaPlayerState[] {
  return state.roster.filter((p) => p.alive);
}

function nameOf(state: MafiaState, id: string | null): string {
  if (!id) return "참가자";
  return state.roster.find((p) => p.id === id)?.nickname ?? "참가자";
}

function enterStage(
  state: MafiaState,
  stage: MafiaStage,
  now: number,
  durationMs: number | null,
  announcement: string,
  announcementDetail: string,
) {
  state.stage = stage;
  state.phaseId = randomUUID();
  state.endsAt = durationMs === null ? null : now + durationMs;
  state.pausedRemainingMs = null;
  state.announcement = announcement;
  state.announcementDetail = announcementDetail;
  if (stage === "result" || stage === "aborted") {
    state.finishedAt = now;
  }
}

function checkTeamVictory(state: MafiaState, now: number): boolean {
  const alive = alivePlayers(state);
  const aliveMafia = alive.filter((p) => state.roles[p.id] === "mafia").length;
  const aliveOthers = alive.length - aliveMafia;

  if (aliveMafia === 0) {
    state.winner = "citizens";
    state.winnerReason = "모든 마피아를 찾아내 마을의 평화를 지켜냈어요!";
    state.timeline.push({
      day: state.day,
      phase: "result",
      headline: "시민 팀 승리!",
      detail: state.winnerReason,
      tone: "victory",
    });
    enterStage(state, "result", now, null, "🎉 시민 팀 승리!", state.winnerReason);
    return true;
  }

  if (aliveMafia >= aliveOthers) {
    state.winner = "mafia";
    state.winnerReason = "마피아가 마을의 과반을 장악하며 어둠이 승리했어요!";
    state.timeline.push({
      day: state.day,
      phase: "result",
      headline: "마피아 팀 승리!",
      detail: state.winnerReason,
      tone: "victory",
    });
    enterStage(state, "result", now, null, "🕶️ 마피아 팀 승리!", state.winnerReason);
    return true;
  }

  return false;
}

function enterNight(state: MafiaState, now: number) {
  state.ackedIds = [];
  state.mafiaVotes = {};
  state.doctorTarget = null;
  state.policeTarget = null;
  state.skipToVoteIds = [];
  state.dayVotes = {};
  state.accusedId = null;
  state.accusedVotes = 0;
  state.finalVotes = {};
  enterStage(
    state,
    "night",
    now,
    state.settings.nightSeconds * 1000,
    `🌙 ${state.day}일차 밤이 되었습니다`,
    "모두 고개를 숙이고 각자 휴대폰을 확인해주세요. 특수 직업은 비밀 행동을 완료하세요.",
  );
}

function resolveNight(state: MafiaState, now: number) {
  const alive = alivePlayers(state);
  const aliveSet = new Set(alive.map((p) => p.id));

  // Tally mafia kill votes (only from alive mafia toward alive non-mafia targets).
  const voteCounts = new Map<string, number>();
  for (const [voterId, targetId] of Object.entries(state.mafiaVotes)) {
    if (!aliveSet.has(voterId) || state.roles[voterId] !== "mafia") continue;
    if (!aliveSet.has(targetId) || state.roles[targetId] === "mafia") continue;
    voteCounts.set(targetId, (voteCounts.get(targetId) ?? 0) + 1);
  }

  let topVotes = 0;
  let candidates: string[] = [];
  for (const [targetId, count] of voteCounts.entries()) {
    if (count > topVotes) {
      topVotes = count;
      candidates = [targetId];
    } else if (count === topVotes) {
      candidates.push(targetId);
    }
  }

  const chosenTarget =
    candidates.length === 0
      ? null
      : candidates.length === 1
        ? candidates[0]!
        : candidates[Math.floor(Math.random() * candidates.length)]!;

  const doctorAlive = alive.some((p) => state.roles[p.id] === "doctor");
  const savedTarget =
    doctorAlive && state.doctorTarget && aliveSet.has(state.doctorTarget)
      ? state.doctorTarget
      : null;
  state.lastDoctorTarget = savedTarget;

  let headline: string;
  let detail: string;
  let tone: "danger" | "saved" | "neutral" = "neutral";

  if (!chosenTarget) {
    headline = `☀️ ${state.day}일차 아침 · 평화로운 밤이었어요`;
    detail = "지난밤 아무 일도 일어나지 않았습니다. 지금부터 낮 토론을 준비하세요.";
    tone = "neutral";
  } else if (savedTarget === chosenTarget) {
    headline = `☀️ ${state.day}일차 아침 · 의사의 기적 같은 치료!`;
    detail = "마피아의 습격이 있었지만 의사가 정확히 지켜내 아무도 희생되지 않았어요!";
    tone = "saved";
  } else {
    const victim = state.roster.find((p) => p.id === chosenTarget)!;
    victim.alive = false;
    victim.eliminatedDay = state.day;
    victim.eliminatedBy = "mafia";
    const roleHint = state.settings.revealRoleOnDeath
      ? ` (${MAFIA_ROLE_META[state.roles[victim.id]!].name})`
      : "";
    headline = `☀️ ${state.day}일차 아침 · ${victim.nickname}님이 습격당했어요`;
    detail = `지난밤 ${victim.nickname}님${roleHint}이 마피아의 손에 쓰러졌습니다.`;
    tone = "danger";
  }

  state.timeline.push({
    day: state.day,
    phase: "night",
    headline,
    detail,
    tone,
  });

  if (checkTeamVictory(state, now)) return;
  enterStage(state, "dawn", now, MAFIA_DAWN_MS, headline, detail);
}

function enterDay(state: MafiaState, now: number) {
  state.skipToVoteIds = [];
  enterStage(
    state,
    "day",
    now,
    state.settings.daySeconds * 1000,
    `🗣️ ${state.day}일차 낮 토론`,
    "자유롭게 대화하며 의심되는 사람을 찾아보세요. 과반이 동의하면 바로 투표로 넘어가요.",
  );
}

function enterVote(state: MafiaState, now: number) {
  state.dayVotes = {};
  state.accusedId = null;
  state.accusedVotes = 0;
  state.finalVotes = {};
  enterStage(
    state,
    "vote",
    now,
    state.settings.voteSeconds * 1000,
    `🗳️ ${state.day}일차 용의자 지목 투표`,
    "마피아로 의심되는 사람을 한 명 지목하거나 기권하세요.",
  );
}

function resolveVote(state: MafiaState, now: number) {
  const alive = alivePlayers(state);
  const aliveSet = new Set(alive.map((p) => p.id));
  const counts = new Map<string, number>();
  let abstainCount = 0;

  for (const [voterId, targetId] of Object.entries(state.dayVotes)) {
    if (!aliveSet.has(voterId)) continue;
    if (targetId && aliveSet.has(targetId)) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    } else {
      abstainCount++;
    }
  }

  let maxVotes = 0;
  let leaders: string[] = [];
  for (const [targetId, count] of counts.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [targetId];
    } else if (count === maxVotes) {
      leaders.push(targetId);
    }
  }

  if (leaders.length !== 1 || maxVotes === 0 || maxVotes <= abstainCount) {
    const headline = `⚖️ ${state.day}일차 투표 부결`;
    const detail =
      leaders.length > 1
        ? "최다 득표자가 동률이라 오늘은 아무도 지목되지 않았어요."
        : "충분한 표가 모이지 않아 오늘은 처형 없이 밤으로 넘어가요.";
    state.timeline.push({ day: state.day, phase: "vote", headline, detail, tone: "neutral" });
    enterStage(state, "verdict", now, MAFIA_VERDICT_MS, headline, detail);
    return;
  }

  const accusedId = leaders[0]!;
  state.accusedId = accusedId;
  state.accusedVotes = maxVotes;
  state.finalVotes = {};
  enterStage(
    state,
    "defense",
    now,
    MAFIA_DEFENSE_MS,
    `🎤 ${nameOf(state, accusedId)}님의 최후 변론`,
    `${nameOf(state, accusedId)}님이 ${maxVotes}표로 지목됐어요. 변론을 듣고 최종 처형 여부를 정해요.`,
  );
}

function enterFinalVote(state: MafiaState, now: number) {
  state.finalVotes = {};
  const accusedName = nameOf(state, state.accusedId);
  enterStage(
    state,
    "final-vote",
    now,
    MAFIA_FINAL_VOTE_MS,
    `⚖️ ${accusedName}님 최종 찬반 투표`,
    `찬성이 반대보다 많으면 ${accusedName}님이 처형돼요.`,
  );
}

function resolveFinalVote(state: MafiaState, now: number) {
  const accused = state.roster.find((p) => p.id === state.accusedId && p.alive);
  if (!accused) {
    state.day++;
    enterNight(state, now);
    return;
  }
  const aliveSet = new Set(alivePlayers(state).map((p) => p.id));
  let guilty = 0;
  let spare = 0;
  for (const [voterId, vote] of Object.entries(state.finalVotes)) {
    if (!aliveSet.has(voterId) || voterId === accused.id) continue;
    if (vote) guilty++;
    else spare++;
  }

  if (guilty > spare) {
    accused.alive = false;
    accused.eliminatedDay = state.day;
    accused.eliminatedBy = "vote";
    const accusedRole = state.roles[accused.id]!;

    // Jester wins immediately when executed by day vote!
    if (accusedRole === "jester") {
      state.winner = "jester";
      state.jesterWinnerId = accused.id;
      state.winnerReason = `광대 ${accused.nickname}님이 모두를 속이고 처형당해 단독 승리했어요!`;
      state.timeline.push({
        day: state.day,
        phase: "result",
        headline: `🃏 광대 ${accused.nickname}님 단독 승리!`,
        detail: state.winnerReason,
        tone: "victory",
      });
      enterStage(
        state,
        "result",
        now,
        null,
        `🃏 광대 ${accused.nickname}님 단독 승리!`,
        state.winnerReason,
      );
      return;
    }

    const roleHint = state.settings.revealRoleOnDeath
      ? ` · 정체는 ${MAFIA_ROLE_META[accusedRole].emoji} ${MAFIA_ROLE_META[accusedRole].name}!`
      : "";
    const headline = `🔥 ${accused.nickname}님이 처형되었습니다`;
    const detail = `찬성 ${guilty}표 vs 반대 ${spare}표로 처형이 확정됐어요${roleHint}`;
    state.timeline.push({
      day: state.day,
      phase: "vote",
      headline,
      detail,
      tone: accusedRole === "mafia" ? "saved" : "danger",
    });

    if (checkTeamVictory(state, now)) return;
    enterStage(state, "verdict", now, MAFIA_VERDICT_MS, headline, detail);
    return;
  }

  const headline = `🕊️ ${accused.nickname}님이 살아남았습니다`;
  const detail = `찬성 ${guilty}표 vs 반대 ${spare}표로 처형이 부결됐어요. 곧 밤이 찾아옵니다.`;
  state.timeline.push({ day: state.day, phase: "vote", headline, detail, tone: "neutral" });
  enterStage(state, "verdict", now, MAFIA_VERDICT_MS, headline, detail);
}

function allNightActionsSubmitted(state: MafiaState): boolean {
  const alive = alivePlayers(state);
  const ackSet = new Set(state.ackedIds);
  return alive.every((p) => {
    const role = state.roles[p.id];
    if (role === "mafia") return state.mafiaVotes[p.id] !== undefined;
    if (role === "police") return state.policeTarget !== null;
    if (role === "doctor") return state.doctorTarget !== null;
    return ackSet.has(p.id);
  });
}

function advanceStage(state: MafiaState, now: number) {
  if (state.stage === "role-reveal") {
    enterNight(state, now);
  } else if (state.stage === "night") {
    resolveNight(state, now);
  } else if (state.stage === "dawn") {
    enterDay(state, now);
  } else if (state.stage === "day") {
    enterVote(state, now);
  } else if (state.stage === "vote") {
    resolveVote(state, now);
  } else if (state.stage === "defense") {
    enterFinalVote(state, now);
  } else if (state.stage === "final-vote") {
    resolveFinalVote(state, now);
  } else if (state.stage === "verdict") {
    state.day++;
    enterNight(state, now);
  }
}

export function startMafia(
  state: MafiaState,
  players: { id: string; nickname: string }[],
  now: number,
  randomFn: () => number = Math.random,
) {
  if (players.length < MAFIA_MIN_PLAYERS || players.length > MAFIA_MAX_PLAYERS) {
    throw new AppError(
      "VALIDATION",
      `자동 사회자 마피아는 ${MAFIA_MIN_PLAYERS}~${MAFIA_MAX_PLAYERS}명이 필요해요.`,
    );
  }
  const fresh = newMafia(state.settings);
  Object.assign(state, fresh);
  state.runId = randomUUID();
  state.day = 1;
  state.roster = players.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    alive: true,
    eliminatedDay: null,
    eliminatedBy: null,
  }));
  const deck = shuffleDeck(mafiaRolePlan(players.length, state.settings.includeJester), randomFn);
  for (let i = 0; i < players.length; i++) {
    state.roles[players[i]!.id] = deck[i]!;
  }
  enterStage(
    state,
    "role-reveal",
    now,
    MAFIA_ROLE_REVEAL_MS,
    "🎭 비밀 역할이 배정되었습니다",
    "주변 사람이 보지 못하게 내 역할만 확인한 뒤 ‘확인 완료’를 눌러주세요.",
  );
}

export function tickMafia(state: MafiaState, now: number): boolean {
  if (
    state.stage === "lobby" ||
    state.stage === "result" ||
    state.stage === "aborted" ||
    state.pausedRemainingMs !== null ||
    state.endsAt === null
  ) {
    return false;
  }
  if (now < state.endsAt) return false;
  advanceStage(state, now);
  return true;
}

export function actMafia(
  state: MafiaState,
  playerId: string,
  action: MafiaPlayerAction,
  now: number,
) {
  if (!state.runId || state.runId !== action.runId || state.phaseId !== action.phaseId) {
    throw new AppError("CONFLICT", "이미 다음 단계로 넘어갔어요. 최신 화면을 확인해주세요.");
  }
  if (state.pausedRemainingMs !== null) {
    throw new AppError("CONFLICT", "일시정지 중이에요. 호스트가 재개하면 진행돼요.");
  }
  const actor = state.roster.find((p) => p.id === playerId);
  if (!actor) throw new AppError("FORBIDDEN", "이번 마피아 게임 참가자가 아니에요.");
  if (!actor.alive) throw new AppError("FORBIDDEN", "탈락한 참가자는 행동할 수 없어요.");

  const role = state.roles[playerId]!;

  if (action.action === "mafia-ack") {
    if (state.stage !== "role-reveal" && state.stage !== "night") {
      throw new AppError("CONFLICT", "지금은 확인 버튼을 누르는 단계가 아니에요.");
    }
    if (state.stage === "night" && (role === "mafia" || role === "police" || role === "doctor")) {
      throw new AppError("VALIDATION", "특수 직업은 대상을 선택해주세요.");
    }
    if (!state.ackedIds.includes(playerId)) state.ackedIds.push(playerId);
    if (
      state.stage === "role-reveal" &&
      alivePlayers(state).every((p) => state.ackedIds.includes(p.id))
    ) {
      enterNight(state, now);
    } else if (state.stage === "night" && allNightActionsSubmitted(state)) {
      resolveNight(state, now);
    }
    return;
  }

  if (action.action === "mafia-night") {
    if (state.stage !== "night") throw new AppError("CONFLICT", "밤 시간에만 행동할 수 있어요.");
    const target = state.roster.find((p) => p.id === action.targetId && p.alive);
    if (!target) throw new AppError("VALIDATION", "생존한 참가자를 선택해주세요.");

    if (role === "mafia") {
      if (state.roles[target.id] === "mafia") {
        throw new AppError("VALIDATION", "동료 마피아는 공격 대상으로 고를 수 없어요.");
      }
      state.mafiaVotes[playerId] = target.id;
    } else if (role === "police") {
      if (target.id === playerId) {
        throw new AppError("VALIDATION", "본인 외의 참가자를 조사해주세요.");
      }
      if (state.policeTarget !== null) {
        throw new AppError("CONFLICT", "오늘 밤 조사를 이미 완료했어요.");
      }
      state.policeTarget = target.id;
      const list = state.policeLogs[playerId] ?? [];
      list.push({
        day: state.day,
        targetId: target.id,
        targetNickname: target.nickname,
        isMafia: state.roles[target.id] === "mafia",
      });
      state.policeLogs[playerId] = list;
    } else if (role === "doctor") {
      if (state.lastDoctorTarget === target.id) {
        throw new AppError("VALIDATION", "어젯밤 보호한 사람은 연속으로 보호할 수 없어요.");
      }
      state.doctorTarget = target.id;
    } else {
      throw new AppError("FORBIDDEN", "시민과 광대는 ‘밤 확인’ 버튼을 눌러주세요.");
    }

    if (allNightActionsSubmitted(state)) {
      resolveNight(state, now);
    }
    return;
  }

  if (action.action === "mafia-skip-day") {
    if (state.stage !== "day") throw new AppError("CONFLICT", "낮 토론 중에만 요청할 수 있어요.");
    if (!state.skipToVoteIds.includes(playerId)) state.skipToVoteIds.push(playerId);
    const needed = Math.floor(alivePlayers(state).length / 2) + 1;
    if (state.skipToVoteIds.length >= needed) {
      enterVote(state, now);
    }
    return;
  }

  if (action.action === "mafia-vote") {
    if (state.stage !== "vote") throw new AppError("CONFLICT", "투표 시간에만 제출할 수 있어요.");
    if (action.targetId !== null) {
      const target = state.roster.find((p) => p.id === action.targetId && p.alive);
      if (!target) throw new AppError("VALIDATION", "생존한 참가자를 지목해주세요.");
      if (target.id === playerId) throw new AppError("VALIDATION", "본인은 지목할 수 없어요.");
    }
    state.dayVotes[playerId] = action.targetId;
    if (alivePlayers(state).every((p) => Object.hasOwn(state.dayVotes, p.id))) {
      resolveVote(state, now);
    }
    return;
  }

  if (action.action === "mafia-defense-done") {
    if (state.stage !== "defense") throw new AppError("CONFLICT", "최후 변론 단계가 아니에요.");
    if (state.accusedId !== playerId) {
      throw new AppError("FORBIDDEN", "지목된 당사자만 변론을 마칠 수 있어요.");
    }
    enterFinalVote(state, now);
    return;
  }

  if (action.action === "mafia-final-vote") {
    if (state.stage !== "final-vote") {
      throw new AppError("CONFLICT", "최종 찬반 투표 단계가 아니에요.");
    }
    if (state.accusedId === playerId) {
      throw new AppError("FORBIDDEN", "지목된 당사자는 최종 찬반 투표에 참여할 수 없어요.");
    }
    state.finalVotes[playerId] = action.guilty;
    const voters = alivePlayers(state).filter((p) => p.id !== state.accusedId);
    if (voters.every((p) => Object.hasOwn(state.finalVotes, p.id))) {
      resolveFinalVote(state, now);
    }
  }
}

export function controlMafia(state: MafiaState, command: "next" | "pause" | "resume", now: number) {
  if (state.stage === "lobby" || state.stage === "result" || state.stage === "aborted") {
    throw new AppError("CONFLICT", "진행 중인 마피아 게임에서만 사용할 수 있어요.");
  }
  if (command === "pause") {
    if (state.pausedRemainingMs !== null || state.endsAt === null) return;
    state.pausedRemainingMs = Math.max(1000, state.endsAt - now);
    state.endsAt = null;
    return;
  }
  if (command === "resume") {
    if (state.pausedRemainingMs === null) return;
    state.endsAt = now + state.pausedRemainingMs;
    state.pausedRemainingMs = null;
    return;
  }
  advanceStage(state, now);
}

export function abortMafia(state: MafiaState, now: number) {
  state.stage = "aborted";
  state.endsAt = null;
  state.pausedRemainingMs = null;
  state.finishedAt = now;
  state.announcement = "게임이 중단되었습니다";
  state.announcementDetail = "모든 참가자의 비밀 정체를 공개합니다.";
}

export function mafiaView(state: MafiaState, viewerId: string | null, now: number): MafiaView {
  const revealedAll = state.stage === "result" || state.stage === "aborted";
  const me = viewerId ? (state.roster.find((p) => p.id === viewerId) ?? null) : null;
  const myRole: MafiaRole | null = me ? (state.roles[me.id] ?? null) : null;
  const myAlive = Boolean(me?.alive);
  const fellowMafiaIds =
    myRole === "mafia" || revealedAll
      ? state.roster.filter((p) => state.roles[p.id] === "mafia").map((p) => p.id)
      : [];

  const players = state.roster.map((p) => {
    const canSeeRole =
      revealedAll ||
      (me !== null && p.id === me.id) ||
      (myRole === "mafia" && state.roles[p.id] === "mafia") ||
      (!p.alive && state.settings.revealRoleOnDeath);
    return {
      id: p.id,
      nickname: p.nickname,
      alive: p.alive,
      eliminatedDay: p.eliminatedDay,
      eliminatedBy: p.eliminatedBy,
      role: canSeeRole ? (state.roles[p.id] ?? null) : null,
    };
  });

  const alive = alivePlayers(state);
  const aliveCount = alive.length;

  let ackedCount = 0;
  let expectedAckCount = aliveCount;
  let myAcked = false;
  if (state.stage === "role-reveal") {
    ackedCount = alive.filter((p) => state.ackedIds.includes(p.id)).length;
    myAcked = me !== null && state.ackedIds.includes(me.id);
  } else if (state.stage === "night") {
    const ackSet = new Set(state.ackedIds);
    ackedCount = alive.filter((p) => {
      const r = state.roles[p.id];
      if (r === "mafia") return state.mafiaVotes[p.id] !== undefined;
      if (r === "police") return state.policeTarget !== null;
      if (r === "doctor") return state.doctorTarget !== null;
      return ackSet.has(p.id);
    }).length;
    if (me && myAlive) {
      if (myRole === "mafia") myAcked = state.mafiaVotes[me.id] !== undefined;
      else if (myRole === "police") myAcked = state.policeTarget !== null;
      else if (myRole === "doctor") myAcked = state.doctorTarget !== null;
      else myAcked = ackSet.has(me.id);
    }
  } else {
    expectedAckCount = 0;
  }

  let myNightTarget: string | null = null;
  if (me && myAlive && state.stage === "night") {
    if (myRole === "mafia") myNightTarget = state.mafiaVotes[me.id] ?? null;
    else if (myRole === "police") myNightTarget = state.policeTarget;
    else if (myRole === "doctor") myNightTarget = state.doctorTarget;
  }

  const dayVoteTally: Record<string, number> = {};
  if (state.stage === "defense" || state.stage === "final-vote" || state.stage === "verdict") {
    for (const targetId of Object.values(state.dayVotes)) {
      if (!targetId) continue;
      dayVoteTally[targetId] = (dayVoteTally[targetId] ?? 0) + 1;
    }
  }

  const finalVoters = alive.filter((p) => p.id !== state.accusedId);
  let finalGuiltyCount = 0;
  let finalSpareCount = 0;
  if (state.stage === "verdict" || revealedAll) {
    for (const [voterId, guilty] of Object.entries(state.finalVotes)) {
      if (voterId === state.accusedId) continue;
      if (guilty) finalGuiltyCount++;
      else finalSpareCount++;
    }
  }

  return {
    settings: state.settings,
    stage: state.stage,
    runId: state.runId,
    phaseId: state.phaseId,
    day: state.day,
    players,
    aliveCount,
    endsAt: state.endsAt,
    paused: state.pausedRemainingMs !== null,
    serverNow: now,
    announcement: state.announcement,
    announcementDetail: state.announcementDetail,
    myRole,
    myAlive,
    myAcked,
    ackedCount,
    expectedAckCount,
    fellowMafiaIds,
    mafiaNightVotes: myRole === "mafia" && state.stage === "night" ? { ...state.mafiaVotes } : {},
    myNightTarget,
    lastDoctorTarget: myRole === "doctor" ? state.lastDoctorTarget : null,
    policeLogs: me && myRole === "police" ? [...(state.policeLogs[me.id] ?? [])] : [],
    skipVoteCount: state.skipToVoteIds.length,
    skipVoteNeeded: Math.floor(aliveCount / 2) + 1,
    mySkippedToVote: me !== null && state.skipToVoteIds.includes(me.id),
    dayVoteCount: Object.keys(state.dayVotes).length,
    myDayVote: me && Object.hasOwn(state.dayVotes, me.id) ? state.dayVotes[me.id] : undefined,
    dayVoteTally,
    accusedId: state.accusedId,
    accusedVotes: state.accusedVotes,
    finalVoteCount: Object.keys(state.finalVotes).length,
    finalExpectedCount: finalVoters.length,
    myFinalVote: me && Object.hasOwn(state.finalVotes, me.id) ? state.finalVotes[me.id]! : null,
    finalGuiltyCount,
    finalSpareCount,
    winner: state.winner,
    winnerReason: state.winnerReason,
    jesterWinnerId: state.jesterWinnerId,
    timeline: state.timeline,
  };
}
