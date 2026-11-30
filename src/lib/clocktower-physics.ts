import type {
  ClocktowerCourseStyle,
  ClocktowerEntry,
  ClocktowerWinRule,
} from "@/domain/clocktower-game";

/**
 * Deterministic 3D-rendered (2.5D constrained-depth) Rube Goldberg Clocktower physics engine.
 * Every browser/device running the same `(seed, entries, courseStyle)` executes identical
 * fixed-timestep physics (`FIXED_DT = 1 / 120`), producing identical reversals, seesaw launches,
 * tipping-bucket cascades, wind-lift rebounds, and finish order.
 */

export const FIXED_DT = 1 / 120;
export const TOWER_HALF_W = 5.4;
export const TOWER_TOP_Y = 23.0;
export const FINISH_GATE_Y = -1.6;
export const MARBLE_RADIUS = 0.36;
export const FINAL_CHUTE_MS = 28_000;
export const CLOCKTOWER_RESULT_TIMEOUT_MS = 45_000;

export interface Vec2 {
  x: number;
  y: number;
}

export interface ClocktowerMarbleSim {
  id: string;
  label: string;
  color: string;
  playerId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotZ: number;
  finished: boolean;
  finishMs: number;
  stallTimer: number;
  lowestY: number;
  releaseY: number | null;
  usedLiftTime: Record<string, number>;
  lastBucketId: string | null;
  hitFlash: number;
}

export interface GearDef {
  id: string;
  x: number;
  y: number;
  hubRadius: number;
  toothLength: number;
  toothCount: number;
  angularSpeed: number; // rad/s
  angle: number;
  color: string;
}

export interface SeesawDef {
  id: string;
  x: number;
  y: number;
  halfLength: number;
  halfThick: number;
  angle: number;
  angularVel: number;
  maxAngle: number;
  stiffness: number;
  damping: number;
}

export interface TiltBucketDef {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  capacity: number;
  angle: number;
  state: "collecting" | "dumping" | "resetting";
  stateTimer: number;
  holdTimer: number;
  dumpDirection: 1 | -1;
  containedCount: number;
  dumpCount: number;
}

export interface RampDef {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  bounce: number;
}

export interface BumperDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  kick: number;
  pulse: number;
}

export interface WindLiftDef {
  id: string;
  x: number;
  yMin: number;
  yMax: number;
  halfWidth: number;
  boostVy: number;
  activePulse: number;
}

export type ClocktowerSimEventKind = "gate" | "bucket" | "seesaw" | "lift" | "slowmo" | "finish";

export interface ClocktowerSimEvent {
  id: number;
  kind: ClocktowerSimEventKind;
  text: string;
  timeMs: number;
}

export interface ClocktowerSfxSignal {
  id: number;
  kind: "clink" | "bumper" | "bucket" | "lift" | "finish";
  intensity: number;
  position?: { x: number; y: number };
}

export interface ClocktowerWorld {
  seed: number;
  courseStyle: ClocktowerCourseStyle;
  winRule: ClocktowerWinRule;
  pickCount: number;
  elapsedMs: number;
  gateOpened: boolean;
  gateProgress: number; // 0 closed -> 1 open
  slowMoActive: boolean;
  slowMoFactor: number;
  completed: boolean;
  marbles: ClocktowerMarbleSim[];
  finishOrder: ClocktowerMarbleSim[];
  finalChute: { marble: ClocktowerMarbleSim; x: number; y: number }[] | null;
  gears: GearDef[];
  seesaws: SeesawDef[];
  buckets: TiltBucketDef[];
  ramps: RampDef[];
  bumpers: BumperDef[];
  windLifts: WindLiftDef[];
  events: ClocktowerSimEvent[];
  sfxQueue: ClocktowerSfxSignal[];
  nextEventId: number;
  rngState: number;
}

