import * as THREE from 'three';
import { REAR_ENGINE, type CarModelDef } from '../game/data/cars';
import type { EngineDef } from '../game/data/engines';
import type { BodyStyle, VisualTune } from '../game/types';
import { ARCH_R, bodyShape, buildPlates, discPatch, doorHinge, endPatch, sidePatch, topPatch, WHEEL_X, wrapPatch, type Shape } from './carGeometry';
import { mat, Mesher, type V3 } from './mesher';

// Anbauteile, Räder und Innenraum – jeweils zu einer Geometrie mit Materialgruppen verschmolzen.

/** Materialgruppen der Anbauteile und des Innenraums. */
export const SLOT = { dark: 0, gloss: 1, chrome: 2, lens: 3, glow: 4, tail: 5, tailBar: 6, amber: 7, plate: 8, solid: 9, seat: 10, seat2: 11, plastic: 12, livery: 13, stripe: 14, blue: 15 } as const;
const SLOTS = 16;

export type RimStyle = 'steel' | 'double5' | 'multi' | 'turbine' | 'classic' | 'five' | 'rally';
export interface CarLook {
  rim: RimStyle;
  grille: 'twin' | 'wide' | 'tall' | 'slot' | 'classic';
  lamps: 'twin' | 'block' | 'slim' | 'round';
  chromeBumper: boolean;
  blackBumper: boolean;
  chromeTrim: boolean;
  spoiler: boolean;
  pipes: number;
  /** Sitzfarbe und Akzent. */
  seat: string;
  seat2: string;
  /** Optisches Tuning */
  front: number;
  rear: number;
  skirts: boolean;
  /** 0 = keiner, 1 = Lippe, 2 = Entenbürzel, 3 = Flügel. */
  wing: number;
  flares: boolean;
  tips: 'stock' | 'dual' | 'quad' | 'oval';
  rimSize: number;
  /** Reifenart (Profil und Flankenmarkierung). */
  tires: TireLook;
  /** Im Innenraum sichtbar: hydraulische Handbremse, Überrollkäfig. */
  hbrake: boolean;
  cage: boolean;
  sportSeats: boolean;
  sportWheel: boolean;
}

export function lookOf(model: CarModelDef | undefined, body: BodyStyle, engine: EngineDef, visual?: VisualTune): CarLook {
  const cls = model?.cls ?? 'budget';
  // BMW-Gesicht (Doppelniere, Doppelscheinwerfer) – an der Kennung, damit das Aussehen nicht vom Anzeigenamen abhängt
  const bmw = !model || /^(bavaria|bmv)_/.test(model.id);
  const classic = body === 'classic';
  const sport = body === 'sport';
  const lux = cls === 'luxury' || body === 'luxury';
  const mono = body === 'mono';
  const box = body === 'box';
  const tub = body === 'tub';
  const nine = body === 'nine';
  const nine2 = body === 'nine2';
  const tt = body === 'tt';
  const quattro = body === 'quattro';
  const b5 = body === 'b5';
  const e34 = body === 'e34';
  const golf2 = body === 'golf2';
  const g87 = body === 'g87';
  const g82 = body === 'g82';
  const evo2 = body === 'evo2';
  return {
    rim: g87 || g82 ? 'five' : evo2 ? 'five' : golf2 ? 'classic' : e34 ? 'turbine' : b5 ? 'classic' : quattro ? 'rally' : tt || nine2 ? 'double5' : nine ? 'turbine' : mono || tub ? 'steel' : classic || box ? 'classic' : cls === 'budget' && !bmw ? 'steel' : sport ? 'five' : cls === 'sport' || body === 'coupe' ? 'multi' : lux ? 'turbine' : 'double5',
    // BMW: zweigeteilter Grill; andere Marken: breiter Grill; Oberklasse: hoher Grill; Sportwagen: flacher Lufteinlass.
    grille: sport ? 'slot' : classic ? 'classic' : bmw ? 'twin' : lux ? 'tall' : 'wide',
    lamps: classic ? 'round' : sport ? 'slim' : bmw ? 'twin' : 'block',
    chromeBumper: classic,
    blackBumper: cls === 'budget' && !bmw,
    chromeTrim: classic || lux || box || tub || tt,
    spoiler: sport || model?.id === 'bavaria_340_ms',
    pipes: engine.cylinders >= 8 ? 4 : engine.cylinders >= 6 ? 2 : 1,
    seat: g87 ? '#1b1c1f' : g82 ? '#c86a2a' : evo2 ? '#2c2e33' : golf2 ? '#3b3d44' : e34 ? '#3a3c40' : b5 ? '#4a4c52' : quattro ? '#1d2f6b' : tt ? '#b98a5a' : nine2 ? '#8a5a3c' : nine ? '#2a2b2f' : tub ? '#7a2b22' : box ? '#4a4d55' : mono ? '#33476e' : lux ? '#b9a384' : sport ? '#7a1f1a' : classic ? '#6b4a2f' : cls === 'budget' ? '#4a4d52' : '#2f3033',
    seat2: g87 ? '#2b3a8c' : g82 ? '#1b1c1f' : evo2 ? '#7a1f24' : golf2 ? '#8a1e22' : e34 ? '#1b1c1f' : b5 ? '#2e3035' : quattro ? '#14161a' : tt ? '#5a3d26' : nine2 ? '#1b1c1f' : nine ? '#1b1c1f' : tub ? '#5c2019' : box ? '#2c2e33' : mono ? '#5b6270' : lux ? '#8f7a60' : sport ? '#1b1c1f' : classic ? '#4f3521' : '#2c2e32',
    front: visual?.front ?? 0,
    rear: visual?.rear ?? 0,
    skirts: !!visual?.skirts,
    wing: visual?.spoiler ?? (sport || model?.id === 'bavaria_340_ms' ? 3 : 0),
    flares: !!visual?.flares,
    tips: visual?.tips ?? 'stock',
    rimSize: visual?.rimSize ?? (nine2 || e34 || g87 || g82 ? 1 : 0),
    tires: visual?.tires ?? 'stock',
    hbrake: !!visual?.hbrake,
    cage: !!visual?.cage,
    sportSeats: visual?.seats === 'sport',
    sportWheel: visual?.wheel === 'sport',
    ...(visual?.rim ? { rim: visual.rim as RimStyle } : {}),
    ...(visual?.seats === 'sport' ? { seat: '#16171a', seat2: '#b3261e' } : {}),
  };
}
export const lookKey = (l: CarLook) => [l.rim, l.grille, l.lamps, +l.chromeBumper, +l.blackBumper, +l.chromeTrim, l.pipes, l.front, l.rear, +l.skirts, l.wing, +l.flares, l.tips].join();

// ---------------------------------------------------------------- Räder

/** Materialgruppen eines Rads: Reifen, Felge (Farbe/Schmutz), dunkel, Felgenbett. */
export const WHEEL_SLOT = { tire: 0, rim: 1, dark: 2, barrel: 3, mark: 4 } as const;
export type TireLook = NonNullable<VisualTune['tires']>;
/** Flankenmarkierung je Reifenart: Farbe und Breite des Rings (m); Serie ohne. */
export const TIRE_MARK: Record<TireLook, { color: string; width: number } | null> = {
  stock: null,
  sport: { color: '#f2c200', width: 0.008 },
  semislick: { color: '#d8231c', width: 0.01 },
  drift: { color: '#f2f2ee', width: 0.03 },
  winter: { color: '#3d8fe0', width: 0.008 },
  gravel: { color: '#ff7a1a', width: 0.008 },
  spikes: { color: '#c9ccd1', width: 0.008 },
};
export const RIM_R: Record<RimStyle, number> = { rally: 0.235, steel: 0.215, double5: 0.232, multi: 0.242, turbine: 0.24, classic: 0.215, five: 0.25 };
export const RIM_COLOR: Record<RimStyle, string> = { rally: '#f1f1ec', steel: '#aab0b7', double5: '#cdd2d8', multi: '#2a2c30', turbine: '#e4e7eb', classic: '#dfe3e8', five: '#3a3d42' };

/** Speiche mit gefastem Querschnitt, von der Nabe (z = r0) zum Felgenrand (z = r1) verjüngt und leicht gewölbt; am Rand läuft sie breiter aus. */
function spoke(m: Mesher, slot: number, angle: number, r0: number, r1: number, w0: number, w1: number, y0: number, y1: number, thick: number, splay = 0) {
  // Querschnitt: Rückseite, Flanken, Fase, Sichtfläche (x: ±0,5, y: ±0,5)
  const prof: [number, number][] = [[-0.36, -0.5], [-0.5, -0.1], [-0.46, 0.28], [-0.32, 0.5], [0.32, 0.5], [0.46, 0.28], [0.5, -0.1], [0.36, -0.5]];
  const steps = 7;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = (w0 + (w1 - w0) * t) * (1 + 0.5 * Math.max(0, t - 0.82) / 0.18);
    const h = thick * (1.25 - 0.5 * t);
    const yc = y0 + (y1 - y0) * Math.pow(t, 1.6);
    const xc = splay * (1 - t) * r1;
    // jede Kante doppelt, damit die Flächen klar voneinander getrennt spiegeln
    prof.forEach((q, k) => {
      const n = prof[(k + 1) % prof.length];
      for (const [px, py] of [q, n]) pos.push(xc + px * w, yc + py * h, r0 + (r1 - r0) * t);
    });
    if (i < steps)
      for (let k = 0; k < prof.length; k++) {
        const a = i * prof.length * 2 + k * 2;
        const b = a + prof.length * 2;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  m.add(slot, g, mat([0, 0, 0], [0, angle, 0]));
}

const wheels = new Map<string, THREE.BufferGeometry>();
/** Rad mit Achse entlang +Y (Außenseite = +Y). `lugs` = Radschrauben als Zierde (an den nicht demontierbaren Rädern). */
export function wheelGeometry(style: RimStyle, detail: number, lugs: boolean, size = 0, tire: TireLook = 'stock') {
  const key = `${style}${detail}${+lugs}${size}${tire}`;
  let g = wheels.get(key);
  if (g) return g;
  const m = new Mesher(5);
  // Größere Felge, gleicher Außendurchmesser: der Reifen wird flacher.
  const R = RIM_R[style] + 0.025 * size;
  const W = WHEEL_SLOT;
  const seg = detail ? 48 : 20;
  // Reifen: Flanke mit Wulst, Lauffläche mit zwei Längsrillen
  const flank: [number, number][] = [[R, 0.096], [R + 0.005, 0.106], [R + 0.014, 0.1085], [R + 0.018, 0.1065], [0.286, 0.113], [0.289, 0.1152], [0.293, 0.1152], [0.296, 0.1125], [0.309, 0.107], [0.312, 0.1085], [0.316, 0.1055], [0.324, 0.094], [0.329, 0.076]];
  const prof: [number, number][] = [...flank.map(([r, y]): [number, number] => [r, -y]), [0.331, -0.044]];
  // Semi-Slicks: glatte Lauffläche ohne Längsrillen
  if (detail && tire !== 'semislick') prof.push([0.331, -0.038], [0.323, -0.035], [0.323, -0.027], [0.331, -0.024], [0.331, 0.024], [0.323, 0.027], [0.323, 0.035], [0.331, 0.038]);
  prof.push([0.331, 0.044], ...[...flank].reverse());
  // Drehkörper: Profil (Radius, Höhe) um die Y-Achse
  m.add(W.tire, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg));
  // Profilblöcke auf der Lauffläche: Schotter grobe Stollen, Spikes Stollen mit Metallstiften, Winter feine Lamellenblöcke
  const blocks = (n: number, rows: number[], size: [number, number, number], lift: number, stagger = true) => {
    for (let i = 0; i < n; i++)
      rows.forEach((y, k) => {
        const a = ((i + (stagger && k % 2 ? 0.5 : 0)) / n) * Math.PI * 2;
        const r = 0.331 + lift;
        m.box(W.tire, size, [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, 0]);
      });
  };
  if (tire === 'gravel') blocks(detail ? 22 : 14, [-0.026, 0.026], [0.024, 0.036, 0.055], 0.007);
  if (tire === 'spikes' || tire === 'winter') blocks(detail ? 26 : 16, [-0.03, 0, 0.03], [tire === 'spikes' ? 0.018 : 0.012, 0.024, 0.04], tire === 'spikes' ? 0.005 : 0.003);
  if (tire === 'spikes')
    for (let i = 0; i < (detail ? 26 : 16); i++)
      for (const y of [-0.03, 0.03]) {
        const a = (i / (detail ? 26 : 16)) * Math.PI * 2;
        m.sphere(W.barrel, 0.006, [Math.cos(a) * 0.3455, y, Math.sin(a) * 0.3455], 1, 4);
      }
  // Flankenmarkierung (außen): farbiger Ring, beim Driftreifen breites weißes Band
  const mark = TIRE_MARK[tire];
  if (mark) {
    const r0 = 0.272;
    m.add(W.mark, new THREE.LatheGeometry([new THREE.Vector2(r0 - mark.width / 2, 0.1165), new THREE.Vector2(r0 + mark.width / 2, 0.1165)], seg));
  }
  // Felgenbett und Felgenhorn
  m.add(W.barrel, new THREE.LatheGeometry([[R - 0.004, 0.096], [R - 0.016, 0.07], [R - 0.022, 0.0], [R - 0.016, -0.094], [R, -0.098]].map(([r, y]) => new THREE.Vector2(r, y)), seg));
  m.torus(W.rim, R - 0.003, 0.011, [0, 0.094, 0], [Math.PI / 2, 0, 0], seg);
  const rOut = R - 0.012;
  const two = Math.PI * 2;
  if (style === 'steel') {
    // Radkappe: gewölbte Scheibe mit Lüftungsschlitzen
    m.add(W.rim, new THREE.LatheGeometry([[0, 0.094], [0.05, 0.094], [0.075, 0.086], [0.15, 0.084], [rOut, 0.07]].map(([r, y]) => new THREE.Vector2(r, y)), seg));
    for (let i = 0; i < 9; i++) m.box(W.dark, [0.018, 0.006, 0.05], [Math.sin((i / 9) * two) * 0.165, 0.083, Math.cos((i / 9) * two) * 0.165], [0, (i / 9) * two, 0]);
  } else {
    const n = style === 'double5' ? 5 : style === 'multi' ? 10 : style === 'turbine' ? 7 : style === 'five' ? 5 : style === 'rally' ? 6 : 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * two + 0.31;
      if (style === 'double5') for (const k of [-1, 1]) spoke(m, W.rim, a + k * 0.115, 0.05, rOut, 0.02, 0.017, 0.07, 0.088, 0.018, k * -0.05);
      else if (style === 'multi') spoke(m, W.rim, a, 0.05, rOut, 0.022, 0.015, 0.062, 0.09, 0.018);
      else if (style === 'turbine') spoke(m, W.rim, a, 0.05, rOut, 0.05, 0.03, 0.07, 0.088, 0.016, 0.08);
      else if (style === 'five') spoke(m, W.rim, a, 0.05, rOut, 0.07, 0.04, 0.058, 0.09, 0.02);
      else if (style === 'rally') spoke(m, W.rim, a, 0.05, rOut, 0.075, 0.05, 0.05, 0.09, 0.024);
      else spoke(m, W.rim, a, 0.06, rOut, 0.007, 0.007, 0.075 - (i % 2) * 0.03, 0.085, 0.006, (i % 2 ? 1 : -1) * 0.12);
    }
    // Nabe und Nabendeckel
    m.cyl(W.rim, style === 'classic' ? 0.062 : 0.058, 0.07, 0.03, [0, 0.076, 0], undefined, 20);
    if (style === 'classic') m.sphere(W.barrel, 0.06, [0, 0.086, 0], [1, 0.35, 1], 14);
    else m.cyl(W.dark, 0.027, 0.027, 0.006, [0, 0.093, 0], undefined, 14);
    if (lugs && style !== 'classic') for (let i = 0; i < 5; i++) m.cyl(W.barrel, 0.011, 0.011, 0.014, [Math.cos((i / 5) * two) * 0.045, 0.094, Math.sin((i / 5) * two) * 0.045], undefined, 6);
  }
  // Bremsscheibe hinter den Speichen (an den nicht zerlegbaren Rädern; sonst sitzt dort die echte Bremse)
  if (lugs && style !== 'steel') {
    m.add(W.barrel, new THREE.LatheGeometry([[0.085, 0.022], [0.085, 0.03], [0.168, 0.03], [0.17, 0.026], [0.17, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), seg));
    m.cyl(W.dark, 0.084, 0.084, 0.02, [0, 0.03, 0], undefined, 18);
  }
  // Rückwand, damit man nicht durch die Felge in den Radkasten sieht
  m.cyl(W.dark, 0.1, 0.1, 0.02, [0, -0.02, 0], undefined, 14);
  g = m.build();
  wheels.set(key, g);
  return g;
}

// ---------------------------------------------------------------- Anbauteile außen

const trims = new Map<string, THREE.BufferGeometry>();
const doorTrims = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();
const ang = (z: number) => Math.atan2(z, 0.96);

function beltStrip(m: Mesher, S: Shape, slot: number, side: number, xa: number, xb: number) {
  const n = Math.max(2, Math.round((xb - xa) / 0.12));
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const x = xa + ((xb - xa) * i) / n;
    pts.push([x, S.beltY(x) + 0.028, side * (S.cabinBase(x) + 0.004)]);
  }
  m.tube(slot, pts, 0.008, 5);
}

