import { Art, bump, cos, ease, ramp, sin, tau } from "./foley-film-art";

const night = "#140f2b",
  plum = "#321c48",
  pool = "#6ef3e2",
  paper = "#f0fff2",
  lemon = "#ffe077",
  rose = "#ef6271";
const arc = "M-102 0V-200Q-103-313 0-374Q103-313 102-200V0Z";
const signs = [-1, 1];

function crown(a: Art, x: number, y: number, size: number, turn: number, t: number) {
  a.at(x, y, size, turn, () => {
    a.path("M-34-37L-12-21 0-52 14-20 35-39 27 0Q0 6-27 0Z", "#cf722f", night, 3);
    a.path("M-34-37L-12-21 0-52 14-20 35-39 11-8H-25Z", lemon, "");
    a.path("M-28-9Q-3-5 27-10V-4Q0 2-27-3Z", "#ffcc4b", "");
    a.path("M-7-18L0-29 7-17 0-9Z", "#de425d", "");
    a.star(1, -50, 4 + 3 * (1 + sin(t * 5)), paper);
  });
}

function streaks(a: Art, x: number, y: number, n: number, s: number, color = lemon) {
  if (s <= 0) return;
  a.at(x, y, s, 0, () => {
    for (let i = 0; i < n; i++)
      a.at(0, 0, 1, (i * tau) / n, () =>
        a.path(i % 2 ? "M-5 57L0 90 4 64Z" : "M-3 61L7 128 4 61Z", color, ""),
      );
  });
}

// The sheet has a separate scalloped hem. Hands, cheeks and eyes use the same facial pivot.
function ghost(a: Art, t: number, x: number, y: number, size: number, angle = 0, fly = 0) {
  const boo = ease(t, 4.23, 4.52) * (1 - ease(t, 5.65, 5.95));
  const sniff = (0.5 - 0.5 * cos(6.28 * (t - 6.2))) * ease(t, 6.15, 6.4) * (1 - ease(t, 8, 8.3));
  const brace = ease(t, 8.3, 9.35) * (1 - ease(t, 9.48, 9.6));
  const sneeze = ease(t, 9.47, 9.6) * (1 - ease(t, 10.43, 11));
  const panic = ease(t, 16.31, 16.44) * (1 - ease(t, 23.25, 23.35));
  const bonk = ease(t, 23.25, 23.37) * (1 - ease(t, 23.39, 23.68));
  const dazed = t >= 23.35;
  const blink = bump(t, 3.75, 0.12) + bump(t, 15.45, 0.15);
  const eyesClosed = blink > 0.5 || sniff > 0.62 || brace > 0.5 || sneeze > 0.1;
  const turn = (t > 5.9 && t < 16.35 ? 1 : t < 18 ? 0 : -0.3) * 0.8;
  const gasp = Math.max(
    sniff * 0.6,
    boo * (0.79 + 0.12 * sin(t * 11)),
    panic * (0.9 + 0.08 * sin(t * 22)),
    sneeze,
  );
  const lift = Math.max(boo, panic);
  const stretch = 1 + sniff * 0.09 - brace * 0.18 + gasp * 0.08 + bonk * 0.28;
  const wave = 9 * sin(t * 6);
  a.at(
    x,
    y,
    size / stretch,
    angle,
    () => {
      a.glow(0, 0, 164, "#7bffe963");
      const hem = 90 + wave - 57 * fly;
      a.path(
        `M-79-7C-77-113 65-110 77-24C83 5 67 83 106 87Q82 123 54 97Q24 127-6 94Q-40 119-48 91Q-76 113 ${-109 - 110 * fly} ${hem}Q-75 57-79-7Z`,
        "#62c7c7",
        night,
        3,
      );
      a.path(
        `M-79-7C-77-113 65-110 77-24C81 12 70 82 105 87Q78 97 56 70Q19 102-3 79Q-24 98-54 74Q-80 95 ${-106 - 106 * fly} ${hem}Q-75 57-79-7Z`,
        paper,
        "",
      );
      a.path("M-64-6Q-65-58-14-68Q-55-50-64-6M41 66L64 84 68 89Z", "#b4ecda", "");
      // Cut-paper patch and stitches.
      a.path("M-64 60L-45 49-35 69-54 77Z", "#abe1d5", "");
      a.path("M-61 55L-56 62M-54 50L-50 56M-42 63L-36 59M-47 70L-44 77", "", "#51869e", 2);
      if (!dazed) crown(a, -27 + 4 * sin(9 * t), -63 - 6 * panic, 1, -0.32, t);
      for (const side of signs) {
        a.at(
          side * (68 + 5 * lift),
          37 - 16 * lift,
          side,
          -side * (0.24 + lift * 0.63 + sniff * 0.5 + 0.12 * sin(9 * t) + fly * 1.3),
          () => {
            a.path("M-1-16Q24-27 42-5Q51 11 22 18Q4 20-4 10", "#90d6d0", "");
            a.path("M-4-17Q28-27 42-5Q45 10 20 10L-14 3", paper, "");
          },
          1,
        );
      }
      a.at(turn * 29, -14 - 18 * brace + 4 * boo, 1, 0, () => {
        for (const d of signs) {
          a.oval(d * 41, 20, 15 + 6 * sniff, 7, panic > 0.4 ? "#95dadd" : "#ffaba0");
          a.at(
            d * 29,
            -4,
            d,
            0,
            () => {
              if (dazed) {
                a.path(
                  "M-8 5Q-13-12 0-13C19-14 16 15 1 12Q-7 12-6 2Q-3-7 3-3Q8 0 3 3",
                  "",
                  night,
                  4,
                );
              } else if (eyesClosed) {
                a.path("M10-10L-8 0 10 8", "", night, 5);
              } else {
                const eye = 1 + 0.53 * panic;
                a.oval(0, 0, 11 * eye, 17 * eye, night);
                a.oval(-4, -8, 4, 5, paper);
                a.oval(5, 6, 2, 2, pool);
              }
              if (boo > 0.1 || panic > 0.1)
                a.path(
                  boo > 0.1 ? "M-17-12L-20-21 13-32Z" : "M-12-32Q-2-46 9-32Q0-36-12-32",
                  night,
                  "",
                );
            },
            1,
          );
        }
        if (gasp > 0.05) {
          a.oval(0, 23 + 6 * gasp, 5 + 14 * gasp, 5 + 19 * gasp, night);
          a.oval(1, 24 + 18 * gasp, 3 + 8 * gasp, 2 + 4 * gasp, rose);
        } else if (dazed || brace > 0.2) a.path("M-11 27L-6 23 1 27 7 22 12 26", "", night, 3);
        else a.path("M-14 17Q0 34 14 17Q1 47-14 17", night, "");
        if (t > 6.17 && t < 9.5) a.oval(0, 6, 6 + sniff * 4, 5, rose);
        a.at(0, 73, 1, sin(9 * t) * 0.08, () => {
          a.path("M-30-11L0-3 28-12 24 15 0 5-25 15Z", "#b52e50", "");
          a.path("M-30-11L0-3 28-12 24 7 0 1-28 7Z", rose, "");
          a.oval(0, 2, 7, 8, lemon);
        });
      });
      if (dazed)
        for (let i = 0; i < 3; i++)
          a.star(cos(t * 4 + (tau * i) / 3) * 92, -93 + sin(t * 4 + (tau * i) / 3) * 12, 12, lemon);
    },
    size * stretch,
  );
}

