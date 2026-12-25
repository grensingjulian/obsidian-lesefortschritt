// Karten und Dialoge, die nicht zum Kern der Buchansicht gehören.
import { Modal, Notice, Setting } from 'obsidian';
import * as k from './kern.ts';
import * as l from './lernen.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './main.ts';
import { abschnittKarte, auswahl, balken, knopf, loeschknopf, meldung, prozent, symbol } from './bausteine.ts';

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

// ---------- Lernen ----------

export function lernAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  wiederholen(el, plugin, buecher);
  pruefungen(el, plugin, buecher);
  lehrstuecke(el, plugin, buecher);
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

const tageText = (n: number) => (n === 1 ? '1 Tag' : `${n} Tage`);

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
    symbol(z, 'check', `${x.abschnitt.titel} nicht mehr wiederholen`, () => void plugin.status(x.b.datei, x.abschnitt.id, 'x').catch(meldung));
  };
  for (const x of faellig) {
    const n = l.tageBis(x.faellig, heute);
    zeige(x, n ? `seit ${n === 1 ? '1 Tag' : `${n} Tagen`} fällig` : 'heute fällig');
  }
  if (spaeter.length) karte.createDiv({ cls: 'lf-teil', text: 'Demnächst' });
  for (const x of spaeter.slice(0, 5)) zeige(x, `ab ${k.datumKurz(x.faellig)}`);
  if (spaeter.length > 5) karte.createDiv({ cls: 'lf-leise', text: `und ${spaeter.length - 5} weitere` });
}

function pruefungen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const karte = abschnittKarte(el, 'Prüfungen', (rechts) => knopf(rechts, 'Prüfung planen', () => new Zuordnen(plugin, buecher, 'prüfung', '').open()));
  const { pruefungen: daten } = plugin.daten;
  const eintraege = l.alleMarken(buecher, 'prüfung').map((marke) => ({ marke, datum: daten.find((x) => l.gleicheMarke(x.marke, marke))?.datum ?? '' }))
    .sort((a, b) => (a.datum || '9').localeCompare(b.datum || '9'));
  if (!eintraege.length) karte.createDiv({ cls: 'lf-leise', text: 'Wähle Kapitel aus einem oder mehreren Büchern und ein Datum. Du siehst dann, wie viele Seiten du am Tag lesen musst.' });
  for (const { marke, datum } of eintraege) {
    const box = karte.createDiv({ cls: 'lf-pruefung' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    kopf.createSpan({ text: l.markenName(marke) });
    symbol(kopf, 'pencil', `Prüfung ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'prüfung', marke).open());
    const p = l.plan(buecher, marke, datum || heute, heute);
    const bis = datum ? l.tageBis(heute, datum) : NaN;
    box.createDiv({ cls: 'lf-leise', text: !datum ? 'Kein Datum gesetzt' : `${datumLang(datum)}, ${bis > 0 ? `noch ${tageText(bis)}` : bis === 0 ? 'heute' : 'vorbei'}` });
    if (p.seiten) balken(box, 1 - p.offen / p.seiten);
    const rest = [p.offen ? `noch ${p.offen} von ${p.seiten} Seiten` : '', p.ohneSeiten ? `${p.ohneSeiten} Kapitel ohne Seitenzahl offen` : ''].filter(Boolean).join(', ');
    box.createDiv({ cls: 'lf-leise', text: rest ? rest[0]!.toUpperCase() + rest.slice(1) : 'Alles gelesen' });
    if (bis > 0 && p.heuteZiel) {
      box.createDiv({ cls: 'lf-weiter-titel', text: p.heute >= p.heuteZiel ? `Heute geschafft: ${p.heute} von ${p.heuteZiel} Seiten`
        : `Heute: ${p.heute} von ${p.heuteZiel} Seiten${p.minuten ? `, insgesamt etwa ${k.dauer(p.minuten)}` : ''}` });
    }
    if (p.naechstes && !(bis < 0)) kapitelZeile(box, plugin, p.naechstes.b, p.naechstes.abschnitt, 'als Nächstes');
  }
}

function lehrstuecke(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const marken = l.alleMarken(buecher, 'lehrstück');
  const marke = marken.find((m) => l.gleicheMarke(m, plugin.daten.lehrstueck)) ?? marken[0];
  const karte = abschnittKarte(el, 'Lehrstücke', (rechts) => {
    if (marke) {
      auswahl(rechts, 'Lehrstück', marken.map((m): [string, string] => [m, l.markenName(m)]), marke, (v) => plugin.merke({ lehrstueck: v }));
      symbol(rechts, 'pencil', `Lehrstück ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'lehrstück', marke).open());
    }
    knopf(rechts, 'Neu', () => new Zuordnen(plugin, buecher, 'lehrstück', '').open());
  });
  if (!marke) {
    karte.createDiv({ cls: 'lf-leise', text: 'Verbinde Kapitel zum selben Thema über mehrere Bücher, zum Beispiel alles zur Rechtfertigung.' });
    return;
  }
  const werte = buecher.flatMap((g) => g.werte.filter((w) => l.hatMarke(w.abschnitt, marke)).map((w) => ({ g, w })));
  karte.createDiv({ cls: 'lf-leise', text: `${werte.length} Kapitel, ${k.dauer(werte.reduce((n, x) => n + x.w.minuten, 0))} gelesen` });
  for (const { g, w } of werte) {
    const a = w.abschnitt;
    kapitelZeile(karte, plugin, g, a, [a.seiten ? k.seitenText(a.seiten) : '', a.status === '/' && w.anteil ? prozent(w.anteil) : k.STATUS[a.status], w.minuten ? k.dauer(w.minuten) : ''].filter(Boolean).join(' · '));
  }
}

