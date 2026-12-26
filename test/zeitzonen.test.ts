// Lesen auf Reisen: Was zuletzt war, entscheidet der echte Zeitpunkt, welcher Tag es war, die Ortszeit.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../src/kern.ts';
import * as aw from '../src/auswertung.ts';
import { bearbeiteKapitel } from '../src/inhalt.ts';
import * as l from '../src/lernen.ts';
import * as r from '../src/rueckblick.ts';
import * as z from '../src/zeit.ts';
import { lesezeiten } from '../src/ausgabe.ts';
import { ergaenzeSitzungen, fehlende } from '../src/zwilling.ts';

const TZ = process.env.TZ;
beforeEach(() => z.setzeHeimat('Europe/Vienna'));
after(() => { z.setzeHeimat('UTC'); if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

const BUCH = '---\nlesebuch: true\nseiten: 300\n---\n- [ ] A (ab S. 1)\n- [ ] B (ab S. 101)\n- [ ] C (ab S. 201)\n\n## Leseprotokoll\n';
/** Lesezeit, gestartet zum Zeitpunkt `utc` an einem Ort mit dieser Zone */
function dort(ort: string, utc: string, minuten: number, von: number | null, bis: number | null, abschnitt = 'A'): k.Sitzung {
  process.env.TZ = ort;
  const start = new Date(utc), zone = z.geraeteversatz(start);
  return { ...z.lokal(start, zone), zone, minuten, seiten: von ? { von, bis: bis! } : null, abschnitt };
}
const lies = (...s: k.Sitzung[]) => s.reduce((t, x) => k.bucheSitzung(t, x, null, true), BUCH);
const protokoll = (t: string) => t.split('\n').filter((x) => /^- \d/.test(x));

test('Daheim bleibt die Notiz, wie sie immer war, unterwegs steht der Versatz dabei', () => {
  const t = lies(dort('Europe/Vienna', '2026-12-24T19:00:00Z', 30, 1, 20), dort('America/New_York', '2026-12-26T01:30:00Z', 20, 21, 40), dort('Asia/Tokyo', '2026-12-27T13:00:00Z', 10, null, null));
  assert.deepEqual(protokoll(t), ['- 2026-12-24 20:00 | 30 min | S. 1–20 | A', '- 2026-12-25 20:30 | 20 min | S. 21–40 | A | UTC-05:00', '- 2026-12-27 22:00 | 10 min | – | A | UTC+09:00']);
  const s = k.parseBuch(t).sitzungen;
  assert.deepEqual(s.map((x) => [x.abschnitt, x.zone]), [['A', undefined], ['A', -300], ['A', 540]]);
  assert.deepEqual(s.map((x) => new Date(z.wann(x)).toISOString().slice(0, 16)), ['2026-12-24T19:00', '2026-12-26T01:30', '2026-12-27T13:00']);
  // Version 0.15 erkennt die Zeile weiter als Lesezeit mit Tag, Dauer und Seiten
  assert.match(protokoll(t)[1]!, /^\s*[-*+] (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) \| (\d+) min \| (\S.*?) \| (.+)$/);
});

test('Tag und Beginn gelten dort, wo die Uhr gestartet wurde', () => {
  process.env.TZ = 'Europe/Vienna';
  const start = new Date('2026-12-24T22:30:00Z'), versatz = z.geraeteversatz(start);
  for (const ziel of ['America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
    process.env.TZ = ziel;
    assert.deepEqual(z.lokal(start, versatz), { datum: '2026-12-24', zeit: '23:30' });
  }
  // Uhren aus älteren Versionen haben keine Angabe, dann gilt das Gerät wie bisher
  process.env.TZ = 'Asia/Tokyo';
  assert.deepEqual(z.lokal(start), { datum: '2026-12-25', zeit: '07:30' });
});

test('Nach dem Flug nach Westen zählt die spätere Lesezeit, nicht die spätere Uhrzeit', () => {
  const wien = dort('Europe/Vienna', '2026-12-24T19:00:00Z', 30, 101, 150, 'B'), ny = dort('America/New_York', '2026-12-24T22:00:00Z', 30, 1, 20);
  assert.ok(ny.datum + ny.zeit < wien.datum + wien.zeit);
  const b = k.parseBuch(lies(wien, ny));
  assert.equal(k.weiterlesen(b)!.seite, 21);
  assert.equal(k.lesezeichen(b), 21);
  const andere = k.parseBuch(lies(wien));
  assert.equal(k.aktuelles([{ buch: andere, stand: 'Lese ich' }, { buch: b, stand: 'Lese ich' }])!.buch, b);
  assert.ok(k.zuletzt(b) > k.zuletzt(andere));
});

test('Fertig ist man mit der wirklich letzten Seite', () => {
  // In Kiritimati am 26., danach in Los Angeles noch der 25.
  const t = lies(dort('Pacific/Kiritimati', '2026-12-25T18:00:00Z', 60, 1, 200), dort('America/Los_Angeles', '2026-12-26T04:00:00Z', 60, 201, 300, 'C'));
  const b = k.parseBuch(t);
  assert.deepEqual(b.sitzungen.map((s) => s.datum), ['2026-12-26', '2026-12-25']);
  assert.equal(k.fertigLaut(b), '2026-12-25');
});

test('Über die Datumsgrenze nach Osten: Der ausgefallene Tag bricht keine Reihe', () => {
  const vor = [dort('America/Los_Angeles', '2026-12-23T20:00:00Z', 30, 1, 10), dort('America/Los_Angeles', '2026-12-24T23:00:00Z', 30, 11, 20)];
  const da = dort('Pacific/Kiritimati', '2026-12-25T20:00:00Z', 30, 21, 30);
  assert.deepEqual([...vor, da].map((s) => s.datum), ['2026-12-23', '2026-12-24', '2026-12-26']);
  process.env.TZ = 'Pacific/Kiritimati';
  const danach = new Date('2026-12-25T21:00:00Z'), gelandet = new Date('2026-12-25T15:00:00Z');
  assert.deepEqual(r.lesereihe([...vor, da], danach), { jetzt: 3, laengste: 3, heute: true });
  // Schon vor der ersten Lesezeit dort
  assert.equal(r.lesereihe(vor, gelandet).jetzt, 2);
  const ziel: r.Ziel = { thema: '', minuten: 30, je: 'tag' }, buecher = [{ themen: [], buch: k.parseBuch(lies(...vor, da)), fertige: [], notizen: [] }];
  assert.equal(r.zielstand(ziel, buecher, '2026-12-26').folge, 3);
  assert.equal(r.zielstand(ziel, [{ themen: [], buch: k.parseBuch(lies(...vor)) }], '2026-12-26', r.freieTage(vor, gelandet)).folge, 2);
  assert.equal(r.jahr(buecher, '2026').serie, 3);
  // Ohne Zonenwechsel bleibt ein ausgelassener Tag eine Lücke, auch bei weniger als 24 Stunden über die Sommerzeit
  z.setzeHeimat('Pacific/Kiritimati');
  assert.equal(r.lesereihe([{ ...vor[1]!, zone: undefined }, da], danach).laengste, 1);
});

test('Über die Datumsgrenze nach Westen: Lesezeit von „morgen“ zählt zu den letzten Tagen', () => {
  const kir = ['2026-12-23', '2026-12-24', '2026-12-25'].map((d) => dort('Pacific/Kiritimati', `${d}T17:00:00Z`, 30, 1, 100)); // 24. bis 26. um 7 Uhr
  process.env.TZ = 'America/Los_Angeles';
  const jetzt = new Date('2026-12-26T02:00:00Z'), heute = z.lokal(jetzt).datum;
  assert.equal(heute, '2026-12-25');
  assert.equal(z.stichtag(kir, jetzt), '2026-12-26');
  assert.equal(r.lesereihe(kir, jetzt).jetzt, 3);
  assert.equal(aw.summe(aw.minutenJeTag(kir), aw.letzteTage(z.stichtag(kir, jetzt), 7)), 90);
  // Wiederholen: nicht erst in zwei Tagen
  const buch = k.parseBuch(k.setzeStatus(lies(kir[2]!), 'A', '>'));
  assert.equal(l.wiederholungen([{ buch }], heute)[0]!.faellig, '2026-12-26');
  // Eine wirklich in der Zukunft eingetragene Zeit verschiebt nichts
  assert.equal(z.stichtag([{ datum: '2026-12-26', zeit: '20:00', zone: -480 }], jetzt), heute);
});

test('Mit der Uhr Gelesenes gehört zum laufenden Durchgang, auch mit einem Datum davor', () => {
  const eins = k.neueRunde(lies(dort('Europe/Vienna', '2026-12-20T19:00:00Z', 60, 1, 300)), '2026-12-25', { fertig: '2026-12-20', bewertung: 4, fazit: '' });
  const s = dort('America/New_York', '2026-12-25T03:00:00Z', 30, 1, 40);
  assert.equal(s.datum, '2026-12-24');
  const jetzt = k.parseBuch(k.bucheSitzung(eins, s, null, true));
  assert.deepEqual([jetzt.jetzt.length, k.weiterlesen(jetzt)!.seite, jetzt.abschnitte[0]!.status], [1, 41, '/']);
  // Am selben Tag begonnen und gelesen
  assert.equal(k.parseBuch(k.bucheSitzung(eins, dort('Asia/Tokyo', '2026-12-25T03:00:00Z', 30, 1, 40), null)).jetzt.length, 1);
  // Von Hand nachgetragen gilt weiter das Datum
  assert.equal(k.parseBuch(k.bucheSitzung(eins, { ...s, zone: undefined }, null)).jetzt.length, 0);
});

test('Sommerzeit: Nachgetragenes hat den Versatz von damals, die doppelte Stunde bleibt eindeutig', () => {
  process.env.TZ = 'Europe/Vienna';
  assert.deepEqual([z.geraeteversatz({ datum: '2026-07-01', zeit: '12:00' }), z.geraeteversatz({ datum: '2026-12-01', zeit: '12:00' })], [120, 60]);
  assert.equal(z.vermerk({ datum: '2026-07-01', zeit: '12:00', zone: 120 }), '');
  // Beginn vor der Umstellung, Ende danach: Es zählt die wirkliche Dauer
  const herbst = dort('Europe/Vienna', '2026-10-25T00:30:00Z', 90, 1, 20), danach = dort('Europe/Vienna', '2026-10-25T01:10:00Z', 5, 21, 25);
  assert.deepEqual([herbst.zeit, danach.zeit], ['02:30', '02:10']);
  const b = k.parseBuch(lies(herbst, danach));
  assert.deepEqual(protokoll(lies(herbst, danach)), ['- 2026-10-25 02:30 | 90 min | S. 1–20 | A', '- 2026-10-25 02:10 | 5 min | S. 21–25 | A | UTC+01:00']);
  assert.equal(k.weiterlesen(b)!.seite, 26);
  for (const utc of ['2026-03-29T00:59:00Z', '2026-03-29T01:00:00Z', '2026-06-30T22:00:00Z', '2026-10-25T00:59:00Z', '2026-10-25T01:59:00Z']) {
    assert.equal(z.wann(k.parseBuch(lies(dort('Europe/Vienna', utc, 5, null, null))).sitzungen[0]!), Date.parse(utc), utc);
  }
});

test('Ändern, Umbenennen, Zusammenführen und Ausgeben behalten die Zeitzone', () => {
  const t = lies(dort('America/New_York', '2026-12-26T01:30:00Z', 20, null, null)), [alt] = k.parseBuch(t).sitzungen;
  assert.equal(protokoll(k.aendereSitzung(t, alt!, { ...alt!, minuten: 25 }))[0], '- 2026-12-25 20:30 | 25 min | – | A | UTC-05:00');
  const edits = k.parseBuch(t).abschnitte.map((a) => ({ id: a.id, titel: a.titel === 'A' ? 'Neu' : a.titel, von: a.seiten!.von, weg: false }));
  assert.equal(protokoll(bearbeiteKapitel(t, edits, new Map()).text)[0], '- 2026-12-25 20:30 | 20 min | – | Neu | UTC-05:00');
  const zusammen = ergaenzeSitzungen(BUCH, k.parseBuch(t));
  assert.deepEqual(protokoll(zusammen), protokoll(t));
  assert.deepEqual(fehlende(k.parseBuch(zusammen), k.parseBuch(t)), []);
  const daheim = lies(dort('Europe/Vienna', '2026-12-25T23:00:00Z', 5, null, null));
  const csv = (x: string) => lesezeiten([{ titel: 'T', autor: '', themen: [], buch: k.parseBuch(x) }]).trim().split('\r\n').map((y) => y.split(';'));
  assert.equal(csv(daheim)[0]!.at(-1), 'Einheit');
  // Nach echter Reihenfolge: Wien 26. um 0 Uhr war vor New York 25. um 20:30
  assert.deepEqual(csv(ergaenzeSitzungen(t, k.parseBuch(daheim))).map((x) => [x[0]!.replace('\ufeff', ''), x.at(-1)]), [['Datum', 'Zeitzone'], ['2026-12-26', 'UTC+01:00'], ['2026-12-25', 'UTC-05:00']]);
});

test('Kalender, Tagesziel und „Wann ich lese“ nehmen die Ortszeit', () => {
  const s = dort('Asia/Tokyo', '2026-12-24T22:00:00Z', 60, 1, 10); // dort Freitag, 7 Uhr
  assert.deepEqual([...aw.minutenJeTag([s])], [['2026-12-25', 60]]);
  assert.equal(aw.wochenraster([s])[4]![2], 60);
});

test('Zurückgestellte Geräteuhr ergibt keine negative Dauer', () => {
  const start = Date.parse('2026-12-24T20:00:00Z');
  assert.equal(k.gelaufen({ start }, start - 3600000), 0);
  const pause = k.pauseUmschalten({ start }, start + 600000);
  assert.equal(k.gelaufen(k.pauseUmschalten(pause, start - 3600000), start + 600000), 600000);
});

test('Unbekannte Zone lässt die bisherige stehen', () => {
  z.setzeHeimat('Mars/Olympus');
  assert.equal(z.heimatversatz({ datum: '2026-07-01', zeit: '12:00' }), 120);
});

test('Die Sommerzeit daheim ist kein Flug: Ein ausgelassener Tag bleibt eine Lücke', () => {
  // Samstag 23:40 und Montag 0:10 liegen wegen der Umstellung nur 23,5 Stunden auseinander.
  const s = [dort('Europe/Vienna', '2026-03-28T22:40:00Z', 5, null, null), dort('Europe/Vienna', '2026-03-29T22:10:00Z', 5, null, null)];
  assert.deepEqual(s.map((x) => [x.datum, x.zeit]), [['2026-03-28', '23:40'], ['2026-03-30', '00:10']]);
  assert.equal(z.ausgefallen(s).size, 0);
  assert.equal(z.ausgefallen(k.parseBuch(lies(...s)).sitzungen).size, 0);
});

test('Links auf eine Zeile im Protokoll überstehen Zeitzone, Ändern und Umbenennen', () => {
  const ohne = lies(dort('America/New_York', '2026-12-26T01:30:00Z', 20, null, null), dort('Europe/Vienna', '2026-12-27T19:00:00Z', 30, 1, 20));
  const t = ohne.replace('UTC-05:00', '$& ^abc123').replace('S. 1–20 | A', '$& ^def'), [ny, wien] = k.parseBuch(t).sitzungen;
  assert.deepEqual([ny!.abschnitt, ny!.zone, wien!.abschnitt], ['A', -300, 'A']);
  assert.equal(protokoll(k.aendereSitzung(t, ny!, { ...ny!, minuten: 25 }))[0], '- 2026-12-25 20:30 | 25 min | – | A | UTC-05:00 ^abc123');
  assert.equal(protokoll(k.aendereSitzung(t, wien!, { ...wien!, abschnitt: 'B' }))[1], '- 2026-12-27 20:00 | 30 min | S. 1–20 | B ^def');
  const edits = k.parseBuch(t).abschnitte.map((a) => ({ id: a.id, titel: a.titel === 'A' ? 'Neu' : a.titel, von: a.seiten!.von, weg: false }));
  assert.deepEqual(protokoll(bearbeiteKapitel(t, edits, new Map()).text), ['- 2026-12-25 20:30 | 20 min | – | Neu | UTC-05:00 ^abc123', '- 2026-12-27 20:00 | 30 min | S. 1–20 | Neu ^def']);
});

test('Zusammenführen: Unterwegs Gelesenes bleibt im laufenden Durchgang', () => {
  const eins = k.neueRunde(lies(dort('Europe/Vienna', '2026-12-20T19:00:00Z', 60, 1, 300)), '2026-12-25', { fertig: '2026-12-20', bewertung: 0, fazit: '' });
  const andere = k.bucheSitzung(eins, dort('America/New_York', '2026-12-25T03:00:00Z', 30, 1, 40), null, true); // dort noch der 24.
  assert.equal(ergaenzeSitzungen(eins, k.parseBuch(andere)), andere);
});
