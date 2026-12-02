import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TOOL_MAP } from '../game/data/tools';
import { openBox, remotePlayers, useChat, useCoop } from '../net/coop';
import { useGame } from '../game/store';
import { SLOTS } from '../game/data/workshop';
import { TASKS, type Employee } from '../game/staff';
import { Interactable } from './Interactable';
import { mat, Mesher } from './mesher';
import { place, type Box } from './player';
import { textTexture } from './textures';
import { DECO, decoMaterials } from './workshopDecor';

// Koop: Werkzeugkisten mit eigenem Bestand und die Figuren der Mitspieler.

type V3 = [number, number, number];
/** Standorte der Werkzeugkisten (der bestehende Werkzeugschrank ist die vierte Kiste). */
export const BOX_SITES: { id: string; label: string; p: V3; rot: number; size: [number, number]; pro?: boolean }[] = [
  { id: 'kiste_a', label: 'Werkzeugkiste A', p: [-1.3, 0, -0.76], rot: 0, size: [0.8, 0.46] },
  { id: 'kiste_b', label: 'Werkzeugkiste B', p: [-1.3, 0, 0.76], rot: 0, size: [0.8, 0.46] },
  { id: 'spezial', label: 'Spezialwerkzeugschrank', p: [2.45, 0, 5.3], rot: 0, size: [0.9, 0.5] },
  // Halle 2: zweiter Schrank in der Motorenbau-Nische, Tür zur Halle (steht auch im Einzelspiel, Hindernis in siteBoxes)
  { id: 'spezial2', label: 'Spezialwerkzeugschrank Halle 2', p: [11.95, 0, -11.6], rot: Math.PI / 2, size: [0.5, 0.9], pro: true },
];
/** Hindernisse der Koop-Kisten für die Laufsteuerung. */
export const coopBoxes = (): Box[] => BOX_SITES.filter((b) => !b.pro).map((b) => ({ minX: b.p[0] - b.size[0] / 2, maxX: b.p[0] + b.size[0] / 2, minZ: b.p[2] - b.size[1] / 2, maxZ: b.p[2] + b.size[1] / 2 }));

let cartGeo: THREE.BufferGeometry | null = null;
let lockerGeo: THREE.BufferGeometry | null = null;
/** Rollwagen mit Schubladen und Ablage. */
function cart() {
  if (!cartGeo) {
    const m = new Mesher(10);
    m.rbox(DECO.red, [0.76, 0.62, 0.42], 0.02, [0, 0.47, 0]);
    for (const y of [0.26, 0.4, 0.54, 0.68]) {
      m.box(DECO.steelDark, [0.7, 0.008, 0.01], [0, y - 0.065, 0.212]);
      m.box(DECO.chrome, [0.5, 0.018, 0.02], [0, y, 0.22]);
    }
    m.rbox(DECO.steelDark, [0.8, 0.03, 0.46], 0.01, [0, 0.795, 0]);
    m.rbox(DECO.black, [0.74, 0.01, 0.4], 0.004, [0, 0.815, 0]);
    for (const x of [-0.42, 0.42]) m.tube(DECO.chrome, [[x, 0.6, -0.1], [x * 1.08, 0.75, -0.1], [x * 1.08, 0.75, 0.1], [x, 0.6, 0.1]], 0.012, 5);
    for (const x of [-0.3, 0.3]) for (const z of [-0.16, 0.16]) m.cyl(DECO.black, 0.055, 0.055, 0.04, [x, 0.06, z], [Math.PI / 2, 0, 0], 10);
    // Werkzeug auf der Ablage
    m.box(DECO.chrome, [0.3, 0.02, 0.03], [-0.12, 0.83, 0.05], [0, 0.3, 0]);
    m.cyl(DECO.chrome, 0.018, 0.018, 0.06, [0.2, 0.845, -0.08], undefined, 8);
    cartGeo = m.build();
  }
  return cartGeo;
}
/** Abschließbarer Stahlschrank für das Spezialwerkzeug. */
function locker() {
  if (!lockerGeo) {
    const m = new Mesher(10);
    m.rbox(DECO.blue, [0.86, 1.5, 0.46], 0.015, [0, 0.78, 0]);
    for (const x of [-0.215, 0.215]) m.box(DECO.steelDark, [0.4, 1.38, 0.008], [x, 0.78, -0.232]);
    for (const x of [-0.03, 0.03]) m.box(DECO.chrome, [0.018, 0.16, 0.02], [x, 0.85, -0.245]);
    m.box(DECO.yellow, [0.5, 0.09, 0.006], [0, 1.36, -0.238]);
    for (const x of [-0.36, 0.36]) for (const z of [-0.17, 0.17]) m.box(DECO.black, [0.06, 0.04, 0.06], [x, 0.02, z]);
    lockerGeo = m.build();
  }
  return lockerGeo;
}

