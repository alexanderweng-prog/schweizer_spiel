// Web Worker: Die Simulation läuft hier, getrennt von Darstellung und Eingabe; so ruckelt das Bild nicht,
// wenn ein Schritt (z. B. die Planung eines Konkurrenten) länger dauert. Nach Schritten und Befehlen geht ein
// Abbild des Zustands an die Oberfläche (src/core/snapshot.js); das nächste erst, wenn sie das letzte verarbeitet hat.
import { indexData } from '../core/data.js';
import { createGame } from '../core/game.js';
import { deserialize } from '../core/save.js';
import { encodeReports, takeSnapshot } from '../core/snapshot.js';
import { createRunner } from './runner.js';

const TICK_MS = 10;
const runner = createRunner({ maxElapsed: 1, maxBehind: 2 });
let data = null;
let gen = 0;
let waiting = false; // Abbild unterwegs, Oberfläche hat es noch nicht verarbeitet

function sendState() {
  const game = runner.game;
  if (!game || waiting || !runner.changed) return;
  waiting = true;
  self.postMessage({ type: 'state', gen, snap: takeSnapshot(game), reports: encodeReports(runner.take(), game.world) });
}

function fail(error) {
  self.postMessage({ type: 'error', message: error?.message || String(error), stack: error?.stack || '' });
}

self.onmessage = ({ data: msg }) => {
  try {
    if (msg.type === 'init') {
      data = indexData(msg.raw);
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'start') {
      gen = msg.gen;
      waiting = false;
      const { init } = msg;
      runner.use(init.kind === 'load' ? deserialize(init.save, data) : createGame(init.seed, data, init.difficulty));
      sendState();
    } else if (msg.type === 'speed') {
      runner.setSpeed(msg.speed, msg.paused);
    } else if (msg.type === 'ack') {
      if (msg.gen === gen) waiting = false;
      sendState();
    } else if (msg.type === 'cmd') {
      if (msg.gen !== gen) return self.postMessage({ type: 'result', id: msg.id, result: { ok: false, reason: 'Inzwischen läuft ein anderes Spiel' } });
      const result = runner.command(msg.name, msg.args);
      sendState();
      self.postMessage({ type: 'result', id: msg.id, result });
    }
  } catch (error) {
    if (msg.type === 'cmd') self.postMessage({ type: 'result', id: msg.id, result: { ok: false, reason: `Fehler: ${error.message}` } });
    fail(error);
  }
};

setInterval(() => {
  try {
    runner.tick(performance.now());
    sendState();
  } catch (error) {
    fail(error);
  }
}, TICK_MS);
