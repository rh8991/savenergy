/* =====================================================================
   Savenergy – group tablet. One scene (house + plots), a sheet per item,
   and nothing is bought until the guide approves it.
   ===================================================================== */
const $ = s => document.querySelector(s);
const SESSION_KEY = 'sv-session';
let session = null;      // {c: classCode, g: groupNumber}
let saved = null;        // the game this tablet played last; opening the page offers it, and does not enter by itself
let S = null;            // group state, saved to groups/g<N>
let guide = {};          // the guide's branch: control, decisions, reset
let sheet = null;        // open sheet: {name, k}
let unwatch = null, unclaim = null;

const nis = n => n.toLocaleString() + ' ₪';
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const fresh = () => ({stations:[], cons:{}, ledger:[], exp:{}, prog:{}, meas:{}, answers:{}, reasons:{}, pick:{}, note:null, req:null, feedback:null, seen:false, won:false, created:Date.now(), resetSeen:Sync.resetAt(guide, session.g)});
const save = () => { S.done = G.done(S); Sync.save(session.c, session.g, S); };
const phaseEnd = () => { const c = guide.control||{}; return c.phase==='feedback' || !!(c.open||{})['g'+session.g]; };
/* an item whose experiment is the guide's demo stays locked until the guide opens it (or the guide code is typed here) */
const locked = k => { const e=itemOf(k,0).exp; return !!(e && EXPERIMENTS[e].teacherDemo && !(S.demo||{})[e] && !((guide.control||{}).demo||{})[e] && !G.owns(S,k)); };
const MIN_TEXT = 10;

/* chosen model, or null while the group has not chosen (a single model needs no choice) */
const picked = k => isStation(k) || CONSUMERS[k].options.length===1 ? 0 : S.pick[k]!=null ? S.pick[k] : null;

/* ---------- requests ---------- */
function ask(kind, k){
  if(S.req) return toast('כבר קראתם למדריך. אפשר לבטל את הבקשה הקודמת ולשלוח חדשה.');
  const option = kind==='return' ? (isStation(k) ? 0 : S.cons[k]) : picked(k);
  S.req = {id:newId(), kind, item:k, option, at:Date.now()};
  if(S.note && S.note.item===k) S.note = null;
  save(); closeSheet(); draw(); showWait();
}
/* applied once: the id must match the open request, and the request is cleared right away */
function decide(d){
  if(!S || !S.req || !d || d.id!==S.req.id) return;
  const r = S.req, it = itemOf(r.item, r.option), k = r.item; S.req = null;
  if(!d.ok){ S.note = {item:k, text:d.note||'דברו עם המדריך ותקנו.'}; save(); closeOver(); draw(); showRejected(r); return; }
  if(r.kind==='buy'){
    if(G.blocked(S, k, r.option)){ save(); closeOver(); draw(); return toast('אי אפשר להשלים את הקנייה. דברו עם המדריך.'); }
    if(isStation(k)) S.stations.push(k); else S.cons[k] = r.option;
    S.ledger.push({amt:-it.price, why:it.name, at:Date.now()});
  } else {
    if(isStation(k)) S.stations = S.stations.filter(x=>x!==k); else delete S.cons[k];
    S.ledger.push({amt:it.price, why:'החזרה: '+it.name, at:Date.now()});
  }
  const won = G.done(S) && !S.won; if(won) S.won = true;
  save(); if(sheet && sheet.k===k) closeSheet(); draw(k);
  won ? showWin() : showApproved(r, it);
}

