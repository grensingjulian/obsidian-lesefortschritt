import { Notice, Plugin, TFile, debounce, normalizePath } from 'obsidian';
import * as k from './kern.ts';
import * as isbn from './isbn.ts';
import * as n from './notizen.ts';
import * as doi from './doi.ts';
import { knopf, linkziel, meldung, text } from './bausteine.ts';
import { NOTIZEN_SCHRITT } from './notizansicht.ts';
import { NotizSchreiben } from './notizdialog.ts';
import { buchtitel, dateiname, liesWerkart, OHNE_ANGABEN, VERLAGSFELDER, type Verlagsangaben } from './quelle.ts';
import { PLANDATEI, parsePlan, uebernimm, vereinePlaene, type Planung } from './leseplan.ts';
import { jeDatei, Speicher, zieheUm } from './speicher.ts';
import { ergaenzeSitzungen, fehlende, zwillinge } from './zwilling.ts';
import { zeigeStellen } from './bibel.ts';
import * as b from './bibellesen.ts';
import { BibelEintrag } from './bibeldialoge.ts';
import type { Zeitwahl } from './zeittafel.ts';
import { geraeteversatz, geraetezone, setzeHeimat } from './zeit.ts';
import { type Daten, type Geladen, type Uhr, type Buchreiter, ANSICHT, BIBEL, NOTIZEN, SCHLUESSEL } from './typen.ts';
import { ALLE, Ansicht } from './ansicht.ts';
import { NeuesBuch } from './buchdialoge.ts';
import { Einstellungen } from './einstellungen.ts';
import { hole } from './buchdienst.ts';
import { Eintrag, LiestDuNoch } from './lesezeitdialog.ts';
import { setzeSprache, tr, type Sprache } from './sprache.ts';

const GERAETESTAND = 'lesefortschritt-geraet';
type Sondernotiz = 'leseplan' | 'bibellesen' | 'bibelnotizen';
const SONDERNOTIZEN: Record<Sondernotiz, string> = { leseplan: 'Leseplan', bibellesen: 'Bibellesen', bibelnotizen: 'Bibelnotizen' };
const lesespeicher = () => jeDatei((t) => { const buch = k.parseBuch(t); return { buch, werte: k.werte(buch) }; });

export default class Lesefortschritt extends Plugin {
  daten: Daten = { uhr: null, buch: ALLE, mass: 'proSeite', menge: 'minuten', verlauf: 'tage', zeitraum: 'alles', ordnung: 'zuletzt', buchordner: 'Bücher', notizordner: 'Lesenotizen', entwuerfe: {}, entwurf: null, tiefe: 'alles', thema: '', stand: '', lehrstueck: '', zitat: true, fundstelle: 'voll', literatur: false, verschieden: [], heimat: '', sprache: 'de', bibel: true, spaet: false, bibelkarte: 'oft', uebersetzung: '', pruefungen: [], ziele: [] };
  private speicher = new Speicher();
  /** Zuletzt gelesener oder geschriebener Inhalt von data.json */
  private geschrieben = '';
  /** Termine und Leseziele aus der Notiz „Leseplan“ */
  planung: Planung = { termine: [], ziele: [] };
  /** Lesungen und Pläne aus der Notiz „Bibellesen“ */
  bibel: b.Bibel = { lesungen: [], plaene: [], striche: [], fehlerhaft: [] };
  /** Bibelnotizen in Gestalt eines Buchs, damit Suche, Zitate und Weitergeben sie wie Lesenotizen behandeln. Mehrere nur nach einer Sync-Kopie. */
  bibelnotizen: Geladen[] = [];
  /** Stelle der letzten Bibelnotiz, solange die Uhr läuft */
  bibelstelle = '';
  /** Eben angelegte Notizen, deren Eigenschaften Obsidian noch nicht kennt */
  private neueNotizen = new Map<Sondernotiz, string>();
  /** Zuletzt geladene Bücher */
  geladen: Geladen[] = [];
  /** Suche in „Notizen“ und Jahr des Rückblicks gelten nur bis zum Neustart. */
  filter: n.Filter = { suche: '', art: '', stichwort: '', bibel: '', quelle: '' };
  jahr = '';
  /** Suche über „Meine Bücher“, Monat und aufgeklappter Tag im Kalender, aufgeklappte Kapitel je Termin und Buch */
  suche = '';
  kalendermonat = '';
  kalendertag = '';
  offeneTermine = new Set<string>();
  /** Aufgeklapptes Buch der Bibelkarte mit den gewählten Kapiteln, Jahr im Jahresblatt */
  bibelbuch: number | null = null;
  bibelwahl = new Set<b.Kapitel>();
  bibeljahr = '';
  zeitwahl: Zeitwahl = { teil: 'at', art: 'passend', buch: null, links: { at: 0, nt: 0 } };
  /** Karte, zu der das nächste Zeichnen rollt */
  springe = '';
  /** Solange die Uhr läuft: Lesebildschirm oder die übrige Ansicht */
  lesen = true;
  reiter: Buchreiter = 'kapitel';
  filterOffen = false;
  notizfilterOffen = false;
  /** So viele Lesenotizen zeigt „Notizen“ schon, damit man nach einem Abstecher ins Buch wieder dort landet. */
  notizenGezeigt = NOTIZEN_SCHRITT;
  private ruecknahme: Notice | null = null;
  private rueckbox: HTMLElement | null = null;
  private fragt = false;
  private frageAb = 0;
  /** Pfade der zuletzt gezeichneten Bücher und Lesenotizen */
  private eigene = new Set<string>();
  /** Dateien, die beim letzten Laden nicht zu lesen waren. Sie fehlen in der Ansicht, geändert wird an ihnen nichts. */
  unlesbar: string[] = [];
  private seit = Date.now();
  private gelesen = lesespeicher();
  private geleseneNotizen = jeDatei(n.parseNotizen);
  private geleseneBibel = jeDatei(b.parseBibel);
  private geleseneBibelnotizen = jeDatei(n.parseBibelnotizen);
  /** Alle vergebenen Themen, alphabetisch */
  themen: string[] = [];
  /** Stichworte aller Lesenotizen, häufigste zuerst */
  stichworte: string[] = [];

