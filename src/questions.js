<script>
(function(){
const SHF=[['hourglass','Hourglass'],['pear','Pear'],['round','Round'],['straight','Straight'],['invtri','Inverted triangle']];
const SHM=[['rectangle','Rectangle'],['triangle','Triangle'],['invtri','Inverted triangle'],['trapezoid','Trapezoid'],['oval','Oval']];
const FAMS=FoldedStore.PALETTE;
const CUTG=FoldedStore.STYLE_GROUPS;
/* who's here comes from the host. The companion asking the questions is the person's own companion. */
const GUARD=window.FoldedHost?FoldedStore.guard(window.FoldedHost):null,HOST=GUARD?GUARD.host:window.FoldedHost;
/* a read or save that failed is said plainly, wherever she is (the wardrobe shares this: FoldedStore.guard) */
if(GUARD)GUARD.onProblem(m=>{let b=document.getElementById('saveprob');if(!m){if(b)b.remove();return}
  if(!b){b=document.createElement('div');b.id='saveprob';b.setAttribute('role','alert');b.style.cssText='position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;max-width:min(560px,92vw);padding:10px 16px;border-radius:12px;background:#3a1d1d;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)';document.body.appendChild(b)}
  b.textContent=m});
/* (v49) a host's own note for wherever finding happens (optional): the demo host's says its shops are pretend; a real host sets none */
const FINDNOTE=HOST&&typeof HOST.findNote==='string'?HOST.findNote.trim().slice(0,160):'';
const findNoteHtml=()=>FINDNOTE?`<p class="placeline findnote">${esc(FINDNOTE)}</p>`:'';
/* whatever is picked says so out loud: tiles, shades, verdicts and family buttons carry aria-pressed from their 'on' state */
let syncing=false;
const syncPressed=()=>{syncing=false;const rm=document.getElementById('room');
  rm.querySelectorAll('.tile,.chip,.seg button').forEach(b=>{const v=String(b.classList.contains('on'));if(b.getAttribute('aria-pressed')!==v)b.setAttribute('aria-pressed',v)});
  rm.querySelectorAll('.fams button').forEach(b=>{if(b.classList.contains('on')){if(b.getAttribute('aria-current')!=='true')b.setAttribute('aria-current','true')}else if(b.hasAttribute('aria-current'))b.removeAttribute('aria-current')})};
new MutationObserver(()=>{if(!syncing){syncing=true;queueMicrotask(syncPressed)}})
  .observe(document.getElementById('room'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
document.documentElement.lang=document.documentElement.lang||'en';
let HP=[],PEOPLE=[],TOOLS=[],SAVED=null,HPLACE=null;
/* (v52) until the host has answered people() and load(), the first screen is a quiet dot, never the "no one is here" setup message */
let LOADING=true;
/* Where she is, for finding pieces in shops: the host's place (host.md, place()) if it gives one; otherwise the country
   she typed once, saved with the wardrobe. Only ever the country (and currency): never a town or a name. */
const placeNow=()=>HPLACE||(SAVED&&SAVED.place)||null;
Promise.resolve(HOST.place?HOST.place():null).catch(()=>null).then(p=>{HPLACE=FoldedStore.placeOf(p);if(STEPS[S.step]==='fetch'){const o=$('opts');if(o){o.dataset.for='';patch()}}});
/* someone who stepped out of the room while she was answering for them (host.md, onPeopleChanged): their record is kept so their
   name still reads, and so do her answers. They're in GONE only while they are away. */
const GONE={};
const P=id=>HP.find(x=>x.id===id)||GONE[id]||{id,name:id||'',kind:'person',figures:'f'};
const away=()=>!!(S.who&&GONE[S.who]&&!HP.some(x=>x.id===S.who));
/* (v52) her companions: `companions: [id, ...]` on the person, or the old single `companion`. Whoever speaks for her wardrobe: the one she addressed
   (ADDR, set when she picks a companion's tile), else the first of her list. */
let ADDR=null;
/* (v59) with several of hers, the line of names at the top says who's with her: she ticks any of them, one, two or all
   (never none). Whoever's ticked take turns asking her questions, share her first pieces, and are kept on the wardrobe
   (its `with`), so its "Asking:" and its fetches are theirs. Not on a new wardrobe's questions, nor a companion's own. */
const pickable=()=>HERS().length>1&&!(S.who&&isComp(S.who))&&!S.newWard;
const HERS=()=>{const me=HP.find(x=>x.kind==='person');return me?FoldedStore.companionsOf(me,HP):[]};
/* who's with her: what she ticked here, else what her open wardrobe kept, else all of hers; always in her list's order */
function savedWith(){try{const me=(S.who&&HP.find(x=>x.id===S.who&&x.kind==='person'))||HP.find(x=>x.kind==='person');if(!me||!SAVED)return null;const w=FoldedStore.currentWardrobe(FoldedStore.personEntry(FoldedStore.normalize(SAVED),me));return Array.isArray(w&&w.with)?w.with:null}catch(e){return null}}
const WITH=()=>{const l=HERS();if(!pickable())return l;if(!S.with)S.with=savedWith()||[];const w=l.filter(x=>(S.with||[]).includes(x));return w.length?w:l};
/* who speaks now: with several ticked, they take turns, one question each; else the one she addressed, else the first of hers */
const SPK=()=>{const l=HERS();let id;if(pickable()){const w=WITH();id=w[(S.step||0)%w.length]}else id=l.includes(window.FOLDED_ASK)?window.FOLDED_ASK:l.includes(ADDR)?ADDR:l[0];return (id&&HP.find(x=>x.id===id))||HP.find(x=>x.kind==='companion')||{id:'',name:'',initials:''}};
const nick=id=>{const x=P(id);return x.short||x.name};
/* Everyone who can speak here: the companions, side by side, each in their own colour. Whoever's wardrobe it is
   speaks for it when it's a companion's own; for the person's, their companion does. */
const COMPS=()=>HP.filter(x=>x.kind==='companion');
const TONES=['ry','la','c3'];
const toneOf=id=>{const i=COMPS().findIndex(x=>x.id===id);return i<0?'':TONES[i%TONES.length]};
/* A host's own colour for a companion (v44, host.md "colour"): used everywhere Folded colours them, in place of the three tones, by class tc and the
   --tone custom properties (FoldedStore.toneFrom works out the light tint for these dark grounds and the deep shade for the wardrobe's light ones). */
const hostTone=id=>{const x=HP.find(c=>c.id===id);   /* (v52) a person's own colour too, not only a companion's */
  return x?FoldedStore.toneFrom(x.colour):null};
const toneVars=id=>{const t=hostTone(id);return t?{'--tone':t.tone,'--tone-hi':t.hi,'--tone-lo':t.lo,'--tone-ink':t.ink}:{}};
const toneStyle=id=>Object.entries(toneVars(id)).map(([k,v])=>k+':'+v).join(';');
const toneClass=(id,pre='')=>hostTone(id)?'tc':(toneOf(id)?pre+toneOf(id):'');
const setTone=(el,id)=>{const v=toneVars(id);['--tone','--tone-hi','--tone-lo','--tone-ink'].forEach(k=>v[k]?el.style.setProperty(k,v[k]):el.style.removeProperty(k))};
const isComp=id=>P(id).kind==='companion'&&HP.some(x=>x.id===id);
const SPEAKER=()=>S.who&&isComp(S.who)?P(S.who):SPK();
/* who we're dressing, from the speaker's side: you, me, or them by name */
const role=()=>!S.who?'you':S.who===SPEAKER().id?'me':P(S.who).kind==='person'?'you':'them';
/* the person tiles' rows: id, initials, tone, how they're called, name */
const peopleRows=()=>{const me=SPK().id;return HP.map(x=>[x.id,x.initials||x.name[0],toneClass(x.id),x.kind==='person'?'you':x.id===me?'me':(x.short&&x.short!==x.name?x.short:''),x.name,toneStyle(x.id),phImg(x)])};
/* (v53) a person's own photo, where their initials would be: a round crop over them, shown only once it has loaded (class hasph on its holder
   hides the initials), and taken away again if it fails, so the initials and colour are all that's left. Display only: it is never sent anywhere. */
const phImg=x=>{const u=FoldedStore.photoOf(x);return u?`<img class="ph" data-ph src="${esc(u)}" alt="" draggable="false" referrerpolicy="no-referrer">`:''};
document.addEventListener('load',e=>{const t=e.target;if(t&&t.matches&&t.matches('img[data-ph]')&&t.parentElement)t.parentElement.classList.add('hasph')},true);
document.addEventListener('error',e=>{const t=e.target;if(t&&t.matches&&t.matches('img[data-ph]'))t.remove()},true);
Promise.all([Promise.resolve(HOST.people()).catch(()=>[]),Promise.resolve(HOST.load()).catch(()=>null)]).then(([ps,saved])=>{LOADING=false;HP=ps||[];SAVED=FoldedStore.normalize(saved);
  PEOPLE=peopleRows();
  const D=FoldedStore.normalize(saved);
  /* the questions have been done before: open straight into the wardrobe. They only come back when chosen. */
  if(D.started&&HP.length&&S.step===0){S.who=HP.some(x=>x.id===D.last)?D.last:HP[0].id;const e=D.people[S.who]||{};S.way=e.way||'both';S.where=FoldedStore.whereOf(e.where);openWardrobe();return}
  if(!S.who||STEPS[S.step]==='who')screen()});
Promise.resolve(HOST.renderers?HOST.renderers():[]).then(t=>{TOOLS=t||[];if(!S.tool&&TOOLS.length)S.tool=(TOOLS.find(x=>x.ready)||TOOLS[0]).name});
/* styles that tend to work with each shape. A guide, never a rule: only ever shown as a positive dot. */
const SUITS={hourglass:['vneck','wrapneck','sweetheart','scoop','belted','wrapdress','fitflare','sheath','pencil','wrapskirt','highwaist','bootcut','tiefront','ruching','tailored','cardigan','blouse','straight'],
  pear:['boat','offshoulder','square','puff','flutter','cap','cowl','ruffles','aline','alinedress','fitflare','empire','highwaist','wide','bootcut','flare','midi','blazer'],
  round:['vneck','scoop','cowl','empire','shift','tunic','alinedress','wrapdress','threequarter','longline','straight','bootcut','buttonthrough','maxidress','cardigan','overcoat','relaxed'],
  straight:['belted','peplum','ruffles','sweetheart','boat','puff','wrapdress','fitflare','tiered','pleatedskirt','circle','cropped','flare','wide','ruching','smocking','highwaist'],
  invtri:['vneck','scoop','raglan','aline','circle','pleatedskirt','tiered','maxi','wide','flare','bootcut','culottes','cargo','fitflare','wrapdress','peplum'],
  rectangle:['crew','henley','henleytop','overshirt','chore','fieldjacket','straight','slim','regular','layered','turtlejumper','denimjacket'],
  triangle:['crew','boat','blazer','chore','fieldjacket','peacoat','straight','bootcut','regular','overshirt','denimjacket'],
  trapezoid:['crew','henley','polo','tailored','slim','slimtaper','straight','blazer','tshirt','bomber'],
  oval:['vneck','henley','overshirt','chore','overcoat','straight','regular','relaxedfit','longline','cardigan','buttonup']};
/* (v52) the men's Inverted triangle shares its key with the women's, so it has a list of its own (no peplum, circle skirts or wrap dresses) */
const SUITS_M={invtri:['vneck','raglan','henley','crew','overshirt','chore','bomber','straight','regular','relaxedfit','wide','bootcut','cargo']};
const suits=k=>{const l=S.shape&&((setOf()!=='f'&&SUITS_M[S.shape])||SUITS[S.shape]);return !!(l&&l.includes(k))};
const SHAPELINE={hourglass:'Wrap that ties at the waist. Made for your shape.',pear:'Square neck, a bit of shoulder. Works with your shape.',round:'Long, easy V-neck. Works with your shape.',straight:'Belted at the waist. Gives it a line. Kept.',invtri:'Full skirt to balance the shoulders. Kept.',rectangle:'Overshirt over a henley. Easy.',triangle:'Something with a bit of shoulder to it. Yes.',trapezoid:'Plain crew, cut close. Yes.',oval:'Open overshirt, long line. Good.'};
/* (v52) the men's Inverted triangle shares its key with the women's, so it has its own line: menswear, not a skirt */
const SHAPELINE_M={invtri:'Straight, slightly relaxed trousers to balance the shoulders. Kept.'};
const shapeLine=()=>S.shape?((setOf()!=='f'&&SHAPELINE_M[S.shape])||SHAPELINE[S.shape]||''):'';
const COMFORT=FoldedStore.COMFORT;
const CAPS=FoldedStore.MAIN;
const capMin=k=>k==='dress'?0:1;
const hex2=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const shadesOf=FoldedStore.shadesOf;
/* 'own': a companion answering their own questions (when she chooses to let them); skipped otherwise */
const STEPS=['who','own','shape','colours','cuts','fetch','think'];
const S={step:0,with:null,who:null,mode:null,own:null,set:null,shape:null,build:null,fam:0,shades:{},avoid:{},avmode:false,cuts:{},cutg:0,allStyles:null,comfort:{},way:null,where:FoldedStore.whereOf(),country:'',whimsy:null,tool:'',caps:FoldedStore.capsOf()};
const room=document.getElementById('room'),$=id=>document.getElementById(id);
const setOf=()=>S.set||P(S.who).figures||'f';
const SH=()=>setOf()==='f'?SHF:SHM;
const body=(k,b='medium')=>`bodies/${setOf()}-${k}-${b}.png`;
/* (v46) "Real men wear ruffles": on a man's set (the men's figures, for anyone but the person Folded belongs to) the style drawings start neutral,
   and a switch shows the ones that wait behind it. Remembered with the answers (profile.allStyles); null means not touched this time, so the
   saved one counts. Off only hides: picks made on hidden styles are kept and sent. */
const menSet=()=>!!S.who&&FoldedStore.mensSet(setOf(),P(S.who).kind);
const savedAll=who=>{const e=SAVED&&SAVED.people[who];if(!e||!e.wardrobes)return false;const a=FoldedStore.answersOf(e,FoldedStore.currentWardrobe(e));return !!(a.profile&&a.profile.allStyles===true)};
const allOn=()=>S.allStyles!=null?!!S.allStyles:savedAll(S.who);
const showAll=()=>!menSet()||allOn();
const visG=()=>FoldedStore.styleGroups(showAll());
/* how the companion refers to whoever we're dressing */
const them=()=>({you:'you',me:'me',them:nick(S.who)})[role()];
const their=()=>({you:'your',me:'my',them:nick(S.who)+"'s"})[role()];
const ICON={make:'<svg viewBox="0 0 64 64"><path d="M14 50l4-14 26-26 10 10-26 26z"/><path d="M40 14l10 10"/><path d="M14 50l14-4"/></svg>',
  find:'<svg viewBox="0 0 64 64"><circle cx="28" cy="28" r="15"/><path d="M39 39l13 13"/></svg>',
  both:'<svg viewBox="0 0 64 64"><path d="M8 46l3-10 18-18 7 7-18 18z"/><circle cx="42" cy="26" r="11"/><path d="M50 34l9 9"/></svg>'};

function past(q,id='pa'){return `<div class="past"><div class="pq">${q}</div><div class="pa" id="${id}"></div></div>`}
/* the header: every companion here, side by side in their own colours; whoever's speaking now stands out */
const RY=()=>{const cs=COMPS(),sp=SPEAKER();if(!cs.length)return sp.id?`<div class="who"><i>${esc(sp.initials||sp.name.slice(0,2))}${phImg(sp)}</i>${esc(sp.name)}</div>`:'<div class="who"></div>';
  /* (v59) hers, with several of them: the names are toggles (who's with her), each a button that says whether they are */
  if(pickable()){const l=HERS(),w=WITH();return `<div class="who whos pick" id="whos" role="group" aria-label="Who's with you">${cs.filter(c=>l.includes(c.id)).map(c=>{const on=w.includes(c.id),n=c.short||c.name;return `<button type="button" aria-pressed="${on}"${on&&w.length===1?' aria-disabled="true"':''} title="${esc(on?(w.length>1?n+' is with you. Tap to leave them out':n+' is with you, and stays: one of them always is'):'Bring '+n+' in')}" class="wh ${toneClass(c.id)}${on?' on':''}${c.id===sp.id?' sp':''}"${toneStyle(c.id)?` style="${toneStyle(c.id)}"`:''} data-wh="${esc(c.id)}"><i aria-hidden="true">${esc(c.initials||c.name.slice(0,2))}${phImg(c)}</i>${esc(c.name)}<span class="tk" aria-hidden="true">${on?'✓':''}</span></button>`}).join('')}<span class="whosay" id="whosay" aria-live="polite"></span></div>`}
  return `<div class="who whos" id="whos">${cs.map(c=>`<span class="wh ${toneClass(c.id)}${c.id===sp.id?' on':''}"${toneStyle(c.id)?` style="${toneStyle(c.id)}"`:''} data-wh="${esc(c.id)}"><i>${esc(c.initials||c.name.slice(0,2))}${phImg(c)}</i>${esc(c.name)}</span>`).join('')}</div>`};
const markSpeaker=()=>{const sp=SPEAKER().id,h=room.querySelector('#whos'),pick=h&&h.classList.contains('pick'),w=pick?WITH():null;
  room.querySelectorAll('#whos [data-wh]').forEach(x=>{const id=x.dataset.wh;if(pick){const on=w.includes(id);x.classList.toggle('on',on);x.classList.toggle('sp',id===sp);x.setAttribute('aria-pressed',String(on));if(on&&w.length===1)x.setAttribute('aria-disabled','true');else x.removeAttribute('aria-disabled');const t=x.querySelector('.tk');if(t)t.textContent=on?'✓':''}else x.classList.toggle('on',id===sp)})};
/* (v59) on the last question, who brings her first pieces: whoever's with her, said plainly, kept in step as she ticks */
const bringLine=()=>{const w=WITH().map(nick);if(w.length<2)return w.length?`${w[0]} brings them.`:'';return `${w.slice(0,-1).join(', ')} and ${w[w.length-1]} share them, each bringing their own.`};
function bringFix(){const b=$('bringwho');if(!b)return;if(!pickable()){b.remove();return}b.textContent=bringLine()}
/* (v59) she brings one of hers in, or lets them go (never the last): the tiles' "me" and the line follow who speaks now,
   and whoever's just come in says so. Focus stays on the name she tapped. */
function toggleWith(id){const l=HERS();if(!pickable()||!l.includes(id))return;const w=WITH(),on=w.includes(id);
  if(on&&w.length===1){const b=room.querySelector(`#whos [data-wh="${CSS.escape(id)}"]`);if(b){b.classList.remove('nope');void b.offsetWidth;b.classList.add('nope')}
    /* said, not only shaken: for reduced motion and screen readers too */
    const n=$('whosay');if(n){n.textContent='';setTimeout(()=>{n.textContent=`${nick(id)} stays: one of them is always with you.`},30)}return}
  const was=SPK().id;S.with=on?w.filter(x=>x!==id):l.filter(x=>x===id||w.includes(x));
  if(!WITH().includes(window.FOLDED_ASK))window.FOLDED_ASK=on&&id===window.FOLDED_ASK?WITH()[0]:window.FOLDED_ASK;
  PEOPLE=peopleRows();const t=$('people');if(t&&STEPS[S.step]==='who'){t.innerHTML=tilesHtml()}
  const h=room.querySelector('#whos');if(h)h.outerHTML=RY();wire();patch();
  if(STEPS[S.step]==='who'&&S.who&&!isComp(S.who)&&(SPK().id!==was||!on)){say(HOST.voice(S.who).picked||'');chime()}markSpeaker();bringFix();
  const nb=[...room.querySelectorAll('#whos [data-wh]')].find(x=>x.dataset.wh===id);if(nb)nb.focus({preventScroll:true})}
/* the two ways a companion's own wardrobe can go: they answer and choose everything (she can still question any of
   it), or together (she goes through the questions; they still bring what they'd want). The same choice as "who
   decides" in the wardrobe (decides: 'them' or 'together'). */
/* what's saved shows as chosen; "you decide" (set in the wardrobe) is neither of these two, so neither shows, the
   questions go together, and it stays "you decide" unless she picks one here */
const modeFor=id=>{const e=SAVED&&SAVED.people[id];const d=e&&e.decides||P(id).decidesByDefault||'them';return d==='them'?'them':d==='together'?'together':null};
const ownStep=()=>S.who&&isComp(S.who)&&S.mode==='them';
const skipOwn=i=>STEPS[i]==='own'&&!ownStep();
/* forward or back a step, past the companion's own answers when she's going through them together */
function go(d){let i=S.step+d;while(i>0&&i<STEPS.length-1&&skipOwn(i))i+=d;if(i<0||i>STEPS.length-1)return;S.step=i;screen()}
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Build a screen once (with its entrance); after that, only patch what changed. */
const tilesHtml=()=>PEOPLE.map(([n,ini,c,d,nm,sty,ph])=>`<button class="tile" data-n="${esc(n)}" aria-label="${esc(nm)}${d?', '+esc(d):''}"><span class="face ${c}"${sty?` style="${sty}"`:''} aria-hidden="true">${esc(ini)}${ph}</span><span>${esc(nm)}</span><small>${esc(d)}</small></button>`).join('');
function screen(){
  document.querySelector('.app').classList.toggle('loading',LOADING);
  if(LOADING){room.innerHTML='<div class="loaddot" role="status" aria-label="Loading"></div>';return}
  const s=STEPS[S.step];let h='';
  if(s==='who'){h=`<div class="past"></div>${RY()}
    <blockquote>Before anything else. Who are we dressing?</blockquote>
    <p class="lockwhy" id="lockwhy"></p><div class="tiles" id="people">${tilesHtml()}</div>${PEOPLE.length?'':'<p class="nobody">No one is here yet. The app Folded lives in hasn\'t said who\'s here: that\'s <code>people()</code> in its host (COMPANION.md).</p>'}
    <div class="modes wait" id="modes" role="radiogroup" aria-label="How it goes"></div>
    <div class="fwd wait" id="fwdrow"><button class="reply move" id="fwd">Move to shape</button></div>
    <div class="cvoice" id="ry"></div><div class="cvoice chime" id="chime" aria-live="polite"></div>`}
  if(s==='own'){h=`${past('Who are we dressing?')}${RY()}
    <blockquote id="ownq"></blockquote>
    <div class="ownlines" id="ownlines" aria-live="polite"></div>
    <div class="ownsum" id="ownsum"></div>
    <div class="fwd wait" id="fwdrow"><button class="reply move" id="fwd">Start looking</button><button class="skipon" id="ownedit">or go through them together</button></div>
    <div class="cvoice" id="ry"></div>`}
  if(s==='shape'){h=`${past('Who are we dressing?')}${RY()}
    <blockquote>Start with the easy one. Which shape is closest to ${esc(them())}?</blockquote>
    <div class="tiles" id="shapes"></div>
    <div class="followup wait" id="fu"><p class="sub">And how full?</p><div class="tiles" id="builds"></div></div>
    <div class="fwd wait" id="fwdrow"><button class="reply move" id="fwd">Move to colours</button></div>
    <button class="otherset" id="otherset">Show the other set</button>
    <div class="cvoice" id="ry"></div>`}
  if(s==='colours'){h=`${past(`Which shape is closest to ${esc(them())}?`)}${RY()}
    <blockquote id="cq"></blockquote><div class="chips" id="chips"></div><div class="scale"><span>lighter</span><span>deeper</span></div>
    <div class="avoidrow"><span class="avseg" role="group" aria-label="Tapping a shade means"><button type="button" id="mwear">I'd wear it</button><button type="button" id="mavoid">I'd avoid it</button></span><button type="button" class="avall" id="avall"></button><small>Optional. Skip it and nothing is avoided.</small></div>
    <div class="fwd"><button class="reply move" id="nextfam"></button><button class="skipon" id="skipon">or move to styles</button></div><div class="fams" id="fams"></div><div class="cvoice" id="ry"></div>`}
  if(s==='cuts'){h=`${past('Which of these would you actually wear?')}${RY()}
    <blockquote class="cq" id="cutq"></blockquote>
    <div class="groups"><div class="fams" id="cgroups"></div><span class="suitkey" id="suitkey"><i class="suit"></i>works with your shape <em>(a guide, not a rule)</em></span></div>
    <label class="ruff" id="ruff" hidden><button type="button" class="tog" id="rufftog" role="switch" aria-checked="false" aria-labelledby="rufftitle" aria-describedby="ruffnote"></button><span class="rufft"><b id="rufftitle">Real men wear ruffles</b><em id="ruffnote">Get in touch with your feminine side: skirts, silk and puff sleeves, no judgement.</em></span></label>
    <div class="cuts" id="cutgrid"></div>
    <div class="fwd"><button class="reply move" id="nextgroup"></button><button class="skipon" id="skipon">or move to fetching</button></div>
    <div class="comfy"><p class="sub">And for comfort?</p><div class="cchips">${COMFORT.map(c=>`<button class="cchip" data-cf="${c}" aria-pressed="false">${c}</button>`).join('')}</div></div>
    <div class="cvoice" id="ry"></div>`}
  if(s==='fetch'){h=`${past('What should I never bring?')}${RY()}
    <blockquote>Last one. How do you want me to bring them?</blockquote>
    <div class="tiles" id="ways">${[['make','Make them','I draw them with the image model you choose.'],['find','Find them','Real pieces from real shops.'],['both','Both','Some of each.']].map(([k,l,d])=>`<button class="tile" data-w="${k}"><span class="glyph">${ICON[k]}</span><span>${l}</span><small>${d}</small></button>`).join('')}</div>
    ${pickable()?`<p class="placeline" id="bringwho" aria-live="polite">${esc(bringLine())}</p>`:''}
    <div class="followup wait" id="fu"><p class="sub">And how many of each, to start?</p>
      <div class="caps">${CAPS.map(([k,l])=>`<div class="cap"><b>${l}</b><div class="st"><button data-c="${k}" data-d="-1" aria-label="Fewer ${l}">−</button><span id="cap-${k}">${S.caps[k]}</span><button data-c="${k}" data-d="1" aria-label="More ${l}">+</button></div></div>`).join('')}</div>
      <div class="opts" id="opts"></div></div>
    <div class="fwd wait" id="fwdrow"><button class="reply move" id="fwd">Start generating</button></div>
    <div class="cvoice" id="ry"></div>`}
  if(s==='think'){h=`<div class="past"></div><div class="who" id="lookhead"><i class="${toneClass(SPEAKER().id)}"${toneStyle(SPEAKER().id)?` style="${toneStyle(SPEAKER().id)}"`:''}>${esc(SPEAKER().initials||'')}${phImg(SPEAKER())}</i><span>${esc(SPEAKER().name)} is looking</span><span class="pulse"></span></div>${FoldedStore.finds(S.way)?findNoteHtml():''}
    <div class="lookcount" id="lookcount"></div><div class="looking" id="lines"></div>
    <button class="ghost pstop" id="pstop" type="button">Stop</button><button class="next openit" id="openit" disabled>Open ${esc(their())} wardrobe</button>`}
  if($('qbar'))$('qbar').querySelectorAll('.reply.move').forEach(x=>x.remove());/* (phone layout) the last step's way forward, if it was lent to the bottom bar */
  room.classList.remove('enter');void room.offsetWidth;room.innerHTML=h;room.classList.add('enter');
  room.querySelectorAll('blockquote').forEach(q=>{q.setAttribute('role','heading');q.setAttribute('aria-level','1')});
  const ry=$('ry');if(ry)ry.setAttribute('aria-live','polite');const ln=$('lines');if(ln)ln.setAttribute('aria-live','polite');
  $('foot').classList.toggle('gone',s==='think');
  $('skip')&&$('skip').classList.toggle('gone',s==='think'||!!window.WARD_ON);
  {const cc=[...room.querySelectorAll('.cchip')];if(cc.length%2)cc.reduce((a,b)=>b.textContent.length>a.textContent.length?b:a).classList.add('wide')}/* (phone, section 2) no chip left on its own */
  wire();patch();newBar();leftNote();bars();
  /* (v45, Tris) a new question starts at its top: the page kept wherever the last one was scrolled to */
  if(SHOWN!==S.step){SHOWN=S.step;const se=document.scrollingElement||document.documentElement;if(se.scrollTop>0)se.scrollTo({top:0,behavior:calmQ()?'auto':'smooth'})}
  if(s==='think')look();
  if(s==='own')ownAnswers();
}
let SHOWN=-1;
const calmQ=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
/* (v45, Tris) a line that lands below the fold is brought into view, as long as she was following along (the line before it was in view):
 * if she scrolled back up to read, she's left where she is */
function followLine(el){if(!el||!el.isConnected)return;const prev=el.previousElementSibling,H=innerHeight||document.documentElement.clientHeight;
  if(prev&&prev.getBoundingClientRect().top>H)return;const r=el.getBoundingClientRect();if(r.bottom<=H-8&&r.top>=0)return;
  el.scrollIntoView({block:'nearest',behavior:calmQ()?'auto':'smooth'})}
function wire(){
  room.querySelectorAll('#whos button[data-wh]').forEach(b=>b.onclick=()=>toggleWith(b.dataset.wh));
  room.querySelectorAll('#people .tile').forEach(b=>b.onclick=()=>{if(S.newWard)return;if(P(b.dataset.n).kind==='companion'&&HERS().includes(b.dataset.n)){ADDR=b.dataset.n;window.FOLDED_ASK=ADDR}   /* (v52) the companion she picked is the one who speaks in hers */
  if(S.who!==b.dataset.n){S.who=b.dataset.n;S.whimsy=null;S.set=null;S.allStyles=null;S.shape=null;S.build=null;S.own=null;S.mode=isComp(S.who)?modeFor(S.who):null;S.modeSet=false}patch();
    /* (v58) the line at the top is a picker only while it's hers: redrawn as that changes */
    const h=room.querySelector('#whos');if(h&&h.classList.contains('pick')!==pickable()){h.outerHTML=RY();wire();markSpeaker()}});
  const os=$('otherset');if(os)os.onclick=()=>{S.set=setOf()==='f'?'m':'f';S.shape=null;S.build=null;$('shapes').dataset.for='';patch()};
  const fw=$('fwd');if(fw)fw.onclick=()=>{if(STEPS[S.step]==='own'){S.step=STEPS.indexOf('think');screen();return}go(1)};
  const sk=$('skipon');if(sk)sk.onclick=()=>go(1);
  const oe=$('ownedit');if(oe)oe.onclick=()=>{S.mode='together';S.modeSet=true;S.step=STEPS.indexOf('shape');screen()};
  const nf=$('nextfam');if(nf)nf.onclick=()=>{if(S.fam<FAMS.length-1){S.fam++;patch(true)}else{S.step++;screen()}};
  /* (v46) the switch: the group she's on stays open if it's still there; nothing she picked is touched */
  const rt=$('rufftog');if(rt)rt.onclick=()=>{const cur=(visG()[S.cutg]||[])[0];S.allStyles=!allOn();const G=visG(),i=G.findIndex(g=>g[0]===cur);S.cutg=i>=0?i:Math.min(S.cutg,G.length-1);S.lastcut=null;patch(true)};
  const ng=$('nextgroup');if(ng)ng.onclick=()=>{if(S.cutg<visG().length-1){S.cutg++;S.lastcut=null;patch(true)}else{S.step++;screen()}};
  room.querySelectorAll('[data-cf]').forEach(b=>b.onclick=()=>{const c=b.dataset.cf;S.comfort[c]=!S.comfort[c];S.lastcf=c;S.lastcut=null;patch()});
  room.querySelectorAll('#ways .tile').forEach(b=>b.onclick=()=>{S.way=b.dataset.w;patch()});
  room.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const k=b.dataset.c;S.caps[k]=Math.max(capMin(k),Math.min(50,S.caps[k]+ +b.dataset.d));$('cap-'+k).textContent=S.caps[k];patch()});
  const oi=$('openit');if(oi)oi.onclick=openWardrobe;
}
/* a line, said by whoever's speaking, in their colour (and with their name once there's more than one of them) */
function lineIn(r,who,t){const many=COMPS().length>1,txt=t?`${many&&who.name?who.name+': ':''}“${t}”`:'';r.className='cvoice'+(r.id==='chime'?' chime':'')+(toneClass(who.id,'t-')?' '+toneClass(who.id,'t-'):'');setTone(r,who.id);
  if(r.textContent!==txt){r.style.opacity=0;setTimeout(()=>{r.textContent='';if(t){if(many&&who.name){const b=document.createElement('b');b.textContent=who.name;r.append(b,' ')}r.append(`“${t}”`)}r.style.opacity=1},140)}}
function say(t){const r=$('ry');if(!r)return;markSpeaker();lineIn(r,SPEAKER(),t)}
/* Another companion here may chime in with a line of their own when someone's wardrobe is picked: the host's
   voice(whose).chimes, one line per companion who has something to say. */
let chimeT=null;
function chime(){const r=$('chime');if(!r)return;clearTimeout(chimeT);const sp=SPEAKER().id,lines=(S.who&&HOST.voice(S.who).chimes)||{};
  /* (v59) one of those not with her: whoever's with her already has their say */
  const withHer=S.who&&!isComp(S.who)&&pickable()?WITH():[];
  const by=COMPS().find(c=>c.id!==sp&&c.id!==S.who&&!withHer.includes(c.id)&&typeof lines[c.id]==='string'&&lines[c.id].trim());
  if(!by){lineIn(r,{},'');return}
  chimeT=setTimeout(()=>{if(STEPS[S.step]==='who'&&$('chime'))lineIn(r,by,String(lines[by.id]).trim().slice(0,160))},900)}
function patch(famChanged){
  const s=STEPS[S.step];
  if(s==='who'){
    room.querySelectorAll('#people .tile').forEach(b=>{b.classList.toggle('on',b.dataset.n===S.who);if(S.newWard){b.disabled=b.dataset.n!==S.who}});
    /* (v45) and why the others can't be picked: a new wardrobe belongs to the one whose menu it came from */
    if($('lockwhy'))$('lockwhy').textContent=S.newWard&&S.who&&PEOPLE.length>1?`This new wardrobe is ${nick(S.who)}'s, so the others wait. Each can have one of their own from their wardrobe's menu.`:'';
    const was=$('ry').dataset.for;$('ry').dataset.for=S.who||'';
    if(was!==(S.who||'')){say(S.who?(HOST.voice(S.who).picked||''):'');chime()}
    const md=$('modes'),c=S.who&&isComp(S.who);md.classList.toggle('wait',!c);
    if(c){const n=nick(S.who);md.innerHTML=[['them',`Let ${esc(n)} do it`,`${esc(n)} answers the questions and chooses everything. You can question any of it.`],['together','Together',`You go through the questions and stay in charge. ${esc(n)} still picks too.`]].map(([k,l,d])=>`<button class="mode${S.mode===k?' on':''}" role="radio" aria-checked="${S.mode===k}" data-md="${k}"><b>${l}</b><small>${d}</small></button>`).join('');
      md.querySelectorAll('[data-md]').forEach(b=>b.onclick=()=>{S.mode=b.dataset.md;S.modeSet=true;patch()})}else md.innerHTML='';
    $('fwd').textContent=ownStep()?`Over to ${nick(S.who)}`:'Move to shape';
    $('next').disabled=!S.who;$('fwdrow').classList.toggle('wait',!S.who);$('fwd').disabled=!S.who;
  }
  if(s==='own'){
    $('pa').textContent=P(S.who).name;markSpeaker();
    /* waiting while they answer; once they couldn't, "go through them together" stays in reach */
    const failed=!S.own&&(!OWNRUN||(OWNRUN.done&&!OWNRUN.answers));
    $('next').disabled=!S.own;$('fwdrow').classList.toggle('wait',!S.own&&!failed);$('fwd').hidden=!S.own;$('next').textContent='Start looking';
  }
  if(s==='shape'){
    $('pa').textContent=P(S.who).name;
    const sh=$('shapes');if(sh.dataset.for!==setOf()){sh.dataset.for=setOf();sh.innerHTML=SH().map(([k,l])=>`<button class="tile" data-k="${k}"><img src="${body(k)}" alt=""><span>${l}</span></button>`).join('');
      sh.querySelectorAll('.tile').forEach(b=>b.onclick=()=>{S.shape=b.dataset.k;if(!S.build)S.build='medium';patch()})}
    sh.querySelectorAll('.tile').forEach(b=>b.classList.toggle('on',b.dataset.k===S.shape));
    const fu=$('fu');fu.classList.toggle('wait',!S.shape);
    if(S.shape){const bx=$('builds');const want=S.shape+setOf();
      if(bx.dataset.for!==want){bx.dataset.for=want;bx.innerHTML=['slight','medium','full'].map((b,i)=>`<button class="tile small" data-b="${b}"><img src="${body(S.shape,b)}" alt=""><span>${['Slighter','In between','Fuller'][i]}</span></button>`).join('');
        bx.querySelectorAll('.tile').forEach(t=>t.onclick=()=>{S.build=t.dataset.b;patch()})}
      bx.querySelectorAll('.tile').forEach(t=>t.classList.toggle('on',t.dataset.b===S.build))}
    say(S.shape?'Good. That tells me a lot already.':'');
    $('next').disabled=!S.shape;$('fwdrow').classList.toggle('wait',!S.shape);$('fwd').disabled=!S.shape;
  }
  if(s==='colours'){
    const nm=S.shape?((SH().find(x=>x[0]===S.shape)||[])[1]||'Pear'):'Pear';
    $('pa').textContent=`${nm}, ${({slight:'slighter',medium:'in between',full:'fuller'})[S.build||'medium']}`;
    const [n,c]=FAMS[S.fam],ch=$('chips');
    const fb=$('fams');fb.innerHTML=FAMS.map(([fn,fc],i)=>{const k=shadesOf([fn,fc]).filter(x=>S.shades[x]).length,v=shadesOf([fn,fc]).filter(x=>S.avoid[x]).length;return `<button class="${i===S.fam?'on':''}" data-fi="${i}"><i style="background:${fc}"></i>${fn}${k?`<b>${k}</b>`:''}${v?`<b class="av" title="${v} to avoid" aria-label="${v} to avoid">${v}</b>`:''}</button>`}).join('');
    fb.querySelectorAll('[data-fi]').forEach(b=>b.onclick=()=>{S.fam=+b.dataset.fi;patch(true)});
    if(famChanged||!ch.children.length){$('cq').textContent=`${n}. Which of these would ${({you:'you',me:'I',them:nick(S.who)})[role()]} actually wear?`;$('nextfam').textContent=S.fam<FAMS.length-1?`Take me to the ${FAMS[S.fam+1][0].toLowerCase()}`:`Move to styles`;
      ch.innerHTML=shadesOf(FAMS[S.fam]).map((x,i)=>`<button class="chip" style="background:${x}" data-x="${x}" aria-label="${FoldedStore.shadeName(x)}" title="${FoldedStore.shadeName(x)}"></button>`).join('');
      ch.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{const x=b.dataset.x;
        /* a shade is one or the other, never both: picking it clears the other, and picking it again takes it off */
        if(S.avmode){if(S.avoid[x])delete S.avoid[x];else{S.avoid[x]=true;delete S.shades[x]}}else{if(S.shades[x])delete S.shades[x];else{S.shades[x]=true;delete S.avoid[x]}}patch()})}
    const fam7=shadesOf(FAMS[S.fam]);
    ch.querySelectorAll('.chip').forEach(b=>{const x=b.dataset.x,nm=FoldedStore.shadeName(x);b.classList.toggle('on',!!S.shades[x]);b.classList.toggle('avoid',!!S.avoid[x]);b.setAttribute('aria-label',S.avoid[x]?`${nm}, avoided`:nm)});
    $('mwear').setAttribute('aria-pressed',!S.avmode);$('mavoid').setAttribute('aria-pressed',!!S.avmode);
    $('mwear').onclick=()=>{S.avmode=false;patch()};$('mavoid').onclick=()=>{S.avmode=true;patch()};
    {const all=fam7.every(x=>S.avoid[x]),b=$('avall');b.textContent=all?`Stop avoiding ${n.toLowerCase()}`:`Avoid all ${n.toLowerCase()}`;
      b.onclick=()=>{fam7.forEach(x=>{if(all)delete S.avoid[x];else{S.avoid[x]=true;delete S.shades[x]}});patch()}}
    const cnt=fam7.filter(x=>S.shades[x]).length;say(cnt?(cnt>3?'Plenty to work with.':'Noted.'):'');
    $('next').disabled=false;
  }
  if(s==='cuts'){
    $('pa').textContent=`${Object.keys(S.shades).filter(k=>S.shades[k]).length||'Some'} shades`;
    const G=visG();if(S.cutg>G.length-1)S.cutg=G.length-1;
    const [gname,gitems]=G[S.cutg],grid=$('cutgrid');$('suitkey').hidden=!S.shape;
    {const rf=$('ruff');rf.hidden=!menSet();$('rufftog').setAttribute('aria-checked',allOn())}
    const gb=$('cgroups');gb.innerHTML=G.map(([g,its],i)=>{const k=its.filter(([c])=>S.cuts[c]).length;return `<button class="${i===S.cutg?'on':''}" data-gi="${i}">${g}${k?`<b>${k}</b>`:''}</button>`}).join('');
    gb.querySelectorAll('[data-gi]').forEach(b=>b.onclick=()=>{S.cutg=+b.dataset.gi;S.lastcut=null;patch(true)});
    if(famChanged||grid.dataset.g!==S.cutg+':'+showAll()){grid.dataset.g=S.cutg+':'+showAll();
      $('cutq').textContent=S.cutg===0?`Now the styles. ${gname} first. What ${({you:'do you',me:'do I',them:'does '+nick(S.who)})[role()]} love, and what should I never bring?`:`${gname}. Love, sometimes, or never?`;
      $('nextgroup').textContent=S.cutg<G.length-1?`Take me to ${G[S.cutg+1][0].toLowerCase()}`:`Move to fetching`;
      grid.innerHTML=gitems.map(([k,l])=>`<div class="cut" data-cut="${k}">${suits(k)?'<i class="suit" title="Works with your shape"></i>':''}<img src="cuts/${k}.png" alt=""><b title="${esc(window.FoldedStore.styleWords(k)||l)}">${l}</b><div class="seg" role="group" aria-label="${l}">${[['love','♥','Love'],['some','~','Sometimes'],['never','✕','Never']].map(([v,g,t])=>`<button class="${v}" data-k="${k}" data-v="${v}" aria-label="${l}: ${t}" title="${t}">${g}</button>`).join('')}</div></div>`).join('');
      grid.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const k=b.dataset.k,v=b.dataset.v;S.cuts[k]=S.cuts[k]===v?undefined:v;S.lastcut=k;S.lastcf=null;patch()});
      if(famChanged&&!matchMedia('(prefers-reduced-motion: reduce)').matches)grid.animate([{opacity:0,transform:'translateX(18px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'})}
    room.querySelectorAll('.cut').forEach(el=>{const v=S.cuts[el.dataset.cut];if(v)el.dataset.v=v;else delete el.dataset.v;
      el.querySelectorAll('[data-v]').forEach(b=>b.classList.toggle('on',b.dataset.v===v))});
    room.querySelectorAll('[data-cf]').forEach(b=>b.setAttribute('aria-pressed',!!S.comfort[b.dataset.cf]));
    const nv=Object.values(S.cuts).filter(v=>v==='never').length,cf=Object.keys(S.comfort).filter(k=>S.comfort[k]);
    const CL={'Soft waistbands':'Soft waistbands. Noted.','Nothing scratchy':'Nothing scratchy. No wool that bites.','Arms covered':'Arms covered. Got it.','Room to move':'Room to move. Nothing tight.','Nothing tight at the neck':'Nothing tight at the neck. Easy.','Pockets, always':'Pockets, always. Obviously.','Warm over pretty':'Warm over pretty. My kind of rule.'};
    if(S.lastcut&&S.cuts[S.lastcut]==='never'&&suits(S.lastcut)){say("Noted. It'd suit you, but your call.")}else
    say(cf.length&&S.lastcf&&S.comfort[S.lastcf]?CL[S.lastcf]:nv?`${nv===1?'One never':nv+' nevers'}. I won't even look at them.`:'');
    $('next').disabled=false;
  }
  if(s==='fetch'){
    const nv=Object.values(S.cuts).filter(v=>v==='never').length,lv=Object.values(S.cuts).filter(v=>v==='love').length;
    const cfn=Object.values(S.comfort).filter(Boolean).length;$('pa').textContent=`${lv} loved, ${nv} never${cfn?`, ${cfn} for comfort`:''}`;
    room.querySelectorAll('#ways .tile').forEach(b=>b.classList.toggle('on',b.dataset.w===S.way));
    $('fu').classList.toggle('wait',!S.way);
    const o=$('opts');const want=S.way||'';
    if(o.dataset.for!==want){o.dataset.for=want;let x='';
      if((S.way==='make'||S.way==='both')&&TOOLS.length)x+=`<label>Draw them with <select id="tool">${TOOLS.map(t=>`<option value="${esc(t.name)}"${S.tool===t.name?' selected':''}>${esc(t.name)}${t.ready?'':' (not linked)'}</option>`).join('')}</select></label>`;
      /* finding in shops: where from (near me, ships here, everywhere; any of them, never none) and which country */
      if(FoldedStore.finds(S.way)){const pl=placeNow();
        x+=`<div class="where" role="group" aria-label="Where to look">${FoldedStore.WHERE.map(([k,l,d])=>`<label title="${esc(d)}"><button class="tog" data-wh="${k}" role="switch" aria-checked="${S.where.includes(k)}" aria-label="${esc(l)}: ${esc(d.toLowerCase())}"></button>${esc(l)}</label>`).join('')}</div>`;
        x+=pl?`<p class="placeline">Shops for ${esc(pl.country)}${pl.currency?`, prices in ${esc(pl.currency)}`:''}</p>`
          :`<div class="placeask"><label>Which country are you in? <input id="country" maxlength="60" autocomplete="country-name" placeholder="New Zealand" value="${esc(S.country)}"></label><small>Only your country goes with a search: never your name or town.</small></div>`;
        x+=findNoteHtml()}
      /* how far to go (v32): Plain to start; remembered with the wardrobe once she starts looking */
      const wn=S.whimsy||'plain';
      x+=`<div class="whimsy" role="radiogroup" aria-label="How far to go">${FoldedStore.WHIMSY.map(([k,l,d])=>`<button class="wsw" role="radio" data-wz="${k}" aria-checked="${wn===k}" title="${esc(d)}">${esc(l)}</button>`).join('')}</div><p class="placeline" id="wztip">${esc((FoldedStore.WHIMSY.find(w=>w[0]===wn)||[])[2]||'')}</p>`;
      o.innerHTML=x;const t=$('tool');
      o.querySelectorAll('[data-wz]').forEach(b=>b.onclick=()=>{S.whimsy=b.dataset.wz;o.querySelectorAll('[data-wz]').forEach(z=>z.setAttribute('aria-checked',z===b));$('wztip').textContent=(FoldedStore.WHIMSY.find(w=>w[0]===S.whimsy)||[])[2]||''});
      if(t)t.onchange=()=>S.tool=t.value;
      o.querySelectorAll('[data-wh]').forEach(b=>b.onclick=()=>{const k=b.dataset.wh,on=S.where.includes(k);
        if(on&&S.where.length===1){say("One has to stay on, or I've nowhere to look.");return}
        S.where=FoldedStore.whereOf(on?S.where.filter(x=>x!==k):[...S.where,k]);o.querySelectorAll('[data-wh]').forEach(x=>x.setAttribute('aria-checked',S.where.includes(x.dataset.wh)))});
      const cy=$('country');if(cy)cy.oninput=()=>{S.country=cy.value;const ok=!!S.country.trim();$('next').disabled=!ok;$('fwdrow').classList.toggle('wait',!ok);$('fwd').disabled=!ok}}
    const ready=!!S.way&&!away()&&!(FoldedStore.finds(S.way)&&!placeNow()&&!S.country.trim());
    const tot=Object.values(S.caps).reduce((a,b)=>a+b,0);
    say(!S.way?'':!ready?"Which country? Then I only bring what you can actually buy.":(tot>60?`${tot} to start. That's a lot, but they're cheap. I'll pace myself.`:`${tot} to start. You can always ask for more once it's open.`));
    $('next').disabled=!ready;$('fwdrow').classList.toggle('wait',!ready);$('fwd').disabled=!ready;$('next').textContent='Start looking';
  }
  if(s!=='fetch'&&s!=='own')$('next').textContent='Next';
  {const sk=$('skipon');if(sk)sk.hidden=(s==='colours'&&S.fam>=FAMS.length-1)||(s==='cuts'&&S.cutg>=visG().length-1)}
  {const vis=visSteps();$('prog').innerHTML=vis.map(i=>`<i class="${i===S.step?'on':i<S.step?'done':''}"></i>`).join('');
    const qs=$('qstep'),at=vis.indexOf(S.step);if(qs)qs.innerHTML=at<0?'':`Step ${at+1} of ${vis.length} · <b>${esc(WORD[s]||'')}</b>`}
  $('back').disabled=S.step===0||s==='think';
  if(famChanged){pillsInView(true);if(s==='cuts')groupTop()}
  qpickAll();
}
/* thinking out loud */
async function look(){
  const shades=Object.keys(S.shades).filter(k=>S.shades[k]).length,nevers=Object.values(S.cuts).filter(v=>v==='never').length;
  const comfort=Object.keys(S.comfort).filter(k=>S.comfort[k]);
  const avoid=Object.keys(S.avoid).filter(k=>S.avoid[k]&&!S.shades[k]),wear=Object.keys(S.shades).filter(k=>S.shades[k]);
  const profile={who:S.who,shades,nevers,how:S.way,renderer:S.tool||null,shape:S.shape,build:S.build,shapeLine:shapeLine(),comfort,styles:S.cuts,styleNames:FoldedStore.styleNamesOf(S.cuts),shadeNames:FoldedStore.namesOf(wear),...(avoid.length?{avoid,avoidNames:FoldedStore.namesOf(avoid)}:{})};
  const box=$('lines'),mine=S.step,here=()=>S.step===mine&&STEPS[S.step]==='think';
  /* each line can say who said it (v31: more than one companion can choose), in their own colour */
  const line=(t,c,who)=>{const d=document.createElement('div');d.className='ln'+(c?' '+c:'');d.innerHTML=(c?`<i>${c==='kept'?'kept':'binned'}</i>`:'')+`<span></span>`;d.lastChild.textContent=t;
    const sp=who&&isComp(who)?P(who):null;if(sp){const b=document.createElement('b');b.className='spk '+toneClass(sp.id,'t-');setTone(b,sp.id);b.textContent=sp.short||sp.name;d.lastChild.prepend(b);d.dataset.who=sp.id}box.appendChild(d);followLine(d)};
  /* the first fill: the pieces really come in while the companion thinks out loud. Only a count shows; the pieces wait for the wardrobe. */
  const plan=CAPS.map(([t])=>({type:t,count:S.caps[t],chosen:true})).filter(x=>x.count>0);let total=plan.reduce((a,x)=>a+x.count,0);
  let raw=null,readOk=true;try{raw=await HOST.load()}catch(e){readOk=false}
  if(!here())return;
  /* couldn't read what's saved: never go on to save over it */
  if(!readOk){line(GUARD.READ_FAILED,'binned');return}
  /* the answers stay with the person, and once the questions are done Folded opens straight into the wardrobe */
  const W=FoldedStore.normalize(raw),entry=FoldedStore.personEntry(W,P(S.who));
  /* a new wardrobe (v39) is only made here, as the first fill starts: cancelling before this leaves nothing behind. It carries its own
     answers, so the wardrobe it was made beside keeps its numbers, shades and styles. */
  /* (v59) who brings the first fill, decided now: whoever's with her (a new wardrobe's questions don't ask, so it sends none) */
  const withIds=pickable()?WITH().slice():null;
  let mineW=FoldedStore.currentWardrobe(entry),made=null;const prevId=mineW.id;
  if(S.newWard&&S.newWard.who===S.who){const nw=S.newWard;let nm=nw.name,k=2;while(entry.wardrobes.some(x=>x.name.toLowerCase()===nm.toLowerCase()))nm=`${nw.name} ${k++}`;
    made=FoldedStore.blankWardrobe(nm,nw.trend||'everyday');made.answers={};entry.wardrobes.push(made);entry.current=made.id;mineW=made;S.newWard=null;newBar()}
  /* (v59) who was with her, kept on the wardrobe for its "Asking:" and its fetches */
  if(withIds){if(withIds.length<HERS().length)mineW.with=withIds;else delete mineW.with}   /* all of hers: kept unset, so someone who joins later is with her too */
  const ans=mineW.answers||entry;
  ans.profile=Object.assign({},profile,{shadeList:wear,set:setOf()},allOn()?{allStyles:true}:{});delete ans.profile.shadeNames;delete ans.profile.avoidNames;delete ans.profile.styleNames;ans.caps={...S.caps};ans.way=S.way;ans.where=S.where.slice();W.started=true;W.last=S.who;
  /* the country she typed, kept once, because the host gave none */
  if(!HPLACE&&!W.place&&S.country.trim())W.place=FoldedStore.placeOf({country:S.country});if(W.place)SAVED=Object.assign({},SAVED,{place:W.place});
  /* only what she picked here changes who decides: "you decide", set in the wardrobe, stays unless she picks */
  if(isComp(S.who)&&S.modeSet&&S.mode)entry.decides=S.mode;
  if(S.own&&S.mode==='them')profile.answeredBy=ans.profile.answeredBy=S.who;
  /* the painter: what she chose here, or what this wardrobe last used */
  if(S.tool)mineW.painter=FoldedStore.painterOf(S.tool)||undefined;if(!mineW.painter)delete mineW.painter;
  /* v43: what the dial showed is what's asked for. It starts on Plain, so a wardrobe a Bring me more once set to whimsical
     isn't quietly whimsical again when the questions start over. */
  mineW.whimsy=FoldedStore.whimsyOf(S.whimsy||'plain');
  let saveBad=false;const keep=async()=>{try{await HOST.save(W);saveBad=false;return true}catch(e){saveBad=true;return false}};
  /* a save that failed waits here for "Try saving again": nothing opens, and no empty wardrobe is shown, until it has gone through */
  const settle=()=>new Promise(res=>{if(!saveBad){res();return}if(GUARD.state.blocked){line(GUARD.READ_FAILED,'binned');return}let msgLine=null;if(GUARD.state.problem){line(GUARD.state.problem,'binned');msgLine=box.lastElementChild}
    const b=document.createElement('button');b.className='next ghost';b.id='retrysave';b.type='button';b.textContent='Try saving again';box.appendChild(b);
    b.onclick=async()=>{b.disabled=true;if(await keep()){b.remove();if(msgLine)msgLine.remove();res()}else b.disabled=false}});
  await keep();await settle();if(!here())return;
  const sec=mineW.sections[0].name;let nid=FoldedStore.nextPieceId(W);
  const req={fetchId:FoldedStore.fetchId(),who:S.who,...(withIds?{with:withIds}:{}),decides:entry.decides,section:sec,wardrobe:mineW.name,trend:mineW.trend,plan,how:S.way,lean:[],whimsy:mineW.whimsy,note:'',have:mineW.pieces,purpose:'first',renderer:S.tool||null,profile};
  if(FoldedStore.finds(S.way)){req.where=S.where.slice();req.place=HPLACE||W.place||null}
  let n=0,said='',lst=0,lost=0;
  /* a piece's aside (docs/host.md): what they say as it goes on the rack, once, while the pulse above stays on */
  const aside=ev=>{const t=String((ev&&ev.aside)||'').replace(/\s+/g,' ').trim().slice(0,140);if(t&&t!==said){said=t;line(t,'',ev.who)}};
  /* Stop (v31): what came in is kept, nothing more lands, and the host is told (FoldedStore.follow) */
  const F=FoldedStore.follow(HOST,HOST.fetchPieces(req),req);
  {const b=$('pstop');if(b)b.onclick=()=>{b.disabled=true;b.textContent='Stopping';F.stop()}}
  try{for await(const ev of F){if(!here())return;
    if(ev.kind==='thought'){line(ev.text,ev.mark||(ev.skipped?'binned':''),ev.who);continue}
    if(ev.kind==='count'){const c=Math.round(Number(ev.of));if(c>0&&c<=total){total=c;if(here())$('lookcount').textContent=`${n} of ${total} in`}continue}
    if(ev.kind==='starting'){aside(ev);continue}
    /* (v40) chosen and described, but its picture never came: kept on the wardrobe, to retry from the wardrobe */
    if(ev.kind==='unpainted'||ev.kind==='piece'){const u=ev.kind==='unpainted'?ev:null;if(u){const it=FoldedStore.unpaintedItem({id:FoldedStore.fetchId(),sec,piece:u.piece,why:u.why||u.text||'',nevers:u.nevers,whimsy:req.whimsy});if(it){if(!it.piece.by&&u.who&&isComp(u.who))it.piece.by=u.who;(mineW.unpainted=mineW.unpainted||[]).push(it);lost++;await keep()}continue}}
    if(ev.kind!=='piece')continue;
    aside(ev);
    const p=await FoldedMake.land(HOST,ev,req);if(!p){const it=FoldedStore.unpaintedItem({id:FoldedStore.fetchId(),sec,piece:ev.piece,why:"The picture couldn't be kept.",whimsy:req.whimsy});if(it){(mineW.unpainted=mineW.unpainted||[]).push(it);lost++;await keep()}continue}
    if(F.stopped){if(p.img&&p.img.ref&&HOST.forgetImage)Promise.resolve(HOST.forgetImage(p.img.ref)).catch(()=>{});break}if(p.uncut){line(FoldedMake.uncutLine(p),'binned');delete p.uncut}if(p.listing){if(p.listing==='card'||(!ev.told&&!lst++))line(FoldedMake.listingLine(p),'');delete p.listing}
    const by=ev.who||p.by;mineW.pieces.push(Object.assign({},p,{id:nid++,sec,isNew:true,whimsy:FoldedStore.whimsyFor(p,req)},by&&isComp(by)?{by}:{}));n++;
    await keep();
    if(saveBad){F.stop();break}
    if(here())$('lookcount').textContent=`${n} of ${total} in`}}
  catch(e){if(here())line("Something went wrong fetching. What came in is kept.",'binned')}
  if(!here())return;
  {const b=$('pstop');if(b)b.remove()}
  const heldBack=saveBad;await settle();if(!here())return;
  /* a new wardrobe nothing came into is taken away again, and the one she had is the one that opens */
  if(made&&n===0&&!lost){try{const R2=FoldedStore.normalize(await HOST.load()),e2=R2.people[S.who];if(e2){e2.wardrobes=e2.wardrobes.filter(x=>x.id!==made.id);if(!e2.wardrobes.some(x=>x.id===e2.current))e2.current=e2.wardrobes.some(x=>x.id===prevId)?prevId:e2.wardrobes[0].id;await HOST.save(R2)}line(`Nothing came in, so the new wardrobe “${made.name}” wasn't made. ${their()[0].toUpperCase()+their().slice(1)} wardrobe is as it was.`,'binned')}catch(e){}}
  if(F.stopped&&!heldBack)line(`Stopped. ${n?`The ${n===1?'one':n} that came in ${n===1?'is':'are'} kept`:'Nothing came in'}, and nothing more is coming.`,'');
  $('lookhead').innerHTML=`<i class="${toneClass(SPEAKER().id)}"${toneStyle(SPEAKER().id)?` style="${toneStyle(SPEAKER().id)}"`:''}>${esc(SPEAKER().initials||'')}${phImg(SPEAKER())}</i><span>${esc(SPEAKER().name)} ${F.stopped?'stopped':'is done'}</span>`;$('openit').disabled=false;$('openit').classList.add('ready');$('openit').focus({preventScroll:true});
  /* (v40) some didn't paint: a button beside "Open ... wardrobe". It opens the wardrobe and paints just those again, with the painter picked there. */
  if(lost&&HOST.repaint&&!$('retryfirst')){const b=document.createElement('button');b.className='next ghost';b.id='retryfirst';b.type='button';b.textContent=`Retry the ${lost} that didn't paint`;
    b.onclick=()=>{b.disabled=true;$('openit').click();Promise.resolve(window.WARD_READY).then(()=>setTimeout(()=>window.wardRetry&&window.wardRetry(),200))};$('openit').after(b)}
}
/* "Let them do it": the companion answers their own questions through the host (docs/host.md, 'own-answers'), saying
   a line or two as they go. Folded keeps only answers it offers (a shape from the set, shades from the palette, styles
   it draws, comfort it lists) and shows them; she can start, or go through them together from there. */
