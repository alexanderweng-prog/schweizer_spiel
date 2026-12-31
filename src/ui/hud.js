import { rivalsInfo } from './rivalsPanel.js';
// Bedienelemente als HTML: Kopfzeile, Bauleiste, Infofenster. Enthält keine Spielregeln.
import { effectOf, exodus, nuisanceOf, taxFactorOf, wellbeingOf, wellbeingOn } from '../core/wellbeing.js';
import { buildingCount, cartsOf, immediateCost, levelName, levelStatus, missingFor, onMap, storageCapacity, storageOf, territoryBlock } from '../core/game.js';
import { previousTier, upgradeStatus } from '../core/population.js';
import { activeServices } from '../core/services.js';
import { trendOf } from '../core/trend.js';
import { isUnlocked, lockedText, unlockEra } from '../core/progress.js';
import { researchInfo } from './researchPanel.js';
import { eventsFor } from '../core/events.js';
import { buildTime, inputTarget, outputCapacity } from '../core/logistics.js';
import { shipInfo, groupInfo } from './shipPanel.js';
import { transportLock } from '../core/shipyard.js';
import { restoreFields, routeInfo, saveFields } from './routePanel.js';
import { routeGoods } from '../core/route.js';
import { ferryPartners, localTier, tierOnMap, workforceOf } from '../core/workforce.js';
import { goodsBalance, productionRate, recentCycles } from '../core/economy.js';
import { problemsOf } from '../core/overview.js';
import { overviewInfo } from './overviewPanel.js';
import { worldInfo } from './worldPanel.js';
import { isIdle, moneyFlow, upkeepOf } from '../core/money.js';
import { supplyOf } from '../core/guide.js';
import { statsInfo } from './statsPanel.js';
import { chartData, decimal } from './charts.js';

export const STATUS_TEXT = {
  idle: 'Bereit',
  working: 'Arbeitet',
  noInputs: 'Wartet auf Eingangsware',
  storageFull: 'Lager voll',
  outputFull: 'Ausgangslager voll, wartet auf Abholung durch Karren',
  notConnected: 'Keine Wegverbindung zu Hafen oder Lager',
  paused: 'Stillgelegt',
  disrupted: 'Gestört durch Ereignis',
  noWorkers: 'Keine Arbeitskräfte',
};
// Farbe des Status: grün läuft, gelb eingeschränkt, rot steht.
const STATUS_LEVEL = {
  idle: '', working: 'good', noInputs: 'bad', storageFull: 'warn', outputFull: 'warn',
  notConnected: 'bad', paused: 'warn', disrupted: 'bad', noWorkers: 'bad',
};

// Kasten oben im Gebäudefenster: was fehlt oder stört (rot = steht still, gelb = eingeschränkt).
function problemBox(problems) {
  if (!problems.length) return '';
  const bad = problems.some((p) => p.level === 'bad');
  const items = problems.map((p) => `<li class="${p.level}">${p.level === 'bad' ? '✖' : '⚠'} ${p.text}</li>`);
  return `<div class="alert ${bad ? 'bad' : 'warn'}"><b>${bad ? 'Es fehlt etwas' : 'Achtung'}</b><ul>${items.join('')}</ul></div>`;
}

export function formatCost(data, cost) {
  const parts = Object.entries(cost).map(([id, n]) => `${n} ${id === 'coins' ? 'Münzen' : data.goodById[id].name}`);
  return parts.length ? parts.join(', ') : 'kostenlos';
}

const percent = (v) => `${Math.round(v * 100)} %`;

// «2,0 Fisch/min»; mehrere Waren mit Komma
const perMinute = (data, goods) =>
  Object.entries(goods).map(([id, n]) => `${decimal(n)} ${id === 'coins' ? 'Münzen' : id === 'research' ? 'Forschungspunkte' : data.goodById[id].name}`);

// Wen ein Betrieb bei vollem Betrieb versorgt, als Text (Gebäudefenster und Hilfe); leer, wenn nichts.
const about = (n) => (n >= 10 ? String(Math.round(n)) : n.toFixed(1).replace('.0', '').replace('.', ','));
export function supplyText(data, type) {
  const supply = supplyOf(data, type);
  const parts = [
    ...supply.residents.map((r) => {
      const houses = r.tiers.map((id) => `${about(r.residents / data.tierById[id].maxResidents)} ${data.tierById[id].name}`);
      return `${about(r.residents)} Bewohner mit ${data.goodById[r.good].name} (volle Häuser: ${houses.join(' oder ')})`;
    }),
    ...supply.buildings.map((s) => `${about(s.count)} × ${data.buildingById[s.building].name}`),
  ];
  return parts.length ? `Versorgt etwa ${parts.join('; ')}` : '';
}

// Leistung im Gebäudefenster: bei vollem Betrieb und jetzt.
function rateHtml(data, rate, production, recent) {
  const outputs = { ...rate.outputs };
  if (rate.research) outputs.research = rate.research;
  if (rate.coins) outputs.coins = rate.coins;
  const scaled = (goods) => Object.fromEntries(Object.entries(goods).map(([id, n]) => [id, n * rate.factor]));
  const uses = Object.keys(rate.inputs).length ? `<br>Verbraucht: ${perMinute(data, rate.inputs).join(', ')} pro Minute` : '';
  const nowUses = Object.keys(rate.inputs).length ? ` · verbraucht ${perMinute(data, scaled(rate.inputs)).join(', ')}` : '';
  return (
    `<p><b>Leistung bei vollem Betrieb:</b> ${perMinute(data, outputs).join(', ')} pro Minute${uses}<br>` +
    `<b>Jetzt:</b> <span class="${rate.factor >= 1 ? 'good' : 'bad'}">${perMinute(data, scaled(outputs)).join(', ')} pro Minute` +
    ` (${percent(rate.factor)})</span>${nowUses}<br>` +
    `<b>Letzte Minute:</b> ${recent.span >= 59 ? `${recent.count} Arbeitsgänge = ${perMinute(data, made(production, recent.count)).join(', ') || '–'}` : 'wird noch gemessen'}</p>`
  );
}

