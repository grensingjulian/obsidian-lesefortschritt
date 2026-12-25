import { ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, debounce, normalizePath, requestUrl, setIcon, type App, type WorkspaceLeaf } from 'obsidian';
import * as k from './kern.ts';
import * as isbn from './isbn.ts';
import * as scan from './scan.ts';
import * as n from './notizen.ts';
import { abschnittKarte, ablesung, auswahl, balken, begriffe, bildknopf, kacheln, klappkarte, knopf, komma, linkziel, loeschknopf, meldung, merkeFokus, prozent, rang, reiter, saeulen, symbol, text, titelbild } from './bausteine.ts';
import { restText, restzeit } from './restzeit.ts';
import { jahresAnsicht, kalender, NochmalLesen, NOTIZEN_SCHRITT, planAnsicht, notizAnsicht, notizzeile, startblock, zeigeBilder, standKarte, zielKarte, type Startziel } from './ansichten.ts';
import { passendesZiel, zielstand, type Ziel } from './rueckblick.ts';
import { markenName } from './lernen.ts';
import type { Fundstelle } from './zitate.ts';
import { FotoLesen } from './foto.ts';
import { NotizSchreiben } from './notizdialog.ts';
import { BANDFELDER, buchtitel, dateiname, liesSpanne, liesWerkart, mitUntertitel, nachSuche, OHNE_ANGABEN, ohneHg, titelfeld, VERLAGSFELDER, WERKARTEN, type Quelle, type Verlagsangaben, type Werkart } from './quelle.ts';
import * as doi from './doi.ts';
import { Weitergeben } from './weitergeben.ts';
import { Vergleichen } from './doppelt.ts';
import { PLANDATEI, parsePlan, uebernimm, vereinePlaene, type Planung } from './leseplan.ts';
import { Speicher, zieheUm } from './geraet.ts';
import { ergaenzeSitzungen, fehlende, gleicheIsbn, zwillinge } from './zwilling.ts';
import { jeDatei } from './speicher.ts';
import { geraeteversatz, geraetezone, setzeHeimat, stichtag, vermerk, versatz, wann, zonenname } from './zeit.ts';

const ANSICHT = 'lesefortschritt';
const ALLE = '';
const STATISTIK = '#statistik'; // kein gültiger Pfad einer Notiz
const PLANEN = '#lernen';
const NOTIZEN = '#notizen';
const JAHR = '#jahr';
const LESEN = '#lesen';
const REITER: [string, string, string][] = [[ALLE, 'Bücher', 'library'], [PLANEN, 'Planen', 'calendar-check'], [NOTIZEN, 'Notizen', 'sticky-note'], [STATISTIK, 'Statistik', 'chart-column']];
/** So heißt der Weg zurück. */
const BEREICH: Record<string, string> = { ...Object.fromEntries(REITER.map(([id, name]) => [id, name])), [ALLE]: 'Meine Bücher', [JAHR]: 'Jahresrückblick' };
type Buchreiter = 'kapitel' | 'notizen' | 'verlauf' | 'buch';
export interface Uhr extends k.Lauf { pfad: string; abschnitt: string; seite: number | null;
  /** Zeitzone beim Start, in Minuten östlich von UTC. Fehlt bei Uhren aus Versionen vor 0.17. */
  versatz?: number }
export interface Daten { uhr: Uhr | null; buch: string; mass: k.Mass; menge: 'minuten' | 'seiten'; verlauf: 'tage' | 'monate'; zeitraum: '7' | '30' | '365' | 'alles'; ordnung: 'zuletzt' | 'titel' | 'fortschritt'; buchordner: string; notizordner: string; /** Lesenotizen, die noch nicht gespeichert sind, je Buchpfad; `entwurf` nur noch zum Übernehmen */ entwuerfe: n.Entwuerfe['entwuerfe']; entwurf: { pfad: string; text: string } | null; tiefe: scan.Tiefe; thema: string; stand: '' | k.Stand; lehrstueck: string; zitat: boolean;
  /** Form der Fundstelle beim Kopieren von Zitaten, `literatur` hängt die Bücher an */
  fundstelle: Fundstelle; literatur: boolean;
  /** Pfade von Büchern, die trotz Ähnlichkeit verschieden sind */
  verschieden: [string, string][];
  /** Zeitzone, in der Lesezeiten ohne Vermerk stehen, etwa „Europe/Vienna“ */
  heimat: string;
  /** Nur noch zum Übernehmen aus Versionen vor 0.11, sonst leer. Steht jetzt in der Notiz „Leseplan“. */
  pruefungen: Planung['termine']; ziele: Ziel[] }
export interface Geladen { datei: TFile; /** Mit allen Satzzeichen, der Dateiname darf nicht alle enthalten */ titel: string; buch: k.Buch; werte: k.Wert[]; autor: string; isbn: string; quelle: Quelle; themen: string[]; bild: string | null; format: k.Format; stand: k.Stand; standVonHand: boolean; fertig: string;
  /** Fertig-Daten aller Durchgänge, die früheren Durchgänge */
  fertige: string[]; frueher: k.Runde[];
  bewertung: number; fazit: string; notiz: TFile | null; notizen: n.Eintrag[] }


/** Liegt im Speicher des Geräts statt in data.json, damit der Schlüssel nicht mitsynchronisiert wird. */
const SCHLUESSEL = 'lesefortschritt-claude-schluessel';
const GERAETESTAND = 'lesefortschritt-geraet';
const lesespeicher = () => jeDatei((t) => { const buch = k.parseBuch(t); return { buch, werte: k.werte(buch) }; });

export default class Lesefortschritt extends Plugin {
  daten: Daten = { uhr: null, buch: ALLE, mass: 'proSeite', menge: 'minuten', verlauf: 'tage', zeitraum: 'alles', ordnung: 'zuletzt', buchordner: 'Bücher', notizordner: 'Lesenotizen', entwuerfe: {}, entwurf: null, tiefe: 'alles', thema: '', stand: '', lehrstueck: '', zitat: true, fundstelle: 'voll', literatur: false, verschieden: [], heimat: '', pruefungen: [], ziele: [] };
  private speicher = new Speicher();
  /** Zuletzt gelesener oder geschriebener Inhalt von data.json */
  private geschrieben = '';
  /** Termine und Leseziele aus der Notiz „Leseplan“ */
  planung: Planung = { termine: [], ziele: [] };
  private neuerPlan = '';
  /** Zuletzt geladene Bücher */
  geladen: Geladen[] = [];
  /** Suche in „Notizen“ und Jahr des Rückblicks gelten nur bis zum Neustart. */
  filter: n.Filter = { suche: '', art: '', stichwort: '', bibel: '' };
  jahr = '';
  /** Suche über „Meine Bücher“, Monat und aufgeklappter Tag im Kalender, aufgeklappte Termine */
  suche = '';
  kalendermonat = '';
  kalendertag = '';
  offeneTermine = new Set<string>();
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
  /** Alle vergebenen Themen, alphabetisch */
  themen: string[] = [];
  /** Stichworte aller Lesenotizen, häufigste zuerst */
  stichworte: string[] = [];

