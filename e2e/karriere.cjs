// Pakete B und C im Browser: Erfolge, Prüfstand, Getriebe mit Heber, Zylinderkopf, Halle 2, Showroom, Wettbewerb, Treffen, Spielstand-Übernahme.
const { chromium } = require('playwright');
const S = process.env.GK_OUT || __dirname + '/out'; const URL = process.env.GK_URL || 'http://localhost:4173/?test';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true });
  const errs = []; let fails = 0;
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  const expect = (c, msg) => { if (!c) { fails++; console.log('FAIL:', msg); } else console.log('ok:', msg); };
  const EYE = 1.62, LIFT = 1.7;
  const G = (fn, arg) => p.evaluate(fn, arg);
  const toast = () => G(() => { const t = window.__gk.getState().toast; return t && t.text; });
  const comp = (slot, id) => G(([slot, id]) => window.__gk.getState().cars[slot].components[id], [slot, id]);
  const kit = (active) => G((active) => window.__gk.setState({ tool: active, carried: ['ratchet', 'socket10', 'socket13', 'socket17'] }), active);
  const aim = async (from, to, zoom = true) => { await G(([from, to, EYE, zoom]) => { const pl = window.__gkPlayer; pl.work = null; pl.x = from[0]; pl.z = from[1]; const dx = to[0] - from[0], dz = to[2] - from[1]; pl.yaw = Math.atan2(-dx, -dz); pl.pitch = Math.atan2(to[1] - EYE, Math.hypot(dx, dz)); pl.zoom = zoom; }, [from, to, EYE, zoom]); await p.waitForTimeout(520); };
  const aimTap = async (from, to) => { await aim(from, to); await p.mouse.click(590, 410); await p.waitForTimeout(200); };
  const shot = async (name, from, to) => { await aim(from, to, false); await p.waitForTimeout(700); await p.screenshot({ path: `${S}/c-${name}.png` }); };

  // ---------- Spielstand der Vorversion (Version 4) mit Sechszylinder ----------
  await p.goto(URL); await p.waitForTimeout(1500);
  await G(() => {
    const c = (n, extra = {}) => ({ installed: true, bolts: Array(n).fill(2), connected: true, condition: 'ok', known: false, ...extra });
    const components = { engine_cover: c(0, { installed: false }), coil1: c(1), coil2: c(1, { installed: false, bolts: [0], connected: false, condition: 'defect', known: true }), coil3: c(1), coil4: c(1), plug1: c(0), plug2: c(0), plug3: c(0), plug4: c(0), valve_cover: c(6), gasket: c(0), rocker: c(2), oil_filter: c(0), battery: c(1), intake_hose: c(1), chain_tensioner: c(0), belt: c(0), alternator: c(2), water_pump: c(4), hose: c(1), thermostat: c(2), oil_pan: c(4), drain_plug: c(0), oil_pan_gasket: c(0), bearing: c(2), wheel_fl: c(5), caliper_fl: c(2), pads_fl: c(0), disc_fl: c(1), wheel_fr: c(5), caliper_fr: c(2), pads_fr: c(0), disc_fr: c(1) };
    const zone = { dirt: 0.3, step: 0, shine: 0.5, rust: 0 };
    const car = { uid: 'v4car', modelId: 'bavaria_330', color: '#101114', year: 2008, km: 150000, cleanValue: 12400, components, hoodOpen: true, lifted: false, purchasePrice: 8000, partsSpent: 49, testDriven: false, haggled: false, obdCodes: null, observed: ['rough_idle'], fluids: { oil: { level: 6.2, quality: 0.6, product: 'oil_5w40', filterFresh: false }, coolant: { level: 8, quality: 0.8, air: false }, brake: { level: 1, quality: 0.7, air: false, bled: { fl: false, fr: false } } }, checked: {}, zones: { front: zone, rear: zone, left: zone, right: zone, top: zone, wheels: zone }, interior: { seats: 0.3, dash: 0.3, floor: 0.3 }, rarity: 0, origin: 'market', keep: false };
    localStorage.setItem('garage-kings-save-v1', JSON.stringify({ version: 4, state: { money: 31337, screen: 'garage', cars: [car, null, null, null, null, null, null, null, null, null], upgrades: ['parking', 'wash'], fluidStock: { oil_5w30: 2, oil_5w40: 0, coolant: 1, brake_fluid: 0 }, drainPan: [false, false], auctions: [], waiting: [], events: [], liftUp: [false, false], carried: ['ratchet', 'socket10'], tool: 'hand', inventory: { ignition_coil: 2, spark_plug: 3, brake_pads: 2, battery: 1, oil_filter: 0 }, listings: [], selected: 0, jobs: [], day: 12, marketIndex: 1.04, carsSold: 7, totalProfit: 21500, jobsDone: 4, jobEarnings: 900, sound: true, started: true } }));
  });
  await p.reload(); await p.waitForTimeout(3000);
  let s = await G(() => { const s = window.__gk.getState(); return { money: s.money, day: s.day, sold: s.carsSold, inv: s.inventory, car: s.cars[0], n: s.cars.length, listings: s.listings.length, achieved: s.achieved, unlocked: s.unlocked.length, upgrades: s.upgrades, liftUp: s.liftUp.length }; });
  expect(s.day === 12 && s.sold === 7 && s.upgrades.join() === 'parking,wash', 'Version-4-Spielstand: Tag, Statistik und Ausbauten erhalten');
  expect(s.inv['ignition_coil@R4'] === 2 && s.inv['spark_plug@R4'] === 3 && s.inv['battery@alle'] === 1 && Object.keys(s.inv).length === 4, 'Altes Teilelager nach Passform umgestellt: ' + JSON.stringify(s.inv));
  const cc = s.car.components;
  expect(s.car.uid === 'v4car' && cc.coil5 && cc.coil6 && cc.plug6 && cc.coil5.installed && !cc.coil2.installed && cc.coil2.condition === 'defect' && cc.coil2.known, 'Alter Sechszylinder: Zylinder 5 und 6 ergänzt, ausgebaute defekte Spule 2 unverändert');
  expect(cc.cyl_head.installed && cc.gearbox.installed && cc.head_gasket.condition === 'ok' && s.car.partsSpent === 49 && s.car.observed.join() === 'rough_idle', 'Neue Bauteile (Kopf, Getriebe) heil ergänzt, Reparaturstand und Beobachtungen erhalten');
  expect(s.listings === 25 && s.n === 132 && s.liftUp === 132, 'Markt auf 25 Inserate gefüllt, Stellplatzliste auf neue Größe gebracht');
  expect(s.achieved.includes('first_sale') && s.money > 31337, 'Bereits erreichte Erfolge werden einmalig nachgetragen (Geld ' + s.money + ', Erfolge ' + s.achieved.join(',') + ')');
  const moneyAfter = s.money;
  await p.reload(); await p.waitForTimeout(2500);
  s = await G(() => { const s = window.__gk.getState(); return { money: s.money, achieved: s.achieved.length }; });
  expect(s.money === moneyAfter, 'Nach erneutem Laden keine zweite Belohnung (' + s.money + ')');
  await G(() => window.__gk.getState().dismissUnlocked());

  // ---------- Standorte kaufen ----------
  await G(() => { const g = window.__gk; g.setState({ money: 2000000, upgrades: ['parking', 'wash', 'paint', 'expansion'] }); for (const id of ['hoist', 'loc_pro', 'loc_center', 'loc_hq']) g.getState().buyUpgrade(id); });
  await p.waitForTimeout(2500);
  s = await G(() => { const s = window.__gk.getState(); return { up: s.upgrades, money: s.money, achieved: s.achieved }; });
  expect(['loc_pro', 'loc_center', 'loc_hq', 'dyno', 'hoist'].every((u) => s.up.includes(u)), 'Standorte gekauft, Prüfstand im Performance-Center enthalten');
  expect(s.achieved.includes('hq') && s.achieved.includes('equipment'), 'Erfolge „Headquarters" und „Voll ausgestattet" ausgelöst');
  await G(() => window.__gk.getState().dismissUnlocked());
  // Autos auf Bühne 3, 4 und in den Showroom
  await G(() => {
    const g = window.__gk; const s = g.getState(); const cars = [...s.cars];
    const mk = (m, d = []) => { const c = window.__gkLib.createCar(m, d, Math.random); for (const z of Object.values(c.zones)) Object.assign(z, { dirt: 0, step: 0, shine: 1, rust: 0 }); c.interior = { seats: 0, dash: 0, floor: 0 }; c.fluids.oil.level = 8; c.purchasePrice = 1000; return c; };
    cars[0] = null; cars[10] = mk('bavaria_320', ['gearbox']); cars[11] = mk('bavaria_335_coupe');
    cars[12] = { ...mk('bavaria_30cs'), keep: true, testDriven: true }; cars[13] = { ...mk('veloce_stradale'), testDriven: true }; cars[14] = mk('kaiser_600');
    g.setState({ cars, inventory: {}, panel: null });
  });
  await p.waitForTimeout(3500);
  s = await G(() => { const st = window.__gk.getState(); const a = st.achieved; st.dismissUnlocked(); return a; });
  expect(s.includes('collector_car'), 'Erfolg „Kronjuwel": Sammlerfahrzeug in Bestzustand als Privatfahrzeug');
  // Zu Fuß durch den Durchgang in Halle 2
  await G(() => { Object.assign(window.__gkPlayer, { x: -1, z: -4.4, yaw: 0, pitch: 0, zoom: false, work: null }); });
  const walk = (dz, n) => G(([dz, n]) => { for (let i = 0; i < n; i++) window.__gkLib.movePlayer(0, dz, []); return { x: window.__gkPlayer.x, z: window.__gkPlayer.z }; }, [dz, n]);
  // Neben dem Durchgang hält die Wand, im Durchgang geht es hindurch.
  await G(() => { Object.assign(window.__gkPlayer, { x: 3.5, z: -4.4 }); });
  let blocked = await walk(-0.05, 80);
  expect(blocked.z > -5.4, 'Neben dem Durchgang hält die Wand (z = ' + blocked.z.toFixed(2) + ')');
  await G(() => { Object.assign(window.__gkPlayer, { x: -1, z: -4.4 }); });
  await walk(-0.05, 80);
  let pos = await G(() => ({ x: window.__gkPlayer.x, z: window.__gkPlayer.z }));
  expect(pos.z < -8, 'Durch den Durchgang in Halle 2 gelaufen (z = ' + pos.z.toFixed(2) + ')');
  const far = await walk(-0.05, 400);
  expect(far.z > -16.4 && far.z < -15.5, 'Halle 2 endet an der Stirnwand (z = ' + far.z.toFixed(2) + ')');
  await shot('halle2', [4.6, -6.6], [0, 1.2, -11]);
  await shot('halle2b', [-3.5, -15.5], [1, 1.0, -9]);
  // Bühne 3: Haube per Tipp öffnen, Bühne per Bedienkasten? -> über Aktion; Getriebe mit Heber
  const bz = -8.1;
  await kit('hand'); await aimTap([2.95, bz], [1.5, 0.9, bz]);
  expect((await G(() => window.__gk.getState().cars[10].hoodOpen)) === true, 'Bühne 3: Motorhaube per Tipp geöffnet – ' + (await toast()));
  await aimTap([2.95, bz], [1.5, 0.95, bz]);
  await G(() => window.__gk.getState().tapLift(10)); await p.waitForTimeout(2600);
  expect(await G(() => window.__gk.getState().cars[10].lifted), 'Bühne 3 fährt hoch');
  const gb = [[0.58, -0.11], [0.78, -0.03], [0.58, 0.11], [0.78, 0.03]].map(([x, z]) => [x, 0.122 + LIFT - 0.02, bz + z]);
  const under = [1.9, bz];
  await kit('ratchet'); for (const q of gb) await aimTap(under, q);
  await kit('hand'); for (const q of gb) await aimTap(under, q);
  expect((await comp(10, 'gearbox')).bolts.join() === '0,0,0,0', 'Getriebe: vier Schrauben von unten gelöst und herausgedreht – ' + (await comp(10, 'gearbox')).bolts);
  await shot('getriebe', under, [0.7, LIFT + 0.2, bz]);
  await G(() => window.__gk.setState({ upgrades: window.__gk.getState().upgrades.filter((u) => u !== 'hoist') }));
  await aimTap(under, [0.965, LIFT + 0.16, bz]);
  expect((await comp(10, 'gearbox')).installed && /Getriebeheber/.test(await toast()), 'Ohne Heber bleibt das Getriebe drin – ' + (await toast()));
  await G(() => window.__gk.setState({ upgrades: [...window.__gk.getState().upgrades, 'hoist'] }));
  await aimTap(under, [0.965, LIFT + 0.16, bz]);
  expect(!(await comp(10, 'gearbox')).installed && (await comp(10, 'gearbox')).known, 'Mit Heber: Getriebe ausgebaut und als defekt erkannt – ' + (await toast()));
  // Kupplung hinter dem Getriebe: Schrauben im Bild lösen, herausnehmen, verstärkte Kupplung einsetzen
  const cl = [[0.885, -0.045], [0.885, 0.045], [0.885, 0]].map(([x, z]) => [x, 0.148 + LIFT - 0.02, bz + z]);
  await kit('ratchet'); for (const q of cl) await aimTap(under, q);
  await kit('hand'); for (const q of cl) await aimTap(under, q);
  expect((await comp(10, 'clutch')).bolts.join() === '0,0,0', 'Kupplung: drei Schrauben im Bild gelöst und herausgedreht – ' + (await comp(10, 'clutch')).bolts);
  await aimTap(under, [0.9, LIFT + 0.228, bz]);
  expect(!(await comp(10, 'clutch')).installed, 'Kupplung herausgenommen – ' + (await toast()));
  await G(() => { const g = window.__gk; g.getState().buyPart('clutch_hd', 10); g.setState({ tool: 'hand' }); g.getState().installWith(10, 'clutch', { kind: 'variant', part: 'clutch_hd' }); });
  await kit('hand'); for (const q of cl) await aimTap(under, q); await kit('ratchet'); for (const q of cl) await aimTap(under, q);
  const c2 = await comp(10, 'clutch');
  const clLabel = await G(() => { let l = null; window.__gkScene.traverse((o) => { if (!l && o.userData && /^Kupplung – /.test(o.userData.label || '')) l = o.userData.label; }); return l; });
  expect(c2.installed && c2.variant === 'clutch_hd' && c2.bolts.join() === '2,2,2' && /Verstärkte Kupplung \(Tuning\)/.test(clLabel || ''), 'Verstärkte Kupplung eingebaut und festgeschraubt: ' + clLabel);
  await G(() => window.__gk.getState().buyPart('gearbox', 10));
  // Platzhalter hängt tiefer unter dem Auto (darüber liegt die Kupplung frei): im Bild suchen und antippen
  await aim(under, [0.7, LIFT - 0.1, bz]);
  const gh = await G(() => { let r = null; const cam = window.__gkCamera; const v = new cam.position.constructor(); window.__gkScene.traverse((o) => { if (!r && o.userData && o.userData.label === 'Getriebe einbauen') o.traverse((m) => { if (!r && m.isMesh && m.geometry.type === 'BoxGeometry') { m.getWorldPosition(v); v.project(cam); r = { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; } }); }); return r; });
  await kit('hand'); await G(() => window.__gk.setState({ toast: null }));
  if (gh) { await p.mouse.click(gh.x, gh.y); await p.waitForTimeout(250); }
  for (const q of gb) await aimTap(under, q); await kit('ratchet'); for (const q of gb) await aimTap(under, q);
  const g2 = await comp(10, 'gearbox');
  expect(g2.installed && g2.condition === 'ok' && g2.bolts.join() === '2,2,2,2', 'Austauschgetriebe eingebaut und verschraubt');
  s = await G(() => { const s = window.__gk.getState(); return { severe: s.career.severeFixed, achieved: s.achieved }; });
  expect(s.severe === 1 && s.achieved.includes('severe'), 'Karriere zählt den kapitalen Schaden, Erfolg ausgelöst');
  await G(() => { window.__gk.getState().dismissUnlocked(); window.__gk.getState().tapLift(10); }); await p.waitForTimeout(2500);

  // ---------- Prüfstand ----------
  await G(() => { Object.assign(window.__gkPlayer, { x: 2.9, z: -13.5, yaw: Math.PI / 2, pitch: -0.2, zoom: false, work: null }); });
  await p.waitForTimeout(900);
  await p.locator('[data-testid=dyno]').click(); await p.waitForTimeout(800);
  const dyno = await p.locator('[data-testid=dyno-result]').textContent();
  expect(/306 PS/.test(dyno) && (await p.locator('svg.dyno path').count()) === 2, 'Prüfstand zeigt Messwert und zwei Kurven: ' + dyno);
  await p.screenshot({ path: S + '/c-dyno.png' });
  s = await G(() => { const s = window.__gk.getState(); return { dyno: s.cars[11].dyno, runs: s.career.dynoRuns }; });
  expect(s.dyno && s.dyno.ps === 306 && s.runs === 1, 'Messprotokoll am Auto gespeichert');
  await G(() => { window.__gk.getState().setPanel(null); window.__gk.getState().dismissUnlocked(); });

  // ---------- Showroom ----------
  await G(() => { Object.assign(window.__gkPlayer, { x: -1, z: 4.4, yaw: Math.PI, pitch: 0, zoom: false, work: null }); });
  await walk(0.05, 80);
  pos = await G(() => ({ x: window.__gkPlayer.x, z: window.__gkPlayer.z }));
  expect(pos.z > 7, 'Durch den Durchgang in den Showroom gelaufen (z = ' + pos.z.toFixed(2) + ')');
  await shot('showroom', [-4.0, 6.4], [1.5, 0.9, 10.5]);
  await shot('showroom2', [5.6, 13.8], [0.5, 0.8, 9.5]);
  s = await G(() => { const s = window.__gk.getState(); s.setPanel('computer'); return 1; });
  await p.getByText('Sammlung', { exact: true }).click(); await p.waitForTimeout(300);
  expect((await p.locator('[data-testid=collection]').count()) === 1 && /Showroom 1/.test(await p.locator('.modal').textContent()), 'Sammlung zeigt das ausgestellte Sammlerfahrzeug');
  await p.screenshot({ path: S + '/c-sammlung.png' });
  await p.getByText(/^Erfolge/).click(); await p.waitForTimeout(300);
  expect((await p.locator('[data-testid=achievement]').count()) >= 25, 'Erfolgsliste vollständig');
  await p.screenshot({ path: S + '/c-erfolge.png' });
  // Verkauf aus dem Showroom: 4 % Aufschlag
  const offer = await G(() => { const g = window.__gk; const before = g.getState().money; g.getState().sell(13); const st = g.getState(); return { got: st.money - before, last: st.lastSale && st.lastSale.price, achieved: st.achieved }; });
  expect(offer.got > 150000 && offer.achieved.includes('sale_50k'), 'Supersportwagen aus dem Showroom verkauft: ' + offer.got + ' € (inkl. Showroom-Aufschlag), Erfolg „Oberklasse"');
  await G(() => { const g = window.__gk.getState(); g.dismissSale(); g.dismissUnlocked(); });

  // ---------- Wettbewerb und Treffen ----------
  await G(() => { const g = window.__gk; while (!g.getState().contest) g.getState().nextDay(); g.getState().dismissUnlocked(); g.getState().setPanel('computer'); });
  await p.waitForTimeout(400);
  await p.getByText(/^Wettbewerbe/).click(); await p.waitForTimeout(300);
  expect((await p.locator('[data-testid=contest]').count()) === 1, 'Wettbewerb ausgeschrieben: ' + (await G(() => window.__gk.getState().contest.title)));
  await p.getByText(/^Anmelden für/).click(); await p.waitForTimeout(200);
  expect(await G(() => window.__gk.getState().contest.joined), 'Für den Wettbewerb angemeldet');
  await p.screenshot({ path: S + '/c-wettbewerb.png' });
  const res = await G(() => { const g = window.__gk; let n = 0; while (!g.getState().contestResult && n++ < 12) g.getState().nextDay(); return g.getState().contestResult; });
  expect(res && res.table.length === 5 && res.place >= 1, 'Wettbewerb ausgewertet: Platz ' + (res && res.place) + ' von ' + (res && res.of) + ', Auszahlung ' + (res && res.payout));
  await G(() => window.__gk.getState().setPanel(null)); await p.waitForTimeout(300);
  expect(await p.getByText(/– Ergebnis$/).count(), 'Ergebnistafel wird angezeigt');
  await p.screenshot({ path: S + '/c-ergebnis.png' });
  await G(() => { const g = window.__gk; g.getState().dismissContestResult(); let n = 0; while (!g.getState().meet && n++ < 6) g.getState().nextDay(); g.getState().dismissContestResult(); g.getState().dismissUnlocked(); g.getState().setPanel('computer'); });
  await p.waitForTimeout(300); await p.getByText(/^Wettbewerbe/).click(); await p.waitForTimeout(300);
  expect((await p.locator('[data-testid=meet]').count()) === 1, 'Treffen findet statt: ' + (await G(() => window.__gk.getState().meet.title)));
  await p.locator('[data-testid=meet] .shop-row button:not([disabled])').first().click(); await p.waitForTimeout(300);
  const meet = await G(() => window.__gk.getState().meet.result);
  expect(meet && meet.place >= 1 && meet.table.length === 6, 'Am Treffen teilgenommen: ' + (meet && meet.car) + ', Platz ' + (meet && meet.place) + ', ' + (meet && meet.score) + ' Punkte');
  await G(() => { const g = window.__gk.getState(); g.dismissContestResult(); g.setPanel(null); });
  // ---------- Zeitrennen: am Computer starten, Countdown, mit Autopilot ins Ziel, Ergebnis und Preisgeld ----------
  await G(() => { const g = window.__gk; const s = g.getState(); let d = s.day; while (d % 3 === 0) d++; const cars = [...s.cars]; const c = window.__gkLib.createCar('renard_twingle', [], Math.random); c.fluids.oil.level = 4; cars[0] = c; g.setState({ day: d, cars, money: Math.max(s.money, 20000), panel: 'computer' }); });
  await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(400);
  expect(await p.getByTestId('race-today').isVisible(), 'Rennen des Tages am Computer: ' + (await p.getByTestId('race-today').locator('b').first().textContent()));
  const m0 = await G(() => window.__gk.getState().money);
  const raceFee = Number((await p.getByTestId('race-start-0').textContent()).replace(/[^0-9]/g, ''));
  await p.getByTestId('race-start-0').click(); await p.waitForTimeout(1500);
  expect(await G(() => window.__gk.getState().screen === 'track' && !!window.__gk.getState().race) && (await p.getByTestId('race-hud').isVisible()), 'Rennen läuft: Anzeige mit Uhr und Kontrollpunkten');
  const held = await G(() => ({ t: window.__gkDrive.sim.raceT, v: window.__gkDrive.sim.vx }));
  expect(held.t < 0 && Math.abs(held.v) < 0.1, 'Countdown: das Auto steht noch (' + held.t.toFixed(1) + ' s)');
  await G(() => { const d = window.__gkDrive; d.sim.autopilot = 24; d.sim.timeScale = 3; });
  for (let i = 0; i < 320 && (await G(() => window.__gk.getState().panel)) !== 'raceResult'; i++) await p.waitForTimeout(500);
  const rr = await G(() => { const s = window.__gk.getState(); return { r: s.raceResult, money: s.money, best: s.career.raceBest }; });
  expect(rr.r && rr.r.time > 20 && Object.values(rr.best).length >= 1, 'Ziel erreicht: ' + (rr.r && rr.r.time) + ' s, Medaille ' + (rr.r && rr.r.medal) + ', ausgezahlt ' + (rr.r && rr.r.payout));
  expect(raceFee > 0 && rr.money === m0 - raceFee + rr.r.payout, 'Konto: Startgeld ' + raceFee + ' € abgezogen, Preisgeld ' + rr.r.payout + ' € gutgeschrieben');
  expect(await p.getByTestId('race-medal').isVisible(), 'Ergebnisfenster mit Medaille bzw. Hinweis');
  await p.screenshot({ path: S + '/rennen-ergebnis.png' });
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Rennen gegen Gegner: Startaufstellung, Platz im Rennen, Endstand mit sechs Fahrern ----------
  const gday = await G(() => { const L = window.__gkLib; const g = window.__gk; const s = g.getState(); let d = s.day + 1; while (!(L.raceForDay(d) && L.raceForDay(d).kind === 'grid')) d++; const cars = [...s.cars]; const c = L.createCar('renard_twingle', [], Math.random); c.fluids.oil.level = 4; cars[0] = c; g.setState({ day: d, cars, money: Math.max(s.money, 20000), panel: 'computer' }); return { d, title: L.raceForDay(d).title }; });
  await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(400);
  expect(/Gegner: .+Du startest von Platz 4/.test(await p.getByTestId('race-field').textContent()), 'Starterfeld im Rennen-Reiter: ' + gday.title);
  // Schwierigkeitsgrad: drei Stufen mit unterschiedlichem Siegpreisgeld; „Schwer“ wählen
  const diffTxt = await p.getByTestId('race-difficulty').textContent();
  await p.getByTestId('diff-hard').click(); await p.waitForTimeout(200);
  expect(/Leicht/.test(diffTxt) && /Mittel/.test(diffTxt) && /Schwer/.test(diffTxt) && /Schwer/.test(await p.getByTestId('race-start-0').textContent()), 'Drei Schwierigkeitsgrade zur Wahl: ' + diffTxt);
  await p.getByTestId('race-start-0').click(); await p.waitForTimeout(1500);
  expect((await G(() => window.__gk.getState().race.diff)) === 'hard', 'Rennen läuft auf „Schwer“');
  await G(() => { const d = window.__gkDrive; d.sim.autopilot = 26; d.sim.timeScale = 3; });
  await p.waitForTimeout(4000);
  expect(/^P[1-6]\/6$/.test((await p.getByTestId('race-place').textContent()).trim()), 'Platz im Rennen angezeigt: ' + (await p.getByTestId('race-place').textContent()));
  for (let i = 0; i < 400 && (await G(() => window.__gk.getState().panel)) !== 'raceResult'; i++) await p.waitForTimeout(500);
  const gr = await G(() => window.__gk.getState().raceResult);
  expect(gr && gr.place >= 1 && gr.table && gr.table.length === 6 && gr.table.filter((r) => !r.you).every((r) => r.time > 10), 'Endstand: Platz ' + (gr && gr.place) + ' von 6 – ' + (gr && gr.table.map((r) => r.name + ' ' + r.time).join(', ')));
  expect((gr.place <= 3) === (gr.prize > 0), 'Preisgeld nur für Platz 1–3 (' + gr.prize + ' €)');
  expect(/Schwer/.test(gr.title || '') || /Schwer/.test(await G(() => window.__gk.getState().raceResult.title)), 'Ergebnis nennt den Schwierigkeitsgrad');
  expect(await p.getByTestId('race-results').isVisible(), 'Ergebnistabelle sichtbar');
  await p.screenshot({ path: S + '/rennen-gegner.png' });
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Neue Teile an der Tuning-Werkbank: Schotterreifen, Sperrdifferential, Rallyefahrwerk ----------
  await G(() => { const g = window.__gk; const s = g.getState(); const cars = [...s.cars]; const c = window.__gkLib.createCar('audy_a4_b5', [], Math.random, { year: 2000 }); for (const k of Object.keys(c.components)) c.components[k].condition = 'ok'; c.fluids.oil.level = 4; cars[0] = c; g.setState({ cars, money: Math.max(s.money, 40000) }); g.getState().setPanel('tuning', 0); });
  await p.waitForTimeout(500);
  for (const grp of ['Reifen', 'Antrieb', 'Fahrwerk']) await p.locator('.modal summary', { hasText: new RegExp('^' + grp + '$') }).click();
  for (const id of ['tires:gravel', 'diff:lsd', 'susp:rally']) await p.getByTestId('buy-' + id).click();
  await p.waitForTimeout(300);
  for (const id of ['tires:gravel', 'diff:lsd', 'susp:rally']) { await p.getByTestId('mount-' + id).click(); await p.waitForTimeout(200); }
  const vis = await G(() => window.__gk.getState().cars[0].visual);
  expect(vis.tires === 'gravel' && vis.diff === 'lsd' && vis.suspension === 'rally', 'Tuning-Werkbank: Schotterreifen, Sperrdifferential und Rallyefahrwerk montiert');
  await p.screenshot({ path: S + '/tuning-rallye.png' });
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Rallye (jeder sechste Tag ab Tag 3): Schotter/Schnee/Matsch, allein gegen die Uhr ----------
  const rday = await G(() => { const L = window.__gkLib; const g = window.__gk; const s = g.getState(); let d = s.day + 1; while (!(L.raceForDay(d) && L.raceForDay(d).kind === 'rally')) d++; g.setState({ day: d, panel: 'computer', money: Math.max(s.money, 40000) }); return L.raceForDay(d).title; });
  await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(400);
  expect(/^Heute: Rallye /.test(await p.getByTestId('race-today').locator('b').first().textContent()), 'Rallye am Computer: ' + rday);
  await p.getByTestId('race-start-0').click(); await p.waitForTimeout(1500);
  const rworld = await G(() => { const d = window.__gkDrive; d.sim.autopilot = 20; d.sim.timeScale = 3; return window.__gk.getState().screen; });
  expect(rworld === 'track' && (await p.getByTestId('race-hud').isVisible()), 'Rallye läuft');
  for (let i = 0; i < 400 && (await G(() => window.__gk.getState().panel)) !== 'raceResult'; i++) await p.waitForTimeout(500);
  const rr2 = await G(() => window.__gk.getState().raceResult);
  expect(rr2 && rr2.time > 30 && rr2.points === undefined && (await p.getByTestId('race-medal').isVisible()), 'Rallye im Ziel: ' + (rr2 && rr2.time) + ' s, Medaille ' + (rr2 && rr2.medal));
  await p.screenshot({ path: S + '/rallye-ergebnis.png' });
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Driftwettbewerb: ESP ist aus, Punkte mit Kombo, Medaille nach Punkten ----------
  const dday = await G(() => { const L = window.__gkLib; const g = window.__gk; const s = g.getState(); let d = s.day + 1; while (!(L.raceForDay(d) && L.raceForDay(d).kind === 'drift')) d++; const cars = [...s.cars]; const c = L.createCar('bavaria_316_compact', [], Math.random, { year: 2005 }); for (const k of Object.keys(c.components)) c.components[k].condition = 'ok'; c.fluids.oil.level = 4; c.visual = { tires: 'drift', diff: 'welded', steerKit: true }; cars[0] = c; g.setState({ day: d, cars, panel: 'computer', money: Math.max(s.money, 40000) }); return L.raceForDay(d).title; });
  await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(400);
  expect((await p.getByTestId('drift-targets').count()) === 1, 'Driftwettbewerb am Computer mit Punktezielen: ' + dday);
  await p.getByTestId('race-start-0').click(); await p.waitForTimeout(1500);
  expect((await p.getByTestId('esp').textContent()).includes('ESP aus') && (await p.getByTestId('drift-score').isVisible()), 'Im Driftwettbewerb ist ESP aus, Punkteanzeige sichtbar');
  // echter Drift: nach dem Start Vollgas mit Einschlag und Handbremse (Hecktriebler mit verschweißtem Differential)
  await p.waitForTimeout(3500);
  // erst auf Tempo kommen (Autopilot), dann selbst: Einschlag, Handbremse, Vollgas
  await G(() => { window.__gkDrive.sim.autopilot = 18; });
  for (let i = 0; i < 40 && (await G(() => window.__gkDrive.sim.vx)) < 15; i++) await p.waitForTimeout(250);
  await G(() => { const d = window.__gkDrive; d.sim.autopilot = 0; const i = d.input; i.throttle = 1; i.steer = 1; i.handbrake = true; });
  await p.waitForTimeout(400);
  await G(() => { const i = window.__gkDrive.input; i.handbrake = false; i.steer = 0.4; });
  let chainSeen = 0;
  for (let i = 0; i < 20; i++) { await p.waitForTimeout(100); chainSeen = Math.max(chainSeen, await G(() => window.__gkDrive.sim.drift.chain + window.__gkDrive.sim.drift.banked + window.__gkDrive.sim.drift.lost)); }
  expect(chainSeen > 0, 'Drift erkannt und gewertet (' + Math.round(chainSeen) + ' Punkte inkl. verlorener Kette)');
  await G(() => { const d = window.__gkDrive; const i = d.input; i.throttle = 0; i.steer = 0; d.sim.drift.banked += 4000; d.sim.autopilot = 24; d.sim.timeScale = 3; });
  for (let i = 0; i < 400 && (await G(() => window.__gk.getState().panel)) !== 'raceResult'; i++) await p.waitForTimeout(500);
  const dr = await G(() => window.__gk.getState().raceResult);
  expect(dr && dr.points >= 4000 && /Driftpunkte/.test(await p.getByTestId('race-time').textContent()), 'Driftwettbewerb gewertet: ' + (dr && dr.points) + ' Punkte, Medaille ' + (dr && dr.medal) + ', Preisgeld ' + (dr && dr.prize));
  expect((await G(() => window.__gk.getState().career.raceBest[window.__gkLib.raceForDay(window.__gk.getState().day).id])) === dr.points, 'Bestwertung gespeichert (Punkte)');
  await p.screenshot({ path: S + '/drift-ergebnis.png' });
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Bestenliste: Zeiten und Driftpunkte der gefahrenen Rennen am Computer unter „Rennen“ ----------
  await G(() => window.__gk.getState().setPanel('computer')); await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(400);
  const boardTimes = await p.getByTestId('board-rows').locator('.race-row').count();
  await p.getByTestId('board-drift').click(); await p.waitForTimeout(200);
  const anyDrift = await G(() => Object.keys(window.__gk.getState().career.board || {}).some((k) => k.includes(':drift|')));
  expect(boardTimes + (await p.getByTestId('board-rows').locator('.race-row').count()) >= 1 && anyDrift, 'Bestenliste mit Einträgen (Zeiten und Driftpunkte): ' + Object.keys(await G(() => window.__gk.getState().career.board)).join(', '));
  await G(() => window.__gk.getState().setPanel(null));

  // ---------- Unfallschaden: nur bei Rennen um Geld – Probefahrt bleibt folgenlos, im Rennen bleibt der Schaden (auch bei Abbruch) ----------
  await G(() => { const g = window.__gk; const s = g.getState(); const cars = [...s.cars]; const c = window.__gkLib.createCar('bavaria_330', [], Math.random, { year: 2005 }); for (const k of Object.keys(c.components)) c.components[k].condition = 'ok'; c.fluids.oil.level = 4; cars[0] = c; g.setState({ cars, panel: null }); g.getState().startDrive(0); });
  await p.waitForTimeout(2500);
  expect((await G(() => window.__gkDrive.crash.counts)) === false, 'Probefahrt: Einschläge zählen nicht als Schaden');
  await p.getByTestId('drive-end').click(); await p.waitForTimeout(1000);
  expect(!(await G(() => window.__gk.getState().cars[0].zones.front.dent)), 'Nach der Probefahrt keine Beule');
  // Einstellung „Schäden im Rennen“: Standard „Nur im Rennen“ – danach ist das Auto heil; „Bleibend“ – der Schaden bleibt
  const raceOnce = async () => {
    const d = await G(() => { const L = window.__gkLib; const g = window.__gk; const s = g.getState(); let d = s.day + 1; while (!(L.raceForDay(d) && L.raceForDay(d).kind === 'grid')) d++; const cars = [...s.cars]; const c = L.createCar('renard_twingle', [], Math.random, {}); for (const k of Object.keys(c.components)) c.components[k].condition = 'ok'; for (const z of Object.values(c.zones)) z.dent = 0; c.fluids.oil.level = 4; cars[0] = c; g.setState({ day: d, cars, money: Math.max(s.money, 40000), panel: null }); g.getState().startRace(0); return d; });
    // erst wenn die Rennszene aufgebaut ist (sie legt ein neues Schadensprotokoll an)
    for (let i = 0; i < 60 && !(await G(() => window.__gk.getState().screen === 'track' && window.__gkDrive && window.__gkDrive.crash.counts)); i++) await p.waitForTimeout(250);
    await p.waitForTimeout(500);
    await G(() => { const l = window.__gkDrive.crash.log; l.dents.front = 0.6; l.parts.push('radiator'); l.worst = 14; });
    expect((await G(() => window.__gk.getState().screen === 'track' && window.__gkDrive.crash.counts)) === true, 'Rennen um Geld: Einschläge zählen (' + (await G(() => window.__gk.getState().screen + ' – ' + (window.__gk.getState().toast || {}).text)) + ')');
    await p.getByTestId('drive-end').click(); await p.waitForTimeout(1200);
    return { day: d, ...(await G(() => { const c = window.__gk.getState().cars[0]; return { dent: c.zones.front.dent, rad: c.components.radiator.condition }; })) };
  };
  const setDamage = async (mode) => {
    await G(() => window.__gk.getState().setPanel('computer')); await p.waitForTimeout(300);
    await p.locator('.modal button', { hasText: /^Rennen/ }).first().click(); await p.waitForTimeout(300);
    await p.getByTestId('race-damage-' + mode).click(); await p.waitForTimeout(150);
    await G(() => window.__gk.getState().setPanel(null)); await p.waitForTimeout(200);
  };
  const soft = await raceOnce();
  expect(!soft.dent && soft.rad === 'ok', 'Standard „Nur im Rennen“: nach dem Rennen ist das Auto heil (Beule ' + soft.dent + ', Kühler ' + soft.rad + ', Tag ' + soft.day + ')');
  await setDamage('keep');
  const crashed = await raceOnce();
  expect(crashed.dent > 0.5 && crashed.rad === 'defect', '„Bleibend“: Unfallschaden aus dem Rennen bleibt nach Abbruch am Auto: Beule vorn ' + crashed.dent + ', Kühler ' + crashed.rad + ' (Tag ' + crashed.day + ')');
  await setDamage('off');
  expect((await G(() => localStorage.getItem('gk-racedamage'))) === 'off', 'Einstellung „Aus“ gespeichert');
  await setDamage('race');

  // ---------- Personal: einstellen, Stellplatz zuteilen, Aufträge über Tage, Lohn, Verkaufssperre, entlassen ----------
  await G(() => { const g = window.__gk; const s = g.getState(); const cars = [...s.cars]; const c = window.__gkLib.createCar('bavaria_330', ['plugs', 'brakes', 'muffler'], Math.random, { year: 2004 }); for (const z of Object.values(c.zones)) z.dirt = 0.8; cars[0] = c; const d = window.__gkLib.createCar('renard_twingle', [], Math.random, {}); for (const z of Object.values(d.zones)) z.dirt = 0.9; cars[1] = d; g.setState({ cars, money: 60000, panel: 'computer', race: null, screen: 'garage' }); });
  await p.waitForTimeout(400);
  await p.locator('.modal button', { hasText: /^Personal/ }).first().click(); await p.waitForTimeout(300);
  const p_cands = await p.locator('[data-testid^=hire-]').count();
  await p.locator('[data-testid^=hire-]').first().click(); await p.waitForTimeout(200);
  await p.locator('[data-testid^=hire-]').first().click(); await p.waitForTimeout(300);
  const p_st0 = await G(() => Object.values(window.__gk.getState().career.staff));
  expect(p_cands === 3 && p_st0.length === 2, 'Zwei von drei Bewerbern eingestellt: ' + p_st0.map((e) => e.name + ' (' + e.level + ')').join(', '));
  const [p_e1, p_e2] = p_st0;
  await p.getByTestId('bay-' + p_e1.id).selectOption('0'); await p.waitForTimeout(200);
  await p.getByTestId('bay-' + p_e2.id).selectOption('1'); await p.waitForTimeout(200);
  const pm0 = await G(() => window.__gk.getState().money);
  await p.getByTestId('task-' + p_e1.id + '-ready').click(); await p.waitForTimeout(200);
  await p.getByTestId('task-' + p_e2.id + '-wash').click(); await p.waitForTimeout(200);
  const p_busy = await G(() => Object.values(window.__gk.getState().career.staff).map((e) => e.task && e.task.kind));
  const pm1 = await G(() => window.__gk.getState().money);
  expect(p_busy.includes('ready') && p_busy.includes('wash') && pm1 < pm0, 'Aufträge vergeben (Verkaufsfertig machen, Waschen), Material bezahlt: ' + (pm0 - pm1) + ' €');
  await G(() => window.__gk.getState().sell(0)); await p.waitForTimeout(200);
  expect(!!(await G(() => window.__gk.getState().cars[0])) && /arbeitet gerade/.test(await G(() => window.__gk.getState().toast.text)), 'Auto in Arbeit lässt sich nicht verkaufen');
  // Tage vergehen: Lohn wird abgezogen, Arbeit wird fertig
  const p_wage = await G(() => Object.values(window.__gk.getState().career.staff).reduce((a, e) => a + ({ apprentice: 70, journeyman: 130, master: 220 })[e.level], 0));
  const p_mA = await G(() => window.__gk.getState().money);
  await G(() => window.__gk.getState().nextDay(true)); await p.waitForTimeout(300);
  const p_mB = await G(() => window.__gk.getState().money);
  expect(p_mA - p_mB === p_wage, 'Tageslohn abgezogen: ' + (p_mA - p_mB) + ' €');
  for (let i = 0; i < 9 && (await G(() => Object.values(window.__gk.getState().career.staff).some((e) => e.task))); i++) { await G(() => window.__gk.getState().nextDay(true)); await p.waitForTimeout(200); }
  const p_res = await G(() => { const s = window.__gk.getState(); const c0 = s.cars[0]; const c1 = s.cars[1]; return { defects: Object.values(c0.components).filter((c) => c.installed && c.condition === 'defect').length, dirt: Math.max(...Object.values(c1.zones).map((z) => z.dirt)), dirt0: Math.max(...Object.values(c0.zones).map((z) => z.dirt)), oil: c0.fluids.oil.quality, td: !!c0.testDriven, idle: Object.values(s.career.staff).every((e) => !e.task) }; });
  expect(p_res.idle && p_res.dirt === 0 && p_res.dirt0 === 0 && p_res.oil === 1 && !p_res.td && p_res.defects <= 1, 'Aufträge erledigt: Twingo sauber, BMW verkaufsfertig – repariert, gewartet, gewaschen, Probefahrt offen (übrige Mängel: ' + p_res.defects + ' – ein Lehrling darf einen übersehen)');
  await p.getByTestId('fire-' + p_e2.id).click(); await p.getByTestId('fire-' + p_e2.id).click(); await p.waitForTimeout(200);
  expect(Object.keys(await G(() => window.__gk.getState().career.staff)).length === 1, 'Mitarbeiter entlassen');
  await p.screenshot({ path: S + '/personal.png' });
  await G(() => { const g = window.__gk; g.getState().fireStaff(Object.keys(g.getState().career.staff)[0]); g.getState().setPanel(null); });

  // Speichern und Laden: alles bleibt
  const before = await G(() => { const s = window.__gk.getState(); return JSON.stringify({ m: s.money, a: s.achieved, c: s.career, u: s.upgrades, cars: s.cars.map((c) => c && c.uid), dyno: s.cars[11] && s.cars[11].dyno, meet: s.meet && s.meet.result && s.meet.result.place }); });
  await p.reload(); await p.waitForTimeout(3000);
  const after = await G(() => { const s = window.__gk.getState(); return JSON.stringify({ m: s.money, a: s.achieved, c: s.career, u: s.upgrades, cars: s.cars.map((c) => c && c.uid), dyno: s.cars[11] && s.cars[11].dyno, meet: s.meet && s.meet.result && s.meet.result.place }); });
  expect(before === after, 'Nach Neuladen identisch: Geld, Erfolge, Karriere, Standorte, Autos, Prüfstandsprotokoll, Treffen-Ergebnis');
  console.log('errors:', errs.slice(0, 8)); console.log(fails ? 'FEHLER: ' + fails : 'ALLES OK');
  await b.close();
})();
