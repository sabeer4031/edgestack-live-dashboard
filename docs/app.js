/* EdgeStack paper book -- shared logic and the three pages (31 Oct 2026 redesign). No dependencies. Data is AES-GCM encrypted on GitHub and decrypted in the browser with the passphrase. */
const Edge=(()=>{
const REPO='sabeer4031/edgestack-live-dashboard';
const FILES={today:'today.enc.json',overall:'overall.enc.json',trades:'trades.enc.json',research:'research.enc.json'};
/* 30 Nov 2026 (user): every strategy row is grouped by its OWN leg type into these sections (field `sect`, from strategy_types.classify_sections). MCX is its own table. */
const TYPES=[
  {id:'buy_opt',label:'Intraday: option buying',short:'Option buying',color:'var(--t-buy)',help:'Bought calls / puts on indices or stocks, opened and closed the same day. The most a trade can lose is the premium paid'},
  {id:'fut_long',label:'Intraday: futures long',short:'Futures long',color:'var(--t-long)',help:'Futures bought only, flat the same day'},
  {id:'fut_short',label:'Intraday: futures short',short:'Futures short',color:'var(--t-sell)',help:'Futures sold short only, flat the same day (option selling has its own section)'},
  {id:'fut_both',label:'Intraday: futures long + short',short:'Futures long + short',color:'var(--t-both)',help:'Engines that trade futures in both directions (long on some signals, short on others), flat the same day'},
  {id:'swing_fut',label:'Swing: futures',short:'Swing futures',color:'var(--t-swing)',help:'Futures (or the share basket) held overnight or for days: BTST, momentum, turn-of-month, loser-rebound, RSI / golden-cross swing'},
  {id:'swing_opt',label:'Swing: option buying',short:'Swing options',color:'var(--t-swopt)',help:'Bought calls / puts held overnight or for days, including the _CALLS twins of the swing futures engines'},
  {id:'opt_sell',label:'Option selling',short:'Option selling',color:'var(--t-osell)',help:'Sells calls / puts (strangles, straddles; the wings version also buys far-away hedge options). Loss is not capped by the premium. Some hold overnight to their planned exit'},
  {id:'outside',label:'Outside ideas (forward test only, not backtested by us)',short:'Outside ideas',color:'var(--t-out,#64748B)',help:'Ideas from outside: podcasts our data could NOT backtest (10 Dec 2026) and published blog / vendor rules we have not backtested ourselves (11 Dec 2026; each card states the source and its published numbers). Judged only by this paper forward test: review after 30 trades or 60 days, dropped if profit factor < 1.0. Never mixed into the backtested sections'}];
const TYPE=Object.fromEntries(TYPES.map(t=>[t.id,t]));
const $=(s,r=document)=>r.querySelector(s);
const NF=new Intl.NumberFormat('en-IN');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=(x,sign)=>{if(x==null||isNaN(x))return '–';const a=Math.abs(Math.round(x));return (x<0?'−':(sign?'+':''))+'₹'+NF.format(a)};
const cap=x=>{if(x==null||isNaN(x))return '–';if(x>=1e7)return '₹'+(x/1e7).toFixed(2).replace(/\.?0+$/,'')+' Cr';return '₹'+(x/1e5).toFixed(2).replace(/\.?0+$/,'')+' L'};
/* 28 Dec 2026 (user): where the capital figure comes from */
const capT=s=>{const m=s.margin_info;if(!m)return s.capital_basis==='estimate'?'Estimate: no trade yet':(s.capital_basis||'');return `Zerodha margin calculator, read ${m.read}. Largest set held at once: ${m.positions} position${m.positions>1?'s':''} on ${m.peak}${m.mapped?`; ${m.mapped} expired contract${m.mapped>1?'s':''} priced as today's equivalent`:''}${(m.left_fo||[]).length?`; ${m.left_fo.join(', ')} left F&O, last known margin rate used`:''}. No cushion added.`};
const tone=x=>x>0?'good':x<0?'bad':'';
const pct=(x,d=0)=>x==null||isNaN(x)?'–':Number(x).toFixed(d)+'%';
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
let pass=store.get('edgestack_pass'),kind=null,render=null,lastOk=null,timer=null,asofTxt='',stale=false,page=null;

/* ---------- shell ---------- */
const ICON={sun:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  refresh:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  logo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-9"/></svg>'};
function shell(on){
  document.body.innerHTML=`<header class="top"><div class="top-in"><a class="brand" href="index.html"><span class="logo">${ICON.logo}</span>EdgeStack <span class="muted" style="font-weight:500">paper book</span></a>
  <nav class="nav" aria-label="Pages">${[['index.html','Today','today'],['overall.html','Overall','overall'],['trades.html','Trades','trades'],['strategies.html','Strategies','strategies'],['investments.html','Investments','investments'],['research.html','Research','research'],['intraday.html','Intraday','intraday'],['combined.html','Combined','combined']].map(n=>`<a href="${n[0]}" class="${on===n[2]?'on':''}">${n[1]}</a>`).join('')}</nav>
  <div class="top-r"><span class="chip" id="status"><i class="dot" id="dot"></i><span id="stxt">connecting…</span></span>
  <button class="ibtn" id="rf" title="Refresh now" aria-label="Refresh now">${ICON.refresh}</button><button class="ibtn" id="th" title="Light / dark" aria-label="Toggle theme">${ICON.sun}</button></div></div></header>
  <main id="main"></main>`;
  $('#rf').onclick=()=>load(true);
  $('#th').onclick=()=>{const cur=document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');const nx=cur==='dark'?'light':'dark';document.documentElement.dataset.theme=nx;store.set('edge_theme',nx)};
  const t=store.get('edge_theme');if(t)document.documentElement.dataset.theme=t;
  setInterval(tickStatus,1000);
  const hh=()=>{const h=$('.top');if(h)document.documentElement.style.setProperty('--hh',h.offsetHeight+'px')};hh();addEventListener('resize',hh);setTimeout(hh,400);
}
function setStatus(txt,cls){const d=$('#dot');if(!d)return;d.className='dot '+(cls||'');$('#stxt').textContent=txt}
function tickStatus(){if(lastOk==null||!$('#dot'))return;const s=Math.round((Date.now()-lastOk)/1000);setStatus((kind==='today'?(stale?'Last session':'Live'):'Updated')+' · '+asofTxt+' · '+(s<90?s+' s':Math.round(s/60)+' min')+' ago',stale||s>(kind==='today'?240:900)?'stale':'live')}

/* ---------- data ---------- */
async function decrypt(box,pw){
  const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(box.salt),iterations:box.iter,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(box.iv)},key,b64(box.ct))));
}
function gate(msg){
  $('#main').innerHTML=`<div class="gate"><div class="logo" style="margin:0 auto 12px;width:40px;height:40px;border-radius:12px">${ICON.logo}</div><h1 style="font-size:22px">Private dashboard</h1>
  <p class="muted">Enter the passphrase once per device. The data on GitHub is encrypted; it is decrypted only in this browser.</p>
  <form id="gf"><input id="pw" type="password" autocomplete="current-password" placeholder="Passphrase" aria-label="Passphrase" autofocus><button type="submit">Open</button></form><div class="err">${esc(msg||'')}</div></div>`;
  setStatus('locked','');$('#gf').onsubmit=e=>{e.preventDefault();pass=$('#pw').value;load(true)};
}
// 30 Nov 2026: raw.githubusercontent.com ignores the ?t= query and caches a file for up to 5 minutes (Cache-Control max-age=300), so the Refresh button could show data minutes old.
// On a forced refresh ask the GitHub API for the newest commit of the data branch and read the file by that commit id: a new commit id is a new URL, so it is never served from an old cache.
// Falls back to the plain URL if the API is rate-limited (60 calls/hour per network) or unreachable.
async function dataUrl(file,force){
  const plain=`https://raw.githubusercontent.com/${REPO}/data/${file}?t=${Math.floor(Date.now()/(force?1000:30000))}`;
  if(!force)return plain;
  try{const r=await fetch(`https://api.github.com/repos/${REPO}/commits/data`,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(r.ok){const j=await r.json();if(j&&j.sha)return `https://raw.githubusercontent.com/${REPO}/${j.sha}/${file}`}}catch(e){}
  return plain;
}
async function load(force){
  let data=null;
  const dev=store.get('edge_dev_'+kind);
  if(dev){try{data=JSON.parse(dev)}catch(e){}}
  if(!data){
    let box;
    try{const r=await fetch(await dataUrl(FILES[kind],force),{cache:'no-store'});if(!r.ok)throw new Error('data not found yet ('+r.status+')');box=await r.json()}
    catch(e){if(!lastOk){$('#main').innerHTML=`<div class="empty">Waiting for data: ${esc(e.message)}</div>`}setStatus('offline','stale');return}
    if(!pass){gate();return}
    try{data=await decrypt(box,pass);store.set('edgestack_pass',pass)}catch(e){pass=null;store.del('edgestack_pass');gate('Wrong passphrase.');return}
  }
  lastData=data;show();lastOk=Date.now();tickStatus();
  if(kind==='overall'&&pass)loadIdx();
}
/* 12 Dec 2026 (user-approved review item 5): CLEAN P&L by default = without the positions flagged by the 4 Dec fill audit (doubtful / unverifiable /
   wrong fills, trades to 4 Dec). The raw figures stay one click away (toggle, remembered per device). Display only: no ledger is changed. */
let lastData=null,pnlMode=store.get('edge_pnl')==='raw'?'raw':'clean';
function pnlView(d){
  if(kind!=='overall'||pnlMode!=='clean'||!d||!d.clean)return d;
  const c=d.clean;
  return {...d,net:c.net,gross:c.gross,costs:c.costs,positions:c.positions,days:c.days,series:c.series,by_market:c.by_market,
    strategies:(d.strategies||[]).map(s=>s.clean?{...s,...s.clean,grad_on:s.clean.grad_on,raw_net:s.net,raw_positions:s.positions}:s)};
}
function trView(P){
  if(pnlMode!=='clean'||!P||!P.cols||P.cols.indexOf('flag')<0)return P;
  const ix=Object.fromEntries(P.cols.map((c,i)=>[c,i])),bad=new Set(P.rows.filter(r=>r[ix.flag]).map(r=>r[ix.strategy]+'|'+r[ix.pos_id]));
  if(!bad.size)return P;const rows=P.rows.filter(r=>!bad.has(r[ix.strategy]+'|'+r[ix.pos_id]));return {...P,rows,n:rows.length,hidden:P.rows.length-rows.length};
}
function pnlBar(d){
  if(kind==='today'||!d)return '';
  const c=d.clean,raw=pnlMode==='raw';
  const what=kind==='overall'&&c?`${NF.format(c.flagged)} position${c.flagged===1?'':'s'} in ${c.rows_flagged} strateg${c.rows_flagged===1?'y':'ies'} flagged by the 4 Dec fill audit · raw net ${rs(d.net,1)} · clean net ${rs(c.net,1)}`:'positions flagged by the 4 Dec fill audit';
  return `<div class="card pad pnlbar" style="margin-bottom:12px;border-left:4px solid ${raw?'var(--bad,#c0392b)':'var(--good,#2e7d32)'}"><b>${raw?'RAW P&amp;L shown (includes bad fills)':'CLEAN P&amp;L shown'}</b> · <span class="muted">${raw?'every closed paper position, including':'excludes the'} ${what}. Fills before the 4 Dec fix could use a stale book; flagged strategies carry a DATA ISSUE badge.</span> <button type="button" class="pill" id="pnltog" style="cursor:pointer">${raw?'Show clean P&amp;L':'Show raw P&amp;L'}</button></div>`;
}
function show(){
  if(!lastData)return;render(kind==='overall'?pnlView(lastData):lastData);
  if(kind!=='today'&&kind!=='research'&&$('#main')){$('#main').insertAdjacentHTML('afterbegin',pnlBar(lastData));const b=$('#pnltog');if(b)b.onclick=()=>{pnlMode=pnlMode==='raw'?'clean':'raw';store.set('edge_pnl',pnlMode);show()}}
}
/* 4 Dec 2026 (user): click a column header to sort, in every table that has no sorter of its own. The choice is kept while the page refreshes. */
const hdrSort=new Map();
const sigOf=t=>[...t.tHead.rows[t.tHead.rows.length-1].cells].map(c=>c.textContent.replace(/ [▾▴]$/,'')).join('|')+'@'+((t.closest('[id]')||{}).id||'');
const ownSort=t=>!t.tHead||!t.tBodies[0]||t.querySelector('th.sortable,tbody>tr.grp');
function cellVal(td){if(!td)return null;const el=td.querySelector('.sname>span:last-child');let t=(el?el.textContent:td.textContent).trim();if(!t||t==='–'||t==='open')return null;
  if(/^\d+[-:]/.test(t))return t;const m=t.replace(/[,₹\s]/g,'').match(/^(long|short)?([+\-−])?(\d+(?:\.\d+)?)(Cr|L)?/);
  if(!m)return t.toLowerCase();return (m[2]&&m[2]!=='+'?-1:1)*parseFloat(m[3])*(m[4]==='Cr'?1e7:m[4]==='L'?1e5:1)}
function sortTable(t){const st=hdrSort.get(sigOf(t));[...t.tHead.rows[t.tHead.rows.length-1].cells].forEach((c,i)=>{c.classList.add('hs');if(st&&st.i===i)c.dataset.dir=st.d<0?'▾':'▴';else delete c.dataset.dir});
  if(!st)return;const body=t.tBodies[0],G=[];[...body.rows].forEach(r=>{if(r.classList.contains('det')&&G.length)G[G.length-1].push(r);else G.push([r])});
  const sorted=G.slice().sort((a,b)=>{const x=cellVal(a[0].cells[st.i]),y=cellVal(b[0].cells[st.i]);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;
    if(typeof x!==typeof y)return typeof x==='number'?-1:1;return (x<y?-1:x>y?1:0)*st.d});
  if(sorted.some((g,i)=>g!==G[i]))sorted.forEach(g=>g.forEach(r=>body.appendChild(r)))}
function watchTables(){
  const run=()=>{obs.disconnect();document.querySelectorAll('#main table').forEach(t=>{if(!ownSort(t))sortTable(t)});obs.observe($('#main'),{childList:true,subtree:true})};
  const obs=new MutationObserver(run);run();
  $('#main').addEventListener('click',e=>{const th=e.target.closest('thead th');if(!th)return;const t=th.closest('table');if(ownSort(t)||th.parentNode!==t.tHead.rows[t.tHead.rows.length-1])return;
    const k=sigOf(t),i=th.cellIndex,st=hdrSort.get(k),text=[...t.tBodies[0].rows].some(r=>!r.classList.contains('det')&&typeof cellVal(r.cells[i])==='string');
    hdrSort.set(k,st&&st.i===i?{i,d:-st.d}:{i,d:text?1:-1});run()});
}
function boot(p){
  page=p;kind=p==='today'?'today':p==='trades'?'trades':p==='research'?'research':'overall';shell(p);
  render=p==='today'?renderToday:p==='overall'?renderOverall:p==='trades'?renderTrades:p==='research'?renderResearch:renderStrategies;
  watchTables();load(true);clearInterval(timer);timer=setInterval(()=>{if(pass&&!document.hidden)load(false)},kind==='today'?60000:300000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pass)load(false)});
}

/* ---------- shared components ---------- */
const SECTMCX={id:'mcx',label:'MCX (commodity)',short:'MCX',color:'var(--t-mcx)',help:'Crude oil / natural gas paper strategies. Own table, not in the NSE totals'};
const legacySect=s=>{const o=isOptName(s.strategy);return ({buy:o?'buy_opt':'fut_long',sell:'fut_short',both:'fut_both',swing:o?'swing_opt':'swing_fut',opt_sell:'opt_sell'})[s.stype]||'fut_long'};
const sectOf=s=>isMcx(s)?'mcx':(TYPE[s.sect]?s.sect:legacySect(s));
function typeOf(s){return TYPE[sectOf(s)]||SECTMCX}
/* 28 Nov 2026 (user): MCX (commodity) strategies are never mixed into the NSE tables; they get their own table and totals. */
/* 10 Dec 2026 (user): ORB rows are named by their own index (the ledger key BANKNIFTY_ORB covers NIFTY, BANKNIFTY and SENSEX; key unchanged, display only) */
const dn=n=>String(n==null?'':n).replace(/^BANKNIFTY_ORB(_OPTIONS)? \u00b7 (NIFTY|BANKNIFTY|SENSEX) (futures|options)$/,'$2 ORB \u00b7 $3');
const isMcx=s=>s.market==='MCX'||!!s._mcx||/ · MCX /.test(s.strategy||'');
const MCXC='var(--t-mcx)';
function mktLine(nse,mcx,f){f=f||(x=>rs(x,1));return `<span class="mkt"><span><i class="sd" style="background:var(--accent)"></i>NSE <b class="${tone(nse)}">${f(nse)}</b></span><span><i class="sd" style="background:${MCXC}"></i>MCX <b class="${tone(mcx)}">${f(mcx)}</b></span></span>`}
function tpill(s){const t=typeOf(s);return `<span class="pill tpill" style="--tc:${t.color}" title="${esc(t.label)}">${esc(t.short)}</span>`}
function seg(el,opts,cur,cb){el.innerHTML=opts.map(o=>`<button data-v="${esc(o.v)}" class="${o.v===cur?'on':''}">${esc(o.t)}</button>`).join('');el.querySelectorAll('button').forEach(b=>b.onclick=()=>{cb(b.dataset.v);el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b))})}
function tile(k,v,s,cls){return `<div class="tile"><div class="k">${k}</div><div class="v ${cls||''}">${v}</div><div class="s">${s||''}</div></div>`}
let curType=store.get('edge_type')||'all';
function typeOpts(counts){return [{v:'all',t:'All'+(counts?` · ${counts.all}`:'')},...TYPES.filter(t=>!counts||counts[t.id]).map(t=>({v:t.id,t:t.label+(counts?` · ${counts[t.id]}`:'')}))]}
function setType(v,again){curType=v;store.set('edge_type',v);again()}


/* 30 Nov 2026: section blocks (own table each, collapsible, state remembered), jump links, best / worst */
const collSet=(()=>{try{return new Set(JSON.parse(store.get('edge_sect_collapsed')||'[]'))}catch(e){return new Set()}})();
const ckey=id=>(page||'')+':'+id;
function collToggle(id){const k=ckey(id);collSet.has(k)?collSet.delete(k):collSet.add(k);store.set('edge_sect_collapsed',JSON.stringify([...collSet]))}
/* sect: {id,label,color,help,count text, stats html, body html} */
function sectBlock(x){const c=collSet.has(ckey(x.id));
  return `<section class="sect ${c?'closed':''}" id="sec-${x.id}" style="--tc:${x.color}"><button type="button" class="sh" data-sec="${x.id}" aria-expanded="${!c}"><span class="car">${c?'▸':'▾'}</span><span class="sn"><b>${esc(x.label)}</b><span class="cnt">${x.count}</span></span><span class="sst">${x.stats||''}</span></button>${c?'':`<div class="sb">${x.help?`<p class="sh-help">${esc(x.help)}</p>`:''}${x.body}</div>`}</section>`}
function wireSect(root,again){root.querySelectorAll('.sh').forEach(b=>b.onclick=()=>{collToggle(b.dataset.sec);again()})}
function jumpBar(items){return `<nav class="jump" aria-label="Jump to a section">${items.map(i=>`<a href="#sec-${i.id}" data-j="${i.id}" style="--tc:${i.color}"><i></i>${esc(i.label)}<b>${i.n}</b></a>`).join('')}</nav>`}
function wireJump(again){document.querySelectorAll('.jump a').forEach(a=>a.onclick=e=>{e.preventDefault();const id=a.dataset.j;const go=()=>{const el=document.getElementById('sec-'+id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})};if(collSet.has(ckey(id))){collToggle(id);again();setTimeout(go,30)}else go()})}
function bestWorst(rows,f){const R=rows.filter(r=>f(r)!=null);if(R.length<3)return {};const sorted=R.slice().sort((a,b)=>f(b)-f(a));const b=sorted[0],w=sorted[sorted.length-1];return {best:f(b)>0?b:null,worst:f(w)<0?w:null}}
const bwTag=(s,bw)=>bw.best===s?' <span class="pill good" title="Best in this section">best</span>':bw.worst===s?' <span class="pill bad" title="Worst in this section">worst</span>':'';
/* 4 Dec 2026 (user): NEW badge for 7 calendar days from a strategy's FIRST paper trade (`first` in the payload; none before the first trade) */
const isNew=f=>{if(!f)return false;const d=(Date.parse(new Date(Date.now()+330*60000).toISOString().slice(0,10))-Date.parse(f))/864e5;return d>=0&&d<7};
/* 5 Dec 2026 (user): backtest edge mostly gone when priced on real stock futures (reports/cash_vs_futures_check_2026-12-05.md) */
const WEAKF=['PUMP_FADE_SHORT','FRESH_SHORT_BUILD','MOMENTUM_12_1_FUT'];
const weakTag=s=>WEAKF.includes(String((s&&(s.strategy||s.s))||'').split(' \u00b7 ')[0])?' <span class="pill weakf" title="On real futures prices its backtest shows little or no profit in at least one test period (checked 5 Dec 2026)">WEAK ON FUTURES PRICES</span>':'';
const flagTag=s=>s.flagged?` <span class="pill warn" title="${NF.format(s.flagged)} position(s) flagged by the 4 Dec fill audit (stale-book / unverifiable fills).${s.raw_net!=null?' Raw net incl. them: '+rs(s.raw_net,1)+' over '+NF.format(s.raw_positions)+' positions.':' Figures shown are RAW (toggle at the top).'}">DATA ISSUE ${NF.format(s.flagged)}</span>`:'';   /* 12 Dec 2026 */
/* 13 Dec 2026 (m) (user: new strategies hard to find): `wired` = {on, src, first_entry} from dated wiring notes (wired_dates.py); no date = no badge */
const wAge=s=>{const w=s&&s.wired&&s.wired.on;return w?(Date.parse(new Date(Date.now()+330*60000).toISOString().slice(0,10))-Date.parse(w))/864e5:null};
const isNewW=s=>{const a=wAge(s);return a!=null&&a>=0&&a<14};
const waitTag=s=>isNewW(s)&&!s.positions&&!s.open&&!isNew(s.first)?` <span class="pill new wt" title="Wired to paper on ${esc(s.wired.on)}; no trade yet${s.wired.first_entry?' · '+esc(s.wired.first_entry):''}">NEW · waiting</span>`:'';
const vTag=s=>{const c=s&&s.bt&&s.bt.v&&s.bt.v.cls;return c==='INVALID'?' <span class="pill vbad" title="Its backtest numbers are not valid; open the card, Backtest results">BACKTEST NOT VALID</span>':c==='PARTLY'?' <span class="pill vpart" title="Part of its backtest has a documented problem; open the card, Backtest results">BACKTEST PARTLY VALID</span>':''};
const wiredTxt=s=>s.wired&&s.wired.on?`wired ${esc(s.wired.on)}${s.wired.first_entry?' · '+esc(s.wired.first_entry):''}`:'';
const newTag=s=>waitTag(s)+(isNew(s.first)?` <span class="pill new" title="First paper trade on ${esc(s.first)}">NEW</span>`:'')+weakTag(s)+flagTag(s);
/* 4 Dec 2026 (user): section of strategies that PASSED GRADUATION, after the cumulative chart; a badge for 7 calendar days from `grad_on` */
const isGrad=s=>(s.positions||0)>=60&&(s.days||0)>=20&&s.pf!=null&&s.pf>=1.2;
const daysLeft=f=>7-(Date.parse(new Date(Date.now()+330*60000).toISOString().slice(0,10))-Date.parse(f))/864e5;
const waitLine=(L,lab)=>L.length?`<div class="wait"><span class="faint">${lab} (${L.length}):</span> ${L.map(s=>`<span class="wn">${esc(dn(s.s||s.strategy))}${newTag(s)}${s.status?` <small>${esc(String(s.status).replace(/^waiting: /,'').replace(/^running.*/,''))}</small>`:''}</span>`).join(' ')}</div>`:''

function chart(series,opt={}){   // series: [[date,day,cum]]
  if(!series||series.length<2)return '<div class="empty">Not enough sessions yet for a chart.</div>';
  const W=innerWidth>=1360?Math.round(Math.min(innerWidth*.96,2300))-60:1000,H=opt.h||240,pl=8,pr=8,pt=12,pb=22,v=series.map(x=>x[2]),lo=Math.min(0,...v),hi=Math.max(0,...v),r=(hi-lo)||1;
  const X=i=>pl+i*(W-pl-pr)/(series.length-1),Y=y=>pt+(1-(y-lo)/r)*(H-pt-pb);
  const pts=series.map((x,i)=>[X(i),Y(x[2])]);const line=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  const area=line+` L${X(series.length-1).toFixed(1)} ${Y(0).toFixed(1)} L${X(0).toFixed(1)} ${Y(0).toFixed(1)} Z`;
  const up=v[v.length-1]>=0,col=up?'var(--good)':'var(--bad)';const id='g'+Math.random().toString(36).slice(2,7);
  const ticks=[0,Math.floor(series.length/3),Math.floor(2*series.length/3),series.length-1].filter((x,i,a)=>a.indexOf(x)===i);
  return `<div class="card chart" style="position:relative"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label||'Cumulative net P&L')}" data-chart>
   <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
   <line x1="${pl}" x2="${W-pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)" stroke-dasharray="4 4"/>
   <path d="${area}" fill="url(#${id})"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
   ${ticks.map(i=>`<text x="${X(i)}" y="${H-5}" font-size="11" fill="var(--faint)" text-anchor="${i===0?'start':i===series.length-1?'end':'middle'}">${esc(series[i][0].slice(5))}</text>`).join('')}
   <text x="${W-pr}" y="${Math.max(pt+8,Y(hi)-4)}" font-size="11" fill="var(--faint)" text-anchor="end">${rs(hi)}</text>
   <circle cx="${pts[pts.length-1][0]}" cy="${pts[pts.length-1][1]}" r="4" fill="${col}"/><line data-cur x1="0" x2="0" y1="${pt}" y2="${H-pb}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/></svg><div class="tip" hidden></div></div>`;
}
function wireChart(root,series){
  const c=root.querySelector('[data-chart]');if(!c||!series)return;const tip=root.querySelector('.tip'),cur=c.querySelector('[data-cur]');
  const W=c.viewBox.baseVal.width||1000,pl=8,pr=8;
  c.onpointermove=e=>{const b=c.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*W,i=Math.max(0,Math.min(series.length-1,Math.round((x-pl)/(W-pl-pr)*(series.length-1))));
    const px=pl+i*(W-pl-pr)/(series.length-1);cur.setAttribute('x1',px);cur.setAttribute('x2',px);cur.setAttribute('visibility','visible');
    tip.hidden=false;tip.innerHTML=`<b>${esc(series[i][0])}</b><br>Day ${rs(series[i][1],1)} · Total ${rs(series[i][2],1)}`;tip.style.left=(px/W*b.width+14)+'px';tip.style.top='34px'};
  c.onpointerleave=()=>{tip.hidden=true;cur.setAttribute('visibility','hidden')};
}
function monthBars(series){
  const m={};series.forEach(x=>{const k=x[0].slice(0,7);m[k]=(m[k]||0)+x[1]});const ks=Object.keys(m).sort();if(!ks.length)return '';
  const mx=Math.max(...ks.map(k=>Math.abs(m[k])))||1;
  return `<div class="card pad"><div style="display:grid;gap:7px">${ks.map(k=>`<div style="display:grid;grid-template-columns:64px 1fr 96px;gap:10px;align-items:center;font-size:12.5px"><span class="muted">${k}</span><span style="display:flex;${m[k]<0?'justify-content:flex-end;':''}"><i style="display:block;height:10px;border-radius:5px;width:${Math.max(2,Math.abs(m[k])/mx*100)}%;background:var(--${m[k]>=0?'good':'bad'});opacity:.85"></i></span><b class="num ${tone(m[k])}" style="text-align:right">${rs(m[k],1)}</b></div>`).join('')}</div></div>`;
}

