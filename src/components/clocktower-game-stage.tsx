"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  FastForward,
  Flag,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_WIN_RULE_META,
  clocktowerOutcomeHeadline,
  type ClocktowerView,
} from "@/domain/clocktower-game";
import type { GameRoomView } from "@/domain/game-room";
import {
  createClocktowerWorld,
  runClocktowerToCompletion,
  type ClocktowerMarbleSim,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import {
  Clocktower3dScene,
  type ClocktowerCameraMode,
  type ClocktowerHudSnapshot,
} from "./clocktower-3d-scene";
import styles from "./clocktower-stage.module.css";

type Send = (action: Record<string, unknown>, host?: boolean) => Promise<boolean> | void;

export function ClocktowerGameStage({
  room,
  game,
  busy,
  onAction,
}: {
  room: GameRoomView;
  game: ClocktowerView;
  busy: boolean;
  onAction: Send;
}) {
  const [cameraMode, setCameraMode] = useState<ClocktowerCameraMode>("auto");
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<ClocktowerHudSnapshot | null>(null);
  const submittedPhaseRef = useRef<string | null>(null);

  const world = useMemo(() => {
    const w = createClocktowerWorld({
      seed: game.seed,
      entries: game.entries,
      courseStyle: game.settings.courseStyle,
      winRule: game.settings.winRule,
      pickCount: game.settings.pickCount,
    });
    if (game.stage === "result") {
      runClocktowerToCompletion(w);
    }
    return w;
  }, [
    game.seed,
    game.entries,
    game.settings.courseStyle,
    game.settings.winRule,
    game.settings.pickCount,
    game.stage,
  ]);

  const worldRef = useRef(world);
  worldRef.current = world;

  useEffect(() => {
    clocktowerSfx.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (game.stage === "running") {
      clocktowerSfx.playStartChime();
    }
  }, [game.phaseId, game.stage]);

  const submitFinalOrder = useCallback(
    (ordered: ClocktowerMarbleSim[]) => {
      if (!room.isHost || game.stage !== "running") return;
      if (submittedPhaseRef.current === game.phaseId) return;
      submittedPhaseRef.current = game.phaseId;
      void onAction(
        {
          action: "clocktower-complete",
          revision: room.revision,
          phaseId: game.phaseId,
          orderedIds: ordered.map((m) => m.id),
          finishTimesMs: ordered.map((m) => Math.max(0, Math.round(m.finishMs))),
        },
        true,
      );
    },
    [room.isHost, room.revision, game.stage, game.phaseId, onAction],
  );

  const handleSkipToResult = useCallback(() => {
    if (!room.isHost || game.stage !== "running" || busy) return;
    const ordered = runClocktowerToCompletion(worldRef.current);
    submitFinalOrder(ordered);
  }, [room.isHost, game.stage, busy, submitFinalOrder]);

  const ruleMeta = CLOCKTOWER_WIN_RULE_META[game.settings.winRule];
  const courseMeta = CLOCKTOWER_COURSE_META[game.settings.courseStyle];
  const outcome = useMemo(
    () => clocktowerOutcomeHeadline(game.rankings, game.settings.winRule),
    [game.rankings, game.settings.winRule],
  );

  return (
    <div className={styles.wrap}>
      {game.stage === "result" && (
        <section className={styles.resultSpotlight} aria-live="polite">
          <span className={styles.eyebrow}>
            <Trophy size={13} /> {courseMeta.label} · {ruleMeta.label} 결과 확정
          </span>
          <h3>{outcome.headline}</h3>
          <p>{outcome.subline}</p>
          {game.pickedEntries.length > 0 && game.settings.winRule !== "ranking" && (
            <div className={styles.pickedChips}>
              {game.pickedEntries.map((row) => (
                <span key={row.entryId} className={styles.pickedHeroChip}>
                  <span className={styles.dot} style={{ background: row.color }} />
                  {row.rank}위 · {row.label}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <div className={styles.mainGrid}>
        {/* 3D Clocktower Canvas */}
        <section className={styles.stageCard} aria-label="시계탑 드롭 3D 경기장">
          <div className={styles.canvasBox}>
            <div className={styles.hudTop}>
              <div className={styles.hudGroup}>
                <span className={`${styles.hudBadge} ${styles.hudBadgeGold}`}>
                  {ruleMeta.emoji} {ruleMeta.shortLabel}
                </span>
                <span className={styles.hudBadge}>
                  <Flag size={12} /> {hud?.finishedCount ?? game.rankings.length}/
                  {game.entries.length} 골인
                </span>
                {hud && (
                  <span className={styles.hudBadge}>
                    {(hud.elapsedMs / 1000).toFixed(1)}초
                  </span>
                )}
              </div>

              <div className={styles.hudGroup}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => setMuted((v) => !v)}
                  aria-label={muted ? "효과음 켜기" : "효과음 끄기"}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                {room.isHost && game.stage === "running" && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    disabled={busy}
                    onClick={handleSkipToResult}
                  >
                    <FastForward size={13} /> 결과 바로 보기
                  </button>
                )}
              </div>
            </div>

            {hud?.slowMoActive && game.stage === "running" && (
              <div className={styles.slowMoBanner}>🎬 SLOW MOTION · 막판 승부!</div>
            )}

            {hud?.latestEvent && game.stage === "running" && (
              <div className={styles.commentaryBar} aria-live="polite">
                <span className={styles.commentaryPill}>{hud.latestEvent.text}</span>
              </div>
            )}

            <div className={styles.cameraBar}>
              <div className={styles.cameraPills} role="group" aria-label="카메라 시점">
                {(
                  [
                    ["auto", "자동 연출"],
                    ["leader", "선두"],
                    ["laggard", "꼴등"],
                    ["wide", "전체 탑"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={styles.iconBtn}
                    aria-pressed={cameraMode === mode}
                    onClick={() => setCameraMode(mode)}
                  >
                    <Camera size={12} /> {label}
                  </button>
                ))}
              </div>
            </div>

            <Clocktower3dScene
              key={`${game.phaseId}:${game.seed}`}
              worldRef={worldRef}
              running={game.stage === "running"}
              cameraMode={cameraMode}
              highlightPlayerId={room.viewer.id}
              onHudUpdate={setHud}
              onComplete={submitFinalOrder}
            />
          </div>
        </section>

        {/* Live Standings / Official Rankings */}
        <aside className={styles.panelCard} aria-label="실시간 순위">
          <div className={styles.panelTitle}>
            <h2>{game.stage === "result" ? "최종 순위표" : "실시간 낙하 순위"}</h2>
            <small>{courseMeta.label}</small>
          </div>

          {game.stage === "result" ? (
            <div className={styles.standingsList}>
              {game.rankings.map((row) => {
                const isMe = room.viewer.id !== null && row.playerId === room.viewer.id;
                return (
                  <div
                    key={row.entryId}
                    className={`${styles.standingRow} ${
                      row.picked && game.settings.winRule !== "ranking"
                        ? styles.standingRowPicked
                        : ""
                    } ${isMe ? styles.standingRowMe : ""}`}
                  >
                    <div className={styles.standingLeft}>
                      <span
                        className={`${styles.rankBadge} ${row.rank <= 3 ? styles.rankBadgeTop : ""}`}
                      >
                        {row.rank}
                      </span>
                      <span className={styles.dot} style={{ background: row.color }} />
                      <span className={styles.standingLabel}>
                        {row.label}
                        {isMe ? " (나)" : ""}
                      </span>
                      {row.picked && game.settings.winRule !== "ranking" && (
                        <span className={styles.pickedTag}>당첨</span>
                      )}
                    </div>
                    <span className={styles.standingMetric}>
                      {(row.finishMs / 1000).toFixed(2)}초
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={styles.standingsList}>
              {(hud?.liveStandings ?? []).map((row, idx) => {
                const isMe = room.viewer.id !== null && row.playerId === room.viewer.id;
                return (
                  <div
                    key={row.id}
                    className={`${styles.standingRow} ${isMe ? styles.standingRowMe : ""}`}
                  >
                    <div className={styles.standingLeft}>
                      <span
                        className={`${styles.rankBadge} ${idx < 3 ? styles.rankBadgeTop : ""}`}
                      >
                        {idx + 1}
                      </span>
                      <span className={styles.dot} style={{ background: row.color }} />
                      <span className={styles.standingLabel}>
                        {row.label}
                        {isMe ? " (나)" : ""}
                      </span>
                    </div>
                    <span className={styles.standingMetric}>
                      {row.finished ? `${(row.finishMs / 1000).toFixed(2)}초` : "낙하 중"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <p className={styles.statusNote}>
            <Sparkles size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> 같은 시드(
            <code>#{game.seed % 10000}</code>)로 방에 있는 모든 휴대폰이 똑같은 물리 역전 장면을
            동시에 봐요.
          </p>
        </aside>
      </div>
    </div>
  );
}
