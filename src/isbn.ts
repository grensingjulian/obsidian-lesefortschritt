// ISBN prüfen und Antworten der Buchdienste lesen. Ohne Obsidian und ohne Netz, damit es testbar ist.

export interface BuchInfo { titel: string; autor: string; seiten: number | null; cover: string[] }

const pruefziffer = (zwoelf: string) =>
  String((10 - ([...zwoelf].reduce((n, z, i) => n + Number(z) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

/** ISBN-10 oder -13 mit oder ohne Striche als ISBN-13; null bei falscher Prüfziffer. */
export function isbn13(text: string): string | null {
  const s = text.replace(/^\s*ISBN(?:-1[03])?:?/i, '').replace(/[\s‐-―-]/g, '').toUpperCase();
  if (/^97[89]\d{10}$/.test(s)) return pruefziffer(s.slice(0, 12)) === s[12] ? s : null;
  if (!/^\d{9}[\dX]$/.test(s)) return null;
  const summe = [...s].reduce((n, z, i) => n + (z === 'X' ? 10 : Number(z)) * (10 - i), 0);
  return summe % 11 ? null : `978${s.slice(0, 9)}${pruefziffer(`978${s.slice(0, 9)}`)}`;
}

export const adressen = (isbn: string) => ({
  dnb: `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=num%3D${isbn}&recordSchema=MARC21-xml&maximumRecords=5`,
  openLibrary: `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=data&format=json`,
});
const dnbCover = (isbn: string) => `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`;
const olCover = (isbn: string) => `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;

const klar = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/[\u0080-\u009f]/g, '') // Nichtsortierzeichen der DNB („Die“, „Der“)
  .normalize('NFC').replace(/\s+/g, ' ').trim();

/** „XVIII, 710 S.“ ergibt 710; römische Seiten und Bandangaben zählen nicht. */
export function seitenAusUmfang(text: string): number | null {
  const zahlen = [...text.matchAll(/(\d+)\s*(?:ungezählte\s+)?(?:S\.|S\b|Seiten|p\.|pages)/gi)].map((m) => Number(m[1]));
  return zahlen.length ? Math.max(...zahlen) : null;
}

export function liesDnb(xml: string): Partial<BuchInfo> | null {
  const saetze = [...xml.matchAll(/<(?:\w+:)?record\b[^>]*type="Bibliographic"[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)].map(([, satz]) => {
    const feld = (tag: string, codes: string) => {
      const f = new RegExp(`<(?:\\w+:)?datafield\\b[^>]*tag="${tag}"[^>]*>([\\s\\S]*?)</(?:\\w+:)?datafield>`).exec(satz!);
      return f ? [...f[1]!.matchAll(/<(?:\w+:)?subfield\b[^>]*code="(\w)"[^>]*>([^<]*)</g)]
        .filter((m) => codes.includes(m[1]!)).map((m) => klar(m[2]!)).filter(Boolean) : [];
    };
    return {
      // n und p: Bandzählung und Bandtitel, bei mehrbändigen Dogmatiken entscheidend
      titel: feld('245', 'anp').map((t) => t.replace(/\s*[:/]$/, '')).join(', '),
      autor: feld('100', 'a')[0] ?? feld('700', 'a')[0] ?? '',
      seiten: seitenAusUmfang(feld('300', 'a').join(' ')),
    };
  }).filter((s) => s.titel);
  // Bei mehreren Treffern (Gesamtwerk und Band) ist der mit Seitenzahl das konkrete Buch.
  return saetze.find((s) => s.seiten) ?? saetze[0] ?? null;
}

export function liesOpenLibrary(json: unknown, isbn: string): Partial<BuchInfo> | null {
  const b = (json as Record<string, any> | null)?.[`ISBN:${isbn}`];
  if (!b || typeof b.title !== 'string') return null;
  const seiten = Number(b.number_of_pages);
  return {
    titel: klar(b.title),
    autor: Array.isArray(b.authors) ? b.authors.map((a: any) => klar(String(a?.name ?? ''))).filter(Boolean).join(', ') : '',
    seiten: Number.isInteger(seiten) && seiten > 0 ? seiten : null,
  };
}

/** Deutschsprachige Verlage (978-3): DNB zuerst, sonst Open Library. Lücken füllt der andere Dienst. */
export function vereine(isbn: string, dnb: Partial<BuchInfo> | null, ol: Partial<BuchInfo> | null): BuchInfo | null {
  const deutsch = isbn.startsWith('9783');
  const [a, b] = deutsch ? [dnb, ol] : [ol, dnb];
  const titel = a?.titel || b?.titel;
  if (!titel) return null;
  return {
    titel, autor: a?.autor || b?.autor || '', seiten: a?.seiten ?? b?.seiten ?? null,
    cover: deutsch ? [dnbCover(isbn), olCover(isbn)] : [olCover(isbn), dnbCover(isbn)],
  };
}

/** Dateiendung nach Inhalt; null für Fehlerseiten und leere 1×1-Platzhalter. */
export function bildart(daten: ArrayBuffer): 'jpg' | 'png' | 'gif' | null {
  const b = new Uint8Array(daten);
  if (b.length < 500) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'png';
  return b[0] === 0x47 && b[1] === 0x49 ? 'gif' : null;
}