/** Kisten an den Hebebühnen und der Spezialwerkzeugschrank – nur im Koop vorhanden. */
export function ToolBoxes() {
  const active = useCoop((c) => c.status !== 'off');
  const tools = useCoop((c) => c.tools);
  const pro = useGame((s) => s.upgrades.includes('loc_pro'));
  // Im Einzelspiel steht nur der Schrank in Halle 2 (öffnet den Werkzeugschrank wie der Werkzeugwagen dort).
  const sites = BOX_SITES.filter((b) => (b.pro ? pro : active));
  if (!sites.length) return null;
  return (
    <>
      {sites.map((b) => {
        const n = tools.filter((t) => t.box === b.id).length;
        const special = b.id.startsWith('spezial');
        return (
          <Interactable key={b.id} id={`box_${b.id}`} label={active ? `${b.label} (${n} Werkzeuge)` : b.label} onUse={() => (active ? openBox(b.id) : useGame.getState().setPanel('cabinet'))} position={b.p} rotation={[0, b.rot, 0]} halo={special ? [0.92, 1.56, 0.52] : [0.86, 0.9, 0.5]} haloPos={[0, special ? 0.78 : 0.45, 0]}>
            <mesh geometry={special ? locker() : cart()} material={decoMaterials()} castShadow />
            <mesh position={[0, special ? 1.36 : 0.5, special ? -0.243 : 0.214]} rotation={[0, special ? Math.PI : 0, 0]}>
              <planeGeometry args={[special ? 0.48 : 0.34, 0.075]} />
              <meshStandardMaterial map={textTexture(special ? 'SPEZIALWERKZEUG' : b.id === 'kiste_a' ? 'KISTE A' : 'KISTE B', { bg: '#e3a81c', fg: '#16181d', w: 256, h: 56, font: 34 })} roughness={0.7} />
            </mesh>
          </Interactable>
        );
      })}
    </>
  );
}

