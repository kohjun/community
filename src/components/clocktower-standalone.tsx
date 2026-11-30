"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  FastForward,
  Flag,
  Maximize,
  Minimize,
  Play,
  RefreshCw,
  Share2,
  Shuffle,
  Tag,
  Trophy,
  UsersRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_COURSE_STYLES,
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
import { CLOCKTOWER_TITLE } from "@/domain/game-catalog";
import {
  CLOCKTOWER_SHARE_TAG,
  CLOCKTOWER_SHARE_THEME,
  type GameShareSummary,
} from "@/domain/game-share-card";
import { renderGameShareCardPng } from "@/lib/game-share-canvas";
import {
  CLOCKTOWER_RESULT_TIMEOUT_MS,
  createClocktowerWorld,
  runClocktowerToCompletion,
  type ClocktowerMarbleSim,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import { juice } from "@/lib/juiceHelper";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import { trackEvent } from "@/lib/analytics-client";
import { Clocktower2dBoard, type ClocktowerHudSnapshot } from "./clocktower-2d-board";
import { GameMark } from "./party-game-marks";
import styles from "./clocktower-stage.module.css";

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
  const [showLabels, setShowLabels] = useState(false);
  const audioSettings = useSoundSettings();
  const muted = audioSettings.muted || !audioSettings.sfxEnabled;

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
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);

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
  const stageCardRef = useRef<HTMLElement | null>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement | null>(null);
  const isFullscreen = nativeFullscreen || expanded;

  useEffect(() => {
    const syncFullscreen = () =>
      setNativeFullscreen(document.fullscreenElement === stageCardRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    const stage = stageCardRef.current;
    if (!expanded || !stage) return;

    const inertSiblings: HTMLElement[] = [];
    for (
      let element: HTMLElement | null = stage;
      element?.parentElement;
      element = element.parentElement
    ) {
      if (element === document.body) break;
      for (const sibling of Array.from(element.parentElement.children)) {
        if (sibling !== element && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          inertSiblings.push(sibling);
        }
      }
    }
    fullscreenButtonRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
      }
      if (event.key === "Tab") {
        const buttons = Array.from(
          stage.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
        );
        const first = buttons[0];
        const last = buttons.at(-1);
        if (first && last && document.activeElement === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      inertSiblings.forEach((element) => {
        element.inert = false;
      });
      fullscreenButtonRef.current?.focus({ preventScroll: true });
    };
  }, [expanded, runState]);

  async function toggleFullscreen() {
    const stage = stageCardRef.current;
    if (!stage) return;
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (document.fullscreenElement === stage) {
      await document.exitFullscreen();
      return;
    }
    if (document.fullscreenEnabled && typeof stage.requestFullscreen === "function") {
      try {
        await stage.requestFullscreen();
        return;
      } catch {
        if (!stage.isConnected) return;
      }
    }
    setExpanded(true);
  }

  useEffect(() => {
    soundManager.setActiveGame("clocktower");
    return () => {
      soundManager.stopBgm({ fadeOutMs: 350 });
    };
  }, []);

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
      soundManager.unlockAudio();
      setRunEntries(entries);
      setRankings([]);
      setShareStatus("");
      setSeed(randomSeed());
      setRunState("running");
      clocktowerSfx.playStartChime();
      void soundManager.playBgm("clocktower");
      stageCardRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: no-preference)").matches
          ? "smooth"
          : "instant",
        block: "nearest",
      });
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
      soundManager.stopBgm({ fadeOutMs: 550 });
      if (winRule === "last" || winRule === "bottom-n") {
        juice.penalty();
      } else {
        juice.win();
      }
    },
    [runEntries, winRule, pickCount],
  );

  const handleSkipToResult = useCallback(() => {
    if (runState !== "running") return;
    const ordered = runClocktowerToCompletion(worldRef.current);
    handleComplete(ordered);
  }, [runState, handleComplete]);

  // Safety net (matches the room server's settle): a run never stays open past the timeout, e.g.
  // when the tab was throttled in the background and the board could not keep stepping.
  useEffect(() => {
    if (runState !== "running") return;
    const timer = window.setTimeout(handleSkipToResult, CLOCKTOWER_RESULT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [runState, seed, handleSkipToResult]);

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
        gameName: CLOCKTOWER_TITLE,
        roomTitle: `${CLOCKTOWER_COURSE_META[courseStyle].label} · ${CLOCKTOWER_WIN_RULE_META[winRule].label}`,
        theme: CLOCKTOWER_SHARE_THEME,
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
            ...(row.picked && winRule !== "ranking" ? { metricIcon: "target" as const } : {}),
          })),
        myHighlight: null,
        playerCount: rankings.length,
        funTag: CLOCKTOWER_SHARE_TAG,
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
            title: `${CLOCKTOWER_TITLE} 결과 — Sliper`,
            text: `${outcome.headline} · 설치 없이 바로 돌리는 구슬 추첨기!`,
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
          <ArrowLeft size={16} aria-hidden="true" /> 전체 웹게임
        </Link>
        <Link href="/games?game=clocktower" className={styles.secondaryAction}>
          <UsersRound size={15} aria-hidden="true" /> QR 게임방
        </Link>
      </div>

      <header className={styles.heroCard}>
        <div className={styles.heroCopy}>
          <h1>
            <span className={styles.heroIcon}>
              <GameMark name="tower" size={30} />
            </span>
            {CLOCKTOWER_TITLE}
          </h1>
          <p>이름이나 메뉴를 넣고 구슬 경주를 시작해 보세요.</p>
        </div>
      </header>

      {runState === "result" && (
        <section className={styles.resultSpotlight} aria-live="polite">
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
          </div>
          {shareStatus && <p className={styles.statusNote}>{shareStatus}</p>}
        </section>
      )}

      <div className={styles.mainGrid}>
        <aside className={styles.panelCard}>
          <div className={styles.panelTitle}>
            <h2>구슬 설정</h2>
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
            <label htmlFor="clocktower-entries-input">이름 또는 룰렛 항목</label>
            <textarea
              id="clocktower-entries-input"
              className={styles.textarea}
              aria-describedby="clocktower-entries-hint"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="예: 민수, 지연, 현우, 서연"
            />
            <small id="clocktower-entries-hint" className={styles.fieldHint}>
              쉼표나 줄바꿈으로 구분
            </small>
          </div>

          <div className={styles.entryChips} aria-label="등록된 구슬 미리보기">
            {parsedLabels.map((label, idx) => (
              <span key={`${idx}-${label}`} className={styles.entryChip}>
                <span className={styles.dot} style={{ background: clocktowerColorForIndex(idx) }} />
                {label}
              </span>
            ))}
          </div>

          {!canStart && (
            <p className={styles.errorNote}>최소 {CLOCKTOWER_MIN_ENTRIES}개 이상 입력해주세요.</p>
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

          <details className={styles.courseOptions}>
            <summary>코스 · {CLOCKTOWER_COURSE_META[courseStyle].label}</summary>
            <div className={styles.courseGrid}>
              {CLOCKTOWER_COURSE_STYLES.map((styleId) => {
                const meta = CLOCKTOWER_COURSE_META[styleId];
                return (
                  <button
                    key={styleId}
                    type="button"
                    className={styles.courseBtn}
                    aria-pressed={courseStyle === styleId}
                    onClick={() => setCourseStyle(styleId)}
                  >
                    <strong>{meta.label}</strong>
                    <span>{meta.badge}</span>
                  </button>
                );
              })}
            </div>
          </details>

          <button
            type="button"
            className={styles.primaryAction}
            disabled={!canStart}
            onClick={() => startDrop()}
          >
            <Play size={18} />
            {runState === "running"
              ? "새 시드로 다시 드롭하기"
              : runState === "result"
                ? "다시 시계탑 드롭 시작!"
                : "시계탑 드롭 시작!"}
          </button>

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

        <section
          ref={stageCardRef}
          className={styles.stageCard}
          data-juice-stage=""
          data-expanded={expanded}
          aria-label="시계탑 드롭 1인 경기장"
          role={expanded ? "dialog" : undefined}
          aria-modal={expanded ? true : undefined}
        >
          <div className={styles.canvasBox}>
            <div className={styles.hudTop}>
              <div className={styles.hudGroup}>
                <span className={`${styles.hudBadge} ${styles.hudBadgeGold}`}>
                  <Trophy size={13} aria-hidden="true" /> {ruleMeta.shortLabel}
                </span>
                <span className={styles.hudBadge}>
                  <Flag size={12} /> {hud?.finishedCount ?? 0}/{runEntries.length} 골인
                </span>
                {hud && runState !== "idle" && (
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
                {runState === "running" && (
                  <button type="button" className={styles.iconBtn} onClick={handleSkipToResult}>
                    <FastForward size={13} /> 결과 바로 보기
                  </button>
                )}
                {isFullscreen && runState !== "running" && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => startDrop()}
                    disabled={!canStart}
                  >
                    <Play size={14} aria-hidden="true" />{" "}
                    {runState === "idle" ? "시작" : "다시 시작"}
                  </button>
                )}
                <button
                  ref={fullscreenButtonRef}
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => void toggleFullscreen()}
                >
                  {isFullscreen ? (
                    <Minimize size={14} aria-hidden="true" />
                  ) : (
                    <Maximize size={14} aria-hidden="true" />
                  )}
                  {isFullscreen ? "전체 화면 닫기" : "전체 화면"}
                </button>
              </div>
            </div>

            {runState === "running" && (
              <div className={styles.raceTicker} aria-live="polite">
                {hud?.slowMoActive ? (
                  <>
                    <GameMark name="clock" size={14} /> 결승 구간 · 슬로 모션
                  </>
                ) : (
                  (hud?.latestEvent?.text ?? "구슬이 출발하고 있어요")
                )}
              </div>
            )}

            <Clocktower2dBoard
              key={`${seed}-${courseStyle}`}
              worldRef={worldRef}
              running={runState === "running"}
              showLabels={showLabels}
              highlightPlayerId={null}
              onHudUpdate={setHud}
              onComplete={handleComplete}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
