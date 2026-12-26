"use client";

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  ArrowRight,
  ChevronsRight,
  Clock3,
  Maximize2,
  Move,
  RotateCw,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  ICE_DURATION_MS,
  iceStandings,
  type IceBrawlView,
  type IceFrame,
} from "@/domain/ice-brawl";
import { useCanEnterFullscreen, type RacingFullscreen } from "@/lib/use-racing-fullscreen";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import { connectIce, blendIce, type IceConnection } from "@/lib/ice-live-client";
import { createIceScene } from "@/lib/ice-brawl-scene";
import { createFlatIce } from "@/lib/ice-brawl-flat";
import styles from "./ice-brawl.module.css";

type Props = {
  game: IceBrawlView;
  room: GameRoomView;
  fullscreen: RacingFullscreen;
  onRefresh: () => void;
};
const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

export function IceBrawlStage({ game, room, fullscreen, onRefresh }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stick = useRef<HTMLSpanElement>(null);
  const board = useRef<HTMLElement>(null);
  const canEnter = useCanEnterFullscreen();
  const sound = useSoundSettings();
  const [mini, setMini] = useState(false);
  const [connection, setConnection] = useState<IceConnection>("connecting");
  const [rows, setRows] = useState(game.standings);
  const [hud, setHud] = useState({
    elapsed: -5000,
    online: 0,
    cooldown: 0,
    out: 0,
    slip: 0,
    magnet: 0,
    shield: 0,
    scored: false,
  });
  const [roster] = useState(game.standings);
  const input = useRef({ pointer: -1, x: 0, y: 0, dash: false, keys: new Set<string>() });
  const me = room.viewer.id;
  const final = game.stage === "result";
  const active = !final && !!me && roster.some((p) => p.id === me);
  const visible = active && !mini;
  const refresh = useEffectEvent(onRefresh);
  const showing = useEffectEvent(() => visible);
  const names = final ? game.standings : rows;
  const mine = names.find((p) => p.id === me);
  const left = Math.max(0, Math.ceil((ICE_DURATION_MS - Math.max(0, hud.elapsed)) / 1000));
  const countdown = Math.ceil(-hud.elapsed / 1000);

  function reset() {
    Object.assign(input.current, { pointer: -1, x: 0, y: 0, dash: false });
    input.current.keys.clear();
    if (stick.current) stick.current.style.transform = "";
  }
  function steer(e: PointerEvent<HTMLButtonElement>) {
    const control = input.current;
    if (e.pointerId !== control.pointer) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2,
      dy = e.clientY - rect.top - rect.height / 2;
    const radius = rect.width * 0.32;
    const norm = Math.max(radius, Math.hypot(dx, dy));
    control.x = dx / norm;
    control.y = dy / norm;
    if (stick.current)
      stick.current.style.transform = `translate(${control.x * radius}px,${control.y * radius}px)`;
  }
  function dash() {
    fullscreen.recover();
    input.current.dash = true;
  }
  useLayoutEffect(() => {
    if (!visible) {
      reset();
      return;
    }
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, [visible, canEnter]);
  useEffect(() => {
    if (visible) return;
    fullscreen.exit();
    board.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [visible, final, fullscreen]);

  // Refresh also covers a phone that lost its socket just before the final tick.
  useEffect(() => {
    if (final) return;
    const deadline = performance.now() + game.endsAt - game.serverNow;
    const interval = setInterval(() => {
      if (performance.now() >= deadline) refresh();
    }, 1000);
    return () => clearInterval(interval);
  }, [game.endsAt, game.serverNow, final]);

  useEffect(() => {
    if (!active || !me) return;
    const surface = canvas.current!;
    const renderer = surface.getContext("webgl2", { antialias: true, alpha: false })
      ? createIceScene(surface, me, roster)
      : createFlatIce(surface, me, roster);
    const portrait = window.matchMedia("(orientation:portrait)");
    const control = input.current;
    const codes = [
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Space",
    ];
    function down(e: KeyboardEvent) {
      if (
        !showing() ||
        portrait.matches ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        !codes.includes(e.code)
      )
        return;
      e.preventDefault();
      if (e.repeat) return;
      fullscreen.recover();
      if (e.code === "Space") control.dash = true;
      else control.keys.add(e.code);
    }
    function up(e: KeyboardEvent) {
      control.keys.delete(e.code);
    }
    const pressed = (a: string, b: string) => Number(control.keys.has(a) || control.keys.has(b));
    function movement() {
      const dash = control.dash;
      control.dash = false;
      if (!showing() || document.hidden || portrait.matches) return { x: 0, y: 0, dash: false };
      return {
        x: control.x || pressed("KeyD", "ArrowRight") - pressed("KeyA", "ArrowLeft"),
        y: control.y || pressed("KeyS", "ArrowDown") - pressed("KeyW", "ArrowUp"),
        dash,
      };
    }
    let previous: IceFrame | undefined, latest: IceFrame | undefined;
    let received = 0,
      lastCount = -1,
      scoredUntil = 0,
      ended = false;
    const live = connectIce(
      room.id,
      room.isHost,
      game.runId,
      movement,
      ({ frame, elapsed, online }) => {
        previous = latest;
        latest = frame;
        received = performance.now();
        const self = frame.players.find((p) => p.id === me)!;
        const prior = previous?.players.find((p) => p.id === me);
        const count = Math.max(0, Math.ceil(-elapsed / 1000));
        if (lastCount !== count && elapsed < 600)
          soundManager.play(count ? "countdown_beep" : "start_chime");
        lastCount = count;
        if (prior && self.score > prior.score) {
          scoredUntil = received + 800;
          soundManager.play("fanfare_win");
        } else if (self.dash && !prior?.dash) soundManager.play("wind_lift");
        if (
          !previous ||
          frame.players.some(
            (p, i) =>
              p.score !== previous?.players[i]?.score || p.falls !== previous?.players[i]?.falls,
          )
        ) {
          setRows(
            iceStandings(
              roster.map((p, i) => ({
                ...p,
                score: frame.players[i]!.score,
                falls: frame.players[i]!.falls,
              })),
            ),
          );
        }
        const { cooldown, out, magnet, shield, slip } = self;
        setHud({
          elapsed,
          online,
          cooldown,
          out,
          magnet,
          shield,
          slip,
          scored: received < scoredUntil,
        });
        if (!ended && elapsed >= ICE_DURATION_MS) {
          ended = true;
          refresh();
        }
      },
      setConnection,
    );

    let raf = 0;
    function draw(time: number) {
      if (latest && showing() && !portrait.matches && !document.hidden)
        renderer.render(previous ? blendIce(previous, latest, time - received) : latest);
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    portrait.addEventListener("change", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
      portrait.removeEventListener("change", reset);
      cancelAnimationFrame(raf);
      live.close();
      renderer.dispose();
    };
  }, [room.id, room.isHost, game.runId, me, roster, active, fullscreen]);

  const message =
    connection === "replaced"
      ? "다른 화면에서 접속했어요"
      : connection === "connecting"
        ? "빙판에 입장 중"
        : connection === "retrying"
          ? "다시 연결 중"
          : !left
            ? "점수 집계 중"
            : countdown > 0
              ? String(countdown)
              : hud.elapsed < 700
                ? "시작!"
                : hud.out
                  ? "잠시 후 복귀"
                  : hud.scored
                    ? "+1점"
                    : "";
  const effect = hud.slip ? "미끄러짐" : hud.magnet ? "자석 발동" : hud.shield ? "무적" : null;
  return (
    <section ref={board} className={styles.results}>
      {active && (
        <dialog
          ref={dialog}
          aria-label="빙판 대난투"
          className={styles.arena}
          onCancel={(e) => {
            e.preventDefault();
            setMini(true);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvas} aria-label="실시간 빙판 경기장" />
          <div className={styles.top}>
            <div className={styles.score}>
              <b>{mine?.rank}위</b> {mine?.score}점{" "}
              <small>
                {hud.online}/{roster.length}명
              </small>
            </div>
            <span className={styles.clock} data-end={left <= 10}>
              <Clock3 size={17} aria-hidden="true" />
              {clock(left)}
            </span>
            <div className={styles.actions}>
              <button
                type="button"
                aria-label={sound.muted ? "소리 켜기" : "음소거"}
                onClick={() => {
                  soundManager.unlockAudio();
                  soundManager.toggleMute();
                }}
              >
                {sound.muted ? (
                  <VolumeX size={19} aria-hidden="true" />
                ) : (
                  <Volume2 size={19} aria-hidden="true" />
                )}
              </button>
              {canEnter && (
                <button
                  type="button"
                  aria-label="전체 화면"
                  onClick={() => void fullscreen.enter()}
                >
                  <Maximize2 size={18} aria-hidden="true" />
                </button>
              )}
              <button type="button" aria-label="순위 보기" onClick={() => setMini(true)}>
                <Trophy size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
          {message && (
            <div
              role="status"
              className={styles.message}
              data-count={connection === "online" && countdown > 0}
            >
              {message}
            </div>
          )}
          <div className={styles.hint}>
            {effect || (countdown > 0 ? "노란 표시가 나예요 · 물에 밀어 넣으면 1점" : null)}
          </div>
          <button
            type="button"
            aria-label="이동 조이스틱"
            className={styles.joystick}
            onPointerDown={(e) => {
              if (input.current.pointer !== -1) return;
              fullscreen.recover();
              e.currentTarget.setPointerCapture(e.pointerId);
              input.current.pointer = e.pointerId;
              steer(e);
            }}
            onPointerMove={steer}
            onLostPointerCapture={(e) => {
              if (input.current.pointer === e.pointerId) {
                Object.assign(input.current, { pointer: -1, x: 0, y: 0 });
                if (stick.current) stick.current.style.transform = "";
              }
            }}
          >
            <span ref={stick}>
              <Move aria-hidden="true" size={24} />
            </span>
          </button>
          <button
            type="button"
            aria-label="돌진"
            className={styles.dash}
            data-ready={!hud.cooldown && !hud.out}
            onPointerDown={dash}
            onClick={(e) => {
              if (!e.detail) dash();
            }}
          >
            <ChevronsRight size={32} strokeWidth={3.2} aria-hidden="true" />
            {hud.cooldown ? (hud.cooldown / 1000).toFixed(1) + "초" : "돌진"}
          </button>
          <small className={styles.keys}>WASD 또는 방향키로 이동 · 스페이스바로 돌진</small>
          <div className={styles.rotate}>
            <Smartphone aria-hidden="true" size={45} />
            <strong>화면을 가로로 돌려주세요</strong>경기는 계속 진행돼요.
            <button type="button" onClick={() => setMini(true)}>
              순위 보기
            </button>
          </div>
        </dialog>
      )}
      <div className={styles.panel}>
        <header>
          <Trophy aria-hidden="true" size={22} />
          <h2>{game.interrupted ? "경기 중단" : final ? "최종 순위" : "실시간 순위"}</h2>
          <span>빙판 대난투</span>
        </header>
        {game.interrupted ? (
          <p>
            참가자들의 경기 기록을 확인할 수 없어 순위를 매기지 않았어요. 다시 한 판을 시작해
            주세요.
          </p>
        ) : (
          <>
            {active && (
              <button
                className={styles.back}
                onClick={() => {
                  void fullscreen.enter();
                  setMini(false);
                }}
              >
                빙판으로 돌아가기 <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
            {!final && (
              <p>
                {active
                  ? "순위를 보는 동안에도 경기는 계속돼요."
                  : "참가자들이 빙판에서 겨루고 있어요."}
              </p>
            )}
            {connection === "replaced" && !final && (
              <button className={styles.back} onClick={() => location.reload()}>
                <RotateCw size={18} aria-hidden="true" />이 기기로 다시 연결
              </button>
            )}
            {(final || active) && (
              <>
                <ol>
                  {names.map((p) => (
                    <li key={p.id} data-self={p.id === me}>
                      <b>{p.rank}위</b>
                      <strong>
                        {p.nickname}
                        {p.id === me && <em>나</em>}
                      </strong>
                      <small>입수 {p.falls}회</small>
                      <b>{p.score}점</b>
                    </li>
                  ))}
                </ol>
                <p>같은 점수라면 물에 덜 빠진 사람이 앞서고, 입수 횟수도 같으면 공동 순위예요.</p>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
