/* =====================================================================
   Savenergy – the guide's page: approval queue, groups, answers, class management
   ===================================================================== */
const $ = s => document.querySelector(s);
const TKEY = 'sv-teacher';
let T = {}; try{ T = JSON.parse(localStorage.getItem(TKEY)) || {}; }catch(e){}
const saveT = () => { try{ localStorage.setItem(TKEY, JSON.stringify(T)); }catch(e){} };
let groups = {}, guide = {}, tab = 'queue', stop = [], sending = new Set(), known = null, msg = '';

const newCode = () => String(Math.floor(1000 + Math.random()*9000));
const ago = t => { if(!t) return ''; const m = Math.round((Date.now()-t)/60000); return m<1 ? 'עכשיו' : m===1 ? 'לפני דקה' : `לפני ${m} דק'`; };
const dots = n => `<span class="dots" aria-label="${n} מתוך 5">${[0,1,2,3,4].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`;
const list = () => Object.entries(groups||{}).filter(([k,s])=>s && /^g\d+$/.test(k)).map(([k,s])=>({g:+k.slice(1), s})).sort((a,b)=>a.g-b.g);
const control = () => guide.control||{};
/* open requests, oldest first; one already answered stays hidden until the tablet clears it */
const queue = () => list().filter(({g,s})=>s.req && s.req.id && ((guide.decisions||{})['g'+g]||{}).id!==s.req.id).sort((a,b)=>a.s.req.at-b.s.req.at);

function login(){
  $('#t').innerHTML = `<div class="login card"><h1 class="logo-text">savenergy</h1><h2>דף מדריך</h2><input id="pin" type="password" inputmode="numeric" placeholder="קוד מדריך" aria-label="קוד מדריך"><button class="btn green" id="go">כניסה</button><p id="err" class="bad"></p></div>`;
  const go = () => { if($('#pin').value === CONFIG.TEACHER_PIN){ sessionStorage.setItem('sv-t-ok','1'); start(); } else $('#err').textContent='קוד שגוי'; };
  $('#go').onclick = go; $('#pin').onkeydown = e => { if(e.key==='Enter') go(); }; $('#pin').focus();
}
function start(){
  if(!T.code){ T.code = newCode(); saveT(); }
  stop.forEach(f=>f()); groups={}; guide={}; known=null; const code=T.code;
  stop = [Sync.watchGroups(code, v => { groups = v||{}; onData(); }),
    Sync.watchGuide(code, v => { guide = v||{}; if(!control().guideCode) act(() => Sync.control(code,'guideCode',newCode())); onData(); })];
  Sync.onStatus(() => { const d=$('#syncdot'); if(d) d.className='dot-sync '+Sync.status; });
  render();
}
function onData(){
  const ids = queue().map(x=>x.s.req.id);
  if(known && ids.some(i=>!known.includes(i))) ring();
  known = ids; document.title = (ids.length?`(${ids.length}) `:'')+'savenergy – דף מדריך'; render();
}
let audio = null;
document.addEventListener('pointerdown', () => { try{ audio = audio || new (window.AudioContext||window.webkitAudioContext)(); audio.resume(); }catch(e){} });
function ring(){
  try{ if(navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate) navigator.vibrate([120,80,120]); }catch(e){}
  if(!audio || audio.state!=='running') return;
  [660,880].forEach((f,i)=>{ const o=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime+i*.18; o.frequency.value=f; g.gain.setValueAtTime(.15,t); g.gain.exponentialRampToValueAtTime(.001,t+.17); o.connect(g).connect(audio.destination); o.start(t); o.stop(t+.18); });
}
/* every write goes through here, so a failed one is never silent */
async function act(fn){ try{ await fn(); if(msg){ msg=''; render(); } return true; }catch(e){ msg='הפעולה לא נשלחה. בדקו את החיבור לאינטרנט ונסו שוב. אפשר גם לאשר בטאבלט של הקבוצה עם קוד המדריך.'; render(); return false; } }

