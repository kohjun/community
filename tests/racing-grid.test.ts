import assert from "node:assert/strict";
import { test } from "node:test";
import {
  makeStartingGrid,
  raceCountdown,
  RACE_COUNTDOWN_SECONDS,
  type Racer,
} from "../src/domain/racing-game";

test("the ten-second countdown uses the shared starting instant, even on rejoin", () => {
  assert.equal(RACE_COUNTDOWN_SECONDS, 10);
  for (let i = 10; i > 0; i--) {
    assert.equal(raceCountdown(-1000 * i), i);
    assert.equal(raceCountdown(-1000 * i + 999), i);
  }
  assert.equal(raceCountdown(-13000), 10);
  assert.equal(raceCountdown(-3660), 4);
  assert.equal(raceCountdown(0), 0);
  assert.equal(raceCountdown(2100), 0);
});

test("2-12 drivers occupy distinct centred boxes, three per row, identically on every phone", () => {
  for (let count = 2; count <= 12; count++) {
    const racers: Racer[] = Array.from({ length: count }, (_, i) => ({
      id: "p" + (count - i),
      nickname: "참가" + i,
      boosts: 0,
      hits: 0,
      timeMs: null,
    }));
    const grid = makeStartingGrid(racers, racers[0]!.id);
    assert.equal(grid.length, count);
    assert.equal(new Set(grid.map((r) => r.index)).size, count);
    for (const racer of racers) {
      const own = makeStartingGrid(racers, racer.id);
      assert.deepEqual(
        own,
        grid.map((slot) => ({ ...slot, self: slot.id === racer.id })),
      );
    }
    for (let row = 0; row < Math.ceil(count / 3); row++) {
      const lanes = grid.filter((r) => r.row === row).map((r) => r.lane);
      const size = Math.min(3, count - row * 3);
      assert.deepEqual(lanes, size === 1 ? [0] : size === 2 ? [-0.75, 0.75] : [-1, 0, 1]);
      assert.ok(lanes.every((lane) => Math.abs(lane) + 0.4 <= 1.5));
    }
    assert.ok(racers.every((r) => r.timeMs === null));
  }
});