function mouse(a: Art, t: number, x: number, y: number, size: number, run = 0) {
  const laugh = t > 27.45 ? Math.abs(sin((t - 27.45) * 14)) : 0;
  const hop = 12 * run * Math.abs(sin(18 * t)) + 11 * laugh;
  const squeak = t < 16 ? Math.abs(sin(15 * t)) : 0;
  a.shadow(x, y + 4, 61 * size);
  a.at(x, y - hop * size, size, run * 0.1 + laugh * 0.13, () => {
    a.path(
      `M-8-11Q-64 ${-1 - hop} -87 -21Q-116 ${-30 + sin(t * 13) * 15} -98 -55`,
      "",
      "#f1a28a",
      5,
    );
    for (const d of signs) {
      a.at(d * 17 + d * 16 * run * sin(18 * t), -2, 1, d * run * cos(18 * t), () =>
        a.oval(0, 0, 15, 6, "#f19281"),
      );
    }
    a.oval(-3, -27, 35, 27, "#a34a43", night, 3);
    a.oval(4, -23, 24, 20, "#ffc782");
    a.at(0, -61, 1, -0.12 - laugh * 0.13, () => {
      for (const d of signs) {
        a.oval(45 * d, -28, 30, 30, "#e18451", night, 3);
        a.oval(45 * d, -28, 22, 22, "#ffb89e");
        a.oval(42 * d, -24, 16, 17, rose);
      }
      a.path("M-47 3Q-42-38 2-37Q47-40 52 3Q45 22 11 35Q-28 29-47 3Z", "#df7751", night, 3);
      a.path("M-24 14Q-3 13 10 0Q26 12 41 12Q32 25 11 33Q-11 29-24 14Z", "#ffe6ad", "");
      if (laugh + squeak > 0) {
        a.oval(10, 17, 7 + 8 * laugh, 5 + 10 * laugh + 5 * squeak, night);
        a.oval(10, 20 + 7 * laugh, 5 + 5 * laugh, 2 + 4 * laugh, rose);
      }
      for (const d of signs) {
        const ix = d * 23 + 8;
        if (t > 27.45) a.path(`M${ix - 8} -3q8 -15 16 0`, "", night, 4);
        else {
          a.oval(ix, -6, 6, 9, night);
          a.oval(ix + 1, -10, 2.4, 2.4, paper);
        }
        a.at(
          d * 30 + 5,
          12,
          d,
          0,
          () => {
            a.path("M-6 0L40-11M-5 3L37 6M-3 7L31 19", "", "#ffc789", 4);
            a.path("M-6 0L40-11M-5 3L37 6M-3 7L31 19", "", night, 2);
          },
          1,
        );
      }
      a.oval(11, 6, 8, 6, night);
      a.oval(12, 4, 5, 3, rose);
      a.oval(14, 3, 2, 1.4, paper);
      if (laugh + squeak === 0) a.path("M6 13H16V21H6Z", paper, night, 1.6);
      const drop = ramp(t, 25.3, 26.12);
      if (drop > 0)
        crown(
          a,
          -2 + 90 * (1 - drop),
          -33 - 350 * (1 - drop ** 2) - 21 * bump(t, 26.27, 0.15),
          0.85,
          (drop - 1) * tau - 0.03 + sin(t * 30) * laugh * 0.11,
          t,
        );
    });
    for (const d of signs) a.oval(d * 13 + 5, -22 + 4 * sin(t * 16), 8, 6, "#f49b84", night, 2);
  });
}

