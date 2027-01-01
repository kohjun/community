// The film uses a 960 × 540 drawing board. Keep phase and pose math based on the
// playhead so a seek, replay or late join lands on precisely the same picture.
export const ink = "#122438";
export const cream = "#ffeac2";
export const gold = "#fa852f";
export const mint = "#89d5bd";
export const coral = "#d54933";
const petrol = "#174852";
export const tau = Math.PI * 2;
export const { sin, cos } = Math;
export const ramp = (t: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (t - a) / (b - a)));
export function ease(t: number, a: number, b: number) {
  const f = ramp(t, a, b);
  return f * f * (3 - 2 * f);
}
export const bump = (t: number, at: number, width: number) =>
  Math.max(0, 1 - Math.abs(t - at) / width) ** 2;

type Paint = string | CanvasGradient;
const paper = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

// A screen of ink dots and paper flecks, reused across every exposure. Keep the
// plate fixed in screen space, including when scrubbing or changing camera.
function paperPlate(c: CanvasRenderingContext2D) {
  const cached = paper.get(c);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 384;
  const g = tile.getContext("2d")!;
  let state = 17437;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const pixels = g.createImageData(tile.width, tile.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const light = random() > 0.56;
    data[i] = light ? 255 : 7;
    data[i + 1] = light ? 236 : 16;
    data[i + 2] = light ? 190 : 24;
    data[i + 3] = random() ** 3 * 42;
  }
  g.putImageData(pixels, 0, 0);
  for (let y = 0; y < 384; y += 4) {
    for (let x = (y % 8) / 2; x < 384; x += 4) {
      g.fillStyle = "#06152715";
      g.fillRect(x, y, 1.6, 1.5);
    }
  }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = i % 3 ? "#09193032" : "#ffedce40";
    g.fillRect(random() * 384, random() * 384, 1 + random() ** 4 * 7, 0.6 + random());
  }
  const pattern = c.createPattern(tile, "repeat")!;
  paper.set(c, pattern);
  return pattern;
}

export class Art {
  constructor(readonly c: CanvasRenderingContext2D) {}
  finish() {
    this.c.save();
    this.c.fillStyle = paperPlate(this.c);
    this.c.fillRect(0, 0, 960, 540);
    this.c.restore();
  }
  at(x: number, y: number, s: number, r: number, draw: () => void, sy = s) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    if (r) c.rotate(r);
    c.scale(s, sy);
    draw();
    c.restore();
  }
  wash(top: string, bottom: string, y = 0, end = 540) {
    const paint = this.c.createLinearGradient(0, y, 0, end);
    paint.addColorStop(0, top);
    paint.addColorStop(1, bottom);
    return paint;
  }
  private paint(p: Path2D, color: Paint, line: string, width: number) {
    const c = this.c;
    if (color) {
      c.fillStyle = color;
      c.fill(p);
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  path(d: string, color: Paint, line = ink, width = 4) {
    this.paint(new Path2D(d), color, line, width);
  }
  box(x: number, y: number, w: number, h: number, r: number, color: Paint, line = "", width = 4) {
    if (!r && !line) {
      this.c.fillStyle = color;
      this.c.fillRect(x, y, w, h);
      return;
    }
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    this.paint(p, color, line, width);
  }
  oval(x: number, y: number, w: number, h: number, color: Paint, line = "", width = 4) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, 0, 0, tau);
    this.paint(p, color, line, width);
  }
  glow(x: number, y: number, r: number, color: string) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    this.box(x - r, y - r, 2 * r, 2 * r, 0, g);
  }
  star(x: number, y: number, r: number, color = cream) {
    this.at(x, y, r / 10, 0, () =>
      this.path("M0-13Q1-1 10 0Q1 1 0 13Q-1 1-10 0Q-1-1 0-13Z", color, ""),
    );
  }
  shadow(x: number, y: number, w: number) {
    this.oval(x - w * 0.21, y, w * 1.23, w * 0.13, "#08182b68");
    this.oval(x, y - 1, w * 0.69, w * 0.073, "#08182bc7");
  }
}

