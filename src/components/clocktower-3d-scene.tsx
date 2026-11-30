"use client";

import {
  Component,
  useCallback,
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
  getClocktowerLiveOrder,
  stepClocktowerFixed,
  type ClocktowerMarbleSim,
  type ClocktowerSimEvent,
  type ClocktowerSfxSignal,
  type ClocktowerWorld,
  type GearDef,
  type RampDef,
  type TiltBucketDef,
} from "@/lib/clocktower-physics";
import { clocktowerSfx } from "@/lib/clocktower-sfx";
import { CLOCKTOWER_WIN_RULE_META, type ClocktowerRankingRow } from "@/domain/clocktower-game";
import { ClocktowerCabinet, ClocktowerDial, ClocktowerGearTeeth } from "./clocktower-machine";
import { ClocktowerBloom, ClocktowerMotionEffects } from "./clocktower-render-effects";
import styles from "./clocktower-stage.module.css";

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
function createLabelTexture(
  label: string,
  accentColor: string,
  highlight: boolean,
): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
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
  texture.colorSpace = THREE.SRGBColorSpace;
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
      <ClocktowerGearTeeth
        count={gear.toothCount}
        radius={gear.hubRadius + gear.toothLength * 0.42}
        dimensions={[gear.toothLength * 1.05, 0.28, 0.78]}
        color={gear.color}
        shadow
      />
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

function MarbleLabel({
  label,
  color,
  highlighted,
}: {
  label: string;
  color: string;
  highlighted: boolean;
}) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const map = createLabelTexture(label, color, highlighted);
    setTexture(map);
    return () => map?.dispose();
  }, [label, color, highlighted]);

  return (
    texture && (
      <sprite position={[0, MARBLE_RADIUS + 0.38, 0.58]} scale={[1.92, 0.6, 1]}>
        <spriteMaterial map={texture} transparent depthTest={false} depthWrite={false} />
      </sprite>
    )
  );
}

