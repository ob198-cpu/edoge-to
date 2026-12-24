/* ミユキッス — ゲームエンジン v2（DOMに依存しない純粋なロジック）
   window.Engine として読み込む。状態 g はそのままJSONにできる。 */
(function (root) {
'use strict';

const MAX_BOARD = 7, MAX_HAND = 10, MAX_RANK = 6, START_HP = 40;
const COST_BUY = 3, GAIN_SELL = 1, COST_REROLL = 1;
const SHOP_SIZE = [0, 3, 4, 4, 5, 5, 6];
const UP_COST = [0, 5, 7, 8, 9, 10];           // ランクr→r+1の基本費用（毎ターン1ずつ下がる）
const POOL_COPIES = [0, 15, 13, 11, 9, 7, 5];

const CLANS = {
  kiko:   { name: '機巧', col: '#9fb2c4' },
  mori:   { name: '森霊', col: '#8ed46f' },
  ushio:  { name: '潮族', col: '#6cc0ea' },
  homura: { name: '焔族', col: '#f59052' },
  kage:   { name: '影',   col: '#8f7ac8' },
  hoshi:  { name: '星霊', col: '#f4d35e' },
  all:    { name: '全種族', col: '#ffb3f0' },
  none:   { name: '無所属', col: '#e8c9a0' }
};

const TRAITS = {
  kiko:   '機巧を雇うたび、お店の機巧がずっと+1/+1（後から並ぶ機巧にも付く）。機巧どうしは、重ねると合体する。',
  mori:   'ターン終了時、+1/+2。',
  ushio:  '「護符」が割れるたび、ずっと+2/+2。',
  homura: '舞台に出すと、自動でお店の団員を1人くべる。',
  kage:   '倒れるたび、ずっと+2/+2。',
  hoshi:  '舞台に出すと、アイテム「握り飯」を1枚得る。',
  all:    'どの種族としても数え、6種族の力をすべて持つ。結束にも、すべての種族で数える。'
};
const RACES = Object.keys(CLANS).filter(c => c !== 'none' && c !== 'all');

const KEYWORDS = {
  guard:  { name: 'かばう', desc: '敵の攻撃を先に引き受けて、ほかの団員を守る。' },
  ward:   { name: '護符',   desc: '受けるダメージを、最初の1回だけ0にする。' },
  venom:  { name: '毒牙',   desc: 'ダメージを与えるとき、相手の今の体力の半分を、ダメージに足す（端数は切り上げ）。' },
  twin:   { name: '連撃',   desc: '自分の番に、2回続けて攻撃する。1回目のあいだは無敵で、ダメージを受けない。' },
  cleave: { name: '薙ぎ払い', desc: 'ねらった相手の両隣にも、同じダメージを与える。' },
  revive: { name: '怨恨',   desc: '最初に倒れたとき、体力1で1度だけ立ち上がる。護符を持っていた団員は、護符も張り直す。' }
};
const TERMS = {   // 符ではない言葉の説明
  join: { name: '合体',   desc: '控えかお店の機巧を、舞台の機巧に重ねると1体になる。攻撃力・体力・符（「護符」など）・力を全部足す。何体でもよい。' },
  burn: { name: 'くべる', desc: 'お店でいちばん強い団員を1人燃やして、その攻撃力・体力・符（「護符」など。「かばう」はのぞく）をもらう。燃える団員は自動で決まる。取り置き中はくべられない。' },
  bond: { name: '結束', desc: '舞台の同じ種族が4人そろうと種族の力が2倍、6人そろうと4倍になる。合体した機巧は、重ねた数だけ数える。' },
  ring: { name: '年輪',   desc: '働くたびに、次に育つ量が1ずつ増える。' }
};
const KW = ['guard', 'ward', 'venom', 'twin', 'cleave', 'revive'];

/* ---------- 団長 ---------- */
const CAPTAINS = {
  gon:     { name: '大食らいのゴン', text: '体力55で始める。', art: { sp: 'bear', c: '#b98455', hat: 'chef', item: 'drum' } },
  mina:    { name: '値切りのミナ', text: '毎ターン、最初の入れ替えが無料。', art: { sp: 'fox', c: '#f08a4b', item: 'fan', hat: 'flower' } },
  roku:    { name: '目利きのロク', text: 'お店に並ぶ団員が1人多く、必ず1人は今のランク。今のランクの団員を雇うと、その団員に体力+1。', art: { sp: 'owl', c: '#9a8f86', item: 'mirror', hat: 'top' } },
  hagane:  { name: '鍛冶師ハガネ', text: '選んだ団員1人の攻撃力と体力に「お店のランク+1」を足す。', skill: { cost: 1, target: 'ally' }, art: { sp: 'human', c: '#e8b48c', h: '#3a2a22', item: 'hammer', hat: 'band', outfit: 1, a: '#7a4a2b' } },
  zeni:    { name: '金庫番ゼニー', text: '第3夜から、毎晩コインを1枚多くもらえる。', art: { sp: 'raccoon', c: '#8c8c9c', item: 'coin', hat: 'top' } },
  asa:     { name: '早起きのアサ', text: 'ランクを上げる値段が、いつもコイン2枚分安い。', art: { sp: 'bird', c: '#f6ecd6', a: '#e5484d', item: 'bell' } },
  tsumugi: { name: '糸紡ぎのツムギ', text: 'ターン終了時、いちばん左の団員の攻撃力に「お店のランク+3」を足す。', art: { sp: 'human', c: '#f3d2b3', h: '#5b3b6b', item: 'scroll', hat: 'flower', outfit: 1, a: '#c05a9a' } },
  raiden:  { name: '用心棒ライデン', text: '戦闘開始時、いちばん左の団員に「護符」を与える。', art: { sp: 'dog', c: '#d9b27a', item: 'shield', hat: 'helm', a: '#f6a93f' } },
  kagari:  { name: '篝火のカガリ', text: '戦闘開始時、敵全体に「お店のランク+1」ダメージ。', art: { sp: 'imp', c: '#e0624a', item: 'torch', hat: 'band', a: '#ffd24a' } },
  suzu:    { name: '鈴鳴らしのスズ', text: '2夜に1回、ターン終了時にランダムなアイテムを1枚得る（2夜目から）。', art: { sp: 'rabbit', c: '#f5e9f0', item: 'bell', hat: 'witch', a: '#7a5fb8' } },
  tome:    { name: '質屋のトメ', text: '団員を売ると、コインを1枚多くもらえる。毎晩の1人目だけは、3枚多い。', art: { sp: 'elder', c: '#e8c9a0', h: '#cfcfcf', item: 'coin', outfit: 1, a: '#3f6b5a' } },
  yami:    { name: '闇市のヤミ', text: '体力を1払い、コインを2枚もらう。', skill: { cost: 0, target: null }, art: { sp: 'cat', c: '#4a4458', c2: '#8f86a8', item: 'bottle', hat: 'hood', a: '#6f55ad' } },
  hina:    { name: '雛壇のヒナ', text: '団員が「極」になるたび、コインを4枚もらい、お店の全員にずっと+2/+2（後から並ぶ団員にも付く）。', art: { sp: 'human', c: '#f6dcc6', h: '#2a2030', hat: 'crown', item: 'fan', outfit: 1, a: '#e5484d' } },
  kiri:    { name: '霧隠れのキリ', text: '戦闘に負けたとき、受けるダメージが3分の2になる（端数は切り捨て、最低1）。', art: { sp: 'ghost', c: '#dfe7ef', hat: 'kasa', item: 'lantern' } },
  mari:    { name: '手毬のマリ', text: 'お店に並ぶ団員全員の攻撃力と体力に「お店のランク+1」を足す。', skill: { cost: 2, target: null }, art: { sp: 'squirrel', c: '#d98c5f', item: 'orb', hat: 'flower', a: '#58c79a' } },
  dai:     { name: '大工のダイ', text: '戦闘開始時、自分の全団員の体力に「お店のランク+1」を足す。', art: { sp: 'bear', c: '#8a6b52', item: 'pick', hat: 'helm', a: '#f6a93f' } }
};

/* ---------- 団員 ---------- */
const D = {};
function U(id, name, clan, tier, atk, hp, kw, text, hooks, art) {
  D[id] = Object.assign({ id, name, clan, tier, atk, hp, kw: kw || {}, text: text || null, art: art || { sp: 'human' } }, hooks || {});
}
/* 合体した機巧は、合体した団員の力も持つ（u.parts）。力は1つずつ順に働き、m() はその力の持ち主が「極」かどうかで決まる */
let PU = null, PK = 1;
const m = u => (u === PU ? PK : u.golden ? 2 : 1);
const has = (u, h) => !!D[u.id][h] || !!(u.parts && u.parts.some(x => D[x.id][h]));
function fire(u, h, ...a) {
  if (!u.parts) { if (D[u.id][h]) D[u.id][h](...a); return; }
  const pu = PU, pk = PK;
  [u].concat(u.parts).forEach(x => { if (D[x.id][h]) { PU = u; PK = x.golden ? 2 : 1; D[x.id][h](...a); } });
  PU = pu; PK = pk;
}
const isC = (u, c) => D[u.id].clan === c || (D[u.id].clan === 'all' && c !== 'none');
const mates = (p, s, c) => p.board.filter(u => u !== s && isC(u, c));
/* 機巧: お店の機巧をずっと強くする */
function addMk(p, n) { p.mk = (p.mk || 0) + n; p.shop.forEach(u => { if (isC(u, 'kiko')) buff(u, n, n); }); }
/* 焔族: お店でいちばん強い団員を1人くべて、攻撃力・体力・符（かばうはのぞく）をもらう。取り置き中はくべられない */
function burn(g, p, s, mult) {
  if (!p.shop.length || p.frozen) return false;
  let i = 0; p.shop.forEach((u, k) => { if (u.atk + u.hp > p.shop[i].atk + p.shop[i].hp) i = k; });
  const f = p.shop.splice(i, 1)[0], k = repeat(p.board, 'kisho') * (mult || 1);
  toPool(g, f); buff(s, f.atk * k, f.hp * k); KW.forEach(q => { if (f[q] && q !== 'guard') s[q] = true; });
  p.burnt = (p.burnt || 0) + 1; if (p.isHuman) (p.fire = p.fire || []).push({ uid: f.uid, id: f.id, to: s.uid, a: f.atk * k, h: f.hp * k });
  p.board.slice().forEach(b => fire(b, 'onBurn', g, p, b, s));
  return true;
}
const bellNight = g => g.turn % 2 === 0;   // スズの力が働く夜
function burnPlan(p, u) {   // 焔族の u を今舞台に出すと、だれが燃えて、どれだけもらえるか
  const q = Object.assign({}, p, { shop: p.shop.filter(x => x !== u), board: p.board.includes(u) ? p.board : p.board.concat([u]) }), f = fuelOf(q); if (!f) return null;
  const k = repeat(q.board, 'kisho') * bond(q, 'homura') * m(u); return { f: f, a: f.atk * k, h: f.hp * k, kw: KW.filter(x => f[x] && x !== 'guard' && !u[x]) };
}
function fuelOf(p) { if (!p.shop.length || p.frozen) return null; let b = p.shop[0]; p.shop.forEach(u => { if (u.atk + u.hp > b.atk + b.hp) b = u; }); return b; }   // 次にくべられる団員
/* 森霊: 年輪。働くたびに、次に育つ量が1ずつ増える */
const ring = u => (u && u.ring) || 0;
function ringUp(u) { u.ring = ring(u) + 1; }
const isUnit = x => !!x && !x.sp;
/* 種族の結束: 舞台の同じ種族が4人で種族の力が2倍、6人で4倍。合体した機巧は、重ねた数だけ数える */
const BOND = [4, 6], BONDX = 4, FAVOR = [3, 5];
const bondCount = (p, c) => p.board.reduce((n, u) => n + (isC(u, c) ? 1 + (c === 'kiko' && u.parts ? u.parts.length : 0) : 0), 0);
const bondOf = n => n >= BOND[1] ? BONDX : n >= BOND[0] ? 2 : 1;
const bond = (p, c) => (ban(p, 'same') ? 1 : bondOf(bondCount(p, c)));
/* お店の団員全員を、ずっと強くする */
function addShop(p, n) { p.shopUp = (p.shopUp || 0) + n; p.shop.forEach(u => buff(u, n, n)); }
function adjOf(p, u) { const i = p.board.indexOf(u); return [p.board[i - 1], p.board[i + 1]].filter(Boolean); }
function buff(u, a, h) { u.atk += a; u.hp += h; }
function gainUnit(g, p, id) { if (!id) return; if (p.hand.length < handMax(p)) { g.pool[id]--; p.hand.push(fresh(g, p, id)); } else lose(p, D[id].name); }
function gainMain(g, p) { const c = mainClan(p) || pick(g, RACES); gainUnit(g, p, pick(g, BUYABLE.filter(id => D[id].clan === c && D[id].tier <= p.rank && g.pool[id] > 0))); }   // 舞台でいちばん多い種族から1人
function others(p, s) { return p.board.filter(u => u !== s); }
function times(n, f) { for (let i = 0; i < n; i++) f(i); }
/* 「2回働く」力。同じ力は重ならず、いちばん多い回数だけ働く */
function repeat(units, id) { let n = 1; units.forEach(u => { if (u.id === id) n = Math.max(n, 1 + m(u)); }); return n; }
function endAll(g, p, skip, steps) {
  const n = repeat(p.board, 'okina');
  p.board.slice().forEach(u => { if (u !== skip && has(u, 'onTurnEnd')) times(n, () => step(p, steps, u, () => fire(u, 'onTurnEnd', g, p, u))); });
}
/* 画面で見せるために、だれの力で、だれが、どれだけ育ったかを残す */
function step(p, steps, u, f) {
  if (!steps) { f(); return; }
  const old = p.board.map(x => [x, x.atk, x.hp, x.ward]), mk = p.mk || 0, up = p.shopUp || 0; p.fire = [];
  f();
  const ch = old.filter(o => o[0].atk !== o[1] || o[0].hp !== o[2] || o[0].ward !== o[3]).map(o => ({ uid: o[0].uid, a: o[0].atk - o[1], h: o[0].hp - o[2], ward: o[0].ward && !o[3], atk: o[0].atk, hp: o[0].hp }));
  if (ch.length || p.fire.length || (p.mk || 0) > mk || (p.shopUp || 0) > up) steps.push({ up: (p.shopUp || 0) - up, upAll: p.shopUp || 0, by: u ? u.uid : null, ch: ch, fire: p.fire, mk: (p.mk || 0) - mk, mkAll: p.mk || 0 });
  p.fire = [];
}

// トークン
U('neji', 'ねじくず', 'kiko', 1, 1, 1, {}, null, { token: true }, { sp: 'golem', c: '#aab7c4', o: { ears: 'none' }, mark: 'gear' });
U('hei', '歯車兵', 'kiko', 1, 3, 3, { ward: 1 }, null, { token: true }, { sp: 'robot', c: '#8ea4bb', item: 'spear', a: '#ffd24a' });
U('hitodama', '人魂', 'kage', 1, 1, 1, {}, null, { token: true }, { sp: 'flame', c: '#b9a6ee' });

/* ランク1 */
U('zenmai', 'ぜんまいネズミ', 'kiko', 1, 2, 2, {}, g => `形見: 1/1の「ねじくず」を${g}体出す。`, {
  onDeath(C, s) { times(m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'mouse', c: '#b9c6d3', mark: 'gear' });
U('buriki', 'ブリキの盾番', 'kiko', 1, 2, 2, { ward: 1 }, null, {}, { sp: 'robot', c: '#c7b299', item: 'shield', a: '#3fa7d6' });
U('mebuki', '芽吹きの子', 'mori', 1, 1, 2, {}, (g, u) => `ターン終了時: 体力+${g * (1 + ring(u))}。「年輪」`, {
  ring: 1, onTurnEnd(g, p, s) { buff(s, 0, m(s) * (1 + ring(s))); ringUp(s); } }, { sp: 'sprout', c: '#a8e08a' });
U('donguri', 'どんぐり投げ', 'mori', 1, 3, 2, {}, g => `名乗り: 両隣の味方に+${g}/+${g}。`, {
  onPlay(g, p, s) { adjOf(p, s).forEach(u => buff(u, m(s), m(s))); } }, { sp: 'squirrel', c: '#c98a55', hat: 'band', a: '#5d9c5c' });
U('gyosho', '小舟の行商', 'ushio', 1, 3, 4, {}, g => `売るとコインを${1 + g}枚もらえる。`, { sellBonus: 1 }, { sp: 'seal', c: '#9fc6dc', hat: 'kasa', item: 'coin' });
U('shiomaneki', 'しおまねき', 'ushio', 1, 1, 2, { ward: 1 }, g => `これの「護符」が割れるたび、さらにずっと+${g}/+${g}。`, {
  onAllyWardLost(C, s, t) { if (t === s) C.grow(s, m(s), m(s)); } }, { sp: 'crab', c: '#f0728a' });
U('hinoko', '火の粉の精', 'homura', 1, 3, 2, {}, g => `形見: ランダムな敵1体に${2 * g}ダメージ。`, {
  onDeath(C, s) { const t = C.rnd(C.foes(s)); if (t) C.deal(t, 2 * m(s), s); } }, { sp: 'flame', c: '#ffb44a' });
U('sumiuri', '炭売りの小鬼', 'homura', 1, 1, 1, {}, g => `名乗り: コインを${g}枚もらえる。`, {
  onPlay(g, p, s) { p.gold += m(s); } }, { sp: 'imp', c: '#e8735a', item: 'coin' });
U('kageboshi', '影ぼうし', 'kage', 1, 2, 1, { revive: 1 }, null, {}, { sp: 'ghost', c: '#7d6bb0' });
U('komori', 'こうもり見習い', 'kage', 1, 2, 1, {}, g => `形見: 味方全員に攻撃+${g}。`, {
  onDeath(C, s) { C.friends(s).forEach(t => { C.buff(t, m(s), 0); }); } }, { sp: 'bat', c: '#8f7ac8' });
U('hoshikuzu', '星くずの子', 'hoshi', 1, 1, 3, {}, g => `アイテムを使うたび、攻撃+${g}。`, {
  onSpell(g, p, s) { buff(s, m(s), 0); } }, { sp: 'starkid', c: '#ffe27a' });
U('tsukimi', '月見うさぎ', 'hoshi', 1, 2, 2, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'rabbit', c: '#fff4d6', mark: 'moon' });
U('yojinbo', '野良の用心棒', 'none', 1, 3, 4, { guard: 1 }, null, {}, { sp: 'dog', c: '#c9a27a', hat: 'band', mark: 'scar' });
U('noraneko', 'のら猫', 'none', 1, 2, 3, {}, g => `名乗り: お店に並ぶ団員全員に+${2 * g}/+${g}。`, {
  onPlay(g, p, s) { p.shop.forEach(u => buff(u, 2 * m(s), m(s))); } }, { sp: 'cat', c: '#e8d9c0' });

/* ランク2 */
U('haguruma', '歯車職人', 'kiko', 2, 2, 2, {}, g => `名乗り: お店の団員全員がずっと+${g}/+${g}（後から並ぶ団員にも付く）。`, {
  onPlay(g, p, s) { addShop(p, m(s)); } }, { sp: 'human', c: '#f0cba8', h: '#6b4a2b', item: 'wrench', hat: 'gearhat', outfit: 1, a: '#7f97ad' });
U('haihin', '廃品ゴーレム', 'kiko', 2, 4, 3, {}, g => `形見: 1/1の「ねじくず」を${2 * g}体出す。`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'golem', c: '#a58f7a' });
U('nejimaki', 'ねじ巻き鳥', 'kiko', 2, 2, 4, {}, g => `これに機巧が合体するたび、さらに+${3 * g}/+${3 * g}。`, {
  onMerge(g, p, s, t) { if (s === t) buff(s, 3 * m(s), 3 * m(s)); } }, { sp: 'bird', c: '#c9d6e2', a: '#f6a93f', mark: 'gear' });
U('koke', '苔むす守り手', 'mori', 2, 2, 6, { guard: 1 }, g => `ダメージを受けて生き残るたび、攻撃+${2 * g}。`, {
  onDamaged(C, s) { C.buff(s, 2 * m(s), 0); } }, { sp: 'turtle', c: '#9ccf7a', a: '#5d8f4f' });
U('kafun', '花粉はこび', 'mori', 2, 1, 1, {}, g => `ターン終了時: 他の味方からランダムに2人、+${g}/+${g}。`, {
  onTurnEnd(g, p, s) { const L = others(p, s); for (let i = 0; i < 2 && L.length; i++) buff(L.splice(Math.floor(rand(g) * L.length), 1)[0], m(s), m(s)); } }, { sp: 'bee', c: '#ffd24a' });
U('kinoko', 'きのこ番', 'mori', 2, 3, 3, {}, (g, u) => `ターン終了時: 攻撃+${g * (1 + ring(u))}。「年輪」`, {
  ring: 1, onTurnEnd(g, p, s) { buff(s, m(s) * (1 + ring(s)), 0); ringUp(s); } }, { sp: 'sprout', c: '#f1e3c8', o: { ears: 'none' }, hat: 'shellhat', item: 'spear' });
U('dokutoge', '岩礁の毒トゲ', 'ushio', 2, 5, 5, { venom: 1 }, null, {}, { sp: 'puffer', c: '#e9d27a' });
U('nakagai', '波止場の仲買人', 'ushio', 2, 2, 3, {}, g => g === 1 ? '名乗り: 左隣の味方に「護符」を与える。' : '名乗り: 両隣の味方に「護符」を与える。', {
  onPlay(g, p, s) { const i = p.board.indexOf(s); (m(s) > 1 ? [p.board[i - 1], p.board[i + 1]] : [p.board[i - 1]]).filter(Boolean).forEach(u => { u.ward = true; }); } }, { sp: 'seal', c: '#8fb0c4', hat: 'top', item: 'book', a: '#3a8ec0' });
U('amimoto', '網元の見習い', 'ushio', 2, 4, 4, {}, g => `売ると、舞台でいちばん多い種族の団員（お店のランク以下）をランダムに${g}人、控えに加える。`, {
  onSold(g, p, s) { times(m(s), () => gainMain(g, p)); checkTriple(g, p); } }, { sp: 'fish', c: '#6cc0ea', item: 'net' });
U('taimatsu', 'たいまつ持ち', 'homura', 2, 3, 2, {}, g => `戦闘開始時: ランダムな敵1体に、自分の攻撃力${g === 2 ? 'の2倍の' : 'と同じ'}ダメージ。`, {
  onCombatStart(C, s) { const n = s.atk * m(s), t = C.rnd(C.foes(s)); if (t) C.deal(t, n, s); } }, { sp: 'imp', c: '#f08a5a', item: 'torch' });
U('haikaburi', '灰かぶりの闘士', 'homura', 2, 2, 3, {}, g => `味方がくべるたび、+${2 * g}/+${2 * g}。`, {
  onBurn(g, p, s) { buff(s, 2 * m(s), 2 * m(s)); } }, { sp: 'human', c: '#e2b48f', h: '#7a7a85', hat: 'band', outfit: 1, a: '#e0622f', e: 'angry' });
U('hibana', '火花散らし', 'homura', 2, 2, 3, {}, g => `お店の札を入れ替えるとき、消える団員を1人くべる（1夜に${2 * g}回まで）。`, {
  onReroll(g, p, s) { if (s.night !== g.turn) { s.night = g.turn; s.cnt = 0; } if (s.cnt < 2 * m(s) && burn(g, p, s)) s.cnt++; } }, { sp: 'flame', c: '#ff7a45', hat: 'band', a: '#ffe27a' });
U('hakamori', '墓守りフクロウ', 'kage', 2, 2, 2, {}, g => `形見: 味方からランダムに1人、ずっと+${2 * g}/+${2 * g}。`, {
  onDeath(C, s) { const t = C.rnd(C.friends(s)); if (t) C.grow(t, 2 * m(s), 2 * m(s)); } }, { sp: 'owl', c: '#7f72a8', item: 'lantern' });
U('tozoku', '月夜の盗賊', 'kage', 2, 3, 3, { twin: 1 }, g => `戦いで敵を倒すたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onKill(C, s) { C.loot(s); } }, { sp: 'raccoon', c: '#9a90b5', hat: 'hood', a: '#4a3f6b' });
U('kagefumi', '影踏み童子', 'kage', 2, 3, 2, {}, g => `形見: 1/1の「人魂」を${2 * g}体出す。`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'hitodama', false)); } }, { sp: 'human', c: '#d9cfe8', h: '#3a2f55', outfit: 1, a: '#6f55ad', e: 'happy' });
U('deshi', '星読みの弟子', 'hoshi', 2, 2, 3, {}, g => `アイテムを3枚使うたび、団員1人に使うアイテムがずっと+${g}/+${g}多く上がる。`, {
  onSpell(g, p, s) { if (p.spellsAll % 3 === 0) p.star = (p.star || 0) + m(s); } }, { sp: 'human', c: '#f3d9b8', h: '#4a5fa8', hat: 'witch', item: 'book', outfit: 1, a: '#4a5fa8' });
U('nagare', '流れ星の使い', 'hoshi', 2, 3, 3, {}, g => `名乗り: アイテム「研ぎ石」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'toishi')); } }, { sp: 'starkid', c: '#ffd76a', hat: 'band', a: '#e5484d' });
U('hoshiuri', '星売りの少年', 'hoshi', 2, 4, 4, {}, g => `売ると、ランク3以下のアイテムを${g}枚得る。`, {
  onSold(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3))); } }, { sp: 'human', c: '#f3e2d0', h: '#f4f4ff', hat: 'hood', item: 'orb', a: '#3a4a8c' });
