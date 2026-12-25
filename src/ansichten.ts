// Karten und Dialoge, die nicht zum Kern der Buchansicht gehören.
import { Modal, Notice, setIcon, type TFile } from 'obsidian';
import * as k from './kern.ts';
import { bibelkapitel } from './bibel.ts';
import * as l from './lernen.ts';
import * as n from './notizen.ts';
import * as r from './rueckblick.ts';
import { heuteInDerBibel } from './bibelansicht.ts';
import { kapitelJeTag } from './bibellesen.ts';
import { gleichesZiel, setzeTermin, setzeZiel } from './leseplan.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './typen.ts';
import { istZitat, Weitergeben, zitatstelle } from './weitergeben.ts';
import { werkzahl } from './quelle.ts';
import { mitFundstelle } from './zitate.ts';
import { abschnittKarte, auswahl, balken, bildknopf, kacheln, knopf, kopiere, loeschknopf, meldung, prozent, rang, saeulen, symbol, titelbild, Zeile } from './bausteine.ts';

const datumLang = (d: string) => `${k.datumKurz(d)}${d.slice(0, 4)}`;

/** Lesestatus, Bewertung und Fazit auf der Buchseite. */
export function standKarte(el: HTMLElement, plugin: Lesefortschritt, g: Geladen) {
  const karte = abschnittKarte(el, 'Lesestatus', (rechts) =>
    auswahl(rechts, 'Lesestatus', [['', g.standVonHand ? 'Automatisch' : `Automatisch: ${g.stand}`], ...k.STAENDE.map((x): [string, string] => [x, x])],
      g.standVonHand ? g.stand : '', (v) => void plugin.setzeStand(g.datei, v as '' | k.Stand).catch(meldung)));
  if (g.fertig) karte.createDiv({ text: `Fertig am ${datumLang(g.fertig)}` });
  if (g.bewertung) sterne(karte, g.bewertung);
  if (g.fazit) karte.createDiv({ cls: 'lf-fazit', text: g.fazit });
  const reihe = karte.createDiv({ cls: 'lf-kopf' });
  knopf(reihe, g.bewertung || g.fazit ? 'Bewertung ändern' : 'Bewerten', () => new Bewerten(plugin, g).open());
  // Ist alles gelesen, steht der Knopf schon oben auf der Buchseite.
  if ((g.stand === 'Fertig' || g.stand === 'Abgebrochen') && k.weiterlesen(g.buch)) knopf(reihe, 'Noch einmal lesen', () => new NochmalLesen(plugin, g).open());
  g.frueher.forEach((x, i) => {
    const box = karte.createDiv({ cls: 'lf-durchgang' });
    box.createDiv({ text: `${i + 1}. Durchgang: ${x.fertig ? `fertig am ${datumLang(x.fertig)}` : x.ganz ? 'fertig gelesen' : 'nicht fertig gelesen'}` });
    if (x.bewertung) sterne(box, x.bewertung);
    if (x.fazit) box.createDiv({ cls: 'lf-fazit', text: x.fazit });
  });
}
const sterne = (el: HTMLElement, n: number) => el.createDiv({ cls: 'lf-sterne', text: '★'.repeat(n) + '☆'.repeat(5 - n), attr: { role: 'img', 'aria-label': `${n} von 5 Sternen` } });

export class NochmalLesen extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(plugin: Lesefortschritt, g: Geladen) { super(plugin.app); this.plugin = plugin; this.g = g; }
  override onOpen() {
    const { contentEl: el, g } = this;
    this.titleEl.setText('Noch einmal lesen');
    el.createEl('p', { text: `„${g.titel}“ beginnt von vorne, der Fortschritt steht wieder bei 0 %.` });
    el.createEl('p', { cls: 'lf-leise', text: 'Lesezeiten, Fertig-Datum, Bewertung und Fazit von bisher bleiben in der Buchnotiz und zählen in der Statistik weiter mit. Kapitel mit „nochmal lesen“ bleiben auch unter „Heute wiederholen“.' });
    new Zeile(el).addButton((b) => b.setButtonText('Von vorne beginnen').setCta().onClick(() => { this.close(); void this.plugin.beginneNeu(g).catch(meldung); }));
  }
  override onClose() { this.contentEl.empty(); }
}

class Bewerten extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(plugin: Lesefortschritt, g: Geladen) { super(plugin.app); this.plugin = plugin; this.g = g; }

  override onOpen() {
    const { g, contentEl: el } = this;
    this.titleEl.setText('Buch bewerten');
    let { bewertung, fertig } = g;
    const reihe = el.createDiv({ cls: 'lf-sternwahl', attr: { role: 'group', 'aria-label': 'Sterne' } });
    const wahl = [1, 2, 3, 4, 5].map((n) => {
      const b = reihe.createEl('button', { attr: { 'aria-label': `${n} ${n === 1 ? 'Stern' : 'Sterne'}` } });
      // Noch einmal auf denselben Stern nimmt die Bewertung zurück.
      b.addEventListener('click', () => { bewertung = bewertung === n ? 0 : n; zeige(); });
      return b;
    });
    const zeige = () => wahl.forEach((b, i) => { b.setText(i < bewertung ? '★' : '☆'); b.setAttribute('aria-pressed', String(i < bewertung)); });
    zeige();
    if (g.stand === 'Fertig') {
      new Zeile(el).setName('Fertig am').addText((t) => { t.inputEl.type = 'date'; t.setValue(fertig).onChange((v) => { fertig = v; }); });
    }
    const fazit = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '4', 'aria-label': 'Fazit', placeholder: 'Dein Fazit in ein, zwei Sätzen' } });
    fazit.value = g.fazit;
    new Zeile(el).addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      this.plugin.app.fileManager.processFrontMatter(g.datei, (f) => {
        k.setzeErgebnis(f, g, { bewertung, fazit: fazit.value });
        if (g.stand === 'Fertig' && k.istDatum(fertig)) f.fertig = fertig;
      }).then(() => this.close()).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

// ---------- Planen ----------

export function planAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  wiederholen(el, plugin, buecher);
  termine(el, plugin, buecher);
  sammlungen(el, plugin, buecher);
}

