// Dialog: Zusammenfassung, Zitate mit Fundstelle, Quellenangabe, BibTeX und Karteikarten kopieren, teilen oder speichern.
import { Modal, Notice } from 'obsidian';
import * as aus from './ausgabe.ts';
import { auswahl as waehle, knopf, kopiere, meldung, Zeile } from './bausteine.ts';
import { lokal } from './kern.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './typen.ts';
import * as n from './notizen.ts';
import { bibtex, fehlendes, zitation } from './quelle.ts';
import { fundstelle, literatur, zitatblatt, type Fundstelle, type Zitatstelle } from './zitate.ts';
import { tr } from './sprache.ts';

export const istZitat = (e: n.Eintrag) => e.art === 'Zitat' && !!e.voll;
export const zitatstelle = (g: Geladen, e: n.Eintrag): Zitatstelle => ({ text: e.voll, seite: e.seite, einheit: g.buch.einheit, quelle: g.quelle, ...(e.stelle === undefined ? {} : { bibel: n.fundort(e, '') }) });
const zahl = (x: number) => (!x ? '' : x === 1 ? tr('1 Zitat') : tr`${x} Zitate`);

export class Weitergeben extends Modal {
  private plugin: Lesefortschritt;
  private name: string;
  private auswahl: { g: Geladen; notizen: n.Eintrag[] }[];
  private zeiten: boolean;
  /** `name` steht im Dateinamen. `zeiten` gibt auch die Lesezeiten aus. */
  constructor(plugin: Lesefortschritt, name: string, auswahl: { g: Geladen; notizen: n.Eintrag[] }[], zeiten = true) { super(plugin.app); this.zeiten = zeiten; this.plugin = plugin; this.name = name; this.auswahl = auswahl; }

