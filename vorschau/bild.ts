// Zeichnet docs/uebersicht.png und docs/overview.png für die beiden README mit erfundenen Büchern: npm run vorschau, dann node vorschau/bild.ts
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beispiel, bibelbeispiel } from './beispiel.ts';
import { trageEin } from '../src/kern.ts';
import { letzteTage } from '../src/auswertung.ts';
import { neueNotiz } from '../src/inhalt.ts';
const { chromium } = createRequire(import.meta.url)('playwright');

const HEUTE = '2026-12-24';
const REIHE: [string, string, string, number, string, number][] = [
  ['Ethik im Gespräch', 'Beispiel, Max', 'Theologie', 320, '#7a4b3a', 14], ['Geschichte der Stadt', 'Probe, Lea', 'Geschichte', 448, '#3f6b5c', 9],
  ['Der stille Fluss', 'Muster, Jan', 'Roman', 280, '#5b4b7d', 22], ['Predigen lernen', 'Beispiel, Ida', 'Theologie', 190, '#a06a2c', 5],
  ['Denken und Sein', 'Probe, Kurt', 'Philosophie', 512, '#374a68', 7]];
const texte: Record<string, string> = {}, farben: Record<string, string> = { 'Beispiel-Dogmatik.png': '#27455c' };
const kopf = (t: string, autor: string, thema: string, bild: string) => t.replace('lesebuch: true', `lesebuch: true\nautor: "${autor}"\nthemen: ["${thema}"]\ntitelbild: "${bild}"`);
texte['Beispiel-Dogmatik.md'] = kopf(beispiel(HEUTE), 'Muster, Eva', 'Theologie', 'Beispiel-Dogmatik.png');
texte['Lesenotizen/Bibellesen.md'] = bibelbeispiel(HEUTE);
const tage = letzteTage(HEUTE, 60);
REIHE.forEach(([titel, autor, thema, seiten, farbe, mal], i) => {
  const [a, b, c] = [24 + i * 3, 110 + i * 5, 170 + i * 4];
  let t = neueNotiz(`Einleitung 1\nErster Teil ${a}\nZweiter Teil ${b}\nSchluss ${c}`, { seiten }), von = 1;
  for (let j = 0; j < mal; j++) {
    const bis = Math.min(seiten, von + 9 + ((j * 7 + i) % 8));
    t = trageEin(t, { datum: tage[Math.min(58, 4 + i + j * 3)]!, zeit: `${17 + (j % 4)}:1${i}`, minuten: 20 + ((j * 11 + i * 5) % 30), seiten: { von, bis }, abschnitt: von < a ? 'Einleitung' : von < b ? 'Erster Teil' : von < c ? 'Zweiter Teil' : 'Schluss' });
    von = bis + 1;
  }
  texte[`${titel}.md`] = kopf(t, autor, thema, `${titel}.png`);
  farben[`${titel}.png`] = farbe;
});

/** Die erfundenen Bücher für das englische Bild. Längere Wörter vor kürzeren, die darin stecken. */
const ENGLISCH: [string, string][] = [
  ['Beispiel-Dogmatik', 'Sample Dogmatics'], ['Ethik im Gespräch', 'Ethics in Dialogue'], ['Geschichte der Stadt', 'History of the City'],
  ['Der stille Fluss', 'The Quiet River'], ['Predigen lernen', 'Learning to Preach'], ['Denken und Sein', 'Thinking and Being'],
  ['Muster, Eva', 'Sample, Eva'], ['Muster, Jan', 'Sample, Jan'], ['Beispiel, ', 'Example, '], ['Probe, ', 'Specimen, '],
  ['"Theologie"', '"Theology"'], ['"Geschichte"', '"History"'], ['"Roman"', '"Fiction"'], ['"Philosophie"', '"Philosophy"'],
  ['Einleitung', 'Introduction'], ['Erster Teil', 'Part One'], ['Zweiter Teil', 'Part Two'], ['Schluss', 'Conclusion'],
  ['Begriff der Dogmatik', 'The Concept of Dogmatics'], ['Schrift und Tradition', 'Scripture and Tradition'], ['Glaube und Vernunft', 'Faith and Reason'],
  ['Gotteslehre', 'Doctrine of God'], ['Wesen und Eigenschaften Gottes', 'Being and Attributes of God'], ['Trinitätslehre', 'Doctrine of the Trinity'],
  ['Schöpfung und Mensch', 'Creation and Humanity'], ['Schöpfung und Vorsehung', 'Creation and Providence'], ['Sünde', 'Sin'],
  ['Christologie', 'Christology'], ['Person Christi', 'The Person of Christ'], ['Zwei-Naturen-Lehre', 'The Two Natures'], ['Versöhnung', 'Atonement'],
  ['Soteriologie', 'Soteriology'], ['Rechtfertigung', 'Justification'], ['Heiligung', 'Sanctification'],
  ['Ekklesiologie und Sakramente', 'Ecclesiology and Sacraments'], ['Kirche', 'The Church'], ['Taufe', 'Baptism'], ['Abendmahl', "The Lord's Supper"],
  ['Eschatologie', 'Eschatology'], ['Tod und Auferstehung', 'Death and Resurrection'], ['Vollendung', 'Consummation'],
  ['Bibel in einem Jahr', 'Bible in a year']];
