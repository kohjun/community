import * as THREE from "three";
import { ICE_RADIUS, type IceFrame } from "@/domain/ice-brawl";
import { createIceActors, iceSuit, instances } from "./ice-brawl-models";

const tau = 2 * Math.PI;
const toHex = (tint: number) => "#" + tint.toString(16).padStart(6, "0");
function drawing(width: number, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { ctx, texture };
}

// Seeded decoration keeps ice seams and floating islands in place when a phone rotates/reconnects.
function sequence() {
  let n = 57;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function iceTexture() {
  const { ctx, texture } = drawing(1024);
  const rand = sequence();
  ctx.translate(512, 512);
  const ice = ctx.createRadialGradient(-60, -120, 10, 0, 0, 518);
  ice.addColorStop(0, "#f5ffff");
  ice.addColorStop(0.74, "#bcf4ff");
  ice.addColorStop(0.945, "#86ddf8");
  ice.addColorStop(1, "#c9ffff");
  ctx.fillStyle = ice;
  ctx.fillRect(-512, -512, 1024, 1024);
  const circle = (r: number, color: string, w: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  for (let i = 0; i < 120; i++) {
    const x = rand() * 1024 - 512,
      z = rand() * 1024 - 512;
    ctx.fillStyle = "#ffffff33";
    ctx.beginPath();
    ctx.moveTo(x, z);
    const size = 20 + rand() * 150;
    ctx.lineTo(x + size, z - size * 0.68);
    ctx.lineTo(x + size, z - size * 0.68 + rand() * 17);
    ctx.fill();
  }
  for (let i = 0; i < 19; i++) {
    ctx.rotate(tau / 19);
    let x = 511;
    let y = rand() * 40;
    for (let j = 0; j < 4; j++) {
      const next = x - 10 - rand() * (i % 3 ? 32 : 64);
      const side = y + (j % 2 ? -1 : 1) * (5 + rand() * 38);
      ctx.beginPath();
      ctx.moveTo(x, y - 4 + j);
      ctx.lineTo(next, side);
      ctx.lineTo(x, y + 4 - j);
      ctx.fillStyle = "#29a8d770";
      ctx.fill();
      ctx.lineWidth = 4 - j;
      ctx.strokeStyle = "#ffffffbb";
      ctx.stroke();
      x = next;
      y = side;
    }
  }
  circle(503, "#ffffff", 18);
  circle(475, "#f6ffffba", 4);
  ctx.setLineDash([22, 10]);
  circle(462, "#f4ffffc9", 9);
  ctx.setLineDash([]);
  circle(124, "#72d0ed69", 8);
  circle(139, "#72d0ed40", 3);
  ctx.strokeStyle = "#61cbea66";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    ctx.rotate(tau / 6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 92);
    ctx.moveTo(-26, 74);
    ctx.lineTo(0, 53);
    ctx.lineTo(26, 74);
    ctx.stroke();
  }
  return texture;
}

function ocean(scene: THREE.Scene) {
  const { ctx, texture } = drawing(1024);
  const rand = sequence();
  const sea = ctx.createRadialGradient(512, 512, 105, 512, 512, 499);
  sea.addColorStop(0, "#2fcce0");
  sea.addColorStop(0.34, "#128bce");
  sea.addColorStop(0.73, "#1059ae");
  sea.addColorStop(1, "#173d87");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 1900; i++) {
    const x = rand() * 1024,
      y = rand() * 1024,
      w = rand() * 34 + 5;
    ctx.fillStyle = i % 9 === 0 ? "#97f9ff66" : i % 3 ? "#8defff1e" : "#17198216";
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.lineTo(x, y - w * 0.1);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x, y + w * 0.09);
    ctx.fill();
  }
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.84;
  scene.add(water);
  const islands = new THREE.Group();
  scene.add(islands);
  const snow = new THREE.MeshLambertMaterial({ flatShading: true });
  const floes = instances(islands, new THREE.CylinderGeometry(1, 1.24, 1, 7), 100, snow);
  const peaks = instances(islands, new THREE.ConeGeometry(1, 1, 7), 100, snow);
  for (const s of [-1, 1]) {
    for (const z of [-8.6, 7.4]) {
      const x = s * (z > 0 ? 13.6 : 12.5);
      floes.put(0x49badf, x, -0.4, z, 2.65, 1.35, 2.04);
      floes.put(0xf1ffff, x, 0.32, z, 2.6, 0.31, 2.03);
      for (let i = 0; i < 3; i++) {
        const u = x + (i - 1) * 1.37,
          v = z + (i % 2 ? -0.5 : 0.49),
          size = i % 2 ? 1.04 : 0.76;
        for (let j = 0; j < 3; j++) {
          const radius = (1 - j * 0.19) * size;
          const y = 0.55 + (0.67 + j * 0.68) * size;
          peaks.put(0x087890, u, y, v, radius, 1.82 * size, radius);
          peaks.put(0xf0ffff, u, y + 0.27 * size, v, radius * 0.9, 1.66 * size, radius * 0.9);
        }
      }
    }
    for (let k = 0; k < 15; k++) {
      const z = -11.6 + rand() * 23.2;
      const x = s * (Math.sqrt(Math.max(0, 121 - z * z)) + 1.6 + rand() * 8.5);
      const size = 0.24 + rand() * 0.77;
      floes.put(0x70d9fe, x, -0.73, z, size, 0.44, size * 0.66, 0, k);
      floes.put(0xebffff, x, -0.47, z, size * 0.94, 0.19, size * 0.62, 0, k);
    }
  }
  peaks.flush();
  floes.flush();
  const glints = instances(
    scene,
    new THREE.OctahedronGeometry(1),
    144,
    new THREE.MeshBasicMaterial(),
  );
  const reflections = Array.from({ length: 108 }, () => ({
    x: rand() * 43 - 21.5,
    z: rand() * 26 - 13,
  }));
  return (time: number) => {
    islands.position.y = Math.sin(time * 1.55) * 0.085;
    for (const [i, spot] of reflections.entries()) {
      const a = time * 1.7 + i;
      const beam = 0.2 + 0.19 * Math.sin(a);
      glints.put(0xafffff, spot.x + Math.sin(a) * 0.3, -0.81, spot.z, beam, 0.012, beam * 0.16);
      if (i % 7 === 0)
        glints.put(
          0xe5ffff,
          spot.x + Math.sin(a) * 0.3,
          -0.81,
          spot.z,
          beam * 0.12,
          0.01,
          beam * 0.75,
        );
    }
    glints.flush();
  };
}

