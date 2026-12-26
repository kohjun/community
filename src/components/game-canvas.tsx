"use client";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  Circle,
  Eraser,
  Pencil,
  Slash,
  Square,
  Undo2,
  Trash2,
  Wifi,
  LoaderCircle,
} from "lucide-react";
import { appRequest } from "@/lib/api-client";
import {
  INK_PALETTE,
  paintInk,
  replayInk,
  shapePoints,
  type InkCommand,
  type InkEvent,
  type InkPoint,
  type InkShape,
  type InkStroke,
} from "@/domain/game-ink";
import styles from "./creative-games.module.css";

const tools = [
  ["pen", "자유펜", Pencil],
  ["eraser", "지우개", Eraser],
  ["line", "직선", Slash],
  ["rectangle", "사각형", Square],
  ["ellipse", "타원", Circle],
] as const;
type Tool = (typeof tools)[number][0];
type Colour = keyof typeof INK_PALETTE;
type Draft = {
  pointer: number;
  shape: InkShape | null;
  start: InkPoint;
  last: InkPoint;
  command: InkStroke;
};

function Toolbar({
  label,
  target,
  picker,
  children,
}: {
  label: string;
  target: string;
  picker?: string;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const node = bar.current!;
    const buttons = Array.from(node.querySelectorAll("button"));
    const hints = new Map<HTMLButtonElement, HTMLElement>();
    if (
      "interestForElement" in HTMLButtonElement.prototype &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      CSS.supports("position-area", "block-end")
    ) {
      for (const button of buttons) {
        if (!button.title || button.hasAttribute("aria-expanded")) continue;
        const hint = document.createElement("div");
        hint.id = `${id}-hint-${hints.size}`;
        hint.popover = "hint";
        hint.className = styles.toolHint!;
        hint.textContent = button.title;
        button.setAttribute("interestfor", hint.id);
        button.removeAttribute("title");
        document.body.append(hint);
        hints.set(button, hint);
      }
    }
    const activate = ({ target }: FocusEvent) => {
      for (const button of buttons) button.tabIndex = button === target ? 0 : -1;
    };
    const navigate = (event: KeyboardEvent) => {
      const index = buttons.indexOf(event.target as HTMLButtonElement);
      if (index < 0) return;
      const right = getComputedStyle(node).direction === "rtl" ? -1 : 1;
      const { key } = event;
      let next;
      if (key === "Home") next = 0;
      else if (key === "End") next = buttons.length - 1;
      else if (key === "ArrowLeft" || key === "ArrowRight")
        next = (index + (key === "ArrowRight" ? right : -right) + buttons.length) % buttons.length;
      else return;
      event.preventDefault();
      buttons[next]?.focus();
    };
    if (!("focusGroup" in HTMLElement.prototype)) {
      buttons.forEach((button, i) => {
        button.tabIndex = i === 0 ? 0 : -1;
      });
      node.addEventListener("focusin", activate);
      node.addEventListener("keydown", navigate);
    }
    if (picker)
      node
        .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
    return () => {
      node.removeEventListener("focusin", activate);
      node.removeEventListener("keydown", navigate);
      for (const [button, hint] of hints) {
        button.title = hint.textContent ?? "";
        button.removeAttribute("interestfor");
        hint.remove();
      }
    };
  }, [id, picker]);
  return (
    <div
      ref={bar}
      id={picker}
      role="toolbar"
      aria-label={label}
      aria-controls={target}
      {...{ focusgroup: "toolbar wrap" }}
      className={picker ? styles.toolPicker : styles.toolbar}
    >
      {children}
    </div>
  );
}

function WidthDot({ width }: { width: number }) {
  return (
    <span
      aria-hidden="true"
      className={styles.widthDot}
      style={{ inlineSize: width / 2 + 3, blockSize: width / 2 + 3 }}
    />
  );
}

