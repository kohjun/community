export const ICE_RADIUS = 10;
export const ICE_BODY_RADIUS = 0.63;
export const ICE_HZ = 30;
export const ICE_DURATION_MS = 120_000;
export const ICE_COUNTDOWN_SECONDS = 5;
export const ICE_DASH_MS = 1800;
export const ICE_TICKS = (ICE_DURATION_MS * ICE_HZ) / 1000;

export type IceInput = { x: number; y: number; dash: boolean };
export type IceScore = { id: string; score: number; falls: number };
export type IceBody = IceScore & {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dx: number;
  dy: number;
  // Remaining milliseconds. A player in the water cannot collide or dash.
  dash: number;
  cooldown: number;
  out: number;
  shield: number;
  slip: number;
  magnet: number;
};
export type IceItem = {
  id: number;
  kind: "banana" | "snowball" | "magnet";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
};
export type IceFrame = { tick: number; radius: number; players: IceBody[]; items: IceItem[] };
export type IcePlayer = IceScore & { nickname: string };
export type IceStanding = IcePlayer & { rank: number };
export type IceBrawlState = {
  stage: "lobby" | "playing" | "result";
  runId: string;
  seed: number;
  startsAt: number;
  endsAt: number;
  roster: IcePlayer[];
  interrupted?: boolean;
};
export type IceBrawlView = Omit<IceBrawlState, "roster"> & {
  serverNow: number;
  standings: IceStanding[];
};

export function iceStandings(roster: readonly IcePlayer[]): IceStanding[] {
  const sorted = [...roster].sort((a, b) => b.score - a.score || a.falls - b.falls);
  let rank = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.score !== p.score || prev.falls !== p.falls) rank = i + 1;
    return { ...p, rank };
  });
}
