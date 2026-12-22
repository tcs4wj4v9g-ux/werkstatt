import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

// Bäume, Sträucher und Gras: Laub und Nadeln werden einmal beim Start in ein Bild gemalt (viele tausend Blätter mit
// Licht und Schatten) und auf gekreuzte Flächen gelegt. Das sieht auf Straßenentfernung nach echtem Laub aus und
// kostet je Baum nur sechs Dreiecke. Keine Bilddateien.

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/** Zelle im Bild (Spalte, Zeile von oben) je Baumart. */
export const TREE = { oak: 0, birch: 1, spruce: 2, pine: 3 } as const;
const CELL = 512;

/** Äste vom Stamm aus (vor dem Laub gemalt, scheinen durch die Lücken). */
function branches(c: CanvasRenderingContext2D, r: () => number, x: number, y: number, len: number, ang: number, w: number, depth: number, col: RGB, open = 1) {
  const x1 = x + Math.cos(ang) * len;
  const y1 = y - Math.sin(ang) * len;
  const g = c.createLinearGradient(x - w, 0, x + w, 0);
  g.addColorStop(0, css(mix(col, [255, 245, 225], 0.18)));
  g.addColorStop(1, css(mix(col, [0, 0, 0], 0.45)));
  c.strokeStyle = g;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo((x + x1) / 2 + (r() - 0.5) * len * 0.2, (y + y1) / 2, x1, y1);
  c.stroke();
  if (depth === 0) return;
  const n = 2 + (r() > 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) branches(c, r, x1, y1, len * (0.46 + r() * 0.16), ang + ((i - (n - 1) / 2) * 0.7 + (r() - 0.5) * 0.3) * open, w * 0.6, depth - 1, col, open);
}

/** Laubbaum: Krone aus Ballen, jeder aus vielen Blättern; oben links Sonne, innen und unten Schatten. */
function leafTree(c: CanvasRenderingContext2D, seed: number, o: { bark: RGB; dark: RGB; mid: RGB; light: RGB; blobs: number; spread: number; top: number; bottom: number; leaves: number; size: number; trunk: number }) {
  const r = rng(seed);
  const cx = CELL / 2;
  branches(c, r, cx, CELL, CELL * 0.3, Math.PI / 2, o.trunk, 3, o.bark, o.spread / 178);
  const cy = (o.top + o.bottom) / 2;
  const ry = (o.bottom - o.top) / 2;
  const blobs = Array.from({ length: o.blobs }, () => {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.78;
    const by = cy + Math.sin(a) * d * ry;
    // unten schmaler als oben: natürliche Kronenform
    const k = by > cy ? 1 - ((by - cy) / ry) * 0.35 : 1 - ((cy - by) / ry) * 0.2;
    return { x: cx + Math.cos(a) * d * o.spread * k, y: by, r: 22 + r() * 34, z: r() };
  }).sort((a, b) => a.z - b.z);
  for (const b of blobs) {
    const n = Math.round(o.leaves * (b.r / 50) ** 2);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.pow(r(), 0.62);
      const dx = Math.cos(a) * d;
      const dy = Math.sin(a) * d;
      const x = b.x + dx * b.r * 1.12;
      const y = b.y + dy * b.r * 0.86;
      // Licht: je Ballen (oben links hell), dazu Höhe in der Krone und Tiefe
      const lit = 0.5 - dy * 0.42 - dx * 0.2;
      const high = 1 - (y - o.top) / (o.bottom - o.top);
      const v = Math.min(1, Math.max(0, lit * 0.46 + high * 0.3 + b.z * 0.2 - 0.08 + (r() - 0.5) * 0.42));
      const col = v < 0.5 ? mix(o.dark, o.mid, v * 2) : mix(o.mid, o.light, (v - 0.5) * 2);
      c.fillStyle = css(col, 0.95);
      c.beginPath();
      c.ellipse(x, y, o.size * (0.7 + r() * 0.8), o.size * (0.4 + r() * 0.4), r() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** Nadelbaum: hängende Astetagen aus Nadelbüscheln. */
function needleTree(c: CanvasRenderingContext2D, seed: number, o: { bark: RGB; dark: RGB; mid: RGB; light: RGB; pine: boolean }) {
  const r = rng(seed);
  const cx = CELL / 2;
  const g = c.createLinearGradient(cx - 9, 0, cx + 9, 0);
  g.addColorStop(0, css(mix(o.bark, [255, 235, 210], 0.2)));
  g.addColorStop(1, css(mix(o.bark, [0, 0, 0], 0.5)));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(cx - 9, CELL);
  c.lineTo(cx - 1.5, 20);
  c.lineTo(cx + 1.5, 20);
  c.lineTo(cx + 9, CELL);
  c.fill();
  const y0 = 14;
  const y1 = o.pine ? CELL * 0.62 : CELL * 0.95;
  const rows = o.pine ? 26 : 44;
  for (let k = rows; k >= 0; k--) {
    const t = k / rows;
    const y = y0 + (y1 - y0) * t;
    const half = o.pine ? 118 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.72) + 12 : 8 + 128 * Math.pow(t, 0.86);
    const arms = o.pine ? 6 : 8;
    for (let a = 0; a < arms; a++) {
      // Winkel um den Stamm: vorn liegende Äste kürzer und heller, seitliche lang
      const phi = ((a + r()) / arms) * Math.PI * 2;
      const dir = Math.cos(phi);
      const front = Math.sin(phi);
      const len = half * Math.abs(dir) * (0.8 + r() * 0.32);
      const droop = (o.pine ? 0.05 : 0.34) * len + front * 10;
      const n = Math.max(8, Math.round(len * (o.pine ? 1.1 : 0.95)));
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const x = cx + Math.sign(dir) * u * len;
        const yy = y + droop * u * u + (o.pine ? -14 * u : 0) + (r() - 0.5) * 7;
        const v = Math.min(1, Math.max(0, 0.32 + front * 0.2 + u * 0.24 - (dir > 0 ? 0.1 : 0) + (1 - t) * 0.14 + (r() - 0.5) * 0.3));
        const col = v < 0.5 ? mix(o.dark, o.mid, v * 2) : mix(o.mid, o.light, (v - 0.5) * 2);
        c.strokeStyle = css(col, 0.95);
        c.lineWidth = 1.3 + r();
        const L = 6 + r() * 7;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(x, yy);
          c.lineTo(x + Math.sign(dir || 1) * L * 0.7, yy + s * L * 0.45 + 2);
          c.stroke();
        }
      }
    }
  }
}