/* ---------- drawing ---------- */
const dots = n => `<span class="dots" aria-label="${n} מתוך 5">${[0,1,2,3,4].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`;
function draw(pop){
  if(!session || !S) return drawIntro();
  if(phaseEnd()) return drawEnd();
  const sup=G.supply(S), dem=G.demand(S), dmg=G.damage(S), on=G.powered(S), max=Math.max(20, sup, dem);
  const spot = (k, cls) => { const own=G.owns(S,k), it=itemOf(k, own&&!isStation(k)?S.cons[k]:0), req=S.req&&S.req.item===k;
    const name = isStation(k) ? STATIONS[k].name : CONSUMERS[k].name;
    const state = req ? '⏳ מחכים למדריך' : S.note&&S.note.item===k ? '✏️ לתיקון' : own ? `${it.amps}A${it.rate?' · '+it.rate:''}` : locked(k) ? '🔒 אחרי ניסוי המדריך' : it.exp&&S.exp[it.exp] ? '✓ אפשר לקנות' : it.exp&&S.prog[it.exp]!=null ? '🔬 באמצע ניסוי' : isStation(k) ? nis(it.price) : !S.stations.length ? 'קודם צריך זרם' : 'פנוי';
    return `<button class="spot ${cls} s-${k} ${own?'own':'empty'} ${req?'req':''} ${S.note&&S.note.item===k?'fix':''} ${pop===k?'pop':''} ${locked(k)?'locked':''}" data-a="open" data-k="${k}"><img src="${it.img}" alt=""><b>${name}</b><small>${state}</small></button>`; };
  $('#app').className = `game p${Math.min(5,dmg)} ${on?'lit':''} ${dem>sup?'short':''} ${S.stations.length?'':'nopower'}`;
  $('#app').innerHTML = `
    <header class="hud">
      <button class="who" data-a="who"><span class="dot-sync ${Sync.status}"></span>קבוצה ${session.g}</button>
      <button class="gauge" data-a="calc" aria-label="מחשבון צריכה"><span class="gl">⚡ זרם <b>${dem}</b> בשימוש מתוך <b>${sup}</b> אמפר</span>
        <span class="track"><i class="sup" style="width:${sup/max*100}%"></i><i class="dem" style="width:${dem/max*100}%"></i></span></button>
      <button class="stat" data-a="calc"><small>כסף בשקית</small><b>${nis(G.cash(S))}</b></button>
      <button class="stat" data-a="calc"><small>זיהום</small>${dots(dmg)}</button>
    </header>
    <main class="scene"><div class="sun"></div><div class="smog"></div>
      <div class="plots right">${spot('coal','plot')}${spot('gas','plot')}</div>
      <div class="home"><div class="roof"><span>savenergy</span></div><div class="rooms">${spot('ac','room')}${spot('lighting','room')}${spot('fridge','room')}${spot('hairdryer','room')}${spot('charger','room')}</div></div>
      <div class="plots left">${spot('wind','plot')}${spot('solar','plot')}</div>
    </main>
    <footer class="foot"><button class="btn ghost" data-a="rules">כללים</button><p>${hint()}</p>
      ${S.req?`<button class="btn wait" data-a="wait">⏳ ${itemOf(S.req.item,S.req.option).name}</button>`:''}</footer>`;
}
function hint(){
  const short = G.demand(S)-G.supply(S), left = 5-G.count(S);
  const mid = Object.keys(S.prog).find(e => !S.exp[e]);
  if(S.won && G.done(S)) return '🎉 הבית עובד! אפשר לנסות לשפר אותו, או לחכות לסיום עם המדריך.';
  if(S.req) return 'בזמן שמחכים אפשר להתחיל לחקור פריט אחר.';
  if(S.note) return `המדריך ביקש תיקון ב<b>${isStation(S.note.item)?STATIONS[S.note.item].full:CONSUMERS[S.note.item].name}</b>: ${esc(S.note.text)}`;
  if(!S.stations.length && !mid) return '⚡ <b>מתחילים ממקור אנרגיה:</b> לחצו על פחם, גז, רוח או שמש. אחר כך קונים מכשירים לבית.';
  if(mid) return `יש לכם ניסוי פתוח: <b>${EXPERIMENTS[mid].title}</b>. בואו נסיים אותו.`;
    if(short>0) return `חסרים <b>${short} אמפר</b>. הוסיפו מקור אנרגיה או החזירו מכשיר.`;
  return left ? `נשארו עוד <b>${left}</b> מכשירים להכניס לבית.` : 'כל המכשירים בבית. בדקו את הזרם והזיהום.';
}

/* ---------- sheet ---------- */
function openSheet(name, k){ sheet = {name, k}; drawSheet(); }
function closeSheet(){ sheet = null; $('#sheet').className = ''; $('#sheet').innerHTML = ''; }
function drawSheet(keep){
  if(!sheet) return; const y = keep && $('#sheet .body') ? $('#sheet .body').scrollTop : 0;
  const [title, body, foot, cls] = SHEETS[sheet.name](sheet.k);
  $('#sheet').className = 'show '+(cls||'');
  $('#sheet').innerHTML = `<div class="back" data-a="close"></div><section class="panel ${keep?'':'in'}" role="dialog"><header><h2>${title}</h2><button class="x" data-a="close" aria-label="סגירה">✕</button></header><div class="body">${body}</div>${foot?`<footer>${foot}</footer>`:''}</section>`;
  $('#sheet .body').scrollTop = y;
}
const effect = (k,i) => { const p=G.preview(S,k,i), row=(l,a,b,bad)=>`<div class="${bad?'bad':''}"><span>${l}</span><span><bdi>${a}</bdi> ⬅ <b><bdi>${b}</bdi></b></span></div>`;
  return `<div class="effect"><h4>מה יקרה אם נקנה</h4>${isStation(k)?row('זרם זמין',G.supply(S)+'A',p.supply+'A'):row('זרם בשימוש',G.demand(S)+'A',p.demand+'A',p.demand>p.supply)}
    ${isStation(k)?row('זיהום',G.damage(S),p.damage,p.damage>=CONFIG.MAX_DAMAGE):''}${row('כסף',nis(G.cash(S)),nis(p.cash),p.cash<0)}</div>`; };

