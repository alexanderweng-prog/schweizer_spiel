// Infofenster für ein Transportmittel: Ladung, Handel am Anlegeplatz, Handelsroute.
import { shotsLeft } from '../core/combat.js';
import { landingStatus } from '../core/conquest.js';
import { isMoving } from '../core/transport.js';
import { dockedAt, reserveOf, tankOf, usedSpace } from '../core/trade.js';
import { routeById } from '../core/route.js';
import { esc } from './routePanel.js';
import { settleTargets } from '../core/game.js';
import { atMapEdge, destination, travelTime } from '../core/voyage.js';

const option = (value, label, selected = false) => `<option value="${value}"${selected ? ' selected' : ''}>${label}</option>`;

const placeName = (game, id) => destination(game, id)?.name || 'Meer';

function statusText(game, transport, dock) {
  if (transport.supplying === 'repair') return isMoving(transport) ? 'Fährt zur Reparatur an die nächste Werft' : 'Wird an der Werft repariert';
  if (transport.supplying === 'fuel') return isMoving(transport) ? 'Fährt zum Tanken an Hafen oder Anlegestelle' : 'Tankt Kohle';
  if (transport.voyage) return `Reist nach ${placeName(game, transport.voyage.to)}, noch ${Math.ceil(transport.voyage.left)} s`;
  if (isMoving(transport)) return 'Unterwegs';
  if (dock?.rival) return `Liegt am Hafen von ${dock.rival.name} (${dock.territory.name})${dock.market.closed ? ' – handelt nicht mit dir' : ''}`;
  if (dock?.trader) return `Liegt beim ${dock.market.name} (${dock.territory.name})`;
  if (dock) return `Liegt an: ${game.data.buildingById[dock.building.type].name} (${dock.territory.name})`;
  return 'Wartet auf See';
}

// Tabelle zum Laden/Entladen bzw. Kaufen/Verkaufen.
// Am Tor folgt unter dem Markt das Lager des Tals dahinter (Knöpfe mit data-store).
function tradeTable(game, transport, dock, goods) {
  const step = 5;
  const market = dock.trader ? marketTable(transport, dock, goods, step) : '';
  const store = dock.trader ? dock.store : dock.territory;
  if (!store) return market;
  const rows = goods.map((g) => {
    const onBoard = transport.cargo[g.id] || 0;
    const inStock = Math.floor(game.stock[store.id][g.id]);
    if (!inStock && !onBoard) return '';
    const reserve = reserveOf(game, store.id, g.id);
    const flag = dock.trader ? ' data-store="1"' : '';
    return (
      `<tr><td>${g.name}</td><td>${inStock}${reserve ? ` <small title="Mindestbestand">(min ${reserve})</small>` : ''}</td><td>${onBoard}</td><td>` +
      `<button data-action="load" data-good="${g.id}" data-amount="${step}"${flag} ${inStock ? '' : 'disabled'}>+${step}</button>` +
      `<button data-action="unload" data-good="${g.id}" data-amount="${step}"${flag} ${onBoard ? '' : 'disabled'}>−${step}</button>` +
      '</td></tr>'
    );
  });
  const title = dock.trader ? `<h4>Lager ${store.name}</h4>` : '';
  const cols = '<colgroup><col class="c-good"><col class="c-stock"><col class="c-num"><col class="c-act"></colgroup>';
  return `${market}${title}<table class="trade store">${cols}<tr><th>Ware</th><th>Lager</th><th>Schiff</th><th></th></tr>${rows.join('')}</table>`;
}

