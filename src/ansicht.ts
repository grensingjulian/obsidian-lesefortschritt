// Die Ansicht in der Seitenleiste oder im Reiter: Übersicht, Buch, Lesen.
import { ItemView, setIcon, type WorkspaceLeaf } from 'obsidian';
import * as k from './kern.ts';
import * as n from './notizen.ts';
import type Lesefortschritt from './main.ts';
import { abschnittKarte, ablesung, auswahl, balken, bildknopf, kacheln, klappkarte, knopf, komma, loeschknopf, meldung, merkeFokus, prozent, rang, reiter, saeulen, symbol, titelbild } from './bausteine.ts';
import { restText, restzeit } from './restzeit.ts';
import { endeUnklar, jahresAnsicht, kalender, kapitelSeiten, NochmalLesen, planAnsicht, notizAnsicht, notizzeile, startblock, SYMBOLE, zeigeBilder, standKarte, zielKarte, type Startziel } from './ansichten.ts';
import { passendesZiel, zielstand } from './rueckblick.ts';
import { markenName } from './lernen.ts';
import { NotizSchreiben } from './notizdialog.ts';
import { ohneHg, WERKARTEN } from './quelle.ts';
import { Weitergeben } from './weitergeben.ts';
import { Vergleichen } from './doppelt.ts';
import { stichtag, vermerk, wann } from './zeit.ts';
import { bibelAnsicht } from './bibelansicht.ts';
import { zeigeStellen } from './bibel.ts';
import { ANSICHT, BIBEL, type Daten, type Geladen, type Buchreiter } from './typen.ts';
import { NeuesBuch, Bearbeiten, KapitelErgaenzen } from './buchdialoge.ts';
import { Eintrag } from './lesezeitdialog.ts';
import { gebiet, tr } from './sprache.ts';

export const ALLE = '';
const STATISTIK = '#statistik'; // kein gültiger Pfad einer Notiz
const PLANEN = '#lernen';
const NOTIZEN = '#notizen';
const JAHR = '#jahr';
const LESEN = '#lesen';
const REITER: [string, string, string][] = [[ALLE, 'Bücher', 'library'], [PLANEN, 'Planen', 'calendar-check'], [BIBEL, 'Bibel', 'book-marked'], [NOTIZEN, 'Notizen', 'sticky-note'], [STATISTIK, 'Statistik', 'chart-column']];
/** So heißt der Weg zurück. */
const BEREICH: Record<string, string> = { ...Object.fromEntries(REITER.map(([id, name]) => [id, name])), [ALLE]: 'Meine Bücher', [JAHR]: 'Jahresrückblick' };

const bereichsname = (id: string) => tr(BEREICH[id] ?? '');

/** Ohne Seitenzahl des Buchs weiß niemand, wie viel noch kommt: Nach zwölf Seiten stünden sonst 92 % da. */
const ohneMass = (g: Geladen, wert: number) => g.buch.endeOffen && wert > 0 && wert < 1;
const fortschrittText = (g: Geladen, wert: number) => (ohneMass(g, wert) ? (g.buch.einheit ? tr('Letzte Nummer fehlt') : tr('Seitenzahl fehlt')) : prozent(wert));

export class Ansicht extends ItemView {
  private lauf = 0;
  private uhrText: HTMLElement | null = null;
  /** Was beim Lesen bis zum Ziel fehlt, ohne die laufende Lesezeit */
  private rest: { el: HTMLElement; fehlt: number; name: string } | null = null;
  /** Aufgeklappte Kapitel */
  private auf = new Set<string>();
  /** Aufgeklappte Karten und ganz gezeigte Ranglisten */
  private offen = new Set<string>();
  private gezeigt: string | null = null;
  /** Bereich, aus dem man ins Buch oder zum Lesen gegangen ist, und wie weit er gerollt war */
  private herkunft = { bereich: ALLE, oben: 0 };
  private plugin: Lesefortschritt;

  constructor(blatt: WorkspaceLeaf, plugin: Lesefortschritt) {
    super(blatt);
    this.plugin = plugin;
  }
  getViewType() { return ANSICHT; }
  getDisplayText() { return 'Lesefortschritt'; }
  override getIcon() { return 'book-open-check'; }

  override async onOpen() {
    this.registerInterval(window.setInterval(() => this.tick(), 1000));
    this.registerDomEvent(this.contentEl, 'click', (e) => this.plugin.weicheAus(e), { capture: true });
    await this.zeichne();
  }

  private tick() {
    const { uhr } = this.plugin.daten;
    if (!uhr || !this.uhrText) return;
    const ms = k.gelaufen(uhr, Date.now());
    this.uhrText.setText(k.uhrzeit(ms));
    if (!this.rest) return;
    const fehlt = Math.ceil(this.rest.fehlt - ms / 60000);
    this.rest.el.setText(fehlt > 0 ? tr`noch ${k.dauer(fehlt)} bis zum ${this.rest.name}` : tr`${this.rest.name} geschafft`);
  }