function candle(a: Art, x: number, y: number, size: number, t: number, start: number) {
  const f = ease(t, start, start + 0.13);
  a.at(x, y, size, 0, () => {
    a.path("M-17 39H17L10 53H4V76L15 88H-15L-4 76V53H-10Z", "#ef9357", night, 2);
    a.path("M-10 39V0L11-2V39Z", "#eba57f", "");
    a.path("M-10 2L10-2 10 16Q6 25 4 13V6H-2V28Q-7 38-7 26Z", "#fff2ba", "");
    a.path("M0 3L-1-11", "", night, 3);
    if (!f) return;
    a.glow(0, -15, 152 * f, "#fa622c74");
    a.glow(0, -15, 56 * f, "#ffcf4f85");
    a.at(
      0,
      -6,
      f,
      0.1 * sin(t * 16 + x),
      () => {
        a.path("M0 0C-25-5 0-33 0-47Q2-31 11-23Q21-6 0 0", lemon, "");
        a.path("M0 0Q-14-3-2-25Q13-4 0 0", paper, "");
      },
      f * (1 + 0.08 * sin(t * 17 + y)),
    );
    streaks(a, 0, -24, 8, bump(t, start + 0.15, 0.145) * 0.7);
  });
}

function pane(a: Art, x: number, y: number, s: number) {
  a.at(
    x,
    y,
    s,
    0,
    () => {
      a.path(arc, "#7151ad", night, 38);
      a.path(arc, "", "#c28db4", 3);
      a.c.save();
      a.c.clip(new Path2D(arc));
      a.wash("#3e3579", "#ffa580", -380, 0);
      a.glow(-27, -210, 130, "#ffd6b9bd");
      a.oval(-27, -210, 60, 60, "#fff4c6");
      for (let i = 0; i < 11; i++)
        a.star(((67 * i) % 201) - 94, -332 + ((137 * i) % 194), i % 2 ? 5 : 3, paper);
      // Distant turrets cut into the moon.
      a.path(
        "M-115-80L-79-111V-160H-88L-63-216-47-160H-52V-80L-2-132 33-108V-175H27L54-278 80-175H72V-122L110-99V2H-114Z",
        "#60518f",
        "",
      );
      a.path("M-110-47Q-40-127 9-72L28-163 52-68Q78-106 110-88V8H-110Z", "#342251", "");
      for (const dx of [-65, 48, 56]) a.box(dx, -151, 4, 11, 0, lemon);
      a.path(
        "M0 1V-174Q-6-232-108-253M0-174Q4-230 108-253M-110-100H110M-110-251Q-51-251 0-312Q54-251 110-251",
        "",
        night,
        8,
      );
      a.oval(0, -261, 23, 23, "", night, 6);
      a.star(0, -261, 11, lemon);
      a.c.restore();
      a.path("M-125 0H125L117 12H-117Z", night, "");
      a.path("M-125 0H125L120 4H-123Z", "#bf84ab", "");
    },
    s,
  );
}