  private symbolleiste: HTMLElement | null = null;

  async onload() {
    await this.ladeDaten(this.app.loadLocalStorage(GERAETESTAND));
    // Auf einem neuen Gerät kommt data.json oft erst nach dem Start an. Bis zur ersten Eingabe also nichts anlegen, was sie überschreiben könnte.
    if (this.geschrieben !== 'null') await this.sichere().catch(meldung);
    this.registerView(ANSICHT, (blatt) => new Ansicht(blatt, this));
    this.symbolleiste = this.addRibbonIcon('book-open-check', tr('Lesefortschritt öffnen'), () => void this.oeffne().catch(meldung));
    this.befehle();
    // Für Kurzbefehle am iPhone. Ein Link kann von überall kommen, darum startet oder öffnet er nur.
    this.registerObsidianProtocolHandler('lesefortschritt', (p) => void this.vomLink(p['aktion'] ?? '').catch(meldung));
    this.addSettingTab(new Einstellungen(this.app, this));
    // Nachfrage beim Öffnen, beim Zurückkehren in die App und während sie offen ist.
    this.app.workspace.onLayoutReady(() => { this.frageNach(); void this.uebernimmPlan().catch(meldung); });
    this.registerDomEvent(document, 'visibilitychange', () => { if (!document.hidden) this.frageNach(); });
    this.registerInterval(window.setInterval(() => this.frageNach(), 60000));
    const neu = debounce(() => this.zeichne(), 200, true);
    // Der übrige Vault geht das Plugin nichts an: nur auf eigene Notizen reagieren.
    this.registerEvent(this.app.metadataCache.on('changed', (d) => { if (this.betrifft(d)) neu(); }));
    this.registerEvent(this.app.vault.on('delete', (d) => { if (this.eigene.has(d.path)) neu(); }));
    this.registerEvent(this.app.vault.on('rename', (datei, alt) => {
      if (datei instanceof TFile) this.daten = zieheUm(this.daten, alt, datei.path);
      if (!this.eigene.has(alt) && !(datei instanceof TFile && this.betrifft(datei))) return;
      void this.sichere().catch(meldung);
      neu();
    }));
  }

  private befehle() {
    this.addCommand({ id: 'oeffnen', name: tr('Übersicht öffnen'), callback: () => void this.oeffne().catch(meldung) });
    this.addCommand({ id: 'neues-buch', name: tr('Neues Buch anlegen'), callback: () => new NeuesBuch(this.app, this).open() });
    this.addCommand({ id: 'notiz', name: tr('Lesenotiz schreiben'), callback: () => void this.schreibeNotiz().catch(meldung) });
    this.addCommand({ id: 'weiterlesen', name: tr('Weiterlesen im zuletzt gelesenen Buch'), callback: () => void this.weiterlesen().catch(meldung) });
    this.addCommand({ id: 'bibel', name: tr('Bibellesen öffnen'), checkCallback: (pruefen) => {
      if (this.daten.bibel && !pruefen) void this.oeffneBibel().catch(meldung);
      return this.daten.bibel;
    } });
    this.addCommand({ id: 'bibel-lesen', name: tr('Bibel lesen mit Uhr'), checkCallback: (pruefen) => {
      if (this.daten.bibel && !pruefen) void this.liesBibel().catch(meldung);
      return this.daten.bibel;
    } });
    this.addCommand({ id: 'bibelnotiz', name: tr('Bibelnotiz schreiben'), checkCallback: (pruefen) => {
      if (this.daten.bibel && !pruefen) this.schreibeBibelnotiz();
      return this.daten.bibel;
    } });
    this.addCommand({ id: 'pause', name: tr('Lesezeit pausieren oder fortsetzen'), checkCallback: (pruefen) => {
      if (this.daten.uhr && !pruefen) void this.pause().catch(meldung);
      return !!this.daten.uhr;
    } });
  }

  private async ladeDaten(geraet: object | null) {
    const datei = await this.loadData(), vorher = this.daten.heimat;
    this.geschrieben = JSON.stringify(datei);
    this.daten = this.speicher.lade(this.daten, datei, geraet);
    const { heimat } = this.daten;
    setzeSprache(this.daten.sprache);
    setzeHeimat(this.daten.heimat ||= geraetezone());
    this.setzeSpaet();
    // Was zuletzt gelesen wurde, hängt an der Heimatzone.
    if (heimat !== vorher) this.gelesen = lesespeicher();
  }

  /** Betrifft nur, was das Plugin anzeigt. An den Notizen ändert sich nichts. */
  stelleSpracheUm(sprache: Sprache) {
    setzeSprache(sprache);
    this.befehle(); // ersetzt die gleichnamigen
    this.symbolleiste?.setAttribute('aria-label', tr('Lesefortschritt öffnen'));
    this.filter.bibel = ''; // „Joh 3“ heißt jetzt „John 3“
    this.merke({ sprache });
  }

