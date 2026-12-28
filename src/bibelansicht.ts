// Bereich „Bibel“: Leseplan, Bibelkarte und Jahresblatt.
import { Notice, setIcon } from 'obsidian';
import * as b from './bibellesen.ts';
import { buchKuerzel, buchName, jeKapitel, kapitelText, zeigeStellen } from './bibel.ts';
import * as k from './kern.ts';
import * as aw from './auswertung.ts';
import { tageBis } from './lernen.ts';
import { reihe } from './rueckblick.ts';
import type Lesefortschritt from './main.ts';
import { BIBEL, NOTIZEN, type Geladen } from './typen.ts';
import { abschnittKarte, ablesung, auswahl, balken, bildknopf, kacheln, klappkarte, knopf, meldung, prozent, symbol, uebersetzungswahl } from './bausteine.ts';
import { BibelEintrag, BibelplanDialog, StrichDialog } from './bibeldialoge.ts';
import { NotizSchreiben } from './notizdialog.ts';
import { bibelnotizkarte } from './notizansicht.ts';
import { strichName } from './strichliste.ts';
import { zeittafel } from './zeittafel.ts';
import { gebiet, tr } from './sprache.ts';

const { datumLang, kapitelText: anzahl, tageText } = k;
const MONATE = ['Jän', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function bibelAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], offen: Set<string>) {
  const heute = k.lokal(new Date()).datum, { lesungen, plaene, striche, fehlerhaft } = plugin.bibel;
  if (fehlerhaft.length) el.createEl('p', { cls: 'lf-hinweis', text: tr`In der Notiz „Bibellesen“ nicht ganz lesbar: ${fehlerhaft.slice(0, 3).map((x) => tr`„${x}“`).join(', ')}${fehlerhaft.length > 3 ? tr` und ${fehlerhaft.length - 3} weitere` : ''}` });
  const oben = el.createDiv({ cls: 'lf-kopf lf-bibelknoepfe' });
  if (!plugin.daten.uhr) bildknopf(oben, 'play', tr('Bibel lesen'), () => void plugin.starteBibel().catch(meldung), 'mod-cta');
  // Gilt auch für alles, was man unten nur abhakt.
  uebersetzungswahl(oben, plugin, plugin.daten.uebersetzung, (v, fertig) => { if (fertig) plugin.merke({ uebersetzung: v }); });
  // Laufende Pläne zuerst, abgelaufene zuletzt.
  const rang = (p: b.Bibelplan) => (b.laeuft(p, heute) ? 0 : p.von > heute ? 1 : 2);
  for (const p of [...plaene].sort((x, y) => rang(x) - rang(y))) planKarte(el, plugin, p, heute);
  const reiheUnten = el.createDiv({ cls: 'lf-kopf lf-bibelknoepfe' });
  bildknopf(reiheUnten, 'plus', tr('Gelesenes eintragen'), () => new BibelEintrag(plugin).open());
  bildknopf(reiheUnten, 'calendar-check', plaene.length ? tr('Weiterer Plan') : tr('Leseplan wählen'), () => new BibelplanDialog(plugin, null).open());
  if (lesungen.length || striche.length) zahlen(el, lesungen, striche, heute);
  else el.createEl('p', { cls: 'lf-leise', text: tr('Tippe unten auf ein Buch und wähle die Kapitel, die du gelesen hast. Mit jedem färbt sich die Karte. Was du früher schon gelesen hast, kommt in die Strichliste. Ein Leseplan sagt dir, was heute dran ist.') });
  const oeffne = bibelkarte(el, plugin, [...buecher, ...plugin.bibelnotizen], heute), s = b.staende(lesungen, striche);
  bibelnotizkarte(el, plugin);
  strichkarte(el, plugin, offen);
  zeittafel(el, plugin, (buch) => b.kapitelVon(buch).filter((x) => s.get(x)?.ganz.length).length, oeffne);
  if (lesungen.length) { jahresblatt(el, plugin, heute); uebersetzungen(el, lesungen); protokoll(el, plugin, offen); }
}

