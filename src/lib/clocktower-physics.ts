import type {
  ClocktowerCourseStyle,
  ClocktowerEntry,
  ClocktowerWinRule,
} from "@/domain/clocktower-game";

/**
 * Deterministic 2.5D orthographic Rube Goldberg Clocktower physics engine.
 * Every browser/device running the same `(seed, entries, courseStyle)` executes identical
 * fixed-timestep physics (`FIXED_DT = 1 / 120`), producing identical peg combos, seesaw launches,
 * tipping-bucket cascades, wind-lift rebounds, and finish order.
 */

export const FIXED_DT = 1 / 120;
export const TOWER_HALF_W = 5.4;
export const TOWER_TOP_Y = 23.0;
export const FINISH_GATE_Y = -1.6;
export const MARBLE_RADIUS = 0.4;
export const BOTTOM_SLOWMO_Y = FINISH_GATE_Y + (TOWER_TOP_Y - FINISH_GATE_Y) * 0.15; // ~2.09
/**
 * Deadline for the original 2–30 marble courses. Larger draws need more time in the finish funnel.
 */
export const CLOCKTOWER_RESULT_TIMEOUT_MS = 45_000;
export function clocktowerResultTimeoutMs(entryCount: number): number {
  return entryCount > 30 ? 65_000 : CLOCKTOWER_RESULT_TIMEOUT_MS;
}
/** Hopper release gate bar (shared with the 2D renderer). */
export const HOPPER_GATE_Y = 20.55;
export const HOPPER_GATE_HALF_SPAN = 1.8;
/** A marble must descend this far below its best point to count as progress. */
const PROGRESS_EPSILON = 0.35;
/** Sim time without progress before the watchdog nudges a marble out of a pocket. */
const NO_PROGRESS_RESCUE_MS = 6000;
/** After this many failed nudges the marble is dropped into the finish funnel. */
const FUNNEL_DROP_AFTER_RESCUES = 3;

export interface Vec2 {
  x: number;
  y: number;
}

export interface ClocktowerMarbleSim {
  id: string;
  entryNumber: number;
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
  lastBucketId: string | null;
  hitFlash: number;
  hitCombo: number;
  lastHitMs: number;
  trail: Vec2[];
  /** Lowest y reached so far (progress toward the finish gate). */
  bestY: number;
  /** Sim ms since the marble last set a new lowest point. */
  noProgressMs: number;
  /** Rescue nudges applied by the progress watchdog (last resort: funnel drop). */
  rescues: number;
  /** Sim ms during which wind lifts ignore this marble (after a rescue nudge). */
  liftBlockMs: number;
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

export interface PegDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  pulse: number; // 1 -> 0 elastic scale bounce & glow
}

export interface BumperDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  kick: number;
  pulse: number; // 1 -> 0 elastic scale bounce & shockwave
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
  kind: "clink" | "gear" | "bumper" | "bucket" | "lift" | "finish";
  intensity: number;
  pitchStep?: number;
}

export interface ClocktowerImpactEvent {
  id: number;
  kind: "peg" | "bumper" | "gear" | "bucket" | "seesaw" | "finish";
  x: number;
  y: number;
  color: string;
  intensity: number;
  rank?: number;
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
  slowMoWindowMs: number;
  slowMoUsedForCount: number;
  completed: boolean;
  marbles: ClocktowerMarbleSim[];
  finishOrder: ClocktowerMarbleSim[];
  gears: GearDef[];
  seesaws: SeesawDef[];
  buckets: TiltBucketDef[];
  ramps: RampDef[];
  pegs: PegDef[];
  bumpers: BumperDef[];
  windLifts: WindLiftDef[];
  events: ClocktowerSimEvent[];
  sfxQueue: ClocktowerSfxSignal[];
  impacts: ClocktowerImpactEvent[];
  nextEventId: number;
  rngState: number;
  trailTick: number;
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
  intensity = 0.75,
  pitchStep?: number,
) {
  if (world.sfxQueue.length >= 8) return;
  world.sfxQueue.push({
    id: world.nextEventId++,
    kind,
    intensity,
    ...(pitchStep !== undefined ? { pitchStep } : {}),
  });
}

