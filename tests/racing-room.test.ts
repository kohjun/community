import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { createGameRoomSchema, gamePlayerActionSchema } from "../src/domain/game-room";
import { MAX_STEPS, replayRace } from "../src/domain/racing-engine";
import { rankRacers } from "../src/domain/racing-game";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";

const pg = new PGlite();
const db = drizzle(pg);
let now = Date.parse("2026-12-14T00:00:00Z");
const service = gameRoomService(db as unknown as Database, { now: () => new Date(now) });
const owner = randomUUID();
const user = (actor: string | null = null): GamePrincipal => ({
  actor,
  identityHash: randomBytes(32).toString("hex"),
  networkHash: randomBytes(32).toString("hex"),
});
const settings = { gameType: "racing", title: "코스트 러시", capacity: 2, minPlayers: 2 };
const submit = (runId: string, inputs = "0".repeat(MAX_STEPS)) => ({
  action: "racing-finish",
  runId,
  inputs,
});

before(async () => {
  await pg.exec(
    "create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;",
  );
  await migrate(db, { migrationsFolder: "./drizzle" });
  await pg.query("insert into auth.users values($1)", [owner]);
  await db.insert(profiles).values({ id: owner, nickname: "진행자" });
});
after(async () => {
  await pg.close();
});

async function startRoom() {
  const { id } = await service.create(owner, settings);
  const host = user(owner),
    guest = user();
  for (const player of [host, guest]) {
    await service.connect(id, player, player === host);
    await service.player(id, player, {
      action: "nickname",
      nickname: player === host ? "호스트" : "손님",
    });
    await service.player(id, player, { action: "ready", ready: true });
  }
  const lobby = await service.read(id, host);
  assert.equal(lobby.gameType, "racing");
  const updated = await service.host(id, host, {
    action: "settings",
    settingsVersion: lobby.settingsVersion,
    settings: { ...lobby.settings, title: "바닷길 경주" },
  });
  assert.equal(updated.canStart, true);
  const started = await service.host(id, host, { action: "start", revision: updated.revision });
  const race = started.racing!;
  assert.equal(race.stage, "racing");
  assert.equal(race.startsAt, now + 10_000);
  assert.equal(race.endsAt, race.startsAt + 75000);
  assert.deepEqual((await service.connect(id, guest)).racing, race);
  return { id, host, guest, race };
}

test("racing accepts 2–12 players and only a bounded input replay, never client times", () => {
  for (const capacity of [1, 2, 12, 13]) {
    assert.equal(
      createGameRoomSchema.safeParse({ ...settings, capacity }).success,
      capacity === 2 || capacity === 12,
    );
  }
  const action = submit(randomUUID());
  assert.ok(gamePlayerActionSchema.safeParse(action).success);
  assert.ok(Buffer.byteLength(JSON.stringify(action)) <= 2048);
  assert.equal(gamePlayerActionSchema.safeParse({ ...action, timeMs: 500 }).success, false);
  for (const inputs of ["", "3", "012 ", "0".repeat(MAX_STEPS + 1)])
    assert.equal(gamePlayerActionSchema.safeParse({ ...action, inputs }).success, false);
});

test("a host cannot launch a race as the only ready player", async () => {
  const { id } = await service.create(owner, settings);
  const host = user(owner);
  await service.connect(id, host, true);
  await service.player(id, host, { action: "nickname", nickname: "호스트" });
  await service.player(id, host, { action: "ready", ready: true });
  const lobby = await service.read(id, host);
  assert.equal(lobby.canStart, false);
  await assert.rejects(
    service.host(id, host, { action: "start", revision: lobby.revision }),
    /최소 인원/,
  );
  assert.equal((await service.read(id, host)).racing?.stage, "lobby");
});