let OWNRUN=null;
async function ownAnswers(){
  const who=S.who,v=HOST.voice(who);$('ownq').textContent=v.answering||'Let me answer these myself.';
  if(S.own){renderOwn();showOwn();return}
  /* one ask at a time: coming back while they're still answering shows the same run, never a second ask */
  if(OWNRUN&&OWNRUN.who===who&&(!OWNRUN.done||OWNRUN.answers)){if(OWNRUN.done)takeOwn(OWNRUN);renderOwn();return}
  const run=OWNRUN={who,lines:[],done:false,answers:null,err:''};
  const hear=t=>{const k=String(t||'').replace(/\s+/g,' ').trim().slice(0,200);if(OWNRUN!==run||!k||run.lines.includes(k))return;run.lines.push(k);renderOwn()};
  renderOwn();
  const set=P(who).figures||'f',sh=set==='f'?SHF:SHM;
  /* (v46) a companion answering their own is offered what the questions would show them: on a man's set, the switch as last saved */
  const OG=FoldedStore.styleGroups(!FoldedStore.mensSet(set,P(who).kind)||savedAll(who));
  const ctx={figures:set,shapes:sh.map(([k,l])=>({key:k,label:l})),builds:['slight','medium','full'],
    families:FAMS.map(f=>({name:f[0],shades:shadesOf(f),names:shadesOf(f).map(FoldedStore.shadeName)})),styles:OG.map(([g,its])=>({group:g,styles:its.map(([k,l])=>({key:k,label:l,words:FoldedStore.styleWords(k)}))})),
    comfort:COMFORT.slice(),caps:{...S.caps},ways:['make','find','both']};
  let r=null;
  try{r=await HOST.ask(who,'own-answers',ctx,hear)}catch(e){run.err=e&&e.message||''}
  run.done=true;if(OWNRUN!==run)return;
  const a=r&&typeof r==='object'?r:null;
  if(a&&a.shape){(Array.isArray(a.lines)?a.lines:[]).forEach(hear);
    const keys=new Set(OG.flatMap(([,its])=>its.map(([k])=>k))),pal=new Set(FAMS.flatMap(f=>shadesOf(f)));
    run.answers={set,shape:sh.some(([k])=>k===a.shape)?a.shape:sh[0][0],build:['slight','medium','full'].includes(a.build)?a.build:'medium',
      shades:(Array.isArray(a.shades)?a.shades:[]).map(x=>String(x).toLowerCase()).filter(x=>pal.has(x)).slice(0,63),
      avoid:[...new Set((Array.isArray(a.avoid)?a.avoid:[]).map(x=>String(x).toLowerCase()).filter(x=>pal.has(x)))].filter(x=>!(Array.isArray(a.shades)?a.shades:[]).map(y=>String(y).toLowerCase()).includes(x)).slice(0,63),
      styles:Object.fromEntries(Object.entries(a.styles&&typeof a.styles==='object'?a.styles:{}).filter(([k,x])=>keys.has(k)&&['love','some','never'].includes(x))),
      comfort:(Array.isArray(a.comfort)?a.comfort:[]).filter(x=>COMFORT.includes(x)),
      way:['make','find','both'].includes(a.way)?a.way:null,lines:run.lines.slice()}}
  /* they only land if she's still letting this one do it; otherwise they wait for her to come back */
  if(run.answers&&S.who===who&&S.mode==='them')takeOwn(run);
  if(STEPS[S.step]==='own'&&S.who===who){renderOwn();if(S.own)showOwn();patch()}
}
function takeOwn(run){const o=run.answers;if(!o||S.who!==run.who)return;
  S.own=o;S.set=o.set;S.shape=o.shape;S.build=o.build;S.shades={};o.shades.forEach(x=>S.shades[x]=true);S.avoid={};(o.avoid||[]).forEach(x=>S.avoid[x]=true);S.cuts={...o.styles};
  S.comfort={};o.comfort.forEach(x=>S.comfort[x]=true);if(o.way)S.way=o.way;if(!S.way)S.way='both'}