/** Titelbild und Titel, darunter die Kapitel eines Buchs. Die Bücher kommen in der Reihenfolge ihres ersten Kapitels. */
function jeBuch<T>(el: HTMLElement, plugin: Lesefortschritt, eintraege: T[], buch: (x: T) => Geladen, unten: (g: Geladen, eigene: T[]) => string, kapitel: (el: HTMLElement, eigene: T[], g: Geladen) => void) {
  for (const g of new Set(eintraege.map(buch))) {
    const eigene = eintraege.filter((x) => buch(x) === g);
    const box = el.createDiv({ cls: 'lf-planbuch' });
    const kopf = box.createEl('button', { cls: 'lf-planbuch-kopf' });
    titelbild(kopf, g.bild, g.titel);
    const text = kopf.createDiv();
    text.createDiv({ cls: 'lf-buch-name', text: g.titel });
    text.createDiv({ cls: 'lf-leise', text: [g.autor, unten(g, eigene)].filter(Boolean).join(' · ') });
    kopf.addEventListener('click', () => plugin.merke({ buch: g.datei.path }));
    kapitel(box, eigene, g);
  }
}

export const SYMBOLE: Record<k.Status, string> = { ' ': 'circle', '/': 'circle-dot', x: 'circle-check', '>': 'rotate-ccw' };
/** Zeile für ein Kapitel unter seinem Buch: Antippen öffnet das Buch, daneben nachtragen und starten. */
function kapitelZeile(el: HTMLElement, plugin: Lesefortschritt, g: Geladen, a: k.Abschnitt, unten: string, stand?: k.Status) {
  const zeile = el.createDiv({ cls: 'lf-zeile' }), name = k.kapitelname(a);
  if (stand) setIcon(zeile.createSpan({ cls: 'lf-icon lf-planstand', attr: { 'aria-hidden': 'true' } }), SYMBOLE[stand]);
  const mitte = zeile.createEl('button', { cls: 'lf-mitte lf-kapitel' });
  mitte.createDiv({ text: name });
  // „Einleitung“ gibt es oft in jedem Teil.
  mitte.createDiv({ cls: 'lf-leise', text: [a.teil === name ? '' : a.teil, unten].filter(Boolean).join(' · ') });
  mitte.addEventListener('click', () => plugin.merke({ buch: g.datei.path }));
  const seite = k.weiterIn(g.buch, a);
  symbol(zeile, 'plus', `Lesezeit für ${name} nachtragen`, () => plugin.nachtragen(g, a.id, seite));
  if (!plugin.daten.uhr) symbol(zeile, 'play', `Lesezeit für ${name} starten`, () => void plugin.starte(g.datei, a.id, seite).catch(meldung));
  return zeile;
}

/** Ohne Seitenzahl des Buchs ist das Ende des letzten Kapitels nur geschätzt, eine Prozentzahl wäre erfunden. */
export const endeUnklar = (g: Geladen, a: k.Abschnitt) => g.buch.endeOffen && !!a.seiten && g.buch.abschnitte.every((x) => !x.seiten || x.seiten.von <= a.seiten!.von);
export const kapitelSeiten = (g: Geladen, a: k.Abschnitt) => (!a.seiten ? '' : endeUnklar(g, a) ? `ab ${k.ortFest(a.seiten.von, g.buch.einheit)}` : k.seitenFest(a.seiten));
const kapitelStand = (g: Geladen, w: k.Wert) => [kapitelSeiten(g, w.abschnitt), w.stand === '/' && w.anteil && !endeUnklar(g, w.abschnitt) ? prozent(w.anteil) : k.STATUS[w.stand], w.minuten ? k.dauer(w.minuten) : ''].filter(Boolean).join(' · ');
const tageText = (x: number) => (x === 1 ? '1\u00a0Tag' : `${x}\u00a0Tage`);

function wiederholen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const alle = l.wiederholungen(buecher, heute);
  const faellig = alle.filter((x) => x.faellig <= heute), spaeter = alle.filter((x) => x.faellig > heute);
  const karte = abschnittKarte(el, faellig.length ? `Heute wiederholen (${faellig.length})` : 'Heute wiederholen');
  if (!alle.length) {
    karte.createDiv({ cls: 'lf-leise', text: `Tippe in einem Buch auf den Kreis vor einem Kapitel, bis „nochmal lesen“ erscheint. Das Kapitel kommt dann hier wieder, zuerst nach einem Tag, später nach ${l.ABSTAENDE.slice(1, -1).join(', ')} und ${l.ABSTAENDE.at(-1)} Tagen.` });
    return;
  }
  if (!faellig.length) karte.createDiv({ text: 'Heute ist nichts fällig.' });
  const zeige = (wo: HTMLElement, x: (typeof alle)[number], wann: string) => {
    const begonnen = x.anteil ? `angefangen${endeUnklar(x.b, x.abschnitt) ? '' : `, ${prozent(x.anteil)}`}` : '';
    const z = kapitelZeile(wo, plugin, x.b, x.abschnitt, [wann, begonnen, x.mal ? `${x.mal}-mal gelesen` : begonnen ? '' : 'noch nicht ganz gelesen'].filter(Boolean).join(' · '));
    symbol(z, 'check', `${k.kapitelname(x.abschnitt)} nicht mehr wiederholen`, () => void plugin.wechsleStatus(x.b.datei, x.abschnitt, k.ohneWiederholen(x.b.buch, x.abschnitt)).catch(meldung));
  };
  const gruppen = (liste: typeof alle, wann: (x: (typeof alle)[number]) => string) =>
    jeBuch(karte, plugin, liste, (x) => x.b, () => '', (wo, eigene) => { for (const x of eigene) zeige(wo, x, wann(x)); });
  gruppen(faellig, (x) => {
    const n = l.tageBis(x.faellig, heute);
    return n ? `seit ${n === 1 ? '1 Tag' : `${n} Tagen`} fällig` : 'heute fällig';
  });
  if (spaeter.length) karte.createDiv({ cls: 'lf-teil', text: 'Demnächst' });
  gruppen(spaeter.slice(0, 5), (x) => `ab ${k.datumKurz(x.faellig)}`);
  if (spaeter.length > 5) karte.createDiv({ cls: 'lf-leise', text: `und ${spaeter.length - 5} weitere` });
}

