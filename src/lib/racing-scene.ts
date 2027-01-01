import { TRACK_LENGTH, type Driver, type Gate } from "@/domain/racing-engine";
import type { RaceRival } from "@/domain/racing-field";
import type { StartingGrid } from "@/domain/racing-game";

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
export type RaceCamera = "chase" | "cockpit";

// Grid colours stay with their drivers through overtakes. Red is reserved for the player.
const rivalColors = [
  "#29dcff",
  "#ffd13b",
  "#a387ff",
  "#5bee81",
  "#ff8d45",
  "#ee79e9",
  "#29edcf",
  "#81a2ff",
  "#cbef3e",
  "#ff8cab",
  "#f5f3df",
  "#dfaa61",
];

function polygon(ctx: Context, color: Paint, ...points: number[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

function gradient(ctx: Context, top: number, bottom: number, ...colors: string[]) {
  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

function disk(ctx: Context, color: Paint, x: number, y: number, r: number, ry = r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function panorama(ctx: Context, w: number, h: number, horizon: number, pan: number) {
  ctx.fillStyle = gradient(ctx, 0, horizon, "#007bdf", "#51d7fb", "#ffebbd");
  ctx.fillRect(0, 0, w, horizon + 1);
  ctx.fillStyle = gradient(ctx, horizon, h, "#0084be", "#25edee", "#f4ffdb");
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.save();
  ctx.translate(w / 2 + pan, horizon);
  ctx.scale(h / 500, h / 500);
  const sun = ctx.createRadialGradient(196, -87, 27, 196, -87, 115);
  sun.addColorStop(0, "#fff7ae");
  sun.addColorStop(1, "#ffcf8900");
  disk(ctx, sun, 196, -87, 115);
  disk(ctx, "#ffffe4", 196, -87, 32);
  for (let i = -4; i <= 4; i++) {
    const x = i * 207 + 82;
    const y = -55 - Math.cos(i * 23) * 17;
    const cloud = gradient(ctx, y - 35, y + 7, "#fff", "#fff2dd", "#ffc8b9");
    disk(ctx, cloud, x, y, 91, 7);
    for (let k = -3; k <= 3; k++)
      disk(ctx, cloud, x + k * 16, y - 7, 21, 17 + 12 * Math.cos(k + i));
  }
  for (let j = 0; j < 2; j++) {
    for (let i = -10; i < 10; i++) {
      const x = i * 108 + j * 37;
      const y = -10 - (j ? 25 : 47) * (0.5 + 0.5 * Math.sin(i * 5 + j));
      polygon(ctx, j ? "#348bbc" : "#7cb6d1", x - 94, 0, x, y, x + 99, 0);
      polygon(ctx, j ? "#4eacbf" : "#96c8d1", x - 47, 0, x, y, x - 15, 0);
    }
  }
  for (let i = 0; i < 35; i++) {
    const x = -545 + 13 * i;
    const size = 12 + (0.5 + Math.cos(i * 13) * 0.5) * (i % 3 ? 38 : 80);
    ctx.fillStyle = "#fff4dc";
    ctx.fillRect(x, -size, 16, size);
    ctx.fillStyle = "#496ea6";
    ctx.fillRect(x, -size + 1, 4, size);
    ctx.fillStyle = "#59b9d9";
    for (let j = 3; j < size; j += 5) ctx.fillRect(x + 5, -size + j, 9, 3);
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 3 ? "#c0ffff80" : "#fffffa";
    ctx.fillRect(Math.sin(i * 42) * 790, 1 + ((i * 23) % 125), 7 + (i % 31), 1.6);
  }
  for (const x of [182, 384, 626]) {
    const y = 12 + (x % 23);
    polygon(ctx, "#ffffff", x, y, x, y - 37, x - 18, y);
    polygon(ctx, "#ff7541", x + 2, y, x + 2, y - 31, x + 14, y);
    polygon(ctx, "#17467c", x - 22, y + 2, x + 19, y + 2, x + 12, y + 7, x - 17, y + 7);
  }
  ctx.restore();
}

function palm(ctx: Context, x: number, y: number, size: number, flip: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size * flip, size);
  polygon(ctx, "#78354a", -4, 0, 4, 0, -2, -56, -14, -98, -17, -98, -9, -53);
  polygon(ctx, "#dd8846", 0, 0, 4, 0, -2, -56, -14, -98, -6, -53);
  ctx.translate(-15, -96);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate(((i * 2.4) % 3.6) - 2.05);
    ctx.scale(i % 2 ? -1 : 1, 1);
    ctx.fillStyle = i % 2 ? "#086954" : "#0b8b5f";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(28, -27, 65, 13);
    ctx.lineTo(39, 4);
    ctx.lineTo(35, -3);
    ctx.lineTo(35, 4);
    ctx.quadraticCurveTo(13, -4, 0, 0);
    ctx.fill();
    polygon(ctx, i % 2 ? "#37b957" : "#a8de3a", 0, 0, 21, -11, 40, -7, 59, 8, 32, -5);
    ctx.restore();
  }
  ctx.restore();
}

// Draw the rear body around the point where the tires meet the road.
function coupe(
  ctx: Context,
  x: number,
  y: number,
  width: number,
  car: Pick<Driver, "velocity" | "turbo" | "steps">,
  color = "#fe1d3d",
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 100, width / 100);
  disk(ctx, "#10132980", 0, -2, 60, 8);
  ctx.transform(1, 0, -car.velocity * 0.044, 1, 0, 0);
  const enamel = gradient(ctx, -60, -4, "#fff2d8", color, color, "#450e27");
  for (const sign of [-1, 1]) {
    ctx.fillStyle = "#101526";
    ctx.beginPath();
    ctx.roundRect(sign * 37 - 9, -24, 18, 24, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(sign * 48 - 6, -42, 12, 6);
  }
  polygon(
    ctx,
    enamel,
    -49,
    -12,
    -50,
    -32,
    -40,
    -39,
    -27,
    -58,
    -19,
    -61,
    19,
    -61,
    27,
    -58,
    40,
    -39,
    50,
    -32,
    49,
    -12,
    38,
    -6,
    -38,
    -6,
  );
  polygon(
    ctx,
    gradient(ctx, -59, -38, "#628ada", "#111e41", "#101435"),
    -34,
    -39,
    -24,
    -55,
    -17,
    -57,
    17,
    -57,
    24,
    -55,
    34,
    -39,
  );
  polygon(ctx, "#ffffff40", -24, -55, -16, -57, -8, -57, -31, -43);
  polygon(ctx, color, -49, -32, -36, -39, 36, -39, 49, -32);
  for (const sign of [-1, 1]) {
    ctx.fillStyle = "#fff4e3";
    ctx.fillRect(sign * 6 - 4, -60, 8, 3);
    ctx.fillRect(sign * 6 - 4, -39, 8, 30);
    ctx.fillStyle = "#29203d";
    ctx.fillRect(sign * 28 - 2, -44, 4, 9);
  }
  polygon(ctx, "#1f1b38", -46, -44, -45, -48, 45, -48, 46, -44, 35, -42, -35, -42);
  ctx.fillStyle = color;
  ctx.fillRect(-45, -48, 90, 3);
  polygon(ctx, "#1b1529", -46, -30, 46, -30, 43, -17, -43, -17);
  polygon(ctx, "#101525", -44, -12, 44, -12, 39, -5, -39, -5);
  for (const side of [-1, 1]) {
    for (const pos of [25, 38]) {
      disk(ctx, "#ff2449", pos * side, -24, 5.9);
      disk(ctx, "#ffed9a", pos * side, -24, 4.6);
      disk(ctx, "#be1033", pos * side, -24, 3);
    }
    const tail = side * 29;
    disk(ctx, "#b9bdce", tail, -9, 4.2);
    disk(ctx, "#12182d", tail, -9, 3.2);
    if (car.turbo) {
      polygon(ctx, "#14aaffab", tail - 5, -9, tail + 5, -9, tail + side * 5, 23 + (car.steps % 6));
      polygon(ctx, "#adffff", tail - 3, -9, tail + 3, -9, tail + side * 2, 11 + (car.steps % 5));
    }
  }
  ctx.fillStyle = "#fff3de";
  ctx.fillRect(-11, -27, 22, 8);
  ctx.fillStyle = "#112243";
  ctx.textAlign = "center";
  ctx.font = "900 6px Arial";
  ctx.fillText("SLIPER", 0, -21);
  ctx.restore();
}

function cockpit(ctx: Context, w: number, h: number, car: Driver) {
  ctx.save();
  ctx.translate(w / 2, h);
  ctx.scale(h / 500, h / 500);
  const edge = (250 * w) / h;
  const red = gradient(ctx, -135, -60, "#ff7563", "#f41836", "#9e0635");
  polygon(
    ctx,
    red,
    -edge,
    0,
    -edge,
    -90,
    -270,
    -127,
    -180,
    -114,
    180,
    -114,
    270,
    -127,
    edge,
    -90,
    edge,
    0,
  );
  for (const side of [-1, 1]) {
    polygon(ctx, "#fff3dc", side * 8, -114, side * 50, -114, side * 102, 0, side * 12, 0);
    polygon(
      ctx,
      "#1b213a",
      side * edge,
      -450,
      side * (edge - 22),
      -450,
      side * (edge - 135),
      -83,
      side * edge,
      -60,
    );
  }
  ctx.fillStyle = gradient(ctx, -100, 0, "#526279", "#162338", "#0a1024");
  ctx.beginPath();
  ctx.moveTo(-edge, 0);
  ctx.lineTo(-edge, -104);
  ctx.quadraticCurveTo(0, -47, edge, -104);
  ctx.lineTo(edge, 0);
  ctx.fill();
  ctx.translate(0, 57);
  ctx.rotate(car.velocity * 0.24);
  for (const [width, color] of [
    [35, "#435268"],
    [28, "#101625"],
  ] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 141, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#ff4051";
  ctx.fillRect(-7, -158, 14, 34);
  ctx.restore();
}

type Section = { x: number; y: number; unit: number };
function strip(ctx: Context, a: Section, b: Section, start: number, end: number, color: Paint) {
  // Overlap the far edge of adjacent sections by one pixel. Without it, the
  // canvas anti-aliasing leaks a hairline of ground between sections.
  const farY = a.y < b.y ? a.y - 1 : a.y;
  polygon(
    ctx,
    color,
    a.x + start * a.unit,
    farY,
    b.x + start * b.unit,
    b.y,
    b.x + end * b.unit,
    b.y,
    a.x + end * a.unit,
    farY,
  );
}

function barrier(ctx: Context, p: Section, lane: number) {
  ctx.save();
  ctx.translate(p.x + lane * p.unit, p.y);
  ctx.scale(p.unit / 100, p.unit / 100);
  disk(ctx, "#11192f77", 0, 0, 43, 4);
  ctx.fillStyle = "#24283e";
  ctx.fillRect(-39, -5, 78, 6);
  ctx.fillRect(-31, -35, 7, 32);
  ctx.fillRect(24, -35, 7, 32);
  ctx.fillStyle = "#ad3426";
  ctx.fillRect(-39, -36, 78, 28);
  ctx.fillStyle = "#ff621a";
  ctx.fillRect(-38, -37, 76, 23);
  for (let i = -38; i < 36; i += 19)
    polygon(ctx, "#fff7dc", i, -14, i + 10, -14, i + 19, -37, i + 9, -37);
  for (const i of [-27, 27]) {
    disk(ctx, "#f64912", i, -40, 6);
    disk(ctx, "#ffea57", i, -41, 4);
  }
  ctx.restore();
}

function finish(ctx: Context, p: Section) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.unit / 100, p.unit / 100);
  ctx.fillStyle = "#1d2440";
  ctx.fillRect(-175, -158, 9, 158);
  ctx.fillRect(166, -158, 9, 158);
  ctx.fillRect(-175, -158, 350, 36);
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 29; i++) {
    if (i > 7 && i < 21) continue;
    for (let j = 0; j < 3; j++)
      if ((i + j) % 2 === 0) ctx.fillRect(-174 + i * 12, -158 + j * 12, 12, 12);
  }
  ctx.textAlign = "center";
  ctx.font = "italic 900 31px Arial";
  ctx.fillText("FINISH", 0, -128);
  ctx.restore();
}

