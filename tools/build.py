import json
"""Builds the stand-alone website from the Multiply app: same code, closing prices only, saved in the browser.
Usage: python3 build.py APPDIR OUTDIR"""
import sys,shutil,os,re,glob
src,out=sys.argv[1:3]
def rd(p): return open(os.path.join(src,p),encoding='utf-8').read()
def ed(s,L,n):
    for a,b in L:
        assert s.count(a)==1,(n,s.count(a),a[:80]); s=s.replace(a,b)
    return s
os.makedirs(out+'/data',exist_ok=True)
h=rd('index.html')
h=ed(h,[('  <claude-share></claude-share>\n',''),('<meta name="viewport"','<meta name="robots" content="noindex">\n<meta name="theme-color" content="#0b5d63">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="viewport"'),
 ('the money is virtual, and no order reaches the exchange.','the money is virtual, and no order reaches the exchange. Prices are closing prices, not live.')],'index.html')
h,k=re.subn(r'<meta name="claude:search" content="[^"]*">','<meta name="description" content="Multiply is a practice stock trading app for the Indian market. Browse NSE and BSE companies at closing prices, then buy and sell with virtual money.">',h); assert k==1
a=ed(rd('app.js'),[
 ("off:`<b>Live prices are off.</b> Showing NSE closing prices from ${t}.`","off:`<b>NSE closing prices from ${t}.</b> Updated each trading day after the market closes.`"),
 (" When the market opens, companies on both exchanges switch to live NSE prices."," Updated each trading day after the market closes."),
 ("canDay=w=>w.v==='stock'?!isB(w.s):!onB()||ui.idx==='Sensex'","canDay=()=>false"),
 ("if(!d?.ui&&M.isOpen(Date.now())) ui.range='1D'; ",""),
 ("${Live.state==='off'?`<button class=\"btn small\" data-act=\"setup\" aria-expanded=\"${ui.setup}\">Turn on live prices</button>`:''}",""),
 ("${B&&ui.idx==='Sensex'?`<p class=\"sub\"","${false?`<p class=\"sub\""),
 ("onB()?`on ${new Date(q.t)","true?`on ${new Date(q.t)"),
 ("${x.x?'on the day,':'today,'}","on the day,"),
 ("const SHARE='https://claude.ai/artifact/WgGQExaYFtQkJhLPPCYwUV';","const SHARE=location.href.split('#')[0];"),
 ("NSE prices update about once a minute during market hours, 1 to 3 minutes behind, once live prices are on. Companies only on BSE show closing prices.","No. This site shows closing prices, updated each trading day after the market closes."),
 ("Orders are checked only while this app is open. When you come back, that day’s high and low count too, but days you skipped do not.","Orders are checked when you open this site, against the latest trading day’s prices. Days you skipped are not checked."),
 ("||!window.claude?",'?'),
 ("if(st.opened) Lock.offer();","Lock.offer();"), # the PIN page comes first, even before an account is opened
 ("Practice orders use its live NSE price,","Practice orders use its NSE price,"),
 ("whenever this app is open with live prices","whenever you open this app, using that day's prices"),
],'app.js')
a=re.sub(r"\n \$\{Live\.state==='off'&&ui\.setup\?`<div class=\"wrap setup\">.*?</div>`:''\}</div>`;","</div>`;",a,flags=re.S)
assert 'claude.ai' not in a
l=ed(rd('lock.js'),[("signing in to Claude is what protects the account.","the account itself is saved only in this browser."),("in the person's own private account record and this browser","in this browser"),
 # the PIN page shows at once, before prices load, and again on coming back
 ("L.early=()=>{ if(can&&read(K)?.h) open('enter','unlock'); };","L.early=()=>{ if(!can) return; const p=read('multiply-in')?.st?.pin; if(!read(K)?.h&&p?.h) write(K,p); if(read(K)?.h) open('enter','unlock'); else if(!read(K+'-off')) open('create','new'); };"),
 ("L.offer=()=>{ if(can&&","L.offer=()=>{ if(can&&!unlocked&&"),
 ("{ unlocked=false; open('enter','unlock'); } });","{ unlocked=false; open('enter','unlock'); } else if(document.hidden&&can&&!mode&&!rec()?.h&&!read(K+'-off')){ unlocked=false; open('create','new'); } });"),
 ("      L.set({s,h,name:n}); write(K,L.get());","      if(!L.ready()) $('lkm').textContent='Saving…'; for(let i=0;!L.ready()&&i<100;i++) await new Promise(r=>setTimeout(r,200));\n      if(!L.ready()){ open('create',goal); msg='Multiply did not finish loading. Check your internet and try again.'; return draw(); }\n      L.set({s,h,name:n}); write(K,L.get());"),
],'lock.js')
for n,s in (('index.html',h),('app.js',a),('lock.js',l)): open(f'{out}/{n}','w',encoding='utf-8').write(s)
for n in ('engine.js','live.js','style.css'): shutil.copy(f'{src}/{n}',out)
for p in glob.glob(src+'/data/*.json'): shutil.copy(p,out+'/data')
# Installable: "Add to Home screen" opens it full screen with its own icon. No service worker, so prices are never served from an old copy.
for p in glob.glob(os.path.dirname(os.path.abspath(__file__))+'/icons/*.png'): shutil.copy(p,out)
json.dump({'name':'Multiply','short_name':'Multiply','description':'Practice stock trading with virtual money','id':'./','start_url':'./','scope':'./','display':'standalone','background_color':'#0b5d63','theme_color':'#0b5d63',
 'icons':[{'src':f'icon-{n}.png','sizes':f'{n}x{n}','type':'image/png','purpose':u} for n in (192,512) for u in ('any','maskable')]},open(out+'/manifest.webmanifest','w'))
# Browsers keep files for 10 minutes. Versioned names stop old and new code mixing, and the page checks for a newer version each time it opens.
import hashlib
v=hashlib.sha256(b''.join(open(f'{out}/{n}','rb').read() for n in ('index.html','app.js','engine.js','live.js','lock.js','style.css'))).hexdigest()[:10]
h=re.sub(r'(src|href)="((?:app|engine|live|lock)\.js|style\.css)"',rf'\1="\2?v={v}"',h)
h=ed(h,[('</body>',"""<script>
(()=>{ const V='%s',at=Date.now();
  fetch('version.json',{cache:'no-store'}).then(r=>r.json()).then(j=>{ if(j.v!==V&&sessionStorage.getItem('multiply-v')!==j.v){ sessionStorage.setItem('multiply-v',j.v); location.reload(); } }).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&Date.now()-at>36e5) location.reload(); }); // back after an hour: load the latest prices
})();
</script>
</body>""" % v)],'index.html')
open(out+'/index.html','w',encoding='utf-8').write(h); json.dump({'v':v},open(out+'/version.json','w'))
open(out+'/.nojekyll','w').close()
print('built',len(os.listdir(out+'/data')),'data files')