/* their lines so far, in their colour; the dots while they're still answering; what went wrong if it did */
function renderOwn(){const box=$('ownlines'),run=OWNRUN;if(!box||!run||run.who!==S.who)return;const t=toneClass(run.who,'t-');
  box.innerHTML='';const add=x=>{const p=document.createElement('p');p.className='cvoice'+(t?' '+t:'');setTone(p,run.who);p.textContent=`“${x}”`;box.appendChild(p)};
  run.lines.forEach(add);
  if(!run.done){box.insertAdjacentHTML('beforeend','<div class="now" aria-hidden="true"><i></i><i></i><i></i></div>');$('fwdrow').classList.add('wait')}
  if(box.lastElementChild)followLine(box.lastElementChild);
  else if(!run.answers){add(run.err||"I can't answer these just now. Go through them together?");$('fwd').hidden=true;$('fwdrow').classList.remove('wait');if(OWNRUN===run)OWNRUN=null}}
function showOwn(){const o=S.own,el=$('ownsum');if(!o||!el)return;
  const lab=k=>{for(const [,its] of CUTG){const f=its.find(([x])=>x===k);if(f)return f[1]}return k};
  const of=v=>Object.entries(o.styles).filter(([,x])=>x===v).map(([k])=>lab(k));
  const shape=(SH().find(([k])=>k===o.shape)||[,o.shape])[1];
  const rows=[['Shape',`${shape}, ${({slight:'slighter',medium:'in between',full:'fuller'})[o.build]}`],['Colours',o.shades.length?`<span class="sw">${o.shades.slice(0,24).map(x=>`<i style="background:${esc(x)}"></i>`).join('')}</span>`:'Left to me'],
    ['Loves',esc(of('love').join(', ')||'Nothing said')],['Never',esc(of('never').join(', ')||'Nothing ruled out')],['Comfort',esc(o.comfort.join(', ')||'Nothing said')]];
  el.innerHTML=rows.map(([k,v])=>`<div><b>${k}</b><span>${v}</span></div>`).join('')
    /* how many to start is always hers to say, whoever answers the rest */
    +(TOOLS.length&&S.way!=='find'?`<div><b>Painted with</b><label class="pnt"><select id="owntool" aria-label="Painted with">${TOOLS.map(t=>`<option value="${esc(t.name)}"${S.tool===t.name?' selected':''}>${esc(t.name)}${[t.cost,t.door].filter(x=>typeof x==='string'&&x.trim()).map(x=>' · '+esc(x.trim().slice(0,30))).join('')}${t.ready?'':' (not linked)'}</option>`).join('')}</select></label></div>`:'')
    /* v43: how far to go is hers to say too, whoever answers the rest: Plain unless she picks */
    +`<div><b>How far to go</b><span class="whimsy" role="radiogroup" aria-label="How far to go">${FoldedStore.WHIMSY.map(([k,l,d])=>`<button class="wsw" role="radio" data-owz="${k}" aria-checked="${(S.whimsy||'plain')===k}" title="${esc(d)}">${esc(l)}</button>`).join('')}</span></div>`
    +`<div class="owncaps"><b>How many</b><span class="caps">${CAPS.map(([k,l])=>`<span class="cap"><b>${l}</b><span class="st"><button data-oc="${k}" data-d="-1" aria-label="Fewer ${l}">−</button><span id="ocap-${k}">${S.caps[k]}</span><button data-oc="${k}" data-d="1" aria-label="More ${l}">+</button></span></span>`).join('')}</span></div>`;
  if($('owntool'))$('owntool').onchange=e=>{S.tool=e.target.value};
  el.querySelectorAll('[data-owz]').forEach(b=>b.onclick=()=>{S.whimsy=b.dataset.owz;el.querySelectorAll('[data-owz]').forEach(z=>z.setAttribute('aria-checked',z===b))});
  el.querySelectorAll('[data-oc]').forEach(b=>b.onclick=()=>{const k=b.dataset.oc;S.caps[k]=Math.max(capMin(k),Math.min(50,S.caps[k]+ +b.dataset.d));$('ocap-'+k).textContent=S.caps[k]});
  $('fwd').hidden=false;$('fwdrow').classList.remove('wait');$('next').disabled=false;qpickAll()}
