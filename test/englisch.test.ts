import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { setzeSprache, tr } from '../src/sprache.ts';
import { EN } from '../src/englisch.ts';
import * as bibel from '../src/bibel.ts';
import * as b from '../src/bibellesen.ts';
import * as k from '../src/kern.ts';
import { liesInhalt } from '../src/inhalt.ts';
import * as n from '../src/notizen.ts';
import * as q from '../src/quelle.ts';
import * as z from '../src/bibelzeit.ts';
import { liesStrichliste, strichName } from '../src/strichliste.ts';
import { abschrift, auftrag, liesAbschrift, strichauftrag } from '../src/scan.ts';
import { beispiel } from '../vorschau/beispiel.ts';

afterEach(() => setzeSprache('de'));
const platzhalter = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort();

/** Alle deutschen Texte in tr('…') und tr`…`, wie sie im Wörterbuch stehen müssen */
function texte(code: string): string[] {
  const r: string[] = [];
  for (const m of code.matchAll(/(?<![\w.])tr\('((?:[^'\\]|\\.)*)'\)/g)) r.push(JSON.parse(`"${m[1]!.replace(/\\'/g, "'").replace(/"/g, '\\"')}"`));
  for (const m of code.matchAll(/(?<![\w.])tr`/g)) {
    let i = m.index + m[0].length, text = '', nr = 0;
    while (code[i] !== '`') {
      if (code[i] === '\\') { text += JSON.parse(`"${code[i + 1] === 'u' ? code.slice(i, i + 6) : code.slice(i, i + 2)}"`); i += code[i + 1] === 'u' ? 6 : 2; continue; }
      if (code[i] !== '$' || code[i + 1] !== '{') { text += code[i++]; continue; }
      // Eingesetzte Werte überspringen, auch mit Text darin
      for (const offen = ['}']; offen.length;) {
        i = offen.length === 1 && code[i] === '$' ? i + 2 : i;
        const c = code[i++]!, ende = offen.at(-1)!;
        if (c === '\\') i++;
        else if (c === ende) offen.pop();
        else if (ende === '`') { if (c === '$' && code[i] === '{') { i++; offen.push('}'); } }
        else if (ende === '}') { if (c === '{') offen.push('}'); else if (c === "'" || c === '`') offen.push(c); }
      }
      text += `{${nr++}}`;
    }
    r.push(text);
  }
  return r;
}

test('Jeder Text hat eine englische Fassung mit denselben Platzhaltern', () => {
  const alle = readdirSync('src').filter((x) => x.endsWith('.ts') && x !== 'sprache.ts').flatMap((x) => texte(readFileSync(`src/${x}`, 'utf8')));
  assert.ok(alle.length > 800, String(alle.length));
  assert.deepEqual([...new Set(alle)].filter((x) => /\p{L}{2}/u.test(x.replace(/\{\d+\}/g, '')) && !(x in EN)), []);
  for (const [de, en] of Object.entries(EN)) {
    assert.deepEqual(platzhalter(en), platzhalter(de), de);
    assert.deepEqual([/^\s/.test(en), /\s$/.test(en)], [/^\s/.test(de), /\s$/.test(de)], de);
    assert.doesNotMatch(en, /[äöüßÄÖÜ„]/, de);
  }
});

/** Die Texte einer Konstante aus einer Datei, die sich ohne Obsidian nicht laden lässt */
function feste(datei: string, name: string): string[] {
  const m = new RegExp(`const ${name}\\b[^=]*= (.*?);(?:\\n| //)`, 's').exec(readFileSync(`src/${datei}.ts`, 'utf8'));
  const r = [...m![1]!.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1]!.replace(/\\n/g, '\n'));
  assert.ok(r.length, name);
  return r;
}

test('Auch Texte aus festen Listen sind übersetzt', () => {
  const zeiten = [z.AT, z.AT_LANG, z.NT].flatMap((t) => [...t.epochen.map((x) => x[0]), ...t.ereignisse.map((x) => x[0])]);
  const buecher = Array.from({ length: bibel.BUCHZAHL }, (_, i) => z.buchzeit(i)).flatMap((x) => [x.wer, x.dazu]);
  const listen = [...zeiten, ...buecher, ...b.GRUPPEN.map((g) => g.name), ...b.KARTEN.map((x) => x[1]), ...Object.values(b.LEGENDE).flat(), ...b.VORLAGEN.map((v) => v.name),
    ...q.WERKARTEN.map((x) => x[1]), ...q.VERLAGSFELDER.map((x) => x[1]), ...k.STAENDE, ...n.ARTEN, ...Object.values(n.MEHRZAHL), ...feste('buchfelder', 'VORSCHLAEGE'), ...feste('buchfelder', 'AUTOR'),
    ...feste('planen', 'LEHRSTUECKE'), ...feste('kalender', 'WOCHENTAGE'), ...feste('kalender', 'MONATE'), ...feste('bibelansicht', 'MONATE'), ...feste('notizdialog', 'HINWEISE')];
  assert.deepEqual(listen.filter((x) => x && /\p{L}/u.test(x) && !(x in EN)), []);
});

