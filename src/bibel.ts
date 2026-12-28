// Bibelstellen in Texten finden und vergleichen, reine Logik.
import { englisch } from './sprache.ts';

/** Abkürzung zum Anzeigen, dann weitere Schreibweisen. Reihenfolge wie in der Bibel. */
const BUECHER: [string, ...string[]][] = [
  ['Gen', '1. Mose', '1 Mose', 'Genesis', '1Mose'], ['Ex', '2. Mose', '2 Mose', 'Exodus', '2Mose'], ['Lev', '3. Mose', '3 Mose', 'Levitikus', '3Mose'],
  ['Num', '4. Mose', '4 Mose', 'Numeri', '4Mose'], ['Dtn', '5. Mose', '5 Mose', 'Deuteronomium', '5Mose'],
  ['Jos', 'Josua'], ['Ri', 'Richter'], ['Rut', 'Ruth'], ['1 Sam', '1 Samuel'], ['2 Sam', '2 Samuel'], ['1 Kön', '1 Könige'], ['2 Kön', '2 Könige'],
  ['1 Chr', '1 Chronik'], ['2 Chr', '2 Chronik'], ['Esra', 'Esr'], ['Neh', 'Nehemia'], ['Tob', 'Tobit', 'Tobias'], ['Jdt', 'Judit', 'Judith'], ['Est', 'Ester', 'Esther'],
  ['1 Makk', '1 Makkabäer'], ['2 Makk', '2 Makkabäer'], ['Ijob', 'Hiob', 'Hi', 'Job'], ['Ps', 'Psalm', 'Psalmen', 'Pss'], ['Spr', 'Sprüche', 'Sprichwörter', 'Prov'],
  ['Koh', 'Prediger', 'Kohelet', 'Pred', 'Qoh'], ['Hld', 'Lied der Lieder', 'Hoheslied', 'Hohelied'], ['Weish', 'Weisheit', 'SapSal'], ['Sir', 'Jesus Sirach', 'Sirach'],
  ['Jes', 'Jesaja'], ['Jer', 'Jeremia'], ['Klgl', 'Klagelieder', 'Klag'], ['Bar', 'Baruch'], ['Ez', 'Hesekiel', 'Ezechiel', 'Hes'], ['Dan', 'Daniel'],
  ['Hos', 'Hosea'], ['Joel'], ['Am', 'Amos'], ['Obd', 'Obadja'], ['Jona', 'Jon'], ['Mi', 'Micha'], ['Nah', 'Nahum'], ['Hab', 'Habakuk'], ['Zef', 'Zefanja', 'Zephanja', 'Zeph'],
  ['Hag', 'Haggai'], ['Sach', 'Sacharja'], ['Mal', 'Maleachi'],
  ['Mt', 'Matthäus', 'Matth'], ['Mk', 'Markus'], ['Lk', 'Lukas', 'Luk'], ['Joh', 'Johannes'], ['Apg', 'Apostelgeschichte', 'Act'], ['Röm', 'Römer', 'Römerbrief'],
  ['1 Kor', '1 Korinther', '1 Korintherbrief'], ['2 Kor', '2 Korinther', '2 Korintherbrief'], ['Gal', 'Galater', 'Galaterbrief'], ['Eph', 'Epheser', 'Epheserbrief'], ['Phil', 'Philipper', 'Philipperbrief'], ['Kol', 'Kolosser', 'Kolosserbrief'],
  ['1 Thess', '1 Thessalonicher', '1 Thessalonicherbrief'], ['2 Thess', '2 Thessalonicher', '2 Thessalonicherbrief'], ['1 Tim', '1 Timotheus', '1 Timotheusbrief'], ['2 Tim', '2 Timotheus', '2 Timotheusbrief'], ['Tit', 'Titus', 'Titusbrief'], ['Phlm', 'Philemon', 'Philemonbrief'],
  ['Hebr', 'Hebräer', 'Hebräerbrief', 'Heb'], ['Jak', 'Jakobus', 'Jakobusbrief'], ['1 Petr', '1 Petrus', '1 Petrusbrief'], ['2 Petr', '2 Petrus', '2 Petrusbrief'], ['1 Joh', '1 Johannes', '1 Johannesbrief'], ['2 Joh', '2 Johannes', '2 Johannesbrief'], ['3 Joh', '3 Johannes', '3 Johannesbrief'],
  ['Jud', 'Judas', 'Judasbrief'], ['Offb', 'Offenbarung', 'Apk', 'Johannesoffenbarung'],
];
/** Englische Abkürzung, Name und weitere Schreibweisen, gleiche Reihenfolge */
const ENGLISCH: [string, string, ...string[]][] = [
  ['Gen', 'Genesis'], ['Exod', 'Exodus'], ['Lev', 'Leviticus'], ['Num', 'Numbers'], ['Deut', 'Deuteronomy'], ['Josh', 'Joshua'], ['Judg', 'Judges'], ['Ruth', 'Ruth'],
  ['1 Sam', '1 Samuel'], ['2 Sam', '2 Samuel'], ['1 Kgs', '1 Kings'], ['2 Kgs', '2 Kings'], ['1 Chr', '1 Chronicles', '1 Chron'], ['2 Chr', '2 Chronicles', '2 Chron'], ['Ezra', 'Ezra'], ['Neh', 'Nehemiah'],
  ['Tob', 'Tobit'], ['Jdt', 'Judith'], ['Esth', 'Esther'], ['1 Macc', '1 Maccabees'], ['2 Macc', '2 Maccabees'], ['Job', 'Job'], ['Ps', 'Psalms'], ['Prov', 'Proverbs'], ['Eccl', 'Ecclesiastes', 'Eccles'],
  ['Song', 'Song of Songs', 'Song of Solomon'], ['Wis', 'Wisdom'], ['Sir', 'Sirach'], ['Isa', 'Isaiah'], ['Jer', 'Jeremiah'], ['Lam', 'Lamentations'], ['Bar', 'Baruch'], ['Ezek', 'Ezekiel'], ['Dan', 'Daniel'],
  ['Hos', 'Hosea'], ['Joel', 'Joel'], ['Amos', 'Amos'], ['Obad', 'Obadiah'], ['Jonah', 'Jonah'], ['Mic', 'Micah'], ['Nah', 'Nahum'], ['Hab', 'Habakkuk'], ['Zeph', 'Zephaniah'], ['Hag', 'Haggai'], ['Zech', 'Zechariah'], ['Mal', 'Malachi'],
  ['Matt', 'Matthew'], ['Mark', 'Mark'], ['Luke', 'Luke'], ['John', 'John', 'Jn'], ['Acts', 'Acts'], ['Rom', 'Romans'], ['1 Cor', '1 Corinthians'], ['2 Cor', '2 Corinthians'], ['Gal', 'Galatians'], ['Eph', 'Ephesians'],
  ['Phil', 'Philippians'], ['Col', 'Colossians'], ['1 Thess', '1 Thessalonians'], ['2 Thess', '2 Thessalonians'], ['1 Tim', '1 Timothy'], ['2 Tim', '2 Timothy'], ['Titus', 'Titus'], ['Phlm', 'Philemon'], ['Heb', 'Hebrews'],
  ['Jas', 'James'], ['1 Pet', '1 Peter'], ['2 Pet', '2 Peter'], ['1 John', '1 John', '1 Jn'], ['2 John', '2 John', '2 Jn'], ['3 John', '3 John', '3 Jn'], ['Jude', 'Jude'], ['Rev', 'Revelation'],
];
BUECHER.forEach((x, i) => { x.push(...ENGLISCH[i]!.filter((name) => !x.includes(name))); });
/** Zahl der Kapitel je Buch, gleiche Reihenfolge: „Am 24,12.“ und „Mi 18,30 Uhr“ sind keine Bibelstellen. */
const KAPITEL = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 14, 16, 10, 16, 15, 42, 150, 31, 12, 8, 19, 51, 66, 52, 5, 6, 48, 14,
  14, 4, 9, 1, 4, 7, 3, 3, 3, 2, 14, 3, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22];
