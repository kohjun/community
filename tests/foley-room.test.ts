import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { FOLEY_CUES, FOLEY_RATE } from "../src/domain/foley";
import {
  createGameRoomSchema,
  gameHostActionSchema,
  gamePlayerActionSchema,
} from "../src/domain/game-room";
import { extractGameShareSummary } from "../src/domain/game-share-card";
import type { FoleyAudioStore } from "../src/server/foley-audio";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";

const pg = new PGlite();
const db = drizzle(pg);
const owner = randomUUID();
const options = { title: "효과음 제작소", gameType: "foley", capacity: 4, minPlayers: 4 };
const user = (actor: string | null = null): GamePrincipal => ({
  actor,
  identityHash: randomBytes(32).toString("hex"),
  networkHash: randomBytes(32).toString("hex"),
});
const host = user(owner);
const start = Date.parse("2026-12-26T01:00:00Z");
const payload = (cueId: number) =>
  Buffer.alloc((FOLEY_RATE * FOLEY_CUES[cueId]!.duration) / 1000, cueId + 50);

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

async function open(hostPlays = false) {
  let now = start;
  const calls = {
    writes: 0,
    reads: 0,
    wakes: 0,
    clears: [] as string[],
    failPut: false,
    failClear: false,
  };
  const clips = new Map<string, { audio: string; expiresAt: number }>();
  const store: FoleyAudioStore = {
    async put(id, cueId, bytes, ttl) {
      calls.writes++;
      if (calls.failPut) throw new Error("mock write failure");
      clips.set(id + "/" + cueId, {
        audio: Buffer.from(bytes).toString("base64"),
        expiresAt: now + ttl,
      });
    },
    async get(id, ids) {
      // Deliberately keep expired bytes to prove authorization does not depend on eviction.
      calls.reads++;
      return ids.map((cue) => clips.get(id + "/" + cue)?.audio ?? null);
    },
    async clear(id) {
      calls.clears.push(id);
      if (calls.failClear) throw new Error("mock cleanup failure");
      for (const key of clips.keys()) if (key.startsWith(id + "/")) clips.delete(key);
    },
  };
  const service = gameRoomService(db as unknown as Database, {
    now: () => new Date(now),
    foleyAudio: async () => store,
    wake: async () => {
      calls.wakes++;
    },
  });
  const { id } = await service.create(owner, options);
  const people = [hostPlays ? host : user(), user(), user(), user()] as const;
  const seats = new Map<string, GamePrincipal>();
  const read = (who = host) => service.read(id, who);
  for (const [i, person] of people.entries()) {
    await service.connect(id, person, person === host);
    await service.player(id, person, { action: "nickname", nickname: "배우" + (i + 1) });
    const ready = await service.player(id, person, { action: "ready", ready: true });
    seats.set(ready.viewer.id!, person);
    if (i === 2) assert.equal((await read()).canStart, false);
  }
  const room = await service.host(id, host, { action: "start", revision: (await read()).revision });
  assert.equal(room.gameType, "foley");
  const game = room.foley!;
  assert.equal(game.stage, "recording");
  assert.equal(game.players.length, 4);
  assert.equal(game.slots.length, 9);
  assert.equal(game.audioExpiresAt, start + 1_800_000);
  const { runId } = game;
  const seat = (cue: number) => seats.get(game.slots.find((s) => s.cueId === cue)!.playerId)!;
  const record = (cue: number, who = seat(cue), bytes: Uint8Array = payload(cue), run = runId) =>
    service.recordFoley(id, who, run, cue, bytes);
  const control = async (action: string, extra: object = {}) =>
    service.host(id, host, { action, revision: (await read()).revision, ...extra });
  const tracks = (who = host, run = runId) => service.foleyTracks(id, who, run);
  const vote = (who: GamePrincipal, votes = [0, 0, 0, 0]) =>
    service.player(id, who, { action: "foley-vote", runId, votes });
  const at = (elapsed: number) => {
    now = start + elapsed;
  };
  return {
    id,
    people,
    read,
    runId,
    control,
    service,
    tracks,
    record,
    seat,
    at,
    vote,
    calls,
    clips,
    game,
  };
}