function zahlen(el: HTMLElement, lesungen: b.Lesung[], striche: b.Strich[], heute: string) {
  const s = b.staende(lesungen, striche), alle = b.alleKapitel(), je = b.kapitelJeTag(lesungen), folge = reihe(je.keys(), heute);
  const gelesen = alle.filter((x) => s.get(x)?.ganz.length).length, durch = Math.min(...alle.map((x) => s.get(x)?.ganz.length ?? 0));
  const kachel = kacheln(el);
  el.lastElementChild!.addClass('lf-bibelzahlen');
  kachel(tr('Tage in Folge'), String(folge.jetzt), [folge.heute ? tr('heute gelesen') : tr('heute noch offen'), folge.laengste > folge.jetzt ? tr`am längsten ${folge.laengste}` : ''].filter(Boolean).join(', '));
  const jahr = [...je].filter(([tag]) => tag.startsWith(heute.slice(0, 4)));
  kachel(tr`Im Jahr ${heute.slice(0, 4)}`, anzahl(jahr.reduce((n, [, x]) => n + x.length, 0)), tr`an ${jahr.length === 1 ? tr('1 Tag') : tr`${jahr.length} Tagen`}`);
  kachel(tr('Ganze Bibel'), durch ? tr`${durch}×\u00a0gelesen` : gelesen ? prozentGenau(gelesen / alle.length) : prozent(0), durch ? '' : tr`${gelesen.toLocaleString(gebiet())} von ${anzahl(alle.length)}n`);
}
/** Das erste Kapitel soll nicht als 0 % dastehen und das vorletzte nicht als 100 %. */
const prozentGenau = (n: number) => (n > 0 && n < 0.01 ? tr('unter 1\u00a0%') : n < 1 && n > 0.99 ? prozent(0.99) : prozent(n));

// ---------- Leseplan ----------

const TAGE: Record<b.Tagstand, string> = { frei: 'keine Lesung', puenktlich: 'gelesen', spaet: 'nachgeholt', offen: 'offen', heute: 'heute dran', kommt: 'kommt noch' };

function planKarte(el: HTMLElement, plugin: Lesefortschritt, p: b.Bibelplan, heute: string) {
  const s = b.planstand(p, plugin.bibel.lesungen, heute), fertig = s.gelesen === s.gesamt;
  const karte = abschnittKarte(el, p.name, (rechts) => symbol(rechts, 'pencil', tr`Leseplan ${p.name} ändern`, () => new BibelplanDialog(plugin, p).open()));
  karte.addClass('lf-bibelplan');
  karte.addClass('lf-bibelfarben');
  const lage = p.von > heute ? tr`beginnt am ${datumLang(p.von)}` : p.bis < heute ? tr`endete am ${datumLang(p.bis)}` : tr`Tag ${tageBis(p.von, heute) + 1} von ${s.tage.length}`;
  karte.createDiv({ cls: 'lf-leise', text: tr`${lage[0]!.toUpperCase()}${lage.slice(1)} · ${s.gelesen.toLocaleString(gebiet())} von ${anzahl(s.gesamt)}n` });
  balken(karte, s.gelesen / s.gesamt, tr`${p.name}: gelesen`);
  const noch = s.heute.filter((x) => !s.am.has(x));
  if (fertig) karte.createDiv({ cls: 'lf-weiter-titel', text: tr`Plan geschafft am ${datumLang([...s.am].filter(([x]) => s.tage.some((t) => t.kapitel.includes(x))).reduce((m, [, d]) => (d > m ? d : m), ''))}` });
  else if (b.laeuft(p, heute)) {
    const voraus = s.voraus && !noch.length && !s.rueckstand.length ? tr`, ${tageText(s.voraus)} voraus` : '';
    karte.createDiv({ cls: 'lf-weiter-titel', text: noch.length ? tr`Heute: ${b.kapitelFest(noch)}` : s.heute.length ? tr`Heute geschafft${voraus}` : tr`Heute steht nichts an${voraus}` });
    kapitelwahl(karte, plugin, s, s.heute, heute);
    if (noch.length) {
      const reihe = karte.createDiv({ cls: 'lf-kopf lf-bibelknoepfe' });
      bildknopf(reihe, 'check', noch.length > 1 ? tr('Alles gelesen') : tr('Gelesen'), () => void plugin.bibelGelesen(noch).catch(meldung), 'mod-cta');
      if (!plugin.daten.uhr) bildknopf(reihe, 'play', tr('Mit Uhr lesen'), () => void plugin.starteBibel(noch).catch(meldung));
    } else {
      const morgen = s.tage.find((t) => t.stand === 'kommt');
      if (morgen) karte.createDiv({ cls: 'lf-leise', text: tr`Als Nächstes am ${k.datumKurz(morgen.datum)} ${b.kapitelFest(morgen.kapitel.filter((x) => !s.am.has(x)))}` });
    }
  }
  if (s.rueckstand.length) rueckstand(karte, plugin, p, s, heute);
  if (p.von <= heute) {
    const felder = new Map(s.tage.map((t) => [t.datum, { cls: `lf-plan-${t.stand}`, text: `${datumLang(t.datum)}: ${t.kapitel.length ? `${b.kapitelFest(t.kapitel)}, ${tr(TAGE[t.stand])}` : tr(TAGE.frei)}` }]));
    const offen = s.rueckstandTage ? tr`${s.rueckstandTage === 1 ? tr('1 Tag ist') : tr`${s.rueckstandTage} Tage sind`} offen. ` : '';
    tagesblatt(karte, tr`Leseplan ${p.name}`, felder, heute, tr`${offen}Tippe auf einen Tag, um zu sehen, was dran ist.`);
    legende(karte, [['lf-plan-puenktlich', tr('gelesen')], ['lf-plan-spaet', tr('nachgeholt')], ['lf-plan-offen', tr('offen')], ['lf-plan-kommt', tr('kommt noch')]]);
  }
}

