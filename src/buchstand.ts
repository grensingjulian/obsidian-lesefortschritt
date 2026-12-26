// Lesestatus, Bewertung und Fazit eines Buchs.
import { Modal } from 'obsidian';
import * as k from './kern.ts';
import type { Geladen } from './typen.ts';
import type Lesefortschritt from './main.ts';
import { abschnittKarte, auswahl, knopf, meldung, Zeile } from './bausteine.ts';
import { tr } from './sprache.ts';

/** Lesestatus, Bewertung und Fazit auf der Buchseite. */
export function standKarte(el: HTMLElement, plugin: Lesefortschritt, g: Geladen) {
  const karte = abschnittKarte(el, tr('Lesestatus'), (rechts) =>
    auswahl(rechts, tr('Lesestatus'), [['', g.standVonHand ? tr('Automatisch') : tr`Automatisch: ${tr(g.stand)}`], ...k.STAENDE.map((x): [string, string] => [x, tr(x)])],
      g.standVonHand ? g.stand : '', (v) => void plugin.setzeStand(g.datei, v as '' | k.Stand).catch(meldung)));
  if (g.fertig) karte.createDiv({ text: tr`Fertig am ${k.datumLang(g.fertig)}` });
  if (g.bewertung) sterne(karte, g.bewertung);
  if (g.fazit) karte.createDiv({ cls: 'lf-fazit', text: g.fazit });
  const reihe = karte.createDiv({ cls: 'lf-kopf' });
  knopf(reihe, g.bewertung || g.fazit ? tr('Bewertung ändern') : tr('Bewerten'), () => new Bewerten(plugin, g).open());
  // Ist alles gelesen, steht der Knopf schon oben auf der Buchseite.
  if ((g.stand === 'Fertig' || g.stand === 'Abgebrochen') && k.weiterlesen(g.buch)) knopf(reihe, tr('Noch einmal lesen'), () => new NochmalLesen(plugin, g).open());
  g.frueher.forEach((x, i) => {
    const box = karte.createDiv({ cls: 'lf-durchgang' });
    box.createDiv({ text: tr`${i + 1}. Durchgang: ${x.fertig ? tr`fertig am ${k.datumLang(x.fertig)}` : x.ganz ? tr('fertig gelesen') : tr('nicht fertig gelesen')}` });
    if (x.bewertung) sterne(box, x.bewertung);
    if (x.fazit) box.createDiv({ cls: 'lf-fazit', text: x.fazit });
  });
}
const sterne = (el: HTMLElement, n: number) => el.createDiv({ cls: 'lf-sterne', text: '★'.repeat(n) + '☆'.repeat(5 - n), attr: { role: 'img', 'aria-label': tr`${n} von 5 Sternen` } });

export class NochmalLesen extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(plugin: Lesefortschritt, g: Geladen) { super(plugin.app); this.plugin = plugin; this.g = g; }
  override onOpen() {
    const { contentEl: el, g } = this;
    this.titleEl.setText(tr('Noch einmal lesen'));
    el.createEl('p', { text: tr`„${g.titel}“ beginnt von vorne, der Fortschritt steht wieder bei 0 %.` });
    el.createEl('p', { cls: 'lf-leise', text: tr('Lesezeiten, Fertig-Datum, Bewertung und Fazit von bisher bleiben in der Buchnotiz und zählen in der Statistik weiter mit. Kapitel mit „nochmal lesen“ bleiben auch unter „Heute wiederholen“.') });
    new Zeile(el).addButton((b) => b.setButtonText(tr('Von vorne beginnen')).setCta().onClick(() => { this.close(); void this.plugin.beginneNeu(g).catch(meldung); }));
  }
  override onClose() { this.contentEl.empty(); }
}

class Bewerten extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(plugin: Lesefortschritt, g: Geladen) { super(plugin.app); this.plugin = plugin; this.g = g; }

  override onOpen() {
    const { g, contentEl: el } = this;
    this.titleEl.setText(tr('Buch bewerten'));
    let { bewertung, fertig } = g;
    const reihe = el.createDiv({ cls: 'lf-sternwahl', attr: { role: 'group', 'aria-label': tr('Sterne') } });
    const wahl = [1, 2, 3, 4, 5].map((n) => {
      const b = reihe.createEl('button', { attr: { 'aria-label': n === 1 ? tr('1 Stern') : tr`${n} Sterne` } });
      // Noch einmal auf denselben Stern nimmt die Bewertung zurück.
      b.addEventListener('click', () => { bewertung = bewertung === n ? 0 : n; zeige(); });
      return b;
    });
    const zeige = () => wahl.forEach((b, i) => { b.setText(i < bewertung ? '★' : '☆'); b.setAttribute('aria-pressed', String(i < bewertung)); });
    zeige();
    if (g.stand === 'Fertig') {
      new Zeile(el).setName(tr('Fertig am')).addText((t) => { t.inputEl.type = 'date'; t.setValue(fertig).onChange((v) => { fertig = v; }); });
    }
    const fazit = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '4', 'aria-label': tr('Fazit'), placeholder: tr('Dein Fazit in ein, zwei Sätzen') } });
    fazit.value = g.fazit;
    new Zeile(el).addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(() => {
      this.plugin.app.fileManager.processFrontMatter(g.datei, (f) => {
        k.setzeErgebnis(f, g, { bewertung, fazit: fazit.value });
        if (g.stand === 'Fertig' && k.istDatum(fertig)) f.fertig = fertig;
      }).then(() => this.close()).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
