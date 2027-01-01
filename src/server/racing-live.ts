import { createHmac, timingSafeEqual } from "node:crypto";
import type { WebSocket } from "ws";
import { z } from "zod";
import {
  drive,
  makeCourse,
  MAX_STEPS,
  newDriver,
  STEP_MS,
  type Driver,
  type Steering,
} from "../domain/racing-engine";

const ticketSchema = z.strictObject({
  roomId: z.uuid(),
  member: z.string().min(1).max(40),
  runId: z.uuid(),
  seed: z.number().int().min(1).max(0x7fffffff),
  startsAt: z.number().int(),
  expiresAt: z.number().int(),
});
type RaceTicket = z.infer<typeof ticketSchema>;
const frameSchema = z.strictObject({
  type: z.literal("drive"),
  inputs: z
    .string()
    .max(MAX_STEPS)
    .regex(/^[012]*$/),
});

function signature(body: string, key: string) {
  if (key.length < 32) throw new Error("Race signing is not configured.");
  return createHmac("sha256", key)
    .update("sliper:game-racing:" + body)
    .digest("base64url");
}

export function issueRaceTicket(data: RaceTicket, key: string) {
  const body = Buffer.from(JSON.stringify(ticketSchema.parse(data))).toString("base64url");
  return body + "." + signature(body, key);
}

export function verifyRaceTicket(token: unknown, key: string, now = Date.now()): RaceTicket | null {
  try {
    if (typeof token !== "string" || token.length > 2048) return null;
    const [body, sig, extra] = token.split(".");
    if (!body || !sig || extra !== undefined || !/^[\w-]{43}$/.test(sig)) return null;
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(signature(body, key)))) return null;
    const ticket = ticketSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString()));
    if (
      ticket.expiresAt <= now ||
      ticket.expiresAt > now + 90_000 ||
      ticket.expiresAt > ticket.startsAt + 75_000
    )
      return null;
    return ticket;
  } catch {
    return null;
  }
}

type Car = {
  socket: WebSocket | null;
  driver: Driver;
  inputs: string;
  received: number[];
  alive: boolean;
};
type Run = {
  ticket: RaceTicket;
  course: ReturnType<typeof makeCourse>;
  cars: Map<string, Car>;
};

function snapshot(id: string, { steps, distance, lane, speed, velocity, turbo, impact }: Driver) {
  return { type: "car", id, steps, distance, lane, speed, velocity, turbo, impact };
}

function send(ws: WebSocket, value: unknown) {
  if (ws.readyState !== ws.OPEN) return;
  if (ws.bufferedAmount > 64 * 1024) {
    ws.close(1013, "Slow race connection");
    return;
  }
  ws.send(JSON.stringify(value));
}

// Only visual positions travel over this channel. The room service independently
// verifies every finish. Keep prefixes until expiry so a reconnect cannot rewrite them.
export function createRaceRelay(key: string, now: () => number, maxConnections: number) {
  const runs = new Map<string, Run>();

  function connect(ws: WebSocket, token: unknown) {
    const ticket = verifyRaceTicket(token, key, now());
    if (!ticket) {
      ws.close(4001, "Invalid race ticket");
      return null;
    }
    const { roomId, runId, member, seed, startsAt, expiresAt } = ticket;
    const id = roomId + ":" + runId;
    const run = runs.get(id) ?? { ticket, course: makeCourse(seed), cars: new Map<string, Car>() };
    if (
      run.ticket.seed !== seed ||
      run.ticket.startsAt !== startsAt ||
      run.ticket.expiresAt !== expiresAt
    ) {
      ws.close(4001, "Race changed");
      return null;
    }
    if (
      (!runs.has(id) && runs.size >= maxConnections) ||
      (!run.cars.has(member) && run.cars.size >= 12)
    ) {
      ws.close(1013, "Race server busy");
      return null;
    }
    runs.set(id, run);
    const car: Car = run.cars.get(member) ?? {
      socket: null,
      driver: newDriver(),
      inputs: "",
      received: [],
      alive: true,
    };
    car.socket?.close(4004, "Driver reconnected");
    car.socket = ws;
    car.alive = true;
    run.cars.set(member, car);
    ws.on("pong", () => {
      if (car.socket === ws) car.alive = true;
    });
    ws.on("close", () => {
      if (car.socket === ws) car.socket = null;
    });
    send(ws, { type: "ready", runId });
    function broadcast() {
      const update = snapshot(member, car.driver);
      for (const other of run.cars.values()) {
        if (other !== car && other.socket) send(other.socket, update);
      }
    }
    for (const [otherId, other] of run.cars) {
      if (other !== car && other.socket?.readyState === ws.OPEN)
        send(ws, snapshot(otherId, other.driver));
    }
    broadcast();

    return (value: unknown) => {
      if (car.socket !== ws || ws.readyState !== ws.OPEN) return;
      const time = now();
      if (time >= expiresAt) return ws.close(4001, "Race expired");
      car.received = car.received.filter((t) => t > time - 1000);
      if (car.received.length >= 15) return ws.close(4008, "Slow down");
      car.received.push(time);
      const frame = frameSchema.safeParse(value);
      if (!frame.success) return ws.close(4000, "Invalid drive");
      const { inputs } = frame.data;
      if (!inputs.startsWith(car.inputs)) return ws.close(4000, "Changed steering history");
      // A later cumulative frame catches up if the client clock was ahead.
      if (inputs.length > Math.max(0, Math.floor((time - startsAt) / STEP_MS))) return;
      for (let i = car.inputs.length; i < inputs.length && car.driver.timeMs === null; i++)
        drive(car.driver, inputs[i] as Steering, run.course);
      car.inputs = inputs;
      broadcast();
    };
  }

  function sweep() {
    const time = now();
    for (const [id, run] of runs) {
      const expired = time >= run.ticket.expiresAt;
      for (const car of run.cars.values()) {
        const ws = car.socket;
        if (!ws || ws.readyState !== ws.OPEN) continue;
        if (expired) ws.close(4001, "Race expired");
        else if (!car.alive) ws.terminate();
        else {
          car.alive = false;
          ws.ping();
        }
      }
      if (expired) runs.delete(id);
    }
  }
  return { connect, sweep };
}