/* The host says who's here changed (host.md, onPeopleChanged, optional): ask again and update in place. Nothing she has answered is
   touched, nothing reloads. Sam (a person) is never removed. Whoever she is answering for who stepped out keeps their answers and
   is named plainly; the person tiles are redrawn only on the step that shows them. */
/* said plainly on every step after the first, for as long as the person she is answering for is out of the room */
function leftNote(){
  const s=STEPS[S.step];let n=$('leftnote');
  if(S.who&&away()&&s!=='who'&&s!=='think'){
    if(!n){n=document.createElement('p');n.id='leftnote';n.className='leftnote';n.setAttribute('role','status');room.prepend(n)}
    n.textContent=`${P(S.who).name} has stepped out of this room. Your answers for ${P(S.who).name} are kept, and nothing is lost. ${s==='fetch'?'Bringing pieces waits until they are back.':'They can pick it up again when they are back.'}`}
  else if(n)n.remove()}
/* (phone layout, sections 1 and 2) On a phone (max-width 600px), the steps listed in BARS get a compact top bar ("Step 1 of 5 · Who", and the
   demo's Skip menu as Folded's own pop-over, not the phone's select) and one bottom action bar in thumb reach: Back on the left, the
   step's own way forward on the right ("Move to shape", "Take me to the blues", "Start generating"). The flag is html[data-qbars]; every
   rule for it sits under the phone query in questions.css, so a wider window looks exactly as before. Back and the way forward are the
   same buttons, lent to the bar on a phone and given back otherwise, so their ids, wiring and labels never change. Only the looking
   screen (think) stays out: it has no Back and its own Open button. */
