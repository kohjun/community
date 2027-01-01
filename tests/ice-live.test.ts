import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { ICE_DURATION_MS, ICE_TICKS, type IceFrame } from "../src/domain/ice-brawl";
import { type InkStore, issueInkTicket, verifyInkTicket } from "../src/server/game-ink-core";
import { createInkGateway } from "../src/server/game-ink-gateway";
import type { IceRecord } from "../src/server/ice-brawl-game";
import {
  issueIceTicket,
  verifyIceTicket,
  type IceCheckpoint,
  type IceStore,
} from "../src/server/ice-live";

const origin = "https://sliper.test";
const key = randomBytes(32).toString("hex");
const startsAt = 1_800_000_000_000;
function round(size = 2) {
  const ids = Array.from({ length: size }, () => randomUUID());
  return {
    roomId: randomUUID(),
    runId: randomUUID(),
    member: ids[0]!,
    ids,
    seed: 1,
    startsAt,
    expiresAt: startsAt + ICE_DURATION_MS,
  };
}

type Update = { type: "ice"; runId: string; elapsed: number; online: number; frame: IceFrame };

function memory() {
  const saves = new Map<string, { checkpoint: IceCheckpoint; record: IceRecord }>();
  const ice: IceStore = {
    async restore(id) {
      return structuredClone(saves.get(id)?.checkpoint ?? null);
    },
    async save(id, checkpoint, record) {
      saves.set(id, structuredClone({ checkpoint, record }));
    },
  };
  return { ice, saves };
}

async function gateway(t: TestContext, storage = memory()) {
  let time = startsAt - 5000;
  const store: InkStore = {
    ice: storage.ice,
    async listen() {
      return async () => {};
    },
    async authority() {
      assert.fail("Unexpected drawing authorization");
    },
    async events() {
      assert.fail("Unexpected drawing read");
    },
    async append() {
      assert.fail("Unexpected drawing write");
    },
  };
  const g = await createInkGateway({ store, key, origin, now: () => time });
  g.server.listen(0, "127.0.0.1");
  await once(g.server, "listening");
  t.after(() => g.close());
  const address = g.server.address();
  assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}/ws/games`;
  async function open(ticket: string) {
    const ws = new WebSocket(url, { origin });
    const messages: Update[] = [];
    ws.on("message", (data) => messages.push(JSON.parse(data.toString())));
    const closed = once(ws, "close").then(([code]) => code as number);
    await once(ws, "open");
    function send(value: unknown) {
      ws.send(JSON.stringify(value));
    }
    send({ type: "ice", ticket });
    async function wait(elapsed: number, online?: number) {
      for (let i = 0; i < 300; i++) {
        const update = messages.find(
          (m) => m.elapsed === elapsed && (online === undefined || m.online === online),
        );
        if (update) return update.frame;
        if (ws.readyState === ws.CLOSED) assert.fail(`Unexpected closure ${await closed}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.fail(`No ice frame at ${elapsed}ms`);
    }
    async function move(x: number, y: number, dash = false) {
      // Let the gateway receive the input before advancing the match clock.
      const received = once(ws, "pong");
      send({ type: "move", x, y, dash });
      ws.ping();
      await received;
    }
    return { closed, messages, wait, send, move };
  }
  async function join(run: ReturnType<typeof round>, seat = 0) {
    const peer = await open(issueIceTicket({ ...run, member: run.ids[seat]! }, key));
    await peer.wait(time - startsAt);
    return peer;
  }
  return {
    open,
    join,
    at: (elapsed: number) => {
      time = startsAt + elapsed;
    },
  };
}

test("ice tickets are specific to the game, member, roster, room, and time window", async (t) => {
  const run = round();
  const ticket = issueIceTicket(run, key);
  const ink = issueInkTicket(
    { roomId: run.roomId, member: run.member, phaseId: run.runId, expiresAt: startsAt + 10000 },
    key,
  );
  assert.deepEqual(verifyIceTicket(ticket, key, startsAt), run);
  assert.equal(verifyIceTicket(ticket, key, run.expiresAt), null);
  assert.equal(verifyInkTicket(ticket, key, startsAt), null);
  assert.throws(() => issueIceTicket(round(1), key));
  assert.throws(() => issueIceTicket(round(13), key));
  const g = await gateway(t);
  await g.join(run);
  for (const bad of [
    ink,
    ticket + ".",
    issueIceTicket({ ...run, member: randomUUID() }, key),
    issueIceTicket({ ...run, ids: [run.member, run.member] }, key),
    issueIceTicket({ ...run, roomId: randomUUID() }, key),
    issueIceTicket({ ...run, ids: [...run.ids].reverse() }, key),
    issueIceTicket({ ...run, expiresAt: run.expiresAt + 1 }, key),
  ]) {
    const peer = await g.open(bad);
    assert.equal(await peer.closed, 4001);
    assert.deepEqual(peer.messages, []);
  }
});

