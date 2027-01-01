import http from 'http';import fs from 'fs';import path from 'path';import {createRequire} from 'module';

const R=process.env.REPO+'/resources/js/';
export const tr=f=>ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:'ES2022',module:'ESNext'}}).outputText.replace(/^import "\.\/.*css";$/mg,'').replace(/import words from "[^"]+";/,()=>'const words='+fs.readFileSync(process.env.REPO+'/contracts/promo_personal.json','utf8')+';').replace(/from "(\.[^"]+)"/g,(m,p)=>/\?raw$/.test(p)?m:`from "${p}.js"`);
const doc=()=>JSON.parse(fs.readFileSync(process.env.REPO+'/contracts/promo_defaults.json','utf8'));
export async function kemer(port){
 const D=doc(),n0=D.notices[0];D.holidays=[];let test=null,codes=[],mine=[],done=[],log=[];const W=Object.fromEntries(JSON.parse(fs.readFileSync(process.env.REPO+'/contracts/promo_personal.json','utf8')).designs.map(d=>[d.id,d.words]));const A=`http://127.0.0.1:${port}/embed/promo/b`;
 const des=id=>D.designs.find(d=>d.id===id),iso=t=>new Date(t).toISOString();
 const now=()=>{const n=Date.now(),L=D.enabled?codes.filter(c=>c[1]<=n&&n<c[2]).sort((a,b)=>a[2]-b[2]).slice(0,2):[],x=D.enabled&&codes.filter(c=>c[1]>n).sort((a,b)=>a[1]-b[1])[0];
  const empty={kind:'empty',title:D.messages.empty,line:D.messages.empty_line,design:des('ticket')},idle=x?{kind:'soon',title:D.messages.soon,starts_at:iso(x[1]),amount:100,design:des(x[3]||'ticket')}:empty;
  const views=L.map(l=>({kind:'live',id:'id-'+l[0],code:l[0],amount:100,rule:D.rules[0].text,ends_at:iso(l[2]),design:des(l[3]||'ticket')}));
  const t=[...L.map(l=>l[2]),...(x?[x[1]]:[])];
  return {L,s:{now:iso(n),changes_at:t.length?iso(Math.min(...t)):null,empty,idle,views,view:views[0]||idle,own:!!test||mine.some(m=>/wait|fail|deposit/.test(m.state)&&Date.parse(m.ends_at)>n),show_end:true,redeem:{mode:D.redeem.mode,url:D.redeem.url,open:D.redeem.open}}}};
 http.createServer(async(q,r)=>{let body='';for await(const c of q)body+=c;body=new URLSearchParams(body);const u=new URL(q.url,A),p=u.pathname;const h={'access-control-allow-origin':'*','referrer-policy':'no-referrer','cache-control':'no-store'};
  const send=(t,b,c=200)=>{r.writeHead(c,{...h,'content-type':t});r.end(b)};
  if(p.startsWith('/js/')){const f=R+p.slice(4);return p.endsWith('.js')?send('text/javascript',fs.readFileSync(process.env.REPO+'/mo/js/'+p.slice(4),'utf8')):p.endsWith('.css')?send('text/css',fs.readFileSync(f)):send('font/woff2',fs.readFileSync(f))}
  const k=p.split('/').pop(),{L,s}=now(),n=D.notices[0];
  if(k==='state')return send('application/json',JSON.stringify({now:s.now,own:s.own,popups:[...(n.enabled?[{id:'n1',once:false,page:'/notice/support',info:'support'}]:[]),...(L.length?[{id:'id-'+[...L].sort((a,b)=>b[1]-a[1])[0][0],once:D.settings.popup==='new_code',page:'/popup',codes:L.map(l=>'id-'+l[0])}]:[])],code:L[0]?L[0][0]:null,codes:L.map(l=>l[0]),form:D.redeem,redeem:D.redeem.mode==='site'?D.redeem:null}));
  if(k==='player'){log.push('player '+body.get('player'));const T=test&&test[1]===body.get('player');return send('application/json',JSON.stringify({...s,...(T?{tests:[test[0]],test_notices:[],views:[{kind:'live',test:true,id:'id-'+test[0],code:test[0],amount:10,rule:null,ends_at:iso(Date.now()+36e5),design:des('cash')},...s.views]}:{}),mine:mine.filter(m=>m.player===body.get('player')&&/wait|fail|deposit/.test(m.state)&&Date.parse(m.ends_at)>Date.now()),done:done.filter(d=>d[0]===body.get('player')&&!/fail|deposit/.test(d[2])).map(d=>'id-'+d[1]),refused:mine.filter(m=>m.player===body.get('player')&&m.state==='fail').map(m=>m.id).concat(done.filter(d=>d[0]===body.get('player')&&d[2]==='fail').map(d=>'id-'+d[1]))}))}
  if(k==='redeemed'){log.push('redeemed '+[...body.values()].join(' '));const c=body.get('code').toLowerCase();for(const m of mine)if(m.code.toLowerCase()===c)m.state=body.get('result');for(const l of codes)if(l[0].toLowerCase()===c)done.push([body.get('player'),l[0],body.get('result')]);return send('text/plain','',204)}
  if(k==='count')console.log('COUNT from',q.headers.origin,(q.headers['user-agent']||'').slice(13,60));if(k==='count')return send('text/plain','',204);
  if(k==='view')return send('application/json',JSON.stringify(s));
  const infos=n.enabled&&/support/.test(u.search+p)?[{name:'support',kind:'notice',image:null,design:null,note:n.note,background:n.background,button:n.has_button?{text:n.button,url:n.url}:null}]:[];if(k==='popup'&&!L.length&&!infos.length||/notice/.test(p)&&!infos.length)return send('text/html','gone',410);
  s.infos=infos;
  const own=k==='own';send('text/html; charset=utf-8',`<!doctype html><html lang="am"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${['fonts','promo','frame'].map(c=>`<link rel=stylesheet href="/js/promo/${c}.css">`).join('')}<body><div id="promo" data-frame="${own?'popup':/notice/.test(p)?'notice':k}"></div><script type="application/json" id="data">${JSON.stringify({...s,waits:own,frame:own?'popup':/notice/.test(p)?'notice':k,base:'/embed/promo/b'}).replace(/</g,'\\u003c')}</script><script type="module" src="/js/promo/frame.js"></script></body></html>`)
 }).listen(port);
 const raw=n=>fs.readFileSync(R+'promo/'+n,'utf8').trim().replaceAll('__KEMER__',JSON.stringify(A));
 const redeem=`<script>\n${raw('redeem-code.js')}\n</script>`;
 return {address:A,redeem,site:`<script>\n${raw('redeem-code.js')}\n${raw('popup-code.js')}\n</script>`,log,personal(l){mine=l.map((m,i)=>({kind:'own',id:'own'+i,player:m[0],code:m[1],amount:m[2],design:m[3],words:W[m[3]],message:m[4]||null,rule:m[5]||null,ends_at:iso(m[6]||Date.now()+29*36e5),state:'wait'}));done=[]},popup:`<div id="kemerPromo"></div>\n<script>\n${raw('redeem-code.js')}\n${raw('popup-code.js')}\n</script>`,
  widget:`<iframe src="${A}/widget" title="Promo code" width="100%" height="292" allow="clipboard-write" style="display:block;width:100vw;max-width:100%;border:0;color-scheme:light;height:max(min(292px,(768px - 100vw)*99999),min(224px,(100vw - 767.9px)*99999))"></iframe>`,
  live(c,o={}){codes=[[c,Date.now()-1000,Date.now()+36e5]];if(o.popup)D.settings.popup=o.popup;else D.settings.popup='every_visit';if(o.url)D.redeem.url=o.url;if(o.answers)D.redeem.answers=o.answers},
  test(c,p){test=[c,p];return ()=>{test=null}},none(){codes=[]},notice(a){n0.url=a;n0.enabled=!!a},follow(l,d){codes=l.map(x=>[...x.slice(0,3),d])}}}
