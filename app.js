{
const $ = i => document.getElementById(i), main=$('main'), esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const MIN=6e4, HOUR=36e5, DAY=864e5;
const nf=(d,m=d)=>new Intl.NumberFormat('en-IN',{minimumFractionDigits:d,maximumFractionDigits:m});
const n2=nf(2), n0=nf(0);
const inr=v=>(v<=-.005?'−₹':'₹')+n2.format(Math.abs(v)), sgn=v=>(v>=.005?'+₹':v<=-.005?'−₹':'₹')+n2.format(Math.abs(v));
const big=v=>v>=1e7?n2.format(v/1e7)+' Cr':v>=1e5?n2.format(v/1e5)+' L':n0.format(v);
const pct=v=>(v>=.00005?'+':v<=-.00005?'−':'')+n2.format(Math.abs(v*100))+'%';
const cls=v=>v>.00004?'up':v<-.00004?'down':'';
const arrow=v=>v>.00004?'▲ ':v<-.00004?'▼ ':'';
const none='<span class="mute">–</span>';
const chg=v=>`<span class="chg ${cls(v)}">${arrow(v)}${pct(v)}</span>`;
const TZ='Asia/Kolkata';
const when=t=>new Date(t).toLocaleString('en-IN',{timeZone:TZ,month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const RANGES={'1D':DAY,'1W':7*DAY,'1M':30.5*DAY,'3M':91.5*DAY,'6M':183*DAY,'1Y':366*DAY};
const WORDS={'1D':'today','1W':'1 week','1M':'1 month','3M':'3 months','6M':'6 months','1Y':'1 year'};

/* ---------- market data: a bundled year of NSE closes, then live quotes on top ---------- */
let D=null, E=null, EI=null, XB=[], TWIN={}, X=[], BY={}, Q={}, IDX={}, HIST={}, dataError='';
const at=d=>Date.parse(d+'T15:30:00+05:30');
const INDEX={'Nifty 50':'NIFTY 50','Nifty Bank':'NIFTY BANK','Nifty IT':'NIFTY IT','Nifty Next 50':'NIFTY NEXT 50','Nifty Midcap 100':'NIFTY MIDCAP 100','Nifty Smallcap 100':'NIFTY SMLCAP 100','Nifty Auto':'NIFTY AUTO','Nifty Pharma':'NIFTY PHARMA','India VIX':'INDIA VIX'};
const BSEIDX=['Sensex','BSE 100','BSE 200','BSE 500'];
const isB=s=>BY[s]?.x==='B', onB=()=>ui.ex==='BSE'&&!!E, names=()=>onB()?BSEIDX.filter(k=>IDX[k]):Object.keys(INDEX);
const lab=s=>BY[s]?.x?'BSE '+BY[s].code:/^B\d{6}$/.test(s)?'BSE '+s.slice(1):s;
// BSE has no free live feed: closing prices from its daily file, keyed B<code> so they never mix with NSE quotes
async function loadBse(){
  const get=f=>fetch(`data/${f}.json`).then(r=>{if(!r.ok)throw 0;return r.json()}), twice=f=>get(f).catch(()=>new Promise(r=>setTimeout(r,800)).then(()=>get(f)));
  const [a,b]=await Promise.all([twice('bse'),twice('bse-index')]);
  a.t=a.days.map(at); a.jump=new Set(a.jump.map(k=>'B'+k)); b.t=b.days.map(at);
  const all=a.stocks.map(([code,name,nse,p,pc,o,h,l,v,val,i])=>{ const s='B'+code,n=BY[nse]; Q[s]={p,pc,o,h,l,v,val,t:a.t[i]}; if(n) TWIN[nse]=s; return BY[s]={s,code,x:'B',nse:n?nse:'',name:n?n.name:name,sector:n?n.sector:'',tier:n?n.tier:0}; });
  XB=all.filter(x=>Q[x.s].t>=a.t[Math.max(0,a.t.length-22)]); // the list shows stocks traded in the past month
  for(const k of BSEIDX){ const v=b.indices[k]; if(v) IDX[k]={p:v[v.length-1],pc:v[v.length-2],t:b.t[b.t.length-1]}; }
  EI=b; E=a;
}
// A company on both exchanges shows its NSE price on the BSE side once NSE has traded on a later day than the
// last BSE close. The quote is flagged n so every price is marked NSE; BSE's own close stays in BQ.
const BQ={};
function mirror(s){ const b=TWIN[s],q=Q[s]; if(!b||!q) return; BQ[b]??=Q[b]; if(M.dayOf(q.t)>M.dayOf(BQ[b].t)){ const {hi,lo,...r}=q; Q[b]={...r,n:true}; } else Q[b]=BQ[b]; }
const dm=t=>new Date(t).toLocaleDateString('en-IN',{timeZone:TZ,day:'numeric',month:'short',year:'numeric'});
// Live Sensex estimate: the last official close moved by the live NSE prices of its companies, by fitted weight
function estimate(){
  if(!EI) return; const W=Object.entries(EI.w||{}); if(W.length<25) return;
  const last=EI.t[EI.t.length-1], base=EI.indices.Sensex[EI.days.length-1], q=W.map(([s])=>Q[s]);
  const t=Math.max(...q.map(x=>x?.t||0)); if(M.dayOf(t)<=EI.asof||q.some(x=>!x||M.dayOf(x.t)!==M.dayOf(t)||x.f)) return;
  const f=k=>base*(1+W.reduce((m,[s,[w,c]],i)=>m+w*((q[i][k]||q[i].p)/c-1),0));
  const n={p:M.r2(f('p')),pc:base,o:M.r2(f('o')),t,est:true}; IDX.Sensex=n; tick('i:Sensex',n);
}
async function loadMarket(){
  const res=await fetch('data/market.json'); if(!res.ok) throw Error('market data'); D=await res.json(); D.t=D.days.map(at); D.it=D.idays.map(at); D.jump=new Set(D.jump);
  X=D.stocks.map(([s,name,sector,tier,p,pc,o,h,l,v,val,i])=>{ Q[s]={p,pc,o,h,l,v,val,t:D.t[i]}; return {s,name,sector,tier}; });
  BY=Object.fromEntries(X.map(x=>[x.s,x]));
  for(const [k,a] of Object.entries(D.indices)) IDX[k]={p:a[a.length-1],pc:a[a.length-2],t:D.it[D.it.length-1]};
}
const file=s=>isB(s)?'bse-'+BY[s].code%16:'h-'+s[0], T=s=>isB(s)?E.t:D.t;
const need=s=>{ const f=file(s); return HIST[f]||(HIST[f]=fetch(`data/${f}.json`).then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>HIST[f]={ready:j}).catch(()=>{HIST[f]=null})); };
const closes=s=>HIST[file(s)]?.ready?.[isB(s)?BY[s].code:s];
// daily closes for a stock, with the latest live price as the last point
const series=(arr,first,T,q)=>{ const o=arr.map((v,i)=>({t:T[first+i],v})).filter(p=>p.v!=null); const L=o[o.length-1]; if(q&&(!L||q.t>L.t-7*HOUR)){ if(L&&M.dayOf(q.t)===M.dayOf(L.t)) o.pop(); o.push({t:q.t,v:q.p}); } return o; };
const stockSeries=s=>{ const c=closes(s),q=Q[s]; return c?series(q?.f&&M.dayOf(q.t)>D.asof?c[1].map(v=>v*q.f):c[1],c[0],T(s),q):null; };
const indexSeries=k=>EI?.indices[k]?series(EI.indices[k],0,EI.t,IDX[k]):series(D.indices[k],0,D.it,IDX[k]);
const within=(o,span)=>{ if(!o||!o.length) return []; const from=o[o.length-1].t-span; let i=o.findIndex(p=>p.t>=from); return o.slice(Math.max(0,Math.min(i,o.length-2))); };
// Today's line: NSE's opening price, then every live update this app has received today
const TICKS={}, TK='multiply-ticks'; try{ const o=JSON.parse(localStorage.getItem(TK)); if(o?.d===M.dayOf(Date.now())) Object.assign(TICKS,o.T); }catch{}
const tick=(k,q)=>{ const a=TICKS[k]||(TICKS[k]=[]), z=a[a.length-1]; if(z&&M.dayOf(z.t)!==M.dayOf(q.t)) a.length=0; if(!a.length||q.t>a[a.length-1].t) a.push({t:q.t,v:q.p}); };
const saveTicks=()=>{ try{ const T={}; for(const k of ['i:Sensex',...Object.keys(INDEX).map(k=>'i:'+k),...Live.hot()]) if(TICKS[k]) T[k]=TICKS[k]; localStorage.setItem(TK,JSON.stringify({d:M.dayOf(Date.now()),T})); }catch{} };
const today=(k,q)=>{ if(!q) return []; const t=Date.parse(M.dayOf(q.t)+'T09:15:00+05:30'), a=(TICKS[k]||[]).filter(p=>p.t>t&&M.dayOf(p.t)===M.dayOf(q.t)); return [...(q.o>0?[{t,v:q.o}]:[]),...a]; };
const lastTrade=s=>{ const x=[...st.tx].reverse().find(x=>x.s===s&&x.p); return x?M.r2(st.tx.slice(st.tx.indexOf(x)+1).filter(y=>y.k==='split'&&y.s===s).reduce((p,y)=>p*y.f,x.p)):acc.pos[s]?M.r2(acc.pos[s].c/acc.pos[s].q):0; };
const px=s=>Q[s]?.p||lastTrade(s); // a held stock with no price loaded counts at its last trade, never at zero
const priceAt=(s,t)=>{ const c=closes(s); if(!c||t>=(Q[s]?.t||0)) return px(s); let v=c[1][0]; const k=(D.ca[s]||[]).reduce((m,[d,f])=>Date.parse(d+'T09:00:00+05:30')>t?m*f:m,1); for(let i=0;i<c[1].length&&T(s)[c[0]+i]<=t;i++) v=c[1][i]; return v/k; };
const splits=()=>{ if(!ready||!st.opened) return; const L=new Set([...st.tx.map(x=>x.s),...st.orders.map(o=>o.s)].filter(Boolean)); let hit=''; for(const s of L){ const c={}; for(const [d,f] of D.ca[s]||[]) c[d]=(c[d]||1)*f; if(Q[s]?.f) c[M.dayOf(Q[s].t)]??=Q[s].f; for(const [d,f] of Object.entries(c)) if(M.split(st,s,d,f,Date.now())) hit=s; } if(hit){ save(); toast(`${hit} had a split or bonus, so your shares were adjusted`); render(); } };

/* ---------- state ---------- */
let st=M.fresh(), acc=M.account(st), ready=false, loadError='', busy=false;
let ui={ex:'NSE',range:'1M',prange:'1M',idx:'Nifty 50',show:50,q:'',sector:'All NSE',sort:'val',side:'buy',type:'market',unit:'shares',amt:'',lim:'',review:false,err:'',reset:false,fund:'',fy:'all'};
let now=Date.now();
const day=s=>{const q=Q[s];return q&&q.pc?q.p/q.pc-1:0};
const total=()=>M.value(acc,px);

/* ---------- saving: private per-person record, browser copy as fallback ---------- */
let ref=null, key='multiply-in', saving=false, dirty=false, where='';
const lread=()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
const lwrite=unsynced=>{try{localStorage.setItem(key,JSON.stringify({unsynced,st}));return true}catch{return false}};
const valid=d=>d&&d.v===2&&Array.isArray(d.tx)&&Array.isArray(d.orders)&&Array.isArray(d.watch);
const adopt=d=>{ st=JSON.parse(JSON.stringify(d)); acc=M.account(st); };
const note=()=>{ $('sync').textContent = !ready?'':where==='db'?'Your account is saved privately and follows you to any device where you are signed in.':where==='local'?'Your account is saved in this browser only.':'Your account could not be saved. Changes will be lost when you close this page.'; };
async function flush(){
  if(saving){dirty=true;return} saving=true;
  do{ dirty=false;
    if(ref){ try{ await ref.set(JSON.parse(JSON.stringify(st))); where='db'; lwrite(false); }catch(e){ where=lwrite(true)?'local':'none'; } }
    else where=lwrite(true)?'local':'none';
  }while(dirty);
  saving=false; note();
}
const save=()=>{ st.rev++; acc=M.account(st); flush(); };
const needAll=()=>{ const f=new Set(Object.keys(acc.pos).concat(st.tx.map(x=>x.s)).filter(s=>s&&BY[s]&&!closes(s))); if(f.size) Promise.all([...f].map(need)).then(()=>draw()); };
const auto=()=>{ if(ready&&M.autopay(st,Date.now())){ save(); return true } };
setInterval(()=>{ if(!document.hidden&&auto()) render(); },6e4);
async function load(){
  loadError='';
  try{
    const c=window.claude, [db,user]=c?.use?await Promise.all([c.use('db'),c.use('user')]):[null,null];
    const id=user&&await user.id();
    if(id) key='multiply-in-'+id;
    const loc=lread();
    if(db&&id){
      const r=db.collection('data/users/'+id).doc('account-in');
      const snap=await Promise.race([r.get(),new Promise((_,j)=>setTimeout(()=>j(Error('timeout')),12000))]);
      if(!snap.exists&&snap.metadata?.fromCache) throw Error('offline');
      ref=r; where='db';
      const d=snap.exists?snap.data():null;
      if(loc?.unsynced&&valid(loc.st)&&(!valid(d)||loc.st.rev>d.rev)){ adopt(loc.st); flush(); }
      else if(valid(d)) adopt(d);
      r.onSnapshot(s=>{ if(!s.exists||saving) return; const d=s.data(); if(valid(d)&&d.rev>st.rev){ adopt(d); render(); Lock.sync(); } },()=>{});
    } else { where='local'; if(valid(loc?.st)) adopt(loc.st); }
    ready=true;
  }catch(e){ loadError='Your saved account did not load.'; }
  splits(); settle(); auto(); needAll(); note(); render(); Lock.sync(); if(st.opened) Lock.offer();
}

/* ---------- charts ---------- */
const tlabel=(t,span)=>new Date(t).toLocaleString('en-IN',span<=DAY?{timeZone:TZ,hour:'numeric',minute:'2-digit'}:span<=200*DAY?{month:'short',day:'numeric'}:{month:'short',year:'2-digit'});
function nice(lo,hi,n){ const raw=(hi-lo)/n||1,m=10**Math.floor(Math.log10(raw)),s=[1,2,2.5,5,10].find(k=>k*m>=raw)*m,o=[]; for(let v=Math.ceil(lo/s)*s;v<=hi;v+=s)o.push(v); return [o,s]; }
function chart(svg,{pts,span,fmt=inr,onBand,label,zero}){
  if(!svg) return;
  const W=svg.clientWidth,H=svg.clientHeight; if(!W) return;
  const ink=onBand?'#fff':'var(--teal)',txt=onBand?'#d3e8e9':'var(--mute)',grid=onBand?'#ffffff33':'var(--rule)';
  if(!pts||pts.length<2){ svg.innerHTML=`<text x="0" y="40" fill="${txt}" font-size="15">${pts?(span===DAY?'Waiting for live prices to draw today’s chart.':'There is not enough price history to draw yet.'):'Loading price history…'}</text>`; svg.onpointermove=null; return; }
  const L=pts; let lo=Math.min(...L.map(p=>p.v)),hi=Math.max(...L.map(p=>p.v));
  if(zero){lo=Math.min(lo,0);hi=Math.max(hi,0)}
  const pad=(hi-lo)*.08||Math.max(Math.abs(hi)*.01,1); lo-=pad;hi+=pad;
  const R=66,B=26,T=8,t0=L[0].t,t1=L[L.length-1].t,off=2;
  const X=t=>off+(W-R-2*off)*(t-t0)/(t1-t0||1),Y=v=>T+(H-T-B)*(1-(v-lo)/(hi-lo));
  const [tk,step]=nice(lo,hi,4),dp=step<.1?2:step<1?(step*10%1?2:1):step%1?1:0,f=nf(dp);
  let s=tk.map(v=>`<line x1="0" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${grid}"/><text x="${W-R+8}" y="${Y(v)+4}" fill="${txt}" font-size="13">${v<0?'−':''}${f.format(Math.abs(v))}</text>`).join('');
  const nx=W<520?3:5; for(let i=0;i<nx;i++){const t=t0+(t1-t0)*i/(nx-1); s+=`<text x="${X(t)}" y="${H-6}" fill="${txt}" font-size="13" text-anchor="${i?i===nx-1?'end':'middle':'start'}">${tlabel(t,span)}</text>`;}
  {
    const xy=p=>X(p.t).toFixed(1)+' '+Y(p.v).toFixed(1), gap=i=>span===DAY&&i>0&&pts[i].t-pts[i-1].t>5*MIN, d=pts.map((p,i)=>(i&&!gap(i)?'L':'M')+xy(p)).join(''), dash=pts.map((p,i)=>gap(i)?`M${xy(pts[i-1])}L${xy(p)}`:'').join(''),b=zero?0:pts[0].v;
    s+=(span===DAY?`<path d="${dash}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-dasharray="5 5" opacity=".6"/>`:`<path d="${d}L${X(t1)} ${zero?Y(0):H-B}L${X(t0)} ${zero?Y(0):H-B}Z" fill="${ink}" opacity=".1"/>`)+`<line x1="0" x2="${W-R}" y1="${Y(b)}" y2="${Y(b)}" stroke="${ink}" stroke-dasharray="2 4" opacity=".7"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(t1)}" cy="${Y(pts[pts.length-1].v)}" r="4" fill="${ink}"/>`;
  }
  s+=`<line class="x" y1="${T}" y2="${H-B}" stroke="${txt}" visibility="hidden"/>`;
  svg.innerHTML=s; svg.setAttribute('role','img'); svg.setAttribute('aria-label',label); svg.tabIndex=0;
  const line=svg.querySelector('.x'), tip=$('tip');
  const show=i=>{ if(!L.length) return; i=Math.max(0,Math.min(L.length-1,i)); svg._i=i; const p=L[i],x=X(p.t),r=svg.getBoundingClientRect();
    line.setAttribute('x1',x);line.setAttribute('x2',x);line.setAttribute('visibility','visible');
    tip.textContent=fmt(p.v)+' · '+(M.dayOf(p.t)===M.dayOf(Date.now())?when(p.t):new Date(p.t).toLocaleDateString('en-IN',{timeZone:TZ,month:'short',day:'numeric',year:'numeric'}));
    tip.style.display='block';
    tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,r.left+x-tip.offsetWidth/2))+'px'; tip.style.top=Math.max(4,r.top-tip.offsetHeight+4)+'px'; };
  const hide=()=>{svg._i=null;line.setAttribute('visibility','hidden');tip.style.display='none'};
  svg.onpointermove=svg.onpointerdown=e=>{const t=t0+(t1-t0)*(e.clientX-svg.getBoundingClientRect().left-off)/(W-R-2*off);let b=0;L.forEach((p,i)=>{if(Math.abs(p.t-t)<Math.abs(L[b].t-t))b=i});show(b)};
  svg.onpointerleave=svg.onblur=hide;
  svg.onkeydown=e=>{const d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();show((svg._i??L.length-1)+d)}};
  if(svg._i!=null) show(svg._i);
}
const range=s=>{const q=Q[s];if(!q||!(q.h>q.l))return '<span class="mute">–</span>';const k=v=>Math.max(0,Math.min(100,100*(v-q.l)/(q.h-q.l)));return `<span class="dr" title="Low ${n2.format(q.l)}, high ${n2.format(q.h)}"><i style="left:${k(q.p)}%"></i></span>`};
const seg=(name,opts,val)=>`<div class="seg" role="group">${opts.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${v===val}">${l}</button>`}).join('')}</div>`;

/* ---------- live values, refreshed each tick without rebuilding the page ---------- */
const LIVE={
  p:s=>inr(px(s)), c:s=>(Q[s]?.n?'<span class="mute">NSE</span> ':'')+(Q[s]?.pc?chg(day(s)):none),
  idx:()=>n2.format(IDX[ui.idx].p),
  idxc:k=>{const q=IDX[k||ui.idx],d=q.p-q.pc;return `<span class="chg">${arrow(d/q.pc)}${n2.format(Math.abs(d))} (${pct(d/q.pc)})</span>`},
  idxn:()=>{const q=IDX[ui.idx];return q.est?Live.trading()?'today, live estimate':'today, estimated':true?`on ${new Date(q.t).toLocaleDateString('en-IN',{timeZone:TZ,day:'numeric',month:'short'})}`:'today'},
  idxp:k=>n2.format(IDX[k].p), r:s=>range(s), status:()=>status(),
  hv:s=>inr((acc.pos[s]?.q||0)*px(s)),
  hg:s=>{const p=acc.pos[s];if(!p)return'';const g=M.r2(p.q*px(s)-p.c);return `<span class="${cls(g)}">${sgn(g)} <small>${pct(g/(p.c||1))}</small></span>`},
  total:()=>inr(total()),
  gain:()=>{const g=M.r2(total()-acc.dep);return arrow(g)+sgn(g)+(acc.dep>0?` (${pct(g/acc.dep)})`:'')},
  unreal:()=>sgn(M.r2(Object.entries(acc.pos).reduce((v,[s,p])=>v+p.q*px(s)-p.c,0))),
  inv:()=>inr(total()-acc.cash),
  est:()=>{const o=order();return `<div><dt>${ui.type==='market'?'Market price':ui.type==='limit'?'Limit price':'Stop price'}</dt><dd>${inr(o.px||0)}</dd></div><div><dt>Shares</dt><dd>${n0.format(o.q||0)}</dd></div><div><dt>${ui.side==='buy'?'Estimated cost':'Estimated proceeds'}</dt><dd>${inr((o.q||0)*(o.px||0))}</dd></div><div><dt>Brokerage and taxes</dt><dd>Not included</dd></div>`},
  t:s=>when(Q[s]?.t||0),
  dist:a=>{const [s,p]=a.split('|');return pct(p/px(s)-1)}
};
const live=(k,a='')=>`<span data-live="${k}" data-a="${esc(a)}"${NUM[k]?` data-n="${NUM[k](a)??''}"`:''}>${LIVE[k](a)}</span>`;

/* ---------- views ---------- */
const view=()=>{const h=location.hash.slice(1),m=h.match(/^stock-(.+)$/);if(m){const s=m[1].replace(/-and-/g,'&').replace(/--/g,'-');if(BY[s])return{v:'stock',s}}return['portfolio','orders','account','money','autopay','pledge','reports','details','alerts','invite','help'].includes(h)?{v:h}:{v:'markets'}};
const link=s=>'stock-'+s.replace(/-/g,'--').replace(/&/g,'-and-');
const star=s=>{const on=st.watch.includes(s);return `<button class="star" data-act="star" data-s="${s}" aria-pressed="${on}" aria-label="${on?'Remove':'Add'} ${lab(s)} ${on?'from':'to'} watchlist"><svg width="20" height="20" viewBox="0 0 24 24"><path d="m12 3 2.7 5.9 6.3.7-4.700 4.300 1.300 6.300L12 17l-5.600 3.200 1.300-6.300L3 9.600l6.300-.7z" fill="${on?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>`};
const opener=()=>loadError?`<p>${loadError}</p><div class="choices"><button class="btn" data-act="retry">Try again</button></div>`:!ready?'<p>Loading your account…</p>':`<p>Pick your virtual starting balance. You can add or withdraw cash later.</p><div class="choices">${[1e5,5e5,1e6].map(v=>`<button class="btn" data-act="open" data-v="${v}">Start with ₹${n0.format(v)}</button>`).join('')}</div>`;

