# Folded: builds app/index.html from the parts in src/.
#   src/questions-base.html  the questions' shell and base styles
#   src/questions.css        added question styles (styles, comfort, fetching, hand-over)
#   src/questions.js         the questions, Rowan thinking out loud, opening the wardrobe
#   src/wardrobe.html        the wardrobe (carousel, rooms, Bring me more, sections, companions, outfits, export)
#   src/look.html            palette + pattern (the Look panel)
#   src/hosts/demo.js        the demo host (pretend fetching, scripted lines); a real host registers first
#   src/make.js              the making prompt and Folded's own cutter
#   src/store.js             the shape of what's saved (people, their wardrobes), and the kinds of piece
#   src/section-styles.js    a section's own Styles & colours pop-up (v36)
#   src/extras.js            the Extras pop-up (optional, roomy, opened from the blank cards every section ends with: accessories, sleep & lounge, swim, underwear & lingerie; v37)
# The wardrobe is embedded in a shadow root so its styles never clash with the questions'.
# Run from the repo root:  python3 tools/build.py
import json,os,sys
# Which host to build with: demo (the prototype, app/index.html) or starter (blank, app/starter.html).
#   python3 tools/build.py            -> app/index.html with the demo host
#   python3 tools/build.py starter    -> app/starter.html with the blank starter host
HOST=sys.argv[1] if len(sys.argv)>1 else 'demo'
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
SRC=os.path.join(ROOT,'src')+os.sep; OUT=os.path.join(ROOT,'app')+os.sep
src=open(SRC+'questions-base.html').read().split('\n')
css=open(SRC+'questions.css').read(); js=open(SRC+'questions.js').read()
head='<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'+'\n'.join(src[:118]).replace('<title>Wardrobe, Together</title>','<title>Folded</title>').replace('family=Instrument+Sans:wght@400;500;600','family=Instrument+Sans:wght@400;500;600&family=Figtree:wght@400;500;600',1)
html='\n'.join(src[119:129]).replace('<div class="foot">','<div class="foot" id="foot">')
# the Skip menu is our testing tool: only the demo build carries it (the Look panel is in every build)
if HOST=='demo':
    html+='\n<div class="skip" id="skip">Skip to <select id="skipsel" aria-label="Skip to"><option value="">choose…</option><option value="wardrobe">The wardrobe</option><option value="room">Inside a section (Tops)</option><option value="more">Bring me more</option><option value="newsec">A new section</option><option value="outfits">Outfits</option><option value="export">Export</option><option value="companion">A companion\'s wardrobe</option></select></div>'
html+='\n<div id="ward" role="region" aria-label="The wardrobe"></div>\n<button class="again" id="again">↺ Start the questions again</button>\n'
css=css.replace('#ward{position:fixed;inset:0;width:100%;height:100%;border:0;background:#E9ECEF;','#ward{position:fixed;inset:0;overflow:auto;background:#E9ECEF;color:#1D2126;')
w=open(SRC+'wardrobe.html').read()
wcss=w[w.index('<style>')+7:w.index('</style>')]
whtml=w[w.index('</style>')+8:w.index('<script>')]
wjs=w[w.index('<script>')+8:w.index('</script>')]
wcss=wcss.replace(':root{',':host{display:block;',1).replace('html,body{height:100%}\n','',1).replace('body{margin:0;','.wbody{',1)
for a,b in [('document.getElementById','R.getElementById'),('document.querySelectorAll','R.querySelectorAll'),('document.querySelector(','R.querySelector('),("new URLSearchParams(location.search)","new URLSearchParams(QS)")]:
    wjs=wjs.replace(a,b)
