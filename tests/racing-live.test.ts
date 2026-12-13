import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { drive, makeCourse, MAX_STEPS, newDriver, STEP_MS } from "../src/domain/racing-engine";
import { issueInkTicket, verifyInkTicket, type InkStore } from "../src/server/game-ink-core";
import { createInkGateway } from "../src/server/game-ink-gateway";
import { issueRaceTicket, verifyRaceTicket } from "../src/server/racing-live";

const key = randomBytes(32).toString("hex");
const origin = "https://sliper.test";
const startsAt = 1_800_000_000_000;
const run = {
  roomId: randomUUID(),
  runId: randomUUID(),
  member: randomUUID(),
  startsAt,
  expiresAt: startsAt + 75000,
  seed: 731,
};

type Message = Record<string, unknown>;
async function gateway(t: TestContext, maxConnections = 128) {
  let now = startsAt - 10_000;
  const store: InkStore = {
    async listen() {
      return async () => {};
    },
    async authority() {
      assert.fail("A race must not look up an ink canvas");
    },
    async events() {
      assert.fail("A race must not read ink");
    },
    async append() {
      assert.fail("A race must not write ink");
    },
  };
  const g = await createInkGateway({ store, key, origin, now: () => now, maxConnections });
  g.server.listen(0, "127.0.0.1");
  await once(g.server, "listening");
  t.after(() => g.close());
  const address = g.server.address();
  assert.ok(address && typeof address !== "string");
  const { port } = address;

  async function open() {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/games`, { origin });
    const messages: Message[] = [];
    ws.on("message", (data) => messages.push(JSON.parse(data.toString())));
    const closed = once(ws, "close").then(([code]) => code);
    await once(ws, "open");
    async function wait(predicate: (frame: Message) => boolean) {
      for (let i = 0; i < 200; i++) {
        const frame = messages.find(predicate);
        if (frame) return frame;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.fail("Missing race frame");
    }
    const send = (value: Message) => ws.send(JSON.stringify(value));
    return { ws, closed, messages, wait, send };
  }
  async function join(ticket = run) {
    const peer = await open();
    peer.send({ type: "race", ticket: issueRaceTicket(ticket, key) });
    assert.deepEqual(await peer.wait((m) => m.type === "ready"), {
      type: "ready",
      runId: ticket.runId,
    });
    return peer;
  }
  return {
    open,
    join,
    setTime: (value: number) => {
      now = value;
    },
  };
}

test("race credentials are bounded to their run and cannot authenticate drawing sockets", async (t) => {
  const token = issueRaceTicket(run, key);
  const ink = issueInkTicket(
    { roomId: run.roomId, member: run.member, phaseId: run.runId, expiresAt: run.expiresAt },
    key,
  );
  assert.deepEqual(verifyRaceTicket(token, key, startsAt), run);
  assert.equal(verifyRaceTicket(token, key, run.expiresAt), null);
  assert.equal(verifyRaceTicket(token + "x", key, startsAt), null);
  assert.equal(verifyRaceTicket(ink, key, startsAt), null);
  assert.equal(verifyInkTicket(token, key, startsAt), null);
  assert.equal(
    verifyRaceTicket(issueRaceTicket({ ...run, expiresAt: run.expiresAt + 1 }, key), key, startsAt),
    null,
  );
  assert.throws(() => issueRaceTicket(run, "short"));
  const { open } = await gateway(t);
  for (const message of [
    { type: "race", ticket: ink },
    { type: "auth", ticket: token },
    { type: "drive", inputs: "0" },
    { type: "race", ticket: token + "." },
  ]) {
    const peer = await open();
    peer.send(message);
    assert.equal(await peer.closed, 4001);
    assert.deepEqual(peer.messages, []);
  }
});

test("real sockets relay only simulated positions to other drivers in the same room and run", async (t) => {
  const g = await gateway(t);
  const first = await g.join();
  const otherRoom = await g.join({ ...run, roomId: randomUUID() });
  const otherRun = await g.join({ ...run, runId: randomUUID() });
  const second = await g.join({ ...run, member: randomUUID() });
  const initial = await second.wait((m) => m.type === "car");
  assert.equal(initial.id, run.member);
  assert.equal(initial.steps, 0);
  first.send({ type: "drive", inputs: "11" });
  first.send({ type: "drive", inputs: "" });
  await second.wait((m) => m.type === "car" && second.messages.length >= 3);
  assert.ok(second.messages.every((m) => !m.steps));

  const inputs = "112200000222";
  g.setTime(startsAt + inputs.length * STEP_MS);
  first.send({ type: "drive", inputs: inputs.slice(0, 5) });
  first.send({ type: "drive", inputs });
  const update = await second.wait((m) => m.steps === inputs.length);
  const driver = newDriver();
  const course = makeCourse(run.seed);
  for (const input of inputs) drive(driver, input as "0" | "1" | "2", course);
  const { steps, distance, lane, speed, velocity, turbo, impact } = driver;
  assert.deepEqual(update, {
    type: "car",
    id: run.member,
    steps,
    distance,
    lane,
    speed,
    velocity,
    turbo,
    impact,
  });
  assert.equal(otherRoom.messages.length, 1);
  assert.equal(otherRun.messages.length, 1);
  assert.ok(!first.messages.some((m) => m.id === run.member));
  const late = await g.join({ ...run, member: randomUUID() });
  assert.deepEqual(await late.wait((m) => m.id === run.member), update);

  const reconnected = await g.join();
  assert.equal(await first.closed, 4004);
  g.setTime(startsAt + 1000);
  reconnected.send({ type: "drive", inputs: inputs + "0" });
  await second.wait((m) => m.steps === inputs.length + 1);
  reconnected.send({ type: "drive", inputs: "0".repeat(14) });
  assert.equal(await reconnected.closed, 4000);

  g.setTime(run.expiresAt);
  second.send({ type: "drive", inputs: "0" });
  assert.equal(await second.closed, 4001);
});

test("the relay rejects client positions, malformed inputs, excessive frames and excess sockets", async (t) => {
  const g = await gateway(t);
  for (const message of [
    { type: "drive", inputs: "1", distance: 1400 },
    { type: "drive", inputs: "03" },
    { type: "drive", inputs: "1".repeat(MAX_STEPS + 1) },
    { type: "ink", inputs: "" },
  ]) {
    const peer = await g.join();
    peer.send(message);
    assert.equal(await peer.closed, 4000);
  }
  const fast = await g.join({ ...run, member: randomUUID() });
  for (let i = 0; i < 16; i++) fast.send({ type: "drive", inputs: "" });
  assert.equal(await fast.closed, 4008);

  const limited = await gateway(t, 1);
  await limited.join();
  const busy = await limited.open();
  assert.equal(await busy.closed, 1013);
});