function pushImpact(
  world: ClocktowerWorld,
  kind: ClocktowerImpactEvent["kind"],
  x: number,
  y: number,
  color: string,
  intensity = 0.85,
  rank?: number,
) {
  if (world.impacts.length >= 24) world.impacts.shift();
  world.impacts.push({
    id: world.nextEventId++,
    kind,
    x,
    y,
    color,
    intensity,
    ...(rank !== undefined ? { rank } : {}),
  });
}

function buildCourseLayout(style: ClocktowerCourseStyle): {
  gears: GearDef[];
  seesaws: SeesawDef[];
  buckets: TiltBucketDef[];
  ramps: RampDef[];
  pegs: PegDef[];
  bumpers: BumperDef[];
  windLifts: WindLiftDef[];
} {
  const speedMul = style === "turbo" ? 1.48 : style === "chaos" ? 1.32 : 1.0;

  // Outer guiding ramps & finish funnel shelves
  const ramps: RampDef[] = [
    // Starting hopper V-shelf (opens via gate at center y=20.42)
    { id: "hopper-l", x1: -5.3, y1: 22.0, x2: -1.7, y2: 20.63, thickness: 0.22, bounce: 0.35 },
    { id: "hopper-r", x1: 5.3, y1: 22.0, x2: 1.7, y2: 20.63, thickness: 0.22, bounce: 0.35 },
    // Upper deflectors guiding into interlocking gears
    { id: "def-ul", x1: -5.4, y1: 18.6, x2: -4.35, y2: 17.95, thickness: 0.22, bounce: 0.45 },
    { id: "def-ur", x1: 5.4, y1: 18.6, x2: 4.35, y2: 17.95, thickness: 0.22, bounce: 0.45 },
    // Mid-upper baffles above seesaw
    { id: "mid-l", x1: -5.4, y1: 13.8, x2: -3.3, y2: 12.75, thickness: 0.22, bounce: 0.48 },
    { id: "mid-r", x1: 5.4, y1: 13.8, x2: 3.3, y2: 12.75, thickness: 0.22, bounce: 0.48 },
    // Lower side chutes toward the finish funnel
    { id: "low-l", x1: -5.4, y1: 5.3, x2: -3.0, y2: 4.05, thickness: 0.22, bounce: 0.45 },
    { id: "low-r", x1: 5.4, y1: 5.3, x2: 3.0, y2: 4.05, thickness: 0.22, bounce: 0.45 },
    // Grand brass finish funnel leading into center gate (gap width = 2.04)
    { id: "funnel-l", x1: -5.4, y1: 2.25, x2: -1.02, y2: -0.9, thickness: 0.26, bounce: 0.32 },
    { id: "funnel-r", x1: 5.4, y1: 2.25, x2: 1.02, y2: -0.9, thickness: 0.26, bounce: 0.32 },
  ];

  // Crisp metallic brass pinball pegs (distinct from glowing ring bumpers!)
  const pegs: PegDef[] = [
    // Upper crown pin array
    { id: "p-u1", x: -2.6, y: 19.3, radius: 0.24, pulse: 0 },
    { id: "p-u2", x: -1.2, y: 19.3, radius: 0.24, pulse: 0 },
    { id: "p-u3", x: 1.2, y: 19.3, radius: 0.24, pulse: 0 },
    { id: "p-u4", x: 2.6, y: 19.3, radius: 0.24, pulse: 0 },
    // Mid-field pin array
    { id: "p-m1", x: -3.55, y: 14.3, radius: 0.24, pulse: 0 },
    { id: "p-m2", x: 0, y: 14.2, radius: 0.25, pulse: 0 },
    { id: "p-m3", x: 3.55, y: 14.3, radius: 0.24, pulse: 0 },
    // Lower pachinko pin scatter before final funnel
    { id: "p-l1", x: -2.65, y: 3.45, radius: 0.24, pulse: 0 },
    { id: "p-l2", x: 0, y: 4.35, radius: 0.25, pulse: 0 },
    { id: "p-l3", x: 2.65, y: 3.45, radius: 0.24, pulse: 0 },
    { id: "p-f1", x: -0.95, y: 0.9, radius: 0.23, pulse: 0 },
    { id: "p-f2", x: 0.95, y: 0.9, radius: 0.23, pulse: 0 },
  ];

  // Interlocking rotating toothed clockwork gears
  const gears: GearDef[] =
    style === "turbo"
      ? [
          {
            id: "gear-l",
            x: -1.8,
            y: 16.0,
            hubRadius: 1.05,
            toothLength: 0.44,
            toothCount: 8,
            angularSpeed: 1.95 * speedMul,
            angle: 0.2,
            color: "#0A84FE",
          },
          {
            id: "gear-r",
            x: 1.8,
            y: 16.0,
            hubRadius: 1.05,
            toothLength: 0.44,
            toothCount: 8,
            angularSpeed: -1.95 * speedMul,
            angle: 0.6,
            color: "#A7D4FF",
          },
          {
            id: "gear-c",
            x: 0,
            y: 7.4,
            hubRadius: 1.12,
            toothLength: 0.45,
            toothCount: 9,
            angularSpeed: 2.2 * speedMul,
            angle: 0,
            color: "#2365AA",
          },
        ]
      : [
          {
            id: "gear-l",
            x: -2.0,
            y: 16.1,
            hubRadius: 1.12,
            toothLength: 0.45,
            toothCount: 8,
            angularSpeed: 1.45 * speedMul,
            angle: 0.1,
            color: "#0A84FE",
          },
          {
            id: "gear-r",
            x: 2.0,
            y: 16.1,
            hubRadius: 1.12,
            toothLength: 0.45,
            toothCount: 8,
            angularSpeed: -1.45 * speedMul,
            angle: 0.5,
            color: "#A7D4FF",
          },
          {
            id: "gear-low-l",
            x: -2.15,
            y: 6.45,
            hubRadius: 0.85,
            toothLength: 0.38,
            toothCount: 7,
            angularSpeed: -1.75 * speedMul,
            angle: 0.3,
            color: "#467FB8",
          },
          {
            id: "gear-low-r",
            x: 2.15,
            y: 6.45,
            hubRadius: 0.85,
            toothLength: 0.38,
            toothCount: 7,
            angularSpeed: 1.75 * speedMul,
            angle: 0.9,
            color: "#76B8F4",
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
            halfLength: 2.2,
            halfThick: 0.18,
            angle: 0.04,
            angularVel: 0,
            maxAngle: 0.45,
            stiffness: 1.45,
            damping: 0.92,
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
            y: 9.65,
            width: 1.95,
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
            y: 9.2,
            width: 1.9,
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
            y: 9.2,
            width: 1.9,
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

  // Large glowing ring Bumpers (visually unmistakable vs brass pegs!)
  const bumpers: BumperDef[] = [
    { id: "b-top-c", x: 0, y: 18.25, radius: 0.42, kick: 5.2, pulse: 0 },
    { id: "b-mid-c", x: 0, y: 8.55, radius: 0.56, kick: 5.8, pulse: 0 },
    { id: "b-low-l", x: -1.65, y: 1.95, radius: 0.45, kick: 4.8, pulse: 0 },
    { id: "b-low-r", x: 1.65, y: 1.95, radius: 0.45, kick: 4.8, pulse: 0 },
    ...(style === "chaos"
      ? [
          { id: "b-ch-l", x: -3.55, y: 11.0, radius: 0.4, kick: 6.0, pulse: 0 },
          { id: "b-ch-r", x: 3.55, y: 11.0, radius: 0.4, kick: 6.0, pulse: 0 },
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
              yMax: 11.3,
              halfWidth: 0.65,
              boostVy: 13.5,
              activePulse: 0,
            },
            {
              id: "lift-r",
              x: 4.65,
              yMin: 6.2,
              yMax: 11.3,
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
              yMax: 11.3,
              halfWidth: 0.62,
              boostVy: 12.2,
              activePulse: 0,
            },
          ];

  return { gears, seesaws, buckets, ramps, pegs, bumpers, windLifts };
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
    slowMoWindowMs: 0,
    slowMoUsedForCount: -1,
    completed: false,
    marbles: [],
    finishOrder: [],
    ...layout,
    events: [],
    sfxQueue: [],
    impacts: [],
    nextEventId: 1,
    rngState: (params.seed ^ 0x9e3779b9) >>> 0,
    trailTick: 0,
  };

  // Preserve stable 1-based display number while deterministically shuffling spawn slots
  const shuffled = params.entries.map((entry, idx) => ({
    entry,
    entryNumber: idx + 1,
    sortKey: nextRand(world) + idx * 1e-9,
  }));
  shuffled.sort((a, b) => a.sortKey - b.sortKey);

  const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(shuffled.length * 1.4))));
  shuffled.forEach(({ entry, entryNumber }, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const span = Math.min(7.4, cols * 1.08);
    const baseX = -span / 2 + (cols === 1 ? 0 : (col / (cols - 1)) * span);
    const jitterX = (nextRand(world) - 0.5) * 0.22;
    const baseY = 21.4 + row * 0.9 + (nextRand(world) - 0.5) * 0.12;
    const x = Math.max(-4.4, Math.min(4.4, baseX + jitterX));
    world.marbles.push({
      id: entry.id,
      entryNumber,
      label: entry.label,
      color: entry.color,
      playerId: entry.playerId,
      x,
      y: baseY,
      z: 0,
      vx: (nextRand(world) - 0.5) * 1.4,
      vy: 0,
      vz: 0,
      rotX: nextRand(world) * Math.PI * 2,
      rotZ: nextRand(world) * Math.PI * 2,
      finished: false,
      finishMs: 0,
      stallTimer: 0,
      lastBucketId: null,
      hitFlash: 0,
      hitCombo: 0,
      lastHitMs: -1000,
      trail: [],
      bestY: baseY,
      noProgressMs: 0,
      rescues: 0,
      liftBlockMs: 0,
    });
  });

  pushEvent(world, "gate", "시계탑 톱니바퀴 가동 준비!");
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