/** Kapitel eines Tages zum Abhaken. Noch ein Tipp nimmt den Haken von heute zurück. */
function kapitelwahl(el: HTMLElement, plugin: Lesefortschritt, s: Pick<b.Planstand, 'am'>, kapitel: b.Kapitel[], heute: string) {
  const box = el.createDiv({ cls: 'lf-kapitelwahl' });
  for (const x of kapitel) {
    const am = s.am.get(x), name = kapitelText(x), z = box.createEl('button', { attr: { 'aria-pressed': String(!!am), 'aria-label': `${name}: ${am ? tr('gelesen') : tr('offen')}` } });
    setIcon(z.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), am ? 'circle-check' : 'circle');
    z.createSpan({ text: name.replace(/ /g, '\u00a0') });
    z.addEventListener('click', () => {
      if (!am) return void plugin.bibelGelesen([x]).catch(meldung);
      if (am !== heute || !plugin.bibel.lesungen.some((l) => l.datum === heute && !l.minuten && b.enthaelt(l, x))) return void new Notice(tr`${name} hast du am ${datumLang(am)} gelesen. Ändern kannst du es unten im Leseprotokoll.`);
      void plugin.aendereBibel((t) => b.nimmHeraus(t, heute, x), false).catch(meldung);
    });
  }
}

/** Bibelteile unter einem Termin in „Planen“: was heute dran ist zum Abhaken, der Rest eingeklappt */
export function bibeltermin(el: HTMLElement, plugin: Lesefortschritt, marke: string, text: string, s: b.Terminstand, heute: string) {
  const box = el.createDiv({ cls: 'lf-planbuch lf-planbibel lf-bibelfarben' }), kopf = box.createEl('button', { cls: 'lf-planbuch-kopf' });
  setIcon(kopf.createDiv({ cls: 'lf-planbibel-bild', attr: { 'aria-hidden': 'true' } }), 'book-marked');
  const titel = kopf.createDiv();
  titel.createDiv({ cls: 'lf-buch-name', text: tr('Bibel') });
  titel.createDiv({ cls: 'lf-leise', text: `${zeigeStellen(text)} · ${tr`${s.gesamt - s.offen} von ${s.gesamt} Kapiteln gelesen`}` });
  kopf.addEventListener('click', () => plugin.merke({ buch: BIBEL }));
  balken(box, 1 - s.offen / s.gesamt, tr`${tr('Bibel')}: gelesen`);
  const noch = s.heute.filter((x) => !s.am.has(x));
  if (s.heute.length) box.createDiv({ cls: 'lf-weiter-titel', text: noch.length ? tr`Heute: ${b.kapitelFest(noch)}` : tr`Heute geschafft${''}` });
  // Ab dem Tag des Termins ist nichts mehr verteilt, dann stehen die ersten offenen gleich da.
  const vorne = s.heute.length ? s.heute : s.rest.slice(0, 12), rest = s.rest.filter((x) => !vorne.includes(x));
  kapitelwahl(box, plugin, s, vorne, heute);
  if (noch.length) {
    const reihe = box.createDiv({ cls: 'lf-kopf lf-bibelknoepfe' });
    bildknopf(reihe, 'check', noch.length > 1 ? tr('Alles gelesen') : tr('Gelesen'), () => void plugin.bibelGelesen(noch).catch(meldung));
    if (!plugin.daten.uhr) bildknopf(reihe, 'play', tr('Mit Uhr lesen'), () => void plugin.starteBibel(noch).catch(meldung));
  }
  if (!rest.length) return;
  const d = box.createEl('details', { cls: 'lf-rest' }), merker = `${marke}\nbibel`;
  d.open = plugin.offeneTermine.has(merker);
  d.addEventListener('toggle', () => { if (d.open) plugin.offeneTermine.add(merker); else plugin.offeneTermine.delete(merker); });
  d.createEl('summary', { text: rest.length === 1 ? tr('1 weiteres Kapitel') : tr`${rest.length} weitere Kapitel` });
  kapitelwahl(d, plugin, s, rest.slice(0, 60), heute);
  if (rest.length > 60) d.createDiv({ cls: 'lf-leise', text: b.kapitelFest(rest.slice(60)) });
}

