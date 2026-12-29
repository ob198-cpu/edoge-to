/* 友達との対戦: 部屋・つなぎ方・進行係。画面は ui.js が描く。
   部屋を作った人のブラウザが進行係になり、友達のブラウザとは直接つなぐ。
   仲介サーバー（PeerJS の無料サーバー）は、部屋の番号から相手を見つけるときに使う。 */
window.Net = (() => {
  'use strict';
  const E = window.Engine, V = window.HOSHI_V || 0, Q = location.search, PRE = 'mk7q-', MAX = 8, SITE = 'https://ob198-cpu.github.io/edoge-to/';
  const port = (/[?&]sig=(\d{4,5})(&|$)/.exec(Q) || [])[1];   // 確かめるときだけ使う: この機械の中の仲介サーバー
  const SIG = port ? `ws://127.0.0.1:${port}/peerjs` : 'wss://0.peerjs.com/peerjs';
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];   // 自分の回線の番号を調べるだけ。中継はしない
  const ok = !!window.RTCPeerConnection && !!window.WebSocket && (location.protocol === 'file:' || /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname));
  const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, x => 'abcdefghijkmnpqrstuvwxyz23456789'[x & 31]).join(''); };
  const rndInt = () => { const a = new Int32Array(1); crypto.getRandomValues(a); return a[0] || 1; };
  const newCode = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(10000 + a[0] % 90000); };
  const cleanName = s => Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, '').trim()).slice(0, 8).join('');
  const plain = o => JSON.parse(JSON.stringify(o)), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const H = { draw() {}, caps() {}, state() {}, night() {}, fix() {}, final() {}, stop() {}, bye() {}, snap() { return null; } };   // ui.js が入れる

  /* ---------- 仲介サーバー ---------- */
  function Signal(id, tok, on) {
    let w = null, hb = 0, lim = 0, tm = 0, tries = 0, dead = false, up = false;
    function go() {
      clearTimeout(tm); if (dead) return; let taken = false; const s = w = new WebSocket(`${SIG}?key=peerjs&id=${id}&token=${tok}&version=1.5.4`);
      lim = setTimeout(() => { if (s === w && !up) s.close(); }, 15000);
      s.onmessage = e => {
        if (s !== w || dead) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (!m) return;
        if (m.type === 'OPEN') { up = true; tries = 0; clearTimeout(lim); clearInterval(hb); hb = setInterval(() => { if (s.readyState === 1) s.send('{"type":"HEARTBEAT"}'); }, 5000); if (on.open) on.open(); }
        else if (m.type === 'ID-TAKEN') { taken = true; if (on.taken) on.taken(); }
        else if (on.msg) on.msg(m);
      };
      s.onclose = () => { if (s !== w) return; clearInterval(hb); clearTimeout(lim); up = false; if (dead) return; if (on.down) on.down(taken); tm = setTimeout(go, Math.min(9000, 700 * Math.pow(1.7, tries++))); };
    }
    go();
    return {
      send(type, dst, payload) { if (w && w.readyState === 1) { w.send(JSON.stringify({ type: type, payload: payload, dst: dst })); return true; } return false; },
      again() { if (dead) return; const s = w; w = null; up = false; clearInterval(hb); clearTimeout(lim); tries = 0; try { s.close(); } catch (e) { /* もう閉じている */ } go(); },
      stop() { if (dead) return; dead = true; clearInterval(hb); clearTimeout(lim); clearTimeout(tm); try { w.close(); } catch (e) { /* もう閉じている */ } },
      get up() { return up; }
    };
  }

  /* ---------- 1本の線（相手のブラウザとの通信） ---------- */
  function Line(sig, peer, k, on) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), hold = []; let dc = null, set = false, gone = false, last = Date.now(), buf = '', beat = 0;
    const tell = (t, o) => sig.send(t, peer, Object.assign({ type: 'data', connectionId: k }, o));
    const end = why => { if (gone) return; gone = true; clearInterval(beat); clearTimeout(lim); try { if (dc) dc.close(); } catch (e) { /* 閉じている */ } setTimeout(() => { try { pc.close(); } catch (e) { /* 閉じている */ } }, 200); on.end(why); };
    const lim = setTimeout(() => end('slow'), 30000);
    pc.onicecandidate = e => { if (e.candidate && !gone) tell('CANDIDATE', { candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end('failed'); };
    const use = d => {
      dc = d;
      d.onopen = () => { if (gone) return; clearTimeout(lim); last = Date.now(); beat = setInterval(() => { if (Date.now() - last > 15000) end('silent'); else me.send({ t: '.' }); }, 3000); on.open(); };
      d.onclose = () => end('closed');
      d.onmessage = e => {
        last = Date.now(); const s = String(e.data); buf += s.slice(1); if (buf.length > 3e6) return end('big'); if (s[0] === '1') return;
        let m = null; try { m = JSON.parse(buf); } catch (x) { m = null; } buf = ''; if (m && typeof m === 'object' && typeof m.t === 'string' && m.t !== '.') on.msg(m);
      };
    };
    const flush = () => { set = true; hold.splice(0).forEach(c => pc.addIceCandidate(c).catch(() => {})); };
    const me = {
      seat: -1,
      call() { use(pc.createDataChannel(k, { ordered: true })); pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => tell('OFFER', { sdp: { type: 'offer', sdp: pc.localDescription.sdp }, label: k, reliable: true, serialization: 'json' })).catch(() => end('failed')); },
      take(m) {
        const p = m.payload; if (gone || !p || typeof p !== 'object') return;
        if (m.type === 'OFFER' && p.sdp) { pc.ondatachannel = e => use(e.channel); pc.setRemoteDescription(p.sdp).then(() => { flush(); return pc.createAnswer(); }).then(a => pc.setLocalDescription(a)).then(() => tell('ANSWER', { sdp: { type: 'answer', sdp: pc.localDescription.sdp } })).catch(() => end('failed')); }
        else if (m.type === 'ANSWER' && p.sdp) pc.setRemoteDescription(p.sdp).then(flush).catch(() => end('failed'));
        else if (m.type === 'CANDIDATE' && p.candidate) { if (set) pc.addIceCandidate(p.candidate).catch(() => {}); else hold.push(p.candidate); }
      },
      send(o) {   // 長い物は分けて送る。1つ目の文字が 1 なら、まだ続く
        if (gone || !dc || dc.readyState !== 'open') return false;
        const s = JSON.stringify(o).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
        try { for (let i = 0; i < s.length; i += 12000) dc.send((i + 12000 < s.length ? '1' : '0') + s.slice(i, i + 12000)); } catch (e) { end('failed'); return false; } return true;
      },
      close() { setTimeout(() => end('closed'), 150); },   // 最後の1通が届いてから閉じる
      cut() { end('cut'); }
    };
    return me;
  }

  /* 届いた対戦の中身に、おかしな文字がまじっていないか */
  function safeState(S) {
    let left = 200000, bad = false;
    const walk = (o, d) => {
      if (bad || --left < 0 || d > 14) { bad = true; return; }
      if (typeof o === 'string') { if (o.length > 40 || /[<>&"'`]/.test(o)) bad = true; }
      else if (typeof o === 'number') { if (!isFinite(o)) bad = true; }
      else if (Array.isArray(o)) o.forEach(x => walk(x, d + 1));
      else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (!/^[A-Za-z0-9_:.,-]{1,30}$/.test(k)) bad = true; walk(o[k], d + 1); });
    };
    walk(S, 0);
    return !bad && !!S && Array.isArray(S.players) && S.players.length === 8 && S.players.every((p, i) => p && p.idx === i && has(E.CAPTAINS, p.cap)) && Number.isInteger(S.turn);
  }

  /* ---------- 進行係（部屋を作った人のブラウザで動く） ---------- */
  /* 開始コイン [人, コンピューター]。知らない形や、範囲の外の数は、ふつうの枚数に直す */
  const coins = w => [0, 1].map(i => { const n = Math.floor(+(Array.isArray(w) ? w[i] : 0)); return n > E.PURSE ? Math.min(E.PURSE_MAX, n) : E.PURSE; });
  function serve(st, save) {
    const L = []; const at = i => L.find(l => l.seat === i);
    const playing = () => st.phase === 'play', living = i => !!st.S && i < st.S.seats && st.S.players[i].alive;
    const room = i => ({ t: 'room', you: i, phase: st.phase, level: st.level, cards: st.cards || 0, purse: coins(st.purse), turn: st.S ? st.S.turn : 0, seats: st.seats.map((x, k) => ({ name: x.name, on: !!at(k), bot: !!x.bot, left: !!x.left, away: !!x.away, alive: living(k), ready: st.phase === 'caps' ? !!x.cap : playing() ? !!st.packs[k] : false })) });
    const cast = () => { save(); L.slice().forEach(l => { if (l.seat >= 0) l.send(room(l.seat)); }); };
    const all = o => L.slice().forEach(l => { if (l.seat >= 0) l.send(typeof o === 'function' ? o(l.seat) : o); });
    const uniq = (n, i) => { let a = n || `旅人${i + 1}`, k = 2; while (st.seats.some((x, j) => j !== i && x.name === a)) a = Array.from(n || '旅人').slice(0, 7).join('') + k++; return a; };
    const capsOf = i => ({ t: 'caps', level: st.level, bans: st.bans, ch: st.ch[i], cap: st.seats[i].cap || null });
    const stateOf = (i, why) => ({ t: 'state', S: st.S, seat: i, why: why, level: st.level });
    const no = (l, why, v) => { l.send({ t: 'no', why: why, v: v }); l.seat = -1; l.close(); };
    function hello(l, m) {
      if (m.v !== V) return no(l, 'ver', V);
      const tok = String(m.tok || '').slice(0, 40); if (tok.length < 8) return no(l, 'bad'); let i = st.seats.findIndex(x => x.tok === tok); const was = i >= 0;
      if (!was) { if (st.phase !== 'lobby' && st.phase !== 'over') return no(l, 'busy'); if (st.seats.length >= MAX) return no(l, 'full'); i = st.seats.length; st.seats.push({ tok: tok, name: '' }); st.seats[i].name = uniq(cleanName(m.name), i); }
      const old = at(i), x = st.seats[i]; if (old && old !== l) no(old, 'moved');
      const lent = x.bot; l.seat = i; x.left = false; x.bot = false; cast();
      if (st.phase === 'caps') l.send(capsOf(i));
      else if (playing() && i < st.S.seats) {
        if (m.turn === st.S.turn && m.h === st.hash) return;   // 同じところまで進んでいる
        if (st.night && !lent && m.turn === st.night.turn && m.h === st.night.h) l.send(st.night);
        else l.send(stateOf(i, lent ? 'lent' : m.turn ? 'behind' : 'back'));
      } else if (st.phase === 'over' && st.S && i < st.S.seats && !(m.turn === st.S.turn && m.over)) l.send({ t: 'final', S: st.S, seat: i, level: st.level });
    }
    function begin() {
      const seats = st.seats.map((x, i) => ({ cap: x.cap || st.ch[i][0], name: x.name })), g = E.newGame(st.seed, null, { seats: seats, bans: st.bans, level: st.level, purse: coins(st.purse) });
      E.startTurn(g); st.S = plain(g); st.hash = E.netHash(st.S); st.packs = {}; st.night = null; st.phase = 'play'; cast(); all(i => stateOf(i, 'begin')); check();
    }
    function over() { st.phase = 'over'; st.seats.forEach(x => { x.away = true; }); }
    let busy = 0;
    function check() {   // 全員分がそろったら、夜の戦いへ
      if (!playing()) return; const need = st.seats.map((x, i) => i).filter(i => living(i) && !st.seats[i].bot);
      if (!need.length) { st.S = E.netFinish(st.S); st.hash = E.netHash(st.S); over(); all(i => ({ t: 'final', S: st.S, seat: i, level: st.level })); cast(); return; }
      if (!need.every(i => st.packs[i])) return;
      const bots = st.seats.map((x, i) => i).filter(i => living(i) && st.seats[i].bot);
      if (!E.netThink(st.S, st.packs, bots, 12)) { if (!busy) busy = setTimeout(() => { busy = 0; check(); }, 0); return; }   // コンピューターの手は、画面を止めずに少しずつ決める
      const R = E.netNight(st.S, st.packs, bots), n = { t: 'night', turn: st.S.turn, h: st.hash, packs: st.packs, bots: bots };
      st.night = n; st.S = plain(R.next); st.hash = R.hash; st.packs = {}; if (st.S.over) over(); save(); all(n); cast(); if (playing()) check();
    }
    function pack(i, m) {
      if (!playing() || !living(i) || st.packs[i] || m.turn !== st.S.turn) return;
      let c = E.netClean(st.S, i, m);
      if (!c) { api.refused++; console.error('席の中身を受け取れない', i); const g = E.netLocal(st.S, i), p = g.players[i]; E.endTurn(g, p); c = E.netClean(st.S, i, plain(E.netPack(st.S, g, i))); if (!c) return; }
      st.packs[i] = c; cast(); check();
    }
    function gone(i) {   // 自分から抜けた
      if (st.phase === 'lobby') { st.seats.splice(i, 1); L.forEach(l => { if (l.seat > i) l.seat--; else if (l.seat === i) l.seat = -1; }); }
      else { st.seats[i].left = true; st.seats[i].bot = true; }
      cast(); if (st.phase === 'caps') capsDone(); check();
    }
    const capsDone = () => { if (st.phase === 'caps' && st.seats.every(x => x.cap || x.bot)) begin(); };
    const api = {
      st: st, refused: 0,
      add(l) { L.push(l); },
      drop(l) { const i = L.indexOf(l); if (i < 0) return; L.splice(i, 1); if (l.seat >= 0) cast(); },
      on(l, m) {
        if (m.t === 'hello') { hello(l, m); return; } const i = l.seat; if (i < 0 || !st.seats[i]) return;
        if (m.t === 'cap') { if (st.phase === 'caps' && !st.seats[i].cap && st.ch[i].includes(m.cap)) { st.seats[i].cap = m.cap; cast(); capsDone(); } }
        else if (m.t === 'pack') pack(i, m);
        else if (m.t === 'hash') { if (st.S && st.phase !== 'over' && m.turn === st.S.turn && m.h !== st.hash) { api.fixes = (api.fixes || 0) + 1; l.send({ t: 'fix', S: st.S }); } }
        else if (m.t === 'need') { if (st.S && i < st.S.seats) l.send(st.phase === 'over' ? { t: 'final', S: st.S, seat: i, level: st.level } : stateOf(i, 'behind')); }
        else if (m.t === 'back') { if (st.phase === 'over' || st.phase === 'lobby') { st.seats[i].away = false; cast(); } }
        else if (m.t === 'leave') { l.seat = -1; gone(i); l.close(); }
      },
      start(level) {
        if (st.phase !== 'lobby' || st.seats.length < 2 || !st.seats.every((x, i) => at(i) && !x.away) || !has(E.LEVELS, level)) return false;
        st.level = level; st.seed = rndInt(); st.bans = E.drawBans(st.seed, st.cards || 0); st.ch = E.netChoices(st.seed, st.seats.length, st.bans); st.S = null; st.night = null; st.packs = {};
        st.seats.forEach(x => { x.cap = null; x.bot = false; x.left = false; }); st.phase = 'caps'; cast(); all(capsOf); return true;
      },
      lobby() { if (st.phase !== 'over') return; st.phase = 'lobby'; st.S = null; st.night = null; st.packs = {}; for (let i = st.seats.length - 1; i > 0; i--) if (st.seats[i].left) { st.seats.splice(i, 1); L.forEach(l => { if (l.seat > i) l.seat--; }); } st.seats.forEach(x => { x.bot = false; }); cast(); },
      lend(i) { const x = st.seats[i]; if (!x || at(i) || x.bot || !['play', 'caps'].includes(st.phase)) return; x.bot = true; cast(); capsDone(); check(); },   // つながらない人の席を、コンピューターにまかせる
      out(i) { if (st.phase !== 'lobby' || i < 1 || !st.seats[i]) return; const l = at(i); if (l) no(l, 'out'); gone(i); },
      bye() { all({ t: 'bye' }); L.slice().forEach(l => l.close()); },
      room: room, cast: cast, check: check
    };
    return api;
  }

  /* ---------- この画面 ---------- */
  let C = null, saveT = 0;
  const KEY = 'miyukiss-net', put = (box, v) => { try { if (v == null) box.removeItem(KEY); else box.setItem(KEY, v); } catch (e) { /* 残せない設定のブラウザ */ } }, get = box => { try { return JSON.parse(box.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const box = n => { try { return window[n]; } catch (e) { return { getItem() { return null; }, setItem() {}, removeItem() {} }; } }, SS = box('sessionStorage'), LS = box('localStorage');
  function saveNow() {
    clearTimeout(saveT); saveT = 0; if (!C || C.end) return;
    const v = JSON.stringify({ at: Date.now(), v: V, code: C.code, host: C.host, tok: C.tok, sigTok: C.sigTok, name: C.name, room: C.room, S: C.S, hash: C.hash, idx: C.idx, level: C.level, caps: C.caps, sent: C.sent, over: C.over, solo: C.solo, srv: C.srv ? C.srv.st : null, ui: H.snap() });
    put(SS, v); if (C.room && C.room.phase === 'play' && !C.over) { put(LS, v); C.ls = true; } else if (C.ls) { put(LS, null); C.ls = false; }
  }
  const save = () => { if (!saveT) saveT = setTimeout(saveNow, 400); };
  const clear = () => { clearTimeout(saveT); saveT = 0; put(SS, null); put(LS, null); };
  const fresh = o => Object.assign({ code: '', host: false, tok: rnd(20), sigTok: rnd(16), name: '', room: null, S: null, hash: '', idx: -1, level: null, caps: null, sent: null, over: false, solo: false, srv: null, line: null, sig: null, up: false, met: false, trouble: '', lostAt: 0, end: false }, o);

  const say = o => { if (C && C.line) C.line.send(o); };
  const hi = () => say({ t: 'hello', v: V, tok: C.tok, name: C.name, turn: C.S ? C.S.turn : 0, h: C.hash, over: C.over });
  function nightOf(c, m, before, packs) {
    const R = E.netNight(before, packs, m.bots); c.S = plain(R.next); c.hash = R.hash; c.sent = null; if (c.S.over) c.over = true;
    say({ t: 'hash', turn: c.S.turn, h: c.hash }); H.night(R, before, packs); save();
  }
  function hear(c, m) {
    if (c !== C || c.end) return;
    if (c.busy) { c.busy.push(m); return; }   // 夜の計算中に届いた物は、終わってから順に見る
    if (m.t === 'room') {
      if (!Array.isArray(m.seats) || m.seats.length > MAX || !m.seats[m.you]) return; m.seats = m.seats.map(x => Object.assign({}, x, { name: cleanName(x.name) })); if (!has(E.LEVELS, m.level)) m.level = 'easy'; if (!E.CARDS.includes(m.cards)) m.cards = 0; m.purse = coins(m.purse);
      const old = c.room; c.room = m; c.met = true; c.trouble = '';
      if (c.sent && m.phase === 'play' && c.sent.turn === m.turn && !m.seats[m.you].ready) say(Object.assign({ t: 'pack' }, c.sent));
      H.draw(old); save();
    } else if (m.t === 'caps') {
      if (!Array.isArray(m.bans) || !m.bans.every(b => has(E.BANS, b)) || !Array.isArray(m.ch) || !m.ch.every(x => has(E.CAPTAINS, x)) || !has(E.LEVELS, m.level)) return;
      const again = !!c.caps && c.caps.key === m.ch.join(); c.level = m.level; c.caps = { bans: m.bans, ch: m.ch, cap: m.cap, key: m.ch.join() }; c.S = null; c.hash = ''; c.sent = null; c.over = false; H.caps(again); save();
    } else if (m.t === 'state' || m.t === 'final') {
      if (!safeState(m.S) || !(m.seat >= 0 && m.seat < m.S.seats)) return; if (m.t === 'final' && c.over && c.S && c.S.turn === m.S.turn) return;
      c.S = m.S; c.hash = E.netHash(m.S); c.idx = m.seat; c.level = has(E.LEVELS, m.level) ? m.level : c.level; c.sent = null; c.caps = null;
      if (m.t === 'final') { c.over = true; H.final(); } else H.state(m.why); save();
    } else if (m.t === 'night') {
      if (!c.S || m.turn < c.S.turn) return; if (m.turn !== c.S.turn || m.h !== c.hash) { say({ t: 'need' }); return; }
      const packs = {}; let bad = false; Object.keys(m.packs || {}).forEach(i => { const k = E.netClean(c.S, +i, m.packs[i]); if (k) packs[i] = k; else bad = true; }); if (bad || !Array.isArray(m.bots)) { say({ t: 'need' }); return; }
      const before = c.S; c.busy = []; (function go() {
        if (c !== C || c.end) return; if (!E.netThink(before, packs, m.bots, 12)) { setTimeout(go, 0); return; }
        const q = c.busy; c.busy = null; nightOf(c, m, before, packs); q.forEach(x => hear(c, x));
      })();
    } else if (m.t === 'fix') { if (safeState(m.S)) { c.S = m.S; c.hash = E.netHash(m.S); c.sent = null; H.fix(); save(); } }
    else if (m.t === 'bye') { c.gone = true; c.up = false; if (c.line) { const l = c.line; c.line = null; l.cut(); } H.bye(); save(); }
    else if (m.t === 'no') { const why = m.why; if (c.line) { const l = c.line; c.line = null; l.cut(); } shut(); clear(); H.stop(why, m.v); }
  }
  function shut() { const c = C; if (!c) return; c.end = true; C = null; if (c.sig) c.sig.stop(); if (c.line) c.line.close(); (c.lines || []).forEach(l => l.close()); }
  /* 自分も1人の友達として、進行係につなぐ（通信はしない） */
  function self(c) {
    const a = { seat: -1, send(o) { const s = JSON.stringify(o); setTimeout(() => hear(c, JSON.parse(s)), 0); return true; }, close() {} };
    c.line = { send(o) { const s = JSON.stringify(o); setTimeout(() => { if (!c.end) c.srv.on(a, JSON.parse(s)); }, 0); return true; }, close() {}, cut() {} };
    c.srv.add(a); c.up = true; hi();
  }
  function open(c) {   // 部屋の番号を開けて、友達を待つ
    c.lines = c.lines || []; const by = {};
    c.sig = Signal(PRE + c.code, c.sigTok, {
      open() { c.trouble = ''; c.openOk = true; H.draw(); },
      taken() { if (!c.openOk && !c.kept) { c.sig.stop(); c.code = newCode(); open(c); } },   // 番号がほかの部屋と同じだったら、選び直す
      down() { c.trouble = 'sig'; H.draw(); },
      msg(m) {
        if (typeof m.src !== 'string' || !m.src.startsWith(PRE + c.code + '-') || !m.payload) return; const k = m.src + '/' + m.payload.connectionId;
        if (m.type === 'OFFER' && !by[k]) {
          if (c.lines.length > 24) return;
          const l = by[k] = Line(c.sig, m.src, m.payload.connectionId, { open() { c.srv.add(l); setTimeout(() => { if (l.seat < 0) l.cut(); }, 20000); }, msg(x) { if (!c.end) c.srv.on(l, x); }, end() { delete by[k]; const i = c.lines.indexOf(l); if (i >= 0) c.lines.splice(i, 1); if (!c.end) c.srv.drop(l); } });
          c.lines.push(l);
        }
        if (by[k]) by[k].take(m);
      }
    });
  }
  function dial(c) {   // 部屋を作った人につなぐ。切れたら、つながるまでくり返す
    if (c.end || c.gone || c.up || c.sig) return; const host = PRE + c.code; let line = null, done = false, tm = 0;
    const retry = (why, ms) => { if (done) return; done = true; clearTimeout(tm); sig.stop(); if (line) line.cut(); if (c.sig === sig) c.sig = null; if (c.end || c.gone) return; if (why) c.trouble = why; H.draw(); setTimeout(() => dial(c), ms); };
    const sig = c.sig = Signal(host + '-' + rnd(8), rnd(16), {
      open() {
        if (line || done) return;
        const l = line = Line(sig, host, 'dc_' + rnd(12), {
          open() { if (c.end || done) { l.cut(); return; } done = true; clearTimeout(tm); sig.stop(); c.sig = null; c.line = l; c.up = true; c.lostAt = 0; hi(); H.draw(); },
          msg(m) { hear(c, m); },
          end(why) { if (c.line === l) { c.line = null; c.up = false; c.lostAt = Date.now(); if (c.end || c.gone) return; H.draw(); setTimeout(() => dial(c), 400); } else retry(why === 'slow' || why === 'failed' ? 'link' : '', 1500); }
        });
        l.call(); tm = setTimeout(() => { if (!c.heard) retry('nobody', 1500); }, 12000); c.heard = false;
      },
      down() { if (!line) { c.trouble = 'sig'; H.draw(); } },
      msg(m) { if (m.type === 'EXPIRE') { if (!c.heard) retry('nobody', 2500); return; } if (m.src !== host || !line) return; if (m.type === 'ANSWER') c.heard = true; line.take(m); }
    });
  }
  const cfgHost = c => { c.srv = serve(c.srvSt || { phase: 'lobby', level: 'easy', cards: 0, purse: coins(), seats: [], S: null, packs: {}, night: null, hash: '' }, save); delete c.srvSt; self(c); setTimeout(() => { if (!c.end) c.srv.check(); }, 50); };

  /* 画面を暗くしない（暗くなると、通信も止まるため） */
  let lock = null;
  async function awake() { try { if (C && !C.end && !document.hidden && navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { lock = null; } }
  const sleep = () => { if (lock) { lock.release().catch(() => {}); lock = null; } };
  let hidAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!C || C.end) return; if (document.hidden) { hidAt = Date.now(); saveNow(); return; }
    awake(); const long = Date.now() - hidAt > 8000; if (C.host && C.sig && (long || !C.sig.up)) C.sig.again(); else if (!C.host && !C.up && !C.sig) dial(C);
  });
  window.addEventListener('pagehide', () => { if (C) saveNow(); });

  return {
    ok: ok, H: H, MAX: MAX, cleanName: cleanName, get C() { return C; }, save: save, get refused() { return C && C.srv ? C.srv.refused : 0; }, get fixes() { return (C && C.srv && C.srv.fixes) || 0; },
    link: () => `${SITE}?room=${C ? C.code : ''}`,
    make(name) { shut(); const c = C = fresh({ code: newCode(), host: true, name: cleanName(name) }); cfgHost(c); open(c); awake(); save(); },
    join(code, name) { shut(); const c = C = fresh({ code: code, name: cleanName(name) }); dial(c); awake(); save(); },
    /* 開き直したとき・前の対戦に戻るとき */
    kept(old) { const r = get(old ? LS : SS); if (!r || r.v !== V || !r.room || Date.now() - r.at > 6 * 3600e3 || (old && r.room.phase !== 'play')) return null; return r; },
    resume(old) {
      const r = this.kept(old); if (!r) return null; shut(); const c = C = fresh({ code: r.code, host: r.host, tok: r.tok, sigTok: r.sigTok, name: r.name, room: r.room, S: r.S, hash: r.hash, idx: r.idx, level: r.level, caps: r.caps, sent: r.sent, over: r.over, solo: r.solo, met: true, kept: true });
      if (r.host && r.srv) { c.srvSt = r.srv; cfgHost(c); if (!c.solo) open(c); } else { c.host = false; c.lostAt = Date.now(); dial(c); } awake(); return r;
    },
    forget() { if (!C) clear(); },
    start(level) { return !!(C && C.srv && C.srv.start(level)); },
    level(k) { if (C && C.srv && has(E.LEVELS, k) && C.srv.st.phase === 'lobby') { C.srv.st.level = k; C.srv.cast(); } },
    cards(n) { if (C && C.srv && E.CARDS.includes(n) && C.srv.st.phase === 'lobby') { C.srv.st.cards = n; C.srv.cast(); } },   // 禁止カードの枚数。難易度とは別にえらぶ
    coin(i, n) { if (C && C.srv && (i === 0 || i === 1) && C.srv.st.phase === 'lobby') { const w = coins(C.srv.st.purse); w[i] = n; C.srv.st.purse = coins(w); C.srv.cast(); } },   // 開始コイン。0 = あなたと友達、1 = コンピューター
    cap(id) { if (C && C.caps && !C.caps.cap && C.caps.ch.includes(id)) { C.caps.cap = id; say({ t: 'cap', cap: id }); save(); } },
    pack(g) { if (!C || C.sent) return; C.sent = Object.assign({ turn: C.S.turn }, plain(E.netPack(C.S, g, C.idx))); say(Object.assign({ t: 'pack' }, C.sent)); save(); },
    lend(i) { if (C && C.srv) C.srv.lend(i); },
    out(i) { if (C && C.srv) C.srv.out(i); },
    back() { if (!C) return; C.S = null; C.over = false; C.hash = ''; C.idx = -1; if (C.host && C.srv) C.srv.lobby(); say({ t: 'back' }); save(); },
    leave() { if (!C) return; if (C.host) { if (C.srv && !C.solo) C.srv.bye(); } else say({ t: 'leave' }); shut(); clear(); sleep(); },
    /* 部屋を作った人がいなくなったとき: 残りの席をコンピューターにして、1人で続ける */
    solo() {
      const c = C; if (!c || c.host || !c.S || !c.room) return false; if (c.sig) { c.sig.stop(); c.sig = null; } if (c.line) { c.line.cut(); c.line = null; }
      c.gone = true; c.host = true; c.solo = true; c.trouble = '';
      const n = c.S.seats; c.srvSt = { phase: 'play', level: c.level, bans: [], ch: [], seats: Array.from({ length: n }, (_, i) => ({ tok: i === c.idx ? c.tok : 'x' + i, name: c.S.players[i].name, bot: i !== c.idx, left: i !== c.idx })), S: plain(c.S), hash: c.hash, packs: {}, night: null };
      cfgHost(c); save(); return true;
    }
  };
})();
