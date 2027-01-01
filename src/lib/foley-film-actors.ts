import { Art, bump, coral, cos, cream, gold, ink, mint, sin } from "./foley-film-art";

const stripe = "#a63428";
const coat = "#096465";
const fur = "#f6b15d";
const skin = "#ffc284";
const sunburn = "#d05a3b";
const dark = "#091c2c";

// A tapered ink stroke between two joints. Endpoints stay attached as the
// character stretches, unlike rotating a single cut-out arm or leg.
function joint(
  a: Art,
  x: number,
  y: number,
  u: number,
  v: number,
  from: number,
  to: number,
  color: string,
) {
  const d = Math.hypot(u - x, v - y);
  a.at(x, y, 1, Math.atan2(v - y, u - x), () => {
    a.path(
      `M0 ${-from} L${d} ${-to} Q${d + 1.7 * to} 0 ${d} ${to} L0 ${from} Q${-1.8 * from} 0 0 ${-from}`,
      color,
      "",
    );
  });
}

function catFace(a: Art, turn: number, blink: number, mouth: number, grin: boolean) {
  // The torn ear is on the shadow side of his face.
  a.path(
    "M-41 -1L-48 -55L-30 -46L-33 -39L-26 -42L-11 -29Q6 -33 18 -30L43 -58L42 -6L50 4L43 3L48 12L38 12Q26 27 9 29L-20 27L-43 13L-53 12L-46 6L-53 5Z",
    gold,
    "",
  );
  a.path(
    "M-41 -1L-48 -55L-30 -46L-33 -39L-26 -42L-11 -29L-23 -30L-32 -16L-27 -9L-30 5L-8 25L-19 28L-44 13L-53 12L-46 6L-53 5Z",
    coral,
    "",
  );
  a.path("M-43 -47L-38 -13L-29 -24L-37 -25L-34 -36ZM39 -47L39 -19L29 -25Z", stripe, "");
  a.path("M18 -30L43 -58L22 -24Q1 -33 -12 -29Q4 -34 18 -30", fur, "");
  a.path(
    "M-15 -29L-5 -31L-5 -17ZM0 -31L10 -31L5 -10L3 -17ZM14 -30L21 -29L13 -17ZM-44 -4L-25 1L-46 2ZM-45 9L-23 7L-37 13ZM42 -4L33 2L45 0ZM44 7L35 8L39 11Z",
    stripe,
    "",
  );
  a.at(turn * 8, 0, 1, 0, () => {
    a.path("M-23 12Q-14 5 -2 8L3 4L9 9Q22 7 28 14L27 20Q15 35 -4 30Q-21 29 -23 12Z", cream, "");
    for (const s of [-1, 1]) {
      a.at(
        4 + 16 * s,
        -5,
        s * (1 - 0.17 * turn * s),
        -s * 0.07,
        () => {
          const open = grin ? 0 : 1 - blink;
          if (open > 0) {
            a.at(
              0,
              0,
              1,
              0,
              () => {
                a.path("M-11 -1Q0 -2 12 -4Q5 11 -5 6L-11 1Z", cream, "");
                a.at(turn * s * 4, 0, 1, 0, () => a.path("M-3 -2Q-4 6 1 6L3 -3Z", dark, ""));
              },
              open,
            );
          }
          a.path(
            grin
              ? "M-12 2Q-3 -7 9 -2L14 -4L11 2Q-1 -2 -12 4Z"
              : "M-13 -3Q-1 -1 17 -7L10 -2L-8 1L-11 1Z",
            dark,
            "",
          );
          a.path("M-8 -8L6 -14L-3 -13Z", stripe, "");
        },
        1,
      );
      a.at(
        0,
        0,
        s,
        0,
        () => {
          a.path("M20 11L56 7L19 13ZM21 14L53 22L20 16Z", cream, "");
          a.oval(12, 13, 0.9, 0.9, stripe);
          a.oval(16, 15, 0.75, 0.75, stripe);
          a.oval(17, 11, 0.9, 0.9, stripe);
        },
        1,
      );
    }
    const g = grin ? 1.23 : 1;
    a.at(
      3,
      15,
      g,
      0,
      () => {
        const depth = 15 * mouth;
        if (depth > 0.3) {
          a.path(
            `M-11 0 Q-4 2 0 0L12 -3Q7 ${depth + 2} 2 ${depth + 3}Q-6 ${depth + 4} -11 0`,
            dark,
            "",
          );
          if (depth > 4)
            a.path(
              `M-5 ${depth - 2}Q1 ${depth - 5} 6 ${depth - 1}Q-1 ${depth + 7} -5 ${depth - 2}`,
              coral,
              "",
            );
          a.path("M-8 1L-5 6L-3 1", cream, "");
        }
        a.path(
          "M-16 -1Q-4 3 -1 -2L-3 -6L-6 -8Q-2 -10 5 -8L1 -3Q3 2 13 -5L15 -8L14 -3Q6 3 0 0Q-8 4 -16 -1Z",
          dark,
          "",
        );
      },
      1,
    );
  });
}