U('gakushi', '旅の楽師', 'none', 2, 1, 2, {}, g => `ターン終了時: 他の味方から種族のちがう2人に、+${g}/+${g}。`, {
  onTurnEnd(g, p, s) { const L = others(p, s).filter(u => D[u.id].clan !== 'none'), t = pick(g, L), w = t && pick(g, L.filter(u => D[u.id].clan !== D[t.id].clan)); if (w) [t, w].forEach(u => buff(u, m(s), m(s))); } }, { sp: 'human', c: '#f0cfae', h: '#8a5a33', item: 'violin', hat: 'top', outfit: 1, a: '#b0965f' });
U('monban', '門番の大男', 'none', 2, 3, 5, { guard: 1 }, g => `ターン終了時: 「かばう」を持つ味方全員に体力+${g}。`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.guard) buff(u, 0, m(s)); }); } }, { sp: 'bear', c: '#a07a5a', hat: 'helm', item: 'shield', a: '#b0965f' });
U('kujiya', 'くじ引き屋', 'none', 2, 2, 2, {}, g => `名乗り: ランク2以下の団員をランダムに${g}人、控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => gainUnit(g, p, drawId(g, 2))); checkTriple(g, p); } }, { sp: 'fox', c: '#f2a65a', item: 'fan', hat: 'kasa' });

/* ランク3 */
U('jouki', '蒸気の重騎', 'kiko', 3, 4, 5, { ward: 1, guard: 1 }, null, {}, { sp: 'robot', c: '#7f97ad', hat: 'helm', item: 'spear', a: '#e5484d' });
U('drone', '修繕ドローン', 'kiko', 3, 2, 3, {}, g => `ターン終了時: お店の団員全員がずっと+${g}/+${g}（後から並ぶ団員にも付く）。`, {
  onTurnEnd(g, p, s) { addShop(p, m(s)); } }, { sp: 'robot', c: '#d6e0ea', back: 'wings', e: 'one', a: '#e5484d' });
U('tokei', '時計塔の番人', 'kiko', 3, 3, 4, {}, g => `毎晩2人目の団員を雇うと、舞台でいちばん多い種族の団員（お店のランク以下）をランダムに${g}人、控えに加える。`, {
  onBuy(g, p, s, o) { if (p.bought === 2) times(m(s), () => gainMain(g, p)); } }, { sp: 'golem', c: '#c8b089', hat: 'top', item: 'bell', back: 'gear' });
U('kataribe', '古樹の語り部', 'mori', 3, 1, 3, {}, g => `ターン終了時: 他の味方全員に+${g}/+${g}。「年輪」を持つ味方は、年輪がさらに${g}つ増える。`, {
  onTurnEnd(g, p, s) { others(p, s).forEach(u => { buff(u, m(s), m(s)); if (D[u.id].ring) times(m(s), () => ringUp(u)); }); } }, { sp: 'tree', c: '#c9a26b' });
U('ibara', '茨の番人', 'mori', 3, 4, 6, {}, g => `名乗り: 右隣の味方に+${3 * g}/+${5 * g}と「かばう」を与える。`, {
  onPlay(g, p, s) { const t = p.board[p.board.indexOf(s) + 1]; if (t) { buff(t, 3 * m(s), 5 * m(s)); t.guard = true; } } }, { sp: 'frog', c: '#7fc46f', item: 'spear', back: 'leaves' });
U('tanemaki', '種まき娘', 'mori', 3, 4, 6, {}, g => `名乗り: 味方の「ターン終了時」の力を、今すぐ${g}回働かせる。`, {
  onPlay(g, p, s) { times(m(s), () => endAll(g, p, s)); } }, { sp: 'human', c: '#f3d6b8', h: '#6a9a3a', hat: 'flower', item: 'scroll', outfit: 1, a: '#5d9c5c' });
U('tsurishi', '深みの釣り師', 'ushio', 3, 5, 6, {}, g => `味方の「護符」が割れるたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onAllyWardLost(C, s) { C.loot(s); } }, { sp: 'cat', c: '#b9c9d6', hat: 'kasa', item: 'rod' });
U('miko', '潮呼びの巫女', 'ushio', 3, 3, 4, {}, g => `ターン終了時: 「護符」を持つ味方全員に+${2 * g}/+${2 * g}。`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, 2 * m(s), 2 * m(s)); }); } }, { sp: 'mer', c: '#f3d6c6', h: '#3a8ec0', item: 'staff', a: '#bfeaff' });
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 4, {}, g => `味方の「護符」が割れるたび、ずっと+${2 * g}/+${2 * g}。`, {
  onAllyWardLost(C, s) { C.grow(s, 2 * m(s), 2 * m(s)); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
U('hifuki', '火吹き芸人', 'homura', 3, 2, 3, { cleave: 1 }, g => `ターン終了時: お店の団員を${g}人くべる。`, {
  onTurnEnd(g, p, s) { times(m(s), () => burn(g, p, s)); } }, { sp: 'human', c: '#eac09a', h: '#c0392b', item: 'torch', hat: 'band', outfit: 1, a: '#e0622f' });
U('yogan', '溶岩の子', 'homura', 3, 4, 8, {}, g => `ダメージを受けて生き残るたび、ランダムな敵1体に${2 * g}ダメージ。`, {
  onDamaged(C, s) { const t = C.rnd(C.foes(s)); if (t) C.deal(t, 2 * m(s), s); } }, { sp: 'golem', c: '#c0503a', back: 'aura', a: '#ffd24a' });
U('bakuchiku', '爆竹売り', 'homura', 3, 5, 5, {}, g => `売ると、いちばん左の味方（どの種族でもよい）が、お店の団員を${2 * g}人くべる。`, {
  onSold(g, p, s) { times(2 * m(s), () => { if (p.board[0]) burn(g, p, p.board[0]); }); } }, { sp: 'fox', c: '#ef8f5a', item: 'bomb', hat: 'band' });
U('kagenui', '影縫い', 'kage', 3, 4, 3, {}, g => `形見: 右隣の味方に、自分の攻撃力${g === 2 ? 'の2倍' : 'と同じだけ'}の攻撃力を足す。`, {
  onDeath(C, s) { const t = C.side(s.side)[s.idx]; if (t && t.hp > 0) C.buff(t, s.atk * m(s), 0); } }, { sp: 'cat', c: '#5a5070', c2: '#9a90b5', hat: 'hood', item: 'sword', a: '#3a2f55' });
U('chochin', '提灯おばけ', 'kage', 3, 3, 3, { revive: 1, guard: 1 }, null, {}, { sp: 'lamp', c: '#f0a35a' });
U('yotaka', '夜鷹', 'kage', 3, 4, 4, {}, g => `戦闘開始時: 左隣の味方を倒し、その攻撃力と体力${g === 2 ? 'の2倍' : ''}を自分に足す。`, {
  onCombatStart(C, s) { const a = C.side(s.side), t = a[a.indexOf(s) - 1]; if (t && t.hp > 0) { C.buff(s, t.atk * m(s), t.hp * m(s)); C.fell(t); } } }, { sp: 'bird', c: '#5f557a', hat: 'hood', a: '#3a2f55', e: 'angry' });
U('gakusha', '天文の学者', 'hoshi', 3, 2, 3, {}, g => `ターン開始時: ランク2以下のアイテムを${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 2))); } }, { sp: 'elder', c: '#ecd2b0', h: '#d8d8e8', hat: 'witch', item: 'mirror', outfit: 1, a: '#4a5fa8' });
U('odorite', '星祭りの踊り手', 'hoshi', 3, 2, 3, {}, g => `アイテムを使うたび、両隣の味方に+${2 * g}/+${2 * g}。`, {
  onSpell(g, p, s) { adjOf(p, s).forEach(u => buff(u, 2 * m(s), 2 * m(s))); } }, { sp: 'rabbit', c: '#ffe9a8', item: 'fan', back: 'stars' });
U('inseki', '隕石拾い', 'hoshi', 3, 4, 4, {}, g => `名乗り: アイテム「星の砂」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'hoshisuna')); } }, { sp: 'starkid', c: '#f4c95e', item: 'pick', hat: 'helm' });
U('mekiki', '市場の目利き', 'none', 3, 3, 3, {}, g => `名乗り: お店でいちばんランクの高い団員を${g}人、ただで控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => { if (!p.shop.length || p.hand.length >= handMax(p)) return; let i = 0; p.shop.forEach((u, k) => { if (D[u.id].tier > D[p.shop[i].id].tier) i = k; }); p.hand.push(p.shop.splice(i, 1)[0]); }); checkTriple(g, p); } }, { sp: 'human', c: '#efd0b0', h: '#2f2a3a', hat: 'top', item: 'mirror', outfit: 1, a: '#6b4a8a' });
U('shihan', '旅の師範', 'none', 3, 4, 5, {}, g => `名乗り: 両隣の味方の攻撃力を${g + 1}倍にする（増えるのは${10 * g}まで）。`, {
  onPlay(g, p, s) { adjOf(p, s).forEach(u => buff(u, Math.min(u.atk * m(s), 10 * m(s)), 0)); } }, { sp: 'elder', c: '#e6c6a0', h: '#eeeeee', item: 'staff', hat: 'kasa', outfit: 1, a: '#7a5632' });
U('rikishi', '大食い力士', 'all', 3, 2, 4, { guard: 1 }, g => `これにアイテムを使うたび、さらに+${2 * g}/+${2 * g}。`, {
  onFed(g, p, s) { buff(s, 2 * m(s), 2 * m(s)); } }, { sp: 'bear', c: '#f0cba8', c2: '#f7e3cf', hat: 'band', a: '#3a4a8a', e: 'angry' });

/* ランク4 */
U('taisho', 'からくり大将', 'kiko', 4, 4, 6, {}, g => g === 1 ? '戦闘開始時: 両隣の味方に、自分の攻撃力と体力の半分を足す。' : '戦闘開始時: 両隣の味方に、自分の攻撃力と体力と同じだけ足す。', {
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s), x = Math.floor(s.atk * m(s) / 2), y = Math.floor(s.hp * m(s) / 2); [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => C.buff(u, x, y)); } }, { sp: 'robot', c: '#b08f5a', hat: 'crown', item: 'fan', a: '#e5484d' });
U('bakuretsu', '爆裂ぜんまい箱', 'kiko', 4, 3, 3, {}, g => `形見: 敵全員に${2 * g}ダメージ。`, {
  onDeath(C, s) { C.foes(s).forEach(t => C.deal(t, 2 * m(s), s)); } }, { sp: 'golem', c: '#5a5568', item: 'bomb', e: 'angry' });
U('kumitate', '組み立て工', 'kiko', 4, 5, 5, {}, g => g === 1 ? '形見: 3/3「護符」の歯車兵を1体出す。' : '形見: 6/6「護符」の歯車兵を1体出す。', {
  onDeath(C, s) { C.summon(s.side, s.idx, 'hei', s.golden); } }, { sp: 'human', c: '#e8c4a0', h: '#4a4a55', hat: 'gearhat', item: 'hammer', outfit: 1, a: '#7f97ad' });
U('ootsuno', '実りの大角鹿', 'mori', 4, 4, 5, {}, g => `形見: 味方全員に+${2 * g}/+${2 * g}。`, {
  onDeath(C, s) { C.friends(s).forEach(t => { C.buff(t, 2 * m(s), 2 * m(s)); }); } }, { sp: 'deer', c: '#c99a66', back: 'leaves' });
U('kumanushi', '森の主', 'mori', 4, 6, 6, {}, (g, u) => `ターン終了時: +${g * (4 + ring(u))}/+${g * (4 + ring(u))}。「年輪」`, {
  ring: 1, onTurnEnd(g, p, s) { const n = m(s) * (4 + ring(s)); buff(s, n, n); ringUp(s); } }, { sp: 'bear', c: '#6f8f5a', c2: '#b9d6a0', back: 'leaves', e: 'sleepy' });
U('tsuta', 'つたの織り姫', 'mori', 4, 4, 5, {}, g => `ターン終了時: 両隣の味方に+${2 * g}/+${2 * g}。`, {
  onTurnEnd(g, p, s) { adjOf(p, s).forEach(u => buff(u, 2 * m(s), 2 * m(s))); } }, { sp: 'human', c: '#8a6a4c', h: '#4f8a3c', hat: 'flower', a: '#6fae4a' });
U('oago', '深海の大顎', 'ushio', 4, 6, 10, { venom: 1, guard: 1 }, null, {}, { sp: 'shark', c: '#6f8fb0' });
U('okami', '真珠商の女将', 'ushio', 4, 5, 7, {}, g => `ターン開始時: 「護符」を持たない味方${g}人に「護符」を与える（左から順に）。`, {
  onTurnStart(g, p, s) { let n = m(s); p.board.forEach(u => { if (n && !u.ward) { u.ward = true; n--; } }); } }, { sp: 'mer', c: '#f3d6c6', h: '#c05a9a', hat: 'shellhat', item: 'coin' });
U('ooname', '大波乗り', 'ushio', 4, 4, 5, {}, g => `戦いで味方の「護符」が割れたら、すぐに張り直す（1回の戦いで${2 * g}回まで）。`, {
  onAllyWardLost(C, s, t) { if ((s.again || 0) < 2 * m(s) && t.hp > 0 && !t.ward) { s.again = (s.again || 0) + 1; C.give(t, 'ward'); } } }, { sp: 'whale', c: '#5f9fd0', back: 'bubbles' });
U('gouka', '業火の将', 'homura', 4, 4, 4, {}, g => `味方がくべるたび、味方全員に+${g}/+${g}。`, {
  onBurn(g, p, s) { p.board.forEach(u => { buff(u, m(s), m(s)); }); } }, { sp: 'imp', c: '#c0392b', hat: 'helm', item: 'sword', a: '#ffd24a' });
U('funka', '噴火獣', 'homura', 4, 4, 4, {}, g => `戦闘開始時: ランダムな敵に、この対戦でくべた数だけダメージを${2 * g}回。`, {
  onCombatStart(C, s) { const n = C.info(s).burnt || 0; times(2 * m(s), () => { const t = C.rnd(C.foes(s)); if (t) C.deal(t, n, s); }); } }, { sp: 'dragon', c: '#d0553a', back: 'aura' });
U('hanabi', '花火師', 'homura', 4, 4, 4, {}, g => `ターン終了時: 両隣の味方（どの種族でもよい）が、お店の団員を${g}人ずつくべる。`, {
  onTurnEnd(g, p, s) { adjOf(p, s).forEach(u => times(m(s), () => burn(g, p, u))); } }, { sp: 'human', c: '#eac6a0', h: '#2f2a3a', hat: 'band', item: 'bomb', outfit: 1, a: '#3a4a8a' });
U('watashi', '冥府の渡し守', 'kage', 4, 4, 5, {}, g => `味方が倒れるたび、ずっと+${2 * g}/+${2 * g}。`, {
  onAllyDeath(C, s) { C.grow(s, 2 * m(s), 2 * m(s)); } }, { sp: 'elder', c: '#cfc6de', h: '#8a80a8', hat: 'hood', item: 'spear', outfit: 1, a: '#4a3f6b' });
U('nakime', '泣き女', 'kage', 4, 3, 6, {}, g => `味方が倒れるたび、倒れたその味方はずっと+${2 * g}/+${2 * g}（どの種族でもよい）。`, {
  onAllyDeath(C, s, d) { if (d.src) C.grow(d, 2 * m(s), 2 * m(s)); } }, { sp: 'ghost', c: '#c9d6f0', hat: 'flower' });
U('kagemusha', '影武者', 'kage', 4, 6, 8, {}, g => `味方の「形見」が${g + 1}回働く。`, {}, { sp: 'human', c: '#4a4458', h: '#2a2438', hat: 'hood', item: 'sword', outfit: 1, a: '#2f2a3a', e: 'glow', blush: 0 });
U('seiza', '星座の導き手', 'hoshi', 4, 4, 5, {}, g => `ターン終了時: 今夜使ったアイテム1種類につき、他の味方全員に+${g}/+${g}。`, {
  onTurnEnd(g, p, s) { const n = Object.keys(p.kinds || {}).length * m(s); if (n) others(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'owl', c: '#e9dca8', hat: 'witch', item: 'staff', a: '#4a5fa8' });
U('ryusei', '流星の射手', 'hoshi', 4, 6, 5, {}, g => `戦闘開始時: ランダムな敵に${4 * g}ダメージ。今夜使ったアイテム1枚につき、もう1回。`, {
  onCombatStart(C, s) { times(1 + (C.info(s).used || 0), () => { const t = C.rnd(C.foes(s)); if (t) C.deal(t, 4 * m(s), s); }); } }, { sp: 'rabbit', c: '#ffeeb8', item: 'bow', hat: 'band', a: '#4a5fa8' });
U('futago', '双子星の姉妹', 'hoshi', 4, 5, 7, {}, g => `毎晩、最初に使うアイテムが${g + 1}回働く。`, {}, { sp: 'human', c: '#f6e6da', h: '#e8ecff', item: 'orb', a: '#4a5cb0' });
U('yose', '寄せ集め隊長', 'all', 4, 3, 3, {}, g => `戦闘開始時: 他の味方の種族1種類につき+${2 * g}/+${2 * g}。`, {
  onCombatStart(C, s) { const set = {}; C.side(s.side).forEach(u => { if (u !== s) RACES.forEach(c => { if (isC(u, c)) set[c] = 1; }); }); const n = Object.keys(set).length; C.buff(s, 2 * m(s) * n, 2 * m(s) * n); } }, { sp: 'fox', c: '#e8a05a', hat: 'crown', item: 'fan' });
U('oyakata', '鍛冶屋の親方', 'none', 4, 4, 5, {}, g => `名乗り: 他の味方全員に攻撃+${2 * g}。`, {
  onPlay(g, p, s) { others(p, s).forEach(u => buff(u, 2 * m(s), 0)); } }, { sp: 'bear', c: '#8a6a55', hat: 'band', item: 'hammer', a: '#e5484d' });
U('soken', '双剣の用心棒', 'none', 4, 5, 5, { twin: 1 }, g => `戦闘開始時: 「かばう」を持つ味方1人につき、+${3 * g}/+${3 * g}。`, {
  onCombatStart(C, s) { const n = C.side(s.side).filter(u => u.guard).length; C.buff(s, 3 * m(s) * n, 3 * m(s) * n); } }, { sp: 'dog', c: '#e0d6c8', hat: 'kasa', item: 'sword', mark: 'scar' });

/* ランク5 */
U('seikou', '星鋼の巨兵', 'kiko', 5, 6, 6, { ward: 1 }, g => g === 1 ? '形見: 3/3「護符」の歯車兵を2体出す。' : '形見: 6/6「護符」の歯車兵を2体出す。', {
  onDeath(C, s) { times(2, () => C.summon(s.side, s.idx, 'hei', s.golden)); } }, { sp: 'golem', c: '#7f8fb0', hat: 'helm', item: 'hammer', mark: 'star', a: '#ffd24a' });
U('gishi', '大からくり技師', 'kiko', 5, 4, 5, {}, g => `団員を雇うたび、お店の団員全員がずっと+${g}/+${g}（後から並ぶ団員にも付く）。`, {
  onBuy(g, p, s, o) { addShop(p, m(s)); } }, { sp: 'elder', c: '#e6c8a8', h: '#b9c6d3', hat: 'gearhat', item: 'wrench', outfit: 1, a: '#7f97ad' });
U('wakagi', '世界樹の若木', 'mori', 5, 3, 9, {}, (g, u) => `ターン終了時: 他の味方全員に+${g * (1 + ring(u))}/+${g * (1 + ring(u))}。「年輪」`, {
  ring: 1, onTurnEnd(g, p, s) { const n = m(s) * (1 + ring(s)); others(p, s).forEach(u => buff(u, n, n)); ringUp(s); } }, { sp: 'tree', c: '#d9b27a', hat: 'halo' });
U('okina', '花咲かの翁', 'mori', 5, 4, 5, {}, g => `味方の「ターン終了時」の力が${g + 1}回働く。`, {}, { sp: 'elder', c: '#ecd0b0', h: '#ffffff', hat: 'flower', item: 'staff', outfit: 1, a: '#e58fa6' });
U('kaijin', '海神の使い', 'ushio', 5, 6, 8, { ward: 1 }, g => `味方の「護符」が割れるたび、その味方はずっと+${3 * g}/+${3 * g}。`, {
  onAllyWardLost(C, s, t) { C.grow(t, 3 * m(s), 3 * m(s)); } }, { sp: 'mer', c: '#cfe8f0', h: '#2f6fa8', hat: 'crown', item: 'spear', a: '#ffd24a' });
U('banto', '大店の番頭', 'ushio', 5, 6, 8, {}, g => `名乗り: 「護符」を持つ味方全員に+${5 * g}/+${5 * g}。`, {
  onPlay(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, 5 * m(s), 5 * m(s)); }); } }, { sp: 'seal', c: '#b0c4d4', hat: 'top', item: 'coin', a: '#ffd24a' });
U('hidori', '熾天の火鳥', 'homura', 5, 7, 4, { revive: 1, cleave: 1 }, null, {}, { sp: 'bird', c: '#ff9a3c', a: '#ffe27a', back: 'aura', hat: 'crown' });
U('kisho', '炎の鬼将', 'homura', 5, 5, 5, {}, g => `味方がくべてもらう攻撃力と体力が${g + 1}倍になる。`, {}, { sp: 'imp', c: '#a8322a', hat: 'crown', item: 'spear', back: 'aura' });
U('yoruou', '夜の王', 'kage', 5, 5, 7, {}, g => `形見: この戦いで先に倒れた味方を${2 * g}体まで体力1で呼び戻す。`, {
  onDeath(C, s) { const gr = C.grave(s.side); for (let i = 0; i < 2 * m(s) && gr.length; i++) { const d = gr.shift(); C.summon(s.side, s.idx, d.id, d.golden, { atk: d.atk, hp: 1, ward: false, revive: false, guard: d.guard, venom: d.venom, twin: d.twin, cleave: d.cleave, src: d.src, parts: d.parts }); } } }, { sp: 'bat', c: '#5a4a8a', hat: 'crown', back: 'cape', a: '#a8322a' });
U('karitori', '刈り取りの影', 'kage', 5, 6, 7, { venom: 1 }, g => `敵を倒すたび、味方全員はずっと+${g}/+${g}。`, {
  onKill(C, s) { C.side(s.side).forEach(t => { if (t.hp > 0) C.grow(t, m(s), m(s)); }); } }, { sp: 'ghost', c: '#3f3a55', hat: 'hood', item: 'pick', a: '#2a2438', blush: 0 });
U('furashi', '星降らしの巫女', 'hoshi', 5, 4, 6, {}, g => `アイテムを使うたび、味方全員に+${g}/+${g}。`, {
  onSpell(g, p, s) { p.board.forEach(u => { buff(u, m(s), m(s)); }); } }, { sp: 'human', c: '#f6e0cc', h: '#f4d35e', hat: 'halo', item: 'orb', outfit: 1, a: '#f6ecd6', back: 'stars' });
U('hokuto', '北斗の剣士', 'hoshi', 5, 8, 9, {}, g => `名乗り: この対戦で使ったアイテム1枚につき、+${g}/+${g}。`, {
  onPlay(g, p, s) { const n = (p.spellsAll || 0) * m(s); buff(s, n, n); } }, { sp: 'starkid', c: '#ffe9a0', item: 'sword', hat: 'band', a: '#3a4a8a' });
U('kensei', '白銀の剣聖', 'all', 5, 5, 5, { twin: 1 }, g => `敵を倒すたび、ずっと+${2 * g}/+${2 * g}。`, {
  onKill(C, s) { C.grow(s, 2 * m(s), 2 * m(s)); } }, { sp: 'cat', c: '#f1f1f5', hat: 'helm', item: 'sword', a: '#3fa7d6' });
U('yakusha', '千両役者', 'none', 5, 7, 8, {}, g => `味方の「名乗り」が${g + 1}回働く。`, {}, { sp: 'fox', c: '#f6ecd6', c2: '#ffffff', item: 'fan', hat: 'crown', mark: 'scar' });

/* ランク6 */
U('shiro', '天守のからくり城', 'kiko', 6, 9, 11, { guard: 1, ward: 1 }, g => `機巧が合体するたび、味方全員に+${3 * g}/+${3 * g}。`, {
  onMerge(g, p, s) { p.board.forEach(u => { buff(u, 3 * m(s), 3 * m(s)); }); } }, { sp: 'golem', c: '#6f7f9a', hat: 'crown', item: 'shield', back: 'gear', a: '#e5484d' });
U('eikyu', '永久機関', 'kiko', 6, 6, 6, {}, g => `ターン終了時: いちばん左の味方に、お店の団員がずっと強くなった分${g === 2 ? 'の2倍' : ''}だけ、攻撃力と体力を足す。`, {
  onTurnEnd(g, p, s) { const n = ((p.mk || 0) + (p.shopUp || 0)) * m(s); if (n) buff(p.board[0], n, n); } }, { sp: 'robot', c: '#e9d79a', hat: 'halo', item: 'orb', back: 'gear', a: '#3fa7d6' });
U('sennen', '千年の世界樹', 'mori', 6, 6, 12, {}, (g, u) => `ターン終了時: 他の味方全員に+${g * (3 + ring(u))}/+${g * (3 + ring(u))}。「年輪」`, {
  ring: 1, onTurnEnd(g, p, s) { const n = m(s) * (3 + ring(s)); others(p, s).forEach(u => buff(u, n, n)); ringUp(s); } }, { sp: 'tree', c: '#b98f5a', hat: 'crown', back: 'leaves' });
U('daiseirei', '森の大精霊', 'mori', 6, 7, 7, {}, g => `形見: 味方全員に、舞台の「年輪」の合計${g === 2 ? 'の2倍' : ''}だけ攻撃力と体力を足す（少なくとも+${5 * g}/+${5 * g}）。`, {
  onDeath(C, s) { const L = C.friends(s), n = Math.max(5, L.reduce((x, u) => x + ring(u), 0)) * m(s); L.forEach(t => C.buff(t, n, n)); } }, { sp: 'deer', c: '#e9f3d6', hat: 'halo', back: 'leaves' });
U('daio', '海の大王', 'ushio', 6, 8, 8, {}, g => `戦闘開始時: 左から${3 * g}人の味方に「護符」を与え、「護符」を持つ味方全員はずっと+${2 * g}/+${2 * g}。`, {
  onCombatStart(C, s) { C.side(s.side).slice(0, 3 * m(s)).forEach(u => C.give(u, 'ward')); C.side(s.side).forEach(u => { if (u.ward) C.grow(u, 2 * m(s), 2 * m(s)); }); } }, { sp: 'whale', c: '#3f7fc0', hat: 'crown', item: 'spear', back: 'bubbles' });
U('shinen', '深淵の大だこ', 'ushio', 6, 6, 9, {}, g => `戦闘開始時: いちばん攻撃力の高い敵${g === 2 ? '2体' : ''}を仕留める。`, {
  onCombatStart(C, s) { times(m(s), () => { const f = C.foes(s); if (!f.length) return; let t = f[0]; f.forEach(x => { if (x.atk > t.atk) t = x; }); C.deal(t, 9999, s); }); } }, { sp: 'octo', c: '#5a4a8a', hat: 'crown', e: 'angry' });
U('dairyu', '大噴火の竜', 'homura', 6, 8, 6, { cleave: 1 }, g => `名乗り: お店の団員を全部くべる${g === 2 ? '（もらう攻撃力と体力は2倍）' : ''}。`, {
  onPlay(g, p, s) { while (burn(g, p, s, m(s))) { } } }, { sp: 'dragon', c: '#b0302a', hat: 'crown', back: 'aura' });
U('entei', '不滅の炎帝', 'homura', 6, 7, 7, { revive: 1 }, g => `ターン終了時: 左から3人の味方が、お店の団員を${g}人ずつくべる。`, {
  onTurnEnd(g, p, s) { times(m(s), () => p.board.slice(0, 3).forEach(u => burn(g, p, u))); } }, { sp: 'flame', c: '#ff5a3c', hat: 'crown', item: 'staff', a: '#ffe27a' });
U('tokoyo', '常夜の女王', 'kage', 6, 6, 8, {}, g => `戦闘開始時: 左から${3 * g}人の味方（どの種族でもよい）に「怨恨」を与える。味方が「怨恨」で立ち上がるたび、その味方はずっと+${3 * g}/+${3 * g}。`, {
  onCombatStart(C, s) { let n = 3 * m(s); C.side(s.side).forEach(u => { if (n > 0 && u !== s && !u.revive) { C.give(u, 'revive'); n--; } }); },
  onAllyRise(C, s, t) { C.grow(t, 3 * m(s), 3 * m(s)); } }, { sp: 'ghost', c: '#e6dcf5', hat: 'crown', item: 'staff', a: '#6f55ad' });
U('tamakui', '魂喰らい', 'kage', 6, 6, 6, {}, g => `味方が倒れるたび、味方全員はずっと+${g}/+${g}。`, {
  onAllyDeath(C, s) { C.side(s.side).forEach(t => { if (t.hp > 0) C.grow(t, m(s), m(s)); }); } }, { sp: 'bat', c: '#3a2f55', hat: 'hood', e: 'glow', m: 'teeth', a: '#2a2438', blush: 0 });
U('kenja', '銀河の大賢者', 'hoshi', 6, 5, 8, {}, g => `ターン開始時: アイテムを${g}枚得る。団員1人に使うアイテムが、ずっと+${g}/+${g}多く上がる。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, p.rank))); p.star = (p.star || 0) + m(s); } }, { sp: 'elder', c: '#e9d6c0', h: '#c9c0f0', hat: 'witch', item: 'staff', outfit: 1, a: '#2f2a6b', back: 'stars' });
U('suisei', '彗星の騎士', 'hoshi', 6, 9, 8, { twin: 1, ward: 1 }, g => `ほかの味方1人にアイテムを使うと、これにも同じ効果が${g === 2 ? '2回' : ''}働く（「写し絵」はのぞく）。`, {}, { sp: 'starkid', c: '#bfe6ff', hat: 'helm', item: 'spear', a: '#ffd24a' });
U('dancho', '伝説の旅団長', 'all', 6, 8, 10, {}, g => '戦闘開始時: 両隣の味方に「連撃」を与える。', {
  onCombatStart(C, s) { const a = C.side(s.side); const i = a.indexOf(s); [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => C.give(u, 'twin')); } }, { sp: 'bear', c: '#d9a05a', hat: 'crown', item: 'sword', back: 'cape', a: '#a8322a' });
