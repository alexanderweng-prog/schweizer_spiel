// Verträge mit Konkurrenten (Wunsch Nutzer): ohne Vertrag → Handelsvertrag → Bündnis; tiefes Ansehen ohne Vertrag
// heisst Feindschaft. Werte in `treaties` (data/rivals.json). Zustand: `rival.treaty` = null | 'trade' | 'alliance'.
// - Handelsvertrag (ab Ansehen `trade.minReputation`, kostet `trade.cost`): bessere Preise am Hafen (`priceBonus`),
//   Handel auch bei tiefem Ansehen (keine Feindschaft); er endet erst, wenn das Ansehen unter `cancelBelow` fällt.
// - Bündnis (ab `alliance.minReputation`, kostet `alliance.cost`, setzt den Handelsvertrag voraus): dazu schützen
//   ihre Kriegsschiffe auch deine Schiffe. Fällt das Ansehen unter `alliance.keepAbove`, bleibt nur der Handelsvertrag.
// - Feindschaft (ohne Vertrag, Ansehen unter `hostileBelow`): kein Handel; bei der Besiedlung bevorzugt er Inseln,
//   die du kennst.
import { rulesOf } from './rivals.js';

const rules = (game) => rulesOf(game).treaties;

export const treatyOf = (rival) => rival.treaty || null;
// Im Krieg (src/core/war.js) ist er immer feindlich.
export const isHostile = (game, rival) => !!rival.war || (!!rules(game) && !treatyOf(rival) && rival.reputation < rules(game).hostileBelow);
export const isAllied = (rival) => treatyOf(rival) === 'alliance';

// Kann der Spieler den Vertrag `kind` jetzt schliessen? { ok, reason, cost }.
export function treatyStatus(game, rival, kind) {
  const r = rules(game)?.[kind];
  if (!r) return { ok: false, reason: 'Unbekannter Vertrag' };
  if (kind === 'trade' && treatyOf(rival)) return { ok: false, reason: 'Vertrag besteht schon' };
  if (kind === 'alliance' && treatyOf(rival) !== 'trade') return { ok: false, reason: isAllied(rival) ? 'Bündnis besteht schon' : 'Braucht zuerst einen Handelsvertrag', cost: r.cost };
  if (rival.reputation < r.minReputation) return { ok: false, reason: `Braucht Ansehen ${r.minReputation}`, cost: r.cost };
  if (game.coins < r.cost) return { ok: false, reason: `Braucht ${r.cost} Münzen`, cost: r.cost };
  return { ok: true, cost: r.cost };
}

export function signTreaty(game, rival, kind) {
  const status = treatyStatus(game, rival, kind);
  if (!status.ok) return status;
  game.coins -= status.cost;
  rival.coins += status.cost;
  rival.treaty = kind;
  return { ok: true };
}

// Der Spieler kündigt: ein Bündnis wird zum Handelsvertrag, ein Handelsvertrag endet. Kostet Ansehen.
export function cancelTreaty(game, rival) {
  if (!treatyOf(rival)) return { ok: false, reason: 'Kein Vertrag' };
  rival.treaty = isAllied(rival) ? 'trade' : null;
  rival.reputation = Math.max(0, rival.reputation - rules(game).cancelPenalty);
  return { ok: true };
}

// Verträge, die das Ansehen nicht mehr tragen, enden; Beginn und Ende der Feindschaft werden gemeldet.
export function updateTreaty(game, rival) {
  const r = rules(game);
  if (!r) return [];
  const news = [];
  if (isAllied(rival) && rival.reputation < r.alliance.keepAbove) {
    rival.treaty = 'trade';
    news.push({ kind: 'treatyEnded', rival, treaty: 'alliance' });
  }
  if (treatyOf(rival) === 'trade' && rival.reputation < r.trade.cancelBelow) {
    rival.treaty = null;
    news.push({ kind: 'treatyEnded', rival, treaty: 'trade' });
  }
  const hostile = isHostile(game, rival);
  if (hostile !== !!rival.ai.hostile) {
    rival.ai.hostile = hostile;
    // Beginn eines Kriegs meldet src/core/war.js bzw. die Oberfläche, nicht als Feindschaft.
    if (!(hostile && rival.war)) news.push({ kind: hostile ? 'hostile' : 'peace', rival });
  }
  return news;
}

// Preisvorteil am Hafen (Anteil): Handelsvertrag und Bündnis.
export const treatyBonus = (game, rival) => (treatyOf(rival) ? rules(game)?.trade.priceBonus || 0 : 0);