function handle(m: Mesher, S: Shape, slot: number, side: number, x: number) {
  const y = S.beltY(x) - 0.085;
  const z = S.sideZ(x, y);
  m.rbox(SLOT.dark, [0.17, 0.045, 0.012], 0.006, [x, y, side * (z + 0.001)]);
  m.rbox(slot, [0.15, 0.024, 0.026], 0.01, [x, y + 0.004, side * (z + 0.012)]);
}

/**
 * Front und Heck des rundlichen Kleinstwagens (`mono`): runde „Froschaugen“-Scheinwerfer mit Lidern in den Haubenecken,
 * schmaler Lufteinlass mit Rundemblem, grauer Kunststoff-Stoßfänger mit „lächelndem“ Lufteinlass, hohe Rückleuchten an den Heckecken.
 */
function monoEnds(m: Mesher, S: Shape, look: CarLook, N: (n: number) => number) {
  const B = S.B;
  const yHood = S.crown(S.F.hoodX1);
  // Punkt auf der Bugfläche (dir 1) bzw. Heckfläche (-1) in Höhe y, seitlich z
  const at = (dir: 1 | -1, y: number, z: number, out = 0): V3 => [S.endX(dir, y, z) + dir * out, y, z];
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number, sy = 1) =>
    endPatch(m, slot, S, dir, z, y, r * 2, r * 2 * sy, 1, lift, N(10), N(8));

  // ---- Front ----
  const yL = yHood - 0.11;
  const zL = 0.49;
  for (const s of [-1, 1] as const) {
    const z = s * zL;
    // Große runde „Froschaugen“: graue Fassung, Klarglas, silberner Reflektor mit Birne; die Lampe steht etwas vor
    disc(1, SLOT.plastic, z, yL, 0.132, 0.006, 0.92);
    disc(1, SLOT.dark, z, yL, 0.118, 0.01, 0.92);
    disc(1, SLOT.chrome, z, yL, 0.108, 0.013, 0.92);
    disc(1, SLOT.lens, z, yL, 0.1, 0.018, 0.92);
    disc(1, SLOT.chrome, z, yL, 0.032, 0.022);
    disc(1, SLOT.glow, z, yL, 0.012, 0.026);
    // Runde Blink- und Nebelleuchte außen im Stoßfänger
    disc(1, SLOT.dark, s * 0.6, 0.47, 0.05, 0.016);
    disc(1, SLOT.amber, s * 0.6, 0.47, 0.04, 0.02);
  }
  // Markenraute mittig unter der Haubenkante in einer schmalen Mulde
  endPatch(m, SLOT.dark, S, 1, 0, yL + 0.01, 0.2, 0.05, 0.6, 0.005, N(8), 2);
  {
    const p = at(1, yL + 0.01, 0, 0.012);
    m.add(SLOT.chrome, new THREE.BoxGeometry(0.012, 0.05, 0.05), mat([p[0], p[1], 0], [Math.PI / 4, 0, 0]));
    m.add(SLOT.gloss, new THREE.BoxGeometry(0.008, 0.03, 0.03), mat([p[0] + 0.005, p[1], 0], [Math.PI / 4, 0, 0]));
  }
  // Stoßfänger aus grauem Kunststoff, der um die Ecken läuft
  const yB = 0.4;
  // Unterkante knapp über dem Wagenboden: reicht die Fläche bis auf Bodenhöhe, läuft sie unter dem Auto bis unter den Motor
  wrapPatch(m, SLOT.plastic, S, 1, 0, 2.4, yB - 0.005, 0.32, 0.2, 0.014, N(28), N(6));
  wrapPatch(m, SLOT.dark, S, 1, 0, 2.2, yB + 0.128, 0.014, 0.2, 0.016, N(24), 1);
  // „Lächeln“: breiter Lufteinlass als durchgehendes Band, zur Mitte am höchsten, an den Enden nach oben gezogen und spitz zulaufend
  {
    const n = N(40);
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1;
      const z = t * 0.53;
      const yc = yB + 0.035 + 0.055 * Math.abs(t) ** 2.4;
      const h = 0.026 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 6));
      for (const y of [yc + h, yc - h]) pos.push(S.endX(1, y, z) + 0.02, y, z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.getAttribute('normal').getX(n) < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    m.add(SLOT.dark, g);
  }
  // Kennzeichen unten in der Mitte
  endPatch(m, SLOT.plate, S, 1, 0, yB - 0.075, 0.42, 0.085, 0.1, 0.022, N(8), 2);
  // Unterfahrschutz
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.4, B.ground + 0.03, 0.04, 0.5, 0.01, N(16), 2);

  // ---- Heck ----
  const yT = 0.7;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.6, 0.96);
    // Hohe Rückleuchten an den Ecken: Rücklicht oben, Blinker, Rückfahrlicht, Bremslicht unten
    wrapPatch(m, SLOT.dark, S, -1, a, 0.36, yT, 0.42, 0.55, 0.004, N(8), N(8));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.32, yT + 0.08, 0.21, 0.55, 0.009, N(8), N(6));
    wrapPatch(m, SLOT.amber, S, -1, a, 0.3, yT - 0.06, 0.07, 0.3, 0.009, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a, 0.3, yT - 0.135, 0.065, 0.3, 0.009, N(6), 2);
    wrapPatch(m, SLOT.tailBar, S, -1, a, 0.22, yT + 0.12, 0.03, 0.4, 0.013, N(6), 2);
  }
  // Heckklappe: Kennzeichen in der Klappe zwischen den Leuchten, darüber die Griffmulde mit Raute
  endPatch(m, SLOT.dark, S, -1, 0, 0.83, 0.36, 0.035, 0.5, 0.005, N(10), 2);
  {
    const p = at(-1, 0.83, 0, 0.012);
    m.add(SLOT.chrome, new THREE.BoxGeometry(0.012, 0.04, 0.04), mat([p[0], p[1], 0], [Math.PI / 4, 0, 0]));
  }
  endPatch(m, SLOT.dark, S, -1, 0, 0.68, 0.5, 0.14, 0.3, 0.005, N(8), 3);
  endPatch(m, SLOT.plate, S, -1, 0, 0.68, 0.44, 0.1, 0.1, 0.01, N(8), 3);
  // Grauer Kunststoff-Stoßfänger hinten mit Rückstrahlern, Auspuff links unten
  wrapPatch(m, SLOT.plastic, S, -1, 0, 2.4, 0.385, 0.31, 0.2, 0.014, N(28), N(6));
  wrapPatch(m, SLOT.dark, S, -1, 0, 2.2, 0.5, 0.014, 0.2, 0.016, N(24), 1);
  for (const s of [-1, 1]) endPatch(m, SLOT.tail, S, -1, s * 0.5, 0.42, 0.12, 0.028, 0.4, 0.018, 3, 2);
  const zp = -0.42;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.026, 0.026, 0.12, 14, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), mat([xp - 0.02, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
}

/**
 * Front und Heck der kantigen Stufenheck-Limousine (`box`): dunkles Frontband mit vier runden Scheinwerfern und schmaler
 * Doppelniere, schwarze Stoßfänger mit Chromleiste, waagerechte Rückleuchten mit Rippen, Kennzeichen in der Heckblende.
 */
function boxEnds(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(10), N(8));
  // ---- Front ----
  const yL = 0.71;
  endPatch(m, SLOT.gloss, S, 1, 0, yL, 1.36, 0.15, 0.12, 0.004, N(16), N(4));
  for (const s of [-1, 1] as const) {
    for (const [z, r] of [[0.555, 0.076], [0.38, 0.07]] as const) {
      disc(1, SLOT.chrome, s * z, yL, r, 0.008);
      disc(1, SLOT.lens, s * z, yL, r - 0.012, 0.012);
      disc(1, SLOT.chrome, s * z, yL, 0.022, 0.015);
      disc(1, SLOT.glow, s * z, yL, 0.009, 0.018);
    }
    // Doppelniere: Chromrahmen, schwarze Füllung, senkrechte Stäbe
    const zk = s * 0.075;
    endPatch(m, SLOT.chrome, S, 1, zk, yL + 0.008, 0.115, 0.165, 0.55, 0.012, N(6), N(8));
    endPatch(m, SLOT.gloss, S, 1, zk, yL + 0.008, 0.088, 0.135, 0.55, 0.016, N(6), N(8));
    for (const o of [-0.024, 0, 0.024]) endPatch(m, SLOT.chrome, S, 1, zk + o, yL + 0.008, 0.006, 0.12, 0, 0.019, 1, 3);
    // Blinker im Stoßfänger, Nebelscheinwerfer im Spoiler
    wrapPatch(m, SLOT.amber, S, 1, Math.atan2(s * 0.62, 0.96), 0.13, 0.47, 0.05, 0.3, 0.02, 4, 2);
    disc(1, SLOT.lens, s * 0.48, 0.33, 0.035, 0.016);
  }
  // Schwarzer Stoßfänger mit Chromleiste, Kennzeichen, Frontspoiler
  wrapPatch(m, SLOT.dark, S, 1, 0, 2.0, 0.46, 0.13, 0.15, 0.014, N(24), N(4));
  wrapPatch(m, SLOT.chrome, S, 1, 0, 1.96, 0.5, 0.016, 0.1, 0.022, N(24), 1);
  endPatch(m, SLOT.plate, S, 1, 0, 0.43, 0.48, 0.1, 0.06, 0.024, N(8), 2);
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.6, 0.33, 0.12, 0.2, 0.008, N(18), N(3));
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.4, B.ground + 0.03, 0.04, 0.5, 0.014, N(16), 2);

  // ---- Heck ----
  const yT = 0.8;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.58, 0.96);
    // Rückleuchte: rotes Rücklicht oben (gerippt), unten Blinker und Rückfahrlicht
    wrapPatch(m, SLOT.dark, S, -1, a, 0.56, yT, 0.17, 0.1, 0.004, N(10), N(4));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.53, yT + 0.035, 0.08, 0.1, 0.009, N(10), N(3));
    for (const o of [-0.02, 0, 0.02]) wrapPatch(m, SLOT.tailBar, S, -1, a, 0.5, yT + 0.035 + o, 0.004, 0, 0.012, N(8), 1);
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.12, 0.26, yT - 0.045, 0.06, 0.1, 0.009, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.14, 0.22, yT - 0.045, 0.06, 0.1, 0.009, N(6), 2);
  }
  // Heckblende mit Kennzeichen zwischen den Leuchten
  endPatch(m, SLOT.gloss, S, -1, 0, yT - 0.01, 0.6, 0.15, 0.05, 0.004, N(8), N(3));
  endPatch(m, SLOT.plate, S, -1, 0, yT - 0.01, 0.48, 0.1, 0.06, 0.009, N(8), 2);
  // Stoßfänger hinten schwarz mit Chromleiste, Auspuff links
  wrapPatch(m, SLOT.dark, S, -1, 0, 2.0, 0.5, 0.13, 0.15, 0.014, N(24), N(4));
  wrapPatch(m, SLOT.chrome, S, -1, 0, 1.96, 0.54, 0.016, 0.1, 0.022, N(24), 1);
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.4, B.ground + 0.1, 0.1, 0.4, 0.006, N(16), 2);
  const zp = -0.46;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 14, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12), mat([xp - 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  // ---- Flanken: schwarze Schutzleiste in Stoßfängerhöhe zwischen den Radläufen
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.05;
    const xb = WHEEL_X - ARCH_R - 0.05;
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, 0.5, xb - xa, 0.04, 0, 0.012, N(14), 2);
    sidePatch(m, SLOT.chrome, S, s, (xa + xb) / 2, 0.508, xb - xa, 0.006, 0, 0.016, N(14), 1);
  }
}

/**
 * Rundscheinwerfer, bündig in die Kotflügelspitze eingelassen: Fassung (Chrom oder schwarz), Klarglas mit Riffelung,
 * Reflektor und Birne; `led` = Projektor mit vier Lichtpunkten.
 */
function flushLamp(m: Mesher, S: Shape, N: (n: number) => number, rim: number, y: number, z: number, r: number, led = false) {
  const a = Math.atan2(z, 0.96);
  const spot = (slot: number, du: number, dv: number, rr: number, lift: number) => discPatch(m, slot, S, a, y, 0.5, rr, lift, du, dv, N(14), N(12));
  spot(rim, 0, 0, r, 0.005);
  spot(SLOT.lens, 0, 0, r * 0.87, 0.009);
  spot(SLOT.chrome, 0, 0, r * 0.42, 0.012);
  spot(SLOT.gloss, 0, 0, r * 0.34, 0.015);
  if (led) for (const p of [-1, 1]) for (const q of [-1, 1]) spot(SLOT.glow, p * r * 0.52, q * r * 0.52, r * 0.1, 0.014);
  else spot(SLOT.glow, 0, 0, r * 0.1, 0.018);
}

/**
 * Front und Heck des runden Heckmotor-Coupés (`tub`): runde Scheinwerfer vorn auf den Kotflügeln, kleine Hupengitter,
 * schlanke Stoßstangen mit Chromleiste und Hörnern, Haubengriff mit Wappen, kleine runde Rückleuchten, Doppelauspuff.
 */
function tubEnds(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number, sy = 1) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2 * sy, 1, lift, N(10), N(8));
  // ---- Front ----
  const yL = 0.575;
  for (const s of [-1, 1] as const) {
    const z = s * 0.54;
    flushLamp(m, S, N, SLOT.chrome, yL, z, 0.083);
    // Hupengitter und Blinker darunter
    endPatch(m, SLOT.chrome, S, 1, s * 0.36, 0.5, 0.09, 0.05, 0.9, 0.006, 6, 4);
    for (const o of [-0.012, 0, 0.012]) endPatch(m, SLOT.dark, S, 1, s * 0.36, 0.5 + o, 0.075, 0.004, 0, 0.009, 4, 1);
    disc(1, SLOT.amber, s * 0.58, 0.45, 0.026, 0.008);
  }
  // Haubengriff mit Wappen, Zierleiste auf der Fronthaube
  endPatch(m, SLOT.chrome, S, 1, 0, 0.6, 0.11, 0.025, 0.6, 0.008, 5, 2);
  endPatch(m, SLOT.amber, S, 1, 0, 0.55, 0.035, 0.04, 0.6, 0.008, 3, 3);
  // Stoßstange: schlanker Stahlbügel in Wagenfarbe mit Chromleiste, zwei Hörner, Kennzeichen darunter
  wrapPatch(m, SLOT.solid, S, 1, 0, 2.0, 0.36, 0.07, 0.4, 0.016, N(24), N(3));
  wrapPatch(m, SLOT.chrome, S, 1, 0, 1.96, 0.385, 0.012, 0.1, 0.022, N(24), 1);
  for (const s of [-1, 1]) m.rbox(SLOT.chrome, [0.05, 0.13, 0.045], 0.02, [S.endX(1, 0.38, s * 0.24) + 0.04, 0.4, s * 0.24]);
  endPatch(m, SLOT.plate, S, 1, 0, 0.29, 0.36, 0.08, 0.06, 0.012, N(8), 2);
  // ---- Heck ----
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    // Zwei kleine runde Leuchten übereinander (Rücklicht und Blinker)
    wrapPatch(m, SLOT.chrome, S, -1, a, 0.11, 0.66, 0.1, 1, 0.005, N(8), N(8));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.09, 0.66, 0.082, 1, 0.01, N(8), N(8));
    wrapPatch(m, SLOT.chrome, S, -1, a, 0.08, 0.56, 0.07, 1, 0.005, N(8), N(8));
    wrapPatch(m, SLOT.amber, S, -1, a, 0.062, 0.56, 0.055, 1, 0.01, N(8), N(8));
  }
  endPatch(m, SLOT.plate, S, -1, 0, 0.5, 0.34, 0.08, 0.06, 0.008, N(8), 2);
  endPatch(m, SLOT.chrome, S, -1, 0, 0.57, 0.06, 0.03, 0.5, 0.01, 4, 2);
  wrapPatch(m, SLOT.solid, S, -1, 0, 2.0, 0.36, 0.07, 0.4, 0.016, N(24), N(3));
  wrapPatch(m, SLOT.chrome, S, -1, 0, 1.96, 0.385, 0.012, 0.1, 0.022, N(24), 1);
  for (const s of [-1, 1]) {
    m.rbox(SLOT.chrome, [0.05, 0.13, 0.045], 0.02, [S.endX(-1, 0.38, s * 0.24) - 0.04, 0.4, s * 0.24]);
    // Endrohr unter dem Horn
    const xp = S.endX(-1, B.ground + 0.08, s * 0.24);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.025, 0.025, 0.12, 14, 1, true), mat([xp + 0.03, B.ground + 0.05, s * 0.24], [0, 0, Math.PI / 2]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.021, 0.021, 0.01, 12), mat([xp - 0.025, B.ground + 0.05, s * 0.24], [0, 0, Math.PI / 2]));
  }
  // Fuge der Fronthaube (Kofferraum vorn): dunkle Linie rundherum
  const fx0 = S.F.cabinX1 + 0.08;
  const fx1 = B.nose - 0.18;
  const fw = 0.42;
  for (const z of [-fw, fw]) topPatchLine(m, S, (fx0 + fx1) / 2, z, fx1 - fx0, 0.006);
  topPatchLine(m, S, fx0, 0, 0.006, fw * 2);
}