/* ---------- TODAY ---------- */
function openPnl(s){            // value of the Open P&L cell plus a tag that says why a position has no live price (31 Oct 2026)
  const o=s.open||[];if(!o.length)return '–';
  const n={live:0,mid:0,last:0,none:0};o.forEach(p=>n[p.price_state||'none']++);
  const why=(o.find(p=>p.why_unpriced)||{}).why_unpriced||'no quote';
  const lastT=(o.find(p=>p.price_state==='last')||{}).price_asof;
  let v=s.marked?`<span class="${tone(s.unreal)}">${rs(s.unreal,1)}</span>`:'';
  if(n.none)v+=(v?' ':'')+`<span class="pill warn" title="${esc(why)}">${n.none===o.length?'no price':n.none+' no price'}</span>`;
  if(n.last)v+=` <span class="pill" title="Newest price the engine had (${esc(lastT||'')} IST); the feed is not live now">last ${esc(lastT||'')}</span>`;
  if(n.mid)v+=` <span class="pill" title="This option has a bid and ask but has not traded yet; valued at the middle of the two">mid</span>`;
  return v||'–';
}
/* 20 Nov 2026: click a strategy row -> its open positions (live price, entry, live P&L, stop, risk) and today's closed trades (entry, exit, net). */
const slTxt=t=>t.stop==null?'<span class="nosl">No SL for this trade</span>':px2(t.stop)+(t.stop_on==='underlying'?' <span class="faint">on underlying</span>':'');
const px2=x=>x==null||isNaN(x)?'–':NF.format(Math.round(x*100)/100);
const openSet=new Set();
function skipBlock(key,T){const k=(T.skips||{})[String(key).split(' · ')[0].toUpperCase()];if(!k||!k.length)return '';return `<div class="dh">Why it did not trade more <span class="muted">from the engine log</span></div><ul class="sk">${k.map(r=>`<li>${esc(r.msg)}${r.n>1?` <span class="faint">×${r.n}</span>`:''}</li>`).join('')}</ul>`}
function detail(s,T){
  const o=s.open||[],cl=(T.trades||[]).filter(t=>t.strategy===s.strategy);
  const stopTxt=p=>p.stop==null?'<span class="nosl">No SL for this trade</span>':px2(p.stop)+(p.stop_on==='underlying'?' <span class="faint" title="This option is stopped when its underlying reaches this price, not on the option price">on underlying'+(p.under!=null?` · now ${px2(p.under)}`:'')+'</span>':'');
  const priceTag=p=>p.price_state==='last'?` <span class="pill" title="Newest price the engine had; the feed is not live now">last ${esc(p.price_asof||'')}</span>`:p.price_state==='mid'?' <span class="pill" title="Bid/ask middle; no trade yet">mid</span>':p.price_state==='none'?' <span class="pill warn" title="'+esc(p.why_unpriced||'')+'">no price</span>':'';
  let h='<div class="dwrap">';
  h+=o.length?`<div class="dh">Open positions <span class="muted">${o.length}</span></div><div class="tw2"><table class="dt"><thead><tr><th class="l">Instrument</th><th class="l">Side</th><th>Qty</th><th>Entry</th><th>Live price</th><th>Exit</th><th>Live P&amp;L</th><th>Stop (SL)</th><th>Loss if stop hits</th><th>Since</th></tr></thead><tbody>${o.map(p=>`<tr><td class="l">${esc(p.label?p.instrument+' '+p.label:p.instrument||'')}</td><td class="l"><span class="pill ${p.side==='LONG'?'accent':'warn'}">${esc(p.side)}</span></td><td>${NF.format(p.qty||0)}</td><td>${px2(p.entry)}</td><td>${px2(p.now)}${priceTag(p)}</td><td class="faint">open</td><td class="${tone(p.unrealised)}">${p.unrealised==null?'–':rs(p.unrealised,1)}</td><td>${stopTxt(p)}</td><td title="${esc(p.risk_basis||'')}">${p.risk==null?'<span class="faint">'+(p.stop==null?'no SL':'–')+(p.side==='SHORT'?' · not capped':'')+'</span>':rs(p.risk)}${p.risk!=null&&p.risk_basis!=='stop'?' <span class="faint">prem.</span>':''}</td><td>${esc((p.since||'').slice(5))}${p.carried?' <span class="pill">carried</span>':''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="faint dh">No open positions.</div>';
  if(cl.length)h+=`<div class="dh">Closed today <span class="muted">${cl.length}</span></div><div class="tw2"><table class="dt"><thead><tr><th class="l">Instrument</th><th class="l">Side</th><th>In</th><th>Out</th><th>Entry</th><th>Exit</th><th>Stop (SL)</th><th class="l">Why</th><th>Net</th></tr></thead><tbody>${cl.map(t=>`<tr><td class="l">${esc(t.label?t.instrument+' '+t.label:t.instrument||'')}</td><td class="l"><span class="pill ${t.side==='LONG'?'accent':'warn'}">${esc(t.side)}</span></td><td>${esc(t.entry_time)}</td><td>${esc(t.exit_time)}</td><td>${px2(t.entry)}</td><td>${px2(t.exit)}</td><td>${slTxt(t)}</td><td class="l muted">${esc(t.reason||'')}</td><td class="${tone(t.net)}">${rs(t.net,1)}</td></tr>`).join('')}</tbody></table></div>`;
  if((s.notes||[]).length)h+=`<div class="dh">Status <span class="muted">MCX live view</span></div><ul class="sk">${s.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`;
  h+=skipBlock(s.strategy,T);
  return h+'<div class="dn">Live P&amp;L is before exit charges. Prices refresh about every 2 minutes during market hours. A stop on an option is usually on the underlying, so its rupee loss is shown as the premium paid.</div></div>';
}
function riskPanel(S,T){
  const all=S.flatMap(s=>(s.open||[]).map(p=>({...p,strategy:s.strategy})));if(!all.length)return '';
  const stopped=all.filter(p=>p.risk_basis==='stop'),prem=all.filter(p=>p.risk!=null&&p.risk_basis!=='stop'),nostop=all.filter(p=>p.risk==null);
  const sum=a=>a.reduce((x,p)=>x+(p.risk||0),0);
  const fut=all.filter(p=>!p.is_option&&p.notional);const ex={};fut.forEach(p=>{ex[p.instrument]=(ex[p.instrument]||0)+p.notional*(p.side==='LONG'?1:-1)});
  const exl=Object.entries(ex).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,6);
  const bys={};all.forEach(p=>{if(p.risk!=null)bys[p.strategy]=(bys[p.strategy]||0)+p.risk});
  const top=Object.entries(bys).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const longN=fut.filter(p=>p.side==='LONG').reduce((a,p)=>a+p.notional,0),shortN=fut.filter(p=>p.side==='SHORT').reduce((a,p)=>a+p.notional,0);
  return `<h2>Risk right now <span class="aside">${all.length} open positions</span></h2>
  <div class="tiles">${tile('Loss if every stop hits',rs(sum(stopped)),`${stopped.length} positions with a price stop`,'bad')}${tile('Premium at risk',rs(sum(prem)),`${prem.length} bought options (most they can lose)`)}${tile('No stop set',NF.format(nostop.length),nostop.length?'futures held without a stop, and sold options':'every position has a stop or capped risk',nostop.length?'warn':'')}${tile('Futures exposure',rs(longN-shortN,1),`long ${cap(longN)} · short ${cap(shortN)}`)}</div>
  <div class="two"><div class="card pad"><div class="lbl2">Biggest net futures exposure</div>${exl.length?exl.map(([k,v])=>`<div class="rr"><span>${esc(k)}</span><b class="num">${v>0?'long':'short'} ${cap(Math.abs(v))}</b></div>`).join(''):'<span class="muted">none</span>'}</div>
  <div class="card pad"><div class="lbl2">Biggest stop / premium risk by strategy</div>${top.length?top.map(([k,v])=>`<div class="rr"><span>${esc(dn(k))}</span><b class="num bad">${rs(v)}</b></div>`).join(''):'<span class="muted">none</span>'}</div></div>`;
}
function feedBanner(T,S,stale_){
  const ist=new Date(Date.now()+(new Date().getTimezoneOffset()+330)*60000),hm=ist.getHours()*60+ist.getMinutes();
  if(stale_||ist.getDay()%6===0||hm<555||hm>950)return '';   // only while the market feed is expected to be live (09:15-15:50 IST, weekdays)
  const un=S.reduce((a,s)=>a+(s.open||[]).filter(p=>p.price_state==='none').length,0),ls=S.reduce((a,s)=>a+(s.open||[]).filter(p=>p.price_state==='last').length,0);
  const msg=[];if(T.marks_age!=null&&T.marks_age>180)msg.push(`the engine’s price file is ${Math.round(T.marks_age/60)} min old`);if(un)msg.push(`${un} open position${un>1?'s have':' has'} no live price`);if(ls)msg.push(`${ls} shown at last known price`);
  return msg.length?`<div class="banner warn">Feed check: ${esc(msg.join(' · '))}. Unrealised P&amp;L may be off until prices return.</div>`:'';
}
function snapsBlock(T){const sn=T.snaps||{},ks=Object.keys(sn).sort();if(!ks.length)return '';
  return `<h2>Through the day <span class="aside">saved at 09:30, 12:00 and 15:00 IST</span></h2><div class="tw"><table><thead><tr><th class="l">Time</th><th>Closed</th><th>Open</th><th>Booked</th><th>Open P&amp;L</th><th>Day so far</th></tr></thead><tbody>${ks.map(k=>{const v=sn[k];return `<tr class="row"><td class="l">${k} IST</td><td>${v.closed}</td><td>${v.open}</td><td class="${tone(v.net)}">${rs(v.net,1)}</td><td class="${tone(v.unreal)}">${rs(v.unreal,1)}</td><td class="${tone(v.net+v.unreal)}" style="font-weight:650">${rs(v.net+v.unreal,1)}</td></tr>`}).join('')}</tbody></table></div>`}
function noTrade(T,S){const have=new Set(S.map(s=>s.strategy.split(' · ')[0].toUpperCase()));const ks=Object.keys(T.skips||{}).filter(k=>!have.has(k));if(!ks.length)return '';
  return `<h2>Why no trade <span class="aside">strategies that logged a skip and have no position today</span></h2><div class="card pad">${ks.map(k=>`<div class="dh">${esc(k)}</div><ul class="sk">${T.skips[k].map(r=>`<li>${esc(r.msg)}${r.n>1?` <span class="faint">×${r.n}</span>`:''}</li>`).join('')}</ul>`).join('')}<div class="dn" style="margin-top:8px">Only engines that print a skip line to their log appear here; a strategy that is silent simply had no signal.</div></div>`}
const stat=(l,v,c)=>`<span class="k"><em>${l}</em><b class="${c||''}">${v}</b></span>`;
/* 9 Dec 2026 (user): "traded today" = a position closed today or one opened today. A row that only holds positions carried from earlier days is "holding": still shown with its open positions and live P&L, counted apart. */
const trdT=s=>(s.closed||0)>0||(s.open||[]).some(p=>!p.carried);
const hldT=s=>!trdT(s)&&(s.open||[]).length>0;
const holdPill=s=>hldT(s)?' <span class="pill" title="No trade today: this strategy only holds positions opened on an earlier day; their live (unrealised) P&L is in Day so far">holding — carried from earlier</span>':'';
/* 10 Dec 2026 (user): best day = a WINNING day only, worst day = a LOSING day only ('–' otherwise; one-day strategies no longer show the same day twice) */
/* 10 Dec 2026 (user): NIFTY / SENSEX / BANK NIFTY strip on Today + Overall (levels ride in today.enc.json, refreshed every 2 min in market hours) */
let IDX=null;
const NF2i=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function idxStrip(){const I=(IDX&&IDX.indices)||[];if(!I.length)return '';const at=IDX.asof?String(IDX.asof).split('T')[1].slice(0,5):'';
  const n=new Date(Date.now()+330*60000),w=n.getUTCDay(),m=n.getUTCHours()*60+n.getUTCMinutes(),open=w>0&&w<6&&m>=555&&m<=930;
  return `<div class="idx" role="list" aria-label="Market indices">${I.map(x=>`<div class="ix" role="listitem"><span class="ixn">${esc(x.name)}</span><b class="num">${NF2i.format(x.ltp)}</b><span class="num ${tone(x.chg)}">${x.chg>0?'▲':x.chg<0?'▼':''} ${NF2i.format(Math.abs(x.chg))} (${x.chg_pct>0?'+':''}${Number(x.chg_pct).toFixed(2)}%)</span></div>`).join('')}<span class="ixt faint">${at?`as of ${at} IST`:''}${open?'':' · market closed'}</span></div>`}
async function loadIdx(){try{const r=await fetch(await dataUrl(FILES.today,false),{cache:'no-store'});if(!r.ok)return;const d=await decrypt(await r.json(),pass);
  if(d&&d.indices){IDX={indices:d.indices,asof:d.indices_asof};const el=$('#idxs');if(el)el.innerHTML=idxStrip()}}catch(e){}}