  override onOpen() {
    const { auswahl, contentEl: el } = this;
    this.titleEl.setText(tr('Weitergeben'));
    el.addClass('lf-weitergeben');
    const buecher = auswahl.map(({ g, notizen }): aus.Buchnotizen => ({ titel: g.titel, quelle: zitation(g.quelle), fazit: g.fazit, bewertung: g.bewertung, einheit: g.buch.einheit, notizen }));
    const alle = auswahl.flatMap((x) => x.notizen);

    if (alle.length || (auswahl.length === 1 && auswahl[0]!.g.fazit)) {
      el.createEl('h3', { text: tr('Zusammenfassung') });
      const da = n.ARTEN.filter((a) => alle.some((e) => e.art === a));
      const gewaehlt = new Set(da);
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const a of da) {
        const b = knopf(reihe, tr(n.MEHRZAHL[a]), () => {
          if (gewaehlt.has(a)) gewaehlt.delete(a); else gewaehlt.add(a);
          b.setAttribute('aria-pressed', String(gewaehlt.has(a)));
          vorschau.value = text();
        });
        b.setAttribute('aria-pressed', 'true');
      }
      const text = (bilder = false) => aus.zusammenfassung(buecher, [...gewaehlt], bilder);
      const vorschau = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '7', readonly: '', 'aria-label': tr('Zusammenfassung') } });
      vorschau.value = text();
      this.wege(el, tr('Zusammenfassung'), 'md', () => text(), () => text(true), tr('Als Notiz speichern'));
    }

    // Aus dem Katalog kommen Bücher ohne Notizen: Dort gelten die Zitate der angehakten Bücher.
    const ausKatalog = auswahl.length > 1 && this.zeiten;
    if (!ausKatalog) this.zitate(el)(auswahl);
    const werke = auswahl.filter(({ g }) => !this.plugin.bibelnotizen.includes(g));
    if (werke.length) this.quellen(el, werke.map(({ g }) => g), ausKatalog && auswahl.some(({ g }) => g.notizen.some(istZitat)));

    if (alle.length) {
      const k = aus.karten(buecher), ohne = aus.ohneErklaerung(buecher);
      el.createEl('h3', { text: tr`Karteikarten (${k.length})` });
      el.createEl('p', { cls: 'lf-leise', text: k.length ? tr`Für Anki, aus Definitionen und beantworteten Fragen. In Anki: „Importieren“ und die Datei wählen.${ohne ? tr` ${ohne === 1 ? tr('Eine Definition ohne Erklärung fehlt') : tr`${ohne} Definitionen ohne Erklärung fehlen`} hier.` : ''}`
        : tr('Karten entstehen aus Definitionen (Begriff, darunter die Erklärung) und aus abgehakten Fragen mit einer Antwort darunter.') });
      if (k.length) this.wege(el, tr('Karteikarten'), 'txt', () => aus.anki(k), () => aus.anki(k), tr('Karten speichern'), '', tr('Karten teilen'));
    }

    const anzahl = auswahl.reduce((x, { g }) => x + g.buch.sitzungen.length, 0);
    if (this.zeiten && anzahl) {
      const csv = () => aus.lesezeiten(auswahl.map(({ g }) => ({ titel: g.titel, autor: g.autor, themen: g.themen, buch: g.buch })));
      el.createEl('h3', { text: tr`Lesezeiten (${anzahl})` });
      el.createEl('p', { cls: 'lf-leise', text: tr`${auswahl.length === 1 ? tr('Als') : tr('Alle gezeigten Bücher als')} CSV-Tabelle, zum Beispiel für Excel, Numbers oder als Sicherung.` });
      this.wege(el, tr('Lesezeiten'), 'csv', csv, csv, tr('CSV speichern'), '', tr('CSV teilen'));
    }
  }

  /** Liste zum Anhaken mit „Alle“ und „Keine“. Zurück kommt die Funktion, die sie füllt. */
  private hakenliste<T>(el: HTMLElement, frage: string, name: string, gewaehlt: Set<T>, neu: () => void) {
    const box = el.createDiv({ cls: 'lf-haken', attr: { role: 'group', 'aria-label': name } });
    const kopf = box.createDiv({ cls: 'lf-quellen-kopf' });
    kopf.createSpan({ cls: 'lf-leise', text: frage });
    const liste = box.createDiv({ cls: 'lf-quellen' });
    let da: T[] = [];
    const alle = knopf(kopf, '', () => {
      const an = da.some((x) => !gewaehlt.has(x));
      for (const x of da) if (an) gewaehlt.add(x); else gewaehlt.delete(x);
      liste.querySelectorAll('input').forEach((h) => { h.checked = an; });
      zeige();
    });
    const zeige = () => { alle.setText(da.some((x) => !gewaehlt.has(x)) ? tr('Alle') : tr('Keine')); neu(); };
    return (eintraege: { x: T; oben: string; unten: string }[]) => {
      da = eintraege.map((e) => e.x);
      box.hidden = !da.length;
      liste.empty();
      for (const { x, oben, unten } of eintraege) {
        const zeile = liste.createEl('label');
        const h = zeile.createEl('input', { attr: { type: 'checkbox' } });
        h.checked = gewaehlt.has(x);
        h.addEventListener('change', () => { if (h.checked) gewaehlt.add(x); else gewaehlt.delete(x); zeige(); });
        const rechts = zeile.createDiv();
        rechts.createDiv({ cls: 'lf-haken-text', text: oben });
        if (unten) rechts.createDiv({ cls: 'lf-leise', text: unten });
      }
      zeige();
    };
  }

  /** Einzelne Zitate mit fertiger Fundstelle. Zu gefilterten Notizen sind sie schon angehakt. */
  private zitate(el: HTMLElement): (auswahl: { g: Geladen; notizen: n.Eintrag[] }[]) => void {
    const { daten } = this.plugin;
    const box = el.createDiv();
    box.createEl('h3', { text: tr('Zitate mit Fundstelle') });
    const gewaehlt = new Set<n.Eintrag>();
    let stellen: { e: n.Eintrag; z: Zitatstelle }[] = [];
    const gewaehlte = () => stellen.filter(({ e }) => gewaehlt.has(e)).map(({ z }) => z);
    const text = () => zitatblatt(gewaehlte(), daten.fundstelle, daten.literatur);
    const fuelle = this.hakenliste(box, tr('Welche Zitate brauchst du?'), tr('Zitate'), gewaehlt, () => zeige());
    const wahl = box.createDiv({ cls: 'lf-zitatwahl' });
    waehle(wahl, tr('Fundstelle'), [['voll', tr('Volle Angabe')], ['kurz', tr('Kurze Angabe')]], daten.fundstelle, (v) => { daten.fundstelle = v as Fundstelle; merke(); });
    const mit = wahl.createEl('label');
    const haken = mit.createEl('input', { attr: { type: 'checkbox' } });
    haken.checked = daten.literatur;
    haken.addEventListener('change', () => { daten.literatur = haken.checked; merke(); });
    mit.createSpan({ text: tr('Literatur darunter') });
    const beispiel = box.createEl('p', { cls: 'lf-quelle' });
    const knoepfe = box.createDiv();
    let kopieren!: HTMLButtonElement;
    new Zeile(knoepfe).addButton((b) => { kopieren = b.buttonEl; b.onClick(() => kopiere(text())); });
    this.wege(knoepfe, tr('Zitate'), 'md', text, text, tr('Zitate als Notiz speichern'), '', tr('Zitate teilen'));
    const zeige = () => {
      const da = gewaehlte(), eins = da[0] ?? stellen[0]?.z;
      kopieren.setText(da.length === 1 ? tr('Zitat kopieren') : da.length ? tr`${da.length} Zitate kopieren` : tr('Zitate kopieren'));
      beispiel.setText(eins ? tr`So steht es da: (${fundstelle(eins, daten.fundstelle)})` : '');
      knoepfe.querySelectorAll('button').forEach((b) => { b.disabled = !da.length; });
    };
    const merke = () => { zeige(); void this.plugin.sichere().catch(meldung); };
    return (auswahl) => {
      stellen = auswahl.flatMap(({ g, notizen }) => notizen.filter(istZitat).map((e) => ({ e, z: zitatstelle(g, e) })));
      if (!this.zeiten) for (const { e } of stellen) gewaehlt.add(e);
      box.hidden = !stellen.length;
      fuelle(stellen.map(({ e, z }) => ({ x: e, oben: e.voll, unten: [auswahl.length > 1 ? z.quelle.titel : '', n.fundort(e, z.einheit) || (e.stelle === undefined ? tr('Seite fehlt') : tr('Ohne Stelle'))].filter(Boolean).join(', ') })));
    };
  }

  /** Bei mehreren Büchern wählt man die zitierten aus. Zu gefilterten Notizen sind sie schon angehakt. */
  private quellen(el: HTMLElement, buecher: Geladen[], mitZitaten: boolean) {
    const eines = buecher.length === 1;
    const gewaehlt = new Set(eines || !this.zeiten ? buecher : []);
    const quellen = () => buecher.filter((g) => gewaehlt.has(g)).map((g) => g.quelle);
    el.createEl('h3', { text: eines ? tr('Quellenangabe') : tr('Quellenangaben') });
    const fuelle = eines ? null : this.hakenliste(el, tr('Welche Bücher zitierst du?'), tr('Bücher für die Quellenangaben'), gewaehlt, () => zeige());
    if (eines) el.createEl('p', { cls: 'lf-quelle', text: zitation(buecher[0]!.quelle) });
    const hinweis = el.createEl('p', { cls: 'lf-leise' });
    const knoepfe = el.createDiv();
    let kopieren!: HTMLButtonElement;
    new Zeile(knoepfe).addButton((b) => { kopieren = b.buttonEl; b.onClick(() => kopiere(literatur(quellen()))); });
    knoepfe.createEl('p', { cls: 'lf-leise', text: tr('BibTeX ist für Programme wie Zotero, Citavi oder LaTeX.') });
    const bib = () => bibtex(quellen());
    this.wege(knoepfe, tr('Literatur'), 'bib', bib, bib, tr('BibTeX speichern'), tr('BibTeX kopieren'), tr('BibTeX teilen'));
    const zitate = mitZitaten ? this.zitate(el) : null;
    const zeige = () => {
      const n = gewaehlt.size, luecke = [...gewaehlt].map((g) => fehlendes(g.quelle)).find(Boolean);
      kopieren.setText(n === 1 ? tr('Angabe kopieren') : n ? tr`${n} Angaben kopieren` : tr('Angaben kopieren'));
      hinweis.setText(luecke ? tr`${eines ? luecke : tr('Bei manchen gewählten Büchern fehlen Angaben')}. Trag sie im Buch unter „Bearbeiten“ ein oder such dort noch einmal nach ISBN oder DOI.` : '');
      hinweis.hidden = !hinweis.textContent;
      knoepfe.querySelectorAll('button').forEach((b) => { b.disabled = !n; });
      zitate?.(buecher.filter((g) => gewaehlt.has(g)).map((g) => ({ g, notizen: g.notizen })));
    };
    if (fuelle) {
      fuelle([...buecher].sort((a, b) => a.titel.localeCompare(b.titel, 'de'))
        .map((g) => ({ x: g, oben: g.titel, unten: [g.autor, fehlendes(g.quelle), mitZitaten ? zahl(g.notizen.filter(istZitat).length) : ''].filter(Boolean).join(' · ') })));
    } else zeige();
  }

  private wege(el: HTMLElement, art: string, endung: string, text: () => string, zumSpeichern: () => string, speichern: string, kopieren = tr('Kopieren'), teilen = tr('Teilen')) {
    const reihe = new Zeile(el);
    const name = `${this.name} – ${art}`;
    if (kopieren) reihe.addButton((b) => b.setButtonText(kopieren).onClick(() => kopiere(text())));
    if (typeof navigator.share === 'function') {
      reihe.addButton((b) => b.setButtonText(teilen).onClick(() => {
        const datei = new File([text()], `${name}.${endung}`, { type: 'text/plain' });
        const daten = endung !== 'md' && navigator.canShare?.({ files: [datei] }) ? { files: [datei] } : { text: text() };
        navigator.share(daten).catch((e) => { if (e?.name !== 'AbortError') meldung(e); });
      }));
    }
    reihe.addButton((b) => b.setButtonText(speichern).onClick(() => {
      this.plugin.speichereDatei(`${name} ${lokal(new Date()).datum}`, endung, zumSpeichern())
        .then((pfad) => new Notice(tr`Gespeichert: ${pfad}`)).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
