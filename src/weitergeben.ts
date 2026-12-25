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
    const quellen = auswahl.map(({ g }) => g.quelle);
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

    el.createEl('h3', { text: quellen.length === 1 ? 'Quellenangabe' : `Quellenangaben (${quellen.length})` });
    if (quellen.length === 1) el.createEl('p', { cls: 'lf-quelle', text: zitation(quellen[0]!) });
    if (quellen.some((q) => !q.verlag && !q.jahr)) el.createEl('p', { cls: 'lf-leise', text: `${quellen.length === 1 ? 'Verlag und Jahr fehlen' : 'Bei manchen Büchern fehlen Verlag und Jahr'}. Trag sie unter „Bearbeiten“ ein oder such dort noch einmal nach der ISBN.` });
    const reihe = new Setting(el);
    reihe.addButton((b) => b.setButtonText(quellen.length === 1 ? 'Angabe kopieren' : 'Angaben kopieren').onClick(() => this.kopiere(quellen.map(zitation).sort((a, b) => a.localeCompare(b, 'de')).join('\n'))));
    this.wege(el, 'Literatur', 'bib', () => bibtex(quellen), () => bibtex(quellen), 'BibTeX speichern', 'BibTeX kopieren', 'BibTeX teilen');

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
      el.createEl('p', { cls: 'lf-leise', text: 'Als CSV-Tabelle, zum Beispiel für Excel, Numbers oder als Sicherung.' });
      this.wege(el, 'Lesezeiten', 'csv', csv, csv, 'CSV speichern', '', 'CSV teilen');
    }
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
