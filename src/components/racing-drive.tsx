"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Flag,
  Maximize2,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCanEnterFullscreen, type RacingFullscreen } from "@/lib/use-racing-fullscreen";
import {
  drive,
  makeCourse,
  MAX_STEPS,
  newDriver,
  STEP_MS,
  TRACK_LENGTH,
  type Steering,
} from "@/domain/racing-engine";
import { renderRace, type RaceCamera } from "@/lib/racing-scene";
import { createRaceField } from "@/domain/racing-field";
import {
  makeStartingGrid,
  raceCountdown,
  RACE_COUNTDOWN_SECONDS,
  type RacingStanding,
} from "@/domain/racing-game";
import { connectRace } from "@/lib/racing-live-client";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import styles from "./racing.module.css";

function SoundButton() {
  const settings = useSoundSettings();
  return (
    <button
      type="button"
      className={styles.icon}
      aria-label={settings.muted ? "소리 켜기" : "음소거"}
      onClick={() => {
        soundManager.unlockAudio();
        soundManager.toggleMute();
      }}
    >
      {settings.muted ? (
        <VolumeX aria-hidden="true" size={20} />
      ) : (
        <Volume2 aria-hidden="true" size={20} />
      )}
    </button>
  );
}

function CameraPicker({
  camera,
  change,
}: {
  camera: RaceCamera;
  change: (mode: RaceCamera) => void;
}) {
  return (
    <div className={styles.camera} role="group" aria-label="카메라 시점" title="시점 변경 (C)">
      <Camera aria-hidden="true" size={18} />
      <button type="button" aria-pressed={camera === "cockpit"} onClick={() => change("cockpit")}>
        1인칭
      </button>
      <button type="button" aria-pressed={camera === "chase"} onClick={() => change("chase")}>
        3인칭
      </button>
    </div>
  );
}

export function useRaceCamera() {
  const [camera, setCamera] = useState<RaceCamera>("chase");
  useEffect(() => {
    try {
      if (localStorage.getItem("sliper:racing:camera") === "cockpit") setCamera("cockpit");
    } catch {
      /* Storage is optional in private browsing. */
    }
  }, []);
  function change(mode: RaceCamera) {
    setCamera(mode);
    try {
      localStorage.setItem("sliper:racing:camera", mode);
    } catch {
      /* Keep the in-memory preference. */
    }
  }
  return { camera, change };
}

function RotatePrompt() {
  return (
    <div className={styles.rotate} role="status">
      <Smartphone aria-hidden="true" size={42} />
      <strong>화면을 가로로 돌려주세요</strong>
      <p>
        레이스는 계속 진행돼요.
        <br />
        화면이 그대로라면 회전 잠금을 풀어주세요.
      </p>
    </div>
  );
}

type DriveProps = ReturnType<typeof useRaceCamera> & {
  runId: string;
  roomId: string;
  self: string;
  host: boolean;
  standings: readonly RacingStanding[];
  raceStart: number;
  onMissed: () => void;
  seed: number;
  fullscreen: RacingFullscreen;
  minimized: boolean;
  onMinimize: () => void;
  onFinish: (inputs: string) => void;
};