  /** Der Umfang der Bibel entscheidet, was „Gen–Offb“ heißt. */
  setzeSpaet() {
    b.setzeSpaet(this.daten.spaet);
    this.geleseneBibel = jeDatei(b.parseBibel);
    this.geleseneBibelnotizen = jeDatei(n.parseBibelnotizen);
  }

  async setzeHeimatzone(zone: string) {
    this.daten.heimat = zone;
    setzeHeimat(zone);
    this.gelesen = lesespeicher(); // Was zuletzt gelesen wurde, hängt an der Heimatzone.
    await this.sichere();
    this.zeichne();
  }

  async onExternalSettingsChange() {
    await this.ladeDaten(this.speicher.teile(this.daten).geraet);
    await this.uebernimmPlan();
    this.zeichne();
  }

  private betrifft(d: TFile) {
    const f = this.app.metadataCache.getFileCache(d)?.frontmatter;
    return this.eigene.has(d.path) || f?.['lesebuch'] === true || f?.['leseplan'] === true || f?.['bibellesen'] === true || f?.['bibelnotizen'] === true;
  }

  /** Einziger Weg, eine Notiz zu ändern: hält Windows-Zeilenenden ein. */
  aendere(datei: TFile, f: (text: string) => string) { return this.app.vault.process(datei, (t) => k.mitZeilenenden(t, f)); }

  // ---------- Leseplan ----------

  /** Notiz mit der Eigenschaft `leseplan`, `bibellesen` oder `bibelnotizen`. Nach einer Sync-Kopie können es mehrere sein, die am erwarteten Ort zuerst. */
  private sondernotizen(art: Sondernotiz): TFile[] {
    const ordner = this.daten.notizordner.trim() ? normalizePath(this.daten.notizordner) : '';
    const name = SONDERNOTIZEN[art];
    const erwartet = [this.neueNotizen.get(art) ?? '', ordner && ordner !== '/' ? `${ordner}/${name}.md` : `${name}.md`];
    return this.app.vault.getMarkdownFiles().filter((d) => {
      const cache = this.app.metadataCache.getFileCache(d);
      // Frisch angelegt oder beim Start kennt Obsidian die Eigenschaften noch nicht.
      return cache?.frontmatter ? cache.frontmatter[art] === true : !cache && erwartet.includes(d.path);
    }).sort((a, b) => Number(erwartet.includes(b.path)) - Number(erwartet.includes(a.path)) || a.path.localeCompare(b.path));
  }

  /** `f` läuft über jede Notiz dieser Art; neue Einträge gehören nur in die erste. */
  private async aendereSondernotiz(art: Sondernotiz, vorlage: string, f: (text: string, erste: boolean) => string, anlegen: boolean) {
    const dateien = this.sondernotizen(art);
    if (!dateien.length && anlegen) this.neueNotizen.set(art, await this.speichereDatei(SONDERNOTIZEN[art], 'md', f(vorlage, true)));
    for (const [i, d] of dateien.entries()) await this.aendere(d, (t) => f(t, !i));
  }

  async aenderePlan(f: (text: string, erste: boolean) => string, anlegen: boolean) {
    await this.aendereSondernotiz('leseplan', PLANDATEI, f, anlegen);
    await this.ladePlan();
  }

  private async ladePlan(unlesbar: string[] = []) {
    const plaene = await Promise.all(this.sondernotizen('leseplan').map((d) => this.versuche(d, unlesbar, async () => parsePlan(await this.app.vault.cachedRead(d)))));
    this.planung = vereinePlaene([...plaene.flatMap((p) => p ?? []), { termine: this.daten.pruefungen, ziele: this.daten.ziele }]);
  }

  private async uebernimmPlan() {
    const { pruefungen, ziele } = this.daten;
    if (!pruefungen.length && !ziele.length) return;
    await this.aenderePlan((t, erste) => (erste ? uebernimm(t, { termine: pruefungen, ziele }) : t), true);
    // Erst leeren, wenn die Notiz geschrieben ist.
    this.daten.pruefungen = [];
    this.daten.ziele = [];
    await this.sichere();
  }

  // ---------- Bibellesen ----------

  private async ladeBibel(unlesbar: string[] = []) {
    const alle = this.daten.bibel ? await Promise.all(this.sondernotizen('bibellesen').map((d) => this.versuche(d, unlesbar, async () => this.geleseneBibel.lies(d.path, await this.app.vault.cachedRead(d))))) : [];
    this.bibel = b.vereineBibeln(alle.flatMap((x) => x ?? []));
  }

  private async ladeBibelnotizen(unlesbar: string[]) {
    const angaben = { titel: tr('Bibel'), autor: '', isbn: '' }, buch = k.parseBuch(''), dateien = this.daten.bibel ? this.sondernotizen('bibelnotizen') : [];
    const alle = await Promise.all(dateien.map((d) => this.versuche(d, unlesbar, async () => this.geleseneBibelnotizen.lies(d.path, await this.app.vault.cachedRead(d)))));
    this.bibelnotizen = n.ohneKopien(alle.map((x) => x ?? [])).map((notizen, i) => ({
      ...angaben, notizen, datei: dateien[i]!, notiz: dateien[i]!, buch, werte: [], themen: [], bild: null, format: 'Buch', stand: 'Lese ich', standVonHand: false,
      fertig: '', fertige: [], frueher: [], bewertung: 0, fazit: '', quelle: { ...OHNE_ANGABEN, ...angaben, doi: '', werkart: '' },
    }));
  }