function termine(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const karte = abschnittKarte(el, 'Termine', (rechts) => knopf(rechts, 'Neuer Termin', () => new Zuordnen(plugin, buecher, 'termin', '').open()));
  const { termine: daten } = plugin.planung;
  const eintraege = l.alleMarken(buecher, 'termin').map((marke) => ({ marke, datum: daten.find((x) => l.gleicheMarke(x.marke, marke))?.datum ?? '' }))
    // Vergangene stehen unten, damit sie den nächsten nicht verdrängen.
    .sort((a, b) => Number(!!a.datum && a.datum < heute) - Number(!!b.datum && b.datum < heute) || (a.datum || '9').localeCompare(b.datum || '9'));
  if (!eintraege.length) karte.createDiv({ cls: 'lf-leise', text: 'Für Prüfung, Predigt, Sitzung oder Lesekreis: Wähle Kapitel aus einem oder mehreren Büchern und ein Datum. Du siehst dann, wie viel du am Tag lesen musst.' });
  for (const { marke, datum } of eintraege) {
    const box = karte.createDiv({ cls: 'lf-pruefung' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    kopf.createSpan({ text: l.markenName(marke) });
    symbol(kopf, 'pencil', `Termin ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'termin', marke).open());
    const p = l.plan(buecher, marke, datum || heute, heute);
    const { viele } = k.WORT[p.einheit];
    const bis = datum ? l.tageBis(heute, datum) : NaN;
    box.createDiv({ cls: 'lf-leise', text: !datum ? 'Kein Datum gesetzt' : `${datumLang(datum)}, ${bis > 0 ? `noch ${tageText(bis)}` : bis === 0 ? 'heute' : 'vorbei'}` });
    if (p.seiten) balken(box, 1 - p.offen / p.seiten, `${l.markenName(marke)}: gelesen`);
    const rest = [p.offen ? `noch ${p.offen} von ${p.seiten} ${viele}` : '', p.ohneSeiten ? `${p.ohneSeiten} Kapitel ohne Angabe offen` : ''].filter(Boolean).join(', ');
    box.createDiv({ cls: 'lf-leise', text: rest ? rest[0]!.toUpperCase() + rest.slice(1) : 'Alles gelesen' });
    if (bis > 0 && p.heuteZiel) {
      box.createDiv({ cls: 'lf-weiter-titel', text: p.heute >= p.heuteZiel ? `Heute geschafft: ${p.heute} von ${p.heuteZiel}\u00a0${viele}`
        : `Heute: ${p.heute} von ${p.heuteZiel}\u00a0${viele}${p.minuten ? `, etwa ${k.dauer(p.minuten)}` : ''}` });
    }
    // Alle Kapitel, auch gelesene und auch nach dem Termin: Offene zuerst, ab dem sechsten je Buch eingeklappt.
    const zeilen = p.kapitel.map((x) => ({ ...x, w: x.b.werte.find((w) => w.abschnitt.id === x.abschnitt.id)! }));
    const fertig = (x: (typeof zeilen)[number]) => Number(x.abschnitt.status === 'x' || x.abschnitt.status === '>' || x.w.anteil >= 1);
    zeilen.sort((x, y) => fertig(x) - fertig(y));
    const zeige = (wo: HTMLElement, x: (typeof zeilen)[number]) =>
      kapitelZeile(wo, plugin, x.b, x.abschnitt, [x.abschnitt === p.naechstes?.abschnitt ? 'als Nächstes' : '', kapitelStand(x.b, x.w)].filter(Boolean).join(' · '), x.w.stand);
    jeBuch(box, plugin, zeilen, (x) => x.b, (_, eigene) => `${eigene.filter(fertig).length} von ${eigene.length} Kapiteln gelesen`, (wo, eigene, g) => {
      for (const x of eigene.slice(0, 5)) zeige(wo, x);
      if (eigene.length <= 5) return;
      const merker = `${marke}\n${g.datei.path}`, rest = wo.createEl('details', { cls: 'lf-rest' });
      rest.open = plugin.offeneTermine.has(merker);
      rest.addEventListener('toggle', () => { if (rest.open) plugin.offeneTermine.add(merker); else plugin.offeneTermine.delete(merker); });
      rest.createEl('summary', { text: eigene.length === 6 ? '1 weiteres Kapitel' : `${eigene.length - 5} weitere Kapitel` });
      for (const x of eigene.slice(5)) zeige(rest, x);
    });
  }
}

function sammlungen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const marken = l.alleMarken(buecher, 'sammlung');
  const marke = marken.find((m) => l.gleicheMarke(m, plugin.daten.lehrstueck)) ?? marken[0];
  const karte = abschnittKarte(el, 'Sammlungen', (rechts) => {
    if (marke) {
      auswahl(rechts, 'Sammlung', marken.map((m): [string, string] => [m, l.markenName(m)]), marke, (v) => plugin.merke({ lehrstueck: v }));
      symbol(rechts, 'pencil', `Sammlung ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'sammlung', marke).open());
    }
    knopf(rechts, 'Neu', () => new Zuordnen(plugin, buecher, 'sammlung', '').open());
  });
  if (!marke) {
    karte.createDiv({ cls: 'lf-leise', text: 'Stell Kapitel zum selben Thema aus mehreren Büchern zusammen, zum Beispiel alles zur Rechtfertigung oder zur Zellteilung.' });
    return;
  }
  const werte = buecher.flatMap((g) => g.werte.filter((w) => l.hatMarke(w.abschnitt, marke)).map((w) => ({ g, w })));
  karte.createDiv({ cls: 'lf-leise', text: `${werte.length} Kapitel, ${k.dauer(werte.reduce((n, x) => n + x.w.minuten, 0))} gelesen` });
  jeBuch(karte, plugin, werte, (x) => x.g, () => '', (wo, eigene) => { for (const { g, w } of eigene) kapitelZeile(wo, plugin, g, w.abschnitt, kapitelStand(g, w), w.stand); });
}

/** Ob mit alter oder neuer Vorsilbe: Zwei gleiche Namen wären nicht zu unterscheiden. */
const gleicherName = (marke: string, name: string) => l.gleicheMarke(marke, l.alsMarke('sammlung', name, marke));
const LEHRSTUECKE = ['Schrift', 'Gotteslehre', 'Trinität', 'Schöpfung', 'Sünde', 'Christologie', 'Rechtfertigung', 'Heiligung', 'Kirche', 'Taufe', 'Abendmahl', 'Eschatologie'];

