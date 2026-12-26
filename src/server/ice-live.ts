import { createHmac, timingSafeEqual } from "node:crypto";
import type { WebSocket } from "ws";
import { z } from "zod";
import {
  ICE_COUNTDOWN_SECONDS,
  ICE_DURATION_MS,
  ICE_HZ,
  ICE_TICKS,
  type IceInput,
} from "../domain/ice-brawl";
import { createIceWorld, iceFrame, stepIceWorld, type IceWorld } from "../domain/ice-physics";
import type { IceRecord } from "./ice-brawl-game";

const ticketSchema = z.strictObject({
  roomId: z.uuid(),
  runId: z.uuid(),
  member: z.uuid(),
  ids: z.array(z.uuid()).min(2).max(12),
  seed: z.int().positive().max(0x7fffffff),
  startsAt: z.int(),
  expiresAt: z.int(),
});
type Ticket = z.infer<typeof ticketSchema>;
const inputSchema = z.strictObject({
  type: z.literal("move"),
  x: z.number().min(-1).max(1),
  y: z.number().min(-1).max(1),
  dash: z.boolean(),
});

function sign(body: string, key: string) {
  if (key.length < 32) throw new Error("Ice live signing unavailable");
  return createHmac("sha256", key)
    .update("sliper:ice-brawl:" + body)
    .digest("base64url");
}

export function issueIceTicket(ticket: Ticket, key: string) {
  const body = Buffer.from(JSON.stringify(ticketSchema.parse(ticket))).toString("base64url");
  return body + "." + sign(body, key);
}

export function verifyIceTicket(raw: unknown, key: string, now: number) {
  try {
    if (typeof raw !== "string" || raw.length > 2048) return null;
    const [body, sig, extra] = raw.split(".");
    if (!body || !sig || extra !== undefined || !/^[\w-]{43}$/.test(sig)) return null;
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(sign(body, key)))) return null;
    const t = ticketSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString()));
    if (
      t.expiresAt <= now ||
      t.startsAt > now + ICE_COUNTDOWN_SECONDS * 1000 + 1000 ||
      t.expiresAt > t.startsAt + ICE_DURATION_MS ||
      !t.ids.includes(t.member) ||
      new Set(t.ids).size !== t.ids.length
    )
      return null;
    return t;
  } catch {
    return null;
  }
}

export type IceCheckpoint = { world: IceWorld; joined: string[] };
export type IceStore = {
  restore(id: string): Promise<IceCheckpoint | null>;
  save(id: string, checkpoint: IceCheckpoint, record: IceRecord): Promise<void>;
};
type Run = {
  ticket: Ticket;
  world: IceWorld;
  joined: Set<string>;
  sockets: Map<string, WebSocket>;
  inputs: Map<string, IceInput>;
  lastMove: Map<string, number>;
  lastSaved: number;
  lastBroadcast: number;
  saving: boolean;
  lastFalls: number;
};

