import { describe, expect, it } from 'vitest';
import { applyTask, bodyNeedsWork, candidatesFor, readyParts, daysLeft, defectParts, LEVELS, taskPlan, wages, workDay, workerOn, type Employee, type Staff } from './staff';
import { createCar } from './market';
import { basePartPrice } from './fitment';
import { activeDefects } from './repair';
import type { CarInstance } from './types';

const price = (p: Parameters<typeof basePartPrice>[1], car: CarInstance) => basePartPrice(car, p);
const brokenCar = () => createCar('bavaria_330', ['plugs', 'brakes', 'muffler'] as never, () => 0.3, { year: 2004 });
const emp = (level: Employee['level'], bay: number | null = 0): Employee => ({ id: 'e1', name: 'Test', level, hired: 1, bay, task: null });

describe('Mitarbeiter', () => {
  it('Bewerber je Tag fest, drei Stufen mit steigendem Lohn und Tempo', () => {
    expect(candidatesFor(5)).toEqual(candidatesFor(5));
    expect(candidatesFor(5).length).toBe(3);
    expect(LEVELS.apprentice.wage < LEVELS.journeyman.wage && LEVELS.journeyman.wage < LEVELS.master.wage).toBe(true);
    expect(LEVELS.apprentice.speed < LEVELS.master.speed).toBe(true);
  });

  it('Reparatur: Umfang und Teilekosten aus den Mängeln; danach alle Mängel behoben (Meister übersieht nichts)', () => {
    const car = brokenCar();
    expect(defectParts(car).length).toBeGreaterThan(0);
    const plan = taskPlan(car, 'repair', price);
    expect(plan.blocker).toBeNull();
    expect(plan.cost).toBeGreaterThan(0);
    const task = { kind: 'repair' as const, carUid: car.uid, units: plan.units, done: 0, cost: plan.cost, started: 1 };
    applyTask(car, task, 'master', 2);
    expect(activeDefects(car)).toEqual([]);
    expect(taskPlan(car, 'repair', price).blocker).toMatch(/nichts kaputt/);
  });

  it('Über Tage: Lehrling braucht länger als Meister; fertige Arbeit landet am Auto, Auftrag endet', () => {
    const car = brokenCar();
    const plan = taskPlan(car, 'revision', price);
    expect(plan.blocker).toBeNull();
    const task = { kind: 'revision' as const, carUid: car.uid, units: plan.units, done: 0, cost: plan.cost, started: 1 };
    expect(daysLeft(task, 'apprentice')).toBeGreaterThan(daysLeft(task, 'master'));
    let staff: Staff = { e1: { ...emp('master'), task } };
    const cars: (CarInstance | null)[] = [car];
    let days = 0;
    while (staff.e1.task && days < 10) {
      const r = workDay(staff, cars, 2 + days, () => 0.9);
      staff = r.staff;
      days++;
    }
    expect(days).toBe(daysLeft(task, 'master'));
    expect(cars[0]!.motor?.km).toBe(0);
    expect(cars[0]!.motor?.history.some((h) => /revidiert/.test(h))).toBe(true);
    expect(cars[0]!.fluids.oil.filterFresh).toBe(true);
  });

  it('Auto weg → Auftrag endet; Waschen, Wartung, Lackieren; Lohnsumme; wer arbeitet woran', () => {
    const car = brokenCar();
    const task = { kind: 'wash' as const, carUid: car.uid, units: 0.5, done: 0, cost: 15, started: 1 };
    const r = workDay({ e1: { ...emp('apprentice'), task } }, [null], 2);
    expect(r.staff.e1.task).toBeNull();
    expect(r.notes[0]).toMatch(/abgebrochen/);
    applyTask(car, task, 'apprentice', 2);
    expect(Object.values(car.zones).every((z) => z.dirt === 0)).toBe(true);
    applyTask(car, { ...task, kind: 'service' }, 'apprentice', 2);
    expect(car.fluids.oil.quality).toBe(1);
    car.zones.front.dent = 0.6;
    car.zones.rear.rust = 0.5;
    applyTask(car, { ...task, kind: 'body', color: '#1d3fae' }, 'apprentice', 2);
    expect(car.color).toBe('#1d3fae');
    expect(car.zones.front.dent).toBe(0);
    expect(car.zones.rear.rust).toBe(0);
    expect(wages({ a: emp('apprentice'), b: { ...emp('master'), id: 'b' } })).toBe(LEVELS.apprentice.wage + LEVELS.master.wage);
    expect(workerOn({ e1: { ...emp('master'), task } }, car.uid)?.id).toBe('e1');
    expect(workerOn({ e1: emp('master') }, car.uid)).toBeNull();
  });

  it('Verkaufsfertig: Mitarbeiter findet alle Mängel selbst, wartet, beult aus, wäscht – Probefahrt bleibt dem Spieler', () => {
    const car = brokenCar();
    for (const c of Object.values(car.components)) c.known = false;
    car.zones.front.dent = 0.4;
    car.zones.left.dirt = 0.8;
    car.testDriven = true;
    expect(readyParts(car)).toEqual(['repair', 'service', 'body', 'wash']);
    const plan = taskPlan(car, 'ready', price);
    expect(plan.blocker).toBeNull();
    const sum = (['repair', 'service', 'body', 'wash'] as const).map((k) => taskPlan(car, k, price));
    expect(plan.cost).toBe(sum.reduce((c, p) => c + p.cost, 0));
    expect(plan.units).toBeLessThan(sum.reduce((u, p) => u + p.units, 0));
    const msg = applyTask(car, { kind: 'ready', carUid: car.uid, units: plan.units, done: 0, cost: plan.cost, started: 1 }, 'master', 3);
    expect(msg).toMatch(/Probefahrt/);
    expect(activeDefects(car)).toEqual([]);
    expect(bodyNeedsWork(car)).toBe(false);
    expect(car.zones.left.dirt).toBe(0);
    expect(car.fluids.oil.quality).toBe(1);
    expect(car.testDriven).toBe(false);
    // heiles, sauberes Auto: nur Wartung und Waschen, kein Lack
    expect(readyParts(car)).toEqual(['service', 'wash']);
  });
});

