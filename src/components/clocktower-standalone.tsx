"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Download,
  FastForward,
  Flag,
  Play,
  RefreshCw,
  Share2,
  Shuffle,
  Sparkles,
  Trophy,
  UsersRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_MAX_ENTRIES,
  CLOCKTOWER_MIN_ENTRIES,
  CLOCKTOWER_PRESETS,
  CLOCKTOWER_WIN_RULE_META,
  CLOCKTOWER_WIN_RULES,
  clocktowerColorForIndex,
  clocktowerOutcomeHeadline,
  parseClocktowerEntriesInput,
  resolveClocktowerOutcome,
  type ClocktowerCourseStyle,
  type ClocktowerEntry,
  type ClocktowerRankingRow,
  type ClocktowerWinRule,
} from "@/domain/clocktower-game";
import type { GameShareSummary } from "@/domain/game-share-card";
import { renderGameShareCardPng } from "@/lib/game-share-canvas";
import {
  createClocktowerWorld,
  CLOCKTOWER_RESULT_TIMEOUT_MS,
  runClocktowerToCompletion,
  type ClocktowerMarbleSim,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import { trackEvent } from "@/lib/analytics-client";
import {
  Clocktower3dScene,
  type ClocktowerCameraMode,
  type ClocktowerHudSnapshot,
} from "./clocktower-3d-scene";
import styles from "./clocktower-stage.module.css";
import { ClocktowerCoursePicker } from "./clocktower-settings-fields";
import { ClocktowerMusic } from "./clocktower-music";
import { ClocktowerMark } from "./party-game-marks";

function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ClocktowerStandalone() {
  const [rawInput, setRawInput] = useState(CLOCKTOWER_PRESETS[0]!.entries.join(", "));
  const [winRule, setWinRule] = useState<ClocktowerWinRule>("last");
  const [pickCount, setPickCount] = useState(1);
  const [courseStyle, setCourseStyle] = useState<ClocktowerCourseStyle>("classic");
  const [cameraMode, setCameraMode] = useState<ClocktowerCameraMode>("auto");
  const [muted, setMuted] = useState(false);

  const [runState, setRunState] = useState<"idle" | "running" | "result">("idle");
  const [seed, setSeed] = useState<number>(() => 20261129);
  const [runEntries, setRunEntries] = useState<ClocktowerEntry[]>(() =>
    CLOCKTOWER_PRESETS[0]!.entries.map((label, idx) => ({
      id: `entry-${idx}`,
      label,
      color: clocktowerColorForIndex(idx),
      playerId: null,
    })),
  );
  const [rankings, setRankings] = useState<ClocktowerRankingRow[]>([]);
  const [hud, setHud] = useState<ClocktowerHudSnapshot | null>(null);
  const [shareStatus, setShareStatus] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  const parsedLabels = useMemo(() => parseClocktowerEntriesInput(rawInput), [rawInput]);
  const canStart = parsedLabels.length >= CLOCKTOWER_MIN_ENTRIES;
  const needsPickCount = winRule === "top-n" || winRule === "bottom-n";

  const world = useMemo(() => {
    return createClocktowerWorld({
      seed,
      entries: runEntries,
      courseStyle,
      winRule,
      pickCount,
    });
  }, [seed, runEntries, courseStyle, winRule, pickCount]);

  const worldRef = useRef(world);
  worldRef.current = world;

  useEffect(() => {
    clocktowerSfx.muted = muted;
  }, [muted]);

  const startDrop = useCallback(
    (labelsOverride?: string[]) => {
      const labels = labelsOverride ?? parsedLabels;
      if (labels.length < CLOCKTOWER_MIN_ENTRIES) return;
      const entries: ClocktowerEntry[] = labels
        .slice(0, CLOCKTOWER_MAX_ENTRIES)
        .map((label, idx) => ({
          id: `entry-${idx}`,
          label,
          color: clocktowerColorForIndex(idx),
          playerId: null,
        }));
      setRunEntries(entries);
      setRankings([]);
      setHud(null);
      setShareStatus("");
      setSeed(randomSeed());
      setRunState("running");
      clocktowerSfx.playStartChime();
      trackEvent("web_game_selected", {
        gameType: "clocktower",
      });
    },
    [parsedLabels],
  );

  const handleComplete = useCallback(
    (ordered: ClocktowerMarbleSim[]) => {
      const entryMap = new Map(runEntries.map((e) => [e.id, e]));
      const resolved = resolveClocktowerOutcome(
        ordered.map((m) => ({
          entry: entryMap.get(m.id) ?? {
            id: m.id,
            label: m.label,
            color: m.color,
            playerId: m.playerId,
          },
          finishMs: m.finishMs,
        })),
        winRule,
        pickCount,
      );
      setRankings(resolved);
      setRunState("result");
    },
    [runEntries, winRule, pickCount],
  );

  const handleSkipToResult = useCallback(() => {
    if (runState !== "running") return;
    const ordered = runClocktowerToCompletion(worldRef.current);
    handleComplete(ordered);
  }, [runState, handleComplete]);

  useEffect(() => {
    if (runState !== "running") return;
    if (window.matchMedia("(max-width: 900px)").matches)
      stageRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    const timer = window.setTimeout(handleSkipToResult, CLOCKTOWER_RESULT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [runState, seed, handleSkipToResult]);

  useEffect(() => {
    if (runState === "result" && window.matchMedia("(max-width: 900px)").matches)
      resultRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [runState]);

  const handleShuffleInput = () => {
    const copy = [...parsedLabels];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    setRawInput(copy.join(", "));
  };

  const outcome = useMemo(() => clocktowerOutcomeHeadline(rankings, winRule), [rankings, winRule]);
  const pickedEntries = useMemo(() => rankings.filter((r) => r.picked), [rankings]);

  async function handleShareCard(mode: "share" | "download") {
    if (shareBusy || rankings.length === 0) return;
    setShareBusy(true);
    setShareStatus("");
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://sliper.kr";
      const summary: GameShareSummary = {
        gameId: "clocktower",
        gameName: "시계탑 드롭 3D",
        roomTitle: `${CLOCKTOWER_COURSE_META[courseStyle].label} · ${CLOCKTOWER_WIN_RULE_META[winRule].label}`,
        theme: {
          bgStart: "#0B1328",
          bgMid: "#92400E",
          bgEnd: "#1E1B4B",
          accent: "#FBBF24",
          badge: "3D CLOCKTOWER DROP",
          icon: "tower",
        },
        headline: outcome.headline,
        subline: outcome.subline,
        podium: (winRule === "last" || winRule === "bottom-n" ? [...rankings].reverse() : rankings)
          .slice(0, 5)
          .map((row) => ({
            rank: row.rank,
            nickname: row.label,
            metric:
              row.picked && winRule !== "ranking"
                ? `당첨 · ${(row.finishMs / 1000).toFixed(2)}초`
                : `${(row.finishMs / 1000).toFixed(2)}초`,
          })),
        myHighlight: null,
        playerCount: rankings.length,
        funTag: "톱니바퀴·시소·바가지 대역전 3D 추첨기",
        shareUrl: `${origin}/games/clocktower`,
        guestReturnPath: "/games/clocktower",
      };
      const rendered = await renderGameShareCardPng(summary);
      if (mode === "share") {
        const file = new File([rendered.blob], rendered.filename, { type: "image/png" });
        const nav = navigator as Navigator & {
          canShare?: (data: { files?: File[] }) => boolean;
        };
        if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
          await nav.share({
            files: [file],
            title: "시계탑 드롭 3D 결과 — Sliper",
            text: `${outcome.headline} · 설치 없이 바로 돌리는 3D 추첨기!`,
            url: summary.shareUrl,
          });
          setShareStatus("9:16 결과 카드를 공유했어요!");
        } else {
          triggerDownload(rendered.blob, rendered.filename);
          setShareStatus("9:16 결과 카드를 저장했어요. 스토리나 단톡방에 올려보세요!");
        }
      } else {
        triggerDownload(rendered.blob, rendered.filename);
        setShareStatus("9:16 결과 카드를 저장했어요!");
      }
      trackEvent("web_game_result_shared", {
        gameType: "clocktower",
        method: mode === "share" ? "web-share" : "download",
      });
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setShareStatus("결과 카드를 만들지 못했어요. 다시 시도해주세요.");
      }
    } finally {
      setShareBusy(false);
    }
  }

  const ruleMeta = CLOCKTOWER_WIN_RULE_META[winRule];

  return (
    <div className={styles.standaloneScreen}>
      <div className={styles.topBar}>
        <Link href="/games" className={styles.backLink}>
          <ArrowLeft size={16} /> 전체 웹게임으로 돌아가기
        </Link>
        <Link href="/games?game=clocktower" className={styles.secondaryAction}>
          <UsersRound size={15} /> 멀티 QR 게임방으로 열기
        </Link>
      </div>

      <header className={styles.heroCard}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>
            <Sparkles size={13} aria-hidden="true" /> 물리 추첨 게임
          </span>
          <h1>
            <ClocktowerMark /> 시계탑 드롭 3D
          </h1>
          <p>
            톱니바퀴와 시소 사이를 달리는 구슬 레이스. 참가자나 메뉴를 넣고 결승선에서 결과를
            확인하세요.
          </p>
        </div>
        <div className={styles.heroPills}>
          <span>2~30개 항목</span>
          <span>로그인 불필요</span>
          <span>막판 슬로모션</span>
        </div>
      </header>

      {runState === "result" && (
        <section ref={resultRef} className={styles.resultSpotlight} aria-live="polite">
          <span className={styles.eyebrow}>
            <Trophy size={13} /> {CLOCKTOWER_COURSE_META[courseStyle].label} · {ruleMeta.label} 확정
          </span>
          <h3>{outcome.headline}</h3>
          <p>{outcome.subline}</p>
          {pickedEntries.length > 0 && winRule !== "ranking" && (
            <div className={styles.pickedChips}>
              {pickedEntries.map((row) => (
                <span key={row.entryId} className={styles.pickedHeroChip}>
                  <span className={styles.dot} style={{ background: row.color }} />
                  {row.rank}위 · {row.label}
                </span>
              ))}
            </div>
          )}
          <div className={styles.actionRow}>
            <button type="button" className={styles.primaryAction} onClick={() => startDrop()}>
              <RefreshCw size={16} /> 같은 항목으로 한 번 더!
            </button>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={shareBusy}
              onClick={() => void handleShareCard("share")}
            >
              <Share2 size={15} /> 9:16 결과 공유
            </button>
            <button
              type="button"
              className={styles.secondaryAction}
              disabled={shareBusy}
              onClick={() => void handleShareCard("download")}
            >
              <Download size={15} /> 이미지 저장
            </button>
            <button
              type="button"
              className={styles.secondaryAction}
              onClick={() => {
                setRunState("idle");
                setRankings([]);
                setHud(null);
                setSeed(randomSeed());
              }}
            >
              항목·규칙 변경
            </button>
          </div>
          {shareStatus && <p className={styles.statusNote}>{shareStatus}</p>}
        </section>
      )}

      <div className={styles.mainGrid} data-setup={runState === "idle"}>
        {/* Left: 3D Clocktower Canvas */}
        <section
          ref={stageRef}
          className={styles.stageCard}
          data-result={runState === "result"}
          aria-label="시계탑 드롭 3D 무대"
        >
          <div className={styles.canvasBox}>
            <div className={styles.hudTop}>
              <div className={styles.hudGroup}>
                <span className={`${styles.hudBadge} ${styles.hudBadgeGold}`}>
                  <Trophy size={13} aria-hidden="true" /> {ruleMeta.shortLabel}
                </span>
                <span className={styles.hudBadge}>
                  <Flag size={12} aria-hidden="true" /> {hud?.finishedCount ?? 0}/
                  {runEntries.length} 골인
                </span>
                {hud && runState !== "idle" && (
                  <span className={styles.hudBadge}>{(hud.elapsedMs / 1000).toFixed(1)}초</span>
                )}
              </div>

              <div className={styles.hudGroup}>
                {runState === "running" && <ClocktowerMusic />}
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => setMuted((v) => !v)}
                  aria-label={muted ? "효과음 켜기" : "효과음 끄기"}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                {runState === "running" && (
                  <button type="button" className={styles.iconBtn} onClick={handleSkipToResult}>
                    <FastForward size={13} aria-hidden="true" /> 결과
                  </button>
                )}
              </div>
            </div>

            {hud?.slowMoActive && runState === "running" && (
              <div className={styles.slowMoBanner}>결승 구간 · 슬로 모션</div>
            )}

            {hud?.latestEvent && runState === "running" && (
              <div className={styles.commentaryBar} aria-live="polite">
                <span className={styles.commentaryPill}>
                  <Flag size={13} aria-hidden="true" />
                  {hud.latestEvent.text}
                </span>
              </div>
            )}

            <div className={styles.cameraBar}>
              <div className={styles.cameraPills} role="group" aria-label="카메라 시점">
                {(
                  [
                    ["auto", "자동 연출"],
                    ["leader", "선두"],
                    ["laggard", "후미"],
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

            <div className={styles.arena}>
              <Clocktower3dScene
                worldRef={worldRef}
                running={runState === "running"}
                rankings={runState === "result" ? rankings : undefined}
                cameraMode={cameraMode}
                highlightPlayerId={null}
                onHudUpdate={setHud}
                onComplete={handleComplete}
              />
            </div>
          </div>
        </section>

        {/* Right: Setup Controls & Live Rankings */}
        <aside className={styles.panelCard} data-final={runState === "result"}>
          {runState === "idle" && (
            <div className={styles.setupControls}>
              <div className={styles.panelTitle}>
                <h2>참가자 · 룰렛 항목 설정</h2>
                <small>
                  {parsedLabels.length}/{CLOCKTOWER_MAX_ENTRIES}개
                </small>
              </div>

              <div className={styles.presetRow} role="group" aria-label="빠른 프리셋">
                {CLOCKTOWER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={styles.presetChip}
                    onClick={() => {
                      setRawInput(preset.entries.join(", "));
                      setWinRule(preset.defaultRule);
                      setPickCount(1);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className={styles.field}>
                <label htmlFor="clocktower-entries-input">
                  이름 또는 룰렛 항목 (쉼표나 줄바꿈으로 구분)
                </label>
                <textarea
                  id="clocktower-entries-input"
                  className={styles.textarea}
                  rows={3}
                  maxLength={1200}
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder="예: 민수, 지연, 현우, 서연"
                />
              </div>

              <div className={styles.entryChips} aria-label="등록된 구슬 미리보기">
                {parsedLabels.map((label, idx) => (
                  <span key={`${idx}-${label}`} className={styles.entryChip}>
                    <span
                      className={styles.dot}
                      style={{ background: clocktowerColorForIndex(idx) }}
                    />
                    {label}
                  </span>
                ))}
              </div>

              {!canStart && (
                <p className={styles.errorNote}>
                  최소 {CLOCKTOWER_MIN_ENTRIES}개 이상 입력해주세요.
                </p>
              )}

              <div className={styles.selectRow}>
                <div className={styles.field}>
                  <label htmlFor="clocktower-win-rule">당첨 규칙</label>
                  <select
                    id="clocktower-win-rule"
                    value={winRule}
                    onChange={(e) => setWinRule(e.target.value as ClocktowerWinRule)}
                  >
                    {CLOCKTOWER_WIN_RULES.map((rule) => (
                      <option key={rule} value={rule}>
                        {CLOCKTOWER_WIN_RULE_META[rule].label}
                      </option>
                    ))}
                  </select>
                </div>

                {needsPickCount ? (
                  <div className={styles.field}>
                    <label htmlFor="clocktower-pick-count">선정 개수</label>
                    <select
                      id="clocktower-pick-count"
                      value={pickCount}
                      onChange={(e) => setPickCount(Number(e.target.value))}
                    >
                      {Array.from(
                        { length: Math.min(10, Math.max(1, parsedLabels.length - 1)) },
                        (_, i) => i + 1,
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}명(개)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className={styles.field}>
                    <label>순서 섞기</label>
                    <button
                      type="button"
                      className={styles.secondaryAction}
                      onClick={handleShuffleInput}
                    >
                      <Shuffle size={14} /> 항목 섞기
                    </button>
                  </div>
                )}
              </div>

              <ClocktowerCoursePicker value={courseStyle} onChange={setCourseStyle} />

              <button
                type="button"
                className={styles.primaryAction}
                disabled={!canStart}
                onClick={() => startDrop()}
              >
                <Play size={18} />
                레이스 시작
              </button>
            </div>
          )}

          {/* Standings section */}
          {(runState === "running" || rankings.length > 0) && (
            <>
              <div className={styles.panelTitle}>
                <h2>{rankings.length > 0 ? "최종 순위표" : "실시간 순위"}</h2>
                <small>{ruleMeta.shortLabel}</small>
              </div>
              <div className={styles.standingsList}>
                {rankings.length > 0
                  ? rankings.map((row) => (
                      <div
                        key={row.entryId}
                        className={`${styles.standingRow} ${
                          row.picked && winRule !== "ranking" ? styles.standingRowPicked : ""
                        }`}
                      >
                        <div className={styles.standingLeft}>
                          <span
                            className={`${styles.rankBadge} ${
                              row.rank <= 3 ? styles.rankBadgeTop : ""
                            }`}
                          >
                            {row.rank}
                          </span>
                          <span className={styles.dot} style={{ background: row.color }} />
                          <span className={styles.standingLabel}>{row.label}</span>
                          {row.picked && winRule !== "ranking" && (
                            <span className={styles.pickedTag}>당첨</span>
                          )}
                        </div>
                        <span className={styles.standingMetric}>
                          {(row.finishMs / 1000).toFixed(2)}초
                        </span>
                      </div>
                    ))
                  : (hud?.liveStandings ?? []).map((row, idx) => (
                      <div key={row.id} className={styles.standingRow}>
                        <div className={styles.standingLeft}>
                          <span
                            className={`${styles.rankBadge} ${idx < 3 ? styles.rankBadgeTop : ""}`}
                          >
                            {idx + 1}
                          </span>
                          <span className={styles.dot} style={{ background: row.color }} />
                          <span className={styles.standingLabel}>{row.label}</span>
                        </div>
                        <span className={styles.standingMetric}>
                          {row.finished ? `${(row.finishMs / 1000).toFixed(2)}초` : "낙하 중"}
                        </span>
                      </div>
                    ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
