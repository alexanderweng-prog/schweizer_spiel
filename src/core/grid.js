// Hilfsfunktionen für ein rechteckiges Kachelraster (Index = y * width + x).

export const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function forEachNeighbor(width, height, index, callback) {
  const x = index % width;
  const y = (index - x) / width;
  for (const [dx, dy] of NEIGHBORS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < width && ny < height) callback(ny * width + nx);
  }
}

// Schritte (4er-Nachbarschaft) von jeder Kachel zur nächsten Startkachel.
export function distanceFrom(width, height, isStart) {
  const distance = new Int32Array(width * height).fill(-1);
  const queue = [];
  for (let i = 0; i < distance.length; i++) {
    if (isStart(i)) {
      distance[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    forEachNeighbor(width, height, i, (n) => {
      if (distance[n] === -1) {
        distance[n] = distance[i] + 1;
        queue.push(n);
      }
    });
  }
  return distance;
}

// Alle Kacheln, die von den Startkacheln aus über passende Kacheln erreichbar sind.
export function floodFill(width, height, starts, canEnter) {
  const reached = new Uint8Array(width * height);
  const queue = starts.filter(canEnter);
  for (const i of queue) reached[i] = 1;
  for (let head = 0; head < queue.length; head++) {
    forEachNeighbor(width, height, queue[head], (n) => {
      if (!reached[n] && canEnter(n)) {
        reached[n] = 1;
        queue.push(n);
      }
    });
  }
  return reached;
}
