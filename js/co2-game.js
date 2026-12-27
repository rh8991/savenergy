/* =====================================================================
   Mini-game that sums up the guide's natural-gas demo:
   guess which candles go out first → watch the CO2 rise → tell which jar is the coal station.
   Answers are kept in S.meas.gas: guess, coal (first answer), ok (finished)
   ===================================================================== */
const Co2Game = (() => {
  const JARS = {'75 גרם':{cubes:1, sec:7}, '150 גרם':{cubes:2, sec:3.5}}, RIGHT = '150 גרם';
  const CANDLES = [{x:45, y:178}, {x:100, y:132}, {x:155, y:86}];   // low, middle, high step
  let phase = null, timer = null, tried = false;                    // phase: guess | run | who | done
  const stage = m => m.ok ? 'done' : phase==='run' ? 'run' : m.guess==null ? 'guess' : 'who';

  const jar = (name, ph, m) => { const j = JARS[name], mode = ph==='run' ? 'run' : ph==='guess' ? '' : 'end';
    const tag = ph==='done' ? (name===RIGHT ? 'תחנת פחם' : 'תחנת גז טבעי') : ph==='who' ? (name===RIGHT ? 'כבו ראשונים' : 'כבו אחרונים') : ph==='run' && m.guess===name ? 'הניחוש שלכם' : '';
    return `<button class="jar ${mode} ${ph==='done'?(name===RIGHT?'coal':'gas'):''}" style="--t:${j.sec}s" data-a="co2" data-v="${name}" ${ph==='run'||ph==='done'?'disabled':''}>
      <svg viewBox="0 0 200 230" aria-hidden="true"><path class="steps" d="M20 218V200H72V154H127V108H180V218Z"/>
        ${CANDLES.map((c,i)=>`<rect class="wax" x="${c.x-7}" y="${c.y-4}" width="14" height="26"/><path class="flame" style="--d:${(j.sec*[.22,.5,.78][i]).toFixed(2)}s" d="M${c.x} ${c.y-32}q12 16 0 27q-12 -11 0 -27"/>`).join('')}
        <rect class="co2" x="20" y="22" width="160" height="196"/>
        ${Array.from({length:j.cubes},(_,i)=>`<rect class="ice" x="${132+i*24-(j.cubes-1)*12}" y="196" width="20" height="20" rx="3"/>`).join('')}
        <path class="glass" d="M18 12V220H182V12"/></svg>
      <b>${name} קרח יבש</b><span class="tag">${tag}</span></button>`; };

  const TEXT = {
    guess: () => '<h3>נחשו: באיזה כלי הנרות יכבו קודם?</h3><p>לחצו על הכלי שבחרתם.</p>',
    run: () => '<h3>הגז עולה מלמטה...</h3><p>שימו לב איזה נר כובה ראשון בכל כלי.</p>',
    who: m => `<h3>${m.guess===RIGHT?'ניחשתם נכון!':'הפתעה!'} עם 150 גרם הנרות כבו קודם.</h3><p>${tried?'<b class="bad">עוד ניסיון.</b> תחנת פחם פולטת יותר פחמן דו־חמצני. איפה היה יותר ממנו?':'יש שם פי שניים פחמן דו־חמצני. <b>איזה כלי מייצג את תחנת הפחם?</b> לחצו עליו.'}</p>`,
    done: () => '<h3>✓ נכון!</h3><p>150 גרם מייצגים תחנת פחם, ו־75 גרם מייצגים תחנת גז טבעי. תחנת גז פולטת <b>עד פי שניים פחות</b> פחמן דו־חמצני, אבל היא עדיין פולטת.</p>'
  };
  return {
    html(m){ const ph = stage(m); return `<div class="co2game">${TEXT[ph](m)}<div class="jars">${Object.keys(JARS).map(n=>jar(n, ph, m)).join('')}</div>${ph==='who'||ph==='done'?'<button class="btn ghost" data-a="co2replay">לראות שוב</button>':''}</div>`; },
    /* returns true when an answer was recorded; redraw() repaints the sheet */
    tap(m, v, redraw){ const ph = stage(m);
      if(ph==='guess'){ m.guess = v; tried = false; this.run(redraw); return true; }
      if(ph==='who'){ if(m.coal==null) m.coal = v; if(v===RIGHT) m.ok = true; else tried = true; redraw(); return true; }
      return false; },
    run(redraw){ phase = 'run'; clearTimeout(timer); timer = setTimeout(() => { phase = null; redraw(); }, 7400); redraw(); }
  };
})();
