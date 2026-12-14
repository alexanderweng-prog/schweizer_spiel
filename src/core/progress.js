// Fortschritt: Gebäude werden ab einer Einwohnerzahl freigeschaltet und bleiben es danach.

export const totalResidents = (game) => game.buildings.reduce((sum, b) => sum + (b.residents || 0), 0);

export const isUnlocked = (game, type) => !type.unlock || game.unlocked.includes(type.id);

// Schaltet frei, was die aktuelle Einwohnerzahl erlaubt. Gibt die neu freigeschalteten Gebäude zurück.
export function checkUnlocks(game) {
  const residents = totalResidents(game);
  const newlyUnlocked = game.data.buildings.filter(
    (type) => type.unlock && !game.unlocked.includes(type.id) && residents >= type.unlock.residents,
  );
  for (const type of newlyUnlocked) game.unlocked.push(type.id);
  return newlyUnlocked;
}
