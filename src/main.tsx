import { defOf, defsOf } from './game/data/components';
import { raceForDay } from './game/races';
import { performance } from './game/performance';
import * as motor from './game/motor';
import { beneath, blockersOf } from './game/repair';
import { SLOTS } from './game/data/workshop';
import { CAR_MODELS } from './game/data/cars';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline-Fähigkeit: Service Worker nur im fertigen Build registrieren.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js'));
}

// iOS: Doppeltipp-Zoom und Pinch-Zoom der Seite unterbinden (Zoom gehört der 3D-Kamera).
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// Für automatisierte Tests und Fehlersuche.
import { dayClock, useGame } from './game/store';
import { soundProfile } from './game/diagnosis';
(window as any).__gk = useGame;
import { player, place, REAR_BAY, stationActions, travel, useFocus, workPose } from './three/player';
import { BODY_SPECS } from './three/carGeometry';
import { REAR_ENGINE } from './game/data/cars';
(window as any).__gkPlayer = player;
import { engineAudio } from './game/audio';
(window as any).__gkAudio = engineAudio;
import { createCar } from './game/market';
import { movePlayer } from './three/player';
(window as any).__gkLib = { raceForDay, soundProfile, createCar, movePlayer, travel, motor, defsOf, defOf, perf: performance, blockersOf, slots: SLOTS, models: CAR_MODELS, stations: stationActions, place, focus: useFocus, dayClock, workPose, REAR_BAY, BODY_SPECS, REAR_ENGINE, beneath };

import { leaveCoopRace } from './net/coopRace';
// Für Tests: Koop-Rennen verlassen (wie „Zur Werkstatt“ im Ergebnisfenster)
(window as any).__gkCoopRace = { leave: leaveCoopRace };
import { candidatesFor } from './game/staff';
(window as any).__gkLib.staffCandidates = candidatesFor;
