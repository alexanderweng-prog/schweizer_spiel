// Fenster «Handelsrouten»: alle Routen, eine davon bearbeiten (Name, Halte, Anweisungen, Schiffe).
import { canDockAt, routeById, routeGoods, shipsOn } from '../core/route.js';
import { ownerOf } from '../core/rivals.js';

// Namen tippt der Spieler selbst; vor dem Einsetzen ins HTML entschärfen.
export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const option = (value, label, selected = false) => `<option value="${value}"${selected ? ' selected' : ''}>${label}</option>`;
const territoryName = (game, id) => game.world.territories.find((t) => t.id === id).name;

function routeState(route) {
  if (route.problem) return `<span class="bad">${route.problem}</span>`;
  return route.active ? '<span class="good">läuft</span>' : '<span class="hint">angehalten</span>';
}

function stopsEditor(game, route, goods) {
  const goodName = (id) => goods.find((g) => g.id === id)?.name || id;
  const capacity = Math.max(...game.data.transports.map((t) => t.capacity));
  const stops = route.stops.map((stop, i) => {
    const orders = Object.entries(stop.orders).map(
      ([good, order]) =>
        `<li>${goodName(good)}: ${order.unload ? 'entladen' : `laden bis ${order.load}`} ` +
        `<button class="small" data-route-action="remove-order" data-stop="${i}" data-good="${good}">×</button></li>`,
    );
    return (
      `<div class="stop" data-stop="${i}"><b>${i + 1}. ${territoryName(game, stop.territoryId)}</b> ` +
      `<button class="small" data-route-action="move-up" data-stop="${i}" ${i === 0 ? 'disabled' : ''} title="nach oben">↑</button>` +
      `<button class="small" data-route-action="move-down" data-stop="${i}" ${i === route.stops.length - 1 ? 'disabled' : ''} title="nach unten">↓</button>` +
      `<button class="small" data-route-action="remove-stop" data-stop="${i}" title="Halt entfernen">×</button>` +
      `<ul>${orders.join('')}</ul>` +
      `<select class="order-good">${goods.map((g) => option(g.id, g.name)).join('')}</select>` +
      `<select class="order-mode">${option('load', 'laden bis')}${option('unload', 'entladen')}</select>` +
      `<input class="order-amount" type="number" min="1" max="${capacity}" value="10">` +
      `<button class="small" data-route-action="add-order" data-stop="${i}">+</button></div>`
    );
  });
  const dockable = game.world.territories.filter((t) => (t.offMap || game.discovered.includes(t.id)) && canDockAt(game, t.id));
  return (
    '<h4>Halte</h4>' +
    (stops.join('') || '<p class="hint">Noch keine Halte. Eine Route braucht mindestens zwei.</p>') +
    `<div><select class="stop-territory">${dockable.map((t) => option(t.id, ownerOf(game, t) ? `${t.name} (${ownerOf(game, t).name})` : t.name)).join('')}</select> ` +
    '<button class="small" data-route-action="add-stop">Halt hinzufügen</button></div>'
  );
}

function shipsEditor(game, route) {
  const ships = shipsOn(game, route);
  const others = game.transports.filter((t) => t.routeId !== route.id);
  const assigned = ships.map((t) => {
    const next = route.stops[t.routeIndex % Math.max(1, route.stops.length)];
    const where = route.active && next ? ` <small>→ ${territoryName(game, next.territoryId)}</small>` : '';
    return `<li>${esc(t.name)}${where} <button class="small" data-route-action="unassign" data-ship="${t.id}">×</button></li>`;
  });
  const choices = others.map((t) => {
    const current = t.routeId != null ? ` (${esc(routeById(game, t.routeId)?.name)})` : '';
    return option(t.id, `${esc(t.name)}${current}`);
  });
  return (
    '<h4>Schiffe</h4>' +
    (assigned.length ? `<ul>${assigned.join('')}</ul>` : '<p class="hint">Noch kein Schiff zugeteilt.</p>') +
    (choices.length
      ? `<div><select class="assign-ship">${choices.join('')}</select> <button class="small" data-route-action="assign">Zuteilen</button></div>`
      : '')
  );
}

export function routeInfo(game, editRouteId, knownGoods) {
  const route = editRouteId != null && routeById(game, editRouteId);
  const list = game.routes.map((r) => {
    const ships = shipsOn(game, r).map((t) => esc(t.name));
    const stops = r.stops.map((s) => territoryName(game, s.territoryId)).join(' → ');
    return (
      `<li class="${route === r ? 'selected' : ''}"><b>${esc(r.name)}</b> · ${routeState(r)}<br>` +
      `<small>${stops || 'keine Halte'} · Schiffe: ${ships.join(', ') || 'keine'}</small><br>` +
      `<button class="small" data-route-action="edit" data-route="${r.id}">${route === r ? 'Zuklappen' : 'Bearbeiten'}</button></li>`
    );
  });
  const free = game.transports.filter((t) => t.routeId == null).map((t) => esc(t.name));
  const editor = route
    ? `<div class="route-editor"><h4>${esc(route.name)} bearbeiten</h4>` +
      `<div><input class="route-name" value="${esc(route.name)}" maxlength="24"> ` +
      '<button class="small" data-route-action="rename">Umbenennen</button></div>' +
      stopsEditor(game, route, routeGoods(game, knownGoods)) +
      shipsEditor(game, route) +
      `<p><button data-route-action="toggle">${route.active ? 'Route anhalten' : 'Route starten'}</button> ` +
      '<button data-route-action="delete">Route löschen</button></p></div>'
    : '';
  return (
    '<h3>Handelsrouten</h3>' +
    (list.length ? `<ul class="routes">${list.join('')}</ul>` : '<p class="hint">Noch keine Routen.</p>') +
    '<button data-route-action="new">Neue Route</button>' +
    editor +
    `<p class="hint">Schiffe ohne Route: ${free.join(', ') || 'keine'}</p>` +
    '<button data-route-action="close">Schliessen</button>'
  );
}

// Eingaben (gewählte Ware, Art, Menge, Ziel) über das Neuzeichnen retten.
const FIELDS = 'select, input';
const fieldKey = (field) => `${field.className}|${field.closest('[data-stop]')?.dataset.stop ?? ''}`;

export function saveFields(panel) {
  const values = new Map();
  for (const field of panel.querySelectorAll(FIELDS)) values.set(fieldKey(field), field.value);
  return values;
}

export function restoreFields(panel, values) {
  for (const field of panel.querySelectorAll(FIELDS)) {
    const value = values.get(fieldKey(field));
    if (value == null || field.classList.contains('route-name') || field.classList.contains('ship-name')) continue;
    if (field.tagName === 'SELECT' && ![...field.options].some((o) => o.value === value)) continue;
    field.value = value;
  }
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
