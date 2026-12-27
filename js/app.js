/* =====================================================================
   Savenergy – group tablet app
   ===================================================================== */
const $ = s => document.querySelector(s);
const SESSION_KEY = 'sv-session';
let session = null;      // {c: classCode, g: groupNumber}
let S = null;            // group state
let stack = [];          // navigation history
let cur = null;

const fresh = () => ({stations:[], cons:{}, exp:{}, answers:{}, ledger:[], feedback:null, created:Date.now(), done:false});
function save(){ S.done = G.done(S); S.supply=G.supply(S); S.demand=G.demand(S); S.damage=G.damage(S); S.cash=G.cash(S); Sync.save(session.c, session.g, S); }
function addLedger(amt, why){ S.ledger = S.ledger||[]; S.ledger.push({amt, why, at:Date.now()}); }
const stationsOf = () => S.stations || (S.stations = []);
const consOf = () => S.cons || (S.cons = {});

/* ---------- navigation ---------- */
function go(name, p={}, push=true){ if(push && cur) stack.push(cur); cur={name,p}; render(); }
function back(){ cur = stack.pop() || {name:'dash',p:{}}; render(); }
function home(){ stack=[]; cur={name:'dash',p:{}}; render(); }

function render(){
  const v = VIEWS[cur.name](cur.p) || '';
  const showBar = !['intro','join'].includes(cur.name);
  $('#app').innerHTML = `
    <div id="bar">${showBar?`
      ${cur.name!=='dash'?`<button class="homebtn" data-a="home" aria-label="בית">⌂</button><button class="backbtn" data-a="back" aria-label="חזור">↺</button>`:''}
      <span class="badge-group" data-a="who"><span class="dot-sync ${Sync.status}"></span>קבוצה ${session.g}</span>`:''}
    </div>
    <div class="screen scr-${cur.name}">${v}</div>`;
  $('#app .screen').scrollTop = 0;
}
Sync.onStatus(s => { const d=document.querySelector('.dot-sync'); if(d) d.className='dot-sync '+s; });

/* ---------- modals ---------- */
let modalCb = null;
function codeModal(title, check, onOk, placeholder='הקלידו קוד בן 3 ספרות'){
  $('#modal').innerHTML = `<div class="box"><div class="lock">🔒</div><button class="x" data-a="mclose">✕</button>
    <h3>${title}</h3><div class="inrow"><input id="mcode" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="${placeholder}"><button class="go" data-a="mok">›</button></div>
    <div class="err" id="merr"></div></div>`;
  $('#modal').classList.add('show');
  modalCb = () => {
    const v = $('#mcode').value.trim(); const r = check(v);
    if(r === true){ closeModal(); onOk(v); }
    else { $('#merr').textContent = typeof r==='string' ? r : 'הקוד שגוי, נסו שוב'; const b=$('#modal .box'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); $('#mcode').value=''; }
  };
  setTimeout(()=>$('#mcode').focus(), 60);
}
function confirmModal(title, okLabel, onOk){
  $('#modal').innerHTML = `<div class="box"><button class="x" data-a="mclose">✕</button><h3>${title}</h3>
    <div class="row"><button class="btn green" data-a="mok">${okLabel}</button><button class="btn ghost" data-a="mclose">ביטול</button></div></div>`;
  $('#modal').classList.add('show');
  modalCb = () => { closeModal(); onOk(); };
}
function closeModal(){ $('#modal').classList.remove('show'); modalCb = null; }

/* ---------- views ---------- */
const H = {
  dots: (n, total=5) => `<span class="dots">${Array.from({length:total},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`,
  srcDots: () => `<span class="dots">${STATION_ORDER.map(k=>`<i style="${stationsOf().includes(k)?`background:${STATIONS[k].color}`:''}" title="${STATIONS[k].name}"></i>`).join('')}</span>`,
  nav: (items) => `<div class="navrow">${items.map(([a,img,label])=>`<button class="iconbtn" data-a="${a}"><img src="${img}" alt="">${label}</button>`).join('')}</div>`,
  calcIcon: IMG(42), consIcon: IMG(12), srcIcon: IMG(13)
};

