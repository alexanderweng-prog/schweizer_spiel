// Seed-basierter Zufall: Gleicher Seed ergibt immer dieselbe Folge.

// FNV-1a: macht aus einem beliebigen Text eine 32-Bit-Zahl.
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Leitet aus einem Seed und Zusatzangaben einen neuen, unabhängigen Seed ab.
// Beispiel: deriveSeed('abc', 'territory', 'start')
export function deriveSeed(seed, ...parts) {
  return hashString([seed, ...parts].join('/'));
}

// Mulberry32: kleiner, schneller Zufallsgenerator.
// Ein Schritt mit offenem Zustand (eine Zahl), damit er sich speichern lässt.
export function randomStep(state) {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}

export function createRng(seed) {
  let state = typeof seed === 'number' ? seed >>> 0 : hashString(String(seed));

  function next() {
    const step = randomStep(state);
    state = step.state;
    return step.value;
  }

  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  return { next, shuffle };
}
