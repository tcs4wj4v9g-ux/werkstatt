import { useMemo } from 'react';
import * as THREE from 'three';
import { Mesher } from './mesher';
import { textTexture } from './textures';

const S = { plaster: 0, frame: 1, glass: 2, floor: 3, wood: 4, light: 5, fascia: 6, plant: 7 } as const;
let geo: THREE.BufferGeometry | null = null;

/** Verkaufspavillon: Glasfront mit Pfosten, Vordach, Sockel, Tresen und Pflanzkübel innen. Ursprung = Bodenmitte, Front +X. */
function office() {
  if (geo) return geo;
  const m = new Mesher(8);
  const D = 6.4; // Länge entlang z
  const W = 2.6;
  m.box(S.floor, [W + 0.5, 0.12, D + 0.5], [0, 0.06, 0]);
  // Rück- und Seitenwände, Decke
  m.box(S.plaster, [0.18, 2.9, D], [-W / 2, 1.55, 0]);
  for (const s of [-1, 1]) m.box(S.plaster, [W, 2.9, 0.18], [0, 1.55, s * (D / 2 - 0.09)]);
  m.box(S.plaster, [W, 0.1, D], [0, 2.95, 0]);
  // Vordach mit Blende und Lichtband
  m.box(S.fascia, [W + 1.2, 0.34, D + 0.7], [0.45, 3.17, 0]);
  m.box(S.frame, [W + 1.24, 0.05, D + 0.74], [0.45, 3.36, 0]);
  m.box(S.light, [0.5, 0.02, D - 0.6], [1.55, 2.99, 0]);
  // Glasfront: Pfosten, Riegel, Scheiben
  const n = 5;
  for (let i = 0; i <= n; i++) m.rbox(S.frame, [0.09, 2.8, 0.07], 0.01, [W / 2, 1.52, -D / 2 + 0.15 + ((D - 0.3) * i) / n]);
  for (const y of [0.18, 2.86]) m.box(S.frame, [0.09, 0.09, D - 0.2], [W / 2, y, 0]);
  m.box(S.frame, [0.08, 0.06, D - 0.2], [W / 2, 2.25, 0]);
  m.box(S.glass, [0.02, 2.66, D - 0.3], [W / 2, 1.52, 0]);
  m.rbox(S.frame, [0.05, 0.5, 0.03], 0.012, [W / 2 + 0.08, 1.15, 0.3]);
  // Innen: Tresen, Bildschirm, Stühle, Pflanze
  m.rbox(S.wood, [0.6, 1.05, 1.9], 0.02, [-0.5, 0.64, -1.4]);
  m.rbox(S.frame, [0.05, 0.34, 0.52], 0.01, [-0.5, 1.4, -1.6]);
  for (const z of [0.9, 1.7]) {
    m.rbox(S.frame, [0.5, 0.08, 0.5], 0.03, [-0.3, 0.55, z]);
    m.rbox(S.frame, [0.07, 0.5, 0.5], 0.03, [-0.55, 0.85, z]);
  }
  m.cyl(S.plaster, 0.2, 0.15, 0.4, [0.7, 0.32, 2.5], undefined, 14);
  for (let i = 0; i < 9; i++) m.sphere(S.plant, 0.16, [0.7 + Math.cos(i * 2.4) * 0.14, 0.72 + i * 0.07, 2.5 + Math.sin(i * 2.4) * 0.14], [1, 0.7, 1], 8);
  geo = m.build();
  return geo;
}

export function SalesOffice() {
  const mats = useMemo(() => {
    const m: THREE.Material[] = [];
    m[S.plaster] = new THREE.MeshStandardMaterial({ color: '#dedbd2', roughness: 0.92 });
    m[S.frame] = new THREE.MeshStandardMaterial({ color: '#23262a', metalness: 0.6, roughness: 0.42 });
    m[S.glass] = new THREE.MeshPhysicalMaterial({ color: '#0e161b', metalness: 0.2, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 1.5 });
    m[S.floor] = new THREE.MeshStandardMaterial({ color: '#9b9892', roughness: 0.8 });
    m[S.wood] = new THREE.MeshStandardMaterial({ color: '#8a5f3a', roughness: 0.55 });
    m[S.light] = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4de', emissiveIntensity: 1.6 });
    m[S.fascia] = new THREE.MeshStandardMaterial({ color: '#c04a1a', roughness: 0.45 });
    m[S.plant] = new THREE.MeshStandardMaterial({ color: '#35562a', roughness: 0.9 });
    return m;
  }, []);
  const sign = useMemo(() => textTexture('GEBRAUCHTWAGEN', { bg: '#c04a1a', fg: '#ffffff', w: 1024, h: 84, font: 62 }), []);
  return (
    <group position={[-6.4, 0, 0]}>
      <mesh geometry={office()} material={mats} castShadow receiveShadow raycast={() => null} />
      <mesh position={[2.36, 3.17, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
        <planeGeometry args={[3.7, 0.3]} />
        <meshStandardMaterial map={sign} roughness={0.5} />
      </mesh>
    </group>
  );
}
