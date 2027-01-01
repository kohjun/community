"use client";

import QRCode from "qrcode";
import { GAME_GLYPHS } from "@/domain/game-glyphs";
import type { GameShareSummary } from "@/domain/game-share-card";
import { gameCoverSrc } from "./game-cover-src";

// Lay out in phone-sized units, then rasterize once at 3x for the shared PNG.
const SCALE = 3;
const LEFT = 22;
const RIGHT = 338;
const WIDTH = RIGHT - LEFT;
const INK = "#0F172A";
const MUTED = "#475569";
const LINE = "#E2E8F0";
const BLUE = "#0A84FE";
const PAPER = "#FFFFFF";
const TINT = "#F8FAFC";
type Context = CanvasRenderingContext2D;

function rect(ctx: Context, x: number, y: number, w: number, h: number, color = LINE) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function dot(ctx: Context, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function rule(ctx: Context, y: number, dashed = false) {
  if (!dashed) return rect(ctx, LEFT, y, WIDTH, 1);
  for (let x = LEFT; x < RIGHT; x += 7) rect(ctx, x, y, 4, 1, MUTED);
}

const graphemes =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("ko", { granularity: "grapheme" })
    : null;

function fit(ctx: Context, value: string, width: number) {
  if (ctx.measureText(value).width <= width) return value;
  let out = "";
  const segments = graphemes ? graphemes.segment(value) : value;
  for (const part of segments) {
    const next = out + (typeof part === "string" ? part : part.segment);
    if (ctx.measureText(next + "…").width > width) break;
    out = next;
  }
  return out.trimEnd() + "…";
}

function setFont(ctx: Context, size: number, weight: number) {
  ctx.font = `${weight} ${size}px Pretendard, "Pretendard Variable", -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  ctx.letterSpacing = `${-size * 0.02}px`;
}

function text(
  ctx: Context,
  value: string,
  x: number,
  y: number,
  width: number,
  size: 13 | 15 | 20 | 28 = 13,
  weight: 400 | 600 | 700 = 600,
  color = MUTED,
  align: "left" | "right" | "center" = "left",
) {
  setFont(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const label = fit(ctx, value, width);
  // Canvas fonts have no font-variant-numeric setter. Use fixed advances for numeric runs.
  if (!/^[-+\d.,]+(?:점|초|장|명|위|%|G|°)?$/.test(label)) {
    ctx.fillText(label, x, y);
    return;
  }
  const digits = Math.max(...Array.from("0123456789", (n) => ctx.measureText(n).width));
  const advances = Array.from(label, (ch) => (/\d/.test(ch) ? digits : ctx.measureText(ch).width));
  const total = advances.reduce((a, b) => a + b, 0);
  ctx.textAlign = "center";
  let cursor = x - (align === "right" ? total : align === "center" ? total / 2 : 0);
  advances.forEach((advance, i) => {
    ctx.fillText(label[i]!, cursor + advance / 2, y);
    cursor += advance;
  });
}

// The printed title and score are drawn independently of the site UI.
// Use only the artwork for this game. Never fetch player-supplied media.
async function loadArt(kind: GameShareSummary["record"]["kind"]) {
  const image = new Image();
  const id = kind === "liar" ? "word-liar" : kind;
  image.src = gameCoverSrc(id);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      image.decode().then(() => image),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 4000);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function drawPoster(ctx: Context, s: GameShareSummary, art: HTMLImageElement | null) {
  const r = s.record;
  const best = s.podium[0]?.metric ?? "—";
  const center = (label: string, y: number, size: 13 | 15 | 20 | 28, color = INK, width = WIDTH) =>
    text(ctx, label, 180, y, width, size, size === 13 ? 600 : 700, color, "center");
  function picture(x = 0, y = 0, w = 360, h = 240) {
    if (!art) {
      rect(ctx, x, y, w, h, INK);
      return;
    }
    const scale = Math.max(w / art.naturalWidth, h / art.naturalHeight);
    const sw = w / scale,
      sh = h / scale;
    ctx.drawImage(
      art,
      (art.naturalWidth - sw) / 2,
      (art.naturalHeight - sh) / 2,
      sw,
      sh,
      x,
      y,
      w,
      h,
    );
  }
  // Keep Korean lettering as text, so the alternate MBTI liar mode keeps its own name.
  function lettering(
    value: string,
    x: number,
    y: number,
    size: number,
    width: number,
    angle = 0,
    face = PAPER,
    edge = INK,
    outline = 3,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    setFont(ctx, size, 700);
    ctx.letterSpacing = `${-size * 0.055}px`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = outline * 2;
    ctx.strokeStyle = edge;
    if (outline) ctx.strokeText(value, 0, 0, width);
    ctx.fillStyle = face;
    ctx.fillText(value, 0, 0, width);
    ctx.restore();
  }
  function strip(y: number, color: string) {
    for (let i = 0; i < 36; i++) rect(ctx, i * 10, y + (i % 2) * 10, 10, 10, color);
  }
  switch (r.kind) {
    case "foley": {
      const midnight = "#292442";
      const gold = "#FFCF4E";
      picture(0, 0, 360, 234);
      lettering(s.gameName, 180, 190, 41, 313, -0.045, PAPER, midnight, 4);
      rect(ctx, 0, 234, 360, 100, midnight);
      rect(ctx, 0, 234, 360, 3, gold);
      ctx.save();
      ctx.translate(LEFT, 271);
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = gold;
      ctx.stroke(new Path2D(GAME_GLYPHS.speak));
      ctx.restore();
      text(ctx, s.subline, LEFT + 36, 266, WIDTH - 36, 13, 600, gold);
      text(ctx, s.headline, LEFT + 36, 296, WIDTH - 36, 20, 700, PAPER);
      break;
    }
    case "secret-mission": {
      const ink = "#153D37";
      const paper = "#F8F1DD";
      picture(0, 0, 360, 231);
      lettering(s.gameName, 180, 182, 44, 320, -0.055, PAPER, ink, 4);
      rect(ctx, 0, 231, 360, 103, paper);
      rect(ctx, 0, 231, 360, 4, ink);
      ctx.save();
      ctx.translate(LEFT - 2, 258);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = ink;
      ctx.stroke(new Path2D(GAME_GLYPHS.detective));
      ctx.restore();
      text(ctx, s.headline, LEFT + 30, 271, 224, 20, 700, ink);
      text(ctx, best, RIGHT, 271, 55, 20, 700, ink, "right");
      text(ctx, s.subline, LEFT, 307, WIDTH, 13, 600, ink);
      break;
    }
    case "witness": {
      picture(0, 0, 360, 224);
      lettering(s.gameName, 180, 180, 43, 320, -0.04, PAPER, INK, 4);
      rect(ctx, 0, 224, 360, 110, INK);
      rect(ctx, 0, 224, 360, 4, "#FFCF4D");
      ctx.save();
      ctx.translate(LEFT - 2, 257);
      ctx.lineCap = "round";
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#FFCF4D";
      ctx.stroke(new Path2D(GAME_GLYPHS.search));
      ctx.restore();
      text(ctx, s.headline, LEFT + 30, 269, 136, 20, 700, PAPER);
      text(ctx, best, RIGHT, 269, 144, 20, 700, "#FFCF4D", "right");
      text(ctx, s.subline, LEFT, 305, WIDTH, 13, 600, LINE);
      break;
    }
    case "ice-brawl": {
      picture();
      lettering(s.gameName, 180, 180, 43, 322, -0.055, PAPER, "#113E75", 4);
      rect(ctx, 0, 227, 360, 107, "#E0F7FF");
      rect(ctx, 0, 227, 360, 4, "#42D9FF");
      ctx.save();
      ctx.translate(LEFT - 2, 259);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = BLUE;
      ctx.stroke(new Path2D(GAME_GLYPHS.trophy));
      ctx.restore();
      text(ctx, s.headline, LEFT + 30, 271, 168, 20, 700, "#113E75");
      text(ctx, best, RIGHT, 271, 115, 20, 700, "#113E75", "right");
      center(s.subline, 306, 13, MUTED);
      break;
    }
    case "racing": {
      picture();
      lettering(s.gameName, 180, 181, 43, 322, -0.055, PAPER, INK, 4);
      rect(ctx, 0, 220, 360, 114, INK);
      strip(220, PAPER);
      ctx.save();
      ctx.translate(LEFT - 2, 264);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#42D9FF";
      ctx.stroke(new Path2D(GAME_GLYPHS.flag));
      ctx.restore();
      text(ctx, s.headline, LEFT + 30, 276, 174, 20, 700, PAPER);
      text(ctx, best, RIGHT, 276, 104, 20, 700, "#42D9FF", "right");
      text(ctx, s.subline, LEFT, 308, WIDTH, 13, 600, LINE);
      break;
    }
    case "clocktower": {
      picture();
      ctx.save();
      ctx.transform(1, -0.055, 0, 1, 0, 0);
      rect(ctx, 0, 211, 360, 62, INK);
      strip(211, PAPER);
      ctx.restore();
      lettering(s.gameName, 177, 171, 43, 323, -0.055, PAPER, INK, 4);
      rect(ctx, 0, 249, 360, 87, INK);
      center(s.headline, 262, 20, PAPER);
      center(r.finish, 296, 28, PAPER);
      center(s.subline, 323, 13, LINE);
      break;
    }
    case "snap-pang": {
      // Instant print with a tilted exposure and round-by-round peak scores.
      rect(ctx, 0, 0, 360, 334, INK);
      ctx.save();
      ctx.translate(180, 134);
      ctx.rotate(-0.05);
      rect(ctx, -160, -114, 320, 236, PAPER);
      picture(-153, -107, 306, 184);
      lettering(s.gameName, 0, 100, 32, 288, 0, INK, PAPER, 0);
      ctx.restore();
      text(ctx, s.headline, LEFT, 282, 220, 20, 700, PAPER);
      text(ctx, best, RIGHT, 282, 92, 20, 700, PAPER, "right");
      const count = r.peaks.length;
      text(ctx, count ? "라운드 최고점" : `${r.rounds}라운드`, LEFT, 313, 100, 13, 600, PAPER);
      const step = 216 / Math.max(1, count);
      r.peaks.forEach((pts, i) => {
        const h = Math.max(2, (19 * pts) / Math.max(1, ...r.peaks));
        rect(ctx, RIGHT - 216 + i * step, 322 - h, Math.max(1, step - 3), h, PAPER);
      });
      break;
    }
    case "mafia": {
      rect(ctx, 0, 0, 360, 640, INK);
      picture(0, 0, 360, 205);
      center("자 동   사 회 자", 222, 13, PAPER);
      lettering("마 피 아", 180, 176, 54, 295, 0, PAPER, INK, 3);
      rect(ctx, LEFT, 240, WIDTH, 1, MUTED);
      center(s.headline, 268, s.headline.length > 10 ? 20 : 28, PAPER);
      center(
        `${r.day}일차   /   생존 ${r.alive}명   /   탈락 ${s.playerCount - r.alive}명`,
        308,
        15,
        LINE,
      );
      break;
    }
    case "drawing": {
      picture();
      // A sketchbook edge, with individually typeset, alternating syllables.
      rect(ctx, 0, 212, 360, 120, PAPER);
      for (let i = 0; i < 18; i++) {
        dot(ctx, 10 + i * 20, 222, 4, INK);
        rect(ctx, 9 + i * 20, 202, 2, 20, INK);
      }
      Array.from(s.gameName).forEach((ch, i) =>
        lettering(ch, 122 + i * 58, 174 + (i % 2) * 7, 56, 62, (i - 1) * 0.15, INK, PAPER, 5),
      );
      text(ctx, s.headline, LEFT, 259, WIDTH, 20, 700, INK);
      rect(ctx, LEFT, 279, WIDTH, 1);
      text(ctx, `${s.subline} · 이야기 ${r.stories}개`, LEFT, 306, 185);
      text(ctx, `그림 ${r.pictures}장`, RIGHT, 304, 126, 20, 700, BLUE, "right");
      break;
    }
    case "auction": {
      picture(0, 0, 360, 215);
      lettering(s.gameName, 180, 182, 40, 304, -0.04);
      for (let x = 0; x < 360; x += 12) dot(ctx, x + 6, 215, 6, PAPER);
      text(ctx, "낙찰 명세서", LEFT, 241, 133, 15, 700, INK);
      text(ctx, `낙찰 ${r.sold}건   유찰 ${r.unsold}건`, RIGHT, 241, 182, 13, 600, MUTED, "right");
      rule(ctx, 259, true);
      text(ctx, s.headline, LEFT, 289, 151, 15, 700, INK);
      text(ctx, best, RIGHT, 288, 159, 28, 700, INK, "right");
      rule(ctx, 318, true);
      break;
    }
    case "temperature": {
      picture(0, 0, 360, 226);
      lettering("마음의", 78, 54, 35, 130, -0.09);
      lettering("온도", 272, 69, 52, 131, 0.1);
      text(ctx, s.headline, LEFT, 256, 205, 20, 700, INK);
      if (r.answer !== null) {
        text(ctx, `${r.answer}°`, RIGHT, 254, 103, 28, 700, BLUE, "right");
        rect(ctx, LEFT, 287, WIDTH, 5, LINE);
        rect(ctx, LEFT, 287, (WIDTH * r.answer) / 100, 5, BLUE);
        for (let i = 0; i <= 10; i++)
          rect(ctx, LEFT + (WIDTH * i) / 10, 294, 1, i % 5 ? 4 : 8, MUTED);
        for (const v of r.guesses) dot(ctx, LEFT + (WIDTH * v) / 100, 285, 3, INK);
        dot(ctx, LEFT + (WIDTH * r.answer) / 100, 289, 6, BLUE);
        text(ctx, "0°", LEFT, 316, 40);
        center(`마지막 정답 온도 · 예측 ${r.guesses.length}개`, 316, 13);
        text(ctx, "100°", RIGHT, 316, 45, 13, 600, MUTED, "right");
      } else center(`${s.subline} · 총 ${r.turns}번의 추리`, 303, 15);
      break;
    }
    case "clue": {
      picture(0, 0, 360, 227);
      lettering(s.gameName, 99, 48, 48, 162, -0.12);
      // A pin and dotted itinerary between the case name and final clue.
      const distance = r.nearest;
      const value =
        distance === null
          ? `${r.submissions}개`
          : distance < 1000
            ? `${Math.round(distance)}m`
            : `${(distance / 1000).toFixed(1)}km`;
      dot(ctx, 32, 254, 8, INK);
      dot(ctx, 32, 254, 3, PAPER);
      for (let y = 267; y < 303; y += 6) dot(ctx, 32, y, 1.4, MUTED);
      dot(ctx, 32, 307, 5, BLUE);
      text(ctx, s.headline, 54, 254, 284, 20, 700, INK);
      text(ctx, `${s.subline} · ${r.total}문제`, 54, 284, 153);
      text(ctx, distance === null ? "제출한 답" : "최단 거리", 54, 307, 136);
      text(ctx, value, RIGHT, 300, 146, 28, 700, INK, "right");
      break;
    }
    case "toast": {
      picture();
      ctx.beginPath();
      ctx.ellipse(180, 251, 225, 63, 0, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      rect(ctx, 0, 236, 360, 97, INK);
      lettering(s.gameName, 180, 192, 41, 295, 0, PAPER, INK, 4);
      center(s.headline, 241, 20, PAPER);
      center(
        r.questions ? `적중률 ${Math.round((100 * r.matches) / r.questions)}%` : "적중률 —",
        278,
        28,
        PAPER,
      );
      center(`${s.subline} · 질문 ${r.questions}개 중 ${r.matches}회 적중`, 313, 13, LINE);
      break;
    }
    case "mbti-intro": {
      picture(0, 0, 360, 212);
      lettering("MBTI", 180, 174, 54, 235, 0, INK, PAPER, 4);
      center("자기소개 게임", 229, 15);
      center(s.headline, 261, 20);
      ["EI", "SN", "TF", "JP"].forEach((pair, i) => {
        const n = r.types.filter((t) => t[i] === pair[0]).length;
        const x = LEFT + i * 81;
        text(ctx, `${pair[0]} ${n}`, x, 298, 34, 13, 700, INK);
        text(ctx, `${r.types.length - n} ${pair[1]}`, x + 72, 298, 36, 13, 700, MUTED, "right");
        rect(ctx, x, 314, 72, 6, LINE);
        if (r.types.length) rect(ctx, x, 314, (72 * n) / r.types.length, 6, BLUE);
      });
      break;
    }
    case "liar": {
      picture(0, 0, 360, 214);
      lettering(s.gameName, 180, 186, 35, 316, -0.045);
      text(ctx, s.headline, LEFT, 241, 170, 20, 700, INK);
      text(ctx, `라이어 · ${r.liar}`, RIGHT, 241, 145, 13, 700, MUTED, "right");
      rect(ctx, LEFT, 262, WIDTH, 1, INK);
      rect(ctx, 180, 262, 1, 65, INK);
      text(ctx, s.subline, LEFT, 281, 149);
      text(ctx, "마지막 추리", 195, 281, 143);
      text(ctx, r.common, LEFT, 310, 150, r.common.length > 7 ? 15 : 20, 700, BLUE);
      text(ctx, r.guess, 195, 310, 143, r.guess.length > 7 ? 15 : 20, 700, INK);
      break;
    }
    case "lobby": {
      picture();
      lettering(s.gameName, 180, 201, 36, 311, 0);
      center(s.headline, 271, 20);
      center(`라운드 ${r.round} · 함께한 사람 ${s.playerCount}명`, 307, 15);
      break;
    }
  }
}

function drawRoster(ctx: Context, s: GameShareSummary) {
  const record = s.record;
  const dark = record.kind === "mafia";
  const ink = dark ? PAPER : INK;
  const muted = dark ? LINE : MUTED;
  if (record.kind === "foley") {
    const awards = new Set(s.podium.map((row) => row.metric));
    Array.from(awards).forEach((award, i) => {
      const y = 351 + i * 52;
      const winners = s.podium.filter((row) => row.metric === award).map((row) => row.nickname);
      text(ctx, award, LEFT, y, WIDTH - 124, 13, 600, MUTED);
      if (winners.length > 1)
        text(ctx, `공동 수상 ${winners.length}명`, RIGHT, y, 124, 13, 600, BLUE, "right");
      text(ctx, winners.join(" · "), LEFT, y + 19, WIDTH, 15, 700, INK);
      if (i < awards.size - 1) rule(ctx, y + 34);
    });
    return;
  }
  if (record.kind === "lobby") {
    text(ctx, s.subline, LEFT, 353, WIDTH);
    rect(ctx, LEFT, 368, WIDTH, 1, ink);
    const names = s.podium.slice(0, 10);
    const mine = s.myHighlight;
    if (mine && !names.some((row) => row.isViewer))
      names.splice(9, 1, { ...mine, rank: 0, isViewer: true });
    names.forEach((row, i) => {
      const y = 385 + 33 * Math.floor(i / 2);
      const x = LEFT + (i % 2) * 163;
      text(ctx, row.nickname, x, y, 150, 15, 700, row.isViewer ? BLUE : ink);
      rect(ctx, x, y + 16, 150, 1);
    });
    return;
  }
  const ranked =
    !["mbti-intro", "liar", "mafia", "lobby"].includes(record.kind) &&
    !(record.kind === "drawing" && !record.scored);
  const labels = {
    "secret-mission": "인정받은 미션 점수",
    witness: "정답 수 · 답변 시간",
    racing: "완주 시간",
    "ice-brawl": "점수 · 물에 빠진 횟수",
    clocktower: "도착 시간",
    auction: "최종 자산",
    mafia: "역할 · 생존 여부",
    "mbti-intro": "공개 유형",
    liar: "역할",
    "snap-pang": "미션 점수",
    toast: "적중 점수",
    clue: "추리 점수",
    temperature: "예측 점수",
    drawing: ranked ? "그림 점수" : "완성한 그림",
    lobby: "참가 기록",
  };
  const nameStart = ranked ? LEFT + 41 : LEFT;
  if (ranked) text(ctx, "순위", LEFT, 353, 36);
  text(
    ctx,
    record.kind === "clocktower" ? "항목" : record.kind === "drawing" ? "작가" : "참가자",
    nameStart,
    353,
    110,
    13,
    600,
    muted,
  );
  if (record.kind === "auction") text(ctx, "손익", 246, 353, 78, 13, 600, muted, "right");
  text(ctx, labels[record.kind], RIGHT, 353, 150, 13, 600, muted, "right");
  rect(ctx, LEFT, 368, WIDTH, 1, ink);
  if (record.kind === "drawing") rect(ctx, LEFT + 32, 369, 1, 171, LINE);
  const rows = s.podium.slice(0, 5);
  const mine = s.myHighlight;
  const extra = mine && !rows.some((row) => row.isViewer && row.metric === mine.metric);
  const height = Math.min(50, (extra ? 142 : 171) / Math.max(1, rows.length));
  if (!rows.length) text(ctx, "표시할 기록이 없어요.", LEFT, 401, WIDTH, 15, 400, muted);
  rows.forEach((row, i) => {
    const top = 369 + i * height;
    const y = top + height / 2 - (record.kind === "clocktower" ? 2 : 0);
    const picked = record.kind === "clocktower" ? record.picked[i] : ranked && row.rank === 1;
    if (row.isViewer) rect(ctx, LEFT, top, WIDTH, height, dark ? MUTED : TINT);
    if (ranked)
      text(ctx, String(row.rank).padStart(2, "0"), LEFT, y, 36, 15, 700, picked ? BLUE : muted);
    const metricWidth =
      record.kind === "clocktower" || record.kind === "mafia" || record.kind === "witness"
        ? 132
        : 104;
    const nameWidth = record.kind === "auction" ? 99 : RIGHT - nameStart - metricWidth - 6;
    if (row.profit) text(ctx, row.profit, 246, y, 78, 13, 600, muted, "right");
    setFont(ctx, 15, 700);
    const name = fit(ctx, row.nickname, nameWidth - (row.isViewer ? 32 : 0));
    text(ctx, name + (row.isViewer ? " (나)" : ""), nameStart, y, nameWidth, 15, 700, ink);
    if (record.kind === "mbti-intro") {
      Array.from(row.metric)
        .slice(0, 4)
        .forEach((letter, j) => {
          const x = RIGHT - 86 + j * 25;
          rect(ctx, x - 10, y - 10, 20, 20, INK);
          text(ctx, letter, x, y, 20, 13, 700, PAPER, "center");
        });
    } else {
      text(
        ctx,
        row.metric,
        RIGHT,
        y,
        record.kind === "auction" ? 86 : metricWidth,
        15,
        700,
        picked ? BLUE : ink,
        "right",
      );
    }
    if (record.kind === "clocktower") {
      const max = Math.max(1, ...record.times);
      const trackY = Math.round(y + 12);
      rect(ctx, nameStart, trackY, RIGHT - nameStart, 1);
      const x = nameStart + ((RIGHT - nameStart - 3) * record.times[i]!) / max;
      dot(ctx, x, trackY, 3, picked ? BLUE : ink);
    } else if (dark) {
      if (i < rows.length - 1) rect(ctx, LEFT, Math.round(top + height), WIDTH, 1, MUTED);
    } else if (i < rows.length - 1) rule(ctx, Math.round(top + height), record.kind === "auction");
  });
  if (extra) {
    rule(ctx, 512);
    text(ctx, `나 · ${mine.nickname}`, LEFT, 528, 144, 13, 700, ink);
    const rank = ranked && mine.rank ? `${mine.rank}위 · ` : "";
    text(ctx, rank + mine.metric, RIGHT, 528, 166, 13, 700, ink, "right");
  }
}

function drawFooter(ctx: Context, s: GameShareSummary) {
  const { shareUrl } = s;
  const dark = s.record.kind === "mafia";
  const color = dark ? PAPER : INK;
  rule(ctx, 544, s.record.kind === "auction");
  text(
    ctx,
    s.record.kind === "lobby" ? s.gameName : s.roomTitle || s.gameName,
    LEFT,
    568,
    206,
    15,
    700,
    color,
  );
  text(
    ctx,
    `${s.playerCount}${s.record.kind === "clocktower" ? "개 항목" : "명 참여"} · QR로 게임 열기`,
    LEFT,
    591,
    206,
    13,
    400,
    dark ? LINE : MUTED,
  );
  text(ctx, "sliper.", LEFT, 615, 180, 15, 700, color);
  if (dark) rect(ctx, 258, 546, 92, 92, PAPER);
  const { modules } = QRCode.create(shareUrl);
  // Integer pixel modules plus the four-module quiet zone keep codes readable after resizing.
  const cell = Math.floor((88 * SCALE) / (modules.size + 8));
  const edge = modules.size * cell;
  const x = RIGHT * SCALE - edge;
  const y = Math.round(592 * SCALE - edge / 2);
  ctx.save();
  ctx.resetTransform();
  ctx.fillStyle = INK;
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) ctx.fillRect(x + col * cell, y + row * cell, cell, cell);
    }
  }
  ctx.restore();
}

export interface RenderedShareCard {
  blob: Blob;
  dataUrl: string;
  filename: string;
}

export async function renderGameShareCardPng(
  summary: GameShareSummary,
): Promise<RenderedShareCard> {
  const canvas = document.createElement("canvas");
  canvas.width = 360 * SCALE;
  canvas.height = 640 * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("결과 카드를 생성할 수 없는 브라우저 환경이에요.");
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";
  rect(ctx, 0, 0, 360, 640, PAPER);
  const art = await loadArt(summary.record.kind);
  drawPoster(ctx, summary, art);
  drawRoster(ctx, summary);
  drawFooter(ctx, summary);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error("이미지를 만들지 못했어요."))),
      "image/png",
    );
  });
  return {
    blob,
    dataUrl: canvas.toDataURL("image/png"),
    filename: `sliper-${summary.gameId}-result.png`,
  };
}
