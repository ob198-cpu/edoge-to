/* エドロワ — 効果音と曲を鳴らす。効果音の中身は snd0.js・snd.js・snd2.js・snd3.js（和太鼓・鉦・掛け声・手拍子などの録音から組んだもの）、曲の中身は bgm.js。
   絵を待たせないように、いつ取りに行くかは ui.js の絵の列（Pics）が決める: Sfx.first()（題の画面ですぐ鳴る音。題の絵といっしょに待つ）→ Sfx.part(1〜3)
   Sfx.play(名前, { x: 画面の横の位置, v: 大きさ, r: 速さ, d: 何秒あとに鳴らすか })  Sfx.tune('shop' | 'fight' | '') */
(function (root) {
'use strict';
const KEY = 'hoshi-mute', TKEY = 'hoshi-tune', RATE = 48000, MAX = 18, TVOL = .29, SELF = (document.currentScript || {}).src || 'sfx.js';
/* 名前ごとの決まり。gap: 続けて鳴らさない秒数、vary: 高さのゆらぎ（高さの決まった音と掛け声は0）、top: 決着や口上など、あとから来た音で止めない、long: 長い音。画面を離れたら消す、bare: 音を抑える道具を通さずに、作ったままの重さで鳴らす、solo: 1つだけで聞かせる曲（ランク6の団員を雇ったとき）。流れている曲を大きく下げ、前の分は消して鳴らし直す、alt: 続けて来たときに代わりに鳴らす音、one: 声。次の声が始まるときに、前の声をすっと消す、over: いっしょに消す、ほかの声の名前 */
const RULE = {
  click: { gap: .03, vary: .03 }, pick: { gap: .03, vary: .04 }, page: { gap: .05, vary: .05 }, go: { gap: .15, top: 1, bare: 1 }, kenzan: { gap: .4, top: 1, long: 1, solo: 1 }, skill: { gap: 1.7, alt: 'spell' }, merchant: { gap: .3 }, night: { top: 1 }, star: { gap: .2 }, error: { gap: .12 }, stamp: { gap: .06, vary: .03 },
  buy: { gap: .04, vary: .02 }, coin: { gap: .04, vary: .02 }, sell: { gap: .04, vary: .03 }, place: { gap: .04, vary: .05 }, place2: { gap: .04, vary: .04 }, reroll: { gap: .08, vary: .05 }, freeze: { gap: .05, vary: .02 },
  swing: { gap: .06, vary: .1 }, kake: { gap: .3, one: 1 }, nani: { gap: 1.6, one: 1, over: 'kake' }, hit: { gap: .05, vary: .06 }, bighit: { gap: .09, vary: .04 }, ward: { gap: .07, vary: .03 }, zap: { gap: .09, vary: .07 }, blast: { gap: .12, vary: .04 }, venom: { gap: .1, vary: .06 }, death: { gap: .08, vary: .05 }, summon: { gap: .08, vary: .03 }, burn: { gap: .08, vary: .06 }, firework: { gap: .16, vary: .08 },
  level: { top: 1 }, triple: { top: 1 }, battle: { top: 1, hush: 1 }, battle2: { top: 1, hush: 1 }, begin: { top: 1, hush: 1 }, unlock: { top: 1 }, clear: { top: 1, long: 1, hush: 1 }, champ: { top: 1, long: 1, hush: 1 }, over: { top: 1, long: 1, hush: 1 }, win: { top: 1 }, lose: { top: 1 }
};
const WARM = .3;   // 音を抑える道具は、動き出してから0.2秒ほど閉じている。その間に始まる音は、道具を通さない（通すと、頭の「ドン」が消えて軽くなる）
const LATE = { go: 2.5, begin: 2.5 };   // 音がまだ届いていないときに押されたら、届きしだい鳴らす。押してから何秒までなら鳴らすか
const RUN = .95, STEPS = 8;   // 続けて強くなったときは、小鼓の音が1段ずつ上がる
let muted = false, ctx = null, bus = null, fast = null, late = null, skip = '', ready = Promise.resolve(), woke = false, tail = null, run = -1, runAt = -9, off = null, todo = 0, done = 0, fin = 0, got = 0, busy = 0; const PARTS = 4;
const buf = {}, last = {}, turn = {}, live = []; let lead = {};
/* 曲。want: いま流したい曲、cur: 流れている曲、hold: 「どんこどんこ…」などの前ぶれが終わって、曲の1拍目が来る時刻 */
let tuneOn = true, mbus = null, want = '', cur = null, hold = 0, tick = 0, asked = false, round = 0; const songs = {};
try { muted = localStorage.getItem(KEY) === '1'; tuneOn = localStorage.getItem(TKEY) !== '0'; } catch (e) { /* 保存できない所では、毎回「音あり」から */ }

function ac() {
  if (!ctx) {
    const A = root.AudioContext || root.webkitAudioContext; if (!A) return null;
    try { ctx = new A({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new A(); } catch (e2) { return null; } }
    // たくさん重なっても割れないように、いちばん後ろで抑える。抑える道具は全体を持ち上げるので、その分を下げて戻す
    const c = ctx.createDynamicsCompressor(), g = ctx.createGain(), out = ctx.createGain(); bus = ctx.createGain(); fast = ctx.createGain(); bus.gain.value = fast.gain.value = muted ? 0 : 1;
    c.threshold.value = -7; c.knee.value = 5; c.ratio.value = 14; c.attack.value = .002; c.release.value = .16; g.gain.value = .7;
    bus.connect(c); c.connect(g); g.connect(out); fast.connect(out); out.connect(ctx.destination); tail = out; mbus = ctx.createGain(); mbus.gain.value = TVOL; mbus.connect(bus);
  }
  if (ctx.state !== 'running' && !document.hidden) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* まだ画面に触れていない */ } }
  return ctx;
}
/* 音は、画面に触れてからでないと鳴らせない。触れたときに起こす。電話などで止められたあとも、次に触れたときに戻る */
['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(t => root.addEventListener(t, () => { const first = !woke; woke = true; if (!muted && (!ctx || ctx.state !== 'running')) { ac(); later(); } if (first) later(); }, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (!ctx) return; try { const p = document.hidden ? ctx.suspend() : woke && !muted ? ctx.resume() : null; if (p && p.catch) p.catch(() => {}); if (!document.hidden) later(); } catch (e) { /* 何もしない */ } });

/* 中身を音に戻しておく（画面に触れる前に済む） */
function decode(b64) {
  const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  if (!off) { const O = root.OfflineAudioContext || root.webkitOfflineAudioContext; off = O ? new O(2, 1, RATE) : ac(); }
  return new Promise((ok, no) => { const p = off.decodeAudioData(a.buffer, ok, no); if (p && p.then) p.then(ok, no); });
}
function head(b, ms) {   // mp3 の頭には、ごく短い無音とにじみが付く。もとの音の頭（山の1割に届く ms ミリ秒前）から鳴らす
  const L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L; let top = 0, i = 0;
  for (let k = 0; k < L.length; k++) top = Math.max(top, Math.abs(L[k]), Math.abs(R[k]));
  while (i < L.length && Math.abs(L[i]) < top * .1 && Math.abs(R[i]) < top * .1) i++;
  return Math.max(0, i / b.sampleRate - ms / 1000 - .0004);
}
function script(f) {   // sfx.js と同じ場所の f を読む
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = SELF.replace('sfx.js', f); s.async = true; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error(f)); }; document.head.appendChild(s); });
}
function part(k) {   // 0: 開いてすぐ鳴る音、1: 題と団長えらび、2: お店、3: 戦いと決着
  const big = k > 1 ? 1 : 0; busy += big; const end = () => { busy -= big; };
  return script(k === 1 ? 'snd.js' : `snd${k}.js`).then(() => { end(); got++; later(); }, e => { end(); throw e; });
}
function first() {   // 「はじめる」などの音が鳴らせるようになるまで待つ。届かないときは6秒で先へ進み、裏で読みなおす
  let n = 0; const go = () => part(0).then(() => ready, () => new Promise(r => setTimeout(r, Math.min(10, ++n * 1.5) * 1000)).then(go));
  return Promise.race([go(), new Promise(r => setTimeout(r, 6000))]);
}
function load() { return (ready = unpack()); }
async function unpack() {
  const D = root.HOSHI_SND; if (!D) return; root.HOSHI_SND = null; if (D._lead) { lead = D._lead; delete D._lead; }
  const L = []; Object.keys(D).forEach(n => D[n].forEach((s, i) => L.push([n, i, s]))); todo += L.length;
  const work = async () => { while (L.length) { const x = L.shift(); try { const c = x[2].indexOf(','), b = await decode(x[2].slice(c + 1)); (buf[x[0]] = buf[x[0]] || [])[x[1]] = { b: b, at: head(b, +x[2].slice(0, c)) }; done++; if (late && late.n === x[0]) { const y = late; late = null; if (performance.now() - y.t < LATE[y.n] * 1000) play(y.n, y.o, true); } } catch (e) { /* この音だけ鳴らない */ } fin++; x[2] = null; } };
  await Promise.all([work(), work(), work()]); later();
}
/* ---- 曲 ---- 中身は大きいので、効果音を読み終えて、画面に触れてから取りに行く */
function fetchSongs() {
  if (asked || !woke || muted || !tuneOn || got < PARTS || fin < todo) return; asked = true; busy++;
  script('bgm.js').then(() => { busy--; }, () => { busy--; asked = false; });
}
async function song() {   // bgm.js を読み終えたとき
  const D = root.HOSHI_BGM; if (!D) return; root.HOSHI_BGM = null;
  for (const n of Object.keys(D)) {
    try { const b = await decode(D[n].mp3), a = b.getChannelData(0); let m = 0; for (let i = 0; i < b.sampleRate * .12; i++) if (Math.abs(a[i]) > Math.abs(a[m])) m = i; songs[n] = { b: b, at: m / b.sampleRate + D[n].at, len: D[n].len, step: D[n].step || 0 }; } catch (e) { /* この曲だけ流れない */ }
    D[n] = null; later();
  }
}
function endSong(t) {   // t 秒ほどで静かに消す
  const x = cur; cur = null; if (!x || !ctx) return; const now = ctx.currentTime;
  try { x.g.gain.cancelScheduledValues(now); if (x.t > now) { x.g.gain.setValueAtTime(0, now); x.s.stop(now); } else { x.g.gain.setValueAtTime(x.g.gain.value, now); x.g.gain.setTargetAtTime(0, now, t / 3); x.s.stop(now + t * 2); } } catch (e) { /* もう終わっていた */ }
}
function later() { clearTimeout(tick); tick = setTimeout(() => { try { startSong(); } catch (e) { /* 曲がなくても、遊べる */ } }, 40); }   // 同じ時に鳴る前ぶれの音を、先に受けつける
function startSong() {
  fetchSongs(); if (!want || !tuneOn || muted || !woke || document.hidden || (cur && cur.n === want)) return;
  const q = songs[want], c = q && ac(); if (!c) return; endSong(.4);
  const now = c.currentTime, t = Math.max(now + .06, hold), s = c.createBufferSource(), g = c.createGain(), off = q.step ? q.step * (round++ % Math.round(q.len / q.step)) : 0;
  s.buffer = q.b; s.loop = true; s.loopStart = q.at; s.loopEnd = q.at + q.len; s.connect(g); g.connect(mbus);
  if (t > now + .061) g.gain.value = 1; else { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .7); }   // 前ぶれがあれば拍ぴったりに、なければ少しずつ
  s.start(t, q.at + off); cur = { n: want, s: s, g: g, t: t };
}
function tune(n) { n = n || ''; if (n === want) return; want = n; if (!n) { clearTimeout(tick); endSong(.5); } else { if (cur && cur.n !== n) endSong(.4); later(); } }
function duck(t, k) {   // 掛け声や決着の間は、曲を下げて聞きやすくする。k: どこまで下げるか
  if (!mbus || !cur) return; const now = ctx.currentTime, g = mbus.gain; g.cancelScheduledValues(now); g.setTargetAtTime(TVOL * (k || .4), now, k ? .09 : .03); g.setTargetAtTime(TVOL, now + t, .3);
}
function next(name, n) {   // 同じ音が続かないように、順番をまぜて選ぶ
  if (n < 2) return 0; let q = turn[name]; if (!q || !q.length) { const p = q && q.was; q = turn[name] = Array.from({ length: n }, (x, i) => i).sort(() => Math.random() - .5); if (q[0] === p) q.push(q.shift()); }
  const i = q.shift(); q.was = i; return i;
}
function hush(n) {   // 長い音を、0.4秒ほどで静かに消す。n があれば、その名前の音だけ
  if (ctx) live.forEach(x => { if (!x.long || x.off || (typeof n === 'string' && x.n !== n)) return; x.off = 1; try { x.g.gain.setTargetAtTime(0, ctx.currentTime, .12); x.s.stop(ctx.currentTime + .8); } catch (e) { /* もう終わっていた */ } });
}
function play(name, o, re) {   // re: 届くのを待っていた音
  if (skip === name && !re) { skip = ''; return; }   // 押したときに、もう鳴らしてある
  o = o || {}; if (!re) { if (!o.d) late = null; if (Sfx.tap) Sfx.tap(name, o); }
  if (muted || !woke || document.hidden) return; const c = ac(); if (!c) return; const now = c.currentTime;
  if (name === 'buff') { if (now - runAt < .045) return; run = now - runAt < RUN ? Math.min(STEPS - 1, run + 1) : 0; runAt = now; name = 'buff' + run; }
  const L = (buf[name] || []).filter(Boolean), q = RULE[name] || {}; if (!L.length) { if (LATE[name]) late = { n: name, o: o, t: performance.now() }; return; }
  if (last[name] !== undefined && now - last[name] < (q.gap || .03)) { if (q.alt) play(q.alt, o); return; } last[name] = now; if (q.hush) hush(); if (q.solo) hush(name);
  if (live.length >= MAX) { const k = live.findIndex(x => !x.top), x = live.splice(k < 0 ? 0 : k, 1)[0]; try { x.g.gain.setTargetAtTime(0, now, .015); x.s.stop(now + .08); } catch (e) { /* もう終わっていた */ } }
  const k = next(name, L.length), it = L[k], s = c.createBufferSource(), g = c.createGain(), me = { n: name, s: s, g: g, top: q.top, long: q.long }, at = now + (c.state === 'running' ? .002 : .05) + (o.d || 0), way = q.bare || at < WARM ? fast : bus;
  if (q.one) live.forEach(x => { if ((x.n !== name && x.n !== q.over) || x.off) return; x.off = 1; try { x.g.gain.setTargetAtTime(0, at, .035); x.s.stop(at + .2); } catch (e) { /* もう終わっていた */ } });
  if (lead[name]) { hold = at + lead[name][k]; } else if (q.top && !o.d) duck(it.b.duration * .7, q.solo ? .09 : 0);
  s.buffer = it.b; s.playbackRate.value = (o.r || 1) * (q.vary ? Math.pow(2, (Math.random() * 2 - 1) * q.vary) : 1);
  g.gain.value = (o.v === undefined ? 1 : o.v) * (q.vary ? .9 + Math.random() * .2 : 1); s.connect(g);
  if (o.x !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-.6, Math.min(.6, (o.x / (root.innerWidth || 1) - .5) * 1.2)); g.connect(p); p.connect(way); } else g.connect(way);
  live.push(me); s.onended = () => { const i = live.indexOf(me); if (i >= 0) live.splice(i, 1); };
  s.start(at, it.at);
}
const Sfx = {
  play: (n, o) => { try { play(n, o); } catch (e) { /* 音が鳴らなくても、遊べる */ } }, hush: hush, load: load, part: part, first: first, skip: n => { skip = n || ''; }, since: n => (ctx && last[n] !== undefined ? ctx.currentTime - last[n] : 99), busy: () => busy > 0, tap: null, tune: tune, song: song, songs: () => songs, now: () => cur && { n: cur.n, t: cur.t, c: ctx.currentTime, hold: hold }, mix: () => mbus,
  names: () => Object.keys(buf), ready: () => [done, todo, got === PARTS], state: () => (ctx ? ctx.state : 'none'), node: () => tail, peek: () => buf, live: () => live.length,
  get muted() { return muted; }, get tuneOn() { return tuneOn; },
  toggleTune() {
    tuneOn = !tuneOn; try { localStorage.setItem(TKEY, tuneOn ? '1' : '0'); } catch (e) { /* 保存できない */ }
    if (tuneOn) later(); else endSong(.25); return tuneOn;
  },
  toggle() {
    muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* 保存できない */ }
    if (!muted) ac(); if (bus) [bus, fast].forEach(b => b.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, .01));
    if (!muted) later(); if (muted) setTimeout(() => { if (muted && ctx) { endSong(.01); const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } }, 200); return muted;
  }
};
root.Sfx = Sfx; if (root.HOSHI_SND) load();
})(window);
