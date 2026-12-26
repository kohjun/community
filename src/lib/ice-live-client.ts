import { ICE_DURATION_MS, ICE_HZ, type IceFrame, type IceInput } from "@/domain/ice-brawl";
import { appRequest } from "./api-client";

type Update = { type: "ice"; runId: string; elapsed: number; online: number; frame: IceFrame };
type Access = { ticket: string; url: string; runId: string };
export type IceConnection = "connecting" | "online" | "retrying" | "replaced";

export function connectIce(
  roomId: string,
  host: boolean,
  runId: string,
  input: () => IceInput,
  update: (packet: Update) => void,
  status: (s: IceConnection) => void,
) {
  const controller = new AbortController();
  let socket: WebSocket | undefined,
    ready = false,
    finished = false,
    attempts = 0,
    received = 0;
  let timeout: number | undefined;
  function retry() {
    if (finished) return;
    status("retrying");
    timeout = window.setTimeout(open, Math.min(3500, 300 * 2 ** attempts++));
  }
  async function open() {
    try {
      const access = await appRequest<Access>(
        `/api/games/${roomId}/ice-brawl${host ? "?host=1" : ""}`,
        "POST",
        undefined,
        controller.signal,
        4500,
      );
      if (finished || access.runId !== runId) return;
      const ws = new WebSocket(access.url);
      socket = ws;
      received = performance.now();
      ws.onopen = () => ws.send(JSON.stringify({ type: "ice", ticket: access.ticket }));
      ws.onmessage = ({ data }) => {
        if (finished || typeof data !== "string") return;
        let packet: Update;
        try {
          packet = JSON.parse(data);
        } catch {
          return;
        }
        if (packet?.type !== "ice" || packet.runId !== runId || !packet.frame) return;
        received = performance.now();
        if (!ready) {
          ready = true;
          attempts = 0;
          status("online");
        }
        update(packet);
        if (packet.elapsed >= ICE_DURATION_MS) {
          finished = true;
          ws.close();
        }
      };
      ws.onclose = (event) => {
        ready = false;
        if (finished) return;
        if (event.code === 4004) status("replaced");
        else retry();
      };
    } catch {
      retry();
    }
  }
  function send() {
    if (!socket || socket.readyState >= WebSocket.CLOSING || finished) return;
    if (performance.now() - received > 4500) {
      socket.close();
      return;
    }
    if (!ready || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 4096) return;
    socket.send(JSON.stringify({ type: "move", ...input() }));
  }
  void open();
  const interval = window.setInterval(send, 50);
  return {
    close() {
      finished = true;
      controller.abort();
      clearInterval(interval);
      clearTimeout(timeout);
      socket?.close();
    },
  };
}

// Interpolate only transforms. Scores and status flags always come from the latest server tick.
export function blendIce(a: IceFrame, b: IceFrame, age: number): IceFrame {
  const gap = b.tick - a.tick;
  if (gap <= 0 || gap > 5) return b;
  const t = Math.min(1, Math.max(0, (age * ICE_HZ) / (1000 * gap)));
  if (t === 1) return b;
  return {
    ...b,
    players: b.players.map((p, i) => {
      const prev = a.players[i];
      if (!prev || prev.id !== p.id || !!prev.out !== !!p.out) return p;
      return { ...p, x: prev.x + (p.x - prev.x) * t, y: prev.y + (p.y - prev.y) * t };
    }),
    items: b.items.map((item) => {
      const prev = a.items.find((v) => v.id === item.id);
      return prev
        ? { ...item, x: prev.x + (item.x - prev.x) * t, y: prev.y + (item.y - prev.y) * t }
        : item;
    }),
  };
}