function rueckstand(karte: HTMLElement, plugin: Lesefortschritt, p: b.Bibelplan, s: b.Planstand, heute: string) {
  const vorbei = p.bis < heute, d = karte.createEl('details', { cls: 'lf-rest lf-rueckstand' }), merker = `bibel\n${p.name}`;
  d.open = plugin.offeneTermine.has(merker);
  d.addEventListener('toggle', () => { if (d.open) plugin.offeneTermine.add(merker); else plugin.offeneTermine.delete(merker); });
  d.createEl('summary', { text: vorbei ? tr`${anzahl(s.rueckstand.length)} offen geblieben` : tr`Rückstand: ${anzahl(s.rueckstand.length)} aus ${s.rueckstandTage === 1 ? tr('1 Tag') : tr`${s.rueckstandTage} Tagen`}` });
  const viele = s.rueckstand.length > 12;
  if (viele) d.createDiv({ cls: 'lf-leise', text: b.kapitelFest(s.rueckstand) });
  kapitelwahl(d, plugin, s, s.rueckstand.slice(0, 12), heute);
  if (vorbei) return;
  knopf(d, tr('Rest neu verteilen'), () => void plugin.aendereBibel((t, erste) => b.setzeBibelplan(t, [p.name], erste ? { ...p, neuAb: heute === p.von ? '' : heute } : null), true).catch(meldung));
  d.createDiv({ cls: 'lf-leise', text: tr`Verteilt alles Offene gleichmäßig auf die Tage bis ${datumLang(p.bis)}. Der Rückstand ist dann weg, die Tage werden etwas länger.` });
}

// ---------- Tage als Blatt: eine Zeile je Monat ----------

/** 31 Spalten passen auch am Handy nebeneinander, 53 Wochen nicht. */
function tagesblatt(karte: HTMLElement, name: string, felder: Map<string, { cls: string; text: string }>, heute: string, standard: string) {
  const netz = karte.createDiv({ cls: 'lf-tagesblatt' });
  netz.createDiv();
  for (let t = 1; t <= 31; t++) netz.createDiv({ cls: 'lf-leise', text: t === 1 || t % 5 === 0 ? String(t) : '' });
  const zellen: [HTMLElement, string][] = [], monate = [...new Set([...felder.keys()].map((t) => t.slice(0, 7)))];
  for (const [i, m] of monate.entries()) {
    const nr = Number(m.slice(5));
    netz.createDiv({ cls: 'lf-leise', text: `${tr(MONATE[nr - 1]!)}${monate.length > 12 && (!i || nr === 1) ? ` ${m.slice(2, 4)}` : ''}` });
    for (let t = 1; t <= 31; t++) {
      const tag = `${m}-${String(t).padStart(2, '0')}`, x = felder.get(tag), zelle = netz.createDiv({ cls: x ? `lf-zelle ${x.cls}${tag === heute ? ' lf-istheute' : ''}` : '' });
      if (x) zellen.push([zelle, x.text]);
    }
  }
  ablesung(karte, netz, name, zellen, 31, standard);
}
function legende(karte: HTMLElement, eintraege: [string, string][]) {
  const reihe = karte.createDiv({ cls: 'lf-bibellegende lf-leise' });
  for (const [cls, text] of eintraege) { const x = reihe.createSpan(); x.createSpan({ cls: `lf-feld ${cls}` }); x.createSpan({ text }); }
}

