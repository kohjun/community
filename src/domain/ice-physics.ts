import {
  ICE_BODY_RADIUS,
  ICE_DASH_MS,
  ICE_HZ,
  ICE_RADIUS,
  ICE_TICKS,
  type IceBody,
  type IceFrame,
  type IceInput,
  type IceItem,
} from "./ice-brawl";

const STEP_MS = 1000 / ICE_HZ;
const SKATE_SPEED = 5;
const DASH_SPEED = 14;
const HIT_WINDOW = 2 * ICE_HZ;
const RESPAWN_MS = 1500;
const SHIELD_MS = 1200;

// Roster order stays fixed for the entire match, including during respawns.
type Hit = { by: number; tick: number; dash: boolean };
export type IceWorld = IceFrame & { seed: number; hits: (Hit | null)[] };

function random(world: IceWorld) {
  world.seed = (Math.imul(world.seed, 1664525) + 1013904223) >>> 0;
  return world.seed / 4294967296;
}

export function createIceWorld(ids: readonly string[], seed: number): IceWorld {
  return {
    tick: 0,
    seed,
    radius: ICE_RADIUS,
    items: [],
    hits: ids.map(() => null),
    players: ids.map((id, i) => {
      const angle = (i * 2 * Math.PI) / ids.length;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      return {
        id,
        dx,
        dy,
        x: -dx * 5.6,
        y: -dy * 5.6,
        vx: 0,
        vy: 0,
        score: 0,
        falls: 0,
        dash: 0,
        cooldown: 0,
        out: 0,
        shield: 0,
        slip: 0,
        magnet: 0,
      };
    }),
  };
}

function clearance(world: IceWorld, x: number, y: number, ignore?: IceBody) {
  let distance = Infinity;
  for (const p of world.players) {
    if (p !== ignore && !p.out)
      distance = Math.min(distance, Math.hypot(p.x - x, p.y - y) - ICE_BODY_RADIUS);
  }
  for (const item of world.items) {
    distance = Math.min(distance, Math.hypot(item.x - x, item.y - y) - item.radius);
  }
  return distance;
}

function respawn(world: IceWorld, player: IceBody) {
  // Choose an open spot near the centre, even when several players re-enter together.
  const angle = random(world) * 2 * Math.PI;
  let best = -Infinity;
  for (let i = 0; i <= 12; i++) {
    const r = i === 0 ? 0 : world.radius * 0.44;
    const x = r * Math.cos(angle + (i * Math.PI) / 6);
    const y = r * Math.sin(angle + (i * Math.PI) / 6);
    const distance = Math.min(world.radius - r, clearance(world, x, y, player));
    if (distance > best) {
      best = distance;
      player.x = x;
      player.y = y;
      player.dx = -Math.cos(angle + (i * Math.PI) / 6);
      player.dy = -Math.sin(angle + (i * Math.PI) / 6);
    }
  }
  player.shield = SHIELD_MS;
}

function decrease(ms: number) {
  return ms > STEP_MS + 1e-6 ? ms - STEP_MS : 0;
}

function steer(world: IceWorld, index: number, input?: IceInput) {
  const p = world.players[index]!;
  if (p.out) {
    p.out = decrease(p.out);
    if (!p.out) respawn(world, p);
    return;
  }
  if (p.dash) {
    p.dash = decrease(p.dash);
    if (!p.dash) {
      // Bleed off the boost without stopping the slide entirely.
      p.vx *= SKATE_SPEED / DASH_SPEED;
      p.vy *= SKATE_SPEED / DASH_SPEED;
    }
  }
  p.cooldown = decrease(p.cooldown);
  p.shield = decrease(p.shield);
  p.slip = decrease(p.slip);
  p.magnet = decrease(p.magnet);
  const hit = world.hits[index];
  if (p.dash || p.slip || (hit?.dash && world.tick - hit.tick <= 5)) return;

  const x = input && Number.isFinite(input.x) ? input.x : 0;
  const y = input && Number.isFinite(input.y) ? input.y : 0;
  const length = Math.hypot(x, y);
  if (length > 0.05) {
    p.dx = x / length;
    p.dy = y / length;
    const speed = SKATE_SPEED * Math.min(length, 1);
    p.vx += (speed * p.dx - p.vx) * 0.1;
    p.vy += (speed * p.dy - p.vy) * 0.1;
  } else {
    p.vx *= 0.96;
    p.vy *= 0.96;
  }
  if (input?.dash && !p.cooldown) {
    p.dash = 200;
    p.cooldown = ICE_DASH_MS;
    p.shield = 0;
    p.vx = p.dx * DASH_SPEED;
    p.vy = p.dy * DASH_SPEED;
  }
}

function collide(world: IceWorld, i: number, j: number) {
  const a = world.players[i]!;
  const b = world.players[j]!;
  if (a.out || b.out || a.shield || b.shield) return;
  const x = b.x - a.x;
  const y = b.y - a.y;
  const distance = Math.hypot(x, y);
  const overlap = 2 * ICE_BODY_RADIUS - distance;
  if (overlap <= 0) return;
  const nx = distance ? x / distance : 1;
  const ny = distance ? y / distance : 0;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;

  // Resolve the closing component only. A glancing hit leaves tangential speed intact.
  const fromA = a.vx * nx + a.vy * ny;
  const fromB = -b.vx * nx - b.vy * ny;
  const closing = fromA + fromB;
  if (closing <= 0) return;
  const dashA = a.dash > 0 && fromA > 1;
  const dashB = b.dash > 0 && fromB > 1;
  const impulse = closing * 0.92 + (dashA || dashB ? 3.5 : closing > 1 ? 1.5 : 0);
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  if (dashA) a.dash = 0;
  if (dashB) b.dash = 0;
  // Resting contact and being run into do not grant a knockout.
  if (closing > 1 && fromA > 1 && (!dashB || dashA))
    world.hits[j] = { by: i, tick: world.tick, dash: dashA };
  if (closing > 1 && fromB > 1 && (!dashA || dashB))
    world.hits[i] = { by: j, tick: world.tick, dash: dashB };
}