  async aendereBibel(f: (text: string, erste: boolean) => string, anlegen: boolean) {
    await this.aendereSondernotiz('bibellesen', b.BIBELDATEI, f, anlegen);
    await this.ladeBibel();
    this.zeichne();
  }

  /** Kapitel mit einem Tipp als heute gelesen eintragen, mit Rückgängig. */
  async bibelGelesen(kapitel: b.Kapitel[]) {
    const l: b.Lesung = { datum: k.lokal(new Date()).datum, stellen: b.alsStellen(kapitel), minuten: 0, uebersetzung: this.daten.uebersetzung };
    await this.aendereBibel((t, erste) => (erste ? b.trageLesungEin(t, l, true) : t), true);
    this.zuruecknehmbar(tr`Heute gelesen: ${b.kapitelFest(kapitel)}`, () => this.aendereBibel((t, erste) => (erste ? kapitel.reduce((x, y) => b.nimmHeraus(x, l.datum, y), t) : t), false));
  }

  /** Zählt an der Strichliste. Steht eine Stelle nur in einer Sync-Kopie, wird sie dort geändert. */
  async aendereStriche(aenderungen: b.Strichaenderung[]) {
    const da = new Set(this.bibel.striche.map((s) => b.stellenText(s.stellen)));
    await this.aendereBibel((t, erste) => b.setzeStriche(t, aenderungen, (name) => erste && !da.has(name)), true);
  }

  async loescheStrich(s: b.Strich) {
    await this.aendereStriche([{ stellen: s.stellen, neu: () => 0 }]);
    this.zuruecknehmbar(tr`Aus der Strichliste gelöscht: ${b.stellenAnzeige(s.stellen)}`, () => this.aendereStriche([{ stellen: s.stellen, neu: (x) => x + s.mal }]));
  }

  /** Ohne Kapitel läuft nur die Uhr, dann fragt erst das Beenden, was gelesen wurde. */
  async starteBibel(kapitel: b.Kapitel[] = []) {
    if (!this.daten.uhr) this.bibelstelle = '';
    await this.starteUhr({ pfad: BIBEL, abschnitt: b.stellenText(b.alsStellen(kapitel)), seite: null });
  }

  /** Startet die Uhr oder zeigt die laufende Lesezeit, wie `weiterlesen` bei Büchern. */
  async liesBibel() {
    if (!this.daten.uhr) await this.starteBibel();
    this.lesen = true;
    await this.oeffneBibel();
  }

  async oeffneBibel() {
    this.merke({ buch: BIBEL });
    await this.oeffne();
  }

  // ---------- Doppelte Bücher ----------

  doppelte(): [Geladen, Geladen][] {
    return zwillinge(this.geladen).filter(([a, b]) => !this.daten.verschieden.some((x) => x.includes(a.datei.path) && x.includes(b.datei.path)));
  }

  trenne(a: string, b: string) { this.merke({ verschieden: [...this.daten.verschieden, [a, b]] }); }

  /** Holt fehlende Lesezeiten aus `weg` und lässt `weg` nicht mehr mitzählen. Gelöscht wird nichts. */
  async behalte(g: Geladen, weg: Geladen): Promise<string> {
    const quelle = k.parseBuch(await this.app.vault.read(weg.datei));
    let dazu = 0;
    await this.aendere(g.datei, (t) => { dazu = fehlende(k.parseBuch(t), quelle).length; return ergaenzeSitzungen(t, quelle); });
    const notizen = this.app.metadataCache.getFileCache(weg.datei)?.frontmatter?.['lesenotizen'];
    if (notizen && !g.notiz) await this.app.fileManager.processFrontMatter(g.datei, (f) => { f.lesenotizen = notizen; });
    await this.app.fileManager.processFrontMatter(weg.datei, (f) => { f.lesebuch = false; });
    const alt = weg.datei.path, neu = g.datei.path, entwurf = n.entwurfVon(this.daten, alt);
    if (this.daten.uhr?.pfad === alt) this.daten.uhr.pfad = neu;
    if (this.daten.buch === alt) this.daten.buch = neu;
    if (entwurf) {
      const da = n.entwurfVon(this.daten, neu), { [alt]: _, ...andere } = this.daten.entwuerfe;
      if (this.daten.entwurf?.pfad === alt || this.daten.entwurf?.pfad === neu) this.daten.entwurf = null;
      this.daten.entwuerfe = { ...andere, [neu]: { ...entwurf, ...da, text: [da?.text, entwurf.text].filter(Boolean).join('\n\n') } };
    }
    await this.sichere();
    this.zeichne();
    const andere = g.notiz && weg.notiz && g.notiz.path !== weg.notiz.path ? tr` Die Lesenotizen der anderen stehen weiter in „${weg.notiz.path}“.` : '';
    return tr`${k.lesezeitzahl(dazu)} übernommen. „${weg.datei.path}“ zählt nicht mehr mit.${andere}`;
  }

