/* =====================================================================
   Savenergy – teacher page: live progress of every group in the class
   ===================================================================== */
const $ = s => document.querySelector(s);
const TKEY = 'sv-teacher';
let T = {}; try{ T = JSON.parse(localStorage.getItem(TKEY)) || {}; }catch(e){}
const saveT = () => { try{ localStorage.setItem(TKEY, JSON.stringify(T)); }catch(e){} };
let groups = {}, tab = 'progress', unwatch = null;

const newCode = () => String(Math.floor(1000 + Math.random()*9000));
const ago = t => { if(!t) return ''; const m = Math.round((Date.now()-t)/60000); return m<1 ? 'עכשיו' : `לפני ${m} דק'`; };
const dots = (n,total=5) => `<span class="dots">${Array.from({length:total},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`;
const list = () => Object.entries(groups).filter(([,s])=>s).map(([k,s])=>({g:+k.slice(1), s})).sort((a,b)=>a.g-b.g);

function login(){
  $('#t').innerHTML = `<div class="intro" style="min-height:90vh;display:flex;align-items:center;justify-content:center"><div class="card" style="padding:30px;text-align:center;max-width:460px">
    <div class="logo-text" style="font-size:3em">savenergy</div><h2>דף מורה</h2>
    <input id="pin" class="codein" type="password" inputmode="numeric" placeholder="קוד מורה" style="letter-spacing:.1em">
    <div class="row"><button class="btn green" id="go">כניסה</button></div><p id="err" class="bad"></p></div></div>`;
  const go = () => { if($('#pin').value === CONFIG.TEACHER_PIN){ sessionStorage.setItem('sv-t-ok','1'); start(); } else { $('#err').textContent='קוד שגוי'; } };
  $('#go').onclick = go; $('#pin').onkeydown = e => { if(e.key==='Enter') go(); }; $('#pin').focus();
}

function start(){
  if(!T.code){ T.code = newCode(); saveT(); }
  if(unwatch) unwatch();
  unwatch = Sync.watch(T.code, g => { groups = g || {}; render(); });
  Sync.onStatus(() => { const d=$('#syncdot'); if(d) d.className='dot-sync '+Sync.status; });
  render();
}

function render(){
  const link = `${location.href.replace(/teacher\.html.*$/,'')}index.html?class=${T.code}`;
  const L = list();
  $('#t').innerHTML = `
    <div class="top"><span class="logo">savenergy – דף מורה</span>
      <span class="classbox">קוד כיתה: <b>${T.code}</b><span id="syncdot" class="dot-sync ${Sync.status}" title="סנכרון"></span></span>
      <span class="classbox" style="font-weight:600;font-size:.85em">קישור לטאבלטים: <a href="${esc(link)}" target="_blank">${esc(link)}</a></span>
      ${Sync.online?'':'<span class="classbox bad">מצב מקומי – Firebase לא הוגדר (רואים רק לשוניות במחשב הזה)</span>'}
    </div>
    <div class="tabsrow">${[['progress','📊 התקדמות הקבוצות'],['rank','🏆 דירוג'],['answers','✉ תשובות הניסויים'],['feedback','📝 משובים'],['codes','🔑 קודי קנייה'],['settings','⚙ ניהול הכיתה']]
      .map(([k,l])=>`<button class="btn ${k===tab?'':'ghost'}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div id="body">${VIEWS[tab](L)}</div>`;
}

const consChips = s => CONS_ORDER.map(k=>{ const i=(s.cons||{})[k]; if(i==null) return `<span class="chip miss">${CONSUMERS[k].name}</span>`;
  const o=CONSUMERS[k].options[i]; return `<span class="chip">${CONSUMERS[k].name} ${o.amps}A ${o.rate?`<span class="rate ${o.rate}">${o.rate}</span>`:''}</span>`; }).join('');