/* keeps focus, cursor and open notes while live data redraws the page */
function render(){
  if(!T.code || !sessionStorage.getItem('sv-t-ok')) return;
  const a=document.activeElement, fid=a&&a.classList.contains('gnote')?a.dataset.id:a&&a.id==='setcode'?'#':null, pos=fid?a.selectionStart:0, sc=fid==='#'?a.value:'';
  const open=[...document.querySelectorAll('details[open]')].map(d=>d.closest('[data-req]')&&d.closest('[data-req]').dataset.req);
  const Q=queue(), end=control().phase==='feedback';
  $('#t').innerHTML = `<header class="top"><b class="logo">savenergy</b><span class="classbox">כיתה <b>${T.code}</b><i id="syncdot" class="dot-sync ${Sync.status}"></i></span></header>
    ${Sync.online?'':'<p class="alert">מצב מקומי: Firebase לא הוגדר, ורואים רק לשוניות במכשיר הזה.</p>'}${msg?`<p class="alert" role="alert">${msg}</p>`:''}${end?'<p class="alert info">הפעילות הסתיימה והשאלון פתוח לכולם.</p>':''}
    <nav>${[['queue','תור'],['groups','קבוצות'],['answers','תשובות'],['manage','ניהול']].map(([k,l])=>`<button class="${k===tab?'on':''}" data-tab="${k}">${l}${k==='queue'&&Q.length?`<i>${Q.length}</i>`:''}</button>`).join('')}</nav>
    <div id="body">${VIEWS[tab]()}</div>`;
  open.forEach(id=>{ const d=id&&document.querySelector(`[data-req="${id}"] details`); if(d) d.open=true; });
  if(fid){ const n=fid==='#'?$('#setcode'):document.querySelector(`.gnote[data-id="${fid}"]`); if(n){ if(fid==='#') n.value=sc; n.focus(); try{ n.setSelectionRange(pos,pos); }catch(e){} } }
}

const link = () => `${location.href.replace(/teacher\.html.*$/,'')}index.html?class=${T.code}`;
/* demos the guide performs: the item stays locked on every tablet until the guide opens it */
const DEMOS = Object.keys(EXPERIMENTS).filter(e => EXPERIMENTS[e].teacherDemo);
const isOpen = e => !!(control().demo||{})[e];
const demoCard = e => { const E=EXPERIMENTS[e], st=STATIONS[STATION_ORDER.find(k=>STATIONS[k].exp===e)], on=isOpen(e); return `<div class="card panel demo" data-req="demo-${e}"><img src="${st.img}" alt=""><div><h3>${E.title}</h3><p>${on?'פתוח לקנייה לכל הקבוצות.':`${st.full} נעולה לכל הקבוצות. עשו את הניסוי מול התלמידים, ואז פתחו אותה לקנייה.`}</p>
  <button class="btn ${on?'ghost':'green'}" data-act="demo" data-e="${e}">${on?'לנעול שוב':'עשיתי את הניסוי, לפתוח לקנייה'}</button></div><details><summary>הוראות הניסוי ודגשים</summary><ol>${E.demoSteps.map(s=>`<li>${s.text}<div class="pics">${[s.img,s.img2].filter(Boolean).map(i=>`<img src="${i}" alt="" loading="lazy">`).join('')}</div></li>`).join('')}</ol><p><b>דגש:</b> ${E.teacherNote}</p></details></div>`; };