/** Kapitel aus allen Büchern einer Sammlung oder einem Termin zuordnen. */
class Zuordnen extends Modal {
  private plugin: Lesefortschritt;
  private buecher: Geladen[];
  private art: l.Art;
  private alt: string;
  constructor(plugin: Lesefortschritt, buecher: Geladen[], art: l.Art, alt: string) { super(plugin.app); this.plugin = plugin; this.buecher = buecher; this.art = art; this.alt = alt; }

  override onOpen() {
    const { plugin, buecher, art, alt, contentEl: el } = this;
    const termin = art === 'termin';
    this.titleEl.setText(termin ? (alt ? 'Termin ändern' : 'Neuer Termin') : alt ? 'Sammlung ändern' : 'Neue Sammlung');
    const vorhandene = l.alleMarken(buecher, art);
    let name = alt ? l.markenName(alt) : '', laeuft = false;
    let datum = plugin.planung.termine.find((x) => l.gleicheMarke(x.marke, alt))?.datum ?? '';
    const schluessel = (g: Geladen, a: k.Abschnitt) => `${g.datei.path}\n${a.id}`;
    const gewaehlt = new Set(buecher.flatMap((g) => g.buch.abschnitte.filter((a) => alt && l.hatMarke(a, alt)).map((a) => schluessel(g, a))));

    let namensfeld!: HTMLInputElement, suche!: HTMLInputElement, selbstGesucht = !!alt || termin;
    // Wer „Taufe“ eintippt, sieht gleich die Kapitel mit „Taufe“ im Titel.
    const neuerName = (v: string) => { name = v; if (!selbstGesucht) { suche.value = v; zeige(); } };
    new Zeile(el).setName('Name').addText((t) => {
      namensfeld = t.inputEl;
      t.setPlaceholder(termin ? 'Prüfung, Predigt, Lesekreis …' : 'Rechtfertigung').setValue(name).onChange(neuerName);
    });
    if (termin) new Zeile(el).setName('Datum').addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    // Vorschläge aus der Dogmatik nur, wenn auch Theologie im Regal steht.
    else if (!alt && buecher.some((g) => g.themen.some((x) => /theolog|dogmati/i.test(x)))) {
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const x of LEHRSTUECKE.filter((y) => !vorhandene.some((v) => gleicherName(v, y)))) knopf(reihe, x, () => { namensfeld.value = x; neuerName(x); });
    }
    new Zeile(el).setName('Suchen').addText((t) => {
      suche = t.inputEl;
      t.setPlaceholder('Kapitel, Buch oder Sammlung').onChange(() => { selbstGesucht = true; zeige(); });
    });
    const liste = el.createDiv({ cls: 'lf-wahlliste' });
    const stand = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    const zaehle = () => {
      const seiten = buecher.flatMap((g) => g.buch.abschnitte.filter((a) => a.seiten && !a.seiten.einheit && gewaehlt.has(schluessel(g, a)))).reduce((n, a) => n + k.seitenzahl(a.seiten), 0);
      for (const { alle, zeilen } of gruppen) alle.setText(zeilen.some((x) => !x.zeile.hidden && !gewaehlt.has(x.id)) ? 'Alle' : 'Keines');
      stand.setText(`${gewaehlt.size} Kapitel gewählt${seiten ? `, ${seiten} Seiten` : ''}`);
    };
    // Einmal aufbauen und beim Tippen nur ein- und ausblenden, sonst ruckelt es bei vielen Büchern.
    const gruppen = buecher.map((g) => {
      const box = liste.createDiv();
      const kopf = box.createDiv({ cls: 'lf-teil' });
      kopf.createSpan({ text: g.titel });
      const alle = knopf(kopf, '', () => {
        const da = gruppe.zeilen.filter((x) => !x.zeile.hidden), an = da.some((x) => !gewaehlt.has(x.id));
        for (const x of da) { x.haken.checked = an; if (an) gewaehlt.add(x.id); else gewaehlt.delete(x.id); }
        zaehle();
      });
      let teil = '', ueber: HTMLElement | null = null;
      const zeilen = g.buch.abschnitte.map((a) => {
        const id = schluessel(g, a);
        if (a.teil !== teil) ueber = (teil = a.teil) ? box.createDiv({ cls: 'lf-leise lf-wahlteil', text: teil }) : null;
        const zeile = box.createEl('label', { cls: 'lf-wahl' });
        const haken = zeile.createEl('input', { attr: { type: 'checkbox' } });
        haken.checked = gewaehlt.has(id);
        haken.addEventListener('change', () => { if (haken.checked) gewaehlt.add(id); else gewaehlt.delete(id); zaehle(); });
        zeile.createSpan({ text: `${k.kapitelname(a)}${a.seiten ? ` (${k.seitenFest(a.seiten)})` : ''}` });
        return { id, zeile, haken, ueber, text: [g.titel, a.teil, a.titel, ...a.marken.map(l.markenName)].join(' ').toLowerCase() };
      });
      const gruppe = { box, alle, zeilen };
      return gruppe;
    });
    const leer = liste.createDiv({ cls: 'lf-leise', text: 'Kein Kapitel gefunden.' });
    const zeige = () => {
      const worte = suche.value.toLowerCase().split(/\s+/).filter(Boolean);
      for (const { box, zeilen } of gruppen) {
        for (const x of zeilen) if (x.ueber) x.ueber.hidden = true;
        for (const x of zeilen) {
          x.zeile.hidden = !worte.every((w) => x.text.includes(w));
          if (x.ueber && !x.zeile.hidden) x.ueber.hidden = false;
        }
        box.hidden = zeilen.every((x) => x.zeile.hidden);
      }
      leer.hidden = gruppen.some((x) => !x.box.hidden);
      zaehle();
    };
    zeige();