/** Triggers a crisp ~0.35s slow-motion window when the decisive marble enters the bottom 15% zone. */
function updateSlowMoClimax(world: ClocktowerWorld, dt: number): void {
  if (world.completed) {
    world.slowMoActive = false;
    world.slowMoFactor = 1;
    return;
  }

  if (world.slowMoWindowMs > 0) {
    // Decrement in real-feel time (~350ms real duration at 0.35x timescale ≈ 125ms sim time)
    world.slowMoWindowMs = Math.max(
      0,
      world.slowMoWindowMs - (dt * 1000) / Math.max(0.32, world.slowMoFactor),
    );
    world.slowMoActive = world.slowMoWindowMs > 0;
  } else {
    const active = world.marbles.filter((m) => !m.finished);
    if (active.length > 0) {
      const total = world.marbles.length;
      const finished = world.finishOrder.length;
      const isLaggardMode = world.winRule === "last" || world.winRule === "bottom-n";

      let inDecisiveZone = false;
      if (isLaggardMode) {
        const thresholdRemaining =
          world.winRule === "last" ? 2 : Math.min(total, world.pickCount + 1);
        if (active.length <= thresholdRemaining && world.slowMoUsedForCount !== active.length) {
          const lowestY = Math.min(...active.map((m) => m.y));
          if (lowestY <= BOTTOM_SLOWMO_Y && lowestY > FINISH_GATE_Y + 0.1) {
            inDecisiveZone = true;
            world.slowMoUsedForCount = active.length;
          }
        }
      } else {
        const targetFinishCount = world.winRule === "top-n" ? world.pickCount : 1;
        if (finished === targetFinishCount - 1 && world.slowMoUsedForCount !== finished) {
          const lowestY = Math.min(...active.map((m) => m.y));
          if (lowestY <= BOTTOM_SLOWMO_Y && lowestY > FINISH_GATE_Y + 0.1) {
            inDecisiveZone = true;
            world.slowMoUsedForCount = finished;
          }
        }
      }

      if (inDecisiveZone) {
        world.slowMoWindowMs = 350;
        world.slowMoActive = true;
        pushEvent(world, "slowmo", "슬로모션! 슬롯 진입 직전 승부!");
      }
    }
  }

  const targetFactor = world.slowMoActive ? 0.35 : 1.0;
  world.slowMoFactor += (targetFactor - world.slowMoFactor) * Math.min(1, dt * 16);
}