let bodyGeo: THREE.BufferGeometry | null = null;
const FIG = { overall: 0, skin: 1, dark: 2, cap: 3, tool: 4 } as const;
/** Mechanikerfigur: Arbeitsanzug, Kappe, Arme; Blickrichtung = +Z der Figur. */
function figure() {
  if (!bodyGeo) {
    const m = new Mesher(5);
    // Beine, Stiefel, Rumpf im Arbeitsanzug
    for (const x of [-0.1, 0.1]) {
      m.add(FIG.overall, new THREE.CapsuleGeometry(0.085, 0.62, 4, 10), mat([x, 0.48, 0]));
      m.rbox(FIG.dark, [0.13, 0.09, 0.26], 0.03, [x, 0.045, 0.04]);
    }
    m.add(FIG.overall, new THREE.CapsuleGeometry(0.2, 0.36, 4, 12), mat([0, 1.14, 0], [0, 0, 0], [1, 1, 0.72]));
    m.rbox(FIG.dark, [0.34, 0.05, 0.25], 0.015, [0, 0.9, 0]);
    // Latz und Brusttasche
    m.rbox(FIG.dark, [0.22, 0.2, 0.02], 0.008, [0, 1.24, 0.15]);
    // Arme: linker hängt, rechter ist angewinkelt und hält das Werkzeug
    m.add(FIG.overall, new THREE.CapsuleGeometry(0.06, 0.46, 4, 8), mat([-0.27, 1.1, 0], [0, 0, -0.12]));
    m.sphere(FIG.skin, 0.058, [-0.3, 0.82, 0], 1, 8);
    m.add(FIG.overall, new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), mat([0.27, 1.22, 0.02], [0.2, 0, 0.12]));
    m.add(FIG.overall, new THREE.CapsuleGeometry(0.055, 0.2, 4, 8), mat([0.28, 1.07, 0.16], [1.25, 0, 0]));
    m.sphere(FIG.skin, 0.058, [0.28, 1.1, 0.32], 1, 8);
    // Hals, Kopf, Kappe mit Schirm
    m.cyl(FIG.skin, 0.055, 0.06, 0.08, [0, 1.47, 0], undefined, 8);
    m.sphere(FIG.skin, 0.125, [0, 1.6, 0], [1, 1.1, 1.05], 14);
    m.sphere(FIG.cap, 0.132, [0, 1.645, -0.005], [1, 0.62, 1.05], 14);
    m.rbox(FIG.cap, [0.2, 0.018, 0.12], 0.008, [0, 1.648, 0.15], [0.12, 0, 0]);
    // Augen deuten die Blickrichtung an
    for (const x of [-0.045, 0.045]) m.sphere(FIG.dark, 0.014, [x, 1.61, 0.118], 1, 6);
    bodyGeo = m.build();
  }
  return bodyGeo;
}
const COLORS = ['#c8501e', '#1f6fb2', '#2f6b3a', '#7a3fa0'];

