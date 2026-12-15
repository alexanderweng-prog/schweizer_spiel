// Spielhilfe im Fenster «Hilfe und Legende»: Spielablauf, Bevölkerung, Produktionsketten, Gebäude,
// Legende und Tasten. Zahlen und Ketten kommen aus den Spieldaten, damit die Hilfe aktuell bleibt.
import { chainGoals, chainOf, producersOf, usesOf } from '../core/guide.js';
import { formatCost } from './hud.js';

const TABS = [
  ['start', 'Spielablauf'],
  ['tiers', 'Bevölkerung'],
  ['chains', 'Produktionsketten'],
  ['goods', 'Waren'],
  ['buildings', 'Gebäude'],
  ['legend', 'Legende'],
  ['keys', 'Tasten'],
];

const goodName = (data, id) => data.goodById[id].name;
const list = (items) => (items.length ? items.join(', ') : '–');

// Was ein Gebäude braucht, um zu arbeiten: Vorkommen, Gelände, Forschung.
function requirements(data, b) {
  const parts = [];
  if (b.nearResource) parts.push(`${data.resourceById[b.nearResource.id].name} in Reichweite ${b.nearResource.radius}`);
  if (b.touchesTerrain) parts.push(`an ${data.terrainById[b.touchesTerrain].name}`);
  if (b.unlock?.research) parts.push(`Forschung «${data.researchById[b.unlock.research].name}»`);
  return parts;
}

// «Weizen + Malz → Bier, 60 s»
function productionText(data, b) {
  const p = b.production;
  if (!p) return '';
  const inputs = Object.entries(p.inputs || {}).map(([g, n]) => `${n} ${goodName(data, g)}`);
  const outputs = Object.entries(p.outputs || {}).map(([g, n]) => `${n} ${goodName(data, g)}`);
  if (p.research) outputs.push(`${p.research} Forschungspunkt`);
  if (p.coins) outputs.push(`${p.coins} Münzen`);
  return `${inputs.length ? `${inputs.join(' + ')} → ` : ''}${outputs.join(' + ')} in ${p.time} s`;
}

function chainHtml(data, nodes) {
  return (
    '<ul class="chain">' +
    nodes
      .map((node) => {
        const extra = [
          node.building.workers && `${node.building.workers.count} ${data.tierById[node.building.workers.tier].name}`,
          ...requirements(data, node.building),
        ].filter(Boolean);
        const inputs = node.inputs
          .map((i) =>
            i.producers.length
              ? `<li><b>${goodName(data, i.good)}</b> aus ${chainHtml(data, i.producers)}</li>`
              : `<li><b>${goodName(data, i.good)}</b> (wird nicht hergestellt, nur Handel)</li>`,
          )
          .join('');
        return (
          `<li><span class="building">${node.building.name}</span> <small>${productionText(data, node.building)}` +
          `${extra.length ? ` · ${extra.join(' · ')}` : ''}</small>${inputs ? `<ul>${inputs}</ul>` : ''}</li>`
        );
      })
      .join('') +
    '</ul>'
  );
}