const klein = (s: string) => s.toLowerCase().replace(/[.\s]/g, '');
const NACH = new Map(BUECHER.flatMap((x, i) => x.map((name) => [klein(name), i] as const)));
// Diese Abkürzungen sind auch Wörter, Namen oder Abkürzungen. Im Fließtext gelten sie nur mit Vers: „Am 3,5“, nicht „Am 3. Mai“.
const MEHRDEUTIG = new Set(['Am', 'Hab', 'Mi', 'Est', 'Bar', 'Mal', 'Jona', 'Jon', 'Job', 'Hi', 'Ex', 'Phil', 'Daniel', 'Markus', 'Lukas', 'Johannes', 'Judith', 'Judit', 'Tobias', 'Ruth', 'Rut', 'Micha', 'Titus', 'Joel', 'Esther', 'Ester',
  'Richter', 'Prediger', 'Weisheit', 'Sprüche', 'Judas', 'Jakobus', 'Römer', 'Matthäus', 'Josua', 'Jeremia', 'Act', 'Num', 'Dan', 'Tit', 'Nah', 'Tob', 'Jos', 'Ri', 'Spr', 'Jud', 'Kol', 'Hag',
  'Numbers', 'Joshua', 'Josh', 'Judges', 'Song', 'Wisdom', 'Isaiah', 'Jeremiah', 'Micah', 'Jonah', 'Amos', 'Matt', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Rom', 'Romans', 'Col', 'James', 'Jude', 'Rev', 'Lam', 'Wis'].map(klein));

export const NAMEN = BUECHER.flat().sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/^(\d) /, '$1\\.?\\s?').replace(/^(\d)\. /, '$1\\.\\s?')).join('|');
// Von den mehrdeutigen sind diese als ganzes Kapitel üblich: „vgl. Phil 2“. Nicht mit Punkt („Kol. 2“ ist auch eine Spalte) und nicht vor einem Hauptwort.
const AUCH_KAPITEL = new Set(['Ex', 'Phil', 'Kol', 'Dan', 'Num', 'Jos', 'Spr', 'Ri', 'Tob', 'Hag', 'Römer', 'Matthäus', 'Numbers', 'Josh', 'Joshua', 'Judges', 'Isaiah', 'Jeremiah', 'Jonah', 'Amos', 'Matt', 'Matthew', 'Luke', 'John', 'Acts', 'Rom', 'Romans', 'Col', 'James', 'Rev', 'Lam'].map(klein));
const HAUPTWORT = /^\s+(?:\p{Lu}|(?:mal|times?|days?|weeks?|months?|years?|hours?|minutes?|pages?|books?|people)\b)|^\s?[%€$]|^\s?(?:kg|km|cm|mm|m|g|l)(?!\p{L})/u;
// Auch ohne „Bibelstelle“ gewöhnliche Wörter: „Am 3, 5 und 7 Uhr“ zählt nicht, „Am 3,5“ schon, „Am 3,5 Prozent“ wieder nicht.
const WOERTER = new Set(['Am', 'Mi', 'Mal', 'Hab', 'Bar', 'Job', 'Hi', 'Nah', 'Act', 'Mark', 'Song', 'Acts'].map(klein));
const MENGE = /^\s?(?:[%€$°]|(?:Prozent|percent|Uhr|Euro|Dollar|Kilo\p{L}*|Grad|Meter|Liter|Tagen?|Stunden?|Minuten?|Jahren?|Punkten?|Mio|Millionen|Mrd|Milliarden|kg|km|cm|mm|m|g|l)(?!\p{L}))/u;