const BARS=['who','own','shape','colours','cuts','fetch'];
const WORD={who:'Who',own:'Their answers',shape:'Shape',colours:'Colours',cuts:'Styles',fetch:'Bringing'};
/* each step's way forward: the one button that moves her on */
const PRIMARY={colours:'nextfam',cuts:'nextgroup'};
const PHONE=matchMedia('(max-width:600px)');
const phoneBars=()=>PHONE.matches&&BARS.includes(STEPS[S.step]);
function visSteps(){return STEPS.map((x,i)=>i).filter(i=>STEPS[i]!=='think'&&!skipOwn(i)&&!(ownStep()&&i>STEPS.indexOf('own')))}
function bars(){
  const s=STEPS[S.step],on=BARS.includes(s),phone=on&&PHONE.matches,de=document.documentElement,app=document.querySelector('.app'),bar=app.querySelector('.bar');
  if(on)de.dataset.qbars='';else delete de.dataset.qbars;
  let qb=$('qbar');if(!qb){qb=document.createElement('div');qb.id='qbar';qb.className='qbar';app.appendChild(qb)}
  const bk=$('back'),fw=$(PRIMARY[s]||'fwd');
  if(phone){if(bk.parentNode!==qb)qb.prepend(bk);if(fw&&fw.parentNode!==qb){fw._home=fw.parentNode;qb.appendChild(fw)}}
  else{if(bk.parentNode!==bar)bar.prepend(bk);if(fw&&fw.parentNode===qb&&fw._home)fw._home.prepend(fw)}
  /* while a new wardrobe's questions are open, its bar sits under the top bar on a phone, in the flow, instead of floating over it */
  const nb=$('newbar');if(nb){if(phone){if(nb.previousElementSibling!==bar)bar.after(nb)}else if(nb.parentNode!==document.body)document.body.appendChild(nb)}
  skipMenu(phone);qpickAll();pillsInView(false)}
{const q=document.createElement('span');q.id='qstep';q.className='qstep';$('prog').after(q)}
PHONE.addEventListener?PHONE.addEventListener('change',bars):PHONE.addListener(bars);
/* (section 2) the colour families and the style groups are one row of pills on a phone, scrolled sideways: the one she's on is brought
   into the middle of the row (only the row scrolls; on a wider window the row doesn't scroll, so nothing moves) */