/* why an appliance cannot be bought yet, and how to fix it */
const powerWarn = (k,i) => { if(!S.stations.length) return `<div class="warnbox"><b>⚡ קודם מקור אנרגיה</b><p>אין עדיין זרם בבית. קנו תחנת כוח, ואז תוכלו לקנות מכשירים.</p><button class="btn" data-a="close">לבחור תחנת כוח</button></div>`;
  if(i==null || G.blocked(S,k,i)!=='power') return '';
  const p=G.preview(S,k,i), free=G.supply(S)-G.demand(S), room=Object.keys(STATIONS).some(x=>!G.blocked(S,x,0)), alt=CONSUMERS[k].options.some((o,n)=>n!==i && !G.blocked(S,k,n));
  return `<div class="warnbox"><b>⚡ אין מספיק זרם</b><p>${free>0?`נשארו ${free} אמפר`:'לא נשאר זרם פנוי'}, והדגם הזה צריך ${itemOf(k,i).amps}. חסרים <b class="inl">${p.demand-p.supply} אמפר</b>.</p>
    <p>איך מתקנים? ${[alt&&'בוחרים דגם שצורך פחות', room?'מוסיפים מקור אנרגיה':'מחליפים את תחנות הכוח בשילוב אחר', G.count(S)&&'מחזירים מכשיר'].filter(Boolean).join(', או ')}.</p><button class="btn" data-a="close">לתחנות הכוח</button></div>`; };