/** Advances the simulation by a single deterministic fixed timestep (`FIXED_DT`). */
export function stepClocktowerFixed(world: ClocktowerWorld): void {
  if (world.completed) return;

  const dt = FIXED_DT;
  world.elapsedMs += dt * 1000;
  world.trailTick++;
  const gravity = world.courseStyle === "turbo" ? -16.8 : -13.4;

  // Release gate opens smoothly after 0.65s warm-up
  if (!world.gateOpened && world.elapsedMs >= 650) {
    world.gateOpened = true;
    pushEvent(world, "gate", "출발 게이트 개방! 구슬들이 쏟아집니다!");
    pushSfx(world, "bucket", 0.9);
  }
  if (world.gateOpened && world.gateProgress < 1) {
    world.gateProgress = Math.min(1, world.gateProgress + dt * 3.4);
  }

  // 1. Advance rotating clockwork gears
  for (const gear of world.gears) {
    gear.angle += gear.angularSpeed * dt;
  }

  // 2. Decay peg, bumper & lift visual pulses
  for (const p of world.pegs) {
    if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 5.2);
  }
  for (const b of world.bumpers) {
    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt * 4.2);
  }
  for (const lift of world.windLifts) {
    if (lift.activePulse > 0) lift.activePulse = Math.max(0, lift.activePulse - dt * 3.2);
  }

  // 3. Reset bucket occupancy count before checking marbles
  for (const bucket of world.buckets) {
    bucket.containedCount = 0;
  }

  // 4. Integrate marbles & apply gravity + wind lifts + wall boundaries + pegs + bumpers + gears
  const activeMarbles: ClocktowerMarbleSim[] = [];
  const recordTrailThisStep = world.trailTick % 2 === 0; // ~60Hz trail samples (10-12 frames)

  for (const m of world.marbles) {
    if (m.finished) continue;
    activeMarbles.push(m);
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 5);

    m.vy += gravity * dt;

    // Side Wind Lift (updraft comeback tube)
    if (m.liftBlockMs > 0) m.liftBlockMs = Math.max(0, m.liftBlockMs - dt * 1000);
    for (const lift of world.windLifts) {
      if (
        m.liftBlockMs <= 0 &&
        Math.abs(m.x - lift.x) <= lift.halfWidth &&
        m.y >= lift.yMin &&
        m.y <= lift.yMax &&
        world.gateOpened
      ) {
        m.vy += (lift.boostVy - m.vy) * dt * 6.5;
        if (m.y > lift.yMax - 0.9) {
          // Pop out toward the center in a low arc (clears the deflector ramp overhead).
          const exitVx = lift.x > 0 ? -6.5 : 6.5;
          m.vx += (exitVx - m.vx) * Math.min(1, dt * 12);
          m.vy = Math.min(m.vy, 5.2);
          m.liftBlockMs = 7000;
        }
        if (lift.activePulse < 0.15) {
          pushEvent(world, "lift", `${m.label} 바람 리프트 탑승! 위로 복귀!`);
          pushSfx(world, "lift", 0.8);
        }
        lift.activePulse = 1;
      }
    }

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

    if (recordTrailThisStep && world.gateOpened) {
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > 11) m.trail.shift();
    }

    // Outer walls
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

    // Hopper release gate bar
    if (world.gateProgress < 0.95) {
      const halfSpan = HOPPER_GATE_HALF_SPAN * (1 - world.gateProgress);
      collideSegment(m, -halfSpan, HOPPER_GATE_Y, halfSpan, HOPPER_GATE_Y, 0.16, 0.25);
    }

    // Static ramps & finish funnel
    for (const ramp of world.ramps) {
      const reach = MARBLE_RADIUS + ramp.thickness;
      if (m.y < Math.min(ramp.y1, ramp.y2) - reach || m.y > Math.max(ramp.y1, ramp.y2) + reach)
        continue;
      collideSegment(m, ramp.x1, ramp.y1, ramp.x2, ramp.y2, ramp.thickness, ramp.bounce);
    }

    // Metallic pinball Pegs (pentatonic chime + scale bounce + spark!)
    for (const peg of world.pegs) {
      const imp = collideCircle(m, peg.x, peg.y, peg.radius, 0.62, 0.65);
      if (imp > 0.35) {
        peg.pulse = 1;
        m.hitFlash = 0.9;
        if (world.elapsedMs - m.lastHitMs <= 900) {
          m.hitCombo = Math.min(14, m.hitCombo + 1);
        } else {
          m.hitCombo = 0;
        }
        m.lastHitMs = world.elapsedMs;
        if (Math.abs(m.vx) < 0.45) {
          m.vx += (nextRand(world) - 0.5) * 2.1;
        }
        const intensity = Math.min(1, Math.max(0.45, imp / 7));
        pushSfx(world, "clink", intensity, m.hitCombo);
        pushImpact(world, "peg", peg.x, peg.y, m.color, intensity);
      }
    }

    // Large glowing ring Bumpers (punchy bumper_pop + shockwave + sparks!)
    for (const b of world.bumpers) {
      const imp = collideCircle(m, b.x, b.y, b.radius, 0.76, b.kick * 0.36);
      if (imp > 0.4) {
        b.pulse = 1;
        m.hitFlash = 1;
        if (world.elapsedMs - m.lastHitMs <= 900) {
          m.hitCombo = Math.min(14, m.hitCombo + 1);
        } else {
          m.hitCombo = 0;
        }
        m.lastHitMs = world.elapsedMs;
        if (Math.abs(m.vx) < 0.45) {
          m.vx += (nextRand(world) - 0.5) * 2.4;
        }
        const intensity = Math.min(1.15, Math.max(0.65, imp / 6.5));
        pushSfx(world, "bumper", intensity, m.hitCombo);
        pushImpact(world, "bumper", b.x, b.y, "#3B8FE5", intensity);
      }
    }

    // Interlocking Rotating Gears (hub + teeth!)
    for (const gear of world.gears) {
      const relX = m.x - gear.x;
      const relY = m.y - gear.y;
      // The entire rotating gear is inside this disk, including the rounded tooth tips.
      const reach = gear.hubRadius + gear.toothLength + 0.14 + MARBLE_RADIUS;
      if (relX * relX + relY * relY > reach * reach) continue;
      const hubSurfVx = -gear.angularSpeed * relY;
      const hubSurfVy = gear.angularSpeed * relX;
      collideCircle(m, gear.x, gear.y, gear.hubRadius, 0.45, 0, hubSurfVx * 0.65, hubSurfVy * 0.65);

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
        if (res.hit && res.impulse > 1.8) {
          m.hitFlash = 0.85;
          pushSfx(world, "gear", 0.65, t);
          pushImpact(world, "gear", res.contactX, res.contactY, gear.color, 0.65);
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
      const armX = m.x - ss.x;
      const armY = m.y - ss.y;
      const svx = -ss.angularVel * armY;
      const svy = ss.angularVel * armX;
      const res = collideSegment(m, x1, y1, x2, y2, ss.halfThick, 0.42, svx, svy);
      if (res.hit) {
        const lever = (res.contactX - ss.x) * cos + (res.contactY - ss.y) * sin;
        torque -= lever * 4.4 + res.impulse * lever * 0.45;
        if (svy > 1.8 && res.ny > 0.3) {
          m.vy += Math.min(4.2, svy * 0.65);
          m.hitFlash = 1;
          pushEvent(world, "seesaw", `시소 반동! ${m.label} 공중 점프!`);
          pushImpact(world, "seesaw", res.contactX, res.contactY, "#6DB6FF", 0.85);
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

  // 6. Tipping Tilt-Buckets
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
    const walls = [
      [bl, br],
      [bl, tl],
      [br, tr],
    ] as const;
    const reach = Math.hypot(hw + 0.14, hh) + MARBLE_RADIUS + 0.12;

    const dumpingAngularVel =
      bucket.state === "dumping"
        ? -bucket.dumpDirection * 5.2
        : bucket.state === "resetting"
          ? bucket.dumpDirection * 2.8
          : 0;

    for (const m of activeMarbles) {
      const dx = m.x - bucket.x;
      const dy = m.y - bucket.y;
      if (dx * dx + dy * dy > reach * reach) continue;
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

      for (const [p1, p2] of walls) {
        const svx = -dumpingAngularVel * (m.y - bucket.y);
        const svy = dumpingAngularVel * (m.x - bucket.x);
        collideSegment(m, p1.x, p1.y, p2.x, p2.y, 0.12, 0.34, svx, svy);
      }
    }

    if (bucket.state === "collecting") {
      if (bucket.containedCount > 0) {
        bucket.holdTimer += dt;
      } else {
        bucket.holdTimer = 0;
      }
      const remainingUnfinished = activeMarbles.length;
      const dynamicCap = Math.min(bucket.capacity, Math.max(1, remainingUnfinished));
      if (bucket.containedCount >= dynamicCap || bucket.holdTimer >= 2.15) {
        bucket.state = "dumping";
        bucket.stateTimer = 0;
        bucket.holdTimer = 0;
        bucket.dumpCount++;
        if (bucket.dumpCount % 2 === 0 && world.courseStyle === "chaos") {
          bucket.dumpDirection = bucket.dumpDirection === 1 ? -1 : 1;
        }
        pushEvent(
          world,
          "bucket",
          `틸트 바가지 만원! ${bucket.containedCount}개 구슬 와르르 대역전!`,
        );
        pushSfx(world, "bucket", 1);
        pushImpact(world, "bucket", bucket.x, bucket.y, "#0A84FE", 1);
      }
    } else if (bucket.state === "dumping") {
      bucket.stateTimer += dt;
      const targetAngle = -bucket.dumpDirection * 2.35;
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

  // 7. Marble-to-marble elastic collisions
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
        if (Math.abs(vn) > 3.2) {
          pushSfx(world, "clink", Math.min(0.65, Math.abs(vn) / 10));
        }
      }
    }
  }

  // 8. Anti-stall watchdog + Finish Gate detection
  for (const m of activeMarbles) {
    if (world.gateOpened) {
      const speed = Math.hypot(m.vx, m.vy);
      if (speed < 0.55) {
        m.stallTimer += dt;
        if (m.stallTimer > 1.35) {
          // Resting on a central fixture (level seesaw, bucket rim): roll it off outward.
          // Near the walls or in the funnel zone: push toward the center exit.
          const onCentralFixture = m.y > 3.2 && Math.abs(m.x) < 3.0;
          const side = m.x === 0 ? (nextRand(world) < 0.5 ? -1 : 1) : Math.sign(m.x);
          const dir = onCentralFixture ? side : -side;
          m.vx += dir * (2.6 + nextRand(world) * 1.4);
          m.vy += 3.1;
          m.stallTimer = 0;
        }
      } else {
        m.stallTimer = Math.max(0, m.stallTimer - dt * 2);
      }

      if (world.elapsedMs > 42_000) {
        m.vx += -m.x * 0.9 * dt;
        m.vy -= 9.5 * dt;
      }

      // Progress watchdog: a marble that has not reached a new low point for a while is caught in
      // a pocket (jittering fast enough to dodge the low-speed check above). Nudge it out first;
      // if that keeps failing, drop it into the finish funnel so every run is guaranteed to end.
      if (m.y < m.bestY - PROGRESS_EPSILON) {
        m.bestY = m.y;
        m.noProgressMs = 0;
      } else {
        m.noProgressMs += dt * 1000;
      }
      if (m.noProgressMs >= NO_PROGRESS_RESCUE_MS) {
        m.rescues++;
        m.noProgressMs = NO_PROGRESS_RESCUE_MS / 2;
        m.liftBlockMs = 4000;
        if (m.rescues >= FUNNEL_DROP_AFTER_RESCUES) {
          m.x = (nextRand(world) - 0.5) * 0.6;
          m.y = 1.75;
          m.vx = 0;
          m.vy = -3;
          m.bestY = m.y;
          m.noProgressMs = 0;
          pushEvent(world, "lift", `${m.label} 구조 엘리베이터로 결승 깔때기 투입!`);
          pushSfx(world, "lift", 0.7);
        } else {
          const towardCenter = m.x > 0 ? -1 : 1;
          m.vx = towardCenter * (3.6 + nextRand(world) * 1.2);
          m.vy = m.y > 3 ? -2.5 : 2.2;
          m.hitFlash = 1;
        }
      }
    }

    if (m.y <= FINISH_GATE_Y) {
      m.finished = true;
      m.finishMs = Math.round(world.elapsedMs);
      world.finishOrder.push(m);
      const rank = world.finishOrder.length;
      pushImpact(world, "finish", m.x, FINISH_GATE_Y, m.color, 1, rank);
      if (rank === 1) {
        pushEvent(world, "finish", `1위 골인! ${m.label} (${(m.finishMs / 1000).toFixed(2)}초)`);
        pushSfx(world, "finish", 1);
      } else if (rank === world.marbles.length) {
        pushEvent(world, "finish", `마지막 도착: ${m.label} — 전체 순위 확정!`);
        pushSfx(world, "finish", 0.95);
      } else if (rank <= 3) {
        pushEvent(world, "finish", `${rank}위 도착: ${m.label}`);
        pushSfx(world, "clink", 0.85, rank + 3);
      }
    }
  }

  // 9. Update bottom-15% 0.35s slow-motion climax
  updateSlowMoClimax(world, dt);

  // 10. Completion check
  if (world.finishOrder.length >= world.marbles.length) {
    world.completed = true;
    world.slowMoActive = false;
    world.slowMoFactor = 1;
  }
}

export function getClocktowerLiveOrder(world: ClocktowerWorld): ClocktowerMarbleSim[] {
  const active = world.marbles
    .filter((m) => !m.finished)
    .sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
  return [...world.finishOrder, ...active];
}

/** Finish with the same fixed steps as live play, leaving the main thread free between batches. */
export async function fastForwardClocktower(
  world: ClocktowerWorld,
  signal: AbortSignal,
): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  while (!world.completed && !signal.aborted) {
    const deadline = performance.now() + 8;
    do {
      stepClocktowerFixed(world);
    } while (!world.completed && performance.now() < deadline);
    // Fast-forwarded collisions have already passed when the next frame is painted.
    world.impacts.length = 0;
    world.sfxQueue.length = 0;
    if (!world.completed) {
      if (scheduler?.yield) await scheduler.yield();
      else await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
}

export function runClocktowerToCompletion(
  world: ClocktowerWorld,
  maxSimSeconds = 60,
): ClocktowerMarbleSim[] {
  const maxSteps = Math.ceil(maxSimSeconds / FIXED_DT);
  for (let i = 0; i < maxSteps && !world.completed; i++) {
    stepClocktowerFixed(world);
  }
  if (!world.completed) {
    const remaining = world.marbles
      .filter((m) => !m.finished)
      .sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
    for (const m of remaining) {
      m.finished = true;
      m.finishMs = Math.round(world.elapsedMs);
      world.finishOrder.push(m);
    }
    world.completed = true;
  }
  return world.finishOrder;
}
