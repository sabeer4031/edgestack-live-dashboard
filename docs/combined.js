/* EdgeStack Combined page (16 Dec 2026, user). PRIVATE real money: Investments (MIP + CANSLIM + Others) and Intraday trading on one page.
   No new data pipeline: it reads the two existing encrypted files (investments.enc.json, intraday.enc.json) and asks for the two existing passphrases once per device
   (same browser keys as the Investments and Intraday pages, so a device that is already unlocked there opens this page without asking). Display only. */
(()=>{
const REPO='sabeer4031/edgestack-live-dashboard';
const SRC={inv:{file:'investments.enc.json',key:'edgestack_invest_pass',name:'Investments'},day:{file:'intraday.enc.json',key:'edgestack_intraday_pass',name:'Intraday'}};
const LOCAL=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
const $=(s,r=document)=>r.querySelector(s);
const NF2=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=(x,sign)=>{if(x==null||isNaN(x))return '–';const a=Math.abs(x),z=a>=0.005;return (x<0&&z?'−':(sign&&z?'+':''))+'₹'+NF2.format(a)};
const pc=(x,sign=true,d=1)=>x==null||isNaN(x)?'–':(x<0?'−':(sign&&x>0?'+':''))+Math.abs(x).toFixed(d)+'%';
const tone=x=>x>0?'good':x<0?'bad':'';
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fd=s=>{if(!s)return '–';const [y,m,d]=String(s).slice(0,10).split('-');return `${+d} ${MON[+m-1]} ${y}`};
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const pass={inv:store.get(SRC.inv.key),day:store.get(SRC.day.key)};
const D={inv:null,day:null};let lastOk=null,mode=store.get('comb_mode')||'whole';

const ICON={sun:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  refresh:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  logo:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-9"/></svg>'};
const PAGES=[['index.html','Today'],['overall.html','Overall'],['trades.html','Trades'],['strategies.html','Strategies'],['investments.html','Investments'],['research.html','Research'],['intraday.html','Intraday'],['combined.html','Combined']];
function shell(){
  document.body.innerHTML=`<header class="top"><div class="top-in"><a class="brand" href="index.html"><span class="logo">${ICON.logo}</span>EdgeStack <span class="muted" style="font-weight:500">combined</span></a>
  <nav class="nav" aria-label="Pages">${PAGES.map(n=>`<a href="${n[0]}" class="${n[1]==='Combined'?'on':''}">${n[1]}</a>`).join('')}</nav>
  <div class="top-r"><span class="chip" id="status"><i class="dot" id="dot"></i><span id="stxt">connecting…</span></span>
  <button class="ibtn" id="rf" title="Refresh now" aria-label="Refresh now">${ICON.refresh}</button><button class="ibtn" id="th" title="Light / dark" aria-label="Toggle theme">${ICON.sun}</button></div></div></header>
  <main id="main"></main>`;
  $('#rf').onclick=()=>load(true);
  $('#th').onclick=()=>{const cur=document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');const nx=cur==='dark'?'light':'dark';document.documentElement.dataset.theme=nx;store.set('edge_theme',nx)};
  const t=store.get('edge_theme');if(t)document.documentElement.dataset.theme=t;
  const hh=()=>{const h=$('.top');if(h)document.documentElement.style.setProperty('--hh',h.offsetHeight+'px')};hh();addEventListener('resize',hh);setTimeout(hh,400);
}
function setStatus(txt,cls){const d=$('#dot');if(!d)return;d.className='dot '+(cls||'');$('#stxt').textContent=txt}
async function decrypt(box,pw){
  const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(box.salt),iterations:box.iter,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(box.iv)},key,b64(box.ct))));
}
function gate(need,msg){
  $('#main').innerHTML=`<div class="gate"><div class="logo" style="margin:0 auto 12px;width:40px;height:40px;border-radius:12px">${ICON.logo}</div><h1 style="font-size:22px">Private dashboard</h1>
  <p class="muted">Enter the passphrase${need.length>1?'s':''} once per device. The data is encrypted; it is decrypted only in this browser. Each box is the same passphrase you already use on that page.</p>
  <form id="gf">${need.map(k=>`<input id="pw_${k}" type="password" autocomplete="off" placeholder="${esc(SRC[k].name)} passphrase" aria-label="${esc(SRC[k].name)} passphrase" style="margin-bottom:8px">`).join('')}<button type="submit">Open</button></form><div class="err">${esc(msg||'')}</div></div>`;
  setStatus('locked','');$('#gf').onsubmit=e=>{e.preventDefault();need.forEach(k=>{pass[k]=$('#pw_'+k).value});load(true)};
  const f=$('#pw_'+need[0]);if(f)f.focus();
}
async function dataUrl(file,force){
  if(LOCAL)return `${file}?t=${Date.now()}`;
  const plain=`https://raw.githubusercontent.com/${REPO}/data/${file}?t=${Math.floor(Date.now()/(force?1000:30000))}`;
  if(!force)return plain;
  try{const r=await fetch(`https://api.github.com/repos/${REPO}/commits/data`,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(r.ok){const j=await r.json();if(j&&j.sha)return `https://raw.githubusercontent.com/${REPO}/${j.sha}/${file}`}}catch(e){}
  return plain;
}
async function load(force){
  const boxes={};
  try{for(const k of Object.keys(SRC)){const r=await fetch(await dataUrl(SRC[k].file,force),{cache:'no-store'});if(!r.ok)throw new Error(SRC[k].file+' not found yet ('+r.status+')');boxes[k]=await r.json()}}
  catch(e){if(!lastOk)$('#main').innerHTML=`<div class="empty">Waiting for data: ${esc(e.message)}</div>`;setStatus('offline','stale');return}
  const need=Object.keys(SRC).filter(k=>!pass[k]);if(need.length){gate(need);return}
  const bad=[];
  for(const k of Object.keys(SRC)){try{D[k]=await decrypt(boxes[k],pass[k]);store.set(SRC[k].key,pass[k])}catch(e){pass[k]=null;store.del(SRC[k].key);bad.push(k)}}
  if(bad.length){gate(bad,'Wrong passphrase for '+bad.map(k=>SRC[k].name).join(' and ')+'.');return}
  lastOk=Date.now();setStatus('Updated '+fdt(D.day.built||D.inv.built),(D.day.issues&&D.day.issues.length)||(D.inv.warnings&&D.inv.warnings.length)?'stale':'live');draw();
}
const fdt=s=>{if(!s)return '–';const [d,t]=String(s).split(/[T ]/);return fd(d).replace(/ \d{4}$/,'')+' '+(t||'').slice(0,5)};
const inMarket=()=>{const n=new Date(Date.now()+330*60000),w=n.getUTCDay(),m=n.getUTCHours()*60+n.getUTCMinutes();return w>0&&w<6&&m>=555&&m<=1435};
const tile=(k,v,s)=>`<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s||''}</div></div>`;
const sec=(id,title,aside,body)=>`<section id="${id}"><h2>${title}${aside?` <span class="aside">${aside}</span>`:''}</h2>${body}</section>`;

/* ---------- numbers ---------- */
const SCK=['money_in','value','gain','day_chg_rs','unrealised','realised'];
const sc=(h,k)=>{if(k===1)return h;const o={...h};SCK.forEach(x=>{if(o[x]!=null)o[x]=o[x]*k});return o};
function figures(){
  const I=D.inv,Y=D.day,yh=Y.head||{};
  const half=mode==='half',IK=half?0.5:1;   /* 16 Dec 2026 (user): both accounts are 50 / 50 between two people, so 'my half' is 50 % of the investments too */
  const ih=sc((I.tabs&&I.tabs.ALL||{}).head||{},IK);
  const me=(Y.partners||[]).find(p=>/sabeer/i.test(p.name))||(Y.partners||[])[0]||null;
  /* intraday figures: whole account, or the user's own half (the partner rows are already split after fees) */
  const dayDays=(Y.days||[]),last=dayDays[dayDays.length-1]||null;
  const scale=half&&me&&yh.capital?(me.capital/yh.capital):1;
  const dCap=half&&me?me.capital:yh.capital,dBal=half&&me?me.balance:yh.balance,dNet=half&&me?me.net:yh.net;
  const dToday=last?(half&&me?last.net*(me.share!=null?me.share:scale):last.net):0;
  const dayDate=last?last.date:null;
  const todayIst=new Date(Date.now()+330*60000).toISOString().slice(0,10);
  const dTodayShown=dayDate===todayIst?dToday:0;
  const money=(ih.money_in||0)+(dCap||0),value=(ih.value||0)+(dBal||0),gain=value-money;
  const today=(ih.day_chg_rs||0)+dTodayShown;
  return {I,Y,ih,yh,me,half,IK,dCap,dBal,dNet,dToday:dTodayShown,dayDate,last,money,value,gain,today};
}
function tabRow(name,t,k){const h=(t||{}).head&&sc(t.head,k);if(!h)return '';
  return `<tr><td class="l"><b>${esc(name)}</b></td><td>${rs(h.money_in)}</td><td>${rs(h.value)}</td><td class="${tone(h.gain)}">${rs(h.gain,1)} <small>${pc(h.gain_pct)}</small></td><td class="${tone(h.day_chg_rs)}">${rs(h.day_chg_rs,1)}</td></tr>`}
function draw(){
  const y=scrollY,F=figures(),{I,Y,ih,yh}=F;
  const tabs=I.tabs||{};
  const bodyInv=`<div class="tw"><table><thead><tr><th class="l">Part${F.half?' (each share, 50 %)':''}</th><th>Money put in</th><th>Value today</th><th>Gain</th><th>Today</th></tr></thead><tbody>
    ${tabRow('MIP (monthly momentum)',tabs.MIP,F.IK)}${tabRow('CANSLIM',tabs.CANSLIM,F.IK)}${tabRow('Others',tabs.OTHER,F.IK)}</tbody>
    <tfoot><tr class="tot"><td class="l">Investments total</td><td>${rs(ih.money_in)}</td><td>${rs(ih.value)}</td><td class="${tone(ih.gain)}">${rs(ih.gain,1)} <small>${pc(ih.gain_pct)}</small></td><td class="${tone(ih.day_chg_rs)}">${rs(ih.day_chg_rs,1)}</td></tr></tfoot></table></div>
    <p class="note">Data date ${fd(I.as_of)} · yearly rate (XIRR) ${pc(ih.xirr)} · started ${fd(ih.start)}. Full detail on the <a href="investments.html">Investments page</a>.</p>`;
  const strat=(Y.strategies||[]).map(s=>`<tr><td class="l">${esc(String(s.name||'').replace(/_/g,' '))}</td><td>${s.trades??'–'}</td><td class="${tone(s.net)}">${rs(s.net,1)}</td></tr>`).join('');
  const bodyDay=`<div class="tw"><table><thead><tr><th class="l">${F.half?'Each share of the account':'Whole account'}</th><th>Capital</th><th>Balance</th><th>Net P&amp;L after charges</th><th>Last day</th></tr></thead><tbody>
    <tr><td class="l"><b>Intraday trading</b></td><td>${rs(F.dCap)}</td><td>${rs(F.dBal)}</td><td class="${tone(F.dNet)}">${rs(F.dNet,1)} <small>${pc(F.dCap?100*F.dNet/F.dCap:null,true,2)}</small></td><td class="${tone(F.last&&(F.half&&F.me?F.last.net*F.me.share:F.last.net))}">${F.last?`${rs(F.half&&F.me?F.last.net*F.me.share:F.last.net,1)} <small>${fd(F.last.date)}</small>`:'–'}</td></tr></tbody></table></div>
    <p class="note">${yh.trades??0} trades closed · ${yh.wins??0} winners · ${yh.days??0} trading day${yh.days===1?'':'s'}${yh.open_positions?` · ${yh.open_positions} open now`:''} · charges so far ${rs(yh.charges)} (whole account) · account Rs 6,00,000 shared 50 / 50, ledger from ${fd(yh.start)}. Full detail on the <a href="intraday.html">Intraday page</a>.</p>
    ${strat?`<div class="tw"><table><thead><tr><th class="l">Strategy</th><th>Trades</th><th>Net P&amp;L (whole account)</th></tr></thead><tbody>${strat}</tbody></table></div>`:''}`;
  $('#main').innerHTML=`<h1>Combined</h1><p class="sub">Real money · Investments (MIP, CANSLIM, Others) and Intraday trading in one place</p>
  ${(Y.issues||[]).length||((I.warnings||[]).length)?`<div class="banner warn">${((Y.issues||[]).length+(I.warnings||[]).length)} item(s) to check on the detail pages: ${esc((Y.issues||[])[0]||(I.warnings||[])[0])}</div>`:''}
  <div class="seg" id="modes" style="margin-bottom:14px"><button data-v="whole" class="${F.half?'':'on'}">Both accounts together</button><button data-v="half" class="${F.half?'on':''}">Each share (50 %)</button></div>
  <div class="hero"><div><div class="lbl">Total value today</div><div class="big">${rs(F.value)}</div></div><div class="side"><div><span class="lbl">Gain</span><b class="${tone(F.gain)}">${rs(F.gain,1)} <small>${pc(F.money?100*F.gain/F.money:null)}</small></b></div><div><span class="lbl">Today</span><b class="${tone(F.today)}">${rs(F.today,1)}</b></div></div></div>
  <div class="tiles">${tile('Money put in',rs(F.money),`investments ${rs(ih.money_in)} + intraday ${rs(F.dCap)}`)}
  ${tile('Investments value',rs(ih.value),`<span class="${tone(ih.gain)}">${rs(ih.gain,1)} (${pc(ih.gain_pct)})</span>`)}
  ${tile('Intraday balance',rs(F.dBal),`<span class="${tone(F.dNet)}">${rs(F.dNet,1)} after charges</span>`)}
  ${tile('Today',`<span class="${tone(F.today)}">${rs(F.today,1)}</span>`,`investments ${rs(ih.day_chg_rs,1)} · intraday ${rs(F.dToday,1)}${F.dayDate&&!F.dToday?` (last day ${fd(F.dayDate)})`:''}`)}</div>
  ${sec('inv','Investments','shares and cash held in the demat account',bodyInv)}
  ${sec('day','Intraday trading','live strategies in the Fyers account',bodyDay)}
  <p class="note">Total = investments value (shares + cash) + intraday account balance. “Today” = the investments' move since the previous close + the intraday day's net P&amp;L once a trade has closed today (open intraday positions are on the Intraday page). “Each share” = 50 % of the investments and one partner's row of the intraday ledger (after the fee split); both accounts are 50 / 50. Display only: nothing here changes any ledger.</p>`;
  scrollTo(0,y);
  $('#modes').querySelectorAll('button').forEach(b=>b.onclick=()=>{mode=b.dataset.v;store.set('comb_mode',mode);draw()});
}
shell();load(true);
let lastTry=Date.now();
setInterval(()=>{if(!pass.inv||!pass.day||document.hidden)return;const gap=inMarket()?60000:300000;if(Date.now()-lastTry>=gap-500){lastTry=Date.now();load(false)}},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pass.inv&&pass.day&&lastOk&&Date.now()-lastOk>(inMarket()?60000:600000)){lastTry=Date.now();load(false)}});
})();
