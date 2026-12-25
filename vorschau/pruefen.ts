import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { beispiel } from './beispiel.ts';
import { parseBuch } from '../src/kern.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
const text = beispiel('2026-12-24');
writeFileSync('Beispiel-Dogmatik.md', text);
const browser = await chromium.launch();
await Promise.all(['light', 'dark'].map(async (thema) => {
  const s = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  s.setDefaultTimeout(5000);
  const fehler: string[] = [];
  s.on('pageerror', (e: Error) => fehler.push(e.message));
  await s.route('http://test/', (r: any) => r.fulfill({ contentType: 'text/html', body: `<meta charset=utf8><style>
  *{box-sizing:border-box} .modal{max-height:760px;overflow:auto} body{margin:0;font:15px system-ui;color:var(--t);background:var(--b);--font-ui-smaller:12px;--font-ui-small:13px;--interactive-accent:#7c5cdb;--text-warning:#c80}
  .theme-light{--t:#222;--b:#fff;--background-primary:#fff;--background-secondary:#f3f3f3;--text-on-accent:#fff;--text-normal:#222;--text-muted:#666;--background-modifier-border:#ddd} .theme-dark{--t:#ddd;--b:#1e1e1e;--background-primary:#1e1e1e;--background-secondary:#2a2a2a;--text-on-accent:#fff;--text-normal:#ddd;--text-muted:#aaa;--background-modifier-border:#3a3a3a}
  body.theme-dark{color-scheme:dark} button{color:inherit;font:inherit;padding:6px 12px} select,input{font:inherit;padding:5px} #app{padding:12px}
  .modal{position:fixed;inset:60px 12px auto;background:var(--b);border:1px solid #888;border-radius:10px;padding:16px;z-index:9} .setting{display:flex;justify-content:space-between;margin:8px 0}
  ${readFileSync('styles.css', 'utf8')}</style><body class="theme-${thema}"><div id=app></div>` }));
  await s.clock.install({ time: new Date(2026, 11, 24, 21, 0) }); // unabhängig von der echten Uhrzeit
  await s.goto('http://test/');
  await s.addScriptTag({ path: 'vorschau/bundle.js' });
  await s.evaluate(async (t: string) => { const w = window as any; w.setze('Beispiel-Dogmatik.md', t); await w.starte(); }, text);
  await s.getByLabel('Buch', { exact: true }).selectOption('Beispiel-Dogmatik.md');
  await s.locator('.lf-karte-flaeche').waitFor();
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390, 'kein Querscrollen');
  await s.screenshot({ path: `vorschau/${thema}.png`, fullPage: true });
  const notiz = () => s.evaluate(() => (window as any).texte['Beispiel-Dogmatik.md']);

  // Karte antippen: Mitte des Buchs (S. 1–710) ist S. 356
  const f = (await s.locator('.lf-karte-flaeche').boundingBox())!;
  await s.mouse.click(f.x + f.width * (355.5 / 710), f.y + 20);
  assert.match(await s.locator('.lf-ablesung').first().innerText(), /^S\. 35[567], 4\.2 Zwei-Naturen-Lehre: \d/);
  await s.keyboard.press('PageDown');
  assert.match(await s.locator('.lf-ablesung').first().innerText(), /^S\. 36[567], 4\.2/);
  // Weiterlesen über eine Kapitelgrenze (6.3 endet auf S. 640)
  await s.getByText('Weiterlesen ab S. 613').waitFor();
  await s.getByText('Lesen', { exact: true }).click();
  await s.getByText('Beenden', { exact: true }).click();
  assert.equal(await s.getByLabel('Von Seite').inputValue(), '613');
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  // Notizen beim Lesen: Seite vorbelegt, Entwurf überlebt das Schließen, zweite Notiz wird davor einsortiert
  await s.locator('.lf-uhr').getByText('Notiz', { exact: true }).click();
  assert.equal(await s.getByLabel('Seite', { exact: true }).inputValue(), '613');
  await s.getByLabel('Notiz', { exact: true }).fill('Wie verhält sich das zu Luther?');
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  await s.locator('.lf-uhr').getByText('Notiz', { exact: true }).click();
  assert.equal(await s.getByLabel('Notiz', { exact: true }).inputValue(), 'Wie verhält sich das zu Luther?');
  await s.getByText('Frage', { exact: true }).click();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/notiz.png' });
  await s.getByText('Speichern und nächste').click();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Notiz]') as HTMLTextAreaElement).value === '');
  await s.getByText('Zitat', { exact: true }).click();
  await s.getByLabel('Seite', { exact: true }).fill('357');
  await s.getByLabel('Notiz', { exact: true }).fill('Wahrer Gott und wahrer Mensch.');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Lesenotizen (2)').waitFor();
  const [nt, bt] = await s.evaluate(() => [(window as any).texte['Lesenotizen/Beispiel-Dogmatik – Lesenotizen.md'], (window as any).texte['Beispiel-Dogmatik.md']]);
  assert.ok(nt.startsWith('---\nbuch: "[[Beispiel-Dogmatik]]"') && nt.indexOf('## S. 357 · Zitat · 4.2 Zwei-Naturen-Lehre') < nt.indexOf('## S. 613 · Frage · 6.3 Abendmahl') && nt.includes('(Beispiel-Dogmatik, S. 357)'));
  assert.match(bt, /lesenotizen: "\[\[Lesenotizen\/Beispiel-Dogmatik – Lesenotizen\]\]"/);
  assert.equal(await s.locator('.lf-notizmarke').count(), 2);
  await s.getByText('Wahrer Gott und wahrer Mensch.').click();
  assert.equal((await s.evaluate(() => (window as any).geoeffnet))[1].eState.line, nt.split('\n').findIndex((z: string) => z.startsWith('## S. 357')));
  await s.screenshot({ path: `vorschau/buch-${thema}.png`, fullPage: true });
  await s.getByText('Beenden', { exact: true }).click();
  await s.getByLabel('Minuten', { exact: true }).fill('38');
  await s.getByLabel('Bis Seite').fill('650');
  assert.match(await s.locator('.lf-verteilung').innerText(), /6\.3 Abendmahl: 28 Seiten, 28 min\s+7\.1 Tod und Auferstehung: 10 Seiten, 10 min/);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/dialog.png' });
  await s.getByText('Speichern').click();
  await s.getByText('Weiterlesen ab S. 651').waitFor();
  await s.getByLabel(/^6\.3 Abendmahl: gelesen/).waitFor(); // 597–640 jetzt vollständig
  await s.getByLabel(/^7\.1 .*: angefangen/).waitFor();
  // Status antippen
  await s.getByLabel(/^3\.2 Sünde: offen/).click();
  await s.getByLabel(/^3\.2 Sünde: angefangen/).waitFor();
  // Uhr starten, Obsidian "neu starten", beenden
  await s.getByLabel('Lesezeit für 3.2 Sünde starten').click();
  await s.locator('.lf-uhr').waitFor();
  await s.evaluate(async () => { const d = JSON.parse(localStorage.getItem('d')!); d.uhr.start -= 42 * 60000; localStorage.setItem('d', JSON.stringify(d)); await (window as any).plugin.onExternalSettingsChange(); });
  await s.waitForFunction(() => document.querySelector('.lf-uhr-zeit')?.textContent?.startsWith('0:42'));
  await s.getByText('Beenden', { exact: true }).click();
  assert.equal(await s.getByLabel('Minuten', { exact: true }).inputValue(), '42');
  await s.getByLabel('Von Seite').fill('280'); await s.getByLabel('Bis Seite').fill('270');
  await s.getByText('Speichern').click();
  assert.deepEqual(await s.evaluate(() => (window as any).hinweise.at(-1)), 'Die Seitenangabe passt nicht.');
  await s.getByLabel('Von Seite').fill('261');
  await s.getByText('Speichern').click();
  await s.locator('.lf-uhr').waitFor({ state: 'detached' });
  const n = parseBuch(await notiz()).sitzungen.at(-1)!;
  assert.deepEqual([n.minuten, n.seiten, n.abschnitt], [42, { von: 261, bis: 270 }, '§ 3 Schöpfung und Mensch › 3.2 Sünde']);
  await s.getByText('gelesen an 18 Tagen').waitFor();
  // Umschalten, neues Buch, Übersicht
  await s.getByLabel('Maß').selectOption('gesamt');
  await s.getByLabel('Menge').selectOption('seiten');
  await s.getByText(/30 Tage: \d+ Seiten/).waitFor();
  // Falsche ISBN, Buchdienste offline, dann Treffer mit Titelbild
  const hinweis = (text: string) => s.waitForFunction((x: string) => (window as any).hinweise.at(-1)?.includes(x), text);
  await s.getByText('Neues Buch', { exact: true }).click();
  await s.getByLabel('ISBN').fill('978-3-16-148410-1');
  await s.getByText('Suchen').click();
  await hinweis('stimmt nicht');
  await s.getByLabel('ISBN').fill('978-3-16-148410-0');
  await s.evaluate(() => { (window as any).antworten = { 'services.dnb': 'aus', 'openlibrary.org': 'aus' }; });
  await s.getByText('Suchen').click();
  await hinweis('nicht erreichbar');
  await s.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 450;
    const x = c.getContext('2d')!; x.fillStyle = '#27455c'; x.fillRect(0, 0, 300, 450); x.fillStyle = '#e8dcc0'; x.font = '32px serif'; x.fillText('Beispiel-Cover', 45, 200);
    const f = (tag: string, c: string, v: string) => `<datafield tag="${tag}"><subfield code="${c}">${v}</subfield></datafield>`;
    (window as any).antworten = { 'services.dnb': `<record type="Bibliographic">${f('100', 'a', 'Muster, Eva')}${f('245', 'a', 'Einführung: Theologie')}${f('300', 'a', 'XII, 320 S.')}</record>`,
      'covers.openlibrary': { bild: c.toDataURL('image/png').split(',')[1] } };
  });
  await s.getByText('Suchen').click();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Seiten]') as HTMLInputElement)?.value === '320');
  await s.getByText('Anlegen').click();
  await s.getByText('Anfangen mit S. 1').waitFor();
  assert.match(await s.evaluate(() => (window as any).texte['Bücher/Einführung Theologie.md']), /autor: "Muster, Eva"\nisbn: "9783161484100"\nseiten: 320\ntitelbild: "Titelbild 9783161484100.png"\n---[\s\S]*Ganzes Buch \(ab S\. 1\)/);
  // Andere Notizen im Vault lösen kein Neuzeichnen aus
  await s.waitForTimeout(500);
  await s.evaluate(() => { (document.querySelector('.lf') as any).firstChild.merker = 1; (window as any).setze('Tagebuch.md', '---\ntitel: "x"\n---\n- [ ] Einkaufen'); });
  await s.waitForTimeout(400);
  assert.equal(await s.evaluate(() => (document.querySelector('.lf') as any).firstChild.merker), 1);
  // Langes Inhaltsverzeichnis: alles kommt an, der Knopf bleibt in Reichweite
  await s.getByText('Neues Buch', { exact: true }).click();
  await s.getByLabel('Titel').fill('Langes Buch');
  await s.getByLabel('Kapitel', { exact: true }).fill(Array.from({ length: 42 }, (_, i) => `${i + 1}. On The Universal Benevolence of God Toward Fallen Men, as The First Principle of Salvation ${i * 40 + 1}`).join('\n'));
  await s.getByText('42 Kapitel erkannt').waitFor();
  assert.ok((await s.locator('.lf-vorschau').boundingBox())!.height < 60);
  const knopf = (await s.getByText('Anlegen').boundingBox())!;
  assert.ok(knopf.y + knopf.height <= 844, `Knopf bei ${knopf.y}`);
  await s.getByText('Anlegen').click();
  await s.getByText('Anfangen mit S. 1').waitFor();
  assert.equal(await s.evaluate(() => (window as any).texte['Bücher/Langes Buch.md'].match(/- \[ \]/g).length), 42);
  await s.getByText('Bearbeiten', { exact: true }).click();
  const sp = (await s.getByText('Speichern', { exact: true }).boundingBox())!;
  assert.ok(sp.y + sp.height <= 844, `Speichern bei ${sp.y}`);
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  // Scannen: ohne Schlüssel zum Kopieren, mit Schlüssel direkt; Fehler lassen das Feld unberührt
  const zu = () => s.evaluate(() => [...document.querySelectorAll('.modal')].at(-1)!.remove());
  await s.getByText('Neues Buch', { exact: true }).click();
  await s.getByLabel('Titel').fill('Gescannt');
  await s.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as any).kopiert = t; } } }));
  await s.getByText('Inhaltsverzeichnis scannen').click();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/scan-ohne.png' });
  assert.equal(await s.getByText('Fotos auswählen').count(), 0);
  await s.getByLabel('Umfang').selectOption('haupt');
  await s.getByText('Auftrag kopieren', { exact: true }).click();
  await hinweis('Kopiert');
  assert.match(await s.evaluate(() => (window as any).kopiert), /nur die Hauptkapitel/);
  await zu();
  await s.evaluate(() => (window as any).app.saveLocalStorage('lesefortschritt-claude-schluessel', 'sk-test'));
  await s.getByText('Inhaltsverzeichnis scannen').click();
  await s.getByLabel('Umfang').selectOption('alles');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/scan-mit.png' });
  let anfrage: any, gut = false;
  await s.route('https://api.anthropic.com/**', (q: any) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.request().method() === 'OPTIONS') return q.fulfill({ status: 200, headers: { ...headers, 'access-control-allow-headers': q.request().headers()['access-control-request-headers'] } });
    if (!gut) return q.fulfill({ status: 401, headers, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
    anfrage = { kopf: q.request().headers(), ...q.request().postDataJSON() };
    const usage = { input_tokens: 1, output_tokens: 1 };
    const liste = ['Einleitung 9\n# 1. Got', 'teslehre\nKapitelanfang 13\na. Trinität 17?\n2. Christologie 40\nEnde 90'];
    const ereignisse = [{ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      ...liste.map((text) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })),
      { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage }, { type: 'message_stop' }];
    return q.fulfill({ status: 200, headers: { ...headers, 'content-type': 'text/event-stream' }, body: ereignisse.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('') });
  });
  const foto = await s.evaluate(() => { const c = document.createElement('canvas'); c.width = 4032; c.height = 3024; c.getContext('2d')!.fillRect(0, 0, 99, 99); return c.toDataURL('image/jpeg').split(',')[1]; });
  const datei = (name: string, inhalt: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(inhalt, 'base64') });
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('kaputt.jpg', 'AAAA')]);
  await s.getByText('„kaputt.jpg“ lässt sich nicht').waitFor();
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('a.jpg', foto)]);
  await s.getByText('Schlüssel wird nicht angenommen').waitFor();
  assert.equal(await s.getByLabel('Kapitel', { exact: true }).inputValue(), '');
  gut = true;
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('a.jpg', foto), datei('b.jpg', foto)]);
  await s.getByText('4 Kapitel erkannt').waitFor();
  await s.getByText('Seite 17 war schlecht lesbar').waitFor();
  assert.equal(await s.locator('.modal').count(), 1);
  assert.deepEqual([anfrage.kopf.authorization, anfrage.model, anfrage.messages[0].content.map((c: any) => c.type).join()], ['Bearer sk-test', 'claude-opus-5-6', 'image,image,text']);
  assert.ok(!(await s.evaluate(() => localStorage.getItem('d')))!.includes('sk-test'), 'Schlüssel nicht in data.json');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/scan-fertig.png' });
  await s.getByText('Anlegen').click();
  await s.getByText('Anfangen mit S. 9').waitFor();
  assert.match(await s.evaluate(() => (window as any).texte['Bücher/Gescannt.md']), /seiten: 90[\s\S]*## 1\. Gotteslehre\n+- \[ \] Kapitelanfang \(ab S\. 13\)\n- \[ \] a\. Trinität \(ab S\. 17\)/);
  // Gleicher Titel wird nicht überschrieben
  await s.getByText('Neues Buch', { exact: true }).click();
  await s.getByLabel('Titel').fill('Einführung: Theologie');
  await s.getByText('Anlegen').click();
  await hinweis('Es gibt schon eine Notiz');
  await s.getByLabel('Titel').fill('Ethik: Band 1');
  await s.getByLabel('Kapitel', { exact: true }).fill('# Teil 1\nEinleitung ..... 9\nGotteslehre 33');
  await s.getByText('Gotteslehre: ab S. 33, Ende unklar').waitFor();
  await s.getByLabel('Seiten', { exact: true }).fill('120');
  await s.getByText('Einleitung: S. 9–32').waitFor();
  await s.getByText('Gotteslehre: S. 33–120').waitFor();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/neu.png' });
  await s.getByText('Anlegen').click();
  await s.getByText('Noch keine Lesezeit erfasst').first().waitFor();
  // Später ein Unterkapitel ergänzen
  await s.getByText('Ergänzen', { exact: true }).click();
  await s.getByLabel('Kapitel', { exact: true }).fill('Trinität 60\nEnde 110');
  await s.getByText('Trinität: S. 60–110').waitFor();
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('S. 60–110 · offen').waitFor();
  await s.getByText('S. 33–59 · offen').waitFor();
  // Bearbeiten: umbenennen, löschen, hinzufügen, ISBN; Lesezeit und laufende Uhr ziehen mit
  await s.getByLabel('Lesezeit für Gotteslehre nachtragen').click();
  await s.getByLabel('Minuten', { exact: true }).fill('20');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByLabel('Lesezeit für Gotteslehre starten').click();
  await s.locator('.lf-uhr').waitFor();
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.getByLabel('Titel', { exact: true }).fill('Ethik neu');
  await s.getByLabel('Überschrift').fill('Erster Teil');
  await s.getByLabel('Kapiteltitel').nth(1).fill('Von Gott');
  await s.getByLabel('Kapitel löschen').nth(2).click();
  await s.getByText('Kapitel hinzufügen').click();
  await s.getByLabel('Kapiteltitel').nth(3).fill('Kapitel 3');
  await s.getByLabel('Anfangsseite').nth(3).fill('90');
  await s.getByLabel('ISBN').fill('3-16-148410-X');
  await s.getByText('Suchen').click();
  await hinweis('Gefunden');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/bearbeiten.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.locator('.lf-uhr').getByText('Erster Teil › Von Gott').waitFor();
  const neu = await s.evaluate(() => (window as any).texte['Bücher/Ethik neu.md']);
  assert.match(neu, /autor: "Muster, Eva"[\s\S]*titelbild[\s\S]*## Erster Teil[\s\S]*- \[\/\] Von Gott \(ab S\. 33\)\n- \[ \] Kapitel 3 \(ab S\. 90\)[\s\S]*20 min \| – \| Erster Teil › Von Gott/);
  assert.doesNotMatch(neu, /Trinität/);
  // Pause steht still und übersteht einen Neustart; Nachfrage nach drei Stunden
  const uhrzeit = () => s.locator('.lf-uhr-zeit').innerText();
  const neustart = (min: number) => s.evaluate(async (m: number) => { const d = JSON.parse(localStorage.getItem('d')!); d.uhr.start -= m * 60000; localStorage.setItem('d', JSON.stringify(d)); await (window as any).plugin.onExternalSettingsChange(); }, min);
  const zurueck = () => s.evaluate(() => { (window as any).plugin.frageAb = 0; document.dispatchEvent(new Event('visibilitychange')); });
  await s.getByText('Pause', { exact: true }).click();
  await s.getByText('Pausiert ·').waitFor();
  await neustart(10);
  await s.waitForFunction(() => document.querySelector('.lf-uhr-zeit')?.textContent?.startsWith('0:10'));
  if (thema === 'light') await s.screenshot({ path: 'vorschau/pause.png' });
  const steht = await uhrzeit();
  await s.waitForTimeout(1300);
  assert.equal(await uhrzeit(), steht);
  await neustart(300);
  await zurueck();
  assert.equal(await s.locator('.modal').count(), 0, 'in der Pause keine Nachfrage');
  await s.getByText('Weiter', { exact: true }).click();
  await zurueck();
  await s.getByText('Liest du noch?').waitFor();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/nachfrage.png' });
  await zurueck();
  assert.equal(await s.locator('.modal').count(), 1);
  await s.getByText('Ja, weiter').click();
  await zurueck();
  assert.equal(await s.locator('.modal').count(), 0);
  await neustart(200);
  await zurueck();
  await s.getByText('Nein, beenden').click();
  await s.getByText('Die Uhr lief 8 h 30 min').waitFor();
  assert.equal(await s.getByLabel('Minuten', { exact: true }).inputValue(), '');
  await s.getByText('Verwerfen').click();
  // Statistik über alle Bücher
  await s.getByLabel('Buch', { exact: true }).selectOption('#statistik');
  await s.getByText('Lesezeit je Buch').waitFor();
  await s.getByText('Noch keine Themen vergeben').waitFor();
  assert.equal(await s.getByLabel('Thema', { exact: true }).count(), 0);
  // Themen vergeben: antippen, eintippen, abwählen
  const vergib = async (buch: string, tut: () => Promise<void>) => {
    await s.getByLabel('Buch', { exact: true }).selectOption({ label: buch });
    await s.getByText('Bearbeiten', { exact: true }).click();
    await tut();
    await s.getByText('Speichern', { exact: true }).click();
    await s.waitForFunction(() => !document.querySelector('.modal'));
  };
  const chip = (name: string) => s.locator('.lf-themen').getByText(name, { exact: true });
  await vergib('Beispiel-Dogmatik', async () => {
    await chip('Theologie').click();
    await chip('Roman').click();
    await chip('Roman').click();
    assert.equal(await s.getByLabel('Themen').inputValue(), 'Theologie');
    if (thema === 'light') await s.screenshot({ path: 'vorschau/themen.png' });
  });
  assert.match(await notiz(), /themen: \["Theologie"\]/);
  await vergib('Ethik neu', async () => { await s.getByLabel('Themen').fill('theologie, #Ethik,, Ethik'); });
  await s.evaluate(() => { const w = window as any; w.setze('Leben.md', `---\nlesebuch: true\nthemen: "Biografie"\nseiten: 200\n---\n- [ ] Jugend (ab S. 1)\n\n## Leseprotokoll\n- 2026-10-04 20:00 | 90 min | S. 1–30 | Jugend\n- 2026-12-20 20:00 | 30 min | S. 31–40 | Jugend`); });
  await s.getByLabel('Buch', { exact: true }).selectOption('#statistik');
  await s.getByText('Themen im Verlauf').waitFor();
  const rang = (karte: string) => s.locator('.lf-karte', { hasText: karte }).locator('.lf-rang').allInnerTexts();
  assert.deepEqual((await rang('Lesezeit je Thema')).map((x: string) => x.replace(/\s+/g, ' ').trim()), ['Theologie 17 h 25 min', 'Biografie 2 h', 'Ethik 20 min']);
  await s.getByLabel('Biografie, 10/2026: 1 h 30 min').click();
  await s.locator('.lf-ablesung', { hasText: 'Biografie, 10/2026' }).waitFor();
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/themen-${thema}.png`, fullPage: true });
  await s.locator('.lf-rang', { hasText: 'Biografie' }).click();
  await s.waitForFunction(() => /0 von 1[\s\S]*Lesezeit gesamt\s+2 h\s/.test((document.querySelector('.lf-kacheln') as HTMLElement)?.innerText));
  assert.equal((await rang('Lesezeit je Buch')).length, 1);
  assert.equal((await rang('Lesezeit je Thema')).length, 3);
  await s.getByLabel('Buch', { exact: true }).selectOption('');
  await s.getByText('Meine Bücher (1)').waitFor();
  await s.getByLabel('Thema', { exact: true }).selectOption('#ohne');
  await s.getByText('Meine Bücher (3)').waitFor();
  await s.getByLabel('Thema', { exact: true }).selectOption('');
  await s.evaluate(() => (window as any).setze('Leben.md', '')); // zählt ab hier nicht mehr mit
  await s.getByText('Meine Bücher (5)').waitFor();
  await s.getByLabel('Buch', { exact: true }).selectOption('#statistik');
  await s.getByText('Lesezeit je Buch').waitFor();
  assert.match(await s.locator('.lf-kacheln').innerText(), /0 von 5[\s\S]*Lesezeit gesamt\s+17 h 25 min/);
  assert.deepEqual(await s.locator('.lf-karte', { hasText: 'Lesezeit je Buch' }).locator('.lf-rang-name').allInnerTexts(), ['Beispiel-Dogmatik', 'Ethik neu']);
  await s.getByLabel('Verlauf').selectOption('monate');
  await s.getByText(/12 Monate: /).last().waitFor();
  assert.equal(await s.locator('.lf-spalte').count(), 12);
  await s.getByLabel('Verlauf').selectOption('tage');
  await s.waitForTimeout(100);
  await s.screenshot({ path: `vorschau/statistik-${thema}.png`, fullPage: true });
  // Katalog
  await s.getByLabel('Buch', { exact: true }).selectOption('');
  await s.locator('.lf-buch').nth(2).waitFor();
  assert.equal(await s.locator('.lf-buch img').count(), 2);
  assert.match(await s.locator('.lf-buch').first().innerText(), /Beispiel-Dogmatik/);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/katalog-${thema}.png` });
  await s.getByLabel('Reihenfolge').selectOption('titel');
  await s.locator('.lf-buch', { hasText: 'Einführung' }).getByText('Anfangen').click();
  await s.getByText('Lesezeit läuft').waitFor();
  assert.equal(await s.locator('.lf-buch .mod-cta').count(), 0);
  assert.deepEqual(fehler, []);
  console.log(thema, 'ok');
}));
await browser.close();
