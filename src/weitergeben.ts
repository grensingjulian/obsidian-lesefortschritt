// Dialog: Zusammenfassung, Quellenangabe, BibTeX und Karteikarten kopieren, teilen oder speichern.
import { Modal, Notice, Setting } from 'obsidian';
import * as aus from './ausgabe.ts';
import { knopf, meldung } from './bausteine.ts';
import { lokal } from './kern.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './main.ts';
import * as n from './notizen.ts';
import { bibtex, zitation } from './quelle.ts';

export class Weitergeben extends Modal {
  private plugin: Lesefortschritt;
  private name: string;
  private auswahl: { g: Geladen; notizen: n.Eintrag[] }[];
  private zeiten: boolean;
  /** `name` steht im Dateinamen. `zeiten` gibt auch die Lesezeiten aus. */
  constructor(plugin: Lesefortschritt, name: string, auswahl: { g: Geladen; notizen: n.Eintrag[] }[], zeiten = true) { super(plugin.app); this.zeiten = zeiten; this.plugin = plugin; this.name = name; this.auswahl = auswahl; }

  override onOpen() {
    const { auswahl, contentEl: el } = this;
    this.titleEl.setText('Weitergeben');
    el.addClass('lf-weitergeben');
    const buecher = auswahl.map(({ g, notizen }): aus.Buchnotizen => ({ titel: g.datei.basename, quelle: zitation(g.quelle), fazit: g.fazit, bewertung: g.bewertung, einheit: g.buch.einheit, notizen }));
    const alle = auswahl.flatMap((x) => x.notizen);

    if (alle.length || (auswahl.length === 1 && auswahl[0]!.g.fazit)) {
      el.createEl('h3', { text: 'Zusammenfassung' });
      const da = n.ARTEN.filter((a) => alle.some((e) => e.art === a));
      const gewaehlt = new Set(da);
      const reihe = el.createDiv({ cls: 'lf-themen' });
      for (const a of da) {
        const b = knopf(reihe, n.MEHRZAHL[a], () => {
          if (gewaehlt.has(a)) gewaehlt.delete(a); else gewaehlt.add(a);
          b.setAttribute('aria-pressed', String(gewaehlt.has(a)));
          vorschau.value = text();
        });
        b.setAttribute('aria-pressed', 'true');
      }
      const text = (bilder = false) => aus.zusammenfassung(buecher, [...gewaehlt], bilder);
      const vorschau = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '7', readonly: '', 'aria-label': 'Zusammenfassung' } });
      vorschau.value = text();
      this.wege(el, 'Zusammenfassung', 'md', () => text(), () => text(true), 'Als Notiz speichern');
    }

    if (auswahl.length) this.quellen(el, auswahl.map(({ g }) => g));

    if (alle.length) {
      const k = aus.karten(buecher);
      el.createEl('h3', { text: `Karteikarten (${k.length})` });
      el.createEl('p', { cls: 'lf-leise', text: k.length ? 'Für Anki, aus Definitionen und beantworteten Fragen. In Anki: „Importieren“ und die Datei wählen.'
        : 'Karten entstehen aus Definitionen (Begriff, darunter die Erklärung) und aus abgehakten Fragen mit einer Antwort darunter.' });
      if (k.length) this.wege(el, 'Karteikarten', 'txt', () => aus.anki(k), () => aus.anki(k), 'Karten speichern', '', 'Karten teilen');
    }

    const anzahl = auswahl.reduce((x, { g }) => x + g.buch.sitzungen.length, 0);
    if (this.zeiten && anzahl) {
      const csv = () => aus.lesezeiten(auswahl.map(({ g }) => ({ titel: g.datei.basename, autor: g.autor, themen: g.themen, buch: g.buch })));
      el.createEl('h3', { text: `Lesezeiten (${anzahl})` });
      el.createEl('p', { cls: 'lf-leise', text: `${auswahl.length === 1 ? 'Als' : 'Alle gezeigten Bücher als'} CSV-Tabelle, zum Beispiel für Excel, Numbers oder als Sicherung.` });
      this.wege(el, 'Lesezeiten', 'csv', csv, csv, 'CSV speichern', '', 'CSV teilen');
    }
  }

  /** Bei mehreren Büchern wählt man die zitierten aus. Zu gefilterten Notizen sind sie schon angehakt. */
  private quellen(el: HTMLElement, buecher: Geladen[]) {
    const eines = buecher.length === 1;
    const fehlt = (g: Geladen) => !g.quelle.verlag && !g.quelle.jahr;
    const gewaehlt = new Set(eines || !this.zeiten ? buecher : []);
    const quellen = () => buecher.filter((g) => gewaehlt.has(g)).map((g) => g.quelle);
    el.createEl('h3', { text: eines ? 'Quellenangabe' : 'Quellenangaben' });
    const haken: [HTMLInputElement, Geladen][] = [];
    const alle = eines ? null : knopf(el.createDiv({ cls: 'lf-quellen-kopf' }), '', () => {
      const an = gewaehlt.size < buecher.length;
      for (const [h, g] of haken) { h.checked = an; if (an) gewaehlt.add(g); else gewaehlt.delete(g); }
      zeige();
    });
    if (eines) el.createEl('p', { cls: 'lf-quelle', text: zitation(buecher[0]!.quelle) });
    else {
      alle!.parentElement!.prepend(createSpan({ cls: 'lf-leise', text: 'Welche Bücher zitierst du?' }));
      const liste = el.createDiv({ cls: 'lf-quellen', attr: { role: 'group', 'aria-label': 'Bücher für die Quellenangaben' } });
      for (const g of [...buecher].sort((a, b) => a.datei.basename.localeCompare(b.datei.basename, 'de'))) {
        const zeile = liste.createEl('label');
        const h = zeile.createEl('input', { attr: { type: 'checkbox' } });
        h.checked = gewaehlt.has(g);
        h.addEventListener('change', () => { if (h.checked) gewaehlt.add(g); else gewaehlt.delete(g); zeige(); });
        haken.push([h, g]);
        const rechts = zeile.createDiv();
        rechts.createDiv({ text: g.datei.basename });
        const klein = [g.autor, fehlt(g) ? 'Verlag und Jahr fehlen' : ''].filter(Boolean).join(' · ');
        if (klein) rechts.createDiv({ cls: 'lf-leise', text: klein });
      }
    }
    const hinweis = el.createEl('p', { cls: 'lf-leise' });
    const knoepfe = el.createDiv();
    let kopieren!: HTMLButtonElement;
    new Setting(knoepfe).addButton((b) => { kopieren = b.buttonEl; b.onClick(() => this.kopiere(quellen().map(zitation).sort((a, b) => a.localeCompare(b, 'de')).join('\n'))); });
    knoepfe.createEl('p', { cls: 'lf-leise', text: 'BibTeX ist für Programme wie Zotero, Citavi oder LaTeX.' });
    const bib = () => bibtex(quellen());
    this.wege(knoepfe, 'Literatur', 'bib', bib, bib, 'BibTeX speichern', 'BibTeX kopieren', 'BibTeX teilen');
    const zeige = () => {
      const n = gewaehlt.size;
      kopieren.setText(n === 1 ? 'Angabe kopieren' : n ? `${n} Angaben kopieren` : 'Angaben kopieren');
      alle?.setText(n < buecher.length ? 'Alle' : 'Keine');
      hinweis.setText([...gewaehlt].some(fehlt) ? `${eines ? 'Verlag und Jahr fehlen' : 'Bei manchen gewählten Büchern fehlen Verlag und Jahr'}. Trag sie im Buch unter „Bearbeiten“ ein oder such dort noch einmal nach der ISBN.` : '');
      hinweis.hidden = !hinweis.textContent;
      knoepfe.querySelectorAll('button').forEach((b) => { b.disabled = !n; });
    };
    zeige();
  }

  private kopiere(text: string) { void navigator.clipboard.writeText(text).then(() => new Notice('Kopiert.')).catch(meldung); }

  private wege(el: HTMLElement, art: string, endung: string, text: () => string, zumSpeichern: () => string, speichern: string, kopieren = 'Kopieren', teilen = 'Teilen') {
    const reihe = new Setting(el);
    const name = `${this.name} – ${art}`;
    if (kopieren) reihe.addButton((b) => b.setButtonText(kopieren).onClick(() => this.kopiere(text())));
    if (typeof navigator.share === 'function') {
      reihe.addButton((b) => b.setButtonText(teilen).onClick(() => {
        const datei = new File([text()], `${name}.${endung}`, { type: 'text/plain' });
        const daten = endung !== 'md' && navigator.canShare?.({ files: [datei] }) ? { files: [datei] } : { text: text() };
        navigator.share(daten).catch((e) => { if (e?.name !== 'AbortError') meldung(e); });
      }));
    }
    reihe.addButton((b) => b.setButtonText(speichern).onClick(() => {
      this.plugin.speichereDatei(`${name} ${lokal(new Date()).datum}`, endung, zumSpeichern())
        .then((pfad) => new Notice(`Gespeichert: ${pfad}`)).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
