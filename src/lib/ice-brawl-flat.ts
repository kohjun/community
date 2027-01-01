import { ICE_BODY_RADIUS, ICE_RADIUS, type IceFrame, type IcePlayer } from "@/domain/ice-brawl";

// Low graphics mode for browsers without WebGL2. Use the same coordinates, hit
// radii and player order as the 3D arena and the authoritative simulation.
export function createFlatIce(canvas: HTMLCanvasElement, me: string, roster: readonly IcePlayer[]) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const colors = ["#e95148", "#4572ed", "#efad25", "#934de4", "#008d86", "#e74194"];
  const circle = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  function render(frame: IceFrame) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, (w * scale) / 2, h * scale * 0.54);
    const unit = Math.min(w * 0.34, h * 0.38) / (ICE_RADIUS * 0.56 + frame.radius * 0.44);
    ctx.fillStyle = "#0f6493";
    ctx.fillRect(-w, -h, w * 2, h * 2);
    circle(0, 6, frame.radius * unit + 4, "#65cff5");
    circle(0, 0, frame.radius * unit + 3, "white");
    circle(0, 0, frame.radius * unit, "#bfeafa");
    for (const item of frame.items) {
      const x = item.x * unit,
        y = item.y * unit,
        r = item.radius * unit;
      circle(x, y, r + 1, "#327993");
      circle(
        x,
        y,
        r,
        item.kind === "snowball" ? "white" : item.kind === "banana" ? "#ffce3b" : "#fa6276",
      );
      ctx.fillStyle = "#143358";
      ctx.textAlign = "center";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText({ banana: "껍질", magnet: "자석", snowball: "눈" }[item.kind], x, y + 4);
    }
    frame.players.forEach((p, i) => {
      if (p.out) return;
      const x = p.x * unit,
        y = p.y * unit,
        r = ICE_BODY_RADIUS * unit;
      if (p.id === me || p.shield) circle(x, y, r + 4, p.shield ? "white" : "#ffce24");
      circle(x, y, r + 1, "#143258");
      circle(x, y, r, colors[i % colors.length]!);
      circle(x, y + r * 0.12, r * 0.78, "white");
      for (const side of [-1, 1])
        circle(x + r * (side * 0.29 + p.dx * 0.16), y + r * p.dy * 0.24, r * 0.13, "#092346");
      circle(x + p.dx * 0.19 * r, y + r * 0.34, r * 0.16, "#ffa22b");
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#0d3656";
      const text = roster[i]?.nickname + " " + p.score;
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.id === me ? "#ffe361" : "white";
      ctx.strokeText(text, x, y - r - 8, 95);
      ctx.fillText(text, x, y - r - 8, 95);
    });
  }
  return { render, dispose() {} };
}
