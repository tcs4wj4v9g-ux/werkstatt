import { StaffTab } from './StaffTab';
import { daysLeft, TASKS, workerOn } from '../game/staff';
import { TutorialHint } from './TutorialUI';
import { useEffect, useState } from 'react';
import { raceForDay } from '../game/races';
import { engineAudio } from '../game/audio';
import { CAR_MODELS, REAR_ENGINE } from '../game/data/cars';
import { COMPONENT_MAP } from '../game/data/components';
import { fitOf, splitKey } from '../game/fitment';
import { MarketTab } from './MarketTab';
import { AchievementsTab, CollectionTab, ContestResultModal, ContestsTab, DynoModal, RaceResultModal, RacesTab, UnlockedModal } from './CareerTabs';
import { DEFECTS } from '../game/data/defects';
import { PARTS } from '../game/data/parts';
import { availableSlots, SLOTS, isFleet, isJunk } from '../game/data/workshop';
import { PAINT_COLORS, PAINT_TOOLS, WASH_TOOLS } from '../game/detail';
import { CABINET_TOOLS, MAX_CARRIED, TOOL_MAP } from '../game/data/tools';
import { marketLabel, RARITY_NAMES, valuate } from '../game/market';
import { driveBlocker, isAssembled, knownDefects } from '../game/repair';
import { useGame } from '../game/store';
import type { CarInstance, PartId, ToolId } from '../game/types';
import { player, REAR_BAY, stationActions, useFocus, useView, WORK_LABELS, workPose, type WorkView } from '../three/player';
import { useTurntables } from '../three/Autohaus';
import { AuctionsTab, EventsTab, GarageList, MoveList, ShopList, UpgradesTab } from './ComputerTabs';
import { FileModal } from './FileModal';
import { FluidModal } from './FluidModal';
import { JobsTab } from './JobsTab';
import { eur, Modal, TopBar } from './common';
import { CoopCabinet } from './CoopUI';
import { useCoop } from '../net/coop';
import { Joystick } from './Joystick';
import { BODY_SPECS } from '../three/carGeometry';
import { CranePanel, EnginesPanel, EngineTestPanel, JunkPanel, PartChoice, TuningPanel, UsedPartsList } from './EngineUI';
import { engineOf } from '../game/data/components';

/** Computer direkt im Reiter „Rennen“ öffnen (über panelBay). */
const RACES_TAB = -77;

/** Beschriftung der Arbeitsansicht: Heckmotor von hinten, vorn angeschlagene Haube von oben. */
const viewLabel = (v: WorkView, car: CarInstance) =>
  v === 'engine' && REAR_ENGINE.has(CAR_MODELS[car.modelId].body) ? 'Motor von hinten' : v === 'under_rear' && REAR_ENGINE.has(CAR_MODELS[car.modelId].body) ? 'Unterboden vorn' : v === 'engine' && BODY_SPECS[CAR_MODELS[car.modelId].body].hoodHinge === 'front' ? 'Motor von oben' : WORK_LABELS[v];

const carName = (c: CarInstance) => `${CAR_MODELS[c.modelId].name} (${c.year})`;

