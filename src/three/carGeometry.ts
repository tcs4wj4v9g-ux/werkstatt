import * as THREE from 'three';
import type { BodyStyle } from '../game/types';
import type { Mesher, PlateSpot } from './mesher';

// Prozedural erzeugte Karosserie: Querschnitte werden entlang der Fahrzeug-
// längsachse (X) aufgespannt ("Lofting"). Bug und Heck laufen als Superellipse
// zusammen, die Flanke trägt eine Charakterlinie und ausgestellte Radläufe,
// das Dach folgt einer weich gerundeten Linie. Kein externes 3D-Modell.
// Fahrtrichtung = +X, Y = oben.

export const HOOD_X0 = 0.8;
export const HOOD_X1 = 2.02;
const CABIN_X1 = 0.82;
export const WHEEL_X = 1.38;
export const WHEEL_Y = 0.33;
export const ARCH_R = 0.39;
/** Glasvorderkante der Vordertür (davor sitzt der Fuß der A-Säule). */
const A_BASE = 0.5;

/** Karosserieform. Der Vorderwagen (ab Windschutzscheibe) ist in der Höhe bei allen gleich – dort sitzt der Motorraum. */
export interface BodySpec {
  /** Hinteres und vorderes Fahrzeugende (x). */
  tail: number;
  nose: number;
  /** Größte halbe Breite. */
  width: number;
  /** Hinterachse (x) und Zusatzspur vorn/hinten gegenüber 0,8 m. */
  rearAxle: number;
  trackF: number;
  trackR: number;
  /** Dachhöhe. */
  roof: number;
  /** Unterkante Heckscheibe, Dachkante hinten, Dachkante vorn. */
  x0: number;
  x1: number;
  x2: number;
  /** Höhe des Hecks (Kofferraumdeckel bzw. Gürtellinie hinten). */
  deck: number;
  /** Höhe der vordersten/hintersten Karosseriespitze und Rundung (größer = kantiger). */
  noseMid: number;
  noseP: number;
  tailMid: number;
  tailP: number;
  tailLen: number;
  /** Rundung der Ecken in der Draufsicht (größer = eckiger). */
  planP: number;
  /** Bodenfreiheit der Schweller. */
  ground: number;
  /** Einzug der Seitenscheiben nach oben und Wölbung von Front-/Heckscheibe in der Draufsicht. */
  tumble: number;
  bowF: number;
  bowR: number;
  /** Ausstellung der Radläufe, Höhe und Tiefe der Charakterlinie. */
  flare: number;
  crease: number;
  creaseDepth: number;
  /** Lackierte bzw. schwarze Säulen zwischen den Seitenfenstern (x-Bereiche). */
  pillars: [number, number][];
  blackPillars: boolean;
  /** Hinteres Ende der Seitenverglasung. */
  glassRear: number;
  /** Türfugen und Türgriffe (x-Positionen); die Vordertür reicht von seams[1] bis seams[0]. */
  seams: number[];
  handles: number[];
  /** Rücksitzlehne sichtbar (bei flachen Coupés ragte sie durch die Heckscheibe). */
  rearSeat: boolean;
  /**
   * Vorderwagen (optional, sonst wie bisher bei allen gleich): Knick zwischen Haube und Kabine (x, Höhe),
   * Gefälle der Haube, Haubenvorder-/hinterkante, Fuß der Windschutzscheibe, Glasvorderkante der Tür, Haubenwölbung.
   */
  cowlX?: number;
  cowlY?: number;
  hoodSlope?: number;
  /** Wölbung der Haube: zusätzlicher Abfall zur Front hin (quadratisch). */
  hoodCurve?: number;
  hoodX0?: number;
  hoodX1?: number;
  cabinX1?: number;
  aBase?: number;
  dome?: number;
  /** Breite der Fahrgastzelle am Fensterfuß relativ zur Karosserie (Standard 0,89; größer = weniger Absatz). */
  cabinK?: number;
  /** Wölbung der Dachlinie (Standard 0,018). */
  roofArc?: number;
  /** Rundung der Heckecken in der Draufsicht (Standard planP + 0,4; größer = kastiger). */
  planPR?: number;
  /** Scharnier der Motorhaube: hinten an der Scheibe (Standard) oder vorn (Haube öffnet von hinten nach vorn). */
  hoodHinge?: 'rear' | 'front';
  /** Öffnung über dem Motor (Standard: Motorhaube vorn). Beim Heckmotor der Motordeckel hinten (x-Bereich). */
  lidX0?: number;
  lidX1?: number;
  /** Hochgezogene Kotflügel über den Rädern (Höhe am Außenrand). */
  haunch?: number;
  /** Heckmotor: Verschiebung des gedrehten Motorraums (größer = weiter vorn; Standard REAR_BAY.x). */
  bayX?: number;
}

/** Vorderwagen einer Karosserie (Standardwerte = gemeinsamer Vorderwagen aller bisherigen Formen). */
export const frontOf = (B: BodySpec) => ({
  cowlX: B.cowlX ?? 0.78,
  cowlY: B.cowlY ?? 0.99,
  slope: B.hoodSlope ?? 0.134,
  curve: B.hoodCurve ?? 0,
  hoodX0: B.hoodX0 ?? HOOD_X0,
  hoodX1: B.hoodX1 ?? HOOD_X1,
  cabinX1: B.cabinX1 ?? CABIN_X1,
  aBase: B.aBase ?? A_BASE,
  dome: B.dome ?? 0.014,
  /** Öffnung über dem Motor und Lage der Motorhaube bzw. des Motordeckels. */
  openX0: B.lidX0 ?? B.hoodX0 ?? HOOD_X0,
  openX1: B.lidX1 ?? B.hoodX1 ?? HOOD_X1,
});