function rink(scene: THREE.Scene) {
  const platform = new THREE.Group();
  const wall = new THREE.MeshLambertMaterial({ flatShading: true });
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.97, 0.93, 64, 1, true), wall);
  wall.color.setHex(0x49bddf);
  ice.position.y = -0.48;
  platform.add(ice);
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1.008, 0.18, 64, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xe4ffff }),
  );
  rim.position.y = -0.09;
  platform.add(rim);
  const cap = new THREE.Mesh(
    new THREE.CircleGeometry(1, 80),
    new THREE.MeshBasicMaterial({ map: iceTexture() }),
  );
  cap.rotation.x = -Math.PI / 2;
  platform.add(cap);
  const icicles = instances(
    platform,
    new THREE.ConeGeometry(1, 1, 5),
    54,
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  );
  const rand = sequence();
  for (let i = 0; i < 54; i++) {
    const a = (i * tau) / 54;
    const h = 0.2 + rand() * 0.68;
    icicles.put(
      i % 2 ? 0xb6f6ff : 0x88e9ff,
      Math.cos(a) * 0.993,
      -0.1 - h / 2,
      Math.sin(a) * 0.993,
      0.036,
      h,
      0.033,
      Math.PI,
    );
  }
  icicles.flush();
  scene.add(platform);
  return platform;
}

function badge(scene: THREE.Scene, name: string, mine: boolean, suit: number) {
  const { ctx, texture } = drawing(252, 66);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false }),
  );
  sprite.renderOrder = mine ? 12 : 11;
  scene.add(sprite);
  const chars = [...name];
  const short = chars.length <= 6 ? name : chars.slice(0, 5).join("") + "…";
  let previous = -1,
    arrow = "down";
  let width = 0;
  return (score: number, direction = arrow) => {
    if (score !== previous || direction !== arrow) {
      arrow = direction;
      const below = arrow === "up";
      previous = score;
      ctx.clearRect(0, 0, 252, 66);
      ctx.font = '800 28px "Pretendard", "Apple SD Gothic Neo", sans-serif';
      const text = short + "  " + score;
      width = Math.min(mine ? 218 : 246, Math.ceil(ctx.measureText(text).width) + 50);
      const left = 126 - width / 2;
      ctx.save();
      if (below) ctx.translate(0, 14);
      ctx.beginPath();
      ctx.roundRect(left, 3, width, 46, 20);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = mine ? "#573104" : "#efffff";
      ctx.fillStyle = mine ? "#ffe238" : "#102645";
      ctx.fill();
      ctx.stroke();
      if (mine) {
        ctx.beginPath();
        if (arrow === "left" || arrow === "right") {
          const s = arrow === "right" ? 1 : -1;
          const tip = 126 + s * (width / 2 - 3);
          ctx.moveTo(tip, 16);
          ctx.lineTo(tip + 15 * s, 26);
          ctx.lineTo(tip, 36);
        } else {
          ctx.moveTo(114, below ? 6 : 46);
          ctx.lineTo(126, below ? -10 : 62);
          ctx.lineTo(138, below ? 6 : 46);
        }
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(left + 18, 26, 9, 0, tau);
      ctx.fillStyle = toHex(suit);
      ctx.fill();
      ctx.fillStyle = mine ? "#291b08" : "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(text, left + 33, 27, width - 44);
      ctx.restore();
      texture.needsUpdate = true;
    }
    return { sprite, width };
  };
}

