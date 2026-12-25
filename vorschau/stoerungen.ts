// Was der Nutzer sieht, wenn etwas schiefgeht. Eigene Seite, damit nichts davon die übrigen Prüfungen berührt.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BUCH = '---\nlesebuch: true\nseiten: 100\nthemen: ["Theologie"]\n---\n- [ ] Eins (ab S. 1)\n- [ ] Zwei (ab S. 51)\n\n## Leseprotokoll\n\n- 2026-12-20 10:00 | 20 min | S. 1–10 | Eins\n';
const NOTIZ = '---\nbuch: "[[Alt]]"\n---\n## S. 3 · Gedanke · Eins\n\nEin Gedanke.\n\n*2026-12-20*\n';
const PLAN = '---\nleseplan: true\n---\n- Alle Bücher | 45 min | Tag\n';
const browser = await chromium.launch();
/** `kaputt` sind Pfade, die sich nicht lesen lassen. */
const seite = async (notizen: Record<string, string>, kaputt: string[] = [], daten: unknown = null) => {
  const s = await browser.newPage({ viewport: { width: 390, height: 844 } });
  s.setDefaultTimeout(5000);
  const fehler: string[] = [];
  s.on('pageerror', (e: Error) => fehler.push(e.message));
  await s.route('http://test/', (r: any) => r.fulfill({ contentType: 'text/html', body: `<meta charset=utf8><style>${readFileSync('vorschau/obsidian.css', 'utf8')}${readFileSync('styles.css', 'utf8')}</style><body class="theme-light is-mobile is-phone"><div id=app class=view-content></div>` }));
  await s.goto('http://test/');
  await s.addScriptTag({ path: 'vorschau/bundle.js' });
  await s.evaluate(async ([alle, weg, d]: any) => {
    const w = window as any, { vault } = w.app;
    localStorage.clear();
    if (d) localStorage.setItem('d', JSON.stringify(d));
    for (const [p, t] of Object.entries(alle)) w.setze(p, t);
    w.kaputt = new Set(weg);
    for (const art of ['cachedRead', 'read', 'process']) {
      const echt = vault[art];
      vault[art] = async (x: any, ...rest: unknown[]) => { if (w.kaputt.has(x.path)) throw new Error('EIO: i/o error'); return echt(x, ...rest); };
    }
    await w.starte();
  }, [notizen, kaputt, daten]);
  return { s, fehler, texte: (): Promise<Record<string, string>> => s.evaluate(() => ({ ...(window as any).texte })), hinweise: (): Promise<string[]> => s.evaluate(() => (window as any).hinweise ?? []) };
};
const uhr = (pfad: string) => ({ uhr: { pfad, abschnitt: 'Eins', start: Date.now() - 600000, seite: 1 } });

