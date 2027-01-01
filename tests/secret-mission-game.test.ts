import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SECRET_MAX,
  SECRET_MIN,
  SECRET_PER_PLAYER,
  type SecretMissionState,
} from "../src/domain/secret-mission";
import {
  abortSecretMission,
  actSecretMission,
  beginMissionReview,
  newSecretMission,
  secretMissionView,
  startSecretMission,
  tickSecretMission,
} from "../src/server/secret-mission-game";

const start = Date.parse("2026-12-14T00:00:00Z");
const players = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: "p" + i, nickname: "단원" + i }));
const playing = (count = 4) => {
  const state = newSecretMission();
  startSecretMission(state, players(count), start);
  return state;
};
const claim = (state: SecretMissionState, index: number, targetId: string | null) =>
  ({ action: "mission-claim", runId: state.runId, index, targetId }) as const;
const confirm = (state: SecretMissionState, playerId: string, index: number, accept = true) =>
  ({ action: "mission-confirm", runId: state.runId, playerId, index, accept }) as const;

test("every seat gets three distinct private prompts with no repeats across 4–20 players", () => {
  assert.deepEqual([SECRET_MIN, SECRET_MAX, SECRET_PER_PLAYER], [4, 20, 3]);
  for (const count of [0, 3, 21]) {
    assert.throws(() => playing(count), { code: "VALIDATION" });
  }
  const duplicate = players(4);
  duplicate[3] = duplicate[0]!;
  assert.throws(() => startSecretMission(newSecretMission(), duplicate, start), {
    code: "VALIDATION",
  });
  for (let count = 4; count <= 20; count++) {
    const state = playing(count);
    const prompts = new Set<string>();
    for (const { id } of state.players) {
      const view = secretMissionView(state, id, start);
      assert.equal(view.stage, "playing");
      assert.equal(view.endsAt, start + 900_000);
      assert.deepEqual(view.players, players(count));
      assert.deepEqual(
        view.mine.map((m) => m.index),
        [0, 1, 2],
      );
      for (const m of view.mine) {
        assert.ok(m.text.trim().length > 0);
        assert.equal(m.targetId, null);
        assert.equal(m.decision, null);
        prompts.add(m.text);
      }
    }
    assert.equal(prompts.size, count * 3);
    assert.throws(() => startSecretMission(state, players(count), start), { code: "CONFLICT" });
  }
});

test("only the owner sees a live claim, which can be cancelled and resubmitted", () => {
  const state = playing();
  const before = secretMissionView(state, "p1", start);
  const first = claim(state, 0, "p1");
  assert.equal(actSecretMission(state, "p0", first, start + 1), true);
  assert.equal(actSecretMission(state, "p0", first, start + 2), false);
  assert.equal(state.missions[0]!.claim!.at, start + 1);
  assert.throws(() => actSecretMission(state, "p0", claim(state, 0, "p2"), start + 3), {
    code: "CONFLICT",
  });
  const me = secretMissionView(state, "p0", start + 4);
  assert.equal(me.mine[0]!.targetId, "p1");
  assert.deepEqual(secretMissionView(state, "p1", start + 4), { ...before, serverNow: start + 4 });
  for (const id of [null, "outsider", "p1", "p2"]) {
    const other = secretMissionView(state, id, start + 4);
    for (const item of me.mine) assert.ok(!JSON.stringify(other).includes(item.text));
    assert.deepEqual(other.incoming, []);
    assert.equal(other.pending, 0);
    assert.deepEqual(other.standings, []);
    assert.deepEqual(other.timeline, []);
  }
  assert.equal(actSecretMission(state, "p0", claim(state, 0, null), start + 5), true);
  assert.equal(actSecretMission(state, "p0", claim(state, 0, null), start + 6), false);
  assert.equal(actSecretMission(state, "p0", claim(state, 0, "p2"), start + 7), true);
  beginMissionReview(state, start + 8);
  assert.deepEqual(secretMissionView(state, "p1", start + 9).incoming, []);
  assert.deepEqual(secretMissionView(state, "p2", start + 9).incoming, [
    {
      playerId: "p0",
      nickname: "단원0",
      index: 0,
      text: me.mine[0]!.text,
      at: start + 7,
      decision: null,
    },
  ]);
});