function renderToday(T){
  if(T&&T.indices)IDX={indices:T.indices,asof:T.indices_asof};
  const SA=(T.strategies||[]).map(s=>({...s,day:s.net+(s.marked?s.unreal:0)})),S=SA.filter(s=>!isMcx(s)),SM=SA.filter(isMcx);
  {const _st=sameToday(T,SA);SA.forEach(s=>{s.same_trade=_st[s.strategy]||[]});IDS=ideaSizes(S)}   /* 14 Dec 2026: idea groups */
  const mcxSet=new Set(SM.map(s=>s.strategy)),trIsMcx=t=>t.market==='MCX'||mcxSet.has(t.strategy);
  const nseDay=S.reduce((a,s)=>a+s.day,0),mcxDay=SM.reduce((a,s)=>a+s.day,0);
  const IST=new Date(Date.now()+ (new Date().getTimezoneOffset()+330)*60000),todayIso=IST.toISOString().slice(0,10);
  stale=T.date!==todayIso;asofTxt=`${T.date.slice(5)} ${T.asof.slice(0,5)} IST`;
  const idleAll=(T.idle||[]).map(x=>({...x,sect:x.sect==='mcx'?'mcx':TYPE[x.sect]?x.sect:'fut_long'})),idle=idleAll.filter(x=>x.sect!=='mcx'),idleM=idleAll.filter(x=>x.sect==='mcx');
  const secRows=id=>S.filter(s=>sectOf(s)===id),secIdle=id=>idle.filter(x=>x.sect===id);
  const counts={all:S.length+idle.length};TYPES.forEach(t=>counts[t.id]=secRows(t.id).length+secIdle(t.id).length);
  if(curType!=='all'&&!counts[curType])curType='all';
  const dayTot=T.net+(T.marked?T.unreal:0),dt=new Date(T.date+'T00:00:00');
  const sum=(R,f)=>R.reduce((a,s)=>a+(f(s)||0),0);
  const groups=TYPES.map(t=>{const rows=secRows(t.id);return {t,rows,trd:rows.filter(trdT).length,hold:rows.filter(hldT).length,idle:secIdle(t.id).length,day:sum(rows,s=>s.day),cap:sum(rows,s=>s.capital),closed:sum(rows,s=>s.closed),open:sum(rows,s=>(s.open||[]).length)}}).filter(g=>g.rows.length||g.idle);
  const jump=[...groups.map(g=>({id:g.t.id,label:g.t.label,color:g.t.color,n:g.rows.length+g.idle})),{id:'mcx',label:'MCX',color:MCXC,n:SM.length+idleM.length},...(T.stockgro?[{id:'stockgro',label:'StockGro calls',color:'var(--t-out,#64748B)',n:T.stockgro.calls.filter(r=>r.posted.slice(0,10)===T.date||r.status==='OPEN').length}]:[]),{id:'trades',label:'Trades today',color:'var(--accent)',n:(T.trades||[]).length}];
  $('#main').innerHTML=`<div id="idxs">${idxStrip()}</div>${jumpBar(jump)}${feedBanner(T,S,stale)}
  <div class="hero"><div><div class="lbl">${esc(dt.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}${stale?' · last session':''}</div><div class="big ${tone(dayTot)}">${rs(dayTot,1)}</div><div class="muted" style="margin-top:4px">Day so far: booked + open positions at live prices</div>${mktLine(nseDay,mcxDay)}</div>
   <div class="side"><div><span class="lbl">Booked</span><b class="${tone(T.net)}">${rs(T.net,1)}</b></div><div><span class="lbl">Open, priced</span><b class="${tone(T.unreal)}">${T.marked?rs(T.unreal,1):'n/a'}</b></div><div><span class="lbl">Charges</span><b>${rs(T.costs)}</b></div></div></div>
  <div class="tiles">${tile('Closed positions',NF.format(T.closed),`${SA.filter(trdT).length} strategies traded today · ${SA.filter(hldT).length} holding from earlier (NSE + MCX)`)}${tile('Open positions',NF.format(T.open_total),T.open_total?`${T.marked} of ${T.open_total} priced${S.reduce((a,s)=>a+(s.open||[]).filter(p=>p.price_state==='last').length,0)?' · some at last price':''}`:'none open')}${tile('Capital behind today',cap(T.capital_total),'sum of each strategy’s own need; they rarely peak together')}${tile('Strategies traded today',NF.format(SA.filter(trdT).length),groups.filter(g=>g.trd).map(g=>g.t.short+' '+g.trd).join(' · ')+(SM.filter(trdT).length?' · MCX '+SM.filter(trdT).length:'')+(SA.filter(hldT).length?` · plus ${SA.filter(hldT).length} only holding carried positions`:''))}</div>
  ${riskPanel(SA,T)}
  ${snapsBlock(T)}
  ${ideasBlock(S,s=>s.day,T)}
  <h2>By section <span class="aside">click a card to show only that section</span></h2>
  <div class="types">${groups.map(g=>`<button class="tcard ${curType===g.t.id?'on':''}" data-t="${g.t.id}" style="--tc:${g.t.color}"><div class="n">${esc(g.t.label)}<small>${g.trd} traded · ${g.hold} holding · ${g.idle} idle</small></div><div class="pl ${tone(g.day)}">${rs(g.day,1)}</div><div class="meta">${g.closed} closed · ${g.open} open · capital ${cap(g.cap)}</div></button>`).join('')}</div>
  <div class="tools"><div class="seg" id="seg"></div><input id="q" type="search" placeholder="Search strategy…" aria-label="Search strategy"><span class="grow"></span><span class="muted" style="font-size:12px">click a row for its positions</span></div>
  <div id="secs"></div>
  <div id="sec-trades" class="anchor"></div><h2>NSE trades today <span class="aside">${(T.trades||[]).filter(t=>!trIsMcx(t)).length} closed</span></h2><div class="tw" id="trades"></div>
  ${stockgroSection(T.stockgro,T.date)}
  ${noTrade(T,SA)}
  <p class="note">${esc(T.note||'')} Every strategy row is placed in one section by what it actually trades: <b>option buying</b> = bought calls / puts; <b>futures long / short / long + short</b> = futures by direction; <b>swing</b> = held past the day it opened (futures or bought options); <b>option selling</b> = sold calls / puts (also when held overnight); <b>MCX</b> = commodities, own table. Each variation (index, futures leg, options leg) is its own row. The section subtotals add up to the NSE total. Capital = margin estimate plus a safety cushion (“est.” = from the backtest because the strategy has no paper trades yet).</p>`;
  const THEAD='<thead><tr><th class="l">Strategy</th><th>Capital</th><th>Closed</th><th>Booked</th><th>Open</th><th>Open P&amp;L</th><th>Day so far</th></tr></thead>';
  const tRow=(s,col,mx,bw)=>{const o=(s.open||[]).length,isOpen=openSet.has(s.strategy),hasD=o||s.closed||(s.notes||[]).length;return `<tr class="row ${hasD?'xrow':''} ${isOpen?'isopen':''}" data-s="${esc(s.strategy)}"><td class="l"><div class="sname" style="--tc:${col}"><span class="caret">${hasD?(isOpen?'▾':'▸'):''}</span><span class="sd"></span><span>${esc(dn(s.strategy))}${newTag(s)}${holdPill(s)}${bwTag(s,bw||{})}${ideaTag(s)}</span></div></td>
       <td title="${esc(capT(s))}">${s.capital?cap(s.capital)+(s.capital_basis==='estimate'?' <span class="faint">est.</span>':''):'–'}</td><td>${s.closed||'–'}</td><td class="${tone(s.net)}">${s.closed?rs(s.net,1):'–'}</td>
       <td>${o||'–'}</td><td>${openPnl(s)}</td>
       <td class="${tone(s.day)}" style="font-weight:650">${(s.closed||s.marked)?rs(s.day,1):'–'}<i class="bar" style="width:${Math.abs(s.day)/mx*70}px;background:var(--${s.day>=0?'good':'bad'});opacity:.7"></i></td></tr>`+(isOpen&&hasD?`<tr class="det"><td colspan="7" class="l">${detail(s,T)}</td></tr>`:'')};
  const tfoot=(lbl,R)=>`<tfoot><tr class="tot"><td class="l">${lbl}</td><td></td><td>${sum(R,s=>s.closed)}</td><td class="${tone(sum(R,s=>s.net))}">${rs(sum(R,s=>s.net),1)}</td><td>${sum(R,s=>(s.open||[]).length)}</td><td></td><td class="${tone(sum(R,s=>s.day))}">${rs(sum(R,s=>s.day),1)}</td></tr></tfoot>`;
  const tbl=(R,col,empty,foot)=>{const mx=Math.max(1,...R.map(s=>Math.abs(s.day))),bw=bestWorst(R,s=>(s.closed||s.marked)?s.day:null);return R.length?`<div class="tw">${'<table>'+THEAD}<tbody>${R.map(s=>tRow(s,col,mx,bw)).join('')}</tbody>${tfoot(foot,R)}</table></div>`:`<div class="empty sm">${empty}</div>`};
  const head=(R,part)=>{const cl=sum(R,s=>s.closed),w=sum(R,s=>s.wins);return stat('closed',cl)+stat('open',sum(R,s=>(s.open||[]).length))+stat('booked',rs(sum(R,s=>s.net),1),tone(sum(R,s=>s.net)))+stat('win rate',cl?pct(100*w/cl,0):'–')+stat('charges',rs(sum(R,s=>s.costs)))+stat('day so far',rs(sum(R,s=>s.day),1),tone(sum(R,s=>s.day)))+`<span class="part">${part}</span>`};
  const trT=(tr,col)=>tr.length?`<table><thead><tr><th class="l">Strategy</th><th class="l">Instrument</th><th class="l">Side</th><th>In</th><th>Out</th><th>Entry → exit</th><th>Stop (SL)</th><th class="l">Why</th><th>Net</th></tr></thead><tbody>${tr.map(t=>`<tr class="row"><td class="l"><div class="sname" style="--tc:${col||(tm[t.strategy]?typeOf(tm[t.strategy]):TYPE.buy_opt).color}"><span class="sd"></span>${esc(dn(t.strategy))}</div></td><td class="l">${esc(t.label&&t.label!=='MCX future'?t.label:(t.instrument||'')+(t.label==='MCX future'?' future':''))}</td><td class="l"><span class="pill ${t.side==='LONG'?'accent':'warn'}">${esc(t.side)}</span></td><td>${esc(t.entry_time)}</td><td>${esc(t.exit_time)}</td><td>${t.entry==null?'–':NF.format(Math.round(t.entry*100)/100)} → ${t.exit==null?'–':NF.format(Math.round(t.exit*100)/100)}</td><td>${slTxt(t)}</td><td class="l muted">${esc(t.reason||'')}</td><td class="${tone(t.net)}">${rs(t.net,1)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty sm">No closed trades yet.</div>';
  const tm=Object.fromEntries(SA.map(s=>[s.strategy,s]));
  const draw=()=>{const q=($('#q').value||'').toLowerCase().replace(/[_\s]+/g,' '),hit=n=>!q||(n+" "+dn(n)).toLowerCase().replace(/_/g,' ').includes(q);
    let all=[],h='';
    TYPES.forEach(t=>{if(curType!=='all'&&curType!==t.id)return;const R=secRows(t.id).filter(s=>hit(s.strategy)).sort((a,b)=>b.day-a.day),I=secIdle(t.id).filter(x=>hit(x.s));
      if(!R.length&&!I.length&&(q||!counts[t.id]))return;all=all.concat(R);
      const wt=I.filter(x=>x.w),qt=I.filter(x=>!x.w);
      h+=sectBlock({id:t.id,label:t.label,color:t.color,help:t.help,count:`${R.filter(trdT).length} traded today · ${R.filter(hldT).length} holding · ${wt.length} waiting · ${qt.length} quiet`,stats:head(R,'part of the NSE total'),
        body:tbl(R,t.color,'No trades or open positions in this section today.',t.short+' subtotal')+waitLine(wt,'Waiting, no trade yet')+waitLine(qt,'No trade today')})});
    const totRow=all.length?`<div class="tw nsetot"><table>${THEAD}${tfoot((curType==='all'?'NSE total':'Shown total')+' (sum of the sections)',all)}</table></div>`:'';
    const mm=SM.filter(s=>hit(s.strategy)).sort((a,b)=>b.day-a.day);
    const mh=curType==='all'?sectBlock({id:'mcx',label:SECTMCX.label+' strategies',color:MCXC,help:'Crude oil / natural gas paper strategies. Own table, not in the NSE totals above; every rule is checked at its own decision time and shown the same day.',count:`${mm.filter(trdT).length} traded today${mm.filter(hldT).length?' · '+mm.filter(hldT).length+' holding':''}${idleM.length?' · '+idleM.length+' no trade':''}`,stats:head(mm,'own total, not in the NSE total'),
      body:tbl(mm,MCXC,'No MCX positions or trades today.','MCX total')+waitLine(idleM.filter(x=>hit(x.s)).map(x=>({s:x.s,first:x.first,status:(x.notes||[]).join(' · ')})),'No MCX trade today')+`<h3 class="sub3">MCX trades today <span class="aside">${(T.trades||[]).filter(trIsMcx).length} closed</span></h3><div class="tw">${trT((T.trades||[]).filter(trIsMcx),MCXC)}</div>`+((T.mcx_notes||[]).length?`<p class="note"><b>MCX:</b> ${T.mcx_notes.map(esc).join(' ')}</p>`:'')}):'';
    $('#secs').innerHTML=(h||'<div class="empty">No strategies match.</div>')+totRow+mh;
    $('#secs').querySelectorAll('tr.xrow').forEach(r=>r.onclick=()=>{const k=r.dataset.s;openSet.has(k)?openSet.delete(k):openSet.add(k);draw()});
    wireSect($('#secs'),draw)};
  const setCur=v=>{curType=v;store.set('edge_type',v);document.querySelectorAll('.tcard').forEach(c=>c.classList.toggle('on',c.dataset.t===v));seg($('#seg'),typeOpts(counts),v,x=>setCur(x));draw()};
  seg($('#seg'),typeOpts(counts),curType,x=>setCur(x));
  document.querySelectorAll('.tcard').forEach(c=>c.onclick=()=>setCur(curType===c.dataset.t?'all':c.dataset.t));
  $('#q').oninput=draw;draw();wireJump(draw);
  $('#trades').innerHTML=trT((T.trades||[]).filter(t=>!trIsMcx(t)));
}

/* 14 Dec 2026 (user, day analysis item 4): IDEA GROUPS. Twin / variant rows (futures + option twin, _SKIP_RESULTS copies, OI_BUILDUP timing variants ...)
   trade one signal family. Display only: every row and every total is unchanged (a twin is a real separate paper position and its P&L counts).
   Same rule as strategy_types.idea() (Overall rows carry s.idea from build_data; Today rows use ideaOf). */
const IDEA_MAP={OI_BUILDUP_OPTIONS:'OI_BUILDUP',OI_BUILDUP_MIN03:'OI_BUILDUP',OI_BUILDUP_1015_1R:'OI_BUILDUP',VBS_SKIP_EXPIRY_WEEK:'VOLUME_BREAKDOWN',VBS_SKIP_EXPIRY_PUTS:'VOLUME_BREAKDOWN',GAP_LAGGARD_BOUNCE:'GAP_LAGGARD',CAPITULATION_LONG:'CAPITULATION',S4094H_STOCK_EXPIRY_CONDOR:'S4094_STOCK_EXPIRY_STRANGLE',S4146H_STOCK_OTM_CALL_SELL_HEDGED:'S4146_STOCK_OTM_CALL_SELL'};
const IDEA_SUF=['_CALLS','_PUTS','_OPTIONS','_OPT','_FUT','_SKIP_RESULTS','_2LOT','_ADD','_MON_THU','_WINGS','_SHORT'];
function ideaOf(n){let k=String(n||'').split(' · ')[0].toUpperCase();if(IDEA_MAP[k])return IDEA_MAP[k];for(;;){const s=IDEA_SUF.find(x=>k.endsWith(x)&&k.length>x.length+3);if(!s)return IDEA_MAP[k]||k;k=k.slice(0,-s.length)}}
const ideaKey=s=>s.idea||ideaOf(s.strategy);
let IDS={};
function ideaSizes(S){const m={};S.forEach(s=>{const k=ideaKey(s);m[k]=(m[k]||0)+1});return m}
function ideaTag(s){const k=ideaKey(s),n=IDS[k]||1,st=s.same_trade||[];let h='';
  if(n>1)h+=` <span class="pill" title="Idea group: ${n} rows trade the same signal family. Each row is its own paper position and counts in the totals, but they are not independent evidence.">idea ${esc(k)} · ${n} rows</span>`;
  if(st.length)h+=` <span class="pill warn" title="${esc(st.map(x=>x[1]+' % of the positions of this row are the identical trade in '+dn(x[0])).join('; '))}">same signal</span>`;return h}
function sameToday(T,S){const by={};(T.trades||[]).forEach(t=>{(by[t.strategy]=by[t.strategy]||new Set()).add([t.instrument,t.label,t.side].join('|'))});
  const out={};S.forEach(a=>{const A=by[a.strategy];if(!A||!A.size)return;S.forEach(b=>{if(a===b||ideaKey(a)!==ideaKey(b))return;const B=by[b.strategy];if(!B)return;let n=0;A.forEach(x=>{if(B.has(x))n++});const sh=Math.round(100*n/A.size);if(sh>=50)(out[a.strategy]=out[a.strategy]||[]).push([b.strategy,sh])})});return out}
function sigToday(T,R){const names=new Set(R.map(s=>s.strategy)),sg=new Set();(T.trades||[]).forEach(t=>{if(!names.has(t.strategy))return;const pe=/PE$/.test(String(t.label||'')),bull=pe?t.side!=='LONG':t.side==='LONG';sg.add(t.instrument+'|'+bull)});return sg.size}
function ideasBlock(S,f,T){const g={};S.forEach(s=>{(g[ideaKey(s)]=g[ideaKey(s)]||[]).push(s)});
  const G=Object.entries(g).filter(([k,v])=>v.length>1).map(([k,v])=>({k,v,tot:v.reduce((a,s)=>a+(f(s)||0),0),pos:v.reduce((a,s)=>a+((T?s.closed:s.positions)||0),0)})).filter(x=>x.pos||x.v.some(s=>f(s)))
    .sort((a,b)=>Math.abs(b.tot)-Math.abs(a.tot));
  if(!G.length)return '';
  const note=x=>{const sg=T?sigToday(T,x.v):x.v[0].idea_signals;return sg!=null&&x.pos?`${x.v.length} rows = ${NF.format(sg)} signal${sg===1?'':'s'}${T?' today':''} (${NF.format(x.pos)} positions)`:`${x.v.length} rows`};
  const mem=s=>`<tr class="row"><td class="l">${esc(dn(s.strategy))}${(s.same_trade||[]).length?` <span class="pill warn" title="${esc((s.same_trade||[]).map(x=>x[1]+' % identical to '+dn(x[0])).join('; '))}">same signal</span>`:''}</td><td>${(T?s.closed:s.positions)||0}</td><td class="${tone(f(s))}">${rs(f(s),1)}</td></tr>`;
  return `<h2>Idea groups <span class="aside">twin and variant rows of one signal, shown together</span></h2>
  <p class="note" style="margin-top:0">The totals on this page count every row: a twin is a separate paper position and its P&amp;L is real. But rows of one idea trade the same signal, so they move together and are <b>not</b> extra diversification; judge evidence per idea, not per row. “Same signal” = the identical trade (same day, contract and side) in another row of the group.</p>
  <div class="tw">${G.map(x=>`<details class="ig" style="border-bottom:1px solid var(--line);padding:6px 2px"><summary style="cursor:pointer;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap"><b>${esc(x.k)}</b><span class="muted">${note(x)}${x.v.some(s=>(s.same_trade||[]).length)?' · includes identical trades':''}</span><span class="grow" style="flex:1"></span><span>combined ${T?'day':'net'} <b class="${tone(x.tot)}">${rs(x.tot,1)}</b></span></summary>
    <table style="margin-top:6px"><thead><tr><th class="l">Row</th><th>${T?'Closed':'Positions'}</th><th>${T?'Day so far':'Net P&amp;L'}</th></tr></thead><tbody>${x.v.slice().sort((a,b)=>(f(b)||0)-(f(a)||0)).map(mem).join('')}</tbody></table></details>`).join('')}</div>`}
/* ---------- OVERALL ---------- */
/* 20 Nov 2026: per-strategy curve, drawdown, graduation progress and futures-vs-option twins (all from the existing overall payload) */
function cumOf(s){let c=0;return (s.daily||[]).map(d=>c+=d[1])}
function ddOf(s){let pk=0,mdd=0;cumOf(s).forEach(c=>{pk=Math.max(pk,c);mdd=Math.min(mdd,c-pk)});return mdd}
function spark(s){const c=cumOf(s);if(c.length<2)return '<span class="faint">–</span>';const W=70,H=22,lo=Math.min(0,...c),hi=Math.max(0,...c),r=(hi-lo)||1;
  const pts=c.map((v,i)=>(i*(W-2)/(c.length-1)+1).toFixed(1)+','+(H-2-(v-lo)/r*(H-4)).toFixed(1)).join(' ');
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${(H-2-(0-lo)/r*(H-4)).toFixed(1)}" y2="${(H-2-(0-lo)/r*(H-4)).toFixed(1)}" stroke="var(--line)"/><polyline points="${pts}" fill="none" stroke="var(--${c[c.length-1]>=0?'good':'bad'})" stroke-width="1.6"/></svg>`}
function grad(s){const a=Math.min(1,(s.positions||0)/60),b=Math.min(1,(s.days||0)/20),pf=s.pf,ok=a>=1&&b>=1&&pf!=null&&pf>=1.2;
  const bar=(f,l,t)=>`<span title="${t}"><span class="prog"><i style="width:${Math.round(f*100)}%"></i></span>${l}</span>`;
  return `<span class="grad">${bar(a,(s.positions||0)+'/60','positions')} ${bar(b,(s.days||0)+'/20','sessions')} <span class="pill ${ok?'good pfok':pf!=null&&pf<1?'bad':''}" title="profit factor, bar is 1.2">PF ${pf==null?'–':pf}</span></span>`}
const twinKey=n=>n.replace(/_(OPTIONS|CALLS|OPT)(?=( ·|$))/,'').replace(/ (futures|options)$/,'');
const isOptName=n=>/_(OPTIONS|CALLS|OPT)( ·|$)/.test(n)||/ options$/.test(n);
function twins(S){const m={};S.forEach(s=>{(m[twinKey(s.strategy)]=m[twinKey(s.strategy)]||{})[isOptName(s.strategy)?'o':'f']=s});
  const P=Object.entries(m).filter(([k,v])=>v.f&&v.o&&(v.f.positions||v.o.positions));if(!P.length)return '';
  const cell=s=>`<td>${s.positions}</td><td>${s.win_pct==null?'–':pct(s.win_pct,0)}</td><td>${s.pf==null?'–':s.pf}</td><td class="${tone(s.net)}">${rs(s.net,1)}</td><td>${rs(ddOf(s))}</td><td>${rs(s.costs)}</td>`;
  return `<h2>Futures vs option twins <span class="aside">same signal, traded two ways</span></h2><div class="tw"><table><thead><tr><th class="l">Signal</th><th colspan="6" style="text-align:center;border-left:1px solid var(--line)">Futures</th><th colspan="6" style="text-align:center;border-left:1px solid var(--line)">Bought option</th><th>Option ÷ futures net</th></tr><tr><th class="l"></th>${'<th>Pos</th><th>Win</th><th>PF</th><th>Net</th><th>Max DD</th><th>Charges</th>'.repeat(2)}<th></th></tr></thead><tbody>${P.map(([k,v])=>`<tr class="row"><td class="l"><b>${esc(k)}</b></td>${cell(v.f)}${cell(v.o)}<td>${v.f.net>0?Math.round(100*v.o.net/v.f.net)+'%':'–'}</td></tr>`).join('')}</tbody></table></div>`}
/* 21 Nov 2026: ALL TRADES table (every closed paper trade; loaded and decrypted only when the section is opened) */
let TR=null;const trF={s:'',m:'all',from:'',to:'',res:'all',q:'',k:'day',d:-1,pg:0},TRPAGE=100;
async function loadTrades(){
  if(TR)return TR;
  const dev=store.get('edge_dev_trades');if(dev){TR=JSON.parse(dev);return TR}
  const r=await fetch(await dataUrl(FILES.trades,false),{cache:'no-store'});if(!r.ok)throw new Error('trades file not found yet ('+r.status+')');
  TR=await decrypt(await r.json(),pass);return TR;
}
function trTable(host){
  const P=trView(TR),ix=Object.fromEntries(P.cols.map((c,i)=>[c,i])),all=P.rows;
  const strats=[...new Set(all.map(r=>r[ix.strategy]))].sort();
  const days=all.map(r=>r[ix.day]);const mn=days[0],mx=days[days.length-1];
  const mkt=r=>ix.market!=null&&r[ix.market]?r[ix.market]:(/ · MCX /.test(r[ix.strategy])?'MCX':'NSE');
  const filt=()=>{const q=trF.q.toLowerCase();return all.filter(r=>(trF.m==='all'||mkt(r)===trF.m)&&(!trF.s||r[ix.strategy]===trF.s)&&(!trF.from||r[ix.day]>=trF.from)&&(!trF.to||r[ix.day]<=trF.to)&&(trF.res==='all'||(trF.res==='win'?r[ix.net]>0:r[ix.net]<=0))&&(!q||(r[ix.strategy]+' '+r[ix.instrument]+' '+(r[ix.label]||'')+' '+(r[ix.reason]||'')).toLowerCase().includes(q)))};
  const COLS=[['strategy','Strategy','l'],['day','Date','l'],['pos_id','Position','l'],['instrument','Instrument','l'],['side','Side','l'],['t_in','In'],['t_out','Out'],['entry','Entry'],['exit','Exit'],['stop','Stop (SL)'],['reason','Why','l'],['charges','Charges'],['net','Net']];
  const isLive=r=>ix.live!=null&&r[ix.live]===1;
  const draw=()=>{
    const rows=filt().sort((a,b)=>{const x=a[ix[trF.k]],y=b[ix[trF.k]];if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;const c=x<y?-1:x>y?1:0;return (c||(a[ix.t_out]<b[ix.t_out]?-1:1))*trF.d});
    const n=rows.length,pages=Math.max(1,Math.ceil(n/TRPAGE));trF.pg=Math.min(trF.pg,pages-1);
    const RT=rows.filter(r=>!isLive(r)),nLive=n-RT.length;   /* 9 Dec 2026: MCX LIVE comparison rows are listed but never in these sums */
    const net=RT.reduce((a,r)=>a+r[ix.net],0),ch=RT.reduce((a,r)=>a+r[ix.charges],0);
    /* 9 Dec 2026: rows are lots / legs; win % and PF are counted per POSITION (rows with the same strategy + position id summed), the same basis as the Overall page */
    const PS={};RT.forEach((r,i)=>{const k=r[ix.strategy]+'|'+(ix.pos_id!=null&&r[ix.pos_id]!=null?r[ix.pos_id]:'row'+i);PS[k]=(PS[k]||0)+r[ix.net]});
    const pv=Object.values(PS),np=pv.length,w=pv.filter(v=>v>0),gw=w.reduce((a,v)=>a+v,0),gl=pv.filter(v=>v<=0).reduce((a,v)=>a-v,0);
    host.querySelector('#trcost').innerHTML=costSplit(P,trF.s);
    /* 16 Dec 2026 (user): day-by-day performance of whatever the filters select (e.g. one strategy). Same rows and per-position basis as the line above; live comparison rows are not counted. */
    {const DY={};RT.forEach((r,i)=>{const d=r[ix.day],o=DY[d]=DY[d]||{net:0,ch:0,pos:{}},k=r[ix.strategy]+'|'+(ix.pos_id!=null&&r[ix.pos_id]!=null?r[ix.pos_id]:'row'+i);o.net+=r[ix.net];o.ch+=r[ix.charges]||0;o.pos[k]=(o.pos[k]||0)+r[ix.net]});
    const ds=Object.keys(DY).sort();let cum=0;const L=ds.map(d=>{const o=DY[d],pv2=Object.values(o.pos);cum+=o.net;return {d,net:o.net,ch:o.ch,np:pv2.length,w:pv2.filter(v=>v>0).length,cum}});
    const mxv=Math.max(1,...L.map(x=>Math.abs(x.net))),G=L.filter(x=>x.net>0).length,Rr=L.filter(x=>x.net<0).length,best=L.reduce((a,x)=>!a||x.net>a.net?x:a,null),worst=L.reduce((a,x)=>!a||x.net<a.net?x:a,null);
    const wd=d=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(d+'T00:00:00').getDay()];
    host.querySelector('#trdsum').innerHTML=L.length?`<b>${L.length}</b> trading days · <b class="good">${G}</b> green · <b class="bad">${Rr}</b> red${L.length-G-Rr?` · ${L.length-G-Rr} flat`:''} · average <b class="${tone(net/L.length)}">${rs(net/L.length,1)}</b> a day · best <b class="good">${rs(best.net,1)}</b> (${best.d}) · worst <b class="bad">${rs(worst.net,1)}</b> (${worst.d})`:'No trades match the filters.';
    host.querySelector('#trdays').innerHTML=L.length?`<table><thead><tr><th class="l">Date</th><th>Positions</th><th>Winners</th><th>Charges</th><th>Net P&amp;L</th><th class="l"></th><th>Running total</th></tr></thead><tbody>${L.slice().reverse().map(x=>`<tr><td class="l">${x.d} <span class="faint">${wd(x.d)}</span></td><td>${x.np}</td><td>${x.w}</td><td>${rs(x.ch)}</td><td class="${tone(x.net)}"><b>${rs(x.net,1)}</b></td><td class="l"><span style="display:inline-block;height:8px;border-radius:3px;width:${Math.max(2,Math.round(70*Math.abs(x.net)/mxv))}px;background:var(--${x.net>=0?'good':'bad'})"></span></td><td class="${tone(x.cum)}">${rs(x.cum,1)}</td></tr>`).join('')}</tbody></table>`:'';}
    host.querySelector('#trsum').innerHTML=`<b>${NF.format(n)}</b> rows (lots / legs) · <b>${NF.format(np)}</b> positions · net <b class="${tone(net)}">${rs(net,1)}</b> · charges ${rs(ch)} · win ${np?Math.round(100*w.length/np):0}% of positions · PF ${gl>0?(gw/gl).toFixed(2):'–'}${nLive?` · ${nLive} MCX LIVE comparison rows not counted`:''}`;
    const pg=rows.slice(trF.pg*TRPAGE,(trF.pg+1)*TRPAGE);
    host.querySelector('#trtbl').innerHTML=`<thead><tr>${COLS.map(c=>`<th class="sortable ${c[2]||''}" data-k="${c[0]}">${c[1]}${trF.k===c[0]?(trF.d<0?' ▾':' ▴'):''}</th>`).join('')}</tr></thead><tbody>${pg.map(r=>`<tr class="row"><td class="l"><b>${esc(dn(r[ix.strategy]))}</b>${mkt(r)==='MCX'?' <span class="pill mcxp">MCX</span>':''}${isLive(r)?' <span class="pill" title="Real-time MCX paper comparison; not in any total">live, not counted</span>':''}</td><td class="l">${esc(r[ix.day])}</td><td class="l faint" title="Rows with the same position id are lots / legs of one position">${ix.pos_id!=null&&r[ix.pos_id]!=null?esc(String(r[ix.pos_id]).slice(-10)):'–'}</td><td class="l">${esc(r[ix.label]?r[ix.instrument]+' '+r[ix.label]:r[ix.instrument]||'')}</td><td class="l"><span class="pill ${r[ix.side]==='LONG'?'accent':'warn'}">${esc(r[ix.side])}</span></td><td>${esc(r[ix.t_in])}${r[ix.d_in]&&r[ix.d_in]!==r[ix.day]?' <span class="faint">'+esc(r[ix.d_in].slice(5))+'</span>':''}</td><td>${esc(r[ix.t_out])}</td><td>${px2(r[ix.entry])}</td><td>${px2(r[ix.exit])}</td><td>${slTxt({stop:r[ix.stop],stop_on:r[ix.stop_on]})}</td><td class="l muted">${esc(r[ix.reason]||'')}</td><td>${rs(r[ix.charges])}</td><td class="${tone(r[ix.net])}">${rs(r[ix.net],1)}</td></tr>`).join('')||'<tr><td class="l" colspan="13"><div class="empty">No trades match.</div></td></tr>'}</tbody>`;
    host.querySelector('#trpg').innerHTML=`<button ${trF.pg?'':'disabled'} id="trp">‹ Prev</button><span class="muted">page ${trF.pg+1} of ${pages}</span><button ${trF.pg<pages-1?'':'disabled'} id="trn">Next ›</button>`;
    host.querySelector('#trp').onclick=()=>{trF.pg--;draw()};host.querySelector('#trn').onclick=()=>{trF.pg++;draw()};
    host.querySelectorAll('#trtbl th.sortable').forEach(th=>th.onclick=()=>{const k=th.dataset.k;if(trF.k===k)trF.d=-trF.d;else{trF.k=k;trF.d=(k==='day'||k==='net'||k==='charges')?-1:1}trF.pg=0;draw()});
    host.querySelector('#trcsv').onclick=()=>{const q=v=>v==null?'':'"'+String(v).replace(/"/g,'""')+'"';const csv=[P.cols.join(',')].concat(rows.map(r=>r.map(q).join(','))).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='edgestack_trades.csv';document.body.appendChild(a);a.click();a.remove()};
  };
  const nM=all.filter(r=>mkt(r)==='MCX').length;
  host.innerHTML=`<div class="tools"><select id="trm" aria-label="Market"><option value="all">NSE + MCX</option><option value="NSE">NSE only · ${NF.format(all.length-nM)}</option><option value="MCX">MCX (commodity) only · ${NF.format(nM)}</option></select><select id="trs"><option value="">All strategies</option>${strats.map(s=>`<option value="${esc(s)}">${esc(dn(s))}</option>`).join('')}</select><input id="trf" type="date" min="${mn}" max="${mx}" aria-label="From"><input id="trt" type="date" min="${mn}" max="${mx}" aria-label="To"><select id="trr"><option value="all">All results</option><option value="win">Winners</option><option value="loss">Losers</option></select><input id="trq" type="search" placeholder="Search instrument / reason…"><button class="ibtn wide" id="trcsv">Download CSV</button></div><div class="muted" id="trsum" style="margin:6px 2px"></div><div id="trcost" style="margin:0 2px 8px"></div><details class="ig" id="trdaysbox" open style="margin:0 2px 10px"><summary style="cursor:pointer;font-weight:600">Day by day performance <span class="muted" style="font-weight:400">follows the filters above</span></summary><div class="muted" id="trdsum" style="margin:6px 2px"></div><div class="tw" id="trdays" style="max-height:420px;overflow:auto"></div></details><div class="tw"><table id="trtbl"></table></div><div class="pager" id="trpg"></div><p class="note" style="margin-top:0"><b>Each row is one lot or leg, not one position.</b> Rows that share a <b>Position</b> id belong to the same position, and the win rate and profit factor above are counted per position, like the Overall page. Raw ledger rows: a strategy that adds in lots shows one row per lot, so counts can exceed the strategy tables’ positions, and a few swing strategies differ from the strategy tables (TOM_NIFTY, GAP_DOWN_LOWDELIVERY_BTST) because the strategy tables settle swing positions its own way. Stopped / archived strategies are not listed. Net is after charges.</p>`;
  const bind=(id,k,ev='input')=>host.querySelector(id)[ev==='change'?'onchange':'oninput']=e=>{trF[k]=e.target.value;trF.pg=0;draw()};
  bind('#trm','m','change');bind('#trs','s','change');bind('#trf','from','change');bind('#trt','to','change');bind('#trr','res','change');bind('#trq','q');
  host.querySelector('#trm').value=trF.m;host.querySelector('#trs').value=trF.s;host.querySelector('#trr').value=trF.res;draw();
}
/* 21 Nov 2026: P&L calendar, charge split, per-strategy detail */
/* 27 Nov 2026 (user): cells stay colour-only; click / tap a day -> a detail box inside the calendar panel with that day's net, gross, charges, positions and the per-strategy breakdown. */
function calendar(ser){if(!ser.length)return '';const m={};ser.forEach(x=>m[x[0]]=x[1]);const mx=Math.max(...ser.map(x=>Math.abs(x[1])))||1;
  const months=[...new Set(ser.map(x=>x[0].slice(0,7)))];
  return `<div class="card pad calp"><div class="cal">${months.map(mo=>{const [y,mm]=mo.split('-').map(Number),first=new Date(y,mm-1,1),nd=new Date(y,mm,0).getDate(),off=(first.getDay()+6)%7;let cells='';
    for(let i=0;i<off;i++)cells+='<i class="cd e"></i>';
    for(let d=1;d<=nd;d++){const k=`${mo}-${String(d).padStart(2,'0')}`,v=m[k];const wk=(off+d-1)%7>4;
      cells+=v==null?`<i class="cd ${wk?'wk':'e'}" title="${k}"></i>`:`<button type="button" class="cd ${v>=0?'g':'r'}" data-d="${k}" style="--a:${(0.18+0.82*Math.abs(v)/mx).toFixed(2)}" title="${k}: ${rs(v,1)}" aria-label="${k}: ${rs(v,1)}"></button>`}
    const tot=ser.filter(x=>x[0].startsWith(mo)).reduce((a,x)=>a+x[1],0);
    return `<div class="cm"><div class="ct">${new Date(y,mm-1,1).toLocaleDateString('en-GB',{month:'short',year:'numeric'})} <b class="${tone(tot)}">${rs(tot,1)}</b></div><div class="cg">${cells}</div></div>`}).join('')}</div>
   <div class="cdet" id="cdet"><span class="faint">Click or tap a coloured day to see its P&amp;L.</span></div></div>`}
function wireCal(root,S,ser){if(!root)return;const by={};
  (S||[]).forEach(s=>{const x=Object.fromEntries((s.daily_x||[]).map(r=>[r[0],r]));(s.daily||[]).forEach(([d,v])=>{const r=x[d]||[];(by[d]=by[d]||[]).push({k:s.strategy,m:isMcx(s),net:v,g:r[1],c:r[2],n:r[3]})})});
  const tot=Object.fromEntries((ser||[]).map(x=>[x[0],x[1]]));
  const show=b=>{root.querySelectorAll('.cd.sel').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');const d=b.dataset.d,L=(by[d]||[]).sort((a,c)=>c.net-a.net);
    const sum=f=>L.some(r=>r[f]!=null)?L.reduce((a,r)=>a+(r[f]||0),0):null,net=tot[d]!=null?tot[d]:sum('net'),g=sum('g'),c=sum('c'),n=sum('n');
    root.querySelector('#cdet').innerHTML=`<div class="cdh"><b>${esc(new Date(d+'T00:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}</b><button type="button" class="ibtn" id="cdx" aria-label="Close" title="Close">×</button></div>
     <div class="tiles cdt">${tile('Net P&amp;L',rs(net,1),'after all charges',tone(net))}${tile('Gross',g==null?'–':rs(g,1),'before charges',tone(g))}${tile('Charges',c==null?'–':rs(c),'brokerage, STT, fees')}${tile('Positions closed',n==null?'–':NF.format(n),`${L.length} strateg${L.length===1?'y':'ies'}`)}</div>
     <div class="cdm">${mktLine(L.filter(r=>!r.m).reduce((a,r)=>a+r.net,0),L.filter(r=>r.m).reduce((a,r)=>a+r.net,0))}</div>
     ${[['NSE strategies',L.filter(r=>!r.m)],['MCX (commodity) strategies',L.filter(r=>r.m)]].filter(([,X])=>X.length).map(([h,X])=>{const sm=f=>X.some(r=>r[f]!=null)?X.reduce((a,r)=>a+(r[f]||0),0):null,xn=sm('net'),xg=sm('g'),xc=sm('c'),xp=sm('n');
       return `<div class="dh">${h} <span class="muted">${X.length}</span></div><div class="tw2"><table class="dt"><thead><tr><th class="l">Strategy</th><th>Positions</th><th>Gross</th><th>Charges</th><th>Net</th></tr></thead><tbody>${X.map(r=>`<tr><td class="l">${esc(dn(r.k))}</td><td>${r.n==null?'–':r.n}</td><td class="${tone(r.g)}">${r.g==null?'–':rs(r.g,1)}</td><td>${r.c==null?'–':rs(r.c)}</td><td class="${tone(r.net)}" style="font-weight:650">${rs(r.net,1)}</td></tr>`).join('')}</tbody><tfoot><tr class="tot"><td class="l">${h.split(' ')[0]} total</td><td>${xp==null?'–':xp}</td><td class="${tone(xg)}">${xg==null?'–':rs(xg,1)}</td><td>${xc==null?'–':rs(xc)}</td><td class="${tone(xn)}">${rs(xn,1)}</td></tr></tfoot></table></div>`}).join('')||'<div class="faint">No strategy detail for this day.</div>'}`;
    root.querySelector('#cdx').onclick=()=>{b.classList.remove('sel');root.querySelector('#cdet').innerHTML='<span class="faint">Click or tap a coloured day to see its P&amp;L.</span>'};
    if(matchMedia('(max-width:640px)').matches)root.querySelector('#cdet').scrollIntoView({behavior:'smooth',block:'nearest'})};
  root.querySelectorAll('button.cd').forEach(b=>b.addEventListener('click',()=>show(b)));
}
function costSplit(P,strat){const cs=P.cost_split||{};const v=[0,0,0,0];Object.entries(cs).forEach(([k,a])=>{if(!strat||k===strat)a.forEach((x,i)=>v[i]+=x)});const tot=v.reduce((a,b)=>a+b,0)||1;
  const L=['Brokerage','STT','Exchange','SEBI, stamp, GST'];return `<div class="cs">${v.map((x,i)=>`<span class="pill" title="${L[i]}">${L[i]} ${rs(x)} · ${Math.round(100*x/tot)}%</span>`).join(' ')}</div>`}
const openS=new Set();
function stratDetail(s){const ser=[];let c=0;(s.daily||[]).forEach(d=>{c+=d[1];ser.push([d[0],d[1],c])});
  const tr=TR?TR.rows.filter(r=>r[TR.cols.indexOf('strategy')]===s.strategy).slice(-15).reverse():null;const ix=TR?Object.fromEntries(TR.cols.map((x,i)=>[x,i])):null;
  return `<div class="dwrap"><div class="dh">${esc(dn(s.strategy))} · ${s.positions} positions · ${s.days} sessions</div>${chart(ser,{h:170})}${ser.length>1?monthBars(ser):''}
  ${TR?`<div class="dh">Where the charges went</div>${costSplit(TR,s.strategy)}<div class="dh">Latest trades</div><div class="tw2"><table class="dt"><thead><tr><th class="l">Date</th><th class="l">Instrument</th><th class="l">Side</th><th>Entry</th><th>Exit</th><th>Stop (SL)</th><th class="l">Why</th><th>Net</th></tr></thead><tbody>${tr.map(r=>`<tr><td class="l">${esc(r[ix.day])}</td><td class="l">${esc(r[ix.label]?r[ix.instrument]+' '+r[ix.label]:r[ix.instrument]||'')}</td><td class="l">${esc(r[ix.side])}</td><td>${px2(r[ix.entry])}</td><td>${px2(r[ix.exit])}</td><td>${slTxt({stop:r[ix.stop],stop_on:r[ix.stop_on]})}</td><td class="l muted">${esc(r[ix.reason]||'')}</td><td class="${tone(r[ix.net])}">${rs(r[ix.net],1)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="dn">Open “All trades” below once to see this strategy’s charges and latest trades here.</div>'}</div>`}
function renderTrades(P){
  TR=P;stale=false;asofTxt='through '+P.through;const PV=trView(P);
  $('#main').innerHTML=`<h1>All trades</h1><p class="sub">Every closed paper trade, ${NF.format(PV.n)} rows${PV.hidden?` (${NF.format(PV.hidden)} rows of fill-audit-flagged positions hidden in the clean view)`:''} (one per lot / leg; the Position column groups them) through ${esc(P.through)}. Filter, sort (click a column) and download.</p><div id="trbox"></div>`;
  trTable($('#trbox'));
}
let sortK='net',sortD=-1,passK=null,passD=-1;   // the graduated list keeps its own sort; null = newest graduation first
function renderOverall(O){
  stale=false;asofTxt='through '+O.data_through;
  const SA0=(O.strategies||[]).filter(s=>s.positions||s.open||s.flagged),SA=SA0.filter(s=>!s.live_mcx),S=SA.filter(s=>!isMcx(s)),SM=SA0.filter(isMcx);   /* 9 Dec 2026: MCX LIVE rows listed in the MCX table, never in any total */
  /* 9 Dec 2026: win % and PF from the exact sums in the payload (win_n / loss_n / win_sum / loss_sum, closed positions only), not from rounded averages */
  const ex=L=>L.every(s=>s.win_n!=null);
  const wN=L=>ex(L)?L.reduce((a,s)=>a+(s.win_n||0),0):L.reduce((a,s)=>a+(s.win_pct||0)*(s.positions||0)/100,0);
  const gW=L=>ex(L)?L.reduce((a,s)=>a+(s.win_sum||0),0):L.reduce((a,s)=>a+(s.win_pct||0)/100*s.positions*(s.avg_win||0),0);
  const gL=L=>ex(L)?L.reduce((a,s)=>a+(s.loss_sum||0),0):L.reduce((a,s)=>a+(1-(s.win_pct||0)/100)*s.positions*Math.abs(s.avg_loss||0),0);
  const mTot=L0=>{const L=L0.filter(s=>!s.live_mcx);const p=L.reduce((a,s)=>a+(s.positions||0),0),w=wN(L);return {n:L.length,pos:p,net:L.reduce((a,s)=>a+(s.net||0),0),gross:L.reduce((a,s)=>a+(s.gross||0),0),costs:L.reduce((a,s)=>a+(s.costs||0),0),win:p?100*w/p:null}};
  const TN=mTot(S),TM=mTot(SM);
  IDS=ideaSizes(S);   /* 14 Dec 2026: idea groups (rows on screen) */
  const totLine=(x,lbl)=>`<div class="totl"><b>${lbl}</b> · ${x.n} strateg${x.n===1?'y':'ies'} · ${NF.format(x.pos)} positions · net <b class="${tone(x.net)}">${rs(x.net,1)}</b> · win rate ${pct(x.win,1)} · charges ${rs(x.costs)}</div>`;
  const wins=wN(SA),pos=SA.reduce((a,s)=>a+s.positions,0);
  const gw=gW(SA),gl=gL(SA);
  const ser=O.series||[];let peak=0,mdd=0;ser.forEach(x=>{peak=Math.max(peak,x[2]);mdd=Math.min(mdd,x[2]-peak)});
  const days=ser.map(x=>x[1]),bestD=days.length?Math.max(...days):null,worstD=days.length?Math.min(...days):null,posD=days.filter(x=>x>0).length;
  const WAIT=(O.strategies||[]).filter(s=>!isMcx(s)&&!s.positions&&!s.open&&!s.flagged);
  const secRows=id=>S.filter(s=>sectOf(s)===id),secWait=id=>WAIT.filter(s=>sectOf(s)===id);
  const counts={all:S.length+WAIT.length};TYPES.forEach(t=>counts[t.id]=secRows(t.id).length+secWait(t.id).length);
  if(curType!=='all'&&!counts[curType])curType='all';
  const groups=TYPES.map(t=>{const rows=secRows(t.id);return {t,rows,wait:secWait(t.id).length,net:rows.reduce((a,s)=>a+s.net,0),cap:rows.reduce((a,s)=>a+(s.capital||0),0),pos:rows.reduce((a,s)=>a+s.positions,0)}}).filter(g=>g.rows.length||g.wait);
  const NP=SA.filter(isGrad).sort((a,b)=>String(b.grad_on||'').localeCompare(String(a.grad_on||''))||b.net-a.net),NEWG=NP.filter(s=>isNew(s.grad_on)).length;
  const jump=[...(O.graduation?[{id:'graduation',label:'Graduation',color:'var(--good)',n:O.graduation.rows.filter(x=>x.stage==='graduated').length}]:[]),{id:'passed',label:'Old paper badge',color:'var(--faint)',n:NP.length},...groups.map(g=>({id:g.t.id,label:g.t.label,color:g.t.color,n:g.rows.length+g.wait})),{id:'mcx',label:'MCX',color:MCXC,n:SM.length},...(O.screener?[{id:'screens',label:'Screener screens',color:'var(--t-out,#64748B)',n:(O.screener.screens||[]).length}]:[]),...(O.stockgro?[{id:'stockgro',label:'StockGro calls',color:'var(--t-out,#64748B)',n:(O.stockgro.calls||[]).length}]:[]),{id:'trades',label:'All trades',color:'var(--accent)',n:''}];
  $('#main').innerHTML=`<div id="idxs">${idxStrip()}</div>${jumpBar(jump)}
  <div class="hero"><div><div class="lbl">Net P&amp;L since the forward tests began</div><div class="big ${tone(O.net)}">${rs(O.net,1)}</div><div class="muted" style="margin-top:4px">${NF.format(pos)} closed positions over ${O.days} sessions · after brokerage, STT and all charges · NSE + MCX combined</div>${mktLine(TN.net,TM.net)}</div>
   <div class="side"><div><span class="lbl">Gross</span><b class="${tone(O.gross)}">${rs(O.gross,1)}</b></div><div><span class="lbl">Charges</span><b>${rs(O.costs)}</b></div><div><span class="lbl">Open, unrealised</span><b class="${tone(O.unreal)}">${O.unreal?rs(O.unreal,1):'–'}</b></div></div></div>
  <div class="tiles">${tile('NSE net',rs(TN.net,1),`${NF.format(TN.pos)} positions · win ${pct(TN.win,1)} · ${TN.n} strategies`,tone(TN.net))}${tile('MCX (commodity) net',rs(TM.net,1),`${NF.format(TM.pos)} positions · win ${pct(TM.win,1)} · ${TM.n} strategies`,tone(TM.net))}${tile('Combined net',rs(TN.net+TM.net,1),'NSE + MCX',tone(TN.net+TM.net))}${tile('Win rate',pct(pos?100*wins/pos:null,1),`${NF.format(Math.round(wins))} of ${NF.format(pos)} positions`)}${tile('Profit factor',gl>0?(gw/gl).toFixed(2):'–','gross wins ÷ gross losses, after charges')}${tile('Max drawdown',rs(mdd),'largest fall from a peak in cumulative P&L','bad')}${tile('Winning sessions',pct(ser.length?100*posD/ser.length:null,0),`${posD} of ${ser.length} · best ${bestD>0?rs(bestD,1):'–'} · worst ${worstD<0?rs(worstD,1):'–'}`)}</div>
  <h2>Cumulative P&amp;L <span class="aside">hover for the day</span></h2><div id="ch">${chart(ser)}</div>
  ${gradSection(O.graduation)}
  <div id="psec"></div>
  <h2>By section <span class="aside">net P&amp;L since the forward tests began</span></h2><div class="types">${groups.map(g=>`<div class="tcard" style="--tc:${g.t.color}"><div class="n">${esc(g.t.label)}<small>${g.rows.length} traded${g.wait?' · '+g.wait+' waiting':''}</small></div><div class="pl ${tone(g.net)}">${rs(g.net,1)}</div><div class="meta">${NF.format(g.pos)} positions · capital ${cap(g.cap)}</div></div>`).join('')}${SM.length?`<div class="tcard" style="--tc:${MCXC}"><div class="n">MCX (commodity)<small>${SM.length} strateg${SM.length>1?'ies':'y'}</small></div><div class="pl ${tone(TM.net)}">${rs(TM.net,1)}</div><div class="meta">${NF.format(TM.pos)} positions · crude / natural gas</div></div>`:''}</div>
  <h2>By month</h2>${monthBars(ser)}
  <h2>Daily P&amp;L calendar <span class="aside">green = profit, red = loss · click or tap a day for its P&amp;L</span></h2><div id="calw">${calendar(ser)}</div>
  ${twins(SA)}
  ${ideasBlock(S,s=>s.net)}
  <h2>NSE strategies by section <span class="aside">click a column to sort, click a row for its curve, months and trades</span></h2>
  ${totLine(TN,'NSE')}
  <div class="tools"><div class="seg" id="seg"></div><input id="q" type="search" placeholder="Search strategy or section…" aria-label="Search strategy or section"></div>
  <div id="secs"></div>
  <h2 class="mcxh"><span class="sd" style="width:10px;height:10px;border-radius:3px;background:${MCXC};display:inline-block"></span>MCX (commodity) strategies <span class="aside">own table, not in the NSE total</span></h2>
  ${totLine(TM,'MCX')}
  <div id="msec"></div>
  ${screenSection(O.screener)}
  ${stockgroSection(O.stockgro)}
  <div id="sec-trades" class="anchor"></div>
  <h2>All trades <span class="aside">every closed paper trade, filter and download</span></h2><div id="trbox"><a class="ibtn wide" href="trades.html" style="text-decoration:none">Open the All trades page →</a> <button class="ibtn wide" id="trload">Or load it here</button></div>
  ${healthSection(O.health)}
  <p class="note">${esc(O.note||'')} Positions = closed positions (a strategy that adds lots counts one position, so the All trades table, which lists every lot / leg, can have more rows); win rate and profit factor are computed from the exact winning and losing sums. Return on capital = net P&amp;L ÷ the strategy’s capital need (margin estimate plus cushion). With a few sessions these numbers are small samples: they show execution and costs, not a ranking to trade on.</p>`;
  wireChart($('#ch'),ser);wireCal($('#calw'),SA,ser);
  const COLS=[['strategy','Strategy','l'],['stype','Section','l'],['capital','Capital'],['positions','Positions'],['win_pct','Win %'],['pf','PF'],['net','Net P&L'],['curve','Curve'],['dd','Max drawdown'],['roc','Return on capital'],['costs','Charges'],['days','Sessions'],['best_day','Best day'],['worst_day','Worst day'],['grad','Graduation (60 pos · 20 sessions · PF 1.2)']];
  const val=(s,k)=>k==='dd'?ddOf(s):k==='curve'?cumOf(s).length:k==='grad'?Math.min(1,(s.positions||0)/60)+Math.min(1,(s.days||0)/20):k==='roc'?(s.capital?s.net/s.capital*100:null):k==='stype'?(typeOf(s)||{}).short:s[k];
  const TL={};(O.strategies||[]).forEach(s=>{const t=typeOf(s)||{};TL[s.strategy]=(t.label||'')+' '+(t.short||'')});   /* 13 Dec 2026 (m): search also matches the section name */
  const draw=()=>{const q=($('#q').value||'').toLowerCase().replace(/[_\s]+/g,' '),hit=n=>!q||(n+" "+dn(n)+" "+(TL[n]||'')).toLowerCase().replace(/_/g,' ').includes(q);
    const srt=(a,b)=>{const x=val(a,sortK),y=val(b,sortK);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:x>y?1:0)*sortD};
    /* 15 Dec 2026 (user): staging method; Stage 0 = research gate not passed (no real money), 1 = paper forward, 2 = small live allowed. Source: nightly scorecard (score.py) */
    const stagePill=s=>s.stage==null?'':`<span class="pill tpill" style="--tc:${s.stage>=2?'var(--good)':s.stage===1?'var(--warn)':'var(--faint)'}" title="${esc(s.stage_note||'')}">Stage ${s.stage}</span>`;
    function rowH(s,mcx,bw,pz){const t=mcx?{color:MCXC}:typeOf(s),roc=val(s,'roc'),key=(pz?'P:':'')+s.strategy,op=openS.has(key);
      const fresh=pz&&isNew(s.grad_on),left=fresh?daysLeft(s.grad_on):0;
      const badge=pz?(fresh?` <span class="pill new" title="Passed graduation on ${esc(s.grad_on)}; the badge stays 7 days">NEW</span>`:''):newTag(s);
      const sub=pz?(s.grad_on?`<small>passed ${esc(s.grad_on)}${fresh?` · badge ${left} more day${left===1?'':'s'}`:''}</small>`:''):(s.status&&!/^running/.test(s.status)?`<small>${esc(s.status)}</small>`:'');
      const extra=pz&&s.card?`<div class="dwrap">${rulesPanel(s)}</div>`:'';
      const lines=extra?'':`<div class="dwrap">${t24Line(s)}${readyLine(s)}</div>`;
      const html=`<tr class="row xrow ${op?'isopen':''}" data-s="${esc(key)}"><td class="l"><div class="sname" style="--tc:${t.color}"><span class="caret">${op?'▾':'▸'}</span><span class="sd"></span><span>${esc(dn(s.strategy))}${badge}${stagePill(s)}${bwTag(s,bw)}${ideaTag(s)}${sub}</span></div></td><td class="l">${tpill(s)}</td>
      <td title="${esc(capT(s))}">${s.capital?cap(s.capital)+(s.capital_basis==='estimate'?' <span class="faint">est.</span>':''):'–'}</td><td>${s.positions||0}</td><td>${s.win_pct==null?'–':pct(s.win_pct,0)}</td><td>${s.pf==null?'–':s.pf}</td><td class="${tone(s.net)}" style="font-weight:650">${rs(s.net,1)}</td><td>${spark(s)}</td><td class="bad">${rs(ddOf(s))}</td><td class="${tone(roc)}">${roc==null?'–':(roc>0?'+':'')+roc.toFixed(1)+'%'}</td><td>${rs(s.costs)}</td><td>${s.days||0} <span class="faint">(${s.pos_days||0}+)</span></td><td class="good">${s.best_day>0?rs(s.best_day):'–'}</td><td class="bad">${s.worst_day<0?rs(s.worst_day):'–'}</td><td>${grad(s)}</td></tr>`+(op?`<tr class="det"><td colspan="15" class="l" data-det="${esc(s.strategy)}">${extra}${lines}${s.positions||s.open?stratDetail(s):''}</td></tr>`:'');
      return html}
    const mkHead=(k,d)=>`<thead><tr>${COLS.map(c=>`<th class="sortable ${c[2]||''}" data-k="${c[0]}">${c[1]}${k===c[0]?(d<0?' ▾':' ▴'):''}</th>`).join('')}</tr></thead>`;
    const thead=mkHead(sortK,sortD);
    const PL=passK?NP.slice().sort((a,b)=>{const x=val(a,passK),y=val(b,passK);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:x>y?1:0)*passD}):NP;
    const block=(id,label,color,help,R,W,mcx,part,emptyTxt)=>{const x=mTot(R),bw=bestWorst(R,s=>s.net);
      const stats=stat('positions',NF.format(x.pos))+stat('net',rs(x.net,1),tone(x.net))+stat('win rate',pct(x.win,1))+stat('charges',rs(x.costs))+`<span class="part">${part}</span>`;
      const body=(R.length?`<div class="tw"><table>${thead}<tbody>${R.map(s=>rowH(s,mcx,bw)).join('')}</tbody></table></div>`:`<div class="empty sm">${emptyTxt}</div>`)+waitLine(W.map(s=>({s:s.strategy,status:s.status,wired:s.wired})),'Waiting, no trade yet');
      return sectBlock({id,label,color,help,count:`${x.n} traded${W.length?' · '+W.length+' waiting':''}`,stats,body})};
    const px=mTot(NP);
    $('#psec').innerHTML=sectBlock({id:'passed',label:'Passed the old paper-only bar (not cleared for real money)',color:'var(--good)',help:'Paper strategies with 60 positions, 20 sessions and profit factor 1.2 or more. This is NOT permission to trade real money: two months of paper cannot prove an edge. The Stage label on each row is the real test: Stage 0 = the long-history research gate is not passed, Stage 1 = paper forward, Stage 2 = small live allowed. Only Stage 2 may be traded live, and only if you decide so.',
      count:`${NP.length} passed${NEWG?' · '+NEWG+' new':''}`,stats:NP.length?stat('positions',NF.format(px.pos))+stat('net',rs(px.net,1),tone(px.net))+stat('charges',rs(px.costs))+'<span class="part">already counted in the totals</span>':'',
      body:NP.length?`<div class="tw"><table>${mkHead(passK,passD)}<tbody>${PL.map(s=>rowH(s,isMcx(s),{},1)).join('')}</tbody></table></div>`:'<div class="empty sm">No strategy has passed graduation yet.</div>'});
    let h='';
    TYPES.forEach(t=>{if(curType!=='all'&&curType!==t.id)return;const R=secRows(t.id).filter(s=>hit(s.strategy)).sort(srt),W=secWait(t.id).filter(s=>hit(s.strategy));
      if(!R.length&&!W.length&&(q||!counts[t.id]))return;
      h+=block(t.id,t.label,t.color,t.help,R,W,0,'part of the NSE total','No closed trades yet in this section.')});
    $('#secs').innerHTML=h||'<div class="empty">No strategies match.</div>';
    const MR=SM.filter(s=>hit(s.strategy)).sort(srt);
    $('#msec').innerHTML=curType==='all'?block('mcx',SECTMCX.label+' strategies',MCXC,SECTMCX.help,MR,[],1,'own total, not in the NSE total','No MCX trades yet.'):'<div class="faint" style="margin:6px 2px">Hidden by the section filter. Choose All to see MCX.</div>';
    document.querySelectorAll('#psec th.sortable').forEach(th=>th.onclick=()=>{const k=th.dataset.k;if(passK===k)passD=-passD;else{passK=k;passD=(k==='strategy'||k==='stype')?1:-1}draw()});
    document.querySelectorAll('#secs th.sortable,#msec th.sortable').forEach(th=>th.onclick=()=>{const k=th.dataset.k;if(sortK===k)sortD=-sortD;else{sortK=k;sortD=(k==='strategy'||k==='stype')?1:-1}draw()});
    document.querySelectorAll('#psec tr.xrow,#secs tr.xrow,#msec tr.xrow').forEach(r=>r.onclick=()=>{const k=r.dataset.s;openS.has(k)?openS.delete(k):openS.add(k);draw()});
    document.querySelectorAll('#psec td[data-det],#secs td[data-det],#msec td[data-det]').forEach(td=>{const s=(O.strategies||[]).find(x=>x.strategy===td.dataset.det),ser=[];let c=0;(s.daily||[]).forEach(d=>{c+=d[1];ser.push([d[0],d[1],c])});wireChart(td,ser)});
    wireSect($('#psec'),draw);wireSect($('#secs'),draw);wireSect($('#msec'),draw);
    document.querySelectorAll('#psec [data-stop]').forEach(e=>e.onclick=v=>v.stopPropagation())};
  seg($('#seg'),typeOpts(counts),curType,v=>{curType=v;store.set('edge_type',v);draw()});$('#q').oninput=draw;draw();wireJump(draw);
  const tb=$('#trbox'),go=async()=>{tb.innerHTML='<div class="empty">Loading trades…</div>';try{await loadTrades();trTable(tb)}catch(e){tb.innerHTML='<div class="empty">Could not load trades: '+esc(e.message)+' <button class="ibtn wide" id="trload">Retry</button></div>';$('#trload').onclick=go}};
  if(TR)trTable(tb);else $('#trload').onclick=go;
}

/* 11 Dec 2026 (user): screener.in public screens as PAPER portfolios (state/screener_forward.json via push_overall payload.screener). Own section, never in any total above. */
/* 22 Dec 2026 (user): StockGro section redesign: totals, one card per analyst (since tracking + past test), one call table with filters. Paper only, never in any total. */
/* 23 Dec 2026 (user): graduation. One row per strategy, four groups of checks; tap a row for every check and the year-by-month returns. Data: payload.graduation (_analyst/graduation/graduation.py). */
let grF='near',grQ='',grN=25,GR=null;const grOpen=new Set();
const GRG=[['bt','Backtest'],['ret','Returns'],['luck','Not luck'],['paper','Paper']];
const grLeft=x=>{const d=x.need-x.pdays,L=[];x.bad.forEach(k=>{const c=x.checks.find(z=>z.k===k);L.push(`<li><span class="pill bad">Failing</span> <b>${esc(k)}</b>: ${esc(c.v)}, needs ${esc(c.need)}</li>`)});
  if(d>0)L.push(`<li><span class="pill accent">Waiting</span> <b>${d} more paper day${d===1?'':'s'}</b>${x.weeks!=null?`, about ${x.weeks<1.5?'1 week':Math.round(x.weeks)+' weeks'} at its usual pace`:''}</li>`);
  x.untested.filter(k=>!/^Paper/.test(k)).forEach(k=>{const v=x.checks.find(z=>z.k===k).v;L.push(`<li><span class="pill warn">${/^tried/.test(v)?'Unclear':'To test'}</span> <b>${esc(k)}</b>${/^tried/.test(v)?': '+esc(v):''}</li>`)});
  x.untested.filter(k=>/^Paper/.test(k)).forEach(k=>L.push(`<li><span class="pill accent">Waiting</span> ${esc(k)}: ${esc(x.checks.find(z=>z.k===k).v)}</li>`));return L.join('')};
function nearList(R,n){const card=x=>`<article class="sgc grn"><header><b>${esc(dn(x.s))}</b><span class="pill">${x.passed} of ${x.checks.length} passed</span></header><div class="grp"><span class="prog"><i style="width:${Math.min(100,100*x.pdays/x.need)}%"></i></span>${x.pdays} of ${x.need} paper days</div>
    <ul>${grLeft(x)}</ul><div class="sgh"><span>Backtest</span><span><b class="${tone(x.m.roc)}">${pct(x.m.roc)}</b> a year</span><span>PF <b>${x.m.pf.toFixed(2)}</b></span><span>worst fall <b>${rs(x.m.dd)}</b></span></div></article>`;
  const g=(k,t,h)=>{const L=R.filter(x=>x.near===k);return `<h3 class="grh3">${t} <span>${h}</span></h3>${L.length?`<div class="grg">${L.map(card).join('')}</div>`:'<div class="card empty">None right now.</div>'}`};
  return g('track','On track','every backtest check has passed; only paper trading is left before a one-lot pilot')+`<h3 class="grh3">Blocked by one check <span>not about to graduate: this check must pass first</span></h3>`+(R.some(x=>x.near==='one')?`<div class="grg">${R.filter(x=>x.near==='one').map(card).join('')}</div>`:'<div class="card empty">None right now.</div>')+(R.some(x=>x.near==='slow')?g('slow','Passing so far, but trades rarely','more than six months of paper trading still needed'):'')+(n>R.length?`<div class="pager"><button data-grm>Show ${Math.min(25,n-R.length)} more of ${n}</button></div>`:'')}
/* 31 Dec 2026 (user): average month of the backtest = calendar months from the first trade to the day it was tested to, months without a trade included */
const grMon=m=>{if(!m)return null;const a=m.first,b=m.tested,n=(b.slice(0,4)-a.slice(0,4))*12+(b.slice(5,7)-a.slice(5,7))+1;return {t:m.tm,p:m.net/n,pf:m.pf}};
function gradRows(){const G=GR.rows,q=grQ.trim().toLowerCase(),okR=x=>x.stage!=='no';
  let R=G.filter(x=>(grF==='all'||(grF==='near'?!!x.near:grF==='returns'?okR(x):grF==='pilot'?x.stage==='pilot':x.stage==='graduated'))&&(!q||(x.s+' '+dn(x.s)).toLowerCase().includes(q)));if(grF==='near')R=R.slice().sort((a,b)=>['track','one','slow'].indexOf(a.near)-['track','one','slow'].indexOf(b.near)||a.weeks-b.weeks);const n=R.length;R=R.slice(0,grN);if(grF==='near')return nearList(R,n);
  const grp=(x,g)=>{const c=x.checks.filter(k=>k.g===g),p=c.filter(k=>k.r==='pass').length,f=c.some(k=>k.r==='fail');return `<span class="pill ${p===c.length?'good':f?'bad':'warn'}">${p}/${c.length}</span>`};
  const heat=m=>{const Y={},mx=Math.max(1,...Object.values(m.ym).map(Math.abs));Object.entries(m.ym).forEach(([k,v])=>{(Y[k.slice(0,4)]??={})[+k.slice(5)]=v});const k=v=>{const a=Math.abs(v);return (v<0?'−':'')+(a>=1e5?(a/1e5).toFixed(1)+'L':a>=1e3?Math.round(a/1e3)+'k':Math.round(a))};
    return `<div class="tw2"><table class="dt grh"><thead><tr><th class="l">Year</th>${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map(x=>`<th>${x}</th>`).join('')}<th>Year total</th></tr></thead><tbody>${Object.keys(Y).sort().reverse().map(y=>`<tr><td class="l">${y}</td>${[...Array(12)].map((_,i)=>{const v=Y[y][i+1];return v==null?'<td class="faint">·</td>':`<td style="background:color-mix(in srgb,var(${v>=0?'--good':'--bad'}) ${Math.round(8+37*Math.sqrt(Math.abs(v)/mx))}%,transparent)">${k(v)}</td>`}).join('')}<td class="${tone(Object.values(Y[y]).reduce((a,b)=>a+b,0))}"><b>${k(Object.values(Y[y]).reduce((a,b)=>a+b,0))}</b></td></tr>`).join('')}</tbody></table></div>`};
  const det=x=>`<tr class="det"><td colspan="12"><div class="dwrap"><div class="grc">${GRG.map(([g,t])=>`<div><div class="lbl2">${t}</div>${x.checks.filter(k=>k.g===g).map(k=>`<div class="grk"><span class="pill ${k.r==='pass'?'good':k.r==='fail'?'bad':'warn'}">${k.r==='pass'?'Pass':k.r==='fail'?'Fail':'Not tested'}</span><span><b>${esc(k.k)}</b><small>${esc(k.v)} · needs ${esc(k.need)}</small></span></div>`).join('')}</div>`).join('')}</div>
    ${x.m?`<div class="dh">Backtest profit by month, after costs (₹)</div>${heat(x.m)}<div class="dn">${NF.format(x.m.n)} trades on ${NF.format(x.m.days)} days, ${esc(x.m.first)} to ${esc(x.m.last)} · about ${rs(x.m.ann)} a year · worst fall ${rs(x.m.dd)}${x.m.cap?` · capital ${cap(x.m.cap)} (${esc(x.m.cap_basis)})`:''} · without its best 5 days: ${rs(x.m.no_top5,1)}${x.m.limit?` · loss limit if traded live, at backtest size: ${rs(x.m.limit)}`:''}</div>`:'<div class="dn">No backtest trades on file yet.</div>'}</div></td></tr>`;
  return `<div class="tw"><table class="grt"><thead><tr><th class="l">Strategy</th><th>Score</th>${GRG.map(g=>`<th>${g[1]}</th>`).join('')}<th title="Average backtest trades a month from January 2025 to the last tested day">Average trades<br>a month (2025–26)</th><th title="Backtest profit in an average month, after costs">Average profit<br>a month</th><th title="Whole backtest, after costs: all money won divided by all money lost">Backtest PF</th><th>Yearly return</th><th>Worst fall</th><th>Paper days</th></tr></thead><tbody>${R.map(x=>{const o=grOpen.has(x.s),q=grMon(x.m);return `<tr class="row xrow ${o?'isopen':''}" data-gr="${esc(x.s)}"><td class="l"><div class="sname"><span class="caret">${o?'▾':'▸'}</span><span>${esc(dn(x.s))}${x.stage==='graduated'?' <span class="pill good">Graduated</span>':x.stage==='pilot'?' <span class="pill accent">Ready for pilot</span>':''}</span></div></td><td>${x.score==null?'–':x.score}</td>${GRG.map(g=>`<td>${grp(x,g[0])}</td>`).join('')}<td>${q&&q.t!=null?(q.t<10?q.t.toFixed(1):Math.round(q.t)):'–'}</td><td class="${q?tone(q.p):''}">${q?rs(q.p):'–'}</td><td>${q&&q.pf!=null?(q.pf>=99?'no loss':q.pf.toFixed(2)):'–'}</td><td class="${x.m&&x.m.roc!=null?tone(x.m.roc):''}">${x.m&&x.m.roc!=null?pct(x.m.roc):'–'}</td><td>${x.m?rs(x.m.dd):'–'}</td><td><span class="prog"><i style="width:${Math.min(100,100*x.pdays/x.need)}%"></i></span>${x.pdays} of ${x.need}</td></tr>${o?det(x):''}`}).join('')||'<tr><td class="l muted" colspan="12">No strategy here yet.</td></tr>'}</tbody></table></div>${n>R.length?`<div class="pager"><button data-grm>Show ${Math.min(25,n-R.length)} more of ${n}</button></div>`:''}`}
document.addEventListener('click',e=>{const t=e.target,b=t.closest&&t.closest('[data-grf],[data-grm],[data-gr]');if(!b)return;
  if(b.dataset.grf){grF=b.dataset.grf;grN=25;document.querySelectorAll('[data-grf]').forEach(x=>x.classList.toggle('on',x===b))}else if('grm' in b.dataset)grN+=25;else{const k=b.dataset.gr;grOpen.has(k)?grOpen.delete(k):grOpen.add(k)}
  $('#grl').innerHTML=gradRows()});
document.addEventListener('input',e=>{if(e.target.id==='grq'){grQ=e.target.value;grN=25;$('#grl').innerHTML=gradRows()}});
function gradSection(G){if(!G||!G.rows)return '';GR=G;const R=G.rows,n=s=>R.filter(x=>x.stage===s).length,g=n('graduated'),okR=R.length-n('no');
  const sb=(k,t,c)=>`<button data-grf="${k}" class="${grF===k?'on':''}">${t} ${c}</button>`;
  return `<div id="sec-graduation" class="anchor"></div><h2>Graduation <span class="aside">a strategy graduates only when every check passes; “not tested” does not count as a pass</span></h2>
  <div class="tiles">${tile('Graduated',g,'all checks passed',g?'good':'')}${tile('Ready for pilot',n('pilot'),'one lot, once you switch it on')}${tile('Backtest and returns passed',okR,`of ${R.length} strategies`)}${tile('Close to graduating',R.filter(x=>x.near==='track').length,`${R.filter(x=>x.near==='one').length} more are blocked by one check`)}</div>
  <div class="tools"><div class="seg">${sb('near','Close to graduating',R.filter(x=>x.near==='track').length)}${sb('pilot','Ready for pilot',n('pilot'))}${sb('graduated','Graduated',g)}${sb('returns','Returns passed',okR)}${sb('all','All',R.length)}</div><input id="grq" type="search" placeholder="Search strategy…" aria-label="Search graduation list" value="${esc(grQ)}"></div>
  <div id="grl">${gradRows()}</div>
  <p class="note">Two steps. Ready for pilot: every backtest, returns and luck check has passed, plus 10 paper days without a doubtful fill or a checker error; it can then trade one lot, but only if you switch it on. Graduated: its paper profit is also proven, on 30 or more paper days after double costs, checked each quarter. Paper days are counted, not positions, because trades on one day usually win or lose together. Strategies whose months move together count as one bet, so only the strongest can go live. The loss limit is the worst fall that 95 of 100 runs of 30 trade days stay inside, never more than the backtest’s own worst fall; a live strategy that goes beyond it should return to paper. The score (0 to 100) only ranks: it can never make up for a failed check. PF is money won divided by money lost. Trades a month is the backtest average since January 2025; profit a month is the average over all backtest months, after costs; backtest PF covers the whole backtest. Checked ${esc(G.at)} (Mac time).</p>`}
let sgKind='all';
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sgk]');if(!b)return;sgKind=b.dataset.sgk;const w=b.closest('.sg');w.dataset.kind=sgKind;w.querySelectorAll('[data-sgk]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)})});
function stockgroSection(X,day){if(!X)return '';
  const C=day?X.calls.filter(r=>r.posted.slice(0,10)===day||r.status==='OPEN'):X.calls;
  const pc=(x,d=2)=>x==null?'–':(x>0?'+':x<0?'−':'')+Math.abs(Number(x)).toFixed(d)+'%',num=x=>x==null||x===''||isNaN(x)?'–':new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(x);
  const ST={TGT:['good','Target hit'],STOP:['bad','Stop hit'],OPEN:['accent','Open'],EOD:['','Closed at day end'],ANALYST:['','Closed by analyst'],'closed before entry traded':['','Closed before entry'],'closed, exit not received':['warn','Exit not received'],'no price data':['warn','No price data'],'not scored yet':['warn','Awaiting score'],'entry not touched':['','Entry not reached']};
  const pill=s=>{const m=ST[s]||['',s];return `<span class="pill ${m[0]}">${esc(m[1])}</span>`};
  const isDone=r=>r.pct!=null&&r.status!=='OPEN',opt=C.filter(r=>r.kind==='option'),stk=C.filter(r=>r.kind==='stock');
  const oS=opt.filter(r=>r.pct!=null),sS=stk.filter(r=>r.pct!=null),wins=C.filter(r=>isDone(r)&&r.pct>0).length,done=C.filter(isDone).length,open=C.filter(r=>r.status==='OPEN').length,wait=C.filter(r=>r.status==='not scored yet').length;
  const oRs=oS.reduce((a,r)=>a+(r.rs||0),0),sAvg=sS.length?sS.reduce((a,r)=>a+r.pct,0)/sS.length:null;
  const cK=C.filter(r=>r.claim_ok!=null);
  const tl=(k,v,s,t)=>`<div class="tile"><div class="k">${k}</div><div class="v ${t||''}">${v}</div><div class="s">${s}</div></div>`;
  const tiles=`<div class="tiles">${tl('Options P&amp;L, 1 lot',oS.length?rs(oRs,1):'–',`${oS.length} of ${opt.length} calls scored`,oS.length?tone(oRs):'')}${tl('Stocks, average per call',pc(sAvg),`${sS.length} of ${stk.length} calls scored`,tone(sAvg))}${tl('Finished calls won',done?`${wins} of ${done}`:'–','after assumed costs')}${tl('Still running',open,wait?`${wait} more awaiting a score`:'marked at the last price')}${tl('Analyst exits checked',cK.length?`${cK.filter(r=>r.claim_ok).length} of ${cK.length}`:'–','really traded at that price and time')}</div>`;
  const card=r=>{const h=r.past,o=r.kind==='option',main=o?r.rs:r.avg;return `<article class="sgc" data-k="${r.kind}"><header><b>${esc(r.analyst)}</b></header>
    <div class="sgm ${tone(main)}">${main==null?'–':o?rs(main,1):pc(main)}</div><div class="sgl">${main==null?(r.calls?'calls not scored yet':'no calls yet'):o?'net, 1 lot per call':'average per call'}</div>
    <dl><div><dt>Calls</dt><dd>${r.calls}</dd></div><div><dt>Won</dt><dd>${r.scored-r.open>0?`${C.filter(c=>c.kind===r.kind&&c.analyst===r.analyst&&isDone(c)&&c.pct>0).length}/${r.scored-r.open}`:'–'}</dd></div><div><dt>Open</dt><dd>${r.open}</dd></div></dl>
    ${h?`<div class="sgh"><span>Past test, ${NF.format(h.n)} calls</span><span><b>${pct(h.win)}</b> won</span><span><b class="${tone(h.avg)}">${pc(h.avg)}</b> a call</span><span>PF <b>${h.pf.toFixed(2)}</b></span></div>`:''}</article>`};
  const val=r=>r.kind==='option'?(r.rs??-1e9):(r.avg??-1e9),by=k=>X.by.filter(r=>r.kind===k).sort((a,b)=>val(b)-val(a));
  const cards=day?'':`<div class="sgk" data-k="option"><h3>Options analysts <span>best result first</span></h3><div class="sgg">${by('option').map(card).join('')}</div></div><div class="sgk" data-k="stock"><h3>Stock analysts <span>best result first</span></h3><div class="sgg">${by('stock').map(card).join('')}</div></div>`;
  const dur=d=>({intraday:'Intraday',short_term:'Short term',mid_term:'Mid term',long_term:'Long term'}[d]||String(d||'').replace(/_/g,' '));
  const dt=p=>{const [d,t]=p.split(' ');return `${Number(d.slice(8))} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(d.slice(5,7))-1]}<small>${esc(t||'')}</small>`};
  const at=(t,p)=>!t?'':t.slice(0,10)===p.slice(0,10)?t.slice(11):`${Number(t.slice(8,10))}/${Number(t.slice(5,7))} ${t.slice(11)}`;
  const rr=r=>{const k=Math.abs(r.entry-r.stop);return k?`1 : ${(Math.abs(r.target-r.entry)/k).toFixed(1)}`:'–'};
  const row=r=>`<tr data-k="${r.kind}"><td class="l sgd">${dt(r.posted)}</td><td class="l sgn"><b>${esc(r.name)}</b><small><span class="${/PUT|SELL/.test(r.side)?'bad':'good'}">${esc(r.side)}</span> · ${esc(dur(r.dur))} · ${esc(r.analyst)}</small></td><td class="l">${pill(r.status)}</td><td class="${tone(r.pct)}">${r.rs==null?pc(r.pct):rs(r.rs,1)+`<small>${pc(r.pct)}</small>`}</td><td>${num(r.entry)}<small>${r.entry_at?at(r.entry_at,r.posted):r.status==='entry not touched'?'never traded':'–'}</small></td><td>${num(r.exit)}<small>${r.exit_at?at(r.exit_at,r.posted):r.status==='OPEN'?'last price':''}</small></td><td>${num(r.claim)}<small>${r.claim_ok==null?'':(r.claim_ok?'<span class="good">matches</span> ':'<span class="bad">not seen</span> ')+at(r.claim_at,r.posted)}</small></td><td>${num(r.stop)}</td><td>${num(r.target)}</td><td>${rr(r)}</td></tr>`;
  const table=C.length?`<div class="tw"><table><thead><tr><th class="l">Posted</th><th class="l">Call</th><th class="l">Result</th><th>Net P&amp;L</th><th>Entry</th><th>Our exit</th><th>Analyst’s exit</th><th>Stop</th><th>Target</th><th>Risk : reward</th></tr></thead><tbody>${C.map(row).join('')}</tbody></table></div>`:`<div class="card empty">No tracked analyst has posted a call for this day.</div>`;
  const sb=(k,t,n)=>`<button data-sgk="${k}" class="${sgKind===k?'on':''}" aria-pressed="${sgKind===k}">${t} ${n}</button>`;
  return `<div id="sec-stockgro" class="anchor"></div><section class="sg" data-kind="${sgKind}"><h2>StockGro analyst calls <span class="pill accent">Paper</span> <span class="aside">${day?'posted this day, plus earlier calls still running':`since ${dt(X.since).replace(/<small>.*/,'')}`} · not in any total on this page</span></h2>
  ${tiles}<div class="tools"><div class="seg">${sb('all','All',C.length)}${sb('option','Options',opt.length)}${sb('stock','Stocks',stk.length)}</div><span class="grow"></span><span class="muted" style="font-size:12px">Calls pulled ${esc(dt(X.last_pull).replace('<small>',' ').replace('</small>',''))} · scored ${esc(dt(X.scored_at).replace('<small>',' ').replace('</small>',''))} (Mac time)</span></div>
  ${cards}${day?'':'<h3 class="sgt">Every call</h3>'}${table}
  <p class="note">No orders and no money. Every call is checked on our own 1-minute prices: it counts only if its entry price really traded after posting, and we leave at the stop, the target, the analyst’s own closing time or 15:15 for intraday, whichever came first. “Matches” means the analyst’s exit price really traded within 2 minutes of the time they gave. Results are after an assumed cost (1% on options, 0.25% on stocks): rupees for 1 lot on options, percent only on stocks. Checked when a call opens or closes and nightly at 22:00 Mac time; open calls use the last price from that check.${day?'':' “Past test” replays the analyst’s earlier published calls on our prices. PF is money won divided by money lost: above 1 made money.'}</p></section>`}
