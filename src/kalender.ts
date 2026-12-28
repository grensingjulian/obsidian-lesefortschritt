// Lesekalender und Jahresrückblick.
import { setIcon } from 'obsidian';
import * as k from './kern.ts';
import * as r from './rueckblick.ts';
import type { Geladen } from './typen.ts';
import { kapitelJeTag } from './bibellesen.ts';
import type Lesefortschritt from './main.ts';
import { werkzahl } from './quelle.ts';
import { abschnittKarte, auswahl, kacheln, rang, saeulen, symbol } from './bausteine.ts';
import { gebiet, tr } from './sprache.ts';

const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** Monat mit den Titelbildern der gelesenen Bücher. `alle` zählt für die Tage in Folge, unabhängig vom Themenfilter. */
export function kalender(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[], alle: Geladen[], thema: string) {
  const heute = k.lokal(new Date()).datum, jetzt = heute.slice(0, 7);
  const monat = plugin.kalendermonat || jetzt;
  const j = Number(monat.slice(0, 4)), m = Number(monat.slice(5));
  const blaettere = (um: number) => { plugin.kalendermonat = new Date(Date.UTC(j, m - 1 + um, 1)).toISOString().slice(0, 7); plugin.kalendertag = ''; plugin.zeichne(); };
  const karte = abschnittKarte(el, `${tr(MONATE[m - 1]!)} ${j}`, (rechts) => {
    const pfeile = rechts.createDiv({ cls: 'lf-pfeile' });
    symbol(pfeile, 'chevron-left', tr('Voriger Monat'), () => blaettere(-1));
    symbol(pfeile, 'chevron-right', tr('Nächster Monat'), () => blaettere(1));
    (pfeile.lastElementChild as HTMLButtonElement).disabled = monat >= jetzt;
  });
  karte.id = 'lf-kalender';
  const blatt = r.monatsblatt(buecher, monat);
  const gelesen = [...blatt.values()].map((x) => x.reduce((n, y) => n + y.minuten, 0)).filter(Boolean);
  const folge = r.lesereihe(alle.flatMap((g) => g.buch.sitzungen));
  karte.createDiv({ cls: 'lf-leise', text: `${thema ? tr`Nur ${thema}: ` : ''}${gelesen.length ? `${gelesen.length === 1 ? tr('1 Lesetag') : tr`${gelesen.length} Lesetage`}, ${k.dauer(gelesen.reduce((a, b) => a + b, 0))}` : tr('keine Lesezeit in diesem Monat')}`.replace(/^./, (x) => x.toUpperCase()) });
  if (folge.laengste > 1) karte.createDiv({ cls: 'lf-leise', text: `${folge.jetzt > 1 ? tr`Gerade ${k.tageText(folge.jetzt)} in Folge gelesen, am längsten` : tr('Am längsten in Folge:')} ${k.tageText(folge.laengste)}${thema ? tr(' (alle Bücher)') : ''}` });

  const netz = karte.createDiv({ cls: 'lf-kalender' });
  for (const t of WOCHENTAGE) netz.createDiv({ cls: 'lf-leise', text: tr(t).slice(0, 2), attr: { 'aria-hidden': 'true' } });
  const tage = new Date(Date.UTC(j, m, 0)).getUTCDate(), erster = (new Date(Date.UTC(j, m - 1, 1)).getUTCDay() + 6) % 7;
  const felder: HTMLElement[] = [];
  const unten = netz.createDiv({ cls: 'lf-kalendertag' });
  /** Der Tag klappt gleich unter seiner Woche auf, am Handy läge er sonst unter dem Bildrand. Noch ein Tipp klappt ihn zu. */
  const zeige = (tag: string, rollen: boolean) => {
    plugin.kalendertag = tag;
    felder.forEach((f, i) => { if (f.hasAttribute('aria-expanded')) f.setAttribute('aria-expanded', String(i + 1 === Number(tag.slice(8)))); });
    unten.empty();
    unten.hidden = !tag;
    if (!tag) return;
    const t = Number(tag.slice(8)), spalte = (erster + t - 1) % 7;
    unten.createDiv({ cls: 'lf-teil', text: `${tr(WOCHENTAGE[spalte]!)}, ${k.datumKurz(tag)}` });
    for (const { b, minuten, sitzungen } of blatt.get(tag)!) {
      const z = unten.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ text: b.titel });
      const seiten = [...new Set(sitzungen.flatMap((s) => (s.seiten ? k.seitenFest(s.seiten) : [])))].join(', ');
      z.createDiv({ cls: 'lf-leise', text: [minuten ? k.dauer(minuten) : '', seiten, b.fertige.includes(tag) ? tr('fertig gelesen') : ''].filter(Boolean).join(' · ') });
      z.addEventListener('click', () => plugin.merke({ buch: b.datei.path }));
    }
    felder[Math.min(tage, t + 6 - spalte) - 1]!.after(unten);
    if (rollen) unten.scrollIntoView({ block: 'nearest' });
  };
  for (let t = 1; t <= tage; t++) {
    const tag = `${monat}-${String(t).padStart(2, '0')}`, liste = blatt.get(tag);
    const feld = netz.createEl(liste ? 'button' : 'div', { cls: `lf-tag${tag === heute ? ' lf-heute' : ''}${tag > heute ? ' lf-kommt' : ''}` });
    felder.push(feld);
    if (t === 1) feld.style.gridColumnStart = String(erster + 1);
    if (liste) {
      const { b } = liste[0]!, beendet = liste.filter((x) => x.b.fertige.includes(tag));
      if (b.bild) feld.createEl('img', { attr: { src: b.bild, alt: '', loading: 'lazy' } });
      else feld.createSpan({ cls: 'lf-tag-buchstabe', text: b.titel.replace(/^(der|die|das|ein|eine|the|a) /i, '').slice(0, 1).toUpperCase() });
      if (beendet.length) setIcon(feld.createSpan({ cls: 'lf-tag-fertig' }), 'check');
      if (liste.length > 1) feld.createSpan({ cls: 'lf-tag-mehr', text: `+${liste.length - 1}` });
      feld.setAttribute('aria-label', `${k.datumKurz(tag)}: ${liste.map((x) => [x.b.titel, x.minuten ? k.dauer(x.minuten) : '', x.b.fertige.includes(tag) ? tr('fertig gelesen') : ''].filter(Boolean).join(', ')).join('; ')}`);
      feld.setAttribute('aria-expanded', 'false');
      feld.setAttribute('data-tooltip-delay', '100000');
      feld.addEventListener('click', () => zeige(plugin.kalendertag === tag ? '' : tag, true));
    }
    feld.createSpan({ cls: 'lf-tag-zahl', text: String(t) });
  }
  zeige(blatt.has(plugin.kalendertag) ? plugin.kalendertag : '', false);
  if (blatt.size) karte.createDiv({ cls: 'lf-leise', text: tr`Tippe auf einen Tag für die Einzelheiten.${buecher.some((b) => b.fertige.some((x) => x.startsWith(`${monat}-`))) ? tr(' Ein Haken heißt: Buch fertig gelesen.') : ''}` });
}

