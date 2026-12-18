// Fenster «Statistik» (Taste L): Verlauf von Waren, Bevölkerung und Münzen, Gebäude je Insel, als Diagramme.
// view: { tab, territoryId, goods } aus main.js (ui.stats).
import { coinSeries, goodsSeen, residentsByTier, sampleTimes, stockSeries, tierSeries } from '../core/stats.js';
import { settledTerritories, territorySummary } from '../core/overview.js';
import { trendOf } from '../core/trend.js';
import { isIdle, moneyFlow } from '../core/money.js';
import { DOWN, SERIES, UP, barChart, compact, decimal, lineChart, statTile } from './charts.js';

const TABS = [
  ['goods', 'Waren'],
  ['buildings', 'Gebäude'],
  ['people', 'Bevölkerung'],
  ['money', 'Münzen'],
];
const MAX_GOODS = 3; // höchstens drei Linien, sonst wird das Diagramm unlesbar

const tabButtons = (items, active, attr) =>
  `<div class="tabs">${items.map(([id, name]) => `<button class="small${id === active ? ' active' : ''}" ${attr}="${id}">${name}</button>`).join('')}</div>`;

// Gewählte Waren; ohne Auswahl die drei grössten Vorräte.
export function chosenGoods(game, territoryId, wanted) {
  const seen = goodsSeen(game, territoryId);
  const kept = (wanted || []).filter((id) => seen.includes(id));
  if (kept.length) return kept.slice(0, MAX_GOODS);
  const stock = game.stock[territoryId];
  return [...seen].sort((a, b) => stock[b] - stock[a]).slice(0, MAX_GOODS);
}

function goodsTab(game, territoryId, view) {
  const data = game.data;
  const name = (id) => data.goodById[id].name;
  const times = sampleTimes(game);
  const chosen = chosenGoods(game, territoryId, view.goods);
  const series = chosen.map((id, i) => ({ name: name(id), color: SERIES[i], values: stockSeries(game, territoryId, id) }));
  const chips = chosen.map((id) => `<button class="small" data-stats-remove="${id}" title="entfernen">${name(id)} ×</button>`).join('');
  const options = goodsSeen(game, territoryId).filter((id) => !chosen.includes(id)).map((id) => `<option value="${id}">${name(id)}</option>`);
  const picker = options.length && chosen.length < MAX_GOODS
    ? `<select class="stats-good">${options.join('')}</select> <button class="small" data-stats-add>Hinzufügen</button>`
    : '';
  const trend = Object.entries(trendOf(game, territoryId))
    .filter(([, v]) => Math.abs(v) >= 0.1)
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => {
      const text = `${v > 0 ? '+' : ''}${Math.abs(v) < 10 ? decimal(v) : Math.round(v)}/min`;
      return { label: name(id), value: v, text, tip: `${name(id)}: ${text} (${v > 0 ? 'Vorrat steigt' : 'Vorrat fällt'})` };
    });
  return (
    `<h4>Vorrat im Lager</h4><div class="chips">${chips} ${picker}</div>` +
    lineChart('stock', times, series) +
    '<h4>Veränderung pro Minute</h4><p class="hint">Gemessen über die letzte Minute. Blau rechts: Vorrat steigt. Rot links: Vorrat fällt.</p>' +
    barChart(trend, { diverging: true })
  );
}

function buildingsTab(game, territoryId) {
  const data = game.data;
  const { buildings } = territorySummary(game, territoryId);
  const counts = buildings
    .map((r) => ({ label: data.buildingById[r.type].name, value: r.count, text: String(r.count), tip: `${data.buildingById[r.type].name}: ${r.count} Gebäude${r.sites ? `, ${r.sites} im Bau` : ''}` }))
    .sort((a, b) => b.value - a.value);
  const efficiency = buildings
    .filter((r) => r.efficiency !== null)
    .map((r) => {
      const text = `${Math.round(r.efficiency * 100)} %`;
      return { label: data.buildingById[r.type].name, value: r.efficiency, text, tip: `${data.buildingById[r.type].name}: Effizienz ${text}` };
    })
    .sort((a, b) => a.value - b.value);
  return (
    `<h4>Anzahl Gebäude</h4>${barChart(counts)}` +
    '<h4>Effizienz der Betriebe</h4><p class="hint">Rohstoffe in Reichweite × Arbeitstempo; stehende Betriebe zählen 0 %. Die schwächsten stehen oben.</p>' +
    barChart(efficiency, { max: 1 })
  );
}

function peopleTab(game) {
  const data = game.data;
  const now = residentsByTier(game);
  const tiers = data.tiers.filter((t) => tierSeries(game, t.id).some((n) => n > 0) || now[t.id]);
  const total = Object.values(now).reduce((s, n) => s + n, 0);
  const tiles = [statTile('Einwohner', compact(total)), ...tiers.map((t) => statTile(t.name, compact(now[t.id] || 0)))].join('');
  const series = tiers.slice(0, SERIES.length).map((t, i) => ({ name: t.name, color: SERIES[i], values: tierSeries(game, t.id) }));
  return `<div class="tiles">${tiles}</div><h4>Bewohner je Stufe (alle Inseln)</h4>${lineChart('people', sampleTimes(game), series)}`;
}

