"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { ClocktowerSfxSignal, ClocktowerWorld } from "@/lib/clocktower-physics";

export function ClocktowerBloom({ enabled, narrow }: { enabled: boolean; narrow: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const composer = useRef<EffectComposer | null>(null);
  const bloomPass = useRef<UnrealBloomPass | null>(null);
  const failed = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let pipeline: EffectComposer | undefined;
    let bloom: UnrealBloomPass | undefined;
    let output: OutputPass | undefined;
    try {
      pipeline = new EffectComposer(gl);
      bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.26, 0.35, 0.92);
      output = new OutputPass();
      pipeline.addPass(new RenderPass(scene, camera));
      pipeline.addPass(bloom);
      pipeline.addPass(output);
      composer.current = pipeline;
      bloomPass.current = bloom;
      failed.current = false;
    } catch {
      failed.current = true;
    }
    return () => {
      composer.current = null;
      bloomPass.current = null;
      bloom?.dispose();
      output?.dispose();
      pipeline?.dispose();
    };
  }, [enabled, gl, scene, camera]);

  useEffect(() => {
    const pipeline = composer.current;
    if (!pipeline) return;
    // Keep labels, pegs and marbles sharp. Only the blurred glow uses a smaller target.
    pipeline.setPixelRatio(Math.min(gl.getPixelRatio(), 1.5));
    pipeline.setSize(size.width, size.height);
    const glowScale = narrow ? 0.58 : 0.76;
    bloomPass.current?.setSize(
      Math.max(2, Math.round(size.width * glowScale)),
      Math.max(2, Math.round(size.height * glowScale)),
    );
  }, [enabled, gl, narrow, size.width, size.height]);

  useFrame(() => {
    if (gl.getContext().isContextLost()) return;
    if (composer.current && !failed.current) {
      try {
        composer.current.render();
        return;
      } catch {
        failed.current = true;
        gl.setRenderTarget(null);
      }
    }
    gl.render(scene, camera);
  }, 1);
  return null;
}

const TRAIL_LENGTH = 7;
const SPARK_COUNT = 56;
const RING_COUNT = 6;

function timedParticle() {
  return { x: 0, y: 0, dx: 0, dy: 0, life: 0 };
}

export function ClocktowerMotionEffects({
  world,
  impacts,
  active,
  reducedMotion,
}: {
  world: ClocktowerWorld;
  impacts: MutableRefObject<ClocktowerSfxSignal[]>;
  active: boolean;
  reducedMotion: boolean;
}) {
  const trails = useRef<THREE.InstancedMesh>(null);
  const sparks = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const history = useMemo(
    () =>
      world.marbles.map((marble) => ({
        points: Array.from(
          { length: TRAIL_LENGTH },
          () => new THREE.Vector3(marble.x, marble.y, marble.z),
        ),
        color: new THREE.Color(marble.color),
      })),
    [world],
  );
  const sparkPool = useMemo(() => Array.from({ length: SPARK_COUNT }, timedParticle), []);
  const ringPool = useMemo(() => Array.from({ length: RING_COUNT }, timedParticle), []);
  const object = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const nextSpark = useRef(0);
  const nextRing = useRef(0);
  const sampleTimer = useRef(0);

  useFrame((_, frameDelta) => {
    const ballTrails = trails.current;
    const collisionSparks = sparks.current;
    const collisionRings = rings.current;
    const delta = Math.min(frameDelta, 0.05);
    if (!ballTrails || !collisionSparks || !collisionRings) return;
    const show = !reducedMotion && (active || world.completed);
    ballTrails.visible = collisionSparks.visible = collisionRings.visible = show;
    if (!show) {
      impacts.current.length = 0;
      return;
    }

    sampleTimer.current += delta;
    if (sampleTimer.current >= 0.033) {
      sampleTimer.current = 0;
      history.forEach(({ points }, index) => {
        const marble = world.marbles[index]!;
        const sample = points.pop()!;
        sample.set(marble.x, marble.y, marble.z);
        points.unshift(sample);
      });
    }
    history.forEach(({ points, color: tint }, ballIndex) => {
      const marble = world.marbles[ballIndex]!;
      points.forEach((point, pointIndex) => {
        const i = ballIndex * TRAIL_LENGTH + pointIndex;
        object.position.copy(point);
        object.scale.setScalar(
          show && !marble.finished ? 0.16 * (1 - pointIndex / TRAIL_LENGTH) : 0,
        );
        object.updateMatrix();
        ballTrails.setMatrixAt(i, object.matrix);
        ballTrails.setColorAt(i, color.copy(tint).multiplyScalar(1.25 - pointIndex * 0.15));
      });
    });
    ballTrails.instanceMatrix.needsUpdate = true;
    if (ballTrails.instanceColor) ballTrails.instanceColor.needsUpdate = true;

    for (const signal of impacts.current) {
      if (!show || !signal.position || signal.intensity < 0.45) continue;
      const { x, y } = signal.position;
      const ring = ringPool[nextRing.current++ % RING_COUNT]!;
      Object.assign(ring, { x, y, life: 0.38 });
      for (let i = 0; i < 8; i++) {
        const particle = sparkPool[nextSpark.current++ % SPARK_COUNT]!;
        const angle = ((i + signal.id * 0.11) * Math.PI) / 4;
        Object.assign(particle, {
          x,
          y,
          dx: Math.cos(angle) * 5,
          dy: Math.sin(angle) * 5,
          life: 0.36,
        });
      }
    }
    impacts.current.length = 0;
    sparkPool.forEach((p, i) => {
      p.life = Math.max(0, p.life - delta);
      p.dy -= 6 * delta;
      p.x += p.dx * delta;
      p.y += p.dy * delta;
      object.position.set(p.x, p.y, 0.72);
      object.scale.setScalar(show ? 0.34 * p.life : 0);
      object.updateMatrix();
      collisionSparks.setMatrixAt(i, object.matrix);
    });
    ringPool.forEach((r, i) => {
      r.life = Math.max(0, r.life - delta);
      object.position.set(r.x, r.y, 0.68);
      object.scale.setScalar(show && r.life > 0 ? 1.7 - 3 * r.life : 0);
      object.updateMatrix();
      collisionRings.setMatrixAt(i, object.matrix);
      collisionRings.setColorAt(
        i,
        color.set("#ffd991").multiplyScalar(Math.min(1.3, r.life * 3.5)),
      );
    });
    collisionSparks.instanceMatrix.needsUpdate = true;
    collisionRings.instanceMatrix.needsUpdate = true;
    if (collisionRings.instanceColor) collisionRings.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh
        ref={trails}
        args={[undefined, undefined, world.marbles.length * TRAIL_LENGTH]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial
          transparent
          opacity={0.65}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
      <instancedMesh ref={sparks} args={[undefined, undefined, SPARK_COUNT]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color={[2.1, 1, 0.28]} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, RING_COUNT]} frustumCulled={false}>
        <ringGeometry args={[0.54, 0.58, 28]} />
        <meshBasicMaterial
          transparent
          opacity={0.72}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
    </>
  );
}
