import { arm, clerkHead, runner, shirt, tabby } from "./foley-film-actors";
import {
  Art,
  aisle,
  banana,
  bump,
  burst,
  can,
  city,
  coral,
  cos,
  counter,
  cream,
  ease,
  floor,
  gold,
  impact,
  ink,
  mint,
  moon,
  ramp,
  scanner,
  shelf,
  sin,
  tau,
} from "./foley-film-art";

const petrol = "#174852";

function doors(a: Art, t: number, open: number, outside?: () => void) {
  a.at(t < 27 ? 0 : -122, 0, 1, 0, () => city(a, t));
  floor(a, 408);
  a.path("M343 408H617L733 558H191Z", "#fff9c02c", "");
  outside?.();
  for (const side of [-1, 1]) {
    a.at(
      480,
      0,
      side,
      0,
      () => {
        const panel = (u: number) => {
          a.at(u, 0, 1, 0, () => {
            a.path("M0 69L137 68L137 406H0Z", "#90dbc319", ink, 7);
            a.path("M4 302L132 108V134L4 321ZM4 335L132 138V144L4 342Z", "#97d6ba29", "");
            a.path("M1 78H4V404H1ZM5 397H136V401H5Z", "#70a69b", "");
            a.box(4, 244, 129, 25, 0, petrol);
            a.box(4, 245, 129, 3, 0, mint);
            a.box(4, 267, 129, 7, 0, coral);
          });
        };
        panel(137);
        panel(136 * open);
        a.at(136 * open + 25, 215, 1, 0, () => a.path("M0 -12L15 0L0 12L4 0Z", cream, ""));
      },
      1,
    );
  }
  a.path("M180 405H772V416H180Z", ink, "");
  a.path("M180 409H776L583 413L218 411Z", "#6e9d91", "");
  a.box(-50, -60, 1060, 137, 0, ink);
  a.box(0, 53, 960, 8, 0, coral);
  a.box(0, 65, 960, 3, 0, gold);
  for (const x of [0, 752]) {
    a.box(x, 74, 211, 336, 0, ink);
    shelf(a, x + 6, 82, 195, 3, 3);
    a.box(x, 83, 211, 316, 0, "#081c2c75");
  }
  a.path("M-10 347H169V467H-12Z", petrol, "");
  a.path("M-10 346H175V361H-10ZM-10 403H165V409H-9Z", cream, "");
  a.path("M-10 384H165V403H-10Z", coral, "");
  a.oval(79, 413, 34, 34, ink);
  moon(a, 79, 413, 0.88);
  for (let i = 0; i < 3; i++) can(a, 36 + i * 48, 316, 0, 0.87, i);
  a.path("M387 35L571 35L879 537H64Z", "#ffeac20e", "");
  a.path("M342 12H606L630 39L323 44Z", petrol, "");
  a.path("M334 33H615L607 41L338 42Z", cream, "");
  a.box(438, 68, 85, 18, 0, ink);
  const ring = ramp(t, 1.5, 2.47);
  a.at(480, 80, 1, sin(ring * 31) * 0.6 * (1 - ring), () => {
    a.path("M-2 0H2V23H-2Z", cream, "");
    a.oval(0, 50, 7, 8, coral);
    a.path("M-26 48Q-18 43 -18 31Q-14 12 0 14Q16 15 17 32Q17 42 26 48Z", gold, "");
    a.path("M-25 47L16 43L24 49ZM1 14Q18 14 18 32V40H5Z", "#be4631", "");
    a.path("M-15 38Q-14 24 -6 20L-11 38ZM-24 45H1L-25 48Z", cream, "");
    if (ring > 0 && ring < 1)
      for (const j of [-1, 1]) {
        a.at(
          j * (30 + 34 * ring),
          31,
          j * (1 - ring),
          0,
          () => a.path("M2 -4L37 -28L29 -14ZM0 8L29 6L35 16Z", cream, ""),
          1 - ring,
        );
      }
  });
}

function entry(a: Art, t: number) {
  const zoom = 1 + 0.095 * ramp(t, 0, 3) + bump(t, 1.54, 0.25) * 0.027;
  a.at(480 * (1 - zoom), 240 * (1 - zoom), zoom, 0, () => {
    const f = ease(t, 0.54, 2.98);
    const x = 242 + 248 * f,
      y = 382 + 51 * ease(t, 1.5, 3);
    const arrive = () => {
      a.shadow(x, y, 58);
      tabby(a, t, x, y, 0.39 + 0.22 * f, { stride: t * 13, turn: 0.85 });
    };
    doors(a, t, ease(t, 0.48, 1.42), y < 408 ? arrive : undefined);
    a.at(838, 306, 0.55, 0, () => shirt(a));
    a.at(844, 260 + sin(t * 4) * 3, 0.6, 0.25, () => clerkHead(a, t, "asleep"));
    counter(a, 726, 314, 264);
    scanner(a, 758, 314, 0.46);
    if (y >= 408) arrive();
  });
}