// Nach Komma und Leerzeichen kann auch die nächste Stelle beginnen: „Röm 3, 1 Kor 13“.
const VERS = '(?:[,:](?:\\s(?=\\d{1,3}(?!\\d|\\.?\\s?(?:Sam|Kön|Chr|Makk|Kor|Thess|Tim|Petr|Joh|Mose|Kings|Kgs|Macc|Cor|Pet))))?(\\d{1,3}))?';
const BIS = `(?:[a-e]?\\s?[–—-]\\s?(\\d{1,3})${VERS})?`;
const STELLE = `(${NAMEN})\\.?\\s?(\\d{1,3})${VERS}${BIS}(?!\\d|(?!(?:ff?|parr?|[a-e]{2})(?!\\p{L}))\\p{L}{2})`;
const GENAU = new RegExp(`(^|[^\\p{L}\\p{N}])${STELLE}`, 'gu'), LOCKER = new RegExp(GENAU.source, 'giu');
const FOLGENDE = /^[a-e]?\s?(ff?)(?!\p{L})\.?/u;
// Im selben Buch geht es weiter: „1 Kor 13,1.4.7“ und „Mt 5,3–12; 6,9“
const WEITERE_VERSE = /^[a-e]?\.(\d{1,3})(?:[–—-](\d{1,3}))?(?![\d,:]|\.\d{4})/;
const WEITERES_KAPITEL = new RegExp(`^[a-e]{0,2}\\s?;\\s?(\\d{1,3})[,:](\\d{1,3})${BIS}(?!\\d)`);
const VERSE = 176; // Ps 119

