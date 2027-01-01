import { Art, bump, cos, ease, ramp, sin, tau } from "./foley-film-art";

const milk = "#fff6ce",
  navy = "#122442",
  rose = "#ec385d",
  red = "#a82757",
  mint = "#90f3db";

// The sea is painted in translucent layers, from the surface to the near reef.
// All movement is relative to the playhead, including the bubbles and the current.
function shine(a: Art, x: number, y: number, r: number, color: string) {
  const g = a.c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  a.oval(x, y, r, r, g);
}

function star(a: Art, x: number, y: number, r: number, angle = 0) {
  a.at(x, y, r / 20, angle, () =>
    a.path("M0 -25Q2 -2 19 0Q2 2 0 25Q-2 2 -19 0Q-2 -2 0 -25", milk, ""),
  );
}

function bubble(a: Art, x: number, y: number, r: number) {
  a.at(x, y, r / 20, 0, () => {
    a.oval(0, 0, 19, 19, "#caffff1f", "#cff8ff9e", 1.3);
    a.path("M-14 0Q-14 -11 -3 -14", "", milk, 3);
    a.oval(10, 10, 2.5, 2.5, mint);
  });
}

function coral(a: Art, t: number, x: number, y: number, s: number, dark: boolean) {
  a.at(x, y, s, 0.048 * sin(t * 2 + x), () => {
    const tone = dark ? "#112952" : "#cc5770";
    for (let i = -2; i <= 2; i++) {
      const h = 116 + 32 * sin(i * 5 + x) + 20 * (2 - Math.abs(i));
      a.at(i * 9, 0, 1, i * 0.37 + sin(i + t * 2) * 0.08, () => {
        const p = "M0 0Q-16 -38 -5 -62T0 -" + h + "M-7 -51Q20 -63 18 -88M-1 -80Q-20 -85 -21 -108";
        a.path(p, "", tone, 16);
        a.path(p, "", dark ? "#184466" : "#ff936c", 9);
        for (const side of [-1, 1])
          a.oval(19 * side, side === 1 ? -88 : -108, 5, 7, dark ? "#20928d" : "#ffe08b");
      });
    }
  });
}

function water(a: Art, t: number, chase: boolean) {
  const drift = chase ? (t - 19) * 178 : 0;
  a.box(0, 0, 960, 540, 0, a.wash("#35cdd1", "#063467"));
  shine(a, 365, 24, 515, "#ecffd494");
  for (let i = 0; i < 9; i++) {
    const x = i * 145 - 150 + sin(t * 0.9 + i * 7) * 48;
    a.path(`M${x} 0h${36 + 20 * cos(i)}l-130 515h-154Z`, "#d7fff214", "");
  }
  for (let i = 0; i < 38; i++) {
    const x = ((i * 179 + sin(i + t) * 26 + 1200) % 1150) - 80;
    a.oval(
      x,
      ((i * 71) % 59) - 7 + sin(i * 7 + t * 2) * 7,
      18 + 12 * cos(i),
      2 + 1.2 * sin(i),
      "#daffff54",
    );
  }
  for (let i = 0; i < 17; i++) {
    const x = ((i * 101 + 1800 - drift * 0.17) % 1717) - 220;
    const h = 86 + 65 * sin(i * 31) + 63 * cos(i * 16);
    a.oval(x, 567, 132, Math.max(100, 148 + h), "#08548757");
    for (let j = 0; j < 3; j++) {
      a.at(x + j * 25, 430 - h * 0.56, 1, 0.22 * sin(t + i + j), () => {
        a.path("M0 99Q-36 -31 0 -71Q34 -30 0 99", "#064a7540", "");
      });
    }
  }
  a.path("M-5 437Q142 382 379 429T965 433V545H-5Z", a.wash("#67b7bf", "#183d73", 408, 540), "");
  a.path("M-5 472Q210 409 520 459T965 447L965 545H-5Z", a.wash("#e4cf99", "#53999f", 438, 564), "");
  for (let i = 0; i < 74; i++) {
    const x = (1920 + 73 * i - drift) % 960,
      y = 456 + ((17 * i) % 85);
    a.oval(x, y, 2 + (i % 9), 1.5 + (i % 2), i % 2 ? "#ffe6ad99" : "#2577934f");
  }
  for (let i = 0; i < 6; i++) {
    const x = ((i * 442 + 2652 - drift * 0.7) % 2652) - 100;
    coral(a, t, x, 476, 0.48 + 0.25 * sin(i * 9), false);
  }
  for (let i = 0; i < 47; i++) {
    const x = ((i * 47 + 1024 + 22 * sin(t * 1.7 + i * 3) - drift * 0.55) % 1024) - 28,
      y = 570 - ((i * 97 + t * (17 + (i % 8) * 6)) % 600);
    if (i % 5 === 0) bubble(a, x, y, 6 + (i % 7));
    else a.oval(x, y, 1 + (i % 3), 1 + (i % 3), "#b4fffbd9");
  }
}

