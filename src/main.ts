import { ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, debounce, normalizePath, requestUrl, setIcon, type App, type WorkspaceLeaf } from 'obsidian';
import * as k from './kern.ts';
import * as isbn from './isbn.ts';
import * as scan from './scan.ts';
import * as n from './notizen.ts';
import { abschnittKarte, ablesung, auswahl, balken, begriffe, kacheln, knopf, komma, linkziel, loeschknopf, meldung, prozent, rang, saeulen, symbol, text } from './bausteine.ts';
import { jahresAnsicht, planAnsicht, notizAnsicht, zeigeBilder, standKarte, zielKarte } from './ansichten.ts';
import type { Ziel } from './rueckblick.ts';
import { markenName } from './lernen.ts';
import { FotoLesen } from './foto.ts';
import { NotizSchreiben } from './notizdialog.ts';
import { VERLAGSFELDER, type Quelle, type Verlagsangaben } from './quelle.ts';
import { Weitergeben } from './weitergeben.ts';
import { Vergleichen } from './doppelt.ts';
import { PLANDATEI, parsePlan, uebernimm, vereinePlaene, type Planung } from './leseplan.ts';
import { ergaenzeSitzungen, fehlende, gleicheIsbn, zwillinge } from './zwilling.ts';

const ANSICHT = 'lesefortschritt';
const ALLE = '';
const STATISTIK = '#statistik'; // kein gültiger Pfad einer Notiz
const PLANEN = '#lernen';
const NOTIZEN = '#notizen';
const JAHR = '#jahr';
const ANSICHTEN: [string, string][] = [[STATISTIK, 'Statistik'], [PLANEN, 'Planen'], [NOTIZEN, 'Notizen'], [JAHR, 'Jahresrückblick']];
export interface Uhr extends k.Lauf { pfad: string; abschnitt: string; seite: number | null }
export interface Daten { uhr: Uhr | null; buch: string; mass: k.Mass; menge: 'minuten' | 'seiten'; verlauf: 'tage' | 'monate'; zeitraum: '7' | '30' | '365' | 'alles'; ordnung: 'zuletzt' | 'titel' | 'fortschritt'; buchordner: string; notizordner: string; entwurf: { pfad: string; text: string } | null; tiefe: scan.Tiefe; thema: string; stand: '' | k.Stand; lehrstueck: string;
  /** Pfade von Büchern, die trotz Ähnlichkeit verschieden sind */
  verschieden: [string, string][];
  /** Nur noch zum Übernehmen aus Versionen vor 0.11, sonst leer. Steht jetzt in der Notiz „Leseplan“. */
  pruefungen: Planung['termine']; ziele: Ziel[] }
export interface Geladen { datei: TFile; buch: k.Buch; werte: k.Wert[]; autor: string; isbn: string; quelle: Quelle; themen: string[]; bild: string | null; format: k.Format; stand: k.Stand; standVonHand: boolean; fertig: string; bewertung: number; fazit: string; notiz: TFile | null; notizen: n.Eintrag[] }


/** Liegt im Speicher des Geräts statt in data.json, damit der Schlüssel nicht mitsynchronisiert wird. */
const SCHLUESSEL = 'lesefortschritt-claude-schluessel';

export default class Lesefortschritt extends Plugin {
  daten: Daten = { uhr: null, buch: ALLE, mass: 'proSeite', menge: 'minuten', verlauf: 'tage', zeitraum: 'alles', ordnung: 'zuletzt', buchordner: 'Bücher', notizordner: 'Lesenotizen', entwurf: null, tiefe: 'alles', thema: '', stand: '', lehrstueck: '', verschieden: [], pruefungen: [], ziele: [] };
  /** Termine und Leseziele aus der Notiz „Leseplan“ */
  planung: Planung = { termine: [], ziele: [] };
  private neuerPlan = '';
  /** Zuletzt geladene Bücher */
  geladen: Geladen[] = [];
  /** Suche in „Notizen“ und Jahr des Rückblicks gelten nur bis zum Neustart. */
  filter: n.Filter = { suche: '', art: '', stichwort: '', bibel: '' };
  jahr = '';
  private fragt = false;
  private frageAb = 0;
  /** Pfade der zuletzt gezeichneten Bücher und Lesenotizen */
  private eigene = new Set<string>();
  /** Alle vergebenen Themen, alphabetisch */
  themen: string[] = [];
  /** Stichworte aller Lesenotizen, häufigste zuerst */
  stichworte: string[] = [];

