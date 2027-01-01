import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../src/db/connection";
import { profiles } from "../src/db/schema";
import { GAME_CATALOG, readGameCatalog, writeGameFilters } from "../src/domain/game-catalog";
import { getGameTutorial } from "../src/domain/game-tutorial";
import { FOLEY_AWARDS } from "../src/domain/foley";
import { GAME_AUDIO_CONFIG, resolveBgmTrack } from "../src/lib/gameAudioConfig";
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

test("foley lists recording conditions, four awards and the supported group size", () => {
  const game = GAME_CATALOG.find((entry) => entry.id === "foley");
  assert.equal(game?.title, "효과음 제작소");
  assert.match(game.players, /4~16명.*마이크/);
  assert.match(game.format, /녹음 최대 6분, 30초 상영, 4개 부문 시상/);
  const guide = getGameTutorial("foley");
  assert.equal(guide.title, game.title);
  for (const award of FOLEY_AWARDS) assert.ok(guide.finish.includes(award));
  assert.ok(guide.facts.includes("투표 60초"));
  assert.ok(guide.questions.some(({ answer }) => answer.includes("게임 시작 후 최대 30분")));
  assert.deepEqual(GAME_AUDIO_CONFIG.foley?.sfx, {});
  assert.equal(resolveBgmTrack("foley", "lobby")?.key, "foley");
  for (const stage of ["recording", "screening", "voting", "result"]) {
    assert.equal(resolveBgmTrack("foley", stage), null);
  }
  assert.equal(resolveBgmTrack("foley"), null);
  for (const admittedCount of [3, 4, 16, 17]) {
    const options = evaluateSwitchGameCompatibility("foley", {
      admittedCount,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(options.canSwitch, admittedCount <= 16);
    assert.equal(options.canStartImmediately, admittedCount === 4 || admittedCount === 16);
  }
});

test("switching an existing QR room to foley gives each guest one to three cues", async () => {
  const actor = randomUUID();
  await pg.query("insert into auth.users values($1)", [actor]);
  await db.insert(profiles).values({ id: actor, nickname: "상영 진행자" });
  const host = makePrincipal(actor);
  const { id } = await service.create(actor, {
    gameType: "lobby",
    title: "우리 영화관",
    capacity: 30,
    minPlayers: 2,
  });
  const guests = Array.from({ length: 4 }, () => makePrincipal());
  for (const [index, who] of guests.entries()) {
    await service.connect(id, who);
    await service.player(id, who, { action: "nickname", nickname: `성우${index + 1}` });
  }
  const room = await service.host(id, host, {
    action: "switch-game",
    revision: (await service.read(id, host)).revision,
    gameType: "foley",
    startImmediately: true,
  });
  assert.equal(room.title, "효과음 제작소");
  assert.equal(room.settings?.gameType, "foley");
  assert.equal(room.capacity, 16);
  assert.equal(room.minPlayers, 4);
  assert.equal(room.foley?.stage, "recording");
  for (const who of guests) {
    const view = await service.read(id, who);
    assert.equal(view.foley?.runId, room.foley.runId);
    const cues = view.foley.slots.filter((s) => s.playerId === view.viewer.id);
    assert.ok(cues.length >= 1 && cues.length <= 3);
  }
  assert.equal((await service.read(id, makePrincipal())).foley, null);
});

test("secret mission keeps its in-person rules and capacity across the room guide and switcher", () => {
  const game = GAME_CATALOG.find((entry) => entry.id === "secret-mission");
  assert.equal(game?.title, "몰래 미션");
  assert.match(game.players, /4~20명/);
  assert.match(game.format, /미션 3개, 도전 15분, 확인 2분/);
  const guide = getGameTutorial("secret-mission");
  assert.equal(guide.title, game.title);
  assert.match(guide.finish, /1점/);
  assert.match(guide.finish, /공동 순위/);
  for (const admittedCount of [3, 4, 20, 21]) {
    const options = evaluateSwitchGameCompatibility("secret-mission", {
      admittedCount,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(options.canSwitch, admittedCount <= 20);
    assert.equal(options.canStartImmediately, admittedCount === 4 || admittedCount === 20);
  }
});

test("a switch to secret mission bounds the room and shows each player a private hand", async () => {
  const actor = randomUUID();
  await pg.query("insert into auth.users values($1)", [actor]);
  await db.insert(profiles).values({ id: actor, nickname: "미션 진행자" });
  const host = makePrincipal(actor);
  const { id } = await service.create(host.actor, {
    gameType: "lobby",
    title: "비밀 게임방",
    capacity: 30,
    minPlayers: 2,
  });
  const guests = Array.from({ length: 4 }, () => makePrincipal());
  for (const [index, who] of guests.entries()) {
    await service.connect(id, who);
    await service.player(id, who, { action: "nickname", nickname: `요원${index + 1}` });
  }
  const lobby = await service.read(id, host);
  const started = await service.host(id, host, {
    action: "switch-game",
    revision: lobby.revision,
    gameType: "secret-mission",
    startImmediately: true,
  });
  assert.equal(started.gameType, "secret-mission");
  assert.equal(started.title, "몰래 미션");
  assert.equal(started.capacity, 20);
  assert.equal(started.minPlayers, 4);
  assert.equal(started.secretMission?.stage, "playing");
  assert.deepEqual(started.secretMission.mine, []);
  const privateTasks = new Set<string>();
  for (const who of guests) {
    const { secretMission } = await service.read(id, who);
    assert.equal(secretMission?.runId, started.secretMission.runId);
    assert.equal(secretMission?.mine.length, 3);
    for (const task of secretMission.mine) privateTasks.add(task.text);
  }
  assert.equal(privateTasks.size, 12);
});

test("witness lists the fixed quiz rules and allows two to thirty players", () => {
  const game = GAME_CATALOG.find((entry) => entry.id === "witness");
  assert.equal(game?.title, "목격자는 10초");
  assert.match(game.players, /2~30명/);
  assert.match(game.format, /장면 3개, 총 9문제/);
  const guide = getGameTutorial("witness");
  assert.equal(guide.title, game.title);
  assert.match(guide.summary, /10초/);
  assert.ok(guide.player.some(({ body }) => body.includes("4개") && body.includes("8초")));
  assert.match(guide.finish, /맞힌 문제/);
  for (const admittedCount of [1, 2, 30, 31]) {
    const options = evaluateSwitchGameCompatibility("witness", {
      admittedCount,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(options.canSwitch, admittedCount <= 30);
    assert.equal(options.canStartImmediately, admittedCount === 2 || admittedCount === 30);
  }
});

test("switching to witness starts a shared ready phase and switching away clears it", async () => {
  // The existing fixtures already use the shared host's five room creations per hour.
  const actor = randomUUID();
  await pg.query("insert into auth.users values($1)", [actor]);
  await db.insert(profiles).values({ id: actor, nickname: "퀴즈 진행자" });
  const host = makePrincipal(actor);
  const { id } = await service.create(host.actor, {
    gameType: "lobby",
    title: "관찰력 게임방",
    capacity: 30,
    minPlayers: 2,
  });
  const guests = [makePrincipal(), makePrincipal()];
  for (const [index, who] of guests.entries()) {
    await service.connect(id, who);
    await service.player(id, who, { action: "nickname", nickname: `목격자${index + 1}` });
  }
  const lobby = await service.read(id, host);
  const started = await service.host(id, host, {
    action: "switch-game",
    revision: lobby.revision,
    gameType: "witness",
    startImmediately: true,
  });
  assert.equal(started.gameType, "witness");
  assert.equal(started.title, "목격자는 10초");
  assert.equal(started.capacity, 30);
  assert.equal(started.minPlayers, 2);
  assert.equal(started.witness?.stage, "ready");
  for (const who of guests) {
    const { witness } = await service.read(id, who);
    assert.equal(witness?.runId, started.witness.runId);
    assert.equal(witness?.scene, null);
    assert.equal(witness?.question, null);
  }
  const finished = await service.host(id, host, { action: "finish", revision: started.revision });
  const next = await service.host(id, host, {
    action: "switch-game",
    revision: finished.revision,
    gameType: "lobby",
    startImmediately: false,
  });
  assert.equal(next.witness, null);
  assert.deepEqual(
    next.players.map((player) => player.nickname),
    ["목격자1", "목격자2"],
  );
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

test("the catalogue URL keeps filters alongside the game selection and return path", () => {
  const game = GAME_CATALOG.find((item) => item.id === "foley")!;
  const params = new URLSearchParams("game=foley&from=town");
  const filters = { query: "효과음 + QR", genre: game.genre, savedOnly: true };
  writeGameFilters(params, filters);
  const state = readGameCatalog(new URLSearchParams(params.toString()));
  assert.deepEqual(state, { ...filters, game: "foley", fromTown: true });
  writeGameFilters(params, { query: "", genre: "전체", savedOnly: false });
  assert.equal(params.toString(), "game=foley&from=town");
  const invalid = readGameCatalog(new URLSearchParams("genre=unknown&game=unknown&saved=0"));
  assert.equal(invalid.genre, "전체");
  assert.equal(invalid.game, undefined);
  assert.equal(invalid.savedOnly, false);
});
