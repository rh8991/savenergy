/* =====================================================================
   Sync over Firebase Realtime Database (REST, no SDK).
   Without FIREBASE_DB_URL it falls back to localStorage (same device only).

   /classes/<code>/groups/g<N>            written by the group tablet only
   /classes/<code>/claims/g<N>            {id: tablet, at} – the one tablet that plays this group now
   /classes/<code>/guide/control          written by the guide: {phase, open, guideCode}
   /classes/<code>/guide/decisions/g<N>   written by the guide: {id, ok, note, at}
   /classes/<code>/guide/reset            written by the guide: {all|g<N>: timestamp}
   ===================================================================== */
const Sync = (() => {
  const DB = (CONFIG.FIREBASE_DB_URL || '').replace(/\/+$/,'');
  const online = !!DB;
  const lsKey = (c,g) => `sv-${c}-g${g}`, guideKey = c => `sv-${c}-guide`;
  const url = p => `${DB}/${p}.json`;
  const readLS = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
  const writeLS = (k,v) => { try{ v==null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  /* a random name for this tablet, so that two tablets never write the same group */
  const device = readLS('sv-device') || Date.now().toString(36) + Math.random().toString(36).slice(2,8); writeLS('sv-device', device);
  const claimsKey = c => `sv-${c}-claims`;
  let pending = null, timer = null, status = 'ok', onStatus = () => {};
  const setStatus = s => { status = s; onStatus(s); };
  const timed = (u, o={}) => fetch(u, Object.assign({signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined}, o));

  function setAt(root, path, v, merge){
    const parts = path.split('/').filter(Boolean);
    if(!parts.length) return merge ? Object.assign(root||{}, v) : (v || {});
    root = root || {}; let o = root;
    for(const p of parts.slice(0,-1)){ if(typeof o[p]!=='object' || !o[p]) o[p] = {}; o = o[p]; }
    const last = parts[parts.length-1];
    if(merge) o[last] = Object.assign(o[last]||{}, v); else if(v==null) delete o[last]; else o[last] = v;
    return root;
  }

  async function flush(){
    if(!pending) return;
    const {c,g,data} = pending;
    try{
      const q = await timed(url(`classes/${c}/claims/g${g}`)); if(!q.ok) throw new Error(q.status);
      const owner = await q.json();
      if(!pending || pending.data !== data) return;    // left the group, or a newer save is already scheduled
      if(owner && owner.id !== device){ pending = null; return; }   // another tablet took over; watchClaim tells the app
      const r = await timed(url(`classes/${c}/groups/g${g}`), {method:'PUT', body:data});
      if(!r.ok) throw new Error(r.status);
      if(pending && pending.data === data) pending = null;
      setStatus('ok');
    }catch(e){ setStatus('offline'); clearTimeout(timer); timer = setTimeout(flush, 4000); }
  }

  /* live subtree: cb(value) at the start and on every change. Falls back to polling while the stream is down */
  function live(path, cb){
    let val = {}, es = null, dead = false, open = false;
    const connect = () => {
      if(dead) return;
      es = new EventSource(url(path));
      const on = merge => e => { const {path:p, data} = JSON.parse(e.data); open = true; val = setAt(JSON.parse(JSON.stringify(val||{})), p, data, merge); /* a new object each time, so callers can compare with the previous one */ setStatus(pending?'saving':'ok'); cb(val); };
      es.addEventListener('put', on(false)); es.addEventListener('patch', on(true));
      es.onerror = () => { open = false; setStatus('offline'); if(es.readyState===2) setTimeout(connect, 4000); };
    };
    connect();
    const iv = setInterval(async () => { if(open) return;
      try{ const r = await timed(url(path)); if(r.ok && !dead && !open){ val = (await r.json()) || {}; if(!pending) setStatus('ok'); cb(val); } }catch(e){} }, 6000);
    return () => { dead = true; clearInterval(iv); es && es.close(); };
  }
  function liveLocal(read, cb){
    let last = null; const tick = () => { const v = read(), j = JSON.stringify(v); if(j!==last){ last = j; cb(v); } };
    tick(); addEventListener('storage', tick); const iv = setInterval(tick, 700);
    return () => { removeEventListener('storage', tick); clearInterval(iv); };
  }

  async function put(c, sub, v){                       // guide side; throws when the write did not reach the server
    if(!online){ writeLS(guideKey(c), setAt(readLS(guideKey(c)), sub, v)); return; }
    const r = await timed(url(`classes/${c}/guide/${sub}`), {method:'PUT', body:JSON.stringify(v==null?null:v)});
    if(!r.ok) throw new Error(r.status);
  }

  return {
    online,
    get status(){ return status; },
    onStatus(fn){ onStatus = fn; },

    /* ----- entering: which class, which group ----- */
    /* 'ok' | 'none' | 'offline'. A class exists once the guide's page opened it (that writes guideCode) */
    async checkClass(c){
      if(!online) return ((readLS(guideKey(c))||{}).control||{}).guideCode ? 'ok' : 'none';
      try{ const r = await timed(url(`classes/${c}/guide/control/guideCode`)); if(!r.ok) throw new Error(r.status); return (await r.json()) ? 'ok' : 'none'; }
      catch(e){ return 'offline'; }
    },
    mine: claim => !!claim && claim.id === device,
    watchClaims(c, cb){ return online ? live(`classes/${c}/claims`, v => cb(v||{})) : liveLocal(() => readLS(claimsKey(c)) || {}, cb); },
    async getClaim(c, g){                              // throws when offline
      if(!online) return (readLS(claimsKey(c))||{})['g'+g] || null;
      const r = await timed(url(`classes/${c}/claims/g${g}`)); if(!r.ok) throw new Error(r.status); return r.json();
    },
    async claim(c, g, on=true){                        // take the group, or free it; throws when offline
      const v = on ? {id:device, at:Date.now()} : null;
      if(!online){ writeLS(claimsKey(c), setAt(readLS(claimsKey(c)), 'g'+g, v)); return; }
      const r = await timed(url(`classes/${c}/claims/g${g}`), {method:'PUT', body:JSON.stringify(v)}); if(!r.ok) throw new Error(r.status);
    },
    /* this tablet lost the group: forget its copy, so an old state never returns */
    drop(c, g){ clearTimeout(timer); pending = null; writeLS(lsKey(c,g), null); },

    /* ----- group side ----- */
    save(c, g, data){
      data.updated = Date.now(); writeLS(lsKey(c,g), data);
      if(!online) return;
      pending = {c, g, data:JSON.stringify(data)}; setStatus('saving');
      clearTimeout(timer); timer = setTimeout(flush, 300);
    },
    async load(c, g){                                  // → {state|null, guide}
      let state = readLS(lsKey(c,g)), guide = readLS(guideKey(c)) || {};
      if(online) try{
        const [r, rg] = await Promise.all([timed(url(`classes/${c}/groups/g${g}`)), timed(url(`classes/${c}/guide`))]);
        if(rg.ok){ guide = (await rg.json()) || {}; writeLS(guideKey(c), guide); }
        const remote = r.ok ? await r.json() : null;
        if(remote && (!state || (remote.updated||0) >= (state.updated||0))) state = remote;
      }catch(e){ setStatus('offline'); }
      if(state && Sync.resetAt(guide, g) > (state.resetSeen||0)) state = null;
      return {state, guide};
    },
    resetAt: (guide, g) => { const r = (guide||{}).reset || {}; return Math.max(r.all||0, r['g'+g]||0); },

    /* ----- both sides ----- */
    watchGuide(c, cb){
      return online ? live(`classes/${c}/guide`, v => { writeLS(guideKey(c), v); cb(v); }) : liveLocal(() => readLS(guideKey(c)) || {}, cb);
    },

    /* ----- guide side ----- */
    watchGroups(c, cb){
      return online ? live(`classes/${c}/groups`, cb) : liveLocal(() => {
        const out = {};
        for(let i=0;i<localStorage.length;i++){ const m = localStorage.key(i).match(new RegExp(`^sv-${c}-(g\\d+)$`)); if(m) out[m[1]] = readLS(m[0]); }
        return out; }, cb);
    },
    decide: (c, g, d) => put(c, `decisions/g${g}`, Object.assign({at:Date.now()}, d)),
    control: (c, sub, v) => put(c, `control/${sub}`, v),
    /* delete first, then the mark: the tablet answers the mark with a fresh state */
    async resetGroup(c, g){
      if(online) await timed(url(`classes/${c}/groups/g${g}`), {method:'DELETE'});
      writeLS(lsKey(c,g), null);
      await Sync.claim(c, g, false);                   // a tablet that is still open takes it again by itself
      await put(c, `decisions/g${g}`, null); await put(c, `control/open/g${g}`, null);
      await put(c, `reset/g${g}`, Date.now());
    },
    async resetClass(c){
      if(online) await timed(url(`classes/${c}/groups`), {method:'DELETE'});
      for(let i=1;i<=16;i++) writeLS(lsKey(c,i), null);
      if(online) await timed(url(`classes/${c}/claims`), {method:'DELETE'}); else writeLS(claimsKey(c), null);
      await put(c, 'decisions', null); await put(c, 'control/open', null); await put(c, 'control/phase', 'play'); await put(c, 'control/demo', null);
      await put(c, 'reset/all', Date.now());
    }
  };
})();
