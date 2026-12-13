// Every client and the room server advance exactly one 40 ms step per input.
// Positions are metres down the course and lane widths from its centre.
export const STEP_MS = 40;
export const MAX_STEPS = 1500;
export const TRACK_LENGTH = 1500;
export type Steering = "0" | "1" | "2";
export type Gate = { distance: number; boost: number; barriers: number[] };

export function makeCourse(seed: number): Gate[] {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let boost = 0;
  return Array.from({ length: 18 }, (_, i) => {
    const other = [-1, 0, 1].filter((lane) => lane !== boost);
    if (i > 0) boost = other[random() < 0.5 ? 0 : 1]!;
    const barriers = [-1, 0, 1].filter((lane) => lane !== boost);
    if (i % 4 !== 3) barriers.splice(random() < 0.5 ? 0 : 1, 1);
    return { distance: 88 + i * 80, boost, barriers };
  });
}

export function newDriver() {
  return {
    distance: 0,
    lane: 0,
    velocity: 0,
    speed: 8,
    steps: 0,
    boosts: 0,
    hits: 0,
    gate: 0,
    turbo: 0,
    impact: 0,
    timeMs: null as number | null,
  };
}
export type Driver = ReturnType<typeof newDriver>;

export function drive(car: Driver, input: Steering, course: Gate[]) {
  if (car.timeMs !== null || car.steps >= MAX_STEPS) return;
  const dt = STEP_MS / 1000;
  const direction = input === "1" ? -1 : input === "2" ? 1 : 0;
  car.velocity += (direction * 2.85 - car.velocity) * (direction ? 0.35 : 0.55);
  car.lane = Math.max(-1.1, Math.min(1.1, car.lane + car.velocity * dt));
  const scraping = Math.abs(car.lane) >= 1.1 && direction === Math.sign(car.lane);
  car.turbo = Math.max(0, car.turbo - 1);
  car.impact = Math.max(0, car.impact - 1);
  const target = scraping ? 32 : car.turbo ? 65 : 47;
  car.speed += Math.max(-18 * dt, Math.min((car.turbo ? 40 : 11) * dt, target - car.speed));
  const previous = car.distance;
  car.distance += car.speed * dt;
  const gate = course[car.gate];
  if (gate && car.distance >= gate.distance) {
    car.gate++;
    if (Math.abs(car.lane - gate.boost) <= 0.45) {
      car.turbo = 30;
      car.boosts++;
    } else if (gate.barriers.some((lane) => Math.abs(lane - car.lane) <= 0.55)) {
      car.turbo = 0;
      car.impact = 16;
      car.hits++;
      car.speed = Math.max(26, car.speed - 22);
    }
  }
  if (car.distance >= TRACK_LENGTH) {
    // Interpolate the crossing so two drivers within one step can still be ranked.
    const fraction = (TRACK_LENGTH - previous) / (car.distance - previous);
    car.timeMs = Math.round((car.steps + fraction) * STEP_MS);
    car.distance = TRACK_LENGTH;
  }
  car.steps++;
}

export function replayRace(seed: number, inputs: string) {
  const course = makeCourse(seed);
  const car = newDriver();
  for (const input of inputs) drive(car, input as Steering, course);
  return { timeMs: car.timeMs, boosts: car.boosts, hits: car.hits };
}