function hall(a: Art, t: number, scroll = 0) {
  a.box(-100, -100, 1160, 700, 0, plum);
  a.glow(480, 225, 590, "#9d64ad75");
  for (let i = -1; i <= 2; i++) {
    const x = 480 + i * 440 - (scroll % 440);
    if (x < -250 || x > 1210) continue;
    pane(a, x, 368, 0.96);
    a.at(x, 0, 1, 0, () => {
      a.path("M-232 0H-208V418H-232ZM-220 173Q-199 28 0-45Q200 28 220 173V-50H-220Z", night, "");
      a.path("M-205 123Q-177 13 0-30Q177 13 205 123M-208 400V146H-234", "", "#945784", 3);
      a.path("M-248 131H-192L-207 151H-233ZM-231 383L-249 415H-187L-207 383Z", "#79466e", night, 3);
      for (const d of signs)
        a.at(
          d * 156,
          12,
          d,
          0,
          () => {
            a.path("M-14-27H28V238L11 211-4 258-21 211-35 238Z", "#711c48", night, 4);
            a.path("M-25 70V200L-5 222 17 200V52", "", "#dd7a69", 3);
            a.star(-4, 165, 14, "#ec9c68");
          },
          1,
        );
    });
  }
  a.box(-100, 414, 1160, 200, 0, night);
  for (let i = -5; i < 11; i++)
    a.at(i * 128 - (scroll % 128), 415, 1, 0, () =>
      a.path("M0 0H124L160 122H-35Z", "#664465", "", 2),
    );
  a.path("M-60 428H1020V518H-60Z", "#691a45", "");
  a.path("M-60 434H1020M-60 510H1020", "", "#e6925d", 3);
  for (let i = 0; i < 17; i++)
    a.at(i * 64 - (scroll % 64), 498, 1, 0, () => a.path("M-15 0L0-6 15 0 0 6Z", "#d0765e", ""));
  for (let i = 0; i < 30; i++)
    a.oval(
      ((i * 137 + 8 * t) % 980) - 8,
      410 - ((i * 49 + t * 11) % 400),
      (i % 3) + 1,
      1.4,
      "#f8bc9a78",
    );
}

// A split, pointed gate. The two carved leaves pivot away from the centre.
function entry(a: Art, t: number) {
  const open = ease(t, 0.48, 1.54),
    push = ease(t, 0.13, 3);
  a.at(480, 262, 1 + push * 0.37, -0.02 * (1 - push), () => {
    a.box(-560, -340, 1120, 680, 0, night);
    for (let row = 0; row < 8; row++) {
      for (let i = 0; i < 8; i++)
        a.box(
          -652 + (row % 2) * 72 + i * 156,
          -300 + row * 76,
          150,
          71,
          8,
          row % 2 ? "#392046" : "#43244c",
        );
    }
    a.at(0, 222, 1.29, 0, () => {
      a.path(arc, "#3f2351", night, 49);
      a.path(arc, "", "#b86b8c", 32);
      a.path(arc, "", night, 24);
      a.path(arc, "", "#764275", 16);
      a.path(arc, "", night, 6);
      a.c.save();
      a.c.clip(new Path2D(arc));
      a.wash("#141132", "#58356a", -375, 0);
      pane(a, 0, -70, 0.57);
      a.path("M-44-69L-119 12H116L45-69Z", "#d77cbc50", "");
      a.path("M-19-68L-72 9H72L19-68Z", "#903054", "");
      if (t > 1.65) ghost(a, t, 0, -89 - 34 * push, 0.12 + 0.57 * ease(t, 1.68, 2.9));
      for (const d of signs)
        a.at(
          d * 103,
          0,
          d * (1 - 0.9 * open),
          0,
          () => {
            a.path("M-103-400H13V0H-103Z", "#741b39", night, 4);
            for (let i = 0; i < 4; i++) {
              a.box(-99 + i * 25, -376, 19, 370, 0, i % 2 ? "#9f2d46" : "#8b213f");
              a.box(-99 + i * 25, -376, 1.5, 370, 0, "#cc4b4b");
            }
            a.path("M0-247L-64-238-82-226 0-222ZM0-62L-85-51-62-41 0-37Z", night, "");
            for (const dy of [-235, -50])
              for (const dx of [-40, -14]) a.oval(dx, dy, 4, 4, "#d17549");
            a.path("M-76-187L-55-149-76-114-96-149Z", "#d17a40", night, 3);
            a.oval(-76, -139, 13, 20, night, lemon, 4);
            a.oval(-76, -157, 6, 6, "#ffb849", night, 2);
          },
          1,
        );
      a.c.restore();
    });
    a.path("M-500 227H500V299H-500Z", night, "");
    a.path("M-114 224H114L250 300H-250Z", "#571132", "");
    for (const d of signs) candle(a, 201 * d, -30, 1.42, t, -1);
  });
  for (let i = 0; i < 14; i++) {
    const f = ramp(t, 1.5 + 0.049 * i, 2.2 + 0.05 * i);
    if (f === 0 || f === 1) continue;
    const d = i % 2 ? -1 : 1;
    const x = 480 + d * (((i * 37) % 75) + f ** 2 * 796);
    const y = 235 - i * 8 - 140 * f + sin(10 * f + i) * 34;
    a.at(x, y, 0.08 + f ** 2 * 1.9, d * (0.1 - 0.53 * f), () => {
      for (const side of signs)
        a.at(
          0,
          0,
          side,
          0,
          () => {
            a.path("M3-4Q41-51 79-41Q54-28 66-5Q43-19 36 5Q22-6 9 15Z", night, "");
          },
          sin(f * 17 + i) * 1.2,
        );
      a.path("M-14-23L-3-14 7-14 17-22 12 3 0 20-11 5Z", night, "");
      a.oval(-5, -6, 3, 2, lemon);
      a.oval(5, -6, 3, 2, lemon);
    });
  }
}

