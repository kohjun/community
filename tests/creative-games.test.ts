import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  newDrawing,
  startDrawing,
  actDrawing,
  tickDrawing,
  drawingView,
  controlDrawing,
} from "../src/server/drawing-game";
import {
  newClue,
  prepareClue,
  startClue,
  answerClue,
  tickClue,
  clueView,
} from "../src/server/clue-game";
import {
  DRAWING_CHOICE_SECONDS,
  DRAWING_GUESS_LIMIT,
  drawingPlayMinutes,
  drawingSettingsFrom,
  normalizeDrawingAnswer,
  straightLineMetres,
  type DrawingState,
  type ClueQuestion,
} from "../src/domain/creative-games";
import { DRAWING_WORDS } from "../src/server/drawing-words";
const roster = (count = 4) =>
  Array.from({ length: count }, (_, i) => ({ id: randomUUID(), nickname: `참가자${i}` }));
const at = 1800000000000;
function drawing(mode: "mix" | "live" | "relay" = "mix", n = 4) {
  const s = newDrawing({ mode, sets: 1, seconds: 45, scored: true });
  startDrawing(s, roster(n), at);
  return s;
}
function action(s: DrawingState, id: string, a: Record<string, unknown>, now = at) {
  actDrawing(
    s,
    id,
    { runId: s.runId!, phaseId: s.phaseId, ...a } as Parameters<typeof actDrawing>[2],
    now,
  );
}
function finishPreparation(s: DrawingState) {
  for (const p of s.roster)
    action(s, p.id, { action: "drawing-text", text: `시작 문장 ${p.nickname}` });
  for (const p of s.roster) action(s, p.id, { action: "drawing-image", assetId: randomUUID() });
  for (const p of s.roster) action(s, p.id, { action: "drawing-text", text: `해석 ${p.nickname}` });
}
test("drawing roles are four distinct people, with everyone taking each role exactly once", () => {
  for (const n of [4, 8, 12]) {
    const s = drawing("mix", n);
    for (const c of s.chains)
      assert.equal(new Set([c.author, c.painter, c.interpreter, c.finalPainter]).size, 4);
    for (const key of ["author", "painter", "interpreter", "finalPainter"] as const)
      assert.equal(new Set(s.chains.map((c) => c[key])).size, n);
  }
});
test("a mixing round cannot start below four people", () => assert.throws(() => drawing("mix", 3)));
test("private drawing projections do not leak another prompt or hidden chains", () => {
  const s = drawing();
  action(s, s.roster[0]!.id, { action: "drawing-text", text: "비밀 원문" });
  const v = drawingView(s, s.roster[1]!.id, at);
  assert.ok(!JSON.stringify(v).includes("비밀 원문"));
  assert.equal(v.revealed.length, 0);
  assert.equal(v.guesses.length, 0);
});
test("mixed game uses the final interpretation, not the starting prompt; artist and interpreter cannot guess", () => {
  const s = drawing();
  finishPreparation(s);
  const c = s.chains[0]!;
  assert.equal(s.stage, "live");
  for (const id of [c.interpreter, c.finalPainter])
    assert.throws(() => action(s, id, { action: "drawing-guess", text: c.interpretation }));
  action(s, c.author, { action: "drawing-guess", text: c.prompt });
  assert.equal(s.stage, "live");
  action(s, c.author, { action: "drawing-guess", text: c.interpretation }, at + 1100);
  assert.equal(s.stage, "judging");
  tickDrawing(s, at + 11100);
  assert.equal(s.stage, "review");
  assert.equal(s.roster.find((p) => p.id === c.author)!.score, 2);
  assert.equal(s.roster.find((p) => p.id === c.finalPainter)!.score, 1);
  tickDrawing(s, at + 11100);
  assert.equal(s.roster.find((p) => p.id === c.author)!.score, 2);
});
test("an earlier synonym can be accepted by the writer after an exact later answer", () => {
  const s = drawing();
  finishPreparation(s);
  const c = s.chains[0]!;
  action(s, c.author, { action: "drawing-guess", text: "뜻이 같은 표현" }, at);
  action(s, c.painter, { action: "drawing-guess", text: c.interpretation }, at + 100);
  action(s, c.interpreter, { action: "drawing-judge", guessId: s.guesses[0]!.id }, at + 200);
  tickDrawing(s, at + 10100);
  assert.equal(c.winner, c.author);
});
test("stale run, stale phase, paused input, duplicate sentences and non-writer judgment are rejected", () => {
  const s = drawing();
  const id = s.roster[0]!.id;
  const phase = s.phaseId;
  action(s, id, { action: "drawing-text", text: "문장" });
  assert.throws(() => action(s, id, { action: "drawing-text", text: "또 문장" }));
  assert.throws(() =>
    actDrawing(
      s,
      id,
      { action: "drawing-text", runId: randomUUID(), phaseId: phase, text: "문장" },
      at,
    ),
  );
  controlDrawing(s, "pause", at);
  assert.throws(() => action(s, s.roster[1]!.id, { action: "drawing-text", text: "문장" }));
  assert.equal(tickDrawing(s, at + 999999), false);
  controlDrawing(s, "resume", at + 1000);
  assert.equal(s.endsAt, at + 31000);
});
test("timeouts supply starting prompts and skip chains with missing material", () => {
  const s = drawing();
  tickDrawing(s, at + 30000);
  assert.equal(s.stage, "draw");
  assert.ok(s.chains.every((c) => c.prompt));
  tickDrawing(s, at + 75000);
  assert.equal(s.stage, "interpret");
  tickDrawing(s, at + 105000);
  assert.equal(s.stage, "review");
  assert.ok(s.chains.every((c) => c.skipped));
});
test("relay mode has no live guessing, refuses self-votes, and finishes after everyone votes", () => {
  const s = drawing("relay");
  finishPreparation(s);
  assert.equal(s.stage, "gallery");
  for (let i = 0; i < 4; i++) controlDrawing(s, "next", at);
  assert.equal(s.stage, "voting");
  for (const p of s.roster) {
    const own = s.chains.find((c) => c.author === p.id)!;
    assert.throws(() => action(s, p.id, { action: "drawing-vote", chainId: own.id }));
    action(s, p.id, {
      action: "drawing-vote",
      chainId: s.chains.find((c) => c.author !== p.id)!.id,
    });
  }
  assert.equal(s.stage, "result");
  assert.ok(s.roster.every((p) => p.score === 0));
});
test("live mode supports two players and the artist never submits guesses", () => {
  const s = drawing("live", 2);
  assert.equal(s.stage, "live");
  const view = drawingView(s, s.chains[0]!.finalPainter, at + 44000);
  assert.equal(view.hint, null);
  assert.equal(view.nextHintAt, null);
  assert.ok(view.assignment?.prompt);
  assert.throws(() =>
    action(s, s.chains[0]!.finalPainter, { action: "drawing-guess", text: "정답" }),
  );
});
function liveDrawing(choices = 3, hints = 2, n = 3, sets = 1) {
  const s = newDrawing({ mode: "live", sets, seconds: 45, scored: true, choices, hints });
  startDrawing(s, roster(n), at);
  return s;
}
test("live settings have bounded defaults and only multiple options add time to a live turn", async () => {
  const { createGameRoomSchema, gamePlayerActionSchema } = await import("../src/domain/game-room");
  const base = { gameType: "drawing", title: "그림 맞히기", drawingMode: "live" };
  const settings = drawingSettingsFrom(createGameRoomSchema.parse(base));
  assert.equal(settings.choices, 3);
  assert.equal(settings.hints, 2);
  for (const invalid of [
    { drawingChoices: 0 },
    { drawingChoices: 6 },
    { drawingChoices: 1.2 },
    { drawingHints: -1 },
    { drawingHints: 3 },
  ])
    assert.equal(createGameRoomSchema.safeParse({ ...base, ...invalid }).success, false);
  const choose = { action: "drawing-choose", runId: randomUUID(), phaseId: randomUUID() };
  for (const choice of [-1, 0.5, 5])
    assert.equal(gamePlayerActionSchema.safeParse({ ...choose, choice }).success, false);
  assert.equal(gamePlayerActionSchema.safeParse({ ...choose, choice: 4 }).success, true);
  assert.equal(drawingPlayMinutes("live", 6, 45, 1, 1), 7);
  assert.equal(drawingPlayMinutes("live", 6, 45, 1), 8);
  for (const mode of ["mix", "relay"] as const)
    assert.equal(drawingPlayMinutes(mode, 6, 45, 1, 1), drawingPlayMinutes(mode, 6, 45, 1, 5));
});
test("only the current artist sees and selects a word and drawing starts with a full clock", () => {
  const s = liveDrawing();
  const artist = s.chains[0]!.finalPainter;
  const other = s.chains[1]!.finalPainter;
  const phaseId = s.phaseId;
  const mine = drawingView(s, artist, at);
  assert.equal(mine.stage, "choose");
  assert.equal(mine.artistId, artist);
  assert.equal(mine.assignment, null);
  assert.equal(mine.wordChoices.length, 3);
  assert.equal(mine.endsAt, at + DRAWING_CHOICE_SECONDS * 1000);
  assert.ok(!("wordDeck" in mine));
  for (const viewer of [other, null]) {
    const v = drawingView(s, viewer, at);
    assert.equal(v.artistId, artist);
    assert.deepEqual(v.wordChoices, []);
    assert.equal(v.liveCanvasId, null);
    assert.equal(v.hint, null);
    assert.equal(v.nextHintAt, null);
    assert.equal(v.canGuess, false);
    assert.ok(mine.wordChoices.every((word) => !JSON.stringify(v).includes(word)));
  }
  const choice = { action: "drawing-choose", choice: 2 };
  assert.throws(() => action(s, other, choice));
  assert.throws(() => action(s, artist, { ...choice, choice: 3 }));
  assert.throws(() => action(s, other, { action: "drawing-guess", text: mine.wordChoices[0] }));
  assert.throws(() => action(s, artist, { action: "drawing-image", assetId: randomUUID() }));
  controlDrawing(s, "pause", at + 500);
  assert.throws(() => action(s, artist, choice, at + 1000));
  controlDrawing(s, "resume", at + 2000);
  action(s, artist, choice, at + 3000);
  assert.equal(s.stage, "live");
  assert.equal(s.endsAt, at + 48000);
  assert.notEqual(s.phaseId, phaseId);
  assert.throws(() => action(s, artist, { ...choice, phaseId }, at + 3001));
  const drawing = drawingView(s, artist, at + 3000);
  assert.deepEqual(drawing.wordChoices, []);
  assert.equal(drawing.assignment?.prompt, mine.wordChoices[2]);
  assert.ok(
    mine.wordChoices.every(
      (word) => !JSON.stringify(drawingView(s, other, at + 3000)).includes(word),
    ),
  );
  action(s, other, { action: "drawing-guess", text: mine.wordChoices[2] }, at + 4000);
  tickDrawing(s, at + 14000);
  const review = drawingView(s, other, at + 14000);
  assert.equal(review.revealed[0]!.winner, other);
  assert.equal(review.revealed[0]!.prompt, mine.wordChoices[2]);
  assert.equal(review.roster.find((p) => p.id === other)?.score, 2);
  assert.equal(review.roster.find((p) => p.id === artist)?.score, 1);
  assert.ok(
    mine.wordChoices
      .slice(0, 2)
      .every((word) => !JSON.stringify(review).includes(JSON.stringify(word))),
  );
});
test("timing out chooses the first candidate and never repeats a candidate across a full game", () => {
  assert.ok(DRAWING_WORDS.length >= 180);
  assert.equal(new Set(DRAWING_WORDS).size, DRAWING_WORDS.length);
  assert.ok(DRAWING_WORDS.every((word) => /^[가-힣]{2,}$/.test(word)));
  const s = liveDrawing(5, 2, 12, 3);
  let now = at;
  const seen = new Set<string>();
  for (let turn = 0; turn < 36; turn++) {
    const artist = s.chains[s.index]!.finalPainter;
    const v = drawingView(s, artist, now);
    assert.equal(v.stage, "choose");
    assert.equal(v.wordChoices.length, 5);
    for (const word of v.wordChoices) {
      assert.equal(seen.has(word), false);
      seen.add(word);
    }
    now += 10000;
    assert.equal(tickDrawing(s, now - 1), false);
    assert.equal(tickDrawing(s, now), true);
    assert.equal(drawingView(s, artist, now).assignment?.prompt, v.wordChoices[0]);
    assert.equal(s.endsAt, now + 45000);
    now += 70000;
    tickDrawing(s, now);
  }
  assert.equal(s.stage, "result");
  assert.equal(s.history.length, 36);
  assert.equal(seen.size, 180);
});
test("a host can advance selection and live settings never change mixed or relay turns", () => {
  const s = liveDrawing();
  const artist = s.chains[0]!.finalPainter;
  const first = drawingView(s, artist, at).wordChoices[0];
  controlDrawing(s, "next", at + 2000);
  assert.equal(s.endsAt, at + 47000);
  assert.equal(drawingView(s, artist, at + 2000).assignment?.prompt, first);
  for (const mode of ["mix", "relay"] as const) {
    const other = newDrawing({ mode, sets: 1, seconds: 45, scored: true, choices: 3, hints: 2 });
    startDrawing(other, roster(), at);
    finishPreparation(other);
    const v = drawingView(other, other.chains[0]!.author, at + 35000);
    assert.equal(v.stage, mode === "mix" ? "live" : "gallery");
    assert.deepEqual(v.wordChoices, []);
    assert.equal(v.hint, null);
    assert.equal(v.nextHintAt, null);
    assert.throws(() =>
      action(other, other.chains[0]!.finalPainter, { action: "drawing-choose", choice: 1 }),
    );
  }
});
test("resuming a saved live game keeps the words that were already assigned", () => {
  const s = drawing("live", 2);
  delete s.wordDeck;
  const next = s.chains[1]!;
  next.prompt = next.interpretation = "떡볶이를 먹는 펭귄";
  tickDrawing(s, at + 70000);
  const v = drawingView(s, next.finalPainter, at + 71000);
  assert.equal(v.stage, "live");
  assert.equal(v.assignment?.prompt, next.prompt);
  assert.equal(v.nextHintAt, null);
});
test("length and Korean initials unlock by elapsed drawing time and freeze during pauses", () => {
  const s = liveDrawing(1, 2);
  const c = s.chains[0]!;
  c.prompt = c.interpretation = "떡볶이";
  const view = (elapsed: number) => drawingView(s, s.chains[1]!.finalPainter, at + elapsed);
  assert.equal(s.stage, "live");
  assert.equal(view(14999).hint, null);
  assert.equal(view(14999).nextHintAt, at + 15000);
  assert.deepEqual(view(15000).hint, { length: 3, initials: null });
  assert.equal(view(15000).nextHintAt, at + 30000);
  controlDrawing(s, "pause", at + 20000);
  assert.deepEqual(view(50000).hint, { length: 3, initials: null });
  assert.equal(view(50000).nextHintAt, null);
  controlDrawing(s, "resume", at + 50000);
  assert.equal(view(59999).nextHintAt, at + 60000);
  assert.deepEqual(view(60000).hint, { length: 3, initials: "ㄸㅂㅇ" });
  assert.equal(view(60000).nextHintAt, null);
  s.settings.hints = 1;
  assert.deepEqual(view(60000).hint, { length: 3, initials: null });
  assert.equal(view(60000).nextHintAt, null);
  s.settings.hints = 0;
  assert.equal(view(60000).hint, null);
  assert.equal(view(60000).nextHintAt, null);
});
test("one-letter feedback is private and never marks an answer correct", () => {
  const s = liveDrawing(1);
  const artist = s.chains[0]!.finalPainter;
  const player = s.chains[1]!.finalPainter;
  s.chains[0]!.prompt = s.chains[0]!.interpretation = "고양이";
  for (const [i, text] of ["고, 얌이!", "고앙양이", "고이", "고양", "강아지", "고이양"].entries())
    action(s, player, { action: "drawing-guess", text }, at + i * 1000);
  const view = (id: string) => drawingView(s, id, at + 5500);
  assert.deepEqual(
    view(player).guesses.map((g) => !!g.near),
    [true, true, true, true, false, false],
  );
  assert.ok(view(artist).guesses.every((g) => !("near" in g) && !g.accepted));
  assert.deepEqual(view(s.chains[2]!.finalPainter).guesses, []);
  assert.equal(s.stage, "live");
  s.settings.hints = 0;
  assert.ok(view(player).guesses.every((g) => !("near" in g)));
  for (let i = s.guesses.length; i < DRAWING_GUESS_LIMIT; i++)
    action(s, player, { action: "drawing-guess", text: "오답" }, at + i * 1000);
  assert.throws(() => action(s, player, { action: "drawing-guess", text: "고양이" }, at + 22000));
});
test("text matching normalizes spacing and punctuation without inventing semantic matching", () => {
  assert.equal(normalizeDrawingAnswer("치킨, 든 오리!"), normalizeDrawingAnswer("치킨든오리"));
  assert.notEqual(
    normalizeDrawingAnswer("치킨을 든 오리"),
    normalizeDrawingAnswer("치킨 먹는 오리"),
  );
});
function clue(mode: "photo" | "zoom" | "quiz" | "member" = "photo") {
  const s = newClue({ mode, source: "host", rounds: 1, seconds: 60 }),
    people = roster();
  const q: ClueQuestion = {
    id: randomUUID(),
    assetId: randomUUID(),
    basicAsset: null,
    media: mode === "quiz" ? "audio" : "photo",
    authorId: null,
    label: "장소",
    story: "사진 이야기",
    point: mode === "quiz" ? null : { latitude: 37.5, longitude: 127 },
    choices: mode === "quiz" ? ["보기1", "보기2", "보기3", "보기4"] : null,
    correctChoice: mode === "quiz" ? 2 : null,
    credit: null,
  };
  if (mode === "member")
    for (const p of people) prepareClue(s, { ...q, id: randomUUID() }, p.id, false);
  else prepareClue(s, q, randomUUID(), true);
  startClue(s, people, at);
  return s;
}
test("clue projections keep answers, locations, owner and question labels private before reveal", () => {
  const s = clue();
  const v = clueView(s, s.roster[0]!.id, at);
  assert.equal(v.question?.assetId, s.deck[0]!.assetId);
  assert.ok(!JSON.stringify(v).includes('"latitude"'));
  assert.ok(!("deck" in v));
  assert.ok(!("authorId" in v.question!));
  assert.ok(!("label" in v.question!));
});
test("nearest players tied to a metre each receive one point; missing answers get no points", () => {
  const s = clue();
  for (const p of s.roster.slice(0, 2))
    answerClue(s, p.id, s.runId!, s.phaseId, { point: { latitude: 37.5, longitude: 127 } }, at);
  tickClue(s, at + 60000);
  assert.equal(s.stage, "review");
  assert.deepEqual(
    s.roster.map((p) => p.score),
    [1, 1, 0, 0],
  );
  assert.equal(s.results[0]!.answers.length, 2);
  tickClue(s, at + 75000);
  assert.equal(s.stage, "result");
  assert.deepEqual(
    s.roster.map((p) => p.score),
    [1, 1, 0, 0],
  );
});
test("member photo author is excluded and location and owner points are independent", () => {
  const s = clue("member");
  const q = s.deck[0]!,
    owner = q.authorId!;
  assert.throws(() =>
    answerClue(s, owner, s.runId!, s.phaseId, { point: q.point!, authorId: owner }, at),
  );
  const eligible = s.roster.filter((p) => p.id !== owner);
  for (const [i, p] of eligible.entries())
    answerClue(
      s,
      p.id,
      s.runId!,
      s.phaseId,
      { point: i === 0 ? q.point! : { latitude: 36, longitude: 126 }, authorId: owner },
      at,
    );
  assert.equal(s.stage, "review");
  assert.equal(s.results[0]!.answers.find((a) => a.playerId === eligible[0]!.id)!.points, 2);
  assert.equal(s.results[0]!.answers.find((a) => a.playerId === eligible[1]!.id)!.points, 1);
  assert.equal(s.roster.find((p) => p.id === owner)!.score, 0);
  assert.equal(s.deck.length, s.roster.length);
});
test("choice quizzes award every correct answer rather than only the fastest", () => {
  const s = clue("quiz");
  for (const [i, p] of s.roster.entries())
    answerClue(
      s,
      p.id,
      s.runId!,
      s.phaseId,
      { choice: i % 2 === 0 ? s.deck[0]!.correctChoice! : (s.deck[0]!.correctChoice! + 1) % 4 },
      at,
    );
  assert.equal(s.stage, "review");
  assert.deepEqual(
    s.roster.map((p) => p.score),
    [1, 0, 1, 0],
  );
});
test("clue submissions are immutable and stale phase IDs are rejected", () => {
  const s = clue();
  const p = s.roster[0]!;
  answerClue(s, p.id, s.runId!, s.phaseId, { point: { latitude: 37, longitude: 127 } }, at);
  assert.throws(() =>
    answerClue(s, p.id, s.runId!, s.phaseId, { point: { latitude: 38, longitude: 127 } }, at),
  );
  assert.throws(() =>
    answerClue(
      s,
      s.roster[1]!.id,
      s.runId!,
      randomUUID(),
      { point: { latitude: 37, longitude: 127 } },
      at,
    ),
  );
});
test("great-circle distance handles identical, nearby, and antipodal points", () => {
  assert.equal(straightLineMetres({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 }), 0);
  assert.equal(
    straightLineMetres({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }),
    111195,
  );
  assert.ok(
    Number.isFinite(
      straightLineMetres({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 180 }),
    ),
  );
});

test("basic clue room limits match the street-view bank, while host-authored quizzes can contain twenty questions", async () => {
  const { createGameRoomSchema, gameHostActionSchema } = await import("../src/domain/game-room");
  const { CLUE_STREET_BANK } = await import("../src/server/clue-bank");
  assert.ok(CLUE_STREET_BANK.length >= 20);
  assert.ok(CLUE_STREET_BANK.every((q) => q.media === "street" && q.street?.panoId && q.point));
  const base = {
    gameType: "clue",
    title: "문제 개수 검사",
    clueMode: "quiz",
    clueRounds: 21,
  };
  assert.equal(createGameRoomSchema.safeParse(base).success, false);
  assert.equal(createGameRoomSchema.safeParse({ ...base, clueRounds: 20 }).success, true);
  assert.equal(
    createGameRoomSchema.safeParse({ ...base, clueMode: "photo", clueRounds: 20 }).success,
    true,
  );
  assert.equal(
    createGameRoomSchema.safeParse({ ...base, clueSource: "host", clueRounds: 20 }).success,
    true,
  );
  assert.equal(
    gameHostActionSchema.safeParse({
      action: "settings",
      settingsVersion: "a".repeat(64),
      settings: base,
    }).success,
    false,
  );
});