test("old runs, invalid slots, self claims and outsiders cannot submit", () => {
  const state = playing();
  const original = structuredClone(state);
  for (const index of [-1, 3, 0.5, NaN]) {
    assert.throws(() => actSecretMission(state, "p0", claim(state, index, "p1"), start), {
      code: "VALIDATION",
    });
  }
  for (const target of ["p0", "", "unknown"]) {
    assert.throws(() => actSecretMission(state, "p0", claim(state, 0, target), start), {
      code: "VALIDATION",
    });
  }
  assert.throws(() => actSecretMission(state, "p0", claim(playing(), 0, "p1"), start), {
    code: "CONFLICT",
  });
  assert.throws(() => actSecretMission(state, "unknown", claim(state, 0, "p1"), start), {
    code: "FORBIDDEN",
  });
  assert.throws(() => actSecretMission(state, "p1", confirm(state, "p0", 0), start), {
    code: "CONFLICT",
  });
  for (const at of [start - 1, start + 900_000]) {
    assert.throws(() => actSecretMission(state, "p0", claim(state, 0, "p1"), at), {
      code: "CONFLICT",
    });
  }
  assert.deepEqual(state, original);
});

test("an early review authorizes only the intended target and locks each decision", () => {
  const state = playing();
  actSecretMission(state, "p0", claim(state, 2, "p1"), start + 10);
  actSecretMission(state, "p2", claim(state, 1, "p3"), start + 20);
  const at = start + 40;
  beginMissionReview(state, at);
  assert.equal(state.endsAt, at + 120_000);
  assert.throws(() => beginMissionReview(state, at + 1), { code: "CONFLICT" });
  assert.throws(() => actSecretMission(state, "p0", claim(state, 2, null), at), {
    code: "CONFLICT",
  });
  const accept = confirm(state, "p0", 2);
  for (const id of ["p0", "p2", "p3", "outsider"]) {
    assert.throws(() => actSecretMission(state, id, accept, at), { code: "FORBIDDEN" });
  }
  assert.throws(() => actSecretMission(state, "p1", confirm(state, "p0", 1), at), {
    code: "FORBIDDEN",
  });
  assert.equal(actSecretMission(state, "p1", accept, at), true);
  assert.equal(actSecretMission(state, "p1", accept, at + 1), false);
  assert.throws(() => actSecretMission(state, "p1", { ...accept, accept: false }, at + 2), {
    code: "CONFLICT",
  });
  const reviewer = secretMissionView(state, "p1", at + 3);
  assert.equal(reviewer.incoming.length, 1);
  assert.equal(reviewer.incoming[0]!.decision, true);
  const mine = secretMissionView(state, "p0", at + 3);
  assert.equal(mine.mine[2]!.decision, null);
  assert.deepEqual(mine.incoming, []);
  assert.equal(mine.pending, 1);
  assert.deepEqual(mine.standings, []);
  assert.deepEqual(mine.timeline, []);
  assert.equal(actSecretMission(state, "p3", confirm(state, "p2", 1, false), at + 4), true);
  const result = secretMissionView(state, "p2", at + 5);
  assert.equal(result.stage, "result");
  assert.equal(result.mine[1]!.decision, false);
  assert.equal(result.pending, 0);
  assert.equal(result.timeline.length, 1);
  assert.ok(!JSON.stringify(secretMissionView(state, null, at + 5)).includes(result.mine[1]!.text));
  assert.throws(() => actSecretMission(state, "p1", accept, at + 5), { code: "CONFLICT" });
});