wjs=wjs.replace("addEventListener('keydown',e=>{","addEventListener('keydown',e=>{if(!window.WARD_ON)return;",1)
body=wjs.strip(); assert body.startswith('(async function(){') and body.endswith('})();')
body=body[len('(async function(){'):-len('})();')]
start='window.startWardrobe=async function(R,QS){\n'+body+'\n};'
a=js.index('function openWardrobe(){'); b=js.index("$('next').onclick")
js=js[:a]+'''function openWardrobe(){
  const host=$('ward');
  if(host.shadowRoot)window.WARD_READY=window.wardReload&&window.wardReload(S.who);
  else{const R=host.attachShadow({mode:'open'});
    R.innerHTML='<style>'+WARD.css+'</style>'+WARD.html;
    /* (v45) "Start the questions again" goes into the wardrobe's own slot at its end: in the flow on a phone, never over what scrolls */
    {const ag=$('again');ag.slot='again';host.appendChild(ag)}
    const profile={shape:S.shape,build:S.build,shades:Object.keys(S.shades).filter(k=>S.shades[k]),avoid:Object.keys(S.avoid).filter(k=>S.avoid[k]&&!S.shades[k]),styles:S.cuts,comfort:Object.keys(S.comfort).filter(k=>S.comfort[k]),set:setOf(),...(allOn()?{allStyles:true}:{})};
    window.WARD_READY=window.startWardrobe(R,`?who=${encodeURIComponent(S.who)}&caps=${CAPS.map(([k])=>k+':'+S.caps[k]).join(',')}&way=${S.way}&where=${S.where.join(',')}&shape=${S.shape||''}&profile=${encodeURIComponent(JSON.stringify(profile))}`)}
  window.WARD_ON=true;Promise.resolve(window.WARD_READY).then(()=>window.applyLook&&window.applyLook());host.classList.add('on');$('again').classList.add('on');$('skip')&&$('skip').classList.add('gone');
}
/* starting the questions again is always a choice, and never empties a wardrobe */
/* three ways (v39): keep this wardrobe (new pieces join it), start this one fresh (confirmed once), or make a new wardrobe beside it */
const blankS=()=>({step:0,with:null,who:null,mode:null,modeSet:false,own:null,set:null,shape:null,build:null,fam:0,shades:{},avoid:{},avmode:false,cuts:{},cutg:0,allStyles:null,comfort:{},way:null,newWard:null,restart:null});
/* the little bar shown while a new wardrobe's questions are open: what it's called, and the way back out (nothing exists until the first fill starts) */
function newBar(){let b=$('newbar');const on=(!!S.newWard||!!S.restart)&&STEPS[S.step]!=='think';
  if(!on){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='newbar';b.className='newbar';document.body.appendChild(b)}
  /* the questions started again from a wardrobe: the way back to it, as it was, without going through them all */
  if(!S.newWard){b.innerHTML=`<span>Questions again: <b></b></span><button type="button" id="newcancel">Back to the wardrobe</button>`;b.querySelector('b').textContent=S.restart.name;$('newcancel').onclick=backToWard;return}
  b.innerHTML=`<span>New wardrobe: <b></b></span><button type="button" id="newcancel">Cancel</button>`;b.querySelector('b').textContent=S.newWard.name;
  $('newcancel').onclick=cancelNew}
function backToWard(){const who=S.restart&&S.restart.who;OWNRUN=null;Object.assign(S,blankS(),{caps:FoldedStore.capsOf(),where:FoldedStore.whereOf(),whimsy:null});newBar();if(who)S.who=who;S.way=S.way||'both';openWardrobe()}
function cancelNew(){const who=S.newWard&&S.newWard.who;OWNRUN=null;Object.assign(S,blankS(),{caps:FoldedStore.capsOf(),where:FoldedStore.whereOf(),whimsy:null});newBar();S.who=who;S.way=S.way||'both';openWardrobe()}
/* the answers a wardrobe was made with: its own, else the person's */
/* caps, where to look and the whimsy dial start from the wardrobe's own values (or blank), never from an earlier run */
function ownRun(who){const e=SAVED&&SAVED.people[who];S.caps=FoldedStore.capsOf();S.where=FoldedStore.whereOf();S.whimsy=null;if(!e)return null;
  const w=FoldedStore.currentWardrobe(e),a=FoldedStore.answersOf(e,w);
  S.caps=FoldedStore.capsOf(a.caps);S.where=FoldedStore.whereOf(a.where);S.whimsy=FoldedStore.whimsyOf(w.whimsy);if(w.painter)S.tool=w.painter;return {e,w,a}}
function prefillFrom(who){const r=ownRun(who);if(!r)return;const a=r.a,p=a.profile||{};
  S.shape=p.shape||null;S.build=p.build||null;
  /* a saved shape belongs to one body set: use that set, and drop the shape if neither has it */
  if(S.shape){const sd=[['f',SHF],['m',SHM]].find(([k,l])=>(!p.set||p.set===k)&&l.some(x=>x[0]===S.shape));if(sd)S.set=sd[0];else{S.shape=null;S.build=null}}
  /* (v46) the "Real men wear ruffles" switch comes with the answers it was saved with */
  S.allStyles=p.allStyles===true;
  (Array.isArray(p.shadeList)?p.shadeList:[]).forEach(x=>{S.shades[String(x).toLowerCase()]=true});
  (Array.isArray(p.avoid)?p.avoid:[]).forEach(x=>{if(!S.shades[String(x).toLowerCase()])S.avoid[String(x).toLowerCase()]=true});
  S.cuts=Object.assign({},FoldedStore.splitStyles(p.styles).main);
  (Array.isArray(p.comfort)?p.comfort:[]).forEach(c=>{if(FoldedStore.COMFORT.includes(c))S.comfort[c]=true});
  S.way=['make','find','both'].includes(a.way)?a.way:null}
/* "Make a new wardrobe" (v39): pauses the wardrobe that's open (it stays exactly as it is) and runs the questions for the new one */
window.askNewWardrobe=async(o)=>{const who=o.who;
  if(window.wardPause&&await window.wardPause()===false){if($('nwerr'))$('nwerr').textContent="It couldn't be saved just now, so nothing changed.";if($('nwgo'))$('nwgo').disabled=false;return false}if($('againask'))$('againask').remove();if(window.FoldedLook)window.FoldedLook.close();window.WARD_ON=false;$('ward').classList.remove('on');$('again').classList.remove('on');$('skip')&&$('skip').classList.add('gone');
  try{SAVED=FoldedStore.normalize(await HOST.load())}catch(e){}
  Object.assign(S,blankS(),{caps:FoldedStore.capsOf(),where:FoldedStore.whereOf(),whimsy:null});
  S.who=who;S.mode=isComp(who)?modeFor(who):null;S.newWard={who,name:o.name,trend:o.trend||'everyday'};
  if(!o.blank)prefillFrom(who);
  screen()};
const againDialog=(start,trend)=>{if($('againask'))return;const d=document.createElement('div');d.className='againask';d.id='againask';d.setAttribute('role','dialog');d.setAttribute('aria-label',start==='new'?'Make a new wardrobe':'Start the questions again');
  const who=window.wardWhose?window.wardWhose():null,whose=who?`${esc(who.name)}'s ${esc(who.wardrobe)}`:'this wardrobe',n=(k,w)=>`${k} ${w}${k===1?'':'s'}`;
  const close=()=>{d.remove();$('again').focus()};
  const ask=()=>{d.innerHTML=`<p>Start the questions again?</p><small>What's hanging in ${whose}: keep it and anything new joins it, start this one fresh, or make a new wardrobe beside it.</small><div class="againrow"><button class="ago" id="againyes">Keep this wardrobe</button><button class="ano" id="againfresh">Start this one fresh</button>${who?'<button class="ano" id="againnew">Make a new wardrobe</button>':''}<button class="ano" id="againno">Not now</button></div>`;
    $('againyes').onclick=go;$('againno').onclick=close;$('againfresh').onclick=sure;if($('againnew'))$('againnew').onclick=()=>fresh(false);$('againyes').focus()};
  const sure=()=>{d.innerHTML=`<p>Clear ${whose}?</p><small>Every piece and outfit in it goes${who?` (${n(who.pieces,'piece')}, ${n(who.outfits,'outfit')})`:''}, and so do its sections, which start again as just Casual. It can't be undone. Its name and look stay. Nobody else's wardrobe is touched.</small><span class="againerr" id="againerr" aria-live="polite"></span><div class="againrow"><button class="ago warn" id="againclear">Clear it and start fresh</button><button class="ano" id="againback">Keep it after all</button></div>`;
    $('againback').onclick=ask;$('againclear').onclick=async()=>{$('againclear').disabled=true;const ok=window.wardFresh?await window.wardFresh():true;
      if(!ok){$('againclear').disabled=false;$('againerr').textContent="It couldn't be cleared just now, so nothing changed.";return}go()};$('againback').focus()};
  /* the new wardrobe's name, and whether its questions start from this wardrobe's answers (kindest, and the default) or blank */
  const fresh=(fromMenu)=>{let name='Wardrobe 2',k=2;const names=((who&&who.names)||[]).map(x=>x.toLowerCase());while(names.includes(name.toLowerCase()))name=`Wardrobe ${++k}`;let blank=false;
    d.innerHTML=`<p>Make a new wardrobe</p><small>For ${esc(who?who.name:'them')}. ${whose} stays exactly as it is.</small><label class="nwl">Name <input id="nwname" maxlength="24" value="" aria-label="Wardrobe name"></label><div class="nwseg" role="group" aria-label="How the questions start"><button type="button" id="nwfill" aria-pressed="true">Start from ${who?esc(who.wardrobe)+"'s answers":'the current answers'}</button><button type="button" id="nwblank" aria-pressed="false">Start blank</button></div><small id="nwtip">The questions come pre-filled, so you only change what's different.</small><span class="againerr" id="nwerr" aria-live="polite"></span><div class="againrow"><button class="ago" id="nwgo">Start the questions</button><button class="ano" id="nwno">${fromMenu?'Not now':'Back'}</button></div>`;
    const inp=$('nwname');inp.value=name;inp.focus();inp.select();
    const set=b=>{blank=b;$('nwfill').setAttribute('aria-pressed',!b);$('nwblank').setAttribute('aria-pressed',b);$('nwtip').textContent=b?'The questions start empty, as the very first time.':"The questions come pre-filled, so you only change what's different."};
    $('nwfill').onclick=()=>set(false);$('nwblank').onclick=()=>set(true);
    $('nwno').onclick=fromMenu?close:ask;
    const go2=async()=>{const nm=inp.value.trim().replace(/ +/g,' ');
      if(!nm){$('nwerr').textContent='Give it a name first.';return}
      if(names.includes(nm.toLowerCase())){$('nwerr').textContent=`There's already a wardrobe called ${nm}.`;return}
      $('nwgo').disabled=true;await window.askNewWardrobe({who:who.person,name:nm,blank,trend})};
    $('nwgo').onclick=go2;inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go2()}}};
  document.body.appendChild(d);
  d.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  const go=async()=>{if(window.wardPause&&await window.wardPause()===false){const c=$('againclear');if(c)c.disabled=false;const e=$('againerr');if(e)e.textContent="It couldn't be saved just now, so the questions didn't start. The red note says why.";return}d.remove();if(window.FoldedLook)window.FoldedLook.close();window.WARD_ON=false;$('ward').classList.remove('on');$('again').classList.remove('on');$('skip')&&$('skip').classList.add('gone');
    /* what's saved now (who decides may have changed in the wardrobe), so the first screen shows it as it is */
    try{SAVED=FoldedStore.normalize(await HOST.load())}catch(e){}
    Object.assign(S,blankS());S.restart=who?{who:who.person,name:`${who.name}'s ${who.wardrobe}`}:{who:null,name:'the wardrobe'};ownRun(who&&who.person);screen()};
  if(start==='new'&&who)fresh(true);else ask()};
$('again').onclick=()=>againDialog('ask');
window.openNewWardrobe=o=>againDialog('new',o&&o.trend);
'''+js[b:]
emb='const WARD='+json.dumps({'css':wcss,'html':'<div class="wbody">'+whtml+'</div>'}).replace('</','<\\/')+';\n'+start.replace('</','<\\/')+'\n'
host=open(SRC+'hosts/'+HOST+'.js').read(); make=open(SRC+'make.js').read()+'\n;'+open(SRC+'store.js').read()+'\n;'+open(SRC+'extras.js').read()+'\n;'+open(SRC+'section-styles.js').read()
js=js.replace('<script>\n(function(){','<script>\n;'+host.replace('</','<\\/')+'\n;'+make.replace('</','<\\/')+'\n;'+emb+'(function(){',1)
look=open(SRC+'look.html').read()
open(OUT+('index.html' if HOST=='demo' else HOST+'.html'),'w').write(head+'\n'+css+'\n</style>\n'+html+js+look)
print('built',len(head+css+html+js))
