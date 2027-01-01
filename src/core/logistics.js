// Logistik: Baustellen, Ein- und Ausgangslager der Betriebe und Karren, die Waren über die Wege fahren.
// Der Inselvorrat (game.stock) ist der Inhalt aller Lager einer Insel; Häuser und Schiffe nutzen ihn direkt.
// Karren gehören zu einem Lager (Feld `carts` in data/buildings.json), starten dort und kehren dorthin zurück.
import { edgeTilesOf } from './footprint.js';
import { tileKey } from './network.js';
import { cartsOf, storageCapacity } from './game.js';

export const logisticsOn = (game) => !!game.data.rules.logistics?.enabled;
const rules = (game) => game.data.rules.logistics;
const typeOf = (game, b) => game.data.buildingById[b.type];
const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const goodsOf = (cost) => Object.fromEntries(Object.entries(cost || {}).filter(([id]) => id !== 'coins'));

// Bauzeit in Sekunden: `buildTime` des Gebäudes oder nach Grundfläche.
export function buildTime(game, type) {
  const r = rules(game);
  return type.buildTime ?? Math.max(r.minBuildSeconds, r.buildSecondsPerTile * type.size[0] * type.size[1]);
}

// Neue Baustelle: Material kommt per Karren, danach läuft die Bauzeit. Wege brauchen keine Baustelle.
export function startSite(game, building) {
  const type = typeOf(game, building);
  building.site = { goods: goodsOf(type.cost), delivered: {}, progress: 0 };
  if (type.tier) building.residents = 0;
}

// Wie viel einer Ware fehlt der Baustelle noch (ohne Rücksicht auf unterwegs befindliche Karren)?
const siteMissing = (b, good) => (b.site.goods[good] || 0) - (b.site.delivered[good] || 0);
export const siteReady = (b) => Object.keys(b.site.goods).every((g) => siteMissing(b, g) <= 0);

// Grösse der Lager am Betrieb: Ausgang mindestens `outputStore`, Eingang `inputCycles` Arbeitsgänge.
export const outputCapacity = (game, n) => Math.max(rules(game).outputStore, 2 * n);
export const inputTarget = (game, n) => n * rules(game).inputCycles;

function finishSite(game, building) {
  const type = typeOf(game, building);
  delete building.site;
  if (type.tier) building.residents = game.data.tierById[type.tier].baseResidents;
  return building;
}

// Baustellen voranbringen. Gibt die fertigen Gebäude zurück; danach muss das Wegnetz neu berechnet werden.
export function updateSites(game, dt) {
  const done = [];
  for (const b of game.buildings) {
    if (!b.site || !siteReady(b)) continue;
    b.site.progress += dt / buildTime(game, typeOf(game, b));
    if (b.site.progress >= 1) done.push(finishSite(game, b));
  }
  return done;
}

// Abriss einer Baustelle: Geliefertes geht zurück in den Inselvorrat.
export function refundSite(game, building) {
  const stock = game.stock[building.territoryId];
  for (const [good, n] of Object.entries(building.site.delivered)) stock[good] += n;
}

// ---- Wege: Breitensuche über Wegkacheln -------------------------------------------------------

const NEIGHBORS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// Abstände und Vorgänger von einem Gebäude aus über das Wegnetz. Zwischengespeichert, bis sich das Netz ändert.
function searchFrom(game, from) {
  const cache = (game.pathCache ??= { version: -1, maps: new Map() });
  if (cache.version !== game.netVersion) Object.assign(cache, { version: game.netVersion, maps: new Map() });
  // Je Gebiet gültig, bis sich dort das Wegnetz ändert (`roadVersions`, src/core/network.js).
  const version = game.roadVersions?.[from.territoryId] || 0;
  const hit = cache.maps.get(from.id);
  if (hit?.version === version) return hit;
  const dist = new Map();
  const prev = new Map();
  const queue = [];
  for (const t of edgeTilesOf(from.x, from.y, from.w, from.h)) {
    const key = tileKey(t.x, t.y);
    if (!isRoad(game, key) || dist.has(key)) continue;
    dist.set(key, 1);
    queue.push(t);
  }
  for (let head = 0; head < queue.length; head++) {
    const t = queue[head];
    const d = dist.get(tileKey(t.x, t.y));
    for (const [dx, dy] of NEIGHBORS) {
      const n = { x: t.x + dx, y: t.y + dy };
      const key = tileKey(n.x, n.y);
      if (dist.has(key) || !isRoad(game, key)) continue;
      dist.set(key, d + 1);
      prev.set(key, t);
      queue.push(n);
    }
  }
  const result = { dist, prev, version };
  cache.maps.set(from.id, result);
  return result;
}

