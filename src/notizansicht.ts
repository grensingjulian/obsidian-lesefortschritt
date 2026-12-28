// Bereich „Notizen“: alle Lesenotizen mit Suche und Filter.
import type { TFile } from 'obsidian';
import * as k from './kern.ts';
import * as n from './notizen.ts';
import { bibelkapitel } from './bibel.ts';
import { NOTIZEN, type Geladen } from './typen.ts';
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

/** Die ersten Notizen eines Buchs oder der Bibel, offene Fragen zuerst. Antippen öffnet die Notiz an dieser Stelle. */
export function notizliste(el: HTMLElement, plugin: Lesefortschritt, g: Geladen, hoechstens: number) {
  for (const e of [...g.notizen.filter((x) => x.offen), ...g.notizen.filter((x) => !x.offen)].slice(0, hoechstens)) {
    const z = notizzeile(el, plugin, g, e);
    z.createDiv({ cls: 'lf-leise', text: [fest(n.fundort(e, g.buch.einheit)) || (e.stelle === undefined ? tr('Ohne Seite') : tr('Ohne Stelle')), e.offen ? tr('offene Frage') : tr(e.art)].join(' · ') });
    if (e.text) z.createDiv({ cls: 'lf-notiz-text', text: e.text });
    zeigeBilder(z, plugin, g.notiz!, e.bilder);
    z.addEventListener('click', () => oeffneNotiz(plugin, g, e.zeile));
  }
}
export const oeffneNotiz = (plugin: Lesefortschritt, g: Geladen, zeile: number) => void plugin.app.workspace.getLeaf('tab').openFile(g.notiz!, { eState: { line: zeile } }).catch(meldung);
/** „S. 12“ und „Röm 3“ brechen nicht um. */
export const fest = (ort: string) => ort.replace(/ (?=\d)/g, '\u00a0');

/** Karte im Bereich „Bibel“. Der Rest steht unter „Notizen“. */
export function bibelnotizkarte(el: HTMLElement, plugin: Lesefortschritt) {
  const anzahl = plugin.bibelnotizen.reduce((x, g) => x + g.notizen.length, 0), zeigen = 5;
  const karte = abschnittKarte(el, tr`Bibelnotizen${anzahl ? ` (${anzahl})` : ''}`, (rechts) => knopf(rechts, tr('Neue Notiz'), () => plugin.schreibeBibelnotiz()));
  if (!anzahl) return void karte.createDiv({ cls: 'lf-leise', text: tr('Gedanken, Zitate, Fragen, Thesen und Definitionen zu einem Vers, einem Kapitel oder einem ganzen Buch. Sie stehen in einer eigenen Notiz „Bibelnotizen“.') });
  // Bei einer Sync-Kopie zeigt die Karte nur die erste Notiz mit Einträgen.
  const g = plugin.bibelnotizen.find((x) => x.notizen.length)!;
  notizliste(karte, plugin, g, zeigen);
  knopf(karte, anzahl > zeigen ? tr`Alle ${anzahl} ansehen` : tr('In „Notizen“ ansehen'), () => {
    Object.assign(plugin.filter, { suche: '', art: '', stichwort: '', bibel: '', quelle: 'bibel' });
    plugin.merke({ buch: NOTIZEN, thema: '' });
  });
}

export const NOTIZEN_SCHRITT = 30;
/** `themenwahl` ist da, sobald es Themen gibt, `thema` das gewählte. */
export function notizAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], thema: string, themenwahl: ((el: HTMLElement) => void) | null) {
  // Themen haben nur Bücher.
  const bibel = thema ? [] : plugin.bibelnotizen.filter((g) => g.notizen.length);
  const mitName = [...buecher, ...bibel].map((g) => ({ g, name: g.titel, notizen: g.notizen }));
  const alle = mitName.flatMap((b) => b.notizen);
  const { filter } = plugin;
  const worte = n.alleStichworte(alle), kapitel = bibelkapitel(alle.map((e) => e.bibel));
  // Einen Filter, den es nicht mehr gibt, nicht unsichtbar weiterwirken lassen.
  if (!worte.some((x) => x.name === filter.stichwort)) filter.stichwort = '';
  if (!kapitel.some((x) => x.name === filter.bibel)) filter.bibel = '';
  if (!bibel.length) filter.quelle = '';
  const quellen: [string, string][] = [['', tr('Bücher und Bibel')], ['buch', tr('Nur Bücher')], ['bibel', tr('Nur Bibel')]];
  const arten: [string, string][] = [['', tr('Alle Arten')], ['offen', tr('Offene Fragen')], ...n.ARTEN.map((a): [string, string] => [a, tr(n.MEHRZAHL[a])])];
  const neu = (teil: Partial<n.Filter>) => { Object.assign(filter, teil); plugin.notizenGezeigt = NOTIZEN_SCHRITT; };
  const waehle = (teil: Partial<n.Filter>) => { neu(teil); plugin.zeichne(); };
  const karte = abschnittKarte(el, tr('Lesenotizen'), (rechts) => {
    if (alle.length || thema) {
      const aktiv = [thema, filter.quelle && quellen.find(([x]) => x === filter.quelle)?.[1], filter.art && arten.find(([a]) => a === filter.art)?.[1], filter.stichwort.replace(/_/g, ' '), filter.bibel].filter(Boolean).join(', ');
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
    if (bibel.length) auswahl(reihe, tr('Woraus'), quellen, filter.quelle ?? '', (v) => waehle({ quelle: v as '' | 'buch' | 'bibel' }));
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
      z.createDiv({ cls: 'lf-leise', text: [b.name, fest(n.fundort(e, b.g.buch.einheit)), e.offen ? tr('offene Frage') : tr(e.art)].filter(Boolean).join(' · ') });
      if (e.voll) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang', text: e.voll });
      if (e.eigenes) z.createDiv({ cls: 'lf-notiz-text lf-notiz-lang lf-leise', text: e.eigenes });
      zeigeBilder(z, plugin, b.g.notiz!, e.bilder);
      const unten = [k.kapitelwort(e.kapitel), ...e.bibel.filter((x) => !`${e.kapitel}\n${e.voll}\n${e.eigenes ?? ''}`.includes(x.text)).map((x) => x.text), ...e.stichworte.map((x) => `#${x}`)].filter(Boolean).join(' · ');
      if (unten) z.createDiv({ cls: 'lf-leise', text: unten });
      z.addEventListener('click', () => oeffneNotiz(plugin, b.g, e.zeile));
    }
    if (treffer.length) knopf(weiter, tr('Weitergeben'), () => {
      const name = [filter.bibel, filter.stichwort.replace(/_/g, ' '), filter.suche].filter(Boolean).join(' ') || (filter.quelle === 'bibel' ? tr('Bibel') : tr('Meine Bücher'));
      new Weitergeben(plugin, name, [...new Set(treffer.map((x) => x.b))].map((b) => ({ g: b.g, notizen: b.notizen.filter((e) => treffer.some((x) => x.e === e)) })), false).open();
    });
    if (treffer.length > plugin.notizenGezeigt) knopf(liste, tr('Mehr anzeigen'), () => { plugin.notizenGezeigt += NOTIZEN_SCHRITT; zeige(); }).classList.add('lf-breit');
  };
  suche.addEventListener('input', () => { neu({ suche: suche.value }); zeige(); });
  zeige();
}