function jahresblatt(el: HTMLElement, plugin: Lesefortschritt, heute: string) {
  const { lesungen } = plugin.bibel, je = b.kapitelJeTag(lesungen), jahre = [...new Set([heute, ...je.keys()].map((d) => d.slice(0, 4)))].sort();
  const j = jahre.includes(plugin.bibeljahr) ? plugin.bibeljahr : heute.slice(0, 4);
  const karte = abschnittKarte(el, tr('Tag für Tag'), (rechts) => { if (jahre.length > 1) auswahl(rechts, tr('Jahr'), [...jahre].reverse().map((x): [string, string] => [x, x]), j, (v) => { plugin.bibeljahr = v; plugin.zeichne(); }); });
  karte.addClass('lf-bibelfarben');
  const minuten = new Map<string, number>();
  for (const l of lesungen) minuten.set(l.datum, (minuten.get(l.datum) ?? 0) + l.minuten);
  const felder = new Map(aw.letzteTage(`${j}-12-31`, tageBis(`${j}-01-01`, `${j}-12-31`) + 1).map((tag) => {
    const x = je.get(tag) ?? [];
    return [tag, { cls: tag > heute ? 'lf-plan-kommt' : `lf-zeit-${b.tagesstufe(x.length)}`, text: `${datumLang(tag)}: ${x.length ? [b.kapitelFest(x), minuten.get(tag) ? k.dauer(minuten.get(tag)!) : ''].filter(Boolean).join(', ') : tag > heute ? tr('kommt noch') : tr('nichts eingetragen')}` }];
  }));
  const tage = [...je].filter(([t]) => t.startsWith(j)), zeit = tage.reduce((n, [t]) => n + (minuten.get(t) ?? 0), 0);
  tagesblatt(karte, tr`Bibellesen ${j}`, felder, heute, tage.length ? tr`${j}: ${anzahl(tage.reduce((n, [, x]) => n + x.length, 0))} an ${tage.length === 1 ? tr('1 Tag') : tr`${tage.length} Tagen`}${zeit ? tr`, ${k.dauer(zeit)} mit Uhr oder Minuten` : ''}` : tr`${j}: nichts eingetragen`);
  legende(karte, [['lf-zeit-0', tr('nichts')], ...b.TAGESLEGENDE.map((x, i): [string, string] => [`lf-zeit-${i + 1}`, tr(x)])]);
}

// ---------- Bibelkarte ----------

