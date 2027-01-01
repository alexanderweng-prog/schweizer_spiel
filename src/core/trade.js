// Anlegen, Laden und Entladen am eigenen Lager, Kaufen und Verkaufen beim Händler.
import { dockPoints, storageCapacity } from './game.js';
import { isMoving } from './transport.js';
import { distanceToRect } from './footprint.js';
import { rivalMarket, tradeWithRival } from './rivals.js';
import { traderMarket, traderTrade } from './market.js';

export const cargoTotal = (transport) => Object.values(transport.cargo).reduce((sum, n) => sum + n, 0);
// Tank für Brennstoff (`fuel`) und Munition (`weapon.ammo`): bis `tank` Einheiten liegen ausserhalb des Laderaums.
export function tankOf(game, transport, good) {
  const type = game.data.transportById[transport.type];
  return [type.fuel, type.weapon?.ammo].reduce((sum, s) => sum + (s?.good === good ? s.tank : 0), 0);
}

// Belegter Laderaum: Ladung ohne den Inhalt der Tanks (was über den Tank hinausgeht, zählt als Ladung).
export const usedSpace = (game, transport) =>
  Object.entries(transport.cargo).reduce((sum, [good, n]) => sum + Math.max(0, n - tankOf(game, transport, good)), 0);

export const freeSpace = (game, transport) => game.data.transportById[transport.type].capacity - usedSpace(game, transport);

// Platz für eine Ware: freier Laderaum plus, was im Tank dieser Ware noch fehlt.
const roomFor = (game, transport, good) =>
  Math.max(0, freeSpace(game, transport)) + Math.max(0, tankOf(game, transport, good) - (transport.cargo[good] || 0));

// Wo liegt das Transportmittel an? { territory, trader: bool, building, store } oder null.
// store: an einem Tor das Tal dahinter, dessen Lager das Schiff hier beliefern kann.
export function dockedAt(game, transport) {
  if (isMoving(transport)) return null;
  // An einem Ort ausserhalb der Karte (z. B. Rheintor): Markt und Lager dahinter.
  if (transport.away) {
    const territory = game.world.territories.find((t) => t.id === transport.away);
    return { territory, trader: !!territory.trader, market: territory.trader && traderMarket(game, territory), store: storeOf(game, territory) };
  }
  const range = game.data.rules.dockRange;
  const px = transport.x - 0.5;
  const py = transport.y - 0.5;
  for (const b of dockPoints(game)) {
    if (distanceToRect(px, py, b.x, b.y, b.w, b.h) <= range) {
      return { territory: game.world.territories.find((t) => t.id === b.territoryId), trader: false, building: b };
    }
  }
  for (const territory of game.world.territories) {
    if (!territory.trader || territory.offMap || !game.discovered.includes(territory.id)) continue;
    const post = traderPost(territory);
    if (distanceToRect(px, py, post.x, post.y, 1, 1) <= range) return { territory, trader: true, market: traderMarket(game, territory), store: storeOf(game, territory) };
  }
  // Hafen eines Konkurrenten (src/core/rivals.js): Markt mit Preisen nach seinem Vorrat.
  for (const rival of game.rivals || []) {
    for (const b of dockPoints(rival)) {
      if (!game.data.buildingById[b.type].harbor || b.wrecked || !game.discovered.includes(b.territoryId)) continue;
      if (distanceToRect(px, py, b.x, b.y, b.w, b.h) > range) continue;
      const territory = game.world.territories.find((t) => t.id === b.territoryId);
      return { territory, trader: true, rival, building: b, market: rivalMarket(game, rival, territory), store: null };
    }
  }
  return null;
}

// Lager hinter einem Tor: das Tal, sobald es entdeckt ist.
function storeOf(game, territory) {
  const id = territory.gate?.territory;
  return id && game.discovered.includes(id) ? game.world.territories.find((t) => t.id === id) : null;
}

// Mit wem wird getauscht? Markt (Händler) oder ein Lager (eigenes oder das Tal hinter einem Tor).
// useStore: an einem Tor ins Lager des Tals laden bzw. aus ihm entladen statt kaufen/verkaufen.
const storeFor = (dock, useStore) => (dock.trader ? (useStore ? dock.store : null) : dock.territory);