U('maneki', '金の招き猫', 'none', 6, 6, 9, {}, g => `ターン開始時: コインを${2 * g}枚もらえる。団員を雇うたび、味方全員に+${g}/+${g}。`, {
  onTurnStart(g, p, s) { p.gold += 2 * m(s); },
  onBuy(g, p, s) { p.board.forEach(u => buff(u, m(s), m(s))); } }, { sp: 'cat', c: '#ffd24a', c2: '#fff1b8', item: 'coin', hat: 'halo', e: 'happy' });

const BUYABLE = Object.keys(D).filter(id => !D[id].token);

/* ---------- アイテム ---------- */
const SPELLS = {
  onigiri:   { name: '握り飯', cost: 1, rank: 1, target: 'ally', text: '団員1人に+2/+2。', fx(g, p, t) { buff(t, 2, 2); } },
  toishi:    { name: '研ぎ石', cost: 1, rank: 1, target: 'ally', text: '団員1人に攻撃+3。', fx(g, p, t) { buff(t, 3, 0); } },
  kinotate:  { name: '木の盾', cost: 1, rank: 1, target: 'ally', text: '団員1人に体力+1と「かばう」を与える。', fx(g, p, t) { buff(t, 0, 1); t.guard = true; } },
  hesokuri:  { name: 'へそくり', cost: 1, rank: 1, target: null, text: '次の夜、コインを2枚多くもらえる。', fx(g, p) { p.nextGold += 2; } },
  omamori:   { name: 'お守り札', cost: 3, rank: 2, target: 'ally', text: '団員1人に「護符」を与える。', fx(g, p, t) { t.ward = true; } },
  kubiwa:    { name: '番犬の首輪', cost: 1, rank: 2, target: 'ally', text: '団員1人に体力+3と「かばう」を与える。', fx(g, p, t) { buff(t, 0, 3); t.guard = true; } },
  yobisuzu:  { name: '呼び込みの鈴', cost: 2, rank: 2, target: null, text: 'お店の団員を入れ替える。舞台でいちばん多い種族だけが並ぶ。', fx(g, p) {
    const c = mainClan(p), L = BUYABLE.filter(id => D[id].clan !== c && c); rollShop(g, p, false, true, L); } },
  nefuda:    { name: '値札はがし', cost: 2, rank: 2, target: null, text: '今夜、次に雇う団員1人が無料になる。', fx(g, p) { p.freeBuy++; } },
  ozara:     { name: '宴の大皿', cost: 2, rank: 2, target: null, text: '味方全員に+1/+1。', fx(g, p) { p.board.forEach(u => buff(u, 1, 1)); } },
  hoshisuna: { name: '星の砂', cost: 2, rank: 3, target: 'ally', text: '団員1人に+4/+4。', fx(g, p, t) { buff(t, 4, 4); } },
  shippo:    { name: '変化の七宝', cost: 4, rank: 3, target: null, text: 'ランダムな7つのアイテムから1つを選ぶと、そのアイテムに変化する（お店のランクまで）。', fx(g, p) { offerItems(g, p); } },
  hane:      { name: '火鳥の羽', cost: 3, rank: 4, target: 'ally', text: '団員1人に「怨恨」を与える。', fx(g, p, t) { t.revive = true; } },
  utsushie:  { name: '写し絵', cost: 5, rank: 4, target: 'ally', text: '選んだ団員と同じ団員を1人、控えに加える（「極」は選べない）。',
    ok(t) { return !t.golden && !D[t.id].token; },
    fx(g, p, t) { if (p.hand.length < handMax(p)) { if (g.pool[t.id] > 0) g.pool[t.id]--; p.hand.push(fresh(g, p, t.id)); checkTriple(g, p); } } },
  ryuhige:   { name: '龍のひげ', cost: 3, rank: 4, target: 'ally', text: '団員1人に+10/+10。', fx(g, p, t) { buff(t, 10, 10); } },
  waraji:    { name: '疾風の草鞋', cost: 3, rank: 5, target: 'ally', text: '団員1人に「連撃」を与える。', fx(g, p, t) { t.twin = true; } },
  dokubin:   { name: '毒の小瓶', cost: 4, rank: 5, target: 'ally', text: '団員1人に「毒牙」を与える。', fx(g, p, t) { t.venom = true; } },
  senryo:    { name: '千両箱', cost: 3, rank: 5, target: null, text: '味方全員に+2/+2。', fx(g, p) { p.board.forEach(u => buff(u, 2, 2)); } }
};
const SPELL_IDS = Object.keys(SPELLS);