    const schreibe = async (neu: string) => {
      if (laeuft) return;
      laeuft = true;
      try {
        for (const g of buecher) {
          const aendern = g.buch.abschnitte.map((a) => {
            const rest = a.marken.filter((m) => !(alt && l.gleicheMarke(m, alt)));
            return { id: a.id, alt: a.marken, neu: neu && gewaehlt.has(schluessel(g, a)) ? [...rest, neu] : rest };
          }).filter((x) => x.alt.join() !== x.neu.join());
          if (aendern.length) await plugin.aendere(g.datei, (t) => aendern.reduce((s, x) => k.setzeMarken(s, x.id, x.neu), t));
        }
        if (termin) await plugin.aenderePlan((t, erste) => setzeTermin(t, [alt, neu], erste && neu ? { marke: neu, datum } : null), !!neu);
        else { plugin.daten.lehrstueck = neu; await plugin.sichere(); }
        this.close();
        plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void schreibe(''));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      const neu = l.alsMarke(art, name, alt);
      if (!neu) return void new Notice('Bitte einen Namen angeben.');
      if (!(alt && l.gleicheMarke(neu, alt)) && vorhandene.some((v) => gleicherName(v, name))) return void new Notice(`„${l.markenName(neu)}“ gibt es schon.`);
      if (termin && !k.istDatum(datum)) return void new Notice('Bitte ein Datum angeben.');
      if (!gewaehlt.size) return void new Notice('Bitte mindestens ein Kapitel wählen.');
      void schreibe(neu);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

// ---------- Alle Lesenotizen ----------

/** Bilder einer Lesenotiz, `notiz` ist die Datei, in der sie verlinkt sind. */
export function zeigeBilder(el: HTMLElement, plugin: Lesefortschritt, notiz: TFile, bilder: string[]) {
  for (const b of bilder) {
    const datei = plugin.app.metadataCache.getFirstLinkpathDest(b, notiz.path);
    if (datei) el.createEl('img', { cls: 'lf-notizbild', attr: { src: plugin.app.vault.getResourcePath(datei), alt: '', loading: 'lazy' } });
  }
}

/** Knopf für eine Lesenotiz. Bei Zitaten steht daneben „kopieren“. */
export function notizzeile(el: HTMLElement, plugin: Lesefortschritt, g: Geladen, e: n.Eintrag) {
  const reihe = el.createDiv({ cls: 'lf-notizreihe' });
  const z = reihe.createEl('button', { cls: 'lf-notiz' });
  if (istZitat(e)) symbol(reihe, 'copy', 'Zitat mit Fundstelle kopieren', () => kopiere(mitFundstelle(zitatstelle(g, e), plugin.daten.fundstelle), 'Zitat mit Fundstelle kopiert.'));
  return z;
}

export const NOTIZEN_SCHRITT = 30;
/** `themenwahl` ist da, sobald es Themen gibt, `thema` das gewählte. */
export function notizAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], thema: string, themenwahl: ((el: HTMLElement) => void) | null) {
  const mitName = buecher.map((g) => ({ g, name: g.titel, notizen: g.notizen }));
  const alle = mitName.flatMap((b) => b.notizen);
  const { filter } = plugin;
  const worte = n.alleStichworte(alle), kapitel = bibelkapitel(alle.map((e) => e.bibel));
  // Einen Filter, den es nicht mehr gibt, nicht unsichtbar weiterwirken lassen.
  if (!worte.some((x) => x.name === filter.stichwort)) filter.stichwort = '';
  if (!kapitel.some((x) => x.name === filter.bibel)) filter.bibel = '';
  const arten: [string, string][] = [['', 'Alle Arten'], ['offen', 'Offene Fragen'], ...n.ARTEN.map((a): [string, string] => [a, n.MEHRZAHL[a]])];
  const neu = (teil: Partial<n.Filter>) => { Object.assign(filter, teil); plugin.notizenGezeigt = NOTIZEN_SCHRITT; };
  const waehle = (teil: Partial<n.Filter>) => { neu(teil); plugin.zeichne(); };
  const karte = abschnittKarte(el, 'Lesenotizen', (rechts) => {
    if (alle.length || thema) {
      const aktiv = [thema, filter.art && arten.find(([a]) => a === filter.art)?.[1], filter.stichwort.replace(/_/g, ' '), filter.bibel].filter(Boolean).join(', ');
      bildknopf(rechts, 'sliders-horizontal', aktiv ? `Filter: ${aktiv}` : 'Filter', () => { plugin.notizfilterOffen = !plugin.notizfilterOffen; plugin.zeichne(); }, 'lf-filter')
        .setAttribute('aria-expanded', String(plugin.notizfilterOffen));
    }
    symbol(rechts, 'plus', 'Neue Notiz', () => void plugin.schreibeNotiz().catch(meldung));
  });
  if (!alle.length) {
    if (thema && plugin.notizfilterOffen) themenwahl?.(karte.createDiv({ cls: 'lf-kopf' }));
    karte.createDiv({ cls: 'lf-leise', text: thema ? `Noch keine Lesenotizen zu ${thema}.` : 'Noch keine Lesenotizen. Halte beim Lesen Gedanken, Zitate und Fragen mit der Seite fest, dann findest du sie hier wieder.' });
    return;
  }
  if (plugin.notizfilterOffen) {
    const reihe = karte.createDiv({ cls: 'lf-kopf' });
    themenwahl?.(reihe);
    auswahl(reihe, 'Art', arten, filter.art, (v) => waehle({ art: v as n.Auswahl }));
    if (worte.length) auswahl(reihe, 'Stichwort', [['', 'Alle Stichworte'], ...worte.map((x): [string, string] => [x.name, `${x.name.replace(/_/g, ' ')} (${x.anzahl})`])], filter.stichwort, (v) => waehle({ stichwort: v }));
    if (kapitel.length) auswahl(reihe, 'Bibelstelle', [['', 'Alle Bibelstellen'], ...kapitel.map((x): [string, string] => [x.name, `${x.name} (${x.anzahl})`])], filter.bibel, (v) => waehle({ bibel: v }));
  }
  const suche = karte.createEl('input', { cls: 'lf-suche', attr: { type: 'search', placeholder: 'Suchen, auch „Röm 3“', 'aria-label': 'Notizen durchsuchen' } });
  suche.value = filter.suche;
  const zeile = karte.createDiv({ cls: 'lf-trefferzeile' });
  const stand = zeile.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
  const weiter = zeile.createDiv();
  const liste = karte.createDiv();
  const zeige = () => {
    liste.empty();
    weiter.empty();
    const treffer = n.findeNotizen(mitName, filter);
    stand.setText(treffer.length === 1 ? '1 Notiz' : `${treffer.length} Notizen`);
    for (const { b, e } of treffer.slice(0, plugin.notizenGezeigt)) {
      const z = notizzeile(liste, plugin, b.g, e);
      z.createDiv({ cls: 'lf-leise', text: [b.name, e.seite ? k.ortFest(e.seite, b.g.buch.einheit) : '', e.offen ? 'offene Frage' : e.art].filter(Boolean).join(' · ') });
      if (e.voll) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang', text: e.voll });
      if (e.eigenes) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang lf-leise', text: e.eigenes });
      zeigeBilder(z, plugin, b.g.notiz!, e.bilder);
      const unten = [e.kapitel, ...e.bibel.filter((x) => !`${e.kapitel}\n${e.voll}\n${e.eigenes ?? ''}`.includes(x.text)).map((x) => x.text), ...e.stichworte.map((x) => `#${x}`)].filter(Boolean).join(' · ');
      if (unten) z.createDiv({ cls: 'lf-leise', text: unten });
      z.addEventListener('click', () => void plugin.app.workspace.getLeaf('tab').openFile(b.g.notiz!, { eState: { line: e.zeile } }).catch(meldung));
    }
    if (treffer.length) knopf(weiter, 'Weitergeben', () => {
      const name = [filter.bibel, filter.stichwort.replace(/_/g, ' '), filter.suche].filter(Boolean).join(' ') || 'Meine Bücher';
      new Weitergeben(plugin, name, [...new Set(treffer.map((x) => x.b))].map((b) => ({ g: b.g, notizen: b.notizen.filter((e) => treffer.some((x) => x.e === e)) })), false).open();
    });
    if (treffer.length > plugin.notizenGezeigt) knopf(liste, 'Mehr anzeigen', () => { plugin.notizenGezeigt += NOTIZEN_SCHRITT; zeige(); }).classList.add('lf-breit');
  };
  suche.addEventListener('input', () => { neu({ suche: suche.value }); zeige(); });
  zeige();
}

