// Fenster «Konkurrenten» (Taste O): je Konkurrent Farbe, Karte, Inseln, Bewohner, höchste Stufe, Ansehen.
// Inseln, die der Spieler noch nicht entdeckt hat, erscheinen als «unbekannte Insel».
import { islandsOf, reputationText, rivalById } from '../core/rivals.js';
import { isHostile, treatyOf, treatyStatus } from '../core/treaty.js';
import { atWar, peaceStatus, warStatus } from '../core/war.js';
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
      `<td>${reputationText(game, rival)}<div>${Math.round(rival.reputation)} / 100</div></td><td>${treatyCell(game, rival)}</td></tr>`
    );
  });
  return (
    '<h3>Konkurrenten <button class="small" data-rivals-close>×</button></h3>' +
    '<p>Sie bauen, handeln und besiedeln nach denselben Regeln wie du. An ihrem Hafen kann ein Schiff kaufen und verkaufen; ' +
    'die Preise richten sich nach ihrem Vorrat und dem Ansehen.</p>' +
    `<table class="overview"><tr><th>Name</th><th>Inseln</th><th>Bewohner</th><th>Höchste Stufe</th><th>Ansehen</th><th>Vertrag</th></tr>${rows.join('')}</table>` +
    treatyHelp(game) +
    details(game, focus)
  );
}

// Vertrag: Stand und Knöpfe (grau mit Grund, wenn es noch nicht geht).
function treatyCell(game, rival) {
  if (!game.data.rivals.treaties) return '–';
  if (atWar(rival)) {
    const p = peaceStatus(game, rival);
    const by = rival.war.by === 'rival' ? 'von ihm erklärt' : 'von dir erklärt';
    let html = `<div class="war"><b>Krieg</b> (${by}, seit ${Math.floor((game.time - rival.war.since) / 60)} min)</div>`;
    html += `<button class="small" data-rivals-peace="${rival.id}"${p.ok ? '' : ` disabled title="${p.reason}"`}>Frieden (${p.cost} Münzen)</button>`;
    if (!p.ok) html += `<div class="hint">${p.reason}</div>`;
    return html;
  }
  const t = treatyOf(rival);
  const state = t === 'alliance' ? 'Bündnis' : t === 'trade' ? 'Handelsvertrag' : isHostile(game, rival) ? 'Feindschaft' : 'kein Vertrag';
  const next = t === 'alliance' ? null : t === 'trade' ? 'alliance' : 'trade';
  let html = `<div>${state}</div>`;
  if (next) {
    const s = treatyStatus(game, rival, next);
    const label = `${next === 'trade' ? 'Handelsvertrag' : 'Bündnis'} (${s.cost} Münzen)`;
    html += `<button class="small" data-rivals-treaty="${rival.id}:${next}"${s.ok ? '' : ` disabled title="${s.reason}"`}>${label}</button>`;
    if (!s.ok) html += `<div class="hint">${s.reason}</div>`;
  }
  if (t) html += ` <button class="small" data-rivals-cancel="${rival.id}">kündigen</button>`;
  if (game.data.rivals.war) {
    const w = warStatus(game, rival);
    html += ` <button class="small danger" data-rivals-war="${rival.id}"${w.ok ? '' : ` disabled title="${w.reason}"`}>Krieg erklären</button>`;
    if (!w.ok) html += `<div class="hint">${w.reason}</div>`;
  }
  return html;
}

function treatyHelp(game) {
  const r = game.data.rivals.treaties;
  if (!r) return '';
  return `<p>Handelsvertrag ab Ansehen ${r.trade.minReputation}: ${Math.round(r.trade.priceBonus * 100)} % bessere Preise, Handel auch bei tiefem Ansehen. ` +
    `Bündnis ab ${r.alliance.minReputation}: Ihre Kriegsschiffe schützen auch deine Schiffe. Ohne Vertrag und unter ${r.hostileBelow} Ansehen herrscht Feindschaft.</p>` +
    warHelp(game);
}

function warHelp(game) {
  const w = game.data.rivals.war;
  if (!w) return '';
  return `<p><b>Krieg:</b> Erklärst du ihn, enden alle Verträge und das Ansehen sinkt um ${w.declarePenalty}. Hält die Feindschaft ${Math.round(w.declareAfter / 60)} min an, erklärt er ihn dir. ` +
    `Im Krieg gibt es keinen Handel; Kriegsschiffe und Küstengeschütze beider Seiten schiessen auf die Schiffe der anderen. Frieden kostet ${w.peaceCost} Münzen, frühestens nach ${Math.round(w.minDuration / 60)} min; danach ${Math.round(w.truce / 60)} min Waffenruhe.</p>`;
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
