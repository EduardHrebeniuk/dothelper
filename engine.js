// Рушій: завантаження даних OpenDota, розпізнавання героїв у тексті, три збірки, Gemini.
// Працює і в браузері, і в Node (для тестів).
(function (root) {
  const DH = root.DH || (root.DH = {});
  const OD = 'https://api.opendota.com/api';
  const CDN = 'https://cdn.cloudflare.steamstatic.com';
  DH.CDN = CDN;

  // ---------- кеш ----------
  const mem = {};
  const store = {
    get(k) {
      try { if (root.localStorage) { const v = root.localStorage.getItem(k); return v ? JSON.parse(v) : null; } } catch (e) {}
      return mem[k] || null;
    },
    set(k, v) {
      try { if (root.localStorage) { root.localStorage.setItem(k, JSON.stringify(v)); return; } } catch (e) {}
      mem[k] = v;
    }
  };
  DH.store = store;

  async function getJSON(url, ttlMin, opts) {
    const ck = 'dh:c:' + url;
    if (ttlMin) {
      const c = store.get(ck);
      if (c && Date.now() - c.t < ttlMin * 60000) return c.d;
    }
    const r = await (DH.fetch || root.fetch)(url, opts);
    if (r.status === 429) throw new Error('OpenDota: забагато запитів, зачекай хвилину');
    if (!r.ok) throw new Error('OpenDota: помилка ' + r.status);
    const d = await r.json();
    return d;
  }
  async function cached(url, ttlMin, transform) {
    const ck = 'dh:c:' + url;
    const c = store.get(ck);
    if (c && Date.now() - c.t < ttlMin * 60000) return c.d;
    try {
      let d = await getJSON(url, 0);
      if (transform) d = transform(d);
      store.set(ck, { t: Date.now(), d });
      return d;
    } catch (e) {
      if (c) return c.d; // стара копія краще, ніж нічого
      throw e;
    }
  }

  // ---------- константи ----------
  DH.loadConstants = async function () {
    const [heroes, items, patches] = await Promise.all([
      cached(OD + '/constants/heroes', 720, h => Object.values(h).map(x => ({
        id: x.id, key: x.name.replace('npc_dota_hero_', ''), name: x.localized_name,
        img: x.img, icon: x.icon, roles: x.roles || [], attr: x.primary_attr, attack: x.attack_type
      }))),
      cached(OD + '/constants/items', 720, it => {
        const o = {};
        for (const [k, v] of Object.entries(it)) {
          if (k.startsWith('recipe_')) continue;
          o[k] = { key: k, id: v.id, name: v.dname || k, cost: v.cost || 0, img: v.img, comp: v.components || [], qual: v.qual || '' };
        }
        return o;
      }),
      cached(OD + '/constants/patch', 720, p => p.slice(-3))
    ]);
    const C = { heroes, items, patch: patches[patches.length - 1], heroById: {}, heroByKey: {}, itemById: {} };
    heroes.sort((a, b) => a.name.localeCompare(b.name));
    for (const h of heroes) { C.heroById[h.id] = h; C.heroByKey[h.key] = h; }
    for (const it of Object.values(items)) C.itemById[it.id] = it;
    DH.C = C;
    buildHeroIndex(C);
    return C;
  };

  // ---------- розпізнавання назв героїв ----------
  const CYR = { 'а':'a','б':'b','в':'v','г':'g','ґ':'g','д':'d','е':'e','є':'e','ж':'zh','з':'z','и':'i','і':'i','ї':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ь':'','ю':'iu','я':'ia','ы':'i','э':'e','ё':'e','ъ':'',"'":'','’':'','ʼ':'' };
  function phon(s) {
    s = String(s).toLowerCase();
    let o = '';
    for (const ch of s) o += (CYR[ch] !== undefined ? CYR[ch] : ch);
    o = o.replace(/dge/g, 'dzh').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/qu/g, 'kv').replace(/x/g, 'ks')
      .replace(/w/g, 'v').replace(/y/g, 'i').replace(/j/g, 'dzh').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k')
      .replace(/th/g, 't').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/[^a-z0-9 ]/g, ' ')
      .replace(/(.)\1+/g, '$1').replace(/\s+/g, ' ').trim();
    return o;
  }
  DH.phon = phon;
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function sim(a, b) { return 1 - lev(a, b) / Math.max(a.length, b.length); }

  function buildHeroIndex(C) {
    const idx = [];
    for (const h of C.heroes) {
      const forms = new Set([h.name, h.key.replace(/_/g, ' '), ...(DH.ALIASES[h.key] || [])]);
      for (const f of forms) {
        const p = phon(f); if (!p) continue;
        idx.push({ h, p, ps: p.replace(/ /g, ''), short: p.replace(/ /g, '').length <= 3 });
      }
    }
    C.heroIndex = idx;
  }
  // Знайти героя за фрагментом тексту
  DH.matchHero = function (text) {
    const C = DH.C; const p = phon(text); const ps = p.replace(/ /g, '');
    if (!ps) return null;
    let best = null, bs = 0;
    for (const e of C.heroIndex) {
      let s;
      if (e.short || ps.length <= 3) s = (e.ps === ps) ? 1 : 0;
      else s = Math.max(sim(ps, e.ps), e.ps.startsWith(ps) && ps.length >= 4 ? 0.86 : 0);
      if (s > bs) { bs = s; best = e.h; }
    }
    return bs >= 0.78 ? { hero: best, score: bs } : null;
  };
  // Пошук для поля вводу (підказки)
  DH.searchHeroes = function (q) {
    const C = DH.C; const ps = phon(q).replace(/ /g, '');
    if (!ps) return C.heroes.slice();
    const sc = new Map();
    for (const e of C.heroIndex) {
      let s = 0;
      if (e.ps.startsWith(ps)) s = 2; else if (e.ps.includes(ps)) s = 1.5; else if (ps.length >= 4) s = sim(ps, e.ps);
      if (s > (sc.get(e.h) || 0)) sc.set(e.h, s);
    }
    return [...sc.entries()].filter(([, s]) => s >= 0.7).sort((a, b) => b[1] - a[1]).map(([h]) => h);
  };

  const STOP = new Set(['i','ia','ta','z','ze','u','v','na','a','ale','ne','mi','nas','them','and','the','with','pro','vid','do','shche','teper','tam','tut','grau','grav']);
  // Розбір фрази: "я інвокер, з нами пудж і ліон, проти ам, ліна"
  DH.parseLineup = function (text) {
    const out = { me: null, allies: [], enemies: [], unknown: [] };
    const words = String(text).toLowerCase().replace(/[,.;:!?\n]/g, ' , ').split(/\s+/).filter(Boolean);
    let mode = 'me';
    const markers = [
      [/^(проти|вороги|ворог|vs|against|enemy|enemies|опоненти|суперники|у них|в них)$/, 'enemies'],
      [/^(союзники|союзник|allies|ally|team|команда|нами|нас|we)$/, 'allies'],
      [/^(я|мій|моя|граю|me|my|i|мене)$/, 'me']
    ];
    const used = new Set();
    const push = (h) => {
      if (used.has(h.id)) return; used.add(h.id);
      if (mode === 'me' && !out.me) { out.me = h; mode = 'allies'; return; }
      if (mode === 'enemies') { if (out.enemies.length < 5) out.enemies.push(h); }
      else if (out.allies.length < 4) out.allies.push(h);
      else if (out.enemies.length < 5) out.enemies.push(h);
    };
    for (let i = 0; i < words.length;) {
      const w = words[i];
      if (w === ',') { i++; continue; }
      if (w === 'у' || w === 'в') { if (/^(них)$/.test(words[i + 1] || '')) { mode = 'enemies'; i += 2; continue; } if (/^(нас)$/.test(words[i + 1] || '')) { mode = 'allies'; i += 2; continue; } }
      let mk = null; for (const [re, m] of markers) if (re.test(w)) mk = m;
      if (mk) { mode = mk === 'me' ? (out.me ? mode : 'me') : mk; i++; continue; }
      let found = null, len = 0;
      for (let n = 3; n >= 1; n--) {
        if (i + n > words.length) continue;
        const seg = words.slice(i, i + n); if (seg.includes(',')) continue;
        if (seg.some(x => STOP.has(phon(x)) || markers.some(([re]) => re.test(x)))) continue;
        const m = DH.matchHero(seg.join(' '));
        if (m && (!found || m.score > found.score + 0.12)) { found = m; len = n; }
        if (found && found.score >= 0.95) break;
      }
      if (found && !(len === 1 && STOP.has(phon(w)))) { push(found.hero); i += len; }
      else { if (phon(w).length > 2 && !STOP.has(phon(w))) out.unknown.push(w); i++; }
    }
    return out;
  };

  // ---------- дані для аналізу ----------
  DH.fetchHeroData = async function (heroId) {
    const [pop, mu, stats] = await Promise.all([
      cached(`${OD}/heroes/${heroId}/itemPopularity`, 720),
      cached(`${OD}/heroes/${heroId}/matchups`, 1440),
      cached(`${OD}/heroStats`, 720, a => a.map(h => { const o = { id: h.id }; for (let b = 1; b <= 8; b++) { o['p' + b] = h[b + '_pick'] || 0; o['w' + b] = h[b + '_win'] || 0; } return o; })).catch(() => null)
    ]);
    return { pop, matchups: mu, heroStats: stats };
  };
  DH.toAccountId = function (s) {
    s = String(s || '').trim(); const m = s.match(/\d{5,20}/); if (!m) return null;
    let n = BigInt(m[0]); const base = 76561197960265728n; if (n > base) n -= base; return n.toString();
  };
  DH.fetchPlayerData = async function (acc, heroId) {
    if (!acc) return null;
    const proj = ['item_0','item_1','item_2','item_3','item_4','item_5','radiant_win','player_slot','start_time'].map(p => 'project=' + p).join('&');
    const [profile, heroes, matches] = await Promise.all([
      cached(`${OD}/players/${acc}`, 360).catch(() => null),
      cached(`${OD}/players/${acc}/heroes`, 60).catch(() => null),
      cached(`${OD}/players/${acc}/matches?hero_id=${heroId}&limit=100&${proj}`, 60).catch(() => null)
    ]);
    const itemStats = {};
    let gamesOnHero = 0, winsOnHero = 0;
    if (Array.isArray(matches)) {
      for (const m of matches) {
        const win = (m.player_slot < 128) === !!m.radiant_win;
        gamesOnHero++; if (win) winsOnHero++;
        const seen = new Set();
        for (let i = 0; i < 6; i++) {
          const it = DH.C.itemById[m['item_' + i]]; if (!it || seen.has(it.key)) continue; seen.add(it.key);
          const s = itemStats[it.key] || (itemStats[it.key] = { g: 0, w: 0 }); s.g++; if (win) s.w++;
        }
      }
    }
    const vs = {};
    let heroRow = null;
    if (Array.isArray(heroes)) for (const r of heroes) {
      vs[+r.hero_id] = { g: r.against_games || 0, w: r.against_win || 0, wg: r.with_games || 0, ww: r.with_win || 0 };
      if (+r.hero_id === +heroId) heroRow = r;
    }
    return {
      profile, rankTier: profile && profile.rank_tier, name: profile && profile.profile && profile.profile.personaname,
      onHero: heroRow ? { g: heroRow.games, w: heroRow.win } : { g: gamesOnHero, w: winsOnHero },
      recent: { g: gamesOnHero, w: winsOnHero }, itemStats, vs
    };
  };

  // ---------- аналіз загроз ----------
  DH.threats = function (enemyIds) {
    const C = DH.C, T = DH.TAGS;
    const w = { magic: 0, phys: 0, invis: 0, illusions: 0, heal: 0, evasion: 0, disable: 0, passive: 0, escape: 0 };
    const who = {}; Object.keys(w).forEach(k => who[k] = []);
    const add = (k, v, h) => { w[k] += v; if (v >= 0.5 && !who[k].includes(h.name)) who[k].push(h.name); };
    const pierce = [];
    for (const id of enemyIds) {
      const h = C.heroById[id]; if (!h) continue;
      const pr = DH.PROFILE[h.key] || [0, 0, 0];
      const tot = pr[0] + pr[1] + pr[2] + 0.5;
      const magicShare = pr[0] / tot;
      const isPhysCarry = T.physCarry.includes(h.key) || (h.roles.includes('Carry') && h.attr === 'agi');
      add('magic', magicShare * (h.roles.includes('Nuker') ? 1.3 : 1) * (isPhysCarry ? 0.6 : 1), h);
      if (isPhysCarry) add('phys', h.roles.includes('Carry') ? 1.2 : 0.8, h);
      if (T.invis.includes(h.key)) add('invis', 1, h);
      if (T.illusions.includes(h.key)) add('illusions', 1, h);
      if (T.summons.includes(h.key)) add('illusions', 0.6, h);
      if (T.heal.includes(h.key)) add('heal', 1, h);
      if (T.evasion.includes(h.key)) add('evasion', 1, h);
      let dis = (h.roles.includes('Disabler') ? 0.6 : 0) + (T.silence.includes(h.key) ? 0.8 : 0) + (T.hex.includes(h.key) ? 1 : 0);
      if (dis) add('disable', dis, h);
      if (T.passive.includes(h.key)) add('passive', 1, h);
      if (h.roles.includes('Escape')) add('escape', 0.7, h);
      if (T.bkbPierce[h.key]) pierce.push({ hero: h.name, spell: T.bkbPierce[h.key] });
    }
    const thr = { magic: 1.6, phys: 1, invis: 1, illusions: 1, heal: 1, evasion: 1, disable: 2, passive: 1, escape: 1.4 };
    const list = [];
    for (const k of Object.keys(w)) {
      if (w[k] >= thr[k]) list.push({ key: k, label: DH.COUNTERS[k].label, weight: +(w[k] / thr[k]).toFixed(2), heroes: who[k] });
    }
    list.sort((a, b) => b.weight - a.weight);
    return { list, raw: w, pierce };
  };

  // ---------- збірки ----------
  const PH = [['start', 'start_game_items'], ['early', 'early_game_items'], ['mid', 'mid_game_items'], ['late', 'late_game_items']];
  DH.PHASE_NAMES = { start: 'Старт', early: 'Рання гра', mid: 'Мідгейм', late: 'Пізня гра' };

  function popLists(pop) {
    const C = DH.C; const res = {}; const total = {};
    for (const [ph, src] of PH) {
      const arr = [];
      for (const [k, c] of Object.entries((pop && pop[src]) || {})) {
        const it = /^\d+$/.test(k) ? C.itemById[k] : C.items[k];
        if (!it || it.cost <= 0) continue;
        arr.push({ it, c });
      }
      arr.sort((a, b) => b.c - a.c);
      res[ph] = arr;
    }
    // частка предмета серед усіх покупок у мід/лейт фазах
    let sum = 0; const share = {};
    for (const ph of ['early', 'mid', 'late']) for (const x of res[ph]) { sum += x.c; share[x.it.key] = (share[x.it.key] || 0) + x.c; }
    for (const k in share) share[k] /= (sum || 1);
    res.share = share;
    return res;
  }
  function allComponents(key, seen) {
    const C = DH.C; seen = seen || new Set();
    const it = C.items[key]; if (!it) return seen;
    for (const c of it.comp) { if (!seen.has(c)) { seen.add(c); allComponents(c, seen); } }
    return seen;
  }
  function entry(it, why, extra) {
    return Object.assign({ key: it.key, name: it.name, cost: it.cost, img: it.img, why: why || '' }, extra || {});
  }
  function personalNote(ps, key) {
    const s = ps && ps.itemStats && ps.itemStats[key];
    if (!s || s.g < 3) return null;
    return { g: s.g, w: s.w, wr: s.w / s.g };
  }
  function pruneComponents(phases, order) {
    // прибрати предмети, які є компонентами іншого предмета в цій самій або пізнішій фазі
    for (let i = 0; i < order.length; i++) {
      const later = order.slice(i).flatMap(p => phases[p]);
      const comps = new Set(); later.forEach(e => allComponents(e.key, comps));
      if (phases[order[i]].length > 2) phases[order[i]] = phases[order[i]].filter(e => !comps.has(e.key) || phases[order[i]].length <= 2);
    }
  }

  DH.isCore = function (hero, pos) {
    if (pos) return pos <= 3;
    return hero.roles.includes('Carry') || !hero.roles.includes('Support');
  };

  DH.makeBuilds = function (ctx) {
    const C = DH.C, cons = new Set(DH.CONSUMABLES);
    const me = C.heroById[ctx.me];
    const core = DH.isCore(me, ctx.pos);
    const L = popLists(ctx.pop);
    const ps = ctx.player;
    const thr = ctx.threats || DH.threats(ctx.enemies);
    const used = new Set();
    const score = (x) => { const p = personalNote(ps, x.it.key); return x.c * (1 + (p ? (p.wr - 0.5) * 1.2 * Math.min(p.g, 10) / 10 : 0)); };

    // --- класична ---
    const classic = { start: [], early: [], mid: [], late: [] };
    let gold = 0;
    for (const x of L.start) { if (classic.start.length >= 6) break; if (gold + x.it.cost > 650) continue; gold += x.it.cost; classic.start.push(entry(x.it, 'популярний старт')); }
    const pick = (ph, n) => {
      const arr = L[ph].filter(x => !cons.has(x.it.key) && !used.has(x.it.key) && x.it.qual !== 'component' || (ph === 'early' && !cons.has(x.it.key) && !used.has(x.it.key) && x.it.cost >= 400))
        .map(x => ({ x, s: score(x) })).sort((a, b) => b.s - a.s).slice(0, n);
      for (const { x } of arr) {
        used.add(x.it.key);
        const p = personalNote(ps, x.it.key);
        const share = Math.round((L.share[x.it.key] || 0) * 1000) / 10;
        classic[ph].push(entry(x.it, `береться часто (${share}% покупок)` + (p ? ` · твої ігри: ${p.w}/${p.g} перемог` : ''), { personal: p }));
      }
    };
    pick('early', 5); pick('mid', 5); pick('late', 4);
    pruneComponents(classic, ['early', 'mid', 'late']);
    ['early', 'mid', 'late'].forEach(p => classic[p] = classic[p].slice(0, p === 'late' ? 3 : 4));
    const classicKeys = new Set(Object.values(classic).flat().map(e => e.key));

    // --- контр-предмети ---
    const cand = {};
    for (const t of thr.list) {
      for (const [key, r, why] of DH.COUNTERS[t.key].items) {
        const it = C.items[key]; if (!it || it.cost <= 0) continue;
        const share = L.share[key] || 0;
        let fit = share > 0 ? 1 + Math.min(share * 25, 2) : (r === 'any' || (r === 'core') === core ? 0.6 : 0.15);
        const sc = t.weight * fit;
        const c = cand[key] || (cand[key] = { it, s: 0, why: [], share, against: new Set() });
        c.s += sc; c.why.push(why); t.heroes.forEach(h => c.against.add(h));
      }
    }
    const candList = Object.values(cand).sort((a, b) => b.s - a.s);
    const cEntry = (c, prefix) => entry(c.it, (prefix || '') + [...new Set(c.why)].join('; ') + (c.against.size ? ` (проти: ${[...c.against].slice(0, 3).join(', ')})` : ''), { counter: true, personal: personalNote(ps, c.it.key) });

    // --- захисна ---
    const defensive = { start: classic.start.slice(), early: classic.early.slice(0, 3), mid: [], late: [] };
    const cheapDetect = candList.filter(c => ['dust', 'ward_sentry'].includes(c.it.key));
    cheapDetect.slice(0, 1).forEach(c => defensive.early.push(cEntry(c)));
    const bigCounters = candList.filter(c => c.it.cost >= 1000 && (c.share > 0 || c.s >= 0.9));
    const midC = bigCounters.filter(c => c.it.cost <= 4600).slice(0, 2);
    const used2 = new Set(midC.map(c => c.it.key));
    defensive.mid = [classic.mid[0], ...midC.map(c => cEntry(c))].filter(Boolean);
    if (defensive.mid.length < 3 && classic.mid[1]) defensive.mid.push(classic.mid[1]);
    const lateC = bigCounters.filter(c => !used2.has(c.it.key)).slice(0, 2);
    defensive.late = [...lateC.map(c => cEntry(c)), classic.late[0]].filter(Boolean);
    if (!thr.list.length) { defensive.mid = classic.mid.slice(); defensive.late = classic.late.slice(); }
    // дедуплікація
    const dd = new Set(); for (const p of ['early', 'mid', 'late']) defensive[p] = defensive[p].filter(e => !dd.has(e.key) && dd.add(e.key));

    // --- експеримент ---
    const exp = { start: classic.start.slice(), early: classic.early.slice(0, 3), mid: [], late: [] };
    const rare = [];
    for (const ph of ['mid', 'late']) for (const x of L[ph]) {
      const sh = L.share[x.it.key] || 0;
      if (cons.has(x.it.key) || classicKeys.has(x.it.key) || x.it.cost < 1500 || x.it.qual === 'component') continue;
      if (sh < 0.004 || sh > 0.06) continue;
      const p = personalNote(ps, x.it.key);
      const cs = cand[x.it.key] ? cand[x.it.key].s : 0;
      rare.push({ it: x.it, s: cs * 2 + (p ? (p.wr - 0.5) * 3 : 0) + sh * 10, sh, p, cs });
    }
    const uniq = new Map(); rare.sort((a, b) => b.s - a.s).forEach(r => { if (!uniq.has(r.it.key)) uniq.set(r.it.key, r); });
    let expItems = [...uniq.values()].slice(0, 3).map(r => entry(r.it,
      `рідкісний вибір (${(r.sh * 100).toFixed(1)}% покупок)` + (r.cs ? `, але б'є по слабкостях ворогів: ${cand[r.it.key].why[0]}` : '') + (r.p ? ` · твої ігри: ${r.p.w}/${r.p.g}` : ''), { exp: true, personal: r.p }));
    // якщо мало рідкісних — додати контр-предмети, нетипові для героя
    if (expItems.length < 3) {
      const odd = candList.filter(c => c.share === 0 && c.it.cost >= 1500 && !expItems.find(e => e.key === c.it.key)).slice(0, 3 - expItems.length);
      expItems = expItems.concat(odd.map(c => cEntry(c, 'нетипово для героя, але: ')));
    }
    exp.mid = [classic.mid[0], expItems[0]].filter(Boolean);
    exp.late = [expItems[1], expItems[2], classic.late[0]].filter(Boolean);
    const de = new Set(); for (const p of ['early', 'mid', 'late']) exp[p] = exp[p].filter(e => !de.has(e.key) && de.add(e.key));

    return { core, threats: thr, builds: { classic, defensive, experimental: exp } };
  };

  DH.matchupInfo = function (ctx) {
    const C = DH.C; const res = [];
    const mu = {}; for (const r of (ctx.matchups || [])) mu[+r.hero_id] = r;
    for (const id of ctx.enemies) {
      const h = C.heroById[id]; if (!h) continue;
      const r = mu[id]; const v = ctx.player && ctx.player.vs[id];
      res.push({ hero: h, g: r ? r.games_played : 0, wr: r && r.games_played ? r.wins / r.games_played : null, my: v && v.g ? { g: v.g, wr: v.w / v.g } : null });
    }
    return res.sort((a, b) => (a.wr ?? 0.5) - (b.wr ?? 0.5));
  };
  DH.rankName = function (rt) {
    if (!rt) return null; const n = ['', 'Herald', 'Guardian', 'Crusader', 'Archon', 'Legend', 'Ancient', 'Divine', 'Immortal'][Math.floor(rt / 10)] || '';
    return n + (rt % 10 ? ' ' + (rt % 10) : '');
  };
  DH.heroWinrate = function (heroStats, heroId, rankTier) {
    if (!heroStats) return null; const r = heroStats.find(h => h.id === +heroId); if (!r) return null;
    const b = rankTier ? Math.min(8, Math.max(1, Math.floor(rankTier / 10))) : null;
    if (b && r['p' + b]) return { wr: r['w' + b] / r['p' + b], g: r['p' + b], bracket: b };
    let p = 0, w = 0; for (let i = 1; i <= 8; i++) { p += r['p' + i]; w += r['w' + i]; } return p ? { wr: w / p, g: p } : null;
  };

  // ---------- Gemini ----------
  DH.MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  DH.gemini = async function (key, parts, model) {
    const models = model ? [model, ...DH.MODELS.filter(m => m !== model)] : DH.MODELS;
    let lastErr;
    for (const m of models) {
      const r = await (DH.fetch || root.fetch)(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } })
      });
      if (r.status === 404) { lastErr = new Error('Модель ' + m + ' недоступна'); continue; }
      if (r.status === 429) throw new Error('Безкоштовний ліміт Gemini вичерпано — зачекай хвилину (або до завтра)');
      if (r.status === 400 || r.status === 403) { const t = await r.text(); throw new Error('Gemini відхилив запит (перевір ключ): ' + t.slice(0, 160)); }
      if (!r.ok) { lastErr = new Error('Gemini: помилка ' + r.status); continue; }
      const d = await r.json();
      const txt = ((d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
      try { return JSON.parse(txt.replace(/^```json|```$/g, '').trim()); } catch (e) { throw new Error('Gemini повернув незрозумілу відповідь'); }
    }
    throw lastErr || new Error('Gemini недоступний');
  };
  const names = () => DH.C.heroes.map(h => h.name).join(', ');
  const byName = (n) => { if (!n) return null; const C = DH.C; const e = C.heroes.find(h => h.name.toLowerCase() === String(n).toLowerCase()); return e || (DH.matchHero(n) || {}).hero || null; };
  DH.heroByName = byName;

  DH.aiParseText = async function (key, text, model) {
    const j = await DH.gemini(key, [{ text:
`Користувач описує матч Dota 2 (може бути українською, сленгом, з помилками розпізнавання голосу).
Визнач: якого героя грає він сам (me), союзників (allies, до 4) та ворогів (enemies, до 5).
Використовуй ТІЛЬКИ точні назви з цього списку: ${names()}
Якщо героя не вдалося визначити — не вигадуй.
Відповідь — JSON: {"me": "назва або null", "allies": [..], "enemies": [..]}
Текст: """${text}"""` }], model);
    return { me: byName(j.me), allies: (j.allies || []).map(byName).filter(Boolean), enemies: (j.enemies || []).map(byName).filter(Boolean) };
  };

  DH.aiParsePhoto = async function (key, b64, mime, model) {
    const j = await DH.gemini(key, [
      { text:
`Це фото або скріншот екрана Dota 2 (верхня панель з портретами героїв, екран драфту, завантаження або таблиця рахунку).
Визнач 10 героїв: команда Radiant (зліва / зелена) і команда Dire (справа / червона), по порядку зліва направо.
Використовуй ТІЛЬКИ точні назви з цього списку: ${names()}
Якщо портрет не впізнаєш — пиши null на його місці.
Відповідь — JSON: {"radiant": [5 назв або null], "dire": [5 назв або null]}` },
      { inline_data: { mime_type: mime, data: b64 } }
    ], model);
    return { radiant: (j.radiant || []).map(byName), dire: (j.dire || []).map(byName) };
  };

  DH.aiBuilds = async function (key, ctx, res, model) {
    const C = DH.C; const me = C.heroById[ctx.me];
    const hn = ids => ids.map(i => C.heroById[i] && C.heroById[i].name).filter(Boolean).join(', ');
    const fmt = b => Object.entries(b).map(([p, a]) => `${DH.PHASE_NAMES[p]}: ${a.map(e => e.name).join(', ')}`).join(' | ');
    const ps = ctx.player;
    const allowed = new Set();
    const L = ctx.pop || {};
    for (const [, src] of PH) for (const k of Object.keys(L[src] || {})) { const it = /^\d+$/.test(k) ? C.itemById[k] : C.items[k]; if (it && it.cost > 0) allowed.add(it.name); }
    for (const t of Object.values(DH.COUNTERS)) for (const [k] of t.items) if (C.items[k] && C.items[k].cost > 0) allowed.add(C.items[k].name);
    const mu = DH.matchupInfo(ctx).map(m => `${m.hero.name}: ${m.wr != null ? (m.wr * 100).toFixed(0) + '%' : '?'}${m.my ? ` (особисто ${m.my.g} ігор, ${(m.my.wr * 100).toFixed(0)}%)` : ''}`).join('; ');
    const prompt =
`Ти — тренер з Dota 2. Патч ${C.patch ? C.patch.name : 'поточний'}. Гравець погано знається на предметах, поясни просто.
Мій герой: ${me.name} (${res.core ? 'кор' : 'саппорт'}${ctx.pos ? ', позиція ' + ctx.pos : ''}).
Союзники: ${hn(ctx.allies) || 'невідомо'}. Вороги: ${hn(ctx.enemies)}.
Загрози ворогів (автоаналіз): ${res.threats.list.map(t => t.label + ' — ' + t.heroes.join(', ')).join('; ') || 'нічого особливого'}.
BKB не врятує від: ${res.threats.pierce.map(p => p.hero + ' (' + p.spell + ')').join(', ') || '—'}.
Вінрейт мого героя проти ворогів (OpenDota): ${mu}.
${ps ? `Мої ігри на цьому герої: ${ps.onHero.g}, перемог ${ps.onHero.w}.` : ''}
Чернетки збірок за статистикою:
Класична: ${fmt(res.builds.classic)}
Захисна: ${fmt(res.builds.defensive)}
Експеримент: ${fmt(res.builds.experimental)}

Покращ три збірки під цей конкретний матч. Використовуй ТІЛЬКИ предмети з цього списку (точні назви англійською): ${[...allowed].join(', ')}.
- classic: надійна стандартна збірка.
- defensive: щоб вижити й нейтралізувати найнебезпечніших ворогів.
- experimental: нестандартна, але логічна ідея, яка може спрацювати саме в цьому матчі.
Для кожного предмета дай коротку причину українською (до 12 слів).
Також дай 3–5 коротких порад на матч українською (кого боятися, на що звернути увагу, коли купувати ключовий предмет).
Відповідь — JSON:
{"classic":{"early":[{"item":"","why":""}],"mid":[...],"late":[...],"idea":""},"defensive":{...},"experimental":{...},"tips":["..."]}`;
    const j = await DH.gemini(key, [{ text: prompt }], model);
    const findItem = (n) => {
      if (!n) return null; const l = String(n).toLowerCase().trim();
      return Object.values(C.items).find(i => i.cost > 0 && i.name.toLowerCase() === l) || Object.values(C.items).find(i => i.cost > 0 && sim(phon(i.name), phon(n)) > 0.85) || null;
    };
    const out = {};
    for (const b of ['classic', 'defensive', 'experimental']) {
      const src = j[b] || {}; const ph = { start: res.builds[b].start.slice() };
      for (const p of ['early', 'mid', 'late']) ph[p] = (src[p] || []).map(x => { const it = findItem(x.item || x); return it ? entry(it, x.why || '', { personal: personalNote(ps, it.key), ai: true }) : null; }).filter(Boolean);
      out[b] = { phases: ph, idea: src.idea || '' };
    }
    return { builds: out, tips: Array.isArray(j.tips) ? j.tips.slice(0, 6) : [] };
  };

  // ---------- історія та результати ----------
  DH.history = {
    all() { return store.get('dh:history') || []; },
    save(a) { store.set('dh:history', a.slice(0, 60)); },
    add(e) { const a = this.all(); a.unshift(e); this.save(a); return e; },
    update(id, patch) { const a = this.all(); const e = a.find(x => x.id === id); if (e) Object.assign(e, patch); this.save(a); return e; }
  };
  DH.checkResults = async function (acc) {
    if (!acc) throw new Error('Вкажи Steam ID у налаштуваннях');
    try { await (DH.fetch || root.fetch)(`${OD}/players/${acc}/refresh`, { method: 'POST' }); } catch (e) {}
    const recent = await getJSON(`${OD}/players/${acc}/recentMatches`, 0);
    const a = DH.history.all(); let n = 0;
    for (const e of a) {
      if (e.result) continue;
      const m = recent.find(m => +m.hero_id === +e.me && m.start_time * 1000 > e.t - 3 * 3600e3 && m.start_time * 1000 < e.t + 2 * 3600e3);
      if (m) { e.result = { win: (m.player_slot < 128) === !!m.radiant_win, k: m.kills, d: m.deaths, a: m.assists, id: m.match_id, dur: m.duration }; n++; }
    }
    DH.history.save(a);
    return n;
  };
  DH.branchStats = function () {
    const s = { classic: { g: 0, w: 0 }, defensive: { g: 0, w: 0 }, experimental: { g: 0, w: 0 }, none: { g: 0, w: 0 } };
    for (const e of DH.history.all()) if (e.result) { const b = s[e.chosen || 'none']; b.g++; if (e.result.win) b.w++; }
    return s;
  };

  if (typeof module !== 'undefined') module.exports = DH;
})(typeof window !== 'undefined' ? window : globalThis);
