"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei/core/OrbitControls";
import { memo, useEffect, useMemo, useRef } from "react";
import type { ComponentRef } from "react";
import { Color, DoubleSide, Spherical, Vector3 } from "three";
import type { CameraCommand, SpacePlanet } from "./space-stage";

const turn = Math.PI * 2;
const horizontal = [-Math.PI / 2, 0, 0] as const;
const emptyPlanets: SpacePlanet[] = [];
const planetVertex = `
  varying vec3 pointOnSphere;
  varying vec3 fromEye;
  varying vec3 surfaceNormal;
  void main() {
    pointOnSphere = normalize(position);
    surfaceNormal = normalize(normalMatrix * normal);
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    fromEye = -viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;
const planetFragment = `
  uniform vec3 tint;
  uniform float grain;
  varying vec3 pointOnSphere;
  varying vec3 fromEye;
  varying vec3 surfaceNormal;
  void main() {
    vec3 p = normalize(pointOnSphere);
    vec3 n = normalize(surfaceNormal);
    float swirl = sin(p.x * 5.0 + sin(p.z * 4.0)) * 1.2;
    float layers = sin(p.y * 15.0 + swirl + sin(p.z * 8.0 + p.x * 3.0));
    float detail = sin(p.y * 42.0 + swirl * 4.0 + sin(p.x * 28.0 + p.z * 12.0));
    float lit = max(0.0, dot(n, normalize(vec3(-0.75, 0.55, 0.42))));
    float rim = pow(1.0 - clamp(dot(normalize(fromEye), n), 0.0, 1.0), 3.0);
    vec3 base = mix(tint * 0.31, tint + vec3(0.16, 0.15, 0.13), 0.53 + grain * (layers * 0.29 + detail * 0.06));
    vec3 color = base * (0.25 + 0.88 * lit) + tint * rim * 0.34 + vec3(0.045, 0.04, 0.06);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const Planet = memo(function Planet({ color, size, compact, grain = 1 }: {
  color: string; size: number; compact: boolean; grain?: number;
}) {
  const uniforms = useMemo(() => ({ tint: { value: new Color(color) }, grain: { value: grain } }), [color, grain]);
  const segments = compact ? 20 : 40;
  return <mesh rotation={[0.24, -0.4, -0.27]}>
    <sphereGeometry args={[size, segments, compact ? 14 : 28]} />
    <shaderMaterial vertexShader={planetVertex} fragmentShader={planetFragment} uniforms={uniforms} />
  </mesh>;
});

function Ring({ radius, width = 0.012, color, opacity, fraction = 1 }: {
  radius: number; width?: number; color: string; opacity: number; fraction?: number;
}) {
  return <mesh rotation={horizontal}>
    <ringGeometry args={[radius, radius + width, 80, 1, 0, turn * fraction]} />
    <meshBasicMaterial color={color} side={DoubleSide} transparent opacity={opacity} depthWrite={false} />
  </mesh>;
}

const Stars = memo(function Stars({ compact }: { compact: boolean }) {
  const points = useMemo(() => {
    let value = 347;
    const count = compact ? 200 : 640;
    return Float32Array.from({ length: count * 3 }, () => {
      value = (value * 16807) % 2147483647;
      return (value / 2147483647 - 0.5) * 96;
    });
  }, [compact]);
  return <points>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry>
    <pointsMaterial size={compact ? 1.1 : 1.45} sizeAttenuation={false} color="#c0bad8" transparent opacity={0.61} depthWrite={false} />
  </points>;
});

function OrbitCamera({ extent, command, visible }: { extent: number; command?: CameraCommand; visible: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const lastCommand = useRef(0);
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const invalidate = useThree((state) => state.invalidate);
  const distance = extent * 2.42 / Math.max(0.5, Math.min(1, aspect));

  useEffect(() => {
    camera.position.set(0.36, 0.68, 0.86).normalize().multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    controls.current?.update();
    controls.current?.saveState();
    invalidate();
  }, [camera, distance, invalidate]);

  useEffect(() => {
    if (!command || command.sequence === lastCommand.current || !controls.current) return;
    lastCommand.current = command.sequence;
    const orbit = controls.current;
    if (command.action === "reset") orbit.reset();
    else {
      const offset = new Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      if (command.action === "left") offset.theta -= Math.PI / 10;
      if (command.action === "right") offset.theta += Math.PI / 10;
      if (command.action === "closer") offset.radius = Math.max(orbit.minDistance, offset.radius * 0.8);
      if (command.action === "farther") offset.radius = Math.min(orbit.maxDistance, offset.radius * 1.25);
      camera.position.copy(new Vector3().setFromSpherical(offset).add(orbit.target));
      orbit.update();
    }
    invalidate();
  }, [camera, command, invalidate]);

  return <OrbitControls ref={controls} enabled={visible} enablePan={false} enableDamping={false} minDistance={2}
    maxDistance={distance * 1.8} minPolarAngle={0.16} maxPolarAngle={Math.PI / 2.03} />;
}

function GalaxyScene({ planets, selected, select, compact, command, visible }: {
  planets: SpacePlanet[]; selected?: string; select?: (id: string) => void; compact: boolean; command?: CameraCommand; visible: boolean;
}) {
  const orbitCount = Math.ceil(planets.length / 6);
  return <>
    <OrbitCamera extent={3.15 + Math.max(0, orbitCount - 1) * 1.55} command={command} visible={visible} />
    <group>
      <Planet color="#d5ff9f" size={0.65} compact={compact} grain={0.72} />
      <Ring radius={0.93} color="#d5ff9f" opacity={0.52} />
      {Array.from({ length: orbitCount }, (_, index) => <Ring key={index} radius={2.3 + index * 1.55} color="#8186aa" opacity={0.37} />)}
      {planets.map((planet, index) => {
        const orbit = Math.floor(index / 6);
        const count = Math.min(6, planets.length - orbit * 6);
        const angle = 0.63 + orbit * 0.51 + turn * (index % 6) / count;
        const radius = 2.3 + orbit * 1.55;
        const active = selected === planet.id;
        return <group key={planet.id} position={[radius * Math.cos(angle), 0, radius * Math.sin(angle)]}
          onClick={(event) => { event.stopPropagation(); if (event.delta < 5) select?.(planet.id); }}>
          <mesh visible={false}><sphereGeometry args={[0.57, 12, 8]} /><meshBasicMaterial /></mesh>
          <Planet color={planet.color} size={active ? 0.42 : 0.34} compact={compact} />
          <Ring radius={0.56} width={0.035} color={active ? "#f5ffe7" : planet.color} opacity={active ? 0.62 : 0.32} />
          {!!planet.progress && <Ring radius={0.61} width={0.052} color={planet.color} opacity={1} fraction={planet.progress / 100} />}
        </group>;
      })}
    </group>
  </>;
}

function FocusScene({ compact, progress }: { compact: boolean; progress?: number }) {
  return <group rotation={[0.24, -0.22, 0.22]}>
    <Planet color="#b4edc4" size={1.25} compact={compact} />
    <Ring radius={1.63} width={0.027} color="#a6e4c8" opacity={0.55} />
    <Ring radius={1.82} width={0.014} color="#aeb1ce" opacity={0.52} />
    <Ring radius={2.01} width={0.008} color="#aeb1ce" opacity={0.25} />
    {!!progress && <Ring radius={1.68} width={0.052} color="#d5ff9f" opacity={1} fraction={progress / 100} />}
  </group>;
}

function ContextMonitor({ visible, onFailure }: { visible: boolean; onFailure: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const onLost = useRef(onFailure);
  useEffect(() => { onLost.current = onFailure; }, [onFailure]);
  useEffect(() => {
    const fail = (event: Event) => { event.preventDefault(); onLost.current(); };
    canvas.addEventListener("webglcontextlost", fail);
    return () => canvas.removeEventListener("webglcontextlost", fail);
  }, [canvas]);
  useEffect(() => { if (visible) invalidate(); }, [visible, invalidate]);
  return null;
}

export function SpaceCanvas({ variant, planets = emptyPlanets, selected, select, command, progress, compact, visible, onFailure, onReady }: {
  variant: "focus" | "galaxy"; planets?: SpacePlanet[]; selected?: string; select?: (id: string) => void;
  command?: CameraCommand; progress?: number; compact: boolean; visible: boolean;
  onFailure: () => void; onReady: () => void;
}) {
  return <Canvas className="space-webgl" dpr={compact ? 1 : [1, 1.5]} frameloop={visible ? "demand" : "never"}
    gl={{ antialias: !compact, alpha: true, powerPreference: "low-power" }} camera={{ position: [0, 3.8, 6.2], fov: 40, far: 180 }}
    onCreated={onReady}>
    <ContextMonitor visible={visible} onFailure={onFailure} />
    <Stars compact={compact} />
    {variant === "galaxy"
      ? <GalaxyScene planets={planets} compact={compact} selected={selected} select={select} command={command} visible={visible} />
      : <FocusScene compact={compact} progress={progress} />}
  </Canvas>;
}
