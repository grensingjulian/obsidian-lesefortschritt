// Dialog zum Schreiben einer Lesenotiz, mit Bildern und Zitat aus dem Foto.
import { Modal, Notice, debounce } from 'obsidian';
import { begriffe, knopf, meldung, Zeile } from './bausteine.ts';
import { alsJpeg, fotoknopf, FotoLesen } from './foto.ts';
import * as k from './kern.ts';
import type Lesefortschritt from './main.ts';
import type { Geladen } from './typen.ts';
import * as n from './notizen.ts';
import { mitSeite } from './quelle.ts';
import { nachOriginal } from './mobil.ts';
import * as scan from './scan.ts';
import { tr } from './sprache.ts';

const HINWEISE: Record<n.Art, string> = {
  Gedanke: 'Was fällt dir auf?', Zitat: 'Wortlaut abtippen oder einfügen', Frage: 'Was ist dir unklar?', These: 'Was behauptet der Autor hier?',
  Definition: 'Erste Zeile: der Begriff\nDarunter: die Erklärung',
};

export class NotizSchreiben extends Modal {
  private plugin: Lesefortschritt;
  private g: Geladen;
  private start: { art?: n.Art; foto?: boolean };
  /** Angehängt, aber noch nicht gespeichert. Für den Entwurf sind Bilder zu groß. */
  private bilder: string[] = [];
  private gewarnt = false;
  private offen = false;
  /** `foto` öffnet gleich die Bildauswahl. */
  constructor(plugin: Lesefortschritt, g: Geladen, start: { art?: n.Art; foto?: boolean } = {}) { super(plugin.app); this.plugin = plugin; this.g = g; this.start = start; }

  /** Auch ein Tipp neben den Dialog kommt hier an: Bilder nicht wortlos verwerfen. */
  override close() {
    if (this.bilder.length && !this.gewarnt) {
      this.gewarnt = true;
      new Notice(this.bilder.length === 1 ? tr('Das Bild ist noch nicht gespeichert. Noch einmal schließen verwirft es.') : tr('Die Bilder sind noch nicht gespeichert. Noch einmal schließen verwirft sie.'), 6000);
      window.setTimeout(() => { this.gewarnt = false; }, 6000);
      return;
    }
    super.close();
  }

