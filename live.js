/* Live prices from NSE's own connector (cm-market), called with the viewer's Claude connection. */
const Live = (() => {
  const SERVER='cm-market', DENIED=['server_not_connected','needs_reauth','consent_required','approval_required','blocked_by_policy','not_in_manifest','not_granted','selection_required','user_changed'];
  const L={state:'connecting',at:0,code:'',onQuotes(){},onIndices(){},onState(){},hot:()=>[]};
  let mcp=null,running=false,scanAt=0,timer=null;
  const set=(s,code='')=>{ if(L.state!==s||L.code!==code){L.state=s;L.code=code;L.onState()} };
  const call=async(tool,input)=>{ const r=await mcp.callTool(SERVER,tool,input,{cache:false,...(AbortSignal.timeout?{signal:AbortSignal.timeout(25000)}:{})}); return typeof r.payload==='string'?JSON.parse(r.payload):r.payload; };
  const n=v=>typeof v==='number'&&isFinite(v)?v:0;
  const quote=x=>{ const t=Date.parse(String(x.latestTimestamp).replace(' ','T')+'+05:30'); const c=n(x.lastTradedPrice)-n(x.change), pc0=n(x.preClosePrice), f=pc0>0?c/pc0:1; // NSE leaves preClosePrice unadjusted on a split day; its change is right
    return x&&['EQ','BE','BZ'].includes(x.series)&&n(x.lastTradedPrice)>0&&t?{s:String(x.symbol),p:n(x.lastTradedPrice),pc:M.r2(c),f:f<.95&&f>0?f:0,o:n(x.openPrice),h:n(x.highPrice),l:n(x.lowPrice),v:n(x.volume),val:n(x.value),hi:n(x.fiftyTwoWeekHigh),lo:n(x.fiftyTwoWeekLow),t}:null; };
  const pool=async(items,k,fn)=>{ const q=[...items]; await Promise.all(Array.from({length:k},async()=>{ while(q.length) await fn(q.shift()); })); };
  async function run(full){
    if(running||!mcp) return; running=true;
    let lastErr=null, ok=0;
    const guard=async f=>{ if(lastErr&&DENIED.includes(lastErr.code)) return; try{ await f(); ok++; }catch(e){ lastErr=e; } };
    try{
      // one call first, so a permission question is asked once
      await guard(async()=>{ const d=await call('cm_get_live_indices',{group:'all',nameFilter:''}); const o={}; for(const g of Object.values(d.indices||{})) for(const x of g) o[String(x.indexName).toUpperCase()]={p:n(x.last),pc:n(x.previousClose),o:n(x.open),t:Date.parse(String(x.timeVal).replace(/(\d+)-(\w+)-(\d+) (.*)/,'$2 $1, $3 $4 GMT+0530'))||0}; L.onIndices(o); });
      if(!ok) throw lastErr;
      set('live'); L.at=Date.now();
      await pool(L.hot().slice(0,80),4,s=>guard(async()=>{ const d=await call('cm_get_stock_quote',{symbol:s}); const q=d.stock&&quote(d.stock); if(q) L.onQuotes([q]); }));
      if(full||Date.now()-scanAt>3e5){ scanAt=Date.now();
        await pool([...'RHTISABCDEFGJKLMNOPQUVWXYZ123456789'],3,p=>guard(async()=>{ const d=await call('cm_get_equity_stocks',{limit:500,symbolFilter:p}); L.onQuotes((d.stocks||[]).map(quote).filter(Boolean)); })); }
      if(lastErr&&DENIED.includes(lastErr.code)) throw lastErr;
      L.at=Date.now(); L.onState();
    }catch(e){ const c=e?.code||'error'; set(DENIED.includes(c)?'off':'error',c); }
    running=false;
  }
  L.start=async()=>{
    set('connecting');
    try{ mcp=mcp||await window.claude?.use?.('mcp')||null; }catch{ mcp=null }
    if(!mcp) return set('off','unavailable');
    await run(true); clearInterval(timer);
    timer=setInterval(()=>{ L.poll(); },3e4);
  };
  L.trading=()=>M.isOpen(Date.now())||M.isOpen(Date.now()-6e5); // ten minutes past the close, for final prices
  L.poll=()=>{ if(!document.hidden&&L.state!=='off'&&L.state!=='connecting'&&(L.trading()||Date.now()-L.at>9e5)) run(); };
  document.addEventListener('visibilitychange',()=>{ if(Date.now()-L.at>25e3) L.poll(); });
  L.refresh=()=>mcp&&L.state!=='off'?run(true):L.start();
  L.now=()=>{ if(L.state==='live') run(); };
  L.one=()=>{ if(L.state==='live'&&M.isOpen(Date.now())) run(); };
  return L;
})();