// Der Händlerposten steht am Küstenplatz des Gebiets (Weltkoordinaten).
export const traderPost = (territory) => ({ x: territory.x + territory.start.x, y: territory.y + territory.start.y });

function addCargo(transport, good, n) {
  transport.cargo[good] = (transport.cargo[good] || 0) + n;
  if (transport.cargo[good] <= 0) delete transport.cargo[good];
}

// Waren an Bord nehmen: am eigenen Lager laden, beim Händler kaufen. Ergebnis: { ok, moved, reason }.
// Mindestbestand: so viel einer Ware dürfen Schiffe auf einer Insel nicht laden (game.reserves[insel][ware]).
export const reserveOf = (game, territoryId, good) => game.reserves[territoryId]?.[good] || 0;

export function setReserve(game, territoryId, good, amount) {
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  game.reserves[territoryId] ??= {};
  if (n > 0) game.reserves[territoryId][good] = n;
  else delete game.reserves[territoryId][good];
}

export function loadGood(game, transport, good, amount, { useStore = false } = {}) {
  const dock = dockedAt(game, transport);
  if (!dock) return { ok: false, moved: 0, reason: 'Das Schiff liegt nicht an Hafen oder Anlegestelle' };
  let n = Math.min(amount, roomFor(game, transport, good));
  const store = storeFor(dock, useStore);
  if (!store) {
    const price = dock.market.sells[good];
    if (dock.market.closed) return { ok: false, moved: 0, reason: `${dock.market.name} handelt nicht mit dir` };
    if (price === undefined) return { ok: false, moved: 0, reason: 'Der Händler verkauft diese Ware nicht' };
    n = Math.min(n, Math.floor(game.coins / price), dock.market.available?.[good] ?? Infinity);
    game.coins -= n * price;
    if (dock.rival && n > 0) tradeWithRival(game, dock.rival, dock.territory, good, n, price, true);
    else if (n > 0) traderTrade(game, dock.territory, good, n, true);
  } else {
    const stock = game.stock[store.id];
    const reserve = reserveOf(game, store.id, good);
    n = Math.min(n, Math.max(0, Math.floor(stock[good] - reserve)));
    stock[good] -= n;
    if (n <= 0 && reserve > 0 && stock[good] > 0) return { ok: false, moved: 0, reason: `Mindestbestand ${reserve} bleibt im Lager` };
  }
  if (n > 0) addCargo(transport, good, n);
  return { ok: n > 0, moved: n, reason: n > 0 ? undefined : 'Nichts zu laden' };
}

// Waren von Bord geben: am eigenen Lager entladen, beim Händler verkaufen.
export function unloadGood(game, transport, good, amount, { useStore = false } = {}) {
  const dock = dockedAt(game, transport);
  if (!dock) return { ok: false, moved: 0, reason: 'Das Schiff liegt nicht an Hafen oder Anlegestelle' };
  let n = Math.min(amount, transport.cargo[good] || 0);
  const store = storeFor(dock, useStore);
  if (!store) {
    const price = dock.market.buys[good];
    if (dock.market.closed) return { ok: false, moved: 0, reason: `${dock.market.name} handelt nicht mit dir` };
    if (price === undefined) return { ok: false, moved: 0, reason: 'Der Händler kauft diese Ware nicht' };
    if (dock.rival) n = Math.min(n, dock.market.wanted[good], Math.floor(Math.max(0, dock.rival.coins) / price));
    game.coins += n * price;
    if (dock.rival && n > 0) tradeWithRival(game, dock.rival, dock.territory, good, n, price, false);
    else if (n > 0) traderTrade(game, dock.territory, good, n, false);
  } else {
    const stock = game.stock[store.id];
    n = Math.min(n, Math.max(0, storageCapacity(game, store.id) - Math.floor(stock[good])));
    stock[good] += n;
  }
  if (n > 0) addCargo(transport, good, -n);
  return { ok: n > 0, moved: n, reason: n > 0 ? undefined : 'Nichts zu entladen' };
}
