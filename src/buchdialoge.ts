// Buch anlegen, bearbeiten, Kapitel ergänzen.
import { Modal, Notice, setIcon, type App } from 'obsidian';
import * as k from './kern.ts';
import { bearbeiteKapitel, ergaenzeKapitel, liesInhalt, neueNotiz, setzeSpanne } from './inhalt.ts';
import * as isbn from './isbn.ts';
import * as doi from './doi.ts';
import type Lesefortschritt from './main.ts';
import { begriffe, knopf, meldung, text, Zeile } from './bausteine.ts';
import { BANDFELDER, buchtitel, dateiname, liesSpanne, nachSuche, OHNE_ANGABEN, titelfeld, VERLAGSFELDER, WERKARTEN, type Werkart } from './quelle.ts';
import { gleicheIsbn } from './zwilling.ts';
import { type Quellenstand, ENTWURF_BUCH, entwurfZeile, isbnFeld, alsBand, doiFeld, AUTOR, VORSCHLAEGE, quellenfelder, inhaltsfeld, entwurf, Verwerfen, ENTWURF_KAPITEL } from './buchfelder.ts';
import type { Geladen } from './typen.ts';
import { tr } from './sprache.ts';

interface Buchentwurf { w: { titel: string; autor: string; seiten: string; gliederung: string }; fund: { nummer: string; cover: string[] } | null; format: k.Format; themen: string[]; quelle: Quellenstand; werkart: Werkart; doi: string; autorGesucht: string }
export class NeuesBuch extends Modal {
  private plugin: Lesefortschritt;
  constructor(app: App, plugin: Lesefortschritt) { super(app); this.plugin = plugin; }