const SECTIONS = {
  start: (data) => {
    const harbor = data.buildings.find((b) => b.harbor);
    return `
      <h4>Ziel</h4>
      <p>Baue eine Siedlung auf, versorge die Bewohner mit Waren und lass sie aufsteigen. Höhere Stufen zahlen mehr Steuern
      und schalten neue Betriebe frei. Später besiedelst du weitere Inseln und verbindest sie mit Schiffen.</p>
      <h4>1. Der Anfang</h4>
      <p>Du startest mit einem <b>${harbor.name}</b> an der Küste und einem Boot. Der ${harbor.name} ist Lager und bringt
      ${harbor.residents ? `${harbor.residents.count} ${data.tierById[harbor.residents.tier].name}` : 'Bewohner'} als feste Arbeitskräfte.</p>
      <h4>2. Wege</h4>
      <p>Jedes Gebäude braucht eine Wegverbindung zu einem Hafen oder Lager. Wege baust du durch Ziehen.
      Ein rotes Viereck auf einem Gebäude heisst: keine Verbindung.</p>
      <h4>3. Wohnhäuser und Bedürfnisse</h4>
      <p>Wohnhäuser bringen Bewohner. Sie zahlen Steuern und arbeiten in den Betrieben. Jedes erfüllte Bedürfnis
      (siehe «Bevölkerung») lässt mehr Bewohner einziehen. Fehlen Waren, ziehen Bewohner aus.</p>
      <h4>4. Betriebe und Arbeitskräfte</h4>
      <p>Betriebe stellen Waren her und kosten Unterhalt (Münzen pro Minute). Sie brauchen Arbeitskräfte einer bestimmten Stufe
      auf derselben Insel. Fehlen Leute, arbeiten alle Betriebe dieser Stufe langsamer. Rohstoffbetriebe brauchen ein Vorkommen
      in Reichweite; die Vorschau zeigt den Kreis. Betriebe lassen sich stilllegen, dann kosten sie weniger.
      Die Übersicht «Waren» (G) zeigt Vorrat und Arbeitskräfte.</p>
      <h4>5. Aufsteigen</h4>
      <p>Sind alle Bedürfnisse eines Hauses erfüllt, erscheint ein gelbes Viereck. Haus anklicken und «Aufsteigen» wählen.
      Der Aufstieg kostet Baumaterial und braucht teils eine Forschung.</p>
      <h4>6. Forschung und Zeitalter</h4>
      <p>Die Schreibstube macht aus Holz Forschungspunkte. Mit den Punkten schaltest du im Fenster «Forschung» (T) neue Gebäude frei.
      Eine Forschung wird erst ab einer Einwohnerzahl verfügbar. Teure Forschungen führen ins nächste Zeitalter.</p>
      <h4>7. Schiffe und neue Inseln</h4>
      <p>Schiff anklicken, dann Rechtsklick aufs Meer: Das Schiff fährt dorthin und lichtet den Nebel. Inseln in Sichtweite
      werden entdeckt. Waren lädst du im Schiffsfenster, wenn das Schiff an Hafen oder Anlegestelle liegt.
      Für eine neue Insel Baumaterial laden, hinfahren und im Schiffsfenster «Hafen hier bauen» wählen.
      Jede Insel hat ihren eigenen Vorrat. Handelsrouten (U) bringen Waren selbständig hin und her: Route anlegen, Halte und Ladeanweisungen festlegen, Schiffe zuteilen, starten. Schiffe haben Namen, die du im Schiffsfenster ändern kannst.
      Der Händler (lila Feld) kauft und verkauft Waren. Anlegestellen an der Küste verkürzen die Wege.</p>
      <h4>8. Ereignisse</h4>
      <p>Je nach Schwierigkeit kommen Sturm, Missernte, wilde Tiere und Brände. Ein Jäger in der Nähe schützt vor wilden Tieren,
      eine Feuerwache löscht Brände. Bei «Friedlich» gibt es keine Ereignisse.</p>
      <p class="hint">Alle Mengen, Preise und Zeiten sind vorläufig.</p>`;
  },

  tiers: (data) =>
    data.tiers
      .map((t) => {
        const needs = t.needs.map((n) => goodName(data, n.good));
        const upgrade = t.upgrade
          ? `Aufstieg zu ${data.tierById[t.upgrade.to].name}: ${formatCost(data, t.upgrade.cost)}` +
            (t.upgrade.research ? `, Forschung «${data.researchById[t.upgrade.research].name}»` : '')
          : 'Höchste Stufe';
        const work = data.buildings.filter((b) => b.workers?.tier === t.id).map((b) => b.name);
        return `<h4><span class="swatch" style="background:${t.color}"></span> ${t.name}</h4>
          <p>Bewohner je Haus: ${t.baseResidents} bis ${t.maxResidents} · Steuer: ${t.tax} Münzen je Bewohner und Minute<br>
          Bedürfnisse: ${list(needs)}<br>${upgrade}<br>
          <small>Arbeiten in: ${list(work)}</small></p>`;
      })
      .join(''),

  chains: (data) =>
    '<p class="hint">Lies von oben nach unten: Das Gebäude oben stellt die Ware her, darunter steht, woher seine Zutaten kommen.</p>' +
    chainGoals(data)
      .map(
        (goal) =>
          `<h4>${goal.title}</h4>` +
          goal.goods
            .map((g) => {
              const chain = chainOf(data, g);
              return `<div class="goal"><b>${goodName(data, g)}</b>${chain.length ? chainHtml(data, chain) : ' <small>nur über Handel</small>'}</div>`;
            })
            .join(''),
      )
      .join('') +
    (() => {
      const special = data.buildings.filter((b) => b.production && (b.production.research || b.production.coins));
      return special.length
        ? `<h4>Sonstiges</h4>${special.map((b) => `<div class="goal"><b>${b.name}</b> <small>${productionText(data, b)}</small></div>`).join('')}`
        : '';
    })(),

  goods: (data) =>
    '<table class="help-table"><tr><th>Ware</th><th>Hergestellt in</th><th>Gebraucht für</th></tr>' +
    data.goods
      .map((g) => {
        const made = producersOf(data, g.id).map((b) => b.name);
        const uses = usesOf(data, g.id);
        const used = [
          ...uses.buildings.map((b) => b.name),
          ...uses.needs.map((t) => `Bedürfnis ${t.name}`),
          ...(uses.construction.length ? [`Bau (${uses.construction.length} Gebäude/Schiffe)`] : []),
          ...uses.upgrades.map((t) => `Aufstieg ${t.name}`),
        ];
        return `<tr><td><b>${g.name}</b></td><td>${list(made)}</td><td>${list(used)}</td></tr>`;
      })
      .join('') +
    '</table>',

  buildings: (data) =>
    data.categories
      .map((c) => {
        const rows = data.buildings
          .filter((b) => b.category === c.id)
          .map((b) => {
            const details = [
              `Kosten: ${formatCost(data, b.cost)}`,
              b.upkeep && `Unterhalt ${b.upkeep}/min`,
              b.workers && `${b.workers.count} ${data.tierById[b.workers.tier].name}`,
              productionText(data, b),
              ...requirements(data, b),
              b.storage && `Lager +${b.storage}`,
            ].filter(Boolean);
            return `<tr><td><b>${b.name}</b><br><small>${b.size.join('×')}</small></td><td>${details.join(' · ')}</td></tr>`;
          })
          .join('');
        return `<h4>${c.name}</h4><table class="help-table">${rows}</table>`;
      })
      .join(''),

  legend: (data) => {
    const items = [
      ...data.terrain.map((t) => [t.color, t.name]),
      ...data.resources.map((r) => [r.color, r.name]),
      ['#e63946', 'Keine Wegverbindung'],
      ['#f4a261', 'Stillstand (fehlende Zutaten, Lager voll, keine Arbeitskräfte)'],
      ['#ffd166', 'Aufstieg möglich'],
      ['#b0b0b0', 'Stillgelegt'],
      ['#7b2cbf', 'Händler'],
      ['#ff5400', 'Brand'],
      ['#6d4c41', 'Wilde Tiere'],
      ['#2c4257', 'Nebel (unerforscht)'],
    ];
    return (
      '<ul class="legend">' +
      items.map(([color, name]) => `<li><span class="swatch" style="background:${color}"></span>${name}</li>`).join('') +
      '</ul><p class="hint">Die kleinen Vierecke oben rechts auf Gebäuden zeigen den Zustand.</p>'
    );
  },

  keys: () => `
    <table class="help-table">
      <tr><td>Linksklick</td><td>bauen / auswählen</td></tr>
      <tr><td>Ziehen</td><td>Wege bauen</td></tr>
      <tr><td>Rechts ziehen, WASD</td><td>Karte verschieben</td></tr>
      <tr><td>Mausrad, + / −</td><td>zoomen</td></tr>
      <tr><td>Rechtsklick, Esc</td><td>abbrechen; bei gewähltem Schiff: dorthin fahren</td></tr>
      <tr><td>Q / E, Ziffern</td><td>Baukategorie wechseln, Gebäude wählen</td></tr>
      <tr><td>R</td><td>Gebäude oder Bauplan drehen</td></tr>
      <tr><td>X</td><td>Abreissen</td></tr>
      <tr><td>C</td><td>Kopieren: Gebäude anklicken oder Rechteck ziehen</td></tr>
      <tr><td>P</td><td>Pause</td></tr>
      <tr><td>T</td><td>Forschung</td></tr>
      <tr><td>G</td><td>Waren und Arbeitskräfte</td></tr>
      <tr><td>U</td><td>Handelsrouten</td></tr>
      <tr><td>H</td><td>zum Hafen</td></tr>
      <tr><td>I</td><td>diese Hilfe</td></tr>
      <tr><td>F</td><td>speichern (automatisch alle 30 s und beim Schliessen)</td></tr>
    </table>`,
};

export function createHelpPanel(data, panel) {
  const body = panel.querySelector('.help-body');
  const tabs = panel.querySelector('.help-tabs');
  tabs.innerHTML = TABS.map(([id, name]) => `<button data-help="${id}">${name}</button>`).join('');
  const show = (id) => {
    for (const b of tabs.children) b.classList.toggle('active', b.dataset.help === id);
    body.innerHTML = SECTIONS[id](data);
    body.scrollTop = 0;
  };
  tabs.addEventListener('click', (e) => {
    const button = e.target.closest('[data-help]');
    if (button) show(button.dataset.help);
  });
  show('start');
  return { toggle: () => (panel.open = !panel.open) };
}
