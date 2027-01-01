// A low-resolution animation cel, enlarged as a single layer so angled sprites,
// orbiting debris and the camera stay on the same pixel grid.
const { sin, cos, PI, round, abs } = Math;
const tau = PI * 2;
const ink = "#100e35",
  deep = "#2a215e",
  plum = "#563587",
  blue = "#3262b0",
  sky = "#4cbde7",
  ice = "#8afff3",
  white = "#fffae9",
  yellow = "#ffdf63",
  orange = "#ff8f40",
  red = "#eb424d",
  berry = "#982451",
  lime = "#bbf949",
  green = "#54c664",
  teal = "#207479",
  pink = "#ff69ac",
  rose = "#f23b85";

const ramp = (t: number, start: number, end: number) =>
  Math.max(0, Math.min(1, (t - start) / (end - start)));
const ease = (t: number, start: number, end: number) => {
  const x = ramp(t, start, end);
  return x * x * (3 - 2 * x);
};
const mod = (v: number, n: number) => ((v % n) + n) % n;
const noise = (i: number) => mod(sin(i * 34.713 + 9.87) * 12345.673, 1);
const jump = (t: number, start: number, duration: number) =>
  sin(PI * ramp(t, start, start + duration));
let cel: CanvasRenderingContext2D | null = null;
export function drawSpaceFilm(ctx: CanvasRenderingContext2D, ms: number) {
  if (!cel && typeof document !== "undefined") {
    const buffer = document.createElement("canvas");
    buffer.width = 320;
    buffer.height = 180;
    cel = buffer.getContext("2d", { alpha: false });
  }
  const c = cel ?? ctx;
  c.save();
  c.setTransform(c.canvas.width / 320, 0, 0, c.canvas.height / 180, 0, 0);
  try {
    paint(c, Math.min(29999, Math.max(0, ms)) / 1000);
  } finally {
    c.restore();
  }
  if (c !== ctx) {
    ctx.save();
    ctx.resetTransform();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
}

function paint(c: CanvasRenderingContext2D, t: number) {
  function rect(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color;
    c.fillRect(round(x), round(y), round(w), round(h));
  }
  function oval(color: string, x: number, y: number, w: number, h = w) {
    if (w <= 0 || h <= 0) return;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, tau);
    c.fill();
  }
  function poly(color: string, ...points: number[]) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.fillStyle = color;
    c.fill();
  }
  function at(x: number, y: number, s: number, r: number, draw: () => void, h = s) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, h);
    draw();
    c.restore();
  }
  function spark(x: number, y: number, size: number, color = white) {
    const d = round(size);
    if (d < 1) return;
    rect(color, x - d, y, 2 * d + 1, 1);
    rect(color, x, y - d, 1, 2 * d + 1);
    if (d > 2) rect(color, x - 1, y - 1, 3, 3);
    if (d > 4) rect(white, x, y, 1, 1);
  }
  function skyfield(speed: number) {
    rect("#161440", 0, 0, 320, 180);
    for (let i = 0; i < 5; i++)
      rect(
        ["#211c58", "#292567", "#393084", "#583889", "#814089"][i]!,
        0,
        63 + i * 24,
        320,
        117 - i * 24,
      );
    // Broken bands of distant gas, with the star field moving at three depths.
    for (let i = 0; i < 46; i++) {
      const x = mod(i * 143 - t * 5, 400) - 40;
      const y = 115 - 0.29 * x + noise(i) * 38;
      rect(i % 2 ? "#7764cf35" : "#78c1ff25", x, y, 10 + noise(i + 89) * 28, 1 + (i % 5));
    }
    for (let i = 0; i < 130; i++) {
      const x =
          mod(377 * noise(i) - t * (3 + (i % 3) * 7) - speed * (0.4 + (i % 3) * 0.45), 377) - 26,
        y = noise(187 + i) * 180;
      const color = i % 4 === 0 ? ice : i % 4 === 1 ? "#b598ff" : i % 4 === 2 ? "#6a6ac5" : white;
      if (i % 11 === 0) spark(x, y, 2 + 1.4 * sin(t * 4 + i), color);
      else rect(color, x, y, 1 + (i % 9 === 0 ? 1 : 0), 1);
    }
  }
  function planet(x: number, y: number, s: number) {
    at(x, y, s, -0.24, () => {
      oval("#be74fa", 0, 0, 35);
      oval("#5836a6", 0, 0, 33);
      oval("#ae45a0", -5, -4, 29);
      oval("#fa757e", -9, -8, 24);
      oval(orange, -12, -11, 20);
      oval(yellow, -17, -17, 12);
      rect("#ffb075", -38, -13, 48, 3);
      rect(berry, 2, 0, 25, 2);
      rect("#e65a91", -25, 5, 34, 2);
      rect("#cc4c85", -29, 11, 45, 3);
      rect(white, -19, -24, 8, 2);
      rect(white, -23, -22, 4, 2);
      for (let i = 0; i < 2; i++) {
        c.beginPath();
        c.ellipse(0, 0, 69 - i * 7, 12 - i * 2, 0, -1, PI + 1);
        c.strokeStyle = i ? pink : "#fda490";
        c.lineWidth = i ? 1 : 3;
        c.stroke();
      }
      rect(white, -53, 7, 14, 2);
      spark(-49, 8, 4);
    });
  }

  function rock(x: number, y: number, s: number, rotation: number) {
    at(x, y, s, rotation, () => {
      poly(ink, -16, -8, -2, -17, 9, -15, 19, -4, 16, 9, 4, 17, -12, 14, -20, 4);
      poly(plum, -15, -7, -1, -15, 8, -13, 16, -4, 14, 7, 4, 14, -11, 12, -17, 3);
      poly("#a676bc", -15, -7, -1, -15, 8, -13, 13, -8, 3, 4, -10, 6, -17, 3);
      poly("#ffada3", -15, -7, -1, -15, 8, -13, 1, -11, -10, -4, -17, 3);
      oval(deep, -5, -4, 5, 4);
      oval("#684893", -4, -5, 3, 2);
      oval(deep, 6, 7, 3, 2);
    });
  }
  function streaks(d: number) {
    for (let i = 0; i < 52; i++) {
      const x = mod(477 * noise(i + 89) - t * (275 + (i % 5) * 74), 477) - 145;
      rect(
        i % 5 === 0 ? "#ff9fd9" : "#9dfbff73",
        x,
        181 * noise(i + 27),
        d * (13 + noise(i) * 101),
        1 + (i % 2),
      );
    }
  }
  function burst(x: number, y: number, elapsed: number, n = 16) {
    if (elapsed < 0 || elapsed > 1.2) return;
    for (let i = 0; i < n; i++) {
      const u = ramp(elapsed, 0, 0.5 + noise(84 + i) * 0.7);
      const r = (1 - (1 - u) ** 3) * (16 + 62 * noise(i + 190)),
        a = (tau * i) / n;
      spark(x + cos(a) * r, y + sin(a) * r * 0.7, (1 - u) * 5, i % 2 === 0 ? yellow : white);
    }
  }

  // The central hole remains transparent, including when the ship lands in it.
  function donut(x: number, y: number, s: number, r: number, front = false) {
    at(x, y, s, r, () => {
      if (front) {
        c.beginPath();
        c.rect(-66, 0, 132, 76);
        c.clip();
      }
      function ring(color: string, dy: number, w: number, h: number, hole: number) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(0, dy, w, h, 0, 0, tau);
        c.moveTo(hole, 0);
        c.ellipse(0, 0, hole, hole * 0.63, 0, 0, tau);
        c.fill("evenodd");
      }
      ring(ink, 6, 55, 38, 14);
      ring("#a7364e", 6, 53, 36, 15);
      ring(orange, 4, 53, 35, 17);
      ring(yellow, 1, 52, 33, 19);
      ring(berry, -2, 54, 34, 19);
      ring(rose, -4, 52, 32, 19);
      ring(pink, -6, 51, 30, 20);
      ring("#ff99bb", -8, 49, 28, 21);
      for (let i = 0; i < 9; i++) {
        const a = 0.3 + i * 0.32,
          l = 4 + (i % 3) * 2;
        const sx = cos(a) * 49,
          sy = sin(a) * 29 - 2;
        oval(berry, sx, sy + 3, 4, l);
        oval(pink, sx, sy, 4, l);
      }
      for (let i = 0; i < 53; i++) {
        const a = i * 2.4,
          f = 25 + noise(i) * 20;
        at(cos(a) * f, sin(a) * f * 0.66 - 4, 1, i * 1.4, () => {
          rect(berry, -2, 0, 5, 2);
          rect([yellow, ice, white, rose, blue][i % 5]!, -2, -1, 5, 2);
        });
      }
      rect(white, -35, -26, 10, 2);
      rect(white, -41, -23, 7, 2);
      rect(white, -39, -21, 4, 2);
      spark(-35, -25, 4 + sin(t * 6));
    });
  }

  type Mood = "cruise" | "hungry" | "panic" | "feast";
  function pilot(mood: Mood) {
    const panic = mood === "panic",
      feast = mood === "feast";
    const gulp = jump(t, 4.4, 0.84),
      blink = t < 6 ? jump(t, 5.47, 0.22) : jump(t, 26.3, 0.19);
    const chew = feast ? abs(sin(Math.max(0, t - 27.45) * 6)) : 0;
    const shout = panic ? ease(t, 16.33, 16.52) : 0;
    oval(ink, 0, 18, 17, 15);
    oval(blue, 0, 18, 15, 13);
    rect(sky, -11, 21, 21, 5);
    rect(white, 6, 21, 4, 2);
    rect(yellow, 7, 23, 2, 2);
    oval(ink, 0, 15 + gulp * 4, 15, 7);
    oval(white, 0, 14 + gulp * 4, 14, 6);
    oval(teal, 0, 14 + gulp * 4, 11, 4);
    at(0, 0, 1, panic ? 0.1 * sin(t * 28) : 0, () => {
      for (const side of [-1, 1]) {
        const k = side * (14 + 3 * sin(t * 5 + side));
        poly(ink, side * 5, -12, side * 10, -12, k + side * 2, -25, k - side * 2, -25);
        poly(green, side * 7, -12, side * 9, -12, k, -25);
        oval(ink, k, -24, 5);
        oval(pink, k, -24, 3.5);
        rect(white, k - 2, -26, 2, 2);
      }
      oval(ink, 0, -1, 23, 21 + shout * 2);
      oval(green, 0, -2, 21, 19.5);
      oval(lime, -1, -4, 20, 17.5);
      oval("#ebffa2", -7, -14, 5, 3);
      rect(white, -13, -13, 3, 2);
      rect(white, -9, -16, 4, 2);
      for (const sign of [-1, 1]) oval("#ff9d79", sign * 15, 6, 4, 2);
      const eye = 1 - 0.95 * blink;
      at(2, -5, 1, 0, () => {
        if (feast) {
          poly(ink, -9, 1, -3, -4, 4, -4, 10, 1, 9, 3, 3, -1, -3, -1, -8, 3);
        } else {
          oval(ink, 0, 0, 12 + shout * 2, eye * (11 + shout * 3));
          oval(white, 0, 0, 10 + shout * 2, eye * (9 + shout * 3));
          const dx = panic ? 0 : 4;
          oval(ink, dx, 0, 6 - shout * 2, eye * (7 - shout * 3));
          oval(blue, dx, 3 * eye, 4 - shout * 2, 2 * eye);
          rect(white, dx - 3, -4 * eye, 3, round(eye * 3));
          if (mood === "hungry" && t > 4.25) spark(dx + 1, -1, 3 + sin(t * 9), yellow);
        }
      });
      const mouth = panic ? 3 + shout * (5 + sin(t * 21)) : feast ? 3 + chew * 4 : 1.5 + gulp * 3;
      oval(ink, 3, 8 + gulp * 2 + shout * 3, panic ? 8 : feast ? 9 : 5, mouth);
      if (mouth > 2.8) oval(red, 3, 8 + gulp * 2 + shout * 3 + mouth * 0.5, 4, mouth * 0.4);
      if (mood === "hungry") {
        const drip = ease(t, 3.8, 4.28) * (1 - ease(t, 4.3, 4.92));
        oval(ice, 9, 10 + 3 * drip, 1.6, drip * 5);
        if (t > 4.3 && t < 5.4) rect(white, 8, 8, 2, 2);
      }
      if (panic) {
        const sy = mod(t * 45, 20);
        oval(ice, -21 - sy * 0.6, -8 - sy, 2, 3);
        rect(white, -21 - sy * 0.6, -9 - sy, 1, 2);
      }
    });
  }
  function ship(x: number, y: number, s: number, angle: number, fire: number, open = 0) {
    at(x, y, s, angle, () => {
      if (fire > 0) {
        const l = (37 + 6 * sin(t * 60) + 6 * sin(t * 89)) * fire;
        for (const k of [-5, 6]) {
          poly(
            red,
            -44,
            k - 6,
            -58 - l,
            k - 2,
            -54 - l * 0.6,
            k + 2,
            -49 - l * 0.9,
            k + 5,
            -44,
            k + 5,
          );
          poly(yellow, -44, k - 4, -55 - l * 0.9, k, -44, k + 4);
          poly(white, -44, k - 2, -53 - l * 0.5, k, -44, k + 2);
        }
        for (let i = 0; i < 12; i++) {
          const m = mod(i / 12 + t * 3, 1);
          rect(i % 2 ? orange : yellow, -56 - l * m, -8 + noise(i) * (16 + m * 17), 6 - 5 * m, 2);
        }
      }
      poly(ink, -29, -9, -48, -29, -38, -29, -6, -11);
      poly(red, -27, -9, -43, -27, -39, -27, -11, -9);
      rect(ink, -49, -11, 14, 23);
      rect(blue, -47, -9, 7, 19);
      rect(ice, -46, -8, 2, 16);
      rect(ink, -23, 10, 46, 14);
      rect(blue, -21, 12, 42, 10);
      rect(yellow, -13, 16, 26, 6);
      rect(white, -9, 20, 18, 2);
      oval(ink, 0, 1, 51, 20);
      oval(berry, 0, 1, 49, 18);
      oval(red, 0, -3, 49, 16);
      oval(orange, 0, -7, 45, 11);
      oval(ink, 0, -9, 34, 11);
      const hood = () => {
        oval(ink, 0, -14, 32, 32);
        oval(sky, 0, -14, 30, 30);
        oval("#2257a1", 0, -13, 28, 28);
      };
      if (open === 0) hood();
      at(0, -19 - 11 * open, 0.69, 0, () => pilot(t > 12 && t < 24 ? "panic" : "cruise"));
      if (!open) {
        poly("#8ff5ff42", -26, -29, -14, -41, 4, -43, -23, -7, -28, -13);
        rect(white, -17, -37, 6, 2);
        rect(white, -22, -34, 5, 3);
        rect(white, -24, -30, 3, 4);
        spark(-18, -35, 3);
      } else {
        at(-30, -7, 1, -1.9 * open, () => {
          c.beginPath();
          c.ellipse(30, -6, 30, 32, 0, PI, tau);
          c.lineTo(60, 2);
          c.lineTo(0, 2);
          c.closePath();
          c.fillStyle = "#4dbce5b5";
          c.fill();
          c.strokeStyle = ink;
          c.lineWidth = 2;
          c.stroke();
          rect(white, 12, -31, 9, 2);
          rect(ice, 15, -33, 9, 2);
        });
      }
      oval(ink, 0, 1, 49, 10);
      oval("#cddafa", 0, 0, 48, 8);
      oval(white, 0, -2, 45, 6);
      for (let i = -2; i <= 2; i++) {
        const y = 3 - i * i * 0.7;
        oval(ink, i * 19, y, 6, 4);
        oval(blue, i * 19, y, 5, 3);
        oval(i === round(mod(t * 8, 5)) - 2 ? yellow : ice, i * 19, y, 3, 2);
      }
    });
  }

  function launch() {
    const go = ease(t, 1.46, 3.08),
      fire = ease(t, 0.5, 0.68);
    skyfield(go * 190);
    planet(279 - go * 85, 36, 0.95);
    streaks(go);
    rock(43 - go * 120, 154, 1.9, t * 0.34);
    const shove = fire * (1 - go);
    ship(
      135 - 29 * shove + go * 261,
      101 + sin(t * 4) * 3 + 8 * shove - go * 40,
      1.54 - go * 0.74,
      -0.11 + 0.14 * shove,
      fire * (0.51 + go),
    );
    burst(39, 117, t - 0.5, 9);
  }
  function cockpit(panic: boolean) {
    const alarm = panic && t >= 18;
    skyfield(t * 17);
    planet(306, 37, 0.63);
    if (panic) streaks(1);
    at(panic ? sin(t * 34) * 2 : 0, panic ? sin(t * 42) * 2 : 0, 1, 0, () => {
      for (const side of [-1, 1]) {
        at(
          160,
          0,
          side,
          0,
          () => {
            poly(ink, 95, -5, 128, -5, 169, 112, 169, 161, 147, 150);
            poly(plum, 103, -5, 121, -5, 160, 107, 165, 137);
            poly(blue, 107, -5, 112, -5, 160, 118);
            rect(ink, 136, 80, 33, 44);
            rect(blue, 138, 83, 28, 41);
          },
          1,
        );
      }
      rect(ink, -5, 125, 330, 60);
      rect(plum, -5, 128, 330, 19);
      rect(blue, -5, 130, 330, 3);
      poly(ink, 23, 112, 28, 46, 42, 35, 122, 35, 137, 45, 147, 159, 37, 159);
      rect(berry, 34, 48, 98, 95);
      rect(red, 41, 44, 84, 13);
      for (const shoulder of [48, 120]) {
        oval(ink, shoulder, 143, 17, 15);
        oval(blue, shoulder, 143, 14, 13);
        rect(sky, shoulder - 8, 133, 16, 3);
      }
      at(86, 89 + sin(t * 5) * 2, 2.61, 0.045 * sin(4 * t), () =>
        pilot(panic ? "panic" : "hungry"),
      );
      poly(deep, -4, 153, 50, 144, 138, 149, 185, 157, 185, 185, -4, 185);
      rect(blue, -3, 161, 180, 4);
      rect(sky, 0, 161, 85, 2);
      for (const x of [30, 122]) {
        const y = 143 + sin(t * 10 + x) * 2;
        rect(ink, x, y, 9, 29);
        oval(ink, x + 4, y, 13);
        oval(red, x + 4, y, 10);
        oval(ink, x - 4, y + 6, 13, 10);
        oval(lime, x - 4, y + 5, 11, 8);
        rect(green, x - 5, y + 6, 8, 2);
        rect(green, x - 5, y + 10, 8, 2);
      }
      // Circular phosphor radar with a sweeping fan, then the object in close-up.
      at(232, 95, 1, 0, () => {
        oval(ink, 0, 0, 68);
        oval(blue, 0, 0, 64);
        oval("#abc8e2", 0, -3, 61);
        oval(deep, 0, 0, 60);
        const bg = panic ? "#411643" : "#102a4a";
        oval(bg, 0, 0, 55);
        for (let r = 12; r < 55; r += 13) {
          oval(panic ? berry : teal, 0, 0, r);
          oval(bg, 0, 0, r - 1);
        }
        rect(panic ? berry : teal, -53, 0, 106, 1);
        rect(panic ? berry : teal, 0, -53, 1, 106);
        at(0, 0, 1, t * 5, () =>
          poly(panic ? "#ff3c6760" : "#76ffc760", 0, 0, 52, 0, 49, -19, 39, -34),
        );
        if (!panic) {
          if (t >= 3.1 && t < 4.2) {
            const b = mod(t - 3.1, 0.45);
            oval(ice, 13, -11, 4 + 14 * b);
            oval(bg, 13, -11, 3 + 14 * b);
            spark(13, -11, 4, yellow);
          }
          const pop = ease(t, 3.76, 4.2);
          if (pop > 0)
            donut(0, sin(t * 5) * 3, 0.79 * pop + 0.11 * jump(t, 4, 0.43), -0.3 + 0.1 * cos(t * 5));
        } else {
          at(0, 0, 0.77 + 0.09 * sin(t * 14), 0, () => {
            poly(red, 0, -51, 57, 39, -57, 39);
            poly(yellow, 0, -43, 48, 34, -48, 34);
            poly(berry, -7, -17, 7, -17, 4, 11, -4, 11);
            rect(berry, -5, 16, 10, 9);
          });
        }
        for (let i = -1; i <= 1; i++) {
          rect(ink, 68, 19 * i - 7, 23, 14);
          rect(i === 0 ? orange : ice, 72, 19 * i - 5, 15, 9);
        }
      });
      if (alarm) {
        const a = abs(sin((t - 18) * 9));
        rect("#ff2042" + (a > 0.58 ? "45" : "11"), -5, -5, 330, 190);
        oval("#fa436650", 230, 12, 48 * a, 36 * a);
      }
      rect(ink, 199, -5, 63, 13);
      oval(ink, 230, 12, 19, 16);
      oval(alarm ? red : berry, 230, 12, 16, 13);
      rect(alarm ? yellow : red, 217, 7, 26, 9);
      if (alarm) spark(219 + mod(t * 70, 22), 9, 7);
      for (let i = 0; i < 8; i++) rect(i % 2 === 0 ? orange : sky, 174 + i * 15, 167, 9, 5);
    });
  }

  function tether(x: number, y: number, dx: number, dy: number, bend: number, progress = 1) {
    const l = Math.hypot(dx - x, dy - y);
    at(x, y, 1, Math.atan2(dy - y, dx - x), () => {
      const w = l * progress;
      poly("#77ffc948", 0, -9, w, -30, w, 30, 0, 9);
      poly("#7cecf15a", 0, -4, w, -17, w, 17, 0, 4);
      for (let i = -1; i <= 1; i++) {
        const h = i * 6;
        c.beginPath();
        c.moveTo(0, h);
        c.quadraticCurveTo(w * 0.5, h + bend, w, h);
        c.strokeStyle = i === 0 ? white : ice;
        c.lineWidth = i === 0 ? 3 : 1;
        c.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const p = mod(i / 6 - t * 0.9, 1);
        at(p * w, 0, 0.45 + p * 0.6, 0, () => {
          c.beginPath();
          c.ellipse(0, 0, 4, 17, 0, 0, tau);
          c.strokeStyle = ice;
          c.lineWidth = 2;
          c.stroke();
        });
      }
    });
  }
  function capture() {
    const zap = ease(t, 6.2, 8.26),
      lock = jump(t, 8.35, 0.72),
      letGo = ease(t, 9.5, 10.96);
    const thrash = jump(t, 9.5, 1.6) * sin((t - 9.5) * 14),
      pull = ease(t, 11.08, 12.35);
    skyfield(t * 4);
    planet(270, 5, 0.75);
    rock(20, 144, 0.7, t * 0.2);
    const sx = 87 + sin(t * 4) * 2 - 21 * pull + thrash * 9,
      sy = 49 + sin(t * 3) * 3 - thrash * 6;
    const dx = 224 + sin(t * 4) * 3 + 16 * pull - 15 * lock + 16 * thrash,
      dy = 116 + sin(t * 5) * 3 - 9 * lock - 22 * letGo;
    if (zap > 0) tether(sx + 15, sy + 13, dx, dy, thrash * 32 + pull * 8, zap);
    ship(sx, sy, 0.93, -0.5 - 0.14 * sin(t * 3) - 0.2 * pull, 0.22 * pull);
    if (zap > 0) spark(sx + 14, sy + 19, 6 + sin(t * 31) * 2, ice);
    donut(
      dx,
      dy,
      1.29 + 0.08 * lock + 0.09 * thrash,
      -0.31 + 0.14 * sin(t * 2) + letGo * 0.53 + 0.21 * thrash,
    );
    burst(dx, dy, t - 8.35, 24);
    if (t >= 8.35) {
      const a = mod((t - 8.35) * 5, 1);
      for (let i = 0; i < 2; i++) spark(dx + (i ? 50 : -58), dy + (i ? -28 : 21), 5 * (1 - a), ice);
    }
    if (pull > 0) {
      for (let i = 0; i < 3; i++) {
        const m = mod(i / 3 + t * 4, 1);
        rect(white, 147 + m * 36, 42 + i * 6, m * pull * 16, 1);
      }
    }
  }
  function speed() {
    const go = ease(t, 12.28, 12.88);
    skyfield((t - 12.3) * 167);
    planet(340 - mod((t - 12) * 99, 530), 25, 0.7);
    streaks(go * 0.93);
    const s = sin((t - 12) * 6),
      sx = 68 + 8 * go + 8 * s,
      sy = 52 + go * (35 + s * 25);
    const dx = 244 + 10 * sin(t * 4),
      dy = 92 + 13 * sin(t * 6 + 1.4);
    tether(sx, sy + 8, dx, dy, s * 9);
    ship(sx, sy, 0.95, -0.59 - 0.2 * s, 0.63);
    donut(dx, dy, 1.19, -0.23 + s * 0.2);
    burst(104, 73, t - 12.3);
    for (let i = 0; i < 8; i++) {
      const h = t - 14.57 - i * 0.21;
      if (h < 0 || h > 0.8) continue;
      rock(382 - h * 645, (i % 2 ? 2 : 171) + sin(h * 6 + i) * 15, 1.35 + noise(i), i + h * 3);
    }
  }
  function orbit() {
    const fall = ease(t, 22.5, 23.35);
    const turns = ease(t, 19.52, 22.84);
    const angle = -PI + turns * 4.5 * PI;
    const length = (92 + 8 * sin(t * 7)) * (1 - fall);
    const x = 160 + 54 * cos(angle + PI) * (1 - fall),
      y = 93 + 25 * sin(angle + PI) * (1 - fall) + 20 * fall;
    const sx = x + length * cos(angle),
      sy = y + length * 0.7 * sin(angle) - 6 * fall;
    skyfield(21 * t);
    planet(31, 20, 0.72);
    rock(298, 162, 1.37, t * 0.51);
    rock(41, 158, 0.59, t * 0.26);
    const swing = jump(t, 19.52, 3.32);
    if (swing > 0) {
      for (let i = 0; i < 8; i++) {
        const r = 58 + i * 10;
        c.beginPath();
        c.ellipse(160, 92, r, r * 0.62, 0, angle + i * 1.54, angle + i * 1.54 + swing * 0.91);
        c.strokeStyle = i % 3 === 0 ? ice : "#a19aff83";
        c.lineWidth = 1;
        c.stroke();
      }
    }
    tether(sx, sy, x, y, 13 * swing);
    donut(x, y, 0.9 + 0.66 * fall, sin(angle) * 0.26 * (1 - fall));
    ship(sx, sy, 0.78 - 0.12 * fall, angle + PI * 0.5, 1 - fall);
  }
  function landing() {
    const j = t - 23.35;
    const bounce = j < 0 ? 0 : sin(j * 19) * Math.exp(-j * 3.4);
    const zoom = ease(t, 24.36, 26.97);
    skyfield(t * 4);
    planet(30, 9, 0.74);
    rock(303, 57, 0.77, t * 0.34);
    const open = ease(t, 25.3, 26.55);
    at(160, 113 + zoom * 27 + bounce * 17, 1 + 0.63 * zoom, bounce * 0.1, () => {
      donut(0, 0, 1.56, 0);
      ship(0, -7 + 22 * bounce, 0.66, 0, 0, open);
      donut(0, 0, 1.56, 0, true);
    });
    burst(160, 109, j, 30);
    for (let i = 0; i < 30; i++) {
      const u = (t - 23.35) * (1 + noise(i) * 0.52);
      if (u < 0 || u > 1.28) continue;
      const x = 160 + (i % 2 ? 1 : -1) * (16 + noise(i + 83) * 115 * u),
        y = 104 - (95 + noise(i) * 179) * u + 214 * u * u;
      at(x, y, 1 - u * 0.42, u * 18 + i, () =>
        rect([pink, white, yellow, ice][i % 4]!, -3, -2, 7, 4),
      );
    }
    if (open > 0 && open < 1)
      for (let i = 0; i < 7; i++) {
        const u = mod(open * 1.12 + i * 0.07, 1);
        oval("#9ef9ff6e", 129 - u * 39, 117 - u * 47 + 4 * sin(i), 3 + sin(PI * u) * 6);
      }
  }
  function feast() {
    const chewingTime = Math.max(0, t - 27.45);
    const chew = abs(sin(chewingTime * 6));
    skyfield(t * 8);
    planet(278, 20, 0.73);
    for (let i = 0; i < 14; i++) {
      spark(noise(i) * 320, noise(i + 389) * 159, 3 + 3 * sin(t * 7 + i), i % 2 ? pink : yellow);
    }
    at(152, 86 + chew * 4, 2.56, -0.06 + 0.09 * sin(t * 6), () => pilot("feast"));
    const step = mod((chewingTime * 6) / PI, 1);
    const bite = ease(step, 0.03, 0.46) * (1 - ease(step, 0.54, 0.91));
    const remains = 1 - 0.11 * Math.floor((chewingTime * 6) / PI + 0.46);
    const handX = 227 - (35 + 40 * (1 - remains)) * bite,
      handY = 110 + 4 * chew;
    const wrist = handX + 20;
    poly(ink, 174, 156, 184, 129, wrist - 10, 112, wrist + 14, 115, wrist + 10, 134, 194, 160);
    poly(blue, 178, 153, 188, 130, wrist - 8, 117, wrist + 11, 117, wrist + 7, 131, 194, 156);
    poly(sky, 188, 130, wrist - 8, 117, wrist - 5, 123, 190, 136);
    at(handX, handY, 1, 0.2 - bite * 0.3, () => {
      // Hold the crust still in the glove as the frosting disappears bite by bite.
      at(
        19 * (1 - remains),
        0,
        remains,
        0,
        () => {
          poly(ink, -22, -11, 23, -16, 31, 4, 23, 16, -18, 16, -24, 10, -19, 1);
          poly(orange, -19, -10, 22, -13, 28, 4, 21, 13, -17, 13, -21, 10, -16, 0);
          poly(rose, -19, -10, 22, -13, 28, 2, 19, 4, 16, 0, 10, 8, 2, 2, -16, 3);
          poly(pink, -20, -10, 21, -14, 27, -3, 9, 0, -16, -1);
          rect(white, -14, -9, 9, 3);
          rect(yellow, 0, -7, 5, 3);
          rect(ice, 11, -11, 4, 5);
        },
        1,
      );
      oval(ink, 27, 7, 13, 11);
      oval(lime, 27, 6, 11, 9);
      rect(green, 18, 7, 11, 2);
    });
    if (t > 27.45) {
      for (let i = 0; i < 13; i++) {
        const u = mod(t * 1.91 + i * 0.06, 1);
        rect(
          i % 2 ? yellow : pink,
          161 + (i % 2 ? -1 : 1) * (20 + 65 * noise(i) * u),
          113 - (87 + noise(i) * 64) * u + 140 * u * u,
          4 - u,
          3 - u,
        );
      }
    }
    donut(160, 228, 2.8, 0.02 * sin(t * 8));
    at(100, 134 + chew * 2, 1, -0.3, () => {
      oval(ink, 0, 0, 17, 12);
      oval(green, 0, 0, 14, 10);
      for (let i = -1; i <= 1; i++) oval(lime, i * 9, -1, 4, 8);
    });
    spark(85, 141, 4 + sin(t * 10), white);
  }
  if (t < 3) launch();
  else if (t < 6) cockpit(false);
  else if (t < 12.3) capture();
  else if (t < 16) speed();
  else if (t < 19.55) cockpit(true);
  else if (t < 23.35) orbit();
  else if (t < 27) landing();
  else feast();
}
