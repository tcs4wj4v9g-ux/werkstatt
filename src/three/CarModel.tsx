import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import * as THREE from 'three';
import { COMPONENT_MAP, defOf, engineOf } from '../game/data/components';
import { cylinderSlots, ENGINES, isV } from '../game/data/engines';
import { dirtLevel, shineLevel, visibleDirt } from '../game/detail';
import { PARTS } from '../game/data/parts';
import { beneath, blockersRemoved, installReady, removable } from '../game/repair';
import { useGame } from '../game/store';
import type { BodyStyle, CarInstance, FluidId, ToolId, VisualTune, ZoneId } from '../game/types';
import { CAR_MODELS, REAR_ENGINE } from '../game/data/cars';
import { REAR_BAY } from './player';
import { BODY_SPECS, carGeometry, doorHinge } from './carGeometry';
import { plateTexture } from './textures';
import { doorTrimGeometry, interiorGeometry, lookOf, plateGeometry, RIM_COLOR, SLOT, steeringWheelGeometry, steeringWheelPose, TIRE_MARK, trimGeometry, wheelGeometry, type RimStyle, type TireLook } from './carParts';
import { TEST_MODE, useGfxSettings } from './gfx';
import { dropOf } from '../game/data/visual';
import { fastenerText } from '../game/data/tools';
import { Mesher } from './mesher';
import { junkPartPrice } from '../game/motor';
import { bayMaterials, beltGeometry, camGeometry, chainGeometry, crankGeometry, engineDecor, exhaustGeometry, intakeGeometry, mainCapsGeometry, oilPumpGeometry, pistonGeometry, V_PIVOT, V_TILT, bankTilt } from './engineBay';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Selbst gebautes Fahrzeug (keine Markenlogos, kein Fremdmodell). Fahrtrichtung = +X.
// Mit `handlers` wird das Modell interaktiv (Werkstatt), sonst reine Anzeige.

export interface CarHandlers {
  onHood(): void;
  /** Tipp auf Karosserie oder Motorblock; `zone` = getroffener Karosseriebereich. */
  onBody(zone?: ZoneId): void;
  onComponent(id: string): void;
  onBolt(id: string, index: number): void;
  onConnector(id: string): void;
  onFluid(id: FluidId): void;
  /** Entlüfternippel am Bremssattel. */
  onBleed(side: 'fl' | 'fr'): void;
  /** Vordertür am Griff öffnen/schließen (0 = links, 1 = rechts). */
  onDoor?(side: number): void;
  /** Schrottauto: optisches Anbauteil abschrauben. */
  onVisual?(field: keyof VisualTune): void;
}

interface Props {
  body: BodyStyle;
  color: string;
  car?: CarInstance;
  handlers?: CarHandlers;
  /** Aktives Werkzeug – bestimmt, welche Teile gerade bedienbar sind. */
  tool?: ToolId;
  /** 'simple' lässt Motorraum, Schrauben und Bremsenteile weg (Hof, Waschplatz, Markt). */
  lod?: 'full' | 'simple';
  steer?: React.MutableRefObject<number>;
  /** Kamera sitzt im Auto (Cockpit): Scheiben von innen fast klar statt getönt. */
  inside?: boolean;
  /** Drehwinkel der Räder vorn/hinten (rad) – auf der Probefahrt rollen sie mit (hinten auch durchdrehend oder blockiert). */
  spin?: React.MutableRefObject<{ f: number; r: number }>;
  /** Motorhaube auch in der einfachen Darstellung bedienbar (Auto auf einer Hebebühne, aber gerade nicht in Arbeit). */
  hoodTap?: boolean;
  /** Modell für Front, Felgen und Auspuff, falls kein `car` übergeben wird. */
  modelId?: string;
}

type V3 = [number, number, number];
const REACH = 4.2;
const GhostCtx = createContext<'normal' | 'ghost' | 'defect'>('normal');

/** Material, das sich je nach Zustand (normal / Platzhalter / bekannter Defekt) umfärbt. */
function Mat({ color, metal = 0.2, rough = 0.6 }: { color: string; metal?: number; rough?: number }) {
  const mode = useContext(GhostCtx);
  if (mode === 'ghost') return <meshBasicMaterial color="#39e06f" transparent opacity={0.4} depthWrite={false} />;
  return (
    <meshStandardMaterial
      color={color}
      metalness={metal}
      roughness={rough}
      emissive={mode === 'defect' ? '#ff2a1a' : '#000000'}
      emissiveIntensity={mode === 'defect' ? 0.6 : 0}
    />
  );
}

const ghostBayMats: Record<string, THREE.Material[]> = {};
/** Motorraum-Netz mit mehreren Materialien, das sich wie `Mat` umfärbt (Platzhalter grün, bekannter Defekt rot). */
function BayMesh(props: Omit<ComponentProps<'mesh'>, 'material'>) {
  const mode = useContext(GhostCtx);
  let mats = bayMaterials();
  if (mode !== 'normal') {
    ghostBayMats[mode] ??=
      mode === 'ghost'
        ? mats.map(() => new THREE.MeshBasicMaterial({ color: '#39e06f', transparent: true, opacity: 0.4, depthWrite: false }))
        : mats.map((m) => {
            const c = (m as THREE.MeshStandardMaterial).clone();
            c.emissive = new THREE.Color('#ff2a1a');
            c.emissiveIntensity = 0.6;
            return c;
          });
    mats = ghostBayMats[mode];
  }
  return <mesh {...props} material={mats} />;
}

const tooFar = () => useGame.getState().say('Zu weit weg – geh näher heran.', true);
const tap = (fn: (e: ThreeEvent<MouseEvent>) => void) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  if (e.delta > 10) return; // war ein Kameraschwenk, kein Tipp
  if (e.distance > REACH) return tooFar();
  fn(e);
};

const liveId = (o: THREE.Object3D | null): string | undefined => (o ? o.userData.liveId ?? liveId(o.parent) : undefined);
/** Bauteil, das jetzt herausgenommen werden könnte – egal, welches Werkzeug gerade in der Hand ist. */
const readyId = (o: THREE.Object3D | null): string | undefined => (o ? o.userData.readyId ?? readyId(o.parent) : undefined);
/**
 * Tipp auf einen Einbau-Platzhalter. Liegt dahinter ein gerade bedienbares
 * Teil (oder dessen Schraube), das unter diesem Platzhalter verbaut ist, hat
 * es Vorrang – so verdeckt ein Platzhalter nie das Teil darunter.
 */
const ghostTap = (car: CarInstance, id: string, fn: () => void) => (e: ThreeEvent<MouseEvent>) => {
  // Das gilt auch, wenn gerade das falsche Werkzeug in der Hand ist (z. B. noch die Ratsche vom Pleuellager, wenn
  // man den Kolben herausnehmen will): Dann sagt der Tipp aufs Teil, womit es geht – statt dass der Platzhalter
  // darüber unbemerkt wieder eingebaut wird.
  const under = beneath(car, id);
  if (e.intersections.some((i) => under.includes(liveId(i.object) ?? readyId(i.object) ?? ''))) return;
  tap(fn)(e);
};

/** Platzhalter schweben etwas neben der Einbauposition, damit das Teil darunter erreichbar bleibt. */
const GHOST_LIFT: Record<string, number> = { valve_cover: 0.14, valve_cover_b: 0.14, cyl_head: 0.1, gearbox: -0.3, caliper_fl: 0.12, caliper_fr: 0.12, caliper_rl: 0.12, caliper_rr: 0.12, oil_pan: -0.14, engine_cover: 0.36, charge_pipe: 0.12 };

type Axis = 'y' | 'y-' | 'z+' | 'z-' | 'x+';
const AXIS_ROT: Record<Axis, V3> = {
  y: [0, 0, 0],
  'y-': [Math.PI, 0, 0],
  'z+': [Math.PI / 2, 0, 0],
  'z-': [-Math.PI / 2, 0, 0],
  'x+': [0, 0, -Math.PI / 2],
};

/** Unsichtbares Material: wird nicht gezeichnet, bleibt aber antippbar. */
const HIT_MAT = new THREE.MeshBasicMaterial({ visible: false });
const HIT_GEO = new THREE.SphereGeometry(1, 8, 6);
let boltGeo: THREE.BufferGeometry | null = null;
/** Sechskantkopf mit Bund als ein Netz. */
function boltGeometry() {
  if (!boltGeo) {
    const m = new Mesher(1);
    m.cyl(0, 0.019, 0.02, 0.03, [0, 0, 0], undefined, 6);
    m.cyl(0, 0.026, 0.027, 0.006, [0, -0.012, 0], undefined, 12);
    boltGeo = m.build();
  }
  return boltGeo;
}
let slotGeo: THREE.BufferGeometry | null = null;
/** Schlitzschraube mit Kreuzschlitz (für den Schraubendreher): runder, flacher Kopf. */
function slotGeometry() {
  if (!slotGeo) {
    const m = new Mesher(2);
    m.cyl(0, 0.021, 0.023, 0.014, [0, -0.006, 0], undefined, 16);
    m.box(1, [0.034, 0.006, 0.006], [0, 0.002, 0]);
    m.box(1, [0.006, 0.006, 0.034], [0, 0.002, 0]);
    slotGeo = m.build();
  }
  return slotGeo;
}
let nutGeo: THREE.BufferGeometry | null = null;
/** Große Sechskantmutter mit Bund (für den Schraubenschlüssel). */
function nutGeometry() {
  if (!nutGeo) {
    const m = new Mesher(1);
    m.cyl(0, 0.026, 0.026, 0.022, [0, -0.004, 0], undefined, 6);
    m.cyl(0, 0.031, 0.031, 0.006, [0, -0.014, 0], undefined, 16);
    nutGeo = m.build();
  }
  return nutGeo;
}
const SLOT_DARK = new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.8 });
const BOLT_MATS = {
  tight: new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 0.9, roughness: 0.25 }),
  loose: new THREE.MeshStandardMaterial({ color: '#e8c35a', metalness: 0.9, roughness: 0.25 }),
  shaft: new THREE.MeshStandardMaterial({ color: '#8d9399', metalness: 0.9, roughness: 0.4 }),
};

/** Unsichtbare Trefferfläche für kleine Teile. */
const Hit = ({ r = 0.046 }: { r?: number }) => <mesh geometry={HIT_GEO} material={HIT_MAT} scale={r} />;

const rbCache = new Map<string, THREE.BufferGeometry>();
/** Quader mit gerundeten Kanten (Geometrie wird je Abmessung nur einmal erzeugt). */
/** Stab zwischen zwei Punkten (Lenker, Spurstange, Rohr). */
function Bar({ a, b, r, children }: { a: V3; b: V3; r: number; children: ReactNode }) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return (
    <mesh position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]} quaternion={q}>
      <cylinderGeometry args={[r, r, len, 10]} />
      {children}
    </mesh>
  );
}

function RB({ s, r = 0.012, p, rot, children }: { s: V3; r?: number; p?: V3; rot?: V3; children: ReactNode }) {
  const key = `${s.join()}:${r}`;
  let g = rbCache.get(key);
  if (!g) rbCache.set(key, (g = new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.max(0.001, Math.min(r, Math.min(...s) / 2 - 0.0005)))));
  return (
    <mesh geometry={g} position={p} rotation={rot}>
      {children}
    </mesh>
  );
}
const noRay = () => null;
/** Unsichtbarer Körper, der Tipps abfängt (hinter fest verbauten Motorteilen). */
/** Strahl trifft nur von oben (Treffer auf der Unterseite werden verworfen) – für Körper, die von unten nicht im Weg sein sollen. */
function raycastFromAbove(this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
  const before = hits.length;
  THREE.Mesh.prototype.raycast.call(this, rc, hits);
  for (let i = hits.length - 1; i >= before; i--) if (hits[i].face && hits[i].face!.normal.y < -0.5) hits.splice(i, 1);
}
const Proxy = ({ s, p, fromAbove = false }: { s: V3; p: V3; fromAbove?: boolean }) => (
  <mesh position={p} raycast={fromAbove ? raycastFromAbove : THREE.Mesh.prototype.raycast}>
    <boxGeometry args={s} />
    <primitive object={HIT_MAT} attach="material" />
  </mesh>
);
/** Geneigte Zylinderbank eines V-Motors. */
const BankTilt = createContext(V_TILT);
function Bank({ bank, children }: { bank: number; children: ReactNode }) {
  const tilt = useContext(BankTilt);
  if (!bank) return <>{children}</>;
  return (
    <group position={[0, V_PIVOT, 0]} rotation={[bank * tilt, 0, 0]}>
      <group position={[0, -V_PIVOT, 0]}>{children}</group>
    </group>
  );
}

/** Schraube: 2 = fest, 1 = gelöst (steht sichtbar heraus), 0 = entfernt (grüne Markierung am Gewinde). */
function Bolt({ pos, axis = 'y', state, live, label, onTap, kind = 'ratchet', tools }: { pos: V3; axis?: Axis; state: number; live?: string; label: string; onTap?: () => void; kind?: 'ratchet' | 'wrench' | 'screwdriver'; tools?: string }) {
  const text = `${label} (${state === 2 ? 'fest' : state === 1 ? 'gelöst' : 'entfernt'})${tools ? ` · ${tools}` : ''}`;
  const head = useRef<THREE.Group>(null);
  const targetY = state === 1 ? 0.03 : 0.012;
  // Neu eingesetzte Schraube beginnt weiter draußen und wird hineingedreht.
  const prev = useRef(state);
  const fresh = useRef(false);
  if (prev.current !== state) {
    if (prev.current === 0 && state > 0) fresh.current = true;
    prev.current = state;
  }
  // Lösen dreht gegen den Uhrzeigersinn heraus, Eindrehen und Festziehen im Uhrzeigersinn hinein (Blick auf den Kopf).
  useFrame((_, dt) => {
    const h = head.current;
    if (!h) return;
    if (fresh.current) {
      fresh.current = false;
      if (!TEST_MODE) h.position.y = 0.052;
    }
    const d = targetY - h.position.y;
    if (Math.abs(d) < 0.0004) return;
    const step = TEST_MODE ? d : d * Math.min(1, dt * 9);
    h.position.y += step;
    h.rotation.y += step * 260;
  });
  return (
    <group position={pos} rotation={AXIS_ROT[axis]} userData={{ liveId: live, label: onTap ? text : undefined }} onClick={onTap && tap(onTap)}>
      {state > 0 ? (
        <group ref={head} position={[0, 0.012, 0]} rotation={[state === 1 ? 0.22 : 0, 0, 0]}>
          {kind === 'screwdriver' ? (
            <mesh geometry={slotGeometry()} material={[state === 1 ? BOLT_MATS.loose : BOLT_MATS.tight, SLOT_DARK]} />
          ) : (
            <mesh geometry={kind === 'wrench' ? nutGeometry() : boltGeometry()} material={state === 1 ? BOLT_MATS.loose : BOLT_MATS.tight} />
          )}
          {state === 1 && (
            <mesh position={[0, -0.025, 0]} material={BOLT_MATS.shaft}>
              <cylinderGeometry args={[0.009, 0.009, 0.03, 6]} />
            </mesh>
          )}
        </group>
      ) : (
        <mesh position={[0, 0.004, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.008, 12]} />
          <meshBasicMaterial color="#39e06f" transparent opacity={0.8} />
        </mesh>
      )}
      {/* Herausgedrehte Schraube: kleinere Trefferzone, damit das leere Loch das Bauteil selbst nicht verdeckt */}
      {onTap && <Hit r={state > 0 ? 0.046 : 0.026} />}
    </group>
  );
}

