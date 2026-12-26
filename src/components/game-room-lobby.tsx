"use client";
import { SnapPangStage } from "./snap-pang-stage";
import { ClocktowerGameStage } from "./clocktower-game-stage";
import dynamic from "next/dynamic";
import { MafiaGameStage } from "./mafia-game-stage";
import { DrawingGameStage } from "./drawing-game-stage";
import { ClueGameStage } from "./clue-game-stage";
import { ClueQuestionPreparation } from "./clue-question-preparation";
import { GameRoomSettingsPanel } from "./game-room-settings";
import { TemperatureGameStage } from "./temperature-game-stage";
import { ToastGameStage } from "./toast-game-stage";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Gamepad2,
  LogOut,
  Play,
  RefreshCw,
  Shuffle,
  UsersRound,
  X,
} from "lucide-react";
import { GAME_CATALOG } from "@/domain/game-catalog";
import type { GameRoomView } from "@/domain/game-room";
import type { SwitchableGameId } from "@/domain/game-room-switch";
import { appRequest, RequestError } from "@/lib/api-client";
import { connectGameRoom } from "@/lib/game-room-client";
import { useMediaQuery } from "@/lib/use-media-query";
import { useRacingFullscreen } from "@/lib/use-racing-fullscreen";
import { RACE_COUNTDOWN_SECONDS } from "@/domain/racing-game";
import { ICE_COUNTDOWN_SECONDS } from "@/domain/ice-brawl";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { trackEvent } from "@/lib/analytics-client";
import styles from "./game-room.module.css";
import { GameTutorial } from "./game-tutorial";
import { GameRoomQr } from "./game-room-qr";
import { GameSwitchDialog } from "./game-switch-dialog";
import { MbtiIntroStage, MbtiPicker } from "./mbti-intro-stage";
import type { Mbti } from "@/domain/mbti-game";
import { AuctionGameStage } from "./auction-game-stage";
import { MbtiGameStage } from "./mbti-game-stage";
import { gameJoinUrl } from "@/domain/game-invite";
import { juice } from "@/lib/juiceHelper";
import { useEdge, useGameAudio } from "@/lib/useGameAudio";
import { JuiceLayer } from "./juice-layer";
import { GameRoundActionsTarget } from "./game-round-layout";
import { GamePostPlayHub } from "./game-post-play-hub";
// Keep the lobby's fullscreen session mounted while the race chunk loads.
const RacingGameStage = dynamic(
  () => import("./racing-game-stage").then((mod) => mod.RacingGameStage),
  { loading: () => null },
);
const IceBrawlStage = dynamic(() => import("./ice-brawl-stage").then((mod) => mod.IceBrawlStage), {
  loading: () => null,
});
const phases = {
  lobby: "함께 준비해요",
  playing: "게임 진행 중",
  finished: "라운드 종료",
  closed: "종료된 방",
};
export function GameRoomLobby({ roomId, host }: { roomId: string; host: boolean }) {
  const [room, setRoom] = useState<GameRoomView | null>(null),
    [nickname, setNickname] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [connected, setConnected] = useState(false),
    [attempt, setAttempt] = useState(0);
  const [myMbti, setMyMbti] = useState<Mbti | "">("");
  const [switchOpen, setSwitchOpen] = useState(false);
  const [raceStart, setRaceStart] = useState(0);
  const raceScreen = useRacingFullscreen();
  const fullscreenParticipant =
    room?.viewer.status === "admitted" &&
    ((room.phase === "lobby" &&
      (room.racing?.stage === "lobby" || room.iceBrawl?.stage === "lobby") &&
      room.viewer.ready) ||
      (room.phase === "playing" &&
        (room.racing?.stage === "racing" || room.iceBrawl?.stage === "playing")));
  useEffect(() => {
    if (!busy && !fullscreenParticipant) raceScreen.exit();
  }, [busy, fullscreenParticipant, raceScreen]);
  const narrow = useMediaQuery("(max-width: 720px), (max-width: 1024px) and (max-height: 540px)");
  const playHeading = useRef<HTMLHeadingElement>(null);
  const playContent = useRef<HTMLDivElement>(null);
  const [actionsTarget, setActionsTarget] = useState<HTMLDivElement | null>(null);
  const playView =
    room !== null &&
    (room.phase === "playing" || room.phase === "finished") &&
    (room.isHost || room.viewer.status === "admitted");
  const mobilePlay = playView && narrow === true;
  const roundStep =
    room?.racing?.stage ??
    room?.iceBrawl?.stage ??
    room?.clocktower?.stage ??
    room?.mafia?.stage ??
    room?.snapPang?.stage ??
    room?.drawing?.stage ??
    room?.clue?.stage ??
    room?.temperature?.stage ??
    room?.toast?.stage ??
    room?.auction?.stage ??
    room?.mbtiIntro?.stage ??
    room?.mbti?.stage ??
    room?.phase;
  const roundNumber = room?.round;
  const turn = room?.temperature?.turn ?? room?.toast?.turn;

  // Some in-app browsers resize only the visual viewport when the keyboard opens.
  // Leave pinch zoom and ordinary browser toolbar changes to the browser.
  useEffect(() => {
    const page = playContent.current?.closest("main");
    const viewport = window.visualViewport;
    if (!mobilePlay || !page || !viewport) return;
    function resize() {
      if (!page || !viewport) return;
      if (viewport.scale === 1 && viewport.height < window.innerHeight - 1) {
        page.style.setProperty("--game-visible-height", `${viewport.height}px`);
      } else {
        page.style.removeProperty("--game-visible-height");
      }
    }
    resize();
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      page.style.removeProperty("--game-visible-height");
    };
  }, [mobilePlay]);

  useEffect(() => {
    if (!mobilePlay) return;
    const frame = requestAnimationFrame(() => {
      playHeading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [mobilePlay]);
  useEffect(() => {
    if (!mobilePlay || !playContent.current) return;
    const editing = document.activeElement;
    if (editing?.matches("input, select, textarea") && playContent.current.contains(editing))
      return;
    playContent.current.scrollTop = 0;
    if (playContent.current.parentElement) playContent.current.parentElement.scrollTop = 0;
  }, [mobilePlay, roundStep, roundNumber, turn]);
  const current = useRef<GameRoomView | null>(null),
    mounted = useRef(false),
    editing = useRef(false),
    actionPending = useRef(false);
  const suffix = host ? "?host=1" : "",
    playerSuffix = host ? "?host=1&as=player" : "",
    base = `/api/games/${roomId}`;
  const apply = useCallback(
    (view: GameRoomView) => {
      if (
        !mounted.current ||
        view.id !== roomId ||
        (current.current && current.current.revision > view.revision)
      )
        return;
      if (
        current.current?.gameType &&
        view.gameType &&
        current.current.gameType !== view.gameType
      ) {
        const nextTitle =
          GAME_CATALOG.find((game) => game.id === view.gameType)?.title ?? view.title;
        setNotice(
          view.phase === "playing"
            ? `호스트가 〈${nextTitle}〉 게임을 바로 시작했어요!`
            : `호스트가 다음 게임으로 〈${nextTitle}〉을 골랐어요.`,
        );
      } else if (
        current.current?.settingsVersion &&
        view.settingsVersion &&
        current.current.settingsVersion !== view.settingsVersion
      ) {
        setNotice("호스트가 게임방 설정을 변경했어요. 준비 상태는 그대로 유지돼요.");
      }
      // Anchor the server clock on receipt, before the race bundle loads.
      // New snapshots can catch up after sleep, but can't rewind a driver.
      if (view.racing?.stage === "racing") {
        const estimate = performance.now() + view.racing.startsAt - view.racing.serverNow;
        const last = current.current?.racing;
        const continuing = last?.stage === "racing" && last.runId === view.racing.runId;
        setRaceStart((previous) => (continuing ? Math.min(estimate, previous) : estimate));
      }
      current.current = view;
      setRoom(view);
      if (!editing.current) {
        setNickname(view.viewer.nickname ?? "");
        setMyMbti(view.mbtiIntro?.myMbti ?? "");
      }
    },
    [roomId],
  );
  useEffect(() => {
    mounted.current = true;
    let alive = true,
      source: EventSource | null = null,
      polling = false;
    let timer: ReturnType<typeof setInterval> | undefined,
      retry: ReturnType<typeof setInterval> | undefined;
    async function refresh(heartbeat = false) {
      if (
        !alive ||
        polling ||
        current.current?.phase === "closed" ||
        ["left", "kicked"].includes(current.current?.viewer.status ?? "")
      )
        return;
      polling = true;
      try {
        const value = current.current;
        const canPing =
          heartbeat &&
          value &&
          ["admitted", "waiting"].includes(value.viewer.status) &&
          value.phase !== "closed";
        const view = await appRequest<GameRoomView>(
          base + (canPing ? playerSuffix : suffix),
          canPing ? "PATCH" : "GET",
          canPing ? { action: "heartbeat" } : undefined,
        );
        if (alive) apply(view);
      } catch (e) {
        if (
          alive &&
          e instanceof RequestError &&
          ["FORBIDDEN", "NOT_FOUND", "UNAUTHENTICATED"].includes(e.code ?? "")
        ) {
          setError(e.message);
          source?.close();
          setConnected(false);
          if (e.code === "NOT_FOUND") {
            current.current = null;
            setRoom(null);
            clearInterval(timer);
            clearInterval(retry);
          }
        }
      } finally {
        polling = false;
      }
    }
    async function start() {
      try {
        const view = await connectGameRoom(roomId, host);
        if (!alive) return;
        apply(view);
        trackEvent("web_game_room_joined", {
          gameType: view.gameType ?? "lobby",
          isHost: view.isHost,
        });
        setError("");
        if (view.phase === "closed" || ["left", "kicked"].includes(view.viewer.status)) return;
        source = new EventSource(`${base}/stream${suffix}`);
        source.addEventListener("room", (event) => {
          if (!alive) return;
          try {
            const next = JSON.parse((event as MessageEvent<string>).data) as GameRoomView;
            apply(next);
            setConnected(true);
            if (next.phase === "closed" || ["left", "kicked"].includes(next.viewer.status)) {
              source?.close();
              setConnected(false);
            }
          } catch {
            setConnected(false);
          }
        });
        source.addEventListener("revoked", () => {
          if (alive) {
            source?.close();
            setConnected(false);
            setError("방 연결이 만료됐어요. 다시 입장해주세요.");
            void refresh();
          }
        });
        source.onerror = () => {
          if (alive) setConnected(false);
        };
        timer = setInterval(() => {
          if (!document.hidden) void refresh(true);
        }, 25_000);
        retry = setInterval(() => {
          if (source?.readyState === EventSource.CONNECTING && !document.hidden) void refresh();
        }, 8_000);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "방에 연결하지 못했어요.");
      }
    }
    const visible = () => {
      if (!document.hidden) void refresh(true);
    };
    void start();
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      mounted.current = false;
      source?.close();
      clearInterval(timer);
      clearInterval(retry);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [roomId, host, attempt, apply, base, suffix, playerSuffix]);
  async function runAction(request: () => Promise<GameRoomView>) {
    if (actionPending.current) return false;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const view = await request();
      editing.current = false;
      apply(view);
      return true;
    } catch (e) {
      if (!mounted.current) return false;
      setError(e instanceof Error ? e.message : "요청을 처리하지 못했어요.");
      try {
        apply(await appRequest<GameRoomView>(base + suffix));
      } catch {
        /* Preserve original error. */
      }
      return false;
    } finally {
      actionPending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function act(action: Record<string, unknown>, asHost = false) {
    return runAction(() =>
      appRequest<GameRoomView>(base + (asHost ? suffix : playerSuffix), "PATCH", action),
    );
  }
  async function copy() {
    const url = gameJoinUrl(window.location.origin, roomId);
    try {
      await navigator.clipboard.writeText(url);
      setNotice("참가 링크를 복사했어요.");
    } catch {
      setNotice("아래 참가 링크를 길게 눌러 복사해주세요.");
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (room?.gameType === "mbti-intro") {
      if (myMbti) void act({ action: "intro-profile", nickname, mbti: myMbti, shareAtEnd: true });
    } else void act({ action: "nickname", nickname });
  }
  // Keep the selected game's soundtrack available before, during, and after the round.
  const roomAudioActive =
    !!room && room.phase !== "closed" && !["left", "kicked"].includes(room.viewer.status);
  useGameAudio(room ? (room.gameType ?? "lobby") : null, {
    active: roomAudioActive,
    scope: "context",
    ...(room ? { role: room.isHost ? "host" : "player" } : {}),
  });
  useEdge(room ? room.players.length : null, (next, prev) => {
    if (prev !== null && next !== null && next > prev && current.current?.phase === "lobby") {
      juice.sig("door_chime", { gameId: "lobby" });
    }
  });
  useEdge(room ? room.viewer.ready : null, (next, prev) => {
    if (prev === false && next === true) juice.morph();
    else if (prev === true && next === false) juice.tap();
  });
  useEdge(room?.isHost && room.phase === "lobby" ? room.canStart : null, (next, prev) => {
    if (prev === false && next === true) juice.combo(0);
  });
  useEdge(room?.gameType ?? null, (next, prev) => {
    if (prev && next && next !== prev) juice.morph();
  });
  useEdge(room?.phase ?? null, (next, prev) => {
    if (prev === null) return;
    if (next === "playing" && prev !== "playing") juice.start();
    // Free rooms have no game stage of their own, so the room celebrates the finish.
    else if (next === "finished" && prev === "playing") {
      const view = current.current;
      const freeRoom =
        view &&
        (view.gameType ?? "lobby") === "lobby" &&
        !view.toast &&
        !view.auction &&
        !view.mbtiIntro &&
        !view.mbti;
      if (freeRoom) juice.celebrate({ intensity: 0.7 });
    }
  });
  if (!room)
    return (
      <div className={styles.screen}>
        <section className={`${styles.card} ${styles.center}`} aria-live="polite">
          <Gamepad2 size={36} />
          <h1>{error ? "입장을 확인해주세요" : "게임방에 연결하고 있어요"}</h1>
          <p>{error || "접속한 순서대로 자리를 안내할게요."}</p>
          {error && (
            <button className={styles.primary} onClick={() => setAttempt((v) => v + 1)}>
              다시 연결하기
            </button>
          )}
          {host && error && (
            <Link href={`/login?returnTo=${encodeURIComponent(`/games/${roomId}?host=1`)}`}>
              호스트 계정으로 로그인
            </Link>
          )}
          <Link href="/games">게임방 만들기로</Link>
        </section>
      </div>
    );
  const me = room.viewer,
    inactive = ["left", "kicked"].includes(me.status) || room.phase === "closed";
  const refreshGame = () => {
    void appRequest<GameRoomView>(base + suffix)
      .then(apply)
      .catch(() => {});
  };
  const guide = (
    <GameTutorial
      game={
        room.gameType ??
        (room.toast
          ? "toast"
          : room.auction
            ? "auction"
            : room.mbtiIntro
              ? "mbti-intro"
              : room.mbti?.words
                ? "word-liar"
                : room.mbti
                  ? "mbti"
                  : "lobby")
      }
      wordMode={room.mbti?.words?.mode}
      variant={
        room.drawing?.settings.mode ??
        room.clue?.settings.mode ??
        (room.gameType === "temperature"
          ? room.settings?.temperatureMode
          : room.gameType === "toast"
            ? room.settings?.toastMode
            : undefined)
      }
      revealLiar={room.mbti?.revealLiar}
      audience={room.isHost ? "host" : "player"}
      compact
      inProgress={room.phase === "playing"}
    />
  );
  const roomInfo = (
    <>
      <div className={styles.stats}>
        <span>
          <UsersRound size={18} />
          <strong>{room.players.length}</strong> / {room.capacity}명 입장
        </span>
        <span>
          <CheckCheck size={18} />
          <strong>{room.readyCount}</strong>명 준비
        </span>
        <span>
          대기 <strong>{room.waitingCount}</strong>명
        </span>
      </div>
      <div className={styles.liveGrid}>
        <section className={styles.card}>
          <div className={styles.sectionTitle}>
            <h2>{room.phase === "lobby" ? "플레이어" : "이번 라운드 플레이어"}</h2>
            <small>최소 {room.minPlayers}명부터 시작</small>
          </div>
          <ul className={styles.players}>
            {room.players.map((p, i) => (
              <li key={p.id} data-self={p.id === me.id}>
                <span className={styles.avatar}>
                  {p.nickname?.slice(0, 1) || String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <strong>
                    {p.nickname || "닉네임을 정하고 있어요"}
                    {p.id === me.id && <em>나</em>}
                  </strong>
                  <small>
                    {!p.online
                      ? "잠시 연결이 끊겼어요"
                      : p.ready
                        ? "준비를 마쳤어요"
                        : "함께할 준비 중"}
                  </small>
                </div>
                <span className={styles.readyMark} data-ready={p.ready}>
                  {p.ready ? (
                    <>
                      <Check size={14} /> 준비
                    </>
                  ) : (
                    "대기"
                  )}
                </span>
                {room.isHost && room.phase === "lobby" && p.id !== me.id && (
                  <button
                    className={styles.iconButton}
                    aria-label={`${p.nickname || "플레이어"} 퇴장`}
                    disabled={busy}
                    onClick={() => {
                      if (confirm("이 참가자를 퇴장시킬까요? 같은 브라우저의 재입장이 제한돼요."))
                        void act({ action: "kick", playerId: p.id, revision: room.revision }, true);
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!room.players.length && (
            <div className={styles.empty}>
              <UsersRound size={30} />
              <h3>첫 플레이어를 기다려요</h3>
              <p>링크를 공유하고 함께할 사람들을 초대해보세요.</p>
            </div>
          )}
          {room.isHost && room.waiting.length > 0 && (
            <details className={styles.queueDetails}>
              <summary>입장 대기 {room.waitingCount}명</summary>
              <ol>
                {room.waiting.map((p) => (
                  <li key={p.id}>
                    <span>대기 {p.position}번</span>
                    {p.id === me.id ? (
                      <span>나</span>
                    ) : (
                      <button
                        disabled={busy || room.phase !== "lobby"}
                        onClick={() => {
                          if (confirm("이 대기자의 입장을 제한할까요?"))
                            void act(
                              { action: "kick", playerId: p.id, revision: room.revision },
                              true,
                            );
                        }}
                      >
                        입장 제한
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </section>
        <aside className={styles.card}>
          {room.isHost && (
            <>
              <div className={styles.sectionTitle}>
                <h2>
                  <Crown size={19} /> 호스트 진행
                </h2>
                <span className={styles.pill}>
                  {me.status === "admitted" ? "진행 · 참가" : "진행자"}
                </span>
              </div>
              {room.phase === "lobby" && (
                <p className={styles.description}>
                  {me.status === "host"
                    ? "직접 플레이할 경우 정원에 1명으로 포함돼요."
                    : "플레이어로 참가하면서 방 설정과 진행도 맡을 수 있어요."}
                </p>
              )}
              {room.phase === "lobby" && (
                <>
                  {me.status === "host" ? (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void runAction(() => connectGameRoom(roomId, true, true))}
                    >
                      <Gamepad2 size={17} /> 플레이어로 참가
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void act({ action: "leave" })}
                    >
                      <LogOut size={16} /> 플레이어 참가 취소
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={() => setSwitchOpen(true)}
                  >
                    <Shuffle size={16} /> 다른 게임으로 바꾸기
                  </button>
                </>
              )}
              {room.phase === "playing" && (
                <button
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        room.drawing || room.clue
                          ? "지금 게임을 중단할까요? 지금까지의 그림·완료된 결과는 참가자에게 남아요."
                          : room.mafia
                            ? "진행 중인 마피아 게임을 중단하고 모두의 정체를 공개할까요?"
                            : room.temperature ||
                                room.mbti ||
                                room.mbtiIntro ||
                                room.auction ||
                                room.toast
                              ? room.auction
                                ? "진행 중인 경매를 취소하고 중단할까요? 이번 매입금은 환급하며 완료된 거래는 유지해요."
                                : "정답 공개 없이 현재 게임을 중단할까요?"
                              : "현재 라운드를 종료할까요?",
                      )
                    )
                      void act({ action: "finish", revision: room.revision }, true);
                  }}
                >
                  {room.drawing ||
                  room.clue ||
                  room.mafia ||
                  room.temperature ||
                  room.mbti ||
                  room.mbtiIntro ||
                  room.auction ||
                  room.toast
                    ? "게임 중단"
                    : "이번 라운드 종료"}
                </button>
              )}
              {room.phase === "finished" && (
                <>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => setSwitchOpen(true)}
                  >
                    <Shuffle size={18} />이 멤버로 다른 게임 바로 시작
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={() => void act({ action: "reset", revision: room.revision }, true)}
                  >
                    <RefreshCw size={18} />
                    같은 게임 다음 라운드 준비
                  </button>
                </>
              )}
            </>
          )}
          {room.isHost && (me.status === "host" || room.phase !== "lobby") ? null : inactive ? (
            <div className={styles.center}>
              <LogOut size={30} />
              <h2>
                {me.status === "kicked"
                  ? "입장이 제한됐어요"
                  : room.phase === "closed"
                    ? "게임방이 종료됐어요"
                    : "게임방에서 나왔어요"}
              </h2>
              <p>
                {me.status === "kicked" ? "호스트에게 문의해주세요." : "함께해주셔서 고마워요."}
              </p>
              {me.status === "left" && room.phase !== "closed" && (
                <button className={styles.primary} onClick={() => setAttempt((v) => v + 1)}>
                  다시 입장하기
                </button>
              )}
              <Link href="/games">새 게임방 만들기</Link>
            </div>
          ) : me.status === "waiting" ? (
            <div className={styles.queueCard} aria-live="polite">
              <span className={styles.pill}>선착순 대기 중</span>
              <strong>
                {me.queuePosition}
                <small>번째</small>
              </strong>
              <h2>
                {room.phase === "lobby" ? "곧 자리가 나면 알려드릴게요" : "다음 라운드를 기다려요"}
              </h2>
              <p>
                이 화면을 열어두면 순서대로 자동 입장해요. 화면을 오래 닫으면 대기 순서가 만료될 수
                있어요.
              </p>
            </div>
          ) : room.phase === "lobby" ? (
            <>
              <div className={styles.sectionTitle}>
                <h2>{room.isHost ? "내 참가 준비" : "함께할 준비"}</h2>
                <span className={styles.pill}>입장 완료</span>
              </div>
              <form className={styles.form} onSubmit={save}>
                <label>
                  게임에서 사용할 닉네임
                  <input
                    aria-label="게임 닉네임"
                    minLength={2}
                    maxLength={16}
                    required
                    placeholder="2~16자로 입력해주세요"
                    value={nickname}
                    disabled={busy}
                    onChange={(e) => {
                      editing.current = true;
                      setNickname(e.target.value);
                    }}
                  />
                </label>
                {room.gameType === "mbti-intro" && (
                  <label>
                    내 MBTI
                    <MbtiPicker
                      label="내 MBTI"
                      value={myMbti}
                      disabled={busy}
                      onChange={(value) => {
                        editing.current = true;
                        setMyMbti(value);
                      }}
                    />
                    <small className={styles.muted}>
                      게임이 끝나면 이 방 참가자들에게 공개돼요. E 외향 / I 내향 · S 감각 / N 직관 ·
                      T 사고 / F 감정 · J 판단 / P 인식
                    </small>
                  </label>
                )}
                <button
                  className={styles.secondary}
                  disabled={
                    busy ||
                    (room.gameType === "mbti-intro"
                      ? !myMbti ||
                        (!editing.current &&
                          nickname.trim() === me.nickname &&
                          myMbti === room.mbtiIntro?.myMbti)
                      : nickname.trim() === me.nickname)
                  }
                >
                  {room.gameType === "mbti-intro" ? "소개 정보 저장" : "닉네임 저장"}
                </button>
              </form>
              <button
                className={styles.primary}
                disabled={
                  busy ||
                  !me.nickname ||
                  editing.current ||
                  (room.gameType === "mbti-intro" && !room.mbtiIntro?.myMbti)
                }
                onClick={() => {
                  if ((room.racing || room.iceBrawl) && !me.ready) void raceScreen.enter();
                  void act({ action: "ready", ready: !me.ready });
                }}
              >
                {me.ready ? (
                  <>
                    <CheckCheck size={18} />
                    준비 완료 · 취소하기
                  </>
                ) : (
                  <>
                    <Check size={18} />
                    준비 완료
                  </>
                )}
              </button>
              <p className={styles.muted}>
                {room.iceBrawl && me.ready
                  ? `휴대폰을 가로로 돌려주세요. 호스트가 시작하면 ${ICE_COUNTDOWN_SECONDS}초 뒤에 빙판 대난투가 시작돼요.`
                  : room.racing && me.ready
                    ? `휴대폰을 가로로 돌려주세요. 호스트가 시작하면 ${RACE_COUNTDOWN_SECONDS}초 카운트다운 후 출발해요.`
                    : me.ready
                      ? room.isHost
                        ? "다른 참가자도 준비를 마치면 게임을 시작할 수 있어요."
                        : "호스트가 시작하면 게임 화면으로 함께 이동해요."
                      : "닉네임을 저장하고 준비 버튼을 눌러주세요."}
              </p>
            </>
          ) : (
            <div className={styles.center}>
              <Gamepad2 size={34} />
              <h2>{room.phase === "playing" ? "게임이 시작됐어요!" : "이번 라운드를 마쳤어요"}</h2>
              <p>
                {room.phase === "playing"
                  ? "호스트의 안내에 따라 함께 플레이해주세요."
                  : "호스트가 다음 라운드를 열면 다시 준비할 수 있어요."}
              </p>
            </div>
          )}
          {room.isHost && room.phase === "lobby" && (
            <>
              <div className={styles.progress}>
                <i
                  style={{
                    width: `${room.players.length ? (room.readyCount / room.players.length) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className={styles.muted}>
                {room.canStart
                  ? "모두 준비됐어요. 지금 시작할 수 있어요."
                  : me.status === "waiting"
                    ? "내 자리가 나면 준비를 마친 뒤 시작할 수 있어요."
                    : `최소 ${room.minPlayers}명 입장 · 입장한 참가자 전원 준비가 필요해요.`}
              </p>
              {room.auction && room.players.length >= room.auction.settings.maxRounds && (
                <p className={styles.error}>
                  라운드 수보다 참가자가 적어야 해요. 위의 ‘설정 변경’에서 라운드 수를 늘려주세요.
                </p>
              )}
              <button
                className={styles.primary}
                disabled={busy || !room.canStart}
                onClick={() => {
                  if ((room.racing || room.iceBrawl) && me.status === "admitted")
                    void raceScreen.enter();
                  void act({ action: "start", revision: room.revision }, true).then((ok) => {
                    if (ok) trackEvent("web_game_started", { gameType: room.gameType ?? "lobby" });
                  });
                }}
              >
                <Play size={18} />
                게임 시작
              </button>
            </>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <p role="status" className={styles.notice}>
            {notice}
          </p>
          {!inactive && (
            <div className={styles.invite}>
              <GameRoomQr
                roomId={roomId}
                title={room.title}
                isHost={room.isHost}
                players={room.players.length}
                capacity={room.capacity}
                waitingCount={room.waitingCount}
              />
              <button className={styles.secondary} onClick={() => void copy()}>
                <Copy size={16} />
                참가 링크 복사
              </button>
              <label>
                참가 링크
                <input
                  aria-label="참가 링크"
                  readOnly
                  value={
                    typeof window === "undefined" ? "" : gameJoinUrl(window.location.origin, roomId)
                  }
                  onFocus={(e) => e.currentTarget.select()}
                />
              </label>
              {!room.isHost && (
                <button
                  className={styles.subtle}
                  disabled={busy}
                  onClick={() => {
                    if (confirm("게임방에서 나갈까요? 다시 입장하면 대기열 마지막에 연결돼요."))
                      void act({ action: "leave" });
                  }}
                >
                  <LogOut size={15} />방 나가기
                </button>
              )}
            </div>
          )}
          {room.isHost && room.phase !== "closed" && (
            <button
              className={styles.subtle}
              disabled={busy}
              onClick={() => {
                if (
                  confirm("게임방을 완전히 닫을까요? 참가자들이 모두 퇴장하며 다시 열 수 없어요.")
                )
                  void act({ action: "close", revision: room.revision }, true);
              }}
            >
              게임방 닫기
            </button>
          )}
        </aside>
      </div>
    </>
  );

  return (
    <div className={playView ? styles.screen + " " + styles.playView : styles.screen}>
      <JuiceLayer scope="viewport" />
      <div className={styles.breadcrumb}>
        <Link href="/games">웹 게임</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{playView ? phases[room.phase] : room.isHost ? "호스트 대기실" : "참가 대기실"}</span>
      </div>
      <header className={styles.roomHeader}>
        {mobilePlay && (
          <Link className={styles.playBack} href="/games" aria-label="웹게임 목록">
            <ChevronLeft size={21} aria-hidden="true" />
          </Link>
        )}
        <div>
          <span className={styles.eyebrow}>
            <Gamepad2 size={17} aria-hidden="true" /> ROUND {String(room.round).padStart(2, "0")}
          </span>
          <h1 ref={playHeading} tabIndex={mobilePlay ? -1 : undefined}>
            {room.title}
          </h1>
          <p>
            <span className={styles.connection} data-connected={connected} />
            {mobilePlay && connected
              ? phases[room.phase]
              : connected
                ? "실시간으로 함께하고 있어요"
                : "연결 상태를 확인하고 있어요"}
          </p>
        </div>
        {mobilePlay ? (
          <Dialog>
            <DialogTrigger asChild>
              <button type="button" className={styles.playInfoButton}>
                방 정보
              </button>
            </DialogTrigger>
            <DialogContent className={styles.screen + " " + styles.roomInfoDialog}>
              <DialogTitle>방 정보</DialogTitle>
              <DialogDescription>
                참가자, 게임 설명, 초대 링크를 확인할 수 있어요.
              </DialogDescription>
              {guide}
              {roomInfo}
            </DialogContent>
          </Dialog>
        ) : (
          <span className={styles.pill}>{phases[room.phase]}</span>
        )}
      </header>
      {!playView && guide}
      {room.phase === "lobby" && (
        <>
          <GameRoomSettingsPanel
            room={room}
            busy={busy}
            onSave={(settings, settingsVersion) =>
              act({ action: "settings", settings, settingsVersion }, true)
            }
          />
          {room.clue && <ClueQuestionPreparation room={room} busy={busy} onAction={act} />}
        </>
      )}
      {playView && error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <GameRoundActionsTarget.Provider value={mobilePlay ? actionsTarget : null}>
        {(playView || room.phase === "lobby") && (
          <div
            ref={playContent}
            className={styles.playContent}
            data-game-phase={playView ? room.phase : undefined}
          >
            {room.iceBrawl && room.iceBrawl.stage !== "lobby" && (
              <IceBrawlStage
                key={room.iceBrawl.runId}
                fullscreen={raceScreen}
                room={room}
                game={room.iceBrawl}
                onRefresh={refreshGame}
              />
            )}
            {room.racing && room.racing.stage !== "lobby" && (
              <RacingGameStage
                key={room.racing.runId}
                raceStart={raceStart}
                fullscreen={raceScreen}
                room={room}
                game={room.racing}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
            {room.clocktower && room.clocktower.stage !== "lobby" && (
              <ClocktowerGameStage
                room={room}
                game={room.clocktower}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
            {room.mafia && room.mafia.stage !== "lobby" && (
              <MafiaGameStage
                room={room}
                game={room.mafia}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
            {room.snapPang && room.snapPang.stage !== "lobby" && (
              <SnapPangStage
                room={room}
                game={room.snapPang}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
            {room.drawing && room.drawing.stage !== "lobby" && (
              <DrawingGameStage room={room} busy={busy} onAction={act} onRefresh={refreshGame} />
            )}
            {room.clue && room.clue.stage !== "lobby" && (
              <ClueGameStage room={room} busy={busy} onAction={act} onRefresh={refreshGame} />
            )}
            {room.temperature && room.temperature.stage !== "lobby" && (
              <TemperatureGameStage
                key={`${room.temperature.runId}:${room.temperature.turn}`}
                room={room}
                game={room.temperature}
                busy={busy}
                onAction={(action, asHost) => void act(action, asHost)}
                onRefresh={refreshGame}
              />
            )}
            {room.toast && (
              <ToastGameStage
                key={room.round}
                room={room}
                busy={busy}
                onAction={(action, asHost) => void act(action, asHost)}
                onRefresh={refreshGame}
              />
            )}
            {room.auction && (
              <AuctionGameStage
                key={room.round}
                room={room}
                busy={busy}
                onAction={(action, asHost) => void act(action, asHost)}
                onRefresh={refreshGame}
              />
            )}
            {room.mbtiIntro && room.phase !== "lobby" && (
              <MbtiIntroStage
                key={room.round}
                room={room}
                busy={busy}
                onAction={(action, asHost) => void act(action, asHost)}
              />
            )}
            {room.mbti && room.phase !== "lobby" && (
              <MbtiGameStage
                key={room.round}
                room={room}
                busy={busy}
                onAction={(action, asHost) => void act(action, asHost)}
                onRefresh={refreshGame}
              />
            )}
            {room.phase === "finished" &&
              (room.drawing?.runId || room.clue?.runId || room.snapPang?.runId) && (
                <Link
                  className={styles.primary}
                  href={`/games/${room.id}/results/${room.drawing?.runId ?? room.clue?.runId ?? room.snapPang?.runId}${room.isHost ? "?host=1" : ""}`}
                >
                  이 게임 결과 다시 보기 · 24시간 보관
                </Link>
              )}
            {room.phase === "finished" && (
              <GamePostPlayHub
                room={room}
                busy={busy}
                {...(room.isHost
                  ? {
                      onSwitchGame: () => setSwitchOpen(true),
                      onReplaySameGame: () =>
                        void act({ action: "reset", revision: room.revision }, true),
                    }
                  : {})}
              />
            )}
            {room.phase === "playing" &&
              !room.mbti &&
              !room.mbtiIntro &&
              !room.auction &&
              !room.toast &&
              !room.temperature &&
              !room.drawing &&
              !room.clue &&
              !room.clocktower &&
              !room.racing &&
              !room.iceBrawl &&
              !room.mafia &&
              !room.snapPang && (
                <section className={`${styles.card} ${styles.gameStage}`}>
                  <span className={styles.eyebrow}>PLAY TOGETHER</span>
                  <h2>라운드 {room.round} 진행 중</h2>
                  <p>호스트의 안내에 따라 함께 플레이해주세요.</p>
                  <small>
                    시작 시각{" "}
                    {room.startedAt
                      ? new Intl.DateTimeFormat("ko-KR", {
                          timeZone: "Asia/Seoul",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        }).format(new Date(room.startedAt))
                      : ""}
                  </small>
                </section>
              )}
          </div>
        )}
      </GameRoundActionsTarget.Provider>
      {mobilePlay && <div ref={setActionsTarget} className={styles.roundActions} />}
      {playView && !mobilePlay && guide}
      {!mobilePlay && roomInfo}
      {room.isHost && (room.phase === "finished" || room.phase === "lobby") && (
        <GameSwitchDialog
          open={switchOpen}
          onOpenChange={setSwitchOpen}
          room={room}
          busy={busy}
          onSwitch={async (gameType: SwitchableGameId, startImmediately: boolean) => {
            const fromGame = room.gameType ?? "lobby";
            if (
              (gameType === "racing" || gameType === "ice-brawl") &&
              startImmediately &&
              me.status === "admitted"
            )
              void raceScreen.enter();
            const ok = await act(
              {
                action: "switch-game",
                revision: room.revision,
                gameType,
                startImmediately,
              },
              true,
            );
            if (ok) {
              trackEvent("web_game_switched", {
                fromGame,
                toGame: gameType,
                startImmediately,
                playerCount: room.players.length,
              });
            }
            return ok;
          }}
        />
      )}
      {!mobilePlay && (
        <p className={styles.templateNote}>
          화면을 2분 이상 닫으면 대기실 자리가 해제될 수 있어요. 진행 중인 라운드는 연결이 끊겨도
          자리를 유지해요.
        </p>
      )}
    </div>
  );
}