function smooth(start: number, end: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

type Box = { x: number; y: number; halfWidth: number; halfHeight: number };
function intersects(a: Box, b: Box) {
  return (
    Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
    Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight
  );
}

// Keep a neighbour on its starting side while both cars follow the same line.
function passingSide(grid: StartingGrid, index: number) {
  const player = grid.find((s) => s.self);
  const rival = grid.find((s) => s.index === index);
  if (player && rival && player.lane !== rival.lane) return Math.sign(rival.lane - player.lane);
  return index % 2 ? -1 : 1;
}

function drawRivals(
  ctx: Context,
  w: number,
  h: number,
  cockpitView: boolean,
  project: (z: number) => Section,
  car: Driver,
  course: Gate[],
  rivals: readonly RaceRival[],
  grid: StartingGrid,
) {
  const occupied: Box[] = [];
  // Match the sloping windscreen posts in cockpit(). Anchor a tag inside
  // the glass even if its driver is already passing the side window.
  const inset = (y: number) =>
    cockpitView ? h * 0.044 + Math.max(0, y - h * 0.1) * (113 / 367) + 6 : 6;
  const player = project(0);
  if (!cockpitView) {
    occupied.push({
      x: player.x + car.lane * player.unit,
      y: player.y - 0.2 * player.unit,
      halfWidth: 0.36 * player.unit,
      halfHeight: 0.23 * player.unit,
    });
  }
  // Keep the next decision visible even if another driver is crossing it.
  const gate = course[car.gate];
  if (gate) {
    const p = project(gate.distance - car.distance);
    for (const lane of [gate.boost, ...gate.barriers]) {
      occupied.push({
        x: p.x + p.unit * lane,
        y: p.y - p.unit * 0.17,
        halfWidth: p.unit * 0.46,
        halfHeight: p.unit * 0.22,
      });
    }
  }

  const cars = rivals.flatMap((rival) => {
    const z = rival.distance - car.distance;
    if (z <= -24 || z >= 180) return [];
    // The cockpit lens is just above the nose. Compress its near plane so an
    // adjacent car moves past the door instead of filling the windshield.
    const depth = cockpitView && z < 16 ? 9 + 7 * Math.exp((z - 16) / 7) : Math.max(-5, z);
    const p = project(depth);
    const close = 1 - smooth(cockpitView ? 9 : 2, cockpitView ? 32 : 16, z);
    const overlap = 1 - smooth(0.1, 0.75, Math.abs(rival.lane - car.lane));
    const flank = passingSide(grid, rival.index);
    const lane = rival.lane + flank * 0.78 * close * overlap;
    const width = Math.min(p.unit * 0.57, h * 0.36, w * 0.24);
    const y = p.y;
    const margin = cockpitView ? inset(y - width * 0.3) + width * 0.12 : width * 0.39;
    const x = Math.max(margin, Math.min(w - margin, p.x + p.unit * lane));
    const body = { x, y: y - width * 0.3, halfWidth: width * 0.52, halfHeight: width * 0.31 };
    const obscures = occupied.some((box) => intersects(body, box));
    const alpha = smooth(-5, -0.5, z) * (1 - smooth(125, 180, z)) * (obscures ? 0.36 : 0.92);
    const color = rivalColors[rival.index % rivalColors.length]!;
    return [{ rival, z, x, y, width, body, alpha, color, behind: z < -3, extra: 0 }];
  });
  // Drivers can occupy exactly the same patch of road. Draw the closest
  // silhouette once and count its companions until their cars separate.
  cars.sort((a, b) => Math.abs(a.z) - Math.abs(b.z) || a.rival.index - b.rival.index);
  const visible: typeof cars = [];
  for (const car of cars) {
    const same = visible.find(
      (other) =>
        other.behind === car.behind &&
        Math.abs(other.x - car.x) < 0.52 * Math.min(other.width, car.width) &&
        Math.abs(other.y - car.y) < 0.31 * Math.min(other.width, car.width),
    );
    if (same) same.extra++;
    else visible.push(car);
  }
  ctx.save();
  for (const { x, y, width, rival, body, alpha, color } of [...visible].sort((a, b) => b.z - a.z)) {
    if (!alpha) continue;
    ctx.globalAlpha = alpha;
    coupe(
      ctx,
      x,
      y,
      width,
      {
        velocity: 0,
        turbo: rival.speed > 49 ? 1 : 0,
        steps: car.steps,
      },
      color,
    );
    occupied.push(body);
  }

  // Prioritize nearby drivers. Labels shrink to rank-only before yielding to
  // another vehicle, a boost pad, or another name. No labels under the HUD.
  const font = Math.min(16, Math.max(12, Math.round(h * 0.027)));
  const halfHeight = font * 0.86;
  ctx.font = `bold ${font}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let names = 0;
  for (const { x, y, width, z, color, rival, behind, extra } of visible) {
    if (z > 95) continue;
    const side = x < w / 2 ? -1 : 1;
    const anchor = behind ? w * (0.5 + side * 0.32) : x;
    const top = behind ? h * 0.65 : y - width * 0.65 - halfHeight - 7;
    if (top < 62 + halfHeight || top > h * 0.72) continue;
    const rank = rival.rank + "위";
    const name = Array.from(rival.nickname);
    const limit = w < 750 ? 4 : 6;
    const short = name.length > limit ? name.slice(0, limit).join("") + "…" : rival.nickname;
    const group = extra ? " +" + extra : "";
    const labels = names < 4 ? [rank + " " + short + group, rank + group] : [rank + group];
    for (const text of labels) {
      const halfWidth = Math.ceil(ctx.measureText(text).width / 2) + 9;
      const padding = inset(top + halfHeight + 10) + halfWidth;
      if (padding * 2 > w) continue;
      const center = Math.max(padding, Math.min(w - padding, anchor));
      const box = { x: center, y: top, halfWidth: halfWidth + 3, halfHeight: halfHeight + 3 };
      if (occupied.some((other) => intersects(box, other))) continue;
      occupied.push(box);
      if (text !== rank + group) names++;
      ctx.globalAlpha = behind ? smooth(-24, -15, z) : 1 - smooth(75, 95, z);
      ctx.beginPath();
      ctx.roundRect(center - halfWidth, top - halfHeight, halfWidth * 2, halfHeight * 2, 6);
      ctx.fillStyle = "#071832ed";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, center, top);
      const tip = top + halfHeight;
      polygon(ctx, color, center - 5, tip, center + 5, tip, center, tip + 5);
      if (behind) polygon(ctx, color, center - 5, tip + 5, center + 5, tip + 5, center, tip + 10);
      break;
    }
  }
  ctx.restore();
}

const ROW_SPACING = 8;

// Frame the whole starting straight. The rear row stays just above the speedometer
// and the camera moves higher as the number of rows grows.
function gridPoint(w: number, h: number, rows: number, z: number): Section {
  const pitch = [0, 0.22, 0.15, 0.12][rows - 1]!;
  const front = 0.825 - (rows - 1) * pitch;
  const y =
    z > 0
      ? 0.24 + ((front - 0.24) * 13) / (13 + z)
      : front - (z * Math.max(pitch, 0.12)) / ROW_SPACING;
  return { x: w / 2, y: y * h, unit: Math.min(w * 0.286, h * 0.79) * (y - 0.24) };
}

function drawGrid(
  ctx: Context,
  h: number,
  project: (z: number, gridDepth?: number) => Section,
  car: Driver,
  grid: StartingGrid,
  rivals: readonly RaceRival[],
  launch: number,
) {
  const rows = Math.ceil(grid.length / 3);
  const cap = h * [0.31, 0.215, 0.14, 0.105][rows - 1]!;
  // These marks stay on the asphalt as the drivers move off.
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 2; j++) {
      const z = 11 + j * 0.9 - car.distance;
      strip(
        ctx,
        project(z),
        project(z + 0.9),
        -1.5 + i / 6,
        -1.5 + (i + 1) / 6,
        (i + j) % 2 ? "#fff" : "#131c35",
      );
    }
  }
  const cars = launch ? [...grid].sort((a, b) => Number(a.self) - Number(b.self)) : grid;
  for (const slot of cars) {
    const depth = -slot.row * ROW_SPACING;
    const box = project(depth - car.distance);
    const other = rivals.find((r) => r.id === slot.id);
    const offset = slot.self ? car.lane : (other?.lane ?? 0);
    const dz = slot.self ? 0 : (other?.distance ?? car.distance) - car.distance;
    const p = project(dz, depth);
    const side = slot.self
      ? 0
      : passingSide(grid, slot.index) * 0.78 * (1 - smooth(0.1, 0.75, Math.abs(offset - car.lane)));
    const x = p.x + p.unit * (slot.lane * (1 - launch) + (offset + side) * launch);
    const normal = p.unit * (slot.self ? 0.65 : 0.57);
    const width = Math.min(p.unit * 0.65, cap) * (1 - launch) + normal * launch;
    const color = slot.self ? "#fe1d3d" : rivalColors[slot.index]!;
    ctx.save();
    if (launch < 0.5) {
      ctx.globalAlpha = 1 - 2 * launch;
      const bx = box.x + slot.lane * box.unit;
      const half = Math.min(box.unit * 0.41, cap * 0.75);
      ctx.strokeStyle = slot.self ? "#d5ff46" : "#f6faffab";
      ctx.lineWidth = Math.max(1.5, h * 0.005);
      ctx.beginPath();
      ctx.moveTo(bx - half, box.y - width * 0.14);
      ctx.lineTo(bx - half, box.y + 2);
      ctx.lineTo(bx + half, box.y + 2);
      ctx.lineTo(bx + half, box.y - width * 0.14);
      ctx.stroke();
    }
    ctx.globalAlpha = slot.self || other ? 1 : 1 - launch;
    coupe(ctx, x, p.y, width, slot.self ? car : { velocity: 0, turbo: 0, steps: 0 }, color);
    if (launch < 0.6) {
      ctx.globalAlpha = 1 - launch / 0.6;
      const size = Math.max(10, Math.min(17, h * (rows > 2 ? 0.03 : 0.037)));
      ctx.font = `800 ${size}px system-ui,sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const chars = Array.from(slot.nickname);
      const limit = Math.max(2, Math.floor((p.unit * 0.9 - 12) / size));
      const label = slot.self
        ? "나"
        : chars.length > limit
          ? chars.slice(0, limit - 1).join("") + "…"
          : slot.nickname;
      const lw = Math.min(p.unit * 0.94, ctx.measureText(label).width + 16);
      const ly = p.y - width * 0.65 - size * 0.75 - 3;
      ctx.fillStyle = slot.self ? "#d5ff46" : "#071832f5";
      ctx.beginPath();
      ctx.roundRect(x - lw / 2, ly - size * 0.71, lw, size * 1.42, 5);
      ctx.fill();
      ctx.fillStyle = slot.self ? "#09182d" : "#fff";
      ctx.fillText(label, x, ly, lw - 6);
    }
    ctx.restore();
  }
}