// ---------- Leseziele ----------

export type Startziel = 'ziele' | 'kalender' | 'planen' | 'bibel';
/** Startseite: Lesetage in Folge, nächster Termin und Ziele in einem Block. Alles führt zu den Einzelheiten. */
export function startblock(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], gehe: (wohin: Startziel) => void) {
  const heute = k.lokal(new Date()).datum;
  const block = el.createDiv({ cls: 'lf-block' });
  const feld = (bild: string, oben: string, unten: string, wohin: Startziel) => {
    const z = block.createEl('button', { cls: 'lf-blockfeld' });
    setIcon(z.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), bild);
    const text = z.createDiv();
    text.createEl('strong', { text: oben });
    text.createDiv({ cls: 'lf-leise', text: unten });
    z.addEventListener('click', () => gehe(wohin));
    return text;
  };
  const folge = r.lesereihe(buecher.flatMap((g) => g.buch.sitzungen));
  if (folge.jetzt > 1) feld('flame', `${tageText(folge.jetzt)} in Folge`, folge.heute ? 'heute gelesen' : 'heute noch offen', 'kalender');
  const bibel = heuteInDerBibel(plugin, heute);
  if (bibel) feld('book-marked', bibel.oben, bibel.unten, 'bibel');
  const naechster = plugin.planung.termine.filter((x) => x.datum >= heute).sort((x, y) => x.datum.localeCompare(y.datum))
    .map((x) => ({ ...x, p: l.plan(buecher, x.marke, x.datum, heute) })).find(({ p }) => p.kapitel.length);
  if (naechster) {
    const { marke, datum, p } = naechster, bis = l.tageBis(heute, datum);
    feld('calendar', l.markenName(marke), [bis ? `noch ${tageText(bis)}` : 'heute', p.offen ? `${p.offen}\u00a0${k.WORT[p.einheit].viele}` : ''].filter(Boolean).join(', '), 'planen');
  }
  for (const ziel of plugin.planung.ziele) {
    const { ist } = r.zielstand(ziel, buecher, heute);
    const wann = ziel.je === 'tag' ? 'heute' : 'diese Woche';
    const text = feld('target', `${k.dauer(ist)} von ${k.dauer(ziel.minuten)}`, ziel.thema ? `${ziel.thema} ${wann}` : wann, 'ziele');
    balken(text, Math.min(1, ist / ziel.minuten));
  }
}