function marketTable(transport, dock, goods, step) {
  const { sells, buys, available } = dock.market;
  // Begrenzter Händler bzw. Konkurrent: Vorrat je Ware (src/core/market.js).
  const stockCell = (id) => (available ? `<td>${available[id] ?? '–'}</td>` : '');
  const rows = goods.map((g) => {
    const onBoard = transport.cargo[g.id] || 0;
    if (sells[g.id] === undefined && buys[g.id] === undefined && !onBoard) return '';
    return (
      `<tr><td>${g.name}</td><td>${sells[g.id] ?? '–'} / ${buys[g.id] ?? '–'}</td>${stockCell(g.id)}<td>${onBoard}</td><td>` +
      // Beide Knöpfe immer zeigen (sonst springt die Tabelle, sobald die Ware an Bord ist); was nicht geht, ist ausgegraut.
      `<button data-action="load" data-good="${g.id}" data-amount="${step}"${sells[g.id] !== undefined ? '' : ' disabled'}>Kaufen ${step}</button>` +
      `<button data-action="unload" data-good="${g.id}" data-amount="${step}"${buys[g.id] !== undefined && onBoard ? '' : ' disabled'}>Verkaufen ${step}</button>` +
      '</td></tr>'
    );
  });
  const cols = `<colgroup><col class="c-good"><col class="c-price">${available ? '<col class="c-num">' : ''}<col class="c-num"><col class="c-act"></colgroup>`;
  return `<table class="trade market">${cols}<tr><th>Ware</th><th title="Preis kaufen / verkaufen">Kauf / Verk.</th>${available ? '<th>Vorrat</th>' : ''}<th>Schiff</th><th></th></tr>${rows.join('')}</table>`;
}

// Name ändern und Route zuteilen; die Route selbst bearbeitet man im Fenster «Handelsrouten» (U).
function routeSection(game, transport) {
  const route = transport.routeId != null && routeById(game, transport.routeId);
  const next = route?.active && route.stops[transport.routeIndex % route.stops.length];
  const state = route
    ? `Fährt auf <b>${esc(route.name)}</b>${next ? ` · nächster Halt: ${game.world.territories.find((t) => t.id === next.territoryId).name}` : ' (angehalten)'}`
    : 'Keine Route';
  const routes = game.routes.map((r) => option(r.id, esc(r.name), r.id === transport.routeId));
  return (
    `<h4>Handelsroute</h4><p>${state}</p>` +
    `<div><select class="ship-route">${option('', '– keine –', !route)}${routes.join('')}</select> ` +
    '<button class="small" data-action="assign-route">Zuteilen</button> ' +
    '<button class="small" data-action="open-routes">Routen (U)</button></div>'
  );
}

// Flotte: Name, Mitglieder, beitreten, verlassen. Befehle an ein Schiff der Flotte gelten für alle.
function fleetSection(game, transport) {
  if (transport.away || transport.voyage) return '';
  const fleet = transport.fleetId != null && game.fleets.find((f) => f.id === transport.fleetId);
  if (fleet) {
    const members = game.transports.filter((t) => t.fleetId === fleet.id);
    return (
      `<h4>Flotte</h4><p>Gehört zu <b>${esc(fleet.name)}</b> (${members.length} Schiffe: ${members.map((t) => esc(t.name)).join(', ')}). ` +
      'Fahrbefehle gelten für alle; sie fahren im Tempo des langsamsten. Kriegsschiffe kämpfen gemeinsam.</p>' +
      `<div><input class="fleet-name" value="${esc(fleet.name)}" maxlength="30"> <button class="small" data-action="fleet-rename">Umbenennen</button></div>` +
      '<div><button class="small" data-action="fleet-select">Alle wählen</button> <button class="small" data-action="fleet-leave">Flotte verlassen</button> ' +
      '<button class="small" data-action="fleet-dissolve">Flotte auflösen</button></div>'
    );
  }
  const fleets = game.fleets.map((f) => option(f.id, esc(f.name), false));
  return (
    '<h4>Flotte</h4>' +
    (fleets.length ? `<div><select class="ship-fleet">${fleets.join('')}</select> <button class="small" data-action="fleet-join">Beitreten</button></div>` : '') +
    '<div><button class="small" data-action="fleet-new">Neue Flotte</button> <small>oder Umschalt + Rahmen um mehrere Schiffe ziehen</small></div>'
  );
}

// Mehrere Schiffe gewählt (Umschalt + Rahmen): Liste, Flotte bilden.
export function groupInfo(game, ships) {
  const rows = ships.map((t) => `<li><button class="small" data-action="group-pick" data-ship="${t.id}">${esc(t.name)}</button> <small>${game.data.transportById[t.type].name}${t.fleetId != null ? ` · ${esc(game.fleets.find((f) => f.id === t.fleetId)?.name || '')}` : ''}</small></li>`);
  return (
    `<h3>${ships.length} Schiffe gewählt</h3><ul class="ship-group">${rows.join('')}</ul>` +
    '<p>Rechtsklick aufs Meer: alle fahren hin, im Tempo des langsamsten. Rechtsklick auf ein Piratenschiff: alle Kriegsschiffe greifen an.</p>' +
    '<button data-action="group-fleet">Als Flotte zusammenlegen</button> <button data-action="close">Schliessen</button>'
  );
}

