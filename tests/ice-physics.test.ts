import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ICE_BODY_RADIUS,
  ICE_DASH_MS,
  ICE_HZ,
  ICE_RADIUS,
  ICE_TICKS,
  type IceInput,
  type IceItem,
} from "../src/domain/ice-brawl";
import { createIceWorld, iceFrame, stepIceWorld, type IceWorld } from "../src/domain/ice-physics";

function advance(world: IceWorld, count: number, input?: IceInput) {
  const inputs = new Map<string, IceInput>();
  if (input) inputs.set("a", input);
  for (let i = 0; i < count; i++) stepIceWorld(world, inputs);
}

test("all seats are distinct, inside the ice, and looking toward the centre", () => {
  for (let n = 2; n <= 12; n++) {
    const { players } = createIceWorld(
      Array.from({ length: n }, (_, i) => String(i)),
      1,
    );
    for (const p of players) {
      assert.ok(Math.hypot(p.x, p.y) < ICE_RADIUS - ICE_BODY_RADIUS);
      assert.ok(p.x * p.dx + p.y * p.dy < 0);
      for (const q of players) {
        if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > ICE_BODY_RADIUS * 2);
      }
    }
  }
});

test("analog thrust is bounded, coasts on release, and rejects repeated dashes", () => {
  const world = createIceWorld(["a", "b"], 100);
  const p = world.players[0]!;
  advance(world, 10, { x: 1, y: 1, dash: false });
  const speed = Math.hypot(p.vx, p.vy);
  const other = createIceWorld(["a", "b"], 100);
  advance(other, 10, { x: 100, y: 0, dash: false });
  assert.ok(Math.abs(speed - other.players[0]!.vx) < 0.001);
  advance(world, 1, { x: NaN, y: Infinity, dash: false });
  assert.ok(Math.hypot(p.vx, p.vy) > 0 && Math.hypot(p.vx, p.vy) < speed);
  const dash = { x: 1, y: 0, dash: true };
  advance(world, 1, dash);
  assert.equal(p.cooldown, ICE_DASH_MS);
  assert.ok(p.dash > 0 && p.vx > speed);
  advance(world, (ICE_DASH_MS * ICE_HZ) / 1000 - 1, dash);
  assert.equal(p.dash, 0);
  assert.ok(p.cooldown > 0);
  advance(world, 1, dash);
  assert.ok(p.dash > 0);
});

test("a timed dash knocks a rival off for one point, then they respawn protected", () => {
  const world = createIceWorld(["a", "b"], 1);
  const a = world.players[0]!;
  const b = world.players[1]!;
  advance(world, 57, { x: 1, y: 0, dash: false });
  advance(world, 1, { x: 1, y: 0, dash: true });
  advance(world, 20);
  assert.equal(a.score, 1);
  assert.equal(b.falls, 1);
  assert.ok(b.out > 0);
  advance(world, Math.round((b.out * ICE_HZ) / 1000) - 1);
  assert.ok(b.out > 0);
  assert.equal(a.score, 1);
  advance(world, 1);
  assert.equal(b.out, 0);
  assert.ok(b.shield > 0 && Math.hypot(b.x, b.y) < world.radius / 2);
  Object.assign(a, { x: b.x - 1, y: b.y, vx: 10 });
  advance(world, 1);
  assert.equal(b.vx, 0);
  advance(world, 36);
  assert.equal(b.shield, 0);
  assert.equal(b.falls, 1);
  assert.equal(a.score, 1);
});

test("a fall from your own movement costs no points and stale contacts cannot score", () => {
  const world = createIceWorld(["a", "b"], 7);
  const a = world.players[0]!;
  const b = world.players[1]!;
  a.score = 3;
  advance(world, 38, { x: -1, y: 0, dash: false });
  assert.equal(a.falls, 1);
  assert.equal(a.score, 3);
  assert.equal(b.score, 0);
  world.hits[1] = { by: 0, tick: 1, dash: false };
  advance(world, 30);
  b.x = world.radius + 0.1;
  advance(world, 1);
  assert.equal(b.falls, 1);
  assert.equal(a.score, 3);
});