  async onload() {
    await this.ladeDaten(this.app.loadLocalStorage(GERAETESTAND));
    await this.sichere().catch(meldung);
    this.registerView(ANSICHT, (blatt) => new Ansicht(blatt, this));
    this.addRibbonIcon('book-open-check', 'Lesefortschritt öffnen', () => void this.oeffne().catch(meldung));
    this.addCommand({ id: 'oeffnen', name: 'Übersicht öffnen', callback: () => void this.oeffne().catch(meldung) });
    this.addCommand({ id: 'neues-buch', name: 'Neues Buch anlegen', callback: () => new NeuesBuch(this.app, this).open() });
    this.addCommand({ id: 'notiz', name: 'Lesenotiz schreiben', callback: () => void this.schreibeNotiz().catch(meldung) });
    this.addCommand({ id: 'weiterlesen', name: 'Weiterlesen im zuletzt gelesenen Buch', callback: () => void this.weiterlesen().catch(meldung) });
    // Für Kurzbefehle am iPhone. Ein Link kann von überall kommen, darum startet oder öffnet er nur.
    this.registerObsidianProtocolHandler('lesefortschritt', (p) => void this.vomLink(p['aktion'] ?? '').catch(meldung));
    this.addSettingTab(new Einstellungen(this.app, this));
    this.addCommand({ id: 'pause', name: 'Lesezeit pausieren oder fortsetzen', checkCallback: (pruefen) => {
      if (this.daten.uhr && !pruefen) void this.pause().catch(meldung);
      return !!this.daten.uhr;
    } });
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

  private async ladeDaten(geraet: object | null) {
    const datei = await this.loadData(), vorher = this.daten.heimat;
    this.geschrieben = JSON.stringify(datei);
    this.daten = this.speicher.lade(this.daten, datei, geraet);
    const { heimat } = this.daten;
    setzeHeimat(this.daten.heimat ||= geraetezone());
    // Was zuletzt gelesen wurde, hängt an der Heimatzone.
    if (heimat !== vorher) this.gelesen = lesespeicher();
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
    return this.eigene.has(d.path) || f?.['lesebuch'] === true || f?.['leseplan'] === true;
  }

  /** Einziger Weg, eine Notiz zu ändern: hält Windows-Zeilenenden ein. */
  aendere(datei: TFile, f: (text: string) => string) { return this.app.vault.process(datei, (t) => k.mitZeilenenden(t, f)); }

  // ---------- Leseplan ----------

  /** Nach einer Sync-Kopie können es mehrere sein, die am erwarteten Ort zuerst. */
  private plannotizen(): TFile[] {
    const ordner = this.daten.notizordner.trim() ? normalizePath(this.daten.notizordner) : '';
    const erwartet = [this.neuerPlan, ordner && ordner !== '/' ? `${ordner}/Leseplan.md` : 'Leseplan.md'];
    return this.app.vault.getMarkdownFiles().filter((d) => {
      const cache = this.app.metadataCache.getFileCache(d);
      // Frisch angelegt oder beim Start kennt Obsidian die Eigenschaften noch nicht.
      return cache?.frontmatter ? cache.frontmatter['leseplan'] === true : !cache && erwartet.includes(d.path);
    }).sort((a, b) => Number(erwartet.includes(b.path)) - Number(erwartet.includes(a.path)) || a.path.localeCompare(b.path));
  }

  /** `f` läuft über jede Plannotiz; neue Einträge gehören nur in die erste. */
  async aenderePlan(f: (text: string, erste: boolean) => string, anlegen: boolean) {
    const dateien = this.plannotizen();
    if (!dateien.length && anlegen) this.neuerPlan = await this.speichereDatei('Leseplan', 'md', f(PLANDATEI, true));
    for (const [i, d] of dateien.entries()) await this.aendere(d, (t) => f(t, !i));
    await this.ladePlan();
  }

  private async ladePlan(unlesbar: string[] = []) {
    const plaene = await Promise.all(this.plannotizen().map((d) => this.versuche(d, unlesbar, async () => parsePlan(await this.app.vault.cachedRead(d)))));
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
    const andere = g.notiz && weg.notiz && g.notiz.path !== weg.notiz.path ? ` Die Lesenotizen der anderen stehen weiter in „${weg.notiz.path}“.` : '';
    return `${dazu === 1 ? '1 Lesezeit' : `${dazu} Lesezeiten`} übernommen. „${weg.datei.path}“ zählt nicht mehr mit.${andere}`;
  }

  /** Pfad im Ordner, der bei Bedarf angelegt wird; leer heißt Hauptebene des Vaults. */
  async imOrdner(ordner: string, name: string) {
    const o = ordner.trim() ? normalizePath(ordner) : '';
    if (!o || o === '/') return name;
    if (!this.app.vault.getAbstractFileByPath(o)) {
      await this.app.vault.createFolder(o).catch((e) => { throw new Error(`Der Ordner „${o}“ lässt sich nicht anlegen. Gibt es ihn schon in anderer Schreibweise? (${text(e?.message)})`); });
    }
    return `${o}/${name}`;
  }

  /** data.json wird nur geschrieben, wenn sich etwas für alle Geräte ändert. */
  async sichere() {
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
    this.themen = [...new Set(buecher.flatMap((b) => b.themen))].sort((a, b) => a.localeCompare(b, 'de'));
    this.stichworte = n.alleStichworte(buecher.flatMap((b) => b.notizen)).map((x) => x.name.replace(/_/g, ' '));
    this.eigene = new Set([...buecher.flatMap((b) => (b.notiz ? [b.datei.path, b.notiz.path] : [b.datei.path])), ...this.plannotizen().map((d) => d.path)]);
    await this.ladePlan(unlesbar);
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

  /** Ändert Lesezeiten oder Status und hält fest, wann das Buch fertig wurde, wenn das Protokoll es nicht sagt. Zurück kommt das neue Datum. */
  async buche(datei: TFile, tag: string, f: (text: string) => string): Promise<string> {
    let vorher = '', nachher = '';
    await this.aendere(datei, (t) => { vorher = t; return nachher = f(t); });
    const neu = k.fertigMerken(k.parseBuch(vorher), k.parseBuch(nachher), text(this.app.metadataCache.getFileCache(datei)?.frontmatter?.['fertig']), tag);
    if (neu) await this.app.fileManager.processFrontMatter(datei, (x) => { x.fertig = neu; });
    return neu;
  }

  /** Neuer Durchgang. Datum, Bewertung und Fazit des alten wandern ins Protokoll. */
  async beginneNeu(g: Geladen) {
    const { datei } = g;
    if (this.daten.uhr?.pfad === datei.path) throw new Error('In diesem Buch läuft gerade eine Lesezeit. Bitte zuerst beenden.');
    const vorher = await this.app.vault.read(datei);
    await this.aendere(datei, (t) => k.neueRunde(t, k.lokal(new Date()).datum, g));
    await this.app.fileManager.processFrontMatter(datei, (f) => { for (const x of ['lesestatus', 'fertig', 'bewertung', 'fazit']) delete f[x]; });
    const nachher = await this.app.vault.read(datei);
    this.reiter = 'kapitel';
    this.zeichne();
    // Nur solange sich sonst nichts geändert hat.
    this.zuruecknehmbar(`${g.titel}: ${g.frueher.length + 2}. Durchgang begonnen`, () => this.app.vault.process(datei, (t) => (t === nachher ? vorher : t)).then((t) => { if (t !== vorher) new Notice('Die Notiz wurde inzwischen geändert und bleibt, wie sie ist.'); }));
  }

  /** Vom Kreis vor dem Kapitel: Ein falscher Tipp lässt sich zurücknehmen. */
  async wechsleStatus(datei: TFile, a: k.Abschnitt, neu: k.Status) {
    const gemerkt = await this.buche(datei, k.lokal(new Date()).datum, (t) => k.setzeStatus(t, a.id, neu));
    // Nur wenn der Status inzwischen nicht anders geändert wurde.
    this.zuruecknehmbar(`${k.STATUS[neu][0]!.toUpperCase()}${k.STATUS[neu].slice(1)}: ${a.titel}`, async () => {
      await this.aendere(datei, (t) => (k.parseBuch(t).abschnitte.find((x) => x.id === a.id)?.status === neu ? k.setzeStatus(t, a.id, a.status) : t));
      if (gemerkt) await this.app.fileManager.processFrontMatter(datei, (f) => { if (f.fertig === gemerkt) delete f.fertig; });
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
      knopf(box, 'Rückgängig', () => void zurueck().catch(meldung));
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

  /** `bilder` sind JPEGs in Base64. */
  async speichereNotiz(buch: TFile, eintrag: n.NeuerEintrag, bilder: string[] = []) {
    let datei = this.notizVon(buch);
    if (!datei) {
      const { pfad, da } = await this.notizplatz(buch);
      datei = da ?? await this.app.vault.create(pfad, n.neueNotizdatei(buch.path.replace(/\.md$/, ''), buch.basename));
      await this.app.fileManager.processFrontMatter(buch, (f) => { f.lesenotizen = `[[${pfad.replace(/\.md$/, '')}]]`; });
    }
    const pfade: string[] = [];
    for (const b of bilder) {
      const pfad = await this.app.fileManager.getAvailablePathForAttachment(`${buch.basename} ${eintrag.datum}.jpg`, datei.path);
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

  /** Für das Buch, das gerade gelesen wird, sonst für das geöffnete, sonst für das zuletzt gelesene. */
  async schreibeNotiz() {
    const pfad = this.daten.uhr?.pfad ?? this.daten.buch;
    const buecher = await this.ladeBuecher();
    const g = buecher.find((b) => b.datei.path === pfad)
      ?? buecher.filter((b) => buecher.length === 1 || b.buch.sitzungen.length).sort((a, b) => k.zuletzt(b.buch) - k.zuletzt(a.buch))[0];
    if (!g) { new Notice('Bitte zuerst das Buch öffnen, zu dem die Notiz gehört.'); return; }
    const dialog = new NotizSchreiben(this, g);
    dialog.open();
    // Das Buch wurde nicht gewählt, sondern angenommen: Dann muss man es sehen.
    if (g.datei.path !== pfad) dialog.titleEl.setText(`Lesenotiz zu „${g.titel}“`);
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

  async starte(datei: TFile, abschnitt: string, seite: number | null) {
    if (this.daten.uhr) { new Notice('Es läuft schon eine Lesezeit. Bitte zuerst beenden.'); return; }
    // Nur der Startzeitpunkt wird gespeichert: iOS darf Obsidian inzwischen schließen.
    this.daten.uhr = { pfad: datei.path, abschnitt, start: Date.now(), versatz: geraeteversatz(new Date()), seite };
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
      else new Notice('Kein Buch zum Weiterlesen gefunden.');
    }
    this.lesen = true;
    await this.oeffne();
    this.zeichne();
  }

  private async vomLink(aktion: string) {
    await new Promise<void>((fertig) => this.app.workspace.onLayoutReady(() => fertig()));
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
    const g = (await this.ladeBuecher()).find((b) => b.datei.path === uhr.pfad);
    if (g) new Eintrag(this.app, this, g, uhr.abschnitt, uhr, uhr.seite ?? null).open();
    else {
      new Notice(this.unlesbar.includes(uhr.pfad) ? 'Die Buchnotiz lässt sich gerade nicht lesen. Die Lesezeit läuft weiter, versuch es gleich noch einmal.' : 'Die Buchnotiz wurde nicht gefunden. Wähle neben der Uhr das richtige Buch.');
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

class Ansicht extends ItemView {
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
    this.rest.el.setText(fehlt > 0 ? `noch ${k.dauer(fehlt)} bis zum ${this.rest.name}` : `${this.rest.name} geschafft`);
  }

  async zeichne() {
    const lauf = ++this.lauf;
    const buecher = await this.plugin.ladeBuecher();
    if (lauf !== this.lauf) return; // inzwischen neuer gezeichnet
    const el = this.contentEl;
    const { daten } = this.plugin;
    const liest = this.plugin.lesen && daten.uhr ? buecher.find((b) => b.datei.path === daten.uhr!.pfad) : undefined;
    const gewaehlt = buecher.find((b) => b.datei.path === daten.buch);
    // Nach einem Wechsel der Ansicht oben beginnen, außer es geht dorthin zurück, wo man herkam. Sonst die Stelle halten.
    const hier = liest ? LESEN : gewaehlt ? daten.buch : BEREICH[daten.buch] ? daten.buch : ALLE;
    const warBereich = this.gezeigt !== null && this.gezeigt in BEREICH;
    if (warBereich && this.gezeigt !== hier) this.herkunft = { bereich: this.gezeigt!, oben: el.scrollTop };
    const oben = this.gezeigt === hier ? el.scrollTop : !warBereich && hier === this.herkunft.bereich ? this.herkunft.oben : 0;
    this.gezeigt = hier;
    const fokussiere = merkeFokus(el);
    el.empty();
    el.addClass('lf');
    el.lang = 'de'; // für die Silbentrennung
    el.classList.toggle('lf-liest', !!liest);
    this.uhrText = null;
    this.rest = null;
    if (liest) this.lesebild(el, liest, buecher);
    else {
      if (gewaehlt) this.buchseite(el, gewaehlt, buecher);
      else if (buecher.length || this.plugin.unlesbar.length) this.uebersicht(el, buecher);
      else {
        this.uhrleiste(el, buecher);
        const box = el.createDiv({ cls: 'lf-anfang' });
        setIcon(box.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), 'library');
        box.createEl('h3', { text: 'Welches Buch liest du gerade?' });
        box.createEl('p', { text: 'Hier siehst du, wie weit du in deinen Büchern bist und wie viel Zeit du mit ihnen verbringst. Beim Lesen läuft eine Uhr mit, und Gedanken und Zitate hältst du mit der Seite fest.' });
        knopf(box, 'Erstes Buch anlegen', () => new NeuesBuch(this.app, this.plugin).open(), true);
        box.createEl('p', { cls: 'lf-leise', text: 'Der Titel genügt. Jedes Buch ist eine gewöhnliche Notiz in deinem Vault.' });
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
    bildknopf(el, 'chevron-left', BEREICH[this.plugin.daten.buch] ?? 'Zum Buch', () => { this.plugin.lesen = false; this.plugin.zeichne(); }, 'lf-zurueck');
    const box = el.createDiv({ cls: 'lf-lesen' });
    titelbild(box, g.bild, g.titel);
    box.createDiv({ cls: 'lf-held-titel', text: g.titel });
    const titel = g.buch.abschnitte.find((a) => a.id === uhr.abschnitt)?.titel ?? uhr.abschnitt;
    box.createDiv({ cls: 'lf-leise', text: [titel, uhr.seite ? `ab\u00a0${k.ortFest(uhr.seite, g.buch.einheit)}` : ''].filter(Boolean).join(' · ') });
    this.uhrText = box.createDiv({ cls: 'lf-uhr-zeit', attr: { role: 'timer' } });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    const ziel = passendesZiel(this.plugin.planung.ziele, g.themen);
    const rest = box.createDiv({ cls: 'lf-leise', text: uhr.pause ? 'Pausiert' : '' });
    if (ziel && !uhr.pause) this.rest = { el: rest, fehlt: ziel.minuten - zielstand(ziel, buecher, k.lokal(new Date()).datum).ist, name: ziel.je === 'tag' ? 'Tagesziel' : 'Wochenziel' };
    const notiz = (start: ConstructorParameters<typeof NotizSchreiben>[2]) => () => new NotizSchreiben(this.plugin, g, start).open();
    const vier = box.createDiv({ cls: 'lf-vier' });
    bildknopf(vier, 'lightbulb', 'Gedanke', notiz({}));
    bildknopf(vier, 'quote', 'Zitat', notiz({ art: 'Zitat' }));
    bildknopf(vier, 'circle-help', 'Frage', notiz({ art: 'Frage' }));
    bildknopf(vier, 'camera', 'Foto', notiz({ foto: true }));
    const unten = box.createDiv({ cls: 'lf-zwei' });
    bildknopf(unten, uhr.pause ? 'play' : 'pause', uhr.pause ? 'Weiter' : 'Pause', () => void this.plugin.pause().catch(meldung));
    bildknopf(unten, 'check', 'Beenden', () => void this.plugin.beende().catch(meldung), 'mod-cta');
  }

  /** Außerhalb des Lesebildschirms erinnert eine Zeile an die laufende Uhr. */
  private uhrleiste(el: HTMLElement, buecher: Geladen[]) {
    const { uhr } = this.plugin.daten;
    if (!uhr) return;
    const g = buecher.find((x) => x.datei.path === uhr.pfad), unlesbar = !g && this.plugin.unlesbar.includes(uhr.pfad);
    const box = el.createEl(g ? 'button' : 'div', { cls: 'lf-uhr' });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    this.uhrText = box.createSpan({ cls: 'lf-uhr-zeit' });
    box.createSpan({ cls: 'lf-uhr-text', text: g ? `${uhr.pause ? 'Pausiert · ' : ''}${g.titel}` : `Buchnotiz nicht ${unlesbar ? 'lesbar' : 'gefunden'}` });
    // Die Datei ist noch da, die Lesezeit lässt sich also später eintragen.
    if (unlesbar) return;
    if (!g) {
      box.addClass('lf-uhr-ohne');
      auswahl(box, 'Buch zur laufenden Lesezeit', [['', 'Buch wählen'], ...buecher.map((x): [string, string] => [x.datei.path, x.titel])], '', (v) => {
        const neu = buecher.find((x) => x.datei.path === v);
        if (neu) void this.plugin.ordneZu(neu).catch(meldung);
      });
      return void loeschknopf(box, 'Verwerfen', () => void this.plugin.stoppe().catch(meldung), 'Wirklich verwerfen?');
    }
    setIcon(box.createSpan({ cls: 'lf-icon', attr: { 'aria-hidden': 'true' } }), 'chevron-right');
    box.addEventListener('click', () => this.zurUhr());
  }

  private fehlend(el: HTMLElement) {
    const { unlesbar } = this.plugin;
    if (!unlesbar.length) return;
    const box = el.createDiv({ cls: 'lf-hinweis lf-unlesbar', attr: { role: 'status' } });
    box.createDiv({ text: `Gerade nicht lesbar und darum hier nicht dabei: ${unlesbar.map((x) => `„${x}“`).join(', ')}. An den Dateien wurde nichts geändert.` });
    knopf(box, 'Noch einmal versuchen', () => this.plugin.zeichne());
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
    balken(stand, wert, `Fortschritt in ${g.titel}`);
    stand.createSpan({ cls: 'lf-leise', text: prozent(wert) });
    if (zeilen.unten) text.createDiv({ cls: 'lf-leise', text: zeilen.unten });
    const rest = !zumBuch && g.stand === 'Lese ich' ? restzeit(g.buch, g.werte, stichtag(g.buch.sitzungen)) : null;
    if (rest) text.createDiv({ cls: 'lf-leise lf-restzeit', text: restText(rest).replace(/(\d) |(\d\.) /g, '$1$2\u00a0') });
    const reihe = text.createDiv({ cls: 'lf-held-knoepfe' });
    if (uhr?.pfad === g.datei.path) bildknopf(reihe, 'timer', 'Zur Lesezeit', () => this.zurUhr(), 'mod-cta');
    else if (w && !uhr) bildknopf(reihe, 'play', zeilen.knopf, () => void this.plugin.starte(g.datei, w.abschnitt.id, w.seite).catch(meldung), 'mod-cta');
    else if (!w && !zumBuch && g.werte.length) bildknopf(reihe, 'rotate-ccw', 'Noch einmal lesen', () => new NochmalLesen(this.plugin, g).open());
    if (w && !zumBuch) bildknopf(reihe, 'plus', 'Lesezeit nachtragen', () => this.plugin.nachtragen(g, w.abschnitt.id, w.seite));
  }

  // ---------- Übersicht ----------

  private uebersicht(el: HTMLElement, buecher: Geladen[]) {
    const { daten } = this.plugin;
    const ansicht = daten.buch === JAHR ? STATISTIK : REITER.find(([id]) => id === daten.buch)?.[0] ?? ALLE;
    // Immer ganz oben, damit die Leiste beim Umschalten nicht springt.
    reiter(el, 'Bereiche', REITER, ansicht, (id) => this.merke({ buch: id }));
    this.uhrleiste(el, buecher);
    this.fehlend(el);
    if (ansicht === ALLE) {
      const g = daten.uhr ? null : k.aktuelles(buecher);
      const w = g && k.weiterlesen(g.buch);
      if (g && w) this.held(el, g, { oben: [w.seite ? `Ab ${k.ortFest(w.seite, g.buch.einheit)}` : '', w.abschnitt.titel].filter(Boolean).join(' · '), unten: '', knopf: w.neu ? 'Anfangen' : 'Weiterlesen' }, true);
      startblock(el, this.plugin, buecher, (wohin) => this.gehe(wohin));
      this.doppelt(el, null);
      this.katalog(el, buecher);
      if (daten.zitat) this.zitat(el, buecher);
      return;
    }
    if (ansicht === PLANEN) return planAnsicht(el, this.plugin, buecher);
    if (daten.buch === JAHR) {
      bildknopf(el, 'chevron-left', BEREICH[STATISTIK]!, () => this.merke({ buch: STATISTIK }), 'lf-zurueck');
      return jahresAnsicht(el, this.plugin, buecher);
    }
    const { name, passende, waehle } = this.themenfilter(buecher);
    if (ansicht === NOTIZEN) return notizAnsicht(el, this.plugin, passende, name, this.plugin.themen.length ? waehle : null);
    const kopf = el.createDiv({ cls: 'lf-kopf' });
    if (this.plugin.themen.length) waehle(kopf);
    knopf(kopf, 'Jahresrückblick', () => { this.plugin.jahr = ''; this.merke({ buch: JAHR }); });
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
    if (wohin !== 'planen') plugin.springe = `lf-${wohin}`;
    this.merke({ buch: wohin === 'planen' ? PLANEN : STATISTIK });
  }

  private themenfilter(buecher: Geladen[]) {
    const { daten, themen } = this.plugin;
    // Ein Filter auf ein Thema, das es nicht mehr gibt, gilt nicht.
    const ohne = buecher.some((b) => !b.themen.length);
    const thema = themen.includes(daten.thema) || (daten.thema === k.OHNE_THEMA && ohne && themen.length) ? daten.thema : '';
    return {
      name: thema === k.OHNE_THEMA ? 'Ohne Thema' : thema,
      passende: thema ? buecher.filter((b) => (thema === k.OHNE_THEMA ? !b.themen.length : b.themen.includes(thema))) : buecher,
      waehle: (el: HTMLElement) => auswahl(el, 'Thema', [['', 'Alle Themen'], ...themen.map((x): [string, string] => [x, x]), ...(ohne ? [[k.OHNE_THEMA, 'Ohne Thema'] as [string, string]] : [])],
        thema, (v) => this.merke({ thema: v })),
    };
  }

  private doppelt(el: HTMLElement, g: Geladen | null) {
    const paar = this.plugin.doppelte().find((x) => !g || x.includes(g));
    if (!paar) return;
    const [a, b] = paar;
    const karte = abschnittKarte(el, 'Doppeltes Buch?', (rechts) => knopf(rechts, 'Vergleichen', () => new Vergleichen(this.plugin, paar).open()));
    karte.createDiv({ cls: 'lf-leise', text: a.titel === b.titel ? `„${a.titel}“ liegt vermutlich zweimal im Vault.` : `„${a.titel}“ und „${b.titel}“ sind vermutlich dasselbe Buch.` });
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
    bildknopf(el, 'chevron-left', BEREICH[bereich]!, () => this.merke({ buch: bereich }), 'lf-zurueck');
    this.uhrleiste(el, buecher);
    this.fehlend(el);
    this.doppelt(el, g);
    const w = k.weiterlesen(g.buch);
    this.held(el, g, { oben: g.autor, unten: [g.frueher.length ? `${g.frueher.length + 1}. Durchgang` : '', w?.abschnitt.titel].filter(Boolean).join(' · '), knopf: !w ? '' : w.seite ? `Ab ${k.ortFest(w.seite, einheit)} lesen` : w.neu ? 'Anfangen' : 'Weiterlesen' }, false);

    const mitSeiten = sitzungen.filter((s) => s.seiten && !s.seiten.einheit);
    const seiten = mitSeiten.reduce((a, s) => a + k.seitenzahl(s.seiten), 0);
    const heute = k.lokal(new Date()).datum, min = k.minutenJeTag(sitzungen);
    const zahlen = el.createDiv({ cls: 'lf-zahlen' });
    const zahl = (wert: string, name: string) => { const d = zahlen.createDiv(); d.createDiv({ cls: 'lf-zahl', text: wert }); d.createDiv({ cls: 'lf-leise', text: name }); };
    zahl(k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)), 'Lesezeit');
    // E-Books, Hörbücher und Dokumente mit Randnummern haben keine Seiten, die man zählen könnte.
    if (einheit) { zahl(k.dauer(min.get(heute) ?? 0), 'heute'); zahl(k.dauer(k.summe(min, k.letzteTage(stichtag(sitzungen), 7))), 'in 7 Tagen'); } else {
      zahl(seiten.toLocaleString('de-AT'), 'Seiten');
      zahl(seiten ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / seiten)}\u00a0min` : '–', 'je Seite');
    }
    reiter<Buchreiter>(el, 'Bereiche des Buchs', [['kapitel', 'Kapitel', 'list'], ['notizen', `Notizen${g.notizen.length ? ` ${g.notizen.length}` : ''}`, 'sticky-note'], ['verlauf', 'Verlauf', 'chart-column'], ['buch', 'Buch', 'settings-2']],
      plugin.reiter, (id) => { plugin.reiter = id; plugin.zeichne(); });

    const karte = k.seitenkarte(g.buch);
    if (plugin.reiter === 'kapitel') this.kapitel(el, g, karte);
    if (plugin.reiter === 'notizen') this.notizen(el, g);
    if (plugin.reiter === 'verlauf') {
      if (karte) this.seitenkarte(abschnittKarte(el, `Intensität je ${k.WORT[einheit].eins}`), g, karte, false);
      this.kacheln(el, g, sitzungen, [g]);
      this.verlauf(el, sitzungen, !!einheit);
      this.raster(el, sitzungen);
      this.protokoll(el, [g]);
    }
    if (plugin.reiter === 'buch') {
      const reihe = el.createDiv({ cls: 'lf-kopf lf-buchknoepfe' });
      bildknopf(reihe, 'pencil', 'Bearbeiten', () => new Bearbeiten(this.app, plugin, g).open());
      bildknopf(reihe, 'file-text', 'Buchnotiz öffnen', () => void this.app.workspace.getLeaf('tab').openFile(g.datei).catch(meldung));
      bildknopf(reihe, 'share', 'Weitergeben', () => new Weitergeben(plugin, g.titel, [{ g, notizen: g.notizen }]).open());
      standKarte(el, plugin, g);
      const angaben = abschnittKarte(el, 'Angaben');
      const { quelle: q } = g;
      const mitSpanne = q.werkart && q.seitenspanne;
      for (const [name, wert] of [['Art', q.werkart && WERKARTEN.find(([x]) => x === q.werkart)![1]], ['Autor', g.autor], ['Themen', g.themen.join(', ')], ['Format', q.werkart ? '' : g.format === 'Buch' ? 'Gedrucktes Buch' : g.format],
        ['Untertitel', q.untertitel], ['Zeitschrift', [q.zeitschrift, q.jahrgang].filter(Boolean).join(' ')], ['Heft', q.heft], ['Sammelband', q.sammelband], ['Herausgeber', q.werkart ? ohneHg(q.herausgeber) : ''],
        [einheit ? 'Letzte Nummer' : 'Seiten', mitSpanne ? q.seitenspanne : g.buch.gesamt && einheit !== '%' ? String(g.buch.gesamt) : ''],
        ['ISBN', g.isbn], ['DOI', q.doi], ['Auflage', q.auflage], ['Verlag', [q.ort, q.verlag].filter(Boolean).join(': ')], ['Jahr', q.jahr]] as const) {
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
    const tag = k.dauer(min.get(heute) ?? 0), sieben = k.dauer(k.summe(min, woche)), seitenwort = (x: number) => `${x.toLocaleString('de-AT')} ${x === 1 ? 'Seite' : 'Seiten'}`;
    if (g) {
      // Fortschritt, Lesezeit, Seiten und Tempo stehen auf der Buchseite schon oben.
      kachel('Heute', tag);
      kachel('Letzte 7 Tage', sieben, g.buch.einheit ? '' : seitenwort(k.summe(seiten, woche)));
      return;
    }
    const fertige = (name: string, x: Geladen[]) => kachel(name, String(x.filter((b) => b.stand === 'Fertig' || b.fertige.length).length), `von ${x.length}`);
    const aufsaetze = buecher.filter((b) => b.quelle.werkart);
    kachel('Letzte 7 Tage', sieben, `heute ${tag}`);
    kachel('Lesezeit gesamt', k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)), seitenwort(n));
    fertige('Bücher fertig', buecher.filter((b) => !b.quelle.werkart));
    if (aufsaetze.length) fertige('Aufsätze fertig', aufsaetze);
    kachel('Tempo', n ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / n)}\u00a0min` : '–', 'je Seite');
  }

  /** Rangliste nach Lesezeit im gewählten Zeitraum, Antippen führt weiter. */
  private rangliste(el: HTMLElement, titel: string, eintraege: { name: string; sitzungen: k.Sitzung[]; tut: () => void }[]) {
    const { zeitraum } = this.plugin.daten;
    const karte = abschnittKarte(el, titel, (rechts) =>
      auswahl(rechts, 'Zeitraum', [['alles', 'Gesamt'], ['365', 'Letzte 365 Tage'], ['30', 'Letzte 30 Tage'], ['7', 'Letzte 7 Tage']], zeitraum,
        (v) => this.merke({ zeitraum: v as Daten['zeitraum'] })));
    const ab = zeitraum === 'alles' ? '' : k.letzteTage(stichtag(eintraege.flatMap((e) => e.sitzungen)), Number(zeitraum))[0]!;
    const zeiten = eintraege.map((e) => {
      let minuten = 0;
      for (const [tag, m] of k.minutenJeTag(e.sitzungen)) if (tag >= ab) minuten += m;
      return { ...e, minuten };
    }).filter((x) => x.minuten).sort((x, y) => y.minuten - x.minuten);
    if (!zeiten.length) karte.createDiv({ cls: 'lf-leise', text: 'In diesem Zeitraum ist keine Lesezeit erfasst.' });
    const alle = this.offen.has(titel);
    rang(karte, zeiten, alle ? Infinity : 5);
    if (zeiten.length > 5) knopf(karte, alle ? 'Weniger anzeigen' : `Alle ${zeiten.length} anzeigen`, () => {
      if (alle) this.offen.delete(titel); else this.offen.add(titel);
      this.plugin.zeichne();
    }).classList.add('lf-breit');
    return karte;
  }

  private jeBuch(el: HTMLElement, buecher: Geladen[]) {
    this.rangliste(el, 'Lesezeit je Buch', buecher.map((b) => ({ name: b.titel, sitzungen: b.buch.sitzungen, tut: () => this.merke({ buch: b.datei.path }) })));
  }

  private themen(buecher: Geladen[]) {
    return [...k.jeThema(buecher.map((b) => ({ themen: b.themen, sitzungen: b.buch.sitzungen })))]
      .map(([id, sitzungen]) => ({ id, name: id === k.OHNE_THEMA ? 'Ohne Thema' : id, sitzungen }));
  }

  /** Zeigt immer alle Themen, damit der Vergleich auch bei gesetztem Filter bleibt. */
  private jeThema(el: HTMLElement, buecher: Geladen[]) {
    if (!this.plugin.themen.length) {
      abschnittKarte(el, 'Lesezeit je Thema').createDiv({ cls: 'lf-leise', text: 'Noch keine Themen vergeben. Öffne ein Buch, tippe auf „Bearbeiten“ und wähle zum Beispiel Theologie oder Biografie.' });
      return;
    }
    const karte = this.rangliste(el, 'Lesezeit je Thema', this.themen(buecher).map((x) => ({ ...x, tut: () => {
      this.contentEl.scrollTop = 0; // Filter und gefilterte Zahlen stehen oben
      this.merke({ thema: x.id });
    } })));
    if (buecher.some((b) => b.themen.length > 1)) karte.createDiv({ cls: 'lf-leise', text: 'Bücher mit mehreren Themen zählen bei jedem davon.' });
  }

  private themenverlauf(el: HTMLElement, buecher: Geladen[]) {
    if (!this.plugin.themen.length) return;
    const monate = k.letzteMonate(k.lokal(new Date()).datum, 12);
    const zeilen = this.themen(buecher).map((x) => ({ ...x, je: k.jeMonat(k.minutenJeTag(x.sitzungen)) }))
      .map((x) => ({ ...x, summe: k.summe(x.je, monate) })).filter((x) => x.summe).sort((x, y) => y.summe - x.summe);
    if (!zeilen.length) return;
    const max = Math.max(...zeilen.flatMap((x) => monate.map((m) => x.je.get(m) ?? 0)));
    const verlauf = klappkarte(el, 'Themen im Verlauf', 'themenverlauf', this.offen);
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
    ablesung(verlauf, netz, 'Lesezeit je Thema und Monat', felder, 12, 'Lesezeit je Monat. Tippe auf ein Feld für den genauen Wert.');
  }

  /** Zitate, Quellenangaben und Lesezeiten aller gezeigten Bücher. */
  private literatur(el: HTMLElement, buecher: Geladen[]) {
    knopf(el.createDiv({ cls: 'lf-kopf' }), 'Zitate, Quellen, Lesezeiten', () => new Weitergeben(this.plugin, 'Meine Bücher', buecher.map((g) => ({ g, notizen: [] }))).open());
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
    const f = bildknopf(kopf, 'sliders-horizontal', ['Filter', [thema, nur].filter(Boolean).join(', ')].filter(Boolean).join(': '), () => { plugin.filterOffen = !plugin.filterOffen; plugin.zeichne(); }, 'lf-filter');
    f.setAttribute('aria-expanded', String(plugin.filterOffen));
    symbol(kopf, 'plus', 'Neues Buch anlegen', () => new NeuesBuch(this.app, plugin).open());
    if (plugin.filterOffen) {
      const wahl = el.createDiv({ cls: 'lf-kopf' });
      if (plugin.themen.length) waehle(wahl);
      auswahl(wahl, 'Lesestatus', [['', 'Jeder Status'], ...k.STAENDE.map((x): [string, string] => [x, `${x} (${passende.filter((b) => b.stand === x).length})`])],
        nur, (v) => this.merke({ stand: v as Daten['stand'] }));
      auswahl(wahl, 'Reihenfolge', [['zuletzt', 'Zuletzt gelesen'], ['titel', 'Nach Titel'], ['fortschritt', 'Nach Fortschritt']], ordnung,
        (v) => this.merke({ ordnung: v as Daten['ordnung'] }));
    }
    // Bei wenigen Büchern sieht man alle auf einen Blick.
    const viele = alle.length >= 8;
    const suche = viele ? el.createEl('input', { cls: 'lf-suche', attr: { type: 'search', placeholder: 'Titel oder Autor suchen', 'aria-label': 'Bücher durchsuchen' } }) : null;
    if (suche) suche.value = plugin.suche;
    const leer = el.createDiv({ cls: 'lf-leise' });
    const netz = el.createDiv({ cls: 'lf-katalog' });
    const felder = eintraege.map(({ b, wert, weiter }) => {
      const feld = netz.createDiv({ cls: 'lf-buch' });
      const oeffne = feld.createEl('button', { cls: 'lf-buch-oeffnen' });
      titelbild(oeffne, b.bild, b.titel);
      oeffne.createDiv({ cls: 'lf-buch-name', text: b.titel });
      oeffne.createDiv({ cls: 'lf-leise', text: uhr?.pfad === b.datei.path ? 'Lesezeit läuft' : [b.stand === 'Fertig' ? '' : prozent(wert), b.stand === 'Lese ich' || (b.stand === 'Will ich lesen' && !b.standVonHand) ? '' : b.stand, '★'.repeat(b.bewertung || (b.frueher.at(-1)?.bewertung ?? 0))].filter(Boolean).join(' · ') });
      oeffne.addEventListener('click', () => this.merke({ buch: b.datei.path }));
      if (weiter && !uhr && b.stand !== 'Fertig' && b.stand !== 'Abgebrochen') {
        symbol(feld.createDiv({ cls: 'lf-buch-start' }), 'play', `${b.titel}: ${weiter.neu ? 'Anfangen' : 'Weiterlesen'}${weiter.seite ? ` ab ${k.ortFest(weiter.seite, b.buch.einheit)}` : ''}`,
          () => void plugin.starte(b.datei, weiter.abschnitt.id, weiter.seite).catch(meldung));
      }
      return { b, feld, text: `${b.titel} ${b.datei.basename} ${b.autor}`.toLowerCase() };
    });
    // Am Ende eines langen Regals fände sie niemand, dort genügt das Plus oben.
    if (!viele) {
      const neu = netz.createEl('button', { cls: 'lf-buch lf-buch-oeffnen lf-buch-neu' });
      setIcon(neu.createDiv({ cls: 'lf-bild', attr: { 'aria-hidden': 'true' } }), 'plus');
      neu.createDiv({ cls: 'lf-buch-name', text: 'Neues Buch' });
      neu.addEventListener('click', () => new NeuesBuch(this.app, plugin).open());
    }
    const unten = el.createDiv();
    // Ohne Neuzeichnen, damit das Suchfeld die Tastatur behält.
    const zeige = () => {
      const worte = suche ? plugin.suche.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const da = felder.filter((x) => { x.feld.hidden = !worte.every((w) => x.text.includes(w)); return !x.feld.hidden; });
      titel.setText(`Meine Bücher (${da.length})`);
      leer.setText(da.length ? '' : worte.length ? 'Kein Buch gefunden.' : 'Kein Buch passt zum Filter.');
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
      el.createEl('p', { text: 'Dieses Buch hat noch keine Kapitel.' });
      knopf(el.createDiv({ cls: 'lf-kopf' }), 'Kapitel eintragen', () => new KapitelErgaenzen(this.app, plugin, g).open(), true);
      return;
    }
    if (karte) this.seitenkarte(el.createDiv(), g, karte, true);
    const je = `min/${k.WORT[g.buch.einheit].eins}`;
    const werte = g.werte.map((w) => ({ w, v: k.intensitaet(w, mass) }));
    // Pro Seite gilt dieselbe Farbskala wie in der Karte, sonst hieße dasselbe Rot zweierlei.
    const max = mass === 'proSeite' && karte ? karte.max : Math.max(0, ...werte.map((x) => x.v ?? 0));
    const wertText = (w: k.Wert, v: number | null) =>
      !w.minuten ? 'noch nicht gelesen'
        : v === null ? `${k.dauer(w.minuten)}, keine Seitenangabe`
          : mass === 'proSeite' ? `${komma(v)}\u00a0${je}, ${k.dauer(w.minuten)}` : k.dauer(w.minuten);
    /** Eine kurze Angabe je Kapitel, der Rest steht aufgeklappt darunter. */
    const kurz = (w: k.Wert) => {
      const { status } = w.abschnitt;
      if (status === '>') return k.STATUS['>'];
      if (status === 'x') return w.minuten ? k.dauer(w.minuten) : k.STATUS.x;
      return w.anteil ? prozent(w.anteil) : status === '/' ? k.STATUS['/'] : '';
    };
    const liste = el.createDiv({ cls: 'lf-kapitelliste' });
    if (g.buch.endeOffen) liste.createEl('p', { cls: 'lf-hinweis', text: 'Die Seitenzahl des Buchs fehlt, darum ist das Ende des letzten Kapitels unklar. Unter „Kapitel ergänzen“ kannst du z. B. „Ende 710“ eintragen.' });
    let teil: string | null = null;
    for (const { w, v } of werte) {
      const a = w.abschnitt, merker = `${g.datei.path}\n${a.id}`;
      if (a.teil !== teil) {
        teil = a.teil;
        if (teil) {
          const t = liste.createDiv({ cls: 'lf-teil' });
          t.createSpan({ text: teil });
          t.createSpan({ cls: 'lf-leise', text: prozent(k.fortschritt(g.werte.filter((x) => x.abschnitt.teil === teil))) });
        }
      }
      const zeile = liste.createDiv({ cls: 'lf-zeile' });
      const st = zeile.createEl('button', { cls: 'lf-status', attr: { 'aria-label': `${a.titel}: ${k.STATUS[a.status]}. Tippen zum Ändern` } });
      setIcon(st, { ' ': 'circle', '/': 'circle-dot', x: 'circle-check', '>': 'rotate-ccw' }[a.status]);
      st.addEventListener('click', () => void plugin.wechsleStatus(g.datei, a, k.naechsterStatus(a.status)).catch(meldung));
      zeile.createDiv({ cls: `lf-marke lf-stufe-${k.stufe(v, max)}` });
      const mitte = zeile.createEl('button', { cls: 'lf-mitte lf-kapitel', attr: { 'aria-expanded': String(this.auf.has(merker)) } });
      mitte.createDiv({ text: a.titel });
      mitte.createDiv({ cls: 'lf-leise', text: [a.seiten ? k.seitenFest(a.seiten) : '', kurz(w)].filter(Boolean).join(' · ') });
      if (!plugin.daten.uhr) symbol(zeile, 'play', `Lesezeit für ${a.titel} starten`, () => void plugin.starte(g.datei, a.id, k.weiterIn(g.buch, a)).catch(meldung));
      const mehr = liste.createDiv({ cls: 'lf-mehr' });
      mehr.hidden = !this.auf.has(merker);
      mehr.createDiv({ cls: 'lf-leise', text: [k.STATUS[a.status], w.minuten ? wertText(w, v) : '', w.zuletzt ? `zuletzt ${k.datumKurz(w.zuletzt)}` : '', ...a.marken.map(markenName)].filter(Boolean).join(' · ') });
      bildknopf(mehr, 'plus', 'Lesezeit nachtragen', () => plugin.nachtragen(g, a.id, k.weiterIn(g.buch, a)));
      mitte.addEventListener('click', () => {
        mehr.hidden = !mehr.hidden;
        mitte.setAttribute('aria-expanded', String(!mehr.hidden));
        if (mehr.hidden) this.auf.delete(merker); else this.auf.add(merker);
      });
    }
    const unten = el.createDiv({ cls: 'lf-kopf' });
    knopf(unten, 'Kapitel ergänzen', () => new KapitelErgaenzen(this.app, plugin, g).open());
    auswahl(unten, 'Maß', [['proSeite', `Farbe: Minuten pro ${k.WORT[g.buch.einheit].eins}`], ['gesamt', 'Farbe: Minuten gesamt']], mass, (v) => this.merke({ mass: v as k.Mass }));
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
    const name = (seite: number) => k.abschnittZuSeite(buch, seite)?.titel ?? 'kein Kapitel';
    const zeile = karte.createDiv({
      cls: 'lf-ablesung',
      text: schmal ? '' : spitze.wert ? `Am intensivsten: ${spitzeText}, ${name(von)}, ${komma(spitze.wert)}\u00a0${je}` : 'Noch keine Lesezeit erfasst',
    });
    let platz = spitze.wert ? spitze.ab : 0;
    const zeige = (neu: number) => {
      platz = Math.min(anzahl - 1, Math.max(0, neu));
      const seite = k.kartenseite(s, platz), m = s.minuten[platz]!;
      const notizen = mitSeite.filter((e) => e.seite === seite).length;
      const text = `${k.ortFest(seite, buch.einheit)}, ${name(seite)}: ${m ? `${komma(m)}\u00a0min` : 'nicht gelesen'}${notizen ? `, ${notizen} ${notizen === 1 ? 'Notiz' : 'Notizen'}` : ''}`;
      zeile.setText(text);
      zeiger.hidden = false;
      zeiger.style.left = ort(platz + 0.5);
      flaeche.setAttribute('aria-valuenow', String(platz));
      flaeche.setAttribute('aria-valuetext', text);
    };
    for (const [name, wert] of Object.entries({ role: 'slider', 'aria-label': `Intensität je ${eins}`, 'data-tooltip-delay': '100000', 'aria-valuemin': 0, 'aria-valuemax': anzahl - 1, 'aria-valuenow': platz })) flaeche.setAttribute(name, String(wert));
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
    legende.createSpan({ text: 'nicht gelesen' });
    for (let i = 0; i <= 4; i++) legende.createSpan({ cls: `lf-feld lf-stufe-${i}` });
    legende.createSpan({ text: s.max ? `ab ${komma(s.max * 0.75)} ${je}` : 'am intensivsten' });
    if (mitSeite.length) karte.createDiv({ cls: 'lf-leise', text: '▾ Lesenotiz auf dieser Seite' });
    if (s.geschaetzt) karte.createDiv({ cls: 'lf-leise', text: `${s.geschaetzt === 1 ? '1 Lesezeit ohne Seitenangabe ist' : `${s.geschaetzt} Lesezeiten ohne Seitenangabe sind`} gleichmäßig auf das Kapitel verteilt.` });
    if (s.ohne) karte.createDiv({ cls: 'lf-leise', text: `${k.dauer(s.ohne)} ohne passende Seite sind nicht in der Karte.` });
  }

  private notizen(el: HTMLElement, g: Geladen) {
    const { notiz } = g;
    const karte = abschnittKarte(el, `Lesenotizen${g.notizen.length ? ` (${g.notizen.length})` : ''}`, (rechts) =>
      knopf(rechts, 'Neue Notiz', () => new NotizSchreiben(this.plugin, g).open()));
    if (!notiz) {
      karte.createDiv({ cls: 'lf-leise', text: `Gedanken, Zitate, Fragen, Thesen und Definitionen mit Seitenzahl. Sie stehen in einer eigenen Notiz${this.plugin.daten.notizordner ? ` im Ordner „${this.plugin.daten.notizordner}“` : ''}.` });
      return;
    }
    const zu = (zeile: number) => void this.app.workspace.getLeaf('tab').openFile(notiz, { eState: { line: zeile } }).catch(meldung);
    const offene = g.notizen.filter((e) => e.offen);
    // Offene Fragen zuerst, danach nach Seite; die ganze Liste steht in der Notiz.
    for (const e of [...offene, ...g.notizen.filter((x) => !x.offen)].slice(0, 30)) {
      const z = notizzeile(karte, this.plugin, g, e);
      z.createDiv({ cls: 'lf-leise', text: [e.seite ? k.ortFest(e.seite, g.buch.einheit) : 'Ohne Seite', e.offen ? 'offene Frage' : e.art].join(' · ') });
      if (e.text) z.createDiv({ cls: 'lf-notiz-text', text: e.text });
      zeigeBilder(z, this.plugin, notiz, e.bilder);
      z.addEventListener('click', () => zu(e.zeile));
    }
    knopf(karte, g.notizen.length > 30 ? `Alle ${g.notizen.length} in der Notiz lesen` : 'Lesenotizen öffnen', () => zu(0));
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
    const text = (n: number) => (menge === 'minuten' ? k.dauer(n) : `${n}\u00a0${n === 1 ? 'Seite' : 'Seiten'}`);
    const karte = abschnittKarte(el, 'Wie viel ich lese', (rechts) => {
      if (!nurZeit) auswahl(rechts, 'Menge', [['minuten', 'Zeit'], ['seiten', 'Seiten']], menge, (v) => this.merke({ menge: v as Daten['menge'] }));
      auswahl(rechts, 'Verlauf', [['tage', '30 Tage'], ['monate', '12 Monate']], verlauf, (v) => this.merke({ verlauf: v as Daten['verlauf'] }));
    });
    const gelesen = spalten.filter((t) => daten.get(t)).length;
    saeulen(karte, 'Wie viel ich lese', spalten.map((t) => ({ name: name(t), wert: daten.get(t) ?? 0 })), [name(spalten[0]!), name(spalten[Math.floor((spalten.length - 1) / 2)]!), tage ? 'heute' : 'jetzt'], text,
      `${tage ? '30 Tage' : '12 Monate'}: ${text(k.summe(daten, spalten))}${tage ? `, gelesen an ${gelesen} ${gelesen === 1 ? 'Tag' : 'Tagen'}` : ''}`);
  }

  private raster(el: HTMLElement, sitzungen: k.Sitzung[]) {
    const r = k.wochenraster(sitzungen);
    const max = Math.max(...r.flat());
    const karte = klappkarte(el, 'Wann ich lese', 'raster', this.offen);
    const netz = karte.createDiv({ cls: 'lf-raster' });
    netz.createDiv();
    for (let b = 0; b < 8; b++) netz.createDiv({ cls: 'lf-leise', text: `${b * 3}\u00a0h` });
    let beste = { n: 0, text: 'Noch keine Lesezeit erfasst' };
    const felder: [HTMLElement, string][] = [];
    ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach((tag, i) => {
      netz.createDiv({ cls: 'lf-leise', text: tag });
      r[i]!.forEach((n, b) => {
        const text = `${tag} ${b * 3}–${b * 3 + 3} Uhr: ${k.dauer(n)}`;
        if (n > beste.n) beste = { n, text: `Am meisten: ${text}` };
        felder.push([netz.createDiv({ cls: `lf-zelle lf-zeit-${k.stufe(n, max)}` }), text]);
      });
    });
    ablesung(karte, netz, 'Lesezeit nach Wochentag und Uhrzeit', felder, 8, beste.text);
  }

  private protokoll(el: HTMLElement, buecher: Geladen[]) {
    const alle = buecher.flatMap((b) => b.buch.sitzungen.map((s) => ({ s, b })))
      .sort((x, y) => wann(y.s) - wann(x.s));
    const fremd = alle.filter(({ s, b }) => !k.verteile(b.buch, s).size).length;
    const kaputt = buecher.reduce((n, b) => n + b.buch.fehlerhaft.length, 0);
    if (fremd) el.createEl('p', { cls: 'lf-hinweis', text: `${fremd === 1 ? '1 Lesezeit gehört' : `${fremd} Lesezeiten gehören`} zu keinem Kapitel (umbenannt?). Sie zählen mit, erscheinen aber nicht in der Farbkarte.` });
    if (kaputt) el.createEl('p', { cls: 'lf-hinweis', text: `${kaputt === 1 ? '1 Zeile im Leseprotokoll ist nicht lesbar und zählt' : `${kaputt} Zeilen im Leseprotokoll sind nicht lesbar und zählen`} nicht mit.` });
    const d = klappkarte(el, `Leseprotokoll (${alle.length})`, `protokoll ${this.plugin.daten.buch}`, this.offen);
    const t = d.createDiv({ cls: 'lf-tabelle' }).createEl('table');
    const kopf = t.createEl('tr');
    for (const s of ['', 'Wann', 'Dauer', 'Seiten', 'Kapitel']) kopf.createEl('th', { text: s });
    for (const { s, b } of alle.slice(0, 200)) {
      const auf = [...k.verteile(b.buch, s).keys()];
      const wo = auf.length > 1 ? auf.map((id) => b.buch.abschnitte.find((a) => a.id === id)!.titel).join(' + ') : auf[0] ?? s.abschnitt;
      const z = t.createEl('tr');
      symbol(z.createEl('td'), 'pencil', `Lesezeit vom ${k.datumKurz(s.datum)} ${s.zeit} ändern`, () => new Eintrag(this.app, this.plugin, b, s.abschnitt, null, null, s).open());
      for (const text of [`${k.datumKurz(s.datum)}${s.datum.slice(0, 4)} ${s.zeit}${vermerk(s).replace(' |', '')}`, k.dauer(s.minuten), k.seitenFest(s.seiten), wo]) z.createEl('td', { text });
    }
    d.createEl('p', { cls: 'lf-leise', text: `${alle.length > 200 ? 'Die letzten 200 Lesezeiten. ' : ''}Mit dem Stift änderst oder löschst du eine.` });
  }
}

// ---------- Buchdienste ----------

async function hole(url: string, kopf?: Record<string, string>) {
  // requestUrl statt fetch: Die Dienste erlauben keine Anfragen aus fremden Webseiten (CORS).
  const antwort = await Promise.race([
    requestUrl({ url, throw: false, ...(kopf ? { headers: kopf } : {}) }),
    new Promise<never>((_, nein) => window.setTimeout(() => nein(new Error('Zeitüberschreitung')), 15000)),
  ]);
  if (antwort.status !== 200) throw new Error(`Antwort ${antwort.status}`);
  return antwort;
}

async function sucheIsbn(nummer: string): Promise<isbn.BuchInfo[]> {
  const { dnb, openLibrary } = isbn.adressen(nummer);
  const [a, b] = await Promise.allSettled([
    hole(dnb).then((r) => isbn.alleDnb(r.text)),
    hole(openLibrary).then((r) => isbn.liesOpenLibrary(r.json, nummer)),
  ]);
  const buecher = isbn.treffer(nummer, a.status === 'fulfilled' ? a.value : [], b.status === 'fulfilled' ? b.value : null);
  if (buecher.length) return buecher;
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('Die Buchdienste sind nicht erreichbar. Besteht eine Internetverbindung?');
  if (a.status === 'rejected' || b.status === 'rejected') throw new Error('Nicht gefunden, aber ein Buchdienst war nicht erreichbar. Versuch es später noch einmal.');
  throw new Error('Zu dieser ISBN wurde nichts gefunden. Du kannst das Buch händisch anlegen.');
}

/** Erst Crossref, dann der Dienst, bei dem die DOI eingetragen ist. */
async function sucheDoi(nummer: string): Promise<doi.DoiInfo[]> {
  const { crossref, doi: direkt } = doi.adressen(nummer);
  let grund = '';
  for (const lies of [() => hole(crossref), () => hole(direkt, { Accept: doi.CSL })]) {
    try {
      const info = doi.liesAntwort((await lies()).text);
      grund = '';
      if (info) return [info];
    } catch (e) { grund = e instanceof Error ? e.message : ''; }
  }
  // 429 heißt nur: gerade zu viele Anfragen.
  throw new Error(/^Antwort 4(?!29)/.test(grund) || !grund ? 'Zu dieser DOI wurde nichts gefunden. Du kannst die Angaben händisch eintragen.' : 'Die Suche ist nicht erreichbar. Besteht eine Internetverbindung?');
}

/** Zeile mit Eingabe und „Suchen“. Zurück kommt, was gerade im Feld steht, und das Ein- und Ausblenden. */
function suchfeld<T extends { titel: string; autor: string; verlag: string; jahr: string }>(el: HTMLElement, name: string, platzhalter: string, wert: string, pruefe: (text: string) => string | null, suche: (nummer: string) => Promise<T[]>, gefunden: (nummer: string, info: T) => void) {
  let eingabe = wert, laeuft = false;
  const zeile = new Setting(el).setName(name).addText((t) => {
    t.inputEl.autocomplete = 'off';
    t.inputEl.addClass('lf-isbn');
    t.setPlaceholder(platzhalter).setValue(wert).onChange((v) => { eingabe = v; });
  }).addButton((b) => b.setButtonText('Suchen').onClick(async () => {
    if (laeuft) return;
    const nummer = pruefe(eingabe);
    if (!nummer) return void new Notice(`Diese ${name} stimmt nicht. Bitte noch einmal prüfen.`);
    laeuft = true;
    b.setButtonText('Sucht …');
    wahl.empty();
    try {
      const werke = await suche(nummer);
      if (werke.length === 1) gefunden(nummer, werke[0]!);
      else {
        wahl.createDiv({ cls: 'lf-leise', text: `Zu dieser ${name} gibt es mehrere Bücher. Welches ist es?` });
        for (const x of werke) {
          const z = knopf(wahl, '', () => { wahl.empty(); gefunden(nummer, x); });
          z.createDiv({ text: x.titel });
          z.createDiv({ cls: 'lf-leise', text: [x.autor, [x.verlag, x.jahr].filter(Boolean).join(' ')].filter(Boolean).join(' · ') });
        }
      }
    } catch (e) { meldung(e); }
    laeuft = false;
    b.setButtonText('Suchen');
  })).settingEl;
  const wahl = el.createDiv({ cls: 'lf-isbnwahl', attr: { role: 'status' } });
  return { zeige: (an: boolean) => { zeile.hidden = wahl.hidden = !an; }, wert: () => eingabe };
}
const isbnFeld = (el: HTMLElement, gefunden: (nummer: string, info: isbn.BuchInfo) => void, wert = '') => suchfeld(el, 'ISBN', '978-3-…', wert, isbn.isbn13, sucheIsbn, gefunden);
const doiFeld = (el: HTMLElement, gefunden: (nummer: string, info: doi.DoiInfo) => void, wert = '') => suchfeld(el, 'DOI', '10.…', wert, doi.liesDoi, sucheDoi, gefunden);
/** Zur ISBN gehört der Sammelband, nicht der Beitrag darin. */
const alsBand = (info: isbn.BuchInfo): Partial<Verlagsangaben> => ({ ...info, sammelband: mitUntertitel(info), herausgeber: ohneHg(info.autor) });

/** Was in den Feldern steht, auch in gerade verborgenen, und was davon aus der letzten Suche stammt. */
interface Quellenstand { w: Record<keyof Verlagsangaben, string>; gesucht: Partial<Verlagsangaben> }
/** Eingeklappte Felder für die Quellenangabe, passend zur Art des Werks. `oben` füllt den Anfang der Klappe. */
function quellenfelder(el: HTMLElement, start: Verlagsangaben, { stand, geaendert = () => {}, oben }: { stand?: Quellenstand; geaendert?: () => void; oben?: (el: HTMLElement) => void } = {}) {
  const w = { ...Object.fromEntries(VERLAGSFELDER.map(([x]) => [x, start[x] ?? ''])), ...stand?.w } as Quellenstand['w'];
  const gesucht = { ...stand?.gesucht };
  let werkart: Werkart = '';
  const box = el.createEl('details', { cls: 'lf-quellenfelder' });
  box.createEl('summary', { text: 'Quellenangabe' });
  oben?.(box);
  const felder = VERLAGSFELDER.map(([art, name, arten]) => {
    let feld!: HTMLInputElement;
    const zeile = new Setting(box).setName(name).addText((t) => { feld = t.inputEl; t.setValue(w[art]).onChange((v) => { w[art] = v; geaendert(); }); }).settingEl;
    return { art, feld, zeile, arten };
  });
  return {
    zeige: (art: Werkart) => {
      werkart = art;
      // Bei Aufsätzen gehören Zeitschrift und Seiten zum Nötigsten.
      if (art) box.open = true;
      for (const x of felder) x.zeile.hidden = !x.arten.includes(art);
    },
    /** `nur`: Felder, über die diese Suche etwas aussagt. In ihnen bleibt nichts vom vorigen Fund stehen. */
    setze: (info: Partial<Verlagsangaben>, nur: (keyof Verlagsangaben)[] = VERLAGSFELDER.map(([x]) => x)) => {
      for (const { art, feld } of felder) {
        if (!nur.includes(art)) continue;
        feld.value = w[art] = nachSuche(w[art], info[art] ?? '', gesucht[art] ?? '', start[art] ?? '');
        gesucht[art] = info[art];
      }
      geaendert();
    },
    stand: (): Quellenstand => ({ w, gesucht }),
    werte: () => Object.fromEntries(felder.map(({ art, arten }) => [art, arten.includes(werkart) ? w[art].trim() : ''])) as unknown as Verlagsangaben,
  };
}
const AUTOR = 'Muster, Eva; Beispiel, Max';
const VORSCHLAEGE = ['Theologie', 'Biografie', 'Geschichte', 'Philosophie', 'Roman', 'Sachbuch'];

/** Eingabe wie im gedruckten Inhaltsverzeichnis, darunter was daraus wird. */
function inhaltsfeld(plugin: Lesefortschritt, el: HTMLElement, setze: (v: string) => void, ergebnis: () => string, einheit: () => k.Einheit = () => '', gesamt: () => number | null = () => null, start = '') {
  el.createEl('p', { cls: 'lf-leise', text: 'Kapitel (freiwillig): je Zeile Titel und Anfangsseite, wie im Inhaltsverzeichnis. Hauptkapitel genügen, das Ende wird berechnet. Zeilen mit # fassen Kapitel zu Teilen zusammen. Soll das Register nicht mitzählen, schreib als letzte Zeile „Ende 690“. Römische Seiten gehen auch: „Vorwort IX–XVIII“.' });
  const scannen = el.createEl('button', { cls: 'lf-scannen', text: 'Inhaltsverzeichnis scannen' });
  const feld = el.createEl('textarea', {
    cls: 'lf-gliederung', attr: { rows: '7', 'aria-label': 'Kapitel', placeholder: 'Einleitung 9\nGotteslehre 33\nChristologie 121' },
  });
  feld.value = start;
  const vorschau = el.createDiv({ cls: 'lf-vorschau lf-leise' });
  const zeige = () => {
    vorschau.empty();
    if (!feld.value.trim()) return;
    const inhalt = k.liesInhalt(feld.value, einheit(), gesamt());
    for (const h of inhalt.hinweise) vorschau.createDiv({ cls: 'lf-hinweis', text: h });
    const roh = ergebnis();
    const buch = k.parseBuch(inhalt.ende && einheit() !== '%' ? roh.replace(/^---\n/, `---\nseiten: ${inhalt.ende}\n`) : roh);
    const letztes = buch.abschnitte.filter((a) => a.seiten).sort((a, b) => a.seiten!.von - b.seiten!.von).at(-1);
    // Lange Verzeichnisse einklappen, sonst rutscht der Knopf zum Anlegen weit aus dem Bild.
    const liste = vorschau.createEl('details');
    liste.open = buch.abschnitte.length <= 8;
    const anzahl = buch.abschnitte.length;
    liste.createEl('summary', { text: `${anzahl} Kapitel erkannt${buch.endeOffen ? (einheit() ? ', letzte Nummer fehlt' : ', Seitenzahl des Buchs fehlt') : ''}` });
    for (const a of buch.abschnitte) {
      liste.createDiv({ text: `${a.titel}: ${!a.seiten ? (einheit() ? 'ohne Angabe' : 'ohne Seite') : a === letztes && buch.endeOffen ? `ab ${k.ortFest(a.seiten.von, einheit())}, Ende unklar` : k.seitenFest(a.seiten)}` });
    }
  };
  const neu = () => { setze(feld.value); zeige(); };
  feld.addEventListener('input', neu);
  scannen.addEventListener('click', () => new FotoLesen(plugin.app, plugin.schluessel(), {
    titel: 'Inhaltsverzeichnis scannen', hoechstens: 12, dauer: 'Liest die Fotos. Das dauert etwa eine Minute, lass Obsidian solange offen.',
    aufnahme: 'Fotografiere die Seiten aufrecht, möglichst flach und bei gutem Licht.',
    kopf: (x) => new Setting(x).setName('Umfang').addDropdown((d) => d.addOptions({ alles: 'Alle Ebenen', haupt: 'Nur Hauptkapitel' }).setValue(plugin.daten.tiefe)
      .onChange((v) => { plugin.daten.tiefe = v as scan.Tiefe; void plugin.sichere().catch(meldung); })),
    auftrag: () => scan.auftrag(plugin.daten.tiefe),
    schritte: ['In der Claude-App einfügen, Fotos des Inhaltsverzeichnisses anhängen und senden.', 'Die Antwort kopieren und hier ins Kapitelfeld einfügen.'],
    lies: (schluessel, bilder, abbruch, stand) => scan.scanne(schluessel, bilder, plugin.daten.tiefe, abbruch, (n) => stand(`Schreibt ab: ${n} Zeilen …`)),
    fertig: (text) => {
      // Anhängen, damit lange Verzeichnisse in mehreren Durchgängen gehen.
      feld.value = [feld.value.trim(), text].filter(Boolean).join('\n');
      neu();
    },
  }).open());
  return zeige;
}

// ---------- Dialoge ----------

/** Entwürfe überleben den Tipp daneben und auch, wenn iOS Obsidian beendet. Sie bleiben auf diesem Gerät. */
const ENTWURF_BUCH = 'lesefortschritt-entwurf-buch', ENTWURF_KAPITEL = 'lesefortschritt-entwurf-kapitel';
/** Sichert nach jeder Eingabe, was `lies` liefert; null heißt leer. */
function entwurf<T>(app: App, el: HTMLElement, schluessel: string, lies: () => T | null) {
  let fertig = false;
  const sichere = () => { if (!fertig) app.saveLocalStorage(schluessel, lies()); };
  for (const art of ['input', 'change', 'click']) el.addEventListener(art, sichere);
  return { sichere, verwirf: () => { fertig = true; app.saveLocalStorage(schluessel, null); } };
}
function entwurfZeile(el: HTMLElement, neu: () => void) {
  const z = el.createDiv({ cls: 'lf-entwurf' });
  z.createSpan({ cls: 'lf-leise', text: 'Dein Entwurf vom letzten Mal.' });
  knopf(z, 'Leeren', neu);
}

/** Fragt nach, bevor Änderungen verloren gehen. */
class Verwerfen extends Modal {
  private ja: () => void;
  constructor(app: App, ja: () => void) { super(app); this.ja = ja; }
  override onOpen() {
    this.titleEl.setText('Änderungen verwerfen?');
    this.contentEl.createEl('p', { text: 'Du hast etwas geändert und noch nicht gespeichert.' });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText('Verwerfen').setWarning().onClick(() => { this.close(); this.ja(); }))
      .addButton((b) => b.setButtonText('Weiter bearbeiten').setCta().onClick(() => this.close()));
  }
  override onClose() { this.contentEl.empty(); }
}

class Eintrag extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  private abschnitt: string;
  private uhr: Uhr | null;
  private seite: number | null;
  private alt: k.Sitzung | null;

  /** Mit `alt` wird eine vorhandene Lesezeit geändert statt eine neue eingetragen. */
  constructor(app: App, plugin: Lesefortschritt, g: Geladen, abschnitt: string, uhr: Uhr | null, seite: number | null, alt: k.Sitzung | null = null) {
    super(app);
    this.plugin = plugin; this.g = g; this.abschnitt = abschnitt; this.uhr = uhr; this.seite = seite; this.alt = alt;
  }

  override onOpen() {
    const { uhr, g, alt } = this;
    const { einheit, roemisch } = g.buch;
    const { eins, viele } = k.WORT[einheit];
    this.titleEl.setText(uhr ? 'Lesezeit beenden' : alt ? 'Lesezeit ändern' : 'Lesezeit nachtragen');
    const jetzt = k.lokal(new Date(uhr?.start ?? Date.now()), uhr?.versatz);
    const a = g.buch.abschnitte.find((x) => x.id === this.abschnitt);
    const ms = uhr ? k.gelaufen(uhr, Date.now()) : 0;
    // Unglaubwürdig lange Zeiten nicht vorschlagen, sonst landen sie aus Versehen im Protokoll.
    const verstellt = !!uhr && !uhr.pause && Date.now() < uhr.start;
    const fraglich = verstellt || (!!uhr && k.zuLang(uhr, Date.now()));
    // Unter einer Minute war es fast immer ein falscher Tipp, da ist nichts zu verlieren.
    const versehen = !!uhr && !verstellt && ms < 60000;
    const zahl = (n: number | null | undefined) => (n ? k.zahlText(n) : '');
    const w = {
      datum: alt?.datum ?? jetzt.datum, zeit: alt?.zeit ?? jetzt.zeit,
      von: zahl(alt ? alt.seiten?.von : this.seite), bis: zahl(alt?.seiten?.bis),
      minuten: alt ? String(alt.minuten) : uhr && !fraglich ? String(Math.max(1, Math.round(ms / 60000))) : '',
      wahl: null as k.Status | null,
    };
    const el = this.contentEl;
    el.addClass('lf-dialog');
    if (alt) {
      const namen = g.buch.abschnitte.map((x) => x.id);
      const alle = namen.includes(alt.abschnitt) ? namen : [alt.abschnitt, ...namen];
      new Setting(el).setName('Kapitel').addDropdown((d) => d.addOptions(Object.fromEntries(alle.map((x) => [x, x])))
        .setValue(alt.abschnitt).onChange((v) => { this.abschnitt = v; zeigeVerteilung(); }));
    } else el.createEl('p', { text: this.abschnitt });
    // Beim Beenden genügt meist die letzte Seite, alles andere ist eingeklappt.
    const stand = uhr && !fraglich ? el.createEl('p', { cls: 'lf-leise' }) : null;
    if (versehen) el.createEl('p', { cls: 'lf-hinweis', text: 'Das war weniger als eine Minute. Aus Versehen gestartet?' });
    if (fraglich) el.createEl('p', { cls: 'lf-hinweis', text: `${verstellt ? 'Die Uhrzeit des Geräts wurde inzwischen zurückgestellt.' : `Die Uhr lief ${k.dauer(ms / 60000)}.`} Wie lange hast du wirklich gelesen?` });
    const vorschlag = w.von;
    // Kapitel mit fester Seitenangabe dürfen hinter der Seitenzahl des Buchs liegen, etwa das Register.
    const ende = einheit === '%' ? 100 : g.buch.gesamt ? g.buch.abschnitte.reduce((m, x) => Math.max(m, x.seiten?.bis ?? 0), g.buch.gesamt) : 9999;
    const ganz = (x: string) => (/^\d+$/.test(x.trim()) ? Number(x) : NaN);
    /** null = ohne Seiten, undefined = ungültig */
    const seiten = (): k.Seiten | null | undefined => {
      const vonLeer = !w.von.trim(), bisLeer = !w.bis.trim();
      // Nur der unveränderte Vorschlag steht da: Es wurde keine Seite angegeben.
      if (bisLeer && (vonLeer || (!alt && w.von === vorschlag))) return null;
      const von = k.liesZahl(vonLeer ? w.bis : w.von), bis = k.liesZahl(bisLeer ? w.von : w.bis);
      if (Number.isNaN(von) || Number.isNaN(bis) || (einheit && von < 0) || (einheit === '%' && bis > 100)) return undefined;
      return k.bereich(von, bis, einheit) ?? undefined;
    };
    const zone = () => (alt ? alt.zone : uhr?.versatz ?? geraeteversatz(w));
    const sitzung = (s: k.Seiten | null): k.Sitzung =>
      ({ datum: w.datum, zeit: w.zeit, zone: zone(), minuten: ganz(w.minuten), seiten: s, abschnitt: this.abschnitt });
    let eingabe: HTMLInputElement | null = null;
    // Ohne Seite bleibt der Fortschritt stehen, darum erst beim zweiten Tipp.
    let ohneSeite = false, speichern: { setButtonText(text: string): unknown } | null = null;
    const feld = (ziel: HTMLElement, name: string, typ: string, wert: string, setze: (v: string) => void, hinweis = '') =>
      new Setting(ziel).setName(name).addText((t) => {
        eingabe ??= t.inputEl;
        t.inputEl.type = typ;
        if (typ === 'number') t.inputEl.inputMode = 'numeric';
        t.setPlaceholder(hinweis).setValue(wert).onChange((v) => { setze(v); zeigeVerteilung(); });
      });
    // Für römische Seiten braucht es die Buchstabentastatur.
    const art = roemisch ? 'text' : 'number';
    const minuten = (ziel: HTMLElement) => feld(ziel, 'Minuten', 'number', w.minuten, (v) => { w.minuten = v; }, fraglich ? 'ungefähr' : '');
    const bis = (ziel: HTMLElement) => {
      bisFeld = feld(ziel, `Bis ${eins}`, art, w.bis, (v) => { w.bis = v; ohneSeite = false; speichern?.setButtonText('Speichern'); }, alt ? 'optional' : 'zuletzt gelesen').controlEl.querySelector('input');
    };
    let bisFeld: HTMLInputElement | null = null;
    if (fraglich) minuten(el);
    if (uhr) bis(el);
    const verteilung = el.createDiv({ cls: 'lf-verteilung' });
    const mehr = uhr ? el.createEl('details', { cls: 'lf-quellenfelder' }) : el;
    if (uhr) mehr.createEl('summary', { text: 'Mehr angeben' });
    feld(mehr, 'Datum', 'date', w.datum, (v) => { w.datum = v; });
    feld(mehr, 'Beginn', 'time', w.zeit, (v) => { w.zeit = v; });
    const dort = versatz({ ...w, zone: zone() });
    if (dort !== geraeteversatz(w)) mehr.createEl('p', { cls: 'lf-leise', text: `Datum und Beginn in der Ortszeit, in der du gelesen hast (${zonenname(dort)}).` });
    if (!fraglich) minuten(mehr);
    feld(mehr, `Von ${eins}`, art, w.von, (v) => { w.von = v; }, zahl(a?.seiten?.von) || 'optional');
    if (!uhr) { bis(mehr); el.append(verteilung); }
    const zeigeVerteilung = () => {
      stand?.setText([ganz(w.minuten) >= 1 ? k.dauer(ganz(w.minuten)) : '', w.von.trim() ? `ab ${k.ortFest(k.liesZahl(w.von) || 0, einheit)}` : ''].filter(Boolean).join(' · '));
      const s = seiten();
      const auf = s && ganz(w.minuten) >= 1 ? [...k.verteile(g.buch, sitzung(s))] : [];
      verteilung.empty();
      if (auf.length < 2) return;
      verteilung.createDiv({ text: `Wird nach ${viele} aufgeteilt:` });
      for (const [id, x] of auf) {
        verteilung.createDiv({ cls: 'lf-leise', text: `${g.buch.abschnitte.find((y) => y.id === id)!.titel}: ${x.seiten} ${x.seiten === 1 ? eins : viele}, ${k.dauer(x.minuten)}` });
      }
    };
    if (a && !alt) new Setting(mehr).setName('Status').addDropdown((d) => d
      .addOptions({ auto: 'automatisch', '/': k.STATUS['/'], x: k.STATUS.x, '>': k.STATUS['>'] })
      .setValue('auto').onChange((v) => { w.wahl = v === 'auto' ? null : (v as k.Status); }));

    let laeuft = false, versuch: k.Sitzung | null = null;
    const sichern = async () => {
      if (laeuft) return;
      const minuten = ganz(w.minuten);
      if (Number.isNaN(k.zeitpunkt(w.datum, w.zeit))) return void new Notice('Bitte Datum und Beginn angeben.');
      if (!(minuten >= 1 && minuten <= 1440)) return void new Notice('Bitte 1 bis 1440 Minuten angeben.');
      const s = seiten();
      if (s === undefined) {
        const gemischt = !einheit && k.liesZahl(w.von) < 0 && k.liesZahl(w.bis) > 0;
        return void new Notice(gemischt ? 'Römische und normale Seiten bitte als zwei Lesezeiten eintragen.' : 'Die Seitenangabe passt nicht.');
      }
      if (s && s.bis > ende && s.bis !== alt?.seiten?.bis) {
        return void new Notice(g.buch.gesamt ? `Das Buch endet bei ${k.ort(ende, einheit)}. Stimmt „Bis ${eins}“? Eine falsche Seitenzahl des Buchs änderst du unter „Bearbeiten“.` : `${k.ort(s.bis, einheit)} ist zu hoch. Bitte „Bis ${eins}“ prüfen.`, 8000);
      }
      if (!s && !alt && !w.wahl && a?.seiten && !ohneSeite) {
        ohneSeite = true;
        speichern?.setButtonText(einheit ? 'Ohne Angabe speichern' : 'Ohne Seite speichern');
        bisFeld?.focus();
        return void new Notice(`Bis ${einheit === '%' ? 'zu wie viel Prozent' : `zu welcher ${eins}`} hast du gelesen? Ohne Angabe bleibt dein Fortschritt stehen.`);
      }
      laeuft = true;
      try {
        // Scheitert erst ein späterer Schritt, darf der zweite Versuch nicht doppelt eintragen.
        const neu = sitzung(s), gestoppt = !!uhr && w.datum === jetzt.datum && w.zeit === jetzt.zeit, schon = versuch;
        versuch = neu;
        await this.plugin.buche(g.datei, w.datum, (t) => {
          const da = schon && k.steht(t, schon) ? schon : alt;
          return da ? k.aendereSitzung(t, da, neu) : k.bucheSitzung(t, neu, w.wahl, gestoppt);
        });
        // Wer weiterliest, hat das Buch nicht mehr weggelegt.
        if (uhr && g.standVonHand && (g.stand === 'Pausiert' || g.stand === 'Abgebrochen')) await this.plugin.setzeStand(g.datei, '');
        if (uhr) await this.plugin.stoppe();
        this.close();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Setting(el.createDiv({ cls: 'lf-fuss' }));
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void this.plugin.aendere(g.datei, (t) => k.aendereSitzung(t, alt, null)).then(() => this.close()).catch(meldung));
    const verwirf = () => { void this.plugin.stoppe().catch(meldung); this.close(); };
    if (versehen) knopf(unten.controlEl, 'Verwerfen', verwirf, true);
    else if (uhr) loeschknopf(unten.controlEl, 'Verwerfen', verwirf, 'Wirklich verwerfen?');
    unten.addButton((b) => { speichern = b.setButtonText('Speichern').onClick(() => void sichern()); if (!versehen) b.setCta(); });
    zeigeVerteilung();
    if (uhr) (eingabe as HTMLInputElement | null)?.focus();
  }
  override onClose() { this.contentEl.empty(); }
}

interface Buchentwurf { w: { titel: string; autor: string; seiten: string; gliederung: string }; fund: { nummer: string; cover: string[] } | null; format: k.Format; themen: string[]; quelle: Quellenstand; werkart: Werkart; doi: string; autorGesucht: string }
class NeuesBuch extends Modal {
  private plugin: Lesefortschritt;
  constructor(app: App, plugin: Lesefortschritt) { super(app); this.plugin = plugin; }

  override onOpen() {
    this.titleEl.setText('Neues Buch oder Aufsatz');
    const alt = this.app.loadLocalStorage(ENTWURF_BUCH) as Buchentwurf | null;
    const w = { titel: '', autor: '', seiten: '', gliederung: '', ...alt?.w };
    let fund = alt?.fund ?? null;
    let laeuft = false;
    const el = this.contentEl;
    el.addClass('lf-dialog');
    if (alt) entwurfZeile(el, () => { merker.verwirf(); el.empty(); this.onOpen(); });
    let neuRechnen = () => {};
    const setzer: Partial<Record<keyof typeof w, (v: string) => void>> = {};
    let vorhanden: Geladen[] = [], autorGesucht = alt?.autorGesucht ?? '';
    let werkart: Werkart = alt?.werkart ?? '', format: k.Format = alt?.format ?? 'Buch';
    const pruefeVorhanden = () => {
      const nummer = werkart && doi.liesDoi(doiZeile.wert())?.toLowerCase();
      vorhanden = this.plugin.geladen.filter((b) => (nummer ? b.quelle.doi.toLowerCase() === nummer : !werkart && !b.quelle.werkart && fund && gleicheIsbn(b.isbn, fund.nummer)));
      schonDa.setText(vorhanden.length ? `Das gibt es schon: „${vorhanden[0]!.titel}“.` : '');
      anlegen.setButtonText(vorhanden.length ? 'Trotzdem anlegen' : 'Anlegen');
    };
    // Ein Feld für beides, damit der Dialog für ein gewöhnliches Buch nicht länger wird.
    let zeigeWahl!: (v: string) => unknown;
    new Setting(el).setName('Art').addDropdown((d) => {
      zeigeWahl = (v) => d.setValue(v);
      d.addOptions({ Buch: 'Gedrucktes Buch', 'E-Book': 'E-Book (in Prozent)', Hörbuch: 'Hörbuch (in Prozent)', Randnummern: 'Dokument mit Randnummern', ...Object.fromEntries(WERKARTEN.filter(([x]) => x)) }).setValue(werkart || format)
        .onChange((v) => { werkart = WERKARTEN.find(([x]) => x === v)?.[0] ?? ''; if (!werkart) format = v as k.Format; zeigeArt(); });
    });
    const setzeAutor = (autor: string) => { setzer.autor?.(nachSuche(w.autor, autor, autorGesucht, '')); autorGesucht = autor; };
    const isbnZeile = isbnFeld(el, (nummer, info) => {
      fund = { nummer, cover: info.cover };
      if (werkart) { quelle.setze(alsBand(info), BANDFELDER); merker.sichere(); return; }
      pruefeVorhanden();
      setzer.titel?.(info.titel);
      setzeAutor(info.autor);
      setzer.seiten?.(info.seiten ? String(info.seiten) : '');
      quelle.setze(info);
      merker.sichere();
      if (!info.seiten) new Notice('Gefunden, aber ohne Seitenzahl. Bitte selbst eintragen.');
    }, fund?.nummer);
    const doiZeile = doiFeld(el, (_, info) => {
      ({ werkart } = info);
      zeigeWahl(werkart || format);
      setzer.titel?.(info.titel);
      setzeAutor(info.autor);
      quelle.setze(info);
      fund = info.isbn && werkart !== 'Aufsatz' ? { nummer: info.isbn, cover: isbn.cover(info.isbn) } : null;
      zeigeArt();
      merker.sichere();
      new Notice(`Gefunden: ${info.titel}`);
    }, alt?.doi);
    const schonDa = el.createDiv({ cls: 'lf-hinweis', attr: { role: 'status' } });
    let anlegen!: { setButtonText(text: string): unknown };
    let seitenFeld: HTMLElement | null = null;
    const einheit = () => (werkart ? '' : k.einheitVon(format));
    const feld = (name: string, art: 'titel' | 'autor') => new Setting(el).setName(name).addText((t) => {
      if (art === 'autor') t.setPlaceholder(AUTOR);
      t.setValue(w[art]).onChange((v) => { w[art] = v; neuRechnen(); });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); neuRechnen(); };
    });
    feld('Titel', 'titel');
    feld('Autor', 'autor');
    seitenFeld = el.createDiv();
    const seitenZeile = new Setting(seitenFeld);
    const seitenName = (name: string) => { seitenZeile.setName(name); };
    seitenZeile.addText((t) => {
      t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
      t.setValue(w.seiten).onChange((v) => { w.seiten = v; neuRechnen(); });
      setzer.seiten = (v) => { w.seiten = v; t.setValue(v); neuRechnen(); };
    });
    let themen = alt?.themen ?? [];
    begriffe(el, 'Themen', 'Theologie, Biografie', [...this.plugin.themen, ...VORSCHLAEGE], themen, (v) => { themen = v; });
    const quelle = quellenfelder(el, OHNE_ANGABEN, { stand: alt?.quelle, geaendert: () => neuRechnen() });
    const spanne = () => (werkart ? liesSpanne(quelle.werte().seitenspanne) : null);
    // Einen Aufsatz liest man meist am Stück, die Abschnitte erscheinen erst auf Wunsch.
    let abschnitte = false;
    const oeffnen = knopf(el, 'Abschnitte eintragen', () => { abschnitte = true; zeigeArt(); });
    const kapitel = el.createDiv();
    const letzte = () => (werkart ? Math.max(0, spanne()?.bis ?? 0) : Number(w.seiten)) || null;
    const zeige = inhaltsfeld(this.plugin, kapitel, (v) => { w.gliederung = v; merker.sichere(); }, () => k.neueNotiz(w.gliederung, { seiten: letzte(), format: werkart ? 'Buch' : format }, spanne()), einheit, letzte, w.gliederung);
    neuRechnen = zeige;
    const zeigeArt = () => {
      isbnZeile.zeige(werkart !== 'Aufsatz');
      doiZeile.zeige(!!werkart);
      seitenFeld!.hidden = !!werkart || einheit() === '%';
      seitenName(einheit() ? 'Letzte Nummer' : 'Seiten');
      kapitel.hidden = !!werkart && !abschnitte && !w.gliederung.trim();
      oeffnen.hidden = !kapitel.hidden;
      quelle.zeige(werkart);
      pruefeVorhanden();
      neuRechnen();
    };
    new Setting(el.createDiv({ cls: 'lf-fuss' })).addButton((b) => (anlegen = b).setButtonText('Anlegen').setCta().onClick(async () => {
      if (laeuft) return;
      const name = dateiname(w.titel);
      if (!name) return void new Notice('Bitte einen Titel angeben.');
      const seiten = einheit() === '%' || werkart ? null : k.liesInhalt(w.gliederung, einheit()).ende ?? (w.seiten.trim() ? Number(w.seiten) : null);
      if (seiten !== null && !(Number.isInteger(seiten) && seiten >= 1 && seiten <= 9999)) return void new Notice('Die Seitenzahl passt nicht.');
      laeuft = true;
      b.setButtonText('Legt an …');
      try {
        const pfad = await this.plugin.imOrdner(this.plugin.daten.buchordner, `${name}.md`);
        if (this.app.vault.getAbstractFileByPath(pfad)) throw new Error(`Es gibt schon eine Notiz „${name}“. Bitte den Titel ändern.`);
        const titelbild = fund && werkart !== 'Aufsatz' ? await this.plugin.holeBild(fund.nummer, fund.cover, pfad) : undefined;
        const datei = await this.app.vault.create(pfad, k.neueNotiz(kapitel.hidden ? '' : w.gliederung, { titel: titelfeld(w.titel), autor: w.autor.trim(), isbn: werkart === 'Aufsatz' ? '' : fund?.nummer, seiten, titelbild, themen,
          format: werkart ? 'Buch' : format, werkart, doi: doi.liesDoi(doiZeile.wert()) ?? doiZeile.wert().trim(), ...quelle.werte() }, spanne()));
        if (fund && !werkart && !titelbild) new Notice('Kein Titelbild gefunden. Du kannst in der Notiz unter „titelbild“ ein eigenes Bild eintragen.');
        Object.assign(this.plugin, { lesen: false, reiter: 'kapitel' });
        this.plugin.daten.buch = datei.path;
        // Wer bewusst ein zweites anlegt, soll nicht danach gefragt werden.
        for (const x of vorhanden) this.plugin.daten.verschieden.push([x.datei.path, datei.path]);
        await this.plugin.sichere();
        merker.verwirf();
        this.close();
        await this.plugin.oeffne();
        this.plugin.zeichne();
      } catch (e) { meldung(e); b.setButtonText(vorhanden.length ? 'Trotzdem anlegen' : 'Anlegen'); } finally { laeuft = false; }
    }));
    const merker = entwurf<Buchentwurf>(this.app, el, ENTWURF_BUCH, () => {
      const x = { w, fund, format, themen, quelle: quelle.stand(), werkart, doi: doiZeile.wert(), autorGesucht };
      return fund || themen.length || [x.doi, ...Object.values(w), ...Object.values(x.quelle.w)].some((v) => v.trim()) ? x : null;
    });
    zeigeArt();
  }
  override onClose() { this.contentEl.empty(); }
}

/** Titel, Autor, Seitenzahl, Titelbild und Kapitel eines angelegten Buchs ändern. */
class Bearbeiten extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  private geaendert = () => false;
  constructor(app: App, plugin: Lesefortschritt, g: Geladen) { super(app); this.plugin = plugin; this.g = g; }

  /** Auch ein Tipp daneben landet hier. */
  override close() {
    if (this.geaendert()) new Verwerfen(this.app, () => { this.geaendert = () => false; super.close(); }).open();
    else super.close();
  }

  override onOpen() {
    const { g, plugin } = this;
    this.titleEl.setText('Buch bearbeiten');
    const el = this.contentEl;
    el.addClass('lf-dialog');
    let { werkart } = g.quelle;
    const w = { titel: g.titel, autor: g.autor, seiten: g.buch.gesamt ? String(g.buch.gesamt) : '' };
    let fund: { nummer: string; cover: string[] } | null = null;
    let laeuft = false;
    let gesucht = { autor: '', seiten: '' };
    const setzer: Partial<Record<keyof typeof w, (v: string) => void>> = {};
    const feld = (name: string, art: keyof typeof w) => new Setting(el).setName(name).addText((t) => {
      if (art === 'seiten') { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; }
      if (art === 'autor') t.setPlaceholder(AUTOR);
      t.setValue(w[art]).onChange((v) => { w[art] = v; });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); };
    }).settingEl;
    feld('Titel', 'titel');
    feld('Autor', 'autor');
    const { einheit } = g.buch;
    const seitenZeile = einheit === '%' ? null : feld(einheit ? 'Letzte Nummer' : 'Seiten', 'seiten');
    let themen = g.themen;
    begriffe(el, 'Themen', 'Theologie, Biografie', [...plugin.themen, ...VORSCHLAEGE], g.themen, (v) => { themen = v; });
    const isbnZeile = isbnFeld(el, (nummer, info) => {
      fund = { nummer, cover: info.cover };
      if (werkart) { quelle.setze(alsBand(info), BANDFELDER); return; }
      const seiten = info.seiten ? String(info.seiten) : '';
      setzer.autor?.(nachSuche(w.autor, info.autor, gesucht.autor, g.autor));
      quelle.setze(info);
      if (!einheit) setzer.seiten?.(nachSuche(w.seiten, seiten, gesucht.seiten, g.buch.gesamt ? String(g.buch.gesamt) : ''));
      gesucht = { autor: info.autor, seiten };
      new Notice(`Gefunden: ${info.titel}. Mit „Speichern“ übernimmst du ${einheit ? 'Autor, Verlagsangaben und Titelbild' : 'Autor, Seitenzahl, Verlagsangaben und Titelbild'}.`);
    }, g.isbn);
    let zeigeWahl!: (v: string) => unknown, doiZeile!: ReturnType<typeof doiFeld>;
    const quelle = quellenfelder(el, g.quelle, { oben: (box) => {
      new Setting(box).setName('Art').addDropdown((d) => { zeigeWahl = (v) => d.setValue(v); d.addOptions(Object.fromEntries(WERKARTEN)).setValue(werkart).onChange((v) => { werkart = v as Werkart; zeigeArt(); }); });
      doiZeile = doiFeld(box, (_, info) => {
        ({ werkart } = info);
        zeigeWahl(werkart);
        setzer.autor?.(nachSuche(w.autor, info.autor, gesucht.autor, g.autor));
        quelle.setze(info);
        gesucht = { ...gesucht, autor: info.autor };
        zeigeArt();
        new Notice(`Gefunden: ${info.titel}. Mit „Speichern“ übernimmst du die Angaben.`);
      }, g.quelle.doi);
    } });
    const zeigeArt = () => {
      isbnZeile.zeige(werkart !== 'Aufsatz');
      doiZeile.zeige(!!werkart);
      // Randnummern und Prozent zählt auch ein Aufsatz nach seiner letzten Nummer.
      if (seitenZeile) seitenZeile.hidden = !!werkart && !einheit;
      quelle.zeige(werkart);
    };
    zeigeArt();

    el.createEl('h3', { text: 'Kapitel' });
    el.createEl('p', { cls: 'lf-leise', text: 'Titel und Anfangsseite. Umbenannte Kapitel behalten ihre Lesezeit.' });
    const liste = el.createDiv();
    const kapitel: { id: string | null; titel: string; von: string; weg: boolean }[] = [];
    const teile = new Map<string, string>();
    const zeile = (z: (typeof kapitel)[number]) => {
      kapitel.push(z);
      const d = liste.createDiv({ cls: 'lf-edit' });
      const titel = d.createEl('input', { attr: { type: 'text', 'aria-label': 'Kapiteltitel', placeholder: 'Titel' } });
      const von = d.createEl('input', { attr: { type: 'text', inputmode: g.buch.roemisch ? 'text' : 'numeric', 'aria-label': 'Anfangsseite', placeholder: einheit === '%' ? 'ab %' : `ab ${einheit || 'S.'}` } });
      titel.value = z.titel;
      von.value = z.von;
      titel.addEventListener('input', () => { z.titel = titel.value; });
      von.addEventListener('input', () => { z.von = von.value; });
      const b = d.createEl('button', { cls: 'lf-symbol' });
      const zeige = () => {
        d.classList.toggle('lf-weg', z.weg);
        titel.disabled = von.disabled = z.weg;
        b.setAttribute('aria-label', z.weg ? 'Doch behalten' : 'Kapitel löschen');
        setIcon(b, z.weg ? 'undo-2' : 'trash-2');
      };
      b.addEventListener('click', () => { z.weg = !z.weg; zeige(); });
      zeige();
      return titel;
    };
    let teil = '';
    for (const a of g.buch.abschnitte) {
      if (a.teil !== teil) {
        teil = a.teil;
        if (teil && !teile.has(teil)) {
          const alt = teil;
          teile.set(alt, alt);
          const i = liste.createEl('input', { cls: 'lf-edit-teil', attr: { type: 'text', 'aria-label': 'Überschrift' } });
          i.value = alt;
          i.addEventListener('input', () => { teile.set(alt, i.value); });
        }
      }
      zeile({ id: a.id, titel: a.titel, von: a.seiten ? k.zahlText(a.seiten.von) : '', weg: false });
    }
    const inhalt = () => JSON.stringify([w, themen, werkart, doiZeile.wert(), quelle.stand().w, [...teile], fund, kapitel.filter((z) => z.id || z.titel || z.von)]);
    const vorher = inhalt();
    this.geaendert = () => inhalt() !== vorher;
    const unten = new Setting(el.createDiv({ cls: 'lf-fuss' }));
    unten.addButton((b) => b.setButtonText('Kapitel hinzufügen').onClick(() => zeile({ id: null, titel: '', von: '', weg: false }).focus()));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(async () => {
      if (laeuft) return;
      const name = dateiname(w.titel);
      if (!name) return void new Notice('Bitte einen Titel angeben.');
      const zahl = (s: string) => { const n = k.liesZahl(s); return !s.trim() ? null : n > 9999 || (einheit && n < 0) ? NaN : n; };
      const seiten = zahl(w.seiten);
      if (Number.isNaN(seiten) || (seiten && seiten < 0)) return void new Notice('Die Seitenzahl passt nicht.');
      // Leer gelassene neue Zeilen einfach übergehen.
      const edits = kapitel.filter((z) => z.id || z.titel.trim()).map((z) => ({ id: z.id, titel: z.titel.trim(), von: zahl(z.von), weg: z.weg }));
      const falsch = edits.find((z) => !z.weg && (!z.titel || Number.isNaN(z.von)));
      if (falsch) return void new Notice(falsch.titel ? `Die Anfangsseite von „${falsch.titel}“ passt nicht.` : 'Ein Kapitel hat keinen Titel.');
      if ([...teile.values()].some((x) => !x.trim())) return void new Notice('Eine Überschrift ist leer.');
      const ordner = g.datei.path.slice(0, g.datei.path.lastIndexOf('/') + 1);
      const pfad = `${ordner}${name}.md`;
      if (pfad !== g.datei.path && this.app.vault.getAbstractFileByPath(pfad)) return void new Notice(`Es gibt schon eine Notiz „${name}“.`);
      const angaben = quelle.werte();
      const neueSpanne = werkart && !einheit && (werkart !== g.quelle.werkart || angaben.seitenspanne !== g.quelle.seitenspanne) ? liesSpanne(angaben.seitenspanne) : null;
      laeuft = true;
      try {
        const geaendert = new Map([...teile].filter(([a, b]) => a !== b.trim()).map(([a, b]) => [a, b.trim()]));
        let ids = new Map<string, string>();
        await this.plugin.aendere(g.datei, (t) => {
          const r = k.bearbeiteKapitel(t, edits, geaendert);
          ids = r.ids;
          return neueSpanne ? k.setzeSpanne(r.text, neueSpanne) : r.text;
        });
        const { uhr } = plugin.daten;
        if (uhr?.pfad === g.datei.path && ids.has(uhr.abschnitt)) uhr.abschnitt = ids.get(uhr.abschnitt)!;
        await plugin.sichere();
        const bild = fund && werkart !== 'Aufsatz' ? await plugin.holeBild(fund.nummer, fund.cover, g.datei.path) : undefined;
        await this.app.fileManager.processFrontMatter(g.datei, (f) => {
          // Ein eigenes „titel“, das nie gegolten hat, bleibt stehen.
          const titel = titelfeld(w.titel), alt = text(f.titel);
          if (titel) f.titel = titel; else if (alt && buchtitel(g.datei.basename, alt) !== g.datei.basename) delete f.titel;
          // Nur Geändertes schreiben: Was das Plugin nicht lesen kann, bleibt so stehen.
          const setze = (art: string, alt: string, neu: string) => {
            if (neu === alt.trim()) return;
            if (!neu) delete f[art]; else f[art] = Array.isArray(f[art]) ? neu.split(';').map((x) => x.trim()).filter(Boolean) : neu;
          };
          setze('autor', g.autor, w.autor.trim());
          const letzte = neueSpanne ? (neueSpanne.bis > 0 ? neueSpanne.bis : null) : seiten;
          if (einheit !== '%' && letzte !== g.buch.gesamt) {
            if (letzte) f[einheit ? 'nummern' : 'seiten'] = letzte; else delete f[einheit ? 'nummern' : 'seiten'];
          }
          if (themen.join('\n') !== g.themen.join('\n')) { if (themen.length) f.themen = themen; else delete f.themen; }
          setze('werkart', g.quelle.werkart, werkart);
          setze('doi', g.quelle.doi, doi.liesDoi(doiZeile.wert()) ?? doiZeile.wert().trim());
          // Ein eigenes „herausgeber“ in einem Buch hat der Dialog nie gezeigt, also löscht er es auch nicht.
          for (const [art, , arten] of VERLAGSFELDER) if (arten.includes(g.quelle.werkart) || arten.includes(werkart)) setze(art, g.quelle[art] ?? '', angaben[art] ?? '');
          if (fund && werkart !== 'Aufsatz') f.isbn = fund.nummer;
          if (bild) f.titelbild = bild;
        });
        if (fund && !werkart && !bild) new Notice('Kein Titelbild gefunden.');
        // Obsidian zieht dabei Links auf das Buch nach.
        if (pfad !== g.datei.path) await this.app.fileManager.renameFile(g.datei, pfad);
        this.geaendert = () => false;
        this.close();
        plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

class KapitelErgaenzen extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(app: App, plugin: Lesefortschritt, g: Geladen) { super(app); this.plugin = plugin; this.g = g; }

  override onOpen() {
    this.titleEl.setText('Kapitel ergänzen');
    const { path } = this.g.datei;
    const alt = this.app.loadLocalStorage(ENTWURF_KAPITEL) as { pfad: string; text: string } | null;
    let eingabe = alt?.pfad === path ? alt.text : '', roh = '', laeuft = false;
    const el = this.contentEl;
    if (eingabe) entwurfZeile(el, () => { merker.verwirf(); el.empty(); this.onOpen(); });
    const zeige = inhaltsfeld(this.plugin, el, (v) => { eingabe = v; merker.sichere(); }, () => k.ergaenzeKapitel(roh, eingabe), () => this.g.buch.einheit, () => this.g.buch.gesamt, eingabe);
    // Der Entwurf eines anderen Buchs bleibt stehen, bis hier etwas eingegeben wird.
    const merker = entwurf(this.app, el, ENTWURF_KAPITEL, () => (eingabe.trim() ? { pfad: path, text: eingabe } : alt && alt.pfad !== path ? alt : null));
    void this.app.vault.cachedRead(this.g.datei).then((t) => { roh = t.replace(/\r\n/g, '\n'); if (eingabe) zeige(); }).catch(meldung);
    new Setting(el).addButton((b) => b.setButtonText('Speichern').setCta().onClick(async () => {
      const inhalt = k.liesInhalt(eingabe, this.g.buch.einheit, this.g.buch.gesamt);
      if (laeuft || (!inhalt.zeilen.length && !inhalt.ende)) return;
      laeuft = true;
      try {
        if (inhalt.zeilen.length) await this.plugin.aendere(this.g.datei, (t) => k.ergaenzeKapitel(t, eingabe));
        if (inhalt.ende && this.g.buch.einheit !== '%') await this.app.fileManager.processFrontMatter(this.g.datei, (f) => { f[this.g.buch.einheit ? 'nummern' : 'seiten'] = inhalt.ende; });
        merker.verwirf();
        this.close();
        this.plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

class Einstellungen extends PluginSettingTab {
  private plugin: Lesefortschritt;
  constructor(app: App, plugin: Lesefortschritt) { super(app, plugin); this.plugin = plugin; }

  /** Ab Obsidian 1.13, damit die Suche in den Einstellungen sie findet. Ältere Versionen rufen display() auf. */
  override getSettingDefinitions() { return this.zeilen(); }

  override display() {
    this.containerEl.empty();
    for (const z of this.zeilen()) z.render(new Setting(this.containerEl));
  }

  private zeilen() {
    const { plugin } = this;
    const zeile = (name: string, desc: string, feld: (s: Setting) => unknown) => ({ name, desc, render: (s: Setting) => { feld(s.setName(name).setDesc(desc)); } });
    const ordner = (name: string, art: 'buchordner' | 'notizordner') => zeile(name, 'Gilt für neue Notizen. Leer heißt Hauptebene. Vorhandene darfst du frei verschieben und umbenennen.',
      (s) => s.addText((t) => t.setValue(plugin.daten[art]).onChange((v) => { plugin.daten[art] = v.trim(); void plugin.sichere().catch(meldung); })));
    return [
      ordner('Ordner für Bücher', 'buchordner'),
      ordner('Ordner für Lesenotizen', 'notizordner'),
      zeile('Zitat des Tages', 'Zeigt auf der Startseite jeden Tag ein Zitat aus deinen Lesenotizen.',
        (s) => s.addToggle((t) => t.setValue(plugin.daten.zitat).onChange((v) => plugin.merke({ zitat: v })))),
      zeile('Weiterlesen vom Home-Bildschirm', 'Link kopieren, in der App „Kurzbefehle“ einen Kurzbefehl mit der Aktion „URL öffnen“ anlegen, Link einfügen und „Zum Home-Bildschirm“ wählen. Der Link startet die Lesezeit im zuletzt gelesenen Buch.',
        (s) => s.addButton((b) => b.setButtonText('Link kopieren').onClick(() => void navigator.clipboard
          .writeText(`obsidian://lesefortschritt?vault=${encodeURIComponent(plugin.app.vault.getName())}&aktion=weiterlesen`).then(() => new Notice('Kopiert.')).catch(meldung)))),
      zeile('Heimat-Zeitzone', `Zurzeit ${plugin.daten.heimat}. Lesezeiten aus anderen Zeitzonen bekommen im Leseprotokoll einen Vermerk wie „UTC-05:00“, damit auf Reisen nichts durcheinanderkommt. Nur ändern, wenn das Plugin beim ersten Start unterwegs war.`,
        (s) => s.addButton((b) => b.setButtonText(plugin.daten.heimat === geraetezone() ? 'Passt zum Gerät' : `Auf ${geraetezone()} ändern`).setDisabled(plugin.daten.heimat === geraetezone())
          .onClick(() => void plugin.setzeHeimatzone(geraetezone()).then(() => { b.setButtonText('Passt zum Gerät').setDisabled(true); s.setDesc(`Zurzeit ${plugin.daten.heimat}.`); }).catch(meldung)))),
      zeile('Claude-API-Schlüssel', 'Freiwillig, zum Scannen von Inhaltsverzeichnissen und Zitaten. Erstellen unter platform.claude.com, die Nutzung kostet dort Guthaben. Der Schlüssel bleibt auf diesem Gerät und wird nicht mit dem Vault synchronisiert.',
        (s) => s.addText((t) => {
          t.inputEl.type = 'password';
          t.inputEl.autocomplete = 'off';
          t.setPlaceholder('sk-ant-…').setValue(plugin.schluessel()).onChange((v) => plugin.app.saveLocalStorage(SCHLUESSEL, v.trim() || null));
        })),
    ];
  }
}

class LiestDuNoch extends Modal {
  private plugin: Lesefortschritt;
  private uhr: Uhr;
  private zu: () => void;
  constructor(app: App, plugin: Lesefortschritt, uhr: Uhr, zu: () => void) { super(app); this.plugin = plugin; this.uhr = uhr; this.zu = zu; }

  override onOpen() {
    this.titleEl.setText('Liest du noch?');
    this.contentEl.createEl('p', { text: `Deine Lesezeit läuft seit ${k.dauer(k.gelaufen(this.uhr, Date.now()) / 60000)}: ${this.uhr.abschnitt}` });
    const antwort = (tut: () => Promise<void>) => () => { this.close(); void tut().catch(meldung); };
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText('Nein, beenden').onClick(antwort(() => this.plugin.beende())))
      .addButton((b) => b.setButtonText('Ja, weiter').setCta().onClick(antwort(() => this.plugin.bestaetige())));
  }
  override onClose() { this.contentEl.empty(); this.zu(); }
}
