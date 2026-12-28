// Diagramme und Leseprotokoll, für alle Bücher und für ein einzelnes.
import * as k from './kern.ts';
import * as aw from './auswertung.ts';
import type { Daten, Geladen } from './typen.ts';
import { Eintrag } from './lesezeitdialog.ts';
import type Lesefortschritt from './main.ts';
import { stichtag, vermerk, wann } from './zeit.ts';
import { mobilText } from './mobil.ts';
import { ablesung, abschnittKarte, auswahl, kacheln, klappkarte, knopf, komma, rang, saeulen, symbol } from './bausteine.ts';
import { tr } from './sprache.ts';

export function lesekacheln(el: HTMLElement, g: Geladen | null, sitzungen: k.Sitzung[], buecher: Geladen[]) {
  const heute = k.lokal(new Date()).datum;
  const woche = aw.letzteTage(stichtag(sitzungen), 7);
  const min = aw.minutenJeTag(sitzungen), seiten = aw.seitenJeTag(sitzungen);
  const mitSeiten = sitzungen.filter((s) => s.seiten && !s.seiten.einheit);
  const n = mitSeiten.reduce((a, s) => a + k.seitenzahl(s.seiten), 0);
  const kachel = kacheln(el);
  const tag = k.dauer(min.get(heute) ?? 0), sieben = k.dauer(aw.summe(min, woche));
  if (g) {
    // Fortschritt, Lesezeit, Seiten und Tempo stehen auf der Buchseite schon oben.
    kachel(tr('Heute'), tag);
    kachel(tr('Letzte 7 Tage'), sieben, g.buch.einheit ? '' : k.mitWort(aw.summe(seiten, woche)));
    return;
  }
  const fertige = (name: string, x: Geladen[]) => kachel(name, String(x.filter((b) => k.wieOft(b)).length), tr`von ${x.length}`);
  const aufsaetze = buecher.filter((b) => b.quelle.werkart);
  kachel(tr('Letzte 7 Tage'), sieben, tr`heute ${tag}`);
  kachel(tr('Lesezeit gesamt'), k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)), k.mitWort(n));
  fertige(tr('Bücher fertig'), buecher.filter((b) => !b.quelle.werkart));
  if (aufsaetze.length) fertige(tr('Aufsätze fertig'), aufsaetze);
  kachel(tr('Tempo'), n ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / n)}\u00a0min` : '–', tr('je Seite'));
}

/** Rangliste nach Lesezeit im gewählten Zeitraum, Antippen führt weiter. */
function rangliste(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>, titel: string, eintraege: { name: string; sitzungen: k.Sitzung[]; tut: () => void }[]) {
  const { zeitraum } = plugin.daten;
  const karte = abschnittKarte(el, titel, (rechts) =>
    auswahl(rechts, tr('Zeitraum'), [['alles', tr('Gesamt')], ['365', tr('Letzte 365 Tage')], ['30', tr('Letzte 30 Tage')], ['7', tr('Letzte 7 Tage')]], zeitraum,
      (v) => plugin.merke({ zeitraum: v as Daten['zeitraum'] })));
  const ab = zeitraum === 'alles' ? '' : aw.letzteTage(stichtag(eintraege.flatMap((e) => e.sitzungen)), Number(zeitraum))[0]!;
  const zeiten = eintraege.map((e) => {
    let minuten = 0;
    for (const [tag, m] of aw.minutenJeTag(e.sitzungen)) if (tag >= ab) minuten += m;
    return { ...e, minuten };
  }).filter((x) => x.minuten).sort((x, y) => y.minuten - x.minuten);
  if (!zeiten.length) karte.createDiv({ cls: 'lf-leise', text: tr('In diesem Zeitraum ist keine Lesezeit erfasst.') });
  const alle = offen.has(titel);
  rang(karte, zeiten, alle ? Infinity : 5);
  if (zeiten.length > 5) knopf(karte, alle ? tr('Weniger anzeigen') : tr`Alle ${zeiten.length} anzeigen`, () => {
    if (alle) offen.delete(titel); else offen.add(titel);
    plugin.zeichne();
  }).classList.add('lf-breit');
  return karte;
}

export function zeitJeBuch(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>, buecher: Geladen[]) {
  rangliste(el, plugin, offen, tr('Lesezeit je Buch'), buecher.map((b) => ({ name: b.titel, sitzungen: b.buch.sitzungen, tut: () => plugin.merke({ buch: b.datei.path }) })));
}

function jeSchlagwort(buecher: Geladen[]) {
  return [...k.jeThema(buecher.map((b) => ({ themen: b.themen, sitzungen: b.buch.sitzungen })))]
    .map(([id, sitzungen]) => ({ id, name: id === k.OHNE_THEMA ? tr('Ohne Thema') : id, sitzungen }));
}

/** Zeigt immer alle Themen, damit der Vergleich auch bei gesetztem Filter bleibt. */
export function zeitJeThema(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>, buecher: Geladen[], nachOben: () => void) {
  if (!plugin.themen.length) {
    abschnittKarte(el, tr('Lesezeit je Thema')).createDiv({ cls: 'lf-leise', text: tr('Noch keine Themen vergeben. Öffne ein Buch, tippe auf „Bearbeiten“ und wähle zum Beispiel Theologie oder Biografie.') });
    return;
  }
  const karte = rangliste(el, plugin, offen, tr('Lesezeit je Thema'), jeSchlagwort(buecher).map((x) => ({ ...x, tut: () => {
    nachOben(); // Filter und gefilterte Zahlen stehen oben
    plugin.merke({ thema: x.id });
  } })));
  if (buecher.some((b) => b.themen.length > 1)) karte.createDiv({ cls: 'lf-leise', text: tr('Bücher mit mehreren Themen zählen bei jedem davon.') });
}

export function themenverlauf(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>, buecher: Geladen[]) {
  if (!plugin.themen.length) return;
  const monate = aw.letzteMonate(k.lokal(new Date()).datum, 12);
  const zeilen = jeSchlagwort(buecher).map((x) => ({ ...x, je: aw.jeMonat(aw.minutenJeTag(x.sitzungen)) }))
    .map((x) => ({ ...x, summe: aw.summe(x.je, monate) })).filter((x) => x.summe).sort((x, y) => y.summe - x.summe);
  if (!zeilen.length) return;
  const max = Math.max(...zeilen.flatMap((x) => monate.map((m) => x.je.get(m) ?? 0)));
  const verlauf = klappkarte(el, tr('Themen im Verlauf'), 'themenverlauf', offen);
  const netz = verlauf.createDiv({ cls: 'lf-raster lf-themenraster' });
  netz.createDiv();
  for (const m of monate) netz.createDiv({ cls: 'lf-leise', text: 'JFMAMJJASOND'[Number(m.slice(5)) - 1]! });
  const felder: [HTMLElement, string][] = [];
  for (const x of zeilen) {
    netz.createDiv({ cls: 'lf-leise lf-rang-name', text: x.name });
    for (const m of monate) {
      const minuten = x.je.get(m) ?? 0;
      felder.push([netz.createDiv({ cls: `lf-zelle lf-zeit-${aw.stufe(minuten, max)}` }), `${x.name}, ${Number(m.slice(5))}/${m.slice(0, 4)}: ${k.dauer(minuten)}`]);
    }
  }
  ablesung(verlauf, netz, tr('Lesezeit je Thema und Monat'), felder, 12, tr('Lesezeit je Monat. Tippe auf ein Feld für den genauen Wert.'));
}

export function verlauf(el: HTMLElement, plugin: Lesefortschritt, sitzungen: k.Sitzung[], nurZeit: boolean) {
  const { verlauf } = plugin.daten;
  const menge = nurZeit ? 'minuten' : plugin.daten.menge;
  const heute = k.lokal(new Date()).datum;
  const jeTag = menge === 'minuten' ? aw.minutenJeTag(sitzungen) : aw.seitenJeTag(sitzungen);
  const tage = verlauf === 'tage';
  const spalten = tage ? aw.letzteTage(stichtag(sitzungen), 30) : aw.letzteMonate(heute, 12);
  const daten = tage ? jeTag : aw.jeMonat(jeTag);
  const name = (s: string) => (tage ? k.datumKurz(s) : `${Number(s.slice(5))}/${s.slice(0, 4)}`);
  const text = (n: number) => (menge === 'minuten' ? k.dauer(n) : k.mitWort(n));
  const karte = abschnittKarte(el, tr('Wie viel ich lese'), (rechts) => {
    if (!nurZeit) auswahl(rechts, tr('Menge'), [['minuten', tr('Zeit')], ['seiten', tr('Seiten')]], menge, (v) => plugin.merke({ menge: v as Daten['menge'] }));
    auswahl(rechts, tr('Verlauf'), [['tage', tr('30 Tage')], ['monate', tr('12 Monate')]], verlauf, (v) => plugin.merke({ verlauf: v as Daten['verlauf'] }));
  });
  const gelesen = spalten.filter((t) => daten.get(t)).length;
  saeulen(karte, tr('Wie viel ich lese'), spalten.map((t) => ({ name: name(t), wert: daten.get(t) ?? 0 })), [name(spalten[0]!), name(spalten[Math.floor((spalten.length - 1) / 2)]!), tage ? tr('heute') : tr('jetzt')], text,
    `${tage ? tr('30 Tage') : tr('12 Monate')}: ${text(aw.summe(daten, spalten))}${tage ? (gelesen === 1 ? tr(', gelesen an 1 Tag') : tr`, gelesen an ${gelesen} Tagen`) : ''}`);
}

export function raster(el: HTMLElement, offen: Set<string>, sitzungen: k.Sitzung[]) {
  const r = aw.wochenraster(sitzungen);
  const max = Math.max(...r.flat());
  const karte = klappkarte(el, tr('Wann ich lese'), 'raster', offen);
  const netz = karte.createDiv({ cls: 'lf-raster' });
  netz.createDiv();
  for (let b = 0; b < 8; b++) netz.createDiv({ cls: 'lf-leise', text: `${b * 3}\u00a0h` });
  let beste = { n: 0, text: tr('Noch keine Lesezeit erfasst') };
  const felder: [HTMLElement, string][] = [];
  [tr('Mo'), tr('Di'), tr('Mi'), tr('Do'), tr('Fr'), tr('Sa'), tr('So')].forEach((tag, i) => {
    netz.createDiv({ cls: 'lf-leise', text: tag });
    r[i]!.forEach((n, b) => {
      const text = tr`${tag} ${b * 3}–${b * 3 + 3} Uhr: ${k.dauer(n)}`;
      if (n > beste.n) beste = { n, text: tr`Am meisten: ${text}` };
      felder.push([netz.createDiv({ cls: `lf-zelle lf-zeit-${aw.stufe(n, max)}` }), text]);
    });
  });
  ablesung(karte, netz, tr('Lesezeit nach Wochentag und Uhrzeit'), felder, 8, beste.text);
}

export function protokoll(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>, buecher: Geladen[]) {
  const alle = buecher.flatMap((b) => b.buch.sitzungen.map((s) => ({ s, b, ab: wann(s) }))).sort((x, y) => y.ab - x.ab);
  const fremd = alle.filter(({ s, b }) => !k.verteile(b.buch, s).size).length;
  const kaputt = buecher.reduce((n, b) => n + b.buch.fehlerhaft.length, 0);
  if (fremd) el.createEl('p', { cls: 'lf-hinweis', text: tr`${fremd === 1 ? tr('1 Lesezeit gehört') : tr`${fremd} Lesezeiten gehören`} zu keinem Kapitel (umbenannt?). Sie zählen mit, erscheinen aber nicht in der Farbkarte.` });
  if (kaputt) el.createEl('p', { cls: 'lf-hinweis', text: tr`${kaputt === 1 ? tr('1 Zeile im Leseprotokoll ist nicht lesbar und zählt') : tr`${kaputt} Zeilen im Leseprotokoll sind nicht lesbar und zählen`} nicht mit.` });
  const d = klappkarte(el, tr`Leseprotokoll (${alle.length})`, `protokoll ${plugin.daten.buch}`, offen);
  if (!alle.length) return void d.createEl('p', { cls: 'lf-leise', text: tr('Noch keine Lesezeit erfasst.') });
  const t = d.createDiv({ cls: 'lf-tabelle' }).createEl('table');
  const kopf = t.createEl('tr');
  for (const s of ['', tr('Wann'), tr('Dauer'), tr('Seiten'), tr('Kapitel¦eins')]) kopf.createEl('th', { text: s });
  for (const { s, b } of alle.slice(0, 200)) {
    const auf = [...k.verteile(b.buch, s).keys()];
    const wo = auf.length > 1 ? auf.map((id) => k.kapitelname(b.buch.abschnitte.find((a) => a.id === id)!)).join(' + ') : k.kapitelwort(auf[0] ?? s.abschnitt);
    const z = t.createEl('tr');
    symbol(z.createEl('td'), 'pencil', tr`Lesezeit vom ${k.datumKurz(s.datum)} ${s.zeit} ändern`, () => new Eintrag(plugin.app, plugin, b, s.abschnitt, null, null, s).open());
    for (const text of [`${k.datumLang(s.datum)} ${s.zeit}${vermerk(s).replace(' |', '')}`, k.dauer(s.minuten), [s.seiten || !s.mobil ? k.seitenFest(s.seiten) : '', s.mobil && mobilText(b.buch.ausgabe?.name ?? 'Mobil', s.mobil)].filter(Boolean).join(' · '), wo]) z.createEl('td', { text });
  }
  d.createEl('p', { cls: 'lf-leise', text: tr`${alle.length > 200 ? tr('Die letzten 200 Lesezeiten. ') : ''}Mit dem Stift änderst oder löschst du eine.` });
}