const SHEETS = {
  item: k => {
    const st=isStation(k), own=G.owns(S,k), pick=picked(k), it=itemOf(k, own&&!st?S.cons[k]:pick||0), title=st?STATIONS[k].full:CONSUMERS[k].name, busy=S.req&&S.req.item===k;
    if(busy) return [title, `<img class="big" src="${it.img}" alt=""><p>קראתם למדריך. הבקשה מחכה לאישור.</p>`, `<button class="btn" data-a="wait">למסך ההמתנה</button>`];
    if(own) return [title, `<img class="big" src="${it.img}" alt=""><p><b>${it.name}</b> כבר אצלכם. ${it.amps} אמפר${st?`, זיהום ${it.damage}`:''}.</p><p>התחרטתם? המדריך ייקח את הפריט ויחזיר לכם ${nis(it.price)}.</p>`,
      `<button class="btn ghost" data-a="return" data-k="${k}">להחזיר למדריך</button>`];
    if(locked(k)) return [title, `<div class="one"><img src="${it.img}" alt=""><ul><li>מספקת <b>${it.amps} אמפר</b></li><li>מחיר <b>${nis(it.price)}</b></li><li>זיהום ${dots(it.damage)}</li></ul></div>
      <div class="warnbox lock"><b>🔒 עדיין אי אפשר לקנות</b><p>קודם צופים בניסוי של המדריך. אחרי הניסוי המדריך יפתח לכם את האפשרות לקנות.</p><p>בינתיים אפשר לחקור מקור אנרגיה אחר.</p></div>`, `<button class="btn ghost" data-a="unlock" data-k="${k}">למדריך: פתיחה עם קוד</button>`];
    const why = pick==null ? null : G.blocked(S,k,pick);
    const note = S.note&&S.note.item===k ? `<div class="fixnote"><b>המדריך ביקש:</b> ${esc(S.note.text)}</div>` : '';
    if(why==='damage') return [title, `<div class="warnbox"><img src="${IMG(15)}" alt=""><b>אזהרת נזק סביבתי חמור!</b><p>${it.name} תעלה את הזיהום ל-${G.preview(S,k,pick).damage}. המקסימום המותר הוא ${CONFIG.MAX_DAMAGE-1}.</p></div>
      <p>כדי להוסיף אותה צריך קודם להחזיר תחנה מזהמת:</p>${S.stations.map(x=>`<button class="line" data-a="open" data-k="${x}"><img src="${STATIONS[x].img}" alt=""><span>${STATIONS[x].full}</span>${dots(STATIONS[x].damage)}</button>`).join('')}`,
      it.exp&&!S.exp[it.exp] ? `<button class="btn ghost" data-a="exp" data-k="${it.exp}">לעשות בינתיים את הניסוי</button>` : ''];
    const opts = st ? `<div class="one"><img src="${it.img}" alt=""><ul><li>מספקת <b>${it.amps} אמפר</b></li><li>מחיר <b>${nis(it.price)}</b></li><li>זיהום ${dots(it.damage)}</li></ul></div>`
      : `<div class="opts">${CONSUMERS[k].options.map((o,i)=>`<button class="opt ${i===pick?'sel':''}" data-a="pick" data-k="${k}" data-i="${i}"><img src="${CONSUMERS[k].img}" alt=""><b>${o.label}</b>${o.rate?`<span>דירוג <i class="rate ${o.rate}">${o.rate}</i></span>`:''}<span>${o.amps} אמפר</span>${o.watt?`<span>${o.watt} ואט</span>`:''}<strong>${nis(o.price)}</strong></button>`).join('')}</div>`;
    const E = it.exp && EXPERIMENTS[it.exp], doneE = E && S.exp[it.exp];
    const learn = E ? `<div class="step ${doneE?'ok':''}"><b>${doneE?'✓ עשינו את הניסוי':E.teacherDemo?'מה קרה בניסוי של המדריך?':'קודם עושים ניסוי'}</b><span>${E.teacherDemo?'הסבר קצר, משחקון ושאלה אחת':`${E.title} · ${E.steps.length+1} שלבים`}</span><button class="btn ${doneE?'ghost':''}" data-a="exp" data-k="${it.exp}">${doneE?'לצפות ולתקן':S.prog[it.exp]!=null?'להמשיך':'להתחיל'}</button></div>`
      : `<label class="step"><b>למה בחרתם ${st?'בתחנה הזאת':'בזה'}?</b><textarea data-f="reason" data-k="${k}" rows="3" maxlength="400" placeholder="כתבו משפט אחד. המדריך יקרא אותו.">${esc(S.reasons[k]||'')}</textarea></label>`;
    const stop = st ? '' : powerWarn(k,pick);
    return [title, note+(S.stations.length?'':stop)+opts+(S.stations.length?stop:'')+learn+(pick==null?'':effect(k,pick)), stop ? '' : why==='cash' ? '<p class="bad">אין מספיק כסף לקנייה הזאת.</p>' : `<button class="btn ${it.exp&&!S.exp[it.exp]?'ghost':'green'}" data-a="call" data-k="${k}">🙋 קראו למדריך${pick==null?'':' · '+nis(it.price)}</button>`];
  },
  exp: k => {
    const E=EXPERIMENTS[k], n=E.steps.length, i=Math.min(S.prog[k]||0, n), m=S.meas[k]||{};
    const bar = `<div class="progress">${Array.from({length:n+1},(_,x)=>`<i class="${x<=i?'on':''}"></i>`).join('')}</div>`;
    const prev = i ? `<button class="btn ghost" data-a="step" data-d="-1">הקודם</button>` : '';
    if(i<n && E.steps[i].game) return [E.title, bar+Co2Game.html(m), `${prev}<button class="btn ${m.ok?'green':'ghost'}" data-a="step" data-d="1">הבא</button>`, 'wide'];
    if(i<n){ const s=E.steps[i], F=(MEASURE[k]||{})[i]||[];
      return [E.title, `${bar}<div class="two"><div class="pics"><img src="${s.img}" alt="">${s.img2?`<img src="${s.img2}" alt="">`:''}</div><div><p>${s.text}</p>
        ${F.map(f=>`<div class="field"><b>${f.label}</b>${f.type==='num'?`<input data-f="meas" data-id="${f.id}" inputmode="decimal" maxlength="7" autocomplete="off" value="${m[f.id]!=null?m[f.id]:''}" placeholder="אמפר">`:`<span class="picks">${f.o.map(o=>`<button class="${m[f.id]===o?'sel':''}" data-a="meas" data-id="${f.id}" data-v="${o}">${o}</button>`).join('')}</span>`}</div>`).join('')}</div></div>`,
        `${prev}<button class="btn" data-a="step" data-d="1">הבא</button>`, 'wide']; }
    const reads=G.readings(S,k);
    return [E.title, `${bar}<h3>מה גילינו?</h3>${reads.length?`<ul class="reads">${reads.map(r=>`<li>${r.label} <b>${esc(r.value)}</b></li>`).join('')}</ul>`:''}<label class="step"><b>${E.question}</b><textarea data-f="answer" data-k="${k}" rows="5" maxlength="800" placeholder="כתבו במילים שלכם">${esc((S.answers[k]||{}).text||'')}</textarea></label>`,
      `${prev}<button class="btn green" data-a="expDone">סיימנו את הניסוי</button>`, 'wide'];
  },
  calc: () => { const sup=G.supply(S), dem=G.demand(S), left=sup-dem;
    const row=(k,i)=>{ const it=itemOf(k,i); return `<button class="line" data-a="open" data-k="${k}"><img src="${it.img}" alt=""><span>${it.name}${it.rate?` <i class="rate ${it.rate}">${it.rate}</i>`:''}</span><b>${it.amps}A</b></button>`; };
    return ['מחשבון צריכה', `<h3>תחנות הכוח מספקות ${sup} אמפר</h3>${S.stations.map(k=>row(k)).join('')||'<p>עוד אין תחנות.</p>'}
      <h3>המכשירים צורכים ${dem} אמפר</h3>${CONS_ORDER.filter(k=>S.cons[k]!=null).map(k=>row(k,S.cons[k])).join('')||'<p>עוד אין מכשירים.</p>'}
      <p class="sum ${left<0?'bad':''}">${left<0?`חסרים ${-left} אמפר. המכשירים לא יכולים לעבוד יחד.`:`נשארו ${left} אמפר פנויים.`}</p><p>כדי להחזיר פריט ולקבל כסף, לחצו עליו.</p>`]; },
  rules: () => ['כללי המשחק', RULES_HTML]
};

