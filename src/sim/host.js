// Verbindung der Oberfläche zur Simulation. Normalerweise läuft sie in einem Web Worker (src/sim/worker.js):
// Die Oberfläche bekommt nach jedem Schritt ein Abbild des Zustands und schickt Befehle (src/core/commands.js).
// Startet kein Worker (alter Browser, gesperrte Umgebung) oder steht `?worker=0` in der Adresse, läuft dieselbe
// Schleife im Hauptthread; dann ist das Spiel der Oberfläche das Spiel selbst.
import { applySnapshot, decodeReports } from '../core/snapshot.js';
import { createRunner } from './runner.js';

const READY_TIMEOUT_MS = 8000;

// onState(game, reports): neuer Zustand mit den Meldungen seit dem letzten; onError(text): Fehler in der Simulation.
export async function createHost(raw, { onState, onError, local = false }) {
  if (!local && typeof Worker !== 'undefined') {
    try {
      return await workerHost(raw, onState, onError);
    } catch (error) {
      console.warn('Simulation läuft im Hauptthread, der Web Worker startet nicht:', error);
    }
  }
  return localHost(onState);
}

function workerHost(raw, onState, onError) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    let ready = false;
    let gen = 0;
    let base = null; // Spiel der Oberfläche: Welt und Daten für die Abbilder
    let nextId = 0;
    const pending = new Map();
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error('Der Worker antwortet nicht'));
    }, READY_TIMEOUT_MS);
    worker.onerror = (event) => {
      event.preventDefault?.();
      if (ready) return onError(event.message || 'Fehler im Worker');
      clearTimeout(timer);
      worker.terminate();
      reject(new Error(event.message || 'Worker-Skript nicht ladbar'));
    };
    const host = {
      mode: 'worker',
      start(game, init) {
        gen += 1;
        base = game;
        worker.postMessage({ type: 'start', gen, init });
      },
      command(name, args = {}) {
        const id = ++nextId;
        return new Promise((done) => {
          pending.set(id, done);
          worker.postMessage({ type: 'cmd', gen, id, name, args });
        });
      },
      setSpeed(speed, paused) {
        worker.postMessage({ type: 'speed', speed, paused });
      },
      tick() {},
    };
    worker.onmessage = ({ data: msg }) => {
      if (msg.type === 'ready') {
        ready = true;
        clearTimeout(timer);
        resolve(host);
      } else if (msg.type === 'state') {
        try {
          if (msg.gen === gen && base) {
            const game = applySnapshot(base, msg.snap);
            onState(game, decodeReports(msg.reports, game));
          }
        } finally {
          worker.postMessage({ type: 'ack', gen: msg.gen });
        }
      } else if (msg.type === 'result') {
        pending.get(msg.id)?.(msg.result);
        pending.delete(msg.id);
      } else if (msg.type === 'error') {
        console.error('Fehler in der Simulation:', msg.message, msg.stack);
        onError(msg.message);
      }
    };
    worker.postMessage({ type: 'init', raw });
  });
}

function localHost(onState) {
  const runner = createRunner();
  return {
    mode: 'local',
    start(game) {
      runner.use(game);
    },
    command(name, args = {}) {
      return Promise.resolve(runner.command(name, args));
    },
    setSpeed(speed, paused) {
      runner.setSpeed(speed, paused);
    },
    tick(now) {
      runner.tick(now);
      if (runner.changed) onState(runner.game, runner.take());
    },
  };
}