const FOUR_DOOR = { seams: [0.74, -0.32, -1.24], handles: [-0.14, -1.06] };
const TWO_DOOR = { seams: [0.74, -0.56], handles: [-0.38] };
const BASE: Omit<BodySpec, 'roof' | 'x0' | 'x1' | 'x2' | 'pillars' | 'glassRear' | 'seams' | 'handles' | 'rearSeat'> = {
  tail: -2.3, nose: 2.3, width: 0.9, rearAxle: -1.38, trackF: 0, trackR: 0, deck: 1.02, noseMid: 0.57, noseP: 3.4, tailMid: 0.64, tailP: 3.8, tailLen: 0.28,
  planP: 4, ground: 0.27, tumble: 0.2, bowF: 0.15, bowR: 0.12, flare: 0.022, crease: 0.78, creaseDepth: 0.014, blackPillars: true,
};
export const BODY_SPECS: Record<BodyStyle, BodySpec> = {
  // Sportliche Mittelklasse-Limousine: kurzer Kofferraum, ansteigende Gürtellinie, kurzer Überhang hinten.
  sedan: { ...BASE, roof: 1.42, x0: -1.62, x1: -0.92, x2: 0.12, pillars: [[-0.38, -0.27]], glassRear: -1.2, rearSeat: true, ...FOUR_DOOR },
  // Kombi: Dach bis ans Heck, steile Heckklappe, drittes Seitenfenster.
  wagon: { ...BASE, roof: 1.44, x0: -2.26, x1: -2.0, x2: 0.12, deck: 1.03, tailMid: 0.66, tailP: 4.5, tailLen: 0.2, bowR: 0.05, pillars: [[-0.38, -0.27], [-1.36, -1.26]], glassRear: -2.02, rearSeat: true, ...FOUR_DOOR },
  // Kompakter Kleinwagen: kürzer, höher, kurzer Radstand, rundliche Front.
  hatch: { ...BASE, tail: -1.84, rearAxle: -1.16, roof: 1.47, x0: -1.8, x1: -1.5, x2: 0.16, deck: 1.04, noseP: 2.2, planP: 3, tailMid: 0.68, tailP: 3.6, tailLen: 0.2, bowR: 0.06, flare: 0.016, creaseDepth: 0.008, pillars: [[-0.6, -0.49]], glassRear: -1.5, rearSeat: true, ...TWO_DOOR },
  // Coupé: flaches Dach, lange fließende Heckscheibe, rahmenlose Seitenlinie ohne B-Säule.
  coupe: { ...BASE, roof: 1.36, x0: -1.78, x1: -0.66, x2: 0.02, deck: 1.0, tailMid: 0.64, tumble: 0.24, flare: 0.028, pillars: [], glassRear: -1.18, rearSeat: false, ...TWO_DOOR },
  // Sportwagen: flach, breit, lange Haube, kurzes Heck, kräftige Radhäuser.
  sport: { ...BASE, tail: -2.16, nose: 2.34, width: 0.96, rearAxle: -1.28, trackF: 0.05, trackR: 0.07, roof: 1.25, x0: -1.86, x1: -0.62, x2: -0.12, deck: 0.98, noseMid: 0.47, noseP: 2.1, tailMid: 0.66, tailP: 3.4, tailLen: 0.26, planP: 3, ground: 0.23, tumble: 0.3, bowF: 0.2, flare: 0.04, crease: 0.7, creaseDepth: 0.02, pillars: [], glassRear: -0.92, rearSeat: false, ...TWO_DOOR },
  // Oberklasse: lang, breit, langer Radstand, hohe Schulter, stattliches Heck.
  luxury: { ...BASE, tail: -2.52, width: 0.94, rearAxle: -1.58, trackF: 0.03, trackR: 0.04, roof: 1.47, x0: -1.84, x1: -1.14, x2: 0.12, deck: 1.04, noseMid: 0.57, noseP: 3.2, tailMid: 0.66, tailP: 3.4, planP: 4.2, creaseDepth: 0.01, pillars: [[-0.4, -0.28]], glassRear: -1.42, rearSeat: true, seams: [0.74, -0.34, -1.42], handles: [-0.16, -1.22] },
  // Klassiker: schlanke Säulen, niedrige Gürtellinie, kantiger Bug mit Chromstoßstangen.
  // Rundlicher Kleinstwagen (Monospace): 3,45 m, kurze steile Haube, flach geneigte lange Windschutzscheibe weit vorn,
  // hohes flaches Dach, fast senkrechte Heckklappe, kurze Überhänge, schmale Spur. Drei Türen.
  mono: {
    ...BASE, tail: -1.4, nose: 2.07, width: 0.815, rearAxle: -0.97, trackF: -0.11, trackR: -0.13, roof: 1.43, x0: -1.33, x1: -0.98, x2: 0.22,
    deck: 0.95, noseMid: 0.56, noseP: 2.7, tailMid: 0.62, tailP: 5, tailLen: 0.07, planP: 2.6, ground: 0.2, tumble: 0.08, bowF: 0.2, bowR: 0.03,
    flare: 0.01, crease: 0.62, creaseDepth: 0.004, blackPillars: true, pillars: [[-0.42, -0.33]], glassRear: -1.17, rearSeat: true,
    seams: [0.93, -0.33], handles: [-0.2], cowlX: 1.0, cowlY: 1.0, hoodSlope: 0.11, hoodCurve: 0.17, hoodX0: 1.02, hoodX1: 1.9, cabinX1: 1.03, aBase: 0.82, dome: 0, cabinK: 0.94, roofArc: 0.045, planPR: 5.5,
  },
  // Kantige Stufenheck-Limousine der 80er (zweitürig): 4,33 m, Radstand 2,57 m, flache lange Haube, fast senkrechte Front,
  // steile Scheiben, schmale Säulen mit Knick hinten, kurzer flacher Kofferraum, scharfe Seitenkante, eckige Draufsicht.
  box: {
    ...BASE, tail: -2.13, nose: 2.2, width: 0.82, rearAxle: -1.19, trackF: -0.095, trackR: -0.09, roof: 1.39, x0: -1.47, x1: -1.1, x2: 0.08,
    deck: 1.0, noseMid: 0.71, noseP: 6, tailMid: 0.79, tailP: 6, tailLen: 0.05, planP: 7.5, planPR: 6.5, ground: 0.26, tumble: 0.1, bowF: 0.06, bowR: 0.05,
    flare: 0.008, crease: 0.82, creaseDepth: 0.018, blackPillars: true, pillars: [[-0.64, -0.57]], glassRear: -1.38, rearSeat: true,
    seams: [0.74, -0.6], handles: [-0.42], hoodSlope: 0.03, hoodCurve: 0.075, dome: 0.004, cabinK: 0.93, roofArc: 0.006, hoodHinge: 'front',
  },
  // Rundliches Sportcoupé der 50er mit Heckmotor: 3,95 m, Radstand 2,10 m, flache Fronthaube zwischen hochgezogenen Kotflügeln,
  // gewölbtes Dach, langes abfallendes Fließheck mit Motordeckel, kräftige hintere Kotflügel. Zwei Türen.
  tub: {
    ...BASE, tail: -1.62, nose: 2.33, width: 0.83, rearAxle: -0.72, trackF: -0.155, trackR: -0.13, roof: 1.31, x0: -1.02, x1: -0.38, x2: 0.3,
    deck: 0.86, noseMid: 0.5, noseP: 3.6, tailMid: 0.55, tailP: 2.4, tailLen: 0.75, planP: 2.2, planPR: 2.4, ground: 0.22, tumble: 0.16, bowF: 0.05, bowR: 0.08,
    flare: 0.012, crease: 0.6, creaseDepth: 0, blackPillars: false, pillars: [], glassRear: -0.62, rearSeat: false,
    seams: [0.78, -0.42], handles: [-0.3], cowlX: 0.84, cowlY: 0.86, hoodSlope: 0.06, hoodCurve: 0.12, hoodX0: 0.86, hoodX1: 2.0, cabinX1: 0.86, aBase: 0.62,
    dome: 0, cabinK: 0.9, roofArc: 0.03, lidX0: -1.56, lidX1: -0.8, bayX: 0.22, hoodHinge: 'front', haunch: 0.07,
  },
  // Heckmotor-Sportcoupé der späten 80er: 4,25 m, Radstand 2,27 m, abfallende Fronthaube zwischen aufrechten Scheinwerfern,
  // flach geneigte Scheibe, Dachlinie fällt in einem Bogen bis zum Heck, breite Hinterkotflügel, glatte Stoßfänger.
  nine: {
    ...BASE, tail: -1.92, nose: 2.33, width: 0.83, rearAxle: -0.89, trackF: -0.13, trackR: -0.1, roof: 1.31, x0: -1.15, x1: -0.38, x2: 0.28,
    deck: 1.0, noseMid: 0.56, noseP: 4, tailMid: 0.6, tailP: 1.6, tailLen: 0.9, planP: 2.6, planPR: 3.4, ground: 0.2, tumble: 0.14, bowF: 0.05, bowR: 0.08,
    flare: 0.035, crease: 0.6, creaseDepth: 0, blackPillars: true, pillars: [], glassRear: -0.7, rearSeat: false,
    seams: [0.78, -0.45], handles: [-0.32], cowlX: 0.84, cowlY: 0.9, hoodSlope: 0.07, hoodCurve: 0.1, hoodX0: 0.86, hoodX1: 2.0, cabinX1: 0.86, aBase: 0.64,
    dome: 0, cabinK: 0.9, roofArc: 0.025, lidX0: -1.84, lidX1: -1.16, hoodHinge: 'front', haunch: 0.06, bayX: 0,
  },
  // Aktuelles Heckmotor-Sportcoupé: 4,52 m, Radstand 2,45 m, breiter (1,85 m), flache Fronthaube zwischen aufrechten Scheinwerfern,
  // Dachlinie im Bogen bis zum Heck, kräftige Hinterkotflügel, glatte Flächen.
  nine2: {
    ...BASE, tail: -2.1, nose: 2.42, width: 0.9, rearAxle: -1.07, trackF: -0.06, trackR: -0.02, roof: 1.3, x0: -1.3, x1: -0.45, x2: 0.24,
    deck: 1.0, noseMid: 0.55, noseP: 4.2, tailMid: 0.5, tailP: 1.7, tailLen: 0.95, planP: 2.8, planPR: 4, ground: 0.17, tumble: 0.16, bowF: 0.05, bowR: 0.08,
    flare: 0.05, crease: 0.6, creaseDepth: 0, blackPillars: true, pillars: [], glassRear: -0.85, rearSeat: false,
    seams: [0.78, -0.55], handles: [-0.38], cowlX: 0.82, cowlY: 0.9, hoodSlope: 0.07, hoodCurve: 0.1, hoodX0: 0.84, hoodX1: 2.05, cabinX1: 0.84, aBase: 0.62,
    dome: 0, cabinK: 0.9, roofArc: 0.025, lidX0: -2.0, lidX1: -1.32, hoodHinge: 'front', haunch: 0.07, bayX: -0.15,
  },
  // Rundes Designer-Coupé: 4,04 m, Radstand 2,42 m, ein Dachbogen von der Scheibe bis zum kurzen Heck, kreisrunde ausgestellte
  // Radhäuser, schmales, stark eingezogenes Glashaus, runde Haube.
  tt: {
    ...BASE, tail: -1.83, nose: 2.21, width: 0.88, rearAxle: -1.04, trackF: -0.05, trackR: -0.05, roof: 1.36, x0: -1.6, x1: -0.55, x2: 0.22,
    deck: 1.04, noseMid: 0.56, noseP: 2.4, tailMid: 0.55, tailP: 2.6, tailLen: 0.3, planP: 2.6, planPR: 3, ground: 0.2, tumble: 0.3, bowF: 0.1, bowR: 0.14,
    flare: 0.07, crease: 0.62, creaseDepth: 0, blackPillars: true, pillars: [], glassRear: -1.15, rearSeat: false,
    seams: [0.86, -0.42], handles: [-0.28], cowlX: 0.95, cowlY: 1.0, hoodSlope: 0.05, hoodCurve: 0.12, hoodX0: 0.97, cabinX1: 0.97, aBase: 0.72,
    dome: 0, cabinK: 0.83, roofArc: 0.045,
  },
  // Kurzes kantiges Rallye-Coupé der 80er (Rallye-Optik): 4,0 m, Radstand 2,22 m, flache Haube, stumpfe Front, steile Heckscheibe,
  // scharfe Kanten in der Draufsicht, kastenförmig ausgestellte Radläufe.
  quattro: {
    ...BASE, tail: -1.72, nose: 2.3, width: 0.88, rearAxle: -0.84, trackF: -0.04, trackR: -0.04, roof: 1.36, x0: -1.22, x1: -0.6, x2: 0.08,
    deck: 1.04, noseMid: 0.6, noseP: 8, tailMid: 0.72, tailP: 8, tailLen: 0.06, planP: 9, planPR: 9, ground: 0.22, tumble: 0.1, bowF: 0.04, bowR: 0.04,
    flare: 0.09, crease: 0.74, creaseDepth: 0.012, blackPillars: true, pillars: [[-0.66, -0.58]], glassRear: -1.1, rearSeat: false,
    seams: [0.74, -0.54], handles: [-0.4], hoodSlope: 0.05, hoodCurve: 0.05, dome: 0.004, cabinK: 0.93, roofArc: 0.008,
  },
  // Weich gerundete Mittelklasse-Limousine der 90er: 4,48 m, Radstand 2,62 m, runde Nase, sanfter Dachbogen, kurzer runder
  // Kofferraum, glatte Flanken mit leichter Kante, vier Türen.
  b5: {
    ...BASE, tail: -2.18, nose: 2.3, width: 0.865, rearAxle: -1.24, trackF: -0.04, trackR: -0.04, roof: 1.41, x0: -1.62, x1: -0.95, x2: 0.1,
    deck: 1.02, noseMid: 0.6, noseP: 3, tailMid: 0.82, tailP: 3.2, tailLen: 0.3, planP: 3.4, planPR: 3.6, ground: 0.26, tumble: 0.19, bowF: 0.14, bowR: 0.12,
    flare: 0.018, crease: 0.78, creaseDepth: 0.008, blackPillars: true, pillars: [[-0.4, -0.29]], glassRear: -1.32, rearSeat: true,
    seams: [0.74, -0.34, -1.26], handles: [-0.16, -1.08], dome: 0.008, roofArc: 0.03,
  },
  // Sportliche Oberklasse-Limousine um 1990: 4,72 m, Radstand 2,76 m, lange flache Haube (vorn angeschlagen), leicht vorgeneigte
  // Haifischnase, steile schmale Säulen, langer gerader Kofferraum, glatte Flanken mit feiner Kante.
  e34: {
    ...BASE, tail: -2.36, nose: 2.34, width: 0.875, rearAxle: -1.38, trackF: -0.05, trackR: -0.05, roof: 1.39, x0: -1.82, x1: -1.24, x2: 0.08,
    deck: 0.99, noseMid: 0.68, noseP: 7, tailMid: 0.8, tailP: 7, tailLen: 0.08, planP: 6.5, planPR: 7, ground: 0.24, tumble: 0.1, bowF: 0.07, bowR: 0.06,
    flare: 0.012, crease: 0.8, creaseDepth: 0.01, blackPillars: true, pillars: [[-0.47, -0.37]], glassRear: -1.62, rearSeat: true,
    seams: [0.74, -0.41, -1.42], handles: [-0.23, -1.24], hoodSlope: 0.035, hoodCurve: 0.06, dome: 0.006, cabinK: 0.93, roofArc: 0.012, hoodHinge: 'front',
  },
  // Kantiger Kompakter der 80er (drei Türen): 3,99 m, Radstand 2,47 m, kurze Haube mit stumpfer Front, hohes Dach,
  // fast senkrechte Heckklappe, breite C-Säule, eckige Draufsicht, glatte Flanken.
  golf2: {
    ...BASE, tail: -1.83, nose: 2.12, width: 0.83, rearAxle: -1.09, trackF: -0.08, trackR: -0.09, roof: 1.42, x0: -1.74, x1: -1.32, x2: 0.12,
    deck: 1.0, noseMid: 0.62, noseP: 6, tailMid: 0.7, tailP: 4.5, tailLen: 0.12, planP: 6.5, planPR: 6, ground: 0.25, tumble: 0.12, bowF: 0.05, bowR: 0.08,
    flare: 0.008, crease: 0.8, creaseDepth: 0.008, blackPillars: true, pillars: [], glassRear: -1.02, rearSeat: true,
    seams: [0.88, -0.5], handles: [-0.34], cowlX: 0.92, cowlY: 1.0, hoodX0: 0.94, cabinX1: 0.95, aBase: 0.7, hoodSlope: 0.05, hoodCurve: 0.04, hoodX1: 1.94, dome: 0.004, cabinK: 0.93, roofArc: 0.008,
  },
  // Kompakte Sportlimousine der frühen 90er mit Kastenverbreiterungen: 4,43 m, Radstand 2,67 m, flache Haube, kurzer hoher
  // Kofferraum (Flügel), stark ausgestellte eckige Radläufe, tief.
  evo2: {
    ...BASE, tail: -2.15, nose: 2.28, width: 0.85, rearAxle: -1.29, trackF: 0, trackR: 0.01, roof: 1.36, x0: -1.62, x1: -1.0, x2: 0.08,
    deck: 1.03, noseMid: 0.64, noseP: 6, tailMid: 0.78, tailP: 6, tailLen: 0.08, planP: 6, planPR: 6.5, ground: 0.2, tumble: 0.13, bowF: 0.07, bowR: 0.07,
    flare: 0.075, crease: 0.76, creaseDepth: 0.01, blackPillars: true, pillars: [[-0.4, -0.3]], glassRear: -1.34, rearSeat: true,
    seams: [0.74, -0.34, -1.24], handles: [-0.16, -1.08], hoodSlope: 0.06, hoodCurve: 0.06, dome: 0.006, cabinK: 0.93, roofArc: 0.012,
  },
  // Kompaktes modernes Sportcoupé: 4,58 m, Radstand 2,75 m, kurze Überhänge, flache kantige Haube, steile Front, breite
  // ausgestellte Backen, kurzes hohes Heck mit Abrisskante, Dach fällt früh ab.
  g87: {
    ...BASE, tail: -2.32, nose: 2.26, width: 0.94, rearAxle: -1.37, trackF: 0.05, trackR: 0.08, roof: 1.4, x0: -1.78, x1: -0.86, x2: 0.06,
    deck: 1.04, noseMid: 0.62, noseP: 7, tailMid: 0.76, tailP: 7, tailLen: 0.2, planP: 7, planPR: 7.5, ground: 0.2, tumble: 0.17, bowF: 0.12, bowR: 0.1,
    flare: 0.06, crease: 0.78, creaseDepth: 0.026, blackPillars: true, pillars: [], glassRear: -1.24, rearSeat: true,
    seams: [0.74, -0.52], handles: [-0.36], hoodSlope: 0.06, hoodCurve: 0.04, dome: 0.006, cabinK: 0.92, roofArc: 0.016,
  },
  // Großes modernes Sportcoupé: 4,79 m, Radstand 2,86 m, lange Haube, hohe senkrechte Front, fließende Dachlinie bis zum
  // Heck mit Abrisskante, kräftige Backen.
  g82: {
    ...BASE, tail: -2.52, nose: 2.27, width: 0.94, rearAxle: -1.48, trackF: 0.04, trackR: 0.06, roof: 1.39, x0: -1.96, x1: -0.84, x2: 0.04,
    deck: 1.03, noseMid: 0.64, noseP: 6, tailMid: 0.76, tailP: 6.5, tailLen: 0.22, planP: 6, planPR: 6.5, ground: 0.2, tumble: 0.18, bowF: 0.13, bowR: 0.12,
    flare: 0.05, crease: 0.78, creaseDepth: 0.024, blackPillars: true, pillars: [], glassRear: -1.36, rearSeat: true,
    seams: [0.74, -0.6], handles: [-0.44], hoodSlope: 0.05, hoodCurve: 0.05, dome: 0.01, cabinK: 0.92, roofArc: 0.018,
  },
  classic: { ...BASE, tail: -2.26, rearAxle: -1.3, roof: 1.33, x0: -1.56, x1: -0.84, x2: 0.06, deck: 0.96, noseMid: 0.6, noseP: 4.2, tailMid: 0.64, tailP: 4, planP: 4.6, tumble: 0.17, bowF: 0.1, bowR: 0.1, flare: 0.012, crease: 0.82, creaseDepth: 0.02, blackPillars: false, pillars: [], glassRear: -1.24, rearSeat: false, ...TWO_DOOR },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
/** Superellipsen-Viertel: 1 bei t=0, fällt weich auf 0 bei t=1. */
const sup = (t: number, p: number) => Math.pow(1 - Math.pow(clamp01(t), p), 1 / p);

const NT = 6; // Segmente der Oberseite (Haube / Kabinenöffnung)
const NSH = 6; // Segmente der Schulterrundung
/** Lage der Flankenpunkte zwischen Schulter und Schwellerrundung (unterhalb der Charakterlinie). */
const FLANK = [0.2, 0.4, 0.6, 0.8];
const NSILL = 3; // Segmente der Schwellerrundung
const SIDE0 = NT + 3; // erstes Segment, das zur Tür gehört (untere Schulter)
const SIDE1 = NT + NSH + FLANK.length + 5; // letztes Türsegment (Schwellerrundung)
const SKIN = NT + NSH + FLANK.length + 5 + NSILL; // letzter Punkt der Außenhaut im halben Querschnitt

/** Geometrische Beschreibung einer Karosserie – liefert Querschnitte und Oberflächenpunkte für Anbauteile. */
export class Shape {
  readonly F: ReturnType<typeof frontOf>;
  constructor(readonly B: BodySpec) {
    this.F = frontOf(B);
  }

  width(x: number) {
    const B = this.B;
    const L = 0.78;
    if (x > B.nose - L) return B.width * sup((x - (B.nose - L)) / L, B.planP);
    if (x < B.tail + L) return B.width * sup((B.tail + L - x) / L, B.planPR ?? B.planP + 0.4);
    return B.width;
  }

  /** Oberkante auf der Mittellinie (Haube, Schulter unter der Kabine, Heckdeckel). */
  crown(x: number) {
    const B = this.B;
    const F = this.F;
    const hood = (d: number) => F.cowlY - F.slope * d - F.curve * d * d;
    const edge = hood(F.hoodX1 - F.cowlX);
    if (x > F.hoodX1) return B.noseMid + (edge - B.noseMid) * sup((x - F.hoodX1) / (B.nose - F.hoodX1), B.noseP);
    if (x >= F.cowlX) return hood(x - F.cowlX);
    const t0 = B.tail + B.tailLen;
    if (x >= t0) return lerp(F.cowlY, B.deck, smooth((F.cowlX - x) / (F.cowlX - t0)) * 0.6 + ((F.cowlX - x) / (F.cowlX - t0)) * 0.4);
    return B.tailMid + (B.deck - B.tailMid) * sup((t0 - x) / B.tailLen, B.tailP);
  }

  base(x: number) {
    const B = this.B;
    const lf = 0.3;
    const lr = Math.min(0.3, B.tailLen + 0.06);
    if (x > B.nose - lf) return B.noseMid - (B.noseMid - B.ground - 0.02) * sup((x - (B.nose - lf)) / lf, 2.4);
    if (x < B.tail + lr) return B.tailMid - (B.tailMid - B.ground - 0.05) * sup((B.tail + lr - x) / lr, 2.2);
    return B.ground;
  }

  /** 0..1: wie weit der Wagenboden an dieser Stelle für den Motorraum geöffnet ist (Motor vorn bzw. beim Heckmotor hinten). */
  engineOpening(x: number) {
    const F = this.F;
    const rear = this.B.lidX0 !== undefined;
    const [a, b] = rear ? [F.openX0 - 0.1, F.openX1 + 0.05] : [F.openX0 - 0.15, F.openX1 - 0.05];
    const e = 0.08;
    return smooth((x - a) / e) * smooth((b - x) / e);
  }

  /** Unterkante der Außenhaut – im Bereich der Räder zum Radhaus hochgezogen. */
  bottom(x: number) {
    let b = this.base(x);
    for (const xc of [WHEEL_X, this.B.rearAxle]) {
      const dx = Math.abs(x - xc);
      if (dx < ARCH_R) b = Math.max(b, WHEEL_Y - 0.01 + Math.sqrt(ARCH_R * ARCH_R - dx * dx));
    }
    return b;
  }

  /** Hochgezogene Kotflügel: zum Außenrand hin ansteigend, über den Rädern am höchsten. */
  haunch(x: number, z: number, w: number) {
    const h = this.B.haunch;
    if (!h) return 0;
    const along = Math.max(...[WHEEL_X, this.B.rearAxle].map((xc) => Math.exp(-(((x - xc) / 0.5) ** 2))));
    return h * along * Math.min(1, Math.abs(z / w)) ** 3;
  }

  topSurf(x: number, z: number) {
    const w = Math.max(0.05, this.width(x));
    return this.crown(x) - 0.03 * (z / w) ** 2 + this.haunch(x, z, w);
  }

  private flare(x: number, y: number) {
    let f = 0;
    for (const xc of [WHEEL_X, this.B.rearAxle]) {
      const d = Math.hypot(x - xc, y - WHEEL_Y);
      f += this.B.flare * Math.exp(-(((d - ARCH_R - 0.035) / 0.085) ** 2));
    }
    return f;
  }

  /**
   * Halber Querschnitt von der Mitte oben (z=0) außen herum bis zur Bodenmitte.
   * `cut` = false: Außenhaut ohne Radausschnitt – die Flanke läuft glatt über die Räder hinweg.
   */
  section(x: number, cut = true): [number, number][] {
    const B = this.B;
    const w = Math.max(0.004, this.width(x));
    const top = this.crown(x);
    const base = Math.min(this.base(x), top - 0.004);
    const bot = cut ? Math.min(Math.max(base, this.bottom(x)), top - 0.003) : base;
    const k = clamp01((top - bot) / 0.34);
    const sh = 0.13 * k;
    const bc = 0.09 * k;
    const pts: [number, number][] = [];
    for (let i = 0; i <= NT; i++) {
      const z = (i / NT) * 0.8 * w;
      pts.push([z, top - 0.03 * (z / w) ** 2 + this.haunch(x, z, w)]);
    }
    const y08 = top - 0.03 * 0.64 + this.haunch(x, 0.8 * w, w);
    for (let i = 1; i <= NSH; i++) {
      const a = (i / NSH) * (Math.PI / 2);
      const y = y08 - sh * (1 - Math.cos(a));
      pts.push([0.8 * w + 0.185 * w * Math.sin(a) + this.flare(x, y) * (i / NSH) ** 2, y]);
    }
    const ys = y08 - sh;
    const yr = bot + bc;
    // Charakterlinie: darüber leicht nach außen laufend, darunter ein kleiner Rücksprung.
    const yc = B.crease + 0.012 * (0.8 - x);
    const fc = Math.min(0.8, Math.max(0.2, (ys - yc) / Math.max(0.02, ys - yr)));
    const dep = (B.creaseDepth * smooth((yc - yr - 0.03) / 0.1) * smooth((ys - yc - 0.01) / 0.06) * k) / B.width;
    const fa = fc - 0.035;
    const fb = fc + 0.035;
    for (const f of [fa * 0.5, fa, fb, ...FLANK.map((t) => fb + (1 - fb) * t), 1]) {
      const y = lerp(ys, yr, f);
      const rel = f <= fa ? 0.985 + 0.015 * (f / fa) : lerp(1 - dep, 0.968, Math.pow((f - fb) / (1 - fb), 1.4));
      pts.push([w * rel + this.flare(x, y), y]);
    }
    for (let i = 1; i <= NSILL; i++) {
      const a = (i / NSILL) * (Math.PI / 2);
      const y = yr - bc * Math.sin(a);
      pts.push([w * (0.968 - 0.1 * (1 - Math.cos(a))) + this.flare(x, y) * (1 - i / NSILL), y]);
    }
    // Innen fällt der Boden wieder auf Normalhöhe: das ergibt die Radhaus-Innenwand.
    // Die Wand liegt innen von der Bremse – auch bei schmaler Spur (Porsche), sonst verdeckt sie Sattel und Beläge.
    const track = x > (WHEEL_X + B.rearAxle) / 2 ? B.trackF : B.trackR;
    const inner = Math.min(0.66, 0.8 * w, 0.6 + track);
    pts.push([inner, bot]);
    pts.push([Math.max(0, inner - 0.02), base]);
    pts.push([Math.min(0.3, 0.4 * w), base]);
    pts.push([0, base]);
    return pts;
  }

  /** z der Außenhaut an der Flanke in Höhe y. */
  sideZ(x: number, y: number) {
    const s = this.section(x, false);
    let best = 0;
    for (let i = NT; i < s.length - 4; i++) {
      const [z0, y0] = s[i];
      const [z1, y1] = s[i + 1];
      if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) best = Math.max(best, z0 + ((z1 - z0) * (y0 - y)) / (y0 - y1));
    }
    return best || s[NT + NSH][0];
  }

  /**
   * Außenhaut (halbes Profil) mit Normalen der glatten Fläche; im Radausschnitt enden alle Punkte genau auf dem Bogen.
   * So bleibt die Flanke rund um das Rad faltenfrei und der Radlauf bekommt eine saubere Kante.
   */
  skin(x: number): { p: [number, number][]; n: [number, number, number][] } {
    const e = 0.004;
    const s = this.section(x, false).slice(0, SKIN + 1);
    const xa = Math.max(this.B.tail + 0.002, x - e);
    const xb = Math.min(this.B.nose - 0.002, x + e);
    const a = this.section(xa, false);
    const b = this.section(xb, false);
    const n = s.map((_, i): [number, number, number] => {
      const u = s[Math.max(0, i - 1)];
      const v = s[Math.min(SKIN, i + 1)];
      // Tangenten: entlang des Profils (0, dy, dz) und entlang der Längsachse
      let py = v[1] - u[1];
      let pz = v[0] - u[0];
      if (i === 0) py = 0;
      const lx = xb - xa;
      const ly = b[i][1] - a[i][1];
      const lz = b[i][0] - a[i][0];
      // Längs × Profil zeigt nach außen (Mitte oben: +y, Flanke: +z)
      const nx = ly * pz - lz * py;
      const ny = -lx * pz * -1;
      const nz = lx * py * -1;
      const l = Math.hypot(nx, ny, nz) || 1;
      const k = ny < -1e-9 && i < NT ? -1 : 1;
      return [(-nx / l) * k, (ny / l) * k, (nz / l) * k];
    });
    const yb = this.bottom(x);
    if (yb <= this.base(x) + 1e-6) return { p: s, n };
    // Schnitt mit dem Radausschnitt
    let j = SKIN;
    while (j > 0 && s[j - 1][1] < yb) j--;
    if (j === 0 || s[j][1] >= yb) return { p: s, n };
    const f = (s[j - 1][1] - yb) / Math.max(1e-6, s[j - 1][1] - s[j][1]);
    const cp: [number, number] = [s[j - 1][0] + (s[j][0] - s[j - 1][0]) * f, yb];
    const cn = n[j - 1].map((v, k) => v + (n[j][k] - v) * f) as [number, number, number];
    for (let i = j; i <= SKIN; i++) {
      s[i] = cp;
      n[i] = cn;
    }
    return { p: s, n };
  }

  /** Liegt der Punkt im Inneren der Karosserie? */
  inside(x: number, y: number, z: number) {
    const s = this.section(x, false);
    const az = Math.abs(z);
    let c = false;
    // Halbes Profil, über die Mittelachse geschlossen
    for (let i = 0, j = s.length - 1; i < s.length; j = i++) {
      const [zi, yi] = s[i];
      const [zj, yj] = s[j];
      if (yi > y !== yj > y && az < ((zj - zi) * (y - yi)) / (yj - yi) + zi) c = !c;
    }
    return c;
  }

  /** x der Außenhaut an Bug (`dir` = 1) bzw. Heck (-1) für den Punkt (y, z). */
  endX(dir: 1 | -1, y: number, z: number) {
    const B = this.B;
    let lo = dir > 0 ? B.nose - 1.0 : B.tail + 1.0;
    let hi = dir > 0 ? B.nose : B.tail;
    if (!this.inside(lo, y, z)) return lo;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      if (this.inside(m, y, z)) lo = m;
      else hi = m;
    }
    return lo;
  }

  /** Punkt [x, z] der Außenhaut rund um Bug (`dir` 1) bzw. Heck (-1): Winkel `a` (0 = geradeaus, positiv = +z) in Höhe y. */
  wrap(dir: 1 | -1, y: number, a: number): [number, number] {
    const cx = dir > 0 ? this.B.nose - 1 : this.B.tail + 1;
    const ux = dir * Math.cos(a);
    const uz = Math.sin(a);
    let lo = 0;
    let hi = 2.4;
    for (let i = 0; i < 15; i++) {
      const m = (lo + hi) / 2;
      if (this.inside(cx + ux * m, y, uz * m)) lo = m;
      else hi = m;
    }
    return [cx + ux * lo, uz * lo];
  }

  /** Unterkante der Verglasung. */
  beltY(x: number) {
    const B = this.B;
    return this.crown(Math.min(this.F.cowlX, Math.max(B.tail + B.tailLen, x))) - 0.06;
  }

  roofY(x: number) {
    const B = this.B;
    const yb = this.beltY(x);
    const yb0 = this.beltY(B.x0);
    const C1 = this.F.cabinX1;
    const ybF = this.beltY(C1);
    const rear = yb0 + ((x - B.x0) * (B.roof - yb0)) / (B.x1 - B.x0);
    const front = ybF + ((C1 - x) * (B.roof - ybF)) / (C1 - B.x2);
    const flat = B.roof + (B.roofArc ?? 0.018) * Math.sin(clamp01((x - B.x1) / (B.x2 - B.x1)) * Math.PI);
    const k = 0.022;
    const y = -k * Math.log(Math.exp(-rear / k) + Math.exp(-front / k) + Math.exp(-flat / k));
    return Math.max(yb + 0.001, y);
  }

  cabinBase(x: number) {
    return Math.max(0.05, Math.min(0.86, this.width(Math.max(x, this.B.tail + 0.5)) * (this.B.cabinK ?? 0.89)));
  }

  cabinDX(x: number, z: number) {
    const B = this.B;
    const q = (z / this.cabinBase(x)) ** 2;
    return -B.bowF * q * smooth((x - B.x2) / (this.F.cabinX1 - B.x2)) + B.bowR * q * smooth((B.x1 - x) / (B.x1 - B.x0));
  }

  /** Halber Querschnitt der Fahrgastzelle: Dachmitte bis Fensterunterkante. */
  cabinProfile(x: number): [number, number][] {
    const B = this.B;
    const yt = this.roofY(x);
    const yb = this.beltY(x);
    const wb = this.cabinBase(x);
    const rise = clamp01((yt - yb) / (B.roof - yb));
    const wr = wb - B.tumble * rise;
    const k = clamp01((yt - yb) / 0.2);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 4; i++) {
      const z = (i / 4) * 0.88 * wr;
      pts.push([z, yt - 0.028 * k * (z / wr) ** 2]);
    }
    pts.push([0.965 * wr, yt - 0.04 * k]);
    pts.push([wr + 0.008, yt - 0.085 * k]);
    const ys = yt - 0.085 * k;
    for (const t of [0.14, 0.45, 0.75, 1]) pts.push([lerp(wr + 0.008, wb, t) + 0.014 * Math.sin(Math.PI * t) * k, lerp(ys, yb, t)]);
    return pts;
  }
}

