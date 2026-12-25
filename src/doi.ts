// DOI prüfen und Antworten von Crossref und doi.org lesen (CSL-JSON). Ohne Obsidian und ohne Netz, damit es testbar ist.
import { isbn13, klar } from './isbn.ts';
import { liesSpanne, OHNE_ANGABEN, type Verlagsangaben, type Werkart } from './quelle.ts';
import { zahlText } from './kern.ts';
import { tr } from './sprache.ts';

export interface DoiInfo extends Verlagsangaben { titel: string; autor: string; isbn: string; werkart: Werkart }

/** „https://doi.org/10.1515/…“, „doi:10.1515/…“ oder nur die Nummer; null, wenn keine darin steckt. */
export function liesDoi(text: string): string | null {
  let s = text.trim();
  try { s = decodeURIComponent(s); } catch { /* ein einzelnes % gehört zur Nummer */ }
  const doi = /\b10\.\d{4,9}\/[^\s"“”„«»<>?#]*[^\s"“”„«»<>?#.,;:]/.exec(s)?.[0] ?? null;
  // „(doi:10.1000/abc)“: Eine Klammer, die nie aufgeht, gehört zum Satz.
  return doi?.endsWith(')') && doi.split(')').length > doi.split('(').length ? doi.slice(0, -1) : doi;
}

const kodiert = (doi: string) => encodeURIComponent(doi).replace(/%2F/g, '/');
/** Crossref kennt die meisten Zeitschriften. doi.org leitet zum zuständigen Dienst weiter, etwa DataCite. */
export const adressen = (doi: string) => ({ crossref: `https://api.crossref.org/works/${encodeURIComponent(doi)}`, doi: `https://doi.org/${kodiert(doi)}` });
export const CSL = 'application/vnd.citationstyles.csl+json';

// Crossref liefert Titel mit <i>, MathML und manchmal doppelt maskiert: „&amp;lt;i&amp;gt;“.
const ohneTags = (s: string) => s.replace(/<(?:br|p|\/p|jats:p)\b[^>]*>/gi, ' ').replace(/<\/?[a-z][^<>]*>/gi, '');
const lesbar = (s: string) => ohneTags(klar(ohneTags(klar(ohneTags(s))))).replace(/\s+/g, ' ').trim();
const erster = (x: unknown): string => { const y = (Array.isArray(x) ? x : [x]).find((z) => typeof z === 'number' || (typeof z === 'string' && z.trim())); return y === undefined ? '' : lesbar(String(y)); };
/** Körperschaften stehen in `name` oder `literal`; manche Einträge haben nur einen Vornamen, andere nur einen Nachnamen. */
const namen = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).map((p) => {
  const vorne = [p?.given, p?.['non-dropping-particle'], p?.['dropping-particle'], p?.suffix].map(erster).filter(Boolean).join(' '), hinten = erster(p?.family);
  return hinten ? [hinten, vorne].filter(Boolean).join(', ') : erster(p?.name) || erster(p?.literal) || vorne;
}).filter(Boolean))].join('; ');

/** Die Art sagt der Dienst; nur wo er schweigt, entscheidet, ob ein übergeordnetes Werk genannt ist. */
function artVon(typ: string, werk: string): Werkart {
  if (/^(?:(?:edited-|reference-)?book|monograph|book-(?:set|series)|thesis|dissertation)$/.test(typ)) return '';
  if (/chapter|proceedings-article|paper-conference|section|entry|book-(?:part|track)/.test(typ)) return 'Beitrag';
  return werk || /^(?:journal-article|article-(?:journal|magazine|newspaper))$/.test(typ) ? 'Aufsatz' : '';
}
const jahrVon = (x: any): string => String(x?.['date-parts']?.[0]?.[0] || (/\b\d{4}\b/.exec(String(x?.raw ?? x?.literal ?? ''))?.[0] ?? ''));

/** Verlage antworten auf eine DOI auch einmal mit einer Webseite. */
export function liesAntwort(text: string): DoiInfo | null {
  try { return liesCsl(JSON.parse(text)); } catch { return null; }
}

export function liesCsl(json: unknown): DoiInfo | null {
  const roh = json as Record<string, any> | null, w = roh?.['message'] ?? roh;
  const titel = erster(w?.title), unter = erster(w?.subtitle);
  if (!titel) return null;
  const werk = erster(w['container-title']), werkart = artVon(String(w.type ?? ''), werk);
  const seiten = erster(w.page).replace(/\s/g, ''), s = liesSpanne(seiten), hg = namen(w.editor);
  return {
    ...OHNE_ANGABEN, werkart, titel, untertitel: titel.toLowerCase().includes(unter.toLowerCase()) ? '' : unter,
    autor: namen(w.author) || (!werkart && hg ? tr`${hg} (Hg.)` : ''), isbn: [w.ISBN].flat().map((x) => isbn13(String(x ?? ''))).find(Boolean) ?? '',
    jahr: [w['published-print'], w.issued, w['published-online'], w.published].map(jahrVon).find(Boolean) ?? '',
    ...(werkart === 'Aufsatz' ? { zeitschrift: werk, jahrgang: erster(w.volume), heft: erster(w.issue) } : { ort: erster(w['publisher-location'] ?? w['publisher-place']), verlag: erster(w.publisher) }),
    ...(werkart === 'Beitrag' ? { sammelband: werk, herausgeber: hg } : {}),
    ...(werkart ? { seitenspanne: s ? (s.von === s.bis ? zahlText(s.von) : `${zahlText(s.von)}–${zahlText(s.bis)}`) : seiten } : {}),
  };
}
