"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CircleCheck,
  Clock3,
  Crown,
  Eye,
  EyeOff,
  LockKeyhole,
  MailCheck,
  RotateCcw,
  ShieldCheck,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import { soundManager } from "@/lib/soundManager";
import { useEdge } from "@/lib/useGameAudio";
import {
  SECRET_CONFIRM_SECONDS,
  SECRET_DURATION_SECONDS,
  SECRET_PER_PLAYER,
  type SecretMissionView,
} from "@/domain/secret-mission";
import styles from "./secret-mission.module.css";

type Props = {
  game: SecretMissionView;
  room: GameRoomView;
  busy: boolean;
  onAction: (action: Record<string, unknown>, asHost?: boolean) => Promise<boolean>;
  onRefresh: () => void;
};

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (seconds: number) => pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);

function Detective() {
  return (
    <svg
      className={styles.detective}
      viewBox="0 0 180 144"
      aria-hidden="true"
      stroke="#152d31"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="93" cy="90" r="67" fill="#327866" stroke="none" />
      <path
        d="M15 66L19 55L23 66L34 70L23 74L19 85L15 74L4 70ZM147 22L151 10L155 22L167 26L155 30L151 42L147 30L135 26Z"
        fill="#ffda68"
        stroke="none"
      />
      <path d="M30 149Q36 98 91 101Q148 99 159 149Z" fill="#ed9239" />
      <path
        d="M52 98L96 142L132 95L146 123L126 122L136 138L111 151L71 149L51 126L68 123L43 119Z"
        fill="#ffcc5e"
      />
      <g transform="rotate(-7 89 76)">
        <path
          d="M43 66Q26 4 45 13L75 44L110 42L139 14Q153 5 139 67Q167 116 91 118Q13 117 43 66Z"
          fill="#253e41"
        />
        <path
          d="M58 88Q78 86 90 74Q109 90 123 86C147 100 117 119 89 117C50 118 31 94 58 88Z"
          fill="#fff0cb"
          stroke="none"
        />
        <g fill="#fff5d9" stroke="none">
          <ellipse cx="69" cy="78" rx="11" ry="13" />
          <ellipse cx="111" cy="78" rx="11" ry="13" />
        </g>
        <ellipse cx="66" cy="78" rx="4" ry="7" fill="#132f34" />
        <ellipse cx="108" cy="78" rx="4" ry="7" fill="#132f34" />
        <path d="M83 90Q90 86 97 90L90 96Z" fill="#ed8162" />
        <path
          d="M89 96Q86 104 80 99M90 96Q95 105 101 98M47 92L24 88M47 99L23 102M133 92L155 87M133 99L156 101"
          fill="none"
        />
        <path d="M50 49L64 15Q69 8 89 15Q110 7 116 17L132 50Z" fill="#ffbf4e" />
        <path d="M58 33Q91 25 123 33L130 49H51Z" fill="#d3503d" />
        <path
          d="M21 57Q62 34 128 44Q157 48 165 57Q155 70 111 63Q77 58 47 65Q23 68 21 57Z"
          fill="#ffcd63"
        />
      </g>
      <g transform="translate(19 111) rotate(-14)">
        <rect width="65" height="44" rx="4" fill="#fadd9f" />
        <path d="M1 42L32 17L64 42M1 2L28 25Q33 29 37 24L64 2Z" fill="#ffefcb" strokeWidth="2.5" />
        <circle cx="33" cy="23" r="9" fill="#dd4832" strokeWidth="2.5" />
      </g>
      <path d="M34 141C10 144 9 113 25 111Q36 108 43 127Q48 138 34 141Z" fill="#253e41" />
    </svg>
  );
}

function Letter({ recorded }: { recorded: boolean }) {
  return (
    <svg
      width="50"
      height="42"
      viewBox="0 0 54 44"
      aria-hidden="true"
      stroke="#b18851"
      strokeLinejoin="round"
      strokeWidth="1.6"
    >
      <g transform="rotate(-6 27 22)">
        <rect x="3" y="6" width="48" height="34" rx="4" fill="#d9b477" />
        <rect x="3" y="4" width="48" height="34" rx="4" fill="#ffdf9b" />
        <path d="M5 37L27 18L49 37Z" fill="#ffebbd" />
        <path d="M4 6L24 22Q27 25 30 22L50 6Q50 4 47 4H7Q4 4 4 6Z" fill="#fff5d9" />
        <circle
          cx="27"
          cy="22"
          r="9"
          fill={recorded ? "#237359" : "#c94632"}
          stroke={recorded ? "#164334" : "#9a352a"}
        />
        {recorded ? (
          <path
            d="M23 22L26 25L31 19"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        ) : (
          <circle cx="27" cy="22" r="5.5" stroke="#f58c68" fill="none" />
        )}
      </g>
    </svg>
  );
}

