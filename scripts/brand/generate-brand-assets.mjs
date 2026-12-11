// Generates the Sliper logo set and social profile images into public/brand/.
// Every letter is a round-capped stroke, so the SVGs render the same everywhere without fonts.
// Run: node scripts/brand/generate-brand-assets.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const BLUE = "#0A84FE";
const INK = "#16181D";
const WHITE = "#FFFFFF";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "public/brand");

// Slipper silhouette, drawn in a 1000-wide box; its bounds are x 0..1000, y 0..360.
const SLIPPER = [
  "M0 214C0 168 52 152 132 150C232 148 300 168 384 170L490 22C506 6 520 0 540 0",
  "C628 30 720 80 778 112C800 126 804 152 806 190C808 236 820 262 864 262",
  "C904 262 948 232 974 224C994 222 1000 238 1000 262C1000 330 908 360 760 360",
  "L150 360C52 360 0 322 0 272Z",
  "M712 262L754 140C760 142 763 156 764 186C765 224 770 250 790 263C764 267 738 267 712 262Z",
].join("");

function slipper({ x, y, width, fill }) {
  const s = width / 1000;
  return `<path transform="translate(${x} ${y}) scale(${s})" fill="${fill}" fill-rule="evenodd" d="${SLIPPER}"/>`;
}

// Lowercase "sliper." on a baseline at y=0, x-height 100. Returns strokes plus the total advance.
function latinWord() {
  const parts = [];
  let x = 12;
  parts.push(
    `<path d="M${x + 54} -76C${x + 48} -84 ${x + 38} -88 ${x + 27} -88C${x + 12} -88 ${x + 2} -81 ${x + 2} -70C${x + 2} -48 ${x + 58} -55 ${x + 58} -30C${x + 58} -18 ${x + 46} -12 ${x + 28} -12C${x + 16} -12 ${x + 4} -16 ${x - 2} -24"/>`,
  );
  // Advances keep roughly 20 units of air between stroke edges (stroke width is 24).
  x += 100; // l
  parts.push(`<path d="M${x} -140V-12"/>`);
  x += 44; // i
  parts.push(
    `<path d="M${x} -88V-12"/>`,
    `<circle cx="${x}" cy="-132" r="14" stroke="none" data-fill="ink"/>`,
  );
  x += 46; // p
  parts.push(`<path d="M${x} -88V46"/>`, `<circle cx="${x + 38}" cy="-50" r="38"/>`);
  x += 158; // e
  parts.push(`<path d="M${x - 38} -50H${x + 38}A38 38 0 1 0 ${x + 29} -26"/>`);
  x += 82; // r
  parts.push(
    `<path d="M${x} -88V-12"/>`,
    `<path d="M${x} -48C${x} -74 ${x + 16} -88 ${x + 42} -86"/>`,
  );
  x += 66; // dot
  const dot = { cx: x, cy: -17, r: 17 };
  return { parts, dot, width: x + 17 + 12, top: -152, bottom: 58 };
}

