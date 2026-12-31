// Spielhilfe im Fenster «Hilfe und Legende»: Spielablauf, Bevölkerung, Produktionsketten, Gebäude,
// Legende und Tasten. Zahlen und Ketten kommen aus den Spieldaten, damit die Hilfe aktuell bleibt.
import { defenseRadius } from '../core/events.js';
import { chainGoals, chainOf, producersOf, usesOf } from '../core/guide.js';
import { formatCost, supplyText } from './hud.js';

const TABS = [
  ['start', 'Spielablauf'],
  ['tiers', 'Bevölkerung'],
  ['chains', 'Produktionsketten'],
  ['research', 'Forschung'],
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
  if (defenseRadius(data, b.id)) parts.push(`schützt im Umkreis ${defenseRadius(data, b.id)}`);
  if (b.wellbeing) parts.push(`Wohlbefinden +${b.wellbeing.value} im Umkreis ${b.wellbeing.radius}`);
  if (b.service) parts.push(`versorgt Wohnhäuser im Umkreis ${b.service.radius}`);
  if (b.onResource) parts.push(`auch auf ${b.onResource.map((id) => data.resourceById[id].name).join(', ')}`);
  if (b.nuisance) parts.push(`stört Wohnhäuser im Umkreis ${data.rules.wellbeing.nuisance[b.nuisance].radius}`);
  if (b.weapon) parts.push(`beschiesst Piraten im Umkreis ${b.weapon.range}${b.weapon.ammo ? ` (${data.goodById[b.weapon.ammo.good].name})` : ''}`);
  if (b.coastRange != null) parts.push(`höchstens ${b.coastRange} Felder vom Meer`);
  if (b.offshore != null) parts.push(`im Meer, höchstens ${b.offshore} Felder vom Land, ohne Weg`);
  if (b.touchesTerrain) parts.push(`an ${data.terrainById[b.touchesTerrain].name}`);
  if (b.unlock?.research) parts.push(`Forschung «${data.researchById[b.unlock.research].name}»`);
  if (b.unlock?.tier) parts.push(`ein Wohnhaus der Stufe ${data.tierById[b.unlock.tier].name}`);
  return parts;
}

