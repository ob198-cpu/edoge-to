/* エドロワ — 効果音を鳴らす。中身は snd.js（和太鼓・小鼓・掛け声・手拍子など）。
   Sfx.play(名前, { x: 画面の横の位置, v: 大きさ, r: 速さ }) */
(function (root) {
'use strict';
const KEY = 'hoshi-mute', RATE = 48000, MAX = 18;
/* 名前ごとの決まり。gap: 続けて鳴らさない秒数、vary: 高さのゆらぎ（高さの決まった音と掛け声は0）、top: 決着や口上など、あとから来た音で止めない、long: 決着の長い音。画面を離れたら消す、alt: 続けて来たときに代わりに鳴らす音 */
const RULE = {
  click: { gap: .03, vary: .03 }, pick: { gap: .03, vary: .04 }, page: { gap: .05, vary: .05 }, go: { gap: .15 }, skill: { gap: 1.7, alt: 'spell' }, error: { gap: .12 }, stamp: { gap: .06, vary: .03 },
  buy: { gap: .04, vary: .02 }, coin: { gap: .04, vary: .02 }, sell: { gap: .04, vary: .03 }, place: { gap: .04, vary: .05 }, place2: { gap: .04, vary: .04 }, reroll: { gap: .08, vary: .05 }, freeze: { gap: .05, vary: .02 },
  swing: { gap: .06, vary: .1 }, hit: { gap: .05, vary: .06 }, bighit: { gap: .09, vary: .04 }, ward: { gap: .07, vary: .03 }, zap: { gap: .09, vary: .07 }, blast: { gap: .12, vary: .04 }, venom: { gap: .1, vary: .06 }, death: { gap: .08, vary: .05 }, summon: { gap: .08, vary: .03 }, burn: { gap: .08, vary: .06 }, firework: { gap: .16, vary: .08 },
  level: { top: 1 }, triple: { top: 1 }, battle: { top: 1 }, battle2: { top: 1 }, begin: { top: 1, hush: 1 }, unlock: { top: 1 }, champ: { top: 1, long: 1, hush: 1 }, over: { top: 1, long: 1, hush: 1 }, win: { top: 1 }, lose: { top: 1 }
};
const RUN = .95, STEPS = 8;   // 続けて強くなったときは、小鼓の音が1段ずつ上がる
let muted = false, ctx = null, bus = null, woke = false, tail = null, run = -1, runAt = -9, off = null, todo = 0, done = 0;
const buf = {}, last = {}, turn = {}, live = [];
try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* 保存できない所では、毎回「音あり」から */ }

function ac() {
  if (!ctx) {
    const A = root.AudioContext || root.webkitAudioContext; if (!A) return null;
    try { ctx = new A({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new A(); } catch (e2) { return null; } }
    // たくさん重なっても割れないように、いちばん後ろで抑える。抑える道具は全体を持ち上げるので、その分を下げて戻す
    const c = ctx.createDynamicsCompressor(), g = ctx.createGain(); bus = ctx.createGain(); bus.gain.value = muted ? 0 : 1;
    c.threshold.value = -7; c.knee.value = 5; c.ratio.value = 14; c.attack.value = .002; c.release.value = .16; g.gain.value = .7;
    bus.connect(c); c.connect(g); g.connect(ctx.destination); tail = g;
  }
  if (ctx.state !== 'running' && !document.hidden) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* まだ画面に触れていない */ } }
  return ctx;
}
/* 音は、画面に触れてからでないと鳴らせない。触れたときに起こす。電話などで止められたあとも、次に触れたときに戻る */
['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(t => root.addEventListener(t, () => { woke = true; if (!muted && (!ctx || ctx.state !== 'running')) ac(); }, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (!ctx) return; try { const p = document.hidden ? ctx.suspend() : woke && !muted ? ctx.resume() : null; if (p && p.catch) p.catch(() => {}); } catch (e) { /* 何もしない */ } });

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
async function load() {
  const D = root.HOSHI_SND; if (!D) return; root.HOSHI_SND = null;
  const L = []; Object.keys(D).forEach(n => D[n].forEach((s, i) => L.push([n, i, s]))); todo += L.length;
  const work = async () => { while (L.length) { const x = L.shift(); try { const c = x[2].indexOf(','), b = await decode(x[2].slice(c + 1)); (buf[x[0]] = buf[x[0]] || [])[x[1]] = { b: b, at: head(b, +x[2].slice(0, c)) }; done++; } catch (e) { /* この音だけ鳴らない */ } x[2] = null; } };
  await Promise.all([work(), work(), work()]);
}
function next(name, n) {   // 同じ音が続かないように、順番をまぜて選ぶ
  if (n < 2) return 0; let q = turn[name]; if (!q || !q.length) { const p = q && q.was; q = turn[name] = Array.from({ length: n }, (x, i) => i).sort(() => Math.random() - .5); if (q[0] === p) q.push(q.shift()); }
  const i = q.shift(); q.was = i; return i;
}
function hush() {   // 決着の長い音を、0.4秒ほどで静かに消す
  if (ctx) live.forEach(x => { if (!x.long || x.off) return; x.off = 1; try { x.g.gain.setTargetAtTime(0, ctx.currentTime, .12); x.s.stop(ctx.currentTime + .8); } catch (e) { /* もう終わっていた */ } });
}
function play(name, o) {
  o = o || {}; if (Sfx.tap) Sfx.tap(name, o);
  if (muted || !woke || document.hidden) return; const c = ac(); if (!c) return; const now = c.currentTime;
  if (name === 'buff') { if (now - runAt < .045) return; run = now - runAt < RUN ? Math.min(STEPS - 1, run + 1) : 0; runAt = now; name = 'buff' + run; }
  const L = (buf[name] || []).filter(Boolean), q = RULE[name] || {}; if (!L.length) return;
  if (last[name] !== undefined && now - last[name] < (q.gap || .03)) { if (q.alt) play(q.alt, o); return; } last[name] = now; if (q.hush) hush();
  if (live.length >= MAX) { const k = live.findIndex(x => !x.top), x = live.splice(k < 0 ? 0 : k, 1)[0]; try { x.g.gain.setTargetAtTime(0, now, .015); x.s.stop(now + .08); } catch (e) { /* もう終わっていた */ } }
  const it = L[next(name, L.length)], s = c.createBufferSource(), g = c.createGain(), me = { s: s, g: g, top: q.top, long: q.long };
  s.buffer = it.b; s.playbackRate.value = (o.r || 1) * (q.vary ? Math.pow(2, (Math.random() * 2 - 1) * q.vary) : 1);
  g.gain.value = (o.v === undefined ? 1 : o.v) * (q.vary ? .9 + Math.random() * .2 : 1); s.connect(g);
  if (o.x !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-.6, Math.min(.6, (o.x / (root.innerWidth || 1) - .5) * 1.2)); g.connect(p); p.connect(bus); } else g.connect(bus);
  live.push(me); s.onended = () => { const i = live.indexOf(me); if (i >= 0) live.splice(i, 1); };
  s.start(now + .002, it.at);
}
const Sfx = {
  play: (n, o) => { try { play(n, o); } catch (e) { /* 音が鳴らなくても、遊べる */ } }, hush: hush, load: load, tap: null,
  names: () => Object.keys(buf), ready: () => [done, todo], state: () => (ctx ? ctx.state : 'none'), node: () => tail, peek: () => buf, live: () => live.length,
  get muted() { return muted; },
  toggle() {
    muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* 保存できない */ }
    if (!muted) ac(); if (bus) bus.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, .01);
    if (muted) setTimeout(() => { if (muted && ctx) { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } }, 200); return muted;
  }
};
root.Sfx = Sfx; if (root.HOSHI_SND) load();
})(window);