  /** Pfad im Ordner, der bei Bedarf angelegt wird; leer heißt Hauptebene des Vaults. */
  async imOrdner(ordner: string, name: string) {
    const o = ordner.trim() ? normalizePath(ordner) : '';
    if (!o || o === '/') return name;
    if (!this.app.vault.getAbstractFileByPath(o)) {
      await this.app.vault.createFolder(o).catch((e) => { throw new Error(tr`Der Ordner „${o}“ lässt sich nicht anlegen. Gibt es ihn schon in anderer Schreibweise? (${text(e?.message)})`); });
    }
    return `${o}/${name}`;
  }

  /** data.json wird nur geschrieben, wenn sich etwas für alle Geräte ändert. */
  async sichere() {
    // Inzwischen angekommen? Dann gilt sie, nur was dieses Gerät angeht, bleibt.
    if (this.geschrieben === 'null' && await this.loadData()) await this.ladeDaten(this.speicher.teile(this.daten).geraet);
    const { datei, geraet } = this.speicher.teile(this.daten);
    this.app.saveLocalStorage(GERAETESTAND, geraet);
    const inhalt = JSON.stringify(datei);
    if (inhalt === this.geschrieben) return;
    await this.saveData(datei);
    this.geschrieben = inhalt;
  }

  zeichne() {
    for (const blatt of this.app.workspace.getLeavesOfType(ANSICHT)) {
      if (blatt.view instanceof Ansicht) void blatt.view.zeichne().catch(meldung);
    }
  }

  async oeffne() {
    let blatt = this.app.workspace.getLeavesOfType(ANSICHT)[0];
    if (!blatt) {
      blatt = this.app.workspace.getLeaf('tab');
      await blatt.setViewState({ type: ANSICHT, active: true });
    }
    await this.app.workspace.revealLeaf(blatt);
  }

  /** Eine einzelne Datei, die sich nicht lesen lässt, darf nicht alles andere mitreißen. */
  private async versuche<T>(datei: TFile, unlesbar: string[], lies: () => Promise<T>): Promise<T | null> {
    try { return await lies(); } catch (e) {
      console.warn('Lesefortschritt: nicht lesbar', datei.path, e);
      unlesbar.push(datei.path);
      return null;
    }
  }

  async ladeBuecher(): Promise<Geladen[]> {
    const unlesbar: string[] = [];
    const dateien = this.app.vault.getMarkdownFiles()
      .filter((d) => this.app.metadataCache.getFileCache(d)?.frontmatter?.['lesebuch'] === true)
      .sort((a, b) => a.basename.localeCompare(b.basename, 'de'));
    const geladen = await Promise.all(dateien.map((datei) => this.versuche(datei, unlesbar, async () => {
      const { buch, werte } = this.gelesen.lies(datei.path, await this.app.vault.cachedRead(datei));
      const f = this.app.metadataCache.getFileCache(datei)?.frontmatter ?? {};
      const pfad = linkziel(f['titelbild']);
      const bild = pfad ? this.app.metadataCache.getFirstLinkpathDest(pfad, datei.path) : null;
      const notiz = this.notizVon(datei);
      const verlag = Object.fromEntries(VERLAGSFELDER.map(([x]) => [x, text(f[x])])) as unknown as Verlagsangaben;
      const { stand, vonHand, fertig } = k.lesestand(text(f['lesestatus']), text(f['fertig']), buch, k.fortschritt(werte));
      const frueher = buch.runden.slice(0, -1);
      const bewertung = Math.round(Number(f['bewertung']) || 0);
      const titel = buchtitel(datei.basename, text(f['titel']));
      return {
        stand, standVonHand: vonHand, fertig, frueher, fertige: [...frueher.map((x) => x.fertig), fertig].filter(Boolean), bewertung: bewertung >= 1 && bewertung <= 5 ? bewertung : 0, fazit: text(f['fazit']),
        format: (buch.einheit ? text(f['format']) || 'Randnummern' : 'Buch') as k.Format,
        notiz, notizen: (notiz && await this.versuche(notiz, unlesbar, async () => this.geleseneNotizen.lies(notiz.path, await this.app.vault.cachedRead(notiz)))) ?? [],
        datei, titel, buch, werte, autor: text(f['autor']), isbn: text(f['isbn']),
        quelle: { ...verlag, titel, autor: text(f['autor']), isbn: text(f['isbn']), doi: doi.liesDoi(text(f['doi'])) ?? text(f['doi']), werkart: liesWerkart(text(f['werkart']), verlag) },
        themen: k.liesThemen(f['themen']),
        bild: bild ? this.app.vault.getResourcePath(bild) : null,
      };
    })));
    const buecher = geladen.flatMap((b) => b ?? []);
    k.gleicheSchreibweise(buecher.map((b) => b.themen)).forEach((themen, i) => { buecher[i]!.themen = themen; });
    await this.ladeBibelnotizen(unlesbar);
    this.themen = [...new Set(buecher.flatMap((b) => b.themen))].sort((a, b) => a.localeCompare(b, 'de'));
    this.stichworte = n.alleStichworte([...buecher, ...this.bibelnotizen].flatMap((b) => b.notizen)).map((x) => x.name.replace(/_/g, ' '));
    this.eigene = new Set([...buecher.flatMap((b) => (b.notiz ? [b.datei.path, b.notiz.path] : [b.datei.path])), ...(['leseplan', 'bibellesen', 'bibelnotizen'] as const).flatMap((art) => this.sondernotizen(art)).map((d) => d.path)]);
    await this.ladePlan(unlesbar);
    await this.ladeBibel(unlesbar);
    this.geleseneBibel.behalte(this.eigene);
    this.geleseneBibelnotizen.behalte(this.eigene);
    this.gelesen.behalte(this.eigene);
    this.geleseneNotizen.behalte(this.eigene);
    for (const pfad of unlesbar) this.eigene.add(pfad);
    this.unlesbar = [...new Set(unlesbar)];
    this.geladen = buecher;
    return buecher;
  }