function screenSection(X){if(!X||!(X.screens||[]).length)return '';const B=X.bench||{},bn={MONIFTY500:'Nifty 500 ETF',MOSMALL250:'Smallcap 250 ETF'};
  const sg=x=>x==null?'–':(x>0?'+':'')+Number(x).toFixed(2)+'%';
  /* 14 Dec 2026 (user): 17 screens hold screener.in's OWN picks read from the site (source 'screener_site'); BSE-only names we cannot price are dropped and counted */
  const site=r=>r.source==='screener_site',notStarted=r=>site(r)&&r.pnl_pct==null;
  const sub=r=>site(r)?`${r.source_label} · ${r.listed} listed${r.capped?', top 25 by liquidity':''}${r.missing_nse?` · ${r.missing_nse} NSE not in our prices`:''}`:(r.universe==='SMALL'?'small companies':'all liquid NSE, top 25 by liquidity');
  const rows=X.screens.map(r=>`<tr><td class="l"><b>${esc(r.name)}</b> <span class="faint">${esc(r.code)}</span><br><small class="faint">${esc(sub(r))}</small></td><td>${r.n}${notStarted(r)?` <span class="faint">(${r.picks} to buy at the ${esc(r.start_on)} open)</span>`:''}</td><td>${site(r)?r.dropped_bse:'–'}</td><td>${rs(r.capital)}</td><td>${rs(r.value)}</td><td class="${tone(r.pnl_pct)}" style="font-weight:650">${notStarted(r)?'<span class="faint">starts '+esc(r.start_on)+'</span>':sg(r.pnl_pct)}</td>${Object.keys(B).map(b=>`<td class="${tone((r.vs||{})[b])}">${sg((r.vs||{})[b])}</td>`).join('')}<td>${esc(r.inception)}</td><td>${esc(r.last_rebalance)}</td><td>${esc(r.next_rebalance)}${r.pending&&!notStarted(r)?' <span class="faint">(trades pending)</span>':''}</td></tr>`).join('');
  const cards=X.screens.map(r=>`<details class="scr" style="margin:8px 0"><summary><b>${esc(r.name)}</b> · ${r.n} holdings · <span class="${tone(r.pnl_pct)}">${sg(r.pnl_pct)}</span> <span class="pill">paper only</span></summary>
    <p>${esc(r.what)}</p><p class="faint">${esc(r.universe_note)}</p><p><b>Backtest:</b> ${esc(r.backtest)}</p><p>Source: <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a> · ${notStarted(r)?'starts':'started'} ${esc(r.inception)} · cash ${rs(r.cash)}</p>${site(r)&&r.dropped_bse?`<p class="faint">BSE-only codes not priced (dropped): ${esc((r.dropped_bse_codes||[]).join(', '))}</p>`:''}${(r.planned||[]).length?`<p class="faint">To buy at the ${esc(r.start_on)} open: ${esc(r.planned.join(', '))}</p>`:''}
    <div class="tw"><table><thead><tr><th class="l">Stock</th><th>Shares</th><th>Cost</th><th>Value</th><th>Last price</th><th>P&amp;L %</th></tr></thead><tbody>${(r.holdings||[]).map(h=>`<tr><td class="l">${esc(h.sym)}</td><td>${NF.format(h.shares)}</td><td>${rs(h.cost)}</td><td>${rs(h.value)}</td><td>${h.price==null?'–':h.price}</td><td class="${tone(h.pnl_pct)}">${sg(h.pnl_pct)}</td></tr>`).join('')}</tbody></table></div></details>`).join('');
  const wait=(X.waiting||[]).map(w=>`<li><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.name)}</a>${w.missing?` <span class="faint">needs ${esc(w.missing)}</span>`:''}</li>`).join('');
  const nSite=X.screens.filter(site).length,nOwn=X.screens.length-nSite;
  return `<div id="sec-screens" class="anchor"></div><h2>Screener screens (forward test) <span class="aside">paper portfolios, ₹10 L each · not in any total on this page</span></h2>
  <p class="muted">Public screens from screener.in held as paper portfolios: no orders, no money. ${nOwn} are run by us on our own data${nSite?`; ${nSite} use screener.in's own pick lists read from the site`:''}. Equal weight, rebalanced after each results season (last session of Feb, May, Aug, Nov), delivery charges and slippage included, dividends not credited. Benchmarks since ${esc(X.inception)}: ${Object.entries(B).map(([b,v])=>`${esc(bn[b]||b)} <b class="${tone(v.ret_pct)}">${sg(v.ret_pct)}</b>`).join(' · ')}. Prices through ${esc(X.asof)}.${X.warning?` <b class="bad">${esc(X.warning)}</b>`:''}</p>${X.site_note?`<p class="muted">${esc(X.site_note)}</p>`:''}
  <div class="tw"><table><thead><tr><th class="l">Screen</th><th>Holdings</th><th>BSE-only dropped</th><th>Start</th><th>Value</th><th>P&amp;L %</th>${Object.keys(B).map(b=>`<th>vs ${esc(bn[b]||b)}</th>`).join('')}<th>Started</th><th>Last rebalance</th><th>Next rebalance</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${cards}
  ${wait?`<p class="muted" style="margin-top:12px"><b>Waiting for your decision (${(X.waiting||[]).length} screens):</b></p><ul class="sk">${wait}</ul>`:''}
  <p class="note">${esc(X.note||'')}</p>`}

/* ---------- STRATEGIES (catalogue) ---------- */
/* 27 Nov 2026: click a card -> full rules (what, entry, exit, trailing, instruments + lots, holding, status) from the plain cards (plain/live_<KEY>.json). */
const openK=new Set();
const byNum=(k,d)=>(a,b)=>{const x=a[k],y=b[k];if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x-y)*d};
const CSORT={net:['net, best first',byNum('net',-1)],netlow:['net, worst first',byNum('net',1)],pf:['profit factor',byNum('pf',-1)],win:['win rate',byNum('win_pct',-1)],pos:['most positions',byNum('positions',-1)],name:['name A–Z',(a,b)=>a.strategy.localeCompare(b.strategy)],newest:['newest first trade',(a,b)=>String(b.first||'').localeCompare(String(a.first||''))]};
let cardSort='net';
function xtag(t){const raw=t.toLowerCase(),l=raw.replace(/(and )?no (profit )?target|(and )?no trail\w*( stop)?|no stop-loss/g,'');
  if(/^time exit/.test(l))return ['tm','Time'];if(/^(target|profit exit)/.test(l))return ['t','Target'];if(/^(safety|stop|emergency)/.test(l))return ['s','Stop'];
  if(/trail/.test(l))return ['tr','Trail'];if(/\btarget\b/.test(l))return ['t','Target'];if(/stop|safety/.test(l))return ['s','Stop'];
  if(/\d{1,2}[:.]\d{2}|\bpm\b|minutes|square|close[ds]? at/.test(l))return ['tm','Time'];return null}
function rulesPanel(s){const c=s.card||{};const lst=(a,ol)=>a&&a.length?`<${ol?'ol':'ul'}>${a.map(x=>`<li>${esc(x)}</li>`).join('')}</${ol?'ol':'ul'}>`:'<p class="faint">Not written yet.</p>';
  const trail=[...(c.exit||[]),...(c.entry||[])].filter(x=>/trail/i.test(x)&&!/no trail|no target, no trail|and no trailing/i.test(x));
  const st=s.archived?`Archived: stopped ${esc(s.stopped||'')}. Its P&amp;L is not in any total.`:s.status==='running'?'Running · experimental paper forward test (no real orders).':esc((s.status||'').replace(/^waiting: /,'Waiting: '))+' · experimental paper forward test.';
  const B=(t,body,full)=>`<div class="rb${full?' full':''}"><h4><i></i>${t}</h4>${body}</div>`;
  return `<div class="rules" data-stop>
   ${c.rules_changed?B('Rule change',`<div class="chg">${esc(c.rules_changed)}</div>`,1):''}
   ${s.bt&&s.bt.rep?B('Full backtest report',repHtml(s.bt.rep,s),1):''}
   ${B('What it is',`<p>${esc(s.one_line||'')}</p>${c.why?`<p class="muted" style="margin-top:6px">${esc(c.why)}</p>`:''}`,1)}
   ${B('Entry rules',lst(c.entry,1))}
   ${B('Exit rules',c.exit&&c.exit.length?`<ul>${c.exit.map(x=>{const g=xtag(x);return `<li>${g?`<span class="tag ${g[0]}">${g[1]}</span>`:''}${esc(x)}</li>`}).join('')}</ul>`:'<p class="faint">Not written yet.</p>')}
   ${B('Trailing stop',trail.length?lst(trail):'<p>No trailing stop: the stop stays where it was set at entry.</p>')}
   ${B('Instruments and lots',`<p>${esc(c.what||'Not written yet.')}</p>`)}
   ${B('Holding time',`<p>${esc(c.holding||s.holding||'–')}</p>`)}
   ${c.money?B('Capital',`<p>${esc(c.money)}</p>`):''}
   ${B('Backtest claim and records',claimHtml(s),1)}
   ${B('Backtest results',btHtml(s.bt),1)}
   ${c.doubts&&c.doubts.length?B('Doubts',lst(Array.isArray(c.doubts)?c.doubts:[c.doubts]),1):''}
   ${c.story?B('Story',`<p>${esc(Array.isArray(c.story)?c.story.join(' '):c.story)}</p>`,1):''}
   ${c.knobs?B('Settings',typeof c.knobs==='string'?`<p>${esc(c.knobs)}</p>`:lst(Array.isArray(c.knobs)?c.knobs.map(x=>typeof x==='string'?x:JSON.stringify(x)):Object.entries(c.knobs).map(([k,v])=>k+': '+(typeof v==='string'?v:JSON.stringify(v))))):''}
   ${B('Status',`<p>${st}</p>${readyLine(s)}${c.verdict_plain?`<p class="muted" style="margin-top:6px">${esc(c.verdict_plain)}</p>`:''}${s.why_stopped?`<p class="muted" style="margin-top:6px">${esc(s.why_stopped)}</p>`:''}${c.checked?`<p class="faint" style="margin-top:6px">Checked: ${esc(c.checked)}</p>`:''}${c.auto?`<p class="faint" style="margin-top:6px">Some text on this card was filled in automatically from the engine and research files${c.auto_fields?' ('+esc([].concat(c.auto_fields).join(', '))+')':''}.</p>`:''}`,1)}
  </div>`}
/* 9 Dec 2026 (user): backtest claim + record links on every card. Links are paths in the research folder (not on this site), so they are shown as text. */
const claimBad=s=>!!(s.bt&&s.bt.v&&(s.bt.v.hide||[]).includes('claim'));
function claimHtml(s){const L=Object.entries(s.links||{}).filter(([k,v])=>v&&typeof v==='string'),v=(s.bt&&s.bt.v)||{};
  return `<p>${claimBad(s)?`<b class="bad">Not valid</b> — see Backtest results.${s.claim?` <span class="faint">(Claim on record: ${esc(s.claim)})</span>`:''}`:s.claim?esc(s.claim):'<span class="faint">No backtest claim on record.</span>'}</p>${v.claim_note?`<p class="chg" style="margin-top:6px">${esc(v.claim_note)}</p>`:''}${L.length?`<ul class="faint" style="margin-top:6px">${L.map(([k,v])=>`<li>${esc(k)}: <code>${esc(v)}</code></li>`).join('')}</ul>`:''}`}
/* 13 Dec 2026 (user): "Backtest results" block = numbers that already exist in our research files (push_overall -> backtest_panel.py). Nothing is computed here. */
function vBanner(v){if(!v||!v.cls||v.cls==='NONE')return '';const src=v.src&&v.src.length?` <span class="faint">Source: ${v.src.map(x=>'<code>'+esc(x)+'</code>').join(', ')}.</span>`:'';
  if(v.cls==='VALID')return `<p class="faint" style="margin-bottom:6px">Validity check (13 Dec 2026): no documented problem with these numbers.${src}</p>`;
  if(v.cls==='INVALID')return `<div class="vbox bad"><b>Backtest not valid:</b> ${esc(v.why||'')}${v.retest?`<br><b>Retest:</b> ${esc(v.retest)}`:''}${src}</div>`;
  if(v.cls==='PARTLY')return `<div class="vbox part"><b>Backtest partly valid</b> (13 Dec 2026 check): the numbers are shown; the warning sits on the period it affects.${v.note?'<br>'+esc(v.note):''}${v.retest?`<br><b>Retest:</b> ${esc(v.retest)}`:''}${src}</div>`;
  return `<p class="faint">${esc(v.why||'')}</p>`}
/* 13 Dec 2026 (m): validity class per row (backtest_panel.validity): INVALID hides the numbers it names, PARTLY warns on the affected period only */
function btHtml(b){if(!b)return '<p class="faint">No backtest data loaded for this strategy.</p>';
  const v=b.v||{},hid=k=>(v.hide||[]).includes(k),W=p=>(v.warn||[]).filter(w=>{try{return new RegExp(w[0]).test(p)}catch(e){return false}}).map(w=>w[1]);
  const wn=p=>{const L=W(p);return L.length?`<div class="vw">${L.map(x=>'⚠ '+esc(x)).join('<br>')}</div>`:''};
  if(hid('gate'))b=Object.assign({},b,{periods:null,stage1:null,stage2:null,years:null,dd_all:null,lot:null,split:null,audit:null});
  if(hid('recent'))b=Object.assign({},b,{recent:null});
  if(hid('notes'))b=Object.assign({},b,{notes:null});
  const pf=x=>x==null?'–':Number(x).toFixed(2),pc=x=>x==null?'–':Number(x).toFixed(1)+' %',n=x=>x==null?'–':NF.format(x);
  const tb=(h,rows)=>`<div class="tw"><table class="bt" style="font-size:12.5px;margin:4px 0 8px"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const yn=v=>v?'<b class="good">passed</b>':'<b class="bad">failed</b>';let h='';
  h+=vBanner(v);
  if(b.flags&&b.flags.length)h+=`<div class="chg" style="margin-bottom:8px">${b.flags.map(esc).join('<br>')}</div>`;
  if(b.none)h+=`<p><b>${esc(b.none)}</b></p>`;
  if(b.periods&&b.periods.length){h+=`<p class="muted">Our research test of this rule, split in time: <b>training</b> (older years, used to build the rule), <b>validation</b> (a later check) and the <b>final test</b> (recent years kept sealed until the end). Net is after charges and slippage.</p>`+
    tb(['Period','Dates','Trades','Win rate','Profit factor','PF at double slippage','Net','Charges (in net)','Worst drop','Worst drop vs peak capital','Peak capital'],b.periods.map(p=>[esc(p.p)+wn(p.p),esc((p.span||'').replace('..',' → ')),n(p.n),pc(p.win),pf(p.pf),pf(p.pf2),`<span class="${tone(p.net)}">${rs(p.net,1)}</span>`,rs(p.costs),rs(p.dd),p.ddp==null?'–':p.ddp+' %',p.cap?cap(p.cap):'–']));
    const cb=[...new Set(b.periods.map(p=>p.capb).filter(Boolean))];if(cb.length)h+=`<p class="faint">Peak capital basis: ${cb.map(esc).join('; ')}.</p>`}
  if(b.dd_all!=null)h+=`<p class="faint">Worst drop over the whole test: ${rs(b.dd_all)}.</p>`;
  if(b.stage1||b.stage2){h+='<ul>';
    if(b.stage1)h+=`<li>Research gate, step 1 (training + validation rules, run ${esc(b.stage1.run||'')}): ${yn(b.stage1.passed)}${b.stage1.failed?' — failed: '+esc(b.stage1.failed.join(', ')):''}</li>`;
    if(b.stage2)h+=`<li>Final exam on the sealed recent period (run ${esc(b.stage2.run||'')}): ${yn(b.stage2.passed)}${b.stage2.lane?' · route: '+esc(b.stage2.lane):''}${b.stage2.looks!=null?` · this sealed period had been looked at ${b.stage2.looks} time${b.stage2.looks==1?'':'s'} before`:''}${(b.stage2.rules||[]).length?'<ul>'+b.stage2.rules.map(r=>`<li>${esc(r[0])}: ${r[1]?'ok':'<b class="bad">not met</b>'} — ${esc(r[2])}</li>`).join('')+'</ul>':''}</li>`;
    if(b.split)h+=`<li class="faint">Date split used: ${Object.entries(b.split).map(([k,v])=>esc(k)+' '+esc(v.replace('..',' → '))).join(' · ')}</li>`;
    if(b.lot)h+=`<li class="faint">Size setting in the test: ${esc(b.lot)}</li>`;h+='</ul>'}
  if(b.years&&b.years.length)h+=`<details style="margin:6px 0"><summary class="muted" style="cursor:pointer">Year by year (${b.years.length} years)</summary>${tb(['Year','Trades','Profit factor','Net'],b.years.map(y=>[y[0],n(y[1]),pf(y[2])+((v.yw||{})[y[0]]?`<div class="vw">⚠ ${esc(v.yw[y[0]])}</div>`:''),`<span class="${tone(y[3])}">${rs(y[3],1)}</span>`]))}</details>`;
  const rec=(r,t)=>`<p style="margin-top:8px"><b>${t}</b>${r.window?' · '+esc(r.window.replace('..',' → ')):''}</p>`+tb(['Trades','Win rate','Profit factor (normal costs)','Profit factor (harsh costs)','Net','Worst drop','Result'],[[n(r.n)+(r.signals?` <span class="faint">of ${n(r.signals)} signals (${r.priced} % priced)</span>`:''),pc(r.win),pf(r.pf_a),pf(r.pf_b),`<span class="${tone(r.net)}">${rs(r.net,1)}</span>`,rs(r.dd),esc(r.verdict||'–')]])+(r.per?`<p class="faint">By period: ${esc(r.per)}</p>`:'')+(r.top3!=null?`<p class="faint">Share of net from the 3 best days: ${r.top3} %</p>`:'')+`<p class="faint">Costs: ${esc(r.cost||'')}. Verdict rule: holds = harsh-cost PF ≥ 1.15 with ≥ 30 trades; weak = 1.0–1.15 or fewer trades; fails = below 1.0.</p>`;
  if(b.recent)h+=rec(b.recent,'Recent-data test (Sep 2024 onward, 11 / 13 Dec 2026)')+wn('recent');
  if(v.fix){const F=v.fix,P=F.periods||[],has=k=>P.some(p=>p[k]!=null);
    h+=`<p style="margin-top:8px"><b>${esc(F.title||'Corrected result')}</b></p>`+tb(['Period',...(has('span')?['Dates']:[]),...(has('n')?['Trades']:[]),'Profit factor',...(has('pf2')?['PF at double slippage']:[]),'Net'],P.map(p=>[esc(p.p),...(has('span')?[esc((p.span||'').replace('..',' → '))]:[]),...(has('n')?[n(p.n)]:[]),pf(p.pf),...(has('pf2')?[pf(p.pf2)]:[]),`<span class="${tone(p.net)}">${rs(p.net,1)}</span>`]))+(F.note?`<p class="faint">${esc(F.note)}</p>`:'')+(F.src?`<p class="faint">Source: ${F.src.map(x=>'<code>'+esc(x)+'</code>').join(', ')}</p>`:'')}
  if(b.outside){if(b.outside.OLD)h+=rec(b.outside.OLD,'Our own check on older data (11 Dec 2026)');if(b.outside.RECENT)h+=rec(b.outside.RECENT,'Our own check on recent data (11 Dec 2026)')}
  if(b.mcx_twin){const m=b.mcx_twin;h+=`<p style="margin-top:8px"><b>Bought-option version, MCX study (12 Dec 2026)</b> · option PF pooled ${pf(m.pooled_pf)} vs futures on the same trades ${pf(m.fut_same_pf)} (${esc(m.comparison||'')}${m.recommend!=null?', '+(m.recommend?'recommended':'not recommended'):''})</p>`+tb(['Window','Trades','Priced %','Option PF','Option net','Futures PF (same trades)','Peak premium'],m.windows.map(w=>[esc(w[0]),n(w[1]),w[2]==null?'–':w[2]+' %',pf(w[3]),`<span class="${tone(w[4])}">${rs(w[4],1)}</span>`,pf(w[5]),rs(w[6])]))}
  if(b.notes&&b.notes.length)h+=`<ul style="margin-top:6px">${b.notes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  if(b.ready)h+=`<p style="margin-top:6px">Ready-for-live check (${esc(b.ready.src||'')}): ${b.ready.ready?'<b class="good">ready</b>':'<b>not ready</b>'}${b.ready.why?' — '+esc(b.ready.why.join('; ')):''}</p>`;
  if(b.audit){const a=b.audit,cl={A:'tested on data into 2026',B:'recent data but no sealed test',C:'tested only up to Sep 2024',D:'never backtested by us'}[a.cls]||'';
    h+=`<p class="muted" style="margin-top:6px">Test-coverage audit, 11 Dec 2026: class ${esc(a.cls)}${cl?' ('+cl+')':''} · evidence: ${esc(a.evidence)} · recent test: ${esc(a.holdout)} · result: ${esc(a.verdict)}${a.flags?' · <b>note: '+esc(a.flags)+'</b>':''}</p>`}
  h+=`<p class="faint" style="margin-top:6px">Profit factor = rupees won ÷ rupees lost (above 1 = made money). A backtest is history, not a promise.${b.stem?' Research file: <code>'+esc(b.stem)+'</code> (matched via '+esc(b.stem_from||'')+').':''}${b.src?' Sources: '+b.src.map(x=>'<code>'+esc(x)+'</code>').join(', ')+'.':''}</p>`;
  return h}
/* 19 Dec 2026 (user): full backtest report per card (data: bt.rep from backtest_report.py; every number is read from stored trade files, nothing is computed from live data) */
function ruleSum(s){const c=(s&&s.card)||{},L=a=>a&&a.length?'<ol>'+a.map(x=>`<li>${esc(x)}</li>`).join('')+'</ol>':'<p class="faint">Not written yet.</p>';
  return `<div class="rsum"><div class="rsum-h"><b>Rules at a glance</b><span class="faint">${s.holding?esc(s.holding):''}${s.capital?' · Peak capital '+cap(s.capital):''}</span></div>${s.one_line?`<p>${esc(s.one_line)}</p>`:''}${c.what?`<p class="muted"><b>Instrument and size:</b> ${esc(c.what)}</p>`:''}`+
   `<div class="rsum-g"><div><h6>Entry</h6>${L(c.entry)}</div><div><h6>Exit</h6>${L(c.exit)}</div></div></div>`}
function repHtml(R,s){if(!R)return '';
  const pf=x=>x==null?'–':Number(x).toFixed(2),pc=x=>x==null?'–':Number(x).toFixed(1)+' %',n=x=>x==null?'–':NF.format(x);
  const dmy=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4):'–';
  const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const T=(l,v,c,sub)=>`<div class="rt"><span>${l}</span><b class="${c||''}">${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
  const payoff=R.avgl?Math.abs(R.avgw/R.avgl).toFixed(2):'–',share=R.net>0?Math.round(100*R.top5/R.net):null;
  let h=(s?ruleSum(s):'')+`<p class="faint" style="margin:8px 0">Basis: ${esc(R.basis||'')}. Period ${dmy(R.first)} → ${dmy(R.last)}. Backtest = history, not a promise.</p>`;
  h+=`<div class="rtiles">${T('Net P&L',rs(R.net,1),tone(R.net))}${T('Trades',n(R.n),'',n(R.hit)+' hit · '+n(R.miss)+' miss')}${T('Win rate',pc(R.win))}${T('Profit factor',pf(R.pf),R.pf>=1.5?'good':R.pf<1?'bad':'')}`+
   `${T('Worst drop',rs(R.dd),'bad','peak to trough')}${T('Per trade',rs(R.exp,1),tone(R.exp),'avg win '+rs(R.avgw)+' · avg loss '+rs(R.avgl))}${T('Best / worst trade',rs(R.best)+' / '+rs(R.worst))}`+
   `${T('Profitable months',R.pos_m+' of '+R.n_m)}${T('Profitable years',R.pos_y+' of '+R.n_y)}${T('Win ÷ loss size',payoff)}${T('Longest losing run',R.mcl+' trades')}${T('Top 5 trades',rs(R.top5),'',share!=null?share+' % of net profit':'')}</div>`;
  // equity curve
  const E=R.eq||[];if(E.length>2){const W=820,H=230,L=58,Rr=12,Tp=10,Bt=26,t0=Date.parse(E[0][0]),t1=Date.parse(E[E.length-1][0]),ys=E.map(p=>p[1]),mn=Math.min(0,...ys),mx=Math.max(0,...ys),pad=(mx-mn)*.06||1;
    const X=d=>L+(Date.parse(d)-t0)/((t1-t0)||1)*(W-L-Rr),Y=v=>Tp+(mx+pad-v)/((mx-mn)+2*pad)*(H-Tp-Bt),y0=Y(0);
    const pts=E.map(p=>[X(p[0]),Y(p[1])]),line=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' '),area=line+` L${pts[pts.length-1][0].toFixed(1)} ${y0.toFixed(1)} L${pts[0][0].toFixed(1)} ${y0.toFixed(1)} Z`;
    const id='c'+Math.random().toString(36).slice(2,8);let g='',lab='';
    const sp=R.split||{},cols={train:'#2563EB',validation:'#D97706',holdout:'#7C3AED'},nm={train:'training',validation:'validation',holdout:'final test'};
    Object.entries(sp).forEach(([k,v])=>{const [a,b]=String(v).split('..');if(!a||!b)return;const xa=Math.max(L,X(a)),xb=Math.min(W-Rr,X(b));if(xb>xa){g+=`<rect x="${xa.toFixed(1)}" y="${Tp}" width="${(xb-xa).toFixed(1)}" height="${H-Tp-Bt}" fill="${cols[k]||'#888'}" opacity=".07"/>`;lab+=`<text x="${(xa+4).toFixed(1)}" y="${Tp+11}" font-size="10" fill="${cols[k]||'#888'}">${nm[k]||k}</text>`}});
    let ticks='';for(let i=0;i<=4;i++){const v=mn-pad+(mx-mn+2*pad)*i/4;ticks+=`<line x1="${L}" x2="${W-Rr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="currentColor" opacity=".1"/><text x="${L-6}" y="${(Y(v)+3).toFixed(1)}" font-size="10" text-anchor="end" fill="currentColor" opacity=".6">${NF.format(Math.round(v/1000))}k</text>`}
    const y1=new Date(t0).getFullYear(),y2=new Date(t1).getFullYear();let xt='';for(let y=y1+1;y<=y2;y++){const x=X(y+'-01-01');if(x>L&&x<W-Rr)xt+=`<text x="${x.toFixed(1)}" y="${H-8}" font-size="10" text-anchor="middle" fill="currentColor" opacity=".6">${y}</text><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Tp}" y2="${H-Bt}" stroke="currentColor" opacity=".06"/>`}
    h+=`<div class="rsec"><h5>Equity curve <small>cumulative net ₹ trade by trade</small></h5><svg class="req" viewBox="0 0 ${W} ${H}" role="img" aria-label="Equity curve"><defs><clipPath id="${id}u"><rect x="0" y="0" width="${W}" height="${y0.toFixed(1)}"/></clipPath><clipPath id="${id}d"><rect x="0" y="${y0.toFixed(1)}" width="${W}" height="${H}"/></clipPath></defs>${g}${ticks}${xt}`+
     `<path d="${area}" fill="var(--good)" opacity=".18" clip-path="url(#${id}u)"/><path d="${area}" fill="var(--bad)" opacity=".18" clip-path="url(#${id}d)"/><line x1="${L}" x2="${W-Rr}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="currentColor" opacity=".35"/><path d="${line}" fill="none" stroke="var(--accent)" stroke-width="1.6"/>${lab}</svg></div>`}
  // years with hit/miss bars
  if((R.years||[]).length){const mxn=Math.max(...R.years.map(y=>y[1])),mxp=Math.max(...R.years.map(y=>Math.max(y[4],-y[5])));
    h+=`<div class="rsec"><h5>Year by year <small>hit / miss and profit / loss</small></h5><div class="tw"><table class="bt rtab"><thead><tr><th>Year</th><th>Trades</th><th>Hit vs miss</th><th>Win</th><th>Profit vs loss</th><th>Net</th><th>PF</th></tr></thead><tbody>`+
     R.years.map(y=>{const w=y[1]?Math.round(100*y[2]/y[1]):0;return `<tr><td><b>${y[0]}</b></td><td>${n(y[1])}</td><td><div class="rbar"><i class="hit" style="width:${w}%"></i><i class="miss" style="width:${100-w}%"></i></div><small>${n(y[2])} hit · ${n(y[3])} miss</small></td><td>${w} %</td>`+
      `<td><div class="rbar"><i class="pr" style="width:${(y[4]/(y[4]-y[5]||1)*100).toFixed(1)}%"></i><i class="ls" style="width:${(-y[5]/(y[4]-y[5]||1)*100).toFixed(1)}%"></i></div><small>${rs(y[4])} · ${rs(y[5])}</small></td><td class="${tone(y[6])}"><b>${rs(y[6],1)}</b></td><td>${pf(y[7])}</td></tr>`}).join('')+`</tbody></table></div></div>`}
  // month heatmap
  const MO=R.months||{},yrs=Object.keys(MO);if(yrs.length){let ma=1;yrs.forEach(y=>MO[y].forEach(v=>{if(v!=null)ma=Math.max(ma,Math.abs(v))}));
    const cell=v=>v==null?'<td class="mz">·</td>':`<td style="background:${v>=0?'rgba(11,138,92,':'rgba(211,47,47,'}${(.12+.7*Math.abs(v)/ma).toFixed(2)})" title="${rs(v,1)}">${Math.abs(v)>=1000?(v<0?'−':'')+(Math.abs(v)/1000).toFixed(Math.abs(v)>=10000?0:1)+'k':NF.format(v)}</td>`;
    h+=`<div class="rsec"><h5>Month-wise net P&L <small>₹, green = profit, red = loss</small></h5><div class="tw"><table class="bt rheat"><thead><tr><th>Year</th>${MON.map(m=>`<th>${m}</th>`).join('')}<th>Year</th></tr></thead><tbody>`+
     yrs.map(y=>{const t=MO[y].reduce((a,v)=>a+(v||0),0);return `<tr><td><b>${y}</b></td>${MO[y].map(cell).join('')}<td class="${tone(t)}"><b>${rs(t,1)}</b></td></tr>`}).join('')+`</tbody></table></div></div>`}
  // weekday, symbols, top trades
  let side='';
  if((R.dow||[]).length)side+=`<div class="rsec half"><h5>Day of week</h5><div class="tw"><table class="bt rtab"><thead><tr><th>Day</th><th>Trades</th><th>Hit</th><th>Win</th><th>PF</th><th>Net</th></tr></thead><tbody>${R.dow.map(d=>`<tr><td>${DOW[d[0]]}</td><td>${n(d[1])}</td><td>${n(d[2])}</td><td>${d[1]?Math.round(100*d[2]/d[1]):0} %</td><td>${pf(d[7])}</td><td class="${tone(d[6])}">${rs(d[6],1)}</td></tr>`).join('')}</tbody></table></div></div>`;
  if((R.top||[]).length)side+=`<div class="rsec half"><h5>Biggest wins <small>concentration check</small></h5><div class="tw"><table class="bt rtab"><thead><tr><th>Date</th><th>Instrument</th><th>Net</th></tr></thead><tbody>${R.top.map(t=>`<tr><td>${dmy(t[0])}</td><td>${esc(t[2]||'–')}</td><td class="good">${rs(t[1],1)}</td></tr>`).join('')}</tbody></table></div></div>`;
  if(R.sym_top)side+=`<div class="rsec half"><h5>Best and worst symbols</h5><div class="tw"><table class="bt rtab"><tbody>${R.sym_top.map(t=>`<tr><td>${esc(t[0])}</td><td class="${tone(t[1])}">${rs(t[1],1)}</td></tr>`).join('')}<tr><td colspan="2" class="faint">…</td></tr>${R.sym_bot.map(t=>`<tr><td>${esc(t[0])}</td><td class="${tone(t[1])}">${rs(t[1],1)}</td></tr>`).join('')}</tbody></table></div></div>`;
  if(side)h+=`<div class="rgrid">${side}</div>`;
  return h}