interface CatPose {
  turn: number;
  walk?: number;
  reverse?: boolean;
  stride?: number;
  blink?: number;
  paw?: number;
  jump?: number;
  mouth?: number;
  grin?: boolean;
  squash?: number;
  tilt?: number;
}

export function tabby(a: Art, t: number, x: number, y: number, size: number, pose: CatPose) {
  const { jump = 0, paw = 0, turn, blink = 0, mouth = 0, squash = 0, stride, reverse, grin } = pose;
  const walk = pose.walk ?? (stride == null ? 0 : 1);
  const bob = 1.2 * sin(5 * t) * (1 - walk) - 3 * cos(2 * (stride || 0)) * walk;
  a.at(
    x,
    y,
    (reverse ? -1 : 1) * size * (1 - squash * 0.4),
    pose.tilt || 0,
    () => {
      // A travelling wave, anchored to the rump, lets the tail follow the leap.
      let px = -56,
        py = -77 + bob;
      for (let i = 1; i <= 32; i++) {
        const f = i / 32;
        const u = -56 - 66 * sin(f * 1.95) + 16 * sin(f * 4 + t * 4.3) * f - jump * 73 * f;
        const v =
          -77 + bob - 90 * f + 12 * sin(f * 6) - 13 * cos(f * 3.2 + t * 4.3) * f + 107 * jump * f;
        joint(a, px, py, u, v, 10 - 4 * f, 10 - 4 * f, i > 28 ? cream : i % 8 < 3 ? stripe : gold);
        px = u;
        py = v;
      }
      function leg(back: boolean, far: boolean) {
        const step = stride == null ? 0 : stride + (far ? Math.PI : 0) + (back ? 1.57 : 0);
        const lift = !back && !far ? paw : 0;
        const start = (back ? -56 : 35) + (far ? 6 : -6);
        const end =
          start + (far ? 10 : -4) + 29 * sin(step) * walk + (back ? -47 : 49) * jump + 57 * lift;
        const base =
          -5 - (far ? 5 : 0) - 24 * Math.max(0, cos(step)) * walk - 30 * jump - 40 * lift;
        const elbow = start * 0.38 + end * 0.62 + (back ? 8 : -7);
        const dy = -37 + bob * 0.5 + (base + 5) * 0.43;
        const color = far ? stripe : gold;
        joint(a, start, -66 + bob, elbow, dy, back ? 16 : 11, 9, color);
        joint(a, elbow, dy, end, base, 9, 6.7, color);
        if (!far)
          joint(a, elbow * 0.4 + end * 0.6, dy * 0.4 + base * 0.6, end, base, 7.2, 6.7, cream);
        a.at(end, base, 1, -lift * 0.35, () => {
          a.path("M-7 0L-6 -6Q-3 -3 5 -5Q15 -6 16 4Q9 6 -5 5L-7 2Z", far ? fur : cream, "");
          a.path("M12 5L11 1L14 5Z", stripe, "");
        });
      }
      leg(true, true);
      leg(false, true);
      a.at(0, bob, 1, 0, () => {
        a.path(
          "M-78 -73Q-74 -98 -52 -99C-12 -98 17 -78 44 -112L72 -88L62 -52L59 -57Q48 -36 29 -46Q-12 -60 -56 -43Q-79 -45 -78 -73Z",
          gold,
          "",
        );
        a.path(
          "M-76 -64Q-58 -49 -28 -55Q9 -62 39 -66L33 -45Q-15 -58 -55 -42Q-75 -43 -76 -64",
          coral,
          "",
        );
        a.path(
          "M-64 -96L-52 -99L-42 -71ZM-40 -98L-28 -96L-25 -66L-30 -72ZM-16 -95L-6 -94L-6 -81L-11 -70ZM6 -94L18 -96L8 -71ZM26 -98L39 -108L21 -80Z",
          stripe,
          "",
        );
        a.path(
          "M32 -95L72 -93L67 -66L62 -70L57 -53L55 -56L44 -43L42 -51L29 -50Q41 -73 32 -95Z",
          cream,
          "",
        );
      });
      leg(true, false);
      leg(false, false);
      a.at(
        51 + turn * 6,
        -108 + bob - 5 * mouth + 4 * jump,
        1,
        0.045 * sin(4 * t) - mouth * 0.17 - 0.08 * jump,
        () => catFace(a, turn, blink, mouth, !!grin),
      );
    },
    size * (1 + squash),
  );
}