test("foley room bounds and ballots are strict", () => {
  for (const capacity of [3, 4, 16, 17]) {
    assert.equal(
      createGameRoomSchema.safeParse({ ...options, capacity }).success,
      capacity === 4 || capacity === 16,
    );
  }
  assert.equal(createGameRoomSchema.safeParse({ ...options, minPlayers: 3 }).success, false);
  const ballot = { action: "foley-vote", runId: randomUUID(), votes: [15, 1, 2, 3] };
  assert.equal(gamePlayerActionSchema.safeParse(ballot).success, true);
  for (const bad of [
    { votes: [0, 1, 2] },
    { votes: [0, 1, 2, 16] },
    { playerId: randomUUID() },
    { score: 10 },
  ]) {
    assert.equal(gamePlayerActionSchema.safeParse({ ...ballot, ...bad }).success, false);
  }
});

test("the room creation, settings and switch APIs reject unknown films", () => {
  const settings = { ...options, foleyFilm: "missing" };
  assert.equal(createGameRoomSchema.safeParse(settings).success, false);
  assert.equal(
    gameHostActionSchema.safeParse({
      action: "settings",
      settings,
      settingsVersion: "a".repeat(64),
    }).success,
    false,
  );
  assert.equal(
    gameHostActionSchema.safeParse({
      action: "switch-game",
      revision: 1,
      gameType: "foley",
      foleyFilm: "missing",
    }).success,
    false,
  );
});

test("only the host can change films in the lobby and the whole room keeps its selection across replay", async () => {
  const service = gameRoomService(db as unknown as Database, { now: () => new Date(start) });
  const { id } = await service.create(owner, { ...options, foleyFilm: "space" });
  const guests = [user(), user(), user(), user()];
  for (const [i, person] of guests.entries()) {
    const joined = await service.connect(id, person);
    assert.equal(joined.foley?.filmId, "space");
    assert.equal(joined.settings?.foleyFilm, "space");
    await service.player(id, person, { action: "nickname", nickname: "녹음팀" + i });
    await service.player(id, person, { action: "ready", ready: true });
  }
  const lobby = await service.read(id, host);
  const change = {
    action: "settings",
    settingsVersion: lobby.settingsVersion,
    settings: { ...lobby.settings, foleyFilm: "ghost" },
  };
  await assert.rejects(service.host(id, guests[0]!, change), { code: "FORBIDDEN" });
  const edited = await service.host(id, host, change);
  assert.notEqual(edited.settingsVersion, lobby.settingsVersion);
  assert.equal(edited.readyCount, 4);
  assert.equal(edited.foley!.filmId, "ghost");
  assert.equal(edited.foley!.runId, lobby.foley!.runId);
  await assert.rejects(service.host(id, host, { ...change, settings: lobby.settings }), {
    code: "CONFLICT",
  });
  for (const guest of guests) {
    const synced = await service.read(id, guest);
    assert.equal(synced.foley?.filmId, "ghost");
    assert.equal(synced.settings?.foleyFilm, "ghost");
    assert.equal(synced.settingsVersion, edited.settingsVersion);
  }
  const active = await service.host(id, host, { action: "start", revision: edited.revision });
  assert.equal(active.foley?.filmId, "ghost");
  assert.equal(active.foley?.stage, "recording");
  await assert.rejects(
    service.host(id, host, {
      ...change,
      settingsVersion: active.settingsVersion,
      settings: lobby.settings,
    }),
    { code: "CONFLICT" },
  );
  const done = await service.host(id, host, { action: "finish", revision: active.revision });
  assert.equal(extractGameShareSummary(done).subline, "겁쟁이 유령의 성");
  const reset = await service.host(id, host, { action: "reset", revision: done.revision });
  assert.equal(reset.foley?.filmId, "ghost");
  assert.equal(reset.settings?.foleyFilm, "ghost");
  assert.notEqual(reset.foley!.runId, active.foley!.runId);
  const other = await service.host(id, host, {
    action: "switch-game",
    revision: reset.revision,
    gameType: "witness",
  });
  assert.equal(other.settings?.foleyFilm, undefined);
  const switched = await service.host(id, host, {
    action: "switch-game",
    revision: other.revision,
    gameType: "foley",
    foleyFilm: "sea",
    startImmediately: true,
  });
  assert.equal(switched.foley?.stage, "recording");
  assert.equal(switched.foley?.filmId, "sea");
  assert.equal((await service.read(id, guests[0]!)).foley?.filmId, "sea");
});

