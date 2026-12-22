// Piraten: tauchen ab einem Zeitalter auf der Seekarte auf (Häufigkeit nach Schwierigkeit), jagen Schiffe
// des Spielers in ihrer Nähe und ziehen nach einiger Zeit wieder ab. Werte in `pirates` (data/rules.json).
// Piratenschiff: { id, type, name, x, y, path, cargo, hull, reload, spawnedAt, targetId, retargetAt, seen }
// Gefechte, Versenken und Treibgut stehen in src/core/combat.js.
import { findPath, nearestPassable } from './pathfinding.js';
import { randomStep } from './rng.js';
import { move, onSeaMap, passableFor } from './transport.js';
import { speedFactor } from './events.js';
import { dockedAt } from './trade.js';
import { shipyardNear } from './fleet.js';
import { mapAt, seaMaps, worldExtent } from './world.js';
import { exposedRivalShips } from './rivalShips.js';

const rules = (game) => game.data.rules.pirates;

function random(game) {
  const step = randomStep(game.rngState);
  game.rngState = step.state;
  return step.value;
}

const mapOf = (game, ship) => mapAt(game.world, Math.floor(ship.x), Math.floor(ship.y));
const shipsOnMap = (game, map) => onSeaMap(game).filter((t) => mapOf(game, t) === map);

// Schiffe des Spielers, die Piraten angreifen können: auf einer Seekarte, nicht an Hafen, Anlegestelle oder Werft.
// Mit `map` nur die Schiffe dieser Karte.
// Dazu die Schiffe der Konkurrenten, die gerade fahren (src/core/rivalShips.js).
export const exposedShips = (game, map = null) => [
  ...(map ? shipsOnMap(game, map) : onSeaMap(game)).filter((t) => !dockedAt(game, t) && !shipyardNear(game, t)),
  ...exposedRivalShips(game).filter((t) => !map || mapOf(game, t) === map),
];

const nearest = (from, ships, radius) => {
  let best = null;
  let bestDistance = radius;
  for (const s of ships) {
    const d = Math.hypot(s.x - from.x, s.y - from.y);
    if (d <= bestDistance) [best, bestDistance] = [s, d];
  }
  return best;
};

// Wasserkachel in zufälliger Richtung und Entfernung [min, max] um (x, y), innerhalb derselben Seekarte.
function seaSpotAround(game, x, y, min, max) {
  const passable = passableFor(game, 'ship');
  const map = mapAt(game.world, Math.floor(x), Math.floor(y));
  for (let attempt = 0; attempt < 20; attempt++) {
    const angle = random(game) * Math.PI * 2;
    const r = min + random(game) * (max - min);
    const px = Math.floor(x + Math.cos(angle) * r);
    const py = Math.floor(y + Math.sin(angle) * r);
    if (mapAt(game.world, px, py) !== map) continue;
    const spot = nearestPassable(passable, px, py, 6);
    if (spot && mapAt(game.world, spot.x, spot.y) === map) return spot;
  }
  return null;
}

// Neues Piratenschiff in einiger Entfernung von einem Schiff des Spielers (mit `map` auf dieser Seekarte).
export function spawnPirate(game, map = null) {
  const ships = map ? shipsOnMap(game, map) : onSeaMap(game);
  if (!ships.length) return null;
  const near = ships[Math.floor(random(game) * ships.length)];
  const [min, max] = rules(game).spawnDistance;
  const spot = seaSpotAround(game, near.x, near.y, min, max);
  if (!spot) return null;
  const type = game.data.transportById[rules(game).ship];
  const pirate = {
    id: game.nextId++, type: type.id, name: type.name, x: spot.x + 0.5, y: spot.y + 0.5, path: [],
    cargo: { ...rules(game).loot }, hull: type.hull, reload: 0, spawnedAt: game.time, targetId: null, retargetAt: 0, seen: false,
  };
  game.pirates.push(pirate);
  return pirate;
}

// Piraten kommen, sobald der Spieler Kanonen bauen kann (Gebäude `fromBuilding` freigeschaltet).
export const piratesActive = (game) => game.unlocked.includes(rules(game).fromBuilding);

// Plant und erzeugt neue Piraten in regelmässigen Abständen, je Seekarte für sich, erstmals `firstDelay` s
// nach der Freischaltung. Eine Seekarte mit `pirateFactor` (z. B. Karibik 2) hat entsprechend kürzere Abstände
// und mehr Piraten gleichzeitig. Auf einer Karte ohne eigene Schiffe erscheinen keine.
function schedule(game) {
  const difficulty = game.data.difficultyById[game.difficulty];
  if (!difficulty?.pirateInterval || !piratesActive(game)) return;
  for (const map of seaMaps(game.world)) {
    const factor = map.pirateFactor ?? 1;
    const clock = game.nextPirateAt;
    if (clock[map.id] == null) clock[map.id] = game.time + rules(game).firstDelay / factor;
    if (game.time < clock[map.id]) continue;
    clock[map.id] = game.time + (difficulty.pirateInterval / factor) * (0.75 + random(game) * 0.5);
    const here = game.pirates.filter((p) => mapOf(game, p) === map).length;
    if (here < Math.round(difficulty.maxPirates * factor)) spawnPirate(game, map);
  }
}

// Ein Pirat bleibt an einem Schiff, das er einmal entdeckt hat, auch ausserhalb seines Jagdradius,
// solange es angreifbar bleibt (nicht im Hafen, an einer Anlegestelle oder Werft, nicht über den Rand gereist).
function chooseTarget(game, pirate, map) {
  const ships = exposedShips(game, map);
  const known = pirate.targetId != null && ships.find((s) => s.id === pirate.targetId);
  return known || nearest(pirate, ships, rules(game).hunt);
}

function steer(game, pirate) {
  const passable = passableFor(game, 'ship');
  const target = chooseTarget(game, pirate, mapOf(game, pirate));
  pirate.targetId = target?.id ?? null;
  const from = { x: Math.floor(pirate.x), y: Math.floor(pirate.y) };
  let goal = null;
  if (target) goal = { x: Math.floor(target.x), y: Math.floor(target.y) };
  else if (game.time - pirate.spawnedAt > rules(game).leaveAfter) return 'leave';
  else if (!pirate.path.length) goal = seaSpotAround(game, pirate.x, pirate.y, 5, 20);
  if (!goal) return null;
  const { width, height } = worldExtent(game.world);
  const path = findPath(width, height, passable, from, goal);
  if (path) pirate.path = path;
  return null;
}

// Ein Simulationsschritt für alle Piraten. Gibt Meldungen zurück: { kind: 'sighted' | 'left', pirate }.
export function updatePirates(game, dt) {
  const reports = [];
  schedule(game);
  for (const pirate of [...game.pirates]) {
    if (game.time >= pirate.retargetAt) {
      pirate.retargetAt = game.time + rules(game).retarget;
      if (steer(game, pirate) === 'leave') {
        game.pirates.splice(game.pirates.indexOf(pirate), 1);
        if (pirate.seen) reports.push({ kind: 'left', pirate });
        continue;
      }
    }
    const type = game.data.transportById[pirate.type];
    move(pirate, type.speed * speedFactor(game, pirate) * dt);
    if (!pirate.seen) {
      const spotter = onSeaMap(game).find(
        (t) => Math.hypot(t.x - pirate.x, t.y - pirate.y) <= game.data.transportById[t.type].sight,
      );
      if (spotter) {
        pirate.seen = true;
        reports.push({ kind: 'sighted', pirate, transport: spotter });
      }
    }
  }
  return reports;
}
