// Neue Buchnotizen und ihre Kapitelliste: Inhaltsverzeichnis lesen, Kapitel ergänzen, umbenennen und löschen. Reine Logik ohne Obsidian.
import type { Verlagsangaben } from './quelle.ts';
import { tr } from './sprache.ts';
import { abdeckung, type Abschnitt, AUFGABE, type Buch, EIGENE, type Einheit, einheitVon, type Format, GANZER, GANZES, koepfe, liesOrt, liesZahl, mitMarken, mitStatus, ort, ortText, parseBuch, PROTOKOLL, type Seiten, seitenText, SITZUNG, spanne, trenneZusatz, UNGETEILT, VORSPANN, zerlege } from './kern.ts';
import { alsTabelle, alsTabellenzeile, istEnde, istKopf, istMarke, liesPaar, liesTabelle, mobilvermerk, type Paar, reihe } from './mobil.ts';
import { BLOCK_ID, zonenname } from './zeit.ts';

export interface Buchdaten extends Partial<Verlagsangaben> { titel?: string; autor?: string; isbn?: string; seiten?: number | null; titelbild?: string; themen?: string[]; format?: Format; doi?: string; werkart?: string }

/** `spanne`: Seiten eines Aufsatzes in der Zeitschrift oder im Sammelband. */
export function neueNotiz(gliederung: string, angaben: Buchdaten = {}, spanne: Seiten | null = null): string {
  const daten = spanne ? { ...angaben, seiten: spanne.bis > 0 ? spanne.bis : null } : angaben;
  const { format, seiten } = daten;
  const einheit = einheitVon(format ?? 'Buch');
  // JSON-Zeichenketten sind gültiges YAML; so stören Doppelpunkte und Anführungszeichen nicht.
  const felder = Object.entries({ ...daten, seiten: einheit === '%' ? null : seiten, format: einheit ? format : null }).filter(([, v]) => (Array.isArray(v) ? v.length : v))
    .map(([n, v]) => `${einheit && n === 'seiten' ? 'nummern' : n}: ${JSON.stringify(v)}`);
  const zeilen = ['---', 'lesebuch: true', ...felder, '---', ''];
  const inhalt = liesInhalt(gliederung, einheit, seiten);
  if (inhalt.zeilen.length) zeilen.push(...inhalt.zeilen.map((z) => alsZeile(z, einheit)));
  else if (daten.werkart) zeilen.push(`- [ ] ${GANZER}${spanne ? ` (${seitenText(spanne)})` : ''}`);
  else zeilen.push(`- [ ] ${GANZES} (ab ${ort(1, einheit)})`);
  if (inhalt.tabelle?.paare.length && !einheit) zeilen.push('', ...alsTabelle(inhalt.tabelle.name, inhalt.tabelle.paare));
  return `${zeilen.join('\n').replace(/\n{3,}/g, '\n\n')}\n\n## ${PROTOKOLL}\n`;
}

// ---------- Inhaltsverzeichnis ----------

interface Inhaltszeile { teil: boolean; titel: string; von: number | null; bis: number | null }
/** `tabelle`: was nach der Marke für zwei Ausgaben steht, samt „Ende“ */
export interface Inhalt { zeilen: Inhaltszeile[]; ende: number | null; hinweise: string[]; tabelle: { name: string; paare: Paar[] } | null }