/**
 * Front und Heck des Heckmotor-Sportcoupés (`nine`): aufrechte ovale Scheinwerfer in den Kotflügelspitzen, glatter Stoßfänger
 * in Wagenfarbe mit schwarzem Einlass, Blinkern und Nebelscheinwerfern; hinten durchgehendes rotes Leuchtenband, Stoßfänger mit Kennzeichen.
 */
function nineEnds(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number, sy = 1) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2 * sy, 1, lift, N(10), N(8));
  // ---- Front ----
  const yL = 0.6;
  for (const s of [-1, 1] as const) {
    const z = s * 0.55;
    flushLamp(m, S, N, SLOT.gloss, yL, z, 0.083);
    // Blinker und Nebelscheinwerfer im Stoßfänger
    wrapPatch(m, SLOT.amber, S, 1, Math.atan2(s * 0.5, 0.96), 0.2, 0.47, 0.045, 0.4, 0.01, N(6), 2);
    disc(1, SLOT.gloss, s * 0.52, 0.37, 0.045, 0.008);
    disc(1, SLOT.lens, s * 0.52, 0.37, 0.035, 0.012);
  }
  // Fronthaube: Fuge und Haubenemblem
  endPatch(m, SLOT.amber, S, 1, 0, 0.6, 0.04, 0.045, 0.6, 0.008, 3, 3);
  // Stoßfänger: schwarze Gummileiste, Lufteinlass, Kennzeichen, Spoilerlippe
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.9, 0.5, 0.025, 0.2, 0.012, N(24), 1);
  endPatch(m, SLOT.dark, S, 1, 0, 0.33, 0.62, 0.07, 0.4, 0.008, N(12), N(3));
  endPatch(m, SLOT.plate, S, 1, 0, 0.43, 0.46, 0.09, 0.06, 0.012, N(8), 2);
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.5, B.ground + 0.04, 0.04, 0.4, 0.012, N(16), 2);
  // ---- Heck: durchgehendes Leuchtenband ----
  const yT = 0.66;
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.75, yT, 0.13, 0.15, 0.004, N(24), N(4));
  wrapPatch(m, SLOT.tail, S, -1, 0, 1.7, yT, 0.1, 0.15, 0.009, N(24), N(3));
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    wrapPatch(m, SLOT.tailBar, S, -1, a, 0.32, yT + 0.025, 0.035, 0.2, 0.013, N(6), 2);
    wrapPatch(m, SLOT.amber, S, -1, a, 0.3, yT - 0.03, 0.03, 0.2, 0.013, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, Math.atan2(s * 0.3, 0.96), 0.12, yT - 0.03, 0.03, 0.2, 0.013, 3, 2);
  }
  // Stoßfänger hinten mit Gummileiste, Kennzeichen, Endrohr links
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.9, 0.5, 0.025, 0.2, 0.012, N(24), 1);
  endPatch(m, SLOT.dark, S, -1, 0, 0.41, 0.5, 0.13, 0.25, 0.006, N(8), 3);
  endPatch(m, SLOT.plate, S, -1, 0, 0.41, 0.44, 0.095, 0.06, 0.01, N(8), 2);
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.5, B.ground + 0.06, 0.08, 0.4, 0.008, N(16), 2);
  const zp = -0.42;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.035, 0.035, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2], [1, 1, 1.5]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), mat([xp - 0.025, B.ground + 0.07, zp], [0, 0, Math.PI / 2], [1, 1, 1.5]));
  // Fuge der Fronthaube
  const fx0 = S.F.cabinX1 + 0.08;
  const fx1 = B.nose - 0.22;
  for (const z of [-0.44, 0.44]) topPatchLine(m, S, (fx0 + fx1) / 2, z, fx1 - fx0, 0.006);
  topPatchLine(m, S, fx0, 0, 0.006, 0.88);
}

/**
 * Front und Heck des aktuellen Heckmotor-Sportcoupés (`nine2`): aufrechte LED-Scheinwerfer mit vier Tagfahrlicht-Punkten,
 * große seitliche Lufteinlässe, schmales durchgehendes LED-Leuchtenband, Diffusor und zwei ovale Endrohre.
 */
function nine2Ends(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  // ---- Front ----
  const yL = 0.595;
  for (const s of [-1, 1] as const) {
    const z = s * 0.6;
    flushLamp(m, S, N, SLOT.gloss, yL, z, 0.086, true);
    // Große seitliche Lufteinlässe mit Lamellen, Blinker als schmaler Streifen darüber
    wrapPatch(m, SLOT.gloss, S, 1, Math.atan2(s * 0.52, 0.96), 0.36, 0.37, 0.15, 0.4, 0.008, N(8), N(4));
    for (const o of [-0.035, 0, 0.035]) wrapPatch(m, SLOT.dark, S, 1, Math.atan2(s * 0.52, 0.96), 0.32, 0.37 + o, 0.008, 0, 0.012, N(6), 1);
    wrapPatch(m, SLOT.glow, S, 1, Math.atan2(s * 0.52, 0.96), 0.3, 0.47, 0.012, 0.6, 0.012, N(6), 1);
  }
  // Schmaler mittlerer Einlass, Haubenemblem, Kennzeichen
  endPatch(m, SLOT.gloss, S, 1, 0, 0.34, 0.42, 0.06, 0.5, 0.008, N(10), 2);
  endPatch(m, SLOT.amber, S, 1, 0, 0.6, 0.04, 0.045, 0.6, 0.008, 3, 3);
  endPatch(m, SLOT.plate, S, 1, 0, 0.45, 0.46, 0.09, 0.06, 0.012, N(8), 2);
  wrapPatch(m, SLOT.gloss, S, 1, 0, 1.6, B.ground + 0.04, 0.05, 0.4, 0.012, N(16), 2);
  // ---- Heck: schmales LED-Band über die ganze Breite, Leuchten an den Ecken ----
  const yT = 0.74;
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.85, yT, 0.05, 0.3, 0.004, N(28), N(3));
  wrapPatch(m, SLOT.tailBar, S, -1, 0, 1.8, yT + 0.008, 0.012, 0.3, 0.012, N(28), 1);
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.72, 0.96);
    wrapPatch(m, SLOT.tail, S, -1, a, 0.26, yT - 0.03, 0.075, 0.4, 0.009, N(6), N(3));
    wrapPatch(m, SLOT.tailBar, S, -1, a, 0.22, yT - 0.045, 0.01, 0.4, 0.014, N(6), 1);
  }
  // Stoßfänger: Kennzeichen, schwarzer Diffusor, zwei ovale Endrohre
  endPatch(m, SLOT.plate, S, -1, 0, 0.5, 0.44, 0.095, 0.06, 0.01, N(8), 2);
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.6, B.ground + 0.1, 0.13, 0.4, 0.008, N(16), 3);
  for (const s of [-1, 1]) {
    const zp = s * 0.36;
    const xp = S.endX(-1, B.ground + 0.1, zp);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.042, 0.042, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.1, zp], [0, 0, Math.PI / 2], [1, 1, 1.7]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.037, 0.037, 0.01, 12), mat([xp - 0.025, B.ground + 0.1, zp], [0, 0, Math.PI / 2], [1, 1, 1.7]));
  }
  // Fuge der Fronthaube
  const fx0 = S.F.cabinX1 + 0.08;
  const fx1 = B.nose - 0.24;
  for (const z of [-0.46, 0.46]) topPatchLine(m, S, (fx0 + fx1) / 2, z, fx1 - fx0, 0.006);
  topPatchLine(m, S, fx0, 0, 0.006, 0.92);
}

/**
 * Front und Heck des runden Designer-Coupés (`tt`): ovaler Grill mit Chromrahmen und Querstreben, schmale Scheinwerfer mit je
 * zwei runden Projektoren, große untere Einlässe mit Nebelscheinwerfern; hinten waagerechte ovale Leuchten, Abrisslippe,
 * zwei Endrohre, runder Alu-Tankdeckel rechts hinten.
 */
function ttEnds(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number, sy = 1) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2 * sy, 1, lift, N(10), N(8));
  // ---- Front ----
  const yL = 0.67;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.56, 0.96);
    wrapPatch(m, SLOT.gloss, S, 1, a, 0.5, yL, 0.11, 0.85, 0.004, N(12), N(5));
    wrapPatch(m, SLOT.lens, S, 1, a, 0.46, yL, 0.088, 0.85, 0.008, N(12), N(5));
    for (const k of [-1, 1]) {
      const ak = a + k * 0.09;
      wrapPatch(m, SLOT.chrome, S, 1, ak, 0.085, yL, 0.07, 1, 0.011, N(8), N(8));
      wrapPatch(m, SLOT.glow, S, 1, ak, 0.04, yL, 0.033, 1, 0.014, N(6), N(6));
    }
    wrapPatch(m, SLOT.amber, S, 1, a + s * 0.2, 0.06, yL - 0.01, 0.05, 0.6, 0.012, 3, 3);
    // Seitliche Einlässe mit runden Nebelscheinwerfern
    wrapPatch(m, SLOT.gloss, S, 1, Math.atan2(s * 0.52, 0.96), 0.26, 0.4, 0.11, 0.7, 0.006, N(8), N(4));
    disc(1, SLOT.lens, s * 0.52, 0.4, 0.035, 0.012);
  }
  // Ovaler Grill: Chromrahmen, schwarz, Querstreben, rundes Emblem
  // Breiter Trapezgrill: Chromrahmen, schwarz, Querstreben, rundes Emblem
  {
    const n = N(10);
    for (let i = 0; i < n; i++) {
      const v = (i + 0.5) / n;
      const y = 0.42 + v * 0.26;
      const w = 0.6 - v * 0.12;
      endPatch(m, SLOT.chrome, S, 1, 0, y, w + 0.035, 0.26 / n + 0.002, 0.2, 0.006, N(12), 1);
      endPatch(m, SLOT.gloss, S, 1, 0, y, w, 0.26 / n + 0.002, 0.2, 0.01, N(12), 1);
    }
    for (const o of [0.47, 0.53, 0.59, 0.65]) endPatch(m, SLOT.chrome, S, 1, 0, o, 0.58 - (o - 0.42) * 0.46, 0.006, 0, 0.013, N(10), 1);
  }
  ringsEmblem(m, S, N, 1, 0.6);
  // Unterer Einlass, Kennzeichen, Spoilerlippe
  endPatch(m, SLOT.plate, S, 1, 0, 0.46, 0.44, 0.09, 0.06, 0.02, N(8), 2);
  wrapPatch(m, SLOT.gloss, S, 1, 0, 1.6, B.ground + 0.04, 0.05, 0.4, 0.012, N(16), 2);
  // ---- Heck ----
  const yT = 0.8;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    wrapPatch(m, SLOT.dark, S, -1, a, 0.5, yT, 0.12, 0.85, 0.004, N(12), N(5));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.47, yT, 0.1, 0.85, 0.009, N(12), N(5));
    wrapPatch(m, SLOT.tailBar, S, -1, a + s * 0.06, 0.2, yT + 0.015, 0.03, 0.8, 0.013, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.13, 0.1, yT - 0.025, 0.035, 0.8, 0.013, 4, 2);
  }
  // Heckklappe: Abrisslippe, Emblem, Kennzeichen im Stoßfänger, Diffusor, zwei Endrohre
  const xl = B.tail + B.tailLen * 0.4;
  m.rbox(SLOT.solid, [0.12, 0.025, B.width * 1.3], 0.012, [xl, S.crown(xl) + 0.012, 0], [0, 0, 0.25]);
  ringsEmblem(m, S, N, -1, 0.8);
  endPatch(m, SLOT.dark, S, -1, 0, 0.55, 0.5, 0.13, 0.25, 0.006, N(8), 3);
  endPatch(m, SLOT.plate, S, -1, 0, 0.55, 0.44, 0.095, 0.06, 0.01, N(8), 2);
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.6, B.ground + 0.1, 0.11, 0.4, 0.008, N(16), 3);
  for (const s of [-1, 1]) {
    const zp = s * 0.38;
    const xp = S.endX(-1, B.ground + 0.1, zp);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.034, 0.034, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.1, zp], [0, 0, Math.PI / 2]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), mat([xp - 0.025, B.ground + 0.1, zp], [0, 0, Math.PI / 2]));
  }
  // Runder Alu-Tankdeckel rechts hinten mit Schrauben
  const xf = B.rearAxle + 0.05;
  const yf = 0.86;
  const zf = S.sideZ(xf, yf) + 0.006;
  m.cyl(SLOT.chrome, 0.06, 0.06, 0.012, [xf, yf, zf], [Math.PI / 2, 0, 0], N(20));
  for (let i = 0; i < 6; i++) m.cyl(SLOT.dark, 0.006, 0.006, 0.006, [xf + Math.cos((i / 6) * 6.283) * 0.045, yf + Math.sin((i / 6) * 6.283) * 0.045, zf + 0.007], [Math.PI / 2, 0, 0], 6);
}

/** Band an der Flanke (`side` 1 = +z) zwischen den Höhen lo(x) und hi(x), als ein zusammenhängendes Netz mit glatten Kanten. */
function sideBand(m: Mesher, S: Shape, slot: number, side: 1 | -1, x0: number, x1: number, lo: (x: number) => number, hi: (x: number) => number, lift: number, nx: number, ny: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx;
    const a = lo(x);
    const b = hi(x);
    for (let j = 0; j <= ny; j++) {
      const y = a + ((b - a) * j) / ny;
      pos.push(x, y, side * (S.sideZ(x, y) + lift));
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const k = i * (ny + 1) + j;
      if (side > 0) idx.push(k, k + ny + 1, k + 1, k + 1, k + ny + 1, k + ny + 2);
      else idx.push(k, k + 1, k + ny + 1, k + 1, k + ny + 2, k + ny + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  m.add(slot, g);
}

/**
 * Front und Heck der Mittelklasse-Limousine der 90er (`b5`): Klarglas-Scheinwerfer mit zwei runden Reflektoren, die nach innen
 * schmaler werden, Grill mit Chromrahmen und Querstreben, Stoßfänger in Wagenfarbe mit schwarzer Leiste; hinten breite Leuchten
 * bis in die Flanke, Kennzeichen in der Kofferraumklappe mit Chromleiste darüber.
 */
function b5Ends(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(10), N(8));
  // ---- Front ----
  const yL = 0.67;
  for (const s of [-1, 1] as const) {
    // Scheinwerfer: außen hoch, innen schmal (zwei übereinandergelegte Flächen ergeben die Keilform)
    const a = Math.atan2(s * 0.56, 0.96);
    wrapPatch(m, SLOT.gloss, S, 1, a, 0.5, yL, 0.13, 0.35, 0.004, N(12), N(5));
    wrapPatch(m, SLOT.lens, S, 1, a + s * 0.04, 0.42, yL + 0.005, 0.11, 0.35, 0.008, N(12), N(5));
    wrapPatch(m, SLOT.lens, S, 1, a - s * 0.17, 0.12, yL + 0.02, 0.07, 0.35, 0.008, N(5), N(4));
    for (const k of [-1, 1]) {
      const ak = a + s * 0.02 + k * 0.08;
      wrapPatch(m, SLOT.chrome, S, 1, ak, 0.11, yL + 0.003, 0.085, 1, 0.011, N(8), N(8));
      wrapPatch(m, SLOT.glow, S, 1, ak, 0.035, yL + 0.003, 0.028, 1, 0.014, N(6), N(6));
    }
    // Blinker außen im Scheinwerfer (Klarglas mit gelbem Kern)
    wrapPatch(m, SLOT.amber, S, 1, a + s * 0.22, 0.05, yL - 0.01, 0.06, 0.5, 0.012, 3, 3);
    // Nebelscheinwerfer im Stoßfänger
    disc(1, SLOT.gloss, s * 0.52, 0.4, 0.045, 0.006);
    disc(1, SLOT.lens, s * 0.52, 0.4, 0.035, 0.01);
  }
  // Grill: Chromrahmen, schwarz, Querstreben, Ringe
  endPatch(m, SLOT.chrome, S, 1, 0, 0.66, 0.46, 0.15, 0.35, 0.006, N(12), N(5));
  endPatch(m, SLOT.gloss, S, 1, 0, 0.66, 0.42, 0.12, 0.35, 0.01, N(12), N(5));
  for (const o of [-0.04, -0.013, 0.013, 0.04]) endPatch(m, SLOT.chrome, S, 1, 0, 0.66 + o, 0.4, 0.005, 0, 0.013, N(10), 1);
  ringsEmblem(m, S, N, 1, 0.66, 0.03);
  // Stoßfänger in Wagenfarbe: schwarze Leiste, Kennzeichen, unterer Einlass
  wrapPatch(m, SLOT.dark, S, 1, 0, 2.0, 0.52, 0.04, 0.2, 0.012, N(24), 1);
  endPatch(m, SLOT.plate, S, 1, 0, 0.44, 0.48, 0.1, 0.06, 0.012, N(8), 2);
  endPatch(m, SLOT.gloss, S, 1, 0, 0.33, 0.6, 0.06, 0.5, 0.006, N(12), 2);
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.6, B.ground + 0.04, 0.04, 0.4, 0.01, N(16), 2);
  // ---- Heck ----
  const yT = 0.84;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.66, 0.96);
    wrapPatch(m, SLOT.dark, S, -1, a, 0.6, yT, 0.15, 0.25, 0.004, N(12), N(5));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.56, yT + 0.02, 0.09, 0.25, 0.009, N(12), N(4));
    wrapPatch(m, SLOT.tailBar, S, -1, a, 0.5, yT + 0.03, 0.025, 0.3, 0.013, N(10), 2);
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.1, 0.24, yT - 0.045, 0.035, 0.2, 0.012, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.13, 0.18, yT - 0.045, 0.035, 0.2, 0.012, N(6), 2);
  }
  // Kofferraumklappe: Chromleiste, Ringe, Kennzeichenmulde
  endPatch(m, SLOT.chrome, S, -1, 0, yT + 0.06, 0.62, 0.012, 0.3, 0.008, N(10), 1);
  ringsEmblem(m, S, N, -1, yT + 0.1, 0.024);
  endPatch(m, SLOT.dark, S, -1, 0, yT - 0.02, 0.5, 0.13, 0.25, 0.005, N(8), 3);
  endPatch(m, SLOT.plate, S, -1, 0, yT - 0.02, 0.44, 0.095, 0.06, 0.01, N(8), 2);
  // Stoßfänger hinten mit schwarzer Leiste, Endrohr links
  wrapPatch(m, SLOT.dark, S, -1, 0, 2.0, 0.55, 0.04, 0.2, 0.012, N(24), 1);
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.5, B.ground + 0.08, 0.06, 0.4, 0.006, N(16), 2);
  const zp = -0.44;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.034, 0.034, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2], [1, 1, 1.3]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), mat([xp - 0.025, B.ground + 0.07, zp], [0, 0, Math.PI / 2], [1, 1, 1.3]));
  // Flanken: schwarze Schutzleiste in Stoßfängerhöhe
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.06;
    const xb = WHEEL_X - ARCH_R - 0.06;
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, 0.54, xb - xa, 0.035, 0, 0.01, N(14), 2);
  }
}

