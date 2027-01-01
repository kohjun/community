import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FOLEY_AWARDS,
  FOLEY_CUES,
  FOLEY_FILM_IDS,
  FOLEY_FILMS,
  FOLEY_FILM_MS,
  FOLEY_RATE,
  type FoleyState,
} from "../src/domain/foley";
import { foleyCues } from "../src/domain/foley-cues";
import {
  abortFoley,
  finishFoleyVote,
  foleyView,
  newFoley,
  startFoley,
  startScreening,
  submitFoley,
  tickFoley,
  voteFoley,
} from "../src/server/foley-game";

const start = Date.parse("2026-12-26T01:00:00Z");
const players = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: "p" + i, nickname: "감독" + i }));
function recording(count = 4) {
  const state = newFoley();
  startFoley(state, players(count), start);
  return state;
}
function upload(state: FoleyState, cueId: number, at = start + 5000) {
  const slot = state.slots.find((s) => s.cueId === cueId)!;
  submitFoley(state, slot.playerId, { runId: state.runId, cueId }, at);
}
function voting() {
  const state = recording();
  for (const id of [0, 1, 2]) upload(state, id);
  startScreening(state, start + 10_000);
  tickFoley(state, start + 46_000);
  assert.equal(state.stage, "voting");
  return state;
}

test("all sixteen recording windows fit the 30-second movie in sync without overlapping", () => {
  assert.equal(FOLEY_FILM_MS, 30_000);
  assert.equal(FOLEY_RATE, 16_000);
  assert.equal(FOLEY_CUES.length, 16);
  assert.deepEqual(
    FOLEY_CUES.map((c) => c.at),
    [
      500, 4300, 6200, 9500, 12300, 16350, 19600, 23350, 27450, 1500, 3100, 8350, 11100, 14600,
      18000, 25300,
    ],
  );
  let end = 0;
  for (const cue of [...FOLEY_CUES].sort((a, b) => a.at - b.at)) {
    assert.equal(FOLEY_CUES[cue.id], cue);
    assert.ok(cue.at >= end);
    assert.ok(cue.label && cue.hint);
    assert.ok(cue.duration >= 1000 && cue.duration <= 3000);
    assert.ok(Number.isInteger((cue.duration * FOLEY_RATE) / 1000));
    end = cue.at + cue.duration;
    assert.ok(end <= FOLEY_FILM_MS);
  }
});

test("each of the four films has its own sixteen prompts on the shared recording timeline", () => {
  assert.deepEqual([...FOLEY_FILM_IDS].sort(), ["ghost", "sea", "space", "store"]);
  assert.deepEqual(Object.keys(FOLEY_FILMS).sort(), [...FOLEY_FILM_IDS].sort());
  assert.equal(new Set(FOLEY_FILM_IDS.map((id) => FOLEY_FILMS[id].title)).size, 4);
  for (const id of FOLEY_FILM_IDS) {
    const { title, synopsis, still } = FOLEY_FILMS[id];
    assert.ok(title.trim() && synopsis.trim() && still >= 0 && still < FOLEY_FILM_MS);
    const cues = foleyCues(id);
    assert.equal(cues.length, 16);
    assert.equal(new Set(cues.map((cue) => cue.label)).size, 16);
    for (const [i, cue] of cues.entries()) {
      assert.equal(cue.id, i);
      assert.equal(cue.at, FOLEY_CUES[i]!.at);
      assert.equal(cue.duration, FOLEY_CUES[i]!.duration);
      assert.ok(cue.label.trim() && cue.hint.trim());
    }
    const state = newFoley(id);
    startFoley(state, players(16), start);
    assert.equal(foleyView(state, "p0", start).filmId, id);
    assert.deepEqual(
      state.slots.map((slot) => slot.cueId),
      [...cues].sort((a, b) => a.at - b.at).map((cue) => cue.id),
    );
  }
  for (const { id } of FOLEY_CUES) {
    assert.equal(new Set(FOLEY_FILM_IDS.map((film) => foleyCues(film)[id]!.hint)).size, 4);
  }
});

test("old rooms without a film ID keep the original prompts even mid-round", () => {
  assert.equal(newFoley().filmId, "store");
  assert.deepEqual(foleyCues("store"), FOLEY_CUES);
  const legacy = recording();
  delete legacy.filmId;
  upload(legacy, 0);
  startScreening(legacy, start + 6000);
  const view = foleyView(legacy, "p2", start + 6500);
  assert.equal(view.filmId, "store");
  assert.equal(view.runId, legacy.runId);
  assert.equal(view.slots[0]!.submitted, true);
});