const isRoad = (game, key) => {
  const b = game.occupancy.get(key);
  return !!b && typeOf(game, b).road;
};

// Wegstrecke zwischen zwei Gebäuden: { length, points } oder null (nicht verbunden).
// Gebäude, die sich direkt berühren, sind ohne Weg verbunden.
export function route(game, from, to) {
  if (from === to) return { length: 0, points: [] };
  const touching = edgeTilesOf(to.x, to.y, to.w, to.h).some((t) => game.occupancy.get(tileKey(t.x, t.y)) === from);
  if (touching) return { length: 1, points: [center(to)] };
  const { dist, prev } = searchFrom(game, from);
  let best = null;
  for (const t of edgeTilesOf(to.x, to.y, to.w, to.h)) {
    const d = dist.get(tileKey(t.x, t.y));
    if (d !== undefined && (!best || d < best.d)) best = { t, d };
  }
  if (!best) return null;
  const tiles = [best.t];
  for (let key = tileKey(best.t.x, best.t.y); prev.has(key); ) {
    const p = prev.get(key);
    tiles.unshift(p);
    key = tileKey(p.x, p.y);
  }
  return { length: best.d + 1, points: [...tiles.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 })), center(to)] };
}

// Nur die Länge (ohne Wegpunkte): wird sehr oft gebraucht, wenn Karren ihre nächste Aufgabe suchen.
// Das Ergebnis wird je Ziel bei der Suche gemerkt (gilt so lange wie sie, bis sich das Wegnetz ändert).
function distance(game, from, to) {
  if (from === to) return 0;
  const search = searchFrom(game, from);
  const known = (search.lengths ??= new Map()).get(to.id);
  if (known !== undefined) return known;
  const { dist } = search;
  let best = Infinity;
  let touching = false;
  forEachEdge(to, (x, y) => {
    const key = tileKey(x, y);
    if (game.occupancy.get(key) === from) touching = true;
    const d = dist.get(key);
    if (d !== undefined && d < best) best = d;
  });
  const length = touching ? 1 : best + 1;
  search.lengths.set(to.id, length);
  return length;
}

// Randkacheln eines Gebäudes ohne Zwischenliste.
function forEachEdge(b, fn) {
  for (let x = b.x; x < b.x + b.w; x++) {
    fn(x, b.y - 1);
    fn(x, b.y + b.h);
  }
  for (let y = b.y; y < b.y + b.h; y++) {
    fn(b.x - 1, y);
    fn(b.x + b.w, y);
  }
}

// ---- Karren ------------------------------------------------------------------------------------

// Jedes fertige Lager hat seine Karren; Karren verschwundener Lager geben ihre Ladung an den Vorrat.
function ensureCarts(game) {
  const homes = new Map(game.buildings.filter((b) => cartsOf(game, b) && !b.site).map((b) => [b.id, b]));
  game.carts = game.carts.filter((c) => {
    if (homes.has(c.home)) return true;
    if (c.cargo) game.stock[c.territoryId][c.cargo.good] += c.cargo.n;
    return false;
  });
  for (const home of homes.values()) {
    const count = game.carts.filter((c) => c.home === home.id).length;
    for (let i = count; i < cartsOf(game, home); i++) {
      game.carts.push({ id: game.nextId++, home: home.id, territoryId: home.territoryId, at: home.id, ...center(home), path: [], legs: [], cargo: null, wait: 0 });
    }
  }
}

// Was ist unterwegs? incoming: Waren auf dem Weg zu einem Gebäude; outgoing: bei einem Betrieb zur Abholung vorgemerkt.
function pending(game) {
  const incoming = new Map();
  const outgoing = new Map();
  const add = (map, id, good, n) => {
    const entry = map.get(id) || {};
    entry[good] = (entry[good] || 0) + n;
    map.set(id, entry);
  };
  for (const c of game.carts) {
    for (const leg of c.legs) {
      if (leg.action === 'load') add(outgoing, leg.to, leg.good, leg.n);
      if (leg.action === 'unload' && leg.good) add(incoming, leg.to, leg.good, leg.n);
    }
  }
  return { incoming, outgoing, add };
}

