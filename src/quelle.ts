// Quellenangaben und BibTeX, reine Logik.
import { bereich, liesZahl, seitenText, zahlText } from './kern.ts';

/** Leer heißt Buch. „Aufsatz“ steht in einer Zeitschrift, „Beitrag“ in einem Sammelband. */
export type Werkart = '' | 'Aufsatz' | 'Beitrag';
export const WERKARTEN: [Werkart, string][] = [['', 'Buch'], ['Aufsatz', 'Aufsatz in einer Zeitschrift'], ['Beitrag', 'Beitrag in einem Sammelband']];
export interface Verlagsangaben { auflage: string; ort: string; verlag: string; jahr: string; zeitschrift: string; jahrgang: string; heft: string; sammelband: string; herausgeber: string; seitenspanne: string }
/** Reihenfolge wie in den Dialogen, mit den Werkarten, für die das Feld gilt. */
export const VERLAGSFELDER: [keyof Verlagsangaben, string, Werkart[]][] = [
  ['zeitschrift', 'Zeitschrift', ['Aufsatz']], ['jahrgang', 'Jahrgang', ['Aufsatz']], ['heft', 'Heft', ['Aufsatz']],
  ['sammelband', 'Titel des Sammelbands', ['Beitrag']], ['herausgeber', 'Herausgeber', ['Beitrag']],
  ['seitenspanne', 'Seiten (von–bis)', ['Aufsatz', 'Beitrag']],
  ['auflage', 'Auflage', ['', 'Beitrag']], ['ort', 'Ort', ['', 'Beitrag']], ['verlag', 'Verlag', ['', 'Beitrag']], ['jahr', 'Jahr', ['', 'Aufsatz', 'Beitrag']],
];
export const OHNE_ANGABEN = Object.fromEntries(VERLAGSFELDER.map(([x]) => [x, ''])) as unknown as Verlagsangaben;
export interface Quelle extends Verlagsangaben { titel: string; autor: string; isbn: string; doi: string; werkart: Werkart }

/** Aus den Eigenschaften der Notiz. Wer nur „zeitschrift“ einträgt, meint einen Aufsatz. */
export const liesWerkart = (art: string, q: Verlagsangaben): Werkart =>
  WERKARTEN.find(([x]) => x && x === art)?.[0] ?? (q.zeitschrift ? 'Aufsatz' : q.sammelband ? 'Beitrag' : '');

/** „123-145“, „S. 123–145“ oder „123“; null, wenn es keine Seiten sind („e0123“). */
export function liesSpanne(text: string): { von: number; bis: number } | null {
  const m = /^(?:S\.|pp?\.)?\s*(\d+|[ivxlcdm]+)(?:\s*[–—-]+\s*(\d+|[ivxlcdm]+))?$/i.exec(text.trim());
  const von = m ? liesZahl(m[1]!) : NaN, bis = m?.[2] ? liesZahl(m[2]) : von;
  return Number.isNaN(von) || Number.isNaN(bis) || bis > 9999 ? null : bereich(von, bis, '');
}
const spanneText = (text: string) => { const s = liesSpanne(text); return s ? seitenText(s) : text && `S. ${text}`; };

/**
 * „Popper, Karl R.: Logik der Forschung, 11. Aufl., Tübingen: Mohr Siebeck 2005“
 * „Muster, Eva: Gnade, in: ZThK 102 (2005), Heft 3, S. 123–145“
 * „Muster, Eva: Gnade, in: Beispiel, Max (Hg.): Gott und Mensch, Tübingen: Mohr Siebeck 2005, S. 123–145“
 */
export function zitation(q: Quelle): string {
  const verlag = [[q.ort, q.verlag].filter(Boolean).join(': '), q.jahr].filter(Boolean).join(' ');
  const mitAutor = q.autor ? `${q.autor}: ${q.titel}` : q.titel, seiten = spanneText(q.seitenspanne);
  if (q.werkart === 'Aufsatz') {
    const wo = [q.zeitschrift, q.jahrgang, q.jahr && `(${q.jahr})`].filter(Boolean).join(' ');
    return [mitAutor, wo && `in: ${wo}`, q.heft && `Heft ${q.heft}`, seiten].filter(Boolean).join(', ');
  }
  if (q.werkart === 'Beitrag') {
    const hg = q.herausgeber && `${q.herausgeber} (Hg.)`, wo = [hg, q.sammelband].filter(Boolean).join(': ');
    return [mitAutor, wo && `in: ${wo}`, q.auflage, verlag, seiten].filter(Boolean).join(', ');
  }
  return [mitAutor, q.auflage, verlag].filter(Boolean).join(', ');
}