function sneak(a: Art, t: number) {
  const x = 157 + 306 * ease(t, 2.86, 4.28) + 284 * ease(t, 5.13, 6.15);
  const mouth = ease(t, 4.24, 4.43) * (1 - ease(t, 5.26, 5.68));
  const walk = 1 - ease(t, 4.04, 4.3) + ease(t, 5.2, 5.47);
  aisle(a, (t - 3) * 97);
  a.at(818 - 63 * (t - 3), 501, 0.89, 0, () => banana(a, 0, 0));
  a.shadow(x - 17, 459, 159);
  tabby(a, t, x, 458, 1.91, {
    stride: (x - 157) / 45,
    walk,
    mouth: mouth * (0.8 + 0.2 * sin(t * 11)),
    paw: mouth,
    turn: 0.95 - 1.15 * ease(t, 4.12, 4.52) + 1.15 * ease(t, 5.11, 5.44),
    blink: bump(t, 3.63, 0.13),
    squash: mouth * 0.05,
  });
  if (mouth)
    for (let j = 0; j < 3; j++) {
      const u = mouth * (0.84 + 0.16 * sin(t * 13));
      a.at(x + 194, 264, u, (j - 1) * 0.47, () => a.path("M0 0L50-10L48 7Z", cream, ""));
    }
}

function desk(a: Art, t: number) {
  const wake = t >= 16;
  const alert = wake ? ease(t, 16.33, 16.55) : 0;
  const panic = wake ? bump(t, 16.59, 0.32) : 0;
  const rush = ease(t, 17.65, 18.15);
  const x = 408 + sin(t * 30) * 3 * alert + 192 * rush;
  const snoring = sin((t - 6.07) * 5);
  const y = 282 + snoring * 4 - bump(t, 8.44, 0.16) * 12 - alert * 91 - panic * 20;
  const angle = 0.19 * (1 - alert) - alert * 0.12 + rush * 0.38;
  const zoom = 1 + 0.12 * ease(t, 6, 8.24) * (wake ? 0 : 1) + panic * 0.09;
  a.at(449 * (1 - zoom), 247 * (1 - zoom), zoom, 0, () => {
    a.box(-100, -90, 1160, 660, 0, ink);
    for (let i = 0; i < 3; i++) {
      const dx = 332 * i - 15;
      shelf(a, dx, 41, 330, 4, i + 1);
      a.at(dx, 0, 1, 0, () => {
        a.path("M13 284L314 52V104L13 312ZM13 325L314 112V119L13 336Z", "#a2d8c218", "");
        a.box(304, 175, 13, 120, 0, ink);
        a.box(305, 177, 3, 117, 0, mint);
      });
    }
    a.box(-20, -40, 1030, 431, 0, "#0d1d32a1");
    a.path("M165 36L504 31L803 409H-30Z", "#b9dbab2e", "");
    a.path("M-10 35L970 31V44L-10 51Z", petrol, "");
    for (const u of [106, 687]) a.box(u, 28, 219, 11, 0, mint);
    if (alert) burst(a, x, 215, 443 * panic, coral);
    a.at(x - 17, 412 - 79 * alert, 1.67, 0.1, () => shirt(a));
    counter(a, -16, 401, 1010);
    scanner(a, 799, 401, 1.35);
    can(a, 115, 366, -0.02, 1, 1);
    for (const side of [-1, 1]) {
      arm(
        a,
        x - 17 + 123 * side,
        358 - 61 * alert,
        x + 205 * side,
        392 - 166 * alert,
        x + side * (34 + 195 * alert),
        394 - alert * (257 + 13 * sin(t * 30 + side)),
        1.34,
        alert > 0.12,
      );
    }
    a.at(x, y, 1.48, angle, () =>
      clerkHead(a, t, !alert ? "asleep" : t < 17.58 ? "shout" : "determined"),
    );
    if (!wake && t < 8.35) {
      const r = 16 + (1 + snoring) * 11 + 82 * ease(t, 7.04, 8.35);
      a.at(x + 17 + r * 0.91, y + 36 - r * 0.44, r / 100, 0.15 * sin(t * 5), () => {
        a.path(
          "M-99 15C-122 -84 35 -145 86 -46C144 55 13 145 -70 72Q-95 52 -99 15Z",
          "#89d5bd9e",
          mint,
          4,
        );
        a.path("M-47 -70Q-7 -102 42 -71L13 -76L9 -73L-18 -79ZM74 33L84 3Q88 46 55 58Z", cream, "");
      });
    } else if (!wake) {
      burst(a, 516, 275, bump(t, 8.37, 0.1) * 166, cream);
      impact(a, 516, 275, t - 8.35, 1.4);
    }
    if (alert > 0 && t < 17.58) {
      for (const side of [-1, 1])
        a.at(
          x,
          y,
          side,
          0,
          () => a.path("M124 -55L151 -100L165 -98ZM137 -21L186 -51L199 -36Z", cream, ""),
          1,
        );
    }
  });
}