/**
 * Leinwand → Textur mit gefüllten Rändern: durchsichtige Punkte bekommen die mittlere Farbe ihrer Zelle, sonst
 * entstünden in der Ferne dunkle Säume um das Laub.
 */
function cutout(canvas: HTMLCanvasElement, cols: number, rows: number) {
  const { width: w, height: h } = canvas;
  const src = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const cw = w / cols;
  const ch = h / rows;
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = cy * ch; y < (cy + 1) * ch; y++)
        for (let x = cx * cw; x < (cx + 1) * cw; x++) {
          const i = (y * w + x) * 4;
          if (src[i + 3] > 200) {
            r += src[i];
            g += src[i + 1];
            b += src[i + 2];
            n++;
          }
        }
      n = Math.max(1, n);
      for (let y = cy * ch; y < (cy + 1) * ch; y++)
        for (let x = cx * cw; x < (cx + 1) * cw; x++) {
          const i = (y * w + x) * 4;
          const o = ((h - 1 - y) * w + x) * 4;
          const a = src[i + 3];
          out[o] = a > 100 ? src[i] : r / n;
          out[o + 1] = a > 100 ? src[i + 1] : g / n;
          out[o + 2] = a > 100 ? src[i + 2] : b / n;
          out[o + 3] = a;
        }
    }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let atlas: THREE.Texture | null = null;
