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
  if (shipyard.order) return { ok: false, reason: 'Die Werft baut bereits' };
  if (!shipyard.connected) return { ok: false, reason: 'Keine Wegverbindung zu Hafen oder Lager' };
  const stock = game.stock[shipyard.territoryId];
  if (Object.keys(missingFor(game, stock, type.cost)).length) return { ok: false, reason: 'Baumaterial fehlt' };
  pay(game, stock, type.cost);
  shipyard.order = { type: typeId, progress: 0 };
  return { ok: true };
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
    }
  }
  return built;
}
