// Fotos eines Inhaltsverzeichnisses abschreiben lassen. Ergebnis ist Text im Format von liesInhalt().
import { tr } from './sprache.ts';

// Das SDK macht den Großteil der Plugin-Datei aus, darum wird es erst beim ersten Scan ausgeführt.
let sdk: typeof import('@anthropic-ai/sdk').default | null = null;

export type Tiefe = 'alles' | 'haupt';
const NICHTS = 'KEIN INHALTSVERZEICHNIS';

/** Derselbe Auftrag für die direkte Anfrage und zum Kopieren in die Claude-App. */
export function auftrag(tiefe: Tiefe): string {
  const gliederung = tiefe === 'alles'
    ? `- Übernimm alle Ebenen, auch Unterpunkte ohne Nummer.
- Hat ein Hauptkapitel Unterpunkte, schreib es als Überschrift ohne Seitenzahl: „# 2. Gotteslehre“. Beginnt der erste Unterpunkt auf einer späteren Seite als das Hauptkapitel, folgt direkt darunter das Hauptkapitel noch einmal als normale Zeile mit vollem Titel und seiner Seite: „2. Gotteslehre 55“.
- Hauptkapitel ohne Unterpunkte sind normale Zeilen. Zwischenebenen auch.`
    : `- Übernimm nur die Hauptkapitel, keine Unterpunkte.
- Fasst das Buch Hauptkapitel zu Teilen zusammen, schreib den Teil als Überschrift ohne Seitenzahl darüber: „# Teil 1“.`;
  return `Die Fotos zeigen das Inhaltsverzeichnis eines Buchs, vielleicht gewölbt, gedreht oder in falscher Reihenfolge. Schreib es in der Reihenfolge des Buchs ab, eine Zeile je Eintrag: Titel, Leerzeichen, Anfangsseite. Beispiel: „a. Die Taufe 190“

${gliederung}
- Titel vollständig und wie gedruckt, samt Nummer. Nichts kürzen oder übersetzen. Umbrochene Titel in eine Zeile.
- Ordne die Seitenzahlen sorgfältig zu: Bei gewölbten Seiten sind sie gegen die Titel verschoben, und bei umbrochenen Titeln steht die Zahl meist neben der letzten Zeile. Zähl zur Kontrolle Einträge und Zahlen. Die Zahlen steigen oder bleiben gleich.
- Ist eine Seitenzahl schlecht lesbar, häng ein Fragezeichen an: „Die Taufe 190?“. Ist sie gar nicht zu sehen, lass sie weg. Erfinde nichts.
- Römische Seitenzahlen schreib römisch mit „S.“ davor: „Vorwort S. IX“.
- Lass am Schluss Literaturverzeichnis, Register, Bildnachweis und Ähnliches weg. Schreib dafür als letzte Zeile „Ende 243“ mit der Seite vor dem ersten davon. Gibt es sie nicht, entfällt diese Zeile.
- Ist auf den Fotos kein Inhaltsverzeichnis, antworte nur: ${NICHTS}

Antworte nur mit der Liste, ohne Einleitung und Erklärung.`;
}

/** Größte Bildgröße, die das Modell ohne weiteres Verkleinern verarbeitet (2576 Pixel, 4784 Kacheln zu 28 × 28). */
export function groesse(breite: number, hoehe: number): { breite: number; hoehe: number } {
  const f = Math.min(1, 2576 / Math.max(breite, hoehe), Math.sqrt((4784 * 28 * 28) / (breite * hoehe)));
  return { breite: Math.max(1, Math.floor(breite * f)), hoehe: Math.max(1, Math.floor(hoehe * f)) };
}

/** Sagt in Alltagssprache, was schiefging. */
export function fehlertext(e: unknown): string {
  if (!sdk) return e instanceof Error ? e.message : String(e);
  if (e instanceof sdk.AuthenticationError) return tr('Der API-Schlüssel wird nicht angenommen. Bitte in den Einstellungen prüfen.');
  if (e instanceof sdk.PermissionDeniedError) return tr('Dieser API-Schlüssel darf das Modell nicht benutzen.');
  if (e instanceof sdk.RateLimitError) return tr('Zu viele Anfragen. Versuch es in einer Minute noch einmal.');
  if (e instanceof sdk.APIConnectionError) return tr('Keine Verbindung zu Claude. Besteht eine Internetverbindung?');
  if (e instanceof sdk.InternalServerError || (e instanceof sdk.APIError && e.type === 'overloaded_error')) return tr('Claude ist gerade überlastet oder gestört. Versuch es später noch einmal.');
  if (e instanceof sdk.BadRequestError && /credit balance/i.test(e.message)) return tr('Das API-Guthaben ist aufgebraucht. Aufladen geht unter platform.claude.com.');
  if (e instanceof sdk.APIError || e instanceof sdk.AnthropicError) {
    console.warn('Lesefortschritt: Claude', e);
    const status = e instanceof sdk.APIError ? e.status : undefined;
    if (status === 404) return tr('Das Modell gibt es für diesen Schlüssel nicht. Vielleicht hilft eine neuere Version des Plugins.');
    if (status === 413) return tr('Die Fotos sind zusammen zu groß. Nimm weniger auf einmal.');
    if (status) return tr`Claude hat die Anfrage nicht angenommen (Fehler ${status}). Es wurde nichts eingetragen.`;
    return tr('Die Antwort von Claude ist abgebrochen. Versuch es noch einmal.');
  }
  return e instanceof Error ? e.message : String(e);
}

