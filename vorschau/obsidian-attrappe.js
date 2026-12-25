// Minimale Nachbildung der Obsidian-API, nur für den Test im Browser. Das Aussehen steht in obsidian.css.
import {
  Calendar, CalendarCheck, Camera, ChartColumn, Check, ChevronLeft, ChevronRight, Circle, CircleCheck, CircleDot, CircleHelp, Copy, FileText, Flame, Library, Lightbulb, List,
  Pause, Pencil, Play, Plus, Quote, RotateCcw, Settings2, Share, SlidersHorizontal, Sparkles, StickyNote, Target, Timer, Trash2, Undo2, X, createElement,
} from 'lucide';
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
export class Notice {
  constructor(t, ms = 5000) {
    (window.hinweise ??= []).push(typeof t === 'string' ? t : t.textContent);
    if (typeof t === 'string') return; // verdeckte in den Prüfungen nur die Knöpfe
    this.e = document.body.createDiv({ cls: 'notice' });
    this.e.append(t);
    this.e.addEventListener('click', () => this.hide()); // wie in Obsidian
    setTimeout(() => this.hide(), ms);
  }
  hide() { this.e?.remove(); }
}
export const debounce = (f, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(f, ms); }; };
const SYMBOLE = {
  calendar: Calendar, 'calendar-check': CalendarCheck, camera: Camera, 'chart-column': ChartColumn, check: Check, 'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, circle: Circle,
  'circle-check': CircleCheck, 'circle-dot': CircleDot, 'circle-help': CircleHelp, copy: Copy, 'file-text': FileText, flame: Flame, library: Library, lightbulb: Lightbulb, list: List, pause: Pause,
  pencil: Pencil, play: Play, plus: Plus, quote: Quote, 'rotate-ccw': RotateCcw, 'settings-2': Settings2, share: Share, 'sliders-horizontal': SlidersHorizontal, sparkles: Sparkles,
  'sticky-note': StickyNote, target: Target, timer: Timer, 'trash-2': Trash2, 'undo-2': Undo2, x: X,
};
export const setIcon = (e, n) => {
  // Obsidian zeigt bei einem falschen Namen einfach nichts, hier soll es auffallen.
  if (!SYMBOLE[n]) throw new Error(`Symbol „${n}“ fehlt in der Attrappe`);
  e.replaceChildren(createElement(SYMBOLE[n], { class: `svg-icon lucide-${n}` }));
};
export class ItemView { constructor(l) { this.leaf = l; this.app = window.app; this.contentEl = l.el; } registerInterval() {} registerDomEvent(e, n, f, o) { e.addEventListener(n, f, o); } }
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
  open() {
    window.offenerDialog = this;
    this.containerEl = document.body.createDiv({ cls: 'modal-container' });
    this.containerEl.createDiv({ cls: 'modal-bg' }).addEventListener('click', () => this.close());
    this.m = this.containerEl.createDiv({ cls: 'modal' });
    const x = this.m.createDiv({ cls: 'modal-close-button' });
    setIcon(x, 'x');
    x.addEventListener('click', () => this.close());
    this.taste = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.modal')].at(-1) === this.m) this.close(); };
    document.addEventListener('keydown', this.taste);
    this.titleEl = this.m.createDiv({ cls: 'modal-header' }).createDiv({ cls: 'modal-title' });
    this.contentEl = this.m.createDiv({ cls: 'modal-content' });
    this.onOpen();
  }
  close() { document.removeEventListener('keydown', this.taste); this.onClose(); this.containerEl.remove(); }
}
export class Setting {
  constructor(el) {
    this.settingEl = el.createDiv({ cls: 'setting-item' });
    const info = this.settingEl.createDiv({ cls: 'setting-item-info' });
    this.nameEl = info.createDiv({ cls: 'setting-item-name' });
    this.descEl = info.createDiv({ cls: 'setting-item-description' });
    this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
  }
  // aria-label nur für die Prüfungen, Obsidian verbindet Name und Feld nicht.
  setName(n) { this.n = n; this.nameEl.textContent = n; this.controlEl.querySelector('input,select')?.setAttribute('aria-label', n); return this; }
  setDesc(t) { this.descEl.textContent = t; return this; }
  addText(f) { const i = this.controlEl.createEl('input', { attr: { type: 'text', 'aria-label': this.n } }); const t = { inputEl: i, setPlaceholder(p) { i.placeholder = p; return t; }, setValue(v) { i.value = v; return t; }, onChange(g) { i.addEventListener('input', () => g(i.value)); return t; } }; f(t); return this; }
  addDropdown(f) { const s = this.controlEl.createEl('select', { cls: 'dropdown', attr: { 'aria-label': this.n } }); const t = { addOptions(o) { for (const [v, x] of Object.entries(o)) s.createEl('option', { value: v, text: x }); return t; }, setValue(v) { s.value = v; return t; }, onChange(g) { s.addEventListener('change', () => g(s.value)); return t; } }; f(t); return this; }
  addButton(f) { const e = this.controlEl.createEl('button'); const b = { buttonEl: e, setButtonText(t) { e.textContent = t; return b; }, setCta() { e.className = 'mod-cta'; return b; }, setDisabled(v) { e.disabled = v; return b; }, setWarning() { e.className = 'mod-warning'; return b; }, onClick(g) { e.addEventListener('click', g); return b; } }; f(b); return this; }
  addToggle(f) { this.settingEl.addClass('mod-toggle'); const e = this.controlEl.createDiv({ cls: 'checkbox-container' }); const t = { setValue(v) { e.classList.toggle('is-enabled', v); return t; }, onChange(g) { e.addEventListener('click', () => g(e.classList.toggle('is-enabled'))); return t; } }; f(t); return this; }
}
export const requestUrl = async ({ url, headers }) => {
  (window.anfragen ??= []).push(url);
  if (headers) (window.kopfzeilen ??= {})[url] = headers;
  const a = Object.entries(window.antworten ?? {}).find(([teil]) => url.includes(teil))?.[1];
  if (!a) return { status: 404, text: '', json: null, arrayBuffer: new ArrayBuffer(0) };
  if (a === 'aus') throw new Error('offline');
  return { status: 200, text: typeof a === 'string' ? a : JSON.stringify(a), json: a, arrayBuffer: a.bild ? Uint8Array.from(atob(a.bild), (c) => c.charCodeAt(0)).buffer : new ArrayBuffer(0) };
};
const bilder = (window.bilder = {});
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
  vault: { getName: () => 'Mein Vault', createFolder: async (p) => { dateien[p] = { ordner: p, path: p }; }, getAbstractFileByPath: (p) => dateien[p] ?? null, getResourcePath: (d) => bilder[d.path], createBinary: async (p, b) => { bilder[p] = URL.createObjectURL(new Blob([b])); return new TFile(p); }, on: (n, f) => { if (n === 'rename') umbenannt.push(f); }, getMarkdownFiles: () => Object.values(dateien).filter((d) => d instanceof TFile && d.path.endsWith('.md')), cachedRead: async (d) => texte[d.path], read: async (d) => texte[d.path], process: async (d, f) => setze(d.path, f(texte[d.path])), create: async (p, t) => { if (texte[p]) throw new Error('File already exists.'); setze(p, t); return dateien[p]; } },
  workspace: { onLayoutReady: (f) => f(), getLeavesOfType: () => blaetter, revealLeaf: async () => {}, getLeaf: () => { const l = { el: document.getElementById('app'), async setViewState() { l.view = window.app.fabrik(l); blaetter.push(l); await l.view.onOpen(); }, async openFile(d, o) { window.geoeffnet = [d.path, o]; } }; return l; } },
};