const VIEWS = {
  progress: L => !L.length ? `<div class="card panel">עדיין אין קבוצות מחוברות. בטאבלטים: פתחו את הקישור, הקלידו את קוד הכיתה <b>${T.code}</b> ולחצו על מספר הקבוצה.</div>` :
    `<div class="grid">${L.map(({g,s})=>{ const sup=G.supply(s), dem=G.demand(s), dmg=G.damage(s), done=G.done(s);
      return `<div class="card gcard"><h3>קבוצה ${g} ${done?'<span class="ok">✅ הבית פועל</span>':''}<span class="st muted">${ago(s.updated)}</span></h3>
        <img class="h" src="${G.house(s)}" alt="">
        <div class="kv"><span>זרם זמין / נדרש</span><span class="${dem>sup?'bad':'ok'}">${sup} / ${dem} אמפר</span></div>
        <div class="kv"><span>אחוז ביצוע – אנרגיה</span><span>${G.percent(s)}%</span></div>
        <div class="kv"><span>רמת נזק סביבתי</span>${dots(dmg)}</div>
        <div class="kv"><span>תחנות</span><span>${(s.stations||[]).map(k=>STATIONS[k].name).join(' + ')||'—'}</span></div>
        <div class="chips">${consChips(s)}</div>
        <div class="kv"><span>כסף שאמור להישאר בשקית</span><b>${G.cash(s)} ₪</b></div>
        <div class="kv muted"><span>ניסויים: ${Object.keys(s.answers||{}).length}/5</span><span>משוב: ${s.feedback?'✓':'—'}</span></div>
      </div>`; }).join('')}</div>`,

  rank: L => { const R=[...L].sort((a,b)=>(G.done(b.s)-G.done(a.s))||(G.cash(b.s)-G.cash(a.s))||(G.damage(a.s)-G.damage(b.s)));
    return `<table class="t"><tr><th>מקום</th><th>קבוצה</th><th>כל הצרכנים פועלים?</th><th>כסף שנשאר</th><th>נזק סביבתי</th><th>זרם זמין / נדרש</th><th>מוצרים בדירוג A</th></tr>
      ${R.map(({g,s},i)=>`<tr><td>${i+1}</td><td>קבוצה ${g}</td><td>${G.done(s)?'<span class="ok">✅</span>':'—'}</td><td>${G.cash(s)} ₪</td><td>${G.damage(s)}</td><td>${G.supply(s)} / ${G.demand(s)}</td><td>${Object.entries(s.cons||{}).filter(([k,i])=>CONSUMERS[k].options[i].rate==='A').length}</td></tr>`).join('')}</table>
      <p class="white">הדירוג: קודם קבוצות שהפעילו את כל הצרכנים, אחר כך לפי הכסף שנשאר, ובשוויון – לפי נזק סביבתי נמוך יותר. ודאו מול השטרות בשקית של כל קבוצה.</p>`; },

  answers: L => Object.keys(EXPERIMENTS).map(k=>`<div class="card panel" style="margin-bottom:12px"><h3 style="margin-top:0">${EXPERIMENTS[k].title}</h3><p class="muted">${EXPERIMENTS[k].question}</p>
      <table class="t"><tr><th style="width:110px">קבוצה</th><th>תשובה</th><th style="width:110px">מתי</th></tr>
      ${L.filter(({s})=>(s.answers||{})[k]).map(({g,s})=>`<tr><td>קבוצה ${g}</td><td class="l">${esc(s.answers[k].text)}</td><td>${ago(s.answers[k].at)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">עדיין אין תשובות</td></tr>'}</table>
      ${EXPERIMENTS[k].teacherNote?`<p class="note">🧑‍🏫 ${EXPERIMENTS[k].teacherNote}</p>`:''}</div>`).join(''),

  feedback: L => FEEDBACK.map(q=>`<div class="card panel" style="margin-bottom:12px"><h3 style="margin-top:0">${q.q}</h3>
      <table class="t">${L.filter(({s})=>s.feedback && s.feedback[q.id]).map(({g,s})=>`<tr><td style="width:110px">קבוצה ${g}</td><td class="l">${esc(s.feedback[q.id])}</td></tr>`).join('') || '<tr><td class="muted">עדיין אין משובים</td></tr>'}</table></div>`).join(''),

  codes: () => `<div class="card panel">
      <h3 style="margin-top:0">תחנות כוח – לפני מתן הקוד בדקו אילו תחנות יהיו לקבוצה <u>אחרי</u> הקנייה</h3>
      <p class="muted">לדוגמה: קבוצה שיש לה רוח ורוצה לקנות סולארית מקבלת את הקוד של "סולארי + רוח". מסך התשלום בטאבלט מציג את התחנות שכבר ברשות הקבוצה.</p>
      <table class="t"><tr><th>התחנות שיהיו לקבוצה</th><th>קוד</th></tr>
      ${Object.entries(CODES.stations).map(([c,v])=>`<tr><td>${c.split('+').map(x=>STATIONS[x].name).join(' + ')}</td><td><b>${v}</b></td></tr>`).join('')}
      <tr><td>פחם + כל תחנה נוספת (הטאבלט יציג "אזהרת נזק סביבתי חמור" – החזירו לקבוצה את הכסף)</td><td><b>${CODES.coalCombo}</b></td></tr></table>
      <h3>צרכנים</h3><table class="t"><tr><th>ניסוי מייבש השיער – קוד המשך</th><th>ניסוי התאורה – קוד המשך</th><th>קוד החזרה (תחנה או מוצר)</th></tr>
      <tr><td><b>${CODES.hairdryer}</b></td><td><b>${CODES.lighting}</b></td><td><b>${CODES.refund}</b></td></tr></table>
      <p class="muted">מקרר, מזגן ומטען: כמו במשחק המקורי – הקבוצה משלמת, מקבלת את המוצר ולוחצת "רכשנו".</p>
      <div class="row"><button class="btn" data-act="print">🖨 הדפסת פתקי קודים לגזירה (6 עותקים)</button></div></div>`,

  settings: L => `<div class="card panel">
      <h3 style="margin-top:0">קוד הכיתה הנוכחי: ${T.code}</h3>
      <p>לכל כיתה או שיעור – צרו קוד חדש. הקבוצות מקלידות אותו בטאבלט (או פותחות את הקישור עם הקוד).</p>
      <div class="row" style="justify-content:flex-start"><button class="btn" data-act="newclass">➕ כיתה חדשה (קוד חדש)</button>
        <input id="setcode" class="codein" style="font-size:1.2em" inputmode="numeric" placeholder="קוד קיים"><button class="btn ghost" data-act="setclass">מעבר לכיתה קיימת</button></div>
      <h3>איפוס קבוצה</h3><div class="row" style="justify-content:flex-start">${L.map(({g})=>`<button class="btn ghost" data-act="resetg" data-g="${g}">איפוס קבוצה ${g}</button>`).join('') || '<span class="muted">אין קבוצות</span>'}</div>
      <h3>איפוס כל הכיתה</h3><div class="row" style="justify-content:flex-start"><button class="btn red" data-act="resetall">🗑 מחיקת כל נתוני הכיתה ${T.code}</button></div>
      <p class="muted">טאבלט של קבוצה שאופסה יתחיל מחדש תוך כ־20 שניות (או ברענון הדף).</p></div>`
};

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]'); if(t){ tab = t.dataset.tab; render(); return; }
  const a = e.target.closest('[data-act]'); if(!a) return;
  const act = a.dataset.act;
  if(act==='print') printCodes();
  if(act==='newclass'){ if(confirm('ליצור קוד כיתה חדש? הכיתה הנוכחית תישמר ותוכלו לחזור אליה עם הקוד שלה.')){ T.code=newCode(); saveT(); start(); } }
  if(act==='setclass'){ const v=$('#setcode').value.trim(); if(/^\d{3,6}$/.test(v)){ T.code=v; saveT(); start(); } }
  if(act==='resetg'){ const g=a.dataset.g; if(confirm(`לאפס את קבוצה ${g}? כל ההתקדמות שלה תימחק.`)){ await Sync.resetGroup(T.code, g); delete groups['g'+g]; render(); } }
  if(act==='resetall'){ if(confirm(`למחוק את כל הנתונים של כיתה ${T.code}? אי אפשר לבטל.`)){ await Sync.resetClass(T.code); groups={}; render(); } }
});

function printCodes(){
  const slips=[...Object.entries(CODES.stations).map(([c,v])=>[c.split('+').map(x=>STATIONS[x].name).join(' + '),v]),
    ['פחם + תחנה נוספת',CODES.coalCombo],['מייבש שיער',CODES.hairdryer],['תאורה',CODES.lighting],['החזרה',CODES.refund]];
  $('#print').innerHTML=`<h2>savenergy – פתקי קודי קנייה</h2><div class="slips">${slips.flatMap(([n,v])=>Array(6).fill(`<div class="slip">${n}<b>${v}</b>קוד קנייה</div>`)).join('')}</div>`;
  window.print();
}

setInterval(() => { if(tab==='progress' && sessionStorage.getItem('sv-t-ok')) render(); }, 30000); // refresh "x min ago"
if(sessionStorage.getItem('sv-t-ok')) start(); else login();