function strokeGroup({ parts, x, y, scale, color, weight }) {
  const body = parts.map((p) => p.replace('data-fill="ink"', `fill="${color}"`)).join("");
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

function symbolTile({ x, y, size, tile = BLUE, mark = WHITE }) {
  const r = size * 0.28;
  const w = size * 0.78;
  const h = w * 0.36;
  return [
    `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${r}" fill="${tile}"/>`,
    slipper({ x: x + (size - w) / 2, y: y + (size - h) / 2 + size * 0.02, width: w, fill: mark }),
  ].join("");
}

const svg = (w, h, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="슬리퍼 sliper">${
    bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ""
  }${body}</svg>\n`;

// Horizontal lockup: tile + "sliper." wordmark.
function horizontal({ ink, dotColor, tile, mark, bg }) {
  const word = latinWord();
  const scale = 1.1;
  const tileSize = 200;
  const pad = 72;
  const gap = 44;
  const height = tileSize + pad * 2;
  const wordX = pad + tileSize + gap;
  // Centre the ascender-to-baseline height on the tile; the "p" descender hangs below.
  const baseline = pad + tileSize / 2 + (152 * scale) / 2;
  const width = Math.round(wordX + word.width * scale + pad);
  const body = [
    symbolTile({ x: pad, y: pad, size: tileSize, tile, mark }),
    strokeGroup({ parts: word.parts, x: wordX, y: baseline, scale, color: ink, weight: 24 }),
    `<circle cx="${wordX + word.dot.cx * scale}" cy="${baseline + word.dot.cy * scale}" r="${word.dot.r * scale}" fill="${dotColor}"/>`,
  ].join("");
  return { width, height, svg: svg(width, height, body, bg) };
}

// White slipper over a white "sliper." on signature blue, the whole group centred vertically.
// The square logo uses the original layout (wide slipper); the profile version is tighter so
// that a circular crop on YouTube or Instagram never clips it.
function stackedOnBlue({ size, slipperRatio, wordRatio, gapRatio }) {
  const S = size;
  const word = latinWord();
  const w = S * slipperRatio;
  const h = w * 0.36;
  const scale = (S * wordRatio) / word.width;
  const gap = S * gapRatio;
  // Visual block: slipper top .. bottom of the word's descender.
  const ascender = 140 * scale;
  const blockHeight = h + gap + ascender + word.bottom * scale;
  const top = (S - blockHeight) / 2;
  const baseline = top + h + gap + ascender;
  const x = (S - word.width * scale) / 2;
  const body = [
    `<rect width="${S}" height="${S}" fill="${BLUE}"/>`,
    slipper({ x: (S - w) / 2, y: top, width: w, fill: WHITE }),
    strokeGroup({ parts: word.parts, x, y: baseline, scale, color: WHITE, weight: 24 }),
    `<circle cx="${x + word.dot.cx * scale}" cy="${baseline + word.dot.cy * scale}" r="${word.dot.r * scale}" fill="${WHITE}"/>`,
  ].join("");
  return { width: S, height: S, svg: svg(S, S, body) };
}

function profileMark() {
  const S = 1080;
  const w = 700;
  const h = w * 0.36;
  const body = [
    `<rect width="${S}" height="${S}" fill="${BLUE}"/>`,
    slipper({ x: (S - w) / 2, y: (S - h) / 2, width: w, fill: WHITE }),
  ].join("");
  return { width: S, height: S, svg: svg(S, S, body) };
}

const variants = {
  "sliper-logo-horizontal": horizontal({ ink: INK, dotColor: BLUE, tile: BLUE, mark: WHITE }),
  "sliper-logo-horizontal-inverse": horizontal({
    ink: WHITE,
    dotColor: WHITE,
    tile: WHITE,
    mark: BLUE,
    bg: BLUE,
  }),
  "sliper-logo-square": stackedOnBlue({
    size: 1254,
    slipperRatio: 0.76,
    wordRatio: 0.5,
    gapRatio: 0.07,
  }),
  "sliper-symbol": (() => {
    const body = symbolTile({ x: 0, y: 0, size: 1024 });
    return { width: 1024, height: 1024, svg: svg(1024, 1024, body) };
  })(),
  "sliper-profile": stackedOnBlue({
    size: 1080,
    slipperRatio: 0.6,
    wordRatio: 0.44,
    gapRatio: 0.065,
  }),
  "sliper-profile-mark": profileMark(),
};

const rasters = {
  "sliper-logo-horizontal": [2],
  "sliper-logo-horizontal-inverse": [2],
  "sliper-logo-square": [{ size: 1254 }],
  "sliper-symbol": [{ size: 1024 }, { size: 512 }],
  "sliper-profile": [
    { size: 1080, name: "sliper-profile-instagram-1080" },
    { size: 800, name: "sliper-profile-youtube-800" },
  ],
  "sliper-profile-mark": [
    { size: 1080, name: "sliper-profile-mark-1080" },
    { size: 800, name: "sliper-profile-mark-800" },
  ],
};

await mkdir(outDir, { recursive: true });
for (const [name, v] of Object.entries(variants)) {
  await writeFile(path.join(outDir, `${name}.svg`), v.svg);
  for (const spec of rasters[name]) {
    const buf = Buffer.from(v.svg);
    if (typeof spec === "number") {
      await sharp(buf, { density: 72 * spec })
        .resize(Math.round(v.width * spec), Math.round(v.height * spec))
        .png()
        .toFile(path.join(outDir, `${name}@${spec}x.png`));
    } else {
      const file = spec.name ?? `${name}-${spec.size}`;
      await sharp(buf, { density: Math.max(72, (72 * spec.size) / v.width) })
        .resize(spec.size, spec.size)
        .png()
        .toFile(path.join(outDir, `${file}.png`));
    }
  }
}
console.log(`wrote ${Object.keys(variants).length} logos to ${path.relative(root, outDir)}`);
