// Kleine Handkarte für Tests: jedes Zeichen ist eine Kachel.
// ~ Meer, s Meer mit Fisch, c Küste, S Küste (Start), . Flachland, f Wald, k Ackerboden, h Hang, l Hang mit Lehm, w Hang mit Weide,
// m Gebirge, e/o/g Gebirge mit Eisen/Kohle/Gold
const TILES = {
  '~': ['sea', null],
  s: ['sea', 'fish'],
  c: ['coast', null],
  S: ['coast', null],
  '.': ['plains', null],
  f: ['plains', 'forest'],
  k: ['plains', 'farmland'],
  h: ['hill', null],
  l: ['hill', 'clay'],
  w: ['hill', 'pasture'],
  m: ['mountain', null],
  e: ['mountain', 'iron'],
  o: ['mountain', 'coal'],
  g: ['mountain', 'gold'],
};

// Spalten:     0         1
//              01234567890123456789
export const TEST_MAP = [
  '~~~~~~~~~~~~~~~~~~~~', // 0
  '~ssssss~~~~~~~~~~~~~', // 1  Fischgrund
  '~cSccccccccccccccc~~', // 2  Küste, Start bei (2,2)
  '~c...............c~~', // 3
  '~c...............c~~', // 4  hier verläuft in den Tests der Weg
  '~c.ffffff..kkkkk.c~~', // 5  Wald x3–8, Acker x11–15
  '~c.ffffff..kkkkk.c~~', // 6
  '~c.ffffff..kkkkk.c~~', // 7
  '~c.ffffff..kkkkk.c~~', // 8
  '~c.llll..........c~~', // 9  Lehm x3–6
  '~ccccccccccccccccc~~', // 10
  '~~~~~~~~~~~~~~~~~~~~', // 11
];

// Zweite kleine Insel östlich der Testkarte, mit Lehm. S = Küstenplatz (z. B. Händlerposten).
export const SMALL_ISLAND = [
  '~~~~~~~~~~',
  '~cSccccc~~',
  '~c.....c~~',
  '~c.lll.c~~',
  '~ccccccc~~',
  '~~~~~~~~~~',
];

// Gebirgige Testinsel mit Eisen (x3–5), Kohle (x7–9) und Gold (x11–12) in den Zeilen 5–6.
export const MOUNTAIN_MAP = [
  '~~~~~~~~~~~~~~~',
  '~cSccccccccccc~',
  '~c...........c~',
  '~c...........c~', // 3  hier verläuft in den Tests der Weg
  '~chhhhhhhhhhhc~',
  '~cmeeemooomggc~',
  '~cmeeemooomggc~',
  '~ccccccccccccc~',
  '~~~~~~~~~~~~~~~',
];

// Welt mit Testkarte (Startinsel) und einer zweiten Insel bei x = 24.
export function makeArchipelago(second = {}) {
  const world = makeWorld();
  const island = makeWorld(SMALL_ISLAND).territories[0];
  Object.assign(island, { id: 'zweite', name: 'Zweite Insel', x: 24, y: 2, ...second });
  world.territories[0].home = true;
  world.territories.push(island);
  world.width = 36;
  return world;
}

export function makeWorld(rows = TEST_MAP) {
  const width = rows[0].length;
  const height = rows.length;
  const chars = rows.join('');
  const startIndex = chars.indexOf('S');
  const territory = {
    id: 'test',
    name: 'Testinsel',
    x: 0,
    y: 0,
    width,
    height,
    terrain: [...chars].map((c) => TILES[c][0]),
    resource: [...chars].map((c) => TILES[c][1]),
    start: { x: startIndex % width, y: Math.floor(startIndex / width) },
  };
  return { seed: 'test', width, height, territories: [territory] };
}
