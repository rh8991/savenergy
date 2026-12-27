/* =====================================================================
   The approval card: used on the guide's page and, as a backup, on the group tablet
   ===================================================================== */
const GuideCard = (() => {
  const drafts = {};                                   // unsent notes, by request id
  const html = (g, s, busy) => {
    const r = s.req, it = itemOf(r.item, r.option), ret = r.kind==='return', gd = ret ? RETURN_GUIDE : GUIDE[r.item];
    const reads = !ret && it.exp ? G.readings(s, it.exp) : [];
    const text = ret ? '' : it.exp ? ((s.answers||{})[it.exp]||{}).text : (s.reasons||{})[r.item];
    const E = it.exp && EXPERIMENTS[it.exp];
    return `<article class="gc ${busy?'busy':''}" data-req="${esc(r.id)}">
      <header><img src="${it.img}" alt=""><div><b>קבוצה ${g}</b><span>${ret?'החזרה: ':''}${it.name}${it.rate?` <i class="rate ${it.rate}">${it.rate}</i>`:''}</span></div>
        <div class="money ${ret?'out':''}"><small>${ret?'להחזיר לקבוצה':'לגבות'}</small><b>${it.price.toLocaleString()} ₪</b></div></header>
      ${reads.length?`<dl>${reads.map(x=>`<div class="${x.warn?'warn':''}"><dt>${x.label}</dt><dd>${esc(x.value)}</dd>${x.warn?`<p>⚠ ${x.warn}</p>`:''}</div>`).join('')}</dl>`:''}
      ${text?`<blockquote>${E&&!ret?`<small>${E.question}</small>`:'<small>למה בחרנו בזה</small>'}${esc(text)}</blockquote>`:''}
      <section><h4>מה לשאול</h4><ul>${gd.q.map(q=>`<li>${q}</li>`).join('')}</ul><p class="hint"><b>כיוון לתשובה:</b> ${gd.hint}</p>
        ${E&&E.teacherNote&&!ret?`<details><summary>הערה למדריך על הניסוי</summary><p>${E.teacherNote}</p></details>`:''}</section>
      <div class="chips">${REJECT_NOTES.slice(reads.length && !E.teacherDemo ? 0 : 1).map(n=>`<button data-note="${esc(n)}">${n}</button>`).join('')}</div>
      <input class="gnote" data-id="${esc(r.id)}" maxlength="120" placeholder="הערה לקבוצה (לתיקון)" value="${esc(drafts[r.id]||'')}">
      <footer><button class="btn green" data-dec="1" ${busy?'disabled':''}>${ret?'קיבלתי, החזרתי כסף':'קיבלתי כסף, מאשרים'}</button><button class="btn ghost" data-dec="0" ${busy?'disabled':''}>חזרה לתיקון</button></footer>
    </article>`; };
  /* one listener per page: onDecide(requestId, ok, note) */
  const bind = onDecide => {
    document.addEventListener('input', e => { if(e.target.classList.contains('gnote')) drafts[e.target.dataset.id] = e.target.value; });
    document.addEventListener('click', e => {
      const card = e.target.closest('.gc'); if(!card) return;
      const id = card.dataset.req, n = e.target.closest('[data-note]'), d = e.target.closest('[data-dec]');
      if(n){ const i = card.querySelector('.gnote'); i.value = drafts[id] = n.dataset.note; }
      if(d && !d.disabled) onDecide(id, d.dataset.dec==='1', (drafts[id]||'').trim());
    });
  };
  return {html, bind};
})();