export function createIceScene(
  canvas: HTMLCanvasElement,
  me: string,
  roster: readonly { id: string; nickname: string }[],
) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setClearColor(0x134986);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-20, 20, 11, -9, 0.1, 100);
  const key = new THREE.DirectionalLight(0xfff4de, 2.32);
  key.position.set(-6, 12, 5);
  scene.add(key, new THREE.HemisphereLight(0xf6feff, 0x8dbfff, 2.05));
  const sea = ocean(scene);
  const platform = rink(scene);
  const seats = new Map(roster.map((p, i) => [p.id, i]));
  const draw = createIceActors(scene, me, seats);
  const labels = new Map(
    roster.map((p, i) => [p.id, badge(scene, p.nickname, p.id === me, iceSuit(i))]),
  );
  let width = 0,
    height = 0,
    slope = 0,
    unit = 1;
  const occupied: { x: number; y: number; w: number; h: number }[] = [];

  function render(frame: IceFrame) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 1 || h < 1) return;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2, Math.sqrt(2_000_000 / (w * h))));
      renderer.setSize(w, h, false);
      slope = THREE.MathUtils.clamp((1.1 * h) / w, 0.6, 0.81);
      camera.position.set(0, slope * 42, Math.sqrt(1 - slope * slope) * 42);
      camera.lookAt(0, 0, 0);
    }
    const framing = ICE_RADIUS * 0.56 + frame.radius * 0.44;
    unit = Math.min(w * 0.35, (h * 0.381) / slope) / framing;
    camera.left = (-w * 0.5) / unit;
    camera.right = -camera.left;
    camera.top = (h * 0.54) / unit;
    camera.bottom = (-h * 0.46) / unit;
    camera.updateProjectionMatrix();
    const time = performance.now() / 1000;
    sea(time);
    platform.scale.set(frame.radius, 1, frame.radius);
    draw(frame, time);
    occupied.length = 0;
    const size = THREE.MathUtils.clamp(h / 415, 0.91, 1.46);
    const labelScale = size / 2.55;
    const cosine = Math.sqrt(1 - slope * slope);
    // Hide remote names that would cover players or items in a pile-up.
    for (const p of frame.players) {
      if (!p.out)
        occupied.push({
          x: p.x * unit,
          y: (p.y * slope - 0.55) * unit,
          w: 0.71 * unit,
          h: 0.88 * unit,
        });
    }
    for (const p of frame.items) {
      occupied.push({
        x: p.x * unit,
        y: (p.y * slope - p.radius * cosine) * unit,
        w: p.radius * unit,
        h: p.radius * unit,
      });
    }
    // Project labels onto a plane parallel to the camera to keep them a fixed size on phones.
    const ordered = [...frame.players].sort((a, b) => Number(b.id === me) - Number(a.id === me));
    for (const p of ordered) {
      const label = labels.get(p.id)?.(p.score);
      if (!label) continue;
      const { sprite, width: labelWidth } = label;
      sprite.visible = !p.out;
      if (!sprite.visible) continue;
      const x = p.x * unit;
      const y = p.y * slope * unit;
      const half = labelWidth * labelScale * 0.5;
      const above = y - unit * 1.52 - 11 * size;
      const below = y + unit * 0.44 + 14 * size;
      const side = p.x > 0 ? 1 : -1;
      const placements = [
        [x, above],
        [x, below],
        [x + side * (half + unit * 0.95), y - unit * 0.48],
        [x - side * (half + unit * 0.95), y - unit * 0.48],
        [x + side * half * 0.45, above],
        [x + side * half * 0.45, below],
        [x, above - 22 * size],
        [x, below + 22 * size],
      ] as const;
      const slot = placements.find(
        ([px, py]) =>
          Math.abs(px) + half < w * 0.485 &&
          (p.id !== me || px === x || (py !== above && py !== below)) &&
          py > -h * 0.415 &&
          py < h * 0.4 &&
          !occupied.some(
            (other) =>
              Math.abs(other.x - px) < half + other.w &&
              Math.abs(other.y - py) < 10 * size + other.h,
          ),
      );
      if (!slot && p.id !== me) {
        sprite.visible = false;
        continue;
      }
      const [px, offset] = slot ?? (above < -h * 0.43 ? placements[1] : placements[0]);
      if (p.id === me)
        labels.get(p.id)?.(
          p.score,
          px < x ? "right" : px > x ? "left" : offset > y ? "up" : "down",
        );
      occupied.push({ x: px, y: offset, w: half, h: 10 * size });
      sprite.scale.set((252 * labelScale) / unit, (66 * labelScale) / unit, 1);
      sprite.position.set(px / unit, (-offset * cosine) / unit, (offset * slope) / unit);
    }
    renderer.render(scene, camera);
  }
  function dispose() {
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) {
        if (node instanceof THREE.InstancedMesh) node.dispose();
        if (node instanceof THREE.Mesh) node.geometry.dispose();
        const material = node.material;
        material.map?.dispose();
        material.dispose();
      }
    });
    // Game dialogs may reuse the same context on the next mount.
    renderer.resetState();
    renderer.dispose();
  }
  return { render, dispose };
}
