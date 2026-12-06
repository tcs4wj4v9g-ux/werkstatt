/**
 * Mitarbeiter: einstellen, einem Stellplatz (Hebebühne) zuteilen, Aufträge geben, feuern.
 *
 * Ein Mitarbeiter arbeitet am Auto auf seinem Stellplatz. Jeder Auftrag hat einen Umfang in Arbeitseinheiten; der
 * Mitarbeiter schafft je Spieltag so viele Einheiten, wie seine Stufe erlaubt (Lehrling 1, Geselle 1,6, Meister 2,4).
 * Material bzw. Ersatzteile werden beim Start bezahlt, der Lohn jeden Tag. Das Ergebnis wird beim Tageswechsel
 * eingetragen, sobald die Arbeit fertig ist.
 *
 * Gespeichert in `career.staff` (je Mitarbeiter ein Eintrag) – im Koop für alle gleich, ohne Änderung am Server.
 */
import { CAR_MODELS } from './data/cars';
import { defOf, defsOf, motorOf } from './data/components';
import { BODY_ZONES, DENT_COST, PAINT_COST } from './detail';
import { capacity } from './fluids';
import { FLUID_PRODUCTS, BRAKE_CAPACITY } from './data/fluids';
import { isAssembled } from './repair';
import type { CarInstance, PartId } from './types';

export type StaffLevel = 'apprentice' | 'journeyman' | 'master';
export const LEVELS: Record<StaffLevel, { name: string; wage: number; speed: number; slip: number }> = {
  // slip: Wahrscheinlichkeit, bei einer Reparatur einen Mangel zu übersehen
  apprentice: { name: 'Lehrling', wage: 70, speed: 1, slip: 0.2 },
  journeyman: { name: 'Geselle', wage: 130, speed: 1.6, slip: 0.06 },
  master: { name: 'Meister', wage: 220, speed: 2.4, slip: 0 },
};

export type TaskKind = 'ready' | 'wash' | 'service' | 'repair' | 'body' | 'revision';
export const TASKS: Record<TaskKind, { name: string; desc: string }> = {
  ready: { name: 'Verkaufsfertig machen', desc: 'Sucht selbst alle Mängel und behebt sie, wartet, beult aus und lackiert wenn nötig, wäscht – danach nur noch Probefahrt und verkaufen' },
  wash: { name: 'Waschen', desc: 'Außen waschen, innen saugen und reinigen' },
  service: { name: 'Wartung', desc: 'Ölwechsel mit Filter, Kühlmittel und Bremsflüssigkeit erneuern' },
  repair: { name: 'Reparieren', desc: 'Alle Mängel suchen und beheben – Ersatzteile werden gekauft' },
  body: { name: 'Ausbeulen & lackieren', desc: 'Beulen und Rost beseitigen, das ganze Auto neu lackieren' },
  revision: { name: 'Motor revidieren', desc: 'Motor ausbauen, komplett überholen, neu aufbauen und wieder einbauen' },
};
export const TASK_ORDER: TaskKind[] = ['ready', 'wash', 'service', 'repair', 'body', 'revision'];

export interface StaffTask {
  kind: TaskKind;
  /** Auto, an dem gearbeitet wird (Kennung) – wird es bewegt oder verkauft, endet der Auftrag. */
  carUid: string;
  /** Umfang und Fortschritt in Arbeitseinheiten. */
  units: number;
  done: number;
  cost: number;
  started: number;
  /** Neue Wagenfarbe (Lackieren). */
  color?: string;
}
export interface Employee {
  id: string;
  name: string;
  level: StaffLevel;
  hired: number;
  /** Zugeteilter Stellplatz (Hebebühne) oder null. */
  bay: number | null;
  task: StaffTask | null;
}
export type Staff = Record<string, Employee>;
export const MAX_STAFF = 4;

