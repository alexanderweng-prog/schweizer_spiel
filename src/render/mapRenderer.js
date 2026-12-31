// Zeichnet Weltkarte, Gebäude und Bauvorschau auf ein Canvas. Enthält keine Spielregeln.
import { hitPointsOf } from '../core/siege.js';
import { defendersOf } from '../core/conquest.js';
import { buildingAt } from '../core/game.js';
import { defenseRadius } from '../core/events.js';
import { wellbeingRadius } from '../core/wellbeing.js';
import { serviceRadius } from '../core/services.js';
import { isExplored } from '../core/fog.js';
import { drawBadge, drawShape, hasShape } from './buildingShapes.js';
import { drawBuilding, drawCart, drawResource, drawRoad, drawShip, drawSite, drawTerrainDetail, drawWave, hash, tones } from './sprites.js';

const OUTSIDE_COLOR = '#1b2a38';
const FOG_COLOR = '#2c4257';
// Ab dieser Kachelgrösse (Pixel) werden Formen statt einfacher Flächen gezeichnet.
const DETAIL_ZOOM = 6;
const INDUSTRY = ['craft', 'industry', 'factories'];
const MARKER = { notConnected: '#e63946', idle: '#f4a261', ready: '#ffd166', paused: '#b0b0b0', fire: '#ff5400', animals: '#6d4c41' };