test("two phones see the same knockout, score, and respawn across reconnect and restore", async (t) => {
  const storage = memory();
  const g = await gateway(t, storage);
  const run = round();
  const other = round();
  const a = await g.join(run);
  const b = await g.join(run, 1);
  const isolated = await g.join(other);
  await a.move(-1, 0, true);
  g.at(100);
  const start = await a.wait(100, 2);
  assert.equal(start.players[0]!.x, -5.6);
  assert.equal(start.players[0]!.cooldown, 0);
  for (const elapsed of [400, 700, 1000, 1300, 1600, 1900, 2000]) {
    await a.move(1, 0);
    g.at(elapsed);
    await a.wait(elapsed);
  }
  await a.move(1, 0, true);
  await a.move(0, 0);
  g.at(2300);
  const impact = await b.wait(2300);
  assert.ok(impact.players[0]!.cooldown > 0);
  assert.ok(impact.players[1]!.x > start.players[1]!.x);
  g.at(2700);
  const after = await a.wait(2700);
  assert.deepEqual(await b.wait(2700), after);
  assert.equal(after.players[0]!.score, 1);
  assert.equal(after.players[1]!.falls, 1);
  assert.ok(after.players[1]!.out > 0);
  assert.equal(storage.saves.get(run.runId)?.record.scores[0]?.score, 1);
  const solo = await isolated.wait(2700, 1);
  assert.equal(solo.tick, 0);
  assert.deepEqual(
    solo.players.map((p) => p.id),
    other.ids,
  );
  assert.ok(isolated.messages.every((m) => m.type === "ice" && m.runId === other.runId));
  assert.ok(a.messages.every((m) => m.runId === run.runId));

  const rejoined = await g.join(run);
  assert.equal(await a.closed, 4004);
  assert.deepEqual(await rejoined.wait(2700, 2), after);

  const restarted = await gateway(t, storage);
  restarted.at(2700);
  const peer = await restarted.join(run, 1);
  assert.deepEqual(await peer.wait(2700), after);
  await restarted.join(run);
  restarted.at(4300);
  const respawn = await peer.wait(4300, 2);
  assert.equal(respawn.players[1]!.out, 0);
  assert.ok(respawn.players[1]!.shield > 0);
  assert.equal(respawn.players[0]!.score, 1);
  restarted.at(ICE_DURATION_MS);
  const final = await peer.wait(ICE_DURATION_MS);
  assert.equal(final.tick, ICE_TICKS);
  assert.deepEqual(storage.saves.get(run.runId)?.record, {
    participants: 2,
    tick: ICE_TICKS,
    scores: final.players.map(({ id, falls, score }) => ({ id, falls, score })),
  });
});

test("a full arena broadcasts one identical simulation to all 12 sockets", async (t) => {
  const g = await gateway(t);
  const run = round(12);
  const peers = await Promise.all(run.ids.map((_, i) => g.join(run, i)));
  g.at(0);
  const start = await peers[0]!.wait(0, 12);
  await Promise.all(
    peers.map((peer, i) => {
      const { dx, dy } = start.players[i]!;
      return peer.move(-dy, dx, true);
    }),
  );
  g.at(100);
  const states = await Promise.all(peers.map((peer) => peer.wait(100, 12)));
  for (const state of states) assert.deepEqual(state, states[0]);
  const frame = states[0]!;
  assert.deepEqual(
    frame.players.map((p) => p.id),
    run.ids,
  );
  frame.players.forEach((p, i) => {
    assert.ok(p.dash > 0);
    const { x, y, dx, dy } = start.players[i]!;
    assert.ok((p.y - y) * dx - (p.x - x) * dy > 1);
  });
});

test("clients cannot send their own scores, identity, coordinates, or malformed controls", async (t) => {
  const g = await gateway(t);
  const run = round();
  const input = { type: "move", x: 0, y: 0, dash: false };
  for (const invalid of [
    { ...input, score: 20 },
    { ...input, member: run.ids[1] },
    { ...input, x: -1.01 },
    { ...input, y: "1" },
    { ...input, dash: 1 },
    { type: "drive", inputs: "1" },
  ]) {
    const peer = await g.join(run);
    peer.send(invalid);
    assert.equal(await peer.closed, 4000);
  }
  const fast = await g.join(run);
  for (let i = 0; i < 55; i++) fast.send(input);
  assert.equal(await fast.closed, 4008);
});