export function createIceRelay(key: string, now: () => number, limit: number, store?: IceStore) {
  const runs = new Map<string, Run>();
  const pending = new Map<string, Promise<Run>>();

  async function load(ticket: Ticket): Promise<Run> {
    const saved = await store?.restore(ticket.runId);
    const run: Run = {
      ticket,
      world: saved?.world ?? createIceWorld(ticket.ids, ticket.seed),
      joined: new Set(saved?.joined),
      sockets: new Map(),
      inputs: new Map(),
      lastMove: new Map(),
      lastSaved: -ICE_HZ,
      lastBroadcast: -Infinity,
      saving: false,
      lastFalls: -1,
    };
    runs.set(ticket.runId, run);
    return run;
  }

  function persist(run: Run) {
    if (!store || run.saving) return;
    const { world, joined } = run;
    const falls = world.players.reduce((sum, p) => sum + p.falls, 0);
    if (
      world.tick === run.lastSaved ||
      (world.tick !== ICE_TICKS && world.tick - run.lastSaved < ICE_HZ && falls === run.lastFalls)
    )
      return;
    const tick = world.tick;
    run.saving = true;
    void store
      .save(
        run.ticket.runId,
        { world, joined: [...joined] },
        {
          tick,
          participants: joined.size,
          scores: world.players.map(({ id, score, falls }) => ({ id, score, falls })),
        },
      )
      .then(() => {
        run.lastSaved = tick;
        run.lastFalls = falls;
      })
      .catch(() => {
        // Keep the active match in memory and retry on the next broadcast.
      })
      .finally(() => {
        run.saving = false;
      });
  }

  function tick() {
    const time = now();
    for (const [id, run] of runs) {
      const { world, ticket, inputs, sockets } = run;
      if (time > ticket.expiresAt + 6000) {
        for (const socket of sockets.values()) socket.close(1000, "Match complete");
        runs.delete(id);
        continue;
      }
      // Never count points in a room with just one device. An interrupted socket
      // stops steering after 350ms and can reclaim its own player on reconnect.
      const target = Math.min(ICE_TICKS, Math.floor(((time - ticket.startsAt) * ICE_HZ) / 1000));
      if (run.joined.size >= 2) {
        for (const [id, last] of run.lastMove) if (time - last > 350) inputs.delete(id);
        while (world.tick < target) {
          stepIceWorld(world, inputs);
          for (const input of inputs.values()) input.dash = false;
        }
      }
      if (time - run.lastBroadcast < (target < 0 || world.tick === ICE_TICKS ? 150 : 48)) continue;
      run.lastBroadcast = time;
      persist(run);
      if (!sockets.size) continue;
      const msg = JSON.stringify({
        type: "ice",
        runId: id,
        elapsed: time - ticket.startsAt,
        online: sockets.size,
        frame: iceFrame(world),
      });
      for (const socket of sockets.values()) {
        if (socket.readyState !== socket.OPEN) continue;
        if (socket.bufferedAmount > 128 * 1024) socket.close(1013, "Slow connection");
        else if (socket.bufferedAmount < 32 * 1024) socket.send(msg);
      }
    }
  }

  async function connect(ws: WebSocket, raw: unknown) {
    const t = verifyIceTicket(raw, key, now());
    if (!t) {
      ws.close(4001, "Invalid ice ticket");
      return null;
    }
    const { runId, member } = t;
    if (!runs.has(runId) && !pending.has(runId)) {
      if (runs.size + pending.size >= limit) {
        ws.close(1013, "Game server busy");
        return null;
      }
      pending.set(
        runId,
        load(t).finally(() => {
          pending.delete(runId);
        }),
      );
    }
    const run = runs.get(runId) ?? (await pending.get(runId)!);
    if (ws.readyState !== ws.OPEN) return null;
    const a = run.ticket;
    if (
      a.roomId !== t.roomId ||
      a.seed !== t.seed ||
      a.startsAt !== t.startsAt ||
      a.expiresAt !== t.expiresAt ||
      a.ids.join() !== t.ids.join()
    ) {
      ws.close(4001, "Match changed");
      return null;
    }
    run.sockets.get(member)?.close(4004, "Player reconnected");
    run.sockets.set(member, ws);
    run.joined.add(member);
    run.inputs.delete(member);
    run.lastBroadcast = -Infinity;
    ws.on("close", () => {
      if (run.sockets.get(member) !== ws) return;
      run.sockets.delete(member);
      run.inputs.delete(member);
      run.lastMove.delete(member);
    });
    let count = 0,
      window = now();
    return (value: unknown) => {
      if (run.sockets.get(member) !== ws) return;
      const time = now();
      if (time - window >= 1000) {
        count = 0;
        window = time;
      }
      if (++count > 50) return ws.close(4008, "Slow down");
      const input = inputSchema.safeParse(value);
      if (!input.success) return ws.close(4000, "Invalid input");
      if (time < t.startsAt || time >= t.expiresAt || run.joined.size < 2) return;
      const { x, y, dash } = input.data;
      run.inputs.set(member, { x, y, dash: dash || !!run.inputs.get(member)?.dash });
      run.lastMove.set(member, time);
    };
  }
  return { connect, tick };
}