/** Deterministic Mulberry32 PRNG */
function nextRand(world: ClocktowerWorld): number {
  world.rngState = (world.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(world.rngState ^ (world.rngState >>> 15), 1 | world.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pushEvent(world: ClocktowerWorld, kind: ClocktowerSimEventKind, text: string) {
  world.events.push({
    id: world.nextEventId++,
    kind,
    text,
    timeMs: Math.round(world.elapsedMs),
  });
  if (world.events.length > 16) world.events.shift();
}

function pushSfx(
  world: ClocktowerWorld,
  kind: ClocktowerSfxSignal["kind"],
  intensity = 0.7,
  contact?: { x: number; y: number },
) {
  if (world.sfxQueue.length >= 6) return;
  world.sfxQueue.push({
    id: world.nextEventId++,
    kind,
    intensity,
    ...(contact ? { position: { x: contact.x, y: contact.y } } : {}),
  });
}

function buildCourseLayout(style: ClocktowerCourseStyle): {
  gears: GearDef[];
  seesaws: SeesawDef[];
  buckets: TiltBucketDef[];
  ramps: RampDef[];
  bumpers: BumperDef[];
  windLifts: WindLiftDef[];
} {
  const speedMul = style === "turbo" ? 1.48 : style === "chaos" ? 1.32 : 1.0;

  // Outer guiding ramps & funnel shelves
  const ramps: RampDef[] = [
    // Starting hopper V-shelf (opens via gate at center y=20.6)
    { id: "hopper-l", x1: -5.3, y1: 22.0, x2: -1.25, y2: 20.5, thickness: 0.22, bounce: 0.35 },
    { id: "hopper-r", x1: 5.3, y1: 22.0, x2: 1.25, y2: 20.5, thickness: 0.22, bounce: 0.35 },
    // Upper deflectors guiding into the interlocking gears
    { id: "def-ul", x1: -5.4, y1: 18.6, x2: -3.45, y2: 17.5, thickness: 0.22, bounce: 0.45 },
    { id: "def-ur", x1: 5.4, y1: 18.6, x2: 3.45, y2: 17.5, thickness: 0.22, bounce: 0.45 },
    // Mid-upper baffles above seesaw
    { id: "mid-l", x1: -5.4, y1: 13.8, x2: -3.2, y2: 12.7, thickness: 0.22, bounce: 0.48 },
    { id: "mid-r", x1: 5.4, y1: 13.8, x2: 3.2, y2: 12.7, thickness: 0.22, bounce: 0.48 },
    // Lower side chutes toward the finish funnel
    { id: "low-l", x1: -5.4, y1: 5.4, x2: -2.9, y2: 4.1, thickness: 0.22, bounce: 0.45 },
    { id: "low-r", x1: 5.4, y1: 5.4, x2: 2.9, y2: 4.1, thickness: 0.22, bounce: 0.45 },
    // Grand brass finish funnel leading into center gate (gap width = 1.65)
    { id: "funnel-l", x1: -5.4, y1: 2.2, x2: -0.92, y2: -0.9, thickness: 0.26, bounce: 0.32 },
    { id: "funnel-r", x1: 5.4, y1: 2.2, x2: 0.92, y2: -0.9, thickness: 0.26, bounce: 0.32 },
  ];

  // Interlocking rotating toothed clockwork gears
  const gears: GearDef[] =
    style === "turbo"
      ? [
          {
            id: "gear-l",
            x: -1.75,
            y: 16.0,
            hubRadius: 1.05,
            toothLength: 0.44,
            toothCount: 8,
            angularSpeed: 1.95 * speedMul,
            angle: 0.2,
            color: "#F59E0B",
          },
          {
            id: "gear-r",
            x: 1.75,
            y: 16.0,
            hubRadius: 1.05,
            toothLength: 0.44,
            toothCount: 8,
            angularSpeed: -1.95 * speedMul,
            angle: 0.6,
            color: "#38BDF8",
          },
          {
            id: "gear-c",
            x: 0,
            y: 7.4,
            hubRadius: 1.15,
            toothLength: 0.46,
            toothCount: 9,
            angularSpeed: 2.2 * speedMul,
            angle: 0,
            color: "#D97706",
          },
        ]
      : [
          {
            id: "gear-l",
            x: -1.95,
            y: 16.1,
            hubRadius: 1.15,
            toothLength: 0.45,
            toothCount: 8,
            angularSpeed: 1.45 * speedMul,
            angle: 0.1,
            color: "#F59E0B",
          },
          {
            id: "gear-r",
            x: 1.95,
            y: 16.1,
            hubRadius: 1.15,
            toothLength: 0.45,
            toothCount: 8,
            angularSpeed: -1.45 * speedMul,
            angle: 0.5,
            color: "#38BDF8",
          },
          {
            id: "gear-low-l",
            x: -2.1,
            y: 5.9,
            hubRadius: 0.92,
            toothLength: 0.4,
            toothCount: 7,
            angularSpeed: -1.75 * speedMul,
            angle: 0.3,
            color: "#EAB308",
          },
          {
            id: "gear-low-r",
            x: 2.1,
            y: 5.9,
            hubRadius: 0.92,
            toothLength: 0.4,
            toothCount: 7,
            angularSpeed: 1.75 * speedMul,
            angle: 0.9,
            color: "#60A5FA",
          },
        ];

  // Weight-reactive Seesaw bridges (torque reacts to real marble weight & lever arm!)
  const seesaws: SeesawDef[] =
    style === "chaos"
      ? [
          {
            id: "seesaw-top",
            x: 0,
            y: 12.1,
            halfLength: 2.85,
            halfThick: 0.18,
            angle: 0.04,
            angularVel: 0,
            maxAngle: 0.54,
            stiffness: 1.45,
            damping: 0.92,
          },
          {
            id: "seesaw-low",
            x: 0,
            y: 3.1,
            halfLength: 2.45,
            halfThick: 0.18,
            angle: -0.04,
            angularVel: 0,
            maxAngle: 0.56,
            stiffness: 1.6,
            damping: 0.9,
          },
        ]
      : [
          {
            id: "seesaw-main",
            x: 0,
            y: 11.9,
            halfLength: 2.75,
            halfThick: 0.18,
            angle: 0.03,
            angularVel: 0,
            maxAngle: 0.52,
            stiffness: 1.55,
            damping: 0.91,
          },
        ];

  // Tipping Tilt-Buckets (catch marbles, then dramatically dump 135° when full or timed out!)
  const buckets: TiltBucketDef[] =
    style === "turbo"
      ? [
          {
            id: "bucket-center",
            x: 0,
            y: 9.6,
            width: 1.9,
            height: 0.95,
            capacity: 2,
            angle: 0,
            state: "collecting",
            stateTimer: 0,
            holdTimer: 0,
            dumpDirection: 1,
            containedCount: 0,
            dumpCount: 0,
          },
        ]
      : [
          {
            id: "bucket-left",
            x: -2.45,
            y: 9.1,
            width: 1.85,
            height: 0.95,
            capacity: style === "chaos" ? 2 : 3,
            angle: 0,
            state: "collecting",
            stateTimer: 0,
            holdTimer: 0,
            dumpDirection: 1,
            containedCount: 0,
            dumpCount: 0,
          },
          {
            id: "bucket-right",
            x: 2.45,
            y: 9.1,
            width: 1.85,
            height: 0.95,
            capacity: style === "chaos" ? 2 : 3,
            angle: 0,
            state: "collecting",
            stateTimer: 0,
            holdTimer: 0,
            dumpDirection: -1,
            containedCount: 0,
            dumpCount: 0,
          },
        ];

  // Crown & finale bouncy brass bumpers
  const bumpers: BumperDef[] = [
    { id: "b-top-c", x: 0, y: 18.8, radius: 0.42, kick: 4.8, pulse: 0 },
    { id: "b-top-l", x: -1.6, y: 19.3, radius: 0.34, kick: 4.2, pulse: 0 },
    { id: "b-top-r", x: 1.6, y: 19.3, radius: 0.34, kick: 4.2, pulse: 0 },
    { id: "b-mid-c", x: 0, y: 8.8, radius: 0.46, kick: 5.4, pulse: 0 },
    { id: "b-low-l", x: -1.35, y: 1.6, radius: 0.36, kick: 4.5, pulse: 0 },
    { id: "b-low-r", x: 1.35, y: 1.6, radius: 0.36, kick: 4.5, pulse: 0 },
    ...(style === "chaos"
      ? [
          { id: "b-ch-l", x: -3.2, y: 11.2, radius: 0.36, kick: 5.8, pulse: 0 },
          { id: "b-ch-r", x: 3.2, y: 11.2, radius: 0.36, kick: 5.8, pulse: 0 },
        ]
      : []),
  ];

  // Side Updraft Wind Lifts (dramatic comeback elevator along edges!)
  const windLifts: WindLiftDef[] =
    style === "turbo"
      ? []
      : style === "chaos"
        ? [
            {
              id: "lift-l",
              x: -4.65,
              yMin: 6.2,
              yMax: 13.6,
              halfWidth: 0.65,
              boostVy: 13.5,
              activePulse: 0,
            },
            {
              id: "lift-r",
              x: 4.65,
              yMin: 6.2,
              yMax: 13.6,
              halfWidth: 0.65,
              boostVy: 13.5,
              activePulse: 0,
            },
          ]
        : [
            {
              id: "lift-r",
              x: 4.68,
              yMin: 6.4,
              yMax: 12.8,
              halfWidth: 0.62,
              boostVy: 12.2,
              activePulse: 0,
            },
          ];

  return { gears, seesaws, buckets, ramps, bumpers, windLifts };
}

export function createClocktowerWorld(params: {
  seed: number;
  entries: readonly ClocktowerEntry[];
  courseStyle: ClocktowerCourseStyle;
  winRule: ClocktowerWinRule;
  pickCount: number;
}): ClocktowerWorld {
  const layout = buildCourseLayout(params.courseStyle);
  const world: ClocktowerWorld = {
    seed: params.seed >>> 0,
    courseStyle: params.courseStyle,
    winRule: params.winRule,
    pickCount: Math.max(1, Math.min(params.entries.length, params.pickCount)),
    elapsedMs: 0,
    gateOpened: false,
    gateProgress: 0,
    slowMoActive: false,
    slowMoFactor: 1,
    completed: false,
    marbles: [],
    finishOrder: [],
    finalChute: null,
    ...layout,
    events: [],
    sfxQueue: [],
    nextEventId: 1,
    rngState: (params.seed ^ 0x9e3779b9) >>> 0,
  };

  // Shuffle spawn order deterministically so input order never gives positional bias
  const shuffled = params.entries.map((entry, idx) => ({
    entry,
    sortKey: nextRand(world) + idx * 1e-9,
  }));
  shuffled.sort((a, b) => a.sortKey - b.sortKey);

  const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(shuffled.length * 1.4))));
  shuffled.forEach(({ entry }, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const span = Math.min(7.6, cols * 1.05);
    const baseX = -span / 2 + (cols === 1 ? 0 : (col / (cols - 1)) * span);
    const jitterX = (nextRand(world) - 0.5) * 0.24;
    const baseY = 21.35 + row * 0.88 + (nextRand(world) - 0.5) * 0.14;
    const baseZ = (nextRand(world) - 0.5) * 0.18;
    world.marbles.push({
      id: entry.id,
      label: entry.label,
      color: entry.color,
      playerId: entry.playerId,
      x: Math.max(-4.5, Math.min(4.5, baseX + jitterX)),
      y: baseY,
      z: baseZ,
      vx: (nextRand(world) - 0.5) * 1.4,
      vy: 0,
      vz: 0,
      rotX: nextRand(world) * Math.PI * 2,
      rotZ: nextRand(world) * Math.PI * 2,
      finished: false,
      finishMs: 0,
      stallTimer: 0,
      lowestY: baseY,
      releaseY: null,
      usedLiftTime: {},
      lastBucketId: null,
      hitFlash: 0,
    });
  });

  pushEvent(world, "gate", "출발 게이트 준비");
  return world;
}

