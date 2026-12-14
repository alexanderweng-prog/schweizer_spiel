// Fairness-Prüfung: Hat der Start genug Rohstoffe in der Nähe?

// Zählt Rohstoffe in einem Kreis um (cx, cy).
export function countResourcesAround(territory, cx, cy, radius) {
  const { width, height, resource } = territory;
  const counts = {};
  for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
      const id = resource[y * width + x];
      if (id) counts[id] = (counts[id] || 0) + 1;
    }
  }
  return counts;
}

// Alle Mindestmengen in `required` (z. B. { forest: 20 }) erfüllt?
export function meetsRequirements(counts, required) {
  return Object.entries(required).every(([id, min]) => (counts[id] || 0) >= min);
}

export function countResources(territory) {
  const counts = {};
  for (const id of territory.resource) if (id) counts[id] = (counts[id] || 0) + 1;
  return counts;
}

// Sucht einen Küstenplatz, der die Anforderungen erfüllt. Reihenfolge per Seed-Zufall.
// Gibt { x, y } zurück oder null, wenn es keinen passenden Platz gibt.
export function findStart(territory, rules, rng) {
  const coast = [];
  territory.terrain.forEach((t, i) => {
    if (t === 'coast') coast.push(i);
  });
  for (const i of rng.shuffle(coast)) {
    const x = i % territory.width;
    const y = (i - x) / territory.width;
    if (meetsRequirements(countResourcesAround(territory, x, y, rules.startRadius), rules.nearStart)) {
      return { x, y };
    }
  }
  return null;
}
