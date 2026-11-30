"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { FINISH_GATE_Y, TOWER_HALF_W } from "@/lib/clocktower-physics";

const GOLD = "#ffb84d";
const BLUE = "#0a84fe";
const FRAME_WIDTH = TOWER_HALF_W * 2 + 1.3;
const NUMERALS = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

export function ClocktowerGearTeeth({
  count,
  radius,
  dimensions,
  color,
  shadow = false,
}: {
  count: number;
  radius: number;
  dimensions: [number, number, number];
  color: string;
  shadow?: boolean;
}) {
  return (
    <instancedMesh
      args={[undefined, undefined, count]}
      castShadow={shadow}
      ref={(mesh) => {
        if (!mesh) return;
        const tooth = new THREE.Object3D();
        for (let i = 0; i < count; i++) {
          const angle = (i * Math.PI * 2) / count;
          tooth.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
          tooth.rotation.z = angle;
          tooth.updateMatrix();
          mesh.setMatrixAt(i, tooth.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }}
    >
      <boxGeometry args={dimensions} />
      <meshStandardMaterial color={color} metalness={0.66} roughness={shadow ? 0.25 : 0.42} />
    </instancedMesh>
  );
}

export function ClocktowerPlate({
  text,
  color,
  width,
}: {
  text: string;
  color: string;
  width: number;
}) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 72;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#101724";
    ctx.fillRect(0, 0, 320, 72);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 312, 64);
    ctx.font = "bold 37px Pretendard, Arial, sans-serif";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 160, 38, 292);
    const plate = new THREE.CanvasTexture(canvas);
    plate.colorSpace = THREE.SRGBColorSpace;
    setTexture(plate);
    return () => plate.dispose();
  }, [text, color]);

  return (
    <mesh>
      <planeGeometry args={[width, width * 0.225]} />
      <meshBasicMaterial map={texture} color={texture ? "#ffffff" : "#101724"} />
    </mesh>
  );
}

export function ClocktowerDial() {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(256, 256);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 32px Georgia, serif";
    for (const radius of [174, 219, 250]) {
      ctx.strokeStyle = radius === 219 ? "#587583" : "#ad834b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    NUMERALS.forEach((numeral, index) => {
      const angle = (index * Math.PI) / 6;
      ctx.fillStyle = index % 3 === 0 ? "#f5daaa" : "#c39e68";
      ctx.fillText(numeral, Math.sin(angle) * 196, -Math.cos(angle) * 196);
    });
    const dial = new THREE.CanvasTexture(canvas);
    dial.colorSpace = THREE.SRGBColorSpace;
    setTexture(dial);
    return () => dial.dispose();
  }, []);
  return (
    texture && (
      <mesh position={[0, 0, 0.14]}>
        <planeGeometry args={[12.7, 12.7]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    )
  );
}

function DriveGear({
  x,
  y,
  radius,
  teeth,
  speed,
  motion,
}: {
  x: number;
  y: number;
  radius: number;
  teeth: number;
  speed: number;
  motion: boolean;
}) {
  const gear = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (gear.current && motion) gear.current.rotation.z += Math.min(dt, 0.05) * speed;
  });
  return (
    <group ref={gear} position={[x, y, -0.67]}>
      <mesh>
        <ringGeometry args={[radius * 0.74, radius, 26]} />
        <meshStandardMaterial color="#927043" metalness={0.52} roughness={0.43} />
      </mesh>
      <ClocktowerGearTeeth
        count={teeth}
        radius={radius}
        dimensions={[0.36, 0.38, 0.18]}
        color="#a58355"
      />
      {[0, Math.PI / 3, (Math.PI * 2) / 3].map((rotation) => (
        <mesh key={rotation} rotation={[0, 0, rotation]}>
          <boxGeometry args={[radius * 1.65, 0.15, 0.14]} />
          <meshStandardMaterial color="#8c704d" metalness={0.64} roughness={0.42} />
        </mesh>
      ))}
    </group>
  );
}

