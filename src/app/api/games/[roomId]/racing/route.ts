import { apiResponse, assertSameOrigin } from "@/server/http";
import { gameContext, gameService } from "@/server/game-http";
import { issueRaceTicket } from "@/server/racing-live";
import { AppError } from "@/server/errors";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ roomId: string }> }) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const { roomId } = await params;
    const who = await gameContext(
      request,
      roomId,
      new URL(request.url).searchParams.get("host") === "1",
    );
    const view = await gameService().read(roomId, who);
    const { racing, viewer } = view;
    const member = viewer.id;
    if (
      view.phase !== "playing" ||
      view.gameType !== "racing" ||
      racing?.stage !== "racing" ||
      viewer.status !== "admitted" ||
      !member ||
      racing.standings.find((row) => row.id === member)?.timeMs !== null
    )
      throw new AppError("FORBIDDEN", "주행 중인 참가자만 연결할 수 있어요.");

    const { runId, seed, startsAt, endsAt } = racing;
    const expiresAt = Math.min(endsAt, Date.parse(view.expiresAt));
    const ticket = issueRaceTicket(
      { roomId: view.id, member, runId, seed, startsAt, expiresAt },
      process.env.VISITOR_HASH_SECRET ?? "",
    );
    return {
      ticket,
      runId,
      url:
        process.env.GAME_INK_PUBLIC_URL ??
        new URL("/ws/games", process.env.APP_ORIGIN ?? request.url).href.replace(/^http/, "ws"),
    };
  });
}
