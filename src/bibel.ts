// Bibelstellen in Texten finden und vergleichen, reine Logik.

/** Abkürzung zum Anzeigen, dann weitere Schreibweisen. Reihenfolge wie in der Bibel. */
const BUECHER: [string, ...string[]][] = [
  ['Gen', '1. Mose', '1 Mose', 'Genesis', '1Mose'], ['Ex', '2. Mose', '2 Mose', 'Exodus', '2Mose'], ['Lev', '3. Mose', '3 Mose', 'Levitikus', '3Mose'],
  ['Num', '4. Mose', '4 Mose', 'Numeri', '4Mose'], ['Dtn', '5. Mose', '5 Mose', 'Deuteronomium', '5Mose'],
  ['Jos', 'Josua'], ['Ri', 'Richter'], ['Rut', 'Ruth'], ['1 Sam', '1 Samuel'], ['2 Sam', '2 Samuel'], ['1 Kön', '1 Könige'], ['2 Kön', '2 Könige'],
  ['1 Chr', '1 Chronik'], ['2 Chr', '2 Chronik'], ['Esra', 'Esr'], ['Neh', 'Nehemia'], ['Tob', 'Tobit', 'Tobias'], ['Jdt', 'Judit', 'Judith'], ['Est', 'Ester', 'Esther'],
  ['1 Makk', '1 Makkabäer'], ['2 Makk', '2 Makkabäer'], ['Ijob', 'Hiob', 'Hi', 'Job'], ['Ps', 'Psalm', 'Psalmen', 'Pss'], ['Spr', 'Sprüche', 'Sprichwörter', 'Prov'],
  ['Koh', 'Kohelet', 'Prediger', 'Pred', 'Qoh'], ['Hld', 'Hoheslied', 'Hohelied'], ['Weish', 'Weisheit', 'SapSal'], ['Sir', 'Jesus Sirach', 'Sirach'],
  ['Jes', 'Jesaja'], ['Jer', 'Jeremia'], ['Klgl', 'Klagelieder', 'Klag'], ['Bar', 'Baruch'], ['Ez', 'Ezechiel', 'Hesekiel', 'Hes'], ['Dan', 'Daniel'],
  ['Hos', 'Hosea'], ['Joel'], ['Am', 'Amos'], ['Obd', 'Obadja'], ['Jona', 'Jon'], ['Mi', 'Micha'], ['Nah', 'Nahum'], ['Hab', 'Habakuk'], ['Zef', 'Zefanja', 'Zephanja', 'Zeph'],
  ['Hag', 'Haggai'], ['Sach', 'Sacharja'], ['Mal', 'Maleachi'],
  ['Mt', 'Matthäus', 'Matth'], ['Mk', 'Markus'], ['Lk', 'Lukas', 'Luk'], ['Joh', 'Johannes'], ['Apg', 'Apostelgeschichte', 'Act'], ['Röm', 'Römer', 'Römerbrief'],
  ['1 Kor', '1 Korinther'], ['2 Kor', '2 Korinther'], ['Gal', 'Galater', 'Galaterbrief'], ['Eph', 'Epheser', 'Epheserbrief'], ['Phil', 'Philipper', 'Philipperbrief'], ['Kol', 'Kolosser', 'Kolosserbrief'],
  ['1 Thess', '1 Thessalonicher'], ['2 Thess', '2 Thessalonicher'], ['1 Tim', '1 Timotheus'], ['2 Tim', '2 Timotheus'], ['Tit', 'Titus'], ['Phlm', 'Philemon'],
  ['Hebr', 'Hebräer', 'Hebräerbrief', 'Heb'], ['Jak', 'Jakobus', 'Jakobusbrief'], ['1 Petr', '1 Petrus'], ['2 Petr', '2 Petrus'], ['1 Joh', '1 Johannes'], ['2 Joh', '2 Johannes'], ['3 Joh', '3 Johannes'],
  ['Jud', 'Judas', 'Judasbrief'], ['Offb', 'Offenbarung', 'Apk', 'Johannesoffenbarung'],
];
const klein = (s: string) => s.toLowerCase().replace(/[.\s]/g, '');
const NACH = new Map(BUECHER.flatMap((x, i) => x.map((name) => [klein(name), i] as const)));
// Diese Abkürzungen sind auch Wörter, Namen oder Abkürzungen. Im Fließtext gelten sie nur mit Vers: „Am 3,5“, nicht „Am 3. Mai“.
const MEHRDEUTIG = new Set(['Am', 'Hab', 'Mi', 'Est', 'Bar', 'Mal', 'Jona', 'Jon', 'Job', 'Hi', 'Ex', 'Phil', 'Daniel', 'Markus', 'Lukas', 'Johannes', 'Judith', 'Judit', 'Tobias', 'Ruth', 'Rut', 'Micha', 'Titus', 'Joel', 'Esther', 'Ester',
  'Richter', 'Prediger', 'Weisheit', 'Sprüche', 'Judas', 'Jakobus', 'Römer', 'Matthäus', 'Josua', 'Jeremia', 'Act', 'Num', 'Dan', 'Tit', 'Nah', 'Tob', 'Jos', 'Ri', 'Spr', 'Jud', 'Kol', 'Hag'].map(klein));