export function moon(a: Art, x: number, y: number, s: number) {
  a.at(x, y, s, 0, () => {
    a.path("M-3-22C-24-17-27 8-12 18Q11 29 23 5C4 14-10-7-3-22Z", cream, "");
    a.path("M12-20L14-14 20-13 14-10 12-2 10-9 4-12 10-14Z", gold, "");
  });
}

// From the threshold, a late taxi passing the rooftops across the street.
export function city(a: Art, t: number) {
  a.box(-100, -120, 1160, 700, 0, "#0b2133");
  a.path("M-50 205L357 144 773 111 1050 104V405H-50Z", petrol, "");
  a.path("M-5 202L813 182 995 156V393H-5Z", "#2d6669", "");
  moon(a, 382, 155, 1.34);
  a.path("M241 170L359 164 320 171M408 133L499 126 483 132Z", "#56807e", "");
  // Flat roofs with aerials and sparse lighted stairwells.
  a.path(
    "M0 166H265V183H351V231H430V200H442V183H474V201H528V217H643V146H785V312H970V407H0Z",
    "#123747",
    "",
  );
  a.path("M0 249H287V205H358V216H376V265H429V243H599V185H712V122H968V362H0Z", ink, "");
  a.path("M210 291H327V268H489V297H624V272H688V240H831V393H210Z", "#081b2b", "");
  a.path(
    "M250 239L414 260M314 209V153M302 165L340 162M303 158L335 156M454 193V149M444 163H472",
    "",
    ink,
    3,
  );
  a.path("M678 330L666 74M645 111L690 107M644 125H694", "", "#0c2030", 7);
  a.path(
    "M129 57Q451 130 658 93Q842 172 989 115M205 64Q420 163 667 119Q813 197 928 133M661 109Q625 192 527 214",
    "",
    "#0d2133",
    2.2,
  );
  a.path("M366 243h-8v-16h8ZM453 217h14v9h-14ZM644 211h36v6h-36ZM434 278h15v5h-15Z", "#bd7651", "");
  a.path("M301 227h21v14h-21ZM500 252h46v8h-46ZM618 207h7v21h-7ZM702 263h56v7h-56Z", "#dbc291", "");
  a.box(549, 216, 26, 85, 1, "#ad4939");
  // Small hand-lettered 야간 sign.
  a.path(
    "M561 235a4 8 0 1 1 -8 0a4 8 0 1 1 8 0M566 224v25M566 231h5M566 239h5M553 259h8v11M566 256v18M566 263h5M554 272v8h14",
    "",
    cream,
    2.5,
  );
  a.box(-80, 342, 1140, 72, 0, "#153043");
  a.path("M150 346H792L732 352H118ZM360 375H620L636 379H337Z", "#4b7676", "");
  a.path("M564 346L434 401H495L577 346M580 348L524 397L530 398L585 348", "#9549337a", "");
  a.at(((t * 246 + 58) % 1410) - 114, 370, 1, 0, () => {
    a.path("M-160-12L-162-42L-130-47L-99-69H-47L-9-45L24-37L33-15L26-10Z", "#b15d32", "#0c1c2c", 4);
    a.path("M-120-47L-98-63H-78L-81-47ZM-74-63H-48L-23-47H-76Z", ink, "");
    a.path("M-93-70L-89-77H-64L-60-70ZM-154-35H12L-24-30H-151Z", cream, "");
    a.oval(-122, -12, 15, 15, ink);
    a.oval(-5, -12, 15, 15, ink);
    a.path("M28-35L162-28 231 14 26-24Z", "#ffdd8638", "");
    a.box(15, -36, 14, 10, 1, cream);
    a.box(-164, -35, 15, 7, 1, coral);
  });
}

