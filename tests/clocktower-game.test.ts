import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLOCKTOWER_COURSE_STYLES,
  CLOCKTOWER_MAX_ENTRIES,
  DEFAULT_CLOCKTOWER_SETTINGS,
  clocktowerColorForIndex,
  clocktowerOutcomeHeadline,
  parseClocktowerEntriesInput,
  resolveClocktowerOutcome,
  type ClocktowerEntry,
} from "../src/domain/clocktower-game";
import { GAME_CATALOG } from "../src/domain/game-catalog";
import { evaluateSwitchGameCompatibility } from "../src/domain/game-room-switch";
import { extractGameShareSummary, isGameResultReady } from "../src/domain/game-share-card";
import { getGameTutorial } from "../src/domain/game-tutorial";
import {
  CLOCKTOWER_RESULT_TIMEOUT_MS,
  FIXED_DT,
  createClocktowerWorld,
  fastForwardClocktower,
  runClocktowerToCompletion,
  stepClocktowerFixed,
} from "../src/lib/clocktower-physics";
import {
  abortClocktower,
  clocktowerView,
  completeClocktower,
  newClocktower,
  startClocktower,
  tickClocktower,
} from "../src/server/clocktower-game";
import type { GameRoomView } from "../src/domain/game-room";

function makeEntries(count: number): ClocktowerEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `entry-${i}`,
    label: `참가자${i + 1}`,
    color: clocktowerColorForIndex(i),
    playerId: `p-${i}`,
  }));
}