/** Collides a marble with a line segment capsule (used for ramps, seesaws, bucket walls, gate). */
function collideSegment(
  m: ClocktowerMarbleSim,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfThick: number,
  bounce: number,
  surfVx = 0,
  surfVy = 0,
): { hit: boolean; nx: number; ny: number; contactX: number; contactY: number; impulse: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { hit: false, nx: 0, ny: 1, contactX: x1, contactY: y1, impulse: 0 };
  }
  const t = Math.max(0, Math.min(1, ((m.x - x1) * dx + (m.y - y1) * dy) / lenSq));
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  const rx = m.x - cx;
  const ry = m.y - cy;
  const distSq = rx * rx + ry * ry;
  const minDist = MARBLE_RADIUS + halfThick;
  if (distSq >= minDist * minDist || distSq < 1e-9) {
    return { hit: false, nx: 0, ny: 1, contactX: cx, contactY: cy, impulse: 0 };
  }
  const dist = Math.sqrt(distSq);
  const nx = rx / dist;
  const ny = ry / dist;
  const pen = minDist - dist;
  m.x += nx * pen;
  m.y += ny * pen;

  const rvx = m.vx - surfVx;
  const rvy = m.vy - surfVy;
  const vn = rvx * nx + rvy * ny;
  let impulse = 0;
  if (vn < 0) {
    impulse = -(1 + bounce) * vn;
    m.vx += impulse * nx;
    m.vy += impulse * ny;
    // Slight tangential friction so marbles roll realistically
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    m.vx -= vt * 0.04 * tx;
    m.vy -= vt * 0.04 * ty;
  }
  return { hit: true, nx, ny, contactX: cx, contactY: cy, impulse };
}

