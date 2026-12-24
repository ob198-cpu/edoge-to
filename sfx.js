/* ミユキッス — 効果音（Web Audioでその場で合成）。window.Sfx.play(name) */
(function (root) {
'use strict';
let ctx = null, muted = false, bus = null;
try { muted = localStorage.getItem('hoshi-mute') === '1'; } catch (e) { /* 保存できない環境では毎回オン */ }

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    if (ctx) {   // 全部の音を、天幕の中のような短い残響と音量の抑えに通す
      const comp = ctx.createDynamicsCompressor(), dry = ctx.createGain(), wet = ctx.createGain(), rev = ctx.createConvolver();
      const n = Math.floor(ctx.sampleRate * 0.9), b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
      rev.buffer = b; bus = ctx.createGain(); dry.gain.value = 0.9; wet.gain.value = 0.22;
      bus.connect(dry); bus.connect(rev); rev.connect(wet); dry.connect(comp); wet.connect(comp); comp.connect(ctx.destination);
    } }
  if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 再生が許可されていない */ } }
  return ctx;
}
function tone(f, t, dur, type, vol, f2) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.03);
}
function noise(t, dur, vol, freq, q) {
  const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq || 800; f.Q.value = q || 0.8; g.gain.value = vol || 0.2;
  s.connect(f); f.connect(g); g.connect(bus); s.start(t);
}
const S = {
  click(t) { noise(t, 0.025, 0.22, 1700, 1.5); tone(240, t, 0.04, 'sine', 0.12, 150); },
  pick(t) { noise(t, 0.05, 0.12, 2600, 1); tone(420, t, 0.05, 'sine', 0.06, 640); },
  coin(t) { [2093, 2637, 3136].forEach((f, i) => { tone(f, t + i * 0.035, 0.22, 'sine', 0.06); tone(f * 2.76, t + i * 0.035, 0.09, 'sine', 0.025); }); noise(t, 0.03, 0.08, 6000, 2); },
  sell(t) { [3136, 2349, 2794].forEach((f, i) => { tone(f, t + i * 0.05, 0.2, 'sine', 0.05); tone(f * 2.76, t + i * 0.05, 0.08, 'sine', 0.02); }); },
  place(t) { noise(t, 0.05, 0.5, 900, 0.8); noise(t, 0.16, 0.45, 180, 0.9); tone(120, t, 0.16, 'sine', 0.4, 48); tone(310, t, 0.05, 'triangle', 0.12, 180); },
  reroll(t) { for (let i = 0; i < 4; i++) noise(t + i * 0.045, 0.05, 0.12, 1800 + i * 300, 2); },
  freeze(t) { tone(1800, t, 0.25, 'sine', 0.08, 900); tone(2400, t + 0.05, 0.25, 'sine', 0.05, 1200); },
  level(t) { tone(98, t, 1.2, 'sine', 0.35, 92); [523, 659, 784, 1047].forEach((f, i) => { tone(f, t + i * 0.07, 0.5, 'sine', 0.08); tone(f * 2.76, t + i * 0.07, 0.15, 'sine', 0.02); }); },
  triple(t) { [659, 784, 988, 1319, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.28, 'square', 0.06)); },
  spell(t) { tone(880, t, 0.3, 'sine', 0.1, 1760); tone(1320, t + 0.08, 0.3, 'sine', 0.07, 2640); },
  error(t) { tone(180, t, 0.16, 'sawtooth', 0.07, 140); },
  swing(t) { noise(t, 0.12, 0.12, 2400, 0.6); },
  hit(t) { noise(t, 0.05, 0.5, 2800, 0.6); noise(t, 0.18, 0.6, 320, 0.7); tone(150, t, 0.2, 'sine', 0.5, 42); },
  bighit(t) { noise(t, 0.06, 0.6, 3200, 0.5); noise(t, 0.4, 0.8, 200, 0.6); tone(110, t, 0.45, 'sine', 0.7, 28); tone(62, t + 0.02, 0.5, 'triangle', 0.3, 30); },
  ward(t) { tone(2100, t, 0.18, 'triangle', 0.12, 3200); noise(t, 0.08, 0.1, 5000, 3); },
  zap(t) { tone(900, t, 0.14, 'sawtooth', 0.06, 300); },
  buff(t) { tone(660, t, 0.1, 'triangle', 0.08, 990); },
  death(t) { tone(300, t, 0.3, 'triangle', 0.12, 70); },
  summon(t) { tone(300, t, 0.14, 'triangle', 0.09, 620); },
  start(t) { [0, 0.22, 0.38].forEach((d, i) => { tone(88, t + d, 0.5, 'sine', 0.6, 44); noise(t + d, 0.12, 0.4, 260, 0.8); }); tone(196, t + 0.38, 1.4, 'sine', 0.12, 190); tone(541, t + 0.38, 1.1, 'sine', 0.04); },
  win(t) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.1, 0.34, 'triangle', 0.13)); },
  lose(t) { [392, 349, 294, 220].forEach((f, i) => tone(f, t + i * 0.14, 0.36, 'triangle', 0.12)); },
  draw(t) { tone(440, t, 0.3, 'triangle', 0.1); tone(440, t + 0.2, 0.3, 'triangle', 0.1); },
};
root.Sfx = {
  play(name) { if (muted) return; const c = ac(); if (!c || !S[name]) return; try { S[name](c.currentTime); } catch (e) { /* 音が出せなくても遊べる */ } },
  get muted() { return muted; },
  toggle() { muted = !muted; try { localStorage.setItem('hoshi-mute', muted ? '1' : '0'); } catch (e) { /* 保存できなくてもよい */ } return muted; }
};
})(window);
