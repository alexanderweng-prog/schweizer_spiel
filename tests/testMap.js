// Kleine Handkarte für Tests: jedes Zeichen ist eine Kachel.
// ~ Meer, s Meer mit Fisch, c Küste, S Küste (Start), . Flachland, f Wald, k Ackerboden, h Hang
const TILES = {
  '~': ['sea', null],
  s: ['sea', 'fish'],
  c: ['coast', null],
  S: ['coast', null],
  '.': ['plains', null],
  f: ['plains', 'forest'],
  k: ['plains', 'farmland'],
  h: ['hill', null],
};

export const TEST_MAP = [
  '~~~~~~~~~~~~~~',
  '~sssss~~~~~~~~',
  '~cScccccccccc~',
  '~c..........c~',
  '~c.ffff.kkk.c~',
  '~c.ffff.kkk.c~',
  '~c.ffff.kkk.c~',
  '~c..........c~',
  '~cccccccccccc~',
  '~~~~~~~~~~~~~~',
];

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
