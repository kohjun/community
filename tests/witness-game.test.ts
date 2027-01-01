import test from "node:test";
import assert from "node:assert/strict";
import { rankWitness } from "../src/domain/witness";
import {
  newWitness,
  startWitness,
  answerWitness,
  tickWitness,
  witnessView,
  createWitnessCases,
} from "../src/server/witness-game";

const roster = [
  { id: "a", nickname: "바다" },
  { id: "b", nickname: "하늘" },
];

test("witness draws three different scenes and nine distinct questions, with exactly four choices each", () => {
  for (let match = 0; match < 100; match++) {
    const cases = createWitnessCases();
    assert.equal(cases.length, 3);
    assert.equal(new Set(cases.map((c) => c.scene.theme)).size, 3);
    const prompts = cases.flatMap((c) => c.questions.map((q) => q.prompt));
    assert.equal(new Set(prompts).size, 9);
    for (const { scene, questions } of cases) {
      assert.notEqual(scene.hat, scene.shirt);
      assert.equal(questions.length, 3);
      for (const { prompt, options, answer } of questions) {
        assert.equal(options.length, 4);
        assert.equal(new Set(options).size, 4);
        assert.ok(options[answer]);
        if (prompt.includes("숫자")) assert.equal(options[answer], String(scene.number));
        if (prompt.includes("수를 기억")) assert.equal(parseInt(options[answer]!), scene.count);
        if (prompt.includes("순서대로"))
          assert.ok(questions.some((q) => q.prompt.includes("손에 든")));
      }
    }
  }
});

test("witness uses absolute boundaries even after a pause, settling only submitted correct answers once", () => {
  const game = newWitness();
  startWitness(game, roster, 1000);
  tickWitness(game, 4000);
  assert.equal(game.stage, "observe");
  assert.equal(game.endsAt, 14000);
  assert.ok(witnessView(game, "a", 13999).scene);
  tickWitness(game, 14000);
  const first = game.cases[0]!.questions[0]!;
  const second = game.cases[0]!.questions[1]!;
  assert.equal(witnessView(game, "a", 14000).scene, null);
  const pick = (id: string, choice: number, at: number) =>
    answerWitness(game, id, { runId: game.runId, turn: game.turn, choice }, at);
  pick("a", first.answer, 14876);
  pick("b", (first.answer + 1) % 4, 14001);
  assert.equal(witnessView(game, "a", 21999).standings[0]!.correct, 0);
  tickWitness(game, 25000);
  assert.equal(game.turn, 2);
  pick("a", (second.answer + 1) % 4, 25001);
  pick("b", second.answer, 25555);
  assert.equal(tickWitness(game, 138999), true);
  assert.equal(game.review.length, 9);
  assert.equal(game.endsAt, 139000);
  assert.equal(tickWitness(game, 139000), true);
  assert.equal(tickWitness(game, 139001), false);
  const result = witnessView(game, "a", 139001);
  assert.equal(result.stage, "result");
  assert.equal(result.interrupted, false);
  assert.deepEqual(result.standings, [
    { ...roster[1], correct: 1, timeMs: 555, rank: 1 },
    { ...roster[0], correct: 1, timeMs: 876, rank: 2 },
  ]);
  assert.deepEqual(
    result.review.map((entry) => entry.correct),
    [1, 1, 0, 0, 0, 0, 0, 0, 0],
  );
  assert.equal(game.cases.length, 0);
  assert.deepEqual(game.submissions, {});
});

test("witness ties share a place, accuracy outranks speed and the input order is preserved", () => {
  const players = [
    [0, 0],
    [2, 801],
    [3, 5300],
    [2, 801],
    [2, 809],
    [0, 0],
  ].map(([correct, timeMs], i) => ({
    id: String(i),
    nickname: "플레이어" + i,
    correct: correct!,
    timeMs: timeMs!,
  }));
  assert.deepEqual(
    rankWitness(players).map((p) => [p.id, p.rank]),
    [
      ["2", 1],
      ["1", 2],
      ["3", 2],
      ["4", 4],
      ["0", 5],
      ["5", 5],
    ],
  );
  assert.equal(players[0]!.correct, 0);
});