/** Jedes Buch eine Kachel, so breit wie es Kapitel hat, darin je Kapitel ein Farbstreifen. Antippen klappt die Kapitel auf. */
function bibelkarte(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], heute: string) {
  const { lesungen, striche } = plugin.bibel, art = plugin.daten.bibelkarte, jahr = heute.slice(0, 4);
  const karte = abschnittKarte(el, tr('Bibelkarte'), (rechts) => auswahl(rechts, tr('Farbe der Bibelkarte'), b.KARTEN.map(([x, name]): [string, string] => [x, tr(name)]), art, (v) => plugin.merke({ bibelkarte: v as b.Karte })));
  karte.addClass('lf-bibelfarben');
  const alleZeit = b.staende(lesungen, striche), s = art === 'jahr' ? b.staende(lesungen.filter((l) => l.datum.startsWith(jahr))) : alleZeit;
  const notizen = jeKapitel(buecher.flatMap((g) => g.notizen.map((e) => e.bibel)));
  const farbe = art === 'notizen' ? 'stufe' : 'zeit';
  const stufe = (x: b.Kapitel) => (art === 'notizen' ? b.notizstufe(notizen.get(x) ?? 0) : b.kapitelstufe(art, s.get(x), heute));
  const klasse = (x: b.Kapitel) => { const n = stufe(x); return n === 0.5 ? 'lf-angelesen' : `lf-${farbe}-${n}`; };
  const an = (x: b.Kapitel) => (art === 'notizen' ? (notizen.get(x) ?? 0) > 0 : (s.get(x)?.ganz.length ?? 0) > 0);
  const alle = b.alleKapitel(), gruppen = b.GRUPPEN.map((g) => ({ name: tr(g.name), buecher: g.buecher() }));
  karte.createDiv({ cls: 'lf-leise', text: zusammenfassung() });

  function zusammenfassung(): string {
    const da = alle.filter(an).length;
    if (art === 'notizen') {
      const meist = [...notizen].sort((x, y) => y[1] - x[1])[0];
      return meist ? tr`Deine Lesenotizen nennen ${anzahl(notizen.size)}, am häufigsten ${kapitelText(meist[0])} (${meist[1]}×).` : tr('Sobald deine Lesenotizen Bibelstellen nennen, siehst du hier, wo in der Bibel deine Bücher unterwegs sind.');
    }
    if (art === 'frisch') {
      const je = gruppen.flatMap((g) => g.buecher).map((x) => ({ x, zuletzt: b.kapitelVon(x).reduce((m, y) => { const d = s.get(y)?.zuletzt ?? ''; return d > m ? d : m; }, '') }));
      const nie = je.filter((y) => !y.zuletzt).length, alt = je.filter((y) => y.zuletzt).sort((x, y) => x.zuletzt.localeCompare(y.zuletzt))[0];
      return [alt && tr`Am längsten her: ${buchName(alt.x)} (${datumLang(alt.zuletzt)}).`, nie ? tr`${nie === 1 ? tr('1 Buch hat') : tr`${nie} Bücher haben`} noch kein Datum.` : ''].filter(Boolean).join(' ');
    }
    const meist = [...s].sort((x, y) => y[1].ganz.length - x[1].ganz.length || x[0] - y[0])[0];
    const ganze = gruppen.flatMap((g) => g.buecher).filter((x) => b.kapitelVon(x).every(an)).length;
    return tr`${art === 'jahr' ? `${jahr}: ` : ''}${da.toLocaleString(gebiet())} von ${anzahl(alle.length)}n${ganze ? tr`, ${ganze === 1 ? tr('1 Buch') : tr`${ganze} Bücher`} ganz` : ''}${meist && meist[1].ganz.length > 1 ? tr`, am häufigsten ${kapitelText(meist[0])} (${meist[1].ganz.length}×)` : ''}`;
  }

  const kacheln = new Map<number, HTMLElement>();
  const feld = karte.createDiv({ cls: 'lf-bibelbuch' });
  for (const g of gruppen) {
    const kapitel = g.buecher.flatMap(b.kapitelVon), kopf = karte.createDiv({ cls: 'lf-bibelgruppe' });
    kopf.createSpan({ text: g.name });
    kopf.createSpan({ cls: 'lf-leise', text: tr`${kapitel.filter(an).length} von ${kapitel.length}` });
    const regal = karte.createDiv({ cls: 'lf-bibelregal' });
    for (const x of g.buecher) {
      const eigene = b.kapitelVon(x), z = regal.createEl('button', { cls: 'lf-bibelkachel', attr: { 'aria-expanded': 'false', 'aria-label': tr`${buchName(x)}: ${eigene.filter(an).length} von ${eigene.length} Kapiteln ${art === 'notizen' ? tr('mit Lesenotizen') : tr('gelesen')}` } });
      z.style.setProperty('--lf-kapitel', String(eigene.length));
      z.createSpan({ text: buchKuerzel(x) });
      const streifen = z.createDiv({ cls: 'lf-streifen', attr: { 'aria-hidden': 'true' } });
      // Gleiche Nachbarn zusammen: Aus 1189 Feldern werden wenige.
      for (const l of aw.laeufe(eigene.map(stufe))) streifen.createDiv({ cls: klasse(eigene[l.ab]!) }).style.flexGrow = String(l.laenge);
      z.addEventListener('click', () => { plugin.bibelwahl.clear(); zeige(plugin.bibelbuch === x ? null : x, true); });
      kacheln.set(x, z);
    }
  }
  legende(karte, [[`lf-${farbe}-0`, art === 'notizen' ? tr('keine') : art === 'frisch' ? tr('nie') : tr('nicht gelesen')], ...(art === 'oft' || art === 'jahr' ? [['lf-angelesen', tr('angelesen')] as [string, string]] : []), ...b.LEGENDE[art].map((x, i): [string, string] => [`lf-${farbe}-${i + 1}`, tr(x)])]);

  /** Klappt gleich unter der Zeile des Buchs auf, wie ein Tag im Lesekalender. */
  function zeige(buch: number | null, rollen: boolean) {
    plugin.bibelbuch = buch;
    feld.empty();
    feld.remove();
    for (const [x, z] of kacheln) z.setAttribute('aria-expanded', String(x === buch));
    const kachel = buch === null ? undefined : kacheln.get(buch);
    if (buch === null || !kachel) return;
    const geschwister = Array.from(kachel.parentElement!.children) as HTMLElement[];
    geschwister.filter((z) => z.offsetTop === kachel.offsetTop).at(-1)!.after(feld);
    buchfeld(buch);
    if (rollen) feld.scrollIntoView({ block: 'nearest' });
  }

  function buchfeld(buch: number) {
    const eigene = b.kapitelVon(buch), wahl = plugin.bibelwahl, kopf = feld.createDiv({ cls: 'lf-teil' });
    kopf.createSpan({ text: buchName(buch) });
    kopf.createSpan({ cls: 'lf-leise', text: tr`${eigene.filter(an).length} von ${eigene.length}` });
    const netz = feld.createDiv({ cls: 'lf-kapitelnetz' });
    const knoepfe = eigene.map((x) => {
      const z = netz.createEl('button', { text: String(x % 1000), cls: klasse(x), attr: { 'aria-label': beschreibung(x) } });
      const mal = art === 'notizen' ? notizen.get(x) ?? 0 : art === 'frisch' ? 0 : s.get(x)?.ganz.length ?? 0;
      if (mal) z.createEl('small', { text: `${mal}×` });
      z.addEventListener('click', () => { if (!wahl.delete(x)) wahl.add(x); zeigeWahl(); });
      return z;
    });
    const stand = feld.createDiv({ cls: 'lf-ablesung', attr: { role: 'status' } }), unten = feld.createDiv({ cls: 'lf-kopf lf-bibelknoepfe' });
    const zeigeWahl = () => {
      const gewaehlt = eigene.filter((x) => wahl.has(x));
      knoepfe.forEach((z, i) => z.setAttribute('aria-pressed', String(wahl.has(eigene[i]!))));
      stand.setText(!gewaehlt.length ? tr('Tippe auf die Kapitel, die du gelesen hast oder lesen willst.') : gewaehlt.length === 1 ? beschreibung(gewaehlt[0]!) : tr`${b.kapitelFest(gewaehlt)} gewählt`);
      unten.empty();
      if (!gewaehlt.length) return void knopf(unten, eigene.length > 1 ? tr('Ganzes Buch wählen') : tr('Wählen'), () => { for (const x of eigene) wahl.add(x); zeigeWahl(); });
      bildknopf(unten, 'check', tr('Heute gelesen'), () => { wahl.clear(); void plugin.bibelGelesen(gewaehlt).catch(meldung); }, 'mod-cta');
      if (!plugin.daten.uhr) bildknopf(unten, 'play', tr('Mit Uhr lesen'), () => { wahl.clear(); void plugin.starteBibel(gewaehlt).catch(meldung); });
      bildknopf(unten, 'plus', tr('Anderer Tag'), () => new BibelEintrag(plugin, { text: b.stellenAnzeige(b.alsStellen(gewaehlt)) }).open());
      bildknopf(unten, 'tally-5', tr('Schon früher'), () => new StrichDialog(plugin, `${b.stellenAnzeige(b.alsStellen(gewaehlt))}: 1`).open());
      bildknopf(unten, 'lightbulb', tr('Notiz schreiben'), () => new NotizSchreiben(plugin, null, { stelle: b.stellenText(b.alsStellen(gewaehlt)) }).open());
      const eines = gewaehlt.length === 1 ? gewaehlt[0]! : 0, n = notizen.get(eines) ?? 0;
      if (n) bildknopf(unten, 'sticky-note', n === 1 ? tr('1 Lesenotiz') : tr`${n} Lesenotizen`, () => {
        Object.assign(plugin.filter, { suche: '', art: '', stichwort: '', bibel: kapitelText(eines), quelle: '' });
        plugin.merke({ buch: NOTIZEN, thema: '' });
      });
    };
    zeigeWahl();
  }
  function beschreibung(x: b.Kapitel): string {
    const y = alleZeit.get(x), mal = y?.ganz.length ?? 0, ohne = y?.ganz.filter((d) => !d).length ?? 0, n = notizen.get(x) ?? 0;
    const teile = striche.filter((q) => !b.enthaelt(q, x) && b.kapitelIn(q.stellen).includes(x)).map((q) => `${strichName(q)} ${q.mal}×`);
    return `${kapitelText(x)}: ${[!y ? tr('noch nicht gelesen') : mal ? tr`${mal}× gelesen${ohne ? tr`, davon ${ohne}× von der Strichliste` : ''}` : tr`${prozent(y.anteil)} gelesen`, y?.zuletzt ? tr`zuletzt ${datumLang(y.zuletzt)}` : '', ...teile, n ? `${n === 1 ? tr('1 Lesenotiz') : tr`${n} Lesenotizen`}` : ''].filter(Boolean).join(', ')}`;
  }
  zeige(plugin.bibelbuch, false);
  return (buch: number) => { plugin.bibelwahl.clear(); zeige(buch, true); };
}

