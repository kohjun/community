import { z } from "zod";
export const INK_PALETTE = {
  검정: "#111827",
  회색: "#8491a3",
  갈색: "#924e2c",
  빨강: "#ef4444",
  주황: "#f59e0b",
  노랑: "#facc15",
  초록: "#22c55e",
  청록: "#0d9488",
  하늘: "#38bdf8",
  파랑: "#0A84FE",
  보라: "#8b5cf6",
  분홍: "#ec4899",
} as const;

export const inkPoint = z.tuple([
  z.number().finite().min(0).max(1),
  z.number().finite().min(0).max(1),
]);
export const inkCommand = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("stroke"),
    id: z.uuid(),
    colour: z.enum({ ...INK_PALETTE, 지우개: "#ffffff" } as const),
    width: z.number().int().min(1).max(30),
    points: z.array(inkPoint).min(1).max(128),
  }),
  z.strictObject({ op: z.literal("undo") }),
  z.strictObject({ op: z.literal("clear") }),
]);
export type InkCommand = z.infer<typeof inkCommand>;
export type InkStroke = Extract<InkCommand, { op: "stroke" }>;
export type InkEvent = { seq: number; command: InkCommand };
export type InkPoint = z.infer<typeof inkPoint>;
export type InkShape = "line" | "rectangle" | "ellipse";

// A shape is one ordinary stroke, including for playback, undo and the server's SVG exporter.
export function shapePoints(shape: InkShape, start: InkPoint, end: InkPoint): InkPoint[] {
  const [x, y] = start,
    [u, v] = end;
  if (x === u && y === v) return [start];
  if (shape === "line" || x === u || y === v) return [start, end];
  if (shape === "rectangle") return [start, [u, y], end, [x, v], start];

  const segments = 48;
  const points: InkPoint[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i * Math.PI * 2) / segments;
    points.push([
      x + (u - x) * ((1 + Math.cos(angle)) / 2),
      y + (v - y) * ((1 + Math.sin(angle)) / 2),
    ]);
  }
  points.push(points[0]!);
  return points;
}

export function replayInk(events: readonly InkEvent[]): InkStroke[] {
  const strokes: InkStroke[] = [];
  for (const { command: c } of events) {
    if (c.op === "clear") strokes.length = 0;
    else if (c.op === "undo") strokes.pop();
    else {
      const previous = strokes.at(-1);
      if (previous?.id === c.id) previous.points.push(...c.points);
      else strokes.push({ ...c, points: [...c.points] });
    }
  }
  return strokes;
}
export function paintInk(
  context: CanvasRenderingContext2D,
  strokes: readonly InkStroke[],
  width: number,
  height: number,
) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.lineJoin = "round";
  context.lineCap = "round";
  for (const s of strokes) {
    context.strokeStyle = s.colour;
    context.fillStyle = s.colour;
    context.lineWidth = (s.width * width) / 800;
    context.beginPath();
    for (const [i, p] of s.points.entries()) {
      if (i === 0) context.moveTo(p[0] * width, p[1] * height);
      else context.lineTo(p[0] * width, p[1] * height);
    }
    if (s.points.length === 1) {
      const p = s.points[0]!;
      context.arc(p[0] * width, p[1] * height, context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    } else context.stroke();
  }
}
