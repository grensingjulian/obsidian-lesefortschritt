// Minimale Nachbildung der Obsidian-API, nur für den Test im Browser.
const P = Node.prototype; // auch für Fragmente
P.createEl = function (t, o = {}) { const e = document.createElement(t); if (o.cls) e.className = o.cls; if (o.text != null) e.textContent = o.text; if (o.value != null) e.value = o.value; for (const [k, v] of Object.entries(o.attr ?? {})) e.setAttribute(k, v); this.append(e); return e; };
P.createDiv = function (o) { return this.createEl('div', o); };
P.createSpan = function (o) { return this.createEl('span', o); };
P.instanceOf = function (t) { return this instanceof t; };
P.empty = function () { this.replaceChildren(); };
P.addClass = function (c) { this.classList.add(c); };
P.setText = function (t) { this.textContent = t; };
export class TFile { constructor(p) { this.path = p; this.basename = p.split('/').pop().replace(/\.md$/, ''); this.stat = { mtime: Date.now() }; } }
navigator.share = async (d) => { window.geteilt = d; }; // wie am iPhone
window.createSpan = (o) => document.createElement('div').createSpan(o);
window.createFragment = (f) => { const x = document.createDocumentFragment(); f(x); return x; };
export class Notice { constructor(t) { (window.hinweise ??= []).push(typeof t === 'string' ? t : t.textContent); if (typeof t !== 'string') { this.e = document.body.createDiv({ cls: 'notice' }); this.e.append(t); } } hide() { this.e?.remove(); } }
export const debounce = (f, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };
const Z = { circle: '○', 'circle-dot': '◐', 'circle-check': '✓', 'rotate-ccw': '↻', plus: '+', 'trash-2': '✕', 'undo-2': '↶', play: '▶' };
export const setIcon = (e, n) => { e.textContent = Z[n] ?? n; };
export class ItemView { constructor(l) { this.leaf = l; this.app = window.app; this.contentEl = l.el; } registerInterval() {} }
export class Plugin {
  constructor(app) { this.app = app; }
  async loadData() { return JSON.parse(localStorage.getItem('d') ?? 'null'); }
  async saveData(d) { localStorage.setItem('d', JSON.stringify(d)); }
  registerView(t, f) { this.app.fabrik = f; } registerDomEvent(e, n, f) { e.addEventListener(n, f); } registerInterval() {} addRibbonIcon() {} addSettingTab(t) { window.einstellungen = t; } addCommand() {} registerObsidianProtocolHandler(n, f) { window.link = f; } registerEvent() {}
}
export const normalizePath = (p) => p.replace(/\/+/g, '/').replace(/^\/|\/$/g, '');
export class PluginSettingTab { constructor(app) { this.app = app; this.containerEl = document.createElement('div'); } }
export class Modal {
  constructor(app) { this.app = app; }
  open() { this.m = document.body.createDiv({ cls: 'modal' }); this.titleEl = this.m.createEl('h2'); this.contentEl = this.m.createDiv(); this.onOpen(); }
  close() { this.onClose(); this.m.remove(); }
}
export class Setting {
  constructor(el) { this.el = this.controlEl = el.createDiv({ cls: 'setting' }); }
  setName(n) { this.n = n; (this.nameEl ??= this.el.createSpan()).textContent = n; this.el.querySelector('input,select')?.setAttribute('aria-label', n); return this; }
  setDesc() { return this; }
  addText(f) { const i = this.el.createEl('input', { attr: { 'aria-label': this.n } }); const t = { inputEl: i, setPlaceholder(p) { i.placeholder = p; return t; }, setValue(v) { i.value = v; return t; }, onChange(g) { i.addEventListener('input', () => g(i.value)); return t; } }; f(t); return this; }
  addToggle(f) { const i = this.el.createEl('input', { attr: { type: 'checkbox', 'aria-label': this.n } }); const t = { toggleEl: i, setValue(v) { i.checked = v; return t; }, onChange(g) { i.addEventListener('change', () => g(i.checked)); return t; } }; f(t); return this; }
  addDropdown(f) { const s = this.el.createEl('select', { attr: { 'aria-label': this.n } }); const t = { addOptions(o) { for (const [v, x] of Object.entries(o)) s.createEl('option', { value: v, text: x }); return t; }, setValue(v) { s.value = v; return t; }, onChange(g) { s.addEventListener('change', () => g(s.value)); return t; } }; f(t); return this; }
  addButton(f) { const e = this.el.createEl('button'); const b = { buttonEl: e, setButtonText(t) { e.textContent = t; return b; }, setCta() { e.className = 'mod-cta'; return b; }, onClick(g) { e.addEventListener('click', g); return b; } }; f(b); return this; }
}
export const requestUrl = async ({ url }) => {
  (window.anfragen ??= []).push(url);
  const a = Object.entries(window.antworten ?? {}).find(([teil]) => url.includes(teil))?.[1];
  if (!a) return { status: 404, text: '', json: null, arrayBuffer: new ArrayBuffer(0) };
  if (a === 'aus') throw new Error('offline');
  return { status: 200, text: typeof a === 'string' ? a : '', json: a, arrayBuffer: a.bild ? Uint8Array.from(atob(a.bild), (c) => c.charCodeAt(0)).buffer : new ArrayBuffer(0) };
};
const bilder = {};
const texte = (window.texte = {}), dateien = {};
const horcher = [], umbenannt = [];
const kopfdaten = (t) => {
  const m = /^---\n([\s\S]*?)\n---/.exec(t.replace(/\r\n/g, '\n'));
  if (!m) return undefined;
  return Object.fromEntries(m[1].split('\n').map((z) => { const i = z.indexOf(': '); return [z.slice(0, i), JSON.parse(z.slice(i + 2))]; }));
};
const cache = { getFileCache: (d) => ({ frontmatter: kopfdaten(texte[d.path]) }), getFirstLinkpathDest: (p) => (dateien[`${p}.md`] ?? (bilder[p] ? new TFile(p) : null)), on: (n, f) => { if (n === 'changed') horcher.push(f); } };
const setze = (p, t) => { texte[p] = t; dateien[p] ??= new TFile(p); horcher.forEach((f) => f(dateien[p])); };
window.setze = setze;
const blaetter = [];
window.app = {
  loadLocalStorage: (n) => JSON.parse(localStorage.getItem(`v-${n}`) ?? 'null'), saveLocalStorage: (n, w) => localStorage.setItem(`v-${n}`, JSON.stringify(w)),
  metadataCache: cache,
  fileManager: {
    renameFile: async (d, p) => { const alt = d.path; texte[p] = texte[alt]; dateien[p] = d; delete texte[alt]; delete dateien[alt]; d.path = p; d.basename = new TFile(p).basename; umbenannt.forEach((f) => f(d, alt)); },
    getAvailablePathForAttachment: async (n) => { let p = n; for (let i = 1; bilder[p]; i++) p = n.replace(/(\.\w+)$/, ` ${i}$1`); return p; },
    processFrontMatter: async (d, f) => { const o = kopfdaten(texte[d.path]); f(o); setze(d.path, texte[d.path].replace(/^---\r?\n[\s\S]*?\n---/, `---\n${Object.entries(o).map(([a, b]) => `${a}: ${JSON.stringify(b)}`).join('\n')}\n---`)); },
  },
  vault: { createFolder: async (p) => { dateien[p] = { ordner: p, path: p }; }, getAbstractFileByPath: (p) => dateien[p] ?? null, getResourcePath: (d) => bilder[d.path], createBinary: async (p, b) => { bilder[p] = URL.createObjectURL(new Blob([b])); return new TFile(p); }, on: (n, f) => { if (n === 'rename') umbenannt.push(f); }, getMarkdownFiles: () => Object.values(dateien).filter((d) => d instanceof TFile && d.path.endsWith('.md')), cachedRead: async (d) => texte[d.path], read: async (d) => texte[d.path], process: async (d, f) => setze(d.path, f(texte[d.path])), create: async (p, t) => { if (texte[p]) throw new Error('File already exists.'); setze(p, t); return dateien[p]; } },
  workspace: { onLayoutReady: (f) => f(), getLeavesOfType: () => blaetter, revealLeaf: async () => {}, getLeaf: () => { const l = { el: document.getElementById('app'), async setViewState() { l.view = window.app.fabrik(l); blaetter.push(l); await l.view.onOpen(); }, async openFile(d, o) { window.geoeffnet = [d.path, o]; } }; return l; } },
};