/* ---------- 禁止カード ---------- */
const BANS = {
  captain: { name: '団長の力', text: '自分の団長の力が働かない。その代わり、体力50で始める。' },
  item:    { name: 'アイテム', text: 'お店にアイテムが並ばず、もらうこともできない。' },
  reroll:  { name: '入れ替え', text: 'お店の札を入れ替えられない。その代わり、並ぶ団員が1人多い。' },
  kiwami:  { name: '極', text: '同じ団員が3人そろっても「極」にならない。' },
  rank:    { name: '高いランク', text: 'お店のランクは4までしか上がらない。' },
  seat:    { name: '大所帯', text: '舞台に置けるのは6人まで。戦いの途中で出てくる団員は数えない。' },
  first:   { name: '一番乗り', text: '戦いが始まると、自分のいちばん左の団員がすぐに倒れる（「形見」や「怨恨」は働く）。' },
  clan:    { name: '推しの種族', text: '舞台でいちばん多い種族は、自分のお店に並ばない。' },
  same:    { name: '結束', text: '同じ種族がそろっても、種族の力が強くならない。' },
  buy:     { name: 'まとめ買い', text: '1夜に雇える団員は1人まで。' },
  onplay:  { name: '名乗り', text: '自分の団員の「名乗り」が働かない。' },
  hand:    { name: 'ため込み', text: '控えに持てるのは3枚まで。' }
};
const ban = (p, k) => !!(p.ban && p.ban[k]);
const pw = p => (ban(p, 'captain') ? null : p.cap);          // 働いている団長の力
const handMax = p => (ban(p, 'hand') ? 3 : MAX_HAND);
const boardMax = p => (ban(p, 'seat') ? 6 : MAX_BOARD);
const rankMax = p => (ban(p, 'rank') ? 4 : MAX_RANK);
const canPlay = () => true;
const SAME_NG = '「同じ種族 禁止」のため、同じ種族は舞台に2人までです';
function drawBans(seed, n) { const g = { rs: (seed ^ 0x5bd1e995) | 0 || 1 }; return shuffle(g, Object.keys(BANS)).slice(0, n); }
function offerItems(g, p) {   // 変化の七宝。2回働くときは、続けてもう1度選ぶ
  const L = SPELL_IDS.filter(id => id !== 'shippo' && SPELLS[id].rank <= Math.max(2, p.rank)), o = [];
  while (o.length < 7 && L.length) o.push(L.splice(Math.floor(rand(g) * L.length), 1)[0]);
  o.sort((a, b) => SPELL_IDS.indexOf(a) - SPELL_IDS.indexOf(b));
  if (p.discover) (p.discoverQ = p.discoverQ || []).push(o); else p.discover = o;
}

