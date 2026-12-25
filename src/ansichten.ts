// Karten und Dialoge, die nicht zum Kern der Buchansicht gehören.
import { Modal, Notice, Setting, type TFile } from 'obsidian';
import * as k from './kern.ts';
import { bibelkapitel } from './bibel.ts';
import * as l from './lernen.ts';
import * as n from './notizen.ts';
import * as r from './rueckblick.ts';
import { setzeTermin, setzeZiel } from './leseplan.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './main.ts';
import { Weitergeben } from './weitergeben.ts';
import { abschnittKarte, auswahl, balken, kacheln, knopf, loeschknopf, meldung, prozent, rang, saeulen, symbol } from './bausteine.ts';

const datumLang = (d: string) => `${k.datumKurz(d)}${d.slice(0, 4)}`;

/** Lesestatus, Bewertung und Fazit auf der Buchseite. */
export function standKarte(el: HTMLElement, plugin: Lesefortschritt, g: Geladen) {
  const karte = abschnittKarte(el, 'Lesestatus', (rechts) =>
    auswahl(rechts, 'Lesestatus', [['', g.standVonHand ? 'Automatisch' : `Automatisch: ${g.stand}`], ...k.STAENDE.map((x): [string, string] => [x, x])],
      g.standVonHand ? g.stand : '', (v) => void plugin.setzeStand(g.datei, v as '' | k.Stand).catch(meldung)));
  if (g.fertig) karte.createDiv({ text: `Fertig am ${datumLang(g.fertig)}` });
  if (g.bewertung) karte.createDiv({ cls: 'lf-sterne', text: '★'.repeat(g.bewertung) + '☆'.repeat(5 - g.bewertung), attr: { role: 'img', 'aria-label': `${g.bewertung} von 5 Sternen` } });
  if (g.fazit) karte.createDiv({ cls: 'lf-fazit', text: g.fazit });
  knopf(karte, g.bewertung || g.fazit ? 'Bewertung ändern' : 'Bewerten', () => new Bewerten(plugin, g).open());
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
    const sterne = [1, 2, 3, 4, 5].map((n) => {
      const b = reihe.createEl('button', { attr: { 'aria-label': `${n} ${n === 1 ? 'Stern' : 'Sterne'}` } });
      // Noch einmal auf denselben Stern nimmt die Bewertung zurück.
      b.addEventListener('click', () => { bewertung = bewertung === n ? 0 : n; zeige(); });
      return b;
    });
    const zeige = () => sterne.forEach((b, i) => { b.setText(i < bewertung ? '★' : '☆'); b.setAttribute('aria-pressed', String(i < bewertung)); });
    zeige();
    if (g.stand === 'Fertig') {
      new Setting(el).setName('Fertig am').addText((t) => { t.inputEl.type = 'date'; t.setValue(fertig).onChange((v) => { fertig = v; }); });
    }
    const fazit = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '4', 'aria-label': 'Fazit', placeholder: 'Dein Fazit in ein, zwei Sätzen' } });
    fazit.value = g.fazit;
    new Setting(el).addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      this.plugin.app.fileManager.processFrontMatter(g.datei, (f) => {
        if (bewertung) f.bewertung = bewertung; else delete f.bewertung;
        const text = fazit.value.replace(/\s+/g, ' ').trim();
        if (text) f.fazit = text; else delete f.fazit;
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

/** Zeile für ein Kapitel aus irgendeinem Buch: Antippen öffnet das Buch, daneben nachtragen und starten. */
function kapitelZeile(el: HTMLElement, plugin: Lesefortschritt, g: Geladen, a: k.Abschnitt, unten: string) {
  const zeile = el.createDiv({ cls: 'lf-zeile' });
  const mitte = zeile.createEl('button', { cls: 'lf-mitte lf-kapitel' });
  mitte.createDiv({ text: a.titel });
  mitte.createDiv({ cls: 'lf-leise', text: [g.datei.basename, unten].filter(Boolean).join(' · ') });
  mitte.addEventListener('click', () => plugin.merke({ buch: g.datei.path }));
  const seite = k.weiterIn(g.buch, a);
  symbol(zeile, 'plus', `Lesezeit für ${a.titel} nachtragen`, () => plugin.nachtragen(g, a.id, seite));
  if (!plugin.daten.uhr) symbol(zeile, 'play', `Lesezeit für ${a.titel} starten`, () => void plugin.starte(g.datei, a.id, seite).catch(meldung));
  return zeile;
}

const tageText = (x: number) => (x === 1 ? '1 Tag' : `${x} Tage`);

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
  const zeige = (x: (typeof alle)[number], wann: string) => {
    const z = kapitelZeile(karte, plugin, x.b, x.abschnitt, [wann, x.mal ? `${x.mal}-mal gelesen` : 'noch ohne Lesezeit'].join(' · '));
    symbol(z, 'check', `${x.abschnitt.titel} nicht mehr wiederholen`, () => void plugin.wechsleStatus(x.b.datei, x.abschnitt, 'x').catch(meldung));
  };
  for (const x of faellig) {
    const n = l.tageBis(x.faellig, heute);
    zeige(x, n ? `seit ${n === 1 ? '1 Tag' : `${n} Tagen`} fällig` : 'heute fällig');
  }
  if (spaeter.length) karte.createDiv({ cls: 'lf-teil', text: 'Demnächst' });
  for (const x of spaeter.slice(0, 5)) zeige(x, `ab ${k.datumKurz(x.faellig)}`);
  if (spaeter.length > 5) karte.createDiv({ cls: 'lf-leise', text: `und ${spaeter.length - 5} weitere` });
}

function termine(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const karte = abschnittKarte(el, 'Termine', (rechts) => knopf(rechts, 'Neuer Termin', () => new Zuordnen(plugin, buecher, 'termin', '').open()));
  const { termine: daten } = plugin.planung;
  const eintraege = l.alleMarken(buecher, 'termin').map((marke) => ({ marke, datum: daten.find((x) => l.gleicheMarke(x.marke, marke))?.datum ?? '' }))
    .sort((a, b) => (a.datum || '9').localeCompare(b.datum || '9'));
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
    if (p.seiten) balken(box, 1 - p.offen / p.seiten);
    const rest = [p.offen ? `noch ${p.offen} von ${p.seiten} ${viele}` : '', p.ohneSeiten ? `${p.ohneSeiten} Kapitel ohne Angabe offen` : ''].filter(Boolean).join(', ');
    box.createDiv({ cls: 'lf-leise', text: rest ? rest[0]!.toUpperCase() + rest.slice(1) : 'Alles gelesen' });
    if (bis > 0 && p.heuteZiel) {
      box.createDiv({ cls: 'lf-weiter-titel', text: p.heute >= p.heuteZiel ? `Heute geschafft: ${p.heute} von ${p.heuteZiel} ${viele}`
        : `Heute: ${p.heute} von ${p.heuteZiel} ${viele}${p.minuten ? `, insgesamt etwa ${k.dauer(p.minuten)}` : ''}` });
    }
    if (p.naechstes && !(bis < 0)) kapitelZeile(box, plugin, p.naechstes.b, p.naechstes.abschnitt, 'als Nächstes');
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
  for (const { g, w } of werte) {
    const a = w.abschnitt;
    kapitelZeile(karte, plugin, g, a, [a.seiten ? k.seitenText(a.seiten) : '', a.status === '/' && w.anteil ? prozent(w.anteil) : k.STATUS[a.status], w.minuten ? k.dauer(w.minuten) : ''].filter(Boolean).join(' · '));
  }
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
    new Setting(el).setName('Name').addText((t) => {
      namensfeld = t.inputEl;
      t.setPlaceholder(termin ? 'Prüfung, Predigt, Lesekreis …' : 'Rechtfertigung').setValue(name).onChange(neuerName);
    });
    if (termin) new Setting(el).setName('Datum').addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    // Vorschläge aus der Dogmatik nur, wenn auch Theologie im Regal steht.
    else if (!alt && buecher.some((g) => g.themen.some((x) => /theolog|dogmati/i.test(x)))) {
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const x of LEHRSTUECKE.filter((y) => !vorhandene.some((v) => gleicherName(v, y)))) knopf(reihe, x, () => { namensfeld.value = x; neuerName(x); });
    }
    new Setting(el).setName('Suchen').addText((t) => {
      suche = t.inputEl;
      t.setPlaceholder('Kapitel, Buch oder Sammlung').onChange(() => { selbstGesucht = true; zeige(); });
    });
    const liste = el.createDiv({ cls: 'lf-wahlliste' });
    const stand = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    const zaehle = () => {
      const seiten = buecher.flatMap((g) => g.buch.abschnitte.filter((a) => a.seiten && !a.seiten.einheit && gewaehlt.has(schluessel(g, a)))).reduce((n, a) => n + k.seitenzahl(a.seiten), 0);
      stand.setText(`${gewaehlt.size} Kapitel gewählt${seiten ? `, ${seiten} Seiten` : ''}`);
    };
    const zeige = () => {
      liste.empty();
      const worte = suche.value.toLowerCase().split(/\s+/).filter(Boolean);
      for (const g of buecher) {
        const treffer = g.buch.abschnitte.filter((a) => {
          const text = [g.datei.basename, a.teil, a.titel, ...a.marken.map(l.markenName)].join(' ').toLowerCase();
          return worte.every((w) => text.includes(w));
        });
        if (!treffer.length) continue;
        const kopf = liste.createDiv({ cls: 'lf-teil' });
        kopf.createSpan({ text: g.datei.basename });
        const alle = treffer.every((a) => gewaehlt.has(schluessel(g, a)));
        knopf(kopf, alle ? 'Keines' : 'Alle', () => {
          for (const a of treffer) if (alle) gewaehlt.delete(schluessel(g, a)); else gewaehlt.add(schluessel(g, a));
          zeige();
        });
        for (const a of treffer) {
          const zeile = liste.createEl('label', { cls: 'lf-wahl' });
          const haken = zeile.createEl('input', { attr: { type: 'checkbox' } });
          haken.checked = gewaehlt.has(schluessel(g, a));
          haken.addEventListener('change', () => { if (haken.checked) gewaehlt.add(schluessel(g, a)); else gewaehlt.delete(schluessel(g, a)); zaehle(); });
          zeile.createSpan({ text: `${a.titel}${a.seiten ? ` (${k.seitenText(a.seiten)})` : ''}` });
        }
      }
      if (!liste.childElementCount) liste.createDiv({ cls: 'lf-leise', text: 'Kein Kapitel gefunden.' });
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
    const unten = new Setting(el.createDiv({ cls: 'lf-fuss' }));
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

const SCHRITT = 30;
export function notizAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const mitName = buecher.map((g) => ({ g, name: g.datei.basename, notizen: g.notizen }));
  const alle = mitName.flatMap((b) => b.notizen);
  const { filter } = plugin;
  const neu = (teil: Partial<n.Filter>) => { Object.assign(filter, teil); anzahl = SCHRITT; zeige(); };
  const karte = abschnittKarte(el, 'Lesenotizen', (rechts) => auswahl(rechts, 'Art', [['', 'Alle Arten'], ['offen', 'Offene Fragen'], ...n.ARTEN.map((a): [string, string] => [a, n.MEHRZAHL[a]])],
    filter.art, (v) => neu({ art: v as n.Auswahl })));
  const worte = n.alleStichworte(alle), kapitel = bibelkapitel(alle.map((e) => e.bibel));
  if (worte.length || kapitel.length) {
    const reihe = karte.createDiv({ cls: 'lf-kopf' });
    // Einen Filter, den es nicht mehr gibt, nicht unsichtbar weiterwirken lassen.
    if (!worte.some((x) => x.name === filter.stichwort)) filter.stichwort = '';
    if (!kapitel.some((x) => x.name === filter.bibel)) filter.bibel = '';
    if (worte.length) auswahl(reihe, 'Stichwort', [['', 'Alle Stichworte'], ...worte.map((x): [string, string] => [x.name, `${x.name.replace(/_/g, ' ')} (${x.anzahl})`])], filter.stichwort, (v) => neu({ stichwort: v }));
    if (kapitel.length) auswahl(reihe, 'Bibelstelle', [['', 'Alle Bibelstellen'], ...kapitel.map((x): [string, string] => [x.name, `${x.name} (${x.anzahl})`])], filter.bibel, (v) => neu({ bibel: v }));
  } else Object.assign(filter, { stichwort: '', bibel: '' });
  const suche = karte.createEl('input', { cls: 'lf-suche', attr: { type: 'search', placeholder: 'Suchen, auch „Röm 3“', 'aria-label': 'Notizen durchsuchen' } });
  suche.value = filter.suche;
  const stand = karte.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
  const weiter = karte.createDiv({ cls: 'lf-weitergeben' });
  const liste = karte.createDiv();
  let anzahl = SCHRITT;
  const zeige = () => {
    liste.empty();
    weiter.empty();
    const treffer = n.findeNotizen(mitName, filter);
    stand.setText(!alle.length ? 'Noch keine Lesenotizen. Du schreibst sie in einem Buch mit „Neue Notiz“.' : treffer.length === 1 ? '1 Notiz' : `${treffer.length} Notizen`);
    for (const { b, e } of treffer.slice(0, anzahl)) {
      const z = liste.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ cls: 'lf-leise', text: [b.name, e.seite ? k.ort(e.seite, b.g.buch.einheit) : '', e.offen ? 'offene Frage' : e.art].filter(Boolean).join(' · ') });
      if (e.voll) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang', text: e.voll });
      zeigeBilder(z, plugin, b.g.notiz!, e.bilder);
      const unten = [e.kapitel, ...e.bibel.filter((x) => !`${e.kapitel}\n${e.voll}`.includes(x.text)).map((x) => x.text), ...e.stichworte.map((x) => `#${x}`)].filter(Boolean).join(' · ');
      if (unten) z.createDiv({ cls: 'lf-leise', text: unten });
      z.addEventListener('click', () => void plugin.app.workspace.getLeaf('tab').openFile(b.g.notiz!, { eState: { line: e.zeile } }).catch(meldung));
    }
    if (treffer.length) knopf(weiter, 'Weitergeben', () => {
      const name = [filter.bibel, filter.stichwort.replace(/_/g, ' '), filter.suche].filter(Boolean).join(' ') || 'Meine Bücher';
      new Weitergeben(plugin, name, [...new Set(treffer.map((x) => x.b))].map((b) => ({ g: b.g, notizen: b.notizen.filter((e) => treffer.some((x) => x.e === e)) })), false).open();
    });
    if (treffer.length > anzahl) knopf(liste, 'Mehr anzeigen', () => { anzahl += SCHRITT; zeige(); });
  };
  suche.addEventListener('input', () => neu({ suche: suche.value }));
  zeige();
}