function spawnItem(world: IceWorld) {
  const every = 2.5 * ICE_HZ;
  if (world.tick % every) return;
  const kind = (["magnet", "banana", "snowball"] as const)[(world.tick / every) % 3]!;
  const start = random(world) * 2 * Math.PI;
  const rolling = kind === "snowball";
  const rings = rolling ? [1] : [0.18 + random(world) * 0.56, 0.35, 0.74];
  const drift = random(world) - 0.5;
  const speed = rolling ? 5.5 : 0;
  const radius = rolling ? 0.95 : 0.45;
  // Give players room to react. Account for the snowball's first step and
  // skip a fully blocked spawn instead of hitting someone before it is visible.
  let best = 0;
  let spot: IceItem | undefined;
  for (const ring of rings) {
    for (let i = 0; i < 24; i++) {
      const angle = start + (i * Math.PI) / 12;
      const x = Math.cos(angle) * world.radius * ring;
      const y = Math.sin(angle) * world.radius * ring;
      const gap = clearance(world, x, y) - radius - speed / ICE_HZ;
      if (gap <= best) continue;
      best = gap;
      spot = {
        id: world.tick,
        kind,
        x,
        y,
        vx: rolling ? -Math.cos(angle + drift) * speed : 0,
        vy: rolling ? -Math.sin(angle + drift) * speed : 0,
        radius,
      };
      if (best >= 1.25) break;
    }
    if (best >= 1.25) break;
  }
  if (spot) world.items.push(spot);
}

function advanceItem(world: IceWorld, item: IceItem) {
  item.x += item.vx / ICE_HZ;
  item.y += item.vy / ICE_HZ;
  // Item IDs are the unique ticks at which items enter the rink.
  if (Math.hypot(item.x, item.y) > world.radius || world.tick - item.id > 15 * ICE_HZ) return false;
  for (const p of world.players) {
    if (p.out || p.shield || Math.hypot(p.x - item.x, p.y - item.y) > item.radius + ICE_BODY_RADIUS)
      continue;
    if (item.kind === "magnet") {
      p.magnet = 4500;
    } else if (item.kind === "banana") {
      p.dash = 0;
      p.slip = 700;
      const speed = Math.max(6, Math.hypot(p.vx, p.vy));
      p.vx = p.dx * speed;
      p.vy = p.dy * speed;
    } else {
      p.dash = 0;
      p.slip = 400;
      p.vx = item.vx * 2;
      p.vy = item.vy * 2;
    }
    return false;
  }
  return true;
}

function fall(world: IceWorld, index: number) {
  const p = world.players[index]!;
  const hit = world.hits[index];
  if (hit && world.tick - hit.tick <= HIT_WINDOW) world.players[hit.by]!.score++;
  world.hits[index] = null;
  p.falls++;
  p.out = RESPAWN_MS;
  p.vx = p.vy = p.cooldown = p.dash = p.shield = p.slip = p.magnet = 0;
}

export function stepIceWorld(world: IceWorld, inputs: ReadonlyMap<string, IceInput>) {
  if (world.tick >= ICE_TICKS) return;
  world.tick++;
  world.radius = ICE_RADIUS * (1 - 0.44 * (world.tick / ICE_TICKS));
  const players = world.players;
  players.forEach((p, i) => steer(world, i, inputs.get(p.id)));
  for (const holder of players) {
    if (!holder.magnet) continue;
    for (const p of players) {
      if (p.out || p.shield || p.dash || p === holder) continue;
      const dx = holder.x - p.x;
      const dy = holder.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 7) {
        p.vx += (12 / ICE_HZ) * (dx / d);
        p.vy += (12 / ICE_HZ) * (dy / d);
      }
    }
  }
  for (const p of players) {
    const scale = Math.max(1, Math.hypot(p.vx, p.vy) / 18);
    p.vx /= scale;
    p.vy /= scale;
    p.x += p.vx / ICE_HZ;
    p.y += p.vy / ICE_HZ;
  }
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) collide(world, i, j);
  }
  players.forEach((p, i) => {
    if (!p.out && Math.hypot(p.x, p.y) > world.radius) fall(world, i);
  });
  spawnItem(world);
  world.items = world.items.filter((item) => advanceItem(world, item));
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

function motion(p: IceBody | IceItem) {
  return { x: round(p.x), y: round(p.y), vx: round(p.vx), vy: round(p.vy) };
}

// Quantise only the wire copy. Simulation and reconnect checkpoints retain full precision.
export function iceFrame(world: IceWorld): IceFrame {
  return {
    tick: world.tick,
    radius: round(world.radius),
    players: world.players.map((p) => ({
      ...p,
      ...motion(p),
      dx: round(p.dx),
      dy: round(p.dy),
      dash: Math.round(p.dash),
      cooldown: Math.round(p.cooldown),
      out: Math.round(p.out),
      shield: Math.round(p.shield),
      slip: Math.round(p.slip),
      magnet: Math.round(p.magnet),
    })),
    items: world.items.map((item) => ({ ...item, ...motion(item) })),
  };
}