function frame(a: Art, t: number) {
  for (const side of [-1, 1]) {
    a.at(
      side === 1 ? 0 : 960,
      551,
      side,
      0,
      () => {
        coral(a, t, 4, 6, side === 1 ? 1.35 : 1.06, true);
        for (let j = 0; j < 9; j++) {
          a.at(j * 20, 8, 1, 0.55 * sin(j + t * 1.3), () => {
            const h = 55 + 110 * (1 - j / 9) ** 2 + 23 * sin(j * 4);
            a.path(
              `M-10 15Q-55 -${h * 0.7} -12 -${h}Q32 -${h * 0.64} 4 15Z`,
              j % 2 ? "#0e4161" : "#11355a",
              "",
            );
            a.path(`M-4 0L-14 -${h * 0.77}L3 -1`, "#1a757c", "");
          });
        }
        for (let i = 0; i < 11; i++) a.oval(i * 26, 7, 42, 12 + 45 * (1 - i / 11), navy);
      },
      1,
    );
  }
}

function pearl(a: Art, x: number, y: number, r: number, t: number) {
  shine(a, x, y, r * 2.2, "#fff8e2df");
  a.at(x, y, r / 40, t * 0.8, () => {
    const g = a.c.createRadialGradient(-11, -14, 2, 0, 0, 40);
    for (const [i, c] of ["#ffffff", "#fff1ce", "#ffbaca", "#aaa3ec", "#fffdf0"].entries())
      g.addColorStop(i * 0.25, c);
    a.oval(0, 0, 40, 40, g, milk, 2.5);
    a.oval(-16, -16, 10, 8, "white");
    a.oval(18, 13, 7, 4, mint);
    star(a, 28, -27, 10 + 9 * (1 + cos(t * 9)) * 0.5);
  });
}

function shell(a: Art, x: number, y: number, s: number, open: number) {
  a.at(x, y, s, 0, () => {
    a.oval(0, 4, 190, 19, "#25185e38");
    a.at(
      0,
      -45,
      1,
      -0.015,
      () => {
        for (let j = -4; j <= 4; j++) {
          a.at(0, 0, 1, j * 0.31, () => {
            a.oval(0, -104, 41, 105, a.wash("#ffafa4", "#ab3d7b", -210, 0), "#ffdbb3", 3);
            a.oval(0, -111, 28, 84, a.wash("#ffcfaa", "#f56988", -192, 0));
            a.path("M0 -177Q11 -164 0 -66Q-14 -162 0 -177", "#fffac65e", "");
          });
        }
      },
      0.2 + 0.95 * open,
    );
    a.path(
      "M-186 -88Q-123 34 0 0Q130 26 186 -88Q0 -155 -186 -88",
      a.wash("#ffa79d", "#b63379", -84, 20),
      "#ffe0a4",
      4,
    );
    for (let i = -4; i <= 4; i++)
      a.oval(i * 35, -56, 21, 54 - 1.6 * i * i, i % 2 ? "#ff8390" : "#ff9f92");
    a.oval(0, -91, 182, 34, "#bd4874", milk, 6);
    a.oval(0, -84, 158, 23, "#773566");
    if (open < 0.9) {
      a.at(
        0,
        -120,
        1,
        0,
        () => {
          a.oval(0, 26, 183, 47, a.wash("#fff0bf", "#f16784", -28, 65), milk, 4);
          for (let i = -4; i <= 4; i++) {
            a.oval(i * 37, 21, 24, 43 - i * i, i % 2 ? "#ffb09a" : "#ff907e");
          }
        },
        1 - open / 0.9,
      );
    }
  });
}

