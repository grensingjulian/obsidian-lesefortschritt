// Zeittafel der biblischen Bücher: je Gruppe eine Bahn, je Buch ein Balken.
import * as b from './bibellesen.ts';
import { buchName } from './bibel.ts';
import * as z from './bibelzeit.ts';
import type Lesefortschritt from './main.ts';
import { abschnittKarte, auswahl, knopf } from './bausteine.ts';
import { englisch, tr } from './sprache.ts';

/** Was in der Karte gewählt ist, gilt bis zum Neustart. */
export interface Zeitwahl { teil: 'at' | 'nt'; art: z.Zeitart; buch: number | null; links: Record<'at' | 'nt', number> }
/** So viele Gruppen aus GRUPPEN gehören zum Alten Testament. */
const GRUPPEN_AT = 4;
const ZEILE = 28;

/** `gelesen` sagt, wie viele Kapitel eines Buchs gelesen sind, `oeffne` zeigt es in der Bibelkarte. */
export function zeittafel(el: HTMLElement, plugin: Lesefortschritt, gelesen: (buch: number) => number, oeffne: (buch: number) => void) {
  const wahl = plugin.zeitwahl, at = wahl.teil === 'at', teil = at ? (plugin.daten.spaet ? z.AT_LANG : z.AT) : z.NT;
  const setze = (x: Partial<Zeitwahl>) => { Object.assign(wahl, x); plugin.zeichne(); };
  const karte = abschnittKarte(el, tr('Zeittafel'), (rechts) => auswahl(rechts, tr('Testament'), [['at', tr('Altes Testament')], ['nt', tr('Neues Testament')]], wahl.teil, (v) => setze({ teil: v as Zeitwahl['teil'], buch: null })));
  karte.addClass('lf-bibelfarben');
  auswahl(karte.createDiv({ cls: 'lf-kopf' }), tr('Zeit der Balken'), [['passend', tr('Handlung und Entstehung')], ['schrift', tr('Nur Entstehung')]], wahl.art, (v) => setze({ art: v as z.Zeitart }));

  const rahmen = karte.createDiv({ cls: 'lf-zeitrahmen' }), tafel = rahmen.createDiv({ cls: 'lf-zeittafel' });
  tafel.style.width = `${teil.achse.at(-1)![1] + 24}px`;
  // Wischen durch die Zeit soll nicht die Seitenleiste von Obsidian öffnen.
  for (const art of ['touchstart', 'touchmove']) rahmen.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  rahmen.addEventListener('scroll', () => { wahl.links[wahl.teil] = rahmen.scrollLeft; }, { passive: true });

  const px = (n: number) => `${Math.round(n * 10) / 10}px`;
  const jahre = tafel.createDiv({ cls: 'lf-zeitjahre lf-leise', attr: { 'aria-hidden': 'true' } });
  for (const [i, j] of teil.striche.entries()) {
    const text = `${Math.abs(j)}${!i || (j > 0 && teil.striche[i - 1]! < 0) ? (j < 0 ? tr(' v.\u00a0Chr.') : tr(' n.\u00a0Chr.')) : ''}`;
    jahre.createSpan({ text }).style.left = px(z.stelle(teil, j));
    tafel.createDiv({ cls: 'lf-zeitstrich', attr: { 'aria-hidden': 'true' } }).style.left = px(z.stelle(teil, j));
  }
  const epochen = tafel.createDiv({ cls: 'lf-zeitepochen' });
  for (const [name, von, bis] of teil.epochen) {
    const x = epochen.createDiv({ text: tr(name), attr: { title: `${tr(name)}: ${z.spanneText([von, bis])}` } });
    x.style.left = px(z.stelle(teil, von));
    x.style.width = px(z.stelle(teil, bis) - z.stelle(teil, von) - 2);
  }
  const bahn = (cls = '') => tafel.createDiv({ cls: `lf-zeitbahn ${cls}`.trim() });

  const zeile = karte.createDiv({ cls: 'lf-ablesung', attr: { role: 'status' } }), unten = karte.createDiv({ cls: 'lf-kopf lf-zeitknopf' });
  const knoepfe = new Map<number, HTMLElement>();
  for (const [i, g] of b.GRUPPEN.entries()) {
    if (i < GRUPPEN_AT !== at) continue;
    const buecher = g.buecher(), erzaehlt = wahl.art === 'passend' && g.erzaehlt, texte = buecher.map((x) => `${buchName(x)}${z.buchzeit(x).vage ? ' ?' : ''}`);
    const wovon = erzaehlt ? tr('wovon sie erzählen') : wahl.art === 'passend' && g.propheten ? tr('wann sie wirkten') : tr('wann sie entstanden');
    const kopf = bahn('lf-zeitkopf').createDiv();
    kopf.createSpan({ text: tr(g.name) });
    kopf.createSpan({ cls: 'lf-leise', text: wovon });
    const { balken, zeilen } = z.ordne(buecher.map((x) => z.spanne(x, erzaehlt)), texte, teil), feld = bahn();
    feld.style.height = px(zeilen * ZEILE);
    buecher.forEach((x, n) => {
      const y = balken[n]!, alle = b.kapitelVon(x).length, da = gelesen(x), stufe = !da ? 0 : da < alle ? 1 : 3;
      const k = feld.createEl('button', { cls: `lf-zeitbalken lf-schrift-${y.schrift}`, attr: { 'aria-label': beschreibung(x), 'aria-pressed': 'false' } });
      Object.assign(k.style, { left: px(y.links), width: px(y.breite), top: px(y.zeile * ZEILE) });
      k.createDiv({ cls: `lf-zeit-${stufe}` });
      k.createSpan({ text: texte[n]! });
      k.addEventListener('click', () => waehle(wahl.buch === x ? null : x));
      knoepfe.set(x, k);
    });
  }
  const ereignis = (name: string, j: number) => `${tr(name)} ${Math.abs(j)}${!at && j < 0 ? tr(' v.\u00a0Chr.') : ''}`;
  bahn('lf-zeitkopf').createDiv().createSpan({ text: tr('Ereignisse') });
  const { balken, zeilen } = z.ordne(teil.ereignisse.map(([, j]) => [j, j]), teil.ereignisse.map(([name, j]) => ereignis(name, j)), teil, 6.5), ereignisse = bahn('lf-zeitereignisse');
  ereignisse.style.height = px(zeilen * 22);
  teil.ereignisse.forEach(([name, j], i) => {
    const y = balken[i]!, x = ereignisse.createDiv({ cls: `lf-schrift-${y.schrift}` });
    Object.assign(x.style, { left: px(y.links), top: px(y.zeile * 22) });
    x.createSpan({ text: ereignis(name, j) });
  });

  function beschreibung(x: number): string {
    const y = z.buchzeit(x), alle = b.kapitelVon(x).length;
    const zeit = `${y.inhalt ? tr`erzählt: ${z.spanneText(y.inhalt)}, geschrieben` : b.GRUPPEN.some((g) => g.propheten && g.buecher().includes(x)) ? tr('gewirkt und geschrieben') : tr('geschrieben')}: ${z.spanneText(y.schrift)}`;
    return [`${buchName(x)}, ${zeit}${y.vage ? tr(' (unsicher).') : englisch() ? '.' : ''}`,
      y.wer ? tr`Nach der Überlieferung von ${tr(y.wer)}.` : tr('Der Verfasser ist nicht bekannt.'), y.dazu ? `${tr(y.dazu).replace(/^./, (x) => x.toUpperCase())}.` : '', alle === 1 ? tr`${gelesen(x)} von 1 Kapitel gelesen.` : tr`${gelesen(x)} von ${alle} Kapiteln gelesen.`].filter(Boolean).join(' ');
  }
  function waehle(buch: number | null) {
    wahl.buch = buch;
    for (const [x, k] of knoepfe) k.setAttribute('aria-pressed', String(x === buch));
    zeile.setText(buch === null ? tr('Wische durch die Zeit und tippe auf ein Buch.') : beschreibung(buch));
    unten.empty();
    if (buch !== null) knopf(unten, tr('In der Bibelkarte zeigen'), () => oeffne(buch));
  }
  waehle(wahl.buch !== null && knoepfe.has(wahl.buch) ? wahl.buch : null);
  const legende = karte.createDiv({ cls: 'lf-bibellegende lf-leise' });
  for (const [stufe, text] of [[0, tr('nicht gelesen')], [1, tr('teilweise')], [3, tr('ganz gelesen')]] as const) { const x = legende.createSpan(); x.createSpan({ cls: `lf-feld lf-zeit-${stufe}` }); x.createSpan({ text }); }
  karte.createDiv({ cls: 'lf-leise', text: tr`Traditionelle Datierung nach MacArthur Study Bible und ESV Global Study Bible, viele Jahre sind ungefähr. „?“ heißt: auch nach der Überlieferung unsicher.${at ? tr(' Vor dem Auszug ist die Zeit gestaucht.') : ''}` });
  rahmen.scrollLeft = wahl.links[wahl.teil];
}
