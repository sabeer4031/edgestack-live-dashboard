/* EdgeStack Investments page (9 Dec 2026). PRIVATE real money: MIP monthly momentum + CANSLIM, one demat account, + Others tab.
   Standalone (no dependency on app.js); same look (style.css), same encryption box and the same passphrase key in this browser as the paper-book pages.
   Every number comes ready-made from investments.enc.json (built by reports/investment_data/build/refresh_investments.py); this file only formats, sorts and filters. */
(()=>{
const REPO='sabeer4031/edgestack-live-dashboard',FILE='investments.enc.json';
const LOCAL=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);   // local preview reads ./investments.enc.json, never GitHub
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
let pass=store.get('edgestack_invest_pass'),P=null,lastOk=null;
let tab=store.get('inv_tab')||'ALL',exM='all',hS={k:'value',d:-1},eS={k:'sell',d:-1};const openH=new Set();if(!['ALL','MIP','CANSLIM','OTHER'].includes(tab))tab='ALL';
let ledOpen=false;
const TABS=[['ALL','Combined'],['MIP','MIP'],['CANSLIM','CANSLIM'],['OTHER','Others']];
const SCOL={MIP:'var(--t-swing)',CANSLIM:'var(--t-both)',OTHER:'var(--faint)'};
const spill=s=>`<span class="pill tpill" style="--tc:${SCOL[s]||'var(--faint)'}">${esc(s==='OTHER'?'Others':s)}</span>`;

/* ---------- shell (same markup as app.js) ---------- */
const ICON={sun:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  refresh:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  logo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-9"/></svg>'};
function shell(){
  document.body.innerHTML=`<header class="top"><div class="top-in"><a class="brand" href="index.html"><span class="logo">${ICON.logo}</span>EdgeStack <span class="muted" style="font-weight:500">investments</span></a>
  <nav class="nav" aria-label="Pages">${[['index.html','Today'],['overall.html','Overall'],['trades.html','Trades'],['strategies.html','Strategies'],['investments.html','Investments'],['research.html','Research'],['intraday.html','Intraday'],['combined.html','Combined']].map(n=>`<a href="${n[0]}" class="${n[1]==='Investments'?'on':''}">${n[1]}</a>`).join('')}</nav>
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
  let d;try{d=await decrypt(box,pass);store.set('edgestack_invest_pass',pass)}catch(e){pass=null;store.del('edgestack_invest_pass');gate('Wrong passphrase.');return}
  P=d;lastOk=Date.now();setStatus('Prices as of '+pTime(),P.warnings&&P.warnings.length?'stale':'live');draw();
}

/* ---------- pieces ---------- */
/* prices time "9 Dec 15:30"; market hours = 09:15-15:30 IST on weekdays (refetch every 60 s like the Today page, else every 5 min) */
const pTime=()=>{const t=P&&P.prices_asof;if(!t)return fd(P&&P.price_date);const [d,h]=String(t).split('T');return fd(d).replace(/ \d{4}$/,'')+' '+(h||'').slice(0,5)};
const inMarket=()=>{const n=new Date(Date.now()+330*60000),w=n.getUTCDay(),m=n.getUTCHours()*60+n.getUTCMinutes();return w>0&&w<6&&m>=555&&m<=930};
const tile=(k,v,s,cls)=>`<div class="tile"><div class="k">${k}</div><div class="v ${cls||''}">${v}</div><div class="s">${s||''}</div></div>`;
const sec=(id,title,aside,body)=>`<section id="${id}"><h2>${title}${aside?` <span class="aside">${aside}</span>`:''}</h2>${body}</section>`;
function srt(rows,s,val){return rows.slice().sort((a,b)=>{const x=val(a,s.k),y=val(b,s.k);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:x>y?1:0)*s.d})}
const th=(cols,s,grp)=>`<thead><tr>${cols.map(c=>`<th class="sortable ${c[2]||''}" data-g="${grp}" data-k="${c[0]}">${c[1]}${s.k===c[0]?(s.d<0?' ▾':' ▴'):''}</th>`).join('')}</tr></thead>`;

/* 10 Dec 2026 (user): live index strip at the top (same 2-minute quote call as the holdings) */
function idxStrip(){const I=(P&&P.indices)||[];if(!I.length)return '';const at=P.indices_asof?String(P.indices_asof).split('T')[1].slice(0,5):'';
  return `<div class="idx" role="list" aria-label="Market indices">${I.map(x=>`<div class="ix" role="listitem"><span class="ixn">${esc(x.name)}</span><b class="num">${NF2.format(x.ltp)}</b><span class="num ${tone(x.chg)}">${x.chg>0?'▲':x.chg<0?'▼':''} ${NF2.format(Math.abs(x.chg))} (${x.chg_pct>0?'+':''}${x.chg_pct.toFixed(2)}%)</span></div>`).join('')}<span class="ixt faint">${at?`as of ${at} IST`:''}${inMarket()?'':' · market closed'}</span></div>`}

const cashOf=k=>P.tabs[k].head.value-P.tabs[k].holdings_total.value;
function headBlock(T){
  const h=T.head,hv=T.holdings_total.value,cash=h.value-hv;
  const money=tab==='ALL'?'bank transfers after withdrawals + NSE IPO + other-broker buys':tab==='MIP'?'₹3,00,000 start + ₹10,000 a month':tab==='OTHER'?'NSE IPO + other-broker buys':'set aside on 1 Oct 2026';
  const gsub=`incl. ${rs(T.dividends_total)} dividends (calculated)`;
  const xs=(h.xirr_ex_div!=null?`${pc(h.xirr_ex_div)} without dividends`:'')+(h.xirr_short?` · only ${h.days} days: annualised, not reliable yet`:'');
  /* 30 Dec 2026 (user): money used and not used; same cash figure as in 'Value today' */
  const inv=T.holdings_total.cost,pot=inv+cash,sp=x=>pot>0?` · ${pc(x/pot*100,false)} of the total`:'';
  const funds=tab==='OTHER'?tile('Funds used',rs(inv),'cost of the shares held (no cash of its own)'):tile('Funds used',rs(inv),'cost of the shares held now'+sp(inv))+tile('Funds not used',rs(cash),'cash not invested'+sp(cash)+(tab==='ALL'?` · MIP ${rs(cashOf('MIP'))}, CANSLIM ${rs(cashOf('CANSLIM'))}, not assigned ${rs(h.bridge.CASH,1)}`:' (worked out)'));
  let s=`<div class="hero"><div><div class="lbl">Value today</div><div class="big">${rs(h.value)}</div></div>
   <div class="side"><div><span class="lbl">Gain</span><b class="${tone(h.gain)}">${rs(h.gain,1)} <small>${pc(h.gain_pct)}</small></b></div><div><span class="lbl">Today</span><b class="${tone(h.day_chg_rs)}">${rs(h.day_chg_rs,1)} <small>${pc(h.day_chg_pct,true,2)}</small></b></div><div><span class="lbl">Yearly rate</span><b class="${tone(h.xirr)}">${pc(h.xirr)}</b></div></div></div>
   <p class="sub" style="margin-top:-6px"><b>Where we started → where we are now:</b> started ${fd(h.start)} with ${rs(h.first_deposit)} → ${rs(h.money_in)} put in so far → worth <b>${rs(h.value)}</b> today (${rs(h.gain,1)}, ${pc(h.gain_pct)}).${h.start_note?` ${esc(h.start_note)}.`:''}</p>
   <div class="tiles">${tile('Started',fd(h.start),`${NF.format(h.days)} days ago`)}${tile('Money put in',rs(h.money_in),money)}
   ${tile('Value today',rs(h.value),tab==='OTHER'?'shares only (no cash of its own)':`shares ${rs(hv)} + cash ${rs(cash)}${tab==='ALL'?'':' (worked out)'}`)}
   ${funds}
   ${tile('Gain',`<span class="${tone(h.gain)}">${rs(h.gain,1)}</span>`,`${pc(h.gain_pct)} · ${gsub}`)}
   ${h.unrealised!=null?tile('Unrealised P&L',`<span class="${tone(h.unrealised)}">${rs(h.unrealised,1)}</span>${h.unrealised_pct!=null?` <small class="${tone(h.unrealised)}">${pc(h.unrealised_pct,true)}</small>`:''}`,(h.unrealised_pct!=null?`${pc(h.unrealised_pct,true)} on the cost of shares held · `:'')+'shares still held: value now minus their cost · moves with live prices'):''}
   ${h.realised!=null?tile('Realised P&L',`<span class="${tone(h.realised)}">${rs(h.realised,1)}</span>${h.realised_pct!=null?` <small class="${tone(h.realised)}">${pc(h.realised_pct,true)}</small>`:''}`,(h.realised_pct!=null?`${pc(h.realised_pct,true)} on the cost of shares sold · `:'')+'shares already sold: profit / loss booked (broker view'+(tab==='ALL'||tab==='MIP'?'; the VEDL sale counts as a loss here while its demerged shares sit in unrealised':'')+')'):''}
   ${tile('Today',`<span class="${tone(h.day_chg_rs)}">${rs(h.day_chg_rs,1)}</span>`,`${pc(h.day_chg_pct,true,2)} · shares held now vs previous close · prices ${pTime()}`)}
   ${tile('Yearly rate (XIRR)',`<span class="${tone(h.xirr)}">${pc(h.xirr)}</span>`,xs)}
   ${tile('Same money in NIFTY',rs(h.nifty_value),`<span class="${tone(h.nifty_gain)}">${rs(h.nifty_gain,1)} (${pc(h.nifty_gain_pct)})</span> · NIFTY to ${fd(h.nifty_date)}`)}</div>`;
  if(tab==='ALL'){const b=h.bridge,m=h.bridge_money||{};s+=`<p class="totl">Value: Combined = MIP ${rs(b.MIP)} + CANSLIM ${rs(b.CANSLIM)} + Others ${rs(b.OTHER)} + account cash not assigned to a strategy ${rs(b.CASH,1)} = <b>${rs(b.MIP+b.CANSLIM+b.OTHER+b.CASH)}</b></p>
   <p class="totl">Money put in: MIP ${rs(m.MIP)} + CANSLIM ${rs(m.CANSLIM)} + Others ${rs(m.OTHER)} + unassigned account money ${rs(m.CASH,1)} = <b>${rs(m.MIP+m.CANSLIM+m.OTHER+m.CASH)}</b></p>
`}
  return s;
}

function chartBlock(M){
  if(M.length<2)return '<div class="empty sm">Not enough months yet for a chart.</div>';
  const W=1000,H=230,pl=8,pr=8,pt=14,pb=24,all=M.flatMap(r=>[r.value,r.nifty_value,r.money_cum]).filter(x=>x!=null),lo=Math.min(...all)*0.97,hi=Math.max(...all)*1.02,r=(hi-lo)||1;
  const X=i=>pl+i*(W-pl-pr)/(M.length-1),Y=v=>pt+(1-(v-lo)/r)*(H-pt-pb);
  const path=f=>M.map((m,i)=>f(m)==null?'':`${i&&f(M[i-1])!=null?'L':'M'}${X(i).toFixed(1)} ${Y(f(m)).toFixed(1)}`).join(' ');
  const step=M.map((m,i)=>`${i?'L'+X(i).toFixed(1)+' '+Y(M[i-1].money_cum).toFixed(1)+' L':'M'}${X(i).toFixed(1)} ${Y(m.money_cum).toFixed(1)}`).join(' ');
  const ticks=[...new Set([0,Math.round((M.length-1)/3),Math.round(2*(M.length-1)/3),M.length-1])];
  return `<div class="card chart pad" style="position:relative"><div class="legend" style="margin-bottom:6px"><span><i style="background:var(--accent)"></i>Value at month end</span><span><i style="background:var(--warn)"></i>Same money in NIFTY</span><span><i style="background:var(--faint)"></i>Money put in</span></div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Value over time with NIFTY comparison">
   <path d="${step}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="3 4"/>
   <path d="${path(m=>m.nifty_value)}" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="7 5"/>
   <path d="${path(m=>m.value)}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>
   ${M.map((m,i)=>m.value==null?'':`<circle cx="${X(i)}" cy="${Y(m.value)}" r="4" fill="var(--accent)"><title>${fm(m.month)}: value ${rs(m.value)} · NIFTY ${rs(m.nifty_value)} · put in ${rs(m.money_cum)}</title></circle>`).join('')}
   ${ticks.map(i=>`<text x="${X(i)}" y="${H-6}" font-size="12" fill="var(--faint)" text-anchor="${i===0?'start':i===M.length-1?'end':'middle'}">${fm(M[i].month)}</text>`).join('')}
   <text x="${W-pr}" y="${Math.max(pt,Y(Math.max(...all))-8)}" font-size="12" fill="var(--faint)" text-anchor="end">top ${rs(Math.max(...all))}</text></svg></div>`;
}

function monthBlock(T){
  const M=T.months,t=T.months_total,notes=[];
  const mk=r=>{if(!r.note)return '';notes.push(`${fm(r.month)}: ${r.note}`);return `<sup>${notes.length}</sup>`};
  const rows=M.map(r=>`<tr><td class="l">${fm(r.month)}${mk(r)}</td><td>${rs(r.added)}</td><td>${rs(r.bought)}</td><td>${rs(r.sold)}</td><td class="${tone(r.realised)}">${rs(r.realised,1)}</td><td>${rs(r.dividends)}</td><td>${rs(r.charges)}</td><td>${r.entries}</td><td>${r.exits}</td><td>${rs(r.value)}</td></tr>`).join('');
  return chartBlock(M)+`<div class="tw" style="margin-top:12px"><table><thead><tr><th class="l">Month</th><th>${tab==='ALL'?'Money allocated':'Money added'}</th><th>Bought</th><th>Sold</th><th>Realised P&amp;L</th><th>Dividends</th><th>Charges</th><th>Entries</th><th>Exits</th><th>Month-end value</th></tr></thead><tbody>${rows}</tbody>
  <tfoot><tr class="tot"><td class="l">Total</td><td>${rs(t.added)}${tab==='ALL'&&t.other_cash?'<sup>*</sup>':''}</td><td>${rs(t.bought)}</td><td>${rs(t.sold)}</td><td class="${tone(t.realised)}">${rs(t.realised,1)}</td><td>${rs(t.dividends)}</td><td>${rs(t.charges)}</td><td>${t.entries}</td><td>${t.exits}</td><td>${rs(t.value)}</td></tr></tfoot></table></div>
  ${notes.length?`<ol class="note" style="padding-left:18px">${notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ol>`:''}
  ${tab==='ALL'&&t.other_cash?`<p class="note">* ${t.other_cash<0?'minus':'plus'} ${rs(Math.abs(t.other_cash))} unassigned account money (money put in ${rs(T.head.money_in)}; see Data notes).</p>`:''}
  <p class="note">${tab==='ALL'?'Money allocated = money given to MIP, CANSLIM and Others in that month (see Data notes)':tab==='OTHER'?'Money added = cost of the Others shares bought that month (IPO, other-broker buys)':'Money added = money put into this strategy in that month (see Data notes)'}. Realised P&amp;L = what closed positions made or lost (before charges). Entries = new stocks bought; exits = stocks sold. Month-end value = shares at that day's close + cash.</p>`+(tab==='ALL'&&T.ledger_transfers?ledgerBlock(T):'');
}

function ledgerBlock(T){
  const L=T.ledger_transfers,lt=T.ledger_transfers_total;
  return `<details id="ledg" style="margin-top:10px"${ledOpen?' open':''}><summary class="note" style="cursor:pointer">Bank transfers (ledger) · ${L.length} rows · net ${rs(lt.net)}</summary>
  <p class="note">The account's real bank transfers; same-day withdraw-and-redeposit pairs are round trips.</p>
  <div class="tw"><table><thead><tr><th class="l">Date</th><th class="l">Type</th><th>Amount</th><th class="l">Note</th></tr></thead><tbody>
  ${L.map(r=>`<tr><td class="l">${fd(r.date)}</td><td class="l">${r.kind==='deposit'?'Deposit':'Withdrawal'}</td><td class="${tone(r.amount)}">${rs(r.amount,1)}</td><td class="l">${esc(r.note)}</td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Net</td><td class="l">in ${rs(lt.paid_in)} · out ${rs(lt.paid_out)}</td><td>${rs(lt.net,1)}</td><td></td></tr></tfoot></table></div></details>`;
}

const hVal=(r,k)=>k==='symbol'?r.symbol:k==='dates'?r.dates[0]:r[k];
function holdBlock(T){
  const R=srt(T.holdings,hS,hVal),t=T.holdings_total,all=tab==='ALL';
  const cols=[['symbol','Stock','l'],['qty','Qty'],['dates','Bought','l'],['avg','Avg cost'],['price','Price now'],['day_chg_rs','Today'],['day_chg_pct','Today %'],['value','Value'],['gain','Gain'],['gain_pct','Gain %'],['days','Days held']];
  const row=r=>{const id=r.symbol+'|'+r.strategy,op=openH.has(id),more=r.dates.length>1?` <small class="faint">+${r.dates.length-1}</small>`:'';
    const flags=(r.group?` <span class="pill">${r.group_kind==='vedl'?'VEDL + 4 demerged':r.parts.length+' parts'}</span>`:'')+(r.manual?' <span class="pill warn" title="not from a broker statement">entered by hand</span>':'')+(r.ipo?' <span class="pill">IPO, date assumed</span>':'')+(r.from_mip?' <span class="pill">from MIP</span>':'')+(r.provisional?' <span class="pill warn" title="not yet confirmed by broker statement">unconfirmed</span>':'')+(r.fitted?' <span class="pill" title="some top-up prices worked out from the bills">fitted</span>':'')+(r.symbol==='PASHUPATI'?' <span class="pill accent">bonus</span>':'');
    return `<tr class="row xrow" data-h="${esc(id)}"><td class="l"><span class="caret">${op?'▾':'▸'}</span> <b>${esc(r.symbol)}</b>${all?' '+spill(r.strategy):''}${flags}</td><td>${qn(r.qty)}</td><td class="l">${fd(r.dates[0])}${more}</td><td>${rs2(r.avg)}</td><td>${rs2(r.price)}</td><td class="${tone(r.day_chg_rs)}">${rs(r.day_chg_rs,1)}</td><td class="${tone(r.day_chg_rs)}">${pc(r.day_chg_pct,true,2)}</td><td>${rs(r.value)}</td><td class="${tone(r.gain)}">${rs(r.gain,1)}</td><td class="${tone(r.gain)}">${pc(r.gain_pct)}</td><td>${qn(r.days)}</td></tr>`+(op?`<tr class="det"><td colspan="11">${holdDet(r)}</td></tr>`:'')};
  return `<div class="tw"><table>${th(cols,hS,'h')}<tbody>${R.map(row).join('')}</tbody>
   <tfoot><tr class="tot"><td class="l">Total · ${t.rows} rows</td><td></td><td></td><td></td><td></td><td class="${tone(T.head.day_chg_rs)}">${rs(T.head.day_chg_rs,1)}</td><td></td><td>${rs(t.value)}</td><td class="${tone(t.gain)}">${rs(t.gain,1)}</td><td class="${tone(t.gain)}">${pc(t.gain_pct)}</td><td></td></tr></tfoot></table></div>
   <p class="note">Today = (price now − previous close) × shares held; prices as of ${pTime()}. Tap a row to see each buy. Gain = value today − cost (for a group: sale money + value of its parts today − cost). Cost of everything held: ${rs(t.cost)}.</p>`;
}
function holdDet(r){
  let s=`<div class="dwrap">${r.note?`<div class="muted" style="font-size:12.5px">${esc(r.note)}</div>`:''}`;
  if(r.group&&r.group_kind==='vedl'){
    s+=`<div class="dh">VEDL buys and sale</div><table class="dt"><thead><tr><th class="l">Bought</th><th>Qty</th><th>Price</th><th>Cost</th><th class="l">Sold</th><th>Sold for</th><th>Broker P&amp;L</th></tr></thead><tbody>${r.lots.map(l=>`<tr><td class="l">${fd(l.date)}</td><td>${qn(l.qty)}</td><td>${rs2(l.rate)}</td><td>${rs(l.value)}</td><td class="l">${fd(l.sell_date)}</td><td>${rs(l.sell_value)}</td><td class="${tone(l.pnl)}">${rs(l.pnl,1)}</td></tr>`).join('')}</tbody></table>
    <div class="dh">Broker's raw view <span class="muted" style="font-weight:400">(the 4 new shares at zero cost, VEDL as a separate loss)</span></div><table class="dt"><thead><tr><th class="l">Stock</th><th>Qty</th><th>Price now</th><th>Today</th><th>Value</th><th>Cost</th><th>Gain</th></tr></thead><tbody>${r.broker.map(b=>`<tr><td class="l">${esc(b.symbol)}</td><td>${qn(b.qty)}</td><td>${rs2(b.price)}</td><td class="${tone(b.day_chg_rs)}">${rs(b.day_chg_rs,1)}</td><td>${rs(b.value)}</td><td>${rs(b.cost)}</td><td class="${tone(b.gain)}">${rs(b.gain,1)}</td></tr>`).join('')}</tbody></table>`;
  }else if(r.group){
    s+=`<div class="dh">Buys</div><table class="dt"><thead><tr><th class="l">Date</th><th>Qty</th><th>Price</th><th>Paid</th><th class="l">Note</th></tr></thead><tbody>${r.lots.map(l=>`<tr><td class="l">${fd(l.date)}</td><td>${qn(l.qty)}</td><td>${rs2(l.rate)}</td><td>${rs2(l.value)}</td><td class="l muted">${esc(l.kind)}</td></tr>`).join('')}</tbody></table>
    <div class="dh">Parts now <span class="muted" style="font-weight:400">(cost split between the two shares)</span></div><table class="dt"><thead><tr><th class="l">Stock</th><th>Qty</th><th>Price now</th><th>Today</th><th>Today %</th><th>Value</th><th>Cost</th><th>Gain</th></tr></thead><tbody>${r.parts.map(b=>`<tr><td class="l">${esc(b.symbol)}</td><td>${qn(b.qty)}</td><td>${rs2(b.price)}</td><td class="${tone(b.day_chg_rs)}">${rs(b.day_chg_rs,1)}</td><td class="${tone(b.day_chg_rs)}">${pc(b.day_chg_pct,true,2)}</td><td>${rs(b.value)}</td><td>${rs2(b.cost)}</td><td class="${tone(b.gain)}">${rs(b.gain,1)}</td></tr>`).join('')}</tbody></table>`;
  }else{
    s+=`<div class="dh">Buys</div><table class="dt"><thead><tr><th class="l">Date</th><th>Qty</th><th>Price</th><th>Cost</th><th class="l">Note</th></tr></thead><tbody>${r.lots.map(l=>`<tr><td class="l">${fd(l.date)}</td><td>${qn(l.qty)}</td><td>${rs2(l.rate)}</td><td>${rs(l.value)}</td><td class="l muted">${l.kind==='bonus'?'free bonus shares':l.kind==='IPO'?'IPO (date assumed)':l.kind==='transfer-in'?'taken over from MIP at that day\'s close':l.kind==='demerger'?'demerger shares (cost split from the parent)':l.provisional?'unconfirmed (strategy file)':l.fitted?'price worked out from the bill':l.kind==='top-up'?'monthly top-up':''}</td></tr>`).join('')}</tbody></table>`;
  }
  return s+'</div>';
}

const eVal=(r,k)=>k==='symbol'?r.symbol:r[k];
function exitBlock(T){
  const ms=[...new Set(T.exits.map(e=>e.sell.slice(0,7)))].sort().reverse();if(exM!=='all'&&!ms.includes(exM))exM='all';
  const F=T.exits.filter(e=>exM==='all'||e.sell.slice(0,7)===exM),R=srt(F,eS,eVal),all=tab==='ALL';
  const G=exM==='all'?T.exits_total.gain:F.filter(e=>!e.vedl).reduce((a,e)=>a+e.gain,0),W=F.filter(e=>!e.vedl&&e.gain>0).length,N=F.filter(e=>!e.vedl).length;
  const cols=[['symbol','Stock','l'],['buy','Bought','l'],['sell','Sold','l'],['days','Days held'],['cost','Cost'],['proceeds','Sold for'],['gain','Gain'],['gain_pct','Gain %']];
  return `<div class="tools"><label class="muted" for="exm">Month</label><select id="exm"><option value="all">All months</option>${ms.map(m=>`<option value="${m}" ${m===exM?'selected':''}>${fm(m)}</option>`).join('')}</select><span class="muted">${F.length} exits · ${W} of ${N} in profit</span></div>
  <div class="tw"><table>${th(cols,eS,'e')}<tbody>${R.map(e=>`<tr class="row"><td class="l"><b>${esc(e.symbol)}</b>${all?' '+spill(e.strategy):''}${e.vedl?' <span class="pill" title="its result is counted in the VEDL group under Holdings">in VEDL group</span>':''}${e.provisional?' <span class="pill warn" title="not yet confirmed by broker statement">unconfirmed</span>':''}</td><td class="l">${fd(e.buy)}</td><td class="l">${fd(e.sell)}</td><td>${qn(e.days)}</td><td>${rs(e.cost)}</td><td>${rs(e.proceeds)}</td><td class="${tone(e.gain)}">${rs(e.gain,1)}</td><td class="${tone(e.gain)}">${pc(e.gain_pct)}</td></tr>`).join('')||'<tr><td class="l" colspan="8">No exits.</td></tr>'}</tbody>
  <tfoot><tr class="tot"><td class="l" colspan="6">Total${F.some(e=>e.vedl)?' (VEDL row left out: counted in the VEDL group)':''}</td><td class="${tone(G)}">${rs(G,1)}</td><td></td></tr></tfoot></table></div>
  <p class="note">Gain is before charges. Days held count from the first buy.</p>`;
}

function chargeBlock(T){
  const M=T.months;
  return `<div class="banner warn">Dividends: ${esc(P.dividend_note)}</div>
  <div class="dh" style="margin:6px 0">By financial year (April–March)</div><div class="tw"><table><thead><tr><th class="l">Year</th><th>Trading charges</th><th>Demat (DP) charges</th><th>All charges</th><th>Dividends</th></tr></thead><tbody>${T.fy.map(r=>`<tr><td class="l">${r.fy}</td><td>${rs(r.trading)}</td><td>${rs(r.dp)}</td><td>${rs(r.charges)}</td><td>${rs(r.dividends)}</td></tr>`).join('')}</tbody>
  <tfoot><tr class="tot"><td class="l">Total</td><td>${rs(T.months_total.trading_charges)}</td><td>${rs(T.months_total.dp_charges)}</td><td>${rs(T.months_total.charges)}</td><td>${rs(T.months_total.dividends)}</td></tr></tfoot></table></div>
  <div class="dh" style="margin:14px 0 6px">By month</div><div class="tw"><table><thead><tr><th class="l">Month</th><th>Trading charges</th><th>Demat (DP) charges</th><th>All charges</th><th>Dividends</th></tr></thead><tbody>${M.map(r=>`<tr><td class="l">${fm(r.month)}</td><td>${rs(r.trading_charges)}</td><td>${rs(r.dp_charges)}</td><td>${rs(r.charges)}</td><td>${rs(r.dividends)}</td></tr>`).join('')}</tbody></table></div>
  <div class="dh" style="margin:14px 0 6px">Dividends received (calculated) · ${T.dividends.length} payments · ${rs(T.dividends_total)}</div><div class="tw"><table><thead><tr><th class="l">Stock</th><th class="l">Ex-date</th><th>Shares</th><th>Per share</th><th>Amount</th></tr></thead><tbody>${T.dividends.map(d=>`<tr><td class="l">${esc(d.symbol)}${tab==='ALL'?' '+spill(d.strategy):''}</td><td class="l">${fd(d.ex_date)}</td><td>${qn(d.shares)}</td><td>${rs2(d.per_share)}</td><td>${rs2(d.amount)}</td></tr>`).join('')||'<tr><td class="l" colspan="5">None yet.</td></tr>'}</tbody></table></div>
  <p class="note">Trading charges = STT, exchange, SEBI, stamp duty and GST from the broker bills (brokerage is zero). Demat (DP) charges = ₹21.24 for each stock sold in a month + the yearly maintenance fee.</p>`;
}

function notesBlock(){
  return `<div class="card pad" style="font-size:13px"><b>Data notes</b><ul class="sk" style="color:var(--ink)">${P.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>
  ${P.warnings&&P.warnings.length?`<b class="warn">Warnings</b><ul class="sk">${P.warnings.map(w=>`<li class="warn">${esc(w)}</li>`).join('')}</ul>`:''}
  <div class="faint">Data date ${fd(P.as_of)} · prices as of ${pTime()} · broker statement ${fd(P.broker_date)} · prices ${fd(P.price_date)} (${P.price_source==='broker'?'broker closing prices':'price store'}) · NIFTY to ${fd(P.nifty_date)} · built ${esc(String(P.generated).replace('T',' '))}</div></div>`;
}

function draw(){
  if(!P)return;const T=P.tabs[tab]||P.tabs.ALL;
  const y=scrollY;
  $('#main').innerHTML=`<div id="idxs">${idxStrip()}</div><h1>Investments</h1><p class="sub">Real money · MIP (monthly momentum) and CANSLIM in one demat account, plus Others (shares outside the two strategies) · data date ${fd(P.as_of)}</p>
  ${P.warnings&&P.warnings.length?`<div class="banner warn">${P.warnings.length} warning${P.warnings.length>1?'s':''}: ${esc(P.warnings[0])}${P.warnings.length>1?' (see Data notes)':''}</div>`:''}
  <div class="seg" id="tabs" style="margin-bottom:14px">${TABS.map(t=>`<button data-v="${t[0]}" class="${t[0]===tab?'on':''}">${t[1]}</button>`).join('')}</div>
  ${headBlock(T)}
  ${sec('months','Month by month',{CANSLIM:'from Oct 2026',MIP:'Oct 2025 to now',OTHER:'from May 2025',ALL:'May 2025 to now'}[tab]||'',monthBlock(T))}
  ${sec('hold','Holdings now',`${T.holdings_total.rows} rows`,holdBlock(T))}
  ${sec('exits','Exits',`${T.exits_total.count} closed positions · ${rs(T.exits_total.gain,1)}`,exitBlock(T))}
  ${sec('charges','Charges and dividends','',chargeBlock(T))}
  ${sec('notes','Data notes','',notesBlock())}`;
  scrollTo(0,y);
  $('#tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{tab=b.dataset.v;store.set('inv_tab',tab);draw()});
  $('#main').querySelectorAll('tr.xrow').forEach(tr=>tr.onclick=()=>{const k=tr.dataset.h;openH.has(k)?openH.delete(k):openH.add(k);draw()});
  $('#main').querySelectorAll('th.sortable').forEach(h=>h.onclick=()=>{const s=h.dataset.g==='h'?hS:eS,k=h.dataset.k;if(s.k===k)s.d=-s.d;else{s.k=k;s.d=['symbol','dates','buy','sell'].includes(k)?1:-1}draw()});
  const em=$('#exm');if(em)em.onchange=()=>{exM=em.value;draw()};
  const lg=$('#ledg');if(lg)lg.ontoggle=()=>{ledOpen=lg.open};
}

shell();load(true);
let lastTry=Date.now();
setInterval(()=>{if(!pass||document.hidden)return;const gap=inMarket()?60000:300000;if(Date.now()-lastTry>=gap-500){lastTry=Date.now();load(false)}},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pass&&lastOk&&Date.now()-lastOk>(inMarket()?60000:600000)){lastTry=Date.now();load(false)}});
})();

/* 15 Dec 2026 (user): keep the index strip pinned under the header on desktop (CSS in style.css) */
setInterval(()=>{const e=document.getElementById('idxs'),r=document.documentElement;const h=(e&&innerWidth>640)?e.offsetHeight+10:0;if(r.style.getPropertyValue('--ih')!==h+'px')r.style.setProperty('--ih',h+'px')},700);
