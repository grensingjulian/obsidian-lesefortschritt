// Zeittafel der biblischen Bücher: je Gruppe eine Bahn, je Buch ein Balken.
import * as b from './bibellesen.ts';
import { buchKurz, buchName } from './bibel.ts';
import * as z from './bibelzeit.ts';
import type Lesefortschritt from './main.ts';
import { abschnittKarte, auswahl, knopf } from './bausteine.ts';

/** Was in der Karte gewählt ist, gilt bis zum Neustart. */
export interface Zeitwahl { teil: 'at' | 'nt'; art: z.Zeitart; buch: number | null; links: Record<'at' | 'nt', number> }
/** So viele Gruppen aus GRUPPEN gehören zum Alten Testament. */
const GRUPPEN_AT = 4;
const ZEILE = 28;

/** `gelesen` sagt, wie viele Kapitel eines Buchs gelesen sind, `oeffne` zeigt es in der Bibelkarte. */
export function zeittafel(el: HTMLElement, plugin: Lesefortschritt, gelesen: (buch: number) => number, oeffne: (buch: number) => void) {
  const wahl = plugin.zeitwahl, at = wahl.teil === 'at', teil = at ? (plugin.daten.spaet ? z.AT_LANG : z.AT) : z.NT;
  const setze = (x: Partial<Zeitwahl>) => { Object.assign(wahl, x); plugin.zeichne(); };
  const karte = abschnittKarte(el, 'Zeittafel', (rechts) => auswahl(rechts, 'Testament', [['at', 'Altes Testament'], ['nt', 'Neues Testament']], wahl.teil, (v) => setze({ teil: v as Zeitwahl['teil'], buch: null })));
  karte.addClass('lf-bibelfarben');
  auswahl(karte.createDiv({ cls: 'lf-kopf' }), 'Zeit der Balken', [['passend', 'Handlung und Entstehung'], ['schrift', 'Nur Entstehung']], wahl.art, (v) => setze({ art: v as z.Zeitart }));

  const rahmen = karte.createDiv({ cls: 'lf-zeitrahmen' }), tafel = rahmen.createDiv({ cls: 'lf-zeittafel' });
  tafel.style.width = `${teil.achse.at(-1)![1] + 24}px`;
  // Wischen durch die Zeit soll nicht die Seitenleiste von Obsidian öffnen.
  for (const art of ['touchstart', 'touchmove']) rahmen.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  rahmen.addEventListener('scroll', () => { wahl.links[wahl.teil] = rahmen.scrollLeft; }, { passive: true });

  const px = (n: number) => `${Math.round(n * 10) / 10}px`;
  const jahre = tafel.createDiv({ cls: 'lf-zeitjahre lf-leise', attr: { 'aria-hidden': 'true' } });
  for (const [i, j] of teil.striche.entries()) {
    const text = `${Math.abs(j)}${!i || (j > 0 && teil.striche[i - 1]! < 0) ? (j < 0 ? ' v.\u00a0Chr.' : ' n.\u00a0Chr.') : ''}`;
    jahre.createSpan({ text }).style.left = px(z.stelle(teil, j));
    tafel.createDiv({ cls: 'lf-zeitstrich', attr: { 'aria-hidden': 'true' } }).style.left = px(z.stelle(teil, j));
  }
  const epochen = tafel.createDiv({ cls: 'lf-zeitepochen' });
  for (const [name, von, bis] of teil.epochen) {
    const x = epochen.createDiv({ text: name, attr: { title: `${name}: ${z.spanneText([von, bis])}` } });
    x.style.left = px(z.stelle(teil, von));
    x.style.width = px(z.stelle(teil, bis) - z.stelle(teil, von) - 2);
  }
  const bahn = (cls = '') => tafel.createDiv({ cls: `lf-zeitbahn ${cls}`.trim() });

  const zeile = karte.createDiv({ cls: 'lf-ablesung', attr: { role: 'status' } }), unten = karte.createDiv({ cls: 'lf-kopf lf-zeitknopf' });
  const knoepfe = new Map<number, HTMLElement>();
  for (const [i, g] of b.GRUPPEN.entries()) {
    if (i < GRUPPEN_AT !== at) continue;
    const buecher = g.buecher(), erzaehlt = wahl.art === 'passend' && g.erzaehlt, texte = buecher.map((x) => `${buchKurz(x)}${z.buchzeit(x).vage ? ' ?' : ''}`);
    const wovon = erzaehlt ? 'wovon sie erzählen' : wahl.art === 'passend' && g.propheten ? 'wann sie wirkten' : 'wann sie entstanden';
    const kopf = bahn('lf-zeitkopf').createDiv();
    kopf.createSpan({ text: g.name });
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
  const ereignis = (name: string, j: number) => `${name} ${Math.abs(j)}${!at && j < 0 ? ' v.\u00a0Chr.' : ''}`;
  bahn('lf-zeitkopf').createDiv().createSpan({ text: 'Ereignisse' });
  const { balken, zeilen } = z.ordne(teil.ereignisse.map(([, j]) => [j, j]), teil.ereignisse.map(([name, j]) => ereignis(name, j)), teil, 6.5), ereignisse = bahn('lf-zeitereignisse');
  ereignisse.style.height = px(zeilen * 22);
  teil.ereignisse.forEach(([name, j], i) => {
    const y = balken[i]!, x = ereignisse.createDiv({ cls: `lf-schrift-${y.schrift}` });
    Object.assign(x.style, { left: px(y.links), top: px(y.zeile * 22) });
    x.createSpan({ text: ereignis(name, j) });
  });

  function beschreibung(x: number): string {
    const y = z.buchzeit(x), alle = b.kapitelVon(x).length;
    const zeit = `${y.inhalt ? `erzählt: ${z.spanneText(y.inhalt)}, geschrieben` : b.GRUPPEN.some((g) => g.propheten && g.buecher().includes(x)) ? 'gewirkt und geschrieben' : 'geschrieben'}: ${z.spanneText(y.schrift)}`;
    return [`${buchName(x)}, ${zeit}${y.vage ? ' (unsicher).' : ''}`,
      y.wer ? `Nach der Überlieferung von ${y.wer}.` : 'Der Verfasser ist nicht bekannt.', y.dazu ? `${y.dazu[0]!.toUpperCase()}${y.dazu.slice(1)}.` : '', `${gelesen(x)} von ${alle} ${alle === 1 ? 'Kapitel' : 'Kapiteln'} gelesen.`].filter(Boolean).join(' ');
  }
  function waehle(buch: number | null) {
    wahl.buch = buch;
    for (const [x, k] of knoepfe) k.setAttribute('aria-pressed', String(x === buch));
    zeile.setText(buch === null ? 'Wische durch die Zeit und tippe auf ein Buch.' : beschreibung(buch));
    unten.empty();
    if (buch !== null) knopf(unten, 'In der Bibelkarte zeigen', () => oeffne(buch));
  }
  waehle(wahl.buch !== null && knoepfe.has(wahl.buch) ? wahl.buch : null);
  const legende = karte.createDiv({ cls: 'lf-bibellegende lf-leise' });
  for (const [stufe, text] of [[0, 'nicht gelesen'], [1, 'teilweise'], [3, 'ganz gelesen']] as const) { const x = legende.createSpan(); x.createSpan({ cls: `lf-feld lf-zeit-${stufe}` }); x.createSpan({ text }); }
  karte.createDiv({ cls: 'lf-leise', text: `Traditionelle Datierung nach MacArthur Study Bible und ESV Global Study Bible, viele Jahre sind ungefähr. „?“ heißt: auch nach der Überlieferung unsicher.${at ? ' Vor dem Auszug ist die Zeit gestaucht.' : ''}` });
  rahmen.scrollLeft = wahl.links[wahl.teil];
}
