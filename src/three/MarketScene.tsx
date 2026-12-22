import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CAR_MODELS } from '../game/data/cars';
import { useGame } from '../game/store';
import { CarModel } from './CarModel';
import { Env } from './Env';
import { OrbitRig } from './OrbitRig';
import { CarShadow, DriveSky, HAZE } from './DriveSky';
import { useGfxSettings } from './gfx';
import { groundMaterial, Trees } from './nature';
import { Person } from './Person';
import { SalesOffice } from './SalesOffice';
import { asphaltTexture, grassDetailTexture } from './textures';

/** Bäume hinter dem Händlerplatz: lockere Reihe, dahinter ein Waldrand. */
const TREES = Array.from({ length: 74 }, (_, i) => {
  const a = (i / 74) * Math.PI * 2 + Math.sin(i * 7.3) * 0.05;
  const d = i % 3 === 0 ? 24 + 6 * Math.abs(Math.sin(i * 3.1)) : 44 + 26 * Math.abs(Math.sin(i * 1.7));
  return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: 8 + 6 * Math.abs(Math.sin(i * 5.7)), conifer: i % 3 === 1 };
});


/** Händlerhof: hier werden Angebote vor Ort besichtigt. `showroom` = Hintergrund des Hauptmenüs. */
export function MarketScene({ showroom = false }: { showroom?: boolean }) {
  const source = useGame((s) => s.marketSource);
  const market = useGame((s) => s.listings);
  const auctions = useGame((s) => s.auctions);
  const listings = source === 'auctions' ? auctions.map((a) => ({ id: a.id, car: a.car })) : market;
  const selected = useGame((s) => s.selected);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  // Bei 25 Inseraten wird nur das gerade besichtigte Auto in 3D geladen – das schont iPad-Speicher und Bildrate.
  const shown = listings[Math.min(selected, listings.length - 1)];
  const z = 0;
  const asphalt = useMemo(() => {
    const t = asphaltTexture().clone();
    t.repeat.set(4, 6.5);
    t.needsUpdate = true;
    return t;
  }, []);

  const G = useGfxSettings();
  const meadow = useMemo(() => {
    const t = grassDetailTexture().clone();
    t.repeat.set(90, 90);
    t.needsUpdate = true;
    return groundMaterial(t, { color: '#626d48' });
  }, []);
  /** Fahne mit Falten. */
  const flag = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.9, 1.9, 14, 10);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7 + p.getY(i) * 0.8) * 0.07 * (0.5 - p.getX(i)));
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => {
    camera.fov = 45;
    camera.updateProjectionMatrix();
  }, [camera]);

  return (
    <>
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 40, 190]} />
      <DriveSky radius={300} clouds={G.clouds} />
      <Env intensity={0.75} kind="sky" />
      <hemisphereLight args={['#dfeaf8', '#6f7458', 0.55]} />
      <directionalLight
        position={[8, 12, 6 + z]}
        intensity={3.2}
        color="#fff1dc"
        castShadow
        shadow-mapSize={[G.shadowMap, G.shadowMap]}
        shadow-normalBias={0.03}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
      />
      <OrbitRig target={[0, 0.7, z]} position={[5.2, 2.1, z + 3.4]} minDist={3} maxDist={11} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} material={meadow}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[16, 26]} />
        <meshStandardMaterial map={asphalt} color="#a3a19c" roughness={0.93} envMapIntensity={0.5} />
      </mesh>
      {/* Randsteine */}
      {([[0, 13.06, 16.3, 0.14], [0, -13.06, 16.3, 0.14], [8.06, 0, 0.14, 26], [-8.06, 0, 0.14, 26]] as const).map(([x, pz, sx, sz]) => (
        <mesh key={`${x}${pz}`} position={[x, 0.05, pz]} receiveShadow>
          <boxGeometry args={[sx, 0.12, sz]} />
          <meshStandardMaterial color="#a5a39c" roughness={0.95} />
        </mesh>
      ))}
      <Trees list={TREES} />
      <SalesOffice />
      {[-9, -3, 3, 9].map((pz) => (
        <group key={pz} position={[7.5, 0, pz]}>
          <mesh position={[0, 3, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.05, 6, 10]} />
            <meshStandardMaterial color="#d5d8db" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0, 4.75, 0.47]} rotation={[0, Math.PI / 2, 0]} geometry={flag}>
            <meshStandardMaterial color={pz % 2 && pz > 0 ? '#d9a01e' : '#c8501e'} side={THREE.DoubleSide} roughness={0.8} />
          </mesh>
        </group>
      ))}

      {showroom ? (
        <>
          <CarShadow length={5.2} width={2.5} />
          <CarModel body="sedan" color="#1f2a44" lod="simple" />
        </>
      ) : (
        shown && (
          <group key={shown.id}>
            <CarShadow length={5.2} width={2.5} />
            <CarModel body={CAR_MODELS[shown.car.modelId].body} color={shown.car.color} car={shown.car} lod="simple" />
            {(
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
                <ringGeometry args={[2.95, 3.03, 72]} />
                <meshStandardMaterial color="#d8b23a" roughness={0.85} />
              </mesh>
            )}
            {(
              <group position={[-4.6, 0, 2.3]} rotation={[0, 1.9, 0]}>
                <Person top="#3b4a66" />
              </group>
            )}
          </group>
        )
      )}
    </>
  );
}
