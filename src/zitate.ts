// Zitate mit Fundstelle für Hausarbeit, Predigt oder Aufsatz, reine Logik.
import { ort, type Einheit } from './kern.ts';
import { nachname, personen, zitation, type Quelle } from './quelle.ts';

export type Fundstelle = 'voll' | 'kurz';
export interface Zitatstelle { text: string; seite: number | null; einheit: Einheit; quelle: Quelle }

/** voll: „Muster, Eva: Grundriss, Tübingen: Mohr 2005, S. 357“, kurz: „Muster, Grundriss, S. 357“ */
export function fundstelle(z: Zitatstelle, form: Fundstelle): string {
  const namen = personen(z.quelle.autor).map(nachname);
  const wer = namen.length > 3 ? `${namen[0]} u. a.` : namen.join('/');
  const buch = form === 'voll' ? zitation(z.quelle) : [wer, z.quelle.titel].filter(Boolean).join(', ');
  return [buch, z.seite ? ort(z.seite, z.einheit) : ''].filter(Boolean).join(', ');
}

/** Ein Absatz ohne Markdown. Anführungszeichen im Zitat werden zu halben, weil außen ganze stehen. */
export function zitattext(text: string): string {
  const glatt = text.replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/==([^=]+)==/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ').trim()
    // Wer das Zitat schon mit Anführungszeichen notiert hat, bekommt keine doppelten.
    .replace(/^„([^„“”]*)[“”]$|^"([^"]*)"$|^“([^“”]*)”$|^»([^»«]*)«$|^«([^»«]*)»$/, (_, ...x: (string | undefined)[]) => x.slice(0, 5).find((y) => y !== undefined) ?? '');
  const innen = glatt.replace(/„([^„“”]*)[“”]/g, '‚$1‘').replace(/“([^“”]*)”/g, '‚$1‘').replace(/"([^"]*)"/g, '‚$1‘').replace(/»([^»«]*)«/g, '›$1‹').replace(/«([^»«]*)»/g, '‹$1›');
  return `„${innen}“`;
}

export const mitFundstelle = (z: Zitatstelle, form: Fundstelle) => `${zitattext(z.text)} (${fundstelle(z, form)})`;

/** Jedes Buch einmal, alphabetisch */
export const literatur = (quellen: Quelle[]) => [...new Set(quellen.map(zitation))].sort((a, b) => a.localeCompare(b, 'de')).join('\n');

export const zitatblatt = (zitate: Zitatstelle[], form: Fundstelle, mitLiteratur: boolean) =>
  zitate.map((z) => mitFundstelle(z, form)).join('\n\n') + (mitLiteratur && zitate.length ? `\n\nLiteratur\n\n${literatur(zitate.map((z) => z.quelle))}` : '');
