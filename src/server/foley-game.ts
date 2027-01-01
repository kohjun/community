import { randomInt, randomUUID } from "node:crypto";
import {
  FOLEY_AWARDS,
  FOLEY_CUES,
  FOLEY_FILM_MS,
  FOLEY_MAX,
  FOLEY_MIN,
  FOLEY_PREFETCH_MS,
  FOLEY_RECORD_SECONDS,
  FOLEY_VOTE_SECONDS,
  DEFAULT_FOLEY_FILM,
  type FoleyFilmId,
  type FoleyState,
  type FoleyView,
} from "../domain/foley";
import { AppError } from "./errors";

export function newFoley(filmId: FoleyFilmId = DEFAULT_FOLEY_FILM): FoleyState {
  return {
    filmId,
    runId: randomUUID(),
    stage: "lobby",
    players: [],
    slots: [],
    startsAt: 0,
    endsAt: null,
    audioExpiresAt: 0,
    interrupted: false,
    ballots: [],
  };
}

function shuffled<T>(values: readonly T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function startFoley(state: FoleyState, players: FoleyState["players"], now: number) {
  if (state.stage !== "lobby") throw new AppError("CONFLICT", "대기실에서 시작해주세요.");
  if (
    players.length < FOLEY_MIN ||
    players.length > FOLEY_MAX ||
    new Set(players.map((p) => p.id)).size !== players.length ||
    players.some((p) => !p.id || !p.nickname.trim())
  )
    throw new AppError("VALIDATION", "닉네임을 정한 참가자 4~16명이 필요해요.");

  // Each main cue is recorded once. Deal in random seat order so the same
  // player does not always get the extra job when the group size is uneven.
  const seats = shuffled(players);
  const main = FOLEY_CUES.filter((cue) => cue.id < 9);
  const extras = shuffled(FOLEY_CUES.filter((cue) => cue.id >= 9));
  const cues = [...main, ...extras.slice(0, Math.max(0, seats.length - main.length))];
  state.players = players.map(({ id, nickname }) => ({ id, nickname }));
  state.slots = shuffled(cues)
    .map((cue, i) => ({
      cueId: cue.id,
      playerId: seats[i % seats.length]!.id,
      submitted: false,
    }))
    .sort((a, b) => FOLEY_CUES[a.cueId]!.at - FOLEY_CUES[b.cueId]!.at);
  state.stage = "recording";
  state.startsAt = now;
  state.endsAt = now + FOLEY_RECORD_SECONDS * 1000;
  state.audioExpiresAt = now + 30 * 60_000;
}

function screen(state: FoleyState, at: number) {
  state.stage = "screening";
  state.startsAt = at + FOLEY_PREFETCH_MS;
  state.endsAt = state.startsAt + FOLEY_FILM_MS;
}

function finish(state: FoleyState, at: number, interrupted = false) {
  state.stage = "result";
  state.startsAt = at;
  state.endsAt = null;
  if (interrupted) {
    state.interrupted = true;
    state.slots = [];
    state.ballots = [];
  }
}

export function tickFoley(state: FoleyState, now: number): boolean {
  let changed = false;
  // Use the prior deadline, including if all clients slept through a stage.
  while (state.endsAt !== null && now >= state.endsAt) {
    const at = state.endsAt;
    switch (state.stage) {
      case "recording":
        if (state.slots.some((slot) => slot.submitted)) screen(state, at);
        else finish(state, at, true);
        break;
      case "screening":
        state.stage = "voting";
        state.startsAt = at;
        state.endsAt = at + FOLEY_VOTE_SECONDS * 1000;
        break;
      case "voting":
        finish(state, at);
        break;
      default:
        return changed;
    }
    changed = true;
  }
  return changed;
}

function requireStage(state: FoleyState, stage: "recording" | "voting", now: number) {
  if (state.stage !== stage || state.endsAt === null || now < state.startsAt || now >= state.endsAt)
    throw new AppError("CONFLICT", "단계가 바뀌었어요. 게임 화면을 다시 확인해주세요.");
}

export function submitFoley(
  state: FoleyState,
  playerId: string,
  input: { runId: string; cueId: number },
  now: number,
) {
  requireStage(state, "recording", now);
  if (input.runId !== state.runId) throw new AppError("CONFLICT", "다른 게임의 녹음이에요.");
  const slot = state.slots.find((s) => s.cueId === input.cueId);
  if (!slot || slot.playerId !== playerId)
    throw new AppError("FORBIDDEN", "자신이 맡은 효과음만 제출할 수 있어요.");
  if (slot.submitted) throw new AppError("CONFLICT", "이미 제출한 효과음이에요.");
  slot.submitted = true;
}

export function startScreening(state: FoleyState, now: number) {
  requireStage(state, "recording", now);
  if (!state.slots.some((slot) => slot.submitted))
    throw new AppError("CONFLICT", "효과음이 하나 이상 모이면 상영할 수 있어요.");
  screen(state, now);
}

export function voteFoley(
  state: FoleyState,
  playerId: string,
  input: { runId: string; votes: number[] },
  now: number,
): boolean {
  if (input.runId !== state.runId) throw new AppError("CONFLICT", "다른 게임의 투표예요.");
  if (!state.players.some((p) => p.id === playerId))
    throw new AppError("FORBIDDEN", "이번 게임 참가자만 투표할 수 있어요.");
  const previous = state.ballots.find((b) => b.playerId === playerId);
  if (previous) {
    if (
      previous.votes.length === input.votes.length &&
      previous.votes.every((id, i) => id === input.votes[i])
    )
      return false;
    throw new AppError("CONFLICT", "이미 투표했어요.");
  }
  requireStage(state, "voting", now);
  const eligible = new Set(state.slots.filter((s) => s.submitted).map((s) => s.cueId));
  if (
    input.votes.length !== FOLEY_AWARDS.length ||
    !FOLEY_AWARDS.every((_, i) => eligible.has(input.votes[i]!))
  )
    throw new AppError("VALIDATION", "각 부문마다 제출된 효과음을 하나씩 골라주세요.");
  state.ballots.push({ playerId, votes: [...input.votes] });
  if (state.ballots.length === state.players.length) finish(state, now);
  return true;
}

export function finishFoleyVote(state: FoleyState, now: number) {
  requireStage(state, "voting", now);
  finish(state, now);
}

export function abortFoley(state: FoleyState, now: number) {
  tickFoley(state, now);
  if (state.stage !== "lobby" && state.stage !== "result") finish(state, now, true);
}

function awards(state: FoleyState): FoleyView["awards"] {
  if (state.stage !== "result" || state.interrupted || !state.ballots.length) return [];
  return FOLEY_AWARDS.map((name, index) => {
    const counts = new Map<number, number>();
    for (const ballot of state.ballots) {
      const cue = ballot.votes[index]!;
      counts.set(cue, (counts.get(cue) ?? 0) + 1);
    }
    const votes = Math.max(...counts.values());
    const cueIds = state.slots.filter((s) => counts.get(s.cueId) === votes).map((s) => s.cueId);
    return { name, cueIds, votes };
  });
}

export function foleyView(state: FoleyState, playerId: string | null, now: number): FoleyView {
  const mine = state.ballots.find((b) => b.playerId === playerId);
  return {
    runId: state.runId,
    filmId: state.filmId ?? DEFAULT_FOLEY_FILM,
    stage: state.stage,
    startsAt: state.startsAt,
    endsAt: state.endsAt,
    audioExpiresAt: state.audioExpiresAt,
    interrupted: state.interrupted,
    players: state.players.map(({ id, nickname }) => ({ id, nickname })),
    slots: state.slots.map(({ cueId, playerId, submitted }) => ({ cueId, playerId, submitted })),
    serverNow: now,
    myVotes: mine ? [...mine.votes] : null,
    voteCount: state.ballots.length,
    awards: awards(state),
  };
}