/* 25 Dec 2026 (user): "2024-26 test" line (bt.t2426) with its data-version tag, "Ready for live" line (live_checks), "System health" (payload.health) */
function t24Line(s){const t=s.bt&&s.bt.t2426;
  const body=!t?'not available':t.pf==null?'<span'+(t.tip?` title="${esc(t.tip)}"`:'')+'>not tested yet</span>':`<span title="${esc(t.tip||'')}">profit factor <b>${Number(t.pf).toFixed(2)}</b>${t.n!=null?`, ${NF.format(t.n)} trades`:''}${t.note?` (${esc(t.note)})`:''}${t.n!=null&&t.n<30?' (too few trades to judge)':''}</span> <span class="pill" title="${esc(t.ver.tip)}">${esc(t.ver.tag)}</span>`;
  return `<p class="faint" style="font-size:12px;margin-top:4px">2024-26 test: ${body}</p>`}
function readyLine(s){const c=s.live_checks;
  return `<p class="muted" style="margin-top:6px">Ready for live: ${c?`${c.passed} of ${c.total} checks passed${c.left.length?` <span class="faint">· not yet passed: ${c.left.map(esc).join(', ')}</span>`:''}`:'no record'}</p>`}
function healthSection(H){
  const card=(t,big,meta,cls)=>`<div class="tcard" style="--tc:var(--${cls==='bad'?'bad':cls==='good'?'good':'faint'})"><div class="n">${t}</div><div class="pl ${cls||''}">${big}</div><div class="meta">${meta}</div></div>`;
  const na=t=>card(t,'not available','');
  const J=H&&H.jobs,B=H&&H.backup,D=H&&H.data,K=H&&H.token;
  return `<h2>System health <span class="aside">scheduled jobs, backup, data check and data login</span></h2><div class="types">${[
    !J?na('Scheduled jobs'):card('Scheduled jobs',J.failed.length?`${J.failed.length} failed`:'all ok',`${J.failed.map(x=>`<div class="bad">${esc(x.job)}: failed last time</div>`).join('')}${(J.restarted||[]).map(x=>`<div class="warn">${esc(x.job)}: ${x.code==='-15'?'running now, was restarted':'running now, previous run ended with an error'}</div>`).join('')}<div>${J.ok} jobs ok · ${J.running} running now</div>`,J.failed.length?'bad':'good'),
    !B?na('Backup to PC'):B.none?card('Backup to PC','no record yet',''):B.ok?card('Backup to PC',esc(B.date),`${esc(B.size)} · size on PC matches`,'good'):card('Backup to PC','failed',`the last run did not report success (log updated ${esc(B.seen)})`,'bad'),
    !D?na('Data check'):D.none?card('Data check','not installed yet',''):card('Data check',`${D.failing} of ${D.checks} failing`,`known faults on record, ${esc(D.date)}`,D.failing?'bad':'good'),
    !K?na('Breeze token refresh'):K.none?card('Breeze token refresh','no record yet',''):card('Breeze token refresh',esc(K.result==='retrying'?'retrying':K.result==='unknown'?'result unknown':K.result),`last checked ${esc(K.day||'')}`,K.result==='ok'?'good':K.result==='failed'?'bad':'')
  ].join('')}</div>`}
