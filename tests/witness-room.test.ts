import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { gameRooms } from "../src/db/game-room-schema";
import { profiles } from "../src/db/schema";
import { createGameRoomSchema, gamePlayerActionSchema } from "../src/domain/game-room";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";

const pg = new PGlite();
const db = drizzle(pg);
const owner = randomUUID();
const options = { title: "목격자는 10초", gameType: "witness", capacity: 2, minPlayers: 2 };
const user = (actor: string | null = null): GamePrincipal => ({
  actor,
  identityHash: randomBytes(32).toString("hex"),
  networkHash: randomBytes(32).toString("hex"),
});
let now = Date.parse("2026-12-14T00:00:00Z");
const wakes: string[] = [];
const service = gameRoomService(db as unknown as Database, {
  now: () => new Date(now),
  wake: async (id) => {
    wakes.push(id);
  },
});
const submit = (runId: string, turn = 1, choice = 0) => ({
  action: "witness-answer",
  runId,
  turn,
  choice,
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

async function admit(id: string, person: GamePrincipal, nickname: string) {
  await service.connect(id, person, person.actor === owner);
  await service.player(id, person, { action: "nickname", nickname });
  return service.player(id, person, { action: "ready", ready: true });
}

async function start() {
  const { id } = await service.create(owner, options);
  const host = user(owner);
  const guest = user();
  await admit(id, host, "진행자");
  await admit(id, guest, "참가자");
  const lobby = await service.read(id, host);
  const started = await service.host(id, host, { action: "start", revision: lobby.revision });
  assert.equal(started.phase, "playing");
  assert.equal(started.witness!.stage, "ready");
  assert.equal(started.witness!.endsAt, now + 3000);
  return { id, host, guest, started, runId: started.witness!.runId };
}

test("witness accepts only 2–30 players and bounded choices for a particular turn", () => {
  for (const capacity of [1, 2, 12, 30, 31]) {
    assert.equal(
      createGameRoomSchema.safeParse({ ...options, capacity }).success,
      capacity >= 2 && capacity <= 30,
    );
  }
  const valid = submit(randomUUID(), 9, 3);
  assert.ok(gamePlayerActionSchema.safeParse(valid).success);
  for (const override of [
    { turn: 0 },
    { turn: 10 },
    { choice: -1 },
    { choice: 4 },
    { choice: 1.5 },
    { runId: "invalid" },
    { correct: true },
    { timeMs: 1 },
    { member: randomUUID() },
  ]) {
    assert.equal(gamePlayerActionSchema.safeParse({ ...valid, ...override }).success, false);
  }
});

test("one player cannot start, and editing witness settings preserves the ready roster", async () => {
  const { id } = await service.create(owner, options);
  const host = user(owner);
  const solo = await admit(id, host, "진행자");
  assert.equal(solo.canStart, false);
  await assert.rejects(service.host(id, host, { action: "start", revision: solo.revision }), {
    code: "CONFLICT",
  });
  await admit(id, user(), "두번째");
  const lobby = await service.read(id, host);
  assert.equal(lobby.gameType, "witness");
  assert.equal(lobby.settings!.gameType, "witness");
  assert.equal(lobby.witness!.stage, "lobby");
  const updated = await service.host(id, host, {
    action: "settings",
    settingsVersion: lobby.settingsVersion,
    settings: { ...lobby.settings, capacity: 30, title: "기억력 대결" },
  });
  assert.equal(updated.capacity, 30);
  assert.equal(updated.canStart, true);
  assert.equal(updated.readyCount, 2);
  assert.equal(updated.gameType, "witness");
  assert.deepEqual(updated.players, lobby.players);
});

test("only seated players answer, while 30 concurrent submissions reach one shared tally", async () => {
  const host = user(owner);
  const { id } = await service.create(owner, { ...options, capacity: 30, minPlayers: 30 });
  const participants = Array.from({ length: 30 }, () => user());
  for (const [i, person] of participants.entries()) await admit(id, person, "목격자" + (i + 1));
  const lobby = await service.read(id, host);
  assert.equal(lobby.readyCount, 30);
  assert.equal(lobby.canStart, true);
  const game = await service.host(id, host, { action: "start", revision: lobby.revision });
  const runId = game.witness!.runId;
  assert.equal(game.witness!.standings.length, 30);
  const late = user();
  const queued = await service.connect(id, late);
  assert.equal(queued.viewer.status, "waiting");
  assert.equal(queued.witness, null);
  now += 13_000;
  const q = await service.read(id, host);
  assert.equal(q.witness!.stage, "question");
  assert.equal(q.witness!.answer, null);
  assert.equal((await service.read(id, late)).witness, null);
  for (const person of [late, host]) {
    await assert.rejects(service.player(id, person, submit(runId)), { code: "FORBIDDEN" });
  }
  await Promise.all(
    participants.map((person, i) => service.player(id, person, submit(runId, 1, i % 4))),
  );
  const pending = (await service.read(id, host)).witness!;
  assert.equal(pending.submitted, 30);
  assert.equal(pending.myChoice, null);
  assert.equal(pending.counts, null);
  now += 8000;
  const reveal = (await service.read(id, host)).witness!;
  assert.deepEqual(reveal.counts, [8, 8, 7, 7]);
  assert.equal(
    reveal.standings.filter((p) => p.correct === 1).length,
    reveal.counts![reveal.answer!],
  );
});

test("both phones share a ten-second scene, hide it on time and keep choices private", async () => {
  const { id, host, guest, runId, started } = await start();
  const answer = submit(runId, 1, 2);
  assert.equal(started.witness!.scene, null);
  assert.equal(started.witness!.question, null);
  await assert.rejects(service.player(id, guest, answer), { code: "CONFLICT" });
  now += 3000;
  const visible = (await service.read(id, host)).witness!;
  assert.equal(visible.stage, "observe");
  assert.equal(visible.endsAt, now + 10_000);
  assert.ok(visible.scene && visible.description);
  assert.equal(visible.question, null);
  assert.equal(visible.answer, null);
  assert.equal("cases" in visible, false);
  assert.deepEqual((await service.read(id, guest)).witness, visible);
  now += 9999;
  assert.equal((await service.read(id, host)).witness!.stage, "observe");
  await assert.rejects(service.player(id, guest, answer), { code: "CONFLICT" });
  now++;
  const q = (await service.read(id, guest)).witness!;
  assert.equal(q.stage, "question");
  assert.equal(q.endsAt, now + 8000);
  assert.equal(q.scene, null);
  assert.equal(q.description, null);
  assert.equal(q.answer, null);
  assert.equal(q.question!.options.length, 4);
  assert.equal("answer" in q.question!, false);
  assert.deepEqual(q.review, []);
  await assert.rejects(service.player(id, guest, submit(randomUUID())), { code: "CONFLICT" });
  await assert.rejects(service.player(id, guest, submit(runId, 2)), { code: "CONFLICT" });
  const count = wakes.length;
  const first = await service.player(id, guest, answer);
  assert.equal(first.witness!.myChoice, 2);
  assert.equal(wakes.length, count + 1);
  assert.equal(wakes.at(-1), id);
  const retry = await service.player(id, guest, answer);
  assert.equal(retry.revision, first.revision);
  assert.equal(wakes.length, count + 1);
  assert.deepEqual((await service.connect(id, guest)).witness, first.witness);
  await assert.rejects(service.player(id, guest, submit(runId, 1, 3)), { code: "CONFLICT" });
  const other = (await service.read(id, host)).witness!;
  assert.equal(other.myChoice, null);
  assert.equal(other.counts, null);
  assert.equal(other.submitted, 1);
  assert.equal("submissions" in other, false);
  now += 8000;
  await assert.rejects(service.player(id, host, answer), { code: "CONFLICT" });
  const reveal = (await service.read(id, host)).witness!;
  assert.equal(reveal.stage, "reveal");
  assert.equal(reveal.scene, null);
  assert.notEqual(reveal.answer, null);
  assert.deepEqual(reveal.counts, [0, 0, 1, 0]);
  now += 3000;
  const next = (await service.read(id, guest)).witness!;
  assert.equal(next.turn, 2);
  assert.equal(next.myChoice, null);
  assert.equal(next.answer, null);
  assert.equal(next.submitted, 0);
  await assert.rejects(service.player(id, guest, answer), { code: "CONFLICT" });
});

test("a late refresh settles all nine questions only once and reset clears the old run", async () => {
  const { id, host, guest, runId } = await start();
  const [row] = await db
    .select({ state: gameRooms.witness })
    .from(gameRooms)
    .where(eq(gameRooms.id, id));
  const correct = row!.state!.cases[0]!.questions[0]!.answer;
  now += 13_245;
  const answer = submit(runId, 1, correct);
  await service.player(id, guest, answer);
  await service.player(id, host, submit(runId, 1, (correct + 1) % 4));
  now += 124_755;
  const result = await service.read(id, guest);
  assert.equal(result.phase, "finished");
  assert.equal(result.witness!.stage, "result");
  assert.equal(result.witness!.interrupted, false);
  assert.equal(result.witness!.review.length, 9);
  assert.equal(result.witness!.review[0]!.correct, 1);
  assert.deepEqual(
    result.witness!.standings.map((p) => [p.nickname, p.rank, p.correct, p.timeMs]),
    [
      ["참가자", 1, 1, 245],
      ["진행자", 2, 0, 0],
    ],
  );
  assert.deepEqual((await service.read(id, host)).witness, result.witness);
  for (const person of [host, guest]) await service.player(id, person, { action: "heartbeat" });
  const reset = await service.host(id, host, {
    action: "reset",
    revision: (await service.read(id, host)).revision,
  });
  assert.equal(reset.phase, "lobby");
  assert.equal(reset.readyCount, 0);
  assert.equal(reset.players.length, 2);
  assert.equal(reset.witness!.stage, "lobby");
  assert.notEqual(reset.witness!.runId, runId);
  assert.deepEqual(reset.witness!.standings, []);
  assert.deepEqual(reset.witness!.review, []);
  assert.equal(reset.witness!.scene, null);
});

test("switching away and back starts a fresh run and closing removes witness access", async () => {
  const { id, host, guest, runId, started } = await start();
  const stopped = await service.host(id, host, { action: "finish", revision: started.revision });
  assert.equal(stopped.witness!.stage, "result");
  assert.equal(stopped.witness!.interrupted, true);
  const lobby = await service.host(id, host, {
    action: "switch-game",
    gameType: "lobby",
    revision: stopped.revision,
  });
  assert.equal(lobby.witness, null);
  const switched = await service.host(id, host, {
    action: "switch-game",
    gameType: "witness",
    revision: lobby.revision,
    startImmediately: true,
  });
  assert.equal(switched.phase, "playing");
  assert.equal(switched.witness!.stage, "ready");
  assert.notEqual(switched.witness!.runId, runId);
  assert.deepEqual(
    switched.players.map((p) => p.id),
    started.players.map((p) => p.id),
  );
  now += 13_000;
  const question = await service.read(id, guest);
  assert.equal(question.witness!.stage, "question");
  await assert.rejects(service.player(id, guest, submit(runId)), { code: "CONFLICT" });
  const closed = await service.host(id, host, { action: "close", revision: question.revision });
  assert.equal(closed.phase, "closed");
  assert.equal(closed.witness, null);
  assert.equal((await service.read(id, guest)).witness, null);
});
