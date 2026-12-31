// Krieg zwischen Spieler und Konkurrenten (Entscheide Nutzer 31.12.2026; Schritt 1 von 3: Kriegszustand und Seekrieg).
// Werte in `war` (data/rivals.json). Zustand am Konkurrenten: `rival.war` = null | { since, by: 'player' | 'rival' }.
// - Der Spieler erklärt den Krieg im Fenster «Konkurrenten» (Verträge enden, Ansehen sinkt um `declarePenalty`).
// - Ein Konkurrent erklärt ihn, wenn die Feindschaft (src/core/treaty.js) `declareAfter` s anhält und keine
//   Waffenruhe gilt.
// - Frieden kauft der Spieler frühestens nach `minDuration` s für `peaceCost` Münzen; danach gilt `truce` s Waffenruhe.
// - Im Krieg: kein Handel; Kriegsschiffe und Küstengeschütze beider Seiten schiessen auf die Schiffe der anderen
//   (src/core/combat.js), Kriegsschiffe des Spielers lassen sich per Rechtsklick auf feindliche Schiffe hetzen.
// Später: Angriff auf Häfen und Küstengebäude (Schritt 2), Kaserne, Soldaten, Landung und Eroberung (Schritt 3).
import { onSeaMap } from './transport.js';

const rules = (game) => game.data.rivals?.war;

export const atWar = (rival) => !!rival?.war;
export const rivalsAtWar = (game) => (game.rivals || []).filter(atWar);

// Gegner der Spielerschiffe: Piraten und die Schiffe der Konkurrenten im Krieg.
export const enemyShips = (game) => [...game.pirates, ...rivalsAtWar(game).flatMap((r) => r.transports)];

// Gegner der Schiffe eines Konkurrenten: Piraten und, im Krieg, die Schiffe des Spielers auf der Seekarte.
export const enemiesOfRival = (game, rival) => (atWar(rival) ? [...game.pirates, ...onSeaMap(game)] : game.pirates);

export const enemyById = (game, id) => (id == null ? null : enemyShips(game).find((s) => s.id === id) || null);

// Besitzer eines feindlichen Schiffs (Konkurrent) oder null für Piraten.
export const enemyOwner = (game, ship) => rivalsAtWar(game).find((r) => r.transports.includes(ship)) || null;

export function warStatus(game, rival) {
  if (!rules(game)) return { ok: false, reason: 'Kein Krieg in diesem Spiel' };
  if (atWar(rival)) return { ok: false, reason: 'Krieg läuft schon' };
  if (game.time < (rival.truceUntil || 0)) return { ok: false, reason: `Waffenruhe noch ${Math.ceil((rival.truceUntil - game.time) / 60)} min` };
  return { ok: true };
}

function startWar(game, rival, by) {
  rival.war = { since: game.time, by };
  rival.treaty = null;
  rival.ai.hostileSince = null;
}

// Der Spieler erklärt den Krieg.
export function declareWar(game, rival) {
  const status = warStatus(game, rival);
  if (!status.ok) return status;
  startWar(game, rival, 'player');
  rival.reputation = Math.max(0, rival.reputation - rules(game).declarePenalty);
  return { ok: true };
}

export function peaceStatus(game, rival) {
  const r = rules(game);
  if (!atWar(rival)) return { ok: false, reason: 'Kein Krieg' };
  const left = rival.war.since + r.minDuration - game.time;
  if (left > 0) return { ok: false, reason: `Frieden frühestens in ${Math.ceil(left / 60)} min`, cost: r.peaceCost };
  if (game.coins < r.peaceCost) return { ok: false, reason: `Braucht ${r.peaceCost} Münzen`, cost: r.peaceCost };
  return { ok: true, cost: r.peaceCost };
}

// Der Spieler kauft Frieden: Münzen an den Konkurrenten, Ansehen auf `peaceReputation`, danach Waffenruhe.
export function makePeace(game, rival) {
  const status = peaceStatus(game, rival);
  if (!status.ok) return status;
  const r = rules(game);
  game.coins -= status.cost;
  rival.coins += status.cost;
  rival.war = null;
  rival.reputation = Math.max(rival.reputation, r.peaceReputation);
  rival.truceUntil = game.time + r.truce;
  return { ok: true };
}

// Je Konkurrentenschritt: Hält die Feindschaft lange genug an, erklärt er den Krieg. Gibt Meldungen zurück.
export function updateWar(game, rival, hostile) {
  const r = rules(game);
  if (!r || atWar(rival)) return [];
  if (!hostile || game.time < (rival.truceUntil || 0)) {
    rival.ai.hostileSince = null;
    return [];
  }
  rival.ai.hostileSince ??= game.time;
  if (game.time - rival.ai.hostileSince < r.declareAfter) return [];
  startWar(game, rival, 'rival');
  return [{ kind: 'warDeclared', rival }];
}