function rack(a: Art, x: number, y: number) {
  a.at(x, y, 1, 0, () => {
    a.path("M0 0H440V270H0Z", petrol, "");
    a.path("M0 7H440V28L20 60L0 54ZM24 68H415V176H24Z", ink, "");
    a.path("M-9 -3H447V18H-9ZM29 78H403V82H29Z", cream, "");
    a.path("M-9 8H447V20H-9ZM0 183H440V207H0Z", coral, "");
    for (let i = 0; i < 5; i++) moon(a, 68 + i * 75, 127, 1);
  });
}

function leapAction(a: Art, t: number) {
  aisle(a, 247);
  const f = ramp(t, 9.5, 11.1),
    air = 4 * f * (1 - f);
  const reach = ease(t, 11.53, 11.92);
  const x = 197 + 428 * f + 34 * reach,
    y = 460 - 177 * f - 117 * air;
  rack(a, 504, 286);
  for (const [i, [px, py]] of (
    [
      [750, 247],
      [801, 247],
      [852, 247],
      [776, 177],
      [827, 177],
      [802, 107],
    ] as const
  ).entries()) {
    can(a, px + reach * 5, py, i === 0 ? 0.11 * reach : 0, 1, i);
  }
  if (f === 0) a.shadow(x, 462, 89);
  if (f === 1) a.shadow(x, 280, 70);
  if (f > 0 && f < 0.28) {
    for (let i = 0; i < 4; i++)
      a.at(143 - f * (i + 1) * 76, 451 - i * 4, 1 - f / 0.28, f * (i - 1), () =>
        a.path("M0 -1L-30 7L-22 -4Z", cream, ""),
      );
  }
  const squish =
    -0.29 * bump(t, 9.4, 0.29) + 0.13 * bump(t, 9.59, 0.15) - 0.26 * bump(t, 11.16, 0.15);
  tabby(a, t, x, y, 1.03, {
    jump: air,
    tilt: sin(f * tau) * -0.14,
    squash: squish,
    turn: 1,
    paw: reach,
  });
  impact(a, 597, 279, t - 11.1, 0.62);
}

function leap(a: Art, t: number) {
  const focus = ease(t, 9.46, 11.16);
  const zoom = 1 + 0.34 * focus;
  a.at(842 * (1 - zoom), 84 * (1 - zoom), zoom, 0, () => leapAction(a, t));
}

