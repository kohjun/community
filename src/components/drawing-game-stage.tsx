"use client";
import { useEffect, useEffectEvent, useRef, useState, useId } from "react";
import { Dices, Hourglass, Send, ThumbsUp } from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  DRAWING_MODES,
  DRAWING_GUESS_LIMIT,
  DRAWING_GUESS_INTERVAL_MS,
  type DrawingChain,
  type DrawingView,
} from "@/domain/creative-games";
import { uploadGameMedia } from "@/lib/game-media-client";
import { isTopScorer, juice } from "@/lib/juiceHelper";
import { soundManager } from "@/lib/soundManager";
import { useEdge, useGameAudio } from "@/lib/useGameAudio";
import { GameCanvas, type CanvasHandle } from "./game-canvas";
import { GameStageIcon, type GameIconName } from "./game-ui-icons";
import {
  CreativeClock,
  CreativeControls,
  CreativeScores,
  CreativeWinners,
  type CreativeAction,
} from "./creative-game-common";
import styles from "./creative-games.module.css";

const DRAWING_MODE_ICONS: Record<string, GameIconName> = {
  live: "palette",
  mix: "shuffle",
  relay: "scroll",
};

const PROMPT_IDEAS = [
  "떡볶이를 먹는 펭귄",
  "노래방에서 탬버린을 흔드는 고양이",
  "단체 사진에서 혼자 눈을 감은 토끼",
  "지하철에서 졸다가 내릴 역을 지나친 곰",
  "비 오는 날 우산을 뒤집어 쓴 강아지",
  "케이크 위에서 서핑하는 햄스터",
];

/** What the viewer should do right now, shown as the big card at the top. */
type Task = { icon: GameIconName; title: string; detail: string; tone: "act" | "wait" | "watch" };