  async zeichne() {
    const lauf = ++this.lauf;
    const buecher = await this.plugin.ladeBuecher();
    if (lauf !== this.lauf) return; // inzwischen neuer gezeichnet
    const el = this.contentEl;
    const { daten } = this.plugin;
    const liest = this.plugin.lesen && daten.uhr ? buecher.find((b) => b.datei.path === daten.uhr!.pfad) : undefined;
    const liestBibel = this.plugin.lesen && daten.uhr?.pfad === BIBEL;
    const gewaehlt = buecher.find((b) => b.datei.path === daten.buch);
    // Nach einem Wechsel der Ansicht oben beginnen, außer es geht dorthin zurück, wo man herkam. Sonst die Stelle halten.
    const hier = liest || liestBibel ? LESEN : gewaehlt ? daten.buch : BEREICH[daten.buch] ? daten.buch : ALLE;
    const warBereich = this.gezeigt !== null && this.gezeigt in BEREICH;
    if (warBereich && this.gezeigt !== hier) this.herkunft = { bereich: this.gezeigt!, oben: el.scrollTop };
    const oben = this.gezeigt === hier ? el.scrollTop : !warBereich && hier === this.herkunft.bereich ? this.herkunft.oben : 0;
    this.gezeigt = hier;
    const fokussiere = merkeFokus(el);
    el.empty();
    el.addClass('lf');
    el.lang = daten.sprache; // für die Silbentrennung
    el.classList.toggle('lf-liest', !!liest || liestBibel);
    this.uhrText = null;
    this.rest = null;
    if (liest) this.lesebild(el, liest, buecher);
    else if (liestBibel) this.bibelLesebild(el);
    else {
      if (gewaehlt) this.buchseite(el, gewaehlt, buecher);
      else if (buecher.length || this.plugin.unlesbar.length || (daten.bibel && daten.buch === BIBEL)) this.uebersicht(el, buecher);
      else {
        this.uhrleiste(el, buecher);
        const box = el.createDiv({ cls: 'lf-anfang' });
        setIcon(box.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), 'library');
        box.createEl('h3', { text: tr('Welches Buch liest du gerade?') });
        box.createEl('p', { text: tr('Hier siehst du, wie weit du in deinen Büchern bist und wie viel Zeit du mit ihnen verbringst. Beim Lesen läuft eine Uhr mit, und Gedanken und Zitate hältst du mit der Seite fest.') });
        knopf(box, tr('Erstes Buch anlegen'), () => new NeuesBuch(this.app, this.plugin).open(), true);
        box.createEl('p', { cls: 'lf-leise', text: tr('Der Titel genügt. Jedes Buch ist eine gewöhnliche Notiz in deinem Vault.') });
        if (daten.bibel) bildknopf(box, 'book-marked', tr('Oder Bibel lesen'), () => this.merke({ buch: BIBEL }));
      }
    }
    this.tick();
    fokussiere();
    el.scrollTop = oben;
    const ziel = this.plugin.springe && el.querySelector(`#${this.plugin.springe}`);
    this.plugin.springe = '';
    if (ziel) ziel.scrollIntoView({ block: 'start' });
  }

  private merke(teil: Partial<Daten>) { this.plugin.merke(teil); }

  // ---------- Lesen ----------

  /** Eigener Bildschirm, solange die Uhr läuft. */
  private lesebild(el: HTMLElement, g: Geladen, buecher: Geladen[]) {
    const uhr = this.plugin.daten.uhr!;
    bildknopf(el, 'chevron-left', bereichsname(this.plugin.daten.buch) || tr('Zum Buch'), () => { this.plugin.lesen = false; this.plugin.zeichne(); }, 'lf-zurueck');
    const box = el.createDiv({ cls: 'lf-lesen' });
    titelbild(box, g.bild, g.titel);
    box.createDiv({ cls: 'lf-held-titel', text: g.titel });
    const a = g.buch.abschnitte.find((x) => x.id === uhr.abschnitt), titel = a ? k.kapitelname(a) : uhr.abschnitt;
    box.createDiv({ cls: 'lf-leise', text: [titel, uhr.seite ? tr`ab\u00a0${k.ortFest(uhr.seite, g.buch.einheit)}` : ''].filter(Boolean).join(' · ') });
    this.uhrText = box.createDiv({ cls: 'lf-uhr-zeit', attr: { role: 'timer' } });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    const ziel = passendesZiel(this.plugin.planung.ziele, g.themen);
    const rest = box.createDiv({ cls: 'lf-leise', text: uhr.pause ? tr('Pausiert') : '' });
    if (ziel && !uhr.pause) this.rest = { el: rest, fehlt: ziel.minuten - zielstand(ziel, buecher, k.lokal(new Date()).datum).ist, name: ziel.je === 'tag' ? tr('Tagesziel') : tr('Wochenziel') };
    const notiz = (start: ConstructorParameters<typeof NotizSchreiben>[2]) => () => new NotizSchreiben(this.plugin, g, start).open();
    const vier = box.createDiv({ cls: 'lf-vier' });
    bildknopf(vier, 'lightbulb', tr('Gedanke'), notiz({}));
    bildknopf(vier, 'quote', tr('Zitat'), notiz({ art: 'Zitat' }));
    bildknopf(vier, 'circle-help', tr('Frage'), notiz({ art: 'Frage' }));
    bildknopf(vier, 'camera', tr('Foto'), notiz({ foto: true }));
    this.uhrknoepfe(box, !!uhr.pause);
  }

  /** Bibellesen mit Uhr. Lesenotizen gehören zu Büchern, darum gibt es hier keine. */
  private bibelLesebild(el: HTMLElement) {
    const uhr = this.plugin.daten.uhr!;
    bildknopf(el, 'chevron-left', bereichsname(this.plugin.daten.buch) || tr('Zurück'), () => { this.plugin.lesen = false; this.plugin.zeichne(); }, 'lf-zurueck');
    const box = el.createDiv({ cls: 'lf-lesen lf-bibellesen' });
    setIcon(box.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), 'book-marked');
    box.createDiv({ cls: 'lf-held-titel', text: uhr.abschnitt });
    this.uhrText = box.createDiv({ cls: 'lf-uhr-zeit', attr: { role: 'timer' } });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    box.createDiv({ cls: 'lf-leise', text: uhr.pause ? tr('Pausiert') : tr('Bibellesen') });
    this.uhrknoepfe(box, !!uhr.pause);
  }

  private uhrknoepfe(box: HTMLElement, pause: boolean) {
    const unten = box.createDiv({ cls: 'lf-zwei' });
    bildknopf(unten, pause ? 'play' : 'pause', pause ? tr('Weiter') : tr('Pause'), () => void this.plugin.pause().catch(meldung));
    bildknopf(unten, 'check', tr('Beenden'), () => void this.plugin.beende().catch(meldung), 'mod-cta');
  }

  /** Außerhalb des Lesebildschirms erinnert eine Zeile an die laufende Uhr. */
  private uhrleiste(el: HTMLElement, buecher: Geladen[]) {
    const { uhr } = this.plugin.daten;
    if (!uhr) return;
    const g = buecher.find((x) => x.datei.path === uhr.pfad), bibel = uhr.pfad === BIBEL, unlesbar = !g && this.plugin.unlesbar.includes(uhr.pfad);
    const box = el.createEl(g || bibel ? 'button' : 'div', { cls: 'lf-uhr' });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    this.uhrText = box.createSpan({ cls: 'lf-uhr-zeit' });
    box.createSpan({ cls: 'lf-uhr-text', text: g || bibel ? `${uhr.pause ? tr('Pausiert · ') : ''}${g?.titel ?? tr`Bibel: ${zeigeStellen(uhr.abschnitt)}`}` : unlesbar ? tr('Buchnotiz nicht lesbar') : tr('Buchnotiz nicht gefunden') });
    // Die Datei ist noch da, die Lesezeit lässt sich also später eintragen.
    if (unlesbar) return;
    if (!g && !bibel) {
      box.addClass('lf-uhr-ohne');
      auswahl(box, tr('Buch zur laufenden Lesezeit'), [['', tr('Buch wählen')], ...buecher.map((x): [string, string] => [x.datei.path, x.titel])], '', (v) => {
        const neu = buecher.find((x) => x.datei.path === v);
        if (neu) void this.plugin.ordneZu(neu).catch(meldung);
      });
      return void loeschknopf(box, tr('Verwerfen'), () => void this.plugin.stoppe().catch(meldung), tr('Wirklich verwerfen?'));
    }
    setIcon(box.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), 'chevron-right');
    box.addEventListener('click', () => this.zurUhr());
  }

  private fehlend(el: HTMLElement) {
    const { unlesbar } = this.plugin;
    if (!unlesbar.length) return;
    const box = el.createDiv({ cls: 'lf-hinweis lf-unlesbar', attr: { role: 'status' } });
    box.createDiv({ text: tr`Gerade nicht lesbar und darum hier nicht dabei: ${unlesbar.map((x) => `„${x}“`).join(', ')}. An den Dateien wurde nichts geändert.` });
    knopf(box, tr('Noch einmal versuchen'), () => this.plugin.zeichne());
  }

  private zurUhr() { this.plugin.lesen = true; this.plugin.zeichne(); }

  /** Karte mit Titelbild, Fortschritt und dem großen Knopf. */
  private held(el: HTMLElement, g: Geladen, zeilen: { oben: string; unten: string; knopf: string }, zumBuch: boolean) {
    const w = k.weiterlesen(g.buch), { uhr } = this.plugin.daten;
    const box = el.createDiv({ cls: 'lf-held' });
    const bild = titelbild(box, g.bild, g.titel);
    const text = box.createDiv({ cls: 'lf-held-text' });
    const titel = text.createEl(zumBuch ? 'button' : 'div', { cls: 'lf-held-titel' });
    titel.createSpan({ text: g.titel });
    if (zumBuch) for (const x of [bild, titel]) x.addEventListener('click', () => this.merke({ buch: g.datei.path }));
    if (zeilen.oben) text.createDiv({ cls: 'lf-leise', text: zeilen.oben });
    const wert = k.fortschritt(g.werte);
    const stand = text.createDiv({ cls: 'lf-stand' });
    // Von Hand auf „Fertig“ gesetzt: Dann zählt das und nicht, was im Leseprotokoll fehlt.
    const fertig = g.stand === 'Fertig';
    if (fertig ? wert === 1 : !ohneMass(g, wert)) balken(stand, wert, tr`Fortschritt in ${g.titel}`);
    stand.createSpan({ cls: 'lf-leise', text: fertig && wert < 1 ? tr('Fertig gelesen') : fortschrittText(g, wert) });
    if (zeilen.unten && !fertig) text.createDiv({ cls: 'lf-leise', text: zeilen.unten });
    const rest = !zumBuch && g.stand === 'Lese ich' ? restzeit(g.buch, g.werte, stichtag(g.buch.sitzungen)) : null;
    if (rest) text.createDiv({ cls: 'lf-leise lf-restzeit', text: restText(rest).replace(/(\d) |(\d\.) /g, '$1$2\u00a0') });
    const reihe = text.createDiv({ cls: 'lf-held-knoepfe' });
    if (uhr?.pfad === g.datei.path) bildknopf(reihe, 'timer', tr('Zur Lesezeit'), () => this.zurUhr(), 'mod-cta');
    else if ((fertig || !w) && !zumBuch && g.werte.length) bildknopf(reihe, 'rotate-ccw', tr('Noch einmal lesen'), () => new NochmalLesen(this.plugin, g).open());
    else if (w && !uhr) bildknopf(reihe, 'play', zeilen.knopf, () => void this.plugin.starte(g.datei, w.abschnitt.id, w.seite).catch(meldung), 'mod-cta');
    if (w && !zumBuch) bildknopf(reihe, 'plus', tr('Lesezeit nachtragen'), () => this.plugin.nachtragen(g, w.abschnitt.id, w.seite));
  }

  // ---------- Übersicht ----------

  private uebersicht(el: HTMLElement, buecher: Geladen[]) {
    const { daten } = this.plugin;
    const bereiche = REITER.filter(([id]) => id !== BIBEL || daten.bibel);
    const ansicht = daten.buch === JAHR ? STATISTIK : bereiche.find(([id]) => id === daten.buch)?.[0] ?? ALLE;
    // Immer ganz oben, damit die Leiste beim Umschalten nicht springt.
    reiter(el, tr('Bereiche'), bereiche.map(([id, name, bild]) => [id, tr(name), bild]), ansicht, (id) => this.merke({ buch: id }));
    this.uhrleiste(el, buecher);
    this.fehlend(el);
    if (ansicht === ALLE) {
      const g = daten.uhr ? null : k.aktuelles(buecher);
      const w = g && k.weiterlesen(g.buch);
      if (g && w) this.held(el, g, { oben: [w.seite ? tr`Ab ${k.ortFest(w.seite, g.buch.einheit)}` : '', k.kapitelname(w.abschnitt)].filter(Boolean).join(' · '), unten: '', knopf: w.neu ? tr('Anfangen') : tr('Weiterlesen') }, true);
      startblock(el, this.plugin, buecher, (wohin) => this.gehe(wohin));
      this.doppelt(el, null);
      this.katalog(el, buecher);
      if (daten.zitat) this.zitat(el, buecher);
      return;
    }
    if (ansicht === PLANEN) return planAnsicht(el, this.plugin, buecher);
    if (ansicht === BIBEL) return bibelAnsicht(el, this.plugin, buecher, this.offen);
    if (daten.buch === JAHR) {
      bildknopf(el, 'chevron-left', bereichsname(STATISTIK), () => this.merke({ buch: STATISTIK }), 'lf-zurueck');
      return jahresAnsicht(el, this.plugin, buecher);
    }
    const { name, passende, waehle } = this.themenfilter(buecher);
    if (ansicht === NOTIZEN) return notizAnsicht(el, this.plugin, passende, name, this.plugin.themen.length ? waehle : null);
    const kopf = el.createDiv({ cls: 'lf-kopf' });
    if (this.plugin.themen.length) waehle(kopf);
    knopf(kopf, tr('Jahresrückblick'), () => { this.plugin.jahr = ''; this.merke({ buch: JAHR }); });
    const sitzungen = passende.flatMap((b) => b.buch.sitzungen);
    this.kacheln(el, null, sitzungen, passende);
    zielKarte(el, this.plugin, buecher);
    kalender(el, this.plugin, passende, buecher, name);
    this.jeThema(el, buecher);
    this.jeBuch(el, passende);
    this.verlauf(el, sitzungen, false);
    this.themenverlauf(el, buecher);
    this.raster(el, sitzungen);
    this.protokoll(el, passende);
  }

  private gehe(wohin: Startziel) {
    const { plugin } = this;
    if (wohin === 'kalender') plugin.kalendermonat = plugin.kalendertag = '';
    if (wohin === 'planen' || wohin === 'bibel') return this.merke({ buch: wohin === 'planen' ? PLANEN : BIBEL });
    plugin.springe = `lf-${wohin}`;
    this.merke({ buch: STATISTIK });
  }

  private themenfilter(buecher: Geladen[]) {
    const { daten, themen } = this.plugin;
    // Ein Filter auf ein Thema, das es nicht mehr gibt, gilt nicht.
    const ohne = buecher.some((b) => !b.themen.length);
    const thema = themen.includes(daten.thema) || (daten.thema === k.OHNE_THEMA && ohne && themen.length) ? daten.thema : '';
    return {
      name: thema === k.OHNE_THEMA ? tr('Ohne Thema') : thema,
      passende: thema ? buecher.filter((b) => (thema === k.OHNE_THEMA ? !b.themen.length : b.themen.includes(thema))) : buecher,
      waehle: (el: HTMLElement) => auswahl(el, tr('Thema'), [['', tr('Alle Themen')], ...themen.map((x): [string, string] => [x, x]), ...(ohne ? [[k.OHNE_THEMA, tr('Ohne Thema')] as [string, string]] : [])],
        thema, (v) => this.merke({ thema: v })),
    };
  }

  private doppelt(el: HTMLElement, g: Geladen | null) {
    const paar = this.plugin.doppelte().find((x) => !g || x.includes(g));
    if (!paar) return;
    const [a, b] = paar;
    const karte = abschnittKarte(el, tr('Doppeltes Buch?'), (rechts) => knopf(rechts, tr('Vergleichen'), () => new Vergleichen(this.plugin, paar).open()));
    karte.createDiv({ cls: 'lf-leise', text: a.titel === b.titel ? tr`„${a.titel}“ liegt vermutlich zweimal im Vault.` : tr`„${a.titel}“ und „${b.titel}“ sind vermutlich dasselbe Buch.` });
  }

  private zitat(el: HTMLElement, buecher: Geladen[]) {
    const alle = buecher.flatMap((g) => g.notizen.map((e) => ({ art: e.art, text: e.voll, e, g })));
    const x = n.zitatDesTages(alle, k.lokal(new Date()).datum);
    if (!x) return;
    const z = el.createEl('button', { cls: 'lf-zitat' });
    z.createDiv({ cls: 'lf-zitat-text', text: x.text });
    z.createDiv({ cls: 'lf-leise', text: [x.g.titel, x.e.seite ? k.ortFest(x.e.seite, x.g.buch.einheit) : ''].filter(Boolean).join(', ') });
    z.addEventListener('click', () => void this.app.workspace.getLeaf('tab').openFile(x.g.notiz!, { eState: { line: x.e.zeile } }).catch(meldung));
  }

  // ---------- Buchseite ----------

  private buchseite(el: HTMLElement, g: Geladen, buecher: Geladen[]) {
    const { plugin } = this;
    const { einheit, sitzungen } = g.buch;
    const { bereich } = this.herkunft;
    bildknopf(el, 'chevron-left', bereichsname(bereich), () => this.merke({ buch: bereich }), 'lf-zurueck');
    this.uhrleiste(el, buecher);
    this.fehlend(el);
    this.doppelt(el, g);
    const w = k.weiterlesen(g.buch);
    this.held(el, g, { oben: [g.autor, k.oftText(g)].filter(Boolean).join(' · '), unten: [g.frueher.length ? tr`${g.frueher.length + 1}. Durchgang` : '', w && k.kapitelname(w.abschnitt)].filter(Boolean).join(' · '), knopf: !w ? '' : w.seite ? tr`Ab ${k.ortFest(w.seite, einheit)} lesen` : w.neu ? tr('Anfangen') : tr('Weiterlesen') }, false);

    const mitSeiten = sitzungen.filter((s) => s.seiten && !s.seiten.einheit);
    const seiten = mitSeiten.reduce((a, s) => a + k.seitenzahl(s.seiten), 0);
    const heute = k.lokal(new Date()).datum, min = k.minutenJeTag(sitzungen);
    const zahlen = el.createDiv({ cls: 'lf-zahlen' });
    const zahl = (wert: string, name: string) => { const d = zahlen.createDiv(); d.createDiv({ cls: 'lf-zahl', text: wert }); d.createDiv({ cls: 'lf-leise', text: name }); };
    zahl(k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)), tr('Lesezeit'));
    // E-Books, Hörbücher und Dokumente mit Randnummern haben keine Seiten, die man zählen könnte.
    if (einheit) { zahl(k.dauer(min.get(heute) ?? 0), tr('heute')); zahl(k.dauer(k.summe(min, k.letzteTage(stichtag(sitzungen), 7))), tr('in 7 Tagen')); } else {
      zahl(seiten.toLocaleString(gebiet()), tr('Seiten'));
      zahl(seiten ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / seiten)}\u00a0min` : '–', tr('je Seite'));
    }
    reiter<Buchreiter>(el, tr('Bereiche des Buchs'), [['kapitel', tr('Kapitel'), 'list'], ['notizen', tr`Notizen${g.notizen.length ? ` ${g.notizen.length}` : ''}`, 'sticky-note'], ['verlauf', tr('Verlauf'), 'chart-column'], ['buch', tr('Buch'), 'settings-2']],
      plugin.reiter, (id) => { plugin.reiter = id; plugin.zeichne(); });

    const karte = k.seitenkarte(g.buch);
    if (plugin.reiter === 'kapitel') this.kapitel(el, g, karte);
    if (plugin.reiter === 'notizen') this.notizen(el, g);
    if (plugin.reiter === 'verlauf') {
      if (karte) this.seitenkarte(abschnittKarte(el, tr`Intensität je ${k.WORT[einheit].eins}`), g, karte, false);
      this.kacheln(el, g, sitzungen, [g]);
      this.verlauf(el, sitzungen, !!einheit);
      this.raster(el, sitzungen);
      this.protokoll(el, [g]);
    }
    if (plugin.reiter === 'buch') {
      const reihe = el.createDiv({ cls: 'lf-kopf lf-buchknoepfe' });
      bildknopf(reihe, 'pencil', tr('Bearbeiten'), () => new Bearbeiten(this.app, plugin, g).open());
      bildknopf(reihe, 'file-text', tr('Buchnotiz öffnen'), () => void this.app.workspace.getLeaf('tab').openFile(g.datei).catch(meldung));
      bildknopf(reihe, 'share', tr('Weitergeben'), () => new Weitergeben(plugin, g.titel, [{ g, notizen: g.notizen }]).open());
      standKarte(el, plugin, g);
      const angaben = abschnittKarte(el, tr('Angaben'));
      const { quelle: q } = g;
      const mitSpanne = q.werkart && q.seitenspanne;
      for (const [name, wert] of [[tr('Art'), q.werkart && tr(WERKARTEN.find(([x]) => x === q.werkart)![1])], [tr('Autor'), g.autor], [tr('Themen'), g.themen.join(', ')], [tr('Format'), q.werkart ? '' : g.format === 'Buch' ? tr('Gedrucktes Buch') : tr(g.format)],
        [tr('Untertitel'), q.untertitel], [tr('Zeitschrift'), [q.zeitschrift, q.jahrgang].filter(Boolean).join(' ')], [tr('Heft'), q.heft], [tr('Sammelband'), q.sammelband], [tr('Herausgeber'), q.werkart ? ohneHg(q.herausgeber) : ''],
        [einheit ? tr('Letzte Nummer') : tr('Seiten'), mitSpanne ? q.seitenspanne : g.buch.gesamt && einheit !== '%' ? String(g.buch.gesamt) : ''],
        ['ISBN', g.isbn], ['DOI', q.doi], [tr('Auflage'), q.auflage], [tr('Verlag'), [q.ort, q.verlag].filter(Boolean).join(': ')], [tr('Jahr'), q.jahr]] as const) {
        if (!wert) continue;
        const z = angaben.createDiv({ cls: 'lf-angabe' });
        z.createSpan({ cls: 'lf-leise', text: name });
        z.createSpan({ text: wert });
      }
    }
  }

  private kacheln(el: HTMLElement, g: Geladen | null, sitzungen: k.Sitzung[], buecher: Geladen[]) {
    const heute = k.lokal(new Date()).datum;
    const woche = k.letzteTage(stichtag(sitzungen), 7);
    const min = k.minutenJeTag(sitzungen), seiten = k.seitenJeTag(sitzungen);
    const mitSeiten = sitzungen.filter((s) => s.seiten && !s.seiten.einheit);
    const n = mitSeiten.reduce((a, s) => a + k.seitenzahl(s.seiten), 0);
    const kachel = kacheln(el);
    const tag = k.dauer(min.get(heute) ?? 0), sieben = k.dauer(k.summe(min, woche)), seitenwort = (x: number) => (x === 1 ? tr('1 Seite') : tr`${x.toLocaleString(gebiet())} Seiten`);
    if (g) {
      // Fortschritt, Lesezeit, Seiten und Tempo stehen auf der Buchseite schon oben.
      kachel(tr('Heute'), tag);
      kachel(tr('Letzte 7 Tage'), sieben, g.buch.einheit ? '' : seitenwort(k.summe(seiten, woche)));
      return;
    }
    const fertige = (name: string, x: Geladen[]) => kachel(name, String(x.filter((b) => k.wieOft(b)).length), tr`von ${x.length}`);
    const aufsaetze = buecher.filter((b) => b.quelle.werkart);
    kachel(tr('Letzte 7 Tage'), sieben, tr`heute ${tag}`);
    kachel(tr('Lesezeit gesamt'), k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)), seitenwort(n));
    fertige(tr('Bücher fertig'), buecher.filter((b) => !b.quelle.werkart));
    if (aufsaetze.length) fertige(tr('Aufsätze fertig'), aufsaetze);
    kachel(tr('Tempo'), n ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / n)}\u00a0min` : '–', tr('je Seite'));
  }

  /** Rangliste nach Lesezeit im gewählten Zeitraum, Antippen führt weiter. */
  private rangliste(el: HTMLElement, titel: string, eintraege: { name: string; sitzungen: k.Sitzung[]; tut: () => void }[]) {
    const { zeitraum } = this.plugin.daten;
    const karte = abschnittKarte(el, titel, (rechts) =>
      auswahl(rechts, tr('Zeitraum'), [['alles', tr('Gesamt')], ['365', tr('Letzte 365 Tage')], ['30', tr('Letzte 30 Tage')], ['7', tr('Letzte 7 Tage')]], zeitraum,
        (v) => this.merke({ zeitraum: v as Daten['zeitraum'] })));
    const ab = zeitraum === 'alles' ? '' : k.letzteTage(stichtag(eintraege.flatMap((e) => e.sitzungen)), Number(zeitraum))[0]!;
    const zeiten = eintraege.map((e) => {
      let minuten = 0;
      for (const [tag, m] of k.minutenJeTag(e.sitzungen)) if (tag >= ab) minuten += m;
      return { ...e, minuten };
    }).filter((x) => x.minuten).sort((x, y) => y.minuten - x.minuten);
    if (!zeiten.length) karte.createDiv({ cls: 'lf-leise', text: tr('In diesem Zeitraum ist keine Lesezeit erfasst.') });
    const alle = this.offen.has(titel);
    rang(karte, zeiten, alle ? Infinity : 5);
    if (zeiten.length > 5) knopf(karte, alle ? tr('Weniger anzeigen') : tr`Alle ${zeiten.length} anzeigen`, () => {
      if (alle) this.offen.delete(titel); else this.offen.add(titel);
      this.plugin.zeichne();
    }).classList.add('lf-breit');
    return karte;
  }

  private jeBuch(el: HTMLElement, buecher: Geladen[]) {
    this.rangliste(el, tr('Lesezeit je Buch'), buecher.map((b) => ({ name: b.titel, sitzungen: b.buch.sitzungen, tut: () => this.merke({ buch: b.datei.path }) })));
  }

  private themen(buecher: Geladen[]) {
    return [...k.jeThema(buecher.map((b) => ({ themen: b.themen, sitzungen: b.buch.sitzungen })))]
      .map(([id, sitzungen]) => ({ id, name: id === k.OHNE_THEMA ? tr('Ohne Thema') : id, sitzungen }));
  }

  /** Zeigt immer alle Themen, damit der Vergleich auch bei gesetztem Filter bleibt. */
  private jeThema(el: HTMLElement, buecher: Geladen[]) {
    if (!this.plugin.themen.length) {
      abschnittKarte(el, tr('Lesezeit je Thema')).createDiv({ cls: 'lf-leise', text: tr('Noch keine Themen vergeben. Öffne ein Buch, tippe auf „Bearbeiten“ und wähle zum Beispiel Theologie oder Biografie.') });
      return;
    }
    const karte = this.rangliste(el, tr('Lesezeit je Thema'), this.themen(buecher).map((x) => ({ ...x, tut: () => {
      this.contentEl.scrollTop = 0; // Filter und gefilterte Zahlen stehen oben
      this.merke({ thema: x.id });
    } })));
    if (buecher.some((b) => b.themen.length > 1)) karte.createDiv({ cls: 'lf-leise', text: tr('Bücher mit mehreren Themen zählen bei jedem davon.') });
  }

  private themenverlauf(el: HTMLElement, buecher: Geladen[]) {
    if (!this.plugin.themen.length) return;
    const monate = k.letzteMonate(k.lokal(new Date()).datum, 12);
    const zeilen = this.themen(buecher).map((x) => ({ ...x, je: k.jeMonat(k.minutenJeTag(x.sitzungen)) }))
      .map((x) => ({ ...x, summe: k.summe(x.je, monate) })).filter((x) => x.summe).sort((x, y) => y.summe - x.summe);
    if (!zeilen.length) return;
    const max = Math.max(...zeilen.flatMap((x) => monate.map((m) => x.je.get(m) ?? 0)));
    const verlauf = klappkarte(el, tr('Themen im Verlauf'), 'themenverlauf', this.offen);
    const netz = verlauf.createDiv({ cls: 'lf-raster lf-themenraster' });
    netz.createDiv();
    for (const m of monate) netz.createDiv({ cls: 'lf-leise', text: 'JFMAMJJASOND'[Number(m.slice(5)) - 1]! });
    const felder: [HTMLElement, string][] = [];
    for (const x of zeilen) {
      netz.createDiv({ cls: 'lf-leise lf-rang-name', text: x.name });
      for (const m of monate) {
        const minuten = x.je.get(m) ?? 0;
        felder.push([netz.createDiv({ cls: `lf-zelle lf-zeit-${k.stufe(minuten, max)}` }), `${x.name}, ${Number(m.slice(5))}/${m.slice(0, 4)}: ${k.dauer(minuten)}`]);
      }
    }
    ablesung(verlauf, netz, tr('Lesezeit je Thema und Monat'), felder, 12, tr('Lesezeit je Monat. Tippe auf ein Feld für den genauen Wert.'));
  }

  /** Zitate, Quellenangaben und Lesezeiten aller gezeigten Bücher. */
  private literatur(el: HTMLElement, buecher: Geladen[]) {
    knopf(el.createDiv({ cls: 'lf-kopf' }), tr('Zitate, Quellen, Lesezeiten'), () => new Weitergeben(this.plugin, tr('Meine Bücher'), buecher.map((g) => ({ g, notizen: [] }))).open());
  }

  private katalog(el: HTMLElement, alle: Geladen[]) {
    const { plugin } = this;
    const { uhr, ordnung, stand: nur } = plugin.daten;
    const { name: thema, passende, waehle } = this.themenfilter(alle);
    const eintraege = passende.filter((b) => !nur || b.stand === nur).map((b) => ({ b, wert: k.fortschritt(b.werte), weiter: k.weiterlesen(b.buch), zuletzt: k.zuletzt(b.buch) }));
    // ladeBuecher liefert nach Titel; sort ist stabil, Gleichstände bleiben also alphabetisch.
    if (ordnung === 'zuletzt') eintraege.sort((x, y) => y.zuletzt - x.zuletzt);
    if (ordnung === 'fortschritt') eintraege.sort((x, y) => y.wert - x.wert);

    const kopf = el.createDiv({ cls: 'lf-karte-kopf' });
    const titel = kopf.createEl('h3');
    // Aktive Filter stehen am Knopf, damit keiner unbemerkt Bücher versteckt.
    const f = bildknopf(kopf, 'sliders-horizontal', [tr('Filter'), [thema, nur].filter(Boolean).join(', ')].filter(Boolean).join(': '), () => { plugin.filterOffen = !plugin.filterOffen; plugin.zeichne(); }, 'lf-filter');
    f.setAttribute('aria-expanded', String(plugin.filterOffen));
    symbol(kopf, 'plus', tr('Neues Buch anlegen'), () => new NeuesBuch(this.app, plugin).open());
    if (plugin.filterOffen) {
      const wahl = el.createDiv({ cls: 'lf-kopf' });
      if (plugin.themen.length) waehle(wahl);
      auswahl(wahl, tr('Lesestatus'), [['', tr('Jeder Status')], ...k.STAENDE.map((x): [string, string] => [x, `${tr(x)} (${passende.filter((b) => b.stand === x).length})`])],
        nur, (v) => this.merke({ stand: v as Daten['stand'] }));
      auswahl(wahl, tr('Reihenfolge'), [['zuletzt', tr('Zuletzt gelesen')], ['titel', tr('Nach Titel')], ['fortschritt', tr('Nach Fortschritt')]], ordnung,
        (v) => this.merke({ ordnung: v as Daten['ordnung'] }));
    }
    // Bei wenigen Büchern sieht man alle auf einen Blick.
    const viele = alle.length >= 8;
    const suche = viele ? el.createEl('input', { cls: 'lf-suche', attr: { type: 'search', placeholder: tr('Titel oder Autor suchen'), 'aria-label': tr('Bücher durchsuchen') } }) : null;
    if (suche) suche.value = plugin.suche;
    const leer = el.createDiv({ cls: 'lf-leise' });
    const netz = el.createDiv({ cls: 'lf-katalog' });
    const felder = eintraege.map(({ b, wert, weiter }) => {
      const feld = netz.createDiv({ cls: 'lf-buch' });
      const oeffne = feld.createEl('button', { cls: 'lf-buch-oeffnen' });
      titelbild(oeffne, b.bild, b.titel);
      oeffne.createDiv({ cls: 'lf-buch-name', text: b.titel });
      oeffne.createDiv({ cls: 'lf-leise', text: uhr?.pfad === b.datei.path ? tr('Lesezeit läuft') : [b.stand === 'Fertig' ? '' : fortschrittText(b, wert), b.stand === 'Lese ich' || (b.stand === 'Will ich lesen' && !b.standVonHand) || (b.stand === 'Fertig' && k.oftText(b)) ? '' : tr(b.stand), k.oftText(b), '★'.repeat(b.bewertung || (b.frueher.at(-1)?.bewertung ?? 0))].filter(Boolean).join(' · ') });
      oeffne.addEventListener('click', () => this.merke({ buch: b.datei.path }));
      if (weiter && !uhr && b.stand !== 'Fertig' && b.stand !== 'Abgebrochen') {
        symbol(feld.createDiv({ cls: 'lf-buch-start' }), 'play', `${b.titel}: ${weiter.neu ? tr('Anfangen') : tr('Weiterlesen')}${weiter.seite ? tr` ab ${k.ortFest(weiter.seite, b.buch.einheit)}` : ''}`,
          () => void plugin.starte(b.datei, weiter.abschnitt.id, weiter.seite).catch(meldung));
      }
      return { b, feld, text: `${b.titel} ${b.datei.basename} ${b.autor}`.toLowerCase() };
    });
    // Am Ende eines langen Regals fände sie niemand, dort genügt das Plus oben.
    if (!viele) {
      const neu = netz.createEl('button', { cls: 'lf-buch lf-buch-oeffnen lf-buch-neu' });
      setIcon(neu.createDiv({ cls: 'lf-bild', attr: { 'aria-hidden': 'true' } }), 'plus');
      neu.createDiv({ cls: 'lf-buch-name', text: tr('Neues Buch') });
      neu.addEventListener('click', () => new NeuesBuch(this.app, plugin).open());
    }
    const unten = el.createDiv();
    // Ohne Neuzeichnen, damit das Suchfeld die Tastatur behält.
    const zeige = () => {
      const worte = suche ? plugin.suche.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const da = felder.filter((x) => { x.feld.hidden = !worte.every((w) => x.text.includes(w)); return !x.feld.hidden; });
      titel.setText(tr`Meine Bücher (${da.length})`);
      leer.setText(da.length ? '' : worte.length ? tr('Kein Buch gefunden.') : alle.length ? tr('Kein Buch passt zum Filter.') : tr('Noch kein Buch angelegt.'));
      unten.empty();
      if (da.length) this.literatur(unten, da.map((x) => x.b));
    };
    suche?.addEventListener('input', () => { plugin.suche = suche.value; zeige(); });
    zeige();
  }

  private kapitel(el: HTMLElement, g: Geladen, karte: k.Seitenkarte | null) {
    const { plugin } = this;
    const { mass } = plugin.daten;
    if (!g.werte.length) {
      el.createEl('p', { text: tr('Dieses Buch hat noch keine Kapitel.') });
      knopf(el.createDiv({ cls: 'lf-kopf' }), tr('Kapitel eintragen'), () => new KapitelErgaenzen(this.app, plugin, g).open(), true);
      return;
    }
    if (karte) this.seitenkarte(el.createDiv(), g, karte, true);
    const je = `min/${k.WORT[g.buch.einheit].eins}`;
    const werte = g.werte.map((w) => ({ w, v: k.intensitaet(w, mass) }));
    // Pro Seite gilt dieselbe Farbskala wie in der Karte, sonst hieße dasselbe Rot zweierlei.
    const max = mass === 'proSeite' && karte ? karte.max : Math.max(0, ...werte.map((x) => (x.w.minuten ? x.v ?? 0 : 0)));
    const wertText = (w: k.Wert, v: number | null) =>
      !w.minuten ? tr('noch nicht gelesen')
        : v === null ? tr`${k.dauer(w.minuten)}, keine Seitenangabe`
          : mass === 'proSeite' ? `${komma(v)}\u00a0${je}, ${k.dauer(w.minuten)}` : k.dauer(w.minuten);
    /** Eine kurze Angabe je Kapitel, der Rest steht aufgeklappt darunter. */
    const kurz = (w: k.Wert) => {
      const status = w.stand;
      if (status === '>') return k.STATUS['>'];
      if (status === 'x') return w.minuten ? k.dauer(w.minuten) : k.STATUS.x;
      return w.anteil && !endeUnklar(g, w.abschnitt) ? prozent(w.anteil) : status === '/' ? k.STATUS['/'] : '';
    };
    const liste = el.createDiv({ cls: 'lf-kapitelliste' });
    if (g.buch.endeOffen) liste.createEl('p', { cls: 'lf-hinweis', text: tr`Die ${g.buch.einheit ? tr('letzte Nummer fehlt') : tr('Seitenzahl des Buchs fehlt')}, darum ist das Ende des letzten Kapitels unklar. Unter „Kapitel ergänzen“ kannst du z. B. „Ende ${g.buch.einheit ? 69 : 710}“ eintragen.` });
    let teil: string | null = null;
    for (const { w, v } of werte) {
      const a = w.abschnitt, merker = `${g.datei.path}\n${a.id}`;
      if (a.teil !== teil) {
        teil = a.teil;
        if (teil) {
          const t = liste.createDiv({ cls: 'lf-teil' });
          t.createSpan({ text: teil });
          const eigene = g.werte.filter((x) => x.abschnitt.teil === teil), wert = k.fortschritt(eigene);
          if (!ohneMass(g, wert) || !eigene.some((x) => endeUnklar(g, x.abschnitt))) t.createSpan({ cls: 'lf-leise', text: prozent(wert) });
        }
      }
      const zeile = liste.createDiv({ cls: 'lf-zeile' });
      const st = zeile.createEl('button', { cls: 'lf-status', attr: { 'aria-label': tr`${k.kapitelname(a)}: ${k.STATUS[w.stand]}. Tippen zum Ändern` } });
      setIcon(st, SYMBOLE[w.stand]);
      st.addEventListener('click', () => void plugin.wechsleStatus(g.datei, a, k.wirksam(k.naechsterStatus(w.stand), w.auto)).catch(meldung));
      zeile.createDiv({ cls: `lf-marke lf-stufe-${k.stufe(v, max)}` });
      const mitte = zeile.createEl('button', { cls: 'lf-mitte lf-kapitel', attr: { 'aria-expanded': String(this.auf.has(merker)) } });
      mitte.createDiv({ text: k.kapitelname(a) });
      mitte.createDiv({ cls: 'lf-leise', text: [kapitelSeiten(g, a), kurz(w)].filter(Boolean).join(' · ') });
      if (!plugin.daten.uhr) symbol(zeile, 'play', tr`Lesezeit für ${k.kapitelname(a)} starten`, () => void plugin.starte(g.datei, a.id, k.weiterIn(g.buch, a)).catch(meldung));
      const mehr = liste.createDiv({ cls: 'lf-mehr' });
      mehr.hidden = !this.auf.has(merker);
      mehr.createDiv({ cls: 'lf-leise', text: [k.STATUS[w.stand], w.minuten ? wertText(w, v) : '', w.zuletzt ? tr`zuletzt ${k.datumKurz(w.zuletzt)}` : '', ...a.marken.map(markenName)].filter(Boolean).join(' · ') });
      bildknopf(mehr, 'plus', tr('Lesezeit nachtragen'), () => plugin.nachtragen(g, a.id, k.weiterIn(g.buch, a)));
      mitte.addEventListener('click', () => {
        mehr.hidden = !mehr.hidden;
        mitte.setAttribute('aria-expanded', String(!mehr.hidden));
        if (mehr.hidden) this.auf.delete(merker); else this.auf.add(merker);
      });
    }
    const unten = el.createDiv({ cls: 'lf-kopf' });
    knopf(unten, tr('Kapitel ergänzen'), () => new KapitelErgaenzen(this.app, plugin, g).open());
    auswahl(unten, tr('Maß'), [['proSeite', tr`Farbe: Minuten pro ${k.WORT[g.buch.einheit].eins}`], ['gesamt', tr('Farbe: Minuten gesamt')]], mass, (v) => this.merke({ mass: v as k.Mass }));
  }

  /** `schmal`: nur der Streifen mit den Kapitelgrenzen, die Ablesung erscheint beim Antippen. */
  private seitenkarte(karte: HTMLElement, g: Geladen, s: k.Seitenkarte, schmal: boolean) {
    const { buch } = g;
    const { eins } = k.WORT[buch.einheit];
    const je = `min/${eins}`;
    const anzahl = s.minuten.length;
    const ort = (platz: number) => `${(platz / anzahl) * 100}%`;
    const laeufe = k.laeufe(s.minuten);
    const mitSeite = g.notizen.filter((e) => e.seite && k.kartenplatz(s, e.seite) >= 0);
    if (mitSeite.length && !schmal) {
      const reihe = karte.createDiv({ cls: 'lf-notizmarken' });
      for (const seite of new Set(mitSeite.map((e) => e.seite!))) reihe.createDiv({ cls: 'lf-notizmarke' }).style.left = ort(k.kartenplatz(s, seite) + 0.5);
    }
    const flaeche = karte.createDiv({ cls: `lf-karte-flaeche${schmal ? ' lf-schmal' : ''}` });
    for (const l of laeufe) {
      if (!l.wert) continue;
      const d = flaeche.createDiv({ cls: `lf-lauf lf-stufe-${k.stufe(l.wert, s.max)}` });
      d.style.left = ort(l.ab);
      d.style.width = `${(l.laenge / anzahl) * 100}%`;
    }
    const marken = karte.createDiv({ cls: 'lf-marken lf-leise' });
    marken.hidden = schmal;
    let teil: string | null = null, letzte = -Infinity;
    for (const a of buch.abschnitte) {
      const platz = a.seiten ? k.kartenplatz(s, a.seiten.von) : -1;
      if (platz < 0) continue;
      const neuerTeil = a.teil !== teil;
      teil = a.teil;
      if (platz) flaeche.createDiv({ cls: `lf-grenze${neuerTeil ? ' lf-grenze-teil' : ''}` }).style.left = ort(platz);
      const m = marken.createDiv({ cls: neuerTeil ? 'lf-tick lf-tick-teil' : 'lf-tick' });
      m.style.left = ort(platz);
      const stelle = platz / anzahl;
      const kurz = /^(?:§\s*)?[\dIVX]+\b/.exec(a.teil)?.[0];
      // Beschriftung nur, wo sie Platz hat; der volle Name steht in der Ablesezeile.
      if (neuerTeil && kurz && stelle - letzte > 0.09 && stelle < 0.95) { m.createSpan({ text: kurz }); letzte = stelle; }
    }
    const zeiger = flaeche.createDiv({ cls: 'lf-zeiger' });
    zeiger.hidden = true;

    const spitze = laeufe.reduce((a, b) => (b.wert > a.wert ? b : a));
    const von = k.kartenseite(s, spitze.ab), bis = k.kartenseite(s, spitze.ab + spitze.laenge - 1);
    const spitzeText = von === bis || von < 0 !== bis < 0 ? k.ortFest(von, buch.einheit) : k.seitenFest(k.bereich(von, bis, buch.einheit));
    const name = (seite: number) => { const a = k.abschnittZuSeite(buch, seite); return a ? k.kapitelname(a) : tr('kein Kapitel'); };
    const zeile = karte.createDiv({
      cls: 'lf-ablesung',
      text: schmal ? '' : spitze.wert ? tr`Am intensivsten: ${spitzeText}, ${name(von)}, ${komma(spitze.wert)}\u00a0${je}` : tr('Noch keine Lesezeit erfasst'),
    });
    let platz = spitze.wert ? spitze.ab : 0;
    const zeige = (neu: number) => {
      platz = Math.min(anzahl - 1, Math.max(0, neu));
      const seite = k.kartenseite(s, platz), m = s.minuten[platz]!;
      const notizen = mitSeite.filter((e) => e.seite === seite).length;
      const text = `${k.ortFest(seite, buch.einheit)}, ${name(seite)}: ${m ? `${komma(m)}\u00a0min` : tr('nicht gelesen')}${notizen ? `, ${notizen === 1 ? tr('1 Notiz') : tr`${notizen} Notizen`}` : ''}`;
      zeile.setText(text);
      zeiger.hidden = false;
      zeiger.style.left = ort(platz + 0.5);
      flaeche.setAttribute('aria-valuenow', String(platz));
      flaeche.setAttribute('aria-valuetext', text);
    };
    for (const [name, wert] of Object.entries({ role: 'slider', 'aria-label': tr`Intensität je ${eins}`, 'data-tooltip-delay': '100000', 'aria-valuemin': 0, 'aria-valuemax': anzahl - 1, 'aria-valuenow': platz })) flaeche.setAttribute(name, String(wert));
    flaeche.tabIndex = 0;
    const vonZeiger = (e: PointerEvent) => {
      const r = flaeche.getBoundingClientRect();
      zeige(Math.floor(((e.clientX - r.left) / r.width) * anzahl));
    };
    flaeche.addEventListener('pointerdown', vonZeiger);
    flaeche.addEventListener('pointermove', vonZeiger);
    // Wischen über die Karte soll nicht die Seitenleiste von Obsidian öffnen.
    for (const art of ['touchstart', 'touchmove']) flaeche.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
    flaeche.addEventListener('keydown', (e) => {
      const schritt = { ArrowRight: 1, ArrowLeft: -1, PageDown: 10, PageUp: -10 }[e.key];
      if (!schritt) return;
      e.preventDefault();
      zeige(platz + schritt);
    });

    if (schmal) return;
    const legende = karte.createDiv({ cls: 'lf-legende lf-leise' });
    legende.createSpan({ text: tr('nicht gelesen') });
    for (let i = 0; i <= 4; i++) legende.createSpan({ cls: `lf-feld lf-stufe-${i}` });
    legende.createSpan({ text: s.max ? tr`ab ${komma(s.max * 0.75)} ${je}` : tr('am intensivsten') });
    if (mitSeite.length) karte.createDiv({ cls: 'lf-leise', text: tr('▾ Lesenotiz auf dieser Seite') });
    if (s.geschaetzt) karte.createDiv({ cls: 'lf-leise', text: tr`${s.geschaetzt === 1 ? tr('1 Lesezeit ohne Seitenangabe ist') : tr`${s.geschaetzt} Lesezeiten ohne Seitenangabe sind`} gleichmäßig auf das Kapitel verteilt.` });
    if (s.ohne) karte.createDiv({ cls: 'lf-leise', text: tr`${k.dauer(s.ohne)} ohne passende Seite sind nicht in der Karte.` });
  }

  private notizen(el: HTMLElement, g: Geladen) {
    const { notiz } = g;
    const karte = abschnittKarte(el, tr`Lesenotizen${g.notizen.length ? ` (${g.notizen.length})` : ''}`, (rechts) =>
      knopf(rechts, tr('Neue Notiz'), () => new NotizSchreiben(this.plugin, g).open()));
    if (!notiz) {
      karte.createDiv({ cls: 'lf-leise', text: tr`Gedanken, Zitate, Fragen, Thesen und Definitionen mit Seitenzahl. Sie stehen in einer eigenen Notiz${this.plugin.daten.notizordner ? tr` im Ordner „${this.plugin.daten.notizordner}“` : ''}.` });
      return;
    }
    const zu = (zeile: number) => void this.app.workspace.getLeaf('tab').openFile(notiz, { eState: { line: zeile } }).catch(meldung);
    const offene = g.notizen.filter((e) => e.offen);
    // Offene Fragen zuerst, danach nach Seite; die ganze Liste steht in der Notiz.
    for (const e of [...offene, ...g.notizen.filter((x) => !x.offen)].slice(0, 30)) {
      const z = notizzeile(karte, this.plugin, g, e);
      z.createDiv({ cls: 'lf-leise', text: [e.seite ? k.ortFest(e.seite, g.buch.einheit) : tr('Ohne Seite'), e.offen ? tr('offene Frage') : tr(e.art)].join(' · ') });
      if (e.text) z.createDiv({ cls: 'lf-notiz-text', text: e.text });
      zeigeBilder(z, this.plugin, notiz, e.bilder);
      z.addEventListener('click', () => zu(e.zeile));
    }
    knopf(karte, g.notizen.length > 30 ? tr`Alle ${g.notizen.length} in der Notiz lesen` : tr('Lesenotizen öffnen'), () => zu(0));
  }

  private verlauf(el: HTMLElement, sitzungen: k.Sitzung[], nurZeit: boolean) {
    const { verlauf } = this.plugin.daten;
    const menge = nurZeit ? 'minuten' : this.plugin.daten.menge;
    const heute = k.lokal(new Date()).datum;
    const jeTag = menge === 'minuten' ? k.minutenJeTag(sitzungen) : k.seitenJeTag(sitzungen);
    const tage = verlauf === 'tage';
    const spalten = tage ? k.letzteTage(stichtag(sitzungen), 30) : k.letzteMonate(heute, 12);
    const daten = tage ? jeTag : k.jeMonat(jeTag);
    const name = (s: string) => (tage ? k.datumKurz(s) : `${Number(s.slice(5))}/${s.slice(0, 4)}`);
    const text = (n: number) => (menge === 'minuten' ? k.dauer(n) : (n === 1 ? tr('1\u00a0Seite') : tr`${n}\u00a0Seiten`));
    const karte = abschnittKarte(el, tr('Wie viel ich lese'), (rechts) => {
      if (!nurZeit) auswahl(rechts, tr('Menge'), [['minuten', tr('Zeit')], ['seiten', tr('Seiten')]], menge, (v) => this.merke({ menge: v as Daten['menge'] }));
      auswahl(rechts, tr('Verlauf'), [['tage', tr('30 Tage')], ['monate', tr('12 Monate')]], verlauf, (v) => this.merke({ verlauf: v as Daten['verlauf'] }));
    });
    const gelesen = spalten.filter((t) => daten.get(t)).length;
    saeulen(karte, tr('Wie viel ich lese'), spalten.map((t) => ({ name: name(t), wert: daten.get(t) ?? 0 })), [name(spalten[0]!), name(spalten[Math.floor((spalten.length - 1) / 2)]!), tage ? tr('heute') : tr('jetzt')], text,
      `${tage ? tr('30 Tage') : tr('12 Monate')}: ${text(k.summe(daten, spalten))}${tage ? (gelesen === 1 ? tr(', gelesen an 1 Tag') : tr`, gelesen an ${gelesen} Tagen`) : ''}`);
  }

  private raster(el: HTMLElement, sitzungen: k.Sitzung[]) {
    const r = k.wochenraster(sitzungen);
    const max = Math.max(...r.flat());
    const karte = klappkarte(el, tr('Wann ich lese'), 'raster', this.offen);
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
        felder.push([netz.createDiv({ cls: `lf-zelle lf-zeit-${k.stufe(n, max)}` }), text]);
      });
    });
    ablesung(karte, netz, tr('Lesezeit nach Wochentag und Uhrzeit'), felder, 8, beste.text);
  }

  private protokoll(el: HTMLElement, buecher: Geladen[]) {
    const alle = buecher.flatMap((b) => b.buch.sitzungen.map((s) => ({ s, b })))
      .sort((x, y) => wann(y.s) - wann(x.s));
    const fremd = alle.filter(({ s, b }) => !k.verteile(b.buch, s).size).length;
    const kaputt = buecher.reduce((n, b) => n + b.buch.fehlerhaft.length, 0);
    if (fremd) el.createEl('p', { cls: 'lf-hinweis', text: tr`${fremd === 1 ? tr('1 Lesezeit gehört') : tr`${fremd} Lesezeiten gehören`} zu keinem Kapitel (umbenannt?). Sie zählen mit, erscheinen aber nicht in der Farbkarte.` });
    if (kaputt) el.createEl('p', { cls: 'lf-hinweis', text: tr`${kaputt === 1 ? tr('1 Zeile im Leseprotokoll ist nicht lesbar und zählt') : tr`${kaputt} Zeilen im Leseprotokoll sind nicht lesbar und zählen`} nicht mit.` });
    const d = klappkarte(el, tr`Leseprotokoll (${alle.length})`, `protokoll ${this.plugin.daten.buch}`, this.offen);
    if (!alle.length) return void d.createEl('p', { cls: 'lf-leise', text: tr('Noch keine Lesezeit erfasst.') });
    const t = d.createDiv({ cls: 'lf-tabelle' }).createEl('table');
    const kopf = t.createEl('tr');
    for (const s of ['', tr('Wann'), tr('Dauer'), tr('Seiten'), tr('Kapitel¦eins')]) kopf.createEl('th', { text: s });
    for (const { s, b } of alle.slice(0, 200)) {
      const auf = [...k.verteile(b.buch, s).keys()];
      const wo = auf.length > 1 ? auf.map((id) => k.kapitelname(b.buch.abschnitte.find((a) => a.id === id)!)).join(' + ') : auf[0] ?? s.abschnitt;
      const z = t.createEl('tr');
      symbol(z.createEl('td'), 'pencil', tr`Lesezeit vom ${k.datumKurz(s.datum)} ${s.zeit} ändern`, () => new Eintrag(this.app, this.plugin, b, s.abschnitt, null, null, s).open());
      for (const text of [`${k.datumLang(s.datum)} ${s.zeit}${vermerk(s).replace(' |', '')}`, k.dauer(s.minuten), k.seitenFest(s.seiten), wo]) z.createEl('td', { text });
    }
    d.createEl('p', { cls: 'lf-leise', text: tr`${alle.length > 200 ? tr('Die letzten 200 Lesezeiten. ') : ''}Mit dem Stift änderst oder löschst du eine.` });
  }
}
