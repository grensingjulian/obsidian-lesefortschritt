// Die Vorschau in Abschnitten mit je eigener Seite, damit sie nebeneinander laufen können. Die ersten vier bauen aufeinander auf:
// Jeder beginnt mit dem Vault, den der vorige hinterlässt. Der steht in staende.json, und der vorige prüft, dass er noch stimmt.
// Hat sich daran absichtlich etwas geändert: node vorschau/pruefen.ts neu
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { beispiel, bibelbeispiel } from './beispiel.ts';
import { parseBuch } from '../src/kern.ts';
import { EN } from '../src/englisch.ts';
const { chromium } = createRequire(import.meta.url)('playwright');
interface Stand { texte: Record<string, string>; speicher: Record<string, string>; bilder: string[] }
const text = beispiel('2026-12-24');
writeFileSync('Beispiel-Dogmatik.md', text.replace('lesebuch: true', 'lesebuch: true\nautor: "Muster, Eva"\nthemen: ["Theologie", "Dogmatik"]'));
const ANFANG: Stand = { texte: { 'Beispiel-Dogmatik.md': text }, speicher: { d: JSON.stringify({ pruefungen: [{ marke: 'prüfung/Früher', datum: '2027-05-05' }] }) }, bilder: [] };
const JETZT = new Date(2026, 11, 24, 21, 0);
const NEU = process.argv[2] === 'neu';
const STAENDE = 'vorschau/staende.json';
const staende: Record<string, Stand> = NEU ? {} : JSON.parse(readFileSync(STAENDE, 'utf8'));
const css = readFileSync('vorschau/obsidian.css', 'utf8') + readFileSync('styles.css', 'utf8');
const browser = await chromium.launch();

type Seite = Awaited<ReturnType<typeof seite>>;
const seite = async (thema: string, stand: Stand, breite = 390, hoehe = 844) => {
  const s = await browser.newPage({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2 });
  s.setDefaultTimeout(5000);
  const fehler: string[] = [];
  s.on('pageerror', (e: Error) => fehler.push(e.message));
  await s.route('http://test/', (r: any) => r.fulfill({ contentType: 'text/html', body: `<meta charset=utf8><style>${css}</style><body class="theme-${thema} ${breite < 600 ? 'is-mobile is-phone' : ''}"><div id=app class=view-content></div>` }));
  await s.clock.install({ time: JETZT }); // unabhängig von der echten Uhrzeit
  await s.goto('http://test/');
  await s.addScriptTag({ path: 'vorschau/bundle.js' });
  await s.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as any).kopiert = t; } } }));
  await s.evaluate(async (x: Stand) => {
    const w = window as any;
    for (const [n, v] of Object.entries(x.speicher)) localStorage.setItem(n, v);
    for (const [p, t] of Object.entries(x.texte)) w.setze(p, t);
    const c = document.createElement('canvas'); c.width = 300; c.height = 450;
    c.getContext('2d')!.fillStyle = '#27455c'; c.getContext('2d')!.fillRect(0, 0, 300, 450);
    for (const p of x.bilder) w.bilder[p] = c.toDataURL();
    await w.starte();
  }, stand);
  /** Zurück zur Übersicht, egal wo man ist, dann in den Bereich */
  const zuBereich = async (name: string) => {
    while (await s.locator('.lf-zurueck').count()) {
      const wohin = await s.locator('.lf-zurueck').textContent();
      await s.locator('.lf-zurueck').click();
      await s.waitForFunction((x: string) => document.querySelector('.lf-zurueck')?.textContent !== x, wohin);
    }
    await s.locator('.lf-reiter').getByText(name, { exact: true }).click();
    await s.locator('.lf-reiter [aria-current=true]', { hasText: name }).waitFor();
  };
  const zuBuch = async (name: string) => {
    await zuBereich('Bücher');
    await s.locator('.lf-buch-name').getByText(name, { exact: true }).click();
    await s.locator('.lf-zurueck').waitFor();
  };
  const reiter = async (name: string) => {
    await s.locator('.lf-reiter').getByText(name).click();
    await s.locator('.lf-reiter [aria-current=true]', { hasText: name }).waitFor();
  };
  const nachtragen = async (kapitel: string) => {
    await s.locator('.lf-kapitel', { hasText: kapitel }).click();
    await s.locator('.lf-mehr').getByText('Lesezeit nachtragen', { exact: true }).locator('visible=true').click();
  };
  const suchen = () => s.getByText('Suchen', { exact: true }).locator('visible=true').first().click();
  const mehr = () => s.locator('summary', { hasText: 'Mehr angeben' }).click();
  const notiz = () => s.evaluate(() => (window as any).texte['Beispiel-Dogmatik.md']);
  const hinweis = (text: string) => s.waitForFunction((x: string) => (window as any).hinweise.at(-1)?.includes(x), text);
  const oeffneNeues = async () => { await zuBereich('Bücher'); await s.getByLabel('Neues Buch anlegen').click(); };
  const zu = () => s.evaluate(() => [...document.querySelectorAll('.modal')].at(-1)!.remove());
  const foto = (): Promise<string> => s.evaluate(() => { const c = document.createElement('canvas'); c.width = 4032; c.height = 3024; c.getContext('2d')!.fillRect(0, 0, 99, 99); return c.toDataURL('image/jpeg').split(',')[1]; });
  const datei = (name: string, inhalt: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(inhalt, 'base64') });
  /** Beide Buchdienste kennen „Einführung: Theologie“ mit Titelbild. */
  const buchdienste = () => s.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 450;
    const x = c.getContext('2d')!; x.fillStyle = '#27455c'; x.fillRect(0, 0, 300, 450); x.fillStyle = '#e8dcc0'; x.font = '32px serif'; x.fillText('Beispiel-Cover', 45, 200);
    const f = (tag: string, c: string, v: string) => `<datafield tag="${tag}"><subfield code="${c}">${v}</subfield></datafield>`;
    (window as any).antworten = { 'services.dnb': `<record type="Bibliographic">${f('100', 'a', 'Muster, Eva')}${f('245', 'a', 'Einführung: Theologie')}${f('250', 'a', '2. Aufl.')}<datafield tag="264"><subfield code="a">Tübingen</subfield><subfield code="b">Mohr Siebeck</subfield><subfield code="c">2021</subfield></datafield>${f('300', 'a', 'XII, 320 S.')}</record>`,
      'covers.openlibrary': { bild: c.toDataURL('image/png').split(',')[1] } };
  });
  const breit = () => s.evaluate(() => document.documentElement.scrollWidth);
  return { s, thema, fehler, breit, suchen, zuBereich, zuBuch, reiter, nachtragen, mehr, notiz, hinweis, oeffneNeues, zu, foto, datei, buchdienste };
};

const lesen = async ({ s, thema, suchen, zuBuch, reiter, mehr, notiz, hinweis, oeffneNeues, zu, buchdienste }: Seite) => {
  await s.locator('.lf-reiter').waitFor();
  await s.waitForTimeout(400); // Der übernommene Leseplan löst noch ein Neuzeichnen aus
  await zuBuch('Beispiel-Dogmatik');
  await s.locator('.lf-karte-flaeche').waitFor();
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390, 'kein Querscrollen');
  await s.screenshot({ path: `vorschau/${thema}.png`, fullPage: true });
  // Karte antippen: Mitte des Buchs (S. 1–710) ist S. 356
  const f = (await s.locator('.lf-karte-flaeche').boundingBox())!;
  await s.mouse.click(f.x + f.width * (355.5 / 710), f.y + 20);
  assert.equal(await s.locator('.lf-legende').count(), 0, 'über den Kapiteln nur der Streifen');
  assert.match(await s.locator('.lf-ablesung').first().innerText(), /^S\.\s35[567], 4\.2 Zwei-Naturen-Lehre: \d/);
  await s.keyboard.press('PageDown');
  assert.match(await s.locator('.lf-ablesung').first().innerText(), /^S\.\s36[567], 4\.2/);
  // Weiterlesen über eine Kapitelgrenze (6.3 endet auf S. 640)
  await s.getByText('Ab S. 613 lesen').click();
  await s.getByText('6.3 Abendmahl · ab S. 613').waitFor();
  assert.equal(await s.locator('.lf-reiter').count(), 0, 'beim Lesen nichts anderes');
  await s.screenshot({ path: `vorschau/lesen-${thema}.png` });
  await s.getByText('Beenden', { exact: true }).click();
  assert.equal(await s.getByLabel('Bis Seite').evaluate((x: Element) => x === document.activeElement), true);
  assert.equal(await s.getByLabel('Datum').isVisible(), false);
  // Gerade erst gestartet: Verwerfen ist der Vorschlag, und nichts sieht schon ausgefüllt aus
  await s.getByText('Das war weniger als eine Minute').waitFor();
  assert.equal(await s.locator('.modal .mod-cta').innerText(), 'Verwerfen');
  assert.equal(await s.getByLabel('Bis Seite').getAttribute('placeholder'), 'zuletzt gelesen');
  await mehr();
  assert.equal(await s.getByLabel('Von Seite').inputValue(), '613');
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  // Notizen beim Lesen: Seite vorbelegt, Entwurf überlebt das Schließen, zweite Notiz wird davor einsortiert
  await s.locator('.lf-vier').getByText('Gedanke', { exact: true }).click();
  assert.equal(await s.getByLabel('Seite', { exact: true }).inputValue(), '613');
  await s.getByLabel('Notiz', { exact: true }).fill('Wie verhält sich das zu Luther?');
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  await s.locator('.lf-vier').getByText('Gedanke', { exact: true }).click();
  assert.equal(await s.getByLabel('Notiz', { exact: true }).inputValue(), 'Wie verhält sich das zu Luther?');
  await s.locator('.modal').getByText('Frage', { exact: true }).click();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/notiz.png' });
  await s.getByText('Speichern und nächste').click();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Notiz]') as HTMLTextAreaElement).value === '');
  await s.locator('.modal').getByText('Zitat', { exact: true }).click();
  await s.getByLabel('Seite', { exact: true }).fill('357');
  await s.getByLabel('Notiz', { exact: true }).fill('Wahrer Gott und wahrer Mensch.');
  await s.getByLabel('Bibelstelle').fill('Joh 1,14');
  await s.getByLabel('Stichworte').fill('Freier Wille, Gnade');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/notiz2.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  // Die Knöpfe beim Lesen wählen die Art vor, „Foto“ öffnet gleich die Bildauswahl
  await s.locator('.lf-vier').getByText('Zitat', { exact: true }).click();
  await s.locator('.modal [aria-pressed=true]', { hasText: 'Zitat' }).waitFor();
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  const auswahl = s.waitForEvent('filechooser');
  await s.locator('.lf-vier').getByText('Foto', { exact: true }).click();
  await auswahl;
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  // Zurück zum Buch, die Uhr läuft in der Zeile oben weiter
  await s.locator('.lf-zurueck').click();
  await s.locator('.lf-uhr').waitFor();
  await reiter('Notizen');
  await s.getByText('Lesenotizen (2)').waitFor();
  const [nt, bt] = await s.evaluate(() => [(window as any).texte['Lesenotizen/Beispiel-Dogmatik – Lesenotizen.md'], (window as any).texte['Beispiel-Dogmatik.md']]);
  assert.ok(nt.startsWith('---\nbuch: "[[Beispiel-Dogmatik]]"') && nt.indexOf('## S. 357 · Zitat · 4.2 Zwei-Naturen-Lehre') < nt.indexOf('## S. 613 · Frage · 6.3 Abendmahl') && nt.includes('(Beispiel-Dogmatik, S. 357)'));
  assert.match(bt, /lesenotizen: "\[\[Lesenotizen\/Beispiel-Dogmatik – Lesenotizen\]\]"/);
  await reiter('Verlauf');
  await s.getByText('▾ Lesenotiz auf dieser Seite').waitFor();
  assert.equal(await s.locator('.lf-notizmarke').count(), 2);
  await s.screenshot({ path: `vorschau/verlauf-${thema}.png`, fullPage: true });
  await reiter('Notizen');
  await s.getByText('Wahrer Gott und wahrer Mensch.').click();
  assert.equal((await s.evaluate(() => (window as any).geoeffnet))[1].eState.line, nt.split('\n').findIndex((z: string) => z.startsWith('## S. 357')));
  await s.screenshot({ path: `vorschau/buch-${thema}.png`, fullPage: true });
  await s.locator('.lf-uhr').click();
  await s.getByText('Beenden', { exact: true }).click();
  await mehr();
  await s.getByLabel('Minuten', { exact: true }).fill('38');
  await s.getByLabel('Bis Seite').fill('650');
  assert.match(await s.locator('.lf-verteilung').innerText(), /6\.3 Abendmahl: 28\sSeiten, 28\smin\s+7\.1 Tod und Auferstehung: 10\sSeiten, 10\smin/);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/dialog.png' });
  await s.getByText('Speichern').click();
  await s.getByText('Ab S. 651 lesen').waitFor();
  await reiter('Kapitel');
  await s.getByLabel(/^6\.3 Abendmahl: gelesen/).waitFor(); // 597–640 jetzt vollständig
  await s.getByLabel(/^7\.1 .*: angefangen/).waitFor();
  // Status antippen und zurücknehmen
  await s.getByLabel(/^3\.2 Sünde: offen/).click();
  await s.getByLabel(/^3\.2 Sünde: angefangen/).waitFor();
  await hinweis('Angefangen: 3.2 Sünde');
  await s.getByText('Rückgängig').click();
  await s.getByLabel(/^3\.2 Sünde: offen/).click();
  await s.getByLabel(/^3\.2 Sünde: angefangen/).waitFor();
  assert.equal(await s.locator('.notice').count(), 1);
  // Mit der Tastatur bleibt der Fokus nach dem Neuzeichnen auf demselben Kreis
  await s.getByLabel(/^3\.2 Sünde: angefangen/).focus();
  await s.keyboard.press('Enter');
  await s.waitForFunction(() => /^3\.2 Sünde: gelesen/.test(document.activeElement?.getAttribute('aria-label') ?? ''));
  await s.getByText('Rückgängig').click();
  await s.getByLabel(/^3\.2 Sünde: angefangen/).waitFor();
  // Uhr starten, Obsidian "neu starten", beenden
  await s.getByLabel('Lesezeit für 3.2 Sünde starten').click();
  await s.locator('.lf-lesen').waitFor();
  await s.evaluate(async () => { const { plugin } = window as any; plugin.daten.uhr.start -= 42 * 60000; await plugin.sichere(); await plugin.onExternalSettingsChange(); });
  await s.waitForFunction(() => document.querySelector('.lf-uhr-zeit')?.textContent?.startsWith('42:'));
  await s.getByText('Beenden', { exact: true }).click();
  await mehr();
  assert.equal(await s.getByLabel('Minuten', { exact: true }).inputValue(), '42');
  await s.getByLabel('Von Seite').fill('280'); await s.getByLabel('Bis Seite').fill('270');
  await s.getByText('Speichern').click();
  assert.deepEqual(await s.evaluate(() => (window as any).hinweise.at(-1)), 'Die Seitenangabe passt nicht.');
  await s.getByLabel('Von Seite').fill('261');
  await s.getByText('Speichern').click();
  await s.locator('.lf-lesen').waitFor({ state: 'detached' });
  const n = parseBuch(await notiz()).sitzungen.at(-1)!;
  assert.deepEqual([n.minuten, n.seiten, n.abschnitt], [42, { von: 261, bis: 270 }, '§ 3 Schöpfung und Mensch › 3.2 Sünde']);
  // Umschalten, neues Buch, Übersicht
  await s.getByLabel('Maß').selectOption('gesamt');
  await reiter('Verlauf');
  await s.getByText('gelesen an 18 Tagen').waitFor();
  await s.getByLabel('Menge').selectOption('seiten');
  await s.getByText(/30 Tage: \d+\sSeiten/).waitFor();
  // Falsche ISBN, Buchdienste offline, dann Treffer mit Titelbild
  await oeffneNeues();
  await s.getByLabel('ISBN').fill('978-3-16-148410-1');
  await suchen();
  await hinweis('stimmt nicht');
  await s.getByLabel('ISBN').fill('978-3-16-148410-0');
  await s.evaluate(() => { (window as any).antworten = { 'services.dnb': 'aus', 'openlibrary.org': 'aus' }; });
  await suchen();
  await hinweis('nicht erreichbar');
  await buchdienste();
  await suchen();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Seiten]') as HTMLInputElement)?.value === '320');
  await s.getByText('Anlegen').click();
  await s.getByText('Ab S. 1 lesen').waitFor();
  assert.match(await s.evaluate(() => (window as any).texte['Bücher/Einführung Theologie.md']), /autor: "Muster, Eva"\nisbn: "9783161484100"\nseiten: 320\ntitelbild: "Titelbild 9783161484100.png"\nauflage: "2. Aufl."\nort: "Tübingen"\nverlag: "Mohr Siebeck"\njahr: "2021"\n---[\s\S]*Ganzes Buch \(ab S\. 1\)/);
  // Andere Notizen im Vault lösen kein Neuzeichnen aus
  await s.waitForTimeout(500);
  await s.evaluate(() => { (document.querySelector('.lf') as any).firstChild.merker = 1; (window as any).setze('Tagebuch.md', '---\ntitel: "x"\n---\n- [ ] Einkaufen'); });
  await s.waitForTimeout(400);
  assert.equal(await s.evaluate(() => (document.querySelector('.lf') as any).firstChild.merker), 1);
};