const formCard = () => `<div class="card panel"><p>הקבוצות ממלאות את השאלון ב-Google Forms, והתשובות נשמרות שם. כדי לראות אותן צריך להיות מחוברים לחשבון Google עם הרשאה לשאלון.</p><a class="btn" href="${CONFIG.FORM_ANSWERS_URL}" target="_blank" rel="noopener">לתשובות ב-Google Forms</a></div>`;
const VIEWS = {
  queue: () => { const Q=queue(), shut=list().length?DEMOS.filter(e=>!isOpen(e)).map(demoCard).join(''):''; if(Q.length) return `${shut}<div class="queue">${Q.map(({g,s})=>GuideCard.html(g,s,sending.has(s.req.id))).join('')}</div>`;
    return `${shut}<div class="card empty"><h2>${list().length?'אין בקשות כרגע':'עוד אין קבוצות מחוברות'}</h2><p>${list().length?'כשקבוצה תקרא לכם, הבקשה תופיע כאן עם צליל.':`פתחו בטאבלטים את הקישור, או הקלידו בהם את קוד הכיתה <b>${T.code}</b>:`}</p>${list().length?'':`<p><a href="${esc(link())}" target="_blank" rel="noopener">${esc(link())}</a></p>`}</div>`; },
  groups: () => { const L=list(), R=[...L].sort((a,b)=>(G.done(b.s)-G.done(a.s))||(G.count(b.s)-G.count(a.s))||(G.cash(b.s)-G.cash(a.s))||(G.damage(a.s)-G.damage(b.s)));
    if(!L.length) return VIEWS.queue();
    return `<div class="grid">${R.map(({g,s},i)=>{ const sup=G.supply(s), dem=G.demand(s), done=G.done(s), mid=Object.keys(s.prog||{}).find(e=>!(s.exp||{})[e]);
      const now=s.feedback?'פתחו את השאלון':s.req?'מחכים לכם':done?'הבית עובד':s.note?'מתקנים':mid?`באמצע ${EXPERIMENTS[mid].title}`:'בוחרים';
      return `<div class="card gcard"><h3>${done?`<span class="rank">🏆 ${i+1}</span>`:''}קבוצה ${g}<small>${now} · ${ago(s.updated)}</small></h3><img class="h" src="${G.house(s)}" alt="">
        <div class="kv"><span>זרם בשימוש / זמין</span><b class="${dem>sup?'bad':''}">${dem} / ${sup}</b></div><div class="kv"><span>זיהום</span>${dots(G.damage(s))}</div>
        <div class="kv"><span>כסף שצריך להיות בשקית</span><b>${G.cash(s).toLocaleString()} ₪</b></div>
        <div class="chips">${(s.stations||[]).map(k=>`<span>${STATIONS[k].name}</span>`).join('')}${CONS_ORDER.map(k=>{ const o=CONSUMERS[k].options[(s.cons||{})[k]]; return `<span class="${o?'':'miss'}">${CONSUMERS[k].name}${o&&o.rate?` ${o.rate}`:''}</span>`; }).join('')}</div></div>`; }).join('')}</div><p class="foot-note">המקום 🏆 ניתן רק לבית שעובד, לפי הכסף שנשאר, ובשוויון לפי זיהום נמוך. בדקו מול השטרות בשקיות.</p>`; },
  answers: () => { const L=list(), none='<p class="muted">עוד אין תשובות.</p>';
    return Object.entries(EXPERIMENTS).map(([k,E])=>`<div class="card panel"><h3>${E.title}</h3><p class="muted">${E.question}</p>${L.filter(({s})=>(s.exp||{})[k]&&(s.answers||{})[k]).map(({g,s})=>`<div class="ans"><b>קבוצה ${g}</b><p>${esc(s.answers[k].text)}</p><small>${G.readings(s,k).map(r=>`<span class="${r.warn?'warn':''}">${r.label} ${esc(r.value)}</span>`).join('')}</small></div>`).join('')||none}</div>`).join('')
      + `<div class="card panel"><h3>למה בחרו</h3>${L.filter(({s})=>Object.values(s.reasons||{}).some(Boolean)).map(({g,s})=>`<div class="ans"><b>קבוצה ${g}</b>${Object.entries(s.reasons).filter(([,v])=>v).map(([k,v])=>`<p>${isStation(k)?STATIONS[k].full:CONSUMERS[k].name}: ${esc(v)}</p>`).join('')}</div>`).join('')||none}</div>`
      + `<h2 class="sep">שאלון הסיום</h2>${formCard()}`
      + FEEDBACK.filter(q=>L.some(({s})=>s.feedback&&s.feedback[q.id])).map(q=>`<div class="card panel"><h3>${q.q}</h3>${L.filter(({s})=>s.feedback&&s.feedback[q.id]).map(({g,s})=>`<div class="ans"><b>קבוצה ${g}</b><p>${esc(s.feedback[q.id])}</p></div>`).join('')}</div>`).join('');   // classes that answered inside the game, before the Google Form
  },
  manage: () => { const L=list(), end=control().phase==='feedback', op=control().open||{};
    return `<div class="card panel"><h3>סיום פעילות ושאלון</h3><p>${end?'כל הטאבלטים מציגים סיכום וקישור לשאלון. אפשר לחזור למשחק בלי לאבד נתונים.':'הכפתור מעביר את כל הטאבלטים לסיכום עם כפתור לשאלון. עד אז הקבוצות לא רואות את השאלון.'}</p>
        <button class="btn ${end?'ghost':'green'}" data-act="phase">${end?'לחזור למשחק':'סיום פעילות'}</button>
        ${!end&&L.length?`<h4>לקבוצה שסיימה מוקדם</h4><div class="row">${L.map(({g,s})=>`<button class="btn ghost ${op['g'+g]?'sel':''}" data-act="open" data-g="${g}">${op['g'+g]?'✓ ':''}קבוצה ${g}${s.feedback?' (פתחו את השאלון)':''}</button>`).join('')}</div>`:''}</div>
      ${DEMOS.map(demoCard).join('')}
      <div class="card panel"><h3>קוד מדריך לגיבוי</h3><p class="code">${esc(control().guideCode||'----')}</p><p>אם אין לכם מכשיר או רשת: בטאבלט של הקבוצה לחצו לחיצה ארוכה על מסך ההמתנה והקלידו את הקוד. אם הילדים ראו אותו, החליפו.</p><button class="btn ghost" data-act="gcode">להחליף קוד</button></div>
      <div class="card panel"><h3>כיתה ${T.code}</h3><p>קישור לטאבלטים: <a href="${esc(link())}" target="_blank" rel="noopener">${esc(link())}</a></p><button class="btn" data-act="newclass">כיתה חדשה</button>
        <div class="row"><input id="setcode" inputmode="numeric" maxlength="6" placeholder="קוד קיים" aria-label="קוד כיתה קיים"><button class="btn ghost" data-act="setclass">מעבר לכיתה</button></div></div>
      <div class="card panel"><h3>איפוס</h3><div class="row">${L.map(({g})=>`<button class="btn ghost" data-act="resetg" data-g="${g}">קבוצה ${g}</button>`).join('')||'<span class="muted">אין קבוצות</span>'}</div><button class="btn red" data-act="resetall">מחיקת כל נתוני הכיתה</button></div>`; }
};