function pillsInView(smooth){if(!phoneBars())return;['fams','cgroups'].forEach(id=>{const r=$(id),b=r&&r.querySelector('button.on');if(!b||r.scrollWidth<=r.clientWidth)return;
  const left=Math.max(0,b.offsetLeft-(r.clientWidth-b.offsetWidth)/2);r.scrollTo({left,behavior:smooth&&!calmQ()?'smooth':'auto'})})}
/* (section 2) a new group of styles starts at its top: on a phone the grid is long, and the way on is at the bottom */
function groupTop(){if(!phoneBars())return;const g=$('cutgrid'),h=room.querySelector('.groups');if(!g||!h)return;
  const y=g.getBoundingClientRect().top-h.offsetHeight-12;if(y<0)scrollBy({top:y,behavior:calmQ()?'auto':'smooth'})}
/* the demo's Skip menu (only the demo build has one): on a phone, a small button in the top bar opens Folded's own list (the v49 pop-over,
   on the room's ground); the select stays in the page, hidden, holding the choices, and choosing fires its change as before */
function skipMenu(phone){const sel=$('skipsel');if(!sel)return;
  let b=$('qskip');if(!b){b=document.createElement('button');b.type='button';b.id='qskip';b.className='qskip';b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');b.textContent='Skip to';
    document.querySelector('.app .bar').appendChild(b);b.onclick=e=>{e.stopPropagation();if(QPOP.btn===b)qpopClose(true);else qpopOpen(b,sel,{label:'Skip to',pick:false,right:true})}}
  b.hidden=$('skip').classList.contains('gone');
  if(phone){sel.tabIndex=-1;sel.setAttribute('aria-hidden','true')}else{sel.removeAttribute('tabindex');sel.removeAttribute('aria-hidden');if(QPOP.btn===b)qpopClose(false)}}
