// Entscheidungen der Konkurrenten (src/core/rivals.js). Ein Konkurrent baut nach denselben Regeln wie der Spieler
// (canPlace, placeBuilding, upgradeHouse, startResearch), entscheidet aber selbst, was er braucht:
// Arbeitskräfte (Wohnhäuser), Waren seiner Bewohner samt Vorstufen, Einrichtungen, Baumaterial, Forschung, Lager,
// Wachstum. Je Denkschritt höchstens ein Bau, ein Aufstieg und eine Forschung. Werte in data/rivals.json.
import { canPlace, hasHarbor, levelStatus, levelUp, missingFor, onMap, pay, placeBuilding, removeBuilding, setPaused, storageCapacity, territoryBlock } from './game.js';
import { edgeTilesOf, sizeOf, tilesOf } from './footprint.js';
import { efficiencyAt, tileKey } from './network.js';
import { localTier, workforceOf } from './workforce.js';
import { downgradeHouse, upgradeHouse, upgradeStatus } from './population.js';
import { activeServices } from './services.js';
import { isUnlocked, researchStatus, startResearch } from './progress.js';
import { moneyFlow } from './money.js';
import { countResources } from './fairness.js';
import { isFree, islandsOf, paceOf, rulesOf, travelTime } from './rivals.js';
import { canSail, freeCapacity, orderShips, shipGoods as shipNeeds, shipyardsOf, startVoyage, wantsMerchant } from './rivalShips.js';
import { piratesActive } from './pirates.js';
import { atWar } from './war.js';

// Bedrohung zur See: Piraten aktiv oder Krieg mit dem Spieler (dann Kriegsschiffe und Geschütze).
const threatened = (rival) => piratesActive(rival.base) || atWar(rival);
import { traderMarket } from './market.js';
import { isHostile } from './treaty.js';

const typeOf = (rival, b) => rival.data.buildingById[b.type];
const chainOf = (rival, tierId) => rival.data.tierById[tierId]?.map || 'home';
const onIsland = (rival, t) => rival.buildings.filter((b) => b.territoryId === t.id);

// Gebäudetypen, die der Konkurrent auf dieser Insel bauen darf.
const usable = (rival, t, type) => isUnlocked(rival, type) && onMap(rival, type, t.map) && !territoryBlock(rival, type, t.id);

// Wohnhaus der untersten Stufe dieser Karte (Heimat: Wohnhaus, Karibik: Hütte).
function houseType(rival, t) {
  const chain = t.map === 'home' ? 'home' : t.map;
  return rival.data.buildings.find((type) => type.tier && chainOf(rival, type.tier) === chain && usable(rival, t, type)) || null;
}

// Herstellung und Verbrauch je Ware pro Minute, mit Baustellen und voll belegten Häusern (so baut er vorausschauend).
export function balance(rival, t) {
  const made = {};
  const used = {};
  const add = (into, goods, f) => {
    for (const [id, n] of Object.entries(goods || {})) into[id] = (into[id] || 0) + n * f;
  };
  for (const b of onIsland(rival, t)) {
    const type = typeOf(rival, b);
    // Stillgelegte zählen mit: Sie sind Reserve und werden bei Bedarf wieder angestellt.
    if (type.production) {
      const f = (60 / type.production.time) * (b.efficiency || 0);
      add(made, type.production.outputs, f);
      add(used, type.production.inputs, f);
    }
    if (b.tier) for (const need of rival.data.tierById[b.tier].needs) add(used, { [need.good]: rival.data.tierById[b.tier].maxResidents * need.perResidentPerMinute }, 1);
  }
  return { made, used };
}

// Bedarf anderer eigener Inseln, die eine Ware nicht selbst herstellen können (z. B. Bananen ohne Ackerboden):
// Diese Insel stellt sie mit her, der Warenausgleich bringt sie hinüber. Ergebnis: Ware → Fehlbetrag pro Minute.
function foreignDemand(rival, t) {
  const result = {};
  for (const o of islandsOf(rival)) {
    if (o === t) continue;
    const bal = balance(rival, o);
    for (const [good, used] of Object.entries(bal.used)) {
      const deficit = used - (bal.made[good] || 0);
      if (deficit <= 0) continue;
      // Kann sie es selbst? Nicht, wenn kein Betrieb dafür geht oder zuletzt kein Platz dafür war.
      const local = rival.data.buildings.some((type) => type.production?.outputs?.[good] && !type.tier && usable(rival, o, type) && !(rival.ai.noSpot?.[`${o.id}/${type.id}`] > rival.time - 300));
      if (!local) result[good] = (result[good] || 0) + deficit;
    }
    // Baumaterial, das dort fehlt und nicht herzustellen ist (z. B. Holz ohne Wald): ein Grundbedarf (nur auf derselben Karte).
    if (o.map !== t.map) continue;
    for (const good of materials(rival, o)) {
      if ((rival.stock[o.id][good] || 0) >= 25 || bal.made[good] > 0) continue;
      const local = rival.data.buildings.some((type) => type.production?.outputs?.[good] && !type.tier && usable(rival, o, type) && !(rival.ai.noSpot?.[`${o.id}/${type.id}`] > rival.time - 300));
      if (!local) result[good] = (result[good] || 0) + 2;
    }
  }
  return result;
}

// Arbeitskräfte je Stufe, auch für Baustellen schon mitgerechnet. `own` = ohne Aushilfe höherer Stufen
// (für Hausbau und Aufstieg: die Aushilfe ist eine Überbrückung, die unterste Stufe soll trotzdem wachsen).
function workers(rival, t, { own = false } = {}) {
  const wf = workforceOf(rival, t.id);
  const result = {};
  for (const [tier, w] of Object.entries(wf)) result[tier] = { available: w.available - (own ? (w.helped || 0) - (w.lent || 0) : 0), needed: w.needed };
  // Baustellen und wegen Leutemangel stillgelegte Betriebe brauchen ihre Leute auch (sonst baut er sie nochmals).
  const held = new Set(rival.ai.held || []);
  for (const b of onIsland(rival, t)) {
    const w = typeOf(rival, b).workers;
    if (!w || !(b.site || held.has(b.id))) continue;
    const tier = localTier(rival, w.tier, t.id);
    (result[tier] ??= { available: 0, needed: 0 }).needed += w.count;
  }
  return result;
}

// Welcher Betrieb fehlt als Nächstes, damit die Ware hergestellt wird? Prüft Vorstufen (z. B. Lehm vor Ziegeln).
// Gibt einen Gebäudetyp zurück oder null. Fehlt ein Vorkommen auf der Insel, merkt er es sich für die Besiedlung.
function chainFor(rival, t, good, bal, depth = 0) {
  if (depth > 4) return null;
  const producers = rival.data.buildings.filter((type) => type.production?.outputs?.[good] && !type.tier);
  const fit = producers.filter((type) => usable(rival, t, type));
  if (!fit.length) {
    for (const type of producers) {
      if (isUnlocked(rival, type) && onMap(rival, type, t.map) && type.nearResource) rival.ai.wants[type.nearResource.id] = true;
    }
    return null;
  }
  const type = fit.find((p) => !p.production.inputs) || fit[0];
  return inputsFor(rival, t, type, bal, depth);
}

// Den Betrieb selbst oder zuerst eine fehlende Vorstufe.
function inputsFor(rival, t, type, bal, depth = 0) {
  const p = type.production;
  for (const [good, n] of Object.entries(p.inputs || {})) {
    const need = (n * 60) / p.time;
    if ((bal.made[good] || 0) - (bal.used[good] || 0) < need * 0.5) {
      const pre = chainFor(rival, t, good, bal, depth + 1);
      if (pre) return pre;
      if (!(bal.made[good] > 0)) return null; // Vorstufe unmöglich: diesen Betrieb nicht bauen
    }
  }
  return type;
}

