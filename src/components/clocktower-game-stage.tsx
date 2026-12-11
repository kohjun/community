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

interface ClocktowerStageProps {
  room: GameRoomView;
  game: ClocktowerView;
  busy: boolean;
  onAction: Send;
}

export function ClocktowerGameStage(props: ClocktowerStageProps) {
  const { game } = props;
  useGameAudio("clocktower", { active: game.stage === "running" });
  useEdge(
    `${game.phaseId}:${game.stage}`,
    () => {
      if (game.stage === "running") clocktowerSfx.playStartChime();
      if (game.stage === "result") {
        if (game.settings.winRule === "last" || game.settings.winRule === "bottom-n")
          juice.penalty();
        else juice.win();
      }
    },
    () => {
      if (game.stage === "running") clocktowerSfx.playStartChime();
    },
  );
  return <ClocktowerRound key={`${game.phaseId}:${game.stage}`} {...props} />;
}

function ClocktowerRound({ room, game, busy, onAction }: ClocktowerStageProps) {
  const [showLabels, setShowLabels] = useState(true);
  const audioSettings = useSoundSettings();
  const muted = audioSettings.muted || !audioSettings.sfxEnabled;
  const [hud, setHud] = useState<ClocktowerHudSnapshot | null>(null);
  const submittedRef = useRef(false);
  const skipRef = useRef<AbortController | null>(null);

  // A fresh network snapshot of the same round must not restart the local simulation.
  const [world] = useState(() => {
    const w = createClocktowerWorld({
      seed: game.seed,
      entries: game.entries,
      courseStyle: game.settings.courseStyle,
      winRule: game.settings.winRule,
      pickCount: game.settings.pickCount,
    });
    if (game.stage === "result") {
      const byId = new Map(w.marbles.map((marble) => [marble.id, marble]));
      for (const row of game.rankings) {
        const marble = byId.get(row.entryId);
        if (!marble) continue;
        marble.finished = true;
        marble.finishMs = row.finishMs;
        w.finishOrder.push(marble);
      }
      w.elapsedMs = w.finishOrder.at(-1)?.finishMs ?? 0;
      w.gateOpened = true;
      w.gateProgress = 1;
      w.completed = true;
    }
    return w;
  });

  const worldRef = useRef(world);
  useEffect(() => () => skipRef.current?.abort(), []);

  const submitFinalOrder = useCallback(
    async (ordered: ClocktowerMarbleSim[]) => {
      if (!room.isHost || game.stage !== "running") return;
      if (submittedRef.current) return;
      submittedRef.current = true;
      const saved = await onAction(
        {
          action: "clocktower-complete",
          revision: room.revision,
          phaseId: game.phaseId,
          orderedIds: ordered.map((m) => m.id),
          finishTimesMs: ordered.map((m) => Math.max(0, Math.round(m.finishMs))),
        },
        true,
      );
      if (saved === false) submittedRef.current = false;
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
    <div className={styles.wrap}>
      {game.stage === "result" && (
        <section className={styles.resultSpotlight} aria-live="polite">
          <span className={styles.eyebrow}>
            <Trophy size={13} aria-hidden="true" /> {courseMeta.label} · {ruleMeta.label} 결과 확정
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
        <section
          className={styles.stageCard}
          data-juice-stage=""
          aria-label="시계탑 드롭 3D 경기장"
        >
          <div className={styles.canvasBox}>
            <div className={styles.hudTop}>
              <div className={styles.hudGroup}>
                <span className={`${styles.hudBadge} ${styles.hudBadgeAccent}`}>
                  <Trophy size={12} aria-hidden="true" /> {ruleMeta.shortLabel}
                </span>
                <span className={styles.hudBadge}>
                  <Flag size={12} aria-hidden="true" /> {hud?.finishedCount ?? game.rankings.length}
                  /{game.entries.length} 골인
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
                  <Tag size={12} aria-hidden="true" /> 이름표
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.desktopAudioBtn}`}
                  onClick={() => {
                    soundManager.unlockAudio();
                    soundManager.toggleMute();
                  }}
                  aria-label={muted ? "효과음 켜기" : "효과음 끄기"}
                >
                  {muted ? (
                    <VolumeX size={14} aria-hidden="true" />
                  ) : (
                    <Volume2 size={14} aria-hidden="true" />
                  )}
                </button>
                {room.isHost && game.stage === "running" && (
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.iconBtnAccent}`}
                    disabled={busy}
                    onClick={handleSkipToResult}
                  >
                    <FastForward size={13} aria-hidden="true" /> 결과 바로 보기
                  </button>
                )}
              </div>
            </div>

            {hud?.slowMoActive && game.stage === "running" && (
              <div className={styles.slowMoBanner}>SLOW MOTION · 슬롯 진입!</div>
            )}

            {hud?.latestEvent && game.stage === "running" && (
              <div className={styles.commentaryBar} aria-live="polite">
                <span className={styles.commentaryPill}>{hud.latestEvent.text}</span>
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
            <Sparkles
              size={13}
              aria-hidden="true"
              style={{ display: "inline", verticalAlign: "-2px" }}
            />{" "}
            같은 시드(<code>#{game.seed % 10000}</code>)로 방에 있는 모든 휴대폰이 똑같은 물리 역전
            장면을 동시에 봐요.
          </p>
        </aside>
      </div>
    </div>
  );
}