  merke(teil: Partial<Daten>) {
    if (teil.buch !== undefined) { this.lesen = false; this.reiter = 'kapitel'; }
    Object.assign(this.daten, teil);
    void this.sichere().catch(meldung);
    this.zeichne();
  }

  /** '' heißt: Der Status ergibt sich wieder von selbst. */
  async setzeStand(datei: TFile, stand: '' | k.Stand) {
    await this.app.fileManager.processFrontMatter(datei, (f) => {
      if (stand) f.lesestatus = stand; else delete f.lesestatus;
      if (stand === 'Fertig') f.fertig ??= k.lokal(new Date()).datum;
      // Ist ohnehin alles gelesen, bleibt das Datum.
      else if (stand || !this.geladen.some((g) => g.datei === datei && k.istGanz(g.werte))) delete f.fertig;
    });
  }

  /** Ändert Lesezeiten oder Status und hält fest, wann das Buch fertig wurde, wenn das Protokoll es nicht sagt. Zurück kommt das neue Datum und ob ein altes weg ist. `bisher` ist der Tag, den die Lesezeit vor der Änderung hatte. */
  async buche(datei: TFile, tag: string, f: (text: string) => string, bisher = tag): Promise<{ gemerkt: string; weg: boolean }> {
    let vorher = '', nachher = '';
    await this.aendere(datei, (t) => { vorher = t; return nachher = f(t); });
    const neu = k.fertigMerken(k.parseBuch(vorher), k.parseBuch(nachher), text(this.app.metadataCache.getFileCache(datei)?.frontmatter?.['fertig']), tag);
    if (neu) await this.app.fileManager.processFrontMatter(datei, (x) => { x.fertig = neu; });
    return { gemerkt: neu, weg: await this.raeumeFertig(datei, vorher, nachher, bisher) };
  }

  async loescheSitzung(datei: TFile, s: k.Sitzung) {
    let vorher = '', nachher = '';
    await this.aendere(datei, (t) => { vorher = t; return nachher = k.aendereSitzung(t, s, null); });
    await this.raeumeFertig(datei, vorher, nachher, s.datum);
  }

  /** Ein selbst gesetzter Stand bleibt, ebenso ein Datum von einem anderen Tag. */
  private async raeumeFertig(datei: TFile, vorher: string, nachher: string, tag: string): Promise<boolean> {
    let weg = false;
    if (k.wiederOffen(k.parseBuch(vorher), k.parseBuch(nachher))) await this.app.fileManager.processFrontMatter(datei, (f) => { if (weg = text(f.fertig) === tag && !f.lesestatus) delete f.fertig; });
    return weg;
  }

  /** Neuer Durchgang. Datum, Bewertung und Fazit des alten wandern ins Protokoll. */
  async beginneNeu(g: Geladen) {
    const { datei } = g;
    if (this.daten.uhr?.pfad === datei.path) throw new Error(tr('In diesem Buch läuft gerade eine Lesezeit. Bitte zuerst beenden.'));
    const vorher = await this.app.vault.read(datei);
    await this.aendere(datei, (t) => k.neueRunde(t, k.lokal(new Date()).datum, g));
    await this.app.fileManager.processFrontMatter(datei, (f) => k.raeumeErgebnis(f, g));
    const nachher = await this.app.vault.read(datei);
    this.reiter = 'kapitel';
    this.zeichne();
    // Nur solange sich sonst nichts geändert hat.
    this.zuruecknehmbar(tr`${g.titel}: ${g.frueher.length + 2}. Durchgang begonnen`, () => this.app.vault.process(datei, (t) => (t === nachher ? vorher : t)).then((t) => { if (t !== vorher) new Notice(tr('Die Notiz wurde inzwischen geändert und bleibt, wie sie ist.')); }));
  }

  /** Vom Kreis vor dem Kapitel: Ein falscher Tipp lässt sich zurücknehmen. */
  async wechsleStatus(datei: TFile, a: k.Abschnitt, neu: k.Status) {
    const heute = k.lokal(new Date()).datum, { gemerkt, weg } = await this.buche(datei, heute, (t) => k.setzeStatus(t, a.id, neu));
    this.zeichne(); // gleich, sonst verpufft der zweite von zwei schnellen Tipps
    // Nur wenn der Status inzwischen nicht anders geändert wurde.
    this.zuruecknehmbar(`${k.STATUS[neu][0]!.toUpperCase()}${k.STATUS[neu].slice(1)}: ${k.kapitelname(a)}`, async () => {
      await this.aendere(datei, (t) => (k.parseBuch(t).abschnitte.find((x) => x.id === a.id)?.status === neu ? k.setzeStatus(t, a.id, a.status) : t));
      if (gemerkt || weg) await this.app.fileManager.processFrontMatter(datei, (f) => { if (weg) f.fertig ??= heute; else if (f.fertig === gemerkt) delete f.fertig; });
    });
  }