test('Umschalten und Rückfall auf Deutsch', () => {
  assert.equal(tr('Kapitel¦eins'), 'Kapitel');
  assert.equal(tr`${3} Notizen`, '3 Notizen');
  setzeSprache('en');
  assert.equal(tr('Kapitel¦eins'), 'Chapter');
  assert.equal(tr`${3} Notizen`, '3 notes');
  assert.equal(tr('Gibt es nicht¦x'), 'Gibt es nicht');
  assert.equal(tr`Gibt es ${1} nicht`, 'Gibt es 1 nicht');
});

test('Englische Bibelstellen lesen', () => {
  const finde = (t: string) => bibel.bibelstellen(t).map((x) => [bibel.buchKurz(x.buch), x.von, x.bis]);
  assert.deepEqual(finde('John 3:16; Rom 3:21-31, 1 Cor 13 and 2 Kings 5:1'), [['Joh', 3016, 3016], ['Röm', 3021, 3031], ['1 Kor', 13000, 13999], ['2 Kön', 5001, 5001]]);
  assert.deepEqual(finde('Song of Songs 2:1, Jas 1:5, 1 John 4:8, Exod 3'), [['Hld', 2001, 2001], ['Jak', 1005, 1005], ['1 Joh', 4008, 4008], ['Ex', 3000, 3999]]);
  assert.deepEqual(finde('In Rom 3 Tage, Mark 2 apples, John 2 times, Job 3 people, Song 3'), []);
});

test('Englisch anzeigen, deutsch speichern', () => {
  const stellen = ['Röm 3,21; 1 Kor 13; Joh 1,1–18', 'Mk; Röm 1–8 + Ps', 'Gen–Mal + Mt–Offb'];
  assert.deepEqual(stellen.map(bibel.zeigeStellen), stellen);
  assert.equal(bibel.zumSpeichern('John 3:16'), 'John 3:16');
  setzeSprache('en');
  assert.deepEqual(stellen.map(bibel.zeigeStellen), ['Rom 3:21; 1 Cor 13; John 1:1–18', 'Mark; Rom 1–8 + Ps', 'Gen–Mal + Matt–Rev']);
  assert.deepEqual(stellen.map((x) => bibel.zumSpeichern(bibel.zeigeStellen(x))), stellen);
  assert.equal(b.stellenText(b.liesStellen('John 3:16; Rom').stellen), 'Joh 3,16; Röm');
  for (let i = 0; i < bibel.BUCHZAHL; i++) assert.deepEqual([bibel.buchZu(bibel.buchKuerzel(i)), bibel.buchZu(bibel.buchName(i)), bibel.buchZu(bibel.buchKurz(i))], [i, i, i]);
  assert.deepEqual(liesStrichliste('Rom: 5\nPs 23 ||||\nJohn 3:16 12x\nNT: 2').striche.map((s) => [strichName(s), s.mal]), [['Rom', 5], ['Ps 23', 4], ['John 3:16', 12], ['New Testament', 2]]);
});

test('Die Notizen sind in beiden Sprachen gleich', () => {
  const text = beispiel('2026-12-24'), stellen = b.liesStellen('Joh 3,16; Röm 1–3').stellen;
  const schreibe = () => {
    const buch = k.parseBuch(text), abschnitt = buch.abschnitte[0]!.titel;
    const sitzung = { datum: '2026-12-24', zeit: '20:00', minuten: 25, seiten: { von: 9, bis: 12 }, abschnitt };
    return [k.trageEin(text, sitzung), k.neueRunde(text, '2026-12-24', { fertig: '2026-12-23', bewertung: 4, fazit: 'Gut' }), JSON.stringify(buch),
      b.trageLesungEin(b.BIBELDATEI, { datum: '2026-12-24', minuten: 0, stellen }), b.setzeStriche(b.BIBELDATEI, [{ stellen, neu: (x) => x + 3 }], () => true),
      b.setzeBibelplan(b.BIBELDATEI, [], { name: 'Plan', von: '2026-12-24', bis: '2027-01-24', text: 'Gen–Mal + Mt–Offb', neuAb: '' }),
      ...n.ARTEN.flatMap((art) => [null, 9].map((seite) => n.fuegeNotizEin('', { seite, art, kapitel: abschnitt, text: 'Text', datum: '2026-12-24', quelle: '', bibel: 'Röm 3,28' })))];
  };
  const deutsch = schreibe();
  setzeSprache('en');
  assert.deepEqual(schreibe(), deutsch);
});