// Auf welchen Karten das Gebäude geht (ohne Angabe nur auf der Seekarte).
function mapText(data, b) {
  const names = (b.maps || [data.region.id]).map((id) => (id === data.region.id ? 'Seekarte' : data.extraRegions?.find((r) => r.id === id)?.name || id));
  return `Karte: ${names.join(' und ')}`;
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

// Abschnitt zu Baustellen und Karren (nur wenn die Logistik eingeschaltet ist).
function logisticsText(data) {
  const r = data.rules.logistics;
  if (!r?.enabled) return '';
  const carts = data.buildings.filter((b) => b.carts).map((b) => `${b.name} ${b.carts}`);
  return `
      <h4>2a. Baustellen und Karren</h4>
      <p>Ein Klick setzt eine <b>Baustelle</b>. Münzen bezahlst du sofort, das Material bringen <b>Karren</b> über die Wege:
      aus dem Lager oder direkt von einem Betrieb, wenn der näher liegt. Fehlt Material im Vorrat, wartet die Baustelle.
      Ist alles da, läuft die Bauzeit (${r.buildSecondsPerTile} s je Kachel, mindestens ${r.minBuildSeconds} s). Wege stehen sofort.
      Eine Baustelle lässt sich abbrechen; Münzen und geliefertes Material kommen zurück.</p>
      <p>Karren gehören zu Lagern (${carts.join(', ')}) und fahren ${r.cartSpeed} Kacheln/s mit bis zu ${r.cartCapacity} Waren.
      Betriebe legen ihre Waren in ein kleines <b>Ausgangslager</b>; Karren holen sie in den Vorrat oder bringen sie direkt
      zu einem Betrieb, der sie braucht. Zutaten werden ins <b>Eingangslager</b> des Betriebs geliefert. Ist das Ausgangslager voll,
      steht der Betrieb. Mehr Lager bedeuten mehr Karren und kürzere Wege. Wohnhäuser und Schiffe nehmen direkt aus dem Vorrat.</p>
      ${levelsText(data)}`;
}

// Ausbaustufen (z. B. Lager) aus den Daten.
function levelsText(data) {
  const parts = data.buildings.filter((b) => b.levels).map((b) =>
    `${b.name} (${b.carts} Karren, Lager +${b.storage}) → ` + b.levels.map((l) => `${l.name} (${l.carts} Karren, Lager +${l.storage}, ${formatCost(data, l.cost)})`).join(' → '));
  if (!parts.length) return '';
  return `<p><b>Ausbauen:</b> ${parts.join('; ')}. Wähle das Gebäude an und klicke «Ausbauen». Material und Münzen gehen sofort weg,
      die neuen Karren fahren gleich los, und die Insel kann mehr von jeder Ware lagern.</p>`;
}

// Abschnitt «Die Karibik» im Spielablauf; Werte aus data/regions/caribbean.json.
function caribbeanText(data) {
  const sea = data.extraRegions?.find((r) => r.background === 'sea');
  if (!sea) return '<p>Noch keine weitere Seekarte.</p>';
  const research = data.researchById[sea.unlock?.research];
  const trader = sea.territories.find((t) => t.trader);
  const buildings = data.buildings.filter((b) => b.maps?.includes(sea.id) && !b.unlock).map((b) => b.name);
  const tiers = data.tiers.filter((t) => t.map === sea.id);
  const local = new Set(data.buildings.filter((b) => b.maps?.length === 1 && b.maps[0] === sea.id).flatMap((b) => Object.keys(b.production?.outputs || {})));
  const homeNeeds = data.tiers
    .filter((t) => !t.map)
    .flatMap((t) => t.needs.filter((n) => local.has(n.good)).map((n) => `${goodName(data, n.good)} für ${t.name}`))
    .filter((text, i, all) => all.findIndex((x) => x.split(' für ')[0] === text.split(' für ')[0]) === i);
  // Heimatbetriebe, die Waren aus der Karibik verarbeiten.
  const processing = data.buildings
    .filter((b) => !b.maps && Object.keys(b.production?.inputs || {}).some((g) => local.has(g)))
    .map((b) => `${b.name} (${Object.keys(b.production.inputs).map((g) => goodName(data, g)).join(' + ')} → ${Object.keys(b.production.outputs).map((g) => goodName(data, g)).join(', ') || '–'})`);
  const special = [...new Set(sea.territories.flatMap((t) => t.resources || []))]
    .filter((id) => ![...(data.region.resources || []), ...data.region.territories.flatMap((t) => t.resources || [])].includes(id))
    .map((id) => data.resourceById[id].name);
  return `
      <p><b>Anreise:</b> Die ${sea.name} ist eine eigene Seekarte mit ${sea.territories.length - (trader ? 1 : 0)} besonderen Inseln, bis zu ${sea.randomIslands?.count || 0} weiteren${trader ? ` und dem ${trader.name}` : ''}.
      Mit der Forschung «${research?.name}» fährt ein Schiff an den Rand der Seekarte und reist über die <b>Weltkarte</b> (K) dorthin
      (${sea.travelTime} s). Beim ersten Mal kommt es an der ${{ west: 'West', east: 'Ost', north: 'Nord', south: 'Süd' }[sea.entry || 'west']}seite an,
      später dort, wo es die ${sea.name} zuletzt verlassen hat. Zurück in die Heimat geht es ebenso über den Rand.</p>
      <p><b>Vor Ort:</b> Dort fährt das Schiff wie zu Hause: erkunden (Nebel), Inseln entdecken, mit Holz in der Ladung einen <b>Hafen</b> bauen.
      Jede Insel hat ihren eigenen Vorrat. Grundgebäude: ${buildings.join(', ')}.
      Handelsrouten fahren selbst über den Kartenrand, auch zwischen Heimat und ${sea.name}. <b>Taste M</b> wechselt die Karte.</p>
      <p><b>Bewohner:</b> In der ${sea.name} wohnt man in der <b>${data.buildingById.hut?.name}</b>. Die Stufen dort sind eine eigene Kette:
      ${tiers.map((t) => `<b>${t.name}</b> (${t.needs.map((n) => goodName(data, n.good)).join(', ')})`).join(' → ')}.
      Sie arbeiten in den Betrieben der ${sea.name} (Kategorien «Karibik» und «Plantagen», dazu eigene Fassungen von
      Papiermühle, Kaffeerösterei, Möbelschreinerei, Goldschmelze und Goldschmiede unter «Werkstoffe»; die Goldmine steht unter «Plantagen» und braucht das Gold der Vulkaninsel.
      Die Goldschmelze der Karibik brennt mit Holz statt Kohle. Goldbarren gibt es auch aus der Heimat oder im Freihafen).
      Bauern gibt es dort nicht: Holzfäller, Fischer, Sägewerk und Werft arbeiten mit Tagelöhnern, und die festen Leute des Hafens sind Tagelöhner. Ab dem ersten Pflanzerhaus lässt sich Schwarzpulver auch in der Karibik herstellen: Köhlerei (Holz → Kohle), Salpetersiederei und Pulvermühle. Edelholz wird im Edelholzsägewerk der Karibik zu Edelholzbrettern; die brauchen die Möbelschreinereien (auch in der Heimat).</p>
      <p><b>Einrichtungen:</b> ${tiers.filter((t) => t.services?.length).map((t) => `${t.name}: ${t.services.map((s) => s.name + (s.before ? ` (vorher ${s.before.name})` : '')).join(', ')}`).join('; ')}.
      Schule, Universität und Polizeiwache der ${sea.name} sind eigene Gebäude (Kategorie «Öffentlich»). Sie werden frei, sobald ein Haus
      die Stufe erreicht, die sie braucht; die Universität schon mit den Kaufleuten. Die Polizeiwache wehrt wie in der Heimat Diebstahl ab; die Feuerwache lässt sich auch dort bauen.</p>
      <p><b>Waren für die Heimat:</b> ${homeNeeds.join(", ") || "–"}. Nur in der ${sea.name} gibt es: ${special.join(', ')}.
      Was noch kein Bedürfnis ist, verkauft man beim Händler.</p>
      <p><b>Weiterverarbeitung in der Heimat:</b> ${processing.join('; ') || '–'}.
      Der Händler der Heimat verkauft diese Erzeugnisse teuer, bis die eigene Kette läuft.</p>
      <p><b>Piraten:</b> In der ${sea.name} erscheinen Piraten ${sea.pirateFactor ?? 1}-mal so oft, und es sind ${sea.pirateFactor ?? 1}-mal so viele gleichzeitig unterwegs wie in der Heimat.</p>`;
}

// Abschnitt «Die Schweiz» im Spielablauf; Tor, Startwaren, Posten und Ketten aus den Daten.
function swissText(data) {
  const gate = data.region.territories.find((t) => t.gate);
  const swiss = data.extraRegions?.[0];
  if (!gate || !swiss) return '<p>Noch keine weitere Karte.</p>';
  const valley = swiss.territories.find((t) => t.id === gate.gate.territory);
  const post = data.buildings.find((b) => b.harbor && b.maps?.includes(swiss.id));
  const research = data.researchById[gate.unlock.research];
  const only = data.buildings.filter((b) => b.maps?.length === 1 && b.maps[0] === swiss.id && !b.harbor).map((b) => b.name);
  const both = data.buildings.filter((b) => b.maps?.includes(swiss.id) && b.maps.length > 1).map((b) => b.name);
  const sells = Object.keys(gate.trader.sells).map((g) => goodName(data, g));
  const buys = Object.keys(gate.trader.buys).map((g) => goodName(data, g));
  return `
      <p><b>Anreise:</b> Das <b>${gate.name}</b> liegt nicht auf der Seekarte. Ein Schiff fährt an den Rand der Seekarte
      (Rechtsklick nahe am Rand oder daneben). Dort fragt das Spiel, ob es in eine andere Region fahren soll, und zeigt die
      <b>Weltkarte</b> (auch Taste K). Mit der Forschung «${research.name}» ist das ${gate.name} als Ziel wählbar; die Reise dauert
      ${gate.travelTime} s, zurück ebenso. Beim ersten Ankommen öffnet sich die <b>${valley.name}</b> auf der Karte «${swiss.name}».
      Zurück aufs Meer geht es im Schiffsfenster («Zurück aufs Meer») oder über die Weltkarte; das Schiff kommt dort an, wo es die Karte verlassen hat.
      Unterwegs ist ein Schiff nicht steuerbar. Schiffe am ${gate.name} wählst du in der Weltkarte an.</p>
      <p><b>Das Tal:</b> Dort steht dann im Süden ein ${post.name} mit ${post.residents.count} festen ${data.tierById[post.residents.tier].name}
      (Arbeitskräfte, brauchen keine Waren) und den Startwaren ${formatCost(data, gate.gate.startGoods)}. Wohnhäuser gibt es in der Schweiz noch nicht.
      Rundherum liegt abgedunkeltes Gebirge, dort kann man nicht bauen. <b>Taste M</b> wechselt zwischen den Karten, <b>H</b> springt zum ${post.name}.</p>
      <p><b>Bauen:</b> Nur in der Schweiz: ${list(only)}. Auf beiden Karten: ${list(both)}. Was auf der angezeigten Karte nicht geht,
      ist in der Bauleiste grau mit «Nicht auf dieser Karte».</p>
      <p><b>Waren hin und her:</b> Am ${gate.name} zeigt das Schiffsfenster oben den Markt (kauft: ${list(buys)}; verkauft: ${list(sells)})
      und darunter das Lager der ${valley.name}. Dort bringst du Waren ins Tal (−) oder holst sie heraus (+). Handelsrouten mit Halt am
      ${gate.name} laden und entladen immer am Lager des Tals; das Schiff reist dafür selbst über den Kartenrand. Ins Tal selbst fährt kein Schiff.</p>
      <p><b>Käse:</b> Die Alp steht an einer Weide (hellgrün) und liefert Milch; die Käserei macht aus Milch und Salz Emmentaler.
      Emmentaler ist eine Handelsware: Du verkaufst ihn am ${gate.name} oder beim Händler. Ketten im Reiter «Produktionsketten» unter «Handelswaren».</p>`;
}

// Wohlbefinden: Einrichtungen, Störung je Zeitalter, Wirkung auf Steuern und Auszug.
// Leichter Anfang (`startEase` in data/rules.json).
function easeHelp(data) {
  const e = data.rules.startEase;
  if (!e?.enabled) return '';
  const who = list(e.tiers.map((id) => data.tierById[id].name));
  const what = list(e.goods.map((id) => goodName(data, id)));
  return `<p><b>Leichter Anfang:</b> ${who} brauchen zuerst nur ${Math.round(e.share * 100)} % ${what}. Mit jedem Einwohner steigt der Verbrauch, ab ${e.until} Einwohnern gilt der volle Wert.</p>`;
}

// Randale und Seuche (data/events.json `riot`, `plague`).
function unrestText(data) {
  const riot = data.eventById.riot;
  const plague = data.eventById.plague;
  const parts = [];
  if (riot) {
    parts.push(`<b>${riot.name}</b> (sobald es die Polizeiwache gibt): Sie bricht nur in Wohnhäusern mit Wohlbefinden unter ${riot.start.wellbeingBelow} aus, je schlechter, desto häufiger.
      Betroffene Betriebe stehen still, Häuser zahlen keine Steuern, und sie greift auf Nachbargebäude über. Eine Polizeiwache in Reichweite beendet sie. Nichts wird zerstört.`);
  }
  if (plague) {
    const guards = [].concat(plague.defense.building).map((id) => data.buildingById[id].name).join(' oder ');
    parts.push(`<b>${plague.name}</b> (sobald es Arztpraxis oder Krankenhaus gibt): trifft Wohnhäuser. Beim Ausbruch sterben ${Math.round(plague.kill * 100)} % der Bewohner,
      die Kranken arbeiten nicht und zahlen ${Math.round(plague.taxFactor * 100)} % Steuern. Jedes kranke Haus steckt höchstens ein Nachbarhaus an; wer genesen ist, ist ${Math.round(plague.immuneFor / 60)} Minuten geschützt. Eine arbeitende ${guards} in Reichweite dämmt sie ein;
      ${(plague.near || []).map((n) => `ein arbeitendes ${data.buildingById[n.building].name} in der Nähe macht sie ${n.factor < 1 ? 'seltener' : `${n.factor}-mal so häufig`}`).join(', ')}.`);
  }
  return parts.join('<br>');
}

function wellbeingHelp(data) {
  const w = data.rules.wellbeing;
  const percent = (n) => `${Math.round(n * 100)} %`;
  const freeWith = (b) => (b.unlock?.tier ? `, frei mit dem ersten Haus der Stufe ${data.tierById[b.unlock.tier].name}` : '');
  const levels = (b) => (b.levels || []).map((l) => `; ausgebaut zum ${l.name} +${l.wellbeing.value} (Umkreis ${l.wellbeing.radius}${l.era ? `, ab ${data.eras.find((e) => e.id === l.era).name}` : ''})`).join('');
  const good = data.buildings.filter((b) => b.wellbeing).map((b) => `${b.name} +${b.wellbeing.value} (Umkreis ${b.wellbeing.radius}${b.production ? `, braucht ${list(Object.keys(b.production.inputs).map((id) => goodName(data, id)))}` : ''}${freeWith(b)}${levels(b)})`);
  const kinds = Object.entries(w.nuisance).map(([kind, def]) => {
    const who = data.buildings.filter((b) => b.nuisance === kind).map((b) => b.name);
    const eras = data.eras.map((e) => `${e.name} ${def.byEra[e.id] ?? 0}`).join(', ');
    return `<li>${list(who)}: Umkreis ${def.radius}; ${eras}</li>`;
  });
  return `<p>Jedes Wohnhaus hat einen Wert für Wohlbefinden. Einrichtungen in Reichweite heben ihn (je Art einmal): ${list(good)}.
      Betriebe in Reichweite senken ihn, jeder einzelne zählt. Wie stark sie stören, hängt vom Zeitalter ab:</p><ul>${kinds.join('')}</ul>
      <p>Jeder Punkt ändert die Steuern des Hauses um ${percent(w.taxPerPoint)} (höchstens +${percent(w.maxTaxBonus)} oder −${percent(w.maxTaxMalus)}).
      Ab ${w.exodusAt} ziehen Bewohner aus, bis nur noch einer übrig ist. Das Hausfenster zeigt den Wert und woher er kommt;
      beim Bauen und Anwählen zeigt ein Kreis die Reichweite (blau hilft, rot stört). Industrie also nicht direkt neben Wohnhäuser bauen.</p>`;
}

// «Ereignisse alle 360 s · Steuern ×1,25 · …» für eine Schwierigkeit.
export function difficultyText(d) {
  const factor = (n) => `×${String(n ?? 1).replace('.', ',')}`;
  return [
    d.eventInterval ? `Ereignisse etwa alle ${d.eventInterval} s` : 'keine Ereignisse',
    d.pirateInterval ? `Piraten etwa alle ${d.pirateInterval} s, höchstens ${d.maxPirates} zugleich` : 'keine Piraten',
    `Steuern ${factor(d.taxFactor)}`,
    `Unterhalt ${factor(d.upkeepFactor)}`,
    `Startgeld ${factor(d.startCoinsFactor)}`,
    d.rivals && `Konkurrenten: Startgeld ${factor(d.rivals.startCoinsFactor)}, Startwaren ${factor(d.rivals.startGoodsFactor)}, Steuern ${factor(d.rivals.taxFactor)}, Unterhalt ${factor(d.rivals.upkeepFactor)}`,
  ].filter(Boolean).join(' · ');
}

// Piraten, Gefechte und Treibgut: Werte aus den Daten.
// Konkurrenten: Werte aus data/rivals.json.
function rivalText(data) {
  const r = data.rivals;
  if (!r?.list.length) return '<p>Keine Konkurrenten.</p>';
  const s = r.settle;
  const era = data.eraById[s.themedFromEra]?.name;
  const names = r.list.map((x) => `${x.name} (${x.map === 'home' ? 'Heimat' : 'Karibik'})`).join(', ');
  return `<p>Mit dir wirtschaften ${r.list.length} Konkurrenten: ${names}. Jeder beginnt auf seiner eigenen Startinsel, weit weg von dir; sie ist so gross wie deine und hat alles für den Anfang (Wald, Ackerboden, Fisch, etwas Lehm, Eisen und Kohle, in der Karibik Zuckerrohr).${r.list.filter((d) => d.startAfter).map((d) => ` ${d.name} beginnt erst, wenn du «${data.researchById[d.startAfter].name}» erforscht hast${d.start ? `, dafür mit ${d.start.coins} Münzen und mehr Startwaren` : ''}.`).join('')}
      Sie rechnen nach denselben Regeln wie du: Häuser, Bedürfnisse, Arbeitskräfte, Karren, Forschung, Aufstieg, Unterhalt und Steuern.
      Auf ihren Inseln (Fahne in ihrer Farbe am Hafen, kleines Farbfeld an jedem Gebäude) kannst du nicht bauen. Ein Klick auf eines ihrer Gebäude oder Schiffe zeigt es im Fenster «Konkurrenten».<br>
      <b>Inseln:</b> Nach etwa ${Math.round(s.after / 60)} min besiedeln sie weitere Inseln (ohne Höchstzahl), wenn ihnen Platz oder ein Rohstoff fehlt.
      Zuerst nur Zufallsinseln; die besonderen Inseln (z. B. Erzinsel) erst, wenn du die ${era} erreicht hast. Wer zuerst dort ist, bekommt die Insel.
      Inseln mit seltenen Vorkommen (Lehm, Gold, Kupfer, Zink, Zement, Erz, Kohle, Schwefel …) ziehen sie besonders an; die Meldung nennt sie, wenn du die Insel kennst.
      Die Meldung kommt, sobald sie angekommen sind.${Object.entries(r.colonies || {}).map(([map, c]) => ` Sobald du «${data.researchById[c.research].name}» erforscht hast, gründen die Konkurrenten der Heimat auch Kolonien in der Karibik (ohne Höchstzahl, etwa alle ${Math.round(c.interval / 60)} min eine). Dort bauen sie Plantagen und schicken Rum, Zigarren und andere Karibik-Waren in die Heimat.`).join('')}<br>
      <b>Handel:</b> Liegt ein Schiff an ihrem Hafen (Insel entdeckt), kannst du im Schiffsfenster kaufen und verkaufen. Sie verkaufen, was sie übrig haben
      (je mehr, desto billiger), und kaufen, was sie brauchen und kaum haben (je knapper, desto teurer). Münzen und Waren gehen wirklich an sie.
      Ihr Hafen kann auch Halt einer Handelsroute sein: «laden bis» kauft dort (nur, wenn es nicht teurer ist als beim Händler), «entladen» verkauft. «zeigen» im Fenster springt zu ihrem Hafen.<br>
      <b>Ansehen</b> (0 bis 100, Fenster «Konkurrenten», Taste O): Handel hebt es, ebenso ein versenkter Pirat, der eines ihrer Schiffe gejagt hat; besiedelst du eine Insel auf ihrer Karte, sinkt es um ${r.trade.settlePenalty}.
      Mit der Zeit kehrt es zur Mitte (50) zurück. Gutes Ansehen macht die Preise für dich günstiger; unter ${r.trade.minReputation} handeln sie nicht mit dir.<br>
      <b>Verträge</b> (Fenster «Konkurrenten»): Handelsvertrag ab Ansehen ${r.treaties.trade.minReputation} für ${r.treaties.trade.cost} Münzen: ${Math.round(r.treaties.trade.priceBonus * 100)} % bessere Preise, Handel auch bei tiefem Ansehen (er endet erst unter ${r.treaties.trade.cancelBelow}).
      Bündnis ab ${r.treaties.alliance.minReputation} für ${r.treaties.alliance.cost} Münzen: Ihre Kriegsschiffe schützen auch deine Schiffe (endet unter ${r.treaties.alliance.keepAbove}, der Handelsvertrag bleibt).
      Kündigen kostet ${r.treaties.cancelPenalty} Ansehen. Ohne Vertrag und unter ${r.treaties.hostileBelow} Ansehen herrscht <b>Feindschaft</b>: kein Handel, und sie besiedeln bevorzugt Inseln, die du kennst.<br>
      ${r.war ? `<b>Krieg</b> (Fenster «Konkurrenten»): «Krieg erklären» beendet alle Verträge und kostet ${r.war.declarePenalty} Ansehen. Hält eine Feindschaft ${Math.round(r.war.declareAfter / 60)} min an, erklärt der Konkurrent dir den Krieg.
      Im Krieg gibt es keinen Handel mit ihm; seine Schiffe sind rot umrandet. Deine Kriegsschiffe und Küstengeschütze schiessen von selbst auf seine Schiffe, seine auf deine; seine Kriegsschiffe jagen deine Schiffe in der Nähe seiner Inseln und Schiffe.
      Kriegsschiff wählen und Rechtsklick auf ein feindliches Schiff: Es verfolgt und greift an (wie bei Piraten). Frieden kaufst du frühestens nach ${Math.round(r.war.minDuration / 60)} min für ${r.war.peaceCost} Münzen; danach gilt ${Math.round(r.war.truce / 60)} min Waffenruhe.
      <b>Angriff auf Inseln:</b> Ist kein feindliches Schiff in Reichweite, beschiessen Kriegsschiffe Gebäude der Gegenseite in Schussweite, zuerst Geschütze, dann den Hafen, sonst das nächste. Fahr dein Kriegsschiff dazu einfach vor seine Insel.
      Seine Kriegsschiffe überfallen ebenso deine Geschütze und Häfen bis etwa ${r.war.siege.raidRange} Felder von ihrem Heimathafen (mit wenig Rumpf oder ohne Pulver kehren sie um).
      Ein Gebäude ohne Lebenspunkte ist <b>beschädigt</b> (dunkel mit rotem Kreuz): Es steht still, ein Wohnhaus zahlt keine Steuern und stellt keine Arbeitskräfte, ein Geschütz schweigt, Hafen und Anlegestelle laden nicht, eine Werft repariert nicht. Zerstört wird nichts.
      ${r.war.siege.repairDelay} s nach dem letzten Treffer repariert es sich von selbst (${r.war.siege.repairPerSecond} Lebenspunkt je Sekunde, kostenlos); beschädigt bleibt es, bis es ganz repariert ist. Lebenspunkte: Hafen ${data.buildingById.harbor.hitPoints}, Küstenkanone ${data.buildingById.coast_cannon.hitPoints}, Geschützbatterie ${data.buildingById.coast_battery.hitPoints}, sonst ${r.war.siege.base} + ${r.war.siege.perTile} je Feld.
      <b>Eroberung:</b> Die Kaserne (Kategorie Verteidigung, Frühe Neuzeit, ${data.buildingById.barracks.workers.count} Bürger) bildet Soldaten aus: je Soldat ${data.buildingById.barracks.production.coinCost} Münzen, 1 Werkzeug und 1 Schwarzpulver in ${data.buildingById.barracks.production.time} s. Jeder Soldat kostet ${r.war.troops.upkeep} Münze Unterhalt pro Minute (im Vorrat und an Bord; in der Statistik unter «Kaserne»).
      Soldaten lädst du wie eine Ware aufs Schiff. Liegt das Schiff vor einem beschädigten Hafen des Gegners (höchstens ${r.war.troops.landRange} Felder), setzt «Soldaten landen» im Schiffsfenster alle an Land.
      Dann kämpfen sie von selbst alle ${r.war.troops.round} s gegen die Verteidiger: die Soldaten im Vorrat der Insel und die Hafenwache (${r.war.troops.harborGuard}); Verteidiger kämpfen etwas stärker. Über dem Hafen steht «⚔ Angreifer : Verteidiger». Weitere Landungen verstärken.
      Gewinnen die Angreifer, gehört die Insel dem Sieger: Gebäude, Bewohner und Vorrat; Betriebe, die du noch nicht freigeschaltet hast, sind stillgelegt. Die Überlebenden bleiben als Besatzung im Vorrat. Halte darum Soldaten auf deinen Inseln.
      Die Konkurrenten bauen im Krieg ebenfalls eine Kaserne, nehmen Soldaten aufs Kriegsschiff und landen an deinen beschädigten Häfen. Ein Konkurrent ohne Insel scheidet aus; verlierst du deine letzte Insel, ist das Spiel verloren.<br>` : ''}
      <b>Schiffe:</b> Waren zwischen ihren Inseln und Siedler fahren mit eigenen Schiffen (Segel in ihrer Farbe; Maus darüber zeigt die Ladung).
      Ein Konkurrent hat höchstens ${r.ships.max} Handelsschiffe; neue baut er wie du in einer Werft, mit Material und Bauzeit.
      Brände, Stürme, Diebe und wilde Tiere treffen sie wie dich; danach bauen sie die passende Abwehr.
      Sie handeln auch mit dem Händler ihrer Karte: Überschuss verkaufen, Knappes kaufen (z. B. Ziegel, wenn ihnen Lehm fehlt).
      Der Händler hat nur einen begrenzten Vorrat je Ware, den ihr euch teilt (Spalte «Vorrat» im Schiffsfenster): Was sie kaufen, fehlt dir, und wird es knapp, steigt der Preis.
      Verkauft jemand viel einer Ware, zahlt der Händler dafür eine Weile weniger. Der Vorrat kehrt langsam zum Normalstand zurück.
      Piraten greifen auch sie an; wer reich genug ist, baut Kriegsschiffe (Kanonen, Pulver und Kohle aus eigenem Vorrat oder vom Händler), die Piraten nahe seinen Schiffen und Häfen jagen. Versenkt, treibt ihre Ladung im Meer, und deine Schiffe können sie aufnehmen.<br>
      Noch nicht: Krieg.</p>`;
}

function pirateText(data) {
  const p = data.rules.pirates;
  const c = data.rules.combat;
  const pirate = data.transportById[p.ship];
  const warships = data.transports.filter((t) => t.weapon && !t.enemy);
  return `<p>Sobald man Kanonen bauen kann (${data.buildingById[p.fromBuilding].name} freigeschaltet), tauchen je nach Schwierigkeit in Abständen Piratenschiffe auf (schwarzes Segel, roter Kreis), erstmals nach etwa ${Math.round(p.firstDelay / 60)} min.
      Sie entdecken Schiffe in bis zu ${p.hunt} Kacheln Entfernung und verfolgen ein entdecktes Schiff weiter, bis es in einem Hafen, an einer Anlegestelle oder Werft liegt.
      Sie schiessen, sobald sie nahe genug sind (${pirate.weapon.damage} Schaden alle ${pirate.weapon.reload} s). Ein versenktes Schiff fällt aus seiner Handelsroute.
      Schiffe an Hafen oder Anlegestelle greifen sie nicht an. Nach etwa ${Math.round(p.leaveAfter / 60)} min ziehen sie ab, wenn sie kein Ziel haben.<br>
      Jedes Schiff hat einen <b>Rumpf</b> (Balken über dem Schiff bei Schaden). Fällt er auf 0, sinkt das Schiff; seine Ladung treibt
      ${Math.round(c.flotsamSeconds / 60)} min lang als <b>Treibgut</b> (braune Kisten) im Meer. Ein eigenes Schiff, das in die Nähe fährt, nimmt es auf, soweit Platz ist.
      Repariert wird der Rumpf nur an einer eigenen <b>Werft</b> (${c.repairPerSecond} je s; das Schiff muss dort liegen). Auch an der Werft greifen Piraten nicht an.<br>
      ${warships.map((t) => `Das <b>${t.name}</b> (Werft, Forschung «${data.researchById[t.unlock.research].name}») hat ${t.weapon.damage} Schaden alle ${t.weapon.reload} s, Reichweite ${t.weapon.range}`).join('; ')}.
      Kriegsschiffe schiessen von selbst auf Piraten in Reichweite. Kriegsschiff wählen und Rechtsklick auf ein Piratenschiff: Es verfolgt und greift an.
      Versenkte Piraten lassen ihre Beute als Treibgut zurück. Inseln greifen Piraten (noch) nicht an.<br>
      <b>Küstenschutz</b> (Kategorie Verteidigung): ${data.buildings.filter((b) => b.weapon).map((b) => `${b.name} (Reichweite ${b.weapon.range}, ${b.weapon.damage} Schaden alle ${b.weapon.reload} s${b.unlock?.research ? `, Forschung «${data.researchById[b.unlock.research].name}»` : ''})`).join('; ')}.
      Sie schiessen von selbst auf Piraten in Reichweite, zuerst auf solche, die gerade ein Schiff jagen (roter gestrichelter Kreis beim Bauen und Anwählen) und nehmen das Schwarzpulver aus dem Inselvorrat; ohne Pulver schweigen sie. In der Karibik gibt es eine eigene Küstenkanone ab dem ersten Pflanzerhaus. Konkurrenten bauen sie auch, sobald Piraten unterwegs sind und sie genug Geld haben, bevorzugt dort, wo ihre Schiffe angegriffen wurden. Die Küstenkanone steht an Land höchstens ${data.buildings.find((b) => b.coastRange != null)?.coastRange} Felder vom Meer entfernt und braucht eine Wegverbindung. Die Geschützbatterie steht im Meer, höchstens ${data.buildings.find((b) => b.offshore != null)?.offshore} Felder vom Land, braucht keinen Weg und ist sofort fertig (Material direkt aus dem Inselvorrat); sie darf nicht direkt vor Hafen, Anlegestelle oder Werft liegen, und Schiffe fahren um sie herum.</p>
      <p><b>Kohle:</b> Kriegsschiff und Dampfschiff verbrennen während der Fahrt Kohle aus der eigenen Ladung; ohne Kohle fahren sie langsamer.
      <b>Munition:</b> Kriegsschiffe verschiessen Schwarzpulver aus der eigenen Ladung; ohne Schwarzpulver schiessen sie nicht.
      Im eigenen Hafen oder an einer Anlegestelle laden sie Kohle und Schwarzpulver selbst aus dem Inselvorrat nach (bis zum Tank, der Mindestbestand bleibt).<br>
      <b>Befehle im Schiffsfenster:</b> «Selbstversorgung» an: Bei Schaden unter ${Math.round(data.rules.supply.lowHullShare * 100)} % oder wenn die Kohle
      für weniger als ${data.rules.supply.lowFuelSeconds} s reicht oder kein Schwarzpulver mehr an Bord ist, fährt das Schiff selbst los: zur Reparatur an die nächste Werft, zum Tanken an den nächsten
      Hafen oder die nächste Anlegestelle, deren Insel Kohle bzw. Schwarzpulver über dem Mindestbestand hat (zuerst eine Insel mit allem, was fehlt; beides nötig: zuerst Werft, dann Tanken). Danach nimmt es seine Aufgabe wieder auf (Route, Begleitschutz, Patrouille).
      Ohne Werft gibt es keine Reparatur. «Zur Werft fahren» schickt jedes Schiff von Hand zur nächsten Werft; dort wird es repariert und bleibt liegen (Route und Befehle sind dann aufgehoben).<br>
      <b>Begleitschutz:</b> Kriegsschiff wählen, Rechtsklick auf ein eigenes Schiff: Es fährt mit ihm (blaue Linie).
      <b>Patrouille:</b> «Patrouille festlegen», dann mit Rechtsklick Punkte aufs Meer setzen (gelb gestrichelt); das Schiff fährt sie immer wieder ab. Erkennt ein Kriegsschiff auf Patrouille ein Piratenschiff (Sichtweite), greift es an und patrouilliert danach weiter.
      Ein gewöhnlicher Fahrbefehl (Rechtsklick aufs Meer) beendet Begleitschutz und Patrouille.</p>
      <p><b>Flotten:</b> Mit gedrückter Umschalttaste einen Rahmen um mehrere Schiffe ziehen wählt sie alle; Rechtsklick schickt alle los,
      auf ein Piratenschiff greifen alle Kriegsschiffe an. «Als Flotte zusammenlegen» macht daraus eine feste Flotte (auch im Schiffsfenster: «Neue Flotte», «Beitreten»).
      Ein Befehl an ein Schiff der Flotte gilt für alle: Sie fahren zusammen im Tempo des langsamsten, Kriegsschiffe verfolgen gemeinsam einen Piraten;
      greift eines an, schliessen sich die anderen an. Bei Patrouille und Begleitschutz führt das befohlene Schiff, die anderen folgen ihm.
      Eine Handelsroute nimmt ein Schiff aus der Flotte; eine leere Flotte löst sich auf. Schiffe der Flotte des gewählten Schiffs sind mit hervorgehoben.</p>`;
}

// Fähranleger: Freischaltung, Kosten und Wirkung aus den Daten.
function ferryText(data) {
  const pier = data.buildings.find((b) => b.ferry && !b.maps);
  if (!pier) return '';
  const others = data.buildings.filter((b) => b.ferry && b.maps);
  return `<p>Sobald ein Wohnhaus die Stufe ${data.tierById[pier.unlock.tier].name} erreicht, kannst du den <b>${pier.name}</b> bauen
      (an der Küste, mit Wegverbindung; ${formatCost(data, pier.cost)}, Unterhalt ${pier.upkeep}/min). Alle Inseln mit einem
      ${pier.name} bilden einen <b>Fährverbund</b>: Ihre Arbeitskräfte aller Stufen werden zusammengezählt. So arbeiten z. B. Bauern
      der Startinsel in den Betrieben einer anderen Insel. Dafür braucht jede beteiligte Insel ihren eigenen ${pier.name}.
      Steuern, Waren und Bedürfnisse bleiben je Insel. Die Warenübersicht (G) und das Fenster «Gebäude» (B) zeigen den Verbund an.
      Ein Verbund gilt nur innerhalb einer Karte.${others
        .map((o) => ` Auf der Karte ${o.maps.map((m) => data.extraRegions?.find((r) => r.id === m)?.name || m).join(', ')} gibt es einen eigenen ${o.name}, frei ab der Stufe ${data.tierById[o.unlock.tier].name} (${formatCost(data, o.cost)}); er verbindet nur die Inseln dort.`)
        .join('')}</p>`;
}

const SECTIONS = {
  start: (data) => {
    const harbor = data.buildings.find((b) => b.harbor);
    const study = data.buildings.find((b) => b.production?.research);
    const fixed = harbor.residents ? `${harbor.residents.count} ${data.tierById[harbor.residents.tier].name}` : 'Bewohner';
    return `
      <h4>Ziel</h4>
      <p>Baue eine Siedlung auf, versorge die Bewohner mit Waren und lass sie aufsteigen. Höhere Stufen zahlen mehr Steuern
      und schalten neue Betriebe frei. Später besiedelst du weitere Inseln, verbindest sie mit Schiffen
      und erreichst in der Frühen Neuzeit die Schweiz, eine eigene Landkarte.</p>
      <h4>1. Der Anfang</h4>
      <p>Du startest mit einem <b>${harbor.name}</b> an der Küste und einem Boot. Der ${harbor.name} ist Lager und bringt
      ${fixed} als feste Arbeitskräfte; sie zahlen Steuern, brauchen aber keine Waren. Pro Insel gibt es genau einen ${harbor.name}.</p>
      ${easeHelp(data)}
      <h4>2. Wege, Lager, Anlegestellen</h4>
      <p>Jedes Gebäude braucht eine Wegverbindung zum ${harbor.name} oder zu einem Lager. Wege baust du durch Ziehen${roadExtra(data)}.
      Ein rotes Viereck auf einem Gebäude heisst: keine Verbindung. Lager erhöhen die Lagerkapazität der Insel und verbinden Wege;
      alle Lager einer Insel teilen sich einen Vorrat. Ein Lager lässt sich im Gebäudefenster zweimal ausbauen und bekommt dann mehr Karren und mehr Lagerplatz. Anlegestellen an der Küste sind zusätzliche Anlegeplätze für Schiffe.</p>
      ${logisticsText(data)}
      <h4>3. Wohnhäuser und Bedürfnisse</h4>
      <p>Wohnhäuser bringen Bewohner. Sie zahlen Steuern und arbeiten in den Betrieben. Jedes erfüllte Bedürfnis
      (siehe «Bevölkerung») lässt mehr Bewohner einziehen. Fehlen Waren, ziehen Bewohner aus.</p>
      <p><b>Einrichtungen:</b> Höhere Stufen brauchen zusätzlich Einrichtungen in Reichweite, etwa ${list(data.buildings.filter((b) => b.service).map((b) => b.name))}.
      In Reichweite zählt eine Einrichtung wie eine Ware (mehr Bewohner). Für den Aufstieg reicht eine arbeitende Einrichtung irgendwo auf der Insel; das Haus muss dafür so voll sein, wie seine Versorgung erlaubt. Sie wirkt nur, solange sie arbeitet (sie verbraucht Waren und braucht Arbeitskräfte).
      Das Bedürfnis gilt erst, sobald die Einrichtung erforscht ist. Krankenhaus und Universität ersetzen Arztpraxis und Schule.
      Die <b>Polizeiwache</b> wird frei, sobald ein Haus Arbeiter erreicht; Arbeiter und höhere Stufen brauchen sie dann. Sie braucht keine Waren und keine Arbeitskräfte.
      Beim Bauen und Anwählen zeigt ein blauer Kreis die Reichweite. Arbeiter und höhere Stufen trinken Rum statt Schnaps.</p>
      <h4>3a. Wohlbefinden</h4>
      ${wellbeingHelp(data)}
      <h4>4. Betriebe und Arbeitskräfte</h4>
      <p>Betriebe stellen Waren her und kosten Unterhalt (Münzen pro Minute). Sie brauchen Arbeitskräfte einer bestimmten Stufe
      auf derselben Insel. Fehlen Leute, helfen freie Bewohner höherer Stufen derselben Kette aus (z. B. Bürger als Bauern, Pflanzer als Tagelöhner); fehlen dann immer noch Leute, arbeiten alle Betriebe dieser Stufe langsamer. Rohstoffbetriebe brauchen ein Vorkommen
      in Reichweite; die Vorschau zeigt den Kreis. Betriebe lassen sich stilllegen, dann kosten sie weniger Unterhalt.
      Ein Betrieb, der gerade steht (keine Eingangsware, keine Arbeitskräfte, volles Lager, kein Weg), zahlt nur ${Math.round(data.rules.idleUpkeepShare * 100)} % Unterhalt.
      Wofür das Geld ausgegeben wird, zeigt die Statistik (L) im Reiter «Münzen»: Steuern je Stufe, Münzen aus der Münzprägerei und Unterhalt je Gebäude.
      Welche Betriebe zusammengehören, zeigt der Reiter «Produktionsketten».</p>
      <h4>5. Überblick behalten</h4>
      <p><b>Gebäudefenster</b> (Gebäude anklicken): Status, Arbeitskräfte und die <b>Leistung pro Minute</b>, einmal bei vollem Betrieb
      und einmal, was der Betrieb gerade schafft; dazu, wie viele Arbeitsgänge er in der letzten Minute wirklich geschafft hat. «Produktionskette in der Hilfe» springt zur passenden Kette.<br>
      <b>Waren (G)</b>: Vorrat der Insel in der Bildmitte und Arbeitskräfte je Stufe. Der Pfeil neben jeder Ware zeigt, ob der Vorrat
      steigt (▲ grün) oder fällt (▼ rot), gemessen über die letzte Minute; «voll» heisst: Lager voll, es kommt nichts mehr dazu. Mit der Maus auf einer Ware siehst du, wie viel Betriebe gerade herstellen und wie viel Betriebe und Bewohner verbrauchen. Die Kopfzeile zeigt dasselbe für das Baumaterial.<br>
      <b>Kopieren (C)</b>: Gebäude anklicken oder ein Rechteck ziehen, dann den Bauplan beliebig oft setzen. R dreht ihn.</p>
      <h4>6. Aufsteigen</h4>
      <p>Sind alle Bedürfnisse eines Hauses erfüllt, erscheint ein gelbes Viereck. Haus anklicken und «Aufsteigen» wählen.
      Der Aufstieg kostet Baumaterial und braucht teils eine Forschung.<br>
      «Zurückbauen» setzt ein Haus eine Stufe zurück (z. B. wenn Waren für die höhere Stufe fehlen). Überzählige Bewohner ziehen aus, das Baumaterial des Aufstiegs gibt es nicht zurück.</p>
      <h4>7. Forschung und Zeitalter</h4>
      <p>Die ${study.name} macht aus ${goodName(data, Object.keys(study.production.inputs)[0])} Forschungspunkte
      (${study.production.research} Punkt alle ${study.production.time} s; mehrere ${study.name}n forschen schneller).
      Papier liefert die Papiermühle (aus Holz); sie ist von Anfang an baubar.
      Mit den Punkten schaltest du im Fenster «Forschung» (T) neue Gebäude frei. Eine Forschung wird erst ab einer Einwohnerzahl
      verfügbar. Teure Forschungen führen ins nächste Zeitalter. Übersicht im Reiter «Forschung».</p>
      <h4>8. Schiffe und neue Inseln</h4>
      <p>Schiff anklicken, dann Rechtsklick aufs Meer: Das Schiff fährt dorthin und lichtet den Nebel. Inseln in Sichtweite
      werden entdeckt. Waren lädst du im Schiffsfenster, wenn das Schiff am ${harbor.name} oder an einer Anlegestelle liegt.
      Für eine neue Insel Baumaterial laden, hinfahren und im Schiffsfenster «${harbor.name} hier bauen» wählen.
      Jede Insel hat ihren eigenen Vorrat. Die Inseln liegen in jedem Spiel woanders (aus dem Seed); die Startinsel liegt in der Mitte.
      Neben den besonderen Inseln gibt es viele kleinere mit Wald, Acker, Fisch, Stein und zufälligen weiteren Vorkommen.
      Manche Vorkommen gibt es nur auf bestimmten Inseln
      (Gold auf der Waldinsel; Kupfer, Zink und Zement für die Ingenieure auf der Felseninsel). Der Händler (lila Feld) kauft und verkauft Waren; sein Vorrat je Ware ist begrenzt, und die Preise folgen dem Vorrat.
      Weitere Schiffe baut die Werft: vom kleinen Handelsschiff bis zum Dampfschiff; grössere Schiffe werden mit der Forschung frei (Tabelle im Reiter Gebäude). Während die Werft baut, kannst du bis zu ${data.rules.shipyardQueue} weitere Schiffe in die <b>Warteliste</b> stellen. Bezahlt wird erst bei Baubeginn; fehlt dann Material, wartet die Werft, bis es im Inselvorrat liegt. ✕ nimmt ein Schiff aus der Warteliste oder bricht den laufenden Bau ab (Kosten zurück, auch beim Abreissen der Werft). Jedes Schiff hat einen Namen, den du im Schiffsfenster ändern kannst.</p>
      <h4>9. Handelsrouten</h4>
      <p>Im Fenster «Handelsrouten» (U): «Neue Route», Halte hinzufügen (mindestens zwei), je Halt festlegen, welche Ware
      geladen («laden bis» Menge) oder entladen wird, Schiffe zuteilen und «Route starten». Eine Route kann mehrere Schiffe haben.
      Mit ↑ und ↓ änderst du die Reihenfolge der Halte. Zuteilen geht auch im Schiffsfenster. Ein Rechtsklick-Fahrbefehl nimmt ein Schiff aus seiner Route.<br>
      <b>Mindestbestand:</b> Im Fenster des Hafens, eines Lagers oder einer Anlegestelle legst du je Ware fest, wie viel auf der Insel bleiben muss. Schiffe laden dort nur, was darüber liegt.</p>
      <h4>9b. Fähren</h4>
      ${ferryText(data)}
      <h4>9a. Überblick behalten</h4>
      <p>Das Gebäudefenster zeigt oben den Zustand als farbiges Feld (grün läuft, gelb eingeschränkt, rot steht) und darunter
      einen Kasten mit allem, was fehlt oder stört: fehlende Wegverbindung, fehlende Eingangsware, zu wenig Arbeitskräfte,
      wenig Rohstoffe in Reichweite, volles Ausgangslager, fehlendes Baumaterial, unerfüllte Bedürfnisse.<br>
      Das Fenster «Gebäude» (B) listet je Insel alle Gebäude mit Anzahl, Effizienz und Problemen. «zeigen» springt zu einem
      betroffenen Gebäude, jeder weitere Klick zum nächsten (die Zahl in Klammern sagt, wie viele es sind; schwere Probleme zuerst). Effizienz = Rohstoffe in Reichweite × Arbeitstempo; stehende Betriebe zählen mit 0 %. Darunter stehen die Karren der Insel (wie viele unterwegs sind) und alle Schiffe mit Route und Zustand.</p>
      <p>Das Fenster «Statistik» (L) zeigt Diagramme: den Vorrat von bis zu drei Waren über die Zeit (Waren wählen und mit × entfernen),
      die Veränderung pro Minute aller Waren, Anzahl und Effizienz der Gebäude, die Bewohner je Stufe und die Münzen.
      Fährt die Maus über ein Diagramm, stehen die genauen Werte daneben. Alle 10 s wird ein Wert festgehalten, höchstens eine Stunde lang;
      nach dem Laden beginnt der Verlauf neu. Unter jedem Verlauf lassen sich die Werte als Tabelle aufklappen (ein Wert je Minute).</p>
      <h4>10. Die Schweiz</h4>
      ${swissText(data)}
      <h4>10a. Die Karibik</h4>
      ${caribbeanText(data)}
      <h4>Schwierigkeit</h4>
      <p>Die Schwierigkeit (Auswahl oben) bestimmt, wie oft Ereignisse kommen, und verändert Steuern, Unterhalt und Startgeld:</p>
      <table class="help-table">${data.difficulties.map((d) => `<tr><td><b>${d.name}</b></td><td>${difficultyText(d)}</td></tr>`).join('')}</table>
      <p>Startgeld gilt bei einer neuen Karte; Steuern und Unterhalt ändern sich sofort, auch mitten im Spiel.</p>
      <p><b>Wie viele Betriebe?</b> Im Gebäudefenster und im Reiter «Gebäude» steht, wie viele Bewohner oder Abnehmer ein Betrieb
      bei vollem Betrieb versorgt. Ist das Lager der Insel bei einer Ware voll, meldet der Betrieb «Zu viel …»: Stilllegen spart Unterhalt.</p>
      <h4>11. Ereignisse</h4>
      <p>Je nach Schwierigkeit kommen Sturm, Missernte, wilde Tiere und Brände. Ein Jäger in der Nähe schützt vor wilden Tieren,
      eine Feuerwache löscht Brände, auch einen schon laufenden, sobald sie fertig gebaut und verbunden ist. Ein Brand ohne Feuerwache greift nach einiger Zeit auf ein Nachbargebäude über (auch über einen Weg hinweg),
      von dort auf das nächste. In den ersten ${Math.round((data.eventById.fire?.notBefore || 0) / 60)} Minuten eines Spiels brennt es nie: Zeit für die erste Feuerwache. Beim Bauen und Anwählen von Feuerwache oder Jäger zeigt ein gestrichelter Kreis die Reichweite;
      beim Bauen siehst du auch die Kreise der schon stehenden. Bei «Friedlich» gibt es keine Ereignisse.<br>
      <b>Diebstahl</b> (sobald es die Polizeiwache gibt): Diebe holen aus einem Lager oder Hafen einen Teil der Ware, von der die Insel am meisten hat
      (${Math.round((data.eventById.theft?.steal.share || 0) * 100)} %, höchstens ${data.eventById.theft?.steal.max}). Eine Polizeiwache in der Nähe des Lagers verhindert das.<br>
      ${unrestText(data)}</p>
      <h4>11a. Piraten und Kriegsschiffe</h4>
      ${pirateText(data)}
      <h4>11b. Konkurrenten</h4>
      ${rivalText(data)}
      <h4>12. Speichern</h4>
      <p>Das Spiel speichert automatisch alle 30 s und beim Schliessen im Browser. «Export» lädt den Spielstand als Datei herunter,
      «Import» lädt ihn wieder. Derselbe Seed ergibt immer dieselbe Karte.</p>
      <p class="hint">Alle Mengen, Preise und Zeiten sind vorläufig.</p>`;
  },

  research: (data) =>
    data.eras
      .map((era) => {
        const rows = data.research
          .filter((r) => r.era === era.id)
          .map((r) => {
            const unlocks = [...data.buildings, ...data.transports].filter((b) => b.unlock?.research === r.id).map((b) => b.name);
            if (r.advanceEra) unlocks.push(`Zeitalter ${data.eraById[r.advanceEra].name}`);
            const tierNeeds = data.tiers.filter((t) => t.upgrade?.research === r.id).map((t) => `Aufstieg ${t.name} → ${data.tierById[t.upgrade.to].name}`);
            const requires = r.requires.map((id) => data.researchById[id].name);
            return (
              `<tr><td><b>${r.name}</b><br><small>${r.points} Punkte · ab ${r.residents} Einwohnern</small></td>` +
              `<td>${list([...unlocks, ...tierNeeds])}${requires.length ? `<br><small>braucht: ${requires.join(', ')}</small>` : ''}</td></tr>`
            );
          })
          .join('');
        return rows ? `<h4>${era.name}</h4><table class="help-table">${rows}</table>` : '';
      })
      .join(''),

  tiers: (data) =>
    data.tiers
      .map((t) => {
        const needs = t.needs.map((n) => goodName(data, n.good));
        const upgrade = t.upgrade
          ? `Aufstieg zu ${data.tierById[t.upgrade.to].name}: ${formatCost(data, t.upgrade.cost)}` +
            (t.upgrade.research ? `, Forschung «${data.researchById[t.upgrade.research].name}»` : '')
          : 'Höchste Stufe';
        const work = data.buildings
          .filter((b) => b.workers?.tier === t.id || (t.replaces && b.workers?.tier === t.replaces && b.maps?.includes(t.map)))
          .map((b) => b.name);
        const fixed = data.buildings
          .filter((b) => b.residents?.tier === t.id || (t.replaces && b.residents?.tier === t.replaces && b.maps?.includes(t.map)))
          .map((b) => `${b.name} (${b.residents.count})`);
        return `<h4><span class="swatch" style="background:${t.color}"></span> ${t.name}</h4>
          <p>Bewohner je Haus: ${t.baseResidents} bis ${t.maxResidents} · Steuer: ${String(t.tax).replace(".", ",")} Münzen je Bewohner und Minute<br>
          Bedürfnisse: ${list(needs)}${t.services?.length ? `<br>Einrichtungen (für den Aufstieg auf der Insel, in Reichweite für mehr Bewohner): ${t.services.map((sv) => sv.name).join(', ')}` : ''}<br>${upgrade}<br>
          <small>Arbeiten in: ${list(work)}</small>${fixed.length ? `<br><small>Feste Leute (brauchen keine Waren): ${fixed.join(', ')}</small>` : ''}</p>`;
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
              supplyText(data, b),
              ...requirements(data, b),
              b.storage && `Lager +${b.storage}`,
              b.carts && `${b.carts} Karren`,
              ...(b.levels || []).map((l) => `Ausbau zu ${l.name}: ${l.carts} Karren, Lager +${l.storage} (${formatCost(data, l.cost)})`),
              b.residents && `${b.residents.count} feste ${data.tierById[b.residents.tier].name}`,
              mapText(data, b),
            ].filter(Boolean);
            return `<tr><td><b>${b.name}</b><br><small>${b.size.join('×')}</small></td><td>${details.join(' · ')}</td></tr>`;
          })
          .join('');
        return `<h4>${c.name}</h4><table class="help-table">${rows}</table>`;
      })
      .join('') +
    '<h4>Schiffe</h4><table class="help-table">' +
    data.transports
      .map(
        (t) =>
          `<tr><td><b>${t.name}</b></td><td>Ladung ${t.capacity} · ${String(t.speed).replace('.', ',')} Kacheln/s · Sicht ${t.sight} · Rumpf ${t.hull}` +
          `${t.weapon ? ` · Kanonen ${t.weapon.damage} Schaden / ${t.weapon.reload} s, Reichweite ${t.weapon.range}` : ''}` +
          `${t.weapon?.ammo ? `, Munition: 1 ${data.goodById[t.weapon.ammo.good].name} je ${t.weapon.ammo.shotsPerUnit} Schuss` : ''}` +
          `${t.enemy ? ' · <b>Gegner</b>' : t.cost ? ` · in der Werft: ${formatCost(data, t.cost)}, ${t.buildTime} s` : ' · Startschiff'}` +
          `${t.unlock ? ` · Forschung «${data.researchById[t.unlock.research].name}»` : ''}` +
          `${t.fuel ? `<br><small>Verbraucht während der Fahrt 1 ${data.goodById[t.fuel.good].name} je ${t.fuel.secondsPerUnit} s aus der eigenen Ladung; ohne ${data.goodById[t.fuel.good].name} nur ${String(t.fuel.withoutSpeed).replace('.', ',')} Kacheln/s.</small>` : ''}</td></tr>`,
      )
      .join('') +
    '</table>',

  legend: (data) => {
    const group = (title, items) =>
      `<h4>${title}</h4><ul class="legend">` +
      items.map(([color, name]) => `<li><span class="swatch" style="background:${color}"></span>${name}</li>`).join('') +
      '</ul>';
    const states = [
      ['#e63946', 'Keine Wegverbindung'],
      ['#f4a261', 'Stillstand (fehlende Zutaten, Lager oder Ausgangslager voll, keine Arbeitskräfte)'],
      ['#ffd166', 'Aufstieg möglich'],
      ['#b0b0b0', 'Stillgelegt'],
      ['#ff5400', 'Brand (ganzes Gebäude eingefärbt)'],
      ['#6d4c41', 'Wilde Tiere (ganzes Gebäude eingefärbt)'],
      ['#78288c', 'Randale (ganzes Gebäude eingefärbt)'],
      ['#5a8c28', 'Seuche (ganzes Gebäude eingefärbt)'],
    ];
    const map = [
      ['#2c4257', 'Nebel (unerforscht)'],
      ['#7b2cbf', 'Händler'],
      ['#c0392b', 'Fahne am Hafen und kleines Farbfeld an Gebäuden: Insel eines Konkurrenten (Farbe je Konkurrent)'],
      ['#616161', 'Landkarte (Schweiz): abgedunkeltes Gebirge ausserhalb der Täler, dort kein Bau; kein Nebel, keine Schiffe'],
      ['#f1e3c6', 'Schiff: Bug zeigt die Fahrtrichtung, weisse Spur beim Fahren (gewählt: gestrichelter Fahrweg)'],
      ['#a32020', 'Kriegsschiff: rotes Segel'],
      ['#2e6fbf', 'Schiff eines Konkurrenten: Segel in seiner Farbe'],
      ['#1a1a1a', 'Piratenschiff: schwarzes Segel mit rotem Kreis'],
      ['#e63946', 'Roter Kreis um ein Schiff eines Konkurrenten: Krieg mit ihm'],
      ['#e63946', 'Rotes Kreuz auf dunklem Gebäude: im Krieg beschädigt, steht still bis zur Reparatur; Balken darüber: Lebenspunkte'],
      ['#781414', '«⚔ 12 : 5» über einem Hafen: Kampf um die Insel (Angreifer : Verteidiger)'],
      ['#5cc46a', 'Balken über einem Schiff: Rumpf (grün, orange, rot), nur bei Schaden'],
      ['#8b5a2b', 'Braune Kisten im Meer: Treibgut, ein Schiff in der Nähe nimmt es auf'],
      ['#ffe696', 'Helle Linie mit Feuer: Kanonenschuss'],
      ['#ffd166', 'Gelb gestrichelter Rundkurs mit Punkten: Patrouille des gewählten Kriegsschiffs'],
      ['#78c8ff', 'Blaue Linie: gewähltes Kriegsschiff begleitet dieses Schiff'],
      ['rgba(80, 220, 120, 0.8)', 'Bauvorschau: hier möglich'],
      ['rgba(230, 57, 70, 0.8)', 'Bauvorschau: nicht möglich'],
      ['rgba(255, 209, 102, 0.6)', 'Kopierbereich'],
      ['#ffffff', 'Weisser Rahmen: gewählt; weisser Kreis: Reichweite für Rohstoffe'],
      ['#a0d2ff', 'Blau gestrichelter Kreis: Schutzbereich von Feuerwache, Jäger oder Polizeiwache, Reichweite von Kirche, Gaststätte, Marktplatz, Badehaus und Friedhof (Wohlbefinden) und von Einrichtungen wie Arztpraxis und Schule'],
      ['#f07864', 'Rot gestrichelter Kreis: Betrieb stört Wohnhäuser in diesem Umkreis (weniger Wohlbefinden); bei Hafen, Küstenkanone und Geschützbatterie die Schussweite auf Piraten'],
      ['rgba(196, 160, 110, 1)', 'Baustelle (Bretter mit Kreuz); Balken unten: braun = Material geliefert, grün = Bauzeit'],
      ['#9a6a3a', 'Karren auf dem Weg; heller Fleck = beladen'],
      ['rgba(60, 70, 90, 0.9)', 'Dunkler Schleier: Sturm'],
      ['rgba(150, 120, 40, 0.6)', 'Brauner Schleier: Missernte'],
    ];
    const panel =
      '<h4>Gebäudefenster und Fenster «Gebäude»</h4><p>' +
      '<span class="status good">Arbeitet</span> läuft · <span class="status warn">Ausgangslager voll</span> eingeschränkt · ' +
      '<span class="status bad">Keine Arbeitskräfte</span> steht still.<br>' +
      '<span class="alert bad">✖ rot</span> fehlt, der Betrieb steht · <span class="alert warn">⚠ gelb</span> läuft, aber eingeschränkt.<br>' +
      'Effizienz-Balken: <span class="good">grün</span> ab 90 %, <span class="warn">gelb</span> ab 50 %, <span class="bad">rot</span> darunter.</p>';
    return (
      group('Gelände', data.terrain.map((t) => [t.color, t.name])) +
      group('Vorkommen', data.resources.map((r) => [r.color, r.name])) +
      '<h4>Wohnhäuser (Farbe je Stufe und Zeitalter)</h4><table class="help-table"><tr><th>Stufe</th>' +
      data.eras.map((e) => `<th>${e.name}</th>`).join('') + '</tr>' +
      data.tiers
        .map((t) => `<tr><td>${t.name}</td>` +
          data.eras.map((e) => `<td><span class="swatch" style="background:${e.houseColors?.[t.id] || t.color}"></span></td>`).join('') + '</tr>')
        .join('') +
      '</table>' +
      group('Zustand von Gebäuden', states) +
      '<p>Formen ab mittlerem Zoom: Wohnhäuser mit Satteldach, Felder mit Reihen und Scheune, Betriebe mit heller Dachkante. ' +
      'Werkstätten und Fabriken haben einen Schornstein; Rauch heisst: der Betrieb läuft. ' +
      'Wichtige Gebäude haben eine eigene Form (Mühle mit Flügeln, Mine mit Stollen, Grube, Fischer mit Steg, Holzfäller mit Holzstapel, ' +
      'Sägewerk, Brauerei mit Fässern, Alp mit Zaun und Kühen, Käserei mit Käselaiben, Handelsposten wie ein Lager mit Kisten, Brennerei mit Kessel, Lager mit Kisten (ausgebaut: mehr Kisten, Handelslager mit roter Fahne), Hafen mit Kran, Werft, Feuerwache, Schreibstube, Bäckerei mit Ofen, Giesserei mit Tiegel, Schmiede mit Amboss). ' +
      'Fabriken sind Hallen mit Sägezahndach; ein Zeichen im Hof zeigt, was sie herstellen (Zahnrad, Fenster, Stoffballen, Glühbirne, Uhr …); ' +
      'ihr Kürzel steht klein oben links. Drehende Flügel und Sägen zeigen: der Betrieb läuft.</p>' +
      group('Karte', map) +
      '<h4>Bauleiste</h4><p>Grau mit Begründung: auf der angezeigten Insel oder Karte nicht möglich (z. B. «Nicht auf dieser Karte», ' +
      'fehlendes Vorkommen, schon ein Hafen). Grau mit Hinweis auf eine Forschung: noch nicht freigeschaltet. Gebäude späterer Zeitalter erscheinen erst, wenn das Zeitalter erreicht ist; Kategorien ohne solche Gebäude bleiben bis dahin ausgeblendet. Blass: zu wenig Münzen. Orange gestrichelt: Material fehlt, die Baustelle lässt sich trotzdem setzen und wartet auf die Lieferung. Zahl rechts: so viele stehen schon auf der angezeigten Insel, «(+2)» = zwei weitere im Bau.</p>' +
      panel +
      '<h4>Pfeile bei Waren</h4><p><span class="good">▲ +2,0/min</span> Vorrat steigt · <span class="bad">▼ -1,5/min</span> Vorrat fällt · → gleichbleibend · <span style="color:#f4a261">voll</span> Lager voll, Betriebe dieser Ware stehen</p>' +
      '<h4>Diagramme (Statistik)</h4><p>Linien: je Ware oder Stufe eine Farbe, Name am Linienende. Balken «Veränderung pro Minute»: ' +
      '<span style="color:#338ced">blau nach rechts</span> = Vorrat steigt, <span style="color:#eb6263">rot nach links</span> = Vorrat fällt.</p>'
    );
  },

  keys: () => `
    <table class="help-table">
      <tr><td>Linksklick</td><td>bauen / auswählen</td></tr>
      <tr><td>Ziehen</td><td>Wege bauen</td></tr>
      <tr><td>Rechts ziehen, WASD</td><td>Karte verschieben</td></tr>
      <tr><td>Mausrad, + / −</td><td>zoomen</td></tr>
      <tr><td>Rechtsklick, Esc</td><td>abbrechen; bei gewähltem Schiff: dorthin fahren (nimmt es aus seiner Route)</td></tr>
      <tr><td>Rechtsklick auf Piratenschiff oder feindliches Schiff (Krieg)</td><td>gewähltes Kriegsschiff verfolgt und greift an (mit seiner Flotte)</td></tr>
      <tr><td>Umschalt + Ziehen</td><td>Rahmen: alle eigenen Schiffe darin wählen (dann Rechtsklick für alle, «Als Flotte zusammenlegen»)</td></tr>
      <tr><td>Rechtsklick auf eigenes Schiff</td><td>gewähltes Kriegsschiff gibt Begleitschutz</td></tr>
      <tr><td>Rechtsklick bei «Patrouille festlegen»</td><td>setzt den nächsten Patrouillenpunkt (Esc beendet das Setzen)</td></tr>
      <tr><td>Rechtsklick auf Land einer eigenen Insel</td><td>gewähltes Schiff fährt zum nächsten Hafen oder zur nächsten Anlegestelle (Rechtsklick aufs Meer: genau dorthin)</td></tr>
      <tr><td>Q / E, Ziffern</td><td>Baukategorie wechseln, Gebäude wählen</td></tr>
      <tr><td>R</td><td>Gebäude oder Bauplan drehen</td></tr>
      <tr><td>X</td><td>Abreissen</td></tr>
      <tr><td>C</td><td>Kopieren: Gebäude anklicken oder Rechteck ziehen</td></tr>
      <tr><td>P</td><td>Pause</td></tr>
      <tr><td>T</td><td>Forschung</td></tr>
      <tr><td>G</td><td>Waren und Arbeitskräfte</td></tr>
      <tr><td>U</td><td>Handelsrouten</td></tr>
      <tr><td>B</td><td>Gebäude je Insel mit Effizienz und Problemen</td></tr>
      <tr><td>H</td><td>zum Hafen (in der Schweiz: zum Handelsposten)</td></tr>
      <tr><td>K</td><td>Weltkarte: Regionen, Schiffe dort, Reise über den Kartenrand</td></tr>
      <tr><td>L</td><td>Statistik mit Diagrammen</td></tr>
      <tr><td>O</td><td>Konkurrenten: Inseln, Bewohner, Ansehen</td></tr>
      <tr><td>M</td><td>Karte wechseln (Seekarte / Schweiz / Karibik), sobald eine weitere Karte erreicht ist</td></tr>
      <tr><td>I</td><td>diese Hilfe</td></tr>
      <tr><td>F</td><td>speichern (automatisch alle 30 s und beim Schliessen)</td></tr>
      <tr><td>N</td><td>neue Karte (fragt nach)</td></tr>
      <tr><td>Enter im Feld «Seed»</td><td>Karte zu diesem Seed starten</td></tr>
    </table>`,
};

// Aufschlag für Wege auf teurem Gelände (z. B. Gebirge), aus den Daten.
function roadExtra(data) {
  const road = data.buildings.find((b) => b.road);
  const extra = Object.entries(road?.terrainCost || {}).map(([t, cost]) => `im ${data.terrainById[t].name} ${formatCost(data, cost)} je Kachel`);
  return extra.length ? `; ${extra.join(', ')}` : '';
}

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
  // Öffnet die Produktionsketten und springt zur ersten Kette, in der das Gebäude vorkommt.
  const showChain = (buildingName) => {
    panel.open = true;
    show('chains');
    const goals = [...body.querySelectorAll('.goal')].filter((g) => g.textContent.includes(buildingName));
    for (const g of goals) g.classList.add('found');
    goals[0]?.scrollIntoView({ block: 'center' });
    return goals.length > 0;
  };
  return { toggle: () => (panel.open = !panel.open), showChain };
}