// Küstenschutz (Küstenkanone, Geschützbatterie): Sind Piraten unterwegs und ist die Kasse über `coastGuns.richAbove`,
// will er auf jeder Insel bis `coastGuns.perIsland` Geschütze, das stärkste baubare zuerst. Gibt den Typ oder null.
const isGun = (type) => type.weapon && !type.harbor;
export function coastGunWanted(rival, t) {
  const r = rulesOf(rival).coastGuns;
  if (!r || !threatened(rival) || rival.coins < r.richAbove) return null;
  if (onIsland(rival, t).filter((b) => isGun(typeOf(rival, b))).length >= r.perIsland) return null;
  // Das stärkste, für das das Material da ist; sonst das billigste (die Batterie braucht mehr Kanonen und Stahl).
  const types = rival.data.buildings.filter((type) => isGun(type) && usable(rival, t, type));
  const ready = types.filter((type) => !Object.keys(missingFor(rival, rival.stock[t.id], type.cost)).length);
  return ready.pop() || types[0] || null;
}

// Wohin das nächste Geschütz soll: an die jüngste Stelle nahe der Insel (`coastGuns.spotRange`), an der Piraten ein
// Schiff von ihm angegriffen haben und die noch kein Geschütz abdeckt; sonst an den Hafen (dort legen seine Schiffe an).
export function gunSpot(rival, t) {
  const reach = rulesOf(rival).coastGuns.spotRange ?? 20;
  const guns = onIsland(rival, t).filter((b) => typeOf(rival, b).weapon);
  const covered = (p) => guns.some((b) => Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) <= typeOf(rival, b).weapon.range);
  const nearIsland = (p) => p.x > t.x - reach && p.x < t.x + t.width + reach && p.y > t.y - reach && p.y < t.y + t.height + reach;
  const spot = [...(rival.ai.pirateSpots || [])].reverse().find((p) => nearIsland(p) && !covered(p));
  if (spot) return { x: Math.floor(spot.x), y: Math.floor(spot.y), w: 1, h: 1 };
  return onIsland(rival, t).find((b) => typeOf(rival, b).harbor);
}

// Munition der Geschütze (Hafen, Küstenkanone …) dieser Insel, solange Piraten unterwegs sind: kauft er beim Händler.
export function ammoGoods(rival, t) {
  if (!threatened(rival)) return [];
  return [...new Set(onIsland(rival, t).map((b) => typeOf(rival, b).weapon?.ammo?.good).filter(Boolean))];
}

// Baumaterial: Waren in den Kosten der baubaren Gebäude und der möglichen Aufstiege dieser Insel.
// Geschütze zählen nur, wenn er gerade eines will (sonst baute er Kanonengiessereien auf Vorrat).
export function materials(rival, t) {
  const goods = new Set();
  const addCost = (cost) => Object.keys(cost || {}).forEach((g) => g !== 'coins' && goods.add(g));
  for (const type of rival.data.buildings) if (!isGun(type) && usable(rival, t, type)) addCost(type.cost);
  addCost(coastGunWanted(rival, t)?.cost);
  for (const h of onIsland(rival, t)) {
    const up = h.tier && rival.data.tierById[h.tier].upgrade;
    if (up && (!up.research || rival.researched.includes(up.research))) addCost(up.cost);
  }
  // Insel mit Werft: auch Schiffsbaumaterial, Kanonen, Pulver, Kohle (wenn er Schiffe will).
  if (shipyardsOf(rival).some((b) => b.territoryId === t.id)) for (const g of shipNeeds(rival, threatened(rival))) goods.add(g);
  return [...goods];
}

