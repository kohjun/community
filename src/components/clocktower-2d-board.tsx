"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type MutableRefObject } from "react";
import {
  CLOCKTOWER_WIN_RULE_META,
  clocktowerOutcomeHeadline,
  resolveClocktowerOutcome,
  type ClocktowerWinRule,
} from "@/domain/clocktower-game";
import type { GameGlyph } from "@/domain/game-glyphs";
import {
  FINISH_GATE_Y,
  FIXED_DT,
  HOPPER_GATE_HALF_SPAN,
  HOPPER_GATE_Y,
  MARBLE_RADIUS,
  TOWER_HALF_W,
  TOWER_TOP_Y,
  getClocktowerLiveOrder,
  stepClocktowerFixed,
  type ClocktowerMarbleSim,
  type ClocktowerSimEvent,
  type ClocktowerWorld,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import { GameMark } from "./party-game-marks";
import styles from "./clocktower-stage.module.css";

export interface ClocktowerHudSnapshot {
  elapsedMs: number;
  finishedCount: number;
  totalCount: number;
  slowMoActive: boolean;
  completed: boolean;
  liveStandings: {
    id: string;
    label: string;
    color: string;
    playerId: string | null;
    finished: boolean;
    finishMs: number;
  }[];
  latestEvent: ClocktowerSimEvent | null;
}

interface Shockwave {
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
  startR: number;
  endR: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  maxAge: number;
  kind: "spark" | "confetti" | "beam";
  rot: number;
  vrot: number;
}

interface ArrivalSlotDef {
  id: string;
  title: string;
  icon?: GameGlyph;
  subtitle: string;
  tone: "winner" | "penalty" | "safe" | "neutral";
  entries: { id: string; label: string; color: string; rank: number }[];
  lit: boolean;
}

const WORLD_MIN_X = -TOWER_HALF_W - 0.55;
const WORLD_MAX_X = TOWER_HALF_W + 0.55;
const WORLD_MIN_Y = FINISH_GATE_Y - 0.5;
const WORLD_MAX_Y = TOWER_TOP_Y + 2.15;
const WORLD_W = WORLD_MAX_X - WORLD_MIN_X;
const WORLD_H = WORLD_MAX_Y - WORLD_MIN_Y;

const FONT_STACK =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function buildArrivalSlots(
  winRule: ClocktowerWinRule,
  pickCount: number,
  totalCount: number,
  finished: { id: string; label: string; color: string; finishMs: number }[],
  completed: boolean,
): ArrivalSlotDef[] {
  const ranked = finished.map((item, idx) => ({ ...item, rank: idx + 1 }));

  if (winRule === "last") {
    const safe = ranked.filter((r) => r.rank <= Math.max(1, totalCount - 2));
    const closeCall = totalCount >= 3 ? ranked.filter((r) => r.rank === totalCount - 1) : [];
    const lastEntry = ranked.filter((r) => r.rank === totalCount);
    return [
      {
        id: "safe",
        title: "생존 구역",
        icon: "check",
        subtitle: safe.length > 0 ? `${safe.length}개 통과` : "먼저 도착하면 통과",
        tone: "safe",
        entries: safe.slice(0, 3),
        lit: safe.length > 0,
      },
      ...(totalCount >= 3
        ? [
            {
              id: "close",
              title: "아슬아슬 세이프",
              icon: "pulse" as const,
              subtitle: closeCall[0] ? `${closeCall[0].label}` : `${totalCount - 1}위 도착`,
              tone: "neutral" as const,
              entries: closeCall,
              lit: closeCall.length > 0,
            },
          ]
        : []),
      {
        id: "penalty",
        title: "꼴등 당첨",
        icon: "target",
        subtitle: lastEntry[0] ? `${lastEntry[0].label} 당첨!` : "최후 1인 벌칙·내기",
        tone: "penalty",
        entries: lastEntry,
        lit: completed && lastEntry.length > 0,
      },
    ];
  }

  if (winRule === "first") {
    const first = ranked.filter((r) => r.rank === 1);
    const second = ranked.filter((r) => r.rank === 2);
    const rest = ranked.filter((r) => r.rank >= 3);
    return [
      {
        id: "first",
        title: "1등 당첨",
        icon: "trophy",
        subtitle: first[0] ? `${first[0].label} 확정!` : "가장 먼저 도착",
        tone: "winner",
        entries: first,
        lit: first.length > 0,
      },
      {
        id: "second",
        title: "2위",
        icon: "medal",
        subtitle: second[0] ? second[0].label : "아쉬운 2등",
        tone: "safe",
        entries: second,
        lit: second.length > 0,
      },
      {
        id: "rest",
        title: "도착 대기",
        subtitle: rest.length > 0 ? `${rest.length}개 도착` : "3위 이하",
        tone: "neutral",
        entries: rest.slice(0, 2),
        lit: false,
      },
    ];
  }

  if (winRule === "top-n") {
    const picked = ranked.filter((r) => r.rank <= pickCount);
    const rest = ranked.filter((r) => r.rank > pickCount);
    return [
      {
        id: "top-n",
        title: `상위 ${pickCount}명 당첨`,
        icon: "target",
        subtitle:
          picked.length > 0 ? picked.map((p) => p.label).join(", ") : `선착순 ${pickCount}명 선정`,
        tone: "winner",
        entries: picked.slice(0, 4),
        lit: picked.length >= pickCount,
      },
      {
        id: "rest",
        title: "일반 도착",
        subtitle: rest.length > 0 ? `${rest.length}개 도착` : `${pickCount + 1}위 이후`,
        tone: "neutral",
        entries: rest.slice(0, 3),
        lit: false,
      },
    ];
  }

  if (winRule === "bottom-n") {
    const cutoff = Math.max(1, totalCount - pickCount);
    const safe = ranked.filter((r) => r.rank <= cutoff);
    const picked = ranked.filter((r) => r.rank > cutoff);
    return [
      {
        id: "safe",
        title: `생존 (1~${cutoff}위)`,
        icon: "check",
        subtitle: safe.length > 0 ? `${safe.length}명 통과` : "먼저 도착하면 면제",
        tone: "safe",
        entries: safe.slice(0, 3),
        lit: safe.length > 0,
      },
      {
        id: "bottom-n",
        title: `하위 ${pickCount}명 당첨`,
        icon: "target",
        subtitle:
          picked.length > 0 ? picked.map((p) => p.label).join(", ") : `마지막 ${pickCount}명 벌칙`,
        tone: "penalty",
        entries: picked.slice(0, 4),
        lit: completed && picked.length > 0,
      },
    ];
  }

  // ranking mode
  return [
    {
      id: "r1",
      title: "1위",
      icon: "trophy",
      subtitle: ranked[0]?.label ?? "대기 중",
      tone: "winner",
      entries: ranked.slice(0, 1),
      lit: Boolean(ranked[0]),
    },
    {
      id: "r2",
      title: "2위",
      icon: "medal",
      subtitle: ranked[1]?.label ?? "대기 중",
      tone: "safe",
      entries: ranked.slice(1, 2),
      lit: Boolean(ranked[1]),
    },
    {
      id: "r3",
      title: "3위",
      icon: "medal",
      subtitle: ranked[2]?.label ?? "대기 중",
      tone: "neutral",
      entries: ranked.slice(2, 3),
      lit: Boolean(ranked[2]),
    },
  ];
}

function drawGearShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hubR: number,
  toothLen: number,
  toothCount: number,
  angle: number,
) {
  ctx.beginPath();
  const step = (Math.PI * 2) / toothCount;
  for (let i = 0; i < toothCount; i++) {
    const a0 = angle + i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;
    const outerR = hubR + toothLen;
    if (i === 0) ctx.moveTo(cx + Math.cos(a0) * hubR, cy - Math.sin(a0) * hubR);
    ctx.lineTo(cx + Math.cos(a1) * hubR, cy - Math.sin(a1) * hubR);
    ctx.lineTo(cx + Math.cos(a2) * outerR, cy - Math.sin(a2) * outerR);
    ctx.lineTo(cx + Math.cos(a3) * outerR, cy - Math.sin(a3) * outerR);
    ctx.lineTo(cx + Math.cos(a4) * hubR, cy - Math.sin(a4) * hubR);
  }
  ctx.closePath();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Paint the invariant glass, number and shadow once per marble at the board's pixel density. */
function createMarbleSprite(
  radius: number,
  color: string,
  glyph: string,
  isMe: boolean,
  dpr: number,
) {
  const canvas = document.createElement("canvas");
  const halfSize = Math.ceil(radius + 8);
  const size = halfSize * 2;
  canvas.width = canvas.height = Math.ceil(size * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const pixelScale = canvas.width / size;
  ctx.setTransform(pixelScale, 0, 0, pixelScale, canvas.width / 2, canvas.height / 2);
  ctx.beginPath();
  ctx.arc(1.5, 2.5, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(23, 59, 93, 0.24)";
  ctx.fill();
  const glass = ctx.createRadialGradient(
    -radius * 0.32,
    -radius * 0.35,
    radius * 0.08,
    0,
    0,
    radius,
  );
  glass.addColorStop(0, "#FFFFFF");
  glass.addColorStop(0.28, color);
  glass.addColorStop(1, color);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = isMe ? "#EDF8FF" : "#FFFFFF";
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-radius * 0.28, -radius * 0.32, radius * 0.26, radius * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.fill();
  const numberSize = Math.max(7, Math.round(radius * 1.08));
  ctx.font = `800 ${numberSize}px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#102d4c";
  ctx.strokeText(glyph, 0, 0.5, radius * 1.65);
  ctx.fillStyle = "#fff";
  ctx.fillText(glyph, 0, 0.5, radius * 1.65);
  return { canvas, halfSize };
}

export function Clocktower2dBoard({
  worldRef,
  running,
  showLabels,
  highlightPlayerId,
  onHudUpdate,
  onComplete,
}: {
  worldRef: MutableRefObject<ClocktowerWorld>;
  running: boolean;
  showLabels: boolean;
  highlightPlayerId: string | null;
  onHudUpdate: (snapshot: ClocktowerHudSnapshot) => void;
  onComplete: (ordered: ClocktowerMarbleSim[]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const redrawRef = useRef<(() => void) | null>(null);
  const sizeRef = useRef({ width: 420, height: 640, dpr: 1 });

  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const lastHudElapsedRef = useRef(-1);
  const lastFinishCountRef = useRef(0);
  const completedEmittedRef = useRef(false);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const sparksRef = useRef<Spark[]>([]);

  const [finishedSnapshot, setFinishedSnapshot] = useState<
    { id: string; label: string; color: string; finishMs: number }[]
  >([]);
  const [completedBanner, setCompletedBanner] = useState<{
    headline: string;
    subline: string;
    isPenalty: boolean;
  } | null>(null);

  const world = worldRef.current;
  const notifyComplete = useEffectEvent(onComplete);
  const publishHud = useEffectEvent(onHudUpdate);

  // Reset visual effects when a fresh world/seed mounts
  useEffect(() => {
    accumulatorRef.current = 0;
    hudTimerRef.current = 0;
    lastHudElapsedRef.current = -1;
    lastFinishCountRef.current = world.finishOrder.length;
    completedEmittedRef.current = world.completed;
    shockwavesRef.current = [];
    sparksRef.current = [];

    const initialFinished = world.finishOrder.map((m) => ({
      id: m.id,
      label: m.label,
      color: m.color,
      finishMs: m.finishMs,
    }));
    setFinishedSnapshot(initialFinished);

    if (world.completed && world.finishOrder.length > 0) {
      const rankings = resolveClocktowerOutcome(
        world.finishOrder.map((m) => ({
          entry: { id: m.id, label: m.label, color: m.color, playerId: m.playerId },
          finishMs: m.finishMs,
        })),
        world.winRule,
        world.pickCount,
      );
      const out = clocktowerOutcomeHeadline(rankings, world.winRule);
      setCompletedBanner({
        headline: out.headline,
        subline: out.subline,
        isPenalty: world.winRule === "last" || world.winRule === "bottom-n",
      });
    } else {
      setCompletedBanner(null);
    }
  }, [world]);

  // Retina-sharp ResizeObserver (cleaned up completely on unmount)
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const applySize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      sizeRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      redrawRef.current?.();
    };

    applySize();
    const observer = new ResizeObserver(applySize);
    observer.observe(container);
    window.addEventListener("resize", applySize, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", applySize);
    };
  }, []);

  // Main 60fps orthographic 2.5D Canvas 2D loop (cleaned up completely on unmount)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const sprites = new Map<string, ReturnType<typeof createMarbleSprite>>();
    const labelWidths = new Map<string, number>();
    let spriteRadius = 0;
    let spriteDpr = 0;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

    const spawnBurst = (
      x: number,
      y: number,
      color: string,
      count: number,
      speedScale: number,
      kind: Spark["kind"],
    ) => {
      for (let i = 0; i < count; i++) {
        const angle =
          kind === "confetti"
            ? Math.PI * 0.18 + Math.random() * Math.PI * 0.64
            : Math.random() * Math.PI * 2;
        const speed = (1.8 + Math.random() * 4.4) * speedScale;
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + (kind === "confetti" ? 3.5 : 0.6),
          color:
            kind === "confetti"
              ? ["#58a8fc", "#83c5ff", "#3c8cd5", "#5ba5ed", "#b9dfff", "#FFFFFF"][i % 6]!
              : color,
          size: kind === "confetti" ? 0.16 + Math.random() * 0.12 : 0.08 + Math.random() * 0.07,
          age: 0,
          maxAge: kind === "confetti" ? 1.45 + Math.random() * 0.55 : 0.28 + Math.random() * 0.18,
          kind,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
        });
      }
      if (sparksRef.current.length > 160) {
        sparksRef.current.splice(0, sparksRef.current.length - 160);
      }
    };

    const spawnClimaxBeams = (x: number, y: number, isPenalty: boolean) => {
      const palette = isPenalty
        ? ["#3c8cd5", "#135da6", "#58a8fc"]
        : ["#58a8fc", "#83c5ff", "#5ba5ed"];
      for (let i = 0; i < 8; i++) {
        sparksRef.current.push({
          x: x + (i - 3.5) * 0.45,
          y,
          vx: (i - 3.5) * 0.35,
          vy: 7.5 + (i % 3) * 2.1,
          color: palette[i % palette.length]!,
          size: 0.22,
          age: 0,
          maxAge: 0.72,
          kind: "beam",
          rot: 0,
          vrot: 0,
        });
      }
      spawnBurst(x, y + 0.4, palette[0]!, 34, 1.5, "confetti");
    };

    const loop = (now: number) => {
      rafId = 0;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const w = worldRef.current;

      // 1. Step fixed-timestep deterministic physics
      if (running && !w.completed) {
        accumulatorRef.current += rawDt * w.slowMoFactor;
        let substeps = 0;
        while (accumulatorRef.current >= FIXED_DT && substeps < 8 && !w.completed) {
          stepClocktowerFixed(w);
          accumulatorRef.current -= FIXED_DT;
          substeps++;
        }

        // Drain SFX signals -> SoundManager / Juice Helper
        while (w.sfxQueue.length > 0) {
          clocktowerSfx.playSignal(w.sfxQueue.shift()!);
        }

        // Drain Impact visual events -> Shockwaves & Sparks!
        while (w.impacts.length > 0) {
          const imp = w.impacts.shift()!;
          if (imp.kind === "peg") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#b9dfff",
              age: 0,
              maxAge: 0.28,
              startR: 0.26,
              endR: 0.85,
            });
            spawnBurst(imp.x, imp.y, "#b9dfff", 5, 0.85, "spark");
          } else if (imp.kind === "bumper") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#3c8cd5",
              age: 0,
              maxAge: 0.36,
              startR: 0.48,
              endR: 1.55,
            });
            spawnBurst(imp.x, imp.y, "#3c8cd5", 6, 1.25, "spark");
          } else if (imp.kind === "gear" || imp.kind === "seesaw") {
            spawnBurst(imp.x, imp.y, imp.color, 4, 0.8, "spark");
          } else if (imp.kind === "bucket") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#0a84fe",
              age: 0,
              maxAge: 0.42,
              startR: 0.7,
              endR: 2.1,
            });
            spawnBurst(imp.x, imp.y, "#58a8fc", 10, 1.15, "spark");
          } else if (imp.kind === "finish") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y + 0.2,
              color: imp.color,
              age: 0,
              maxAge: 0.45,
              startR: 0.35,
              endR: 1.85,
            });
            spawnBurst(imp.x, imp.y + 0.3, imp.color, 12, 1.1, "confetti");
          }
        }
      }

      if (w.completed && !completedEmittedRef.current) {
        completedEmittedRef.current = true;
        const isPenalty = w.winRule === "last" || w.winRule === "bottom-n";
        spawnClimaxBeams(0, FINISH_GATE_Y + 0.2, isPenalty);
        const rankings = resolveClocktowerOutcome(
          w.finishOrder.map((m) => ({
            entry: { id: m.id, label: m.label, color: m.color, playerId: m.playerId },
            finishMs: m.finishMs,
          })),
          w.winRule,
          w.pickCount,
        );
        const out = clocktowerOutcomeHeadline(rankings, w.winRule);
        setCompletedBanner({ headline: out.headline, subline: out.subline, isPenalty });
        notifyComplete([...w.finishOrder]);
      }

      // 2. Step visual shockwaves & spark/confetti particles
      for (let i = shockwavesRef.current.length - 1; i >= 0; i--) {
        const sw = shockwavesRef.current[i]!;
        sw.age += rawDt;
        if (sw.age >= sw.maxAge) shockwavesRef.current.splice(i, 1);
      }
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const sp = sparksRef.current[i]!;
        sp.age += rawDt;
        if (sp.age >= sp.maxAge) {
          sparksRef.current.splice(i, 1);
          continue;
        }
        if (sp.kind !== "beam") sp.vy -= 9.5 * rawDt;
        sp.x += sp.vx * rawDt;
        sp.y += sp.vy * rawDt;
        sp.rot += sp.vrot * rawDt;
      }

      // 3. Render 2.5D Orthographic Canvas at Retina DPR
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const { width, height, dpr } = sizeRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Compute uniform orthographic projection centered cleanly inside the board
        const padX = 19;
        const padTop = 20;
        const padBottom = 16;
        const availW = Math.max(1, width - padX * 2);
        const availH = Math.max(1, height - padTop - padBottom);
        const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
        const boardPxW = WORLD_W * scale;
        const boardPxH = WORLD_H * scale;
        const originX = (width - boardPxW) / 2;
        const originY = padTop + (availH - boardPxH) / 2;

        const toPxX = (wx: number) => originX + (wx - WORLD_MIN_X) * scale;
        const toPxY = (wy: number) => originY + (WORLD_MAX_Y - wy) * scale;
        const toPxR = (wr: number) => wr * scale;

        // Keep the pinball hardware legible on a pale, softly lit playfield.
        const wallL = toPxX(-TOWER_HALF_W);
        const wallR = toPxX(TOWER_HALF_W);
        const frameTop = toPxY(WORLD_MAX_Y - 0.24);
        const frameBottom = toPxY(WORLD_MIN_Y + 0.05);
        const frameW = wallR - wallL;
        const center = toPxX(0);
        const gateY = toPxY(FINISH_GATE_Y);
        const reduceMotion = motionPreference.matches;
        const tube = "#0a84fe";
        const hot = "#076abb";
        const ink = "#102d4c";

        const rail = (
          x1: number,
          y1: number,
          x2: number,
          y2: number,
          color: string,
          weight: number,
        ) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = weight;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        };

        ctx.fillStyle = "#f9fcff";
        ctx.fillRect(0, 0, width, height);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        const wash = ctx.createLinearGradient(0, frameTop, 0, frameBottom);
        wash.addColorStop(0, "#fff");
        wash.addColorStop(0.58, "#edf6ff");
        wash.addColorStop(1, w.slowMoActive ? "#dceeff" : "#e1efff");
        ctx.fillStyle = wash;
        roundedRect(ctx, wallL, frameTop, frameW, frameBottom - frameTop, 20);
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = "rgba(10, 132, 254, .19)";
        ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = tube;
        ctx.stroke();

        // A static clock dial gives the board its identity and leaves movement to the race.
        const dialY = toPxY(11.7);
        const dialR = toPxR(3.9);
        ctx.beginPath();
        ctx.arc(center, dialY, dialR, 0, Math.PI * 2);
        ctx.strokeStyle = "#cce4fa";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        for (let index = 0; index < 12; index++) {
          const angle = (index * Math.PI) / 6;
          const outerX = center + Math.cos(angle) * (dialR - 5);
          const outerY = dialY + Math.sin(angle) * (dialR - 5);
          const inner = dialR - (index % 3 === 0 ? 13 : 9);
          rail(
            outerX,
            outerY,
            center + Math.cos(angle) * inner,
            dialY + Math.sin(angle) * inner,
            "#bdd9ef",
            1.4,
          );
        }
        rail(center, dialY, center, dialY - dialR * 0.48, "#bdd9ef", 1.8);
        rail(center, dialY, center + dialR * 0.35, dialY + dialR * 0.19, "#bdd9ef", 1.8);

        // The illuminated sides, launch bar, and finish line use the same tube treatment.
        const topInset = frameTop + 20;
        const bottomInset = frameBottom - 20;
        for (const x of [wallL, wallR]) {
          rail(x, topInset, x, bottomInset, "#c2dfff", 5);
          rail(x, topInset, x, bottomInset, "#73b3ff", 2);
        }

        for (const lift of w.windLifts) {
          const x = toPxX(lift.x);
          const top = toPxY(lift.yMax);
          const bottom = toPxY(lift.yMin);
          const halfWidth = toPxR(lift.halfWidth);
          ctx.fillStyle = "#d8ebff";
          roundedRect(ctx, x - halfWidth, top, halfWidth * 2, bottom - top, 9);
          ctx.fill();
          ctx.strokeStyle = lift.activePulse > 0.15 ? tube : "#84b6e6";
          ctx.lineWidth = 1.5;
          for (let y = top + 13; y < bottom - 4; y += 19) {
            ctx.beginPath();
            ctx.moveTo(x - 4, y + 3);
            ctx.lineTo(x, y - 1);
            ctx.lineTo(x + 4, y + 3);
            ctx.stroke();
          }
        }

        for (const ramp of w.ramps) {
          const x1 = toPxX(ramp.x1),
            y1 = toPxY(ramp.y1);
          const x2 = toPxX(ramp.x2),
            y2 = toPxY(ramp.y2);
          const weight = Math.max(5, toPxR(ramp.thickness * 1.6));
          const funnel = ramp.id.startsWith("funnel");
          rail(x1, y1 + 2, x2, y2 + 2, "#c6dff1", weight + 1);
          rail(x1, y1, x2, y2, funnel ? "#478caf" : "#508bbd", weight);
          rail(x1, y1 - 0.5, x2, y2 - 0.5, funnel ? "#b8defa" : "#c0e1ff", weight * 0.37);
        }

        if (w.gateProgress < 0.99) {
          const halfSpan = toPxR(HOPPER_GATE_HALF_SPAN * (1 - w.gateProgress));
          const y = toPxY(HOPPER_GATE_Y);
          rail(center - halfSpan, y, center + halfSpan, y, "#b9d9f7", 10);
          rail(center - halfSpan, y, center + halfSpan, y, hot, 4);
        }

        for (const [index, gear] of w.gears.entries()) {
          const x = toPxX(gear.x),
            y = toPxY(gear.y);
          const hub = toPxR(gear.hubRadius),
            tooth = toPxR(gear.toothLength);

          ctx.fillStyle = index % 2 ? "#c2e4ff" : "#daedff";
          drawGearShape(ctx, x, y, hub, tooth, gear.toothCount, gear.angle);
          ctx.fill();
          ctx.strokeStyle = index % 2 ? "#368acf" : "#236db0";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, y, hub * 0.58, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#99c6fb";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, y, hub * 0.23, 0, Math.PI * 2);
          ctx.fillStyle = "#1f79c6";
          ctx.fill();
        }

        for (const seesaw of w.seesaws) {
          const halfLen = toPxR(seesaw.halfLength);
          ctx.save();
          ctx.translate(toPxX(seesaw.x), toPxY(seesaw.y));
          ctx.rotate(-seesaw.angle);
          rail(-halfLen, 0, halfLen, 0, "#9dc3ed", Math.max(6, toPxR(seesaw.halfThick * 2.1)));
          rail(-halfLen, 0, halfLen, 0, "#f5faff", 2);
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#2168ab";
          ctx.fill();
          ctx.restore();
        }

        for (const bucket of w.buckets) {
          const x = toPxX(bucket.x),
            y = toPxY(bucket.y);
          const halfW = toPxR(bucket.width / 2),
            halfH = toPxR(bucket.height / 2);
          const flair = toPxR(0.14);
          const active = bucket.state === "dumping";
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-bucket.angle);
          ctx.beginPath();
          ctx.moveTo(-halfW - flair, -halfH);
          ctx.lineTo(-halfW, halfH);
          ctx.lineTo(halfW, halfH);
          ctx.lineTo(halfW + flair, -halfH);
          ctx.fillStyle = active ? "#c5e6ff" : "#cfe8ff";
          ctx.fill();
          ctx.lineWidth = Math.max(3, toPxR(0.2));
          ctx.strokeStyle = active ? hot : "#408bd1";
          ctx.stroke();
          ctx.restore();

          const ratio = active
            ? 1
            : Math.min(1, bucket.containedCount / Math.max(1, bucket.capacity));
          const barHalfW = halfW * 0.65;
          const barY = y + halfH + 8;
          rail(x - barHalfW, barY, x + barHalfW, barY, "#c9e2f7", 3);
          if (ratio > 0)
            rail(
              x - barHalfW,
              barY,
              x - barHalfW + barHalfW * 2 * ratio,
              barY,
              active ? hot : tube,
              3,
            );
        }

        for (const peg of w.pegs) {
          const radius = toPxR(peg.radius) * (1 + (reduceMotion ? 0 : peg.pulse * 0.2));
          const x = toPxX(peg.x),
            y = toPxY(peg.y);
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = "#b4d8ff";
          ctx.fill();
          ctx.strokeStyle = "#589bd3";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        for (const bumper of w.bumpers) {
          const x = toPxX(bumper.x),
            y = toPxY(bumper.y);
          const r = toPxR(bumper.radius) * (1 + (reduceMotion ? 0 : bumper.pulse * 0.24));
          ctx.beginPath();
          ctx.arc(x, y, r + 3, 0, Math.PI * 2);
          ctx.fillStyle = "#d0e9ff";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = "#edf7ff";
          ctx.fill();
          ctx.strokeStyle = hot;
          ctx.lineWidth = Math.max(2, r * 0.28);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1.5, r * 0.29), 0, Math.PI * 2);
          ctx.fillStyle = hot;
          ctx.fill();
        }

        const gateL = toPxX(-1.05);
        const gateR = toPxX(1.05);
        rail(gateL, gateY, gateR, gateY, "#b6d7f5", 7);
        ctx.save();
        ctx.setLineDash([4, 4]);
        rail(gateL, gateY, gateR, gateY, w.slowMoActive ? hot : "#116dc1", 2.4);
        ctx.restore();

        ctx.fillStyle = ink;
        ctx.font = `700 ${Math.max(10, Math.round(scale * 0.44))}px ${FONT_STACK}`;
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText("출발", center, frameTop + 13);
        ctx.fillText("결승", center, gateY - 10);

        // --- LAYER 5: Shockwaves & Marble Color Trails ---
        for (const sw of reduceMotion ? [] : shockwavesRef.current) {
          const t = sw.age / sw.maxAge;
          const r = toPxR(sw.startR + (sw.endR - sw.startR) * (1 - Math.pow(1 - t, 2)));
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.85;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(1.5, 3.5 * (1 - t));
          ctx.beginPath();
          ctx.arc(toPxX(sw.x), toPxY(sw.y), r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Translucent 10-frame color trail behind active marbles
        const marbleR = toPxR(MARBLE_RADIUS);
        if (spriteRadius !== marbleR || spriteDpr !== dpr) {
          sprites.clear();
          spriteRadius = marbleR;
          spriteDpr = dpr;
        }
        const activeCount = w.marbles.length - w.finishOrder.length;
        const trailStride = Math.max(1, Math.ceil(activeCount / 30));
        ctx.save();
        for (const m of w.marbles) {
          if (reduceMotion || m.finished || m.trail.length < 2) continue;
          ctx.fillStyle = m.color;
          for (let i = m.trail.length - 1; i >= 0; i -= trailStride) {
            const pt = m.trail[i]!;
            const frac = (i + 1) / m.trail.length;
            ctx.globalAlpha = frac * 0.34;
            ctx.beginPath();
            ctx.arc(toPxX(pt.x), toPxY(pt.y), marbleR * (0.35 + frac * 0.55), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // --- LAYER 6: Large High-Contrast Participant Marbles ---
        const labelBoxes: {
          x: number;
          y: number;
          w: number;
          h: number;
          text: string;
          color: string;
          highlight: boolean;
        }[] = [];

        for (const m of w.marbles) {
          if (m.finished) continue;
          const mx = toPxX(m.x);
          const my = toPxY(m.y);
          const isMe = highlightPlayerId !== null && m.playerId === highlightPlayerId;
          const r = marbleR * (1 + (reduceMotion ? 0 : m.hitFlash * 0.14));

          // Highlight ring for "내 구슬"
          if (isMe) {
            ctx.save();
            ctx.strokeStyle = "#155a9e";
            ctx.shadowColor = "#0a84fe";
            ctx.shadowBlur = 5;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(mx, my, r + 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          let sprite = sprites.get(m.id);
          if (sprite === undefined) {
            sprite = createMarbleSprite(marbleR, m.color, String(m.entryNumber), isMe, dpr);
            sprites.set(m.id, sprite);
          }
          if (sprite) {
            const half = sprite.halfSize * (r / marbleR);
            ctx.drawImage(sprite.canvas, mx - half, my - half, half * 2, half * 2);
          } else {
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(mx, my, r, 0, Math.PI * 2);
            ctx.fill();
          }

          // Collect mini name-tag bubble above marble if enabled
          if (showLabels && width > 54) {
            let measuredWidth = labelWidths.get(m.label);
            if (measuredWidth === undefined) {
              ctx.font = `700 12px ${FONT_STACK}`;
              measuredWidth = ctx.measureText(m.label).width + 22;
              labelWidths.set(m.label, measuredWidth);
            }
            const pillW = Math.min(width - 8, 224, Math.max(46, measuredWidth));
            const pillH = 22;
            const clampedX = Math.max(4 + pillW / 2, Math.min(width - 4 - pillW / 2, mx));
            labelBoxes.push({
              x: clampedX,
              y: my - r - 15,
              w: pillW,
              h: pillH,
              text: m.label,
              color: m.color,
              highlight: isMe,
            });
          }
        }

        // De-overlap mini name-tags vertically so labels never pile up unreadably
        if (showLabels && labelBoxes.length > 0) {
          let visibleLabels = labelBoxes;
          if (activeCount > 30) {
            // Preserve the viewer's name and the visible leaders; all entries remain in standings.
            visibleLabels = [];
            labelBoxes.sort((a, b) => Number(b.highlight) - Number(a.highlight) || b.y - a.y);
            for (const tag of labelBoxes) {
              tag.y = Math.max(tag.h / 2 + 4, tag.y);
              if (
                !visibleLabels.some(
                  (other) =>
                    Math.abs(tag.x - other.x) < (tag.w + other.w) / 2 + 2 &&
                    Math.abs(tag.y - other.y) < tag.h + 2,
                )
              )
                visibleLabels.push(tag);
              if (visibleLabels.length >= 14) break;
            }
          } else {
            labelBoxes.sort((a, b) => a.y - b.y);
            for (let i = 0; i < labelBoxes.length; i++) {
              const cur = labelBoxes[i]!;
              for (let j = 0; j < i; j++) {
                const prev = labelBoxes[j]!;
                const overlapX = Math.abs(cur.x - prev.x) < (cur.w + prev.w) * 0.48;
                const overlapY = Math.abs(cur.y - prev.y) < cur.h + 2;
                if (overlapX && overlapY) {
                  cur.y = prev.y - cur.h - 2;
                }
              }
              cur.y = Math.max(cur.h / 2 + 4, cur.y);
            }
          }

          for (const tag of visibleLabels) {
            const left = tag.x - tag.w / 2;
            const top = tag.y - tag.h / 2;
            ctx.save();
            ctx.fillStyle = tag.highlight ? "#e1efff" : "#fff";
            roundedRect(ctx, left, top, tag.w, tag.h, 11);
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = tag.highlight ? "#155a9e" : "#98badd";
            ctx.stroke();

            // Color dot
            ctx.beginPath();
            ctx.arc(left + 9, tag.y, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = tag.color;
            ctx.fill();

            ctx.font = `700 12px ${FONT_STACK}`;
            ctx.fillStyle = ink;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(tag.text, left + 16, tag.y + 0.5, tag.w - 20);
            ctx.restore();
          }
        }

        // --- LAYER 7: Sparks, Light Beams & Confetti ---
        for (const sp of reduceMotion ? [] : sparksRef.current) {
          const t = sp.age / sp.maxAge;
          const sx = toPxX(sp.x);
          const sy = toPxY(sp.y);
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t);
          if (sp.kind === "beam") {
            const bGrad = ctx.createLinearGradient(sx, sy + 24, sx, sy - 36);
            bGrad.addColorStop(0, "rgba(255,255,255,0)");
            bGrad.addColorStop(0.5, sp.color);
            bGrad.addColorStop(1, "rgba(255,255,255,0)");
            ctx.strokeStyle = bGrad;
            ctx.lineWidth = Math.max(4, toPxR(sp.size));
            ctx.beginPath();
            ctx.moveTo(sx, sy + 20);
            ctx.lineTo(sx, sy - 38);
            ctx.stroke();
          } else if (sp.kind === "confetti") {
            ctx.translate(sx, sy);
            ctx.rotate(sp.rot);
            ctx.fillStyle = sp.color;
            const cw = Math.max(5, toPxR(sp.size));
            ctx.fillRect(-cw / 2, -cw * 0.35, cw, cw * 0.7);
          } else {
            ctx.fillStyle = sp.color;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(2, toPxR(sp.size) * (1 - t * 0.4)), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 4. Throttled React HUD & Arrival Slot Sync (~10Hz)
      hudTimerRef.current += rawDt;
      const hudInterval = w.marbles.length > 30 ? 0.25 : 0.1;
      if (
        (lastHudElapsedRef.current < 0 || hudTimerRef.current >= hudInterval || w.completed) &&
        lastHudElapsedRef.current !== w.elapsedMs
      ) {
        hudTimerRef.current = 0;
        lastHudElapsedRef.current = w.elapsedMs;
        if (lastFinishCountRef.current !== w.finishOrder.length) {
          lastFinishCountRef.current = w.finishOrder.length;
          setFinishedSnapshot(
            w.finishOrder.map((m) => ({
              id: m.id,
              label: m.label,
              color: m.color,
              finishMs: m.finishMs,
            })),
          );
        }
        publishHud({
          elapsedMs: w.elapsedMs,
          finishedCount: w.finishOrder.length,
          totalCount: w.marbles.length,
          slowMoActive: w.slowMoActive,
          completed: w.completed,
          liveStandings: getClocktowerLiveOrder(w).map((m) => ({
            id: m.id,
            label: m.label,
            color: m.color,
            playerId: m.playerId,
            finished: m.finished,
            finishMs: m.finishMs,
          })),
          latestEvent: w.events.length > 0 ? w.events[w.events.length - 1]! : null,
        });
      }

      if ((running && !w.completed) || sparksRef.current.length || shockwavesRef.current.length) {
        scheduleDraw();
      }
    };

    function scheduleDraw() {
      if (!rafId) rafId = requestAnimationFrame(loop);
    }
    redrawRef.current = scheduleDraw;
    scheduleDraw();
    return () => {
      cancelAnimationFrame(rafId);
      redrawRef.current = null;
    };
  }, [world, running, showLabels, highlightPlayerId, worldRef]);

  const arrivalSlots = useMemo(
    () =>
      buildArrivalSlots(
        world.winRule,
        world.pickCount,
        world.marbles.length,
        finishedSnapshot,
        world.completed || finishedSnapshot.length >= world.marbles.length,
      ),
    [world.winRule, world.pickCount, world.marbles.length, world.completed, finishedSnapshot],
  );

  const ruleMeta = CLOCKTOWER_WIN_RULE_META[world.winRule];

  return (
    <div className={styles.boardShell}>
      {/* Orthographic 2.5D Retina Canvas Playfield */}
      <div ref={containerRef} className={styles.boardCanvasWrap}>
        <canvas ref={canvasRef} className={styles.boardCanvas} aria-label="시계탑 드롭 핀볼 보드" />

        {completedBanner && (
          <div
            className={`${styles.climaxPopup} ${
              completedBanner.isPenalty ? styles.climaxPopupPenalty : ""
            }`}
            role="status"
            aria-live="polite"
          >
            <span className={styles.climaxBadge}>{ruleMeta.label} 확정</span>
            <strong>{completedBanner.headline}</strong>
            <span>{completedBanner.subline}</span>
          </div>
        )}
      </div>

      {/* High-Contrast Flat Bottom Arrival Slots (min 13~14px bold, zero overlap at 390px) */}
      <div
        className={styles.slotBay}
        style={{ gridTemplateColumns: `repeat(${arrivalSlots.length}, minmax(0, 1fr))` }}
        aria-label="하단 도착 슬롯"
      >
        {arrivalSlots.map((slot) => (
          <div key={slot.id} className={styles.slotCell} data-tone={slot.tone} data-lit={slot.lit}>
            <div className={styles.slotTitle}>
              {slot.icon && <GameMark name={slot.icon} size={14} />}
              <span>{slot.title}</span>
            </div>
            <div className={styles.slotSub}>{slot.subtitle}</div>
            {slot.entries.length > 0 && (
              <div className={styles.slotChips}>
                {slot.entries.map((entry) => (
                  <span key={entry.id} className={styles.slotMarbleChip}>
                    <span className={styles.dot} style={{ background: entry.color }} />
                    <span>{entry.label}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