function scard(s,t){const run=/^running/.test(s.status||''),wait=/waiting|no trades/.test(s.status||''),op=openK.has(s.strategy);
  const pill=s.archived?`<span class="pill">archived ${esc((s.stopped||'').slice(0,10))}</span>`:`<span class="pill ${run?'good':wait?'warn':''}" title="${esc(s.status||'')}">${esc(run?'running':wait?(/^no trades/.test(s.status)?'no trades yet':'waiting'):s.status)}</span>`;
  return `<div class="scard x ${op?'open':''}" data-k="${esc(s.strategy)}" style="--tc:${t.color}" role="button" tabindex="0" aria-expanded="${op}"><h3><span>${esc(dn(s.strategy))}${s.archived?'':newTag(s)}${vTag(s)}</span>${pill}</h3><p>${esc(s.one_line||'No description card yet.')}</p>${wiredTxt(s)?`<p class="faint wd" style="font-size:12px;margin-top:4px">${wiredTxt(s)}</p>`:''}<p class="faint" style="font-size:12px;margin-top:4px">Backtest: ${claimBad(s)?'<b class="bad">not valid</b> — see Backtest results':s.claim?esc(s.claim):'no claim on record'}${Object.keys(s.links||{}).length?' · records: '+Object.keys(s.links).map(esc).join(', '):''}</p>${t24Line(s)}
   <div class="kv"><div><span>${s.archived?'Net (not counted)':'Net so far'}</span><b class="${tone(s.net)}">${s.positions?rs(s.net,1):'–'}</b></div><div><span>Positions</span><b>${s.positions||0}</b></div><div title="${esc(capT(s))}"><span>Capital</span><b>${s.capital?cap(s.capital):'–'}${s.capital_basis==='estimate'?' <small class="faint">est.</small>':''}</b></div></div>
   <span class="more">${op?'▾ Hide rules':'▸ Entry, exit, trailing, lots'}</span>${op?rulesPanel(s):''}</div>`}