/** Rundes Markenemblem: Chromring, schwarzer Rand, Innenfläche in vier Feldern abwechselnd hell und blau. */
function roundel(m: Mesher, S: Shape, N: (n: number) => number, dir: 1 | -1, y: number, r: number, z = 0) {
  const x = S.endX(dir, y, z) + dir * 0.012;
  const face = (slot: number, rr: number, dx: number, t0 = 0, len = Math.PI * 2) =>
    m.add(slot, new THREE.CircleGeometry(rr, N(24), t0, len), mat([x + dir * dx, y, z], [0, (dir * Math.PI) / 2, 0]));
  face(SLOT.chrome, r, 0);
  face(SLOT.gloss, r * 0.86, 0.002);
  for (let k = 0; k < 4; k++) face(k % 2 ? SLOT.blue : SLOT.plate, r * 0.62, 0.004, (k * Math.PI) / 2, Math.PI / 2);
}

/**
 * Sportliche Oberklasse-Limousine (`e34`): vier runde Scheinwerfer paarweise unter Klarglas in schwarzen Gehäusen, schmale hohe Doppelniere
 * mit Chromrahmen, rundes Emblem auf der Haubenspitze, Stoßfänger in Wagenfarbe mit Lippe und Nebelscheinwerfern; hinten breite
 * gerippte Rückleuchten bis in die Flanke, Kennzeichen in der Kofferraumklappe, zwei Endrohre links.
 */
function e34Ends(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(12), N(10));
  // ---- Front ----
  // Schwarzes Band über die ganze Breite: außen Blinker, je ein großer und ein kleinerer Rundscheinwerfer,
  // zwischen innerem Scheinwerfer und Niere waagerechte Lamellen, in der Mitte die breite flache Doppelniere.
  const yL = 0.66;
  wrapPatch(m, SLOT.gloss, S, 1, 0, 1.58, yL, 0.15, 0.25, 0.005, N(28), N(5));
  for (const s of [-1, 1] as const) {
    // Blinker außen, um die Ecke gezogen
    wrapPatch(m, SLOT.amber, S, 1, Math.atan2(s * 0.7, 0.9), 0.075, yL, 0.12, 0.4, 0.009, N(6), N(4));
    for (const [z, r] of [[0.52, 0.068], [0.355, 0.058]] as const) {
      disc(1, SLOT.chrome, s * z, yL, r, 0.01);
      disc(1, SLOT.lens, s * z, yL, r - 0.011, 0.013);
      disc(1, SLOT.chrome, s * z, yL, 0.02, 0.016);
      disc(1, SLOT.glow, s * z, yL, 0.008, 0.019);
    }
    // Lamellen zwischen Scheinwerfer und Niere
    for (const o of [-0.04, -0.013, 0.013, 0.04]) endPatch(m, SLOT.chrome, S, 1, s * 0.205, yL + o, 0.15, 0.006, 0, 0.012, N(6), 1);
    // Nebelscheinwerfer im Stoßfänger
    disc(1, SLOT.gloss, s * 0.5, 0.39, 0.042, 0.008);
    disc(1, SLOT.lens, s * 0.5, 0.39, 0.032, 0.012);
  }
  // Doppelniere: breit und flach, Chromrahmen, senkrechte Stäbe
  for (const s of [-1, 1] as const) {
    const zk = s * 0.068;
    endPatch(m, SLOT.chrome, S, 1, zk, yL + 0.004, 0.122, 0.138, 0.55, 0.012, N(6), N(8));
    endPatch(m, SLOT.gloss, S, 1, zk, yL + 0.004, 0.098, 0.112, 0.55, 0.016, N(6), N(8));
    for (const o of [-0.033, -0.011, 0.011, 0.033]) endPatch(m, SLOT.chrome, S, 1, zk + o, yL + 0.004, 0.005, 0.1, 0, 0.019, 1, 3);
  }
  roundel(m, S, N, 1, yL + 0.13, 0.034);
  // Unten silbergrau abgesetzt: Stoßfängerunterteil vorn und hinten, Schweller
  wrapPatch(m, SLOT.lens, S, 1, 0, 2.2, B.ground + 0.09, 0.13, 0.25, 0.009, N(26), N(3));
  wrapPatch(m, SLOT.lens, S, -1, 0, 2.2, B.ground + 0.1, 0.15, 0.25, 0.009, N(26), N(3));
  for (const s of [-1, 1] as const) sideBand(m, S, SLOT.lens, s, B.rearAxle + ARCH_R + 0.04, WHEEL_X - ARCH_R - 0.04, (x) => S.bottom(x) + 0.02, (x) => S.bottom(x) + 0.12, 0.008, N(40), 2);
  // Stoßfänger in Wagenfarbe: schwarze Leiste, Kennzeichen, mittlerer Lufteinlass, schwarze Spoilerlippe
  wrapPatch(m, SLOT.dark, S, 1, 0, 2.0, 0.5, 0.04, 0.2, 0.012, N(24), 1);
  endPatch(m, SLOT.plate, S, 1, 0, 0.44, 0.48, 0.1, 0.06, 0.014, N(8), 2);
  endPatch(m, SLOT.gloss, S, 1, 0, 0.33, 0.62, 0.07, 0.5, 0.006, N(12), 2);
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.7, B.ground + 0.04, 0.05, 0.4, 0.012, N(16), 2);

  // ---- Heck ----
  const yT = 0.83;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    // Breite Rückleuchte bis in die Flanke: dunkler Rahmen, rotes Rücklicht mit Rippen, darunter Blinker und Rückfahrlicht
    wrapPatch(m, SLOT.dark, S, -1, a, 0.66, yT, 0.17, 0.2, 0.004, N(12), N(5));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.62, yT + 0.03, 0.08, 0.2, 0.009, N(12), N(4));
    for (const o of [-0.022, 0, 0.022]) wrapPatch(m, SLOT.tailBar, S, -1, a, 0.58, yT + 0.03 + o, 0.004, 0, 0.012, N(10), 1);
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.12, 0.26, yT - 0.045, 0.04, 0.2, 0.011, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.14, 0.2, yT - 0.045, 0.04, 0.2, 0.011, N(6), 2);
  }
  // Kofferraumklappe: Emblem, Kennzeichenmulde mit Leuchtenblende
  roundel(m, S, N, -1, yT + 0.1, 0.028);
  endPatch(m, SLOT.gloss, S, -1, 0, yT - 0.01, 0.56, 0.15, 0.08, 0.004, N(8), N(3));
  endPatch(m, SLOT.plate, S, -1, 0, yT - 0.01, 0.46, 0.1, 0.06, 0.009, N(8), 2);
  // Stoßfänger hinten in Wagenfarbe mit schwarzer Leiste, zwei Endrohre links
  wrapPatch(m, SLOT.dark, S, -1, 0, 2.0, 0.53, 0.04, 0.2, 0.012, N(24), 1);
  wrapPatch(m, SLOT.dark, S, -1, 0, 1.6, B.ground + 0.08, 0.07, 0.4, 0.006, N(16), 2);
  for (const zp of [-0.38, -0.47]) {
    const xp = S.endX(-1, B.ground + 0.08, zp);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12), mat([xp - 0.025, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  }
  // Flanken: schwarze Schutzleiste in Stoßfängerhöhe
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.06;
    const xb = WHEEL_X - ARCH_R - 0.06;
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, 0.52, xb - xa, 0.03, 0, 0.01, N(14), 2);
  }
}

/** Rundes Emblem mit V über W (Chromring, dunkle Fläche, zwei Chromwinkel). */
function vwEmblem(m: Mesher, S: Shape, N: (n: number) => number, dir: 1 | -1, y: number, r: number) {
  const x = S.endX(dir, y, 0) + dir * 0.012;
  const ry: V3 = [0, (dir * Math.PI) / 2, 0];
  m.add(SLOT.chrome, new THREE.TorusGeometry(r, r * 0.12, 6, N(22)), mat([x, y, 0], ry));
  m.add(SLOT.gloss, new THREE.CircleGeometry(r * 0.9, N(22)), mat([x - dir * 0.002, y, 0], ry));
  for (const [dy, h, sp] of [[0.3, 0.55, 0.32], [-0.25, 0.5, 0.42]] as const) {
    for (const s of [-1, 1]) m.box(SLOT.chrome, [0.006, r * h, r * 0.12], [x + dir * 0.003, y + r * dy, s * r * sp * 0.5], [s * 0.36, 0, 0]);
  }
}

/** Dreizackiger Stern im Ring (vorn auf dem Grill bzw. hinten auf dem Kofferraumdeckel). */
function starEmblem(m: Mesher, S: Shape, N: (n: number) => number, dir: 1 | -1, y: number, r: number) {
  const x = S.endX(dir, y, 0) + dir * 0.014;
  m.add(SLOT.chrome, new THREE.TorusGeometry(r, r * 0.1, 6, N(24)), mat([x, y, 0], [0, (dir * Math.PI) / 2, 0]));
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k * 2 * Math.PI) / 3;
    m.box(SLOT.chrome, [0.008, r * 0.95, r * 0.16], [x, y + Math.sin(a) * r * 0.47, Math.cos(a) * r * 0.47], [Math.PI / 2 - a, 0, 0]);
  }
}

/**
 * Kantiger Kompakter der 80er (`golf2`, GTI): schwarzes Grillband über die ganze Breite mit waagerechten Lamellen und rotem Zierstreifen,
 * außen je ein großer, innen ein kleiner Rundscheinwerfer, rundes Emblem; schwarze Kunststoffstoßfänger mit roter Linie, breite
 * waagerechte Rückleuchten, Kennzeichen im Stoßfänger, breite schwarze Seitenschutzleiste mit roter Linie.
 */
function golf2Ends(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(12), N(10));
  // ---- Front ----
  const yL = 0.7;
  endPatch(m, SLOT.gloss, S, 1, 0, yL, 1.5, 0.17, 0.1, 0.004, N(24), N(4));
  for (const o of [-0.045, -0.015, 0.015, 0.045]) endPatch(m, SLOT.dark, S, 1, 0, yL + o, 0.42, 0.008, 0, 0.008, N(10), 1);
  // roter Zierstreifen im Grill (unten) und dünn oben
  endPatch(m, SLOT.tail, S, 1, 0, yL - 0.07, 1.38, 0.012, 0, 0.009, N(24), 1);
  for (const s of [-1, 1] as const) {
    for (const [z, r] of [[0.55, 0.074], [0.36, 0.058]] as const) {
      disc(1, SLOT.chrome, s * z, yL, r, 0.01);
      disc(1, SLOT.lens, s * z, yL, r - 0.011, 0.013);
      disc(1, SLOT.chrome, s * z, yL, 0.02, 0.016);
      disc(1, SLOT.glow, s * z, yL, 0.008, 0.019);
    }
    // Blinker im Stoßfänger
    endPatch(m, SLOT.amber, S, 1, s * 0.5, 0.5, 0.14, 0.04, 0.3, 0.016, N(6), 2);
  }
  vwEmblem(m, S, N, 1, yL, 0.045);
  // Schwarzer Kunststoffstoßfänger mit roter Linie, Kennzeichen, Spoilerlippe
  wrapPatch(m, SLOT.dark, S, 1, 0, 2.3, 0.47, 0.17, 0.2, 0.014, N(28), N(5));
  wrapPatch(m, SLOT.tail, S, 1, 0, 2.2, 0.52, 0.01, 0, 0.018, N(24), 1);
  endPatch(m, SLOT.plate, S, 1, 0, 0.43, 0.48, 0.1, 0.06, 0.022, N(8), 2);
  wrapPatch(m, SLOT.dark, S, 1, 0, 1.7, B.ground + 0.04, 0.05, 0.3, 0.012, N(16), 2);
  // ---- Heck ----
  const yT = 0.78;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    wrapPatch(m, SLOT.dark, S, -1, a, 0.56, yT, 0.17, 0.1, 0.004, N(10), N(4));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.52, yT + 0.03, 0.08, 0.1, 0.009, N(10), N(3));
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.13, 0.22, yT - 0.045, 0.05, 0.1, 0.009, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.12, 0.22, yT - 0.045, 0.05, 0.1, 0.009, N(6), 2);
  }
  vwEmblem(m, S, N, -1, yT + 0.03, 0.04);
  // Heckklappe: GTI-Schriftzug als rote Leiste rechts unten
  endPatch(m, SLOT.tail, S, -1, -0.3, yT + 0.12, 0.12, 0.022, 0.2, 0.008, N(6), 1);
  // Schwarzer Stoßfänger hinten mit roter Linie, Kennzeichen im Stoßfänger, ein Endrohr links
  wrapPatch(m, SLOT.dark, S, -1, 0, 2.3, 0.47, 0.18, 0.2, 0.014, N(28), N(5));
  wrapPatch(m, SLOT.tail, S, -1, 0, 2.2, 0.53, 0.01, 0, 0.018, N(24), 1);
  endPatch(m, SLOT.plate, S, -1, 0, 0.45, 0.48, 0.1, 0.06, 0.022, N(8), 2);
  const zp = -0.42;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12), mat([xp - 0.025, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  // Flanken: breite schwarze Schutzleiste mit roter Linie, schwarze Radlaufleisten
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.05;
    const xb = WHEEL_X - ARCH_R - 0.05;
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, 0.48, xb - xa, 0.07, 0, 0.01, N(14), 2);
    sidePatch(m, SLOT.tail, S, s, (xa + xb) / 2, 0.5, xb - xa, 0.008, 0, 0.013, N(14), 1);
  }
}

/**
 * Kompakte Sportlimousine mit Kastenverbreiterungen (`evo2`): breite rechteckige Scheinwerfer mit Blinker außen, Chromgrill mit
 * senkrechten Stäben und großem Stern, Stoßfänger mit großem Frontsplitter; hinten große gerippte Rückleuchten, großer verstellbarer
 * Heckflügel auf zwei Stützen mit Abrisskante, Kennzeichen im Deckel; Seitenschweller.
 */
