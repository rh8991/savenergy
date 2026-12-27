/* =====================================================================
   Sync: group tablets → Firebase Realtime Database (REST, no SDK) → teacher page.
   Without FIREBASE_DB_URL it falls back to localStorage (same device only).
   Data layout: /classes/<classCode>/groups/g<N> = group state
   ===================================================================== */
const Sync = (() => {
  const DB = (CONFIG.FIREBASE_DB_URL || '').replace(/\/+$/,'');
  const online = !!DB;
  const lsKey = (c,g) => `sv-${c}-g${g}`;
  const url = p => `${DB}/${p}.json`;
  let pending = null, timer = null, status = 'ok', onStatus = () => {};

  const setStatus = s => { status = s; onStatus(s); };

  async function flush(){
    if(!pending) return;
    const {c,g,data} = pending;
    try{
      const r = await fetch(url(`classes/${c}/groups/g${g}`), {method:'PUT', body:JSON.stringify(data)});
      if(!r.ok) throw new Error(r.status);
      if(pending && pending.data === data) pending = null;
      setStatus('ok');
    }catch(e){
      setStatus('offline');
      clearTimeout(timer); timer = setTimeout(flush, 4000);
    }
  }

  return {
    online,
    get status(){ return status; },
    onStatus(fn){ onStatus = fn; },

    /* group side */
    save(c, g, data){
      data.updated = Date.now();
      try{ localStorage.setItem(lsKey(c,g), JSON.stringify(data)); }catch(e){}
      if(!online) return;
      pending = {c,g,data}; setStatus('saving');
      clearTimeout(timer); timer = setTimeout(flush, 300);
    },
    async load(c, g){
      let local = null;
      try{ local = JSON.parse(localStorage.getItem(lsKey(c,g))); }catch(e){}
      if(!online) return local;
      try{
        const [r, rr] = await Promise.all([fetch(url(`classes/${c}/groups/g${g}`)), fetch(url(`classes/${c}/reset`))]);
        const remote = r.ok ? await r.json() : null;
        const reset = (rr.ok ? await rr.json() : null) || {};
        const resetAt = Math.max(reset.all||0, reset['g'+g]||0);
        if(local && (local.updated||0) < resetAt) local = null;   // the teacher reset this group / class
        if(remote && (!local || (remote.updated||0) >= (local.updated||0))) return remote;
      }catch(e){}
      return local;
    },

    /* teacher side: calls cb(groupsObject) on every change */
    watch(c, cb){
      let groups = {};
      if(!online){
        const read = () => {
          groups = {};
          for(let i=0;i<localStorage.length;i++){
            const k = localStorage.key(i), m = k.match(new RegExp(`^sv-${c}-g(\\d+)$`));
            if(m){ try{ groups['g'+m[1]] = JSON.parse(localStorage.getItem(k)); }catch(e){} }
          }
          cb(groups);
        };
        read();
        addEventListener('storage', read);
        const iv = setInterval(read, 2000);
        return () => { removeEventListener('storage', read); clearInterval(iv); };
      }
      const es = new EventSource(url(`classes/${c}/groups`));
      const apply = (ev, patch) => {
        const {path, data} = JSON.parse(ev.data);
        const parts = path.split('/').filter(Boolean);
        if(!parts.length){ groups = patch ? Object.assign(groups, data) : (data || {}); }
        else {
          let o = groups;
          for(let i=0;i<parts.length-1;i++){ o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
          const last = parts[parts.length-1];
          if(patch) o[last] = Object.assign(o[last]||{}, data);
          else if(data === null) delete o[last]; else o[last] = data;
        }
        setStatus('ok'); cb(groups);
      };
      es.addEventListener('put', e => apply(e, false));
      es.addEventListener('patch', e => apply(e, true));
      es.onerror = () => setStatus('offline');
      return () => es.close();
    },
    async resetGroup(c, g){
      try{ localStorage.removeItem(lsKey(c,g)); }catch(e){}
      if(online){
        await fetch(url(`classes/${c}/groups/g${g}`), {method:'DELETE'});
        await fetch(url(`classes/${c}/reset/g${g}`), {method:'PUT', body:JSON.stringify(Date.now())});
      }
    },
    async resetClass(c){
      for(let i=localStorage.length-1;i>=0;i--){ const k=localStorage.key(i); if(k.startsWith(`sv-${c}-`)) localStorage.removeItem(k); }
      if(online){
        await fetch(url(`classes/${c}`), {method:'DELETE'});
        await fetch(url(`classes/${c}/reset/all`), {method:'PUT', body:JSON.stringify(Date.now())});
      }
    }
  };
})();