/** Elektrischer Stecker: aufgesteckt sitzt er am Bauteil, abgezogen hängt er sichtbar daneben. */
function Connector({ pos, off, connected, label, onTap }: { pos: V3; off: V3; connected: boolean; label: string; onTap?: () => void }) {
  const p: V3 = connected ? pos : [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]];
  const ref = useRef<THREE.Group>(null);
  const start = useRef(true);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (start.current || TEST_MODE) {
      g.position.set(...p);
      start.current = false;
      return;
    }
    if (Math.abs(g.position.x - p[0]) + Math.abs(g.position.y - p[1]) + Math.abs(g.position.z - p[2]) < 0.0005) return;
    g.position.lerp(tmpV.set(...p), Math.min(1, dt * 10));
  });
  return (
    <group ref={ref} position={p} userData={{ label: onTap ? `Stecker ${label} (${connected ? 'verbunden' : 'abgezogen'})` : undefined }} onClick={onTap && tap(onTap)}>
      <RB s={[0.045, 0.03, 0.04]} r={0.007}>
        <meshStandardMaterial color={connected ? '#3a3f46' : '#e3a81c'} roughness={0.6} />
      </RB>
      <mesh position={[0, 0.018, 0]}>
        <boxGeometry args={[0.02, 0.008, 0.026]} />
        <meshStandardMaterial color={connected ? '#5a6068' : '#f0c040'} roughness={0.5} />
      </mesh>
      {/* Kabelschwanz */}
      <mesh position={[0, -0.03, 0]} raycast={noRay}>
        <cylinderGeometry args={[0.006, 0.006, 0.04, 5]} />
        <meshStandardMaterial color="#111214" roughness={0.9} />
      </mesh>
      {onTap && <Hit r={0.04} />}
    </group>
  );
}

const tmpV = new THREE.Vector3();
/** Schrauben der Hauptlagerdeckel: je Deckel zwei. */
function mainBolts(e: ReturnType<typeof engineOf>): V3[] {
  const xs = [...new Set(cylinderSlots(e).map((c) => c.x))];
  const pts = [xs[0] - 0.08, ...xs.slice(0, -1).map((x, i) => (x + xs[i + 1]) / 2), xs[xs.length - 1] + 0.08];
  return pts.flatMap((x) => [-0.07, 0.07].map((z) => [x, 0.286, z] as V3));
}
const UNDER = new Set(['oil_pan', 'oil_pan_gasket', 'bearing', 'drain_plug', 'gearbox', 'dpf']);
/** Richtung, in die ein Teil beim Ausbau herausgenommen wird. */
const pullAxis = (id: string): V3 => (/_[fr]l$/.test(id) ? [0, 0, -1] : /_[fr]r$/.test(id) ? [0, 0, 1] : id === 'belt' ? [1, 0, 0] : UNDER.has(id) ? [0, -1, 0] : [0, 1, 0]);
const DURATION = 0.26;

/**
 * Weicher Übergang beim Aus- und Einbau: Das Teil wird sichtbar herausgezogen bzw. eingesetzt,
 * statt schlagartig zu verschwinden oder aufzutauchen.
 */
function PartAnim({ installed, axis, real, ghost }: { installed: boolean; axis: V3; real: ReactNode; ghost: ReactNode }) {
  const [st, setSt] = useState({ installed, leaving: false });
  const ref = useRef<THREE.Group>(null);
  const t = useRef(1);
  if (st.installed !== installed) {
    t.current = TEST_MODE ? 1 : 0;
    setSt({ installed, leaving: !installed && !TEST_MODE });
  }
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g || t.current >= 1) return;
    t.current = Math.min(1, t.current + dt / DURATION);
    const k = t.current * t.current * (3 - 2 * t.current);
    const d = st.leaving ? k * 0.2 : (1 - k) * 0.16;
    g.position.set(axis[0] * d, axis[1] * d, axis[2] * d);
    g.scale.setScalar(st.leaving ? 1 - k * 0.2 : 1);
    if (t.current >= 1) {
      g.position.set(0, 0, 0);
      g.scale.setScalar(1);
      if (st.leaving) setSt({ installed, leaving: false });
    }
  });
  return <group ref={ref}>{st.leaving || installed ? real : ghost}</group>;
}

const COVER_BOLTS: V3[] = [1.0, 1.3, 1.6].flatMap((x) => [-0.15, 0.15].map((z) => [x, 0.78, z] as V3));
/** Ventildeckelschrauben einer Bank beim V-Motor (vier je Deckel). */
// Beim Boxer liegen die Enden des Deckels hinter Riemen, Wasserpumpe und Peilstab: dort alle vier Schrauben in der Mitte des Deckels,
// von den schrägen Seitenansichten mit dem Kopf zur Kamera
const bankBolts = (bank: number, cylinders: number, boxer = false): V3[] =>
  (boxer ? [[1.0, 0.17], [1.4, 0.17], [1.08, 0.09], [1.32, 0.09]] : [[0.975, 0.18], [1.635, 0.18], [0.985, 0.03], [cylinders === 8 ? 1.35 : 1.25, 0.03]]).map(([x, z]) => [x, 0.78, bank * z] as V3);
const WX = 1.38; // Radmitte vorn/hinten (±)
const WHEEL_FRONT = WX;
const WZ = 0.8;
const WY = 0.33;
const DIRT = new THREE.Color('#5b4a36');
const RUST = new THREE.Color('#6a3414');
const FOAM = new THREE.Color('#f4f6f8');

/** Karosseriebereich zu einem Punkt in Fahrzeugkoordinaten. */
export function zoneAt(x: number, y: number, z: number): ZoneId {
  if (y > 1.02 && x < 0.85 && x > -2.25) return 'top';
  if (x > 1.0) return 'front';
  if (x < -1.35) return 'rear';
  return z < 0 ? 'left' : 'right';
}

const wheelMats = new Map<string, THREE.Material[]>();
/** Materialien eines Rads: Reifen, Felge (mit Schmutz), dunkel, Felgenbett. */
function wheelMaterials(style: RimStyle, dirt: number, mode: 'normal' | 'ghost' | 'defect', color?: string, tire: TireLook = 'stock') {
  const key = `${style}:${dirt}:${mode}:${color ?? ''}:${tire}`;
  let m = wheelMats.get(key);
  if (!m) {
    if (mode === 'ghost') {
      const g = new THREE.MeshBasicMaterial({ color: '#39e06f', transparent: true, opacity: 0.4, depthWrite: false });
      m = [g, g, g, g, g];
    } else {
      const em = mode === 'defect' ? { emissive: new THREE.Color('#ff2a1a'), emissiveIntensity: 0.6 } : {};
      const rim = new THREE.Color(color ?? RIM_COLOR[style]).lerp(DIRT, dirt * 0.8);
      m = [
        // Reifen: Semi-Slicks glänzen leicht, Driftreifen sind abgefahren-grau, Schotterreifen staubig
        new THREE.MeshStandardMaterial({ color: new THREE.Color(tire === 'drift' ? '#232427' : '#131415').lerp(DIRT, dirt * 0.35 + (tire === 'gravel' ? 0.18 : 0)), roughness: tire === 'semislick' ? 0.55 : 0.92, ...em }),
        new THREE.MeshStandardMaterial({ color: rim, metalness: style === 'steel' ? 0.55 : 0.95, roughness: (style === 'steel' ? 0.42 : 0.2) + dirt * 0.6, side: THREE.DoubleSide, ...em }),
        new THREE.MeshStandardMaterial({ color: '#16171a', metalness: 0.5, roughness: 0.6, ...em }),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#9aa0a7').lerp(DIRT, dirt * 0.7), metalness: 0.9, roughness: 0.32 + dirt * 0.5, side: THREE.DoubleSide, ...em }),
        // Flankenmarkierung der Reifenart
        new THREE.MeshStandardMaterial({ color: new THREE.Color(TIRE_MARK[tire]?.color ?? '#ffffff').lerp(DIRT, dirt * 0.5), roughness: 0.6, side: THREE.DoubleSide, ...em }),
      ];
    }
    wheelMats.set(key, m);
  }
  return m;
}

/** Rad als ein einziges Netz. `out` = Außenseite (+1/-1); `lugs` = Zier-Radschrauben (nicht demontierbare Räder). */
function WheelMeshes({ out, dirt = 0, style = 'double5', lugs = false, size = 0, color, tire = 'stock' }: { out: number; dirt?: number; style?: RimStyle; lugs?: boolean; size?: number; color?: string; tire?: TireLook }) {
  const mode = useContext(GhostCtx);
  const detail = useGfxSettings().detail;
  return <mesh geometry={wheelGeometry(style, detail, lugs, size, tire)} material={wheelMaterials(style, Math.round(dirt * 5) / 5, mode, color, tire)} rotation={[(out * Math.PI) / 2, 0, 0]} castShadow />;
}

/** Färbt die Karosserie-Eckpunkte je Bereich: Lackfarbe, Schmutz, Schaum, Rostflecken. */
function tint(geo: THREE.BufferGeometry, car: CarInstance | undefined, base: string, offsetX = 0, offsetY = 0, offsetZ = 0) {
  const pos = geo.getAttribute('position');
  let attr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!attr) {
    attr = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    geo.setAttribute('color', attr);
  }
  const c = new THREE.Color();
  const baseColor = new THREE.Color(base);
  // Beulen: Ursprungsform merken (die Geometrie ist eine eigene Kopie je Auto) und je Bereich eindrücken
  let orig = geo.userData.orig as Float32Array | undefined;
  if (!orig) {
    orig = geo.userData.orig = Float32Array.from(pos.array as Float32Array);
    geo.userData.origN = Float32Array.from(geo.getAttribute('normal').array as Float32Array);
  }
  const dent = (zn: ZoneId) => (car ? car.zones[zn]?.dent ?? 0 : 0);
  const dF = dent('front');
  const dR = dent('rear');
  const dL = dent('left');
  const dRt = dent('right');
  const dented = dF + dR + dL + dRt > 0;
  const wasDented = !!geo.userData.dented;
  for (let i = 0; i < pos.count; i++) {
    const x = orig[i * 3] + offsetX;
    const y = orig[i * 3 + 1] + offsetY;
    const z = orig[i * 3 + 2] + offsetZ;
    // Delle: weich und großflächig (niedrige Frequenz), je Bereich gewichtet
    const n = 0.5 + 0.5 * Math.sin(x * 5.3 + y * 3.1) * Math.sin(y * 4.7 + z * 2.3 + 1.1);
    let dx = 0;
    let dz = 0;
    let hit = 0;
    if (dented && y < 1.0) {
      const wF = THREE.MathUtils.smoothstep(x, 0.95, 1.75) * dF;
      const wR = THREE.MathUtils.smoothstep(-x, 1.3, 2.0) * dR;
      const along = THREE.MathUtils.smoothstep(x, -1.7, -1.2) * (1 - THREE.MathUtils.smoothstep(x, 0.8, 1.25));
      const wS = THREE.MathUtils.smoothstep(Math.abs(z), 0.6, 0.82) * along * (z < 0 ? dL : dRt);
      dx += -wF * 0.06 * (0.5 + 0.5 * n) + wR * 0.055 * (0.5 + 0.5 * n);
      dz += Math.sign(z) * -wS * 0.035 * (0.35 + 0.65 * n);
      hit = Math.max(wF, wR, wS) * n;
    }
    if (dented || wasDented) pos.setXYZ(i, orig[i * 3] + dx, orig[i * 3 + 1], orig[i * 3 + 2] + dz);
    c.copy(baseColor);
    if (car) {
      const zone = car.zones[zoneAt(x, y, z)];
      if (zone.paint) c.set(zone.paint);
      // Folie: Rennstreifen über Haube, Dach und Heck, Seitenstreifen, zweifarbiges Dach
      const w = car.visual?.wrap;
      if (w && w !== 'none') {
        const wc = car.visual?.wrapColor ?? (c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? '#16181d' : '#f2f3f5');
        const az = Math.abs(z);
        if ((w === 'stripes' && az > 0.06 && az < 0.2 && y > 0.85) || (w === 'side' && az > 0.75 && y > 0.6 && y < 0.67) || (w === 'twotone' && y > 1.0)) c.set(wc);
      }
      // Rost sitzt fleckig, bevorzugt unten an Schwellern und Radläufen.
      if (zone.rust > 0) {
        const n = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 3.3) * Math.sin(y * 13.7 + x * 2.9);
        if (n + (y < 0.6 ? 0.25 : 0) > 1.05 - zone.rust * 0.95) c.lerp(RUST, 0.85);
      }
      // Kratzer: feine, schräge Riefen nur in der tiefsten Stelle der Delle (Lack bis auf die Grundierung abgeschabt)
      if (hit > 0.25) {
        const sc = Math.sin(x * 47 + y * 29 + z * 11) * Math.sin(x * 13 - y * 41 + z * 7);
        if (sc > 0.86 - hit * 0.25) c.lerp(SCRATCH, Math.min(0.7, 0.25 + hit * 0.5));
        else c.multiplyScalar(1 - hit * 0.12);
      }
      if (zone.step === 2) c.lerp(FOAM, 0.7);
      else c.lerp(DIRT, visibleDirt(zone) * (y < 0.7 ? 0.85 : 0.6));
    }
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
  if (dented || wasDented) {
    pos.needsUpdate = true;
    // ausgebeult: die ursprünglichen (gestalteten) Normalen zurück, sonst aus der eingedrückten Form neu berechnen
    if (dented) geo.computeVertexNormals();
    else {
      const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
      (nrm.array as Float32Array).set(geo.userData.origN as Float32Array);
      nrm.needsUpdate = true;
    }
    geo.userData.dented = dented;
  }
}
const SCRATCH = new THREE.Color('#a7a9ad');

/** Lack nur außen: Von innen gesehen (offene Tür, Radhaus, Dachhimmel) ist das Blech dunkel verkleidet. */
function darkInside<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.035);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (!gl_FrontFacing) { metalnessFactor = 0.0; roughnessFactor = 0.95; }');
  };
  m.customProgramCacheKey = () => 'dark-inside';
  return m;
}