// Wünsche einer Insel in Reihenfolge: { type, near } (near: Gebäude, in dessen Nähe gebaut werden soll).
function wishes(rival, t) {
  const list = [];
  // Was gerade schon im Bau ist, wird nicht doppelt gewünscht (sonst stapeln sich Baustellen, bevor sie wirken).
  const sites = new Set(onIsland(rival, t).filter((b) => b.site).map((b) => b.type));
  const push = (type, near = null, urgent = false) =>
    type && !sites.has(type.id) && !list.some((w) => w.type === type && w.near === near) && list.push({ type, near, ...(urgent && { urgent }) });
  const houses = onIsland(rival, t).filter((b) => b.tier);
  const house = houseType(rival, t);
  const bal = balance(rival, t);
  // Was andere eigene Inseln nicht selbst herstellen können, zählt hier als Verbrauch mit.
  const foreign = foreignDemand(rival, t);
  for (const [good, n] of Object.entries(foreign)) bal.used[good] = (bal.used[good] || 0) + n;
  const stock = rival.stock[t.id];
  // 0. Baumaterial, das ausgeht (Vorrat klein und mehr Verbrauch als Herstellung): zuerst, sonst steht alles.
  const mats = materials(rival, t);
  const net = (good) => (bal.made[good] || 0) - (bal.used[good] || 0);
  for (const good of mats) if ((stock[good] || 0) < 10 && net(good) <= 3) push(chainFor(rival, t, good, bal));
  // 0b. Lager: wenn der Vorrat einer Ware fast voll ist, oder mehr Karren (Betriebe mit vollem Ausgangslager), nahe bei ihnen.
  const cap = storageCapacity(rival, t.id);
  const warehouse = rival.data.buildings.find((type) => type.warehouse && !type.harbor && usable(rival, t, type));
  const count = onIsland(rival, t).filter((b) => typeOf(rival, b).warehouse).length;
  const full = onIsland(rival, t).filter((b) => b.status === 'outputFull');
  const building = onIsland(rival, t).some((b) => b.site && typeOf(rival, b).warehouse);
  if (warehouse && !building && count < (rulesOf(rival).maxWarehouses ?? 16)) {
    if (full.length >= 3) push(warehouse, full[0]);
    else if (Object.values(stock).some((n) => n >= cap - 5)) push(warehouse);
  }
  // 0c. Werft, sobald Schiffbau erforscht ist und Schiffe fehlen (alle unterwegs): Ohne Schiffe kein Handel, kein
  // Warenausgleich, keine Besiedlung. Auf der ersten Insel mit Platz an der Küste (eine je Konkurrent).
  const yardType = rival.data.buildings.find((type) => type.shipyard && usable(rival, t, type));
  if (yardType && !rival.buildings.some((b) => b.type === yardType.id) && wantsMerchant(rival)) {
    const first = islandsOf(rival).find((o) => o.map === t.map && !(rival.ai.noSpot?.[`${o.id}/${yardType.id}`] > rival.time - 60));
    if (first === t) push(yardType);
  }
  // 1. Arbeitskräfte der untersten Stufe fehlen: Wohnhaus.
  const wf = workers(rival, t, { own: true });
  if (house) {
    const base = wf[house.tier] || { available: 0, needed: 0 };
    if (base.needed > base.available) push(house);
  }
  // 2. Waren der Bewohner.
  const tiers = [...new Set(houses.map((h) => h.tier))];
  const needed = new Set(tiers.flatMap((tierId) => rival.data.tierById[tierId].needs.map((n) => n.good)));
  for (const good of Object.keys(foreign)) needed.add(good);
  for (const good of needed) {
    if ((bal.made[good] || 0) < (bal.used[good] || 0)) push(chainFor(rival, t, good, bal));
  }
  // 3. Einrichtungen (Arztpraxis, Schule …) für Häuser ohne Versorgung.
  const served = new Set();
  for (const h of houses) {
    for (const sv of activeServices(rival, rival.data.tierById[h.tier])) {
      if (h.services?.[sv.id] || served.has(sv.id)) continue;
      served.add(sv.id);
      const type = sv.buildings.map((id) => rival.data.buildingById[id]).find((b) => usable(rival, t, b));
      if (!type || onIsland(rival, t).some((b) => b.type === type.id && b.site)) continue;
      // Steht schon eine in Reichweite (arbeitet aber nicht, z. B. ohne Schnaps), fehlt nicht das Gebäude, sondern die Ware.
      const near = onIsland(rival, t).some((b) => b.type === type.id && Math.hypot(b.x + b.w / 2 - (h.x + h.w / 2), b.y + b.h / 2 - (h.y + h.h / 2)) <= type.service.radius);
      if (near) {
        const pre = type.production && inputsFor(rival, t, type, bal);
        if (pre && pre !== type) push(pre, h);
        continue;
      }
      // Zuerst eine fehlende Vorstufe (z. B. Brennerei für die Arztpraxis), die Einrichtung selbst aber auch,
      // sobald ihre Waren überhaupt hergestellt werden (sonst ersetzt die Vorstufe sie immer wieder).
      if (type.production) push(inputsFor(rival, t, type, bal), h);
      const inputs = Object.keys(type.production?.inputs || {});
      if (inputs.every((g) => bal.made[g] > 0 || (stock[g] || 0) > 5)) push(type, h);
    }
  }
  // 3b. Abwehr dort, wo ein Ereignis (Brand, wilde Tiere, Diebstahl) zugeschlagen hat und keine Abwehr in Reichweite ist.
  for (const threat of [...(rival.ai.threats || [])]) {
    if (threat.territoryId !== t.id) continue;
    const def = rival.data.eventById[threat.type];
    const ids = [].concat(def?.defense?.building || []);
    // Nur gegen Ereignisse, die etwas zerstören oder stehlen oder mit `rivalDefense` (Randale); höchstens `maxDefense` je Art und Insel.
    const count = onIsland(rival, t).filter((b) => ids.includes(b.type)).length;
    if (!(def?.destroys || def?.steal || def?.rivalDefense) || count >= (rulesOf(rival).maxDefense || 3)) {
      rival.ai.threats.splice(rival.ai.threats.indexOf(threat), 1);
      continue;
    }
    const covered = onIsland(rival, t).some((b) => ids.includes(b.type) && Math.hypot(b.x + b.w / 2 - (threat.x + threat.w / 2), b.y + b.h / 2 - (threat.y + threat.h / 2)) <= def.defense.radius - 2);
    if (covered) {
      rival.ai.threats.splice(rival.ai.threats.indexOf(threat), 1);
      continue;
    }
    // Abwehr gegen Ereignisse mit `rivalDefense` (Randale) auch bei leerer Kasse: Sie legt Steuern und Betriebe lahm,
    // ohne Abwehr käme er nie mehr aus den Schulden.
    push(ids.map((id) => rival.data.buildingById[id]).find((type) => usable(rival, t, type)), threat, !!def.rivalDefense);
  }
  // 3c. Vorsorge: ab `preventFrom` Häusern eine Abwehr gegen zerstörende Ereignisse (Feuerwache) mitten in die Häuser.
  if (houses.length >= (rulesOf(rival).preventFrom || 12)) {
    for (const def of rival.data.events.filter((e) => e.destroys && e.defense)) {
      const ids = [].concat(def.defense.building);
      if (onIsland(rival, t).some((b) => ids.includes(b.type))) continue;
      push(ids.map((id) => rival.data.buildingById[id]).find((type) => usable(rival, t, type)), houses[Math.floor(houses.length / 2)]);
    }
  }
  // 3d. Küstenschutz am Hafen, wenn Piraten unterwegs sind und die Kasse reicht.
  const gun = coastGunWanted(rival, t);
  if (gun) push(gun, gunSpot(rival, t));
  // 3e. Krieg (src/core/conquest.js): eine Kaserne auf der ersten Insel (dort holen seine Kriegsschiffe Soldaten).
  const barracks = rival.data.buildings.find((type) => type.production?.outputs?.soldiers && usable(rival, t, type));
  if (barracks && atWar(rival) && islandsOf(rival)[0] === t && !onIsland(rival, t).some((b) => b.type === barracks.id)) push(inputsFor(rival, t, barracks, bal));
  // 4. Forschung: ein Forschungsbetrieb, sobald es etwas zu erforschen gibt.
  const researchable = rival.data.research.some((r) => !rulesOf(rival).skipResearch?.includes(r.id) && researchStatus(rival, r).state === 'available');
  // Je `research.perResidents` Einwohner ein weiterer Forschungsbetrieb, höchstens `research.max`.
  const rr = rulesOf(rival).research || { perResidents: 300, max: 3 };
  const studies = rival.buildings.filter((b) => typeOf(rival, b).production?.research).length;
  const residents = rival.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);
  if (researchable && studies < Math.min(rr.max, 1 + Math.floor(residents / rr.perResidents))) {
    const study = rival.data.buildings.find((type) => type.production?.research && usable(rival, t, type));
    if (study) push(inputsFor(rival, t, study, bal));
  }
  // 5. Baumaterial, das knapp ist und nicht hergestellt wird.
  for (const good of mats) {
    if ((stock[good] || 0) < 25 && net(good) < 1) push(chainFor(rival, t, good, bal));
  }
  // 7. Wachstum: neues Wohnhaus, wenn die Bewohner gut versorgt sind.
  const content = houses.every((h) => !h.connected || Object.values(h.satisfaction).every((s) => s >= 0.85));
  if (house && (content || houses.length < 4)) push(house); // Häuser kosten keinen Unterhalt und bringen Steuern
  return list;
}

// ---- Bauplatz suchen --------------------------------------------------------------------------------

// Strassenraster: Konkurrenten bauen Wege nur auf einem Raster (alle `grid` Kacheln, ausgerichtet am Hafen) und
// Gebäude nur dazwischen. So mauern sie ihr Wegnetz nicht ein, und jedes Feld zwischen den Strassen bleibt erreichbar.
function streets(rival, t) {
  const harbor = onIsland(rival, t).find((b) => typeOf(rival, b).harbor);
  // `grid`: Abstand der Strassen, eine Zahl oder [quer, längs] (längere Blöcke sparen Platz).
  const [gx, gy] = [].concat(rulesOf(rival).grid, rulesOf(rival).grid).slice(0, 2);
  const mod = (n, g) => ((n % g) + g) % g;
  // Ausrichtung: Strasse links und oben am Hafen; liegt dort beides nur im Wasser, rechts bzw. unten (sonst kommt kein Weg
  // vom Hafen weg, gesehen 23.12.2026 auf einer Startinsel).
  const land = (x, y) => {
    const tile = rival.tileAt(x, y);
    return tile?.territory === t && tile.terrain !== 'sea' && tile.terrain !== 'mountain';
  };
  const column = (x) => tilesOf(x, harbor.y, 1, harbor.h).some((p) => land(p.x, p.y));
  const row = (y) => tilesOf(harbor.x, y, harbor.w, 1).some((p) => land(p.x, p.y));
  const stuck = !column(harbor.x - 1) && !row(harbor.y - 1);
  const ox = stuck && column(harbor.x + harbor.w) ? harbor.x + harbor.w : harbor.x - 1;
  const oy = stuck && row(harbor.y + harbor.h) ? harbor.y + harbor.h : harbor.y - 1;
  return (x, y) => mod(x - ox, gx) === 0 || mod(y - oy, gy) === 0;
}

