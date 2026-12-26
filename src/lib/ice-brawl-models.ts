import * as THREE from "three";
import { ICE_BODY_RADIUS, type IceFrame } from "@/domain/ice-brawl";

const suits = [
  0xff3d4d, 0x3366ff, 0xffb111, 0x05c387, 0x9552ff, 0xff59a4, 0x00ccee, 0xf06618, 0x86c712,
  0x394095, 0xda235d, 0x068079,
];
export const iceSuit = (index: number) => suits[index % suits.length]!;
const white = 0xfffdf2;
const ink = 0x101935;
const tau = Math.PI * 2;

// Batch the moving pieces by shape rather than making a draw call per eye, limb or snow particle.
export function instances(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  count: number,
  material: THREE.Material,
) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  parent.add(mesh);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let index = 0;
  return {
    put(
      tint: number,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      rx = 0,
      ry = 0,
      rz = 0,
      base?: THREE.Matrix4,
    ) {
      pose.position.set(x, y, z);
      pose.scale.set(sx, sy, sz);
      pose.rotation.set(rx, ry, rz);
      pose.updateMatrix();
      if (base) pose.matrix.premultiply(base);
      mesh.setMatrixAt(index, pose.matrix);
      mesh.setColorAt(index++, color.setHex(tint));
    },
    flush() {
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      index = 0;
    },
  };
}

