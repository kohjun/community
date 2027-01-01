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
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { formatDateTime } from "@/lib/ui-format";
import { isGameResultReady } from "@/domain/game-share-card";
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
const WitnessStage = dynamic(() => import("./witness-stage").then((mod) => mod.WitnessStage), {
  loading: () => null,
});
const SecretMissionStage = dynamic(
  () => import("./secret-mission-stage").then((mod) => mod.SecretMissionStage),
  { loading: () => null },
);
const FoleyStage = dynamic(() => import("./foley-stage").then((mod) => mod.FoleyStage), {
  loading: () => null,
});
const phases = {
  lobby: "대기실",
  playing: "게임 진행 중",
  finished: "라운드 종료",
  closed: "종료된 방",
};
export function GameRoomLobby({ roomId, host }: { roomId: string; host: boolean }) {
  const [room, setRoom] = useState<GameRoomView | null>(null),
    [nickname, setNickname] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [copied, setCopied] = useState(false),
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
  const narrow = useMediaQuery("(max-width: 720px)");
  const playHeading = useRef<HTMLHeadingElement>(null);
  const playContent = useRef<HTMLDivElement>(null);
  const [actionsTarget, setActionsTarget] = useState<HTMLDivElement | null>(null);
  const playView =
    room !== null &&
    (room.phase === "playing" || room.phase === "finished") &&
    (room.isHost || room.viewer.status === "admitted");
  const mobilePlay = playView && narrow === true;
  const [infoOpen, setInfoOpen] = useState(false);
  const infoToggle = useRef<HTMLButtonElement>(null);
  const showRoomInfo = mobilePlay && infoOpen;
  useEdge(mobilePlay ? room?.phase : null, () => setInfoOpen(false));
  const roundStep =
    room?.racing?.stage ??
    room?.iceBrawl?.stage ??
    room?.witness?.stage ??
    room?.secretMission?.stage ??
    room?.foley?.stage ??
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
  const turn = room?.witness?.turn ?? room?.temperature?.turn ?? room?.toast?.turn;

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
      setError(
        e instanceof Error
          ? e.message
          : "게임방 변경 내용을 저장하지 못했어요. 연결을 확인해주세요.",
      );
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
      setCopied(true);
      setNotice("");
    } catch {
      setCopied(false);
      setNotice("링크를 복사하지 못했어요. 참가 링크를 선택해 복사해주세요.");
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
    variant: room?.gameType === "foley" && room.phase === "lobby" ? "lobby" : null,
    scope: "context",
    ...(room ? { role: room.isHost ? "host" : "player" } : {}),
  });
  useEdge(room ? room.players.length : null, (next, prev) => {
    if (prev !== null && next !== null && next > prev && current.current?.phase === "lobby") {
      juice.sig("door_chime", { gameId: "lobby" });
    }
  });
  useEdge(room ? room.viewer.ready : null, (next, prev) => {
    if (room?.gameType === "foley" && room.phase !== "lobby") return;
    if (prev === false && next === true) juice.morph();
    else if (prev === true && next === false) juice.tap();
  });
  useEdge(room?.isHost && room.phase === "lobby" ? room.canStart : null, (next, prev) => {
    if (prev === false && next === true) juice.combo(0);
  });
  useEdge(room?.gameType ?? null, (next, prev) => {
    if (next === "foley" && room?.phase !== "lobby") return;
    if (prev && next && next !== prev) juice.morph();
  });
  useEdge(room?.phase ?? null, (next, prev) => {
    if (prev === null) return;
    if (next === "playing" && prev !== "playing") {
      // Racing and ice cue GO after the countdown. Foley opens the recording screen.
      const game = room?.gameType;
      juice.start({ silent: game === "racing" || game === "ice-brawl" || game === "foley" });
      return;
    }
    // Free rooms have no game stage of their own, so the room celebrates the finish.
    if (next === "finished" && prev === "playing") {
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
  if (!room && !error) return <LoadingSkeleton label="게임방에 연결하는 중" />;
  if (!room)
    return (
      <div className={styles.screen}>
        <section className={`${styles.card} ${styles.center}`} aria-live="polite">
          <Gamepad2 size={36} aria-hidden="true" />
          <h1>게임방에 입장하지 못했어요</h1>
          <p>{error}</p>
          <button className={styles.primary} onClick={() => setAttempt((v) => v + 1)}>
            다시 연결하기
          </button>
          {host && (
            <Link href={`/login?returnTo=${encodeURIComponent(`/games/${roomId}?host=1`)}`}>
              호스트 계정으로 로그인
            </Link>
          )}
          <Link href="/games">웹게임 목록 보기</Link>
        </section>
      </div>
    );
  const me = room.viewer,
    inactive = ["left", "kicked"].includes(me.status) || room.phase === "closed";
  const needsProfile =
    !me.nickname ||
    nickname.trim() !== me.nickname ||
    (room.gameType === "mbti-intro" &&
      (!room.mbtiIntro?.myMbti || myMbti !== room.mbtiIntro.myMbti));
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
          <UsersRound size={18} aria-hidden="true" />
          <strong>{room.players.length}명</strong> 입장
          {room.phase !== "lobby" && <> (정원 {room.capacity}명)</>}
        </span>
        <span>
          <CheckCheck size={18} aria-hidden="true" />
          <strong>{room.readyCount}명</strong> 준비
        </span>
        <span>
          <strong>{room.waitingCount}명</strong> 대기
        </span>
      </div>
      <div className={styles.liveGrid}>
        <section className={styles.card}>
          <div className={styles.sectionTitle}>
            <h2>{room.phase === "lobby" ? "플레이어" : "이번 라운드 플레이어"}</h2>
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
                  {!p.online && <small>연결 끊김</small>}
                </div>
                {room.phase === "lobby" && (
                  <span className={styles.readyMark} data-ready={p.ready}>
                    {p.ready ? (
                      <>
                        <Check size={14} aria-hidden="true" /> 준비
                      </>
                    ) : (
                      "대기"
                    )}
                  </span>
                )}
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
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!room.players.length && (
            <div className={styles.empty}>
              <UsersRound size={30} aria-hidden="true" />
              <h3>참가자를 기다리는 중이에요</h3>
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
                  <Crown size={19} aria-hidden="true" /> 방장 메뉴
                </h2>
              </div>
              {room.phase === "lobby" && me.status === "host" && (
                <p className={styles.description}>방장도 참가하면 정원에 포함돼요.</p>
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
                      <Gamepad2 size={17} aria-hidden="true" /> 플레이어로 참가
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.secondary}
                      disabled={busy}
                      onClick={() => void act({ action: "leave" })}
                    >
                      <LogOut size={16} aria-hidden="true" /> 플레이어 참가 취소
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={() => setSwitchOpen(true)}
                  >
                    <Shuffle size={16} aria-hidden="true" /> 다른 게임으로 바꾸기
                  </button>
                </>
              )}
              {room.phase === "playing" && (
                <button
                  className={styles.secondary}
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        room.drawing || room.clue
                          ? "지금 게임을 중단할까요? 지금까지의 그림과 완료된 결과는 참가자에게 남아요."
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
                              : room.foley
                                ? "상영과 투표를 중단하고 제출된 녹음을 삭제할까요?"
                                : room.secretMission
                                  ? "몰래 미션을 중단하면 점수를 집계하지 않고 모든 기록을 지워요. 중단할까요?"
                                  : "현재 라운드를 종료할까요?",
                      )
                    )
                      void act({ action: "finish", revision: room.revision }, true);
                  }}
                >
                  {room.drawing ||
                  room.clue ||
                  room.secretMission ||
                  room.foley ||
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
              {room.phase === "finished" && !isGameResultReady(room) && (
                <>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => setSwitchOpen(true)}
                  >
                    <Shuffle size={18} aria-hidden="true" />
                    다른 게임으로 바꾸기
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={() => void act({ action: "reset", revision: room.revision }, true)}
                  >
                    <RefreshCw size={18} aria-hidden="true" />
                    같은 게임 다시 준비하기
                  </button>
                </>
              )}
            </>
          )}
          {room.isHost && (me.status === "host" || room.phase !== "lobby") ? null : inactive ? (
            <div className={styles.center}>
              <LogOut size={30} aria-hidden="true" />
              <h2>
                {me.status === "kicked"
                  ? "입장이 제한됐어요"
                  : room.phase === "closed"
                    ? "게임방이 종료됐어요"
                    : "게임방에서 나왔어요"}
              </h2>
              {me.status === "kicked" && <p>방장에게 문의해주세요.</p>}
              {me.status === "left" && room.phase !== "closed" && (
                <button className={styles.primary} onClick={() => setAttempt((v) => v + 1)}>
                  다시 입장하기
                </button>
              )}
              <Link href="/games">새 게임방 만들기</Link>
            </div>
          ) : me.status === "waiting" ? (
            <div className={styles.queueCard} aria-live="polite">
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
                <h2>{room.isHost ? "내 참가 준비" : "참가 준비"}</h2>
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
                      게임이 끝나면 이 방 참가자들에게 공개돼요. E 외향, I 내향, S 감각, N 직관, T
                      사고, F 감정, J 판단, P 인식
                    </small>
                  </label>
                )}
                <button
                  className={needsProfile ? styles.primary : styles.secondary}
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
                className={needsProfile || me.ready ? styles.secondary : styles.primary}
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
                    <CheckCheck size={18} aria-hidden="true" />
                    준비 취소
                  </>
                ) : (
                  <>
                    <Check size={18} aria-hidden="true" />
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
          ) : null}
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
                    : `최소 ${room.minPlayers}명이 입장하고 모두 준비해야 시작할 수 있어요.`}
              </p>
              {room.auction && room.players.length >= room.auction.settings.maxRounds && (
                <p className={styles.error}>
                  라운드 수보다 참가자가 적어야 해요. 위의 ‘설정 변경’에서 라운드 수를 늘려주세요.
                </p>
              )}
              <button
                className={
                  me.status === "admitted" && (needsProfile || !me.ready)
                    ? styles.secondary
                    : styles.primary
                }
                disabled={busy || !room.canStart}
                onClick={() => {
                  if ((room.racing || room.iceBrawl) && me.status === "admitted")
                    void raceScreen.enter();
                  void act({ action: "start", revision: room.revision }, true).then((ok) => {
                    if (ok) trackEvent("web_game_started", { gameType: room.gameType ?? "lobby" });
                  });
                }}
              >
                <Play size={18} aria-hidden="true" />
                게임 시작
              </button>
            </>
          )}
          {!playView && error && (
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
              <div className={styles.inviteLink}>
                <label>
                  참가 링크
                  <input
                    aria-label="참가 링크"
                    readOnly
                    value={
                      typeof window === "undefined"
                        ? ""
                        : gameJoinUrl(window.location.origin, roomId)
                    }
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </label>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => void copy()}
                  onBlur={() => setCopied(false)}
                  aria-live="polite"
                >
                  {copied ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  {copied ? "링크 복사됨" : "참가 링크 복사"}
                </button>
              </div>
              {!room.isHost && (
                <button
                  className={styles.subtle}
                  disabled={busy}
                  onClick={() => {
                    if (confirm("게임방에서 나갈까요? 다시 입장하면 대기열 마지막에 연결돼요."))
                      void act({ action: "leave" });
                  }}
                >
                  <LogOut size={15} aria-hidden="true" />방 나가기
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
    <div
      className={playView ? styles.screen + " " + styles.playView : styles.screen}
      onKeyDown={(event) => {
        if (
          !showRoomInfo ||
          event.key !== "Escape" ||
          event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('[role="dialog"]'))
        )
          return;
        setInfoOpen(false);
        infoToggle.current?.focus();
      }}
    >
      <JuiceLayer scope="viewport" />
      <div className={styles.breadcrumb}>
        <Link href="/games">
          웹게임 목록 <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <header className={styles.roomHeader}>
        {mobilePlay && (
          <Link className={styles.playBack} href="/games" aria-label="웹게임 목록">
            <ChevronLeft size={21} aria-hidden="true" />
          </Link>
        )}
        <div>
          <h1 ref={playHeading} tabIndex={mobilePlay ? -1 : undefined}>
            {room.title}
          </h1>
          <p role="status">
            <Gamepad2 size={17} aria-hidden="true" /> {room.round}라운드 {phases[room.phase]}
            {!connected && <span>연결 확인 중</span>}
          </p>
        </div>
        {mobilePlay && (
          <button
            type="button"
            className={styles.playInfoButton}
            ref={infoToggle}
            aria-controls="room-details"
            aria-expanded={showRoomInfo}
            onClick={() => setInfoOpen(!showRoomInfo)}
          >
            {showRoomInfo ? "방 정보 닫기" : "방 정보"}
          </button>
        )}
      </header>
      {mobilePlay && (
        <section
          id="room-details"
          className={styles.roomInfoPanel}
          hidden={!showRoomInfo}
          aria-label="방 정보"
        >
          {showRoomInfo && (
            <>
              {guide}
              {roomInfo}
            </>
          )}
        </section>
      )}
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
            hidden={showRoomInfo}
            className={styles.playContent}
            data-game-phase={playView ? room.phase : undefined}
          >
            {room.foley && (
              <FoleyStage
                key={room.foley.runId}
                game={room.foley}
                room={room}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
                onRecorded={apply}
              />
            )}
            {room.secretMission && room.secretMission.stage !== "lobby" && (
              <SecretMissionStage
                key={room.secretMission.runId}
                game={room.secretMission}
                room={room}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
            {room.witness && (
              <WitnessStage
                key={room.witness.runId}
                game={room.witness}
                room={room}
                busy={busy}
                onAction={act}
                onRefresh={refreshGame}
              />
            )}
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
                  className={styles.secondary}
                  href={`/games/${room.id}/results/${room.drawing?.runId ?? room.clue?.runId ?? room.snapPang?.runId}${room.isHost ? "?host=1" : ""}`}
                >
                  게임 결과 다시 보기 (24시간 보관)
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
              !room.witness &&
              !room.secretMission &&
              !room.foley &&
              !room.mafia &&
              !room.snapPang && (
                <section className={`${styles.card} ${styles.gameStage}`}>
                  <Gamepad2 size={34} aria-hidden="true" />
                  <h2>라운드 {room.round} 진행 중</h2>
                  <p>호스트의 안내에 따라 함께 플레이해주세요.</p>
                  <small>
                    시작 시각 {room.startedAt ? formatDateTime(room.startedAt, "second") : ""}
                  </small>
                </section>
              )}
          </div>
        )}
      </GameRoundActionsTarget.Provider>
      {mobilePlay && (
        <div ref={setActionsTarget} hidden={showRoomInfo} className={styles.roundActions} />
      )}
      {playView && !mobilePlay && guide}
      {!mobilePlay && roomInfo}
      {room.isHost && (room.phase === "finished" || room.phase === "lobby") && (
        <GameSwitchDialog
          open={switchOpen}
          onOpenChange={setSwitchOpen}
          room={room}
          busy={busy}
          onSwitch={async (gameType: SwitchableGameId, startImmediately: boolean, foleyFilm) => {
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
                ...(foleyFilm ? { foleyFilm } : {}),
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
          화면을 2분 이상 닫으면 대기실 자리가 해제될 수 있어요. 진행 중인 라운드에서는 연결이
          끊겨도 자리를 유지해요.
        </p>
      )}
    </div>
  );
}
