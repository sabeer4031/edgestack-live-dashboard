/* EdgeStack Intraday Trading page (15 Dec 2026). PRIVATE real money. Standalone; same look, same encryption box as the other pages, own passphrase key. */
(()=>{
const REPO='sabeer4031/edgestack-live-dashboard',FILE='intraday.enc.json';
const LOCAL=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);   // local preview reads ./intraday.enc.json, never GitHub
const $=(s,r=document)=>r.querySelector(s);
const NF=new Intl.NumberFormat('en-IN'),NF2=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=(x,sign)=>{if(x==null||isNaN(x))return '–';const a=Math.abs(x),z=a>=0.005;return (x<0&&z?'−':(sign&&z?'+':''))+'₹'+NF2.format(a)};
const rs2=x=>x==null||isNaN(x)?'–':'₹'+NF2.format(x);
const pc=(x,sign=true,d=1)=>x==null||isNaN(x)?'–':(x<0?'−':(sign&&x>0?'+':''))+Math.abs(x).toFixed(d)+'%';
const tone=x=>x>0?'good':x<0?'bad':'';
const qn=x=>x==null?'–':NF.format(x);
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fd=s=>{if(!s)return '–';const [y,m,d]=String(s).slice(0,10).split('-');return `${+d} ${MON[+m-1]} ${y}`};
const fm=s=>{const [y,m]=s.split('-');return `${MON[+m-1]} ${y}`};
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
let pass=store.get('edgestack_intraday_pass'),P=null,lastOk=null;

/* ---------- shell (same markup as app.js) ---------- */
const ICON={sun:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  refresh:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  logo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-9"/></svg>'};
function shell(){
  document.body.innerHTML=`<header class="top"><div class="top-in"><a class="brand" href="index.html"><span class="logo">${ICON.logo}</span>EdgeStack <span class="muted" style="font-weight:500">intraday trading</span></a>
  <nav class="nav" aria-label="Pages">${[['index.html','Today'],['overall.html','Overall'],['trades.html','Trades'],['strategies.html','Strategies'],['investments.html','Investments'],['research.html','Research'],['intraday.html','Intraday'],['combined.html','Combined']].map(n=>`<a href="${n[0]}" class="${n[1]==='Intraday'?'on':''}">${n[1]}</a>`).join('')}</nav>
  <div class="top-r"><span class="chip" id="status"><i class="dot" id="dot"></i><span id="stxt">connecting…</span></span>
  <button class="ibtn" id="rf" title="Refresh now" aria-label="Refresh now">${ICON.refresh}</button><button class="ibtn" id="th" title="Light / dark" aria-label="Toggle theme">${ICON.sun}</button></div></div></header>
  <main id="main"></main>`;
  $('#rf').onclick=()=>load(true);
  $('#th').onclick=()=>{const cur=document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');const nx=cur==='dark'?'light':'dark';document.documentElement.dataset.theme=nx;store.set('edge_theme',nx)};
  const t=store.get('edge_theme');if(t)document.documentElement.dataset.theme=t;
  const hh=()=>{const h=$('.top');if(h)document.documentElement.style.setProperty('--hh',h.offsetHeight+'px')};hh();addEventListener('resize',hh);setTimeout(hh,400);
}
function setStatus(txt,cls){const d=$('#dot');if(!d)return;d.className='dot '+(cls||'');$('#stxt').textContent=txt}

/* ---------- data (same box as push_live.py: AES-256-GCM, PBKDF2-SHA256) ---------- */
async function decrypt(box,pw){
  const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(box.salt),iterations:box.iter,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(box.iv)},key,b64(box.ct))));
}
function gate(msg){
  $('#main').innerHTML=`<div class="gate"><div class="logo" style="margin:0 auto 12px;width:40px;height:40px;border-radius:12px">${ICON.logo}</div><h1 style="font-size:22px">Private dashboard</h1>
  <p class="muted">Enter the passphrase once per device. The data is encrypted; it is decrypted only in this browser.</p>
  <form id="gf"><input id="pw" type="password" autocomplete="current-password" placeholder="Passphrase" aria-label="Passphrase" autofocus><button type="submit">Open</button></form><div class="err">${esc(msg||'')}</div></div>`;
  setStatus('locked','');$('#gf').onsubmit=e=>{e.preventDefault();pass=$('#pw').value;load(true)};
}
async function dataUrl(force){
  if(LOCAL)return `${FILE}?t=${Date.now()}`;
  const plain=`https://raw.githubusercontent.com/${REPO}/data/${FILE}?t=${Math.floor(Date.now()/(force?1000:30000))}`;
  if(!force)return plain;
  try{const r=await fetch(`https://api.github.com/repos/${REPO}/commits/data`,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(r.ok){const j=await r.json();if(j&&j.sha)return `https://raw.githubusercontent.com/${REPO}/${j.sha}/${FILE}`}}catch(e){}
  return plain;
}
async function load(force){
  let box;
  try{const r=await fetch(await dataUrl(force),{cache:'no-store'});if(!r.ok)throw new Error('data not found yet ('+r.status+')');box=await r.json()}
  catch(e){if(!lastOk)$('#main').innerHTML=`<div class="empty">Waiting for data: ${esc(e.message)}</div>`;setStatus('offline','stale');return}
  if(!pass){gate();return}
  let d;try{d=await decrypt(box,pass);store.set('edgestack_intraday_pass',pass)}catch(e){pass=null;store.del('edgestack_intraday_pass');gate('Wrong passphrase.');return}
  P=d;lastOk=Date.now();if(!force&&/^lg[mft]$/.test((document.activeElement||{}).id||''))return;setStatus('Updated '+fdt(P.built),P.issues&&P.issues.length?'stale':'live');draw();
}
const inMarket=()=>{const n=new Date(Date.now()+330*60000),w=n.getUTCDay(),m=n.getUTCHours()*60+n.getUTCMinutes();return w>0&&w<6&&m>=555&&m<=1435};

/* ---------- Intraday Trading page (15 Dec 2026, user). PRIVATE real money: Rs 6,00,000 = Srinivasan 3,00,000 + Sabeer 3,00,000, ledger from 16 Dec 2026.
   Every number comes ready-made from intraday.enc.json (built by _edgestack_live/scripts/intraday_ledger.py); this file only formats, filters and sorts. */
const fdt=s=>{if(!s)return '–';const [d,t]=String(s).split(/[T ]/);return fd(d).replace(/ \d{4}$/,'')+' '+(t||'').slice(0,5)};
const tile=(k,v,s,cls)=>`<div class="tile"><div class="k">${k}</div><div class="v ${cls||''}">${v}</div><div class="s">${s||''}</div></div>`;
const sec=(id,title,aside,body)=>`<section id="${id}"><h2>${title}${aside?` <span class="aside">${aside}</span>`:''}</h2>${body}</section>`;
const HEAD={brokerage:'Brokerage',stt:'STT (securities transaction tax)',exchange:'Exchange transaction charges',sebi:'SEBI turnover fee',clearing:'Clearing charges',gst:'GST (18 % on brokerage + exchange + SEBI + clearing)',stamp:'Stamp duty'};
let strat='ALL',openT=new Set(),tS={k:'date',d:-1};
const badge=s=>`<span class="pill" style="--tc:${s==='note'?'var(--good)':'var(--warn)'}">${s==='note'?'contract note':s==='partly note'?'part note':'estimate'}</span>`;

function chart(D,cap){
  if(D.length<2)return '<div class="empty sm">The balance chart appears after the second trading day.</div>';
  const W=1000,H=200,pl=8,pr=8,pt=14,pb=24,v=D.map(d=>d.balance).concat([cap]),lo=Math.min(...v)*0.998,hi=Math.max(...v)*1.002,r=(hi-lo)||1;
  const X=i=>pl+i*(W-pl-pr)/(D.length-1),Y=x=>pt+(1-(x-lo)/r)*(H-pt-pb);
  const p=D.map((d,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(d.balance).toFixed(1)}`).join(' ');
  return `<div class="card chart pad"><div class="legend" style="margin-bottom:6px"><span><i style="background:var(--accent)"></i>Account balance after charges</span><span><i style="background:var(--faint)"></i>Starting capital</span></div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance by day"><line x1="${pl}" x2="${W-pr}" y1="${Y(cap)}" y2="${Y(cap)}" stroke="var(--faint)" stroke-dasharray="3 4"/>
  <path d="${p}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>
  ${D.map((d,i)=>`<circle cx="${X(i)}" cy="${Y(d.balance)}" r="4" fill="var(--accent)"><title>${fd(d.date)}: net ${rs(d.net,1)} · balance ${rs(d.balance)}</title></circle>`).join('')}
  <text x="${pl}" y="${H-6}" font-size="12" fill="var(--faint)">${fd(D[0].date)}</text><text x="${W-pr}" y="${H-6}" font-size="12" fill="var(--faint)" text-anchor="end">${fd(D[D.length-1].date)}</text></svg></div>`;
}
function partnerBlock(){
  return `<div class="tw"><table><thead><tr><th class="l">Partner</th><th>Capital put in</th><th>Fee</th><th>Share</th><th>Net P&amp;L after charges</th><th>Balance</th></tr></thead><tbody>
  ${P.partners.map(p=>`<tr><td class="l"><b>${esc(p.name)}</b></td><td>${rs(p.capital)}</td><td>${p.fee?`-${rs(p.fee,1)}`:'-'}</td><td>${(p.share*100).toFixed(0)} %</td><td class="${tone(p.net)}">${rs(p.net,1)}</td><td><b>${rs(p.balance)}</b></td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Total</td><td>${rs(P.head.capital)}</td><td>${P.head.fees?`-${rs(P.head.fees,1)}`:'-'}</td><td>100 %</td><td class="${tone(P.head.net)}">${rs(P.head.net,1)}</td><td>${rs(P.head.balance)}</td></tr></tfoot></table></div>
  <p class="note">Every day's profit or loss, after all charges, is split equally. Each partner's day-by-day ledger is in the table below.</p>`;
}
function dayBlock(){
  const D=P.days.slice().reverse();
  if(!D.length)return '<div class="empty">No live trade has closed yet. The ledger starts with the first trade on or after 16 Dec 2026.</div>';
  const per=P.partners.map(p=>p.name);
  return chart(P.days,P.head.capital)+`<div class="tw" style="margin-top:12px"><table><thead><tr><th class="l">Date</th><th>Trades</th><th>Gross P&amp;L</th><th>Charges</th><th>Net P&amp;L</th>${per.map(n=>`<th>${esc(n)} balance</th>`).join('')}<th>Account balance</th><th class="l">Charges source</th></tr></thead><tbody>
  ${D.map(d=>{const i=P.days.indexOf(d);return `<tr><td class="l">${fd(d.date)}</td><td>${d.closed}${d.open?` <small>(+${d.open} open)</small>`:''}</td><td class="${tone(d.gross)}">${rs(d.gross,1)}</td><td>${rs(d.charges)}</td><td class="${tone(d.net)}"><b>${rs(d.net,1)}</b></td>${P.partners.map(p=>`<td>${rs(p.days[i].balance)}</td>`).join('')}<td>${rs(d.balance)}</td><td class="l">${badge(d.charges_src)}${d.note_no?` <small>note ${esc(d.note_no)}</small>`:''}</td></tr>`}).join('')}</tbody></table></div>`;
}
function tradeBlock(){
  let T=P.trades.filter(t=>strat==='ALL'||t.strategy===strat);
  const val=(t,k)=>k==='date'?t.date+t.entry_time:t[k];
  T=T.slice().sort((a,b)=>{const x=val(a,tS.k),y=val(b,tS.k);if(x==null)return 1;if(y==null)return -1;return (x<y?-1:x>y?1:0)*tS.d});
  const col=[['date','Date','l'],['strategy','Strategy','l'],['symbol','Contract','l'],['qty','Qty'],['entry_price','Bought at'],['exit_price','Sold at'],['reason','Exit','l'],['gross','Gross'],['charges_total','Charges'],['net','Net']];
  const th=col.map(c=>`<th class="sortable ${c[2]||''}" data-k="${c[0]}">${c[1]}${tS.k===c[0]?(tS.d<0?' ▾':' ▴'):''}</th>`).join('');
  const rows=T.map(t=>`<tr class="xrow" data-id="${esc(t.id)}"><td class="l">${fd(t.date)}</td><td class="l">${esc((t.strategy||'').replace(/_/g,' '))}</td><td class="l">${esc((t.symbol||'').replace(/^\w+:/,''))}</td><td>${qn(t.qty)}</td>
   <td>${rs2(t.entry_price)}<br><small>${esc(t.entry_time)}</small></td><td>${t.exit_price!=null?rs2(t.exit_price):'open'}<br><small>${esc(t.exit_time||'')}</small></td><td class="l">${esc(t.reason||'')}</td>
   <td class="${tone(t.gross)}">${rs(t.gross,1)}</td><td>${rs2(t.charges_total)}<br>${badge(t.charges_src)}</td><td class="${tone(t.net)}"><b>${rs(t.net,1)}</b></td></tr>
   ${openT.has(t.id)?`<tr class="sub"><td colspan="10" class="l"><small>${Object.entries(t.charges).map(([k,v])=>`${HEAD[k]||k}: ${rs2(v)}`).join(' · ')}</small></td></tr>`:''}`).join('');
  const S=[['ALL','All strategies']].concat(P.strategies.map(s=>[s.name,s.name.replace(/_/g,' ')]));
  return `<div class="seg" id="stabs" style="margin-bottom:10px">${S.map(s=>`<button data-v="${esc(s[0])}" class="${s[0]===strat?'on':''}">${esc(s[1])}</button>`).join('')}</div>
  ${P.strategies.length?`<div class="tw" style="margin-bottom:12px"><table><thead><tr><th class="l">Strategy</th><th>Trades</th><th>Wins</th><th>Gross</th><th>Charges</th><th>Net</th></tr></thead><tbody>${P.strategies.map(s=>`<tr><td class="l">${esc(s.name.replace(/_/g,' '))}</td><td>${s.trades}</td><td>${s.wins}</td><td class="${tone(s.gross)}">${rs(s.gross,1)}</td><td>${rs(s.charges)}</td><td class="${tone(s.net)}"><b>${rs(s.net,1)}</b></td></tr>`).join('')}</tbody></table></div>`:''}
  <div class="tw"><table><thead><tr>${th}</tr></thead><tbody>${rows||'<tr><td colspan="10" class="l">No trades yet.</td></tr>'}</tbody></table></div><p class="note">Tap a row to see that trade's charges head by head.</p>`;
}
function chargeBlock(){
  const H=P.charge_heads,tot=Object.values(H).reduce((a,b)=>a+b,0);
  return `<div class="tw"><table><thead><tr><th class="l">Charge</th><th>Amount</th></tr></thead><tbody>${Object.keys(HEAD).filter(k=>H[k]!=null).map(k=>`<tr><td class="l">${HEAD[k]}</td><td>${rs2(H[k])}</td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Total charged to the strategy trades</td><td>${rs2(tot)}</td></tr></tfoot></table></div>`;
}
function notesBlock(){
  return `<ul class="note" style="padding-left:18px"><li>Capital ${rs(P.head.capital)}: ${P.partners.map(p=>`${esc(p.name)} ${rs(p.capital)}`).join(', ')}. Profit and loss are split ${P.partners.map(p=>(p.share*100).toFixed(0)).join(' / ')} after charges. The ledger starts on ${fd(P.head.start)}; trades before that date are not counted.</li>
  ${(P.fees||[]).map(f=>`<li>${fd(f.date)}: ${esc(f.what)}, ${rs(f.amount)} deducted from capital and shared equally; it is not counted in trading profit.</li>`).join('')}
  <li>Source of the trades: every real order the live engines placed (the file of live orders). Fills are the real Fyers fill prices, not the paper prices.</li>
  <li>Charges: after the day's Fyers contract note is read from the email, every charge on it is shared over the strategy trades (brokerage per order, STT on the sell value, exchange / SEBI / clearing on turnover, GST on those, stamp duty on the buy value). A day without its note yet shows an <b>estimate</b> and is corrected automatically when the note arrives.</li>
  <li>Open positions show a live price and an estimated open P&amp;L; it only counts in the totals once the position closes.</li>
  ${(P.issues||[]).map(x=>`<li class="bad">${esc(x)}</li>`).join('')}</ul>`;
}

/* ---------- richer analytics (15 Dec 2026, user: "improve the page, it looks very simple"); all computed here from the closed trades and days in the payload ---------- */
const sum=a=>a.reduce((x,y)=>x+y,0);
const hm=s=>{const [h,m,x]=String(s||'0:0:0').split(':').map(Number);return h*3600+m*60+(x||0)};
function stats(){
  const C=P.trades.filter(t=>t.status==='CLOSED'&&t.net!=null),W=C.filter(t=>t.net>0),Ls=C.filter(t=>t.net<=0);
  const gw=sum(W.map(t=>t.net)),gl=-sum(Ls.map(t=>t.net)),D=P.days;
  let pk=P.head.capital,mdd=0,ddNow=0;D.forEach(d=>{pk=Math.max(pk,d.balance);const dd=d.balance-pk;mdd=Math.min(mdd,dd);ddNow=dd});
  const best=C.slice().sort((a,b)=>b.net-a.net)[0],worst=C.slice().sort((a,b)=>a.net-b.net)[0];
  const dn=D.map(d=>d.net),bd=D.slice().sort((a,b)=>b.net-a.net)[0],wd=D.slice().sort((a,b)=>a.net-b.net)[0];
  let streak=0,mxW=0,mxL=0,cw=0,cl=0;C.forEach(t=>{if(t.net>0){cw++;cl=0}else{cl++;cw=0}mxW=Math.max(mxW,cw);mxL=Math.max(mxL,cl)});
  const hold=C.map(t=>hm(t.exit_time)-hm(t.entry_time)).filter(x=>x>=0);
  return {n:C.length,wins:W.length,wr:C.length?W.length/C.length*100:null,pf:gl>0?gw/gl:(gw>0?Infinity:null),avgW:W.length?gw/W.length:null,avgL:Ls.length?-gl/Ls.length:null,
   exp:C.length?sum(C.map(t=>t.net))/C.length:null,best,worst,bd,wd,mdd,ddNow,mxW,mxL,hold:hold.length?sum(hold)/hold.length/60:null,
   chPct:P.head.gross>0?P.head.charges/P.head.gross*100:null,posDays:dn.filter(x=>x>0).length,negDays:dn.filter(x=>x<0).length,
   deployed:C.length?Math.max(...Object.values(C.reduce((m,t)=>{m[t.date]=Math.max(m[t.date]||0,t.entry_price*t.qty);return m},{}))):null};
}
const kv=(k,v,s,c)=>`<div class="tile"><div class="k">${k}</div><div class="v ${c||''}" style="font-size:20px">${v}</div><div class="s">${s||''}</div></div>`;
function statBlock(){
  const S=stats();if(!S.n)return '<div class="empty sm">The performance figures appear after the first closed trade.</div>';
  const f=x=>x==null?'–':x===Infinity?'∞':x.toFixed(2);
  return `<div class="tiles">${kv('Win rate',S.wr==null?'–':S.wr.toFixed(0)+' %',`${S.wins} of ${S.n} trades`)}${kv('Profit factor',f(S.pf),'money won ÷ money lost, after charges',S.pf>=1?'good':'bad')}
  ${kv('Average winner',rs(S.avgW,1),'after charges','good')}${kv('Average loser',rs(S.avgL,1),'after charges','bad')}${kv('Expectancy',rs(S.exp,1),'average result per trade',tone(S.exp))}
  ${kv('Best trade',rs(S.best.net,1),esc((S.best.symbol||'').replace(/^\w+:/,''))+' · '+fd(S.best.date),'good')}${kv('Worst trade',rs(S.worst.net,1),esc((S.worst.symbol||'').replace(/^\w+:/,''))+' · '+fd(S.worst.date),'bad')}
  ${kv('Best day',S.bd?rs(S.bd.net,1):'–',S.bd?fd(S.bd.date):'',S.bd&&S.bd.net>0?'good':'')}${kv('Worst day',S.wd?rs(S.wd.net,1):'–',S.wd?fd(S.wd.date):'',S.wd&&S.wd.net<0?'bad':'')}
  ${kv('Biggest fall',rs(S.mdd,1),`from a peak balance · now ${rs(S.ddNow,1)} below it`,S.mdd<0?'bad':'')}${kv('Winning / losing days',`${S.posDays} / ${S.negDays}`,'days closed in profit / loss')}
  ${kv('Longest run',`${S.mxW} wins · ${S.mxL} losses`,'in a row')}${kv('Average time in trade',S.hold==null?'–':S.hold<60?S.hold.toFixed(0)+' min':(S.hold/60).toFixed(1)+' h','entry to exit')}
  ${kv('Charges vs gross',S.chPct==null?'–':S.chPct.toFixed(1)+' %','of the gross profit goes in charges')}${kv('Biggest premium out at once',S.deployed==null?'–':rs(S.deployed),`${(S.deployed/P.head.capital*100).toFixed(1)} % of the capital`)}</div>`;
}
function calBlock(){
  if(!P.days.length)return '';
  const m=new Map(P.days.map(d=>[d.date,d])),first=new Date(P.days[0].date+'T00:00:00Z'),last=new Date(P.days[P.days.length-1].date+'T00:00:00Z');
  const mx=Math.max(1,...P.days.map(d=>Math.abs(d.net))),cells=[];
  const st=new Date(first);st.setUTCDate(st.getUTCDate()-((st.getUTCDay()+6)%7));
  for(let d=new Date(st);d<=last;d.setUTCDate(d.getUTCDate()+1)){const k=d.toISOString().slice(0,10),x=m.get(k),wk=d.getUTCDay()%6===0;
    if(wk)continue;
    const a=x?Math.min(1,.25+Math.abs(x.net)/mx*.75):0,bg=x?(x.net>=0?`rgba(34,160,90,${a})`:`rgba(220,70,60,${a})`):'var(--surface)';
    cells.push(`<div ${x?`data-day="${k}" role="button" tabindex="0" `:''}title="${fd(k)}${x?': '+rs(x.net,1)+' · '+x.closed+' trades. Show in the ledger':''}" style="${x?'cursor:pointer;':''}aspect-ratio:1.5;border:1px solid var(--line);border-radius:6px;background:${bg};display:flex;flex-direction:column;justify-content:center;align-items:center;font-size:11px;min-width:0"><span class="muted" style="font-size:10px">${d.getUTCDate()} ${MON[d.getUTCMonth()]}</span>${x?`<b style="font-size:12px">${rs(x.net,1)}</b>`:''}</div>`)}
  return `<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px"><div class="muted" style="grid-column:1/-1;display:grid;grid-template-columns:repeat(5,1fr);font-size:11px;text-align:center"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span></div>${cells.join('')}</div>`;
}
function bars(rows,fmt){ /* rows: [label, value] ; centred horizontal bars */
  if(!rows.length)return '';const mx=Math.max(1,...rows.map(r=>Math.abs(r[1])));
  return `<div style="display:grid;gap:6px">${rows.map(r=>`<div style="display:grid;grid-template-columns:minmax(80px,150px) 1fr 90px;gap:8px;align-items:center;font-size:13px"><span class="muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r[0])}</span>
   <div style="position:relative;height:14px;background:var(--surface);border-radius:4px"><div style="position:absolute;top:0;bottom:0;${r[1]>=0?'left:50%':'right:50%'};width:${Math.abs(r[1])/mx*50}%;background:${r[1]>=0?'var(--good)':'var(--bad)'};border-radius:4px"></div><div style="position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--faint)"></div></div>
   <b class="${tone(r[1])}" style="text-align:right">${fmt?fmt(r[1]):rs(r[1],1)}</b></div>`).join('')}</div>`;
}
function patternBlock(){
  const C=P.trades.filter(t=>t.status==='CLOSED'&&t.net!=null);if(!C.length)return '';
  const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],byW={},byH={},byR={},byI={};
  C.forEach(t=>{const w=WD[new Date(t.date+'T00:00:00Z').getUTCDay()],h=String(t.entry_time).slice(0,2)+':00',r=t.reason||'?',i=t.instrument||'?';
    byW[w]=(byW[w]||0)+t.net;byH[h]=(byH[h]||0)+t.net;byR[r]=(byR[r]||0)+t.net;byI[i]=(byI[i]||0)+t.net});
  const ent=o=>Object.entries(o).sort((a,b)=>a[0]<b[0]?-1:1);
  const box=(t,b)=>`<div class="card pad"><h3 style="margin:0 0 8px;font-size:14px">${t}</h3>${b}</div>`;
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">${box('Net P&amp;L by weekday',bars(['Mon','Tue','Wed','Thu','Fri'].filter(w=>byW[w]!=null).map(w=>[w,byW[w]])))}
  ${box('Net P&amp;L by entry hour (IST)',bars(ent(byH)))}${box('Net P&amp;L by exit reason',bars(ent(byR).sort((a,b)=>b[1]-a[1])))}${box('Net P&amp;L by index',bars(ent(byI)))}</div>`;
}
function partnerChart(){
  if(P.days.length<2)return '';
  const W=1000,H=180,pl=8,pr=8,pt=14,pb=24,D=P.days,v=D.map(d=>d.cum_net).concat([0]),lo=Math.min(...v),hi=Math.max(...v),r=(hi-lo)||1,X=i=>pl+i*(W-pl-pr)/(D.length-1),Y=x=>pt+(1-(x-lo)/r)*(H-pt-pb);
  const bw=(W-pl-pr)/D.length*.6;
  return `<div class="card chart pad" style="margin-top:12px"><div class="legend" style="margin-bottom:6px"><span><i style="background:var(--accent)"></i>Cumulative net P&amp;L (account)</span><span><i style="background:var(--good)"></i>Day profit</span><span><i style="background:var(--bad)"></i>Day loss</span></div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily and cumulative net P&L"><line x1="${pl}" x2="${W-pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--faint)"/>
  ${D.map((d,i)=>{const y0=Y(0),y1=Y(Math.min(0,d.net)),h=Math.abs(Y(d.net)-y0);return `<rect x="${X(i)-bw/2}" y="${d.net>=0?Y(d.net):y0}" width="${bw}" height="${Math.max(1,h)}" fill="${d.net>=0?'var(--good)':'var(--bad)'}" opacity=".45"><title>${fd(d.date)}: ${rs(d.net,1)}</title></rect>`}).join('')}
  <path d="${D.map((d,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(d.cum_net).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.4"/></svg></div>`;
}
function openBlock(){
  const O=P.trades.filter(t=>t.status!=='CLOSED');
  if(!O.length)return '<div class="empty sm">No open position right now.</div>';
  const k=P.head.unreal_known,K=O.filter(t=>t.mark!=null),un=sum(K.map(t=>t.unreal_net)),ug=sum(K.map(t=>t.unreal_gross)),mi=O.length-K.length,mt=mi?`${mi} position${mi>1?'s':''} without a price not included`:'';   // 1 Jan 2027 (user): total of the open trades
  return `${K.length?`<div class="tiles" style="margin-bottom:10px">${tile('Total open P&amp;L',`<span class="${tone(un)}">${rs(un,1)}</span>`,mt||`${O.length} open position${O.length>1?'s':''}, after estimated charges`)}${tile('Before charges',`<span class="${tone(ug)}">${rs(ug,1)}</span>`,`estimated charges ${rs(ug-un)}`)}</div>`:''}<div class="tw"><table><thead><tr><th class="l">Contract</th><th class="l">Strategy</th><th>Qty</th><th>Entry price</th><th>Price now</th><th>Open P&amp;L</th><th>Premium</th><th class="l">Since</th></tr></thead><tbody>${O.map(t=>`<tr><td class="l">${esc((t.symbol||'').replace(/^\w+:/,''))}</td><td class="l">${esc((t.strategy||'').replace(/_/g,' '))}</td><td>${qn(t.qty)}</td><td>${rs2(t.entry_price)}<br><small>${t.short?'sold':'bought'}</small></td><td>${t.mark!=null?`${rs2(t.mark)}<br><small>${t.mark_at?`last, ${esc(t.mark_at)} IST`:`${t.mark_age}s old`}</small>`:'<small>no price</small>'}</td><td class="${t.mark!=null?tone(t.unreal_net):''}">${t.mark!=null?`<b>${rs(t.unreal_net,0)}</b><br><small>gross ${rs(t.unreal_gross,0)}</small>`:'-'}</td><td>${rs(t.entry_price*t.qty)}<br><small>${t.short?'received':'paid'}</small></td><td class="l">${fd(t.date)} ${esc(t.entry_time)}</td></tr>`).join('')}</tbody>${K.length?`<tfoot><tr class="tot"><td class="l" colspan="5">Total${mt?` <small>(${mt})</small>`:''}</td><td class="${tone(un)}"><b>${rs(un,1)}</b><br><small>gross ${rs(ug,1)}</small></td><td></td><td></td></tr></tfoot>`:''}</table></div>${k?`<p class="sub">Open P&amp;L is after estimated charges including the exit; it moves until the position closes. Prices refresh about every minute in market hours.</p>`:''}`;
}
/* 30 Dec 2026 (user): funds used and not used */
function fundTiles(){const f=P.head.funds;if(!f)return '';const b=P.head.balance,sh=x=>b?` · ${(x/b*100).toFixed(1)} % of the balance`:'';
  if(f.used==null)return tile('Fyers margin utilised','–','not read yet; try again in a few minutes');
  const w=[f.margin?`as shown by Fyers, ${fd(f.at.slice(0,10))} ${f.at.slice(11)} IST`:'',f.premium?`premium paid ${rs(f.premium)}`:''].filter(Boolean).join(' + ')||'no open position';
  return tile(f.margin?'Fyers margin utilised':'Funds used',rs(f.used),w+(f.used?sh(f.used):''))+tile('Funds not used',rs(f.unused),'account balance − margin utilised'+sh(f.unused))}
function monthBlock(){
  const M={};P.days.forEach(d=>{const k=d.date.slice(0,7);const m=M[k]||(M[k]={d:0,t:0,g:0,c:0,n:0});m.d++;m.t+=d.closed;m.g+=d.gross;m.c+=d.charges;m.n+=d.net});
  const R=Object.entries(M);if(!R.length)return '';
  return `<div class="tw"><table><thead><tr><th class="l">Month</th><th>Days</th><th>Trades</th><th>Gross</th><th>Charges</th><th>Net</th>${P.partners.map(p=>`<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${R.map(([k,m])=>`<tr><td class="l">${fm(k)}</td><td>${m.d}</td><td>${m.t}</td><td class="${tone(m.g)}">${rs(m.g,1)}</td><td>${rs(m.c)}</td><td class="${tone(m.n)}"><b>${rs(m.n,1)}</b></td>${P.partners.map(p=>`<td class="${tone(m.n)}">${rs(m.n*p.share,1)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* 21 Dec 2026 (user): live index strip at the top, same as the Investments page (levels ride in the page data, refreshed with each ledger run) */
function idxStrip(){const I=(P&&P.indices)||[];if(!I.length)return '';const at=P.indices_asof?String(P.indices_asof).split('T')[1].slice(0,5):'';
  return `<div class="idx" role="list" aria-label="Market indices">${I.map(x=>`<div class="ix" role="listitem"><span class="ixn">${esc(x.name)}</span><b class="num">${NF2.format(x.ltp)}</b><span class="num ${tone(x.chg)}">${x.chg>0?'▲':x.chg<0?'▼':''} ${NF2.format(Math.abs(x.chg))} (${x.chg_pct>0?'+':''}${x.chg_pct.toFixed(2)}%)</span></div>`).join('')}<span class="ixt faint">${at?`as of ${at} IST`:''}${inMarket()?'':' · market closed'}</span></div>`}
/* ---------- ledger (23 Dec 2026, user): every rupee in and out since the start, one line each with a running balance; built from the same payload, so it grows by itself ---------- */
const SN={BANKNIFTY_ORB_OPTIONS:'Opening range breakout (options)',COMMODITY_PREMIUM:'Commodity Premium channel call',S7272_NIFTY_STRANGLE:'NIFTY wide-day strangle',OPEN_HIGH_OIPULSE:'Open = high, OI Pulse'};
const WH={EOD:'Closed at the end of the day',SL:'Closed at the stop-loss',TARGET:'Closed at the target'};
let lgM='ALL',lgF='',lgT='';   // lgM: ALL | yyyy-mm | DAY (one date) | RANGE (between two dates); lgF, lgT = first and last date
const lgLast=()=>String(P.built).slice(0,10);
function contract(s){const x=String(s||'').replace(/^\w+:/,'');let m=x.match(/^([A-Z]+?)(\d\d)(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d+(?:\.\d+)?)(CE|PE)$/);
  if(m)return `${m[1]} ${NF.format(+m[4])} ${m[5]}, ${m[3][0]+m[3].slice(1).toLowerCase()} 20${m[2]} expiry`;
  m=x.match(/^([A-Z]+?)(\d\d)([1-9OND])(\d\d)(\d+)(CE|PE)$/);
  return m?`${m[1]} ${NF.format(+m[5])} ${m[6]}, ${+m[4]} ${MON[({O:10,N:11,D:12}[m[3]]||+m[3])-1]} 20${m[2]} expiry`:x}
const r2=x=>Math.round(x*100)/100;
function ledger(){
  const L=P.partners.map(p=>({date:P.head.start,time:'',o:0,type:'Capital',title:`Capital put in by ${p.name}`,note:'Starting money for live trading',amt:p.capital,who:p.name}));
  (P.fees||[]).forEach(f=>L.push({date:f.date,time:'',o:1,type:'Fee',title:f.what,note:'Paid from the account, shared equally',amt:-f.amount}));
  P.trades.filter(t=>t.status==='CLOSED'&&t.net!=null).forEach(t=>{const s=t.short,d2=t.exit_date||t.date,a=s?'Sold':'Bought',b=s?'bought back':'sold',h=x=>String(x||'').slice(0,5),w=WH[t.reason]||(t.reason?t.reason[0].toUpperCase()+t.reason.slice(1):'');
    L.push({date:d2,time:t.exit_time||'',o:2,type:t.net>=0?'Trade profit':'Trade loss',title:`${contract(t.symbol)}: ${t.net>=0?'profit':'loss'}`,t,amt:t.net,
      note:`${a} ${qn(t.qty)}${t.lots?` (${t.lots} lot${t.lots>1?'s':''})`:''} at ${rs2(t.entry_price)} on ${fd(t.date)}, ${h(t.entry_time)}; ${b} at ${rs2(t.exit_price)}${t.mcx&&t.lots>1&&!s?' on average':''}${d2!==t.date?' on '+fd(d2):''}, ${h(t.exit_time)}. ${w}${w?'. ':''}Strategy: ${SN[t.strategy]||String(t.strategy||'').replace(/_/g,' ')}.`})});
  L.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.o-b.o||(a.time<b.time?-1:a.time>b.time?1:0));
  let bal=0;L.forEach((e,i)=>{bal=r2(bal+e.amt);e.no=i+1;e.bal=bal});return L}
const lgIn=d=>lgM==='ALL'||(lgM==='DAY'?d===lgF:lgM==='RANGE'?d>=lgF&&d<=lgT:d.slice(0,7)===lgM);
const lgPick=()=>{const A=ledger(),X=A.filter(e=>lgIn(e.date)),a=lgM==='DAY'||lgM==='RANGE'?lgF:lgM,B=lgM==='ALL'?[]:A.filter(e=>e.date<a);return {A,X,bf:B.length?B[B.length-1].bal:0}};
function lgSum(X){if(lgM==='ALL')return '';const C=X.filter(e=>e.t),n=C.length,g=sum(C.map(e=>e.t.gross)),c=sum(C.map(e=>e.t.charges_total)),z=sum(C.map(e=>e.amt)),late=P.trades.filter(t=>lgIn(t.date)&&!(t.status==='CLOSED'&&lgIn(t.exit_date||t.date)));
  return `<div class="tiles" style="margin-bottom:10px">${tile('Trades closed',n,lgM==='DAY'?fd(lgF):lgM==='RANGE'?`${fd(lgF)} to ${fd(lgT)}`:fm(lgM))}${tile('Winners',n?`${C.filter(e=>e.amt>0).length} of ${n}`:'–','after charges')}${tile('Before charges',`<span class="${tone(g)}">${rs(g,1)}</span>`,`charges ${rs(c)}`)}${tile('Net P&amp;L',`<span class="${tone(z)}">${rs(z,1)}</span>`,'after charges')}</div>${late.length?`<p class="note">Entered in this period but still open or closed later (a trade is listed on the day it closes):<br>${late.map(t=>`<b>${esc(contract(t.symbol))}</b>: ${t.status==='CLOSED'&&t.net!=null?`<span class="${tone(t.net)}">${rs(t.net,1)}</span>, closed ${fd(t.exit_date||t.date)}`:'not closed yet'}`).join('<br>')}</p>`:''}`}
function ledgerBlock(){
  const {A,X,bf}=lgPick(),M=[...new Set(A.map(e=>e.date.slice(0,7)))],inn=r2(sum(X.filter(e=>e.amt>0).map(e=>e.amt))),out=r2(-sum(X.filter(e=>e.amt<0).map(e=>e.amt))),end=X.length?X[X.length-1].bal:bf,ok=!A.length||Math.abs(A[A.length-1].bal-P.head.balance)<0.02,un=P.trades.filter(t=>t.status==='CLOSED_AT_BROKER').length;
  return `<div class="lgb"><select id="lgm" aria-label="Period"><option value="ALL">All dates</option><option value="DAY" ${lgM==='DAY'?'selected':''}>One date</option><option value="RANGE" ${lgM==='RANGE'?'selected':''}>Between two dates</option>${M.slice().reverse().map(m=>`<option value="${m}" ${m===lgM?'selected':''}>${fm(m)}</option>`).join('')}</select>${lgM==='DAY'||lgM==='RANGE'?`<label>${lgM==='DAY'?'Date':'From'} <input type="date" id="lgf" value="${lgF}" min="${P.head.start}" max="${lgLast()}"></label>`:''}${lgM==='RANGE'?`<label>To <input type="date" id="lgt" value="${lgT}" min="${P.head.start}" max="${lgLast()}"></label>`:''}<button class="p" id="lgx">Download for Excel (CSV)</button><button id="lgp">Print or save as PDF</button></div>
  ${lgSum(X)}<div class="tw"><table class="lg"><thead><tr><th>No.</th><th class="l">Date</th><th class="l">Type</th><th class="l">Description</th><th>Before charges</th><th>Charges</th><th>Money in</th><th>Money out</th><th>Balance</th></tr></thead><tbody>
  ${X.slice().reverse().map(e=>`<tr><td>${e.no}</td><td class="l">${fd(e.date)}${e.time?`<br><small>${esc(e.time.slice(0,5))}</small>`:''}</td><td class="l"><span class="pill ${e.type==='Trade profit'?'good':e.type==='Trade loss'?'bad':e.type==='Fee'?'warn':'accent'}">${e.type}</span></td><td class="l d"><b>${esc(e.title)}</b><small>${esc(e.note)}</small></td><td>${e.t?rs(e.t.gross,1):'–'}</td><td>${e.t?rs2(e.t.charges_total)+(e.t.charges_src==='note'?'':'<br><small>estimate</small>'):'–'}</td><td class="${e.amt>0?'good':''}">${e.amt>0?rs(e.amt):''}</td><td class="${e.amt<0?'bad':''}">${e.amt<0?rs(-e.amt):''}</td><td><b>${rs(e.bal)}</b></td></tr>`).join('')||'<tr><td></td><td class="l" colspan="8">No entry in this period.</td></tr>'}
  ${lgM!=='ALL'&&bf?`<tr><td></td><td class="l" colspan="7">Balance brought forward</td><td><b>${rs(bf)}</b></td></tr>`:''}</tbody>
  <tfoot><tr class="tot"><td class="l" colspan="6">Total</td><td>${rs(inn)}</td><td>${rs(out)}</td><td>${rs(end)}</td></tr></tfoot></table></div>
  <p class="note">Newest first. A trade is entered on the day it closes, after charges. ${ok?'The closing balance matches the account balance above.':'<span class="bad">The ledger and the account balance above do not match; this needs checking.</span>'} A charge marked “estimate” is replaced when the contract note is read.${un?` <span class="bad">${un} trade${un>1?'s':''} closed at the broker without a known price ${un>1?'are':'is'} not entered yet.</span>`:''}</p>`}
function ledgerCsv(){
  const {X}=lgPick(),H=Object.keys(HEAD),q=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const head=['No','Date','Time','Type','Description','Details','Strategy','Contract','Quantity','Buy price','Sell price','Before charges',...H.map(k=>HEAD[k].replace(/ \(.*/,'')),'Total charges','Charges from','Money in','Money out','Balance',...P.partners.map(p=>p.name+' share')];
  const R=X.map(e=>{const t=e.t;return [e.no,e.date,e.time,e.type,e.title,e.note,t?SN[t.strategy]||t.strategy:'',t?t.symbol.replace(/^\w+:/,''):'',t?t.qty:'',t?(t.short?t.exit_price:t.entry_price):'',t?(t.short?t.entry_price:t.exit_price):'',t?t.gross:'',...H.map(k=>t?t.charges[k]??'':''),t?t.charges_total:'',t?(t.charges_src==='note'?'contract note':'estimate'):'',e.amt>0?e.amt:'',e.amt<0?r2(-e.amt):'',e.bal,...P.partners.map(p=>e.who?(e.who===p.name?e.amt:0):(e.amt*p.share).toFixed(2))]});
  return '\ufeff'+[head,...R].map(r=>r.map(q).join(',')).join('\r\n')}
function saveCsv(){const u=URL.createObjectURL(new Blob([ledgerCsv()],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download=`intraday-ledger-${lgM==='ALL'?'all-to-'+lgLast():lgM==='DAY'?lgF:lgM==='RANGE'?lgF+'-to-'+lgT:lgM}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
function draw(){
  const h=P.head,y=scrollY;
  $('#main').innerHTML=`<div id="idxs">${idxStrip()}</div><h1>Intraday Trading</h1><p class="sub">Real money · live strategies in the Fyers account · Rs 6,00,000 shared 50 / 50 · ledger from ${fd(h.start)} · built ${fdt(P.built)}</p>
  ${(P.issues||[]).length?`<div class="banner warn">${P.issues.length} item${P.issues.length>1?'s':''} to check: ${esc(P.issues[0])}${P.issues.length>1?' (see Notes)':''}</div>`:''}
  <nav class="jl" aria-label="Sections">${[['ledger','Ledger'],['part','Partners'],['perf','Performance'],['days','Day by day'],['trades','Trades'],['charges','Charges'],['notes','Notes']].map(x=>`<a href="#${x[0]}">${x[1]}</a>`).join('')}</nav>
  ${sec('openp','Open positions',h.open_positions?`${h.open_positions} open`:'',openBlock())}
  <div class="hero"><div><div class="lbl">Account balance</div><div class="big">${rs(h.balance)}</div></div><div class="side"><div><span class="lbl">Net P&amp;L</span><b class="${tone(h.net)}">${rs(h.net,1)} <small>${pc(h.return_pct,true,2)}</small></b></div><div><span class="lbl">Charges</span><b>${rs(h.charges)}</b></div></div></div>
  <div class="tiles">${tile('Capital',rs(h.capital),P.partners.map(p=>`${esc(p.name)} ${rs(p.capital)}`).join(' · '))}${tile('Gross P&amp;L',`<span class="${tone(h.gross)}">${rs(h.gross,1)}</span>`,'before charges')}
  ${tile('Charges',rs(h.charges),'brokerage, STT, exchange, GST, …')}${tile('Net P&amp;L',`<span class="${tone(h.net)}">${rs(h.net,1)}</span>`,`${pc(h.return_pct,true,2)} on the capital`)}
  ${fundTiles()}${tile('Trades',`${h.trades}`,`${h.wins} winners · ${h.days} trading day${h.days===1?'':'s'}${h.open_positions?` · ${h.open_positions} open`:''}`)}</div>
  ${sec('ledger','Ledger',`all money in and out since ${fd(h.start)}`,ledgerBlock())}${sec('part','Partners','50 / 50',partnerBlock())}${sec('perf','How it is performing','after all charges',statBlock())}${sec('cal','Calendar','tap a day to see its trades in the ledger',calBlock()||'<div class="empty sm">The calendar fills in from the first trading day.</div>')}${sec('days','Day by day','',dayBlock()+partnerChart())}${sec('pat','When it makes and loses money','',patternBlock()||'<div class="empty sm">Patterns appear after the first closed trade.</div>')}${sec('mon','Month by month','',monthBlock()||'<div class="empty sm">Fills in from the first trading day.</div>')}${sec('trades','Trades','',tradeBlock())}${sec('charges','Charges','',chargeBlock())}${sec('notes','Notes','',notesBlock())}`;
  scrollTo(0,y);
  $('#lgm').onchange=e=>{lgM=e.target.value;if(lgM==='DAY'||lgM==='RANGE'){const A=ledger(),L=A.length?A[A.length-1].date:lgLast();if(lgM==='DAY')lgF=L;else{lgF=P.head.start;lgT=lgLast()}}draw()};
  const okD=v=>v>=P.head.start&&v<=lgLast(),fI=$('#lgf'),tI=$('#lgt');   // while a year is being typed the value is not a ledger date yet: wait
  if(fI)fI.onchange=()=>{if(!okD(fI.value))return;lgF=fI.value;if(lgM==='RANGE'&&lgT<lgF)lgT=lgF;draw()};if(tI)tI.onchange=()=>{if(!okD(tI.value))return;lgT=tI.value;if(lgT<lgF)lgF=lgT;draw()};
  const pick=b=>{lgM='DAY';lgF=b.dataset.day;draw();$('#ledger').scrollIntoView()};$('#main').querySelectorAll('[data-day]').forEach(b=>{b.onclick=()=>pick(b);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(b)}}});$('#lgx').onclick=saveCsv;$('#lgp').onclick=()=>{document.body.classList.add('pl');addEventListener('afterprint',()=>document.body.classList.remove('pl'),{once:true});print()};
  $('#stabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{strat=b.dataset.v;draw()});
  $('#main').querySelectorAll('tr.xrow').forEach(tr=>tr.onclick=()=>{const k=tr.dataset.id;openT.has(k)?openT.delete(k):openT.add(k);draw()});
  $('#main').querySelectorAll('th.sortable').forEach(h2=>h2.onclick=()=>{const k=h2.dataset.k;if(tS.k===k)tS.d=-tS.d;else{tS.k=k;tS.d=['date','strategy','symbol','reason'].includes(k)?1:-1}draw()});
}

shell();load(true);
let lastTry=Date.now();
setInterval(()=>{if(!pass||document.hidden)return;const gap=inMarket()?60000:300000;if(Date.now()-lastTry>=gap-500){lastTry=Date.now();load(false)}},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pass&&lastOk&&Date.now()-lastOk>(inMarket()?60000:600000)){lastTry=Date.now();load(false)}});
})();
setInterval(()=>{const e=document.getElementById('idxs'),r=document.documentElement;const h=(e&&innerWidth>640)?e.offsetHeight+10:0;if(r.style.getPropertyValue('--ih')!==h+'px')r.style.setProperty('--ih',h+'px')},700);
