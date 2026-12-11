import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { GAME_CATALOG } from "../src/domain/game-catalog";
import { extractGameShareSummary, isGameResultReady } from "../src/domain/game-share-card";
import { getGameTutorial } from "../src/domain/game-tutorial";
import {
  DEFAULT_MAFIA_SETTINGS,
  MAFIA_DAWN_MS,
  mafiaRoleCountsSummary,
  mafiaRolePlan,
  type MafiaRole,
} from "../src/domain/mafia-game";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";
import { actMafia, mafiaView, newMafia, startMafia, tickMafia } from "../src/server/mafia-game";

const pg = new PGlite();
const db = drizzle(pg);
const connection = db as unknown as Database;

let nowMs = Date.parse("2026-11-29T02:00:00Z");
let hostId: string;
const service = gameRoomService(connection, { now: () => new Date(nowMs) });
const hash = () => randomBytes(32).toString("hex");
const network = hash();
const makePrincipal = (actor: string | null = null): GamePrincipal => ({
  identityHash: hash(),
  networkHash: network,
  actor,
});

before(async () => {
  await pg.exec(
    "create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;",
  );
  await migrate(db, { migrationsFolder: "drizzle" });
  hostId = randomUUID();
  await pg.query("insert into auth.users values($1)", [hostId]);
  await db.insert(profiles).values({ id: hostId, nickname: "마피아방장" });
});

after(async () => {
  await pg.close();
});

test("mafiaRolePlan, catalog and tutorial register balanced party roles", () => {
  assert.deepEqual(mafiaRolePlan(4, true), ["mafia", "police", "citizen", "citizen"]);
  assert.deepEqual(mafiaRolePlan(5, true), ["mafia", "police", "doctor", "citizen", "citizen"]);
  assert.deepEqual(mafiaRolePlan(6, true), [
    "mafia",
    "mafia",
    "police",
    "doctor",
    "jester",
    "citizen",
  ]);
  assert.equal(mafiaRolePlan(6, false).includes("jester"), false);
  assert.equal(mafiaRolePlan(16, true).filter((r) => r === "mafia").length, 4);
  assert.ok(mafiaRoleCountsSummary(6, true).includes("광대 1"));
  assert.ok(GAME_CATALOG.some((g) => g.id === "mafia"));
  assert.equal(getGameTutorial("mafia").title, "자동 사회자 마피아");
});

test("five-player tutorial ballots resolve through nomination, defense and final voting", () => {
  const players = ["가람", "나래", "다온", "보라", "지우"].map((nickname) => ({
    id: randomUUID(),
    nickname,
  }));
  const garam = players[0]!.id;
  const narae = players[1]!.id;
  const daon = players[2]!.id;
  const voting = newMafia(DEFAULT_MAFIA_SETTINGS);
  let now = 0;
  startMafia(voting, players, now, () => 0.99);
  for (const stage of ["role-reveal", "night", "dawn", "day"]) {
    assert.equal(voting.stage, stage);
    now = voting.endsAt!;
    tickMafia(voting, now);
  }
  assert.equal(voting.stage, "vote");

  function nominate(targets: (string | null)[]) {
    const state = structuredClone(voting);
    targets.forEach((targetId, index) => {
      actMafia(
        state,
        players[index]!.id,
        { action: "mafia-vote", runId: state.runId!, phaseId: voting.phaseId, targetId },
        now,
      );
    });
    return state;
  }
  for (const targets of [
    [narae, garam, garam, narae, null], // Two candidates tied at two votes each.
    [narae, garam, garam, null, null], // One candidate tied with two abstentions.
  ]) {
    const state = nominate(targets);
    assert.equal(state.stage, "verdict");
    assert.equal(state.accusedId, null);
    assert.ok(state.roster.every((player) => player.alive));
    tickMafia(state, state.endsAt!);
    assert.equal(state.stage, "night");
  }

  const trial = nominate([narae, garam, garam, daon, null]);
  assert.equal(trial.stage, "defense");
  assert.equal(trial.accusedId, garam);
  assert.equal(trial.accusedVotes, 2);
  actMafia(
    trial,
    garam,
    { action: "mafia-defense-done", runId: trial.runId!, phaseId: trial.phaseId },
    now,
  );
  assert.equal(trial.stage, "final-vote");
  const finalBallot = {
    action: "mafia-final-vote",
    runId: trial.runId!,
    phaseId: trial.phaseId,
  } as const;
  assert.throws(() => actMafia(trial, garam, { ...finalBallot, guilty: true }, now), /당사자/);
  for (const lastVote of [false, true]) {
    const state = structuredClone(trial);
    [true, true, false, lastVote].forEach((guilty, index) => {
      actMafia(state, players[index + 1]!.id, { ...finalBallot, guilty }, now);
    });
    const view = mafiaView(state, null, now);
    assert.equal(view.finalGuiltyCount, lastVote ? 3 : 2);
    assert.equal(view.finalSpareCount, lastVote ? 1 : 2);
    assert.equal(view.players.find((player) => player.id === garam)?.alive, !lastVote);
  }
});

