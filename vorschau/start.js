import Plugin from '../src/main.ts';
window.starte = async () => { const p = (window.plugin = new Plugin(window.app)); await p.onload(); await p.oeffne(); };