/* (section 2) the questions' own painter selects ("Draw them with" on the fetching step, "Painted with" on a companion's own answers): on a
   phone each gets Folded's pill button and list, as the wardrobe's did in v49. The select stays in the page, hidden, holding the value, and
   choosing sets it and fires the same change event, so what's sent never differs. On a wider window the select shows as before. */
const qpName=sel=>sel.getAttribute('aria-label')||((sel.closest('label')||{}).firstChild||{}).textContent?.trim()||'Painted with';
const qpText=sel=>{const o=sel.options[sel.selectedIndex];return o?o.textContent:''};
function qpSync(sel){const b=sel.nextElementSibling;if(!b||!b.classList.contains('qpbtn'))return;b.querySelector('span').textContent=qpText(sel);b.setAttribute('aria-label',`${qpName(sel)}: ${qpText(sel)}`)}
function qpickAll(){const phone=phoneBars();room.querySelectorAll('#tool,#owntool').forEach(sel=>{
  if(!sel.dataset.qp){sel.dataset.qp='1';const b=document.createElement('button');b.type='button';b.className='qpbtn';b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');b.innerHTML='<span></span>';
    sel.after(b);sel.addEventListener('change',()=>qpSync(sel));b.onclick=e=>{e.preventDefault();e.stopPropagation();if(QPOP.btn===b)qpopClose(true);else qpopOpen(b,sel,{label:qpName(sel),pick:true})}}
  qpSync(sel);if(phone){sel.tabIndex=-1;sel.setAttribute('aria-hidden','true')}else{sel.removeAttribute('tabindex');sel.removeAttribute('aria-hidden')}})}