function moneyTab(game) {
  const coins = coinSeries(game);
  const times = sampleTimes(game);
  // Veränderung über die letzten sechs Aufnahmen (eine Minute).
  const back = Math.max(0, coins.length - 7);
  const span = times.length > 1 ? times.at(-1) - times[back] : 0;
  const perMinute = span ? ((coins.at(-1) - coins[back]) * 60) / span : 0;
  const sign = perMinute >= 0 ? '+' : '';
  return (
    `<div class="tiles">${statTile('Münzen', compact(Math.floor(game.coins)))}${statTile('Letzte Minute', span >= 55 ? `${sign}${Math.round(perMinute)}/min` : '–', span >= 55 ? 'mit Baukosten und Handel' : 'noch keine Minute aufgezeichnet')}</div>` +
    `<h4>Münzen im Verlauf</h4>${lineChart('coins', times, [{ name: 'Münzen', color: SERIES[0], values: coins }])}` +
    flowSection(game)
  );
}

// Einnahmen je Stufe und Ausgaben je Gebäudetyp, jetzt, pro Minute. Beide Diagramme mit demselben Massstab.
function flowSection(game) {
  const { data } = game;
  const flow = moneyFlow(game);
  const perMin = (n) => `${Math.round(n)}/min`;
  const income = data.tiers
    .filter((t) => flow.income[t.id])
    .map((t) => ({ label: t.name, value: flow.income[t.id], text: perMin(flow.income[t.id]), tip: `Steuern der ${t.name}: ${perMin(flow.income[t.id])}` }))
    .concat(Object.entries(flow.minted).map(([id, value]) => {
      const name = data.buildingById[id].name;
      return { label: name, value, text: perMin(value), tip: `${name}: ${perMin(value)} (jetzt, mit Arbeitstempo)` };
    }));
  const expenses = Object.entries(flow.expenses)
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => {
      const all = game.buildings.filter((b) => b.type === id && !b.site);
      const idle = all.filter((b) => b.paused || isIdle(game, b)).length;
      const name = data.buildingById[id].name;
      const note = idle ? `, ${idle} stehen still und zahlen weniger` : '';
      return { label: `${name} ×${all.length}`, value, text: perMin(value), tip: `${name}: ${all.length} Stück, ${perMin(value)}${note}` };
    });
  const max = Math.max(1e-9, ...income.map((r) => r.value), ...expenses.map((r) => r.value));
  const total = (rows) => rows.reduce((sum, r) => sum + r.value, 0);
  const sign = flow.net >= 0 ? '+' : '';
  return (
    '<h4>Einnahmen und Ausgaben jetzt</h4>' +
    `<div class="tiles">${statTile('Einnahmen', perMin(total(income)))}${statTile('Unterhalt', perMin(total(expenses)))}${statTile('Saldo', `${sign}${perMin(flow.net)}`)}</div>` +
    `<h4>Steuern je Stufe und Münzprägung</h4>${barChart(income, { color: UP, max })}` +
    `<h4>Unterhalt je Gebäude</h4><p class="hint">Stillstehende Betriebe zahlen ${Math.round((data.rules.idleUpkeepShare ?? 1) * 100)} %, stillgelegte ${Math.round(data.rules.pausedUpkeepShare * 100)} % des Unterhalts.</p>` +
    barChart(expenses, { color: DOWN, max })
  );
}

export function statsInfo(game, view, fallbackTerritory) {
  const settled = settledTerritories(game);
  const territory = settled.find((t) => t.id === view.territoryId) || settled.find((t) => t.id === fallbackTerritory) || settled[0];
  const tab = view.tab || 'goods';
  const islands = ['goods', 'buildings'].includes(tab) && settled.length > 1
    ? tabButtons(settled.map((t) => [t.id, t.name]), territory.id, 'data-stats-territory')
    : '';
  const body = tab === 'goods' ? goodsTab(game, territory.id, view)
    : tab === 'buildings' ? buildingsTab(game, territory.id)
      : tab === 'people' ? peopleTab(game)
        : moneyTab(game);
  return (
    `<h3>Statistik${['goods', 'buildings'].includes(tab) ? `: ${territory.name}` : ''}</h3>` +
    tabButtons(TABS, tab, 'data-stats-tab') +
    islands +
    body +
    '<p class="hint">Alle 10 Sekunden ein Wert, höchstens eine Stunde. Der Verlauf beginnt nach dem Laden neu.</p>' +
    '<button data-stats-close>Schliessen</button>'
  );
}
