// Was der Nutzer sieht, wenn etwas schiefgeht. Eigene Seite, damit nichts davon die übrigen Prüfungen berührt.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const BUCH = '---\nlesebuch: true\nseiten: 100\nthemen: ["Theologie"]\n---\n- [ ] Eins (ab S. 1)\n- [ ] Zwei (ab S. 51)\n\n## Leseprotokoll\n\n- 2026-12-20 10:00 | 20 min | S. 1–10 | Eins\n';
const NOTIZ = '---\nbuch: "[[Alt]]"\n---\n## S. 3 · Gedanke · Eins\n\nEin Gedanke.\n\n*2026-12-20*\n';
const PLAN = '---\nleseplan: true\n---\n- Alle Bücher | 45 min | Tag\n';
const browser = await chromium.launch();
/** `kaputt` sind Pfade, die sich nicht lesen lassen. Mit `jetzt` steht das Gerät zu dieser Zeit in New York. */
const seite = async (notizen: Record<string, string>, kaputt: string[] = [], daten: unknown = null, jetzt: Date | null = null) => {
  const s = await browser.newPage({ viewport: { width: 390, height: 844 }, ...(jetzt ? { timezoneId: 'America/New_York' } : {}) });
  if (jetzt) await s.clock.install({ time: jetzt });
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

// ---------- Uhr, Zeitzonen und eigene Eigenschaften ----------
const eintraege = (t: string) => t.split('\n').filter((x) => /^- \d{4}/.test(x));
const fertig = async (s: any, bis: string) => {
  await s.getByText('Beenden', { exact: true }).click();
  await s.getByLabel('Bis Seite').fill(bis);
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
};
// In Wien gestartet, in New York beendet: Tag und Beginn bleiben die von Wien. Danach Nachgetragenes ist New Yorker Zeit.
{
  const start = Date.UTC(2026, 11, 24, 23, 30);
  const { s, fehler, texte, hinweise } = await seite({ 'A.md': BUCH }, [], { heimat: 'Europe/Vienna', uhr: { pfad: 'A.md', abschnitt: 'Eins', start, versatz: 60, seite: 1 } }, new Date(start + 2400000));
  await fertig(s, '9999');
  await s.waitForFunction(() => (window as any).hinweise?.length);
  assert.match((await hinweise())[0]!, /^Das Buch endet bei S\. \d+/);
  await s.locator('.modal summary').click();
  await s.getByText(/^Datum und Beginn in der Ortszeit.*UTC\+01:00/).waitFor();
  await s.getByLabel('Bis Seite').fill('5');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(eintraege((await texte())['A.md']!).at(-1), '- 2026-12-25 00:30 | 40 min | S. 1–5 | Eins');
  await s.evaluate(async () => { const { plugin } = window as any; const [g] = await plugin.ladeBuecher(); plugin.nachtragen(g, 'Eins', 6); });
  await s.getByLabel('Minuten', { exact: true }).fill('10');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').getByText('Ohne Seite speichern', { exact: true }).click(); // erst beim zweiten Tipp
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(eintraege((await texte())['A.md']!).at(-1), '- 2026-12-24 19:10 | 10 min | – | Eins | UTC-05:00');
  // Beim ersten Start unterwegs gewesen: Die Heimat lässt sich berichtigen
  await s.evaluate(() => { const e = (window as any).einstellungen; document.body.append(e.containerEl); e.display(); });
  await s.getByText('Zurzeit Europe/Vienna.', { exact: false }).waitFor();
  await s.getByText('Auf America/New_York ändern').click();
  await s.getByText('Passt zum Gerät').waitFor();
  assert.equal(await s.evaluate(() => JSON.parse(localStorage.getItem('d')!).heimat), 'America/New_York');
  assert.deepEqual(fehler, []);
}
// Zurückgestellte Geräteuhr: keine Dauer vorschlagen, sondern fragen
{
  const jetzt = new Date(Date.UTC(2026, 11, 24, 12));
  const { s, fehler } = await seite({ 'A.md': BUCH }, [], { uhr: { pfad: 'A.md', abschnitt: 'Eins', start: jetzt.getTime() + 3600000, seite: 1 } }, jetzt);
  await s.getByText('Beenden', { exact: true }).click();
  await s.getByText(/zurückgestellt\. Wie lange/).waitFor();
  assert.equal(await s.getByLabel('Minuten', { exact: true }).inputValue(), '');
  assert.deepEqual(fehler, []);
}
// Neues Gerät: data.json kommt erst nach dem Start an und wird nicht mit Vorgaben überschrieben
{
  const { s, fehler } = await seite({ 'A.md': BUCH });
  const r = await s.evaluate(async () => {
    const { plugin, app } = window as any, vorher = localStorage.getItem('d');
    localStorage.setItem('d', JSON.stringify({ buchordner: 'Regal', heimat: 'Europe/Vienna' }));
    await plugin.starte(app.vault.getAbstractFileByPath('A.md'), 'Eins', 1);
    const { buchordner, heimat } = JSON.parse(localStorage.getItem('d')!);
    return [vorher, buchordner, heimat, plugin.daten.buchordner, plugin.daten.uhr.pfad];
  });
  assert.deepEqual(r, [null, 'Regal', 'Europe/Vienna', 'Regal', 'A.md']);
  assert.deepEqual(fehler, []);
}
// Die Uhr gehört dem Gerät: In data.json steht sie nicht, ein zweites Gerät kann sie weder sehen noch löschen.
{
  const { s, fehler } = await seite({ 'A.md': BUCH, 'B.md': BUCH });
  const r = await s.evaluate(async () => {
    const w = window as any, a = w.plugin, datei = () => JSON.parse(localStorage.getItem('d')!);
    await a.starte(w.app.vault.getAbstractFileByPath('A.md'), 'Eins', 1);
    const danach = datei();
    localStorage.setItem('d', JSON.stringify({ ...danach, uhr: null, buch: 'B.md', buchordner: 'Regal' }));
    await a.onExternalSettingsChange();
    return { danach, uhr: a.daten.uhr?.pfad, buchordner: a.daten.buchordner, buch: a.daten.buch };
  });
  assert.ok(r.danach.heimat && !('uhr' in r.danach) && !('entwuerfe' in r.danach));
  assert.deepEqual([r.uhr, r.buchordner, r.buch], ['A.md', 'Regal', '']);
  // Entwurf und Uhr überleben Umbenennen und Zusammenführen
  const entwurf = await s.evaluate(async () => {
    const { plugin, app } = window as any;
    plugin.daten.entwuerfe = { 'A.md': { text: 'Halber Gedanke', seite: '5' } };
    await app.fileManager.renameFile(app.vault.getAbstractFileByPath('A.md'), 'Neu.md');
    const umbenannt = [plugin.daten.uhr.pfad, Object.keys(plugin.daten.entwuerfe)];
    plugin.daten.entwuerfe['B.md'] = { text: 'Schon da' };
    const [b, neu] = await plugin.ladeBuecher();
    await plugin.behalte(b, neu);
    return [umbenannt, plugin.daten.uhr.pfad, plugin.daten.entwuerfe];
  });
  assert.deepEqual(entwurf, [['Neu.md', ['Neu.md']], 'B.md', { 'B.md': { text: 'Schon da\n\nHalber Gedanke', seite: '5' } }]);
  assert.deepEqual(fehler, []);
}
// Die Buchnotiz der laufenden Uhr wurde anderswo umbenannt: Buch wählen statt Lesezeit verwerfen
{
  const { s, fehler, texte } = await seite({ 'A.md': BUCH }, [], uhr('Weg.md'));
  await s.getByLabel('Buch zur laufenden Lesezeit').waitFor();
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: 'vorschau/uhr-ohne-buch.png' });
  await s.getByLabel('Buch zur laufenden Lesezeit').selectOption('A.md');
  await s.locator('.lf-lesen').waitFor();
  // Scheitert nach dem Eintragen das Beenden, trägt der zweite Versuch nicht noch einmal ein, übernimmt aber Korrekturen.
  await s.evaluate(() => { const { plugin } = window as any, echt = plugin.stoppe.bind(plugin); let n = 0; plugin.stoppe = async () => { if (!n++) throw new Error('Speicher voll'); return echt(); }; });
  await fertig(s, '5');
  await s.waitForFunction(() => (window as any).hinweise?.includes('Speicher voll'));
  await s.getByLabel('Bis Seite').fill('7');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.deepEqual(eintraege((await texte())['A.md']!).map((x) => x.split(' | ')[2]), ['S. 1–10', 'S. 1–7']);
  assert.deepEqual(fehler, []);
}
// Eigenschaften als Liste sind lesbar und bleiben Listen. Lesenotizen eines früheren Buchs mit gleichem Titel bleiben unberührt.
{
  const kopf = 'autor: ["Eva Muster","Max Beispiel"]\n', fremd = NOTIZ.replace(/buch: .*/, 'buch: "[[Früher]]"');
  const { s, fehler, texte } = await seite({ 'A.md': BUCH.replace('seiten', `${kopf}seiten`), 'Früher.md': BUCH, 'Lesenotizen/A – Lesenotizen.md': fremd });
  await s.locator('.lf-buch-name').getByText('A', { exact: true }).click();
  await s.getByText('Eva Muster; Max Beispiel').first().waitFor();
  await s.locator('.lf-reiter').getByText('Buch', { exact: true }).click();
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.ok((await texte())['A.md']!.includes(kopf));
  await s.evaluate(async () => { const { plugin, app } = window as any; await plugin.speichereNotiz(app.vault.getAbstractFileByPath('A.md'), { seite: 5, art: 'Gedanke', kapitel: '', text: 'Neu', datum: '2026-12-24', quelle: 'Q' }, []); });
  const danach = await texte();
  assert.equal(danach['Lesenotizen/A – Lesenotizen.md'], fremd);
  assert.match(danach['Lesenotizen/A – Lesenotizen 2.md']!, /Neu/);
  assert.deepEqual(fehler, []);
}
// Eine eigene Skala bei der Bewertung bleibt stehen. Fällt ein fertiges Buch wieder zurück, fällt auch das Fertig-Datum weg, das das Plugin gesetzt hat.
{
  const jetzt = new Date(Date.UTC(2026, 11, 24, 18));
  const { s, fehler, texte } = await seite({ 'A.md': BUCH.replace('seiten', 'bewertung: 8\nseiten').replace('[ ] Eins', '[x] Eins') }, [], { heimat: 'America/New_York' }, jetzt);
  const kopf = async () => (await texte())['A.md']!.split('---')[1]!;
  await s.locator('.lf-buch-name').getByText('A', { exact: true }).click();
  await s.evaluate(async () => { const { plugin } = window as any; const [g] = await plugin.ladeBuecher(); plugin.nachtragen(g, 'Zwei', 51); });
  await s.getByLabel('Bis Seite').fill('100');
  await s.getByLabel('Minuten', { exact: true }).fill('30');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await kopf(), /\nfertig: "2026-12-24"\n/);
  await s.locator('.lf-reiter').getByText('Buch', { exact: true }).click();
  await s.getByText('Bewerten', { exact: true }).click();
  await s.getByLabel('Fazit').fill('Lohnt sich');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await kopf(), /\nbewertung: 8\n[^]*\nfazit: "Lohnt sich"\n/);
  const wechsle = () => s.evaluate(async () => { const { plugin } = window as any; const [g] = await plugin.ladeBuecher(); await plugin.wechsleStatus(g.datei, g.buch.abschnitte[0], ' '); });
  await wechsle();
  assert.doesNotMatch(await kopf(), /fertig/);
  await s.getByText('Rückgängig').click();
  await s.waitForFunction(() => /\nfertig: "2026-12-24"\n/.test((window as any).texte['A.md']));
  assert.match((await texte())['A.md']!, /- \[x\] Eins/);
  await s.evaluate(async () => { const { plugin } = window as any; const [g] = await plugin.ladeBuecher(); await plugin.loescheSitzung(g.datei, g.buch.sitzungen.at(-1)); });
  assert.doesNotMatch(await kopf(), /fertig/);
  assert.equal(eintraege((await texte())['A.md']!).length, 1);
  assert.deepEqual(fehler, []);
}
// Umstieg von 0.16: Uhr und Entwurf aus data.json gelten weiter und sind nach dem Beenden überall weg.
{
  const start = Date.UTC(2026, 11, 24, 17), daten = { ...uhr('A.md'), buch: 'A.md', mass: 'proSeite', buchordner: 'Regal', entwurf: { pfad: 'A.md', text: 'Halber Gedanke' }, verschieden: [] };
  daten.uhr.start = start;
  const { s, fehler, texte } = await seite({ 'A.md': BUCH }, [], daten, new Date(start + 1500000));
  await s.locator('.lf-vier').getByText('Gedanke', { exact: true }).click();
  assert.equal(await s.getByLabel('Notiz', { exact: true }).inputValue(), 'Halber Gedanke');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await fertig(s, '20');
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(eintraege((await texte())['A.md']!).at(-1), '- 2026-12-24 12:00 | 25 min | S. 1–20 | Eins');
  const d = await s.evaluate(() => JSON.parse(localStorage.getItem('d')!));
  assert.deepEqual([d.uhr, d.entwurf, d.buchordner, d.heimat], [undefined, undefined, 'Regal', 'America/New_York']);
  assert.deepEqual(fehler, []);
}
await browser.close();
console.log('störungen ok');
