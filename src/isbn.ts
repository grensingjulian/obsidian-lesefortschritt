// ISBN prüfen und Antworten der Buchdienste lesen. Ohne Obsidian und ohne Netz, damit es testbar ist.

import { alsHg, umgedreht, type Verlagsangaben } from './quelle.ts';

export interface BuchInfo extends Pick<Verlagsangaben, 'untertitel' | 'auflage' | 'ort' | 'verlag' | 'jahr'> { titel: string; autor: string; seiten: number | null; cover: string[] }

const pruefziffer = (zwoelf: string) =>
  String((10 - ([...zwoelf].reduce((n, z, i) => n + Number(z) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

/** ISBN-10 oder -13 mit oder ohne Striche als ISBN-13; null bei falscher Prüfziffer. */
export function isbn13(text: string): string | null {
  // Kopiertes bringt oft etwas mit: „ISBN 978-3-16-148410-0 (Ln)“, weiche Trennzeichen, Minus statt Bindestrich.
  const glatt = text.replace(/ISBN(?:-?1[03]\b)?/gi, ' ').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/[‐-―−]/g, '-').toUpperCase();
  for (const m of glatt.matchAll(/(?:^|[^\dX-])((?:97[89][\s-]*)?(?:\d[\s-]*){9}[\dX])(?!-?\d)/g)) {
    const s = m[1]!.replace(/[\s-]/g, '');
    if (s.length === 13) { if (pruefziffer(s.slice(0, 12)) === s[12]) return s; continue; }
    const summe = [...s].reduce((n, z, i) => n + (z === 'X' ? 10 : Number(z)) * (10 - i), 0);
    if (!(summe % 11)) return `978${s.slice(0, 9)}${pruefziffer(`978${s.slice(0, 9)}`)}`;
  }
  return null;
}

export const adressen = (isbn: string) => ({
  dnb: `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=num%3D${isbn}&recordSchema=MARC21-xml&maximumRecords=5`,
  openLibrary: `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=data&format=json`,
});
/** Titelbilder, bei deutschsprachigen Verlagen zuerst von der DNB */
export const cover = (isbn: string) => (isbn.startsWith('9783') ? [dnbCover(isbn), olCover(isbn)] : [olCover(isbn), dnbCover(isbn)]);
const dnbCover = (isbn: string) => `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`;
const olCover = (isbn: string) => `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;

export const klar = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/[\u0080-\u009f]/g, '') // Nichtsortierzeichen der DNB („Die“, „Der“)
  .normalize('NFC').replace(/\s+/g, ' ').trim();

/** „XVIII, 710 S.“ ergibt 710, „8, 1626, 118 S.“ und „VIII, 1626, [16] S.“ 1626; römische Seiten und Bandangaben zählen nicht. */
export function seitenAusUmfang(text: string): number | null {
  const zahlen = [...text.matchAll(/((?:\[?(?:\d+|[ivxlcdm]+)\]?\s*,\s*)*\[?\d+\]?)\s*(?:ungezählte\s+)?(?:S\.|S\b|Seiten|p\.|pages)/gi)]
    .flatMap((m) => m[1]!.match(/\d+/g)!.map(Number));
  return zahlen.length ? Math.max(...zahlen) : null;
}

/** Personen eines Satzes: Verfasser, sonst Herausgeber mit „(Hg.)“. Übersetzer und Illustratoren zählen nicht. */
function autorAus(felder: { tag: string; sub: Map<string, string[]> }[]): string {
  const personen = felder.filter(({ sub }) => sub.has('a') && !sub.has('t')).map(({ tag, sub }) => {
    const rollen = sub.get('4') ?? [], wort = (sub.get('e') ?? []).join(' ');
    const rolle = rollen.includes('aut') || (!rollen.length && (/verfasser/i.test(wort) || (tag === '100' && !wort))) ? 'aut'
      : rollen.includes('edt') || (!rollen.length && /herausgeb/i.test(wort)) ? 'edt' : rollen.length || wort ? '' : 'unklar';
    // b ist die Zählung: „Benedikt XVI.“
    return { rolle, name: [sub.get('a')![0], sub.get('b')?.[0]].filter(Boolean).join(' ') };
  });
  const mit = (rolle: string) => [...new Set(personen.filter((p) => p.rolle === rolle).map((p) => p.name))].join('; ');
  return mit('aut') || (mit('edt') && alsHg(mit('edt'))) || mit('unklar');
}

/** „ein Praxisbuch für Studierende“ → „Ein Praxisbuch …“, ohne Zusätze der Katalogisierung nach „;“ und in Klammern. */
function untertitelAus(b: string): string {
  const s = b.replace(/\[[^\]]*\]/g, ' ').split(/\s;(?:\s|$)/)[0]!.replace(/\s+:\s+/g, ': ').replace(/\s*[:/]\s*$/, '').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Alle Bücher einer Antwort. Eine ISBN kann doppelt vergeben sein; Gesamtwerke ohne Seitenzahl treten hinter den Band zurück. */
export function alleDnb(xml: string): Partial<BuchInfo>[] {
  const saetze = [...xml.matchAll(/<(?:\w+:)?record\b[^>]*type="Bibliographic"[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)].map(([, satz]) => {
    const feld = (tag: string, codes: string) => {
      const f = new RegExp(`<(?:\\w+:)?datafield\\b[^>]*tag="${tag}"[^>]*>([\\s\\S]*?)</(?:\\w+:)?datafield>`).exec(satz!);
      return f ? [...f[1]!.matchAll(/<(?:\w+:)?subfield\b[^>]*code="(\w)"[^>]*>([^<]*)</g)]
        .filter((m) => codes.includes(m[1]!)).map((m) => klar(m[2]!)).filter(Boolean) : [];
    };
    const personen = [...satz!.matchAll(/<(?:\w+:)?datafield\b[^>]*tag="([17]00)"[^>]*>([\s\S]*?)<\/(?:\w+:)?datafield>/g)].map((m) => {
      const sub = new Map<string, string[]>();
      for (const x of m[2]!.matchAll(/<(?:\w+:)?subfield\b[^>]*code="(\w)"[^>]*>([^<]*)</g)) sub.set(x[1]!, [...(sub.get(x[1]!) ?? []), klar(x[2]!)]);
      return { tag: m[1]!, sub };
    });
    const untertitel = untertitelAus(feld('245', 'b')[0] ?? '');
    // ind2=1 ist der Verlag, ind2=4 nur das Urheberrecht; ältere Sätze benutzen 260.
    const verlag = (code: string) => (feld('264" ind1=" " ind2="1', code)[0] ?? feld('264', code)[0] ?? feld('260', code)[0] ?? '').replace(/\s*[:;,]$/, '');
    return {
      auflage: (feld('250', 'a')[0] ?? '').replace(/^\[(.*)\]$/, '$1'), ort: verlag('a').replace(/^\[(.*)\]$/, '$1'), verlag: verlag('b'), jahr: /\d{4}/.exec(verlag('c'))?.[0] ?? '',
      // n und p: Bandzählung und Bandtitel, bei mehrbändigen Dogmatiken entscheidend
      titel: feld('245', 'anp').map((t) => t.replace(/\s+\/\s.*$/, '').replace(/\s*[:/]$/, '')).join(', '),
      ...(untertitel ? { untertitel } : {}),
      autor: autorAus(personen),
      seiten: seitenAusUmfang(feld('300', 'a').join(' ')),
    };
  }).filter((s) => s.titel);
  const mit = saetze.filter((s) => s.seiten), gesehen = new Set<string>();
  return (mit.length ? mit : saetze).filter((s) => {
    const x = [s.titel, s.autor, s.jahr].join('|').toLowerCase();
    return !gesehen.has(x) && !!gesehen.add(x);
  });
}
export const liesDnb = (xml: string): Partial<BuchInfo> | null => alleDnb(xml)[0] ?? null;

export function liesOpenLibrary(json: unknown, isbn: string): Partial<BuchInfo> | null {
  const b = (json as Record<string, any> | null)?.[`ISBN:${isbn}`];
  if (!b || typeof b.title !== 'string') return null;
  const seiten = Number(b.number_of_pages);
  const name = (x: any) => klar(String((Array.isArray(x) && x[0]?.name) || ''));
  return {
    titel: klar(b.title),
    autor: Array.isArray(b.authors) ? b.authors.map((a: any) => klar(String(a?.name ?? ''))).filter(Boolean).map(umgedreht).join('; ') : '',
    ...(b.subtitle ? { untertitel: klar(String(b.subtitle)) } : {}),
    auflage: '', ort: name(b.publish_places), verlag: name(b.publishers), jahr: /\d{4}/.exec(String(b.publish_date ?? ''))?.[0] ?? '',
    seiten: Number.isInteger(seiten) && seiten > 0 ? seiten : null,
  };
}

/** Deutschsprachige Verlage (978-3): DNB zuerst, sonst Open Library. Lücken füllt der andere Dienst. */
export function vereine(isbn: string, dnb: Partial<BuchInfo> | null, ol: Partial<BuchInfo> | null): BuchInfo | null {
  const deutsch = isbn.startsWith('9783');
  const [a, b] = deutsch ? [dnb, ol] : [ol, dnb];
  const titel = a?.titel || b?.titel;
  if (!titel) return null;
  // Ort, Verlag und Jahr vom selben Dienst, sonst mischen sich verschiedene Ausgaben.
  const q = [a, b].find((x) => x?.verlag) ?? a ?? b;
  const untertitel = a?.titel ? a.untertitel : b?.untertitel;
  return {
    ...(untertitel ? { untertitel } : {}),
    auflage: q?.auflage || '', ort: q?.ort || '', verlag: q?.verlag || '', jahr: q?.jahr || '',
    titel, autor: a?.autor || b?.autor || '', seiten: a?.seiten ?? b?.seiten ?? null,
    cover: cover(isbn),
  };
}

/** Alle Bücher zu einer ISBN. Open Library ergänzt bei mehreren nur das mit demselben Titel. */
export function treffer(isbn: string, dnb: Partial<BuchInfo>[], ol: Partial<BuchInfo> | null): BuchInfo[] {
  if (dnb.length < 2) return [vereine(isbn, dnb[0] ?? null, ol)].filter((x) => x !== null);
  const wie = (x: Partial<BuchInfo> | null) => x?.titel?.toLowerCase().slice(0, 12);
  return dnb.flatMap((d) => vereine(isbn, d, wie(d) === wie(ol) ? ol : null) ?? []);
}

/** Dateiendung nach Inhalt; null für Fehlerseiten und leere 1×1-Platzhalter. */
export function bildart(daten: ArrayBuffer): 'jpg' | 'png' | 'gif' | null {
  const b = new Uint8Array(daten);
  if (b.length < 500) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'png';
  return b[0] === 0x47 && b[1] === 0x49 ? 'gif' : null;
}
