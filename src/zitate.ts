// Zitate mit Fundstelle für Hausarbeit, Predigt oder Aufsatz, reine Logik.
import { ortText, type Einheit } from './kern.ts';
import { mitSeite, mitWeiteren, nachname, personen, umgedreht, zitation, type Quelle } from './quelle.ts';
import { englisch, tr } from './sprache.ts';

export type Fundstelle = 'voll' | 'kurz';
/** `bibel` statt Seite und Quelle: „Röm 3,28, Elberfelder“ */
export interface Zitatstelle { text: string; seite: number | null; einheit: Einheit; quelle: Quelle; bibel?: string }

/** voll: „Muster, Eva: Grundriss, Tübingen: Mohr 2005, S. 357“, kurz: „Muster, Grundriss, S. 357“ */
export function fundstelle(z: Zitatstelle, form: Fundstelle): string {
  if (z.bibel !== undefined) return z.bibel || tr('Bibel');
  const namen = personen(z.quelle.autor).map(nachname);
  const wer = namen.length > 3 || (namen.length && mitWeiteren(z.quelle.autor)) ? tr`${namen[0]} u. a.` : namen.join('/');
  const seite = z.seite ? ortText(z.seite, z.einheit) : '';
  return form === 'voll' ? mitSeite(z.quelle, seite) : [wer, z.quelle.titel, seite].filter(Boolean).join(', ');
}

/** Wie der Text gelesen aussieht: ohne Links, Hervorhebungen, Fußnotenzeichen und eingebettete Bilder. Zeilen bleiben. */
export function ohneMarkdown(text: string): string {
  // Ohne Lookbehind, den kennen ältere iPhones nicht. „2*3*4“ und „a_b_c“ sind keine Hervorhebungen.
  const paar = (t: string, z: string) => t.replace(new RegExp(`(^|[^\\p{L}\\p{N}${z}])[${z}]([^\\s${z}](?:[^${z}\\n]*[^\\s${z}])?)[${z}](?![\\p{L}\\p{N}${z}])`, 'gu'), '$1$2');
  const t = text.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[\^[^\]\s]+\]/g, '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/<\/?(?:b|i|u|s|em|strong|mark|sup|sub)>/gi, '')
    .replace(/==(\S(?:.*?\S)?)==/g, '$1').replace(/~~(\S(?:.*?\S)?)~~/g, '$1').replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1');
  return paar(paar(paar(t, '_'), '_'), '*');
}

/** Außen stehende Anführungszeichen weg, aber nur, wenn sie zusammengehören: nicht bei „Ja“ und „Nein“. */
function ohneAeussere(s: string): string {
  const zu = { '„': '“”', '»': '«', '«': '»', '“': '”', '"': '"' }[s[0] ?? ''];
  if (!zu || s.length < 2 || !zu.includes(s.at(-1)!)) return s;
  const innen = s.slice(1, -1);
  if (s[0] === '"' || s[0] === '“') return /["„“”]/.test(innen) ? s : innen;
  let tiefe = 0;
  for (const c of innen) {
    if (c === s[0]) tiefe++;
    else if (zu.includes(c) && --tiefe < 0) return s;
  }
  return tiefe ? s : innen;
}

/** Ein Absatz ohne Markdown. Anführungszeichen im Zitat werden zu halben, weil außen ganze stehen. */
export function zitattext(text: string): string {
  // Wer das Zitat schon mit Anführungszeichen notiert hat, bekommt keine doppelten.
  let innen = ohneAeussere(ohneMarkdown(text).replace(/\s+/g, ' ').trim());
  for (let vorher = ''; vorher !== innen;) { vorher = innen; innen = innen.replace(/„([^„“”]*)[“”]/g, '‚$1‘'); }
  // Nach einer Ziffer ist " ein Zoll.
  innen = innen.replace(/“([^“”]*)”/g, '‚$1‘').replace(/(^|[^\p{L}\p{N}])"([^"]*)"/gu, '$1‚$2‘').replace(/»([^»«]*)«/g, '›$1‹').replace(/«([^»«]*)»/g, '‹$1›');
  return englisch() ? `“${innen.replace(/‚([^‚‘]*)‘/g, '‘$1’')}”` : `„${innen}“`;
}

export const mitFundstelle = (z: Zitatstelle, form: Fundstelle) => `${zitattext(z.text)} (${fundstelle(z, form)})`;

/** Jedes Buch einmal, alphabetisch nach Nachnamen, auch wenn jemand „N. T. Wright“ eingetragen hat */
export function literatur(quellen: Quelle[]): string {
  const name = (q: Quelle) => { const [erster] = personen(q.autor); return erster ? umgedreht(erster) : ''; };
  const je = new Map(quellen.map((q) => [zitation(q), `${name(q)} ${zitation(q)}`.trim()]));
  return [...je].sort((a, b) => a[1].localeCompare(b[1], 'de')).map(([z]) => z).join('\n');
}

/** Die Bibel steht nicht in der Literatur. */
export function zitatblatt(zitate: Zitatstelle[], form: Fundstelle, mitLiteratur: boolean): string {
  const quellen = zitate.filter((z) => z.bibel === undefined).map((z) => z.quelle);
  return zitate.map((z) => mitFundstelle(z, form)).join('\n\n') + (mitLiteratur && quellen.length ? tr`\n\nLiteratur\n\n${literatur(quellen)}` : '');
}