// A shallow pool of cold light and the reflection of the refrigerator doors.
export function floor(a: Art, y: number, offset = 0) {
  a.at(0, y, 1, 0, () => {
    a.box(-160, 0, 1360, 300, 0, "#1b4e57");
    a.path("M-90 8L1040 3V51L399 244H-144Z", "#477c79", "");
    a.path("M-12 0H970L883 22H-60ZM543 183L967 103V280H703Z", "#173948", "");
    for (let i = -1; i <= 3; i++) {
      const x = i * 430 - (offset % 430);
      a.at(x, 0, 1, 0, () => {
        a.path("M31 13L382 17 338 63 83 89 254 64 24 66ZM19 90L248 79 41 99Z", "#92cdb980", "");
        a.path(
          "M91 24L281 21 243 26 85 29ZM52 55L141 55 127 60 46 58ZM265 38L355 34 321 42 282 41Z",
          mint,
          "",
        );
        a.path("M302 16L342 16 290 32 299 26 271 31Z", "#af7358", "");
      });
    }
    for (const v of [32, 82, 162]) a.box(-130, v, 1280, 1.7, 0, "#17283d9f");
    for (let i = -2; i <= 6; i++) {
      const x = i * 219 - (offset % 219);
      a.path("M" + x + " 0L" + (x + (x - 480) * 0.62) + " 240", "", "#112a3e96", 2);
    }
  });
}

// A narrow cold case is painted once and panned behind the characters. Fixed
// dimensions and a small set of stock arrangements bound the phone texture cost.
const cases = new Map<string, HTMLCanvasElement>();
const stock = ["#365d63", "#5d9d92", "#2b6370", "#985345", "#bf9d76", "#346871"];

function cabinet(a: Art, w: number, rows: number, seed: number) {
  const h = rows * 89 + 23;
  a.box(0, 0, w, h, 0, "#0c2030");
  a.box(8, 1, w - 16, h - 22, 0, petrol);
  const cols = Math.floor((w - 16) / 37);
  for (let row = 0; row < rows; row++) {
    const v = 78 + 89 * row;
    a.box(9, v - 67, w - 18, 63, 0, "#397476");
    a.box(9, v - 58, w - 18, 58, 0, "#1c515c");
    a.box(9, v - 38, w - 18, 38, 0, "#102e3f");
    for (let j = 0; j < cols; j++) {
      const batch = Math.floor(j / 3) + seed * 2 + row;
      const u = 8 + ((j + 0.5) * (w - 16)) / cols;
      const color = stock[(batch + row * 2) % stock.length]!;
      const type = (batch + seed) % 4;
      if ((seed * 2 + row * 5 + j) % 13 === 2) continue;
      a.at(u, v, 1, 0, () => {
        if (type === 0) {
          // Sloped milk carton with the folded seam still lit.
          a.path("M-15 0V-51L-7-63H8L15-52V0Z", color, "");
          a.path("M-15-51L-7-63H8L2-51Z", "#7dafa1", "");
          a.path("M8-63L15-52V0H3V-51Z", "#0922377a", "");
          a.path("M-6-63H7M-13-44H1", "", mint, 2);
          a.path("M-13-20L1-29V-17L-13-9Z", cream + "85", "");
        } else if (type === 1) {
          a.path("M-13 0V-38L-7-47V-59H7V-47L13-38V0Z", color, "");
          a.path("M-13-29H13V-12H-13Z", "#a2bca7", "");
          a.path("M2-59H7V-47L13-38V0H1Z", "#10203f60", "");
          a.box(-8, -61, 16, 5, 0, "#98cab2");
        } else if (type === 2) {
          a.path("M-11 0L-17-25H17L11 0ZM-11-27L-17-52H17L11-27Z", color, "");
          for (const b of [0, 27]) {
            a.box(-17, -24 - b, 34, 3, 0, "#acc8ae");
            a.box(-10, -16 - b, 12, 4, 0, "#edd5a775");
          }
        } else {
          a.box(-14, -47, 29, 47, 2, color);
          a.path("M-15-47H13V-44H-15ZM-11-24L7-37 12-31-1-20Z", "#a5c0ae", "");
          a.box(5, -43, 10, 44, 0, "#0a243555");
        }
      });
    }
    a.box(5, v - 9, w - 10, 19, 0, "#10263c9c");
    a.box(4, v, w - 8, 11, 0, "#112836");
    a.box(4, v, w - 8, 2, 0, "#518080");
    for (let j = 0; j < cols - 1; j += 3) {
      const x = j * 37 + 22;
      a.box(x, v + 1, 25, 7, 0, j === 0 && !row ? "#b47756" : "#7ca69b");
      a.box(x + 4, v + 3, 9, 2, 0, ink);
    }
  }
  a.path("M11 0L" + w * 0.48 + " 0L32 " + (h - 18) + "H12Z", "#80dcc315", "");
  a.box(12, 2, w - 24, 5, 0, "#b1d8be");
  a.box(8, 3, 4, h - 24, 0, "#91d1b8");
  a.box(w - 12, 5, 3, h - 32, 0, "#649c8e");
  a.box(8, h - 22, w - 16, 4, 0, petrol);
}

