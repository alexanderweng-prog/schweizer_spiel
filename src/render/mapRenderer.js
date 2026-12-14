// Zeichnet Weltkarte, Gebäude und Bauvorschau auf ein Canvas. Enthält keine Spielregeln.

const OUTSIDE_COLOR = '#1b2a38';
const MARKER = { notConnected: '#e63946', idle: '#f4a261', ready: '#ffd166' };

export function createMapRenderer(canvas, data) {
  const ctx = canvas.getContext('2d');
  const terrainColor = Object.fromEntries(data.terrain.map((t) => [t.id, t.color]));
  const resourceColor = Object.fromEntries(data.resources.map((r) => [r.id, r.color]));

  // Canvas an Fenstergrösse und Pixeldichte anpassen.
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ui: { hover, preview: { x, y, ok, radius }, selected, markers: Map(building → Markerart) }
  function draw(game, camera, ui) {
    const { world } = game;
    const view = { width: canvas.clientWidth, height: canvas.clientHeight };
    const { zoom } = camera;
    const sx = (wx) => Math.round((wx - camera.x) * zoom + view.width / 2);
    const sy = (wy) => Math.round((wy - camera.y) * zoom + view.height / 2);
    const rect = (wx, wy, inset, color) => {
      ctx.fillStyle = color;
      const x0 = sx(wx + inset);
      const y0 = sy(wy + inset);
      ctx.fillRect(x0, y0, sx(wx + 1 - inset) - x0, sy(wy + 1 - inset) - y0);
    };
    const outline = (wx, wy, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(sx(wx), sy(wy), sx(wx + 1) - sx(wx), sy(wy + 1) - sy(wy));
    };
    const circle = (wx, wy, radius, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx(wx + 0.5), sy(wy + 0.5), (radius + 0.5) * zoom, 0, Math.PI * 2);
      ctx.stroke();
    };

    ctx.fillStyle = OUTSIDE_COLOR;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.fillStyle = terrainColor.sea;
    ctx.fillRect(sx(0), sy(0), sx(world.width) - sx(0), sy(world.height) - sy(0));

    // Sichtbarer Bereich in Weltkoordinaten
    const left = Math.floor(camera.x - view.width / 2 / zoom);
    const top = Math.floor(camera.y - view.height / 2 / zoom);
    const right = Math.ceil(camera.x + view.width / 2 / zoom);
    const bottom = Math.ceil(camera.y + view.height / 2 / zoom);
    const visible = (x, y) => x >= left && x < right && y >= top && y < bottom;
    const resourceInset = zoom >= 6 ? 0.2 : 0;

    for (const t of world.territories) {
      for (let ly = Math.max(0, top - t.y); ly < Math.min(t.height, bottom - t.y); ly++) {
        for (let lx = Math.max(0, left - t.x); lx < Math.min(t.width, right - t.x); lx++) {
          const i = ly * t.width + lx;
          rect(t.x + lx, t.y + ly, 0, terrainColor[t.terrain[i]]);
          const res = t.resource[i];
          if (res) rect(t.x + lx, t.y + ly, resourceInset, resourceColor[res]);
        }
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(zoom * 0.55)}px system-ui, sans-serif`;
    for (const b of game.buildings) {
      if (!visible(b.x, b.y)) continue;
      const type = data.buildingById[b.type];
      if (type.road) {
        rect(b.x, b.y, 0, type.color);
        continue;
      }
      rect(b.x, b.y, 0.06, b.tier ? data.tierById[b.tier].color : type.color);
      if (type.symbol && zoom >= 12) {
        ctx.fillStyle = '#fff';
        ctx.fillText(type.symbol, sx(b.x + 0.5), sy(b.y + 0.5));
      }
      const marker = ui.markers.get(b);
      if (marker) rect(b.x + 0.62, b.y + 0.04, 0.04, MARKER[marker]);
    }

    if (zoom >= 20) drawGrid(left, top, right, bottom);

    if (ui.selected) {
      outline(ui.selected.x, ui.selected.y, '#ffffff', 3);
      const near = data.buildingById[ui.selected.type].nearResource;
      if (near) circle(ui.selected.x, ui.selected.y, near.radius, 'rgba(255,255,255,0.8)');
    }
    if (ui.preview) {
      const { x, y, ok, radius } = ui.preview;
      rect(x, y, 0, ok ? 'rgba(80, 220, 120, 0.55)' : 'rgba(230, 57, 70, 0.55)');
      if (radius) circle(x, y, radius, 'rgba(255,255,255,0.8)');
    } else if (ui.hover) {
      outline(ui.hover.x, ui.hover.y, '#ffffff', 2);
    }

    function drawGrid(x0, y0, x1, y1) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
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