/** Leuchtenglas mit feiner Riffelung (Prismen) – streut Spiegelungen wie ein echter Reflektor. `amount` = Stärke. */
function lampGlass<T extends THREE.MeshStandardMaterial>(m: T, amount: number): T {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        vec2 q = vec2(vObj.z * 460.0, vObj.y * 330.0);
        // Aus der Ferne ausblenden, sonst flimmert die Riffelung
        float fade = 1.0 - smoothstep(0.8, 2.6, fwidth(q.x) + fwidth(q.y));
        normal = normalize(normal + vec3(sin(q.x), sin(q.y), 0.0) * ${amount.toFixed(2)} * fade);
      }`,
    );
  };
  m.customProgramCacheKey = () => 'lamp-glass' + amount;
  return m;
}

/** Kennzeichentext aus der Fahrzeugkennung (gleiches Auto, gleiches Schild). */
function plateText(id: string) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 1e9;
  const L = 'ABCDEFGHKLMNPRSTUVWXYZ';
  return `GK ${L[h % L.length]}${L[Math.floor(h / 22) % L.length]} ${100 + (Math.floor(h / 484) % 900)}`;
}

export function CarModel({ body, color, car, handlers, tool = 'hand', lod = 'full', steer, spin, modelId, hoodTap, inside = false }: Props) {
  const G = useGfxSettings();
  const flares = !!car?.visual?.flares;
  const shared = useMemo(() => carGeometry(body, G.detail, flares), [body, G.detail, flares]);
  const S = shared.shape;
  const hoodFront = S.B.hoodHinge === 'front';
  /** Heckmotor: der ganze Motorraum liegt gedreht und etwas tiefer hinter der Hinterachse. */
  const rearEngine = REAR_ENGINE.has(body);
  /** Moderne M-Coupés ab Werk mit dunklen Felgen. */
  const rimColor = car?.visual?.rimColor ?? (body === 'g87' || body === 'g82' ? '#2b2d31' : undefined);
  const B = shared.shape.B;
  /** Hosenrohr hängt immer sichtbar unter dem Wagenboden (tiefe Autos wie der B5 haben weniger Bodenfreiheit). */
  const dpY = Math.min(0.3, B.ground - 0.01);
  /** Kraftstoffpumpe ebenso unter dem Boden (sonst steckt sie bei tiefen Autos im Blech). */
  const fpY = Math.min(0.3, B.ground - 0.02);
  /** Tieferlegung: Karosserie und Motor sinken, die Räder bleiben stehen. */
  const drop = car && !car.bare ? dropOf(car.visual) / 100 : 0;
  const hinge = useMemo(() => doorHinge(S), [S]);
  // Eigene Kopien je Auto, weil jede Karosserie ihre eigene Einfärbung trägt.
  const geo = useMemo(() => ({ shell: shared.shell.clone(), cabin: shared.cabin.clone(), hood: shared.hood.clone(), doors: shared.doors.map((d) => d.clone()) }), [shared, car?.uid]);
  useEffect(() => () => [geo.shell, geo.cabin, geo.hood, ...geo.doors].forEach((g) => g.dispose()), [geo]);

  const root = useRef<THREE.Group>(null);
  const hood = useRef<THREE.Group>(null);
  const steeringWheel = useRef<THREE.Mesh>(null);
  const wheelFL = useRef<THREE.Group>(null);
  const wheelFR = useRef<THREE.Group>(null);
  /** Drehende Teile je Rad (fl, fr, rl, rr) – nur in der einfachen Darstellung (Probefahrt, Hof). */
  const rolling = useRef<(THREE.Group | null)[]>([]);
  const doorL = useRef<THREE.Group>(null);
  const doorR = useRef<THREE.Group>(null);
  const doorsOpen = [!!car?.doors?.[0], !!car?.doors?.[1]];
  const hoodOpen = car?.hoodOpen ?? false;
  const full = lod === 'full';
  const dirt = car ? dirtLevel(car) : 0;
  const shine = car ? shineLevel(car) : 0.8;
  const wheelDirt = car ? visibleDirt(car.zones.wheels) : 0;
  const glassDirt = car ? visibleDirt(car.zones.top) : 0;
  const zoneKey = car ? JSON.stringify(car.zones) : '';

  useEffect(() => {
    tint(geo.shell, car, color);
    tint(geo.cabin, car, color);
    tint(geo.hood, car, color, S.F.openX0, S.crown(S.F.openX0));
    geo.doors.forEach((d, k) => tint(d, car, color, hinge[0], 0, (k ? 1 : -1) * hinge[1]));
  }, [geo, color, zoneKey]);

  const mats = useMemo(() => {
    const paintOpts = { color: '#ffffff', vertexColors: true, metalness: 0.62, side: THREE.DoubleSide };
    const m = {
      paint: darkInside(G.clearcoat ? new THREE.MeshPhysicalMaterial(paintOpts) : new THREE.MeshStandardMaterial(paintOpts)),
      solid: new THREE.MeshStandardMaterial({ metalness: 0.62, roughness: 0.3 }),
      glass: new THREE.MeshPhysicalMaterial({ metalness: 0.25, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
      dark: new THREE.MeshStandardMaterial({ color: '#131416', roughness: 0.88 }),
      under: new THREE.MeshStandardMaterial({ color: '#0e0f11', roughness: 0.95, side: THREE.DoubleSide }),
      trim: new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.28, metalness: 0.5 }),
      seat: new THREE.MeshStandardMaterial({ roughness: 0.82 }),
      seat2: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#e6e9ed', roughness: 0.12, metalness: 1 }),
      lens: lampGlass(new THREE.MeshPhysicalMaterial({ color: '#8b939d', metalness: 0.95, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03 }), 0.2),
      ring: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#f3f8ff', emissiveIntensity: 1.2 }),
      tail: lampGlass(new THREE.MeshPhysicalMaterial({ color: '#7d070c', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#c40a0a', emissiveIntensity: 0.12 }), 0.16),
      tailBar: new THREE.MeshStandardMaterial({ color: '#c01612', roughness: 0.25, emissive: '#ff1408', emissiveIntensity: 0.55 }),
      amber: new THREE.MeshStandardMaterial({ color: '#c8700c', emissive: '#f08a00', emissiveIntensity: 0.08, roughness: 0.2 }),
      plate: new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.55 }),
      plastic: new THREE.MeshStandardMaterial({ color: '#5b5f64', roughness: 0.86, metalness: 0.05 }),
      livery: new THREE.MeshPhysicalMaterial({ color: '#f0b400', roughness: 0.32, metalness: 0.1, clearcoat: 1 }),
      stripe: new THREE.MeshStandardMaterial({ color: '#c8461b', roughness: 0.35 }),
      blue: new THREE.MeshStandardMaterial({ color: '#1c5fc8', roughness: 0.3 }),
    };
    return m;
  }, [G.clearcoat]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  // Pflegezustand wirkt auf Glanz und Spiegelung.
  // Weiß und kräftiges Rot sind Uni-Lacke, alles andere Metallic.
  const hsl = useMemo(() => new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }), [color]);
  const metallic = hsl.l > 0.78 ? 0.12 : hsl.s > 0.6 && (hsl.h < 0.06 || hsl.h > 0.94) ? 0.3 : 0.68;
  mats.paint.metalness = metallic * (1 - dirt * 0.7);
  mats.solid.metalness = metallic;
  mats.paint.roughness = 0.26 + (0.68 - metallic) * 0.12 + dirt * 0.52 - shine * 0.14;
  // Lackart aus dem Tuning: Matt ohne Spiegelung, Uni ohne Metallic, Metallic mit viel Glanz
  const finish = car?.visual?.finish;
  if (finish === 'matte') {
    mats.paint.roughness = 0.72 + dirt * 0.2;
    mats.paint.metalness = 0.12;
    mats.paint.envMapIntensity = 0.35;
  } else if (finish === 'solid') mats.paint.metalness = 0.1;
  else if (finish === 'metallic') mats.paint.metalness = 0.72 * (1 - dirt * 0.7);
  if (mats.paint instanceof THREE.MeshPhysicalMaterial && finish === 'matte') mats.paint.clearcoat = 0;
  const lamps = car?.visual?.lamps;
  mats.tail.color.set(lamps === 'smoked' ? '#2a0608' : lamps === 'clear' ? '#d9cfcf' : '#7d070c');
  mats.tail.emissiveIntensity = lamps === 'smoked' ? 0.05 : lamps === 'clear' ? 0.05 : 0.12;
  mats.paint.envMapIntensity = 1.2 - dirt * 0.7;
  if (mats.paint instanceof THREE.MeshPhysicalMaterial) {
    mats.paint.clearcoat = (1 - dirt) * (0.3 + 0.7 * shine);
    mats.paint.clearcoatRoughness = 0.04 + (1 - shine) * 0.3;
  }
  mats.solid.color.set(color).lerp(DIRT, dirt * 0.6);
  mats.solid.roughness = 0.26 + dirt * 0.5;
  mats.glass.color.set('#0b1217').lerp(DIRT, glassDirt * 0.5);
  mats.glass.roughness = 0.03 + glassDirt * 0.55;
  // Von innen (Cockpit) sieht man durch die Scheibe fast ungetönt hinaus
  mats.glass.opacity = inside ? 0.14 + glassDirt * 0.3 : 0.5 + glassDirt * 0.3;

  useFrame((_, dt) => {
    if (hood.current) {
      // Vorn angeschlagen: die Hinterkante hebt sich, die Haube steht fast senkrecht.
      const target = hoodOpen ? (hoodFront ? -1.3 : 1.12) : 0;
      hood.current.rotation.z += (target - hood.current.rotation.z) * (TEST_MODE ? 1 : Math.min(1, dt * 7));
    }
    if (steer) {
      for (const w of [wheelFL.current, wheelFR.current]) if (w) w.rotation.y = steer.current * 0.45;
      // Lenkrad dreht mit (Übersetzung: voller Einschlag ≈ 140° am Lenkrad)
      if (steeringWheel.current) steeringWheel.current.rotation.x = -steer.current * 2.4;
    }
    if (spin) {
      // Achse quer zum Auto (z): vorwärts rollen heißt Drehung um −z
      rolling.current.forEach((g, i) => {
        if (g) g.rotation.z = -(i < 2 ? spin.current.f : spin.current.r);
      });
    }
    [doorL.current, doorR.current].forEach((d, k) => {
      if (!d) return;
      const target = doorsOpen[k] ? (k ? 1 : -1) * 1.08 : 0;
      if (Math.abs(target - d.rotation.y) > 0.001) d.rotation.y += (target - d.rotation.y) * Math.min(1, dt * 6);
    });
  });

  const model = CAR_MODELS[car?.modelId ?? modelId ?? ''];
  const engine = car ? engineOf(car) : ENGINES[model?.engineId ?? 'r4_20'];
  const look = useMemo(() => lookOf(model, body, engine, car?.visual), [model, body, engine, car?.visual]);
  const trim = useMemo(() => trimGeometry(body, look, G.detail), [body, look, G.detail]);
  const doorTrim = useMemo(() => doorTrimGeometry(body, look), [body, look]);
  const interior = useMemo(() => interiorGeometry(body, G.detail, look.sportSeats, look.sportWheel, { hbrake: look.hbrake, cage: look.cage }), [body, G.detail, look.sportSeats, look.sportWheel, look.hbrake, look.cage]);
  const swPose = useMemo(() => steeringWheelPose(body), [body]);
  const swGeo = useMemo(() => steeringWheelGeometry(G.detail, look.sportWheel), [G.detail, look.sportWheel]);
  mats.seat.color.set(look.seat);
  mats.seat2.color.set(look.seat2);
  const trimMats = useMemo(() => {
    const list: THREE.Material[] = [];
    list[SLOT.dark] = mats.dark;
    list[SLOT.gloss] = mats.trim;
    list[SLOT.chrome] = mats.chrome;
    list[SLOT.lens] = mats.lens;
    list[SLOT.glow] = mats.ring;
    list[SLOT.tail] = mats.tail;
    list[SLOT.tailBar] = mats.tailBar;
    list[SLOT.amber] = mats.amber;
    list[SLOT.plate] = mats.plate;
    list[SLOT.solid] = mats.solid;
    list[SLOT.seat] = mats.seat;
    list[SLOT.seat2] = mats.seat2;
    list[SLOT.plastic] = mats.plastic;
    list[SLOT.livery] = mats.livery;
    list[SLOT.stripe] = mats.stripe;
    list[SLOT.blue] = mats.blue;
    return list;
  }, [mats]);
  const plates = useMemo(() => plateGeometry(trim), [trim]);
  const plateMat = useMemo(() => new THREE.MeshStandardMaterial({ map: plateTexture(plateText(car?.uid ?? model?.id ?? body)), roughness: 0.45 }), [car?.uid, model?.id, body]);
  useEffect(() => () => plateMat.dispose(), [plateMat]);
  /** Außenhaut in Wagenfarbe, Radhäuser und Wagenboden dunkel. */
  const shellMats = useMemo(() => [mats.paint, mats.under], [mats]);
  const cabinMats = useMemo(() => [mats.paint, mats.glass, mats.trim], [mats]);
  const carbon = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#1a1b1e', metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 }), []);
  const hoodMats = useMemo(() => [car?.visual?.hood === 2 ? carbon : mats.paint, mats.dark], [mats, carbon, car?.visual?.hood]);
  const vee = isV(engine);
  const boxer = engine.layout === 'B4' || engine.layout === 'B6';
  const diesel = engine.fuel === 'diesel';
  const slots = cylinderSlots(engine);
  /** V-Motoren bauen breiter: seitliche Anbauteile rücken entsprechend nach außen. */
  const wide = vee ? 0.05 : 0;
  const def = (id: string) => (car ? defOf(car, id) : COMPONENT_MAP[id]);
  const st = (id: string) => car?.components[id];
  /** Nur der Motor (Motorständer) bzw. Auto ohne Motor. */
  const bare = !!car?.bare;
  // Kabelbaum-Stecker an der Spritzwand, aber immer innerhalb der Haubenöffnung (kurzer Motorraum wie beim Twingo, Heckmotor)
  // Beim Heckmotor liegt die Spritzwandseite unter der Karosserie: dort sitzt der Stecker seitlich neben der Motorabdeckung
  const harnessX = bare ? 0.86 : rearEngine ? 1.3 : Math.max(0.86, S.F.openX0 + 0.1);
  const harnessZ = rearEngine && !bare ? -0.33 - wide : 0.14;
  // Batterie beim Heckmotor weiter in die Öffnung gerückt (sonst unter dem Blech an der Spritzwand)
  const battDX = rearEngine && !bare ? 0.27 : 0;
  const noEngine = car?.motor === null;
  const installed = (id: string) => (car ? !!st(id)?.installed && !st(id)?.missing : true);
  const interactive = !!car && !!handlers && full;
  /** Ist an diesem Bauteil eine bestimmte Tuning-Ausführung eingebaut? */
  const has = (id: string, variant: string) => st(id)?.variant === variant;

  /** Passt das aktive Werkzeug zum Herausnehmen dieses Teils? */
  const toolFitsPart = (id: string) => {
    const need = def(id).removeWith;
    return tool === 'lamp' || (need ? tool === need.driver : tool === 'hand');
  };
  const toolFitsBolt = (id: string) => {
    const need = def(id).fastener;
    return !!need && (tool === need.driver || tool === 'hand' || tool === 'lamp' || (!!need.torque && tool === 'torque'));
  };

  /** Ausbaubares Bauteil: eingebaut = echtes Teil, ausgebaut = grüner Platzhalter zum Einbauen. */
  const part = (id: string, children: ReactNode) => {
    const s = st(id);
    // Teil gibt es hier nicht (Motorständer ohne Fahrzeugteile, Auto ohne Motor) oder es fehlt am Schrottauto ganz.
    // Am gekauften Schrottauto fehlt es zwar auch, aber dort erscheint der grüne Platzhalter zum Einbau eines Ersatzteils.
    if (car && (!s || (s.missing && car.junk))) return null;
    const base = s?.variant && s.installed && !s.missing && PARTS[s.variant] ? `${def(id).name} – ${PARTS[s.variant].name} (Tuning)` : def(id).name;
    const name = car?.junk && def(id).partId && s?.installed ? `${base} – ${junkPartPrice(car, id)} €` : base;
    const isIn = !s || (s.installed && !s.missing);
    const defect = !!s && s.known && s.condition === 'defect';
    const live = interactive && isIn && removable(car!, id) && toolFitsPart(id) ? id : undefined;
    const real = (
      <GhostCtx.Provider value={defect ? 'defect' : 'normal'}>
        <group userData={{ liveId: live, readyId: interactive && isIn && removable(car!, id) ? id : undefined, label: interactive ? name : undefined }} onClick={interactive ? tap(() => handlers!.onComponent(id)) : undefined}>
          {children}
        </group>
      </GhostCtx.Provider>
    );
    const ghost =
      isIn || !interactive || car!.junk || !installReady(car!, id) || !blockersRemoved(car!, id) ? null : (
        <GhostCtx.Provider value="ghost">
          <group position={[0, GHOST_LIFT[id] ?? 0, 0]} userData={{ label: `${name} einbauen` }} onClick={ghostTap(car!, id, () => handlers!.onComponent(id))}>
            {children}
          </group>
        </GhostCtx.Provider>
      );
    if (!s) return real;
    return <PartAnim installed={isIn} axis={pullAxis(id)} real={real} ghost={ghost} />;
  };

  const bolts = (id: string, positions: V3[], axis: Axis = 'y') =>
    installed(id) &&
    positions.map((p, i) => (
      <Bolt
        key={i}
        pos={p}
        axis={axis}
        state={st(id)?.bolts[i] ?? 2}
        label={`Schraube – ${def(id).name}`}
        kind={def(id).fastener?.driver}
        tools={def(id).fastener && fastenerText(def(id).fastener!)}
        live={interactive && blockersRemoved(car!, id) && toolFitsBolt(id) ? id : undefined}
        onTap={interactive ? () => handlers!.onBolt(id, i) : undefined}
      />
    ));

  const connector = (id: string, pos: V3, off: V3) =>
    installed(id) && (
      <Connector pos={pos} off={off} connected={st(id)?.connected ?? true} label={def(id).name} onTap={interactive && blockersRemoved(car!, id) ? () => handlers!.onConnector(id) : undefined} />
    );

  /** Tipp auf die Karosserie: meldet den getroffenen Bereich (für Waschen, Lackieren, Sichtprüfung). */
  const bodyTap =
    handlers &&
    tap((e) => {
      const p = root.current ? root.current.worldToLocal(e.point.clone()) : e.point;
      handlers.onBody(zoneAt(p.x, p.y, p.z));
    });
  const wheelTap = handlers && tap(() => handlers.onBody('wheels'));
  const fluidPoint = (id: FluidId, label: string, children: ReactNode) => (
    <group userData={{ label: interactive ? label : undefined }} onClick={interactive ? tap(() => handlers!.onFluid(id)) : undefined}>
      {children}
    </group>
  );

  /** Radecke mit Rad, Bremssattel, Belägen und Scheibe – vorn und hinten gleich aufgebaut. */
  /** Unterboden: Endschalldämpfer hinten links, Querlenker und Spurstangen an der Vorderachse. */
  const chassis = () => {
    const rustMuffler = st('muffler')?.known && st('muffler')?.condition === 'defect';
    const yU = B.ground - 0.04;
    // Beim Heckmotor weiter außen am Heck, sonst läge der Topf unter der Ölwanne
    const xm = rearEngine ? B.tail + 0.3 : Math.max(B.tail + 0.32, B.rearAxle - 0.42);
    const zm = rearEngine ? -0.52 : -0.24;
    return (
      <group key="chassis">
        {/* Rohr vom Hosenrohr nach hinten (fest) */}
        {!rearEngine && (
          <mesh position={[(0.3 + xm + 0.2) / 2, yU + 0.02, -0.19]} rotation={[0, 0, Math.PI / 2]} raycast={noRay}>
            <cylinderGeometry args={[0.028, 0.028, 0.3 - xm - 0.2, 10]} />
            <meshStandardMaterial color="#5f4c40" metalness={0.7} roughness={0.7} />
          </mesh>
        )}
        {part(
          'muffler',
          <>
            <RB s={[0.3, 0.13, 0.46]} r={0.06} p={[xm, yU, zm]}>
              <Mat color={has('muffler', 'muffler_sport') ? '#d9dde2' : rustMuffler ? '#6a3414' : '#8d8f92'} metal={has('muffler', 'muffler_sport') ? 0.95 : 0.7} rough={has('muffler', 'muffler_sport') ? 0.15 : rustMuffler ? 0.85 : 0.45} />
            </RB>
            {/* Endrohre: serienmäßig eins, beim Sport-Endtopf zwei große mit blau angelaufenen Spitzen */}
            {(has('muffler', 'muffler_sport') ? [zm - 0.15, zm - 0.04] : [zm - 0.12]).map((z) => (
              <mesh key={z} position={[xm - 0.2, yU, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={has('muffler', 'muffler_sport') ? [0.04, 0.04, 0.16, 14] : [0.026, 0.026, 0.14, 10]} />
                <Mat color={has('muffler', 'muffler_sport') ? '#6f78c9' : '#8d8f92'} metal={0.9} rough={0.25} />
              </mesh>
            ))}
          </>,
        )}
        {/* beide Schrauben von unten erreichbar: am Flansch vorn und an der Gummiaufhängung unter dem Topf; Köpfe nach vorn zur Ansicht „Unterboden hinten“ (senkrecht nach unten sähe man sie dort nur streifend) */}
        {bolts('muffler', [[xm + 0.18, yU + 0.02, -0.19], [xm - 0.06, yU - 0.072, zm + 0.16]], rearEngine ? 'y-' : 'x+')}
        {([1, -1] as const).map((sg) => {
          const s = sg > 0 ? 'fr' : 'fl';
          const zo = sg * (0.6 + B.trackF);
          const zi = sg * 0.3;
          const y = Math.max(0.17, B.ground - 0.05);
          return (
            <group key={s}>
              {part(
                `arm_${s}`,
                <>
                  <Bar a={[WHEEL_FRONT - 0.16, y, zi]} b={[WHEEL_FRONT - 0.01, y, zo]} r={0.022}>
                    <Mat color="#2b2d31" metal={0.6} rough={0.6} />
                  </Bar>
                  <Bar a={[WHEEL_FRONT + 0.16, y, zi]} b={[WHEEL_FRONT - 0.01, y, zo]} r={0.02}>
                    <Mat color="#2b2d31" metal={0.6} rough={0.6} />
                  </Bar>
                  {[-0.16, 0.16].map((o) => (
                    <mesh key={o} position={[WHEEL_FRONT + o, y, zi]} rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.038, 0.038, 0.07, 12]} />
                      <Mat color={st(`arm_${s}`)?.known && st(`arm_${s}`)?.condition === 'defect' ? '#5a2a1a' : '#151618'} rough={0.9} />
                    </mesh>
                  ))}
                  <mesh position={[WHEEL_FRONT - 0.01, y + 0.02, zo]}>
                    <sphereGeometry args={[0.032, 10, 8]} />
                    <Mat color="#3a3d42" metal={0.6} rough={0.5} />
                  </mesh>
                </>,
              )}
              {bolts(`arm_${s}`, [[WHEEL_FRONT - 0.16, y - 0.04, zi], [WHEEL_FRONT + 0.16, y - 0.04, zi]], 'y-')}
              {/* Lenkgetriebe (fest) und Spurstange mit Kopf */}
              <mesh position={[WHEEL_FRONT - 0.3, y + 0.12, zi * 0.5]} rotation={[Math.PI / 2, 0, 0]} raycast={noRay}>
                <cylinderGeometry args={[0.024, 0.024, 0.3, 10]} />
                <meshStandardMaterial color="#3a3d42" metalness={0.6} roughness={0.5} />
              </mesh>
              {part(
                `tie_${s}`,
                <>
                  <Bar a={[WHEEL_FRONT - 0.3, y + 0.12, zi]} b={[WHEEL_FRONT - 0.24, y - 0.03, zo - sg * 0.08]} r={0.012}>
                    <Mat color="#9aa0a7" metal={0.85} rough={0.35} />
                  </Bar>
                  <mesh position={[WHEEL_FRONT - 0.24, y - 0.03, zo - sg * 0.08]}>
                    <sphereGeometry args={[0.03, 10, 8]} />
                    <Mat color={st(`tie_${s}`)?.known && st(`tie_${s}`)?.condition === 'defect' ? '#5a2a1a' : '#16171a'} rough={0.8} />
                  </mesh>
                </>,
              )}
              {/* Spurstangenkopf hinter und unter dem Querlenker: von unten frei sichtbar */}
              {bolts(`tie_${s}`, [[WHEEL_FRONT - 0.24, y - 0.065, zo - sg * 0.08]], 'y-')}
            </group>
          );
        })}
      </group>
    );
  };

  const corner = (s: 'fl' | 'fr' | 'rl' | 'rr') => {
    const rear = s[0] === 'r';
    const sign = s[1] === 'r' ? 1 : -1;
    const WX = rear ? B.rearAxle : WHEEL_FRONT;
    const axis: Axis = sign > 0 ? 'z+' : 'z-';
    const z = (d: number) => sign * (d + (rear ? B.trackR : B.trackF));
    const wheelRef = s === 'fl' ? wheelFL : s === 'fr' ? wheelFR : undefined;
    // Ältere Daten ohne Hinterachs-Bauteile: Rad nur zeigen, nicht zerlegbar.
    if (!full || (rear && !st(`wheel_${s}`))) {
      return (
        <group key={s} ref={wheelRef} position={[WX, WY, z(WZ)]} onClick={wheelTap}>
          <group ref={(g) => void (rolling.current[['fl', 'fr', 'rl', 'rr'].indexOf(s)] = g)}>
            <WheelMeshes out={sign} dirt={wheelDirt} style={look.rim} lugs size={look.rimSize} color={rimColor} tire={look.tires} />
          </group>
          <mesh position={[0, 0, -sign * 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.02, 24]} />
            <meshStandardMaterial color="#a9aeb4" metalness={0.9} roughness={0.3} />
          </mesh>
        </group>
      );
    }
    const lug: V3[] = [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      return [WX + Math.cos(a) * 0.075, WY + Math.sin(a) * 0.075, z(WZ + 0.1)];
    });
    const worn = st(`pads_${s}`)?.condition === 'defect';
    const scored = st(`disc_${s}`)?.condition === 'defect';
    const padT = worn ? 0.008 : 0.022;
    const cy = WY + 0.125;
    const caliperColor = model?.cls === 'sport' || body === 'sport' ? '#b3261e' : model?.cls === 'luxury' ? '#2a2c30' : '#8a9097';
    return (
      <group key={s}>
        <mesh position={[WX, WY, z(0.69)]} rotation={[Math.PI / 2, 0, 0]} material={mats.dark}>
          <cylinderGeometry args={[0.06, 0.06, 0.1, 14]} />
        </mesh>
        {part(
          `disc_${s}`,
          <>
            {/* Innenbelüftete Scheibe: zwei Reibringe mit dunklem Luftspalt */}
            {[-0.009, 0.009].map((o) => (
              <mesh key={o} position={[WX, WY, z(0.72) + o]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.17, 0.17, 0.007, 32]} />
                <Mat color={scored ? '#6e5a4a' : '#a9aeb4'} metal={0.9} rough={scored ? 0.7 : 0.3} />
              </mesh>
            ))}
            <mesh position={[WX, WY, z(0.72)]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.166, 0.166, 0.012, 32]} />
              <Mat color="#3a3d42" metal={0.7} rough={0.6} />
            </mesh>
            <mesh position={[WX, WY, z(0.735)]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.04, 20]} />
              <Mat color="#55595e" metal={0.7} rough={0.5} />
            </mesh>
            {scored &&
              [0.11, 0.135, 0.155].map((r) => (
                <mesh key={r} position={[WX, WY, z(0.7325)]}>
                  <torusGeometry args={[r, 0.003, 4, 28]} />
                  <meshStandardMaterial color="#2c2118" roughness={0.9} />
                </mesh>
              ))}
          </>,
        )}
        {bolts(`disc_${s}`, [[WX + 0.05, WY, z(0.755)]], axis)}
        {part(
          `pads_${s}`,
          [-1, 1].map((k) => (
            <mesh key={k} position={[WX, cy - 0.01, z(0.72) + k * (0.014 + padT / 2)]}>
              <boxGeometry args={[0.13, 0.07, padT]} />
              <Mat color={worn ? '#6b4a2a' : '#2b2d30'} rough={0.9} />
            </mesh>
          )),
        )}
        {part(
          `caliper_${s}`,
          <>
            <RB s={[0.2, 0.12, 0.11]} r={0.028} p={[WX, cy, z(0.725)]}>
              <Mat color={caliperColor} metal={0.55} rough={0.42} />
            </RB>
            <RB s={[0.12, 0.05, 0.03]} r={0.01} p={[WX, cy + 0.01, z(0.785)]}>
              <Mat color={caliperColor} metal={0.55} rough={0.42} />
            </RB>
          </>,
        )}
        {bolts(`caliper_${s}`, [[WX - 0.06, cy, z(0.78)], [WX + 0.06, cy, z(0.78)]], axis)}
        {/* Entlüfternippel oben am Bremssattel; nach dem Entlüften steckt ein Schlauch mit Auffangflasche daran */}
        {!rear && installed(`caliper_${s}`) && (
          <group
            position={[WX + 0.075, cy + 0.07, z(0.8)]}
            rotation={[sign * 0.6, 0, 0]}
            userData={{ liveId: `caliper_${s}`, label: interactive ? `Entlüfternippel vorne ${s === 'fl' ? 'links' : 'rechts'}${car!.fluids.brake.bled[s as 'fl' | 'fr'] ? ' (entlüftet)' : ''}` : undefined }}
            onClick={interactive ? tap(() => handlers!.onBleed(s as 'fl' | 'fr')) : undefined}
          >
            <mesh>
              <cylinderGeometry args={[0.009, 0.012, 0.035, 8]} />
              <meshStandardMaterial color="#c9a54a" metalness={0.9} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <sphereGeometry args={[0.012, 8, 6]} />
              <meshStandardMaterial color="#1b1d21" roughness={0.6} />
            </mesh>
            {car?.fluids.brake.bled[s as 'fl' | 'fr'] && (
              <>
                <mesh position={[0, 0.07, z(0.05)]} rotation={[sign * 0.9, 0, 0]}>
                  <cylinderGeometry args={[0.006, 0.006, 0.13, 6]} />
                  <meshStandardMaterial color="#d9e9f2" transparent opacity={0.7} />
                </mesh>
                <mesh position={[0, 0.02, z(0.13)]}>
                  <cylinderGeometry args={[0.035, 0.035, 0.1, 12]} />
                  <meshStandardMaterial color="#e9e6d8" transparent opacity={0.85} />
                </mesh>
              </>
            )}
            {interactive && <Hit r={0.05} />}
          </group>
        )}
        <group ref={wheelRef} position={[WX, WY, z(WZ)]}>
          {part(`wheel_${s}`, <WheelMeshes out={sign} dirt={wheelDirt} style={look.rim} size={look.rimSize} color={rimColor} tire={look.tires} />)}
          <group position={[-WX, -WY, -z(WZ)]}>{bolts(`wheel_${s}`, lug, axis)}</group>
        </group>
      </group>
    );
  };

  // Beim Herausdrehen der Ablassschraube läuft das Öl sichtbar in die Wanne.
  const plugIn = installed('drain_plug');
  const [draining, setDraining] = useState(false);
  const plugWas = useRef(plugIn);
  useEffect(() => {
    if (plugWas.current && !plugIn && !TEST_MODE) {
      setDraining(true);
      const t = setTimeout(() => setDraining(false), 3200);
      plugWas.current = plugIn;
      return () => clearTimeout(t);
    }
    plugWas.current = plugIn;
  }, [plugIn]);
  const oilLeak = st('oil_pan_gasket')?.condition === 'defect';
  const pumpLeak = st('water_pump')?.condition === 'defect';
  const beltBad = st('belt')?.condition === 'defect';
  const hoseLeak = st('hose')?.condition === 'defect';
  const intakeBad = st('intake_hose')?.condition === 'defect';

  return (
    <group ref={root}>
      {!bare && (
      <>
      {/* Karosserie */}
      <group position={[0, -drop, 0]} onClick={bodyTap} userData={{ label: handlers && !full ? 'Karosserie' : undefined }}>
        <mesh geometry={geo.shell} material={shellMats} castShadow />
        <mesh geometry={geo.cabin} material={cabinMats} castShadow />
        <mesh geometry={trim} material={trimMats} />
        {plates && <mesh geometry={plates} material={plateMat} raycast={noRay} />}
        <mesh geometry={interior} material={trimMats} />
        {/* Lenkrad als eigenes Netz an der Lenksäule – dreht sich mit der Lenkung */}
        <group position={swPose.pos} rotation={[0, 0, -swPose.tilt]}>
          <mesh ref={steeringWheel} geometry={swGeo} material={trimMats} />
        </group>
        {/* Unterboden und Spritzwand */}
        {/* Unterbodenplatte nur unter Innenraum und Kofferraum – unter dem Motor offen (dort kommt man von unten an Ölwanne und Lager) */}
        {(() => {
          const [a, b] = rearEngine ? [S.F.openX1 + 0.05, B.nose - 0.2] : [B.tail + 0.2, S.F.openX0 - 0.2];
          return (
            <mesh position={[(a + b) / 2, B.ground + 0.05, 0]} material={mats.dark}>
              <boxGeometry args={[b - a, 0.08, 1.3]} />
            </mesh>
          );
        })()}
        {/* Spritzwand vor dem Motorraum; beim Heckmotor hinter den Sitzen. Nie höher als die Karosserie an dieser Stelle. */}
        {(() => {
          const x = rearEngine ? -0.75 : 0.79;
          const top = Math.min(0.99, (rearEngine ? S.crown(x) : S.F.cowlY) - 0.02);
          return (
            <mesh position={[x, (0.35 + top) / 2, 0]} material={mats.dark}>
              <boxGeometry args={[0.03, top - 0.35, B.width * 1.66]} />
            </mesh>
          );
        })()}
      </group>
      {/* Schrottauto: Anbauteile mit Tuning-Wert lassen sich abschrauben */}
      {car?.junk && handlers?.onVisual && (
        <>
          {car.visual?.spoiler ? (
            <group position={[B.tail + 0.24, S.crown(B.tail + 0.24) + 0.1, 0]} userData={{ label: 'Heckspoiler abschrauben (Ratsche)' }} onClick={tap(() => handlers.onVisual!('spoiler'))}>
              <Hit r={0.25} />
            </group>
          ) : null}
          {car.visual?.front ? (
            <group position={[B.nose - 0.05, 0.42, 0]} userData={{ label: 'Frontstoßstange abschrauben (Ratsche)' }} onClick={tap(() => handlers.onVisual!('front'))}>
              <Hit r={0.22} />
            </group>
          ) : null}
          {car.visual?.rim ? (
            <group position={[B.rearAxle, WY, WZ + B.trackR + 0.1]} userData={{ label: 'Felgensatz abmontieren (Ratsche)' }} onClick={tap(() => handlers.onVisual!('rim'))}>
              <Hit r={0.2} />
            </group>
          ) : null}
        </>
      )}
      {/* Vordertüren: am Griff zu öffnen */}
      {[0, 1].map((k) => {
        const s = k ? 1 : -1;
        const hx = B.handles[0];
        const hy = S.beltY(hx) - 0.085;
        return (
          <group key={k} ref={k ? doorR : doorL} position={[hinge[0], -drop, s * hinge[1]]}>
            <group onClick={bodyTap} userData={{ label: handlers && !full ? 'Karosserie' : undefined }}>
              <mesh geometry={geo.doors[k]} material={cabinMats} castShadow />
              <mesh geometry={doorTrim[k]} material={trimMats} />
            </group>
            {car && handlers?.onDoor && (
              <group
                position={[hx - hinge[0], hy, s * (S.sideZ(hx, hy) + 0.02 - hinge[1])]}
                userData={{ label: doorsOpen[k] ? 'Tür schließen' : 'Tür öffnen' }}
                onClick={tap(() => {
                  if (useGame.getState().tool !== 'hand') return handlers.onBody(k ? 'right' : 'left');
                  handlers.onDoor!(k);
                })}
              >
                <Hit r={0.075} />
              </group>
            )}
          </group>
        );
      })}
      {/* Hinterräder ohne Fahrzeugdaten (z. B. Vorschau); mit Auto übernimmt corner('rl'/'rr') */}
      {!car && [-1, 1].map((k) => (
        <group key={k} position={[B.rearAxle, WY, k * (WZ + B.trackR)]} onClick={wheelTap}>
          <WheelMeshes out={k} dirt={wheelDirt} style={look.rim} lugs size={look.rimSize} color={undefined} />
          <mesh position={[0, 0, -k * 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.16, 0.16, 0.02, 24]} />
            <meshStandardMaterial color="#a9aeb4" metalness={0.9} roughness={0.3} />
          </mesh>
          <mesh position={[-0.06, 0.11, -k * 0.075]}>
            <boxGeometry args={[0.13, 0.09, 0.07]} />
            <meshStandardMaterial color="#7d848c" metalness={0.7} roughness={0.45} />
          </mesh>
        </group>
      ))}

      </>
      )}
      {full && (
        <BankTilt.Provider value={bankTilt(engine)}>
        <group position={bare ? [0, 0.95, 0] : rearEngine ? [B.bayX ?? REAR_BAY.x, REAR_BAY.y - drop, 0] : [0, -drop, 0]} rotation={[bare && car!.lifted ? Math.PI : 0, rearEngine && !bare ? Math.PI : 0, 0]}>
        <group position={bare ? [-1.3, -0.55, 0] : undefined}>
          {/* Motorraum: feste Teile */}
          <group onClick={bodyTap}>
            {/* Fest verbaute Teile (Block, Krümmer, Saugrohr, Kühler, Dome …) als ein Netz; Tipps fangen unsichtbare Körper ab */}
            <mesh geometry={engineDecor(engine, G.detail, bare ? 'bare' : noEngine ? 'empty' : 'car')} material={bayMaterials()} raycast={noRay} />
            {/* Boxer: nur das schmale Kurbelgehäuse in der Mitte – die Zylinder liegen flach zu beiden Seiten und müssen frei bleiben */}
            {/* V-Motor: niedriger, damit die schräg liegenden Kopfdichtungen darüber frei bleiben */}
            {!bare && !noEngine && <Proxy s={boxer ? [0.7, 0.13, 0.16] : vee ? [0.7, 0.14, 0.46] : [0.7, 0.17, 0.36]} p={[1.3, boxer ? 0.515 : vee ? 0.495 : 0.535, 0]} />}
            {/* Unteres Kurbelgehäuse: fängt nur Tipps von oben ab – von unten liegen Ölwanne, Dichtung und Pleuellager darin */}
            {!bare && !noEngine && <Proxy s={[0.66, 0.09, boxer ? 0.2 : 0.32]} p={[1.3, 0.405, 0]} fromAbove />}
            {/* Motorständer: Block fängt Tipps ab (sonst ginge der Tipp durch ihn zu Teilen darunter); Kolbenböden liegen darüber */}
            {bare && !vee && <Proxy s={[0.7, 0.17, 0.36]} p={[1.3, 0.535, 0]} />}
            {bare && vee && !boxer && <Proxy s={[0.7, 0.15, 0.46]} p={[1.3, 0.51, 0]} />}
            {bare && vee && !boxer && <Proxy s={[0.7, 0.025, 0.08]} p={[1.3, 0.588, 0]} />}
            {/* Boxer am Ständer: nur das Kurbelgehäuse in der Mitte, die flachen Zylinder mit den Kolben bleiben frei */}
            {bare && boxer && <Proxy s={[0.7, 0.17, 0.2]} p={[1.3, 0.535, 0]} />}
            {!bare && !rearEngine && <Proxy s={[0.3, 0.16, 0.2]} p={[1.28, 0.6, 0.44]} />}
            {!bare && !rearEngine && <Proxy s={[0.05, 0.34, 1.2]} p={[1.95, 0.6, 0]} />}
            {/* Haubenstütze */}
            {hoodOpen && !bare && !hoodFront && (
              <mesh position={[1.585, 1.305, 0.62]} rotation={[0, 0, 0.658]} raycast={noRay}>
                <cylinderGeometry args={[0.006, 0.006, 1.23, 5]} />
                <meshStandardMaterial color="#b9bec5" metalness={0.9} roughness={0.3} />
              </mesh>
            )}
            {/* Sichtbare Spuren von Lecks */}
            {(['gasket', 'gasket_b'] as const).map(
              (g) =>
                st(g)?.condition === 'defect' && (
                  <mesh key={g} position={[1.3, 0.6, (vee && g === 'gasket' ? -1 : 1) * (0.183 + wide)]}>
                    <boxGeometry args={[0.5, 0.16, 0.005]} />
                    <meshStandardMaterial color="#120d06" metalness={0.9} roughness={0.15} />
                  </mesh>
                ),
            )}
            {pumpLeak && (
              <mesh position={[1.6, 0.46, -0.3]}>
                <boxGeometry args={[0.09, 0.1, 0.1]} />
                <meshStandardMaterial color="#bfe3c4" roughness={0.9} />
              </mesh>
            )}
            {hoseLeak && (
              <mesh position={[1.36, 0.6, -0.45]}>
                <boxGeometry args={[0.1, 0.12, 0.05]} />
                <meshStandardMaterial color="#bfe3c4" roughness={0.9} />
              </mesh>
            )}
            {oilLeak && (
              <mesh position={[1.42, 0.185, 0.1]} scale={[1, 1.6, 1]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color="#0d0905" metalness={0.9} roughness={0.1} />
              </mesh>
            )}
          </group>

          {/* Kontrollpunkte für die Betriebsflüssigkeiten */}
          {!noEngine && fluidPoint(
            'oil',
            'Ölpeilstab & Öleinfüllung',
            <group position={[0, 0, wide]}>
              <mesh position={[1.12, 0.7, 0.235]}>
                <cylinderGeometry args={[0.006, 0.006, 0.16, 6]} />
                <meshStandardMaterial color="#9aa0a7" metalness={0.9} roughness={0.3} />
              </mesh>
              <mesh position={[1.12, 0.79, 0.235]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.022, 0.007, 6, 14]} />
                <meshStandardMaterial color="#f2c417" roughness={0.5} />
              </mesh>
              <group position={[1.12, 0.78, 0.235]}>
                <Hit r={0.055} />
              </group>
            </group>,
          )}
          {!bare && !engine.air && fluidPoint(
            'coolant',
            'Kühlmittel-Ausgleichsbehälter',
            <>
              <RB s={[0.16, 0.2, 0.16]} r={0.04} p={[1.82, 0.58, -0.52]}>
                <meshStandardMaterial color="#e9e6d8" roughness={0.35} transparent opacity={0.72} />
              </RB>
              <mesh position={[1.82, 0.545, -0.52]} raycast={noRay}>
                <boxGeometry args={[0.135, 0.1, 0.135]} />
                <meshStandardMaterial color="#3fae6a" roughness={0.3} />
              </mesh>
              <mesh position={[1.82, 0.695, -0.52]}>
                <cylinderGeometry args={[0.035, 0.038, 0.03, 14]} />
                <meshStandardMaterial color="#1f6fb2" roughness={0.5} />
              </mesh>
            </>,
          )}
          {!bare && fluidPoint(
            'brake',
            'Bremsflüssigkeitsbehälter',
            <>
              <RB s={[0.13, 0.1, 0.11]} r={0.02} p={[0.92, 0.72, -0.46]}>
                <meshStandardMaterial color="#ece9da" roughness={0.35} transparent opacity={0.78} />
              </RB>
              <mesh position={[0.92, 0.7, -0.46]} raycast={noRay}>
                <boxGeometry args={[0.11, 0.05, 0.09]} />
                <meshStandardMaterial color="#b98a2a" roughness={0.3} />
              </mesh>
              <mesh position={[0.92, 0.78, -0.46]}>
                <cylinderGeometry args={[0.032, 0.035, 0.025, 14]} />
                <meshStandardMaterial color="#e3a81c" roughness={0.5} />
              </mesh>
            </>,
          )}

          <group position={[battDX, 0, 0]}>
          {part(
            'battery',
            <>
              <RB s={[0.28, 0.2, 0.2]} r={0.012} p={[0.98, 0.56, 0.5]}>
                <Mat color="#15161a" rough={0.55} />
              </RB>
              <RB s={[0.286, 0.03, 0.206]} r={0.01} p={[0.98, 0.665, 0.5]}>
                <Mat color="#2a2d33" rough={0.5} />
              </RB>
              {/* Aufkleber, Pluspol mit roter Kappe, Minuspol */}
              <mesh position={[0.98, 0.57, 0.602]}>
                <boxGeometry args={[0.2, 0.09, 0.003]} />
                <Mat color="#d9dde2" rough={0.6} />
              </mesh>
              <mesh position={[0.98, 0.59, 0.604]}>
                <boxGeometry args={[0.2, 0.03, 0.003]} />
                <Mat color="#c8501e" rough={0.6} />
              </mesh>
              <RB s={[0.05, 0.035, 0.05]} r={0.012} p={[0.89, 0.692, 0.44]}>
                <Mat color="#b3261e" rough={0.5} />
              </RB>
              <mesh position={[0.89, 0.69, 0.56]}>
                <cylinderGeometry args={[0.014, 0.017, 0.03, 8]} />
                <Mat color="#8d9399" metal={0.8} rough={0.4} />
              </mesh>
            </>,
          )}
          {bolts('battery', [[1.06, 0.68, 0.5]])}
          </group>
          {part(
            'oil_filter',
            <group position={[0, 0, -wide]}>
              <mesh position={[1.0, 0.66, -0.27]}>
                <cylinderGeometry args={[0.045, 0.045, 0.13, 14]} />
                <Mat color="#1b1d21" rough={0.5} />
              </mesh>
              <mesh position={[1.0, 0.735, -0.27]}>
                <cylinderGeometry args={[0.03, 0.03, 0.02, 6]} />
                <Mat color="#2b2e33" metal={0.5} rough={0.5} />
              </mesh>
            </group>,
          )}
          {part(
            'head_gasket',
            <Bank bank={vee ? -1 : 0}>
              <mesh position={[1.3, 0.624, vee ? -0.115 : 0]}>
                <boxGeometry args={[0.68, 0.008, vee ? 0.21 : 0.34]} />
                <Mat color={st('head_gasket')?.condition === 'defect' ? '#5a3a1c' : '#3d4046'} metal={0.4} rough={0.7} />
              </mesh>
            </Bank>,
          )}
          {part(
            'cyl_head',
            <Bank bank={vee ? -1 : 0}>
              <RB s={[0.7, 0.06, vee ? 0.23 : 0.36]} r={0.012} p={[1.3, 0.65, vee ? -0.115 : 0]}>
                <Mat color="#8a9097" metal={0.65} rough={0.5} />
              </RB>
            </Bank>,
          )}
          <Bank bank={vee ? -1 : 0}>{!installed('rocker') && bolts('cyl_head', [1.04, 1.3, boxer ? 1.5 : 1.56].flatMap((x) => (boxer ? [0, 0.07] : [-0.07, 0.07]).map((dz) => [x, 0.69, (vee ? -0.115 : 0) + dz] as V3)))}</Bank>
          {/* Bank 2: am Motorständer, beim Boxer auch im Auto (beide Köpfe liegen außen frei) */}
          {vee && (bare || boxer) && (
            <Bank bank={1}>
              {part(
                'head_gasket_b',
                <mesh position={[1.3, 0.624, 0.115]}>
                  <boxGeometry args={[0.68, 0.008, 0.21]} />
                  <Mat color={st('head_gasket_b')?.condition === 'defect' ? '#5a3a1c' : '#3d4046'} metal={0.4} rough={0.7} />
                </mesh>,
              )}
              {part(
                'cyl_head_b',
                <RB s={[0.7, 0.06, 0.23]} r={0.012} p={[1.3, 0.65, 0.115]}>
                  <Mat color="#8a9097" metal={0.65} rough={0.5} />
                </RB>,
              )}
              {(bare ? !installed('camshaft_b') : !installed('gasket_b')) && bolts('cyl_head_b', [1.04, 1.3, boxer ? 1.5 : 1.56].flatMap((x) => (boxer ? [-0.07, 0] : [-0.07, 0.07]).map((dz) => [x, 0.69, 0.115 + dz] as V3)))}
            </Bank>
          )}
          {/* Getriebe hinter dem Motor – nur von unten und nur mit dem Getriebeheber */}
          {part(
            'gearbox',
            <>
              <mesh position={[0.9, 0.228, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.085, 0.1, 0.12, 14]} />
                <Mat color="#8d9399" metal={0.75} rough={0.5} />
              </mesh>
              <mesh position={[0.68, 0.2, 0]}>
                <boxGeometry args={[0.34, 0.15, 0.27]} />
                <Mat color={st('gearbox')?.condition === 'defect' && st('gearbox')?.known ? '#6e5a4a' : '#9aa0a7'} metal={0.75} rough={0.5} />
              </mesh>
            </>,
          )}
          {/* Kupplung zwischen Motor und Getriebe: erst nach dem Getriebe erreichbar. Verstärkte Kupplung mit goldenem Sinterbelag */}
          {st('clutch') &&
            part(
              'clutch',
              <>
                <mesh position={[0.905, 0.228, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.078, 0.078, 0.018, 20]} />
                  <Mat color={has('clutch', 'clutch_hd') ? '#c9922e' : st('clutch')?.known && st('clutch')?.condition === 'defect' ? '#4a3a30' : '#6f6a62'} metal={0.4} rough={0.7} />
                </mesh>
                <mesh position={[0.885, 0.228, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.082, 0.082, 0.022, 20]} />
                  <Mat color={has('clutch', 'clutch_hd') ? '#2f6bd8' : '#9aa0a7'} metal={0.8} rough={0.4} />
                </mesh>
              </>,
            )}
          {st('clutch') && !installed('gearbox') && bolts('clutch', [[0.885, 0.15, -0.045], [0.885, 0.15, 0.045], [0.885, 0.148, 0]], 'y-')}
          {/* versetzt angeordnet, damit von schräg vorn keine Schraube die andere verdeckt */}
          {bolts('gearbox', [[0.58, 0.122, -0.11], [0.78, 0.122, -0.03], [0.58, 0.122, 0.11], [0.78, 0.122, 0.03]], 'y-')}
          {/* Zylinderkopf: Reihenmotor ein Ventildeckel, V-Motor je Bank einer */}
          {(vee ? ([['valve_cover', 'gasket', -1], ['valve_cover_b', 'gasket_b', 1]] as const) : ([['valve_cover', 'gasket', 0]] as const)).map(([cover, gasket, bank]) => (
            <Bank key={cover} bank={bank}>
              {part(
                gasket,
                <mesh position={[1.3, 0.69, bank * 0.105]}>
                  <boxGeometry args={[0.73, 0.02, bank ? 0.19 : 0.39]} />
                  <Mat color={st(gasket)?.condition === 'defect' ? '#3a2412' : '#16171a'} rough={0.9} />
                </mesh>,
              )}
              {part(
                cover,
                <>
                  <RB s={[0.7, 0.08, bank ? 0.17 : 0.36]} r={0.022} p={[1.3, 0.74, bank * 0.105]}>
                    <Mat color={diesel ? '#23252a' : '#2b2e33'} metal={0.5} rough={0.45} />
                  </RB>
                  {/* Versteifungsrippen und Öleinfülldeckel */}
                  {[1.06, 1.3, 1.54].map((x) => (
                    <RB key={x} s={[0.02, 0.012, bank ? 0.13 : 0.3]} r={0.005} p={[x + 0.06, 0.781, bank * 0.105]}>
                      <Mat color={diesel ? '#2b2e33' : '#34383e'} metal={0.5} rough={0.45} />
                    </RB>
                  ))}
                  {bank <= 0 && (
                    <group position={[1.15, 0.79, bank ? -0.165 : -0.135]}>
                      <mesh>
                        <cylinderGeometry args={[0.03, 0.034, 0.022, 12]} />
                        <Mat color="#0e0f11" rough={0.6} />
                      </mesh>
                      <mesh position={[0, 0.012, 0]}>
                        <boxGeometry args={[0.05, 0.008, 0.012]} />
                        <Mat color="#e3b21c" rough={0.6} />
                      </mesh>
                    </group>
                  )}
                </>,
              )}
              {bolts(cover, bank ? bankBolts(bank, engine.cylinders, boxer) : COVER_BOLTS)}
            </Bank>
          ))}
          {/* Ventiltrieb unter dem Ventildeckel (beim V-Motor unter dem der Bank 1) */}
          <Bank bank={vee ? -1 : 0}>
            {!installed('valve_cover') &&
              part(
                'rocker',
                <>
                  <mesh position={[1.3, 0.72, vee ? -0.105 : 0.1]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.016, 0.016, 0.62, 8]} />
                    <Mat color={st('rocker')?.condition === 'defect' ? '#6e5a4a' : '#aeb3ba'} metal={0.85} rough={0.35} />
                  </mesh>
                  {/* Nocken und Lagerböcke */}
                  {slots.filter((c) => c.bank <= 0).map((c) => (
                    <RB key={c.n} s={[0.04, 0.045, 0.05]} r={0.012} p={[c.x + 0.04, 0.72, vee ? -0.105 : 0.1]}>
                      <Mat color={st('rocker')?.condition === 'defect' ? '#6e5a4a' : '#c2c7cd'} metal={0.9} rough={0.3} />
                    </RB>
                  ))}
                  <mesh position={[1.3, 0.72, vee ? -0.105 : 0.1]}>
                    <boxGeometry args={[0.62, 0.04, 0.07]} />
                    <primitive object={HIT_MAT} attach="material" />
                  </mesh>
                </>,
              )}
            {!installed('valve_cover') && bolts('rocker', [[1.12, 0.74, vee ? -0.105 : 0.1], [1.44, 0.74, vee ? -0.105 : 0.1]])}
          </Bank>
          {part(
            'engine_cover',
            <>
              <RB s={[0.66, 0.024, vee ? 0.46 : 0.34]} r={0.011} p={[1.28, 0.862, 0]}>
                <Mat color="#1c1e22" rough={0.5} />
              </RB>
              {/* Eine Sicke je Zylinder */}
              {slots.map((c) => (
                <RB key={c.n} s={[0.05, 0.01, vee ? 0.15 : 0.12]} r={0.004} p={[c.x - 0.02, 0.875, vee ? c.bank * 0.14 : 0.105 * (c.n % 2 ? 1 : -1)]}>
                  <Mat color="#25282d" rough={0.45} />
                </RB>
              ))}
              {/* Zierleisten verraten die Bauart: eine je Zylinderbank, beim Diesel blau, beim Turbo rot abgesetzt */}
              {(vee ? [-0.12, 0.12] : [0]).map((z) => (
                <mesh key={z} position={[1.28, 0.874, z]}>
                  <boxGeometry args={[0.07 * engine.cylinders / (vee ? 2 : 1), 0.006, 0.07]} />
                  <Mat color={diesel ? '#2f6fb0' : engine.turbo ? '#b3261e' : '#8d9399'} metal={0.8} rough={0.3} />
                </mesh>
              ))}
            </>,
          )}
          {part(
            'intake_hose',
            <group position={[0, 0, wide]}>
              <mesh position={[1.28, 0.62, 0.262]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.042, 0.042, 0.16, 14]} />
                <Mat color={has('intake_hose', 'intake_sport') ? '#b3261e' : '#151517'} rough={has('intake_hose', 'intake_sport') ? 0.5 : 0.9} />
              </mesh>
              {has('intake_hose', 'intake_sport') && (
                <mesh position={[1.28, 0.62, 0.37]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.07, 0.05, 0.1, 16]} />
                  <Mat color="#c81e1e" rough={0.8} />
                </mesh>
              )}
              {intakeBad && (
                <mesh position={[1.28, 0.662, 0.27]}>
                  <boxGeometry args={[0.05, 0.006, 0.012]} />
                  <meshStandardMaterial color="#000000" roughness={1} />
                </mesh>
              )}
            </group>,
          )}
          {bolts('intake_hose', [[1.28, 0.66, 0.215 + wide]])}
          {part(
            'chain_tensioner',
            <group position={[0, 0, -wide]}>
              <mesh position={[1.45, 0.6, -0.215]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.03, 0.03, 0.07, 6]} />
                <Mat color="#c9a54a" metal={0.85} rough={0.35} />
              </mesh>
              <group position={[1.45, 0.6, -0.23]}>
                <Hit r={0.05} />
              </group>
            </group>,
          )}
          {/* Je Zylinder: Benziner Zündspule über der Kerze, Diesel Einspritzdüse über der Glühkerze */}
          {slots.map(({ n, x, z, bank }) => {
            const top = diesel ? `inj${n}` : `coil${n}`;
            const low = diesel ? `glow${n}` : `plug${n}`;
            const lowBad = st(low)?.condition === 'defect';
            // Reihenmotor: Schraube auf der einen, Stecker auf der anderen Seite. V-Motor: Schraube innen zum V hin, Stecker außen.
            const boltPos: V3 = bank ? [x + 0.05, 0.78, z - bank * 0.06] : [x, 0.78, -0.085];
            const out = bank || 1;
            // Ohne Zylinderkopf gibt es an dieser Bank nichts einzusetzen.
            if (bank <= 0 && !installed('cyl_head')) return null;
            return (
              <Bank key={n} bank={bank}>
                {!installed(top) &&
                  part(
                    low,
                    <>
                      <mesh position={[x, 0.75, z]}>
                        <cylinderGeometry args={diesel ? [0.01, 0.01, 0.1, 8] : [0.018, 0.018, 0.1, 10]} />
                        <Mat color={lowBad ? '#4a4038' : diesel ? '#c9a54a' : '#f0efe9'} metal={diesel ? 0.8 : 0.2} rough={0.4} />
                      </mesh>
                      <mesh position={[x, 0.805, z]}>
                        <cylinderGeometry args={diesel ? [0.016, 0.016, 0.022, 6] : [0.022, 0.022, 0.025, 6]} />
                        <Mat color="#b9bec5" metal={0.9} rough={0.3} />
                      </mesh>
                      {!diesel && (
                        <mesh position={[x, 0.825, z]}>
                          <cylinderGeometry args={[0.006, 0.008, 0.02, 6]} />
                          <Mat color="#8d9399" metal={0.9} rough={0.3} />
                        </mesh>
                      )}
                      <group position={[x, 0.79, z]}>
                        <Hit r={0.032} />
                      </group>
                    </>,
                  )}
                {part(
                  top,
                  diesel ? (
                    <>
                      <mesh position={[x, 0.805, z]}>
                        <cylinderGeometry args={[0.024, 0.03, 0.075, 10]} />
                        <Mat color={has(top, 'injector_hp') ? '#c0262a' : '#aeb3ba'} metal={0.85} rough={0.3} />
                      </mesh>
                      <mesh position={[x, 0.85, z + out * 0.02]}>
                        <boxGeometry args={[0.04, 0.022, 0.09]} />
                        <Mat color="#1b1d21" rough={0.6} />
                      </mesh>
                      {/* Stück der Einspritzleitung */}
                      <mesh position={[x, 0.83, z - out * 0.035]} rotation={[Math.PI / 2, 0, 0]}>
                        <cylinderGeometry args={[0.006, 0.006, 0.05, 6]} />
                        <Mat color="#d9dde2" metal={0.95} rough={0.2} />
                      </mesh>
                    </>
                  ) : (
                    <>
                      <mesh position={[x, 0.8, z]}>
                        <cylinderGeometry args={[0.034, 0.036, 0.06, 14]} />
                        <Mat color="#101113" rough={0.5} />
                      </mesh>
                      <RB s={[0.06, 0.03, 0.11]} r={0.009} p={[x, 0.835, z + out * 0.02]}>
                        <Mat color="#c8501e" rough={0.55} />
                      </RB>
                      <mesh position={[x, 0.851, z + out * 0.005]}>
                        <boxGeometry args={[0.04, 0.003, 0.05]} />
                        <Mat color="#1b1d21" rough={0.6} />
                      </mesh>
                    </>
                  ),
                )}
                {bolts(top, [boltPos])}
                {/* Boxer: Die Bank liegt fast flach – außen hieße unten. Stecker deshalb neben der Spule auf der oberen Seite. */}
                {boxer ? connector(top, [x - 0.07, 0.838, z - bank * 0.03], [-0.05, 0.03, 0]) : connector(top, [x, 0.838, z + out * 0.095], [0, 0.03, out * 0.06])}
              </Bank>
            );
          })}

          {/* Aufladung: Ladeluftrohr quer vor dem Motor, dahinter der Turbolader */}
          {st('charge_pipe') &&
            part(
              'charge_pipe',
              <>
                <mesh position={[1.56, 0.7, 0.52]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.3, 12]} />
                  <Mat color="#9aa0a7" metal={0.85} rough={0.3} />
                </mesh>
                <mesh position={[1.69, 0.7, 0.52]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.039, 0.039, 0.075, 12]} />
                  <Mat color={st('charge_pipe')?.condition === 'defect' ? '#3a2a18' : '#151517'} rough={0.9} />
                </mesh>
                {/* Ladeluftkühler-Kit: großer Frontkühler vor dem Wasserkühler mit Rohren */}
                {has('charge_pipe', 'intercooler') && !bare && (
                  <>
                    <RB s={[0.04, 0.2, 0.92]} r={0.01} p={[2.02, 0.47, 0]}>
                      <Mat color="#aeb3ba" metal={0.85} rough={0.35} />
                    </RB>
                    <mesh position={[1.9, 0.6, 0.5]} rotation={[0.9, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.03, 0.03, 0.3, 10]} />
                      <Mat color="#cfd3d8" metal={0.9} rough={0.25} />
                    </mesh>
                  </>
                )}
              </>,
            )}
          {st('charge_pipe') && bolts('charge_pipe', [[1.69, 0.745, 0.52]])}
          {st('turbo') &&
            part(
              'turbo',
              <group position={[1.8, 0.66, 0.46]} scale={has('turbo', 'turbo_big') ? 1.28 : 1}>
              <group position={[-1.8, -0.66, -0.46]}>
                {/* Verdichter (Alu) mit Schneckengehäuse und Ansaugstutzen */}
                <mesh position={[1.8, 0.66, 0.46]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.058, 0.03, 8, 20]} />
                  <Mat color={has('turbo', 'turbo_big') ? '#2f6bd8' : '#b4b9bf'} metal={0.9} rough={0.35} />
                </mesh>
                <mesh position={[1.8, 0.66, 0.46]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.06, 0.06, 0.06, 16]} />
                  <Mat color={has('turbo', 'turbo_big') ? '#2f6bd8' : '#b4b9bf'} metal={0.9} rough={0.35} />
                </mesh>
                {/* Turbine (Guss) und Lagergehäuse */}
                <mesh position={[1.72, 0.66, 0.46]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.048, 0.027, 8, 18]} />
                  <Mat color="#5a4a3c" metal={0.7} rough={0.65} />
                </mesh>
                <mesh position={[1.74, 0.66, 0.46]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.045, 0.045, 0.09, 14]} />
                  <Mat color="#5a4a3c" metal={0.7} rough={0.6} />
                </mesh>
                <mesh position={[1.85, 0.66, 0.46]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.035, 0.04, 0.04, 14]} />
                  <Mat color="#1b1d21" rough={0.5} />
                </mesh>
                {/* Ladedruckdose */}
                <mesh position={[1.8, 0.6, 0.55]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.03, 0.03, 0.035, 10]} />
                  <Mat color="#c9a54a" metal={0.8} rough={0.4} />
                </mesh>
              </group>
              </group>,
            )}
          {st('turbo') && bolts('turbo', [[1.73, 0.735, 0.46], [1.8, 0.75, 0.42], [1.8, 0.75, 0.5]])}
          {/* Diesel: Abgasrückführung am Kopf, Partikelfilter unter dem Wagenboden */}
          {st('egr') &&
            part(
              'egr',
              <>
                <mesh position={[0.97, 0.72, 0.28 + wide]}>
                  <boxGeometry args={[0.1, 0.08, 0.09]} />
                  <Mat color="#8a9097" metal={0.75} rough={0.45} />
                </mesh>
                <mesh position={[0.97, 0.775, 0.28 + wide]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.035, 12]} />
                  <Mat color="#1b1d21" rough={0.6} />
                </mesh>
              </>,
            )}
          {st('egr') && bolts('egr', [[0.925, 0.765, 0.245 + wide], [1.015, 0.765, 0.315 + wide]])}
          {st('egr') && connector('egr', [0.97, 0.8, 0.28 + wide], [-0.05, 0.04, 0.04])}
          {st('dpf') &&
            part(
              'dpf',
              <>
                <mesh position={[0.72, 0.215, -0.34]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.075, 0.075, 0.36, 16]} />
                  <Mat color={st('dpf')?.condition === 'defect' ? '#3d3a35' : '#8d9399'} metal={0.8} rough={0.5} />
                </mesh>
                {[-1, 1].map((k) => (
                  <mesh key={k} position={[0.72 + k * 0.23, 0.215, -0.34]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.03, 0.03, 0.12, 10]} />
                    <Mat color="#6f757c" metal={0.8} rough={0.5} />
                  </mesh>
                ))}
              </>,
            )}
          {st('dpf') && bolts('dpf', [[0.58, 0.15, -0.34], [0.86, 0.15, -0.34]], 'y-')}

          {/* Riementrieb und Nebenaggregate */}
          {part(
            'belt',
            <>
              <mesh geometry={beltGeometry()} position={[1.69, 0, 0]}>
                <Mat color={beltBad ? '#3b332b' : '#0d0d0e'} rough={0.95} />
              </mesh>
              {beltBad &&
                [-0.18, -0.05, 0.1, 0.21].map((z) => (
                  <mesh key={z} position={[1.69, 0.636, z]}>
                    <boxGeometry args={[0.03, 0.004, 0.006]} />
                    <meshStandardMaterial color="#8a7f70" roughness={1} />
                  </mesh>
                ))}
              {/* Beim Boxer liegen die Köpfe tief hinter dem Riemen: Tippfläche nur oben, sonst verdeckt sie die Kopfschrauben.
                  Sie reicht etwas nach innen und oben, damit der Riemen auch unter der Heckkante (kurzer 356) antippbar bleibt. */}
              <mesh position={[boxer ? 1.65 : 1.7, boxer ? 0.63 : 0.55, 0]}>
                <boxGeometry args={[boxer ? 0.12 : 0.05, boxer ? 0.08 : 0.2, 0.56]} />
                <primitive object={HIT_MAT} attach="material" />
              </mesh>
            </>,
          )}
          {part(
            'alternator',
            <>
              <mesh position={[1.58, 0.58, 0.27]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.075, 0.075, 0.15, 18]} />
                <Mat color="#b4b9bf" metal={0.8} rough={0.45} />
              </mesh>
              {[-0.05, -0.025, 0, 0.025, 0.05].map((dx) => (
                <mesh key={dx} position={[1.58 + dx, 0.58, 0.27]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.079, 0.079, 0.008, 18]} />
                  <Mat color="#8a9097" metal={0.8} rough={0.5} />
                </mesh>
              ))}
              <RB s={[0.16, 0.03, 0.09]} r={0.01} p={[1.58, 0.665, 0.27]}>
                <Mat color="#8a9097" metal={0.7} rough={0.5} />
              </RB>
              <mesh position={[1.69, 0.58, 0.27]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.042, 0.042, 0.03, 16]} />
                <Mat color="#6f757c" metal={0.8} rough={0.4} />
              </mesh>
            </>,
          )}
          {bolts('alternator', [[1.53, 0.68, 0.27], [1.63, 0.68, 0.27]])}
          {connector('alternator', [1.48, 0.6, 0.3], [-0.05, 0.05, 0.03])}
          {part(
            'water_pump',
            <>
              <RB s={[0.14, 0.16, 0.16]} r={0.035} p={[1.58, 0.58, -0.3]}>
                <Mat color="#9aa0a7" metal={0.7} rough={0.5} />
              </RB>
              <mesh position={[1.645, 0.58, -0.3]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.062, 0.07, 0.03, 16]} />
                <Mat color="#aeb3ba" metal={0.75} rough={0.45} />
              </mesh>
              <mesh position={[1.69, 0.58, -0.3]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.048, 0.048, 0.03, 16]} />
                <Mat color="#6f757c" metal={0.8} rough={0.4} />
              </mesh>
            </>,
          )}
          {bolts('water_pump', [[1.53, 0.66, -0.35], [1.63, 0.66, -0.35], [1.53, 0.66, -0.25], [1.63, 0.66, -0.25]])}
          {part(
            'thermostat',
            <>
              <RB s={[0.17, 0.1, 0.1]} r={0.03} p={[1.3, 0.6, -0.235 - wide]}>
                <Mat color="#a7adb4" metal={0.75} rough={0.45} />
              </RB>
              <mesh position={[1.32, 0.63, -0.3 - wide]} rotation={[0.9, 0, 0]}>
                <cylinderGeometry args={[0.028, 0.028, 0.09, 10]} />
                <Mat color="#a7adb4" metal={0.75} rough={0.45} />
              </mesh>
            </>,
          )}
          {bolts('thermostat', [[1.235, 0.65, -0.235 - wide], [1.365, 0.65, -0.235 - wide]])}
          {part(
            'hose',
            <>
              <mesh position={[1.565, 0.69, -0.45]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.03, 0.03, 0.47, 12]} />
                <Mat color="#151517" rough={0.85} />
              </mesh>
              <mesh position={[1.34, 0.675, -0.375]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.03, 0.03, 0.2, 10]} />
                <Mat color="#151517" rough={0.85} />
              </mesh>
              <mesh position={[1.335, 0.69, -0.45]}>
                <sphereGeometry args={[0.031, 10, 8]} />
                <Mat color="#151517" rough={0.85} />
              </mesh>
              {/* Schlauchschellen */}
              {[1.4, 1.76].map((x) => (
                <mesh key={x} position={[x, 0.69, -0.45]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.033, 0.033, 0.014, 12]} />
                  <Mat color="#c9cdd2" metal={0.9} rough={0.3} />
                </mesh>
              ))}
            </>,
          )}
          {bolts('hose', [[1.42, 0.72, -0.45]])}
          {/* Kühler vorn im Motorraum (Netz und Wasserkästen). Größerer Alu-Kühler: blankes Netz, dicker, mit Alu-Kästen */}
          {st('radiator') &&
            part(
              'radiator',
              <>
                <mesh position={[1.957, 0.59, 0]}>
                  <boxGeometry args={has('radiator', 'swap_radiator') ? [0.055, 0.38, 1.02] : [0.035, 0.36, 1.0]} />
                  <Mat color={has('radiator', 'swap_radiator') ? '#c9cfd6' : st('radiator')?.known && st('radiator')?.condition === 'defect' ? '#5a5048' : '#1c1e21'} metal={0.85} rough={has('radiator', 'swap_radiator') ? 0.25 : 0.42} />
                </mesh>
                {/* Oberer Wasserkasten hinter dem Schlossträger: von oben sichtbar, dort sitzen die Halteschrauben */}
                <RB s={[0.06, 0.05, 0.94]} r={0.015} p={[1.93, 0.76, 0]}>
                  <Mat color={has('radiator', 'swap_radiator') ? '#d9dde2' : st('radiator')?.known && st('radiator')?.condition === 'defect' ? '#5a5048' : '#17181b'} metal={has('radiator', 'swap_radiator') ? 0.9 : 0} rough={0.45} />
                </RB>
                {[-1, 1].map((s) => (
                  <RB key={s} s={[0.06, 0.39, 0.06]} r={0.015} p={[1.957, 0.59, s * 0.53]}>
                    <Mat color={has('radiator', 'swap_radiator') ? '#d9dde2' : '#17181b'} metal={has('radiator', 'swap_radiator') ? 0.9 : 0} rough={0.5} />
                  </RB>
                ))}
              </>,
            )}
          {st('radiator') && bolts('radiator', [[1.915, 0.79, -0.38], [1.915, 0.79, 0.38]])}

          {draining && !bare && (
            <mesh position={[1.4, 0.185 - 0.84, 0.08]} raycast={noRay}>
              <cylinderGeometry args={[0.009, 0.005, 1.68, 6]} />
              <meshStandardMaterial color="#0d0905" metalness={0.9} roughness={0.08} />
            </mesh>
          )}
          {/* ---------- Anschlüsse am Fahrzeug: vor einem Motorausbau zu lösen ---------- */}
          {part(
            'mounts',
            <>
              {[-1, 1].map((k) => (
                <RB key={k} s={[0.16, 0.035, 0.09]} r={0.008} p={[1.3, 0.475, k * (0.3 + wide)]}>
                  <Mat color={car?.swap?.parts.includes('swap_mounts') ? '#c8501e' : '#3a3d42'} metal={0.6} rough={0.5} />
                </RB>
              ))}
            </>,
          )}
          {/* Wie in echt von unten gelöst (Hebebühne): Schrauben an der Unterseite der Lager – von oben verdecken Krümmer, Lichtmaschine und Kotflügel */}
          {!bare && bolts('mounts', [[1.24, 0.455, 0.3 + wide], [1.33, 0.455, 0.3 + wide], [1.24, 0.455, -0.3 - wide], [1.33, 0.455, -0.3 - wide]], 'y-')}
          {!bare && (
            <mesh position={[harnessX - 0.03, 0.78, harnessZ - 0.02]} rotation={[0, 0, 0.4]} raycast={noRay}>
              <cylinderGeometry args={[0.012, 0.012, 0.12, 6]} />
              <meshStandardMaterial color="#111214" roughness={0.9} />
            </mesh>
          )}
          {part(
            'harness',
            <RB s={[0.06, 0.04, 0.05]} r={0.008} p={[harnessX, 0.8, harnessZ]}>
              <Mat color="#23262b" rough={0.6} />
            </RB>,
          )}
          {connector('harness', [harnessX, 0.83, harnessZ], [0.04, 0.05, 0.05])}
          {part(
            'downpipe',
            <>
              <mesh position={[0.56, dpY, -0.19]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={has('downpipe', 'exhaust_sport') ? [0.042, 0.042, 0.55, 12] : [0.034, 0.034, 0.55, 10]} />
                <Mat color={has('downpipe', 'exhaust_sport') ? '#cfd3d8' : '#5f4c40'} metal={0.8} rough={has('downpipe', 'exhaust_sport') ? 0.25 : 0.7} />
              </mesh>
              <mesh position={[0.84, dpY, -0.19]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.05, 0.05, 0.02, 12]} />
                <Mat color="#8d9399" metal={0.8} rough={0.4} />
              </mesh>
            </>,
          )}
          {!bare && bolts('downpipe', [[0.86, dpY - 0.045, -0.22], [0.86, dpY - 0.045, -0.16]], 'y-')}
          {/* Heckmotor: Pumpe in der Wagenmitte statt vorn neben der Vorderachse (dort stünde sie vor dem linken Spurstangenkopf) */}
          <group position={[rearEngine && !bare ? (B.bayX ?? REAR_BAY.x) - 0.3 + 1.1 : 0, 0, 0]}>
          {part(
            'fuel_pump',
            <>
              <RB s={[0.16, 0.08, 0.14]} r={0.02} p={[-1.1, fpY, 0.32]}>
                <Mat color={has('fuel_pump', 'fuelpump_hp') ? '#b3261e' : '#3a3d42'} metal={0.5} rough={0.5} />
              </RB>
              <mesh position={[-0.4, fpY, 0.32]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.008, 0.008, 1.3, 5]} />
                <Mat color="#cfd3d8" metal={0.9} rough={0.3} />
              </mesh>
            </>,
          )}
          {/* Schrauben an den Flanschecken außen, damit die Pumpe in der Mitte frei antippbar bleibt */}
          {!bare && bolts('fuel_pump', [[-1.2, fpY - 0.045, 0.27], [-1.0, fpY - 0.045, 0.37]], 'y-')}
          {!bare && connector('fuel_pump', [-1.1, fpY - 0.05, 0.4], [0, -0.04, 0.05])}
          </group>

          {/* ---------- Krümmer (im Auto fest, am Motorständer ausbaubar) ---------- */}
          {!noEngine &&
            (bare ? (
              <>
                {part('intake_manifold', <BayMesh geometry={intakeGeometry(engine)} />)}
                {bolts('intake_manifold', vee ? [[1.05, 0.73, 0.03], [1.05, 0.73, -0.03], [1.55, 0.73, 0.03], [1.55, 0.73, -0.03]] : [[1.0, 0.6, 0.2], [1.15, 0.6, 0.2], [1.45, 0.6, 0.2], [1.6, 0.6, 0.2]], vee ? 'y' : 'z+')}
                {part('exhaust_manifold', <BayMesh geometry={exhaustGeometry(engine, has('exhaust_manifold', 'manifold_sport'))} />)}
                {/* vorderste Schrauben hinter Riemen und Wasserpumpe zurückgesetzt, damit sie am Ständer frei liegen */}
                {bolts('exhaust_manifold', vee ? [[1.1, 0.56, -0.25], [1.42, 0.56, -0.25], [1.1, 0.56, 0.25], [1.42, 0.56, 0.25]] : [[1.0, 0.5, -0.19], [1.17, 0.5, -0.19], [1.34, 0.5, -0.19], [1.5, 0.5, -0.19]], vee ? 'y' : 'z-')}
              </>
            ) : (
              <>
                <mesh geometry={intakeGeometry(engine)} material={bayMaterials()} raycast={noRay} />
                <mesh geometry={exhaustGeometry(engine, has('exhaust_manifold', 'manifold_sport'))} material={bayMaterials()} raycast={noRay} />
              </>
            ))}

          {/* ---------- Motorinneres: nur am Motorständer sichtbar und zugänglich ---------- */}
          {bare && (
            <>
              {part('timing_chain', <BayMesh geometry={chainGeometry(engine)} />)}
              {(vee ? ([['camshaft', 'valve_cover', -1], ['camshaft_b', 'valve_cover_b', 1]] as const) : ([['camshaft', 'valve_cover', 0]] as const)).map(([id, cover, bank]) =>
                !installed(cover) ? (
                  <Bank key={id} bank={bank}>
                    {part(id, <BayMesh geometry={camGeometry(engine, has(id, 'camshaft_sport'))} position={[0, 0.712, bank * 0.105 + (bank ? 0 : -0.04)]} />)}
                    {bolts(id, slots.filter((c) => c.bank === bank).filter((_, i, a) => i === 0 || i === a.length - 1).flatMap((c) => [-1, 1].map((k) => (boxer ? [c.x + 0.05 + k * 0.035, 0.735, bank * 0.105 - bank * 0.035] : [c.x + 0.05, 0.735, bank * 0.105 + (bank ? 0 : -0.04) + k * 0.06]) as V3)))}
                  </Bank>
                ) : null,
              )}
              {slots.map((c) => {
                const hg = vee && c.bank > 0 ? 'head_gasket_b' : 'head_gasket';
                if (installed(hg) && installed('oil_pan')) return null;
                return (
                  <Bank key={c.n} bank={c.bank}>
                    {part(`piston${c.n}`, <BayMesh geometry={pistonGeometry(has(`piston${c.n}`, 'piston_forged'))} position={[c.x, c.bank ? 0.638 : 0.627, c.bank * 0.105]} />)}
                  </Bank>
                );
              })}
              {!installed('oil_pan') && (
                <>
                  {part('oil_pump', <BayMesh geometry={oilPumpGeometry()} />)}
                  {bolts('oil_pump', [[1.53, 0.272, 0.06], [1.6, 0.272, 0.06], [1.56, 0.272, 0.12]], 'y-')}
                  {part('mainbrg', <BayMesh geometry={mainCapsGeometry(engine)} />)}
                  {bolts('mainbrg', mainBolts(engine).slice(0, def('mainbrg').bolts), 'y-')}
                  {part('crank', <BayMesh geometry={crankGeometry(engine)} />)}
                </>
              )}
            </>
          )}

          {/* Unter dem Motor – nur von der Hebebühne aus erreichbar */}
          {part(
            'oil_pan_gasket',
            // Dichtung als Rahmen entlang des Wannenrands: Lager und Kurbelwelle darin bleiben sichtbar und antippbar
            <group position={[1.3, 0.274, 0]}>
              {([[0, 0.145, 0.66, 0.03], [0, -0.145, 0.66, 0.03], [0.315, 0, 0.03, 0.26], [-0.315, 0, 0.03, 0.26]] as const).map(([x, z, w, d], i) => (
                <mesh key={i} position={[x, 0, z]}>
                  <boxGeometry args={[w, 0.012, d]} />
                  <Mat color={oilLeak ? '#3a2412' : '#16171a'} rough={0.9} />
                </mesh>
              ))}
            </group>,
          )}
          {!installed('oil_pan') &&
            part(
              'bearing',
              <mesh position={[1.3, 0.248, 0]}>
                <boxGeometry args={[0.14, 0.035, 0.16]} />
                <Mat color={st('bearing')?.condition === 'defect' ? '#a8703a' : '#aeb3ba'} metal={0.85} rough={0.35} />
              </mesh>,
            )}
          {!installed('oil_pan') && bolts('bearing', [[1.3, 0.23, -0.06], [1.3, 0.23, 0.06]], 'y-')}
          {part(
            'oil_pan',
            <>
              {/* fast so lang wie der Block (0,7 m), damit sie alle Lagerstellen abdeckt */}
              <RB s={[0.62, 0.066, 0.3]} r={0.02} p={[1.3, 0.235, 0]}>
                <Mat color={oilLeak ? '#3d3a35' : '#7b8188'} metal={0.7} rough={oilLeak ? 0.25 : 0.5} />
              </RB>
              {/* Kühlrippen an der Unterseite */}
              {[1.1, 1.18, 1.26].map((x) => (
                <mesh key={x} position={[x, 0.2, -0.02]}>
                  <boxGeometry args={[0.012, 0.01, 0.2]} />
                  <Mat color={oilLeak ? '#3d3a35' : '#70767d'} metal={0.7} rough={0.5} />
                </mesh>
              ))}
            </>,
          )}
          {bolts('oil_pan', [[1.04, 0.202, -0.12], [1.56, 0.202, -0.12], [1.04, 0.202, 0.12], [1.56, 0.202, 0.12]], 'y-')}
          {installed('oil_pan') &&
            part(
              'drain_plug',
              <>
                {/* sitzt seitlich am Wannenrand, damit die Wannenmitte antippbar bleibt */}
                <mesh position={[1.4, 0.193, 0.08]}>
                  <cylinderGeometry args={[0.026, 0.026, 0.022, 6]} />
                  <Mat color="#c9a54a" metal={0.9} rough={0.3} />
                </mesh>
                <group position={[1.4, 0.185, 0.08]}>
                  <Hit r={0.035} />
                </group>
              </>,
            )}
        </group>
        </group>
        </BankTilt.Provider>
      )}

      {!bare && (
      <>
      {/* Motorhaube: Scharnier an der Windschutzscheibe, bei vorn angeschlagener Haube an der Vorderkante */}
      <group ref={hood} position={hoodFront ? [S.F.openX1, S.crown(S.F.openX1) - drop, 0] : [S.F.openX0, S.crown(S.F.openX0) - drop, 0]}>
      <group position={hoodFront ? [S.F.openX0 - S.F.openX1, S.crown(S.F.openX0) - S.crown(S.F.openX1), 0] : [0, 0, 0]}>
        {/* Heckmotor: Lüftungsgitter mit Chromstäben auf dem Motordeckel (schwenkt mit) */}
        {rearEngine && (() => {
          const xa = S.F.openX1 - 0.32;
          const xb = S.F.openX1 - 0.08;
          const y0 = S.crown(S.F.openX0);
          const ya = S.crown(xa) - y0;
          const yb = S.crown(xb) - y0;
          const len = Math.hypot(xb - xa, yb - ya);
          const ang = Math.atan2(yb - ya, xb - xa);
          const mx = (xa + xb) / 2 - S.F.openX0;
          const my = (ya + yb) / 2 + 0.006;
          return (
            <group position={[mx, my, 0]} rotation={[0, 0, ang]}>
              <mesh material={mats.dark} raycast={noRay}>
                <boxGeometry args={[len + 0.02, 0.008, body === 'nine2' ? 0.7 : body === 'nine' ? 0.5 : 0.34]} />
              </mesh>
              {body === 'nine2' && (
                <mesh position={[len / 2 - 0.02, 0.012, 0]} material={mats.tailBar} raycast={noRay}>
                  <boxGeometry args={[0.02, 0.012, 0.3]} />
                </mesh>
              )}
              {(body === 'nine2' ? Array.from({ length: 31 }, (_, i) => (i - 15) * 0.72) : body === 'nine' ? [-11, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 11] : [-7, -5, -3, -1, 1, 3, 5, 7]).map((i) => (
                <mesh key={i} position={[0, 0.008, i * 0.02]} material={body === 'tub' ? mats.chrome : mats.trim} raycast={noRay}>
                  <boxGeometry args={[len, 0.01, 0.01]} />
                </mesh>
              ))}
            </group>
          );
        })()}
        {/* Twingo: drei schräge Lüftungsschlitze vorn rechts in der Haube */}
        {body === 'mono' &&
          [0.27, 0.34, 0.41].map((z) => {
            const x = S.F.openX1 - 0.17;
            const y0 = S.crown(S.F.openX0);
            const ang = Math.atan2(S.crown(x + 0.03) - S.crown(x - 0.03), 0.06);
            return (
              <mesh key={z} position={[x - S.F.openX0, S.topSurf(x, z) - y0 + 0.003, z]} rotation={[0, 0, ang]} scale={[1, 0.25, 0.4]} material={mats.dark} raycast={noRay}>
                <sphereGeometry args={[0.065, 14, 8]} />
              </mesh>
            );
          })}
        {car?.visual?.hood === 1 && (
          <mesh position={[0.5, 0.035, 0]} material={mats.solid} raycast={noRay}>
            <boxGeometry args={[0.55, 0.05, 0.42]} />
          </mesh>
        )}
        {car?.visual?.hood === 1 && (
          <mesh position={[0.79, 0.04, 0]} raycast={noRay}>
            <boxGeometry args={[0.012, 0.035, 0.36]} />
            <meshStandardMaterial color="#0b0c0e" roughness={0.5} />
          </mesh>
        )}
        {/* Offen fängt die Haube keine Tipps ab (sie stünde sonst in den Motoransichten im Weg) – geschlossen wird sie an der freien Kante */}
        <mesh
          geometry={geo.hood}
          material={hoodMats}
          castShadow
          raycast={hoodOpen && (interactive || hoodTap) ? noRay : THREE.Mesh.prototype.raycast}
          userData={{ label: interactive || (hoodTap && handlers) ? `${rearEngine ? 'Motordeckel' : 'Motorhaube'} ${hoodOpen ? 'schließen' : 'öffnen'}` : undefined }}
          onClick={interactive || (hoodTap && handlers) ? tap(handlers!.onHood) : bodyTap}
        />
        {hoodOpen && (interactive || (hoodTap && handlers)) && (() => {
          // Freie Kante der Haube in den Koordinaten dieser Gruppe (x relativ zu openX0)
          const xe = hoodFront ? 0.04 : S.F.openX1 - S.F.openX0 - 0.04;
          const ye = S.crown(S.F.openX0 + xe) - S.crown(S.F.openX0);
          return (
            <group position={[xe, ye, 0]} userData={{ label: `${rearEngine ? 'Motordeckel' : 'Motorhaube'} schließen` }} onClick={tap(handlers!.onHood)}>
              <mesh scale={[0.12, 0.05, Math.min(0.6, B.width * 0.6)]} geometry={HIT_GEO} material={HIT_MAT} />
            </group>
          );
        })()}
      </group>
      </group>

      {corner('fl')}
      {corner('fr')}
      {car && corner('rl')}
      {car && corner('rr')}
      {full && car && st('muffler') && chassis()}
      </>
      )}
    </group>
  );
}