export function shelf(a: Art, x: number, y: number, w: number, rows: number, seed = 0) {
  const h = rows * 89 + 23;
  const key = [w, rows, seed].join("-");
  let layer = cases.get(key);
  if (!layer) {
    layer = document.createElement("canvas");
    layer.width = Math.ceil(w * 1.5);
    layer.height = Math.ceil(h * 1.5);
    const ctx = layer.getContext("2d")!;
    ctx.scale(layer.width / w, layer.height / h);
    cabinet(new Art(ctx), w, rows, seed);
    cases.set(key, layer);
  }
  a.c.drawImage(layer, x, y, w, h);
}

export function aisle(a: Art, offset: number) {
  a.box(-100, -90, 1200, 640, 0, ink);
  for (let i = -1; i <= 3; i++) {
    const x = i * 430 - (offset % 430);
    if (x < -535 || x > 1050) continue;
    const seed = (((i + 2 + Math.floor(offset / 430)) % 3) + 3) % 3;
    a.at(x, 0, 1, 0, () => {
      shelf(a, 0, -21, 425, 4, seed);
      a.box(0, 351, 425, 32, 0, "#0a1d2d");
      a.box(17, 355, 394, 3, 0, "#457679");
      a.path("M15 183L127 0H246L18 326ZM154 332L411 51V68L173 330Z", "#abe9ce12", "");
      a.path("M2-32H424V39L2 46Z", "#143442", "");
      a.box(21, 21, 381, 11, 0, "#6aaf9c");
      a.box(24, 23, 376, 6, 0, "#d9eece");
      a.box(355, 122, 11, 108, 3, ink);
      a.box(355, 125, 2, 108, 0, "#82ad9b");
      a.path("M5 330L419 302V349H5Z", "#1021334d", "");
    });
  }
  a.box(-90, 44, 1160, 326, 0, "#0a253b44");
  floor(a, 376, offset * 1.5);
}

export function counter(a: Art, x: number, y: number, w: number) {
  a.at(x, y, 1, 0, () => {
    a.box(9, 9, w - 18, 343, 0, ink);
    a.box(14, 36, w - 30, 293, 0, petrol);
    const v = w - 16;
    a.path("M14 34H" + v + "L" + (v - 47) + " 79 14 52Z", "#0e3140", "");
    a.path("M15 84H" + v + "V107H15ZM15 114H" + v + "V120H15Z", coral, "");
    a.path("M15 85H" + v + "V91H15Z", "#ebaa63", "");
    a.box(0, -1, w, 32, 2, "#0c1c2c");
    a.box(1, 0, w - 2, 14, 1, cream);
    a.box(2, 11, w - 4, 11, 0, "#7bada0");
    a.path("M8 16L118 12H152L127 15ZM16 18H66L45 21Z", "#355458", "");
    // A worn night-shift decal, with a misregistered red edge.
    a.at(w * 0.54, 100, 1, -0.11, () => {
      a.oval(-3, 0, 39, 39, coral);
      a.oval(0, 0, 38, 38, ink, cream, 3);
      moon(a, 0, 0, 1.13);
      a.path("M-16 35L7 28 4 39Z", "#5b8780", "");
    });
    a.path("M19 145L111 142 35 146ZM110 189L173 182 196 184Z", "#527671", "");
  });
}

