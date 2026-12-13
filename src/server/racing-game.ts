import { randomInt, randomUUID } from "node:crypto";
import { replayRace } from "../domain/racing-engine";
import {
  RACE_COUNTDOWN_SECONDS,
  rankRacers,
  type RacingState,
  type RacingView,
} from "../domain/racing-game";
import { AppError } from "./errors";

export function newRacing(): RacingState {
  return { stage: "lobby", runId: randomUUID(), seed: 0, startsAt: 0, endsAt: 0, roster: [] };
}

export function startRacing(
  state: RacingState,
  roster: { id: string; nickname: string }[],
  now: number,
): void {
  state.stage = "racing";
  state.seed = randomInt(1, 0x7fffffff);
  state.startsAt = now + RACE_COUNTDOWN_SECONDS * 1000;
  // Allow time for a final submission after the 60-second simulation.
  state.endsAt = state.startsAt + 75_000;
  state.roster = roster.map((player) => ({ ...player, timeMs: null, boosts: 0, hits: 0 }));
}

export function submitRace(
  state: RacingState,
  playerId: string,
  { runId, inputs }: { runId: string; inputs: string },
  now: number,
): boolean {
  if (state.runId !== runId || state.stage === "lobby")
    throw new AppError("CONFLICT", "현재 진행 중인 레이스가 아니에요.");
  const racer = state.roster.find((entry) => entry.id === playerId);
  if (!racer) throw new AppError("FORBIDDEN", "이번 레이스 참가자만 기록을 제출할 수 있어요.");
  // The first verified replay is final, including when a successful response was lost.
  if (racer.timeMs !== null) return false;
  if (state.stage === "result" || now >= state.endsAt)
    throw new AppError("CONFLICT", "레이스 기록 제출 시간이 끝났어요.");
  const result = replayRace(state.seed, inputs);
  if (result.timeMs === null)
    throw new AppError("VALIDATION", "결승선까지 완주한 기록이 필요해요.");
  if (now < state.startsAt + result.timeMs)
    throw new AppError("CONFLICT", "아직 완주할 수 없는 시각이에요. 잠시 후 다시 제출해주세요.");
  racer.timeMs = result.timeMs;
  racer.boosts = result.boosts;
  racer.hits = result.hits;
  return true;
}

export function tickRacing(state: RacingState, now: number): boolean {
  if (
    state.stage !== "racing" ||
    (now < state.endsAt && state.roster.some((r) => r.timeMs === null))
  )
    return false;
  state.stage = "result";
  return true;
}

export function racingView({ roster, ...state }: RacingState, serverNow: number): RacingView {
  return { ...state, serverNow, standings: rankRacers(roster) };
}
