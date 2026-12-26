/* PIN page. It keeps someone holding an unlocked phone out of the app; the account itself is saved only in this browser.
   Only a salted hash is kept, in this browser. */
const Lock = (() => {
  const K='multiply-pin', TRY='multiply-pin-tries', DAY=864e5, N=150000, $=id=>document.getElementById(id);
  const L={get:()=>null,set(){},ready:()=>false}; // app.js supplies these
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}, write=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}};
  const can=!!globalThis.crypto?.subtle, hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const hash=async(pin,salt)=>{ const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']); return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:N},k,256)); };
  let mode='', goal='', digits='', first='', msg='', busy=false, unlocked=false, name='', tick=null;
  let tries=read(TRY)||{n:0,until:0};
  const rec=()=>L.ready()?L.get():read(K), wait=()=>Math.ceil((tries.until-Date.now())/1000);
  const box=document.createElement('div'); box.id='lock'; box.hidden=true; box.tabIndex=-1; box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-labelledby','lkt'); document.body.append(box);
  const open=(m,g)=>{ mode=m; goal=g; digits=first=msg=''; busy=false; document.querySelectorAll('header,main,footer').forEach(e=>e.inert=true); document.documentElement.style.overflow='hidden'; const was=box.hidden; box.hidden=false; draw(); if(was) box.focus(); };
  const close=()=>{ mode=''; digits=first=''; box.hidden=true; box.replaceChildren(); clearInterval(tick); document.querySelectorAll('header,main,footer').forEach(e=>e.inert=false); document.documentElement.style.overflow=''; };
  const el=(t,p={},...c)=>{ const e=document.createElement(t); for(const [k,v] of Object.entries(p)) k in e?e[k]=v:e.setAttribute(k,v); e.append(...c); return e; };
  function text(){
    const r=rec(), who=(r?.name||'').trim();
    if(mode==='create') return ['Create your Multiply PIN','Choose 4 digits. Do not reuse your Groww, bank or phone PIN.'];
    if(mode==='confirm') return ['Enter it again','Type the same 4 digits to confirm.'];
    if(mode==='forgot'){ const at=r?.ask?r.ask+DAY:0; return !at?['Forgot your PIN?','You can choose a new one 24 hours after asking. Your holdings and cash stay as they are.']:at>Date.now()?['New PIN requested','You can choose a new PIN after '+new Date(at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+'. Entering your old PIN cancels this.']:['Choose a new PIN','24 hours have passed, so you can set a new PIN now.']; }
    return [who?'Hi, '+who:'Welcome back',goal==='change'?'Enter your current PIN':goal==='off'?'Enter your PIN to turn it off':'Enter your Multiply PIN'];
  }
  function draw(){
    const [h,p]=text(), r=rec(), who=(r?.name||'').trim(), pad=mode!=='forgot', w=wait(), blocked=mode==='enter'&&w>0;
    clearInterval(tick); if(blocked) tick=setInterval(()=>{ if(wait()>0) $('lkm').textContent=slow(); else draw(); },500);
    const slow=()=>`Too many wrong tries. Wait ${wait()} seconds.`;
    const logo=document.querySelector('.logo svg').cloneNode(true); logo.setAttribute('width',22); logo.setAttribute('height',22);
    const btn=(t,f,c='lk-link')=>el('button',{type:'button',className:c,textContent:t,onclick:f});
    const links=[];
    if(mode==='enter'&&goal==='unlock') links.push(btn('Forgot PIN?',()=>{mode='forgot';digits=msg='';draw()}));
    if(mode==='create'&&goal==='new') links.push(btn('Not now',()=>{unlocked=true;close()}));
    if(goal==='change'||goal==='off') links.push(btn('Cancel',close));
    if(mode==='forgot'){ const at=r?.ask?r.ask+DAY:0; if(!L.ready()) links.push(el('p',{textContent:'Loading your account…'})); else if(!at) links.push(btn('Ask for a new PIN',()=>{L.set({...r,ask:Date.now()});draw()},'lk-btn')); else if(at<=Date.now()) links.push(btn('Set a new PIN',()=>open('create','reset'),'lk-btn')); links.push(btn('Back',()=>open('enter','unlock'))); }
    const nameBox=mode==='create'&&goal==='new'?[el('input',{id:'lkn',className:'lk-name',value:name,maxLength:40,placeholder:'Your name (optional)','aria-label':'Your name, optional',autocomplete:'given-name',oninput:e=>name=e.target.value})]:[];
    box.replaceChildren(el('div',{className:'lk'},
      el('div',{className:'lk-top'},el('span',{className:'lk-logo'},logo),el('span',{className:'lk-av','aria-hidden':'true',textContent:(who[0]||'').toUpperCase(),hidden:!who})),
      el('div',{className:'lk-mid'},el('h1',{id:'lkt',textContent:h}),el('p',{textContent:p}),...nameBox,
        ...(pad?[el('div',{className:'lk-dots',id:'lkd',role:'img'},...[0,1,2,3].map(()=>el('i')))]:[]),
        el('p',{id:'lkm',className:'lk-msg',role:'alert',textContent:blocked?slow():msg}),...links),
      ...(pad?[el('div',{className:'lk-keys'},...['1','2','3','4','5','6','7','8','9','','0','⌫'].map(k=>k?el('button',{type:'button',textContent:k,disabled:blocked,'aria-label':k==='⌫'?'Delete':k,onclick:()=>key(k)}):el('span')))]:[])));
    dots();
  }
  const dots=()=>{ const d=$('lkd'); if(!d) return; [...d.children].forEach((e,i)=>e.className=i<digits.length?'on':''); d.setAttribute('aria-label',`${digits.length} of 4 digits entered`); };
  function key(k){
    if(busy||!mode||mode==='forgot'||(mode==='enter'&&wait()>0)) return;
    if(k==='⌫') digits=digits.slice(0,-1); else if(digits.length<4) digits+=k;
    if(msg){ msg=''; $('lkm').textContent=''; }
    dots(); if(digits.length===4){ busy=true; setTimeout(done,120); }
  }
  async function done(){
    const pin=digits, m=mode;
    if(m==='create'){ first=pin; digits=''; mode='confirm'; busy=false; return draw(); }
    if(m==='confirm'){
      if(pin!==first){ const g=goal; open('create',g); msg='Those did not match. Choose your PIN again.'; return draw(); }
      const s=hex(crypto.getRandomValues(new Uint8Array(16))), h=await hash(pin,s), n=goal==='new'?name.trim():rec()?.name||'';
      if(!L.ready()) $('lkm').textContent='Saving…'; for(let i=0;!L.ready()&&i<100;i++) await new Promise(r=>setTimeout(r,200));
      if(!L.ready()){ open('create',goal); msg='Multiply did not finish loading. Check your internet and try again.'; return draw(); }
      L.set({s,h,name:n}); write(K,L.get()); tries={n:0,until:0}; write(TRY,null); unlocked=true; close(); return L.say?.('Your PIN is set');
    }
    const r=rec(), ok=r&&await hash(pin,r.s)===r.h;
    if(mode!=='enter') return;
    if(ok){ tries={n:0,until:0}; write(TRY,null);
      if(goal==='change') return open('create','change');
      if(goal==='off'){ L.set(null); write(K,null); write(K+'-off',1); close(); return L.say?.('PIN turned off'); }
      unlocked=true; if(r.ask&&L.ready()) L.set({s:r.s,h:r.h,name:r.name}); return close(); }
    tries={n:tries.n+1,until:0}; if(tries.n>=5) tries={n:4,until:Date.now()+3e4}; write(TRY,tries); // after five misses, 30 seconds between tries
    digits=''; busy=false; msg='Wrong PIN. Try again.'; draw(); $('lkd').classList.add('shake');
  }
  addEventListener('keydown',e=>{ if(!mode||e.target.id==='lkn'||e.ctrlKey||e.metaKey||e.altKey) return; if(/^\d$/.test(e.key)) key(e.key); else if(e.key==='Backspace'){ e.preventDefault(); key('⌫'); } });
  document.addEventListener('visibilitychange',()=>{ if(document.hidden&&can&&rec()?.h&&mode!=='forgot'&&!(mode==='enter'&&goal==='unlock')){ unlocked=false; open('enter','unlock'); } else if(document.hidden&&can&&!mode&&!rec()?.h&&!read(K+'-off')){ unlocked=false; open('create','new'); } }); // lock on leaving, so it is already locked on return
  L.early=()=>{ if(!can) return; const p=read('multiply-in')?.st?.pin; if(!read(K)?.h&&p?.h) write(K,p); if(read(K)?.h) open('enter','unlock'); else if(!read(K+'-off')) open('create','new'); };          // before the account has loaded
  L.sync=()=>{ if(!can||!L.ready()) return; const r=L.get(), old=read(K);  // once it has, or when another device changed the PIN
    if(!r?.h){ write(K,null); if(mode==='enter'||mode==='forgot') close(); return; }
    write(K,r); if(!unlocked&&!mode) open('enter','unlock'); else if(mode==='enter'&&!busy&&(old?.h!==r.h||old?.name!==r.name)) draw(); };
  L.offer=()=>{ if(can&&!unlocked&&L.ready()&&!L.get()?.h&&!mode&&!read(K+'-off')) open('create','new'); };
  L.create=()=>open('create','new'); L.change=()=>open('enter','change'); L.off=()=>open('enter','off'); L.now=()=>{unlocked=false;open('enter','unlock')}; L.can=can;
  return L;
})();
