import { useState } from 'react';
import { CAR_MODELS } from '../game/data/cars';
import { availableSlots, SLOTS } from '../game/data/workshop';
import { PAINT_COLORS } from '../game/detail';
import { candidatesFor, daysLeft, LEVELS, MAX_STAFF, TASK_ORDER, TASKS, taskPlan, wages, type Employee } from '../game/staff';
import { partPrice, useGame } from '../game/store';
import { eur } from './common';

/** Computer-Reiter „Personal“: eigenes Team (Platz, Auftrag, Fortschritt, feuern) und Bewerber des Tages. */
export function StaffTab() {
  const s = useGame();
  const staff = Object.values(s.career.staff ?? {}).sort((a, b) => a.hired - b.hired || a.name.localeCompare(b.name));
  const candidates = candidatesFor(s.day).filter((c) => !s.career.staff?.[c.id]);
  return (
    <>
      <p className="meta">
        Mitarbeiter arbeiten an dem Auto auf ihrem Stellplatz – über Nacht geht die Arbeit voran (mit jedem neuen Tag). Material und Teile zahlst du
        beim Start, den Lohn jeden Tag. Ein Auto in Arbeit lässt sich nicht verkaufen und nicht fahren. Lehrlinge sind günstig, aber langsam und
        übersehen schon mal einen Mangel; Meister sind teuer und schnell.
      </p>
      <p className="meta">
        Am einfachsten: <b>Verkaufsfertig machen</b> – der Mitarbeiter sucht selbst alle Mängel und behebt sie, wartet das Auto, beult aus und lackiert,
        wenn nötig, und wäscht es. Du machst danach nur noch die Probefahrt und verkaufst.
      </p>
      <div className="bigline" data-testid="staff-wages">
        👷 {staff.length}/{MAX_STAFF} Mitarbeiter · Löhne {eur(wages(s.career.staff))} je Tag
      </div>
      {staff.map((e) => (
        <StaffRow key={e.id} e={e} />
      ))}
      <h4>Bewerbungen heute</h4>
      {candidates.length === 0 && <p className="meta">Heute keine weiteren Bewerbungen – morgen kommen neue.</p>}
      {candidates.map((c) => (
        <div key={c.id} className="shop-row" data-testid={`cand-${c.id}`}>
          <div>
            <b>{c.name}</b> <span className="meta">– {LEVELS[c.level].name} · {eur(LEVELS[c.level].wage)} je Tag · Tempo ×{LEVELS[c.level].speed.toString().replace('.', ',')}</span>
          </div>
          <button className="btn primary" data-testid={`hire-${c.id}`} disabled={staff.length >= MAX_STAFF} onClick={() => s.hireStaff(c.id)}>
            Einstellen
          </button>
        </div>
      ))}
    </>
  );
}

function StaffRow({ e }: { e: Employee }) {
  const s = useGame();
  const [color, setColor] = useState(PAINT_COLORS[0]);
  const [askFire, setAskFire] = useState(false);
  const car = e.bay !== null ? s.cars[e.bay] : null;
  const taken = new Set(Object.values(s.career.staff ?? {}).filter((x) => x.id !== e.id && x.bay !== null).map((x) => x.bay));
  const slots = availableSlots(s.upgrades).filter((x) => !['stand', 'junk', 'garage', 'expo'].includes(x.kind) && !taken.has(x.id));
  return (
    <div className="shop-row col" data-testid={`staff-${e.id}`}>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <b>👷 {e.name} <span className="meta">– {LEVELS[e.level].name} · {eur(LEVELS[e.level].wage)} je Tag</span></b>
        <button className={`btn ${askFire ? 'active' : 'ghost'}`} data-testid={`fire-${e.id}`} onClick={() => (askFire ? s.fireStaff(e.id) : setAskFire(true))}>
          {askFire ? 'Wirklich entlassen?' : 'Entlassen'}
        </button>
      </div>
      <label className="field">
        Stellplatz:{' '}
        <select data-testid={`bay-${e.id}`} value={e.bay ?? ''} disabled={!!e.task} onChange={(ev) => s.assignStaff(e.id, ev.target.value === '' ? null : Number(ev.target.value))}>
          <option value="">– keiner –</option>
          {slots.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}{s.cars[x.id] ? ` – ${CAR_MODELS[s.cars[x.id]!.modelId].name}` : ' (leer)'}
            </option>
          ))}
          {e.bay !== null && !slots.some((x) => x.id === e.bay) && <option value={e.bay}>{SLOTS[e.bay]?.label ?? `Platz ${e.bay}`}</option>}
        </select>
      </label>
      {e.task ? (
        <div data-testid={`task-${e.id}`}>
          <div className="meta">
            Arbeitet: <b>{TASKS[e.task.kind].name}</b> an {car ? CAR_MODELS[car.modelId].name : '–'} · noch etwa {daysLeft(e.task, e.level)} {daysLeft(e.task, e.level) === 1 ? 'Tag' : 'Tage'}
          </div>
          <div className="progress"><div style={{ width: `${Math.min(100, (e.task.done / e.task.units) * 100)}%` }} /></div>
          <button className="btn ghost" onClick={() => s.cancelStaffTask(e.id)}>Auftrag abbrechen</button>
        </div>
      ) : e.bay === null ? (
        <div className="meta">Erst einem Stellplatz zuteilen – dann einen Auftrag geben.</div>
      ) : (
        <div className="row wrap">
          {TASK_ORDER.map((k) => {
            const plan = taskPlan(car ?? null, k, (p, c) => partPrice(s, p, c));
            return (
              <button key={k} className={`btn${k === 'ready' ? ' primary' : ''}`} data-testid={`task-${e.id}-${k}`} disabled={!!plan.blocker} title={plan.blocker ?? TASKS[k].desc} onClick={() => s.startStaffTask(e.id, k, k === 'body' ? color : undefined)}>
                {TASKS[k].name}
                {!plan.blocker && <span className="meta"> · {eur(plan.cost)} · {Math.max(1, Math.ceil(plan.units / LEVELS[e.level].speed - 1e-9))} T.</span>}
              </button>
            );
          })}
          <div className="row" title="Farbe für „Ausbeulen & lackieren“">
            {PAINT_COLORS.map((c) => (
              <button key={c} aria-label={`Farbe ${c}`} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