function greeting(a: Art, t: number) {
  const advance = ease(t, 2.91, 4.36),
    jump = bump(t, 4.5, 0.32);
  hall(a, t, 246);
  const sz = 0.95 + 0.57 * advance + 0.15 * jump;
  a.shadow(480, 460, 123);
  ghost(a, t, 480, 288 + 12 * cos(t * 4) - 30 * jump, sz, 0.08 * sin(6 * t));
  for (const d of signs) {
    for (let i = 0; i < 3; i++)
      candle(a, 480 + d * (417 - 65 * i), 352 + i * 46, 1.1, t, 3.1 + i * 0.29);
    a.at(
      480 + d * 206,
      241,
      d,
      0,
      () => {
        const power = ease(t, 4.32, 4.6) * (1 - ease(t, 5.43, 5.89));
        for (let i = 0; i < 3; i++)
          a.at(0, 0, power, i * 0.5 - 0.46, () => {
            a.path("M0-4L76-22 91-8 17 6Z", lemon, "");
          });
      },
      1,
    );
  }
}

function tickle(a: Art, t: number) {
  const tremor = sin(t * 46) * 3 * ease(t, 6.2, 8.8);
  hall(a, t);
  const press = ease(t, 8.23, 9.42);
  const blow = ease(t, 9.45, 9.85);
  const scale = 2.03 + 0.225 * press - 0.62 * blow;
  const x = 411 - 155 * blow + 58 * press + tremor;
  const y = 291 + 6 * sin(t * 7) + 6 * press - 23 * blow;
  ghost(a, t, x, y, scale, -0.24 * press + 0.49 * blow + 0.034 * sin(t * 10));
  const drift = ease(t, 5.87, 6.33),
    fly = ease(t, 8.35, 9.34);
  const touch = drift * (1 - fly);
  const fx = 891 - 422 * drift + 628 * fly;
  const fy = 165 + 110 * drift + 6 * sin(t * 12) * touch - 125 * fly;
  a.at(fx, fy, 1.43, 0.6 - 0.06 * touch + 0.14 * sin(t * 13) + fly * tau, () => {
    a.path(
      "M0 0C50-27 69-106 177-94L154-73L181-79Q146-20 103-10L107-22L89-9Q46 10 0 0Z",
      "#ef5d86",
      night,
      2,
    );
    a.path("M0 0C50-27 69-106 177-94Q105-48 0 0Z", "#ffb39c", "");
    a.path("M-8 2Q64-17 146-75M66-26L109-37M92-43L109-68", "", "#fff0c5", 2);
  });
  if (blow > 0)
    for (let i = 0; i < 12; i++) {
      const u = (t * 1.74 + i * 0.155) % 1;
      const dy = sin(i * 3.64);
      a.at(
        x + 36 + 637 * u,
        y + 29 + dy * (28 + 232 * u),
        blow,
        dy * 0.32,
        () => {
          a.path("M0 0Q64-31 190-8C117-12 89-13 13 7Z", "#c5f7eab2", "");
        },
        0.65 + u,
      );
    }
}

