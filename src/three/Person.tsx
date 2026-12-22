import { useMemo } from 'react';
import * as THREE from 'three';
import { mat, Mesher } from './mesher';

// Stehende Figur (Verkäufer, Schrottplatz-Betreiber) mit Körperproportionen statt Kapsel und Kugel.
const P = { skin: 0, top: 1, legs: 2, shoes: 3, hair: 4 } as const;
let geo: THREE.BufferGeometry | null = null;

function person() {
  if (geo) return geo;
  const m = new Mesher(5);
  const ell = (slot: number, p: [number, number, number], s: [number, number, number], seg = 18, r: [number, number, number] = [0, 0, 0]) => m.add(slot, new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)), mat(p, r, s));
  for (const s of [-1, 1]) {
    // Beine und Schuhe
    m.tube(P.legs, [[s * 0.09, 0.93, 0], [s * 0.1, 0.52, 0.015], [s * 0.11, 0.09, -0.01]], 0.068, 10);
    ell(P.legs, [s * 0.088, 0.88, 0], [0.095, 0.13, 0.11], 14);
    m.rbox(P.shoes, [0.1, 0.085, 0.27], 0.035, [s * 0.115, 0.043, 0.045], [0, s * 0.12, 0], 3);
    // Arme leicht angewinkelt, Hände
    ell(P.top, [s * 0.185, 1.395, -0.005], [0.062, 0.06, 0.06], 14);
    m.tube(P.top, [[s * 0.205, 1.4, -0.005], [s * 0.265, 1.17, 0.0], [s * 0.25, 0.96, 0.08]], 0.045, 10);
    ell(P.skin, [s * 0.247, 0.9, 0.1], [0.032, 0.062, 0.042], 12);
  }
  // Rumpf: Hüfte, Bauch, Brust, Hals
  m.add(
    P.top,
    new THREE.LatheGeometry([[0.0, 0.86], [0.15, 0.87], [0.163, 0.95], [0.158, 1.08], [0.176, 1.25], [0.185, 1.36], [0.16, 1.44], [0.085, 1.485], [0.05, 1.5]].map(([r, y]) => new THREE.Vector2(r, y)), 22),
    mat([0, 0, 0], [0, 0, 0], [1.08, 1, 0.68]),
  );
  m.cyl(P.skin, 0.05, 0.056, 0.12, [0, 1.52, 0.0], undefined, 14);
  // Kopf: Schädel, Kinn, Nase, Ohren, Haare
  ell(P.skin, [0, 1.665, 0.01], [0.078, 0.108, 0.095], 20);
  ell(P.skin, [0, 1.605, 0.03], [0.055, 0.052, 0.062], 14);
  ell(P.skin, [0, 1.655, 0.108], [0.012, 0.022, 0.016], 8);
  for (const s of [-1, 1]) {
    ell(P.skin, [s * 0.08, 1.655, 0.005], [0.01, 0.024, 0.016], 8);
    ell(P.hair, [s * 0.03, 1.685, 0.094], [0.009, 0.006, 0.006], 8);
  }
  ell(P.hair, [0, 1.695, -0.012], [0.084, 0.09, 0.096], 18);
  geo = m.build();
  return geo;
}

export function Person({ top = '#34507a', legs = '#2b3140', skin = '#c99672', hair = '#2e231b' }: { top?: string; legs?: string; skin?: string; hair?: string }) {
  const mats = useMemo(() => [skin, top, legs, '#1a1b1d', hair].map((color, i) => new THREE.MeshStandardMaterial({ color, roughness: i === 0 ? 0.6 : 0.88 })), [skin, top, legs, hair]);
  return <mesh geometry={person()} material={mats} castShadow raycast={() => null} />;
}
