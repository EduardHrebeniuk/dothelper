// Інтерфейс
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = DH.store;
  const cfg = Object.assign({ steam: '', key: '', model: '', autoAI: true, lang: 'uk-UA' }, S.get('dh:cfg') || {});
  const state = { me: null, allies: [null, null, null, null], enemies: [null, null, null, null, null], ctx: null, res: null, ai: null, branch: 'classic', src: 'stat', histId: null };
  let C = null;

  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms || 3500);
  }
  const heroImg = h => DH.CDN + h.img;
  const itemImg = i => i.img ? DH.CDN + i.img : '';

  // ---------- слоти ----------
  function slotHTML(h) { return h ? `<span>${esc(h.name)}</span>` : ''; }
  function renderSlots() {
    const me = $('.slot[data-side="me"]');
    me.innerHTML = slotHTML(state.me); me.style.backgroundImage = state.me ? `url(${heroImg(state.me)})` : ''; me.classList.toggle('filled', !!state.me);
    for (const side of ['allies', 'enemies']) {
      const box = $('#' + side);
      box.innerHTML = state[side].map((h, i) => `<div class="slot ${h ? 'filled' : ''}" data-side="${side}" data-i="${i}" style="${h ? `background-image:url(${heroImg(h)})` : ''}">${slotHTML(h)}</div>`).join('');
    }
    $('#btnBuild').disabled = !(state.me && state.enemies.some(Boolean)) || !C;
    S.set('dh:lineup', { me: state.me && state.me.id, allies: state.allies.map(h => h && h.id), enemies: state.enemies.map(h => h && h.id), pos: $('#pos').value });
  }
  function setLineup({ me, allies, enemies }) {
    if (me) state.me = me;
    if (allies) { state.allies = [null, null, null, null]; allies.slice(0, 4).forEach((h, i) => state.allies[i] = h); }
    if (enemies) { state.enemies = [null, null, null, null, null]; enemies.slice(0, 5).forEach((h, i) => state.enemies[i] = h); }
    renderSlots();
  }

  // ---------- вибір героя ----------
  let pickTarget = null;
  function openPicker(side, i) {
    pickTarget = { side, i }; $('#pickSearch').value = ''; renderPick(''); $('#picker').hidden = false;
    setTimeout(() => $('#pickSearch').focus(), 50);
  }
  function renderPick(q) {
    const list = q ? DH.searchHeroes(q) : C.heroes;
    $('#pickGrid').innerHTML = list.map(h => `<button class="hero" data-id="${h.id}"><img loading="lazy" src="${heroImg(h)}" alt=""><div>${esc(h.name)}</div></button>`).join('');
  }
  function assign(h) {
    const { side, i } = pickTarget;
    // прибрати цього героя з інших слотів
    if (h) { if (state.me && state.me.id === h.id) state.me = null; ['allies', 'enemies'].forEach(s => state[s] = state[s].map(x => x && x.id === h.id ? null : x)); }
    if (side === 'me') state.me = h; else state[side][i] = h;
    $('#picker').hidden = true; renderSlots();
  }
  $('#pickSearch').addEventListener('input', e => renderPick(e.target.value));
  $('#pickSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { const f = $('#pickGrid .hero'); if (f) f.click(); } });
  $('#pickGrid').addEventListener('click', e => { const b = e.target.closest('.hero'); if (b) assign(C.heroById[b.dataset.id]); });
  $('#pickRemove').onclick = () => assign(null);
  document.addEventListener('click', e => {
    const s = e.target.closest('.slot[data-side]'); if (s && C && !s.closest('#whoami')) openPicker(s.dataset.side, +s.dataset.i);
    if (e.target.matches('[data-close]')) e.target.closest('.modal').hidden = true;
    if (e.target.classList.contains('modal')) e.target.hidden = true;
  });

  // ---------- текст / голос ----------
  $('#btnText').onclick = () => { const p = $('#textPanel'); p.hidden = !p.hidden; if (!p.hidden) $('#lineupText').focus(); };
  async function parseText(text) {
    if (!text.trim()) return;
    const loc = DH.parseLineup(text);
    let r = loc, how = 'локально';
    const incomplete = !loc.me || loc.unknown.length > 0 || (loc.enemies.length + loc.allies.length === 0);
    if (incomplete && cfg.key) {
      $('#parseNote').textContent = 'питаю Gemini…';
      try { r = await DH.aiParseText(cfg.key, text, cfg.model); how = 'Gemini'; } catch (e) { toast(e.message); }
    }
    setLineup({ me: r.me, allies: r.allies.length ? r.allies : null, enemies: r.enemies.length ? r.enemies : null });
    const n = (r.me ? 1 : 0) + r.allies.length + r.enemies.length;
    $('#parseNote').textContent = `знайдено героїв: ${n} (${how})` + (loc.unknown.length && how === 'локально' ? ` · не зрозумів: ${loc.unknown.join(', ')}` : '');
  }
  $('#btnParse').onclick = () => parseText($('#lineupText').value);

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  $('#btnVoice').onclick = () => {
    if (!SR) { $('#textPanel').hidden = false; $('#lineupText').focus(); toast('Голос у браузері недоступний — натисни мікрофон на клавіатурі телефону', 5000); return; }
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = cfg.lang || 'uk-UA'; rec.interimResults = true; rec.continuous = true;
    let finalText = '';
    $('#btnVoice').classList.add('rec'); $('#btnVoice').textContent = '⏹ Стоп';
    $('#textPanel').hidden = false;
    rec.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finalText += t + ' '; else interim += t; }
      $('#lineupText').value = (finalText + interim).trim();
    };
    rec.onerror = e => toast('Голос: ' + (e.error === 'not-allowed' ? 'дозволь доступ до мікрофона' : e.error));
    rec.onend = () => { $('#btnVoice').classList.remove('rec'); $('#btnVoice').textContent = '🎤 Голос'; rec = null; if ($('#lineupText').value.trim()) parseText($('#lineupText').value); };
    rec.start();
    toast('Говори: «я джагер, з нами ліон, проти ам, ліна…» і натисни Стоп', 4000);
  };

  // ---------- фото ----------
  $('#btnPhoto').onclick = () => {
    if (!cfg.key) { toast('Для фото потрібен безкоштовний ключ Gemini — вкажи його в налаштуваннях', 5000); openSettings(); return; }
    $('#photoInput').click();
  };
  $('#photoInput').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    toast('Розпізнаю героїв на фото…', 20000);
    try {
      const { b64, mime } = await shrink(f);
      const r = await DH.aiParsePhoto(cfg.key, b64, mime, cfg.model);
      toast('Готово', 1200);
      showWhoAmI(r);
    } catch (err) { toast(err.message, 6000); }
  };
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        res({ b64: c.toDataURL('image/jpeg', 0.85).split(',')[1], mime: 'image/jpeg' });
      };
      img.onerror = () => rej(new Error('Не вдалося відкрити фото'));
      img.src = url;
    });
  }
  function showWhoAmI(r) {
    const cell = (h, side, i) => `<div class="slot ${h ? 'filled' : ''}" data-w="${side}" data-i="${i}" style="${h ? `background-image:url(${heroImg(h)})` : ''}">${slotHTML(h)}</div>`;
    const rad = [0, 1, 2, 3, 4].map(i => r.radiant[i] || null), dire = [0, 1, 2, 3, 4].map(i => r.dire[i] || null);
    $('#wRad').innerHTML = rad.map((h, i) => cell(h, 'r', i)).join('');
    $('#wDire').innerHTML = dire.map((h, i) => cell(h, 'd', i)).join('');
    $('#whoami').hidden = false;
    $('#whoami').onclick = e => {
      const s = e.target.closest('[data-w]'); if (!s) return;
      const mine = s.dataset.w === 'r' ? rad : dire, theirs = s.dataset.w === 'r' ? dire : rad;
      const me = mine[+s.dataset.i]; if (!me) { toast('Тут герой не розпізнаний — обери свій портрет'); return; }
      state.me = null; setLineup({ me, allies: mine.filter(h => h && h.id !== me.id), enemies: theirs.filter(Boolean) });
      $('#whoami').hidden = true;
      const miss = 10 - rad.filter(Boolean).length - dire.filter(Boolean).length;
      toast(miss ? `Не розпізнано героїв: ${miss} — додай вручну` : 'Всі 10 героїв на місці');
    };
  }

  // ---------- аналіз ----------
  $('#btnClear').onclick = () => { state.me = null; setLineup({ allies: [], enemies: [] }); $('#result').hidden = true; };
  $('#pos').onchange = renderSlots;
  $('#btnBuild').onclick = build;

  async function build() {
    const ctx = { me: state.me.id, allies: state.allies.filter(Boolean).map(h => h.id), enemies: state.enemies.filter(Boolean).map(h => h.id), pos: +$('#pos').value || null };
    $('#result').hidden = false; state.ai = null; state.src = 'stat'; state.branch = 'classic';
    $('#summary').innerHTML = '<div class="loading">Збираю статистику OpenDota…</div>'; $('#buildView').innerHTML = ''; $('#aiBox').innerHTML = ''; $('#srcToggle').hidden = true;
    $('#result').scrollIntoView({ behavior: 'smooth' });
    try {
      const acc = DH.toAccountId(cfg.steam);
      const [hd, pl] = await Promise.all([DH.fetchHeroData(ctx.me), DH.fetchPlayerData(acc, ctx.me).catch(() => null)]);
      Object.assign(ctx, hd); ctx.player = pl;
      const res = DH.makeBuilds(ctx);
      state.ctx = ctx; state.res = res;
      const e = DH.history.add({ id: Date.now().toString(36), t: Date.now(), me: ctx.me, allies: ctx.allies, enemies: ctx.enemies, chosen: null, result: null });
      state.histId = e.id;
      renderSummary(); renderTabs(); renderBuild(); renderHistory();
      if (cfg.key && cfg.autoAI) askAI();
    } catch (err) {
      $('#summary').innerHTML = `<div class="warn">${esc(err.message)}. Перевір інтернет і спробуй ще раз.</div>`;
    }
  }

  function pct(x) { return x == null ? '—' : Math.round(x * 100) + '%'; }
  function renderSummary() {
    const { ctx, res } = state; const me = C.heroById[ctx.me]; const pl = ctx.player;
    const hw = DH.heroWinrate(ctx.heroStats, ctx.me, pl && pl.rankTier);
    let h = `<div class="row" style="gap:12px"><img src="${heroImg(me)}" style="width:96px;border-radius:8px" alt=""><div><b style="font-size:17px">${esc(me.name)}</b> <span class="muted">· ${res.core ? 'кор' : 'саппорт'}</span><br>`;
    if (pl && pl.onHero && pl.onHero.g) h += `<span class="small">Твої ігри: ${pl.onHero.g}, вінрейт <b>${pct(pl.onHero.w / pl.onHero.g)}</b></span><br>`;
    else if (cfg.steam) h += `<span class="small muted">Твоїх ігор на герої не знайдено</span><br>`;
    else h += `<span class="small muted">Додай Steam ID у ⚙️, щоб урахувати твої ігри</span><br>`;
    if (hw) h += `<span class="small muted">Вінрейт героя${hw.bracket ? ' на твоєму ранзі (' + esc(DH.rankName(pl.rankTier)) + ')' : ''}: ${pct(hw.wr)}</span>`;
    h += `</div></div>`;
    if (res.threats.list.length) {
      h += `<h3>Що є у ворогів</h3><div class="chips">` + res.threats.list.map(t => `<span class="chip bad" title="${esc(t.heroes.join(', '))}">${esc(t.label)}: ${esc(t.heroes.slice(0, 3).join(', '))}</span>`).join('') + `</div>`;
    }
    if (res.threats.pierce.length) h += `<div class="warn">⚠️ BKB не врятує від: ${res.threats.pierce.map(p => `<b>${esc(p.spell)}</b> (${esc(p.hero)})`).join(', ')} — тримай дистанцію / Aeon Disk / Linken's не допоможе від масових.</div>`;
    const mu = DH.matchupInfo(ctx);
    if (mu.length) {
      h += `<h3>${esc(me.name)} проти кожного</h3><div class="mu">` + mu.map(m => {
        const cls = m.wr == null ? '' : m.wr < 0.47 ? 'wr-bad' : m.wr > 0.53 ? 'wr-good' : '';
        return `<img src="${heroImg(m.hero)}" alt=""><span>${esc(m.hero.name)}${m.my ? `<br><span class="muted small">ти проти нього: ${m.my.g} ігор, ${pct(m.my.wr)}</span>` : ''}</span><b class="${cls}">${pct(m.wr)}</b>`;
      }).join('') + `</div>`;
    }
    $('#summary').innerHTML = h;
  }

  function renderTabs() {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.b === state.branch));
    $('#srcToggle').hidden = !state.ai;
    $$('#srcToggle button').forEach(b => b.classList.toggle('on', b.dataset.s === state.src));
  }
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.branch = b.dataset.b; renderTabs(); renderBuild(); };
  $('#srcToggle').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.src = b.dataset.s; renderTabs(); renderBuild(); };

  function itemRow(e) {
    const badges = (e.counter ? '<span class="badge c">контр</span>' : '') + (e.exp ? '<span class="badge e">ризик</span>' : '') +
      (e.personal ? `<span class="badge p">ти ${e.personal.w}/${e.personal.g}</span>` : '');
    return `<div class="item"><img loading="lazy" src="${itemImg(e)}" alt=""><div><b>${esc(e.name)}</b><span class="cost">${e.cost}</span>${badges}<div class="why">${esc(e.why)}</div></div></div>`;
  }
  function renderBuild() {
    const useAI = state.src === 'ai' && state.ai;
    const b = useAI ? state.ai.builds[state.branch] : { phases: state.res.builds[state.branch] };
    const ph = b.phases;
    const intro = { classic: 'Надійна збірка за статистикою поточного патча.', defensive: 'Щоб вижити й нейтралізувати найнебезпечніших ворогів.', experimental: 'Нестандартні предмети, які можуть спрацювати саме в цьому матчі. Ризиковано.' }[state.branch];
    let h = `<p class="muted small">${intro}</p>`;
    if (b.idea) h += `<div class="idea">💡 ${esc(b.idea)}</div>`;
    if (ph.start && ph.start.length) h += `<div class="phase"><h4>${DH.PHASE_NAMES.start}</h4><div class="start-line">${ph.start.map(e => `<span class="mini"><img src="${itemImg(e)}" alt="">${esc(e.name)}</span>`).join('')}</div></div>`;
    for (const p of ['early', 'mid', 'late']) if (ph[p] && ph[p].length) h += `<div class="phase"><h4>${DH.PHASE_NAMES[p]}</h4>${ph[p].map(itemRow).join('')}</div>`;
    if (!ph.early.length && !ph.mid.length) h += `<div class="warn">OpenDota не дав статистики предметів для цього героя. Спробуй пізніше або натисни «Запитати AI».</div>`;
    $('#buildView').innerHTML = h;
  }

  async function askAI() {
    if (!cfg.key) { toast('Додай безкоштовний ключ Gemini у налаштуваннях'); openSettings(); return; }
    if (!state.res) return;
    $('#aiBox').innerHTML = '<div class="loading">🧠 Gemini аналізує матч…</div>';
    try {
      state.ai = await DH.aiBuilds(cfg.key, state.ctx, state.res, cfg.model);
      state.src = 'ai';
      $('#aiBox').innerHTML = state.ai.tips.length ? `<div class="tips"><b>Поради на матч</b><ul>${state.ai.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '';
      renderTabs(); renderBuild();
    } catch (e) { $('#aiBox').innerHTML = `<div class="warn">${esc(e.message)}</div>`; }
  }
  $('#btnAI').onclick = askAI;
  $('#btnChoose').onclick = () => {
    if (!state.histId) return;
    DH.history.update(state.histId, { chosen: state.branch, src: state.src });
    toast('Записав. Після гри натисни «Перевірити результати»'); renderHistory();
  };

  // ---------- історія ----------
  const BR = { classic: 'Класична', defensive: 'Захисна', experimental: 'Експеримент', none: 'Не обрано' };
  function renderHistory() {
    const a = DH.history.all();
    const st = DH.branchStats();
    $('#branchStats').innerHTML = Object.entries(st).filter(([, v]) => v.g).map(([k, v]) => `${BR[k]}: ${v.w}/${v.g} перемог`).join(' · ') || 'Тут з’явиться статистика: яка гілка тобі найкраще заходить.';
    $('#history').innerHTML = a.slice(0, 15).map(e => {
      const h = C.heroById[e.me]; if (!h) return '';
      const d = new Date(e.t);
      const res = e.result ? `<span class="${e.result.win ? 'res-w' : 'res-l'}">${e.result.win ? 'Перемога' : 'Поразка'}</span><br><span class="muted small">${e.result.k}/${e.result.d}/${e.result.a}</span>` : '<span class="muted small">—</span>';
      return `<div class="hist"><img src="${heroImg(h)}" alt=""><div><b>${esc(h.name)}</b> <span class="muted small">${d.toLocaleDateString('uk-UA')} ${d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}</span><br><span class="small muted">проти: ${esc(e.enemies.map(i => C.heroById[i] && C.heroById[i].name).filter(Boolean).join(', '))}</span><br><span class="small">${e.chosen ? 'Гілка: ' + BR[e.chosen] + (e.src === 'ai' ? ' (AI)' : '') : '<span class="muted">гілку не обрано</span>'}</span></div><div style="text-align:right">${res}</div></div>`;
    }).join('') || '<p class="muted small">Ще порожньо.</p>';
  }
  $('#btnCheck').onclick = async () => {
    toast('Шукаю твої останні матчі…', 8000);
    try { const n = await DH.checkResults(DH.toAccountId(cfg.steam)); toast(n ? `Оновлено матчів: ${n}` : 'Нових результатів ще нема (OpenDota оновлюється кілька хвилин після гри)', 5000); renderHistory(); }
    catch (e) { toast(e.message, 5000); }
  };

  // ---------- налаштування ----------
  function openSettings() {
    $('#sSteam').value = cfg.steam; $('#sKey').value = cfg.key; $('#sModel').value = cfg.model; $('#sAutoAI').checked = !!cfg.autoAI; $('#sLang').value = cfg.lang;
    $('#settings').hidden = false;
  }
  $('#btnSettings').onclick = openSettings;
  $('#sSave').onclick = () => {
    cfg.steam = $('#sSteam').value.trim(); cfg.key = $('#sKey').value.trim(); cfg.model = $('#sModel').value.trim(); cfg.autoAI = $('#sAutoAI').checked; cfg.lang = $('#sLang').value;
    if (cfg.steam && !DH.toAccountId(cfg.steam)) { toast('Не схоже на Steam ID'); return; }
    S.set('dh:cfg', cfg); $('#settings').hidden = true; toast('Збережено');
  };
  $('#sClearCache').onclick = () => { Object.keys(localStorage).filter(k => k.startsWith('dh:c:')).forEach(k => localStorage.removeItem(k)); toast('Кеш очищено — дані завантажаться заново'); };

  // ---------- старт ----------
  renderSlots();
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
    renderSlots(); renderHistory();
    if (!cfg.steam && !cfg.key) setTimeout(() => toast('Порада: у ⚙️ додай Steam ID і безкоштовний ключ Gemini', 5000), 800);
  }).catch(e => { $('#patch').textContent = 'немає зв’язку з OpenDota'; toast(e.message, 6000); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