describe("Clocktower Drop domain & deterministic physics", () => {
  it("parses comma and newline roulette entries and caps at 100", () => {
    const parsed = parseClocktowerEntriesInput("김치찌개, 돈까스\n마라탕, ,  초밥 \n국밥");
    assert.deepEqual(parsed, ["김치찌개", "돈까스", "마라탕", "초밥", "국밥"]);

    const labels = Array.from({ length: 101 }, (_, i) => `항목${i + 1}`);
    assert.equal(CLOCKTOWER_MAX_ENTRIES, 100);
    assert.deepEqual(parseClocktowerEntriesInput(labels.join(", ")), labels.slice(0, 100));
  });

  it("produces 100% deterministic identical finish order and timestamps for the same seed", () => {
    const entries = makeEntries(8);
    const w1 = createClocktowerWorld({
      seed: 424242,
      entries,
      courseStyle: "classic",
      winRule: "last",
      pickCount: 1,
    });
    const w2 = createClocktowerWorld({
      seed: 424242,
      entries,
      courseStyle: "classic",
      winRule: "last",
      pickCount: 1,
    });

    const out1 = runClocktowerToCompletion(w1);
    const out2 = runClocktowerToCompletion(w2);

    assert.equal(out1.length, entries.length);
    assert.deepEqual(
      out1.map((m) => [m.id, m.finishMs]),
      out2.map((m) => [m.id, m.finishMs]),
    );
  });

  it("finishes naturally (no forced ranking) on every course for 2..30 entries within 60s", () => {
    // Steps the live physics exactly like the board's auto-run loop does. It must never rely on
    // `runClocktowerToCompletion`'s forced ranking of unfinished marbles.
    const limitSteps = Math.ceil(60 / FIXED_DT);
    let marbles = 0;
    let funnelDrops = 0;
    for (const style of CLOCKTOWER_COURSE_STYLES) {
      for (const count of [2, 3, 5, 12, 30]) {
        for (const seed of [1, 7, 4242]) {
          const world = createClocktowerWorld({
            seed,
            entries: makeEntries(count),
            courseStyle: style,
            winRule: "first",
            pickCount: 1,
          });
          for (let i = 0; i < limitSteps && !world.completed; i++) {
            stepClocktowerFixed(world);
            world.sfxQueue.length = 0;
            world.impacts.length = 0;
            world.events.length = 0;
          }
          const label = `${style} · ${count} entries · seed ${seed}`;
          assert.equal(world.completed, true, `${label} must finish within 60s`);
          assert.equal(world.finishOrder.length, count, label);
          assert.equal(new Set(world.finishOrder.map((m) => m.id)).size, count, label);
          assert.ok(
            world.finishOrder.every((m) => m.finishMs > 0 && m.finishMs <= 60_000),
            `${label}: every finish time must be a real arrival`,
          );
          marbles += count;
          funnelDrops += world.marbles.filter((m) => m.rescues >= 3).length;
        }
      }
    }
    // The progress watchdog is a safety net, not the way marbles normally arrive.
    assert.ok(
      funnelDrops / marbles < 0.05,
      `funnel rescues too frequent: ${funnelDrops}/${marbles}`,
    );
  });

  it("keeps the classic 2-entry run from stalling (regression: no arrival after 90s)", () => {
    for (const seed of [1, 7, 42, 777, 9999]) {
      const world = createClocktowerWorld({
        seed,
        entries: makeEntries(2),
        courseStyle: "classic",
        winRule: "last",
        pickCount: 1,
      });
      for (let i = 0; i < Math.ceil(45 / FIXED_DT) && !world.completed; i++) {
        stepClocktowerFixed(world);
      }
      assert.equal(world.completed, true, `classic 2-entry seed ${seed} must finish within 45s`);
    }
  });

  it("settles an unattended room once at the deadline with the same result as the race", () => {
    const state = newClocktower({ ...DEFAULT_CLOCKTOWER_SETTINGS, courseStyle: "chaos" });
    startClocktower(
      state,
      [
        { id: "p1", nickname: "민수" },
        { id: "p2", nickname: "지연" },
      ],
      1000,
      1,
    );
    const deadline = 1000 + CLOCKTOWER_RESULT_TIMEOUT_MS;
    assert.equal(tickClocktower(state, deadline - 1), false);
    assert.equal(tickClocktower(state, deadline), true);
    const expected = runClocktowerToCompletion(
      createClocktowerWorld({ seed: state.seed, entries: state.entries, ...state.settings }),
    );
    assert.deepEqual(
      state.rankings.map((entry) => [entry.entryId, entry.finishMs]),
      expected.map((marble) => [marble.id, marble.finishMs]),
    );
    assert.equal(tickClocktower(state, deadline + 1000), false);
    assert.equal(state.finishedAt, deadline);
  });

  it("natural finishes land well before the server settle deadline", () => {
    for (const style of CLOCKTOWER_COURSE_STYLES) {
      for (const seed of [1, 7, 4242]) {
        const world = createClocktowerWorld({
          seed,
          entries: makeEntries(30),
          courseStyle: style,
          winRule: "last",
          pickCount: 1,
        });
        for (let i = 0; i < Math.ceil(60 / FIXED_DT) && !world.completed; i++) {
          stepClocktowerFixed(world);
        }
        assert.ok(
          world.completed && world.elapsedMs < CLOCKTOWER_RESULT_TIMEOUT_MS - 3000,
          `${style} seed ${seed}: ${Math.round(world.elapsedMs)}ms`,
        );
      }
    }
  });

  it("skip-to-result still returns a full ordering", () => {
    const world = createClocktowerWorld({
      seed: 2024,
      entries: makeEntries(24),
      courseStyle: "chaos",
      winRule: "first",
      pickCount: 1,
    });
    const finished = runClocktowerToCompletion(world, 60);
    assert.equal(finished.length, 24);
    assert.equal(world.completed, true);
  });

  it("finishes all 100 entries identically in live and fast-forward play on each course", async () => {
    const entries = makeEntries(100);
    for (const courseStyle of CLOCKTOWER_COURSE_STYLES) {
      const settings = { entries, seed: 4242, courseStyle, winRule: "last" as const, pickCount: 1 };
      const live = createClocktowerWorld(settings);
      for (let i = 0; i < 60 / FIXED_DT && !live.completed; i++) {
        stepClocktowerFixed(live);
        live.sfxQueue.length = live.impacts.length = live.events.length = 0;
      }
      assert.equal(live.completed, true);
      assert.equal(new Set(live.finishOrder.map((entry) => entry.id)).size, 100);
      const fast = createClocktowerWorld(settings);
      const cancelled = new AbortController();
      cancelled.abort();
      await fastForwardClocktower(fast, cancelled.signal);
      assert.equal(fast.elapsedMs, 0);
      await fastForwardClocktower(fast, new AbortController().signal);
      assert.deepEqual(
        fast.finishOrder.map((m) => [m.id, m.finishMs]),
        live.finishOrder.map((m) => [m.id, m.finishMs]),
      );
    }
  });

  it("resolves all 5 win rules accurately", () => {
    const entries = makeEntries(5);
    const ordered = entries.map((entry, idx) => ({ entry, finishMs: 10_000 + idx * 500 }));

    const first = resolveClocktowerOutcome(ordered, "first", 1);
    assert.deepEqual(
      first.filter((r) => r.picked).map((r) => r.rank),
      [1],
    );

    const last = resolveClocktowerOutcome(ordered, "last", 1);
    assert.deepEqual(
      last.filter((r) => r.picked).map((r) => r.rank),
      [5],
    );

    const top2 = resolveClocktowerOutcome(ordered, "top-n", 2);
    assert.deepEqual(
      top2.filter((r) => r.picked).map((r) => r.rank),
      [1, 2],
    );

    const bottom2 = resolveClocktowerOutcome(ordered, "bottom-n", 2);
    assert.deepEqual(
      bottom2.filter((r) => r.picked).map((r) => r.rank),
      [4, 5],
    );

    const ranking = resolveClocktowerOutcome(ordered, "ranking", 1);
    assert.equal(ranking.length, 5);
    assert.ok(clocktowerOutcomeHeadline(ranking, "ranking").headline.includes("전체 5순위"));
  });

  it("runs server lifecycle cleanly and supports custom roulette mode", () => {
    const state = newClocktower({
      ...DEFAULT_CLOCKTOWER_SETTINGS,
      winRule: "last",
      courseStyle: "chaos",
    });
    const roster = [
      { id: "p1", nickname: "민수" },
      { id: "p2", nickname: "지연" },
      { id: "p3", nickname: "현우" },
    ];
    startClocktower(state, roster, 1_000, 9999);
    assert.equal(state.stage, "running");
    assert.equal(state.entries.length, 3);
    assert.equal(state.seed, 9999);

    completeClocktower(state, ["p2", "p3", "p1"], [12_100, 13_200, 14_500], 15_500);
    assert.equal(state.stage, "result");
    const view = clocktowerView(state, 16_000);
    assert.equal(view.pickedEntries.length, 1);
    assert.equal(view.pickedEntries[0]?.label, "민수");
    assert.equal(view.pickedEntries[0]?.rank, 3);

    abortClocktower(state, 17_000);
    assert.equal(state.stage, "aborted");
  });

  it("integrates with catalog, tutorial, switch-game, and 9:16 share summary", () => {
    const catalog = GAME_CATALOG.find((game) => game.id === "clocktower");
    assert.equal(catalog?.title, "시계탑 드롭");
    assert.equal(catalog?.roomTitle, "시계탑 드롭");
    assert.equal(getGameTutorial("clocktower").title, "시계탑 드롭");

    const compat = evaluateSwitchGameCompatibility("clocktower", {
      admittedCount: 2,
      allOnlineWithNicknames: true,
      hostWaiting: false,
    });
    assert.equal(compat.canSwitch, true);
    assert.equal(compat.canStartImmediately, true);

    const state = newClocktower(DEFAULT_CLOCKTOWER_SETTINGS);
    startClocktower(
      state,
      [
        { id: "p1", nickname: "민수" },
        { id: "p2", nickname: "지연" },
      ],
      1_000,
      777,
    );
    completeClocktower(state, ["p2", "p1"], [11_000, 12_500], 13_500);
    const fakeRoom: GameRoomView = {
      id: "00000000-0000-0000-0000-000000000001",
      title: "시계탑 드롭",
      gameType: "clocktower",
      clocktower: clocktowerView(state, 14_000),
      capacity: 8,
      minPlayers: 2,
      phase: "finished",
      revision: 3,
      round: 1,
      startedAt: new Date(1_000).toISOString(),
      expiresAt: new Date(86_400_000).toISOString(),
      isHost: true,
      canStart: false,
      waitingCount: 0,
      readyCount: 2,
      viewer: { id: "p1", status: "admitted", nickname: "민수", ready: true, queuePosition: null },
      players: [
        { id: "p1", nickname: "민수", ready: true, online: true },
        { id: "p2", nickname: "지연", ready: true, online: true },
      ],
      waiting: [],
    };
    assert.equal(isGameResultReady(fakeRoom), true);
    const share = extractGameShareSummary(fakeRoom, "https://sliper.kr");
    assert.equal(share.gameId, "clocktower");
    assert.equal(share.gameName, "시계탑 드롭");
    assert.equal(share.record.kind, "clocktower");
    assert.deepEqual(share.record.picked, [true, false]);
    assert.equal(share.record.finish, "12.50초");
    assert.ok(share.headline.includes("민수"));
    assert.equal(share.shareUrl, "https://sliper.kr/games/clocktower");
  });
});