function claw(a: Art, snap: number) {
  a.oval(0, 4, 33, 29, red);
  a.oval(-2, 0, 32, 27, rose);
  for (const d of [-1, 1]) {
    a.at(
      0,
      0,
      d,
      d * snap * 0.41,
      () => {
        a.path(
          "M0 1Q-8 -29 2 -51Q48 -30 25 14L4 10L6 -4Z",
          a.wash("#ffb643", "#ff4741", -51, 5),
          "",
        );
        a.path("M8 -38Q25 -27 23 -20", "", milk, 3.5);
      },
      1,
    );
  }
}

function crab(a: Art, t: number, x: number, y: number, s: number, tilt: number, panic = false) {
  const clap = t >= 4.25 && t < 5.94,
    dance = t >= 27.4;
  const beat = sin((t - 4.3) * 17);
  const snap = clap ? 0.52 + 0.5 * beat : dance ? 0.5 + 0.46 * sin(t * 13) : 0.62;
  const shout = panic || (t >= 16.32 && t < 18);
  a.at(x, y, s, tilt, () => {
    for (const side of [-1, 1]) {
      a.at(
        0,
        0,
        side,
        0,
        () => {
          for (let i = 0; i < 3; i++) {
            const phase = t * (dance ? 14 : 19) + side + i * 2;
            const knee = 44 + 16 * i + 6 * sin(phase),
              foot = 46 + 25 * i + 14 * cos(phase);
            a.path(
              `M${20 + 13 * i} 12L${knee} ${40 - i * 9}L${foot} ${64 + 9 * sin(phase) - i * 6}`,
              "",
              red,
              11,
            );
            a.oval(knee, 40 - i * 9, 6, 6, "#ff7a49");
          }
          const u = dance ? sin(t * 12 + side) : clap ? beat * 0.6 : 0.3 * sin(t * 5);
          const handY = (dance || panic ? -80 : clap ? -56 : -22) + 16 * u;
          const handX = 104 + 9 * cos(t * 8 + side);
          a.path(`M63 7Q102 28 ${handX} ${handY}`, "", red, 16);
          a.at(handX, handY, 1, 0.4 + u * 0.25, () => claw(a, snap));
        },
        1,
      );
    }
    a.oval(0, 0, 83, 54, red);
    a.oval(0, -8, 84, 54, a.wash("#ffb240", "#f33650", -70, 28));
    a.oval(0, 15, 57, 26, "#ffc478");
    for (const side of [-1, 1]) {
      const h = shout ? -64 : -56 + 4 * sin(t * 3 + side);
      a.oval(34 * side, -42, 15, 25, "#ff6e40");
      a.oval(34 * side, h, 25, 30, milk, red, 3);
      const blink = bump(t, 3.96, 0.12) + bump(t, 15.93, 0.13);
      if (dance || blink > 0.25) a.path(`M${34 * side - 10} ${h}q10 -16 20 0`, "", navy, 5);
      else {
        const px = side * 32 + (shout ? 0 : 6),
          py = h + 2;
        a.oval(px, py, shout ? 8 : 15, shout ? 10 : 20, navy);
        a.oval(px - 4, py - 5, 4, 5, "white");
      }
      a.oval(51 * side, -6, 14, 6, "#f83b4e");
      for (let j = 0; j < 3; j++) a.oval((42 + j * 7) * side, -10 + (j % 2) * 5, 2, 2, "#ffd58c");
    }
    const h = shout ? 28 + 4 * sin(t * 34) : dance ? 19 + 6 * sin(t * 16) : 12;
    a.path(
      `M-20 -8Q0 ${-5 - (shout ? 29 : 0)} 20 -8C20 ${h * 1.6} -20 ${h * 1.6} -20 -8`,
      navy,
      "",
    );
    a.oval(0, h * 0.86, 9, 4, "#ff6172");
  });
}