const LEHRSTUECKE = ['Schrift', 'Gotteslehre', 'Trinität', 'Schöpfung', 'Sünde', 'Christologie', 'Rechtfertigung', 'Heiligung', 'Kirche', 'Taufe', 'Abendmahl', 'Eschatologie'];

/** Kapitel aus allen Büchern einem Lehrstück oder einer Prüfung zuordnen. */
class Zuordnen extends Modal {
  private plugin: Lesefortschritt;
  private buecher: Geladen[];
  private art: l.Art;
  private alt: string;
  constructor(plugin: Lesefortschritt, buecher: Geladen[], art: l.Art, alt: string) { super(plugin.app); this.plugin = plugin; this.buecher = buecher; this.art = art; this.alt = alt; }

  override onOpen() {
    const { plugin, buecher, art, alt, contentEl: el } = this;
    const pruefung = art === 'prüfung';
    this.titleEl.setText(pruefung ? (alt ? 'Prüfung ändern' : 'Prüfung planen') : alt ? 'Lehrstück ändern' : 'Neues Lehrstück');
    const vorhandene = l.alleMarken(buecher, art);
    let name = alt ? l.markenName(alt) : '', laeuft = false;
    let datum = plugin.daten.pruefungen.find((x) => l.gleicheMarke(x.marke, alt))?.datum ?? '';
    const schluessel = (g: Geladen, a: k.Abschnitt) => `${g.datei.path}\n${a.id}`;
    const gewaehlt = new Set(buecher.flatMap((g) => g.buch.abschnitte.filter((a) => alt && l.hatMarke(a, alt)).map((a) => schluessel(g, a))));

    let namensfeld!: HTMLInputElement, suche!: HTMLInputElement, selbstGesucht = !!alt || pruefung;
    // Wer „Taufe“ eintippt, sieht gleich die Kapitel mit „Taufe“ im Titel.
    const neuerName = (v: string) => { name = v; if (!selbstGesucht) { suche.value = v; zeige(); } };
    new Setting(el).setName('Name').addText((t) => {
      namensfeld = t.inputEl;
      t.setPlaceholder(pruefung ? 'Dogmatik I' : 'Rechtfertigung').setValue(name).onChange(neuerName);
    });
    if (pruefung) new Setting(el).setName('Datum').addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    else if (!alt) {
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const x of LEHRSTUECKE.filter((y) => !vorhandene.some((v) => l.gleicheMarke(v, l.alsMarke(art, y))))) knopf(reihe, x, () => { namensfeld.value = x; neuerName(x); });
    }
    new Setting(el).setName('Suchen').addText((t) => {
      suche = t.inputEl;
      t.setPlaceholder('Kapitel, Buch oder Lehrstück').onChange(() => { selbstGesucht = true; zeige(); });
    });
    const liste = el.createDiv({ cls: 'lf-wahlliste' });
    const stand = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    const zaehle = () => {
      const seiten = buecher.flatMap((g) => g.buch.abschnitte.filter((a) => a.seiten && !a.seiten.prozent && gewaehlt.has(schluessel(g, a)))).reduce((n, a) => n + k.seitenzahl(a.seiten), 0);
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
          if (aendern.length) await plugin.app.vault.process(g.datei, (t) => aendern.reduce((s, x) => k.setzeMarken(s, x.id, x.neu), t));
        }
        if (pruefung) {
          plugin.daten.pruefungen = plugin.daten.pruefungen.filter((x) => !l.gleicheMarke(x.marke, alt) && !l.gleicheMarke(x.marke, neu));
          if (neu) plugin.daten.pruefungen.push({ marke: neu, datum });
        } else plugin.daten.lehrstueck = neu;
        await plugin.sichere();
        this.close();
        plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Setting(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void schreibe(''));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => {
      const neu = l.alsMarke(art, name);
      if (!neu) return void new Notice('Bitte einen Namen angeben.');
      if (!(alt && l.gleicheMarke(neu, alt)) && vorhandene.some((v) => l.gleicheMarke(v, neu))) return void new Notice(`„${l.markenName(neu)}“ gibt es schon.`);
      if (pruefung && !k.istDatum(datum)) return void new Notice('Bitte ein Datum angeben.');
      if (!gewaehlt.size) return void new Notice('Bitte mindestens ein Kapitel wählen.');
      void schreibe(neu);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