test("the last submission starts review immediately, and only confirmed events appear in time order", () => {
  const state = playing();
  let now = start;
  for (const seat of [2, 0, 3, 1]) {
    for (const slot of [2, 1, 0]) {
      assert.equal(state.stage, "playing");
      actSecretMission(
        state,
        "p" + seat,
        claim(state, slot, "p" + ((seat + 1) % 4)),
        (now += 1000),
      );
    }
  }
  assert.equal(state.stage, "confirm");
  assert.equal(state.endsAt, now + 120_000);
  assert.equal(secretMissionView(state, null, now).pending, 12);
  for (const seat of [1, 3, 0, 2]) {
    const target = "p" + ((seat + 1) % 4);
    const inbox = secretMissionView(state, target, now).incoming;
    assert.deepEqual(
      inbox.map((m) => m.index),
      [2, 1, 0],
    );
    assert.ok(inbox.every((m) => m.playerId === "p" + seat));
    for (const item of inbox) {
      actSecretMission(
        state,
        target,
        confirm(state, item.playerId, item.index, item.index < (seat % 2) + 1),
        ++now,
      );
    }
  }
  const result = secretMissionView(state, null, now);
  assert.equal(result.stage, "result");
  assert.deepEqual(
    result.standings.map((p) => [p.id, p.score, p.rank]),
    [
      ["p1", 2, 1],
      ["p3", 2, 1],
      ["p0", 1, 3],
      ["p2", 1, 3],
    ],
  );
  assert.deepEqual(
    result.timeline.map((m) => (m.at - result.startsAt) / 1000),
    [3, 6, 8, 9, 11, 12],
  );
  assert.equal(result.timeline[0]!.nickname, "단원2");
  assert.equal(result.timeline[0]!.target, "단원3");
  assert.deepEqual(result.mine, []);
  assert.deepEqual(result.incoming, []);
});

test("sleeping clients cannot extend review or earn points for unconfirmed requests", () => {
  const state = playing();
  actSecretMission(state, "p0", claim(state, 0, "p2"), start + 1000);
  actSecretMission(state, "p1", claim(state, 1, "p2"), start + 899_999);
  assert.equal(tickSecretMission(state, start + 899_999), false);
  const asleep = structuredClone(state);
  assert.equal(tickSecretMission(state, start + 950_000), true);
  assert.equal(state.stage, "confirm");
  assert.equal(state.endsAt, start + 1_020_000);
  actSecretMission(state, "p2", confirm(state, "p0", 0), start + 1_019_999);
  assert.throws(() => actSecretMission(state, "p2", confirm(state, "p1", 1), start + 1_020_000), {
    code: "CONFLICT",
  });
  assert.equal(tickSecretMission(state, start + 1_020_000), true);
  assert.equal(tickSecretMission(state, start + 1_020_001), false);
  const result = secretMissionView(state, "p1", start + 1_030_000);
  assert.equal(result.mine[1]!.decision, null);
  assert.equal(result.timeline.length, 1);
  assert.deepEqual(
    result.standings.map((p) => p.score),
    [1, 0, 0, 0],
  );
  assert.equal(tickSecretMission(asleep, start + 1_200_000), true);
  assert.equal(asleep.stage, "result");
  assert.deepEqual(secretMissionView(asleep, null, start + 1_200_000).timeline, []);
});

test("empty reviews finish with a tied zero and interrupted games do not declare winners", () => {
  const empty = playing();
  beginMissionReview(empty, start + 1);
  assert.equal(empty.stage, "result");
  assert.deepEqual(
    secretMissionView(empty, null, start + 1).standings.map((p) => p.rank),
    [1, 1, 1, 1],
  );
  for (const review of [true, false]) {
    const state = playing();
    actSecretMission(state, "p1", claim(state, 1, "p3"), start + 1);
    actSecretMission(state, "p1", claim(state, 2, "p0"), start + 2);
    if (review) {
      beginMissionReview(state, start + 3);
      actSecretMission(state, "p3", confirm(state, "p1", 1), start + 4);
    }
    abortSecretMission(state, start + 5);
    const result = secretMissionView(state, "p1", start + 6);
    assert.equal(result.interrupted, true);
    assert.deepEqual(result.timeline, []);
    assert.deepEqual(result.standings, []);
  }
});
