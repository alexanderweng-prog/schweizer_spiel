// Fenster «Konkurrenten» (Taste O): je Konkurrent Farbe, Karte, Inseln, Bewohner, höchste Stufe, Ansehen.
// Inseln, die der Spieler noch nicht entdeckt hat, erscheinen als «unbekannte Insel».
import { islandsOf, reputationText } from '../core/rivals.js';
import { mapById } from '../core/world.js';

const highestTier = (game, rival) => {
  const ranks = rival.buildings.filter((b) => b.tier).map((b) => game.data.tiers.findIndex((t) => t.id === b.tier));
  return ranks.length ? game.data.tiers[Math.max(...ranks)].name : '–';
};

export function rivalsInfo(game) {
  const rows = (game.rivals || []).map((rival) => {
    const islands = islandsOf(rival);
    const known = islands.filter((t) => game.discovered.includes(t.id)).map((t) => t.name);
    const unknown = islands.length - known.length;
    const names = [...known, ...(unknown ? [`${unknown} unbekannte`] : [])].join(', ');
    const residents = rival.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);
    const map = mapById(game.world, rival.map)?.name || rival.map;
    return (
      `<tr><td><i class="swatch" style="background:${rival.color}"></i><b>${rival.name}</b><div>${map} · ${game.data.eraById[rival.era].name}</div></td>` +
      `<td>${names}</td><td class="n">${residents}</td><td>${highestTier(game, rival)}</td>` +
      `<td>${reputationText(game, rival)}<div>${Math.round(rival.reputation)} / 100</div></td></tr>`
    );
  });
  return (
    '<h3>Konkurrenten <button class="small" data-rivals-close>×</button></h3>' +
    '<p>Sie bauen, handeln und besiedeln nach denselben Regeln wie du. An ihrem Hafen kann ein Schiff kaufen und verkaufen; ' +
    'die Preise richten sich nach ihrem Vorrat und dem Ansehen.</p>' +
    `<table class="overview"><tr><th>Name</th><th>Inseln</th><th>Bewohner</th><th>Höchste Stufe</th><th>Ansehen</th></tr>${rows.join('')}</table>`
  );
}