function ClocktowerSceneContent({
  worldRef,
  running,
  cameraMode,
  highlightPlayerId,
  onHudUpdate,
  onComplete,
  onContextChange,
  reducedMotion,
  rankings,
}: {
  worldRef: MutableRefObject<ClocktowerWorld>;
  running: boolean;
  cameraMode: ClocktowerCameraMode;
  highlightPlayerId: string | null;
  onHudUpdate: (snapshot: ClocktowerHudSnapshot) => void;
  onComplete: (ordered: ClocktowerMarbleSim[]) => void;
  onContextChange: (lost: boolean) => void;
  reducedMotion: boolean;
  rankings: readonly ClocktowerRankingRow[] | undefined;
}) {
  const { gl, camera, size } = useThree();
  const narrow = size.width <= 480;
  const impacts = useRef<ClocktowerSfxSignal[]>([]);
  const shake = useRef(0);
  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const completedEmittedRef = useRef(false);

  const gearRefs = useRef<(THREE.Group | null)[]>([]);
  const seesawRefs = useRef<(THREE.Group | null)[]>([]);
  const bucketRefs = useRef<(THREE.Group | null)[]>([]);
  const bucketGaugeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bumperRefs = useRef<(THREE.Group | null)[]>([]);
  const liftRefs = useRef<(THREE.Mesh | null)[]>([]);
  const gateLeftRef = useRef<THREE.Mesh | null>(null);
  const gateRightRef = useRef<THREE.Mesh | null>(null);
  const bigHandRef = useRef<THREE.Mesh | null>(null);
  const smallHandRef = useRef<THREE.Mesh | null>(null);

  const marbleGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const marbleSphereRefs = useRef<(THREE.Mesh | null)[]>([]);
  const chuteRef = useRef<THREE.Group | null>(null);
  const cameraAim = useMemo(() => new THREE.Vector3(0, 9.6, 0), []);
  const desiredAim = useMemo(() => new THREE.Vector3(), []);
  const contextLost = useRef(false);
  const world = worldRef.current;
  const recordedFinishes = useMemo(
    () => rankings && new Map(rankings.map((row) => [row.entryId, row])),
    [rankings],
  );
  const endLabels: [string, string, string] = [
    "선두 기록",
    CLOCKTOWER_WIN_RULE_META[world.winRule].shortLabel,
    "후미 기록",
  ];

  useEffect(() => {
    const onLost = (event: Event) => {
      event.preventDefault();
      contextLost.current = true;
      onContextChange(true);
    };
    const onRestored = () => {
      contextLost.current = false;
      onContextChange(false);
    };
    gl.domElement.addEventListener("webglcontextlost", onLost);
    gl.domElement.addEventListener("webglcontextrestored", onRestored);
    return () => {
      gl.domElement.removeEventListener("webglcontextlost", onLost);
      gl.domElement.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [gl, onContextChange]);

  useEffect(() => {
    accumulatorRef.current = 0;
    hudTimerRef.current = 0;
    completedEmittedRef.current = false;
    shake.current = 0;
    impacts.current.length = 0;
  }, [world]);

  useFrame((_, rawDelta) => {
    if (contextLost.current || gl.getContext().isContextLost()) return;
    const w = worldRef.current;
    if (chuteRef.current)
      chuteRef.current.visible = running && w.finalChute !== null && !w.completed;
    const delta = Math.min(rawDelta, 0.05);

    // Decorative background clock hands
    if (!reducedMotion && bigHandRef.current)
      bigHandRef.current.rotation.z -= delta * (running ? 0.55 : 0.15);
    if (!reducedMotion && smallHandRef.current)
      smallHandRef.current.rotation.z -= delta * (running ? 0.14 : 0.04);

    // Step deterministic physics at fixed timestep scaled by slowMoFactor
    if (running && !w.completed) {
      accumulatorRef.current += Math.min(rawDelta, 0.12) * w.slowMoFactor;
      let substeps = 0;
      while (accumulatorRef.current >= FIXED_DT && substeps < 16 && !w.completed) {
        stepClocktowerFixed(w);
        accumulatorRef.current -= FIXED_DT;
        substeps++;
      }

      // Drain SFX signals
      while (w.sfxQueue.length > 0) {
        const sig = w.sfxQueue.shift()!;
        clocktowerSfx.playSignal(sig);
        if (sig.position && sig.intensity >= 0.45) {
          impacts.current.push(sig);
          if (sig.intensity >= 0.8 && !reducedMotion) {
            shake.current = Math.max(shake.current, sig.kind === "finish" ? 0.14 : 0.08);
          }
        }
      }
    }

    const justCompleted = running && w.completed && !completedEmittedRef.current;
    if (justCompleted) {
      completedEmittedRef.current = true;
      onComplete([...w.finishOrder]);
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
        const scale = 1 + b.pulse * (reducedMotion ? 0.04 : 0.24);
        mesh.scale.set(scale, scale, 1);
        const ring = mesh.children[1] as THREE.Mesh<
          THREE.TorusGeometry,
          THREE.MeshStandardMaterial
        >;
        ring.material.emissiveIntensity = 0.9 + b.pulse * 2.1;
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
        const savedFinish = recordedFinishes?.get(m.id);
        if (m.finished || savedFinish) {
          // Display finished marbles neatly lined up in the winner tray below the gate!
          const finishIdx = savedFinish ? savedFinish.rank - 1 : w.finishOrder.indexOf(m);
          const picked =
            savedFinish?.picked ??
            (w.winRule === "first"
              ? finishIdx === 0
              : w.winRule === "last"
                ? finishIdx === w.marbles.length - 1
                : w.winRule === "top-n"
                  ? finishIdx < w.pickCount
                  : w.winRule === "bottom-n" && finishIdx >= w.marbles.length - w.pickCount);
          const lane = picked ? 0 : finishIdx < w.marbles.length / 2 ? -1 : 1;
          grp.position.set(
            lane * 3.65 + ((finishIdx % 5) - 2) * 0.46,
            FINISH_GATE_Y - 0.94,
            0.28 + Math.floor(finishIdx / 5) * 0.15,
          );
          grp.scale.setScalar(0.64);
        } else {
          grp.position.set(m.x, m.y, m.z);
          grp.scale.setScalar(1);
        }
      }
      if (sphere) {
        sphere.rotation.x = m.rotX;
        sphere.rotation.z = m.rotZ;
        const pulse = 1 + m.hitFlash * 0.16;
        sphere.scale.setScalar(pulse);
      }
    });

    const active = w.marbles.filter((m) => !m.finished);
    let focus: ClocktowerMarbleSim | undefined;
    const track =
      running &&
      !w.completed &&
      cameraMode !== "wide" &&
      !reducedMotion &&
      (cameraMode !== "auto" || w.elapsedMs > 650);
    if (track) {
      const last =
        cameraMode === "laggard" ||
        (cameraMode === "auto" && (w.winRule === "last" || w.winRule === "bottom-n"));
      for (const marble of active) {
        if (!focus || (last ? marble.y > focus.y : marble.y < focus.y)) focus = marble;
      }
    }

    // Fit the board on both portrait and landscape viewports before following a ball.
    const halfViewAngle = THREE.MathUtils.degToRad(41 / 2);
    const aspect = Math.max(0.1, size.width / Math.max(1, size.height));
    const fit = Math.max(15.4, 7.4 / aspect) / Math.tan(halfViewAngle);
    const targetY = focus ? THREE.MathUtils.clamp(focus.y, 3.3, 17) : 9.55;
    const distance = focus ? Math.max(8.5 / aspect, fit * (w.slowMoActive ? 0.55 : 0.71)) : fit;
    const smoothing = reducedMotion ? 1 : 1 - Math.exp(-delta * 3.2);
    const motion = shake.current;
    shake.current *= Math.exp(-delta * 13);
    cameraAim.lerp(desiredAim.set((focus?.x ?? 0) * 0.12, targetY, 0), smoothing);
    const angle = focus ? 0.16 : 0.19;
    const targetX = cameraAim.x + distance * angle + Math.sin(w.elapsedMs * 0.072) * motion;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, smoothing);
    camera.position.y = THREE.MathUtils.lerp(
      camera.position.y,
      targetY + distance * 0.105,
      smoothing,
    );
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, distance, smoothing);
    camera.lookAt(cameraAim);

    // The HUD is event driven at the end and throttled while the race is running.
    hudTimerRef.current += delta;
    if (justCompleted || (running && !w.completed && hudTimerRef.current >= 0.1)) {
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
      <ClocktowerBloom enabled={!reducedMotion} narrow={narrow} />
      <color attach="background" args={["#0b1020"]} />

      {/* Studio brass & midnight lighting */}
      <hemisphereLight args={["#c7e5ff", "#795637", 1.25]} />
      <directionalLight position={[-6, 13, 16]} intensity={0.9} color="#b8ddff" />
      <directionalLight
        position={[9, 26, 16]}
        intensity={1.55}
        color="#FFF3D6"
        castShadow={!narrow}
        shadow-mapSize-width={768}
        shadow-mapSize-height={768}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={20}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0003}
      />
      <pointLight position={[-6, 14, 7]} intensity={24} color="#38BDF8" distance={22} />
      <pointLight position={[6, 6, 7]} intensity={24} color="#F59E0B" distance={22} />
      <pointLight
        position={[0, FINISH_GATE_Y + 1.2, 5]}
        intensity={20}
        color="#0a84fe"
        distance={14}
      />
      <group rotation={[-0.095, 0, 0]} position={[0, 0, 0.6]}>
        <ClocktowerCabinet motion={!reducedMotion} endLabels={endLabels} />
        <group ref={chuteRef} visible={false} position={[0, 10, 1.3]}>
          {[-0.95, 0.95].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <boxGeometry args={[0.055, 23, 0.055]} />
              <meshBasicMaterial color="#83ecdb" transparent opacity={0.7} />
            </mesh>
          ))}
        </group>

        {/* Decorative Back Clock Face & Rotating Hands */}
        <group position={[0, 10.7, -0.65]}>
          <ClocktowerDial />
          {Array.from({ length: 12 }, (_, index) => {
            const angle = (index * Math.PI) / 6;
            return (
              <mesh
                key={index}
                position={[5.35 * Math.sin(angle), 5.35 * Math.cos(angle), 0.04]}
                rotation={[0, 0, -angle]}
              >
                <boxGeometry args={[0.09, index % 3 === 0 ? 0.57 : 0.3, 0.05]} />
                <meshBasicMaterial color={index % 3 === 0 ? "#e7c58b" : "#50708c"} />
              </mesh>
            );
          })}
          <mesh>
            <ringGeometry args={[5.8, 6.25, 48]} />
            <meshBasicMaterial color="#7c6339" side={THREE.DoubleSide} />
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

        {/* Hopper Release Gate Sliding Doors */}
        <mesh ref={gateLeftRef} position={[-0.68, 20.42, 0]}>
          <boxGeometry args={[1.36, 0.3, 1.1]} />
          <meshStandardMaterial
            color="#EF4444"
            emissive="#B91C1C"
            emissiveIntensity={0.5}
            metalness={0.5}
            roughness={0.25}
          />
        </mesh>
        <mesh ref={gateRightRef} position={[0.68, 20.42, 0]}>
          <boxGeometry args={[1.36, 0.3, 1.1]} />
          <meshStandardMaterial
            color="#EF4444"
            emissive="#B91C1C"
            emissiveIntensity={0.5}
            metalness={0.5}
            roughness={0.25}
          />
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

        {world.bumpers.map((b, idx) => {
          const accent = idx % 2 ? "#0a84fe" : "#ffb84d";
          return (
            <group
              key={b.id}
              position={[b.x, b.y, 0]}
              ref={(node) => {
                bumperRefs.current[idx] = node;
              }}
            >
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[b.radius, b.radius, 0.87, 18]} />
                <meshStandardMaterial color="#cda66d" metalness={0.58} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0, 0.49]}>
                <torusGeometry args={[b.radius * 0.8, 0.06, 8, 18]} />
                <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} />
              </mesh>
              <mesh position={[0, 0, 0.44]}>
                <circleGeometry args={[b.radius * 0.59, 18]} />
                <meshStandardMaterial color="#172235" metalness={0.38} roughness={0.3} />
              </mesh>
            </group>
          );
        })}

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
                <sphereGeometry args={[MARBLE_RADIUS, 16, 12]} />
                <meshPhysicalMaterial
                  color={m.color}
                  emissive={m.color}
                  emissiveIntensity={isHighlighted ? 0.55 : 0.22}
                  metalness={0.42}
                  roughness={0.14}
                  clearcoat={0.85}
                  clearcoatRoughness={0.17}
                />
              </mesh>
              <mesh rotation={[0.45, 0.1, 0]}>
                <torusGeometry
                  args={[MARBLE_RADIUS + (isHighlighted ? 0.13 : 0.045), 0.028, 6, 18]}
                />
                <meshStandardMaterial
                  color={isHighlighted ? "#ffb84d" : m.color}
                  emissive={isHighlighted ? "#ffb84d" : m.color}
                  emissiveIntensity={isHighlighted ? 1.35 : 0.68}
                />
              </mesh>
              <MarbleLabel label={m.label} color={m.color} highlighted={isHighlighted} />
            </group>
          );
        })}

        <ClocktowerMotionEffects
          world={world}
          impacts={impacts}
          active={running}
          reducedMotion={reducedMotion}
        />
      </group>
    </>
  );
}