export function createMapRenderer(canvas, data) {
  const ctx = canvas.getContext('2d');
  const fogImage = document.createElement('canvas');
  const headings = new Map(); // letzte Fahrtrichtung je Schiff (Kennung; nur Darstellung, Objekte kommen je Zustand neu)
  const terrainColor = Object.fromEntries(data.terrain.map((t) => [t.id, t.color]));
  const resourceColor = Object.fromEntries(data.resources.map((r) => [r.id, r.color]));
  const resourceLook = Object.fromEntries(data.resources.map((r) => [r.id, r.look]));
  // Wasser bleibt einfarbig, sonst zeichnen sich die Gebietsgrenzen im Meer ab.
  const terrainTones = Object.fromEntries(data.terrain.map((t) => [t.id, t.water ? Array(4).fill(t.color) : tones(t.color)]));
  // Rang einer Stufe in ihrer Kette (0 = unterste), für Häuser mit eigener Form.
  const tierRank = (id) => {
    const tier = data.tierById[id];
    return data.tiers.filter((t) => t.map === tier.map).indexOf(tier);
  };
  // Gebäudeform aus den Daten ableiten: Häuser, Felder, Betriebe mit Schornstein, Hafen und Lager.
  const lookOf = (type) =>
    type.look ||
    (type.category === 'farm' ? 'field' : INDUSTRY.includes(type.category) ? 'industry' : type.harbor || type.dock || type.ferry || type.storage ? 'harbor' : 'plain');

  // Canvas an Fenstergrösse und Pixeldichte anpassen.
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ui: { map: angezeigte Karte { x, y, width, height, background }, hover, preview: { x, y, w, h, ok, radius } oder { parts: [...] }, area: { x, y, w, h }, selected, selectedTransport, markers: Map(building → Markerart) }
  function draw(game, camera, ui) {
    const { world } = game;
    const view = { width: canvas.clientWidth, height: canvas.clientHeight };
    const { zoom } = camera;
    const sx = (wx) => Math.round((wx - camera.x) * zoom + view.width / 2);
    const sy = (wy) => Math.round((wy - camera.y) * zoom + view.height / 2);
    const rect = (wx, wy, inset, color, w = 1, h = 1) => {
      ctx.fillStyle = color;
      const x0 = sx(wx + inset);
      const y0 = sy(wy + inset);
      ctx.fillRect(x0, y0, sx(wx + w - inset) - x0, sy(wy + h - inset) - y0);
    };
    const outline = (wx, wy, color, width, w = 1, h = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(sx(wx), sy(wy), sx(wx + w) - sx(wx), sy(wy + h) - sy(wy));
    };
    // Reichweite: alle Punkte im Abstand radius um die Grundfläche (abgerundetes Rechteck).
    const range = (area, radius) => {
      const r = radius + 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx(area.x - r + 0.5), sy(area.y - r + 0.5), (area.w - 1 + 2 * r) * zoom, (area.h - 1 + 2 * r) * zoom, r * zoom);
      ctx.stroke();
    };

    // Schutzbereich (Feuerwache, Jäger): Kreis um die Mitte des Gebäudes.
    // Gestrichelter Kreis: blau = Schutz oder Wohlbefinden, rot = Störung der Wohnhäuser.
    const protection = (area, radius, harmful = false) => {
      ctx.beginPath();
      ctx.arc(sx(area.x + area.w / 2), sy(area.y + area.h / 2), radius * zoom, 0, Math.PI * 2);
      ctx.fillStyle = harmful ? 'rgba(230, 80, 60, 0.12)' : 'rgba(120, 190, 255, 0.12)';
      ctx.fill();
      ctx.setLineDash([8, 5]);
      ctx.strokeStyle = harmful ? 'rgba(240, 120, 100, 0.95)' : 'rgba(160, 210, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // Nur die angezeigte Karte wird gezeichnet; alles ausserhalb bleibt dunkel.
    const map = ui.map || world;
    const mx = map.x || 0;
    const my = map.y || 0;
    const sea = (map.background || 'sea') === 'sea';
    ctx.fillStyle = OUTSIDE_COLOR;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx(mx), sy(my), sx(mx + map.width) - sx(mx), sy(my + map.height) - sy(my));
    ctx.clip();
    ctx.fillStyle = terrainColor[map.background || 'sea'];
    ctx.fillRect(sx(mx), sy(my), sx(mx + map.width) - sx(mx), sy(my + map.height) - sy(my));

    // Sichtbarer Bereich in Weltkoordinaten
    const left = Math.floor(camera.x - view.width / 2 / zoom);
    const top = Math.floor(camera.y - view.height / 2 / zoom);
    const right = Math.ceil(camera.x + view.width / 2 / zoom);
    const bottom = Math.ceil(camera.y + view.height / 2 / zoom);
    const detail = zoom >= DETAIL_ZOOM;

    if (!sea) {
      // Landkarte ausserhalb der Täler: Gebirge mit Gipfeln, leicht abgedunkelt (dort kann man nicht bauen)
      const ground = map.background;
      for (let wy = Math.max(my, top); wy < Math.min(my + map.height, bottom); wy++) {
        for (let wx = Math.max(mx, left); wx < Math.min(mx + map.width, right); wx++) {
          rect(wx, wy, 0, terrainTones[ground][Math.floor(hash(wx, wy) * 4)]);
          if (detail) drawTerrainDetail(ctx, ground, sx(wx), sy(wy), zoom, wx, wy);
        }
      }
      ctx.fillStyle = 'rgba(20, 30, 40, 0.3)';
      ctx.fillRect(sx(mx), sy(my), sx(mx + map.width) - sx(mx), sy(my + map.height) - sy(my));
    }

    if (detail && sea) {
      for (let wy = Math.max(my, top); wy < Math.min(my + map.height, bottom); wy++) {
        for (let wx = Math.max(mx, left); wx < Math.min(mx + map.width, right); wx++) {
          const r = hash(wx, wy, 5);
          if (r < 0.04) drawWave(ctx, sx(wx), sy(wy), zoom, r * 3);
        }
      }
    }

    for (const t of world.territories) {
      // Unentdeckte Gebiete sind nicht zu sehen (dort liegt offenes Meer).
      if (!game.discovered.includes(t.id)) continue;
      for (let ly = Math.max(0, top - t.y); ly < Math.min(t.height, bottom - t.y); ly++) {
        for (let lx = Math.max(0, left - t.x); lx < Math.min(t.width, right - t.x); lx++) {
          const i = ly * t.width + lx;
          const wx = t.x + lx;
          const wy = t.y + ly;
          const terrain = t.terrain[i];
          rect(wx, wy, 0, terrainTones[terrain][Math.floor(hash(wx, wy) * 4)]);
          const res = t.resource[i];
          if (!detail) {
            if (res) rect(wx, wy, 0, resourceColor[res]);
          } else if (res) {
            drawResource(ctx, resourceLook[res], resourceColor[res], sx(wx), sy(wy), zoom, wx, wy);
          } else {
            drawTerrainDetail(ctx, terrain, sx(wx), sy(wy), zoom, wx, wy);
          }
        }
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(zoom * 0.9)}px system-ui, sans-serif`;
    // Eigene Gebäude und die der Konkurrenten (Hausfarbe nach dem Zeitalter des Besitzers, Fahne am Hafen).
    const owners = [game, ...(game.rivals || [])];
    for (const owner of owners) for (const b of owner.buildings) {
      if (b.x + b.w < left || b.x > right || b.y + b.h < top || b.y > bottom) continue;
      if (owner !== game && !game.discovered.includes(b.territoryId)) continue;
      const type = data.buildingById[b.type];
      if (type.road) {
        if (!detail) rect(b.x, b.y, 0, type.color);
        else drawRoad(ctx, type.color, sx(b.x), sy(b.y), zoom, roadLinks(b));
        continue;
      }
      const marker = ui.markers.get(b);
      if (b.site) {
        const need = Object.values(b.site.goods).reduce((a, n) => a + n, 0);
        const got = Object.values(b.site.delivered).reduce((a, n) => a + n, 0);
        drawSite(ctx, sx(b.x), sy(b.y), b.w * zoom, b.h * zoom, zoom, need ? got / need : 1, b.site.progress);
        if (marker) rect(b.x + b.w - 0.42, b.y + 0.08, 0, MARKER[marker], 0.34, 0.34);
        continue;
      }
      // Häuser wechseln ihr Aussehen mit dem Zeitalter.
      const houseColor = b.tier && (data.eraById[owner.era].houseColors?.[b.tier] || data.tierById[b.tier].color);
      if (!detail) {
        rect(b.x, b.y, 0.06, houseColor || type.color, b.w, b.h);
      } else {
        // Bewegung (Rauch, Mühlenflügel, Säge) nur, wenn der Betrieb läuft
        const phase = !marker && !b.paused ? (game.time / 3 + b.id * 0.37) % 1 : 0;
        if (hasShape(type.look)) {
          drawShape(ctx, type.look, houseColor || type.color, sx(b.x), sy(b.y), b.w * zoom, b.h * zoom, zoom, phase, b.tier ? tierRank(b.tier) : b.level || 0);
          if (type.symbol && zoom >= 12) drawBadge(ctx, type.symbol, sx(b.x), sy(b.y), zoom);
        } else {
          const kind = houseColor ? 'house' : lookOf(type);
          drawBuilding(ctx, kind, houseColor || type.color, sx(b.x), sy(b.y), b.w * zoom, b.h * zoom, zoom, kind === 'industry' ? phase : 0);
        }
      }
      if (type.symbol && zoom >= 8 && !houseColor && !(detail && hasShape(type.look))) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillText(type.symbol, sx(b.x + b.w / 2) + 1, sy(b.y + b.h / 2) + 1);
        ctx.fillStyle = '#fff';
        ctx.fillText(type.symbol, sx(b.x + b.w / 2), sy(b.y + b.h / 2));
      }
      if (owner !== game && type.harbor) {
        // Fahne in der Farbe des Konkurrenten
        rect(b.x + b.w - 0.15, b.y - 0.9, 0, '#3a2a1a', 0.12, 1.1);
        rect(b.x + b.w - 0.03, b.y - 0.9, 0, owner.color, 0.8, 0.5);
      } else if (owner !== game && zoom >= 6) rect(b.x + 0.06, b.y + 0.06, 0, owner.color, 0.28, 0.28);
      const evColor = data.eventById[marker]?.color;
      if (evColor) rect(b.x, b.y, 0, evColor, b.w, b.h);
      if (marker) rect(b.x + b.w - 0.42, b.y + 0.08, 0, MARKER[marker] || evColor, 0.34, 0.34);
      // Krieg (src/core/siege.js): beschädigt = dunkler Schleier mit rotem Kreuz; beschossen = Lebensbalken.
      if (b.wrecked) {
        rect(b.x, b.y, 0, 'rgba(20, 15, 10, 0.55)', b.w, b.h);
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = Math.max(1.5, zoom * 0.12);
        ctx.beginPath();
        ctx.moveTo(sx(b.x + 0.2), sy(b.y + 0.2));
        ctx.lineTo(sx(b.x + b.w - 0.2), sy(b.y + b.h - 0.2));
        ctx.moveTo(sx(b.x + b.w - 0.2), sy(b.y + 0.2));
        ctx.lineTo(sx(b.x + 0.2), sy(b.y + b.h - 0.2));
        ctx.stroke();
      }
      if (b.damage) {
        const share = Math.max(0, 1 - b.damage / hitPointsOf(game, b));
        const w = Math.max(16, b.w * zoom);
        const x0 = sx(b.x + b.w / 2) - w / 2;
        const y0 = sy(b.y) - 7;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x0 - 1, y0 - 1, w + 2, 6);
        ctx.fillStyle = share > 0.5 ? '#5cc46a' : share > 0.25 ? '#f4a261' : '#e63946';
        ctx.fillRect(x0, y0, w * share, 4);
      }
    }

    // Kämpfe auf Inseln (src/core/conquest.js): Angreifer gegen Verteidiger über dem Hafen.
    for (const battle of game.battles || []) {
      const harbor = owners.flatMap((o) => o.buildings).find((b) => b.territoryId === battle.territoryId && data.buildingById[b.type].harbor);
      if (!harbor) continue;
      const text = `⚔ ${Math.ceil(battle.attackers)} : ${Math.ceil(defendersOf(game, battle))}`;
      ctx.font = `bold ${Math.max(11, Math.round(zoom * 0.8))}px system-ui, sans-serif`;
      const x = sx(harbor.x + harbor.w / 2);
      const y = sy(harbor.y) - Math.max(14, zoom);
      const w = ctx.measureText(text).width + 10;
      ctx.fillStyle = 'rgba(120, 20, 20, 0.85)';
      ctx.fillRect(x - w / 2, y - 9, w, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, x, y);
    }
    ctx.font = `bold ${Math.round(zoom * 0.9)}px system-ui, sans-serif`;

    // Gebietsweite Ereignisse (Sturm, Missernte) als Schleier über dem Gebiet
    for (const ev of game.events) {
      if (!ev.territoryId) continue;
      const t = world.territories.find((x) => x.id === ev.territoryId);
      rect(t.x, t.y, 0, ev.type === 'storm' ? 'rgba(60, 70, 90, 0.35)' : 'rgba(150, 120, 40, 0.18)', t.width, t.height);
    }

    // Händlerposten
    for (const t of world.territories) {
      if (!t.trader || t.offMap || !game.discovered.includes(t.id)) continue;
      const px = t.x + t.start.x;
      const py = t.y + t.start.y;
      rect(px - 0.5, py - 0.5, 0, '#7b2cbf', 2, 2);
      if (zoom >= 8) {
        ctx.fillStyle = '#fff';
        ctx.fillText('$', sx(px + 0.5), sy(py + 0.5));
      }
    }

    // Karren auf den Wegen
    if (zoom >= 4) {
      for (const c of [...(game.carts || []), ...(game.rivals || []).flatMap((r) => r.carts)]) {
        if (c.x < left - 1 || c.x > right + 1 || c.y < top - 1 || c.y > bottom + 1) continue;
        drawCart(ctx, sx(c.x), sy(c.y), zoom, !!c.cargo);
      }
    }

    // Nebel und Schiffe gibt es nur auf der Seekarte.
    if (sea) drawFog();
    if (zoom >= 20) drawGrid(left, top, right, bottom);

    if (sea) drawTransports();
    ctx.restore();

    if (ui.selected) {
      const b = ui.selected;
      outline(b.x, b.y, '#ffffff', 3, b.w, b.h);
      const near = data.buildingById[b.type].nearResource;
      if (near) range(b, near.radius);
      const guard = defenseRadius(data, b.type);
      if (guard) protection(b, guard);
      const reach = wellbeingRadius(game, b.type, b);
      if (reach) protection(b, reach, !data.buildingById[b.type].wellbeing);
      const serves = serviceRadius(game, b.type);
      if (serves) protection(b, serves);
      const gun = data.buildingById[b.type].weapon;
      if (gun) protection(b, gun.range, true);
    }
    const previewColor = (ok) => (ok ? 'rgba(80, 220, 120, 0.55)' : 'rgba(230, 57, 70, 0.55)');
    if (ui.area) {
      const a = ui.area;
      rect(a.x, a.y, 0, 'rgba(255, 209, 102, 0.25)', a.w, a.h);
      outline(a.x, a.y, '#ffd166', 2, a.w, a.h);
    } else if (ui.preview?.parts) {
      for (const p of ui.preview.parts) rect(p.x, p.y, 0, previewColor(p.ok), p.w, p.h);
    } else if (ui.preview) {
      const p = ui.preview;
      rect(p.x, p.y, 0, previewColor(p.ok), p.w, p.h);
      if (p.radius) range(p, p.radius);
      const gun = data.buildingById[p.type]?.weapon; // Abreissen hat keinen Typ
      if (gun) {
        // Geschütze: Reichweite der neuen und der bestehenden (auch des Hafens).
        for (const b of game.buildings) { const w = data.buildingById[b.type].weapon; if (w) protection(b, w.range, true); }
        protection(p, gun.range, true);
      }
      if (p.defense) {
        // Bestehende Gebäude derselben Art zeigen, welche Bereiche schon geschützt sind.
        for (const b of game.buildings) if (b.type === p.type) protection(b, p.defense);
        protection(p, p.defense);
      }
      const reach = wellbeingRadius(game, p.type);
      if (reach) {
        const harmful = !data.buildingById[p.type].wellbeing;
        if (!harmful) for (const b of game.buildings) if (b.type === p.type) protection(b, wellbeingRadius(game, b.type, b));
        protection(p, reach, harmful);
      }
      // Einrichtungen (Arztpraxis, Schule …): Reichweite der neuen und der bestehenden gleicher Art.
      const serves = serviceRadius(game, p.type);
      if (serves) {
        for (const b of game.buildings) if (b.type === p.type) protection(b, serves);
        protection(p, serves);
      }
    } else if (ui.hover) {
      outline(ui.hover.x, ui.hover.y, '#ffffff', 2);
    }

    // Weg verbindet sich mit benachbarten Wegen und Gebäuden.
    function roadLinks(b) {
      const at = (dx, dy) => !!buildingAt(game, b.x + dx, b.y + dy);
      return { left: at(-1, 0), right: at(1, 0), up: at(0, -1), down: at(0, 1) };
    }

    function drawTransports() {
      const selected = ui.selectedTransport;
      // Mit hervorgehoben: per Rahmen gewählte Schiffe und die Flotte des gewählten Schiffs
      const inGroup = (t) => !!ui.shipGroup?.includes(t.id) || (selected?.fleetId != null && t.fleetId === selected.fleetId);
      if (selected?.path.length) {
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(sx(selected.x), sy(selected.y));
        for (const p of selected.path) ctx.lineTo(sx(p.x + 0.5), sy(p.y + 0.5));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Gewähltes Schiff: Patrouille als gestrichelter Rundkurs, Begleitschutz als Linie zum begleiteten Schiff
      if (selected?.patrol) {
        const pts = selected.patrol.points;
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(sx(p.x + 0.5), sy(p.y + 0.5)) : ctx.moveTo(sx(p.x + 0.5), sy(p.y + 0.5))));
        if (pts.length > 2) ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffd166';
        for (const p of pts) {
          ctx.beginPath();
          ctx.arc(sx(p.x + 0.5), sy(p.y + 0.5), 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const escorted = selected?.escortId != null && game.transports.find((t) => t.id === selected.escortId);
      if (escorted) {
        ctx.strokeStyle = 'rgba(120, 200, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx(selected.x), sy(selected.y));
        ctx.lineTo(sx(escorted.x), sy(escorted.y));
        ctx.stroke();
      }
      // Treibgut versenkter Schiffe: kleine Kisten
      for (const f of game.flotsam) {
        if (!isExplored(game, f.x, f.y)) continue;
        const s = Math.max(4, zoom * 0.35);
        for (const [dx, dy] of [[-0.25, -0.1], [0.2, 0.15], [0, -0.3]]) {
          ctx.fillStyle = '#8b5a2b';
          ctx.fillRect(sx(f.x + dx) - s / 2, sy(f.y + dy) - s / 2, s, s);
          ctx.strokeStyle = '#3b2412';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx(f.x + dx) - s / 2, sy(f.y + dy) - s / 2, s, s);
        }
      }
      // Eigene Schiffe und Piraten (Piraten nur in erkundeten Gebieten)
      const pirates = game.pirates.filter((p) => isExplored(game, p.x, p.y));
      // Schiffe der Konkurrenten (Segel in ihrer Farbe), ebenfalls nur in erkundeten Gebieten
      const sailColor = new Map();
      const atWar = new Set();
      for (const r of game.rivals || []) {
        for (const s of r.transports) {
          if (!isExplored(game, s.x, s.y)) continue;
          sailColor.set(s, r.color);
          if (r.war) atWar.add(s); // im Krieg rot umrandet wie Piraten (src/core/war.js)
        }
      }
      for (const t of [...game.transports, ...pirates, ...sailColor.keys()]) {
        if (t.away || t.voyage) continue; // ausserhalb der Karte
        const type = data.transportById[t.type];
        // Grösse nach Ladung: Boot 20 → 1,4 Kacheln, grosses Handelsschiff 140 → 2,6 Kacheln
        const length = Math.max(10, zoom * (1.2 + Math.min(1.4, type.capacity / 100)));
        const next = t.path[0];
        if (next) headings.set(t.id, Math.atan2(next.y + 0.5 - t.y, next.x + 0.5 - t.x));
        drawShip(ctx, sailColor.get(t) || type.color || '#f1e3c6', sx(t.x), sy(t.y), length, headings.get(t.id) || 0, !!next, t === selected || inGroup(t));
        // Rumpfbalken bei Schaden, rot umrandet bei Piraten
        if (t.hull != null && t.hull < type.hull) {
          const w = Math.max(16, length);
          const x0 = sx(t.x) - w / 2;
          const y0 = sy(t.y) - length * 0.75;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(x0 - 1, y0 - 1, w + 2, 6);
          const share = Math.max(0, t.hull / type.hull);
          ctx.fillStyle = share > 0.5 ? '#5cc46a' : share > 0.25 ? '#f4a261' : '#e63946';
          ctx.fillRect(x0, y0, w * share, 4);
        }
        if (type.enemy || atWar.has(t)) {
          ctx.strokeStyle = '#e63946';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx(t.x), sy(t.y), length * 0.75, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // Kanonenschüsse: kurze helle Linie mit Mündungsfeuer
      for (const s of game.shots) {
        ctx.strokeStyle = 'rgba(255, 230, 150, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx(s.from.x), sy(s.from.y));
        ctx.lineTo(sx(s.to.x), sy(s.to.y));
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 140, 40, 0.9)';
        ctx.beginPath();
        ctx.arc(sx(s.to.x), sy(s.to.y), Math.max(3, zoom * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nebel über nicht erkundeten Feldern und über noch nicht entdeckten Gebieten (Schiffe bleiben sichtbar).
    // Nebel mit weichen Rändern: ein Bildpunkt je Nebelfeld, beim Vergrössern geglättet.
    // Unentdeckte Inseln werden gar nicht gezeichnet (siehe oben), dort zeigt die Karte Meer.
    function drawFog() {
      const size = data.rules.fogCell;
      const { cols, rows, explored } = game.fog;
      if (fogImage.width !== cols || fogImage.height !== rows) {
        fogImage.width = cols;
        fogImage.height = rows;
      }
      const fctx = fogImage.getContext('2d');
      const pixels = fctx.createImageData(cols, rows);
      const [red, green, blue] = [1, 3, 5].map((i) => parseInt(FOG_COLOR.slice(i, i + 2), 16));
      for (let i = 0; i < explored.length; i++) {
        pixels.data.set([red, green, blue, explored[i] ? 0 : 255], i * 4);
      }
      fctx.putImageData(pixels, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fogImage, sx(0), sy(0), cols * size * zoom, rows * size * zoom);
    }

    function drawGrid(x0, y0, x1, y1) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = x0; x <= x1; x++) {
        ctx.moveTo(sx(x) + 0.5, sy(y0));
        ctx.lineTo(sx(x) + 0.5, sy(y1));
      }
      for (let y = y0; y <= y1; y++) {
        ctx.moveTo(sx(x0), sy(y) + 0.5);
        ctx.lineTo(sx(x1), sy(y) + 0.5);
      }
      ctx.stroke();
    }
  }

  return { resize, draw };
}
