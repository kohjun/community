"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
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
  tone: "gold" | "crimson" | "blue" | "slate";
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
        tone: "blue",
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
              tone: "slate" as const,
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
        tone: "crimson",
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
        tone: "gold",
        entries: first,
        lit: first.length > 0,
      },
      {
        id: "second",
        title: "2위",
        icon: "medal",
        subtitle: second[0] ? second[0].label : "아쉬운 2등",
        tone: "blue",
        entries: second,
        lit: second.length > 0,
      },
      {
        id: "rest",
        title: "도착 대기",
        subtitle: rest.length > 0 ? `${rest.length}개 도착` : "3위 이하",
        tone: "slate",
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
        tone: "gold",
        entries: picked.slice(0, 4),
        lit: picked.length >= pickCount,
      },
      {
        id: "rest",
        title: "일반 도착",
        subtitle: rest.length > 0 ? `${rest.length}개 도착` : `${pickCount + 1}위 이후`,
        tone: "slate",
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
        tone: "blue",
        entries: safe.slice(0, 3),
        lit: safe.length > 0,
      },
      {
        id: "bottom-n",
        title: `하위 ${pickCount}명 당첨`,
        icon: "target",
        subtitle:
          picked.length > 0 ? picked.map((p) => p.label).join(", ") : `마지막 ${pickCount}명 벌칙`,
        tone: "crimson",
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
      tone: "gold",
      entries: ranked.slice(0, 1),
      lit: Boolean(ranked[0]),
    },
    {
      id: "r2",
      title: "2위",
      icon: "medal",
      subtitle: ranked[1]?.label ?? "대기 중",
      tone: "blue",
      entries: ranked.slice(1, 2),
      lit: Boolean(ranked[1]),
    },
    {
      id: "r3",
      title: "3위",
      icon: "medal",
      subtitle: ranked[2]?.label ?? "대기 중",
      tone: "slate",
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

/** Short inside-marble glyph: uses 2-char Korean/alpha initial for <=8 entries or crisp number for large groups. */
function marbleGlyph(label: string, num: number, totalMarbles: number): string {
  const clean = label.trim();
  if (totalMarbles <= 10 && clean.length > 0 && clean.length <= 2) {
    return clean;
  }
  return String(num);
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
  const sizeRef = useRef({ width: 420, height: 640, dpr: 1 });

  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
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

  // Reset visual effects when a fresh world/seed mounts
  useEffect(() => {
    accumulatorRef.current = 0;
    hudTimerRef.current = 0;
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
              ? ["#FBBF24", "#38BDF8", "#FB7185", "#34D399", "#FDE68A", "#FFFFFF"][i % 6]!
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
        ? ["#FB7185", "#F43F5E", "#FBBF24"]
        : ["#FBBF24", "#38BDF8", "#34D399"];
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
              color: "#FDE68A",
              age: 0,
              maxAge: 0.28,
              startR: 0.26,
              endR: 0.85,
            });
            spawnBurst(imp.x, imp.y, "#FDE68A", 5, 0.85, "spark");
          } else if (imp.kind === "bumper") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#FB7185",
              age: 0,
              maxAge: 0.36,
              startR: 0.48,
              endR: 1.55,
            });
            spawnBurst(imp.x, imp.y, "#FB7185", 6, 1.25, "spark");
          } else if (imp.kind === "gear" || imp.kind === "seesaw") {
            spawnBurst(imp.x, imp.y, imp.color, 4, 0.8, "spark");
          } else if (imp.kind === "bucket") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#F59E0B",
              age: 0,
              maxAge: 0.42,
              startR: 0.7,
              endR: 2.1,
            });
            spawnBurst(imp.x, imp.y, "#FBBF24", 10, 1.15, "spark");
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
        setFinishedSnapshot(
          w.finishOrder.map((m) => ({
            id: m.id,
            label: m.label,
            color: m.color,
            finishMs: m.finishMs,
          })),
        );
        onComplete([...w.finishOrder]);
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
        const tube = "#9066ed";
        const hot = "#be43ba";
        const ink = "#30254c";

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

        ctx.fillStyle = "#fbfaff";
        ctx.fillRect(0, 0, width, height);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        const wash = ctx.createLinearGradient(0, frameTop, 0, frameBottom);
        wash.addColorStop(0, "#fff");
        wash.addColorStop(0.58, "#f3edff");
        wash.addColorStop(1, w.slowMoActive ? "#fae5fa" : "#ece2ff");
        ctx.fillStyle = wash;
        roundedRect(ctx, wallL, frameTop, frameW, frameBottom - frameTop, 20);
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = "rgba(150, 98, 242, .19)";
        ctx.stroke();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = tube;
        ctx.stroke();

        // A static clock dial gives the board its identity and leaves movement to the race.
        const dialY = toPxY(11.7);
        const dialR = toPxR(3.9);
        ctx.beginPath();
        ctx.arc(center, dialY, dialR, 0, Math.PI * 2);
        ctx.strokeStyle = "#dfd2f8";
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
            "#d5c4f1",
            1.4,
          );
        }
        rail(center, dialY, center, dialY - dialR * 0.48, "#d5c4f1", 1.8);
        rail(center, dialY, center + dialR * 0.35, dialY + dialR * 0.19, "#d5c4f1", 1.8);

        // The illuminated sides, launch bar, and finish line use the same tube treatment.
        const topInset = frameTop + 20;
        const bottomInset = frameBottom - 20;
        for (const x of [wallL, wallR]) {
          rail(x, topInset, x, bottomInset, "#d9c5ff", 5);
          rail(x, topInset, x, bottomInset, "#ae89fb", 2);
        }

        for (const lift of w.windLifts) {
          const x = toPxX(lift.x);
          const top = toPxY(lift.yMax);
          const bottom = toPxY(lift.yMin);
          const halfWidth = toPxR(lift.halfWidth);
          ctx.fillStyle = "#e9ddfd";
          roundedRect(ctx, x - halfWidth, top, halfWidth * 2, bottom - top, 9);
          ctx.fill();
          ctx.strokeStyle = lift.activePulse > 0.15 ? tube : "#aa91dc";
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
          rail(x1, y1 + 2, x2, y2 + 2, "#d9c8f0", weight + 1);
          rail(x1, y1, x2, y2, funnel ? "#ae69c9" : "#8d72ca", weight);
          rail(x1, y1 - 0.5, x2, y2 - 0.5, funnel ? "#f5b9ec" : "#dbcbff", weight * 0.37);
        }

        if (w.gateProgress < 0.99) {
          const halfSpan = toPxR(HOPPER_GATE_HALF_SPAN * (1 - w.gateProgress));
          const y = toPxY(HOPPER_GATE_Y);
          rail(center - halfSpan, y, center + halfSpan, y, "#efb8f0", 10);
          rail(center - halfSpan, y, center + halfSpan, y, hot, 4);
        }

        for (const [index, gear] of w.gears.entries()) {
          const x = toPxX(gear.x),
            y = toPxY(gear.y);
          const hub = toPxR(gear.hubRadius),
            tooth = toPxR(gear.toothLength);

          ctx.fillStyle = index % 2 ? "#dcc9ff" : "#e9dfff";
          drawGearShape(ctx, x, y, hub, tooth, gear.toothCount, gear.angle);
          ctx.fill();
          ctx.strokeStyle = index % 2 ? "#9464d8" : "#7a56c5";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, y, hub * 0.58, 0, Math.PI * 2);
          ctx.fillStyle = "#fff";
          ctx.fill();
          ctx.strokeStyle = "#bd9df6";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, y, hub * 0.23, 0, Math.PI * 2);
          ctx.fillStyle = "#8055c9";
          ctx.fill();
        }

        for (const seesaw of w.seesaws) {
          const halfLen = toPxR(seesaw.halfLength);
          ctx.save();
          ctx.translate(toPxX(seesaw.x), toPxY(seesaw.y));
          ctx.rotate(-seesaw.angle);
          rail(-halfLen, 0, halfLen, 0, "#baa0ef", Math.max(6, toPxR(seesaw.halfThick * 2.1)));
          rail(-halfLen, 0, halfLen, 0, "#faf5ff", 2);
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#7048c1";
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
          ctx.fillStyle = active ? "#f6c9f2" : "#e5d5fe";
          ctx.fill();
          ctx.lineWidth = Math.max(3, toPxR(0.2));
          ctx.strokeStyle = active ? hot : "#8a61d5";
          ctx.stroke();
          ctx.restore();

          const ratio = active
            ? 1
            : Math.min(1, bucket.containedCount / Math.max(1, bucket.capacity));
          const barHalfW = halfW * 0.65;
          const barY = y + halfH + 8;
          rail(x - barHalfW, barY, x + barHalfW, barY, "#ddcef8", 3);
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
          ctx.fillStyle = "#cfb8f6";
          ctx.fill();
          ctx.strokeStyle = "#9371d3";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        for (const bumper of w.bumpers) {
          const x = toPxX(bumper.x),
            y = toPxY(bumper.y);
          const r = toPxR(bumper.radius) * (1 + (reduceMotion ? 0 : bumper.pulse * 0.24));
          ctx.beginPath();
          ctx.arc(x, y, r + 3, 0, Math.PI * 2);
          ctx.fillStyle = "#f1d2fa";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = "#fff0fb";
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
        rail(gateL, gateY, gateR, gateY, "#e6b9f5", 7);
        ctx.save();
        ctx.setLineDash([4, 4]);
        rail(gateL, gateY, gateR, gateY, w.slowMoActive ? hot : "#794acf", 2.4);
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
        for (const m of w.marbles) {
          if (reduceMotion || m.finished || m.trail.length < 2) continue;
          for (let i = 0; i < m.trail.length; i++) {
            const pt = m.trail[i]!;
            const frac = (i + 1) / m.trail.length;
            ctx.save();
            ctx.globalAlpha = frac * 0.34;
            ctx.fillStyle = m.color;
            ctx.beginPath();
            ctx.arc(toPxX(pt.x), toPxY(pt.y), marbleR * (0.35 + frac * 0.55), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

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

          // 2.5D Drop shadow
          ctx.beginPath();
          ctx.arc(mx + 1.5, my + 2.5, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(65, 47, 106, 0.24)";
          ctx.fill();

          // Highlight ring for "내 구슬"
          if (isMe) {
            ctx.save();
            ctx.strokeStyle = "#a76b00";
            ctx.shadowColor = "#F59E0B";
            ctx.shadowBlur = 5;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(mx, my, r + 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Glossy glass marble radial fill
          const mGrad = ctx.createRadialGradient(mx - r * 0.32, my - r * 0.35, r * 0.08, mx, my, r);
          mGrad.addColorStop(0, "#FFFFFF");
          mGrad.addColorStop(0.28, m.color);
          mGrad.addColorStop(1, m.color);
          ctx.beginPath();
          ctx.arc(mx, my, r, 0, Math.PI * 2);
          ctx.fillStyle = mGrad;
          ctx.fill();

          // Crisp white outer border so marble never blends into dark background
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = isMe ? "#FEF08A" : "#FFFFFF";
          ctx.stroke();

          // Top-left glass specular shine
          ctx.beginPath();
          ctx.ellipse(mx - r * 0.28, my - r * 0.32, r * 0.26, r * 0.16, -0.5, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
          ctx.fill();

          // Bold centered number or short initial inside marble
          const glyph = marbleGlyph(m.label, m.entryNumber, w.marbles.length);
          const glyphSize = Math.max(10, Math.round(r * (glyph.length > 1 ? 0.78 : 0.96)));
          ctx.font = `800 ${glyphSize}px ${FONT_STACK}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(11, 16, 32, 0.85)";
          ctx.strokeText(glyph, mx, my + 0.5);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(glyph, mx, my + 0.5);

          // Collect mini name-tag bubble above marble if enabled
          if (showLabels) {
            const shortText = m.label.length > 7 ? `${m.label.slice(0, 6)}…` : m.label;
            ctx.font = `700 12px ${FONT_STACK}`;
            const pillW = Math.min(112, Math.max(46, ctx.measureText(shortText).width + 22));
            const pillH = 22;
            const clampedX = Math.max(wallL + 4 + pillW / 2, Math.min(wallR - 4 - pillW / 2, mx));
            labelBoxes.push({
              x: clampedX,
              y: my - r - 15,
              w: pillW,
              h: pillH,
              text: shortText,
              color: m.color,
              highlight: isMe,
            });
          }
        }

        // De-overlap mini name-tags vertically so labels never pile up unreadably
        if (showLabels && labelBoxes.length > 0) {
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
            cur.y = Math.max(frameTop + 14, cur.y);
          }

          for (const tag of labelBoxes) {
            const left = tag.x - tag.w / 2;
            const top = tag.y - tag.h / 2;
            ctx.save();
            ctx.fillStyle = tag.highlight ? "#fff1c7" : "#fff";
            roundedRect(ctx, left, top, tag.w, tag.h, 11);
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = tag.highlight ? "#a76b00" : "#b8a5d7";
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
      if (hudTimerRef.current >= 0.1) {
        hudTimerRef.current = 0;
        const active = w.marbles
          .filter((m) => !m.finished)
          .sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
        const combined = [...w.finishOrder, ...active];
        setFinishedSnapshot(
          w.finishOrder.map((m) => ({
            id: m.id,
            label: m.label,
            color: m.color,
            finishMs: m.finishMs,
          })),
        );
        onHudUpdate({
          elapsedMs: w.elapsedMs,
          finishedCount: w.finishOrder.length,
          totalCount: w.marbles.length,
          slowMoActive: w.slowMoActive,
          completed: w.completed,
          liveStandings: combined.map((m) => ({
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

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [running, showLabels, highlightPlayerId, worldRef, onHudUpdate, onComplete]);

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
              {slot.title}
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