/* ---------- full-screen moments ---------- */
function over(html, cls=''){ $('#over').className='show '+cls; $('#over').innerHTML=`<div class="box">${html}</div>`; }
function closeOver(){ $('#over').className=''; $('#over').innerHTML=''; }
function showWait(){ if(!S.req) return; const r=S.req, it=itemOf(r.item,r.option), ret=r.kind==='return';
  over(`<img class="big" src="${it.img}" alt=""><h2>🙋 המדריך בדרך אליכם</h2><ol><li>${ret?`הכינו את <b>${it.name}</b> להחזרה.`:`הכינו <b>${nis(it.price)}</b> בשטרות.`}</li><li>${ret?'חשבו מה תרצו במקום.':'בחרו מי מסביר למה בחרתם ומה גיליתם.'}</li></ol>
    <div class="row"><button class="btn" data-a="overClose">להמשיך בינתיים</button><button class="btn ghost" data-a="cancel">לבטל את הבקשה</button></div><small class="hold">למדריך: לחיצה ארוכה כאן לאישור בטאבלט</small>`, 'waiting'); }
function showApproved(r, it){ const st=isStation(r.item), ret=r.kind==='return';
  over(`<h2>${ret?'הפריט הוחזר':'✅ המדריך אישר!'}</h2><img class="${st?'film':'big'}" src="${st?G.house(S):it.img}" alt=""><p>${ret?`קיבלתם בחזרה ${nis(it.price)}.`:st?`${it.name} מספקת לבית ${it.amps} אמפר.`:`${it.name} נכנס לבית.`}</p><div class="row"><button class="btn" data-a="overClose">המשך</button></div>`); }
function showRejected(r){ over(`<h2>עוד רגע מגיעים לשם</h2><p>המדריך ביקש:</p><p class="fixnote">${esc(S.note.text)}</p><div class="row"><button class="btn" data-a="overOpen" data-k="${r.item}">לתקן עכשיו</button><button class="btn ghost" data-a="overClose">אחר כך</button></div>`); }
function showWin(){ over(`<h2>🎉 הבית שלכם עובד!</h2><img class="film" src="${G.house(S)}" alt=""><p>כל 5 המכשירים פועלים יחד. זיהום: ${G.damage(S)}. כסף שנשאר: <b>${nis(G.cash(S))}</b>.</p><p>הקבוצה המנצחת היא זו שהבית שלה עובד ונשאר לה הכי הרבה כסף.</p><div class="row"><button class="btn" data-a="overClose">חזרה לבית</button></div>`); }
function showCode(title, check, ok){ over(`<h2>${title}</h2><input id="mcode" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="קוד"><p class="bad" id="merr"></p><div class="row"><button class="btn" data-a="codeOk">אישור</button><button class="btn ghost" data-a="codeNo">ביטול</button></div>`);
  codeCb = v => { if(check(v)) ok(); else { $('#merr').textContent='הקוד שגוי'; $('#mcode').value=''; } }; $('#mcode').focus(); }
let codeCb = null, toastT = null;
const guideCode = v => { const c=(guide.control||{}).guideCode; return v!=='' && v===String(c||CONFIG.TEACHER_PIN); };
function toast(t){ const e=$('#toast'); e.textContent=t; e.className='show'; clearTimeout(toastT); toastT=setTimeout(()=>e.className='',3500); }

/* ---------- start and end ---------- */
/* two steps: the class code, checked against the guide's page, and then the group */
let lobby = null, claims = {}, unclaims = null, busy = false;       // lobby: the class whose groups are shown
const introCard = body => { closeSheet(); $('#app').className='plain'; $('#app').innerHTML = `<div class="card intro"><div class="logos"><img src="${IMG(1)}" alt="טכנודע"><img src="${IMG(2)}" alt="לוויתן"></div><h1 class="logo-text">savenergy</h1>
    ${body}${saved?`<div class="row resume"><button class="btn ghost" data-a="resume">להמשיך את המשחק הקודם: כיתה ${esc(saved.c)}, קבוצה ${esc(saved.g)}</button></div>`:''}<small>הפרוייקט נתמך על ידי החברות השותפות במאגר לוויתן</small></div>`; };