// Bedarf eines Gebäudes an einer Ware (Baustelle oder Eingangslager), abzüglich Unterwegs.
function demandsOf(game, b, incoming) {
  const result = [];
  const coming = incoming.get(b.id) || {};
  if (b.site) {
    for (const good of Object.keys(b.site.goods)) {
      const need = siteMissing(b, good) - (coming[good] || 0);
      if (need > 0) result.push({ good, need, site: true });
    }
    return result;
  }
  const type = typeOf(game, b);
  if (!type.production?.inputs || b.paused || !b.connected) return result;
  for (const [good, n] of Object.entries(type.production.inputs)) {
    const need = inputTarget(game, n) - ((b.input || {})[good] || 0) - (coming[good] || 0);
    if (need > 0) result.push({ good, need, site: false });
  }
  return result;
}

const available = (b, good, outgoing) => ((b.output || {})[good] || 0) - ((outgoing.get(b.id) || {})[good] || 0);

// Sucht eine Aufgabe für einen freien Karren an seinem Lager. Gibt true zurück, wenn er eine hat.
function assignJob(game, cart, home, state) {
  const cap = rules(game).cartCapacity;
  const stock = game.stock[cart.territoryId];
  // Wege haben weder Bedarf noch Waren: nicht mitzählen (spart viele Wegsuchen).
  const local = (state.local.get(cart.territoryId) || []).filter((b) => b !== home);
  const producers = local.filter((b) => !b.site && b.output && Object.values(b.output).some((n) => n > 0));
  const near = (list) =>
    list
      .map((b) => ({ b, d: distance(game, home, b) }))
      .filter((x) => x.d < Infinity)
      .sort((a, b) => a.d - b.d);

  // 1. Baustellen und Eingangslager beliefern: aus dem Lager oder direkt vom Betrieb, je nachdem was näher ist.
  // Nur Gebäude mit Bedarf brauchen eine Wegsuche.
  const targets = near(local.filter((b) => demandsOf(game, b, state.incoming).length)).map((x) => ({ ...x, demands: demandsOf(game, x.b, state.incoming) }));
  targets.sort((a, b) => (b.demands.some((d) => d.site) ? 1 : 0) - (a.demands.some((d) => d.site) ? 1 : 0) || a.d - b.d);
  for (const { b: target, d: fromHome, demands } of targets) {
    for (const { good, need } of demands) {
      const source = producers
        .filter((p) => p !== target && available(p, good, state.outgoing) >= 1)
        .map((p) => ({ p, d: distance(game, p, target) }))
        .filter((x) => x.d < Infinity && distance(game, home, x.p) < Infinity)
        .sort((a, b) => a.d - b.d)[0];
      const fromStock = Math.floor(stock[good]) >= 1;
      if (source && (!fromStock || source.d < fromHome)) {
        const n = Math.min(cap, need, Math.floor(available(source.p, good, state.outgoing)));
        return give(cart, state, [
          { to: source.p.id, action: 'load', good, n },
          { to: target.id, action: 'unload', good, n },
        ]);
      }
      if (fromStock) {
        const n = Math.min(cap, need, Math.floor(stock[good]));
        stock[good] -= n;
        cart.cargo = { good, n };
        return give(cart, state, [{ to: target.id, action: 'unload', good, n }]);
      }
    }
  }

  // 2. Volle Ausgangslager ins Lager holen, solange dort Platz ist.
  if (!state.capacity.has(cart.territoryId)) state.capacity.set(cart.territoryId, storageCapacity(game, cart.territoryId));
  const capacity = state.capacity.get(cart.territoryId);
  for (const { b: p } of near(producers)) {
    const type = typeOf(game, p);
    for (const [good, made] of Object.entries(type.production?.outputs || {})) {
      const have = Math.floor(available(p, good, state.outgoing));
      const threshold = Math.min(cap, outputCapacity(game, made) / 2);
      if (have < 1 || (have < threshold && p.status !== 'outputFull') || stock[good] >= capacity) continue;
      const n = Math.min(cap, have, Math.ceil(capacity - stock[good]));
      return give(cart, state, [
        { to: p.id, action: 'load', good, n },
        { to: home.id, action: 'unload', good, n },
      ]);
    }
  }
  return false;
}

function give(cart, state, legs) {
  cart.legs = [...legs];
  for (const leg of legs) {
    if (leg.action === 'load') state.add(state.outgoing, leg.to, leg.good, leg.n);
    if (leg.action === 'unload') state.add(state.incoming, leg.to, leg.good, leg.n);
  }
  return true;
}

