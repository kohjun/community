"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FastForward, Flag, Sparkles, Tag, Trophy, Volume2, VolumeX } from "lucide-react";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_WIN_RULE_META,
  clocktowerOutcomeHeadline,
  type ClocktowerView,
} from "@/domain/clocktower-game";
import type { GameRoomView } from "@/domain/game-room";
import {
  clocktowerResultTimeoutMs,
  createClocktowerWorld,
  fastForwardClocktower,
  type ClocktowerMarbleSim,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import { juice } from "@/lib/juiceHelper";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import { useEdge, useGameAudio } from "@/lib/useGameAudio";
import { Clocktower2dBoard, type ClocktowerHudSnapshot } from "./clocktower-2d-board";
import styles from "./clocktower-stage.module.css";

type Send = (action: Record<string, unknown>, host?: boolean) => Promise<boolean> | void;

export function ClocktowerGameStage({
  room,
  game,
  busy,
  onAction,
  onRefresh,
}: {
  room: GameRoomView;
  game: ClocktowerView;
  busy: boolean;
  onAction: Send;
  onRefresh: () => void;
}) {
  const [showLabels, setShowLabels] = useState(false);
  const audioSettings = useSoundSettings();
  const muted = audioSettings.muted || !audioSettings.sfxEnabled;
  const [hud, setHud] = useState<ClocktowerHudSnapshot | null>(null);
  const submittedPhaseRef = useRef<string | null>(null);
  const skipRef = useRef<AbortController | null>(null);
  useEffect(() => () => skipRef.current?.abort(), [game.phaseId, game.stage]);
  const stageRef = useRef<HTMLDivElement>(null);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  // A room update serializes a fresh entries array even when the race has not changed, so key the
  // world on its content — otherwise every update would restart the running race.
  const entrySnapshot = JSON.stringify(game.entries);
  const rankingSnapshot = game.stage === "result" ? JSON.stringify(game.rankings) : null;
  const world = useMemo(() => {
    const w = createClocktowerWorld({
      seed: game.seed,
      entries: JSON.parse(entrySnapshot) as ClocktowerView["entries"],
      courseStyle: game.settings.courseStyle,
      winRule: game.settings.winRule,
      pickCount: game.settings.pickCount,
    });
    if (rankingSnapshot) {
      // Completed rooms can contain results recorded by a previous physics engine.
      const rankings = JSON.parse(rankingSnapshot) as ClocktowerView["rankings"];
      const marblesById = new Map(w.marbles.map((marble) => [marble.id, marble]));
      for (const row of rankings) {
        const marble = marblesById.get(row.entryId);
        if (!marble) continue;
        marble.finished = true;
        marble.finishMs = row.finishMs;
        w.finishOrder.push(marble);
        w.elapsedMs = Math.max(w.elapsedMs, row.finishMs);
      }
      w.completed = true;
    }
    return w;
  }, [
    game.seed,
    entrySnapshot,
    game.settings.courseStyle,
    game.settings.winRule,
    game.settings.pickCount,
    game.stage,
    rankingSnapshot,
  ]);

  const worldRef = useRef(world);
  worldRef.current = world;

  // BGM follows the running stage; cues fire on real stage edges only, so re-entering a room that
  // already shows the result never replays the fanfare.
  useGameAudio("clocktower", { active: game.stage === "running" });
  useEdge(
    `${game.phaseId}:${game.stage}`,
    () => {
      if (game.stage === "running") {
        clocktowerSfx.playStartChime();
      } else if (game.stage === "result") {
        if (game.settings.winRule === "last" || game.settings.winRule === "bottom-n") {
          juice.penalty();
        } else {
          juice.win();
        }
      }
    },
    () => {
      if (game.stage === "running") clocktowerSfx.playStartChime();
    },
  );

  useEffect(() => {
    if (game.stage === "running" || window.matchMedia("(max-width: 900px)").matches)
      stageRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [game.stage]);

  // Refresh after the server's settlement deadline so every phone gets the result if the host left.
  useEffect(() => {
    if (game.stage !== "running" || game.startedAt === null) return;
    const delay = Math.max(
      0,
      game.startedAt + clocktowerResultTimeoutMs(game.entries.length) - game.serverNow,
    );
    const timer = window.setTimeout(() => refresh.current(), delay + 250);
    return () => window.clearTimeout(timer);
  }, [game.serverNow, game.startedAt, game.stage, game.entries.length]);

  const submitFinalOrder = useCallback(
    (ordered: ClocktowerMarbleSim[]) => {
      if (!room.isHost || game.stage !== "running") return;
      if (submittedPhaseRef.current === game.phaseId) return;
      submittedPhaseRef.current = game.phaseId;
      void Promise.resolve(
        onAction(
          {
            action: "clocktower-complete",
            revision: room.revision,
            phaseId: game.phaseId,
            orderedIds: ordered.map((m) => m.id),
            finishTimesMs: ordered.map((m) => Math.max(0, Math.round(m.finishMs))),
          },
          true,
        ),
      ).then((accepted) => {
        // Allow a retry when the server rejected the submission (e.g. a stale revision).
        if (accepted === false && submittedPhaseRef.current === game.phaseId)
          submittedPhaseRef.current = null;
      });
    },
    [room.isHost, room.revision, game.stage, game.phaseId, onAction],
  );

  const handleSkipToResult = useCallback(async () => {
    if (!room.isHost || game.stage !== "running" || busy) return;
    if (world.completed) {
      await submitFinalOrder(world.finishOrder);
      return;
    }
    if (skipRef.current) return;
    const controller = new AbortController();
    skipRef.current = controller;
    try {
      await fastForwardClocktower(world, controller.signal);
    } finally {
      skipRef.current = null;
    }
  }, [room.isHost, game.stage, busy, world, submitFinalOrder]);

  const ruleMeta = CLOCKTOWER_WIN_RULE_META[game.settings.winRule];
  const courseMeta = CLOCKTOWER_COURSE_META[game.settings.courseStyle];
  const outcome = useMemo(
    () => clocktowerOutcomeHeadline(game.rankings, game.settings.winRule),
    [game.rankings, game.settings.winRule],
  );

  return (
    <div className={styles.wrap} ref={stageRef}>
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
        {/* 2.5D Clocktower Board */}
        <section
          className={styles.stageCard}
          data-juice-stage=""
          data-result={game.stage === "result"}
          aria-label="시계탑 드롭 경기장"
        >
          <div className={styles.canvasBox}>
            <div className={styles.hudTop}>
              <div className={styles.hudGroup}>
                <span className={`${styles.hudBadge} ${styles.hudBadgeAccent}`}>
                  <Trophy size={13} aria-hidden="true" /> {ruleMeta.shortLabel}
                </span>
                <span className={styles.hudBadge}>
                  <Flag size={12} /> {hud?.finishedCount ?? game.rankings.length}/
                  {game.entries.length} 골인
                </span>
                {hud && (
                  <span className={styles.hudBadge}>{(hud.elapsedMs / 1000).toFixed(1)}초</span>
                )}
              </div>

              <div className={styles.hudGroup}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-pressed={showLabels}
                  onClick={() => {
                    juice.click();
                    setShowLabels((v) => !v);
                  }}
                >
                  <Tag size={12} /> 이름표
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => {
                    soundManager.unlockAudio();
                    soundManager.toggleMute();
                  }}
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
              <div className={styles.slowMoBanner}>결승 구간 · 슬로 모션</div>
            )}

            {hud?.latestEvent && game.stage === "running" && (
              <div className={styles.commentaryBar} aria-live="polite">
                <span className={styles.commentaryPill}>
                  <Flag size={13} aria-hidden="true" />
                  {hud.latestEvent.text}
                </span>
              </div>
            )}

            <Clocktower2dBoard
              key={`${game.phaseId}:${game.seed}`}
              worldRef={worldRef}
              running={game.stage === "running"}
              showLabels={showLabels}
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
                      <span className={`${styles.rankBadge} ${idx < 3 ? styles.rankBadgeTop : ""}`}>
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
