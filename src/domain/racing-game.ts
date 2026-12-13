export type Racer = {
  id: string;
  nickname: string;
  timeMs: number | null;
  boosts: number;
  hits: number;
};

export type RacingStanding = Racer & { rank: number | null };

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
