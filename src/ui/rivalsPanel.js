// Fenster «Konkurrenten» (Taste O): je Konkurrent Farbe, Karte, Inseln, Bewohner, höchste Stufe, Ansehen.
// Inseln, die der Spieler noch nicht entdeckt hat, erscheinen als «unbekannte Insel».
import { islandsOf, reputationText, rivalById } from '../core/rivals.js';
import { STATUS_TEXT } from './hud.js';
import { mapById } from '../core/world.js';

const highestTier = (game, rival) => {
  const ranks = rival.buildings.filter((b) => b.tier).map((b) => game.data.tiers.findIndex((t) => t.id === b.tier));
  return ranks.length ? game.data.tiers[Math.max(...ranks)].name : '–';
};

export function rivalsInfo(game, focus = null) {
  const rows = (game.rivals || []).map((rival) => {
    const islands = islandsOf(rival);
    const known = islands.filter((t) => game.discovered.includes(t.id)).map((t) => t.name);
    const unknown = islands.length - known.length;
    const names = [...known, ...(unknown ? [`${unknown} unbekannte`] : [])].join(', ');
    const residents = rival.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);
    const map = mapById(game.world, rival.map)?.name || rival.map;
    const show = known.length ? ` <button class="small" data-rivals-show="${rival.id}">zeigen</button>` : '';
    return (
      `<tr><td><i class="swatch" style="background:${rival.color}"></i><b>${rival.name}</b><div>${map} · ${game.data.eraById[rival.era].name}</div></td>` +
      `<td>${names}${show}</td><td class="n">${residents}</td><td>${highestTier(game, rival)}</td>` +
      `<td>${reputationText(game, rival)}<div>${Math.round(rival.reputation)} / 100</div></td></tr>`
    );
  });
  return (
    '<h3>Konkurrenten <button class="small" data-rivals-close>×</button></h3>' +
    '<p>Sie bauen, handeln und besiedeln nach denselben Regeln wie du. An ihrem Hafen kann ein Schiff kaufen und verkaufen; ' +
    'die Preise richten sich nach ihrem Vorrat und dem Ansehen.</p>' +
    `<table class="overview"><tr><th>Name</th><th>Inseln</th><th>Bewohner</th><th>Höchste Stufe</th><th>Ansehen</th></tr>${rows.join('')}</table>` +
    details(game, focus)
  );
}

const goodsText = (game, goods) =>
  Object.entries(goods || {}).filter(([, n]) => n >= 1).map(([g, n]) => `${Math.floor(n)} ${game.data.goodById[g].name}`).join(', ');

// Angeklicktes Gebäude eines Konkurrenten und seine Schiffe (nur ansehen).
function details(game, focus) {
  const rival = focus && rivalById(game, focus.rivalId);
  if (!rival) return '';
  const b = rival.buildings.find((x) => x.id === focus.buildingId);
  let html = `<h4><i class="swatch" style="background:${rival.color}"></i>${rival.name}</h4>`;
  if (b) {
    const type = game.data.buildingById[b.type];
    const island = game.world.territories.find((t) => t.id === b.territoryId)?.name;
    const what = b.tier
      ? `${game.data.tierById[b.tier].name}, ${b.residents} Bewohner`
      : b.site ? 'Baustelle' : type.harbor ? 'Ein Schiff in der Nähe kann hier handeln (auch auf einer Route)' : STATUS_TEXT[b.status] || 'Bereit';
    html += `<p><b>${type.name}</b> auf ${island}: ${what}</p>`;
  }
  const ships = rival.transports.map((s) =>
    s.guard
      ? `<li>Kriegsschiff ${s.name}: ${s.guard.targetId != null ? 'jagt einen Piraten' : 'bewacht den Hafen'}</li>`
      : `<li>${s.name}: ${goodsText(game, s.cargo) || (s.path.length ? 'leer unterwegs' : 'liegt im Hafen')}</li>`,
  );
  html += `<p>Schiffe:</p><ul>${ships.join('') || '<li>keine</li>'}</ul>`;
  return html;
}