const isTaken = g => !!claims['g'+g] && !Sync.mine(claims['g'+g]);
function drawIntro(){ lobby ? drawGroups() : drawClass(); }
function drawClass(code='', err=''){
  introCard(`<label class="cc">קוד כיתה <input id="classcode" inputmode="numeric" maxlength="6" autocomplete="off" value="${esc(code)}" placeholder="----"></label><p>הקלידו את הקוד שקיבלתם מהמדריך</p>
    <p id="joinerr" class="bad" role="alert">${err}</p><div class="row"><button class="btn green" data-a="toClass">המשך</button></div>`);
}
function drawGroups(err=''){
  introCard(`<p class="cc">כיתה ${esc(lobby)} <button class="btn ghost" data-a="backToClass">החלפת כיתה</button></p><p>לחצו על מספר הקבוצה שלכם</p>
    <div class="groups">${Array.from({length:Math.min(16,CONFIG.GROUPS)},(_,i)=>`<button data-a="join" data-g="${i+1}" class="${isTaken(i+1)?'taken':''}"><img src="${IMG(16+i)}" alt="קבוצה ${i+1}">${isTaken(i+1)?'<b>תפוסה</b>':''}</button>`).join('')}</div><p id="joinerr" class="bad" role="alert">${err}</p>`);
}
function closeLobby(){ if(unclaims) unclaims(); unclaims=null; lobby=null; claims={}; }
function openLobby(c, err){
  closeLobby(); lobby=c; drawGroups(err);
  let seen = '{}';
  unclaims = Sync.watchClaims(c, v => { claims=v||{}; const j=JSON.stringify(claims); if(j===seen || session) return; seen=j; const e=$('#joinerr'); drawGroups(e?e.textContent:''); });
}
async function tryClass(c){
  if(busy) return; if(!/^\d{3,6}$/.test(c)) return drawClass(c, 'הקלידו את קוד הכיתה, מספרים בלבד');
  busy=true; const b=$('[data-a="toClass"]'); if(b){ b.disabled=true; b.textContent='בודקים…'; }
  const r = await Sync.checkClass(c); busy=false;
  if(r==='ok') openLobby(c); else drawClass(c, r==='none' ? 'לא מצאנו כיתה עם הקוד הזה. בדקו את הקוד עם המדריך.' : 'אין חיבור לאינטרנט. בדקו את הרשת ונסו שוב.');
}
async function join(g, force){
  if(busy || !lobby) return; busy=true; const c=lobby;
  try{
    const now = await Sync.getClaim(c, g);
    if(now && !Sync.mine(now) && !force){ busy=false;
      return over(`<h2>קבוצה ${g} כבר פתוחה בטאבלט אחר</h2><p>בדקו שבחרתם את המספר הנכון. אם אתם מחליפים טאבלט, אפשר להמשיך כאן, והמשחק ייסגר בטאבלט הקודם.</p><div class="row"><button class="btn" data-a="overClose">לבחור קבוצה אחרת</button><button class="btn ghost" data-a="takeover" data-g="${g}">להמשיך בטאבלט הזה</button></div>`); }
    await Sync.claim(c, g);
  }catch(e){ busy=false; closeOver(); const p=$('#joinerr'); if(p) p.textContent='אין חיבור לאינטרנט. בדקו את הרשת ונסו שוב.'; return; }
  busy=false; closeLobby(); closeOver();
  if(saved && (saved.c!==c || saved.g!==g)) release(saved);        // a new game here frees the previous group
  saved=null; session={c, g}; localStorage.setItem(SESSION_KEY, JSON.stringify(session)); await enter(true);
}
function showIntro(){ over(`<h2>איך משחקים?</h2>${RULES_HTML}<div class="row"><button class="btn green" data-a="start">הבנו, מתחילים ממקור אנרגיה</button></div>`, 'howto'); }
let fbOpen = false;
function drawEnd(){
  closeSheet(); $('#app').className='plain'; const f=S.feedback, d=S.fbDraft||{};
  if(f){ $('#app').innerHTML=`<div class="card end"><h1>תודה על המשוב!</h1><p>סיימתם את הפעילות. החזירו את הציוד למדריך.</p></div>`; return; }
  if(!fbOpen){ $('#app').innerHTML=`<div class="card end"><h1>${G.done(S)?'🎉 הבית שלכם עובד!':'סיימנו לשחק'}</h1><img class="film" src="${G.house(S)}" alt="">
      <div class="sumrow"><div><b>${G.count(S)}/5</b>מכשירים</div><div><b>${G.demand(S)}/${G.supply(S)}</b>אמפר</div><div><b>${G.damage(S)}</b>זיהום</div><div><b>${nis(G.cash(S))}</b>נשארו</div></div>
      <p>ספרו את השטרות בשקית ובדקו שהסכום מתאים.</p><button class="btn" data-a="fbOpen">למשוב הסיום</button></div>`; return; }
  $('#app').innerHTML=`<div class="card end fb"><h1>משוב – חוסכים באנרגיה</h1><p>ענו ברצינות ובסבלנות. התשובות עוזרות לנו לשפר את השיעור. שאלות עם * הן חובה.</p>
    ${FEEDBACK.map(q=>`<fieldset><legend>${q.q}${q.req?' *':''}</legend>${q.type==='radio'?q.o.map((o,i)=>`<label><input type="radio" name="${q.id}" data-f="fb" data-k="${q.id}" value="${i}" ${d[q.id]===o?'checked':''}>${o}</label>`).join(''):`<textarea data-f="fb" data-k="${q.id}" rows="3" maxlength="800" aria-label="${q.q}">${esc(d[q.id]||'')}</textarea>`}</fieldset>`).join('')}
    <p id="fberr" class="bad"></p><button class="btn green" data-a="fbSend">שליחת המשוב</button></div>`;
}