// Gebäude nach Kennung: Jeder Karren braucht das mehrmals je Schritt, die Suche durch alle Gebäude war bei tausenden
// zu langsam. Verzeichnis je Gebäudeliste; ein Treffer wird über die Belegung geprüft (abgerissen = nicht mehr belegt).
const ID_INDEX = new WeakMap();
function byId(game, id) {
  const fresh = () => {
    const map = new Map(game.buildings.map((b) => [b.id, b]));
    ID_INDEX.set(game.buildings, map);
    return map;
  };
  const valid = (b) => b && (game.occupancy.get(tileKey(b.x, b.y)) === b || game.buildings.includes(b));
  const hit = (ID_INDEX.get(game.buildings) || fresh()).get(id);
  if (valid(hit)) return hit;
  const again = fresh().get(id);
  return valid(again) ? again : null;
}

// Ankunft: Laden beim Betrieb oder Abladen (Baustelle, Eingangslager, eigenes Lager = Inselvorrat).
function arrive(game, cart, leg) {
  const b = byId(game, leg.to);
  if (leg.action === 'load') {
    const n = Math.min(leg.n, Math.floor((b.output || {})[leg.good] || 0));
    b.output[leg.good] -= n;
    cart.cargo = n > 0 ? { good: leg.good, n } : null;
    // Weniger geladen als geplant: Rest der Fahrt anpassen.
    for (const next of cart.legs) if (next.good === leg.good) next.n = n;
    if (!n) cart.legs = [];
    return;
  }
  if (!cart.cargo) return;
  const { good, n } = cart.cargo;
  if (b.site) b.site.delivered[good] = (b.site.delivered[good] || 0) + n;
  else if (typeOf(game, b).warehouse) game.stock[cart.territoryId][good] += n;
  else (b.input ??= {})[good] = (b.input[good] || 0) + n;
  cart.cargo = null;
}

// Karren bewegen und neue Aufgaben verteilen.
export function updateCarts(game, dt) {
  ensureCarts(game);
  const state = pending(game);
  // Je Aufruf: Gebäude je Gebiet (ohne Wege, die weder Bedarf noch Waren haben) und Lagerkapazität.
  state.local = new Map();
  for (const b of game.buildings) {
    if (typeOf(game, b).road) continue;
    if (!state.local.has(b.territoryId)) state.local.set(b.territoryId, []);
    state.local.get(b.territoryId).push(b);
  }
  state.capacity = new Map();
  const speed = rules(game).cartSpeed;
  for (const cart of game.carts) {
    const home = byId(game, cart.home);
    if (!cart.legs.length && !cart.path.length) {
      if (cart.at !== cart.home) {
        // Zurück zum Lager; Ladung (z. B. nach abgerissenem Ziel) dort abgeben.
        cart.legs = [{ to: cart.home, action: 'unload', good: cart.cargo?.good, n: cart.cargo?.n || 0 }];
      } else {
        if (cart.cargo) arrive(game, cart, { to: cart.home, action: 'unload' });
        cart.wait -= dt;
        if (cart.wait > 0) continue;
        cart.wait = rules(game).idleRetry;
        if (!assignJob(game, cart, home, state)) continue;
        cart.wait = 0;
      }
    }
    if (!cart.path.length && cart.legs.length) startLeg(game, cart, home);
    let step = speed * dt;
    while (step > 0 && cart.path.length) {
      const target = cart.path[0];
      const d = Math.hypot(target.x - cart.x, target.y - cart.y);
      if (d <= step) {
        Object.assign(cart, target);
        cart.path.shift();
        step -= d;
      } else {
        cart.x += ((target.x - cart.x) * step) / d;
        cart.y += ((target.y - cart.y) * step) / d;
        step = 0;
      }
    }
    if (!cart.path.length && cart.legs.length && cart.legTarget === cart.legs[0].to) {
      const leg = cart.legs.shift();
      cart.at = leg.to;
      delete cart.legTarget;
      if (byId(game, leg.to)) arrive(game, cart, leg);
    }
  }
}

// Weg zum nächsten Ziel berechnen. Ist es weg oder nicht erreichbar, fährt der Karren zum Lager zurück.
function startLeg(game, cart, home) {
  const from = byId(game, cart.at) || home;
  const leg = cart.legs[0];
  const to = byId(game, leg.to);
  const path = to && route(game, from, to);
  if (path) {
    cart.path = path.points;
    cart.legTarget = leg.to;
    return;
  }
  // Ziel verschwunden oder abgeschnitten: Plan verwerfen, Ladung zurück ins Lager.
  const back = route(game, from, home);
  cart.legs = [{ to: home.id, action: 'unload' }];
  cart.legTarget = home.id;
  cart.path = back ? back.points : [];
  if (!back) Object.assign(cart, center(home), { at: home.id }); // abgeschnitten: Ware kommt trotzdem zurück
}
