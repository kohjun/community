import { appRequest } from "./api-client";

type Access = { ticket: string; url: string; runId: string };

export function connectRace(
  roomId: string,
  host: boolean,
  runId: string,
  onCar: (packet: unknown, now: number) => void,
) {
  const controller = new AbortController();
  let socket: WebSocket | undefined;
  let ready = false;
  let retries = 0;
  let timeout: number | undefined;
  let lastSent = -Infinity;
  let closed = false;

  function retry() {
    if (closed) return;
    clearTimeout(timeout);
    timeout = window.setTimeout(open, Math.min(4000, 350 * 2 ** retries++));
  }
  async function open() {
    try {
      const access = await appRequest<Access>(
        `/api/games/${roomId}/racing${host ? "?host=1" : ""}`,
        "POST",
        undefined,
        controller.signal,
        4500,
      );
      if (closed || access.runId !== runId) return;
      const ws = new WebSocket(access.url);
      socket = ws;
      timeout = window.setTimeout(() => ws.close(), 4500);
      ws.onopen = () => ws.send(JSON.stringify({ type: "race", ticket: access.ticket }));
      ws.onmessage = ({ data }) => {
        if (closed || typeof data !== "string") return;
        let packet;
        try {
          packet = JSON.parse(data);
        } catch {
          return;
        }
        if (packet?.type === "ready" && packet.runId === runId) {
          clearTimeout(timeout);
          ready = true;
          lastSent = -Infinity;
          retries = 0;
        } else if (ready) onCar(packet, performance.now());
      };
      ws.onclose = (event) => {
        ready = false;
        clearTimeout(timeout);
        // Superseded tab or incompatible steering history: retrying can't restore ownership.
        if (event.code !== 4004 && event.code !== 4000) retry();
      };
    } catch {
      retry();
    }
  }
  void open();
  return {
    send(inputs: string, now: number, finish = false) {
      if (!ready || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 4096) return;
      if (!finish && now - lastSent < (inputs.length ? 120 : 800)) return;
      lastSent = now;
      socket.send(JSON.stringify({ type: "drive", inputs }));
    },
    close() {
      closed = true;
      controller.abort();
      clearTimeout(timeout);
      socket?.close();
    },
  };
}