/* ---------- actions ---------- */
/* repaints the mini-game only while it is on screen */
const gameDraw = k => () => { if(sheet && sheet.name==='exp' && sheet.k===k && (EXPERIMENTS[k].steps[S.prog[k]||0]||{}).game) drawSheet(true); };
const ACTIONS = {
  open: el => { closeOver(); openSheet('item', el.dataset.k); },
  close: () => { save(); closeSheet(); draw(); },
  calc: () => openSheet('calc'), rules: () => openSheet('rules'),
  pick: el => { S.pick[el.dataset.k]=+el.dataset.i; save(); drawSheet(true); },
  unlock: el => { const k=el.dataset.k; showCode('קוד מדריך', guideCode, () => { (S.demo=S.demo||{})[itemOf(k,0).exp]=true; save(); closeOver(); draw(); drawSheet(); }); },
  exp: el => { const k=el.dataset.k; if(S.prog[k]==null || S.exp[k]) S.prog[k]=S.exp[k]?EXPERIMENTS[k].steps.length:0; save(); sheet={name:'exp', k, from:sheet&&sheet.k}; drawSheet(); },
  meas: el => { const k=sheet.k; (S.meas[k]=S.meas[k]||{})[el.dataset.id]=el.dataset.v; save(); drawSheet(true); },
  step: el => { const k=sheet.k, i=S.prog[k]||0, d=+el.dataset.d;
    if(d>0 && (EXPERIMENTS[k].steps[i]||{}).game && !(S.meas[k]||{}).ok) return toast('קודם מסיימים את המשחקון');
    if(d>0){ const miss=((MEASURE[k]||{})[i]||[]).find(f=>(S.meas[k]||{})[f.id]==null); if(miss) return toast('רשמו קודם: '+miss.label); }
    S.prog[k]=Math.max(0, i+d); save(); drawSheet(); },
  co2: el => { const k=sheet.k, m=S.meas[k]=S.meas[k]||{}; if(Co2Game.tap(m, el.dataset.v, gameDraw(k))) save(); },
  co2replay: () => Co2Game.run(gameDraw(sheet.k)),
  expDone: () => { const k=sheet.k, t=((S.answers[k]||{}).text||'').trim();
    for(const [i,F] of Object.entries(MEASURE[k]||{})) if(F.some(f=>(S.meas[k]||{})[f.id]==null)){ S.prog[k]=+i; drawSheet(); return toast('חסרה מדידה בשלב הזה'); }
    if(t.length<MIN_TEXT) return toast('הסבירו במשפט אחד לפחות מה גיליתם');
    S.exp[k]=true; save(); const back=sheet.from; draw(); back?openSheet('item',back):closeSheet(); },
  call: el => { const k=el.dataset.k, p=picked(k); if(p==null) return toast('בחרו קודם דגם'); const it=itemOf(k,p), why=G.blocked(S,k,p);
    if(locked(k)) return drawSheet(true);
    if(why) return drawSheet(true);
    if(it.exp && !S.exp[it.exp]) return toast('קודם מסיימים את הניסוי');
    if(!it.exp && (S.reasons[k]||'').trim().length<MIN_TEXT) return toast('כתבו קודם במשפט אחד למה בחרתם');
    ask('buy', k); },
  return: el => ask('return', el.dataset.k),
  wait: () => { closeSheet(); showWait(); },
  cancel: () => { S.req=null; save(); closeOver(); draw(); },
  overClose: () => { closeOver(); if(sheet) drawSheet(true); }, overOpen: el => { closeOver(); openSheet('item', el.dataset.k); },
  start: () => { S.seen=true; save(); closeOver(); draw(); },
  codeOk: () => codeCb && codeCb($('#mcode').value.trim()), codeNo: () => { codeCb=null; closeOver(); if(S && S.req && backup) showWait(); backup=false; },
  who: () => showCode('החלפת קבוצה – קוד מדריך', v=>guideCode(v)||v===CONFIG.TEACHER_PIN, () => { closeOver(); leave(); }),
  fbOpen: () => { fbOpen=true; drawEnd(); $('#app').scrollTop=0; },
  fbSend: () => { const d=S.fbDraft||{}, miss=FEEDBACK.find(q=>q.req && !String(d[q.id]||'').trim());
    if(miss){ $('#fberr').textContent='חסרה תשובה: '+miss.q; return; }
    S.feedback=Object.assign({at:Date.now()}, d); S.fbDraft=null; save(); drawEnd(); $('#app').scrollTop=0; },
  toClass: () => tryClass($('#classcode').value.trim()),
  resume,
  backToClass: () => { closeLobby(); drawClass(); },
  join: el => join(+el.dataset.g),
  takeover: el => join(+el.dataset.g, true)
};
document.addEventListener('click', e => { const el=e.target.closest('[data-a]'); if(el && ACTIONS[el.dataset.a]) ACTIONS[el.dataset.a](el); });
document.addEventListener('keydown', e => { if(e.key!=='Enter') return; if(e.target.id==='mcode') ACTIONS.codeOk(); if(e.target.id==='classcode') ACTIONS.toClass(); });
/* typed text goes to S at once and is sent when the field loses focus */
document.addEventListener('input', e => { const {f,k,id}=e.target.dataset, v=e.target.value; if(!f || !S) return;
  if(f==='reason') S.reasons[k]=v;
  if(f==='answer') S.answers[k]={text:v, at:Date.now()};
  if(f==='meas'){ const n=parseFloat(v.replace(',','.')), m=S.meas[sheet.k]=S.meas[sheet.k]||{}; if(v.trim()==='' || !isFinite(n)) delete m[id]; else m[id]=n; }
  if(f==='fb'){ S.fbDraft=S.fbDraft||{}; const q=FEEDBACK.find(x=>x.id===k); S.fbDraft[k]=q.type==='radio'?q.o[+v]:v; } });