function puffer(a: Art, t: number, x: number, y: number, r: number) {
  a.at(x, y, r / 100, 0.08 * sin(t * 3), () => {
    for (let i = 0; i < 22; i++)
      a.at(0, 0, 1, (i * tau) / 22, () => a.path("M-9 -95L0 -113L9 -95Z", milk, ""));
    a.path("M75 -20Q178 -88 134 0Q166 89 72 18Z", "#ef7f30", "");
    a.oval(0, 0, 100, 100, a.wash("#ffec7e", "#f48b26", -105, 50), "#ffd460", 3);
    a.path("M-96 22Q0 -16 96 22C76 125 -70 132 -96 22Z", milk, "");
    for (let j = 0; j < 7; j++) a.oval(14 + j * 9, -46 + sin(j * 12) * 25, 6, 7, "#b65d328c");
    a.at(45, 8, 0.92, 0.4 * sin(16 * t), () =>
      a.path("M0 0Q73 -62 57 -12Q56 37 0 0", "#ef8628", "#fff7ae", 4),
    );
    for (const u of [-68, -20]) {
      a.oval(u, -34, 22, 27, "white");
      a.oval(u - 5, -33, 11, 15, navy);
      a.oval(u - 8, -40, 4, 4, "white");
    }
    const puff = sin(t * 12);
    a.oval(-67, 7, 21, 16 + 4 * puff, rose);
    a.oval(-68, 7, 11, 7 + 3 * puff, navy);
  });
}

function jelly(a: Art, x: number, y: number, t: number) {
  a.at(x, y, 1, 0.12 * sin(t), () => {
    for (let i = -2; i <= 2; i++) {
      const s = 28 * sin(t * 4 + i * 0.55);
      a.path(`M${i * 20} 0q${s} 38 0 69t${-s} 77`, "", i % 2 ? "#ffbcc4" : "#ff975d", 6);
    }
    const u = sin(t * 5);
    a.at(
      0,
      0,
      1 + 0.08 * u,
      0,
      () => {
        a.path(
          "M-84 0C-84 -130 84 -130 84 0Q68 25 50 0Q30 27 18 1Q0 28 -18 1Q-34 24 -52 0Q-68 25 -84 0",
          a.wash("#ffc6cf", "#d4529c", -90, 0),
          "#ffcfbd",
          4,
        );
        a.path("M-59 -50Q-42 -76 -19 -76", "", "#fff7d8", 7);
        for (const d of [-1, 1]) a.oval(d * 24, -25, 5, 9, navy);
        a.path("M-7 -20q7 9 14 0", "", navy, 4);
      },
      1 - 0.1 * u,
    );
  });
}

function tide(a: Art, t: number) {
  const power = ease(t, 6.1, 6.65) * (1 - ease(t, 8.3, 8.84));
  if (!power) return;
  a.at(726, 152, power, t * 7, () => {
    for (let j = 0; j < 12; j++)
      a.at(0, 0, 1, (j * tau) / 12, () => {
        a.path("M4 1Q138 1 171 141Q113 29 4 1", "#ffffff88", "");
        bubble(a, 139 + 27 * sin(t * 3 + j), 76, 5 + j * 0.45);
      });
    a.oval(0, 0, 26, 26, "#0536619c");
  });
}

