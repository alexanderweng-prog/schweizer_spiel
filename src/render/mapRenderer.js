// Zeichnet die Weltkarte auf ein Canvas. Enthält keine Spielregeln.

const OUTSIDE_COLOR = '#1b2a38';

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

  function draw(world, camera, hover) {
    const view = { width: canvas.clientWidth, height: canvas.clientHeight };
    const { zoom } = camera;
    const sx = (wx) => Math.round((wx - camera.x) * zoom + view.width / 2);
    const sy = (wy) => Math.round((wy - camera.y) * zoom + view.height / 2);
    const tile = (wx, wy, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(sx(wx), sy(wy), sx(wx + 1) - sx(wx), sy(wy + 1) - sy(wy));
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
    const inset = zoom >= 6 ? 0.2 : 0; // bei kleinem Zoom füllt der Rohstoff die ganze Kachel

    for (const t of world.territories) {
      for (let ly = Math.max(0, top - t.y); ly < Math.min(t.height, bottom - t.y); ly++) {
        for (let lx = Math.max(0, left - t.x); lx < Math.min(t.width, right - t.x); lx++) {
          const i = ly * t.width + lx;
          const wx = t.x + lx;
          const wy = t.y + ly;
          tile(wx, wy, terrainColor[t.terrain[i]]);
          const res = t.resource[i];
          if (res) {
            ctx.fillStyle = resourceColor[res];
            const x0 = sx(wx + inset);
            const y0 = sy(wy + inset);
            ctx.fillRect(x0, y0, sx(wx + 1 - inset) - x0, sy(wy + 1 - inset) - y0);
          }
        }
      }
      drawStart(t.x + t.start.x, t.y + t.start.y);
    }

    if (zoom >= 20) drawGrid(left, top, right, bottom);
    if (hover) outline(hover.x, hover.y, '#ffffff', 2);

    function drawStart(wx, wy) {
      outline(wx, wy, '#d7263d', 3);
      ctx.fillStyle = '#d7263d';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('Start', sx(wx + 1) + 4, sy(wy) + 4);
    }

    function outline(wx, wy, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(sx(wx), sy(wy), sx(wx + 1) - sx(wx), sy(wy + 1) - sy(wy));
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
