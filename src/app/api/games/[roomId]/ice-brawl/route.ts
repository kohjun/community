import { apiResponse, assertSameOrigin } from "@/server/http";
import { gameContext, gameService } from "@/server/game-http";
import { issueIceTicket } from "@/server/ice-live";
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
    const { iceBrawl, viewer } = view;
    const member = viewer.id;
    if (
      view.phase !== "playing" ||
      view.gameType !== "ice-brawl" ||
      iceBrawl?.stage !== "playing" ||
      viewer.status !== "admitted" ||
      !member ||
      !iceBrawl.standings.some((p) => p.id === member) ||
      iceBrawl.endsAt <= iceBrawl.serverNow
    )
      throw new AppError("FORBIDDEN", "경기 중인 참가자만 빙판에 입장할 수 있어요.");
    const { runId, startsAt, seed, endsAt } = iceBrawl;
    const ticket = issueIceTicket(
      {
        roomId: view.id,
        runId,
        startsAt,
        seed,
        member,
        ids: iceBrawl.standings.map((p) => p.id),
        expiresAt: Math.min(endsAt, Date.parse(view.expiresAt)),
      },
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
