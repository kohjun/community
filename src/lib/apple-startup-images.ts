// Portrait screen dimensions in CSS pixels, followed by the device pixel ratio.
const APPLE_DISPLAYS = [
  [320, 568, 2],
  [360, 780, 3],
  [375, 667, 2],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 736, 3],
  [414, 896, 2],
  [414, 896, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
  [466, 678, 3],
  [626, 890, 3],
  [744, 1133, 2],
  [756, 1158, 2],
  [768, 1024, 2],
  [810, 1080, 2],
  [820, 1180, 2],
  [834, 1112, 2],
  [834, 1194, 2],
  [834, 1210, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
] as const;

export const APPLE_STARTUP_IMAGES = APPLE_DISPLAYS.flatMap(([width, height, scale]) =>
  (["portrait", "landscape"] as const).map((orientation) => {
    const [inline, block] = orientation === "portrait" ? [width, height] : [height, width];
    return {
      image: `${inline * scale}x${block * scale}-v1.png`,
      width: inline,
      height: block,
      scale,
      media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${orientation})`,
    };
  }),
);
