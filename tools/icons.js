// Dessine les icônes de l'application à partir du logo de l'artefact.
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(root+'/source/artefact.html','utf8');
const sym=html.match(/<svg width="0" height="0"[\s\S]*?<\/svg>/)[0];
const page=(size,pad,bg)=>`<!doctype html><html><body style="margin:0">${sym}<div style="width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center"><svg viewBox="0 0 212 208" style="width:${size*(1-2*pad)}px;height:${size*(1-2*pad)}px"><use href="#sc" width="200" height="200"/><use href="#lo" x="87" y="83" width="125" height="125"/></svg></div></body></html>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage();
for(const[n,s,pad,bg]of[['icon-192',192,.06,'#004a99'],['icon-512',512,.06,'#004a99'],['icon-maskable-512',512,.16,'#004a99'],['apple-touch-icon',180,.08,'#004a99']]){
 await p.setViewportSize({width:s,height:s});await p.setContent(page(s,pad,bg));await p.waitForTimeout(150);
 await p.screenshot({path:`${root}/web/icons/${n}.png`,clip:{x:0,y:0,width:s,height:s}})}
await b.close()})();
