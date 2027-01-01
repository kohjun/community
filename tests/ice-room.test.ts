import assert from "node:assert/strict";
import { test } from "node:test";
import { createGameRoomSchema } from "../src/domain/game-room";
import { ICE_TICKS } from "../src/domain/ice-brawl";
import {
  finishIceBrawl,
  newIceBrawl,
  startIceBrawl,
  iceBrawlView,
} from "../src/server/ice-brawl-game";

function start() {
  const room = newIceBrawl();
  startIceBrawl(
    room,
    ["A", "B", "C", "D"].map((id) => ({ id, nickname: "player-" + id })),
    1000,
  );
  const scores = room.roster
    .map(({ id }, i) => ({ id, score: i === 3 ? 1 : 2, falls: i === 2 ? 3 : 1 }))
    .reverse();
  return { room, scores };
}

test("ice matches require 2 to 12 players and a shared countdown", () => {
  for (const capacity of [1, 2, 12, 13])
    assert.equal(
      createGameRoomSchema.safeParse({
        title: "빙판 대난투",
        gameType: "ice-brawl",
        capacity,
        minPlayers: 2,
      }).success,
      capacity === 2 || capacity === 12,
    );
  const { room } = start();
  assert.equal(room.startsAt, 6000);
  assert.equal(room.endsAt, 126000);
});

test("the last server frame settles exactly once, in player ID order for ties", async () => {
  const { room, scores } = start();
  const final = async () => ({ tick: ICE_TICKS, scores, participants: 4 });
  assert.equal(await finishIceBrawl(room, 125999, final), false);
  assert.equal(
    await finishIceBrawl(room, 126000, async () => ({
      tick: ICE_TICKS - 1,
      scores,
      participants: 4,
    })),
    false,
  );
  assert.equal(await finishIceBrawl(room, 126100, final), true);
  assert.deepEqual(
    iceBrawlView(room, 126100).standings.map((p) => [p.id, p.rank]),
    [
      ["A", 1],
      ["B", 1],
      ["C", 3],
      ["D", 4],
    ],
  );
  assert.equal(await finishIceBrawl(room, 140000), false);
  assert.ok(!room.interrupted);
});

test("a missing score record or solo connection never awards a winner", async () => {
  for (const participants of [0, 1, 4]) {
    const { room, scores } = start();
    assert.ok(
      await finishIceBrawl(room, 133000, async () =>
        participants
          ? { tick: ICE_TICKS, scores: participants === 4 ? scores.slice(1) : scores, participants }
          : null,
      ),
    );
    assert.ok(room.interrupted);
  }
});