const FIRST = ['Jonas', 'Leonie', 'Murat', 'Sophie', 'Kevin', 'Anja', 'Dimitri', 'Lea', 'Benedikt', 'Fatma', 'Ole', 'Marie', 'Sascha', 'Greta', 'Emre', 'Nina'];
const LAST = ['Becker', 'Schulte', 'Arslan', 'Wagner', 'Krüger', 'Lindner', 'Hoffmann', 'Novak', 'Brandt', 'Yilmaz', 'Peters', 'Huber'];
function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
/** Bewerber des Tages: drei Leute mit fester Auswahl je Tag (im Koop für alle gleich). */
export function candidatesFor(day: number): Employee[] {
  const r = rng(day * 31 + 7);
  const levels: StaffLevel[] = ['apprentice', 'journeyman', r() < 0.45 ? 'master' : 'journeyman'];
  return levels.map((level, i) => ({ id: `s${day}-${i}`, name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`, level, hired: day, bay: null, task: null }));
}

/** Arbeit und Kosten eines Auftrags an diesem Auto (oder warum es nicht geht). `price` liefert den Teilepreis. */
export function taskPlan(car: CarInstance | null, kind: TaskKind, price: (id: PartId, car: CarInstance) => number): { units: number; cost: number; blocker: string | null } {
  if (!car || car.bare) return { units: 0, cost: 0, blocker: 'Auf diesem Platz steht kein Auto.' };
  if (car.junk) return { units: 0, cost: 0, blocker: 'Am Schrottauto wird nicht gearbeitet.' };
  const assembled = isAssembled(car);
  switch (kind) {
    case 'ready': {
      if (!assembled) return { units: 0, cost: 0, blocker: 'Das Auto ist teilweise zerlegt – erst zusammenbauen.' };
      if (car.motor?.cracked) return { units: 0, cost: 0, blocker: 'Der Motorblock ist gerissen – der Motor muss erst getauscht werden.' };
      // alles, was nötig ist, zusammen (gemeinsam etwas schneller als einzeln)
      const parts = readyParts(car).map((k) => taskPlan(car, k, price));
      return { units: Math.round(parts.reduce((u, p) => u + p.units, 0) * 0.85 * 10) / 10, cost: parts.reduce((c, p) => c + p.cost, 0), blocker: null };
    }
    case 'wash':
      return { units: 0.5, cost: 15, blocker: null };
    case 'service': {
      const m = CAR_MODELS[car.modelId];
      const oilCans = Math.ceil(m.oilCapacity / 5);
      return { units: 0.5, cost: oilCans * FLUID_PRODUCTS[m.oilSpec].price + 19 + 12 + 15, blocker: car.motor === null ? 'Ohne Motor gibt es keinen Ölwechsel.' : null };
    }
    case 'repair': {
      if (!assembled) return { units: 0, cost: 0, blocker: 'Das Auto ist teilweise zerlegt – erst zusammenbauen.' };
      const bad = defectParts(car);
      if (!bad.length) return { units: 0, cost: 0, blocker: 'An diesem Auto ist nichts kaputt.' };
      const cost = bad.reduce((sum, id) => {
        const p = defOf(car, id).partId;
        return sum + (p ? price(p, car) : 0);
      }, 0);
      return { units: Math.round((0.6 + 0.45 * bad.length) * 10) / 10, cost, blocker: null };
    }
    case 'body': {
      const dents = BODY_ZONES.filter((z) => (car.zones[z].dent ?? 0) > 0.02).length;
      return { units: 2 + dents * 0.25, cost: PAINT_COST * BODY_ZONES.length + DENT_COST * dents, blocker: null };
    }
    case 'revision': {
      if (car.motor === null) return { units: 0, cost: 0, blocker: 'In diesem Auto ist kein Motor.' };
      if (car.motor?.cracked) return { units: 0, cost: 0, blocker: 'Der Motorblock ist gerissen – der Motor muss getauscht werden.' };
      if (!assembled) return { units: 0, cost: 0, blocker: 'Das Auto ist teilweise zerlegt – erst zusammenbauen.' };
      const parts = defsOf(car).filter((d) => d.engine && d.partId);
      const cost = Math.round(parts.reduce((s, d) => s + price(d.partId!, car), 0) * 0.45 + 350);
      return { units: 5, cost, blocker: null };
    }
  }
}

/** Braucht die Karosserie Arbeit (Beulen, Rost, stumpfer oder fleckiger Lack)? */
export const bodyNeedsWork = (car: CarInstance) =>
  BODY_ZONES.some((z) => {
    const zs = car.zones[z];
    return (zs.dent ?? 0) > 0.02 || (zs.rust ?? 0) > 0.08 || zs.shine < 0.55;
  });

/** Was „Verkaufsfertig machen“ an diesem Auto umfasst – der Mitarbeiter entscheidet selbst. */
export function readyParts(car: CarInstance): Exclude<TaskKind, 'ready' | 'revision'>[] {
  const out: Exclude<TaskKind, 'ready' | 'revision'>[] = [];
  if (defectParts(car).length) out.push('repair');
  if (car.motor !== null) out.push('service');
  if (bodyNeedsWork(car)) out.push('body');
  out.push('wash');
  return out;
}

/** Defekte, eingebaute Bauteile des Autos. */
export const defectParts = (car: CarInstance) => defsOf(car).map((d) => d.id).filter((id) => car.components[id]?.installed && car.components[id]?.condition === 'defect');

/** Ergebnis eines fertigen Auftrags auf das (geklonte) Auto übertragen. Liefert eine kurze Meldung. */
export function applyTask(car: CarInstance, task: StaffTask, level: StaffLevel, day: number, rnd: () => number = Math.random): string {
  const ok = (id: string) => {
    const c = car.components[id];
    if (!c) return;
    car.components[id] = { ...c, condition: 'ok', known: false, ...(c.health !== undefined ? { health: 100 } : {}) };
  };
  switch (task.kind) {
    case 'ready': {
      // Reihenfolge wie in der Werkstatt: reparieren, warten, Karosserie, zuletzt waschen
      const steps = readyParts(car);
      const said = steps.map((k) => applyTask(car, { ...task, kind: k, color: undefined }, level, day, rnd));
      car.testDriven = false;
      car.dyno = undefined;
      const missed = said.find((m) => m.includes('übersehen'));
      return `verkaufsfertig gemacht (${steps.map((k) => TASKS[k].name.toLowerCase()).join(', ')})${missed ? ' – ein Mangel ist allerdings übersehen worden (nochmal prüfen)' : ''} – jetzt Probefahrt und verkaufen`;
    }
    case 'wash':
      for (const z of Object.values(car.zones)) Object.assign(z, { dirt: 0, step: 0 });
      car.interior = { seats: 0, dash: 0, floor: 0 };
      return 'gewaschen und innen gereinigt';
    case 'service': {
      const m = CAR_MODELS[car.modelId];
      car.fluids.oil = { level: capacity(car, 'oil'), quality: 1, product: m.oilSpec, filterFresh: true };
      car.fluids.coolant = { ...car.fluids.coolant, level: capacity(car, 'coolant'), quality: 1, air: false };
      car.fluids.brake = { ...car.fluids.brake, level: BRAKE_CAPACITY, quality: 1, air: false };
      return 'gewartet (Öl mit Filter, Kühlmittel, Bremsflüssigkeit)';
    }
    case 'repair': {
      const bad = defectParts(car);
      // Lehrlinge übersehen schon mal einen Mangel
      const missed = bad.length > 1 && rnd() < LEVELS[level].slip ? bad[Math.floor(rnd() * bad.length)] : null;
      bad.filter((id) => id !== missed).forEach(ok);
      car.testDriven = false;
      car.dyno = undefined;
      return missed ? `repariert – ein Mangel ist allerdings übersehen worden (nochmal prüfen)` : `repariert (${bad.length} ${bad.length === 1 ? 'Teil' : 'Teile'} getauscht)`;
    }
    case 'body':
      for (const z of BODY_ZONES) Object.assign(car.zones[z], { rust: 0, dent: 0, shine: 1, paint: undefined });
      if (task.color) car.color = task.color;
      return 'ausgebeult und neu lackiert';
    case 'revision': {
      defsOf(car).filter((d) => d.engine).forEach((d) => ok(d.id));
      const m = motorOf(car);
      if (m) car.motor = { ...m, km: 0, history: [...m.history, `Tag ${day}: in der Werkstatt komplett revidiert`] };
      const spec = CAR_MODELS[car.modelId];
      car.fluids.oil = { level: capacity(car, 'oil'), quality: 1, product: spec.oilSpec, filterFresh: true };
      car.testDriven = false;
      car.dyno = undefined;
      return 'Motor ausgebaut, komplett revidiert und wieder eingebaut';
    }
  }
}

/** Tageslohn aller Mitarbeiter. */
export const wages = (staff: Staff | undefined) => Object.values(staff ?? {}).reduce((s, e) => s + LEVELS[e.level].wage, 0);

/** Wer arbeitet gerade an diesem Auto? */
export const workerOn = (staff: Staff | undefined, uid: string | undefined) => (uid ? Object.values(staff ?? {}).find((e) => e.task?.carUid === uid) ?? null : null);

/**
 * Ein Spieltag Arbeit: Fortschritt für jeden Auftrag, fertige Aufträge eintragen, Aufträge an verschwundenen Autos
 * beenden. Verändert `cars` (Kopien) und liefert neuen Personalstand und Meldungen.
 */
export function workDay(staff: Staff, cars: (CarInstance | null)[], day: number, rnd: () => number = Math.random) {
  const next: Staff = {};
  const notes: string[] = [];
  for (const e of Object.values(staff)) {
    const t = e.task;
    if (!t || e.bay === null) {
      next[e.id] = { ...e, task: e.bay === null ? null : t };
      continue;
    }
    const car = cars[e.bay];
    if (!car || car.uid !== t.carUid) {
      notes.push(`${e.name}: Auftrag „${TASKS[t.kind].name}“ abgebrochen – das Auto steht nicht mehr da.`);
      next[e.id] = { ...e, task: null };
      continue;
    }
    const done = Math.round((t.done + LEVELS[e.level].speed) * 100) / 100;
    if (done + 1e-9 >= t.units) {
      const c = JSON.parse(JSON.stringify(car)) as CarInstance;
      const what = applyTask(c, t, e.level, day, rnd);
      cars[e.bay] = c;
      notes.push(`${e.name} ist fertig: ${CAR_MODELS[c.modelId].name} ${what}.`);
      next[e.id] = { ...e, task: null };
    } else next[e.id] = { ...e, task: { ...t, done } };
  }
  return { staff: next, notes };
}

/** Wie viele Tage ein Auftrag bei dieser Stufe noch dauert (mindestens 1 – fertig zum nächsten Tageswechsel). */
export const daysLeft = (t: StaffTask, level: StaffLevel) => Math.max(1, Math.ceil((t.units - t.done) / LEVELS[level].speed - 1e-9));