export function treeAtlas() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas');
  cv.width = cv.height = CELL * 2;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const cell = (k: number, draw: () => void) => {
    c.save();
    c.beginPath();
    c.rect((k % 2) * CELL, Math.floor(k / 2) * CELL, CELL, CELL);
    c.clip();
    c.translate((k % 2) * CELL, Math.floor(k / 2) * CELL);
    draw();
    c.restore();
  };
  cell(TREE.oak, () => leafTree(c, 11, { bark: [92, 76, 60], dark: [24, 32, 14], mid: [64, 82, 36], light: [128, 146, 74], blobs: 74, spread: 178, top: 46, bottom: 392, leaves: 360, size: 4.4, trunk: 26 }));
  cell(TREE.birch, () => leafTree(c, 29, { bark: [196, 190, 176], dark: [38, 48, 22], mid: [84, 104, 46], light: [150, 166, 88], blobs: 66, spread: 118, top: 24, bottom: 408, leaves: 230, size: 3.6, trunk: 14 }));
  cell(TREE.spruce, () => needleTree(c, 41, { bark: [84, 66, 50], dark: [10, 20, 12], mid: [32, 54, 30], light: [82, 108, 60], pine: false }));
  cell(TREE.pine, () => needleTree(c, 53, { bark: [146, 96, 64], dark: [16, 28, 14], mid: [48, 72, 36], light: [106, 130, 72], pine: true }));
  atlas = cutout(cv, 2, 2);
  return atlas;
}

let tuft: THREE.Texture | null = null;
/** Grasbüschel mit einzelnen Halmen, Wiesenblumen und Samenständen. */
export function tuftTexture() {
  if (tuft) return tuft;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const r = rng(67);
  for (let i = 0; i < 420; i++) {
    const x = 14 + r() * 228;
    const edge = 1 - Math.abs(x - 128) / 128;
    const hgt = (26 + r() * 80) * (0.45 + 0.6 * Math.sqrt(Math.max(0, edge)));
    const lean = (r() - 0.5) * 34;
    const v = r();
    const base: RGB = mix([42, 50, 24], [66, 76, 36], v);
    const tip: RGB = v > 0.86 ? [186, 176, 112] : mix([92, 108, 54], [134, 142, 84], v);
    const g = c.createLinearGradient(0, 128, 0, 128 - hgt);
    g.addColorStop(0, css(base));
    g.addColorStop(1, css(tip));
    c.strokeStyle = g;
    c.lineWidth = 1.4 + r() * 1.6;
    c.beginPath();
    c.moveTo(x, 130);
    c.quadraticCurveTo(x + lean * 0.2, 128 - hgt * 0.6, x + lean, 128 - hgt);
    c.stroke();
  }
  tuft = cutout(cv, 1, 1);
  return tuft;
}

/** Gekreuzte Flächen (Breite 1, Höhe 1, Fuß bei y = 0) mit nach außen gewölbten Normalen – weiches Licht wie auf einer runden Krone. */
export function crossGeometry(planes: number, up = 0.5) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < planes; k++) {
    const a = (k / planes) * Math.PI;
    const dx = Math.cos(a) / 2;
    const dz = Math.sin(a) / 2;
    const b = k * 4;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const s = u * 2 - 1;
      pos.push(dx * s, v, dz * s);
      const n = new THREE.Vector3(dx * s * 1.6, up + v * 0.7, dz * s * 1.6).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u, v);
    }
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface FoliageUniforms {
  /** Herbst-/Winterfärbung des Laubs und Schnee (0…1). */
  uLeaf: { value: THREE.Color };
  uLeafMix: { value: number };
  uSnow: { value: number };
}