export function RacingDrive({
  runId,
  roomId,
  self,
  host,
  standings,
  raceStart,
  onMissed,
  seed,
  fullscreen,
  minimized,
  onMinimize,
  onFinish,
  camera,
  change,
}: DriveProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canEnterFullscreen = useCanEnterFullscreen();
  const canvas = useRef<HTMLCanvasElement>(null);
  const controls = useRef(new Map<string, Steering>());
  const [unavailable, setUnavailable] = useState(false);
  const [hud, setHud] = useState({
    speed: 0,
    meters: 0,
    time: 0,
    count: RACE_COUNTDOWN_SECONDS,
    turbo: false,
    hit: false,
    boosts: 0,
    rank: null as number | null,
    rivals: [] as { id: string; distance: number }[],
  });
  const settings = useEffectEvent(() => ({ camera, minimized, raceStart, standings }));
  const miss = useEffectEvent(onMissed);
  const toggleCamera = useEffectEvent(() => change(camera === "cockpit" ? "chase" : "cockpit"));
  const finish = useEffectEvent(onFinish);

  useLayoutEffect(() => {
    if (minimized) {
      controls.current.clear();
      return;
    }
    // Android Chrome can put the fullscreen root above an already-open dialog.
    // Restore the modal's top-layer order without restarting the race or losing held keys.
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, [minimized, canEnterFullscreen]);

  useEffect(() => {
    const target = canvas.current!;
    const ctx = target.getContext("2d", { alpha: false });
    if (!ctx) {
      setUnavailable(true);
      return;
    }
    const upright = window.matchMedia("(orientation: portrait)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const keys = controls.current;
    const reset = () => keys.clear();
    function keydown(e: KeyboardEvent) {
      if (settings().minimized || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === "KeyC" && !e.repeat) toggleCamera();
      const left = e.code === "KeyA" || e.code === "ArrowLeft";
      const right = e.code === "KeyD" || e.code === "ArrowRight";
      if (!(left || right)) return;
      e.preventDefault();
      if (!e.repeat && !upright.matches) {
        fullscreen.recover();
        keys.set(e.code, left ? "1" : "2");
      }
    }
    const keyup = (e: KeyboardEvent) => keys.delete(e.code);
    let width = 0,
      height = 0;
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = target.clientWidth;
      height = target.clientHeight;
      target.width = Math.round(width * ratio);
      target.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    });
    resize.observe(target);
    const course = makeCourse(seed);
    const grid = makeStartingGrid(settings().standings, self);
    const field = createRaceField(self, settings().standings, course);
    const live = connectRace(roomId, host, runId, field.update);
    const car = newDriver();
    let inputs = "";
    const saveKey = "sliper:racing:" + runId;
    try {
      const stored = sessionStorage.getItem(saveKey);
      if (stored && stored.length <= MAX_STEPS && /^[012]+$/.test(stored)) inputs = stored;
    } catch {
      /* A fresh session coasts from the common start. */
    }
    let drove = inputs.length > 0;
    let frame = 0;
    let lastCount = 0;
    let lastHud = -Infinity;
    let oldLane = 0,
      oldDistance = 0;
    function animate(now: number) {
      const { camera, minimized, raceStart, standings } = settings();
      const active = !minimized && !upright.matches && !document.hidden;
      // The room clock keeps running while the standings or another tab is open.
      const elapsed = now - raceStart;
      const count = raceCountdown(elapsed);
      if (active && count !== lastCount) {
        soundManager.play(count ? "countdown_beep" : "start_chime");
        lastCount = count;
      }
      const steps = Math.max(0, Math.min(MAX_STEPS, Math.floor(elapsed / STEP_MS)));
      const direction = active ? (Array.from(keys.values()).at(-1) ?? "0") : "0";
      const before = car.steps;
      if (active && elapsed >= 0 && steps - car.steps <= 3 && car.timeMs === null) drove = true;
      while (car.steps < steps && car.timeMs === null) {
        oldLane = car.lane;
        oldDistance = car.distance;
        // Never apply a newly pressed key retroactively to a suspended frame.
        const input =
          (inputs[car.steps] as Steering | undefined) ?? (steps - car.steps > 3 ? "0" : direction);
        if (car.steps >= inputs.length) inputs += input;
        drive(car, input, course);
      }
      if (drove && before !== car.steps) {
        try {
          sessionStorage.setItem(saveKey, inputs);
        } catch {
          /* Memory-only mode. */
        }
      }
      live.send(count ? "" : inputs, now, car.timeMs !== null);
      if (car.timeMs !== null) {
        if (drove) {
          soundManager.play("fanfare_win");
          finish(inputs);
        } else miss();
        return;
      }
      if (active && width && height) {
        if (before !== car.steps && car.turbo === 30) soundManager.play("wind_lift");
        if (before !== car.steps && car.impact === 16) soundManager.play("metal_clank");
        const mix = elapsed > 0 ? elapsed / STEP_MS - car.steps : 0;
        const preview = {
          ...car,
          lane: oldLane + (car.lane - oldLane) * mix,
          distance: oldDistance + (car.distance - oldDistance) * mix,
        };
        const { rivals, rank } = field.sample(now, elapsed, preview.distance, standings);
        renderRace(
          ctx!,
          width,
          height,
          camera,
          preview,
          course,
          reduced.matches,
          rivals,
          grid,
          elapsed,
        );
        if (now - lastHud >= 50) {
          lastHud = now;
          setHud({
            count,
            time: Math.max(0, elapsed),
            speed: elapsed > 0 ? Math.round(car.speed * 3.6) : 0,
            meters: Math.floor(car.distance),
            turbo: !!car.turbo,
            hit: !!car.impact,
            boosts: car.boosts,
            rank,
            rivals,
          });
        }
      }
      frame = requestAnimationFrame(animate);
    }
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    upright.addEventListener("change", reset);
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      live.close();
      resize.disconnect();
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
      upright.removeEventListener("change", reset);
      reset();
    };
  }, [seed, runId, roomId, host, self, fullscreen]);

  return (
    <dialog
      className={styles.drive}
      ref={dialog}
      aria-label="코스트 러시 레이스"
      onCancel={(e) => {
        e.preventDefault();
        onMinimize();
      }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={
          hud.count
            ? `출발선에 정차한 차량 ${standings.length}대`
            : camera === "chase"
              ? "3인칭 추격 시점의 해안도로"
              : "1인칭 운전석 시점의 해안도로"
        }
      />
      <div
        className={styles.hud}
        data-grid-size={hud.count ? standings.length : undefined}
        data-race-countdown={hud.count}
        inert={unavailable}
      >
        <div className={styles.top}>
          <div
            className={styles.time}
            data-live-rivals={hud.rivals.length}
            data-race-rank={hud.rank ?? ""}
          >
            <b>
              {(hud.time / 1000).toFixed(2)}
              <small> 초</small>
            </b>
            <span aria-label="실시간 순위">
              {hud.count
                ? standings.length + "명 출전"
                : hud.rank
                  ? hud.rank + "위 / " + standings.length
                  : "연결 중"}
            </span>
          </div>
          <div className={styles.progress}>
            <span>
              <Flag aria-hidden="true" size={15} /> {TRACK_LENGTH - hud.meters} m
            </span>
            <div className={styles.route}>
              <progress aria-label="주행 거리" max={TRACK_LENGTH} value={hud.meters} />
              {hud.rivals.map((rival) => (
                <i
                  key={rival.id}
                  aria-hidden="true"
                  style={{ left: (rival.distance / TRACK_LENGTH) * 100 + "%" }}
                />
              ))}
              <i
                aria-hidden="true"
                className={styles.mine}
                style={{ left: (hud.meters / TRACK_LENGTH) * 100 + "%" }}
              />
            </div>
          </div>
          <CameraPicker camera={camera} change={change} />
          <SoundButton />
          {canEnterFullscreen && (
            <button
              type="button"
              className={styles.icon}
              aria-label="전체화면으로 전환"
              onClick={() => void fullscreen.enter()}
            >
              <Maximize2 aria-hidden="true" size={20} />
            </button>
          )}
          <button
            type="button"
            className={styles.icon}
            aria-label="게임방 순위 보기"
            onClick={onMinimize}
          >
            <Trophy aria-hidden="true" size={20} />
          </button>
        </div>
        {hud.count > 0 && <span className={styles.hint}>좌우로 이동해 파란 가속판을 밟으세요</span>}
        <div className={styles.count} aria-live="polite" aria-atomic="true">
          {hud.count > 0 ? (
            <>
              <strong aria-label={`출발까지 ${hud.count}초`}>{hud.count}</strong>
            </>
          ) : hud.time < 660 ? (
            <strong>GO!</strong>
          ) : null}
        </div>
        <div className={styles.bottom}>
          {(["1", "2"] as const).map((side) => (
            <button
              type="button"
              className={styles.steer}
              key={side}
              aria-label={side === "1" ? "왼쪽으로 이동" : "오른쪽으로 이동"}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                if (e.pointerType === "mouse") fullscreen.recover();
                e.currentTarget.setPointerCapture(e.pointerId);
                controls.current.set(String(e.pointerId), side);
              }}
              onLostPointerCapture={(e) => controls.current.delete(String(e.pointerId))}
              onPointerUp={(e) => {
                controls.current.delete(String(e.pointerId));
                if (e.pointerType !== "mouse") fullscreen.recover();
              }}
              onPointerCancel={(e) => controls.current.delete(String(e.pointerId))}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") controls.current.set(e.code, side);
              }}
            >
              {side === "1" ? <ArrowLeft aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
            </button>
          ))}
          <div className={styles.speed} data-effect={hud.hit ? "hit" : hud.turbo ? "boost" : ""}>
            <span>{hud.hit ? "충돌" : hud.turbo ? "터보" : "가속판 " + hud.boosts}</span>
            <strong>{hud.speed}</strong>
            <small>km/h</small>
          </div>
        </div>
      </div>
      <div className={styles.portrait} inert={unavailable}>
        <RotatePrompt />
        {hud.count > 0 && <span>출발까지 {hud.count}초</span>}
        <button type="button" className={styles.secondary} onClick={onMinimize}>
          게임방 보기
        </button>
      </div>
      {unavailable && (
        <div className={styles.unavailable}>
          <p>주행 화면을 불러올 수 없어요. 브라우저를 다시 열어주세요.</p>
          <button type="button" className={styles.secondary} onClick={onMinimize}>
            돌아가기
          </button>
        </div>
      )}
    </dialog>
  );
}
