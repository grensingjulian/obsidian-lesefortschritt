// Bereich „Notizen“: alle Lesenotizen mit Suche und Filter.
import type { TFile } from 'obsidian';
import * as k from './kern.ts';
import * as n from './notizen.ts';
import { bibelkapitel } from './bibel.ts';
import type { Geladen } from './typen.ts';
import { istZitat, Weitergeben, zitatstelle } from './weitergeben.ts';
import type Lesefortschritt from './main.ts';
import { mitFundstelle } from './zitate.ts';
import { abschnittKarte, auswahl, bildknopf, knopf, kopiere, meldung, symbol } from './bausteine.ts';
import { tr } from './sprache.ts';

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
  if (istZitat(e)) symbol(reihe, 'copy', tr('Zitat mit Fundstelle kopieren'), () => kopiere(mitFundstelle(zitatstelle(g, e), plugin.daten.fundstelle), tr('Zitat mit Fundstelle kopiert.')));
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
  const arten: [string, string][] = [['', tr('Alle Arten')], ['offen', tr('Offene Fragen')], ...n.ARTEN.map((a): [string, string] => [a, tr(n.MEHRZAHL[a])])];
  const neu = (teil: Partial<n.Filter>) => { Object.assign(filter, teil); plugin.notizenGezeigt = NOTIZEN_SCHRITT; };
  const waehle = (teil: Partial<n.Filter>) => { neu(teil); plugin.zeichne(); };
  const karte = abschnittKarte(el, tr('Lesenotizen'), (rechts) => {
    if (alle.length || thema) {
      const aktiv = [thema, filter.art && arten.find(([a]) => a === filter.art)?.[1], filter.stichwort.replace(/_/g, ' '), filter.bibel].filter(Boolean).join(', ');
      bildknopf(rechts, 'sliders-horizontal', aktiv ? tr`Filter: ${aktiv}` : tr('Filter'), () => { plugin.notizfilterOffen = !plugin.notizfilterOffen; plugin.zeichne(); }, 'lf-filter')
        .setAttribute('aria-expanded', String(plugin.notizfilterOffen));
    }
    symbol(rechts, 'plus', tr('Neue Notiz'), () => void plugin.schreibeNotiz().catch(meldung));
  });
  if (!alle.length) {
    if (thema && plugin.notizfilterOffen) themenwahl?.(karte.createDiv({ cls: 'lf-kopf' }));
    karte.createDiv({ cls: 'lf-leise', text: thema ? tr`Noch keine Lesenotizen zu ${thema}.` : tr('Noch keine Lesenotizen. Halte beim Lesen Gedanken, Zitate und Fragen mit der Seite fest, dann findest du sie hier wieder.') });
    return;
  }
  if (plugin.notizfilterOffen) {
    const reihe = karte.createDiv({ cls: 'lf-kopf' });
    themenwahl?.(reihe);
    auswahl(reihe, tr('Art'), arten, filter.art, (v) => waehle({ art: v as n.Auswahl }));
    if (worte.length) auswahl(reihe, tr('Stichwort'), [['', tr('Alle Stichworte')], ...worte.map((x): [string, string] => [x.name, `${x.name.replace(/_/g, ' ')} (${x.anzahl})`])], filter.stichwort, (v) => waehle({ stichwort: v }));
    if (kapitel.length) auswahl(reihe, tr('Bibelstelle'), [['', tr('Alle Bibelstellen')], ...kapitel.map((x): [string, string] => [x.name, `${x.name} (${x.anzahl})`])], filter.bibel, (v) => waehle({ bibel: v }));
  }
  const suche = karte.createEl('input', { cls: 'lf-suche', attr: { type: 'search', placeholder: tr('Suchen, auch „Röm 3“'), 'aria-label': tr('Notizen durchsuchen') } });
  suche.value = filter.suche;
  const zeile = karte.createDiv({ cls: 'lf-trefferzeile' });
  const stand = zeile.createDiv({ cls: 'lf-leise', attr: { role: 'status' } });
  const weiter = zeile.createDiv();
  const liste = karte.createDiv();
  const zeige = () => {
    liste.empty();
    weiter.empty();
    const treffer = n.findeNotizen(mitName, filter);
    stand.setText(treffer.length === 1 ? tr('1 Notiz') : tr`${treffer.length} Notizen`);
    for (const { b, e } of treffer.slice(0, plugin.notizenGezeigt)) {
      const z = notizzeile(liste, plugin, b.g, e);
      z.createDiv({ cls: 'lf-leise', text: [b.name, e.seite ? k.ortFest(e.seite, b.g.buch.einheit) : '', e.offen ? tr('offene Frage') : tr(e.art)].filter(Boolean).join(' · ') });
      if (e.voll) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang', text: e.voll });
      if (e.eigenes) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang lf-leise', text: e.eigenes });
      zeigeBilder(z, plugin, b.g.notiz!, e.bilder);
      const unten = [k.kapitelwort(e.kapitel), ...e.bibel.filter((x) => !`${e.kapitel}\n${e.voll}\n${e.eigenes ?? ''}`.includes(x.text)).map((x) => x.text), ...e.stichworte.map((x) => `#${x}`)].filter(Boolean).join(' · ');
      if (unten) z.createDiv({ cls: 'lf-leise', text: unten });
      z.addEventListener('click', () => void plugin.app.workspace.getLeaf('tab').openFile(b.g.notiz!, { eState: { line: e.zeile } }).catch(meldung));
    }
    if (treffer.length) knopf(weiter, tr('Weitergeben'), () => {
      const name = [filter.bibel, filter.stichwort.replace(/_/g, ' '), filter.suche].filter(Boolean).join(' ') || tr('Meine Bücher');
      new Weitergeben(plugin, name, [...new Set(treffer.map((x) => x.b))].map((b) => ({ g: b.g, notizen: b.notizen.filter((e) => treffer.some((x) => x.e === e)) })), false).open();
    });
    if (treffer.length > plugin.notizenGezeigt) knopf(liste, tr('Mehr anzeigen'), () => { plugin.notizenGezeigt += NOTIZEN_SCHRITT; zeige(); }).classList.add('lf-breit');
  };
  suche.addEventListener('input', () => { neu({ suche: suche.value }); zeige(); });
  zeige();
}