  async onload() {
    this.daten = { ...this.daten, ...(await this.loadData()) };
    this.registerView(ANSICHT, (blatt) => new Ansicht(blatt, this));
    this.addRibbonIcon('book-open-check', 'Lesefortschritt öffnen', () => void this.oeffne());
    this.addCommand({ id: 'oeffnen', name: 'Übersicht öffnen', callback: () => void this.oeffne() });
    this.addCommand({ id: 'neues-buch', name: 'Neues Buch anlegen', callback: () => new NeuesBuch(this.app, this).open() });
    this.addCommand({ id: 'notiz', name: 'Lesenotiz schreiben', callback: () => void this.schreibeNotiz().catch(meldung) });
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
      const { uhr } = this.daten;
      if (uhr?.pfad === alt) uhr.pfad = datei.path;
      if (this.daten.buch === alt) this.daten.buch = datei.path;
      if (this.daten.verschieden.some((x) => x.includes(alt))) this.daten.verschieden = this.daten.verschieden.map(([a, b]) => [a === alt ? datei.path : a, b === alt ? datei.path : b]);
      if (!this.eigene.has(alt) && !(datei instanceof TFile && this.betrifft(datei))) return;
      void this.sichere();
      neu();
    }));
  }

  async onExternalSettingsChange() {
    this.daten = { ...this.daten, ...(await this.loadData()) };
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

  private async ladePlan() {
    const texte = await Promise.all(this.plannotizen().map((d) => this.app.vault.cachedRead(d)));
    this.planung = vereinePlaene([...texte.map(parsePlan), { termine: this.daten.pruefungen, ziele: this.daten.ziele }]);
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
    if (this.daten.uhr?.pfad === weg.datei.path) this.daten.uhr.pfad = g.datei.path;
    if (this.daten.buch === weg.datei.path) this.daten.buch = g.datei.path;
    await this.sichere();
    this.zeichne();
    const andere = g.notiz && weg.notiz && g.notiz.path !== weg.notiz.path ? ` Die Lesenotizen der anderen stehen weiter in „${weg.notiz.path}“.` : '';
    return `${dazu === 1 ? '1 Lesezeit' : `${dazu} Lesezeiten`} übernommen. „${weg.datei.path}“ zählt nicht mehr mit.${andere}`;
  }

  /** Pfad im Ordner, der bei Bedarf angelegt wird; leer heißt Hauptebene des Vaults. */
  async imOrdner(ordner: string, name: string) {
    const o = ordner.trim() ? normalizePath(ordner) : '';
    if (!o || o === '/') return name;
    if (!this.app.vault.getAbstractFileByPath(o)) await this.app.vault.createFolder(o);
    return `${o}/${name}`;
  }

  sichere() { return this.saveData(this.daten); }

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

  async ladeBuecher(): Promise<Geladen[]> {
    const dateien = this.app.vault.getMarkdownFiles()
      .filter((d) => this.app.metadataCache.getFileCache(d)?.frontmatter?.['lesebuch'] === true)
      .sort((a, b) => a.basename.localeCompare(b.basename, 'de'));
    const buecher = await Promise.all(dateien.map(async (datei) => {
      const buch = k.parseBuch(await this.app.vault.cachedRead(datei));
      const f = this.app.metadataCache.getFileCache(datei)?.frontmatter ?? {};
      const pfad = linkziel(f['titelbild']);
      const bild = pfad ? this.app.metadataCache.getFirstLinkpathDest(pfad, datei.path) : null;
      const notiz = this.notizVon(datei);
      const werte = k.werte(buch);
      const { stand, vonHand, fertig } = k.lesestand(text(f['lesestatus']), text(f['fertig']), buch.sitzungen, k.fortschritt(werte));
      const bewertung = Math.round(Number(f['bewertung']) || 0);
      return {
        stand, standVonHand: vonHand, fertig, bewertung: bewertung >= 1 && bewertung <= 5 ? bewertung : 0, fazit: text(f['fazit']),
        format: (buch.einheit ? text(f['format']) || 'Randnummern' : 'Buch') as k.Format,
        notiz, notizen: notiz ? n.parseNotizen(await this.app.vault.cachedRead(notiz)) : [],
        datei, buch, werte, autor: text(f['autor']), isbn: text(f['isbn']),
        quelle: { titel: datei.basename, autor: text(f['autor']), isbn: text(f['isbn']), auflage: text(f['auflage']), ort: text(f['ort']), verlag: text(f['verlag']), jahr: text(f['jahr']) }, themen: k.liesThemen(f['themen']),
        bild: bild ? this.app.vault.getResourcePath(bild) : null,
      };
    }));
    k.gleicheSchreibweise(buecher.map((b) => b.themen)).forEach((themen, i) => { buecher[i]!.themen = themen; });
    this.themen = [...new Set(buecher.flatMap((b) => b.themen))].sort((a, b) => a.localeCompare(b, 'de'));
    this.stichworte = n.alleStichworte(buecher.flatMap((b) => b.notizen)).map((x) => x.name.replace(/_/g, ' '));
    this.eigene = new Set([...buecher.flatMap((b) => (b.notiz ? [b.datei.path, b.notiz.path] : [b.datei.path])), ...this.plannotizen().map((d) => d.path)]);
    await this.ladePlan();
    this.geladen = buecher;
    return buecher;
  }

  merke(teil: Partial<Daten>) {
    Object.assign(this.daten, teil);
    void this.sichere().catch(meldung);
    this.zeichne();
  }

  /** '' heißt: Der Status ergibt sich wieder von selbst. */
  async setzeStand(datei: TFile, stand: '' | k.Stand) {
    await this.app.fileManager.processFrontMatter(datei, (f) => {
      if (stand) f.lesestatus = stand; else delete f.lesestatus;
      if (stand === 'Fertig') f.fertig ??= k.lokal(new Date()).datum; else delete f.fertig;
    });
  }

  async status(datei: TFile, id: string, status: k.Status) {
    await this.aendere(datei, (t) => k.setzeStatus(t, id, status));
  }

  /** Es zählt nur die Verknüpfung im Buch: So darf die Notiz umbenannt und verschoben werden. */
  notizVon(buch: TFile): TFile | null {
    const ziel = linkziel(this.app.metadataCache.getFileCache(buch)?.frontmatter?.['lesenotizen']);
    const datei = ziel ? this.app.metadataCache.getFirstLinkpathDest(ziel, buch.path) : null;
    return datei;
  }

  /** `bilder` sind JPEGs in Base64. */
  async speichereNotiz(buch: TFile, eintrag: n.NeuerEintrag, bilder: string[] = []) {
    let datei = this.notizVon(buch);
    if (!datei) {
      const pfad = await this.imOrdner(this.daten.notizordner, `${buch.basename} – Lesenotizen.md`);
      const da = this.app.vault.getAbstractFileByPath(pfad);
      datei = da instanceof TFile ? da : await this.app.vault.create(pfad, n.neueNotizdatei(buch.path.replace(/\.md$/, ''), buch.basename));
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

  /** Für das Buch, das gerade gelesen wird, sonst für das zuletzt gewählte. */
  async schreibeNotiz() {
    const pfad = this.daten.uhr?.pfad ?? this.daten.buch;
    const g = (await this.ladeBuecher()).find((b) => b.datei.path === pfad);
    if (!g) { new Notice('Bitte zuerst ein Buch auswählen.'); return; }
    new NotizSchreiben(this, g).open();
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
    this.daten.uhr = { pfad: datei.path, abschnitt, start: Date.now(), seite };
    await this.sichere();
    this.zeichne();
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
    else { new Notice('Die Buchnotiz wurde nicht gefunden.'); await this.oeffne(); }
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
  private gezeigt: string | null = null;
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
    await this.zeichne();
  }

  private tick() {
    const { uhr } = this.plugin.daten;
    if (!uhr || !this.uhrText) return;
    const s = Math.floor(k.gelaufen(uhr, Date.now()) / 1000);
    const z = (n: number) => String(n).padStart(2, '0');
    this.uhrText.setText(`${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`);
  }

  async zeichne() {
    const lauf = ++this.lauf;
    const buecher = await this.plugin.ladeBuecher();
    if (lauf !== this.lauf) return; // inzwischen neuer gezeichnet
    const el = this.contentEl;
    // Nach einem Wechsel der Ansicht oben beginnen, sonst die Stelle halten.
    const oben = this.gezeigt === this.plugin.daten.buch ? el.scrollTop : 0;
    this.gezeigt = this.plugin.daten.buch;
    const offen = !!el.querySelector('details[open]');
    el.empty();
    el.addClass('lf');
    this.uhrText = null;
    const { daten } = this.plugin;
    const gewaehlt = buecher.find((b) => b.datei.path === daten.buch) ?? null;

    const ansicht = ANSICHTEN.find(([x]) => x === daten.buch)?.[0] ?? ALLE;

    const kopf = el.createDiv({ cls: 'lf-kopf' });
    auswahl(kopf, 'Buch', [[ALLE, 'Alle Bücher'], ...ANSICHTEN, ...buecher.map((b): [string, string] => [b.datei.path, b.datei.basename])],
      gewaehlt?.datei.path ?? ansicht, (v) => this.merke({ buch: v }));
    if (gewaehlt) knopf(kopf, 'Notiz öffnen', () => void this.app.workspace.getLeaf('tab').openFile(gewaehlt.datei));
    if (gewaehlt) knopf(kopf, 'Bearbeiten', () => new Bearbeiten(this.app, this.plugin, gewaehlt).open());
    if (gewaehlt) knopf(kopf, 'Weitergeben', () => new Weitergeben(this.plugin, gewaehlt.datei.basename, [{ g: gewaehlt, notizen: gewaehlt.notizen }]).open());
    if (!gewaehlt && ansicht === ALLE && buecher.length) for (const [id, name] of ANSICHTEN.slice(0, 3)) knopf(kopf, name, () => this.merke({ buch: id }));
    knopf(kopf, 'Neues Buch', () => new NeuesBuch(this.app, this.plugin).open());

    this.uhr(el, buecher);
    const paar = this.plugin.doppelte().find((x) => !gewaehlt || x.includes(gewaehlt));
    if (paar) {
      const [a, b] = paar;
      const karte = abschnittKarte(el, 'Doppeltes Buch?', (rechts) => knopf(rechts, 'Vergleichen', () => new Vergleichen(this.plugin, paar).open()));
      karte.createDiv({ cls: 'lf-leise', text: a.datei.basename === b.datei.basename ? `„${a.datei.basename}“ liegt vermutlich zweimal im Vault.` : `„${a.datei.basename}“ und „${b.datei.basename}“ sind vermutlich dasselbe Buch.` });
    }
    if (!buecher.length) {
      el.createEl('p', { text: 'Noch kein Buch. Lege eines an oder setze in einer Notiz die Eigenschaft „lesebuch“ auf wahr.' });
      return;
    }
    if (!gewaehlt && (ansicht === PLANEN || ansicht === JAHR)) {
      (ansicht === PLANEN ? planAnsicht : jahresAnsicht)(el, this.plugin, buecher);
      el.scrollTop = oben;
      this.tick();
      return;
    }
    // Ein Filter auf ein Thema, das es nicht mehr gibt, gilt nicht.
    const ohne = buecher.some((b) => !b.themen.length);
    const thema = this.plugin.themen.includes(daten.thema) || (daten.thema === k.OHNE_THEMA && ohne && this.plugin.themen.length) ? daten.thema : '';
    const passende = thema ? buecher.filter((b) => (thema === k.OHNE_THEMA ? !b.themen.length : b.themen.includes(thema))) : buecher;
    if (!gewaehlt && this.plugin.themen.length) {
      auswahl(el.createDiv({ cls: 'lf-kopf' }), 'Thema', [['', 'Alle Themen'], ...this.plugin.themen.map((x): [string, string] => [x, x]), ...(ohne ? [[k.OHNE_THEMA, 'Ohne Thema'] as [string, string]] : [])],
        thema, (v) => this.merke({ thema: v }));
    }
    const auswahlBuecher = gewaehlt ? [gewaehlt] : passende;
    const sitzungen = auswahlBuecher.flatMap((b) => b.buch.sitzungen);
    if (!gewaehlt && (ansicht === ALLE || ansicht === NOTIZEN)) {
      if (ansicht === NOTIZEN) notizAnsicht(el, this.plugin, passende);
      else {
        // Im Katalog nur, wenn es Ziele gibt; setzen kann man sie in der Statistik.
        if (this.plugin.planung.ziele.length) zielKarte(el, this.plugin, buecher);
        this.katalog(el, passende);
        if (passende.length) this.literatur(el, passende);
      }
      el.scrollTop = oben;
      this.tick();
      return;
    }
    this.kacheln(el, gewaehlt, sitzungen, auswahlBuecher);
    if (!gewaehlt) {
      zielKarte(el, this.plugin, buecher);
      knopf(el.createDiv({ cls: 'lf-kopf' }), 'Jahresrückblick', () => this.merke({ buch: JAHR }));
      this.jeThema(el, buecher);
      this.jeBuch(el, passende);
    }
    if (gewaehlt) {
      this.weiter(el, gewaehlt);
      this.buch(el, gewaehlt);
    }
    this.verlauf(el, sitzungen, !!gewaehlt?.buch.einheit);
    this.raster(el, sitzungen);
    this.protokoll(el, auswahlBuecher, offen);
    this.tick();
    el.scrollTop = oben;
  }

  private merke(teil: Partial<Daten>) { this.plugin.merke(teil); }

  private uhr(el: HTMLElement, buecher: Geladen[]) {
    const { uhr } = this.plugin.daten;
    if (!uhr) return;
    const box = el.createDiv({ cls: 'lf-uhr' });
    const text = box.createDiv({ cls: 'lf-uhr-text' });
    this.uhrText = text.createDiv({ cls: 'lf-uhr-zeit' });
    text.createDiv({ cls: 'lf-leise', text: `${uhr.pause ? 'Pausiert · ' : ''}${uhr.abschnitt}` });
    box.classList.toggle('lf-pausiert', !!uhr.pause);
    const b = buecher.find((x) => x.datei.path === uhr.pfad);
    if (b) {
      knopf(box, 'Notiz', () => new NotizSchreiben(this.plugin, b).open());
      knopf(box, uhr.pause ? 'Weiter' : 'Pause', () => void this.plugin.pause().catch(meldung));
      knopf(box, 'Beenden', () => void this.plugin.beende().catch(meldung), true);
    } else {
      box.createDiv({ cls: 'lf-leise', text: 'Buchnotiz nicht gefunden' });
      knopf(box, 'Verwerfen', () => void this.plugin.stoppe());
    }
  }

  private kacheln(el: HTMLElement, g: Geladen | null, sitzungen: k.Sitzung[], buecher: Geladen[]) {
    const heute = k.lokal(new Date()).datum;
    const woche = k.letzteTage(heute, 7);
    const min = k.minutenJeTag(sitzungen), seiten = k.seitenJeTag(sitzungen);
    const mitSeiten = sitzungen.filter((s) => s.seiten && !s.seiten.einheit);
    const n = mitSeiten.reduce((a, s) => a + k.seitenzahl(s.seiten), 0);
    const kachel = kacheln(el);
    if (g) kachel('Fortschritt', prozent(k.fortschritt(g.werte)));
    else kachel('Bücher fertig', `${buecher.filter((b) => b.stand === 'Fertig').length} von ${buecher.length}`);
    kachel('Lesezeit gesamt', k.dauer(sitzungen.reduce((a, s) => a + s.minuten, 0)));
    // E-Books, Hörbücher und Dokumente mit Randnummern haben keine Seiten, die man zählen könnte.
    if (!g?.buch.einheit) kachel('Gelesene Seiten', n.toLocaleString('de-AT'));
    kachel('Heute', k.dauer(min.get(heute) ?? 0));
    kachel('Letzte 7 Tage', k.dauer(k.summe(min, woche)));
    if (!g?.buch.einheit) kachel('Seiten in 7 Tagen', String(k.summe(seiten, woche)));
    if (!g?.buch.einheit) kachel('Tempo', n ? `${komma(mitSeiten.reduce((a, s) => a + s.minuten, 0) / n)} min/Seite` : '–');
  }

  private weiter(el: HTMLElement, g: Geladen) {
    const w = k.weiterlesen(g.buch);
    if (!w) return;
    const box = el.createDiv({ cls: 'lf-karte lf-weiter' });
    const text = box.createDiv({ cls: 'lf-uhr-text' });
    text.createDiv({ cls: 'lf-weiter-titel', text: `${w.neu ? 'Anfangen mit' : 'Weiterlesen ab'} ${k.ort(w.seite, g.buch.einheit)}` });
    text.createDiv({ cls: 'lf-leise', text: w.abschnitt.id });
    symbol(box, 'plus', 'Weiterlesen nachtragen', () => new Eintrag(this.app, this.plugin, g, w.abschnitt.id, null, w.seite).open());
    if (!this.plugin.daten.uhr) knopf(box, 'Lesen', () => void this.plugin.starte(g.datei, w.abschnitt.id, w.seite).catch(meldung), true);
  }

  /** Rangliste nach Lesezeit im gewählten Zeitraum, Antippen führt weiter. */
  private rangliste(el: HTMLElement, titel: string, eintraege: { name: string; sitzungen: k.Sitzung[]; tut: () => void }[]) {
    const { zeitraum } = this.plugin.daten;
    const karte = abschnittKarte(el, titel, (rechts) =>
      auswahl(rechts, 'Zeitraum', [['alles', 'Gesamt'], ['365', 'Letzte 365 Tage'], ['30', 'Letzte 30 Tage'], ['7', 'Letzte 7 Tage']], zeitraum,
        (v) => this.merke({ zeitraum: v as Daten['zeitraum'] })));
    const ab = zeitraum === 'alles' ? '' : k.letzteTage(k.lokal(new Date()).datum, Number(zeitraum))[0]!;
    const zeiten = eintraege.map((e) => {
      let minuten = 0;
      for (const [tag, m] of k.minutenJeTag(e.sitzungen)) if (tag >= ab) minuten += m;
      return { ...e, minuten };
    }).filter((x) => x.minuten).sort((x, y) => y.minuten - x.minuten);
    if (!zeiten.length) karte.createDiv({ cls: 'lf-leise', text: 'In diesem Zeitraum ist keine Lesezeit erfasst.' });
    rang(karte, zeiten);
    return karte;
  }

  private jeBuch(el: HTMLElement, buecher: Geladen[]) {
    this.rangliste(el, 'Lesezeit je Buch', buecher.map((b) => ({ name: b.datei.basename, sitzungen: b.buch.sitzungen, tut: () => this.merke({ buch: b.datei.path }) })));
  }

  /** Zeigt immer alle Themen, damit der Vergleich auch bei gesetztem Filter bleibt. */
  private jeThema(el: HTMLElement, buecher: Geladen[]) {
    if (!this.plugin.themen.length) {
      abschnittKarte(el, 'Lesezeit je Thema').createDiv({ cls: 'lf-leise', text: 'Noch keine Themen vergeben. Öffne ein Buch, tippe auf „Bearbeiten“ und wähle zum Beispiel Theologie oder Biografie.' });
      return;
    }
    const themen = [...k.jeThema(buecher.map((b) => ({ themen: b.themen, sitzungen: b.buch.sitzungen })))]
      .map(([id, sitzungen]) => ({ id, name: id === k.OHNE_THEMA ? 'Ohne Thema' : id, sitzungen }));
    const karte = this.rangliste(el, 'Lesezeit je Thema', themen.map((x) => ({ ...x, tut: () => {
      this.contentEl.scrollTop = 0; // Filter und gefilterte Zahlen stehen oben
      this.merke({ thema: x.id });
    } })));
    if (buecher.some((b) => b.themen.length > 1)) karte.createDiv({ cls: 'lf-leise', text: 'Bücher mit mehreren Themen zählen bei jedem davon.' });

    const monate = k.letzteMonate(k.lokal(new Date()).datum, 12);
    const zeilen = themen.map((x) => ({ ...x, je: k.jeMonat(k.minutenJeTag(x.sitzungen)) }))
      .map((x) => ({ ...x, summe: k.summe(x.je, monate) })).filter((x) => x.summe).sort((x, y) => y.summe - x.summe);
    if (!zeilen.length) return;
    const max = Math.max(...zeilen.flatMap((x) => monate.map((m) => x.je.get(m) ?? 0)));
    const verlauf = abschnittKarte(el, 'Themen im Verlauf');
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
    const anzeige = ablesung(verlauf, 'Lesezeit je Monat. Tippe auf ein Feld für den genauen Wert.');
    for (const [f, text] of felder) anzeige(f, text);
  }

  /** Quellenangaben und Lesezeiten aller gezeigten Bücher. */
  private literatur(el: HTMLElement, buecher: Geladen[]) {
    knopf(el.createDiv({ cls: 'lf-kopf' }), 'Quellen und Lesezeiten', () => new Weitergeben(this.plugin, 'Meine Bücher', buecher.map((g) => ({ g, notizen: [] }))).open());
  }

  private katalog(el: HTMLElement, buecher: Geladen[]) {
    const { uhr, ordnung } = this.plugin.daten;
    const karte = abschnittKarte(el, `Meine Bücher (${buecher.length})`, (rechts) =>
      auswahl(rechts, 'Reihenfolge', [['zuletzt', 'Zuletzt gelesen'], ['titel', 'Titel'], ['fortschritt', 'Fortschritt']], ordnung,
        (v) => this.merke({ ordnung: v as Daten['ordnung'] })));
    const { stand: nur } = this.plugin.daten;
    auswahl(karte.querySelector<HTMLElement>('.lf-karte-kopf')!, 'Lesestatus', [['', 'Jeder Status'], ...k.STAENDE.map((x): [string, string] => [x, `${x} (${buecher.filter((b) => b.stand === x).length})`])],
      nur, (v) => this.merke({ stand: v as Daten['stand'] }));
    const eintraege = buecher.filter((b) => !nur || b.stand === nur).map((b) => ({
      b, wert: k.fortschritt(b.werte), weiter: k.weiterlesen(b.buch),
      zuletzt: b.buch.sitzungen.reduce((m, s) => (s.datum + s.zeit > m ? s.datum + s.zeit : m), ''),
    }));
    // ladeBuecher liefert nach Titel; sort ist stabil, Gleichstände bleiben also alphabetisch.
    if (ordnung === 'zuletzt') eintraege.sort((x, y) => y.zuletzt.localeCompare(x.zuletzt));
    if (ordnung === 'fortschritt') eintraege.sort((x, y) => y.wert - x.wert);

    if (!eintraege.length) karte.createDiv({ cls: 'lf-leise', text: 'Kein Buch mit diesem Status.' });
    const netz = karte.createDiv({ cls: 'lf-katalog' });
    for (const { b, wert, weiter } of eintraege) {
      const feld = netz.createDiv({ cls: 'lf-buch' });
      const oeffne = feld.createEl('button', { cls: 'lf-buch-oeffnen', attr: { 'aria-label': `${b.datei.basename}, ${prozent(wert)} gelesen` } });
      const bild = oeffne.createDiv({ cls: 'lf-bild' });
      if (b.bild) bild.createEl('img', { attr: { src: b.bild, alt: '', loading: 'lazy' } });
      else bild.createDiv({ cls: 'lf-bild-ersatz', text: b.datei.basename });
      bild.createDiv({ cls: 'lf-prozent', text: prozent(wert) });
      balken(oeffne, wert);
      oeffne.createDiv({ cls: 'lf-buch-name', text: b.datei.basename });
      if (b.autor) oeffne.createDiv({ cls: 'lf-leise lf-buch-autor', text: b.autor });
      if (b.themen.length) oeffne.createDiv({ cls: 'lf-leise', text: b.themen.join(', ') });
      const stand = [b.stand === 'Lese ich' ? '' : b.stand, b.bewertung ? '★'.repeat(b.bewertung) : ''].filter(Boolean).join(' · ');
      if (stand) oeffne.createDiv({ cls: 'lf-leise', text: stand });
      oeffne.addEventListener('click', () => this.merke({ buch: b.datei.path }));
      if (uhr?.pfad === b.datei.path) feld.createDiv({ cls: 'lf-leise lf-laeuft', text: 'Lesezeit läuft' });
      else if (weiter && !uhr && b.stand !== 'Fertig' && b.stand !== 'Abgebrochen') {
        knopf(feld, weiter.neu ? 'Anfangen' : `Weiterlesen ab ${k.ort(weiter.seite, b.buch.einheit).replace(' ', '\u00a0')}`,
          () => void this.plugin.starte(b.datei, weiter.abschnitt.id, weiter.seite).catch(meldung), true);
      }
    }
  }

  private buch(el: HTMLElement, g: Geladen) {
    const { mass } = this.plugin.daten;
    const je = `min/${k.WORT[g.buch.einheit].eins}`;
    const werte = g.werte.map((w) => ({ w, v: k.intensitaet(w, mass) }));
    const karte = k.seitenkarte(g.buch);
    // Pro Seite gilt dieselbe Farbskala wie in der Karte, sonst hieße dasselbe Rot zweierlei.
    const max = mass === 'proSeite' && karte ? karte.max : Math.max(0, ...werte.map((x) => x.v ?? 0));
    const wertText = (w: k.Wert, v: number | null) =>
      !w.minuten ? 'noch nicht gelesen'
        : v === null ? `${k.dauer(w.minuten)}, keine Seitenangabe`
          : mass === 'proSeite' ? `${komma(v)} ${je}, ${k.dauer(w.minuten)}` : k.dauer(w.minuten);

    if (!g.werte.length) {
      abschnittKarte(el, 'Kapitel').createEl('p', { text: 'Die Notiz enthält noch keine Kapitel.' });
      knopf(el, 'Kapitel eintragen', () => new KapitelErgaenzen(this.app, this.plugin, g).open(), true);
      return;
    }
    if (karte) this.seitenkarte(el, g, karte);
    standKarte(el, this.plugin, g);
    this.notizen(el, g);

    const liste = abschnittKarte(el, 'Kapitel', (rechts) => {
      knopf(rechts, 'Ergänzen', () => new KapitelErgaenzen(this.app, this.plugin, g).open());
      auswahl(rechts, 'Maß', [['proSeite', `Minuten pro ${k.WORT[g.buch.einheit].eins}`], ['gesamt', 'Minuten gesamt']], mass,
        (v) => this.merke({ mass: v as k.Mass }));
    });
    if (g.buch.endeOffen) liste.createEl('p', { cls: 'lf-hinweis', text: 'Die Seitenzahl des Buchs fehlt, darum ist das Ende des letzten Kapitels unklar. Unter „Ergänzen“ kannst du z. B. „Ende 710“ eintragen.' });
    let teil: string | null = null;
    for (const { w, v } of werte) {
      const a = w.abschnitt;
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
      st.addEventListener('click', () => void this.plugin.status(g.datei, a.id, k.naechsterStatus(a.status)).catch(meldung));
      zeile.createDiv({ cls: `lf-marke lf-stufe-${k.stufe(v, max)}` });
      const mitte = zeile.createDiv({ cls: 'lf-mitte' });
      mitte.createDiv({ text: a.titel });
      mitte.createDiv({
        cls: 'lf-leise',
        text: [a.seiten ? k.seitenText(a.seiten) : '', k.STATUS[a.status] + ((a.status === '/' || a.status === ' ') && w.anteil ? ` (${prozent(w.anteil)})` : ''),
          w.minuten ? wertText(w, v) : '', w.zuletzt ? `zuletzt ${k.datumKurz(w.zuletzt)}` : '', ...a.marken.map(markenName)].filter(Boolean).join(' · '),
      });
      symbol(zeile, 'plus', `Lesezeit für ${a.titel} nachtragen`, () => new Eintrag(this.app, this.plugin, g, a.id, null, k.weiterIn(g.buch, a)).open());
      symbol(zeile, 'play', `Lesezeit für ${a.titel} starten`, () => void this.plugin.starte(g.datei, a.id, k.weiterIn(g.buch, a)).catch(meldung));
    }
  }

  private seitenkarte(el: HTMLElement, g: Geladen, s: k.Seitenkarte) {
    const { buch } = g;
    const { eins } = k.WORT[buch.einheit];
    const je = `min/${eins}`;
    const karte = abschnittKarte(el, `Intensität je ${eins}`);
    const anzahl = s.minuten.length;
    const ort = (platz: number) => `${(platz / anzahl) * 100}%`;
    const laeufe = k.laeufe(s.minuten);
    const mitSeite = g.notizen.filter((e) => e.seite && k.kartenplatz(s, e.seite) >= 0);
    if (mitSeite.length) {
      const reihe = karte.createDiv({ cls: 'lf-notizmarken' });
      for (const seite of new Set(mitSeite.map((e) => e.seite!))) reihe.createDiv({ cls: 'lf-notizmarke' }).style.left = ort(k.kartenplatz(s, seite) + 0.5);
    }
    const flaeche = karte.createDiv({ cls: 'lf-karte-flaeche' });
    for (const l of laeufe) {
      if (!l.wert) continue;
      const d = flaeche.createDiv({ cls: `lf-lauf lf-stufe-${k.stufe(l.wert, s.max)}` });
      d.style.left = ort(l.ab);
      d.style.width = `${(l.laenge / anzahl) * 100}%`;
    }
    const marken = karte.createDiv({ cls: 'lf-marken lf-leise' });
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
    const spitzeText = von === bis || von < 0 !== bis < 0 ? k.ort(von, buch.einheit) : k.seitenText(k.bereich(von, bis, buch.einheit));
    const name = (seite: number) => k.abschnittZuSeite(buch, seite)?.titel ?? 'kein Abschnitt';
    const zeile = karte.createDiv({
      cls: 'lf-ablesung',
      text: spitze.wert ? `Am intensivsten: ${spitzeText}, ${name(von)}, ${komma(spitze.wert)} ${je}` : 'Noch keine Lesezeit erfasst',
    });
    let platz = spitze.wert ? spitze.ab : 0;
    const zeige = (neu: number) => {
      platz = Math.min(anzahl - 1, Math.max(0, neu));
      const seite = k.kartenseite(s, platz), m = s.minuten[platz]!;
      const notizen = mitSeite.filter((e) => e.seite === seite).length;
      const text = `${k.ort(seite, buch.einheit)}, ${name(seite)}: ${m ? `${komma(m)} min` : 'nicht gelesen'}${notizen ? `, ${notizen} ${notizen === 1 ? 'Notiz' : 'Notizen'}` : ''}`;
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

    const legende = karte.createDiv({ cls: 'lf-legende lf-leise' });
    legende.createSpan({ text: 'nicht gelesen' });
    for (let i = 0; i <= 4; i++) legende.createSpan({ cls: `lf-feld lf-stufe-${i}` });
    legende.createSpan({ text: s.max ? `ab ${komma(s.max * 0.75)} ${je}` : 'am intensivsten' });
    if (mitSeite.length) karte.createDiv({ cls: 'lf-leise', text: '▾ Lesenotiz auf dieser Seite' });
    if (s.geschaetzt) karte.createDiv({ cls: 'lf-leise', text: `${s.geschaetzt === 1 ? '1 Sitzung ohne Seitenangabe ist' : `${s.geschaetzt} Sitzungen ohne Seitenangabe sind`} gleichmäßig auf das Kapitel verteilt.` });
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
    for (const e of [...offene, ...g.notizen.filter((x) => !x.offen)].slice(0, 8)) {
      const z = karte.createEl('button', { cls: 'lf-notiz' });
      z.createDiv({ cls: 'lf-leise', text: [e.seite ? k.ort(e.seite, g.buch.einheit) : 'Ohne Seite', e.offen ? 'offene Frage' : e.art].join(' · ') });
      if (e.text) z.createDiv({ cls: 'lf-notiz-text', text: e.text });
      zeigeBilder(z, this.plugin, notiz, e.bilder);
      z.addEventListener('click', () => zu(e.zeile));
    }
    knopf(karte, g.notizen.length > 8 ? `Alle ${g.notizen.length} in der Notiz lesen` : 'Notiz öffnen', () => zu(0));
  }

  private verlauf(el: HTMLElement, sitzungen: k.Sitzung[], nurZeit: boolean) {
    const { verlauf } = this.plugin.daten;
    const menge = nurZeit ? 'minuten' : this.plugin.daten.menge;
    const heute = k.lokal(new Date()).datum;
    const jeTag = menge === 'minuten' ? k.minutenJeTag(sitzungen) : k.seitenJeTag(sitzungen);
    const tage = verlauf === 'tage';
    const spalten = tage ? k.letzteTage(heute, 30) : k.letzteMonate(heute, 12);
    const daten = tage ? jeTag : k.jeMonat(jeTag);
    const name = (s: string) => (tage ? k.datumKurz(s) : `${Number(s.slice(5))}/${s.slice(0, 4)}`);
    const text = (n: number) => (menge === 'minuten' ? k.dauer(n) : `${n} ${n === 1 ? 'Seite' : 'Seiten'}`);
    const karte = abschnittKarte(el, 'Wie viel ich lese', (rechts) => {
      if (!nurZeit) auswahl(rechts, 'Menge', [['minuten', 'Zeit'], ['seiten', 'Seiten']], menge, (v) => this.merke({ menge: v as Daten['menge'] }));
      auswahl(rechts, 'Verlauf', [['tage', '30 Tage'], ['monate', '12 Monate']], verlauf, (v) => this.merke({ verlauf: v as Daten['verlauf'] }));
    });
    const gelesen = spalten.filter((t) => daten.get(t)).length;
    saeulen(karte, spalten.map((t) => ({ name: name(t), wert: daten.get(t) ?? 0 })), [name(spalten[0]!), name(spalten[Math.floor((spalten.length - 1) / 2)]!), tage ? 'heute' : 'jetzt'], text,
      `${tage ? '30 Tage' : '12 Monate'}: ${text(k.summe(daten, spalten))}${tage ? `, gelesen an ${gelesen} ${gelesen === 1 ? 'Tag' : 'Tagen'}` : ''}`);
  }

  private raster(el: HTMLElement, sitzungen: k.Sitzung[]) {
    const r = k.wochenraster(sitzungen);
    const max = Math.max(...r.flat());
    const karte = abschnittKarte(el, 'Wann ich lese');
    const netz = karte.createDiv({ cls: 'lf-raster' });
    netz.createDiv();
    for (let b = 0; b < 8; b++) netz.createDiv({ cls: 'lf-leise', text: `${b * 3} h` });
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
    const anzeige = ablesung(karte, beste.text);
    for (const [f, t] of felder) anzeige(f, t);
  }

  private protokoll(el: HTMLElement, buecher: Geladen[], offen: boolean) {
    const alle = buecher.flatMap((b) => b.buch.sitzungen.map((s) => ({ s, b })))
      .sort((x, y) => (y.s.datum + y.s.zeit).localeCompare(x.s.datum + x.s.zeit));
    const fremd = alle.filter(({ s, b }) => !k.verteile(b.buch, s).size).length;
    const kaputt = buecher.reduce((n, b) => n + b.buch.fehlerhaft.length, 0);
    if (fremd) el.createEl('p', { cls: 'lf-hinweis', text: `${fremd} Sitzungen gehören zu keinem Abschnitt (umbenannt?). Sie zählen in der Lesezeit, aber nicht in der Intensität.` });
    if (kaputt) el.createEl('p', { cls: 'lf-hinweis', text: `${kaputt} Zeilen im Leseprotokoll sind nicht lesbar und zählen nicht mit.` });
    const d = el.createEl('details', { cls: 'lf-karte' });
    d.open = offen;
    d.createEl('summary', { text: `Leseprotokoll (${alle.length})` });
    const t = d.createDiv({ cls: 'lf-tabelle' }).createEl('table');
    const kopf = t.createEl('tr');
    for (const s of ['', 'Wann', 'Dauer', 'Seiten', 'Abschnitt']) kopf.createEl('th', { text: s });
    for (const { s, b } of alle.slice(0, 200)) {
      const auf = [...k.verteile(b.buch, s).keys()];
      const wo = auf.length > 1 ? auf.map((id) => b.buch.abschnitte.find((a) => a.id === id)!.titel).join(' + ') : auf[0] ?? s.abschnitt;
      const z = t.createEl('tr');
      symbol(z.createEl('td'), 'pencil', `Lesezeit vom ${k.datumKurz(s.datum)} ${s.zeit} ändern`, () => new Eintrag(this.app, this.plugin, b, s.abschnitt, null, null, s).open());
      for (const text of [`${k.datumKurz(s.datum)}${s.datum.slice(0, 4)} ${s.zeit}`, k.dauer(s.minuten), k.seitenText(s.seiten), wo]) z.createEl('td', { text });
    }
    d.createEl('p', { cls: 'lf-leise', text: `${alle.length > 200 ? 'Die letzten 200 Einträge. ' : ''}Mit dem Stift änderst oder löschst du einen Eintrag.` });
  }
}

const dateiname = (titel: string) => titel.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim().slice(0, 120).trim();

// ---------- Buchdienste ----------

async function hole(url: string) {
  // requestUrl statt fetch: Die Dienste erlauben keine Anfragen aus fremden Webseiten (CORS).
  const antwort = await Promise.race([
    requestUrl({ url, throw: false }),
    new Promise<never>((_, nein) => window.setTimeout(() => nein(new Error('Zeitüberschreitung')), 15000)),
  ]);
  if (antwort.status !== 200) throw new Error(`Antwort ${antwort.status}`);
  return antwort;
}

async function sucheIsbn(nummer: string): Promise<isbn.BuchInfo> {
  const { dnb, openLibrary } = isbn.adressen(nummer);
  const [a, b] = await Promise.allSettled([
    hole(dnb).then((r) => isbn.liesDnb(r.text)),
    hole(openLibrary).then((r) => isbn.liesOpenLibrary(r.json, nummer)),
  ]);
  const info = isbn.vereine(nummer, a.status === 'fulfilled' ? a.value : null, b.status === 'fulfilled' ? b.value : null);
  if (info) return info;
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('Die Buchdienste sind nicht erreichbar. Besteht eine Internetverbindung?');
  if (a.status === 'rejected' || b.status === 'rejected') throw new Error('Nicht gefunden, aber ein Buchdienst war nicht erreichbar. Versuch es später noch einmal.');
  throw new Error('Zu dieser ISBN wurde nichts gefunden. Du kannst das Buch händisch anlegen.');
}

function isbnFeld(el: HTMLElement, gefunden: (nummer: string, info: isbn.BuchInfo) => void, wert = '') {
  let eingabe = wert, laeuft = false;
  new Setting(el).setName('ISBN').addText((t) => {
    t.inputEl.autocomplete = 'off';
    t.inputEl.style.minWidth = '0';
    t.setPlaceholder('978-3-…').setValue(wert).onChange((v) => { eingabe = v; });
  }).addButton((b) => b.setButtonText('Suchen').onClick(async () => {
    if (laeuft) return;
    const nummer = isbn.isbn13(eingabe);
    if (!nummer) return void new Notice('Diese ISBN stimmt nicht. Bitte noch einmal prüfen.');
    laeuft = true;
    b.setButtonText('Sucht …');
    try { gefunden(nummer, await sucheIsbn(nummer)); } catch (e) { meldung(e); }
    laeuft = false;
    b.setButtonText('Suchen');
  }));
}

/** Eingeklappte Felder für die Quellenangabe. */
function quellenfelder(el: HTMLElement, start: Verlagsangaben) {
  const w = { ...start };
  const box = el.createEl('details', { cls: 'lf-quellenfelder' });
  box.createEl('summary', { text: 'Quellenangabe' });
  const felder = VERLAGSFELDER.map(([art, name]) => {
    let feld!: HTMLInputElement;
    new Setting(box).setName(name).addText((t) => { feld = t.inputEl; t.setValue(w[art]).onChange((v) => { w[art] = v; }); });
    return { art, feld };
  });
  return {
    /** Leere Angaben überschreiben nichts. */
    setze: (info: Verlagsangaben) => { for (const { art, feld } of felder) if (info[art]) feld.value = w[art] = info[art]; },
    werte: () => Object.fromEntries(VERLAGSFELDER.map(([art]) => [art, w[art].trim()])) as unknown as Verlagsangaben,
  };
}
const VORSCHLAEGE = ['Theologie', 'Biografie', 'Geschichte', 'Philosophie', 'Roman', 'Sachbuch'];

/** Eingabe wie im gedruckten Inhaltsverzeichnis, darunter was daraus wird. */
function inhaltsfeld(plugin: Lesefortschritt, el: HTMLElement, setze: (v: string) => void, ergebnis: () => string, einheit: () => k.Einheit = () => '') {
  el.createEl('p', { cls: 'lf-leise', text: 'Kapitel (freiwillig): je Zeile Titel und Anfangsseite, wie im Inhaltsverzeichnis. Hauptkapitel genügen, das Ende wird berechnet. Zeilen mit # fassen Kapitel zu Teilen zusammen. Soll das Register nicht mitzählen, schreib als letzte Zeile „Ende 690“. Römische Seiten gehen auch: „Vorwort IX–XVIII“.' });
  const scannen = el.createEl('button', { cls: 'lf-scannen', text: 'Inhaltsverzeichnis scannen' });
  const feld = el.createEl('textarea', {
    cls: 'lf-gliederung', attr: { rows: '7', 'aria-label': 'Kapitel', placeholder: 'Einleitung 9\nGotteslehre 33\nChristologie 121' },
  });
  const vorschau = el.createDiv({ cls: 'lf-vorschau lf-leise' });
  const zeige = () => {
    vorschau.empty();
    if (!feld.value.trim()) return;
    const inhalt = k.liesInhalt(feld.value, einheit());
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
      liste.createDiv({ text: `${a.titel}: ${!a.seiten ? (einheit() ? 'ohne Angabe' : 'ohne Seite') : a === letztes && buch.endeOffen ? `ab ${k.ort(a.seiten.von, einheit())}, Ende unklar` : k.seitenText(a.seiten)}` });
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
    const jetzt = k.lokal(new Date(uhr?.start ?? Date.now()));
    const a = g.buch.abschnitte.find((x) => x.id === this.abschnitt);
    const ms = uhr ? k.gelaufen(uhr, Date.now()) : 0;
    // Unglaubwürdig lange Zeiten nicht vorschlagen, sonst landen sie aus Versehen im Protokoll.
    const fraglich = !!uhr && k.zuLang(uhr, Date.now());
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
    if (fraglich) el.createEl('p', { cls: 'lf-hinweis', text: `Die Uhr lief ${k.dauer(ms / 60000)}. Wie lange hast du wirklich gelesen?` });
    const vorschlag = w.von;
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
    const sitzung = (s: k.Seiten | null): k.Sitzung =>
      ({ datum: w.datum, zeit: w.zeit, minuten: ganz(w.minuten), seiten: s, abschnitt: this.abschnitt });
    const feld = (name: string, typ: string, wert: string, setze: (v: string) => void, hinweis = '') =>
      new Setting(el).setName(name).addText((t) => {
        t.inputEl.type = typ;
        if (typ === 'number') t.inputEl.inputMode = 'numeric';
        t.setPlaceholder(hinweis).setValue(wert).onChange((v) => { setze(v); zeigeVerteilung(); });
      });
    feld('Datum', 'date', w.datum, (v) => { w.datum = v; });
    feld('Beginn', 'time', w.zeit, (v) => { w.zeit = v; });
    feld('Minuten', 'number', w.minuten, (v) => { w.minuten = v; }, fraglich ? 'ungefähr' : '');
    // Für römische Seiten braucht es die Buchstabentastatur.
    const art = roemisch ? 'text' : 'number';
    feld(`Von ${eins}`, art, w.von, (v) => { w.von = v; }, zahl(a?.seiten?.von) || 'optional');
    feld(`Bis ${eins}`, art, w.bis, (v) => { w.bis = v; }, zahl(a?.seiten?.bis) || 'optional');
    const verteilung = el.createDiv({ cls: 'lf-verteilung' });
    const zeigeVerteilung = () => {
      const s = seiten();
      const auf = s && ganz(w.minuten) >= 1 ? [...k.verteile(g.buch, sitzung(s))] : [];
      verteilung.empty();
      if (auf.length < 2) return;
      verteilung.createDiv({ text: `Wird nach ${viele} aufgeteilt:` });
      for (const [id, x] of auf) {
        verteilung.createDiv({ cls: 'lf-leise', text: `${g.buch.abschnitte.find((y) => y.id === id)!.titel}: ${x.seiten} ${x.seiten === 1 ? eins : viele}, ${k.dauer(x.minuten)}` });
      }
    };
    if (a && !alt) new Setting(el).setName('Status').addDropdown((d) => d
      .addOptions({ auto: 'automatisch', '/': k.STATUS['/'], x: k.STATUS.x, '>': k.STATUS['>'] })
      .setValue('auto').onChange((v) => { w.wahl = v === 'auto' ? null : (v as k.Status); }));

    let laeuft = false;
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
      laeuft = true;
      try {
        await this.plugin.aendere(g.datei, (t) => (alt ? k.aendereSitzung(t, alt, sitzung(s)) : k.bucheSitzung(t, sitzung(s), w.wahl)));
        // Wer weiterliest, hat das Buch nicht mehr weggelegt.
        if (uhr && g.standVonHand && (g.stand === 'Pausiert' || g.stand === 'Abgebrochen')) await this.plugin.setzeStand(g.datei, '');
        if (uhr) await this.plugin.stoppe();
        this.close();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    const unten = new Setting(el);
    if (uhr) unten.addButton((b) => b.setButtonText('Verwerfen').onClick(() => { void this.plugin.stoppe(); this.close(); }));
    if (alt) loeschknopf(unten.controlEl, 'Löschen', () => void this.plugin.aendere(g.datei, (t) => k.aendereSitzung(t, alt, null)).then(() => this.close()).catch(meldung));
    unten.addButton((b) => b.setButtonText('Speichern').setCta().onClick(() => void sichern()));
    zeigeVerteilung();
  }
  override onClose() { this.contentEl.empty(); }
}

class NeuesBuch extends Modal {
  private plugin: Lesefortschritt;
  constructor(app: App, plugin: Lesefortschritt) { super(app); this.plugin = plugin; }

  override onOpen() {
    this.titleEl.setText('Neues Buch');
    const w = { titel: '', autor: '', seiten: '', gliederung: '' };
    let fund: { nummer: string; cover: string[] } | null = null;
    let laeuft = false;
    const el = this.contentEl;
    let neuRechnen = () => {};
    const setzer: Partial<Record<keyof typeof w, (v: string) => void>> = {};
    let vorhanden: Geladen[] = [];
    isbnFeld(el, (nummer, info) => {
      fund = { nummer, cover: info.cover };
      vorhanden = this.plugin.geladen.filter((b) => gleicheIsbn(b.isbn, nummer));
      schonDa.setText(vorhanden.length ? `Dieses Buch gibt es schon: „${vorhanden[0]!.datei.basename}“.` : '');
      anlegen.setButtonText(vorhanden.length ? 'Trotzdem anlegen' : 'Anlegen');
      setzer.titel?.(info.titel);
      setzer.autor?.(info.autor);
      setzer.seiten?.(info.seiten ? String(info.seiten) : '');
      quelle.setze(info);
      if (!info.seiten) new Notice('Gefunden, aber ohne Seitenzahl. Bitte selbst eintragen.');
    });
    const schonDa = el.createDiv({ cls: 'lf-hinweis', attr: { role: 'status' } });
    let anlegen!: { setButtonText(text: string): unknown };
    let format: k.Format = 'Buch', seitenFeld: HTMLElement | null = null;
    const einheit = () => k.einheitVon(format);
    const feld = (name: string, art: 'titel' | 'autor') => new Setting(el).setName(name).addText((t) => {
      t.onChange((v) => { w[art] = v; neuRechnen(); });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); neuRechnen(); };
    });
    feld('Titel', 'titel');
    feld('Autor', 'autor');
    new Setting(el).setName('Format').addDropdown((d) => d.addOptions({ Buch: 'Gedrucktes Buch', 'E-Book': 'E-Book (in Prozent)', Hörbuch: 'Hörbuch (in Prozent)', Randnummern: 'Dokument mit Randnummern' }).setValue(format)
      .onChange((v) => { format = v as k.Format; seitenFeld!.hidden = einheit() === '%'; seitenName(einheit() ? 'Letzte Nummer' : 'Seiten'); neuRechnen(); }));
    seitenFeld = el.createDiv();
    const seitenZeile = new Setting(seitenFeld);
    const seitenName = (name: string) => { seitenZeile.setName(name); };
    seitenZeile.setName('Seiten').addText((t) => {
      t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
      t.onChange((v) => { w.seiten = v; neuRechnen(); });
      setzer.seiten = (v) => { w.seiten = v; t.setValue(v); neuRechnen(); };
    });
    let themen: string[] = [];
    begriffe(el, 'Themen', 'Theologie, Biografie', [...this.plugin.themen, ...VORSCHLAEGE], [], (v) => { themen = v; });
    const quelle = quellenfelder(el, { auflage: '', ort: '', verlag: '', jahr: '' });
    const zeige = inhaltsfeld(this.plugin, el, (v) => { w.gliederung = v; }, () => k.neueNotiz(w.gliederung, { seiten: Number(w.seiten) || null, format }), einheit);
    neuRechnen = zeige;
    new Setting(el.createDiv({ cls: 'lf-fuss' })).addButton((b) => (anlegen = b).setButtonText('Anlegen').setCta().onClick(async () => {
      if (laeuft) return;
      const name = dateiname(w.titel);
      if (!name) return void new Notice('Bitte einen Titel angeben.');
      const seiten = einheit() === '%' ? null : k.liesInhalt(w.gliederung, einheit()).ende ?? (w.seiten.trim() ? Number(w.seiten) : null);
      if (seiten !== null && !(Number.isInteger(seiten) && seiten >= 1 && seiten <= 9999)) return void new Notice('Die Seitenzahl passt nicht.');
      const pfad = await this.plugin.imOrdner(this.plugin.daten.buchordner, `${name}.md`);
      if (this.app.vault.getAbstractFileByPath(pfad)) return void new Notice(`Es gibt schon eine Notiz „${name}“. Bitte den Titel ändern.`);
      laeuft = true;
      b.setButtonText('Legt an …');
      try {
        const titelbild = fund ? await this.plugin.holeBild(fund.nummer, fund.cover, pfad) : undefined;
        const datei = await this.app.vault.create(pfad, k.neueNotiz(w.gliederung, { autor: w.autor.trim(), isbn: fund?.nummer, seiten, titelbild, themen, format, ...quelle.werte() }));
        if (fund && !titelbild) new Notice('Kein Titelbild gefunden. Du kannst in der Notiz unter „titelbild“ ein eigenes Bild eintragen.');
        this.plugin.daten.buch = datei.path;
        // Wer bewusst ein zweites anlegt, soll nicht danach gefragt werden.
        for (const x of vorhanden) this.plugin.daten.verschieden.push([x.datei.path, datei.path]);
        await this.plugin.sichere();
        this.close();
        await this.plugin.oeffne();
        this.plugin.zeichne();
      } catch (e) { meldung(e); b.setButtonText(vorhanden.length ? 'Trotzdem anlegen' : 'Anlegen'); } finally { laeuft = false; }
    }));
  }
  override onClose() { this.contentEl.empty(); }
}

/** Titel, Autor, Seitenzahl, Titelbild und Kapitel eines angelegten Buchs ändern. */
class Bearbeiten extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(app: App, plugin: Lesefortschritt, g: Geladen) { super(app); this.plugin = plugin; this.g = g; }

  override onOpen() {
    const { g, plugin } = this;
    this.titleEl.setText('Buch bearbeiten');
    const el = this.contentEl;
    const w = { titel: g.datei.basename, autor: g.autor, seiten: g.buch.gesamt ? String(g.buch.gesamt) : '' };
    let fund: { nummer: string; cover: string[] } | null = null;
    let laeuft = false;
    const setzer: Partial<Record<keyof typeof w, (v: string) => void>> = {};
    const feld = (name: string, art: keyof typeof w) => new Setting(el).setName(name).addText((t) => {
      if (art === 'seiten') { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; }
      t.setValue(w[art]).onChange((v) => { w[art] = v; });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); };
    });
    feld('Titel', 'titel');
    feld('Autor', 'autor');
    const { einheit } = g.buch;
    if (einheit !== '%') feld(einheit ? 'Letzte Nummer' : 'Seiten', 'seiten');
    let themen = g.themen;
    begriffe(el, 'Themen', 'Theologie, Biografie', [...plugin.themen, ...VORSCHLAEGE], g.themen, (v) => { themen = v; });
    isbnFeld(el, (nummer, info) => {
      fund = { nummer, cover: info.cover };
      if (info.autor) setzer.autor?.(info.autor);
      quelle.setze(info);
      if (info.seiten && !einheit) setzer.seiten?.(String(info.seiten));
      new Notice(`Gefunden: ${info.titel}. Mit „Speichern“ übernimmst du ${einheit ? 'Autor, Verlagsangaben und Titelbild' : 'Autor, Seitenzahl, Verlagsangaben und Titelbild'}.`);
    }, g.isbn);
    const quelle = quellenfelder(el, g.quelle);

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
      laeuft = true;
      try {
        const geaendert = new Map([...teile].filter(([a, b]) => a !== b.trim()).map(([a, b]) => [a, b.trim()]));
        let ids = new Map<string, string>();
        await this.plugin.aendere(g.datei, (t) => {
          const r = k.bearbeiteKapitel(t, edits, geaendert);
          ids = r.ids;
          return r.text;
        });
        const { uhr } = plugin.daten;
        if (uhr?.pfad === g.datei.path && ids.has(uhr.abschnitt)) uhr.abschnitt = ids.get(uhr.abschnitt)!;
        await plugin.sichere();
        const bild = fund ? await plugin.holeBild(fund.nummer, fund.cover, g.datei.path) : undefined;
        await this.app.fileManager.processFrontMatter(g.datei, (f) => {
          if (w.autor.trim()) f.autor = w.autor.trim(); else delete f.autor;
          delete f[einheit ? 'nummern' : 'seiten'];
          if (seiten && einheit !== '%') f[einheit ? 'nummern' : 'seiten'] = seiten;
          if (themen.length) f.themen = themen; else delete f.themen;
          for (const [art, v] of Object.entries(quelle.werte())) if (v) f[art] = v; else delete f[art];
          if (fund) f.isbn = fund.nummer;
          if (bild) f.titelbild = bild;
        });
        if (fund && !bild) new Notice('Kein Titelbild gefunden.');
        // Obsidian zieht dabei Links auf das Buch nach.
        if (pfad !== g.datei.path) await this.app.fileManager.renameFile(g.datei, pfad);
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
    let eingabe = '', roh = '', laeuft = false;
    const el = this.contentEl;
    void this.app.vault.cachedRead(this.g.datei).then((t) => { roh = t.replace(/\r\n/g, '\n'); }).catch(meldung);
    inhaltsfeld(this.plugin, el, (v) => { eingabe = v; }, () => k.ergaenzeKapitel(roh, eingabe), () => this.g.buch.einheit);
    new Setting(el).addButton((b) => b.setButtonText('Speichern').setCta().onClick(async () => {
      const inhalt = k.liesInhalt(eingabe, this.g.buch.einheit);
      if (laeuft || (!inhalt.zeilen.length && !inhalt.ende)) return;
      laeuft = true;
      try {
        if (inhalt.zeilen.length) await this.plugin.aendere(this.g.datei, (t) => k.ergaenzeKapitel(t, eingabe));
        if (inhalt.ende && this.g.buch.einheit !== '%') await this.app.fileManager.processFrontMatter(this.g.datei, (f) => { f[this.g.buch.einheit ? 'nummern' : 'seiten'] = inhalt.ende; });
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

  display() {
    const { containerEl: el, plugin } = this;
    el.empty();
    const ordner = (name: string, art: 'buchordner' | 'notizordner') => new Setting(el).setName(name)
      .setDesc('Gilt für neue Notizen. Leer heißt Hauptebene. Vorhandene darfst du frei verschieben und umbenennen.')
      .addText((t) => t.setValue(plugin.daten[art]).onChange((v) => { plugin.daten[art] = v.trim(); void plugin.sichere(); }));
    ordner('Ordner für Bücher', 'buchordner');
    ordner('Ordner für Lesenotizen', 'notizordner');
    new Setting(el).setName('Claude-API-Schlüssel')
      .setDesc('Freiwillig, zum Scannen von Inhaltsverzeichnissen und Zitaten. Erstellen unter platform.claude.com, die Nutzung kostet dort Guthaben. Der Schlüssel bleibt auf diesem Gerät und wird nicht mit dem Vault synchronisiert.')
      .addText((t) => {
        t.inputEl.type = 'password';
        t.inputEl.autocomplete = 'off';
        t.setPlaceholder('sk-ant-…').setValue(plugin.schluessel()).onChange((v) => plugin.app.saveLocalStorage(SCHLUESSEL, v.trim() || null));
      });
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