/** Sprechblase als Bild: weiße abgerundete Blase mit Spitze nach unten, Text umbrochen (höchstens 5 Zeilen). */
function bubbleTexture(text: string) {
  const W = 512;
  const font = 34;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  ctx.font = `600 ${font}px system-ui, -apple-system, sans-serif`;
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > W - 60 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > 5) {
    lines.length = 5;
    lines[4] = lines[4].replace(/.{0,2}$/, '…');
  }
  const width = Math.min(W, Math.max(160, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 60));
  const H = lines.length * (font + 8) + 40 + 26;
  c.width = W;
  c.height = H;
  const x0 = (W - width) / 2;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.96)';
  g.strokeStyle = 'rgba(20,22,26,0.35)';
  g.lineWidth = 3;
  const r = 26;
  const bh = H - 26;
  g.beginPath();
  g.moveTo(x0 + r, 2);
  g.arcTo(x0 + width - 2, 2, x0 + width - 2, bh, r);
  g.arcTo(x0 + width - 2, bh, x0 + 2, bh, r);
  g.lineTo(W / 2 + 18, bh);
  g.lineTo(W / 2, H - 2);
  g.lineTo(W / 2 - 18, bh);
  g.arcTo(x0 + 2, bh, x0 + 2, 2, r);
  g.arcTo(x0 + 2, 2, x0 + width - 2, 2, r);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#16181d';
  g.font = `600 ${font}px system-ui, -apple-system, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, W / 2, 20 + i * (font + 8)));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, aspect: H / W };
}

/** Sprechblase über dem Kopf eines Mitglieds; verschwindet nach der Lesezeit (mindestens fünf Sekunden). */
function Bubble({ id }: { id: string }) {
  const bubble = useChat((c) => c.bubbles[id]);
  const ref = useRef<THREE.Sprite>(null);
  const made = useMemo(() => (bubble ? bubbleTexture(bubble.text) : null), [bubble?.text, bubble?.until]);
  const mat = useMemo(() => (made ? new THREE.SpriteMaterial({ map: made.tex, depthTest: false, transparent: true, fog: false, toneMapped: false }) : null), [made]);
  useEffect(() => () => {
    made?.tex.dispose();
    mat?.dispose();
  }, [made, mat]);
  useFrame(() => {
    const sp = ref.current;
    if (!sp || !bubble) return;
    const left = bubble.until - performance.now();
    sp.visible = left > 0;
    // in der letzten halben Sekunde ausblenden
    (sp.material as THREE.SpriteMaterial).opacity = Math.min(1, left / 500);
  });
  if (!made || !mat) return null;
  const w = 1.5;
  return <sprite ref={ref} position={[0, 2.12 + (w * made.aspect) / 2, 0]} scale={[w, w * made.aspect, 1]} material={mat} renderOrder={10} raycast={() => null} />;
}

function Avatar({ id, index }: { id: string; index: number }) {
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const tool = useRef<THREE.Mesh>(null);
  const shown = useRef({ x: 0, z: 0, yaw: 0, init: false, bob: 0 });
  const name = useCoop((c) => c.members.find((m) => m.id === id)?.name ?? 'Partner');
  const mats = useMemo(() => {
    const list: THREE.Material[] = [];
    list[FIG.overall] = new THREE.MeshStandardMaterial({ color: COLORS[index % COLORS.length], roughness: 0.85 });
    list[FIG.skin] = new THREE.MeshStandardMaterial({ color: '#e2b48c', roughness: 0.8 });
    list[FIG.dark] = new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.7 });
    list[FIG.cap] = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.6 });
    list[FIG.tool] = new THREE.MeshStandardMaterial({ color: '#cfd3d8', metalness: 0.9, roughness: 0.3 });
    return list;
  }, [index]);
  const label = useMemo(() => {
    const t = textTexture(name, { bg: '#16181d', fg: '#ffffff', w: 256, h: 64, font: 40 });
    return new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, opacity: 0.92 });
  }, [name]);
  const toolLabel = useRef('');
  const toolSprite = useRef<THREE.Sprite>(null);

  useFrame((_, dt) => {
    const g = root.current;
    const p = remotePlayers.get(id);
    if (!g) return;
    // Nur in der Halle sichtbar (auf Probefahrt oder beim Händler ist der Partner woanders).
    g.visible = !!p && p.scene === 'garage' && (p.place ?? 'werkstatt') === place.at;
    if (!p || !g.visible) return;
    const s = shown.current;
    if (!s.init) Object.assign(s, { x: p.x, z: p.z, yaw: p.yaw, init: true });
    // Weiches Nachführen: gleicht die niedrige Übertragungsrate und kurze Aussetzer aus.
    const k = 1 - Math.exp(-dt * 9);
    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const far = Math.hypot(dx, dz) > 4;
    s.x += far ? dx : dx * k;
    s.z += far ? dz : dz * k;
    let dy = p.yaw - s.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    s.yaw += dy * k;
    const moving = Math.hypot(dx, dz) > 0.03;
    s.bob += dt * (moving ? 10 : 0);
    g.position.set(s.x, moving ? Math.abs(Math.sin(s.bob)) * 0.025 : 0, s.z);
    // Die Kamera blickt entlang -Z; die Figur ist mit Blick nach +Z gebaut.
    g.rotation.y = s.yaw + Math.PI;
    if (head.current) head.current.rotation.x = -Math.max(-0.6, Math.min(0.6, p.pitch)) * 0.6;
    const held = TOOL_MAP[p.tool]?.kind !== 'builtin' || p.tool === 'lamp';
    if (tool.current) tool.current.visible = held;
    if (toolSprite.current && toolLabel.current !== p.tool) {
      toolLabel.current = p.tool;
      const t = textTexture(`${TOOL_MAP[p.tool]?.icon ?? ''} ${TOOL_MAP[p.tool]?.short ?? ''}`, { bg: '#e3a81c', fg: '#16181d', w: 256, h: 64, font: 38 });
      // altes Schild freigeben, sonst sammeln sich bei jedem Werkzeugwechsel des Partners Texturen an
      const old = toolSprite.current.material as THREE.SpriteMaterial;
      toolSprite.current.material = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, opacity: 0.92 });
      old.map?.dispose();
      old.dispose();
    }
  });

  return (
    <group ref={root} visible={false} userData={{ label: name, noProbe: false }}>
      <group ref={head}>
        <mesh geometry={figure()} material={mats} castShadow raycast={() => null} />
      </group>
      {/* Werkzeug in der rechten Hand */}
      <mesh ref={tool} position={[0.28, 1.13, 0.4]} rotation={[0.5, 0, 0]} material={mats[FIG.tool]} raycast={() => null}>
        <boxGeometry args={[0.03, 0.03, 0.26]} />
      </mesh>
      <sprite position={[0, 1.95, 0]} scale={[0.4, 0.1, 1]} material={label} raycast={() => null} />
      <sprite ref={toolSprite} position={[0, 1.84, 0]} scale={[0.32, 0.08, 1]} raycast={() => null} />
      <Bubble id={id} />
    </group>
  );
}

/** Figuren aller anderen Mitglieder, die gerade online sind. */
export function Avatars() {
  const me = useCoop((c) => c.me);
  const ids = useCoop((c) => c.members.filter((m) => m.id !== c.me && m.online).map((m) => m.id).join());
  const all = useCoop((c) => c.members.map((m) => m.id).join());
  if (!me || !ids) return null;
  const order = all.split(',');
  return (
    <>
      {ids.split(',').map((id) => (
        <Avatar key={id} id={id} index={order.indexOf(id)} />
      ))}
    </>
  );
}

/**
 * Mitarbeiter in der Halle: stehen neben dem Auto auf ihrem Stellplatz, arbeiten sichtbar (leichtes Wippen),
 * Namensschild mit dem laufenden Auftrag. Nur am eigenen Ort (Werkstatt, Halle 2 …).
 */
export function Workers() {
  const staff = useGame((s) => s.career.staff);
  const list = Object.values(staff ?? {}).filter((e) => e.bay !== null && SLOTS[e.bay!]);
  return (
    <>
      {list.map((e, i) => (
        <Worker key={e.id} e={e} index={i} />
      ))}
    </>
  );
}

function Worker({ e, index }: { e: Employee; index: number }) {
  const root = useRef<THREE.Group>(null);
  const slot = SLOTS[e.bay!];
  const mats = useMemo(() => {
    const list: THREE.Material[] = [];
    list[FIG.overall] = new THREE.MeshStandardMaterial({ color: ['#2a4f8f', '#3d6b3a', '#8a5a1e', '#5a2f6b'][index % 4], roughness: 0.85 });
    list[FIG.skin] = new THREE.MeshStandardMaterial({ color: ['#e2b48c', '#c68e63', '#f0c9a5', '#8d5a3c'][index % 4], roughness: 0.8 });
    list[FIG.dark] = new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.7 });
    list[FIG.cap] = new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.6 });
    list[FIG.tool] = new THREE.MeshStandardMaterial({ color: '#cfd3d8', metalness: 0.9, roughness: 0.3 });
    return list;
  }, [index]);
  const text = `${e.name.split(' ')[0]} · ${e.task ? TASKS[e.task.kind].name : 'wartet'}`;
  const label = useMemo(() => new THREE.SpriteMaterial({ map: textTexture(text, { bg: '#16181d', fg: '#ffb46a', w: 384, h: 64, font: 34 }), depthTest: false, transparent: true, opacity: 0.92 }), [text]);
  // neben der Fahrertür (Fahrzeug-z = −1,5 m), Blick zum Auto
  const c = Math.cos(slot.rot);
  const sn = Math.sin(slot.rot);
  const lx = 0.3;
  const lz = -1.55;
  const x = slot.x + lx * c + lz * sn;
  const z = slot.z - lx * sn + lz * c;
  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    g.visible = (slot.place ?? 'werkstatt') === place.at;
    // bei der Arbeit: vorgebeugt und leicht wippend
    const t = clock.elapsedTime + index;
    g.rotation.x = e.task ? 0.22 + Math.sin(t * 3) * 0.05 : 0;
    g.position.y = e.task ? Math.abs(Math.sin(t * 3)) * 0.02 : 0;
  });
  return (
    <group position={[x, 0, z]} rotation={[0, slot.rot, 0]}>
      <group ref={root}>
        <mesh geometry={figure()} material={mats} castShadow raycast={() => null} />
        <sprite material={label} position={[0, 2.05, 0]} scale={[1.2, 0.2, 1]} raycast={() => null} />
      </group>
    </group>
  );
}