// Abstand jeder freien Strassenkachel zum Wegnetz (Anzahl neuer Wegkacheln), mit Vorgänger für den Weg.
export function networkField(rival, t) {
  const W = t.width;
  const H = t.height;
  const dist = new Int16Array(W * H).fill(-1);
  const prev = new Int32Array(W * H).fill(-1);
  const queue = [];
  const road = rival.data.buildings.find((b) => b.road);
  const street = streets(rival, t);
  for (const b of onIsland(rival, t)) {
    const type = typeOf(rival, b);
    if (!(type.road || type.warehouse) || b.site || !b.connected) continue;
    for (const p of tilesOf(b.x, b.y, b.w, b.h)) {
      const i = (p.y - t.y) * W + (p.x - t.x);
      dist[i] = 0;
      queue.push(i);
    }
  }
  const max = rulesOf(rival).maxRoad;
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    if (dist[i] >= max) continue;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (dist[n] !== -1 || !street(t.x + nx, t.y + ny)) continue;
      const tile = rival.tileAt(t.x + nx, t.y + ny);
      if (tile?.territory !== t || !road.terrain.includes(tile.terrain) || tile.terrain === 'mountain') continue;
      if (rival.occupancy.has(tileKey(t.x + nx, t.y + ny))) continue;
      dist[n] = dist[i] + 1;
      prev[n] = i;
      queue.push(n);
    }
  }
  return { dist, prev, W, street };
}

// Wegkacheln, um die Grundfläche anzuschliessen: { cost, path: [{x,y}] } oder null.
// Die Grundfläche darf keine Strassenkachel belegen.
function connection(rival, t, field, x, y, w, h) {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (field.street(x + dx, y + dy)) return null;
  let best = null;
  for (const e of edgeTilesOf(x, y, w, h)) {
    const lx = e.x - t.x;
    const ly = e.y - t.y;
    if (lx < 0 || ly < 0 || lx >= t.width || ly >= t.height) continue;
    const d = field.dist[ly * field.W + lx];
    if (d < 0 || (best && d >= best.d)) continue;
    best = { d, i: ly * field.W + lx };
  }
  if (!best) return null;
  const path = [];
  for (let i = best.i; field.dist[i] > 0; i = field.prev[i]) {
    path.push({ x: t.x + (i % field.W), y: t.y + Math.floor(i / field.W) });
  }
  return { cost: best.d, path };
}

const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