  /** Der Hinweis liegt über den Knöpfen am Rand. Tipps gehen durch ihn hindurch (styles.css), und wer darunter tippt, braucht ihn nicht mehr. */
  weicheAus(e: MouseEvent) {
    const r = this.rueckbox?.closest('.notice')?.getBoundingClientRect();
    if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) this.ruecknahme?.hide();
  }

  private zuruecknehmbar(was: string, zurueck: () => Promise<unknown>) {
    this.ruecknahme?.hide();
    this.ruecknahme = new Notice(createFragment((f) => {
      const box = this.rueckbox = f.createDiv({ cls: 'lf-ruecknahme' });
      box.createSpan({ text: was });
      knopf(box, tr('Rückgängig'), () => void zurueck().catch(meldung));
    }), 7000);
  }

  /** Es zählt nur die Verknüpfung im Buch: So darf die Notiz umbenannt und verschoben werden. */
  notizVon(buch: TFile): TFile | null {
    const ziel = linkziel(this.app.metadataCache.getFileCache(buch)?.frontmatter?.['lesenotizen']);
    const datei = ziel ? this.app.metadataCache.getFirstLinkpathDest(ziel, buch.path) : null;
    return datei;
  }

  /** Eine vorhandene Datei gilt nur, wenn sie zu diesem Buch gehört. Ein früheres Buch kann denselben Titel gehabt haben. */
  private async notizplatz(buch: TFile): Promise<{ pfad: string; da: TFile | null }> {
    const vergeben = new Set(this.app.vault.getMarkdownFiles().map((d) => this.notizVon(d)?.path));
    for (let i = 1; ; i++) {
      const pfad = await this.imOrdner(this.daten.notizordner, `${buch.basename} – Lesenotizen${i > 1 ? ` ${i}` : ''}.md`);
      const da = this.app.vault.getAbstractFileByPath(pfad);
      if (!da) return { pfad, da: null };
      if (!(da instanceof TFile) || vergeben.has(pfad)) continue;
      const ziel = linkziel(this.app.metadataCache.getFileCache(da)?.frontmatter?.['buch']);
      if (ziel && this.app.metadataCache.getFirstLinkpathDest(ziel, pfad)?.path === buch.path) return { pfad, da };
    }
  }

  private async notizdatei(buch: TFile): Promise<TFile> {
    const vorhanden = this.notizVon(buch);
    if (vorhanden) return vorhanden;
    const { pfad, da } = await this.notizplatz(buch);
    const datei = da ?? await this.app.vault.create(pfad, n.neueNotizdatei(buch.path.replace(/\.md$/, ''), buch.basename));
    await this.app.fileManager.processFrontMatter(buch, (f) => { f.lesenotizen = `[[${pfad.replace(/\.md$/, '')}]]`; });
    return datei;
  }

  private async bibelnotizdatei(): Promise<TFile> {
    if (!this.sondernotizen('bibelnotizen').length) this.neueNotizen.set('bibelnotizen', await this.speichereDatei(SONDERNOTIZEN.bibelnotizen, 'md', n.BIBELNOTIZEN));
    return this.sondernotizen('bibelnotizen')[0]!;
  }

  /** Ohne Buch eine Bibelnotiz. `bilder` sind JPEGs in Base64. */
  async speichereNotiz(buch: TFile | null, eintrag: n.NeuerEintrag, bilder: string[] = []) {
    const datei = buch ? await this.notizdatei(buch) : await this.bibelnotizdatei();
    const pfade: string[] = [];
    for (const b of bilder) {
      const pfad = await this.app.fileManager.getAvailablePathForAttachment(`${buch?.basename ?? 'Bibel'} ${eintrag.datum}.jpg`, datei.path);
      pfade.push((await this.app.vault.createBinary(pfad, Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer)).path);
    }
    await this.aendere(datei, (t) => n.fuegeNotizEin(t, { ...eintrag, bilder: pfade }));
  }

  /** Legt neben den Lesenotizen eine neue Datei an und überschreibt nie eine vorhandene. */
  async speichereDatei(name: string, endung: string, inhalt: string): Promise<string> {
    for (let i = 1; ; i++) {
      const pfad = await this.imOrdner(this.daten.notizordner, `${dateiname(name)}${i > 1 ? ` ${i}` : ''}.${endung}`);
      if (!this.app.vault.getAbstractFileByPath(pfad)) return (await this.app.vault.create(pfad, inhalt)).path;
    }
  }

  schreibeBibelnotiz() { new NotizSchreiben(this, null).open(); }

  /** Für das Buch, das gerade gelesen wird, sonst für das geöffnete, sonst für das zuletzt gelesene. Bei der Bibel ebenso. */
  async schreibeNotiz() {
    const pfad = this.daten.uhr?.pfad ?? this.daten.buch;
    if (this.daten.bibel && (pfad === BIBEL || (pfad === NOTIZEN && this.filter.quelle === 'bibel'))) return this.schreibeBibelnotiz();
    const buecher = await this.ladeBuecher();
    const g = buecher.find((b) => b.datei.path === pfad)
      ?? buecher.filter((b) => buecher.length === 1 || b.buch.sitzungen.length).sort((a, b) => k.zuletzt(b.buch) - k.zuletzt(a.buch))[0];
    if (!buecher.length && this.daten.bibel) return this.schreibeBibelnotiz();
    if (!g) { new Notice(tr('Bitte zuerst das Buch öffnen, zu dem die Notiz gehört.')); return; }
    const dialog = new NotizSchreiben(this, g);
    dialog.open();
    // Das Buch wurde nicht gewählt, sondern angenommen: Dann muss man es sehen.
    if (g.datei.path !== pfad) dialog.titleEl.setText(tr`Lesenotiz zu „${g.titel}“`);
  }

  /** Lädt das erste brauchbare Titelbild in den Vault, damit es auch ohne Netz da ist. */
  async holeBild(nummer: string, adressen: string[], notiz: string): Promise<string | undefined> {
    for (const url of adressen) {
      try {
        const daten = (await hole(url)).arrayBuffer;
        const art = isbn.bildart(daten);
        if (!art) continue;
        const pfad = await this.app.fileManager.getAvailablePathForAttachment(`Titelbild ${nummer}.${art}`, notiz);
        return (await this.app.vault.createBinary(pfad, daten)).path;
      } catch (e) { console.warn('Lesefortschritt: Titelbild', url, e); }
    }
    return undefined;
  }

  async starte(datei: TFile, abschnitt: string, seite: number | null) { await this.starteUhr({ pfad: datei.path, abschnitt, seite }); }

  private async starteUhr(was: Pick<Uhr, 'pfad' | 'abschnitt' | 'seite'>) {
    if (this.daten.uhr) { new Notice(tr('Es läuft schon eine Lesezeit. Bitte zuerst beenden.')); return; }
    // Nur der Startzeitpunkt wird gespeichert: iOS darf Obsidian inzwischen schließen.
    this.daten.uhr = { ...was, start: Date.now(), versatz: geraeteversatz(new Date()) };
    this.lesen = true;
    await this.sichere();
    this.zeichne();
  }

  /** Startet im zuletzt gelesenen Buch oder zeigt die laufende Lesezeit. */
  async weiterlesen() {
    if (!this.daten.uhr) {
      const g = k.aktuelles(await this.ladeBuecher());
      const w = g && k.weiterlesen(g.buch);
      if (g && w) await this.starte(g.datei, w.abschnitt.id, w.seite);
      else new Notice(tr('Kein Buch zum Weiterlesen gefunden.'));
    }
    this.lesen = true;
    await this.oeffne();
    this.zeichne();
  }

  private async vomLink(aktion: string) {
    await new Promise<void>((fertig) => this.app.workspace.onLayoutReady(() => fertig()));
    if (aktion === 'bibel' && this.daten.bibel) return this.oeffneBibel();
    if (aktion === 'bibelnotiz' && this.daten.bibel) return this.oeffneBibel().then(() => this.schreibeBibelnotiz());
    await this.oeffne();
    // Startet Obsidian erst durch den Link, sind die Notizen eventuell noch nicht eingelesen.
    while (!(await this.ladeBuecher()).length && Date.now() - this.seit < 5000) await new Promise((fertig) => window.setTimeout(fertig, 500));
    if (aktion === 'weiterlesen') return this.weiterlesen();
    this.zeichne();
    if (aktion === 'notiz') await this.schreibeNotiz();
  }

  nachtragen(g: Geladen, abschnitt: string, seite: number | null) { new Eintrag(this.app, this, g, abschnitt, null, seite).open(); }

  schluessel(): string { return text(this.app.loadLocalStorage(SCHLUESSEL)); }

  async pause() {
    if (!this.daten.uhr) return;
    this.daten.uhr = k.pauseUmschalten(this.daten.uhr, Date.now());
    await this.sichere();
    this.zeichne();
  }

  private frageNach() {
    const { uhr } = this.daten;
    if (this.fragt || !uhr || document.hidden || Date.now() < this.frageAb || !k.zuLang(uhr, Date.now())) return;
    this.fragt = true;
    new LiestDuNoch(this.app, this, uhr, () => {
      this.fragt = false;
      // Ohne Antwort weggetippt: nicht sofort wieder fragen.
      this.frageAb = Date.now() + 30 * 60000;
    }).open();
  }

  async bestaetige() {
    const { uhr } = this.daten;
    if (!uhr) return;
    uhr.bestaetigt = k.gelaufen(uhr, Date.now());
    await this.sichere();
  }

  async beende() {
    const { uhr } = this.daten;
    if (!uhr) return;
    if (uhr.pfad === BIBEL) return new BibelEintrag(this, { text: zeigeStellen(uhr.abschnitt), uhr }).open();
    const g = (await this.ladeBuecher()).find((b) => b.datei.path === uhr.pfad);
    if (g) new Eintrag(this.app, this, g, uhr.abschnitt, uhr, uhr.seite ?? null).open();
    else {
      new Notice(this.unlesbar.includes(uhr.pfad) ? tr('Die Buchnotiz lässt sich gerade nicht lesen. Die Lesezeit läuft weiter, versuch es gleich noch einmal.') : tr('Die Buchnotiz wurde nicht gefunden. Wähle neben der Uhr das richtige Buch.'));
      await this.oeffne();
    }
  }

  /** Für eine Uhr, deren Buchnotiz fehlt, etwa weil sie an einem anderen Gerät umbenannt wurde. */
  async ordneZu(g: Geladen) {
    const { uhr } = this.daten;
    if (!uhr) return;
    const da = g.buch.abschnitte.some((a) => a.id === uhr.abschnitt), w = k.weiterlesen(g.buch);
    this.daten.uhr = { ...uhr, pfad: g.datei.path, ...(da ? {} : { abschnitt: w?.abschnitt.id ?? g.buch.abschnitte[0]?.id ?? uhr.abschnitt, seite: w?.seite ?? null }) };
    this.lesen = true;
    await this.sichere();
    this.zeichne();
  }

  async stoppe() {
    this.daten.uhr = null;
    await this.sichere();
    this.zeichne();
  }
}