function DrawingGuesses({
  game,
  busy,
  submit,
}: {
  game: DrawingView;
  busy: boolean;
  submit: (guess: string) => Promise<boolean>;
}) {
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [cooldown, setCooldown] = useState(false);
  const lastAt = game.guesses.at(-1)?.receivedAt;
  const remaining = DRAWING_GUESS_LIMIT - game.guesses.length;
  const hints = game.canGuess && game.settings.mode === "live" && !!game.settings.hints;
  useEffect(() => {
    const delay = lastAt === undefined ? 0 : lastAt + DRAWING_GUESS_INTERVAL_MS - game.serverNow;
    setCooldown(delay > 0);
    if (delay <= 0) return;
    const timer = setTimeout(() => setCooldown(false), delay);
    return () => clearTimeout(timer);
  }, [lastAt, game.serverNow]);

  return (
    <div className={styles.dgAnswers}>
      {hints && (
        <div className={styles.dgHint} id={`${uid}-hint`} role="status">
          <GameStageIcon name={game.hint ? "sparkles" : "lock"} size={16} />
          {game.hint ? (
            <>
              <strong>{game.hint.length}글자</strong>
              {game.hint.initials ? (
                <span>
                  초성 <b>{game.hint.initials}</b>
                </span>
              ) : game.nextHintAt !== null ? (
                <span>다음 힌트는 초성이에요</span>
              ) : null}
            </>
          ) : (
            <span>잠시 후 글자 수가 공개돼요</span>
          )}
        </div>
      )}
      {game.canGuess && remaining > 0 && (
        <form
          method="post"
          aria-label="그림 정답 제출"
          className={`${styles.dgDock} ${styles.dgGuessBar}`}
          onSubmit={async (event) => {
            event.preventDefault();
            if (!draft.trim() || busy || game.paused || cooldown) return;
            input.current?.focus({ preventScroll: true });
            setDraft("");
            if (!(await submit(draft.trim()))) setDraft((next) => next || draft);
          }}
        >
          <label className={styles.hiddenLabel} htmlFor={`${uid}-answer`}>
            그림 정답
          </label>
          <input
            ref={input}
            id={`${uid}-answer`}
            aria-describedby={hints ? `${uid}-hint` : undefined}
            name="guess"
            pattern={".*\\S.*"}
            enterKeyHint="send"
            required
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={100}
            placeholder="정답은?"
            autoComplete="off"
          />
          <button
            type="submit"
            className={styles.button}
            disabled={busy || game.paused || cooldown || !draft.trim()}
          >
            맞히기
          </button>
        </form>
      )}
      <div className={styles.dgAttempts}>
        <strong>내가 낸 답</strong>
        <span>
          {!game.canGuess
            ? "제출 마감"
            : remaining > 0
              ? `${remaining}회 남음`
              : "기회를 모두 썼어요"}
        </span>
      </div>
      <ul className={styles.dgGuesses} aria-label="내가 낸 답" aria-live="polite">
        {[...game.guesses].reverse().map((g) => (
          <li key={g.id} data-accepted={g.accepted} data-near={g.near}>
            <GameStageIcon name={g.accepted ? "check" : g.near ? "target" : "message"} size={14} />
            <span>{g.text}</span>
            <small>
              {g.accepted
                ? "정답 인정!"
                : g.near
                  ? "한 글자 차이"
                  : game.canGuess && remaining
                    ? "다시 도전"
                    : "판정 중"}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Which of the mode's steps is happening (for the step bar), or -1 when none applies. */
function stepIndex(game: DrawingView, drawingNow: boolean) {
  const { mode } = game.settings;
  if (mode === "live")
    return game.stage === "review" ? 2 : drawingNow || game.stage === "choose" ? 0 : 1;
  switch (game.stage) {
    case "prompt":
      return 0;
    case "draw":
      return 1;
    case "interpret":
      return 2;
    case "live":
    case "judging":
    case "gallery":
      return 3;
    case "review":
    case "voting":
      return 4;
    default:
      return -1;
  }
}

export function DrawingGameStage({
  room,
  busy,
  onAction,
  onRefresh,
}: {
  room: GameRoomView;
  busy: boolean;
  onAction: CreativeAction;
  onRefresh: () => void;
}) {
  const game = room.drawing!,
    self = room.viewer.id,
    mode = DRAWING_MODES[game.settings.mode],
    canvas = useRef<CanvasHandle>(null),
    [text, setText] = useState(""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    setText("");
    setError("");
  }, [game.phaseId]);
  // A quiet room may have no new events between hint thresholds. The server alone
  // decides which letters may be revealed, even after a pause or a reconnect.
  const refreshHint = useEffectEvent(onRefresh);
  useEffect(() => {
    if (game.nextHintAt == null || game.paused || !game.canGuess) return;
    const delay = Math.max(0, game.nextHintAt - game.serverNow) + 100;
    const timer = setTimeout(() => refreshHint(), delay);
    const retry = setTimeout(() => refreshHint(), delay + 2000);
    return () => {
      clearTimeout(timer);
      clearTimeout(retry);
    };
  }, [game.nextHintAt, game.serverNow, game.paused, game.canGuess]);
  const src = (id: string) => `/api/games/${room.id}/media/${id}${room.isHost ? "?host=1" : ""}`;
  const act = (action: Record<string, unknown>) =>
    onAction({ ...action, runId: game.runId, phaseId: game.phaseId });
  const name = (id: string | null) => game.roster.find((p) => p.id === id)?.nickname ?? "참가자";
  // "지연님" / "나": labels put particles only after these, never after a raw nickname.
  const who = (id: string | null) => (id === self ? "나" : `${name(id)}님`);
  async function submitImage() {
    if (saving || busy) return;
    setSaving(true);
    setError("");
    try {
      const image = await canvas.current?.image();
      if (!image) throw new Error("그림판을 확인해주세요.");
      const asset = await uploadGameMedia(room.id, room.isHost, image, "drawing", game.phaseId);
      await act({ action: "drawing-image", assetId: asset.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : "그림을 전달하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  const finished = ["result", "aborted"].includes(game.stage),
    submitPhase = ["prompt", "draw", "interpret"].includes(game.stage),
    writing = (game.stage === "prompt" || game.stage === "interpret") && !!game.assignment,
    drawingNow = (game.stage === "draw" || game.stage === "live") && !!game.assignment,
    liveTurn = game.stage === "live" || game.stage === "judging",
    watchingLive = liveTurn && !drawingNow,
    choosing = game.stage === "choose",
    myTurnToChoose = choosing && game.wordChoices.length > 0,
    scored = game.settings.scored && game.settings.mode !== "relay",
    artist = who(game.artistId),
    accepted = game.guesses.some((g) => g.playerId === self && g.accepted);

  const choiceTask: Task = myTurnToChoose
    ? {
        icon: "palette",
        title: "그릴 단어를 골라주세요",
        detail: "나에게만 보여요. 시간이 지나면 첫 번째 단어로 시작해요.",
        tone: "act",
      }
    : {
        icon: "hourglass",
        title: `${artist}이 제시어를 고르고 있어요`,
        detail: "단어를 고르면 바로 그림이 보여요. 떠오르는 답을 입력해 보세요.",
        tone: "wait",
      };

  const task: Task = finished
    ? {
        icon: "flag",
        title: "게임 끝!",
        detail: scored
          ? "최종 점수와 우리가 만든 그림을 함께 봐요."
          : "완성된 이야기를 함께 감상해요.",
        tone: "watch",
      }
    : game.paused
      ? {
          icon: "pause",
          title: "잠깐 쉬는 중",
          detail: "진행자가 다시 시작하면 이어서 해요.",
          tone: "wait",
        }
      : choosing
        ? choiceTask
        : game.stage === "prompt"
          ? game.submitted
            ? {
                icon: "check",
                title: "문장을 넘겼어요",
                detail: "모두 쓰면 그리기로 넘어가요.",
                tone: "wait",
              }
            : {
                icon: "draw",
                title: "다른 사람이 그릴 문장을 써주세요",
                detail: "그리기 애매하고 엉뚱할수록 결과가 웃겨요.",
                tone: "act",
              }
          : game.stage === "draw"
            ? game.submitted
              ? {
                  icon: "check",
                  title: "그림을 넘겼어요",
                  detail: "다음 사람은 이 그림만 보고 무슨 장면인지 맞혀 써요.",
                  tone: "wait",
                }
              : {
                  icon: "palette",
                  title: "이 문장을 그림으로 그려주세요",
                  detail: "글자나 숫자는 쓰지 말고 그림으로만! 다음 사람은 그림만 봐요.",
                  tone: "act",
                }
            : game.stage === "interpret"
              ? game.submitted
                ? {
                    icon: "check",
                    title: "문장을 넘겼어요",
                    detail: "모두 쓰면 다 같이 볼 차례예요.",
                    tone: "wait",
                  }
                : {
                    icon: "search",
                    title: "이 그림은 무슨 장면일까요?",
                    detail: "그림만 보고 떠오르는 장면을 한 문장으로 써주세요.",
                    tone: "act",
                  }
              : game.stage === "live"
                ? game.assignment
                  ? {
                      icon: "palette",
                      title: "모두가 맞히도록 그려주세요",
                      detail: `글자나 숫자 없이 그림으로 표현해요.${scored ? " 정답이 나오면 나도 1점!" : ""}`,
                      tone: "act",
                    }
                  : game.canJudge
                    ? {
                        icon: "scale",
                        title: "비슷한 답을 인정해주세요",
                        detail:
                          "정답은 내가 쓴 문장이에요. 같은 뜻의 답이 오면 ‘정답 인정’을 눌러요.",
                        tone: "act",
                      }
                    : game.canGuess
                      ? {
                          icon: "help",
                          title: "무엇을 그리는지 맞혀보세요",
                          detail: `${scored ? "먼저 맞히면 2점! " : ""}맞히는 동안 다른 참가자의 답은 보이지 않아요.`,
                          tone: "act",
                        }
                      : {
                          icon: "eye",
                          title: "그림을 지켜봐요",
                          detail: "이번 그림은 지켜보기만 해요. 다음 차례를 기다려요.",
                          tone: "watch",
                        }
                : game.stage === "judging"
                  ? game.canJudge
                    ? {
                        icon: "scale",
                        title: "마지막으로 답을 확인해주세요",
                        detail: "새 답은 마감됐어요. 같은 뜻의 답이 있으면 인정해주세요.",
                        tone: "act",
                      }
                    : {
                        icon: accepted ? "check" : "hourglass",
                        title: accepted ? "내 답이 인정됐어요!" : "정답 확인 중",
                        detail: "같은 뜻의 답을 확인한 뒤 가장 먼저 맞힌 사람을 공개해요.",
                        tone: "wait",
                      }
                  : game.stage === "voting"
                    ? game.myVote
                      ? {
                          icon: "check",
                          title: "투표했어요",
                          detail: "모두 투표하면 결과가 나와요.",
                          tone: "wait",
                        }
                      : {
                          icon: "vote",
                          title: "가장 웃긴 이야기에 한 표!",
                          detail: "내 이야기를 뺀 나머지 중에서 골라주세요.",
                          tone: "act",
                        }
                    : {
                        icon: "eye",
                        title: game.settings.mode === "live" ? "정답 공개!" : "이렇게 바뀌었어요!",
                        detail:
                          game.settings.mode === "live"
                            ? "누가 맞혔는지 확인하고 다음 차례로 넘어가요."
                            : "처음 문장부터 마지막 그림까지 어떻게 달라졌는지 함께 봐요.",
                        tone: "watch",
                      };

  // In live mode the task itself announces the phase without covering the word.
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (announced.current === null) {
      announced.current = game.phaseId;
      return;
    }
    if (announced.current === game.phaseId) return;
    announced.current = game.phaseId;
    if (game.settings.mode === "live") return;
    setToast({ id: game.phaseId, text: task.title });
    // `task` follows from the same phase, so the phase id alone decides when to announce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phaseId, game.settings.mode]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2_600);
    return () => clearTimeout(timer);
  }, [toast]);

  // ── Sound & juice: playful quiz feedback. Nothing ever shakes (the canvas maps pointer coords).
  const taskRef = useRef<HTMLDivElement | null>(null);
  useGameAudio("drawing", { active: !finished && game.stage !== "lobby" });
  useEdge(game.phaseId, () => juice.sig("page_turn", { pop: taskRef.current, gameId: "drawing" }));
  useEdge(drawingNow && !game.submitted && !game.paused, (next, prev) => {
    if (next && !prev)
      juice.sig("scribble", { pop: taskRef.current, haptic: 12, gameId: "drawing" });
  });
  useEdge(`${game.phaseId}:${game.submitted}`, (next, prev) => {
    if (next.split(":")[0] === prev.split(":")[0] && game.submitted)
      juice.morph({ gameId: "drawing" });
  });
  // A correct answer changes the phase immediately. Keep feedback tied to the turn.
  useEdge(liveTurn && accepted, (next) => {
    if (next) juice.correct({ origin: taskRef.current, gameId: "drawing" });
  });
  useEdge(game.canJudge ? game.guesses.filter((g) => g.accepted).length : 0, (next, prev) => {
    if (next > prev) juice.lock({ gameId: "drawing" });
  });
  useEdge(game.myVote ?? null, (next, prev) => {
    if (next && !prev) juice.lock({ gameId: "drawing" });
  });
  useEdge(
    game.revealed.map((c) => `${c.id}:${c.winner ?? ""}:${c.skipped ? 1 : 0}`).join("|"),
    () => {
      const latest = game.revealed.at(-1);
      if (!latest) return;
      if (latest.winner === self) juice.combo(3, { gameId: "drawing" });
      else if (latest.winner)
        soundManager.play("correct_chime", { intensity: 0.4, gameId: "drawing" });
      else if (!latest.skipped && game.settings.mode !== "relay")
        juice.wrong({ intensity: 0.45, gameId: "drawing" });
      else juice.flip({ gameId: "drawing" });
    },
  );
  useEdge(game.stage, (next) => {
    if (next === "result")
      juice.finish(scored && isTopScorer(game.roster, self), { gameId: "drawing" });
  });

  const current = stepIndex(game, drawingNow);
  const progressLabel = [
    game.settings.sets > 1 ? `${game.set}/${game.settings.sets}바퀴` : null,
    ["choose", "live", "judging", "review", "gallery"].includes(game.stage)
      ? `${game.settings.mode === "live" ? "차례" : "이야기"} ${Math.min(game.index + 1, game.roster.length)}/${game.roster.length}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function storyCard(c: DrawingChain) {
    const live = game.settings.mode === "live";
    const steps: { label: string; text?: string | null; image?: string | null }[] = [
      { label: `처음 문장 · ${who(c.author)}`, text: c.prompt ?? "문장을 쓰지 못했어요" },
      ...(c.image ? [{ label: `그림 · ${who(c.painter)}`, image: c.image }] : []),
      {
        label: `그림 보고 쓴 문장 · ${who(c.interpreter)}`,
        text: c.interpretation ?? "문장을 쓰지 못했어요",
      },
      ...(c.finalImage
        ? [{ label: `마지막 그림 · ${who(c.finalPainter)}`, image: c.finalImage }]
        : []),
    ];
    return (
      <article key={c.id} className={styles.story}>
        <header>
          <strong>
            {live ? `“${c.prompt}” · ${who(c.finalPainter)}의 그림` : `${who(c.author)}의 이야기`}
          </strong>
          {c.winner ? (
            <span data-tone="win">
              <GameStageIcon name="award" size={13} />{" "}
              {c.winner === self ? "내가 맞혔어요!" : `${who(c.winner)} 정답!`}
            </span>
          ) : !c.skipped && game.settings.mode !== "relay" && game.stage !== "voting" ? (
            <span data-tone="miss">아무도 못 맞혔어요</span>
          ) : null}
        </header>
        {live && scored && c.winner && (
          <div className={styles.dgPoints}>
            <span>
              정답 · {who(c.winner)} <b>+2점</b>
            </span>
            <span>
              그림 · {who(c.finalPainter)} <b>+1점</b>
            </span>
          </div>
        )}
        {live ? (
          c.finalImage ? (
            <img
              className={styles.dgArtwork}
              src={src(c.finalImage)}
              alt={`${who(c.finalPainter)}의 그림 · ${c.prompt}`}
              loading="lazy"
            />
          ) : (
            <p className={styles.muted}>저장된 그림이 없어요.</p>
          )
        ) : (
          <ol>
            {steps.map((step, index) => (
              <li key={step.label}>
                <b>{index + 1}</b>
                <div>
                  <small>{step.label}</small>
                  {step.image ? (
                    <img src={src(step.image)} alt={step.label} loading="lazy" />
                  ) : (
                    <p>“{step.text}”</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        {c.skipped && <p className={styles.muted}>재료가 부족해 이번 맞히기는 건너뛰었어요.</p>}
        {game.stage === "voting" && c.author !== self && (
          <button
            className={game.myVote === c.id ? styles.button : styles.secondary}
            disabled={busy || !!game.myVote}
            onClick={() => void act({ action: "drawing-vote", chainId: c.id })}
          >
            <ThumbsUp size={15} aria-hidden="true" />
            {game.myVote === c.id ? "내가 고른 이야기" : "이 이야기에 한 표"}
          </button>
        )}
        {(game.stage === "voting" || finished) && game.settings.mode === "relay" && (
          <small className={styles.storyVotes}>{game.voteCounts[c.id] ?? 0}표</small>
        )}
      </article>
    );
  }

  return (
    <section className={styles.stage} aria-label="낙서톡 게임">
      {toast && (
        <div key={toast.id} className={styles.dgToast} role="status">
          {toast.text}
        </div>
      )}

      <header className={styles.dgTop}>
        <span className={styles.dgMode}>
          <GameStageIcon name={DRAWING_MODE_ICONS[game.settings.mode] ?? "palette"} size={14} />
          {mode.title}
        </span>
        {progressLabel && <span className={styles.dgRound}>{progressLabel}</span>}
        {submitPhase && game.expected > 0 && (
          <span className={styles.dgRound} aria-label="제출 현황">
            <GameStageIcon name="check" size={12} /> {Math.min(game.submittedCount, game.expected)}/
            {game.expected}명
          </span>
        )}
        <CreativeClock
          endsAt={game.endsAt}
          serverNow={game.serverNow}
          paused={game.paused}
          onExpired={onRefresh}
          countdownCue={{ gameId: "drawing" }}
        />
      </header>

      {!finished && current >= 0 && (
        <ol className={styles.dgSteps} aria-label="진행 단계">
          {mode.steps.map((step, index) => (
            <li
              key={step.title}
              data-state={index < current ? "done" : index === current ? "now" : "next"}
              aria-current={index === current ? "step" : undefined}
            >
              <span>{index < current ? <GameStageIcon name="check" size={13} /> : index + 1}</span>
              <small>{step.title}</small>
            </li>
          ))}
        </ol>
      )}

      <div
        ref={taskRef}
        className={styles.dgTask}
        role={game.settings.mode === "live" ? "status" : undefined}
        data-tone={task.tone}
        data-prompt={drawingNow && !game.submitted && !game.paused}
        data-compact-mobile={drawingNow || watchingLive ? "true" : undefined}
      >
        <span className={styles.dgTaskIcon} aria-hidden="true">
          <GameStageIcon name={task.icon} size={22} />
        </span>
        {drawingNow && !game.submitted && !game.paused && game.assignment ? (
          <div>
            <small>
              {game.stage === "live" ? "정답 · 모두가 맞히게 그려요" : "이 문장을 그려요"}
            </small>
            <strong>{game.assignment.prompt}</strong>
            <p>{task.detail}</p>
          </div>
        ) : (
          <div>
            <small>
              {task.tone === "act" ? "내 할 일" : task.tone === "wait" ? "기다리는 중" : "지금은"}
            </small>
            <strong>{task.title}</strong>
            <p>{task.detail}</p>
          </div>
        )}
      </div>

      {myTurnToChoose && !game.paused && (
        <div className={styles.dgChoices} role="group" aria-label="제시어 선택">
          {game.wordChoices.map((word, choice) => (
            <button
              type="button"
              key={word}
              disabled={busy}
              onClick={() => void act({ action: "drawing-choose", choice })}
            >
              <span aria-hidden="true">{choice + 1}</span>
              {word}
            </button>
          ))}
        </div>
      )}

      {game.submitted && submitPhase && (
        <div className={styles.dgWait} role="status">
          <Hourglass size={22} aria-hidden="true" />
          <div>
            <span>잘 넘겼어요! 모두 마치면 자동으로 다음 단계로 넘어가요.</span>
            <progress
              aria-label="제출 현황"
              value={Math.min(game.submittedCount, game.expected)}
              max={game.expected}
            />
          </div>
        </div>
      )}

      {writing && !game.submitted && game.assignment && (
        <form
          method="post"
          aria-label="낙서톡 문장 전달"
          className={styles.dgWrite}
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void act({ action: "drawing-text", text: text.trim() });
          }}
        >
          {game.stage === "interpret" &&
            (game.assignment.image ? (
              <div className={styles.dgPicture}>
                <img src={src(game.assignment.image)} alt="내게 온 그림" />
              </div>
            ) : (
              <p className={styles.empty}>
                앞 사람이 그림을 남기지 못했어요. 떠오르는 짧은 문장을 적어도 좋아요.
              </p>
            ))}
          <label className={styles.dgField}>
            <span>{game.stage === "prompt" ? "내 문장" : "이 그림은…"}</span>
            <input
              name="text"
              pattern={".*\\S.*"}
              enterKeyHint="send"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={100}
              required
              autoComplete="off"
              placeholder={
                game.stage === "prompt" ? "예: 떡볶이를 먹는 펭귄" : "예: 치킨을 들고 있는 오리"
              }
            />
          </label>
          <div className={styles.dgFieldMeta}>
            {game.stage === "prompt" ? (
              <button
                type="button"
                className={styles.dgIdea}
                onClick={() =>
                  setText(
                    PROMPT_IDEAS.filter((idea) => idea !== text)[
                      Math.floor(Math.random() * (PROMPT_IDEAS.length - 1))
                    ]!,
                  )
                }
              >
                <Dices size={15} aria-hidden="true" /> 아이디어 받기
              </button>
            ) : (
              <span />
            )}
            <small>{text.length}/100</small>
          </div>
          <div className={styles.dgDock}>
            <button className={styles.button} disabled={busy || game.paused || !text.trim()}>
              <Send size={16} aria-hidden="true" /> 문장 넘기기
            </button>
          </div>
        </form>
      )}

      {game.stage === "draw" && !game.submitted && game.assignment && (
        <>
          <GameCanvas
            key={game.assignment.canvasId}
            ref={canvas}
            roomId={room.id}
            host={room.isHost}
            phaseId={game.phaseId}
            canvasId={game.assignment.canvasId}
            editable={!game.paused}
          />
          <div className={styles.dgDock}>
            <button
              className={styles.button}
              disabled={busy || saving || game.paused}
              onClick={() => void submitImage()}
            >
              {saving ? "그림을 넘기고 있어요…" : "그림 완성! 다음 사람에게 넘기기"}
            </button>
          </div>
        </>
      )}

      {liveTurn && game.liveCanvasId && (
        <div className={styles.dgPlay}>
          <div className={styles.dgBoard}>
            {watchingLive && (
              <p className={styles.dgCanvasLabel}>
                <GameStageIcon name="draw" size={15} /> {artist}의 그림
                {game.stage === "live" && <em>실시간</em>}
              </p>
            )}
            <GameCanvas
              key={game.liveCanvasId}
              roomId={room.id}
              host={room.isHost}
              phaseId={game.phaseId}
              canvasId={game.liveCanvasId}
              editable={drawingNow && !game.paused}
            />
          </div>
          <div className={styles.dgSide}>
            {game.canJudge ? (
              <section className={styles.dgJudge} aria-label="들어온 답 확인">
                <header>
                  <strong>들어온 답 · {game.guesses.length}개</strong>
                  <small>
                    {game.assignment?.prompt && game.stage === "judging" && (
                      <>정답은 ‘{game.assignment.prompt}’입니다. </>
                    )}
                    같은 뜻이면 인정해주세요.{scored && " 첫 정답은 2점!"}
                  </small>
                </header>
                {game.guesses.length ? (
                  <ul>
                    {game.guesses.map((g) => (
                      <li key={g.id} data-accepted={g.accepted}>
                        <div>
                          <strong>{g.text}</strong>
                          <small>{name(g.playerId)}</small>
                        </div>
                        <button
                          className={g.accepted ? styles.button : styles.secondary}
                          disabled={busy || g.accepted || game.paused}
                          aria-label={`${name(g.playerId)}의 답 ‘${g.text}’ ${g.accepted ? "인정됨" : "정답 인정"}`}
                          onClick={() => void act({ action: "drawing-judge", guessId: g.id })}
                        >
                          {g.accepted ? (
                            <>
                              <GameStageIcon name="check" size={14} /> 인정됨
                            </>
                          ) : (
                            "정답 인정"
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.muted}>
                    {game.stage === "live" ? "제출한 답이 여기에 표시돼요." : "들어온 답이 없어요."}
                  </p>
                )}
              </section>
            ) : game.canGuess || game.guesses.length > 0 ? (
              <DrawingGuesses
                key={game.liveCanvasId}
                game={game}
                busy={busy}
                submit={(guess) => act({ action: "drawing-guess", text: guess })}
              />
            ) : null}
            {scored && <CreativeScores players={game.roster} self={self} />}
          </div>
        </div>
      )}

      {finished &&
        (scored ? (
          <CreativeWinners players={game.roster} />
        ) : (
          <div className={styles.finish}>
            <h3>우리의 그림이 이야기가 됐어요</h3>
            <p className={styles.muted}>완성된 이야기를 함께 감상해요.</p>
          </div>
        ))}
      {scored && (finished || choosing || game.stage === "review") && (
        <CreativeScores players={game.roster} self={self} />
      )}
      {game.stage === "review" && game.settings.mode === "live" && game.revealed.length > 0 ? (
        <>
          {storyCard(game.revealed.at(-1)!)}
          {game.revealed.length > 1 && (
            <details className={styles.dgEarlier} key={game.phaseId}>
              <summary>앞선 그림 {game.revealed.length - 1}개 보기</summary>
              <div className={styles.storyList}>{game.revealed.slice(0, -1).map(storyCard)}</div>
            </details>
          )}
        </>
      ) : (
        game.revealed.length > 0 && (
          <div
            className={styles.storyList}
            data-gallery={finished && game.settings.mode === "live"}
          >
            {game.revealed.filter((c) => game.settings.mode !== "live" || c.prompt).map(storyCard)}
          </div>
        )
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <CreativeControls
        room={room}
        phaseId={game.phaseId}
        paused={game.paused}
        busy={busy}
        onAction={onAction}
      />
    </section>
  );
}