/* ---------- 乱数（状態は g.rs に持つ） ---------- */
function rand(g) {
  g.rs = (g.rs + 0x6D2B79F5) | 0;
  let t = Math.imul(g.rs ^ (g.rs >>> 15), 1 | g.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function pick(g, arr) { return arr.length ? arr[Math.floor(rand(g) * arr.length)] : null; }
function shuffle(g, arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand(g) * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }

/* ---------- 戦闘 ---------- */
function combat(boardA, boardB, rnd, log, opts) {
  opts = opts || {};
  let n = 0, depth = 0;
  const events = [];
  let hits = [], buffs = [];
  const loot = [0, 0];
  const info = [opts.A || {}, opts.B || {}];   // その旅団の、お店の機巧の強化（mk）・くべた数（burnt）・今夜使ったアイテムの数（used）
  const sides = [{ units: [], grave: [], next: 0 }, { units: [], grave: [], next: 0 }];
  [boardA, boardB].forEach((b, si) => {
    b.forEach(u => {
      const c = { uid: 'c' + (n++), id: u.id, atk: u.atk, hp: u.hp, golden: !!u.golden, side: si, src: u, dead: false, killer: null, had: !!u.ward };
      KW.forEach(k => { c[k] = !!u[k]; }); if (u.parts) c.parts = u.parts; if (u.ring) c.ring = u.ring;
      sides[si].units.push(c);
    });
  });
  const view = u => { const v = { uid: u.uid, id: u.id, atk: u.atk, hp: u.hp, golden: u.golden }; KW.forEach(k => { v[k] = u[k]; }); if (u.parts) v.parts = u.parts; if (u.ring) v.ring = u.ring; return v; };
  const snap = () => [sides[0].units.map(view), sides[1].units.map(view)];
  const ev = e => { if (log) events.push(e); };
  const flush = () => { if (hits.length || buffs.length) { ev({ t: 'hit', hits: hits, buffs: buffs, boards: log ? snap() : null }); hits = []; buffs = []; } };
  const live = u => !u.dead && u.hp > 0;

  const C = {
    rnd: arr => (arr.length ? arr[Math.floor(rnd() * arr.length)] : null),
    side: si => sides[si].units,
    foes: u => sides[1 - u.side].units.filter(live),
    friends: u => sides[u.side].units.filter(x => x !== u && live(x)),
    grave: si => sides[si].grave,
    deal: (t, amt, s) => deal(t, amt, s),
    info: u => info[u.side],
    fell(u) { u.hp = 0; },
    loot(u) { if ((u.loot || 0) < 2 * m(u)) { u.loot = (u.loot || 0) + 1; loot[u.side]++; } },
    buff(u, a, h) { if (!a && !h) return; u.atk += a; u.hp += h; if (log) buffs.push({ uid: u.uid, a: a, h: h }); },
    grow(u, a, h) { u.atk += a; u.hp += h; if (u.src) { u.src.atk += a; u.src.hp += h; } if (log) buffs.push({ uid: u.uid, a: a, h: h, keep: !!u.src }); },   // 戦いが終わっても残る
    give(u, k) { if (!u[k]) { u[k] = true; if (k === 'ward') u.had = true; if (log) buffs.push({ uid: u.uid, kw: k }); } },
    summon(si, idx, id, golden, over) {
      const s = sides[si];
      if (s.units.length >= MAX_BOARD) return null;
      const d = D[id], mult = golden ? 2 : 1;
      const u = { uid: 'c' + (n++), id: id, atk: d.atk * mult, hp: d.hp * mult, golden: !!golden, side: si, src: null, dead: false, killer: null };
      KW.forEach(k => { u[k] = !!d.kw[k]; });
      Object.assign(u, over || {}); u.had = u.ward;
      idx = Math.min(idx, s.units.length);
      s.units.splice(idx, 0, u);
      if (idx < s.next) s.next++;
      return u;
    }
  };

  function deal(t, amt, src) {
    if (amt <= 0 || t.dead) return;
    if (t.safe) { hits.push({ uid: t.uid, safe: true, src: src ? src.uid : null }); return; }   // 連撃の1回目
    if (t.ward) {
      t.ward = false;
      hits.push({ uid: t.uid, ward: true, src: src ? src.uid : null });
      if (isC(t, 'ushio')) { const k = 2 * m(t) * (info[t.side].bu || 1); C.grow(t, k, k); }   // 潮族の力
      if (depth < 40) {
        depth++;
        sides[t.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyWardLost', C, a, t); });
        depth--;
      }
      return;
    }
    const bite = src && src.venom && t.hp > 0 ? Math.ceil(t.hp / 2) : 0;   // 毒牙
    amt += bite; t.hp -= amt;
    hits.push({ uid: t.uid, amt: amt, src: src ? src.uid : null, bite: bite });
    if (t.hp <= 0) { if (!t.killer) t.killer = src || null; }
    else if (has(t, 'onDamaged') && depth < 40) { depth++; fire(t, 'onDamaged', C, t); depth--; }
  }

  function resolveDeaths() {
    let loops = 0;
    while (loops++ < 100) {
      const batch = [];
      sides.forEach(s => {
        const mine = [];
        for (let i = 0; i < s.units.length;) {
          const u = s.units[i];
          if (u.hp <= 0) { u.dead = true; u.idx = i; s.units.splice(i, 1); if (i < s.next) s.next--; mine.push(u); } else i++;
        }
        mine.reverse().forEach(u => batch.push(u));   // 右から処理すると左側の位置がずれない
      });
      if (!batch.length) break;
      batch.forEach(d => {
        const dd = D[d.id];
        if (isC(d, 'kage') && !dd.token) { const k = 2 * m(d) * (info[d.side].bk || 1); C.grow(d, k, k); }   // 影の力
        if (d.killer && live(d.killer)) fire(d.killer, 'onKill', C, d.killer, d);
        if (has(d, 'onDeath')) times(repeat(sides[d.side].units.filter(live), 'kagemusha'), () => fire(d, 'onDeath', C, d));
        sides[d.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyDeath', C, a, d); });
        if (d.revive) {   // 怨恨: 護符を持っていた団員は、護符も張り直す
          const r = C.summon(d.side, d.idx, d.id, d.golden, { atk: d.atk, hp: 1, ward: d.had, revive: false, guard: d.guard, venom: d.venom, twin: d.twin, cleave: d.cleave, src: d.src, parts: d.parts, ring: d.ring });
          if (r) sides[d.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyRise', C, a, r); });
        } else if (!dd.token && d.id !== 'yoruou') sides[d.side].grave.push(d);
      });
      flush();
      ev({ t: 'sync', boards: log ? snap() : null });
    }
  }
  function settle() { flush(); resolveDeaths(); }

  let turn = sides[0].units.length > sides[1].units.length ? 0 : sides[1].units.length > sides[0].units.length ? 1 : (rnd() < 0.5 ? 0 : 1);
  ev({ t: 'start', boards: log ? snap() : null, first: turn });

  // 禁止カード「一番乗り」: いちばん左の団員が、始まってすぐに倒れる
  [0, 1].forEach(si => { const u = info[si].first && sides[si].units[0]; if (u) { ev({ t: 'fx', uid: u.uid, ban: 'first' }); u.hp = 0; settle(); } });
  // 団長の戦闘開始効果
  [[opts.capA, opts.rankA], [opts.capB, opts.rankB]].forEach((x, si) => {
    const cap = x[0], rank = x[1] || 1, us = sides[si].units;
    if (!us.length) return;
    if (cap === 'raiden') C.give(us[0], 'ward');
    if (cap === 'dai') us.slice().forEach(u => C.buff(u, 0, rank + 1));
    if (cap === 'kagari') sides[1 - si].units.filter(live).forEach(t => deal(t, rank + 1, null));
    if (hits.length || buffs.length) { ev({ t: 'cap', side: si }); settle(); }
  });
  // 団員の戦闘開始効果
  [turn, 1 - turn].forEach(si => {
    sides[si].units.slice().forEach(u => {
      if (live(u) && has(u, 'onCombatStart')) {
        ev({ t: 'fx', uid: u.uid });
        fire(u, 'onCombatStart', C, u);
        settle();
      }
    });
  });

  function nextAttacker(s) {
    const L = s.units.length;
    for (let k = 0; k < L; k++) { const i = (s.next + k) % L; if (s.units[i].atk > 0) { s.next = i; return s.units[i]; } }
    return null;
  }

  let steps = 0, stall = 0;
  while (sides[0].units.length && sides[1].units.length) {
    if (++steps > 400) break;
    const s = sides[turn];
    if (s.next >= s.units.length) s.next = 0;
    const att = nextAttacker(s);
    if (!att) { if (++stall >= 2) break; turn = 1 - turn; continue; }
    stall = 0;
    const swings = att.twin ? 2 : 1;
    for (let k = 0; k < swings; k++) {
      if (att.dead || !sides[1 - turn].units.length) break;
      s.units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyAttack', C, a, att); });
      if (hits.length || buffs.length) settle();
      const foes = sides[1 - turn].units;
      if (att.dead || att.hp <= 0 || !foes.length) break;
      const guards = foes.filter(u => u.guard);
      const tgt = C.rnd(guards.length ? guards : foes);
      att.safe = swings === 2 && k === 0;
      ev({ t: 'attack', from: att.uid, to: tgt.uid, safe: att.safe, boards: log ? snap() : null });
      const ti = foes.indexOf(tgt);
      const nb = att.cleave ? [foes[ti - 1], foes[ti + 1]].filter(Boolean) : [];
      const aAtk = att.atk, tAtk = tgt.atk;
      deal(tgt, aAtk, att);
      nb.forEach(x => deal(x, aAtk, att));
      deal(att, tAtk, tgt);
      settle(); att.safe = false;
    }
    if (!att.dead) { const i = s.units.indexOf(att); if (i >= 0) s.next = i + 1; }
    turn = 1 - turn;
  }

  const a = sides[0].units.length, b = sides[1].units.length;
  const winner = (a && !b) ? 0 : (b && !a) ? 1 : -1;
  const tiers = winner < 0 ? 0 : sides[winner].units.reduce((x, u) => x + D[u.id].tier, 0);
  ev({ t: 'end', winner: winner });
  return { winner: winner, tiers: tiers, events: events, loot: loot, timeout: steps > 400 };
}

/* ---------- ゲーム進行 ---------- */
function makeUnit(g, id, golden) {
  const d = D[id], mult = golden ? 2 : 1;
  const u = { uid: 'u' + (g.uidc++), id: id, atk: d.atk * mult, hp: d.hp * mult, golden: !!golden };
  KW.forEach(k => { u[k] = !!d.kw[k]; });
  return u;
}
/* お店・ごほうび・力で新しく手に入る団員。機巧には、お店の機巧の強化が付いている */
function fresh(g, p, id) { const u = makeUnit(g, id); if (isC(u, 'kiko') && p.mk) buff(u, p.mk, p.mk); return u; }
function toPool(g, u) { if (isUnit(u)) [u].concat(u.parts || []).forEach(x => { if (!D[x.id].token) g.pool[x.id] += x.golden ? 3 : 1; }); }
const HAND_FULL = '控えがいっぱいです。';
function lose(p, name) { if (p.isHuman) p.lost = (p.lost || []).concat(name); }   // 控えがいっぱいで受け取れなかった札。画面で知らせる
function giveSpell(g, p, sid) { if (!sid || ban(p, 'item')) return; if (p.hand.length < handMax(p)) p.hand.push({ uid: 's' + (g.uidc++), sp: sid }); else lose(p, SPELLS[sid].name); }
/* お店のランクに近いアイテムほど出やすい */
function randomSpell(g, maxRank) { const L = []; SPELL_IDS.forEach(id => { const d = maxRank - SPELLS[id].rank; if (d >= 0) times(d <= 1 ? 3 : d === 2 ? 2 : 1, () => L.push(id)); }); return pick(g, L); }

function drawId(g, maxTier, exactTier, exclude) {
  let total = 0; const c = [];
  BUYABLE.forEach(id => {
    const d = D[id];
    if (g.pool[id] <= 0) return;
    if (exactTier ? d.tier !== exactTier : d.tier > maxTier) return;
    if (exclude && exclude.indexOf(id) >= 0) return;
    c.push(id); total += g.pool[id];
  });
  if (!c.length) return null;
  let r = rand(g) * total;
  for (let i = 0; i < c.length; i++) { r -= g.pool[c[i]]; if (r < 0) return c[i]; }
  return c[c.length - 1];
}

function shopSize(p) { return SHOP_SIZE[p.rank] + (pw(p) === 'roku' ? 1 : 0) + (ban(p, 'reroll') ? 1 : 0); }
function baseUpCost(p) { return p.rank >= rankMax(p) ? 0 : Math.max(0, UP_COST[p.rank] - (pw(p) === 'asa' ? 2 : 0)); }

function mainClan(p) {   // 舞台でいちばん多い種族。同じ数なら、左にいるほう
  const n = {}; let c = null; p.board.forEach(u => { const k = D[u.id].clan; if (k !== 'none' && k !== 'all') n[k] = (n[k] || 0) + 1; });
  p.board.forEach(u => { const k = D[u.id].clan; if (n[k] && (!c || n[k] > n[c])) c = k; }); return c;
}
function rollShop(g, p, keep, noSpell, exclude) {
  if (!keep) { p.shop.forEach(u => toPool(g, u)); p.shop = []; if (!noSpell) p.spell = null; }
  const size = shopSize(p), top = ban(p, 'clan') && mainClan(p); if (top) exclude = (exclude || []).concat(BUYABLE.filter(id => D[id].clan === top));
  const fc = !exclude && !ban(p, 'clan') && p.rank >= FAVOR[0] && mainClan(p), fav = fc && bondCount(p, fc) >= 2 ? (p.rank >= FAVOR[1] ? 2 : 1) : 0;
  const favNot = fav ? BUYABLE.filter(id => D[id].clan !== fc) : null; p.shop.forEach(u => { u.fav = false; });
  while (p.shop.length < size) {
    const own = fav && p.shop.filter(u => isC(u, fc)).length < Math.min(fav, size - 1) && drawId(g, p.rank, 0, favNot);
    if (own) { g.pool[own]--; const w = fresh(g, p, own); if (p.shopUp) buff(w, p.shopUp, p.shopUp); w.fav = true; p.shop.push(w); continue; }
    const best = pw(p) === 'roku' && p.shop.length === size - 1 && !p.shop.some(u => D[u.id].tier === p.rank);
    const id = (best && drawId(g, 0, p.rank, exclude)) || drawId(g, p.rank, 0, exclude) || (exclude && drawId(g, p.rank));
    if (!id) break;
    g.pool[id]--;
    const nu = fresh(g, p, id); if (p.shopUp) buff(nu, p.shopUp, p.shopUp);
    p.shop.push(nu);
  }
  if (!p.spell && !noSpell && !ban(p, 'item')) p.spell = randomSpell(g, p.rank);
}

function newGame(seed, humanCap, opts) {
  opts = opts || {};
  const g = { rs: (seed | 0) || 1, uidc: 1, turn: 0, pool: {}, players: [], ghost: null, over: false, pairs: [] };
  BUYABLE.forEach(id => { g.pool[id] = POOL_COPIES[D[id].tier]; });
  let caps = shuffle(g, Object.keys(CAPTAINS));
  if (humanCap) caps = [humanCap].concat(caps.filter(c => c !== humanCap));
  for (let i = 0; i < 8; i++) {
    const cap = caps[i];
    g.players.push({
      idx: i, cap: cap, name: CAPTAINS[cap].name, isHuman: i === 0 && !opts.allBots,
      hp: cap === 'gon' ? 55 : START_HP, maxHp: cap === 'gon' ? 55 : START_HP, rank: 1, gold: 0, upCost: 0,
      board: [], hand: [], shop: [], spell: null, frozen: false, freeRerolls: 0, freeBuy: 0, nextGold: 0, spellsCast: 0, skillUsed: false,
      discover: null, alive: true, place: 0, lastOpp: -1, nextOpp: -1, streak: 0, shown: [], shownTurn: 0,
      style: Math.floor(rand(g) * 3) - 1, fav: null, lean: pick(g, RACES), zeal: 3 + Math.floor(rand(g) * 4)
    });
  }
  if (opts.bans) {   // 禁止カードは、人間の団長だけに付く
    const p = g.players[0]; p.ban = {}; opts.bans.forEach(k => { p.ban[k] = 1; });
    if (ban(p, 'captain')) p.hp = p.maxHp = 50;
  }
  g.level = opts.level || null;
  g.players.forEach(p => { p.upCost = baseUpCost(p) + 1; });  // 1ターン目の開始時に1下がる
  return g;
}

/* 難易度: 禁止カードの枚数と、相手の強さ */
const LEVELS = {   // foe: 第3夜から、相手がもらうコインの増減。each: 何夜ごとか
  easy:    { name: 'イージー', cards: 0, foe: -1, each: 1 },
  normal: { name: 'ノーマル', cards: 1, foe: -1, each: 1 },
  hard: { name: 'ハード', cards: 2, foe: -1, each: 2 },
  inferno: { name: 'インフェルノ', cards: 3, foe: 0, each: 1 }
};
const foeGold = (g, p) => { const l = LEVELS[g.level]; return l && p.idx && g.turn >= 3 && g.turn % l.each === 0 ? l.foe : 0; };
const POINTLESS = { item: ['suzu'], reroll: ['mina'], kiwami: ['hina'], captain: [] };   // 禁止カードのせいで力が無意味になる団長は、候補に出さない

function captainChoices(seed, n, bans) {
  const g = { rs: (seed | 0) || 1 };
  const no = [].concat(...(bans || []).map(b => POINTLESS[b] || []));
  return shuffle(g, Object.keys(CAPTAINS)).filter(c => no.indexOf(c) < 0).slice(0, n || 3);
}

function alivePlayers(g) { return g.players.filter(p => p.alive); }

function makePairs(g) {
  const alive = alivePlayers(g);
  let order = null;
  for (let t = 0; t < 14; t++) {
    const o = shuffle(g, alive.slice());
    let ok = true;
    for (let i = 0; i + 1 < o.length; i += 2) if (o[i].lastOpp === o[i + 1].idx && alive.length > 2) ok = false;
    if (o.length % 2 && o[o.length - 1].lastOpp === -2 && alive.length > 1) ok = false;
    order = o;
    if (ok) break;
  }
  g.pairs = [];
  for (let i = 0; i < order.length; i += 2) {
    const a = order[i], b = order[i + 1] || null;
    g.pairs.push([a.idx, b ? b.idx : -1]);
    a.nextOpp = b ? b.idx : -1;
    if (b) b.nextOpp = a.idx;
  }
}

function startTurn(g) {
  g.turn++;
  alivePlayers(g).forEach(p => {
    p.gold = Math.min(10, 2 + g.turn) + (pw(p) === 'zeni' && g.turn >= 3 ? 1 : 0) + foeGold(g, p) + p.nextGold;
    p.nextGold = 0; p.spellsCast = 0; p.kinds = {}; p.ended = false; p.skillUsed = false; p.freeBuy = 0; p.night = g.turn;
    p.bought = 0; if (p.rank < rankMax(p)) p.upCost = Math.max(0, p.upCost - 1);
    rollShop(g, p, p.frozen);
    p.frozen = false;
    p.freeRerolls = pw(p) === 'mina' ? 1 : 0;
    p.board.slice().forEach(u => { fire(u, 'onTurnStart', g, p, u); });
  });
  makePairs(g);
}

function checkTriple(g, p) {
  if (ban(p, 'kiwami')) return;
  for (let guard = 0; guard < 10; guard++) {
    const all = p.board.concat(p.hand).filter(u => isUnit(u) && !u.golden);
    const cnt = {};
    let hit = null;
    all.forEach(u => { cnt[u.id] = (cnt[u.id] || 0) + 1; if (cnt[u.id] >= 3) hit = u.id; });
    if (!hit) return;
    const three = all.filter(u => u.id === hit).slice(0, 3);
    const d = D[hit];
    const gold = makeUnit(g, hit, true);
    three.forEach(u => {
      gold.atk += u.atk - d.atk; gold.hp += u.hp - d.hp;
      KW.forEach(k => { if (u[k]) gold[k] = true; });
      if (u.parts) gold.parts = (gold.parts || []).concat(u.parts); if (ring(u) > ring(gold)) gold.ring = u.ring;
      let i = p.board.indexOf(u); if (i >= 0) p.board.splice(i, 1);
      i = p.hand.indexOf(u); if (i >= 0) p.hand.splice(i, 1);
    });
    gold.reward = true;
    p.hand.push(gold);
    p.lastTriple = hit;
    if (pw(p) === 'hina') { p.gold += 4; p.shopUp = (p.shopUp || 0) + 2; p.shop.forEach(u => buff(u, 2, 2)); }
  }
}

/* onStage: 続けて舞台に出すとき。控えに空きがなくても雇える */
function buy(g, p, i, onStage, onto) {
  const u = p.shop[i];
  if (!u) return '団員がいません';
  const cost = p.freeBuy > 0 ? 0 : COST_BUY;
  if (ban(p, 'buy') && p.bought >= 1) return '「まとめ買い 禁止」のため、1夜に雇えるのは1人だけです';
  if (onStage && !onto && !canPlay(p, u)) onStage = false;
  if (p.gold < cost) return 'コインが足りません';
  if (p.hand.length >= handMax(p)) {
    const same = x => isUnit(x) && x.id === u.id && !x.golden, merge = !ban(p, 'kiwami') && p.hand.some(same) && p.hand.concat(p.board).filter(same).length >= 2;   // 3人そろえば1枚にまとまる
    if (!merge && !(onStage && (p.board.length < boardMax(p) || onto))) return HAND_FULL + (p.board.length < boardMax(p) ? '舞台に直接置けば雇えます。' : '控えのアイテムを使うか、舞台の団員を売ってください。');
  }
  p.gold -= cost;
  if (p.freeBuy > 0) p.freeBuy--; p.bought = (p.bought || 0) + 1;
  p.shop.splice(i, 1); u.fav = false;
  if (pw(p) === 'roku' && D[u.id].tier === p.rank) buff(u, 0, 1);
  p.hand.push(u);
  p.hires = (p.hires || 0) + 1;
  if (isC(u, 'kiko')) { addMk(p, bond(p, 'kiko')); p.mkBuy = (p.mkBuy || 0) + 1; }   // 機巧を雇うたび、お店の機巧がずっと強くなる
  p.board.slice().forEach(b => fire(b, 'onBuy', g, p, b, u));
  checkTriple(g, p);
  return null;
}

function buySpell(g, p) {
  if (!p.spell) return 'アイテムがありません';
  const s = SPELLS[p.spell];
  if (p.gold < s.cost) return 'コインが足りません';
  if (p.hand.length >= handMax(p)) return HAND_FULL + (s.target ? '団員に直接重ねれば、買ってすぐ使えます。' : '舞台に直接置けば、買ってすぐ使えます。');
  p.gold -= s.cost;
  giveSpell(g, p, p.spell);
  p.spell = null;
  return null;
}

function aimSpell(p, sid, targetUid) {   // 使う相手を調べる。{ t } か { err } を返す
  const s = SPELLS[sid];
  if (s.target !== 'ally') return { t: null };
  const t = p.board.find(u => u.uid === targetUid);
  if (!t) return { err: '舞台の団員に重ねると使えます' };
  return s.ok && !s.ok(t) ? { err: 'その団員には使えません' } : { t: t };
}
/* 星の輝き（p.star）: 団員1人に使うアイテムは、その数だけ攻撃力と体力も多く上がる */
function useOn(g, p, sid, t) { SPELLS[sid].fx(g, p, t); if (t && sid !== 'utsushie' && p.star) buff(t, p.star, p.star); }
function runSpell(g, p, sid, t) {
  const n = p.spellsCast ? 1 : repeat(p.board, 'futago');
  times(n, () => useOn(g, p, sid, t));
  if (t && sid !== 'utsushie') p.board.slice().forEach(b => { if (b.id === 'suisei' && b !== t) times(n * m(b), () => useOn(g, p, sid, b)); });
  p.spellsCast++; p.spellsAll = (p.spellsAll || 0) + 1; (p.kinds = p.kinds || {})[sid] = 1;
  if (t) fire(t, 'onFed', g, p, t);
  p.board.slice().forEach(b => fire(b, 'onSpell', g, p, b));
}
/* お店のアイテムを、控えに入れずにそのまま使う */
function buyCast(g, p, targetUid) {
  const sid = p.spell;
  if (!sid) return 'アイテムがありません';
  if (p.gold < SPELLS[sid].cost) return 'コインが足りません';
  const a = aimSpell(p, sid, targetUid);
  if (a.err) return a.err;
  if (sid === 'utsushie' && p.hand.length >= handMax(p)) return HAND_FULL + '写した団員が入る空きを、1枚分作ってください。';
  p.gold -= SPELLS[sid].cost; p.spell = null;
  runSpell(g, p, sid, a.t);
  return null;
}

function cast(g, p, handIdx, targetUid) {
  const c = p.hand[handIdx];
  if (!c || !c.sp) return 'アイテムではありません';
  const a = aimSpell(p, c.sp, targetUid);
  if (a.err) return a.err;
  p.hand.splice(handIdx, 1);
  runSpell(g, p, c.sp, a.t);
  return null;
}

function play(g, p, handIdx, pos) {
  const u = p.hand[handIdx];
  if (!u) return '団員がいません';
  if (u.sp) return 'アイテムは団員に使います';
  if (p.board.length >= boardMax(p)) return `舞台がいっぱいです（最大${boardMax(p)}人）`;
  if (!canPlay(p, u)) return SAME_NG;
  p.hand.splice(handIdx, 1);
  pos = Math.max(0, Math.min(pos == null ? p.board.length : pos, p.board.length));
  p.board.splice(pos, 0, u);
  enter(g, p, u, u);
  return null;
}
/* 団員 u が舞台に出たときの力。合体したときは、合体先（s）の力として働く */
function enter(g, p, u, s) {
  const d = D[u.id];
  if (isC(u, 'homura')) burn(g, p, s, bond(p, 'homura') * m(u));   // 焔族の力
  if (isC(u, 'hoshi')) times(bond(p, 'hoshi') * m(u), () => giveSpell(g, p, 'onigiri'));   // 星霊の力
  if (d.onPlay && !ban(p, 'onplay')) times(repeat(p.board, 'yakusha'), () => { const pu = PU, pk = PK; PU = s; PK = u.golden ? 2 : 1; d.onPlay(g, p, s); PU = pu; PK = pk; });
  p.board.slice().forEach(b => { if (b !== s) fire(b, 'onAllyPlayed', g, p, b, u); });
  if (u.reward) {
    u.reward = false;
    const tier = Math.min(rankMax(p), p.rank + 1);
    const opts = [];
    for (let k = 0; k < 3; k++) { const id = drawId(g, 0, tier, opts); if (id) opts.push(id); }
    if (opts.length) p.discover = opts;
  }
}
/* 合体: 機巧を、舞台の機巧に重ねて1体にする。攻撃力・体力・符・力を全部足す */
const canJoin = (u, t) => isUnit(u) && isUnit(t) && u !== t && isC(u, 'kiko') && isC(t, 'kiko');
function join(g, p, u, t) {
  t.atk += u.atk; t.hp += u.hp; KW.forEach(k => { if (u[k]) t[k] = true; });
  p.board.slice().forEach(b => fire(b, 'onMerge', g, p, b, t));
  t.parts = (t.parts || []).concat({ id: u.id, golden: !!u.golden }, u.parts || []);
}
function merge(g, p, handIdx, targetUid) {   // 控えの機巧を、舞台の機巧に重ねる
  const u = p.hand[handIdx], t = p.board.find(x => x.uid === targetUid);
  if (!u || !t) return '団員がいません';
  if (!canJoin(u, t)) return '合体できるのは、機巧どうしだけです';
  p.hand.splice(handIdx, 1); join(g, p, u, t); enter(g, p, u, t);
  return null;
}
function mergeBoard(g, p, i, targetUid) {   // 舞台の機巧どうしを合体する
  const u = p.board[i], t = p.board.find(x => x.uid === targetUid);
  if (!u || !t) return '団員がいません';
  if (!canJoin(u, t)) return '合体できるのは、機巧どうしだけです';
  p.board.splice(i, 1); join(g, p, u, t);
  return null;
}

function pickDiscover(g, p, i) {
  if (!p.discover) return '選べるものがありません';
  const id = p.discover[i];
  if (!id) return '選べません';
  p.discover = (p.discoverQ && p.discoverQ.shift()) || null;   // ごほうびは、控えがいっぱいでも必ず受け取れる
  if (SPELLS[id]) { p.hand.push({ uid: 's' + (g.uidc++), sp: id }); return null; }
  g.pool[id]--;
  p.hand.push(fresh(g, p, id));
  checkTriple(g, p);
  return null;
}

function sellValue(p, u) { return GAIN_SELL + (D[u.id].sellBonus ? D[u.id].sellBonus * m(u) : 0) + (pw(p) === 'tome' ? (p.soldNight === p.night ? 1 : 3) : 0); }
function sell(g, p, boardIdx) {
  const u = p.board[boardIdx];
  if (!u) return '団員がいません';
  p.board.splice(boardIdx, 1);
  p.gold += sellValue(p, u); p.soldNight = p.night;
  toPool(g, u);
  fire(u, 'onSold', g, p, u);
  p.board.slice().forEach(b => fire(b, 'onAllySold', g, p, b, u));
  return null;
}

function reroll(g, p) {
  if (ban(p, 'reroll')) return '「入れ替え 禁止」のため、入れ替えられません';
  if (p.freeRerolls > 0) p.freeRerolls--;
  else if (p.gold >= COST_REROLL) p.gold -= COST_REROLL;
  else return 'コインが足りません';
  p.frozen = false;
  p.board.slice().forEach(b => fire(b, 'onReroll', g, p, b));   // 札が消える前に働く
  rollShop(g, p, false);
  return null;
}

function toggleFreeze(g, p) { p.frozen = !p.frozen; return null; }

function levelUp(g, p) {
  if (p.rank >= rankMax(p)) return 'これ以上ランクは上がりません';
  if (p.gold < p.upCost) return 'コインが足りません';
  p.gold -= p.upCost;
  p.rank++;
  p.upCost = baseUpCost(p);
  return null;
}

function move(g, p, from, to) {
  if (from < 0 || from >= p.board.length) return '動かせません';
  const u = p.board.splice(from, 1)[0];
  p.board.splice(Math.max(0, Math.min(to, p.board.length)), 0, u);
  return null;
}

function useSkill(g, p, targetUid) {
  const sk = CAPTAINS[p.cap].skill;
  if (ban(p, 'captain')) return '「団長の力 禁止」のため、使えません';
  if (!sk) return 'この団長の力は自動で働きます';
  if (p.skillUsed) return '団長の力は1ターンに1回です';
  if (p.gold < sk.cost) return 'コインが足りません';
  let t = null;
  if (sk.target === 'ally') { t = p.board.find(u => u.uid === targetUid); if (!t) return '舞台の団員を選んでください'; }
  if (pw(p) === 'yami' && p.hp <= 1) return '体力が足りません';
  p.gold -= sk.cost; p.skillUsed = true;
  if (pw(p) === 'hagane') buff(t, p.rank + 1, p.rank + 1);
  else if (pw(p) === 'yami') { p.hp -= 1; p.gold += 2; }
  else if (pw(p) === 'mari') p.shop.forEach(u => buff(u, p.rank + 1, p.rank + 1));
  return null;
}

/* ---------- ボット ---------- */
/* 札の値打ちの目安。力が「攻撃力や体力いくつ分」にあたるかを、今の旅団との相性から見積もる */
const GIVER = { tsukimi: 1, nagare: 1, inseki: 1, gakusha: 1, kenja: 1 };
const V_DEATH = { hinoko: () => 2.5, komori: c => c.n * .9, hakamori: c => c.n ? 7 : 0, kagefumi: () => 3.5, ootsuno: c => c.n * 2.4, bakuretsu: () => 9, yoruou: () => 9, zenmai: () => 2, haihin: () => 4, kumitate: () => 8, seikou: () => 15, kagenui: () => 6, kageboshi: () => 5, daiseirei: c => c.n * 2 * Math.max(5, c.ring) };
const V_END = { tsuta: c => Math.min(2, c.n) * 4, gakushi: c => c.kinds > 1 ? 4 : 0, kafun: c => Math.min(2, c.n) * 2, monban: c => c.guard + 1, mebuki: (c, u) => 2 + ring(u), kinoko: (c, u) => 2 + ring(u), kumanushi: (c, u) => 2 * (3 + ring(u)), wakagi: (c, u) => c.n * 2 * (1 + ring(u)), sennen: (c, u) => c.n * 2 * (2 + ring(u)), kataribe: c => c.n * 2 + c.rings * 2, drone: () => 3.4, eikyu: c => 2 * (c.mk + c.up), miko: c => c.ward * 3, hifuki: c => c.fuel * .9, hanabi: c => Math.min(2, c.n) * c.fuel * .75, entei: c => Math.min(3, c.n + 1) * c.fuel * .8, seiza: c => c.n * 2.2 };
const V_PLAY = { donguri: c => Math.min(2, c.n) * 2, sumiuri: () => 2, tsukimi: () => 3, noraneko: () => 2, nagare: () => 3, kujiya: () => 3, ibara: c => c.n ? 8 : 0, tanemaki: c => c.end, inseki: () => 6, mekiki: () => 7, shihan: c => Math.min(2, c.n) * 5, oyakata: c => c.n * 1.8, hokuto: c => c.used * 2, haguruma: () => 8, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => c.ward * 8, dairyu: c => c.fuel * 4 };
const V_ELSE = {
  hoshiuri: () => -1, futago: (c, h) => 3 * c.items * h,
  koke: () => 3, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, amimoto: () => -2, taimatsu: (c, h, u) => u.atk, tozoku: () => 5, 
  miko: (c, h) => c.ushio * 1.6 * h, yogan: () => 3, kagenui: (c, h) => 1.4 * h, gakusha: (c, h) => 2.4 * h, rikishi: () => 2,
  kagemusha: c => c.death, yose: c => c.kinds * 4, soken: c => c.guard * 6,
  okina: (c, h) => c.end * h, banto: (c, h) => 2 * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * h, yakusha: () => 8, kensei: () => 5,
  shinen: () => 20, dancho: () => 14, maneki: (c, h) => 4 * h, nejimaki: (c, h) => c.kiko ? 2.5 * h : 0, tokei: (c, h) => 3.5 * h, gishi: (c, h) => 7 * h, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * .9 : 0, shiro: (c, h) => c.kiko * 3 * h, shiomaneki: (c, h) => 2 * h, tsurishi: (c, h) => Math.min(2, c.ward) * 1.6 * h, odoriko: (c, h) => c.ward * 1.8 * h, okami: (c, h) => c.n ? (4 + c.pay) * h : 0, ooname: (c, h) => c.ward ? 8 + c.pay * h : 0, kaijin: (c, h) => (c.ward + 1) * 4 * h, daio: (c, h) => 6 + Math.min(3, c.n + 1) * (4 + c.pay) * h * .7, watashi: (c, h) => 5 * h, nakime: (c, h) => c.n * 1.4 * h, yotaka: (c, h) => c.n ? 6 : 0, karitori: (c, h) => 3 + c.n * 1.7 * h, tokoyo: (c, h) => 10 + Math.min(3, c.n) * 4 * h, tamakui: (c, h) => (c.n + 1) * 4 * h, haikaburi: (c, h) => c.burn * 1.7 * h, hibana: (c, h) => c.fuel * .7 * h, bakuchiku: c => c.n ? 2 * c.fuel - 4 : 0, gouka: (c, h) => c.burn * (c.homura + 1) * 1.7 * h, funka: c => 1.6 * c.burnt, kisho: (c, h) => c.burn * c.fuel * .8 * h, deshi: (c, h) => (1 + c.items) * 2 * h, odorite: (c, h) => c.hoshi * 2 * c.items * h, kenja: (c, h) => 3 * h + 4 * c.items * h, suisei: (c, h) => c.items * (5 + 2 * c.star) * h, ryusei: c => 6 + c.items * 4, hoshikuzu: (c, h) => c.items * h };
const PAY_ALL = { kataribe: () => 2, wakagi: x => 2 * (1 + ring(x)), sennen: x => 2 * (2 + ring(x)), ootsuno: () => .8, kafun: () => .8, seiza: () => 1.8, furashi: () => 1.6, tamakui: () => 4, karitori: () => 1.7 };
const WARDPAY = { odoriko: 1.5, miko: 2.5, kaijin: 5, tsurishi: 1, daio: 3 }, BURNER = { hifuki: 1, hibana: 1, hanabi: 2, entei: 4 };
function context(p, u) {
  const c = { n: 0, ward: 0, guard: 0, end: 0, death: 0, kinds: 0, used: p.spellsAll || 0, items: .7, up: p.shopUp || 0, mk: p.mk || 0, burnt: p.burnt || 0, star: p.star || 0, ring: 0, rings: 0, pay: 0, burn: 0, fuel: 3 + 2.6 * p.rank + 2 * (p.shopUp || 0) + (p.mk || 0) * .5 };
  Object.keys(CLANS).forEach(k => { c[k] = 0; });
  const o = p.board.filter(x => x !== u);
  o.forEach(x => { const k = m(x); c.n++; Object.keys(CLANS).forEach(q => { if (isC(x, q)) c[q]++; }); if (x.ward) c.ward++; if (x.guard) c.guard++; c.ring += ring(x); if (D[x.id].ring) c.rings += k; if (WARDPAY[x.id]) c.pay += WARDPAY[x.id] * k; if (BURNER[x.id]) c.burn += BURNER[x.id] * k; if (GIVER[x.id] && D[x.id].onTurnStart) c.items += .7 * k; });
  RACES.forEach(k => { if (c[k]) c.kinds++; });
  o.forEach(x => { if (V_END[x.id]) c.end += V_END[x.id](c, x) * m(x); if (V_DEATH[x.id]) c.death += V_DEATH[x.id](c) * m(x); });
  return c;
}
/* 結束に近づくほど、同じ種族を高く見る */
const softBond = n => n <= 1 ? 1 : n < BOND[0] ? 1 + (n - 1) / (BOND[0] - 1) : n < BOND[1] ? 2 + (BONDX - 2) * (n - BOND[0]) / (BOND[1] - BOND[0]) : BONDX;
function bondValue(u, p, c, h, t) {
  const W = { mori: 3 * h, kage: 1.7 * h, ushio: 1.8 * h, homura: c.fuel * .5 * h, hoshi: (3 + 2 * c.star) * .6 * h, kiko: 4 * h }; let best = 0;
  RACES.forEach(r => {
    if (!isC(u, r)) return; let n = 0; p.board.forEach(x => { if (x !== u && isC(x, r)) n++; });
    const T1 = (softBond(n + 1) + bondOf(n + 1)) / 2, T0 = (softBond(n) + bondOf(n)) / 2, each = r === 'mori' || r === 'kage' || r === 'ushio';
    best = Math.max(best, W[r] * ((T1 - 1) + (T1 - T0) * (each ? n : 1)));
  });
  return best * (t < 4 ? .4 : 1);
}
function unitValue(u, p) {
  const d = D[u.id], k = m(u), c = context(p, u), here = p.board.indexOf(u) >= 0, t = p.night || 1, h = t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
  let v = u.atk + u.hp + d.tier;
  if (u.ward) v += u.atk * 0.8 + 1;
  if (u.venom) v += Math.min(8, 2 + t * .5);
  if (u.revive) v += u.atk * 0.7;
  if (u.twin) v += u.atk + u.hp * .15;
  if (u.cleave) v += u.atk * 0.6;
  if (u.guard) v += 1;
  const vd = V_DEATH[u.id] ? V_DEATH[u.id](c) * k : 0, ve = V_END[u.id] ? V_END[u.id](c, u) * k * h : 0, vp = !here && V_PLAY[u.id] ? V_PLAY[u.id](c) * k : 0;
  v += vd + ve + vp + (V_ELSE[u.id] ? V_ELSE[u.id](c, h, u) * k : 0) + (u.ward ? (c.pay + (isC(u, 'ushio') ? 3.5 * k : 0)) * h : 0);
  if (isC(u, 'mori')) v += 3 * k * h; if (isC(u, 'kage')) v += (u.revive ? 3.4 : 1.7) * k * h; if (!here && isC(u, 'homura')) v += c.fuel; if (!here && isC(u, 'hoshi')) v += 3 + 2 * c.star; if (!here && isC(u, 'kiko')) v += 3;
  p.board.forEach(x => {   // 舞台にいる団員の力との、かみ合わせ
    if (x === u) return; const q = m(x);
    if (PAY_ALL[x.id]) v += PAY_ALL[x.id](x) * q * h;
    if (x.id === 'kagemusha') v += vd / k * q; else if (x.id === 'okina') v += ve * q; else if (x.id === 'yakusha') v += vp * q;
    else if (BURNER[u.id] && x.id === 'gouka') v += 1.7 * h * q * BURNER[u.id] * (c.n + 1); else if (BURNER[u.id] && x.id === 'kisho') v += c.fuel * .8 * h * q * BURNER[u.id]; else if (x.id === 'monban' && u.guard) v += q * h; else if (x.id === 'soken' && u.guard) v += 6 * q;
    else if (x.id === 'shiro' && isC(u, 'kiko')) v += 3 * q; else if (x.id === 'kataribe' && d.ring) v += 3 * q * h;
    else if (x.id === 'yose' && RACES.some(r => isC(u, r) && !c[r])) v += 4 * q;
    else if (D[x.id].onSpell && GIVER[u.id]) v += 1.5 * q;
  });
  v += bondValue(u, p, c, h, t);
  if (u.golden) v += 5;
  if (p.fav && isC(u, p.fav)) v += (p.zeal || 3) * Math.max(1, t * .3);   // 夜がふけるほど数字が大きくなるので、好みの重みも合わせる
  return v;
}
function ownedCount(p, id) { return p.board.concat(p.hand).filter(u => isUnit(u) && u.id === id && !u.golden).length; }
function handUnits(p) { return p.hand.filter(isUnit); }

function botItem(p) {   // 変化の七宝で、いま一番うれしいアイテム
  const n = p.board.length, top = p.board.reduce((x, u) => Math.max(x, u.atk), 0), pair = p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2);
  const v = { ryuhige: n ? 14 : 0, senryo: 3.2 * n, ozara: 1.6 * n, waraji: n ? 6 + top * .4 : 0, hane: n ? 6 + top * .25 : 0, dokubin: n ? 6 : 0, omamori: n ? 5 + top * .15 : 0, hoshisuna: n ? 7 : 0, utsushie: pair ? 24 : n ? 5 : 0, kubiwa: n ? 3 : 0, kinotate: n ? 2 : 0, toishi: n ? 2.8 : 0, onigiri: n ? 2.6 : 0, hesokuri: 3, nefuda: 3, yobisuzu: 1 };
  let b = 0; p.discover.forEach((id, i) => { if ((v[id] || 0) > (v[p.discover[b]] || 0)) b = i; }); return b;
}
function botCastAll(g, p) {
  for (let n = 0; n < 12; n++) {
    const hi = p.hand.findIndex(c => c.sp);
    if (hi < 0) return;
    const sid = p.hand[hi].sp, s = SPELLS[sid];
    let t = null;
    if (s.target === 'ally') {
      if (!p.board.length) return;
      const b = p.board;
      const best = (f, filt) => { const c = filt ? b.filter(filt) : b; if (!c.length) return null; let x = c[0]; c.forEach(u => { if (f(u) > f(x)) x = u; }); return x; };
      if (sid === 'kubiwa' || sid === 'kinotate') t = best(u => u.hp, u => !u.guard);
      else if (sid === 'omamori') t = best(u => u.atk, u => !u.ward);
      else if (sid === 'hane') t = best(u => u.atk, u => !u.revive);
      else if (sid === 'waraji') t = best(u => u.atk, u => !u.twin);
      else if (sid === 'dokubin') t = best(u => (u.twin ? 50 : 0) + (u.cleave ? 30 : 0) + u.hp - u.atk, u => !u.venom);
      else if (sid === 'utsushie') t = best(u => (ownedCount(p, u.id) >= 2 ? 100 : 0) + D[u.id].tier, u => !u.golden && !D[u.id].token);
      else if ((sid === 'onigiri' || sid === 'hoshisuna') && b.some(u => u.id === 'rikishi')) t = b.find(u => u.id === 'rikishi');
      else if (sid === 'toishi') t = best(u => u.hp + (u.ward ? 5 : 0) + (u.twin ? 6 : 0) + (u.cleave ? 5 : 0));
      else t = best(u => unitValue(u, p));
      if (!t) t = best(u => unitValue(u, p), s.ok);
      if (!t) { p.hand.splice(hi, 1); continue; }
    }
    if (cast(g, p, hi, t ? t.uid : null)) { p.hand.splice(hi, 1); }
    while (p.discover && SPELLS[p.discover[0]]) pickDiscover(g, p, botItem(p));
  }
}

function churn(p, u) { return p.board.some(x => x.id === 'bakuchiku') ? 3 : 0; }   // 舞台がいっぱいのとき、1人売って u を出すと、どれだけ得か
function botPos(p, u) {
  const b = p.board, n = b.length; if (!n) return 0;
  const top = f => { let i = 0; b.forEach((x, k) => { if (f(x) > f(b[i])) i = k; }); return i; };
  if (u.id === 'ibara') return top(x => x.hp + (x.guard ? 0 : 3));                     // 右隣に効く
  if (u.id === 'nakagai') return top(x => x.ward ? -1 : x.atk) + 1;                   // 左隣に効く
  if (u.id === 'shihan' || u.id === 'donguri' || u.id === 'tsuta' || u.id === 'hanabi' || u.id === 'taisho') { let best = n, v = -1; for (let i = 0; i <= n; i++) { const w = (b[i - 1] ? Math.min(10, b[i - 1].atk) : 0) + (b[i] ? Math.min(10, b[i].atk) : 0); if (w > v) { v = w; best = i; } } return best; }
  return n;
}
const canJoinAny = (p, u) => isC(u, 'kiko') && p.board.some(t => canJoin(u, t));
function hostOf(p, u) {   // 合体先: 連撃・薙ぎ払い・護符・からくり大将を持つ機巧、なければいちばん強い機巧
  const L = p.board.filter(t => canJoin(u, t)); let b = L[0], v = -1;
  L.forEach(t => { const w = (t.atk + t.hp) * (1 + (t.twin ? .6 : 0) + (t.cleave ? .5 : 0) + (t.ward ? .35 : 0) + (t.id === 'taisho' ? .8 : 0) + (t.id === 'nejimaki' ? .4 : 0)); if (w > v) { v = w; b = t; } });
  return b;
}
function botPlayHand(g, p) {
  for (let n = 0; n < 30; n++) {
    if (p.discover && SPELLS[p.discover[0]]) { pickDiscover(g, p, botItem(p)); continue; }
    if (p.discover) {
      let bi = 0, bv = -1;
      p.discover.forEach((id, i) => { const v = unitValue(makeUnit(g, id), p) + (ownedCount(p, id) ? 6 : 0) + rand(g); if (v > bv) { bv = v; bi = i; } });
      pickDiscover(g, p, bi);
      continue;
    }
    const hu = handUnits(p);
    if (!hu.length) return;
    let best = hu[0];
    hu.forEach(u => { if (unitValue(u, p) > unitValue(best, p)) best = u; });
    const hi = p.hand.indexOf(best);
    if (p.board.length < boardMax(p) && canPlay(p, best)) { play(g, p, hi, botPos(p, best)); continue; }
    if (!canPlay(p, best) && !canJoinAny(p, best)) {   // 同じ種族がいっぱい: その種族のいちばん弱い団員と入れ替える
      const L = p.board.filter(x => isC(x, D[best.id].clan)).sort((a, b) => unitValue(a, p) - unitValue(b, p));
      if (unitValue(best, p) > unitValue(L[0], p) + 2) { sell(g, p, p.board.indexOf(L[0])); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
      const other = hu.filter(u => canPlay(p, u)); if (!other.length || p.board.length >= boardMax(p)) return;
      play(g, p, p.hand.indexOf(other[0]), p.board.length); continue;
    }
    const join = hu.filter(u => canJoinAny(p, u) && (ownedCount(p, u.id) < 2 || p.hand.length > 5)).sort((x, y) => y.atk + y.hp - x.atk - x.hp)[0];
    if (join) { merge(g, p, p.hand.indexOf(join), hostOf(p, join).uid); continue; }
    let wi = 0;
    p.board.forEach((u, i) => { if (unitValue(u, p) < unitValue(p.board[wi], p)) wi = i; });
    if (isC(p.board[wi], 'kiko') && !isC(best, 'kiko') && p.board.filter(u => isC(u, 'kiko')).length > 1 && !p.board[wi].golden && ownedCount(p, p.board[wi].id) < 2) {   // 弱い機巧は、売らずに合体させて場所を空ける
      if (unitValue(best, p) > 12) { mergeBoard(g, p, wi, hostOf(p, p.board[wi]).uid); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
    }
    const keepPair = ownedCount(p, p.board[wi].id) >= 2 && !p.board[wi].golden;
    if (!keepPair && unitValue(best, p) + churn(p, best) > unitValue(p.board[wi], p) + 2) { sell(g, p, wi); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
    return;
  }
}

function botFavor(p) {
  if (p.lock) { p.fav = p.lock; return; }   // 種族を決めて集める
  const cnt = {};
  p.board.forEach(u => { const c = D[u.id].clan; if (c !== 'none' && c !== 'all') cnt[c] = (cnt[c] || 0) + (u.golden ? 2 : 1); });
  let best = null;
  Object.keys(cnt).forEach(c => { if (cnt[c] >= 3 && (!best || cnt[c] > cnt[best])) best = c; });
  p.fav = best || (p.night >= 3 ? p.lean : null);   // まだそろっていないうちは、好きな種族を集める
}

function botArrange(g, p, foe) {
  if (p.board.length < 2) return;
  const base = p.board.slice();
  const cands = [];
  cands.push(base.slice().sort((a, b) => (b.cleave - a.cleave) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => (b.guard - a.guard) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => ((D[b.id].onDeath ? 1 : 0) - (D[a.id].onDeath ? 1 : 0)) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => (a.hp - b.hp)));
  cands.push(base.slice());
  const mid = base.find(u => u.id === 'dancho') || base.find(u => u.id === 'taisho') || base.find(u => u.id === 'hanabi') || base.find(u => u.id === 'tsuta');   // 両隣に効く団員は、強い2人のあいだに置く
  if (mid && base.length > 2) { const r = base.filter(u => u !== mid).sort((a, b) => b.atk - a.atk); r.splice(1, 0, mid); cands.push(r); }
  const yo = base.find(u => u.id === 'yotaka');   // 夜鷹の左には、倒れても惜しくない団員を置く
  if (yo) { const r = base.filter(u => u !== yo).sort((a, b) => b.atk - a.atk), w = r.slice().sort((a, b) => (b.revive - a.revive) || (a.atk + a.hp - b.atk - b.hp))[0]; r.splice(r.indexOf(w) + 1, 0, yo); cands.push(r); }
  if (!foe || !foe.length) { p.board = cands[0]; return; }
  let bestI = 0, bestS = -1e9;
  const rnd = () => rand(g);
  cands.forEach((c, i) => {
    let sc = 0;
    for (let k = 0; k < 6; k++) {
      const r = combat(c.map(u => Object.assign({}, u)), foe.map(u => Object.assign({}, u)), rnd, false, { capA: pw(p), rankA: p.rank, A: infoOf(p) });
      sc += r.winner === 0 ? 2 + r.tiers * 0.1 : r.winner === 1 ? -2 - r.tiers * 0.1 : 0;
    }
    if (sc > bestS) { bestS = sc; bestI = i; }
  });
  p.board = cands[bestI];
}

function botTurn(g, p) {
  const cap = pw(p);
  if (cap === 'yami' && p.hp > 8 && !p.skillUsed) useSkill(g, p);
  botFavor(p);
  ['yobisuzu', 'nefuda'].forEach(id => { const i = p.hand.findIndex(c => c.sp === id); if (i >= 0 && p.board.length && (id === 'nefuda' || p.gold >= COST_BUY)) cast(g, p, i, null); });   // 買い物に効くアイテムは先に使う
  // ランク上げ
  const want = p.rank < rankMax(p) && p.gold >= p.upCost && (g.turn === 2 || p.upCost + (cap === 'asa' ? 2 : 0) <= p.gold - 3 + p.style || p.upCost + (cap === 'asa' ? 2 : 0) <= 2);
  if (want && !(p.hp < 14 && p.board.length < 6)) levelUp(g, p);
  if (cap === 'mari' && !p.skillUsed && p.gold >= 8) useSkill(g, p);
  for (let it = 0; it < 50; it++) {
    botPlayHand(g, p);
    const price = p.freeBuy > 0 ? 0 : COST_BUY;
    if (p.gold >= price && p.hand.length < handMax(p) && !(ban(p, 'buy') && p.bought >= 1)) {
      const full = p.board.length >= boardMax(p);
      const weakest = full ? Math.min.apply(null, p.board.map(u => unitValue(u, p))) : -1e9;
      let best = -1, bs = -1e9;
      p.shop.forEach((u, i) => {
        let sc = unitValue(u, p); if (!canPlay(p, u) && !canJoinAny(p, u)) { if (!p.board.some(x => isC(x, D[u.id].clan) && unitValue(x, p) + 3 < sc)) return; }
        const oc = ownedCount(p, u.id);
        if (oc === 2) sc += 16; else if (oc === 1) sc += 3;
        if (full && oc < 2 && !canJoinAny(p, u) && sc + churn(p, u) < weakest + 4) return;
        if (sc > bs) { bs = sc; best = i; }
      });
      if (best >= 0) { buy(g, p, best); continue; }
    }
    // アイテム
    if (p.spell && p.board.length && p.hand.length < handMax(p)) {
      const s = SPELLS[p.spell];
      const spare = p.gold - s.cost;
      if (spare >= 0 && (p.board.length >= 5 || spare >= 3 || p.board.some(u => D[u.id].onSpell)) && s.rank >= Math.max(1, p.rank - 3)) { buySpell(g, p); botCastAll(g, p); continue; }
    }
    if (!ban(p, 'reroll') && (p.freeRerolls > 0 || p.gold >= COST_REROLL + COST_BUY)) { reroll(g, p); continue; }
    break;
  }
  botPlayHand(g, p);
  botCastAll(g, p);
  if (cap === 'hagane' && !p.skillUsed && p.gold >= 1 && p.board.length) { let t = p.board[0]; p.board.forEach(u => { if (unitValue(u, p) > unitValue(t, p)) t = u; }); useSkill(g, p, t.uid); }
  if (cap === 'mari' && !p.skillUsed && p.gold >= 2 && p.shop.length > 2) { useSkill(g, p); p.frozen = true; }   // 残ったコインでお店を育て、次の夜に雇う
  // 買えなかった対子があれば取り置く
  if (p.gold < COST_BUY && p.shop.some(u => ownedCount(p, u.id) >= 2)) p.frozen = true;
  const foe = p.nextOpp >= 0 ? g.players[p.nextOpp].board : (g.ghost ? g.ghost.board : null);
  botArrange(g, p, foe);
}

/* ---------- ターン終了〜戦闘 ---------- */
function cloneBoard(b) { return b.map(u => Object.assign({}, u)); }
function dmgCap(turn) { return turn <= 3 ? 5 : turn <= 7 ? 10 : 99; }

function endTurn(g, p, steps) {
  p.ended = true;
  while (p.discover) pickDiscover(g, p, 0);
  step(p, steps, null, () => { const k = bond(p, 'mori'); p.board.forEach(u => { if (isC(u, 'mori')) buff(u, m(u) * k, 2 * m(u) * k); }); });   // 森霊の力
  endAll(g, p, null, steps);
  if (pw(p) === 'tsumugi' && p.board[0]) step(p, steps, null, () => buff(p.board[0], p.rank + 3, 0));
  if (pw(p) === 'suzu' && bellNight(g)) { const sid = randomSpell(g, p.rank); if (p.isHuman && !ban(p, 'item') && p.hand.length < handMax(p)) p.bell = SPELLS[sid].name; giveSpell(g, p, sid); }
  p.shown = cloneBoard(p.board); p.shownTurn = g.turn;
}
const infoOf = p => ({ bu: bond(p, 'ushio'), bk: bond(p, 'kage'), first: ban(p, 'first'), mk: p.mk || 0, burnt: p.burnt || 0, used: p.spellsCast || 0 });

function endShopPhase(g) {
  const alive = alivePlayers(g);
  alive.forEach(p => { if (!p.isHuman) botTurn(g, p); });
  alive.forEach(p => { if (!p.ended) endTurn(g, p); });

  const report = { turn: g.turn, pairs: [], human: null, eliminated: [] };
  const rnd = () => rand(g);
  const cap = dmgCap(g.turn);
  const hurt = (p, dmg) => { dmg = Math.min(dmg, cap); if (pw(p) === 'kiri') dmg = Math.max(1, Math.floor(dmg * 2 / 3)); p.hp -= dmg; return dmg; };
  g.pairs.forEach(pr => {
    let a = g.players[pr[0]], b = pr[1] >= 0 ? g.players[pr[1]] : null;
    if (b && b.isHuman) { const t = a; a = b; b = t; }   // 人間は side 0
    const humanIn = !!(a.isHuman || (b && b.isHuman));
    let res, pair, dmg = 0;
    const bring = (p, n) => { p.nextGold += n; if (n && p.isHuman) p.loot = n; };   // 戦いから持ち帰ったコイン
    if (b) {
      res = combat(a.board, b.board, rnd, humanIn, { capA: pw(a), capB: pw(b), rankA: a.rank, rankB: b.rank, A: infoOf(a), B: infoOf(b) });
      bring(a, res.loot[0]); bring(b, res.loot[1]);
      a.lastOpp = b.idx; b.lastOpp = a.idx;
      if (res.winner === 0) { dmg = hurt(b, a.rank + res.tiers); a.streak = Math.max(1, a.streak + 1); b.streak = Math.min(-1, b.streak - 1); }
      else if (res.winner === 1) { dmg = hurt(a, b.rank + res.tiers); b.streak = Math.max(1, b.streak + 1); a.streak = Math.min(-1, a.streak - 1); }
      else { a.streak = 0; b.streak = 0; }
      pair = { a: a.idx, b: b.idx, ghost: false, winner: res.winner < 0 ? -1 : (res.winner === 0 ? a.idx : b.idx), dmg: dmg };
      if (humanIn) report.human = { opp: b.idx, oppName: b.name, oppCap: b.cap, ghost: false, events: res.events, winner: res.winner, dmg: dmg };
    } else {
      const gh = g.ghost || { board: [], rank: 1, name: '空っぽの屋台', cap: null, idx: -1 };
      res = combat(a.board, cloneBoard(gh.board), rnd, humanIn, { capA: pw(a), capB: gh.pow, rankA: a.rank, rankB: gh.rank, A: infoOf(a), B: gh.info || {} });
      a.lastOpp = -2; bring(a, res.loot[0]);
      if (res.winner === 1) { dmg = hurt(a, gh.rank + res.tiers); a.streak = Math.min(-1, a.streak - 1); }
      else if (res.winner === 0) { dmg = Math.min(cap, a.rank + res.tiers); a.streak = Math.max(1, a.streak + 1); }
      else a.streak = 0;
      pair = { a: a.idx, b: gh.idx, ghost: true, ghostName: gh.name, winner: res.winner < 0 ? -1 : (res.winner === 0 ? a.idx : -2), dmg: dmg };
      if (humanIn) report.human = { opp: gh.idx, oppName: gh.name + 'の幻', oppCap: gh.cap, ghost: true, events: res.events, winner: res.winner, dmg: dmg };
    }
    report.pairs.push(pair);
  });

  // 脱落
  const before = alive.length;
  const dead = alive.filter(p => p.hp <= 0).sort((x, y) => x.hp - y.hp);
  dead.forEach((p, i) => {
    p.alive = false;
    p.place = before - i;
    g.ghost = { board: cloneBoard(p.board), rank: p.rank, name: p.name, cap: p.cap, pow: pw(p), idx: p.idx, info: infoOf(p) };
    p.board.concat(p.hand, p.shop).forEach(u => toPool(g, u));
    p.shop = []; p.hand = []; p.spell = null;
    report.eliminated.push(p.idx);
  });
  const rest = alivePlayers(g);
  if (rest.length <= 1) {
    if (rest.length === 1) rest[0].place = 1;
    g.over = true;
  }
  return report;
}

/* 人間が脱落した後など、残りを一気に進める */
function finishGame(g) {
  let guard = 0;
  g.players.forEach(p => { p.isHuman = false; });
  while (!g.over && guard++ < 300) { startTurn(g); endShopPhase(g); }
  return g;
}

/* ボットだけの対戦（検証用） */
function simulate(seed) {
  const g = newGame(seed, null, { allBots: true });
  const problems = [];
  let guard = 0, maxRank = 1;
  while (!g.over && guard++ < 300) {
    startTurn(g);
    const rep = endShopPhase(g);
    g.players.forEach(p => {
      if (p.board.length > MAX_BOARD) problems.push('board>7');
      if (p.hand.length > MAX_HAND + 1) problems.push('hand>11');
      if (p.gold < 0) problems.push('gold<0');
      if (p.rank > maxRank) maxRank = p.rank;
      p.board.forEach(u => { if (u.sp) problems.push('spell on board'); if (!(u.atk >= 0) || !(u.hp > 0)) problems.push('bad stats ' + u.id + ' ' + u.atk + '/' + u.hp); });
    });
    if (!rep.pairs.length) problems.push('no pairs');
  }
  if (!g.over) problems.push('game did not end');
  const places = g.players.map(p => p.place).slice().sort((a, b) => a - b).join(',');
  if (places !== '1,2,3,4,5,6,7,8') problems.push('places ' + places);
  Object.keys(g.pool).forEach(id => { if (g.pool[id] < 0) problems.push('pool<0 ' + id); });
  return { turns: g.turn, problems: problems, winner: g.players.find(p => p.place === 1), maxRank: maxRank, game: g };
}

root.Engine = {
  MAX_BOARD, MAX_HAND, MAX_RANK, START_HP, COST_BUY, COST_REROLL, GAIN_SELL, SHOP_SIZE, UP_COST, POOL_COPIES,
  CLANS, TRAITS, KEYWORDS, TERMS, CAPTAINS, SPELLS, DEFS: D, KW,
  newGame, captainChoices, startTurn, endShopPhase, finishGame, simulate, combat, botTurn,
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, fuelOf, burnPlan, bellNight, sell, sellValue, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BOND, FAVOR, bondCount, bondOf, LEVELS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
