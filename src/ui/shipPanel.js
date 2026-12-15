// Infofenster für ein Transportmittel: Ladung, Handel am Anlegeplatz, Handelsroute.
import { isMoving } from '../core/transport.js';
import { cargoTotal, dockedAt } from '../core/trade.js';
import { canDockAt } from '../core/route.js';
import { settleTargets } from '../core/game.js';

const option = (value, label, selected = false) => `<option value="${value}"${selected ? ' selected' : ''}>${label}</option>`;

function statusText(game, transport, dock) {
  if (isMoving(transport)) return 'Unterwegs';
  if (dock?.trader) return `Liegt beim ${dock.territory.trader.name} (${dock.territory.name})`;
  if (dock) return `Liegt an: ${game.data.buildingById[dock.building.type].name} (${dock.territory.name})`;
  return 'Wartet auf See';
}

// Tabelle zum Laden/Entladen bzw. Kaufen/Verkaufen.
function tradeTable(game, transport, dock, goods) {
  const step = 5;
  const rows = goods.map((g) => {
    const onBoard = transport.cargo[g.id] || 0;
    if (dock.trader) {
      const { sells, buys } = dock.territory.trader;
      if (sells[g.id] === undefined && buys[g.id] === undefined && !onBoard) return '';
      return (
        `<tr><td>${g.name}</td><td>${sells[g.id] ?? '–'} / ${buys[g.id] ?? '–'}</td><td>${onBoard}</td><td>` +
        (sells[g.id] !== undefined ? `<button data-action="load" data-good="${g.id}" data-amount="${step}">Kaufen ${step}</button>` : '') +
        (buys[g.id] !== undefined && onBoard ? `<button data-action="unload" data-good="${g.id}" data-amount="${step}">Verkaufen ${step}</button>` : '') +
        '</td></tr>'
      );
    }
    const inStock = Math.floor(game.stock[dock.territory.id][g.id]);
    if (!inStock && !onBoard) return '';
    return (
      `<tr><td>${g.name}</td><td>${inStock}</td><td>${onBoard}</td><td>` +
      `<button data-action="load" data-good="${g.id}" data-amount="${step}" ${inStock ? '' : 'disabled'}>+${step}</button>` +
      `<button data-action="unload" data-good="${g.id}" data-amount="${step}" ${onBoard ? '' : 'disabled'}>−${step}</button>` +
      '</td></tr>'
    );
  });
  const head = dock.trader ? '<th>Ware</th><th>Preis kaufen / verkaufen</th><th>Schiff</th><th></th>' : '<th>Ware</th><th>Lager</th><th>Schiff</th><th></th>';
  return `<table class="trade"><tr>${head}</tr>${rows.join('')}</table>`;
}

function routeEditor(game, transport, goods, capacity) {
  const route = transport.route || { stops: [], active: false };
  const name = (id) => game.world.territories.find((t) => t.id === id).name;
  const goodName = (id) => goods.find((g) => g.id === id)?.name || id;
  const stops = route.stops.map((stop, i) => {
    const orders = Object.entries(stop.orders).map(
      ([good, order]) =>
        `<li>${goodName(good)}: ${order.unload ? 'entladen' : `laden bis ${order.load}`} ` +
        `<button class="small" data-action="remove-order" data-stop="${i}" data-good="${good}">×</button></li>`,
    );
    const current = route.active && route.index === i ? ' ◀ nächster Halt' : '';
    return (
      `<div class="stop" data-stop="${i}"><b>${i + 1}. ${name(stop.territoryId)}</b>${current} ` +
      `<button class="small" data-action="remove-stop" data-stop="${i}">×</button>` +
      `<ul>${orders.join('')}</ul>` +
      `<select class="order-good">${goods.map((g) => option(g.id, g.name)).join('')}</select>` +
      `<select class="order-mode">${option('load', 'laden bis')}${option('unload', 'entladen')}</select>` +
      `<input class="order-amount" type="number" min="1" max="${capacity}" value="10">` +
      `<button class="small" data-action="add-order" data-stop="${i}">+</button></div>`
    );
  });
  const dockable = game.world.territories.filter((t) => game.discovered.includes(t.id) && canDockAt(game, t.id));
  return (
    '<h4>Handelsroute</h4>' +
    (stops.join('') || '<p class="hint">Noch keine Halte.</p>') +
    `<div><select class="stop-territory">${dockable.map((t) => option(t.id, t.name)).join('')}</select> ` +
    '<button data-action="add-stop">Halt hinzufügen</button></div>' +
    `<button data-action="toggle-route">${route.active ? 'Route anhalten' : 'Route starten'}</button>` +
    (route.problem ? `<p class="bad">${route.problem}</p>` : '')
  );
}

// Hinweis und Knopf zum Besiedeln, wenn das Schiff an einer unbesiedelten Insel liegt.
function settleSection(game, transport) {
  const targets = settleTargets(game, transport);
  if (!targets.length || isMoving(transport)) {
    return '<p class="hint">Besiedeln: Holz laden, an eine entdeckte, unbesiedelte Insel fahren, dann hier «Hafen bauen».</p>';
  }
  const harbor = game.data.buildings.find((b) => b.harbor);
  const cost = Object.entries(harbor.cost)
    .map(([id, n]) => `${n} ${id === 'coins' ? 'Münzen' : game.data.goodById[id].name}`)
    .join(', ');
  return (
    `<h4>Insel besiedeln</h4><p>${targets.map((t) => t.name).join(', ')} ist noch unbesiedelt. ` +
    `Ein Hafen kostet ${cost}; Waren kommen aus der Ladung, Münzen aus der Kasse.</p>` +
    '<button data-action="settle">Hafen hier bauen</button>'
  );
}

export function shipInfo(game, transport, goods) {
  const type = game.data.transportById[transport.type];
  const dock = dockedAt(game, transport);
  const cargo = Object.entries(transport.cargo)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${goods.find((g) => g.id === id)?.name || id} ${n}`)
    .join(', ');
  return (
    `<h3>${type.name}</h3>` +
    `<p>${statusText(game, transport, dock)}</p>` +
    `<p>Ladung ${cargoTotal(transport)}/${type.capacity}${cargo ? `: ${cargo}` : ''}</p>` +
    (dock ? tradeTable(game, transport, dock, goods) : settleSection(game, transport)) +
    routeEditor(game, transport, goods, type.capacity) +
    '<p class="hint">Rechtsklick aufs Meer: dorthin fahren (hält die Route an)</p>' +
    '<button data-action="close">Schliessen</button>'
  );
}

// Liest die Eingaben eines Routenhalts (Ware, Art, Menge) aus dem Formular.
export function readOrderForm(button) {
  const stop = button.closest('.stop');
  const mode = stop.querySelector('.order-mode').value;
  const amount = Math.max(1, Number(stop.querySelector('.order-amount').value) || 1);
  return {
    stopIndex: Number(stop.dataset.stop),
    good: stop.querySelector('.order-good').value,
    order: mode === 'unload' ? { unload: true } : { load: amount },
  };
}