// ---------- Leseziele ----------

/** Startseite: je Ziel eine Zeile. Ändern und Serien gibt es in der Statistik. */
export function zielzeilen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], tut: () => void) {
  const heute = k.lokal(new Date()).datum;
  for (const ziel of plugin.planung.ziele) {
    const { ist } = r.zielstand(ziel, buecher, heute);
    const z = el.createEl('button', { cls: 'lf-zielzeile' });
    const text = z.createDiv();
    text.createEl('strong', { text: `${ziel.thema ? `${ziel.thema} ` : ''}${ziel.je === 'tag' ? 'heute' : 'diese Woche'} ${k.dauer(ist)}`.replace(/^./, (c) => c.toUpperCase()) });
    text.createSpan({ text: ` von ${k.dauer(ziel.minuten)}` });
    balken(z, Math.min(1, ist / ziel.minuten));
    z.addEventListener('click', tut);
  }
}

export function zielKarte(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const { ziele } = plugin.planung;
  const karte = abschnittKarte(el, 'Leseziele', (rechts) => knopf(rechts, 'Neues Ziel', () => new ZielSetzen(plugin, null).open()));
  if (!ziele.length) karte.createDiv({ cls: 'lf-leise', text: 'Zum Beispiel 30 Minuten am Tag oder 5 Stunden Theologie in der Woche.' });
  for (const ziel of ziele) {
    const s = r.zielstand(ziel, buecher, heute);
    const tag = ziel.je === 'tag';
    const box = karte.createDiv({ cls: 'lf-ziel' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    const name = `${ziel.thema || 'Alle Bücher'}: ${k.dauer(ziel.minuten)} ${tag ? 'am Tag' : 'in der Woche'}`;
    kopf.createSpan({ text: name });
    symbol(kopf, 'pencil', `Ziel ${name} ändern`, () => new ZielSetzen(plugin, ziel).open());
    balken(box, Math.min(1, s.ist / ziel.minuten));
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
    new Setting(el).setName('Thema').addDropdown((d) => d.addOptions({ '': 'Alle Bücher', ...Object.fromEntries(themen.map((x) => [x, x])) }).setValue(thema).onChange((v) => { thema = v; }));
    new Setting(el).setName('Zeitraum').addDropdown((d) => d.addOptions({ tag: 'Am Tag', woche: 'In der Woche' }).setValue(je).onChange((v) => { je = v as r.Ziel['je']; }));
    const zahl = (name: string, wert: string, setze: (v: string) => void) => new Setting(el).setName(name).addText((t) => {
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
    const unten = new Setting(el);
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void fertig(null).catch(meldung));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      const summe = Number(stunden || 0) * 60 + Number(minuten || 0);
      if (!Number.isInteger(summe) || Number(stunden) < 0 || Number(minuten) < 0 || summe < 1 || summe > (je === 'tag' ? 1440 : 10080)) return void new Notice('Die Zeit passt nicht.');
      void fertig({ thema, je, minuten: summe }).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

// ---------- Jahresrückblick ----------

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function jahresAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const jahre = r.jahre(buecher, k.lokal(new Date()).datum);
  const j = jahre.includes(plugin.jahr) ? plugin.jahr : jahre[0]!;
  auswahl(el.createDiv({ cls: 'lf-kopf' }), 'Jahr', jahre.map((x): [string, string] => [x, `Mein Lesejahr ${x}`]), j, (v) => { plugin.jahr = v; plugin.zeichne(); });
  const x = r.jahr(buecher, j);
  const kachel = kacheln(el);
  kachel('Bücher fertig', String(x.fertig.length));
  kachel('Lesezeit', k.dauer(x.minuten));
  kachel('Gelesene Seiten', x.seiten.toLocaleString('de-AT'));
  kachel('Lesetage', String(x.tage));
  kachel('Längste Serie', tageText(x.serie));
  kachel('Lesenotizen', String(x.notizen));
  if (!x.minuten && !x.fertig.length) { el.createDiv({ cls: 'lf-leise', text: 'In diesem Jahr ist noch nichts erfasst.' }); return; }

  const bester = x.monate.indexOf(Math.max(...x.monate));
  saeulen(abschnittKarte(el, 'Lesezeit je Monat'), x.monate.map((wert, i) => ({ name: MONATE[i]!, wert })), ['Jänner', 'Juni', 'Dezember'], k.dauer,
    x.minuten ? `Am meisten: ${MONATE[bester]}, ${k.dauer(x.monate[bester]!)}` : 'Keine Lesezeit erfasst');
  const zu = (g: Geladen) => () => plugin.merke({ buch: g.datei.path });
  if (x.fertig.length) {
    const karte = abschnittKarte(el, `Fertig gelesen (${x.fertig.length})`);
    for (const g of x.fertig) {
      const z = karte.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ text: g.datei.basename });
      z.createDiv({ cls: 'lf-leise', text: [k.datumKurz(g.fertig), g.autor, '★'.repeat(g.bewertung)].filter(Boolean).join(' · ') });
      if (g.fazit) z.createDiv({ cls: 'lf-fazit', text: g.fazit });
      z.addEventListener('click', zu(g));
    }
  }
  if (x.buecher.length) rang(abschnittKarte(el, 'Meistgelesene Bücher'), x.buecher.slice(0, 5).map((y) => ({ name: y.b.datei.basename, minuten: y.minuten, tut: zu(y.b) })));
  if (x.themen.length) rang(abschnittKarte(el, 'Themen'), x.themen);
  if (x.kapitel.length) rang(abschnittKarte(el, 'Intensivste Kapitel'), x.kapitel.map((y) => ({ name: `${y.titel} (${y.b.datei.basename})`, minuten: y.minuten, tut: zu(y.b) })));
}
