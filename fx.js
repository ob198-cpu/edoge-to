/* エドロワ — 演出の層（1枚の canvas に粒子・衝撃波・斬撃・弾を描く）。座標は画面のpx */
(function () {
'use strict';
let cv = document.getElementById('fxc'), cx = cv.getContext('2d');
let W = 0, H = 0, P = [], last = 0, amb = 0, ambient = true;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = (a, b) => a + Math.random() * (b - a);
function fit() { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
addEventListener('resize', fit); fit();
/* 光の粒は先に描いておいて使い回す */
const glowCache = {};
function glow(c) {
  if (glowCache[c]) return glowCache[c];
  const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.22, `rgb(${c})`); r.addColorStop(.5, `rgba(${c},.35)`); r.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return glowCache[c] = s;
}
const add = p => { if (P.length < 900) { p.t = 0; P.push(p); } };
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  cx.clearRect(0, 0, W, H);
  if (ambient && !calm && !document.hidden) { amb += dt; while (amb > .16) { amb -= .16; add({ k: 'dot', x: R(0, W), y: H + 8, vx: R(-12, 18), vy: R(-55, -20), r: R(1.5, 4), life: R(5, 10), c: Math.random() < .8 ? '255,170,70' : '150,190,255', a: .55, sway: R(0, 6) }); } }
  let n = 0;
  for (const p of P) {
    p.t += dt; const q = p.t / p.life; if (q >= 1) continue; if (q < 0) { P[n++] = p; continue; }
    const f = 1 - q;
    if (p.k === 'dot') {
      p.vx *= 1 - (p.drag || 0) * dt; p.vy = p.vy * (1 - (p.drag || 0) * dt) + (p.g || 0) * dt; p.x += (p.vx + (p.sway ? Math.sin(p.t * 1.3 + p.sway) * 14 : 0)) * dt; p.y += p.vy * dt;
      cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (p.a || 1) * (p.sway ? Math.sin(Math.PI * q) : Math.min(1, f * 1.6));
      const r = p.r * (p.grow ? 1 + q * p.grow : .4 + .6 * f) * 2.6;
      if (p.streak) { const a = Math.atan2(p.vy, p.vx), l = Math.min(60, Math.hypot(p.vx, p.vy) * .06); cx.save(); cx.translate(p.x, p.y); cx.rotate(a); cx.drawImage(glow(p.c), -r - l, -r * .5, r * 2 + l, r); cx.restore(); }
      else cx.drawImage(glow(p.c), p.x - r, p.y - r, r * 2, r * 2);
    } else if (p.k === 'smoke') {
      p.x += p.vx * dt; p.y += p.vy * dt; const r = p.r * (1 + q * 1.8); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = .28 * f;
      const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, `rgba(${p.c},1)`); g.addColorStop(1, `rgba(${p.c},0)`); cx.fillStyle = g; cx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    } else if (p.k === 'ring') {
      const r = p.r * (1 - f * f * f) + 1; cx.save(); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = f * f * .8; cx.translate(p.x, p.y); cx.scale(1, p.sq || 1);
      const g = cx.createRadialGradient(0, 0, r * .45, 0, 0, r); g.addColorStop(0, `rgba(${p.c},0)`); g.addColorStop(.72, `rgba(${p.c},.28)`); g.addColorStop(.88, `rgba(${p.c},.75)`); g.addColorStop(1, `rgba(${p.c},0)`);
      cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill(); cx.restore();
    } else if (p.k === 'flash') {
      cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = f * (p.a || 1); const r = p.r * (.7 + q * .5); cx.drawImage(glow(p.c), p.x - r, p.y - r, r * 2, r * 2);
    } else if (p.k === 'slash') {
      const e = 1 - f * f * f, l = p.r; cx.save(); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = Math.min(1, f * 1.8); cx.translate(p.x, p.y); cx.rotate(p.rot);
      const g = cx.createLinearGradient(-l, 0, l, 0); g.addColorStop(0, `rgba(${p.c},0)`); g.addColorStop(Math.min(.98, e), '#fff'); g.addColorStop(1, `rgba(${p.c},0)`); cx.fillStyle = g;
      cx.beginPath(); cx.moveTo(-l, 0); cx.quadraticCurveTo(0, -p.w * f - 2, l, 0); cx.quadraticCurveTo(0, p.w * .3 * f, -l, 0); cx.fill(); cx.restore();
    } else if (p.k === 'shot') {
      const e = q * q, m = 1 - e, x = m * m * p.x0 + 2 * m * e * p.mx + e * e * p.x1, y = m * m * p.y0 + 2 * m * e * p.my + e * e * p.y1;
      cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 1; cx.drawImage(glow(p.c), x - p.r, y - p.r, p.r * 2, p.r * 2);
      for (let i = 0; i < 3; i++) add({ k: 'dot', x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-30, 30), vy: R(-30, 30), r: p.r * R(.12, .28), life: R(.2, .45), c: p.c });
    }
    P[n++] = p;
  }
  /* 途中で足された粒も残す */
  P = P.filter((p, i) => i < n || p.t === 0).filter(p => p.t < p.life);
  cx.globalAlpha = 1;
}
/* 光の層が端末の都合で止まると、最後の光が画面に残る（2026-12-28、スマホの写真）。場面が変わるときと、止まったときは、層ごと新しい物に取りかえる。飛んでいる光（P）はそのまま続く */
function renew() {
  const n = document.createElement('canvas'), c = n.getContext('2d'); n.id = 'fxc';
  if (!c) { cv.style.visibility = 'hidden'; return; }
  cv.replaceWith(n); cv.width = cv.height = 0; cv = n; cx = c; Object.keys(glowCache).forEach(k => { delete glowCache[k]; }); fit(); mind();
}
const mind = () => { const c = cv; c.addEventListener('contextlost', () => { if (c === cv) setTimeout(renew, 50); }); };
let run = 0, beat = 0;   // run: いま動いている輪の番号。beat: 最後に描いた時刻
function tick(t, id) {
  if (id !== run) return; beat = performance.now();
  try { if (cx.isContextLost && cx.isContextLost()) renew(); frame(t); } catch (e) { P = []; renew(); }
  requestAnimationFrame(q => tick(q, id));
}
function start() { const id = ++run; beat = performance.now(); requestAnimationFrame(t => { last = t; tick(t, id); }); }
mind(); start();
setInterval(() => { if (!document.hidden && performance.now() - beat > 1200) { renew(); start(); } }, 800);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { renew(); start(); } });
function burst(x, y, o) { for (let i = 0; i < o.n; i++) { const a = R(o.a0 == null ? 0 : o.a0, o.a1 == null ? 6.283 : o.a1), v = R(.25, 1) * o.v; add({ k: 'dot', x: x + R(-1, 1) * (o.sp || 0), y: y + R(-1, 1) * (o.sp || 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R(.4, 1) * o.r, life: R(.5, 1) * o.life, c: o.c[(Math.random() * o.c.length) | 0], g: o.g || 0, drag: o.drag == null ? 2 : o.drag, streak: o.streak }); } }
const FIRE = ['255,150,50', '255,205,100', '255,90,40'];
window.FX = {
  hit(x, y, s, big) {   // s = 札の幅
    add({ k: 'flash', x, y, r: s * (big ? 1.5 : .95), life: .2, c: '255,190,90' });
    add({ k: 'slash', x, y, r: s * (big ? 1.1 : .8), w: s * .3, rot: R(-1, -.4), life: .28, c: '255,200,120' });
    if (big) { add({ k: 'slash', x, y, r: s, w: s * .3, rot: R(.4, 1), life: .34, c: '255,140,80' }); add({ k: 'ring', x, y, r: s * 1.7, w: 9, life: .45, c: '255,170,80' }); }
    burst(x, y, { n: big ? 46 : 22, v: s * (big ? 7 : 4.6), r: s * .035, life: .6, c: FIRE, g: s * 6, streak: true });
    for (let i = 0; i < (big ? 6 : 3); i++) add({ k: 'smoke', x: x + R(-.3, .3) * s, y: y + R(-.2, .2) * s, vx: R(-30, 30), vy: R(-50, -15), r: s * R(.25, .45), life: R(.6, 1), c: '30,18,16' });
  },
  ward(x, y, s) { add({ k: 'flash', x, y, r: s * 1.1, life: .3, c: '130,215,255' }); add({ k: 'ring', x, y, r: s * 1.1, w: 6, life: .4, c: '170,235,255', sq: 1.2 }); burst(x, y, { n: 30, v: s * 4, r: s * .035, life: .7, c: ['170,235,255', '110,190,255'], g: s * 4, sp: s * .4 }); },
  death(x, y, s) { burst(x, y, { n: 44, v: s * 1.5, r: s * .04, life: 1.1, c: ['255,140,60', '255,90,50', '190,130,255'], g: -s * 1.6, sp: s * .42, drag: 1 }); for (let i = 0; i < 6; i++) add({ k: 'smoke', x: x + R(-.4, .4) * s, y: y + R(-.4, .4) * s, vx: R(-20, 20), vy: R(-60, -20), r: s * R(.3, .5), life: R(.8, 1.3), c: '35,25,45' }); },
  buff(x, y, s, c) { burst(x, y + s * .4, { n: 16, v: s * 1.4, r: s * .035, life: .8, c: [c || '150,255,170', '255,230,140'], g: -s * 2, sp: s * .35, a0: -2.4, a1: -.7, drag: 1 }); add({ k: 'flash', x, y, r: s * .8, life: .35, c: c || '150,255,170', a: .6 }); },
  land(x, y, s) { add({ k: 'ring', x, y: y + s * .55, r: s * .9, w: 5, life: .35, c: '255,215,150', sq: .3 }); for (let i = 0; i < 8; i++) add({ k: 'smoke', x: x + R(-.5, .5) * s, y: y + s * .6, vx: R(-70, 70), vy: R(-18, 4), r: s * R(.12, .24), life: R(.35, .6), c: '190,160,130' }); },
  gold(x, y, s) { add({ k: 'flash', x, y, r: s * 2, life: .5, c: '255,215,110' }); add({ k: 'ring', x, y, r: s * 2, w: 10, life: .7, c: '255,220,130' }); burst(x, y, { n: 70, v: s * 5, r: s * .05, life: 1.2, c: ['255,215,110', '255,245,200'], g: s * 3, streak: true }); },
  coins(x, y, s) { burst(x, y, { n: 14, v: s * 3, r: s * .04, life: .6, c: ['255,215,110'], g: s * 8, a0: -2.6, a1: -.5 }); },
  shot(a, b, s, dur, c) { const dx = b.x - a.x, dy = b.y - a.y; add({ k: 'shot', x0: a.x, y0: a.y, x1: b.x, y1: b.y, mx: a.x + dx / 2 - dy * .18, my: a.y + dy / 2 - Math.abs(dx) * .12, r: s * .26, life: dur, c: c || '255,150,60' }); },
  firework(x, y, s) { const c = [['255,120,90', '255,210,120'], ['120,200,255', '220,240,255'], ['255,215,110', '255,245,200']][(Math.random() * 3) | 0]; add({ k: 'flash', x, y, r: s, life: .4, c: c[0] }); burst(x, y, { n: 60, v: s * 3.2, r: s * .03, life: 1.5, c, g: s * .8, drag: 1.6, streak: true }); },
  fresh: renew,
  clear() { P = P.filter(p => p.sway); renew(); }
};
})();
