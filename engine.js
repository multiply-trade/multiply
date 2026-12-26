/* Multiply ledger: practice orders and holdings against real NSE prices. No DOM.
   A quote is {p last, pc previous close, o, h, l, v volume, val value in crore, t time in ms}. */
const M = (() => {
  const r2 = n => Math.round((n+Number.EPSILON)*100)/100;
  const id = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const IST = 5.5*36e5, dayOf = t => new Date(t+IST).toISOString().slice(0,10); // exchange date, always India time
  const isOpen = t => { const d=new Date(t+IST), m=d.getUTCHours()*60+d.getUTCMinutes(), w=d.getUTCDay(); return w>0&&w<6&&m>=555&&m<930; };
  const fresh = () => ({v:2,rev:0,opened:0,base:null,tx:[],orders:[],watch:['RELIANCE','HDFCBANK','TCS']});
  const splitQ = (q,f) => { const n=q/f, r=Math.round(n); return Math.abs(n-r)/n<.002 ? r : Math.floor(n); };
  const clone = b => ({cash:b.cash,dep:b.dep,real:b.real,pos:Object.fromEntries(Object.entries(b.pos).map(([k,p])=>[k,{...p}]))});
  const apply = (a,x) => {
    if (x.k==='cash') { a.cash=r2(a.cash+x.a); a.dep=r2(a.dep+x.a); return a; }
    if (x.k==='split') { const p=a.pos[x.s]; if (p) p.q=splitQ(p.q,x.f); return a; } // cost stays, share count changes
    const p = a.pos[x.s] ||= {q:0,c:0};
    if (x.k==='buy') { a.cash=r2(a.cash-x.a); p.q+=x.q; p.c=r2(p.c+x.a); }
    else { const cost=x.q>=p.q?p.c:r2(p.c*x.q/p.q); a.cash=r2(a.cash+x.a); a.real=r2(a.real+x.a-cost); p.q-=x.q; p.c=r2(p.c-cost); if (p.q<=0) delete a.pos[x.s]; }
    return a;
  };
  const account = st => {
    const a = clone(st.base||{cash:0,dep:0,real:0,pos:{}}); st.tx.forEach(x=>apply(a,x));
    a.heldCash=0; a.heldQ={};
    for (const o of st.orders) if (o.side==='buy') a.heldCash=r2(a.heldCash+r2(o.q*o.p)); else a.heldQ[o.s]=(a.heldQ[o.s]||0)+o.q;
    a.margin=0; for (const [s,g] of Object.entries(st.pledge||{})) { a.heldQ[s]=(a.heldQ[s]||0)+g.q; a.margin=r2(a.margin+g.m); }
    a.free=r2(a.cash-a.heldCash+a.margin); a.out=Math.max(0,Math.min(a.free,r2(a.cash-a.heldCash))); return a; // pledged credit can buy, not be withdrawn
  };
  // Pledging locks shares and adds half their value, fixed on that day, to buying power.
  const PLEDGE=.5;
  const pledge = (st,s,q,price,t) => {
    const a=account(st), can=(a.pos[s]?.q||0)-(a.heldQ[s]||0);
    if (!Number.isInteger(q)||q<1) return 'Enter at least 1 share.';
    if (q>can) return `You have ${can} shares free to pledge.`;
    if (!(price>0)) return 'There is no price for this stock yet.';
    const g=(st.pledge||={})[s]; st.pledge[s]={q:q+(g?.q||0),m:r2(q*price*PLEDGE+(g?.m||0)),t:g?.t||t}; return null;
  };
  const unpledge = (st,s) => {
    const g=st.pledge?.[s]; if (!g) return null; const short=r2(g.m-account(st).free);
    if (short>0) return `You have used this credit. Add money or sell other shares worth ₹${short.toLocaleString('en-IN')} first.`;
    delete st.pledge[s]; return null;
  };
  // Profit on each sale, oldest first
  const gains = st => {
    if (!st.base) return []; const a=clone(st.base), L=[];
    for (const x of st.tx) { const was=a.real; apply(a,x); if (x.k==='sell') L.push({t:x.t,s:x.s,q:x.q,a:x.a,g:r2(a.real-was)}); }
    return L;
  };
  // Monthly practice deposit: one entry per due date, however many devices run it
  const nextDue = (day,t) => { const d=new Date(t+IST); let y=d.getUTCFullYear(), m=d.getUTCMonth(), n=Date.UTC(y,m,day,9)-IST; if (n<=t) n=Date.UTC(y,m+1,day,9)-IST; return n; };
  const autopay = (st,now) => {
    const u=st.auto; let n=0; if (!st.opened||!u) return 0;
    while (u.next<=now&&n<24) { const k='ap'+dayOf(u.next); if (!st.tx.some(x=>x.id===k)) { push(st,{id:k,t:now,k:'cash',a:u.a,o:'auto'}); n++; } u.next=nextDue(u.day,u.next); }
    return n;
  };
  // price(s,t) supplies the price at each time
  const value = (a,price) => Object.entries(a.pos).reduce((v,[s,p])=>v+p.q*price(s),a.cash);
  const history = (st,times,price) => {
    const a=clone(st.base); let i=0;
    return times.map(t=>{ while(i<st.tx.length&&st.tx[i].t<=t) apply(a,st.tx[i++]); return {t,v:value(a,s=>price(s,t))-a.dep}; });
  };
  const push = (st,x) => {
    st.tx.push(x);
    if (st.tx.length>800) { const b=clone(st.base); st.tx.splice(0,200).forEach(y=>apply(b,y)); st.base={...b,t:st.tx[0].t}; }
  };
  const open = (st,cash,t) => { st.opened=t; st.base={t,cash:0,dep:0,real:0,pos:{}}; st.tx=[{id:id(),t,k:'cash',a:cash}]; st.orders=[]; };
  // Split or bonus on ex-date d with price factor f: converts shares held before it, once, and drops resting orders.
  const split = (st,s,d,f,now) => {
    const t=Date.parse(d+'T09:00:00+05:30'), k='sp'+s+d;
    if (!st.opened||!(f>0&&f<.95)||t<=st.base.t||t>now||st.tx.some(x=>x.id===k)) return false;
    const n=st.orders.length; st.orders=st.orders.filter(o=>o.s!==s||o.t>=t);
    const before=clone(st.base); st.tx.filter(x=>x.t<t).forEach(x=>apply(before,x));
    if (!before.pos[s]) return st.orders.length<n;
    const g=st.pledge?.[s]; if (g&&g.t<t) g.q=splitQ(g.q,f);
    const i=st.tx.findIndex(x=>x.t>=t), x={id:k,t,k:'split',s,f}; i<0?st.tx.push(x):st.tx.splice(i,0,x);
    return true;
  };
  const place = (st,{s,side,type,q,p},quote,t) => {
    if (!st.opened) return 'Open an account first.';
    if (!quote||!(quote.p>0)) return 'There is no price for this stock yet.';
    if (!(q>0)) return 'Enter at least 1 share.';
    if (!Number.isInteger(q)) return 'Shares trade in whole numbers.';
    const a=account(st);
    if (type!=='market') { p=r2(p); if (!(p>0)) return 'Enter a price for this order.'; }
    if (type==='stop' && side==='buy') return 'Stop orders are for selling.';
    if (type==='stop' && p>=quote.p) return 'A stop price must be below the current price.';
    const amt=r2(q*(type==='market'?quote.p:p));
    if (side==='buy' && amt>a.free) return 'That is more than your buying power.';
    if (side==='sell' && q>(a.pos[s]?.q||0)-(a.heldQ[s]||0)) return 'You do not have that many shares free to sell.';
    if (type==='market') push(st,{id:id(),t,k:side,s,q,p:quote.p,a:amt,o:'market'});
    else { if (st.orders.length>=50) return 'You have 50 open orders. Cancel one first.'; st.orders.push({id:id(),t,qt:quote.t,s,side,type,q,p}); }
    return null;
  };
  // Fill resting orders from the latest quotes. Only a quote newer than the one the order was placed on counts;
  // for a session that began after the order was placed, that day's open, high and low count too.
  const settle = (st,Q,now) => {
    const done=[];
    for (const o of [...st.orders]) {
      const q=Q[o.s]; if (!q||!(q.p>0)||q.t<=(o.qt||0)) continue;
      const whole = dayOf(q.t)>dayOf(o.qt||o.t) && q.o>0 && Date.parse(dayOf(q.t)+'T09:15:00+05:30')>=o.t;
      const below = o.side==='buy'||o.type==='stop';
      let px=null;
      if (whole) { if (below ? q.o<=o.p : q.o>=o.p) px=q.o; else if (below ? q.l<=o.p : q.h>=o.p) px=o.p; }
      if (px===null && (below ? q.p<=o.p : q.p>=o.p)) px=q.p;
      if (px===null) continue;
      st.orders=st.orders.filter(x=>x!==o);
      const x={id:'f'+o.id,t:now,k:o.side,s:o.s,q:o.q,p:px,a:r2(o.q*px),o:o.type}; push(st,x); done.push(x);
    }
    return done;
  };
  return {pledge,unpledge,gains,nextDue,autopay,fresh,open,account,value,history,place,settle,split,push,id,r2,dayOf,isOpen};
})();
if (typeof module!=='undefined') module.exports=M;
