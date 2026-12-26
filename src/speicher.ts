// Was das Plugin sich merkt: Einstellungen je Vault, Stand je Gerät und gelesene Dateien.
// Was nur dieses Gerät angeht, liegt nicht in data.json. Sonst überschriebe jeder Tipp am zweiten Gerät die laufende Uhr des ersten.

/** Uhr, Entwürfe und was gerade angezeigt wird. Ein weiteres Feld braucht nur seinen Namen in dieser Liste. */
export const GERAET = ['uhr', 'entwuerfe', 'entwurf', 'buch', 'mass', 'menge', 'verlauf', 'zeitraum', 'ordnung', 'tiefe', 'thema', 'stand', 'lehrstueck', 'bibelkarte'] as const;

type Felder = Record<string, unknown>;
const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const nur = (d: Felder, drin: boolean): Felder => Object.fromEntries(Object.entries(d).filter(([f]) => (GERAET as readonly string[]).includes(f) === drin));

export class Speicher {
  /** Gerätefelder, die eine frühere Version in data.json hinterlassen hat */
  private rest: Felder = {};
  /** davon die, die dieses Gerät übernommen hat */
  private eigen = new Set<string>();

  /** `geraet` geht vor. Fehlt dort ein Feld, gilt einmalig noch der Stand aus data.json. */
  lade<D extends object>(vorgabe: D, datei: object | null, geraet: object | null): D {
    const daten = { ...vorgabe, ...datei, ...geraet };
    this.rest = nur({ ...datei }, true);
    this.eigen = new Set(Object.keys(this.rest).filter((f) => gleich(this.rest[f], (daten as Felder)[f])));
    return daten;
  }

  /** Alte Felder bleiben in data.json, bis dieses Gerät sie ändert: Vielleicht läuft die Uhr auf einem, das noch nicht aktualisiert ist. */
  teile(daten: object): { datei: Felder; geraet: Felder } {
    const alle = { ...daten } as Felder;
    for (const f of this.eigen) if (!gleich(this.rest[f], alle[f])) { delete this.rest[f]; this.eigen.delete(f); }
    return { datei: { ...nur(alle, false), ...this.rest }, geraet: nur(alle, true) };
  }
}

/** Ersetzt einen Pfad, wo immer er steht, auch als Schlüssel. */
export function zieheUm<T>(wert: T, alt: string, neu: string): T {
  if (wert === alt) return neu as T;
  if (Array.isArray(wert)) return wert.map((x) => zieheUm(x, alt, neu)) as T;
  if (!wert || typeof wert !== 'object') return wert;
  // Lag am neuen Pfad noch etwas von früher, gilt das Mitgezogene.
  return Object.fromEntries(Object.entries(wert).filter(([k]) => k !== neu || !(alt in wert)).map(([k, v]) => [k === alt ? neu : k, zieheUm(v, alt, neu)])) as T;
}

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