const uebersetze = (x: Record<string, string>) => Object.fromEntries(Object.entries(x).map((paar) => paar.map((y) => ENGLISCH.reduce((t, [de, en]) => t.replaceAll(de, en), y))));

const css = readFileSync('vorschau/obsidian.css', 'utf8') + readFileSync('styles.css', 'utf8');
const browser = await chromium.launch();
for (const [sprache, ziel] of [['de', 'docs/uebersicht.png'], ['en', 'docs/overview.png']] as const) {
  const en = sprache === 'en';
  const bilder = await Promise.all(['Start', 'Buch', 'Bibel', 'Statistik'].map(async (was) => {
    const s = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
    s.setDefaultTimeout(5000);
    await s.route('http://test/', (r: any) => r.fulfill({ contentType: 'text/html', body: `<meta charset=utf8><style>${css}</style><body class="theme-light is-mobile is-phone"><div id=app class=view-content></div>` }));
    await s.clock.install({ time: new Date(2026, 11, 24, 21) });
    await s.goto('http://test/');
    await s.addScriptTag({ path: 'vorschau/bundle.js' });
    await s.evaluate(async ([t, f, sprache]: any) => {
      const w = window as any;
      for (const [p, x] of Object.entries(t)) w.setze(p, x);
      for (const [p, farbe] of Object.entries(f) as [string, string][]) {
        const c = document.createElement('canvas'), g = c.getContext('2d')!;
        c.width = 300; c.height = 450;
        g.fillStyle = farbe; g.fillRect(0, 0, 300, 450);
        g.fillStyle = '#ffffffdd'; g.fillRect(30, 60, 40, 5); g.font = '600 38px sans-serif';
        p.replace('.png', '').split(/[ -]/).forEach((x, i) => g.fillText(x, 30, 120 + i * 46));
        w.bilder[p] = c.toDataURL();
      }
      await w.starte();
      if (sprache === 'en') { w.plugin.stelleSpracheUm('en'); w.plugin.zeichne(); }
    }, [...(en ? [texte, farben].map(uebersetze) : [texte, farben]), sprache]);
    await s.locator('.lf-buch-name').first().waitFor();
    if (was === 'Buch') { await s.locator('.lf-buch-name').getByText(en ? 'Sample Dogmatics' : 'Beispiel-Dogmatik', { exact: true }).click(); await s.locator('.lf-zurueck').waitFor(); }
    if (was === 'Bibel') { await s.locator('.lf-reiter').getByText(en ? 'Bible' : 'Bibel').click(); await s.locator('.lf-bibelregal').first().waitFor(); }
    if (was === 'Statistik') { await s.locator('.lf-reiter').getByText(en ? 'Statistics' : 'Statistik').click(); await s.locator('#lf-kalender').waitFor(); await s.locator('#lf-kalender').evaluate((x: HTMLElement) => x.scrollIntoView()); }
    await s.waitForTimeout(200);
    return (await s.screenshot()).toString('base64');
  }));
  const s = await browser.newPage({ viewport: { width: 1700, height: 860 }, deviceScaleFactor: 1.4 });
  await s.setContent(`<body style="margin:0;height:100vh;display:flex;gap:30px;align-items:center;justify-content:center;background:#eceaf4">${bilder.map((b) => `<img src="data:image/png;base64,${b}" style="width:380px;border-radius:28px;box-shadow:0 6px 24px #0003">`).join('')}`);
  await s.screenshot({ path: ziel });
  await s.close();
}
await browser.close();
