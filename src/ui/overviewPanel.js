// Fenster «Gebäude» (Taste B): Gebäude je Insel mit Anzahl, Effizienz und Problemen.
import { cartSummary, settledTerritories, territorySummary } from '../core/overview.js';
import { isMoving } from '../core/transport.js';
import { esc } from './routePanel.js';
import { ferryPartners } from '../core/workforce.js';

const ferryNote = (game, territoryId) => {
  const partners = ferryPartners(game, territoryId);
  return partners.length ? `<p class="hint">Fährverbund mit ${partners.map((t) => t.name).join(', ')}: Arbeitskräfte gemeinsam</p>` : '';
};

const percent = (v) => `${Math.round(v * 100)} %`;
// Ab 90 % gilt ein Betrieb als gut ausgelastet, unter 50 % als schlecht (nur Anzeige).
const effClass = (v) => (v >= 0.9 ? 'good' : v >= 0.5 ? 'warn' : 'bad');

function effCell(row) {
  if (row.efficiency === null) return '<td class="n hint">–</td>';
  const v = row.efficiency;
  return (
    `<td class="n"><span class="effbar"><i class="${effClass(v)}" style="width:${Math.round(Math.min(1, v) * 100)}%"></i></span>` +
    ` <b class="${effClass(v)}">${percent(v)}</b></td>`
  );
}

function problemCell(row) {
  const items = row.problems
    .sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1))
    .map((p) => `<div class="${p.level}">${p.count}× ${p.text}</div>`);
  if (!items.length) return '<td><span class="good">✓</span></td>';
  const ids = row.problemBuildings.map((b) => b.id);
  const title = ids.length > 1 ? `Nächstes von ${ids.length} Gebäuden anzeigen (schwere Probleme zuerst)` : 'Gebäude anzeigen';
  const show = `<button class="small" data-overview-show="${ids.join(',')}" title="${title}">zeigen${ids.length > 1 ? ` (${ids.length})` : ''}</button>`;
  return `<td>${items.join('')}${show}</td>`;
}

// Karren der Insel und alle Schiffe (Schiffe gehören zu keiner Insel).
function transportHtml(game, territoryId) {
  const carts = cartSummary(game, territoryId);
  const cartLine = carts.total
    ? `<p>Karren: <b>${carts.total}</b>, davon ${carts.busy} unterwegs${carts.busy === carts.total ? ' <span class="warn">(alle beschäftigt: Lager ausbauen oder weiteres Lager bauen)</span>' : ''}</p>`
    : '';
  const ships = game.transports.map((t) => {
    const route = t.routeId != null && game.routes.find((r) => r.id === t.routeId);
    const where = t.voyage ? 'auf Reise' : t.away ? 'ausserhalb der Seekarte' : isMoving(t) ? 'fährt' : 'liegt still';
    return `<tr><td>${esc(t.name)}</td><td>${game.data.transportById[t.type].name}</td><td>${route ? `Route «${esc(route.name)}»` : 'frei'}</td><td>${where}</td></tr>`;
  });
  return `<h4>Karren und Schiffe</h4>${cartLine}` + (ships.length ? `<table class="overview">${ships.join('')}</table>` : '<p class="hint">Keine Schiffe.</p>');
}

export function overviewInfo(game, territoryId) {
  const data = game.data;
  const settled = settledTerritories(game);
  const current = settled.find((t) => t.id === territoryId) || settled[0];
  if (!current) return '';
  const tabs = settled
    .map((t) => `<button class="small${t.id === current.id ? ' active' : ''}" data-overview-territory="${t.id}">${t.name}</button>`)
    .join('');
  const { buildings, houses, workforce } = territorySummary(game, current.id);
  const bad = buildings.reduce((n, r) => n + r.problems.filter((p) => p.level === 'bad').reduce((s, p) => s + p.count, 0), 0);
  const rows = buildings.map((row) => {
    const extra = [row.sites && `${row.sites} im Bau`, row.paused && `${row.paused} still`].filter(Boolean).join(', ');
    return (
      `<tr><td>${data.buildingById[row.type].name}</td>` +
      `<td class="n"><b>${row.count}</b>${extra ? `<br><small class="hint">${extra}</small>` : ''}</td>` +
      `${effCell(row)}${problemCell(row)}</tr>`
    );
  });
  const houseRows = houses.map(
    (h) => `<tr><td>${data.tierById[h.tier].name}</td><td class="n"><b>${h.count}</b> Häuser</td><td class="n">${h.residents}/${h.maxResidents} Bewohner</td></tr>`,
  );
  const staff = data.tiers
    .filter((t) => workforce[t.id]?.needed)
    .map((t) => {
      const { available, needed } = workforce[t.id];
      return `<tr><td>${t.name}</td><td class="n ${available < needed ? 'bad' : 'good'}"><b>${available}</b>/${needed}</td></tr>`;
    });
  return (
    `<h3>Gebäude: ${current.name}</h3>` +
    (settled.length > 1 ? `<div class="tabs">${tabs}</div>` : '') +
    (bad ? `<p class="alert bad"><b>${bad} Gebäude mit schwerem Problem</b></p>` : '<p class="good">Keine schweren Probleme.</p>') +
    '<p class="hint">Effizienz: Rohstoffe in Reichweite × Arbeitstempo der Betriebe in Betrieb (stehende zählen 0 %).</p>' +
    `<table class="overview"><tr><th>Gebäude</th><th>Anzahl</th><th>Effizienz</th><th>Probleme</th></tr>${rows.join('')}</table>` +
    (houseRows.length ? `<h4>Wohnhäuser</h4><table class="overview">${houseRows.join('')}</table>` : '') +
    transportHtml(game, current.id) +
    (staff.length ? `<h4>Arbeitskräfte (vorhanden/benötigt)</h4>${ferryNote(game, current.id)}<table class="overview">${staff.join('')}</table>` : '') +
    '<button data-overview-close>Schliessen</button>'
  );
}