const NAMEN = BUECHER.flat().sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/^(\d) /, '$1\\.?\\s?').replace(/^(\d)\. /, '$1\\.\\s?')).join('|');
// Nach Komma und Leerzeichen kann auch die nächste Stelle beginnen: „Röm 3, 1 Kor 13“.
const VERS = '(?:[,:](?:\\s(?=\\d{1,3}(?!\\d|\\.?\\s?(?:Sam|Kön|Chr|Makk|Kor|Thess|Tim|Petr|Joh|Mose))))?(\\d{1,3}))?';
const STELLE = `(${NAMEN})\\.?\\s?(\\d{1,3})${VERS}(?:[a-e]?\\s?[–—-]\\s?(\\d{1,3})${VERS})?(?!\\d|(?!ff?(?!\\p{L}))\\p{L}{2})`;
const GENAU = new RegExp(`(^|[^\\p{L}\\p{N}])${STELLE}`, 'gu'), LOCKER = new RegExp(GENAU.source, 'giu');

/** Von und bis sind Kapitel × 1000 + Vers; ein ganzes Kapitel reicht von 0 bis 999. */
export interface Bibelstelle { buch: number; von: number; bis: number; text: string }

/** `suche`: Groß- und Kleinschreibung egal, auch mehrdeutige Abkürzungen gelten. */
export function bibelstellen(text: string, suche = false): Bibelstelle[] {
  const r: Bibelstelle[] = [];
  for (const m of text.matchAll(suche ? LOCKER : GENAU)) {
    const [ganz, davor, name, k1, v1, z1, z2] = m as unknown as string[];
    const buch = NACH.get(klein(name!));
    if (buch === undefined || (!suche && !v1 && MEHRDEUTIG.has(klein(name!)))) continue;
    const kap = Number(k1), vers = v1 ? Number(v1) : 0;
    if (kap < 1 || kap > 150) continue;
    const von = kap * 1000 + vers;
    // „3,21–31“ endet im selben Kapitel, „3,21–4,25“ und „3–5“ in einem anderen.
    let bis = z2 ? Number(z1) * 1000 + Number(z2) : z1 ? (v1 ? kap * 1000 + Number(z1) : Number(z1) * 1000 + 999) : v1 ? von : von + 999;
    if (bis < von) bis = v1 ? von : von + 999;
    r.push({ buch, von, bis, text: ganz!.slice(davor!.length).trim() });
  }
  return r;
}
export const beruehrt = (a: Bibelstelle, b: Bibelstelle) => a.buch === b.buch && a.von <= b.bis && b.von <= a.bis;

/** Alle vorkommenden Kapitel in biblischer Reihenfolge, z. B. „Röm 3“ mit Anzahl der Notizen. */
export function bibelkapitel(notizen: Bibelstelle[][]): { name: string; anzahl: number }[] {
  const je = new Map<number, number>();
  for (const stellen of notizen) {
    const kapitel = new Set<number>();
    for (const s of stellen) for (let k = Math.floor(s.von / 1000); k <= Math.min(150, Math.floor(s.bis / 1000)); k++) kapitel.add(s.buch * 1000 + k);
    for (const x of kapitel) je.set(x, (je.get(x) ?? 0) + 1);
  }
  return [...je].sort((a, b) => a[0] - b[0]).map(([x, anzahl]) => ({ name: `${BUECHER[Math.floor(x / 1000)]![0]} ${x % 1000}`, anzahl }));
}
