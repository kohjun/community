import { FOLEY_CUES, FOLEY_RATE, type FoleyView } from "../domain/foley";
import { AppError } from "./errors";

// The private, expiring audio never enters the room JSON, event stream, or result cards.
export type FoleyAudioStore = {
  put(runId: string, cueId: number, bytes: Uint8Array, ttlMs: number): Promise<void>;
  get(runId: string, cueIds: number[]): Promise<(string | null)[]>;
  clear(runId: string): Promise<void>;
};

export function validateRecording(cueId: number, bytes: Uint8Array) {
  const cue = FOLEY_CUES.find((c) => c.id === cueId);
  // 16 kHz mono, one µ-law byte per sample. Never parse arbitrary media containers.
  if (!cue || bytes.length !== (cue.duration * FOLEY_RATE) / 1000)
    throw new AppError("VALIDATION", "배정된 장면의 길이에 맞춰 다시 녹음해주세요.");
}

export async function readFoleyAudio(
  game: FoleyView | null | undefined,
  runId: string,
  store: () => Promise<FoleyAudioStore>,
) {
  if (
    !game ||
    game.runId !== runId ||
    game.interrupted ||
    !["screening", "voting", "result"].includes(game.stage) ||
    game.serverNow >= game.audioExpiresAt
  )
    throw new AppError("NOT_FOUND", "지금은 이 상영본의 소리를 들을 수 없어요.");
  const ids = game.slots.filter((s) => s.submitted).map((s) => s.cueId);
  const tracks = await (await store()).get(runId, ids);
  return ids.map((cueId, i) => ({ cueId, audio: tracks[i] ?? null }));
}