test("the last real impact replaces a previous attacker's credit", () => {
  const world = createIceWorld(["a", "b", "c"], 7);
  Object.assign(world.players[0]!, { x: 0, y: 0, vx: 4 });
  Object.assign(world.players[1]!, { x: 1.26, y: 0 });
  advance(world, 1);
  assert.equal(world.hits[1]?.by, 0);
  Object.assign(world.players[1]!, { x: 9.9, y: 0, vx: 0 });
  Object.assign(world.players[2]!, { x: 8.65, y: 0, vx: 8 });
  advance(world, 3);
  assert.deepEqual(
    world.players.map((p) => p.score),
    [0, 0, 1],
  );
  assert.equal(world.players[1]!.falls, 1);
});

function placeItem(world: IceWorld, kind: IceItem["kind"]) {
  const { x, y } = world.players[0]!;
  world.items.push({
    kind,
    x,
    y,
    radius: 0.5,
    vx: kind === "snowball" ? 5 : 0,
    vy: 0,
    id: world.tick,
  });
  advance(world, 1);
  assert.equal(world.items.length, 0);
}

test("a banana causes an uncontrolled skid, a snowball launches, and magnets pull", () => {
  const world = createIceWorld(["a", "b"], 97);
  const a = world.players[0]!;
  const b = world.players[1]!;
  placeItem(world, "banana");
  assert.ok(a.slip > 0);
  advance(world, 3, { x: -1, y: 0, dash: true });
  assert.ok(a.vx > 0);
  assert.equal(a.dash, 0);
  advance(world, 20);
  assert.equal(a.slip, 0);
  const v = a.vx;
  placeItem(world, "snowball");
  assert.ok(a.vx > v && a.slip > 0);
  Object.assign(a, { x: 0, vx: 0, slip: 0 });
  placeItem(world, "magnet");
  assert.ok(a.magnet > 0);
  const before = b.x;
  advance(world, 10);
  assert.ok(b.x < before && b.vx < 0);
});

test("items placed above a player are relocated before the first visible frame", () => {
  for (const second of [2.5, 5, 7.5]) {
    const world = createIceWorld(["a", "b"], 53);
    world.tick = second * ICE_HZ - 1;
    const probe = structuredClone(world);
    advance(probe, 1);
    const original = probe.items[0]!;
    Object.assign(world.players[0]!, { x: original.x, y: original.y });
    advance(world, 1);
    const placed = world.items[0]!;
    assert.equal(placed.kind, original.kind);
    for (const player of world.players) {
      const distance = Math.hypot(player.x - placed.x, player.y - placed.y);
      assert.ok(distance > ICE_BODY_RADIUS + placed.radius + 1);
      assert.equal(player.slip, 0);
      assert.equal(player.magnet, 0);
    }
  }
});

test("full 12-player match is deterministic after checkpoint, shrinks, spawns every item, and stops", () => {
  const world = createIceWorld(
    Array.from({ length: 12 }, (_, i) => String(i)),
    5303,
  );
  const snapshot = iceFrame(world);
  const kinds = new Set<string>();
  let replay: IceWorld | undefined;
  for (let tick = 0; tick < ICE_TICKS; tick++) {
    if (tick === ICE_HZ * 45) replay = JSON.parse(JSON.stringify(world)) as IceWorld;
    const controls = new Map(
      world.players.map((p, i) => [
        p.id,
        { x: Math.cos(tick / 84 + i), y: Math.sin(tick / 84 + i), dash: (tick + i) % 82 === 0 },
      ]),
    );
    stepIceWorld(world, controls);
    if (replay) stepIceWorld(replay, controls);
    for (const item of world.items) kinds.add(item.kind);
    for (const p of world.players) {
      assert.ok(Number.isFinite(p.x + p.y + p.vx + p.vy));
      assert.ok(p.out > 0 || Math.hypot(p.x, p.y) <= world.radius);
    }
  }
  assert.deepEqual(replay, world);
  assert.equal(snapshot.tick, 0);
  assert.equal(snapshot.players[0]!.x, -5.6);
  assert.ok(world.radius < snapshot.radius);
  assert.equal(world.tick, 120 * ICE_HZ);
  assert.deepEqual(kinds, new Set(["snowball", "banana", "magnet"]));
  assert.ok(world.players.some((p) => p.score > 0));
  const frozen = iceFrame(world);
  advance(world, 120);
  assert.deepEqual(iceFrame(world), frozen);
  assert.equal("hits" in frozen, false);
  frozen.players[0]!.score = 9999;
  assert.notEqual(world.players[0]!.score, 9999);
});
