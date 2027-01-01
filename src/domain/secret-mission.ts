export const SECRET_MIN = 4;
export const SECRET_MAX = 20;
export const SECRET_DURATION_SECONDS = 900;
export const SECRET_CONFIRM_SECONDS = 120;
export const SECRET_PER_PLAYER = 3;

type Player = { id: string; nickname: string };
type Shared = {
  runId: string;
  stage: "lobby" | "playing" | "confirm" | "result";
  startsAt: number;
  endsAt: number | null;
  interrupted: boolean;
  players: Player[];
};

type Claim = { targetId: string; at: number; decision: boolean | null };
export type SecretMissionState = Shared & {
  missions: { playerId: string; index: number; text: string; claim: Claim | null }[];
};

export type SecretMissionView = Shared & {
  serverNow: number;
  mine: { index: number; text: string; targetId: string | null; decision: boolean | null }[];
  incoming: {
    playerId: string;
    nickname: string;
    index: number;
    text: string;
    at: number;
    decision: boolean | null;
  }[];
  pending: number;
  standings: (Player & { score: number; rank: number })[];
  timeline: { at: number; nickname: string; target: string; text: string }[];
};

export type SecretMissionAction =
  | { action: "mission-claim"; runId: string; index: number; targetId: string | null }
  | { action: "mission-confirm"; runId: string; playerId: string; index: number; accept: boolean };