type Expression = "asleep" | "shout" | "determined" | "sliding" | "dizzy" | "oops";
export function clerkHead(a: Art, t: number, face: Expression, blink = 0) {
  const sleeping = face === "asleep";
  const wide = face === "shout" || face === "sliding" || face === "oops";
  const dizzy = face === "dizzy";
  const gasp = face === "shout" || face === "sliding";
  const lift = wide ? 8 : 0;
  // A wedge of blue-black bobbed hair and a warm rim from the shop window.
  a.path(
    "M-78 59Q-67 38 -73 -14Q-88 -85 -21 -99Q39 -113 65 -64Q84 -43 66 19L73 51L62 45L64 55L17 67L-31 70L-55 64L-57 55L-63 65Z",
    dark,
    "",
  );
  a.path(
    "M-58 -2Q-67 -66 -30 -78L36 -69Q62 -63 58 -27L54 20Q51 46 21 67Q10 77 -6 68Q-37 53 -46 16Q-61 16 -65 -2Z",
    skin,
    "",
  );
  a.path(
    "M-49 -45L46 -59L57 -21L26 -28L29 -18L-12 -22L-22 2L-9 4L-24 16L-10 36L-25 31Q-11 58 17 70Q6 76 -12 64L-38 41L-54 7Z",
    sunburn,
    "",
  );
  a.path("M-48 -41L-26 -57L-19 -16L-38 4L-51 4Z", coral, "");
  a.path("M-54 -1C-80 -29 -75 16 -54 21L-43 19Z", skin, "");
  a.path("M-65 -4L-55 1L-54 13L-61 8L-58 4Z", sunburn, "");
  a.path(
    "M-73 7C-81 -24 -86 -81 -33 -96Q36 -119 63 -64L76 -27L59 -37L64 -20L40 -31L33 -50L33 -32L-2 -31L-11 -39L-10 -29L-24 -26L-31 -9L-34 -22L-42 22L-46 10L-44 42L-51 14L-56 20L-56 -10Q-70 -21 -73 7Z",
    dark,
    "",
  );
  a.path("M-75 -12Q-79 -82 -24 -96L-33 -89L-15 -92L-55 -68L-49 -69Z", "#25565c", "");
  a.path("M-77 -19Q-78 -75 -31 -92L-57 -71L-55 -75Z", mint, "");
  a.path("M-32 -73L-15 -84L-21 -78L-5 -82L-26 -69ZM32 -78L47 -67L55 -55Z", "#25565c", "");
  a.path("M-65 -46L-41 -59L-40 -55L-63 -42Z", coral, "");
  a.path("M-64 -38L-47 -48L-46 -45Z", gold, "");
  a.oval(-57, 18, 3.2, 4, cream);
  a.oval(-60, 25, 3, 3, coral);
  // Eyelids and brows move independently of the pupils.
  for (const side of [-1, 1]) {
    a.at(
      12 + side * 27,
      -2 + side * 2,
      side * (side > 0 ? 0.83 : 1),
      side * (dizzy ? 0.17 : 0),
      () => {
        a.at(0, -11 - lift, 1, face === "determined" ? -0.43 : wide ? 0.21 : -0.03, () => {
          a.path("M-14 0Q2 -9 19 -2L11 -2L-14 4Z", dark, "");
        });
        const open = (sleeping ? 0 : wide ? 1 : dizzy ? 0.29 : 0.42) * (1 - blink);
        if (open > 0.01)
          a.at(
            0,
            0,
            1,
            0,
            () => {
              a.path("M-14 3Q-12 -10 -2 -11Q13 -11 16 -1Q13 13 1 12Q-9 12 -14 3Z", cream, "");
              const gaze =
                (dizzy ? sin(7 * t) * 8 : face === "oops" ? 2 : 4) * side -
                (face === "oops" ? 2 : 0);
              a.oval(gaze, face === "oops" ? 6 : 1, dizzy ? 4 : 3.7, wide ? 5.1 : 8, dark);
              a.path("M-15 4Q-14 -16 7 -13L20 -4L12 -5Q-6 -16 -15 4Z", dark, "");
            },
            open,
          );
        if (!wide || blink > 0.7) a.path("M-14 2Q-1 7 11 1L21 1L15 5L19 6Q-1 11 -14 2Z", dark, "");
        a.path("M-7 14Q7 18 15 11L13 16Z", sunburn, "");
      },
      1,
    );
  }
  a.path("M15 -3L23 17L10 21L14 17Z", sunburn, "");
  a.path("M8 19L17 19L10 22Z", dark, "");
  a.path("M30 22L46 17L44 21ZM-31 20L-19 22L-30 25Z", coral, "");
  if (gasp)
    a.at(
      12,
      40,
      1,
      0,
      () => {
        a.path("M-19 3C-12 -23 12 -21 18 -5Q19 13 13 18L-13 17Z", dark, "");
        a.path("M-12 -8Q0 -22 13 -9L12 -5L-12 -3Z", cream, "");
        a.path("M-13 13Q-4 3 10 11L13 16L-10 15Z", coral, "");
      },
      0.87 + 0.12 * sin(t * 23),
    );
  else if (sleeping || face === "oops")
    a.oval(14, 37, 6, 4 + (sleeping ? sin(t * 5) * 2 : 3), dark);
  else
    a.path(
      dizzy ? "M-1 39L12 34L26 39L10 38Z" : "M-9 33L30 31L25 41L-6 40Z",
      dizzy ? dark : cream,
      dark,
      2,
    );
}

