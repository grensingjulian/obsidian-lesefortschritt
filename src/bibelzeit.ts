// Zeittafel der biblischen Bücher nach traditioneller Datierung: früher Auszug (1446 v. Chr.), Verfasser nach der Überlieferung.
// Viele Jahre sind ungefähr, Studienbibeln weichen um einige Jahre voneinander ab. Jahre vor Christus sind negativ.
import { buchZu } from './bibel.ts';

export type Spanne = [von: number, bis: number];
export interface Buchzeit {
  /** Verfasser nach der Überlieferung, '' wenn die Bibel und die Überlieferung keinen sicher nennen */
  wer: string;
  /** Wovon das Buch erzählt */
  inhalt?: Spanne;
  /** Wann es geschrieben wurde, bei Propheten samt der Zeit ihres Wirkens */
  schrift: Spanne;
  /** Auch die Überlieferung ist hier unsicher. */
  vage?: true;
  /** Zusatz zur Zeit */
  dazu?: string;
}
const MOSE: Spanne = [-1446, -1406];
const ZEITEN: Record<string, Buchzeit> = {
  Gen: { wer: 'Mose', inhalt: [-2166, -1805], schrift: MOSE, dazu: 'Kap. 1–11 reichen bis zur Schöpfung zurück, der Balken beginnt mit Abraham' },
  Ex: { wer: 'Mose', inhalt: [-1805, -1445], schrift: MOSE }, Lev: { wer: 'Mose', inhalt: [-1445, -1444], schrift: MOSE },
  Num: { wer: 'Mose', inhalt: [-1444, -1406], schrift: MOSE }, Dtn: { wer: 'Mose', inhalt: [-1407, -1406], schrift: [-1407, -1406] },
  Jos: { wer: 'Josua', inhalt: [-1406, -1375], schrift: [-1400, -1370] }, Ri: { wer: 'Samuel', inhalt: [-1375, -1050], schrift: [-1050, -1000] },
  Rut: { wer: 'Samuel', inhalt: [-1130, -1100], schrift: [-1050, -1000], vage: true },
  '1 Sam': { wer: 'Samuel, Nathan und Gad', inhalt: [-1105, -1010], schrift: [-1010, -930] }, '2 Sam': { wer: 'Nathan und Gad', inhalt: [-1010, -970], schrift: [-1010, -930] },
  '1 Kön': { wer: 'Jeremia', inhalt: [-970, -853], schrift: [-560, -540] }, '2 Kön': { wer: 'Jeremia', inhalt: [-853, -561], schrift: [-560, -540] },
  '1 Chr': { wer: 'Esra', inhalt: [-1010, -970], schrift: [-450, -430], dazu: 'die Stammbäume am Anfang reichen bis Adam zurück' }, '2 Chr': { wer: 'Esra', inhalt: [-970, -538], schrift: [-450, -430] },
  Esra: { wer: 'Esra', inhalt: [-538, -457], schrift: [-457, -440] }, Neh: { wer: 'Nehemia', inhalt: [-445, -432], schrift: [-432, -425] },
  Tob: { wer: '', inhalt: [-722, -660], schrift: [-225, -175], vage: true }, Jdt: { wer: '', inhalt: [-590, -580], schrift: [-150, -100], vage: true },
  Est: { wer: '', inhalt: [-483, -473], schrift: [-470, -440] },
  '1 Makk': { wer: '', inhalt: [-175, -134], schrift: [-130, -100] }, '2 Makk': { wer: '', inhalt: [-180, -161], schrift: [-124, -100], dazu: 'eine Kurzfassung des Werks Jasons von Kyrene' },
  Ijob: { wer: '', inhalt: [-2100, -1900], schrift: [-1000, -900], vage: true, dazu: 'Ijob selbst lebte wohl in der Zeit der Erzväter' },
  Ps: { wer: 'David und anderen', schrift: [-1010, -430], dazu: 'Ps 90 wird Mose zugeschrieben und wäre älter' },
  Spr: { wer: 'Salomo und anderen', schrift: [-970, -700], dazu: 'ab Kap. 25 unter Hiskija gesammelt' },
  Koh: { wer: 'Salomo', schrift: [-940, -931] }, Hld: { wer: 'Salomo', schrift: [-970, -950] },
  Weish: { wer: 'Salomo', schrift: [-100, -30], vage: true }, Sir: { wer: 'Jesus Sirach', schrift: [-190, -175] },
  Jes: { wer: 'Jesaja', schrift: [-740, -681] }, Jer: { wer: 'Jeremia', schrift: [-627, -580] }, Klgl: { wer: 'Jeremia', schrift: [-586, -580] },
  Bar: { wer: 'Baruch', schrift: [-582, -570], vage: true }, Ez: { wer: 'Ezechiel', schrift: [-593, -571] }, Dan: { wer: 'Daniel', inhalt: [-605, -535], schrift: [-605, -530] },
  Hos: { wer: 'Hosea', schrift: [-755, -715] }, Joel: { wer: 'Joel', schrift: [-835, -796], vage: true }, Am: { wer: 'Amos', schrift: [-760, -750] },
  Obd: { wer: 'Obadja', schrift: [-848, -841], vage: true, dazu: 'andere setzen ihn kurz nach 586 v. Chr. an' }, Jona: { wer: 'Jona', schrift: [-785, -760] },
  Mi: { wer: 'Micha', schrift: [-735, -700] }, Nah: { wer: 'Nahum', schrift: [-663, -612] }, Hab: { wer: 'Habakuk', schrift: [-609, -605] }, Zef: { wer: 'Zefanja', schrift: [-640, -622] },
  Hag: { wer: 'Haggai', schrift: [-520, -519] }, Sach: { wer: 'Sacharja', schrift: [-520, -480] }, Mal: { wer: 'Maleachi', schrift: [-440, -430] },
  Mt: { wer: 'Matthäus', inhalt: [-5, 30], schrift: [50, 60] }, Mk: { wer: 'Johannes Markus', inhalt: [26, 30], schrift: [55, 60] },
  Lk: { wer: 'Lukas', inhalt: [-6, 30], schrift: [58, 61] }, Joh: { wer: 'Johannes', inhalt: [26, 30], schrift: [85, 90], dazu: 'der Anfang blickt vor die Schöpfung zurück' },
  Apg: { wer: 'Lukas', inhalt: [30, 62], schrift: [61, 63] },
  Röm: { wer: 'Paulus', schrift: [57, 57] }, '1 Kor': { wer: 'Paulus', schrift: [55, 55] }, '2 Kor': { wer: 'Paulus', schrift: [56, 56] }, Gal: { wer: 'Paulus', schrift: [48, 49] },
  Eph: { wer: 'Paulus', schrift: [60, 62] }, Phil: { wer: 'Paulus', schrift: [61, 62] }, Kol: { wer: 'Paulus', schrift: [60, 62] },
  '1 Thess': { wer: 'Paulus', schrift: [50, 51] }, '2 Thess': { wer: 'Paulus', schrift: [51, 52] }, '1 Tim': { wer: 'Paulus', schrift: [62, 64] }, '2 Tim': { wer: 'Paulus', schrift: [64, 67] },
  Tit: { wer: 'Paulus', schrift: [62, 64] }, Phlm: { wer: 'Paulus', schrift: [60, 62] },
  Hebr: { wer: '', schrift: [64, 69], vage: true }, Jak: { wer: 'Jakobus, dem Bruder Jesu', schrift: [45, 49] }, '1 Petr': { wer: 'Petrus', schrift: [62, 64] }, '2 Petr': { wer: 'Petrus', schrift: [64, 67] },
  '1 Joh': { wer: 'Johannes', schrift: [85, 95] }, '2 Joh': { wer: 'Johannes', schrift: [85, 95] }, '3 Joh': { wer: 'Johannes', schrift: [85, 95] },
  Jud: { wer: 'Judas, dem Bruder Jesu', schrift: [65, 80] }, Offb: { wer: 'Johannes', schrift: [94, 96] },
};
const NACH = new Map(Object.entries(ZEITEN).map(([kurz, z]) => [buchZu(kurz)!, z]));
export const buchzeit = (buch: number): Buchzeit => NACH.get(buch)!;