test("4–16 players each get a cue and the nine main roles are divided evenly", () => {
  for (const n of [0, 3, 17]) assert.throws(() => recording(n), { code: "VALIDATION" });
  const same = players(4);
  same[2] = same[0]!;
  assert.throws(() => startFoley(newFoley(), same, start), { code: "VALIDATION" });
  assert.equal(newFoley().audioExpiresAt, 0);
  for (let n = 4; n <= 16; n++) {
    const state = recording(n);
    assert.equal(state.stage, "recording");
    assert.equal(state.endsAt, start + 360_000);
    assert.equal(state.audioExpiresAt, start + 1_800_000);
    assert.deepEqual(state.players, players(n));
    assert.equal(state.slots.length, Math.max(n, 9));
    assert.equal(new Set(state.slots.map((s) => s.cueId)).size, state.slots.length);
    const main = state.slots.filter((s) => s.cueId < 9);
    assert.deepEqual(
      main.map((s) => s.cueId),
      [0, 1, 2, 3, 4, 5, 6, 7, 8],
    );
    assert.ok(state.slots.every((s) => !s.submitted));
    const workload = state.players.map(
      (p) => state.slots.filter((s) => s.playerId === p.id).length,
    );
    assert.ok(Math.min(...workload) >= 1);
    assert.ok(Math.max(...workload) - Math.min(...workload) <= 1);
    assert.throws(() => startFoley(state, players(n), start), { code: "CONFLICT" });
  }
});

test("only the assigned player may submit once in the current run and recording interval", () => {
  const state = recording();
  const slot = state.slots[0]!;
  const { playerId, cueId } = slot;
  const claim = { runId: state.runId, cueId };
  const wrong = state.players.find((p) => p.id !== playerId)!;
  for (const id of ["unknown", wrong.id]) {
    assert.throws(() => submitFoley(state, id, claim, start), { code: "FORBIDDEN" });
  }
  assert.throws(() => submitFoley(state, playerId, { ...claim, cueId: 15 }, start), {
    code: "FORBIDDEN",
  });
  assert.throws(() => submitFoley(state, playerId, { ...claim, runId: newFoley().runId }, start), {
    code: "CONFLICT",
  });
  for (const at of [start - 1, state.endsAt!]) {
    assert.throws(() => submitFoley(state, playerId, claim, at), { code: "CONFLICT" });
  }
  assert.throws(() => startScreening(state, start + 1), { code: "CONFLICT" });
  assert.equal(slot.submitted, false);
  submitFoley(state, playerId, claim, start + 2);
  assert.equal(slot.submitted, true);
  assert.throws(() => submitFoley(state, playerId, claim, start + 3), { code: "CONFLICT" });
  startScreening(state, start + 4);
  assert.throws(() => upload(state, 1), { code: "CONFLICT" });
});

test("the host starts the same screening for everyone with a six-second preload", () => {
  const state = recording(16);
  for (const slot of state.slots) upload(state, slot.cueId);
  assert.equal(state.stage, "recording");
  const screening = start + 20_000;
  startScreening(state, screening);
  const view = foleyView(state, null, screening);
  assert.equal(view.stage, "screening");
  assert.equal(view.startsAt, screening + 6000);
  assert.equal(view.endsAt, screening + 36_000);
  assert.equal(view.audioExpiresAt, start + 1_800_000);
  assert.deepEqual(foleyView(state, "p3", screening), view);
  assert.throws(() => startScreening(state, screening + 1), { code: "CONFLICT" });
  assert.equal(tickFoley(state, screening + 35_999), false);
  assert.throws(
    () => voteFoley(state, "p1", { runId: state.runId, votes: [0, 1, 2, 3] }, screening + 35_999),
    { code: "CONFLICT" },
  );
  assert.equal(tickFoley(state, screening + 36_000), true);
  assert.equal(state.stage, "voting");
  assert.equal(state.startsAt, screening + 36_000);
  assert.equal(state.endsAt, screening + 96_000);
});

test("missed deadlines preserve every phase boundary and empty recordings are interrupted", () => {
  const empty = recording();
  assert.equal(tickFoley(empty, start + 360_000), true);
  assert.equal(empty.stage, "result");
  assert.equal(empty.interrupted, true);
  assert.deepEqual(empty.slots, []);
  const state = recording();
  upload(state, 0);
  const asleep = structuredClone(state);
  assert.equal(tickFoley(state, start + 359_999), false);
  assert.equal(tickFoley(state, start + 360_000), true);
  assert.equal(state.startsAt, start + 366_000);
  assert.equal(state.endsAt, start + 396_000);
  assert.equal(tickFoley(state, start + 400_000), true);
  assert.equal(state.endsAt, start + 456_000);
  assert.equal(tickFoley(state, start + 456_000), true);
  assert.equal(state.stage, "result");
  assert.equal(state.interrupted, false);
  assert.equal(state.startsAt, start + 456_000);
  assert.equal(state.endsAt, null);
  assert.equal(tickFoley(asleep, start + 1_900_000), true);
  assert.deepEqual(asleep, state);
  assert.equal(tickFoley(state, start + 1_900_001), false);
  const result = foleyView(state, null, start + 1_900_001);
  assert.equal(result.audioExpiresAt, start + 1_800_000);
  assert.deepEqual(result.awards, []);
});

