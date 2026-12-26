import { randomInt, randomUUID } from "node:crypto";
import {
  ICE_COUNTDOWN_SECONDS,
  ICE_DURATION_MS,
  ICE_TICKS,
  iceStandings,
  type IceBrawlState,
  type IceBrawlView,
  type IceScore,
} from "../domain/ice-brawl";

export type IceRecord = { tick: number; scores: IceScore[]; participants: number };
export type ReadIceRecord = (runId: string) => Promise<IceRecord | null>;

export function newIceBrawl(): IceBrawlState {
  return { stage: "lobby", runId: randomUUID(), seed: 0, startsAt: 0, endsAt: 0, roster: [] };
}

export function startIceBrawl(
  state: IceBrawlState,
  roster: { id: string; nickname: string }[],
  now: number,
) {
  state.stage = "playing";
  state.seed = randomInt(1, 0x7fffffff);
  state.startsAt = now + ICE_COUNTDOWN_SECONDS * 1000;
  state.endsAt = state.startsAt + ICE_DURATION_MS;
  state.roster = roster.map((p) => ({ ...p, score: 0, falls: 0 }));
}

// Only the gateway writes this run's scores. Never accept a result from a player.
// Leave time for the last simulation tick to reach Redis before settling the room.
export async function finishIceBrawl(
  state: IceBrawlState,
  now: number,
  read?: ReadIceRecord,
  early = false,
) {
  if (state.stage !== "playing" || (!early && now < state.endsAt)) return false;
  const record = await read?.(state.runId).catch(() => null);
  if (!early && record?.tick !== ICE_TICKS && now < state.endsAt + 6000) return false;
  const scores = new Map(record?.scores.map((p) => [p.id, p]));
  if (
    !record ||
    record.participants < 2 ||
    (!early && record.tick !== ICE_TICKS) ||
    !state.roster.every((p) => scores.has(p.id))
  ) {
    state.interrupted = true;
  } else {
    for (const p of state.roster) {
      const score = scores.get(p.id)!;
      p.score = score.score;
      p.falls = score.falls;
    }
  }
  state.stage = "result";
  return true;
}

export function iceBrawlView({ roster, ...state }: IceBrawlState, serverNow: number): IceBrawlView {
  return { ...state, serverNow, standings: iceStandings(roster) };
}