test('Scan-Aufträge folgen der Sprache, die Antworten werden in beiden gelesen', () => {
  const alle = () => [auftrag('alles'), auftrag('haupt'), abschrift(), strichauftrag()];
  const deutsch = alle();
  setzeSprache('en');
  const englisch = alle();
  for (const [i, x] of englisch.entries()) {
    assert.notEqual(x, deutsch[i]);
    assert.doesNotMatch(x, /[äöüß„]|KEIN|\bSeite\b/);
    assert.equal(x.split('\n').length, deutsch[i]!.split('\n').length);
  }
  for (const z of ['a. Baptism 190', '2. Doctrine of God 55', 'Preface p. IX', '# Part 1', 'Baptism 190?', 'End 243']) assert.ok(englisch.some((x) => x.includes(`“${z}”`)), z);
  // Auch nach dem Zurückschalten
  for (const s of ['en', 'de'] as const) {
    setzeSprache(s);
    const inhalt = liesInhalt('# Part 1\nPreface p. IX\n1. Doctrine of God 55\na. Baptism 190?\nEnd 243');
    assert.deepEqual(inhalt.zeilen.map((z) => [z.titel, z.teil, z.von]), [['Part 1', true, null], ['Preface', false, k.liesZahl('IX')], ['1. Doctrine of God', false, 55], ['a. Baptism', false, 190]]);
    assert.equal(inhalt.ende, 243);
    assert.deepEqual(liesAbschrift('By faith alone.\n\nPage 123'), { text: 'By faith alone.', seite: '123' });
    const liste = liesStrichliste('Rom: 5\nPs 23: 12\nJohn 3:16: 2\nHab: ?');
    assert.deepEqual([liste.striche.map((x) => x.mal), liste.unklar], [[5, 12, 2], ['Hab: ?']]);
  }
});

test('Keine verwaisten Übersetzungen', () => {
  const code = readdirSync('src').filter((x) => x.endsWith('.ts') && x !== 'englisch.ts').map((x) => readFileSync(`src/${x}`, 'utf8'));
  const da = new Set([...code.flatMap(texte), ...code.flatMap((c) => [...c.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1]!.replace(/\\n/g, '\n').replace(/\\u00a0/g, '\u00a0')))]);
  assert.deepEqual(Object.keys(EN).filter((x) => !da.has(x)), []);
});

test('Einzahl und Namen, die vom Plugin stammen', () => {
  assert.deepEqual([k.mitWort(1), k.mitWort(2, 'Nr.'), k.kapitelText(1), k.lesezeitzahl(1), k.tageText(1)], ['1\u00a0Seite', '2\u00a0Nummern', '1\u00a0Kapitel', '1 Lesezeit', '1\u00a0Tag']);
  setzeSprache('en');
  assert.deepEqual([k.mitWort(1), k.mitWort(2), k.kapitelText(1), k.kapitelText(2), k.lesezeitzahl(1), k.tageText(1)], ['1\u00a0page', '2\u00a0pages', '1\u00a0chapter', '2\u00a0chapters', '1 session', '1\u00a0day']);
  assert.deepEqual(['Ganzes Buch', 'Ganzer Aufsatz', 'Vorspann', 'Gotteslehre'].map(k.kapitelwort), ['Whole book', 'Whole article', 'Front matter', 'Gotteslehre']);
  assert.deepEqual(['Muster, Eva', 'Muster, Eva; Beispiel, Max', 'Muster, Eva et al.'].map(q.alsHg), ['Muster, Eva (ed.)', 'Muster, Eva; Beispiel, Max (eds.)', 'Muster, Eva et al. (eds.)']);
  const quelle = { ...q.OHNE_ANGABEN, titel: 'Gnade', autor: 'Muster, Eva; Beispiel, Max (Hg.)', isbn: '', doi: '', werkart: '' as const, jahr: '2005' };
  assert.equal(q.zitation(quelle), 'Muster, Eva; Beispiel, Max (eds.): Gnade, 2005');
});