function collideCircle(
  m: ClocktowerMarbleSim,
  cx: number,
  cy: number,
  radius: number,
  bounce: number,
  extraKick = 0,
  surfVx = 0,
  surfVy = 0,
): number {
  const rx = m.x - cx;
  const ry = m.y - cy;
  const distSq = rx * rx + ry * ry;
  const minDist = MARBLE_RADIUS + radius;
  if (distSq >= minDist * minDist || distSq < 1e-9) return 0;
  const dist = Math.sqrt(distSq);
  const nx = rx / dist;
  const ny = ry / dist;
  m.x += nx * (minDist - dist);
  m.y += ny * (minDist - dist);

  const rvx = m.vx - surfVx;
  const rvy = m.vy - surfVy;
  const vn = rvx * nx + rvy * ny;
  let impulse = 0;
  if (vn < 0) {
    impulse = -(1 + bounce) * vn;
    m.vx += impulse * nx;
    m.vy += impulse * ny;
  }
  if (extraKick > 0) {
    m.vx += nx * extraKick;
    m.vy += ny * extraKick;
  }
  return impulse;
}

/** Computes whether the decisive marble is in the finish-gate slow-motion zone. */
function checkSlowMoTrigger(world: ClocktowerWorld): boolean {
  if (world.completed) return false;
  const total = world.marbles.length;
  const finished = world.finishOrder.length;
  const active = world.marbles.filter((m) => !m.finished);
  if (active.length === 0) return false;

  const isLaggardMode = world.winRule === "last" || world.winRule === "bottom-n";
  if (isLaggardMode) {
    // Trigger dramatic slow-mo when the final 2 marbles battle near the funnel!
    const thresholdRemaining = world.winRule === "last" ? 2 : Math.min(total, world.pickCount + 1);
    if (active.length <= thresholdRemaining) {
      const lowestY = Math.min(...active.map((m) => m.y));
      return lowestY < 2.1 && lowestY > FINISH_GATE_Y - 0.2;
    }
    return false;
  }
  // Leader mode (`first`, `top-n`, `ranking`): slow-mo as the decisive winner drops into the gate
  const targetFinishCount = world.winRule === "top-n" ? world.pickCount : 1;
  if (finished === targetFinishCount - 1) {
    const lowestY = Math.min(...active.map((m) => m.y));
    return lowestY < 1.55 && lowestY > FINISH_GATE_Y - 0.1;
  }
  return false;
}