export function createIceActors(scene: THREE.Scene, me: string, seats: Map<string, number>) {
  const toys = new THREE.MeshPhongMaterial({ shininess: 18, specular: 0x222638 });
  const balls = instances(scene, new THREE.SphereGeometry(1, 14, 10), 540, toys);
  const flakes = instances(scene, new THREE.IcosahedronGeometry(1), 420, toys);
  const rings = instances(
    scene,
    new THREE.RingGeometry(0.87, 1, 40).rotateX(-Math.PI / 2),
    64,
    new THREE.MeshBasicMaterial(),
  );
  const shadows = instances(
    scene,
    new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    40,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.25, depthWrite: false }),
  );
  const avatar = new THREE.Object3D();
  const head = new THREE.Object3D();
  const splash = new Map<string, number>();
  const local = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    face = false,
  ) => balls.put(color, x, y, z, w, h, d, 0, 0, roll, face ? head.matrix : avatar.matrix);
  function spray(x: number, y: number, age: number) {
    if (age < 0 || age > 0.85) return;
    const t = age / 0.85;
    rings.put(0xc0ffff, x, -0.81, y, 0.4 + t, 1, 0.4 + t);
    for (let j = 0; j < 18; j++) {
      const a = (j * tau) / 18;
      const size = (1 - t) * (j % 3 === 0 ? 0.22 : 0.13);
      const r = 0.32 + t * (1 + (j % 4) * 0.22);
      flakes.put(
        j % 2 ? 0x75eaff : white,
        x + r * Math.cos(a),
        -0.82 + t * (1 - t) * (5 + (j % 5)),
        y + r * Math.sin(a),
        size,
        size * 1.65,
        size,
        a,
        t,
      );
    }
  }

  function player(body: IceFrame["players"][number], time: number) {
    const { x, y, id, vx, vy, out, dash, slip, shield, magnet } = body;
    if (out > 0) {
      if (!splash.has(id)) splash.set(id, time);
      spray(x, y, time - splash.get(id)!);
      return;
    }
    splash.delete(id);
    const seat = seats.get(id) ?? 0;
    const suit = iceSuit(seat);
    const penguin = seat % 3 === 0;
    const bear = seat % 3 === 1;
    const fur = penguin ? 0x153459 : bear ? white : 0xa6c6e5;
    const speed = Math.hypot(vx, vy);
    const effort = Math.min(1, speed / 5);
    const lean = dash ? 0.38 : 0.07 * effort;
    const gait = Math.sin(time * 16 + seat) * effort;
    const phase = time * 3 + seat * 1.5;
    const bounce = 0.025 + Math.abs(gait) * 0.085 + Math.sin(phase) * 0.025;
    const r = ICE_BODY_RADIUS;
    const angle = Math.atan2(body.dx, body.dy) + (slip ? slip * 0.013 : 0);
    shadows.put(0x005098, x + r * 0.12, 0.013, y + r * 0.09, r, 1, r * 0.91);
    if (id === me) {
      rings.put(0x8d5304, x, 0.016, y, 1.39 * r, 1, 1.39 * r);
      rings.put(0xffe42f, x, 0.019, y, 1.34 * r, 1, 1.34 * r);
    }
    if (shield || magnet) {
      const rr = r * (1.45 + 0.36 * ((time * 2) % 1));
      rings.put(magnet ? 0xff3376 : 0x2ad7ed, x, 0.021, y, rr, 1, rr);
    }
    avatar.position.set(x, bounce, y);
    avatar.rotation.set(lean, angle, slip ? 0.56 : gait * 0.11, "YXZ");
    avatar.scale.setScalar(r);
    avatar.updateMatrix();
    head.position.set(0, 1.48, 0.03);
    head.rotation.x = -0.44 - lean * 0.65;
    head.updateMatrix();
    head.matrix.premultiply(avatar.matrix);

    // Soft winter suits, alternating steps and flippers.
    local(penguin ? fur : suit, 0, 0.74, 0, 0.76, 0.75, 0.7);
    local(white, 0, 0.67, 0.39, 0.57, 0.55, 0.34);
    local(suit, 0, 1.06, 0, 0.86, 0.22, 0.78);
    local(suit, 0.39, 0.75, 0.65, 0.15, 0.4, 0.1, 0.32);
    for (const s of [-1, 1]) {
      local(
        penguin ? 0xff8d0a : fur,
        s * 0.4,
        0.15 + s * gait * 0.09,
        0.23 + s * gait * 0.25,
        0.34,
        0.18,
        0.47,
      );
      local(fur, s * 0.79, 0.81 + s * gait * 0.16, 0, 0.24, 0.53, 0.32, s * (dash ? 1.4 : 0.55));
    }
    local(fur, 0, 0, 0, 0.89, 0.81, 0.83, 0, true);
    for (const s of [-1, 1]) {
      if (penguin) local(white, s * 0.31, -0.03, 0.51, 0.47, 0.54, 0.31, 0, true);
      if (bear) {
        local(fur, s * 0.61, 0.56, 0, 0.32, 0.33, 0.23, 0, true);
        local(0xff9ca7, s * 0.61, 0.58, 0.15, 0.17, 0.16, 0.11, 0, true);
        local(suit, s * 0.83, 0, 0, 0.19, 0.36, 0.36, 0, true);
      }
      local(ink, s * 0.33, 0.064, 0.779, 0.103, 0.135, 0.068, 0, true);
      local(white, s * 0.33 - 0.02, 0.115, 0.841, 0.034, 0.034, 0.018, 0, true);
      local(0xff8292, s * 0.53, -0.12, penguin ? 0.768 : 0.685, 0.145, 0.077, 0.067, 0, true);
    }
    if (penguin) local(0xff9806, 0, -0.136, 0.85, 0.248, 0.127, 0.19, 0, true);
    else {
      local(0xffedd0, 0, -0.19, 0.783, 0.34, 0.255, 0.18, 0, true);
      local(ink, 0, -0.116, 0.955, 0.142, 0.09, 0.067, 0, true);
    }
    if (!bear) {
      local(suit, 0, 0.56, -0.155, 0.849, 0.53, 0.815, 0, true);
      local(suit, 0, 0.423, -0.107, 0.93, 0.17, 0.872, 0, true);
      local(white, 0, 1.13, -0.16, 0.218, 0.215, 0.215, 0, true);
    } else {
      local(suit, 0, 0.42, -0.4, 0.934, 0.425, 0.22, 0, true);
    }

    if (speed < 2) return;
    for (let i = 0; i < (dash ? 12 : 4); i++) {
      const t = (time * 3.8 + i * 0.314) % 1;
      const side = (i % 2 ? 1 : -1) * r * (0.4 + t * 0.57);
      const length = r * (0.4 + t * (dash ? 3.8 : 1.45));
      const size = (1 - t) * (dash ? 0.15 : 0.08);
      flakes.put(
        i % 3 || !dash ? white : suit,
        x + (vy * side - vx * length) / speed,
        0.09 + t * 0.32,
        y - (vx * side + vy * length) / speed,
        size,
        size,
        size * (dash ? 3 : 1.3),
        0,
        Math.atan2(vx, vy),
      );
    }
  }

  function item(p: IceFrame["items"][number], time: number) {
    const { x, y, kind, radius: r } = p;
    shadows.put(0x004582, x + 0.04, 0.012, y + 0.06, r, 1, r);
    if (kind === "snowball") {
      balls.put(0xd8f4ff, x, r, y, r, r, r);
      const a = (x * p.vx + y * p.vy) / (r * (Math.hypot(p.vx, p.vy) || 1));
      for (let j = 0; j < 7; j++) {
        const b = a + (j * tau) / 7;
        const size = r * 0.38;
        balls.put(
          white,
          x + Math.cos(b) * r * 0.64,
          r + Math.sin(b) * r * 0.65,
          y + r * 0.3 * Math.sin(j * 3),
          size,
          size,
          size,
        );
      }
      return;
    }
    const gold = kind === "banana";
    rings.put(gold ? 0xf89a00 : 0xfa3870, x, 0.018, y, r * 1.1, 1, r * 1.1);
    avatar.position.set(x, r * 1.15 + Math.sin(time * 4 + p.id) * 0.087, y);
    avatar.rotation.set(-0.52, Math.sin(time * 2 + p.id) * 0.5, gold ? 0.41 : -0.54);
    avatar.scale.setScalar(r);
    avatar.updateMatrix();
    if (gold) {
      for (let j = 0; j < 3; j++) {
        const s = j - 1;
        local(0xffcb08, s * 0.46, -0.22, s === 0 ? 0.41 : 0, 0.26, 0.63, 0.28, s * 0.99);
      }
      local(0xffde03, 0, 0.34, 0, 0.24, 0.69, 0.24);
      local(0x804120, 0, 0.97, 0, 0.19, 0.12, 0.19);
    } else {
      for (const s of [-1, 1]) {
        local(s === 1 ? 0xff1944 : 0x2446fe, s * 0.5, 0, 0, 0.31, 0.91, 0.32);
        local(white, s * 0.5, 0.75, 0, 0.32, 0.23, 0.32);
      }
      local(0x40326d, 0, -0.61, 0, 0.73, 0.345, 0.32);
    }
  }
  return (frame: IceFrame, time: number) => {
    for (const body of frame.players) player(body, time);
    for (const p of frame.items) item(p, time);
    balls.flush();
    flakes.flush();
    rings.flush();
    shadows.flush();
  };
}
