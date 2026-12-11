"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Trophy } from "lucide-react";
import {
  CLOCKTOWER_WIN_RULE_META,
  clocktowerOutcomeHeadline,
  resolveClocktowerOutcome,
  type ClocktowerWinRule,
} from "@/domain/clocktower-game";
import {
  BOTTOM_SLOWMO_Y,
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

const ROMAN_NUMERALS = [
  "XII",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
] as const;

const FONT_STACK =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const CONFETTI_COLORS = ["#0A84FE", "#77BAF7", "#BFDDFF", "#408FE0", "#E1F2FF", "#FFFFFF"];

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
        subtitle: first[0] ? `${first[0].label} 확정!` : "가장 먼저 도착",
        tone: "winner",
        entries: first,
        lit: first.length > 0,
      },
      {
        id: "second",
        title: "2위",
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
        subtitle: safe.length > 0 ? `${safe.length}명 통과` : "먼저 도착하면 면제",
        tone: "safe",
        entries: safe.slice(0, 3),
        lit: safe.length > 0,
      },
      {
        id: "bottom-n",
        title: `하위 ${pickCount}명 당첨`,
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
      subtitle: ranked[0]?.label ?? "대기 중",
      tone: "winner",
      entries: ranked.slice(0, 1),
      lit: Boolean(ranked[0]),
    },
    {
      id: "r2",
      title: "2위",
      subtitle: ranked[1]?.label ?? "대기 중",
      tone: "safe",
      entries: ranked.slice(1, 2),
      lit: Boolean(ranked[1]),
    },
    {
      id: "r3",
      title: "3위",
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

/** Short inside-marble glyph: uses 2-char Korean/alpha initial for <=8 entries or crisp number for large groups. */
function marbleGlyph(label: string, num: number, totalMarbles: number): string {
  const clean = label.trim();
  if (totalMarbles <= 10 && clean.length > 0 && clean.length <= 2) {
    return clean;
  }
  return String(num);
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
  ctx.arc(3.5, 5.5, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(3, 6, 18, 0.56)";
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
  const fontSize = Math.max(10, Math.round(radius * (glyph.length > 1 ? 0.78 : 0.96)));
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(11, 16, 32, 0.85)";
  ctx.strokeText(glyph, 0, 0.5, radius * 1.8);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(glyph, 0, 0.5, radius * 1.8);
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
  const bgClockAngleRef = useRef(0);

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
      const width = Math.max(260, Math.round(rect.width));
      const height = Math.max(380, Math.round(rect.height));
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
          color: kind === "confetti" ? CONFETTI_COLORS[i % CONFETTI_COLORS.length]! : color,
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
        ? ["#65AEFF", "#0A84FE", "#91C9FF"]
        : ["#91C9FF", "#77BAF7", "#408FE0"];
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

      bgClockAngleRef.current += rawDt * (running ? 0.24 : 0.08);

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
              color: "#CADFFF",
              age: 0,
              maxAge: 0.28,
              startR: 0.26,
              endR: 0.85,
            });
            spawnBurst(imp.x, imp.y, "#CADFFF", 5, 0.85, "spark");
          } else if (imp.kind === "bumper") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#65AEFF",
              age: 0,
              maxAge: 0.36,
              startR: 0.48,
              endR: 1.55,
            });
            spawnBurst(imp.x, imp.y, "#65AEFF", 6, 1.25, "spark");
          } else if (imp.kind === "gear" || imp.kind === "seesaw") {
            spawnBurst(imp.x, imp.y, imp.color, 4, 0.8, "spark");
          } else if (imp.kind === "bucket") {
            shockwavesRef.current.push({
              x: imp.x,
              y: imp.y,
              color: "#338FEA",
              age: 0,
              maxAge: 0.42,
              startR: 0.7,
              endR: 2.1,
            });
            spawnBurst(imp.x, imp.y, "#91C9FF", 10, 1.15, "spark");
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
        const padX = 12;
        const padTop = 10;
        const padBottom = 10;
        const availW = Math.max(100, width - padX * 2);
        const availH = Math.max(120, height - padTop - padBottom);
        const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
        const boardPxW = WORLD_W * scale;
        const boardPxH = WORLD_H * scale;
        const originX = (width - boardPxW) / 2;
        const originY = padTop + (availH - boardPxH) / 2;

        const toPxX = (wx: number) => originX + (wx - WORLD_MIN_X) * scale;
        const toPxY = (wy: number) => originY + (WORLD_MAX_Y - wy) * scale;
        const toPxR = (wr: number) => wr * scale;

        // --- LAYER 1: Midnight Navy Background (#0B1020) ---
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, "#0B1020");
        bgGrad.addColorStop(0.52, "#0F1730");
        bgGrad.addColorStop(1, "#090D1A");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Subtle blue-steel background clockwork gears (10~16% opacity so foreground pops)
        const bgAngle = bgClockAngleRef.current;
        const bgGears = [
          { wx: -2.4, wy: 15.8, r: 3.1, teeth: 14, dir: 1, alpha: 0.13 },
          { wx: 2.8, wy: 10.2, r: 3.6, teeth: 16, dir: -0.75, alpha: 0.12 },
          { wx: -1.6, wy: 4.5, r: 2.5, teeth: 12, dir: 1.15, alpha: 0.11 },
        ];
        for (const bg of bgGears) {
          ctx.save();
          ctx.globalAlpha = bg.alpha;
          ctx.fillStyle = "#2869A7";
          ctx.strokeStyle = "#338FEA";
          ctx.lineWidth = 1.5;
          drawGearShape(
            ctx,
            toPxX(bg.wx),
            toPxY(bg.wy),
            toPxR(bg.r),
            toPxR(0.36),
            bg.teeth,
            bgAngle * bg.dir,
          );
          ctx.fill();
          ctx.stroke();
          // Hollow center ring
          ctx.beginPath();
          ctx.arc(toPxX(bg.wx), toPxY(bg.wy), toPxR(bg.r * 0.48), 0, Math.PI * 2);
          ctx.fillStyle = "#0B1020";
          ctx.fill();
          ctx.restore();
        }

        // Subtle Roman numeral clock dial centered in background (14% opacity)
        const dialCx = toPxX(0);
        const dialCy = toPxY(11.4);
        const dialR = toPxR(4.45);
        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.strokeStyle = "#226DB6";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dialCx, dialCy, dialR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dialCx, dialCy, dialR * 0.84, 0, Math.PI * 2);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#CADFFF";
        ctx.font = `700 ${Math.max(10, Math.round(scale * 0.42))}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ROMAN_NUMERALS.forEach((num, idx) => {
          const theta = (idx / 12) * Math.PI * 2 - Math.PI / 2;
          ctx.fillText(
            num,
            dialCx + Math.cos(theta) * dialR * 0.92,
            dialCy + Math.sin(theta) * dialR * 0.92,
          );
        });
        // Slow clock hands
        ctx.strokeStyle = "#338FEA";
        ctx.lineCap = "round";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(dialCx, dialCy);
        ctx.lineTo(
          dialCx + Math.cos(bgAngle * 1.4 - Math.PI / 2) * dialR * 0.65,
          dialCy + Math.sin(bgAngle * 1.4 - Math.PI / 2) * dialR * 0.65,
        );
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(dialCx, dialCy);
        ctx.lineTo(
          dialCx + Math.cos(bgAngle * 0.35 - Math.PI / 2) * dialR * 0.42,
          dialCy + Math.sin(bgAngle * 0.35 - Math.PI / 2) * dialR * 0.42,
        );
        ctx.stroke();
        ctx.restore();

        // Subtle climax slow-mo danger zone tint (bottom 15%)
        const slowMoTopY = toPxY(BOTTOM_SLOWMO_Y);
        const gateY = toPxY(FINISH_GATE_Y);
        const zoneGrad = ctx.createLinearGradient(0, slowMoTopY, 0, gateY);
        zoneGrad.addColorStop(0, "rgba(10, 132, 254, 0)");
        zoneGrad.addColorStop(
          1,
          w.slowMoActive ? "rgba(122, 188, 255, 0.24)" : "rgba(10, 132, 254, 0.11)",
        );
        ctx.fillStyle = zoneGrad;
        ctx.fillRect(toPxX(-TOWER_HALF_W), slowMoTopY, toPxR(TOWER_HALF_W * 2), gateY - slowMoTopY);

        // --- LAYER 2: Beveled Steel Frame + Electric Blue (#0A84FE) Neon Rail ---
        const wallL = toPxX(-TOWER_HALF_W);
        const wallR = toPxX(TOWER_HALF_W);
        const frameTop = toPxY(WORLD_MAX_Y - 0.15);
        const frameBot = toPxY(WORLD_MIN_Y + 0.08);
        const pillarW = Math.max(8, toPxR(0.38));

        const leftRailGradient = ctx.createLinearGradient(wallL - pillarW, 0, wallL, 0);
        leftRailGradient.addColorStop(0, "#103859");
        leftRailGradient.addColorStop(0.35, "#338FEA");
        leftRailGradient.addColorStop(0.65, "#E1F2FF");
        leftRailGradient.addColorStop(1, "#184E7F");

        const rightRailGradient = ctx.createLinearGradient(wallR, 0, wallR + pillarW, 0);
        rightRailGradient.addColorStop(0, "#184E7F");
        rightRailGradient.addColorStop(0.35, "#E1F2FF");
        rightRailGradient.addColorStop(0.65, "#338FEA");
        rightRailGradient.addColorStop(1, "#103859");

        ctx.fillStyle = leftRailGradient;
        roundedRect(ctx, wallL - pillarW, frameTop, pillarW, frameBot - frameTop, 6);
        ctx.fill();

        ctx.fillStyle = rightRailGradient;
        roundedRect(ctx, wallR, frameTop, pillarW, frameBot - frameTop, 6);
        ctx.fill();

        // Top sculpted steel arch bar
        const archGrad = ctx.createLinearGradient(0, frameTop - 6, 0, frameTop + 10);
        archGrad.addColorStop(0, "#E1F2FF");
        archGrad.addColorStop(0.45, "#226DB6");
        archGrad.addColorStop(1, "#103859");
        ctx.fillStyle = archGrad;
        roundedRect(ctx, wallL - pillarW, frameTop - 4, wallR - wallL + pillarW * 2, 10, 5);
        ctx.fill();

        // Electric Blue (#0A84FE) neon accent inner lines
        ctx.save();
        ctx.strokeStyle = "#0A84FE";
        ctx.lineWidth = 2.2;
        ctx.shadowColor = "#0A84FE";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(wallL + 1, frameTop + 6);
        ctx.lineTo(wallL + 1, frameBot);
        ctx.moveTo(wallR - 1, frameTop + 6);
        ctx.lineTo(wallR - 1, frameBot);
        ctx.stroke();
        ctx.restore();

        // --- LAYER 3: Side Updraft Wind Lifts ---
        for (const lift of w.windLifts) {
          const lx = toPxX(lift.x - lift.halfWidth);
          const lyTop = toPxY(lift.yMax);
          const lyBot = toPxY(lift.yMin);
          const lw = toPxR(lift.halfWidth * 2);
          const lh = lyBot - lyTop;

          ctx.save();
          const liftGrad = ctx.createLinearGradient(0, lyBot, 0, lyTop);
          liftGrad.addColorStop(0, `rgba(10, 132, 254, ${0.12 + lift.activePulse * 0.25})`);
          liftGrad.addColorStop(1, `rgba(107, 177, 251, ${0.24 + lift.activePulse * 0.35})`);
          ctx.fillStyle = liftGrad;
          roundedRect(ctx, lx, lyTop, lw, lh, 8);
          ctx.fill();

          // Rising animated chevrons
          ctx.strokeStyle = `rgba(164, 209, 253, ${0.42 + lift.activePulse * 0.45})`;
          ctx.lineWidth = 2;
          const phase = (now * 0.0028) % 1;
          for (let c = 0; c < 4; c++) {
            const frac = (c / 4 + phase) % 1;
            const cy = lyBot - frac * lh;
            const cx = lx + lw / 2;
            ctx.beginPath();
            ctx.moveTo(cx - lw * 0.28, cy + 5);
            ctx.lineTo(cx, cy - 4);
            ctx.lineTo(cx + lw * 0.28, cy + 5);
            ctx.stroke();
          }
          ctx.restore();
        }

        // --- LAYER 4: Foreground Obstacles with 2.5D Drop Shadows ---
        const shadowDx = 4;
        const shadowDy = 6;

        // 4A. Ramps & finish funnel
        for (const ramp of w.ramps) {
          const x1 = toPxX(ramp.x1);
          const y1 = toPxY(ramp.y1);
          const x2 = toPxX(ramp.x2);
          const y2 = toPxY(ramp.y2);
          const thick = Math.max(5, toPxR(ramp.thickness * 1.9));
          const isFunnel = ramp.id.startsWith("funnel");

          ctx.save();
          ctx.lineCap = "round";
          // Drop shadow
          ctx.strokeStyle = "rgba(3, 6, 18, 0.55)";
          ctx.lineWidth = thick + 1;
          ctx.beginPath();
          ctx.moveTo(x1 + shadowDx, y1 + shadowDy);
          ctx.lineTo(x2 + shadowDx, y2 + shadowDy);
          ctx.stroke();

          // Main beveled bar
          ctx.strokeStyle = isFunnel ? "#338FEA" : "#475569";
          ctx.lineWidth = thick;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Top bright specular edge
          ctx.strokeStyle = isFunnel ? "#E1F2FF" : "#94A3B8";
          ctx.lineWidth = Math.max(1.5, thick * 0.28);
          ctx.beginPath();
          ctx.moveTo(x1, y1 - 1.5);
          ctx.lineTo(x2, y2 - 1.5);
          ctx.stroke();
          ctx.restore();
        }

        // 4B. Release Gate Sliding Doors
        if (w.gateProgress < 0.99) {
          const halfSpan = toPxR(HOPPER_GATE_HALF_SPAN * (1 - w.gateProgress));
          const gy = toPxY(HOPPER_GATE_Y);
          ctx.save();
          ctx.strokeStyle = "#65AEFF";
          ctx.shadowColor = "#0A84FE";
          ctx.shadowBlur = 10;
          ctx.lineWidth = Math.max(6, toPxR(0.3));
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(toPxX(0) - halfSpan, gy);
          ctx.lineTo(toPxX(0) + halfSpan, gy);
          ctx.stroke();
          ctx.restore();
        }

        // 4C. Rotating Clockwork Gears
        for (const gear of w.gears) {
          const gx = toPxX(gear.x);
          const gy = toPxY(gear.y);
          const hubR = toPxR(gear.hubRadius);
          const tLen = toPxR(gear.toothLength);

          ctx.save();
          // 2.5D Drop shadow
          ctx.fillStyle = "rgba(3, 6, 18, 0.52)";
          drawGearShape(ctx, gx + shadowDx, gy + shadowDy, hubR, tLen, gear.toothCount, gear.angle);
          ctx.fill();

          // Gear body metallic gradient
          const gGrad = ctx.createRadialGradient(
            gx - hubR * 0.3,
            gy - hubR * 0.3,
            hubR * 0.1,
            gx,
            gy,
            hubR + tLen,
          );
          gGrad.addColorStop(0, "#E1F2FF");
          gGrad.addColorStop(0.35, gear.color);
          gGrad.addColorStop(1, "#103859");
          ctx.fillStyle = gGrad;
          drawGearShape(ctx, gx, gy, hubR, tLen, gear.toothCount, gear.angle);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Inner steel ring + dark center bolt
          ctx.beginPath();
          ctx.arc(gx, gy, hubR * 0.58, 0, Math.PI * 2);
          ctx.strokeStyle = "#E1F2FF";
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(gx, gy, hubR * 0.3, 0, Math.PI * 2);
          ctx.fillStyle = "#0F172A";
          ctx.fill();
          ctx.restore();
        }

        // 4D. Weight-Reactive Seesaws
        for (const ss of w.seesaws) {
          const sx = toPxX(ss.x);
          const sy = toPxY(ss.y);
          const halfLen = toPxR(ss.halfLength);
          const thick = Math.max(7, toPxR(ss.halfThick * 2.15));

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(-ss.angle);

          // Drop shadow
          ctx.fillStyle = "rgba(3, 6, 18, 0.52)";
          roundedRect(
            ctx,
            -halfLen + shadowDx,
            -thick / 2 + shadowDy,
            halfLen * 2,
            thick,
            thick / 2,
          );
          ctx.fill();

          // Seesaw beam gradient
          const sGrad = ctx.createLinearGradient(0, -thick / 2, 0, thick / 2);
          sGrad.addColorStop(0, "#CCE5FB");
          sGrad.addColorStop(0.45, "#5289BB");
          sGrad.addColorStop(1, "#234E76");
          ctx.fillStyle = sGrad;
          roundedRect(ctx, -halfLen, -thick / 2, halfLen * 2, thick, thick / 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.5)";
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Fulcrum pivot pin
          ctx.beginPath();
          ctx.arc(0, 0, thick * 0.56, 0, Math.PI * 2);
          ctx.fillStyle = "#CADFFF";
          ctx.fill();
          ctx.strokeStyle = "#184E7F";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        // 4E. Tipping Tilt-Buckets + Glowing Fill Meter
        for (const bucket of w.buckets) {
          const bx = toPxX(bucket.x);
          const by = toPxY(bucket.y);
          const hw = toPxR(bucket.width / 2);
          const hh = toPxR(bucket.height / 2);
          const flair = toPxR(0.14);

          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(-bucket.angle);

          // 2.5D Shadow
          ctx.strokeStyle = "rgba(3, 6, 18, 0.52)";
          ctx.lineWidth = Math.max(6, toPxR(0.24));
          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-hw - flair + shadowDx, -hh + shadowDy);
          ctx.lineTo(-hw + shadowDx, hh + shadowDy);
          ctx.lineTo(hw + shadowDx, hh + shadowDy);
          ctx.lineTo(hw + flair + shadowDx, -hh + shadowDy);
          ctx.stroke();

          // Bucket U-frame
          ctx.strokeStyle = bucket.state === "dumping" ? "#65AEFF" : "#91C9FF";
          ctx.lineWidth = Math.max(5.5, toPxR(0.22));
          ctx.beginPath();
          ctx.moveTo(-hw - flair, -hh);
          ctx.lineTo(-hw, hh);
          ctx.lineTo(hw, hh);
          ctx.lineTo(hw + flair, -hh);
          ctx.stroke();

          // Highlight rim
          ctx.strokeStyle = "#E1F2FF";
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Pivot bolt
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(4, toPxR(0.16)), 0, Math.PI * 2);
          ctx.fillStyle = "#F8FAFC";
          ctx.fill();
          ctx.restore();

          // Live fill gauge bar below pivot
          const ratio =
            bucket.state === "dumping"
              ? 1
              : Math.min(1, bucket.containedCount / Math.max(1, bucket.capacity));
          const barW = hw * 1.5;
          const barH = 5;
          const barX = bx - barW / 2;
          const barY = by + hh + 9;
          ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
          roundedRect(ctx, barX, barY, barW, barH, 3);
          ctx.fill();
          ctx.fillStyle = ratio >= 1 ? "#65AEFF" : ratio >= 0.5 ? "#91C9FF" : "#77BAF7";
          roundedRect(ctx, barX, barY, Math.max(4, barW * ratio), barH, 3);
          ctx.fill();
        }

        // 4F. Metallic pegs with a specular highlight and impact bounce
        for (const peg of w.pegs) {
          const px = toPxX(peg.x);
          const py = toPxY(peg.y);
          const bounceScale = 1 + peg.pulse * 0.32;
          const r = toPxR(peg.radius) * bounceScale;

          // 2.5D Drop shadow
          ctx.beginPath();
          ctx.arc(px + 3, py + 4.5, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(3, 6, 18, 0.52)";
          ctx.fill();

          // Metallic sphere gradient
          const pGrad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r);
          pGrad.addColorStop(0, "#FFFFFF");
          pGrad.addColorStop(0.28, peg.pulse > 0.2 ? "#EDF8FF" : "#CADFFF");
          pGrad.addColorStop(0.72, "#226DB6");
          pGrad.addColorStop(1, "#103859");
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fillStyle = pGrad;
          ctx.fill();
        }

        // 4G. Glowing Ring Bumpers (unmistakable vs pegs + 1.35x elastic bounce!)
        for (const b of w.bumpers) {
          const bx = toPxX(b.x);
          const by = toPxY(b.y);
          const bounceScale = 1 + b.pulse * 0.35;
          const r = toPxR(b.radius) * bounceScale;

          ctx.save();
          // 2.5D Drop shadow
          ctx.beginPath();
          ctx.arc(bx + 4, by + 6, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(3, 6, 18, 0.58)";
          ctx.fill();

          // Neon outer glowing ring
          ctx.shadowColor = b.pulse > 0.15 ? "#BDDFFF" : "#65AEFF";
          ctx.shadowBlur = 12 + b.pulse * 14;
          const bGrad = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, r * 0.12, bx, by, r);
          bGrad.addColorStop(0, "#E8F5FF");
          bGrad.addColorStop(0.42, "#65AEFF");
          bGrad.addColorStop(1, "#164D87");
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fillStyle = bGrad;
          ctx.fill();

          // Bright ring outline separating bumper visually from pegs
          ctx.lineWidth = Math.max(2.6, r * 0.22);
          ctx.strokeStyle = b.pulse > 0.15 ? "#EDF8FF" : "#77BAF7";
          ctx.stroke();

          // Inner glossy star dot
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(bx - r * 0.24, by - r * 0.24, r * 0.2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.fill();
          ctx.restore();
        }

        // 4H. Finish Gate Laser Line
        ctx.save();
        const gateL = toPxX(-1.05);
        const gateR = toPxX(1.05);
        ctx.strokeStyle = w.slowMoActive ? "#65AEFF" : "#408FE0";
        ctx.shadowColor = w.slowMoActive ? "#0A84FE" : "#5289BB";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(gateL, gateY);
        ctx.lineTo(gateR, gateY);
        ctx.stroke();
        ctx.restore();

        // --- LAYER 5: Shockwaves & Marble Color Trails ---
        for (const sw of shockwavesRef.current) {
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
          if (m.finished || m.trail.length < 2) continue;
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
          const r = marbleR * (1 + m.hitFlash * 0.14);

          // Highlight ring for "내 구슬"
          if (isMe) {
            ctx.save();
            ctx.strokeStyle = "#DAF1FF";
            ctx.shadowColor = "#338FEA";
            ctx.shadowBlur = 12;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(mx, my, r + 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          let sprite = sprites.get(m.id);
          if (sprite === undefined) {
            sprite = createMarbleSprite(
              marbleR,
              m.color,
              marbleGlyph(m.label, m.entryNumber, w.marbles.length),
              isMe,
              dpr,
            );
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
          if (showLabels) {
            const shortText = m.label.length > 7 ? `${m.label.slice(0, 6)}…` : m.label;
            let pillW = labelWidths.get(shortText);
            if (pillW === undefined) {
              ctx.font = `700 12px ${FONT_STACK}`;
              pillW = Math.min(112, Math.max(46, ctx.measureText(shortText).width + 22));
              labelWidths.set(shortText, pillW);
            }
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
          let visibleLabels = labelBoxes;
          if (activeCount > 30) {
            // Preserve the viewer's name and the visible leaders; all entries remain in standings.
            visibleLabels = [];
            labelBoxes.sort((a, b) => Number(b.highlight) - Number(a.highlight) || b.y - a.y);
            for (const tag of labelBoxes) {
              tag.y = Math.max(frameTop + 14, tag.y);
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
              cur.y = Math.max(frameTop + 14, cur.y);
            }
          }

          for (const tag of visibleLabels) {
            const left = tag.x - tag.w / 2;
            const top = tag.y - tag.h / 2;
            ctx.save();
            ctx.fillStyle = tag.highlight ? "rgba(189, 223, 255, 0.96)" : "rgba(11, 16, 32, 0.88)";
            roundedRect(ctx, left, top, tag.w, tag.h, 11);
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = tag.highlight ? "#FFFFFF" : tag.color;
            ctx.stroke();

            // Color dot
            ctx.beginPath();
            ctx.arc(left + 9, tag.y, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = tag.color;
            ctx.fill();

            ctx.font = `700 12px ${FONT_STACK}`;
            ctx.fillStyle = tag.highlight ? "#0F172A" : "#F8FAFC";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(tag.text, left + 16, tag.y + 0.5, tag.w - 20);
            ctx.restore();
          }
        }

        // --- LAYER 7: Sparks, Light Beams & Confetti ---
        for (const sp of sparksRef.current) {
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
        <canvas
          ref={canvasRef}
          className={styles.boardCanvas}
          aria-label="시계탑 드롭 2.5D 핀볼 보드"
        />

        {completedBanner && (
          <div
            className={`${styles.climaxPopup} ${
              completedBanner.isPenalty ? styles.climaxPopupPenalty : styles.climaxPopupWin
            }`}
            role="status"
            aria-live="polite"
          >
            <span className={styles.climaxBadge}>
              <Trophy size={13} aria-hidden="true" /> {ruleMeta.label} 확정
            </span>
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
            <div className={styles.slotTitle}>{slot.title}</div>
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
