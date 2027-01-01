"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ClipboardList,
  Eye,
  Maximize2,
  Minimize2,
  ScanEye,
  Timer,
  Trophy,
  UsersRound,
  X,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  WITNESS_OBSERVE_SECONDS,
  WITNESS_PER_ROUND,
  WITNESS_ROUNDS,
  WITNESS_TOTAL,
  type WitnessView,
} from "@/domain/witness";
import { soundManager } from "@/lib/soundManager";
import { WitnessScene } from "./witness-scene";
import styles from "./witness.module.css";

type Props = {
  game: WitnessView;
  room: GameRoomView;
  busy: boolean;
  onAction: (action: Record<string, unknown>) => Promise<boolean>;
  onRefresh: () => void;
};

function Results({ game, room }: Pick<Props, "game" | "room">) {
  return (
    <section className={styles.results} data-witness-stage="result">
      <h2>
        <Trophy size={22} aria-hidden="true" />
        {game.interrupted ? "게임 중단" : "최종 순위"}
      </h2>
      {game.interrupted ? (
        <p>호스트가 게임을 일찍 마쳐 순위를 정하지 않았어요.</p>
      ) : (
        <>
          <p>정답 수가 같으면 맞힌 문제에 쓴 시간이 짧은 사람이 앞서요.</p>
          <ol className={styles.ranking}>
            {game.standings.map((p) => (
              <li key={p.id} data-self={room.viewer.id === p.id}>
                <b>{p.rank}위</b>
                <strong>
                  {p.nickname}
                  {room.viewer.id === p.id && <small>나</small>}
                </strong>
                <b>
                  {p.correct} / {WITNESS_TOTAL}
                </b>
                <span>{p.correct ? (p.timeMs / 1000).toFixed(3) + "초" : "–"}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {game.review.length > 0 && (
        <details className={styles.review}>
          <summary>
            <ClipboardList size={18} aria-hidden="true" />
            문제와 정답 다시 보기
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          {game.review.map((item, index) => (
            <div key={index}>
              <span>
                장면 {item.round} · {item.correct}명 정답
              </span>
              <p>{item.prompt}</p>
              <strong>{item.answer}</strong>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

// Remount at each server boundary. Repeated snapshots may shorten this window,
// but a delayed response must never restore a hidden scene or reopen a question.
function TimedStage({
  game,
  room,
  busy,
  onAction,
  onRefresh,
  compact,
  onToggle,
}: Props & { compact: boolean; onToggle: () => void }) {
  const { stage, endsAt, serverNow, startsAt, myChoice, question, answer, counts } = game;
  const remaining = Math.max(0, endsAt! - serverNow);
  const [left, setLeft] = useState(remaining);
  const deadline = useRef(Infinity);
  const refresh = useEffectEvent(onRefresh);
  useEffect(() => {
    deadline.current = Math.min(deadline.current, performance.now() + remaining);
    let handle: number;
    const tick = () => {
      const time = Math.max(0, deadline.current - performance.now());
      setLeft(time);
      if (!time) refresh();
      handle = window.setTimeout(tick, time ? Math.min(time, 80) : 1200);
    };
    handle = window.setTimeout(tick, 0);
    return () => window.clearTimeout(handle);
  }, [remaining]);
  const seconds = Math.ceil(left / 1000);
  const member = game.standings.find((p) => p.id === room.viewer.id);
  const reveal = stage === "reveal";
  const locked = myChoice !== null;
  const observation = stage === "observe";
  const ready = stage === "ready";
  const beep = ready ? seconds : 0;
  useEffect(() => {
    if (beep) soundManager.play("countdown_beep");
  }, [beep]);
  useEffect(() => {
    if (stage === "observe") soundManager.play("shutter");
    if (stage === "question" && myChoice !== null) soundManager.play("vote_lock");
    if (stage === "reveal" && myChoice !== null)
      soundManager.play(myChoice === answer ? "correct_chime" : "wrong_buzz");
  }, [stage, myChoice, answer]);

  return (
    <section className={styles.stage} data-witness-stage={stage} data-compact={compact}>
      <div className={styles.head}>
        <span>
          <ScanEye aria-hidden="true" size={19} />
          장면 {game.round} / {WITNESS_ROUNDS}
        </span>
        <strong>{question ? "문제 " + game.turn + " / " + WITNESS_TOTAL : game.title}</strong>
        <b data-urgent={seconds <= 3 && !reveal && !ready}>
          <Timer size={17} aria-hidden="true" />
          {seconds}초
        </b>
        <button type="button" aria-label={compact ? "게임 확대" : "게임 축소"} onClick={onToggle}>
          {compact ? (
            <Maximize2 aria-hidden="true" size={17} />
          ) : (
            <Minimize2 aria-hidden="true" size={17} />
          )}
        </button>
      </div>
      <div className={styles.track} aria-hidden="true">
        <div style={{ transform: "scaleX(" + left / (endsAt! - startsAt) + ")" }} />
      </div>

      {ready && (
        <div className={styles.ready}>
          <b key={seconds}>{seconds || "!"}</b>
          <div>
            <h2>{WITNESS_OBSERVE_SECONDS}초 동안 기억하세요</h2>
            <p>그림이 사라지면 {WITNESS_PER_ROUND}문제가 나와요.</p>
          </div>
        </div>
      )}
      {observation && (
        <div className={styles.observation}>
          {left > 0 && game.scene ? (
            <div data-witness-scene="" className={styles.scene}>
              <WitnessScene scene={game.scene} label={game.description ?? undefined} />
            </div>
          ) : (
            <p role="status">그림을 가렸어요. 곧 문제가 나와요.</p>
          )}
          <div className={styles.hint}>
            <Eye size={18} aria-hidden="true" />
            색깔과 위치, 개수를 잘 살펴보세요.
          </div>
        </div>
      )}
      {question && (
        <div className={styles.quiz}>
          <h2 aria-live="polite">{question.prompt}</h2>
          <div className={styles.choices}>
            {question.options.map((choice, i) => {
              const chosen = myChoice === i;
              const correct = answer === i;
              return (
                <button
                  type="button"
                  key={i}
                  data-witness-choice={i}
                  data-selected={chosen}
                  data-correct={correct}
                  aria-pressed={chosen}
                  disabled={reveal || !member || locked || busy || !left}
                  onClick={() =>
                    void onAction({
                      action: "witness-answer",
                      runId: game.runId,
                      turn: game.turn,
                      choice: i,
                    })
                  }
                >
                  <b>
                    {correct ? (
                      <Check size={17} aria-hidden="true" />
                    ) : chosen && reveal ? (
                      <X size={17} aria-hidden="true" />
                    ) : (
                      "ABCD"[i]
                    )}
                  </b>
                  <strong>{choice}</strong>
                  {counts && (
                    <small>
                      {correct ? "정답 · " : chosen ? "내 답 · " : ""}
                      {counts[i]}명
                    </small>
                  )}
                </button>
              );
            })}
          </div>
          <div className={styles.status}>
            <strong role="status">
              {reveal
                ? !member
                  ? "정답 공개"
                  : !locked
                    ? "시간 초과"
                    : myChoice === answer
                      ? "정답이에요!"
                      : "아쉬워요, 오답이에요"
                : !member
                  ? "관전 중"
                  : locked
                    ? "제출 완료"
                    : !left
                      ? "답변 마감"
                      : "답을 하나 고르세요"}
            </strong>
            <span>
              <UsersRound size={16} aria-hidden="true" />
              {game.submitted} / {game.standings.length}명 제출
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

export function WitnessStage(props: Props) {
  const [compact, setCompact] = useState(false);
  const { game } = props;
  if (game.stage === "lobby") return null;
  if (game.stage === "result") return <Results game={game} room={props.room} />;
  return (
    <TimedStage
      key={game.startsAt}
      {...props}
      compact={compact}
      onToggle={() => setCompact((value) => !value)}
    />
  );
}
