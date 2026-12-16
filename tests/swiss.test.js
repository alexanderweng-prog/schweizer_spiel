import test from 'node:test';
import assert from 'node:assert/strict';
import { canPlace, createGame, openGate, placeBuilding } from '../src/core/game.js';
import { simulate } from '../src/core/economy.js';
import { dockedAt, loadGood, unloadGood, traderPost } from '../src/core/trade.js';
import { loadData } from './helpers.js';

const data = loadData();
const byId = (game, id) => game.world.territories.find((t) => t.id === id);
const run = (game, seconds) => {
  for (let t = 0; t < seconds; t += 0.5) simulate(game, 0.5);
};

// Schiff direkt neben den Posten des Tors setzen (ohne Fahrt).
function dockAtGate(game) {
  const gate = byId(game, 'rhine_gate');
  const post = traderPost(gate);
  const boat = game.transports[0];
  Object.assign(boat, { x: post.x + 0.5, y: post.y + 0.5, path: [] });
  return boat;
}

test('Rheintor bleibt verborgen bis zur Forschung «Fahrt in die Schweiz»', () => {
  const game = createGame('tor', data);
  const gate = byId(game, 'rhine_gate');
  const boat = game.transports[0];
  Object.assign(boat, { x: gate.x - 2, y: gate.y + 2, path: [] });
  simulate(game, 0.5);
  assert.ok(!game.discovered.includes('rhine_gate'));
  game.researched.push('swiss_trade');
  const found = simulate(game, 0.5).discovered.map((t) => t.id);
  assert.ok(game.discovered.includes('rhine_gate'));
  assert.ok(game.discovered.includes('deutschschweiz'), 'das Tal öffnet sich mit dem Tor');
  assert.ok(found.includes('deutschschweiz'), 'das Tal wird als Entdeckung gemeldet');
});

test('Tor öffnen: Handelsposten im Tal und Startwaren', () => {
  const game = createGame('tor', data);
  const gate = byId(game, 'rhine_gate');
  game.discovered.push(gate.id);
  const valley = openGate(game, gate);
  assert.equal(valley.id, 'deutschschweiz');
  const post = game.buildings.find((b) => b.type === 'trading_post');
  assert.ok(post, 'Handelsposten steht');
  assert.equal(post.territoryId, 'deutschschweiz');
  assert.equal(game.stock.deutschschweiz.salt, 10);
  assert.equal(game.stock.deutschschweiz.tools, 10);
  assert.equal(openGate(game, gate), null, 'nur einmal');
  assert.equal(game.buildings.filter((b) => b.type === 'trading_post').length, 1);
});

test('Am Tor: kaufen beim Markt oder laden ins Lager des Tals', () => {
  const game = createGame('tor', data);
  const gate = byId(game, 'rhine_gate');
  game.discovered.push(gate.id);
  openGate(game, gate);
  const boat = dockAtGate(game);
  const dock = dockedAt(game, boat);
  assert.ok(dock.trader);
  assert.equal(dock.store.id, 'deutschschweiz');

  game.coins = 1000;
  assert.ok(loadGood(game, boat, 'salt', 5).ok, 'Salz kaufen');
  assert.equal(boat.cargo.salt, 5);
  assert.equal(game.coins, 1000 - 5 * 8);

  assert.ok(unloadGood(game, boat, 'salt', 5, { useStore: true }).ok, 'ins Tal entladen');
  assert.equal(game.stock.deutschschweiz.salt, 15);
  assert.equal(game.coins, 1000 - 5 * 8, 'Entladen ins Tal kostet nichts');

  assert.ok(loadGood(game, boat, 'tools', 4, { useStore: true }).ok, 'aus dem Tal laden');
  assert.equal(game.stock.deutschschweiz.tools, 6);
  assert.equal(boat.cargo.tools, 4);
});

test('Schweizer Gebäude nur auf der Schweizer Karte', () => {
  const game = createGame('tor', data);
  game.unlocked.push('alp', 'cheese_dairy');
  const home = game.world.territories[0];
  const r = canPlace(game, 'alp', home.x + home.start.x, home.y + home.start.y);
  assert.ok(!r.ok);
  assert.match(r.reason, /auf dieser Karte/);
});

// Sucht im Tal einen Platz, an dem das Gebäude gebaut werden kann.
function placeInValley(game, type) {
  const valley = byId(game, 'deutschschweiz');
  const post = game.buildings.find((b) => b.type === 'trading_post');
  for (let r = 3; r < 40; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = post.x + dx;
        const y = post.y + dy;
        if (x < valley.x || y < valley.y) continue;
        if (canPlace(game, type, x, y).ok) return placeBuilding(game, type, x, y).building;
      }
    }
  }
  return null;
}

test('Käsekette: Alp liefert Milch, Käserei macht mit Salz Emmentaler', () => {
  const game = createGame('kaese', data);
  const gate = byId(game, 'rhine_gate');
  game.discovered.push(gate.id);
  openGate(game, gate);
  game.unlocked.push('alp', 'cheese_dairy');
  game.coins = 10000;
  Object.assign(game.stock.deutschschweiz, { wood: 100, boards: 100, tools: 50, bricks: 50 });
  const alp = placeInValley(game, 'alp');
  const dairy = placeInValley(game, 'cheese_dairy');
  assert.ok(alp, 'Alp findet Platz an einer Weide');
  assert.ok(dairy, 'Käserei findet Platz');
  // Wegverbindung zum Posten wird hier nicht gebaut, sondern gesetzt: geprüft wird die Produktion.
  alp.connected = true;
  dairy.connected = true;
  Object.assign(game.stock.deutschschweiz, { milk: 0, salt: 1, emmentaler: 0 });
  run(game, 30);
  assert.ok(game.stock.deutschschweiz.milk >= 1, 'Milch entsteht');
  game.stock.deutschschweiz.milk = 2;
  run(game, 60);
  assert.ok(game.stock.deutschschweiz.emmentaler >= 1, 'Emmentaler entsteht');
});

test('Emmentaler verkauft sich am Rheintor und beim Händler', () => {
  const gate = data.region.territories.find((t) => t.id === 'rhine_gate');
  const trader = data.region.territories.find((t) => t.id === 'trader');
  assert.ok(gate.trader.buys.emmentaler > 0);
  assert.ok(trader.trader.buys.emmentaler > 0);
  assert.ok(!gate.trader.sells.emmentaler);
});

test('Das Tal ist kein Halt für Schiffe; Emmentaler erscheint bei den Handelswaren', async () => {
  const { canDockAt } = await import('../src/core/route.js');
  const { chainGoals } = await import('../src/core/guide.js');
  const game = createGame('tor', data);
  const gate = byId(game, 'rhine_gate');
  game.discovered.push(gate.id);
  openGate(game, gate);
  assert.ok(canDockAt(game, 'rhine_gate'));
  assert.ok(!canDockAt(game, 'deutschschweiz'));
  assert.ok(chainGoals(data).some((g) => g.title === 'Handelswaren' && g.goods.includes('emmentaler')));
});

test('Der Handelsposten steht im Tal, nicht am Gebirgsrand', () => {
  for (const seed of ['a', 'b', 'c']) {
    const game = createGame(seed, data);
    const valley = byId(game, 'deutschschweiz');
    assert.ok(valley.start.y >= valley.height * 0.15, `${seed}: y ${valley.start.y}`);
    assert.ok(valley.start.x > valley.width * 0.2 && valley.start.x < valley.width * 0.8, `${seed}: x ${valley.start.x}`);
  }
});