const VIEWS = {
  intro: () => `<div class="intro" style="height:100%;display:flex;align-items:center;justify-content:center">
    <div class="card"><div class="logos"><img src="${IMG(1)}" alt="טכנודע"><img src="${IMG(2)}" alt="לוויתן"></div>
    <div class="logo-text">savenergy</div><p>הפרוייקט נתמך על ידי החברות השותפות במאגר לוויתן</p>
    <button class="btn" data-a="go" data-to="join">התחל ▸</button></div></div>`,

  join: () => `<h1 class="title">לחצו על מס' הקבוצה שקיבלתם מהמורה</h1>
    <div class="join-class"><span class="white" style="font-weight:800">קוד כיתה:</span><input id="classcode" class="codein" inputmode="numeric" maxlength="6" value="${esc(new URLSearchParams(location.search).get('class')||'')}" placeholder="----"></div>
    <div class="groups">${Array.from({length:Math.min(16,CONFIG.GROUPS)},(_,i)=>`<button data-a="join" data-g="${i+1}"><img src="${IMG(16+i)}" alt="קבוצה ${i+1}"></button>`).join('')}</div>
    <p class="sub" id="joinerr"></p>`,

  dash: () => {
    const sup=G.supply(S), dmg=G.damage(S), pct=G.percent(S);
    return `<div class="dash">
      <div class="card ctrl">
        <button class="start" data-a="go" data-to="calc"><img src="${IMG(6)}" alt="">התחל</button>
        <div class="info">
          <div class="boxes"><div class="box">זרם עבודה<b>${sup}</b>אמפר</div><div class="box">צרכנים<b>${Object.keys(consOf()).length}/5</b>${G.demand(S)} אמפר</div></div>
          <div class="pct">אחוז ביצוע – אנרגיה: ${pct}%<div class="bar"><i style="width:${pct}%"></i></div></div>
        </div>
        ${S.done?`<div class="donebanner">🎉 כל הכבוד! כל הצרכנים בבית פועלים</div>`:''}
      </div>
      <div class="card house">
        <h2>savenergy</h2>
        <div class="pic"><img src="${G.house(S)}" alt="הבית"><button class="fb" data-a="go" data-to="feedback"><span>✎</span>משוב למילוי בסוף השיעור</button></div>
        <button class="meterrow" data-a="go" data-to="calc"><span class="lbl">רמת נזק סביבתי</span>${H.dots(dmg)}</button>
        <button class="meterrow" data-a="go" data-to="calc"><span class="lbl">מקורות אנרגיה</span>${H.srcDots()}</button>
      </div>
      <div class="card tabs">
        <div class="tabbar"><button data-a="go" data-to="consumers">רכוש צרכנים</button><button data-a="go" data-to="stations">הוסף מקורות אנרגיה</button><button data-a="go" data-to="build">הוראות להקמת בית</button></div>
        <div class="tabbody"><button class="bigbtn" data-a="go" data-to="rules">כללי<br>המשחק</button><button class="bigbtn" data-a="go" data-to="calc">מחשבון<br>צריכה</button></div>
      </div></div>`;
  },

  rules: () => `<div class="content single"><div class="txt"><h2>כללי המשחק:</h2>${RULES_HTML}</div></div>`,

  build: () => `<div class="content"><div class="txt"><h2>הקמת הבית</h2><p>הקימו את הבית כמתואר בסרטון. את הצרכנים שתאספו במהלך המשחק מקמו בתוך הבית, ואת תחנות הכוח מסביבו.</p>
    ${H.nav([['go:consumers',H.consIcon,'רכוש צרכנים'],['go:stations',H.srcIcon,'הוסף מקורות אנרגיה']])}</div>
    <div class="media"><img src="${IMG(63)}" alt="הקמת הבית"></div></div>`,

  /* ----- energy sources (slide 3) ----- */
  stations: () => {
    const cell = (k, area) => { const s=STATIONS[k]; const own=stationsOf().includes(k);
      return `<div class="cell" style="grid-area:${area}"><button class="item" data-a="station" data-k="${k}">${own?'<span class="own">✓ ברשותכם</span>':''}<img src="${s.img}" alt=""><span class="nm">${s.name}</span><span class="meta">${s.amps} אמפר<br>עלות הפעלה: ${s.price} ש"ח</span></button></div>`; };
    return `<div class="ring">
      ${cell('coal','r1')}${cell('gas','r2')}${cell('wind','l1')}${cell('solar','l2')}
      <div class="mid"><h1 class="title">לחצו על מקור האנרגיה שברצונכם להוסיף לביתכם</h1><img class="housepic" src="${IMG(8)}" alt="">
        ${H.nav([['go:consumers',H.consIcon,'רכוש צרכנים'],['go:calc',H.calcIcon,'מחשבון צריכה']])}</div></div>`;
  },

  /* pay for a station (slides 5/9) */
  payStation: ({k}) => { const s=STATIONS[k]; const have=stationsOf();
    return `<div class="content single" style="text-align:center"><h1 class="title">שלמו למורה ${s.price} ש"ח וקבלו ממנו את קוד הקנייה</h1>
      <p class="sub">התחנות שכבר ברשותכם: ${have.length?have.map(x=>STATIONS[x].name).join(' + '):'אין'}</p>
      <p class="sub">לחצו על התחנה כדי להפעילה</p>
      <div style="display:flex;justify-content:center"><button class="item" data-a="buyStation" data-k="${k}"><img src="${s.img}" alt=""><span class="nm">${s.name}</span></button></div></div>`; },

  /* severe pollution warning (slides 13/14/33) */
  warning: () => `<div class="content"><div class="txt" style="text-align:center"><img src="${IMG(15)}" alt="" style="width:clamp(90px,16vmin,170px)">
      <div class="warnbox">אזהרת נזק סביבתי חמור!<br>אין באפשרותכם להוסיף עוד תחנות כוח – עברתם את מכסת הנזק המותרת.<br>מומלץ להזדכות על תחנות מזהמות!</div>
      <p>החזירו את התחנה למורה וקבלו את כספכם בחזרה, ובחרו תחנת כוח אחרת.</p>
      <div class="row"><button class="btn" data-a="go" data-to="stations">בחרו תחנת כוח אחרת</button><button class="btn ghost" data-a="go" data-to="calc">התחנות שלי</button></div></div>
    <div class="media"><img src="${IMG(14)}" alt=""></div></div>`,

  /* ----- consumers (slide 20) ----- */
  consumers: () => {
    const cell = (k, area) => { const c=CONSUMERS[k]; const own=consOf()[k]!=null;
      return `<div class="cell" style="grid-area:${area}"><button class="item cons" data-a="consumer" data-k="${k}">${own?'<span class="own">✓</span>':''}<img src="${c.img}" alt=""><span class="nm">${c.name}</span></button></div>`; };
    return `<div class="ring cons">
      ${cell('fridge','r1')}${cell('charger','r2')}${cell('ac','l1')}${cell('lighting','l2')}${cell('hairdryer','l3')}
      <div class="mid"><h1 class="title">לחצו על המכשיר שברצונכם לרכוש לביתכם</h1><img class="housepic" src="${IMG(35)}" alt="">
        ${H.nav([['go:stations',H.srcIcon,'הוסף מקורות אנרגיה'],['go:calc',H.calcIcon,'מחשבון צריכה']])}</div></div>`;
  },

  consumer: ({k}) => { const c=CONSUMERS[k];
    const opts = c.options.map((o,i)=>`<div class="opt"><img src="${c.img}" alt=""><div class="body"><b>${o.label}</b>${o.rate?`: דירוג אנרגטי <span class="rate ${o.rate}">${o.rate}</span>`:''}<br>
      ${o.watt?`הספק: ${o.watt} ואט<br>`:''}זרם עבודה: ${o.amps} אמפר<br>מחיר: ${o.price} ש"ח</div>
      ${c.exp?'':`<button class="btn green" data-a="buyCons" data-k="${k}" data-i="${i}">רכשנו</button>`}</div>`).join('');
    const head = c.exp
      ? `<h2>שימו לב!</h2><p>על מנת לרכוש מוצר זה עליכם לבצע ניסוי. לחצו על "הוראות הניסוי" להמשך.</p><div class="row" style="justify-content:flex-start"><button class="btn" data-a="exp" data-k="${c.exp}" data-next="consCode:${k}">🔬 הוראות הניסוי</button></div>`
      : `<p>שלמו למורה וקבלו את המוצר. לאחר מכן לחצו "רכשנו" ליד המוצר שקניתם – הוא יתעדכן במחשבון הצריכה של הקבוצה.</p>`;
    return `<div class="content"><div class="txt">${head}
      ${H.nav([['go:consumers',H.consIcon,'רכוש צרכנים נוספים'],['go:stations',H.srcIcon,'הוסף מקורות אנרגיה'],['go:calc',H.calcIcon,'מחשבון צריכה']])}</div>
      <div class="txt"><div class="opts">${opts}</div>${c.note?`<p class="mini">${c.note}</p>`:''}</div></div>`; },

  /* after the hairdryer / lighting experiment: get code, then choose which model was bought */
  consCode: ({k}) => { const c=CONSUMERS[k];
    return `<div class="content single" style="text-align:center"><h1 class="title">${c.name}</h1>
      <p class="sub">${EXPERIMENTS[c.exp].after}</p>
      <div style="display:flex;justify-content:center"><button class="item cons" data-a="consCodeEnter" data-k="${k}"><img src="${c.img}" alt=""><span class="nm">לחצו להקלדת קוד הרכישה</span></button></div></div>`; },
  consChoose: ({k}) => { const c=CONSUMERS[k];
    return `<div class="content single"><div class="txt"><h2>איזה ${c.name} רכשתם?</h2><div class="opts">${c.options.map((o,i)=>`<div class="opt"><img src="${c.img}" alt=""><div class="body"><b>${o.label}</b>: דירוג <span class="rate ${o.rate}">${o.rate}</span><br>זרם עבודה: ${o.amps} אמפר · מחיר: ${o.price} ש"ח</div><button class="btn green" data-a="pickCons" data-k="${k}" data-i="${i}">זה מה שקנינו</button></div>`).join('')}</div></div></div>`; },
  thanks: ({k}) => { const c=CONSUMERS[k];
    return `<div class="content"><div class="txt"><h2>${c.name}</h2><p>תודה על רכישת ה${c.name}. מקווים כי רכשתם חכם.<br>בדקו במחשבון הצריכה את מצבכם.</p>
      ${H.nav([['go:consumers',H.consIcon,'רכוש צרכנים נוספים'],['go:stations',H.srcIcon,'הוסף מקורות אנרגיה'],['go:calc',H.calcIcon,'מחשבון צריכה']])}</div>
      <div class="media"><img src="${c.img}" alt="" style="max-height:40vh"></div></div>`; },

  /* ----- experiments ----- */
  exp: ({k, i=0, next}) => { const E=EXPERIMENTS[k]; const n=E.steps.length;
    if(i < n){ const st=E.steps[i];
      return `<div class="content"><div class="txt"><h2>${E.title}</h2><div class="steps">שלב ${i+1} מתוך ${n+1}</div><p>${st.text}</p>
        <div class="row" style="justify-content:flex-start"><button class="btn" data-a="expStep" data-d="1">הבא ⬅</button>${i>0?`<button class="btn ghost" data-a="expStep" data-d="-1">הקודם</button>`:''}</div></div>
        <div class="media"><img src="${st.img}" alt="">${st.img2?`<img src="${st.img2}" alt="" style="max-height:24vh">`:''}</div></div>`; }
    const prev = (S.answers||{})[k];
    return `<div class="content single"><div class="txt"><h2>${E.title} – סיכום</h2><div class="steps">שלב ${n+1} מתוך ${n+1}</div>
      <p><b>${E.question}</b></p><textarea class="ans" id="ans" placeholder="הקלידו כאן את תשובתכם...">${esc(prev?prev.text:'')}</textarea>
      <p>לחצו על "שליחה". התשובה תגיע לדף המורה – גשו אל המורה וודאו שהיא הגיעה.</p>
      <div class="row" style="justify-content:flex-start"><button class="btn green" data-a="expSend">שליחה ✉</button><button class="btn ghost" data-a="expStep" data-d="-1">הקודם</button></div></div></div>`; },

  expDone: ({next}) => `<div class="content single" style="text-align:center"><h1 class="title">כל הכבוד על ביצוע הניסוי!</h1><p class="sub">התשובה נשלחה למורה.</p>
    <div class="row"><button class="btn" data-a="go" data-to="${next.split(':')[0]}" data-k="${next.split(':')[1]||''}">המשך ⬅</button></div></div>`,

  /* ----- consumption calculator (replaces the per-group Google Sheet) ----- */
  calc: () => { const cons=consOf(); let cum=0; const sup=G.supply(S);
    const rows = CONS_ORDER.map((k,n)=>{ const c=CONSUMERS[k]; const i=cons[k];
      if(i==null) return `<tr><td>${n+1}</td><td class="mini">ללא בחירה (${c.name})</td><td>0</td><td>${cum}</td><td></td></tr>`;
      const o=c.options[i]; cum+=o.amps;
      return `<tr><td>${n+1}</td><td>${o.label} ${o.rate?`<span class="rate ${o.rate}">${o.rate}</span>`:''}</td><td>${o.amps}</td><td>${cum}</td><td><button class="refund" data-a="refundCons" data-k="${k}">↩ החזרה</button></td></tr>`; }).join('');
    const left = sup - cum;
    return `<div class="content" style="align-items:start"><div class="txt"><h2>מחשבון צריכה – קבוצה ${session.g}</h2>
      <table class="calc"><tr><th>צרכן</th><th>מוצר</th><th>זרם (אמפר)</th><th>זרם מצטבר</th><th></th></tr>${rows}
      <tr class="tot"><td colspan="2">זרם זמין מתחנות הכוח</td><td colspan="3">${sup} אמפר</td></tr>
      <tr class="tot"><td colspan="2">זרם נותר</td><td colspan="3" class="${left<0?'neg':''}">${left} אמפר</td></tr></table>
      <p>${left<0?`⚠️ חסרים לכם ${-left} אמפר – הוסיפו מקורות אנרגיה או בחרו צרכנים חסכוניים יותר.`:G.allCons(S)?'✅ כל 5 הצרכנים פועלים בו־זמנית!':'המשיכו לרכוש צרכנים – צריך 5.'}</p></div>
      <div class="txt"><h2>תחנות הכוח שלכם</h2>
      <table class="calc"><tr><th>תחנה</th><th>זרם</th><th>נזק סביבתי</th><th></th></tr>
      ${stationsOf().length?stationsOf().map(k=>`<tr><td>${STATIONS[k].full}</td><td>${STATIONS[k].amps}</td><td>${STATIONS[k].damage}</td><td><button class="refund" data-a="refundStation" data-k="${k}">↩ החזרה</button></td></tr>`).join(''):'<tr><td colspan="4">עדיין אין תחנות</td></tr>'}
      <tr class="tot"><td>סה"כ</td><td>${sup}</td><td>${G.damage(S)}</td><td></td></tr></table>
      <p class="mini">קניתם והתחרטתם? לחצו "החזרה", החזירו את הפריט למורה וקבלו את כספכם בחזרה עם קוד ההחזרה.</p>
      ${H.nav([['go:consumers',H.consIcon,'רכוש צרכנים'],['go:stations',H.srcIcon,'הוסף מקורות אנרגיה']])}</div></div>`; },

  feedback: () => { const f=S.feedback||{};
    return `<div class="content single"><div class="txt"><h2>משוב – שיעור חוסכים באנרגיה</h2><p>תלמידים יקרים, אנא מלאו משוב זה ברצינות ובסבלנות. מטרת המשוב היא לשפר עבורכם את השיעור.</p>
      ${FEEDBACK.map(q=>`<div class="note"><b>${q.q}${q.req?' *':''}</b><br>${q.type==='radio'
        ? q.o.map((o,i)=>`<label style="display:block;padding:6px 0"><input type="radio" name="${q.id}" value="${i}" ${f[q.id]==o?'checked':''} style="width:22px;height:22px;vertical-align:middle"> ${o}</label>`).join('')
        : `<textarea class="ans" style="min-height:4em" id="fb_${q.id}">${esc(f[q.id]||'')}</textarea>`}</div>`).join('')}
      <p id="fberr" style="color:#ffe7a0;font-weight:800"></p>
      <div class="row"><button class="btn green" data-a="fbSend">שליחה ✉</button></div></div></div>`; },

  fbDone: () => `<div class="content single" style="text-align:center"><h1 class="title">תודה על המשוב!</h1><div class="row"><button class="btn" data-a="home">חזרה ללוח הבקרה</button></div></div>`,

  win: () => `<div class="content"><div class="txt" style="text-align:center"><h2>🎉 כל הכבוד!</h2><p>הצלחתם להפעיל את כל הצרכנים בבית בו־זמנית – המשימה הושלמה!</p>
      <p>רמת הנזק הסביבתי שלכם: ${G.damage(S)}. ספרו את הכסף שנשאר לכם והראו למורה – הקבוצה עם הכי הרבה כסף מנצחת.</p>
      <div class="row"><button class="btn" data-a="home">ללוח הבקרה</button><button class="btn ghost" data-a="go" data-to="feedback">משוב לסוף השיעור</button></div></div>
    <div class="media"><img src="${G.house(S)}" alt=""></div></div>`
};

/* ---------- actions ---------- */
function afterChange(){ const was=S.done; save(); if(S.done && !was){ go('win'); return true; } return false; }

const ACTIONS = {
  home, back,
  go: el => { const to=el.dataset.to; go(to, el.dataset.k?{k:el.dataset.k}:{}); },
  mok: () => modalCb && modalCb(),
  mclose: closeModal,
  who: () => codeModal('החלפת קבוצה – קוד מורה', v => v===CONFIG.TEACHER_PIN, () => { localStorage.removeItem(SESSION_KEY); session=null; S=null; stack=[]; go('join',{},false); }, 'קוד מורה'),

  join: async el => {
    const c = $('#classcode').value.trim(); const g = +el.dataset.g;
    if(!/^\d{3,6}$/.test(c)){ $('#joinerr').textContent='הקלידו את קוד הכיתה שהמורה נתן'; $('#classcode').classList.add('shake'); setTimeout(()=>$('#classcode').classList.remove('shake'),400); return; }
    session = {c, g}; localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    S = Object.assign(fresh(), (await Sync.load(c, g)) || {}); save();
    stack=[]; go('dash',{},false);
  },

  station: el => { const k=el.dataset.k, s=STATIONS[k];
    if(stationsOf().includes(k)) return confirmModal(`${s.full} כבר ברשותכם. רוצים להחזיר אותה למורה?`, '↩ החזרה', () => refund('station', k));
    if(s.exp && !(S.exp||{})[s.exp]) return go('exp', {k:s.exp, i:0, next:'payStation:'+k});
    go('payStation', {k});
  },
  buyStation: el => { const k=el.dataset.k, s=STATIONS[k]; const after=[...stationsOf(), k];
    codeModal(`שלמו למורה ${s.price} ש"ח<br>וקבלו ממנו קוד קנייה`, v => v===G.stationCode(after), () => {
      if(after.includes('coal') && after.length>1 || after.reduce((a,x)=>a+STATIONS[x].damage,0) >= CONFIG.MAX_DAMAGE){ go('warning'); return; }
      S.stations = after; addLedger(-s.price, s.full);
      if(!afterChange()) home();
    });
  },

  consumer: el => { const k=el.dataset.k, c=CONSUMERS[k];
    if(consOf()[k]!=null) return confirmModal(`${c.options[consOf()[k]].label} כבר ברשותכם. רוצים להחזיר אותו למורה?`, '↩ החזרה', () => refund('cons', k));
    go('consumer', {k});
  },
  buyCons: el => { const k=el.dataset.k, i=+el.dataset.i, o=CONSUMERS[k].options[i];
    confirmModal(`שילמתם למורה ${o.price} ש"ח וקיבלתם את המוצר "${o.label}"?`, 'כן, קיבלנו', () => {
      consOf()[k]=i; addLedger(-o.price, o.label); if(!afterChange()) go('thanks',{k});
    });
  },
  consCodeEnter: el => { const k=el.dataset.k;
    codeModal('שלמו למורה וקבלו ממנו<br>את קוד הרכישה', v => v===CODES[k], () => go('consChoose',{k}));
  },
  pickCons: el => { const k=el.dataset.k, i=+el.dataset.i, o=CONSUMERS[k].options[i];
    consOf()[k]=i; addLedger(-o.price, o.label); if(!afterChange()) go('thanks',{k});
  },

  exp: el => {
    const k=el.dataset.k; const next=el.dataset.next;
    if((S.exp||{})[k]) { const [to,kk]=next.split(':'); return go(to,{k:kk}); }
    go('exp', {k, i:0, next});
  },
  expStep: el => { cur.p.i = Math.max(0, (cur.p.i||0) + (+el.dataset.d)); render(); },
  expSend: () => { const v=$('#ans').value.trim(); if(!v){ $('#ans').classList.add('shake'); setTimeout(()=>$('#ans').classList.remove('shake'),400); return; }
    S.exp = S.exp||{}; S.answers = S.answers||{};
    S.exp[cur.p.k]=true; S.answers[cur.p.k]={text:v, at:Date.now()}; save();
    go('expDone', {next:cur.p.next});
  },

  refundStation: el => refund('station', el.dataset.k),
  refundCons: el => refund('cons', el.dataset.k),

  fbSend: () => { const f={}; let missing=false;
    FEEDBACK.forEach(q=>{ if(q.type==='radio'){ const r=document.querySelector(`input[name="${q.id}"]:checked`); f[q.id]=r?q.o[+r.value]:''; }
      else f[q.id]=$('#fb_'+q.id).value.trim(); if(q.req && !f[q.id]) missing=true; });
    if(missing){ $('#fberr').textContent='יש למלא את כל השאלות המסומנות בכוכבית (*)'; return; }
    f.at=Date.now(); S.feedback=f; save(); go('fbDone');
  }
};

function refund(kind, k){
  const label = kind==='station' ? STATIONS[k].full : CONSUMERS[k].options[consOf()[k]].label;
  const price = kind==='station' ? STATIONS[k].price : CONSUMERS[k].options[consOf()[k]].price;
  codeModal(`החזירו את ${label} למורה,<br>קבלו ${price} ש"ח וקוד החזרה`, v => v===CODES.refund, () => {
    if(kind==='station') S.stations = stationsOf().filter(x=>x!==k); else delete consOf()[k];
    addLedger(price, 'החזרה: '+label); save(); go('calc', {}, cur.name!=='calc');
  });
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if(!el) return;
  let a = el.dataset.a;
  if(a.startsWith('go:')){ go(a.slice(3)); return; }
  ACTIONS[a] && ACTIONS[a](el);
});
document.addEventListener('keydown', e => { if(e.key==='Enter' && $('#modal').classList.contains('show') && e.target.id==='mcode') modalCb && modalCb(); });

/* ---------- teacher reset check ---------- */
async function checkReset(){
  if(!Sync.online || !session || !S) return;
  try{
    const r = await fetch(`${CONFIG.FIREBASE_DB_URL.replace(/\/+$/,'')}/classes/${session.c}/reset.json`);
    const reset = (await r.json()) || {};
    const at = Math.max(reset.all||0, reset['g'+session.g]||0);
    if(at > (S.created||0)){ S = fresh(); save(); stack=[]; go('dash',{},false); }
  }catch(e){}
}
setInterval(checkReset, 20000);

/* ---------- boot ---------- */
(async () => {
  try{ session = JSON.parse(localStorage.getItem(SESSION_KEY)); }catch(e){}
  const urlClass = new URLSearchParams(location.search).get('class');
  if(session && (!urlClass || urlClass===session.c)){
    S = Object.assign(fresh(), (await Sync.load(session.c, session.g)) || {});
    cur = {name:'dash', p:{}};
  } else { session = null; cur = {name:'intro', p:{}}; }
  render();
})();
