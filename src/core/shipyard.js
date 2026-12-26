// Werft: baut Transportmittel aus dem Vorrat ihrer Insel.
import { missingFor, pay } from './game.js';
import { addTransport } from './transport.js';

// Warum ein Transportmittel noch nicht gebaut werden kann (`unlock.research` in data/transports.json), sonst null.
export function transportLock(game, type) {
  const id = type.unlock?.research;
  return id && !game.researched.includes(id) ? `braucht Forschung «${game.data.researchById[id].name}»` : null;
}

export function orderTransport(game, shipyard, typeId) {
  const type = game.data.transportById[typeId];
  if (!game.data.buildingById[shipyard.type].shipyard || !type.buildTime) return { ok: false, reason: 'Hier kann das nicht gebaut werden' };
  const lock = transportLock(game, type);
  if (lock) return { ok: false, reason: `${type.name} ${lock}` };
  if (shipyard.site) return { ok: false, reason: 'Die Werft ist noch im Bau' };
  const queue = shipyard.queue || [];
  const max = game.data.rules.shipyardQueue ?? 5;
  if (shipyard.order && queue.length >= max) return { ok: false, reason: `Warteliste voll (höchstens ${max})` };
  if (!shipyard.connected) return { ok: false, reason: 'Keine Wegverbindung zu Hafen oder Lager' };
  const stock = game.stock[shipyard.territoryId];
  if (Object.keys(missingFor(game, stock, type.cost)).length) return { ok: false, reason: 'Baumaterial fehlt' };
  // Bezahlt wird beim Bestellen, auch für die Warteliste; Abbrechen erstattet alles.
  pay(game, stock, type.cost);
  if (!shipyard.order) {
    shipyard.order = { type: typeId, progress: 0 };
    return { ok: true, queued: false };
  }
  shipyard.queue = [...queue, typeId];
  return { ok: true, queued: true };
}

// Bricht einen Auftrag ab: index -1 = der laufende Bau, sonst Platz in der Warteliste. Kosten zurück in den Vorrat.
export function cancelOrder(game, shipyard, index) {
  const queue = shipyard.queue || [];
  const typeId = index < 0 ? shipyard.order?.type : queue[index];
  if (!typeId) return { ok: false, reason: 'Kein solcher Auftrag' };
  pay(game, game.stock[shipyard.territoryId], game.data.transportById[typeId].cost, -1);
  if (index < 0) shipyard.order = null;
  else shipyard.queue = queue.filter((_, i) => i !== index);
  startNext(shipyard);
  return { ok: true };
}

// Nächsten Auftrag aus der Warteliste beginnen, wenn die Werft frei ist.
function startNext(shipyard) {
  if (shipyard.order || !shipyard.queue?.length) return;
  const [next, ...rest] = shipyard.queue;
  shipyard.order = { type: next, progress: 0 };
  shipyard.queue = rest;
}

// Gibt die fertig gebauten Transportmittel zurück.
export function updateShipyards(game, dt) {
  const built = [];
  for (const b of game.buildings) {
    if (!b.order || b.paused) continue;
    b.order.progress += dt / game.data.transportById[b.order.type].buildTime;
    if (b.order.progress >= 1) {
      built.push(addTransport(game, b.order.type, Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2)));
      b.order = null;
      startNext(b);
    }
  }
  return built;
}
