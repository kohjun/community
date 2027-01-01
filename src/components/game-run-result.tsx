"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { GameRoomView } from "@/domain/game-room";
import { appRequest } from "@/lib/api-client";
import { DrawingGameStage } from "./drawing-game-stage";
import { ClueGameStage } from "./clue-game-stage";
import { SnapPangStage } from "./snap-pang-stage";
import { GamePostPlayHub } from "./game-post-play-hub";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import styles from "./game-room.module.css";
export function GameRunResult({ roomId, runId }: { roomId: string; runId: string }) {
  const [room, setRoom] = useState<GameRoomView | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const host = new URLSearchParams(location.search).get("host") === "1";
    void appRequest<GameRoomView>(
      `/api/games/${roomId}/results/${runId}${host ? "?host=1" : ""}`,
      "GET",
      undefined,
      controller.signal,
    )
      .then(setRoom)
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "게임 결과를 불러오지 못했어요.");
      });
    return () => controller.abort();
  }, [roomId, runId]);
  return (
    <div className={styles.screen}>
      <header className={[styles.roomHeader, styles.resultHeader].join(" ")}>
        <div>
          <h1>{room?.title ?? "게임 결과"}</h1>
          <p className={styles.muted}>
            참가한 브라우저에서 게임 종료 후 24시간 동안 확인할 수 있어요.
          </p>
        </div>
        <Link href="/games" className={styles.catalogLink}>
          웹게임 목록
        </Link>
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {room?.snapPang && (
        <SnapPangStage
          room={room}
          game={room.snapPang}
          busy={false}
          onAction={async () => false}
          onRefresh={() => {}}
        />
      )}
      {room?.drawing && (
        <DrawingGameStage
          room={room}
          busy={false}
          onAction={async () => false}
          onRefresh={() => {}}
        />
      )}
      {room?.clue && (
        <ClueGameStage room={room} busy={false} onAction={async () => false} onRefresh={() => {}} />
      )}
      {room && <GamePostPlayHub room={room} />}
      {!room && !error && <LoadingSkeleton label="게임 결과를 불러오는 중" />}
    </div>
  );
}
