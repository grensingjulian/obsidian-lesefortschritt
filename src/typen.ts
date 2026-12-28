// Was die Teile der Oberfläche gemeinsam kennen.
import type { TFile } from 'obsidian';
import type * as k from './kern.ts';
import * as aw from './auswertung.ts';
import type * as scan from './scan.ts';
import type * as n from './notizen.ts';
import type { Ziel } from './rueckblick.ts';
import type { Fundstelle } from './zitate.ts';
import type { Quelle } from './quelle.ts';
import type { Planung } from './leseplan.ts';
import type { Karte } from './bibellesen.ts';
import type { Sprache } from './sprache.ts';

export const ANSICHT = 'lesefortschritt';
/** Bereich „Bibel“, und in der Uhr statt eines Buchpfads. Kein gültiger Pfad einer Notiz. */
export const BIBEL = '#bibel';
/** Bereich „Notizen“ */
export const NOTIZEN = '#notizen';
export type Buchreiter = 'kapitel' | 'notizen' | 'verlauf' | 'buch';
export interface Uhr extends k.Lauf { pfad: string; abschnitt: string; seite: number | null;
  /** Zeitzone beim Start, in Minuten östlich von UTC. Fehlt bei Uhren aus Versionen vor 0.17. */
  versatz?: number }
export interface Daten { uhr: Uhr | null; buch: string; mass: aw.Mass; menge: 'minuten' | 'seiten'; verlauf: 'tage' | 'monate'; zeitraum: '7' | '30' | '365' | 'alles'; ordnung: 'zuletzt' | 'titel' | 'fortschritt'; buchordner: string; notizordner: string; /** Lesenotizen, die noch nicht gespeichert sind, je Buchpfad; `entwurf` nur noch zum Übernehmen */ entwuerfe: n.Entwuerfe['entwuerfe']; entwurf: { pfad: string; text: string } | null; tiefe: scan.Tiefe; thema: string; stand: '' | k.Stand; lehrstueck: string; zitat: boolean;
  /** Form der Fundstelle beim Kopieren von Zitaten, `literatur` hängt die Bücher an */
  fundstelle: Fundstelle; literatur: boolean;
  /** Pfade von Büchern, die trotz Ähnlichkeit verschieden sind */
  verschieden: [string, string][];
  /** Zeitzone, in der Lesezeiten ohne Vermerk stehen, etwa „Europe/Vienna“ */
  heimat: string;
  /** Sprache der Oberfläche */
  sprache: Sprache;
  /** Bereich „Bibel“ zeigen, Spätschriften mitzählen, Färbung der Bibelkarte */
  bibel: boolean; spaet: boolean; bibelkarte: Karte;
  /** Zuletzt gewählte Bibelübersetzung, leer ohne Angabe */
  uebersetzung: string;
  /** Nur noch zum Übernehmen aus Versionen vor 0.11, sonst leer. Steht jetzt in der Notiz „Leseplan“. */
  pruefungen: Planung['termine']; ziele: Ziel[] }
export interface Geladen { datei: TFile; /** Mit allen Satzzeichen, der Dateiname darf nicht alle enthalten */ titel: string; buch: k.Buch; werte: k.Wert[]; autor: string; isbn: string; quelle: Quelle; themen: string[]; bild: string | null; format: k.Format; stand: k.Stand; standVonHand: boolean; fertig: string;
  /** Fertig-Daten aller Durchgänge, die früheren Durchgänge */
  fertige: string[]; frueher: k.Runde[];
  bewertung: number; fazit: string; notiz: TFile | null; notizen: n.Eintrag[] }

/** Liegt im Speicher des Geräts statt in data.json, damit der Schlüssel nicht mitsynchronisiert wird. */
export const SCHLUESSEL = 'lesefortschritt-claude-schluessel';