// Hinweis und Knopf zum Besiedeln, wenn das Schiff an einer unbesiedelten Insel liegt.
function settleSection(game, transport) {
  const targets = settleTargets(game, transport);
  if (!targets.length || isMoving(transport)) {
    return '<p class="hint">Besiedeln: Holz laden, an eine entdeckte, unbesiedelte Insel fahren, dann hier «Hafen bauen».</p>';
  }
  const harbor = game.data.buildings.find((b) => b.harbor);
  const cost = Object.entries(harbor.cost)
    .map(([id, n]) => `${n} ${id === 'coins' ? 'Münzen' : game.data.goodById[id].name}`)
    .join(', ');
  return (
    `<h4>Insel besiedeln</h4><p>${targets.map((t) => t.name).join(', ')} ist noch unbesiedelt. ` +
    `Ein Hafen kostet ${cost}; Waren kommen aus der Ladung, Münzen aus der Kasse.</p>` +
    '<button data-action="settle">Hafen hier bauen</button>'
  );
}

// Reisen über den Kartenrand: am Rand zur Weltkarte, an einem Ort ausserhalb zurück aufs Meer.
function voyageSection(game, transport) {
  if (transport.voyage) return '';
  if (transport.away) {
    const seconds = travelTime(game, transport.away, null);
    return `<div><button data-action="voyage-home">Zurück aufs Meer (${seconds} s)</button> <button data-action="world">Weltkarte (K)</button></div>`;
  }
  if (!isMoving(transport) && atMapEdge(game, transport)) {
    return '<p><b>Am Kartenrand.</b> <button data-action="world">In andere Region fahren</button></p>';
  }
  return '';
}

// Befehle: Selbstversorgung (alle Schiffe), Begleitschutz und Patrouille (Schiffe mit Kanonen).
function ordersSection(game, transport, type, ui) {
  if (transport.away || transport.voyage) return '';
  const lines = [
    `<button data-action="autoSupply" class="${transport.autoSupply ? 'active' : ''}">Selbstversorgung: ${transport.autoSupply ? 'an' : 'aus'}</button>` +
      ' <small>bei Schaden selbst zur Werft, bei Kohlemangel zu Hafen oder Anlegestelle, danach weiter</small>',
    '<button class="small" data-action="to-shipyard">Zur Werft fahren</button> <small>dort wird repariert; hebt Route und Befehle auf</small>',
  ];
  // Krieg (src/core/conquest.js): Soldaten an Land setzen, wenn der Hafen davor beschädigt ist.
  if ((transport.cargo.soldiers || 0) >= 1) {
    const landing = landingStatus(game, game, transport);
    lines.push(`<button data-action="land" ${landing.ok ? '' : 'disabled'}>${Math.floor(transport.cargo.soldiers)} Soldaten landen</button> <small>${landing.ok ? `greift ${esc(landing.territory.name)} an` : esc(landing.reason)}</small>`);
  }
  if (type.weapon) {
    const escorted = transport.escortId != null && game.transports.find((t) => t.id === transport.escortId);
    if (escorted) lines.push(`Begleitet <b>${esc(escorted.name)}</b> <button class="small" data-action="escort-stop">beenden</button>`);
    const picking = ui?.patrolShipId === transport.id;
    const points = transport.patrol?.points.length || 0;
    lines.push(
      (transport.patrol ? `Patrouille über ${points} Punkte ` : '') +
        `<button class="small" data-action="patrol-pick">${picking ? 'Fertig' : transport.patrol ? 'Punkte hinzufügen' : 'Patrouille festlegen'}</button>` +
        (transport.patrol ? ' <button class="small" data-action="patrol-stop">Patrouille beenden</button>' : '') +
        (picking ? '<br><small>Rechtsklick aufs Meer setzt den nächsten Punkt.</small>' : ''),
    );
    lines.push('<small>Rechtsklick auf ein eigenes Schiff: Begleitschutz · auf ein Piratenschiff: angreifen</small>');
  }
  return `<div class="orders">${lines.map((l) => `<div>${l}</div>`).join('')}</div>`;
}