function renderStrategies(O){
  const kept=store.get('edge_cardsort');if(CSORT[kept])cardSort=kept;
  stale=false;asofTxt='through '+O.data_through;
  const SM=(O.strategies||[]).filter(isMcx),S=(O.strategies||[]).filter(s=>!isMcx(s));const A=(O.archived||[]).map(a=>({...a,archived:true,why_stopped:a.why}));
  const secRows=id=>S.filter(s=>sectOf(s)===id);const counts={all:S.length};TYPES.forEach(t=>counts[t.id]=secRows(t.id).length);
  if(curType!=='all'&&!counts[curType])curType='all';
  const jump=[...TYPES.filter(t=>counts[t.id]).map(t=>({id:t.id,label:t.label,color:t.color,n:counts[t.id]})),...(SM.length?[{id:'mcx',label:'MCX',color:MCXC,n:SM.length}]:[]),...(A.length?[{id:'archived',label:'Archived',color:'var(--faint)',n:A.length}]:[])];
  $('#main').innerHTML=`${jumpBar(jump)}<h1>Strategies</h1><p class="sub">${S.length} NSE paper-book strategies in ${TYPES.filter(t=>counts[t.id]).length} sections${SM.length?`, ${SM.length} MCX (commodity) strategies in their own section`:''}${A.length?`, plus ${A.length} archived`:''}. Each is a separate engine with its own ledger; all are experimental forward tests. Click a card for its entry, exit and trailing rules.</p>
  <div class="types">${TYPES.filter(t=>counts[t.id]).map(t=>`<div class="tcard" style="--tc:${t.color}"><div class="n">${esc(t.label)}<small>${counts[t.id]}</small></div><div class="meta" style="margin-top:6px">${esc(t.help)}</div></div>`).join('')}</div>
  <div class="tools"><div class="seg" id="seg"></div><input id="q" type="search" placeholder="Search name, type or rule…" aria-label="Search strategy, type or rule"><div class="seg" id="flt"></div><select id="csort" aria-label="Sort cards">${Object.entries(CSORT).map(([k,v])=>`<option value="${k}" ${k===cardSort?'selected':''}>Sort: ${v[0]}</option>`).join('')}</select><button class="ibtn wide" id="xall" type="button">Expand all</button></div><div id="newsec"></div><div id="cards"></div>`;
  /* 13 Dec 2026 (m) (user): search also matches the section / type name; filter chips All / New / Has trades / Waiting (section = the type buttons); New section on top */
  const tlab=s=>{const t=typeOf(s)||{};return (t.label||'')+' '+(t.short||'')};
  const FL={all:['All',s=>true],new:['New (wired in last 14 days)',isNewW],traded:['Has trades',s=>!!s.positions],waiting:['Waiting for first trade',s=>!s.positions&&!s.archived]};
  let curF=FL[store.get('edge_sflt')]?store.get('edge_sflt'):'all';
  const hit0=(s,q)=>!q||(s.strategy+' '+dn(s.strategy)+' '+tlab(s)+' '+(s.one_line||'')+' '+JSON.stringify(s.card||{})).toLowerCase().replace(/_/g,' ').includes(q);
  const hit=(s,q)=>FL[curF][1](s)&&hit0(s,q);
  const NW=[...S,...SM].filter(isNewW).sort((a,b)=>String(b.wired.on).localeCompare(String(a.wired.on))||a.strategy.localeCompare(b.strategy));
  const stTxt=s=>s.positions?`${NF.format(s.positions)} position${s.positions>1?'s':''} · net <span class="${tone(s.net)}">${rs(s.net,1)}</span>`:s.open?'position open':'waiting for first trade';
  const drawNew=q=>{const R=NW.filter(s=>hit0(s,q));if(!NW.length){$('#newsec').innerHTML='';return}
    $('#newsec').innerHTML=sectBlock({id:'newwired',label:'New: wired in the last 14 days',color:'var(--accent)',help:'Newest first. Wiring date and first possible entry come from the dated wiring notes (README_STATUS, HANDOFF, changes notes); a strategy without a dated note is not listed. Click a name to open its card.',count:`${NW.length} new · ${NW.filter(s=>!s.positions).length} waiting`,stats:'',
      body:R.length?`<div class="tw"><table class="nw"><thead><tr><th class="l">Strategy</th><th class="l">Wired</th><th class="l">First possible entry</th><th class="l">Status</th></tr></thead><tbody>${R.map(s=>`<tr><td class="l"><a href="#" data-go="${esc(s.strategy)}">${esc(dn(s.strategy))}</a>${vTag(s)}<div class="faint" style="font-size:11.5px">${esc(tlab(s).trim())}</div></td><td class="l">${esc(s.wired.on)}</td><td class="l">${esc(s.wired.first_entry||'not stated')}</td><td class="l">${stTxt(s)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty sm">No new strategy matches the search.</div>'});
    wireSect($('#newsec'),draw);
    $('#newsec').querySelectorAll('[data-go]').forEach(a=>a.onclick=e=>{e.preventDefault();const k=a.dataset.go;openK.add(k);curType='all';curF='all';$('#q').value='';fltSeg();seg($('#seg'),typeOpts(counts),curType,v=>{curType=v;store.set('edge_type',v);draw()});draw();
      setTimeout(()=>{const el=[...document.querySelectorAll('.scard.x')].find(c=>c.dataset.k===k);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})},30)})};
  const fltSeg=()=>{const all=[...S,...SM];seg($('#flt'),Object.entries(FL).map(([k,v])=>({v:k,t:v[0].replace(/ \(.*\)/,'')+' · '+all.filter(v[1]).length})),curF,v=>{curF=v;store.set('edge_sflt',v);draw()})};
  const draw=()=>{const q=($('#q').value||'').toLowerCase().replace(/[_\s]+/g,' ');let h='';drawNew(q);
    const cnt=R=>{const tr=R.filter(s=>s.positions).length,wt=R.length-tr;return `${tr} traded${wt?' · '+wt+' waiting':''}`};
    const nets=R=>stat('net so far',rs(R.reduce((a,s)=>a+(s.net||0),0),1),tone(R.reduce((a,s)=>a+(s.net||0),0)))+stat('positions',NF.format(R.reduce((a,s)=>a+(s.positions||0),0)));
    TYPES.forEach(t=>{if(!counts[t.id]||(curType!=='all'&&curType!==t.id))return;const rows=secRows(t.id).filter(s=>hit(s,q)).sort(CSORT[cardSort][1]);if((q||curF!=='all')&&!rows.length)return;
      h+=sectBlock({id:t.id,label:t.label,color:t.color,help:t.help,count:cnt(secRows(t.id)),stats:nets(rows),body:rows.length?`<div class="cards">${rows.map(s=>scard(s,t)).join('')}</div>`:'<div class="empty sm">No strategies match.</div>'})});
    const mr=SM.filter(s=>curType==='all'&&hit(s,q)).sort(CSORT[cardSort][1]),mrT=mr.filter(s=>!s.live_mcx);   /* 9 Dec 2026: MCX LIVE comparison rows never in the subtotal */
    if(mr.length)h+=sectBlock({id:'mcx',label:SECTMCX.label+' strategies',color:MCXC,help:SECTMCX.help,count:cnt(mrT)+(mr.length>mrT.length?` · ${mr.length-mrT.length} live comparison`:''),stats:nets(mrT)+'<span class="part">not in the NSE totals'+(mr.length>mrT.length?'; live comparison rows not counted':'')+'</span>',body:`<div class="cards">${mr.map(s=>scard(s,{color:MCXC})).join('')}</div>`});
    const ar=A.filter(s=>curType==='all'&&curF==='all'&&hit0(s,q)).sort(CSORT[cardSort][1]);
    if(ar.length)h+=sectBlock({id:'archived',label:'Archived (stopped)',color:'var(--faint)',help:'Kept for reference. Their P&L is not in any total.',count:`${ar.length}`,stats:'',body:`<div class="cards arch">${ar.map(s=>scard(s,{color:'var(--faint)'})).join('')}</div>`});
    $('#cards').innerHTML=h||'<div class="empty">No strategies match.</div>';
    wireSect($('#cards'),draw);
    $('#cards').querySelectorAll('.scard.x').forEach(c=>{const tg=()=>{const k=c.dataset.k;openK.has(k)?openK.delete(k):openK.add(k);draw()};
      c.onclick=e=>{if(e.target.closest('[data-stop]'))return;tg()};c.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target===c){e.preventDefault();tg()}}})};
  $('#xall').onclick=()=>{const all=[...S,...SM,...A].map(s=>s.strategy);const anyClosed=all.some(k=>!openK.has(k));all.forEach(k=>anyClosed?openK.add(k):openK.delete(k));$('#xall').textContent=anyClosed?'Collapse all':'Expand all';draw()};
  seg($('#seg'),typeOpts(counts),curType,v=>{curType=v;store.set('edge_type',v);draw()});fltSeg();$('#q').oninput=draw;$('#csort').onchange=e=>{cardSort=e.target.value;store.set('edge_cardsort',cardSort);draw()};draw();wireJump(draw);
}
/* ---------- 23 Dec 2026 (user): investment research -- mainboard IPOs, NCDs, mutual funds. Ratings and their rules come from _analyst/investresearch/score.py ---------- */
let rsCat=store.get('edge_rs_cat')||'index',rsAll=false,RS=null;
const rsOpen=new Set();
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const rsD=(d,y)=>d?`${Number(d.slice(8,10))} ${MON[Number(d.slice(5,7))-1]}${y?' '+d.slice(0,4):''}`:'–';
const rsAt=t=>t?`${rsD(t)}, ${t.slice(11,16)} IST`:'not yet';
const rsN=(x,d=1)=>x==null||isNaN(x)?'–':new Intl.NumberFormat('en-IN',{maximumFractionDigits:d}).format(x);
const rsP=(x,d=1)=>x==null||isNaN(x)?'–':(x>0?'+':x<0?'−':'')+Math.abs(x).toFixed(d)+'%';
const rsPill=(r,pre)=>`<span class="pill ${({Strong:'good',Average:'warn',Weak:'bad'})[r]||''}">${pre?pre+': ':''}${esc(r)}</span>`;
const rsLink=(u,t)=>/^https:\/\//.test(u||'')?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`:'';
const rsX=x=>x==null?'–':rsN(x,x<10?2:1)+'x';
const rsOld=(t,h)=>t&&(Date.now()-new Date(t).getTime())/36e5>h;
const rsStamp=(t,h)=>`<span class="${rsOld(t,h)?'warn':'muted'}">Updated ${rsAt(t)}${rsOld(t,h)?' · overdue':''}</span>`;
function rsIpoCard(r){const s=r.sub||{},live=r.st==='open',id='i-'+r.n;
  const when=live?`Closes ${rsD(r.close)}`:r.st==='upcoming'?`Opens ${rsD(r.open)}, closes ${rsD(r.close)}`:`Closed ${rsD(r.close)}, lists ${rsD(r.list)}`;
  const subs=[['Big funds',s.qib],['Wealthy investors',s.nii],['Retail',s.retail]].filter(x=>x[1]!=null);
  const gp=r.gmp?r.gmp.p:null,ga=gp!=null&&r.hi?r.hi*gp/100:null,gs=x=>(x<0?'−':'')+'₹'+rsN(Math.abs(x)),no=r.st==='upcoming'?'not quoted yet':'not quoted';   // 1 Jan 2027 (user): expected gain + GMP on every card
  const bc={};r.brokers.forEach(b=>bc[b.r]=(bc[b.r]||0)+1);
  return `<article class="card pad rsc"><header><b>${esc(r.n)}</b><span class="pill ${live?'accent':''}">${live?'Open now':r.st==='upcoming'?'Upcoming':'Awaiting listing'}</span></header><div class="rsw">${when}</div>
  <div class="rsr"><div><span>Listing day</span>${rsPill(r.ls)}</div><div><span>Business check</span>${rsPill(r.lt)}<small>${r.ok} of ${r.known} passed</small></div></div>
  <dl class="rsk"><div><dt>Price</dt><dd>₹${rsN(r.lo)}–${rsN(r.hi)}</dd></div><div><dt>Minimum</dt><dd>${rs(r.min)}</dd></div><div><dt>Issue size</dt><dd>₹${rsN(r.size,0)} Cr</dd></div><div><dt>Demand</dt><dd>${rsX(s.total)}</dd></div><div><dt>Expected gain</dt><dd class="${tone(gp)}">${gp==null?'–':rsP(gp)}</dd></div><div><dt>GMP (grey-market premium)</dt><dd>${ga==null?`<span class="muted">${no}</span>`:gs(ga)+' a share'}</dd></div></dl>
  ${subs.length?`<div class="rsb">${subs.map(x=>`<span>${x[0]} <b>${rsX(x[1])}</b></span>`).join('')}</div>`:''}
  ${r.gmp?`<p class="rsn">${ga==null?'No premium is quoted for this IPO':`Expected on one lot: <b>${gs(ga*r.lot)}</b> before tax and charges`}${r.gmp.u?' · '+esc(r.gmp.u):''} · ${rsLink(r.gmp.url,'source')}<br><small>Unofficial figure, can change before listing. Not used in the ratings.</small></p>`:''}
  <p class="rsm"><b>Watch:</b> ${esc(r.risk)}</p>
  <details data-rs="${esc(id)}" ${rsOpen.has(id)?'open':''}><summary>All checks and opinions</summary>
   <ul class="rsl">${r.checks.map(c=>`<li><span class="pill ${c[1]==null?'':c[1]?'good':'bad'}">${c[1]==null?'No data':c[1]?'Pass':'Fail'}</span><div>${esc(c[0])}${c[2]?`<small>${esc(c[2])}</small>`:''}</div></li>`).join('')}</ul>
   ${r.uses.length?`<h4>Where the money goes</h4><ul class="rsu">${r.uses.map(u=>`<li>${esc(u.use)}${u.amount_cr!=null?` <b>₹${rsN(u.amount_cr,0)} Cr</b>`:''}</li>`).join('')}</ul>`:''}
   <h4>Broker opinions</h4>${r.brokers.length?`<p class="rsn">${Object.entries(bc).map(e=>`${esc(e[0])} <b>${e[1]}</b>`).join(' · ')}</p><ul class="rsu">${r.brokers.map(b=>`<li>${rsLink(b.u,esc(b.f))||esc(b.f)}: ${esc(b.r)}</li>`).join('')}</ul>`:'<p class="rsn">None published yet.</p>'}
   <p class="rsn">${[rsLink(r.url,'Issue page'),rsLink(r.rhp,'Prospectus')].filter(Boolean).join(' · ')}${s.total!=null&&r.sub_at?` · demand ${esc(String(r.sub_at).replace(/^As on /,'as on ').replace(/:00 IST$/,' IST'))}`:''}</p></details></article>`}
function rsRec(I){const L=I.rec||[],E=L.filter(r=>r.exp!=null),W=(I.wait||[]),q={Close:'good',Better:'accent',Worse:'bad'},T={Close:'As expected',Better:'Better',Worse:'Worse'};
  const row=r=>`<tr><td class="l rsf"><b>${rsLink(r.url,esc(r.n))||esc(r.n)}</b></td><td>${rsD(r.date)}</td><td>${rsP(r.exp)}</td><td class="${tone(r.open)}">${rsP(r.open)}</td><td>${r.diff==null?'–':(r.diff>0?'+':r.diff<0?'−':'')+Math.abs(r.diff).toFixed(1)}</td><td class="l">${r.res?`<span class="pill ${q[r.res]}">${T[r.res]}</span>`:'<span class="muted">Not saved</span>'}</td><td class="${tone(r.day)}">${rsP(r.day)}</td><td class="${tone(r.now)}">${rsP(r.now)}</td><td>${rsX(r.sub)}</td><td class="l">${rsPill(r.ls)}</td><td class="l">${rsPill(r.lt)}</td></tr>`;
  const tab=X=>`<div class="tw"><table><thead><tr><th class="l">Company</th><th>Listed</th><th>Expected gain</th><th>Actual opening</th><th>Difference</th><th class="l">Result</th><th>First-day close</th><th>So far</th><th>Demand</th><th class="l">Listing day</th><th class="l">Business check</th></tr></thead><tbody>${X.map(row).join('')}</tbody></table></div>`;
  return `<h3 class="sub3">Expected and actual listing moves <span class="aside">${E.length} compared so far</span></h3>
  <p class="note" style="margin:0 0 8px">Expected gain is the last grey-market premium before listing. Actual opening is the first NSE price against the issue price. Within 3 points counts as expected. Every new IPO is saved before it lists and filled in on the evening it lists, and stays here for good.</p>
  ${E.length?tab(E):'<div class="card empty">The first comparison appears after the next listing.</div>'}
  ${W.length?`<h3 class="sub3">Saved and waiting to list <span class="aside">${W.length}</span></h3><div class="tw"><table><thead><tr><th class="l">Company</th><th>Lists on</th><th>Expected gain now</th><th>Demand</th><th class="l">Listing day</th><th class="l">Business check</th></tr></thead><tbody>${W.map(r=>`<tr><td class="l rsf"><b>${rsLink(r.url,esc(r.n))||esc(r.n)}</b></td><td>${rsD(r.date)}</td><td>${rsP(r.exp)}</td><td>${rsX(r.sub)}</td><td class="l">${rsPill(r.ls)}</td><td class="l">${rsPill(r.lt)}</td></tr>`).join('')}</tbody></table></div>`:''}
  <details class="rsd" data-rs="past" ${rsOpen.has('past')?'open':''}><summary>All ${L.length} listings, also those without a saved expectation</summary>${tab(L)}</details>`}
const rsYm=m=>`${MON[Number(m.slice(5,7))-1]} ${m.slice(0,4)}`;
function rsLine(L,nm,vs){const n=L.a.length,W=360,H=112,all=[...L.a,...L.b],lo=Math.min(...all),hi=Math.max(...all),x=i=>(i/(n-1)*W).toFixed(1),y=v=>(H-6-(v-lo)/((hi-lo)||1)*(H-14)).toFixed(1),p=s=>s.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join('');
  return `<figure class="nfl" data-l="${esc(JSON.stringify(L))}"><figcaption><span class="nfk"><i></i>${esc(nm)} <b data-k="a">₹${rsN(L.a[n-1],0)}</b></span><span class="nfk v"><i></i>${esc(vs)} <b data-k="b">₹${rsN(L.b[n-1],0)}</b></span></figcaption>
  <div class="nfp"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="₹100 in ${esc(nm)} became ₹${rsN(L.a[n-1],0)}; in ${esc(vs)}, ₹${rsN(L.b[n-1],0)}"><line x1="0" x2="${W}" y1="${y(100)}" y2="${y(100)}" class="z"/><path d="${p(L.b)}" class="v"/><path d="${p(L.a)}" class="u"/></svg><span class="nfc" hidden></span></div>
  <div class="nfx"><span>${rsYm(L.m0)}</span><span data-k="m">What ₹100 became</span><span>${rsYm(rsStep(L.m0,n-1))}</span></div></figure>`}
const rsStep=(m,k)=>{const t=Number(m.slice(0,4))*12+Number(m.slice(5,7))-1+k;return `${Math.floor(t/12)}-${String(t%12+1).padStart(2,'0')}`};
function rsLines(root){root.querySelectorAll('.nfl').forEach(f=>{const L=JSON.parse(f.dataset.l),n=L.a.length,P=f.querySelector('.nfp'),c=f.querySelector('.nfc'),q=k=>f.querySelector(`[data-k=${k}]`),set=i=>{q('a').textContent='₹'+rsN(L.a[i],0);q('b').textContent='₹'+rsN(L.b[i],0)};
  P.onpointermove=e=>{const b=P.getBoundingClientRect(),i=Math.max(0,Math.min(n-1,Math.round((e.clientX-b.left)/b.width*(n-1))));set(i);q('m').textContent=rsYm(rsStep(L.m0,i));c.hidden=false;c.style.left=i/(n-1)*100+'%'};
  P.onpointerleave=()=>{set(n-1);q('m').textContent='What ₹100 became';c.hidden=true}})}