/** Advances the simulation by a single deterministic fixed timestep (`FIXED_DT`). */
function finishMarble(world: ClocktowerWorld, marble: ClocktowerMarbleSim) {
  marble.finished = true;
  marble.finishMs = Math.round(world.elapsedMs);
  world.finishOrder.push(marble);
  const rank = world.finishOrder.length;
  if (rank === world.marbles.length) {
    world.completed = true;
    world.slowMoActive = false;
    world.slowMoFactor = 1;
    pushEvent(world, "finish", `${marble.label} 도착 · 전체 순위 확정`);
    pushSfx(world, "finish", 0.95, marble);
  } else if (rank <= 3) {
    pushEvent(world, "finish", `${rank}위 ${marble.label} 도착`);
    pushSfx(world, rank === 1 ? "finish" : "clink", 0.85, marble);
  }
}

function advanceFinalChute(world: ClocktowerWorld) {
  if (!world.finalChute) {
    world.finalChute = getClocktowerLiveOrder(world)
      .filter((marble) => !marble.finished)
      .map((marble) => ({ marble, x: marble.x, y: marble.y }));
    world.slowMoActive = false;
    world.slowMoFactor = 1;
    pushEvent(world, "gate", "마지막 통로 개방 · 남은 구슬이 결승선으로 이동해요");
  }
  const elapsed = world.elapsedMs - FINAL_CHUTE_MS;
  for (const [index, { marble, x, y }] of world.finalChute.entries()) {
    if (marble.finished) continue;
    const progress = Math.min(1, elapsed / (1050 + index * 35));
    marble.x = x * (1 - progress);
    marble.y = y + (FINISH_GATE_Y - y) * progress;
    marble.z = Math.sin(Math.PI * progress) * 1.6;
    marble.rotZ += 0.055;
    if (progress === 1) finishMarble(world, marble);
  }
}