function range(a: number, b: number, step: number) {
  const n = Math.max(1, Math.round((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}
const uniq = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  const out: number[] = [];
  for (const x of sorted) if (!out.length || x - out[out.length - 1] > 0.004) out.push(x);
  return out;
};

interface Loft {
  positions: number[];
  ring: number;
  add(x: number, half: [number, number][], dx?: (z: number) => number): void;
}

/** Spiegelt den halben Querschnitt zu einem vollen Ring (z und -z). */
function makeLoft(halfCount: number, closedBottom: boolean): Loft {
  const positions: number[] = [];
  const ring = closedBottom ? halfCount * 2 - 2 : halfCount * 2 - 1;
  return {
    positions,
    ring,
    add(x, half, dx) {
      // Reihenfolge: -z unten … Mitte oben … +z unten
      const full: [number, number][] = [];
      for (let i = half.length - (closedBottom ? 2 : 1); i >= 1; i--) full.push([-half[i][0], half[i][1]]);
      for (let i = 0; i < half.length; i++) full.push(half[i]);
      full.length = ring;
      for (const [z, y] of full) positions.push(x + (dx ? dx(z) : 0), y, z);
    },
  };
}

/** Baut aus einem Punktvorrat und Indexgruppen eine kompakte Geometrie (nur benutzte Punkte). */
function finish(positions: number[], groups: number[][], offset: [number, number, number] = [0, 0, 0], normals?: number[]) {
  const map = new Map<number, number>();
  const pos: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  const g = new THREE.BufferGeometry();
  groups.forEach((idx, m) => {
    if (idx.length) g.addGroup(index.length, idx.length, m);
    for (const i of idx) {
      let n = map.get(i);
      if (n === undefined) {
        n = pos.length / 3;
        map.set(i, n);
        pos.push(positions[i * 3] - offset[0], positions[i * 3 + 1] - offset[1], positions[i * 3 + 2] - offset[2]);
        if (normals) nor.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
      }
      index.push(n);
    }
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  else g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Stützstellen entlang x: an Bug, Heck und Radläufen verdichtet. */
function stations(S: Shape, step: number, arch: number) {
  const B = S.B;
  const F = S.F;
  const inArch = (x: number) => [WHEEL_X, B.rearAxle].some((xc) => Math.abs(x - xc) < ARCH_R + 0.02);
  const xs = [...range(B.tail + 0.02, B.nose - 0.02, step).filter((x) => !inArch(x) && x < F.hoodX1 + 0.02 && x > B.tail + B.tailLen - 0.02), F.openX0, F.openX1, B.x0 + B.bowR, F.cabinX1, ...B.seams];
  const n = Math.round(arch * 0.7);
  for (let k = 0; k <= n; k++) {
    const f = 1 - k / n;
    const add = (start: number, end: number, p: number) => xs.push(start + (end - start) * Math.pow(1 - Math.pow(Math.max(f, 0.03), p), 1 / p));
    add(F.hoodX1, B.nose, B.noseP);
    add(B.nose - 0.78, B.nose, B.planP);
    add(B.tail + B.tailLen, B.tail, B.tailP);
    add(B.tail + 0.78, B.tail, B.planPR ?? B.planP + 0.4);
  }
  for (const xc of [WHEEL_X, B.rearAxle]) {
    // Gleichmäßig im Bogenmaß, an den steilen Enden zusätzlich verdichtet
    for (let k = 0; k <= arch; k++) xs.push(xc + ARCH_R * Math.cos((k / arch) * Math.PI));
    xs.push(xc - ARCH_R - 0.03, xc + ARCH_R + 0.03);
  }
  return uniq(xs.filter((x) => x > B.tail && x < B.nose));
}

function cabinStations(S: Shape, step: number) {
  const B = S.B;
  const C1 = S.F.cabinX1;
  return uniq([...range(B.x0, C1, step), B.x1, B.x2, B.glassRear, S.F.aBase, B.seams[1], ...B.pillars.flat()].filter((x) => x >= B.x0 && x <= C1));
}

const halfSeg = (j: number, mid: number) => (j >= mid ? j - mid : mid - j - 1);

interface Built {
  shell: THREE.BufferGeometry;
  cabin: THREE.BufferGeometry;
  hood: THREE.BufferGeometry;
  /** Vordertüren links (z<0) und rechts, relativ zum Scharnier. */
  doors: [THREE.BufferGeometry, THREE.BufferGeometry];
}

function buildBody(S: Shape, detail: number): Built {
  const B = S.B;
  const F = S.F;
  const d0 = B.seams[0];
  const d1 = B.seams[1];
  const hinge = doorHinge(S);
  const doorIdx: [number[][], number[][]] = [[[], [], []], [[], [], []]];

  // ---- Unterbau ----
  const xs = stations(S, detail ? 0.055 : 0.085, detail ? 18 : 10);
  const half = S.section(0).length;
  // Außenhaut als offener Ring (links unten … Mitte … rechts unten) mit Normalen der glatten Fläche
  const pos0: number[] = [];
  const nor0: number[] = [];
  const R = SKIN * 2 + 1;
  const push = (x: number, y: number, z: number, n: [number, number, number]) => {
    pos0.push(x, y, z);
    nor0.push(n[0], n[1], n[2]);
  };
  const skins = xs.map((x) => S.skin(x));
  xs.forEach((x, k) => {
    const { p, n } = skins[k];
    for (let i = SKIN; i >= 1; i--) push(x, p[i][1], -p[i][0], [n[i][0], n[i][1], -n[i][2]]);
    for (let i = 0; i <= SKIN; i++) push(x, p[i][1], p[i][0], n[i]);
  });
  const idx: number[] = [];
  const open0 = B.x0 + B.bowR;
  /** Dreieck nur, wenn es Fläche hat (am Radausschnitt fallen Punkte zusammen); Umlaufsinn passend zur Normalen. */
  const tri = (out: number[], a: number, b: number, c: number) => {
    const v = (i: number, k: number) => pos0[i * 3 + k];
    const e1 = [v(b, 0) - v(a, 0), v(b, 1) - v(a, 1), v(b, 2) - v(a, 2)];
    const e2 = [v(c, 0) - v(a, 0), v(c, 1) - v(a, 1), v(c, 2) - v(a, 2)];
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (f[0] ** 2 + f[1] ** 2 + f[2] ** 2 < 1e-16) return;
    let d = 0;
    for (const i of [a, b, c]) d += f[0] * nor0[i * 3] + f[1] * nor0[i * 3 + 1] + f[2] * nor0[i * 3 + 2];
    if (d < 0) out.push(a, c, b);
    else out.push(a, b, c);
  };
  for (let s = 0; s < xs.length - 1; s++) {
    const xa = xs[s];
    const xb = xs[s + 1];
    const inHood = xa >= F.openX0 - 1e-6 && xb <= F.openX1 + 1e-6;
    const inCabin = xa >= open0 - 1e-6 && xb <= F.cabinX1 + 1e-6 && !inHood;
    const inDoor = xa >= d1 - 1e-6 && xb <= d0 + 1e-6;
    for (let j = 0; j < R - 1; j++) {
      const hs = halfSeg(j, SKIN);
      if (hs < NT && (inHood || inCabin)) continue; // Öffnung für Motorraum bzw. Innenraum
      const a = s * R + j;
      const out = inDoor && hs >= SIDE0 && hs <= SIDE1 ? doorIdx[j >= SKIN ? 1 : 0][0] : idx;
      tri(out, a, a + 1, a + R);
      tri(out, a + 1, a + R + 1, a + R);
    }
  }
  // Bug- und Heckspitze
  for (const s of [0, xs.length - 1]) {
    const center = pos0.length / 3;
    push(s ? B.nose : B.tail, s ? B.noseMid : B.tailMid, 0, [s ? 1 : -1, 0, 0]);
    for (let j = 0; j < R - 1; j++) tri(idx, s * R + j, s * R + j + 1, center);
    tri(idx, s * R + R - 1, s * R, center);
  }
  // ---- Unterseite: Radlaufkante, Radhaus und Wagenboden (dunkel) ----
  const under: number[] = [];
  const UN = 5;
  const uBase = pos0.length / 3;
  xs.forEach((x, k) => {
    const s = S.section(x);
    const e = skins[k].p[SKIN];
    const inner = s[half - 4];
    // Kante der Außenhaut, 5 cm nach innen umgelegt, Radhauswand, Boden
    const prof: [number, number][] = [e, [Math.max(Math.min(e[0], inner[0]), e[0] - 0.05), e[1]], [Math.min(e[0], inner[0]), e[1]], s[half - 3], s[half - 2]];
    // Unterseite: Normale aus der Steigung des Wagenbodens (an Bug und Heck zieht er sich zur Spitze hoch)
    const g = (S.base(Math.min(B.nose - 0.002, x + 0.004)) - S.base(Math.max(B.tail + 0.002, x - 0.004))) / 0.008;
    const l = Math.hypot(g, 1);
    for (const side of [-1, 1]) for (const [z, y] of prof) push(x, y, side * z, [g / l, -1 / l, 0]);
  });
  for (let s = 0; s < xs.length - 1; s++) {
    // Unter dem Motor kein Bodenblech (wie beim echten Auto): von unten frei an Ölwanne, Lager und Getriebe –
    // auch bei tiefen Autos, deren Ölwanne sonst über dem Bodenblech verschwand.
    const xm = (xs[s] + xs[s + 1]) / 2;
    const open = S.engineOpening(xm) > 0.5;
    // Vor und hinter den Rädern gehört die hochgezogene Unterseite zum lackierten Stoßfänger
    const end = xm > B.nose - 0.3 || xm < B.tail + Math.min(0.3, B.tailLen + 0.06);
    const face = (a: number, b: number, c: number) => (end ? tri(idx, a, b, c) : under.push(a, b, c));
    for (const side of [0, 1])
      for (let j = 0; j < UN - 1; j++) {
        if (open && j > 0) continue;
        const a = uBase + s * UN * 2 + side * UN + j;
        const b = a + UN * 2;
        face(a, a + 1, b);
        face(a + 1, b + 1, b);
      }
    if (!open) {
      const a = uBase + s * UN * 2 + UN - 1;
      face(a, a + UN, a + UN * 2);
      face(a + UN, a + UN * 3, a + UN * 2);
    }
  }
  const shell = finish(pos0, [idx, under], [0, 0, 0], nor0);
  fixUnder(shell);

  // ---- Fahrgastzelle: Gruppe 0 = Lack, 1 = Glas, 2 = schwarze Blenden ----
  const cx = cabinStations(S, detail ? 0.05 : 0.12);
  const chalf = S.cabinProfile(0).length;
  const cab = makeLoft(chalf, false);
  cx.forEach((x) => cab.add(x, S.cabinProfile(x), (z) => S.cabinDX(x, z)));
  const CR = cab.ring;
  const cmid = chalf - 1;
  const groups: number[][] = [[], [], []];
  const base = pos0.length / 3;
  for (let s = 0; s < cx.length - 1; s++) {
    const xm = (cx[s] + cx[s + 1]) / 2;
    const roof = xm > B.x1 && xm < B.x2;
    const pillar = B.pillars.some(([a, b]) => xm > a && xm < b);
    const inDoor = xm > d1 && xm < F.aBase;
    for (let j = 0; j < CR - 1; j++) {
      const hs = halfSeg(j, cmid);
      let m: number;
      if (hs < 4) m = roof ? 0 : 1; // Dachfläche bzw. Front-/Heckscheibe
      else if (hs < 6) m = 0; // Dachholm, A-/C-Säule
      else if (xm < B.glassRear || xm > F.aBase) m = 0; // C-Säule bzw. Fuß der A-Säule
      else if (pillar) m = B.blackPillars ? 2 : 0;
      else if (hs === 6) m = B.blackPillars ? 2 : 0; // oberer Fensterrahmen
      else m = 1;
      const a = s * CR + j;
      const b = a + 1;
      const c = a + CR;
      if (inDoor && hs >= 6) doorIdx[j >= cmid ? 1 : 0][m].push(base + a, base + b, base + c, base + b, base + c + 1, base + c);
      else groups[m].push(a, b, c, b, c + 1, c);
    }
  }
  const cabin = finish(cab.positions, groups);

  // ---- Türen: Flanke des Unterbaus + Fensterrahmen mit Scheibe ----
  // Normalen der Fahrgastzelle aus dem ganzen Netz, damit an der Türfuge kein Knick im Glanz entsteht
  const all = pos0.concat(cab.positions);
  const cabN = new THREE.BufferGeometry();
  cabN.setAttribute('position', new THREE.Float32BufferAttribute(cab.positions, 3));
  cabN.setIndex([...groups.flat(), ...doorIdx.flatMap((d) => d.flat()).filter((i) => i >= base).map((i) => i - base)]);
  cabN.computeVertexNormals();
  const allN = nor0.concat(Array.from(cabN.getAttribute('normal').array));
  cabN.dispose();
  const doors = [0, 1].map((k) => finish(all, doorIdx[k], [hinge[0], 0, (k ? 1 : -1) * hinge[1]], allN)) as [THREE.BufferGeometry, THREE.BufferGeometry];

  // ---- Motorhaube: Außenhaut (Gruppe 0) und dunkle Innenseite (Gruppe 1) ----
  const hx = range(F.openX0 + 0.006, F.openX1 - 0.006, detail ? 0.06 : 0.1);
  const N = detail ? 19 : 11;
  const pos: number[] = [];
  const outer: number[] = [];
  const innerIdx: number[] = [];
  const y0 = S.crown(F.openX0);
  for (const layer of [0, 1]) {
    hx.forEach((x) => {
      const w = S.width(x);
      for (let i = 0; i < N; i++) {
        const z = (i / (N - 1) - 0.5) * 2 * (0.8 * w - 0.006);
        // Powerdome: zwei Sicken, die zur Front hin zusammenlaufen.
        const hw = 0.36 - 0.1 * ((x - F.openX0) / (F.openX1 - F.openX0));
        const dome = Math.abs(z) < hw ? F.dome * Math.cos(((z / hw) * Math.PI) / 2) ** 0.6 : 0;
        const edge = Math.min(1, (0.8 * w - Math.abs(z)) / 0.06, (x - F.openX0) / 0.05, (F.openX1 - x) / 0.05);
        pos.push(x - F.openX0, S.topSurf(x, z) - y0 + 0.003 + dome - (layer ? 0.004 + 0.022 * smooth(edge) : 0), z);
      }
    });
  }
  const layerSize = hx.length * N;
  for (let s = 0; s < hx.length - 1; s++) {
    for (let i = 0; i < N - 1; i++) {
      const a = s * N + i;
      outer.push(a, a + 1, a + N, a + 1, a + N + 1, a + N);
      const b = a + layerSize;
      innerIdx.push(b, b + N, b + 1, b + 1, b + N, b + N + 1);
    }
  }
  const hood = finish(pos, [outer, innerIdx]);
  return { shell, cabin, hood, doors };
}

/** Normalen der Unterseite (Gruppe 1) aus den Flächen; die Außenhaut behält ihre glatten Normalen. */
function fixUnder(g: THREE.BufferGeometry) {
  const grp = g.groups.find((x) => x.materialIndex === 1);
  if (!grp) return;
  const index = Array.from(g.getIndex()!.array).slice(grp.start, grp.start + grp.count);
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', g.getAttribute('position'));
  t.setIndex(index);
  t.computeVertexNormals();
  const n = g.getAttribute('normal');
  const m = t.getAttribute('normal');
  for (const i of new Set(index)) n.setXYZ(i, m.getX(i), m.getY(i), m.getZ(i));
}

/** Scharnierlinie der Vordertür: [x, z]. */
export function doorHinge(S: Shape): [number, number] {
  return [S.B.seams[0], S.width(S.B.seams[0]) - 0.02];
}

/** Abgerundetes Rechteck, in +z extrudiert. */
export function roundedRect(w: number, h: number, r: number, depth: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x, y + r);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
}

/**
 * Aufliegende Fläche, die der Karosserie folgt (Leuchte, Grill, Kennzeichen, Fuge …).
 * `at(u, v)` liefert zu Gitterkoordinaten (-1…1) einen Punkt auf der Oberfläche.
 * `round` 0 = Rechteck, 1 = Ellipse.
 */
function patch(m: Mesher, slot: number, at: (u: number, v: number) => [number, number, number], facing: [number, number, number], round: number, nu: number, nv: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const v = (j / nv) * 2 - 1;
      // Quadrat → abgerundetes Quadrat
      const p = at(u * Math.sqrt(1 - 0.5 * round * v * v), v * Math.sqrt(1 - 0.5 * round * u * u));
      pos.push(p[0], p[1], p[2]);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Ausrichtung prüfen und bei Bedarf umdrehen
  const n = g.getAttribute('normal');
  const c = Math.floor(n.count / 2);
  if (n.getX(c) * facing[0] + n.getY(c) * facing[1] + n.getZ(c) * facing[2] < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  m.add(slot, g);
}

/** Materialgruppe der Kennzeichen (entspricht `SLOT.plate` in carParts.ts). */
const PLATE_SLOT = 8;
/** Kennzeichenflächen mit Bildkoordinaten, der Wölbung von Bug und Heck folgend. */
export function buildPlates(S: Shape, spots: PlateSpot[]) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = 8;
  for (const p of spots) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (const v of [-1, 0, 1]) {
        const u = (i / n) * 2 - 1;
        const y = p.y + (v * p.h) / 2;
        // von außen gelesen: vorn läuft die Schrift nach −z, hinten nach +z
        const z = p.z - p.dir * u * (p.w / 2);
        pos.push(S.endX(p.dir, y, z) + p.dir * (p.lift + 0.007), y, z);
        uv.push((u + 1) / 2, (v + 1) / 2);
      }
    for (let i = 0; i < n; i++) {
      for (const a of [base + i * 3, base + i * 3 + 1]) idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Fläche an Bug (`dir` 1) oder Heck (-1): Mitte (zc, yc), Breite w (in z), Höhe h. */
export function endPatch(m: Mesher, slot: number, S: Shape, dir: 1 | -1, zc: number, yc: number, w: number, h: number, round = 0.5, lift = 0.004, nu = 8, nv = 4) {
  if (slot === PLATE_SLOT && w > 0.3) m.plates.push({ dir, z: zc, y: yc, w, h, lift });
  patch(m, slot, (u, v) => {
    const z = zc + (u * w) / 2;
    const y = yc + (v * h) / 2;
    return [S.endX(dir, y, z) + dir * lift, y, z];
  }, [dir, 0, 0], round, nu, nv);
}

/** Fläche, die um Bug/Heck herumläuft: Winkelmitte `ac`, Winkelbreite `aw` (Bogenmaß), Höhe h um yc. */
export function wrapPatch(m: Mesher, slot: number, S: Shape, dir: 1 | -1, ac: number, aw: number, yc: number, h: number, round = 0.4, lift = 0.004, nu = 10, nv = 4) {
  patch(m, slot, (u, v) => {
    const a = ac + (u * aw) / 2;
    const y = yc + (v * h) / 2;
    const [x, z] = S.wrap(dir, y, a);
    return [x + dir * Math.cos(a) * lift, y, z + Math.sin(a) * lift];
  }, [dir * Math.cos(ac), 0, Math.sin(ac)], round, nu, nv);
}

/**
 * Kreisfläche, die schräg auf die Außenhaut projiziert wird (Rundscheinwerfer über gewölbten Kotflügeln): Mitte auf der Haut
 * unter dem Winkel `a` in Höhe y, Blickrichtung um `tilt` nach oben geneigt. `du`/`dv` versetzen die Mitte in der Lampenebene (m).
 */
export function discPatch(m: Mesher, slot: number, S: Shape, a: number, y: number, tilt: number, r: number, lift: number, du = 0, dv = 0, nu = 12, nv = 12) {
  const [cx, cz] = S.wrap(1, y, a);
  const n = [Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)];
  const t = [-Math.sin(a), 0, Math.cos(a)];
  const b = [-Math.cos(a) * Math.sin(tilt), Math.cos(tilt), -Math.sin(a) * Math.sin(tilt)];
  patch(m, slot, (u, v) => {
    const pu = du + u * r;
    const pv = dv + v * r;
    const at = (d: number): [number, number, number] => [cx + t[0] * pu + b[0] * pv + n[0] * d, y + b[1] * pv + n[1] * d, cz + t[2] * pu + b[2] * pv + n[2] * d];
    // von außen entlang der Blickrichtung bis zur Haut, dann einschachteln
    let d = 0.15;
    while (d > -0.15 && !S.inside(...at(d))) d -= 0.01;
    let lo = d;
    let hi = d + 0.01;
    for (let i = 0; i < 8; i++) {
      const k = (lo + hi) / 2;
      if (S.inside(...at(k))) lo = k;
      else hi = k;
    }
    return at(lo + lift);
  }, [n[0], n[1], n[2]], 1, nu, nv);
}

/** Fläche an der Flanke (`side` 1 = +z): Mitte (xc, yc), Länge w (in x), Höhe h. */
export function sidePatch(m: Mesher, slot: number, S: Shape, side: 1 | -1, xc: number, yc: number, w: number, h: number, round = 0, lift = 0.003, nu = 2, nv = 6) {
  patch(m, slot, (u, v) => {
    const x = xc + (u * w) / 2;
    const y = yc + (v * h) / 2;
    return [x, y, side * (S.sideZ(x, y) + lift)];
  }, [0, 0, side], round, nu, nv);
}

/** Fläche auf Haube/Heckdeckel: Mitte (xc, zc), Länge w (in x), Breite d (in z). */
export function topPatch(m: Mesher, slot: number, S: Shape, xc: number, zc: number, w: number, d: number, round = 0, lift = 0.003, nu = 4, nv = 4) {
  patch(m, slot, (u, v) => {
    const x = xc + (u * w) / 2;
    const z = zc + (v * d) / 2;
    return [x, S.topSurf(x, z) + lift, z];
  }, [0, 1, 0], round, nu, nv);
}

export interface CarGeometry extends Built {
  shape: Shape;
}

const cache = new Map<string, CarGeometry>();
const shapes = new Map<string, Shape>();

/** Form einer Karosserie; mit Kotflügelverbreiterungen breiter, mit stärker ausgestellten Radläufen und mehr Spur. */
export function bodyShape(body: BodyStyle, flares = false) {
  const key = body + (flares ? '+f' : '');
  let s = shapes.get(key);
  if (!s) {
    const B = BODY_SPECS[body];
    shapes.set(key, (s = new Shape(flares ? { ...B, width: B.width + 0.03, flare: B.flare + 0.035, trackF: B.trackF + 0.035, trackR: B.trackR + 0.045 } : B)));
  }
  return s;
}

/** `detail` 0 = grobes Netz (niedrige Grafikstufe), 1 = feines Netz. */
export function carGeometry(body: BodyStyle, detail = 1, flares = false): CarGeometry {
  const key = body + detail + (flares ? '+f' : '');
  let g = cache.get(key);
  if (!g) {
    const shape = bodyShape(body, flares);
    g = { shape, ...buildBody(shape, detail) };
    cache.set(key, g);
  }
  return g;
}

/** Oberkante der Karosserie auf der Mittellinie (für das Haubenscharnier). */
export function topY(x: number, B: BodySpec = BODY_SPECS.sedan) {
  return new Shape(B).crown(x);
}
