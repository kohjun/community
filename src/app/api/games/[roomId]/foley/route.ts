import { z } from "zod";
import { FOLEY_CUES, FOLEY_RATE } from "@/domain/foley";
import { gameRoomId } from "@/domain/game-room";
import { AppError } from "@/server/errors";
import { gameContext, gameService } from "@/server/game-http";
import { apiResponse, assertSameOrigin, readBody } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ roomId: string }> };

async function context(request: Request, { params }: Context) {
  const { roomId } = await params;
  const q = new URL(request.url).searchParams;
  const runId = gameRoomId.parse(q.get("run"));
  const who = await gameContext(request, roomId, q.get("host") === "1");
  return { roomId, who, runId, q };
}

export function POST(request: Request, ctx: Context) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const { roomId, who, runId, q } = await context(request, ctx);
    if (request.headers.get("content-type") !== "application/octet-stream")
      throw new AppError("VALIDATION", "녹음 형식을 확인해주세요.");
    const cueId = Number(
      z
        .string()
        .regex(/^\d{1,2}$/)
        .parse(q.get("cue")),
    );
    const cue = FOLEY_CUES.find((c) => c.id === cueId);
    if (!cue) throw new AppError("VALIDATION", "녹음할 장면을 확인해주세요.");
    const audio = await readBody(request, (FOLEY_RATE * cue.duration) / 1000);
    return gameService().recordFoley(roomId, who, runId, cueId, audio);
  });
}

export function GET(request: Request, ctx: Context) {
  return apiResponse(async () => {
    const { roomId, who, runId } = await context(request, ctx);
    return gameService().foleyTracks(roomId, who, runId);
  });
}