export function scanner(a: Art, x: number, y: number, s: number, on = false) {
  a.at(x, y, s, 0, () => {
    a.path("M-56 0L-45-18 23-23 59-14 63 0Z", ink, "");
    a.path("M-43-17H34L53-12H-45Z", "#689390", "");
    a.path("M-5-17L11-90 43-87 28-14Z", "#91b2a4", ink, 4);
    a.path("M12-19L20-88 41-82 27-17Z", petrol, "");
    a.path("M-40-142L38-139Q68-132 62-102L57-84 32-71-31-76Z", cream, ink, 4);
    a.path("M58-114L59-95 52-84 30-73-18-78-29-96 37-92Z", "#85aea3", "");
    a.path("M-45-140L-16-137-11-72-35-72-48-81Z", ink, "");
    a.path("M-43-128L-35-123-31-91-40-87Z", on ? "#ff714b" : coral, "");
    a.box(-2, -130, 34, 10, 1, ink);
    a.box(0, -128, 29, 6, 1, on ? "#9dffb5" : petrol);
    for (let i = 0; i < 4; i++) a.box(i * 6, -105, 3, 11, 0, ink);
    if (on) a.glow(-39, -106, 52, "#f96b3ab3");
  });
}

export function can(a: Art, x: number, y: number, r: number, s = 1, i = 0) {
  a.at(x, y, s, r, () => {
    const dark = i % 3 === 1;
    a.path("M-20-33L20-33 23-29V28L19 33H-20L-23 29V-29Z", dark ? petrol : coral, ink, 3);
    a.path("M-22-17L22-24V-15L-22-6ZM-22 19L22 11V15L-22 23Z", dark ? mint : gold, "");
    a.path("M-21-31L-13-31-15 30-21 28Z", "#fff5d338", "");
    a.path("M9-31L20-32 22-28V27L17 31H9Z", "#0c213644", "");
    a.oval(0, 0, 15, 14, cream);
    a.path("M-6-1Q3-12 12-3 6 9-6 3L-11 8-12-5Z", ink, "");
    a.oval(7, -2, 1.4, 1.4, cream);
    a.path("M-24-34L23-35V-30L-24-29ZM-24 29L23 28V34L-24 35Z", "#a9ccbd", ink, 2);
    a.path("M-22-33H8M-20 31L0 31", "", cream, 2);
  });
}

export function banana(a: Art, x: number, y: number, r = 0) {
  a.at(x, y, 1, r, () => {
    a.path("M-46 1Q-15-6-12-31L-4-61L4-58Q-6-9 46-16Q40 3 11-4L3-8Q-13 9-46 1Z", "#ffbb3a", ink, 3);
    a.path("M-43 1L-19-9-8-27-12-7-19 0ZM6-21L17-9 38-13 30-7 12-9Z", "#d77a26", "");
    a.path("M-9-29Q-23-4-10 8L17 5Q1-7 0-24", "#ffcb55", ink, 3);
    a.path("M-6-58L-7-51 2-47 6-59 0-62Z", "#794125", ink, 2);
    a.path("M-7-24L-9-11-2 4-8 2-11-11ZM-1-37L2-19 15-12 4-23Z", cream, "");
  });
}

export function burst(a: Art, x: number, y: number, r: number, color = gold) {
  if (r <= 0) return;
  a.at(x, y, r / 100, 0, () => {
    a.path(
      "M-91-27L-35-28-57-71-22-34-5-94 10-37 57-78 36-32 59-39 43-20 103-13 42 5 79 33 23 23 29 61 9 35-26 99-21 33-69 66-38 16-110 41-49 0-77 2-39-9Z",
      color,
      "",
    );
    a.path(
      "M-97-67L-52-40-67-46ZM17-65L41-98 23-65ZM62 5L95 13 72 12ZM-68 57L-81 84-76 62Z",
      cream,
      "",
    );
  });
}

export function impact(a: Art, x: number, y: number, t: number, size = 1) {
  if (t < 0 || t > 0.46) return;
  const f = t / 0.46;
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4;
    const d = (35 + f * (95 + 25 * sin(i))) * size;
    a.at(x + d * cos(angle), y + d * sin(angle) + f * f * 37, (1 - f) * size, angle, () => {
      if (i % 3 === 0) a.star(0, 0, 10 + i, cream);
      else a.path("M-16-1L14-5 18 3Z", i % 2 ? gold : cream, "");
    });
  }
}
