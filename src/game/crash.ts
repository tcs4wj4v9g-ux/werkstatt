/**
 * Unfallschäden bei Probefahrt und Rennen: Einschläge (Leitplanke, Baum, Haus, anderes Auto) werden während der Fahrt
 * gesammelt und beim Ende der Fahrt auf das Auto übertragen:
 *  - Beulen (`ZoneState.dent`, 0…1) im getroffenen Karosseriebereich – sichtbar eingedrückt, mindern den Wert,
 *    werden in der Lackierkabine ausgebeult (Schleifer) und dann lackiert.
 *  - Harte Treffer beschädigen Bauteile: vorn den Kühler, an einer vorderen Ecke Querlenker bzw. Spurstange,
 *    hinten den Endschalldämpfer.
 */
import type { CarInstance, ZoneId } from './types';
import { defsOf } from './data/components';
import type { VehicleSpec } from './vehicle';

export interface CrashLog {
  /** Beulenzuwachs je Bereich (0…1). */
  dents: Partial<Record<ZoneId, number>>;
  /** Beschädigte Bauteile (Kennungen). */
  parts: string[];
  /** Stärkster Einschlag (m/s). */
  worst: number;
}

export const newCrash = (): CrashLog => ({ dents: {}, parts: [], worst: 0 });

/**
 * Laufendes Protokoll der aktuellen Fahrt (schreibt die Fahrszene, liest der Spielstand beim Beenden).
 * `counts`: Schäden zählen nur bei Rennen um Geld (Rennen des Tages) – nicht bei der Probefahrt und nicht im Koop-Rennen.
 */
export const crashNow: { log: CrashLog; counts: boolean } = { log: newCrash(), counts: false };

/** Ab dieser Aufprallgeschwindigkeit (m/s, senkrecht zum Hindernis) gibt es eine Beule bzw. einen Bauteilschaden. */
export const DENT_MIN = 3;
export const PART_MIN = 8.5;

/**
 * Einschlag werten. `lx`, `ly`: Richtung vom Auto zum Hindernis im Fahrzeug (x nach vorn, y nach links, normiert),
 * `v`: Aufprallgeschwindigkeit (m/s) in diese Richtung. `rnd` für den Zufall bei Bauteilschäden.
 * Liefert den getroffenen Bereich (oder null, wenn zu sanft).
 */
export function recordImpact(log: CrashLog, lx: number, ly: number, v: number, rnd: () => number = Math.random): ZoneId | null {
  if (v < DENT_MIN) return null;
  log.worst = Math.max(log.worst, v);
  const zone: ZoneId = lx > 0.6 ? 'front' : lx < -0.6 ? 'rear' : ly > 0 ? 'left' : 'right';
  log.dents[zone] = Math.min(1, (log.dents[zone] ?? 0) + Math.min(0.55, (v - DENT_MIN) / 14));
  if (v >= PART_MIN) {
    const add = (id: string) => void (!log.parts.includes(id) && log.parts.push(id));
    const left = ly > 0;
    if (zone === 'front') {
      if (rnd() < 0.6) add('radiator');
      // schräg vorn: das Rad auf dieser Seite bekommt etwas ab
      if (Math.abs(ly) > 0.25 && rnd() < 0.5) add(rnd() < 0.5 ? (left ? 'arm_fl' : 'arm_fr') : left ? 'tie_fl' : 'tie_fr');
    } else if (zone === 'rear') {
      if (rnd() < 0.5) add('muffler');
    } else if (lx > 0.1 && rnd() < 0.55) {
      // seitlich vorn (Vorderrad trifft Planke oder Baum)
      add(rnd() < 0.5 ? (left ? 'arm_fl' : 'arm_fr') : left ? 'tie_fl' : 'tie_fr');
    }
  }
  return zone;
}