export function stepClocktowerFixed(world: ClocktowerWorld): void {
  if (world.completed) return;
  if (world.marbles.length === 0) {
    world.completed = true;
    return;
  }

  const dt = FIXED_DT;
  world.elapsedMs += dt * 1000;
  if (world.elapsedMs >= FINAL_CHUTE_MS) {
    advanceFinalChute(world);
    return;
  }
  const gravity = world.courseStyle === "turbo" ? -16.8 : -13.4;

  // Release gate opens smoothly after 0.65s warm-up
  if (!world.gateOpened && world.elapsedMs >= 650) {
    world.gateOpened = true;
    pushEvent(world, "gate", "게이트 개방 · 레이스 시작");
    pushSfx(world, "bucket", 0.9);
  }
  if (world.gateOpened && world.gateProgress < 1) {
    world.gateProgress = Math.min(1, world.gateProgress + dt * 3.4);
  }

  // 1. Advance rotating clockwork gears
  for (const gear of world.gears) {
    gear.angle += gear.angularSpeed * dt;
  }

  // 2. Decay bumper & lift visual pulses
  for (const b of world.bumpers) {
    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt * 4.5);
  }
  for (const lift of world.windLifts) {
    if (lift.activePulse > 0) lift.activePulse = Math.max(0, lift.activePulse - dt * 3.2);
  }

  // 3. Reset bucket occupancy count before checking marbles
  for (const bucket of world.buckets) {
    bucket.containedCount = 0;
  }

  // 4. Integrate marbles & apply gravity + wind lifts + wall boundaries
  const activeMarbles: ClocktowerMarbleSim[] = [];
  for (const m of world.marbles) {
    if (m.finished) continue;
    // A temporary front lane clears the local collision pocket, then normal physics resumes.
    if (m.releaseY !== null) {
      m.y = Math.max(m.releaseY, m.y - 5.8 * dt);
      m.x += -m.x * dt;
      m.z = Math.min(0.9, m.z + dt * 4.5);
      if (m.y <= m.releaseY) {
        m.releaseY = null;
        m.vy = -5.8;
      }
      if (m.y <= FINISH_GATE_Y) finishMarble(world, m);
      continue;
    }
    activeMarbles.push(m);
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 5);

    m.vy += gravity * dt;
    // Gentle Z-centering spring so marbles stay cleanly inside the glass tower depth
    m.vz += -m.z * 18 * dt;
    m.vz *= 0.94;
    m.z += m.vz * dt;
    m.z = Math.max(-0.28, Math.min(0.28, m.z));

    // Side Wind Lift (updraft comeback tube)
    for (const lift of world.windLifts) {
      if (
        Math.abs(m.x - lift.x) <= lift.halfWidth &&
        m.y >= lift.yMin &&
        m.y <= lift.yMax &&
        world.gateOpened &&
        (m.usedLiftTime[lift.id] ?? 0) < 0.48
      ) {
        m.usedLiftTime[lift.id] = (m.usedLiftTime[lift.id] ?? 0) + dt;
        m.vy += (lift.boostVy - m.vy) * dt * 6.5;
        // Gently push inward near the top of the wind tube so marble rejoins the main tower
        if (m.y > lift.yMax - 1.2) {
          m.vx += (lift.x > 0 ? -4.8 : 4.8) * dt * 4;
        }
        if (lift.activePulse < 0.15) {
          pushEvent(world, "lift", `${m.label} · 바람 리프트 진입`);
          pushSfx(world, "lift", 0.8);
        }
        lift.activePulse = 1;
      }
    }

    // Speed clamp for stability
    const speed = Math.hypot(m.vx, m.vy);
    const maxSpeed = world.courseStyle === "turbo" ? 19.5 : 16.5;
    if (speed > maxSpeed) {
      const s = maxSpeed / speed;
      m.vx *= s;
      m.vy *= s;
    }

    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.rotZ -= m.vx * dt * 2.2;
    m.rotX += m.vy * dt * 1.4;

    // Outer glass walls
    if (m.x < -TOWER_HALF_W + MARBLE_RADIUS) {
      m.x = -TOWER_HALF_W + MARBLE_RADIUS;
      if (m.vx < 0) m.vx = -m.vx * 0.58;
    } else if (m.x > TOWER_HALF_W - MARBLE_RADIUS) {
      m.x = TOWER_HALF_W - MARBLE_RADIUS;
      if (m.vx > 0) m.vx = -m.vx * 0.58;
    }
    if (m.y > TOWER_TOP_Y + 3.5) {
      m.y = TOWER_TOP_Y + 3.5;
      if (m.vy > 0) m.vy = -m.vy * 0.3;
    }

    // Hopper release gate bar (blocks marbles until opened)
    if (world.gateProgress < 0.95) {
      const halfSpan = 1.35 * (1 - world.gateProgress);
      collideSegment(m, -halfSpan, 20.42, halfSpan, 20.42, 0.16, 0.25);
    }

    // Static ramps & finish funnel
    for (const ramp of world.ramps) {
      collideSegment(m, ramp.x1, ramp.y1, ramp.x2, ramp.y2, ramp.thickness, ramp.bounce);
    }

    // Bouncy brass bumpers
    for (const b of world.bumpers) {
      const imp = collideCircle(m, b.x, b.y, b.radius, 0.72, b.kick * 0.35);
      if (imp > 0.4) {
        b.pulse = 1;
        m.hitFlash = 1;
        // Slight deterministic tie-break nudge so centered hits never stall vertically
        if (Math.abs(m.vx) < 0.4) {
          m.vx += (nextRand(world) - 0.5) * 2.2;
        }
        pushSfx(world, "bumper", Math.min(1, imp / 8), b);
      }
    }

    // Interlocking Rotating Gears (hub + teeth!)
    for (const gear of world.gears) {
      // Hub collision with tangential surface velocity from gear spin
      const relX = m.x - gear.x;
      const relY = m.y - gear.y;
      const hubSurfVx = -gear.angularSpeed * relY;
      const hubSurfVy = gear.angularSpeed * relX;
      collideCircle(m, gear.x, gear.y, gear.hubRadius, 0.45, 0, hubSurfVx * 0.65, hubSurfVy * 0.65);

      // Tooth paddle segments
      for (let t = 0; t < gear.toothCount; t++) {
        const theta = gear.angle + (t / gear.toothCount) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const tx1 = gear.x + cos * (gear.hubRadius - 0.08);
        const ty1 = gear.y + sin * (gear.hubRadius - 0.08);
        const tx2 = gear.x + cos * (gear.hubRadius + gear.toothLength);
        const ty2 = gear.y + sin * (gear.hubRadius + gear.toothLength);
        const midR = gear.hubRadius + gear.toothLength * 0.6;
        const svx = -gear.angularSpeed * sin * midR;
        const svy = gear.angularSpeed * cos * midR;
        const res = collideSegment(m, tx1, ty1, tx2, ty2, 0.14, 0.55, svx, svy);
        if (res.hit && res.impulse > 2.0) {
          m.hitFlash = 0.8;
          pushSfx(world, "clink", 0.45, m);
        }
      }
    }
  }

  // 5. Weight-reactive Seesaw Bridges
  for (const ss of world.seesaws) {
    let torque = -ss.angle * ss.stiffness * 6.0;
    const cos = Math.cos(ss.angle);
    const sin = Math.sin(ss.angle);
    const x1 = ss.x - cos * ss.halfLength;
    const y1 = ss.y - sin * ss.halfLength;
    const x2 = ss.x + cos * ss.halfLength;
    const y2 = ss.y + sin * ss.halfLength;

    for (const m of activeMarbles) {
      // Approximate surface velocity at marble lever arm
      const armX = m.x - ss.x;
      const armY = m.y - ss.y;
      const svx = -ss.angularVel * armY;
      const svy = ss.angularVel * armX;
      const res = collideSegment(m, x1, y1, x2, y2, ss.halfThick, 0.42, svx, svy);
      if (res.hit) {
        const lever = (res.contactX - ss.x) * cos + (res.contactY - ss.y) * sin;
        // Weight pushes down on whichever side the marble lands (positive lever tilts clockwise -> negative angle)
        torque -= lever * 4.4 + res.impulse * lever * 0.45;
        // Catapult effect: if the seesaw is snapping upward under the marble, add lively launch!
        if (svy > 1.8 && res.ny > 0.3) {
          m.vy += Math.min(4.2, svy * 0.65);
          m.hitFlash = 1;
          pushEvent(world, "seesaw", `${m.label} · 시소 반동으로 점프`);
        }
      }
    }

    ss.angularVel += torque * dt;
    ss.angularVel *= Math.pow(ss.damping, dt * 60);
    ss.angle += ss.angularVel * dt;
    if (ss.angle > ss.maxAngle) {
      ss.angle = ss.maxAngle;
      if (ss.angularVel > 0) ss.angularVel *= -0.35;
    } else if (ss.angle < -ss.maxAngle) {
      ss.angle = -ss.maxAngle;
      if (ss.angularVel < 0) ss.angularVel *= -0.35;
    }
  }

  // 6. Tipping Tilt-Buckets (3-wall U-cup that catches marbles and dumps dramatically!)
  for (const bucket of world.buckets) {
    const cos = Math.cos(bucket.angle);
    const sin = Math.sin(bucket.angle);
    const hw = bucket.width / 2;
    const hh = bucket.height / 2;

    const toWorld = (lx: number, ly: number): Vec2 => ({
      x: bucket.x + lx * cos - ly * sin,
      y: bucket.y + lx * sin + ly * cos,
    });
    const bl = toWorld(-hw, -hh);
    const br = toWorld(hw, -hh);
    const tl = toWorld(-hw - 0.14, hh);
    const tr = toWorld(hw + 0.14, hh);

    const dumpingAngularVel =
      bucket.state === "dumping"
        ? -bucket.dumpDirection * 5.2
        : bucket.state === "resetting"
          ? bucket.dumpDirection * 2.8
          : 0;

    for (const m of activeMarbles) {
      // Check if marble is currently resting inside the bucket interior (local coordinates)
      const dx = m.x - bucket.x;
      const dy = m.y - bucket.y;
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      if (
        bucket.state === "collecting" &&
        Math.abs(localX) < hw + 0.12 &&
        localY > -hh - 0.1 &&
        localY < hh + 0.35
      ) {
        bucket.containedCount++;
        m.lastBucketId = bucket.id;
      }

      // Collide against the 3 walls of the U-bucket
      const walls: [Vec2, Vec2][] = [
        [bl, br],
        [bl, tl],
        [br, tr],
      ];
      for (const [p1, p2] of walls) {
        const svx = -dumpingAngularVel * (m.y - bucket.y);
        const svy = dumpingAngularVel * (m.x - bucket.x);
        collideSegment(m, p1.x, p1.y, p2.x, p2.y, 0.12, 0.34, svx, svy);
      }
    }

    // State machine for bucket tipping
    if (bucket.state === "collecting") {
      if (bucket.containedCount > 0) {
        bucket.holdTimer += dt;
      } else {
        bucket.holdTimer = 0;
      }
      // Tip when full OR when 1+ marble has been held > 2.3s (prevents trapping the last marble!)
      const remainingUnfinished = activeMarbles.length;
      const dynamicCap = Math.min(bucket.capacity, Math.max(1, remainingUnfinished));
      if (bucket.containedCount >= dynamicCap || bucket.holdTimer >= 2.15) {
        bucket.state = "dumping";
        bucket.stateTimer = 0;
        bucket.holdTimer = 0;
        bucket.dumpCount++;
        // Alternate dump direction slightly for chaos
        if (bucket.dumpCount % 2 === 0 && world.courseStyle === "chaos") {
          bucket.dumpDirection = bucket.dumpDirection === 1 ? -1 : 1;
        }
        pushEvent(world, "bucket", `기울어진 바가지에서 구슬 ${bucket.containedCount}개 방출`);
        pushSfx(world, "bucket", 1);
      }
    } else if (bucket.state === "dumping") {
      bucket.stateTimer += dt;
      const targetAngle = -bucket.dumpDirection * 2.35; // ~135° full dump
      const step = -bucket.dumpDirection * 5.6 * dt;
      bucket.angle += step;
      if (
        (bucket.dumpDirection === 1 && bucket.angle <= targetAngle) ||
        (bucket.dumpDirection === -1 && bucket.angle >= targetAngle)
      ) {
        bucket.angle = targetAngle;
        if (bucket.stateTimer >= 0.95) {
          bucket.state = "resetting";
          bucket.stateTimer = 0;
        }
      }
    } else {
      bucket.stateTimer += dt;
      const step = bucket.dumpDirection * 3.1 * dt;
      bucket.angle += step;
      if (
        (bucket.dumpDirection === 1 && bucket.angle >= 0) ||
        (bucket.dumpDirection === -1 && bucket.angle <= 0)
      ) {
        bucket.angle = 0;
        bucket.state = "collecting";
        bucket.stateTimer = 0;
      }
    }
  }

  // 7. Marble-to-marble 2.5D elastic collisions (authentic jostling & overtaking!)
  const minDist = MARBLE_RADIUS * 2;
  const minDistSq = minDist * minDist;
  for (let i = 0; i < activeMarbles.length; i++) {
    const a = activeMarbles[i]!;
    for (let j = i + 1; j < activeMarbles.length; j++) {
      const b = activeMarbles[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDistSq || distSq < 1e-8) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.52;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = -(1 + 0.72) * vn * 0.5;
        a.vx -= imp * nx;
        a.vy -= imp * ny;
        b.vx += imp * nx;
        b.vy += imp * ny;
        // Subtle Z separation kick for rich 3D visual depth
        const zKick = (nextRand(world) - 0.5) * 0.4;
        a.vz -= zKick;
        b.vz += zKick;
        if (Math.abs(vn) > 3.2) {
          pushSfx(world, "clink", Math.min(0.7, Math.abs(vn) / 10), a);
        }
      }
    }
  }

  // 8. Anti-stall watchdog + Finish Gate detection
  for (const m of activeMarbles) {
    if (world.gateOpened) {
      if (m.y < m.lowestY - 0.4) {
        m.lowestY = m.y;
        m.stallTimer = 0;
      } else {
        m.stallTimer += dt;
      }
      if (m.stallTimer > 2.8) {
        m.releaseY = Math.max(FINISH_GATE_Y, Math.min(m.lowestY, m.y) - 1.4);
        m.stallTimer = 0;
      }
    }

    if (m.y <= FINISH_GATE_Y) finishMarble(world, m);
  }
  if (world.completed) return;

  // 9. Update slow-motion drama state
  const shouldSlow = checkSlowMoTrigger(world);
  if (shouldSlow && !world.slowMoActive) {
    pushEvent(world, "slowmo", "결승선 직전 · 슬로 모션");
  }
  world.slowMoActive = shouldSlow;
  const targetFactor = shouldSlow ? 0.32 : 1.0;
  world.slowMoFactor += (targetFactor - world.slowMoFactor) * Math.min(1, dt * 12);
}

/**
 * Returns live sorted standings during a running race:
 * finished marbles first (by finishMs), then active marbles sorted by lowest Y (closest to gate).
 */
export function getClocktowerLiveOrder(world: ClocktowerWorld): ClocktowerMarbleSim[] {
  const active = world.marbles
    .filter((m) => !m.finished)
    .sort((a, b) => a.y - b.y || (a.id < b.id ? -1 : Number(a.id > b.id)));
  return [...world.finishOrder, ...active];
}

/** Runs the entire simulation headless (used for deterministic tests or instant preview/skip). */
export function runClocktowerToCompletion(world: ClocktowerWorld): ClocktowerMarbleSim[] {
  while (!world.completed) stepClocktowerFixed(world);
  return world.finishOrder;
}