/** Laub-Material: Bildzelle je Baum (`aCell`), beidseitig gleich beleuchtet, Einfärbung nach Jahreszeit. */
export function foliageMaterial(kind: 'tree' | 'grass') {
  const uniforms: FoliageUniforms & { uFar: { value: number } } = { uLeaf: { value: new THREE.Color('#c07a28') }, uLeafMix: { value: 0 }, uSnow: { value: 0 }, uFar: { value: 85 } };
  const m = new THREE.MeshLambertMaterial({ map: kind === 'tree' ? treeAtlas() : tuftTexture(), alphaTest: kind === 'tree' ? 0.42 : 0.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aCell;\nvarying float vLeafy;\nuniform float uFar;`)
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        ${kind === 'tree' ? 'vMapUv = (uv * 0.992 + 0.004) * 0.5 + vec2(mod(aCell, 2.0) * 0.5, 0.5 - floor(aCell / 2.0) * 0.5);' : ''}
        vLeafy = aCell < 1.5 ? 1.0 : 0.0;`,
      )
      .replace(
        '#include <begin_vertex>',
        kind === 'grass'
          ? `#include <begin_vertex>
        #ifdef USE_INSTANCING
          // Gras nur in Kameranähe; zum Rand hin wächst es weich aus dem Boden
          float dCam = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition);
          transformed *= 1.0 - smoothstep(uFar * 0.6, uFar, dCam);
        #endif`
          : '#include <begin_vertex>',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeafy;\nuniform vec3 uLeaf;\nuniform float uLeafMix;\nuniform float uSnow;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float l = dot(diffuseColor.rgb, vec3(0.35, 0.55, 0.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, uLeaf * l * 3.2, uLeafMix * vLeafy);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.93), uSnow * smoothstep(0.02, 0.16, l));
        }`,
      )
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'foliage-' + kind;
  return Object.assign(m, { fx: uniforms });
}

export interface Plant {
  x: number;
  y: number;
  z: number;
  /** Breite und Höhe (m). */
  w: number;
  h: number;
  cell: number;
  /** Helligkeit/Farbton (1 = wie gemalt). */
  tint: THREE.Color;
}
const UP = new THREE.Vector3(0, 1, 0);

/** Viele Pflanzen in einem Zeichenaufruf. `near`: nur zeichnen, wenn die Kamera näher als so viele Meter am Block ist. */
export function Plants({ plants, material, geometry, near }: { plants: Plant[]; material: THREE.Material; geometry: THREE.BufferGeometry; near?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  // Eigene Geometrie je Block, weil die Bildzelle ein Attribut je Pflanze ist
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geometry.getAttribute(k));
    g.setIndex(geometry.getIndex());
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(plants.map((p) => p.cell)), 1));
    return g;
  }, [plants, geometry]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const q = new THREE.Quaternion();
    const mt = new THREE.Matrix4();
    plants.forEach((p, i) => {
      q.setFromAxisAngle(UP, (Math.abs(p.x * 13.7 + p.z * 7.3) % 6.28));
      m.setMatrixAt(i, mt.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.w, p.h, p.w)));
      m.setColorAt(i, p.tint);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [plants]);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m || !near || !m.boundingSphere) return;
    m.visible = camera.position.distanceTo(m.boundingSphere.center) < near + m.boundingSphere.radius;
  });
  if (!plants.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, plants.length]} raycast={() => null} />;
}

/** Einzelner Baum als Pflanze: Größenverhältnis passend zur Art. */
export function treePlant(x: number, y: number, z: number, h: number, conifer: boolean): Plant {
  const v = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  const v2 = Math.abs(Math.sin(x * 39.34 + z * 11.13) * 24634.63) % 1;
  const cell = conifer ? (v < 0.78 ? TREE.spruce : TREE.pine) : v < 0.68 ? TREE.oak : TREE.birch;
  const w = cell === TREE.oak ? h * 1.02 : cell === TREE.birch ? h * 0.92 : cell === TREE.pine ? h * 0.95 : h * 0.82;
  const l = 0.82 + v2 * 0.36;
  return { x, y: y - 0.15, z, w, h: h * 1.12, cell, tint: new THREE.Color(l * (0.94 + v * 0.14), l, l * (0.92 + v * 0.1)) };
}

/** Kleine Baumgruppe für Hof, Händlerplatz und Schrottplatz. */
export function Trees({ list }: { list: { x: number; z: number; h: number; conifer?: boolean; y?: number }[] }) {
  const mat = useMemo(() => foliageMaterial('tree'), []);
  const geo = useMemo(() => crossGeometry(3), []);
  const plants = useMemo(() => list.map((t) => treePlant(t.x, t.y ?? 0, t.z, t.h, !!t.conifer)), [list]);
  return <Plants plants={plants} material={mat} geometry={geo} />;
}

/**
 * Wiesen-/Geländematerial: feine Struktur in drei Maßstäben übereinander, damit sich nichts sichtbar wiederholt.
 * Die Grundfarbe kommt aus den Vertexfarben oder `color`.
 */
export function groundMaterial(map: THREE.Texture, opts: { vertexColors?: boolean; color?: string } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: !!opts.vertexColors, color: opts.color ?? '#ffffff' });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `{
        vec3 a = texture2D(map, vMapUv).rgb;
        vec3 b = texture2D(map, vMapUv * vec2(0.237, 0.211) + 0.37).rgb;
        vec3 c = texture2D(map, vMapUv * 0.031 + 0.11).rgb;
        diffuseColor.rgb *= (a * 2.0) * (0.35 + b * 1.3) * (0.4 + c * 1.2);
      }`,
    );
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}