export type Zeitart = 'passend' | 'schrift';
/** Erzählende Bücher nach dem, wovon sie erzählen. Bei Propheten, Weisheit und Briefen sagt die Entstehung mehr. */
export const spanne = (buch: number, erzaehlt: boolean): Spanne => { const z = buchzeit(buch); return (erzaehlt && z.inhalt) || z.schrift; };

const jahr = (j: number) => (j < 0 ? `${-j} v.\u00a0Chr.` : `${j} n.\u00a0Chr.`);
export const spanneText = ([a, b]: Spanne) => (b - a <= 1 ? `um ${jahr(a)}` : a < 0 && b < 0 ? `${-a}–${jahr(b)}` : a > 0 ? `${a}–${jahr(b)}` : `${jahr(a)} – ${jahr(b)}`);

export interface Zeitteil {
  name: string;
  /** Eckpunkte der Achse: Jahr und Stelle in Pixeln. Dazwischen ist sie gleichmäßig. */
  achse: [number, number][];
  striche: number[];
  epochen: [string, number, number][];
  ereignisse: [string, number][];
}
export const AT: Zeitteil = {
  name: 'Altes Testament',
  // Vor dem Auszug steht wenig, dort ist die Achse gestaucht.
  achse: [[-2200, 0], [-1460, 190], [-400, 1300]],
  striche: [-2000, -1700, -1400, -1300, -1200, -1100, -1000, -900, -800, -700, -600, -500, -400],
  epochen: [['Erzväter', -2166, -1876], ['In Ägypten', -1876, -1446], ['Wüste', -1446, -1406], ['Landnahme und Richter', -1406, -1050], ['Könige in Israel', -1050, -931], ['Geteiltes Reich: Israel und Juda', -931, -586], ['Exil', -586, -538], ['Rückkehr', -538, -400]],
  ereignisse: [['Auszug aus Ägypten', -1446], ['Bau des Tempels', -966], ['Reichsteilung', -931], ['Fall Samarias', -722], ['Fall Jerusalems', -586], ['Rückkehr aus Babel', -538], ['Mauerbau', -445]],
};
/** Mit Spätschriften reicht das Alte Testament bis kurz vor Christus. */
export const AT_LANG: Zeitteil = { ...AT, achse: [...AT.achse, [-20, 1700]], striche: [...AT.striche, -300, -200, -100],
  epochen: [...AT.epochen.slice(0, -1), ['Rückkehr, persische Zeit', -538, -332], ['Griechische Zeit', -332, -63]], ereignisse: [...AT.ereignisse, ['Makkabäeraufstand', -167]] };