/** `bilder` sind JPEGs in Base64. `bisher` bekommt laufend den schon gelesenen Text. */
async function frage(schluessel: string, bilder: string[], text: string, abbruch: AbortSignal, bisher: (text: string) => void): Promise<string> {
  // dangerouslyAllowBrowser: Der Schlüssel gehört dem Nutzer selbst und liegt nur auf dessen Gerät.
  sdk ??= (await import('@anthropic-ai/sdk')).default;
  const client = new sdk({ apiKey: schluessel, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const lauf = client.beta.messages.stream({
    model: 'claude-opus-5-6',
    max_tokens: 32000,
    output_config: { effort: 'medium' },
    // Lehnt das Modell zu Unrecht ab, übernimmt ein anderes dieselbe Anfrage.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content: [
      ...bilder.map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data } })),
      { type: 'text' as const, text },
    ] }],
  }, { signal: abbruch });
  lauf.on('text', (_, x) => bisher(x));
  const antwort = await lauf.finalMessage();
  if (antwort.stop_reason === 'refusal') throw new Error(tr('Claude hat diese Fotos abgelehnt. Versuch es mit anderen Aufnahmen.'));
  if (antwort.stop_reason === 'max_tokens') throw new Error(tr('Das ist zu lang für einen Durchgang. Nimm weniger Fotos auf einmal.'));
  return antwort.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
}

/** `fortschritt` bekommt die Zahl der bisher gelesenen Zeilen. */
export async function scanne(schluessel: string, bilder: string[], tiefe: Tiefe, abbruch: AbortSignal, fortschritt: (zeilen: number) => void): Promise<string> {
  const text = await frage(schluessel, bilder, auftrag(tiefe), abbruch, (x) => fortschritt(x.split('\n').length));
  if (!text || text.includes(NICHTS)) throw new Error(tr('Auf den Fotos war kein Inhaltsverzeichnis zu erkennen.'));
  return text;
}

// ---------- Zitat aus einem Foto ----------

const KEIN_TEXT = 'KEIN TEXT';
export const ABSCHRIFT = `Das Foto zeigt eine Buchseite, vielleicht gewölbt oder gedreht. Ich möchte daraus zitieren. Schreib den Text wortgetreu ab.

- Ist eine Stelle markiert (Textmarker, Unterstreichung, Strich am Rand), schreib nur die markierten Stellen ab, jede in einer eigenen Zeile. Sonst den ganzen Haupttext der Seite.
- Nichts verbessern, kürzen, übersetzen oder ergänzen. Alte Rechtschreibung bleibt.
- Löse Trennungen am Zeilenende auf. Zeilenumbrüche nur zwischen Absätzen.
- Lass Kopfzeile, Fußnoten und Fußnotenziffern weg.
- Schreib für unlesbare Wörter […]. Rate nicht.
- Ist die Seitenzahl auf dem Foto zu sehen, schreib sie als letzte Zeile: „Seite 123“. Sonst entfällt diese Zeile.
- Ist kein Text zu erkennen, antworte nur: ${KEIN_TEXT}

Antworte nur mit dem Text, ohne Einleitung, Anführungszeichen und Erklärung.`;

export async function schreibAb(schluessel: string, bilder: string[], abbruch: AbortSignal): Promise<string> {
  const text = await frage(schluessel, bilder, ABSCHRIFT, abbruch, () => {});
  if (!text || /^KEIN TEXT\.?$/.test(text)) throw new Error(tr('Auf dem Foto war kein Text zu erkennen.'));
  return text;
}

/** Trennt die Seitenzahl in der letzten Zeile ab. Nur für Abschriften, in eigenem Text gehört die Zeile dazu. */
export function liesAbschrift(text: string): { text: string; seite: string } {
  const m = /\n\s*Seite (\d{1,4}|[ivxlcd]+)\s*$/i.exec(text);
  return m ? { text: text.slice(0, m.index).trim(), seite: m[1]!.toUpperCase() } : { text, seite: '' };
}

// ---------- Strichliste zum Bibellesen ----------

const KEINE_LISTE = 'KEINE STRICHLISTE';
export const STRICHAUFTRAG = `Die Fotos zeigen, wie oft jemand Bücher, Kapitel oder Verse der Bibel gelesen hat: eine Strichliste, Tabelle oder Häkchen neben den Namen, vielleicht auch im Inhaltsverzeichnis einer Bibel. Schreib eine Zeile je Stelle: Name, Doppelpunkt, Anzahl. Beispiel: „Röm: 5“, „Ps 23: 12“

- Zähl die Striche sorgfältig. Ein Querstrich durch vier Striche macht fünf. Ein Häkchen oder Kreuz zählt eins.
- Achte bei gedrehten oder gewölbten Fotos darauf, welche Striche zu welcher Zeile gehören.
- Zeilen ohne Strich lass weg.
- Ist eine Anzahl nicht sicher zu lesen, schreib ein Fragezeichen statt der Zahl: „Hab: ?“. Rate nicht.
- Ist nichts dergleichen zu sehen, antworte nur: ${KEINE_LISTE}

Antworte nur mit der Liste, ohne Einleitung und Erklärung.`;

export async function liesStriche(schluessel: string, bilder: string[], abbruch: AbortSignal): Promise<string> {
  const text = await frage(schluessel, bilder, STRICHAUFTRAG, abbruch, () => {});
  if (!text || text.includes(KEINE_LISTE)) throw new Error(tr('Auf den Fotos war keine Strichliste zu erkennen.'));
  return text;
}
