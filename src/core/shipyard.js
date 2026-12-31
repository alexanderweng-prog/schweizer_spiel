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
  // Baut die Werft schon (oder wartet ein Auftrag auf Material), kommt der neue in die Warteliste.
  // Bezahlt wird erst bei Baubeginn.
  if (shipyard.order || queue.length) {
    if (queue.length >= max) return { ok: false, reason: `Warteliste voll (höchstens ${max})` };
    shipyard.queue = [...queue, typeId];
    return { ok: true, queued: true };
  }
  if (!shipyard.connected) return { ok: false, reason: 'Keine Wegverbindung zu Hafen oder Lager' };
  if (!startOrder(game, shipyard, typeId)) return { ok: false, reason: 'Baumaterial fehlt' };
  return { ok: true, queued: false };
}

// Beginnt einen Bau, wenn das Material im Inselvorrat liegt, und bezahlt ihn.
function startOrder(game, shipyard, typeId) {
  const stock = game.stock[shipyard.territoryId];
  const cost = game.data.transportById[typeId].cost;
  if (Object.keys(missingFor(game, stock, cost)).length) return false;
  pay(game, stock, cost);
  shipyard.order = { type: typeId, progress: 0 };
  return true;
}

// Bricht einen Auftrag ab: index -1 = der laufende Bau (Kosten zurück), sonst Platz in der Warteliste (noch nicht bezahlt).
export function cancelOrder(game, shipyard, index) {
  const queue = shipyard.queue || [];
  const typeId = index < 0 ? shipyard.order?.type : queue[index];
  if (!typeId) return { ok: false, reason: 'Kein solcher Auftrag' };
  if (index < 0) {
    pay(game, game.stock[shipyard.territoryId], game.data.transportById[typeId].cost, -1);
    shipyard.order = null;
  } else shipyard.queue = queue.filter((_, i) => i !== index);
  return { ok: true };
}

// Wartet die Werft auf Material für den ersten Auftrag der Warteliste? (für die Anzeige)
export function waitingForMaterial(shipyard) {
  return !shipyard.order && !!shipyard.queue?.length;
}

// Nächsten Auftrag aus der Warteliste beginnen, sobald die Werft frei ist und das Material da ist.
function startNext(game, shipyard) {
  if (shipyard.order || !shipyard.queue?.length || shipyard.paused || shipyard.site || !shipyard.connected) return;
  if (startOrder(game, shipyard, shipyard.queue[0])) shipyard.queue = shipyard.queue.slice(1);
}

// Gibt die fertig gebauten Transportmittel zurück.
export function updateShipyards(game, dt) {
  const built = [];
  for (const b of game.buildings) {
    startNext(game, b);
    if (!b.order || b.paused || b.wrecked) continue;
    b.order.progress += dt / game.data.transportById[b.order.type].buildTime;
    if (b.order.progress >= 1) {
      built.push(addTransport(game, b.order.type, Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2)));
      b.order = null;
      startNext(game, b);
    }
  }
  return built;
}
