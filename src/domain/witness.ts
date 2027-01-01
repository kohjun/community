export const WITNESS_ROUNDS = 3;
export const WITNESS_PER_ROUND = 3;
export const WITNESS_OBSERVE_SECONDS = 10;
export const WITNESS_ANSWER_SECONDS = 8;
export const WITNESS_TOTAL = WITNESS_ROUNDS * WITNESS_PER_ROUND;
export const WITNESS_READY_SECONDS = 3;
export const WITNESS_REVEAL_SECONDS = 3;

type ClothingColor = "red" | "blue" | "yellow" | "green";
export type WitnessSceneData = {
  theme: "store" | "beach" | "park" | "station";
  hat: ClothingColor;
  shirt: ClothingColor;
  held: "phone" | "drink" | "book" | "umbrella";
  animal: "dog" | "cat" | "rabbit" | "chick";
  side: "left" | "right";
  number: number;
  count: number;
  weather: "sun" | "cloud" | "moon" | "rain";
};

type Stage = "lobby" | "ready" | "observe" | "question" | "reveal" | "result";
type WitnessScore = { id: string; nickname: string; correct: number; timeMs: number };
export type WitnessStanding = WitnessScore & { rank: number };
export type WitnessQuestion = { prompt: string; options: string[] };
export type WitnessCase = {
  scene: WitnessSceneData;
  questions: (WitnessQuestion & { answer: number })[];
};
type Evidence = { prompt: string; answer: string; correct: number; round: number };
type Timing = {
  runId: string;
  stage: Stage;
  round: number;
  turn: number;
  startsAt: number;
  endsAt: number | null;
  interrupted?: boolean;
};
export type WitnessState = Timing & {
  roster: WitnessScore[];
  cases: WitnessCase[];
  submissions: Record<string, { choice: number; timeMs: number }>;
  review: Evidence[];
};
export type WitnessView = Timing & {
  serverNow: number;
  title: string;
  scene: WitnessSceneData | null;
  description: string | null;
  question: WitnessQuestion | null;
  answer: number | null;
  counts: number[] | null;
  myChoice: number | null;
  submitted: number;
  standings: WitnessStanding[];
  review: Evidence[];
};

export function rankWitness(players: readonly WitnessScore[]): WitnessStanding[] {
  const rows = [...players].sort((a, b) => b.correct - a.correct || a.timeMs - b.timeMs);
  let rank = 0;
  return rows.map((player, i) => {
    const prev = rows[i - 1];
    if (!prev || player.correct !== prev.correct || player.timeMs !== prev.timeMs) rank = i + 1;
    return { ...player, rank };
  });
}
