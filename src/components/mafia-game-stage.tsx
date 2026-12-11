"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  FastForward,
  Pause,
  Play,
  Shield,
  Skull,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Vote,
  Mic,
  ScanSearch,
  Scale,
  UsersRound,
  ChevronDown,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  MAFIA_DAWN_MS,
  MAFIA_DEFENSE_MS,
  MAFIA_FINAL_VOTE_MS,
  MAFIA_ROLE_META,
  MAFIA_ROLE_REVEAL_MS,
  MAFIA_VERDICT_MS,
  type MafiaView,
} from "@/domain/mafia-game";
import {
  juice,
  triggerParticles,
  triggerScreenFlash,
  triggerVibrate,
  HAPTICS,
} from "@/lib/juiceHelper";
import { soundManager } from "@/lib/soundManager";
import { useCountdownCue, useEdge, useGameAudio } from "@/lib/useGameAudio";
import { JuiceAmbient, type JuiceAmbientTone } from "./juice-layer";
import styles from "./mafia-game-stage.module.css";
import { GameMark, MafiaRoleMark } from "./party-game-marks";
import { MafiaRoleGuide } from "./mafia-role-guide";

export function MafiaGameStage({
  room,
  game,
  busy,
  onAction,
  onRefresh,
}: {
  room: GameRoomView;
  game: MafiaView;
  busy: boolean;
  onAction: (action: Record<string, unknown>, host?: boolean) => void;
  onRefresh: () => void;
}) {
  const meId = room.viewer.id;
  const [seconds, setSeconds] = useState(0);
  const [roleVisibility, setRoleVisibility] = useState<{
    phaseId: string;
    visible: boolean;
  } | null>(null);
  const roleHidden =
    roleVisibility?.phaseId === game.phaseId
      ? !roleVisibility.visible
      : game.stage !== "role-reveal";
  const refresh = useRef(onRefresh);
  const stageRef = useRef<HTMLElement>(null);
  const refreshedAt = useRef<number | null>(null);
  refresh.current = onRefresh;

  useEffect(() => {
    if (window.matchMedia("(max-width: 640px)").matches)
      stageRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);

  useEffect(() => {
    if (game.endsAt === null) {
      setSeconds(0);
      return;
    }
    const end = game.endsAt;
    const offset = game.serverNow - Date.now();
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now() - offset) / 1000));
      setSeconds(left);
      if (left === 0 && refreshedAt.current !== end) {
        refreshedAt.current = end;
        refresh.current();
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [game.endsAt, game.serverNow]);

  const isNightTheme = game.stage === "night" || game.stage === "role-reveal";
  const isFinished = game.stage === "result" || game.stage === "aborted";
  const myRoleMeta = game.myRole ? MAFIA_ROLE_META[game.myRole] : null;
  const alivePlayers = game.players.filter((p) => p.alive);
  const accused = game.players.find((p) => p.id === game.accusedId) ?? null;

  const runPayload = { runId: game.runId, phaseId: game.phaseId };
  const playerAct = (payload: Record<string, unknown>) => onAction({ ...runPayload, ...payload });
  const hostControl = (command: "next" | "pause" | "resume") =>
    onAction(
      { action: "mafia-control", revision: room.revision, phaseId: game.phaseId, command },
      true,
    );

  const stageLabel: Record<MafiaView["stage"], string> = {
    lobby: "대기실",
    "role-reveal": "비밀 역할 확인",
    night: `${game.day}일차 밤`,
    dawn: `${game.day}일차 아침`,
    day: `${game.day}일차 낮 토론`,
    vote: `${game.day}일차 용의자 투표`,
    defense: "최후 변론",
    "final-vote": "최종 처형 찬반",
    verdict: "투표 결과",
    result: "게임 종료",
    aborted: "게임 중단",
  };

  // ── Sound & juice: spotlight / tension. Role secrecy rule — every cue is driven by PUBLIC state
  // (stage, deaths, verdict) or is identical for every role (own taps). Police results stay silent.
  const bannerRef = useRef<HTMLElement | null>(null);
  const roleCardRef = useRef<HTMLElement | null>(null);
  const victoryRef = useRef<HTMLDivElement | null>(null);
  const isNightish =
    game.stage === "role-reveal" || game.stage === "night" || game.stage === "dawn";
  const pressure = game.stage === "vote" || game.stage === "defense" || game.stage === "final-vote";
  const ticking = !isFinished && !game.paused && game.endsAt !== null;
  useGameAudio("mafia", {
    active: !isFinished && game.stage !== "lobby",
    variant: isNightish ? "night" : "day",
    intensity: pressure ? 0.75 : game.stage === "night" ? 0.5 : 0.2,
    // Talking phases: keep the music well under the discussion.
    duck: game.stage === "day" || game.stage === "defense" ? 0.55 : 0,
  });
  const ambientTone: JuiceAmbientTone | null = isFinished
    ? null
    : game.stage === "night"
      ? "night"
      : game.stage === "role-reveal" || game.stage === "defense" || game.stage === "final-vote"
        ? "spotlight"
        : game.stage === "vote" && ticking && seconds <= 5
          ? "danger"
          : null;

  useCountdownCue(ticking && pressure ? seconds : null, {
    active: ticking && pressure,
    from: 5,
    onCue: (s) => juice.heartbeat(s <= 2 ? 0.9 : 0.6, { gameId: "mafia" }),
  });

  // Own actions: one identical "vote lock" for every role (night pick, ack, skip, votes).
  useEdge(
    `${game.phaseId}|${game.myAcked}|${game.myNightTarget ?? ""}|${game.mySkippedToVote}|${String(game.myDayVote)}|${String(game.myFinalVote)}`,
    (next, prev) => {
      if (next.split("|")[0] === prev.split("|")[0]) juice.lock({ gameId: "mafia" });
    },
  );

  const deadKey = game.players
    .filter((p) => !p.alive)
    .map((p) => p.id)
    .sort()
    .join(",");
  const deadRef = useRef(deadKey);
  useEdge(
    `${game.phaseId}:${game.stage}`,
    () => {
      const prevDead = new Set(deadRef.current ? deadRef.current.split(",") : []);
      deadRef.current = deadKey;
      const newlyDead = game.players.filter((p) => !p.alive && !prevDead.has(p.id));
      const banner = bannerRef.current;
      switch (game.stage) {
        case "night":
          juice.sig("night_bell", { tone: "night", gameId: "mafia" });
          return;
        case "dawn":
          if (newlyDead.some((p) => p.eliminatedBy === "mafia")) {
            juice.reveal({ tone: "danger", shake: banner, pop: banner, gameId: "mafia" });
          } else if (game.timeline.at(-1)?.tone === "saved") {
            juice.correct({ tone: "cold", pop: banner, intensity: 0.6, gameId: "mafia" });
          } else {
            juice.sig("dawn_chirp", { pop: banner, gameId: "mafia" });
          }
          return;
        case "day":
          juice.flip({ pop: banner, gameId: "mafia" });
          return;
        case "vote":
          juice.suspense({ tone: "spotlight", gameId: "mafia" });
          return;
        case "defense":
          juice.drumroll({ gameId: "mafia" });
          triggerVibrate(HAPTICS.soft);
          return;
        case "final-vote":
          juice.suspense({ tone: "danger", gameId: "mafia" });
          return;
        case "verdict":
          if (newlyDead.some((p) => p.eliminatedBy === "vote")) {
            soundManager.play("gavel", { intensity: 1.1, gameId: "mafia" });
            soundManager.play("explosion", { intensity: 0.35, gameId: "mafia" });
            triggerScreenFlash({ color: "#E11D48", opacity: 0.3, durationMs: 300 });
            triggerVibrate(HAPTICS.heavy);
            if (banner)
              juice.reveal({ shake: banner, pop: banner, intensity: 0.5, gameId: "mafia" });
          } else {
            soundManager.play("wind_lift", { gameId: "mafia" });
            juice.flip({ pop: banner, gameId: "mafia" });
          }
          return;
        case "result": {
          const victory = victoryRef.current;
          if (game.winner === "jester") {
            juice.morph({ pop: victory, gameId: "mafia" });
            triggerParticles({ kind: "confetti", colors: ["#A78BFA", "#F472B6", "#FDE68A"] });
            return;
          }
          const role = game.myRole;
          const won = !role
            ? game.winner === "citizens"
            : game.winner === "mafia"
              ? role === "mafia"
              : role !== "mafia" && role !== "jester";
          if (won) juice.celebrate({ pop: victory, gameId: "mafia" });
          else juice.doom({ pop: victory, gameId: "mafia" });
          return;
        }
      }
    },
    () => {
      deadRef.current = deadKey;
      // Same card-flip for every role (nobody can tell roles apart by sound).
      if (game.stage === "role-reveal") juice.flip({ pop: roleCardRef.current, gameId: "mafia" });
    },
  );

  const fellowMafiaNames = game.fellowMafiaIds
    .filter((id) => id !== meId)
    .map((id) => game.players.find((p) => p.id === id)?.nickname ?? "동료");

  const phaseDurations: Partial<Record<MafiaView["stage"], number>> = {
    "role-reveal": MAFIA_ROLE_REVEAL_MS / 1000,
    night: game.settings.nightSeconds,
    dawn: MAFIA_DAWN_MS / 1000,
    day: game.settings.daySeconds,
    vote: game.settings.voteSeconds,
    defense: MAFIA_DEFENSE_MS / 1000,
    "final-vote": MAFIA_FINAL_VOTE_MS / 1000,
    verdict: MAFIA_VERDICT_MS / 1000,
  };
  const phaseSeconds = phaseDurations[game.stage] ?? 1;
  const rolePanelId = useId();
  const privateRole = !isFinished && myRoleMeta && game.myRole && (
    <section
      ref={roleCardRef}
      aria-label="내 비밀 역할"
      className={styles.roleCard}
      data-tone={roleHidden ? "hidden" : myRoleMeta.tone}
    >
      <div className={styles.roleTop}>
        <span className={styles.roleLabel}>
          <GameMark name="lock" size={16} />내 비밀 역할 {!game.myAlive && "· 탈락 (관전 중)"}
        </span>
        <button
          type="button"
          className={styles.privacyBtn}
          aria-expanded={!roleHidden}
          aria-controls={rolePanelId}
          onClick={() => setRoleVisibility({ phaseId: game.phaseId, visible: roleHidden })}
        >
          {roleHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          {roleHidden ? "역할 보기" : "화면 가리기"}
        </button>
      </div>
      {roleHidden ? (
        <div id={rolePanelId} hidden />
      ) : (
        <div className={styles.roleBody} id={rolePanelId}>
          <div className={styles.roleIdentity}>
            <span className={styles.roleMark} aria-hidden="true">
              <MafiaRoleMark role={game.myRole} />
            </span>
            <div>
              <strong>{myRoleMeta.name}</strong>
              <small>{myRoleMeta.headline}</small>
            </div>
          </div>
          <p className={styles.roleMission}>{myRoleMeta.mission}</p>
          {game.myRole === "mafia" && fellowMafiaNames.length > 0 && (
            <p className={styles.teamNote}>
              동료 마피아 <strong>{fellowMafiaNames.join(", ")}</strong>
            </p>
          )}
          {game.myRole === "police" && game.policeLogs.length > 0 && (
            <div className={styles.policeLogs}>
              <strong>
                <ScanSearch size={15} aria-hidden="true" /> 내 조사 기록
              </strong>
              <ul>
                {game.policeLogs.map((log) => (
                  <li key={`${log.day}-${log.targetId}`} data-mafia={log.isMafia}>
                    <span>{log.day}일차 밤</span>
                    <strong>{log.targetNickname}</strong>
                    <em>{log.isMafia ? "마피아 확정!" : "시민 팀 (마피아 아님)"}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );

  return (
    <section
      ref={stageRef}
      className={`${styles.stage} ${isNightTheme ? styles.nightTheme : styles.dayTheme}`}
      aria-label="자동 사회자 마피아 게임 화면"
      data-phase={game.stage}
    >
      <JuiceAmbient tone={ambientTone} />
      {/* Top Narrator & Countdown Banner */}
      {!isFinished && (
        <header ref={bannerRef} className={styles.banner}>
          <div className={styles.bannerTop}>
            <span className={styles.phaseBadge}>
              <GameMark name={isNightTheme ? "night" : "sun"} size={17} />
              {stageLabel[game.stage]}
            </span>
            <span className={styles.aliveBadge}>
              생존 {game.aliveCount} / {game.players.length}명
            </span>
            {!isFinished && (game.endsAt !== null || game.paused) && (
              <span className={styles.timerBadge} data-urgent={!game.paused && seconds <= 5}>
                <GameMark name="clock" size={16} />
                {game.paused ? "일시정지" : `${seconds}초`}
              </span>
            )}
          </div>
          <h2 className={styles.announcement}>{game.announcement}</h2>
          <p className={styles.announcementDetail}>{game.announcementDetail}</p>

          {game.endsAt !== null && (
            <progress
              className={styles.timeTrack}
              max={phaseSeconds}
              value={Math.min(phaseSeconds, seconds)}
              aria-label="현재 단계의 남은 시간"
            />
          )}
        </header>
      )}

      {!isFinished && (
        <div
          className={styles.playLayout}
          data-has-role={Boolean(privateRole)}
          data-reveal={game.stage === "role-reveal"}
        >
          {game.stage === "role-reveal" && privateRole}
          <div className={styles.playActions}>
            {/* Stage Action Panel */}
            {game.stage === "role-reveal" && (
              <div className={styles.actionBox}>
                <p className={styles.progressText}>
                  역할 확인 완료: <strong>{game.ackedCount}</strong> / {game.expectedAckCount}명
                </p>
                {myRoleMeta && game.myAlive && (
                  <button
                    type="button"
                    className={styles.primaryAction}
                    disabled={busy || game.myAcked}
                    onClick={() => playerAct({ action: "mafia-ack" })}
                  >
                    <Check size={17} />
                    {game.myAcked ? "확인 완료 · 다른 사람 기다리는 중" : "내 역할 확인 완료"}
                  </button>
                )}
              </div>
            )}

            {game.stage === "night" && (
              <div className={styles.actionBox}>
                <p className={styles.progressText}>
                  밤 행동 진행: <strong>{game.ackedCount}</strong> / {game.expectedAckCount}명 완료
                </p>
                {!myRoleMeta ? (
                  <p className={styles.waitNote}>
                    진행자 관전 화면이에요. 밤이 지나길 기다리고 있어요.
                  </p>
                ) : !game.myAlive ? (
                  <p className={styles.waitNote}>
                    탈락한 상태예요. 조용히 밤의 결과를 지켜봐주세요.
                  </p>
                ) : game.myRole === "mafia" ||
                  game.myRole === "police" ||
                  game.myRole === "doctor" ? (
                  <>
                    <p className={styles.prompt}>{myRoleMeta.nightPrompt}</p>
                    <div className={styles.targetGrid}>
                      {alivePlayers.map((p) => {
                        const isSelf = p.id === meId;
                        const isFellowMafia =
                          game.myRole === "mafia" && game.fellowMafiaIds.includes(p.id);
                        const blockedDoctor =
                          game.myRole === "doctor" && game.lastDoctorTarget === p.id;
                        const policeAlreadyActed =
                          game.myRole === "police" && game.myNightTarget !== null;
                        const disabled =
                          busy ||
                          (game.myRole === "mafia" && isFellowMafia) ||
                          (game.myRole === "police" && (isSelf || policeAlreadyActed)) ||
                          blockedDoctor;
                        const selected = game.myNightTarget === p.id;
                        const mafiaPickers =
                          game.myRole === "mafia"
                            ? Object.entries(game.mafiaNightVotes)
                                .filter(([, target]) => target === p.id)
                                .map(
                                  ([voterId]) =>
                                    game.players.find((x) => x.id === voterId)?.nickname ?? "동료",
                                )
                            : [];
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className={`${styles.targetBtn} ${selected ? styles.targetSelected : ""}`}
                            disabled={disabled}
                            aria-pressed={selected}
                            onClick={() => playerAct({ action: "mafia-night", targetId: p.id })}
                          >
                            <span className={styles.targetName}>
                              <strong>
                                {p.nickname}
                                {isSelf && " (나)"}
                              </strong>
                              {selected && <GameMark name="check" size={17} />}
                            </span>
                            {isFellowMafia && <small>동료 마피아</small>}
                            {blockedDoctor && <small>연속 보호 불가</small>}
                            {selected && <small>선택 완료</small>}
                            {selected &&
                              game.myRole === "police" &&
                              game.policeLogs.at(-1)?.day === game.day && (
                                <small>
                                  {game.policeLogs.at(-1)?.isMafia ? "마피아 확인" : "마피아 아님"}
                                </small>
                              )}
                            {mafiaPickers.length > 0 && (
                              <span className={styles.mafiaTag}>
                                지목: {mafiaPickers.join(", ")}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <p className={styles.prompt}>{myRoleMeta.nightPrompt}</p>
                    <button
                      type="button"
                      className={styles.primaryAction}
                      disabled={busy || game.myAcked}
                      onClick={() => playerAct({ action: "mafia-ack" })}
                    >
                      <Shield size={17} />
                      {game.myAcked
                        ? "밤 확인 완료 · 아침을 기다려요"
                        : "밤 확인 완료 (주변 살피기)"}
                    </button>
                  </>
                )}
              </div>
            )}

            {game.stage === "day" && (
              <div className={styles.actionBox}>
                <p className={styles.prompt}>
                  서로 이야기하며 마피아를 추리하세요! 과반({game.skipVoteNeeded}명)이 동의하면 바로
                  투표로 넘어가요.
                </p>
                {myRoleMeta && game.myAlive && (
                  <button
                    type="button"
                    className={styles.primaryAction}
                    disabled={busy || game.mySkippedToVote}
                    onClick={() => playerAct({ action: "mafia-skip-day" })}
                  >
                    <Vote size={17} />
                    {game.mySkippedToVote
                      ? `투표 동의 완료 (${game.skipVoteCount}/${game.skipVoteNeeded}명)`
                      : `바로 투표하기 (${game.skipVoteCount}/${game.skipVoteNeeded}명)`}
                  </button>
                )}
              </div>
            )}

            {game.stage === "vote" && (
              <div className={styles.actionBox}>
                <p className={styles.progressText}>
                  투표 진행: <strong>{game.dayVoteCount}</strong> / {game.aliveCount}명 완료
                </p>
                {myRoleMeta && game.myAlive ? (
                  <>
                    <div className={styles.targetGrid}>
                      {alivePlayers
                        .filter((p) => p.id !== meId)
                        .map((p) => {
                          const selected = game.myDayVote === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              className={`${styles.targetBtn} ${selected ? styles.targetSelected : ""}`}
                              disabled={busy}
                              aria-pressed={selected}
                              onClick={() => playerAct({ action: "mafia-vote", targetId: p.id })}
                            >
                              <span className={styles.targetName}>
                                <strong>{p.nickname}</strong>
                                {selected && <GameMark name="check" size={17} />}
                              </span>
                              {selected && <small>지목함</small>}
                            </button>
                          );
                        })}
                    </div>
                    <button
                      type="button"
                      className={`${styles.abstainBtn} ${game.myDayVote === null ? styles.targetSelected : ""}`}
                      disabled={busy}
                      aria-pressed={game.myDayVote === null}
                      onClick={() => playerAct({ action: "mafia-vote", targetId: null })}
                    >
                      {game.myDayVote === null ? "기권 선택됨" : "이번 낮 기권하기"}
                    </button>
                  </>
                ) : (
                  <p className={styles.waitNote}>생존자들이 용의자를 투표하고 있어요.</p>
                )}
              </div>
            )}

            {game.stage === "defense" && accused && (
              <div className={styles.actionBox}>
                <div className={styles.accusedBanner}>
                  <strong>
                    <Mic size={16} aria-hidden="true" /> 변론 · {accused.nickname}
                  </strong>
                  <span>지목 {game.accusedVotes}표</span>
                </div>
                <p className={styles.prompt}>
                  {accused.id === meId
                    ? "억울함을 호소하거나 알리바이를 말해주세요! 변론이 끝나면 아래 버튼을 눌러 바로 투표로 넘길 수 있어요."
                    : `${accused.nickname}님의 최후 변론을 듣고 곧 최종 처형 찬반 투표를 진행해요.`}
                </p>
                {accused.id === meId && (
                  <button
                    type="button"
                    className={styles.primaryAction}
                    disabled={busy}
                    onClick={() => playerAct({ action: "mafia-defense-done" })}
                  >
                    변론 마치고 바로 찬반 투표
                  </button>
                )}
              </div>
            )}

            {game.stage === "final-vote" && accused && (
              <div className={styles.actionBox}>
                <div className={styles.accusedBanner}>
                  <strong>
                    <Scale size={16} aria-hidden="true" /> {accused.nickname}님을 탈락시킬까요?
                  </strong>
                  <span>
                    {game.finalVoteCount} / {game.finalExpectedCount}명 투표
                  </span>
                </div>
                {myRoleMeta && game.myAlive && accused.id !== meId ? (
                  <div className={styles.finalVoteRow}>
                    <button
                      type="button"
                      className={`${styles.guiltyBtn} ${game.myFinalVote === true ? styles.votedActive : ""}`}
                      disabled={busy}
                      aria-pressed={game.myFinalVote === true}
                      onClick={() => playerAct({ action: "mafia-final-vote", guilty: true })}
                    >
                      <ThumbsDown size={18} />
                      탈락 찬성
                    </button>
                    <button
                      type="button"
                      className={`${styles.spareBtn} ${game.myFinalVote === false ? styles.votedActive : ""}`}
                      disabled={busy}
                      aria-pressed={game.myFinalVote === false}
                      onClick={() => playerAct({ action: "mafia-final-vote", guilty: false })}
                    >
                      <ThumbsUp size={18} />
                      탈락 반대
                    </button>
                  </div>
                ) : (
                  <p className={styles.waitNote}>
                    {accused.id === meId
                      ? "다른 참가자들이 최종 처형 여부를 투표하고 있어요…"
                      : "생존자들이 최종 찬반 투표를 진행하고 있어요…"}
                  </p>
                )}
              </div>
            )}
          </div>
          {game.stage !== "role-reveal" && privateRole}
        </div>
      )}

      {room.isHost && !isFinished && (
        <details className={styles.hostMenu}>
          <summary>
            진행자 도구 <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className={styles.hostControls}>
            <button
              type="button"
              className={styles.hostBtn}
              disabled={busy}
              onClick={() => hostControl(game.paused ? "resume" : "pause")}
            >
              {game.paused ? <Play size={14} /> : <Pause size={14} />}
              {game.paused ? "타이머 재개" : "일시정지"}
            </button>
            <button
              type="button"
              className={styles.hostBtn}
              disabled={busy}
              onClick={() => hostControl("next")}
            >
              <FastForward size={14} />
              다음 단계로
            </button>
          </div>
        </details>
      )}

      {/* Result Banner + Full Cast Role Reveal + Timeline */}
      {isFinished && (
        <div className={styles.resultBox}>
          <div
            ref={victoryRef}
            className={styles.victoryCard}
            data-winner={game.winner ?? "aborted"}
          >
            <Trophy size={26} aria-hidden="true" />
            <div>
              <h3>{game.announcement}</h3>
              <p>{game.announcementDetail}</p>
            </div>
          </div>

          <div className={styles.castSection}>
            <h4>전원 정체 대공개</h4>
            <ul className={styles.castGrid}>
              {game.players.map((p) => {
                const meta = p.role ? MAFIA_ROLE_META[p.role] : null;
                return (
                  <li key={p.id} className={styles.castItem} data-alive={p.alive}>
                    <span className={styles.castMark} data-tone={meta?.tone} aria-hidden="true">
                      {p.role ? <MafiaRoleMark role={p.role} /> : <UsersRound size={20} />}
                    </span>
                    <div>
                      <strong>
                        {p.nickname}
                        {p.id === meId && <em>나</em>}
                      </strong>
                      <small>
                        {meta?.name ?? "비공개"} ·{" "}
                        {p.alive
                          ? "생존"
                          : `${p.eliminatedDay ?? ""}일차 ${p.eliminatedBy === "mafia" ? "습격 탈락" : "투표 처형"}`}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {game.timeline.length > 0 && (
            <div className={styles.timelineSection}>
              <h4>오늘의 사건 기록</h4>
              <ol className={styles.timeline}>
                {game.timeline.map((item, idx) => (
                  <li key={`${item.day}-${item.phase}-${idx}`} data-tone={item.tone}>
                    <strong>{item.headline}</strong>
                    <span>{item.detail}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Live Roster Status Strip */}
      {!isFinished && (
        <details className={styles.rosterStrip}>
          <summary>
            <UsersRound size={16} aria-hidden="true" /> 생존 현황{" "}
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <ul className={styles.rosterList}>
            {game.players.map((p) => {
              const meta = p.role ? MAFIA_ROLE_META[p.role] : null;
              return (
                <li key={p.id} data-alive={p.alive} data-self={p.id === meId}>
                  <span>
                    {!p.alive && <Skull size={13} aria-hidden="true" />}
                    {p.nickname}
                    {p.id === meId && " (나)"}
                  </span>
                  <small>
                    {p.alive
                      ? !roleHidden && meta && p.id !== meId
                        ? meta.name
                        : "생존"
                      : meta
                        ? `${meta.name} · 탈락`
                        : "탈락"}
                  </small>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <MafiaRoleGuide />
    </section>
  );
}