/** Womit gelesen wurde. Ohne eine einzige Angabe gibt es nichts zu zeigen. */
function uebersetzungen(el: HTMLElement, lesungen: b.Lesung[]) {
  const je = b.jeUebersetzung(lesungen);
  if (!je[0]?.name) return;
  const karte = abschnittKarte(el, tr('Übersetzungen')), max = Math.max(...je.map((x) => x.kapitel));
  for (const x of je) {
    const z = karte.createDiv({ cls: 'lf-rang' });
    z.createSpan({ cls: 'lf-rang-name', text: x.name || tr('Ohne Angabe') });
    z.createSpan({ cls: 'lf-leise', text: [anzahl(x.kapitel), x.minuten ? k.dauer(x.minuten) : '', tr`zuletzt ${k.datumKurz(x.zuletzt)}`].filter(Boolean).join(' · ') });
    balken(z, x.kapitel / max);
  }
}

/** Früher Gelesenes ohne Datum: zählen, dazuschreiben, einfügen */
function strichkarte(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>) {
  const { striche } = plugin.bibel, d = klappkarte(el, tr`Strichliste${striche.length ? ` (${striche.length})` : ''}`, 'striche bibel', offen);
  d.createEl('p', { cls: 'lf-leise', text: tr('Was du früher schon gelesen hast, ohne Datum. Es zählt zusätzlich zum Leseprotokoll.') });
  bildknopf(d.createDiv({ cls: 'lf-kopf' }), 'tally-5', tr('Eintragen oder einfügen'), () => new StrichDialog(plugin).open());
  for (const s of striche.slice(0, 200)) {
    const name = strichName(s), z = d.createDiv({ cls: 'lf-strichzeile' });
    const zaehle = (n: number) => void plugin.aendereStriche([{ stellen: s.stellen, neu: (x) => x + n }]).catch(meldung);
    z.createSpan({ text: name });
    symbol(z, s.mal > 1 ? 'minus' : 'trash-2', s.mal > 1 ? tr`${name}: einmal weniger` : tr`${name} löschen`, () => (s.mal > 1 ? zaehle(-1) : void plugin.loescheStrich(s).catch(meldung)));
    z.createSpan({ cls: 'lf-strichzahl', text: `${s.mal}×` });
    symbol(z, 'plus', tr`${name}: einmal mehr`, () => zaehle(1));
  }
  if (striche.length > 200) d.createEl('p', { cls: 'lf-leise', text: tr`${striche.length - 200} weitere stehen in der Notiz „Bibellesen“.` });
}