function helmet(a: Art, t: number, x: number, y: number, s: number, r: number) {
  a.at(x, y, s, r, () => {
    a.path("M2-43Q-14-128-97-75Q-124-53-113-18L-93-43-101-16Q-61-76-9-34Z", "#bd2b60", night, 3);
    a.path("M2-43Q-14-128-97-75Q-36-92 2-43", "#ff8182", "");
    a.path("M-10-36L-20-64 8-56 4-34Z", lemon, night, 3);
    a.path("M-54 31Q-69-48-5-45Q50-41 53 8L51 48H-47Z", "#69689e", night, 4);
    a.path("M-22 3Q-30-52 13-41Q47-33 53 5Z", "#acaad9", "");
    a.path("M-54-3L-86 10-37 50 30 42 38-1Z", "#5d5596", night, 4);
    a.path("M-86 10L-39 18V48L-86 10", "#acaad9", "");
    a.path("M-86 10L-38 15 33 0-37 10Z", paper, "");
    for (let i = 0; i < 4; i++) a.box(-28 + i * 11, 19 - i * 2, 5, 19, 2, night);
    a.oval(33, 6, 7, 7, lemon, night, 2);
    if (t >= 14.6) a.star(-26, 4, 7 + 3 * sin(10 * t), paper);
  });
}

// Each section of the suit has a different release time, gravity arc and bounce.
function armour(a: Art, t: number) {
  const shake = ease(t, 11.1, 11.5) * (1 - ease(t, 12.35, 12.7));
  const crack = bump(t, 13.08, 0.26);
  a.at(480 + shake * 10 * cos(31 * t), 269 + 8 * crack * sin(t * 34), 1, 0, () => {
    a.c.translate(-480, -269);
    hall(a, t, 192);
    // The last ripple reaches the iron suit a beat after the sneeze.
    for (let i = 0; i < 5; i++) {
      const u = ramp(t, 10.92 + i * 0.085, 11.34 + i * 0.085);
      a.at(-135 + 1250 * u, 149 + i * 53, sin(u * Math.PI), 0.1 * sin(i), () => {
        a.path("M-160 0Q85-52 135 13Q23-24-160 0", "#c5f7eab2", "");
      });
    }
    a.shadow(523, 455, 214);
    for (let i = 0; i < 10; i++) {
      const f = ramp(t, 12.3 + i * 0.093, 12.95 + i * 0.093);
      const side = i % 2 ? 1 : -1,
        part = Math.floor(i / 2);
      const dx = (56 + 64 * part) * side * f;
      const fall = sin(f * Math.PI);
      const oy = 402 - 60 * part;
      const y =
        oy +
        (443 - oy) * f * f -
        112 * fall +
        14 * side * f -
        24 * Math.abs(sin(f * 12)) * (1 - f) * f;
      const x = 516 + side * (part >= 2 ? 100 : 43) + dx;
      a.at(
        x,
        y,
        side,
        f * side * (part + 3.8) + 0.09 * shake * sin(t * 24 + part),
        () => {
          a.path("M-31-42L31-27 25 21 36 41-34 39-25 22Z", "#7874a2", night, 4);
          a.path("M10-33L31-27 25 21 36 41 1 39Z", "#aaa9db", "");
          a.path("M-32 21H30L32 30H-32Z", "#d99263", night, 3);
          a.oval(0, 25, 4, 4, lemon);
        },
        1,
      );
    }
    const f = ramp(t, 12.35, 13.17);
    a.at(
      518 + 166 * f,
      230 + 165 * f * f - 50 * sin(f * 3.14),
      1,
      -4.14 * f + 0.16 * sin(t * 22) * shake,
      () => {
        a.path(
          "M-107-57Q-93-95-49-72L0-56 56-73Q103-86 116-44L79-12 58 53 0 91-62 51-80-14Z",
          "#585182",
          night,
          5,
        );
        a.path("M0-56L49-70Q95-86 116-44L79-12 58 53 0 91Z", "#9b9ec8", "");
        a.path("M-76-29L0 6 79-25 78-5 0 23-77-8Z", "#e99565", night, 3);
        a.star(0, 6, 25, lemon);
      },
    );
    const h = ramp(t, 12.57, 13.38);
    const bounce = ramp(t, 13.38, 14.22);
    const y =
      108 + 298 * h * h - 66 * sin(h * 3.14) - 66 * Math.abs(sin(bounce * tau)) * (1 - bounce);
    helmet(
      a,
      t,
      517 - 124 * h,
      y,
      1.04,
      -tau * h + 0.24 * shake * sin(t * 18) + sin(bounce * tau) * 0.22,
    );
    for (let i = 0; i < 6; i++) {
      const age = ramp(t, 12.84 + i * 0.21, 13.26 + i * 0.21);
      streaks(a, 227 + ((i * 233) % 481), 422, 8, 2.6 * age * (1 - age));
    }
  });
}