// Ein Buch, eine Lesenotiz und der Leseplan sind nicht lesbar: Alles Übrige ist da, geändert wird nichts.
{
  const alle = { 'Alt.md': BUCH.replace('seiten', 'lesenotizen: "[[Lesenotizen/Alt – Lesenotizen]]"\nseiten'), 'Neu.md': BUCH.replaceAll('Eins', 'Erstes'), 'Lesenotizen/Alt – Lesenotizen.md': NOTIZ, 'Lesenotizen/Leseplan.md': PLAN };
  const weg = ['Neu.md', 'Lesenotizen/Alt – Lesenotizen.md', 'Lesenotizen/Leseplan.md'];
  // Alte Termine in den Plugin-Daten: Ein unlesbarer Leseplan darf nicht durch einen neuen ersetzt werden.
  const alt = { pruefungen: [{ marke: 'termin/X', datum: '2027-01-31' }], ziele: [] };
  const { s, fehler, texte, hinweise } = await seite(alle, weg, alt);
  const hinweis = s.locator('.lf-hinweis', { hasText: 'Gerade nicht lesbar' });
  await hinweis.waitFor();
  for (const x of weg) assert.ok((await hinweis.innerText()).includes(`„${x}“`), x);
  assert.deepEqual(await s.locator('.lf-buch-name').allInnerTexts(), ['Alt', 'Neues Buch']);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: 'vorschau/unlesbar.png' });
  // Eine neue Lesenotiz scheitert mit Meldung und legt keine zweite Datei an.
  await s.locator('.lf-buch-name').getByText('Alt', { exact: true }).click();
  await s.locator('.lf-reiter').getByText('Notizen').click();
  await s.getByText('Neue Notiz').click();
  await s.getByLabel('Notiz', { exact: true }).fill('Bleibt stehen');
  await s.getByText('Speichern', { exact: true }).click();
  await s.waitForFunction(() => (window as any).hinweise?.filter((x: string) => x.includes('EIO')).length > 1);
  assert.equal(await s.getByLabel('Notiz', { exact: true }).inputValue(), 'Bleibt stehen');
  await s.keyboard.press('Escape');
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.deepEqual(await texte(), alle, 'keine Datei geändert oder angelegt');
  assert.equal(await s.evaluate(() => JSON.parse(localStorage.getItem('d')!).pruefungen.length), 1, 'alte Termine bleiben, bis die Notiz geschrieben ist');
  await s.evaluate(() => { (window as any).kaputt.clear(); });
  await s.getByText('Noch einmal versuchen').click();
  await hinweis.waitFor({ state: 'detached' });
  await s.locator('.lf-notiz-text').getByText('Ein Gedanke.').waitFor();
  await s.getByText('Meine Bücher', { exact: true }).click();
  await s.locator('.lf-buch-name').getByText('Neu', { exact: true }).waitFor();
  await s.locator('.lf-blockfeld', { hasText: 'von 45 min' }).waitFor();
  assert.deepEqual(fehler, []);
  assert.ok((await hinweise()).every((x) => x.includes('EIO')));
}
// Das Buch der laufenden Lesezeit ist nicht lesbar: Die Uhr läuft weiter und lässt sich nicht wegwerfen.
{
  const { s, fehler, hinweise } = await seite({ 'A.md': BUCH }, ['A.md'], uhr('A.md'));
  await s.getByText('Buchnotiz nicht lesbar').waitFor();
  assert.equal(await s.getByText('Verwerfen').count(), 0);
  assert.equal(await s.getByText('Erstes Buch anlegen').count(), 0);
  await s.evaluate(() => (window as any).plugin.beende());
  assert.match((await hinweise()).at(-1)!, /Die Lesezeit läuft weiter/);
  assert.ok(await s.evaluate(() => (window as any).plugin.daten.uhr));
  await s.evaluate(() => { (window as any).kaputt.clear(); (window as any).plugin.zeichne(); });
  await s.locator('.lf-lesen').waitFor();
  assert.deepEqual(fehler, []);
}
// Die Einstellungen lassen sich nicht speichern: Es gibt eine Meldung statt Stille.
{
  const { s, fehler, hinweise } = await seite({ 'A.md': BUCH }, [], uhr('Weg.md'));
  await s.evaluate(() => { (window as any).plugin.saveData = async () => { throw new Error('Speicher voll'); }; });
  await s.getByText('Verwerfen').click();
  await s.getByText('Wirklich verwerfen?').click();
  await s.waitForFunction(() => (window as any).hinweise?.includes('Speicher voll'));
  await s.evaluate(() => { const e = (window as any).einstellungen; document.body.append(e.containerEl); e.display(); });
  const vorher = (await hinweise()).length;
  await s.getByLabel('Ordner für Bücher').fill('Regal');
  await s.waitForFunction((n: number) => (window as any).hinweise.length > n, vorher);
  // Ab Obsidian 1.13 baut die App dieselben Zeilen aus getSettingDefinitions().
  const namen = await s.evaluate(() => (window as any).einstellungen.getSettingDefinitions().map((x: any) => x.name));
  assert.deepEqual(namen, await s.locator('.setting-item-name').allInnerTexts());
  assert.deepEqual(fehler, []);
}
// Ein Link ohne Bücher öffnet sofort die Ansicht.
{
  const { s, fehler, hinweise } = await seite({});
  await s.evaluate(() => { const w = window as any; w.geoeffnetNach = 0; const a = Date.now(), p = w.plugin, o = p.oeffne.bind(p); p.oeffne = async () => { w.geoeffnetNach ||= Date.now() - a + 1; await o(); }; p.seit = 0; w.link({ aktion: 'weiterlesen' }); });
  await s.waitForFunction(() => (window as any).hinweise?.length, undefined, { timeout: 1500 });
  assert.ok(await s.evaluate(() => (window as any).geoeffnetNach) < 500);
  assert.deepEqual(await hinweise(), ['Kein Buch zum Weiterlesen gefunden.']);
  await s.getByText('Erstes Buch anlegen').waitFor();
  assert.deepEqual(fehler, []);
}
await browser.close();
console.log('störungen ok');
