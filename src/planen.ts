// Bereich „Planen“: Wiederholen, Termine und Sammlungen.
import { Modal, Notice, setIcon } from 'obsidian';
import * as k from './kern.ts';
import * as l from './lernen.ts';
import { zeigeStellen, zumSpeichern } from './bibel.ts';
import { bibeltermin } from './bibelansicht.ts';
import { bibelauswahl } from './bibelauswahl.ts';
import { liesStellen, reihen, terminstand } from './bibellesen.ts';
import type { Geladen } from './typen.ts';
import type Lesefortschritt from './main.ts';
import { setzeTermin } from './leseplan.ts';
import { abschnittKarte, auswahl, balken, endeUnklar, kapitelSeiten, knopf, loeschknopf, meldung, prozent, symbol, SYMBOLE, titelbild, Zeile } from './bausteine.ts';
import { tr } from './sprache.ts';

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
  symbol(zeile, 'plus', tr`Lesezeit für ${name} nachtragen`, () => plugin.nachtragen(g, a.id, seite));
  if (!plugin.daten.uhr) symbol(zeile, 'play', tr`Lesezeit für ${name} starten`, () => void plugin.starte(g.datei, a.id, seite).catch(meldung));
  return zeile;
}

const kapitelStand = (g: Geladen, w: k.Wert) => [kapitelSeiten(g, w.abschnitt), w.stand === '/' && w.anteil && !endeUnklar(g, w.abschnitt) ? prozent(w.anteil) : k.STATUS[w.stand], w.minuten ? k.dauer(w.minuten) : ''].filter(Boolean).join(' · ');

function wiederholen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const alle = l.wiederholungen(buecher, heute);
  const faellig = alle.filter((x) => x.faellig <= heute), spaeter = alle.filter((x) => x.faellig > heute);
  const karte = abschnittKarte(el, faellig.length ? tr`Heute wiederholen (${faellig.length})` : tr('Heute wiederholen'));
  if (!alle.length) {
    karte.createDiv({ cls: 'lf-leise', text: tr`Tippe in einem Buch auf den Kreis vor einem Kapitel, bis „nochmal lesen“ erscheint. Das Kapitel kommt dann hier wieder, zuerst nach einem Tag, später nach ${l.ABSTAENDE.slice(1, -1).join(', ')} und ${l.ABSTAENDE.at(-1)} Tagen.` });
    return;
  }
  if (!faellig.length) karte.createDiv({ text: tr('Heute ist nichts fällig.') });
  const zeige = (wo: HTMLElement, x: (typeof alle)[number], wann: string) => {
    const begonnen = x.anteil ? tr`angefangen${endeUnklar(x.b, x.abschnitt) ? '' : `, ${prozent(x.anteil)}`}` : '';
    const z = kapitelZeile(wo, plugin, x.b, x.abschnitt, [wann, begonnen, x.mal ? (x.mal === 1 ? tr('1-mal gelesen') : tr`${x.mal}-mal gelesen`) : begonnen ? '' : tr('noch nicht ganz gelesen')].filter(Boolean).join(' · '));
    symbol(z, 'check', tr`${k.kapitelname(x.abschnitt)} nicht mehr wiederholen`, () => void plugin.wechsleStatus(x.b.datei, x.abschnitt, k.ohneWiederholen(x.b.buch, x.abschnitt)).catch(meldung));
  };
  const gruppen = (liste: typeof alle, wann: (x: (typeof alle)[number]) => string) =>
    jeBuch(karte, plugin, liste, (x) => x.b, () => '', (wo, eigene) => { for (const x of eigene) zeige(wo, x, wann(x)); });
  gruppen(faellig, (x) => {
    const n = l.tageBis(x.faellig, heute);
    return n ? tr`seit ${n === 1 ? tr('1 Tag') : tr`${n} Tagen`} fällig` : tr('heute fällig');
  });
  if (spaeter.length) karte.createDiv({ cls: 'lf-teil', text: tr('Demnächst') });
  gruppen(spaeter.slice(0, 5), (x) => tr`ab ${k.datumKurz(x.faellig)}`);
  if (spaeter.length > 5) karte.createDiv({ cls: 'lf-leise', text: tr`und ${spaeter.length - 5} weitere` });
}