function Results({ game, room }: Pick<Props, "game" | "room">) {
  return (
    <section className={styles.stage} data-mission-stage="result">
      <header className={styles.hero}>
        <div>
          <span className={styles.kicker}>
            <Trophy size={16} aria-hidden="true" />
            몰래 미션
          </span>
          <h2>{game.interrupted ? "게임 중단" : "최종 순위"}</h2>
        </div>
        <Detective />
      </header>
      <div className={styles.sheet}>
        {game.interrupted ? (
          <p>게임이 중단되어 순위를 정하지 않았어요.</p>
        ) : (
          <>
            <p>상대가 확인해 준 미션마다 1점이에요. 동점이면 같은 순위예요.</p>
            <ol className={styles.standings} data-mission-standings="">
              {game.standings.map((p) => (
                <li key={p.id} data-self={p.id === room.viewer.id}>
                  <b>{p.rank}위</b>
                  <strong>
                    {p.nickname}
                    {p.id === room.viewer.id && <small>나</small>}
                  </strong>
                  <b>{p.score}점</b>
                </li>
              ))}
            </ol>
            <div className={styles.history} data-mission-timeline="">
              <h3>
                <Clock3 size={18} aria-hidden="true" />
                성공한 미션
              </h3>
              {game.timeline.length === 0 ? (
                <p>이번에는 확인된 미션이 없어요.</p>
              ) : (
                <ol>
                  {game.timeline.map((item, i) => (
                    <li key={i}>
                      <b>{clock(Math.max(0, Math.floor((item.at - game.startsAt) / 1000)))}</b>
                      <div>
                        <strong>
                          {item.nickname} <ArrowRight size={14} aria-hidden="true" /> {item.target}
                        </strong>
                        <p>{item.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

type Controls = Omit<Props, "onRefresh">;
function MissionForm({
  game,
  room,
  busy,
  onAction,
  mission,
  close,
}: Controls & {
  mission: SecretMissionView["mine"][number];
  close: () => void;
}) {
  const [target, setTarget] = useState("");
  const { targetId, index, text } = mission;
  async function record(id: string | null) {
    const ok = await onAction({ action: "mission-claim", runId: game.runId, index, targetId: id });
    if (ok) close();
  }
  return (
    <div className={styles.secret}>
      <strong>{text}</strong>
      {targetId ? (
        <div className={styles.claim}>
          <p>
            함께한 사람 <b>{game.players.find((p) => p.id === targetId)?.nickname}</b>
          </p>
          <button
            type="button"
            data-mission-cancel={index}
            className={styles.secondary}
            disabled={busy}
            onClick={() => void record(null)}
          >
            <RotateCcw size={16} aria-hidden="true" />
            기록 취소
          </button>
        </div>
      ) : (
        <div className={styles.claim}>
          <select
            data-mission-target={index}
            aria-label="미션을 함께한 사람"
            disabled={busy}
            value={target}
            onChange={(e) => setTarget(e.currentTarget.value)}
          >
            <option disabled value="">
              함께한 사람 선택
            </option>
            {game.players
              .filter((p) => p.id !== room.viewer.id)
              .map((p) => (
                <option value={p.id} key={p.id}>
                  {p.nickname}
                </option>
              ))}
          </select>
          <button
            type="button"
            data-mission-claim={index}
            className={styles.primary}
            disabled={busy || !target}
            onClick={() => void record(target)}
          >
            <Check size={17} aria-hidden="true" />
            기록하기
          </button>
        </div>
      )}
    </div>
  );
}

function Playing(props: Controls) {
  const { game, room, busy, onAction } = props;
  const [open, setOpen] = useState<number | null>(null);
  const [review, setReview] = useState(false);
  usePrivacy(() => {
    setOpen(null);
    setReview(false);
  });
  return (
    <>
      {game.mine.length > 0 ? (
        <>
          <p>
            미션을 하나씩 몰래 열어 보세요. 직접 부탁하지 않고 성공하면 함께한 사람을 기록하세요.
          </p>
          <div className={styles.letters}>
            {game.mine.map((mission) => {
              const { index, targetId } = mission;
              const expanded = open === index;
              return (
                <article
                  key={index}
                  data-mission-card={index}
                  className={styles.paper}
                  data-open={expanded}
                >
                  <button
                    className={styles.toggle}
                    type="button"
                    data-mission-toggle={index}
                    aria-expanded={expanded}
                    onClick={() => {
                      setOpen(expanded ? null : index);
                      setReview(false);
                    }}
                  >
                    <Letter recorded={!!targetId} />
                    <span>
                      미션 {pad(index + 1)}
                      <small data-recorded={!!targetId}>{targetId ? "기록 완료" : "기록 전"}</small>
                    </span>
                    <b>
                      {expanded ? (
                        <>
                          <EyeOff size={17} aria-hidden="true" />
                          가리기
                        </>
                      ) : (
                        <>
                          <Eye size={17} aria-hidden="true" />
                          열기
                        </>
                      )}
                    </b>
                  </button>
                  {expanded && (
                    <MissionForm
                      {...props}
                      mission={mission}
                      close={() => setOpen((current) => (current === index ? null : current))}
                    />
                  )}
                </article>
              );
            })}
          </div>
          <p className={styles.note}>
            <LockKeyhole size={15} aria-hidden="true" />
            전원이 미션을 기록하거나 시간이 끝나면 상대가 확인해요.
          </p>
        </>
      ) : (
        <p>참가자들이 미션을 수행하고 있어요. 각자 받은 미션은 본인만 볼 수 있어요.</p>
      )}
      {room.isHost && (
        <div className={styles.review}>
          {review ? (
            <>
              <h3>지금 기록을 마칠까요?</h3>
              <p>미션을 더 기록할 수 없게 돼요. 지금까지 기록한 미션만 상대에게 확인을 요청해요.</p>
              <div className={styles.buttons}>
                <button type="button" className={styles.secondary} onClick={() => setReview(false)}>
                  계속 진행
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  data-mission-review-confirm=""
                  disabled={busy}
                  onClick={() =>
                    void onAction({ action: "mission-review", revision: room.revision }, true)
                  }
                >
                  확인 시작
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className={styles.reviewButton}
              data-mission-review=""
              disabled={busy}
              onClick={() => {
                setReview(true);
                setOpen(null);
              }}
            >
              <Crown size={16} aria-hidden="true" />
              일찍 마치고 기록 확인하기
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Confirmation({ game, busy, onAction }: Controls) {
  const [hidden, setHidden] = useState(false);
  usePrivacy(() => setHidden(true));
  if (!game.incoming.length)
    return <p>나에게 온 확인 요청이 없어요. 모두 확인하면 결과가 공개돼요.</p>;
  const remaining = game.incoming.filter((m) => m.decision === null).length;
  return (
    <>
      <div className={styles.subhead}>
        <h3>내게 남은 요청 {remaining}건</h3>
        <button type="button" className={styles.secondary} onClick={() => setHidden(!hidden)}>
          {hidden ? (
            <>
              <Eye size={16} aria-hidden="true" />
              보기
            </>
          ) : (
            <>
              <EyeOff size={16} aria-hidden="true" />
              가리기
            </>
          )}
        </button>
      </div>
      {!hidden && (
        <>
          <p>
            {remaining
              ? "상대가 나와 함께 이 미션을 해냈나요? 한 번 답하면 바꿀 수 없어요."
              : "내게 온 요청을 모두 확인했어요. 다른 참가자를 기다려 주세요."}
          </p>
          <div className={styles.letters}>
            {game.incoming.map(({ playerId, nickname, index, text, decision, at }) => {
              const key = playerId + ":" + index;
              const answer = (accept: boolean) =>
                void onAction({
                  action: "mission-confirm",
                  runId: game.runId,
                  playerId,
                  index,
                  accept,
                });
              return (
                <article key={key} data-mission-incoming={key} className={styles.request}>
                  <span>
                    {nickname}님의 기록{" "}
                    <small>
                      시작 후 {clock(Math.max(0, Math.floor((at - game.startsAt) / 1000)))}
                    </small>
                  </span>
                  <strong>{text}</strong>
                  {decision === null ? (
                    <div className={styles.buttons}>
                      <button
                        type="button"
                        data-mission-reject=""
                        className={styles.secondary}
                        disabled={busy}
                        onClick={() => answer(false)}
                      >
                        <X size={17} aria-hidden="true" />
                        아니에요
                      </button>
                      <button
                        type="button"
                        data-mission-accept=""
                        className={styles.primary}
                        disabled={busy}
                        onClick={() => answer(true)}
                      >
                        <Check size={17} aria-hidden="true" />
                        맞아요
                      </button>
                    </div>
                  ) : (
                    <p role="status">
                      <CircleCheck size={16} aria-hidden="true" />
                      {decision ? "맞다고 답했어요." : "아니라고 답했어요."}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
      <p className={styles.note}>
        <ShieldCheck size={16} aria-hidden="true" />
        시간 안에 확인하지 않은 기록은 0점이에요.
      </p>
    </>
  );
}

function usePrivacy(conceal: () => void) {
  const hide = useEffectEvent(conceal);
  useEffect(() => {
    const onHide = () => hide();
    const onVisibility = () => {
      if (document.hidden) hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}

function Active({ onRefresh, ...props }: Props) {
  const { game } = props;
  const playing = game.stage === "playing";
  const remaining = Math.max(0, (game.endsAt ?? game.serverNow) - game.serverNow);
  const [seconds, setSeconds] = useState(Math.ceil(remaining / 1000));
  const refresh = useEffectEvent(onRefresh);
  const deadline = useRef(Infinity);
  useEffect(() => {
    deadline.current = Math.min(deadline.current, performance.now() + remaining);
    let timer: number;
    function tick() {
      const ms = Math.max(0, deadline.current - performance.now());
      setSeconds(Math.ceil(ms / 1000));
      if (ms === 0) refresh();
      timer = window.setTimeout(tick, ms === 0 ? 1600 : (ms % 1000) + 10);
    }
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [remaining]);
  const recorded = game.mine.filter((m) => m.targetId).length;
  return (
    <section className={styles.stage} data-mission-stage={game.stage}>
      <header className={styles.hero}>
        <div>
          <span className={styles.kicker}>
            {playing ? (
              <>
                <LockKeyhole size={15} aria-hidden="true" />
                미션 수행 중
              </>
            ) : (
              <>
                <MailCheck size={16} aria-hidden="true" />
                기록 확인 중
              </>
            )}
          </span>
          <h2 role="timer" data-urgent={seconds <= 30}>
            <Timer size={24} aria-hidden="true" />
            {clock(seconds)}
          </h2>
          <p>
            {playing
              ? game.mine.length
                ? `내 기록 ${recorded} / ${SECRET_PER_PLAYER}개`
                : `참가자 ${game.players.length}명`
              : `전체 미확인 ${game.pending}건`}
          </p>
        </div>
        <Detective />
      </header>
      <div className={styles.track} aria-hidden="true">
        <div
          style={{
            transform:
              "scaleX(" +
              Math.min(1, seconds / (playing ? SECRET_DURATION_SECONDS : SECRET_CONFIRM_SECONDS)) +
              ")",
          }}
        />
      </div>
      <div className={styles.sheet}>
        {!seconds ? (
          <p role="status">시간이 끝났어요. 기록을 모으고 있어요.</p>
        ) : playing ? (
          <Playing {...props} />
        ) : (
          <Confirmation {...props} />
        )}
      </div>
    </section>
  );
}

export function SecretMissionStage(props: Props) {
  const { game } = props;
  // Only signal public phase changes. A private action must not give the player away.
  useEdge(game.stage, (stage) => {
    if (game.interrupted) return;
    if (stage === "confirm") soundManager.play("reveal_sting", { gameId: "secret-mission" });
    if (stage === "result") soundManager.play("fanfare_win", { gameId: "secret-mission" });
  });
  if (game.stage === "lobby") return null;
  if (game.stage === "result") return <Results game={game} room={props.room} />;
  return <Active {...props} key={game.runId + game.stage} />;
}