// Was `count` Arbeitsgänge hergestellt haben (Waren, Forschung, Münzen).
function made(production, count) {
  const goods = Object.fromEntries(Object.entries(production.outputs || {}).map(([id, n]) => [id, n * count]));
  if (production.research) goods.research = production.research * count;
  if (production.coins) goods.coins = production.coins * count;
  return goods;
}

// «6 Bauern» für den Personalbedarf eines Gebäudes.
// Auf Karten mit eigener Stufenkette die dortige Stufe (Tagelöhner statt Bauern in der Karibik).
const workersText = (data, type, mapId) => `${type.workers.count} ${data.tierById[tierOnMap(data, type.workers.tier, mapId)].name}`;

// Waren, die im Spiel gerade eine Rolle spielen (Produktion, Bedürfnisse, Kosten).
function relevantGoods(data) {
  const ids = new Set();
  for (const b of data.buildings) {
    Object.keys(b.cost).forEach((id) => ids.add(id));
    if (b.production) Object.keys({ ...b.production.inputs, ...b.production.outputs }).forEach((id) => ids.add(id));
  }
  for (const t of data.tiers) t.needs.forEach((n) => ids.add(n.good));
  return data.goods.filter((g) => ids.has(g.id));
}


// Baumaterial bleibt in der Kopfzeile sichtbar, alle Waren stehen in der aufklappbaren Übersicht.
const HEADER_GOODS = ['wood', 'boards', 'bricks', 'tools'];

// Pfeil mit Veränderung pro Minute; unter 0,1/min gilt als gleichbleibend.
function trendText(rate, full = false) {
  if (rate === undefined) return '';
  if (full && rate < 0.1) return '<small class="trend warn" title="Lager voll: Betriebe dieser Ware stehen">voll</small>';
  if (Math.abs(rate) < 0.1) return '<small class="trend">→</small>';
  const shown = Math.abs(rate) < 10 ? decimal(rate) : Math.round(rate);
  return rate > 0
    ? `<small class="trend good">▲ +${shown}/min</small>`
    : `<small class="trend bad">▼ ${shown}/min</small>`;
}

