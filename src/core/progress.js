// Fortschritt: Forschung und Zeitalter.
// Eine Forschung wird ab einer Einwohnerzahl verfügbar (und bleibt es), kostet Forschungspunkte
// aus Forschungsgebäuden und schaltet Gebäude frei (`unlock.research` in data/buildings.json).

export const totalResidents = (game) => game.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);

export const isUnlocked = (game, type) => !type.unlock || game.unlocked.includes(type.id);

const tierIndex = (game, tierId) => game.data.tiers.findIndex((t) => t.id === tierId);
// Stufenkette einer Stufe: Heimat (ohne `map`) oder z. B. Karibik. Verglichen wird nur innerhalb einer Kette.
const chainOf = (game, tierId) => game.data.tierById[tierId]?.map || 'home';

// Gebäude mit `unlock.tier` werden frei, sobald ein Wohnhaus diese Stufe (oder eine höhere derselben Kette) erreicht; sie bleiben frei.
export function checkTierUnlocks(game) {
  const houses = game.buildings.filter((b) => b.tier && !b.site);
  const reached = (tierId) =>
    houses.some((b) => chainOf(game, b.tier) === chainOf(game, tierId) && tierIndex(game, b.tier) >= tierIndex(game, tierId));
  const fresh = game.data.buildings.filter((type) => type.unlock?.tier && !game.unlocked.includes(type.id) && reached(type.unlock.tier));
  for (const type of fresh) game.unlocked.push(type.id);
  return fresh;
}

// Zeitalter, ab dem ein Gebäude in der Bauleiste erscheint (aus der Forschung oder `unlock.era`).
export const unlockEra = (game, type) =>
  type.unlock && (type.unlock.research ? game.data.researchById[type.unlock.research].era : type.unlock.era);

const eraIndex = (game, eraId) => game.data.eras.findIndex((e) => e.id === eraId);

// Warum ein Gebäude noch gesperrt ist (für Meldungen und Bauleiste).
export function lockedText(game, type) {
  if (type.unlock.tier) return `braucht ein Wohnhaus der Stufe ${game.data.tierById[type.unlock.tier].name}`;
  const research = game.data.researchById[type.unlock.research];
  return `braucht Forschung «${research.name}»`;
}

// Zustand einer Forschung: done, ready (genug Punkte), available (Punkte fehlen) oder locked. Mit Grund.
export function researchStatus(game, research) {
  if (game.researched.includes(research.id)) return { state: 'done' };
  if (eraIndex(game, research.era) > eraIndex(game, game.era)) {
    return { state: 'locked', reason: `ab ${game.data.eraById[research.era].name}` };
  }
  const missing = research.requires.filter((id) => !game.researched.includes(id));
  if (missing.length) {
    return { state: 'locked', reason: `braucht ${missing.map((id) => game.data.researchById[id].name).join(', ')}` };
  }
  if (!game.available.includes(research.id)) return { state: 'locked', reason: `ab ${research.residents} Einwohnern` };
  if (game.researchPoints < research.points) return { state: 'available', reason: 'Forschungspunkte fehlen' };
  return { state: 'ready' };
}

// Forschung abschliessen. Gibt die freigeschalteten Gebäude und ein neues Zeitalter zurück.
export function startResearch(game, researchId) {
  const research = game.data.researchById[researchId];
  const status = researchStatus(game, research);
  if (status.state !== 'ready') return { ok: false, reason: status.reason || 'Bereits erforscht' };
  game.researchPoints -= research.points;
  game.researched.push(research.id);
  const unlocked = game.data.buildings.filter((type) => type.unlock?.research === research.id);
  for (const type of unlocked) if (!game.unlocked.includes(type.id)) game.unlocked.push(type.id);
  if (research.advanceEra) game.era = research.advanceEra;
  return { ok: true, unlocked, era: research.advanceEra ? game.data.eraById[research.advanceEra] : null };
}

// Macht Forschungen verfügbar, deren Einwohnerzahl erreicht ist. Gibt die neu verfügbaren zurück.
export function checkResearch(game) {
  const residents = totalResidents(game);
  const fresh = game.data.research.filter((r) => !game.available.includes(r.id) && residents >= r.residents);
  for (const r of fresh) game.available.push(r.id);
  return fresh;
}