function avalanche(a: Art, t: number) {
  const follow = ease(t, 14.15, 14.95);
  const zoom = 1 + 1.41 * follow;
  a.at(-1344 * follow - 614 * ramp(t, 14.6, 16), 357 * (1 - zoom) - 223 * follow, zoom, 0, () => {
    aisle(a, 343);
    rack(a, -77, 222);
    tabby(a, t, 94, 216, 1.02, {
      turn: 1,
      paw: 1 - ease(t, 12.37, 12.64),
      mouth: bump(t, 12.64, 0.37),
      blink: bump(t, 13.2, 0.14),
    });
    // Staggered launches share a floor. Each bounce has a shorter arc before the
    // last can settles on its side and rolls out of the shot.
    for (const [i, [x, y]] of (
      [
        [203, 183],
        [254, 183],
        [305, 183],
        [229, 113],
        [280, 113],
        [254, 43],
      ] as const
    ).entries()) {
      const delay = [0.52, 0.29, 0, 0.85, 0.66, 1.05][i]!;
      const f = ramp(t, 12.3 + delay, 13.07 + delay);
      const bounce = ramp(t, 13.07 + delay, 13.55 + delay);
      const launch = ease(t, 12.03, 12.33 + delay);
      const landing = 405 + (i % 2) * 41;
      const roll = i === 5 ? 430 * ramp(t, 14.6, 16) : 0;
      const px =
        x +
        launch * 51 +
        f * (134 + i * 43) +
        bounce * 34 +
        roll +
        Math.max(0, 300 - x) * 2 * f * (1 - f);
      const py = y + (landing - y) * f * f - 168 * f * (1 - f) - 166 * bounce * (1 - bounce);
      if (f > 0.75) a.shadow(px, landing + 25, 28 * f);
      const angle = launch * 0.25 + f * (Math.PI * 2 + 1.1) + bounce * 0.22;
      if (roll) {
        a.at(px, py, 1, 0, () => {
          can(a, 0, 0, Math.PI / 2, 1, i);
          // Compress the spinning lid along the axis pointing away from camera.
          a.at(
            32,
            0,
            0.61,
            0,
            () => {
              a.oval(0, 0, 23, 23, "#8cbaa9", ink, 3);
              a.oval(0, 0, 19, 19, "", petrol, 1);
              a.at(0, 0, 1, roll / 21, () => {
                a.oval(-8, 2, 6, 8, ink);
                a.oval(3, 1, 5, 10, cream, ink, 2);
              });
            },
            1,
          );
        });
      } else can(a, px, py, angle, 1, i);
      impact(a, px, landing + 13, t - 13.07 - delay, 0.46);
    }
  });
}

function chaseAction(a: Art, t: number) {
  const skid = ease(t, 19.6, 19.89),
    flail = ease(t, 20.36, 21.4);
  const q = t - 18;
  const x =
    82 +
    344 * ramp(t, 18, 19.6) +
    skid * 44 +
    flail * 56 +
    flail * sin(t * 6) * 32 +
    80 * ease(t, 22.44, 23.1);
  const off = q * 351;
  aisle(a, off);
  const shoe = x + 113 + 36 * skid;
  const bananaX = t < 19.6 ? 540 + (19.6 - t) * 271 : shoe;
  banana(a, bananaX, 457, (0.49 + 0.16 * sin(t * 8)) * skid);
  for (let i = 0; i < 15; i++) {
    const u = (t * (1.2 + (i % 4) * 0.22) + i * 0.13) % 1;
    a.box(990 - 1250 * u, 75 + ((i * 145) % 326), 42 + (i % 4) * 36, 4, 2, "#c7d4b466");
  }
  if (skid) {
    a.path(`M-10 464H${shoe}M24 489H${shoe - 126}`, "", "#fff3daba", 5);
    for (let i = 0; i < 9; i++) {
      const f = (t * 2 + i * 0.134) % 1;
      a.oval(shoe - f * 331, 451 - f * f * 35, 14 * f, 9 * f, cream);
    }
    impact(a, shoe, 453, t - 19.6, 0.93);
  }
  runner(a, t, x, 457, 1.15, skid, flail);
  if (t > 22.45) counter(a, 975 - 262 * ease(t, 22.45, 23.1), 269, 436);
}

// Cut to the peel as the foot lands. Keep the shoe planted while the
// background continues to travel through the insert.
function chase(a: Art, t: number) {
  if (t < 19.26 || t >= 20.12) {
    chaseAction(a, t);
    return;
  }
  const zoom = 2.54 + bump(t, 19.62, 0.2) * 0.14;
  const x = 469 + ease(t, 19.45, 19.98) * 99;
  a.at(480 - x * zoom, 322 - 426 * zoom, zoom, 0, () => chaseAction(a, t));
}