test("mafiaView hides secret roles from non-playing hosts and other players while playing, and handles doctor save + jester solo win", () => {
  const players = [
    { id: "00000000-0000-4000-8000-000000000001", nickname: "아라" },
    { id: "00000000-0000-4000-8000-000000000002", nickname: "보라" },
    { id: "00000000-0000-4000-8000-000000000003", nickname: "철수" },
    { id: "00000000-0000-4000-8000-000000000004", nickname: "다은" },
    { id: "00000000-0000-4000-8000-000000000005", nickname: "은호" },
    { id: "00000000-0000-4000-8000-000000000006", nickname: "지민" },
  ];
  const state = newMafia({ ...DEFAULT_MAFIA_SETTINGS, includeJester: true });
  let t = 1_700_000_000_000;
  startMafia(state, players, t, () => 0.99);
  assert.equal(state.stage, "role-reveal");

  const byRole = (role: MafiaRole) =>
    players.filter((p) => state.roles[p.id] === role).map((p) => p.id);
  const mafiaIds = byRole("mafia");
  const policeId = byRole("police")[0]!;
  const doctorId = byRole("doctor")[0]!;
  const jesterId = byRole("jester")[0]!;
  const citizenId = byRole("citizen")[0]!;

  // Security: spectator/host gets zero secret roles while playing.
  const hostView = mafiaView(state, null, t);
  assert.equal(
    hostView.players.every((p) => p.role === null),
    true,
  );
  assert.equal(hostView.fellowMafiaIds.length, 0);

  // Citizen only sees their own role.
  const citizenView = mafiaView(state, citizenId, t);
  assert.equal(citizenView.myRole, "citizen");
  assert.equal(citizenView.players.filter((p) => p.role !== null).length, 1);

  // Mafia sees fellow mafia.
  const mafiaView0 = mafiaView(state, mafiaIds[0]!, t);
  assert.equal(mafiaView0.fellowMafiaIds.length, 2);

  // All players ack role reveal -> transitions to night 1.
  for (const p of players) {
    actMafia(state, p.id, { action: "mafia-ack", runId: state.runId!, phaseId: state.phaseId }, t);
  }
  assert.equal(state.stage, "night");

  // Night 1: Mafia targets citizen, Doctor saves citizen, Police checks mafia[0], Citizen & Jester ack!
  const nightPhase = state.phaseId;
  actMafia(
    state,
    mafiaIds[0]!,
    { action: "mafia-night", runId: state.runId!, phaseId: nightPhase, targetId: citizenId },
    t,
  );
  actMafia(
    state,
    mafiaIds[1]!,
    { action: "mafia-night", runId: state.runId!, phaseId: nightPhase, targetId: citizenId },
    t,
  );
  actMafia(
    state,
    policeId,
    { action: "mafia-night", runId: state.runId!, phaseId: nightPhase, targetId: mafiaIds[0]! },
    t,
  );
  assert.equal(mafiaView(state, policeId, t).policeLogs[0]?.isMafia, true);
  assert.equal(mafiaView(state, citizenId, t).policeLogs.length, 0);

  actMafia(
    state,
    doctorId,
    { action: "mafia-night", runId: state.runId!, phaseId: nightPhase, targetId: citizenId },
    t,
  );
  actMafia(state, jesterId, { action: "mafia-ack", runId: state.runId!, phaseId: nightPhase }, t);
  actMafia(state, citizenId, { action: "mafia-ack", runId: state.runId!, phaseId: nightPhase }, t);

  // Doctor saved citizen -> dawn with all 6 alive!
  assert.equal(state.stage, "dawn");
  assert.equal(
    state.roster.every((p) => p.alive),
    true,
  );
  assert.ok(state.announcement.includes("치료"));

  // Timer advances dawn -> day.
  t += MAFIA_DAWN_MS + 10;
  assert.equal(tickMafia(state, t), true);
  assert.equal(state.stage, "day");

  // Majority skips day -> vote.
  const dayPhase = state.phaseId;
  for (const id of [mafiaIds[0]!, mafiaIds[1]!, policeId, doctorId]) {
    actMafia(state, id, { action: "mafia-skip-day", runId: state.runId!, phaseId: dayPhase }, t);
  }
  assert.equal(state.stage, "vote");

  // Everyone votes to nominate the jester -> defense!
  const votePhase = state.phaseId;
  for (const p of players) {
    actMafia(
      state,
      p.id,
      {
        action: "mafia-vote",
        runId: state.runId!,
        phaseId: votePhase,
        targetId: p.id === jesterId ? null : jesterId,
      },
      t,
    );
  }
  assert.equal(state.stage, "defense");
  assert.equal(state.accusedId, jesterId);

  // Jester finishes defense -> final-vote.
  actMafia(
    state,
    jesterId,
    { action: "mafia-defense-done", runId: state.runId!, phaseId: state.phaseId },
    t,
  );
  assert.equal(state.stage, "final-vote");

  // Survivors execute jester -> immediate jester solo victory!
  const finalPhase = state.phaseId;
  for (const p of players) {
    if (p.id === jesterId) continue;
    actMafia(
      state,
      p.id,
      { action: "mafia-final-vote", runId: state.runId!, phaseId: finalPhase, guilty: true },
      t,
    );
  }
  assert.equal(state.stage, "result");
  assert.equal(state.winner, "jester");
  assert.equal(state.jesterWinnerId, jesterId);
  // After result, all roles are revealed to everyone!
  assert.equal(
    mafiaView(state, null, t).players.every((p) => p.role !== null),
    true,
  );
});