function DrawingTools({
  target,
  tool,
  setTool,
  colour,
  setColour,
  width,
  setWidth,
  canUndo,
  undo,
  clear,
}: {
  target: string;
  tool: Tool;
  setTool: (tool: Tool) => void;
  colour: Colour;
  setColour: (colour: Colour) => void;
  width: number;
  setWidth: (width: number) => void;
  canUndo: boolean;
  undo: () => void;
  clear: () => void;
}) {
  const [picker, setPicker] = useState<"colour" | "width" | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const pickerId = useId();
  function closePicker() {
    setPicker(null);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!picker) return;
    const dismiss = (event: Event) => {
      if (!wrapper.current?.contains(event.target as Node)) setPicker(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [picker]);
  return (
    <div
      ref={wrapper}
      className={styles.toolArea}
      onKeyDown={(e) => {
        if (picker && e.key === "Escape") {
          e.stopPropagation();
          closePicker();
        }
      }}
    >
      <Toolbar label="그림 도구" target={target}>
        <div className={styles.toolGroup} role="group" aria-label="그리기 방식">
          {tools.map(([value, label, Icon]) => (
            <button
              type="button"
              className={styles.tool}
              key={value}
              aria-label={label}
              title={label}
              aria-pressed={tool === value}
              onClick={() => {
                setPicker(null);
                setTool(value);
              }}
            >
              <Icon size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
        <span role="separator" aria-orientation="vertical" className={styles.toolDivider} />
        <div className={styles.toolGroup} role="group" aria-label="선 모양">
          {(["colour", "width"] as const).map((option) => {
            const label = option === "colour" ? `펜 색상 · ${colour}` : `펜 굵기 · ${width}px`;
            return (
              <button
                key={option}
                type="button"
                className={styles.tool}
                aria-label={label}
                title={label}
                aria-expanded={picker === option}
                aria-controls={picker === option ? pickerId : undefined}
                onClick={(e) => {
                  trigger.current = e.currentTarget;
                  setPicker(picker === option ? null : option);
                }}
              >
                {option === "colour" ? (
                  <span
                    className={styles.colour}
                    style={{ backgroundColor: INK_PALETTE[colour] }}
                  />
                ) : (
                  <>
                    <WidthDot width={width} />
                    {width}
                  </>
                )}
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <span role="separator" aria-orientation="vertical" className={styles.toolDivider} />
        <div className={styles.toolGroup} role="group" aria-label="그림 편집">
          <button
            type="button"
            className={styles.tool}
            aria-disabled={!canUndo}
            aria-label="마지막 선 되돌리기"
            title="마지막 선 되돌리기"
            aria-keyshortcuts="Control+Z Meta+Z"
            onClick={() => {
              if (canUndo) {
                setPicker(null);
                undo();
              }
            }}
          >
            <Undo2 size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-disabled={!canUndo}
            aria-label="그림 전체 지우기"
            title="그림 전체 지우기"
            onClick={() => {
              if (canUndo) {
                setPicker(null);
                clear();
              }
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </div>
      </Toolbar>
      {picker && (
        <Toolbar
          key={picker}
          picker={pickerId}
          target={target}
          label={picker === "colour" ? "색상 선택" : "굵기 선택"}
        >
          {picker === "colour"
            ? (Object.keys(INK_PALETTE) as Colour[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  className={styles.tool}
                  title={`펜 색상 ${name}`}
                  aria-label={`펜 색상 ${name}`}
                  aria-pressed={name === colour}
                  onClick={() => {
                    setColour(name);
                    if (tool === "eraser") setTool("pen");
                    closePicker();
                  }}
                >
                  <span className={styles.colour} style={{ backgroundColor: INK_PALETTE[name] }} />
                </button>
              ))
            : [2, 4, 10, 20, 30].map((w) => (
                <button
                  key={w}
                  type="button"
                  className={styles.tool}
                  title={`펜 굵기 ${w}px`}
                  aria-label={`펜 굵기 ${w}px`}
                  aria-pressed={w === width}
                  onClick={() => {
                    setWidth(w);
                    closePicker();
                  }}
                >
                  <WidthDot width={w} />
                  {w}
                </button>
              ))}
        </Toolbar>
      )}
    </div>
  );
}

export type CanvasHandle = { image: () => Promise<Blob> };
export const GameCanvas = forwardRef<
  CanvasHandle,
  { roomId: string; host: boolean; phaseId: string; canvasId: string; editable: boolean }
>(function GameCanvas({ roomId, host, phaseId, canvasId, editable }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null),
    events = useRef<InkEvent[]>([]),
    queue = useRef<InkCommand[]>([]),
    inflight = useRef<{ seq: number; command: InkCommand } | null>(null),
    nextSeq = useRef(1),
    socket = useRef<WebSocket | null>(null),
    draft = useRef<Draft | null>(null),
    frame = useRef<number | null>(null);
  const id = useId();
  const [tool, setTool] = useState<Tool>("pen"),
    [colour, setColour] = useState<Colour>("검정"),
    [width, setWidth] = useState(4),
    [hasInk, setHasInk] = useState(false),
    [feedback, setFeedback] = useState(""),
    [ready, setReady] = useState(false),
    [message, setMessage] = useState("그림판에 연결하고 있어요.");
  const draw = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const c = canvas.current,
      ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const future = [...events.current];
    let seq = future.at(-1)?.seq ?? 0;
    if (inflight.current && inflight.current.seq > seq) {
      future.push(inflight.current);
      seq = inflight.current.seq;
    }
    for (const command of queue.current) future.push({ seq: ++seq, command });
    const preview = draft.current?.command;
    if (preview?.points.length) future.push({ seq: ++seq, command: preview });
    const strokes = replayInk(future);
    if (!draft.current) setHasInk(strokes.length > 0);
    paintInk(ctx, strokes, c.width, c.height);
  }, []);
  const flush = useCallback((finish = false) => {
    const active = draft.current;
    // Only the released shape goes on the wire. Pen strokes stream as the pointer moves.
    if (!active || (active.shape && !finish)) return;
    const { command } = active;
    if (command.points.length) queue.current.push({ ...command, points: command.points.splice(0) });
    if (finish) draft.current = null;
  }, []);
  const edit = useCallback(
    (op: "undo" | "clear") => {
      if (!editable || !ready || !hasInk || draft.current) return;
      if (op === "clear" && !confirm("지금 그린 그림을 모두 지울까요?")) return;
      queue.current.push({ op });
      setFeedback(op === "undo" ? "마지막 선을 되돌렸어요." : "그림을 모두 지웠어요.");
      draw();
    },
    [editable, ready, hasInk, draw],
  );
  useEffect(() => {
    if (!editable || !ready) return;
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "z"
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input,textarea,select,[role=textbox],[role=dialog]"))
      )
        return;
      event.preventDefault();
      edit("undo");
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [editable, ready, edit]);
  useImperativeHandle(
    ref,
    () => ({
      image: () =>
        new Promise((resolve, reject) => {
          flush(true);
          draw();
          const c = canvas.current;
          if (!c) {
            reject(new Error("그림판을 확인해주세요."));
            return;
          }
          c.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("그림을 저장하지 못했어요."))),
            "image/webp",
            0.85,
          );
        }),
    }),
    [flush, draw],
  );
  useEffect(() => {
    let live = true,
      synced = false,
      retry: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    events.current = [];
    queue.current = [];
    inflight.current = null;
    draft.current = null;
    nextSeq.current = 1;
    setReady(false);
    setFeedback("");
    draw();
    const connect = async () => {
      if (!live) return;
      setMessage("그림판에 연결하고 있어요.");
      try {
        const info = await appRequest<{ ticket: string; url: string }>(
          `/api/games/${roomId}/ink${host ? "?host=1" : ""}`,
          "POST",
          {},
          controller.signal,
        );
        if (!live) return;
        const ws = new WebSocket(info.url);
        socket.current = ws;
        ws.onopen = () => ws.send(JSON.stringify({ type: "auth", ticket: info.ticket }));
        ws.onmessage = (event) => {
          if (!live) return;
          let data;
          try {
            data = JSON.parse(event.data);
          } catch {
            return;
          }
          if (data.canvas && data.canvas !== canvasId) return;
          if (data.type === "snapshot") {
            events.current = data.events;
            const next = (events.current.at(-1)?.seq ?? 0) + 1;
            // A reconnect may have lost the frame or just its acknowledgement.
            // Resume only the same sequence, never replay edits onto a divergent snapshot.
            if (!synced && inflight.current?.seq === next)
              queue.current.unshift(inflight.current.command);
            else if (synced || next !== nextSeq.current) queue.current = [];
            nextSeq.current = next;
            inflight.current = null;
            draft.current = null;
            synced = true;
          }
          if (data.type === "ink" && data.event.seq > (events.current.at(-1)?.seq ?? 0))
            events.current.push(data.event);
          if (data.type === "ack" && inflight.current && inflight.current.seq === data.seq) {
            if (data.seq > (events.current.at(-1)?.seq ?? 0)) events.current.push(inflight.current);
            inflight.current = null;
          }
          if (data.type === "ready") {
            setReady(true);
            setMessage(
              editable
                ? "자동 저장 중 · 손가락이나 펜으로 그려보세요."
                : "실시간으로 그려지는 모습을 보고 있어요.",
            );
          }
          if (data.type === "limit") {
            setReady(false);
            inflight.current = null;
            queue.current = [];
            draft.current = null;
            setMessage(data.message);
          }
          draw();
        };
        ws.onclose = () => {
          if (!live) return;
          synced = false;
          flush();
          draft.current = null;
          draw();
          setReady(false);
          setMessage("다시 연결하고 있어요. 저장된 그림을 복원할게요.");
          retry = setTimeout(() => void connect(), 1000);
        };
        ws.onerror = () => ws.close();
      } catch (e) {
        if (!live) return;
        setReady(false);
        setMessage(e instanceof Error ? e.message : "연결을 확인해주세요.");
        retry = setTimeout(() => void connect(), 3000);
      }
    };
    void connect();
    const interval = setInterval(() => {
      if (!synced) return;
      flush();
      const ws = socket.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || inflight.current || !queue.current.length)
        return;
      const command = queue.current.shift()!,
        seq = nextSeq.current++;
      inflight.current = { seq, command };
      ws.send(JSON.stringify({ type: "ink", canvas: canvasId, seq, command }));
    }, 120);
    return () => {
      live = false;
      controller.abort();
      clearInterval(interval);
      clearTimeout(retry);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      socket.current?.close();
      socket.current = null;
    };
  }, [roomId, host, phaseId, canvasId, editable, draw, flush]);
  function point(e: PointerEvent<HTMLCanvasElement>): [number, number] {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ];
  }
  function move(e: PointerEvent<HTMLCanvasElement>, finish: boolean) {
    const active = draft.current;
    if (active?.pointer !== e.pointerId) return;
    const p = point(e);
    if (active.shape) {
      active.command.points = shapePoints(active.shape, active.start, p);
    } else {
      const distance = Math.hypot(p[0] - active.last[0], p[1] - active.last[1]);
      if (distance > (finish ? 0 : 0.0015)) {
        active.command.points.push(p);
        active.last = p;
        if (active.command.points.length >= 128) flush();
      }
    }
    if (finish) {
      flush(true);
      draw();
    } else if (frame.current === null) frame.current = requestAnimationFrame(draw);
  }
  function cancel(e: PointerEvent<HTMLCanvasElement>) {
    if (draft.current?.pointer !== e.pointerId) return;
    flush();
    draft.current = null;
    draw();
  }
  return (
    <div className={styles.canvasWrap}>
      {editable && (
        <DrawingTools
          target={id}
          tool={tool}
          setTool={setTool}
          colour={colour}
          setColour={setColour}
          width={width}
          setWidth={setWidth}
          canUndo={ready && hasInk}
          undo={() => edit("undo")}
          clear={() => edit("clear")}
        />
      )}
      <span role="status" className={styles.hiddenLabel}>
        {feedback}
      </span>
      <canvas
        id={id}
        ref={canvas}
        className={styles.canvas}
        data-editable={editable && ready}
        data-watch={!editable ? "true" : undefined}
        aria-label={editable ? "손가락 또는 마우스로 그리는 그림판" : "실시간 그림"}
        width={800}
        height={600}
        onPointerDown={(e) => {
          if (!editable || !ready || draft.current || e.button !== 0 || !e.isPrimary) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const start = point(e);
          setFeedback("");
          draft.current = {
            pointer: e.pointerId,
            shape: tool === "pen" || tool === "eraser" ? null : tool,
            start,
            last: start,
            command: {
              op: "stroke",
              id: crypto.randomUUID(),
              colour: tool === "eraser" ? "#ffffff" : INK_PALETTE[colour],
              width,
              points: [start],
            },
          };
          draw();
        }}
        onPointerMove={(e) => move(e, false)}
        onPointerUp={(e) => move(e, true)}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      />
      <div className={styles.connection} data-ready={ready} role="status">
        {ready ? (
          <Wifi size={13} aria-hidden="true" />
        ) : (
          <LoaderCircle size={13} aria-hidden="true" />
        )}{" "}
        {message}
      </div>
    </div>
  );
});