/** Von und bis sind Kapitel × 1000 + Vers; ein ganzes Kapitel reicht von 0 bis 999. Bei „Mt 5,3; 6,9“ steht der ganze Text bei der ersten Stelle, die zweite hat keinen. */
export interface Bibelstelle { buch: number; von: number; bis: number; text: string }

/** `suche`: Groß- und Kleinschreibung egal, auch mehrdeutige Abkürzungen gelten. Im Zweifel wird eine Stelle eher übersehen als falsch gezeigt. */
export function bibelstellen(text: string, suche = false): Bibelstelle[] {
  const r: Bibelstelle[] = [];
  for (const m of text.matchAll(suche ? LOCKER : GENAU)) {
    const [ganz, davor, name, k1, v1, z1, z2] = m as unknown as string[];
    const kurz = klein(name!), buch = NACH.get(kurz);
    if (buch === undefined) continue;
    const anfang = m.index + davor!.length;
    let ende = m.index + ganz!.length, rest = text.slice(ende);
    const weiter = (n: number) => { ende += n; rest = rest.slice(n); };
    if (!suche && MEHRDEUTIG.has(kurz)) {
      if (!v1 && !(AUCH_KAPITEL.has(kurz) && !ganz!.includes('.') && !HAUPTWORT.test(rest))) continue;
      if (v1 && (MENGE.test(rest) || (WOERTER.has(kurz) && /[,:]\s/.test(ganz!)))) continue;
    }
    const max = KAPITEL[buch]!;
    const dazu = (k: string, v: string | undefined, b1: string | undefined, b2: string | undefined): number => {
      let kap = Number(k), vers = v ? Number(v) : 0, z = b1 ? Number(b1) : 0;
      // Der Judasbrief hat nur ein Kapitel: „Jud 5“ und „Phlm 8–20“ sind Verse.
      if (max === 1 && !vers && kap > 1) { vers = kap; kap = 1; }
      else if (!vers && z > max) z = 0;
      if (kap < 1 || kap > max || vers > VERSE) return 0;
      const von = kap * 1000 + vers;
      // „3,21–31“ endet im selben Kapitel, „3,21–4,25“ und „3–5“ in einem anderen.
      let bis = b2 && z <= max ? z * 1000 + Number(b2) : z && !b2 ? (vers ? kap * 1000 + z : z * 1000 + 999) : vers ? von : von + 999;
      if (bis < von) bis = vers ? von : von + 999;
      const folgende = vers && bis === von ? FOLGENDE.exec(rest) : null;
      if (folgende) { bis = folgende[1] === 'f' ? von + 1 : kap * 1000 + 999; weiter(folgende[0].length - Number(folgende[0].endsWith('.'))); }
      r.push({ buch, von, bis, text: '' });
      return kap;
    };
    const erste = r.length;
    let kapitel = dazu(k1!, v1, z1, z2);
    while (kapitel && v1) {
      const v = WEITERE_VERSE.exec(rest), k = v ? null : WEITERES_KAPITEL.exec(rest), n = v ?? k;
      if (!n) break;
      if (k && (MENGE.test(rest.slice(n[0].length)) || Number(k[1]) > max)) break;
      weiter(n[0].length);
      kapitel = v ? dazu(String(kapitel), v[1], v[2], undefined) : dazu(k![1]!, k![2], k![3], k![4]);
    }
    if (r[erste]) r[erste].text = text.slice(anfang, ende).trim();
  }
  return r;
}
export const beruehrt = (a: Bibelstelle, b: Bibelstelle) => a.buch === b.buch && a.von <= b.bis && b.von <= a.bis;