test("recording requires the right seat and length, rolls back a failed write and serializes duplicate uploads", async () => {
  const { id, people, runId, read, record, tracks, seat, service, calls, clips, control, at } =
    await open();
  const waiting = user();
  assert.equal((await service.connect(id, waiting)).foley, null);
  const assigned = seat(0);
  const wrong = people.find((p) => p !== assigned)!;
  await assert.rejects(control("foley-screen", { runId }), { code: "CONFLICT" });
  for (const who of [host, waiting, wrong, user()]) {
    await assert.rejects(record(0, who), { code: "FORBIDDEN" });
  }
  await assert.rejects(record(0, assigned, payload(0), randomUUID()), { code: "CONFLICT" });
  for (const size of [0, payload(0).length - 1, payload(0).length + 1]) {
    await assert.rejects(record(0, assigned, new Uint8Array(size)), { code: "VALIDATION" });
  }
  await assert.rejects(record(17, assigned, new Uint8Array(1)), { code: "VALIDATION" });
  assert.equal(calls.writes, 0);
  const before = await read();
  const wakeCount = calls.wakes;
  calls.failPut = true;
  await assert.rejects(record(0), /mock write failure/);
  assert.equal((await read()).revision, before.revision);
  assert.equal((await read(assigned)).foley!.slots[0]!.submitted, false);
  assert.equal(calls.wakes, wakeCount);
  assert.equal(clips.size, 0);
  calls.failPut = false;
  at(5200);
  const outcomes = await Promise.allSettled([record(0), record(0)]);
  assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(calls.writes, 2);
  assert.equal(clips.get(runId + "/0")!.expiresAt, start + 1_800_000);
  assert.equal((await read()).revision, before.revision + 1);
  for (const who of [assigned, host]) await assert.rejects(tracks(who), { code: "NOT_FOUND" });
  assert.equal(calls.reads, 0);
  const revision = (await read()).revision;
  await assert.rejects(service.host(id, wrong, { action: "foley-screen", runId, revision }), {
    code: "FORBIDDEN",
  });
  await assert.rejects(control("foley-screen", { runId: randomUUID() }), { code: "CONFLICT" });
  const screening = await control("foley-screen", { runId });
  assert.equal(screening.foley!.startsAt, start + 11_200);
  await assert.rejects(tracks(waiting), { code: "FORBIDDEN" });
  await assert.rejects(tracks(user()), { code: "FORBIDDEN" });
  await assert.rejects(tracks(host, randomUUID()), { code: "NOT_FOUND" });
  await assert.rejects(record(1), { code: "CONFLICT" });
  assert.equal(calls.reads, 0);
  const expected = [{ cueId: 0, audio: payload(0).toString("base64") }];
  assert.deepEqual(await tracks(host), expected);
  assert.deepEqual(await tracks(wrong), expected);
  const snapshot = await service.connect(id, assigned);
  assert.ok(!JSON.stringify(snapshot).includes(expected[0]!.audio));
  assert.deepEqual(Object.keys(snapshot.foley!.slots[0]!).sort(), [
    "cueId",
    "playerId",
    "submitted",
  ]);
  const stopped = await control("finish");
  assert.equal(stopped.foley!.interrupted, true);
  assert.deepEqual(calls.clears, [runId]);
  assert.equal(clips.size, 0);
  await assert.rejects(tracks(host), { code: "NOT_FOUND" });
});

