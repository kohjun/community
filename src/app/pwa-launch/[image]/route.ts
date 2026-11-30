import sharp from "sharp";
import {
  SLIPER_LAUNCH_CURVE,
  SLIPER_LAUNCH_LOCKUP_VIEWBOX,
  SLIPER_LAUNCH_SLIPPER_TRANSFORM,
  SLIPER_LAUNCH_TONES,
  SLIPER_LAUNCH_WORDMARK_PATH,
  SLIPER_SLIPPER_PATH,
} from "@/domain/sliper-brand";
import { APPLE_STARTUP_IMAGES } from "@/lib/apple-startup-images";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return APPLE_STARTUP_IMAGES.map(({ image }) => ({ image }));
}

export async function GET(_: Request, { params }: { params: Promise<{ image: string }> }) {
  const { image } = await params;
  const display = APPLE_STARTUP_IMAGES.find((variant) => variant.image === image);
  if (!display) return new Response(null, { status: 404 });

  const { width, height, scale } = display;
  const lockupWidth = Math.min(176, width * 0.43, height * 0.38);
  const lockupHeight = lockupWidth * (108 / 160);
  const x = (width - lockupWidth) / 2;
  const y = height - Math.max(24, Math.min(196, height * 0.16)) - lockupHeight;
  const stops = SLIPER_LAUNCH_TONES.map(
    ({ offset, color }) => `<stop offset="${offset}" stop-color="${color}"/>`,
  ).join("");

  const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">
    <svg width="${width}" height="${height}" viewBox="0 0 400 800" preserveAspectRatio="none">
      <defs><linearGradient id="blue" x1="6%" y1="0%" x2="91%" y2="100%">${stops}</linearGradient></defs>
      <rect width="400" height="800" fill="url(#blue)"/>
      <path fill="#054db6" fill-opacity=".12" d="${SLIPER_LAUNCH_CURVE}"/>
    </svg>
    <svg x="${x}" y="${y}" width="${lockupWidth}" height="${lockupHeight}" viewBox="${SLIPER_LAUNCH_LOCKUP_VIEWBOX}" fill="#fff">
      <path d="${SLIPER_SLIPPER_PATH}" transform="${SLIPER_LAUNCH_SLIPPER_TRANSFORM}"/>
      <path d="${SLIPER_LAUNCH_WORDMARK_PATH}"/>
    </svg>
  </svg>`;
  const png = await sharp(Buffer.from(artwork)).removeAlpha().png({ compressionLevel: 9 }).toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
