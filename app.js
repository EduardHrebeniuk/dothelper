// Інтерфейс: навігація, введення героїв, екрани аналізу, історія, кабінет
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = DH.store;
  const DEF = { steam: '', key: '', model: '', autoAI: true, lang: 'uk-UA', voice: 'ai' };
  const cfg = Object.assign({}, DEF, S.get('dh:cfg') || {});
  const saveCfg = () => { S.set('dh:cfg', cfg); askPersist(); };
  const state = { me: null, allies: [null, null, null, null], enemies: [null, null, null, null, null], ctx: null, res: null, ai: null, aiLoading: false, aiError: '', branch: 'classic', src: 'stat', histId: null, page: 0, view: 'match' };
  let C = null;

  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms || 3500);
  }
  const heroImg = h => DH.CDN + h.img;
  const itemImg = i => i.img ? DH.CDN + i.img : '';
  const pct = x => x == null ? '—' : Math.round(x * 100) + '%';
  const face = h => `<span class="face"><img src="${heroImg(h)}" alt="">${esc(h.name)}</span>`;
  const mini = e => `<span class="mini"><img loading="lazy" src="${itemImg(e)}" alt="">${esc(e.name)}</span>`;

  // Просимо браузер не стирати наші дані (ключ, Steam ID, історію)
  let persistAsked = false;
  function askPersist() {
    if (persistAsked || !navigator.storage || !navigator.storage.persist) return;
    persistAsked = true; navigator.storage.persist().catch(() => {});
  }

  // ================= НАВІГАЦІЯ =================
  function showView(v) {
    state.view = v;
    $$('.view').forEach(s => s.hidden = s.dataset.view !== v);
    $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    $('#main').classList.toggle('fill', v === 'analysis');
    $('#main').scrollTop = 0;
    if (v === 'analysis') { $('[data-v="analysis"]').classList.remove('dot'); requestAnimationFrame(() => goPage(state.page, false)); }
    if (v === 'history') renderHistory();
    if (v === 'profile') openProfile();
  }
  $('#nav').onclick = e => { const b = e.target.closest('button'); if (b) showView(b.dataset.v); };
  $('#btnMe').onclick = () => showView('profile');

  // Свайпи між сторінками аналізу
  const pager = $('#pager');
  function markTab(i) { $$('#anaTabs button').forEach((b, k) => b.classList.toggle('on', k === i)); }
  function goPage(i, smooth = true) {
    state.page = i; markTab(i);
    pager.scrollTo({ left: i * pager.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  }
  $('#anaTabs').onclick = e => { const b = e.target.closest('button'); if (b) goPage(+b.dataset.p); };
  pager.addEventListener('scroll', () => {
    if (!pager.clientWidth) return;
    const i = Math.round(pager.scrollLeft / pager.clientWidth);
    if (i !== state.page) { state.page = i; markTab(i); }
  }, { passive: true });
  addEventListener('resize', () => { if (state.view === 'analysis') pager.scrollLeft = state.page * pager.clientWidth; });

  // ================= СЛОТИ =================
  function slotHTML(h) { return h ? `<span>${esc(h.name)}</span>` : ''; }
  function renderSlots() {
    const me = $('.slot[data-side="me"]');
    me.innerHTML = slotHTML(state.me); me.style.backgroundImage = state.me ? `url(${heroImg(state.me)})` : ''; me.classList.toggle('filled', !!state.me);
    for (const side of ['allies', 'enemies']) {
      $('#' + side).innerHTML = state[side].map((h, i) => `<div class="slot ${h ? 'filled' : ''}" data-side="${side}" data-i="${i}" style="${h ? `background-image:url(${heroImg(h)})` : ''}">${slotHTML(h)}</div>`).join('');
    }
    $('#btnBuild').disabled = !(state.me && state.enemies.some(Boolean)) || !C;
    if (!C) return; // поки довідник не завантажився, не затираємо збережений склад
    S.set('dh:lineup', { me: state.me && state.me.id, allies: state.allies.map(h => h && h.id), enemies: state.enemies.map(h => h && h.id), pos: $('#pos').value });
  }
  function setLineup({ me, allies, enemies }) {
    if (me) state.me = me;
    if (allies) { state.allies = [null, null, null, null]; allies.slice(0, 4).forEach((h, i) => state.allies[i] = h); }
    if (enemies) { state.enemies = [null, null, null, null, null]; enemies.slice(0, 5).forEach((h, i) => state.enemies[i] = h); }
    renderSlots();
  }

  // ================= ВИБІР ГЕРОЯ =================
  let pickTarget = null;
  function openPicker(side, i) {
    pickTarget = { side, i }; $('#pickSearch').value = ''; renderPick(''); $('#picker').hidden = false;
    $('#pickGrid').scrollTop = 0;
    setTimeout(() => $('#pickSearch').focus(), 50);
  }
  function renderPick(q) {
    const list = q.trim() ? DH.searchHeroes(q) : C.heroes;
    $('#pickGrid').innerHTML = list.map(h => `<button class="hero" data-id="${h.id}"><img loading="lazy" src="${heroImg(h)}" alt=""><div>${esc(h.name)}</div></button>`).join('')
      || '<div class="empty">Нікого не знайшов. Спробуй інакше: «ам», «pudge», «фантомка»</div>';
  }
  function assign(h) {
    const { side, i } = pickTarget;
    if (h) { if (state.me && state.me.id === h.id) state.me = null; ['allies', 'enemies'].forEach(s => state[s] = state[s].map(x => x && x.id === h.id ? null : x)); }
    if (side === 'me') state.me = h; else state[side][i] = h;
    $('#picker').hidden = true; renderSlots();
  }
  $('#pickSearch').addEventListener('input', e => renderPick(e.target.value));
  $('#pickSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = $('#pickGrid .hero'); if (f) f.click(); } });
  $('#pickGrid').addEventListener('click', e => { const b = e.target.closest('.hero'); if (b) assign(C.heroById[b.dataset.id]); });
  $('#pickRemove').onclick = () => assign(null);
  document.addEventListener('click', e => {
    const s = e.target.closest('.slot[data-side]'); if (s && C && !s.closest('#whoami')) openPicker(s.dataset.side, +s.dataset.i);
    if (e.target.closest('[data-close]')) e.target.closest('.modal').hidden = true;
    // фон закриває тільки нижнє вікно «хто ти на фото»; вибір героя — лише хрестиком
    if (e.target.id === 'whoami') e.target.hidden = true;
  });
  // Кнопка «Назад» на Android закриває вікно, а не застосунок
  function closeModals() { let any = false; $$('.modal').forEach(m => { if (!m.hidden) { m.hidden = true; any = true; } }); return any; }
  history.replaceState({ base: 1 }, '');
  history.pushState({ app: 1 }, '');
  addEventListener('popstate', () => {
    if (closeModals()) history.pushState({ app: 1 }, '');
    else if (state.view !== 'match') { showView('match'); history.pushState({ app: 1 }, ''); }
    else history.back(); // уже на головному екрані — виходимо
  });

  // ================= ТЕКСТ =================
  $('#btnText').onclick = () => { const p = $('#textPanel'); p.hidden = !p.hidden; if (!p.hidden) $('#lineupText').focus(); };
  function applyParsed(r, how) {
    setLineup({ me: r.me, allies: r.allies.length ? r.allies : null, enemies: r.enemies.length ? r.enemies : null });
    const n = (r.me ? 1 : 0) + r.allies.length + r.enemies.length;
    $('#parseNote').textContent = `знайдено героїв: ${n} (${how})` + (r.unknown && r.unknown.length ? ` · не зрозумів: ${r.unknown.join(', ')}` : '');
  }
  async function parseText(text) {
    if (!text.trim()) return;
    const loc = DH.parseLineup(text);
    const incomplete = !loc.me || loc.unknown.length > 0 || (loc.enemies.length + loc.allies.length === 0);
    if (incomplete && cfg.key) {
      $('#parseNote').textContent = '🧠 питаю Gemini…';
      try { return applyParsed(await DH.aiParseText(cfg.key, text, cfg.model), 'Gemini'); } catch (e) { toast(e.message, 5000); }
    }
    applyParsed(loc, 'локально');
  }
  $('#btnParse').onclick = () => parseText($('#lineupText').value);

  // ================= ГОЛОС =================
  let rec = null;
  function setRecUI(on) {
    $('#btnVoice').classList.toggle('rec', on);
    $('#btnVoice').textContent = on ? '⏹ Стоп' : '🎤 Голос';
  }
  $('#btnVoice').onclick = () => {
    if (rec) { rec.stop(); return; }
    const canRecord = navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder;
    if (cfg.key && cfg.voice !== 'browser' && canRecord) aiVoice(); else browserVoice();
  };

  // Записуємо звук і віддаємо його Gemini разом зі списком героїв і сленгом
  async function aiVoice() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { toast('Дозволь доступ до мікрофона в налаштуваннях браузера', 5000); return; }
    const mr = new MediaRecorder(stream); const chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const timer = setTimeout(() => rec && rec.stop(), 30000);
    rec = { stop: () => { if (mr.state !== 'inactive') mr.stop(); } };
    mr.onstop = async () => {
      clearTimeout(timer); stream.getTracks().forEach(t => t.stop()); rec = null; setRecUI(false);
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
      if (blob.size < 2000) { toast('Запис надто короткий — спробуй ще'); return; }
      $('#textPanel').hidden = false; $('#parseNote').textContent = '🧠 Gemini слухає запис…';
      try {
        let audio;
        try { audio = { b64: await toWav(blob), mime: 'audio/wav' }; }
        catch (e) { audio = { b64: await blobB64(blob), mime: (blob.type || 'audio/webm').split(';')[0] }; }
        const r = await DH.aiParseAudio(cfg.key, audio.b64, audio.mime, cfg.model);
        if (r.transcript) $('#lineupText').value = r.transcript;
        applyParsed(r, 'Gemini, голос');
      } catch (err) { $('#parseNote').textContent = ''; toast(err.message, 6000); }
    };
    mr.start(250); setRecUI(true);
    toast('Говори: «я джагер, з нами ліон, проти ам, ліна…» і натисни ⏹ Стоп', 4000);
  }
  function blobB64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  }
  // Перетворення запису в WAV 16 кГц моно — цей формат Gemini точно розуміє
  async function toWav(blob) {
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
    let audio; try { audio = await ac.decodeAudioData(await blob.arrayBuffer()); } finally { ac.close && ac.close(); }
    const rate = 16000; const len = Math.max(1, Math.ceil(audio.duration * rate));
    const off = new OfflineAudioContext(1, len, rate);
    const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
    const data = (await off.startRendering()).getChannelData(0);
    const ab = new ArrayBuffer(44 + data.length * 2); const v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, data.length * 2, true);
    for (let i = 0; i < data.length; i++) { const s = Math.max(-1, Math.min(1, data[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    const bytes = new Uint8Array(ab); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // Запасний варіант без ключа: розпізнавання браузера, обираємо найкращий з кількох варіантів
  function browserVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $('#textPanel').hidden = false; $('#lineupText').focus(); toast('Голос у браузері недоступний — натисни мікрофон на клавіатурі телефону', 5000); return; }
    const r = new SR(); r.lang = cfg.lang || 'uk-UA'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5;
    rec = r; let results = [];
    setRecUI(true); $('#textPanel').hidden = false;
    r.onresult = e => {
      results = [...e.results].map(x => [...x].map(a => a.transcript.trim()));
      // На Android кожен наступний результат часто містить попередній — прибираємо повтори
      results = results.filter((alts, i) => !(results[i + 1] && results[i + 1][0].toLowerCase().startsWith(alts[0].toLowerCase())));
      $('#lineupText').value = results.map(a => a[0]).join(' ');
    };
    r.onerror = e => toast('Голос: ' + (e.error === 'not-allowed' ? 'дозволь доступ до мікрофона' : e.error));
    r.onend = () => {
      setRecUI(false); rec = null;
      if (!results.length) return;
      const variants = [];
      for (let k = 0; k < 5; k++) variants.push(results.map(a => a[Math.min(k, a.length - 1)]).join(' '));
      let best = variants[0], bestN = -1;
      for (const v of new Set(variants)) {
        const p = DH.parseLineup(v); const n = (p.me ? 1 : 0) + p.allies.length + p.enemies.length - p.unknown.length * 0.5;
        if (n > bestN) { bestN = n; best = v; }
      }
      $('#lineupText').value = best; parseText(best);
    };
    r.start();
    toast(cfg.key ? 'Говори і натисни ⏹ Стоп' : 'Говори і натисни ⏹ Стоп. Порада: з ключем Gemini голос розпізнається значно краще', 4500);
  }

  // ================= ФОТО =================
  $('#btnPhoto').onclick = () => {
    if (!cfg.key) { toast('Для фото потрібен безкоштовний ключ Gemini — додай його в Кабінеті', 5000); showView('profile'); return; }
    $('#inputHint').textContent = 'Найкраще розпізнаються: екран завантаження, таблиця Tab або скріншот. Тримай телефон рівно, без відблисків, щоб у кадр потрапили всі 10 портретів.';
    $('#photoInput').click();
  };
  $('#photoInput').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    toast('🧠 Розпізнаю героїв на фото… (до 30 с)', 30000);
    try {
      const { b64, mime } = await shrink(f);
      const r = await DH.aiParsePhoto(cfg.key, b64, mime, cfg.model);
      $('#toast').hidden = true;
      showWhoAmI(r);
    } catch (err) { toast(err.message, 6000); }
  };
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 2400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res({ b64: c.toDataURL('image/jpeg', 0.92).split(',')[1], mime: 'image/jpeg' });
      };
      img.onerror = () => rej(new Error('Не вдалося відкрити фото'));
      img.src = url;
    });
  }
  function showWhoAmI(r) {
    const cell = (h, side, i) => `<div class="slot ${h ? 'filled' : ''}" data-w="${side}" data-i="${i}" style="${h ? `background-image:url(${heroImg(h)})` : ''}">${h ? slotHTML(h) : '<span>?</span>'}</div>`;
    const rad = [0, 1, 2, 3, 4].map(i => r.radiant[i] || null), dire = [0, 1, 2, 3, 4].map(i => r.dire[i] || null);
    const found = rad.filter(Boolean).length + dire.filter(Boolean).length;
    $('#wRad').innerHTML = rad.map((h, i) => cell(h, 'r', i)).join('');
    $('#wDire').innerHTML = dire.map((h, i) => cell(h, 'd', i)).join('');
    $('#whoNote').textContent = `Розпізнано ${found} з 10${r.screen ? ' · ' + r.screen : ''}. Перевір героїв — помилки та «?» потім виправиш дотиком по слоту.`;
    $('#whoami').hidden = false;
    $('#whoami').onclick = e => {
      const s = e.target.closest('[data-w]'); if (!s) return;
      const mine = s.dataset.w === 'r' ? rad : dire, theirs = s.dataset.w === 'r' ? dire : rad;
      const me = mine[+s.dataset.i]; if (!me) { toast('Тут герой не розпізнаний — обери свій портрет'); return; }
      state.me = null; setLineup({ me, allies: mine.filter(h => h && h.id !== me.id), enemies: theirs.filter(Boolean) });
      $('#whoami').hidden = true;
      toast(found < 10 ? `Не розпізнано героїв: ${10 - found} — додай вручну` : 'Всі 10 героїв на місці');
    };
  }

  // ================= АНАЛІЗ =================
  $('#btnClear').onclick = () => { state.me = null; setLineup({ allies: [], enemies: [] }); };
  $('#pos').onchange = renderSlots;
  $('#btnBuild').onclick = build;

  async function build() {
    const ctx = { me: state.me.id, allies: state.allies.filter(Boolean).map(h => h.id), enemies: state.enemies.filter(Boolean).map(h => h.id), pos: +$('#pos').value || null };
    Object.assign(state, { ai: null, aiError: '', aiLoading: false, src: 'stat', branch: 'classic', res: null, ctx: null });
    state.page = 0; showView('analysis');
    $('#anaHead').innerHTML = '';
    $$('#pgThreats,#pgEnemies,#pgTips').forEach(p => p.innerHTML = '<div class="loading">Збираю статистику OpenDota…</div>');
    $('#buildView').innerHTML = '<div class="loading">…</div>';
    try {
      const acc = DH.toAccountId(cfg.steam);
      const [hd, pl] = await Promise.all([DH.fetchHeroData(ctx.me), DH.fetchPlayerData(acc, ctx.me).catch(() => null)]);
      Object.assign(ctx, hd); ctx.player = pl;
      state.ctx = ctx; state.res = DH.makeBuilds(ctx);
      const e = DH.history.add({ id: Date.now().toString(36), t: Date.now(), me: ctx.me, allies: ctx.allies, enemies: ctx.enemies, pos: ctx.pos, chosen: null, result: null });
      state.histId = e.id;
      renderAnalysis();
      if (cfg.key && cfg.autoAI) askAI();
    } catch (err) {
      $('#pgThreats').innerHTML = `<div class="warn">${esc(err.message)}. Перевір інтернет і спробуй ще раз.</div>`;
    }
  }
  function renderAnalysis() { renderHead(); renderThreats(); renderEnemies(); renderBranches(); renderBuild(); renderTips(); }
  function noAnalysis() {
    const m = '<div class="empty-state"><b>Ще немає аналізу</b>Введи героїв на вкладці «Матч» і натисни ⚡ Скласти збірку.</div>';
    $('#pgThreats').innerHTML = m; $('#pgEnemies').innerHTML = ''; $('#pgTips').innerHTML = ''; $('#buildView').innerHTML = '';
  }

  function renderHead() {
    const { ctx, res } = state; const me = C.heroById[ctx.me]; const pl = ctx.player;
    const hw = DH.heroWinrate(ctx.heroStats, ctx.me, pl && pl.rankTier);
    let h = `<div class="hrow"><img src="${heroImg(me)}" alt=""><div><b>${esc(me.name)}</b> <span class="muted small">· ${res.core ? 'кор' : 'саппорт'}${ctx.pos ? ', поз. ' + ctx.pos : ''}</span><br>`;
    if (pl && pl.onHero && pl.onHero.g) h += `<span class="small">Твої ігри: ${pl.onHero.g}, вінрейт <b>${pct(pl.onHero.w / pl.onHero.g)}</b></span><br>`;
    else if (!cfg.steam) h += `<span class="small muted">Додай Steam ID у Кабінеті, щоб урахувати твої ігри</span><br>`;
    if (hw) h += `<span class="small muted">Вінрейт героя${hw.bracket ? ' на ' + esc(DH.rankName(pl.rankTier)) : ''}: ${pct(hw.wr)}</span>`;
    $('#anaHead').innerHTML = h + '</div></div>';
  }

  // --- 1. Загрози ---
  let showAllThreats = false;
  function renderThreats() {
    const { res } = state; const list = res.threats.list;
    let h = '';
    if (res.threats.pierce.length) h += `<div class="warn">⚠️ <b>BKB не врятує від:</b> ${res.threats.pierce.map(p => `${esc(p.spell)} (${esc(p.hero)})`).join(', ')}. Тримай дистанцію, думай про позицію в бійці.</div>`;
    if (!list.length) h += '<div class="empty-state"><b>Нічого особливо небезпечного</b>Сміливо грай класичну збірку.</div>';
    const shown = showAllThreats ? list : list.slice(0, 4);
    for (const t of shown) {
      const [icon, short] = DH.TAG_INFO[t.key] || ['⚠️', t.label];
      const lvl = Math.min(3, Math.max(1, Math.round(t.weight)));
      const helps = DH.rankCounters([t.key], res.core, res.share, 3);
      h += `<div class="threat"><div class="t-head"><b>${icon} ${esc(short)}</b><span class="lvl" title="небезпека">${[1, 2, 3].map(i => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('')}</span></div>
        <div class="faces">${(t.ids || []).map(id => C.heroById[id]).filter(Boolean).map(face).join('')}</div>
        ${helps.length ? `<div class="helps">Що допоможе:<div class="mini-items">${helps.map(mini).join('')}</div></div>` : ''}</div>`;
    }
    if (list.length > 4) h += `<button class="btn ghost small more" id="btnMoreThreats">${showAllThreats ? 'Показати менше' : `Ще загрози (${list.length - 4})`}</button>`;
    h += '<p class="muted small" style="text-align:center">Гортай вліво → вороги поіменно</p>';
    $('#pgThreats').innerHTML = h;
    const mb = $('#btnMoreThreats'); if (mb) mb.onclick = () => { showAllThreats = !showAllThreats; renderThreats(); };
  }

  // --- 2. Вороги поіменно ---
  function renderEnemies() {
    const { ctx, res } = state; const tips = (state.ai && state.ai.enemyTips) || {};
    const mu = DH.matchupInfo(ctx);
    let h = '<p class="muted small">Від найважчого до найлегшого. Натисни на ворога — побачиш деталі.</p>';
    for (const m of mu) {
      const info = DH.enemyInfo(m.hero.id, res.core, res.share);
      const cls = m.wr == null ? '' : m.wr < 0.47 ? 'wr-bad' : m.wr > 0.53 ? 'wr-good' : '';
      const verdict = m.wr == null ? 'немає даних' : m.wr < 0.47 ? 'важкий' : m.wr > 0.53 ? 'вигідний' : 'рівний';
      h += `<details class="foe"><summary><img src="${heroImg(m.hero)}" alt=""><div><b>${esc(m.hero.name)}</b><br><span class="small muted">${verdict}${m.my ? ` · ти: ${m.my.g} ігор, ${pct(m.my.wr)}` : ''}</span></div><div class="wr ${cls}">${pct(m.wr)}<small>вінрейт проти</small></div></summary><div class="body">`;
      if (info.tags.length) h += `<div class="chips">${info.tags.map(k => `<span class="chip bad">${DH.TAG_INFO[k][0]} ${esc(DH.TAG_INFO[k][1])}</span>`).join('')}</div>`;
      if (info.pierce) h += `<div class="warn">⚠️ ${esc(info.pierce)} пробиває BKB</div>`;
      if (info.counters.length) h += `<h5>Що купити проти нього</h5>${info.counters.map(itemRow).join('')}`;
      if (tips[m.hero.id]) h += `<div class="ai-tip">🧠 ${esc(tips[m.hero.id])}</div>`;
      else if (state.aiLoading) h += '<div class="muted small" style="margin-top:8px">🧠 Gemini готує пораду…</div>';
      h += '</div></details>';
    }
    if (!mu.length) h = '<div class="empty-state">Ворогів не вказано</div>';
    $('#pgEnemies').innerHTML = h;
  }

  // --- 3. Збірка ---
  function renderBranches() {
    $$('#branches button').forEach(b => b.classList.toggle('on', b.dataset.b === state.branch));
    $('#srcToggle').hidden = !state.ai;
    $$('#srcToggle button').forEach(b => b.classList.toggle('on', b.dataset.s === state.src));
  }
  $('#branches').onclick = e => { const b = e.target.closest('button'); if (!b || !state.res) return; state.branch = b.dataset.b; renderBranches(); renderBuild(); };
  $('#srcToggle').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.src = b.dataset.s; renderBranches(); renderBuild(); };

  function itemRow(e) {
    const badges = (e.counter ? '<span class="badge c">контр</span>' : '') + (e.exp ? '<span class="badge e">ризик</span>' : '') +
      (e.personal ? `<span class="badge p">ти ${e.personal.w}/${e.personal.g}</span>` : '');
    return `<div class="item"><img loading="lazy" src="${itemImg(e)}" alt=""><div><b>${esc(e.name)}</b><span class="cost">${e.cost}</span>${badges}${e.why ? `<div class="why">${esc(e.why)}</div>` : ''}</div></div>`;
  }
  function renderBuild() {
    if (!state.res) return;
    const useAI = state.src === 'ai' && state.ai;
    const b = useAI ? state.ai.builds[state.branch] : { phases: state.res.builds[state.branch] };
    const ph = b.phases;
    const intro = { classic: 'Надійна збірка за статистикою поточного патча.', defensive: 'Щоб вижити й нейтралізувати найнебезпечніших ворогів.', experimental: 'Нестандартні предмети під цей матч. Ризиковано.' }[state.branch];
    let h = `<p class="muted small intro">${intro}</p>`;
    if (b.idea) h += `<div class="idea">💡 ${esc(b.idea)}</div>`;
    const sum = a => a.reduce((s, e) => s + (e.cost || 0), 0);
    if (ph.start && ph.start.length) h += `<div class="phase"><h4>${DH.PHASE_NAMES.start}<span>${sum(ph.start)} золота</span></h4><div class="start-line">${ph.start.map(mini).join('')}</div></div>`;
    for (const p of ['early', 'mid', 'late']) if (ph[p] && ph[p].length) h += `<div class="phase"><h4>${DH.PHASE_NAMES[p]}<span>${sum(ph[p])} золота</span></h4>${ph[p].map(itemRow).join('')}</div>`;
    if (!ph.early.length && !ph.mid.length) h += `<div class="warn">OpenDota не дав статистики предметів для цього героя. Спробуй пізніше або попроси поради в AI.</div>`;
    $('#buildView').innerHTML = h;
    const chosen = state.histId && (DH.history.all().find(x => x.id === state.histId) || {}).chosen;
    $('#btnChoose').textContent = chosen === state.branch ? '✅ Обрано — після гри перевір результат' : '✅ Граю цю гілку';
  }
  $('#btnChoose').onclick = () => {
    if (!state.histId) return;
    DH.history.update(state.histId, { chosen: state.branch, src: state.src });
    toast('Записав. Після гри відкрий «Історію» і натисни «Перевірити»'); renderBuild();
  };

  // --- 4. Поради ---
  function localTips() {
    const { ctx, res } = state; const t = [];
    const mu = DH.matchupInfo(ctx);
    const hard = mu.filter(m => m.wr != null && m.wr < 0.47);
    if (hard.length) t.push(`Найважчі суперники: ${hard.map(m => `${m.hero.name} (${pct(m.wr)})`).join(', ')}. Не бийся з ними один на один без переваги.`);
    const easy = mu.filter(m => m.wr != null && m.wr > 0.53);
    if (easy.length) t.push(`Вигідні цілі: ${easy.map(m => m.hero.name).join(', ')} — шукай їх у бійках першими.`);
    for (const th of res.threats.list.slice(0, 3)) {
      const it = DH.rankCounters([th.key], res.core, res.share, 1)[0];
      if (it) t.push(`${DH.TAG_INFO[th.key][0]} ${DH.TAG_INFO[th.key][1]} (${th.heroes.slice(0, 2).join(', ')}) — подумай про ${it.name}.`);
    }
    if (res.threats.pierce.length) t.push(`BKB не рятує від ${res.threats.pierce.map(p => p.spell).join(', ')} — стій так, щоб тебе не зачепило разом з командою.`);
    return t;
  }
  function renderTips() {
    if (!state.res) return;
    let h = '';
    if (state.ai && state.ai.tips.length) h += `<div class="tips"><h4>🧠 Поради від AI</h4><ul>${state.ai.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
    else if (state.aiLoading) h += '<div class="loading">🧠 Gemini аналізує матч… (10–30 с)</div>';
    else if (state.aiError) h += `<div class="warn">${esc(state.aiError)}</div><button class="btn primary wide" data-ai>🔁 Спробувати ще раз</button>`;
    else if (cfg.key) h += '<button class="btn primary wide" data-ai>🧠 Отримати поради від AI</button>';
    else h += '<div class="warn">Додай безкоштовний ключ Gemini у Кабінеті — отримаєш поради, ідеї та покращені збірки.</div><button class="btn wide" data-goprofile>👤 Відкрити Кабінет</button>';
    if (state.ai) {
      const ideas = ['classic', 'defensive', 'experimental'].map(b => state.ai.builds[b].idea && `<li><b>${{ classic: '🛡️', defensive: '🧱', experimental: '🧪' }[b]}</b> ${esc(state.ai.builds[b].idea)}</li>`).filter(Boolean);
      if (ideas.length) h += `<div class="tips"><h4>💡 Ідеї збірок</h4><ul>${ideas.join('')}</ul></div>`;
    }
    const lt = localTips();
    if (lt.length) h += `<div class="tips"><h4>📊 За статистикою</h4><ul>${lt.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
    $('#pgTips').innerHTML = h;
  }
  $('#pgTips').addEventListener('click', e => {
    if (e.target.closest('[data-ai]')) askAI();
    if (e.target.closest('[data-goprofile]')) showView('profile');
  });

  async function askAI() {
    if (!cfg.key) { toast('Додай безкоштовний ключ Gemini у Кабінеті'); return; }
    if (!state.res || state.aiLoading) return;
    state.aiLoading = true; state.aiError = ''; renderTips(); renderEnemies();
    const histId = state.histId;
    try {
      const ai = await DH.aiBuilds(cfg.key, state.ctx, state.res, cfg.model);
      if (histId !== state.histId) return; // користувач уже запустив новий аналіз
      state.ai = ai; state.src = 'ai';
      if (state.view !== 'analysis') $('[data-v="analysis"]').classList.add('dot');
    } catch (e) { state.aiError = e.message; }
    finally { if (histId === state.histId) { state.aiLoading = false; renderBranches(); renderBuild(); renderTips(); renderEnemies(); } }
  }

  // ================= ІСТОРІЯ =================
  const BR = { classic: '🛡️ Класична', defensive: '🧱 Захисна', experimental: '🧪 Експеримент', none: 'Не обрано' };
  function renderHistory() {
    if (!C) return;
    const st = DH.branchStats();
    $('#branchStats').innerHTML = ['classic', 'defensive', 'experimental'].map(k => {
      const v = st[k]; const wr = v.g ? v.w / v.g : 0;
      return `<div class="bstat"><small>${BR[k]}</small><b>${v.g ? pct(wr) : '—'}</b><small>${v.w}/${v.g} перемог</small><div class="bar"><i style="width:${v.g ? wr * 100 : 0}%"></i></div></div>`;
    }).join('');
    const a = DH.history.all();
    $('#history').innerHTML = a.slice(0, 30).map(e => {
      const h = C.heroById[e.me]; if (!h) return '';
      const d = new Date(e.t);
      const res = e.result ? `<span class="res ${e.result.win ? 'w' : 'l'}">${e.result.win ? 'Перемога' : 'Поразка'}</span>` : '<span class="res n">—</span>';
      const names = ids => (ids || []).map(i => C.heroById[i]).filter(Boolean);
      return `<details class="hist"><summary><img src="${heroImg(h)}" alt=""><div><b>${esc(h.name)}</b><br><span class="small muted">${d.toLocaleDateString('uk-UA')} ${d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })} · ${e.chosen ? BR[e.chosen] + (e.src === 'ai' ? ' (AI)' : '') : 'гілку не обрано'}</span></div>${res}</summary>
        <div class="body">${e.result ? `<p>KDA: <b>${e.result.k}/${e.result.d}/${e.result.a}</b>${e.result.dur ? ` · ${Math.round(e.result.dur / 60)} хв` : ''}</p>` : '<p class="muted small">Результат ще не підтягнуто. Після гри натисни «Перевірити».</p>'}
        <div class="small muted">Проти:</div><div class="faces">${names(e.enemies).map(face).join('')}</div>
        ${e.allies && e.allies.length ? `<div class="small muted">З нами:</div><div class="faces">${names(e.allies).map(face).join('')}</div>` : ''}
        <div class="row gap"><button class="btn small" data-load="${e.id}">↺ Завантажити склад</button><button class="btn ghost small" data-del="${e.id}">🗑 Видалити</button></div></div></details>`;
    }).join('') || '<div class="empty-state"><b>Ще порожньо</b>Тут з’являться твої матчі й статистика: яка гілка тобі найкраще заходить.</div>';
  }
  $('#history').addEventListener('click', e => {
    const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]');
    if (l) {
      const x = DH.history.all().find(h => h.id === l.dataset.load); if (!x) return;
      state.me = C.heroById[x.me]; setLineup({ allies: (x.allies || []).map(i => C.heroById[i]).filter(Boolean), enemies: (x.enemies || []).map(i => C.heroById[i]).filter(Boolean) });
      $('#pos').value = x.pos || ''; renderSlots(); showView('match'); toast('Склад завантажено');
    }
    if (d && confirm('Видалити цей запис з історії?')) { DH.history.remove(d.dataset.del); renderHistory(); }
  });
  $('#btnCheck').onclick = async () => {
    if (!cfg.steam) { toast('Спершу вкажи Steam ID у Кабінеті'); showView('profile'); return; }
    toast('Шукаю твої останні матчі…', 8000);
    try { const n = await DH.checkResults(DH.toAccountId(cfg.steam)); toast(n ? `Оновлено матчів: ${n}` : 'Нових результатів ще нема (OpenDota оновлюється кілька хвилин після гри)', 5000); renderHistory(); }
    catch (e) { toast(e.message, 5000); }
  };

  // ================= КАБІНЕТ =================
  function openProfile() {
    $('#sSteam').value = cfg.steam; $('#sKey').value = cfg.key; $('#sModel').value = cfg.model;
    $('#sAutoAI').checked = !!cfg.autoAI; $('#sLang').value = cfg.lang; $('#sVoice').value = cfg.voice || 'ai';
    $('#keyStatus').innerHTML = cfg.key ? '<span class="ok">✓ Ключ збережено</span>' : 'Ключ не додано: фото, голос через AI і поради недоступні.';
    renderProfileBox(S.get('dh:profile'));
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { $('#storageNote').textContent = 'Усе зберігається автоматично на цьому пристрої' + (p ? ' (захищено від автоочищення).' : '.') + ' Копія знадобиться, якщо зміниш телефон або очистиш браузер.'; }).catch(() => {});
  }
  function renderProfileBox(p) {
    const box = $('#profileBox'); const btn = $('#btnMe');
    if (!p) { box.innerHTML = ''; btn.classList.remove('has'); btn.style.backgroundImage = ''; return; }
    if (p.avatar) { btn.style.backgroundImage = `url(${p.avatar})`; btn.classList.add('has'); }
    const wr = p.w != null && p.w + p.l ? ` · ${pct(p.w / (p.w + p.l))} перемог (${p.w + p.l} ігор)` : '';
    const top = (p.top || []).map(t => C && C.heroById[t.id]).filter(Boolean);
    box.innerHTML = `${p.avatar ? `<img class="ava" src="${esc(p.avatar)}" alt="">` : ''}<div><b>${esc(p.name || 'Гравець')}</b><br><span class="small muted">${esc(p.rank || 'ранг невідомий')}${wr}</span>${top.length ? `<div class="top-heroes">${top.map(h => `<img src="${heroImg(h)}" title="${esc(h.name)}" alt="">`).join('')}</div>` : ''}</div>`;
  }
  async function findMe(silent) {
    const acc = DH.toAccountId(cfg.steam);
    if (!acc) { if (!silent) toast('Не схоже на Steam ID — потрібне число'); return; }
    if (!silent) $('#profileBox').innerHTML = '<div class="loading">Шукаю профіль…</div>';
    try { const p = await DH.fetchProfile(acc); S.set('dh:profile', p); renderProfileBox(p); }
    catch (e) { if (!silent) { $('#profileBox').innerHTML = `<div class="bad small">${esc(e.message)}</div>`; } }
  }
  // Автозбереження: нічого не треба натискати
  let saveT;
  const autosave = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const steam = $('#sSteam').value.trim(), changedSteam = steam !== cfg.steam;
      Object.assign(cfg, { steam, key: $('#sKey').value.trim(), model: $('#sModel').value.trim(), autoAI: $('#sAutoAI').checked, lang: $('#sLang').value, voice: $('#sVoice').value });
      saveCfg();
      if (changedSteam) { S.set('dh:profile', null); renderProfileBox(null); if (DH.toAccountId(steam)) findMe(); }
    }, 400);
  };
  ['#sSteam', '#sKey', '#sModel'].forEach(s => $(s).addEventListener('input', autosave));
  ['#sAutoAI', '#sLang', '#sVoice'].forEach(s => $(s).addEventListener('change', autosave));
  $('#sKey').addEventListener('input', () => { $('#keyStatus').textContent = ''; });
  $('#btnFindMe').onclick = () => { cfg.steam = $('#sSteam').value.trim(); saveCfg(); findMe(); };
  $('#btnShowKey').onclick = () => { const i = $('#sKey'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#btnTestKey').onclick = async () => {
    const key = $('#sKey').value.trim(); if (!key) { toast('Встав ключ'); return; }
    cfg.key = key; saveCfg();
    $('#keyStatus').textContent = 'Перевіряю…';
    try { const ms = await DH.testKey(key); $('#keyStatus').innerHTML = `<span class="ok">✓ Ключ працює</span>${ms.length ? ` · доступно моделей: ${ms.length}` : ''}`; }
    catch (e) { $('#keyStatus').innerHTML = `<span class="bad">✗ ${esc(e.message)}</span>`; }
  };
  $('#sClearCache').onclick = () => { Object.keys(localStorage).filter(k => k.startsWith('dh:c:')).forEach(k => localStorage.removeItem(k)); toast('Кеш очищено — дані завантажаться заново'); };
  // Резервна копія: налаштування + історія в один файл
  $('#btnExport').onclick = () => {
    const data = { app: 'dothelper', v: 1, t: Date.now(), cfg, history: DH.history.all() };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `dota-pomichnyk-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Файл збережено в «Завантаження». У ньому є твій ключ — не надсилай його нікому.', 5000);
  };
  $('#btnImport').onclick = () => $('#importInput').click();
  $('#importInput').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'dothelper') throw new Error('Це не файл Dota Помічника');
      Object.assign(cfg, DEF, d.cfg || {}); saveCfg();
      if (Array.isArray(d.history)) DH.history.save(d.history);
      openProfile(); findMe(true); toast('Відновлено');
    } catch (err) { toast(err.message, 5000); }
  };

  // ================= СТАРТ =================
  renderSlots(); noAnalysis();
  renderProfileBox(S.get('dh:profile'));
  DH.loadConstants().then(c => {
    C = c;
    $('#patch').textContent = `Патч ${c.patch.name} · від ${new Date(c.patch.date).toLocaleDateString('uk-UA')}`;
    const l = S.get('dh:lineup');
    if (l) {
      state.me = C.heroById[l.me] || null;
      state.allies = (l.allies || []).map(i => C.heroById[i] || null).concat([null, null, null, null]).slice(0, 4);
      state.enemies = (l.enemies || []).map(i => C.heroById[i] || null).concat([null, null, null, null, null]).slice(0, 5);
      $('#pos').value = l.pos || '';
    }
    renderSlots(); renderProfileBox(S.get('dh:profile'));
    if (cfg.steam) findMe(true); // тихо оновити аватар і ранг
    if (!cfg.steam && !cfg.key) setTimeout(() => toast('Порада: у Кабінеті 👤 додай Steam ID і безкоштовний ключ Gemini', 5000), 800);
  }).catch(e => { $('#patch').textContent = 'немає зв’язку з OpenDota'; toast(e.message, 6000); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
