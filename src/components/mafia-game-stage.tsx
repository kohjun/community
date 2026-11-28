"use client";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock3,
  Eye,
  EyeOff,
  FastForward,
  Moon,
  Pause,
  Play,
  Shield,
  Skull,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Vote,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import { MAFIA_ROLE_META, type MafiaView } from "@/domain/mafia-game";
import styles from "./mafia-game-stage.module.css";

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
  const [roleHidden, setRoleHidden] = useState(false);
  const refresh = useRef(onRefresh);
  const refreshedAt = useRef<number | null>(null);
  refresh.current = onRefresh;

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

  const fellowMafiaNames = game.fellowMafiaIds
    .filter((id) => id !== meId)
    .map((id) => game.players.find((p) => p.id === id)?.nickname ?? "동료");

  return (
    <section
      className={`${styles.stage} ${isNightTheme ? styles.nightTheme : styles.dayTheme}`}
      aria-label="자동 사회자 마피아 게임 화면"
    >
      {/* Top Narrator & Countdown Banner */}
      <header className={styles.banner}>
        <div className={styles.bannerTop}>
          <span className={styles.phaseBadge}>
            {isNightTheme ? <Moon size={14} /> : <Sun size={14} />}
            {stageLabel[game.stage]}
          </span>
          <span className={styles.aliveBadge}>
            생존 {game.aliveCount} / {game.players.length}명
          </span>
          {!isFinished && (game.endsAt !== null || game.paused) && (
            <span className={styles.timerBadge} data-urgent={!game.paused && seconds <= 5}>
              <Clock3 size={14} />
              {game.paused ? "일시정지" : `${seconds}초`}
            </span>
          )}
        </div>
        <h2 className={styles.announcement}>{game.announcement}</h2>
        <p className={styles.announcementDetail}>{game.announcementDetail}</p>

        {room.isHost && !isFinished && (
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
        )}
      </header>

      {/* Private Secret Role Card (Tap-to-hide for offline privacy) */}
      {myRoleMeta && (
        <div className={styles.roleCard} data-tone={roleHidden ? "hidden" : myRoleMeta.tone}>
          <div className={styles.roleTop}>
            <span className={styles.roleLabel}>
              내 비밀 역할 {!game.myAlive && "· 탈락 (관전 중)"}
            </span>
            <button
              type="button"
              className={styles.privacyBtn}
              onClick={() => setRoleHidden((v) => !v)}
            >
              {roleHidden ? <Eye size={14} /> : <EyeOff size={14} />}
              {roleHidden ? "역할 보기" : "화면 가리기"}
            </button>
          </div>
          {roleHidden ? (
            <p className={styles.roleHiddenHint}>
              옆 사람이 보지 못하게 역할이 가려져 있어요. 다시 보려면 ‘역할 보기’를 누르세요.
            </p>
          ) : (
            <>
              <div className={styles.roleIdentity}>
                <span className={styles.roleEmoji} aria-hidden="true">
                  {myRoleMeta.emoji}
                </span>
                <div>
                  <strong>{myRoleMeta.name}</strong>
                  <small>{myRoleMeta.headline}</small>
                </div>
              </div>
              <p className={styles.roleMission}>{myRoleMeta.mission}</p>
              {game.myRole === "mafia" && fellowMafiaNames.length > 0 && (
                <p className={styles.teamNote}>
                  🕶️ 동료 마피아: <strong>{fellowMafiaNames.join(", ")}</strong>
                </p>
              )}
              {game.myRole === "police" && game.policeLogs.length > 0 && (
                <div className={styles.policeLogs}>
                  <strong>🕵️ 내 조사 기록</strong>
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
            </>
          )}
        </div>
      )}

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
            <p className={styles.waitNote}>진행자 관전 화면이에요. 밤이 지나길 기다리고 있어요.</p>
          ) : !game.myAlive ? (
            <p className={styles.waitNote}>탈락한 상태예요. 조용히 밤의 결과를 지켜봐주세요.</p>
          ) : game.myRole === "mafia" || game.myRole === "police" || game.myRole === "doctor" ? (
            <>
              <p className={styles.prompt}>{myRoleMeta.nightPrompt}</p>
              <div className={styles.targetGrid}>
                {alivePlayers.map((p) => {
                  const isSelf = p.id === meId;
                  const isFellowMafia =
                    game.myRole === "mafia" && game.fellowMafiaIds.includes(p.id);
                  const blockedDoctor = game.myRole === "doctor" && game.lastDoctorTarget === p.id;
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
                      onClick={() => playerAct({ action: "mafia-night", targetId: p.id })}
                    >
                      <strong>
                        {p.nickname}
                        {isSelf && " (나)"}
                      </strong>
                      {isFellowMafia && <small>동료 마피아</small>}
                      {blockedDoctor && <small>연속 보호 불가</small>}
                      {selected && <small>선택 완료</small>}
                      {mafiaPickers.length > 0 && (
                        <span className={styles.mafiaTag}>지목: {mafiaPickers.join(", ")}</span>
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
                {game.myAcked ? "밤 확인 완료 · 아침을 기다려요" : "밤 확인 완료 (주변 살피기)"}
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
                        onClick={() => playerAct({ action: "mafia-vote", targetId: p.id })}
                      >
                        <strong>{p.nickname}</strong>
                        {selected && <small>지목함</small>}
                      </button>
                    );
                  })}
              </div>
              <button
                type="button"
                className={`${styles.abstainBtn} ${game.myDayVote === null ? styles.targetSelected : ""}`}
                disabled={busy}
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
            <strong>🎤 피고인: {accused.nickname}</strong>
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
            <strong>⚖️ {accused.nickname}님을 처형할까요?</strong>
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
                onClick={() => playerAct({ action: "mafia-final-vote", guilty: true })}
              >
                <ThumbsDown size={18} />
                처형 찬성
              </button>
              <button
                type="button"
                className={`${styles.spareBtn} ${game.myFinalVote === false ? styles.votedActive : ""}`}
                disabled={busy}
                onClick={() => playerAct({ action: "mafia-final-vote", guilty: false })}
              >
                <ThumbsUp size={18} />
                살리기 반대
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

      {/* Result Banner + Full Cast Role Reveal + Timeline */}
      {isFinished && (
        <div className={styles.resultBox}>
          <div className={styles.victoryCard} data-winner={game.winner ?? "aborted"}>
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
                    <span className={styles.castEmoji}>{meta?.emoji ?? "🎭"}</span>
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
        <div className={styles.rosterStrip}>
          <h4>참가자 생존 현황</h4>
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
                      ? meta && p.id !== meId
                        ? `${meta.emoji} ${meta.name}`
                        : "생존"
                      : meta
                        ? `${meta.emoji} ${meta.name} · 탈락`
                        : "탈락"}
                  </small>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