test("gameRoomService runs full mafia DB game, share summary, and switch-game into mafia", async () => {
  const host = makePrincipal(hostId);
  const { id: roomId } = await service.create(host.actor, {
    gameType: "toast",
    title: "건배의 눈치",
    capacity: 10,
    minPlayers: 3,
    toastMode: "basic",
    toastRounds: 2,
    toastAnswerSeconds: 30,
  });

  const seats = [1, 2, 3, 4].map(() => makePrincipal());
  for (const [index, who] of seats.entries()) {
    await service.connect(roomId, who);
    await service.player(roomId, who, { action: "nickname", nickname: `멤버${index + 1}` });
    await service.player(roomId, who, { action: "ready", ready: true });
  }

  // Switch directly from toast lobby -> mafia with startImmediately: true!
  const lobby = await service.read(roomId, host);
  const started = await service.host(roomId, host, {
    action: "switch-game",
    revision: lobby.revision,
    gameType: "mafia",
    startImmediately: true,
  });
  assert.equal(started.phase, "playing");
  assert.equal(started.gameType, "mafia");
  assert.equal(started.mafia?.stage, "role-reveal");
  assert.equal(started.players.length, 4);

  // Find who is mafia by reading each player's own private view.
  const views = await Promise.all(seats.map((who) => service.read(roomId, who)));
  const mafiaIdx = views.findIndex((v) => v.mafia?.myRole === "mafia");
  assert.ok(mafiaIdx >= 0);
  const mafiaPlayerId = views[mafiaIdx]!.viewer.id!;

  // Host advances role-reveal -> night -> dawn -> day -> vote using mafia-control.
  let cur = started;
  for (let i = 0; i < 4; i++) {
    cur = await service.host(roomId, host, {
      action: "mafia-control",
      revision: cur.revision,
      phaseId: cur.mafia!.phaseId,
      command: "next",
    });
  }
  assert.equal(cur.mafia?.stage, "vote");

  // All 3 non-mafia players vote out the single mafia -> defense -> final-vote -> citizens win!
  for (let i = 0; i < seats.length; i++) {
    const who = seats[i]!;
    cur = await service.player(roomId, who, {
      action: "mafia-vote",
      runId: cur.mafia!.runId!,
      phaseId: cur.mafia!.phaseId,
      targetId: i === mafiaIdx ? null : mafiaPlayerId,
    });
  }
  assert.equal(cur.mafia?.stage, "defense");

  cur = await service.player(roomId, seats[mafiaIdx]!, {
    action: "mafia-defense-done",
    runId: cur.mafia!.runId!,
    phaseId: cur.mafia!.phaseId,
  });
  assert.equal(cur.mafia?.stage, "final-vote");

  for (let i = 0; i < seats.length; i++) {
    if (i === mafiaIdx) continue;
    cur = await service.player(roomId, seats[i]!, {
      action: "mafia-final-vote",
      runId: cur.mafia!.runId!,
      phaseId: cur.mafia!.phaseId,
      guilty: true,
    });
  }
  assert.equal(cur.phase, "finished");
  assert.equal(cur.mafia?.stage, "result");
  assert.equal(cur.mafia?.winner, "citizens");
  assert.equal(isGameResultReady(cur), true);

  const summary = extractGameShareSummary(cur, "https://sliper.kr");
  assert.equal(summary.gameId, "mafia");
  assert.equal(summary.shareUrl, "https://sliper.kr/games?game=mafia");
  assert.equal(summary.shareUrl.includes(roomId), false);
  assert.ok(summary.headline.includes("시민 팀 승리"));
});