export function renderRace(
  ctx: Context,
  w: number,
  h: number,
  camera: RaceCamera,
  car: Driver,
  course: Gate[],
  reduced: boolean,
  rivals: readonly RaceRival[] = [],
  grid: StartingGrid = [],
  elapsed = -1,
) {
  const cockpitView = camera === "cockpit" && (!grid.length || elapsed >= 0);
  const launch =
    !grid.length || cockpitView || (reduced && elapsed >= 0) ? 1 : smooth(0, 1100, elapsed);
  const horizon = h * (cockpitView ? 0.43 : 0.24 + 0.115 * launch);
  const focal = Math.min(w * 0.76, h * (cockpitView ? 1.36 : 1.14));
  const height = cockpitView ? 1.55 : 4.05;
  const behind = cockpitView ? 0.7 : 9.4;
  const heading = (d: number) => 0.34 * Math.sin(d / 78) + 0.12 * Math.sin(d / 36);
  const bearing = heading(car.distance);
  const offset = car.lane * (cockpitView ? 1 : 0.46);
  // Project each road cross-section relative to the moving camera. A shorter
  // longitudinal scale keeps the next obstacle visible on small screens.
  function project(z: number, gridDepth = z): Section {
    const start = launch < 1 ? gridPoint(w, h, Math.ceil(grid.length / 3), gridDepth) : null;
    if (start && !launch) return start;
    const scale = focal / Math.max(0.5, behind + z * 0.54);
    const bend = z * 0.54 * (heading(car.distance + z * 0.6) - bearing);
    if (start) {
      return {
        x: w / 2 + scale * (bend - offset * 3.55) * launch,
        y: start.y * (1 - launch) + (0.355 * h + height * scale) * launch,
        unit: start.unit * (1 - launch) + 3.55 * scale * launch,
      };
    }
    return {
      x: w / 2 + scale * (bend - offset * 3.55),
      y: horizon + height * scale,
      unit: 3.55 * scale,
    };
  }

  panorama(ctx, w, h, horizon, -bearing * h * 0.48);
  // Snap shared horizontal edges to pixel boundaries to avoid road seams.
  const roadPoint = (z: number) => {
    const point = project(z);
    point.y = Math.round(point.y);
    return point;
  };
  const far = roadPoint(240);
  ctx.fillStyle = "#f9d698";
  ctx.fillRect(0, horizon, Math.max(0, far.x), h);
  let prev = far;
  const first = Math.floor(car.distance / 4) * 4;
  for (let dist = first + 240; dist >= first - (launch < 1 ? 40 : 12); dist -= 4) {
    const z = dist - car.distance;
    const p = roadPoint(z);
    const alt = dist % 8 === 0;
    polygon(
      ctx,
      alt ? "#83cc53" : "#8cd959",
      0,
      prev.y - 0.6,
      prev.x,
      prev.y - 0.6,
      p.x,
      p.y,
      0,
      p.y + 0.7,
    );
    strip(ctx, prev, p, 1.9, 2.85, "#fff4c6");
    strip(ctx, prev, p, 1.9, 2.68, "#ffda8b");
    strip(ctx, prev, p, 1.9, 2.42, alt ? "#83cc53" : "#8cd959");
    strip(ctx, prev, p, -1.93, 1.93, alt ? "#cdd5df" : "#d8dfe9");
    strip(ctx, prev, p, -1.72, 1.72, alt ? "#ff4145" : "#fff8e7");
    strip(ctx, prev, p, -1.56, 1.56, "#fffcdd");
    strip(ctx, prev, p, -1.5, 1.5, alt ? "#484863" : "#4c4b66");
    for (const s of [-1, 1]) {
      if (alt && (launch === 1 || dist >= 8)) strip(ctx, prev, p, s * 0.48, s * 0.52, "#fff8d9");
      strip(ctx, prev, p, s * 1.36, s * 1.48, "#3d405b");
      const rail = (pos: Section) => ({ ...pos, y: pos.y - pos.unit * 0.14 });
      strip(ctx, rail(prev), rail(p), s * 1.82, s * 1.91, alt ? "#f15142" : "#fff7da");
      polygon(
        ctx,
        alt ? "#d64440" : "#c3cbdb",
        prev.x + s * prev.unit * 1.82,
        prev.y,
        prev.x + s * prev.unit * 1.82,
        rail(prev).y,
        p.x + s * p.unit * 1.82,
        rail(p).y,
        p.x + s * p.unit * 1.82,
        p.y,
      );
    }
    if (prev.y > h + 5) break;
    prev = p;
  }
  for (let i = 0; i < 18; i++) {
    const dist = (Math.floor(car.distance / 14) + 17 - i) * 14;
    const p = project(dist - car.distance);
    const s = dist % 28 === 0 ? 1 : -1;
    if (dist < car.distance - 9 || p.y > h * 1.7) continue;
    const x = p.x + s * p.unit * 2.22;
    disk(ctx, "#006c5255", x, p.y, p.unit * 0.23, p.unit * 0.04);
    palm(ctx, x, p.y, p.unit * (s === 1 ? 0.013 : 0.019), s);
  }
  const line = TRACK_LENGTH - car.distance;
  if (line < 215) {
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 2; j++) {
        strip(
          ctx,
          project(line + j * 1.4),
          project(line + (j + 1) * 1.4),
          -1.5 + i * 0.1875,
          -1.5 + (i + 1) * 0.1875,
          (i + j) % 2 ? "#fff" : "#121835",
        );
      }
    }
    finish(ctx, project(line));
  }
  for (let i = course.length - 1; i >= car.gate; i--) {
    const gate = course[i]!;
    const z = gate.distance - car.distance;
    if (z > 205) continue;
    const lane = gate.boost;
    strip(ctx, project(z - 2), project(z + 10), lane - 0.47, lane + 0.47, "#64ffff");
    strip(ctx, project(z - 1.6), project(z + 9.6), lane - 0.43, lane + 0.43, "#157aff");
    // A standing edge on each side stays visible from the low cockpit camera.
    const pad = project(z);
    for (const side of [-1, 1]) {
      const x = pad.x + pad.unit * (lane + side * 0.43);
      ctx.fillStyle = "#0289ff";
      ctx.fillRect(x - pad.unit * 0.04, pad.y - pad.unit * 0.33, pad.unit * 0.08, pad.unit * 0.33);
      ctx.fillStyle = "#65ffff";
      ctx.fillRect(x - pad.unit * 0.04, pad.y - pad.unit * 0.33, pad.unit * 0.08, pad.unit * 0.12);
    }
    for (let j = 0; j < 3; j++) {
      const top = project(z + 3 * j + 2),
        mid = project(z + 3 * j),
        bottom = project(z + 3 * j - 1.5);
      const x = (p: Section, s: number) => p.x + p.unit * (lane + s);
      polygon(
        ctx,
        "#edffff",
        x(bottom, -0.36),
        bottom.y,
        x(mid, -0.36),
        mid.y,
        x(top, 0),
        top.y,
        x(mid, 0.36),
        mid.y,
        x(bottom, 0.36),
        bottom.y,
        x(mid, 0),
        mid.y,
      );
    }
    for (const side of gate.barriers) barrier(ctx, project(z), side);
  }
  if (launch < 1) {
    drawGrid(ctx, h, project, car, grid, rivals, launch);
    return;
  }
  if (rivals.length) drawRivals(ctx, w, h, cockpitView, project, car, course, rivals, grid);
  if (cockpitView) cockpit(ctx, w, h, car);
  else {
    const player = project(0);
    coupe(ctx, player.x + car.lane * player.unit, player.y, player.unit * 0.65, car);
  }
  if ((car.turbo || car.impact) && !reduced) {
    const glow = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.56);
    glow.addColorStop(0, "transparent");
    glow.addColorStop(1, car.turbo ? "#14d8ffad" : "#ff3525dc");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}
