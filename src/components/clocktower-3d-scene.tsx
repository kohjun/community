"use client";

import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  FINISH_GATE_Y,
  FIXED_DT,
  MARBLE_RADIUS,
  TOWER_HALF_W,
  stepClocktowerFixed,
  type ClocktowerMarbleSim,
  type ClocktowerSimEvent,
  type ClocktowerWorld,
  type GearDef,
  type RampDef,
  type TiltBucketDef,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";

export type ClocktowerCameraMode = "auto" | "leader" | "laggard" | "wide";

export interface ClocktowerHudSnapshot {
  elapsedMs: number;
  finishedCount: number;
  totalCount: number;
  slowMoActive: boolean;
  completed: boolean;
  liveStandings: {
    id: string;
    label: string;
    color: string;
    playerId: string | null;
    finished: boolean;
    finishMs: number;
  }[];
  latestEvent: ClocktowerSimEvent | null;
}

class ThreeErrorBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Creates a crisp pill-shaped floating label sprite texture for a marble. */
function createLabelTexture(label: string, accentColor: string, highlight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const text = label.length > 8 ? `${label.slice(0, 7)}…` : label;
  ctx.font = '700 30px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
  const measured = Math.min(204, Math.max(82, ctx.measureText(text).width + 38));
  const w = measured;
  const h = 52;
  const x = (canvas.width - w) / 2;
  const y = (canvas.height - h) / 2;
  const r = h / 2;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();

  ctx.fillStyle = highlight ? "rgba(250, 204, 21, 0.96)" : "rgba(11, 18, 34, 0.88)";
  ctx.fill();
  ctx.lineWidth = highlight ? 4 : 3;
  ctx.strokeStyle = highlight ? "#FFFFFF" : accentColor;
  ctx.stroke();

  // Small color dot on left
  ctx.beginPath();
  ctx.arc(x + 22, y + h / 2, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.fillStyle = highlight ? "#0F172A" : "#F8FAFC";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 36, y + h / 2 + 1, w - 48);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** Static brass/acrylic ramp bar between (x1, y1) and (x2, y2). */
function RampMesh({ ramp }: { ramp: RampDef }) {
  const dx = ramp.x2 - ramp.x1;
  const dy = ramp.y2 - ramp.y1;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const cx = (ramp.x1 + ramp.x2) / 2;
  const cy = (ramp.y1 + ramp.y2) / 2;
  const isFunnel = ramp.id.startsWith("funnel");

  return (
    <mesh position={[cx, cy, 0]} rotation={[0, 0, angle]} castShadow receiveShadow>
      <boxGeometry args={[length + ramp.thickness, ramp.thickness * 1.9, 1.08]} />
      <meshStandardMaterial
        color={isFunnel ? "#D97706" : "#334155"}
        emissive={isFunnel ? "#78350F" : "#0F172A"}
        emissiveIntensity={isFunnel ? 0.35 : 0.15}
        metalness={isFunnel ? 0.72 : 0.55}
        roughness={0.28}
      />
    </mesh>
  );
}

/** Detailed 3D clockwork toothed gear visual matching exact physics dimensions. */
function GearVisual({ gear }: { gear: GearDef }) {
  const teeth = useMemo(() => {
    return Array.from({ length: gear.toothCount }, (_, i) => {
      const theta = (i / gear.toothCount) * Math.PI * 2;
      return { i, theta };
    });
  }, [gear.toothCount]);

  return (
    <group>
      {/* Main gear body */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[gear.hubRadius, gear.hubRadius, 0.84, 24]} />
        <meshStandardMaterial
          color={gear.color}
          metalness={0.68}
          roughness={0.26}
          emissive={gear.color}
          emissiveIntensity={0.12}
        />
      </mesh>
      {/* Center dark hub bolt */}
      <mesh position={[0, 0, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[gear.hubRadius * 0.38, gear.hubRadius * 0.38, 0.16, 16]} />
        <meshStandardMaterial color="#0F172A" metalness={0.85} roughness={0.2} />
      </mesh>
      {/* Inner clockwork ring */}
      <mesh position={[0, 0, 0.43]}>
        <torusGeometry args={[gear.hubRadius * 0.68, 0.06, 10, 24]} />
        <meshStandardMaterial color="#FEF3C7" metalness={0.75} roughness={0.22} />
      </mesh>
      {/* Teeth */}
      {teeth.map(({ i, theta }) => (
        <mesh
          key={i}
          position={[
            Math.cos(theta) * (gear.hubRadius + gear.toothLength * 0.42),
            Math.sin(theta) * (gear.hubRadius + gear.toothLength * 0.42),
            0,
          ]}
          rotation={[0, 0, theta]}
          castShadow
        >
          <boxGeometry args={[gear.toothLength * 1.05, 0.28, 0.78]} />
          <meshStandardMaterial color={gear.color} metalness={0.72} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}

/** 3D U-shaped Tilt Bucket visual with animated fill indicator bar. */
function BucketVisual({ bucket }: { bucket: TiltBucketDef }) {
  const hw = bucket.width / 2;
  const hh = bucket.height / 2;
  const wallLen = Math.hypot(0.14, bucket.height);
  const wallTilt = Math.atan2(0.14, bucket.height);

  return (
    <group>
      {/* Bottom plank */}
      <mesh position={[0, -hh, 0]} castShadow receiveShadow>
        <boxGeometry args={[bucket.width + 0.16, 0.22, 1.06]} />
        <meshStandardMaterial color="#F59E0B" metalness={0.65} roughness={0.24} />
      </mesh>
      {/* Left angled wall */}
      <mesh position={[-hw - 0.07, 0, 0]} rotation={[0, 0, wallTilt]} castShadow>
        <boxGeometry args={[0.2, wallLen, 1.06]} />
        <meshStandardMaterial color="#FBBF24" metalness={0.55} roughness={0.25} />
      </mesh>
      {/* Right angled wall */}
      <mesh position={[hw + 0.07, 0, 0]} rotation={[0, 0, -wallTilt]} castShadow>
        <boxGeometry args={[0.2, wallLen, 1.06]} />
        <meshStandardMaterial color="#FBBF24" metalness={0.55} roughness={0.25} />
      </mesh>
      {/* Pivot pin */}
      <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.18, 0.18, 0.24, 16]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.85} roughness={0.18} />
      </mesh>
    </group>
  );
}

type ConfettiPiece = {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
};

function ClocktowerSceneContent({
  worldRef,
  running,
  cameraMode,
  highlightPlayerId,
  onHudUpdate,
  onComplete,
  onFallback,
}: {
  worldRef: MutableRefObject<ClocktowerWorld>;
  running: boolean;
  cameraMode: ClocktowerCameraMode;
  highlightPlayerId: string | null;
  onHudUpdate: (snapshot: ClocktowerHudSnapshot) => void;
  onComplete: (ordered: ClocktowerMarbleSim[]) => void;
  onFallback: () => void;
}) {
  const { gl, camera } = useThree();
  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const completedEmittedRef = useRef(false);

  const gearRefs = useRef<(THREE.Group | null)[]>([]);
  const seesawRefs = useRef<(THREE.Group | null)[]>([]);
  const bucketRefs = useRef<(THREE.Group | null)[]>([]);
  const bucketGaugeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bumperRefs = useRef<(THREE.Mesh | null)[]>([]);
  const liftRefs = useRef<(THREE.Mesh | null)[]>([]);
  const gateLeftRef = useRef<THREE.Mesh | null>(null);
  const gateRightRef = useRef<THREE.Mesh | null>(null);
  const bigHandRef = useRef<THREE.Mesh | null>(null);
  const smallHandRef = useRef<THREE.Mesh | null>(null);

  const marbleGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const marbleSphereRefs = useRef<(THREE.Mesh | null)[]>([]);
  const confettiGroupRef = useRef<THREE.Group | null>(null);
  const confettiPiecesRef = useRef<ConfettiPiece[]>([]);
  const confettiSpawnedRef = useRef(false);

  const camTargetYRef = useRef(18.5);
  const camTargetZRef = useRef(19.5);
  const camTargetXRef = useRef(0);

  const world = worldRef.current;

  // WebGL context loss guard
  useEffect(() => {
    const onLost = (event: Event) => {
      event.preventDefault();
      onFallback();
    };
    gl.domElement.addEventListener("webglcontextlost", onLost);
    return () => gl.domElement.removeEventListener("webglcontextlost", onLost);
  }, [gl, onFallback]);

  // Reset completion flags whenever a brand new world instance (seed) is mounted
  useEffect(() => {
    accumulatorRef.current = 0;
    completedEmittedRef.current = false;
    confettiSpawnedRef.current = false;
    camTargetYRef.current = 18.5;
    camTargetZRef.current = 19.5;
    camTargetXRef.current = 0;

    // Clear old confetti
    const holder = confettiGroupRef.current;
    if (holder) {
      for (const piece of confettiPiecesRef.current) {
        holder.remove(piece.mesh);
        piece.mesh.geometry.dispose();
        (piece.mesh.material as THREE.Material).dispose();
      }
      confettiPiecesRef.current = [];
    }
  }, [world]);

  // Generate crisp floating label textures once per marble set
  const labelTextures = useMemo(() => {
    return world.marbles.map((m) =>
      createLabelTexture(
        m.label,
        m.color,
        highlightPlayerId !== null && m.playerId === highlightPlayerId,
      ),
    );
  }, [world, highlightPlayerId]);

  useEffect(() => {
    return () => {
      for (const tex of labelTextures) tex.dispose();
    };
  }, [labelTextures]);

  function spawnConfettiBurst() {
    const holder = confettiGroupRef.current;
    if (!holder || confettiSpawnedRef.current) return;
    confettiSpawnedRef.current = true;
    const colors = ["#FBBF24", "#38BDF8", "#FB7185", "#34D399", "#A78BFA", "#FFFFFF"];
    const pieces: ConfettiPiece[] = [];
    for (let i = 0; i < 42; i++) {
      const c = colors[i % colors.length]!;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.14, 0.04),
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.4,
          roughness: 0.3,
        }),
      );
      mesh.position.set((Math.random() - 0.5) * 2.2, FINISH_GATE_Y + 0.6, (Math.random() - 0.5) * 1.4);
      holder.add(mesh);
      pieces.push({
        mesh,
        vx: (Math.random() - 0.5) * 9.5,
        vy: 5.5 + Math.random() * 8.5,
        vz: (Math.random() - 0.5) * 5.0,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9,
      });
    }
    confettiPiecesRef.current = pieces;
  }

  useFrame((_, rawDelta) => {
    const w = worldRef.current;
    const delta = Math.min(rawDelta, 0.05);

    // Decorative background clock hands
    if (bigHandRef.current) bigHandRef.current.rotation.z -= delta * (running ? 0.55 : 0.15);
    if (smallHandRef.current) smallHandRef.current.rotation.z -= delta * (running ? 0.14 : 0.04);

    // Step deterministic physics at fixed timestep scaled by slowMoFactor
    if (running && !w.completed) {
      accumulatorRef.current += delta * w.slowMoFactor;
      let substeps = 0;
      while (accumulatorRef.current >= FIXED_DT && substeps < 8 && !w.completed) {
        stepClocktowerFixed(w);
        accumulatorRef.current -= FIXED_DT;
        substeps++;
      }

      // Drain SFX signals
      while (w.sfxQueue.length > 0) {
        const sig = w.sfxQueue.shift()!;
        clocktowerSfx.playSignal(sig);
      }
    }

    if (w.completed && !completedEmittedRef.current) {
      completedEmittedRef.current = true;
      spawnConfettiBurst();
      onComplete([...w.finishOrder]);
    }

    // Update confetti burst particles
    if (confettiPiecesRef.current.length > 0) {
      for (const p of confettiPiecesRef.current) {
        p.vy -= 12 * delta;
        p.mesh.position.x += p.vx * delta;
        p.mesh.position.y += p.vy * delta;
        p.mesh.position.z += p.vz * delta;
        p.mesh.rotation.x += p.rx * delta;
        p.mesh.rotation.y += p.ry * delta;
      }
    }

    // Sync gate meshes
    const openOffset = w.gateProgress * 1.55;
    if (gateLeftRef.current) gateLeftRef.current.position.x = -0.68 - openOffset;
    if (gateRightRef.current) gateRightRef.current.position.x = 0.68 + openOffset;

    // Sync gears
    w.gears.forEach((gear, idx) => {
      const grp = gearRefs.current[idx];
      if (grp) grp.rotation.z = gear.angle;
    });

    // Sync seesaws
    w.seesaws.forEach((ss, idx) => {
      const grp = seesawRefs.current[idx];
      if (grp) grp.rotation.z = ss.angle;
    });

    // Sync tilt-buckets & glowing fill gauge
    w.buckets.forEach((bucket, idx) => {
      const grp = bucketRefs.current[idx];
      if (grp) grp.rotation.z = bucket.angle;
      const gauge = bucketGaugeRefs.current[idx];
      if (gauge) {
        const ratio =
          bucket.state === "dumping"
            ? 1
            : Math.min(1, bucket.containedCount / Math.max(1, bucket.capacity));
        gauge.scale.x = Math.max(0.06, ratio);
        const mat = gauge.material as THREE.MeshStandardMaterial;
        mat.color.set(ratio >= 1 ? "#FB7185" : ratio >= 0.5 ? "#FBBF24" : "#38BDF8");
        mat.emissive.set(ratio >= 1 ? "#F43F5E" : "#0284C7");
      }
    });

    // Sync bumpers pulse
    w.bumpers.forEach((b, idx) => {
      const mesh = bumperRefs.current[idx];
      if (mesh) {
        const scale = 1 + b.pulse * 0.34;
        mesh.scale.set(scale, scale, 1);
      }
    });

    // Sync wind lift pulse
    w.windLifts.forEach((lift, idx) => {
      const mesh = liftRefs.current[idx];
      if (mesh) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.16 + lift.activePulse * 0.38;
        mat.emissiveIntensity = 0.35 + lift.activePulse * 1.1;
      }
    });

    // Sync marbles
    w.marbles.forEach((m, idx) => {
      const grp = marbleGroupRefs.current[idx];
      const sphere = marbleSphereRefs.current[idx];
      if (grp) {
        if (m.finished) {
          // Display finished marbles neatly lined up in the winner tray below the gate!
          const finishIdx = w.finishOrder.indexOf(m);
          const col = finishIdx % 8;
          const row = Math.floor(finishIdx / 8);
          grp.position.set(-3.5 + col * 1.0, FINISH_GATE_Y - 1.35 - row * 0.85, 0.2);
        } else {
          grp.position.set(m.x, m.y, m.z);
        }
      }
      if (sphere) {
        sphere.rotation.x = m.rotX;
        sphere.rotation.z = m.rotZ;
        const pulse = 1 + m.hitFlash * 0.16;
        sphere.scale.setScalar(pulse);
      }
    });

    // Smooth cinematic camera tracking
    const active = w.marbles.filter((m) => !m.finished);
    let desiredY = 10.5;
    let desiredZ = 24.0;
    let desiredX = 0;

    if (cameraMode === "wide") {
      desiredY = 10.6;
      desiredZ = 28.5;
      desiredX = 0;
    } else if (!running && !w.completed) {
      desiredY = 18.0;
      desiredZ = 18.5;
      desiredX = 0;
    } else if (w.completed) {
      desiredY = FINISH_GATE_Y + 0.6;
      desiredZ = 14.5;
      desiredX = 0;
    } else if (active.length > 0) {
      const isLaggardFocus =
        cameraMode === "laggard" ||
        (cameraMode === "auto" && (w.winRule === "last" || w.winRule === "bottom-n"));

      const sorted = [...active].sort((a, b) => a.y - b.y);
      const focusMarble = isLaggardFocus ? sorted[sorted.length - 1]! : sorted[0]!;
      desiredY = Math.max(FINISH_GATE_Y + 2.2, Math.min(19.5, focusMarble.y - 0.8));
      desiredX = Math.max(-1.6, Math.min(1.6, focusMarble.x * 0.25));
      desiredZ = w.slowMoActive ? 13.0 : 18.2;
      if (w.slowMoActive) {
        desiredY = Math.max(FINISH_GATE_Y + 0.5, focusMarble.y);
      }
    }

    const lerpRate = Math.min(1, delta * (w.slowMoActive ? 6.5 : 4.2));
    camTargetXRef.current += (desiredX - camTargetXRef.current) * lerpRate;
    camTargetYRef.current += (desiredY - camTargetYRef.current) * lerpRate;
    camTargetZRef.current += (desiredZ - camTargetZRef.current) * lerpRate;

    camera.position.set(camTargetXRef.current, camTargetYRef.current + 1.2, camTargetZRef.current);
    camera.lookAt(camTargetXRef.current * 0.4, camTargetYRef.current - 0.5, 0);

    // Throttled HUD update (~10Hz) so React doesn't re-render 60 times/sec
    hudTimerRef.current += delta;
    if (hudTimerRef.current >= 0.1 || w.completed) {
      hudTimerRef.current = 0;
      const activeSorted = [...active].sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
      const combined = [...w.finishOrder, ...activeSorted];
      onHudUpdate({
        elapsedMs: w.elapsedMs,
        finishedCount: w.finishOrder.length,
        totalCount: w.marbles.length,
        slowMoActive: w.slowMoActive,
        completed: w.completed,
        liveStandings: combined.map((m) => ({
          id: m.id,
          label: m.label,
          color: m.color,
          playerId: m.playerId,
          finished: m.finished,
          finishMs: m.finishMs,
        })),
        latestEvent: w.events.length > 0 ? w.events[w.events.length - 1]! : null,
      });
    }
  });

  return (
    <>
      <color attach="background" args={["#0A1020"]} />
      <fog attach="fog" args={["#0A1020", 26, 56]} />

      {/* Studio brass & midnight lighting */}
      <ambientLight intensity={0.62} />
      <directionalLight
        position={[9, 26, 16]}
        intensity={1.55}
        color="#FFF3D6"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <pointLight position={[-6, 14, 7]} intensity={24} color="#38BDF8" distance={22} />
      <pointLight position={[6, 6, 7]} intensity={24} color="#F59E0B" distance={22} />
      <pointLight position={[0, FINISH_GATE_Y + 1.2, 5]} intensity={20} color="#34D399" distance={14} />

      {/* Decorative Back Clock Face & Rotating Hands */}
      <group position={[0, 11.2, -1.65]}>
        <mesh>
          <ringGeometry args={[5.8, 6.25, 48]} />
          <meshStandardMaterial
            color="#F59E0B"
            emissive="#B45309"
            emissiveIntensity={0.3}
            metalness={0.8}
            roughness={0.28}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh>
          <ringGeometry args={[3.9, 4.05, 48]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0284C7"
            emissiveIntensity={0.35}
            transparent
            opacity={0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh ref={bigHandRef} position={[0, 0, 0.05]}>
          <boxGeometry args={[0.16, 4.9, 0.08]} />
          <meshStandardMaterial color="#FDE68A" emissive="#D97706" emissiveIntensity={0.3} />
        </mesh>
        <mesh ref={smallHandRef} position={[0, 0, 0.08]}>
          <boxGeometry args={[0.24, 3.2, 0.08]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.35} />
        </mesh>
      </group>

      {/* Tower Backplate & Brass Side Pillars */}
      <mesh position={[0, 10.6, -0.95]} receiveShadow>
        <planeGeometry args={[TOWER_HALF_W * 2 + 1.2, 29.5]} />
        <meshStandardMaterial color="#111A2F" roughness={0.88} metalness={0.18} />
      </mesh>
      <mesh position={[-TOWER_HALF_W - 0.25, 10.6, 0]}>
        <boxGeometry args={[0.45, 29.0, 1.3]} />
        <meshStandardMaterial color="#B45309" metalness={0.78} roughness={0.26} />
      </mesh>
      <mesh position={[TOWER_HALF_W + 0.25, 10.6, 0]}>
        <boxGeometry args={[0.45, 29.0, 1.3]} />
        <meshStandardMaterial color="#B45309" metalness={0.78} roughness={0.26} />
      </mesh>

      {/* Hopper Release Gate Sliding Doors */}
      <mesh ref={gateLeftRef} position={[-0.68, 20.42, 0]}>
        <boxGeometry args={[1.36, 0.3, 1.1]} />
        <meshStandardMaterial color="#EF4444" emissive="#B91C1C" emissiveIntensity={0.5} metalness={0.5} roughness={0.25} />
      </mesh>
      <mesh ref={gateRightRef} position={[0.68, 20.42, 0]}>
        <boxGeometry args={[1.36, 0.3, 1.1]} />
        <meshStandardMaterial color="#EF4444" emissive="#B91C1C" emissiveIntensity={0.5} metalness={0.5} roughness={0.25} />
      </mesh>

      {/* Static Ramps & Grand Brass Finish Funnel */}
      {world.ramps.map((ramp) => (
        <RampMesh key={ramp.id} ramp={ramp} />
      ))}

      {/* Interlocking Rotating Clockwork Gears */}
      {world.gears.map((gear, idx) => (
        <group
          key={gear.id}
          position={[gear.x, gear.y, 0]}
          ref={(el) => {
            gearRefs.current[idx] = el;
          }}
        >
          <GearVisual gear={gear} />
        </group>
      ))}

      {/* Weight-Reactive Seesaw Bridges */}
      {world.seesaws.map((ss, idx) => (
        <group
          key={ss.id}
          position={[ss.x, ss.y, 0]}
          ref={(el) => {
            seesawRefs.current[idx] = el;
          }}
        >
          <mesh castShadow receiveShadow>
            <boxGeometry args={[ss.halfLength * 2, ss.halfThick * 2.1, 1.06]} />
            <meshStandardMaterial
              color="#34D399"
              emissive="#047857"
              emissiveIntensity={0.28}
              metalness={0.5}
              roughness={0.24}
            />
          </mesh>
          <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.28, 0.28, 0.24, 18]} />
            <meshStandardMaterial color="#FDE68A" metalness={0.85} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* Tipping Tilt-Buckets with Live Fill Bar */}
      {world.buckets.map((bucket, idx) => (
        <group key={bucket.id} position={[bucket.x, bucket.y, 0]}>
          <group
            ref={(el) => {
              bucketRefs.current[idx] = el;
            }}
          >
            <BucketVisual bucket={bucket} />
          </group>
          {/* Floating fill-status indicator bar underneath pivot */}
          <mesh
            position={[0, -bucket.height / 2 - 0.38, 0.58]}
            ref={(el) => {
              bucketGaugeRefs.current[idx] = el;
            }}
          >
            <boxGeometry args={[bucket.width * 0.85, 0.14, 0.08]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.8} />
          </mesh>
        </group>
      ))}

      {/* Bouncy Brass Bumpers */}
      {world.bumpers.map((b, idx) => (
        <mesh
          key={b.id}
          position={[b.x, b.y, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          ref={(el) => {
            bumperRefs.current[idx] = el;
          }}
          castShadow
        >
          <cylinderGeometry args={[b.radius, b.radius, 0.96, 20]} />
          <meshStandardMaterial
            color="#FB7185"
            emissive="#BE123C"
            emissiveIntensity={0.42}
            metalness={0.52}
            roughness={0.2}
          />
        </mesh>
      ))}

      {/* Side Updraft Wind Lifts */}
      {world.windLifts.map((lift, idx) => (
        <mesh
          key={lift.id}
          position={[lift.x, (lift.yMin + lift.yMax) / 2, -0.1]}
          ref={(el) => {
            liftRefs.current[idx] = el;
          }}
        >
          <boxGeometry args={[lift.halfWidth * 1.9, lift.yMax - lift.yMin, 0.9]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0EA5E9"
            emissiveIntensity={0.45}
            transparent
            opacity={0.18}
            roughness={0.15}
          />
        </mesh>
      ))}

      {/* Grand Brass Finish Gate & Glowing Finish Line */}
      <group position={[0, FINISH_GATE_Y, 0]}>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[2.1, 0.09, 1.1]} />
          <meshStandardMaterial color="#34D399" emissive="#10B981" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[-1.08, 0.25, 0]}>
          <boxGeometry args={[0.26, 1.1, 1.2]} />
          <meshStandardMaterial color="#FBBF24" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[1.08, 0.25, 0]}>
          <boxGeometry args={[0.26, 1.1, 1.2]} />
          <meshStandardMaterial color="#FBBF24" metalness={0.85} roughness={0.2} />
        </mesh>
      </group>

      {/* Participant / Roulette Marbles + Floating Name Tags */}
      {world.marbles.map((m, idx) => {
        const isHighlighted = highlightPlayerId !== null && m.playerId === highlightPlayerId;
        return (
          <group
            key={m.id}
            position={[m.x, m.y, m.z]}
            ref={(el) => {
              marbleGroupRefs.current[idx] = el;
            }}
          >
            <mesh
              ref={(el) => {
                marbleSphereRefs.current[idx] = el;
              }}
              castShadow
            >
              <sphereGeometry args={[MARBLE_RADIUS, 22, 18]} />
              <meshStandardMaterial
                color={m.color}
                emissive={m.color}
                emissiveIntensity={isHighlighted ? 0.55 : 0.22}
                metalness={0.25}
                roughness={0.14}
              />
            </mesh>
            {isHighlighted && (
              <mesh rotation={[0, 0, 0]}>
                <torusGeometry args={[MARBLE_RADIUS + 0.14, 0.045, 10, 24]} />
                <meshStandardMaterial color="#FACC15" emissive="#F59E0B" emissiveIntensity={1.2} />
              </mesh>
            )}
            <sprite position={[0, MARBLE_RADIUS + 0.44, 0.52]} scale={[1.85, 0.56, 1]}>
              <spriteMaterial map={labelTextures[idx] ?? null} transparent depthTest={false} />
            </sprite>
          </group>
        );
      })}

      {/* Celebratory 3D Confetti Burst */}
      <group ref={confettiGroupRef} />
    </>
  );
}

export function Clocktower3dScene({
  worldRef,
  running,
  cameraMode,
  highlightPlayerId,
  onHudUpdate,
  onComplete,
}: {
  worldRef: MutableRefObject<ClocktowerWorld>;
  running: boolean;
  cameraMode: ClocktowerCameraMode;
  highlightPlayerId: string | null;
  onHudUpdate: (snapshot: ClocktowerHudSnapshot) => void;
  onComplete: (ordered: ClocktowerMarbleSim[]) => void;
}) {
  const [webglFailed, setWebglFailed] = useState(false);

  // Graceful 2D fallback loop if WebGL fails on older GPUs
  useEffect(() => {
    if (!webglFailed || !running) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = worldRef.current;
      if (!w.completed) {
        acc += dt * w.slowMoFactor;
        let sub = 0;
        while (acc >= FIXED_DT && sub < 8 && !w.completed) {
          stepClocktowerFixed(w);
          acc -= FIXED_DT;
          sub++;
        }
      }
      const active = w.marbles.filter((m) => !m.finished).sort((a, b) => a.y - b.y);
      const combined = [...w.finishOrder, ...active];
      onHudUpdate({
        elapsedMs: w.elapsedMs,
        finishedCount: w.finishOrder.length,
        totalCount: w.marbles.length,
        slowMoActive: w.slowMoActive,
        completed: w.completed,
        liveStandings: combined.map((m) => ({
          id: m.id,
          label: m.label,
          color: m.color,
          playerId: m.playerId,
          finished: m.finished,
          finishMs: m.finishMs,
        })),
        latestEvent: w.events.length > 0 ? w.events[w.events.length - 1]! : null,
      });
      if (w.completed) {
        onComplete([...w.finishOrder]);
      } else {
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [webglFailed, running, worldRef, onHudUpdate, onComplete]);

  if (webglFailed) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "grid",
          placeItems: "center",
          background: "linear-gradient(160deg, #0b1120 0%, #1e293b 100%)",
          color: "#f8fafc",
          padding: 24,
          textAlign: "center",
        }}
      >
        <div>
          <strong style={{ fontSize: 17 }}>⚙️ 3D 가속 없이 시뮬레이션 진행 중</strong>
          <p style={{ marginTop: 8, fontSize: 13, color: "#cbd5e1" }}>
            WebGL을 지원하지 않는 환경에서도 동일한 물리 시드로 실시간 순위가 계산돼요.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ThreeErrorBoundary onFail={() => setWebglFailed(true)}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 46, near: 0.1, far: 120, position: [0, 19, 19] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <ClocktowerSceneContent
          worldRef={worldRef}
          running={running}
          cameraMode={cameraMode}
          highlightPlayerId={highlightPlayerId}
          onHudUpdate={onHudUpdate}
          onComplete={onComplete}
          onFallback={() => setWebglFailed(true)}
        />
      </Canvas>
    </ThreeErrorBoundary>
  );
}