export function GarageUI() {
  const s = useGame();
  const coop = useCoop((c) => c.status !== 'off');
  const focus = useFocus();
  const orbit = useView((v) => v.orbit);
  const turn = useTurntables();
  const [zoom, setZoom] = useState(player.zoom);
  const [work, setWork] = useState<string | null>(player.work?.id ?? null);
  const leave = () => {
    player.work = null;
    setWork(null);
  };
  const enter = (view: WorkView, bay: number) => {
    const c = useGame.getState().cars[bay];
    const spec = c ? BODY_SPECS[CAR_MODELS[c.modelId].body] : undefined;
    const rear = !!c && REAR_ENGINE.has(CAR_MODELS[c.modelId].body);
    player.work = workPose(view, bay, spec?.rearAxle, spec?.hoodHinge === 'front' && !rear, rear ? spec?.bayX ?? REAR_BAY.x : undefined);
    setWork(player.work.id);
  };
  // Motor wird warm; die Arbeitsansicht endet, wenn das Auto dafür nicht mehr passt.
  useEffect(() => {
    const t = setInterval(() => useGame.getState().engineTick(), 1000);
    return () => clearInterval(t);
  }, []);
  const workBay = work ? Number(work.split(':')[1]) : -1;
  const nearBay = workBay >= 0 ? workBay : focus.nearBay;
  const near = nearBay >= 0 ? s.cars[nearBay] : null;
  const running = nearBay >= 0 && s.engineBay === nearBay;
  const kind = nearBay >= 0 ? SLOTS[nearBay].kind : null;
  const views: WorkView[] = !near || (kind !== 'lift' && kind !== 'junk') ? [] : near.lifted ? ['wheel_left', 'wheel_right', 'rear_left', 'rear_right', 'under', 'under_rear'] : near.hoodOpen ? ['engine', 'engine_left', 'engine_right'] : [];
  // Am Waschplatz und in der Lackierkabine liegen andere Geräte bereit als am Werkzeuggürtel.
  const station: ToolId[] = kind === 'wash' ? WASH_TOOLS : kind === 'paint' ? PAINT_TOOLS : [];
  useEffect(() => {
    const t = useGame.getState().tool;
    if (TOOL_MAP[t].kind === 'station' && !station.includes(t)) useGame.getState().setTool('hand');
  }, [kind]);
  useEffect(() => {
    if (work && !views.includes(work.split(':')[0] as WorkView)) leave();
  });
  const open = s.panel !== null || s.partPrompt !== null || s.lastSale !== null;
  const belt: ToolId[] = ['hand', 'lamp', ...s.carried];
  const news = s.events.filter((e) => e.expiresDay >= s.day).length;

  // Rundum-Ansicht im Autohaus: Kamera kreist per Wischen um das Auto, Zoomen mit zwei Fingern.
  if (orbit !== null && s.cars[orbit]) {
    return (
      <>
        <TopBar title="Autohaus" />
        <div className="car-actions">
          <button className="btn primary leave" data-testid="orbit-leave" onClick={() => useView.setState({ orbit: null })}>✕ Rundum-Ansicht verlassen</button>
          <button className="btn" data-testid="turntable" onClick={() => turn.toggle(orbit)}>{turn.stopped[orbit] ? '▶ Drehteller starten' : '⏸ Drehteller anhalten'}</button>
        </div>
        <div className="panel left">
          <h3 className="small">{SLOTS[orbit].label}: {CAR_MODELS[s.cars[orbit]!.modelId].name}</h3>
          <div className="meta">Wischen: um das Auto drehen · zwei Finger: näher heran oder weiter weg</div>
        </div>
      </>
    );
  }

  return (
    <>
      <TopBar title={kind === 'expo' ? 'Autohaus' : 'Werkstatt'} />
      <TutorialHint />

      {!open && (
        <>
          <div className="crosshair" />
          {focus.label && <div className="focus-label">{focus.label}</div>}
          {!work && <Joystick />}
          {near && kind === 'stand' && (
            <div className="car-actions">
              <button className="btn primary" data-testid="standpanel" onClick={() => s.setPanel('crane', nearBay)}>🛠 Motorständer</button>
              <button className="btn" onClick={() => s.flipEngine(nearBay)}>↻ Drehen</button>
              <button className="btn" onClick={() => s.testEngine(nearBay)}>📊 Prüfen</button>
            </div>
          )}
          {near && kind === 'junk' && (
            <div className="car-actions">
              {work && <button className="btn primary leave" data-testid="leave" onClick={leave}>✕ Ansicht verlassen</button>}
              <button className="btn primary" onClick={() => s.setPanel('junk')}>🏷 Preise & Kauf</button>
              <button className="btn" data-testid="junk-lift" onClick={() => s.tapLift(nearBay)}>{near.lifted ? '▼ Hebebühne ablassen' : '▲ Auf die Hebebühne'}</button>
              {near.motor !== null && !near.lifted && <button className="btn" data-testid="junk-engine" onClick={() => s.liftEngine(nearBay)}>🏗 Motor ausbauen lassen</button>}
              {views.map((v) => (
                <button key={v} className={`btn ${work === `${v}:${nearBay}` ? 'active' : ''}`} onClick={() => enter(v, nearBay)}>
                  🎯 {viewLabel(v, near)}
                </button>
              ))}
            </div>
          )}
          {near && kind !== 'stand' && kind !== 'junk' && (
            <div className="car-actions">
              {/* Ganz oben, damit er nie aus der scrollbaren Leiste rutscht (z. B. mit Prüfstand und „Gas geben“). */}
              {work && <button className="btn primary leave" data-testid="leave" onClick={leave}>✕ Ansicht verlassen</button>}
              <button className="btn" data-testid="file" onClick={() => s.setPanel('file', nearBay)}>📋 Akte</button>
              <button className="btn" data-testid="tuning" onClick={() => s.setPanel('tuning', nearBay)}>🛠 Tuning</button>
              {kind === 'lift' && !near.lifted && near.hoodOpen && s.upgrades.includes('hoist') && (
                <button className="btn" data-testid="cranepanel" onClick={() => s.setPanel('crane', nearBay)}>🏗 {near.motor === null ? 'Motor einsetzen' : 'Motor ausbauen'}</button>
              )}
              {kind === 'lift' && <button className="btn" data-testid="fluids" onClick={() => s.setPanel('fluids', nearBay)}>🛢 Flüssigkeiten</button>}
              {kind === 'expo' && <button className="btn primary" data-testid="orbit" onClick={() => useView.setState({ orbit: nearBay })}>🔄 Rundum-Ansicht</button>}
              {kind === 'expo' && <button className="btn" data-testid="turntable" onClick={() => turn.toggle(nearBay)}>{turn.stopped[nearBay] ? '▶ Drehteller starten' : '⏸ Drehteller anhalten'}</button>}
              <button className="btn" data-testid="move" onClick={() => s.setPanel('move', nearBay)}>🅿 Umparken</button>
              {!near.lifted && kind !== 'wash' && kind !== 'paint' && (
                <button className="btn" data-testid="drive" onClick={() => s.startDrive(nearBay)}>🏁 Probefahrt</button>
              )}
              {s.upgrades.includes('dyno') && !near.lifted && kind === 'lift' && (
                <button className="btn" data-testid="dyno" onClick={() => s.runDyno(nearBay)}>📈 Prüfstand</button>
              )}
              <button className={`btn ${running ? 'active' : ''}`} data-testid="engine" onClick={() => s.toggleEngine(nearBay)}>
                {running ? '⏹ Motor aus' : '🔑 Motor starten'}
              </button>
              {running && (
                <button
                  className="btn gas"
                  data-testid="gas"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    engineAudio.throttle(0.85);
                    s.revEngine();
                  }}
                  onPointerUp={() => engineAudio.throttle(0)}
                  onPointerCancel={() => engineAudio.throttle(0)}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  Gas geben
                </button>
              )}
              {views.map((v) => (
                <button key={v} className={`btn ${work === `${v}:${nearBay}` ? 'active' : ''}`} onClick={() => enter(v, nearBay)}>
                  🎯 {viewLabel(v, near)}
                </button>
              ))}
            </div>
          )}
          <div className="fp-buttons">
            {!work && (
              <button
                className={`btn round ${zoom ? 'active' : ''}`}
                onClick={() => {
                  player.zoom = !player.zoom;
                  setZoom(player.zoom);
                }}
              >
                🔍
              </button>
            )}
            {focus.id && (
              <button className="btn primary use" data-testid="use" onClick={() => stationActions.get(focus.id!)?.()}>
                Benutzen
              </button>
            )}
          </div>
        </>
      )}

      {near && !open && kind === 'stand' && (
        <div className="panel left">
          <h3 className="small">Motorständer: {engineOf(near).name}</h3>
          <div className="meta">{near.motor?.km.toLocaleString('de-DE')} km · aus {CAR_MODELS[near.modelId].name}</div>
          {near.motor?.cracked && <div className="finding">⚠ Motorblock gerissen – nicht reparabel</div>}
          <div className="meta">{near.lifted ? '↻ gedreht – Unterseite oben' : 'Oberseite oben'}</div>
          <div className="meta">{isAssembled(near) ? '✓ komplett montiert' : '✗ teilweise zerlegt'}</div>
          {knownDefects(near).map((d) => <div key={d} className="finding">⚠ {DEFECTS[d].name}</div>)}
        </div>
      )}
      {near && !open && kind === 'junk' && near.junk && (
        <div className="panel left">
          <h3 className="small">{CAR_MODELS[near.modelId].name} ({near.year})</h3>
          <div className="meta">{near.junk.story} · {near.motor === null ? 'ohne Motor' : engineOf(near).name}{near.motor?.cracked ? ' (Block gerissen)' : ''}</div>
          <div className="meta">Ausgebaute Teile werden sofort bezahlt. Preis steht beim Anvisieren.</div>
          <div className="meta">{near.lifted ? '▲ auf der Hebebühne – Räder, Bremsen und Unterboden erreichbar' : '▼ am Boden'}{near.hoodOpen ? ' · Haube offen' : ''}</div>
        </div>
      )}
      {near && !open && kind !== 'stand' && kind !== 'junk' && (
        <div className="panel left">
          <h3 className="small">{SLOTS[nearBay].label}: {CAR_MODELS[near.modelId].name}</h3>
          <div className="meta">{near.job ? `Kundenfahrzeug von ${near.job.customer}` : 'Dein Fahrzeug'}</div>
          {(() => {
            const w = workerOn(s.career.staff, near.uid);
            return w?.task ? (
              <div className="finding" data-testid="worker-on-car">
                👷 {w.name}: {TASKS[w.task.kind].name} – noch etwa {daysLeft(w.task, w.level)} {daysLeft(w.task, w.level) === 1 ? 'Tag' : 'Tage'}
              </div>
            ) : null;
          })()}
          <h4>Bisher bekannt</h4>
          <div className="meta">{near.observed.length} Symptom(e) beobachtet – Details in der Akte</div>
          {knownDefects(near).length === 0 && <p className="meta">Noch kein Schaden am Bauteil bestätigt.</p>}
          {knownDefects(near).map((d) => (
            <div key={d} className="finding">⚠ {DEFECTS[d].name}</div>
          ))}
          {near.motor?.cracked && <div className="finding">⚠ Motorblock gerissen – Motor tauschen</div>}
          <h4>Status</h4>
          <div className="meta">{isAssembled(near) ? '✓ komplett montiert' : '✗ Teile demontiert'}</div>
          {kind === 'lift' && <div className="meta">{near.lifted ? '▲ angehoben' : '▼ am Boden'} · {near.hoodOpen ? 'Haube offen' : 'Haube zu'}</div>}
          <div className="meta">{near.testDriven ? '✓ Probefahrt gemacht' : '– Probefahrt offen'}</div>
        </div>
      )}

      {station.length > 0 && near && !open && (
        <div className="station" data-testid="station">
          {station.map((id) => (
            <button key={id} className={`btn tool ${s.tool === id ? 'active' : ''}`} onClick={() => s.setTool(id)}>
              <span className="ico">{TOOL_MAP[id].icon}</span>
              {TOOL_MAP[id].short}
            </button>
          ))}
          {kind === 'paint' && (
            <div className="swatches">
              {PAINT_COLORS.map((c) => (
                <button key={c} aria-label={`Farbe ${c}`} className={`swatch ${s.paintColor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => s.setPaintColor(c)} />
              ))}
            </div>
          )}
        </div>
      )}
      {!open && news > 0 && <div className="newsbadge">✉ {news} Neuigkeit{news > 1 ? 'en' : ''} am Computer</div>}

      <div className="toolbar" data-testid="toolbelt">
        {belt.map((id) => {
          const t = TOOL_MAP[id];
          const socket = t.kind === 'socket';
          return (
            <button
              key={id}
              className={`btn tool ${s.tool === id ? 'active' : ''} ${socket ? 'socket' : ''}`}
              disabled={socket}
              onClick={() => s.setTool(id)}
            >
              <span className="ico">{t.icon}</span>
              {t.short}
              {socket && <small>steckt bereit</small>}
            </button>
          );
        })}
        {Array.from({ length: MAX_CARRIED - s.carried.length }, (_, i) => (
          <div key={i} className="tool empty">frei</div>
        ))}
      </div>

      {s.panel === 'cabinet' && (coop ? <CoopCabinet /> : <CabinetModal />)}
      {s.panel === 'computer' && <ComputerModal />}
      {s.panel === 'shop' && (
        <Modal title="Ersatzteilregal" onClose={() => s.setPanel(null)} wide>
          <ShopList />
        </Modal>
      )}
      {s.panel === 'bench' && <BenchModal />}
      {s.panel === 'dyno' && <DynoModal />}
      <UnlockedModal />
      {!s.lastSale && s.contestResult && <ContestResultModal />}
      {s.panel === 'drive' && <DriveModal />}
      {s.panel === 'raceResult' && <RaceResultModal />}
      {s.panel === 'obd' && <ObdModal />}
      {s.panel === 'file' && <FileModal />}
      {s.panel === 'fluids' && <FluidModal />}
      {s.panel === 'garages' && (
        <Modal title="Tiefgaragen" onClose={() => s.setPanel(null)}>
          <GarageList />
        </Modal>
      )}
      {s.panel === 'move' && (
        <Modal title="Auto umparken" onClose={() => s.setPanel(null)}>
          <MoveList from={s.panelBay} />
        </Modal>
      )}

      {s.panel === 'report' && (
        <Modal title="Probefahrt-Bericht" onClose={() => s.setPanel(null)}>
          {s.driveReport?.length ? (
            <>
              <p>Probefahrt beendet. Dabei ist dir aufgefallen:</p>
              {s.driveReport.map((r) => <div key={r} className="finding">⚠ {r}</div>)}
              <p className="meta">Das sind Symptome, keine Diagnose – die möglichen Ursachen stehen in der Fahrzeugakte.</p>
            </>
          ) : (
            <p className="bigline good">Bei der Probefahrt ist dir nichts Auffälliges begegnet.</p>
          )}
          <button className="btn primary big" onClick={() => s.setPanel(null)}>Zur Werkstatt</button>
          <button className="btn big" data-testid="drive-again" onClick={() => s.startDrive(s.panelBay)}>🏁 Noch eine Runde</button>
        </Modal>
      )}

      {s.partPrompt?.choose && <PartChoice />}
      {s.panel === 'crane' && <CranePanel />}
      {s.panel === 'engines' && <EnginesPanel />}
      {s.panel === 'junk' && <JunkPanel />}
      {s.panel === 'tuning' && <TuningPanel />}
      {s.panel === 'enginetest' && <EngineTestPanel />}
      {s.partPrompt && !s.partPrompt.choose && (
        <Modal title="Neuteil fehlt" onClose={s.closePartPrompt}>
          <p>
            {COMPONENT_MAP[s.partPrompt.compId].name} ist defekt. Du hast kein passendes Neuteil „{PARTS[s.partPrompt.partId].name}“
            {s.cars[s.partPrompt.bay] ? ` (${fitOf(s.cars[s.partPrompt.bay]!, s.partPrompt.partId)})` : ''} im Regal.
          </p>
          <button className="btn primary big" onClick={() => { s.closePartPrompt(); s.setPanel('shop'); }}>Teil bestellen</button>
          <button className="btn big" onClick={() => s.tapComponent(s.partPrompt!.bay, s.partPrompt!.compId, true)}>Defektes Altteil wieder einbauen</button>
        </Modal>
      )}

      {s.lastSale && (
        <Modal title={s.lastSale.title} onClose={s.dismissSale}>
          {s.lastSale.lines?.map((l) => <div key={l.label} className="meta">{l.label}: {eur(l.amount)}</div>)}
          <p className="bigline">Einnahme: {eur(s.lastSale.price)}</p>
          <p className={`bigline ${s.lastSale.profit >= 0 ? 'good' : 'bad'}`}>
            {s.lastSale.profit >= 0 ? 'Gewinn' : 'Verlust'}: {eur(Math.abs(s.lastSale.profit))}
          </p>
          <button className="btn primary big" onClick={s.dismissSale}>Weiter</button>
        </Modal>
      )}
    </>
  );
}

function CabinetModal() {
  const s = useGame();
  return (
    <Modal title={`Werkzeugschrank – du trägst ${s.carried.length}/${MAX_CARRIED}`} onClose={() => s.setPanel(null)} wide>
      <div className="grid2">
        {CABINET_TOOLS.map((t) => {
          const has = s.carried.includes(t.id);
          return (
            <div key={t.id} className={`tool-card ${has ? 'has' : ''}`}>
              <span className="ico">{t.icon}</span>
              <div className="grow">
                <b>{t.name}</b>
                <div className="meta">{t.hint}</div>
              </div>
              <button className={`btn ${has ? '' : 'primary'}`} onClick={() => (has ? s.returnTool(t.id) : s.takeTool(t.id))}>
                {has ? 'Zurücklegen' : 'Nehmen'}
              </button>
            </div>
          );
        })}
      </div>
      <p className="meta">Hand und Prüflampe hast du immer dabei. Stecknüsse stecken automatisch auf Ratsche oder Drehmomentschlüssel.</p>
    </Modal>
  );
}

/** Werkbank: Übersicht über Lager und Befunde beider Autos. */
function BenchModal() {
  const s = useGame();
  const stock = Object.keys(s.inventory).filter((k) => s.inventory[k] > 0 && PARTS[splitKey(k).part]);
  return (
    <Modal title="Werkbank" onClose={() => s.setPanel(null)} wide>
      <h4>Gebrauchtteile (mit eigener Kennung)</h4>
      <UsedPartsList />
      <h4>Teile im Regal</h4>
      {stock.length === 0 && <p className="meta">Keine Ersatzteile vorrätig.</p>}
      {stock.map((k) => <div key={k} className="meta">{s.inventory[k]}× {PARTS[splitKey(k).part].name} – passend für {splitKey(k).fit}</div>)}
      {s.cars.map((car, i) =>
        car && !isJunk(i) ? (
          <div key={i}>
            <h4>{SLOTS[i].label}: {carName(car)}{car.job ? ` – Kunde ${car.job.customer}` : ''}</h4>
            {knownDefects(car).length === 0 && <p className="meta">Noch kein Schaden am Bauteil bestätigt.</p>}
            {knownDefects(car).map((d) => <div key={d} className="finding">⚠ {DEFECTS[d].name}</div>)}
            {Object.keys(car.components).filter((c) => !car.components[c].installed).map((c) => (
              <div key={c} className="meta">
                ausgebaut: {COMPONENT_MAP[c].name}
                {COMPONENT_MAP[c].partId ? (car.components[c].condition === 'defect' ? ' – defekt' : ' – in Ordnung') : ''}
              </div>
            ))}
          </div>
        ) : null,
      )}
    </Modal>
  );
}

function DriveModal() {
  const s = useGame();
  const any = s.cars.some((c, i) => c && isFleet(i));
  return (
    <Modal title="Probefahrt" onClose={() => s.setPanel(null)}>
      {!any && <p className="meta">Du besitzt noch kein Auto. Am Computer findest du den Gebrauchtwagenmarkt.</p>}
      {any && (
        <p className="meta">
          Freie Fahrt: Landstraßen, Ort, Feldwege, Waldsee und ein Testgelände zum Driften. Gewertet ist die Fahrt ab 45 Sekunden –
          beendet wird sie, wenn du zur Werkstatt zurückfährst und auf dem Vorplatz anhältst.
          Links lenkst du mit dem Schieberegler, rechts gibst du mit dem kleinen Regler Gas – beide federn beim Loslassen zurück.
          ESP aus und Handbremse für Drifts.
        </p>
      )}
      {raceForDay(s.day) && (
        <div className="shop-row">
          <div>
            <b>🏁 Heute: {raceForDay(s.day)!.title}</b>
            <div className="meta">Gold bringt {eur(raceForDay(s.day)!.prize.gold)} – Sollzeiten und Start am Computer unter „Rennen“.</div>
          </div>
          <button className="btn" data-testid="to-races" onClick={() => s.setPanel('computer', RACES_TAB)}>Zum Rennen</button>
        </div>
      )}
      {s.cars.map((car, i) => {
        if (!car || !isFleet(i)) return null;
        const blocker = driveBlocker(car);
        return (
          <div key={i} className="shop-row">
            <div>
              <b>{SLOTS[i].label}: {carName(car)}</b>
              <div className={`meta ${blocker ? 'bad' : ''}`}>{blocker ?? 'Fahrbereit.'}</div>
            </div>
            <button className="btn primary" disabled={!!blocker} onClick={() => s.startDrive(i)}>🏁 Losfahren</button>
          </div>
        );
      })}
    </Modal>
  );
}

function ObdModal() {
  const s = useGame();
  const car = s.cars[s.panelBay];
  if (!car) return null;
  return (
    <Modal title={`OBD-Diagnose – ${SLOTS[s.panelBay].label}`} onClose={() => s.setPanel(null)}>
      <div className="obd">
        {car.obdCodes === null && <div>BEREIT – Stecker verbunden.</div>}
        {car.obdCodes?.length === 0 && <div>KEINE FEHLER GESPEICHERT</div>}
        {car.obdCodes?.map((c) => <div key={c}>▶ {c}</div>)}
      </div>
      <p className="meta">Das Gerät meldet nur elektronisch überwachte Fehler – und nur als Code. Ein Zündaussetzer-Code nennt den Zylinder, nicht das schuldige Bauteil. Mechanische Schäden erkennt es gar nicht.</p>
      <button className="btn primary big" onClick={() => s.scanObd(s.panelBay)}>Fehlerspeicher auslesen</button>
    </Modal>
  );
}

function ComputerModal() {
  const s = useGame();
  const [tab, setTab] = useState<'market' | 'auctions' | 'mine' | 'collection' | 'jobs' | 'staff' | 'parts' | 'build' | 'career' | 'contests' | 'races' | 'news'>(s.panelBay === RACES_TAB ? 'races' : 'market');
  const free = availableSlots(s.upgrades).filter((x) => !s.cars[x.id] && x.kind !== 'wash' && x.kind !== 'paint' && x.kind !== 'garage' && x.kind !== 'expo').length;
  const news = s.events.filter((e) => e.expiresDay >= s.day).length;
  return (
    <Modal title="Werkstatt-Computer" onClose={() => s.setPanel(null)} wide>
      <div className="tabrow">
        {([
          ['market', 'Gebrauchtwagen'],
          ['auctions', 'Auktionen'],
          ['mine', 'Meine Autos'],
          ['collection', 'Sammlung'],
          ['jobs', 'Aufträge'],
          ['staff', `Personal (${Object.keys(s.career.staff ?? {}).length})`],
          ['parts', 'Teile'],
          ['build', 'Ausbau'],
          ['career', `Erfolge (${s.achieved.length})`],
          ['contests', s.meet && !s.meet.result ? 'Wettbewerbe ●' : 'Wettbewerbe'],
          ['races', raceForDay(s.day) && !(s.career.racePaid ?? {})[raceForDay(s.day)!.id] ? 'Rennen ●' : 'Rennen'],
          ['news', news ? `Neuigkeiten (${news})` : 'Neuigkeiten'],
        ] as const).map(([id, label]) => (
          <button key={id} className={`btn ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'market' && <MarketTab />}

      {tab === 'mine' && (
        <>
          {s.cars.every((c, i) => !c || c.job || !isFleet(i)) && <p className="meta">Du besitzt gerade kein eigenes Auto. Kundenfahrzeuge stehen unter „Aufträge“ und können nicht verkauft werden.</p>}
          {s.cars.map((car, i) => (car && !car.job && isFleet(i) ? <SellCard key={car.uid} bay={i} car={car} /> : null))}
          <p className="meta">Verkaufte Autos: {s.carsSold} · Gesamtgewinn: {eur(s.totalProfit)}</p>
        </>
      )}

      {tab === 'auctions' && <AuctionsTab />}
      {tab === 'collection' && <CollectionTab />}
      {tab === 'career' && <AchievementsTab />}
      {tab === 'contests' && <ContestsTab />}
      {tab === 'races' && <RacesTab />}
      {tab === 'jobs' && <JobsTab />}
      {tab === 'staff' && <StaffTab />}
      {tab === 'parts' && <ShopList />}
      {tab === 'build' && <UpgradesTab />}
      {tab === 'news' && <EventsTab />}
    </Modal>
  );
}

function SellCard({ bay, car }: { bay: number; car: CarInstance }) {
  const s = useGame();
  const v = valuate(car, s.marketIndex);
  const price = car.haggled ? v.haggleOffer : v.offer;
  const profit = price - car.purchasePrice - car.partsSpent;
  // Mängel, die der Spieler noch nicht gefunden hat, nennt der Käufer nicht beim Namen.
  const known = knownDefects(car);
  const named = v.deductions.filter((d) => !d.defect || known.includes(d.defect));
  const hidden = v.deductions.filter((d) => d.defect && !known.includes(d.defect)).reduce((a, d) => a + d.amount, 0);
  return (
    <div className="sell-card">
      <div className="row-between">
        <b>{SLOTS[bay].label}: {carName(car)} · {car.km.toLocaleString('de-DE')} km{car.rarity > 0 ? ` · ${RARITY_NAMES[car.rarity]}` : ''}</b>
        <button className={`chip ${car.keep ? 'on' : ''}`} onClick={() => s.toggleKeep(bay)}>{car.keep ? '★ Privatfahrzeug' : '☆ als Privatfahrzeug behalten'}</button>
      </div>
      <table className="val">
        <tbody>
          <tr><td>Marktwert in Bestzustand (heutige Marktlage)</td><td>{eur(v.cleanValue)}</td></tr>
          {named.map((d) => (
            <tr key={d.label} className="bad"><td>− {d.label}</td><td>−{eur(d.amount)}</td></tr>
          ))}
          {hidden > 0 && (
            <tr className="bad"><td>− Weitere Mängel laut Gutachter des Käufers (dir noch unbekannt)</td><td>−{eur(hidden)}</td></tr>
          )}
          {v.extras.map((x) => (
            <tr key={x.label} className={x.amount < 0 ? 'bad' : 'good'}><td>{x.amount < 0 ? '−' : '+'} {x.label}</td><td>{x.amount < 0 ? '−' : '+'}{eur(Math.abs(x.amount))}</td></tr>
          ))}
          <tr className="sum"><td>Angebot des Käufers</td><td data-testid={`sell-price-${bay}`}>{eur(price)}</td></tr>
          <tr><td>Einkauf {eur(car.purchasePrice)} + verbaute Teile {eur(car.partsSpent)}</td><td>−{eur(car.purchasePrice + car.partsSpent)}</td></tr>
          <tr className={`sum ${profit >= 0 ? 'good' : 'bad'}`}><td>{profit >= 0 ? 'Gewinn' : 'Verlust'}</td><td>{eur(Math.abs(profit))}</td></tr>
        </tbody>
      </table>
      <div className="row">
        <button className="btn" disabled={car.haggled} onClick={() => s.haggle(bay)}>
          {car.haggled ? 'Bereits nachverhandelt' : 'Nachverhandeln (1 Versuch)'}
        </button>
        <button className="btn primary" disabled={car.keep} onClick={() => s.sell(bay)}>{car.keep ? 'Privatfahrzeug – nicht zu verkaufen' : `Verkaufen für ${eur(price)}`}</button>
      </div>
    </div>
  );
}