/** Ist der Bereich „Bibel“ ausgeschaltet, bleiben die Bibelteile nur in der Notiz stehen. */
export const bibelteil = (plugin: Lesefortschritt, marke: string) => {
  const t = plugin.daten.bibel ? plugin.planung.termine.find((x) => l.gleicheMarke(x.marke, marke)) : undefined;
  return t?.bibel && reihen(t.bibel.text).length ? { ...t.bibel, datum: t.datum } : null;
};
const terminmarken = (plugin: Lesefortschritt, buecher: Geladen[]) => l.alleMarken(buecher, 'termin', plugin.planung.termine.map((x) => x.marke).filter((m) => bibelteil(plugin, m)));

function termine(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const karte = abschnittKarte(el, tr('Termine'), (rechts) => knopf(rechts, tr('Neuer Termin'), () => new Zuordnen(plugin, buecher, 'termin', '').open()));
  const { termine: daten } = plugin.planung;
  const eintraege = terminmarken(plugin, buecher).map((marke) => ({ marke, datum: daten.find((x) => l.gleicheMarke(x.marke, marke))?.datum ?? '' }))
    // Vergangene stehen unten, damit sie den nächsten nicht verdrängen.
    .sort((a, b) => Number(!!a.datum && a.datum < heute) - Number(!!b.datum && b.datum < heute) || (a.datum || '9').localeCompare(b.datum || '9'));
  if (!eintraege.length) karte.createDiv({ cls: 'lf-leise', text: tr('Für Prüfung, Predigt, Sitzung oder Lesekreis: Wähle Kapitel aus deinen Büchern oder Teile der Bibel und ein Datum. Du siehst dann, wie viel du am Tag lesen musst.') });
  for (const { marke, datum } of eintraege) {
    const box = karte.createDiv({ cls: 'lf-pruefung' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    kopf.createSpan({ text: l.markenName(marke) });
    symbol(kopf, 'pencil', tr`Termin ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'termin', marke).open());
    const p = l.plan(buecher, marke, datum || heute, heute);
    const { viele } = k.WORT[p.einheit], teil = bibelteil(plugin, marke), b = teil && terminstand(teil, plugin.bibel.lesungen, datum, heute);
    const bis = datum ? l.tageBis(heute, datum) : NaN;
    box.createDiv({ cls: 'lf-leise', text: !datum ? tr('Kein Datum gesetzt') : `${k.datumLang(datum)}, ${bis > 0 ? tr`noch ${k.tageText(bis)}` : bis === 0 ? tr('heute') : tr('vorbei')}` });
    if (p.seiten) balken(box, 1 - p.offen / p.seiten, tr`${l.markenName(marke)}: gelesen`);
    const rest = [p.offen ? tr`noch ${p.offen} von ${p.seiten} ${viele}` : '', p.ohneSeiten ? tr`${k.kapitelText(p.ohneSeiten)} ohne Angabe offen` : '',
      b?.offen ? tr`noch ${b.offen} von ${b.gesamt} ${tr('Bibelkapiteln')}` : ''].filter(Boolean).join(', ');
    box.createDiv({ cls: 'lf-leise', text: rest ? rest[0]!.toUpperCase() + rest.slice(1) : tr('Alles gelesen') });
    if (bis > 0 && p.heuteZiel) {
      box.createDiv({ cls: 'lf-weiter-titel', text: p.heute >= p.heuteZiel ? tr`Heute geschafft: ${p.heute} von ${p.heuteZiel}\u00a0${viele}`
        : tr`Heute: ${p.heute} von ${p.heuteZiel}\u00a0${viele}${p.minuten ? tr`, etwa ${k.dauer(p.minuten)}` : ''}` });
    }
    // Alle Kapitel, auch gelesene und auch nach dem Termin: Offene zuerst, ab dem sechsten je Buch eingeklappt.
    const zeilen = p.kapitel.map((x) => ({ ...x, w: x.b.werte.find((w) => w.abschnitt.id === x.abschnitt.id)! }));
    const fertig = (x: (typeof zeilen)[number]) => Number(x.abschnitt.status === 'x' || x.abschnitt.status === '>' || x.w.anteil >= 1);
    zeilen.sort((x, y) => fertig(x) - fertig(y));
    const zeige = (wo: HTMLElement, x: (typeof zeilen)[number]) =>
      kapitelZeile(wo, plugin, x.b, x.abschnitt, [x.abschnitt === p.naechstes?.abschnitt ? tr('als Nächstes') : '', kapitelStand(x.b, x.w)].filter(Boolean).join(' · '), x.w.stand);
    jeBuch(box, plugin, zeilen, (x) => x.b, (_, eigene) => tr`${eigene.filter(fertig).length} von ${eigene.length} Kapiteln gelesen`, (wo, eigene, g) => {
      for (const x of eigene.slice(0, 5)) zeige(wo, x);
      if (eigene.length <= 5) return;
      const merker = `${marke}\n${g.datei.path}`, rest = wo.createEl('details', { cls: 'lf-rest' });
      rest.open = plugin.offeneTermine.has(merker);
      rest.addEventListener('toggle', () => { if (rest.open) plugin.offeneTermine.add(merker); else plugin.offeneTermine.delete(merker); });
      rest.createEl('summary', { text: eigene.length === 6 ? tr('1 weiteres Kapitel') : tr`${eigene.length - 5} weitere Kapitel` });
      for (const x of eigene.slice(5)) zeige(rest, x);
    });
    if (b) bibeltermin(box, plugin, marke, teil.text, b, heute);
  }
}

function sammlungen(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const marken = l.alleMarken(buecher, 'sammlung');
  const marke = marken.find((m) => l.gleicheMarke(m, plugin.daten.lehrstueck)) ?? marken[0];
  const karte = abschnittKarte(el, tr('Sammlungen'), (rechts) => {
    if (marke) {
      auswahl(rechts, tr('Sammlung'), marken.map((m): [string, string] => [m, l.markenName(m)]), marke, (v) => plugin.merke({ lehrstueck: v }));
      symbol(rechts, 'pencil', tr`Sammlung ${l.markenName(marke)} ändern`, () => new Zuordnen(plugin, buecher, 'sammlung', marke).open());
    }
    knopf(rechts, tr('Neu'), () => new Zuordnen(plugin, buecher, 'sammlung', '').open());
  });
  if (!marke) {
    karte.createDiv({ cls: 'lf-leise', text: tr('Stell Kapitel zum selben Thema aus mehreren Büchern zusammen, zum Beispiel alles zur Rechtfertigung oder zur Zellteilung.') });
    return;
  }
  const werte = buecher.flatMap((g) => g.werte.filter((w) => l.hatMarke(w.abschnitt, marke)).map((w) => ({ g, w })));
  karte.createDiv({ cls: 'lf-leise', text: tr`${k.kapitelText(werte.length)}, ${k.dauer(werte.reduce((n, x) => n + x.w.minuten, 0))} gelesen` });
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
    this.titleEl.setText(termin ? (alt ? tr('Termin ändern') : tr('Neuer Termin')) : alt ? tr('Sammlung ändern') : tr('Neue Sammlung'));
    const vorhandene = termin ? terminmarken(plugin, buecher) : l.alleMarken(buecher, art);
    let name = alt ? l.markenName(alt) : '', laeuft = false;
    const alterTermin = termin ? plugin.planung.termine.find((x) => l.gleicheMarke(x.marke, alt)) : undefined;
    let datum = alterTermin?.datum ?? '';
    const bibel = { text: zeigeStellen(alterTermin?.bibel?.text ?? ''), ab: alterTermin?.bibel?.ab ?? k.lokal(new Date()).datum };
    const schluessel = (g: Geladen, a: k.Abschnitt) => `${g.datei.path}\n${a.id}`;
    const gewaehlt = new Set(buecher.flatMap((g) => g.buch.abschnitte.filter((a) => alt && l.hatMarke(a, alt)).map((a) => schluessel(g, a))));

    let namensfeld!: HTMLInputElement, suche!: HTMLInputElement, selbstGesucht = !!alt || termin;
    // Wer „Taufe“ eintippt, sieht gleich die Kapitel mit „Taufe“ im Titel.
    const neuerName = (v: string) => { name = v; if (!selbstGesucht) { suche.value = v; zeige(); } };
    new Zeile(el).setName(tr('Name')).addText((t) => {
      namensfeld = t.inputEl;
      t.setPlaceholder(termin ? tr('Prüfung, Predigt, Lesekreis …') : tr('Rechtfertigung')).setValue(name).onChange(neuerName);
    });
    if (termin) new Zeile(el).setName(tr('Datum')).addText((t) => { t.inputEl.type = 'date'; t.setValue(datum).onChange((v) => { datum = v; }); });
    // Vorschläge aus der Dogmatik nur, wenn auch Theologie im Regal steht.
    else if (!alt && buecher.some((g) => g.themen.some((x) => /theolog|dogmati/i.test(x)))) {
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const x of LEHRSTUECKE.map((y) => tr(y)).filter((y) => !vorhandene.some((v) => gleicherName(v, y)))) knopf(reihe, x, () => { namensfeld.value = x; neuerName(x); });
    }
    if (termin && plugin.daten.bibel) {
      const box = el.createEl('details', { cls: 'lf-buchwahl lf-terminbibel' }), kopf = box.createEl('summary');
      box.open = !!bibel.text;
      let feld!: HTMLInputElement;
      new Zeile(box).setName(tr('Was')).addText((t) => {
        feld = t.inputEl;
        t.setPlaceholder(tr('Mk; Röm 1–8 + Ps')).setValue(bibel.text).onChange((v) => { bibel.text = v; neueBibel(); });
      });
      const zeigeWahl = bibelauswahl(box, () => bibel.text, (text) => { feld.value = bibel.text = zeigeStellen(text); neueBibel(); });
      new Zeile(box).setName(tr('Gelesenes zählt ab')).addText((t) => { t.inputEl.type = 'date'; t.setValue(bibel.ab).onChange((v) => { bibel.ab = v; }); });
      box.createDiv({ cls: 'lf-leise', text: tr('Es zählt, was im Leseprotokoll der Bibel steht. Ohne Datum zählt auch alles Frühere.') });
      const neueBibel = (zaehlen = true) => {
        kopf.setText(bibel.text.trim() ? tr`Teile der Bibel: ${bibel.text.trim()}` : tr('Teile der Bibel'));
        zeigeWahl();
        if (zaehlen) zaehle();
      };
      neueBibel(false);
    }
    new Zeile(el).setName(tr('Suchen')).addText((t) => {
      suche = t.inputEl;
      t.setPlaceholder(tr('Kapitel, Buch oder Sammlung')).onChange(() => { selbstGesucht = true; zeige(); });
    });
    const liste = el.createDiv({ cls: 'lf-wahlliste' });
    const stand = el.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
    const zaehle = () => {
      const seiten = buecher.flatMap((g) => g.buch.abschnitte.filter((a) => a.seiten && !a.seiten.einheit && gewaehlt.has(schluessel(g, a)))).reduce((n, a) => n + k.seitenzahl(a.seiten), 0);
      for (const { alle, zeilen } of gruppen) alle.setText(zeilen.some((x) => !x.zeile.hidden && !gewaehlt.has(x.id)) ? tr('Alle') : tr('Keines'));
      const ausBibel = reihen(bibel.text).flat().length;
      stand.setText(tr`${k.kapitelText(gewaehlt.size)} gewählt${seiten ? `, ${k.mitWort(seiten)}` : ''}${ausBibel ? tr`, dazu ${ausBibel} aus der Bibel` : ''}`);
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
    const leer = liste.createDiv({ cls: 'lf-leise', text: tr('Kein Kapitel gefunden.') });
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
        const bibeltext = zumSpeichern(bibel.text.replace(/\|/g, ' ').trim());
        if (termin) await plugin.aenderePlan((t, erste) => setzeTermin(t, [alt, neu], erste && neu ? { marke: neu, datum, ...(bibeltext ? { bibel: { text: bibeltext, ab: k.istDatum(bibel.ab) ? bibel.ab : '' } } : {}) } : null), !!neu);
        else { plugin.daten.lehrstueck = neu; await plugin.sichere(); }
        this.close();
        plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, tr('Löschen'), () => void schreibe(''));
    unten.addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(() => {
      const neu = l.alsMarke(art, name, alt);
      if (!neu) return void new Notice(tr('Bitte einen Namen angeben.'));
      if (!(alt && l.gleicheMarke(neu, alt)) && vorhandene.some((v) => gleicherName(v, name))) return void new Notice(tr`„${l.markenName(neu)}“ gibt es schon.`);
      if (termin && !k.istDatum(datum)) return void new Notice(tr('Bitte ein Datum angeben.'));
      const unklar = bibel.text.split('+').flatMap((x) => liesStellen(x).unklar);
      if (unklar.length && plugin.daten.bibel) return void new Notice(tr`Nicht erkannt: ${unklar.join('; ')}`);
      if (!gewaehlt.size && !reihen(bibel.text).length) return void new Notice(tr('Bitte mindestens ein Kapitel wählen.'));
      void schreibe(neu);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