GuideCard.bind(async (id, ok, note) => {
  const x = queue().find(q=>q.s.req.id===id); if(!x || sending.has(id)) return;
  sending.add(id); render();
  await act(() => Sync.decide(T.code, x.g, {id, ok, note})); sending.delete(id); render();
});
const DO = {
  phase: () => { const end=control().phase==='feedback'; if(end || confirm('לסיים את הפעילות? כל הטאבלטים יעברו לסיכום ולשאלון.')) act(() => Sync.control(T.code,'phase',end?'play':'feedback')); },
  open: g => act(() => Sync.control(T.code, `open/g${g}`, (control().open||{})['g'+g] ? null : true)),
  demo: (g,e) => act(() => Sync.control(T.code, `demo/${e}`, isOpen(e) ? null : true)),
  gcode: () => act(() => Sync.control(T.code,'guideCode',newCode())),
  newclass: () => { if(confirm('ליצור כיתה חדשה? הכיתה הנוכחית תישמר ואפשר לחזור אליה עם הקוד שלה.')){ T.code=newCode(); saveT(); tab='queue'; start(); } },
  setclass: () => { const v=$('#setcode').value.trim(); if(/^\d{3,6}$/.test(v)){ T.code=v; saveT(); tab='queue'; start(); } },
  resetg: g => { if(confirm(`לאפס את קבוצה ${g}? כל ההתקדמות שלה תימחק.`)) act(() => Sync.resetGroup(T.code, g)); },
  resetall: () => { if(confirm(`למחוק את כל הנתונים של כיתה ${T.code}? אי אפשר לבטל.`)) act(() => Sync.resetClass(T.code)); }
};
document.addEventListener('click', e => {
  const t=e.target.closest('[data-tab]'); if(t){ tab=t.dataset.tab; render(); scrollTo(0,0); return; }
  const a=e.target.closest('[data-act]'); if(a) DO[a.dataset.act](a.dataset.g, a.dataset.e);
});
setInterval(() => { if(tab==='groups') render(); }, 30000);   // refreshes "x minutes ago"
if(sessionStorage.getItem('sv-t-ok')) start(); else login();