// „Teil II“ und „Johannes Paul II“ sind Titel, „Vorwort IX“ ist eine Seitenzahl.
const ZAEHLWORT = /(?:^|\s)(?:Teil|Band|Buch|Kapitel|Abschnitt|Abteilung|Artikel|Stufe|Part|Book|Chapter|Volume|Vol\.|Kap\.|Bd\.|Paul|Pius|Leo|Benedikt|Gregor|Innozenz|Urban|Karl|Ludwig|Friedrich|Wilhelm|Heinrich|Otto)$/i;
const TRENNER = '[\\s.…·_,]+';
const AM_ENDE = {
  zahl: new RegExp(`^(.*\\p{L}.*?)${TRENNER}(\\d{1,5})$`, 'u'),
  // Bereiche nur bei Randnummern und römischen Seiten: „Die Jahre 1933-1945“ ist ein Titel.
  nummern: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}(?:Nr\\.\\s*)?(\\d{1,5})(?:\\s*[–—-]\\s*(\\d{1,5}))?$`, 'u'),
  roemisch: new RegExp(`^(.*?\\p{L}.*?)${TRENNER}((?:S\\.|Seite|p\\.|page)\\s*)?([IVXLCD]+|[ivxlcd]+)(?:\\s*[–—-]\\s*([IVXLCD]+|[ivxlcd]+))?$`, 'u'),
};

// Punkte oder „S.“ davor: Das ist sicher eine Seitenzahl, keine Jahreszahl im Titel.
/** „Ende 243“: So weit zählt das Buch. */
const ENDE = /^(?:ende|end)$/i;
const SICHER = /(?:[.…·_]\s*){2,}\d+$|\b(?:S\.|Seite|Nr\.|p\.|page|no\.)\s*\d+$|\)$/;
/** Liest abgetippte oder eingefügte Inhaltsverzeichnisse: „Christologie ..... 301“. `gesamt` ist die letzte Seite des Buchs. */
export function liesInhalt(text: string, einheit: Einheit = '', gesamt: number | null = null): Inhalt {
  const r: Inhalt = { zeilen: [], ende: null, hinweise: [], tabelle: null };
  const grenze = Number(/^[-*+\s]*(?:ende|end)[\s.…]+(\d{1,5})\s*$/im.exec(text)?.[1]) || (einheit === '%' ? 100 : gesamt);
  const kette: { titel: string; von: number }[] = [];
  let letzte = -Infinity, vorspannOffen = '';
  const lies = (z: string): { titel: string; von: number; bis: number | null } | null => {
    const p = liesOrt(z, einheit);
    if (p) return p;
    if (einheit === 'Nr.') {
      const m = AM_ENDE.nummern.exec(z);
      return m && { titel: m[1]!.trim(), von: Number(m[2]), bis: m[3] ? Number(m[3]) : null };
    }
    const m = AM_ENDE.zahl.exec(z.replace(/,?\s+(?:S\.|Seite|p\.|page)\s*(\d+)$/, ' $1'));
    if (m) return { titel: m[1]!.trim(), von: Number(m[2]), bis: null };
    const x = einheit ? null : AM_ENDE.roemisch.exec(z);
    if (!x) return null;
    const von = liesZahl(x[3]!), bis = x[4] ? liesZahl(x[4]) : null, titel = x[1]!.trim();
    if (Number.isNaN(von) || Number.isNaN(bis)) return null;
    // Ohne „S.“ davor zählt es nur vor der ersten arabischen Seite und nicht nach Wörtern wie „Teil“.
    return x[2] || (letzte <= 0 && !ZAEHLWORT.test(titel) && !/^[lcd]$/i.test(x[3]!)) ? { titel, von, bis } : null;
  };
  for (const roh of text.split(/\r?\n/)) {
    let z = roh.trim().replace(/^[-*+]\s+(\[.\]\s+)?/, '');
    if (!z || z.startsWith('```')) continue; // Codeblock aus einer kopierten Antwort
    if (istMarke(z)) {
      if (einheit) r.hinweise.push(tr('Die Tabelle für zwei Ausgaben rechnet mit Seiten. Wähl als Art „Gedrucktes Buch“.'));
      r.tabelle ??= { name: '', paare: [] };
      continue;
    }
    const paar = r.tabelle && !z.startsWith('#') ? liesPaar(z) : undefined;
    if (paar === null || (paar && 'zellen' in paar && !r.tabelle!.paare.length && istKopf(paar.zellen))) {
      if (paar) r.tabelle!.name = paar.zellen[2]!;
      continue;
    }
    if (paar && 'zellen' in paar) {
      r.hinweise.push(tr`„${z}“ braucht zwei Seitenzahlen, zuerst die im Original: „${paar.zellen[0]!} | 512 | 10087“.`);
      r.zeilen.push({ teil: false, titel: paar.zellen[0] || z, von: null, bis: null });
      continue;
    }
    if (paar) r.tabelle!.paare.push(paar);
    // „Die Taufe 190?“: beim Scannen schlecht lesbare Seitenzahl
    const unsicher = /\s\d{1,5}\?$/.test(z) && !z.startsWith('#');
    if (unsicher) z = z.slice(0, -1);
    if (einheit === '%') z = z.replace(/(\d)\s*%$/, '$1');
    // „13 f.“ und „13ff.“ meinen die Seite 13.
    else z = z.replace(/(\d)(?:\s+ff?\.?|ff?\.)$/, '$1');
    if (z.startsWith('#')) { r.zeilen.push({ teil: true, titel: z.replace(/^#+\s*/, ''), von: null, bis: null }); continue; }
    const { titel, von, bis } = paar ?? lies(z) ?? { titel: z, von: null, bis: null };
    const zuHoch = !!von && !!grenze && von > grenze && !ENDE.test(titel);
    if (zuHoch && !paar && !SICHER.test(z)) {
      r.hinweise.push(tr`„${z}“: ${von} liegt hinter der letzten ${einheit === 'Nr.' ? tr('Nummer') : tr('Seite')} (${grenze}) und zählt darum zum Titel. Schreib die richtige Zahl dahinter.`);
      r.zeilen.push({ teil: false, titel: z, von: null, bis: null });
      continue;
    }
    if (ENDE.test(titel) && von && von > 0) { r.ende = von; continue; }
    // Bei E-Books und Hörbüchern sind Kapitel ohne Angabe der Normalfall.
    if (von === null && einheit === '%') { r.zeilen.push({ teil: false, titel, von, bis }); continue; }
    if (von === null) r.hinweise.push(tr`„${titel}“ hat keine ${einheit ? tr('Nummer') : tr('Seitenzahl')}.`);
    else if (zuHoch) r.hinweise.push(tr`„${titel}“ beginnt hinter dem Ende des Buchs (${ortText(von, einheit)} von ${grenze}). Stimmt die Zahl?`);
    else if (von < letzte && !paar) {
      const vor = kette.at(-1), davor = kette.at(-2);
      // Passt die Zahl zum vorletzten Kapitel, tanzt nicht dieses aus der Reihe, sondern das letzte.
      if (vor && von > 0 && (!davor || davor.von <= von)) r.hinweise.push(tr`„${vor.titel}“ passt nicht in die Reihe (${ortText(kette.pop()!.von, einheit)}, danach kommt ${ortText(von, einheit)}). Stimmt die Zahl?`);
      else r.hinweise.push(tr`„${titel}“ beginnt vor dem Kapitel darüber (${ortText(von, einheit)}). Stimmt die Zahl?`);
    }    else if (unsicher) r.hinweise.push(tr`„${titel}“: Seite ${von} war schlecht lesbar. Bitte im Buch prüfen.`);
    if (von) {
      if (!zuHoch && (!kette.length || kette.at(-1)!.von <= von)) kette.push({ titel, von });
      if (von < 0 || kette.at(-1)?.von === von) letzte = von;
      vorspannOffen = von < 0 ? (bis === null ? titel : '') : vorspannOffen;
      if (von > 0 && vorspannOffen) {
        r.hinweise.push(tr`Das Ende von „${vorspannOffen}“ fehlt. Schreib zum Beispiel „${vorspannOffen} IX–XVIII“.`);
        vorspannOffen = '';
      }
    }
    r.zeilen.push({ teil: false, titel, von, bis });
  }
  if (r.tabelle && !einheit) {
    const { paare } = r.tabelle, gut = new Set(reihe(paare));
    for (const p of paare) if (!gut.has(p)) r.hinweise.push(tr`„${p.titel}“ passt nicht in die Reihe (${ortText(p.von)} und ${p.mobil}) und zählt beim Umrechnen nicht. Stimmen beide Zahlen?`);
  }
  return r;
}

const stelleText = (von: number | null, bis: number | null, e: Einheit) => (!von ? '' : bis !== null && bis >= von ? ` (${spanne(von, bis, e)})` : ` (ab ${ort(von, e)})`);
const alsZeile = (z: Inhaltszeile, einheit: Einheit) => (z.teil ? `\n## ${z.titel}\n` : `- [ ] ${z.titel}${stelleText(z.von, z.bis, einheit)}`);

/** Eine Zeile beim Umbauen der Notiz. `alt` ist ihre frühere Nummer und fehlt bei neuen. */
interface Zeile { text: string; alt?: number }
const alsZeilen = (text: string): Zeile[] => text.split('\n').map((x, alt) => ({ text: x, alt }));
/** Kapitel nach dem Protokoll bleiben welche, auch wenn ihr Name dort noch nicht nachgezogen ist. */
const liesZeilen = (vorher: Buch, zeilen: Zeile[]) => {
  const alt = new Set(vorher.abschnitte.map((a) => a.zeile));
  return parseBuch(zeilen.map((z) => z.text).join('\n'), new Set(zeilen.flatMap((z, i) => (z.alt !== undefined && alt.has(z.alt) ? i : []))));
};

/**
 * Zieht Kapitelnamen im Leseprotokoll nach, wenn Kapitel umbenannt, gelöscht oder davor eingefügt wurden. Zugeordnet wird über die Zeile.
 * Bricht ab, bevor Lesezeit bei einem fremden Kapitel landet.
 */
function zieheNach(vorher: Buch, zeilen: Zeile[]): { text: string; ids: Map<string, string> } {
  const wo = new Map(zeilen.flatMap((z, i): [number, number][] => (z.alt === undefined ? [] : [[z.alt, i]])));
  const je = new Map(liesZeilen(vorher, zeilen).abschnitte.map((a) => [a.zeile, a.id])), vergeben = new Set(je.values());
  const ids = new Map<string, string>(), weg = new Set<string>();
  const verschwunden = (i: number) => new Error(tr`„${AUFGABE.exec(zeilen[i]!.text)?.[4] ?? ''}“ zählt so nicht mehr als Kapitel. Bitte anders benennen: ohne Frist wie 📅, ohne #aufgabe und nicht unter einer Überschrift wie „Aufgaben“.`);
  for (const a of vorher.abschnitte) {
    const i = wo.get(a.zeile);
    if (i === undefined) { weg.add(a.id); continue; }
    const id = je.get(i);
    if (!id) throw verschwunden(i);
    ids.set(a.id, id);
  }
  for (const s of vorher.sitzungen) {
    // Zeit eines gelöschten Kapitels soll nicht einem gleichnamigen zufallen.
    const ziel = ids.get(s.abschnitt) ?? (weg.has(s.abschnitt) && vergeben.has(s.abschnitt) ? `${s.abschnitt} (gelöscht)` : s.abschnitt);
    if (ziel === s.abschnitt) continue;
    const z = zeilen[wo.get(s.zeile!)!]!;
    const roh = SITZUNG.exec(z.text)![5]!, { zone, mobil } = trenneZusatz(roh.trim());
    z.text = z.text.slice(0, z.text.length - roh.length) + ziel + mobilvermerk(mobil) + (zone === undefined ? '' : ` | ${zonenname(zone)}`) + (BLOCK_ID.exec(roh)?.[0] ?? '').trimEnd();
  }
  const text = zeilen.map((z) => z.text).join('\n');
  const nachher = new Map(parseBuch(text).abschnitte.map((a) => [a.zeile, a.id]));
  for (const a of vorher.abschnitte) {
    const i = wo.get(a.zeile);
    if (i !== undefined && nachher.get(i) !== ids.get(a.id)) throw verschwunden(i);
  }
  return { text, ids };
}

const einzug = (z: string) => /^\s*/.exec(z)![0];
/** Ende der eingerückten Zeilen, die zur Zeile `i` gehören. */
function endeDerNotizen(zeilen: Zeile[], i: number, mitKapiteln = false): number {
  let ende = i + 1;
  for (let j = ende; j < zeilen.length; j++) {
    const { text } = zeilen[j]!;
    if (!text.trim()) continue;
    if (einzug(text).length <= einzug(zeilen[i]!.text).length || (!mitKapiteln && AUFGABE.test(text))) break;
    ende = j + 1;
  }
  return ende;
}

/** Eigene Unterpunkte eines wegfallenden Kapitels bleiben stehen, gehören danach aber nicht zum Kapitel darüber. */
function rueckeAus(zeilen: Zeile[], i: number) {
  const vorn = einzug(zeilen[i]!.text), kinder = zeilen.slice(i + 1, endeDerNotizen(zeilen, i, true)).filter((x) => x.text.trim());
  const tiefe = Math.min(...kinder.map((x) => einzug(x.text).length));
  for (const x of kinder) x.text = vorn + x.text.slice(tiefe);
}

/** Neue Seiten für einen Aufsatz ohne eigene Kapitel. */
export function setzeSpanne(text: string, spanne: Seiten | null): string {
  const { abschnitte: [a, ...mehr], einheit } = parseBuch(text);
  if (!a || mehr.length || !UNGETEILT.includes(a.titel) || seitenText(a.seiten) === seitenText(spanne)) return text;
  const zeilen = text.split('\n');
  zeilen[a.zeile] = zeilen[a.zeile]!.replace(AUFGABE, (_, v, st, n, inhalt) => `${v}${st}${n}${a.titel}${spanne ? ` (${seitenText(spanne)})` : ''}${zerlege(inhalt, einheit).anhang}`);
  return zeilen.join('\n');
}

/** Ergänzt Kapitel in einer bestehenden Notiz an der richtigen Stelle. Vorhandenes bleibt unberührt. */
export function ergaenzeKapitel(text: string, eingabe: string): string {
  const buch = parseBuch(text), zeilen = alsZeilen(text);
  const { zeilen: neu, tabelle } = liesInhalt(eingabe, buch.einheit, buch.gesamt);
  fuegeKapitelEin(buch, zeilen, neu);
  const ergebnis = zieheNach(buch, zeilen).text;
  return tabelle && !buch.einheit ? ergaenzeTabelle(ergebnis, tabelle.name, tabelle.paare) : ergebnis;
}

/** Trägt Seiten einer zweiten Ausgabe nach. Zu einem Kapitel, das schon in der Tabelle steht, gilt die neue Zeile. */
function ergaenzeTabelle(text: string, name: string, paare: Paar[]): string {
  if (!paare.length) return text;
  const zeilen = text.split('\n');
  if (!liesTabelle(zeilen)?.paare.length) {
    // Eine Marke ohne lesbare Tabelle würde die neue verdecken.
    const leer = zeilen.findIndex(istMarke);
    if (leer >= 0) zeilen.splice(leer, 1);
    const vor = koepfe(zeilen).find((x) => x.name === PROTOKOLL)?.i ?? zeilen.length;
    zeilen.splice(vor, 0, ...(vor && zeilen[vor - 1]!.trim() ? [''] : []), ...alsTabelle(name, paare), '');
    return zeilen.join('\n');
  }
  for (const p of paare) {
    const t = liesTabelle(zeilen)!, ende = istEnde(p.titel);
    const da = t.paare.find((x) => (ende ? istEnde(x.titel) : x.titel === p.titel && x.von === p.von));
    if (da) zeilen[da.zeile] = alsTabellenzeile(p);
    else zeilen.splice(ende ? t.ende : t.paare.find((x) => x.mobil > p.mobil)?.zeile ?? t.ende, 0, alsTabellenzeile(p));
  }
  return zeilen.join('\n');
}

function fuegeKapitelEin(vorher: Buch, zeilen: Zeile[], neu: Inhaltszeile[]) {
  if (!neu.some((z) => !z.teil)) return;
  const buch = liesZeilen(vorher, zeilen), { einheit } = buch;
  const ganzes = buch.abschnitte.length === 1 && UNGETEILT.includes(buch.abschnitte[0]!.titel) ? buch.abschnitte[0]! : null;
  if (!buch.abschnitte.length || ganzes) return ersetzeGanzes(buch, zeilen, neu, ganzes);
  const texte = () => zeilen.map((z) => z.text);
  let teil: string | null = null;
  for (const z of neu) {
    if (z.teil) { teil = z.titel === PROTOKOLL ? null : z.titel; continue; }
    const da = liesZeilen(vorher, zeilen).abschnitte, imTeil = teil === null ? da : da.filter((a) => a.teil === teil);
    if ((z.von ? da : imTeil).some((a) => a.titel === z.titel && (!z.von || a.seiten?.von === z.von))) continue;
    const protokoll = koepfe(texte()).find((x) => x.name === PROTOKOLL)?.i ?? zeilen.length;
    // Ohne Seite zählt ein Kapitel nur vor dem Protokoll.
    const davor = (unter: Abschnitt[]) => (z.von ? unter.filter((a) => a.seiten && a.seiten.von <= z.von!).sort((a, b) => a.seiten!.von - b.seiten!.von).at(-1)
      : unter.filter((a) => a.zeile < protokoll).at(-1) ?? unter.at(-1));
    if (teil !== null && !imTeil.length) {
      const kopf = koepfe(texte()).find((x) => x.name === teil)?.i;
      if (kopf !== undefined) { zeilen.splice(kopf + 1, 0, { text: '' }, { text: alsZeile(z, einheit) }); continue; }
      // Hinter dem ganzen Teil, sonst wanderten dessen übrige Kapitel in den neuen.
      let i = da.indexOf(davor(da) ?? da[0]!);
      while (da[i + 1] && da[i + 1]!.teil === da[i]!.teil) i++;
      const stelle = endeDerNotizen(zeilen, da[i]!.zeile);
      zeilen.splice(stelle, 0, ...['', `## ${teil}`, '', alsZeile(z, einheit), ...(zeilen[stelle]?.text.trim() ? [''] : [])].map((x) => ({ text: x })));
      continue;
    }
    const a = davor(imTeil), nach = a ?? imTeil[0]!;
    zeilen.splice(a ? endeDerNotizen(zeilen, a.zeile) : nach.zeile, 0, { text: einzug(zeilen[nach.zeile]!.text) + alsZeile(z, einheit) });
  }
}

/** Die ersten Kapitel eines Buchs. Status und Zusätze von „Ganzes Buch“ oder „Ganzer Aufsatz“ gehen auf sie über. */
function ersetzeGanzes(buch: Buch, zeilen: Zeile[], neu: Inhaltszeile[], ganzes: Abschnitt | null) {
  const { einheit, sitzungen } = buch;
  const erste = Math.min(...neu.flatMap((z) => (z.von && z.von > 0 ? z.von : [])));
  // Schon Gelesenes vor dem ersten Kapitel (Vorwort) soll zugeordnet bleiben.
  if (Number.isFinite(erste) && sitzungen.some((s) => s.seiten && s.seiten.von > 0 && s.seiten.von < erste)) neu = [{ teil: false, titel: VORSPANN, von: Math.max(1, ganzes?.seiten?.von ?? 1), bis: null }, ...neu];
  const anhang = ganzes ? zerlege(AUFGABE.exec(zeilen[ganzes.zeile]!.text)![4]!, einheit).anhang : '';
  const fertig = !!ganzes && (ganzes.status === 'x' || ganzes.status === '>');
  let fremd = anhang.replace(EIGENE, '');
  const block = neu.flatMap((z) => {
    if (z.teil) return ['', `## ${z.titel}`, ''];
    const zeile = alsZeile(z, einheit).replace('[ ]', `[${fertig ? ganzes.status : ' '}]`) + mitMarken(fremd, ganzes?.marken ?? []);
    fremd = '';
    return [zeile];
  }).filter((z, i, alle) => z || alle[i + 1]);
  const stelle = ganzes?.zeile ?? koepfe(zeilen.map((z) => z.text)).find((x) => x.name === PROTOKOLL)?.i ?? zeilen.length;
  const amEnde = !ganzes && stelle === zeilen.length;
  if (!block[0] && (amEnde || !zeilen[stelle - 1]?.text.trim())) block.shift();
  if (amEnde) {
    while (zeilen.length && !zeilen.at(-1)!.text.trim()) zeilen.pop();
    zeilen.push(...['', ...block, ''].map((text) => ({ text })));
    return;
  }
  if (ganzes) rueckeAus(zeilen, stelle);
  zeilen.splice(stelle, ganzes ? 1 : 0, ...[...block, ...(ganzes ? [] : [''])].map((text) => ({ text })));
  if (!ganzes || fertig) return;
  const nachher = parseBuch(zeilen.map((z) => z.text).join('\n'));
  for (const a of nachher.abschnitte) {
    const teil = abdeckung(a, buch.jetzt);
    if (teil && a.status === ' ') zeilen[a.zeile]!.text = mitStatus(zeilen[a.zeile]!.text, teil === 1 ? 'x' : '/');
  }
}

/** Eine Zeile im Dialog „Bearbeiten“; id null heißt neu. */
export interface KapitelEdit { id: string | null; titel: string; von: number | null; weg: boolean }

/**
 * Ändert Kapitel und zieht umbenannte Namen im Leseprotokoll nach. Status und feste Bereiche bleiben erhalten.
 * `teile` ordnet alten Überschriften neue zu. `ids` sagt, wie die Kapitel jetzt heißen.
 */
export function bearbeiteKapitel(text: string, kapitel: KapitelEdit[], teile: Map<string, string>): { text: string; ids: Map<string, string> } {
  const buch = parseBuch(text), { abschnitte: vorher, einheit } = buch;
  const zeilen = alsZeilen(text), koepfeVorher = koepfe(text.split('\n')), tabelle = liesTabelle(text.split('\n')), weg = new Set<number>();
  for (const a of vorher) {
    const kopf = teile.has(a.teil) && koepfeVorher.filter((x) => x.i < a.zeile).at(-1);
    if (kopf) zeilen[kopf.i]!.text = zeilen[kopf.i]!.text.replace(/^(#{1,6}\s+).*$/, (_, h) => h + teile.get(a.teil)!);
    const z = zeilen[a.zeile]!, e = kapitel.find((x) => x.id === a.id);
    if (e?.weg) {
      weg.add(a.zeile);
      rueckeAus(zeilen, a.zeile);
      continue;
    }
    if (!e || (e.titel === a.titel && e.von === (a.seiten?.von ?? null))) continue;
    const paar = tabelle?.paare.find((p) => p.titel === a.titel && p.von === a.seiten?.von);
    if (paar && e.von) zeilen[paar.zeile]!.text = alsTabellenzeile({ ...paar, titel: e.titel, von: e.von, bis: paar.bis !== null && paar.bis >= e.von ? paar.bis : null });
    const alt = AUFGABE.exec(z.text)!, { bis, anhang } = zerlege(alt[4]!, einheit);
    z.text = `${alt[1]}${alt[2]}${alt[3]}${e.titel}${stelleText(e.von, bis, einheit)}${anhang}`;
  }
  const neu = zeilen.filter((z) => !weg.has(z.alt!));
  fuegeKapitelEin(buch, neu, kapitel.filter((x) => !x.id && !x.weg).map((x) => ({ teil: false, titel: x.titel, von: x.von, bis: null })));
  return zieheNach(buch, neu);
}