document.addEventListener('change', e => { if(e.target.dataset.f && S) save(); });

/* ---------- backup: the guide holds the waiting screen and types the class's guide code ---------- */
let hold=null, backup=false;
const stopHold = () => clearTimeout(hold);
document.addEventListener('pointerdown', e => { if(!e.target.closest('#over.waiting') || e.target.closest('button')) return;
  hold=setTimeout(() => { backup=true; showCode('קוד מדריך', guideCode, () => { backup=false; if(S.req) over(GuideCard.html(session.g, S), 'guide'); else closeOver(); }); }, 800); });
['pointerup','pointercancel','pointerleave'].forEach(t => document.addEventListener(t, stopHold));
document.addEventListener('contextmenu', e => { if(!e.target.matches('input,textarea')) e.preventDefault(); });
GuideCard.bind((id, ok, note) => { closeOver(); decide({id, ok, note}); });

/* ---------- entering a group, and everything the guide sends ---------- */
Sync.onStatus(s => document.querySelectorAll('.dot-sync').forEach(d => d.className='dot-sync '+s));
async function release({c,g}){ try{ if(Sync.mine(await Sync.getClaim(c,g))) await Sync.claim(c,g,false); }catch(e){} }
async function resume(){ if(busy || !saved) return; closeLobby(); session=saved; saved=null; await enter(); }
function forget(){ [unwatch, unclaim].forEach(f => f && f()); unwatch=unclaim=null; localStorage.removeItem(SESSION_KEY); session=null; S=null; guide={}; closeOver(); }
/* the guide moves this tablet to another group: the group is free for the next tablet */
async function leave(){ const {c,g}=session; forget(); try{ await Sync.claim(c,g,false); }catch(e){} openLobby(c); }
/* one tablet per group: the last one to enter plays, the other returns to the group screen */
function onClaims(v){
  if(!session) return; const {c,g}=session, now=(v||{})['g'+g];
  if(!now) return void Sync.claim(c,g).catch(()=>{});            // reset by the guide, or saved by an earlier version
  if(!Sync.mine(now)) lost(c,g);
}
function lost(c,g){ Sync.drop(c,g); forget(); openLobby(c, `קבוצה ${g} נפתחה בטאבלט אחר. אם זו טעות, קראו למדריך.`); }
async function enter(joined){
  if(!joined) try{ const {c,g}=session, now=await Sync.getClaim(c,g); if(now && !Sync.mine(now)) return lost(c,g); }catch(e){}   // offline: play on, watchClaims checks later
  const l = await Sync.load(session.c, session.g); guide = l.guide||{};
  S = Object.assign(fresh(), l.state||{}); fbOpen=false; save(); draw();
  if((joined || !S.seen) && !phaseEnd()) showIntro();
  if(unwatch) unwatch();
  unwatch = Sync.watchGuide(session.c, onGuide);
  if(unclaim) unclaim();
  unclaim = Sync.watchClaims(session.c, onClaims);
}
function onGuide(v){
  const was = phaseEnd(), shut = STATION_ORDER.filter(locked); guide = v||{};
  const at = Sync.resetAt(guide, session.g);
  if(at > (S.resetSeen||0)){ S=fresh(); fbOpen=false; closeOver(); closeSheet(); save(); draw(); showIntro(); return; }
  decide((guide.decisions||{})['g'+session.g]);
  if(phaseEnd()!==was){ closeOver(); draw(); }
  const changed = STATION_ORDER.filter(k => locked(k)!==shut.includes(k));
  if(changed.length && !phaseEnd()){ draw(); if(sheet && sheet.name==='item' && changed.includes(sheet.k)) drawSheet(true);
    const now = changed.filter(k => !locked(k)); if(now.length) toast(`המדריך פתח לקנייה: ${now.map(k=>STATIONS[k].full).join(', ')}. לחצו עליה כדי להמשיך.`); }
}
(async () => {
  try{ saved = JSON.parse(localStorage.getItem(SESSION_KEY)); }catch(e){}
  const c = new URLSearchParams(location.search).get('class');
  draw(); if(c) await tryClass(c);
})();