test("ties share places, pending drivers follow and the starting grid is unchanged", () => {
  const roster = [null, 35000, 31000, 31000].map((timeMs, i) => ({
    id: String(i),
    nickname: String(i),
    timeMs,
    hits: 0,
    boosts: 0,
  }));
  assert.deepEqual(
    rankRacers(roster).map((r) => [r.id, r.rank]),
    [
      ["2", 1],
      ["3", 1],
      ["1", 3],
      ["0", null],
    ],
  );
  assert.equal(roster[0]!.timeMs, null);
});

test("server verifies replays, locks each first finish and restores standings after reconnect", async () => {
  const { id, host, guest, race } = await startRoom();
  const action = submit(race.runId);
  const waiter = user();
  assert.equal((await service.connect(id, waiter)).racing, null);
  await assert.rejects(service.player(id, waiter, action), { code: "FORBIDDEN" });
  await assert.rejects(service.player(id, guest, submit(randomUUID())), { code: "CONFLICT" });
  await assert.rejects(service.player(id, guest, submit(race.runId, "012")), {
    code: "VALIDATION",
  });
  const replay = replayRace(race.seed, action.inputs);
  assert.ok(replay.timeMs);
  now = race.startsAt + replay.timeMs - 1;
  await assert.rejects(service.player(id, guest, action), { code: "CONFLICT" });
  now++;
  const first = await service.player(id, guest, action);
  assert.equal(first.phase, "playing");
  assert.deepEqual(first.racing!.standings[0], {
    id: first.viewer.id,
    nickname: "손님",
    rank: 1,
    ...replay,
  });
  const retry = await service.player(id, guest, submit(race.runId, "1".repeat(MAX_STEPS)));
  assert.equal(retry.revision, first.revision);
  assert.deepEqual(retry.racing, first.racing);
  now += 3000;
  const result = await service.player(id, host, action);
  assert.equal(result.phase, "finished");
  assert.equal(result.racing!.stage, "result");
  assert.deepEqual(
    result.racing!.standings.map((r) => r.rank),
    [1, 1],
  );
  assert.deepEqual((await service.connect(id, guest)).racing, result.racing);
  assert.equal((await service.player(id, host, action)).revision, result.revision);
  const reset = await service.host(id, host, { action: "reset", revision: result.revision });
  assert.equal(reset.racing!.stage, "lobby");
  assert.equal(reset.readyCount, 0);
  assert.deepEqual(reset.racing!.standings, []);
  assert.notEqual(reset.racing!.runId, race.runId);
  await assert.rejects(service.player(id, guest, action), { code: "CONFLICT" });
});

test("a player refresh settles missing drivers, and switching out and back starts a fresh race", async () => {
  const { id, host, guest, race } = await startRoom();
  now = race.endsAt - 1;
  const active = await service.player(id, guest, submit(race.runId));
  assert.equal(active.phase, "playing");
  now++;
  const result = await service.read(id, guest);
  assert.equal(result.phase, "finished");
  assert.deepEqual(
    result.racing!.standings.map((r) => r.rank),
    [1, null],
  );
  await assert.rejects(service.player(id, host, submit(race.runId)), { code: "CONFLICT" });
  const lobby = await service.host(id, host, {
    action: "switch-game",
    gameType: "lobby",
    revision: result.revision,
  });
  assert.equal(lobby.racing, null);
  const next = await service.host(id, host, {
    action: "switch-game",
    gameType: "racing",
    revision: lobby.revision,
    startImmediately: true,
  });
  assert.equal(next.racing!.stage, "racing");
  assert.notEqual(next.racing!.runId, race.runId);
  await assert.rejects(service.player(id, guest, submit(race.runId)), { code: "CONFLICT" });
  const stopped = await service.host(id, host, { action: "finish", revision: next.revision });
  assert.equal(stopped.racing!.stage, "result");
  assert.deepEqual(
    stopped.racing!.standings.map((r) => r.rank),
    [null, null],
  );
  const closed = await service.host(id, host, { action: "close", revision: stopped.revision });
  assert.equal(closed.racing, null);
});
