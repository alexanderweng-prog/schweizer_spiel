// Simulationsschleife ohne Grafik: feste Schritte nach der echten Zeit, Tempo, Pause, Befehle.
// Läuft im Web Worker (src/sim/worker.js) oder, falls der nicht startet, im Hauptthread (src/sim/host.js).
import { simulate } from '../core/economy.js';
import { runCommand } from '../core/commands.js';
import { emptyReports, mergeReports } from '../core/snapshot.js';

export const STEP = 0.25; // Sekunden Spielzeit pro Simulationsschritt
const MAX_ELAPSED = 0.25; // nach einer langen Pause nicht alles auf einmal nachholen

export function createRunner() {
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
      const elapsed = last == null ? 0 : Math.min(MAX_ELAPSED, (now - last) / 1000);
      last = now;
      // Letzte Insel verloren (src/core/conquest.js): Spiel hält an.
      if (!paused && !game.lost) pending += elapsed * speed;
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