const anlegen = async ({ s, thema, suchen, reiter, nachtragen, hinweis, oeffneNeues, zu, foto, datei, buchdienste }: Seite) => {
  await buchdienste();
  // Langes Inhaltsverzeichnis: alles kommt an, der Knopf bleibt in Reichweite
  await oeffneNeues();
  await s.getByLabel('Titel', { exact: true }).fill('Langes Buch');
  await s.getByLabel('Kapitel', { exact: true }).fill(Array.from({ length: 42 }, (_, i) => `${i + 1}. On The Universal Benevolence of God Toward Fallen Men, as The First Principle of Salvation ${i * 40 + 1}`).join('\n'));
  await s.getByText('42 Kapitel erkannt').waitFor();
  assert.ok((await s.locator('.lf-vorschau').boundingBox())!.height < 60);
  const knopf = (await s.getByText('Anlegen').boundingBox())!;
  assert.ok(knopf.y + knopf.height <= 844, `Knopf bei ${knopf.y}`);
  await s.getByText('Anlegen').click();
  await s.getByText('Ab S. 1 lesen').waitFor();
  assert.equal(await s.evaluate(() => (window as any).texte['Bücher/Langes Buch.md'].match(/- \[ \]/g).length), 42);
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  const sp = (await s.getByText('Speichern', { exact: true }).boundingBox())!;
  assert.ok(sp.y + sp.height <= 844, `Speichern bei ${sp.y}`);
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  // Scannen: ohne Schlüssel zum Kopieren, mit Schlüssel direkt; Fehler lassen das Feld unberührt
  await oeffneNeues();
  await s.getByLabel('Titel', { exact: true }).fill('Gescannt');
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
  const bild = await foto();
  let anfrage: any, gut = false, antwort = ['Einleitung 9\n# 1. Got', 'teslehre\n1. Gotteslehre 13\na. Trinität 17?\n2. Christologie 40\nEnde 90'];
  await s.route('https://api.anthropic.com/**', (q: any) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.request().method() === 'OPTIONS') return q.fulfill({ status: 200, headers: { ...headers, 'access-control-allow-headers': q.request().headers()['access-control-request-headers'] } });
    if (!gut) return q.fulfill({ status: 401, headers, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
    anfrage = { kopf: q.request().headers(), ...q.request().postDataJSON() };
    const usage = { input_tokens: 1, output_tokens: 1 };
    const ereignisse = [{ type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      ...antwort.map((text) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })),
      { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage }, { type: 'message_stop' }];
    return q.fulfill({ status: 200, headers: { ...headers, 'content-type': 'text/event-stream' }, body: ereignisse.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('') });
  });
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('kaputt.jpg', 'AAAA')]);
  await s.getByText('„kaputt.jpg“ lässt sich nicht').waitFor();
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('a.jpg', bild)]);
  await s.getByText('Schlüssel wird nicht angenommen').waitFor();
  assert.equal(await s.getByLabel('Kapitel', { exact: true }).inputValue(), '');
  gut = true;
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('a.jpg', bild), datei('b.jpg', bild)]);
  await s.getByText('4 Kapitel erkannt').waitFor();
  await s.getByText('Seite 17 war schlecht lesbar').waitFor();
  assert.equal(await s.locator('.modal').count(), 1);
  assert.deepEqual([anfrage.kopf.authorization, anfrage.model, anfrage.messages[0].content.map((c: any) => c.type).join()], ['Bearer sk-test', 'claude-opus-5-6', 'image,image,text']);
  assert.ok(!(await s.evaluate(() => localStorage.getItem('d')))!.includes('sk-test'), 'Schlüssel nicht in data.json');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/scan-fertig.png' });
  await s.getByText('Anlegen').click();
  await s.getByText('Ab S. 9 lesen').waitFor();
  assert.match(await s.evaluate(() => (window as any).texte['Bücher/Gescannt.md']), /seiten: 90[\s\S]*## 1\. Gotteslehre\n+- \[ \] 1\. Gotteslehre \(ab S\. 13\)\n- \[ \] a\. Trinität \(ab S\. 17\)/);
  // Zitat aus Foto, Bild anhängen, Definition, Weitergeben
  antwort = ['Allein aus Glau', 'ben.\nSeite 17'];
  await reiter('Notizen');
  await s.getByText('Neue Notiz', { exact: true }).click();
  await s.getByLabel('Notiz', { exact: true }).fill('Vorher');
  await s.getByText('Zitat aus Foto', { exact: true }).click();
  await s.getByLabel('Fotos', { exact: true }).waitFor({ state: 'attached' });
  if (thema === 'light') await s.screenshot({ path: 'vorschau/zitat.png' });
  await s.getByLabel('Fotos', { exact: true }).setInputFiles([datei('a.jpg', bild)]);
  await s.waitForFunction(() => (document.querySelector('[aria-label=Notiz]') as HTMLTextAreaElement).value === 'Vorher\nAllein aus Glauben.');
  assert.equal(await s.getByLabel('Seite', { exact: true }).inputValue(), '17');
  assert.match(anfrage.messages[0].content[1].text, /wortgetreu/);
  await s.getByText('Speichern und nächste').click();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Notiz]') as HTMLTextAreaElement).value === '');
  await s.getByText('Definition', { exact: true }).click();
  await s.getByLabel('Notiz', { exact: true }).fill('Perichorese\nWechselseitige Durchdringung der göttlichen Personen.');
  await s.getByLabel('Bilder', { exact: true }).setInputFiles([datei('a.jpg', bild), datei('b.jpg', bild)]);
  await s.getByLabel('Bild 2 entfernen').click();
  await s.getByLabel('Bild 2 entfernen').waitFor({ state: 'detached' });
  if (thema === 'light') await s.screenshot({ path: 'vorschau/definition.png' });
  const fuss = (await s.getByText('Speichern', { exact: true }).boundingBox())!;
  assert.ok(fuss.y + fuss.height <= 844, `Speichern bei ${fuss.y}`);
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Lesenotizen (2)').waitFor();
  const gescannt = await s.evaluate(() => (window as any).texte['Lesenotizen/Gescannt – Lesenotizen.md']);
  assert.ok(/\*\*Perichorese\*\*\nWechsel.*\n\n!\[\[Gescannt 2026-12-24\.jpg\]\]/.test(gescannt) && gescannt.includes('> Allein aus Glauben.'), gescannt);
  await s.locator('.lf-notizbild').waitFor();
  await s.screenshot({ path: `vorschau/notizbild-${thema}.png`, fullPage: true });
  await reiter('Buch');
  await s.getByText('Weitergeben', { exact: true }).click();
  await s.getByText('Karteikarten (1)').waitFor();
  await s.getByText('Zitate', { exact: true }).click();
  assert.doesNotMatch(await s.getByLabel('Zusammenfassung').inputValue(), /Zitate/);
  await s.screenshot({ path: `vorschau/weitergeben-${thema}.png` });
  await s.getByText('Karten speichern').click();
  await hinweis('Gespeichert: Lesenotizen/Gescannt – Karteikarten 2026-12-24.txt');
  await s.getByText('Als Notiz speichern', { exact: true }).click();
  await hinweis('Zusammenfassung 2026-12-24.md');
  await s.getByText('Als Notiz speichern', { exact: true }).click();
  await hinweis('Zusammenfassung 2026-12-24 2.md');
  assert.match(await s.evaluate(() => (window as any).texte['Lesenotizen/Gescannt – Zusammenfassung 2026-12-24.md']), /^# Gescannt\n[\s\S]*!\[\[Gescannt/);
  await s.getByText('BibTeX kopieren').click();
  await hinweis('Kopiert');
  assert.match(await s.evaluate(() => (window as any).kopiert), /^@book\{gescannt,/);
  await zu();
  // Gleicher Titel wird nicht überschrieben
  await oeffneNeues();
  await s.getByLabel('Titel', { exact: true }).fill('Einführung: Theologie');
  await s.getByText('Anlegen').click();
  await hinweis('Es gibt schon eine Notiz');
  await s.getByLabel('Titel', { exact: true }).fill('Ethik: Band 1');
  await s.getByLabel('Kapitel', { exact: true }).fill('# Teil 1\nEinleitung ..... 9\nGotteslehre 33');
  await s.getByText('Gotteslehre: ab S. 33, Ende unklar').waitFor();
  await s.getByLabel('Seiten', { exact: true }).fill('120');
  await s.getByText('Einleitung: S. 9–32').waitFor();
  await s.getByText('Gotteslehre: S. 33–120').waitFor();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/neu.png' });
  await s.getByText('Anlegen').click();
  await s.getByText('Ab S. 9 lesen').waitFor();
  // Später ein Unterkapitel ergänzen
  await s.getByText('Kapitel ergänzen', { exact: true }).click();
  await s.getByLabel('Kapitel', { exact: true }).fill('Trinität 60\nEnde 110');
  await s.getByText('Trinität: S. 60–110').waitFor();
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('S. 60–110').waitFor();
  await s.getByText('S. 33–59').waitFor();
  // Bearbeiten: umbenennen, löschen, hinzufügen, ISBN; Lesezeit und laufende Uhr ziehen mit
  await nachtragen('Gotteslehre');
  await s.getByLabel('Minuten', { exact: true }).fill('20');
  // Ohne Seite erst beim zweiten Tipp
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Bis zu welcher Seite');
  assert.doesNotMatch(await s.evaluate(() => (window as any).texte['Bücher/Ethik Band 1.md']), /20 min/);
  assert.equal(await s.getByLabel('Bis Seite').evaluate((x: Element) => x === document.activeElement), true);
  await s.getByText('Ohne Seite speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('20 min', { exact: true }).waitFor();
  await s.getByLabel('Lesezeit für Gotteslehre starten').click();
  await s.locator('.lf-zurueck').click();
  await s.locator('.lf-uhr').waitFor();
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.getByLabel('Titel', { exact: true }).fill('Ethik neu');
  await s.getByLabel('Überschrift').fill('Erster Teil');
  await s.getByLabel('Kapiteltitel').nth(1).fill('Von Gott');
  await s.getByLabel('Kapitel löschen').nth(2).click();
  await s.getByText('Kapitel hinzufügen').click();
  await s.getByLabel('Kapiteltitel').nth(3).fill('Kapitel 3');
  await s.getByLabel('Anfangsseite').nth(3).fill('90');
  await s.getByLabel('ISBN').fill('3-16-148410-X');
  await suchen();
  await hinweis('Gefunden');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/bearbeiten.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.locator('.lf-uhr').click();
  await s.getByText('Von Gott · ab S. 33').waitFor();
  const neu = await s.evaluate(() => (window as any).texte['Bücher/Ethik neu.md']);
  assert.match(neu, /autor: "Muster, Eva"[\s\S]*titelbild[\s\S]*## Erster Teil[\s\S]*- \[\/\] Von Gott \(ab S\. 33\)\n- \[ \] Kapitel 3 \(ab S\. 90\)[\s\S]*20 min \| – \| Erster Teil › Von Gott/);
  assert.doesNotMatch(neu, /Trinität/);
  // Pause steht still und übersteht einen Neustart; Nachfrage nach drei Stunden
  const uhrzeit = () => s.locator('.lf-uhr-zeit').innerText();
  const neustart = (min: number) => s.evaluate(async (m: number) => { const { plugin } = window as any; plugin.daten.uhr.start -= m * 60000; await plugin.sichere(); await plugin.onExternalSettingsChange(); }, min);
  const zurueck = () => s.evaluate(() => { (window as any).plugin.frageAb = 0; document.dispatchEvent(new Event('visibilitychange')); });
  await s.getByText('Pause', { exact: true }).click();
  await s.getByText('Pausiert', { exact: true }).waitFor();
  await neustart(10);
  await s.waitForFunction(() => document.querySelector('.lf-uhr-zeit')?.textContent?.startsWith('10:'));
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
  await s.getByText('Verwerfen', { exact: true }).click();
  await s.getByText('Wirklich verwerfen?').click();
  await s.locator('.lf-lesen').waitFor({ state: 'detached' });
};

const statistik = async ({ s, thema, suchen, zuBereich, zuBuch, reiter, nachtragen, mehr, notiz, hinweis, oeffneNeues }: Seite) => {
  // Statistik über alle Bücher
  await zuBereich('Statistik');
  await s.getByText('Lesezeit je Buch').waitFor();
  await s.getByText('Noch keine Themen vergeben').waitFor();
  assert.equal(await s.getByLabel('Thema', { exact: true }).count(), 0);
  // Themen vergeben: antippen, eintippen, abwählen
  const vergib = async (buch: string, tut: () => Promise<void>) => {
    await zuBuch(buch);
    await reiter('Buch');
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
  await zuBereich('Statistik');
  await s.locator('.lf-karte', { hasText: 'Lesezeit je Thema' }).getByText('Biografie').waitFor();
  await s.waitForTimeout(500); // Das neue Buch löst noch ein Neuzeichnen aus
  const rang = (karte: string) => s.locator('.lf-karte', { hasText: karte }).locator('.lf-rang').allInnerTexts();
  assert.deepEqual((await rang('Lesezeit je Thema')).map((x: string) => x.replace(/\s+/g, ' ').trim()), ['Theologie 17 h 25 min', 'Biografie 2 h', 'Ethik 20 min']);
  await s.getByText('Themen im Verlauf').click();
  await s.locator('.lf-themenraster .lf-zelle').nth(12 + 9).click(); // zweite Zeile, Oktober
  await s.getByText('Biografie, 10/2026: 1 h 30 min', { exact: true }).waitFor();
  // Mit der Tastatur ist das Diagramm ein einziger Halt
  await s.getByLabel('Lesezeit je Thema und Monat').focus();
  await s.keyboard.press('ArrowRight');
  await s.getByText('Biografie, 11/2026: 0 min', { exact: true }).waitFor();
  await s.keyboard.press('ArrowUp');
  await s.getByText(/^Theologie, 11\/2026: /).waitFor();
  assert.equal(await s.locator('.lf-themenraster [tabindex]').count(), 0);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/themen-${thema}.png`, fullPage: true });
  await s.locator('.lf-rang', { hasText: 'Biografie' }).click();
  await s.waitForFunction(() => /Lesezeit gesamt\s+2\sh\s[\s\S]*Bücher fertig\s+0\s+von 1\s/.test((document.querySelector('.lf-kacheln') as HTMLElement)?.innerText));
  assert.equal((await rang('Lesezeit je Buch')).length, 1);
  assert.equal((await rang('Lesezeit je Thema')).length, 3);
  await zuBereich('Bücher');
  await s.getByText('Meine Bücher (1)').waitFor();
  await s.getByText('Filter: Biografie').click();
  await s.getByLabel('Thema', { exact: true }).selectOption('#ohne');
  await s.getByText('Meine Bücher (3)').waitFor();
  await s.getByLabel('Thema', { exact: true }).selectOption('');
  await s.evaluate(() => (window as any).setze('Leben.md', '')); // zählt ab hier nicht mehr mit
  await s.getByText('Meine Bücher (5)').waitFor();
  await zuBereich('Statistik');
  await s.getByText('Lesezeit je Buch').waitFor();
  assert.match(await s.locator('.lf-kacheln').innerText(), /Lesezeit gesamt\s+17\sh\s25\smin[\s\S]*Bücher fertig\s+0\s+von 5\s/);
  assert.deepEqual(await s.locator('.lf-karte', { hasText: 'Lesezeit je Buch' }).locator('.lf-rang-name').allInnerTexts(), ['Beispiel-Dogmatik', 'Ethik neu']);
  await s.getByLabel('Verlauf').selectOption('monate');
  await s.getByText(/12 Monate: /).last().waitFor();
  assert.equal(await s.locator('.lf-spalte').count(), 12);
  await s.getByLabel('Verlauf').selectOption('tage');
  await s.waitForTimeout(100);
  await s.screenshot({ path: `vorschau/statistik-${thema}.png`, fullPage: true });
  // Lesezeit im Protokoll ändern, dann löschen
  await zuBuch('Ethik neu');
  await reiter('Verlauf');
  await s.getByText(/Leseprotokoll \(/).click();
  await s.getByLabel(/Lesezeit vom .* ändern/).first().click();
  assert.equal(await s.getByLabel('Minuten', { exact: true }).inputValue(), '20');
  await s.getByLabel('Minuten', { exact: true }).fill('25');
  await s.getByLabel('Von Seite').fill('40');
  await s.getByLabel('Bis Seite').fill('44');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/aendern.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Ab S. 45 lesen').waitFor();
  const ethik = () => s.evaluate(() => (window as any).texte['Bücher/Ethik neu.md'] as string);
  assert.match(await ethik(), /25 min \| S\. 40–44 \| Erster Teil › Von Gott/);
  // Lesestatus und Bewertung
  await reiter('Buch');
  await s.getByLabel('Lesestatus').selectOption('Fertig');
  await s.getByText('Fertig am 24.12.2026').waitFor();
  await s.getByText('Bewerten', { exact: true }).click();
  await s.getByLabel('5 Sterne').click();
  await s.getByLabel('4 Sterne').click();
  await s.getByLabel('Fertig am').fill('2026-12-23');
  await s.getByLabel('Fazit').fill('Klar: gut\nlesbar.');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/bewerten.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Fertig am 23.12.2026').waitFor();
  assert.match(await ethik(), /lesestatus: "Fertig"\nfertig: "2026-12-23"\nbewertung: 4\nfazit: "Klar: gut lesbar\."/);
  await s.screenshot({ path: `vorschau/stand-${thema}.png`, fullPage: true });
  await reiter('Verlauf');
  // Was aufgeklappt war, bleibt es
  await s.getByLabel(/Lesezeit vom .* ändern/).first().click();
  await s.getByText('Löschen', { exact: true }).click();
  await s.getByText('Wirklich löschen?').click();
  await s.waitForFunction(() => !(window as any).texte['Bücher/Ethik neu.md'].includes('25 min'));
  // Von Hand auf „Fertig“ gesetzt: kein Fortschritt von wenigen Prozent und keine Aufforderung zum Weiterlesen
  assert.equal(await s.locator('.lf-held .lf-stand').textContent(), 'Fertig gelesen');
  await s.locator('.lf-held').getByText('Noch einmal lesen').waitFor();
  assert.doesNotMatch(await ethik(), /25 min/);
  assert.match(await ethik(), /- \[ \] Von Gott/);
  // E-Book in Prozent
  await oeffneNeues();
  await s.getByLabel('Titel', { exact: true }).fill('Digital');
  await s.getByLabel('Art', { exact: true }).selectOption('E-Book');
  assert.equal(await s.getByLabel('Seiten', { exact: true }).isVisible(), false);
  await s.getByLabel('Kapitel', { exact: true }).fill('Anfang 1\nMitte 40%\nNachwort');
  await s.getByText('Mitte: 40–100 %').waitFor();
  await s.getByText('Nachwort: ohne Angabe').waitFor();
  await s.getByText('Anlegen').click();
  await s.getByText('Ab 1 % lesen').waitFor();
  await s.getByText('Lesezeit nachtragen', { exact: true }).first().click();
  await s.getByLabel('Minuten', { exact: true }).fill('30');
  await s.getByLabel('Bis Prozent').fill('101');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('passt nicht');
  await s.getByLabel('Bis Prozent').fill('20');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Ab 21 % lesen').waitFor();
  await reiter('Verlauf');
  await s.getByText('Intensität je Prozent').waitFor();
  assert.equal(await s.getByText('Gelesene Seiten').count(), 0);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/ebook.png', fullPage: true });
  // Katalog nach Status
  await zuBereich('Bücher');
  await s.getByLabel('Lesestatus').selectOption('Fertig');
  await s.getByText('Fertig · ★★★★').waitFor();
  await s.getByText('Filter: Fertig').waitFor();
  assert.equal(await s.locator('.lf-buch').count(), 2, 'ein Buch und die Kachel für ein neues');
  await s.getByLabel('Lesestatus').selectOption('');
  await s.locator('.lf-buch').nth(6).waitFor();
  assert.equal(await s.getByLabel('Bücher durchsuchen').count(), 0, 'bei wenigen Büchern keine Suche');
  // Katalog
  await zuBereich('Bücher');
  await s.locator('.lf-buch').nth(2).waitFor();
  assert.equal(await s.locator('.lf-buch img').count(), 2);
  assert.match(await s.locator('.lf-buch').first().innerText(), /Beispiel-Dogmatik/);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/katalog-${thema}.png` });
  await s.getByLabel('Reihenfolge').selectOption('titel');
  await s.locator('.lf-buch', { hasText: 'Einführung' }).getByLabel(/Anfangen ab S\.\s1/).click();
  await s.locator('.lf-lesen').waitFor();
  await zuBereich('Bücher');
  await s.getByText('Lesezeit läuft').waitFor();
  assert.equal(await s.locator('.lf-buch-start').count(), 0);
  // Lernen: Wiederholen, Prüfung, Lehrstück
  await zuBereich('Planen');
  await s.getByText('Neuer Termin').click();
  await s.getByLabel('Name', { exact: true }).fill('Dogmatik I');
  await s.getByLabel('Suchen').fill('beispiel sünde');
  await s.locator('.lf-wahl:visible').first().waitFor();
  assert.equal(await s.locator('.lf-wahl:visible').count(), 1);
  await s.locator('.lf-wahl:visible input').check();
  await s.getByLabel('Suchen').fill('gibt es nicht');
  await s.getByText('Kein Kapitel gefunden.').waitFor();
  await s.getByLabel('Suchen').fill('beispiel § 7');
  await s.locator('.lf-wahlliste').getByText('Alle', { exact: true }).locator('visible=true').click();
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Bitte ein Datum');
  await s.getByLabel('Datum').fill('2026-12-31');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/pruefung.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('31.12.2026, noch 7 Tage').waitFor();
  await s.getByText(/^Heute: \d+ von \d+\sSeiten|^Heute geschafft/).waitFor();
  assert.match(await notiz(), /3\.2 Sünde.* #termin\/Dogmatik_I\n/);
  // Alle Kapitel des Termins sind da, das nächste ist gekennzeichnet
  const termin = s.locator('.lf-pruefung', { hasText: 'Dogmatik I' });
  assert.deepEqual((await termin.locator('.lf-mitte > div:first-child').allInnerTexts()).sort(), ['3.2 Sünde', '7.1 Tod und Auferstehung', '7.2 Vollendung']);
  assert.equal(await termin.getByText('als Nächstes').count(), 1);
  // Darüber einmal das Buch mit Titelbild
  assert.equal(await termin.locator('.lf-planbuch-kopf .lf-bild').count(), 1);
  await termin.locator('.lf-planbuch-kopf', { hasText: 'Beispiel-Dogmatik' }).getByText('0 von 3 Kapiteln gelesen').waitFor();
  // Auch nach dem Termin bleiben die Kapitel stehen
  const plan = (von: string, nach: string) => s.evaluate(([a, b]: string[]) => { const w = window as any, p = 'Lesenotizen/Leseplan.md'; w.setze(p, w.texte[p].replace(a, b)); }, [von, nach]);
  await plan('2026-12-31', '2026-12-20');
  await termin.getByText('20.12.2026, vorbei').waitFor();
  assert.equal(await termin.locator('.lf-mitte').count(), 3);
  await plan('2026-12-20', '2026-12-31');
  await termin.getByText('31.12.2026, noch 7 Tage').waitFor();
  await s.locator('.lf-karte', { hasText: 'Sammlungen' }).getByText('Neu', { exact: true }).click();
  await s.getByText('Taufe', { exact: true }).click();
  assert.equal(await s.getByLabel('Suchen').inputValue(), 'Taufe');
  await s.locator('.lf-wahl:visible input').first().check();
  await s.getByLabel('Suchen').fill('Digital Anfang');
  await s.locator('.lf-wahl:visible input').first().check();
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText(/^2\sKapitel, /).waitFor();
  assert.match(await notiz(), /Taufe.* #sammlung\/Taufe\n/);
  // Umbenennen nimmt die Kapitel mit
  await s.getByLabel('Termin Dogmatik I ändern').click();
  await s.getByLabel('Name', { exact: true }).fill('Dogmatik II');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByLabel('Termin Dogmatik II ändern').waitFor();
  assert.doesNotMatch(await notiz(), /Dogmatik_I[ \n]/);
  await s.waitForTimeout(100);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/lernen-${thema}.png`, fullPage: true });
  await s.getByText('Heute wiederholen').first().waitFor();
  await s.getByLabel('4.2 Zwei-Naturen-Lehre nicht mehr wiederholen').click();
  await s.getByLabel('4.2 Zwei-Naturen-Lehre nicht mehr wiederholen').waitFor({ state: 'detached' });
  assert.match(await notiz(), /\[x\] 4\.2/);
  // Der Hinweis liegt über der Leiste: Ein Tipp geht hindurch und räumt ihn weg
  await s.locator('.notice').waitFor();
  const tab = (await s.locator('.lf-reiter').getByText('Bibel').boundingBox())!, darueber = (await s.locator('.notice').boundingBox())!;
  assert.ok(tab.y < darueber.y + darueber.height && tab.x > darueber.x && tab.x + tab.width < darueber.x + darueber.width, 'sonst prüft das hier nichts');
  await zuBereich('Bibel');
  await s.locator('.notice').waitFor({ state: 'detached', timeout: 1000 });
  await zuBereich('Notizen');
};

const notizen = async ({ s, thema, suchen, zuBereich, zuBuch, reiter, nachtragen, mehr, notiz, hinweis, oeffneNeues, zu, buchdienste }: Seite) => {
  // Alle Notizen
  await zuBereich('Notizen');
  await s.getByText('4 Notizen').waitFor();
  await s.getByLabel('Notizen durchsuchen').pressSequentially('wahrer dogmatik');
  await s.getByText('1 Notiz', { exact: true }).waitFor();
  assert.equal(await s.getByLabel('Notizen durchsuchen').inputValue(), 'wahrer dogmatik');
  await s.getByLabel('Notizen durchsuchen').fill('');
  assert.equal(await s.getByLabel('Art', { exact: true }).count(), 0, 'Filter sind eingeklappt');
  await s.getByText('Filter', { exact: true }).click();
  await s.getByLabel('Art', { exact: true }).selectOption('offen');
  await s.getByText('Filter: Offene Fragen').waitFor();
  await s.getByText('1 Notiz', { exact: true }).waitFor();
  await s.getByText('Wie verhält sich das zu Luther?').waitFor();
  await s.getByLabel('Art', { exact: true }).selectOption('');
  await s.screenshot({ path: `vorschau/notizen-${thema}.png` });
  await s.getByLabel('Stichwort', { exact: true }).selectOption('Gnade');
  await s.getByText('1 Notiz', { exact: true }).waitFor();
  await s.getByLabel('Bibelstelle').selectOption('Joh 1');
  await s.getByText('Wahrer Gott und wahrer Mensch.').waitFor();
  await s.screenshot({ path: `vorschau/notizen-${thema}.png` });
  await s.getByText('Weitergeben', { exact: true }).click();
  assert.match(await s.getByLabel('Zusammenfassung').inputValue(), /^# Beispiel-Dogmatik[\s\S]*> Wahrer Gott und wahrer Mensch\. \(S\. 357\)\n$/);
  // Das gefilterte Zitat ist schon angehakt, kurze Angabe mit Literatur
  await s.getByLabel('Fundstelle', { exact: true }).selectOption('kurz');
  await s.getByText('So steht es da: (Beispiel-Dogmatik, S. 357)').waitFor();
  await s.getByText('Literatur darunter').click();
  await s.getByText('Zitat kopieren', { exact: true }).click();
  await s.waitForFunction(() => /^„Wahrer Gott und wahrer Mensch\.“ \(Beispiel-Dogmatik, S\. 357\)\n\nLiteratur\n\nBeispiel-Dogmatik/.test((window as any).kopiert));
  await s.screenshot({ path: `vorschau/zitate-${thema}.png` });
  await s.getByText('Literatur darunter').click();
  await s.getByLabel('Fundstelle', { exact: true }).selectOption('voll');
  await s.locator('.lf-haken input').first().uncheck();
  assert.equal(await s.getByText('Zitate kopieren', { exact: true }).isDisabled(), true);
  await zu();
  // Ein einzelnes Zitat gleich aus der Liste
  await s.getByLabel('Zitat mit Fundstelle kopieren').click();
  await hinweis('Zitat mit Fundstelle kopiert');
  assert.match(await s.evaluate(() => (window as any).kopiert), /^„Wahrer Gott und wahrer Mensch\.“ \([^\n]*S\. 357\)$/);
  // Verlagsangaben nachtragen, dann alle Quellen aus dem Katalog
  await zuBuch('Beispiel-Dogmatik');
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.locator('summary', { hasText: 'Quellenangabe' }).click();
  await s.getByLabel('Verlag', { exact: true }).fill('Mohr Siebeck');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/quelle.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.waitForFunction(() => (window as any).texte['Beispiel-Dogmatik.md'].includes('verlag: "Mohr Siebeck"'));
  await zuBereich('Bücher');
  await s.getByText('Zitate, Quellen, Lesezeiten').click();
  await s.getByText('CSV speichern').click();
  await hinweis('Meine Bücher – Lesezeiten 2026-12-24.csv');
  assert.match(await s.evaluate(() => (window as any).texte['Lesenotizen/Meine Bücher – Lesezeiten 2026-12-24.csv']), /;Beispiel-Dogmatik;[^\n]*;613;650;Seite\r\n/);
  // Nur die angehakten Bücher; ohne Auswahl ist nichts zu kopieren
  const dialog = s.locator('.modal');
  const buchwahl = dialog.getByRole('group', { name: 'Bücher für die Quellenangaben' });
  const angehakt = () => buchwahl.locator('input:checked').count();
  const kopiert = () => s.evaluate(() => (window as any).kopiert);
  assert.equal(await angehakt(), 0);
  assert.equal(await s.getByText('Angaben kopieren', { exact: true }).isDisabled(), true);
  assert.equal(await s.getByText('BibTeX teilen').isDisabled(), true);
  assert.equal(await dialog.getByText('Zitate mit Fundstelle').isVisible(), false);
  await buchwahl.locator('label', { hasText: 'Beispiel-Dogmatik' }).click();
  // Zum angehakten Buch erscheinen seine Zitate
  await dialog.getByRole('group', { name: 'Zitate', exact: true }).locator('label', { hasText: 'Wahrer Gott und wahrer Mensch.' }).click();
  await s.getByText('Zitat kopieren', { exact: true }).click();
  await s.waitForFunction(() => /^„Wahrer Gott und wahrer Mensch\.“ \(Beispiel-Dogmatik, S\. 357\)$|^„Wahrer Gott und wahrer Mensch\.“ \(.*Mohr Siebeck.*, S\. 357\)$/.test((window as any).kopiert));
  await s.getByText('Angabe kopieren', { exact: true }).click();
  await s.waitForFunction(() => /^[^\n]*Mohr Siebeck[^\n]*$/.test((window as any).kopiert));
  await s.getByText('BibTeX kopieren').click();
  await s.waitForFunction(() => (window as any).kopiert.startsWith('@book'));
  assert.equal((await kopiert()).match(/@book/g).length, 1);
  await buchwahl.locator('label', { hasText: 'Gescannt' }).click();
  await s.getByText('2 Angaben kopieren').click();
  await s.waitForFunction(() => (window as any).kopiert.split('\n').length === 2);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/literatur.png' });
  await buchwahl.getByText('Alle', { exact: true }).click();
  assert.equal(await angehakt(), await buchwahl.locator('input').count());
  await buchwahl.getByText('Keine', { exact: true }).click();
  assert.equal(await angehakt(), 0);
  await buchwahl.getByText('Alle', { exact: true }).click();
  await s.getByText('BibTeX kopieren').click();
  await s.waitForFunction(() => /@book[\s\S]*@book[\s\S]*@book/.test((window as any).kopiert));
  assert.match(await kopiert(), /publisher = \{Mohr Siebeck\}/);
  await zu();
  await s.evaluate(() => (window as any).plugin.stoppe());
  await s.locator('.lf-uhr').waitFor({ state: 'detached' });
  // Dokument mit Randnummern und Buch mit römischen Seiten
  const neuesBuch = async (titel: string, format: string, seiten: string, kapitel: string) => {
    await oeffneNeues();
    await s.getByLabel('Titel', { exact: true }).fill(titel);
    await s.getByLabel('Art', { exact: true }).selectOption(format);
    await s.getByLabel(format === 'Buch' ? 'Seiten' : 'Letzte Nummer', { exact: true }).fill(seiten);
    await s.getByLabel('Kapitel', { exact: true }).fill(kapitel);
    await s.getByText('Anlegen').click();
    await s.locator('.modal').waitFor({ state: 'detached' });
  };
  await neuesBuch('Lumen Gentium', 'Randnummern', '69', 'Mysterium 1–8\nVolk Gottes 9');
  await s.getByText('Ab Nr. 1 lesen').waitFor();
  await s.getByText('Nr. 9–69').waitFor();
  await neuesBuch('Mit Vorwort', 'Buch', '40', 'Vorwort IX–XVIII\nAnfang 1');
  await s.getByText('Ab S. IX lesen').waitFor();
  await s.getByText('Lesezeit nachtragen', { exact: true }).first().click();
  await s.getByLabel('Minuten', { exact: true }).fill('30');
  await s.getByLabel('Bis Seite').fill('5');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Römische und normale Seiten');
  await s.getByLabel('Bis Seite').fill('xviii');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Ab S. 1 lesen', { exact: true }).waitFor();
  await s.getByText('S. IX–XVIII · 30 min').waitFor();
  await s.getByLabel(/^Vorwort: gelesen/).waitFor();
  await reiter('Verlauf');
  await s.getByText('Am intensivsten: S. IX–XVIII').waitFor();
  await s.screenshot({ path: `vorschau/roemisch-${thema}.png`, fullPage: true });
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  assert.equal(await s.getByLabel('Anfangsseite').first().inputValue(), 'IX');
  await s.getByLabel('Anfangsseite').first().fill('vii');
  await s.getByText('Speichern', { exact: true }).click();
  await reiter('Kapitel');
  await s.getByText('S. VII–XVIII').waitFor();
  // Leseziele
  await zuBereich('Statistik');
  await s.getByText('Neues Ziel').click();
  await s.getByLabel('Minuten', { exact: true }).fill('0');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Die Zeit passt nicht');
  await s.getByLabel('Zeitraum').last().selectOption('woche');
  await s.getByLabel('Thema').last().selectOption('Theologie');
  await s.getByLabel('Stunden').fill('50');
  if (thema === 'light') await s.screenshot({ path: 'vorschau/ziel.png' });
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Theologie: 50 h in der Woche').waitFor();
  await s.getByText(/am Tag bis Sonntag/).waitFor();
  await s.getByText('Neues Ziel').click();
  await s.getByLabel('Minuten', { exact: true }).fill('30');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Alle Bücher: 30 min am Tag').waitFor();
  await s.getByLabel('Ziel Alle Bücher: 30 min am Tag ändern').click();
  await s.getByLabel('Minuten', { exact: true }).fill('45');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Alle Bücher: 45 min am Tag').waitFor();
  assert.equal(await s.locator('.lf-ziel').count(), 2);
  await s.waitForTimeout(100);
  await s.screenshot({ path: `vorschau/ziele-${thema}.png` });
  // Ein zweites gleiches Ziel überschreibt nichts
  await s.getByText('Neues Ziel').click();
  await s.getByLabel('Minuten', { exact: true }).fill('10');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('gibt es schon');
  await zu();
  await s.getByText('Alle Bücher: 45 min am Tag').waitFor();
  // Kalender: Tag aufklappen, zuklappen, blättern, Buch öffnen
  const kal = s.locator('#lf-kalender');
  await kal.getByText('Dezember 2026').waitFor();
  assert.equal(await kal.locator('.lf-tag').count(), 31);
  assert.equal(await kal.locator('.lf-kalendertag').isVisible(), false, 'nichts von selbst aufgeklappt');
  assert.equal(await kal.getByLabel('Nächster Monat').isDisabled(), true);
  const amFertig = kal.getByLabel(/^23\.12\.: .*Ethik neu, fertig gelesen/);
  await amFertig.click();
  await kal.getByText('Mittwoch, 23.12.').waitFor();
  await kal.locator('.lf-notiz', { hasText: 'Ethik neu' }).getByText('fertig gelesen').waitFor();
  await s.waitForTimeout(100);
  await s.screenshot({ path: `vorschau/kalender-${thema}.png` });
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await amFertig.click();
  assert.equal(await kal.locator('.lf-kalendertag').isVisible(), false);
  await kal.getByLabel('Voriger Monat').click();
  await kal.getByText('November 2026').waitFor();
  await kal.getByLabel('Nächster Monat').click();
  await kal.getByText('Dezember 2026').waitFor();
  await amFertig.click();
  await kal.locator('.lf-notiz', { hasText: 'Ethik neu' }).click();
  await s.locator('.lf-held-titel', { hasText: 'Ethik neu' }).waitFor();
  await zuBereich('Statistik');
  // Jahresrückblick
  await s.getByText('Jahresrückblick', { exact: true }).last().click();
  await s.getByText('Meistgelesene Bücher').waitFor();
  await s.getByText('Am meisten: ').waitFor();
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/jahr-${thema}.png`, fullPage: true });
  await s.locator('.lf-zurueck').getByText('Statistik').click();
  await s.getByText('Neues Ziel').waitFor();
  await zuBereich('Bücher');
  const block = (text: string) => s.locator('.lf-blockfeld', { hasText: text });
  await block('von 45 min').getByText('heute', { exact: true }).waitFor();
  await block('Theologie diese Woche').waitFor();
  assert.equal(await s.getByText('Mein Lesejahr').count(), 0, 'der Jahresrückblick steht nur in der Statistik');
  // Lesetage in Folge, nächster Termin und Ziele führen weiter
  await block('Tage in Folge').click();
  await kal.getByText('Dezember 2026').waitFor();
  assert.equal(await kal.locator('.lf-kalendertag').isVisible(), false);
  await zuBereich('Bücher');
  await block('Dogmatik II').getByText(/^noch 7\sTage/).click();
  await s.getByText('Neuer Termin').waitFor();
  await zuBereich('Bücher');
  await block('von 45 min').click();
  await s.getByText('Alle Bücher: 45 min am Tag').waitFor();
  await zuBereich('Bücher');
  // Suche ab acht Büchern, ohne dass das Feld den Fokus verliert
  const viele = (an: boolean) => s.evaluate((ein: boolean) => { for (const x of ['Eins', 'Zwei', 'Drei']) (window as any).setze(`Regal ${x}.md`, ein ? `---\nlesebuch: true\nautor: "Zufall, Zoe"\n---\n- [ ] A (ab S. 1)` : ''); }, an);
  await viele(true);
  await s.getByLabel('Bücher durchsuchen').pressSequentially('zufall eins');
  await s.getByText('Meine Bücher (1)').waitFor();
  assert.deepEqual(await s.locator('.lf-buch:visible .lf-buch-name').allInnerTexts(), ['Regal Eins']);
  assert.equal(await s.getByLabel('Neues Buch anlegen').isVisible(), true, 'ohne Rollen erreichbar');
  await s.evaluate(() => (window as any).plugin.zeichne());
  await s.waitForTimeout(100);
  assert.equal(await s.evaluate(() => (document.activeElement as HTMLInputElement).value), 'zufall eins', 'Neuzeichnen lässt Suche und Fokus stehen');
  await s.getByLabel('Bücher durchsuchen').fill('gibt es nicht');
  await s.getByText('Kein Buch gefunden.').waitFor();
  await s.getByLabel('Bücher durchsuchen').fill('');
  await viele(false);
  await s.locator('.lf-buch', { hasText: 'Regal Eins' }).waitFor({ state: 'detached' });
  await s.locator('.lf-zitat', { hasText: /Wahrer Gott und wahrer Mensch\.|Allein aus Glauben\./ }).waitFor();
  await s.locator('.lf-buch').first().waitFor();
  assert.equal(await s.evaluate(() => [...document.querySelectorAll('.lf')].reduce((n, x) => n + x.scrollTop, 0)), 0);
  await s.screenshot({ path: `vorschau/start-${thema}.png` });
  // Termine und Ziele stehen in einer Notiz, Altes aus den Plugin-Daten ist übernommen
  const [leseplan, gespeichert] = await s.evaluate(() => [(window as any).texte['Lesenotizen/Leseplan.md'], JSON.parse(localStorage.getItem('d')!)]);
  assert.match(leseplan, /## Termine\n\n- 2027-05-05 \| #prüfung\/Früher\n- 2026-12-31 \| #termin\/\S+\n[\s\S]*## Leseziele\n\n- Theologie \| 3000 min \| Woche\n- Alle Bücher \| 45 min \| Tag\n$/);
  assert.deepEqual([gespeichert.pruefungen, gespeichert.ziele], [[], []]);
  // Zwei Bücher bekamen oben dieselbe ISBN
  await s.getByText('Vergleichen').click();
  await s.getByText('Es sind zwei verschiedene Bücher').click();
  await s.getByText('Vergleichen').waitFor({ state: 'detached' });
  // Sync-Kopie mit Windows-Zeilenenden und einer Lesezeit, die nur dort steht
  await s.evaluate(() => {
    const w = window as any, t = w.texte['Beispiel-Dogmatik.md'];
    w.setze('Beispiel-Dogmatik (1).md', `${t.trimEnd()}\n- 2026-12-24 05:00 | 11 min | S. 700–701 | § 7 Eschatologie › 7.2 Vollendung\n`);
    w.setze('Beispiel-Dogmatik.md', t.replace(/\n/g, '\r\n'));
  });
  await s.getByText('sind vermutlich dasselbe Buch').waitFor();
  await s.getByText('Vergleichen').click();
  await s.getByText('1 davon nur hier').waitFor();
  await s.screenshot({ path: `vorschau/doppelt-${thema}.png` });
  await s.getByText('Diese behalten').first().click();
  await hinweis('1 Lesezeit übernommen. „Beispiel-Dogmatik (1).md“ zählt nicht mehr mit.');
  await s.getByText('Vergleichen').waitFor({ state: 'detached' });
  const behalten = await notiz();
  assert.ok(behalten.includes('05:00 | 11 min') && !/[^\r]\n/.test(behalten), 'Zeilenenden bleiben');
  assert.match(await s.evaluate(() => (window as any).texte['Beispiel-Dogmatik (1).md']), /lesebuch: false/);
  // Vorhandene ISBN beim Anlegen
  await buchdienste();
  await oeffneNeues();
  await s.getByLabel('ISBN').fill('978-3-16-148410-0');
  await suchen();
  await s.getByText('Das gibt es schon: „Einführung: Theologie“.').waitFor();
  if (thema === 'light') await s.screenshot({ path: 'vorschau/isbn-doppelt.png' });
  await s.getByLabel('Titel', { exact: true }).fill('Zweites Exemplar');
  await s.getByText('Trotzdem anlegen').click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('Ab S. 1 lesen').waitFor();
  assert.equal(await s.getByText('Vergleichen').count(), 0);
  // Link für Kurzbefehle: startet im zuletzt gelesenen Buch oder zeigt die laufende Lesezeit
  const link = (aktion: string) => s.evaluate((a: string) => (window as any).link({ action: 'lesefortschritt', aktion: a }), aktion);
  await zuBereich('Bücher');
  const zuletzt = await s.locator('.lf-held-titel').innerText();
  await link('weiterlesen');
  await s.locator('.lf-lesen', { hasText: zuletzt }).waitFor();
  const start = await s.evaluate(() => (window as any).plugin.daten.uhr.start);
  await zuBereich('Planen');
  await link('weiterlesen');
  await s.locator('.lf-lesen').waitFor();
  assert.equal(await s.evaluate(() => (window as any).plugin.daten.uhr.start), start, 'laufende Uhr bleibt');
  await s.getByText(/^noch \d+\smin bis zum Tagesziel$|^Tagesziel geschafft$/).waitFor();
  await link('notiz');
  await s.getByLabel('Notiz', { exact: true }).waitFor();
  await zu();
  await s.evaluate(() => (window as any).plugin.stoppe());
};

const durchgang = async ({ s, thema, suchen, zuBuch, reiter, mehr, hinweis, oeffneNeues, zu, foto, datei }: Seite) => {
  // Zuletzt das letzte Kapitel gelesen: Weiter geht es vorne, mit Restzeit. Danach fertig und noch einmal lesen.
  await s.evaluate(() => (window as any).setze('Bücher/Dreiteiler.md', '---\nlesebuch: true\nseiten: 90\n---\n- [ ] Eins (ab S. 1)\n- [ ] Zwei (ab S. 31)\n- [x] Drei (ab S. 61)\n\n## Leseprotokoll\n- 2026-12-20 20:00 | 45 min | S. 61–75 | Drei\n- 2026-12-22 20:00 | 45 min | S. 76–90 | Drei\n'));
  await zuBuch('Dreiteiler');
  await s.getByText('Noch etwa 3 Stunden, bei deinem Tempo fertig um den 7. Jänner').waitFor();
  await s.getByText('Ab S. 1 lesen').waitFor();
  const drei = () => s.evaluate(() => (window as any).texte['Bücher/Dreiteiler.md'] as string);
  for (const x of ['Eins', 'Zwei']) for (const status of ['offen', 'angefangen']) await s.getByLabel(`${x}: ${status}. Tippen zum Ändern`).click();
  await s.getByText('Noch einmal lesen').waitFor();
  assert.match(await drei(), /fertig: "2026-12-24"/, 'von Hand abgehakt: Datum festhalten');
  await reiter('Buch');
  await s.getByText('Fertig am 24.12.2026').waitFor();
  await s.getByText('Bewerten', { exact: true }).click();
  await s.getByLabel('4 Sterne').click();
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByLabel('4 von 5 Sternen').waitFor();
  await s.getByText('Noch einmal lesen').click();
  await s.getByText('Von vorne beginnen').click();
  await s.getByText('2. Durchgang · Eins').waitFor();
  assert.match(await drei(), /^---\nlesebuch: true\nseiten: 90\n---\n- \[ \] Eins[\s\S]*\| Drei\n\nDurchgang 1, fertig am 2026-12-24 \| ★★★★☆\n\n### Durchgang 2, begonnen am 2026-12-24\n$/);
  await reiter('Buch');
  await s.getByText('1. Durchgang: fertig am 24.12.2026').waitFor();
  await s.screenshot({ path: `vorschau/durchgang-${thema}.png` });
  // Wie oft gelesen: im laufenden zweiten Durchgang einmal, danach zweimal, auf der Buchseite und in der Übersicht
  await s.locator('.lf-held').getByText('1× gelesen').waitFor();
  await s.evaluate(() => { const w = window as any; w.setze('Bücher/Dreiteiler.md', w.texte['Bücher/Dreiteiler.md'].replace(/- \[ \]/g, '- [x]').replace('seiten: 90', 'seiten: 90\nautor: "Muster, Eva"\nfertig: "2026-12-24"')); });
  await s.locator('.lf-held').getByText('Muster, Eva · 2× gelesen').waitFor();
  await s.evaluate(() => (window as any).plugin.merke({ buch: '' }));
  await s.locator('.lf-buch', { hasText: 'Dreiteiler' }).getByText('2× gelesen · ★★★★').waitFor();
  // Entwurf je Buch mit Art und Seite; selbst getippte „Seite 12“ bleibt stehen
  await s.evaluate(() => (window as any).plugin.stoppe());
  await s.evaluate(() => { for (const x of ['X', 'Y']) (window as any).setze(`${x}.md`, '---\nlesebuch: true\nseiten: 700\n---\n- [ ] Eins (ab S. 1)'); });
  const notizZu = async (buch: string) => { await s.evaluate(async (b: string) => { const p = (window as any).plugin; p.daten.buch = b; await p.schreibeNotiz(); }, buch); await s.getByLabel('Notiz', { exact: true }).waitFor(); };
  const seite = s.getByLabel('Seite', { exact: true }), feld = s.getByLabel('Notiz', { exact: true });
  await notizZu('X.md');
  await s.locator('.modal').getByText('These', { exact: true }).click();
  await seite.fill('55');
  await feld.fill('Langer Entwurf');
  await zu();
  await notizZu('Y.md');
  assert.equal(await feld.inputValue(), '');
  await feld.fill('Kurz');
  await zu();
  await notizZu('X.md');
  assert.deepEqual([await feld.inputValue(), await seite.inputValue(), await s.locator('.lf-arten [aria-pressed=true]').innerText()], ['Langer Entwurf', '55', 'These']);
  await feld.fill('Er sagt anderswo:\nSeite 12');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await s.evaluate(() => (window as any).texte['Lesenotizen/X – Lesenotizen.md']), /## S\. 55 · These · Eins\n\nEr sagt anderswo:\nSeite 12\n/);
  await notizZu('X.md');
  assert.equal(await feld.inputValue(), '');
  const bild = await foto();
  // Eingefügte Abschrift: Seite wandert sichtbar ins Feld, nur bei Zitaten
  const fuegeEin = (text: string) => feld.evaluate((el: Element, t: string) => { const d = new DataTransfer(); d.setData('text/plain', t); return el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, cancelable: true })); }, text);
  assert.equal(await fuegeEin('Wort.\nSeite 88'), true, 'Gedanke: Einfügen bleibt dem Browser überlassen');
  await s.locator('.modal').getByText('Zitat', { exact: true }).click();
  await fuegeEin('Wort.\nSeite 88');
  assert.deepEqual([await feld.inputValue(), await seite.inputValue()], ['Wort.', '88']);
  // Angehängte Bilder gehen nicht mit einem Tipp verloren
  await s.getByLabel('Bilder', { exact: true }).setInputFiles([datei('a.jpg', bild)]);
  await s.getByLabel('Bild 1 entfernen').waitFor();
  await s.evaluate(() => { (window as any).offenerDialog.close(); });
  await hinweis('noch nicht gespeichert');
  assert.equal(await s.locator('.modal').count(), 1);
  await s.evaluate(() => { (window as any).offenerDialog.close(); });
  assert.equal(await s.locator('.modal').count(), 0);
  // Eine ISBN, zwei Bücher: auswählen. Danach bleibt vom ersten keine Auflage stehen
  await s.evaluate(() => {
    const f = (tag: string, c: string, v: string) => `<datafield tag="${tag}"><subfield code="${c}">${v}</subfield></datafield>`;
    const satz = (x: string) => `<record type="Bibliographic">${x}</record>`;
    (window as any).antworten = { 'services.dnb': satz(f('245', 'a', 'Kochtagebuch') + f('250', 'a', '2. Auflage') + f('300', 'a', '219 S.')) + satz(f('100', 'a', 'Popper, Karl R.') + f('245', 'a', 'Was ist Logik?') + f('300', 'a', '601 S.')) };
  });
  await oeffneNeues();
  await s.getByLabel('ISBN').fill('978-3-406-72780-1');
  for (const name of ['Kochtagebuch', 'Was ist Logik?']) {
    await suchen();
    await s.getByText('Welches ist es?').waitFor();
    if (thema === 'light' && name === 'Kochtagebuch') await s.screenshot({ path: 'vorschau/isbn-wahl.png' });
    await s.locator('.lf-isbnwahl button', { hasText: name }).click();
    assert.equal(await s.getByLabel('Titel', { exact: true }).inputValue(), name);
  }
  await s.getByText('Anlegen', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  const logik = await s.evaluate(() => (window as any).texte['Bücher/Was ist Logik.md']);
  assert.match(logik, /^---\nlesebuch: true\ntitel: "Was ist Logik\?"\nautor: "Popper, Karl R\."/);
  assert.doesNotMatch(logik, /auflage/);
  await s.locator('.lf-held-titel', { hasText: 'Was ist Logik?' }).waitFor();
  // Titel ohne Sonderzeichen braucht die Eigenschaft nicht mehr
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.getByLabel('Titel', { exact: true }).fill('Logik');
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.doesNotMatch(await s.evaluate(() => (window as any).texte['Bücher/Logik.md']), /titel:/);
};

/** Handyfassung mit fünfstelligen Seiten: Gezählt wird im Original, gezeigt wird beides. */
const ausgaben = async ({ s, thema, breit, oeffneNeues, hinweis, reiter }: Seite) => {
  const notiz = () => s.evaluate(() => (window as any).texte['Bücher/Loci.md']);
  await oeffneNeues();
  await s.getByLabel('Titel', { exact: true }).fill('Loci');
  await s.getByLabel('Seiten', { exact: true }).fill('99999');
  const kapitel = s.getByLabel('Kapitel', { exact: true });
  await kapitel.fill('CHAPTER V: ON CELIBACY 10087\nI: COMPLAINTS 10112');
  await s.locator('.lf-vorschau').getByText('CHAPTER V: ON CELIBACY: S.\u00a010087–10111').waitFor();
  assert.equal(await s.locator('.lf-vorschau .lf-hinweis').count(), 0);
  await kapitel.fill('%%mobil%%\nCHAPTER V: ON CELIBACY | 501 | 10087');
  await s.getByText('mindestens zwei Zeilen').waitFor();
  await kapitel.fill('%%mobil%%\n# On Matrimony\nCHAPTER V: ON CELIBACY | 501 | 10087\nI: COMPLAINTS | 506 | 10112\nII: CALUMNIES | 506 | 10114\nCHAPTER VI | 507 | 10117');
  await s.getByText('Schreib als letzte Zeile „Ende“').waitFor();
  await kapitel.fill(`${await kapitel.inputValue()}\nEnde | 520 | 10186`);
  await s.locator('.lf-vorschau').getByText('CHAPTER V: ON CELIBACY: S.\u00a0501–505 · Mobil\u00a010087–10111').waitFor();
  await s.getByLabel('Seiten', { exact: true }).fill('');
  await kapitel.scrollIntoViewIfNeeded();
  await s.screenshot({ path: `vorschau/ausgaben-neu-${thema}.png` });
  await s.getByText('Anlegen', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await notiz(), /seiten: 520\n(.*\n)*%%mobil%%\n\n\| Kapitel \| Original \| Mobil \|/);
  await s.locator('.lf-kapitel', { hasText: 'II: CALUMNIES' }).getByText('S.\u00a0506 · Mobil\u00a010114–10116').waitFor();
  assert.equal(await breit(), 390, 'kein Querscrollen');
  // Zwölf Mobilseiten sind zwei Originalseiten
  await s.getByText('Ab S.\u00a0501 lesen').click();
  await s.getByText('CHAPTER V: ON CELIBACY · ab\u00a0S.\u00a0501 · Mobil\u00a010087').waitFor();
  await s.clock.fastForward(20 * 60000);
  await s.locator('.lf-vier').getByText('Gedanke', { exact: true }).click();
  await s.getByLabel('Seite (Mobil)').fill('10098');
  assert.equal(await s.getByLabel('Seite', { exact: true }).inputValue(), '503');
  await s.screenshot({ path: `vorschau/ausgaben-notiz-${thema}.png` });
  await s.evaluate(() => document.querySelector('.modal')!.remove());
  await s.getByText('Beenden', { exact: true }).click();
  await s.getByLabel('Bis Seite (Mobil)').fill('10098');
  await s.getByText('Im Original S.\u00a0501–502').waitFor();
  await s.locator('summary', { hasText: 'Mehr angeben' }).click();
  assert.equal(await s.getByLabel('Von Seite (Mobil)').inputValue(), '10087');
  await s.screenshot({ path: `vorschau/ausgaben-ende-${thema}.png` });
  await s.getByLabel('Bis Seite (Mobil)').fill('10187');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await hinweis('„Mobil“ endet auf Seite 10186');
  await s.getByLabel('Bis Seite (Mobil)').fill('10098');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await notiz(), /\| 20 min \| S\. 501–502 \| On Matrimony › CHAPTER V: ON CELIBACY \| Mobil 10087–10098\n/);
  await s.getByText('Mobil\u00a010099 · CHAPTER V: ON CELIBACY').waitFor();
  await s.getByText('10\u00a0%', { exact: true }).first().waitFor();
  await s.screenshot({ path: `vorschau/ausgaben-${thema}.png`, fullPage: true });
  // Auf Papier weitergelesen, danach schlägt der Dialog wieder das Original vor
  await s.locator('.lf-held').getByText('Lesezeit nachtragen').click();
  await s.getByLabel('Gelesen in').selectOption('original');
  assert.equal(await s.getByLabel('Von Seite', { exact: true }).inputValue(), '503');
  await s.getByLabel('Bis Seite', { exact: true }).fill('504');
  await s.getByLabel('Minuten').fill('6');
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await notiz(), /\| 6 min \| S\. 503–504 \| On Matrimony › CHAPTER V: ON CELIBACY\n/);
  await s.getByText('Mobil\u00a010107 · CHAPTER V: ON CELIBACY').waitFor();
  // Beim Ändern stehen die Mobilseiten da, wie sie eingetragen wurden
  await reiter('Verlauf');
  await s.getByText('Leseprotokoll (2)').click();
  await s.getByText('S.\u00a0501–502 · Mobil\u00a010087–10098').waitFor();
  await s.locator('tr', { hasText: '10098' }).getByRole('button').click();
  assert.equal(await s.getByLabel('Bis Seite (Mobil)').inputValue(), '10098');
  await s.getByLabel('Bis Seite (Mobil)').fill('10088');
  await s.getByText('Im Original noch keine ganze Seite').waitFor();
  await s.locator('.modal').getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await notiz(), /\| 20 min \| – \| On Matrimony › CHAPTER V: ON CELIBACY \| Mobil 10087–10088\n/);
};