export const NT: Zeitteil = {
  name: 'Neues Testament', achse: [[-10, 0], [100, 940]], striche: [-1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  epochen: [['Leben Jesu', -5, 30], ['Die frühe Gemeinde', 30, 100]],
  ereignisse: [['Geburt Jesu', -5], ['Taufe Jesu', 26], ['Tod und Auferstehung', 30], ['Erste Missionsreise', 46], ['Paulus in Rom', 60], ['Tempel zerstört', 70]],
};

/** Stelle eines Jahres auf der Achse in Pixeln */
export function stelle(t: Zeitteil, j: number): number {
  const i = Math.max(1, t.achse.findIndex(([x]) => x >= j)), [a, x] = t.achse[i - 1]!, [b, y] = t.achse[i]!;
  return x + ((Math.min(b, Math.max(a, j)) - a) / (b - a)) * (y - x);
}

export interface Balken { links: number; breite: number; /** Schrift im Balken, rechts oder links davon */ schrift: 'in' | 'rechts' | 'links'; zeile: number }
/** Legt Balken samt Beschriftung in so wenige Zeilen, wie ohne Überschneiden gehen. Früh beginnende zuerst. */
export function ordne(spannen: Spanne[], texte: string[], t: Zeitteil, jeZeichen = 7): { balken: Balken[]; zeilen: number } {
  const ende: number[] = [], balken: Balken[] = [], gesamt = t.achse.at(-1)![1];
  const reihenfolge = spannen.map((_, i) => i).sort((a, b) => spannen[a]![0] - spannen[b]![0] || spannen[b]![1] - spannen[a]![1] || a - b);
  for (const i of reihenfolge) {
    const [a, b] = spannen[i]!, links = stelle(t, a), breite = Math.max(8, stelle(t, b) - links), platz = texte[i]!.length * jeZeichen + 10;
    const schrift = breite >= platz ? 'in' : links + breite + platz <= gesamt ? 'rechts' : 'links';
    const von = schrift === 'links' ? links - platz : links, bis = links + breite + (schrift === 'rechts' ? platz : 0);
    let zeile = ende.findIndex((x) => x <= von);
    if (zeile < 0) zeile = ende.length;
    ende[zeile] = bis + 6;
    balken[i] = { links, breite, schrift, zeile };
  }
  return { balken, zeilen: ende.length };
}