const SORT={val:(a,b)=>(Q[b.s]?.val||0)-(Q[a.s]?.val||0),up:(a,b)=>day(b.s)-day(a.s),down:(a,b)=>day(a.s)-day(b.s),price:(a,b)=>px(b.s)-px(a.s),name:(a,b)=>a.name.localeCompare(b.name)};
function rows(){
  const q=ui.q.trim().toLowerCase(),f=ui.sector;
  let L=(onB()?XB:X).filter(x=>(f==='All NSE'||(f==='Watchlist'?st.watch.includes(x.s):f==='Nifty 50'?x.tier===2:f==='Nifty 500'?x.tier>0:x.sector===f))&&(!q||(x.s+' '+(x.nse||'')+' '+x.name+' '+x.sector).toLowerCase().includes(q))).sort(SORT[ui.sort]);
  if(q) { const k=x=>x.s.toLowerCase()===q||String(x.code)===q||x.nse?.toLowerCase()===q?0:x.s.toLowerCase().startsWith(q)||x.name.toLowerCase().startsWith(q)?1:2; L.sort((a,b)=>k(a)-k(b)); }
  const n=L.length; L=L.slice(0,ui.show);
  $('count')&&($('count').textContent=n?`Showing ${n0.format(L.length)} of ${n0.format(n)}`:'');
  $('more')&&($('more').hidden=n<=ui.show);
  return L.map(x=>`<tr data-go="${esc(x.s)}"><td class="st">${star(x.s)}</td><td class="l"><a href="#${link(x.s)}">${esc(x.name)}<small>${x.x?x.code+(x.nse?', '+esc(x.nse):', only on BSE'):esc(x.s)}</small></a></td><td class="l hide-m mute">${esc(x.sector)}</td><td class="hide-s">${live('r',x.s)}</td><td>${live('p',x.s)}<small>${live('c',x.s)}</small></td></tr>`).join('')||`<tr><td class="l" colspan="5" style="white-space:normal">${f==='Watchlist'&&!q?'Your watchlist is empty. Star a stock to add it.':'No stocks match. Try another name, symbol or filter.'}</td></tr>`;
}
// the last stocks opened in this browser, newest first; a company on both exchanges counts once
const RK='multiply-recent'; let recent=[]; try{ const a=JSON.parse(localStorage.getItem(RK)); if(Array.isArray(a)) recent=a.filter(s=>typeof s==='string'); }catch{}
const co=s=>BY[s]?.nse||s;
const viewed=s=>{ if(recent[0]===s) return; recent=[s,...recent.filter(r=>co(r)!==co(s))].slice(0,10); try{localStorage.setItem(RK,JSON.stringify(recent))}catch{} };
const recents=()=>{ const L=recent.filter(s=>BY[s]&&Q[s]?.p).slice(0,5); return L.length?`<section id="recent"><h2>Recently viewed</h2><div class="five">${L.map(s=>`<a href="#${link(s)}"><span>${esc(BY[s].name)}</span><span>${live('p',s)}<br>${live('c',s)}</span></a>`).join('')}</div></section>`:''; };
/* ---------- account pages ---------- */
const SHARE=location.href.split('#')[0];
const FAQ=[
  ['Is any real money used?','No. Prices are real, but the money, shares and orders are virtual. Nothing reaches an exchange, a bank or UPI.'],
  ['Are the prices live?','No. This site shows closing prices, updated each trading day after the market closes.'],
  ['When is the market open?','Monday to Friday, 9:15 am to 3:30 pm India time, except exchange holidays.'],
  ['Why did my limit or stop order not fill?','Orders are checked when you open this site, against the latest trading day’s prices. Days you skipped are not checked.'],
  ['I forgot my PIN','On the PIN page, tap Forgot PIN and ask for a new one. You can set it 24 hours later, and your holdings stay as they are.'],
  ['How do I start again?','On Portfolio, scroll to Virtual cash and choose Reset account. This erases holdings, orders and history.']];
