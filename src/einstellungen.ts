// Einstellungen des Plugins.
import { Notice, PluginSettingTab, Setting, type App } from 'obsidian';
import type Lesefortschritt from './main.ts';
import { meldung } from './bausteine.ts';
import { geraetezone } from './zeit.ts';
import { SCHLUESSEL } from './typen.ts';
import { tr } from './sprache.ts';

export class Einstellungen extends PluginSettingTab {
  private plugin: Lesefortschritt;
  constructor(app: App, plugin: Lesefortschritt) { super(app, plugin); this.plugin = plugin; }

  /** Ab Obsidian 1.13, damit die Suche in den Einstellungen sie findet. Ältere Versionen rufen display() auf. */
  override getSettingDefinitions() { return this.zeilen(); }

  override display() {
    this.containerEl.empty();
    for (const z of this.zeilen()) z.render(new Setting(this.containerEl));
  }

  /** Zeichnet die Einstellungen in der neuen Sprache. */
  private neu() {
    // update() gibt es wie getSettingDefinitions() erst ab Obsidian 1.13.
    if (typeof this.update === 'function') this.update(); else this.display();
  }

  private zeilen() {
    const { plugin } = this;
    const zeile = (name: string, desc: string, feld: (s: Setting) => unknown) => ({ name, desc, render: (s: Setting) => {
      feld(s.setName(name).setDesc(desc));
      s.controlEl.querySelector('input')?.setAttribute('aria-label', name); // für VoiceOver
    } });
    const ordner = (name: string, art: 'buchordner' | 'notizordner') => zeile(name, tr('Gilt für neue Notizen. Leer heißt Hauptebene. Vorhandene darfst du frei verschieben und umbenennen.'),
      (s) => s.addText((t) => t.setValue(plugin.daten[art]).onChange((v) => { plugin.daten[art] = v.trim(); void plugin.sichere().catch(meldung); })));
    const heimat = () => tr`Zurzeit ${plugin.daten.heimat}. Lesezeiten aus anderen Zeitzonen bekommen im Leseprotokoll einen Vermerk wie „UTC-05:00“, damit auf Reisen nichts durcheinanderkommt. Nur ändern, wenn das Plugin beim ersten Start unterwegs war.`;
    return [
      zeile(tr('Englisch (English)'), tr('Zeigt das Plugin auf Englisch. Deine Notizen bleiben, wie sie sind.'),
        (s) => s.addToggle((t) => t.setValue(plugin.daten.sprache === 'en').onChange((v) => { plugin.stelleSpracheUm(v ? 'en' : 'de'); this.neu(); }))),
      ordner(tr('Ordner für Bücher'), 'buchordner'),
      ordner(tr('Ordner für Lesenotizen'), 'notizordner'),
      zeile(tr('Zitat des Tages'), tr('Zeigt auf der Startseite jeden Tag ein Zitat aus deinen Lesenotizen.'),
        (s) => s.addToggle((t) => t.setValue(plugin.daten.zitat).onChange((v) => plugin.merke({ zitat: v })))),
      zeile(tr('Bibellesen'), tr('Zeigt den Bereich „Bibel“ mit Leseplan, Bibelkarte und Bibelnotizen. Ausgeschaltet bleiben die Notizen „Bibellesen“ und „Bibelnotizen“ unverändert.'),
        (s) => s.addToggle((t) => t.setValue(plugin.daten.bibel).onChange((v) => plugin.merke({ bibel: v })))),
      zeile(tr('Spätschriften mitzählen'), tr('Tobit, Judit, 1. und 2. Makkabäer, Weisheit, Sirach, Baruch und Dan 13–14 gehören dann zur Bibelkarte und zu Leseplänen wie „Gen–Offb“.'),
        (s) => s.addToggle((t) => t.setValue(plugin.daten.spaet).onChange((v) => { plugin.daten.spaet = v; plugin.setzeSpaet(); plugin.merke({ spaet: v }); }))),
      zeile(tr('Weiterlesen vom Home-Bildschirm'), tr('Link kopieren, in der App „Kurzbefehle“ einen Kurzbefehl mit der Aktion „URL öffnen“ anlegen, Link einfügen und „Zum Home-Bildschirm“ wählen. Der Link startet die Lesezeit im zuletzt gelesenen Buch.'),
        (s) => s.addButton((b) => b.setButtonText(tr('Link kopieren')).onClick(() => void navigator.clipboard
          .writeText(`obsidian://lesefortschritt?vault=${encodeURIComponent(plugin.app.vault.getName())}&aktion=weiterlesen`).then(() => new Notice(tr('Kopiert.'))).catch(meldung)))),
      zeile(tr('Heimat-Zeitzone'), heimat(),
        (s) => s.addButton((b) => b.setButtonText(plugin.daten.heimat === geraetezone() ? tr('Passt zum Gerät') : tr`Auf ${geraetezone()} ändern`).setDisabled(plugin.daten.heimat === geraetezone())
          .onClick(() => void plugin.setzeHeimatzone(geraetezone()).then(() => { b.setButtonText(tr('Passt zum Gerät')).setDisabled(true); s.setDesc(heimat()); }).catch(meldung)))),
      zeile(tr('Claude-API-Schlüssel'), tr('Freiwillig, zum Scannen von Inhaltsverzeichnissen und Zitaten. Erstellen unter platform.claude.com, die Nutzung kostet dort Guthaben. Der Schlüssel bleibt auf diesem Gerät und wird nicht mit dem Vault synchronisiert.'),
        (s) => s.addText((t) => {
          t.inputEl.type = 'password';
          t.inputEl.autocomplete = 'off';
          t.setPlaceholder('sk-ant-…').setValue(plugin.schluessel()).onChange((v) => plugin.app.saveLocalStorage(SCHLUESSEL, v.trim() || null));
        })),
    ];
  }
}