function evo2Ends(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(12), N(10));
  // ---- Front ----
  const yL = 0.68;
  for (const s of [-1, 1] as const) {
    // Breite Scheinwerfer: Klarglas mit zwei Reflektoren, Blinker außen um die Ecke
    endPatch(m, SLOT.gloss, S, 1, s * 0.43, yL, 0.38, 0.13, 0.15, 0.005, N(12), N(5));
    endPatch(m, SLOT.lens, S, 1, s * 0.43, yL, 0.36, 0.11, 0.15, 0.008, N(12), N(5));
    for (const z of [0.36, 0.5]) {
      disc(1, SLOT.chrome, s * z, yL, 0.045, 0.011);
      disc(1, SLOT.glow, s * z, yL, 0.012, 0.015);
    }
    wrapPatch(m, SLOT.amber, S, 1, Math.atan2(s * 0.72, 0.88), 0.09, yL, 0.11, 0.3, 0.009, N(6), N(4));
    disc(1, SLOT.lens, s * 0.48, 0.4, 0.035, 0.014);
  }
  // Chromgrill mit senkrechten Stäben und großem Stern
  endPatch(m, SLOT.chrome, S, 1, 0, yL + 0.005, 0.27, 0.15, 0.2, 0.01, N(8), N(5));
  endPatch(m, SLOT.gloss, S, 1, 0, yL + 0.005, 0.24, 0.12, 0.2, 0.013, N(8), N(5));
  for (let i = -4; i <= 4; i++) endPatch(m, SLOT.chrome, S, 1, i * 0.026, yL + 0.005, 0.005, 0.11, 0, 0.016, 1, 3);
  starEmblem(m, S, N, 1, yL + 0.005, 0.05);
  // Stoßfänger in Wagenfarbe mit Einlass, Kennzeichen und großem schwarzen Splitter
  endPatch(m, SLOT.plate, S, 1, 0, 0.48, 0.48, 0.1, 0.06, 0.014, N(8), 2);
  endPatch(m, SLOT.gloss, S, 1, 0, 0.35, 0.8, 0.07, 0.5, 0.006, N(14), 2);
  wrapPatch(m, SLOT.gloss, S, 1, 0, 2.0, B.ground + 0.02, 0.04, 0.2, 0.03, N(24), 2);
  // ---- Heck ----
  const yT = 0.85;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.6, 0.96);
    wrapPatch(m, SLOT.dark, S, -1, a, 0.62, yT, 0.17, 0.08, 0.004, N(12), N(4));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.58, yT + 0.03, 0.08, 0.08, 0.009, N(12), N(3));
    for (const o of [-0.022, 0, 0.022]) wrapPatch(m, SLOT.tailBar, S, -1, a, 0.55, yT + 0.03 + o, 0.004, 0, 0.012, N(10), 1);
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.13, 0.26, yT - 0.045, 0.045, 0.1, 0.011, N(6), 2);
    wrapPatch(m, SLOT.lens, S, -1, a - s * 0.13, 0.2, yT - 0.045, 0.045, 0.1, 0.011, N(6), 2);
  }
  starEmblem(m, S, N, -1, yT + 0.1, 0.035);
  endPatch(m, SLOT.plate, S, -1, 0, yT - 0.02, 0.46, 0.1, 0.06, 0.01, N(8), 2);
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.9, 0.44, 0.08, 0.15, 0.012, N(24), N(3));
  // Großer verstellbarer Heckflügel auf zwei Stützen mit Seitenplatten, dazu Abrisskante auf dem Deckel
  const xw = B.tail + 0.2;
  const yw = S.crown(xw) + 0.2;
  m.rbox(SLOT.solid, [0.3, 0.02, B.width * 1.7], 0.008, [xw, yw, 0], [0, 0, 0.16]);
  m.rbox(SLOT.solid, [0.1, 0.012, B.width * 1.7], 0.005, [xw + 0.12, yw + 0.04, 0], [0, 0, 0.5]);
  for (const s of [-1, 1]) {
    m.rbox(SLOT.solid, [0.3, 0.12, 0.012], 0.006, [xw + 0.02, yw - 0.02, s * B.width * 0.85]);
    m.rbox(SLOT.solid, [0.08, 0.2, 0.025], 0.008, [xw + 0.02, yw - 0.1, s * 0.5]);
  }
  const xl = B.tail + B.tailLen + 0.05;
  m.rbox(SLOT.solid, [0.1, 0.035, B.width * 1.5], 0.012, [xl, S.crown(xl) + 0.02, 0], [0, 0, 0.3]);
  // Doppelendrohr links
  for (const zp of [-0.38, -0.46]) {
    const xp = S.endX(-1, B.ground + 0.08, zp);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12), mat([xp - 0.025, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  }
  // Flanken: Seitenschweller, feine Schutzleiste
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.1;
    const xb = WHEEL_X - ARCH_R - 0.1;
    sidePatch(m, SLOT.solid, S, s, (xa + xb) / 2, B.ground + 0.07, xb - xa, 0.1, 0, 0.02, N(14), 2);
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, 0.56, xb - xa, 0.025, 0, 0.01, N(14), 2);
  }
}

/**
 * Moderne Sportcoupés (`g87` M2, `g82` M4): schmale kantige LED-Scheinwerfer mit zwei abgewinkelten Tagfahrlicht-Balken, Niere –
 * beim M2 breit und eckig waagerecht, beim M4 riesig hoch bis in den Stoßfänger –, große schwarze Lufteinlässe außen, Splitter,
 * rundes Emblem auf der Haubenspitze; hinten schmale L-förmige dunkle Leuchten, Kennzeichen in der Klappe, Diffusor mit vier Endrohren.
 */