// Aufsätze und Beiträge in Sammelbänden, DOI-Suche
const aufsatz = async ({ s, thema, suchen, zuBuch, reiter, hinweis, oeffneNeues, zu }: Seite) => {
  // Aufsatz über die DOI: Crossref kennt sie nicht, doi.org schon
  await s.evaluate(() => { (window as any).antworten = { 'doi.org/10.1628/': { type: 'article-journal', title: 'Gnade: Was ist das?', author: [{ family: 'Muster', given: 'Eva' }], 'container-title': 'Zeitschrift für Theologie', volume: '102', issue: '3', page: '123-145', issued: { 'date-parts': [[2005]] } } }; });
  await oeffneNeues();
  // Für ein gewöhnliches Buch bleibt der Dialog so kurz wie ohne Aufsätze
  const zeilen = () => s.locator('.modal .setting-item-name').locator('visible=true').allInnerTexts();
  assert.deepEqual((await zeilen()).filter(Boolean), ['Art', 'ISBN', 'Titel', 'Autor', 'Seiten', 'Themen']);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/neues-buch.png' });
  await s.getByLabel('Art', { exact: true }).selectOption('Aufsatz');
  assert.deepEqual([await s.getByLabel('ISBN').isVisible(), await s.getByLabel('Seiten', { exact: true }).isVisible(), await s.getByLabel('Kapitel', { exact: true }).isVisible(), await s.getByLabel('Zeitschrift').isVisible()], [false, false, false, true]);
  await s.getByLabel('DOI').fill('https://doi.org/10.1628/zthk-2005-0012');
  await suchen();
  await hinweis('Gefunden: Gnade: Was ist das?');
  assert.match(await s.evaluate(() => JSON.stringify((window as any).kopfzeilen)), /doi\.org\/10\.1628\/zthk-2005-0012":\{"Accept":"application\/vnd\.citationstyles\.csl\+json"/);
  assert.equal(await s.getByLabel('Seiten (von–bis)').inputValue(), '123–145');
  await s.screenshot({ path: `vorschau/aufsatz-${thema}.png` });
  await s.getByText('Anlegen', { exact: true }).click();
  await s.getByText('Ab S. 123 lesen').waitFor();
  const gnade = () => s.evaluate(() => (window as any).texte['Bücher/Gnade Was ist das.md'] as string);
  const neuer = await gnade();
  for (const x of ['titel: "Gnade: Was ist das?"', 'werkart: "Aufsatz"', 'doi: "10.1628/zthk-2005-0012"', 'seiten: 145', '- [ ] Ganzer Aufsatz (S. 123–145)']) assert.ok(neuer.includes(`\n${x}\n`), `${x} fehlt in ${neuer}`);
  await reiter('Buch');
  await s.getByText('Zeitschrift für Theologie 102', { exact: true }).waitFor();
  await s.getByText('Weitergeben', { exact: true }).click();
  await s.getByText('Muster, Eva: Gnade: Was ist das?, in: Zeitschrift für Theologie 102 (2005), Heft 3, S. 123–145', { exact: true }).waitFor();
  await zu();
  // Seiten ändern, dann als Beitrag in einem Sammelband führen
  await s.getByText('Bearbeiten', { exact: true }).click();
  assert.equal(await s.getByLabel('Titel', { exact: true }).inputValue(), 'Gnade: Was ist das?');
  await s.getByLabel('Seiten (von–bis)').fill('123-150');
  await s.getByLabel('Art', { exact: true }).selectOption('Beitrag');
  await s.getByLabel('Titel des Sammelbands').fill('Gott und Mensch');
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('Gott und Mensch', { exact: true }).waitFor();
  assert.match(await gnade(), /seiten: 150[\s\S]*Ganzer Aufsatz \(S\. 123–150\)/);
  assert.doesNotMatch(await gnade(), /zeitschrift|heft/);
  // Zweite DOI: Vom ersten Aufsatz bleibt nichts stehen, selbst Getipptes schon. Danach ergänzt die ISBN nur den Band
  await s.evaluate(() => { (window as any).antworten = {
    'crossref.org/works/10.1000%2Feins': { message: { type: 'journal-article', title: ['Eins'], subtitle: ['Eine Studie'], author: [{ family: 'Alt', given: 'Anna' }], 'container-title': ['ZThK'], volume: '1', issue: '2', page: '1-20', issued: { 'date-parts': [[1999]] } } },
    'crossref.org/works/10.1000%2Fzwei': { message: { type: 'book-chapter', title: ['Zwei &amp; <i>drei</i>'], page: '21-40' } },
    'doi.org/10.1000/html': '<!DOCTYPE html><title>Verlag</title>',
    'services.dnb': '<record type="Bibliographic"><datafield tag="700"><subfield code="a">Beispiel, Max</subfield><subfield code="4">edt</subfield></datafield><datafield tag="245"><subfield code="a">Gott und Mensch</subfield><subfield code="b">eine Einführung</subfield></datafield><datafield tag="264"><subfield code="a">Tübingen</subfield><subfield code="b">Mohr Siebeck</subfield><subfield code="c">2011</subfield></datafield></record>' }; });
  await oeffneNeues();
  await s.getByLabel('Art', { exact: true }).selectOption('Aufsatz');
  const doiFeld = s.getByLabel('DOI', { exact: true }), sucheDoi = () => s.locator('.setting-item', { has: doiFeld }).getByText('Suchen', { exact: true }).click();
  await doiFeld.fill('10.1000/html');
  await sucheDoi();
  await hinweis('Zu dieser DOI wurde nichts gefunden');
  await doiFeld.fill('10.1000/eins');
  await sucheDoi();
  await hinweis('Gefunden: Eins');
  assert.equal(await s.getByLabel('Untertitel', { exact: true }).inputValue(), 'Eine Studie');
  await s.getByLabel('Jahr', { exact: true }).fill('2000');
  // Tipp daneben: Art, DOI, alle Felder und das Wissen um den vorigen Fund stehen im Entwurf
  await s.mouse.click(195, 8);
  await s.locator('.modal').waitFor({ state: 'detached' });
  await oeffneNeues();
  await s.getByText('Dein Entwurf vom letzten Mal.').waitFor();
  assert.deepEqual(await Promise.all(['Art', 'DOI', 'Titel', 'Autor', 'Untertitel', 'Zeitschrift', 'Heft', 'Seiten (von–bis)', 'Jahr'].map((x) => s.getByLabel(x, { exact: true }).inputValue())), ['Aufsatz', '10.1000/eins', 'Eins', 'Alt, Anna', 'Eine Studie', 'ZThK', '2', '1–20', '2000']);
  await doiFeld.fill('10.1000/zwei');
  await sucheDoi();
  await hinweis('Gefunden: Zwei & drei');
  await s.getByLabel('ISBN', { exact: true }).fill('978-3-16-148410-0');
  await s.locator('.setting-item', { has: s.getByLabel('ISBN', { exact: true }) }).getByText('Suchen', { exact: true }).click();
  await s.waitForFunction(() => (document.querySelector('[aria-label="Titel des Sammelbands"]') as HTMLInputElement).value === 'Gott und Mensch. Eine Einführung');
  assert.deepEqual(await Promise.all(['Titel', 'Autor', 'Untertitel', 'Seiten (von–bis)', 'Herausgeber', 'Jahr'].map((x) => s.getByLabel(x, { exact: true }).inputValue())), ['Zwei & drei', '', '', '21–40', 'Beispiel, Max', '2011']);
  if (thema === 'light') await s.screenshot({ path: 'vorschau/beitrag.png' });
  await s.getByText('Anlegen', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  const zwei = await s.evaluate(() => (window as any).texte['Bücher/Zwei & drei.md'] as string);
  assert.match(zwei, /\nwerkart: "Beitrag"\n/);
  assert.doesNotMatch(zwei, /Alt, Anna|ZThK|untertitel|\ntitel|jahrgang|heft/);
  // Bearbeiten: Die Art steckt in der Quellenangabe, und eine Änderung daran geht nicht mit einem Tipp verloren
  await reiter('Buch');
  for (const [feld, wert] of [['DOI', '10.1000/drei'], ['Herausgeber', 'Muster, Udo']] as const) {
    await s.getByText('Bearbeiten', { exact: true }).click();
    await s.getByLabel(feld, { exact: true }).fill(wert);
    await s.mouse.click(195, 8);
    await s.getByText('Änderungen verwerfen?').waitFor();
    await s.locator('.modal').last().getByText('Verwerfen', { exact: true }).click();
    await s.locator('.modal').waitFor({ state: 'detached' });
  }
  await s.getByText('Bearbeiten', { exact: true }).click();
  await s.getByLabel('Art', { exact: true }).selectOption('');
  await s.mouse.click(195, 8);
  await s.getByText('Änderungen verwerfen?').waitFor();
  await s.locator('.modal').last().getByText('Verwerfen', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(await s.evaluate(() => (window as any).texte['Bücher/Zwei & drei.md']), zwei);
  // Ein eigenes „herausgeber“ an einem Buch überlebt das Bearbeiten
  await s.evaluate(() => (window as any).setze('Eigen.md', '---\nlesebuch: true\nseiten: 100\nherausgeber: "Selbst, Ich"\n---\n- [ ] Eins (ab S. 1)'));
  await zuBuch('Eigen');
  await reiter('Buch');
  await s.locator('.lf-held-titel', { hasText: 'Eigen' }).waitFor();
  await s.getByText('Bearbeiten', { exact: true }).click();
  assert.deepEqual((await zeilen()).filter(Boolean), ['Titel', 'Autor', 'Seiten', 'Themen', 'ISBN']);
  await s.getByLabel('Autor', { exact: true }).fill('Muster, Eva');
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await s.evaluate(() => (window as any).texte['Eigen.md']), /herausgeber: "Selbst, Ich"[\s\S]*autor: "Muster, Eva"/);
};

// Erster Start, ein Buch nur mit Titel, und Getipptes überlebt den Tipp daneben
const anfang = async ({ s, breit, reiter, hinweis }: Seite) => {
  await s.getByText('Welches Buch liest du gerade?').waitFor();
  assert.equal(await breit(), 390);
  await s.screenshot({ path: 'vorschau/anfang.png' });
  await s.getByText('Erstes Buch anlegen').click();
  const daneben = async () => { await s.mouse.click(195, 8); };
  const titel = s.getByLabel('Titel', { exact: true });
  await titel.fill('Nur Titel');
  await daneben();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('Erstes Buch anlegen').click();
  await s.getByText('Dein Entwurf vom letzten Mal.').waitFor();
  assert.equal(await titel.inputValue(), 'Nur Titel');
  await s.getByText('Anlegen', { exact: true }).click();
  await s.locator('.lf-held').getByText('Ab S. 1 lesen', { exact: true }).click();
  await s.locator('.lf-lesen').waitFor();
  await s.getByText('Beenden', { exact: true }).click();
  await s.getByLabel('Bis Seite').fill('12');
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Ab S. 13 lesen').waitFor();
  // Ohne Seitenzahl des Buchs gibt es keinen Anteil und kein Ende
  await s.locator('.lf-held').getByText('Seitenzahl fehlt', { exact: true }).waitFor();
  assert.ok(!(await s.locator('.lf-held').textContent())!.includes('%'));
  assert.match((await s.locator('.lf-kapitel').textContent())!, /ab S\.\s1(?!–)/);
  // Kapitel ergänzen: der Entwurf bleibt, bis er gespeichert ist
  const kapitel = s.getByLabel('Kapitel', { exact: true });
  await s.getByText('Kapitel ergänzen', { exact: true }).click();
  await kapitel.fill('Zweiter Teil 40');
  await daneben();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('Kapitel ergänzen', { exact: true }).click();
  assert.equal(await kapitel.inputValue(), 'Zweiter Teil 40');
  await s.getByText('Speichern', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.locator('.lf-kapitel', { hasText: 'Zweiter Teil' }).waitFor();
  // Bearbeiten fragt nur nach, wenn etwas geändert ist
  await reiter('Buch');
  await s.getByText('Bearbeiten', { exact: true }).click();
  await daneben();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await s.getByText('Bearbeiten', { exact: true }).click();
  await titel.fill('Anders');
  await daneben();
  await s.getByText('Änderungen verwerfen?').waitFor();
  await s.getByText('Weiter bearbeiten').click();
  assert.equal(await titel.inputValue(), 'Anders');
  await daneben();
  await s.locator('.modal').last().getByText('Verwerfen', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.ok(await s.evaluate(() => 'Bücher/Nur Titel.md' in (window as any).texte));
};

// Viele Bücher, zwei Ziele, ein Termin: Was zuerst zählt, ist ohne Rollen da, und nichts springt
const ordnung = async ({ s, thema, breit, zuBereich }: Seite) => {
  await s.locator('.lf-buch').first().waitFor();
  await s.addStyleTag({ content: '#app { height: 100vh; box-sizing: border-box; overflow: auto; }' }); // wie in Obsidian rollt der Inhalt, nicht die Seite
  await s.screenshot({ path: `vorschau/ordnung-${thema}.png` });
  const reihe = await s.locator('.lf-buch').nth(2).boundingBox(), vorne = await s.locator('.lf-buch').first().boundingBox();
  assert.equal(await s.locator('.lf-blockfeld').count(), 4);
  assert.ok(vorne!.y === reihe!.y && reihe!.y + reihe!.height <= 844, `erste Bücherreihe endet bei ${reihe!.y + reihe!.height}`);
  const leiste = await s.locator('.lf-reiter').boundingBox();
  for (const x of ['Planen', 'Bibel', 'Notizen', 'Statistik', 'Bücher']) {
    await zuBereich(x);
    assert.deepEqual(await s.locator('.lf-reiter').boundingBox(), leiste, x);
  }
  // Zurück heißt: dorthin, wo ich war
  const oben = () => s.evaluate(() => document.querySelector('#app')!.scrollTop);
  await s.locator('.lf-buch-name').getByText('Band 27', { exact: true }).click();
  await s.locator('.lf-zurueck').waitFor();
  assert.equal(await oben(), 0);
  await s.locator('.lf-zurueck').click();
  await s.locator('.lf-buch-name').getByText('Band 27', { exact: true }).waitFor();
  assert.ok(await oben() > 300, `Rollstelle ${await oben()}`);
  await zuBereich('Statistik');
  const hoehe = await s.evaluate(() => document.querySelector('#app')!.scrollHeight);
  assert.ok(hoehe <= 844 * 2.6, `Statistik ist ${hoehe} hoch`);
  await s.locator('.lf-karte', { hasText: 'Lesezeit je Buch' }).locator('.lf-rang').first().click();
  await s.locator('.lf-zurueck', { hasText: 'Statistik' }).click();
  await s.getByText('Lesezeit je Buch').waitFor();
  assert.equal(await breit(), 390);
};

// Schmalstes Telefon und breiter Rechner: kein Querscrollen, und wer mit Tab geht, sieht, wo er ist
const breiten = async (h: Seite) => {
  const { s, breit, reiter, zuBereich } = h, soll = s.viewportSize()!.width;
  const passt = async (wo: string) => assert.equal(await breit(), soll, `${wo} bei ${soll}`);
  // Ein einziges langes Wort schiebt nichts zur Seite, und Knöpfe im Dialog sind am Telefon groß genug
  await s.getByLabel('Neues Buch anlegen').click();
  await s.getByLabel('Titel', { exact: true }).fill('Donaudampfschifffahrt'.repeat(6));
  const dialog = () => s.locator('.modal-content').evaluate((e: HTMLElement) => [e.scrollWidth - e.clientWidth, Math.min(...[...e.querySelectorAll<HTMLElement>('button, select')].filter((x) => x.checkVisibility()).map((x) => x.offsetHeight))]);
  const gross = async () => { const [quer, hoch] = await dialog(); assert.ok(quer! <= 0 && (soll > 600 || hoch! >= 44), `Dialog bei ${soll}: ${quer} zu breit, Knopf ${hoch} hoch`); };
  await gross();
  await s.getByText('Anlegen', { exact: true }).click();
  await s.locator('.lf-held').getByText('Lesezeit nachtragen').click();
  await gross();
  await s.keyboard.press('Escape');
  await s.locator('.modal').waitFor({ state: 'detached' });
  await zuBereich('Bücher');
  for (const x of ['Planen', 'Bibel', 'Notizen', 'Statistik', 'Bücher']) { await zuBereich(x); await passt(x); }
  for (let i = 0; i < 6; i++) {
    await s.keyboard.press('Tab');
    const [was, breite] = await s.evaluate(() => { const x = document.activeElement!, c = getComputedStyle(x); return [x.className, c.outlineStyle === 'none' ? 0 : parseFloat(c.outlineWidth)]; });
    assert.ok(breite >= 2, `Fokus auf „${was}“ ist nicht zu sehen`);
  }
  await s.locator('.lf-buch-name').getByText('Beispiel-Dogmatik', { exact: true }).click();
  for (const x of ['Kapitel', 'Notizen', 'Verlauf', 'Buch']) { await reiter(x); await passt(`Buch, ${x}`); }
  await zuBereich('Statistik');
  await s.getByText('Jahresrückblick', { exact: true }).last().click();
  await s.getByText('Meistgelesene Bücher').waitFor();
  await passt('Jahresrückblick');
};

/** Vom leeren Vault bis zum ersten Leseplan: abhaken, zurücknehmen, Bibelkarte, Uhr. */
const bibel = async ({ s, zuBereich, notiz, hinweis, zu }: Seite) => {
  const bibelnotiz = () => s.evaluate(() => (window as any).texte['Lesenotizen/Bibellesen.md'] as string | undefined);
  const steht = (x: string, da = true) => s.waitForFunction(([y, z]: [string, boolean]) => ((window as any).texte['Lesenotizen/Bibellesen.md'] ?? '').includes(y) === z, [x, da] as [string, boolean]);
  const kachel = (buch: string, stand: string) => s.getByLabel(`${buch}: ${stand} Kapiteln gelesen`);
  const buchnotiz = await notiz();
  await zuBereich('Bibel');
  await kachel('1. Mose', '0 von 50').waitFor();
  assert.equal(await bibelnotiz(), undefined, 'Ansehen legt keine Notiz an');
  // Sofort mit der Uhr lesen, ohne Plan und ohne Auswahl. Was es war, steht erst am Ende fest.
  await s.getByText('Bibel lesen', { exact: true }).click();
  await s.locator('.lf-bibellesen .lf-held-titel').getByText('Bibel', { exact: true }).waitFor();
  assert.equal(await bibelnotiz(), undefined, 'Die laufende Uhr steht nicht in der Notiz');
  await s.clock.fastForward(5 * 60000);
  await s.getByText('Pause', { exact: true }).click();
  await s.clock.fastForward(30 * 60000);
  await s.getByText('Weiter', { exact: true }).click();
  await s.locator('.lf-zurueck').click();
  await s.locator('.lf-uhr').getByText('Bibel', { exact: true }).waitFor();
  assert.equal(await s.getByText('Bibel lesen', { exact: true }).count(), 0, 'Es läuft schon eine Uhr');
  await s.locator('.lf-uhr').click();
  await s.clock.fastForward(3 * 60000);
  await s.getByText('Beenden', { exact: true }).click();
  assert.deepEqual([await s.getByLabel('Was').inputValue(), await s.getByLabel('Minuten').inputValue()], ['', '8']);
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Bitte angeben, was du gelesen hast.');
  await s.getByLabel('Was').fill('Hld 1');
  await s.getByText('Speichern', { exact: true }).click();
  await steht('- 2026-12-24 | Hld 1 | 8 min');
  await kachel('Lied der Lieder', '1 von 8').waitFor();
  // Das Protokoll bleibt zu, unten wird es aufgeklappt.
  await s.getByLabel(/^Hld 1.*ändern$/).dispatchEvent('click');
  await s.locator('.modal').getByText('Löschen', { exact: true }).click();
  await s.locator('.modal').getByText('Wirklich löschen?').click();
  await kachel('Lied der Lieder', '0 von 8').waitFor();
  // Leseplan: erst ein unlesbarer Umfang, dann die Vorlage
  await s.getByText('Leseplan wählen').click();
  await s.getByLabel('Was').fill('Gen–Quatsch');
  await s.locator('.modal').getByText('Nicht erkannt: Gen–Quatsch').waitFor();
  await s.getByLabel('Was').fill('Gen–Offb');
  await s.locator('.modal').getByText('24.12. Gen 1–3').waitFor();
  await s.getByText('Speichern', { exact: true }).click();
  await s.getByText('Heute: Gen 1–3').waitFor();
  await steht('- Bibel in einem Jahr | 2026-12-24 bis 2027-12-23 | Gen–Offb');
  // Ein Kapitel abhaken, den Haken zurücknehmen, dann den ganzen Tag
  await s.getByLabel('Gen 1: offen').click();
  await s.getByText('Heute: Gen 2–3').waitFor();
  await s.getByLabel('Gen 1: gelesen').click();
  await s.getByText('Heute: Gen 1–3').waitFor();
  await steht('| Gen 1', false);
  await s.getByText('Alles gelesen', { exact: true }).click();
  await s.getByText('Heute geschafft').waitFor();
  await steht('- 2026-12-24 | Gen 1–3');
  await kachel('1. Mose', '3 von 50').waitFor();
  await s.getByText('Rückgängig', { exact: true }).last().click();
  await s.getByText('Heute: Gen 1–3').waitFor();
  await kachel('1. Mose', '0 von 50').waitFor();
  // Zweimal am selben Tag sind zwei Einträge, Rückgängig nimmt nur den zweiten
  await s.getByLabel('Gen 1: offen').click();
  await s.getByText('Heute: Gen 2–3').waitFor();
  await kachel('1. Mose', '1 von 50').click();
  for (const x of [1, 2]) await s.getByLabel(new RegExp(`^Gen ${x}: .*(gelesen|zuletzt)`)).last().click();
  await s.getByText('Gen 1–2 gewählt').waitFor();
  await s.locator('.lf-bibelbuch').getByText('Heute gelesen').click();
  await s.getByText('Heute: Gen 3').waitFor();
  await s.getByText('Rückgängig', { exact: true }).last().click();
  await s.getByText('Heute: Gen 2–3').waitFor();
  await s.getByLabel('Gen 1: gelesen').first().click();
  await s.getByText('Heute: Gen 1–3').waitFor();
  // Kapitel auf der Karte wählen und mit der Uhr lesen
  await kachel('Rut', '0 von 4').click();
  await s.getByText('Ganzes Buch wählen').click();
  await s.getByText('Rut gewählt').waitFor();
  await s.getByLabel(/^Rut 4:/).click();
  await s.getByText('Rut 1–3 gewählt').waitFor();
  await s.locator('.lf-bibelbuch').getByText('Mit Uhr lesen').click();
  await s.locator('.lf-bibellesen').getByText('Rut 1–3').waitFor();
  assert.equal(await s.locator('.lf-reiter').count(), 0, 'beim Lesen nichts anderes');
  await s.clock.fastForward(12 * 60000);
  await s.getByText('Beenden', { exact: true }).click();
  assert.equal(await s.getByLabel('Was').inputValue(), 'Rut 1–3');
  assert.equal(await s.getByLabel('Minuten').inputValue(), '12');
  await s.getByLabel('Was').fill('Rut 1-3; Ps 23; Joh 1,1-18');
  await s.locator('.modal').getByText('Rut 1–3; Ps 23; Joh 1,1–18').waitFor();
  await s.getByText('Speichern', { exact: true }).click();
  await steht('- 2026-12-24 | Rut 1–3; Ps 23; Joh 1,1–18 | 12 min');
  await zuBereich('Bibel');
  await kachel('Rut', '3 von 4').waitFor();
  await kachel('Johannes', '0 von 21').waitFor(); // 18 von 51 Versen sind nur angelesen
  // Im Protokoll ändern und löschen
  await s.locator('summary', { hasText: 'Leseprotokoll (1)' }).click();
  await s.getByLabel(/^Rut 1–3; Ps 23.* ändern$/).click();
  await s.getByLabel('Minuten').fill('');
  await s.getByLabel('Was').fill('Rut');
  await s.getByText('Speichern', { exact: true }).click();
  await kachel('Rut', '4 von 4').waitFor();
  await steht('12 min', false);
  await s.getByLabel(/^Rut .*ändern$/).click();
  await s.locator('.modal').getByText('Löschen', { exact: true }).click();
  await s.locator('.modal').getByText('Wirklich löschen?').click();
  await kachel('Rut', '0 von 4').waitFor();
  // Strichliste: einfügen, Unklares bleibt stehen, noch einmal eingefügt ersetzt die Zahl
  await s.locator('summary', { hasText: /^Strichliste$/ }).click();
  await s.getByText('Eintragen oder einfügen').click();
  const liste = s.locator('textarea[aria-label=Strichliste]'), speichere = () => s.getByText('Speichern', { exact: true }).click();
  await liste.fill('Röm: 5\nPs 23 ||||\nNT 2x\nJoh 3,16: 9\nQuatsch 3x');
  await s.locator('.modal').getByText('4 Einträge: Röm 5×, Ps 23 4×, Neues Testament 2×, Joh 3,16 9×').waitFor();
  await speichere();
  await s.waitForFunction(() => (document.querySelector('textarea[aria-label=Strichliste]') as HTMLTextAreaElement).value === 'Quatsch 3x');
  await steht('## Strichliste\n\n- Röm | 5×\n- Ps 23 | 4×\n- Mt–Offb | 2×\n- Joh 3,16 | 9×\n');
  await liste.fill('Röm: 6');
  await s.locator('.modal').getByText('Schon in der Strichliste', { exact: true }).waitFor();
  await s.locator('.modal').getByText('Zählt zusätzlich', { exact: false }).getByText('Neues Testament').waitFor();
  await speichere();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await steht('- Röm | 6×');
  await kachel('Römer', '16 von 16').waitFor();
  // Mehr, weniger, löschen und zurück. Zwei schnelle Tipps zählen beide.
  await s.getByLabel('Ps 23: einmal mehr').evaluate((x: HTMLElement) => { x.click(); x.click(); });
  await steht('- Ps 23 | 6×');
  await s.getByLabel('Ps 23: einmal weniger').click();
  await steht('- Ps 23 | 5×');
  await s.getByLabel('Neues Testament: einmal weniger').click();
  await s.getByLabel('Neues Testament löschen').click();
  await steht('- Mt–Offb', false);
  await kachel('Galater', '0 von 6').waitFor();
  await s.getByText('Rückgängig', { exact: true }).last().click();
  await steht('- Mt–Offb | 1×');
  // Die Bibelkarte zählt mit und nennt, was von der Strichliste kommt
  await kachel('Johannes', '21 von 21').click();
  await s.getByLabel('Joh 3: 1× gelesen, davon 1× von der Strichliste, Joh 3,16 9×').click();
  await s.locator('.lf-bibelbuch').getByText('Schon früher').click();
  assert.equal(await liste.inputValue(), 'Joh 3: 1');
  await liste.fill('');
  await s.getByText('Alle Bücher zum Ausfüllen').click();
  assert.equal((await liste.inputValue()).split('\n').filter((x: string) => x.endsWith(': ')).length, 66);
  await speichere();
  await hinweis('Bitte angeben, was du gelesen hast');
  await zu();
  // In der Zukunft gelesen gibt es nicht
  await s.getByText('Gelesenes eintragen').click();
  await s.getByLabel('Was').fill('Ps 1');
  await s.getByLabel('Datum').fill('2026-12-25');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Zukunft');
  await zu();
  assert.equal(await notiz(), buchnotiz, 'Bücher bleiben unberührt');
};

/** Ein Jahr mit Rückstand: Tagesblatt, neu verteilen, Farben der Karte, Lesenotizen, Startseite, Einstellung. */
const bibeljahr = async ({ s, thema, zuBereich, breit }: Seite) => {
  const bibelnotiz = () => s.evaluate(() => (window as any).texte['Lesenotizen/Bibellesen.md'] as string);
  await s.locator('.lf-start, .lf-reiter').first().waitFor();
  await s.getByText('heute, 2\u00a0Tage offen').click(); // Feld auf der Startseite
  await s.locator('.lf-reiter [aria-current=true]', { hasText: 'Bibel' }).waitFor();
  assert.equal(await breit(), 390, 'kein Querscrollen');
  await s.screenshot({ path: `vorschau/bibel-${thema}.png`, fullPage: true });
  // Ein Tag im Plan nennt sein Pensum, auch mit der Tastatur
  const offen = s.locator('.lf-bibelplan .lf-zelle.lf-plan-offen');
  assert.equal(await offen.count(), 2);
  await offen.first().click();
  await s.locator('.lf-bibelplan .lf-ablesung').getByText(/^19\.12\.2026: .*, offen$/).waitFor();
  await s.keyboard.press('ArrowRight');
  await s.locator('.lf-bibelplan .lf-ablesung').getByText(/^20\.12\.2026: .*, gelesen$/).waitFor();
  // Neu verteilen: Der Rückstand verschwindet, gelesen bleibt gelesen
  const vorher = await s.getByText(/^Tag 85 von 365/).innerText();
  await s.locator('summary', { hasText: 'Rückstand: 6' }).click();
  await s.getByText('Rest neu verteilen').click();
  await s.locator('.lf-rueckstand').waitFor({ state: 'detached' });
  assert.match(await bibelnotiz(), /neu verteilt ab 2026-12-24/);
  assert.equal(await s.getByText(/^Tag 85 von 365/).innerText(), vorher);
  // Farben der Karte
  const karte = s.getByLabel('Farbe der Bibelkarte');
  await karte.selectOption('frisch');
  await s.getByText(/^Am längsten her: /).waitFor();
  await karte.selectOption('jahr');
  await s.getByText(/^2026: \d+ von/).waitFor();
  await karte.selectOption('notizen');
  await s.getByText('am häufigsten Röm 3 (2×)').waitFor();
  assert.match(await s.evaluate(() => localStorage.getItem('v-lesefortschritt-geraet')!), /"bibelkarte":"notizen"/);
  // Von einem Kapitel zu seinen Lesenotizen
  await s.getByLabel('Römer: 1 von 16 Kapiteln mit Lesenotizen').click();
  await s.getByLabel(/^Röm 3: /).click();
  await s.getByText('2 Lesenotizen', { exact: true }).click();
  await s.locator('.lf-reiter [aria-current=true]', { hasText: 'Notizen' }).waitFor();
  await s.getByText('Text zu Röm 3,28').waitFor();
  assert.equal(await s.getByText('Text zu Joh 1,14').count(), 0);
  await zuBereich('Bibel');
  // Zeittafel: Buch antippen, in der Bibelkarte zeigen, Testament und Art wechseln
  await karte.selectOption('oft');
  await s.getByLabel(/^Jesaja, gewirkt und geschrieben: 740–681 v\.\sChr\. Nach der Überlieferung von Jesaja\./).click();
  await s.getByText('In der Bibelkarte zeigen').click();
  await s.locator('.lf-bibelbuch').getByText('Jesaja').waitFor();
  const breite = (x: RegExp) => s.getByLabel(x).evaluate((e: HTMLElement) => e.offsetWidth);
  assert.ok(await breite(/^2\. Könige, erzählt/) > 200);
  // Balken und ausgeschriebene Namen überdecken einander nicht und ragen nicht hinaus
  const frei = async () => assert.deepEqual(await s.locator('.lf-zeittafel').evaluate((t: HTMLElement) => {
    const rand = t.getBoundingClientRect(), felder = [...t.querySelectorAll('.lf-zeitbalken')].map((k) => {
      const [a, b] = [...k.children].map((x) => x.getBoundingClientRect()) as [DOMRect, DOMRect];
      return { name: k.textContent!, bahn: k.parentElement, oben: k.getBoundingClientRect().top, von: Math.min(a.left, b.left), bis: Math.max(a.right, b.right) };
    });
    return [...felder.filter((x) => x.von < rand.left || x.bis > rand.right).map((x) => x.name),
      ...felder.flatMap((x, i) => felder.slice(i + 1).filter((y) => x.bahn === y.bahn && x.oben === y.oben && x.von < y.bis && y.von < x.bis).map((y) => `${x.name} auf ${y.name}`))];
  }), []);
  await s.locator('.lf-zeitbalken').getByText('Lied der Lieder', { exact: true }).waitFor();
  await frei();
  await s.getByLabel('Zeit der Balken').selectOption('schrift');
  await s.waitForFunction(() => (document.querySelector('.lf-zeitbalken[aria-label^="2. Könige"]') as HTMLElement).offsetWidth < 50);
  await frei();
  await s.getByLabel('Testament', { exact: true }).selectOption('nt');
  await frei();
  await s.getByLabel('Zeit der Balken').selectOption('passend');
  await frei();
  await s.getByLabel(/^Hebräer, geschrieben: 60–70 n\.\sChr\. \(unsicher\)\. Der Verfasser ist nicht bekannt/).click();
  assert.equal(await s.locator('.lf-zeitbalken').count(), 27);
  await s.locator('.lf-karte:has(.lf-zeitrahmen)').screenshot({ path: `vorschau/zeittafel-${thema}.png` });
  assert.equal(await breit(), 390, 'die Zeittafel rollt in sich');
  // Im Vorjahr
  await s.getByLabel('Jahr', { exact: true }).selectOption('2025');
  await s.getByText(/^2025: \d+\sKapitel an/).waitFor();
  // Ausgeschaltet ist der Bereich weg, die Notiz bleibt
  const text = await bibelnotiz();
  await s.evaluate(() => (window as any).plugin.merke({ bibel: false }));
  await s.locator('.lf-reiter').getByText('Bibel', { exact: true }).waitFor({ state: 'detached' });
  assert.equal(await bibelnotiz(), text);
};

/** Notizen beim Bibellesen, die Übersetzung und was in „Notizen“ daraus wird. Der Vault hat kein einziges Buch. */
const bibelnotizen = async ({ s, thema, zuBereich, hinweis, breit, zu }: Seite) => {
  const datei = (name: string) => s.evaluate((x: string) => (window as any).texte[`Lesenotizen/${x}.md`] as string | undefined, name);
  const modal = s.locator('.modal'), taste = (name: string) => s.locator('.lf-vier').getByText(name, { exact: true });
  await s.getByText('Oder Bibel lesen').click();
  await s.getByLabel('Übersetzung', { exact: true }).selectOption('Elberfelder');
  await s.getByLabel('Römer: 0 von 16 Kapiteln gelesen').click();
  for (const x of [3, 4]) await s.getByLabel(new RegExp(`^Röm ${x}:`)).click();
  await s.locator('.lf-bibelbuch').getByText('Mit Uhr lesen').click();
  await s.locator('.lf-bibellesen').getByText('Röm 3–4').waitFor();
  assert.equal(await s.getByLabel('Übersetzung', { exact: true }).inputValue(), 'Elberfelder');
  assert.equal(await breit(), 390);
  await s.screenshot({ path: `vorschau/bibellesen-${thema}.png` });
  // Zitat zu einem Vers: Das Kapitel steht schon da, die nächste Notiz behält die Stelle
  await taste('Zitat').click();
  assert.equal(await s.getByLabel('Stelle', { exact: true }).inputValue(), 'Röm 3');
  assert.equal(await modal.getByLabel('Übersetzung', { exact: true }).inputValue(), 'Elberfelder');
  await s.getByLabel('Notiz', { exact: true }).fill('Durch Glauben, ohne Werke');
  await s.getByLabel('Stelle', { exact: true }).fill('Röm 33');
  await modal.getByText('Speichern', { exact: true }).click();
  await hinweis('Nicht erkannt: Röm 33');
  await s.getByLabel('Stelle', { exact: true }).fill('Röm 3,28');
  await s.getByLabel('Stichworte').fill('Gnade');
  await s.screenshot({ path: `vorschau/bibelnotiz-${thema}.png` });
  await modal.getByText('Speichern', { exact: true }).click();
  await modal.waitFor({ state: 'detached' });
  assert.match((await datei('Bibelnotizen'))!, /^---\nbibelnotizen: true\n---\n[^]*## Röm 3,28 · Zitat · Elberfelder\n\n> Durch Glauben, ohne Werke\n\n\(Röm 3,28, Elberfelder\)\n\n\*2026-12-24\* #Gnade\n$/);
  // Frage zum ganzen Buch, der Entwurf überlebt das Schließen
  await taste('Frage').click();
  assert.equal(await s.getByLabel('Stelle', { exact: true }).inputValue(), 'Röm 3,28');
  await s.getByLabel('Stelle', { exact: true }).fill('Römer');
  await s.getByLabel('Notiz', { exact: true }).fill('Wer hat die Gemeinde gegründet?');
  await modal.getByLabel('Übersetzung', { exact: true }).selectOption('Menge');
  await zu();
  await taste('Gedanke').click();
  await modal.locator('[aria-pressed=true]', { hasText: 'Frage' }).waitFor();
  await modal.getByText('Speichern und nächste').click();
  await s.waitForFunction(() => (document.querySelector('[aria-label=Notiz]') as HTMLTextAreaElement).value === '');
  // Und ein Gedanke ohne Stelle, mit eigener Übersetzung
  await modal.getByText('Gedanke', { exact: true }).click();
  await s.getByLabel('Stelle', { exact: true }).fill('');
  await modal.getByLabel('Übersetzung', { exact: true }).selectOption('Andere …');
  await modal.getByLabel('Andere Übersetzung').fill('Luther | 1545');
  await s.getByLabel('Notiz', { exact: true }).fill('Mehr am Stück lesen');
  await modal.getByText('Speichern', { exact: true }).click();
  await modal.waitFor({ state: 'detached' });
  assert.deepEqual((await datei('Bibelnotizen'))!.match(/^## .*/gm), ['## Röm · Frage · Menge', '## Röm 3,28 · Zitat · Elberfelder', '## Ohne Stelle · Gedanke · Luther 1545']);
  assert.equal(await s.locator('.lf-bibellesen [aria-label="Übersetzung"]').inputValue(), 'Elberfelder', 'Eine Notiz ändert nicht, womit gelesen wird');
  const auswahl = s.waitForEvent('filechooser');
  await taste('Foto').click();
  await auswahl;
  await zu();
  // Beim Beenden steht die Übersetzung im Leseprotokoll
  await s.clock.fastForward(9 * 60000);
  await s.getByText('Beenden', { exact: true }).click();
  assert.equal(await modal.getByLabel('Übersetzung', { exact: true }).inputValue(), 'Elberfelder');
  await modal.getByText('Speichern', { exact: true }).click();
  await modal.waitFor({ state: 'detached' });
  assert.match((await datei('Bibellesen'))!, /- 2026-12-24 \| Röm 3–4 \| 9 min \| Elberfelder\n/);
  await s.locator('.lf-karte', { hasText: 'Übersetzungen' }).getByText(/^2\sKapitel · 9\smin · zuletzt/).waitFor();
  const karte = s.locator('.lf-karte', { hasText: 'Bibelnotizen (3)' });
  await karte.getByText('Röm, Menge · offene Frage').waitFor();
  assert.equal(await breit(), 390);
  await s.screenshot({ path: `vorschau/bibelbereich-${thema}.png`, fullPage: true });
  // Aus der Bibelkarte: Notiz zum gewählten Kapitel
  if (!await s.locator('.lf-bibelbuch').count()) await s.getByLabel(/^Römer: /).first().click();
  await s.getByLabel(/^Röm 8:/).click();
  await s.locator('.lf-bibelbuch').getByText('Notiz schreiben').click();
  assert.equal(await s.getByLabel('Stelle', { exact: true }).inputValue(), 'Röm 8');
  await s.keyboard.press('Escape');
  // „Notizen“ geht auch ohne Buch, nach Bibel und Buch getrennt
  await karte.getByText('In „Notizen“ ansehen').click();
  await s.locator('.lf-filter').getByText('Filter: Nur Bibel').waitFor();
  await s.getByText('3 Notizen', { exact: true }).waitFor();
  await s.locator('.lf-filter').click();
  await s.getByLabel('Art', { exact: true }).selectOption('offen');
  await s.getByText('1 Notiz', { exact: true }).waitFor();
  await s.screenshot({ path: `vorschau/bibelfragen-${thema}.png` });
  await s.getByLabel('Woraus').selectOption('buch');
  await s.getByText('0 Notizen', { exact: true }).waitFor();
  await s.getByLabel('Woraus').selectOption('');
  await s.getByLabel('Art', { exact: true }).selectOption('Zitat');
  await s.getByLabel('Zitat mit Fundstelle kopieren').click();
  assert.equal(await s.evaluate(() => (window as any).kopiert), '„Durch Glauben, ohne Werke“ (Röm 3,28, Elberfelder)');
  await s.getByText('Weitergeben', { exact: true }).click();
  await modal.getByText('So steht es da: (Röm 3,28, Elberfelder)').waitFor();
  assert.equal(await modal.getByText('Quellenangabe').count(), 0);
  await s.keyboard.press('Escape');
  // Ausgeschaltet verschwindet der Bereich, die Notiz bleibt
  const vorher = await datei('Bibelnotizen');
  await s.evaluate(() => (window as any).plugin.merke({ bibel: false }));
  await s.getByText('Welches Buch liest du gerade?').waitFor();
  assert.equal(await datei('Bibelnotizen'), vorher);
};

/** Termine mit Teilen der Bibel in „Planen“, auch ganz ohne Buchkapitel */
const terminbibel = async ({ s, thema, zuBereich, hinweis }: Seite) => {
  await zuBereich('Planen');
  await s.getByText('Neuer Termin').click();
  await s.getByLabel('Name', { exact: true }).fill('Hauskreis');
  await s.getByLabel('Datum').fill('2026-12-27');
  const modal = s.locator('.modal'), tippe = (x: string) => modal.getByRole('button', { name: x, exact: true }).click();
  await modal.locator('summary', { hasText: /^Teile der Bibel$/ }).click();
  await modal.getByText('Einzelne Bücher und Kapitel').click();
  await tippe('Galater');
  await tippe('Römer');
  await modal.getByLabel('Letztes Kapitel').selectOption('3');
  await modal.getByText('Teile der Bibel: Röm 1–3; Gal').waitFor();
  await modal.getByText('0 Kapitel gewählt, dazu 9 aus der Bibel').waitFor();
  assert.equal(await modal.getByLabel('Gelesenes zählt ab').inputValue(), '2026-12-24');
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth), 390);
  await s.screenshot({ path: `vorschau/terminbibel-${thema}.png` });
  await modal.getByLabel('Was').fill('Röm 1–3; Quatsch');
  await s.getByText('Speichern', { exact: true }).click();
  await hinweis('Nicht erkannt: Quatsch');
  await modal.getByLabel('Was').fill('Röm 1–3; Gal');
  await s.getByText('Speichern', { exact: true }).click();
  const plannotiz = (x: string) => s.waitForFunction((y: string) => (window as any).texte['Lesenotizen/Leseplan.md'].includes(y), x);
  await plannotiz('- 2026-12-27 | #termin/Hauskreis | Bibel ab 2026-12-24: Röm 1–3; Gal\n');
  const kreis = s.locator('.lf-pruefung', { hasText: 'Hauskreis' });
  await kreis.getByText('Noch 9 von 9 Bibelkapiteln').waitFor();
  await kreis.getByText('Heute: Röm 1–3').waitFor();
  await kreis.getByLabel('Röm 1: offen').click();
  await kreis.getByText('Heute: Röm 2–3').waitFor();
  await kreis.getByText('1 von 9 Kapiteln gelesen').waitFor();
  await kreis.getByText('Alles gelesen', { exact: true }).click();
  await kreis.getByText('Heute geschafft').waitFor();
  await kreis.locator('summary', { hasText: '6 weitere Kapitel' }).click();
  await s.waitForTimeout(300); // Nach dem Abhaken wird noch einmal neu gezeichnet
  await kreis.screenshot({ path: `vorschau/terminbibel-karte-${thema}.png` });
  // Umbenennen behält die Bibelteile, Löschen nimmt sie mit
  await s.getByLabel('Termin Hauskreis ändern').click();
  await s.getByLabel('Name', { exact: true }).fill('Kreis');
  await s.getByText('Speichern', { exact: true }).click();
  await plannotiz('#termin/Kreis | Bibel ab 2026-12-24: Röm 1–3; Gal\n');
  await s.getByLabel('Termin Kreis ändern').click();
  await modal.getByText('Löschen', { exact: true }).click();
  await modal.getByText('Wirklich löschen?').click();
  await s.getByLabel('Termin Kreis ändern').waitFor({ state: 'detached' });
  // Buchkapitel und Bibel in einem Termin, von Hand in die Notiz geschrieben
  await s.evaluate(() => { const w = window as any, p = 'Lesenotizen/Leseplan.md'; w.setze(p, `${w.texte[p]}\n- 2026-12-30 | #termin/Examen | Bibel: Mk\n`); w.setze('Beispiel-Dogmatik.md', w.texte['Beispiel-Dogmatik.md'].replace(/^(- \[.\] 3\.2 Sünde.*)$/m, '$1 #termin/Examen')); });
  const examen = s.locator('.lf-pruefung', { hasText: 'Examen' });
  await examen.getByText(/^Noch \d+ von \d+ Seiten, noch 16 von 16 Bibelkapiteln$/).waitFor();
  await examen.locator('.lf-planbuch-kopf', { hasText: 'Beispiel-Dogmatik' }).waitFor();
  await zuBereich('Bücher');
  await s.locator('.lf-blockfeld', { hasText: 'Examen' }).getByText(/16\sBibelkapitel/).waitFor();
  await zuBereich('Planen');
  await examen.locator('.lf-planbuch-kopf', { hasText: 'Mk · 0 von 16 Kapiteln gelesen' }).click();
  await s.locator('.lf-reiter [aria-current=true]', { hasText: 'Bibel' }).waitFor();
  // Ohne den Bereich „Bibel“ zählen nur die Bücher, die Notiz bleibt
  await s.evaluate(() => (window as any).plugin.merke({ bibel: false }));
  await zuBereich('Planen');
  await examen.waitFor();
  assert.equal(await s.locator('.lf-planbibel').count(), 0);
  await s.getByLabel('Termin Examen ändern').click();
  assert.equal(await modal.getByText('Teile der Bibel').count(), 0);
  await s.getByText('Speichern', { exact: true }).click();
  await modal.waitFor({ state: 'detached' });
  await plannotiz('#termin/Examen | Bibel: Mk\n');
};

/** Wann die Uhr genau startete, hängt davon ab, wie schnell der Rechner war. */
const ohneEile = (x: Stand): Stand => JSON.parse(JSON.stringify(x).replace(/\b179\d{10}\b/g, String(+JETZT)));
const strecke: [string, (h: Seite) => Promise<void>][] = [['lesen', lesen], ['anlegen', anlegen], ['statistik', statistik], ['notizen', notizen]];
const abschnitte: [string, (thema: string) => Promise<void>][] = strecke.map(([name, pruefe], i) => [name, async (thema) => {
  const h = await seite(thema, i ? staende[name]! : ANFANG);
  await pruefe(h);
  assert.deepEqual(h.fehler, []);
  const danach = strecke[i + 1]?.[0];
  if (danach) {
    const ist: Stand = await h.s.evaluate(() => { const w = window as any; return { texte: { ...w.texte }, speicher: { ...localStorage }, bilder: Object.keys(w.bilder) }; });
    if (NEU) staende[danach] = ohneEile(ist);
    else assert.deepEqual(ohneEile(ist), staende[danach], `„${danach}“ beginnt mit einem veralteten Stand. Ist die Änderung gewollt: node vorschau/pruefen.ts neu`);
  }
  await h.s.close();
}]);
const allein = (name: string, pruefe: (h: Seite) => Promise<void>, stand = ANFANG, breite = 390, hoehe = 844): typeof abschnitte[number] => [name, async (thema) => {
  const h = await seite(thema, stand, breite, hoehe);
  await pruefe(h);
  assert.deepEqual(h.fehler, []);
  await h.s.close();
}];

/** Direkt in die Notiz eingefügte Lesezeiten haken Kapitel ab, ohne die Notiz zu ändern. */
const EINGEFUEGT = '---\nlesebuch: true\nseiten: 60\n---\n- [ ] Krise (ab S. 9)\n- [ ] Schule (ab S. 17)\n- [ ] Einwand (ab S. 23)\n\n## Leseprotokoll\n\n- 2026-10-24 12:00 | 46 min | S. 9–22 | Kapitel\n- 2026-10-26 12:00 | 38 min | S. 23–48 | Kapitel\n';
async function eingefuegt({ s }: Seite) {
  const datei = () => s.evaluate(() => (window as any).texte['Priestertum.md'] as string);
  const kreis = (kapitel: string, stand: string) => s.getByLabel(`${kapitel}: ${stand}. Tippen zum Ändern`);
  for (const [kapitel, stand] of [['Krise', 'gelesen'], ['Schule', 'gelesen'], ['Einwand', 'angefangen']] as const) await kreis(kapitel, stand).waitFor();
  assert.equal(await datei(), EINGEFUEGT, 'Notiz bleibt unverändert');
  await kreis('Schule', 'gelesen').click();
  await kreis('Schule', 'nochmal lesen').click();
  await kreis('Schule', 'gelesen').waitFor();
  assert.match(await datei(), /- \[ \] Krise.*\n- \[x\] Schule.*\n- \[ \] Einwand/);
  // Zurücknehmen stellt her, was vorher in der Notiz stand
  await kreis('Krise', 'gelesen').click();
  await kreis('Krise', 'nochmal lesen').waitFor();
  await s.getByText('Rückgängig', { exact: true }).last().click();
  await kreis('Krise', 'gelesen').waitFor();
  assert.match(await datei(), /- \[ \] Krise/);
}

const BIBELJAHR: Stand = { ...ANFANG, texte: {
  'Beispiel-Dogmatik.md': text.replace('lesebuch: true', 'lesebuch: true\nlesenotizen: "[[Notizen Dogmatik]]"'), 'Lesenotizen/Bibellesen.md': bibelbeispiel('2026-12-24'),
  'Notizen Dogmatik.md': `---\nbuch: "[[Beispiel-Dogmatik]]"\n---\n${['Röm 3,28', 'Röm 3,21', 'Joh 1,14'].map((x, i) => `## S. ${300 + i} · Gedanke\n\nText zu ${x}\n\n*2026-12-0${1 + i}* · ${x}\n`).join('\n')}` } };

/** Umschalten auf Englisch: überall englische Texte, die Notizen bleiben, wie sie sind. */
const DEUTSCH = Object.entries(EN).filter(([de, en]) => de !== en && de.replace(/\{\d+\}|[^\p{L}]/gu, '').length > 2)
  .map(([de]) => new RegExp(`^${de.replace(/¦.*/, '').trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d+\}/g, '[^]*')}$`));
async function englisch({ s, hinweis }: Seite, thema: string) {
  const notizen = () => s.evaluate(() => JSON.stringify((window as any).texte)), vorher = await notizen();
  const einstellungen = () => s.evaluate(() => { const e = (window as any).einstellungen; document.body.append(e.containerEl); e.display(); });
  const schalter = () => s.locator('.setting-item').first().locator('.checkbox-container').click();
  /** Bis auf Namen aus den Notizen: kein sichtbarer Text, keine Beschriftung und kein Platzhalter entspricht einem deutschen Text des Plugins. */
  const pruefe = async (wo: string, mindestens = 10) => {
    const { texte, breite } = await s.evaluate(() => {
      for (const d of document.querySelectorAll('details')) d.open = true;
      const texte: string[] = [], weg = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n: Node | null = weg.currentNode; n; n = weg.nextNode()) {
        if (n instanceof Text) { if (!n.parentElement?.closest('style, script, textarea')) texte.push(n.data); }
        else if (n instanceof Element) texte.push(...['aria-label', 'placeholder', 'title'].map((a) => (n as Element).getAttribute(a) ?? ''));
      }
      return { texte: [...new Set(texte.map((t) => t.trim()).filter(Boolean))], breite: document.documentElement.scrollWidth };
    });
    assert.ok(texte.length > mindestens, wo);
    assert.deepEqual(texte.filter((t: string) => !['Theologie', 'Bibel in einem Jahr'].includes(t) && DEUTSCH.some((m) => m.test(t))), [], wo);
    assert.equal(breite, 390, wo);
  };
  await einstellungen();
  await schalter();
  await s.getByText('Shows the plugin in English.').waitFor();
  await pruefe('Einstellungen');
  await s.evaluate(() => (window as any).einstellungen.containerEl.remove());
  const reiter = (name: string) => s.locator('.lf-reiter').getByText(name, { exact: true }).click();
  const dialog = async (name: string, taste = s.locator('.view-content').getByText(name, { exact: true }).first()) => {
    await taste.click();
    await s.locator('.modal').waitFor();
    await pruefe(name);
    await s.keyboard.press('Escape');
    await s.locator('.modal').waitFor({ state: 'detached' });
  };
  await s.getByText('Continue reading', { exact: true }).waitFor();
  await pruefe('Books');
  await dialog('Add new book', s.getByLabel('Add new book'));
  await reiter('Plan');
  await s.getByText('Deadlines', { exact: true }).waitFor();
  await pruefe('Plan');
  await dialog('New deadline');
  await s.getByText('New deadline', { exact: true }).click();
  await s.locator('summary', { hasText: /^Parts of the Bible$/ }).click();
  await s.getByText('Single books and chapters', { exact: true }).click();
  await s.getByRole('button', { name: 'Romans', exact: true }).click();
  await s.getByLabel('Last chapter').selectOption('8');
  assert.equal(await s.getByLabel('What', { exact: true }).inputValue(), 'Rom 1–8');
  await pruefe('Parts of the Bible');
  await s.keyboard.press('Escape');
  await s.locator('.modal').waitFor({ state: 'detached' });
  await reiter('Statistics');
  await s.getByText('Total reading time', { exact: true }).waitFor();
  await pruefe('Statistics');
  await reiter('Notes');
  await s.getByLabel('Search notes').waitFor();
  await pruefe('Notes');
  await reiter('Bible');
  await s.getByText('Whole Bible', { exact: true }).waitFor();
  await pruefe('Bible');
  await s.screenshot({ path: `vorschau/englisch-${thema}.png` });
  await s.getByLabel('Testament', { exact: true }).selectOption('nt');
  await s.getByLabel(/^Hebrews, written: 60–70\sAD \(uncertain\)\. The author is unknown/).click();
  await pruefe('Timeline');
  await dialog('Another plan');
  await dialog('Enter or paste');
  assert.equal(await notizen(), vorher, 'die Notizen bleiben');
  // Englische Eingabe, deutsche Notiz
  await s.getByText('Add reading', { exact: true }).click();
  await s.getByLabel('What', { exact: true }).fill('John 3:16; Rom 1');
  await s.getByText('Save', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await s.evaluate(() => (window as any).texte['Lesenotizen/Bibellesen.md']), /2026-12-24 \| Joh 3,16; Röm 1/);
  await reiter('Books');
  await s.locator('.lf-buch-name').getByText('Beispiel-Dogmatik', { exact: true }).click();
  await s.getByText('Add past session', { exact: true }).first().waitFor();
  await pruefe('Buch');
  await dialog('Add past session');
  for (const name of ['Notes', 'History', 'Book']) { await s.locator('.lf-reiter').getByText(name).click(); await pruefe(`Buch, ${name}`); }
  await dialog('Edit');
  await s.locator('.lf-reiter').getByText('Chapters').click();
  // Der Lesestatus am Filterknopf, die Stelle im Lesebildschirm und die Meldung zu einer unbekannten DOI
  await s.locator('.lf-zurueck').click();
  await s.locator('.lf-filter').click();
  await s.getByLabel('Reading status', { exact: true }).selectOption('Lese ich');
  await s.locator('.lf-filter').getByText('Filter: Reading', { exact: true }).waitFor();
  await s.getByLabel('Reading status', { exact: true }).selectOption('');
  await reiter('Bible');
  await s.getByText('Read with timer', { exact: true }).click();
  assert.equal(await s.locator('.lf-held-titel').textContent(), 'Luke 17');
  await pruefe('Lesebildschirm Bibel', 4);
  await s.locator('.lf-vier').getByText('Question', { exact: true }).click();
  assert.equal(await s.getByLabel('Passage', { exact: true }).inputValue(), 'Luke 17');
  await pruefe('Bibelnotiz');
  await s.getByLabel('Note', { exact: true }).fill('Why?');
  await s.locator('.modal').getByText('Save', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  assert.match(await s.evaluate(() => (window as any).texte['Lesenotizen/Bibelnotizen.md']), /## Lk 17 · Frage\n/);
  await s.getByText('Finish', { exact: true }).click();
  assert.equal(await s.getByLabel('What', { exact: true }).inputValue(), 'Luke 17');
  await s.locator('.modal').getByText('Discard', { exact: true }).click();
  await s.locator('.modal').waitFor({ state: 'detached' });
  await reiter('Books');
  await s.getByLabel('Add new book').click();
  await s.getByLabel('Type', { exact: true }).selectOption('Aufsatz');
  await s.getByLabel('DOI', { exact: true }).fill('10.1000/unbekannt');
  await s.locator('.setting-item', { has: s.getByLabel('DOI', { exact: true }) }).getByText('Search', { exact: true }).click();
  await hinweis('Nothing was found for this DOI.');
  await s.keyboard.press('Escape');
  await s.locator('.lf-buch-name').getByText('Beispiel-Dogmatik', { exact: true }).click();
  // Und zurück
  await einstellungen();
  await schalter();
  await s.getByText('Zeigt das Plugin auf Englisch.').waitFor();
  await s.getByText('Lesezeit nachtragen', { exact: true }).first().waitFor();
}

if (NEU) {
  for (const [name, pruefe] of abschnitte) { await pruefe('light'); console.log(name); }
  writeFileSync(STAENDE, `${JSON.stringify(staende, null, 1)}\n`);
} else {
  const viele: Stand = { ...staende.notizen!, texte: { ...staende.notizen!.texte, 'Lesenotizen/Leseplan.md': '---\nleseplan: true\n---\n## Termine\n\n- 2026-12-31 | #termin/Dogmatik_II\n\n## Leseziele\n\n- Theologie | 3000 min | Woche\n- Alle Bücher | 45 min | Tag\n' } };
  viele.speicher = { d: JSON.stringify({ ...JSON.parse(viele.speicher.d!), buch: '', uhr: null, verschieden: [['Bücher/Einführung Theologie.md', 'Bücher/Ethik neu.md']] }) };
  for (let i = 1; i <= 33; i++) viele.texte[`Band ${i}.md`] = `---\nlesebuch: true\nautor: "Muster, Eva"\nseiten: 300\nthemen: ["${['Theologie', 'Exegese', 'Philosophie', 'Roman'][i % 4]}"]\n---\n- [ ] Erstes Kapitel (ab S. 1)\n- [ ] Zweites (ab S. ${150 + i})\n\n## Leseprotokoll\n\n- 2026-${String(1 + i % 12).padStart(2, '0')}-${String(1 + i % 23).padStart(2, '0')} 19:30 | ${20 + i} min | S. 1–${9 + i} | Erstes Kapitel\n`;
  abschnitte.push(['englisch', async (thema) => {
    const h = await seite(thema, BIBELJAHR);
    await englisch(h, thema);
    assert.deepEqual(h.fehler, []);
    await h.s.close();
  }], allein('eingefuegt', eingefuegt, { texte: { 'Priestertum.md': EINGEFUEGT }, speicher: { d: JSON.stringify({ buch: 'Priestertum.md' }) }, bilder: [] }), allein('durchgang', durchgang), allein('aufsatz', aufsatz), allein('ausgaben', ausgaben), allein('anfang', anfang, { texte: {}, speicher: {}, bilder: [] }), allein('ordnung', ordnung, viele), allein('bibel', bibel), allein('terminbibel', terminbibel), allein('bibelnotizen', bibelnotizen, { texte: {}, speicher: {}, bilder: [] }), allein('bibeljahr', bibeljahr, BIBELJAHR), allein('breiten 320', breiten, viele, 320, 568), allein('breiten 1400', breiten, viele, 1400, 900));
  const offen = abschnitte.flatMap(([name, pruefe]) => ['light', 'dark'].map((thema) => async () => {
    const beginn = Date.now();
    try { await pruefe(thema); } catch (e) { process.exitCode = 1; console.error(`${name} ${thema}: FEHLER\n`, e); return; }
    console.log(`${name} ${thema} ok (${((Date.now() - beginn) / 1000).toFixed(1)} s)`);
  }));
  // Eigener Browser, zählt aber wie eine Seite. Die Seiten warten fast nur, acht gleichzeitig lasten vier Kerne nicht aus.
  offen.unshift(() => new Promise<void>((fertig) => { spawn(process.execPath, ['vorschau/stoerungen.ts'], { stdio: 'inherit' }).on('close', (code) => { if (code) process.exitCode = 1; fertig(); }); }));
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x = offen.shift(); x; x = offen.shift()) await x(); }));
}
await browser.close();