export function zielKarte(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const { ziele } = plugin.planung;
  const karte = abschnittKarte(el, 'Leseziele', (rechts) => knopf(rechts, 'Neues Ziel', () => new ZielSetzen(plugin, null).open()));
  karte.id = 'lf-ziele';
  if (!ziele.length) karte.createDiv({ cls: 'lf-leise', text: 'Zum Beispiel 30 Minuten am Tag oder 5 Stunden Theologie in der Woche.' });
  for (const ziel of ziele) {
    const s = r.zielstand(ziel, buecher, heute, r.freieTage(buecher.flatMap((b) => b.buch.sitzungen)));
    const tag = ziel.je === 'tag';
    const box = karte.createDiv({ cls: 'lf-ziel' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    const name = `${ziel.thema || 'Alle Bücher'}: ${k.dauer(ziel.minuten)} ${tag ? 'am Tag' : 'in der Woche'}`;
    kopf.createSpan({ text: name });
    symbol(kopf, 'pencil', `Ziel ${name} ändern`, () => new ZielSetzen(plugin, ziel).open());
    balken(box, Math.min(1, s.ist / ziel.minuten), name);
    const wann = tag ? 'Heute' : 'Diese Woche';
    box.createDiv({ text: s.fehlt ? `${wann} ${k.dauer(s.ist)}, es fehlen noch ${k.dauer(s.fehlt)}` : `${wann} ${k.dauer(s.ist)}, geschafft` });
    const mehr = [!tag && s.fehlt && s.tage > 1 ? `${k.dauer(Math.ceil(s.fehlt / s.tage))} am Tag bis Sonntag` : '', s.folge > 1 ? `${s.folge} ${tag ? 'Tage' : 'Wochen'} in Folge geschafft` : ''].filter(Boolean).join(' · ');
    if (mehr) box.createDiv({ cls: 'lf-leise', text: mehr });
  }
}

class ZielSetzen extends Modal {
  private plugin: Lesefortschritt;
  private alt: r.Ziel | null;
  constructor(plugin: Lesefortschritt, alt: r.Ziel | null) { super(plugin.app); this.plugin = plugin; this.alt = alt; }

  override onOpen() {
    const { plugin, alt, contentEl: el } = this;
    this.titleEl.setText(alt ? 'Leseziel ändern' : 'Neues Leseziel');
    const themen = [...new Set([...plugin.themen, ...(alt?.thema ? [alt.thema] : [])])];
    let thema = alt?.thema ?? '', je: r.Ziel['je'] = alt?.je ?? 'tag';
    let stunden = alt ? String(Math.floor(alt.minuten / 60)) : '0', minuten = alt ? String(alt.minuten % 60) : '30';
    new Zeile(el).setName('Thema').addDropdown((d) => d.addOptions({ '': 'Alle Bücher', ...Object.fromEntries(themen.map((x) => [x, x])) }).setValue(thema).onChange((v) => { thema = v; }));
    new Zeile(el).setName('Zeitraum').addDropdown((d) => d.addOptions({ tag: 'Am Tag', woche: 'In der Woche' }).setValue(je).onChange((v) => { je = v as r.Ziel['je']; }));
    const zahl = (name: string, wert: string, setze: (v: string) => void) => new Zeile(el).setName(name).addText((t) => {
      t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
      t.setValue(wert).onChange(setze);
    });
    zahl('Stunden', stunden, (v) => { stunden = v; });
    zahl('Minuten', minuten, (v) => { minuten = v; });
    const fertig = async (neu: r.Ziel | null) => {
      const weg = [alt, neu].flatMap((x) => x ?? []);
      await plugin.aenderePlan((t, erste) => setzeZiel(t, weg, erste ? neu : null), !!neu);
      this.close();
      plugin.zeichne();
    };
    const unten = new Zeile(el);
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void fertig(null).catch(meldung));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      const summe = Number(stunden || 0) * 60 + Number(minuten || 0);
      if (!Number.isInteger(summe) || Number(stunden) < 0 || Number(minuten) < 0 || summe < 1 || summe > (je === 'tag' ? 1440 : 10080)) return void new Notice('Die Zeit passt nicht.');
      const neu: r.Ziel = { thema, je, minuten: summe };
      if (!(alt && gleichesZiel(alt, neu)) && plugin.planung.ziele.some((x) => gleichesZiel(x, neu))) return void new Notice(`Ein Ziel für „${thema || 'Alle Bücher'}“ ${je === 'tag' ? 'am Tag' : 'in der Woche'} gibt es schon. Ändere es mit dem Stift.`);
      void fertig(neu).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

// ---------- Lesekalender ----------

const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
/** Monat mit den Titelbildern der gelesenen Bücher. `alle` zählt für die Tage in Folge, unabhängig vom Themenfilter. */
export function kalender(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], alle: Geladen[], thema: string) {
  const heute = k.lokal(new Date()).datum, jetzt = heute.slice(0, 7);
  const monat = plugin.kalendermonat || jetzt;
  const j = Number(monat.slice(0, 4)), m = Number(monat.slice(5));
  const blaettere = (um: number) => { plugin.kalendermonat = new Date(Date.UTC(j, m - 1 + um, 1)).toISOString().slice(0, 7); plugin.kalendertag = ''; plugin.zeichne(); };
  const karte = abschnittKarte(el, `${MONATE[m - 1]} ${j}`, (rechts) => {
    const pfeile = rechts.createDiv({ cls: 'lf-pfeile' });
    symbol(pfeile, 'chevron-left', 'Voriger Monat', () => blaettere(-1));
    symbol(pfeile, 'chevron-right', 'Nächster Monat', () => blaettere(1));
    (pfeile.lastElementChild as HTMLButtonElement).disabled = monat >= jetzt;
  });
  karte.id = 'lf-kalender';
  const blatt = r.monatsblatt(buecher, monat);
  const gelesen = [...blatt.values()].map((x) => x.reduce((n, y) => n + y.minuten, 0)).filter(Boolean);
  const folge = r.lesereihe(alle.flatMap((g) => g.buch.sitzungen));
  karte.createDiv({ cls: 'lf-leise', text: `${thema ? `Nur ${thema}: ` : ''}${gelesen.length ? `${gelesen.length === 1 ? '1 Lesetag' : `${gelesen.length} Lesetage`}, ${k.dauer(gelesen.reduce((a, b) => a + b, 0))}` : 'keine Lesezeit in diesem Monat'}`.replace(/^k/, 'K') });
  if (folge.laengste > 1) karte.createDiv({ cls: 'lf-leise', text: `${folge.jetzt > 1 ? `Gerade ${tageText(folge.jetzt)} in Folge gelesen, am längsten` : 'Am längsten in Folge:'} ${tageText(folge.laengste)}${thema ? ' (alle Bücher)' : ''}` });

  const netz = karte.createDiv({ cls: 'lf-kalender' });
  for (const t of WOCHENTAGE) netz.createDiv({ cls: 'lf-leise', text: t.slice(0, 2), attr: { 'aria-hidden': 'true' } });
  const tage = new Date(Date.UTC(j, m, 0)).getUTCDate(), erster = (new Date(Date.UTC(j, m - 1, 1)).getUTCDay() + 6) % 7;
  const felder: HTMLElement[] = [];
  const unten = netz.createDiv({ cls: 'lf-kalendertag' });
  /** Der Tag klappt gleich unter seiner Woche auf, am Handy läge er sonst unter dem Bildrand. Noch ein Tipp klappt ihn zu. */
  const zeige = (tag: string, rollen: boolean) => {
    plugin.kalendertag = tag;
    felder.forEach((f, i) => { if (f.hasAttribute('aria-expanded')) f.setAttribute('aria-expanded', String(i + 1 === Number(tag.slice(8)))); });
    unten.empty();
    unten.hidden = !tag;
    if (!tag) return;
    const t = Number(tag.slice(8)), spalte = (erster + t - 1) % 7;
    unten.createDiv({ cls: 'lf-teil', text: `${WOCHENTAGE[spalte]}, ${k.datumKurz(tag)}` });
    for (const { b, minuten, sitzungen } of blatt.get(tag)!) {
      const z = unten.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ text: b.titel });
      const seiten = [...new Set(sitzungen.flatMap((s) => (s.seiten ? k.seitenFest(s.seiten) : [])))].join(', ');
      z.createDiv({ cls: 'lf-leise', text: [minuten ? k.dauer(minuten) : '', seiten, b.fertige.includes(tag) ? 'fertig gelesen' : ''].filter(Boolean).join(' · ') });
      z.addEventListener('click', () => plugin.merke({ buch: b.datei.path }));
    }
    felder[Math.min(tage, t + 6 - spalte) - 1]!.after(unten);
    if (rollen) unten.scrollIntoView({ block: 'nearest' });
  };
  for (let t = 1; t <= tage; t++) {
    const tag = `${monat}-${String(t).padStart(2, '0')}`, liste = blatt.get(tag);
    const feld = netz.createEl(liste ? 'button' : 'div', { cls: `lf-tag${tag === heute ? ' lf-heute' : ''}${tag > heute ? ' lf-kommt' : ''}` });
    felder.push(feld);
    if (t === 1) feld.style.gridColumnStart = String(erster + 1);
    if (liste) {
      const { b } = liste[0]!, beendet = liste.filter((x) => x.b.fertige.includes(tag));
      if (b.bild) feld.createEl('img', { attr: { src: b.bild, alt: '', loading: 'lazy' } });
      else feld.createSpan({ cls: 'lf-tag-buchstabe', text: b.titel.replace(/^(der|die|das|ein|eine) /i, '').slice(0, 1).toUpperCase() });
      if (beendet.length) setIcon(feld.createSpan({ cls: 'lf-tag-fertig' }), 'check');
      if (liste.length > 1) feld.createSpan({ cls: 'lf-tag-mehr', text: `+${liste.length - 1}` });
      feld.setAttribute('aria-label', `${k.datumKurz(tag)}: ${liste.map((x) => [x.b.titel, x.minuten ? k.dauer(x.minuten) : '', x.b.fertige.includes(tag) ? 'fertig gelesen' : ''].filter(Boolean).join(', ')).join('; ')}`);
      feld.setAttribute('aria-expanded', 'false');
      feld.setAttribute('data-tooltip-delay', '100000');
      feld.addEventListener('click', () => zeige(plugin.kalendertag === tag ? '' : tag, true));
    }
    feld.createSpan({ cls: 'lf-tag-zahl', text: String(t) });
  }
  zeige(blatt.has(plugin.kalendertag) ? plugin.kalendertag : '', false);
  if (blatt.size) karte.createDiv({ cls: 'lf-leise', text: `Tippe auf einen Tag für die Einzelheiten.${buecher.some((b) => b.fertige.some((x) => x.startsWith(`${monat}-`))) ? ' Ein Haken heißt: Buch fertig gelesen.' : ''}` });
}

