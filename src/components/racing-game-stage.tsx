"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { RACING_TITLE } from "@/domain/game-catalog";
import type { GameRoomView } from "@/domain/game-room";
import type { RacingStanding, RacingView } from "@/domain/racing-game";
import type { RacingFullscreen } from "@/lib/use-racing-fullscreen";
import { RacingDrive, useRaceCamera } from "./racing-drive";
import styles from "./racing.module.css";

const seconds = (ms: number) => (ms / 1000).toFixed(3) + "초";

function Standings({
  rows,
  me,
  final,
}: {
  rows: RacingStanding[];
  me: string | null;
  final: boolean;
}) {
  return (
    <section className={styles.board} aria-label="레이스 순위표">
      <header>
        <h2>
          <Trophy size={22} aria-hidden="true" />
          {final ? "최종 순위" : "현재 순위"}
        </h2>
        <span>
          {rows.filter((row) => row.rank !== null).length} / {rows.length}명 완주
        </span>
      </header>
      <ol>
        {rows.map((row) => (
          <li key={row.id} data-self={row.id === me}>
            <b>{row.rank === null ? "–" : row.rank + "위"}</b>
            <strong>
              {row.nickname}
              {row.id === me && <em>나</em>}
            </strong>
            {row.timeMs !== null && (
              <small>
                가속 {row.boosts} · 충돌 {row.hits}
              </small>
            )}
            <span>{row.timeMs !== null ? seconds(row.timeMs) : final ? "미완주" : "대기 중"}</span>
          </li>
        ))}
      </ol>
      {final && <p>완주 기록이 같으면 공동 순위예요.</p>}
    </section>
  );
}

export function RacingGameStage({
  game,
  room,
  raceStart,
  fullscreen,
  busy,
  onAction,
  onRefresh,
}: {
  game: RacingView;
  room: GameRoomView;
  raceStart: number;
  fullscreen: RacingFullscreen;
  busy: boolean;
  onAction: (action: Record<string, unknown>) => Promise<boolean>;
  onRefresh: () => void;
}) {
  const camera = useRaceCamera();
  const [pending, setPending] = useState("");
  const [minimized, setMinimized] = useState(false);
  const [missed, setMissed] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const me = game.standings.find((row) => row.id === room.viewer.id);
  const final = game.stage === "result";
  const refresh = useEffectEvent(onRefresh);
  const panel = useRef<HTMLElement>(null);
  const driving = !final && !missed && me?.timeMs === null && !pending;
  const submit = (inputs: string) =>
    onAction({ action: "racing-finish", runId: game.runId, inputs });
  useEffect(() => {
    if (final || me?.timeMs != null) {
      try {
        sessionStorage.removeItem("sliper:racing:" + game.runId);
      } catch {
        /* No saved replay. */
      }
    }
    if (final) return;
    const deadline = performance.now() + game.endsAt - game.serverNow;
    function tick() {
      const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setRemaining(left);
      if (!left) refresh();
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [game.endsAt, game.serverNow, game.runId, final, me?.timeMs]);

  useEffect(() => {
    if (!driving || minimized) {
      fullscreen.exit();
      panel.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [driving, minimized, final, fullscreen]);

  return (
    <section ref={panel} className={styles.results}>
      {driving && me && (
        <RacingDrive
          {...camera}
          fullscreen={fullscreen}
          runId={game.runId}
          roomId={room.id}
          self={me.id}
          host={room.isHost}
          standings={game.standings}
          raceStart={raceStart}
          onMissed={() => setMissed(true)}
          seed={game.seed}
          minimized={minimized}
          onMinimize={() => setMinimized(true)}
          onFinish={(inputs) => {
            setPending(inputs);
            void submit(inputs);
          }}
        />
      )}
      <div className={styles.banner}>
        <span>COAST RUSH &nbsp; / &nbsp; 1.5 KM</span>
        <h2>
          {me?.timeMs != null
            ? (final ? me.rank + "위 · " : "완주 · ") + seconds(me.timeMs)
            : final || missed
              ? me
                ? "미완주"
                : "레이스 종료"
              : pending
                ? "완주 기록 제출"
                : RACING_TITLE}
        </h2>
        {!final && (
          <p role="status">
            {missed
              ? "가로 화면에서 주행하지 않아 기록이 없어요. "
              : driving
                ? "순위를 보는 동안에도 차는 계속 달려요. "
                : me?.timeMs != null
                  ? "다른 참가자를 기다리고 있어요. "
                  : ""}
            기록 마감까지 {remaining}초
          </p>
        )}
        {driving && minimized && (
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              void fullscreen.enter();
              setMinimized(false);
            }}
          >
            주행 화면으로 <ArrowRight aria-hidden="true" size={18} />
          </button>
        )}
        {pending && me?.timeMs === null && !final && (
          <button
            type="button"
            className={styles.primary}
            disabled={busy}
            onClick={() => void submit(pending)}
          >
            {busy ? "기록 확인 중…" : "기록 다시 제출"}
          </button>
        )}
      </div>
      <Standings rows={game.standings} me={room.viewer.id} final={final} />
    </section>
  );
}
