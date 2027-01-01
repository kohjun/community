import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DrawingGameStage } from "../src/components/drawing-game-stage";
import type { GameRoomView } from "../src/domain/game-room";
import {
  actDrawing,
  drawingView,
  newDrawing,
  startDrawing,
  tickDrawing,
} from "../src/server/drawing-game";

function fixture(scored: boolean) {
  const game = newDrawing({ mode: "live", seconds: 45, sets: 1, choices: 3, hints: 2, scored });
  startDrawing(
    game,
    [
      { id: "a", nickname: "여름" },
      { id: "b", nickname: "겨울" },
    ],
    0,
  );
  const artist = game.chains[0]!.finalPainter;
  const guesser = game.chains[1]!.finalPainter;
  game.wordDeck = ["야자수", "고양이", "비행기", "비누", "구급차", "기린"];
  function html(id: string, now: number) {
    const room = {
      id: "test",
      viewer: { id },
      phase: "playing",
      isHost: false,
      drawing: drawingView(game, id, now),
    } as GameRoomView;
    return renderToStaticMarkup(
      createElement(DrawingGameStage, {
        room,
        busy: false,
        onAction: async () => true,
        onRefresh: () => {},
      }),
    );
  }
  const choose = () =>
    actDrawing(
      game,
      artist,
      {
        action: "drawing-choose",
        runId: game.runId!,
        phaseId: game.phaseId,
        choice: 1,
      },
      1000,
    );
  const guess = (text: string, now: number) =>
    actDrawing(
      game,
      guesser,
      {
        action: "drawing-guess",
        runId: game.runId!,
        phaseId: game.phaseId,
        text,
      },
      now,
    );
  return { game, artist, guesser, html, choose, guess };
}

test("an artist can see choices and tools while a guesser sees only released hints and their own feedback", () => {
  const { artist, guesser, html, choose, guess } = fixture(true);
  const picker = html(artist, 0);
  assert.match(picker, /제시어 선택/);
  assert.match(picker, /10초/);
  assert.match(picker, /야자수.*고양이.*비행기/);
  assert.doesNotMatch(picker, /구급차|<canvas/);
  assert.doesNotMatch(html(guesser, 0), /야자수|고양이|비행기|<canvas|그림 정답 제출/);
  choose();
  assert.match(html(artist, 1000), /고양이.*그림 도구/);
  assert.doesNotMatch(html(guesser, 1000), /고양이|ㄱㅇㅇ|그림 도구/);
  assert.match(html(guesser, 16000), /3글자/);
  assert.match(html(guesser, 31000), /ㄱㅇㅇ/);
  guess("고양", 32000);
  assert.match(html(guesser, 32000), /19회 남음.*한 글자 차이/);
  assert.doesNotMatch(html(artist, 32000), /한 글자 차이/);
  guess("고양이", 33000);
  const judged = html(guesser, 33000);
  assert.match(judged, /제출 마감.*고양이.*정답 인정!/);
  assert.doesNotMatch(judged, /그림 정답 제출/);
});

test("review shows the latest word first, and an unscored game makes no points claims", () => {
  for (const scored of [true, false]) {
    const { game, artist, guesser, html, choose, guess } = fixture(scored);
    choose();
    if (!scored) {
      assert.doesNotMatch(html(artist, 1000), /[12]점/);
      assert.doesNotMatch(html(guesser, 1000), /[12]점/);
    }
    guess("고양이", 2000);
    tickDrawing(game, 12000);
    const review = html(guesser, 12000);
    if (scored) assert.match(review, /\+2점.*\+1점/);
    else assert.doesNotMatch(review, /[12]점/);
    tickDrawing(game, 92000);
    assert.equal(game.stage, "review");
    assert.match(html(guesser, 92000), /비누.*앞선 그림.*고양이/);
  }
});