const ic=d=>`<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON={back:ic('M20 12H4M10 6l-6 6 6 6'),bell:ic('M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21.5h4M12 5V3'),gear:ic('M4 7h8M18 7h2M4 17h2M12 17h8M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5'),wallet:ic('M4 5h14v3M4 5v14h16V8H4M20 11.5h-5v4h5'),bolt:ic('M7 3h14v14H7zM3 7v14h14M14.5 5.5 12 10.5h4L13.5 15'),orders:ic('M5 3h14v18l-2.3-1.5L14.300 21 12 19.500 9.700 21l-2.400-1.500L5 21zM8.500 8h7M8.500 12h7M8.500 16h4'),report:ic('M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'),upi:ic('M5 4l7 8-7 8zM12 4l7 8-7 8'),person:ic('M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.500 20.500c0-8 15-8 15 0z'),bank:ic('M3 9l9-6 9 6zM5.500 12v5M10 12v5M14 12v5M18.500 12v5M3 20.500h18'),heart:ic('M12 20.500C-1 12 6.500 1.500 12 7.500 17.500 1.500 25 12 12 20.500z'),help:ic('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.500 9.500c0-3.500 5-3.200 5 0 0 2-2.500 2-2.500 4M12 16.800v.1')};
const who=()=>(st.name||st.pin?.name||'').trim();
const alerts=()=>st.tx.filter(x=>x.k==='split'||x.o==='auto'||x.o==='limit'||x.o==='stop').reverse();
const unread=()=>alerts().filter(x=>x.t>(st.seen||0)).length;
const fy=t=>{ const [y,m]=M.dayOf(t).split('-').map(Number), a=m<4?y-1:y; return `FY ${a}-${String(a+1).slice(2)}`; };
const sub=(t,p)=>`<div class="band"><div class="wrap narrow"><div class="abar"><a class="ib" href="#account" aria-label="Back to account">${ICON.back}</a></div><h1>${t}</h1>${p?`<p class="sub" style="margin-top:8px">${p}</p>`:''}</div></div><div class="wrap narrow">${ready?'':'<p class="mute" style="padding-top:16px">Loading your account…</p>'}`;
const fundform=()=>`<form class="funds" id="fundform"><label>Amount in rupees<input id="fund" inputmode="decimal" autocomplete="off" value="${esc(ui.fund)}" placeholder="10000"></label><button class="btn" type="submit" data-k="add">Add cash</button><button class="btn line" type="submit" data-k="out">Withdraw</button></form><p class="err" id="funderr" role="alert"></p>`;
const cashrows=()=>st.tx.filter(x=>x.k==='cash').reverse().slice(0,30).map(x=>`<div class="prow"><span>${x.o==='auto'?'AutoPay':x.a>=0?'Added':'Withdrawn'}<small>${when(x.t)}</small></span><b>${sgn(x.a)}</b></div>`).join('')||'<p class="empty">Nothing yet.</p>';
const clip=async(rows,msg)=>{ const q=v=>/[",\n]/.test(v=String(v))?`"${v.replace(/"/g,'""')}"`:v; try{await navigator.clipboard.writeText(rows.map(r=>r.map(q).join(',')).join('\n'));toast(msg)}catch{toast('Copying was blocked by your browser.')} };
const pinbox=()=>!Lock.can?'':`<h2 style="margin-top:28px">App PIN</h2><p class="mute" style="margin:6px 0 12px">${st.pin?'Multiply asks for your PIN every time you open it or come back to it.':'Ask for a 4-digit PIN each time Multiply opens.'}</p><div class="choices">${st.pin?'<button class="btn small" data-act="locknow">Lock now</button><button class="btn line small" data-act="pinchange">Change PIN</button><button class="btn line small" data-act="pinoff">Turn off PIN</button>':'<button class="btn line small" data-act="pinset">Set a PIN</button>'}</div>`;
const top3=()=>{const N=(onB()?XB:X).filter(x=>x.tier>0&&Q[x.s]?.p);return [['Top gainers','up'],['Top losers','down'],['Most traded by value','val']].map(([t,k])=>`<div><h2>${t}</h2>${[...N].sort(SORT[k]).slice(0,5).map(x=>`<a href="#${link(x.s)}"><span>${esc(x.name)}</span><span>${live('p',x.s)}<br>${live('c',x.s)}</span></a>`).join('')}</div>`).join('')};
const clock=t=>new Date(t).toLocaleTimeString('en-IN',{timeZone:TZ,hour:'numeric',minute:'2-digit'});
const asof=()=>Object.values(IDX).reduce((m,q)=>Math.max(m,q.t||0),0);
function status(){
  const w=view();
  if(w.v==='stock'?isB(w.s):w.v==='markets'&&onB()){
    const on=Live.state==='live'&&M.isOpen(Date.now()), close=dm(E.t[E.t.length-1]);
    if(w.v==='stock'&&Q[w.s].n) return `<b>${on?'Live NSE price.':'Latest NSE price.'}</b> BSE last closed at ${inr(BQ[w.s].p)} on ${dm(BQ[w.s].t)}.`;
    if(w.v==='markets'&&M.dayOf(asof())>E.asof&&Object.keys(BQ).some(b=>Q[b].n)) return `<b>${on?'Live':'Latest'} NSE prices, marked NSE,</b> for companies on both exchanges. Companies only on BSE show closing prices from ${close}.`;
    if(w.v==='stock'&&!BY[w.s].nse) return `<b>BSE closing price from ${dm(Q[w.s].t)}.</b> This company is only on BSE, so its price updates each trading day after the market closes.`;
    return `<b>BSE closing prices from ${close}.</b> Updated each trading day after the market closes.`;
  }
  const o=M.isOpen(Date.now())&&M.dayOf(asof())===M.dayOf(Date.now()), t=when(asof());
  const ago=Math.max(0,Math.round((Date.now()-Live.at)/1000));
  return ({live:o?`<i class="dot"></i><b>Live.</b> Updates by itself. Last checked ${ago<60?ago+' seconds':Math.round(ago/60)+' minutes'} ago, NSE price time ${clock(asof())}.`:`<b>Market closed.</b> NSE prices as of ${t}. Updates start by themselves when it opens.`,connecting:`<b>Connecting to NSE…</b> Showing prices from ${t}.`,error:`<b>NSE did not answer.</b> Showing prices from ${t}. Trying again shortly.`,off:`<b>NSE closing prices from ${t}.</b> Updated each trading day after the market closes.`})[Live.state];
}
const copyrow=(l,v)=>`<div class="copy"><span>${l}</span><code>${v}</code><button class="btn line small" data-act="copy" data-v="${v}">Copy</button></div>`;
const statusbar=()=>`<div class="status"><div class="wrap"><p>${live('status')}</p><div></div></div></div>`;
const DAYNOTE='Today’s opening price, then each live update received while this app is open. Dashed where the app was closed and has no prices.';
const perf=s=>{ const q=Q[s]||{},S=stockSeries(s),yr=S?within(S,366*DAY).map(p=>p.v):[],lo=q.lo||Math.min(...yr),hi=q.hi||Math.max(...yr);
  const bar=(l,h,a,b)=>h>l?`<div class="rng"><span>${a}<b>${inr(l)}</b></span><span class="dr"><i style="left:${Math.max(0,Math.min(100,100*(q.p-l)/(h-l)))}%"></i></span><span>${b}<b>${inr(h)}</b></span></div>`:'';
  return `${bar(q.l,q.h,"Day's low","Day's high")}${yr.length||q.hi?bar(lo,hi,'52-week low','52-week high'):''}
  <dl class="stats">${[['Open',q.o?inr(q.o):'–'],['Previous close',q.pc?inr(q.pc):'–'],['Volume',big(q.v||0)],['Traded value','₹'+n2.format(q.val||0)+' Cr']].map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}${['1M','3M','6M','1Y'].map(k=>{const w=S?within(S,RANGES[k]):[],full=w.length>1&&w[w.length-1].t-w[0].t>RANGES[k]*.9&&!w.some((p,i)=>i&&(p.v/w[i-1].v<.7||p.v/w[i-1].v>1.45));return `<div><dt>${WORDS[k]} return</dt><dd>${full?chg(w[w.length-1].v/w[0].v-1):'–'}</dd></div>`}).join('')}</dl>`; };