function crash(a: Art, t: number) {
  const hit = ease(t, 23, 23.35);
  const shake = bump(t, 23.38, 0.29);
  const dizzy = ease(t, 23.39, 23.84);
  const scanning = ease(t, 24.52, 25.32);
  const beep = t >= 25.3 && t <= 26.58;
  const x = 181 + 351 * hit - 139 * dizzy;
  const y = 166 + 112 * hit - 79 * dizzy + sin(t * 6) * dizzy * 6;
  const zoom = 1 + 0.19 * scanning;
  a.at(
    557 * (1 - zoom) + sin(t * 84) * 20 * shake,
    312 * (1 - zoom) + cos(t * 73) * 13 * shake,
    zoom,
    0,
    () => {
      aisle(a, 182);
      a.box(-30, -60, 1100, 660, 0, "#0c193398");
      if (hit) burst(a, 513, 314, 338 * shake, coral);
      counter(a, 536, 333, 516);
      scanner(a, 787, 333, 1.33, beep);
      const alarm = t >= 25.3;
      const headAngle =
        -0.3 + 0.97 * hit - 0.56 * dizzy + 0.09 * sin(t * 10) * dizzy * (alarm ? 0 : 1);
      arm(
        a,
        x + 110,
        y + 160,
        x + 151,
        y + 176,
        x + 222,
        y + 142 - hit * (1 - dizzy) * 98,
        1.35,
        false,
      );
      a.at(x - 52, y + 191, 1.65, 0.19, () => shirt(a));
      arm(a, x - 186, y + 156, x - 247, y + 200, x - 237, y + 107, 1.41, true);
      a.at(x, y, 1.46, headAngle, () =>
        clerkHead(a, t, t < 23.35 ? "sliding" : alarm ? "oops" : "dizzy", bump(t, 26.42, 0.09)),
      );
      if (t > 23.35 && t < 25.36) {
        for (let i = 0; i < 4; i++) {
          const u = t * 5 + (i * tau) / 4;
          a.star(x + 135 * cos(u), y - 159 + 19 * sin(u), 14 + 4 * sin(u), i % 2 ? cream : gold);
        }
      }
      if (t >= 23.35) burst(a, 575, 334, 63 * bump(t, 23.42, 0.21), cream);
      impact(a, 553, 306, t - 23.35, 1.33);
      if (scanning && t < 25.58) {
        const tagY = y + 208 + scanning * 42;
        a.path(`M734 193L${x - 5} ${tagY - 10}l64 12Z`, "#f94829a6", "");
        a.path(`M734 193L${x + 31} ${tagY}`, "", "#ff533f", 4);
        a.path(`M${x + 1} ${tagY - 4}l58 10`, "", "#ff6642", 6);
      }
      if (beep) {
        const f = ease(t, 25.3, 25.5);
        a.at(810, 139, f, -0.27, () =>
          a.path("M-10 -6L-5 -49L3 -38ZM7 -1L29 -32L39 -25ZM14 7L58 3L55 13Z", mint, ""),
        );
        impact(a, 810, 139, t - 25.3, 0.4);
      }
    },
  );
}

function exit(a: Art, t: number) {
  const move = ease(t, 28.89, 29.62);
  const laugh = ease(t, 27.35, 27.52) * (1 - ease(t, 29.05, 29.31));
  const v = sin((t - 27.45) * 19);
  const x = 548 - 81 * move - 370 * ease(t, 29.37, 30.05),
    y = 494 - 124 * move;
  const leave = () => {
    a.shadow(x, y, 208 - 156 * move);
    tabby(a, t, x, y, 2.29 - 1.73 * move, {
      mouth: laugh * (0.69 + 0.3 * v),
      squash: laugh * v * 0.054,
      grin: laugh > 0.09,
      turn: -0.63 + 1.62 * move,
      paw: laugh * 0.91,
      reverse: true,
      walk: ease(t, 28.91, 29.22),
      stride: t * 19,
    });
  };
  doors(
    a,
    t,
    0.22 + 0.78 * ease(t, 27.1, 28.32) - ease(t, 29.43, 29.99),
    y < 408 ? leave : undefined,
  );
  if (y >= 408) leave();
  if (laugh > 0) {
    for (let i = 0; i < 3; i++) {
      const u = laugh * (0.8 + v * 0.2);
      a.at(x - 228 + 8 * i, y - 204, u, (i - 1) * 0.47, () =>
        a.path("M0 0L-49 8L-64 -12Z", cream, ""),
      );
    }
  }
}

export function drawFoleyFilm(ctx: CanvasRenderingContext2D, ms: number) {
  const a = new Art(ctx);
  const t = Math.max(0, Math.min(29999, ms)) / 1000;
  ctx.save();
  ctx.setTransform(ctx.canvas.width / 960, 0, 0, ctx.canvas.height / 540, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.clearRect(0, 0, 960, 540);
  a.box(0, 0, 960, 540, 0, ink);
  if (t < 3) entry(a, t);
  else if (t < 6) sneak(a, t);
  else if (t < 9) desk(a, t);
  else if (t < 12) leap(a, t);
  else if (t < 16) avalanche(a, t);
  else if (t < 18) desk(a, t);
  else if (t < 23) chase(a, t);
  else if (t < 27) crash(a, t);
  else exit(a, t);
  a.finish();
  ctx.restore();
}