  override onOpen() {
    const { g, plugin, contentEl: el } = this;
    const { uhr } = plugin.daten;
    const entwurf = n.entwurfVon(plugin.daten, g.datei.path);
    const { einheit, roemisch, ausgabe } = g.buch;
    this.titleEl.setText(tr('Lesenotiz'));
    let art: n.Art = entwurf?.art ?? this.start.art ?? 'Gedanke', laeuft = false;
    const start = (uhr?.pfad === g.datei.path ? uhr.seite : null) ?? k.lesezeichen(g.buch);
    let seite = entwurf ? entwurf.seite ?? '' : start ? k.zahlText(start) : '', bibel = entwurf?.bibel ?? '';
    let stichworte: string[] = entwurf?.stichworte ?? [];
    const { bilder } = this;

    const reihe = el.createDiv({ cls: 'lf-arten', attr: { role: 'group', 'aria-label': tr('Art') } });
    const knoepfe = n.ARTEN.map((a) => knopf(reihe, tr(a), () => { art = a; merke(); zeige(); feld.focus(); }));
    const kapitel = () => k.abschnittZuSeite(g.buch, k.liesZahl(seite))?.titel ?? '';
    let seitenfeld!: HTMLInputElement;
    new Zeile(el).setName(k.WORT[einheit].eins.replace(/^./, (x) => x.toUpperCase())).addText((t) => {
      seitenfeld = t.inputEl;
      if (!roemisch && !/^[ivxlcd]+$/i.test(seite)) { t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric'; }
      t.setPlaceholder(tr('optional')).setValue(seite).onChange((v) => { seite = v.trim(); if (mobilfeld) mobilfeld.value = ''; merke(); zeige(); });
    });
    // Zitiert wird nach dem Original, vor Augen hat man vielleicht die andere Ausgabe.
    let mobilfeld: HTMLInputElement | null = null;
    if (ausgabe) {
      new Zeile(el).setName(tr`Seite (${ausgabe.name})`).addText((t) => {
        mobilfeld = t.inputEl;
        t.inputEl.type = 'number'; t.inputEl.inputMode = 'numeric';
        t.setPlaceholder(tr('rechnet um')).onChange((v) => {
          const n = Number(v);
          if (!(Number.isInteger(n) && n > 0)) return;
          const o = nachOriginal(ausgabe, n);
          if (o < 0) seitenfeld.type = 'text';
          seitenfeld.value = seite = k.zahlText(o);
          merke();
          zeige();
        });
      });
      el.createDiv({ cls: 'lf-leise', text: tr('Umgerechnet kann die Seite leicht danebenliegen. Prüf sie im Original, bevor du daraus zitierst.') });
    }
    const ort = el.createDiv({ cls: 'lf-leise' });
    const feld = el.createEl('textarea', { cls: 'lf-gliederung', attr: { rows: '6', 'aria-label': tr('Notiz') } });
    // Entwurf sichern: iOS kann Obsidian mitten im Schreiben beenden, und ein Tipp daneben schließt den Dialog.
    if (entwurf) feld.value = entwurf.text;
    const sichere = debounce(() => { if (this.offen) { this.offen = false; void plugin.sichere().catch(meldung); } }, 500);
    const merke = () => {
      n.merkeEntwurf(plugin.daten, g.datei.path, { text: feld.value, art, seite, bibel, stichworte });
      this.offen = true;
      sichere();
    };
    feld.addEventListener('input', merke);
    const zeige = () => {
      knoepfe.forEach((b, i) => b.setAttribute('aria-pressed', String(n.ARTEN[i] === art)));
      ort.setText(k.kapitelwort(kapitel()));
      feld.placeholder = tr(HINWEISE[art]);
    };
    zeige();
    /** „Seite 123“ am Ende einer Abschrift gehört ins Seitenfeld. Zählt das Buch Prozent oder Nummern, bleibt die Zeile stehen. */
    const uebernimm = (roh: string) => {
      const a = scan.liesAbschrift(roh);
      if (!a.seite || einheit) return roh.trim();
      // In einem Zahlenfeld verschwände „IX“.
      if (k.liesZahl(a.seite) < 0) seitenfeld.type = 'text';
      seitenfeld.value = seite = a.seite;
      return a.text;
    };
    // Die Antwort aus der Claude-App wird eingefügt. Selbst Getipptes und andere Notizen bleiben, wie sie sind.
    feld.addEventListener('paste', (ev) => {
      const roh = ev.clipboardData?.getData('text/plain') ?? '';
      if (art !== 'Zitat' || einheit || !scan.liesAbschrift(roh).seite) return;
      ev.preventDefault();
      feld.setRangeText(uebernimm(roh), feld.selectionStart, feld.selectionEnd, 'end');
      merke();
      zeige();
    });

    const fotos = el.createDiv({ cls: 'lf-fotos' });
    knopf(fotos, tr('Zitat aus Foto'), () => { if (!feld.value.trim()) { art = 'Zitat'; zeige(); } new FotoLesen(plugin.app, plugin.schluessel(), {
      titel: tr('Zitat aus Foto'), hoechstens: 4, dauer: tr('Liest das Foto. Das dauert ein paar Sekunden.'),
      aufnahme: tr('Fotografiere die Seite aufrecht und bei gutem Licht. Ist eine Stelle angestrichen, wird nur sie abgeschrieben, sonst die ganze Seite.'),
      kopf: (x) => x.createEl('p', { cls: 'lf-leise', text: tr('Am iPhone meist auch kostenlos: lange ins Notizfeld tippen und „Text scannen“ wählen, je nach iOS-Version unter „Autom. ausfüllen“.') }),
      auftrag: scan.abschrift,
      schritte: [tr('In der Claude-App einfügen, das Foto der Seite anhängen und senden.'), tr('Die Antwort kopieren und ins Notizfeld einfügen.')],
      lies: (schluessel, b, abbruch) => scan.schreibAb(schluessel, b, abbruch),
      fertig: (text) => {
        art = 'Zitat';
        feld.value = [feld.value.trim(), uebernimm(text)].filter(Boolean).join('\n');
        merke();
        zeige();
      },
    }).open(); });
    const anhaengen = fotoknopf(fotos, tr('Bild anhängen'), tr('Bilder'), async (dateien) => {
      try { for (const d of dateien) bilder.push(await alsJpeg(d)); } catch (e) { meldung(e); }
      zeigeBilder();
    });
    const liste = el.createDiv({ cls: 'lf-bilder' });
    const zeigeBilder = () => {
      liste.empty();
      bilder.forEach((b, i) => {
        const x = liste.createEl('button', { attr: { 'aria-label': tr`Bild ${i + 1} entfernen` } });
        x.createEl('img', { attr: { src: `data:image/jpeg;base64,${b}`, alt: '' } });
        x.createSpan({ text: '✕' });
        x.addEventListener('click', () => { bilder.splice(i, 1); zeigeBilder(); });
      });
    };

    // In einem Biologiebuch wäre das Feld nur im Weg.
    const biblisch = !g.themen.length || g.themen.some((x) => /theolog|bibel|relig|dogmati|exege|predigt/i.test(x)) || g.notizen.some((e) => e.bibel.length);
    let bibelfeld: HTMLInputElement | null = null;
    if (biblisch) new Zeile(el).setName(tr('Bibelstelle')).addText((t) => { bibelfeld = t.inputEl; t.setPlaceholder(tr('Röm 3,28')).setValue(bibel).onChange((v) => { bibel = v; merke(); }); });
    // Auf die häufigsten beschränken, sonst schieben die Vorschläge den Knopf aus dem Bild.
    begriffe(el, tr('Stichworte'), tr('Gnade, Freier Wille'), plugin.stichworte.slice(0, 8), stichworte, (v) => { if (v.join() !== stichworte.join()) { stichworte = v; merke(); } });

    const speichern = async (weiter: boolean) => {
      if (laeuft) return;
      const text = feld.value;
      if (!text.trim() && !bilder.length) return void new Notice(tr('Die Notiz ist leer.'));
      const stelle = seite ? k.liesZahl(seite) : null;
      if (Number.isNaN(stelle) || (einheit && stelle && stelle < 0)) return void new Notice(tr('Die Seite passt nicht.'));
      laeuft = true;
      try {
        await plugin.speichereNotiz(g.datei, { seite: stelle, art, kapitel: kapitel(), text, einheit, stichworte, bibel, datum: k.lokal(new Date()).datum, quelle: mitSeite(g.quelle, stelle ? k.ortText(stelle, einheit) : '') }, bilder);
        n.merkeEntwurf(plugin.daten, g.datei.path, null);
        this.offen = false;
        bilder.length = 0;
        await plugin.sichere();
        if (!weiter) return this.close();
        feld.value = '';
        // Die Bibelstelle gehört zur gespeicherten Notiz, Seite und Stichworte passen oft weiter.
        bibel = '';
        if (bibelfeld) bibelfeld.value = '';
        zeigeBilder();
        zeige();
        feld.focus();
        new Notice(tr('Gespeichert.'));
      } catch (e) { meldung(e); } finally { laeuft = false; }
    };
    new Zeile(el.createDiv({ cls: 'lf-fuss' }))
      .addButton((b) => b.setButtonText(tr('Speichern und nächste')).onClick(() => void speichern(true)))
      .addButton((b) => b.setButtonText(tr('Speichern')).setCta().onClick(() => void speichern(false)));
    if (this.start.foto) anhaengen.click(); else feld.focus();
  }
  override onClose() {
    if (this.offen) { this.offen = false; void this.plugin.sichere().catch(meldung); }
    this.contentEl.empty();
  }
}
