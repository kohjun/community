import assert from "node:assert/strict";
import { test } from "node:test";
import { createRaceField } from "../src/domain/racing-field";
import { drive, makeCourse, newDriver, STEP_MS } from "../src/domain/racing-engine";

const roster = ["a", "b"].map((id) => ({
  id,
  nickname: "Player " + id,
  boosts: 0,
  hits: 0,
  timeMs: null,
}));
const course = makeCourse(37);
const start = { ...newDriver(), type: "car", id: "b" };

test("live field shows only real opponents and swaps places in either direction", () => {
  const field = createRaceField("a", roster, course);
  for (const invalid of [
    { ...start, id: "a" },
    { ...start, id: "x" },
    { ...start, speed: Infinity },
    { ...start, lane: 5 },
    null,
  ])
    field.update(invalid, 0);
  assert.deepEqual(field.sample(0, -2000, 0, roster), { rank: null, rivals: [] });
  field.update(start, 100);
  const grid = field.sample(100, -1000, 0, roster);
  assert.equal(grid.rivals[0]!.nickname, "Player b");
  assert.equal(grid.rank, 1);
  field.update({ ...start, steps: 100, distance: 120, lane: 1, speed: 46 }, 1100);
  const behind = field.sample(1100, 4040, 110, roster);
  assert.equal(behind.rank, 2);
  assert.equal(behind.rivals[0]!.rank, 1);
  field.update({ ...start, steps: 99, distance: 500 }, 1102);
  const ahead = field.sample(1550, 4490, 143, roster);
  assert.equal(ahead.rank, 1);
  assert.equal(ahead.rivals[0]!.rank, 2);
  assert.equal(ahead.rivals[0]!.index, grid.rivals[0]!.index);
  assert.equal(ahead.rivals[0]!.lane > 0.9, true);
  assert.deepEqual(field.sample(3200, 6140, 228, roster), { rank: null, rivals: [] });
  const after = [{ ...roster[1]!, timeMs: 30123 }, roster[0]!];
  assert.deepEqual(field.sample(32100, 31140, 1450, after), { rank: 2, rivals: [] });
});

test("prediction follows the race clock over a boost and stops extrapolating during signal loss", () => {
  const field = createRaceField("a", roster, course);
  const driver = newDriver();
  while (driver.distance < 85) drive(driver, "0", course);
  assert.equal(driver.boosts, 0);
  const packet = { ...driver, type: "car", id: "b" };
  field.update(packet, 1000);
  for (let i = 0; i < 5; i++) drive(driver, "0", course);
  assert.equal(driver.boosts, 1);
  const projected = field.sample(1200, (driver.steps + 1) * STEP_MS, driver.distance, roster);
  assert.ok(Math.abs(projected.rivals[0]!.distance - driver.distance) < 0.0001);
  assert.equal(projected.rank, 1);
  assert.equal(packet.boosts, 0);
  for (let i = 0; i < 3; i++) drive(driver, "0", course);
  const stale = field.sample(2350, (driver.steps + 25) * STEP_MS, driver.distance + 60, roster);
  assert.ok(Math.abs(stale.rivals[0]!.distance - driver.distance) < 0.0001);
  field.update({ ...driver, type: "car", id: "b" }, 3500);
  assert.equal(
    field.sample(3501, (driver.steps + 1) * STEP_MS, driver.distance - 3, roster).rank,
    2,
  );
});
