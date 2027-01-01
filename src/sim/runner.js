// Simulationsschleife ohne Grafik: feste Schritte nach der echten Zeit, Tempo, Pause, Befehle.
// Läuft im Web Worker (src/sim/worker.js) oder, falls der nicht startet, im Hauptthread (src/sim/host.js).
import { simulate } from '../core/economy.js';
import { runCommand } from '../core/commands.js';
import { emptyReports, mergeReports } from '../core/snapshot.js';

export const STEP = 0.25; // Sekunden Spielzeit pro Simulationsschritt
// Nach einer langen Pause nicht alles auf einmal nachholen. Im Hauptthread höchstens 0,25 s (sonst steht das Bild);
// im Worker 1 s: Dort dauert ein Schritt mit Planung der Konkurrenten bei grossen Spielständen 0,3–0,5 s, mit 0,25 s
// ging diese Zeit jedes Mal verloren (Spiel lief mit etwa 0,7× statt 1×, Spielstand des Nutzers 1.1.2027).
// Kommt die Rechnung gar nicht nach, bleibt höchstens `maxBehind` s Spielzeit offen (kein Stau ohne Ende).
export function createRunner({ maxElapsed = 0.25, maxBehind = 0 } = {}) {
  let game = null;
  let speed = 1;
  let paused = false;
  let pending = 0;
  let last = null;
  let reports = emptyReports();
  let changed = false;
  return {
    get game() {
      return game;
    },
    get changed() {
      return changed;
    },
    use(next) {
      game = next;
      pending = 0;
      last = null;
      reports = emptyReports();
      changed = true;
    },
    setSpeed(nextSpeed, nextPaused) {
      speed = nextSpeed;
      paused = nextPaused;
    },
    command(name, args) {
      if (!game) return { ok: false, reason: 'Kein Spiel' };
      changed = true;
      return runCommand(game, name, args);
    },
    // Rechnet die fälligen Schritte; `now` in Millisekunden.
    tick(now) {
      if (!game) return;
      const elapsed = last == null ? 0 : Math.min(maxElapsed, (now - last) / 1000);
      last = now;
      // Letzte Insel verloren (src/core/conquest.js): Spiel hält an.
      if (!paused && !game.lost) pending = Math.min(pending + elapsed * speed, Math.max(maxBehind, speed * maxElapsed) + STEP);
      while (pending >= STEP) {
        mergeReports(reports, simulate(game, STEP));
        pending -= STEP;
        changed = true;
        if (game.lost) {
          pending = 0;
          break;
        }
      }
    },
    // Meldungen seit dem letzten Abholen.
    take() {
      const result = reports;
      reports = emptyReports();
      changed = false;
      return result;
    },
  };
}