// Rumpf, Kanonen und Verfolgung.
function combatText(game, transport, type) {
  const hull = Math.ceil(transport.hull ?? type.hull);
  const parts = [`Rumpf ${hull}/${type.hull}${hull < type.hull ? ' (Reparatur an einer eigenen Werft)' : ''}`];
  if (type.weapon) {
    const w = type.weapon;
    parts.push(`Kanonen: ${w.damage} Schaden alle ${w.reload} s, Reichweite ${w.range}`);
    if (w.ammo) {
      const shots = shotsLeft(game, transport);
      const good = game.data.goodById[w.ammo.good].name;
      parts.push(shots > 0 ? `Munition: ${shots} Schuss (1 ${good} = ${w.ammo.shotsPerUnit} Schuss)` : `<b class="bad">Kein ${good} an Bord: Kanonen schweigen</b>`);
    }
    const target = transport.chaseId != null && game.pirates.find((p) => p.id === transport.chaseId);
    if (target) parts.push(`<b>Verfolgt ${target.name}</b>`);
  }
  return `<p${hull < type.hull / 4 ? ' class="bad"' : ''}>${parts.join(' · ')}</p>`;
}

// Dampfschiff: wie lange die Kohle an Bord reicht; ohne Kohle nur Segel.
function fuelText(game, transport, type) {
  if (!type.fuel) return '';
  const good = game.data.goodById[type.fuel.good].name;
  const seconds = (transport.cargo[type.fuel.good] || 0) * type.fuel.secondsPerUnit + (transport.steam || 0);
  const speed = (n) => String(n).replace('.', ',');
  if (seconds <= 0) {
    return `<p class="bad">Keine ${good} an Bord: nur Segel (${speed(type.fuel.withoutSpeed)} statt ${speed(type.speed)} Kacheln/s). ${good} laden!</p>`;
  }
  return `<p>${good} reicht für ${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s Fahrt (1 ${good} je ${type.fuel.secondsPerUnit} s).</p>`;
}

// Inhalt der Tanks (Kohle, Schwarzpulver); belegt keinen Laderaum.
function tankText(game, transport) {
  const parts = Object.entries(transport.cargo)
    .filter(([good, n]) => n > 0 && tankOf(game, transport, good) > 0)
    .map(([good, n]) => `${Math.floor(Math.min(n, tankOf(game, transport, good)))}/${tankOf(game, transport, good)} ${game.data.goodById[good].name}`);
  return parts.length ? `<br><small>Im Tank (zählt nicht zur Ladung): ${parts.join(', ')}</small>` : '';
}

export function shipInfo(game, transport, goods, ui = null) {
  const type = game.data.transportById[transport.type];
  const dock = dockedAt(game, transport);
  const cargo = Object.entries(transport.cargo)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${goods.find((g) => g.id === id)?.name || id} ${n}`)
    .join(', ');
  return (
    `<h3>${esc(transport.name)} <small>${type.name}</small></h3>` +
    `<div><input class="ship-name" value="${esc(transport.name)}" maxlength="24"> <button class="small" data-action="rename">Umbenennen</button></div>` +
    `<p>${statusText(game, transport, dock)}</p>` +
    combatText(game, transport, type) +
    `<p>Ladung ${usedSpace(game, transport)}/${type.capacity}${cargo ? `: ${cargo}` : ''}${tankText(game, transport)}</p>` +
    fuelText(game, transport, type) +
    ordersSection(game, transport, type, ui) +
    voyageSection(game, transport) +
    (dock ? tradeTable(game, transport, dock, goods) : transport.voyage ? '' : settleSection(game, transport)) +
    routeSection(game, transport) +
    fleetSection(game, transport) +
    (transport.away || transport.voyage
      ? ''
      : `<p class="hint">Rechtsklick aufs Meer: dorthin fahren (nimmt das Schiff aus seiner Route). Am Kartenrand geht es in andere Regionen.${type.weapon ? ' Rechtsklick auf ein Piratenschiff: verfolgen und angreifen.' : ''}</p>`) +
    '<button data-action="close">Schliessen</button>'
  );
}