export const BUCHZAHL = BUECHER.length;
/** Nummer des Buchs zu einer Abkürzung oder einem Namen */
export const buchZu = (name: string) => NACH.get(klein(name));
/** „Röm“, wie es in den Notizen steht */
export const buchKurz = (buch: number) => BUECHER[buch]![0];
/** „Röm“ oder „Rom“, nur für die Anzeige */
export const buchKuerzel = (buch: number) => (englisch() ? ENGLISCH[buch]![0] : buchKurz(buch));
/** „Römer“, „1. Samuel“: Namen wie in der Elberfelder. Bei manchen ist schon die Abkürzung der Name. */
export const buchName = (buch: number) => (englisch() ? ENGLISCH[buch]![1] : ['Rut', 'Esra', 'Joel', 'Jona'].includes(buchKurz(buch)) ? buchKurz(buch) : buchKurz(buch) === 'Ps' ? 'Psalmen' : BUECHER[buch]![1]!.replace(/^(\d) /, '$1. '));
const NAME = new RegExp(`(^|[^\\p{L}\\p{N}])(${NAMEN})(?!\\p{L})`, 'giu');
const mitNamen = (text: string, name: (buch: number) => string) => text.replace(NAME, (_, davor: string, x: string) => `${davor}${name(buchZu(x)!)}`);
/** Auf Englisch „Rom 3:21; 1 Cor 13“ statt „Röm 3,21; 1 Kor 13“, nur für die Anzeige. Für reine Stellenangaben, nicht für Fließtext. */
export const zeigeStellen = (text: string) => (englisch() ? mitNamen(text, buchKuerzel).replace(/(\d),(?=\d)/g, '$1:') : text);
/** Das Gegenstück: In den Notizen stehen immer die deutschen Abkürzungen. */
export const zumSpeichern = (text: string) => (englisch() ? mitNamen(text, buchKurz).replace(/(\d)\s?:\s?(?=\d)/g, '$1,') : text);
export const kapitelzahl = (buch: number) => KAPITEL[buch]!;

/** Wie viele Notizen ein Kapitel nennen. Schlüssel ist Buch × 1000 + Kapitel. Eine Bibelnotiz zu einem ganzen Buch meint keines davon. */
export function jeKapitel(notizen: Bibelstelle[][]): Map<number, number> {
  const je = new Map<number, number>();
  for (const stellen of notizen) {
    const kapitel = new Set<number>();
    const einzeln = stellen.filter((s) => s.text || KAPITEL[s.buch] === 1 || s.von > 1000 || s.bis < KAPITEL[s.buch]! * 1000 + 999);
    for (const s of einzeln) for (let k = Math.floor(s.von / 1000); k <= Math.floor(s.bis / 1000); k++) kapitel.add(s.buch * 1000 + k);
    for (const x of kapitel) je.set(x, (je.get(x) ?? 0) + 1);
  }
  return je;
}
/** „Röm 3“, für die Anzeige */
export const kapitelText = (x: number) => `${buchKuerzel(Math.floor(x / 1000))} ${x % 1000}`;
/** Alle vorkommenden Kapitel in biblischer Reihenfolge, z. B. „Röm 3“ mit Anzahl der Notizen. */
export const bibelkapitel = (notizen: Bibelstelle[][]): { name: string; anzahl: number }[] =>
  [...jeKapitel(notizen)].sort((a, b) => a[0] - b[0]).map(([x, anzahl]) => ({ name: kapitelText(x), anzahl }));
