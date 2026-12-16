// Fenster «Weltkarte» (Taste K): die Seekarte und die Orte ausserhalb der Karte (z. B. das Rheintor).
// Mit gewähltem Schiff (ship) wählt man hier das Reiseziel; das Schiff muss dafür am Kartenrand liegen
// oder schon an einem Ort ausserhalb der Karte sein.
import { atMapEdge, isAway, offMapPlaces, placeStatus, travelTime } from '../core/voyage.js';
import { esc } from './routePanel.js';

const shipLink = (t, note = '') => `<button class="small" data-world-ship="${t.id}">${esc(t.name)}</button>${note}`;

function travellers(game, to) {
  return game.transports
    .filter((t) => t.voyage && t.voyage.to === to)
    .map((t) => shipLink(t, ` <small>noch ${Math.ceil(t.voyage.left)} s</small>`));
}

// Knopf «Hierhin fahren» für das gewählte Schiff, oder warum es nicht geht.
function travelButton(game, ship, to, status) {
  if (!ship) return '';
  const here = (ship.away || null) === to && !ship.voyage;
  if (here) return `<p class="good">${esc(ship.name)} ist hier.</p>`;
  if (ship.voyage) return `<p class="hint">${esc(ship.name)} ist unterwegs.</p>`;
  if (!status.ok) return `<p class="bad">${status.reason}</p>`;
  if (!isAway(ship) && !atMapEdge(game, ship)) {
    return '<p class="hint">Zuerst an den Rand der Seekarte fahren (Rechtsklick nahe am Rand).</p>';
  }
  const seconds = travelTime(game, ship.away || null, to);
  return `<button data-world-go="${to ?? ''}">${esc(ship.name)} hierhin schicken (${seconds} s)</button>`;
}

export function worldInfo(game, ship) {
  const sea = (game.world.maps || [])[0] || { name: 'Meer' };
  const islands = game.world.territories.filter((t) => !t.offMap && !t.owner && (t.map || sea.id) === sea.id && game.discovered.includes(t.id));
  const onSea = game.transports.filter((t) => !isAway(t)).map((t) => shipLink(t));
  const seaCard =
    `<div class="region"><h4>Seekarte <small>(${sea.name})</small></h4>` +
    `<p class="hint">Entdeckte Inseln: ${islands.length}</p>` +
    `<p>Schiffe: ${onSea.length ? onSea.join(' ') : '–'}</p>` +
    (travellers(game, null).length ? `<p>Kommen zurück: ${travellers(game, null).join(' ')}</p>` : '') +
    travelButton(game, ship, null, { ok: true }) +
    '</div>';
  const places = offMapPlaces(game).map((place) => {
    const status = placeStatus(game, place);
    const there = game.transports.filter((t) => t.away === place.id && !t.voyage).map((t) => shipLink(t));
    const coming = travellers(game, place.id);
    const valley = place.gate && game.world.territories.find((t) => t.id === place.gate.territory);
    return (
      `<div class="region${status.ok ? '' : ' locked'}"><h4>${place.name}</h4>` +
      `<p class="hint">${place.description}${valley ? ` · Tal: ${valley.name}` : ''}</p>` +
      (status.ok
        ? `<p>Schiffe: ${there.length ? there.join(' ') : '–'}</p>` + (coming.length ? `<p>Unterwegs hierher: ${coming.join(' ')}</p>` : '')
        : `<p class="bad">Gesperrt: ${status.reason}</p>`) +
      travelButton(game, ship, place.id, status) +
      '</div>' +
      ''
    );
  });
  const links = offMapPlaces(game).map((p) => `<div class="voyage-line">⇄ ${p.travelTime} s</div>`);
  // Seekarte links, die Orte rechts daneben; zwischen ihnen die Reisezeit.
  const map = `<div class="world-map">${seaCard}<div class="places">${places.map((p, i) => `<div class="place-row">${links[i]}${p}</div>`).join('')}</div></div>`;
  const title = ship ? `Weltkarte: Ziel für ${esc(ship.name)}` : 'Weltkarte';
  return (
    `<h3>${title}</h3>` +
    '<p class="hint">Schiffe verlassen die Seekarte am Rand. Unterwegs sind sie nicht steuerbar. Schiffsname anklicken: Schiff wählen.</p>' +
    map +
    '<button data-world-close>Schliessen</button>'
  );
}