/** Beulen und Bauteilschäden der Fahrt auf ein (geklontes) Auto übertragen. Liefert eine kurze Beschreibung oder ''. */
export function applyCrash(car: CarInstance, log: CrashLog): string {
  const zones = Object.entries(log.dents) as [ZoneId, number][];
  const ids = new Set(defsOf(car).map((d) => d.id));
  const parts = log.parts.filter((id) => ids.has(id) && car.components[id]?.installed && car.components[id].condition !== 'defect');
  if (!zones.length && !parts.length) return '';
  for (const [z, d] of zones) {
    const zs = car.zones[z];
    if (!zs) continue;
    zs.dent = Math.min(1, (zs.dent ?? 0) + d);
    // Kratzer im Lack: der Glanz leidet mit
    zs.shine = Math.max(0, zs.shine - d * 0.4);
  }
  for (const id of parts) car.components[id] = { ...car.components[id], condition: 'defect', known: false };
  const names: Record<string, string> = { front: 'Front', rear: 'Heck', left: 'linke Seite', right: 'rechte Seite', top: 'Dach', wheels: 'Felgen' };
  const where = zones.filter(([, d]) => d > 0.02).map(([z]) => names[z]);
  return `Unfallschaden: ${where.length ? `Beulen an ${where.join(', ')}` : 'keine Beulen'}${parts.length ? ' – beim Einschlag hat auch die Technik etwas abbekommen (prüfen!)' : ''}.`;
}

/** Durchschnittliche Beulenstärke der Karosserie (0…1). */
export const dentLevel = (car: Pick<CarInstance, 'zones'>) => {
  const z = ['front', 'rear', 'left', 'right'] as const;
  return z.reduce((s, k) => s + (car.zones[k]?.dent ?? 0), 0) / z.length;
};

/**
 * Einstellung „Schäden im Rennen“ (nur auf diesem Gerät):
 *  - `race` (Standard): Treffer bremsen das laufende Rennen (Beulen = mehr Luftwiderstand, Kühler = weniger Leistung,
 *    Spurstange/Querlenker = Lenkung zieht) – danach ist das Auto wieder wie vorher, nichts muss repariert werden.
 *  - `keep`: Schäden bleiben am Auto (Beulen, defekte Teile) und müssen repariert werden.
 *  - `off`: keine Schäden.
 */
export type RaceDamage = 'race' | 'keep' | 'off';
const RD_KEY = 'gk-racedamage';
const readRD = (): RaceDamage => {
  try {
    const v = localStorage.getItem(RD_KEY);
    return v === 'keep' || v === 'off' ? v : 'race';
  } catch {
    return 'race';
  }
};
export const raceDamage = {
  mode: (typeof localStorage !== 'undefined' ? readRD() : 'race') as RaceDamage,
  set(m: RaceDamage) {
    this.mode = m;
    try {
      localStorage.setItem(RD_KEY, m);
    } catch {
      /* privates Fenster: nur für diese Sitzung */
    }
  },
};
export const RACE_DAMAGE_LABEL: Record<RaceDamage, string> = { race: 'Nur im Rennen', keep: 'Bleibend', off: 'Aus' };

/**
 * Fahrdaten mit den Folgen der bisherigen Treffer (für das laufende Rennen). Liefert die neuen Daten und eine kurze
 * Beschreibung für die Anzeige.
 */
export function damagedSpec(base: VehicleSpec, log: CrashLog): { spec: VehicleSpec; note: string } {
  const dent = (Object.values(log.dents) as number[]).reduce((s, d) => s + d, 0);
  const has = (p: string) => log.parts.some((x) => x.startsWith(p));
  const radiator = log.parts.includes('radiator');
  const left = log.parts.some((x) => x.endsWith('_fl'));
  const right = log.parts.some((x) => x.endsWith('_fr'));
  const steer = left || right;
  const notes: string[] = [];
  if (dent > 0.05) notes.push('Beulen bremsen');
  if (radiator) notes.push('Kühler – weniger Leistung');
  if (steer) notes.push('Lenkung zieht');
  if (log.parts.includes('muffler')) notes.push('Auspuff lose');
  const f = base.faults;
  const pull = steer ? (left && !right ? 0.05 : right && !left ? -0.05 : 0.02) : 0;
  return {
    spec: {
      ...base,
      dragArea: base.dragArea * (1 + Math.min(0.35, dent * 0.12)),
      torque: radiator ? base.torque.map((t) => ({ ...t, nm: t.nm * 0.86 })) : base.torque,
      faults: {
        ...f,
        pull: f.pull + pull,
        play: Math.max(f.play, steer ? (has('tie') ? 0.07 : 0.045) : 0),
        smoke: f.smoke || radiator,
      },
    },
    note: notes.join(', '),
  };
}