export function shirt(a: Art) {
  a.path(
    "M-111 155L-114 14L-85 -34L-39 -52L-21 -84L23 -84L33 -55L97 -31L121 16L105 146L113 175L-116 166Z",
    coat,
    "",
  );
  a.path("M-29 -62L-24 -94L25 -95L30 -57L9 -23Z", sunburn, "");
  a.path("M-47 -57L-32 -71L7 -34L29 -68L46 -58L13 15Z", cream, "");
  a.path("M-46 -50L-16 -21L7 -33L11 17ZM28 -28L39 -30L46 -59Z", fur, "");
  a.path(
    "M-112 -7L-83 -32L-47 -51L-66 22L-58 64L-51 55L-61 118L-4 134L-102 124L-98 156L-113 153Z",
    ink,
    "",
  );
  a.path("M-90 -27L-48 -50L-66 -34L-69 -37L-97 -16ZM61 -45L95 -30L92 -23Z", mint, "");
  a.path("M43 -9L14 20L11 161L6 22L-19 3L3 13L-16 -4L13 14Z", ink, "");
  a.path(
    "M-77 51L-65 55L-64 64L-77 61ZM-59 55L4 55L4 64L-60 65ZM16 55L100 52L99 60L16 64Z",
    mint,
    "",
  );
  a.path("M-58 18L-21 21L-21 39L-58 36Z", cream, "");
  a.path("M-54 23L-44 24L-44 34L-55 33ZM-41 29L-24 30L-24 33L-41 32Z", coral, "");
  a.path("M34 15L74 13L74 34L35 35Z", cream, "");
  for (let i = 0; i < 12; i++) a.box(38 + i * 2.7, 18, 1 + (i % 3) * 0.48, 12, 0, dark);
}

function hand(a: Art, open: boolean) {
  if (!open) {
    a.path("M-13 -16L8 -24L28 -13L27 6L17 15L-10 17Z", skin, "");
    a.path("M-9 15L8 1L22 0L9 6L26 6L17 16Z", sunburn, "");
    return;
  }
  a.path(
    "M-10 -12L2 -18L14 -19L25 -29L30 -26L24 -13L40 -24L45 -21L35 -7L53 -14L56 -9L38 3L54 4L54 9L34 14L44 21L41 24L22 19L5 16L-8 10Z",
    skin,
    "",
  );
  a.path("M-9 11L13 1L25 8L19 11L32 15L44 22L42 25L13 16Z", sunburn, "");
}

