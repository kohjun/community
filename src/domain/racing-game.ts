export const RACE_COUNTDOWN_SECONDS = 10;

export type Racer = {
  id: string;
  nickname: string;
  timeMs: number | null;
  boosts: number;
  hits: number;
};

export type RacingStanding = Racer & { rank: number | null };

export function raceCountdown(elapsedMs: number) {
  return Math.min(RACE_COUNTDOWN_SECONDS, Math.max(0, Math.ceil(-elapsedMs / 1000)));
}

// The road has three lanes. Every device uses the same driver order and
// colours. Grid depth is visual only, so the back row also races exactly 1.5 km.
export function makeStartingGrid(roster: readonly Racer[], self: string) {
  const ids = roster.map((r) => r.id).sort();
  return roster.map(({ id, nickname }, i) => {
    const row = Math.floor(i / 3);
    const columns = Math.min(3, roster.length - row * 3);
    return {
      id,
      nickname,
      row,
      index: ids.indexOf(id),
      self: id === self,
      lane: ((i % 3) - (columns - 1) / 2) * (3 / columns),
    };
  });
}

export type StartingGrid = ReturnType<typeof makeStartingGrid>;

export type RacingState = {
  stage: "lobby" | "racing" | "result";
  runId: string;
  seed: number;
  startsAt: number;
  endsAt: number;
  roster: Racer[];
};

export type RacingView = Omit<RacingState, "roster"> & {
  serverNow: number;
  standings: RacingStanding[];
};

// Equal times share a place. Pending racers stay in grid order and never get a rank.
export function rankRacers(roster: readonly Racer[]): RacingStanding[] {
  const sorted = [...roster].sort(
    (a, b) => (a.timeMs ?? Number.MAX_SAFE_INTEGER) - (b.timeMs ?? Number.MAX_SAFE_INTEGER),
  );
  let rank = 0;
  return sorted.map((racer, i) => {
    if (racer.timeMs !== sorted[i - 1]?.timeMs) rank = i + 1;
    return { ...racer, rank: racer.timeMs === null ? null : rank };
  });
}