export function Clocktower3dScene({
  worldRef,
  running,
  rankings,
  cameraMode,
  highlightPlayerId,
  onHudUpdate,
  onComplete,
}: {
  worldRef: MutableRefObject<ClocktowerWorld>;
  running: boolean;
  rankings?: readonly ClocktowerRankingRow[] | undefined;
  cameraMode: ClocktowerCameraMode;
  highlightPlayerId: string | null;
  onHudUpdate: (snapshot: ClocktowerHudSnapshot) => void;
  onComplete: (ordered: ClocktowerMarbleSim[]) => void;
}) {
  const [renderer, setRenderer] = useState<"loading" | "webgl" | "lost" | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const showFallback = renderer === "lost" || renderer === "unavailable";
  const onContextChange = useCallback((lost: boolean) => setRenderer(lost ? "lost" : "webgl"), []);
  const onRendererFailure = useCallback(() => setRenderer("unavailable"), []);
  const onRendererReady = useCallback(() => setRenderer("webgl"), []);
  const world = worldRef.current;
  const finishedWorld = useRef<ClocktowerWorld | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const [flatMarbles, setFlatMarbles] = useState<
    { id: string; x: number; y: number; color: string }[]
  >([]);
  const update = useRef({ onHudUpdate, onComplete });
  update.current = { onHudUpdate, onComplete };

  const complete = (ordered: ClocktowerMarbleSim[]) => {
    if (finishedWorld.current === worldRef.current) return;
    finishedWorld.current = worldRef.current;
    update.current.onComplete(ordered);
  };

  // Graceful 2D fallback loop if WebGL fails on older GPUs
  useEffect(() => {
    if (!showFallback || !running) return;
    let raf = 0;
    let last = performance.now();
    let nextPaint = 0;
    let acc = 0;
    let finishedLocally = false;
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
      while (w.sfxQueue.length) clocktowerSfx.playSignal(w.sfxQueue.shift()!);
      if (now < nextPaint && !w.completed) {
        raf = requestAnimationFrame(loop);
        return;
      }
      nextPaint = now + 85;
      const combined = getClocktowerLiveOrder(w);
      setFlatMarbles(
        w.marbles
          .filter((marble) => !marble.finished)
          .map(({ id, x, y, color }) => ({ id, x, y, color })),
      );
      update.current.onHudUpdate({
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
        if (!finishedLocally && finishedWorld.current !== w) {
          finishedLocally = true;
          finishedWorld.current = w;
          update.current.onComplete([...w.finishOrder]);
        }
      } else {
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [showFallback, running, worldRef, world]);

  const visibleMarbles = rankings
    ? []
    : running && flatMarbles.length
      ? flatMarbles
      : world.marbles.filter((marble) => !marble.finished);
  return (
    <div className={styles.renderer} data-renderer={renderer}>
      {showFallback && (
        <div className={styles.flatTrack}>
          <div className={styles.rendererStatus}>
            <p>
              {renderer === "lost"
                ? "3D 연결 복구 중 · 간편 화면"
                : "3D를 사용할 수 없어 간편 화면으로 진행 중"}
            </p>
            <button
              type="button"
              onClick={() => {
                setAttempt((n) => n + 1);
                setRenderer("loading");
              }}
            >
              3D 다시 켜기
            </button>
          </div>
          <svg viewBox="0 0 150 265" role="img" aria-label="시계탑 구슬의 현재 위치">
            <path
              d="M28 246V31L75 7l47 24v215M28 228h94M28 52h94"
              fill="none"
              stroke="#92a9bc"
              strokeWidth="2"
            />
            <path
              d="m29 76 80 23m13 28L41 150m-12 27 80 23M42 243h67"
              fill="none"
              stroke="#dbb56e"
              strokeWidth="3"
            />
            <circle cx="75" cy="35" r="10" fill="none" stroke="#dbb56e" strokeWidth="2" />
            <path d="M75 29v6l4 3" fill="none" stroke="#dbb56e" strokeWidth="2" />
            {visibleMarbles.map((marble) => (
              <circle
                key={marble.id}
                cx={75 + marble.x * 7.5}
                cy={223 - marble.y * 7.1}
                r="3.9"
                fill={marble.color}
                stroke="white"
                strokeWidth="0.7"
              />
            ))}
          </svg>
        </div>
      )}
      {renderer !== "unavailable" && (
        <div className={styles.surface} data-inactive={showFallback}>
          <ThreeErrorBoundary key={attempt} onFail={onRendererFailure}>
            <Canvas
              aria-label="시계탑 핀볼 기록과 구슬 위치"
              resize={{ scroll: false, debounce: 0 }}
              shadows={{ type: THREE.PCFShadowMap }}
              dpr={[1, 1.5]}
              camera={{ fov: 41, near: 0.1, far: 180, position: [8, 14, 43] }}
              gl={{ antialias: true, powerPreference: "default" }}
              onCreated={onRendererReady}
            >
              <ClocktowerSceneContent
                worldRef={worldRef}
                running={running && !showFallback}
                rankings={rankings}
                reducedMotion={reducedMotion}
                cameraMode={cameraMode}
                highlightPlayerId={highlightPlayerId}
                onHudUpdate={onHudUpdate}
                onComplete={complete}
                onContextChange={onContextChange}
              />
            </Canvas>
          </ThreeErrorBoundary>
        </div>
      )}
    </div>
  );
}