test("only complete votes for submitted cues count and no other viewer sees a private ballot", () => {
  const state = voting();
  const now = state.startsAt;
  const mine = state.slots.find((s) => s.cueId === 0)!.playerId;
  const data = { runId: state.runId, votes: [0, 0, 0, 0] };
  for (const votes of [
    [],
    [0, 0, 0],
    [0, 0, 0, 0, 0],
    [3, 0, 0, 0],
    [1.5, 0, 0, 0],
    [-1, 0, 0, 0],
    Array<number>(4),
  ]) {
    assert.throws(() => voteFoley(state, mine, { ...data, votes }, now), { code: "VALIDATION" });
  }
  assert.throws(() => voteFoley(state, mine, { ...data, runId: newFoley().runId }, now), {
    code: "CONFLICT",
  });
  assert.throws(() => voteFoley(state, "visitor", data, now), { code: "FORBIDDEN" });
  assert.throws(() => voteFoley(state, mine, data, now + 60_000), { code: "CONFLICT" });
  assert.equal(voteFoley(state, mine, data, now), true);
  assert.equal(voteFoley(state, mine, data, now + 1), false);
  data.votes[0] = 1;
  assert.throws(() => voteFoley(state, mine, data, now + 2), { code: "CONFLICT" });
  const myView = foleyView(state, mine, now + 3);
  assert.deepEqual(myView.myVotes, [0, 0, 0, 0]);
  myView.myVotes![0] = 2;
  myView.slots[0]!.submitted = false;
  assert.equal(state.ballots[0]!.votes[0], 0);
  assert.equal(state.slots[0]!.submitted, true);
  for (const id of [null, ...state.players.filter((p) => p.id !== mine).map((p) => p.id)]) {
    const publicView = foleyView(state, id, now + 3);
    assert.equal("ballots" in publicView, false);
    assert.equal(publicView.voteCount, 1);
    assert.equal(publicView.myVotes, null);
    assert.deepEqual(publicView.awards, []);
  }
});

test("all votes settle immediately and category ties include only actual winners", () => {
  const state = voting();
  const votes = [
    [0, 1, 2, 2],
    [0, 2, 0, 2],
    [1, 2, 0, 2],
    [1, 2, 2, 2],
  ];
  const now = state.startsAt + 300;
  votes.forEach((row, i) => {
    assert.equal(state.stage, "voting");
    assert.equal(voteFoley(state, "p" + i, { runId: state.runId, votes: row }, now), true);
  });
  assert.equal(state.stage, "result");
  assert.equal(state.endsAt, null);
  assert.equal(voteFoley(state, "p3", { runId: state.runId, votes: votes[3]! }, now + 1), false);
  const result = foleyView(state, null, now + 1);
  assert.equal(result.voteCount, 4);
  assert.equal(result.myVotes, null);
  assert.deepEqual(result.awards, [
    { name: FOLEY_AWARDS[0], cueIds: [0, 1], votes: 2 },
    { name: FOLEY_AWARDS[1], cueIds: [2], votes: 3 },
    { name: FOLEY_AWARDS[2], cueIds: [0, 2], votes: 2 },
    { name: FOLEY_AWARDS[3], cueIds: [2], votes: 4 },
  ]);
});

test("an early count and a timeout both honor actual votes, but stopping clears clips and votes", () => {
  const state = voting();
  const now = state.startsAt + 100;
  voteFoley(state, "p2", { runId: state.runId, votes: [1, 0, 1, 2] }, now);
  const early = structuredClone(state);
  const stopped = structuredClone(state);
  finishFoleyVote(early, now + 1);
  assert.equal(early.stage, "result");
  tickFoley(state, now + 60_000);
  const done = foleyView(state, null, now + 60_000);
  assert.equal(done.voteCount, 1);
  assert.ok(done.awards.every((a) => a.votes === 1));
  assert.deepEqual(foleyView(early, null, now + 60_000).awards, done.awards);
  abortFoley(stopped, now + 2);
  const view = foleyView(stopped, "p2", now + 3);
  assert.equal(view.interrupted, true);
  assert.equal(view.stage, "result");
  assert.deepEqual(view.slots, []);
  assert.deepEqual(view.awards, []);
  assert.equal(view.voteCount, 0);
  assert.equal(view.myVotes, null);
});
