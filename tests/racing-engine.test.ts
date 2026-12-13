import assert from "node:assert/strict";
import { test } from "node:test";
import {
  drive,
  makeCourse,
  MAX_STEPS,
  newDriver,
  replayRace,
  STEP_MS,
  TRACK_LENGTH,
  type Steering,
} from "../src/domain/racing-engine";

test("holding either edge clamps the driver and releasing the wall restores speed", () => {
  for (const [out, back, edge] of [
    ["1", "2", -1.1],
    ["2", "1", 1.1],
  ] as const) {
    const car = newDriver();
    for (let i = 0; i < 100; i++) drive(car, out, []);
    assert.equal(car.lane, edge);
    const scrapingSpeed = car.speed;
    for (let i = 0; i < 12; i++) drive(car, back, []);
    assert.ok(Math.abs(car.lane) < 1);
    assert.ok(car.speed > scrapingSpeed);
  }
});

test("crossing a pad once accelerates, hitting a barrier cancels turbo and the effects expire", () => {
  const car = { ...newDriver(), speed: 47 };
  const gates = [
    { distance: 1, boost: 0, barriers: [-1, 1] },
    { distance: 5, boost: 1, barriers: [0] },
  ];
  drive(car, "0", gates);
  assert.ok(car.turbo > 0);
  drive(car, "0", gates);
  assert.equal(car.boosts, 1);
  assert.ok(car.speed > 47);
  drive(car, "0", gates);
  assert.equal(car.hits, 1);
  assert.equal(car.turbo, 0);
  assert.ok(car.impact > 0);
  assert.ok(car.speed < 47);
  for (let i = 0; i < 40; i++) drive(car, "0", gates);
  assert.equal(car.impact, 0);
  assert.equal(car.hits, 1);
  assert.equal(car.boosts, 1);
});

test("finish times distinguish crossings in the same step and finished drivers stop", () => {
  const crossings = [0.5, 1].map((remaining) => {
    const car = { ...newDriver(), distance: TRACK_LENGTH - remaining, speed: 47, steps: 900 };
    drive(car, "0", []);
    assert.equal(car.timeMs, 900 * STEP_MS + Math.round((1000 * remaining) / 47));
    assert.equal(car.distance, TRACK_LENGTH);
    const final = { ...car };
    drive(car, "2", []);
    assert.deepEqual(car, final);
    return car.timeMs;
  });
  assert.notEqual(crossings[0], crossings[1]);
});

test("seeded courses are repeatable and every pad is reachable within the time limit", () => {
  const seeds = [1, 0x7ffffffe, ...Array.from({ length: 64 }, (_, i) => i * 65537)];
  assert.notDeepEqual(makeCourse(1), makeCourse(2));
  for (const seed of seeds) {
    const course = makeCourse(seed);
    assert.deepEqual(makeCourse(seed), course);
    const car = newDriver();
    let inputs = "";
    while (car.timeMs === null && car.steps < MAX_STEPS) {
      const aim = course[car.gate]?.boost ?? 0;
      const error = aim - car.lane - car.velocity * 0.05;
      const input: Steering = error < -0.08 ? "1" : error > 0.08 ? "2" : "0";
      drive(car, input, course);
      inputs += input;
    }
    assert.ok(car.timeMs && car.timeMs <= MAX_STEPS * STEP_MS);
    assert.equal(car.boosts, course.length);
    assert.equal(car.hits, 0);
    assert.deepEqual(replayRace(seed, inputs), { timeMs: car.timeMs, boosts: car.boosts, hits: 0 });
    assert.equal(replayRace(seed, inputs.slice(0, -1)).timeMs, null);
    for (const input of ["0", "1", "2"]) {
      const replay = replayRace(seed, input.repeat(MAX_STEPS));
      assert.ok(
        replay.timeMs && replay.timeMs > car.timeMs && replay.timeMs <= MAX_STEPS * STEP_MS,
      );
    }
  }
});