function mEnds(m: Mesher, S: Shape, N: (n: number) => number, tall: boolean) {
  const B = S.B;
  const disc = (dir: 1 | -1, slot: number, z: number, y: number, r: number, lift: number) => endPatch(m, slot, S, dir, z, y, r * 2, r * 2, 1, lift, N(12), N(10));
  // ---- Front ----
  const yL = tall ? 0.7 : 0.69;
  for (const s of [-1, 1] as const) {
    // Schmaler Scheinwerfer: schwarzes Gehäuse, Klarglas, zwei abgewinkelte Leuchtbalken, kleine Linse
    const a = Math.atan2(s * 0.6, 0.94);
    wrapPatch(m, SLOT.gloss, S, 1, a, 0.44, yL, 0.09, 0.1, 0.005, N(12), N(4));
    wrapPatch(m, SLOT.lens, S, 1, a, 0.4, yL, 0.07, 0.1, 0.008, N(12), N(4));
    // nach innen-unten abgeknickte Spitze zur Niere
    wrapPatch(m, SLOT.gloss, S, 1, a - s * 0.2, 0.08, yL - 0.03, 0.05, 0.1, 0.005, N(4), N(3));
    wrapPatch(m, SLOT.glow, S, 1, a - s * 0.06, 0.18, yL + 0.012, 0.008, 0, 0.011, N(8), 1);
    wrapPatch(m, SLOT.glow, S, 1, a + s * 0.08, 0.1, yL - 0.01, 0.008, 0, 0.011, N(6), 1);
    disc(1, SLOT.chrome, s * 0.5, yL, 0.022, 0.012);
    // Große schwarze Lufteinlässe außen im Stoßfänger (M2 senkrecht und kantig, M4 kleiner)
    const zi = s * (tall ? 0.6 : 0.57);
    const yi = tall ? 0.4 : 0.42;
    const wi = tall ? 0.26 : 0.24;
    const hi = tall ? 0.26 : 0.3;
    endPatch(m, SLOT.gloss, S, 1, zi, yi, wi, hi, 0.1, 0.008, N(6), N(8));
    for (const o of tall ? [-0.06, -0.02, 0.02, 0.06] : [-0.1, -0.05, 0, 0.05, 0.1]) endPatch(m, SLOT.dark, S, 1, zi, yi + o, wi - 0.02, 0.006, 0, 0.012, N(4), 1);
  }
  // Niere: zwei Hälften mit Rahmen und waagerechten Lamellen
  for (const s of [-1, 1] as const) {
    const zk = s * (tall ? 0.105 : 0.17);
    const w = tall ? 0.17 : 0.31;
    const h = tall ? 0.34 : 0.17;
    const yk = tall ? 0.57 : yL - 0.05;
    endPatch(m, SLOT.chrome, S, 1, zk, yk, w + 0.02, h + 0.02, tall ? 0.22 : 0.12, 0.01, N(8), N(10));
    endPatch(m, SLOT.gloss, S, 1, zk, yk, w, h, tall ? 0.22 : 0.12, 0.014, N(8), N(10));
    const n = tall ? 9 : 4;
    for (let i = 0; i < n; i++) endPatch(m, SLOT.dark, S, 1, zk, yk - h / 2 + (h * (i + 0.5)) / n, w - 0.02, 0.006, 0, 0.017, N(6), 1);
  }
  roundel(m, S, N, 1, (tall ? 0.57 + 0.19 : yL + 0.06) + 0.02, 0.03);
  // Mittlerer unterer Einlass, Kennzeichen, Splitter
  if (!tall) {
    endPatch(m, SLOT.gloss, S, 1, 0, 0.36, 0.72, 0.16, 0.15, 0.008, N(12), N(4));
    for (const o of [-0.04, 0, 0.04]) endPatch(m, SLOT.dark, S, 1, 0, 0.36 + o, 0.68, 0.006, 0, 0.012, N(10), 1);
    endPatch(m, SLOT.plate, S, 1, 0, 0.36, 0.42, 0.09, 0.06, 0.016, N(8), 2);
  } else {
    endPatch(m, SLOT.plate, S, 1, 0, 0.43, 0.42, 0.09, 0.06, 0.022, N(8), 2);
  }
  wrapPatch(m, SLOT.gloss, S, 1, 0, 2.0, B.ground + 0.03, 0.04, 0.2, 0.024, N(24), 2);
  // ---- Heck ----
  const yT = 0.86;
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.62, 0.96);
    // Schmale L-förmige Leuchte: dunkles Glas, roter Leuchtbalken waagerecht mit Knick nach unten
    wrapPatch(m, SLOT.gloss, S, -1, a, 0.64, yT, 0.13, 0.1, 0.005, N(12), N(4));
    wrapPatch(m, SLOT.tailBar, S, -1, a, 0.52, yT + 0.03, 0.012, 0, 0.011, N(10), 1);
    wrapPatch(m, SLOT.tailBar, S, -1, a + s * 0.24, 0.035, yT - 0.005, 0.07, 0, 0.011, 2, N(4));
    wrapPatch(m, SLOT.tail, S, -1, a, 0.5, yT - 0.02, 0.03, 0.3, 0.009, N(10), 2);
    // Reflektorschlitze senkrecht im Stoßfänger
    wrapPatch(m, SLOT.tail, S, -1, Math.atan2(s * 0.8, 0.8), 0.04, 0.48, 0.12, 0, 0.012, 2, N(4));
  }
  roundel(m, S, N, -1, yT + 0.1, 0.026);
  endPatch(m, SLOT.plate, S, -1, 0, yT - 0.04, 0.44, 0.095, 0.06, 0.012, N(8), 2);
  // Diffusor mit vier Endrohren (je zwei außen)
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.7, B.ground + 0.1, 0.16, 0.2, 0.012, N(24), N(4));
  for (const s of [-1, 1]) for (const zo of [0.36, 0.46]) {
    const zp = s * zo;
    const xp = S.endX(-1, B.ground + 0.09, zp);
    m.add(SLOT.chrome, new THREE.CylinderGeometry(0.034, 0.034, 0.12, 16, 1, true), mat([xp + 0.03, B.ground + 0.09, zp], [0, 0, Math.PI / 2]));
    m.add(SLOT.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), mat([xp - 0.025, B.ground + 0.09, zp], [0, 0, Math.PI / 2]));
  }
  // Carbondach (dunkel glänzend) zwischen den Dachkanten
  {
    // Gewölbte Fläche, die genau dem Kabinenquerschnitt folgt (Dachmitte bis kurz vor die Dachkante)
    const nx = N(14);
    const xa = B.x1 + 0.1;
    const xb = B.x2 - 0.08;
    const pos: number[] = [];
    const idx: number[] = [];
    const cols = 9;
    for (let i = 0; i <= nx; i++) {
      const x = xa + ((xb - xa) * i) / nx;
      const top = S.cabinProfile(x).slice(0, 5);
      for (let j = 0; j < cols; j++) {
        const t = (j / (cols - 1)) * 2 - 1;
        const zAbs = Math.abs(t) * top[4][0];
        let y = top[0][1];
        for (let k = 1; k < 5; k++) if (zAbs <= top[k][0]) { const f = (zAbs - top[k - 1][0]) / Math.max(1e-6, top[k][0] - top[k - 1][0]); y = top[k - 1][1] + (top[k][1] - top[k - 1][1]) * f; break; }
        pos.push(x, y + 0.003, Math.sign(t) * zAbs);
      }
      if (i < nx) for (let j = 0; j < cols - 1; j++) { const p0 = i * cols + j; idx.push(p0, p0 + cols, p0 + 1, p0 + 1, p0 + cols, p0 + cols + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.getAttribute('normal').getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
    m.add(SLOT.dark, g);
  }
  // Abrisskante auf der Heckklappe
  const xl = B.tail + B.tailLen + 0.04;
  m.rbox(SLOT.solid, [0.07, 0.025, B.width * 1.45], 0.01, [xl, S.crown(xl) + 0.012, 0], [0, 0, 0.3]);
  // Flanken: schwarze Schweller, Kiemen hinter dem Vorderrad
  for (const s of [-1, 1] as const) {
    const xa = B.rearAxle + ARCH_R + 0.08;
    const xb = WHEEL_X - ARCH_R - 0.08;
    sidePatch(m, SLOT.gloss, S, s, (xa + xb) / 2, B.ground + 0.07, xb - xa, 0.07, 0, 0.012, N(14), 2);
    sidePatch(m, SLOT.gloss, S, s, WHEEL_X - ARCH_R - 0.12, 0.66, 0.08, 0.12, 0.3, 0.008, 3, 4);
  }
}

/** Emblem aus drei verschlungenen Chromringen vorn (`dir` 1) oder hinten (-1) in Höhe y. */
function ringsEmblem(m: Mesher, S: Shape, N: (n: number) => number, dir: 1 | -1, y: number, r = 0.03) {
  for (const k of [-1, 0, 1]) {
    const z = k * r * 1.5;
    const x = S.endX(dir, y, z) + dir * 0.022;
    m.add(SLOT.chrome, new THREE.TorusGeometry(r, r * 0.18, 6, N(20)), mat([x, y, z], [0, Math.PI / 2, 0]));
  }
}

/**
 * Rallye-Coupé (`quattro`) in Rallye-Optik: kleine Rechteckscheinwerfer, schwarzer Grill mit Ringen, sechs runde Zusatzscheinwerfer,
 * großer Frontsplitter, Lufteinlässe mit Gitter hinter den Türen, großer Heckflügel, weiße Grundfarbe mit gelbem Unterteil und Zierstreifen.
 */
function quattroEnds(m: Mesher, S: Shape, N: (n: number) => number) {
  const B = S.B;
  // ---- Lackierung: gelbes Unterteil mit zwei Zierstreifen (Säulen über die Länge, an den Radläufen ausgespart) ----
  const LO = 0.3;
  const HI = 0.62;
  for (const s of [-1, 1] as const) {
    // Unterkante: über den Radläufen am Bogen entlang; dort läuft das Gelb als Bogen um den Radlauf herum
    const lo = (x: number) => Math.max(LO, S.bottom(x) + 0.03);
    const hi = (x: number) => Math.max(HI, lo(x) + 0.07);
    sideBand(m, S, SLOT.livery, s, B.tail + 0.03, B.nose - 0.05, lo, hi, 0.009, N(160), 6);
    for (const [o, h] of [[0.025, 0.012], [0.05, 0.006]] as const) sideBand(m, S, SLOT.stripe, s, B.tail + 0.03, B.nose - 0.05, (x) => hi(x) + o - h / 2, (x) => hi(x) + o + h / 2, 0.011, N(160), 1);
  }
  for (const d of [1, -1] as const) {
    wrapPatch(m, SLOT.livery, S, d, 0, 2.4, (LO + HI) / 2, HI - LO, 0.1, 0.012, N(26), N(4));
    wrapPatch(m, SLOT.stripe, S, d, 0, 2.4, HI + 0.025, 0.012, 0.1, 0.006, N(26), 1);
  }
  // ---- Front ----
  const yL = 0.68;
  for (const s of [-1, 1] as const) {
    const z = s * 0.56;
    endPatch(m, SLOT.gloss, S, 1, z, yL, 0.24, 0.12, 0.12, 0.012, N(8), N(4));
    endPatch(m, SLOT.lens, S, 1, z, yL, 0.2, 0.09, 0.12, 0.016, N(8), N(4));
    endPatch(m, SLOT.amber, S, 1, z, yL - 0.115, 0.17, 0.065, 0.15, 0.016, N(6), 2);
  }
  // Schwarzer Grill mit Querlamellen und Ringen
  endPatch(m, SLOT.gloss, S, 1, 0, yL, 0.64, 0.15, 0.08, 0.008, N(10), N(4));
  for (const o of [-0.05, -0.02, 0.01, 0.04]) endPatch(m, SLOT.dark, S, 1, 0, yL + o, 0.6, 0.008, 0, 0.012, N(10), 1);
  ringsEmblem(m, S, N, 1, yL + 0.03, 0.022);
  // Sechs Zusatzscheinwerfer: zwei große oben, vier in einer Reihe darunter (vor dem Grill)
  const lamp = (y: number, z: number, r: number) => {
    const x = S.endX(1, y, z) + 0.06;
    const rot: V3 = [0, 0, -Math.PI / 2];
    m.cyl(SLOT.gloss, r, r * 0.92, 0.07, [x, y, z], rot, N(18));
    m.add(SLOT.chrome, new THREE.TorusGeometry(r, r * 0.09, 6, N(20)), mat([x + 0.035, y, z], [0, Math.PI / 2, 0]));
    m.add(SLOT.lens, new THREE.SphereGeometry(r * 0.95, N(16), N(6), 0, Math.PI * 2, 0, 0.5), mat([x + 0.025, y, z], [0, 0, -Math.PI / 2]));
    m.add(SLOT.glow, new THREE.SphereGeometry(r * 0.22, 8, 6), mat([x + 0.05, y, z]));
  };
  for (const s of [-1, 1]) lamp(yL + 0.02, s * 0.3, 0.085);
  for (const z of [-0.48, -0.16, 0.16, 0.48]) lamp(0.5, z, 0.072);
  m.box(SLOT.dark, [0.03, 0.02, 1.0], [S.endX(1, 0.5, 0) + 0.04, 0.42, 0]);
  // Stoßfänger, Kennzeichen, großer Frontsplitter
  wrapPatch(m, SLOT.gloss, S, 1, 0, 1.9, 0.36, 0.1, 0.15, 0.012, N(22), N(3));
  endPatch(m, SLOT.plate, S, 1, 0, 0.37, 0.46, 0.09, 0.06, 0.02, N(8), 2);
  const xs = S.endX(1, B.ground + 0.06, 0);
  m.rbox(SLOT.gloss, [0.26, 0.022, B.width * 2.05], 0.008, [xs + 0.07, B.ground + 0.04, 0]);
  for (const s of [-1, 1]) m.rbox(SLOT.gloss, [0.3, 0.12, 0.016], 0.006, [xs - 0.04, B.ground + 0.1, s * B.width * 1.02], [0, s * 0.25, 0]);
  // ---- Heck ----
  const yT = 0.8;
  wrapPatch(m, SLOT.gloss, S, -1, 0, 1.95, yT, 0.15, 0.08, 0.004, N(24), N(4));
  for (const s of [-1, 1] as const) {
    const a = Math.atan2(s * 0.56, 0.96);
    wrapPatch(m, SLOT.tail, S, -1, a, 0.6, yT + 0.02, 0.08, 0.08, 0.009, N(10), N(3));
    wrapPatch(m, SLOT.amber, S, -1, a + s * 0.14, 0.3, yT - 0.045, 0.045, 0.08, 0.009, N(6), 2);
  }
  endPatch(m, SLOT.plate, S, -1, 0, yT, 0.44, 0.09, 0.06, 0.009, N(8), 2);
  // Großer Heckflügel auf zwei Stützen mit Seitenplatten
  const xw = B.tail + 0.2;
  const yw = S.crown(xw) + 0.17;
  m.rbox(SLOT.solid, [0.36, 0.025, B.width * 2.0], 0.01, [xw, yw, 0], [0, 0, 0.12]);
  for (const s of [-1, 1]) {
    m.rbox(SLOT.gloss, [0.32, 0.2, 0.014], 0.01, [xw + 0.02, yw - 0.02, s * B.width * 1.0], [0, 0, 0.12]);
    m.rbox(SLOT.solid, [0.12, 0.17, 0.03], 0.01, [xw + 0.06, yw - 0.085, s * 0.42]);
  }
  wrapPatch(m, SLOT.gloss, S, -1, 0, 2.0, 0.46, 0.1, 0.15, 0.014, N(24), N(3));
  const zp = 0.4;
  const xp = S.endX(-1, B.ground + 0.08, zp);
  m.add(SLOT.chrome, new THREE.CylinderGeometry(0.045, 0.045, 0.14, 16, 1, true), mat([xp + 0.03, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  m.add(SLOT.dark, new THREE.CylinderGeometry(0.04, 0.04, 0.01, 12), mat([xp - 0.035, B.ground + 0.07, zp], [0, 0, Math.PI / 2]));
  // ---- Flanken: Lufteinlässe mit Gitter hinter den Türen, Schweller ----
  for (const s of [-1, 1] as const) {
    const xi = B.seams[1] - 0.12;
    sidePatch(m, SLOT.gloss, S, s, xi, 0.6, 0.12, 0.34, 0.15, 0.008, 3, 6);
    for (let k = 0; k < 6; k++) sidePatch(m, SLOT.dark, S, s, xi, 0.46 + k * 0.055, 0.1, 0.006, 0, 0.012, 2, 1);
    const xa = B.rearAxle + ARCH_R + 0.06;
    const xb = WHEEL_X - ARCH_R - 0.06;
    sidePatch(m, SLOT.gloss, S, s, (xa + xb) / 2, B.ground + 0.05, xb - xa, 0.07, 0, 0.012, N(12), 2);
  }
}

/** Schmale dunkle Fuge auf der Oberseite (Mitte x/z, Länge in x, Breite in z). */
function topPatchLine(m: Mesher, S: Shape, xc: number, zc: number, w: number, d: number) {
  topPatch(m, SLOT.dark, S, xc, zc, w, d, 0, 0.003, Math.max(2, Math.round(w / 0.05)), Math.max(1, Math.round(d / 0.05)));
}

/** Karosserien mit gemeinsamer Front und gemeinsamem Heck (die übrigen haben eigene Enden). */
const DEFAULT_ENDS = new Set<BodyStyle>(['sedan', 'wagon', 'hatch', 'coupe', 'luxury']);
/** Stufenheck: Fugen des Kofferraumdeckels. */
const NOTCHBACK = new Set<BodyStyle>(['sedan', 'coupe', 'luxury', 'classic', 'b5', 'e34', 'box', 'evo2', 'g87', 'g82']);

/** Kennzeichenflächen (vorn und hinten) mit Bildkoordinaten – liegen knapp über den weißen Schildern der Anbauteile. */
export function plateGeometry(trim: THREE.BufferGeometry): THREE.BufferGeometry | null {
  return (trim.userData.plates as THREE.BufferGeometry | undefined) ?? null;
}

/** Feste Anbauteile der Karosserie (alles außer den Vordertüren). */
export function trimGeometry(body: BodyStyle, look: CarLook, detail: number) {
  const key = body + lookKey(look) + detail;
  let g = trims.get(key);
  if (g) return g;
  const S = bodyShape(body, look.flares);
  const B = S.B;
  const m = new Mesher(SLOTS);
  const k = B.width / 0.9;
  const fine = detail ? 1 : 0.5;
  const N = (n: number) => Math.max(2, Math.round(n * fine));
  const disc = (dir: 1 | -1, slot: number, a: number, y: number, r: number, lift: number) => wrapPatch(m, slot, S, dir, a, (r * 2) / 0.96, y, r * 2, 1, lift, N(8), N(8));

  /** Projektorscheinwerfer: Chromfassung, dunkler Tubus, gewölbte Glaslinse mit Lichtpunkt. */
  const projector = (a: number, y: number, r: number) => {
    disc(1, SLOT.chrome, a, y, r, 0.009);
    disc(1, SLOT.gloss, a, y, r * 0.86, 0.0115);
    const [x, z] = S.wrap(1, y, a);
    m.add(SLOT.gloss, new THREE.SphereGeometry(r * 0.62, N(16), N(10)), mat([x + Math.cos(a) * 0.008, y, z + Math.sin(a) * 0.008], [0, -a, 0], [0.55, 1, 1]));
    m.add(SLOT.glow, new THREE.SphereGeometry(r * 0.13, 8, 6), mat([x + Math.cos(a) * (0.007 + r * 0.33), y, z + Math.sin(a) * (0.007 + r * 0.33)], [0, -a, 0], [0.3, 1, 1]));
  };

  if (body === 'mono') monoEnds(m, S, look, N);
  else if (body === 'box') boxEnds(m, S, N);
  else if (body === 'tub') tubEnds(m, S, N);
  else if (body === 'nine') nineEnds(m, S, N);
  else if (body === 'nine2') nine2Ends(m, S, N);
  else if (body === 'tt') ttEnds(m, S, N);
  else if (body === 'quattro') quattroEnds(m, S, N);
  else if (body === 'b5') b5Ends(m, S, N);
  else if (body === 'e34') e34Ends(m, S, N);
  else if (body === 'golf2') golf2Ends(m, S, N);
  else if (body === 'evo2') evo2Ends(m, S, N);
  else if (body === 'g87') mEnds(m, S, N, false);
  else if (body === 'g82') mEnds(m, S, N, true);
  else {
    // ---- Front ----
    const yLamp = 0.7;
    for (const s of [-1, 1] as const) {
      if (look.lamps === 'twin') {
        // Klarglas-Doppelscheinwerfer: schwarzes Gehäuse, Reflektor, zwei Projektorlinsen in Chromfassungen
        wrapPatch(m, SLOT.gloss, S, 1, s * 0.62 * k, 0.5, yLamp, 0.13, 0.34, 0.003, N(14), N(6));
        wrapPatch(m, SLOT.lens, S, 1, s * 0.62 * k, 0.468, yLamp, 0.108, 0.34, 0.006, N(14), N(6));
        wrapPatch(m, SLOT.gloss, S, 1, s * 0.592 * k, 0.33, yLamp, 0.092, 0.4, 0.007, N(12), N(5));
        projector(s * 0.5 * k, yLamp, 0.04);
        projector(s * 0.69 * k, yLamp, 0.042);
        wrapPatch(m, SLOT.amber, S, 1, s * 0.82 * k, 0.045, yLamp, 0.07, 0.4, 0.009, 3, 3);
      } else if (look.lamps === 'block') {
        wrapPatch(m, SLOT.gloss, S, 1, s * 0.62 * k, 0.5, yLamp - 0.005, 0.152, 0.28, 0.003, N(14), N(6));
        wrapPatch(m, SLOT.lens, S, 1, s * 0.62 * k, 0.468, yLamp - 0.005, 0.13, 0.28, 0.006, N(14), N(6));
        projector(s * 0.52 * k, yLamp + 0.004, 0.046);
        disc(1, SLOT.chrome, s * 0.67 * k, yLamp + 0.004, 0.044, 0.009);
        disc(1, SLOT.lens, s * 0.67 * k, yLamp + 0.004, 0.038, 0.012);
        wrapPatch(m, SLOT.glow, S, 1, s * 0.63 * k, 0.4, yLamp - 0.06, 0.007, 0.3, 0.01, N(10), 1);
        wrapPatch(m, SLOT.amber, S, 1, s * 0.81 * k, 0.06, yLamp + 0.012, 0.07, 0.4, 0.009, 3, 3);
      } else if (look.lamps === 'slim') {
        wrapPatch(m, SLOT.gloss, S, 1, s * 0.6 * k, 0.52, yLamp + 0.02, 0.09, 0.8, 0.003, N(14), N(5));
        wrapPatch(m, SLOT.lens, S, 1, s * 0.6 * k, 0.47, yLamp + 0.02, 0.066, 0.8, 0.006, N(14), N(4));
        wrapPatch(m, SLOT.glow, S, 1, s * 0.6 * k, 0.4, yLamp + 0.043, 0.007, 0.6, 0.009, N(10), 1);
        for (const a of [0.5, 0.62]) projector(s * a * k, yLamp + 0.012, 0.024);
      } else {
        for (const a of [0.43, 0.68]) {
          disc(1, SLOT.chrome, s * a * k, yLamp + 0.01, 0.088, 0.004);
          disc(1, SLOT.lens, s * a * k, yLamp + 0.01, 0.072, 0.012);
          disc(1, SLOT.glow, s * a * k, yLamp + 0.01, 0.022, 0.018);
        }
        wrapPatch(m, SLOT.amber, S, 1, s * 0.74 * k, 0.12, 0.555, 0.035, 0.5, 0.006, 4, 2);
      }
      // Äußere Lufteinlässe mit Nebelscheinwerfer
      if (look.grille !== 'classic') {
        wrapPatch(m, SLOT.dark, S, 1, s * 0.6 * k, 0.3, 0.41, look.grille === 'slot' ? 0.12 : 0.09, 0.6, 0.004, N(8), N(3));
        if (!look.blackBumper) {
          disc(1, SLOT.chrome, s * 0.64 * k, 0.41, 0.03, 0.009);
          disc(1, SLOT.lens, s * 0.64 * k, 0.41, 0.025, 0.012);
        }
      }
    }
    if (look.grille === 'twin') {
      for (const s of [-1, 1]) {
        endPatch(m, SLOT.chrome, S, 1, s * 0.132, 0.668, 0.235, 0.128, 0.65, 0.004, N(8), N(5));
        endPatch(m, SLOT.gloss, S, 1, s * 0.132, 0.668, 0.2, 0.097, 0.65, 0.008, N(8), N(5));
        for (const o of [-0.06, -0.03, 0, 0.03, 0.06]) endPatch(m, SLOT.chrome, S, 1, s * 0.132 + o, 0.668, 0.007, 0.084 - Math.abs(o) * 0.25, 0, 0.011, 1, 3);
      }
    } else if (look.grille === 'wide' || look.grille === 'tall') {
      const tall = look.grille === 'tall';
      const w = tall ? 0.52 : 0.66;
      const h = tall ? 0.19 : 0.14;
      const y = tall ? 0.655 : 0.668;
      endPatch(m, SLOT.chrome, S, 1, 0, y, w, h, 0.35, 0.004, N(12), N(5));
      endPatch(m, SLOT.gloss, S, 1, 0, y, w - 0.04, h - 0.035, 0.35, 0.008, N(12), N(5));
      if (tall) for (let i = -4; i <= 4; i++) endPatch(m, SLOT.chrome, S, 1, i * 0.05, y, 0.008, h - 0.05, 0, 0.011, 1, 4);
      else for (const o of [-0.03, 0, 0.03]) endPatch(m, SLOT.chrome, S, 1, 0, y + o, w - 0.07, 0.008, 0, 0.011, N(10), 1);
    } else if (look.grille === 'slot') {
      endPatch(m, SLOT.gloss, S, 1, 0, 0.635, 0.62, 0.05, 0.8, 0.005, N(12), 3);
    } else {
      for (const s of [-1, 1]) {
        endPatch(m, SLOT.chrome, S, 1, s * 0.062, 0.69, 0.105, 0.2, 0.5, 0.005, 4, N(6));
        endPatch(m, SLOT.gloss, S, 1, s * 0.062, 0.69, 0.078, 0.17, 0.5, 0.009, 4, N(6));
        endPatch(m, SLOT.gloss, S, 1, s * 0.25, 0.7, 0.22, 0.1, 0.3, 0.005, N(6), 3);
        for (const o of [-0.025, 0, 0.025]) endPatch(m, SLOT.chrome, S, 1, s * 0.25, 0.7 + o, 0.2, 0.006, 0, 0.008, N(5), 1);
      }
      endPatch(m, SLOT.dark, S, 1, 0, 0.41, 0.7, 0.07, 0.6, 0.004, N(10), 3);
    }
    // Unterer Lufteinlass mit Lamellen, Kennzeichen, Spoilerlippe
    if (look.grille !== 'classic') {
      const big = look.grille === 'slot';
      endPatch(m, SLOT.dark, S, 1, 0, big ? 0.42 : 0.405, big ? 0.72 : 0.62, big ? 0.14 : 0.1, 0.5, 0.004, N(12), N(4));
      for (const o of [-0.022, 0.022]) endPatch(m, SLOT.gloss, S, 1, 0, 0.405 + o, 0.56, 0.008, 0, 0.007, N(8), 1);
    }
    const yPlate = look.grille === 'slot' ? 0.535 : 0.53;
    endPatch(m, SLOT.dark, S, 1, 0, yPlate, 0.47, 0.115, 0.2, 0.006, N(8), 3);
    endPatch(m, SLOT.plate, S, 1, 0, yPlate, 0.43, 0.09, 0.1, 0.009, N(8), 3);
    wrapPatch(m, SLOT.dark, S, 1, 0, 1.1, B.ground + 0.085, 0.04, 0.5, 0.006, N(16), 2);
    if (look.blackBumper) for (const d of [1, -1] as const) wrapPatch(m, SLOT.dark, S, d, 0, 1.9, 0.52, 0.06, 0.4, 0.006, N(26), 2);
    if (look.chromeBumper) {
      for (const d of [1, -1] as const) {
        const pts: V3[] = [];
        for (let i = -12; i <= 12; i++) {
          const a = (i / 12) * 1.32;
          const [x, z] = S.wrap(d, 0.5, a);
          pts.push([x + d * Math.cos(a) * 0.035, 0.5, z + Math.sin(a) * 0.035]);
        }
        m.tube(SLOT.chrome, pts, 0.034, 8);
        // Stoßstangenhörner
        for (const s of [-1, 1]) m.rbox(SLOT.chrome, [0.05, 0.13, 0.05], 0.02, [S.endX(d, 0.5, s * 0.36) + d * 0.06, 0.52, s * 0.36]);
      }
    }

    // ---- Heck ----
    const yT = B.tailMid + (B.deck - B.tailMid) * 0.56;
    for (const s of [-1, 1] as const) {
      if (look.lamps === 'round') {
        for (const a of [0.5, 0.72]) {
          disc(-1, SLOT.chrome, s * a * k, yT - 0.02, 0.07, 0.004);
          disc(-1, a < 0.6 ? SLOT.tail : SLOT.tailBar, s * a * k, yT - 0.02, 0.056, 0.01);
        }
      } else if (look.lamps === 'slim') {
        wrapPatch(m, SLOT.tail, S, -1, s * 0.56 * k, 0.6, yT, 0.075, 0.7, 0.004, N(12), N(3));
        wrapPatch(m, SLOT.tailBar, S, -1, s * 0.56 * k, 0.52, yT + 0.008, 0.02, 0.6, 0.008, N(10), 2);
      } else {
        // Dunkle Fassung, rotes Lichtscheibenglas, Bremslicht-Band, darunter Blinker und Rückfahrlicht
        wrapPatch(m, SLOT.gloss, S, -1, s * 0.62 * k, 0.535, yT, 0.145, 0.25, 0.003, N(14), N(5));
        wrapPatch(m, SLOT.tail, S, -1, s * 0.62 * k, 0.51, yT + 0.022, 0.084, 0.25, 0.007, N(14), N(4));
        wrapPatch(m, SLOT.tailBar, S, -1, s * 0.63 * k, 0.44, yT + 0.034, 0.013, 0.2, 0.01, N(12), 1);
        wrapPatch(m, SLOT.tailBar, S, -1, s * 0.63 * k, 0.44, yT + 0.008, 0.013, 0.2, 0.01, N(12), 1);
        wrapPatch(m, SLOT.lens, S, -1, s * 0.5 * k, 0.23, yT - 0.044, 0.034, 0.2, 0.007, N(6), 2);
        wrapPatch(m, SLOT.amber, S, -1, s * 0.745 * k, 0.23, yT - 0.044, 0.034, 0.2, 0.007, N(6), 2);
      }
      wrapPatch(m, SLOT.tail, S, -1, s * 0.66 * k, 0.14, 0.455, 0.022, 0.4, 0.005, 4, 2);
    }
    if (look.lamps === 'slim') {
      endPatch(m, SLOT.tail, S, -1, 0, yT, 0.62, 0.03, 0.3, 0.004, N(10), 2);
      endPatch(m, SLOT.tailBar, S, -1, 0, yT + 0.004, 0.6, 0.01, 0.3, 0.008, N(10), 1);
    }
    const yRP = B.tailMid + 0.085;
    endPatch(m, SLOT.dark, S, -1, 0, yRP, 0.5, 0.13, 0.25, 0.005, N(8), 3);
    endPatch(m, SLOT.plate, S, -1, 0, yRP, 0.44, 0.095, 0.1, 0.008, N(8), 3);
    if (look.lamps !== 'slim') endPatch(m, SLOT.chrome, S, -1, 0, yRP + 0.09, 0.56, 0.018, 0.5, 0.008, N(8), 1);
    // Diffusor und Auspuffblenden: ein Rohr beim Vierzylinder, Doppelrohr beim Sechszylinder, vier Rohre beim V8
    wrapPatch(m, SLOT.dark, S, -1, 0, 1.25, B.ground + 0.15, 0.085, 0.5, 0.005, N(16), 2);
    const zp = 0.5 * k;
    const pipes = look.tips === 'quad' ? 4 : look.tips === 'dual' ? 2 : look.tips === 'oval' ? 2 : look.pipes;
    const oval = look.tips === 'oval';
    const zs = pipes === 4 ? [-zp - 0.05, -zp + 0.05, zp - 0.05, zp + 0.05] : pipes === 2 ? (look.tips === 'stock' ? [-zp - 0.05, -zp + 0.05] : [-zp, zp]) : [-zp];
    for (const zz of zs) {
      const x = S.endX(-1, B.ground + 0.1, zz);
      const r = look.tips === 'stock' ? 0.036 : 0.042;
      m.add(SLOT.chrome, new THREE.CylinderGeometry(r, r * 0.95, 0.14, 16, 1, true), mat([x + 0.02, B.ground + 0.1, zz], [0, 0, Math.PI / 2], oval ? [1, 1, 1.7] : 1));
      m.add(SLOT.dark, new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.01, 12), mat([x + 0.07, B.ground + 0.1, zz], [0, 0, Math.PI / 2], oval ? [1, 1, 1.7] : 1));
    }
  }

  // ---- Fugen von Stoßfängern und Kofferraumdeckel ----
  if (DEFAULT_ENDS.has(body)) {
    for (const [dir, y] of [[1, 0.592], [-1, 0.6]] as const) wrapPatch(m, SLOT.dark, S, dir, 0, 2.5, y, 0.005, 0, 0.0035, N(40), 1);
  }
  if (NOTCHBACK.has(body)) {
    const xa = B.tail + B.tailLen * 0.6;
    const xb = B.x0 + B.bowR * 0.4;
    const w = S.width(xa) * 0.74;
    const n = N(10);
    for (const s of [-1, 1]) topPatch(m, SLOT.dark, S, (xa + xb) / 2, s * w, xb - xa, 0.006, 0, 0.003, n, 1);
  }

  // ---- Flanken ----
  const ARCH = ARCH_R + 0.06;
  for (const s of [-1, 1] as const) {
    for (const x of B.seams) {
      const lo = Math.max(B.ground + 0.08, S.bottom(x) + 0.03);
      const hi = S.beltY(x) + 0.03;
      sidePatch(m, SLOT.dark, S, s, x, (lo + hi) / 2, 0.007, hi - lo, 0, 0.004, 1, N(16));
    }
    const xa = B.rearAxle + ARCH;
    const xb = WHEEL_X - ARCH;
    sidePatch(m, SLOT.dark, S, s, (xa + xb) / 2, B.ground + 0.045, xb - xa, 0.07, 0, 0.004, N(14), 2);
    if (body === 'mono') {
      sidePatch(m, SLOT.amber, S, s, 1.66, 0.66, 0.06, 0.03, 0.7, 0.004, 3, 2);
      // Graue Schutzleiste über Tür und Seitenteil, zwischen den Radläufen
      sidePatch(m, SLOT.plastic, S, s, (B.rearAxle + WHEEL_X) / 2 - 0.02, 0.6, WHEEL_X - B.rearAxle - 2 * (ARCH_R + 0.1), 0.055, 0.3, 0.008, N(16), 2);
    }
    else sidePatch(m, SLOT.amber, S, s, 1.9, 0.79, 0.075, 0.022, 0.7, 0.004, 3, 2);
    for (const x of B.handles.slice(1)) handle(m, S, look.chromeTrim ? SLOT.chrome : SLOT.solid, s, x);
    beltStrip(m, S, look.chromeTrim ? SLOT.chrome : SLOT.gloss, s, B.glassRear + 0.02, B.seams[1] - 0.004);
    // Tankklappe hinten rechts
    if (s > 0) sidePatch(m, SLOT.dark, S, s, B.rearAxle + 0.02, 0.86, 0.16, 0.006, 0, 0.002, 2, 1);
    // Dachreling beim Kombi
    if (body === 'wagon') {
      const pts: V3[] = [];
      for (let i = 0; i <= 8; i++) {
        const x = B.x1 + 0.12 + ((B.x2 - 0.2 - B.x1) * i) / 8;
        pts.push([x, S.roofY(x) + (i === 0 || i === 8 ? -0.012 : 0.03), s * 0.56]);
      }
      m.tube(look.chromeTrim ? SLOT.chrome : SLOT.dark, pts, 0.012, 5);
    }
  }
  // Dachantenne, Heckspoiler, Scheibenwischer
  if (body !== 'sport' && body !== 'classic') {
    const x = Math.max(B.x1 + 0.16, -1.05);
    m.sphere(SLOT.solid, 1, [x, S.roofY(x) + 0.012, 0], [0.1, 0.035, 0.022], 10);
  }
  if (look.wing === 3) {
    const x = B.tail + 0.24;
    const y = S.crown(x);
    m.rbox(SLOT.solid, [0.2, 0.02, B.width * 1.62], 0.008, [x, y + 0.115, 0], [0, 0, 0.1]);
    for (const z of [-0.48, 0.48]) m.rbox(SLOT.gloss, [0.08, 0.12, 0.02], 0.006, [x + 0.01, y + 0.05, z]);
    for (const s of [-1, 1]) m.rbox(SLOT.gloss, [0.22, 0.07, 0.012], 0.004, [x, y + 0.12, s * B.width * 0.81]);
  } else if (look.wing === 2) {
    // Entenbürzel: hochgezogene Abrisskante am Heckdeckel
    const x = B.tail + B.tailLen + 0.06;
    const y = S.crown(x);
    m.rbox(SLOT.solid, [0.16, 0.05, B.width * 1.35], 0.02, [x, y + 0.03, 0], [0, 0, 0.35]);
  } else if (look.wing === 1) {
    const x = B.tail + B.tailLen + 0.02;
    const y = S.crown(x);
    m.rbox(SLOT.gloss, [0.05, 0.018, B.width * 1.3], 0.006, [x, y + 0.008, 0], [0, 0, 0.3]);
  }
  // Frontstoßstange Sport/Rennsport: Splitter und größere Einlässe
  if (look.front > 0) {
    const yl = B.ground + 0.07;
    const x = S.endX(1, yl, 0);
    m.rbox(SLOT.gloss, [0.06 + look.front * 0.03, 0.016, B.width * (look.front === 2 ? 1.5 : 1.3)], 0.006, [x + look.front * 0.012, yl - 0.02, 0]);
    for (const s of [-1, 1]) {
      wrapPatch(m, SLOT.dark, S, 1, s * 0.62 * k, 0.4, 0.4, 0.15, 0.4, 0.007, N(8), N(3));
      if (look.front === 2) m.rbox(SLOT.gloss, [0.1, 0.012, 0.16], 0.004, [S.endX(1, 0.45, s * 0.72) + 0.03, 0.45, s * 0.74], [0, s * 0.4, s * 0.25]);
    }
    endPatch(m, SLOT.dark, S, 1, 0, 0.42, 0.7, 0.13, 0.4, 0.008, N(12), N(4));
  }
  // Heckschürze mit Diffusor
  if (look.rear > 0) {
    const yd = B.ground + 0.12;
    wrapPatch(m, SLOT.gloss, S, -1, 0, 1.05, yd, 0.14, 0.3, 0.008, N(16), 3);
    for (let i = -3; i <= 3; i++) m.rbox(SLOT.gloss, [0.18, 0.11, 0.012], 0.004, [S.endX(-1, yd, i * 0.12) + 0.06, yd - 0.01, i * 0.12]);
  }
  // Seitenschweller
  if (look.skirts) {
    for (const s of [-1, 1]) {
      const xa = B.rearAxle + ARCH_R + 0.04;
      const xb = WHEEL_X - ARCH_R - 0.04;
      m.rbox(SLOT.solid, [xb - xa, 0.07, 0.045], 0.015, [(xa + xb) / 2, B.ground + 0.035, s * (S.sideZ((xa + xb) / 2, B.ground + 0.1) + 0.012)]);
    }
  }
  // Scheibenwischer und schwarze Windlaufabdeckung zwischen Haube und Scheibe – am Fuß der Windschutzscheibe
  const dc = S.F.cabinX1 - 0.82;
  const dyc = S.F.cowlY - 0.99;
  for (const z of [-0.28, 0.22]) {
    m.tube(SLOT.dark, [[0.86 + dc, 0.985 + dyc, z - 0.02], [0.8 + dc, 0.995 + dyc + 0.012 * +(body === 'mono'), z + 0.18], [0.76 + dc, 1.005 + dyc + 0.025 * +(body === 'mono'), z + 0.4]], 0.006, 4);
  }
  m.box(SLOT.dark, [0.3, 0.012, B.width * 1.56], [0.68 + dc, 0.972 + dyc, 0]);
  g = m.build();
  g.userData.plates = buildPlates(S, m.plates);
  trims.set(key, g);
  return g;
}

/** Anbauteile der Vordertüren (Griff, Spiegel, Zierleiste, Türverkleidung), relativ zum Scharnier. */
export function doorTrimGeometry(body: BodyStyle, look: CarLook) {
  const key = body + +look.chromeTrim + +look.flares;
  let g = doorTrims.get(key);
  if (g) return g;
  const S = bodyShape(body, look.flares);
  const B = S.B;
  const [hx, hz] = doorHinge(S);
  g = [-1, 1].map((s) => {
    const m = new Mesher(SLOTS);
    m.base.makeTranslation(-hx, 0, -s * hz);
    const d1 = B.seams[1];
    const L = hx - d1;
    const xm = (hx + d1) / 2;
    const yb = S.beltY(xm);
    handle(m, S, look.chromeTrim ? SLOT.chrome : SLOT.solid, s, B.handles[0]);
    beltStrip(m, S, look.chromeTrim ? SLOT.chrome : SLOT.gloss, s, d1 + 0.004, S.F.aBase);
    // Außenspiegel: Fuß, Gehäuse, Spiegelglas
    const mx = S.F.aBase + 0.05;
    const mz = S.cabinBase(mx) + 0.02;
    const my = S.beltY(mx) + 0.085;
    m.rbox(SLOT.dark, [0.05, 0.03, 0.09], 0.01, [mx, my - 0.03, s * (mz + 0.03)]);
    m.rbox(SLOT.solid, [0.085, 0.095, 0.17], 0.035, [mx - 0.005, my + 0.012, s * (mz + 0.13)], [0, s * 0.12, 0], 3);
    m.rbox(SLOT.chrome, [0.006, 0.07, 0.135], 0.002, [mx - 0.048, my + 0.012, s * (mz + 0.125)], [0, s * 0.12, 0]);
    // Türverkleidung innen: Tafel, Armlehne, Lautsprecher, Zuziehgriff
    const zi = S.width(xm) - 0.075;
    m.rbox(SLOT.seat2, [L - 0.07, yb - 0.42, 0.03], 0.012, [xm, (yb + 0.4) / 2, s * zi]);
    m.rbox(SLOT.dark, [L - 0.09, 0.05, 0.045], 0.015, [xm, yb - 0.012, s * (zi - 0.012)]);
    m.rbox(SLOT.seat, [L * 0.55, 0.06, 0.09], 0.02, [xm - 0.08, yb - 0.24, s * (zi - 0.05)]);
    m.cyl(SLOT.dark, 0.075, 0.075, 0.012, [hx - 0.22, 0.52, s * (zi - 0.02)], [Math.PI / 2, 0, 0], 16);
    m.rbox(SLOT.chrome, [0.1, 0.018, 0.02], 0.006, [xm + 0.12, yb - 0.14, s * (zi - 0.03)]);
    // Stirnseite der Tür (Schloss)
    m.box(SLOT.dark, [0.012, yb - 0.5, 0.05], [d1 + 0.012, (yb + 0.48) / 2, s * (zi + 0.005)]);
    return m.build();
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
  doorTrims.set(key, g);
  return g;
}

// ---------------------------------------------------------------- Innenraum

const interiors = new Map<string, THREE.BufferGeometry>();

function seat(m: Mesher, x: number, z: number, sporty: boolean) {
  // Sitzfläche mit Seitenwangen
  m.rbox(SLOT.seat, [0.5, 0.11, 0.44], 0.045, [x, 0.5, z], [0, 0, 0.06], 3);
  for (const s of [-1, 1]) m.rbox(SLOT.seat2, [0.46, 0.1, 0.07], 0.03, [x, 0.535, z + s * 0.215], [0, 0, 0.06]);
  // Lehne mit Mittelbahn, Wangen und Kopfstütze
  m.rbox(SLOT.seat, [0.11, 0.62, 0.42], 0.045, [x - 0.31, 0.83, z], [0, 0, 0.17], 3);
  m.rbox(SLOT.seat2, [0.05, 0.5, 0.26], 0.02, [x - 0.265, 0.82, z], [0, 0, 0.17]);
  for (const s of [-1, 1]) m.rbox(SLOT.seat2, [0.12, 0.5, 0.075], 0.03, [x - 0.275, 0.8, z + s * (sporty ? 0.2 : 0.21)], [0, 0, 0.17]);
  if (sporty) m.rbox(SLOT.seat, [0.1, 0.2, 0.24], 0.04, [x - 0.4, 1.19, z], [0, 0, 0.17]);
  else {
    for (const s of [-1, 1]) m.cyl(SLOT.chrome, 0.006, 0.006, 0.1, [x - 0.385, 1.14, z + s * 0.06], [0, 0, 0.17], 6);
    m.rbox(SLOT.seat, [0.1, 0.15, 0.24], 0.04, [x - 0.4, 1.22, z], [0, 0, 0.1], 3);
  }
  // Sitzschienen
  for (const s of [-1, 1]) m.box(SLOT.dark, [0.5, 0.03, 0.03], [x, 0.42, z + s * 0.17]);
}

/** Lage des Lenkrads (Nabe) und Neigung der Lenksäule – das Lenkrad selbst ist ein eigenes, drehbares Netz. */
export function steeringWheelPose(body: BodyStyle): { pos: V3; tilt: number } {
  const S = bodyShape(body);
  const dashDy = Math.min(0, S.F.cowlY - 0.99);
  return { pos: [0.33, 0.95 + dashDy * 0.7, -0.36], tilt: 0.36 };
}

const steeringWheels = new Map<string, THREE.BufferGeometry>();
/**
 * Lenkrad um seine Nabe (Lenksäule = x-Achse, Kranz in der y-z-Ebene), damit es sich mit der Lenkung drehen lässt.
 * Sportlenkrad: kleiner, dickerer Kranz, unten abgeflacht, rote Mittenmarkierung oben.
 */
export function steeringWheelGeometry(detail: number, sport: boolean) {
  const key = `${detail}${+sport}`;
  let g = steeringWheels.get(key);
  if (g) return g;
  const m = new Mesher(SLOTS);
  if (sport) {
    const R = 0.15;
    // Kranz ohne das untere Stück, dazu ein gerader Abschluss (abgeflacht)
    const flat = 0.62;
    // Bogen beginnt bei 0 und läuft gegen den Uhrzeigersinn: so drehen, dass die Lücke unten (270°) liegt
    m.torus(SLOT.dark, R, 0.024, [0, 0, 0], [0, Math.PI / 2, (3 * Math.PI) / 2 + flat], detail ? 28 : 16, Math.PI * 2 - flat * 2);
    const yB = -R * Math.cos(flat);
    m.cyl(SLOT.dark, 0.024, 0.024, 2 * R * Math.sin(flat), [0, yB, 0], [Math.PI / 2, 0, 0], 10);
    // rote Markierung oben (12 Uhr)
    m.rbox(SLOT.tail, [0.05, 0.03, 0.022], 0.01, [0, R, 0]);
    // drei schmale Speichen, Prallplatte mit Emblem
    for (const a of [0, Math.PI, -Math.PI / 2]) m.rbox(SLOT.gloss, [0.02, 0.03, 0.11], 0.008, [0.004, Math.sin(a) * 0.085, Math.cos(a) * 0.085], [a + Math.PI, 0, 0]);
    m.cyl(SLOT.dark, 0.05, 0.05, 0.05, [0.01, 0, 0], [0, 0, Math.PI / 2], 16);
    m.cyl(SLOT.chrome, 0.018, 0.018, 0.004, [-0.017, 0, 0], [0, 0, Math.PI / 2], 12);
  } else {
    m.torus(SLOT.dark, 0.165, 0.019, [0, 0, 0], [0, Math.PI / 2, 0], detail ? 28 : 16);
    m.rbox(SLOT.dark, [0.05, 0.1, 0.12], 0.025, [0.01, 0, 0]);
    m.rbox(SLOT.chrome, [0.008, 0.03, 0.03], 0.004, [-0.018, 0, 0]);
    for (const a of [0, Math.PI, Math.PI / 2 + Math.PI]) m.rbox(SLOT.gloss, [0.022, 0.035, 0.12], 0.008, [0.005, Math.sin(a) * 0.1, Math.cos(a) * 0.1], [a + Math.PI, 0, 0]);
  }
  g = m.build();
  steeringWheels.set(key, g);
  return g;
}

export function interiorGeometry(body: BodyStyle, detail: number, sportSeats = false, sportWheel = false, extras: { hbrake?: boolean; cage?: boolean } = {}) {
  const key = body + detail + +sportSeats + +sportWheel + +!!extras.hbrake + +!!extras.cage;
  let g = interiors.get(key);
  if (g) return g;
  const S = bodyShape(body);
  const B = S.B;
  const m = new Mesher(SLOTS);
  const W = B.width;
  const sporty = sportSeats || body === 'sport' || body === 'coupe';
  /** In flachen Autos sitzt man tiefer. */
  const k = (B.roof - 0.5) / 0.92;
  // Bodenwanne, Mitteltunnel, Schweller innen
  // Heckmotor: Boden und Tunnel enden vor der Motorraum-Trennwand
  const rearEng = REAR_ENGINE.has(body);
  m.box(SLOT.dark, rearEng ? [1.4, 0.03, 1.3] : [1.9, 0.03, 1.3], [rearEng ? 0 : -0.25, 0.4, 0]);
  m.rbox(SLOT.dark, rearEng ? [1.2, 0.16, 0.2] : [1.5, 0.16, 0.2], 0.04, [rearEng ? 0.05 : -0.2, 0.47, 0]);
  if (rearEng) m.box(SLOT.dark, [0.03, 0.42, 1.2], [-0.72, 0.62, 0]);
  for (const s of [-1, 1]) m.box(SLOT.dark, [B.seams[0] - B.seams[1], 0.1, 0.16], [(B.seams[0] + B.seams[1]) / 2, 0.42, s * (W - 0.14)]);
  // Sitze (in der Höhe an die Dachlinie angepasst)
  m.base.makeScale(1, k, 1).setPosition(0, 0.43 * (1 - k), 0);
  for (const z of [-0.36, 0.36]) seat(m, -0.02, z, sporty);
  const rx = Math.max(B.x0 + 0.66, -1.0);
  if (B.rearSeat) {
    m.rbox(SLOT.seat, [0.5, 0.13, 1.24], 0.05, [rx, 0.5, 0], [0, 0, 0.05], 3);
    m.rbox(SLOT.seat, [0.12, 0.56, 1.24], 0.05, [rx - 0.29, 0.8, 0], [0, 0, 0.22], 3);
    m.rbox(SLOT.seat2, [0.05, 0.44, 0.3], 0.02, [rx - 0.245, 0.8, 0], [0, 0, 0.22]);
    for (const z of [-0.4, 0.4]) m.rbox(SLOT.seat, [0.09, 0.13, 0.22], 0.035, [rx - 0.37, 1.12, z], [0, 0, 0.15]);
  } else {
    // Notsitze bzw. Ablage
    m.rbox(SLOT.seat2, [0.36, 0.1, 1.2], 0.04, [rx + 0.05, 0.52, 0]);
  }
  m.base.identity();
  // Mittelkonsole mit Armlehne, Schalthebel und Handbremse
  m.rbox(SLOT.dark, [0.62, 0.12, 0.2], 0.03, [0.08, 0.56, 0]);
  m.rbox(SLOT.seat2, [0.3, 0.06, 0.18], 0.025, [-0.22, 0.63 * k + 0.43 * (1 - k) + 0.04, 0]);
  m.cyl(SLOT.chrome, 0.008, 0.008, 0.1, [0.16, 0.66, 0], [0, 0, -0.2], 6);
  m.sphere(SLOT.dark, 0.028, [0.17, 0.72, 0], [1, 1.2, 1], 10);
  m.rbox(SLOT.gloss, [0.12, 0.012, 0.1], 0.004, [0.17, 0.623, 0]);
  m.rbox(SLOT.dark, [0.18, 0.03, 0.035], 0.012, [-0.02, 0.65, 0.07], [0, 0, 0.25]);
  // Niedrige Autos: Armaturenbrett und Lenkrad sitzen entsprechend tiefer unter der Scheibe
  const dashDy = Math.min(0, S.F.cowlY - 0.99);
  m.base.makeTranslation(0, dashDy, 0);
  if (body === 'mono') {
    // Weit nach vorn reichendes Armaturenbrett mit Ablage, mittiger Digitalanzeige, runden Luftdüsen
    const fx = S.F.cabinX1;
    m.rbox(SLOT.dark, [fx - 0.42, 0.2, W * 1.7], 0.07, [(fx + 0.42) / 2, 0.84, 0], undefined, 3);
    m.box(SLOT.plastic, [fx - 0.55, 0.012, W * 1.5], [(fx + 0.55) / 2, 0.955, 0], [0, 0, -0.18]);
    m.rbox(SLOT.dark, [0.1, 0.07, W * 1.62], 0.03, [0.45, 0.83, 0]);
    m.rbox(SLOT.dark, [0.22, 0.3, 0.26], 0.04, [0.5, 0.68, 0]);
    // Instrumententräger in der Mitte: Hutze, dunkles Glas, leuchtende Ziffern und Balken
    m.rbox(SLOT.dark, [0.16, 0.09, 0.36], 0.035, [0.66, 1.0, 0], [0, 0, -0.25], 3);
    m.box(SLOT.lens, [0.004, 0.06, 0.3], [0.582, 0.995, 0], [0, 0, -0.25]);
    for (const z of [-0.07, -0.03, 0.01]) m.box(SLOT.glow, [0.005, 0.03, 0.025], [0.58, 0.999, z], [0, 0, -0.25]);
    m.box(SLOT.amber, [0.005, 0.008, 0.11], [0.58, 0.975, 0.08], [0, 0, -0.25]);
    // Runde Luftdüsen außen und in der Mitte
    for (const z of [-0.7, -0.12, 0.12, 0.7]) {
      const zz = z * (W / 0.815);
      m.cyl(SLOT.gloss, 0.045, 0.045, 0.02, [0.44, 0.87, zz], [0, 0, Math.PI / 2], 16);
      m.cyl(SLOT.dark, 0.034, 0.034, 0.022, [0.436, 0.87, zz], [0, 0, Math.PI / 2], 12);
      for (const a of [-0.012, 0.012]) m.box(SLOT.gloss, [0.006, 0.004, 0.06], [0.43, 0.87 + a, zz]);
    }
    // Radio und Schalter in der Mittelkonsole, Handschuhfach
    m.rbox(SLOT.gloss, [0.015, 0.1, 0.2], 0.006, [0.39, 0.74, 0]);
    for (const z of [-0.05, 0.05]) m.cyl(SLOT.chrome, 0.018, 0.018, 0.02, [0.38, 0.71, z], [0, 0, Math.PI / 2], 10);
    m.box(SLOT.gloss, [0.004, 0.11, 0.34], [0.448, 0.76, 0.4]);
  } else {
    // Armaturenbrett: Träger, Polster, Instrumentenhutze, Mittelbildschirm, Luftdüsen, Handschuhfach
    m.rbox(SLOT.dark, [0.34, 0.2, W * 1.68], 0.07, [0.62, 0.86, 0], undefined, 3);
    m.rbox(SLOT.seat2, [0.1, 0.06, W * 1.62], 0.025, [0.455, 0.84, 0]);
    m.rbox(SLOT.dark, [0.22, 0.3, 0.26], 0.04, [0.5, 0.68, 0]);
    m.rbox(SLOT.dark, [0.16, 0.1, 0.36], 0.04, [0.52, 0.985, -0.36], [0, 0, -0.12], 3);
    for (const z of [-0.43, -0.29]) {
      m.cyl(SLOT.gloss, 0.058, 0.058, 0.01, [0.455, 0.975, z], [0, 0, Math.PI / 2 - 0.2], 18);
      m.cyl(SLOT.glow, 0.048, 0.048, 0.012, [0.452, 0.975, z], [0, 0, Math.PI / 2 - 0.2], 18);
      m.box(SLOT.tailBar, [0.004, 0.04, 0.004], [0.444, 0.985, z + 0.012], [0.5, 0, -0.2]);
    }
    m.rbox(SLOT.gloss, [0.02, 0.12, 0.24], 0.008, [0.445, 0.93, 0.02], [0, 0, -0.15]);
    m.box(SLOT.lens, [0.004, 0.095, 0.21], [0.434, 0.93, 0.02], [0, 0, -0.15]);
    m.box(SLOT.glow, [0.005, 0.012, 0.19], [0.4335, 0.965, 0.02], [0, 0, -0.15]);
    for (const z of [-0.68, 0.24, 0.68]) m.rbox(SLOT.gloss, [0.02, 0.05, 0.12], 0.008, [0.447, 0.88, z * (W / 0.9)]);
    m.rbox(SLOT.gloss, [0.015, 0.1, 0.2], 0.006, [0.39, 0.74, 0]);
    for (const z of [-0.05, 0.05]) m.cyl(SLOT.chrome, 0.018, 0.018, 0.02, [0.38, 0.71, z], [0, 0, Math.PI / 2], 10);
    m.box(SLOT.gloss, [0.004, 0.11, 0.34], [0.448, 0.76, 0.4]);
  }
  // Lenksäule und Lenkstockhebel (das Lenkrad selbst ist ein eigenes, drehbares Netz: steeringWheelGeometry)
  m.base.identity();
  const { pos: sw, tilt } = steeringWheelPose(body);
  m.base.copy(mat(sw, [0, 0, -tilt]));
  m.cyl(SLOT.dark, 0.03, 0.035, 0.26, [0.14, 0, 0], [0, 0, Math.PI / 2], 10);
  for (const s of [-1, 1]) m.rbox(SLOT.dark, [0.015, 0.015, 0.13], 0.005, [0.07, 0.01, s * 0.11], [s * 0.2, 0, 0]);
  m.base.identity();
  // Pedale
  for (const [z, w, y] of [[-0.47, 0.05, 0.47], [-0.36, 0.06, 0.48], [-0.25, 0.045, 0.45]] as const) {
    m.rbox(SLOT.chrome, [0.02, 0.08, w], 0.006, [0.72, y, z], [0, 0, -0.5]);
    m.box(SLOT.dark, [0.012, 0.16, 0.012], [0.75, y + 0.09, z], [0, 0, -0.3]);
  }
  // Seitenverkleidung hinten, Hutablage bzw. Laderaumboden, Dachhimmel
  const d1 = B.seams[1];
  const back = Math.max(B.x0 + 0.1, B.tail + 0.8);
  if (d1 - back > 0.2 && !REAR_ENGINE.has(body)) for (const s of [-1, 1]) m.rbox(SLOT.seat2, [d1 - back, 0.18, 0.03], 0.012, [(d1 + back) / 2, S.beltY(d1) - 0.09, s * (S.width(back) - 0.1)]);
  if (body === 'wagon' || body === 'hatch') {
    const xa = B.tail + 0.5;
    const xb = rx - 0.4;
    m.box(SLOT.dark, [Math.max(0.1, xb - xa), 0.03, 1.24], [(xa + xb) / 2, 0.72, 0]);
  } else {
    const xa = B.x0 + B.bowR - 0.02;
    const xb = rx - 0.36;
    m.box(SLOT.dark, [Math.max(0.1, xb - xa), 0.02, S.cabinBase(xa) * 1.9], [(xa + xb) / 2, S.beltY(xa) - 0.01, 0]);
  }
  // Innenspiegel
  m.rbox(SLOT.dark, [0.02, 0.05, 0.2], 0.01, [B.x2 + 0.16, B.roof - 0.1, 0]);
  // Hydraulische Handbremse: hoher Hebel neben dem Schalthebel (zum Fahrer geneigt), roter Griff, Ausgleichsbehälter
  if (extras.hbrake) {
    // hoch aufragend, damit er aus dem Cockpit rechts neben dem Lenkrad zu sehen ist
    m.tube(SLOT.chrome, [[0.13, 0.6, -0.1], [0.1, 0.78, -0.13], [0.07, 0.93, -0.17]], 0.012, 8);
    m.rbox(SLOT.tail, [0.045, 0.1, 0.045], 0.016, [0.065, 0.97, -0.175], [0.25, 0, -0.18]);
    m.rbox(SLOT.dark, [0.12, 0.05, 0.08], 0.015, [0.14, 0.6, -0.1]);
    m.cyl(SLOT.lens, 0.018, 0.018, 0.06, [0.18, 0.66, -0.1], undefined, 10);
  }
  // Überrollkäfig: Hauptbügel hinter den Vordersitzen, Bügel entlang der A-Säulen, Dach- und Türstreben, Diagonale.
  // Die Rohre folgen der Innenseite der Fahrgastzelle (unter der Gürtellinie die Seitenwand, darüber das Dachprofil).
  if (extras.cage) {
    const zAt = (x: number, y: number) => {
      const yb = S.beltY(x);
      if (y <= yb) return Math.max(0.3, S.sideZ(Math.min(B.seams[0], Math.max(B.seams[1], x)), y) - 0.11);
      const yt = S.roofY(x);
      const wb = S.cabinBase(x);
      const wr = wb - B.tumble * Math.min(1, Math.max(0, (yt - yb) / (B.roof - yb)));
      return Math.max(0.25, wb + (wr - wb) * Math.min(1, (y - yb) / Math.max(0.05, yt - yb)) - 0.09);
    };
    const topY = (x: number) => S.roofY(x) - 0.075;
    const xh = -0.5;
    const yh = topY(xh);
    // vorn: am Fuß der Frontscheibe beginnen und ihr unter dem Glas bis zur Dachkante folgen
    const xa0 = S.F.cabinX1 - 0.12;
    const ya0 = S.beltY(xa0) + 0.03;
    const xa1 = B.x2 - 0.06;
    const ya1 = topY(xa1);
    const p = (x: number, y: number, s: number, dz = 0): V3 => [x, y, s * (zAt(x, y) - dz)];
    for (const s of [-1, 1]) {
      m.tube(SLOT.chrome, [p(xh, 0.43, s), p(xh, S.beltY(xh), s), p(xh, yh - 0.1, s), p(xh, yh, s, 0.08)], 0.02, 6);
      m.tube(SLOT.chrome, [p(xa0, 0.6, s), p(xa0, ya0, s), p((xa0 + xa1) / 2 - 0.04, (ya0 + ya1) / 2, s), p(xa1, ya1, s, 0.06)], 0.018, 6);
      m.tube(SLOT.chrome, [p(xh, yh, s, 0.08), p(xa1, ya1, s, 0.06)], 0.018, 6);
      m.tube(SLOT.chrome, [p(xh, 0.5, s), p(xa0 - 0.05, 0.64, s)], 0.016, 6);
      // Streben nach hinten
      const xr = Math.max(B.x0 + 0.45, xh - 0.85);
      m.tube(SLOT.chrome, [p(xh, yh - 0.04, s, 0.07), [xr, S.beltY(xr) - 0.05, s * Math.max(0.3, zAt(xr, S.beltY(xr) - 0.05) - 0.05)]], 0.016, 6);
    }
    m.tube(SLOT.chrome, [p(xh, yh, -1, 0.08), p(xh, yh, 1, 0.08)], 0.02, 6);
    m.tube(SLOT.chrome, [p(xh, 0.46, -1), p(xh, yh - 0.03, 1, 0.1)], 0.017, 6);
  }
  g = m.build();
  interiors.set(key, g);
  return g;
}