/** Was für eine brauchbare Angabe mindestens fehlt. */
export const fehlendes = (q: Quelle): string => (q.jahr || (q.werkart === 'Aufsatz' ? q.zeitschrift : q.werkart ? q.sammelband : q.verlag) ? ''
  : `${q.werkart === 'Aufsatz' ? 'Zeitschrift' : q.werkart ? 'Sammelband' : 'Verlag'} und Jahr fehlen`);

/** „3 Bücher, 1 Aufsatz“ */
export function werkzahl(werke: { quelle: { werkart: Werkart } }[]): string {
  const a = werke.filter((x) => x.quelle.werkart).length, b = werke.length - a;
  return [b || !a ? (b === 1 ? '1 Buch' : `${b} Bücher`) : '', a ? (a === 1 ? '1 Aufsatz' : `${a} Aufsätze`) : ''].filter(Boolean).join(', ');
}

/** Hängt die zitierte Seite an. Bei Aufsätzen steht davor schon, wo sie zu finden sind: „S. 123–145, hier S. 130“. */
export const mitSeite = (q: Quelle, seite: string) => [zitation(q), seite && `${q.werkart && q.seitenspanne ? 'hier ' : ''}${seite}`].filter(Boolean).join(', ');

/** Namen für BibTeX. „Muster, Eva“ ist eine Person, „Eva Muster, Max Beispiel“ sind zwei. */
export function personen(autor: string): string[] {
  if (autor.includes(';')) return autor.split(';').map((x) => x.trim()).filter(Boolean);
  const teile = autor.split(',').map((x) => x.trim()).filter(Boolean);
  const mehrere = teile.length > 1 && teile.every((x) => /^\p{Lu}\S*\s+\S/u.test(x));
  return mehrere ? teile : teile.length ? [teile.join(', ')] : [];
}

/** „Muster, Eva“ und „Eva Muster“ → „Muster“ */
export const nachname = (name: string) => (name.includes(',') ? name.split(',')[0]! : name.split(/\s+/).at(-1)!);

const ascii = (s: string) => s.replace(/[äÄ]/g, 'ae').replace(/[öÖ]/g, 'oe').replace(/[üÜ]/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
const maskiert = (s: string) => s.replace(/[\\{}]/g, '').replace(/[&%$#_]/g, '\\$&');

export function bibtex(quellen: Quelle[]): string {
  const vergeben = new Map<string, number>();
  return quellen.map((q) => {
    const namen = personen(q.autor);
    const basis = ascii((namen[0] ? nachname(namen[0]) : '') || q.titel.split(/\s+/)[0]!) + (/\d{4}/.exec(q.jahr)?.[0] ?? '') || 'buch';
    const n = vergeben.get(basis) ?? 0;
    vergeben.set(basis, n + 1);
    // „11. Aufl.“ → 11, aber „3., durchgesehene Auflage“ bleibt Text.
    const auflage = /^(\d+)\.?\s*(?:Aufl\.?|Auflage)?$/i.exec(q.auflage)?.[1] ?? q.auflage;
    const s = liesSpanne(q.seitenspanne), author = namen.join(' and '), pages = s ? (s.von === s.bis ? zahlText(s.von) : `${zahlText(s.von)}--${zahlText(s.bis)}`) : q.seitenspanne;
    const verlag = { edition: auflage, address: q.ort, publisher: q.verlag, year: q.jahr };
    const [typ, felder]: [string, Record<string, string>] = q.werkart === 'Aufsatz' ? ['article', { author, title: q.titel, journal: q.zeitschrift, volume: q.jahrgang, number: q.heft, pages, year: q.jahr, doi: q.doi }]
      : q.werkart ? ['incollection', { author, title: q.titel, editor: personen(q.herausgeber).join(' and '), booktitle: q.sammelband, pages, ...verlag, isbn: q.isbn, doi: q.doi }]
      : ['book', { author, title: q.titel, ...verlag, isbn: q.isbn, doi: q.doi }];
    return `@${typ}{${basis}${n ? String.fromCharCode(96 + Math.min(n, 26)) : ''},\n${Object.entries(felder).filter(([, v]) => v).map(([f, v]) => `  ${f} = {${maskiert(v)}}`).join(',\n')}\n}\n`;
  }).join('\n');
}
