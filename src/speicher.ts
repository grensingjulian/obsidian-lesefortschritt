/**
 * Behält je Datei das letzte Ergebnis, solange der Text derselbe ist: Neu gezeichnet wird bei jedem Tipp, gelesen selten.
 * `rechne` darf nur vom Text abhängen, und wer das Ergebnis bekommt, darf es nicht verändern.
 */
export function jeDatei<T>(rechne: (text: string) => T) {
  let da = new Map<string, { text: string; wert: T }>();
  return {
    lies(pfad: string, text: string): T {
      const alt = da.get(pfad);
      if (alt?.text === text) return alt.wert;
      const wert = rechne(text);
      da.set(pfad, { text, wert });
      return wert;
    },
    /** Vergisst alles andere, damit gelöschte Dateien nicht im Speicher bleiben. */
    behalte(pfade: Set<string>) { da = new Map([...da].filter(([p]) => pfade.has(p))); },
  };
}
