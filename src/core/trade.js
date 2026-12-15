// Anlegen, Laden und Entladen am eigenen Lager, Kaufen und Verkaufen beim Händler.
import { dockPoints, storageCapacity } from './game.js';
import { isMoving } from './transport.js';
import { distanceToRect } from './footprint.js';

export const cargoTotal = (transport) => Object.values(transport.cargo).reduce((sum, n) => sum + n, 0);
const freeSpace = (game, transport) => game.data.transportById[transport.type].capacity - cargoTotal(transport);

// Wo liegt das Transportmittel an? { territory, trader: bool, building } oder null.
export function dockedAt(game, transport) {
  if (isMoving(transport)) return null;
  const range = game.data.rules.dockRange;
  const px = transport.x - 0.5;
  const py = transport.y - 0.5;
  for (const b of dockPoints(game)) {
    if (distanceToRect(px, py, b.x, b.y, b.w, b.h) <= range) {
      return { territory: game.world.territories.find((t) => t.id === b.territoryId), trader: false, building: b };
    }
  }
  for (const territory of game.world.territories) {
    if (!territory.trader || !game.discovered.includes(territory.id)) continue;
    const post = traderPost(territory);
    if (distanceToRect(px, py, post.x, post.y, 1, 1) <= range) return { territory, trader: true };
  }
  return null;
}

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

export function loadGood(game, transport, good, amount) {
  const dock = dockedAt(game, transport);
  if (!dock) return { ok: false, moved: 0, reason: 'Das Schiff liegt nicht an Hafen oder Anlegestelle' };
  let n = Math.min(amount, freeSpace(game, transport));
  if (dock.trader) {
    const price = dock.territory.trader.sells[good];
    if (price === undefined) return { ok: false, moved: 0, reason: 'Der Händler verkauft diese Ware nicht' };
    n = Math.min(n, Math.floor(game.coins / price));
    game.coins -= n * price;
  } else {
    const stock = game.stock[dock.territory.id];
    const reserve = reserveOf(game, dock.territory.id, good);
    n = Math.min(n, Math.max(0, Math.floor(stock[good] - reserve)));
    stock[good] -= n;
    if (n <= 0 && reserve > 0 && stock[good] > 0) return { ok: false, moved: 0, reason: `Mindestbestand ${reserve} bleibt im Lager` };
  }
  if (n > 0) addCargo(transport, good, n);
  return { ok: n > 0, moved: n, reason: n > 0 ? undefined : 'Nichts zu laden' };
}

// Waren von Bord geben: am eigenen Lager entladen, beim Händler verkaufen.
export function unloadGood(game, transport, good, amount) {
  const dock = dockedAt(game, transport);
  if (!dock) return { ok: false, moved: 0, reason: 'Das Schiff liegt nicht an Hafen oder Anlegestelle' };
  let n = Math.min(amount, transport.cargo[good] || 0);
  if (dock.trader) {
    const price = dock.territory.trader.buys[good];
    if (price === undefined) return { ok: false, moved: 0, reason: 'Der Händler kauft diese Ware nicht' };
    game.coins += n * price;
  } else {
    const stock = game.stock[dock.territory.id];
    n = Math.min(n, Math.max(0, storageCapacity(game, dock.territory.id) - Math.floor(stock[good])));
    stock[good] += n;
  }
  if (n > 0) addCargo(transport, good, -n);
  return { ok: n > 0, moved: n, reason: n > 0 ? undefined : 'Nichts zu entladen' };
}
