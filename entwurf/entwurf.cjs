const {chromium}=require('playwright');
const S=__dirname;
const css=`
.e{padding-bottom:110px!important}.e *{box-sizing:border-box}
.e .row{display:flex;align-items:center;gap:12px}.e .sp{flex:1;min-width:0}
.e .mut{color:var(--text-muted);font-size:13px;line-height:1.4}.e b,.e h3{font-weight:600}.e h3{font-size:17px;margin:22px 0 10px;display:flex;justify-content:space-between;align-items:center}
.e .hero{background:var(--background-secondary);border-radius:18px;padding:14px;display:flex;gap:14px}
.e .cov{border-radius:8px;object-fit:cover;aspect-ratio:2/3;display:block}
.e .cta{background:var(--interactive-accent);color:var(--text-on-accent);border-radius:22px;height:44px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:600;font-size:15px}
.e .bar{height:6px;border-radius:3px;background:var(--background-modifier-border);overflow:hidden}.e .bar i{display:block;height:100%;background:#257de0;border-radius:3px}
.e .tabs{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;background:var(--background-secondary);border-radius:14px;padding:4px;margin:12px 0}
.e .tabs div{height:44px;border-radius:11px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;gap:1px;color:var(--text-muted)}
.e .tabs .on{background:var(--background-primary);color:var(--text-normal);font-weight:600;box-shadow:0 1px 3px #0002}
.e .tabs svg{width:18px;height:18px}.e svg{flex:none}
.e .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 12px}.e .grid .cov{width:100%}
.e .grid .t{font-size:13px;font-weight:600;line-height:1.25;margin-top:6px;overflow-wrap:anywhere}
.e .goal{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;background:var(--background-secondary);margin-top:10px;font-size:14px}
.e .kap{display:flex;align-items:center;gap:10px;min-height:52px;border-bottom:1px solid var(--background-modifier-border)}.e .kap .m{width:5px;height:34px;border-radius:3px}
.e .kap svg{color:var(--text-muted);width:20px;height:20px}
.e .chip{font-size:13px;color:var(--text-muted);font-weight:400;display:flex;gap:4px;align-items:center}.e .chip svg{width:15px;height:15px}
.e .st{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin:12px 0}.e .st b{display:block;font-size:17px}
.e .ico{width:44px;height:44px;border-radius:22px;background:var(--background-primary);display:flex;align-items:center;justify-content:center;flex:none}
.e .karte{height:26px;border-radius:5px;overflow:hidden;position:relative;background:#e7e7e7;margin-top:4px}.e .karte i{position:absolute;top:0;bottom:0}
.e.lesen{display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:26px!important}
.e .zeit{font-size:64px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-2px;line-height:1.1;margin-top:18px}
.e .vier{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:100%;margin-top:26px}.e .vier div{background:var(--background-secondary);border-radius:16px;height:76px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:13px}
`;
(async()=>{
 const b=await chromium.connectOverCDP('http://localhost:9333');
 const p=b.contexts()[0].pages().find(x=>x.url().includes('index.html'));
 const c=await p.context().newCDPSession(p);await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await p.evaluate(async()=>{await app.plugins.loadManifests();await app.plugins.enablePlugin('zz-hilfe')});
 await p.evaluate(()=>{const l=app.plugins.plugins.lesefortschritt;if(l.daten.uhr)return l.stoppe()});
 await p.addStyleTag({content:css});
 const show=async(n,html,cls='')=>{await p.evaluate(([html,cls])=>{const l=app.plugins.plugins.lesefortschritt;l.zeichne=()=>{};const e=document.querySelector('.lf');e.innerHTML='';let d=e;d.className='view-content lf e '+cls;const pic=x=>app.vault.getResourcePath(app.vault.getAbstractFileByPath('Anhang/Titelbild '+x+'.jpg'));
   d.innerHTML=html.replace(/@(\d)/g,(_,x)=>pic(x));d.querySelectorAll('[data-i]').forEach(x=>{const s=document.createElement('span');s.style.display='contents';x.prepend(s);window.__o.setIcon(s,x.dataset.i)});d.scrollTop=0},[html,cls]);await p.waitForTimeout(500);await p.screenshot({path:`${S}/e-${n}.png`})};
 const bar=x=>`<div class="bar"><i style="width:${x}%"></i></div>`;
 const buch=(i,t,x)=>`<div><img class="cov" src="@${i}"><div class="t">${t}</div><div class="mut">${x} %</div></div>`;
 await show('start',`
  <div class="hero"><img class="cov" src="@1" style="width:92px"><div class="sp" style="display:flex;flex-direction:column;gap:6px"><b style="font-size:17px">Grundriss der Dogmatik</b><div class="mut">6.3 Abendmahl · ab S. 613</div>${bar(32)}<div class="cta" data-i="play" style="margin-top:auto">Weiterlesen</div></div></div>
  <div class="goal"><span class="sp"><b>Heute 20</b> von 45 min</span><span style="width:120px">${bar(44)}</span></div>
  <div class="tabs"><div class="on" data-i="library">Bücher</div><div data-i="calendar-check">Planen</div><div data-i="sticky-note">Notizen</div><div data-i="chart-column">Statistik</div></div>
  <h3>Meine Bücher <span class="chip" data-i="sliders-horizontal">Filter</span></h3>
  <div class="grid">${buch(1,'Grundriss der Dogmatik',32)}${buch(2,'Leben eines Reformators',43)}${buch(4,'Einführung in das Alte Testament und seine Umwelt',7)}${buch(3,'Zellbiologie kompakt',17)}${buch(5,'Kleine Geschichte der Philosophie',0)}<div><div class="cov" style="width:100%;border:2px dashed var(--background-modifier-border);display:flex;align-items:center;justify-content:center" data-i="plus"></div><div class="t">Neues Buch</div></div></div>`);
 const f=['#e7e7e7','#f0a09d','#e36d6c','#c73a3d','#8a1b22'];
 const kap=(ic,s,t,u)=>`<div class="kap"><span data-i="${ic}" style="display:contents"></span><span class="m" style="background:${f[s]}"></span><span class="sp">${t}<div class="mut">${u}</div></span><span data-i="play" style="display:contents"></span></div>`;
 const seg=[[0,3,2],[3,2,1],[20,7,1],[42,6,1],[50,4,4],[62,3,2],[65,4,1],[84,2,2]].map(([l,w,s])=>`<i style="left:${l}%;width:${w}%;background:${f[s]}"></i>`).join('');
 await show('buch',`
  <div class="hero"><img class="cov" src="@1" style="width:92px"><div class="sp" style="display:flex;flex-direction:column;gap:5px"><b style="font-size:17px">Grundriss der Dogmatik</b><div class="mut">Muster, Eva</div>${bar(32)}<div class="mut">32 % · 6.3 Abendmahl</div><div class="cta" data-i="play" style="margin-top:auto">Ab S. 613 lesen</div></div></div>
  <div class="st"><div><b>15 h 45</b><span class="mut">Lesezeit</span></div><div><b>322</b><span class="mut">Seiten</span></div><div><b>2,9 min</b><span class="mut">je Seite</span></div></div>
  <div class="tabs"><div class="on" data-i="list">Kapitel</div><div data-i="sticky-note">Notizen 3</div><div data-i="chart-column">Verlauf</div><div data-i="settings-2">Buch</div></div>
  <div class="karte">${seg}</div>
  <h3 style="margin-top:14px">§ 1 Prolegomena <span class="chip">43 %</span></h3>
  ${kap('circle-check',2,'1.1 Begriff der Dogmatik','S. 1–24 · 1 h 15')}${kap('circle-dot',1,'1.2 Schrift und Tradition','S. 25–60 · 39 %')}${kap('circle',0,'1.3 Glaube und Vernunft','S. 61–88')}
  <h3>§ 2 Gotteslehre <span class="chip">40 %</span></h3>
  ${kap('circle',0,'2.1 Wesen und Eigenschaften Gottes','S. 89–140')}${kap('circle-dot',1,'2.2 Trinitätslehre','S. 141–212 · 69 %')}`);
 await show('lesen',`<img class="cov" src="@1" style="width:128px"><b style="font-size:17px;margin-top:16px">Grundriss der Dogmatik</b><div class="mut">6.3 Abendmahl · ab S. 613</div><div class="zeit">24:18</div><div class="mut">noch 21 min bis zum Tagesziel</div>
  <div class="vier"><div data-i="lightbulb">Gedanke</div><div data-i="quote">Zitat</div><div data-i="circle-help">Frage</div><div data-i="camera">Foto</div></div>
  <div class="row" style="width:100%;margin-top:18px"><div class="cta sp" data-i="pause" style="background:var(--background-secondary);color:var(--text-normal)">Pause</div><div class="cta sp" data-i="check">Fertig</div></div>`,'lesen');
 await b.close();
})().catch(e=>console.log('ERR',e.message));