export function ClocktowerCabinet({
  motion,
  endLabels,
}: {
  motion: boolean;
  endLabels: [string, string, string];
}) {
  return (
    <>
      <mesh position={[0, 9.75, -1.42]} receiveShadow>
        <boxGeometry args={[FRAME_WIDTH + 0.3, 28.8, 1.15]} />
        <meshStandardMaterial color="#422625" metalness={0.16} roughness={0.66} />
      </mesh>
      <mesh position={[0, 9.75, -0.82]} receiveShadow>
        <planeGeometry args={[FRAME_WIDTH - 0.85, 27.6]} />
        <meshStandardMaterial
          color="#172740"
          emissive="#12203a"
          emissiveIntensity={0.46}
          metalness={0.28}
          roughness={0.46}
        />
      </mesh>
      <DriveGear x={-3.12} y={17.2} radius={2.06} teeth={17} speed={0.15} motion={motion} />
      <DriveGear x={1.4} y={18.4} radius={2.5} teeth={20} speed={-0.128} motion={motion} />
      <DriveGear x={4.1} y={16.1} radius={1.06} teeth={9} speed={0.284} motion={motion} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (TOWER_HALF_W + 0.34), 9.75, 0]}>
          <mesh>
            <boxGeometry args={[0.49, 28.6, 1.68]} />
            <meshStandardMaterial color="#62402b" metalness={0.23} roughness={0.48} />
          </mesh>
          <mesh position={[-side * 0.18, 0, 0.9]}>
            <boxGeometry args={[0.12, 28.55, 0.18]} />
            <meshStandardMaterial color="#d4ab69" metalness={0.48} roughness={0.27} />
          </mesh>
          <mesh position={[side * 0.06, 0, 0.86]}>
            <boxGeometry args={[0.055, 26.7, 0.065]} />
            <meshStandardMaterial
              color={side < 0 ? BLUE : GOLD}
              emissive={side < 0 ? BLUE : GOLD}
              emissiveIntensity={1.3}
            />
          </mesh>
        </group>
      ))}
      {[22.9, -4.32].map((y) => (
        <mesh key={y} position={[0, y, 0.62]}>
          <boxGeometry args={[FRAME_WIDTH - 0.15, 0.26, 0.55]} />
          <meshStandardMaterial color="#d0a259" metalness={0.66} roughness={0.35} />
        </mesh>
      ))}
      <group position={[0, 22.1, 0.92]}>
        <ClocktowerPlate text="CLOCKTOWER DROP" color="#f5d39b" width={4.9} />
      </group>
      <group position={[0, FINISH_GATE_Y - 1.68, -0.15]}>
        {endLabels.map((text, i) => {
          const color = i === 1 ? GOLD : BLUE;
          return (
            <group key={i} position={[(i - 1) * 3.65, 0, 0]}>
              <mesh>
                <boxGeometry args={[3.53, 1.4, 0.3]} />
                <meshStandardMaterial
                  color="#1f304b"
                  emissive={color}
                  emissiveIntensity={0.23}
                  metalness={0.45}
                  roughness={0.3}
                />
              </mesh>
              <mesh position={[0, 0.7, 0.18]}>
                <boxGeometry args={[3.47, 0.06, 0.05]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} />
              </mesh>
              <mesh position={[-1.77, 0, 0.16]}>
                <boxGeometry args={[0.075, 1.4, 0.08]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.95} />
              </mesh>
              <group position={[0, -0.17, 0.19]}>
                <ClocktowerPlate text={text} color={i === 1 ? "#ffd893" : "#a6dbff"} width={2.55} />
              </group>
            </group>
          );
        })}
      </group>
      <mesh position={[-3.5, 13.4, 1.15]} rotation={[0, 0, -0.32]} renderOrder={5}>
        <planeGeometry args={[0.27, 14]} />
        <meshBasicMaterial color="#b5ddff" transparent opacity={0.065} depthWrite={false} />
      </mesh>
    </>
  );
}