function protokoll(el: HTMLElement, plugin: Lesefortschritt, offen: Set<string>) {
  const alle = [...plugin.bibel.lesungen].reverse(), d = klappkarte(el, tr`Leseprotokoll (${alle.length})`, 'protokoll bibel', offen);
  const t = d.createDiv({ cls: 'lf-tabelle' }).createEl('table'), kopf = t.createEl('tr');
  const mit = alle.some((l) => l.uebersetzung);
  for (const x of ['', tr('Wann'), tr('Dauer'), tr('Was'), ...(mit ? [tr('Übersetzung')] : [])]) kopf.createEl('th', { text: x });
  for (const l of alle.slice(0, 200)) {
    const z = t.createEl('tr'), was = b.stellenAnzeige(l.stellen);
    symbol(z.createEl('td'), 'pencil', tr`${was} vom ${k.datumKurz(l.datum)} ändern`, () => new BibelEintrag(plugin, { alt: l }).open());
    for (const text of [datumLang(l.datum), l.minuten ? k.dauer(l.minuten) : '–', was, ...(mit ? [l.uebersetzung ?? '–'] : [])]) z.createEl('td', { text });
  }
  d.createEl('p', { cls: 'lf-leise', text: tr`${alle.length > 200 ? tr('Die letzten 200 Einträge. ') : ''}Mit dem Stift änderst oder löschst du einen.` });
}

/** Für die Startseite: was der erste laufende Plan heute vorsieht. */
export function heuteInDerBibel(plugin: Lesefortschritt, heute: string): { oben: string; unten: string } | null {
  const p = plugin.bibel.plaene.find((x) => b.laeuft(x, heute));
  if (!p) return null;
  const s = b.planstand(p, plugin.bibel.lesungen, heute), noch = s.heute.filter((x) => !s.am.has(x));
  if (s.gelesen === s.gesamt) return null;
  return { oben: noch.length ? b.kapitelFest(noch) : tr('Bibel geschafft'), unten: noch.length ? (s.rueckstandTage ? tr`heute, ${tageText(s.rueckstandTage)} offen` : tr('heute in der Bibel')) : s.heute.length ? tr('heute gelesen') : tr('heute steht nichts an') };
}