test("all players vote privately after the shared screening and replay revokes the old tracks", async () => {
  const {
    people,
    id,
    service,
    record,
    game,
    runId,
    control,
    read,
    at,
    vote,
    tracks,
    clips,
    calls,
  } = await open(true);
  const waiting = user();
  await service.connect(id, waiting);
  const hostCue = game.slots.find((s) => s.playerId === game.players[0]!.id)!.cueId;
  for (const cue of new Set([hostCue, 0, 1])) await record(cue);
  await control("foley-screen", { runId });
  at(35_999);
  await assert.rejects(vote(host), { code: "CONFLICT" });
  at(36_000);
  const room = await read();
  assert.equal(room.foley!.stage, "voting");
  assert.equal(room.foley!.endsAt, start + 96_000);
  await assert.rejects(vote(waiting), { code: "FORBIDDEN" });
  await assert.rejects(vote(host, [0, 1, 1, 15]), { code: "VALIDATION" });
  const ballot = [0, 1, 0, 1];
  const first = await vote(host, ballot);
  assert.deepEqual(first.foley!.myVotes, ballot);
  assert.equal((await vote(host, ballot)).revision, first.revision);
  const other = (await read(people[1])).foley!;
  assert.equal(other.voteCount, 1);
  assert.equal(other.myVotes, null);
  assert.equal("ballots" in other, false);
  assert.deepEqual(other.awards, []);
  assert.ok((await tracks(people[1])).length >= 2);
  await vote(people[1], ballot);
  await vote(people[2]);
  const final = await vote(people[3]);
  assert.equal(final.phase, "finished");
  assert.equal(final.foley!.stage, "result");
  assert.deepEqual(
    final.foley!.awards.map((a) => a.cueIds),
    [[0], [0, 1], [0], [0, 1]],
  );
  assert.deepEqual((await read()).foley!.awards, final.foley!.awards);
  assert.deepEqual(await tracks(), await tracks(people[2]));
  const reset = await control("reset");
  assert.equal(reset.foley!.stage, "lobby");
  assert.notEqual(reset.foley!.runId, runId);
  assert.equal(reset.readyCount, 0);
  assert.deepEqual(calls.clears, [runId]);
  assert.equal(clips.size, 0);
  await assert.rejects(tracks(host), { code: "NOT_FOUND" });
});

test("the recording timeout starts the film, early tally works and hard audio expiry survives failed deletion", async () => {
  const { record, runId, read, at, vote, tracks, control, calls, people, clips } = await open();
  at(359_999);
  await record(0);
  at(360_000);
  const screening = (await read()).foley!;
  assert.equal(screening.stage, "screening");
  assert.equal(screening.startsAt, start + 366_000);
  assert.equal(screening.endsAt, start + 396_000);
  await assert.rejects(record(1), { code: "CONFLICT" });
  at(396_000);
  await vote(people[0]);
  const result = await control("foley-results", { runId });
  assert.equal(result.phase, "finished");
  assert.ok(result.foley!.awards.every((a) => a.votes === 1));
  at(1_799_999);
  assert.equal((await tracks()).length, 1);
  at(1_800_000);
  await assert.rejects(tracks(), { code: "NOT_FOUND" });
  assert.equal(calls.reads, 1);
  calls.failClear = true;
  const closed = await control("close");
  assert.equal(closed.phase, "closed");
  assert.equal(closed.foley, null);
  assert.deepEqual(calls.clears, [runId]);
  assert.equal(clips.size, 1);
  await assert.rejects(tracks(), { code: "NOT_FOUND" });
});

test("a switch never reuses an old run and a silent recording timeout creates no awards", async () => {
  const { control, service, id, record, runId, at, tracks, read, calls, clips } = await open();
  await record(0);
  await control("foley-screen", { runId });
  at(96_000);
  const result = await read();
  assert.equal(result.foley!.stage, "result");
  assert.deepEqual(result.foley!.awards, []);
  const other = await control("switch-game", { gameType: "witness" });
  assert.equal(other.foley, null);
  assert.equal(other.witness!.stage, "lobby");
  assert.deepEqual(calls.clears, [runId]);
  assert.equal(clips.size, 0);
  await assert.rejects(tracks(), { code: "NOT_FOUND" });
  const next = await control("switch-game", { gameType: "foley", startImmediately: true });
  assert.notEqual(next.foley!.runId, runId);
  assert.equal(next.foley!.stage, "recording");
  at(456_000);
  const end = await service.read(id, host);
  assert.equal(end.phase, "finished");
  assert.ok(end.foley!.interrupted);
  assert.deepEqual(end.foley!.awards, []);
  assert.deepEqual(calls.clears, [runId, next.foley!.runId]);
});