// ---------- Jahresrückblick ----------

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function jahresAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const jahre = r.jahre(buecher, k.lokal(new Date()).datum);
  const j = jahre.includes(plugin.jahr) ? plugin.jahr : jahre[0]!;
  auswahl(el.createDiv({ cls: 'lf-kopf' }), 'Jahr', jahre.map((x): [string, string] => [x, `Mein Lesejahr ${x}`]), j, (v) => { plugin.jahr = v; plugin.zeichne(); });
  const x = r.jahr(buecher, j);
  const kachel = kacheln(el);
  const aufsaetze = x.fertig.filter((y) => y.b.quelle.werkart).length;
  kachel('Bücher fertig', String(x.fertig.length - aufsaetze));
  if (aufsaetze) kachel('Aufsätze fertig', String(aufsaetze));
  kachel('Lesezeit', k.dauer(x.minuten));
  kachel('Gelesene Seiten', x.seiten.toLocaleString('de-AT'));
  kachel('Lesetage', String(x.tage));
  kachel('Am längsten in Folge', tageText(x.serie));
  kachel('Lesenotizen', String(x.notizen));
  const bibel = [...kapitelJeTag(plugin.bibel.lesungen)].reduce((n, [tag, y]) => n + (tag.startsWith(j) ? y.length : 0), 0);
  if (bibel) kachel('Bibelkapitel', bibel.toLocaleString('de-AT'));
  if (!x.minuten && !x.fertig.length) { el.createDiv({ cls: 'lf-leise', text: 'In diesem Jahr ist noch nichts erfasst.' }); return; }

  const bester = x.monate.indexOf(Math.max(...x.monate));
  saeulen(abschnittKarte(el, 'Lesezeit je Monat'), 'Lesezeit je Monat', x.monate.map((wert, i) => ({ name: MONATE[i]!, wert })), ['Jänner', 'Juni', 'Dezember'], k.dauer,
    x.minuten ? `Am meisten: ${MONATE[bester]}, ${k.dauer(x.monate[bester]!)}` : 'Keine Lesezeit erfasst');
  const zu = (g: Geladen) => () => plugin.merke({ buch: g.datei.path });
  if (x.fertig.length) {
    const karte = abschnittKarte(el, `Fertig gelesen (${aufsaetze ? werkzahl(x.fertig.map((y) => y.b)) : x.fertig.length})`);
    for (const { b: g, am } of x.fertig) {
      // Bewertung und Fazit gehören zu dem Durchgang, der an diesem Tag endete.
      const { bewertung, fazit } = g.frueher.find((y) => y.fertig === am) ?? g;
      const z = karte.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ text: g.titel });
      z.createDiv({ cls: 'lf-leise', text: [k.datumKurz(am), g.autor, '★'.repeat(bewertung)].filter(Boolean).join(' · ') });
      if (fazit) z.createDiv({ cls: 'lf-fazit', text: fazit });
      z.addEventListener('click', zu(g));
    }
  }
  if (x.buecher.length) rang(abschnittKarte(el, 'Meistgelesene Bücher'), x.buecher.slice(0, 5).map((y) => ({ name: y.b.titel, minuten: y.minuten, tut: zu(y.b) })));
  if (x.themen.length) rang(abschnittKarte(el, 'Themen'), x.themen);
  if (x.kapitel.length) rang(abschnittKarte(el, 'Intensivste Kapitel'), x.kapitel.map((y) => ({ name: `${y.titel} (${y.b.titel})`, minuten: y.minuten, tut: zu(y.b) })));
}
