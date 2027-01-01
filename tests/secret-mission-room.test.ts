import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { createGameRoomSchema, gamePlayerActionSchema } from "../src/domain/game-room";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";

const pg = new PGlite();
const db = drizzle(pg);
const owner = randomUUID();
const options = { title: "몰래 미션", gameType: "secret-mission", capacity: 4, minPlayers: 4 };
const user = (actor: string | null = null): GamePrincipal => ({
  actor,
  identityHash: randomBytes(32).toString("hex"),
  networkHash: randomBytes(32).toString("hex"),
});
const host = user(owner);
let now = Date.now();
const service = gameRoomService(db as unknown as Database, {
  now: () => new Date(now),
  wake: async () => {},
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

async function open() {
  const { id } = await service.create(owner, options);
  const users = [user(), user(), user(), user()] as const;
  const ids: string[] = [];
  const read = (person = host) => service.read(id, person);
  for (const [i, person] of users.entries()) {
    await service.connect(id, person);
    await service.player(id, person, { action: "nickname", nickname: "도전자" + (i + 1) });
    const ready = await service.player(id, person, { action: "ready", ready: true });
    ids.push(ready.viewer.id!);
    if (i === 2) assert.equal((await read()).canStart, false);
  }
  const control = async (action: string) =>
    service.host(id, host, { action, revision: (await read()).revision });
  const start = await control("start");
  assert.equal(start.gameType, "secret-mission");
  assert.equal(start.secretMission!.endsAt, now + 900000);
  const runId = start.secretMission!.runId;
  const claim = (who: GamePrincipal, target: number | null, index = 0) =>
    service.player(id, who, {
      action: "mission-claim",
      runId,
      index,
      targetId: target === null ? null : ids[target],
    });
  const confirm = (who: GamePrincipal, from: number, accept: boolean, index = 0) =>
    service.player(id, who, {
      action: "mission-confirm",
      runId,
      index,
      playerId: ids[from],
      accept,
    });
  return { id, users, read, control, runId, claim, confirm };
}
test("secret mission bounds and actions cannot be forged by supplying another owner or points", () => {
  for (const capacity of [3, 4, 20, 21])
    assert.equal(
      createGameRoomSchema.safeParse({ ...options, capacity }).success,
      capacity === 4 || capacity === 20,
    );
  assert.equal(createGameRoomSchema.safeParse({ ...options, minPlayers: 3 }).success, false);
  const claim = { action: "mission-claim", runId: randomUUID(), index: 2, targetId: randomUUID() };
  assert.ok(gamePlayerActionSchema.safeParse(claim).success);
  for (const change of [
    { playerId: randomUUID() },
    { index: 3 },
    { index: -1 },
    { score: 1 },
    { at: 0 },
    { targetId: "x" },
  ]) {
    assert.equal(gamePlayerActionSchema.safeParse({ ...claim, ...change }).success, false);
  }
});

test("room redacts all other missions, then reveals only claims addressed to the viewer and finally verified events", async () => {
  const {
    id,
    users: [a, b, c, d],
    read,
    claim,
    confirm,
    control,
    runId,
  } = await open();
  const outsider = user();
  assert.equal((await service.connect(id, outsider)).secretMission, null);
  const spectator = (await read()).secretMission!;
  assert.deepEqual(spectator.mine, []);
  const first = (await read(a)).secretMission!.mine[0]!;
  for (const u of [host, b, c, d]) assert.ok(!JSON.stringify(await read(u)).includes(first.text));
  await assert.rejects(claim(outsider, 1), { code: "FORBIDDEN" });
  await assert.rejects(claim(a, 0), { code: "VALIDATION" });
  await claim(a, 1);
  assert.equal(
    (await service.connect(id, a)).secretMission!.mine[0]!.targetId,
    (await read(b)).viewer.id,
  );
  await claim(a, null);
  assert.equal((await read(a)).secretMission!.mine[0]!.targetId, null);
  now += 100;
  await claim(c, 3);
  now += 200;
  await claim(a, 1);
  await claim(a, 2, 1);
  assert.deepEqual((await read(b)).secretMission!.incoming, []);
  const review = await control("mission-review");
  assert.equal(review.secretMission!.stage, "confirm");
  assert.equal(review.secretMission!.pending, 3);
  assert.deepEqual(review.secretMission!.incoming, []);
  assert.equal((await read(b)).secretMission!.incoming[0]!.text, first.text);
  await assert.rejects(confirm(d, 0, true));
  await confirm(b, 0, true);
  assert.equal((await read(a)).secretMission!.mine[0]!.decision, null);
  await confirm(c, 0, false, 1);
  const end = await confirm(d, 2, true);
  assert.equal(end.phase, "finished");
  const result = end.secretMission!;
  assert.deepEqual(
    result.standings.map((p) => [p.score, p.rank]),
    [
      [1, 1],
      [1, 1],
      [0, 3],
      [0, 3],
    ],
  );
  assert.deepEqual(
    result.timeline.map((e) => e.nickname),
    ["도전자3", "도전자1"],
  );
  const reset = await control("reset");
  assert.notEqual(reset.secretMission!.runId, runId);
  assert.deepEqual(reset.secretMission!.timeline, []);
  assert.deepEqual((await read(b)).secretMission!.mine, []);
});

test("a late viewer advances confirmation deadlines without granting unanswered points", async () => {
  const {
    users: [a, b],
    read,
    claim,
  } = await open();
  await claim(a, 1);
  now += 900000;
  const review = (await read(b)).secretMission!;
  assert.equal(review.stage, "confirm");
  assert.equal(review.endsAt, now + 120000);
  now += 120000;
  const end = await read(a);
  assert.equal(end.phase, "finished");
  assert.deepEqual(end.secretMission!.timeline, []);
  assert.ok(end.secretMission!.standings.every((row) => row.score === 0 && row.rank === 1));
});

test("stopping deletes private tasks and in-place switching between witness and mission generates a fresh deck", async () => {
  const {
    id,
    users: [a],
    read,
    claim,
    control,
    runId,
  } = await open();
  await claim(a, 1);
  assert.equal((await control("finish")).secretMission!.interrupted, true);
  assert.deepEqual((await read(a)).secretMission!.mine, []);
  const change = async (gameType: string) =>
    service.host(id, host, {
      action: "switch-game",
      gameType,
      startImmediately: true,
      revision: (await read()).revision,
    });
  const witness = await change("witness");
  assert.equal(witness.secretMission, null);
  assert.equal(witness.witness!.stage, "ready");
  await control("finish");
  const again = await change("secret-mission");
  assert.equal(again.witness, null);
  assert.notEqual(again.secretMission!.runId, runId);
  assert.equal(again.secretMission!.stage, "playing");
  await assert.rejects(claim(a, 1), { code: "CONFLICT" });
  assert.equal((await control("close")).secretMission, null);
});
