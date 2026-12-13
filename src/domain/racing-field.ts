import { drive, MAX_STEPS, STEP_MS, TRACK_LENGTH, type Driver, type Gate } from "./racing-engine";
import type { Racer } from "./racing-game";

export type RaceRival = Pick<Racer, "id" | "nickname"> &
  Pick<Driver, "lane" | "distance" | "speed"> & {
    index: number;
    rank: number;
  };

export type CarSample = Pick<
  Driver,
  "steps" | "distance" | "lane" | "speed" | "velocity" | "turbo" | "impact"
> & {
  type: "car";
  id: string;
};

type Track = {
  sample: CarSample;
  received: number;
  lane: number;
  distance: number;
  lastFrame: number;
};

function isSample(packet: unknown): packet is CarSample {
  if (!packet || typeof packet !== "object") return false;
  const p = packet as CarSample;
  return (
    p.type === "car" &&
    typeof p.id === "string" &&
    Number.isInteger(p.steps) &&
    p.steps >= 0 &&
    p.steps <= MAX_STEPS &&
    Number.isFinite(p.lane) &&
    Math.abs(p.lane) <= 1.1 &&
    Number.isFinite(p.velocity) &&
    Math.abs(p.velocity) <= 3 &&
    Number.isFinite(p.distance) &&
    p.distance >= 0 &&
    p.distance <= TRACK_LENGTH &&
    Number.isFinite(p.speed) &&
    p.speed >= 0 &&
    p.speed <= 66 &&
    Number.isInteger(p.turbo) &&
    p.turbo >= 0 &&
    p.turbo <= 30 &&
    Number.isInteger(p.impact) &&
    p.impact >= 0 &&
    p.impact <= 16
  );
}

// Predict a few simulation ticks to the local render time, including pads and
// obstacles. This state is purely visual and never feeds the driver's replay.
function project(p: CarSample, step: number, course: Gate[]) {
  const ticks = Math.max(0, Math.min(8, step - p.steps));
  if (ticks === 0) return p;
  const gate = course.findIndex((item) => item.distance > p.distance);
  const car: Driver = {
    ...p,
    gate: gate < 0 ? course.length : gate,
    hits: 0,
    boosts: 0,
    timeMs: null,
  };
  const steering = Math.abs(p.velocity) < 1.7 ? "0" : p.velocity < 0 ? "1" : "2";
  for (let i = 0; i < ticks; i++) {
    const lane = car.lane,
      distance = car.distance;
    drive(car, steering, course);
    if (i + 1 > ticks) {
      car.distance = distance + (car.distance - distance) * (ticks - i);
      car.lane = lane + (car.lane - lane) * (ticks - i);
    }
  }
  return car;
}

const STALE_MS = 1600;

export function createRaceField(self: string, roster: readonly Racer[], course: Gate[]) {
  const grid = roster.map((r) => r.id).sort();
  const tracks = new Map<string, Track>();
  function update(packet: unknown, now: number) {
    if (!isSample(packet) || packet.id === self || !grid.includes(packet.id)) return;
    const t = tracks.get(packet.id);
    if (t && t.sample.steps > packet.steps) return;
    if (!t || now - t.received > STALE_MS) {
      tracks.set(packet.id, {
        sample: packet,
        received: now,
        lane: packet.lane,
        distance: packet.distance,
        lastFrame: -Infinity,
      });
    } else {
      t.received = now;
      t.sample = packet;
    }
  }

  function sample(now: number, elapsed: number, distance: number, standings: readonly Racer[]) {
    // The local car is drawn one physics tick behind its accumulated inputs.
    const step = elapsed / STEP_MS - 1;
    const rivals: RaceRival[] = [];
    let finished = 0;
    for (const row of standings) {
      if (row.id === self) continue;
      if (row.timeMs !== null) {
        finished++;
        continue;
      }
      const t = tracks.get(row.id);
      if (!t || now - t.received > STALE_MS || step - t.sample.steps > STALE_MS / STEP_MS) continue;
      const target = project(t.sample, step, course);
      const delta = now - t.lastFrame;
      // Catch up smoothly when a fresh steering sample changes our prediction.
      const mix = 1 - Math.exp(-delta / 58);
      t.lane += (target.lane - t.lane) * mix;
      const coast = t.distance + (target.speed * Math.min(50, delta)) / 1000;
      t.distance = Math.min(target.distance, coast) + Math.max(0, target.distance - coast) * mix;
      t.lastFrame = now;
      rivals.push({
        id: row.id,
        nickname: row.nickname,
        lane: t.lane,
        distance: t.distance,
        speed: target.speed,
        index: grid.indexOf(row.id),
        rank: 0,
      });
    }
    // Half a metre of tolerance avoids flickering ranks while running side by side.
    const rankAt = (d: number) => 1 + finished + rivals.filter((r) => r.distance > d + 0.5).length;
    const complete = rivals.length + finished === standings.length - 1;
    for (const rival of rivals)
      rival.rank = rankAt(rival.distance) + Number(distance > rival.distance + 0.5);
    return { rivals, rank: complete ? rankAt(distance) : null };
  }
  return { update, sample };
}
