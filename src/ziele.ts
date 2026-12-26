// Startblock auf der ersten Seite und Leseziele.
import { Modal, Notice, setIcon } from 'obsidian';
import * as k from './kern.ts';
import * as l from './lernen.ts';
import * as r from './rueckblick.ts';
import type { Geladen } from './typen.ts';
import { gleichesZiel, setzeZiel } from './leseplan.ts';
import { heuteInDerBibel } from './bibelansicht.ts';
import { terminstand } from './bibellesen.ts';
import { bibelteil } from './planen.ts';
import type Lesefortschritt from './main.ts';
import { abschnittKarte, balken, knopf, loeschknopf, meldung, symbol, Zeile } from './bausteine.ts';
import { tr } from './sprache.ts';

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
  if (folge.jetzt > 1) feld('flame', tr`${k.tageText(folge.jetzt)} in Folge`, folge.heute ? tr('heute gelesen') : tr('heute noch offen'), 'kalender');
  const bibel = heuteInDerBibel(plugin, heute);
  if (bibel) feld('book-marked', bibel.oben, bibel.unten, 'bibel');
  const naechster = plugin.planung.termine.filter((x) => x.datum >= heute).sort((x, y) => x.datum.localeCompare(y.datum))
    .map((x) => { const teil = bibelteil(plugin, x.marke); return { ...x, p: l.plan(buecher, x.marke, x.datum, heute), b: teil && terminstand(teil, plugin.bibel.lesungen, x.datum, heute) }; }).find(({ p, b }) => p.kapitel.length || b);
  if (naechster) {
    const { marke, datum, p, b } = naechster, bis = l.tageBis(heute, datum);
    feld('calendar', l.markenName(marke), [bis ? tr`noch ${k.tageText(bis)}` : tr('heute'), p.offen ? k.mitWort(p.offen, p.einheit) : '', b?.offen ? (b.offen === 1 ? tr('1\u00a0Bibelkapitel') : tr`${b.offen}\u00a0Bibelkapitel`) : ''].filter(Boolean).join(', '), 'planen');
  }
  for (const ziel of plugin.planung.ziele) {
    // Ausgefallene Tage zählen nur für die Reihe, die hier nicht steht.
    const { ist } = r.zielstand(ziel, buecher, heute, new Set());
    const wann = ziel.je === 'tag' ? tr('heute') : tr('diese Woche');
    const text = feld('target', tr`${k.dauer(ist)} von ${k.dauer(ziel.minuten)}`, ziel.thema ? `${ziel.thema} ${wann}` : wann, 'ziele');
    balken(text, Math.min(1, ist / ziel.minuten));
  }
}

export function zielKarte(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const { ziele } = plugin.planung;
  const karte = abschnittKarte(el, tr('Leseziele'), (rechts) => knopf(rechts, tr('Neues Ziel'), () => new ZielSetzen(plugin, null).open()));
  karte.id = 'lf-ziele';
  if (!ziele.length) karte.createDiv({ cls: 'lf-leise', text: tr('Zum Beispiel 30 Minuten am Tag oder 5 Stunden Theologie in der Woche.') });
  const frei = ziele.length ? r.freieTage(buecher.flatMap((b) => b.buch.sitzungen)) : undefined;
  for (const ziel of ziele) {
    const s = r.zielstand(ziel, buecher, heute, frei);
    const tag = ziel.je === 'tag';
    const box = karte.createDiv({ cls: 'lf-ziel' });
    const kopf = box.createDiv({ cls: 'lf-teil' });
    const name = `${ziel.thema || tr('Alle Bücher')}: ${k.dauer(ziel.minuten)} ${tag ? tr('am Tag') : tr('in der Woche')}`;
    kopf.createSpan({ text: name });
    symbol(kopf, 'pencil', tr`Ziel ${name} ändern`, () => new ZielSetzen(plugin, ziel).open());
    balken(box, Math.min(1, s.ist / ziel.minuten), name);
    const wann = tag ? tr('Heute') : tr('Diese Woche');
    box.createDiv({ text: s.fehlt ? tr`${wann} ${k.dauer(s.ist)}, es fehlen noch ${k.dauer(s.fehlt)}` : tr`${wann} ${k.dauer(s.ist)}, geschafft` });
    const mehr = [!tag && s.fehlt && s.tage > 1 ? tr`${k.dauer(Math.ceil(s.fehlt / s.tage))} am Tag bis Sonntag` : '', s.folge > 1 ? tr`${s.folge} ${tag ? tr('Tage') : tr('Wochen')} in Folge geschafft` : ''].filter(Boolean).join(' · ');
    if (mehr) box.createDiv({ cls: 'lf-leise', text: mehr });
  }
}

class ZielSetzen extends Modal {
  private plugin: Lesefortschritt;
  private alt: r.Ziel | null;
  constructor(plugin: Lesefortschritt, alt: r.Ziel | null) { super(plugin.app); this.plugin = plugin; this.alt = alt; }

  override onOpen() {
    const { plugin, alt, contentEl: el } = this;
    this.titleEl.setText(alt ? tr('Leseziel ändern') : tr('Neues Leseziel'));
    const themen = [...new Set([...plugin.themen, ...(alt?.thema ? [alt.thema] : [])])];
    let thema = alt?.thema ?? '', je: r.Ziel['je'] = alt?.je ?? 'tag';
    let stunden = alt ? String(Math.floor(alt.minuten / 60)) : '0', minuten = alt ? String(alt.minuten % 60) : '30';
    new Zeile(el).setName(tr('Thema')).addDropdown((d) => d.addOptions({ '': tr('Alle Bücher'), ...Object.fromEntries(themen.map((x) => [x, x])) }).setValue(thema).onChange((v) => { thema = v; }));
    new Zeile(el).setName(tr('Zeitraum')).addDropdown((d) => d.addOptions({ tag: tr('Am Tag'), woche: tr('In der Woche') }).setValue(je).onChange((v) => { je = v as r.Ziel['je']; }));
    const zahl = (name: string, wert: string, setze: (v: string) => void) => new Zeile(el).setName(name).addText((t) => {
      t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
      t.setValue(wert).onChange(setze);
    });
    zahl(tr('Stunden'), stunden, (v) => { stunden = v; });
    zahl(tr('Minuten'), minuten, (v) => { minuten = v; });
    const fertig = async (neu: r.Ziel | null) => {
      const weg = [alt, neu].flatMap((x) => x ?? []);
      await plugin.aenderePlan((t, erste) => setzeZiel(t, weg, erste ? neu : null), !!neu);
      this.close();
      plugin.zeichne();
    };
    const unten = new Zeile(el);
    if (alt) loeschknopf(unten.controlEl, tr('Löschen'), () => void fertig(null).catch(meldung));
    unten.addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(() => {
      const summe = Number(stunden || 0) * 60 + Number(minuten || 0);
      if (!Number.isInteger(summe) || Number(stunden) < 0 || Number(minuten) < 0 || summe < 1 || summe > (je === 'tag' ? 1440 : 10080)) return void new Notice(tr('Die Zeit passt nicht.'));
      const neu: r.Ziel = { thema, je, minuten: summe };
      if (!(alt && gleichesZiel(alt, neu)) && plugin.planung.ziele.some((x) => gleichesZiel(x, neu))) return void new Notice(tr`Ein Ziel für „${thema || tr('Alle Bücher')}“ ${je === 'tag' ? tr('am Tag') : tr('in der Woche')} gibt es schon. Ändere es mit dem Stift.`);
      void fertig(neu).catch(meldung);
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