export function arm(
  a: Art,
  x: number,
  y: number,
  u: number,
  v: number,
  p: number,
  q: number,
  size = 1,
  open = true,
  angle = 0,
) {
  const z = Math.atan2(q - v, p - u);
  joint(a, x, y, u, v, 25 * size, 16 * size, sunburn);
  joint(a, u, v, p, q, 18 * size, 11 * size, skin);
  const shoulderLength = Math.hypot(u - x, v - y) / size;
  a.at(x, y, size, Math.atan2(v - y, u - x), () => {
    const cuff = shoulderLength * 0.66;
    a.path(
      `M-19 24L-25 7Q-30 -24 5 -31L${cuff} -33L${cuff + 10} 26L${cuff - 8} 32L-7 32Z`,
      cream,
      "",
    );
    a.path(`M-12 28L8 19L0 26L${cuff - 2} 16L${cuff + 8} 24L${cuff - 5} 32L-7 32Z`, fur, "");
    a.path(`M${cuff - 10} -32L${cuff + 3} -33L${cuff + 12} 26L${cuff - 3} 30Z`, mint, "");
    a.path(
      `M${cuff - 10} -11L${cuff} 25L${cuff + 12} 24L${cuff + 13} 28L${cuff - 4} 31ZM-2 23L15 10L7 23Z`,
      coat,
      "",
    );
  });

  a.at(p, q, size, z + angle, () => hand(a, open));
}

export function runner(
  a: Art,
  t: number,
  x: number,
  y: number,
  s: number,
  skid: number,
  flail: number,
) {
  const phase = (t - 19.6) * 14;
  const spin = sin((t - 20.22) * 7) * flail;
  const run = 1 - skid;
  const hip = -148 - 10 * Math.abs(sin(phase)) * run + skid * 40 + spin * 8;
  const lean = 0.28 - 0.76 * skid + spin * 0.25;
  a.shadow(x, y + 3, 143);
  a.at(
    x,
    y,
    s,
    0,
    () => {
      for (const side of [-1, 1]) {
        const far = side < 0;
        const kick = cos(phase) * side;
        const color = far ? dark : ink;
        const tx = run * 85 * kick + skid * (far ? -137 + spin * 13 : 98);
        const ty =
          -11 -
          run * (Math.max(0, -sin(phase) * side) * 66 + 13 * Math.max(0, -kick)) -
          skid * (far ? 57 + 27 * spin : 0);
        const kx = tx * 0.5 + run * (33 + 6 * kick) + skid * (far ? -11 : 15);
        const ky = (hip + ty) * 0.5 - run * (8 + 19 * kick) - skid * (far ? 7 : 9);
        joint(a, side * 13, hip, kx, ky, 21, 16, color);
        joint(a, kx, ky, tx, ty, 16, 10, color);
        a.at(kx, ky, 1, Math.atan2(ty - ky, tx - kx), () =>
          a.path("M0 -14L35 -8L53 -1L18 -3L30 2L4 -3Z", far ? ink : "#174852", ""),
        );
        a.at(tx, ty, 1, -skid * 0.29 + run * 0.48 * Math.max(0, -kick), () => {
          a.path("M-12 -16L10 -14L9 -9L-9 -8Z", cream, "");
          a.path("M-13 -9L8 -12Q16 0 35 0L40 11L-15 10Z", coral, "");
          a.path("M-16 4L40 6L40 11L-15 10ZM7 -9L12 -7L7 1L3 -2Z", cream, "");
        });
      }
      a.at(0, hip, 1, lean, () => {
        const swing = cos(phase) * run;
        const flapping = flail * sin(t * 18);
        arm(
          a,
          30,
          -98,
          53 - 54 * swing,
          -55 - skid * 80,
          94 - 65 * swing + flapping * 44,
          -110 - skid * 91,
          0.62,
          skid > 0.1,
        );
        a.at(0, -84, 0.49, 0, () => shirt(a), 0.59);
        a.at(6, -152 + sin(t * 13) * 2, 0.44, -0.12 + spin * 0.4, () =>
          clerkHead(a, t, skid > 0.1 ? "sliding" : "determined", bump(t, 21.6, 0.14)),
        );
        arm(
          a,
          -33,
          -93,
          -55 + 54 * swing,
          -43 - skid * 99,
          -74 + 94 * swing + 31 * flapping,
          -96 - skid * 89 - 29 * flapping,
          0.62,
          skid > 0.1,
        );
      });
    },
    s,
  );
}