  override onOpen() {
    this.titleEl.setText(tr('Neues Buch oder Aufsatz'));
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
      schonDa.setText(vorhanden.length ? tr`Das gibt es schon: „${vorhanden[0]!.titel}“.` : '');
      anlegen.setButtonText(vorhanden.length ? tr('Trotzdem anlegen') : tr('Anlegen'));
    };
    // Ein Feld für beides, damit der Dialog für ein gewöhnliches Buch nicht länger wird.
    let zeigeWahl!: (v: string) => unknown;
    new Zeile(el).setName(tr('Art')).addDropdown((d) => {
      zeigeWahl = (v) => d.setValue(v);
      d.addOptions({ Buch: tr('Gedrucktes Buch'), 'E-Book': tr('E-Book (in Prozent)'), Hörbuch: tr('Hörbuch (in Prozent)'), Randnummern: tr('Dokument mit Randnummern'), ...Object.fromEntries(WERKARTEN.filter(([x]) => x).map(([x, name]) => [x, tr(name)])) }).setValue(werkart || format)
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
      if (!info.seiten) new Notice(tr('Gefunden, aber ohne Seitenzahl. Bitte selbst eintragen.'));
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
      new Notice(tr`Gefunden: ${info.titel}`);
    }, alt?.doi);
    const schonDa = el.createDiv({ cls: 'lf-hinweis', attr: { role: 'status' } });
    let anlegen!: { setButtonText(text: string): unknown };
    let seitenFeld: HTMLElement | null = null;
    const einheit = () => (werkart ? '' : k.einheitVon(format));
    const feld = (name: string, art: 'titel' | 'autor') => new Zeile(el).setName(name).addText((t) => {
      if (art === 'autor') t.setPlaceholder(tr(AUTOR));
      t.setValue(w[art]).onChange((v) => { w[art] = v; neuRechnen(); });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); neuRechnen(); };
    });
    feld(tr('Titel'), 'titel');
    feld(tr('Autor'), 'autor');
    seitenFeld = el.createDiv();
    const seitenZeile = new Zeile(seitenFeld);
    const seitenName = (name: string) => { seitenZeile.setName(name); };
    seitenZeile.addText((t) => {
      t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
      t.setValue(w.seiten).onChange((v) => { w.seiten = v; neuRechnen(); });
      setzer.seiten = (v) => { w.seiten = v; t.setValue(v); neuRechnen(); };
    });
    let themen = alt?.themen ?? [];
    begriffe(el, tr('Themen'), tr('Theologie, Biografie'), [...this.plugin.themen, ...VORSCHLAEGE.map((x) => tr(x))], themen, (v) => { themen = v; });
    const quelle = quellenfelder(el, OHNE_ANGABEN, { stand: alt?.quelle, geaendert: () => neuRechnen() });
    const spanne = () => (werkart ? liesSpanne(quelle.werte().seitenspanne) : null);
    // Einen Aufsatz liest man meist am Stück, die Abschnitte erscheinen erst auf Wunsch.
    let abschnitte = false;
    const oeffnen = knopf(el, tr('Abschnitte eintragen'), () => { abschnitte = true; zeigeArt(); });
    const kapitel = el.createDiv();
    const letzte = () => (werkart ? Math.max(0, spanne()?.bis ?? 0) : Number(w.seiten)) || null;
    const zeige = inhaltsfeld(this.plugin, kapitel, (v) => { w.gliederung = v; merker.sichere(); }, () => neueNotiz(w.gliederung, { seiten: letzte(), format: werkart ? 'Buch' : format }, spanne()), einheit, letzte, w.gliederung);
    neuRechnen = zeige;
    const zeigeArt = () => {
      isbnZeile.zeige(werkart !== 'Aufsatz');
      doiZeile.zeige(!!werkart);
      seitenFeld!.hidden = !!werkart || einheit() === '%';
      seitenName(einheit() ? tr('Letzte Nummer') : tr('Seiten'));
      kapitel.hidden = !!werkart && !abschnitte && !w.gliederung.trim();
      oeffnen.hidden = !kapitel.hidden;
      quelle.zeige(werkart);
      pruefeVorhanden();
      neuRechnen();
    };
    new Zeile(el.createDiv({ cls: 'lf-fuss' })).addButton((b) => (anlegen = b).setButtonText(tr('Anlegen')).setCta().onClick(async () => {
      if (laeuft) return;
      const name = dateiname(w.titel);
      if (!name) return void new Notice(tr('Bitte einen Titel angeben.'));
      const seiten = einheit() === '%' || werkart ? null : liesInhalt(w.gliederung, einheit()).ende ?? (w.seiten.trim() ? Number(w.seiten) : null);
      if (seiten !== null && !(Number.isInteger(seiten) && seiten >= 1 && seiten <= k.HOECHSTE)) return void new Notice(tr('Die Seitenzahl passt nicht.'));
      laeuft = true;
      b.setButtonText(tr('Legt an …'));
      try {
        const pfad = await this.plugin.imOrdner(this.plugin.daten.buchordner, `${name}.md`);
        if (this.app.vault.getAbstractFileByPath(pfad)) throw new Error(tr`Es gibt schon eine Notiz „${name}“. Bitte den Titel ändern.`);
        const titelbild = fund && werkart !== 'Aufsatz' ? await this.plugin.holeBild(fund.nummer, fund.cover, pfad) : undefined;
        const datei = await this.app.vault.create(pfad, neueNotiz(kapitel.hidden ? '' : w.gliederung, { titel: titelfeld(w.titel), autor: w.autor.trim(), isbn: werkart === 'Aufsatz' ? '' : fund?.nummer, seiten, titelbild, themen,
          format: werkart ? 'Buch' : format, werkart, doi: doi.liesDoi(doiZeile.wert()) ?? doiZeile.wert().trim(), ...quelle.werte() }, spanne()));
        if (fund && !werkart && !titelbild) new Notice(tr('Kein Titelbild gefunden. Du kannst in der Notiz unter „titelbild“ ein eigenes Bild eintragen.'));
        Object.assign(this.plugin, { lesen: false, reiter: 'kapitel' });
        this.plugin.daten.buch = datei.path;
        // Wer bewusst ein zweites anlegt, soll nicht danach gefragt werden.
        for (const x of vorhanden) this.plugin.daten.verschieden.push([x.datei.path, datei.path]);
        await this.plugin.sichere();
        merker.verwirf();
        this.close();
        await this.plugin.oeffne();
        this.plugin.zeichne();
      } catch (e) { meldung(e); b.setButtonText(vorhanden.length ? tr('Trotzdem anlegen') : tr('Anlegen')); } finally { laeuft = false; }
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
export class Bearbeiten extends Modal {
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
    this.titleEl.setText(tr('Buch bearbeiten'));
    const el = this.contentEl;
    el.addClass('lf-dialog');
    let { werkart } = g.quelle;
    const w = { titel: g.titel, autor: g.autor, seiten: g.buch.gesamt ? String(g.buch.gesamt) : '' };
    let fund: { nummer: string; cover: string[] } | null = null;
    let laeuft = false;
    let gesucht = { autor: '', seiten: '' };
    const setzer: Partial<Record<keyof typeof w, (v: string) => void>> = {};
    const feld = (name: string, art: keyof typeof w) => new Zeile(el).setName(name).addText((t) => {
      if (art === 'seiten') { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; }
      if (art === 'autor') t.setPlaceholder(tr(AUTOR));
      t.setValue(w[art]).onChange((v) => { w[art] = v; });
      setzer[art] = (v) => { w[art] = v; t.setValue(v); };
    }).settingEl;
    feld(tr('Titel'), 'titel');
    feld(tr('Autor'), 'autor');
    const { einheit } = g.buch;
    const seitenZeile = einheit === '%' ? null : feld(einheit ? tr('Letzte Nummer') : tr('Seiten'), 'seiten');
    let themen = g.themen;
    begriffe(el, tr('Themen'), tr('Theologie, Biografie'), [...plugin.themen, ...VORSCHLAEGE.map((x) => tr(x))], g.themen, (v) => { themen = v; });
    const isbnZeile = isbnFeld(el, (nummer, info) => {
      fund = { nummer, cover: info.cover };
      if (werkart) { quelle.setze(alsBand(info), BANDFELDER); return; }
      const seiten = info.seiten ? String(info.seiten) : '';
      setzer.autor?.(nachSuche(w.autor, info.autor, gesucht.autor, g.autor));
      quelle.setze(info);
      if (!einheit) setzer.seiten?.(nachSuche(w.seiten, seiten, gesucht.seiten, g.buch.gesamt ? String(g.buch.gesamt) : ''));
      gesucht = { autor: info.autor, seiten };
      new Notice(tr`Gefunden: ${info.titel}. Mit „Speichern“ übernimmst du ${einheit ? tr('Autor, Verlagsangaben und Titelbild') : tr('Autor, Seitenzahl, Verlagsangaben und Titelbild')}.`);
    }, g.isbn);
    let zeigeWahl!: (v: string) => unknown, doiZeile!: ReturnType<typeof doiFeld>;
    const quelle = quellenfelder(el, g.quelle, { oben: (box) => {
      new Zeile(box).setName(tr('Art')).addDropdown((d) => { zeigeWahl = (v) => d.setValue(v); d.addOptions(Object.fromEntries(WERKARTEN.map(([x, name]) => [x, tr(name)]))).setValue(werkart).onChange((v) => { werkart = v as Werkart; zeigeArt(); }); });
      doiZeile = doiFeld(box, (_, info) => {
        ({ werkart } = info);
        zeigeWahl(werkart);
        setzer.autor?.(nachSuche(w.autor, info.autor, gesucht.autor, g.autor));
        quelle.setze(info);
        gesucht = { ...gesucht, autor: info.autor };
        zeigeArt();
        new Notice(tr`Gefunden: ${info.titel}. Mit „Speichern“ übernimmst du die Angaben.`);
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

    el.createEl('h3', { text: tr('Kapitel') });
    el.createEl('p', { cls: 'lf-leise', text: tr('Titel und Anfangsseite. Umbenannte Kapitel behalten ihre Lesezeit.') });
    const liste = el.createDiv();
    const kapitel: { id: string | null; titel: string; von: string; weg: boolean }[] = [];
    const teile = new Map<string, string>();
    const zeile = (z: (typeof kapitel)[number]) => {
      kapitel.push(z);
      const d = liste.createDiv({ cls: 'lf-edit' });
      const titel = d.createEl('input', { attr: { type: 'text', 'aria-label': tr('Kapiteltitel'), placeholder: tr('Titel') } });
      const von = d.createEl('input', { attr: { type: 'text', inputmode: g.buch.roemisch ? 'text' : 'numeric', 'aria-label': tr('Anfangsseite'), placeholder: einheit === '%' ? tr('ab %') : einheit ? tr('ab Nr.') : tr('ab S.') } });
      titel.value = z.titel;
      von.value = z.von;
      titel.addEventListener('input', () => { z.titel = titel.value; });
      von.addEventListener('input', () => { z.von = von.value; });
      const b = d.createEl('button', { cls: 'lf-symbol' });
      const zeige = () => {
        d.classList.toggle('lf-weg', z.weg);
        titel.disabled = von.disabled = z.weg;
        b.setAttribute('aria-label', z.weg ? tr('Doch behalten') : tr('Kapitel löschen'));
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
          const i = liste.createEl('input', { cls: 'lf-edit-teil', attr: { type: 'text', 'aria-label': tr('Überschrift') } });
          i.value = alt;
          i.addEventListener('input', () => { teile.set(alt, i.value); });
        }
      }
      zeile({ id: a.id, titel: a.titel, von: a.seiten ? k.zahlText(a.seiten.von) : '', weg: false });
    }
    const inhalt = () => JSON.stringify([w, themen, werkart, doiZeile.wert(), quelle.stand().w, [...teile], fund, kapitel.filter((z) => z.id || z.titel || z.von)]);
    const vorher = inhalt();
    this.geaendert = () => inhalt() !== vorher;
    const unten = new Zeile(el.createDiv({ cls: 'lf-fuss' }));
    unten.addButton((b) => b.setButtonText(tr('Kapitel hinzufügen')).onClick(() => zeile({ id: null, titel: '', von: '', weg: false }).focus()));
    unten.addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(async () => {
      if (laeuft) return;
      const name = dateiname(w.titel);
      if (!name) return void new Notice(tr('Bitte einen Titel angeben.'));
      const zahl = (s: string) => { const n = k.liesZahl(s); return !s.trim() ? null : n > k.HOECHSTE || (einheit && n < 0) ? NaN : n; };
      const seiten = zahl(w.seiten);
      if (Number.isNaN(seiten) || (seiten && seiten < 0)) return void new Notice(tr('Die Seitenzahl passt nicht.'));
      // Leer gelassene neue Zeilen einfach übergehen.
      const edits = kapitel.filter((z) => z.id || z.titel.trim()).map((z) => ({ id: z.id, titel: z.titel.trim(), von: zahl(z.von), weg: z.weg }));
      const falsch = edits.find((z) => !z.weg && (!z.titel || Number.isNaN(z.von)));
      if (falsch) return void new Notice(falsch.titel ? tr`Die Anfangsseite von „${falsch.titel}“ passt nicht.` : tr('Ein Kapitel hat keinen Titel.'));
      if ([...teile.values()].some((x) => !x.trim())) return void new Notice(tr('Eine Überschrift ist leer.'));
      const ordner = g.datei.path.slice(0, g.datei.path.lastIndexOf('/') + 1);
      const pfad = `${ordner}${name}.md`;
      if (pfad !== g.datei.path && this.app.vault.getAbstractFileByPath(pfad)) return void new Notice(tr`Es gibt schon eine Notiz „${name}“.`);
      const angaben = quelle.werte();
      const neueSpanne = werkart && !einheit && (werkart !== g.quelle.werkart || angaben.seitenspanne !== g.quelle.seitenspanne) ? liesSpanne(angaben.seitenspanne) : null;
      laeuft = true;
      try {
        const geaendert = new Map([...teile].filter(([a, b]) => a !== b.trim()).map(([a, b]) => [a, b.trim()]));
        let ids = new Map<string, string>();
        await this.plugin.aendere(g.datei, (t) => {
          const r = bearbeiteKapitel(t, edits, geaendert);
          ids = r.ids;
          return neueSpanne ? setzeSpanne(r.text, neueSpanne) : r.text;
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
        if (fund && !werkart && !bild) new Notice(tr('Kein Titelbild gefunden.'));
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

export class KapitelErgaenzen extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  constructor(app: App, plugin: Lesefortschritt, g: Geladen) { super(app); this.plugin = plugin; this.g = g; }

  override onOpen() {
    this.titleEl.setText(tr('Kapitel ergänzen'));
    const { path } = this.g.datei;
    const alt = this.app.loadLocalStorage(ENTWURF_KAPITEL) as { pfad: string; text: string } | null;
    let eingabe = alt?.pfad === path ? alt.text : '', roh = '', laeuft = false;
    const el = this.contentEl;
    if (eingabe) entwurfZeile(el, () => { merker.verwirf(); el.empty(); this.onOpen(); });
    const zeige = inhaltsfeld(this.plugin, el, (v) => { eingabe = v; merker.sichere(); }, () => ergaenzeKapitel(roh, eingabe), () => this.g.buch.einheit, () => this.g.buch.gesamt, eingabe);
    // Der Entwurf eines anderen Buchs bleibt stehen, bis hier etwas eingegeben wird.
    const merker = entwurf(this.app, el, ENTWURF_KAPITEL, () => (eingabe.trim() ? { pfad: path, text: eingabe } : alt && alt.pfad !== path ? alt : null));
    void this.app.vault.cachedRead(this.g.datei).then((t) => { roh = t.replace(/\r\n/g, '\n'); if (eingabe) zeige(); }).catch(meldung);
    new Zeile(el).addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(async () => {
      const inhalt = liesInhalt(eingabe, this.g.buch.einheit, this.g.buch.gesamt);
      if (laeuft || (!inhalt.zeilen.length && !inhalt.ende)) return;
      const neues = inhalt.zeilen.length || inhalt.tabelle?.paare.length;
      laeuft = true;
      try {
        if (neues) await this.plugin.aendere(this.g.datei, (t) => ergaenzeKapitel(t, eingabe));
        if (inhalt.ende && this.g.buch.einheit !== '%') await this.app.fileManager.processFrontMatter(this.g.datei, (f) => { f[this.g.buch.einheit ? 'nummern' : 'seiten'] = inhalt.ende; });
        merker.verwirf();
        this.close();
        this.plugin.zeichne();
      } catch (e) { meldung(e); } finally { laeuft = false; }
    }));
  }
  override onClose() { this.contentEl.empty(); }
}