function reveal(a: Art, t: number) {
  a.at(480, 424, 2.8, 0, () => {
    a.c.translate(-480, -424);
    hall(a, t, 192);
  });
  const f = ease(t, 14.58, 15.19);
  const tilt = ease(t, 14.71, 15.58);
  a.shadow(458, 468, 294);
  mouse(a, t, 456 + 169 * tilt, 449, 1.87);
  helmet(a, t, 474 - 211 * tilt, 313 - 95 * f + 60 * tilt ** 4, 2.84, -tilt * 1.44);
  if (t > 15.25) streaks(a, 681, 335, 5, bump(t, 15.44, 0.2) + bump(t, 15.86, 0.2));
}

function fright(a: Art, t: number) {
  const f = ease(t, 16.32, 16.55);
  const jump = bump(t, 16.57, 0.24);
  a.box(0, 0, 960, 540, 0, "#541542");
  a.glow(480, 300, 470, "#d02c43d9");
  streaks(a, 481, 276, 33, 3.47 + 0.2 * sin(t * 17), "#9b1e4c");
  streaks(a, 499, 239, 17, f * (2.71 + 0.34 * sin(t * 27)), rose);
  ghost(
    a,
    t,
    454 + 61 * f,
    311 - 30 * f - 16 * jump,
    1.5 + 0.29 * f + 0.08 * jump,
    -0.13 * f + 0.056 * sin(t * 27),
  );
  mouse(a, t, 148, 559, 1.69);
}

function bell(a: Art, t: number, x: number) {
  const elapsed = Math.max(0, t - 23.35);
  const turn = -0.72 * sin(6.45 * elapsed) * Math.exp(-1.1 * elapsed);
  a.at(x, -26, 1, turn, () => {
    a.oval(0, 110, 25, 32, night, "#df7844", 14);
    a.box(-9, 0, 18, 105, 9, night);
    a.path(
      "M-40 129H40V148Q96 170 97 250Q98 306 144 333L141 356H-144L-145 333Q-95 301-99 245Q-96 171-40 148Z",
      "#b45739",
      night,
      5,
    );
    a.path("M-39 148Q-96 173-99 245Q-97 302-144 333H20Q-8 210 47 154Z", "#f7993f", "");
    a.path(
      "M-11 150Q-51 178-58 239L-77 241Q-73 174-11 150M-59 247L-53 270-76 279-79 252Z",
      lemon,
      "",
    );
    a.path("M-120 310H116L128 320H-132ZM-94 217H94V226H-94Z", "#ffbc4d", night, 2);
    a.path("M-142 333H141Q61 296-142 333", lemon, "");
    for (let i = -2; i <= 2; i++) a.star(i * 41, 268, 12, lemon);
    a.oval(0, 353, 144, 27, night, "#f39340", 6);
    a.oval(0, 351, 127, 17, "#49203d");
    a.oval(-93 * sin(10 * elapsed) * Math.exp(-elapsed), 369, 31, 32, "#d77938", night, 4);
    a.star(-55, 228, 9 + 5 * sin(t * 9), paper);
  });
}

function chase(a: Art, t: number) {
  const low = 1 - ease(t, 18.99, 19.66),
    end = ease(t, 22.1, 23.2);
  const u = ramp(t, 17.93, 23.37);
  const scroll = 3036 * (1 - (1 - u) ** 1.68);
  a.at(318 + 153 * low, 377 - 80 * low + 7 * low * sin(t * 24), 1 + low * 1.13, -0.05 * low, () => {
    a.c.translate(-318, -377);
    hall(a, t, scroll);
    const mx = 240 + 34 * cos(t * 4) - 60 * end,
      my = 451;
    const x = 596 + 63 * cos(t * 4) * (1 - end) - 146 * end + 87 * ease(t, 23.07, 23.35);
    const y = 253 + (79 * sin(t * 6) + 25 * cos(t * 4)) * (1 - end);
    a.shadow(x, 438, 107);
    ghost(a, t, x, y, 1.07, -0.22 + 0.28 * cos(6 * t) * (1 - end), 1);
    mouse(a, t, mx, my, 0.9 + low * 0.24, 1);
    for (let i = 0; i < 7; i++) {
      const v = (t * 3 + i * 0.26) % 1;
      a.oval(mx - 54 - v * 157, my - v * (20 + 27 * sin(i * 3.65)), v * 11, 5 * v, "#e8aec4b3");
      a.path(`M${x - 76 - v * 224} ${y + i * 28 - 113}l-102 -6 56 7Z`, pool, "");
    }
    if (t > 21.64) bell(a, t, 738 + 510 * (1 - end));
    // Nearby pillars pass faster than the distant windows.
    if (t < 22.18) {
      const px = 1240 - ((scroll * 1.83) % 1600);
      a.path(`M${px} -50h85v650h-85ZM${px - 35} 30h154l-31 53H${px - 10}Z`, night, "");
      a.box(px + 10, -50, 5, 640, 0, "#3d224a");
    }
  });
}