const V={
  markets(){
    if(!names().includes(ui.idx)) ui.idx=names()[0]; const B=onB(), inds=[...new Set(X.map(x=>x.sector).filter(Boolean))].sort();
    return `<div class="band"><div class="wrap">${E?`<div class="ex">${seg('ex',[['NSE','NSE'],['BSE','BSE']],B?'BSE':'NSE')}</div>`:''}<div class="lead"><div><h1>${ui.idx}</h1><p class="big">${live('idx')}</p><p class="sub">${live('idxc')} ${live('idxn')}</p></div>${seg('range',ranges(),rng())}</div><svg class="chart" id="cv"></svg>${false?`<p class="sub" style="font-size:14px">During market hours the Sensex here is an estimate, worked out from the live NSE prices of its companies. Checked against five days of real Sensex data, it stayed within 0.1%. The actual close replaces it after the market closes.</p>`:''}${rng()==='1D'?`<p class="sub" style="font-size:14px">${DAYNOTE}</p>`:''}
    <div class="ix" role="group" aria-label="Indices">${names().map(k=>`<button type="button" data-set="idx" data-v="${k}" aria-pressed="${k===ui.idx}"><span>${k}</span><b>${live('idxp',k)}</b>${live('idxc',k)}</button>`).join('')}</div></div></div>
    ${statusbar()}
    ${st.opened?'':`<section style="background:var(--soft)"><div class="wrap"><h2>Open your practice account</h2>${opener()}</div></section>`}
    <div class="wrap">${recents()}<section class="three" id="top3"${recent.some(s=>BY[s]&&Q[s]?.p)?' style="border-top:1px solid var(--rule)"':''}>${top3()}</section>
    <section style="border-top:1px solid var(--rule)"><div class="bar"><h2>All ${B?'BSE':'NSE'} stocks</h2><div class="tools"><input id="q" type="search" placeholder="Search ${n0.format((B?XB:X).length)} companies" aria-label="Search stocks" value="${esc(ui.q)}"><select id="sector" aria-label="Filter">${['All NSE','Watchlist','Nifty 50','Nifty 500',...inds].map(x=>`<option value="${esc(x)}"${x===ui.sector?' selected':''}>${B&&x==='All NSE'?'All BSE':esc(x)}</option>`).join('')}</select><select id="sort" aria-label="Sort">${[['val','Most traded'],['up','Gainers'],['down','Losers'],['price','Price'],['name','Name']].map(([v,l])=>`<option value="${v}"${v===ui.sort?' selected':''}>${l}</option>`).join('')}</select></div></div>
    <table><thead><tr><th class="st"></th><th class="l">Company</th><th class="l hide-m">Industry</th><th class="hide-s">Day's low to high</th><th>Price</th></tr></thead><tbody id="rows"></tbody></table>
    <div class="bar" style="margin-top:14px"><p class="mute" id="count"></p><button class="btn line" id="more" data-act="more">Show 50 more</button></div></section></div>`;
  },
  stock({s}){
    need(s).then?.(()=>{ if(view().s===s&&!$('perf').dataset.done) { $('perf').innerHTML=perf(s); $('perf').dataset.done=1; draw(); } });
    const x=BY[s],q=Q[s]||{},p=acc.pos[s],oo=st.orders.filter(o=>o.s===s);
    return `${statusbar()}<div class="wrap"><a class="back" href="#markets">Back to all stocks</a><div class="two"><div><div class="head"><div><h1>${esc(x.name)}</h1><p class="mute">${x.x?'BSE: '+x.code:'NSE: '+esc(s)}${x.sector?', '+esc(x.sector):''}</p></div>${star(s)}</div>${x.nse||TWIN[s]?`<div class="seg" style="margin-top:8px"><a href="#${link(x.nse||s)}"${x.x?'':' aria-current="true"'}>NSE</a><a href="#${link(TWIN[s]||s)}"${x.x?' aria-current="true"':''}>BSE</a></div>`:''}
    <div class="lead" style="margin-top:12px"><div><p class="price">${live('p',s)}</p><p>${live('c',s)} <span class="mute">on the day, as of ${live('t',s)}</span></p></div>${seg('range',ranges(),rng())}</div>
    <svg class="chart" id="cv"></svg><p class="mute" style="font-size:14px">${rng()==='1D'?DAYNOTE:(x.x?'Daily BSE closing prices':'Daily closing prices')+', adjusted for splits and bonuses.'+(Q[s]?.n?' The last point is the NSE price.':'')+((x.x?E:D).jump.has(s)?' This chart includes a large jump with no published adjustment, such as a split, bonus or demerger, so returns across it are left out.':'')}</p>
    <div id="perf"${closes(s)?' data-done="1"':''}>${perf(s)}</div>
    ${p?`<section><h2>Your position</h2><dl class="stats"><div><dt>Shares</dt><dd>${n0.format(p.q)}</dd></div><div><dt>Average cost</dt><dd>${inr(p.c/p.q)}</dd></div><div><dt>Value</dt><dd>${live('hv',s)}</dd></div><div><dt>Profit</dt><dd>${live('hg',s)}</dd></div></dl></section>`:''}
    ${oo.length?`<section><h2>Open orders</h2>${orders(oo)}</section>`:''}</div>
    <aside class="ticket" id="ticket">${ticket(s)}</aside></div><div style="height:32px"></div></div>`;
  },
  portfolio(){
    if(!st.opened) return `<div class="band"><div class="wrap"><h1>Open your practice account</h1><div style="margin-top:14px">${opener()}</div></div></div>${st.pin?`<div class="wrap" style="padding-bottom:32px">${pinbox()}</div>`:''}`;
    const H=Object.keys(acc.pos).sort((a,b)=>acc.pos[b].q*px(b)-acc.pos[a].q*px(a)),tot=total();
    const sec={[acc.cash<0?'Cash used from pledge':'Cash']:acc.cash}; H.forEach(s=>{const k=BY[s]?.sector||'Other';sec[k]=(sec[k]||0)+acc.pos[s].q*px(s)});
    return `<div class="band"><div class="wrap"><div class="lead"><div><h1>Portfolio</h1><p class="big">${live('total')}</p><p class="sub">${live('gain')} total profit</p></div>${seg('prange',['1W','1M','3M','1Y'],ui.prange)}</div><svg class="chart" id="cv"></svg><p class="sub" style="font-size:14px">Profit over time, not counting cash you added or withdrew. Brokerage, taxes and dividends are not included.</p>
    <dl class="stats"><div><dt>Invested</dt><dd>${live('inv')}</dd></div><div><dt>Cash</dt><dd>${inr(acc.cash)}</dd></div><div><dt>Unrealized profit</dt><dd>${live('unreal')}</dd></div><div><dt>Realized profit</dt><dd>${sgn(acc.real)}</dd></div></dl></div></div>${statusbar()}
    <div class="wrap"><section><h2>Holdings</h2>${H.some(s=>!Q[s]?.p)?`<p class="mute">No current price loaded for ${H.filter(s=>!Q[s]?.p).map(s=>esc(lab(s))).join(', ')}. Shown at the last price you traded. Reload the page to try again.</p>`:''}${H.length?`<table class="stack"><thead><tr><th class="l">Company</th><th>Shares</th><th>Average cost</th><th>Price</th><th>Value</th><th>Profit</th></tr></thead><tbody>${H.map(s=>{const p=acc.pos[s];return `<tr data-go="${s}"><td class="l" data-l="Company"><a href="#${link(s)}">${esc(BY[s]?.name||s)}<small>${esc(lab(s))}</small></a></td><td data-l="Shares">${n0.format(p.q)}</td><td data-l="Average cost">${inr(p.c/p.q)}</td><td data-l="Price">${live('p',s)}</td><td data-l="Value">${live('hv',s)}</td><td data-l="Profit">${live('hg',s)}</td></tr>`}).join('')}</tbody></table>`:`<p class="empty">You do not own any stocks yet.</p><a class="btn" href="#markets">Browse markets</a>`}</section>
    <section style="border-top:1px solid var(--rule)"><h2>Where your money is</h2><div class="alloc">${Object.entries(sec).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div><span>${k}</span><i style="width:${tot>0?Math.max(0,100*v/tot):0}%"></i><span>${nf(1).format(tot>0?100*v/tot:0)}%</span></div>`).join('')}</div></section>
    <section style="border-top:1px solid var(--rule)"><h2>Virtual cash</h2>${fundform()}
    <div class="choices">${ui.reset?'<span style="align-self:center">Erase all holdings, orders and history?</span><button class="btn" data-act="doreset">Reset account</button><button class="btn line" data-act="noreset">Keep it</button>':'<button class="btn line small" data-act="reset">Reset account</button>'}</div>${pinbox()}</section></div>`;
  },
  account(){
    const n=who(), u=unread(), row=(k,href,t,sub='',btn='')=>`<div class="arow"><a href="#${href}">${ICON[k]}<span>${t}${sub?`<small>${sub}</small>`:''}</span></a>${btn}</div>`;
    return `<div class="band"><div class="wrap narrow"><div class="abar"><a class="ib" href="#markets" aria-label="Back to Explore">${ICON.back}</a><span></span><a class="ib" href="#alerts" aria-label="Notifications${u?`, ${u} new`:''}">${ICON.bell}${u?'<i class="new"></i>':''}</a><a class="ib" href="#details" aria-label="Settings">${ICON.gear}</a></div><h1>${n?esc(n):'Your account'}</h1><p class="sub" style="margin-top:6px">Practice account. All money here is virtual.</p></div></div>
    <div class="wrap narrow alist">${st.opened?`${row('wallet','money',inr(acc.free),'Stocks buying power','<a class="btn small line" href="#money">Add money</a>')}
    ${row('bolt','pledge',inr(acc.margin),'Instant trade balance, from pledged shares','<a class="btn small line" href="#pledge">Pledge</a>')}`:`<section><h2>Open your practice account</h2>${opener()}</section>`}
    ${row('orders','orders','Orders')}${row('report','reports','Reports')}${row('upi','money','UPI','Add or withdraw virtual money')}${row('person','details','Account details')}${row('bank','autopay','Banks and AutoPay',st.auto?`${inr(st.auto.a)} on day ${st.auto.day} of each month`:'')}${row('heart','invite','Refer and invite')}${row('help','help','Help and support')}</div>`;
  },
  money(){
    if(!st.opened) return V.portfolio();
    return sub('UPI and money','Practice UPI. No real payment is made, so never enter a real UPI ID, UPI PIN or card number in this app.')+`<section><dl class="rows"><div><dt>Buying power</dt><dd>${inr(acc.free)}</dd></div><div><dt>Can be withdrawn</dt><dd>${inr(acc.out)}</dd></div></dl><div class="choices">${[1e4,5e4,1e5,5e5].map(v=>`<button class="btn line small" data-act="chip" data-v="${v}">₹${n0.format(v)}</button>`).join('')}</div>${fundform()}</section>
    <section style="border-top:1px solid var(--rule)"><h2>Money in and out</h2>${cashrows()}</section></div>`;
  },
  autopay(){
    if(!st.opened) return V.portfolio(); const u=st.auto;
    return sub('Banks and AutoPay','Your practice bank is virtual. No real bank account is linked, and nothing is ever taken from one.')+`<section><h2>Monthly AutoPay</h2><p class="mute" style="margin-top:6px">${u?`${inr(u.a)} is added on day ${u.day} of each month. Next on ${dm(u.next)}.`:'Add virtual money by itself every month, like a salary or SIP.'}</p>
    <form class="funds" id="autoform"><label>Amount each month<input id="aamt" inputmode="decimal" autocomplete="off" placeholder="10000" value="${u?u.a:''}"></label><label>Day of the month<select id="aday">${Array.from({length:28},(_,i)=>`<option${(u?.day||1)===i+1?' selected':''}>${i+1}</option>`).join('')}</select></label><button class="btn" type="submit">${u?'Update AutoPay':'Start AutoPay'}</button>${u?'<button class="btn line" type="button" data-act="autooff">Stop AutoPay</button>':''}</form><p class="err" id="aerr" role="alert"></p><p class="mute" style="font-size:14px">If the app is closed that day, the money is added when you next open it.</p></section></div>`;
  },
  pledge(){
    if(!st.opened) return V.portfolio(); const H=Object.keys(acc.pos), P=Object.entries(st.pledge||{});
    return sub('Pledge shares','Lock shares you own to get half their value as extra buying power. This is a simplified practice rule with no interest. Real brokers set a different rate for each stock, and charge fees.')+`<section><dl class="rows"><div><dt>Instant trade balance</dt><dd>${inr(acc.margin)}</dd></div><div><dt>Total buying power</dt><dd>${inr(acc.free)}</dd></div></dl></section>
    ${P.length?`<section style="border-top:1px solid var(--rule)"><h2>Pledged</h2>${P.map(([s,g])=>`<div class="prow"><span>${esc(BY[s]?.name||s)}<small>${n0.format(g.q)} shares, ${inr(g.m)} credit</small></span><button class="btn line small" data-act="unpledge" data-s="${esc(s)}">Release</button></div>`).join('')}</section>`:''}
    <section style="border-top:1px solid var(--rule)"><h2>Shares you can pledge</h2>${H.filter(s=>canSell(s)>0).map(s=>`<form class="prow plform" data-s="${esc(s)}"><span>${esc(BY[s]?.name||s)}<small>${n0.format(canSell(s))} free at ${live('p',s)}</small></span><input inputmode="numeric" autocomplete="off" aria-label="Shares of ${esc(BY[s]?.name||s)} to pledge" value="${canSell(s)}"><button class="btn small" type="submit">Pledge</button></form>`).join('')||`<p class="empty">${H.length?'All your shares are pledged or held for open orders.':'Buy some shares first, then you can pledge them.'}</p>`}<p class="err" id="perr" role="alert">${esc(ui.err)}</p><p class="mute" style="font-size:14px">Pledged shares cannot be sold until you release them. The credit cannot be withdrawn.</p></section></div>`;
  },
  reports(){
    if(!st.opened) return V.portfolio();
    const G=M.gains(st), Y=[...new Set(G.map(g=>fy(g.t)))].sort().reverse(); if(ui.fy!=='all'&&!Y.includes(ui.fy)) ui.fy='all';
    const L=G.filter(g=>ui.fy==='all'||fy(g.t)===ui.fy), by={}; for(const g of L){ const b=by[g.s]||={q:0,a:0,g:0}; b.q+=g.q; b.a+=g.a; b.g=M.r2(b.g+g.g); }
    const sum=L.reduce((v,g)=>M.r2(v+g.g),0), H=Object.keys(acc.pos);
    return sub('Reports','Brokerage, taxes and dividends are not included. This is practice data, so do not use it for a tax return.')+`<section><div class="bar"><h2>Profit and loss on sales</h2><button class="btn line small" data-act="plcsv">Copy as CSV</button></div>${Y.length?seg('fy',[['all','All'],...Y.map(y=>[y,y])],ui.fy):''}
    ${L.length?`<p class="price ${cls(sum)}" style="margin-top:10px">${sgn(sum)}</p><table class="stack"><thead><tr><th class="l">Company</th><th>Shares sold</th><th>Sold for</th><th>Profit</th></tr></thead><tbody>${Object.entries(by).sort((a,b)=>b[1].g-a[1].g).map(([s,b])=>`<tr><td class="l" data-l="Company">${esc(BY[s]?.name||s)}</td><td data-l="Shares sold">${n0.format(b.q)}</td><td data-l="Sold for">${inr(b.a)}</td><td data-l="Profit"><span class="${cls(b.g)}">${sgn(b.g)}</span></td></tr>`).join('')}</tbody></table>`:'<p class="empty">You have not sold any shares yet.</p>'}</section>
    <section style="border-top:1px solid var(--rule)"><div class="bar"><h2>Holdings statement</h2>${H.length?'<button class="btn line small" data-act="holdcsv">Copy as CSV</button>':''}</div><dl class="rows"><div><dt>Companies held</dt><dd>${H.length}</dd></div><div><dt>Invested at cost</dt><dd>${inr(H.reduce((v,s)=>v+acc.pos[s].c,0))}</dd></div><div><dt>Value now</dt><dd>${live('inv')}</dd></div><div><dt>Unrealized profit</dt><dd>${live('unreal')}</dd></div></dl></section>
    <section style="border-top:1px solid var(--rule)"><div class="bar"><h2>All transactions</h2><button class="btn line small" data-act="csv">Copy as CSV</button></div><p class="mute">${n0.format(st.tx.length)} entries. <a href="#orders">See orders and activity</a></p></section></div>`;
  },
  details(){
    return sub('Account details','')+`<section><form class="funds" id="nameform"><label>Your name<input id="uname" maxlength="40" autocomplete="given-name" value="${esc(who())}"></label><button class="btn" type="submit">Save name</button></form>
    <dl class="rows" style="margin-top:20px"><div><dt>Account type</dt><dd>Practice, virtual money</dd></div>${st.opened?`<div><dt>Opened</dt><dd>${dm(st.opened)}</dd></div><div><dt>Money added, less withdrawn</dt><dd>${inr(acc.dep)}</dd></div><div><dt>Account value</dt><dd>${live('total')}</dd></div><div><dt>Companies held</dt><dd>${Object.keys(acc.pos).length}</dd></div>`:''}</dl><p class="mute" style="font-size:14px;margin-top:12px">Only your name is asked for. Multiply never needs your PAN, Aadhaar, bank details or a Groww login.</p></section><section style="border-top:1px solid var(--rule);padding-top:0">${pinbox()}</section></div>`;
  },
  alerts(){
    const L=alerts(), s0=st.seen||0;
    return sub('Notifications','')+`<section>${L.length?L.slice(0,50).map(x=>`<div class="prow"><span>${x.k==='split'?`${esc(lab(x.s))} had a split or bonus, and your shares were adjusted`:x.k==='cash'?`AutoPay added ${inr(x.a)}`:`Your ${x.o} order filled: ${x.k==='buy'?'bought':'sold'} ${n0.format(x.q)} ${esc(lab(x.s))} at ${inr(x.p)}`}<small>${when(x.t)}</small></span>${x.t>s0?'<b class="tagnew">New</b>':''}</div>`).join(''):'<p class="empty">Nothing yet. Filled limit and stop orders, splits and AutoPay deposits appear here.</p>'}</section></div>`;
  },
  invite(){
    return sub('Refer and invite','Send this link to friends or family. Each person gets their own practice account, and nobody can see yours. There is no referral reward.')+`<section>${copyrow('Link',SHARE)}</section></div>`;
  },
  help(){
    return sub('Help and support','Answers to common questions. Multiply is a practice app, so it has no support line.')+`<section class="faq">${FAQ.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section></div>`;
  },
  orders(){
    if(!st.opened) return V.portfolio();
    const T=[...st.tx].reverse().slice(0,200);
    return `<div class="band"><div class="wrap"><h1>Orders and activity</h1><p class="sub" style="margin-top:8px">Limit and stop orders stay open until they fill or you cancel them. Orders are checked whenever you open this app, using that day's prices. When you come back, that day’s high and low count too, but days you skipped do not.</p></div></div>
    <div class="wrap"><section><h2>Open orders</h2>${st.orders.length?orders(st.orders):'<p class="empty">No open orders. Choose Limit or Stop on a stock to set one.</p>'}</section>
    <section style="border-top:1px solid var(--rule)"><div class="bar"><h2>History</h2><button class="btn line small" data-act="csv">Copy as CSV</button></div><table class="stack"><thead><tr><th class="l">Activity</th><th class="l">Time</th><th>Shares</th><th>Price</th><th>Amount</th></tr></thead><tbody>${T.map(x=>`<tr><td class="l" data-l="Activity"><b>${x.k==='split'?`Split or bonus, ${esc(x.s)}`:x.k==='cash'?(x.a>=0?'Cash added':'Cash withdrawn'):`${x.k==='buy'?'Bought':'Sold'} ${esc(lab(x.s))}`}</b></td><td class="l" data-l="Time">${when(x.t)}</td><td data-l="Shares">${x.q?n0.format(x.q):'–'}</td><td data-l="Price">${x.p?inr(x.p):'–'}</td><td data-l="Amount">${x.k==='split'?'–':sgn(x.k==='buy'?-x.a:x.a)}</td></tr>`).join('')}</tbody></table>${st.tx.length>200?'<p class="mute">Showing the latest 200 entries.</p>':''}</section></div>`;
  }
};
const orders=L=>`<table class="stack"><thead><tr><th class="l">Order</th><th>Shares</th><th>Trigger price</th><th>Current price</th><th>Move needed</th><th></th></tr></thead><tbody>${L.map(o=>`<tr><td class="l" data-l="Order"><a href="#${link(o.s)}">${o.side==='buy'?'Buy':'Sell'} ${esc(BY[o.s]?.x?BY[o.s].name:o.s)}, ${o.type}</a></td><td data-l="Shares">${n0.format(o.q)}</td><td data-l="Trigger price">${inr(o.p)}</td><td data-l="Current price">${live('p',o.s)}</td><td data-l="Move needed">${live('dist',o.s+'|'+o.p)}</td><td><button class="btn line small" data-act="cancel" data-id="${esc(o.id)}">Cancel order</button></td></tr>`).join('')}</tbody></table>`;

/* ---------- order ticket ---------- */
const num=v=>{const n=parseFloat(String(v).replace(/[$,\s]/g,''));return isFinite(n)?n:0};
const canSell=s=>(acc.pos[s]?.q||0)-(acc.heldQ[s]||0);
function order(){ const s=view().s, p=ui.type==='market'?px(s):M.r2(num(ui.lim)), a=num(ui.amt); return {s,side:ui.side,type:ui.type,p,px:p,q:ui.unit==='shares'?a:p>0?Math.floor(a/p+1e-9):0}; }
function ticket(s){
  const bx=BY[s]; if(bx?.x&&bx.nse) return `<h2>Trade on NSE</h2><div class="stackv"><p>${esc(bx.name)} trades on both exchanges. Practice orders use its NSE price, ${live('p',bx.nse)}.</p><a class="btn" href="#${link(bx.nse)}">Buy or sell on NSE</a></div>`;
  if(!st.opened) return `<h2>Trade ${lab(s)}</h2><div class="stackv">${opener()}</div>`;
  const avail=ui.side==='buy'?`Buying power ${inr(acc.free)}`:`${n0.format(canSell(s))} shares free to sell`;
  if(ui.review) return `<h2>Review your order</h2><p style="margin-top:8px">${ui.side==='buy'?'Buy':'Sell'} ${lab(s)}, ${ui.type==='market'?`at the last ${isB(s)?'BSE closing':'NSE'} price, from ${when(Q[s].t)}`:ui.type==='limit'?`only at ${inr(num(ui.lim))} or better`:`if the price falls to ${inr(num(ui.lim))}`}.</p><div class="stackv"><dl class="rows" data-live="est">${LIVE.est()}</dl><p class="err" role="alert">${ui.err}</p><button class="btn" id="confirm" data-act="confirm">${ui.type==='market'?`${ui.side==='buy'?'Buy':'Sell'} now`:'Place order'}</button><button class="btn line" data-act="edit">Edit order</button></div>`;
  const types=ui.side==='buy'?[['market','Market'],['limit','Limit']]:[['market','Market'],['limit','Limit'],['stop','Stop']];
  return `<div class="side">${seg('side',[['buy','Buy'],['sell','Sell']],ui.side)}</div><form id="tform">${seg('type',types,ui.type)}
  ${ui.type==='market'?'':`<label>${ui.type==='limit'?(ui.side==='buy'?'Highest price you will pay':'Lowest price you will accept'):'Sell if the price falls to'}<input id="lim" inputmode="decimal" autocomplete="off" value="${esc(ui.lim)}"></label>`}
  ${seg('unit',[['shares','In shares'],['rupees','In rupees']],ui.unit)}
  <label>${ui.unit==='shares'?'Number of shares':'Amount in rupees'}<input id="amt" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(ui.amt)}"></label>
  <div class="quick">${[.1,.25,.5,1].map(f=>`<button type="button" data-act="frac" data-v="${f}">${f===1?'Max':f*100+'%'}</button>`).join('')}</div>
  <p class="mute" style="font-size:14px">${avail}</p><dl class="rows" data-live="est">${LIVE.est()}</dl><p class="err" id="terr" role="alert">${ui.err}</p><button class="btn" type="submit">Review order</button></form>${isB(s)?`<p class="mute" style="font-size:14px;margin-top:12px">Listed only on BSE, so orders use its latest closing price. BSE does not publish split or bonus adjustments, so if this company has one, your shares here will not adjust.</p>`:''}`;
}

/* ---------- render ---------- */
function draw(){
  const w=view(),svg=$('cv'); if(!svg) return;
  const R=rng(), span=RANGES[R];
  if(w.v==='markets') chart(svg,{pts:R==='1D'?today('i:'+ui.idx,IDX[ui.idx]):within(indexSeries(ui.idx),span),span,fmt:v=>n2.format(v),onBand:1,label:`${ui.idx} over ${WORDS[ui.range]}`});
  if(w.v==='stock') chart(svg,{pts:R==='1D'?today(w.s,Q[w.s]):closes(w.s)?within(stockSeries(w.s),span):HIST[file(w.s)]===null?[]:null,span,label:`${w.s} closing price over ${WORDS[ui.range]}`});
  if(w.v==='portfolio'&&st.opened){ const span=RANGES[ui.prange],from=Math.max(st.base.t,Date.now()-span),T=[from,...D.t.filter(t=>t>from&&t<Date.now()),Date.now()]; chart(svg,{pts:M.history(st,T,priceAt),span,fmt:sgn,zero:1,onBand:1,label:'Portfolio profit over time'}); }
}
function render(){
  const n0m=who(); $('me').innerHTML=(n0m?esc([...n0m][0].toUpperCase()):ICON.person)+(unread()?'<i class="new"></i>':'');
  const f=document.activeElement?.id, w=view(), sel=f&&'selectionStart' in document.activeElement?document.activeElement.selectionStart:null;
  if(!D){ main.innerHTML=`<p class="wrap" style="padding-block:40px">${dataError||'Loading NSE prices…'}</p>`; return; }
  if(w.v==='stock') viewed(w.s);
  main.innerHTML=V[w.v](w); if($('rows')) $('rows').innerHTML=rows();
  $('bp').innerHTML=st.opened?`Buying power<br><b>${inr(acc.free)}</b>`:'';
  document.querySelectorAll('nav a').forEach(a=>{const on=a.hash==='#'+(w.v==='stock'?'markets':w.v);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
  if(f&&$(f)&&main.contains($(f))){ $(f).focus({preventScroll:true}); try{if(sel!=null)$(f).setSelectionRange(sel,sel)}catch{} }
  $('tip').style.display='none'; draw(); keep();
  if(w.v==='alerts'&&ready&&unread()){ st.seen=Date.now(); save(); $('me').querySelector('.new')?.remove(); }
}
const reticket=()=>{const s=view().s;if($('ticket')){$('ticket').innerHTML=ticket(s);keep()}};
const canDay=()=>false, rng=()=>ui.range==='1D'&&!canDay(view())?'1M':ui.range, ranges=()=>Object.keys(RANGES).filter(k=>k!=='1D'||canDay(view()));
const NUM={p:px,idx:()=>IDX[ui.idx]?.p,idxp:k=>IDX[k]?.p,total:()=>st.opened?total():null,hv:s=>(acc.pos[s]?.q||0)*px(s)};
const refresh=()=>document.querySelectorAll('[data-live]').forEach(e=>{const h=LIVE[e.dataset.live](e.dataset.a);const n=NUM[e.dataset.live]?.(e.dataset.a);
  if(e._h!==h){e.innerHTML=h;e._h=h} if(n!=null){ const was=e._n??+e.dataset.n; if(was&&n!==was){ e.classList.remove('fu','fd'); void e.offsetWidth; e.classList.add(n>was?'fu':'fd'); } e._n=n; } });
let tt; const toast=m=>{$('toast').textContent=m;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',5000)};
const keep=()=>{try{window.claude?.hot?.snapshot(()=>({ui}))}catch{}};
function settle(){
  if(!ready||!st.opened||!st.orders.length) return;
  const f=M.settle(st,Q,Date.now());
  if(f.length){ save(); toast(f.length===1?`Order filled: ${f[0].k==='buy'?'bought':'sold'} ${n0.format(f[0].q)} ${lab(f[0].s)} at ${inr(f[0].p)}`:`${f.length} orders filled`); render(); }
}
let pend=0; const update=()=>{ if(pend) return; pend=setTimeout(()=>{ pend=0; estimate(); splits(); settle(); refresh(); if($('perf')) $('perf').innerHTML=perf(view().s); if($('top3')&&!$('top3').contains(document.activeElement)&&!$('top3').matches(':hover')) $('top3').innerHTML=top3(); draw(); },250); };
Live.onQuotes=L=>{ for(const {s,...q} of L){ if(Q[s]&&q.t<Q[s].t&&M.dayOf(q.t)!==M.dayOf(Q[s].t)) continue; if(!BY[s]){ const x={s,name:s,sector:'',tier:0}; X.push(x); BY[s]=x; } Q[s]=q; tick(s,q); mirror(s); } update(); };
Live.onIndices=o=>{ for(const [k,n] of Object.entries(INDEX)) if(o[n]?.p>0&&o[n].pc>0) { IDX[k]=o[n]; tick('i:'+k,o[n]); } update(); saveTicks(); };
let shown=''; Live.onState=()=>{ if(shown!==Live.state){ shown=Live.state; const a=document.activeElement?.id; if(D&&a!=='q') render(); } else refresh(); };
Live.hot=()=>[...new Set([view().s,...st.orders.map(o=>o.s),...Object.keys(acc.pos),...st.watch,...(onB()&&view().v==='markets'?Object.keys(EI.w||{}):[]),...seen()].map(s=>isB(s)?BY[s].nse:s).filter(Boolean))];
// stocks whose price is on screen right now
const seen=()=>[...document.querySelectorAll('[data-live=p]')].filter(e=>{const r=e.getBoundingClientRect();return r.bottom>-200&&r.top<innerHeight+200}).map(e=>e.dataset.a);
setInterval(()=>{ if(!document.hidden) document.querySelectorAll('[data-live=status]').forEach(e=>e.innerHTML=status()); },1000);

/* ---------- events ---------- */
const act={
  more(){ ui.show+=50; $('rows').innerHTML=rows() },
  setup(){ ui.setup=!ui.setup; render() },
  async connect(){ toast('Connecting to NSE'); await Live.start(); ui.tried=Live.state==='off'; if(Live.state==='live') toast('Live NSE prices are on'); render() },
  async copy(b){ try{await navigator.clipboard.writeText(b.dataset.v);toast('Copied')}catch{toast('Copying was blocked. Select the text instead.')} },
  retry(){ loadError='';render();load() },
  open(b){ if(!ready||st.opened) return; now=Date.now(); M.open(st,+b.dataset.v,now); save(); toast(`Account opened with ${inr(+b.dataset.v)} in virtual cash`); render(); Lock.offer() },
  star(b){ if(!ready) return toast('Your account is still loading.'); const s=b.dataset.s; st.watch=st.watch.includes(s)?st.watch.filter(x=>x!==s):[...st.watch,s]; save(); if($('rows')) $('rows').innerHTML=rows(); else b.outerHTML=star(s); document.querySelector(`.star[data-s="${s}"]`)?.focus({preventScroll:true}) },
  frac(b){ const f=+b.dataset.v,s=view().s,p=order().px; let v;
    if(ui.side==='sell'){ v=Math.floor(canSell(s)*f+1e-9)||(canSell(s)?1:0); if(ui.unit==='rupees') v=M.r2(v*p) }
    else { const c=Math.floor(acc.free*f*100)/100; v=ui.unit==='rupees'?c:p>0?Math.floor(c/p):0 }
    ui.amt=v>0?String(v):''; ui.err=v>0?'':ui.side==='sell'?'You have no shares free to sell.':p>0?'That is less than the price of one share.':'Enter a price first.'; reticket() },
  edit(){ ui.review=false;ui.err='';reticket();$('amt')?.focus() },
  confirm(){ if(!ready||busy) return; busy=true; now=Date.now(); settle(); const o=order(),e=M.place(st,o,Q[o.s],now); busy=false;
    if(e){ ui.err=e; return reticket() }
    save(); const x=st.tx[st.tx.length-1];
    toast(o.type==='market'?`${o.side==='buy'?'Bought':'Sold'} ${n0.format(x.q)} ${lab(x.s)} at ${inr(x.p)}`:`Order placed: ${o.side} ${n0.format(o.q)} ${lab(o.s)} at ${inr(o.p)}`);
    Object.assign(ui,{review:false,type:'market',amt:'',lim:'',err:''}); render() },
  cancel(b){ if(!ready) return; settle(); if(!st.orders.some(o=>o.id===b.dataset.id)) return; st.orders=st.orders.filter(o=>o.id!==b.dataset.id); save(); toast('Order cancelled'); render() },
  chip(b){ ui.fund=b.dataset.v; $('fund').value=ui.fund; $('funderr').textContent=''; },
  autooff(){ if(!ready) return; delete st.auto; save(); toast('AutoPay stopped'); render() },
  unpledge(b){ if(!ready) return; settle(); ui.err=M.unpledge(st,b.dataset.s)||''; if(!ui.err){ save(); toast('Shares released') } render(); },
  plcsv(){ clip([['date','company','symbol','shares','sold for','profit'],...M.gains(st).filter(g=>ui.fy==='all'||fy(g.t)===ui.fy).map(g=>[M.dayOf(g.t),BY[g.s]?.name||g.s,lab(g.s),g.q,g.a,g.g])],'Report copied. Paste it into a spreadsheet.') },
  holdcsv(){ clip([['company','symbol','shares','cost','price','value'],...Object.entries(acc.pos).map(([s,p])=>[BY[s]?.name||s,lab(s),p.q,p.c,px(s),M.r2(p.q*px(s))])],'Holdings copied. Paste them into a spreadsheet.') },
  locknow(){ Lock.now() }, pinchange(){ Lock.change() }, pinoff(){ Lock.off() }, pinset(){ if(ready) Lock.create() },
  reset(){ ui.reset=true;render() }, noreset(){ ui.reset=false;render() },
  doreset(){ const r=st.rev,w=st.watch; const k=st.pin, nm=st.name; st=M.fresh(); if(nm) st.name=nm; st.rev=r; st.watch=w; if(k) st.pin=k; ui.reset=false; save(); toast('Account reset'); render() },
  async csv(){ const c=[['time','activity','symbol','shares','price','amount'],...st.tx.map(x=>[new Date(x.t).toISOString(),x.k,x.s||'',x.q||'',x.p||'',x.k==='split'?'':x.k==='buy'?-x.a:x.a])].map(r=>r.join(',')).join('\n'); try{await navigator.clipboard.writeText(c);toast('History copied. Paste it into a spreadsheet.')}catch{toast('Copying was blocked by your browser.')} }
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(b) return act[b.dataset.act](b);
  const g=e.target.closest('[data-set]');
  if(g){ const k=g.dataset.set; if(k==='ex'){ ui.idx=g.dataset.v==='BSE'?'Sensex':'Nifty 50'; ui.show=50; ui.q=''; setTimeout(Live.now,0); }
    if(k==='unit'&&ui.unit!==g.dataset.v) ui.amt=''; ui[k]=g.dataset.v; ui.err='';
    if(k==='side'&&ui.type==='stop') ui.type='market';
    if((k==='type'||k==='side')&&ui.type!=='market') ui.lim=String(M.r2(px(view().s)*(ui.type==='stop'?.95:ui.side==='buy'?.99:1.01)));
    ['side','type','unit'].includes(k)?reticket():render();
    document.querySelector(`[data-set="${k}"][data-v="${g.dataset.v}"]`)?.focus({preventScroll:true}); return }
  const r=e.target.closest('tr[data-go]'); if(r&&!e.target.closest('a')) location.hash=link(r.dataset.go);
});
document.addEventListener('input',e=>{ const i=e.target.id;
  if(i==='q'||i==='sector'||i==='sort'){ ui[i]=e.target.value; ui.show=50; $('rows').innerHTML=rows() }
  if(i==='amt'||i==='lim'){ ui[i]=e.target.value; ui.err=''; $('terr').textContent=''; refresh() }
  if(i==='fund') ui.fund=e.target.value; keep();
});
document.addEventListener('submit',e=>{ e.preventDefault();
  if(e.target.id==='tform'){ now=Date.now(); const o=order(),e2=M.place(JSON.parse(JSON.stringify(st)),o,Q[o.s],now); ui.err=e2||''; ui.review=!e2; reticket(); $(e2?'amt':'confirm')?.focus() }
  if(e.target.id==='nameform'){ if(!ready) return toast('Your account is still loading.'); st.name=$('uname').value.trim(); if(st.pin) st.pin={...st.pin,name:st.name}; save(); Lock.sync(); toast('Name saved'); render() }
  if(e.target.id==='autoform'){ if(!ready) return; const v=M.r2(num($('aamt').value)),day=+$('aday').value; if(!(v>0)||v>1e7) return $('aerr').textContent='Enter an amount from ₹1 to ₹1,00,00,000.'; st.auto={a:v,day,next:M.nextDue(day,Date.now())}; save(); toast(`AutoPay set: ${inr(v)} each month`); render() }
  if(e.target.classList.contains('plform')){ if(!ready) return; settle(); const s=e.target.dataset.s; ui.err=M.pledge(st,s,num(e.target.querySelector('input').value),px(s),Date.now())||''; if(!ui.err){ save(); toast('Shares pledged') } render() }
  if(e.target.id==='fundform'){ if(!ready||!st.opened) return; const v=M.r2(num(ui.fund)),out=e.submitter?.dataset.k==='out'; now=Date.now(); settle();
    const m=!(v>0)?'Enter an amount above zero.':!out&&v>1e8?'Add up to ₹10,00,00,000 at a time.':out&&v>acc.out?`You can withdraw up to ${inr(acc.out)}.`:'';
    if(m) return $('funderr').textContent=m;
    M.push(st,{id:M.id(),t:now,k:'cash',a:out?-v:v}); ui.fund=''; save(); toast(`${out?'Withdrew':'Added'} ${inr(v)}`); render() }
});
addEventListener('hashchange',()=>{ Object.assign(ui,{review:false,amt:'',lim:'',type:'market',side:'buy',err:'',reset:false}); render(); scrollTo(0,0); Live.one() });
let rw=0; const ro=new ResizeObserver(()=>{ if(main.clientWidth!==rw){rw=main.clientWidth;draw()} }); ro.observe(main);
Object.assign(Lock,{ready:()=>ready,get:()=>st.pin||null,set:p=>{ if(!ready) return; if(p){ st.pin=p; if(p.name) st.name=p.name; } else { const n=who(); if(n) st.name=n; delete st.pin; } save(); render() },say:toast}); Lock.early();
const start=async d=>{ if(d?.ui) Object.assign(ui,d.ui); render(); try{ await loadMarket(); await loadBse().catch(()=>{}); estimate() }catch{ dataError='The NSE price data did not load. Reload the page to try again.'; return render() } render(); Live.start(); load(); };
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data);
}