const QPOP={btn:null};
function qpopClose(refocus){const p=$('qpop');if(p)p.remove();document.removeEventListener('pointerdown',qpopOut,true);removeEventListener('scroll',qpopScroll,true);const b=QPOP.btn;QPOP.btn=null;QPOP.place=null;if(b){b.setAttribute('aria-expanded','false');if(refocus&&b.isConnected)b.focus()}}
/* the list stays by its button as the page scrolls, and closes once the button has gone out of the window */
function qpopScroll(e){const p=$('qpop');if(!p||p.contains(e.target)||!QPOP.place)return;const r=QPOP.btn.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)qpopClose(false);else QPOP.place()}
function qpopOut(e){const p=$('qpop');if(p&&!p.contains(e.target)&&!(QPOP.btn&&QPOP.btn.contains(e.target)))qpopClose(false)}
function qpopOpen(b,sel,o){qpopClose(false);const p=document.createElement('div');p.id='qpop';p.className='qpop'+(o.pick?' pick':'');p.setAttribute('role','listbox');p.setAttribute('aria-label',o.label);
  p.innerHTML=[...sel.options].map((x,i)=>[x,i]).filter(([x])=>!o.pick?x.value:true).map(([x,i])=>`<div role="option" tabindex="-1" aria-selected="${!!o.pick&&i===sel.selectedIndex}" data-i="${i}">${esc(x.textContent)}</div>`).join('');
  document.body.appendChild(p);
  const place=()=>{const r=b.getBoundingClientRect(),W=innerWidth,H=innerHeight,pw=p.offsetWidth,ph=p.offsetHeight;
    p.style.left=Math.round(o.right?Math.max(8,r.right-pw):Math.max(8,Math.min(r.left,W-pw-8)))+'px';
    p.style.top=Math.round(r.bottom+6+ph>H-8&&r.top-6-ph>8?r.top-6-ph:r.bottom+6)+'px'};place();QPOP.place=place;
  const opts=[...p.querySelectorAll('[role="option"]')];
  const choose=x=>{qpopClose(!!o.pick);const v=sel.options[+x.dataset.i].value;if(!o.pick||sel.value!==v){sel.value=v;sel.dispatchEvent(new Event('change',{bubbles:true}))}};
  p.onclick=e=>{const x=e.target.closest('[role="option"]');if(x)choose(x)};
  p.onkeydown=e=>{const i=opts.indexOf(document.activeElement);let j=null;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();qpopClose(true);return}
    if(e.key==='Tab'){qpopClose(false);return}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();if(i>=0)choose(opts[i]);return}
    if(e.key==='ArrowDown')j=i+1;else if(e.key==='ArrowUp')j=i-1;else if(e.key==='Home')j=0;else if(e.key==='End')j=opts.length-1;
    if(j===null)return;e.preventDefault();opts[Math.max(0,Math.min(opts.length-1,j))].focus()};
  QPOP.btn=b;b.setAttribute('aria-expanded','true');document.addEventListener('pointerdown',qpopOut,true);addEventListener('scroll',qpopScroll,{capture:true,passive:true});(opts.find(x=>x.getAttribute('aria-selected')==='true')||opts[0]).focus()}
let PCT=0;
async function peopleChanged(){
  const tok=++PCT;let ps;
  try{ps=await HOST.people()}catch(e){return}
  if(tok!==PCT||!Array.isArray(ps)||!ps.length)return;
  ps=ps.concat(HP.filter(x=>x.kind==='person'&&!ps.some(y=>y.id===x.id)));
  const was=S.who&&HP.find(x=>x.id===S.who);
  HP=ps;PEOPLE=peopleRows();
  if(S.who){if(ps.some(x=>x.id===S.who))delete GONE[S.who];else if(was)GONE[S.who]=was}
  const s=STEPS[S.step];
  if(s==='who'){
    if(S.who&&away()){S.who=null;S.mode=null;S.modeSet=false;S.set=null}
    const t=$('people');if(t&&!S.newWard){t.innerHTML=tilesHtml();wire()}
    const nb=room.querySelector('.nobody');if(nb&&PEOPLE.length)nb.remove();
    patch()}
  if(s!=='think'){const h=room.querySelector('.who');if(h){h.outerHTML=RY();wire()}markSpeaker();bringFix()}
  /* a colour that changed reaches what is already showing: names beside lines, and who is looking */
  document.querySelectorAll('[data-who]').forEach(d=>{const b=d.querySelector('.spk');if(b){b.className='spk '+toneClass(d.dataset.who,'t-');setTone(b,d.dataset.who)}});
  if(s==='think'){const i=document.querySelector('#lookhead i');if(i){i.className=toneClass(SPEAKER().id);setTone(i,SPEAKER().id)}}
  leftNote();
  if(s==='fetch')patch();
}
if(HOST.onPeopleChanged)HOST.onPeopleChanged(peopleChanged);
/* Extras (v35) are not part of the questions at all: after the first fill they wait as blank, optional cards at the end of every section in the wardrobe (v37). */
const cap=s=>s[0].toUpperCase()+s.slice(1);
function skipTo(w){
  if(STEPS[S.step]==='think')return;
  if(!S.who&&HP.length)S.who=HP[0].id;if(!S.way)S.way='both';
  S.restart=null;S.newWard=null;newBar();   /* (v51 review) leaving by Skip takes the questions' bar with it */
  openWardrobe();$('skip')&&$('skip').classList.add('gone');
  if(w&&w!=='wardrobe')Promise.resolve(window.WARD_READY).then(()=>setTimeout(()=>window.wardGo&&window.wardGo(w),80));
}
if($('skipsel'))$('skipsel').onchange=e=>{const v=e.target.value;e.target.value='';if(v)skipTo(v)};
function openWardrobe(){
  const f=$('ward');f.src=`wardrobe.html?who=${encodeURIComponent(S.who)}&caps=${CAPS.map(([k])=>k+':'+S.caps[k]).join(',')}&way=${S.way}&where=${S.where.join(',')}`;
  f.onload=()=>{f.classList.add('on');$('again').classList.add('on');f.focus()};
}
$('again').onclick=()=>{const f=$('ward');f.classList.remove('on');$('again').classList.remove('on');setTimeout(()=>{f.src='about:blank'},700);
  Object.assign(S,{step:0,who:null,mode:null,own:null,set:null,shape:null,build:null,fam:0,shades:{},avoid:{},avmode:false,cuts:{},comfort:{},way:null});screen()};
$('next').onclick=()=>{if(STEPS[S.step]==='own'){if(S.own){S.step=STEPS.indexOf('think');screen()}return}if(S.step<STEPS.length-1)go(1)};
$('back').onclick=()=>{if(S.step>0)go(-1)};
screen();
})();
</script>