export function createHud(data, { onSelectTool, onAction, onSpeed, onResearch, onToggleResearch, onToggleGoods, onToggleRoutes, onRouteAction, onOverview, onWorld, onStats, onRivals }) {
  const goods = relevantGoods(data);
  const el = (id) => document.getElementById(id);

  // Bauleiste nach Kategorien (data/categories.json). Zifferntasten gelten für die offene Kategorie,
  // Q/E wechseln die Kategorie, X ist Abreissen, C ist Kopieren.
  // Die gewählte Kategorie bleibt über das Neuladen hinaus erhalten (Einstellung, nicht Spielstand).
  const CATEGORY_KEY = 'aufbauspiel.kategorie';
  const storedCategory = localStorage.getItem(CATEGORY_KEY);
  let category = data.categories.some((c) => c.id === storedCategory) ? storedCategory : data.categories[0].id;
  const setCategory = (id) => {
    category = id;
    localStorage.setItem(CATEGORY_KEY, id);
  };
  let visibleTools = [];
  el('build-bar').innerHTML =
    '<div class="tabs">' +
    data.categories.map((c) => `<button data-category="${c.id}">${c.name}</button>`).join('') +
    '<button data-tool="demolish"><kbd>X</kbd> Abreissen</button><button data-tool="copy"><kbd>C</kbd> Kopieren</button>' +
    '<small>Q/E: Kategorie</small></div>' +
    '<div class="tools">' +
    data.buildings
      .map(
        (b) =>
          `<button data-tool="${b.id}" data-category="${b.category}" title="${formatCost(data, b.cost)}">` +
          `<kbd></kbd><span>${b.name}</span><b class="count"></b><small></small></button>`,
      )
      .join('') +
    '</div>';
  // pointerdown statt click: Die Inhalte werden laufend neu gezeichnet.
  el('build-bar').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-tool], [data-category]');
    if (!button) return;
    if (button.dataset.tool) onSelectTool(button.dataset.tool);
    else setCategory(button.dataset.category);
  });
  // Kategorien mit mindestens einem Gebäude des erreichten Zeitalters (wird in update gesetzt).
  let shownCategories = data.categories.map((c) => c.id);
  const cycleCategory = (step) => {
    const ids = shownCategories;
    setCategory(ids[(ids.indexOf(category) + step + ids.length) % ids.length]);
  };
  el('building-info').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-action]');
    if (button && !button.disabled) {
      e.preventDefault(); // Fokus bleibt nicht am Knopf hängen
      onAction(button.dataset.action, button);
      // Danach darf das Fenster wieder neu gezeichnet werden (siehe update).
      if (el('building-info').contains(document.activeElement)) document.activeElement.blur();
    }
  });
  el('research').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-research], [data-research-close]');
    if (!button || button.disabled) return;
    if (button.dataset.research) onResearch(button.dataset.research);
    else onToggleResearch();
  });
  el('research-toggle').addEventListener('click', () => onToggleResearch());
  el('goods-toggle').addEventListener('click', () => onToggleGoods());
  el('routes-toggle').addEventListener('click', () => onToggleRoutes());
  el('routes').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-route-action]');
    if (!button || button.disabled) return;
    e.preventDefault();
    onRouteAction(button.dataset.routeAction, button);
    routesChanged = true;
    if (el('routes').contains(document.activeElement)) document.activeElement.blur();
  });
  el('goods').addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-goods-close]')) onToggleGoods();
  });
  el('overview-toggle').addEventListener('click', () => onOverview('toggle'));
  el('world-toggle').addEventListener('click', () => onWorld('toggle'));
  el('stats-toggle').addEventListener('click', () => onStats('toggle'));
  el('rivals-toggle').addEventListener('click', () => onRivals());
  el('rivals').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-rivals-close], [data-rivals-show], [data-rivals-treaty], [data-rivals-cancel], [data-rivals-war], [data-rivals-peace]');
    if (!button) return;
    e.preventDefault();
    if (button.dataset.rivalsShow) onRivals('show', button.dataset.rivalsShow);
    else if (button.dataset.rivalsTreaty) onRivals('treaty', ...button.dataset.rivalsTreaty.split(':'));
    else if (button.dataset.rivalsCancel) onRivals('cancel', button.dataset.rivalsCancel);
    else if (button.dataset.rivalsWar) onRivals('war', button.dataset.rivalsWar);
    else if (button.dataset.rivalsPeace) onRivals('peace', button.dataset.rivalsPeace);
    else onRivals('toggle');
  });
  el('statistics').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-stats-tab], [data-stats-territory], [data-stats-add], [data-stats-remove], [data-stats-close]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.statsTab) onStats('tab', b.dataset.statsTab);
    else if (b.dataset.statsTerritory) onStats('territory', b.dataset.statsTerritory);
    else if (b.dataset.statsRemove) onStats('remove', b.dataset.statsRemove);
    else if (b.dataset.statsAdd !== undefined) onStats('add', el('statistics').querySelector('.stats-good')?.value);
    else onStats('toggle');
    if (el('statistics').contains(document.activeElement)) document.activeElement.blur();
  });
  // Tooltip: Liniendiagramme mit Fadenkreuz (Werte aller Linien am nächsten Zeitpunkt), Balken mit ihrem Text.
  const tip = el('chart-tip');
  el('statistics').addEventListener('pointermove', (e) => {
    const svg = e.target.closest('svg[data-chart]');
    const bar = e.target.closest('[data-tip]');
    if (svg) {
      const c = chartData.get(svg.dataset.chart);
      const box = svg.getBoundingClientRect();
      const scale = box.width / svg.viewBox.baseVal.width;
      const px = (e.clientX - box.left) / scale;
      const t0 = c.times[0];
      const t1 = c.times.at(-1);
      const tAt = t0 + ((px - c.left) / c.width) * (t1 - t0);
      let i = 0;
      c.times.forEach((t, k) => { if (Math.abs(t - tAt) < Math.abs(c.times[i] - tAt)) i = k; });
      const cross = svg.querySelector('.crosshair');
      const cx = c.left + ((c.times[i] - t0) / (t1 - t0)) * c.width;
      cross.setAttribute('x1', cx);
      cross.setAttribute('x2', cx);
      cross.setAttribute('visibility', 'visible');
      const ago = Math.round(t1 - c.times[i]);
      tip.replaceChildren();
      const head = document.createElement('div');
      head.textContent = ago ? `vor ${ago >= 60 ? `${Math.floor(ago / 60)} min ${ago % 60} s` : `${ago} s`}` : 'jetzt';
      tip.append(head);
      for (const s of c.series) {
        const row = document.createElement('div');
        const key = document.createElement('i');
        key.style.background = s.color;
        const value = document.createElement('b');
        value.textContent = `${Math.round(s.values[i])} `;
        row.append(key, value, document.createTextNode(s.name));
        tip.append(row);
      }
    } else if (bar) {
      tip.textContent = bar.dataset.tip;
    } else {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.style.left = `${e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
  });
  el('statistics').addEventListener('pointerleave', () => {
    tip.hidden = true;
    el('statistics').querySelectorAll('.crosshair').forEach((c) => c.setAttribute('visibility', 'hidden'));
  });
  // Warenübersicht: Herstellung und Verbrauch im selben Tooltip; bleibt beim Neuzeichnen stehen.
  let hoverGood = null;
  el('goods').addEventListener('pointermove', (e) => {
    const row = e.target.closest('tr[data-tip]');
    hoverGood = row?.dataset.good ?? null;
    tip.hidden = !row;
    if (!row) return;
    tip.textContent = row.dataset.tip;
    tip.style.left = `${e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
  });
  el('goods').addEventListener('pointerleave', () => {
    hoverGood = null;
    tip.hidden = true;
  });
  el('world').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-world-ship], [data-world-go], [data-world-close]');
    if (!button || button.disabled) return;
    e.preventDefault();
    if (button.dataset.worldShip) onWorld('ship', Number(button.dataset.worldShip));
    else if (button.dataset.worldGo !== undefined) onWorld('go', button.dataset.worldGo);
    else onWorld('close');
  });
  el('overview').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-overview-territory], [data-overview-show], [data-overview-close]');
    if (!button) return;
    e.preventDefault();
    if (button.dataset.overviewTerritory) onOverview('territory', button.dataset.overviewTerritory);
    else if (button.dataset.overviewShow) onOverview('show', button.dataset.overviewShow.split(',').map(Number));
    else onOverview('toggle');
  });
  el('speed').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-speed]');
    if (button) onSpeed(Number(button.dataset.speed));
  });

  let lastInfoHtml = '';
  let lastResearchHtml = '';
  let lastGoodsHtml = '';
  let lastRoutesHtml = '';
  let lastInfoOwner = null;
  let routesChanged = false; // eigener Klick im Routenfenster: sofort neu zeichnen
  const knownRouteGoods = new Set();
  let lastOverviewHtml = '';
  let lastRivalsHtml = '';
  let lastWorldHtml = '';
  let lastStatsHtml = '';

  // Mindestbestand je Ware: so viel bleibt auf der Insel, Schiffe laden nur den Rest.
  function reserveEditor(game, territoryId) {
    const reserves = Object.entries(game.reserves[territoryId] || {});
    const stock = game.stock[territoryId];
    const rows = reserves.map(
      ([good, n]) =>
        `<li>${data.goodById[good].name}: ${n} <small>(Lager ${Math.floor(stock[good])})</small> ` +
        `<button class="small" data-action="remove-reserve" data-good="${good}">×</button></li>`,
    );
    return (
      '<h4>Mindestbestand der Insel</h4><p class="hint">Diese Mengen bleiben im Vorrat der Insel. Schiffe laden nur, was darüber liegt (auch auf Routen). Gilt für alle Lager und Anlegestellen der Insel.</p>' +
      (rows.length ? `<ul>${rows.join('')}</ul>` : '<p class="hint">Keiner festgelegt.</p>') +
      `<div><select class="reserve-good">${routeGoods(game, knownRouteGoods).map((g) => `<option value="${g.id}">${g.name}</option>`).join('')}</select> ` +
      '<input class="reserve-amount order-amount" type="number" min="0" value="10"> ' +
      '<button class="small" data-action="set-reserve">Festlegen</button></div>'
    );
  }

  function buildingInfo(game, b) {
    const type = data.buildingById[b.type];
    const lines = [`<h3>${levelName(game, b)}</h3>`];
    if (type.production && !b.site) {
      const status = b.paused ? 'paused' : b.status;
      // Wegverbindung steht im Kasten darunter, hier nur der Zustand.
      const text = status === 'notConnected' ? 'Steht still' : STATUS_TEXT[status] || 'Bereit';
      lines.push(`<p class="status ${STATUS_LEVEL[status] || ''}">${text}</p>`);
    }
    if (b.site) lines.push('<p class="status warn">Baustelle</p>');
    lines.push(problemBox(problemsOf(game, b)));
    if (b.site) return siteInfo(game, b, type, lines);
    if (!type.road && !type.warehouse && b.connected) lines.push('<p class="good">Mit Hafen/Lager verbunden</p>');
    if (type.warehouse) lines.push(`<p>Lagerplatz: +${storageOf(game, b)} je Ware</p>`);
    if (type.residents) lines.push(`<p>${data.tierById[localTier(game, type.residents.tier, b.territoryId)].name} · Bewohner ${b.residents} (fest, ohne Bedürfnisse)</p>`);
    if (type.warehouse || type.dock) lines.push(reserveEditor(game, b.territoryId));
    if (type.dock) lines.push(`<p>${b.connected ? 'Schiffe können hier anlegen' : 'Schiffe legen erst mit Wegverbindung an'}</p>`);
    if (type.defends) lines.push(`<p>Schützt in der Nähe vor: ${type.defends}</p>`);
    if (type.weapon) {
      const ammo = type.weapon.ammo;
      const powder = Math.floor(game.stock[b.territoryId]?.[ammo?.good] || 0);
      lines.push(`<p>Beschiesst Piraten im Umkreis ${type.weapon.range} (Schaden ${type.weapon.damage}, alle ${type.weapon.reload} s)</p>`);
      if (ammo) lines.push(`<p class="${powder ? '' : 'bad'}">Munition: ${data.goodById[ammo.good].name} aus dem Inselvorrat (${powder} da, 1 reicht für ${ammo.shotsPerUnit} Schuss)</p>`);
    }
    lines.push(wellbeingEffect(game, b, type));
    if (type.service) {
      const users = data.tiers.filter((t) => t.services?.some((sv) => sv.buildings.includes(type.id))).map((t) => t.name);
      lines.push(`<p>Versorgt Wohnhäuser (${users.join(', ')}) im Umkreis ${type.service.radius}${type.production ? ', solange sie arbeitet' : ''}</p>`);
    }
    for (const ev of eventsFor(game, b)) {
      const def = data.eventById[ev.type];
      const left = Math.ceil(ev.endsAt - game.time);
      const what = def.destroys && !ev.defended ? `brennt in ${left} s ab` : ev.defended ? `wird ${def.defendedWord || 'abgewehrt'} (${left} s)` : `noch ${left} s`;
      const effects = [];
      if (def.taxFactor !== undefined && b.tier) effects.push(def.taxFactor ? `Steuern ${Math.round(def.taxFactor * 100)} %` : 'keine Steuern');
      if (def.workersFactor === 0 && b.tier) effects.push('Bewohner arbeiten nicht');
      if (def.productionFactor === 0 && type.production) effects.push('Betrieb steht');
      lines.push(`<p class="bad">${def.name}: ${what}${effects.length ? ` · ${effects.join(', ')}` : ''}</p>`);
    }
    if (type.production) {
      const p = type.production;
      const inputs = p.inputs ? `${formatCost(data, p.inputs)} → ` : '';
      const outputs = p.research ? `${p.research} Forschungspunkt` : p.coins ? `${p.coins} Münzen` : formatCost(data, p.outputs);
      lines.push(`<p>${inputs}${outputs} in ${p.time} s</p>`);
      if (type.workers) {
        const w = workforceOf(game, b.territoryId)[type.workers.tier] || { available: 0, needed: 0 };
        const share = w.needed ? Math.min(1, w.available / w.needed) : w.available ? 1 : 0;
        lines.push(
          `<p>Braucht ${workersText(data, type, game.world.territories.find((t) => t.id === b.territoryId)?.map)} · ${ferryPartners(game, b.territoryId).length ? 'Fährverbund' : 'Insel'}: ${Math.floor(w.available)} vorhanden${w.helped ? ` (davon ${Math.floor(w.helped)} aus höheren Stufen)` : ''}, ${w.needed} benötigt → ` +
            `<span class="${share >= 1 ? 'good' : 'bad'}">${percent(share)} Tempo</span></p>`,
        );
      }
      if (type.nearResource) {
        lines.push(`<p>Rohstoffe in Reichweite: <b class="${b.efficiency >= 1 ? 'good' : b.efficiency >= 0.75 ? 'warn' : 'bad'}">${percent(b.efficiency)}</b></p>`);
      }
      lines.push(rateHtml(data, productionRate(game, b), type.production, recentCycles(game, b)));
      const supply = supplyText(data, type);
      if (supply) lines.push(`<p class="hint">${supply} (bei vollem Betrieb).</p>`);
      lines.push(`<p>Fortschritt: ${percent(Math.floor(b.progress * 10) / 10)}</p>`);
      if (b.input || b.output) lines.push(buffersHtml(game, type, b));
    }
    if (type.ferry && b.connected && !b.site) {
      const partners = ferryPartners(game, b.territoryId);
      lines.push(partners.length
        ? `<p>Fährverbund mit ${partners.map((t) => t.name).join(', ')}: Arbeitskräfte aller Stufen werden geteilt.</p>`
        : '<p>Noch keine andere Insel hat einen Fähranleger.</p>');
    }
    if (type.carts && !b.site) {
      const stage = type.levels ? `Ausbaustufe ${(b.level || 0) + 1} von ${type.levels.length + 1} · ` : '';
      lines.push(`<p>${stage}${cartsOf(game, b)} Karren</p>`);
    } else if (type.levels && !b.site) lines.push(`<p>Ausbaustufe ${(b.level || 0) + 1} von ${type.levels.length + 1}</p>`);
    if (type.levels && !b.site) {
      const status = levelStatus(game, b);
      const next = type.levels[b.level || 0];
      if (next) {
        const gain = [];
        if (next.carts) gain.push(`${next.carts} Karren, Lagerplatz +${next.storage}`);
        if (next.wellbeing) gain.push(`Wohlbefinden +${next.wellbeing.value} im Umkreis ${next.wellbeing.radius}`);
        lines.push(`<button data-action="levelUp" ${status.ok ? '' : 'disabled'}>Ausbauen zu ${next.name}: ${gain.join(', ')} (${formatCost(data, next.cost)})</button>`);
        if (!status.ok) lines.push(`<p class="hint">${status.reason}</p>`);
      } else lines.push('<p class="hint">Höchste Ausbaustufe erreicht.</p>');
    }
    if (type.upkeep) {
      const note = b.paused ? ' (stillgelegt)' : isIdle(game, b) ? ' (steht still, zahlt weniger)' : '';
      lines.push(`<p>Unterhalt: ${String(Math.round(upkeepOf(game, b) * 10) / 10).replace(".", ",")} Münzen/min${note}</p>`);
    }
    if (type.shipyard) {
      // Schiffe späterer Zeitalter bleiben verborgen, gesperrte des aktuellen sind ausgegraut.
      const eraIndex = (id) => data.eras.findIndex((e) => e.id === id);
      const ships = data.transports.filter(
        (t) => t.buildTime && (!t.unlock || eraIndex(data.researchById[t.unlock.research].era) <= eraIndex(game.era)),
      );
      // Laufender Bau (bezahlt), Warteliste (bezahlt erst bei Baubeginn) und Bestellknöpfe.
      const queue = b.queue || [];
      const max = data.rules.shipyardQueue ?? 5;
      const cancel = (i, title) => `<button class="small" data-action="cancelOrder" data-index="${i}" title="${title}">✕</button>`;
      if (b.order) {
        lines.push(`<p>Baut ${data.transportById[b.order.type].name}: ${percent(Math.floor(b.order.progress * 100) / 100)} ${cancel(-1, 'Abbrechen, Kosten zurück')}</p>`);
      } else if (queue.length) {
        const missing = missingFor(game, game.stock[b.territoryId], data.transportById[queue[0]].cost);
        lines.push(`<p class="warn">Wartet auf Material für ${data.transportById[queue[0]].name}: fehlt ${formatCost(data, missing)}</p>`);
      }
      if (b.order || queue.length) {
        lines.push(`<p>Warteliste ${queue.length}/${max}${queue.length ? ' (bezahlt wird bei Baubeginn):' : ''}</p>`);
        if (queue.length) lines.push('<ol class="queue">' + queue.map((id, i) => `<li>${data.transportById[id].name} ${cancel(i, 'Aus der Warteliste nehmen')}</li>`).join('') + '</ol>');
      }
      if (queue.length < max) {
        const verb = b.order || queue.length ? 'einreihen' : 'bauen';
        for (const t of ships) {
          const lock = transportLock(game, t);
          lines.push(
            `<button data-action="order" data-transport="${t.id}" ${lock ? `disabled title="${lock}"` : ''}>` +
              `${t.name} ${verb} (Ladung ${t.capacity}, ${formatCost(data, t.cost)}, ${t.buildTime} s)${lock ? ` – ${lock}` : ''}</button>`,
          );
        }
      }
    }
    if (type.production && !b.site) lines.push('<button data-action="chain">Produktionskette in der Hilfe</button>');
    if (type.production || type.shipyard) {
      lines.push(`<button data-action="pause">${b.paused ? 'Wieder in Betrieb nehmen' : 'Stilllegen'}</button>`);
    }
    if (b.tier) {
      const tier = data.tierById[b.tier];
      lines.push(`<p>${tier.name} · Bewohner <b>${b.residents}</b>/${tier.maxResidents}</p>`);
      lines.push('<ul>');
      for (const n of tier.needs) {
        const s = b.satisfaction[n.good] ?? 0;
        lines.push(`<li>${data.goodById[n.good].name}: <span class="${s >= 0.9 ? 'good' : 'bad'}">${percent(s)}</span></li>`);
      }
      for (const sv of activeServices(game, tier)) {
        const met = b.services?.[sv.id];
        const island = b.servicesIsland?.[sv.id];
        const text = met ? 'in Reichweite' : island ? 'nur auf der Insel' : 'fehlt';
        lines.push(`<li>${sv.name}: <span class="${met ? 'good' : island ? 'warn' : 'bad'}">${text}</span></li>`);
      }
      lines.push('</ul>');
      lines.push(wellbeingText(game, b));
      if (tier.upgrade) {
        const status = upgradeStatus(game, b);
        const next = data.tierById[tier.upgrade.to].name;
        lines.push(
          `<button data-action="upgrade" ${status.ok ? '' : 'disabled'}>Aufsteigen zu ${next} (${formatCost(data, tier.upgrade.cost)})</button>`,
        );
        if (!status.ok) lines.push(`<p class="hint">${status.reason}</p>`);
      }
      const previous = previousTier(game, b);
      if (previous) lines.push(`<button data-action="downgrade">Zurückbauen zu ${previous.name}</button>`);
    }
    lines.push('<button data-action="demolish">Abreissen</button> <button data-action="close">Schliessen</button>');
    return lines.join('');
  }

  // Wohlbefinden eines Wohnhauses mit Aufschlüsselung und Wirkung auf die Steuern.
  function wellbeingText(game, b) {
    if (!wellbeingOn(game)) return '';
    const { value, parts } = wellbeingOf(game, b);
    const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
    const cls = value > 0 ? 'good' : value < 0 ? 'bad' : '';
    const share = Math.round((taxFactorOf(game, { ...b, wellbeing: value }) - 1) * 100);
    const tax = share ? `Steuern ${share > 0 ? '+' : ''}${share} %` : 'Steuern normal';
    const rows = parts.map((p) => `<li>${data.buildingById[p.type].name}${p.count > 1 ? ` ×${p.count}` : ''}: ${sign(p.value)}</li>`);
    const leaving = exodus(game, { ...b, wellbeing: value }) ? '<p class="bad">Sehr schlechtes Wohlbefinden: Bewohner ziehen aus</p>' : '';
    return `<p>Wohlbefinden <b class="${cls}">${sign(value)}</b> · ${tax}</p>${rows.length ? `<ul>${rows.join('')}</ul>` : ''}${leaving}`;
  }

  // Wirkung einer Einrichtung oder eines störenden Betriebs auf Wohnhäuser in Reichweite.
  function wellbeingEffect(game, b, type) {
    if (!wellbeingOn(game)) return '';
    if (type.wellbeing) {
      const when = type.production ? ' (nur solange sie arbeitet)' : '';
      const effect = effectOf(game, b);
      return `<p>Wohlbefinden +${effect.value} für Wohnhäuser im Umkreis ${effect.radius}${when}</p>`;
    }
    const nuisance = nuisanceOf(game, b.type);
    if (!nuisance) return '';
    if (!nuisance.value) return `<p>Stört Wohnhäuser im Umkreis ${nuisance.radius} erst in einem späteren Zeitalter</p>`;
    return `<p class="warn">Stört Wohnhäuser im Umkreis ${nuisance.radius}: Wohlbefinden ${nuisance.value}</p>`;
  }

  // Baustelle: geliefertes Material, dann Bauzeit.
  function siteInfo(game, b, type, lines) {
    const { goods: need, delivered, progress } = b.site;
    const rows = Object.entries(need).map(([id, n]) => {
      const got = delivered[id] || 0;
      return `<li>${data.goodById[id].name}: <b class="${got >= n ? 'good' : 'bad'}">${got}/${n}</b></li>`;
    });
    if (rows.length) lines.push(`<p>Material (bringen die Karren):</p><ul>${rows.join('')}</ul>`);
    const time = buildTime(game, type);
    lines.push(
      progress > 0
        ? `<p>Im Bau: ${percent(progress)} (Bauzeit ${time} s)</p>`
        : `<p>Bauzeit ${time} s, beginnt, sobald alles Material da ist.</p>`,
    );
    lines.push('<button data-action="demolish">Baustelle abbrechen</button> <button data-action="close">Schliessen</button>');
    return lines.join('');
  }

  // Ein- und Ausgangslager eines Betriebs (Logistik).
  function buffersHtml(game, type, b) {
    const p = type.production;
    const part = (title, goods, store, size) => {
      const items = Object.entries(goods || {}).map(([id, n]) => {
        const have = Math.floor((store || {})[id] || 0);
        // Eingang leer bzw. Ausgang voll hervorheben.
        const cls = title === 'Eingang' ? (have < n ? 'bad' : 'good') : have >= size(n) ? 'warn' : '';
        return `${data.goodById[id].name} <b class="${cls}">${have}/${size(n)}</b>`;
      });
      return items.length ? `${title}: ${items.join(', ')}` : '';
    };
    const text = [part('Eingang', p.inputs, b.input, (n) => inputTarget(game, n)), part('Ausgang', p.outputs, b.output, (n) => outputCapacity(game, n))]
      .filter(Boolean)
      .join(' · ');
    return text ? `<p>${text}</p>` : '';
  }

  // ui.territoryId: Gebiet, dessen Vorrat oben angezeigt wird.
  // Tooltip je Ware: wer herstellt und wer verbraucht, jetzt pro Minute.
  function balanceTip(balance, id) {
    const parts = [];
    const fmt = (n) => `${decimal(n)}/min`;
    if (balance.producers[id]) parts.push(`Herstellung ${fmt(balance.made[id] || 0)} (${balance.producers[id]} ${balance.producers[id] === 1 ? 'Betrieb' : 'Betriebe'})`);
    if (balance.usedByBuildings[id]) parts.push(`Betriebe brauchen ${fmt(balance.usedByBuildings[id])}`);
    if (balance.usedByResidents[id]) parts.push(`Bewohner brauchen ${fmt(balance.usedByResidents[id])}`);
    return parts.length ? parts.join(' · ') + ' (jetzt, ohne Schiffe und Bau)' : 'Wird auf dieser Insel weder hergestellt noch verbraucht';
  }

  function goodsInfo(place, stock, capacity, workforce, trend, partners = [], balance) {
    const rows = goods.map((g) => {
      const n = Math.floor(stock[g.id]);
      const change = trend[g.id];
      return `<tr class="${n || Math.abs(change) >= 0.1 ? '' : 'empty'}" data-good="${g.id}" data-tip="${balanceTip(balance, g.id)}"><td>${g.name}</td><td class="n"><b>${n}</b>/${capacity}</td><td class="n">${n || Math.abs(change) >= 0.1 ? trendText(change, n >= capacity) : ''}</td></tr>`;
    });
    const staff = data.tiers
      .filter((t) => workforce[t.id])
      .map((t) => {
        const { available, needed, helped, lent } = workforce[t.id];
        const note = helped ? `+${Math.floor(helped)} von höheren Stufen` : lent ? `${Math.floor(lent)} helfen unten aus` : '';
        return `<tr><td>${t.name}</td><td class="n ${available < needed ? 'bad' : ''}"><b>${Math.floor(available)}</b>/${needed}</td><td class="hint">${note}</td></tr>`;
      });
    const ferry = partners.length ? `<p class="hint">Fährverbund mit ${partners.map((t) => t.name).join(', ')}: Arbeitskräfte gemeinsam</p>` : '';
    const staffHtml = staff.length ? `<h3>Arbeitskräfte (vorhanden/benötigt)</h3>${ferry}<table>${staff.join('')}</table>` : '';
    return `<h3>Waren: ${place}</h3><p class="hint">Pfeil: Veränderung in der letzten Minute. Maus auf eine Ware: Herstellung und Verbrauch.</p><table>${rows.join('')}</table>${staffHtml}<button data-goods-close>Schliessen</button>`;
  }

  function update(game, ui) {
    const territoryId = ui.territoryId;
    const territory = game.world.territories.find((t) => t.id === territoryId);
    const stock = game.stock[territoryId];
    const capacity = storageCapacity(game, territoryId);
    const trend = trendOf(game, territoryId);
    const residents = game.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);
    const balance = Math.round(moneyFlow(game).net);
    el('stats').innerHTML =
      `<span>Münzen <b>${Math.floor(game.coins)}</b> <small>(${balance >= 0 ? '+' : ''}${balance}/min)</small></span>` +
      `<span>Einwohner <b>${residents}</b></span>` +
      `<span>${data.eraById[game.era].name} · Forschung <b>${Math.floor(game.researchPoints)}</b> P.</span>` +
      `<span class="place">${territory.name}</span>` +
      game.events
        .filter((ev) => ev.territoryId)
        .map((ev) => {
          const name = game.world.territories.find((t) => t.id === ev.territoryId).name;
          return `<span class="bad">${data.eventById[ev.type].name} (${name}, ${Math.ceil(ev.endsAt - game.time)} s)</span>`;
        })
        .join('') +
      goods
        .filter((g) => HEADER_GOODS.includes(g.id))
        .map((g) => `<span>${g.name} <b>${Math.floor(stock[g.id])}</b>/${capacity} ${trendText(trend[g.id])}</span>`)
        .join('');
    // Die Kopfzeile schneidet bei schmalem Fenster ab, statt umzubrechen: Maus darüber zeigt alles.
    const statsEl = el('stats');
    statsEl.title = statsEl.scrollWidth > statsEl.clientWidth ? [...statsEl.children].map((c) => c.textContent.trim()).join(' · ') : '';

    const goodsHtml = ui.showGoods ? goodsInfo(territory.name, stock, capacity, workforceOf(game, territoryId), trend, ferryPartners(game, territoryId), goodsBalance(game, territoryId)) : '';
    if (goodsHtml !== lastGoodsHtml) {
      el('goods').innerHTML = goodsHtml;
      el('goods').hidden = !goodsHtml;
      lastGoodsHtml = goodsHtml;
      const row = hoverGood && el('goods').querySelector(`tr[data-good="${hoverGood}"]`);
      if (row) tip.textContent = row.dataset.tip;
      else if (hoverGood) tip.hidden = true;
    }
    el('goods-toggle').textContent = ui.showGoods ? 'Waren ▴' : 'Waren ▾';

    // Gebäude eines späteren Zeitalters erst zeigen, wenn es erreicht ist; leere Kategorien ausblenden.
    const eraIndex = (id) => data.eras.findIndex((e) => e.id === id);
    // Nur Gebäude der angezeigten Karte (z. B. Plantagen nur in der Karibik, Wohnhaus nur in der Heimat).
    const reached = (tool) => {
      const era = unlockEra(game, tool);
      return (!era || eraIndex(era) <= eraIndex(game.era)) && onMap(game, tool, ui.mapId);
    };
    // Häfen und Handelsposten zählen nicht: Sie entstehen beim Besiedeln.
    shownCategories = data.categories.filter((c) => data.buildings.some((b) => b.category === c.id && !b.harbor && reached(b))).map((c) => c.id);
    if (!shownCategories.includes(category)) setCategory(shownCategories[0]);
    for (const button of el('build-bar').querySelectorAll('.tabs [data-category]')) {
      button.classList.toggle('active', button.dataset.category === category);
      button.hidden = !shownCategories.includes(button.dataset.category);
    }
    el('build-bar').querySelector('.tabs [data-tool=demolish]').classList.toggle('active', ui.tool === 'demolish');
    el('build-bar').querySelector('.tabs [data-tool=copy]').classList.toggle('active', ui.tool === 'copy' || ui.tool === 'blueprint');
    visibleTools = [];
    for (const button of el('build-bar').querySelectorAll('.tools [data-tool]')) {
      const tool = data.buildingById[button.dataset.tool];
      const locked = !!tool && !isUnlocked(game, tool);
      const blocked = !locked && territoryBlock(game, tool, territoryId); // geht auf dieser Insel nicht
      button.classList.toggle('locked', locked || !!blocked);
      button.hidden = tool.category !== category || !reached(tool);
      if (!button.hidden) visibleTools.push(tool.id);
      button.querySelector('kbd').textContent = button.hidden || visibleTools.length > 10 ? '' : String(visibleTools.length % 10);
      const small = button.querySelector('small');
      if (tool && small) {
        small.textContent = locked
          ? lockedText(game, tool)
          : blocked || [(tool.size || [1, 1]).join('×'), tool.workers && workersText(data, tool, ui.mapId), formatCost(data, tool.cost)].filter(Boolean).join(' · ');
      }
      // Wie viele davon stehen schon auf der angezeigten Insel (in Klammern: im Bau)?
      const count = button.querySelector('.count');
      if (count) {
        const n = tool && !tool.road && territoryId ? buildingCount(game, tool.id, territoryId) : null;
        count.textContent = n && (n.built || n.sites) ? `${n.built}${n.sites ? ` (+${n.sites})` : ''}` : '';
        count.title = n?.sites ? `${n.built} fertig, ${n.sites} im Bau auf dieser Insel` : n?.built ? `${n.built} auf dieser Insel` : '';
      }
      button.classList.toggle('active', ui.tool === button.dataset.tool);
      // Grau: das sofort Fällige fehlt (Münzen). Gestrichelt: Material fehlt, die Baustelle wartet dann auf Lieferung.
      const lacks = (cost) => Object.entries(cost).some(([id, n]) => n > 0 && (id === 'coins' ? game.coins : stock[id] || 0) < n);
      const now = !!tool && lacks(immediateCost(game, tool, territoryId));
      const later = !!tool && !now && lacks(tool.cost);
      button.classList.toggle('unaffordable', now);
      button.classList.toggle('waits', later);
      if (tool) button.title = formatCost(data, tool.cost) + (later ? ' · Material fehlt: Die Baustelle lässt sich setzen und wartet auf Lieferung' : '');
    }
    for (const button of el('speed').children) {
      button.classList.toggle('active', Number(button.dataset.speed) === (ui.paused ? 0 : ui.speed));
    }

    const researchHtml = ui.showResearch ? researchInfo(game) : '';
    if (researchHtml !== lastResearchHtml) {
      el('research').innerHTML = researchHtml;
      el('research').hidden = !researchHtml;
      lastResearchHtml = researchHtml;
    }

    // Routenfenster: nicht neu zeichnen, während dort ein Eingabefeld bedient wird oder die Maus
    // darüber ist (sonst verschiebt sich der Inhalt unter dem Zeiger). Nach einem eigenen Klick schon.
    const routesPanel = el('routes');
    const editingRoutes = routesPanel.contains(document.activeElement) && document.activeElement.matches('select, input');
    const hovered = !routesPanel.hidden && routesPanel.matches(':hover');
    const routesHtml = ui.showRoutes ? routeInfo(game, ui.editRouteId, knownRouteGoods) : '';
    if (!editingRoutes && (!hovered || routesChanged || !routesHtml) && routesHtml !== lastRoutesHtml) {
      const fields = saveFields(routesPanel);
      const scroll = routesPanel.scrollTop;
      routesPanel.innerHTML = routesHtml;
      restoreFields(routesPanel, fields);
      routesPanel.scrollTop = scroll;
      routesPanel.hidden = !routesHtml;
      lastRoutesHtml = routesHtml;
      routesChanged = false;
    }

    const overviewHtml = ui.showOverview ? overviewInfo(game, ui.overviewTerritoryId || territoryId) : '';
    if (overviewHtml !== lastOverviewHtml) {
      el('overview').innerHTML = overviewHtml;
      el('overview').hidden = !overviewHtml;
      lastOverviewHtml = overviewHtml;
    }

    const rivalsHtml = ui.showRivals ? rivalsInfo(game, ui.rivalFocus) : '';
    if (rivalsHtml !== lastRivalsHtml) {
      el('rivals').innerHTML = rivalsHtml;
      el('rivals').hidden = !rivalsHtml;
      lastRivalsHtml = rivalsHtml;
    }

    const worldShip = game.transports.find((t) => t.id === ui.worldShipId) || null;
    const worldHtml = ui.showWorld ? worldInfo(game, worldShip) : '';
    if (worldHtml !== lastWorldHtml) {
      el('world').innerHTML = worldHtml;
      el('world').hidden = !worldHtml;
      lastWorldHtml = worldHtml;
    }

    // Statistik: nicht neu zeichnen, während die Warenauswahl offen ist.
    const statsPanel = el('statistics');
    const choosing = statsPanel.contains(document.activeElement) && document.activeElement.matches('select');
    const statsHtml = ui.stats.show ? statsInfo(game, ui.stats, territoryId) : '';
    if (!choosing && statsHtml !== lastStatsHtml) {
      // Aufgeklappte Tabellen bleiben beim Neuzeichnen offen.
      const open = [...statsPanel.querySelectorAll('details[open]')].map((d) => d.dataset.table);
      statsPanel.innerHTML = statsHtml;
      for (const id of open) statsPanel.querySelector(`details[data-table="${id}"]`)?.setAttribute('open', '');
      statsPanel.hidden = !statsHtml;
      tip.hidden = true;
      lastStatsHtml = statsHtml;
    }

    const panel = el('building-info');
    // Nicht neu zeichnen, während eine Auswahlliste oder ein Eingabefeld bedient wird.
    if (panel.contains(document.activeElement) && document.activeElement.matches('select, input')) return;
    let html = '';
    if (ui.shipGroup) html = groupInfo(game, game.transports.filter((t) => ui.shipGroup.includes(t.id)));
    else if (ui.selectedTransport) html = shipInfo(game, ui.selectedTransport, goods, ui);
    else if (ui.selected) html = buildingInfo(game, ui.selected);
    if (html !== lastInfoHtml) {
      // Gewählte Werte (z. B. Ware für den Mindestbestand) bleiben, solange dasselbe Fenster offen ist.
      // Nach Kennung, nicht nach Objekt: Mit der Simulation im Worker kommt jeder Zustand als neues Objekt.
      const owner = ui.shipGroup ? 'group' : ui.selectedTransport ? `ship ${ui.selectedTransport.id}` : ui.selected ? `building ${ui.selected.id}` : null;
      const fields = owner === lastInfoOwner ? saveFields(panel) : new Map();
      const scroll = panel.scrollTop;
      el('building-info').innerHTML = html;
      restoreFields(panel, fields);
      if (owner === lastInfoOwner) panel.scrollTop = scroll;
      lastInfoOwner = owner;
      el('building-info').hidden = !html;
      lastInfoHtml = html;
    }
  }

  const toolForKey = (key) => {
    if (key.toLowerCase() === 'x') return 'demolish';
    if (key.toLowerCase() === 'c') return 'copy';
    const index = key === '0' ? 9 : Number(key) - 1;
    return Number.isInteger(index) && index >= 0 ? visibleTools[index] || null : null;
  };

  return { update, toolForKey, cycleCategory };
}