function rsNfCard(r){const up=r.st==='upcoming',Y=['1','3','5','10'].filter(y=>r.r[y]!=null),id='f-'+r.n,end=r.close||r.latest,left=Math.ceil((new Date(end+'T23:59:59+05:30')-Date.now())/864e5),nm=r.src?r.src[0].toUpperCase()+r.src.slice(1):'';
  const when=up?`Opens ${rsD(r.open)}`:left<=1?'Last day today':`${left} days left`;
  return `<article class="card nf"><header><div class="nft"><span class="nfm">${esc(r.kind)} · ${esc(r.amc)}</span><h4>${esc(r.n)}</h4></div><span class="pill ${up?'':left<=2?'warn':'accent'}">${when}</span></header>
  <div class="nfv ${r.tone}"><b>${esc(r.view)}</b><p>${esc(r.why)}</p></div>
  ${r.what?`<p class="nfw">${esc(r.what)}${r.risk?` <span><b>Risk:</b> ${esc(r.risk)}</span>`:''}</p>`:''}
  ${r.line?rsLine(r.line,nm,r.vs):'<div class="nfe">No price history to draw: nothing like this fund has a long enough record.</div>'}
  ${Y.length?`<table class="nfr"><thead><tr><th>Return a year, to ${rsYm(r.to)}</th>${Y.map(y=>`<th>${y}Y</th>`).join('')}</tr></thead><tbody><tr><td>${esc(nm)}</td>${Y.map(y=>`<td>${rsP(r.r[y])}</td>`).join('')}</tr><tr class="v"><td>${esc(r.vs)}</td>${Y.map(y=>`<td>${rsP(r.b[y])}</td>`).join('')}</tr></tbody></table>`:''}
  ${r.how==='near'?`<p class="nfn">${esc(r.bench||'Its own index')} has no long public history, so this shows the closest index, not the fund's own.</p>`:r.how==='group'?`<p class="nfn">This is the average of ${esc(r.src)} running now, not this fund. Closed funds are not counted, so the real average was a little lower.</p>`:''}
  <ul class="nfq">${r.chk.map(c=>`<li><span>${esc(c[0])}</span><span class="pill ${c[2]}">${esc(c[1])}</span><small>${esc(c[3])}</small></li>`).join('')}</ul>
  <dl class="nfd"><div><dt>Dates</dt><dd>${rsD(r.open)} – ${r.close?rsD(r.close,1):`${rsD(r.latest,1)} at the latest`}</dd></div><div><dt>Minimum</dt><dd>${r.min?rs(r.min):'–'}</dd></div><div><dt>Early exit charge</dt><dd>${esc(r.exit||(r.doc?'See document':'Not published yet'))}</dd></div><div><dt>Yearly cost limit</dt><dd>${r.cost?`up to ${r.cost}%`:r.doc?'See document':'Not published yet'}</dd></div></dl>
  <details data-rs="${esc(id)}" ${rsOpen.has(id)?'open':''}><summary>${r.top.length?'Holdings, older funds and documents':'More details and documents'}</summary>
   ${r.top.length?`<h5>Biggest companies in the index <span>${r.nm} listed in the document</span></h5><ul class="nfh">${r.top.map(t=>`<li><span>${esc(t[0].replace(/\b(LTD|LIMITED|Ltd|Limited)\.?$/,'').trim().replace(/[A-Z]{4,}/g,w=>w[0]+w.slice(1).toLowerCase()))}</span><i><b style="width:${(t[1]/r.top[0][1]*100).toFixed(0)}%"></b></i><em>${t[1].toFixed(1)}%</em></li>`).join('')}</ul>`:''}
   ${r.older.length?`<h5>Older funds on the same index <span>last 1 year</span></h5><ul class="nfo">${r.older.map(o=>`<li><span>${esc(o.n)}</span><b>${o.r1==null?'under 1 year':rsP(o.r1)}</b><small>${o.gap==null?'':`about ${Math.abs(o.gap).toFixed(1)} points ${o.gap<0?'behind':'ahead of'} the index`}</small></li>`).join('')}</ul>`:''}
   <p class="nfn">${r.mgr.length?`<b>Manager${r.mgr.length>1?'s':''}:</b> ${r.mgr.map(esc).join(', ')}${r.more?'; the document has the full list':''}. `:''}${r.bench?`<b>Compared by the fund with:</b> ${esc(r.bench)}. `:''}${r.doc?rsLink(r.doc,'Read the offer document (AMFI, PDF)'):'The offer document is not on AMFI’s site yet.'}</p></details></article>`}
function rsNfo(X){if(!X)return '';const o=X.rows.filter(r=>r.st==='open'),u=X.rows.filter(r=>r.st!=='open'),P=X.past||{},B=(t,L,e)=>`<h3 class="sub3">${t} <span class="aside">${L.length}</span></h3>${L.length?`<div class="nfg">${L.map(rsNfCard).join('')}</div>`:`<div class="card empty">${e}</div>`}`,T=(l,k)=>P[k]&&P[k].n>=20?`<div><b>${P[k].beat}%</b><span>of ${P[k].n} ${l} beat the Nifty 500 in their first 3 years</span></div>`:'';
  return `<div id="sec-nfo" class="anchor"></div><h2>New mutual funds <span class="aside">${rsStamp(X.at,40)}</span></h2>
  <p class="note" style="margin:0 0 10px">A new fund has no returns of its own. So each card looks at what the fund will hold: how that did before, what it costs today, how far it has fallen, and whether an older fund already does the job.</p>
  ${P.index?`<div class="card nfs"><h4>How earlier new funds did <span>started since 2017, first 3 years</span></h4><div>${T('index funds and ETFs','index')}${T('theme and sector funds','theme')}${T('other share funds','active')}</div><p>Only funds still running are counted, so the true figures are lower.</p></div>`:''}
  ${B('Open now',o,'No new fund is open.')}${B('Opening soon',u,'No new fund is announced for the next 90 days.')}
  <p class="note">The view on each card is a fixed rule applied to public data, not advice made for you. Returns include dividends and run to the last full month. Sources: AMFI scheme list, fund prices and offer documents; NSE index files. ${X.fmp?`${X.fmp} fixed maturity plans are not listed. `:''}The ₹10 starting price does not make a new fund cheaper than an old one.</p>`}
function rsMf(){const M=RS.mf,c=M.cats.find(x=>x.id===rsCat)||M.cats[0],ix=c.id==='index',debt=['short_duration','corporate_bond','liquid'].includes(c.id),F=rsAll?c.funds:c.funds.slice(0,10),bt=c.funds.some(f=>f.beat!=null)&&!ix;
  const NM={nifty50:'Nifty 50',next50:'Nifty Next 50',midcap150:'Midcap 150',smallcap250:'Smallcap 250'};
  const line=ix?'Ranked by the smallest gap to the index they copy, among funds copying the same index. A smaller gap means lower cost to you.'
    :c.beat_n?`<b>${c.beat} of ${c.beat_n}</b> rated funds beat their market index in more than half of all 3-year periods. Index funds over the last 5 years: ${Object.entries(M.idx5).map(e=>`${NM[e[0]]||esc(e[0])} <b>${rsP(e[1])}</b>`).join(', ')} a year.`:'No fair market index for this category, so funds are only compared with each other.';
  return `<div class="tools"><select id="rsc" aria-label="Fund category">${M.cats.map(x=>`<option value="${x.id}" ${x.id===c.id?'selected':''}>${esc(x.n)} · ${x.funds.length} funds</option>`).join('')}</select></div>
  <p class="note" style="margin:0 0 10px">${line}</p>
  <div class="tw"><table><thead><tr><th class="l">Fund</th><th class="l">Rating</th><th>Score</th><th>1 year</th><th>3 years</th><th>5 years</th><th>10 years</th>${ix?'<th>Gap to index, 3 y</th>':debt?'<th>Ups and downs</th>':(bt?'<th>Beat index</th>':'<th>Typical 3 y</th>')+'<th>Worst fall, 5 y</th>'}</tr></thead><tbody>
  ${F.map(f=>`<tr><td class="l rsf"><b>${esc(f.n)}</b>${ix&&f.idx?`<small>${NM[f.idx]||esc(f.idx)}</small>`:''}</td><td class="l">${rsPill(f.r)}</td><td>${f.s??'–'}</td><td class="${tone(f.y1)}">${rsP(f.y1)}</td><td class="${tone(f.y3)}">${rsP(f.y3)}</td><td class="${tone(f.y5)}">${rsP(f.y5)}</td><td class="${tone(f.y10)}">${rsP(f.y10)}</td>${ix?`<td>${rsP(f.td,2)}</td>`:debt?`<td>${f.sd==null?'–':f.sd.toFixed(2)+'%'}</td>`:`<td>${bt?(f.beat==null?'–':Math.round(f.beat)+'%'):rsP(f.med)}</td><td class="bad">${rsP(f.dd)}</td>`}</tr>`).join('')}</tbody></table></div>
  ${c.funds.length>10?`<p style="margin:10px 0 0"><button class="btn rsbtn" id="rsall">${rsAll?'Show the top 10 only':`Show all ${c.funds.length} funds`}</button></p>`:''}
  <p class="note">Returns are per year, direct plans, growth option. “Not rated” means under ${c.needs} of record${ix?', or fewer than 4 funds copying that index':''}. Falls use month-end prices, so the real worst fall was deeper. Funds that closed are missing from the list, which makes every category look a little better than it was. Yearly cost, fund size and manager are not available from our sources yet: check the yearly cost before choosing.</p>`}
/* 23 Dec 2026 (user): dividend growers. Rules live in investresearch/collect_div.py; prices come from divpx.enc.json every 5 minutes in market hours */
let DPX=null,dvAll=false;
async function loadDivPx(){try{const r=await fetch(await dataUrl('divpx.enc.json',false),{cache:'no-store'});if(!r.ok)return;const d=await decrypt(await r.json(),pass);if(d&&d.px){DPX=d;dvDraw()}}catch(e){}}
function dvDraw(){const el=$('#rsdiv');if(!el||!RS||!RS.div)return;el.innerHTML=rsDiv(RS.div);const u=$('#rsup');if(u){u.innerHTML=rsUp(RS.div.up);const c=$('#upall');if(c)c.onclick=()=>{upAll=!upAll;dvDraw()};u.querySelectorAll('[data-upg]').forEach(x=>x.onclick=()=>{upG=x.dataset.upg==='1';dvDraw()})}const b=$('#dvall');if(b)b.onclick=()=>{dvAll=!dvAll;dvDraw()}}
/* 23 Dec 2026 (user): stocks about to give a dividend: ex-date fixed, board meeting called, or paid in this season in 4+ of the last 5 years */
let upAll=false,upG=false;
const DVH=['Announcement to ex-date','On the ex-date','1 month after ex-date'];
function dvMv(r){return ['pre','on','m1'].map(k=>{const v=r.mv&&r.mv[k];return v?`<td class="${tone(v[0])}">${rsP(v[0])}<small>rose ${v[1]} of ${v[2]} times</small></td>`:'<td>–</td>'}).join('')}
const DVN='<b>Price move columns:</b> the middle result over the dividends of the last 5 years, at least 3 of them. “Announcement to ex-date” runs from the last price before the dividend was announced to the last close before the ex-date; that can be a few days or a few months. The other two start from that last close before the ex-date. The dividend itself is not added back. Dividends are often announced together with results, so the move is not caused by the dividend alone, and past moves may not repeat.';
function rsUp(U){if(!U)return '';const num=x=>'₹'+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(x),rd=x=>'₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(x),wd=d=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(d+'T12:00:00Z').getUTCDay()]+' '+rsD(d);
  const today=new Date(Date.now()+198e5).toISOString().slice(0,10),px=r=>{const p=DPX&&DPX.px[r.s];return p&&p[2].slice(0,10)>=U.at.slice(0,10)?p[0]:r.px},R=U.rows.filter(r=>(!upG||r.c5>5)&&(r.ex?r.buy>=today:r.meet?r.meet>=today:r.b>=today)),of=k=>R.filter(r=>r.k===k);
  const nm=r=>`<td class="l rsf"><b>${esc(r.n)}</b><small>${esc(r.s)}${r.good?' <span class="pill good">dividend grower</span>':''}</small></td><td><b>${num(px(r))}</b></td>`;
  const yl=(a,r)=>a?(a/px(r)*100).toFixed(2)+'%':'–',end=r=>`<td class="${tone(r.c5)}">${rsP(r.c5)}</td><td>${r.streak>=10?'10+':r.streak} yrs</td>`,since=r=>{const m=r.mv;if(!m||!m.ap)return '<td>–</td>';const v=(px(r)/m.ap-1)*100;return `<td class="${tone(v)}"><b>${rsP(v,2)}</b><small>announced ${rsD(m.an)}</small></td>`};
  const tb=(h,L)=>`<div class="tw dv"><table><thead><tr><th class="l">Stock</th><th>Price</th>${h.concat(DVH).map(x=>`<th>${x}</th>`).join('')}<th>Price growth a year, 5 y</th><th>Paid without a gap</th></tr></thead><tbody>${L.join('')}</tbody></table></div>`;
  const F=of('fixed'),M=of('meeting'),S=of('usual'),N=upAll?S:S.slice(0,15),none=t=>`<div class="card empty">${t}</div>`;
  return `<div class="tools"><div class="seg"><button data-upg="0" class="${upG?'':'on'}" aria-pressed="${!upG}">All stocks</button><button data-upg="1" class="${upG?'on':''}" aria-pressed="${upG}">Price growth above 5% a year</button></div></div>
  <h3 class="sub3">Dividend announced <span class="aside">buy on or before the “last day to buy” to receive it</span></h3>
  ${F.length?tb(['Last day to buy','Ex-date','Dividend','Yield from this payment','Since announced'],F.map(r=>`<tr>${nm(r)}<td><b>${wd(r.buy)}</b></td><td>${wd(r.ex)}</td><td><b>${rd(r.amt+r.sp)}</b><small>a share${r.sp?`, ${rd(r.sp)} special`:''}</small></td><td><b>${yl(r.amt+r.sp,r)}</b></td>${since(r)}${dvMv(r)}${end(r)}</tr>`)):none('No announced dividend is ahead for these stocks.')}
  <h3 class="sub3">Board meeting called to decide a dividend <span class="aside">amount not known yet</span></h3>
  ${M.length?tb(['Board meets','Same season last year','Yield if repeated'],M.map(r=>`<tr>${nm(r)}<td><b>${wd(r.meet)}</b>${r.res?'<small>with results</small>':''}</td><td>${r.ly?rd(r.ly):'none'}</td><td>${yl(r.ly,r)}</td>${dvMv(r)}${end(r)}</tr>`)):none('No meeting is called for these stocks.')}
  <h3 class="sub3">Usually pays in the next 60 days <span class="aside">nothing announced yet · expected from past years, not certain</span></h3>
  ${S.length?tb(['Ex-date in past years','Years paid in this season','Same season last year','Yield if repeated'],N.map(r=>`<tr>${nm(r)}<td><b>${r.a===r.b?rsD(r.a):`${rsD(r.a)} – ${rsD(r.b)}`}</b></td><td>${r.hit} of 5</td><td>${rd(r.ly)}</td><td><b>${yl(r.ly,r)}</b></td>${dvMv(r)}${end(r)}</tr>`)):none('None for these stocks.')}
  ${S.length>15?`<p style="margin:10px 0 0"><button class="btn rsbtn" id="upall">${upAll?'Show the first 15 only':`Show all ${S.length}`}</button></p>`:''}
  <p class="note">${DVN}</p><p class="note">On the ex-date the share price usually falls by about the dividend, so buying only to collect it is not a free gain, and the dividend is taxed as income. A board can decide to pay nothing. ${U.usual_total>U.rows.filter(r=>r.k==='usual').length?`The last list keeps the ${U.rows.filter(r=>r.k==='usual').length} highest-yielding of ${U.usual_total} such stocks. `:''}It leaves out stocks trading under ₹1 crore a day. Special dividends of past years are not counted. Click a column title to sort. Checked twice a day, after 08:30 and 20:30 IST. Source: NSE calendars and announcements. Not advice made for you.</p>`}
function rsDiv(X){const Y=X.years,fy=y=>`FY${String(y).slice(2)}`,ok=X.rows.filter(r=>r.ok),near=X.rows.filter(r=>!r.ok),p2=x=>x==null?'–':x.toFixed(2)+'%',num=x=>'₹'+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(x);
  const q=r=>{const p=DPX&&DPX.px[r.s];return p&&p[2].slice(0,10)>=X.asof?{l:p[0],c:p[1]?(p[0]/p[1]-1)*100:null,w:p[2].slice(0,10)===new Date(Date.now()+198e5).toISOString().slice(0,10)?'today':'on '+rsD(p[2])}:{l:r.px,c:null}};
  const row=r=>{const k=q(r),t=[r.cr<1?'<span class="pill warn">thinly traded</span>':'',r.dem?'<span class="pill">split off a business</span>':''].join(' ');
    return `<tr><td class="l rsf"><b>${esc(r.n)}</b><small>${esc(r.s)} ${t}</small></td><td><b>${num(k.l)}</b>${k.c==null?'':`<small class="${tone(k.c)}">${rsP(k.c,2)} ${k.w}</small>`}</td><td><b>${p2(r.ttm/k.l*100)}</b><small>₹${r.ttm} a share</small></td>${r.y.map((v,i)=>`<td class="${i&&v<r.y[i-1]?'bad':''}">${p2(v)}<small>₹${r.dps[i]}</small></td>`).join('')}${dvMv(r)}<td class="${tone(r.c5)}">${rsP(r.c5)}</td><td class="${tone(r.r1)}">${rsP(r.r1)}</td><td>${r.streak>=10?'10+':r.streak} yrs${r.sp.length?`<small>+ special ${r.sp.map(s=>s[0]?fy(s[0]):'this year').join(', ')}</small>`:''}</td></tr>`};
  const tb=L=>`<div class="tw dv"><table><thead><tr><th class="l">Stock</th><th>Price</th><th>Yield now</th>${Y.map(y=>`<th>${fy(y)}</th>`).concat(DVH.map(h=>`<th>${h}</th>`)).join('')}<th>Price growth a year, 5 y</th><th>Price, 1 year</th><th>Paid without a gap</th></tr></thead><tbody>${L.map(row).join('')}</tbody></table></div>`;
  const N=dvAll?near:near.slice(0,10);
  return `<p class="note" style="margin:0 0 10px"><b>${ok.length}</b> of the ${NF.format(X.paid5)} companies that paid a dividend in each of the last 5 years pass every rule: the dividend was never cut, the yield rose <b>every year</b>, and the share price grew more than 5% a year. Prices: ${DPX&&DPX.live?rsAt(Object.values(DPX.px).map(p=>p[2]).sort().pop()):`close of ${rsD(X.asof)}`}.</p>
  ${ok.length?tb(ok):'<div class="card empty">No stock passes every rule today.</div>'}
  <h3 class="sub3">Missed by one year <span class="aside">same rules, but the yield slipped once (in red)</span></h3>${near.length?tb(N):'<div class="card empty">None today.</div>'}
  ${near.length>10?`<p style="margin:10px 0 0"><button class="btn rsbtn" id="dvall">${dvAll?'Show the top 10 only':`Show all ${near.length}`}</button></p>`:''}
  <p class="note">${DVN}</p><p class="note">FY26 means April 2025 to March 2026. Each year's yield is that year's dividends divided by the share price at the end of March. “Yield now” is the last 12 months of dividends at the price shown. Everything is adjusted for splits and bonuses. Special one-time dividends are not counted in any yield. A yield can also rise because the price fell, so look at both. Many of these yields are small: these are growing companies, not high-income ones. ${X.unread.length?`Not checked, because NSE's notice has no amount: ${X.unread.map(esc).join(', ')}. `:''}A rule applied to public data, not advice made for you. Source: NSE announcements and prices.</p>`}
function renderResearch(V){RS=V;const I=V.ipo,N=V.ncd,act=I.rows.filter(r=>r.st!=='closed'),wait=I.rows.filter(r=>r.st==='closed'),on=N.rows.filter(r=>r.st!=='closed'),off=N.rows.filter(r=>r.st==='closed');
  asofTxt=rsAt(V.updated);
  const g=(N.gsec||[]).find(x=>/2036/.test(x.maturity_year))||(N.gsec||[]).slice(-1)[0]||{},fd=N.fd||{};
  const nc=r=>`<article class="card pad rsc"><header><b>${esc(r.n)}</b><span class="pill accent">${r.st==='open'?'Open now':'Upcoming'}</span></header><div class="rsw">${r.st==='open'?`Closes ${rsD(r.close)}`:`Opens ${rsD(r.open)}`}</div>
   <div class="rsr"><div><span>Safety</span>${rsPill(r.r)}</div><div><span>Credit rating</span><b>${esc(r.rate.join(', ')||'none')}</b></div></div>
   <dl class="rsk"><div><dt>Yield a year</dt><dd>${esc((r.yld||'–').replace(' - ','–'))}%</dd></div><div><dt>Minimum</dt><dd>${rs(r.min)}</dd></div><div><dt>Issue size</dt><dd>₹${rsN(r.size,0)} Cr</dd></div><div><dt>Demand</dt><dd>${rsX(r.sub&&r.sub.Total)}</dd></div></dl>
   <p class="rsm"><b>Watch:</b> ${esc(r.risk)}</p><ul class="rsu">${r.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>
   <details data-rs="n-${esc(r.n)}" ${rsOpen.has('n-'+r.n)?'open':''}><summary>All ${r.series.length} options</summary><table class="dt"><thead><tr><th class="l">Period</th><th class="l">Pays</th><th>Rate</th><th>Yield</th></tr></thead><tbody>${r.series.map(s=>`<tr><td class="l">${esc(s.t)}</td><td class="l">${esc(s.p)}</td><td>${s.c?s.c+'%':'–'}</td><td>${s.y?s.y+'%':'–'}</td></tr>`).join('')}</tbody></table></details>
   <p class="rsn">${rsLink(r.url,'Issue page')}</p></article>`;
  $('#main').innerHTML=`${jumpBar([{id:'ipo',label:'IPOs',color:'var(--accent)',n:act.length},{id:'ncd',label:'NCDs',color:'var(--t-swing)',n:on.length},{id:'mf',label:'Mutual funds',color:'var(--t-both)',n:V.mf.cats.reduce((a,c)=>a+c.funds.length,0)},...(V.nfo?[{id:'nfo',label:'New funds',color:'var(--t-both)',n:V.nfo.rows.length}]:[]),...(V.div&&V.div.up?[{id:'up',label:'Upcoming dividends',color:'var(--good)',n:V.div.up.rows.length}]:[]),...(V.div?[{id:'div',label:'Dividend growers',color:'var(--good)',n:V.div.rows.filter(r=>r.ok).length}]:[]),{id:'how',label:'How ratings work',color:'var(--faint)',n:''}])}
  <section class="rs"><p class="rsi">Research ratings from public data, not advice made for you. Each rating shows its reasons and its main risk.</p>
  <div id="sec-ipo" class="anchor"></div><h2>Mainboard IPOs <span class="aside">${rsStamp(I.at,30)}${I.live&&I.live>I.at?` · demand ${rsAt(I.live)}`:''}</span></h2>
  ${act.length?`<div class="rsg">${act.map(rsIpoCard).join('')}</div>`:'<div class="card empty">No mainboard IPO is open or announced.</div>'}
  ${wait.length?`<h3 class="sub3">Closed, waiting to list <span class="aside">${wait.length}</span></h3><div class="rsg">${wait.map(rsIpoCard).join('')}</div>`:''}
  ${I.prem?`<p class="note"><b>Is the grey-market premium accurate?</b> On the last ${I.prem.n} listings we could check, it missed the real opening gain by ${rsN(I.prem.miss)} points on average, and by ${rsN(I.prem.worst)} at worst. It was too high ${I.prem.high} times and too low ${I.prem.low} times. Source: investorgain.com, last figure on listing morning.</p>`:''}
  <h3 class="sub3">What demand meant for the last ${I.ev.reduce((a,e)=>a+e.n,0)} IPOs <span class="aside">middle result of each group</span></h3>
  <div class="tw"><table><thead><tr><th class="l">Total demand at close</th><th class="l">Rating</th><th>IPOs</th><th>Opened higher</th><th>Gain at open</th><th>Return so far</th></tr></thead><tbody>${I.ev.map(e=>`<tr><td class="l">${esc(e.b)}</td><td class="l">${rsPill(e.r)}</td><td>${e.n}</td><td>${e.up} of ${e.n}</td><td class="${tone(e.open)}">${rsP(e.open)}</td><td class="${tone(e.now)}">${rsP(e.now)}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">The listing-day rating needs the final demand figure, so it says “Too early” until bidding closes. The business check has <b>not</b> predicted returns so far: ${I.lte.map(e=>`${e.r} ${rsP(e.now)} (${e.n})`).join(', ')}. Use it to spot weak points, not to expect a gain. Broker opinions are nearly always “Apply” and did not separate good listings from bad ones, so they do not count in the rating.</p>
${rsRec(I)}
  <div id="sec-ncd" class="anchor"></div><h2>NCDs <span class="aside">${rsStamp(N.at,30)}</span></h2>
  <div class="tiles">${tile('Government bond, 10 years',g.yield_pct?g.yield_pct.toFixed(2)+'%':'–','no default risk')}${tile('Bank deposit, over 1 year',fd.low?`${fd.low}–${fd.high}%`:'–','major banks, per RBI')}${tile('Open now',on.length,on.length?'details below':'nothing to apply for')}</div>
  ${on.length?`<div class="rsg" style="margin-top:12px">${on.map(nc).join('')}</div>`:''}
  <h3 class="sub3">Closed in the last 90 days</h3><div class="tw"><table><thead><tr><th class="l">Issuer</th><th class="l">Safety</th><th class="l">Credit rating</th><th>Yield a year</th><th>Closed</th><th class="l">Watch</th></tr></thead><tbody>${off.map(r=>`<tr><td class="l rsf"><b>${rsLink(r.url,esc(r.n))||esc(r.n)}</b></td><td class="l">${rsPill(r.r)}</td><td class="l rsf">${esc(r.rate.join(', '))}</td><td>${esc((r.yld||'–').replace(' - ','–'))}%</td><td>${rsD(r.close)}</td><td class="l rsf">${esc(r.risk)}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">A higher yield pays you for a higher chance of loss. Within 3 years, Crisil saw no AAA issuer default, 0.3% of AA, 0.7% of A, 2.5% of BBB and 10% of BB (2014 to 2024). Bad loans and capital strength of the issuer are not in our sources; read them in the prospectus.</p>
  <div id="sec-mf" class="anchor"></div><h2>Mutual funds <span class="aside">${rsStamp(V.mf.at,40)} · prices of ${rsD(V.mf.nav)}</span></h2><div id="rsmf">${rsMf()}</div>
  ${rsNfo(V.nfo)}
  ${V.div&&V.div.up?`<div id="sec-up" class="anchor"></div><h2>Upcoming dividends <span class="aside">${rsStamp(V.div.up.at,40)}</span></h2><div id="rsup"></div>`:''}
  ${V.div?`<div id="sec-div" class="anchor"></div><h2>Dividend growers <span class="aside">${rsStamp(V.div.at,40)}</span></h2><div id="rsdiv"></div>`:''}
  <div id="sec-how" class="anchor"></div><h2>How ratings work</h2><div class="card pad"><ul class="rsh">
   <li><b>IPO, listing day.</b> Final total demand: 50 times or more is Strong, 3 to 50 is Average, under 3 is Weak. These limits come from the recent IPOs in the table above and are measured again on every update.</li>
   <li><b>IPO, business check.</b> Up to 9 checks on sales, profit, returns, debt, cash, price and where the money goes. Three quarters passed is Strong, under 45% is Weak. A company with a loss year or no yearly cash coming in is never Strong.</li>
   <li><b>NCD, safety.</b> The lowest credit rating decides: AAA and AA are Strong, A is Average, BBB or lower is Weak. No security or falling profit lowers it one step. A high yield never raises it.</li>
   <li><b>Mutual funds.</b> Ranked only against the same category: 35% how often it beat the index over 3-year periods, 25% the 5-year return, 15% the 3-year return, 25% how it held up in falls. The top quarter is Strong. Good past returns often do not repeat, so treat this as a shortlist.</li>
   <li><b>Updates.</b> IPO and NCD demand every 30 minutes on weekdays from 10:00 to 19:30 IST, all IPO and NCD details twice a day, fund prices and new funds every morning, fund details monthly. Dividend lists twice a day, their prices every 5 minutes in market hours.</li></ul>
   <p class="note">Sources: NSE, AMFI, RBI, Chittorgarh and company prospectuses.</p></div></section>`;
  const wire=()=>{$('#rsc').onchange=e=>{rsCat=e.target.value;rsAll=false;store.set('edge_rs_cat',rsCat);$('#rsmf').innerHTML=rsMf();wire()};const b=$('#rsall');if(b)b.onclick=()=>{rsAll=!rsAll;$('#rsmf').innerHTML=rsMf();wire()}};wire();
  rsLines($('#main'));dvDraw();if(V.div&&pass)loadDivPx();
  $('#main').querySelectorAll('[data-rs]').forEach(d=>d.addEventListener('toggle',()=>d.open?rsOpen.add(d.dataset.rs):rsOpen.delete(d.dataset.rs)));
}
return {boot};
})();

/* 9 Dec 2026 (user): every wide table gets a scroll bar + left/right buttons on TOP (sticky), so it can be scrolled sideways without going to the bottom */
(function(){
  function sync(){document.querySelectorAll('.tw').forEach(tw=>{
    let bar=tw.previousElementSibling;const need=tw.scrollWidth>tw.clientWidth+2;
    if(!(bar&&bar.classList.contains('topscroll'))){
      if(!need)return;
      bar=document.createElement('div');bar.className='topscroll';
      bar.innerHTML='<button type="button" aria-label="scroll left">&#9664;</button><div class="ts"><div></div></div><button type="button" aria-label="scroll right">&#9654;</button>';
      tw.parentNode.insertBefore(bar,tw);
      const ts=bar.querySelector('.ts'),[bl,br]=bar.querySelectorAll('button');
      ts.addEventListener('scroll',()=>{if(tw.scrollLeft!==ts.scrollLeft)tw.scrollLeft=ts.scrollLeft});
      tw.addEventListener('scroll',()=>{if(ts.scrollLeft!==tw.scrollLeft)ts.scrollLeft=tw.scrollLeft});
      bl.addEventListener('click',()=>tw.scrollBy({left:-tw.clientWidth*0.7,behavior:'smooth'}));
      br.addEventListener('click',()=>tw.scrollBy({left:tw.clientWidth*0.7,behavior:'smooth'}));
    }
    bar.hidden=!need;bar.querySelector('.ts>div').style.width=tw.scrollWidth+'px';
  })}
  let q=0;const run=()=>{cancelAnimationFrame(q);q=requestAnimationFrame(sync)};
  new MutationObserver(run).observe(document.body,{childList:true,subtree:true});
  addEventListener('resize',run);addEventListener('load',run);
})();

/* 15 Dec 2026 (user): keep the sticky bars below the pinned index strip (desktop) */
setInterval(()=>{const e=document.getElementById('idxs'),r=document.documentElement;const h=(e&&innerWidth>640)?e.offsetHeight+10:0;if(r.style.getPropertyValue('--ih')!==h+'px')r.style.setProperty('--ih',h+'px')},700);
