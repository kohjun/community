import { randomInt, randomUUID } from "node:crypto";
import {
  CLOCKTOWER_MAX_ENTRIES,
  CLOCKTOWER_MAX_PLAYERS,
  CLOCKTOWER_MIN_ENTRIES,
  CLOCKTOWER_PRESETS,
  clocktowerColorForIndex,
  resolveClocktowerOutcome,
  type ClocktowerEntry,
  type ClocktowerSettings,
  type ClocktowerState,
  type ClocktowerView,
} from "../domain/clocktower-game";
import { AppError } from "./errors";
import {
  clocktowerResultTimeoutMs,
  createClocktowerWorld,
  runClocktowerToCompletion,
} from "../lib/clocktower-physics";

export function newClocktower(settings: ClocktowerSettings): ClocktowerState {
  return {
    settings: {
      ...settings,
      customEntries: [...settings.customEntries],
    },
    stage: "lobby",
    runId: null,
    phaseId: randomUUID(),
    seed: 1,
    entries: [],
    startedAt: null,
    rankings: [],
    finishedAt: null,
  };
}

export function startClocktower(
  state: ClocktowerState,
  roster: { id: string; nickname: string }[],
  nowMs: number,
  seedOverride?: number,
): void {
  let entries: ClocktowerEntry[] = [];

  if (
    state.settings.inputMode === "custom" &&
    state.settings.customEntries.length >= CLOCKTOWER_MIN_ENTRIES
  ) {
    entries = state.settings.customEntries.slice(0, CLOCKTOWER_MAX_ENTRIES).map((label, idx) => ({
      id: `item-${idx}`,
      label,
      color: clocktowerColorForIndex(idx),
      playerId: null,
    }));
  } else if (roster.length >= CLOCKTOWER_MIN_ENTRIES) {
    entries = roster.slice(0, CLOCKTOWER_MAX_PLAYERS).map((player, idx) => ({
      id: player.id,
      label: player.nickname,
      color: clocktowerColorForIndex(idx),
      playerId: player.id,
    }));
  } else {
    entries = CLOCKTOWER_PRESETS[0]!.entries.map((label, idx) => ({
      id: `item-${idx}`,
      label,
      color: clocktowerColorForIndex(idx),
      playerId: null,
    }));
  }

  state.stage = "running";
  state.runId = randomUUID();
  state.phaseId = randomUUID();
  state.seed = seedOverride !== undefined ? seedOverride >>> 0 : randomInt(1, 0x7fffffff);
  state.entries = entries;
  state.startedAt = nowMs;
  state.rankings = [];
  state.finishedAt = null;
}

export function completeClocktower(
  state: ClocktowerState,
  orderedIds: readonly string[],
  finishTimesMs: readonly number[],
  nowMs: number,
): void {
  if (state.stage !== "running") {
    throw new AppError("CONFLICT", "진행 중인 시계탑 드롭이 아니에요.");
  }
  if (orderedIds.length !== state.entries.length || finishTimesMs.length !== state.entries.length) {
    throw new AppError("VALIDATION", "모든 구슬의 도착 순서가 일치하지 않아요.");
  }
  const entryMap = new Map(state.entries.map((entry) => [entry.id, entry]));
  const seen = new Set<string>();
  const ordered: { entry: ClocktowerEntry; finishMs: number }[] = [];

  for (let i = 0; i < orderedIds.length; i++) {
    const id = orderedIds[i]!;
    const entry = entryMap.get(id);
    if (!entry || seen.has(id)) {
      throw new AppError("VALIDATION", "유효하지 않은 구슬 순위 데이터예요.");
    }
    seen.add(id);
    ordered.push({ entry, finishMs: finishTimesMs[i] ?? 0 });
  }

  state.rankings = resolveClocktowerOutcome(
    ordered,
    state.settings.winRule,
    state.settings.pickCount,
  );
  state.stage = "result";
  state.finishedAt = nowMs;
}

export function abortClocktower(state: ClocktowerState, nowMs: number): void {
  state.stage = "aborted";
  state.finishedAt = nowMs;
}

export function settleClocktower(state: ClocktowerState, nowMs: number): void {
  const world = createClocktowerWorld({
    seed: state.seed,
    entries: state.entries,
    ...state.settings,
  });
  const finished = runClocktowerToCompletion(world);
  completeClocktower(
    state,
    finished.map((marble) => marble.id),
    finished.map((marble) => marble.finishMs),
    nowMs,
  );
}

export function tickClocktower(state: ClocktowerState, nowMs: number): boolean {
  if (
    state.stage !== "running" ||
    state.startedAt === null ||
    nowMs - state.startedAt < clocktowerResultTimeoutMs(state.entries.length)
  )
    return false;
  settleClocktower(state, nowMs);
  return true;
}

export function clocktowerView(state: ClocktowerState, nowMs: number): ClocktowerView {
  // Older rooms stored the display palette alongside each entry and result.
  let { entries, rankings } = state;
  if (entries.some((entry, i) => entry.color !== clocktowerColorForIndex(i))) {
    entries = entries.map((entry, i) => ({ ...entry, color: clocktowerColorForIndex(i) }));
    const colors = new Map(entries.map((entry) => [entry.id, entry.color]));
    rankings = rankings.map((row) => ({ ...row, color: colors.get(row.entryId) ?? row.color }));
  }
  return {
    settings: {
      ...state.settings,
      customEntries: [...state.settings.customEntries],
    },
    stage: state.stage,
    runId: state.runId,
    phaseId: state.phaseId,
    seed: state.seed,
    entries,
    startedAt: state.startedAt,
    serverNow: nowMs,
    rankings,
    pickedEntries: rankings.filter((r) => r.picked),
  };
}
