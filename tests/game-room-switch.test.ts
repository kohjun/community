import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { GAME_CATALOG } from "../src/domain/game-catalog";
import { getGameTutorial } from "../src/domain/game-tutorial";
import {
  defaultAuctionRoundsForCount,
  defaultDrawingModeForCount,
  evaluateSwitchGameCompatibility,
} from "../src/domain/game-room-switch";
import { gameRoomService, type GamePrincipal } from "../src/server/game-room-service";
import { CLOCKTOWER_RESULT_TIMEOUT_MS } from "../src/lib/clocktower-physics";

const pg = new PGlite();
const db = drizzle(pg);
const connection = db as unknown as Database;

let nowMs = Date.parse("2026-11-29T01:00:00Z");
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
  await db.insert(profiles).values({ id: hostId, nickname: "진행자" });
});

after(async () => {
  await pg.close();
});

test("an existing clocktower room displays the new default title", async () => {
  const host = makePrincipal(hostId);
  const { id } = await service.create(hostId, {
    gameType: "clocktower",
    title: "시계탑 드롭 3D",
    capacity: 4,
    minPlayers: 2,
  });
  assert.equal((await service.read(id, host)).title, "시계탑 드롭");
});

test("a player's room refresh commits clocktower results after the deadline without a host device", async () => {
  const host = makePrincipal(hostId);
  const first = makePrincipal();
  const second = makePrincipal();
  const { id } = await service.create(hostId, {
    gameType: "clocktower",
    title: "시계탑 드롭 테스트",
    capacity: 4,
    minPlayers: 2,
    clocktowerCourseStyle: "chaos",
  });
  for (const [player, nickname] of [
    [first, "민수"],
    [second, "지연"],
  ] as const) {
    await service.connect(id, player);
    await service.player(id, player, { action: "nickname", nickname });
    await service.player(id, player, { action: "ready", ready: true });
  }
  const lobby = await service.read(id, host);
  assert.equal(lobby.title, "시계탑 드롭 테스트");
  const running = await service.host(id, host, { action: "start", revision: lobby.revision });
  assert.equal(running.clocktower?.stage, "running");
  nowMs += CLOCKTOWER_RESULT_TIMEOUT_MS - 1;
  assert.equal((await service.read(id, first)).phase, "playing");
  nowMs += 1;
  const finished = await service.read(id, first);
  const observed = await service.read(id, second);
  assert.equal(finished.phase, "finished");
  assert.equal(finished.clocktower?.stage, "result");
  assert.equal(finished.clocktower?.rankings.length, 2);
  assert.deepEqual(finished.clocktower?.rankings, observed.clocktower?.rankings);
  assert.equal(finished.revision, observed.revision);
  const delayed = await service.host(id, host, {
    action: "clocktower-complete",
    revision: running.revision,
    phaseId: running.clocktower!.phaseId,
    orderedIds: running.clocktower!.entries.map((entry) => entry.id),
    finishTimesMs: [1, 2],
  });
  assert.deepEqual(delayed.clocktower?.rankings, finished.clocktower?.rankings);
  assert.equal(delayed.revision, finished.revision);
});