function reef(a: Art, t: number) {
  if (t < 3) {
    const open = ease(t, 0.45, 1.52);
    shell(a, 480, 451, 1.19, open);
    pearl(a, 480, 342 - open * 64, 43 * open, t);
    if (t > 1.47)
      for (let j = 0; j < 6; j++) {
        const v = t * 4 + j * 1.04;
        star(
          a,
          480 + cos(v) * 101,
          255 + sin(v) * 80,
          16 * ease(t, 1.47, 1.7) * (1 - ease(t, 2.35, 2.9)),
          v * 0.24,
        );
      }
  } else if (t < 6) {
    const run = ease(t, 3.06, 4.2),
      x = -190 + 500 * run;
    shell(a, 705, 460, 1.1, 1);
    pearl(a, 705, 284 + sin(t * 4) * 6, 44, t);
    a.oval(x, 453, 134, 15, "#163b734a");
    crab(a, t, x, 349 + 8 * sin(t * 17), 1.64, 0.09 * sin(t * 8));
    if (t >= 4.3)
      for (const d of [-1, 1]) {
        const r = bump(t, 4.58 + Math.round((t - 4.58) / 0.37) * 0.37, 0.15);
        if (r > 0)
          for (const k of [-1, 0, 1]) star(a, x + 190 * d + k * 34, 130 + 20 * k * k, r * 17);
      }
  } else if (t < 10.94) {
    const lift = ease(t, 6.2, 8.04),
      charge = ramp(t, 9.48, 10.96);
    shell(a, 360, 478, 0.77, 1);
    tide(a, t);
    if (t < 8.2)
      pearl(
        a,
        360 + 366 * lift + sin(lift * 14) * 86 * lift,
        360 - 208 * lift + sin(lift * 16) * 56 * lift,
        30 * (1 - ease(t, 7.96, 8.2)),
        t,
      );
    const x = 150 + 265 * ease(t, 6.4, 8.35) - 100 * ease(t, 8.44, 9.49) + 962 * charge ** 2;
    crab(a, t, x, 383 - 224 * charge + sin(t * 19) * 6, 1.07 + 0.28 * charge, -0.44 * charge, true);
    for (let j = 0; j < 27; j++) {
      const u = ramp(t, 8.34 + j * 0.014, 9.66 + j * 0.01);
      if (u > 0 && u < 1)
        a.oval(
          355 - 156 * u + j * 6,
          438 - 92 * sin(u * 3.1) * (1 + 0.7 * cos(j)),
          (1 - u) * 28,
          (1 - u) * 22,
          "#ffeab492",
        );
      if (charge > 0)
        bubble(a, x - 115 - j * 12, 412 - 205 * charge + sin(j * 7) * 46, 3 + (j % 10));
    }
  } else if (t < 16.12) {
    const swell = ease(t, 12.3, 14.15),
      r = 73 + 130 * swell + sin(t * 22) * 4 * swell;
    const py = 274 + 6 * sin(t * 4);
    puffer(a, t, 645, py, r);
    const p = ease(t, 11.4, 12.32);
    pearl(a, 55 + p * 499 - swell * 142, 235 + 56 * sin(p * 8) + sin(t * 4) * 16, 31, t);
    for (let i = 0; i < 19; i++) {
      const x = 1010 - 1260 * ramp(t, 11.05 + i * 0.018, 11.81 + i * 0.018);
      a.at(
        x,
        180 + ((i * 127) % 250) + 16 * sin(t * 11 + i),
        0.8 + 0.2 * cos(i),
        0.14 * cos(t * 8 + i),
        () => {
          a.path("M-40 0Q-6 -33 23 -6L51 -21L47 21L23 6Q-6 33 -40 0", i % 2 ? mint : "#ffe09b", "");
          a.oval(-26, -2, 4, 4, navy);
        },
      );
    }
    for (let i = 0; i < 12; i++) {
      const f = ramp(t, 14.55 + i * 0.095, 15.65 + i * 0.095);
      if (f > 0 && f < 1)
        bubble(a, 505 - 178 * f - 25 * sin(8 * f), py - 330 * f ** 1.5, 9 + (i % 5) * 5);
    }
  } else if (t < 19.55) {
    const hit = ease(t, 17.88, 18.26),
      bounce = ease(t, 18.26, 19.48);
    puffer(a, t, 944 + 21 * bump(t, 18.28, 0.15), 237, 283);
    const z = bump(t, 16.5, 0.28);
    crab(a, t, 341 - 35 * z, 302 + 9 * cos(t * 14), 1.82 + 0.26 * z, -0.16 - 0.21 * z, true);
    pearl(a, 503 + 150 * hit - 868 * bounce, 106 + 140 * hit - 168 * sin(bounce * 3.14), 36, t);
    for (let j = 0; j < 6; j++)
      star(a, 657 + cos(j) * 89, 234 + sin(j) * 80, 33 * bump(t, 18.32, 0.23));
  } else if (t < 23.24) {
    const u = (t - 19.55) * 4.65;
    const ahead = ease(t, 22.55, 23.24) * 475;
    const glide = (angle: number) => 259 + 119 * cos(angle);
    for (let i = 0; i < 5; i++) {
      const x = 780 + i * 331 - (t - 19.55) * 450;
      jelly(a, x, i % 2 ? 345 + 18 * sin(u) : 56 + 24 * sin(u), t + i);
    }
    pearl(a, 675 + ahead, glide(u + 2.4), 33, t);
    for (let j = 0; j < 19; j++)
      bubble(a, 319 - j * 18 + ahead, glide(u - 1 - j * 0.17) + 28 * cos(j * 3), 4 + (j % 9));
    crab(a, t, 409 + ahead + 46 * sin(u * 0.5), glide(u), 1.15, -0.53 * sin(u));
  } else {
    const lid = 1 - ease(t, 25.25, 25.76) + 0.1 * bump(t, 25.87, 0.11);
    const dance = ease(t, 27.36, 27.8);
    const zoom = ease(t, 26.5, 27.43);
    const sx = 530 + 245 * zoom,
      sy = 470;
    shell(a, sx, sy, 1.08 - 0.38 * zoom, lid);
    if (t < 25.76) {
      const fall = ramp(t, 23.26, 23.8);
      const b = Math.max(0, t - 23.8);
      const h = 98 * Math.abs(sin(b * 6.35)) * Math.exp(-2.35 * b);
      pearl(a, 115 + 386 * fall + 29 * ease(t, 23.8, 24.84), 52 + 276 * fall ** 2 - h, 40 * lid, t);
    }
    const x = -200 + 442 * ease(t, 24, 25.23) + 148 * zoom;
    const hop = dance * Math.abs(sin((t - 27.38) * 7));
    a.oval(x, 455, 115 - 26 * hop, 16, "#17395061");
    crab(a, t, x, 398 - 50 * zoom - 80 * hop, 0.99 + 0.64 * zoom, dance * 0.31 * sin(t * 7));
    for (let i = 0; i < 21; i++) {
      const f = (t * 1.47 + i * 0.319) % 1;
      if (dance > 0)
        star(
          a,
          399 + (i % 2 ? 1 : -1) * (167 + 178 * f),
          393 - f * 380,
          20 * dance * sin(f * 3.14),
          f * 3,
        );
    }
  }
}

export function drawSeaFilm(ctx: CanvasRenderingContext2D, ms: number) {
  const t = Math.max(0, Math.min(ms, 29999)) * 0.001;
  const art = new Art(ctx);
  ctx.save();
  ctx.setTransform(ctx.canvas.width / 960, 0, 0, ctx.canvas.height / 540, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  water(art, t, t >= 19.55 && t < 23.24);
  reef(art, t);
  frame(art, t);
  ctx.restore();
}
