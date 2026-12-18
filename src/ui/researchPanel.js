// Forschungsfenster: alle Forschungen mit Zustand, Kosten und Freischaltungen.
import { researchStatus } from '../core/progress.js';

const STATE_CLASS = { done: 'good', ready: '', available: '', locked: 'hint' };

export function researchInfo(game) {
  const { data } = game;
  const era = data.eraById[game.era];
  const rows = data.research.map((r) => {
    const status = researchStatus(game, r);
    const unlocks = [...data.buildings, ...data.transports].filter((b) => b.unlock?.research === r.id).map((b) => b.name);
    if (r.advanceEra) unlocks.push(`Zeitalter ${data.eraById[r.advanceEra].name}`);
    const action =
      status.state === 'done'
        ? '<span class="good">erforscht</span>'
        : `<button data-research="${r.id}" ${status.state === 'ready' ? '' : 'disabled'}>Erforschen (${r.points} P.)</button>` +
          (status.reason ? ` <span class="hint">${status.reason}</span>` : '');
    return `<li class="${STATE_CLASS[status.state]}"><b>${r.name}</b><br><small>${unlocks.join(', ')}</small><br>${action}</li>`;
  });
  return (
    `<h3>Forschung</h3><p>Zeitalter: <b>${era.name}</b> · Forschungspunkte: <b>${Math.floor(game.researchPoints)}</b></p>` +
    `<p class="hint">Punkte entstehen in Schreibstuben (aus Holz).</p>` +
    `<ul class="research">${rows.join('')}</ul>` +
    '<button data-research-close>Schliessen</button>'
  );
}