// ---------- Jahresrückblick ----------

export function jahresAnsicht(el: HTMLElement, plugin: Lesefortschritt, buecher: Geladen[]) {
  const jahre = r.jahre(buecher, k.lokal(new Date()).datum);
  const j = jahre.includes(plugin.jahr) ? plugin.jahr : jahre[0]!;
  auswahl(el.createDiv({ cls: 'lf-kopf' }), tr('Jahr'), jahre.map((x): [string, string] => [x, tr`Mein Lesejahr ${x}`]), j, (v) => { plugin.jahr = v; plugin.zeichne(); });
  const x = r.jahr(buecher, j), notizen = x.notizen + plugin.bibelnotizen.flatMap((g) => g.notizen).filter((e) => e.datum.startsWith(`${j}-`)).length;
  const kachel = kacheln(el);
  const aufsaetze = x.fertig.filter((y) => y.b.quelle.werkart).length;
  kachel(tr('Bücher fertig'), String(x.fertig.length - aufsaetze));
  if (aufsaetze) kachel(tr('Aufsätze fertig'), String(aufsaetze));
  kachel(tr('Lesezeit'), k.dauer(x.minuten));
  kachel(tr('Gelesene Seiten'), x.seiten.toLocaleString(gebiet()));
  kachel(tr('Lesetage'), String(x.tage));
  kachel(tr('Am längsten in Folge'), k.tageText(x.serie));
  kachel(tr('Lesenotizen'), String(notizen));
  const bibel = [...kapitelJeTag(plugin.bibel.lesungen)].reduce((n, [tag, y]) => n + (tag.startsWith(j) ? y.length : 0), 0);
  if (bibel) kachel(tr('Bibelkapitel'), bibel.toLocaleString(gebiet()));
  if (!x.minuten && !x.fertig.length) { el.createDiv({ cls: 'lf-leise', text: tr('In diesem Jahr ist noch nichts erfasst.') }); return; }

  const bester = x.monate.indexOf(Math.max(...x.monate));
  saeulen(abschnittKarte(el, tr('Lesezeit je Monat')), tr('Lesezeit je Monat'), x.monate.map((wert, i) => ({ name: tr(MONATE[i]!), wert })), [tr('Jänner'), tr('Juni'), tr('Dezember')], k.dauer,
    x.minuten ? tr`Am meisten: ${tr(MONATE[bester]!)}, ${k.dauer(x.monate[bester]!)}` : tr('Keine Lesezeit erfasst'));
  const zu = (g: Geladen) => () => plugin.merke({ buch: g.datei.path });
  if (x.fertig.length) {
    const karte = abschnittKarte(el, tr`Fertig gelesen (${aufsaetze ? werkzahl(x.fertig.map((y) => y.b)) : x.fertig.length})`);
    for (const { b: g, am } of x.fertig) {
      // Bewertung und Fazit gehören zu dem Durchgang, der an diesem Tag endete.
      const { bewertung, fazit } = g.frueher.find((y) => y.fertig === am) ?? g;
      const z = karte.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ text: g.titel });
      z.createDiv({ cls: 'lf-leise', text: [k.datumKurz(am), g.autor, '★'.repeat(bewertung)].filter(Boolean).join(' · ') });
      if (fazit) z.createDiv({ cls: 'lf-fazit', text: fazit });
      z.addEventListener('click', zu(g));
    }
  }
  if (x.buecher.length) rang(abschnittKarte(el, tr('Meistgelesene Bücher')), x.buecher.slice(0, 5).map((y) => ({ name: y.b.titel, minuten: y.minuten, tut: zu(y.b) })));
  if (x.themen.length) rang(abschnittKarte(el, tr('Themen')), x.themen);
  if (x.kapitel.length) rang(abschnittKarte(el, tr('Intensivste Kapitel')), x.kapitel.map((y) => ({ name: `${y.titel} (${y.b.titel})`, minuten: y.minuten, tut: zu(y.b) })));
}