// Bester Bauplatz für einen Typ: nahe am Wegnetz, Häuser und Einrichtungen nahe der Mitte bzw. dem Ziel,
// Betriebe mit Rohstoff dort, wo viel davon ist; störende Betriebe weg von den Häusern.
export function findSpot(rival, t, type, near, { debt = false } = {}) {
  const field = networkField(rival, t);
  const harbor = onIsland(rival, t).find((b) => typeOf(rival, b).harbor);
  const focus = near ? centerOf(near) : centerOf(harbor);
  const houses = onIsland(rival, t).filter((b) => b.tier);
  const loud = onIsland(rival, t).filter((b) => typeOf(rival, b).nuisance);
  const candidates = [];
  for (const rotated of type.size[0] === type.size[1] ? [false] : [false, true]) {
    const { w, h } = sizeOf(type, rotated);
    for (let y = t.y; y < t.y + t.height - h; y++) {
      for (let x = t.x; x < t.x + t.width - w; x++) {
        const tile = rival.tileAt(x, y);
        if (tile?.territory !== t || rival.occupancy.has(tileKey(x, y))) continue;
        const d = Math.hypot(x + w / 2 - focus.x, y + h / 2 - focus.y);
        // Häuser und Einrichtungen bevorzugt nahe der Mitte (Abstand zählt in der Wertung), aber auf der ganzen Insel möglich.
        if (!type.nearResource && !(type.tier || type.service || near) && d > 40) continue;
        const conn = type.offshore ? { cost: 0, path: [] } : connection(rival, t, field, x, y, w, h);
        if (!conn) continue;
        let score = conn.cost * 2 + d * (type.nearResource ? 0.1 : 0.5);
        if (type.nearResource) score += (1 - efficiencyAt(rival, type, { x, y, w, h })) * 40;
        const c = { x: x + w / 2, y: y + h / 2 };
        if (type.nuisance) score += houses.filter((b) => Math.hypot(centerOf(b).x - c.x, centerOf(b).y - c.y) < 8).length * 4;
        if (type.tier) score += loud.filter((b) => Math.hypot(centerOf(b).x - c.x, centerOf(b).y - c.y) < 8).length * 4;
        candidates.push({ x, y, rotated, score, conn });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  // Betriebe mit Rohstoff: zuerst mindestens halbe Ausbeute, sonst wenigstens `minEfficiency` (besser als gar keiner).
  let fallback = null;
  for (const c of candidates.slice(0, 300)) {
    const check = canPlace(rival, type.id, c.x, c.y, c.rotated, { debt });
    if (!check.ok) continue;
    if (!type.nearResource || check.efficiency >= 0.5) return c;
    if (!fallback && check.efficiency >= (rulesOf(rival).minEfficiency ?? 0.25)) fallback = c;
  }
  return fallback;
}

// Kann er sich den Bau leisten? Material aus dem Inselvorrat, Münzen über der Reserve, Unterhalt tragbar.
function affordable(rival, t, type, flow, urgent = false) {
  const cost = type.cost;
  const goods = Object.fromEntries(Object.entries(cost).filter(([id]) => id !== 'coins'));
  if (Object.keys(missingFor(rival, rival.stock[t.id], goods)).length) return false;
  if (urgent) return true; // dringende Abwehr: Münzen und Unterhalt zählen nicht
  // Die Reserve gilt nur für Bauten, die Münzen kosten (Häuser bringen Geld und müssen auch bei leerer Kasse gehen).
  if (cost.coins && rival.coins - cost.coins < rulesOf(rival).coinReserve) return false;
  // Unterhalt: Die Kasse muss den neuen Fehlbetrag mindestens zehn Minuten tragen.
  const deficit = Math.max(0, -(flow.net - (type.upkeep || 0)));
  if (type.upkeep && rival.coins - (cost.coins || 0) < deficit * 10) return false;
  return true;
}

// Warum ein Wunsch gerade nicht gebaut wird (null = es geht). Für build und zur Prüfung in Probeläufen.
export function blockOf(rival, t, type, flow = moneyFlow(rival), urgent = false) {
  if (!affordable(rival, t, type, flow, urgent)) return 'cost';
  // Keine neuen Betriebe, wenn schon jetzt Leute dieser Stufe fehlen (erst Wohnhäuser).
  if (type.workers) {
    const w = workers(rival, t)[localTier(rival, type.workers.tier, t.id)] || { available: 0, needed: 0 };
    if (w.needed + type.workers.count > w.available + 10) return 'workers';
  }
  // Ohne Platz nicht jede Runde neu suchen, erst nach einer Minute wieder.
  if ((rival.ai.noSpot?.[`${t.id}/${type.id}`] || -Infinity) > rival.time - 60) return 'noSpot';
  return null;
}

// Platz schaffen: Findet eine Einrichtung (Arztpraxis, Schule …) auf voller Insel keinen Platz, reisst er ein oder
// zwei Wohnhäuser der untersten Stufe in ihrer Reichweite ab und baut sie dort hin (so viele Häuser gewinnen den Zugang).
// Für die Abwehr an einer Ereignisstelle (Polizeiwache gegen Randale, `near` ist dann kein Haus) dürfen es Häuser
// jeder Stufe sein: Dort stehen meist nur noch höhere Stufen, und die Randale kostet mehr als ein Haus.
function makeRoom(rival, t, type, near, { debt = false } = {}) {
  if (!type.service || !near) return null;
  const anyTier = !near.tier;
  // Sonst nur Häuser der untersten Stufe (ohne Vorstufe).
  const houses = onIsland(rival, t).filter((b) => b.tier && !b.site && (anyTier || !rival.data.tiers.some((x) => x.upgrade?.to === b.tier)));
  const reach = (b) => Math.hypot(b.x + b.w / 2 - (near.x + near.w / 2), b.y + b.h / 2 - (near.y + near.h / 2)) <= type.service.radius - 3;
  const sizes = type.size[0] === type.size[1] ? [false] : [false, true];
  for (const a of houses.filter(reach)) {
    // Das Haus allein oder mit dem Nachbarhaus darunter bzw. rechts daneben.
    const groups = [[a]];
    for (const b of houses) {
      if (b.x === a.x && b.y === a.y + a.h && b.w === a.w) groups.push([a, b]);
      if (b.y === a.y && b.x === a.x + a.w && b.h === a.h) groups.push([a, b]);
    }
    for (const group of groups) {
      const x0 = Math.min(...group.map((b) => b.x));
      const y0 = Math.min(...group.map((b) => b.y));
      const x1 = Math.max(...group.map((b) => b.x + b.w));
      const y1 = Math.max(...group.map((b) => b.y + b.h));
      for (const rotated of sizes) {
        const { w, h } = sizeOf(type, rotated);
        if (w > x1 - x0 || h > y1 - y0) continue;
        // Abreissen, prüfen, sonst wieder hinstellen.
        for (const b of group) removeBuilding(rival, b);
        if (canPlace(rival, type.id, x0, y0, rotated, { debt }).ok) return { x: x0, y: y0, rotated, conn: { path: [] } };
        for (const b of group) restore(rival, b);
      }
    }
  }
  return null;
}

// Ein eben entferntes Gebäude unverändert zurückstellen (nur für `makeRoom`).
function restore(rival, b) {
  rival.buildings.push(b);
  for (const p of tilesOf(b.x, b.y, b.w, b.h)) rival.occupancy.set(tileKey(p.x, p.y), b);
}

function build(rival, t, wish, flow) {
  const { type, near } = wish;
  if (blockOf(rival, t, type, flow, wish.urgent)) return false;
  const key = `${t.id}/${type.id}`;
  const debt = !!wish.urgent;
  const spot = findSpot(rival, t, type, near, { debt }) || makeRoom(rival, t, type, near, { debt });
  if (!spot) {
    (rival.ai.noSpot ??= {})[key] = rival.time;
    rival.ai.crowded = true; // kein Platz mehr: neue Insel suchen
    if (type.nearResource) rival.ai.wants[type.nearResource.id] = true; // Rohstoff erschöpft: Insel damit bevorzugen
    return false;
  }
  const result = placeBuilding(rival, type.id, spot.x, spot.y, spot.rotated, { debt });
  if (!result.ok) return false;
  const road = rival.data.buildings.find((b) => b.road);
  for (const p of spot.conn.path) placeBuilding(rival, road.id, p.x, p.y, false, { debt });
  return true;
}

// ---- Aufstieg, Forschung, Besiedlung, Warenausgleich ----------------------------------------------

// Ein Haus aufsteigen lassen, wenn danach noch genug Leute der alten Stufe arbeiten und die neue Stufe
// höchstens ein Bedürfnis hat, das auf der Insel nicht herzustellen ist.
function tryUpgrade(rival) {
  for (const t of islandsOf(rival)) {
    const bal = balance(rival, t);
    // Zuerst Häuser, bei denen die Einrichtungen der nächsten Stufe schon in Reichweite stehen: So bleiben die
    // höheren Stufen beisammen, und wenige Arztpraxen und Schulen reichen.
    const mine = onIsland(rival, t);
    const covered = (h) => {
      const to = rival.data.tierById[h.tier].upgrade?.to;
      if (!to) return 0;
      return activeServices(rival, rival.data.tierById[to]).filter((sv) => mine.some((b) => sv.buildings.includes(b.type) && !b.site
        && Math.hypot(b.x + b.w / 2 - (h.x + h.w / 2), b.y + b.h / 2 - (h.y + h.h / 2)) <= rival.data.buildingById[b.type].service.radius)).length;
    };
    const candidates = mine.filter((b) => b.tier && !b.site).map((h) => ({ h, c: covered(h) })).sort((a, b) => b.c - a.c).map((x) => x.h);
    let staff = null; // ändert sich erst mit einem Aufstieg (danach endet die Suche), also einmal je Insel rechnen
    for (const h of candidates) {
      if (!upgradeStatus(rival, h).ok) continue;
      const wf = (staff ??= workers(rival, t, { own: true }))[h.tier];
      if (wf && wf.available - h.residents < wf.needed) continue;
      const next = rival.data.tierById[rival.data.tierById[h.tier].upgrade.to];
      const impossible = next.needs.filter((n) => !(bal.made[n.good] > 0) && !rival.data.buildings.some((type) => type.production?.outputs?.[n.good] && usable(rival, t, type)));
      if (impossible.length > 1) continue;
      if (upgradeHouse(rival, h).ok) return true;
    }
  }
  return false;
}

// Rückbau gegen Leutemangel: Fehlen Arbeitskräfte einer Stufe deutlich, während die nächste Stufe viele übrig hat
// und kein Platz für neue Wohnhäuser ist, baut er ein Haus der höheren Stufe zurück (wie der Spieler es könnte).
function tryDowngrade(rival) {
  for (const t of islandsOf(rival)) {
    const house = houseType(rival, t);
    if (!house) continue;
    // Ohne Hausplatz schon bei kleinem Mangel; sonst erst bei grossem (neue Häuser füllen sich nicht, solange die
    // Bauern auch die Waren der Bürger herstellen müssen und zu wenige sind).
    const crowded = rival.ai.noSpot?.[`${t.id}/${house.id}`] > rival.time - 120;
    const { downgradeShort = 15, downgradeShortRoomy = 40 } = rulesOf(rival);
    const wf = workers(rival, t);
    for (const tier of rival.data.tiers) {
      const low = wf[tier.id];
      const next = tier.upgrade && wf[tier.upgrade.to];
      if (!low || !next || low.needed - low.available < (crowded ? downgradeShort : downgradeShortRoomy)) continue;
      const h = onIsland(rival, t).find((b) => b.tier === tier.upgrade.to && !b.site);
      if (!h || next.available - h.residents < next.needed + 10) continue;
      if (downgradeHouse(rival, h).ok) return true;
    }
  }
  return false;
}

// Ziele der Forschung: der nächste Zeitalterwechsel und die Forschung für den nächsten Hausaufstieg,
// jeweils mit allen Vorstufen. Sie gehen vor; für anderes wird nur geforscht, wenn kein Ziel möglich ist.
export function researchGoals(rival) {
  const goals = new Set();
  const add = (id) => {
    const r = rival.data.researchById[id];
    if (!r || goals.has(id) || rival.researched.includes(id)) return;
    goals.add(id);
    r.requires.forEach(add);
  };
  for (const id of new Set(rival.buildings.filter((b) => b.tier).map((b) => b.tier))) {
    const tier = rival.data.tierById[id];
    if (tier.upgrade?.research) add(tier.upgrade.research);
    // Einrichtungen der Stufe (für Bewohner und Aufstieg): die erste freischaltbare Fassung.
    for (const service of tier.services || []) {
      const types = service.buildings.map((b) => rival.data.buildingById[b]).filter(Boolean);
      if (types.some((type) => isUnlocked(rival, type))) continue;
      const first = types.find((type) => type.unlock?.research);
      if (first) add(first.unlock.research);
    }
  }
  const era = rival.data.research.find((r) => r.era === rival.era && r.advanceEra);
  if (era) add(era.id);
  return goals;
}

function tryResearch(rival) {
  const skip = rulesOf(rival).skipResearch || [];
  const open = rival.data.research.filter((x) => !skip.includes(x.id) && !rival.researched.includes(x.id));
  const goals = researchGoals(rival);
  // Ein Ziel, das nur auf Punkte wartet: sparen statt Nebensachen erforschen.
  const goal = open.find((x) => goals.has(x.id) && ['ready', 'available'].includes(researchStatus(rival, x).state));
  const r = goal || open.find((x) => researchStatus(rival, x).state === 'ready');
  return !!r && researchStatus(rival, r).state === 'ready' && startResearch(rival, r.id).ok;
}

// Höchstzahl Inseln: Zahl oder je Zeitalter des Konkurrenten ({ medieval: 4, … }, späteres Zeitalter erbt).
// Ohne Angabe keine Grenze (Wunsch Nutzer 31.12.2026: Grenze für die Konkurrenten aufgehoben).
export function maxIslands(rival) {
  // Eigene Höchstzahl am Konkurrenten (z. B. Karibik: dort forscht er nicht, das Zeitalter bleibt).
  const own = rulesOf(rival).list.find((r) => r.id === rival.id)?.maxIslands;
  if (own) return own;
  const m = rulesOf(rival).settle.maxIslands;
  if (m == null) return Infinity;
  if (typeof m === 'number') return m;
  let n = 0;
  for (const era of rival.data.eras) {
    if (m[era.id] !== undefined) n = m[era.id];
    if (era.id === rival.era) break;
  }
  return n;
}

// Neue Insel besiedeln: Zufallsinseln immer, Themeninseln erst ab dem Zeitalter `themedFromEra` des Spielers.
// Bevorzugt Inseln mit einem Vorkommen, das ihm fehlt, sonst die nächste. Die Fahrt dauert nach Entfernung.
export function trySettle(rival) {
  const s = rulesOf(rival).settle;
  // Kolonien auf anderen Karten zählen nicht mit (`tryColony`).
  const own = islandsOf(rival).filter((t) => t.map === rival.map);
  const pending = rival.ai.voyages.some((v) => v.settle);
  if (pending || own.length >= maxIslands(rival) || rival.time < rival.ai.nextSettle) return null;
  if (!rival.ai.crowded && !Object.keys(rival.ai.wants).length) return null;
  // Kosten müssen da sein; die Ladung (`carry`) nimmt er mit, soweit vorhanden. Ausgangsinsel: die erste eigene Insel
  // mit dem Material (ist die Hauptinsel voll, fehlt dort oft Holz).
  const cost = Object.fromEntries(Object.entries(s.cost).filter(([g]) => g !== 'coins'));
  const home = own.find((t) => !Object.keys(missingFor(rival, rival.stock[t.id], cost)).length);
  if (!home || rival.coins < (s.cost.coins || 0) + rulesOf(rival).coinReserve) return null;
  const stock = rival.stock[home.id];
  const carry = {};
  for (const [g, n] of Object.entries(s.carry)) carry[g] = Math.max(0, Math.min(n, Math.floor((stock[g] || 0) - (cost[g] || 0))));
  const goods = { ...cost };
  for (const [g, n] of Object.entries(carry)) goods[g] = (goods[g] || 0) + n;
  const eraIndex = (id) => rival.data.eras.findIndex((e) => e.id === id);
  const themedOk = eraIndex(rival.base.era) >= eraIndex(s.themedFromEra);
  const options = rival.world.territories.filter((t) => t.map === home.map && isFree(rival.base, t, rival) && (t.random || themedOk));
  if (!options.length) return null;
  const wanted = Object.keys(rival.ai.wants);
  // Wettlauf um Inseln: seltene Vorkommen (`settle.rare`, Wert je Vorkommen) ziehen ihn an, auch ohne akuten Bedarf.
  const rare = s.rare || {};
  const hostile = isHostile(rival.base, rival);
  const score = (t) => {
    const res = countResources(t);
    let bonus = Object.entries(rare).reduce((sum, [id, v]) => sum + (res[id] ? v : 0), 0);
    // Feindschaft: Inseln, die der Spieler kennt, schnappt er ihm weg.
    if (hostile && rival.base.discovered.includes(t.id)) bonus += rulesOf(rival).treaties.hostileSettleBonus || 0;
    return travelTime(home, t, 1) - wanted.filter((id) => res[id]).length * 400 - bonus;
  };
  const target = options.sort((a, b) => score(a) - score(b))[0];
  if (!canSail(rival, home)) return null;
  pay(rival, stock, { ...goods, coins: s.cost.coins || 0 });
  startVoyage(rival, { settle: target.id, from: home.id, goods: carry, coins: s.cost.coins || 0 });
  // Ist die Insel voll, sucht er schneller weiter (halbe Wartezeit).
  rival.ai.nextSettle = rival.time + (rival.ai.crowded ? s.interval / 2 : s.interval);
  rival.ai.crowded = false;
  rival.ai.wants = {};
  return target;
}

// Kolonien (Entscheid Nutzer 30.12.2026): Konkurrenten besiedeln auch eine andere Seekarte (Karibik), sobald der
// Spieler sie freigeschaltet hat (`colonies` in data/rivals.json je Karte: `research`, `max`, `after`, `interval`,
// `cost`, `carry`). Die Forschung dafür bekommen sie dann geschenkt; der Warenausgleich bringt Karibik-Waren
// (Rum, Zigarren …) in die Heimat und Baumaterial in die Kolonie.
export const colonyMaps = (rival) =>
  Object.entries(rulesOf(rival).colonies || {}).filter(([map, c]) => map !== rival.map && rival.base.researched.includes(c.research));

export function grantColonyResearch(rival) {
  for (const [, c] of colonyMaps(rival)) {
    if (rival.researched.includes(c.research)) continue;
    rival.researched.push(c.research);
    if (!rival.available.includes(c.research)) rival.available.push(c.research);
    for (const type of rival.data.buildings) if (type.unlock?.research === c.research && !rival.unlocked.includes(type.id)) rival.unlocked.push(type.id);
  }
}

export function tryColony(rival) {
  for (const [map, c] of colonyMaps(rival)) {
    rival.ai.nextColony ??= rival.time + (c.after || 0);
    if (rival.time < rival.ai.nextColony) return null;
    const own = islandsOf(rival);
    const mapOf = (id) => rival.world.territories.find((t) => t.id === id)?.map;
    if (own.filter((t) => t.map === map).length >= (c.max ?? Infinity)) continue;
    if (rival.ai.voyages.some((v) => v.settle && mapOf(v.settle) === map)) continue;
    const cost = Object.fromEntries(Object.entries(c.cost).filter(([g]) => g !== 'coins'));
    const home = own.find((t) => t.map === rival.map && !Object.keys(missingFor(rival, rival.stock[t.id], cost)).length);
    if (!home || rival.coins < (c.cost.coins || 0) + rulesOf(rival).coinReserve || !canSail(rival)) continue;
    const options = rival.world.territories.filter((t) => t.map === map && t.random && isFree(rival.base, t, rival));
    if (!options.length) continue;
    // Seltene Vorkommen (Zuckerrohr, Tabak, Kakao …) zuerst, sonst die nächste Insel.
    const rare = rulesOf(rival).settle.rare || {};
    const score = (t) => {
      const res = countResources(t);
      return travelTime(home, t, 1) / 10 - Object.entries(rare).reduce((sum, [id, v]) => sum + (res[id] ? v : 0), 0);
    };
    const target = options.sort((a, b) => score(a) - score(b))[0];
    const stock = rival.stock[home.id];
    const carry = {};
    for (const [g, n] of Object.entries(c.carry || {})) carry[g] = Math.max(0, Math.min(n, Math.floor((stock[g] || 0) - (cost[g] || 0))));
    const goods = { ...cost };
    for (const [g, n] of Object.entries(carry)) goods[g] = (goods[g] || 0) + n;
    pay(rival, stock, { ...goods, coins: c.cost.coins || 0 });
    startVoyage(rival, { settle: target.id, from: home.id, goods: carry, coins: c.cost.coins || 0 });
    rival.ai.nextColony = rival.time + c.interval;
    return target;
  }
  return null;
}

// Warenausgleich zwischen den eigenen Inseln: Was eine Insel braucht (Verbrauch, Baumaterial) und kaum hat,
// bringt ein Schiff von einer Insel, die genug davon hat. Je Inselpaar höchstens eine Fahrt zugleich.
function shipGoods(rival) {
  const own = islandsOf(rival);
  if (own.length < 2) return;
  const { keep, load } = rulesOf(rival).shipping;
  for (const to of own) {
    const bal = balance(rival, to);
    const wanted = new Set([...Object.keys(bal.used), ...materials(rival, to)]);
    for (const from of own) {
      if (from === to || rival.ai.voyages.some((v) => v.from === from.id && v.to === to.id)) continue;
      const goods = {};
      let room = load;
      for (const good of wanted) {
        if (room <= 0) break;
        if ((rival.stock[to.id][good] || 0) >= keep) continue;
        const spare = Math.floor((rival.stock[from.id][good] || 0) - keep);
        const n = Math.min(spare, room);
        if (n <= 0) continue;
        goods[good] = n;
        room -= n;
      }
      if (!Object.keys(goods).length || !canSail(rival, from)) continue;
      // Ist eine Handelsfahrt fällig, bleibt das letzte freie Schiff dafür frei (sonst kauft er nie Kanonen, Pulver …).
      if (tradeDue(rival) && merchantsIdle(rival) <= 1) return;
      pay(rival, rival.stock[from.id], goods);
      startVoyage(rival, { from: from.id, to: to.id, goods });
    }
  }
}

// Handel mit dem Händler der eigenen Karte (alle `trader.interval` s): Er verkauft, was sich stapelt, und kauft,
// was knapp ist und er nicht (genug) selbst herstellt: Bedürfnisse (z. B. Rum), Baumaterial (z. B. Ziegel ohne Lehm).
const critical = (rival, t) => materials(rival, t).filter((g) => (rival.stock[t.id][g] || 0) < 10);
const merchantsIdle = (rival) => rival.transports.filter((s) => !s.guard && !s.job).length;

// Ist eine Handelsfahrt fällig? Fehlt Baumaterial ganz, fährt er früher (nach `urgentAfter` s).
// Läuft schon eine Handelsfahrt, gilt keine als fällig (der Warenausgleich darf dann alle übrigen Schiffe nutzen).
export function tradeDue(rival) {
  const r = rulesOf(rival).trader;
  if (!r || rival.ai.voyages.some((v) => v.trade)) return false;
  const urgent = islandsOf(rival).some((t) => critical(rival, t).length);
  const waitUntil = urgent ? (rival.ai.nextTrade || 0) - r.interval / paceOf(rival) + (r.urgentAfter || 60) : rival.ai.nextTrade || 0;
  return rival.time >= waitUntil;
}

export function tradeTrip(rival) {
  const r = rulesOf(rival).trader;
  if (!r) return;
  const urgent = islandsOf(rival).some((t) => critical(rival, t).length);
  const waitUntil = urgent ? (rival.ai.nextTrade || 0) - r.interval / paceOf(rival) + (r.urgentAfter || 60) : rival.ai.nextTrade || 0;
  if (rival.time < waitUntil) return;
  const trader = rival.world.territories.find((t) => t.trader && !t.offMap && t.map === rival.map && t.owner === 'trader');
  if (!trader) return;
  // Mehrere Handelsfahrten zugleich (je Insel eine), aber immer ein Schiff frei für Warenausgleich und Besiedlung.
  const trips = rival.ai.voyages.filter((v) => v.trade);
  const ships = rival.transports.filter((s) => !s.guard).length;
  if (trips.length >= Math.max(1, ships - 1)) return;
  rival.ai.nextTrade = rival.time + r.interval / paceOf(rival);
  const capacity = Math.min(r.load, freeCapacity(rival));
  if (!capacity) return;
  for (const t of islandsOf(rival)) {
    if (trips.some((v) => v.from === t.id)) continue;
    const stock = rival.stock[t.id];
    const bal = balance(rival, t);
    const sell = {};
    let room = capacity;
    for (const [good, n] of Object.entries(stock)) {
      if (room <= 0) break;
      if (trader.trader.buys[good] === undefined || n <= r.sellAbove || (bal.used[good] || 0) > (bal.made[good] || 0)) continue;
      const k = Math.min(room, Math.floor(n - r.sellTo));
      if (k > 0) [sell[good], room] = [k, room - k];
    }
    const buy = {};
    let budget = Math.max(0, (rival.coins - rulesOf(rival).coinReserve) * r.spendShare);
    room = capacity;
    const wanted = [...new Set([...Object.keys(bal.used), ...materials(rival, t), ...ammoGoods(rival, t)])];
    // Zuerst fehlendes Baumaterial, dann was er gar nicht herstellt.
    const crit = critical(rival, t);
    const rank = (g) => (crit.includes(g) ? 0 : bal.made[g] ? 2 : 1);
    wanted.sort((a, b) => rank(a) - rank(b));
    const market = traderMarket(rival, trader);
    for (const good of wanted) {
      const price = market.sells[good];
      if (price === undefined || (stock[good] || 0) >= r.buyBelow || room <= 0) continue;
      // Bis `buyTo`, bei Bedürfnissen genug für eine Handelsrunde (Fehlbetrag pro Minute × Abstand der Fahrten).
      const deficit = Math.max(0, (bal.used[good] || 0) - (bal.made[good] || 0));
      const target = Math.max(r.buyTo, Math.ceil((deficit * r.interval) / 60));
      const k = Math.min(room, target - Math.floor(stock[good] || 0), Math.floor(budget / price), market.available?.[good] ?? Infinity);
      if (k <= 0) continue;
      buy[good] = k;
      room -= k;
      budget -= k * price;
    }
    if (!Object.keys(sell).length && !Object.keys(buy).length) continue;
    if (!canSail(rival, t)) return;
    pay(rival, stock, sell);
    startVoyage(rival, { from: t.id, to: trader.id, goods: sell, trade: { buy } });
    return;
  }
}

// Überschuss: Betriebe, deren Ware sich stapelt, legt er still (spart Rohstoffe und Unterhalt), bei Bedarf wieder an.
function balanceOutput(rival) {
  const { pauseAbove, resumeBelow } = rulesOf(rival);
  const held = new Set([...(rival.ai.held || []), ...(rival.ai.broke || [])]);
  for (const b of rival.buildings) {
    const p = typeOf(rival, b).production;
    if (!p || b.site || !Object.keys(p.outputs).length || held.has(b.id)) continue;
    const stock = rival.stock[b.territoryId];
    const most = Math.min(...Object.keys(p.outputs).map((g) => stock[g] || 0));
    if (!b.paused && most > pauseAbove) setPaused(rival, b, true);
    else if (b.paused && most < resumeBelow) setPaused(rival, b, false);
  }
}

// Ein Denkschritt. Gibt Meldungen zurück (z. B. Aufbruch zu einer neuen Insel ist keine; erst die Ankunft).
// Leutemangel: Fehlen einer Stufe Arbeitskräfte, legt er Betriebe still, die nichts für die Bewohner herstellen
// (Ziegel, Forschung, Werkzeug …), damit Fisch, Schnaps usw. mit voller Kraft laufen. Reichen die Leute wieder,
// stellt er sie nacheinander wieder an. Gemerkt in `ai.held`.
function holdWorkers(rival) {
  const held = new Set(rival.ai.held || []);
  for (const t of islandsOf(rival)) {
    const mine = onIsland(rival, t);
    // Wichtig: Waren der Bewohner und ihre Vorstufen auf dieser Insel.
    // Forschung zählt dazu (sonst steht der Fortschritt bei Leutemangel still).
    const essential = new Set(mine.filter((b) => b.tier).flatMap((h) => rival.data.tierById[h.tier].needs.map((n) => n.good)));
    for (const b of mine) if (typeOf(rival, b).production?.research) Object.keys(typeOf(rival, b).production.inputs || {}).forEach((g) => essential.add(g));
    // Baumaterial mit kleinem Vorrat auch (sonst stehen Arztpraxis, Schule und Aufstieg ohne Ziegel still).
    for (const g of materials(rival, t)) if ((rival.stock[t.id][g] || 0) < 30) essential.add(g);
    for (let changed = true; changed; ) {
      changed = false;
      for (const b of mine) {
        const p = typeOf(rival, b).production;
        if (!p || !Object.keys(p.outputs).some((g) => essential.has(g))) continue;
        for (const g of Object.keys(p.inputs || {})) if (!essential.has(g)) changed = essential.add(g) && true;
      }
    }
    // Gehaltene Betriebe für Wichtiges sofort zurückholen (dafür werden andere stillgelegt).
    for (const b of mine) {
      if (!held.has(b.id) || !Object.keys(typeOf(rival, b).production?.outputs || {}).some((g) => essential.has(g))) continue;
      setPaused(rival, b, false);
      held.delete(b.id);
    }
    const wf = workforceOf(rival, t.id);
    for (const [tier, w] of Object.entries(wf)) {
      const tierOf = (b) => typeOf(rival, b).workers && localTier(rival, typeOf(rival, b).workers.tier, t.id) === tier;
      let short = w.needed - w.available;
      if (short > 4) {
        const spare = mine.filter((b) => tierOf(b) && !b.site && !b.paused && !typeOf(rival, b).production?.research && !Object.keys(typeOf(rival, b).production?.outputs || {}).some((g) => essential.has(g)));
        // Zuerst die mit den meisten Leuten.
        spare.sort((a, b) => typeOf(rival, b).workers.count - typeOf(rival, a).workers.count);
        for (const b of spare) {
          if (short <= 0) break;
          setPaused(rival, b, true);
          held.add(b.id);
          short -= typeOf(rival, b).workers.count;
        }
      } else {
        // Einen zurückholen, wenn danach noch genug Leute da sind.
        const b = mine.find((x) => held.has(x.id) && tierOf(x));
        if (b && w.available - w.needed >= typeOf(rival, b).workers.count + 2) {
          setPaused(rival, b, false);
          held.delete(b.id);
        }
      }
    }
  }
  // Abgerissene oder verlorene Gebäude vergessen.
  const ids = new Set(rival.buildings.map((b) => b.id));
  rival.ai.held = [...held].filter((id) => ids.has(id));
}

// Notbremse bei leerer Kasse (z. B. nach einem Brand stehen viele Betriebe für wenige Häuser): Ist die Kasse im Minus
// und der Saldo negativ, legt er je Denkschritt den teuersten laufenden Betrieb still, von dessen Ware noch Vorrat da
// ist. Gemerkt in `ai.broke`; einer kommt zurück, sobald die Kasse wieder über `brokeResume` liegt oder die Ware ausgeht.
export function rescue(rival) {
  const broke = new Set(rival.ai.broke || []);
  const ids = new Set(rival.buildings.map((b) => b.id));
  for (const id of broke) if (!ids.has(id)) broke.delete(id);
  const { net } = moneyFlow(rival);
  const outOf = (b) => Object.keys(typeOf(rival, b).production?.outputs || {});
  const stockOf = (b, g) => rival.stock[b.territoryId]?.[g] || 0;
  if (rival.coins < 0 && net < 0) {
    const held = new Set(rival.ai.held || []);
    const candidates = rival.buildings.filter((b) => !b.site && !b.paused && !held.has(b.id) && typeOf(rival, b).upkeep
      && !typeOf(rival, b).production?.research && outOf(b).length && outOf(b).every((g) => stockOf(b, g) >= 10));
    candidates.sort((a, b) => typeOf(rival, b).upkeep - typeOf(rival, a).upkeep);
    if (candidates[0]) {
      setPaused(rival, candidates[0], true);
      broke.add(candidates[0].id);
    }
  } else {
    const resume = rulesOf(rival).brokeResume ?? 300;
    const b = rival.buildings.find((x) => broke.has(x.id) && (rival.coins > resume || outOf(x).some((g) => stockOf(x, g) < 5)));
    if (b) {
      setPaused(rival, b, false);
      broke.delete(b.id);
    }
  }
  rival.ai.broke = [...broke];
}

// Lager ausbauen (mehr Karren), wenn Betriebe mit vollem Ausgangslager warten: das Lager, das ihnen am nächsten
// liegt, solange Münzen über der Reserve und das Material da sind. Je Denkschritt höchstens eins.
export function upgradeStorage(rival) {
  for (const t of islandsOf(rival)) {
    const mine = onIsland(rival, t);
    const full = mine.filter((b) => b.status === 'outputFull');
    if (full.length < (rulesOf(rival).upgradeStorageFrom ?? 3)) continue;
    const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    const dist = (a, b) => Math.hypot(mid(a).x - mid(b).x, mid(a).y - mid(b).y);
    const stores = mine.filter((b) => typeOf(rival, b).levels && !b.site);
    const near = (w) => full.reduce((sum, b) => sum + 1 / (1 + dist(w, b)), 0);
    stores.sort((a, b) => near(b) - near(a));
    for (const w of stores) {
      const st = levelStatus(rival, w);
      if (!st.ok || rival.coins - (st.next.cost.coins || 0) < rulesOf(rival).coinReserve) continue;
      if (levelUp(rival, w).ok) return true;
    }
  }
  return false;
}

export function think(rival) {
  grantColonyResearch(rival);
  tryColony(rival);
  rescue(rival);
  upgradeStorage(rival);
  tryResearch(rival);
  if (!tryDowngrade(rival)) tryUpgrade(rival);
  holdWorkers(rival);
  balanceOutput(rival);
  shipGoods(rival);
  tradeTrip(rival);
  orderShips(rival, threatened(rival));
  // Viel Geld übrig: mehrere Bauten je Denkschritt (sonst häuft sich die Kasse an).
  const rich = rival.coins > (rulesOf(rival).richAbove || Infinity);
  let builds = rich ? rulesOf(rival).richBuilds || 1 : 1;
  for (const t of islandsOf(rival)) {
    if (!hasHarbor(rival, t.id)) continue;
    // Sparen: Fehlt einem wichtigeren Wunsch Material, verbraucht er es nicht für weniger wichtige.
    const saving = new Set();
    // Münzen sparen: Fehlt einem wichtigeren Wunsch nur Geld, das in `saveMinutes` Minuten da ist, bleibt so viel liegen
    // (sonst geben billigere Bauten es immer vorher aus, z. B. nach Bränden für die Feuerwache).
    let keep = 0;
    const flow = moneyFlow(rival);
    for (const wish of wishes(rival, t)) {
      const goods = Object.keys(wish.type.cost).filter((g) => g !== 'coins');
      if (goods.some((g) => saving.has(g))) continue;
      if (!wish.urgent && wish.type.cost.coins && rival.coins - wish.type.cost.coins < keep) continue;
      if (build(rival, t, wish, flow)) { // ein misslungener Bau ändert nichts: dieselbe Geldrechnung gilt weiter
        if (--builds <= 0) return [];
        break; // nächste Insel (die Wünsche dieser Insel haben sich geändert)
      }
      for (const g of goods) if ((rival.stock[t.id][g] || 0) < wish.type.cost[g]) saving.add(g);
      const need = (wish.type.cost.coins || 0) + rulesOf(rival).coinReserve;
      const goodsOk = goods.every((g) => (rival.stock[t.id][g] || 0) >= wish.type.cost[g]);
      if (goodsOk && rival.coins < need && flow.net > 0 && need - rival.coins <= flow.net * (rulesOf(rival).saveMinutes ?? 5)) keep = Math.max(keep, need);
    }
  }
  if (builds < (rich ? rulesOf(rival).richBuilds || 1 : 1)) return [];
  trySettle(rival);
  return [];
}

// Für Tests und Anzeige: Wünsche der ersten Insel als Namen.
export const wishNames = (rival, t) => wishes(rival, t).map((w) => w.type.name);
export const wishList = (rival, t) => wishes(rival, t);
