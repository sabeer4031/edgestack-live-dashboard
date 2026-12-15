/* EdgeStack Intraday Trading page (15 Dec 2026). PRIVATE real money. Standalone; same look, same encryption box as the other pages, own passphrase key. */
(()=>{
const REPO='sabeer4031/edgestack-live-dashboard',FILE='intraday.enc.json';
const LOCAL=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);   // local preview reads ./intraday.enc.json, never GitHub
const $=(s,r=document)=>r.querySelector(s);
const NF=new Intl.NumberFormat('en-IN'),NF2=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=(x,sign)=>{if(x==null||isNaN(x))return '–';const a=Math.abs(Math.round(x));return (x<0&&a?'−':(sign&&a?'+':''))+'₹'+NF.format(a)};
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
  <nav class="nav" aria-label="Pages">${[['index.html','Today'],['overall.html','Overall'],['trades.html','Trades'],['strategies.html','Strategies'],['investments.html','Investments'],['intraday.html','Intraday']].map(n=>`<a href="${n[0]}" class="${n[1]==='Intraday'?'on':''}">${n[1]}</a>`).join('')}</nav>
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
  P=d;lastOk=Date.now();setStatus('Updated '+fdt(P.built),P.issues&&P.issues.length?'stale':'live');draw();
}
const inMarket=()=>{const n=new Date(Date.now()+330*60000),w=n.getUTCDay(),m=n.getUTCHours()*60+n.getUTCMinutes();return w>0&&w<6&&m>=555&&m<=930};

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
  return `<div class="tw"><table><thead><tr><th class="l">Partner</th><th>Capital put in</th><th>Share</th><th>Net P&amp;L after charges</th><th>Balance</th></tr></thead><tbody>
  ${P.partners.map(p=>`<tr><td class="l"><b>${esc(p.name)}</b></td><td>${rs(p.capital)}</td><td>${(p.share*100).toFixed(0)} %</td><td class="${tone(p.net)}">${rs(p.net,1)}</td><td><b>${rs(p.balance)}</b></td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Total</td><td>${rs(P.head.capital)}</td><td>100 %</td><td class="${tone(P.head.net)}">${rs(P.head.net,1)}</td><td>${rs(P.head.balance)}</td></tr></tfoot></table></div>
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
  const H=P.charge_heads,tot=Object.values(H).reduce((a,b)=>a+b,0),o=P.other_charges_on_notes||{},ot=Object.values(o).reduce((a,b)=>a+b,0);
  return `<div class="tw"><table><thead><tr><th class="l">Charge</th><th>Amount</th></tr></thead><tbody>${Object.keys(HEAD).filter(k=>H[k]!=null).map(k=>`<tr><td class="l">${HEAD[k]}</td><td>${rs2(H[k])}</td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Total charged to the strategy trades</td><td>${rs2(tot)}</td></tr></tfoot></table></div>
  ${ot?`<p class="note">Also on the contract notes: ${rs2(ot)} of charges belong to the account's other trades (not these strategies). They are not deducted here.</p>`:''}`;
}
function notesBlock(){
  return `<ul class="note" style="padding-left:18px"><li>Capital ${rs(P.head.capital)}: ${P.partners.map(p=>`${esc(p.name)} ${rs(p.capital)}`).join(', ')}. Profit and loss are split ${P.partners.map(p=>(p.share*100).toFixed(0)).join(' / ')} after charges. The ledger starts on ${fd(P.head.start)}; trades before that date are not counted.</li>
  <li>Source of the trades: every real order the live engines placed (the file of live orders). Fills are the real Fyers fill prices, not the paper prices.</li>
  <li>Charges: after the day's Fyers contract note is read from the email, every charge on it is shared over the strategy trades (brokerage per order, STT on the sell value, exchange / SEBI / clearing on turnover, GST on those, stamp duty on the buy value). A day without its note yet shows an <b>estimate</b> and is corrected automatically when the note arrives.</li>
  <li>Open positions are shown without a P&amp;L until they close.</li>
  ${(P.issues||[]).map(x=>`<li class="bad">${esc(x)}</li>`).join('')}</ul>`;
}
function draw(){
  const h=P.head,y=scrollY;
  $('#main').innerHTML=`<h1>Intraday Trading</h1><p class="sub">Real money · live strategies in the Fyers account · Rs 6,00,000 shared 50 / 50 · ledger from ${fd(h.start)} · built ${fdt(P.built)}</p>
  ${(P.issues||[]).length?`<div class="banner warn">${P.issues.length} item${P.issues.length>1?'s':''} to check: ${esc(P.issues[0])}${P.issues.length>1?' (see Notes)':''}</div>`:''}
  <div class="hero"><div><div class="lbl">Account balance</div><div class="big">${rs(h.balance)}</div></div><div class="side"><div><span class="lbl">Net P&amp;L</span><b class="${tone(h.net)}">${rs(h.net,1)} <small>${pc(h.return_pct,true,2)}</small></b></div><div><span class="lbl">Charges</span><b>${rs(h.charges)}</b></div></div></div>
  <div class="tiles">${tile('Capital',rs(h.capital),P.partners.map(p=>`${esc(p.name)} ${rs(p.capital)}`).join(' · '))}${tile('Gross P&amp;L',`<span class="${tone(h.gross)}">${rs(h.gross,1)}</span>`,'before charges')}
  ${tile('Charges',rs(h.charges),'brokerage, STT, exchange, GST, …')}${tile('Net P&amp;L',`<span class="${tone(h.net)}">${rs(h.net,1)}</span>`,`${pc(h.return_pct,true,2)} on the capital`)}
  ${tile('Trades',`${h.trades}`,`${h.wins} winners · ${h.days} trading day${h.days===1?'':'s'}${h.open_positions?` · ${h.open_positions} open`:''}`)}</div>
  ${sec('part','Partners','50 / 50',partnerBlock())}${sec('days','Day by day','',dayBlock())}${sec('trades','Trades','',tradeBlock())}${sec('charges','Charges','',chargeBlock())}${sec('notes','Notes','',notesBlock())}`;
  scrollTo(0,y);
  $('#stabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{strat=b.dataset.v;draw()});
  $('#main').querySelectorAll('tr.xrow').forEach(tr=>tr.onclick=()=>{const k=tr.dataset.id;openT.has(k)?openT.delete(k):openT.add(k);draw()});
  $('#main').querySelectorAll('th.sortable').forEach(h2=>h2.onclick=()=>{const k=h2.dataset.k;if(tS.k===k)tS.d=-tS.d;else{tS.k=k;tS.d=['date','strategy','symbol','reason'].includes(k)?1:-1}draw()});
}

shell();load(true);
let lastTry=Date.now();
setInterval(()=>{if(!pass||document.hidden)return;const gap=inMarket()?60000:300000;if(Date.now()-lastTry>=gap-500){lastTry=Date.now();load(false)}},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pass&&lastOk&&Date.now()-lastOk>(inMarket()?60000:600000)){lastTry=Date.now();load(false)}});
})();