test("the racing catalog, driving guide and switch eligibility agree on the game", () => {
  const game = GAME_CATALOG.find((g) => g.id === "racing");
  assert.equal(game?.title, "코스트 러시");
  assert.match(game.players, /2~12명/);
  const guide = getGameTutorial("racing");
  assert.doesNotMatch(JSON.stringify([game, guide]), /혼자 연습|컴퓨터 차량|1폰/);
  assert.equal(guide.title, game.title);
  assert.ok(
    guide.player.some(({ action }) => action.includes("시점 버튼") && action.includes("C 키")),
  );
  for (const admittedCount of [1, 2, 12, 13]) {
    const options = evaluateSwitchGameCompatibility("racing", {
      admittedCount,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(options.canSwitch, admittedCount <= 12);
    assert.equal(options.canStartImmediately, admittedCount === 2 || admittedCount === 12);
  }
});

test("ice brawl's guide, capacity and switch eligibility agree", () => {
  const game = GAME_CATALOG.find((g) => g.id === "ice-brawl");
  assert.equal(game?.title, "빙판 대난투");
  assert.match(game.players, /2~12명/);
  const guide = getGameTutorial("ice-brawl");
  assert.equal(guide.title, game.title);
  assert.match(guide.goal, /2분/);
  assert.ok(guide.player.some(({ action }) => action.includes("돌진")));
  assert.match(guide.finish, /공동 순위/);
  for (const admittedCount of [1, 2, 12, 13]) {
    const options = evaluateSwitchGameCompatibility("ice-brawl", {
      admittedCount,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(options.canSwitch, admittedCount <= 12);
    assert.equal(options.canStartImmediately, admittedCount === 2 || admittedCount === 12);
  }
});

test("switching into and out of ice brawl preserves the room and clears the arena", async () => {
  const host = makePrincipal(hostId);
  const { id } = await service.create(host.actor, {
    gameType: "lobby",
    title: "게임방",
    capacity: 20,
    minPlayers: 2,
  });
  const guest = makePrincipal();
  for (const [who, nickname] of [
    [guest, "보라"],
    [makePrincipal(), "민트"],
  ] as const) {
    await service.connect(id, who);
    await service.player(id, who, { action: "nickname", nickname });
  }
  const lobby = await service.read(id, host);
  const ice = await service.host(id, host, {
    action: "switch-game",
    revision: lobby.revision,
    gameType: "ice-brawl",
    startImmediately: true,
  });
  assert.equal(ice.gameType, "ice-brawl");
  assert.equal(ice.title, "빙판 대난투");
  assert.equal(ice.capacity, 12);
  assert.equal(ice.minPlayers, 2);
  assert.equal(ice.iceBrawl?.stage, "playing");
  assert.equal(ice.iceBrawl.standings.length, 2);
  assert.deepEqual((await service.read(id, guest)).iceBrawl, ice.iceBrawl);
  const finished = await service.host(id, host, { action: "finish", revision: ice.revision });
  const next = await service.host(id, host, {
    action: "switch-game",
    revision: finished.revision,
    gameType: "racing",
    startImmediately: false,
  });
  assert.equal(next.iceBrawl, null);
  assert.equal(next.racing?.stage, "lobby");
  assert.deepEqual(
    next.players.map((player) => player.nickname),
    ["보라", "민트"],
  );
});

test("evaluateSwitchGameCompatibility enforces capacity bounds, immediate start eligibility and smart defaults", () => {
  const tooManyForSnap = evaluateSwitchGameCompatibility("snap-pang", {
    admittedCount: 15,
    allOnlineWithNicknames: true,
    hostWaiting: false,
  });
  assert.equal(tooManyForSnap.canSwitch, false);
  assert.equal(tooManyForSnap.canStartImmediately, false);

  const twoPlayersSnap = evaluateSwitchGameCompatibility("snap-pang", {
    admittedCount: 2,
    allOnlineWithNicknames: true,
    hostWaiting: false,
  });
  assert.equal(twoPlayersSnap.canSwitch, true);
  assert.equal(twoPlayersSnap.canStartImmediately, true);

  const twoPlayersLiar = evaluateSwitchGameCompatibility("word-liar", {
    admittedCount: 2,
    allOnlineWithNicknames: true,
    hostWaiting: false,
  });
  assert.equal(twoPlayersLiar.canSwitch, true);
  assert.equal(twoPlayersLiar.canStartImmediately, false);

  const introAlwaysLobby = evaluateSwitchGameCompatibility("mbti-intro", {
    admittedCount: 5,
    allOnlineWithNicknames: true,
    hostWaiting: false,
  });
  assert.equal(introAlwaysLobby.canSwitch, true);
  assert.equal(introAlwaysLobby.canStartImmediately, false);

  assert.equal(defaultDrawingModeForCount(2), "live");
  assert.equal(defaultDrawingModeForCount(3), "live");
  assert.equal(defaultDrawingModeForCount(4), "mix");
  assert.equal(defaultAuctionRoundsForCount(3), 12);
  assert.equal(defaultAuctionRoundsForCount(20), 21);
});

test("host can switch games in place with the same members, both immediately and into lobby", async () => {
  const host = makePrincipal(hostId);
  const { id: roomId } = await service.create(host.actor, {
    gameType: "word-liar",
    title: "제시어 라이어 게임",
    capacity: 20,
    minPlayers: 3,
    wordCategory: "food",
    wordMode: "classic",
  });

  const p1 = makePrincipal();
  const p2 = makePrincipal();
  const p3 = makePrincipal();
  for (const [who, nick] of [
    [p1, "지은"],
    [p2, "민수"],
    [p3, "현우"],
  ] as const) {
    await service.connect(roomId, who);
    await service.player(roomId, who, { action: "nickname", nickname: nick });
    await service.player(roomId, who, { action: "ready", ready: true });
  }

  const lobbyView = await service.read(roomId, host);
  assert.equal(lobbyView.canStart, true);

  const started = await service.host(roomId, host, {
    action: "start",
    revision: lobbyView.revision,
  });
  assert.equal(started.phase, "playing");
  assert.equal(started.gameType, "word-liar");

  // Cannot switch while a game is actively playing.
  await assert.rejects(
    () =>
      service.host(roomId, host, {
        action: "switch-game",
        revision: started.revision,
        gameType: "toast",
        startImmediately: true,
      }),
    /진행 중인 게임을 먼저 종료/,
  );

  // Non-host cannot switch games.
  const finished = await service.host(roomId, host, {
    action: "finish",
    revision: started.revision,
  });
  assert.equal(finished.phase, "finished");
  await assert.rejects(
    () =>
      service.host(roomId, p1, {
        action: "switch-game",
        revision: finished.revision,
        gameType: "toast",
        startImmediately: true,
      }),
    /호스트만/,
  );

  // 1) Switch from finished word-liar -> toast with startImmediately: true!
  const switchedToast = await service.host(roomId, host, {
    action: "switch-game",
    revision: finished.revision,
    gameType: "toast",
    startImmediately: true,
  });
  assert.equal(switchedToast.phase, "playing");
  assert.equal(switchedToast.gameType, "toast");
  assert.equal(switchedToast.round, 2);
  assert.equal(switchedToast.title, "건배의 눈치");
  assert.equal(switchedToast.mbti, null);
  assert.ok(switchedToast.toast);
  assert.equal(switchedToast.players.length, 3);
  assert.deepEqual(
    switchedToast.players.map((p) => p.nickname),
    ["지은", "민수", "현우"],
  );

  // 2) Finish toast -> switch to snap-pang into lobby (startImmediately: false).
  const toastDone = await service.host(roomId, host, {
    action: "finish",
    revision: switchedToast.revision,
  });
  const switchedSnapLobby = await service.host(roomId, host, {
    action: "switch-game",
    revision: toastDone.revision,
    gameType: "snap-pang",
    startImmediately: false,
  });
  assert.equal(switchedSnapLobby.phase, "lobby");
  assert.equal(switchedSnapLobby.gameType, "snap-pang");
  assert.equal(switchedSnapLobby.round, 3);
  assert.equal(switchedSnapLobby.capacity, 12);
  assert.equal(switchedSnapLobby.toast, null);
  assert.ok(switchedSnapLobby.snapPang);
  assert.equal(switchedSnapLobby.players.length, 3);
  assert.equal(switchedSnapLobby.canStart, true);

  // 3) Switch from lobby -> mbti-intro even with startImmediately: true lands safely in lobby with ready=false.
  const switchedIntro = await service.host(roomId, host, {
    action: "switch-game",
    revision: switchedSnapLobby.revision,
    gameType: "mbti-intro",
    startImmediately: true,
  });
  assert.equal(switchedIntro.phase, "lobby");
  assert.equal(switchedIntro.gameType, "mbti-intro");
  assert.equal(switchedIntro.snapPang, null);
  assert.ok(switchedIntro.mbtiIntro);
  assert.equal(switchedIntro.readyCount, 0);

  // 4) Switch from lobby -> drawing with 3 players automatically picks 2+ "live" mode and starts immediately!
  const switchedDrawing = await service.host(roomId, host, {
    action: "switch-game",
    revision: switchedIntro.revision,
    gameType: "drawing",
    startImmediately: true,
  });
  assert.equal(switchedDrawing.phase, "playing");
  assert.equal(switchedDrawing.gameType, "drawing");
  assert.equal(switchedDrawing.drawing?.settings.mode, "live");
  assert.equal(switchedDrawing.players.length, 3);
});

test("switch-game rejects switching to a 12-player game when 13 players are admitted", async () => {
  nowMs += 60_000;
  const host = makePrincipal(hostId);
  const { id: roomId } = await service.create(host.actor, {
    gameType: "toast",
    title: "건배의 눈치",
    capacity: 20,
    minPlayers: 3,
    toastMode: "basic",
    toastRounds: 2,
    toastAnswerSeconds: 30,
  });
  for (let i = 1; i <= 13; i++) {
    const who = makePrincipal();
    await service.connect(roomId, who);
    await service.player(roomId, who, { action: "nickname", nickname: `참가자${i}` });
  }
  const view = await service.read(roomId, host);
  assert.equal(view.players.length, 13);
  await assert.rejects(
    () =>
      service.host(roomId, host, {
        action: "switch-game",
        revision: view.revision,
        gameType: "snap-pang",
        startImmediately: false,
      }),
    /최대 12명/,
  );
});