function crash(a: Art, t: number) {
  const rebound = ease(t, 23.35, 23.9);
  const slow = ease(t, 23.87, 24.52);
  const shake = (1 - rebound) * cos(t * 52);
  const closer = ease(t, 24.53, 25.2);
  const drift = ease(t, 26.1, 27.2);
  a.at(476 + 9 * shake, 270 + 7 * shake, 1 + 0.46 * closer, 0, () => {
    a.c.translate(-476 + 133 * closer, -270 - 66 * closer);
    hall(a, t, 3036);
    bell(a, t, 738);
    streaks(a, 598, 229, 12, bump(t, 23.51, 0.23) * 1.94);
    const x = 537 - 366 * rebound;
    a.shadow(x, 429, 83);
    ghost(
      a,
      t,
      x,
      253 - 78 * rebound + 149 * slow + 11 * sin(6 * t),
      1.07,
      -0.22 + 0.42 * rebound + 0.09 * sin(t * 5),
      1 - rebound,
    );
    mouse(
      a,
      t,
      180 + 228 * slow + 6 * drift,
      451,
      0.9 + 0.23 * rebound + 0.21 * drift,
      Math.max(1 - rebound, slow * (1 - slow) * 4),
    );
    if (t < 25.3) {
      const f = ramp(t, 23.35, 25.3);
      crown(a, 474 + 34 * f, 173 - 747 * f + 268 * f ** 2, 1.1, f * 3 * tau, t);
    }
    if (t > 26.12) streaks(a, 402, 316, 9, bump(t, 26.31, 0.23) * 1.21);
  });
}

function royal(a: Art, t: number) {
  hall(a, t, 3036);
  a.path("M362 0H709L871 513H168Z", "#ffd38921", "");
  a.glow(538, 264, 318, "#f3b95469");
  const laugh = ease(t, 27.44, 27.71);
  ghost(a, t, 195, 278 + 6 * sin(5 * t), 1.1, -0.18 + 0.06 * cos(7 * t));
  mouse(a, t, 547, 478, 2.82 + 0.12 * ease(t, 27.3, 29.95));
  for (let i = 0; i < 20; i++) {
    const u = 1.97 + (4.92 * i) / 20;
    const r = 139 + 65 * cos(i * 8 + t * 4);
    a.star(
      572 + cos(u) * (153 + r),
      257 + sin(u) * (94 + r),
      laugh * (6 + 5 * sin(t * 8 + i)),
      lemon,
    );
  }
  for (const d of signs)
    for (let i = 0; i < 2; i++) candle(a, 480 + d * (470 - i * 59), 384 + i * 66, 1.61, t, 0);
}

// All poses come from the screening clock. A practice clip can begin at any cue.
export function drawGhostFilm(ctx: CanvasRenderingContext2D, ms: number) {
  const a = new Art(ctx);
  const t = Math.max(0, Math.min(29999, ms)) / 1000;
  ctx.save();
  ctx.setTransform(ctx.canvas.width / 960, 0, 0, ctx.canvas.height / 540, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  a.box(0, 0, 960, 540, 0, night);
  if (t < 2.91) entry(a, t);
  else if (t < 5.92) greeting(a, t);
  else if (t < 11.03) tickle(a, t);
  else if (t < 14.47) armour(a, t);
  else if (t < 16.19) reveal(a, t);
  else if (t < 17.93) fright(a, t);
  else if (t < 23.35) chase(a, t);
  else if (t < 27.15) crash(a, t);
  else royal(a, t);
  // The wings and proscenium stay fixed at the edge of the stage.
  for (const side of signs)
    a.at(
      480,
      0,
      side,
      0,
      () => {
        a.path("M365 0Q475 54 481 163V0ZM398 541Q460 522 481 450V541Z", night, "");
        a.path("M398 2Q464 28 480 109M428 541Q465 525 480 486", "", "#b76651", 3);
        a.star(452, 20, 9, lemon);
        a.star(462, 523, 6, lemon);
      },
      1,
    );
  a.finish();
  ctx.restore();
}
