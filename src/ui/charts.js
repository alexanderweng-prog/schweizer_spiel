// Einfache Diagramme als SVG/HTML-Text: Linien über die Zeit, waagrechte Balken (auch zweiseitig).
// Farben: dunkle Stufen der geprüften Kategorienpalette (Skill «dataviz», geprüft gegen den Fensterhintergrund #141e28).
// Hover: Die Daten der Liniendiagramme liegen in `chartData` (Schlüssel = data-chart), hud.js zeigt Fadenkreuz und Tooltip.

// Eine Nachkommastelle mit Komma (2,5).
export const decimal = (n) => n.toFixed(1).replace('.', ',');

export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
export const UP = '#338ced'; // zweiseitige Balken: Zunahme (blau)
export const DOWN = '#eb6263'; // Abnahme (rot)
const SURFACE = '#141e28';
const GRID = '#2b3642';
const AXIS = '#4a5562';
const TEXT_2 = '#9c9c9c';

export const chartData = new Map();

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Runde Achsenwerte: 1, 2, 5 × 10^n.
function niceMax(value) {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((f) => f * step).find((v) => v >= value);
}
export const compact = (n) => (Math.abs(n) >= 10000 ? `${Math.round(n / 1000)}K` : String(Math.round(n)));

// Liniendiagramm. series: [{ name, color, values }], times: Spielsekunden je Wert (gleich lang wie values).
export function lineChart(id, times, series, { width = 400, height = 150 } = {}) {
  if (times.length < 2) return '<p class="hint">Noch zu wenig Daten: alle 10 Sekunden kommt ein Wert dazu.</p>';
  const m = { left: 38, right: 70, top: 8, bottom: 20 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const t0 = times[0];
  const t1 = times.at(-1);
  const max = niceMax(Math.max(...series.flatMap((s) => s.values)));
  const x = (t) => m.left + ((t - t0) / (t1 - t0)) * w;
  const y = (v) => m.top + h - (v / max) * h;
  const ticks = [0, max / 2, max];
  const grid = ticks
    .map((v) => `<line x1="${m.left}" x2="${m.left + w}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="1"/>` +
      `<text x="${m.left - 5}" y="${y(v) + 4}" text-anchor="end" fill="${TEXT_2}" font-size="11">${compact(v)}</text>`)
    .join('');
  const minutes = Math.round((t1 - t0) / 60);
  const axis =
    `<text x="${m.left}" y="${height - 5}" fill="${TEXT_2}" font-size="11">${minutes ? `vor ${minutes} min` : `vor ${Math.round(t1 - t0)} s`}</text>` +
    `<text x="${m.left + w}" y="${height - 5}" text-anchor="end" fill="${TEXT_2}" font-size="11">jetzt</text>`;
  // Endbeschriftung: Wert und Name; liegen zwei zu nah, wandert der Name in die Legende (Tooltip zeigt alles).
  const ends = series.map((s) => ({ s, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
  const lines = series
    .map((s) => {
      const points = s.values.map((v, i) => `${x(times[i]).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      return `<polyline points="${points}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
        `<circle cx="${x(t1)}" cy="${y(s.values.at(-1))}" r="4" fill="${s.color}" stroke="${SURFACE}" stroke-width="2"/>`;
    })
    .join('');
  const labels = ends
    .map(({ s, y: ly }, i) => {
      const crowded = i > 0 && ly - ends[i - 1].y < 12;
      return crowded ? '' : `<text x="${m.left + w + 8}" y="${ly + 4}" fill="#efefef" font-size="11"><tspan font-weight="bold">${compact(s.values.at(-1))}</tspan> <tspan fill="${TEXT_2}">${esc(s.name)}</tspan></text>`;
    })
    .join('');
  chartData.set(id, { times, series, left: m.left, width: w, top: m.top, height: h });
  const legend = series.length > 1
    ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`
    : '';
  return (
    legend +
    `<svg class="line-chart" data-chart="${id}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">` +
    `${grid}${axis}${lines}${labels}` +
    `<line class="crosshair" x1="0" x2="0" y1="${m.top}" y2="${m.top + h}" stroke="${TEXT_2}" stroke-width="1" visibility="hidden"/></svg>` +
    valueTable(id, times, series)
  );
}

// Dieselben Werte als Tabelle (aufklappbar): ein Wert je Minute, neueste oben, höchstens 15 Zeilen.
function valueTable(id, times, series) {
  const rows = [];
  const t1 = times.at(-1);
  for (let i = times.length - 1; i >= 0 && rows.length < 15; i--) {
    const ago = Math.round(t1 - times[i]);
    if (ago % 60 > 5 && ago % 60 < 55) continue; // nur etwa volle Minuten
    const when = ago < 5 ? 'jetzt' : `vor ${Math.round(ago / 60)} min`;
    rows.push(`<tr><td>${when}</td>${series.map((s) => `<td class="n">${Math.round(s.values[i])}</td>`).join('')}</tr>`);
  }
  return (
    `<details class="value-table" data-table="${id}"><summary>Werte als Tabelle</summary>` +
    `<table><tr><th></th>${series.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr>${rows.join('')}</table></details>`
  );
}

// Waagrechte Balken. rows: [{ label, value, text, tip }]. Mit `diverging` wachsen Balken von der Mitte nach links (−) und rechts (+).
export function barChart(rows, { color = SERIES[0], diverging = false, max = null } = {}) {
  if (!rows.length) return '<p class="hint">Keine Werte.</p>';
  const top = max ?? Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9);
  const body = rows
    .map((r) => {
      const share = Math.min(1, Math.abs(r.value) / top);
      let bar;
      if (diverging) {
        const width = share * 50;
        const style = r.value >= 0
          ? `left:50%;width:${width}%;background:${UP};border-radius:0 4px 4px 0`
          : `left:${50 - width}%;width:${width}%;background:${DOWN};border-radius:4px 0 0 4px`;
        bar = `<span class="track diverging"><i style="${style}"></i></span>`;
      } else {
        bar = `<span class="track"><i style="left:0;width:${share * 100}%;background:${color};border-radius:0 4px 4px 0"></i></span>`;
      }
      return `<div class="bar-row" data-tip="${esc(r.tip || `${r.label}: ${r.text ?? r.value}`)}"><span class="bar-label">${esc(r.label)}</span>${bar}<span class="bar-value">${esc(r.text ?? r.value)}</span></div>`;
    })
    .join('');
  return `<div class="bars">${body}</div>`;
}

// Kennzahl: Name, Wert, optional Zusatz.
export const statTile = (label, value, note = '') =>
  `<div class="tile"><small>${esc(label)}</small><b>${esc(value)}</b>${note ? `<small>${note}</small>` : ''}</div>`;
