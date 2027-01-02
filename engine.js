/* エドロワ — ゲームエンジン v2（DOMに依存しない純粋なロジック）
   window.Engine として読み込む。状態 g はそのままJSONにできる。 */
(function (root) {
'use strict';

const MAX_BOARD = 7, MAX_HAND = 10, MAX_RANK = 6, START_HP = 40, PURSE = 3, PURSE_MAX = 10;   // PURSE: 第1夜のコイン
const COST_NONE = 2, COST_BUY = 3, GAIN_SELL = 1, COST_REROLL = 1;
const SHOP_SIZE = [0, 3, 4, 4, 5, 5, 6];
const UP_COST = [0, 5, 7, 8, 9, 10];           // ランクr→r+1の基本費用（毎ターン1ずつ下がる）
const POOL_COPIES = [0, 15, 13, 11, 9, 7, 5];

const CLANS = {
  kiko:   { name: '機巧', col: '#a3b1bf' },
  mori:   { name: '森霊', col: '#a1cc90' },
  ushio:  { name: '潮族', col: '#87bdd9' },
  homura: { name: '焔族', col: '#e29a72' },
  kage:   { name: '影',   col: '#9a8cc4' },
  hoshi:  { name: '星霊', col: '#e9d590' },
  all:    { name: '全種族', col: '#f0bde6' },
  none:   { name: '無所属', col: '#e1cbae' }
};

const TRAITS = {
  kiko:   '機巧にアイテムを使うと、舞台の機巧全員に同じ効果が働く。使った機巧に追加された分だけ、出店に並ぶ機巧にもずっと追加する（機巧強化）。機巧どうしは、重ねて合体できる。',
  mori:   'ターン終了時、攻撃力と体力が「1+年輪」ずつ増える。',
  ushio:  '「護符」が割れるたび、ずっと+3/+3。',
  homura: 'この団員にほかの団員を重ねると、くべる（1夜に何回でも）。くべるたび、さらに+10/+10。炭が7大きくなるごとに、+200/+200ずつ増える。',
  kage:   '倒れるたび、ずっと+4/+4。',
  hoshi:  '舞台に出すと、「握り飯」を1枚得る。1夜に1回、コイン1枚で「アイテム強化」+（ランク×100）%。',
  all:    'どの種族としても数え、6種族の力をすべて持つ。「護符」「腐食」などの技能は持てない。'
};
const RACES = Object.keys(CLANS).filter(c => c !== 'none' && c !== 'all');

const KEYWORDS = {
  guard:  { name: 'かばう', desc: '他の団員のダメージを代わりに受けます。その時のダメージは半分になります。「全体攻撃」は半分にできますが、自分で攻撃した場合と「腐食」については半分にできません。もう一度付与されると「超かばう」になり、敵の全体攻撃も1人で受けます。' },
  ward:   { name: '護符',   desc: '最初に受けるダメージを0にします。もう一度付与されると「超護符」になり、2回防ぐことができます。' },
  venom:  { name: '腐食',   desc: '攻撃し合った相手に、今の体力の半分のダメージを追加で与えます。「護符」を持っていると防がれます。もう一度付与されると「超腐食」になり、半分が4分の3になります。' },
  twin:   { name: '連撃',   desc: '2回続けて攻撃します。1回目の攻撃ではダメージを受けません。もう一度付与されると「超連撃」になり、3回続けて攻撃します。' },
  cleave: { name: '薙ぎ払い', desc: '攻撃した相手の両隣にも同じダメージを与えます。もう一度付与されると「超薙ぎ払い」になり、攻撃が「全体攻撃」になります。' },
  revive: { name: '怨恨',   desc: '倒れても1度だけ体力1で復活します。持っていた「護符」も元に戻ります。もう一度付与されると「超怨恨」になり、2回まで復活します。' }
};
const TERMS = {   // 技能ではない言葉の説明
  join: { name: '合体',   desc: '出店か控えの機巧を舞台の機巧に重ねると、合体して1体になります。重ねたほう（素材）の攻撃力と体力、技能、力がすべて加わります。' },
  blast: { name: '全体攻撃', desc: '敵全員に同時にダメージを与えます。「護符」が割れると「護符が割れるたび」の力が働きます。相手に「超かばう」を持った団員がいると、その団員だけがダメージを受けます。' },
  burn: { name: 'くべる', desc: '団員を1人燃やして、その攻撃力と体力、技能（「かばう」以外）をすべて自分に加えます。1夜に何度でもできます。' },
  sumi: { name: '炭', desc: '焔族にくべるための団員です。3人くべるごとに、次に出てくる炭の攻撃力と体力が1ずつ大きくなります。' },
  bond: { name: '結束', desc: '舞台に同じ種族が4人そろうと、その種族の力が2倍になります。6人そろうと4倍です。機巧だけは1.2倍と1.5倍になります。' },
  comp: { name: 'これを強化する',   desc: 'この力が働くたびに、次に働くときの効果が大きくなります。' },
  rest: { name: '土中育成', desc: '控えに置いておくと、毎晩年輪が「出店のランク×2」ずつ増えます。そのあとに自分の攻撃力と体力も年輪の数だけ増えます。' },
  ring: { name: '年輪',   desc: '舞台全体で1つだけたまる数です。たまるほど、森霊の力で増える攻撃力と体力が大きくなります。団員を売っても減りません。' }
};
TERMS.guard2 = { name: '超かばう', desc: '敵の「全体攻撃」を1人だけで受けて、他の味方を守ります。「かばう」と同じように他の団員のダメージを代わりに受けて、その時のダメージは半分になります。' };
TERMS.venom2 = { name: '超腐食', desc: '攻撃し合った相手に、今の体力の4分の3のダメージを追加で与えます。「護符」を持っていると防がれます。' };
TERMS.rise2 = { name: '超怨恨', desc: '倒れても体力1で復活します。2回まで復活します。' };
TERMS.ward2 = { name: '超護符', desc: 'ダメージを2回まで0にします。「護符」が割れるたびに働く力も2回働きます。' };
TERMS.twin2 = { name: '超連撃', desc: '3回続けて攻撃します。1回目と2回目の攻撃ではダメージを受けません。' };
TERMS.cleave2 = { name: '超薙ぎ払い', desc: '攻撃が「全体攻撃」になり、敵全員に同じダメージを与えます。打ち返してくるのは攻撃した相手だけです。' };
TERMS.wave = { name: '潮の力', desc: '「護符」が割れるたびに、その潮族の攻撃力と体力がずっと増える量です。はじめは3です。「網元の見習い」「渦潮の踊り子」「真珠商の女将」「海神の使い」「大店の番頭」「深淵の大だこ」の力で大きくなります。「しおまねき」は攻撃力だけを大きくします。' };
TERMS.shade = { name: '影の力', desc: '影が倒れるたびに、その影の攻撃力と体力がずっと増える量です。はじめは4です。「こうもり見習い」「墓守りフクロウ」「影踏み童子」「提灯おばけ」「影縫い」「夜鷹」「泣き女」「影武者」の力で大きくなります。' };
TERMS.mk = { name: '「機巧強化」', desc: '舞台の機巧にアイテムを使うたびに、出店に並ぶ機巧が強くなる量です。' };
TERMS.up = { name: 'アイテム強化', desc: 'アイテムで上がる攻撃力と体力が、この%の分だけ多くなります。' };
const KW = ['guard', 'ward', 'venom', 'twin', 'cleave', 'revive'];
/* 持っている技能がもう1度付くと「超」になる（ご指定 2026-12-28）。from: 技能を受けつぐときの、もとの団員 */
const SUP = { guard: 'guard2', ward: 'ward2', venom: 'venom2', twin: 'twin2', cleave: 'cleave2', revive: 'rise2' }, SUPS = Object.keys(SUP).map(k => SUP[k]);
const kwUp = (t, k, from) => !!SUP[k] && !t[SUP[k]] && (!!t[k] || !!(from && from[SUP[k]]));   // k がもう1度付くと、超になるか
function endow(t, k, from) { if (!holds(t, k)) return; if (kwUp(t, k, from)) t[SUP[k]] = true; t[k] = true; }
const kwOf = (u, k) => (u[SUP[k]] && TERMS[SUP[k]]) || KEYWORDS[k], kwName = (u, k) => kwOf(u, k).name;   // 札に出す名前と、その説明
const kwNew = (u, o) => KW.filter(k => u[k] && (!o[k] || kwName(u, k) !== kwName(o, k))).map(k => kwName(u, k));   // o のときより増えた技能の名前
const skillsOf = L => L.reduce((n, u) => n + KW.filter(k => u[k]).length, 0);   // 札の右側に出ている技能の数

/* ---------- 団長 ---------- */
const CAPTAINS = {
  gon:     { name: '大食らいのゴン', hp: 100, text: '体力100で始める。', art: { sp: 'bear', c: '#b98455', hat: 'chef', item: 'drum' } },
  mina:    { name: '値切りのミナ', text: '毎晩、最初の入れ替えが2回無料。', art: { sp: 'fox', c: '#f08a4b', item: 'fan', hat: 'flower' } },
  roku:    { name: '目利きのロク', text: '出店に並ぶ団員に今のランクを1人追加。今のランクの団員は、雇う時のコインが1枚安い。', art: { sp: 'owl', c: '#9a8f86', item: 'mirror', hat: 'top' } },
  hagane:  { name: '鍛冶師ハガネ', text: '「アイテム強化」のボタンを無料で使え、星霊がいない夜も1回使える。増える割合に「出店のランク×50」%を追加する。', art: { sp: 'human', c: '#e8b48c', h: '#3a2a22', item: 'hammer', hat: 'band', outfit: 1, a: '#7a4a2b' } },
  zeni:    { name: '金庫番ゼニー', text: '第4夜から、通常よりコイン+2枚もらえる。', art: { sp: 'raccoon', c: '#8c8c9c', item: 'coin', hat: 'top' } },
  asa:     { name: '早起きのアサ', text: 'ランクを上げる値段が、いつもコイン2枚安い。', art: { sp: 'bird', c: '#f6ecd6', a: '#e5484d', item: 'bell' } },
  tsumugi: { name: '糸紡ぎのツムギ', hp: 60, text: 'ターン終了時、いちばん左の味方の攻撃力を1.5倍にする。', art: { sp: 'human', c: '#f3d2b3', h: '#5b3b6b', item: 'scroll', hat: 'flower', outfit: 1, a: '#c05a9a' } },
  raiden:  { name: '用心棒ライデン', hp: 60, text: '戦闘開始時、「護符」のない味方のうち、いちばん左の1人に「護符」を付与する。', art: { sp: 'dog', c: '#d9b27a', item: 'shield', hat: 'helm', a: '#f6a93f' } },
  kagari:  { name: '篝火のカガリ', hp: 60, text: '戦闘開始時、敵全員に「出店のランク×3」のダメージ。', art: { sp: 'imp', c: '#e0624a', item: 'torch', hat: 'band', a: '#ffd24a' } },
  suzu:    { name: '鈴鳴らしのスズ', text: 'ターン終了時にランダムなアイテムを1枚得る（第2夜から）。', art: { sp: 'rabbit', c: '#f5e9f0', item: 'bell', hat: 'witch', a: '#7a5fb8' } },
  tome:    { name: '質屋のトメ', text: '団員を売ると、コイン+1枚。毎晩の1人目は+3枚。「炭」には働かない。', art: { sp: 'elder', c: '#e8c9a0', h: '#cfcfcf', item: 'coin', outfit: 1, a: '#3f6b5a' } },
  yami:    { name: '闇市のヤミ', text: '体力を1払い、「炭」を2つ得る。「炭」が「極」にならなくなる。', skill: { cost: 0, target: null }, art: { sp: 'cat', c: '#4a4458', c2: '#8f86a8', item: 'bottle', hat: 'hood', a: '#6f55ad' } },
  hina:    { name: '雛壇のヒナ', text: '団員が「極」になるたび、毎晩配られるコインが、ずっと1枚増える。入れ替えるたび、舞台でいちばん多い種族が必ず並ぶ。', art: { sp: 'human', c: '#f6dcc6', h: '#2a2030', hat: 'crown', item: 'fan', outfit: 1, a: '#e5484d' } },
  kiri:    { name: '霧隠れのキリ', text: '戦いに負けたときのダメージが、半分になる。', art: { sp: 'ghost', c: '#dfe7ef', hat: 'kasa', item: 'lantern' } },
  mari:    { name: '手毬のマリ', hp: 60, text: 'ターン終了時、次の夜に並ぶ出店の団員全員の攻撃力と体力を「出店のランク+1」ずつ追加する。', art: { sp: 'squirrel', c: '#d98c5f', item: 'orb', hat: 'flower', a: '#58c79a' } },
  dai:     { name: '大工のダイ', hp: 60, text: '戦闘開始時、味方全員の体力を「出店のランク×10」追加する。', art: { sp: 'bear', c: '#8a6b52', item: 'pick', hat: 'helm', a: '#f6a93f' } }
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
let ACTU = null, ACTH = '';   // いま力を働かせている団員と、そのきっかけ
function fire(u, h, ...a) { const o = ACTU, q = ACTH; ACTU = u; ACTH = h; fire1(u, h, ...a); ACTU = o; ACTH = q; }
const actBy = () => (ACTU && ACTU.side !== undefined ? { id: ACTU.id, side: ACTU.side, uid: ACTU.uid, h: ACTH } : null), noAct = fn => { const o = ACTU; ACTU = null; fn(); ACTU = o; };
function fire1(u, h, ...a) {
  if (!u.parts) { if (D[u.id][h]) D[u.id][h](...a); return; }
  const pu = PU, pk = PK;
  [u].concat(u.parts).forEach(x => { if (D[x.id][h]) { PU = u; PK = x.golden ? 2 : 1; D[x.id][h](...a); } });
  PU = pu; PK = pk;
}
const SUPB = {}; KW.forEach(k => { SUPB[SUP[k]] = k; });   // 「超」から、もとの技能へ
const noKw = u => D[u.id].clan === 'all' && !D[u.id].skilled;   // 全種族の団員は、技能を持てない
/* その団員が、その技能（と「超」）を持てるか。「寄せ集め隊長」は札の「かばう」とランダムに得た技能（u.got）、「白銀の剣聖」は「連撃」だけ（ご指定 2026-12-30） */
const hasKw = (u, b) => !!u[b] || (b === 'ward' && !!u.had), kwN = u => KW.filter(k => hasKw(u, k) && !(u.ex && u.ex[k])).length, kwMax = u => D[u.id].tier;   // had は、戦闘中に割れた「護符」
const kwRoom = (u, k) => hasKw(u, SUPB[k] || k) || kwN(u) < kwMax(u);   // 技能は、団員のランクの数まで（ご指定 2027-01-01）。「超」は数に入れない
const kwLeft = u => (noKw(u) || (D[u.id].skilled && u.id !== 'yose') ? 0 : Math.max(0, kwMax(u) - kwN(u)));   // あと何個、得られるか
const may = (u, k) => { const d = D[u.id], b = SUPB[k] || k; return d.clan !== 'all' || !!(d.skilled && (d.kw[b] || (u.got && u.got[b]))); };   // もともと、その技能を持てる団員か（数は見ない）
const holds = (u, k) => kwRoom(u, k) && may(u, k);
const exOf = (u, k) => !!(u.ex && u.ex[SUPB[k] || k]), exAdd = (u, k) => { const b = SUPB[k] || k; if (!hasKw(u, b)) u.ex = Object.assign({}, u.ex, { [b]: true }); u[k] = true; };   // ex: 上限の対象外の力で付いた技能。数に入れない
const noWhy = t => (noKw(t) ? '「全種族」なので' : kwN(t) >= kwMax(t) ? '技能がいっぱいなので' : '');   // 技能を付けられない訳
/* ランクの数より多い技能を外す（この決まりより前に始めた対戦の続き）。札にもとからある技能を先に残す */
function trimKw(u) { const own = D[u.id].kw, L = KW.filter(k => u[k] && !exOf(u, k)); if (L.length > kwMax(u)) L.filter(k => own[k]).concat(L.filter(k => !own[k])).slice(kwMax(u)).forEach(k => { u[k] = false; delete u[SUP[k]]; }); }
const traitOf = d => (d.skilled ? `どの種族としても数え、6種族の力をすべて持つ。技能は${d.only}しか持てない。` : TRAITS[d.clan]);
const isC = (u, c) => D[u.id].clan === c || (D[u.id].clan === 'all' && c !== 'none');
const mates = (p, s, c) => p.board.filter(u => u !== s && isC(u, c));
/* 機巧: 出店に並ぶ機巧をずっと強くする */
const bondK = p => ({ 2: 1.2, 4: 1.5 }[bond(p, 'kiko')] || 1);   // 機巧の力は、4人で1.2倍、6人で1.5倍
function addMk(p, a, h) { p.mkA = (p.mkA || 0) + a; p.mkH = (p.mkH || 0) + h; p.shop.forEach(u => { if (isC(u, 'kiko')) buff(u, a, h); }); }
/* 星霊: アイテムの強化（p.itemUp %）。アイテムで上がる攻撃力と体力が、その分だけ大きくなる（端数は切り上げ） */
const upItem = (p, n) => Math.ceil(n * (100 + ((p && p.itemUp) || 0)) / 100);
const itemText = (sid, p) => (p && p.itemUp ? SPELLS[sid].text.replace(/\+(\d+)/g, (_, n) => '+' + upItem(p, +n)) : SPELLS[sid].text);
function addItemUp(p, n) { p.itemUp = (p.itemUp || 0) + n; }
const STAR_PCT = 100, smithOf = p => (pw(p) === 'hagane' ? HAGANE * p.rank : 0);
function starPlan(g, p) {   // 次にアイテムを強くする星霊（1夜に1人1回。ランクの高い順）と、あと何人残っているか
  const L = p.board.filter(u => isC(u, 'hoshi') && u.starNight !== g.turn).sort((a, b) => D[b.id].tier * m(b) - D[a.id].tier * m(a));
  if (smithOf(p) && p.smithN !== g.turn && !p.board.some(u => isC(u, 'hoshi'))) return { uid: null, pct: smithOf(p), smith: smithOf(p), left: 1, cost: 0 };   // ハガネは、星霊がいない夜も1回
  return L.length ? { uid: L[0].uid, pct: D[L[0].id].tier * STAR_PCT * m(L[0]) * bond(p, 'hoshi') + smithOf(p), smith: smithOf(p), left: L.length, cost: smithOf(p) ? 0 : 1 } : null;
}
function starUp(g, p) {
  const s = starPlan(g, p);
  if (!s) return p.board.some(u => isC(u, 'hoshi')) ? '舞台の星霊全員が、今夜のアイテム強化を終えています' : '舞台に星霊がいません';
  if (p.gold < s.cost) return 'コインが足りません';
  p.gold -= s.cost; if (smithOf(p)) p.smithN = g.turn; if (s.uid) p.board.find(u => u.uid === s.uid).starNight = g.turn; addItemUp(p, s.pct);
  return null;
}
/* 焔族: 自分の団員 f を燃やして、舞台の s が攻撃力・体力・技能（かばうはのぞく）を全部もらう。s が焔族なら、さらに +FLAME（結束と「極」で増える） */
const FLAME = 10;
const flame = (p, s) => (isC(s, 'homura') ? flameOf(p) * m(s) * bond(p, 'homura') : 0);
const canBurn = (f, t) => isUnit(f) && isUnit(t) && f !== t && isC(t, 'homura') && !canJoin(f, t);
function burnPlan(p, f, s) {   // f を s にくべると、どれだけもらえるか
  const k = flame(p.board.includes(f) ? Object.assign({}, p, { board: p.board.filter(u => u !== f) }) : p, s);
  const t = Object.assign({}, s), kw = KW.filter(q => { const ok = f[q] && q !== 'guard' && holds(t, q) && (!t[q] || kwUp(t, q, f)); if (ok) t[q] = true; return ok; });   // ランクの数でいっぱいになったら、そこまで
  return { a: f.atk + k, h: f.hp + k, kw: kw };
}
function burn(g, p, s, f) {
  const b = burnPlan(p, f, s); toPool(g, f); buff(s, b.a, b.h); b.kw.forEach(q => endow(s, q, f));
  if (p.isHuman) (p.fire = p.fire || []).push({ uid: f.uid, id: f.id, to: s.uid, a: b.a, h: b.h });
  fire(f, 'onBurned', g, p, f, s);
  p.board.slice().forEach(b => fire(b, 'onBurn', g, p, b, s));
  p.burnt = (p.burnt || 0) + 1;
}
const FEEDS = Infinity, feedsLeft = p => Math.max(0, FEEDS - (p.fed || 0));   // 団員をくべられるのは、1夜に何回までか（Infinity = 何回でも）
const mayFeed = (p, f) => f.id === 'sumi' || feedsLeft(p) > 0;
function feed(g, p, zone, i, uid) {   // 控えか舞台の団員を、舞台の焔族に重ねて燃やす
  const L = zone === 'board' ? p.board : p.hand, f = L[i], t = p.board.find(u => u.uid === uid);
  if (!f || !t) return '団員がいません';
  if (!canBurn(f, t)) return '舞台の焔族に重ねるとくべることができます';
  if (!mayFeed(p, f)) return `団員をくべられるのは、1夜に${FEEDS}回までです。`;
  L.splice(i, 1); if (f.id !== 'sumi') p.fed = (p.fed || 0) + 1; burn(g, p, t, f); prize(g, p, f); return null;
}
/* 炭: 燃やすための小さな団員。くべるほど大きくなって出てくる */
const COAL = 3, COALUP = 1;   // COAL 人くべるごとに、炭が COALUP ずつ大きくなる
function coal(g, p) { const u = makeUnit(g, 'sumi'), n = coalOf(p) - 1; buff(u, n, n); return u; }
const noTri = (p, id) => ban(p, 'kiwami') || (id === 'sumi' && pw(p) === 'yami');   // 3人そろっても「極」にならない団員
function giveCoal(g, p) {   // 控えがいっぱいでも、3人目なら1枚にまとまるので受け取れる
  const pair = !noTri(p, 'sumi') && ownedCount(p, 'sumi') >= 2 && p.hand.some(u => u.id === 'sumi' && !u.golden);
  if (pair) p.hand.push(coal(g, p)); else take(g, p, coal(g, p));
  checkTriple(g, p);
}
const bellNight = g => g.turn >= 2;   // スズの力が働く夜
/* 複利: 今の攻撃力と体力の r% ずつ増える（少なくとも lo）。戦いの中では、傷つく前の値（src）で数える */
const DAIRYU = 5;
const RATE = { shiro: 30, eikyu: 100, sennen: 15, daiseirei: 50, daio: 30, dairyu: DAIRYU, tokoyo: 30, tamakui: 30, kenja: 40, maneki: 10, dancho: 50 };
/* これを強化する: 力が働いた夜ごとに、次の夜の倍率がこれだけ上がる（u.up が強化した夜の数。1夜に1つまで） */
const STEP = { shiro: 10, eikyu: 30, sennen: 4, daiseirei: 10, daio: 20, dairyu: 10, tokoyo: 10, tamakui: 10, kenja: 50, maneki: 20, dancho: 20 };
const rate = (id, u) => RATE[id] + STEP[id] * ((u && u.up) || 0);
const SAP = 1, sapOf = p => Math.floor(ringOf(p) * SAP), SAPS = ['sennen', 'daiseirei'];   // 千年の世界樹・森の大精霊: 年輪1ごとに、倍率が上がる%
const POLAR = 50, EDGE = 10;   // 北斗の剣士がアイテムを強くする%、白銀の剣聖が攻撃のたびに増やす%
const rateOf = (id, u, p) => rate(id, u) + (SAPS.includes(id) && p ? sapOf(p) : 0);
/* 天守のからくり城: 素材 f が合体したとき、味方全員に足す量 */
const castleOf = (s, f) => { const r = Math.min(COMP_MAX, rate('shiro', s) * m(s)); return { a: Math.ceil(f.atk * r / 100), h: Math.ceil(f.hp * r / 100) }; };
const KISHO = 7, fifthOf = (a, k) => Math.ceil(a * k / 5);   // 炎の鬼将がくべる数、熾天の火鳥のダメージ（攻撃力の5分の1、端数は切り上げ）
/* 歯車兵の大きさ: 出した団員（戦いの前の数）と同じ。2体出す星鋼の巨兵は、その半分。極は2倍 */
const heiOf = (u, k, id) => [u.atk, u.hp].map(v => (id === 'seikou' ? Math.ceil(v * k / 2) : v * k));
const TWICE = 2;   // 双子星の姉妹が、1夜に働く回数
const upped = u => { (u.src || u).upN = 1; };   // 今夜、働いた
const X = r => String((100 + r) / 100), thenUp = (r, top) => (r >= (top || COMP_MAX) ? 'にする。' : 'にし、これを強化する。');
const pct = (v, r, lo) => (r ? Math.max(lo || 0, Math.ceil(v * r / 100 - 1e-6)) : 0);
/* 1人が1夜に、1つの力で増えるのはここまで（%）。ほかの力は COMP_MAX まで。ちがう力どうしは重なる。どれもご指定（竜 2026-12-27、永久機関・世界樹・大精霊 2026-12-28） */
const DRAGON_T = 10, GISHI_X = 4;   // 大噴火の竜が、くべるたびに足す炭の倍数。大からくり技師が、毎晩最初に雇った団員にかける倍率
const DRAGON_MAX = 60, TOPS = { dairyu: DRAGON_MAX, eikyu: 400, sennen: 200, daiseirei: 150 }, topId = id => TOPS[id] || COMP_MAX, topOf = u => topId(u.id);
const FULL_SAY = '今夜は上限';
const COMP_MAX = 100;   // 1人が1夜に、1つの力で複利で増えるのは、この%まで（力ごとに数える）
const compBy = (u, id) => (u.comps && u.comps[id]) || 0;   // その力で、今夜もう増えた分（%）
const roomOf = (u, r, id) => { const k = Math.min(r, ((100 + topId(id)) / (100 + compBy(u, id)) - 1) * 100); return k < .01 ? 0 : k; };   // id は、その力を持つ団員
function room(u, r, id) { const k = roomOf(u, r, id), up = c => Math.round((c + k + c * k / 100) * 1e6) / 1e6; if (k) { u.comps = Object.assign({}, u.comps, { [id]: up(compBy(u, id)) }); u.comp = up(u.comp || 0); } return k; }
const freshUnit = u => { if (u.comp || u.comps) { u.comp = 0; u.comps = null; } };   // 夜が明けたら、数えなおす
function swell(u, r, lo, lh, id) { r = room(u, r, id); buff(u, pct(u.atk, r, lo), pct(u.hp, r, lh === undefined ? lo : lh)); }
const WAVE = 3, SHADE = 4;   // 潮族・影の力で増える量のもと
/* 森霊: 年輪。旅団に1つだけの数で、1たまるごとに、年輪の力で追加する量が1増える。団員が売られても、入れ替わっても減らない。
   夜のあいだに増えた分は ringNew にためておき、全員の力が働いたあとで足す（同じ夜は、全員が同じ数で働く。札の数と本当の数をそろえるため） */
const GROW = 2, GROW2 = 3, GROW3 = 2;   // 舞台で1回働くたびに増える年輪（花咲かの翁は GROW2、古樹の語り部と茨の番人は GROW3）
const REST = 2, restOf = p => REST * p.rank;   // 控えの団員（土中育成・種まき娘）1人が毎晩増やす年輪は「出店のランク×2」
const ringOf = p => p.ring || 0;
function ringUp(p, n) { p.ringNew = (p.ringNew || 0) + n; }
function ringIn(p) { p.ring = ringOf(p) + (p.ringNew || 0); p.ringNew = 0; }
const resters = p => p.hand.filter(u => !u.sp && D[u.id].rest);
/* 説明に出す量。r は今の年輪で、分からないとき（図鑑・相手の団員）は式で書く */
const amt = (b, g, r) => (r === undefined ? `「${b}+年輪」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + r)));
/* 年輪の半分（切り上げ）だけ増えるもの。範囲の広い力に使う */
const halfOf = r => Math.ceil(r / 2), amh = (b, g, r) => (r === undefined ? `「${b}+年輪の半分」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + halfOf(r))));
const RSTEP = 1, LEAF = 1, leafOf = p => LEAF + Math.floor(ringOf(p) / RSTEP);   // 森霊の力: 年輪1ごとに1増える
/* 種族の数。札の文にも、本当の力にも、同じ数を使う */
const coalOf = p => 1 + COALUP * Math.floor((p.burnt || 0) / COAL);   // 今の「炭」の大きさ
const flameOf = p => FLAME + FUP * Math.floor(coalOf(p) / FSTEP), FSTEP = 7, FUP = 200;   // 焔族の種族の力: 炭が FSTEP 大きくなるごとに FUP ずつ増える
const waveOf = p => WAVE + (p.wUp || 0), waveA = p => waveOf(p) + (p.wA || 0), shadeOf = p => SHADE + (p.kUp || 0), shadeA = p => shadeOf(p) + (p.kA || 0);
const mkA = p => halfOf(p.mkA || 0), mkH = p => halfOf(p.mkH || 0);   // 出店に並ぶ機巧の半分
const numsOf = p => ({ noTri: noTri(p, 'sumi'), coal: coalOf(p), wave: waveOf(p), waveA: waveA(p), shade: shadeOf(p), shadeA: shadeA(p), mkA: mkA(p), mkH: mkH(p), item: p.itemUp || 0, rank: p.rank });
/* 説明に出す量。x がないとき（図鑑・相手の団員）は式で書く。t: 何倍か、b: 足す数、half: 半分だけ */
const NAME = { coal: '炭の大きさ', wave: '潮の力', shade: '影の力', rank: '出店のランク' };
const amx = (x, g, k, o) => { const { b = 0, t = 1, half } = o || {}, v = x && (half ? halfOf(x[k]) : x[k]); return x ? String(g * (b + t * v)) : `「${b ? b + '+' : ''}${NAME[k]}${half ? 'の半分' : ''}」${g * t > 1 ? `の${g * t}倍` : ''}`; };
const shx = (x, g) => x && x.shadeA !== x.shade ? `攻撃力を${g * x.shadeA}、体力を${g * x.shade}、ずっと追加する。` : `攻撃力と体力を、ずっと${amx(x, g, 'shade')}ずつ追加する。`;   // 影の力の数だけ育つ
const wvx = (x, g, o, e) => { const { b = 0, t = 1 } = o || {}; return x && x.waveA !== x.wave ? `攻撃力を${g * (b + t * x.waveA)}、体力を${g * (b + t * x.wave)}、${e ? 'ずっと' : ''}追加する。` : `攻撃力と体力を${e ? '、ずっと' : ''}${amx(x, g, 'wave', o)}ずつ追加する。`; };   // 潮の力の数だけ育つ
const itx = (x, n, one) => { const v = x ? Math.ceil(n * (100 + x.item) / 100) : n; return `+${v}${one ? '' : `/+${v}`}${x ? '' : '（「アイテム強化」も乗る）'}`; };   // アイテム強化が乗る量
const blastT = (x, g, o) => `「全体攻撃」で${amx(x, g, 'coal', o)}${x ? '' : 'の'}ダメージ`;
const RMULT = { tsuta: 4, kumanushi: 4, wakagi: 3, ootsuno: 3 }, RBASE = { kumanushi: 5, wakagi: 2 };   // 年輪の何倍か（書いていない団員は1倍）
const RINGERS = ['mebuki', 'kafun', 'kinoko', 'koke', 'kataribe', 'ibara', 'kumanushi', 'tsuta', 'ootsuno', 'wakagi'], HALFERS = ['donguri'];   // 追加する量が、年輪の数だけ・年輪の半分だけ増える団員
const isUnit = x => !!x && !x.sp;
/* 朝飯前の相手（p.top）の団員は、攻撃力も体力も上限まで */
const tame = p => { if (p.top) [p.board, p.hand, p.shop, p.wait].forEach(L => (L || []).forEach(u => { if (isUnit(u)) { u.atk = Math.min(u.atk, p.top); u.hp = Math.min(u.hp, p.top); } })); };
/* 種族の結束: 舞台の同じ種族が4人で種族の力が2倍、6人で4倍。合体した機巧は、1体と数える */
const BOND = [4, 6], BONDX = 4, FAVOR = [3, 5];
const bondCount = (p, c) => p.board.reduce((n, u) => n + (isC(u, c) ? 1 : 0), 0);
const bondOf = n => n >= BOND[1] ? BONDX : n >= BOND[0] ? 2 : 1;
const bond = (p, c) => (ban(p, 'same') ? 1 : bondOf(bondCount(p, c)));
/* 出店の団員全員を、ずっと強くする */
function addShop(p, n, a) { p.shopUp = (p.shopUp || 0) + n; if (a) p.shopA = (p.shopA || 0) + a; p.shop.forEach(u => buff(u, n + (a || 0), n)); }   // a: 攻撃力だけ余分に付く分
const shopFit = (p, u) => { const h = (p.shopUp || 0) + (p.mari || 0), a = h + (p.shopA || 0); if (a || h) buff(u, a, h); };   // 新しく並ぶ団員に付ける
const weakOf = (p, s) => others(p, s).reduce((w, u) => (!w || u.atk + u.hp < w.atk + w.hp ? u : w), null);   // 自分を除いて、いちばん弱い味方
function adjOf(p, u) { const i = p.board.indexOf(u); return [p.board[i - 1], p.board[i + 1]].filter(Boolean); }
function buff(u, a, h) { u.atk += a; u.hp += h; }
function gainUnit(g, p, id) { if (!id) return; g.pool[id]--; take(g, p, fresh(g, p, id)); }
function gainMain(g, p) { const c = mainClan(p) || pick(g, RACES); gainUnit(g, p, pick(g, BUYABLE.filter(id => D[id].clan === c && D[id].tier <= p.rank && g.pool[id] > 0))); }   // 舞台でいちばん多い種族から1人
function others(p, s) { return p.board.filter(u => u !== s); }
const skyOf = p => p.board.filter(u => isC(u, 'mori')).concat(p.hand.filter(isUnit));   // 千年の世界樹の力が働く団員: 舞台の森霊と、控えの団員全員
function times(n, f) { for (let i = 0; i < n; i++) f(i); }
/* 「2回働く」力。同じ力は重ならず、いちばん多い回数だけ働く */
function repeat(units, id) { let n = 1; units.forEach(u => { if (u.id === id) n = Math.max(n, 1 + m(u)); }); return n; }
function endAll(g, p, skip, steps) {
  const n = repeat(p.board, 'okina');
  p.board.slice().forEach(u => { if (u !== skip && has(u, 'onTurnEnd')) times(n, () => step(p, steps, u, () => fire(u, 'onTurnEnd', g, p, u))); });
  if (!skip) p.hand.filter(u => !u.sp && D[u.id].sky).forEach(u => step(p, steps, u, () => fire(u, 'onTurnEnd', g, p, u)));   // sky: 控えからも、夜の終わりに1回働く団員
  ringIn(p);
}
/* 画面で見せるために、だれの力で、だれが、どれだけ育ったかを残す */
function step(p, steps, u, f) {
  if (!steps) { f(); return; }
  const sk = u && D[u.id].sky ? m(u) * rateOf(u.id, u, p) : 0, rx = sk && p.hand.filter(isUnit).every(x => Math.abs(roomOf(x, sk, u.id) - sk) < .01) ? X(sk) : '';
  const old = (u && D[u.id].sky ? p.board.concat(p.hand.filter(isUnit)) : p.board).map(x => [x, x.atk, x.hp, x.ward, Object.assign({}, x)]), n0 = p.hand.length + (p.wait || []).length, up = p.shopUp || 0, w0 = p.wUp || 0, k0 = p.kUp || 0, r0 = p.ringNew || 0; p.fire = [];
  f();
  const ch = old.filter(o => o[0].atk !== o[1] || o[0].hp !== o[2] || kwNew(o[0], o[4]).length).map(o => ({ kw: kwNew(o[0], o[4]), on: KW.concat(SUPS).filter(k => o[0][k]), uid: o[0].uid, a: o[0].atk - o[1], h: o[0].hp - o[2], ward: o[0].ward && !o[3], atk: o[0].atk, hp: o[0].hp }));
  const say = (p.wUp || 0) > w0 ? `潮族の力 +${p.wUp - w0}` : (p.kUp || 0) > k0 ? `影の力 +${p.kUp - k0}` : (p.ringNew || 0) > r0 ? `年輪 +${p.ringNew - r0}` : null, got = p.hand.concat(p.wait || []).slice(n0).map(c => (c.sp ? SPELLS[c.sp].name : D[c.id].name));
  if (ch.length || p.fire.length || say || got.length || (p.shopUp || 0) > up) steps.push({ say: say, got: got, ring: ringOf(p) + (p.ringNew || 0), up: (p.shopUp || 0) - up, upAll: p.shopUp || 0, upA: p.shopA || 0, by: u ? u.uid : null, rx: rx, ch: ch, fire: p.fire });
  p.fire = [];
}

// トークン
U('neji', 'ねじくず', 'kiko', 1, 2, 2, {}, null, { token: true }, { sp: 'golem', c: '#aab7c4', o: { ears: 'none' }, mark: 'gear' });
U('hei', '歯車兵', 'kiko', 1, 3, 4, { guard: 1 }, null, { token: true }, { sp: 'robot', c: '#8ea4bb', item: 'spear', a: '#ffd24a' });
U('sumi', '炭', 'none', 1, 1, 1, {}, (g, u, r, x) => '焔族に重ねて、何回でもくべられる団員。売ると、コインを1枚得る。' + (g > 1 ? '' : 'もとは攻撃力1・体力1で、3人くべるごとに、どちらも1ずつ増えて出てくる。' + (x && x.noTri ? '' : '3人そろうと「極」になる。')), { token: true }, { sp: 'flame', c: '#4a4048' });
U('hitodama', '人魂', 'kage', 1, 1, 1, { venom: 1 }, null, { token: true }, { sp: 'flame', c: '#b9a6ee' });

/* ランク1 */
U('zenmai', 'ぜんまいネズミ', 'kiko', 1, 3, 4, {}, (g, u, r, x) => `名乗り: アイテム「握り飯」を${g}枚得る。形見: ${x ? 2 + x.mkA : 2}/${x ? 2 + x.mkH : 2}の「ねじくず」を${g}体出す。${x ? '' : '「機巧強化」も、半分付く。'}`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); },
  onDeath(C, s) { times(m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'mouse', c: '#b9c6d3', mark: 'gear' });
U('buriki', 'ブリキの盾番', 'kiko', 1, 3, 6, { guard: 1 }, () => 'コイン2枚で雇える。', { cost: 2 }, { sp: 'robot', c: '#c7b299', item: 'shield', a: '#3fa7d6' });
U('mebuki', '芽吹きの子', 'mori', 1, 1, 3, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の体力を${amt(1, g, r)}追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, 0, m(s) * (1 + ringOf(p))); ringUp(p, GROW * m(s)); } }, { sp: 'sprout', c: '#a8e08a' });
U('donguri', 'どんぐり投げ', 'mori', 1, 3, 3, {}, (g, u, r) => `「土中育成」を持つ。名乗り: 両隣の味方の攻撃力と体力を${amh(1, g, r)}ずつ追加する。`, {
  rest: 1, onPlay(g, p, s) { const n = m(s) * (1 + halfOf(ringOf(p))); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'squirrel', c: '#c98a55', hat: 'band', a: '#5d9c5c' });
U('gyosho', '小舟の行商', 'ushio', 1, 3, 4, { ward: 1 }, g => `「護符」を持つ。この団員を売ると、コインを${1 + g}枚得る。`, { sellBonus: 1 }, { sp: 'seal', c: '#9fc6dc', hat: 'kasa', item: 'coin' });
U('shiomaneki', 'しおまねき', 'ushio', 1, 1, 2, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${g}/+0。`, {
  onPlay(g, p, s) { p.wA = (p.wA || 0) + m(s); } }, { sp: 'crab', c: '#f0728a' });
U('hinoko', '火の粉の精', 'homura', 1, 3, 3, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。形見: ${blastT(x, g)}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onDeath(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'flame', c: '#ffb44a' });
U('sumiuri', '炭売りの小鬼', 'homura', 2, 4, 6, {}, g => `名乗り: 「炭」を${g}つ、控えに加える。ターン開始時: 「炭」を${g}つ、控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); } }, { sp: 'imp', c: '#e8735a', item: 'coin' });
U('kageboshi', '影ぼうし', 'kage', 1, 2, 1, { revive: 1 }, null, {}, { sp: 'ghost', c: '#7d6bb0' });
U('komori', 'こうもり見習い', 'kage', 1, 2, 1, {}, g => `味方の「形見」が、それぞれ${g + 1}回働く。名乗り: 影が倒れて増える量を、ずっと+${2 * g}/+0。`, {
  onPlay(g, p, s) { p.kA = (p.kA || 0) + 2 * m(s); } }, { sp: 'bat', c: '#8f7ac8' });
U('hoshikuzu', '星くずの子', 'hoshi', 1, 1, 3, { twin: 1 }, (g, u, r, x) => `アイテムを使うたび、攻撃力${itx(x, g, 1)}。`, {
  onSpell(g, p, s) { buff(s, upItem(p, m(s)), 0); } }, { sp: 'starkid', c: '#ffe27a' });
U('tsukimi', '月見うさぎ', 'hoshi', 1, 2, 3, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'rabbit', c: '#fff4d6', mark: 'moon' });
U('yojinbo', '野良の用心棒', 'none', 1, 3, 4, { guard: 1 }, (g, u, r, x) => `名乗り: 自分の攻撃力と体力を${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
  onPlay(g, p, s) { const n = 2 * p.rank * m(s); buff(s, n, n); } }, { sp: 'dog', c: '#c9a27a', hat: 'band', mark: 'scar' });
U('noraneko', 'のら猫', 'none', 1, 2, 3, {}, g => (g === 1 ? '名乗り: 左隣の団員の名乗りを発動する。' : '名乗り: 左隣の団員の名乗りを2回発動する。'), {
  onPlay(g, p, s) { times(m(s), () => { const t = p.board[p.board.indexOf(s) - 1]; if (!t || !has(t, 'onPlay')) return; if (p.cried) p.cried.push(t.id); fire(t, 'onPlay', g, p, t); }); } }, { sp: 'cat', c: '#e8d9c0' });

/* ランク2 */
U('haguruma', '歯車職人', 'kiko', 2, 3, 5, {}, g => `名乗り: アイテム「握り飯」を${3 * g}枚得る。`, {
  onPlay(g, p, s) { times(3 * m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'human', c: '#f0cba8', h: '#6b4a2b', item: 'wrench', hat: 'gearhat', outfit: 1, a: '#7f97ad' });
U('haihin', '廃品ゴーレム', 'kiko', 2, 5, 6, { guard: 1 }, (g, u, r, x) => `形見: ${x ? 2 + x.mkA : 2}/${x ? 2 + x.mkH : 2}の「ねじくず」を${2 * g}体出す。${x ? '' : '「機巧強化」も、半分付く。'}`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'golem', c: '#a58f7a' });
U('nejimaki', 'ねじ巻き鳥', 'kiko', 2, 5, 5, {}, (g, u, r, x) => `この団員に機巧が合体するたび、その機巧の攻撃力と体力を、さらに${g > 1 ? `${g}倍` : ''}追加する。`, {
  onMerge(g, p, s, t, f) { if (s === t) buff(s, f.atk * m(s), f.hp * m(s)); } }, { sp: 'bird', c: '#c9d6e2', a: '#f6a93f', mark: 'gear' });
U('koke', '苔むす守り手', 'mori', 2, 5, 9, { guard: 1 }, (g, u, r) => `ダメージを受けて生き残るたび、自分の攻撃力を${amt(4, g, r)}追加する。`, {
  onDamaged(C, s) { C.buff(s, m(s) * (4 + (C.info(s).ring || 0)), 0); } }, { sp: 'turtle', c: '#9ccf7a', a: '#5d8f4f' });
U('kafun', '花粉はこび', 'mori', 2, 2, 3, {}, (g, u, r) => `ターン終了時: 他の味方からランダムに2人、攻撃力と体力を${amt(2, g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const L = others(p, s); for (let i = 0; i < 2 && L.length; i++) buff(L.splice(Math.floor(rand(g) * L.length), 1)[0], m(s) * (2 + ringOf(p)), m(s) * (2 + ringOf(p))); } }, { sp: 'bee', c: '#ffd24a' });
U('kinoko', 'きのこ番', 'mori', 2, 4, 6, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力を${amt(1, g, r)}追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, m(s) * (1 + ringOf(p)), 0); ringUp(p, GROW * m(s)); } }, { sp: 'sprout', c: '#f1e3c8', o: { ears: 'none' }, hat: 'shellhat', item: 'spear' });
U('dokutoge', '岩礁の腐食トゲ', 'ushio', 2, 5, 6, { venom: 1, ward: 1 }, () => '「腐食」を持つ：攻撃し合った相手に、今の体力の半分を追加でダメージ。「護符」を持つ。', {}, { sp: 'puffer', c: '#e9d27a' });
U('nakagai', '波止場の仲買人', 'ushio', 2, 5, 7, {}, g => g === 1 ? '名乗り: 左隣の味方に「護符」を付与する。' : '名乗り: 両隣の味方に「護符」を付与する。', {
  onPlay(g, p, s) { const i = p.board.indexOf(s); (m(s) > 1 ? [p.board[i - 1], p.board[i + 1]] : [p.board[i - 1]]).filter(u => u && holds(u, 'ward')).forEach(u => endow(u, 'ward')); } }, { sp: 'seal', c: '#8fb0c4', hat: 'top', item: 'book', a: '#3a8ec0' });
U('amimoto', '網元の見習い', 'ushio', 2, 4, 4, {}, g => `この団員を売ると、舞台でいちばん多い種族の団員（出店のランクまで）を${g}人、控えに加える。形見: 「護符」が割れて増える量を、ずっと+${g}/+${g}。`, {
  onSold(g, p, s) { times(m(s), () => gainMain(g, p)); checkTriple(g, p); },
  onDeath(C, s) { C.wave(s, m(s)); } }, { sp: 'fish', c: '#6cc0ea', item: 'net' });
U('taimatsu', 'たいまつ持ち', 'homura', 2, 3, 4, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。戦闘開始時: ${blastT(x, g, { t: 2 })}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onCombatStart(C, s) { C.blast(s, 2 * m(s) * C.nums(s).coal); } }, { sp: 'imp', c: '#f08a5a', item: 'torch' });
U('haikaburi', '灰かぶりの闘士', 'homura', 1, 3, 4, {}, (g, u, r, x) => `ターン開始時: 「炭」を${g}つ、控えに加える。味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { half: 1 })}ずつ追加する。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onBurn(g, p, s) { const n = m(s) * halfOf(coalOf(p)); buff(s, n, n); } }, { sp: 'human', c: '#e2b48f', h: '#7a7a85', hat: 'band', outfit: 1, a: '#e0622f', e: 'angry' });
U('hibana', '火花散らし', 'homura', 2, 3, 4, {}, g => `名乗り: 「炭」を${g}つ、控えに加える。くべられると、コインを${2 * g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onBurned(g, p, s) { p.gold += 2 * m(s); } }, { sp: 'flame', c: '#ff7a45', hat: 'band', a: '#ffe27a' });
U('hakamori', '墓守りフクロウ', 'kage', 2, 4, 5, {}, g => `形見: 影が倒れて増える量を、ずっと攻撃力+${2 * g}。`, {
  onDeath(C, s) { C.shade(s, 2 * m(s), 0); } }, { sp: 'owl', c: '#7f72a8', item: 'lantern' });
U('tozoku', '月夜の盗賊', 'kage', 2, 3, 3, { venom: 1 }, g => `敵を倒すたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onKill(C, s) { C.loot(s); } }, { sp: 'raccoon', c: '#9a90b5', hat: 'hood', a: '#4a3f6b' });
U('kagefumi', '影踏み童子', 'kage', 2, 3, 3, {}, g => `形見: 影が倒れて増える量を、ずっと+${2 * g}/+${2 * g}。1/1「腐食」の「人魂」を${2 * g}体出す。`, {
  onDeath(C, s) { C.shade(s, 2 * m(s)); times(2 * m(s), () => C.summon(s.side, s.idx, 'hitodama', false)); } }, { sp: 'human', c: '#d9cfe8', h: '#3a2f55', outfit: 1, a: '#6f55ad', e: 'happy' });
U('deshi', '星読みの弟子', 'hoshi', 2, 3, 3, {}, (g, u, r, x) => `名乗り: アイテム「握り飯」を${g}枚得る。アイテムを2枚使うたび、「アイテム強化」+${x ? 25 * g * x.rank : `（出店のランク×${25 * g}）`}%。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); },
  onSpell(g, p, s) { if (p.spellsAll % 2 === 0) addItemUp(p, 25 * p.rank * m(s)); } }, { sp: 'human', c: '#f3d9b8', h: '#4a5fa8', hat: 'witch', item: 'book', outfit: 1, a: '#4a5fa8' });
U('nagare', '流れ星の使い', 'hoshi', 2, 3, 3, { twin: 1 }, g => `ターン開始時: アイテム「研ぎ石」を${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, 'toishi')); } }, { sp: 'starkid', c: '#ffd76a', hat: 'band', a: '#e5484d' });
U('hoshiuri', '星売りの少年', 'hoshi', 2, 4, 5, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。この団員を売ると、ランク3以下のアイテムを${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); },
  onSold(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'human', c: '#f3e2d0', h: '#f4f4ff', hat: 'hood', item: 'orb', a: '#3a4a8c' });
U('gakushi', '旅の楽師', 'all', 2, 1, 2, {}, g => `ターン終了時: 他の味方1人に、攻撃力と体力を「いちばん弱い味方の攻撃力と体力」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const w = weakOf(p, s); if (!w) return; buff(pick(g, others(p, s)), w.atk * m(s), w.hp * m(s)); } }, { sp: 'human', c: '#f0cfae', h: '#8a5a33', item: 'violin', hat: 'top', outfit: 1, a: '#b0965f' });
U('monban', '門番の大男', 'none', 2, 3, 5, { guard: 1 }, g => `名乗り: アイテム「値札はがし」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'nefuda')); } }, { sp: 'bear', c: '#a07a5a', hat: 'helm', item: 'shield', a: '#b0965f' });
U('kujiya', 'くじ引き屋', 'none', 3, 2, 2, {}, g => `名乗り: ランク（2・4・6）の団員をランダムに${g}人、控えに加える。出店のランクより上も出る。コイン4枚で雇える。`, {
  cost: 4, onPlay(g, p, s) { const odd = BUYABLE.filter(id => D[id].tier % 2 === 1); times(m(s), () => gainUnit(g, p, drawId(g, 6, 0, odd))); checkTriple(g, p); } }, { sp: 'fox', c: '#f2a65a', item: 'fan', hat: 'kasa' });
U('jouki', '蒸気の重騎', 'kiko', 3, 7, 12, { guard: 1 }, g => `名乗り: アイテム「値札はがし」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'nefuda')); } }, { sp: 'robot', c: '#7f97ad', hat: 'helm', item: 'spear', a: '#e5484d' });
U('drone', '修繕ドローン', 'kiko', 3, 4, 7, {}, g => `ターン開始時: アイテム「握り飯」を${2 * g}枚得る。`, {
  onTurnStart(g, p, s) { times(2 * m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'robot', c: '#d6e0ea', back: 'wings', e: 'one', a: '#e5484d' });
U('tokei', '時計塔の番人', 'kiko', 3, 5, 8, {}, g => `毎晩2人目を雇うと、舞台でいちばん多い種族の団員（出店のランクまで）を${g}人、控えに加える。`, {
  onBuy(g, p, s, o) { if (p.bought === 2) times(m(s), () => gainMain(g, p)); } }, { sp: 'golem', c: '#c8b089', hat: 'top', item: 'bell', back: 'gear' });
U('kataribe', '古樹の語り部', 'mori', 3, 3, 5, {}, (g, u, r) => `ターン終了時: 他の味方全員の攻撃力と体力を${amt(1, g, r)}ずつ追加し、年輪を${GROW3 * g}増やす。`, {
  onTurnEnd(g, p, s) { const n = m(s) * (1 + ringOf(p)); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW3 * m(s)); } }, { sp: 'tree', c: '#c9a26b' });
U('ibara', '茨の番人', 'mori', 3, 5, 8, {}, (g, u, r) => `名乗り: 右隣の味方の攻撃力を${amt(5, g, r)}、体力を${amt(8, g, r)}追加し、「かばう」を付与する。ターン終了時: 年輪を${GROW3 * g}増やす。`, {
  onPlay(g, p, s) { const t = p.board[p.board.indexOf(s) + 1]; if (t) { buff(t, m(s) * (5 + ringOf(p)), m(s) * (8 + ringOf(p))); endow(t, 'guard'); } },
  onTurnEnd(g, p, s) { ringUp(p, GROW3 * m(s)); } }, { sp: 'frog', c: '#7fc46f', item: 'spear', back: 'leaves' });
U('tanemaki', '種まき娘', 'mori', 3, 5, 8, {}, (g, u, r) => `控えに置くと、毎晩、年輪を「出店のランク×${REST * g}」増やす。名乗り: 舞台にいる味方の「ターン終了時」の力を、今すぐ${g}回ずつ働かせる。`, {
  onPlay(g, p, s) { times(m(s), () => endAll(g, p, s)); } }, { sp: 'human', c: '#f3d6b8', h: '#6a9a3a', hat: 'flower', item: 'scroll', outfit: 1, a: '#5d9c5c' });
U('tsurishi', '深みの釣り師', 'ushio', 3, 6, 7, {}, g => `味方の「護符」が割れるたび、次の夜のコイン+1枚（1夜に${4 * g}枚まで）。`, {
  onAllyWardLost(C, s) { C.loot(s, 4); } }, { sp: 'cat', c: '#b9c9d6', hat: 'kasa', item: 'rod' });
U('miko', '潮呼びの巫女', 'ushio', 3, 5, 6, {}, g => `ターン開始時: 「護符」のない味方${2 * g}人に「護符」を付与する（左から順に）。`, {
  onTurnStart(g, p, s) { let n = 2 * m(s); p.board.forEach(u => { if (n && !u.ward && holds(u, 'ward')) { u.ward = true; n--; } }); } }, { sp: 'mer', c: '#f3d6c6', h: '#3a8ec0', item: 'staff', a: '#bfeaff' });
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 5, { ward: 1 }, g => `ターン終了時: 「護符」が割れて増える量を、ずっと+${6 * g}/+${6 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 6 * m(s); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
U('hifuki', '火吹き芸人', 'homura', 3, 9, 12, {}, g => `ターン終了時: 「炭」を${2 * g}つくべる。`, {
  onTurnEnd(g, p, s) { times(2 * m(s), () => burn(g, p, s, coal(g, p))); } }, { sp: 'human', c: '#eac09a', h: '#c0392b', item: 'torch', hat: 'band', outfit: 1, a: '#e0622f' });
U('yogan', '溶岩の子', 'homura', 3, 6, 12, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。この団員がダメージを受けて生き残るたび、${blastT(x, g, { b: 1 })}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onDamaged(C, s) { C.blast(s, m(s) * (1 + C.nums(s).coal)); } }, { sp: 'golem', c: '#c0503a', back: 'aura', a: '#ffd24a' });
U('bakuchiku', '爆竹売り', 'homura', 3, 7, 8, {}, (g, u, r, x) => `ターン終了時: 「炭」を${g}つくべる。くべられると、味方全員の攻撃力と体力を${amx(x, g, 'coal', { b: 2 })}ずつ追加する。`, {
  onTurnEnd(g, p, s) { times(m(s), () => burn(g, p, s, coal(g, p))); },
  onBurned(g, p, s) { const n = m(s) * (2 + coalOf(p)); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'fox', c: '#ef8f5a', item: 'bomb', hat: 'band' });
U('kagenui', '影縫い', 'kage', 3, 4, 4, {}, g => `ターン終了時: 影が倒れて増える量を、ずっと+${7 * g}/+${7 * g}。`, {
  onTurnEnd(g, p, s) { p.kUp = (p.kUp || 0) + 7 * m(s); } }, { sp: 'cat', c: '#5a5070', c2: '#9a90b5', hat: 'hood', item: 'sword', a: '#3a2f55' });
U('chochin', '提灯おばけ', 'kage', 3, 3, 3, { revive: 1, guard: 1 }, g => `名乗り: 影が倒れて増える量を、ずっと+${7 * g}/+${7 * g}。`, {
  onPlay(g, p, s) { p.kUp = (p.kUp || 0) + 7 * m(s); } }, { sp: 'lamp', c: '#f0a35a' });
U('yotaka', '夜鷹', 'kage', 3, 5, 5, { venom: 1, guard: 1 }, g => `形見: 影が倒れて増える量を、ずっと+${6 * g}/+${6 * g}。`, {
  onDeath(C, s) { C.shade(s, 6 * m(s)); } }, { sp: 'bird', c: '#5f557a', hat: 'hood', a: '#3a2f55', e: 'angry' });
U('gakusha', '天文の学者', 'hoshi', 3, 3, 4, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。ターン開始時: ランク3以下のアイテムを${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); },
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'elder', c: '#ecd2b0', h: '#d8d8e8', hat: 'witch', item: 'mirror', outfit: 1, a: '#4a5fa8' });
U('odorite', '星祭りの踊り手', 'hoshi', 3, 4, 5, {}, (g, u, r, x) => `アイテムを使うたび、両隣の味方に${itx(x, 2 * g)}。`, {
  onSpell(g, p, s) { const n = upItem(p, 2 * m(s)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'rabbit', c: '#ffe9a8', item: 'fan', back: 'stars' });
U('inseki', '隕石拾い', 'hoshi', 3, 5, 6, {}, (g, u, r, x) => `名乗り: アイテム「疾風の草鞋」を${g}枚得る。「連撃」を持つ味方が攻撃するたび、その味方はずっと${itx(x, 2 * g)}。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'waraji')); },
  onAllyAttack(C, s, a) { const n = upItem(C.info(s), 2 * m(s)); if (a.twin) C.grow(a, n, n); } }, { sp: 'starkid', c: '#f4c95e', item: 'pick', hat: 'helm' });
U('mekiki', '市場の目利き', 'none', 2, 3, 3, {}, (g, u, r, x) => `名乗り: ${x ? `今の出店のランク（${x.rank}）` : '出店のランク'}の団員をランダムに${g}人、ただで控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => gainUnit(g, p, drawId(g, 0, p.rank))); checkTriple(g, p); } }, { sp: 'human', c: '#efd0b0', h: '#2f2a3a', hat: 'top', item: 'mirror', outfit: 1, a: '#6b4a8a' });
U('shihan', '旅の師範', 'none', 3, 4, 5, {}, g => `名乗り: 両隣の味方の攻撃力を${g + 1}倍にする（増えるのは100まで）。`, {
  onPlay(g, p, s) { adjOf(p, s).forEach(u => buff(u, Math.min(u.atk * m(s), 100), 0)); } }, { sp: 'elder', c: '#e6c6a0', h: '#eeeeee', item: 'staff', hat: 'kasa', outfit: 1, a: '#7a5632' });
U('rikishi', '大食い力士', 'all', 3, 4, 6, {}, g => `この団員にアイテムを使うたび、さらに攻撃力と体力を「増えた分」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onFed(g, p, s, a, h) { buff(s, a * m(s), h * m(s)); } }, { sp: 'bear', c: '#f0cba8', c2: '#f7e3cf', hat: 'band', a: '#3a4a8a', e: 'angry' });

/* ランク4 */
U('taisho', 'からくり大将', 'kiko', 4, 9, 12, {}, g => `戦闘開始時: 両隣の味方に、自分の攻撃力と体力と同じだけ追加する。${g > 1 ? '「極」や合体で重なっても、追加するのは1回分。' : ''}`, {
  onCombatStart(C, s) { if (s.lent) return; s.lent = 1; const a = C.side(s.side), i = a.indexOf(s), x = s.atk, y = s.hp; [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => C.buff(u, x, y)); } }, { sp: 'robot', c: '#b08f5a', hat: 'crown', item: 'fan', a: '#e5484d' });
U('bakuretsu', '爆裂ぜんまい箱', 'kiko', 4, 8, 8, { guard: 1 }, (g, u, r, x) => `形見: 敵全員に「自分の攻撃力の半分」${g > 1 ? 'の2倍' : ''}${x && u && u.uid ? `（今は${g * halfOf(u.atk)}）` : ''}のダメージ。`, {
  onDeath(C, s) { const n = m(s) * halfOf(s.atk); C.cover(C.foes(s)).forEach(t => C.deal(t, n, s)); } }, { sp: 'golem', c: '#5a5568', item: 'bomb', e: 'angry' });
U('kumitate', '組み立て工', 'kiko', 4, 8, 11, { guard: 1 }, (g, u, r, x) => (x && u && u.uid ? `形見: ${heiOf(u, g, 'kumitate').join('/')}「かばう」の歯車兵を2体出す。` : `形見: ${g > 1 ? '自分の2倍の' : '自分と同じ'}攻撃力と体力で「かばう」を持つ歯車兵を2体出す。`), {
  onDeath(C, s) { const v = heiOf(s.src || s, m(s), 'kumitate'); times(2, () => C.summon(s.side, s.idx, 'hei', s.golden, { atk: v[0], hp: v[1] })); } }, { sp: 'human', c: '#e8c4a0', h: '#4a4a55', hat: 'gearhat', item: 'hammer', outfit: 1, a: '#7f97ad' });
U('ootsuno', '実りの大角鹿', 'mori', 4, 6, 7, {}, (g, u, r) => `形見: 味方全員の攻撃力と体力を、ずっと${amt(2, 3 * g, r)}ずつ追加する。「土中育成」を持つ。ターン終了時: 年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { ringUp(p, GROW * m(s)); },
  onDeath(C, s) { const n = 3 * m(s) * (2 + (C.info(s).ring || 0)); C.friends(s).forEach(t => C.grow(t, n, n)); } }, { sp: 'deer', c: '#c99a66', back: 'leaves' });
U('kumanushi', '森の主', 'mori', 4, 7, 9, { guard: 1, ward: 1 }, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力と体力を${amt(5, 4 * g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = 4 * m(s) * (5 + ringOf(p)); buff(s, n, n); ringUp(p, GROW * m(s)); } }, { sp: 'bear', c: '#6f8f5a', c2: '#b9d6a0', back: 'leaves', e: 'sleepy' });
U('tsuta', 'つたの織り姫', 'mori', 4, 5, 7, {}, (g, u, r) => `ターン終了時: 両隣の味方の攻撃力と体力を${amt(3, 4 * g, r)}ずつ追加する。年輪を${GROW * g}増やす。`, {
  onTurnEnd(g, p, s) { const n = 4 * m(s) * (3 + ringOf(p)); adjOf(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW * m(s)); } }, { sp: 'human', c: '#8a6a4c', h: '#4f8a3c', hat: 'flower', a: '#6fae4a' });
U('oago', '深海の大顎', 'ushio', 4, 8, 12, { venom: 1, guard: 1 }, (g, u, r, x) => `ターン終了時: 「護符」を持つ味方全員の${wvx(x, g)}`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, m(s) * waveA(p), m(s) * waveOf(p)); }); } }, { sp: 'shark', c: '#6f8fb0' });
U('okami', '真珠商の女将', 'ushio', 4, 10, 13, {}, g => `ターン開始時: 「護符」が割れて増える量を、ずっと+${10 * g}/+${10 * g}。`, {
  onTurnStart(g, p, s) { p.wUp = (p.wUp || 0) + 10 * m(s); } }, { sp: 'mer', c: '#f3d6c6', h: '#c05a9a', hat: 'shellhat', item: 'coin' });
U('ooname', '大波乗り', 'ushio', 4, 5, 7, {}, g => `形見: 「護符」のない味方${2 * g}人に「護符」を付与する（左から順に）。`, {
  onDeath(C, s) { C.friends(s).filter(u => !u.ward && holds(u, 'ward')).slice(0, 2 * m(s)).forEach(u => C.give(u, 'ward')); } }, { sp: 'whale', c: '#5f9fd0', back: 'bubbles' });
U('gouka', '業火の将', 'homura', 4, 5, 7, {}, (g, u, r, x) => `味方がくべるたび、味方全員の攻撃力と体力を${amx(x, g, 'coal', { t: 2 })}ずつ追加する。`, {
  onBurn(g, p, s) { const n = 2 * m(s) * coalOf(p); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'imp', c: '#c0392b', hat: 'helm', item: 'sword', a: '#ffd24a' });
U('funka', '噴火獣', 'homura', 4, 4, 6, {}, (g, u, r, x) => `戦闘開始時: ${blastT(x, g, { t: 3 })}。`, {
  onCombatStart(C, s) { C.blast(s, 3 * m(s) * C.nums(s).coal); } }, { sp: 'dragon', c: '#d0553a', back: 'aura' });
U('hanabi', '花火師', 'homura', 4, 5, 6, {}, g => `ターン終了時: 両隣の味方が、「炭」を${g}つずつくべる。`, {
  onTurnEnd(g, p, s) { adjOf(p, s).forEach(u => times(m(s), () => burn(g, p, u, coal(g, p)))); } }, { sp: 'human', c: '#eac6a0', h: '#2f2a3a', hat: 'band', item: 'bomb', outfit: 1, a: '#3a4a8a' });
U('watashi', '冥府の渡し守', 'kage', 4, 4, 5, {}, (g, u, r, x) => `味方が倒れるたび、自分の${shx(x, 4 * g)}`, {
  onAllyDeath(C, s) { const q = C.nums(s), n = 4 * m(s); C.grow(s, n * q.shadeA, n * q.shade); } }, { sp: 'elder', c: '#cfc6de', h: '#8a80a8', hat: 'hood', item: 'spear', outfit: 1, a: '#4a3f6b' });
U('nakime', '泣き女', 'kage', 4, 3, 6, { revive: 1 }, g => `形見: 影が倒れて増える量を、ずっと+${12 * g}/+${12 * g}。`, {
  onDeath(C, s) { C.shade(s, 12 * m(s)); } }, { sp: 'ghost', c: '#c9d6f0', hat: 'flower' });
U('kagemusha', '影武者', 'kage', 4, 7, 8, {}, g => `名乗り: 影が倒れて増える量を、ずっと+${6 * g}/+${6 * g}。`, {
  onPlay(g, p, s) { p.kUp = (p.kUp || 0) + 6 * m(s); } }, { sp: 'human', c: '#4a4458', h: '#2a2438', hat: 'hood', item: 'sword', outfit: 1, a: '#2f2a3a', e: 'glow', blush: 0 });
U('seiza', '星座の導き手', 'hoshi', 4, 8, 10, {}, g => `ターン終了時: 今夜使ったアイテム2種類を${g > 1 ? `、${g}枚ずつ` : ''}控えに加える。`, {
  onTurnEnd(g, p, s) { const L = lastKinds(p); times(m(s), () => L.forEach(i => giveSpell(g, p, i))); } }, { sp: 'owl', c: '#e9dca8', hat: 'witch', item: 'staff', a: '#4a5fa8' });
U('ryusei', '流星の射手', 'hoshi', 4, 8, 9, {}, (g, u, r, x) => `名乗り: アイテム「握り飯」を${g}枚得る。戦闘開始時: ${g === 1 ? '左隣' : '両隣'}の味方に「連撃」を付与し、ずっと${itx(x, 6 * g)}。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); },
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s), n = upItem(C.info(s), 6 * m(s)); (m(s) > 1 ? [a[i - 1], a[i + 1]] : [a[i - 1]]).filter(Boolean).forEach(u => { C.give(u, 'twin', true); C.grow(u, n, n); }); } }, { sp: 'rabbit', c: '#ffeeb8', item: 'bow', hat: 'band', a: '#4a5fa8' });
U('futago', '双子星の姉妹', 'hoshi', 4, 5, 7, { twin: 1 }, g => `名乗り: アイテム「握り飯」を${g}枚得る。毎晩${TWICE}回まで、アイテムが${g + 1}回働く（2回目が効かないアイテムは数えない）。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'human', c: '#f6e6da', h: '#e8ecff', item: 'orb', a: '#4a5cb0' });
U('yose', '寄せ集め隊長', 'all', 4, 3, 3, { guard: 1 }, g => `名乗り: ランダムな技能を${g}つ得る。`, {
  skilled: 1, only: '「かばう」とランダムに得たもの、その「超」', onPlay(g, p, s) { const got = [], me = s.id === 'yose'; times(m(s), () => { const k = pick(g, KW.filter(q => !got.includes(q) && (me ? kwRoom(s, q) : holds(s, q)) && (!s[q] || (SUP[q] && !s[SUP[q]])))); if (k) { got.push(k); if (me) (s.got = s.got || {})[k] = true; endow(s, k); } }); } }, { sp: 'fox', c: '#e8a05a', hat: 'crown', item: 'fan' });
U('oyakata', '鍛冶屋の親方', 'none', 4, 4, 5, {}, g => `名乗り: 他の味方全員の攻撃力と体力を「いちばん弱い味方の攻撃力と体力」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onPlay(g, p, s) { const w = weakOf(p, s); if (!w) return; const a = w.atk * m(s), h = w.hp * m(s); others(p, s).forEach(u => buff(u, a, h)); } }, { sp: 'bear', c: '#8a6a55', hat: 'band', item: 'hammer', a: '#e5484d' });
U('soken', '双剣の用心棒', 'none', 4, 5, 5, { twin: 1 }, g => `戦闘開始時: 味方の技能ひとつにつき、自分の攻撃力と体力を${SOKEN * g}ずつ追加する。`, {
  onCombatStart(C, s) { const k = SOKEN * m(s) * skillsOf(C.side(s.side)); C.buff(s, k, k); } }, { sp: 'dog', c: '#e0d6c8', hat: 'kasa', item: 'sword', mark: 'scar' });

/* ランク5 */
U('seikou', '星鋼の巨兵', 'kiko', 5, 14, 18, { guard: 1 }, (g, u, r, x) => (x && u && u.uid ? `形見: ${heiOf(u, g, 'seikou').join('/')}「かばう」の歯車兵を3体出す。` : `形見: ${g > 1 ? '自分と同じ' : '自分の半分の'}攻撃力と体力で「かばう」を持つ歯車兵を3体出す。`), {
  onDeath(C, s) { const v = heiOf(s.src || s, m(s), 'seikou'); times(3, () => C.summon(s.side, s.idx, 'hei', s.golden, { atk: v[0], hp: v[1] })); } }, { sp: 'golem', c: '#7f8fb0', hat: 'helm', item: 'hammer', mark: 'star', a: '#ffd24a' });
U('gishi', '大からくり技師', 'kiko', 5, 9, 12, {}, g => `毎晩、最初に雇った団員の攻撃力と体力を${1 + (GISHI_X - 1) * g}倍にする。`, {
  onBuy(g, p, s, o) { if (p.bought === 1) { const k = (GISHI_X - 1) * m(s); buff(o, o.atk * k, o.hp * k); } } }, { sp: 'elder', c: '#e6c8a8', h: '#b9c6d3', hat: 'gearhat', item: 'wrench', outfit: 1, a: '#7f97ad' });
U('wakagi', '世界樹の若木', 'mori', 5, 4, 10, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 他の味方全員の攻撃力と体力を${amt(2, 3 * g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = 3 * m(s) * (2 + ringOf(p)); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW * m(s)); } }, { sp: 'tree', c: '#d9b27a', hat: 'halo' });
U('okina', '花咲かの翁', 'mori', 5, 6, 8, {}, g => `舞台にいる味方の「ターン終了時」の力が、それぞれ${g + 1}回働く。ターン終了時: 年輪を${GROW2 * g}増やす。`, {
  onTurnEnd(g, p, s) { ringUp(p, GROW2 * m(s)); } }, { sp: 'elder', c: '#ecd0b0', h: '#ffffff', hat: 'flower', item: 'staff', outfit: 1, a: '#e58fa6' });
U('kaijin', '海神の使い', 'ushio', 5, 7, 9, { ward: 1, venom: 1 }, g => `ターン開始時: ランダムな味方${2 * g}人に「護符」を付与する。ターン終了時: 「護符」が割れて増える量を、ずっと+${10 * g}/+${10 * g}。`, {
  onTurnStart(g, p, s) { times(2 * m(s), () => { const L = p.board.filter(x => holds(x, 'ward')), u = pick(g, L.filter(x => !x.ward)) || pick(g, L.filter(x => !x.ward2)); if (u) endow(u, 'ward'); }); },   // まだ持っていない味方から選び、全員が持っていれば「超護符」にする
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 10 * m(s); } }, { sp: 'mer', c: '#cfe8f0', h: '#2f6fa8', hat: 'crown', item: 'spear', a: '#ffd24a' });
U('banto', '大店の番頭', 'ushio', 5, 7, 9, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${80 * g}/+${80 * g}。`, {
  onPlay(g, p, s) { p.wUp = (p.wUp || 0) + 80 * m(s); } }, { sp: 'seal', c: '#b0c4d4', hat: 'top', item: 'coin', a: '#ffd24a' });
U('hidori', '熾天の火鳥', 'homura', 5, 6, 4, { revive: 1, cleave: 1 }, (g, u, r, x) => `形見: 「全体攻撃」で自分の攻撃力の5分の${g}${x && u && u.uid ? `（今は${fifthOf(u.atk, g)}）` : ''}のダメージ。`, {
  onDeath(C, s) { C.blast(s, fifthOf(s.atk, m(s))); } }, { sp: 'bird', c: '#ff9a3c', a: '#ffe27a', back: 'aura', hat: 'crown' });
U('kisho', '炎の鬼将', 'homura', 5, 7, 9, {}, g => `名乗り: 「炭」を${KISHO * g}つくべる。`, {
  onPlay(g, p, s) { times(KISHO * m(s), () => burn(g, p, s, coal(g, p))); } }, { sp: 'imp', c: '#a8322a', hat: 'crown', item: 'spear', back: 'aura' });
U('yoruou', '夜の王', 'kage', 5, 7, 9, {}, g => `形見: 先に倒れた味方を${2 * g}体、体力を半分にして呼び戻す。`, {
  onDeath(C, s) { const gr = C.grave(s.side); for (let i = 0; i < 2 * m(s) && gr.length; i++) { const d = gr.shift(); C.summon(s.side, s.idx, d.id, d.golden, { atk: d.atk, hp: Math.max(1, Math.ceil((d.src || d).hp / 2)), ward: false, revive: false, got: d.got, guard: d.guard, venom: d.venom, guard2: d.guard2, venom2: d.venom2, twin: d.twin, twin2: d.twin2, cleave: d.cleave, cleave2: d.cleave2, ex: d.ex, src: d.src, parts: d.parts, up: d.up }); } } }, { sp: 'bat', c: '#5a4a8a', hat: 'crown', back: 'cape', a: '#a8322a' });
U('karitori', '刈り取りの影', 'kage', 5, 6, 7, { venom: 1 }, (g, u, r, x) => `味方が敵を倒すたび、味方全員の${shx(x, 3 * g)}`, {
  onAllyKill(C, s) { const q = C.nums(s), n = 3 * m(s); C.side(s.side).forEach(t => { if (t.hp > 0) C.grow(t, n * q.shadeA, n * q.shade); }); } }, { sp: 'ghost', c: '#3f3a55', hat: 'hood', item: 'pick', a: '#2a2438', blush: 0 });
U('furashi', '星降らしの巫女', 'hoshi', 5, 8, 12, {}, g => `名乗り: ランダムなアイテムを${3 * g}枚得る。`, {
  onPlay(g, p, s) { times(3 * m(s), () => giveSpell(g, p, randomSpell(g, p.rank, p))); } }, { sp: 'human', c: '#f6e0cc', h: '#f4d35e', hat: 'halo', item: 'orb', outfit: 1, a: '#f6ecd6', back: 'stars' });
U('hokuto', '北斗の剣士', 'hoshi', 5, 11, 12, { twin: 1 }, g => `名乗り: アイテムを${g}枚得る。アイテムで上がる攻撃力と体力を、今の${X(POLAR * g)}倍にする。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, p.rank, p))); addItemUp(p, pct(100 + (p.itemUp || 0), POLAR * m(s))); } }, { sp: 'starkid', c: '#ffe9a0', item: 'sword', hat: 'band', a: '#3a4a8a' });
U('kensei', '白銀の剣聖', 'all', 5, 12, 8, { twin: 1 }, g => `攻撃するたび、自分の攻撃力をずっと今の${X(EDGE * g)}倍にする。`, {
  skilled: 1, only: '「連撃」と「超連撃」', onAllyAttack(C, s, a) { if (a !== s) return; const r = EDGE * m(s), n = pct((s.src || s).atk, r), q = pct(s.atk, r) - n; if (n > 0) C.grow(s, n, 0); if (q > 0) C.buff(s, q, 0); } }, { sp: 'cat', c: '#f1f1f5', hat: 'helm', item: 'sword', a: '#3fa7d6' });
U('yakusha', '千両役者', 'all', 5, 10, 12, {}, () => '戦闘時に付与される効果はずっと付与される。', {
   }, { sp: 'fox', c: '#f6ecd6', c2: '#ffffff', item: 'fan', hat: 'crown', mark: 'scar' });

/* ランク6 */
U('shiro', '天守のからくり城', 'kiko', 6, 11, 13, { guard: 1 }, (g, u) => { const R = Math.min(COMP_MAX, g * rate('shiro', u)); return `機巧が合体するたび、素材にした団員の攻撃力と体力の${R / 100}倍を、味方全員に追加${R >= COMP_MAX ? 'する。' : 'し、これを強化する。'}`; }, {
  onMerge(g, p, s, t, f) { const x = castleOf(s, f); p.board.forEach(u => buff(u, x.a, x.h)); upped(s); } }, { sp: 'golem', c: '#6f7f9a', hat: 'crown', item: 'shield', back: 'gear', a: '#e5484d' });
U('eikyu', '永久機関', 'kiko', 6, 6, 7, {}, (g, u) => { const R = Math.min(topId('eikyu'), g * rate('eikyu', u)); return `ターン終了時: いちばん右の味方に「かばう」を付与し、攻撃力と体力を今の${X(R)}倍${thenUp(R, topId('eikyu'))}`; }, {
  onTurnEnd(g, p, s) { const t = p.board[p.board.length - 1]; if (t) { endow(t, 'guard'); swell(t, rate('eikyu', s) * m(s), 0, 0, 'eikyu'); } upped(s); } }, { sp: 'robot', c: '#e9d79a', hat: 'halo', item: 'orb', back: 'gear', a: '#3fa7d6' });
U('sennen', '千年の世界樹', 'mori', 6, 8, 13, {}, (g, u, r) => { const R = Math.min(topId('sennen'), g * (rate('sennen', u) + Math.floor((r || 0) * SAP))); return `「土中育成」を持つ。ターン終了時: 控えの団員と舞台の森霊の攻撃力と体力を今の${X(R)}倍${r === undefined ? `（年輪が1たまるごとに+${g * SAP / 100}倍）` : ''}${thenUp(R, topId('sennen'))}控えにいても働く。`; }, {
  rest: 1, sky: 1, onTurnEnd(g, p, s) { skyOf(p).forEach(u => swell(u, m(s) * rateOf('sennen', s, p), 4 * m(s), 4 * m(s), 'sennen')); upped(s); } }, { sp: 'tree', c: '#b98f5a', hat: 'crown', back: 'leaves' });
U('daiseirei', '森の大精霊', 'mori', 6, 9, 10, {}, (g, u, r) => { const R = Math.min(topId('daiseirei'), g * (rate('daiseirei', u) + Math.floor((r || 0) * SAP))); return `形見: 他の団員の攻撃力と体力を、ずっと今の${X(R)}倍${r === undefined ? `（年輪が1たまるごとに+${g * SAP / 100}倍）` : ''}${thenUp(R, topId('daiseirei'))}`; }, {
  onDeath(C, s) { const L = C.friends(s), n = rateOf('daiseirei', s, C.info(s)) * m(s); L.forEach(t => C.swell(t, n, 0, 'daiseirei')); C.swellHand(s, n, 'daiseirei'); upped(s); } }, { sp: 'deer', c: '#e9f3d6', hat: 'halo', back: 'leaves' });
U('daio', '海の大王', 'ushio', 6, 10, 11, {}, (g, u) => `戦闘開始時: ${g === 1 ? '「護符」のない味方4人に「護符」を付与する（左から順に）。' : '「護符」のない味方全員に「護符」を付与する。'}「護符」を持つ味方全員の攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('daio', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('daio', u)))}`, {
  onCombatStart(C, s) { fromLeft(C, s.side, 'ward', 4 * m(s)); C.side(s.side).forEach(u => { if (u.ward) C.swell(u, rate('daio', s) * m(s), 3 * m(s), 'daio'); }); upped(s); } }, { sp: 'whale', c: '#3f7fc0', hat: 'crown', item: 'spear', back: 'bubbles' });
U('shinen', '深淵の大だこ', 'ushio', 6, 6, 9, { venom: 1 }, g => `戦闘開始時: ${g === 1 ? '「腐食」のない味方5人に「腐食」を付与する（左から順に）。' : '味方全員に「腐食」を付与する。'}ターン終了時: 「護符」が割れて増える量を、ずっと+${20 * g}/+${20 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 20 * m(s); },
  onCombatStart(C, s) { if (m(s) === 1) fromLeft(C, s.side, 'venom', 5); else C.side(s.side).slice().forEach(u => C.give(u, 'venom', true)); } }, { sp: 'octo', c: '#5a4a8a', hat: 'crown', e: 'angry' });
U('dairyu', '大噴火の竜', 'homura', 6, 8, 6, { cleave: 1 }, (g, u, r, x) => `味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { t: DRAGON_T })}ずつ追加し、今の${X(Math.min(DRAGON_MAX, g * rate('dairyu', u)))}倍${thenUp(g * rate('dairyu', u), DRAGON_MAX)}`, {
  onBurn(g, p, s) { const n = DRAGON_T * m(s) * coalOf(p); buff(s, n, n); swell(s, rate('dairyu', s) * m(s), 0, 0, 'dairyu'); upped(s); } }, { sp: 'dragon', c: '#b0302a', hat: 'crown', back: 'aura' });
U('entei', '不滅の炎帝', 'homura', 6, 4, 5, { revive: 1 }, g => `焔族の味方が攻撃するたび、その攻撃力と同じダメージの「全体攻撃」（1戦に${g}回まで）。焔族が${BOND[0]}人以上なら「腐食」も付く。`, {
  onAllyAttack(C, s, a) { if (isC(a, 'homura') && (s.shots || 0) < m(s)) { s.shots = (s.shots || 0) + 1; C.blast(s, a.atk, (C.info(s).bh || 1) > 1); } } }, { sp: 'flame', c: '#ff5a3c', hat: 'crown', item: 'staff', a: '#ffe27a' });
U('tokoyo', '常夜の女王', 'kage', 6, 8, 10, {}, (g, u) => `戦闘開始時: 「怨恨」のない味方${3 * g}人に「怨恨」を付与する（左から順に）。味方が「怨恨」で復活するたび、その攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('tokoyo', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('tokoyo', u)))}既に「怨恨」を持っている場合には「超怨恨」（更に1回追加で復活する）を付与する。`, {
  onCombatStart(C, s) { const L = C.side(s.side).filter(u => u.revive && !u.rise2); fromLeft(C, s.side, 'revive', 3 * m(s), s); L.forEach(u => C.rise2(u)); },
  onAllyRise(C, s, t) { C.swell(t, rate('tokoyo', s) * m(s), 3 * m(s), 'tokoyo'); upped(s); } }, { sp: 'ghost', c: '#e6dcf5', hat: 'crown', item: 'staff', a: '#6f55ad' });
U('tamakui', '魂喰らい', 'kage', 6, 7, 8, { venom: 1, revive: 1, rise2: 1 }, (g, u) => `味方が倒れるたび、味方全員の攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('tamakui', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('tamakui', u)))}`, {
  onAllyDeath(C, s) { C.side(s.side).forEach(t => { if (t.hp > 0) C.swell(t, rate('tamakui', s) * m(s), 2 * m(s), 'tamakui'); }); upped(s); } }, { sp: 'bat', c: '#3a2f55', hat: 'hood', e: 'glow', m: 'teeth', a: '#2a2438', blush: 0 });
U('kenja', '銀河の大賢者', 'hoshi', 6, 5, 8, {}, (g, u) => `ターン開始時: アイテムを${2 * g}枚得る。アイテムで上がる攻撃力と体力を、今の${X(g * rate('kenja', u))}倍にし、これを強化する。`, {
  onTurnStart(g, p, s) { times(2 * m(s), () => giveSpell(g, p, randomSpell(g, p.rank, p))); addItemUp(p, pct(100 + (p.itemUp || 0), rate('kenja', s) * m(s))); upped(s); } }, { sp: 'elder', c: '#e9d6c0', h: '#c9c0f0', hat: 'witch', item: 'staff', outfit: 1, a: '#2f2a6b', back: 'stars' });
U('suisei', '彗星の騎士', 'hoshi', 6, 9, 8, { twin: 1, ward: 1 }, g => `ターン開始時: アイテムを${4 * g}枚得る。ほかの味方にアイテムを使うと、この団員にも同じ効果が${g === 2 ? '2回' : ''}働く（「写し絵」のほか）。`, {
  onTurnStart(g, p, s) { times(4 * m(s), () => giveSpell(g, p, randomSpell(g, p.rank, p))); } }, { sp: 'starkid', c: '#bfe6ff', hat: 'helm', item: 'spear', a: '#ffd24a' });
U('dancho', '伝説の旅団長', 'all', 6, 8, 10, {}, (g, u) => `戦闘開始時: 左から1番目と2番目の味方に「連撃」を付与し、攻撃力と体力を今の${X(Math.min(COMP_MAX, g * rate('dancho', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('dancho', u)))}`, {
  onCombatStart(C, s) { const r = Math.min(COMP_MAX, rate('dancho', s) * m(s)); C.side(s.side).filter(u => u.hp > 0).slice(0, 2).forEach(u => { C.give(u, 'twin', true); C.buff(u, pct(u.atk, r), pct(u.hp, r)); }); upped(s); } }, { sp: 'bear', c: '#d9a05a', hat: 'crown', item: 'sword', back: 'cape', a: '#a8322a' });
U('maneki', '金の招き猫', 'all', 6, 6, 9, {}, (g, u) => `ターン開始時: コイン+${2 * g}枚。団員を雇うたび、味方全員の攻撃力と体力を今の${X(Math.min(COMP_MAX, g * rate('maneki', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('maneki', u)))}`, {
  onTurnStart(g, p, s) { p.gold += 2 * m(s); },
  onBuy(g, p, s) { p.board.forEach(u => swell(u, rate('maneki', s) * m(s), m(s), m(s), 'maneki')); upped(s); } }, { sp: 'cat', c: '#ffd24a', c2: '#fff1b8', item: 'coin', hat: 'halo', e: 'happy' });

/* どの団員の力が、どの数といっしょに大きくなるか（札の注釈と、詳しいルールに出す） */
const COALERS = ['hinoko', 'haikaburi', 'taimatsu', 'yogan', 'bakuchiku', 'gouka', 'funka', 'dairyu'], WAVERS = ['oago'], SHADERS = ['watashi', 'karitori'];
const TSUMUGI = 50, SUNA = 50;   // 糸紡ぎのツムギ（攻撃力）と、星の砂（攻撃力と体力）が増やす%（ご指定 2027-01-02）
const SOKEN = 50;   // 双剣の用心棒が、味方の技能1つにつき増やす数（ご指定 2026-12-28）
const MKERS = ['zenmai', 'haihin'], ITEMERS = ['hoshikuzu', 'odorite', 'inseki', 'ryusei'], RANKERS = ['yojinbo', 'deshi'];
const BUYABLE = Object.keys(D).filter(id => !D[id].token);

/* ---------- アイテム ---------- */
/* 関所: 使った人の出店に、そのランクの団員が、対戦が終わるまで現れなくなる */
const GATE_COST = [2, 3];
const gateItem = (name, cost, rank, tiers) => ({ name: name, cost: cost, rank: rank, target: null, gate: tiers, text: `この対戦が終わるまで、自分の出店にランク${tiers.join('と')}の団員が現れなくなる。`,
  fx(g, p) { p.gate = p.gate || {}; tiers.forEach(t => { p.gate[t] = 1; }); } });
const gated = (p, t) => !!(p.gate && p.gate[t]);
const gateDone = (p, sid) => { const s = SPELLS[sid]; return !!s.gate && s.gate.every(t => gated(p, t)); };
const gateHeld = (p, sid) => !!SPELLS[sid].gate && (gateDone(p, sid) || p.spell === sid || p.hand.some(c => c.sp === sid));   // もう働いているか、持っている関所は、重ねて出さない
const SPELLS = {
  onigiri:   { name: '握り飯', cost: 1, rank: 1, target: 'ally', text: '団員1人に+2/+2。', fx(g, p, t) { buff(t, upItem(p, 2), upItem(p, 2)); } },
  toishi:    { name: '研ぎ石', cost: 1, rank: 1, target: 'ally', text: '団員1人に攻撃力+3。', fx(g, p, t) { buff(t, upItem(p, 3), 0); } },
  kinotate:  { name: '木の盾', cost: 1, rank: 1, target: 'ally', text: '団員1人に体力+1と「かばう」を付与する。', fx(g, p, t) { buff(t, 0, upItem(p, 1)); endow(t, 'guard'); } },
  hesokuri:  { name: 'へそくり', cost: 1, rank: 1, target: null, text: '次の夜、コインを2枚多く得る。', fx(g, p) { p.nextGold += 2; } },
  omamori:   { name: 'お守り札', cost: 3, rank: 2, target: 'ally', text: '団員1人に「護符」を付与する。', kw: 'ward', ok: t => holds(t, 'ward'), fx(g, p, t) { endow(t, 'ward'); } },
  kubiwa:    { name: '番犬の首輪', cost: 1, rank: 2, target: 'ally', text: '団員1人に体力+3と「かばう」を付与する。', fx(g, p, t) { buff(t, 0, upItem(p, 3)); endow(t, 'guard'); } },
  yobisuzu:  { name: '呼び込みの鈴', cost: 2, rank: 2, target: null, text: '出店の団員を入れ替える。舞台でいちばん多い種族だけが並ぶ。', fx(g, p) {
    const c = mainClan(p), L = BUYABLE.filter(id => D[id].clan !== c && c); rollShop(g, p, false, true, L); } },
  nefuda:    { name: '値札はがし', cost: 2, rank: 2, target: null, text: '今夜、次に雇う団員1人が無料になる。', fx(g, p) { p.freeBuy++; } },
  ozara:     { name: '宴の大皿', cost: 2, rank: 2, target: null, text: '味方全員に+1/+1。', fx(g, p) { p.board.forEach(u => buff(u, upItem(p, 1), upItem(p, 1))); } },
  hoshisuna: { name: '星の砂', cost: 2, rank: 3, target: 'ally', text: '団員1人の攻撃力・体力を1.5倍にする。', fx(g, p, t) { buff(t, pct(t.atk, SUNA), pct(t.hp, SUNA)); } },
  shippo:    { name: '変化の七宝', cost: 4, rank: 3, target: null, text: 'ランダムな7つのアイテムから1つを選ぶと、そのアイテムに変化する（出店のランクまで）。', fx(g, p) { offerItems(g, p); } },
  hane:      { name: '火鳥の羽', cost: 3, rank: 4, target: 'ally', text: '団員1人に「怨恨」を付与する。', kw: 'revive', ok: t => holds(t, 'revive'), fx(g, p, t) { endow(t, 'revive'); } },
  utsushie:  { name: '写し絵', cost: 5, rank: 4, target: 'ally', text: '選んだ団員と同じ団員を1人、控えに加える（「極」は選べない）。',
    ok(t) { return !t.golden && (!D[t.id].token || t.id === 'sumi'); },
    fx(g, p, t) { if (g.pool[t.id] > 0) g.pool[t.id]--; take(g, p, fresh(g, p, t.id)); checkTriple(g, p); } },
  ryuhige:   { name: '龍のひげ', cost: 3, rank: 4, target: 'ally', text: '団員1人に+10/+10。', fx(g, p, t) { buff(t, upItem(p, 10), upItem(p, 10)); } },
  waraji:    { name: '疾風の草鞋', cost: 3, rank: 5, target: 'ally', text: '団員1人に「連撃」を付与する。', kw: 'twin', ok: t => holds(t, 'twin'), fx(g, p, t) { endow(t, 'twin'); } },
  dokubin:   { name: '腐食の小瓶', cost: 4, rank: 5, target: 'ally', text: '団員1人に「腐食」を付与する。', kw: 'venom', ok: t => holds(t, 'venom'), fx(g, p, t) { endow(t, 'venom'); } },
  senryo:    { name: '千両箱', cost: 3, rank: 5, target: null, text: '味方全員に+2/+2。', fx(g, p) { p.board.forEach(u => buff(u, upItem(p, 2), upItem(p, 2))); } },
  shokyu:    gateItem('初級関所', GATE_COST[0], 2, [1]),
  chukyu:    gateItem('中級関所', GATE_COST[1], 4, [2, 3])
};
const SPELL_IDS = Object.keys(SPELLS);

/* ---------- 禁止カード ---------- */
/* 禁止カードの重さ。対戦で測って、どの1枚が入っても、いちばん難しい難易度で優勝できる数にした */
const BAN_RANK = 5, BAN_BUY = 2, BAN_ROLL = 2, BAN_PAY = { item: 2, clan: 2, buy: 2 };
const banMore = k => `代わりに、毎晩のコインが${BAN_PAY[k]}枚多い。`;
const BANS = {
  captain: { name: '団長の力', text: '団長の力が働かない。代わりに、体力50で始める。' },
  item:    { name: 'アイテム', text: 'アイテムが並ばず、得ることもできない。' + banMore('item') },
  reroll:  { name: '入れ替え', text: `出店を毎夜${BAN_ROLL}回までしか入れ替えられない。` },
  kiwami:  { name: '極', text: '同じ団員が3人そろっても「極」にならない。' },
  rank:    { name: '高いランク', text: `出店のランクは${BAN_RANK}までしか上がらない。` },
  seat:    { name: '大所帯', text: '舞台に置けるのは6人まで。' },
  first:   { name: '一番乗り', text: '戦いが始まると、いちばん左の団員がすぐ倒れる（「形見」「怨恨」は働く）。' },
  clan:    { name: '推しの種族', text: '舞台でいちばん多い種族が、出店に並ばない。' + banMore('clan') },
  same:    { name: '結束', text: '同じ種族がそろっても、種族の力が強くならない。' },
  buy:     { name: 'まとめ買い', text: `1夜に雇える団員は${BAN_BUY}人まで。` + banMore('buy') },
  onplay:  { name: '名乗り', text: '「名乗り」が働かない。' },
  hand:    { name: 'ため込み', text: '控えに持てるのは3枚まで。' }
};
const ban = (p, k) => !!(p.ban && p.ban[k]);
const banPay = p => Object.keys(BAN_PAY).reduce((n, k) => n + (ban(p, k) ? BAN_PAY[k] : 0), 0);   // 禁止カードの代わりに、毎晩多くもらえるコイン
const rollLeft = p => (ban(p, 'reroll') ? Math.max(0, BAN_ROLL - (p.rolled || 0)) : 99), rollFull = p => rollLeft(p) < 1;   // 今夜あと何回入れ替えられるか
const buyFull = p => ban(p, 'buy') && (p.bought || 0) >= BAN_BUY;   // もう今夜は雇えない
/* ---------- 物語 ---------- */
const BOSSES = {   // 物語だけに出る相手。団長には選べない
  daiseirei: { name: '森の大精霊', clan: 'mori', text: 'ターン終了時、自分の団員全員の体力を「出店のランク」だけ追加する。' },
  eikyu:     { name: '永久機関', clan: 'kiko', text: '戦闘開始時、自分のいちばん右の団員に「かばう」と「護符」を付与する。' },
  daio:      { name: '海の大王', clan: 'ushio', text: '戦闘開始時、相手のいちばん左の団員の攻撃力を半分にする。' },
  entei:     { name: '不滅の炎帝', clan: 'homura', text: '戦闘開始時、相手全員に「出店のランク×2」のダメージ。' },
  kenja:     { name: '銀河の大賢者', clan: 'hoshi', text: '戦闘開始時、自分のいちばん左の団員に「連撃」を付与する。' },
  tamakui:   { name: '魂喰らい', clan: 'kage', text: '戦闘開始時、相手のいちばん体力の低い団員1人を倒す（「形見」「怨恨」は働く）。' },
  tokoyo:    { name: '常夜の女王', clan: 'kage', text: '戦闘開始時、相手全員の体力を25%減らす。' }
};
const capOf = id => CAPTAINS[id] || BOSSES[id];
const LANDS = {   // 土地のきまり。全員にかかる（仲間の加勢だけは、あなただけ）
  ring:   { name: '森の恵み', text: '全員、ターン終了時に「年輪」が1増える。' },
  parts:  { name: '部品の配達', text: '全員、毎晩アイテムを1枚得る。' },
  tide:   { name: '満ち潮', text: '全員、毎晩の入れ替えが2回無料。' },
  spark:  { name: '火山の灰', text: '全員、毎晩「炭」を1つ得る。焔族にくべるか、売ってコインにできる。' },
  meteor: { name: '流れ星の夜', text: '戦闘開始時、全員のいちばん右の団員に「連撃」を付与する（もう持っていれば、その左）。' },
  shade:  { name: '影踏み', text: '戦いが始まると、全員のいちばん左の団員がすぐ倒れる（「形見」「怨恨」は働く）。' },
  allies: { name: '仲間の加勢', text: 'あなただけ、2夜ごとに、仲間が団員を1人連れてくる。舞台でいちばん多い種族から選ばれる。' }
};
const GIFTS = {   // お土産。章をこえて1つだけ持っていける
  ha:     { name: '世界樹の葉', text: 'ターン終了時、自分の団員全員の攻撃力と体力を1ずつ追加する。' },
  kagi:   { name: 'ぜんまいの鍵', text: '第1夜に、ランク2の団員を1人得る。' },
  kobin:  { name: '潮の小びん', text: '毎晩、最初の入れ替えが2回無料。' },
  tane:   { name: '炎のかけら', text: '第4夜と第8夜に、コインを4枚多く得る。' },
  hoshi:  { name: '星くずの袋', text: '2夜ごとに、アイテムを1枚得る。' },
  suzu:   { name: '影の鈴', text: '1度だけ、体力が0になっても10で持ちこたえる。' },
  asahi:  { name: '朝の光', text: '毎晩、コインを1枚多く得る。' }
};
const TALES = [   // hp: 全員の体力。boss: ボスの体力。foe: 第3夜から、相手のコインの増減（each夜ごと）
  { land: 'ring',   clans: ['mori', 'kiko', 'ushio'],    foes: ['gon', 'asa'],       boss: 'daiseirei', gift: 'ha',    hp: 30, bossHp: 30, foe: -4, each: 1 },
  { land: 'parts',  clans: ['kiko', 'ushio', 'hoshi'],   foes: ['hagane', 'dai'],    boss: 'eikyu',     gift: 'kagi',  hp: 30, bossHp: 26, foe: -4, each: 1 },
  { land: 'tide',   clans: ['ushio', 'homura', 'mori'],  foes: ['zeni', 'raiden'],   boss: 'daio',      gift: 'kobin', hp: 30, bossHp: 30, foe: -5, each: 2 },
  { land: 'spark',  clans: ['homura', 'kiko', 'kage'],   foes: ['kagari', 'mari'],   boss: 'entei',     gift: 'tane',  hp: 30, bossHp: 32, foe: -4, each: 2 },
  { land: 'meteor', clans: ['hoshi', 'kage', 'mori'],    foes: ['roku', 'tsumugi'],  boss: 'kenja',     gift: 'hoshi', hp: 30, bossHp: 30, foe: -2, each: 2 },
  { land: 'shade',  clans: ['kage', 'homura', 'hoshi'],  foes: ['kiri', 'yami'],     boss: 'tamakui',   gift: 'suzu',  hp: 30, bossHp: 42, foe: -2, each: 2 },
  { land: 'allies', clans: RACES,                         foes: ['hina', 'tome'],     boss: 'tokoyo',    gift: 'asahi', hp: 30, bossHp: 52, foe: 2, each: 1 }
];
const CHEER_MAX = 2;   // 応援: 負けるたびに、次の挑戦で毎晩のコインが1枚多くなる
function taleSetup(g, o) {
  const t = TALES[o.ch]; g.tale = { ch: o.ch, gift: o.gift || null, cheer: Math.min(CHEER_MAX, o.cheer || 0) };
  BUYABLE.forEach(id => { const c = D[id].clan; if (c !== 'none' && c !== 'all' && !t.clans.includes(c)) g.pool[id] = 0; });
  g.players.forEach((p, i) => {
    p.land = t.land; p.hp = i === 3 ? t.bossHp : i === 0 || p.cap === 'gon' ? taleHp(o.ch, p.cap) : t.hp; p.lean = pick(g, t.clans);
    if (i === 3) { p.lock = BOSSES[t.boss].clan; p.lean = p.lock; }
    if (i === 0) { p.gift = g.tale.gift; p.cheer = g.tale.cheer; }
    p.maxHp = p.hp;
  });
}
function taleNight(g, p) {   // 夜の始まりに、きまりとお土産で届くもの
  const got = [], say = (who, f) => { const n = p.hand.length; f(); const c = p.hand[p.hand.length - 1]; if (p.hand.length > n) got.push([who, c.sp ? SPELLS[c.sp].name : D[c.id].name]); };
  if (p.land === 'parts') say(LANDS.parts.name, () => giveSpell(g, p, randomSpell(g, p.rank, p)));
  if (p.land === 'spark') say(LANDS.spark.name, () => giveCoal(g, p));
  if (p.land === 'allies' && p.idx === 0 && g.turn % 2 === 0) say(LANDS.allies.name, () => gainMain(g, p));
  if (p.gift === 'kagi' && g.turn === 1) say(GIFTS.kagi.name, () => gainUnit(g, p, pick(g, BUYABLE.filter(id => D[id].tier === 2 && g.pool[id] > 0))));
  if (p.gift === 'hoshi' && g.turn % 2 === 0) say(GIFTS.hoshi.name, () => giveSpell(g, p, randomSpell(g, p.rank, p)));
  checkTriple(g, p); if (p.idx === 0) p.came = got;
}
const taleGold = (g, p) => (p.cheer || 0) + (p.gift === 'asahi' ? 1 : 0) + (p.gift === 'tane' && (g.turn === 4 || g.turn === 8) ? 4 : 0);

const pw = p => (ban(p, 'captain') ? null : p.cap);          // 働いている団長の力
const handMax = p => (ban(p, 'hand') ? 3 : MAX_HAND);
const boardMax = p => (ban(p, 'seat') ? 6 : MAX_BOARD);
const rankMax = p => (ban(p, 'rank') ? BAN_RANK : MAX_RANK);
const canPlay = () => true;
const SAME_NG = '「同じ種族 禁止」のため、同じ種族は舞台に2人までです';
const BAN_SHOP = ['item', 'reroll', 'rank', 'clan', 'buy'];   // 出店の買い方をしばる札。重なると勝てなくなるので、合わせて1枚まで
function drawBans(seed, n) { const g = { rs: (seed ^ 0x5bd1e995) | 0 || 1 }; let shop = 0; return shuffle(g, Object.keys(BANS)).filter(k => !BAN_SHOP.includes(k) || !shop++).slice(0, n); }
function offerItems(g, p) {   // 変化の七宝。2回働くときは、続けてもう1度選ぶ
  const L = SPELL_IDS.filter(id => id !== 'shippo' && SPELLS[id].rank <= Math.max(2, p.rank) && !SPELLS[id].gate), o = [];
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
/* 1回のダメージ。腐食は今の体力の半分を足す（超腐食は4分の3）。「かばう」は、敵に攻撃されたとき（foe）だけ、攻撃のダメージを半分にする。腐食の分は、半分にならない（ご指定 2026-12-28） */
function dmgOf(t, amt, src, hit, acid, foe) {
  const bite = src && (acid || (src.venom && hit)) && t.hp > 0 ? Math.ceil(t.hp * (src.venom2 && hit ? .75 : .5)) : 0;
  const half = !!(t.guard && foe);
  return { amt: (half ? Math.ceil(amt / 2) : amt) + bite, bite: bite, half: half };
}
/* a が t を攻撃したらどうなるか（力で変わる分は入れない） */
const fromLeft = (C, side, k, n, self) => C.side(side).filter(u => u !== self && !u[k] && may(u, k) && u.hp > 0).slice(0, n).forEach(u => C.give(u, k, true));   // 左から順に、まだ持っていない n人へ（「戦闘開始時」の力と団長の力だけが使う）
function forecast(a, t, first) {
  const blk = x => x.ward, g = blk(t, a) ? 0 : dmgOf(t, a.atk, a, true, false, true).amt, k = first || t.atk <= 0 || blk(a, t) ? 0 : dmgOf(a, t.atk, t, true).amt;
  return { give: g, take: k, half: !!t.guard, ward: blk(t, a), kill: g >= t.hp, lose: k >= a.hp, left: Math.max(0, t.hp - g) };
}
/* だれを攻撃するか: 倒せるか・倒されるか・相手の怖さで点を付ける。強さを測るときに、マニュアルで戦う人の代わり（p.aims）だけが使う。ゲームのコンピューターは使わず、いつも自動（くじ）で戦う */
const AIM = { kill: 1.31, rise: 0.238, hurt: -0.083, ward: 0.091, waste: 0.106, lose: 1.884, tail: -0.497, live: -0.179 };
const dread = u => u.atk * (1 + (u.twin2 ? 1.6 : u.twin ? .8 : 0) + (u.cleave2 ? 1.8 : u.cleave ? .6 : 0)) * (u.venom2 ? 1.45 : u.venom ? 1.3 : 1) + u.hp * .6;
function takeAim(a, can, first, w) {
  let b = null, bs = -1e99; const me = dread(a);
  can.forEach(t => {
    const f = forecast(a, t, first), v = dread(t); let s = f.kill ? v * (t.revive ? w.rise : w.kill) - v * (D[t.id].onDeath ? w.tail : 0) - Math.max(0, Math.min(3, f.give / t.hp - 1)) * v * w.waste * .33 : f.ward ? v * w.ward - me * w.waste : v * w.hurt * f.give / t.hp;
    if (f.lose) s -= me * w.lose * (a.revive ? w.rise : 1); else if (!first) s += v * w.live * (t.atk > 0 ? 1 : 0);
    if (s > bs) { bs = s; b = t; }
  });
  return b;
}
function combat(boardA, boardB, rnd, log, opts) {
  opts = opts || {};
  let n = 0, depth = 0;
  const events = [];
  let hits = [], buffs = [], strike = false, scorch = false, back = false;   // back: 自分から攻撃した団員が、反撃を受けるとき
  //   // strike: 攻撃（と打ち返し）のダメージ。力のダメージでは、腐食は働かない。scorch: 全体攻撃のあいだ
  const loot = [0, 0], rise = [0, 0], riseA = [0, 0], riseW = [0, 0], riseWA = [0, 0];
  const hands = opts.hands || [], handUp = [0, 0];   // 控えの札（森の大精霊）と、そこで強くなった人数
  const info = [Object.assign({}, opts.A), Object.assign({}, opts.B)];   // その旅団の、出店に並ぶ機巧の強化（mk）・くべた数（burnt）・今夜使ったアイテムの数（used）
  const sides = [{ units: [], grave: [], next: 0 }, { units: [], grave: [], next: 0 }];
  [boardA, boardB].forEach((b, si) => {
    b.forEach(u => {
      const c = { uid: 'c' + (n++), id: u.id, atk: u.atk, hp: u.hp, golden: !!u.golden, side: si, src: u, dead: false, killer: null, had: !!u.ward, had2: !!u.ward2 };
      KW.forEach(k => { c[k] = !!u[k]; }); SUPS.forEach(k => { if (u[k]) c[k] = true; }); if (u.rise2) c.rise2 = true; if (u.got) c.got = u.got; if (u.parts) c.parts = u.parts; if (u.up) c.up = u.up; if (u.ex) c.ex = u.ex;
      sides[si].units.push(c);
    });
  });
  const stay = sides.map(x => x.units.some(u => hasId(u, 'yakusha')));   // 千両役者が舞台にいる側
  const keepKw = (u, k, free) => { const b = u.src; if (!stay[u.side] || !b || b[k] || (SUPB[k] ? !b[SUPB[k]] : !(free ? may : holds)(b, k))) return false; if (free) exAdd(b, k); else b[k] = true; return true; };   // 付いた技能を、本物の団員にも付ける
  const view = u => { const v = { uid: u.uid, id: u.id, atk: u.atk, hp: u.hp, golden: u.golden }; KW.forEach(k => { v[k] = u[k]; }); SUPS.forEach(k => { if (u[k]) v[k] = true; }); if (u.rise2) v.rise2 = true; if (u.got) v.got = u.got; if (u.parts) v.parts = u.parts; if (u.up) v.up = u.up; return v; };
  const snap = () => [sides[0].units.map(view), sides[1].units.map(view)];
  const ev = e => { if (log) events.push(e); };
  const flush = () => { if (hits.length || buffs.length) { ev({ t: 'hit', hits: hits, buffs: buffs, boards: log ? snap() : null }); hits = []; buffs = []; } };
  const live = u => !u.dead && u.hp > 0;

  /* 超かばう: 敵全員へのダメージを打ち消して、1人で受ける。2人いるときは、左の団員 */
  const cover = L => { const c = L.find(t => t.guard2); if (!c) return L; if (log) buffs.push({ uid: c.uid, kw: 'guard2', cover: 1 }); return [c]; };

  const cut = (u, v, n) => { const t = info[u.side].top; return t && n > 0 ? Math.max(0, Math.min(n, t - v)) : n; };   // 上限のある相手は、上限までの分だけ増える
  const C = {
    cover: L => cover(L),   // 超かばうの団員がいれば、その1人だけ
    rnd: arr => (arr.length ? arr[Math.floor(rnd() * arr.length)] : null),
    side: si => sides[si].units,
    foes: u => sides[1 - u.side].units.filter(live),
    friends: u => sides[u.side].units.filter(x => x !== u && live(x)),
    grave: si => sides[si].grave,
    deal: (t, amt, s) => { const o = strike; strike = false; deal(t, amt, s); strike = o; },
    blast(s, n, acid) {   // 焔族: 敵全員に同時にダメージ
      let L = C.foes(s); const o = strike, o2 = scorch; if (!L.length || n <= 0) return;
      L = cover(L); ev({ t: 'blast', uid: s.uid, acid: !!acid, cover: L[0].guard2 ? L[0].uid : undefined }); strike = false; scorch = true; L.forEach(t => deal(t, n, s, acid)); scorch = o2; strike = o;
    },
    info: u => info[u.side],
    nums: u => { const i = info[u.side]; return { coal: coalOf(i), wave: WAVE + (i.wu || 0), waveA: WAVE + (i.wu || 0) + (i.wa || 0), shade: SHADE + (i.ku || 0), shadeA: SHADE + (i.ku || 0) + (i.ka || 0), rank: i.rank || 1 }; },
    wave(u, a, h = a) { const i = info[u.side]; i.wu = (i.wu || 0) + h; i.wa = (i.wa || 0) + a - h; riseW[u.side] += h; riseWA[u.side] += a - h; if (log) buffs.push({ uid: u.uid, say: h ? `潮の力 +${h}` : `潮の力 攻撃+${a}` }); },   // 潮の力で増える量を、ずっと大きくする
    shade(u, a, h = a) { const i = info[u.side]; i.ku = (i.ku || 0) + h; i.ka = (i.ka || 0) + a - h; rise[u.side] += h; riseA[u.side] += a - h; if (log) buffs.push({ uid: u.uid, say: h ? `影の力 +${h}` : `影の力 攻撃+${a}` }); },   // 影の力で増える量が、ずっと大きくなる
    fell(u) { u.hp = 0; },
    loot(u, top) { if ((u.loot || 0) < (top || 2) * m(u)) { u.loot = (u.loot || 0) + 1; loot[u.side]++; } },
    buff(u, a, h) { if (stay[u.side] && u.src) { C.grow(u, a, h); return; } a = cut(u, u.atk, a); h = cut(u, u.hp, h); if (!a && !h) return; u.atk += a; u.hp += h; if (log) buffs.push({ uid: u.uid, a: a, h: h, by: actBy() }); },
    grow(u, a, h) { const b = u.src; if (b) { b.atk += cut(u, b.atk, a); b.hp += cut(u, b.hp, h); } if (info[u.side].top) { a = cut(u, u.atk, a); h = cut(u, u.hp, h); if (!a && !h) return; } u.atk += a; u.hp += h; if (log) buffs.push({ uid: u.uid, a: a, h: h, keep: !!u.src, by: actBy() }); },   // 戦いが終わっても残る
    swell(u, r, lo, id) { const b = u.src || u; r = room(b, r, id); if (!r) { if (log && !u.full) { u.full = true; buffs.push({ uid: u.uid, say: FULL_SAY, full: 1 }); } return; } C.grow(u, pct(b.atk, r, lo), pct(b.hp, r, lo)); },   // 複利で、ずっと増える
    swellHand(s, r, id) {   // 控えの団員を、ずっと増やす（戦闘には出ていないので、本物を直に変える。下見のときは写し）
      let k = 0; (hands[s.side] || []).forEach(b => { if (!isUnit(b)) return; const q = room(b, r, id), a = cut(s, b.atk, pct(b.atk, q, 0)), h = cut(s, b.hp, pct(b.hp, q, 0)); if (!a && !h) return; b.atk += a; b.hp += h; k++; });
      if (k) { handUp[s.side] = Math.max(handUp[s.side], k); if (log) buffs.push({ uid: s.uid, say: `控えの${k}人\n${X(Math.min(r, topId(id)))}倍`, hand: hands[s.side].filter(isUnit).map(b => [b.uid, b.atk, b.hp]) }); }   // hand: 育ったあとの控えの数字（戦闘中に見えている控えの札を、この場面で書きかえる）
    },
    rise2(u) { u.rise2 = true; const kp = keepKw(u, 'rise2'); if (log) buffs.push({ uid: u.uid, kw: 'rise2', keep: kp, by: actBy() }); },   // 超怨恨: 怨恨の復活が、もう1回増える
    /* free: 「戦闘開始時」の力と団長の力。技能がいっぱいの団員にも付く */
    give(u, k, free) { if (!(free ? may : holds)(u, k)) return; if (kwUp(u, k)) { u[SUP[k]] = true; if (k === 'ward') u.had2 = true; const kp = keepKw(u, SUP[k]); if (log) buffs.push({ uid: u.uid, kw: SUP[k], keep: kp, by: actBy() }); return; } if (!u[k]) { if (free) exAdd(u, k); u[k] = true; if (k === 'ward') u.had = true; const kp = keepKw(u, k, free); if (log) buffs.push({ uid: u.uid, kw: k, keep: kp, by: actBy() }); } },
    summon(si, idx, id, golden, over) {
      const s = sides[si];
      if (s.units.length >= MAX_BOARD) return null;
      const d = D[id], mult = golden ? 2 : 1;
      const u = { uid: 'c' + (n++), id: id, atk: d.atk * mult, hp: d.hp * mult, golden: !!golden, side: si, src: null, dead: false, killer: null };
      KW.forEach(k => { u[k] = !!d.kw[k]; }); SUPS.forEach(k => { if (d.kw[k] && !over) u[k] = true; });
      if (d.clan === 'kiko' && !over) { u.atk += info[si].mkA || 0; u.hp += info[si].mkH || 0; }   // 戦いで出てくる機巧にも、出店に並ぶ機巧の強化が半分付く
      Object.assign(u, over || {}); u.had = u.ward; u.had2 = u.ward2; const top = info[si].top; if (top) { u.atk = Math.min(u.atk, top); u.hp = Math.min(u.hp, top); }
      idx = Math.min(idx, s.units.length);
      s.units.splice(idx, 0, u);
      if (idx < s.next) s.next++;
      return u;
    }
  };

  function deal(t, amt, src, acid) {
    if (amt <= 0 || t.dead) return;
    if (t.safe) { hits.push({ uid: t.uid, safe: true, src: src ? src.uid : null }); return; }   // 連撃の1回目
    if (t.ward) {
      const two = !!t.ward2; if (two) t.ward2 = false; else t.ward = false;   // 超護符: 1回目は「護符」が残る
      hits.push({ uid: t.uid, ward: two ? 2 : true, src: src ? src.uid : null });
      if (isC(t, 'ushio')) { const q = C.nums(t), k = m(t) * (info[t.side].bu || 1); noAct(() => C.grow(t, k * q.waveA, k * q.wave)); }   // 潮族の力
      if (depth < 40) {
        depth++;
        sides[t.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyWardLost', C, a, t); });
        depth--;
      }
      return;
    }
    const q = dmgOf(t, amt, src, strike, acid, (strike && !back) || scorch), bite = q.bite;
    amt = q.amt; t.hp -= amt;
    hits.push({ uid: t.uid, amt: amt, src: src ? src.uid : null, bite: bite, bite2: !!(bite && !acid && src.venom2), half: q.half });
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
        if (isC(d, 'kage') && !dd.token) { const q = C.nums(d), k = m(d) * (info[d.side].bk || 1); noAct(() => C.grow(d, k * q.shadeA, k * q.shade)); }   // 影の力
        if (d.killer && live(d.killer)) { const k = d.killer; fire(k, 'onKill', C, k, d); sides[k.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyKill', C, a, k); }); }
        if (has(d, 'onDeath')) times(repeat(sides[d.side].units.filter(live), 'komori'), () => fire(d, 'onDeath', C, d));
        sides[d.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyDeath', C, a, d); });
        if (d.revive) {   // 怨恨: 護符を持っていた団員は、護符も貼り直す
          const r = C.summon(d.side, d.idx, d.id, d.golden, { atk: d.atk, hp: 1, ward: d.had, ward2: d.had2, revive: !!d.rise2, got: d.got, guard: d.guard, venom: d.venom, guard2: d.guard2, venom2: d.venom2, twin: d.twin, twin2: d.twin2, cleave: d.cleave, cleave2: d.cleave2, ex: d.ex, src: d.src, parts: d.parts, up: d.up });   // 超怨恨なら、もう1回残る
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
  [0, 1].forEach(si => { const u = info[si].first && sides[si].units[0]; if (u) { ev(info[si].first === 2 ? { t: 'say', side: si, land: 'shade', pops: [[u.uid, '影踏み']] } : { t: 'fx', uid: u.uid, ban: 'first' }); u.hp = 0; settle(); } });
  [0, 1].forEach(si => { const u = info[si].land === 'meteor' && sides[si].units.slice().reverse().find(x => !x.twin && may(x, 'twin')); if (u) { ev({ t: 'say', side: si, land: 'meteor', pops: [] }); C.give(u, 'twin', true); settle(); } });
  // 団長の戦闘開始効果
  [[opts.capA, opts.rankA], [opts.capB, opts.rankB]].forEach((x, si) => {
    const cap = x[0], rank = x[1] || 1, us = sides[si].units;
    if (!us.length) return;
    if (cap === 'raiden') fromLeft(C, si, 'ward', 1);
    if (cap === 'dai') us.slice().forEach(u => C.buff(u, 0, rank * 10));
    if (cap === 'kagari') cover(sides[1 - si].units.filter(live)).forEach(t => deal(t, rank * 3, null));
    if (hits.length || buffs.length) { ev({ t: 'cap', side: si }); settle(); }
    if (BOSSES[cap]) {   // 物語のボスの力
      const them = sides[1 - si].units.filter(live), show = (pops, f) => { ev({ t: 'say', side: si, boss: cap, pops: pops }); f(); settle(); ev({ t: 'sync', boards: log ? snap() : null }); }, last = us.filter(x => may(x, 'guard') && may(x, 'ward')).pop();
      if (cap === 'eikyu' && last) show([], () => { C.give(last, 'guard', true); C.give(last, 'ward', true); });
      if (cap === 'kenja') { const u = us.find(x => !x.twin && may(x, 'twin')); if (u) show([], () => C.give(u, 'twin', true)); }
      if (cap === 'entei' && them.length) show([], () => cover(them).forEach(t => deal(t, rank * 2, null)));
      if (cap === 'daio' && them[0]) show([[them[0].uid, '攻撃が半分']], () => { them[0].atk = Math.ceil(them[0].atk / 2); });
      if (cap === 'tokoyo' && them.length) show(them.map(t => [t.uid, '体力-25%']), () => them.forEach(t => { t.hp = Math.max(1, Math.ceil(t.hp * .75)); }));
      if (cap === 'tamakui' && them.length) { const t = them.reduce((x, y) => (y.hp < x.hp ? y : x)); show([[t.uid, '喰われた']], () => { t.hp = 0; }); }
    }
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

  const P = opts.picks || null; let pi = 0, auto = !P, need = null;   // picks: 自分（side 0）の攻撃で選んだ相手。足りなくなったら need を返して止まる
  let steps = 0, stall = 0;
  while (!need && sides[0].units.length && sides[1].units.length) {
    if (++steps > 400) break;
    const s = sides[turn];
    if (s.next >= s.units.length) s.next = 0;
    const att = nextAttacker(s);
    if (!att) { if (++stall >= 2) break; turn = 1 - turn; continue; }
    stall = 0;
    const swings = att.twin2 ? 3 : att.twin ? 2 : 1;   // 連撃は、最後の1回のほかは無敵
    for (let k = 0; k < swings; k++) {
      if (att.dead || !sides[1 - turn].units.length) break;
      s.units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyAttack', C, a, att); });
      if (hits.length || buffs.length) settle();
      const foes = sides[1 - turn].units;
      if (att.dead || att.hp <= 0 || !foes.length) break;
      const guards = foes.filter(u => u.guard);
      const wall = att.cleave2 && guards.find(u => u.guard2), can = wall ? [wall] : guards.length ? guards : foes, safe = k < swings - 1; let tgt = null;   // 超薙ぎ払いは全体攻撃なので、超かばうの団員が1人で受ける
      if (!auto && turn === 0) {
        const x = P[pi++];
        if (x === undefined) { need = { from: att.uid, first: safe, twin: swings > 1, nth: k + 1, cleave: att.cleave, wide: !!att.cleave2, guard: guards.length > 0, can: can.map(u => Object.assign({ uid: u.uid }, forecast(att, u, safe))) }; break; }
        if (x === 'auto') auto = true; else tgt = can.find(u => u.uid === x) || null;
      }
      if (!tgt && can.length > 1 && opts.aim && opts.aim[turn]) tgt = takeAim(att, can, safe, opts.aim[turn]);
      if (!tgt) tgt = C.rnd(can);
      att.safe = safe;
      ev({ t: 'attack', from: att.uid, to: tgt.uid, safe: att.safe, wide: att.cleave2 ? (wall ? tgt.uid : 1) : undefined, boards: log ? snap() : null });
      const ti = foes.indexOf(tgt);
      const wide = !!att.cleave2, nb = wide ? (wall ? [] : foes.filter(u => u !== tgt)) : att.cleave ? [foes[ti - 1], foes[ti + 1]].filter(Boolean) : [];
      const aAtk = att.atk, tAtk = tgt.atk;
      strike = true; if (wide) scorch = true;   // 全体攻撃のあいだは、「かばう」を持つ団員が自分で受けても半分になる
      deal(tgt, aAtk, att);
      nb.forEach(x => deal(x, aAtk, att));
      if (wide) scorch = false;
      back = true; deal(att, tAtk, tgt); back = false; strike = false;
      settle(); att.safe = false;
    }
    if (need) break;
    if (!att.dead) { const i = s.units.indexOf(att); if (i >= 0) s.next = i + 1; }
    turn = 1 - turn;
  }

  if (need) return { need: need, boards: snap(), events: events, winner: null };
  const a = sides[0].units.length, b = sides[1].units.length;
  const winner = (a && !b) ? 0 : (b && !a) ? 1 : -1;
  const tiers = winner < 0 ? 0 : sides[winner].units.reduce((x, u) => x + D[u.id].tier, 0);
  ev({ t: 'end', winner: winner });
  return { winner: winner, tiers: tiers, events: events, loot: loot, rise: rise, riseA: riseA, riseW: riseW, riseWA: riseWA, timeout: steps > 400 };
}

/* ---------- ゲーム進行 ---------- */
function makeUnit(g, id, golden) {
  const d = D[id], mult = golden ? 2 : 1;
  const u = { uid: 'u' + (g.uidc++), id: id, atk: d.atk * mult, hp: d.hp * mult, golden: !!golden };
  KW.forEach(k => { u[k] = !!d.kw[k]; }); if (d.kw.rise2) u.rise2 = true;
  return u;
}
/* 出店・ごほうび・力で新しく手に入る団員。機巧には、出店に並ぶ機巧の強化が付いている */
function fresh(g, p, id) { const u = makeUnit(g, id); if (isC(u, 'kiko') && (p.mkA || p.mkH)) buff(u, p.mkA || 0, p.mkH || 0); return u; }
function clearKw(g) { g.players.forEach(p => [p.board, p.hand, p.shop, p.shown, p.wait].forEach(L => (L || []).forEach(u => { if (isUnit(u) && noKw(u)) { KW.forEach(k => { u[k] = false; }); SUPS.concat('rise2').forEach(k => { delete u[k]; }); } else if (isUnit(u)) { KW.forEach(k => { if (D[u.id].kw[k]) u[k] = true; else if (u.id === 'yose' && u[k]) (u.got = u.got || {})[k] = true; }); if (D[u.id].kw.rise2) u.rise2 = true; KW.concat(SUPS).forEach(k => { if (u[k] && !holds(u, k)) { if (SUP[k]) u[k] = false; else delete u[k]; } }); trimKw(u); } }))); return g; }
function toPool(g, u) { if (isUnit(u)) [u].concat(u.parts || []).forEach(x => { if (!D[x.id].token) g.pool[x.id] += x.golden ? 3 : 1; }); }
const HAND_FULL = '控えがいっぱいです。';
/* もらった札を控えに入れる。いっぱいなら、受け取り待ちにする。控えに空きができると、順に入る */
function take(g, p, c) { if (p.hand.length < handMax(p) && !(p.wait && p.wait.length)) p.hand.push(c); else (p.wait = p.wait || []).push(c); }
const fits = (p, c) => p.hand.length < handMax(p) || (isUnit(c) && !c.golden && (!D[c.id].token || c.id === 'sumi') && !noTri(p, c.id) && ownedCount(p, c.id) >= 2 && p.hand.some(x => isUnit(x) && x.id === c.id && !x.golden));   // 3人目なら1枚にまとまるので、いっぱいでも入る
function settleHand(g, p) {
  while (p.wait && p.wait.length) { const i = p.wait.findIndex(c => fits(p, c)); if (i < 0) return; p.hand.push(p.wait.splice(i, 1)[0]); checkTriple(g, p); }
  p.wait = null;
}
function refuse(g, p, i) { const c = p.wait && p.wait[i || 0]; if (!c) return '受け取り待ちの札はありません'; p.wait.splice(i || 0, 1); toPool(g, c); if (!p.wait.length) p.wait = null; return null; }
/* 控えのアイテムを捨てる。控えがいっぱいで、もらう物・買う物が入らないときだけ。コインはもらえない */
function toss(g, p, i) { const c = p.hand[i]; if (!c || !c.sp) return '捨てることができるのは控えのアイテムだけです'; if (p.hand.length < handMax(p) && !(p.wait && p.wait.length)) return '控えにはまだ空きがあります'; p.hand.splice(i, 1); return null; }
const dropWait = (g, p) => { while (p.wait) refuse(g, p, 0); };
function giveSpell(g, p, sid) { if (!sid || ban(p, 'item')) return; take(g, p, { uid: 's' + (g.uidc++), sp: sid }); }
/* 出店のランクに近いアイテムほど出やすい */
function randomSpell(g, maxRank, p) { const L = []; SPELL_IDS.forEach(id => { const d = maxRank - SPELLS[id].rank; if (d >= 0 && !SPELLS[id].gate) times(d <= 1 ? 3 : d === 2 ? 2 : 1, () => L.push(id)); }); return pick(g, L); }

const BUY_D = BUYABLE.map(id => D[id]);
function drawId(g, maxTier, exactTier, exclude) {
  if (g.thin) { const f = { ...Object.getPrototypeOf(g.pool) }; Object.keys(g.pool).forEach(k => { f[k] = g.pool[k]; }); g.pool = f; g.thin = false; }
  let total = 0; const c = [], n = BUYABLE.length, P = g.pool; if (exclude) for (let i = 0; i < exclude.length; i++) D[exclude[i]].no = true;   // 除く札に、しるしを付けてから数える
  for (let i = 0; i < n; i++) {
    const d = BUY_D[i]; if (d.no || (exactTier ? d.tier !== exactTier : d.tier > maxTier)) continue;
    const id = BUYABLE[i], k = P[id]; if (k > 0) { c.push(id); total += k; }
  }
  if (exclude) for (let i = 0; i < exclude.length; i++) D[exclude[i]].no = false;
  if (!c.length) return null;
  let r = rand(g) * total;
  for (let i = 0; i < c.length; i++) { r -= g.pool[c[i]]; if (r < 0) return c[i]; }
  return c[c.length - 1];
}

function shopSize(p) { return SHOP_SIZE[p.rank] + (pw(p) === 'roku' ? 1 : 0); }
function baseUpCost(p) { return p.rank >= rankMax(p) ? 0 : Math.max(0, UP_COST[p.rank] - (pw(p) === 'asa' ? 2 : 0)); }

function mainClan(p) {   // 舞台でいちばん多い種族。同じ数なら、左にいるほう
  const n = {}; let c = null; p.board.forEach(u => { const k = D[u.id].clan; if (k !== 'none' && k !== 'all') n[k] = (n[k] || 0) + 1; });
  p.board.forEach(u => { const k = D[u.id].clan; if (n[k] && (!c || n[k] > n[c])) c = k; }); return c;
}
function rollShop(g, p, keep, noSpell, exclude) {
  if (!keep) { p.shop.forEach(u => toPool(g, u)); p.shop = []; if (!noSpell) p.spell = null; }
  const size = shopSize(p), top = ban(p, 'clan') && mainClan(p); if (top) exclude = (exclude || []).concat(BUYABLE.filter(id => D[id].clan === top));
  const fc = !exclude && !ban(p, 'clan') && (p.sorted || p.rank >= FAVOR[0]) && mainClan(p), fav = fc ? (p.rank >= FAVOR[0] && bondCount(p, fc) >= 2 ? (p.rank >= FAVOR[1] ? 2 : 1) : 0) + (p.sorted ? 1 : 0) : 0;
  const favNot = fav ? BUYABLE.filter(id => D[id].clan !== fc) : null; p.shop.forEach(u => { u.fav = false; });
  const shut = p.gate ? BUYABLE.filter(id => gated(p, D[id].tier)) : [], not = shut.length ? (exclude || []).concat(shut) : exclude;   // 関所で止めたランク
  while (p.shop.length < size) {
    const best = pw(p) === 'roku' && p.shop.length === size - 1;   // ロクの追加の1人は、必ず今のランク
    const own = !best && fav && p.shop.filter(u => isC(u, fc)).length < Math.min(fav, size - 1) && drawId(g, p.rank, 0, shut.length ? favNot.concat(shut) : favNot);
    if (own) { g.pool[own]--; const w = fresh(g, p, own); shopFit(p, w); w.fav = true; p.shop.push(w); continue; }
    const id = (best && drawId(g, 0, p.rank, not)) || drawId(g, p.rank, 0, not) || (shut.length && drawId(g, p.rank, 0, shut)) || (not && drawId(g, p.rank));
    if (!id) break;
    g.pool[id]--;
    const nu = fresh(g, p, id); shopFit(p, nu);
    p.shop.push(nu);
  }
  if (!p.spell && !noSpell && !ban(p, 'item')) p.spell = randomSpell(g, p.rank, p);
}

const hpOf = cap => (CAPTAINS[cap] && CAPTAINS[cap].hp) || START_HP;   // 団長ごとの、はじめの体力
const hpFor = (cap, level, off) => { const l = LEVELS[level], b = (l && l.hp) || 0; return off ? (b || START_HP) + 10 : Math.max(hpOf(cap), b, (l && l.hps && l.hps[cap]) || 0); };   // 難易度と、団長の力の禁止（off）も入れた、人の団長の、はじめの体力
const hpFoe = (cap, level) => (LEVELS[level] && LEVELS[level].hp && cap !== 'gon' ? START_HP : hpOf(cap));   // コンピューターの団長の、はじめの体力。朝飯前では増やさない
const taleHp = (ch, cap) => (cap === 'gon' ? hpOf(cap) : TALES[ch].hp + hpOf(cap) - START_HP);   // ストーリーで、自分がえらんだ団長の、はじめの体力
function newGame(seed, humanCap, opts) {
  opts = opts || {};
  const g = { rs: (seed | 0) || 1, uidc: 1, turn: 0, pool: {}, players: [], ghost: null, over: false, pairs: [] };
  BUYABLE.forEach(id => { g.pool[id] = POOL_COPIES[D[id].tier]; });
  let caps = shuffle(g, Object.keys(CAPTAINS));
  if (humanCap) caps = [humanCap].concat(caps.filter(c => c !== humanCap));
  const seats = opts.seats || null; if (seats) caps = seats.map(x => x.cap).concat(caps.filter(c => !seats.some(x => x.cap === c)));
  if (opts.tale) caps = [humanCap || 'mina'].concat(TALES[opts.tale.ch].foes, TALES[opts.tale.ch].boss);
  for (let i = 0; i < Math.min(8, caps.length); i++) {
    const cap = caps[i];
    g.players.push({
      idx: i, cap: cap, name: seats && seats[i] ? seats[i].name : capOf(cap).name, isHuman: i < (seats ? seats.length : 1) && !opts.allBots,
      hp: hpOf(cap), maxHp: hpOf(cap), rank: 1, gold: 0, upCost: 0,
      board: [], hand: [], shop: [], spell: null, frozen: false, freeRerolls: 0, freeBuy: 0, nextGold: 0, spellsCast: 0, skillUsed: false, fed: 0,
      discover: null, alive: true, place: 0, lastOpp: -1, nextOpp: -1, streak: 0, shown: [], shownTurn: 0,
      style: Math.floor(rand(g) * 3) - 1, fav: null, lean: pick(g, RACES), zeal: 3 + Math.floor(rand(g) * 4)
    });
  }
  if (opts.bans) {   // 禁止カードは、人間の団長だけに付く
    g.players.slice(0, seats ? seats.length : 1).forEach(p => { p.ban = {}; opts.bans.forEach(k => { p.ban[k] = 1; }); });
  }
  if (seats) g.seats = seats.length;
  g.level = opts.level || null; if (opts.tale) taleSetup(g, opts.tale);
  else g.players.forEach((p, i) => {   // 人の団長の体力と、第1夜のコイン（opts.purse = [人, 相手]）
    const man = i < (seats ? seats.length : 1), n = opts.purse && Math.floor(+opts.purse[man ? 0 : 1]); p.hp = p.maxHp = man ? hpFor(p.cap, g.level, !!ban(p, 'captain')) : hpFoe(p.cap, g.level);
    if (!man && g.level && LEVELS[g.level].top) p.top = LEVELS[g.level].top;
    if (n > PURSE) p.purse = Math.min(PURSE_MAX, n);
  });
  if (g.level && !opts.tale && LEVELS[g.level].wise) { const R = shuffle(g, RACES.slice()); g.players.slice(seats ? seats.length : 1).forEach((p, i) => { p.plan = R[i % R.length]; }); }
  g.players.forEach(p => { p.upCost = baseUpCost(p) + 1; });  // 1ターン目の開始時に1下がる
  return g;
}

/* ---------- 学んだ相手 ----------
   たくさんの対戦から「この場面は、どれだけ勝ちに近いか」を学んだ数（BRAIN）で、手を選ぶ。打てる手を1つずつ写しの上で試し、いちばん勝ちに近づく手を打つ。
   見るのは、人間の団長も見られるものだけ（出店・自分の旅団・前の夜に見せた旅団・みんなの体力）。くじの結果は、別のくじで見積もる。
   友達との対戦では全員が同じ計算をするので、どのブラウザでも同じ答えになる足し算・かけ算だけを使う */
const lg = x => { let v = x + 1, k = 0; while (v >= 2) { v /= 2; k++; } return k + v - 1; };   // 桁に応じて、なめらかに縮める
const BR_IDS = Object.keys(D).concat(SPELL_IDS), BR_AT = {}, BR_CAPS = Object.keys(CAPTAINS), BR_S = 72, BR_C = 7, BR_X = 16, BR_N = 96;
BR_IDS.forEach((k, i) => { BR_AT[k] = i; });
const BR_CAT = [20, 6, 13, BR_CAPS.length + 1, SPELL_IDS.length + 1, RACES.length + 1, 8];   // 夜・ランク・コイン・団長・店のアイテム・ねらう種族・舞台の人数
const brForce = L => { let s = 0; for (let i = 0; i < L.length; i++) { const u = L[i]; s += (u.atk * (1 + (u.twin ? .7 : 0) + (u.cleave ? .5 : 0)) + u.hp * (u.guard ? 1.3 : 1)) * (u.ward ? 1.2 : 1) * (u.revive ? 1.2 : 1); } return s; };
function brFoes(g, p) {   // ほかの団長について知っていること。その夜のあいだは変わらない
  const A = g.players.filter(q => q.alive && q !== p), n = A.length || 1, o = { n: A.length, mh: 0, lo: 99, hi: 0, mr: 0, mf: 0, xf: 0, nf: 0, nh: 0, up: 0, cl: [0, 0, 0, 0, 0, 0] };
  A.forEach(q => {
    const w = g.seen && g.seen[q.idx], L = w ? w.L : q.shown, f = lg(brForce(L)), c = mainClan({ board: L });
    o.mh += q.hp / n; o.lo = Math.min(o.lo, q.hp); o.hi = Math.max(o.hi, q.hp); if (q.hp > p.hp) o.up += 1 / n; o.mr += (w ? w.i.rank : q.rank) / n; o.mf += f / n; o.xf = Math.max(o.xf, f);
    if (q.idx === p.nextOpp) { o.nf = f; o.nh = q.hp; } if (c) o.cl[RACES.indexOf(c)]++;
  });
  if (p.nextOpp < 0 && g.ghost) o.nf = lg(brForce(g.ghost.board));
  return o;
}
const BRB = { s: new Float32Array(BR_S), c: new Int16Array(BR_C), n: 0, z: new Uint8Array(BR_N), id: new Uint8Array(BR_N), x: new Float32Array(BR_N * BR_X) };
const brOwn = new Uint8Array(BR_IDS.length);
/* 場面を数に直す。ended: 夜が終わったあと（店は、取り置いたときだけ見る） */
function brSee(g, p, o, ended) {
  const s = BRB.s, c = BRB.c, X = BRB.x, B = p.board, H = p.hand, shop = !ended || p.frozen ? p.shop : [], t = p.night || 1; let n = 0, k = 0;
  s.fill(0); X.fill(0, 0, BRB.n * BR_X); brOwn.fill(0);
  const cn = [0, 0, 0, 0, 0, 0], hn = [0, 0, 0, 0, 0, 0]; let sa = 0, sh = 0, ma = 0, m2 = 0, hu = 0, hc = 0, hs = 0;
  for (let i = 0; i < B.length; i++) { const u = B[i], cl = D[u.id].clan; if (!u.golden) brOwn[BR_AT[u.id]]++; for (let r = 0; r < 6; r++) if (cl === 'all' || cl === RACES[r]) cn[r]++; sa += u.atk; sh += u.hp; if (u.atk > ma) { m2 = ma; ma = u.atk; } else if (u.atk > m2) m2 = u.atk; }
  for (let i = 0; i < H.length; i++) { const u = H[i]; if (u.sp) { hs++; continue; } if (u.id === 'sumi') hc++; else hu++; if (!u.golden) brOwn[BR_AT[u.id]]++; const r = RACES.indexOf(D[u.id].clan); if (r >= 0) hn[r]++; }
  const mean = lg((sa + sh) / Math.max(1, B.length)), f = lg(brForce(B)), top = p.rank >= rankMax(p), gold = ended ? 0 : p.gold;
  const unit = (u, z) => {
    if (n >= BR_N) return; const b = n * BR_X; BRB.z[n] = z; n++;
    if (u.sp) { BRB.id[n - 1] = BR_AT[u.sp]; return; }
    const id = BR_AT[u.id], own = brOwn[id] - (z === 2 || u.golden ? 0 : 1), cl = D[u.id].clan; let q = 0; for (let r = 0; r < 6; r++) if (cl === 'all' || cl === RACES[r]) q = Math.max(q, cn[r] - (z === 0 ? 1 : 0));
    BRB.id[n - 1] = id; X[b] = lg(u.atk) / 8; X[b + 1] = lg(u.hp) / 8; if (u.golden) X[b + 2] = 1; if (u.ward) X[b + 3] = 1; if (u.guard) X[b + 4] = 1; if (u.venom) X[b + 5] = 1; if (u.twin) X[b + 6] = 1; if (u.cleave) X[b + 7] = 1; if (u.revive) X[b + 8] = 1;
    if (!u.golden && own === 1) X[b + 9] = 1; if (!u.golden && own >= 2) X[b + 10] = 1; X[b + 11] = q / 6; X[b + 12] = Math.min(8, u.up || 0) / 8; if (u.reward) X[b + 13] = 1; if (u.parts) X[b + 14] = Math.min(6, u.parts.length) / 6; X[b + 15] = (lg(u.atk + u.hp) - mean) / 4;
    if (u.parts) for (let i = 0; i < u.parts.length && n < BR_N; i++) { BRB.z[n] = 3; BRB.id[n] = BR_AT[u.parts[i].id]; if (u.parts[i].golden) X[n * BR_X + 2] = 1; n++; }
  };
  for (let i = 0; i < B.length; i++) unit(B[i], 0); for (let i = 0; i < H.length; i++) unit(H[i], 1); for (let i = 0; i < shop.length; i++) unit(shop[i], 2);
  let pr = 0; for (let i = 0; i < brOwn.length; i++) if (brOwn[i] === 2) pr++;
  const put = v => { s[k++] = v; };
  put(p.hp / 40); put(Math.min(6, p.hp) / 6); put(Math.min(15, p.hp) / 15); put(gold / 10); put(top ? 0 : p.upCost / 10); put(!top && !ended && gold >= p.upCost ? 1 : 0); put(top || ended ? 0 : Math.max(-1, Math.min(1, (gold - p.upCost) / 10))); put(ended ? 0 : p.freeRerolls / 3);
  put(B.length / 7); put(hu / 10); put(hc / 3); put(hs / 5);
  for (let r = 0; r < 6; r++) put(cn[r] / 7); for (let r = 0; r < 6; r++) put(cn[r] >= 6 ? 1 : cn[r] >= 4 ? .5 : 0); for (let r = 0; r < 6; r++) put(hn[r] / 5);
  put(lg(p.burnt || 0) / 8); put(lg(ringOf(p)) / 8); put(lg(waveOf(p) + waveA(p)) / 5); put(lg(shadeA(p)) / 8); put(lg(p.itemUp || 0) / 10); put(lg((p.mkA || 0) + (p.mkH || 0)) / 10); put(((p.shopUp || 0) + (p.shopA || 0) / 2) / 6); put(lg(p.spellsAll || 0) / 8); put((p.pay || 0) / 4); put((p.nextGold || 0) / 4); put(p.skillUsed ? 1 : 0);
  put(gated(p, 1) ? 1 : 0); put(gated(p, 2) ? 1 : 0); put(lg(sa) / 10); put(lg(sh) / 10); put(f / 10); put(lg(ma) / 10); put(lg(m2) / 10);
  put(o.n / 7); put(o.mh / 40); put(o.lo / 40); put(o.hi / 40); put(o.up); put(o.mr / 6); put((p.rank - o.mr) / 3); put(o.nf / 10); put((f - o.nf) / 4); put(o.mf / 10); put((f - o.mf) / 4); put((f - o.xf) / 4); put(o.nh / 40);
  for (let r = 0; r < 6; r++) put(o.cl[r] / 7); put(Math.max(-1, Math.min(1, (p.streak || 0) / 5))); put(pr / 3); put(ended ? 1 : 0); put(p.frozen ? 1 : 0); put((p.freeBuy || 0) / 2);
  c[0] = Math.min(20, t) - 1; c[1] = p.rank - 1; c[2] = Math.min(12, gold); c[3] = BR_CAPS.indexOf(pw(p)) + 1; c[4] = p.spell && (!ended || p.frozen) ? SPELL_IDS.indexOf(p.spell) + 1 : 0; c[5] = p.plan ? RACES.indexOf(p.plan) + 1 : 0; c[6] = B.length;
  BRB.n = n; BRB.k = k; return BRB;
}
/* 場面の点数。ふつうの足し算とかけ算だけ */
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,2.9755852e-05],"A":[1536,4.6650288e-05],"b":[96,8.03827e-06],"P":[6144,3.2508011e-05],"S":[4608,5.2256233e-05],"sb":[64,5.896481e-06],"h":[2048,3.7646413e-05],"hb":[32,7.410199e-06],"o":[32,6.15009e-06],"ob":[1,5.418256e-06],"C0":[1280,4.5067293e-05],"C1":[384,2.5914487e-05],"C2":[832,9.280374e-06],"C3":[1088,2.3346355e-05],"C4":[1280,1.2097537e-05],"C5":[448,2.4720603e-05],"C6":[512,2.17481e-05]}, d: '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' };
let BRAIN = null;
function brain() {   // 学んだ数を、計算しやすい形にもどす（はじめて使うときに1回だけ）
  if (BRAIN) return BRAIN; const W = BRAIN_W, s = atob(W.d), n = s.length / 2, v = new Int16Array(n), o = { U: W.U, H: W.H, K: W.K, C: [], pool: new Float64Array(4 * W.U), e: new Float64Array(W.U), x: new Float64Array(W.H), on: new Uint16Array(W.H) }; let k = 0;
  for (let i = 0; i < n; i++) v[i] = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8);
  Object.keys(W.t).forEach(q => { const m = W.t[q][0], c = W.t[q][1], a = new Float64Array(m); for (let i = 0; i < m; i++) a[i] = v[k++] * c; if (/^C\d/.test(q)) o.C.push(a); else o[q] = a; });
  return (BRAIN = o);
}
function brScore(b, w) {
  const U = w.U, H = w.H, K = w.K, U4 = 4 * U, L = BR_IDS.length, pool = w.pool, e = w.e, x = w.x, X = b.x, E = w.E, A = w.A, Z = w.b, P = w.P, S = w.S, h = w.h; let i, j, k, r, v;
  for (i = 0; i < U4; i++) pool[i] = 0;
  for (i = 0; i < b.n; i++) {
    const z = b.z[i], q = i * BR_X, eo = (z * L + b.id[i]) * U, po = z * U, ao = po * BR_X;
    for (j = 0; j < U; j++) e[j] = Z[po + j] + E[eo + j];
    for (k = 0; k < BR_X; k++) { v = X[q + k]; if (v !== 0) { r = ao + k * U; for (j = 0; j < U; j++) e[j] += v * A[r + j]; } }
    for (j = 0; j < U; j++) { v = e[j]; if (v > 0) pool[po + j] += v; }
  }
  for (j = 0; j < H; j++) x[j] = w.sb[j];
  for (k = 0; k < BR_C; k++) { r = b.c[k] * H; const C = w.C[k]; for (j = 0; j < H; j++) x[j] += C[r + j]; }
  for (i = 0; i < U4; i++) { v = pool[i]; if (v !== 0) { r = i * H; for (j = 0; j < H; j += 4) { const m = r + j; x[j] += v * P[m]; x[j + 1] += v * P[m + 1]; x[j + 2] += v * P[m + 2]; x[j + 3] += v * P[m + 3]; } } }
  for (i = 0; i < BR_S; i++) { v = b.s[i]; if (v !== 0) { r = i * H; for (j = 0; j < H; j += 4) { const m = r + j; x[j] += v * S[m]; x[j + 1] += v * S[m + 1]; x[j + 2] += v * S[m + 2]; x[j + 3] += v * S[m + 3]; } } }
  let out = w.ob[0]; k = 0; for (j = 0; j < H; j++) if (x[j] > 0) { w.on[k] = j; k++; }
  for (i = 0; i < K; i++) { v = w.hb[i]; r = i * H; for (j = 0; j < k; j++) { const m = w.on[j]; v += x[m] * h[r + m]; } if (v > 0) out += v * w.o[i]; }
  return out;
}
const brCu = u => { const c = { ...u }; if (u.parts) c.parts = u.parts.slice(); return c; };
/* 出店に残っている数の見積もり。自分の札と、前の夜に見た旅団から数える（本当の残りは見ない） */
function brPool(g, p) {
  const P = {}, out = u => { if (u.sp) return; if (P[u.id] > 0) P[u.id] = Math.max(0, P[u.id] - (u.golden ? 3 : 1)); if (u.parts) u.parts.forEach(out); };
  for (let i = 0; i < BUYABLE.length; i++) P[BUYABLE[i]] = POOL_COPIES[BUY_D[i].tier];
  p.board.forEach(out); p.hand.forEach(out); p.shop.forEach(out); g.players.forEach(q => { if (q.alive && q !== p) (g.seen && g.seen[q.idx] ? g.seen[q.idx].L : q.shown || []).forEach(out); });
  return P;
}
function brCopy(g, p, salt, pool) {   // 手を試すための写し。くじは別にする
  const q = { ...p }; q.board = p.board.map(brCu); q.hand = p.hand.map(brCu); q.shop = p.shop.map(brCu); q.shown = []; q.kinds = { ...p.kinds };
  if (p.gate) q.gate = { ...p.gate }; if (p.discover) q.discover = p.discover.slice(); if (p.discoverQ) q.discoverQ = p.discoverQ.slice(); if (p.wait) q.wait = p.wait.slice();
  return { rs: salt, uidc: 9e8, turn: g.turn, pool: Object.create(pool), thin: true, players: [q], ghost: null, seats: 0, level: null };
}
/* 手を1つ打つ。打てなければ true を返す。a = [手, 札の番号, 相手の番号] */
function brDo(g, p, a) {
  const k = a[0], at = (L, id) => L.findIndex(u => u.uid === id);
  if (k === 'up') return !!levelUp(g, p);
  if (k === 'roll') return !!reroll(g, p);
  if (k === 'star') return !!starUp(g, p);
  if (k === 'skill') return !!useSkill(g, p);
  if (k === 'item') return !!(a[2] === 'keep' ? buySpell(g, p) : buyCast(g, p, a[2]));
  if (k === 'cast') return !!cast(g, p, at(p.hand, a[1]), a[2]);
  if (k === 'drop') { const i = at(p.hand, a[1]); return i < 0 || !!sellHand(g, p, i); }
  if (k === 'sell') { const i = at(p.board, a[1]); return i < 0 || !!sell(g, p, i); }
  if (k === 'burn') { const i = at(p.board, a[1]); return i < 0 || !!feed(g, p, 'board', i, a[2]); }
  if (k === 'fuse') { const i = at(p.board, a[1]); return i < 0 || !!mergeBoard(g, p, i, a[2]); }
  if (k === 'feed') { const i = at(p.hand, a[1]); return i < 0 || !!feed(g, p, 'hand', i, a[2]); }
  if (k === 'join') { const i = at(p.hand, a[1]); return i < 0 || !!merge(g, p, i, a[2]); }
  if (a[3] && brDo(g, p, a[3])) return true;   // 場所を空けてから
  if (k === 'play') { const i = at(p.hand, a[1]); return i < 0 || !!play(g, p, i, botPos(p, p.hand[i])); }
  if (k === 'hire') {   // 雇って、出す・重ねる・控えに置く
    const i = at(p.shop, a[1]); if (i < 0) return true; const id = p.shop[i].id, how = a[2]; if (buy(g, p, i, how !== 'keep')) return true;
    const h = p.hand.findIndex(u => u.uid === a[1] || (u.reward && u.id === id)); if (h < 0 || how === 'keep') return false; const u = p.hand[h];
    if (how === 'play' || u.reward) { if (p.board.length < boardMax(p)) play(g, p, h, botPos(p, u)); } else if (how === 'feed') feed(g, p, 'hand', h, a[4]); else if (how === 'join') merge(g, p, h, a[4]);
    return false;
  }
  return true;
}
function brRest(g, p) { for (let n = 0; p.discover && n < 9; n++) { if (SPELLS[p.discover[0]]) pickDiscover(g, p, botItem(p)); else { let b = 0, v = -1e9; p.discover.forEach((id, i) => { const w = wisePick(g, p, id); if (w > v) { v = w; b = i; } }); pickDiscover(g, p, b); } } }
/* 舞台の団員 u をはなす手: 売る・くべる・合体する */
function brOut(p, u) {
  const L = [['sell', u.uid]], h = hearth(p, u); if (h && canBurn(u, h) && mayFeed(p, u)) L.push(['burn', u.uid, h.uid]);
  if (isC(u, 'kiko') && !u.golden) { let t = null; p.board.forEach(x => { if (canJoin(u, x) && (!t || x.atk + x.hp > t.atk + t.hp)) t = x; }); if (t) L.push(['fuse', u.uid, t.uid]); }
  return L;
}
/* 打てる手を全部ならべる。free: 新しい団員の場所を空ける手（空いていれば null） */
function brActs(g, p, free, far) {
  const L = [], B = p.board, max = p.hand.length < handMax(p), he = hearth(p), seen = {}, aims = (s, f) => B.forEach(t => { if (!s.ok || s.ok(t)) f(t); });
  p.hand.forEach(u => {
    const key = u.sp || u.id + u.atk + '/' + u.hp + u.golden; if (seen[key]) return; seen[key] = 1;
    if (u.sp) { const s = SPELLS[u.sp]; if (gateDone(p, u.sp)) return; if (s.target === 'ally') aims(s, t => L.push(['cast', u.uid, t.uid])); else L.push(['cast', u.uid, null]); return; }
    free.forEach(f => L.push(['play', u.uid, 0, f])); if (!u.reward) L.push(['drop', u.uid]);
    if (he && canBurn(u, he) && !u.reward && mayFeed(p, u)) L.push(['feed', u.uid, he.uid]); if (isC(u, 'kiko')) { const t = hostOf(p, u); if (t) L.push(['join', u.uid, t.uid]); }
  });
  if (!buyFull(p)) p.shop.forEach(u => {
    const c = buyCost(p, u), key = 's' + u.id + u.atk + '/' + u.hp; if (seen[key]) return; seen[key] = 1;
    const own = !far || !far(u) || p.board.concat(p.hand).filter(x => x.id === u.id && !x.golden).length > 1; if (own) free.forEach(f => { if (p.gold + (f && f[0] === 'sell' ? 1 : 0) >= c) L.push(['hire', u.uid, 'play', f]); }); if (p.gold < c) return;
    if (max && own) L.push(['hire', u.uid, 'keep', null]); if (he && canBurn(u, he) && mayFeed(p, u)) L.push(['hire', u.uid, 'feed', null, he.uid]); if (isC(u, 'kiko')) { const t = hostOf(p, u); if (t) L.push(['hire', u.uid, 'join', null, t.uid]); }
  });
  if (p.spell && p.gold >= SPELLS[p.spell].cost) { const s = SPELLS[p.spell]; if (s.target === 'ally') aims(s, t => L.push(['item', 0, t.uid])); else if (!gateDone(p, p.spell)) L.push(['item', 0, null]); if (max && !seen[p.spell]) L.push(['item', 0, 'keep']); }
  if (p.rank < rankMax(p) && p.gold >= p.upCost) L.push(['up']);
  const st = starPlan(g, p); if (st && p.gold >= st.cost) L.push(['star']);
  const sk = capOf(p.cap).skill; if (sk && !ban(p, 'captain') && !p.skillUsed && p.gold >= sk.cost && (pw(p) !== 'yami' || p.hp > 1)) L.push(['skill']);
  return L;
}
/* 対戦で確かめた、種族ごとの打ち方。森霊は、第8夜までは控えに3人置いて年輪をためると、平均順位が5.3位から4.4位に上がった */
const BED = .12, BED_MAX = 3, BED_TILL = 8;
/* 1人の夜。途中で何度か手を止められる（画面が固まらないように、少しずつ進める） */
function* brGen(g, p) {
  const o = brFoes(g, p), w = brain(), z = (g.level && LEVELS[g.level].mind) || {}, roll = z.roll || 2, slip = z.slip || 0, way = p.plan ? 12 + RACES.indexOf(p.plan) : 0, love = way ? z.love || 0 : 0, base = Math.imul(g.rs ^ 0x5BD1E995, 0x2C1B3C6D) ^ Math.imul(p.idx + 1, 0x9E3779B1), die = { rs: (base ^ 0x3C6EF372) | 0 || 1 }, lazy = z.lazy || 0, old = new Map(); let sn = 0;   // lazy: 前の一手で大きく劣っていた手は、しばらく試さない
  const score = Array.isArray(w) ? b => { let v = 0; for (let i = 0; i < w.length; i++) v += brScore(b, w[i]); return v / w.length; } : b => brScore(b, w); let left = null; const twin = () => brCopy(g, p, (base + Math.imul(++sn, 0x6A09E667)) | 0 || 1, left);
  const goal = (z.pace ? [1, 1, 1, 1, 2, 2, 3, 4, 5, 6][Math.min(9, g.turn)] : 7) / 7, bed = p.plan === 'mori' && g.turn <= BED_TILL ? (z.bed === undefined ? BED : z.bed) : 0,
    like = z.like || null,   /* 学習のときだけ使う: 団員を高く見させて試す */
     tilt = (b, q) => (way ? love * Math.min(b.s[way], goal) : 0) + (bed ? bed * Math.min(BED_MAX, q.hand.filter(u => !u.sp && (D[u.id].rest || u.id === 'tanemaki')).length) : 0) + (like ? q.board.reduce((t, u) => t + (like[u.id] || 0) * (u.golden ? 1.6 : 1), 0) : 0);   // 受け持ちの種族を、勝つ旅団と同じ速さで集める。森霊は控えで年輪をためる
  const far = way && z.own && g.turn >= z.own ? u => { const k = D[u.id] ? D[u.id].clan : 'none'; return k !== 'none' && k !== 'all' && k !== p.plan; } : null;   // 中盤からは、受け持ちでない種族を雇わない
  const look = (a, end) => {   // end: 0 夜の途中、1 ここで終える、2 出店を取り置いて終える
    const c = twin(), q = c.players[0]; if (a && brDo(c, q, a)) return -1e9; brRest(c, q); settleHand(c, q);
    if (end) { q.frozen = end > 1; endTurn(c, q); q.wait = null; }
    const b = brSee(c, q, o, !!end); return score(b) + tilt(b, q) + (slip ? (rand(die) + rand(die) - 1) * slip : 0);
  };
  for (let it = 0; it < 60; it++) {
    settleHand(g, p); if (p.wait) dropWait(g, p); left = brPool(g, p);
    if (p.discover) {
      let b = 0, bv = -1e9; const can = far && p.discover.some(x => !far({ id: x })) ? x => !far({ id: x }) : () => true; for (let i = 0; i < p.discover.length; i++) { if (!can(p.discover[i])) continue; const c = twin(), q = c.players[0]; if (pickDiscover(c, q, i)) continue; brRest(c, q); settleHand(c, q); const e = brSee(c, q, o, false), v = score(e) + tilt(e, q); if (v > bv) { bv = v; b = i; } }
      if (pickDiscover(g, p, b)) { p.discover = null; p.peddler = 0; } yield; continue;
    }
    let best = null, bv = -1e9; const now = [], see = a => { let k; if (lazy) { k = a.join(); const m = old.get(k); if (m < -lazy) { old.set(k, m + lazy * .4); return -1e9; } } const v = look(a, 0); if (lazy) now.push(k, v); if (v > bv) { bv = v; best = a; } return v; }, out = [];
    for (const u of p.board) { if (u.reward) continue; let v = -1e9, b = null; brOut(p, u).forEach(a => { const x = see(a); if (x > v) { v = x; b = a; } }); out.push([v, b]); }
    yield; out.sort((a, b) => b[0] - a[0]);
    const L = brActs(g, p, p.board.length < boardMax(p) ? [null] : out.slice(0, z.swap || 2).map(x => x[1]), far);
    for (let i = 0; i < L.length; i++) { see(L[i]); if (i % 10 === 9) yield; }
    if (!rollFull(p) && (p.freeRerolls > 0 || p.gold >= COST_REROLL)) { let v = 0; for (let i = 0; i < roll; i++) v += look(['roll'], 0) / roll; if (v > bv) { bv = v; best = ['roll']; } }
    for (let i = 0; i < now.length; i += 2) old.set(now[i], now[i + 1] - bv);
    const e1 = look(null, 1), e2 = p.shop.length ? look(null, 2) : -1e9;
    if (!best || Math.max(e1, e2) >= bv) { p.frozen = e2 > e1; break; }
    if (brDo(g, p, best)) break; yield;
  }
  wiseArrange(g, p);
}
/* 難易度: 相手の賢さを決める。朝飯前だけは、人の団長の体力も多い */
const CARDS = [0, 1, 2, 3];   // えらべる禁止カードの枚数。難易度とは別にえらぶ
const LEVELS = {   // top: コンピューターの団員の、攻撃力と体力の上限。hp: 人の団長の、はじめの体力（60なら、それより少ない団長は60で始まる）。hps: 団長ごとの、はじめの体力。wise: かしこい相手。mind: 対戦から学んだ頭を使う（slip: 読みちがい、roll: 引き直しを試す回数、swap: 入れ替えを試す人数、love: 受け持ちの種族を集める気持ち、pace: 夜が進むほど、たくさん集める）。foe: 第3夜から、相手がもらうコインの増減。each: 何夜ごとか
  easy:    { name: '朝飯前', hp: 60, top: 10000, wise: 0, foe: -1, each: 1, say: 'はじめての方でも<br>楽しめる難易度です。', rec: '最初はここから' },
  normal:  { name: '腕だめし', wise: 1, foe: -1, each: 1, say: 'ここから相手の<br class="w">強さが<br class="n">手ごわく<br class="w">なってきます。' },
  hard:    { name: '真剣勝負', wise: 1, mind: { slip: .025, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '腕に覚えのある方に<br>向けた難易度です。' },
  super:   { name: '百鬼夜行', wise: 1, mind: { slip: .016, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '少しの油断が<br>命取りになります。' },
  inferno: { name: '地獄の大一番', wise: 1, mind: { slip: 0, roll: 2, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '江戸でいちばん<br>手ごわい難易度です。' }
};
const foeGold = (g, p) => { const l = g.tale ? TALES[g.tale.ch] : LEVELS[g.level]; return l && p.idx >= (g.seats || 1) && g.turn >= 3 && g.turn % l.each === 0 ? l.foe : 0; };
const POINTLESS = { item: ['suzu', 'hagane'], reroll: ['mina'], kiwami: ['hina'], captain: [] };   // 禁止カードのせいで力が無意味になる団長は、候補に出さない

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

const lastKinds = p => Object.keys(p.kinds || {}).filter(i => !SPELLS[i].gate).slice(-2);   // 星座の導き手が控えに加える2種類
const PEDDLER = { nights: [6, 9], goods: ['shokyu', 'chukyu', 'shippo'] };
function startTurn(g) {
  g.turn++;
  if (g.players.some(p => p.wise) || (g.level && !g.tale && LEVELS[g.level].wise)) g.seen = g.players.map(p => ({ L: p.shown, i: infoOf(p) }));
  alivePlayers(g).forEach(p => {
    p.gold = Math.min(10, (p.purse || PURSE) - 1 + g.turn) + (pw(p) === 'zeni' && g.turn >= 4 ? 2 : 0) + (p.pay || 0) + (p.banGot = banPay(p)) + foeGold(g, p) + (g.tale ? taleGold(g, p) : 0) + p.nextGold;
    p.board.concat(p.hand).forEach(u => { freshUnit(u); if (u.upN) { u.upN = 0; u.up = (u.up || 0) + 1; } }); p.nextGold = 0; p.spellsCast = 0; p.twice = 0; p.lastTriple = null; p.kinds = {}; p.ended = false; p.skillUsed = false; p.fed = 0; p.freeBuy = 0; p.night = g.turn;
    p.bought = 0; p.rolled = 0; if (p.rank < rankMax(p)) p.upCost = Math.max(0, p.upCost - 1);
    p.mari = p.mariUp || 0; p.mariUp = 0; const kept = p.frozen ? p.shop.slice() : []; rollShop(g, p, p.frozen);   // マリの力は、新しく並ぶ団員に shopFit で付く
    p.frozen = false;
    p.freeRerolls = (pw(p) === 'mina' ? 2 : 0) + (p.land === 'tide' ? 2 : 0) + (p.gift === 'kobin' ? 2 : 0);
    const m0 = p.board.filter(u => u.ward).map(u => u.uid), m1 = p.wUp || 0;
    p.board.slice().forEach(u => { fire(u, 'onTurnStart', g, p, u); });
    if (p.isHuman) p.morn = { m: p.mari, s: p.mari ? p.shop.filter(u => !kept.includes(u)).map(u => u.uid) : [], w: (p.wUp || 0) - m1, u: p.board.filter(u => u.ward && !m0.includes(u.uid)).map(u => u.uid) };
    if (g.tale) taleNight(g, p);
    settleHand(g, p); tame(p);
    if (PEDDLER.nights.includes(g.turn) && !ban(p, 'item')) { p.discover = PEDDLER.goods.slice(); p.peddler = 1; }
  });
  makePairs(g);
}

function checkTriple(g, p) {
  if (ban(p, 'kiwami')) return;
  for (let guard = 0; guard < 10; guard++) {
    const all = p.board.concat(p.hand).filter(u => isUnit(u) && !u.golden && (!D[u.id].token || u.id === 'sumi') && !noTri(p, u.id));
    const cnt = {};
    let hit = null;
    all.forEach(u => { cnt[u.id] = (cnt[u.id] || 0) + 1; if (cnt[u.id] >= 3) hit = u.id; });
    if (!hit) return;
    const three = all.filter(u => u.id === hit).slice(0, 3);
    const d = D[hit];
    const gold = makeUnit(g, hit, true);
    three.forEach(u => {
      gold.atk += u.atk - d.atk; gold.hp += u.hp - d.hp;
      if (u.got) gold.got = Object.assign(gold.got || {}, u.got); KW.concat(SUPS).forEach(k => { if (u[k] && !exOf(u, k) && holds(gold, k)) gold[k] = true; });
      if (u.parts) gold.parts = (gold.parts || []).concat(u.parts); if ((u.up || 0) > (gold.up || 0)) gold.up = u.up; if (u.upN) gold.upN = 1;
      let i = p.board.indexOf(u); if (i >= 0) p.board.splice(i, 1);
      i = p.hand.indexOf(u); if (i >= 0) p.hand.splice(i, 1);
    });
    three.forEach(u => KW.concat(SUPS).forEach(k => { if (u[k] && exOf(u, k) && may(gold, k)) exAdd(gold, k); }));
    gold.reward = true;
    p.hand.push(gold);
    p.lastTriple = hit;
    if (pw(p) === 'hina') p.pay = (p.pay || 0) + 1;
  }
}

/* 団員を雇う値段。ロクは、今のランクの団員が1枚安い */
const costOf = id => D[id].cost || (D[id].clan === 'none' ? COST_NONE : COST_BUY);   // 団員の値段。無所属は安い
const hireCost = (p, u) => costOf(u.id) - (pw(p) === 'roku' && D[u.id].tier === p.rank ? 1 : 0);
const buyCost = (p, u) => p.freeBuy > 0 ? 0 : hireCost(p, u);
/* onStage: 続けて舞台に出すとき。控えに空きがなくても雇える */
function buy(g, p, i, onStage, onto) {
  const u = p.shop[i];
  if (!u) return '団員がいません';
  const cost = buyCost(p, u);
  if (buyFull(p)) return `「まとめ買い 禁止」のため、1夜に雇うことができるのは${BAN_BUY}人までです`;
  if (onStage && !onto && !canPlay(p, u)) onStage = false;
  if (p.gold < cost) return 'コインが足りません';
  if (p.hand.length >= handMax(p)) {
    const same = x => isUnit(x) && x.id === u.id && !x.golden, merge = !ban(p, 'kiwami') && p.hand.some(same) && p.hand.concat(p.board).filter(same).length >= 2;   // 3人そろえば1枚にまとまる
    if (!merge && !(onStage && (p.board.length < boardMax(p) || onto))) return HAND_FULL + (p.board.length < boardMax(p) ? '出店から舞台に直接引っ張ると雇うことができます。' : '控えの札を使うか、売るか、捨てて空きを作ってください。');
  }
  p.gold -= cost;
  if (p.freeBuy > 0) p.freeBuy--; p.bought = (p.bought || 0) + 1;
  p.shop.splice(i, 1); u.fav = false;
  p.hand.push(u);
  p.hires = (p.hires || 0) + 1;
  p.board.slice().forEach(b => fire(b, 'onBuy', g, p, b, u));
  checkTriple(g, p);
  return null;
}

function buySpell(g, p) {
  if (!p.spell) return 'アイテムがありません';
  const s = SPELLS[p.spell];
  if (p.gold < s.cost) return 'コインが足りません';
  if (p.hand.length >= handMax(p)) return HAND_FULL + (s.target ? '団員に直接重ねると、買ってすぐに使えます。' : '舞台に直接引っ張ると、買ってすぐに使えます。');
  p.gold -= s.cost;
  giveSpell(g, p, p.spell);
  p.spell = null;
  return null;
}

function aimSpell(p, sid, targetUid) {   // 使う相手を調べる。{ t } か { err } を返す
  const s = SPELLS[sid];
  if (gateDone(p, sid)) return { err: 'この関所の効果はもう働いています' };
  if (s.target !== 'ally') return { t: null };
  const t = p.board.find(u => u.uid === targetUid);
  if (!t) return { err: '舞台の団員に重ねると使えます' };
  return s.ok && !s.ok(t) ? { err: s.kw ? `${D[t.id].name}は${noWhy(t)}「${KEYWORDS[s.kw].name}」を持つことができません` : 'その団員には使えません' } : { t: t };
}
/* 2回目も効くアイテム。出店を替える鈴と、変化の七宝は入れない。技能を付けるものは、2回目で「超」になる */
const STACK = ['onigiri', 'toishi', 'kinotate', 'hesokuri', 'kubiwa', 'nefuda', 'ozara', 'hoshisuna', 'utsushie', 'ryuhige', 'senryo', 'dokubin', 'omamori', 'waraji', 'hane'];
const twiceOf = (p, sid) => ((p.twice || 0) >= TWICE || (sid && !STACK.includes(sid)) ? 1 : repeat(p.board, 'futago'));   // 双子星の姉妹で、今何回働くか
/* 機巧の種族の力: 舞台の機巧 t にアイテムを使うと、舞台のほかの機巧にも同じ効果が働く。「写し絵」は、選んだ1人だけ */
const SOLO = ['utsushie'];
const kinOf = (p, sid, t) => (t && SPELLS[sid].target === 'ally' && !SOLO.includes(sid) && isC(t, 'kiko') ? p.board.filter(b => b !== t && isC(b, 'kiko') && (!SPELLS[sid].ok || SPELLS[sid].ok(b))) : []);
const alsoOf = (p, sid, t) => kinOf(p, sid, t).concat(t && !SOLO.includes(sid) ? p.board.filter(b => b.id === 'suisei' && b !== t && !(isC(t, 'kiko') && isC(b, 'kiko'))) : []);   // t に使うと、いっしょに効果を受ける団員（彗星の騎士も）
function runSpell(g, p, sid, t) {
  const n = twiceOf(p, sid); if (n > 1) p.twice = (p.twice || 0) + 1;
  const w = t ? (isC(t, 'kiko') ? t : null) : p.board.find(u => isC(u, 'kiko')), a0 = w ? w.atk : 0, h0 = w ? w.hp : 0;
  const a1 = t ? t.atk : 0, h1 = t ? t.hp : 0, kin = kinOf(p, sid, t); times(n, () => SPELLS[sid].fx(g, p, t)); kin.forEach(b => times(n, () => SPELLS[sid].fx(g, p, b)));
  if (p.isHuman) p.kin = kin.length;
  if (w && (w.atk > a0 || w.hp > h0)) { const k = bondK(p); addMk(p, Math.ceil((w.atk - a0) * k), Math.ceil((w.hp - h0) * k)); }   // 機巧の力
  if (t && !SOLO.includes(sid)) p.board.slice().forEach(b => { if (b.id === 'suisei' && b !== t) times(n * m(b), () => SPELLS[sid].fx(g, p, b)); });
  p.spellsCast++; p.spellsAll = (p.spellsAll || 0) + 1; p.kinds = p.kinds || {}; delete p.kinds[sid]; p.kinds[sid] = 1;   // 使った順（同じ物は、あとの方で数える）
 
  if (t) fire(t, 'onFed', g, p, t, Math.max(0, t.atk - a1), Math.max(0, t.hp - h1));   // 大食い力士: このアイテムで増えた分
  p.board.slice().forEach(b => fire(b, 'onSpell', g, p, b));
}
/* 出店のアイテムを、控えに入れずにそのまま使う */
function buyCast(g, p, targetUid) {
  const sid = p.spell;
  if (!sid) return 'アイテムがありません';
  if (p.gold < SPELLS[sid].cost) return 'コインが足りません';
  const a = aimSpell(p, sid, targetUid);
  if (a.err) return a.err;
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
  if (u.been) return;   // 控えに戻した団員は、もう一度出しても「名乗り」などが働かない
  const d = D[u.id];
  if (isC(u, 'hoshi')) times(bond(p, 'hoshi') * m(u), () => giveSpell(g, p, 'onigiri'));   // 星霊の力
  if (d.onPlay && !ban(p, 'onplay')) { const pu = PU, pk = PK; PU = s; PK = u.golden ? 2 : 1; d.onPlay(g, p, s); PU = pu; PK = pk; }
  p.board.slice().forEach(b => { if (b !== s) fire(b, 'onAllyPlayed', g, p, b, u); });
  prize(g, p, u);
}
/* 「極」のごほうび: 舞台に出す・合体する・くべる、のどれでも、1度だけもらえる */
function prize(g, p, u) {
  if (!u.reward) return;
  u.reward = false;
  const tier = Math.min(rankMax(p), p.rank + 1);
  const opts = [];
  for (let k = 0; k < 3; k++) { const id = drawId(g, 0, tier, opts); if (id) opts.push(id); }
  if (opts.length) p.discover = opts;
}
/* 合体: 機巧を、舞台の機巧に重ねて1体にする。攻撃力・体力・技能・力を全部足す */
const canJoin = (u, t) => isUnit(u) && isUnit(t) && u !== t && isC(u, 'kiko') && isC(t, 'kiko');
function join(g, p, u, t) {
  t.atk += u.atk; t.hp += u.hp; KW.forEach(k => { if (u[k]) endow(t, k, u); }); if ((u.up || 0) > (t.up || 0)) t.up = u.up; if (u.upN) t.upN = 1;
  p.board.slice().forEach(b => fire(b, 'onMerge', g, p, b, t, u));
  t.parts = (t.parts || []).concat({ id: u.id, golden: !!u.golden }, u.parts || []);
}
function merge(g, p, handIdx, targetUid) {   // 控えの機巧を、舞台の機巧に重ねる
  const u = p.hand[handIdx], t = p.board.find(x => x.uid === targetUid);
  if (!u || !t) return '団員がいません';
  if (!canJoin(u, t)) return '合体できるのは機巧どうしだけです';
  p.hand.splice(handIdx, 1); join(g, p, u, t); enter(g, p, u, t);
  return null;
}
function mergeBoard(g, p, i, targetUid) {   // 舞台の機巧どうしを合体する
  const u = p.board[i], t = p.board.find(x => x.uid === targetUid);
  if (!u || !t) return '団員がいません';
  if (!canJoin(u, t)) return '合体できるのは機巧どうしだけです';
  p.board.splice(i, 1); join(g, p, u, t);
  return null;
}

function pickDiscover(g, p, i) {
  if (!p.discover) return '選べるものがありません';
  const id = p.discover[i];
  if (!id) return '選べません';
  if (p.peddler && SPELLS[id] && gateHeld(p, id)) return gateDone(p, id) ? 'この関所の効果はもう働いています' : 'この関所はもう持っています';
  p.discover = (p.discoverQ && p.discoverQ.shift()) || null; p.peddler = 0;
  if (SPELLS[id]) { take(g, p, { uid: 's' + (g.uidc++), sp: id }); return null; }
  g.pool[id]--;
  take(g, p, fresh(g, p, id));
  checkTriple(g, p);
  return null;
}

function sellValue(p, u) { if (u.id === 'sumi') return GAIN_SELL; if (D[u.id].token) return 0; return GAIN_SELL + (D[u.id].sellBonus ? D[u.id].sellBonus * m(u) : 0) + (pw(p) === 'tome' ? (p.soldNight === p.night ? 1 : 3) : 0); }
function sell(g, p, boardIdx) { return sellFrom(g, p, p.board, boardIdx); }
const sellHand = (g, p, i) => (p.hand[i] && p.hand[i].sp ? 'アイテムは売れません' : sellFrom(g, p, p.hand, i));   // 控えから、そのまま売る
function sellFrom(g, p, L, i) {
  const u = L[i];
  if (!u) return '団員がいません';
  L.splice(i, 1);
  p.gold += sellValue(p, u); if (!D[u.id].token) p.soldNight = p.night;
  toPool(g, u);
  fire(u, 'onSold', g, p, u);
  p.board.slice().forEach(b => fire(b, 'onAllySold', g, p, b, u));
  return null;
}

function reroll(g, p) {
  if (rollFull(p)) return '「入れ替え 禁止」のため、今夜はもう入れ替えることはできません';
  if (p.freeRerolls > 0) p.freeRerolls--;
  else if (p.gold >= COST_REROLL) p.gold -= COST_REROLL;
  else return 'コインが足りません';
  p.rolled = (p.rolled || 0) + 1; p.frozen = false;
  p.board.slice().forEach(b => fire(b, 'onReroll', g, p, b));   // 札が消える前に働く
  p.sorted = pw(p) === 'hina';   // ヒナの入れ替えは、いちばん多い種族を必ず含む
  rollShop(g, p, false); p.sorted = false;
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

/* 舞台の団員を控えへ戻す・控えの団員と入れ替える。been: 1度舞台に出た印 */
const handRoom = p => p.hand.length < handMax(p) && !(p.wait && p.wait.length);
function toHand(g, p, i) {
  const u = p.board[i];
  if (!u) return '団員がいません';
  if (!handRoom(p)) return HAND_FULL + (p.hand.some(isUnit) ? '控えの団員に重ねると入れ替えることができます。' : '');
  p.board.splice(i, 1); u.been = true; p.hand.push(u);
  return null;
}
function swapHand(g, p, i, h) {
  const a = p.board[i], b = p.hand[h];
  if (!a || !b) return '団員がいません';
  if (b.sp) return 'アイテムとは入れ替えられません';
  a.been = true; p.board[i] = b; p.hand[h] = a;
  enter(g, p, b, b);
  return null;
}

function move(g, p, from, to) {
  if (from < 0 || from >= p.board.length) return '動かせません';
  const u = p.board.splice(from, 1)[0];
  p.board.splice(Math.max(0, Math.min(to, p.board.length)), 0, u);
  return null;
}

const HAGANE = 50;   // 鍛冶師ハガネが増やすアイテム強化（出店のランクの何倍%か）
function useSkill(g, p, targetUid) {
  const sk = capOf(p.cap).skill;
  if (ban(p, 'captain')) return '「団長の力 禁止」のため、使えません';
  if (!sk) return 'この団長の力は自動で働きます';
  if (p.skillUsed) return '団長の力を使えるのは1夜に1回です';
  if (p.gold < sk.cost) return 'コインが足りません';
  let t = null;
  if (sk.target === 'ally') { t = p.board.find(u => u.uid === targetUid); if (!t) return '舞台の団員を選んでください'; }
  if (pw(p) === 'yami' && p.hp <= 1) return '体力が足りません';
  p.gold -= sk.cost; p.skillUsed = true;
  if (pw(p) === 'yami') { p.hp -= 1; times(2, () => giveCoal(g, p)); }
  return null;
}

/* ---------- ボット ---------- */
/* 札の値打ちの目安。力が「攻撃力や体力いくつ分」にあたるかを、今の旅団との相性から見積もる */
const BLAST = { hinoko: 1, taimatsu: 2, yogan: 2, funka: 3, entei: 2 };
const GIVER = { drone: 2, tsukimi: 1, nagare: 1, gakusha: 1, kenja: 2, suisei: 4, seiza: 2 };
const RUSE = { mebuki: () => 1, kinoko: () => 1, kumanushi: () => 8, wakagi: n => 6 * n, kataribe: n => 2 * n, kafun: n => 2 * Math.min(2, n), tsuta: n => 8 * Math.min(2, n) };   // 年輪が1増えると、毎晩どれだけ多く育つか
const RGROW = 1.2 * GROW, RINGUP = { kataribe: GROW3 / GROW, ibara: GROW3 / GROW, ootsuno: 1, tsuta: 1 };   // 舞台にいるだけで、毎晩年輪を増やす団員
const HAKA_V = 3, ASH_V = .8;
const V_DEATH = { ootsuno: c => c.n * 4.5 * (2 + c.rg), daiseirei: (c, u) => 2 * Math.max(c.n * 5, c.sum * Math.min(topId('daiseirei'), rate('daiseirei', u) + Math.floor(c.rg * SAP)) / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: (c, u) => 1 + 1.5 * u.atk, yotaka: () => 10, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: () => 7, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 22 + 3.2 * c.mk, seikou: c => 27 + 3.6 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => (c.n ? Math.min(c.low, 400) : 0), kafun: c => Math.min(2, c.n) * 2 * (2 + c.rg),  mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * 4 * (5 + c.rg) + RGROW * (c.uses + 2 * 4), tsuta: c => Math.min(2, c.n) * 8 * (3 + c.rg) + RGROW * (c.uses + 8 * Math.min(2, c.n)), oago: c => 1.6 * c.ward * c.wu, wakagi: c => c.n * 6 * (2 + c.rg) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.mori * 10, c.sum * c.mori / Math.max(1, c.n) * Math.min(topId('sennen'), rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg) + RGROW * RINGUP.kataribe * (c.uses + c.n), ibara: c => RGROW * RINGUP.ibara * c.uses, ootsuno: c => RGROW * c.uses, eikyu: (c, u) => (c.n ? Math.min(c.sum, c.sum / c.n * 1.6) * Math.min(topId('eikyu'), rate('eikyu', u)) / 100 : 0), hifuki: c => 2 * (c.coal + c.fl), bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => 9 * c.f };
const coalV = c => (c.homura ? c.coal + c.fl + 1 : 3);
const V_PLAY = { hinoko: coalV, sumiuri: coalV, taimatsu: coalV, hibana: coalV, yogan: coalV, donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => c.cry || 0, yojinbo: c => 3.2 * c.rk, kujiya: () => 7.5, yose: () => 8, chochin: c => 21 * c.bs * (c.kage + 1), kisho: c => KISHO * (c.coal + c.fl) + 40, inseki: () => 8, deshi: c => 4 * c.f, hoshiuri: c => 4 * c.f, gakusha: c => 4 * c.f, ryusei: c => 4 * c.f, futago: c => 4 * c.f, monban: () => 6, jouki: () => 6, ibara: c => c.n ? 13 + 2 * c.rg : 0, tanemaki: c => c.end, mekiki: c => 4 + 1.5 * c.rk, shihan: c => Math.min(2, c.n) * Math.min(50, Math.max(2, c.mean * .5)), oyakata: c => (c.n ? c.n * Math.min(c.low, 400) : 0), hokuto: (c, h) => 6 * c.f + POLAR / 100 * c.f * c.avg * (c.items + 1.2) * h, furashi: c => 18 * c.f, haguruma: c => (c.kiko ? 24 : 12) * c.f, zenmai: c => (c.kiko ? 8 : 4) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 106.7 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5, komori: c => 1.2 * c.bs * (c.kage + 1) };
const BRIEF = ['koke', 'taisho', 'ooname', 'ryusei', 'soken', 'daio', 'shinen', 'tokoyo', 'dancho'];
const STAY = { koke: (c, u) => [2 * m(u) * (4 + c.rg), 0], taisho: (c, u) => [Math.min(2, c.n) * (u.atk + u.hp), 0], soken: (c, u) => [2 * SOKEN * m(u) * (c.kws + 1), 0], dancho: (c, u) => [(c.n ? Math.min(2, c.n) * c.sum / c.n : 0) * Math.min(COMP_MAX, rate('dancho', u) * m(u)) / 100, c.top],
  ooname: (c, u) => [0, 1.6 * m(u) * c.mean], ryusei: c => [0, c.top], daio: c => [0, 3 * c.mean], shinen: c => [0, 6 * Math.min(5, c.n)], tokoyo: c => [0, 2 * c.mean] };
const V_ELSE = {
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 4.6 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 8 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 4.2, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 2 * DRAGON_T * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: (c, h) => 6 * c.items * c.f * h,
  komori: c => c.death, soken: c => 1.2 * SOKEN * (c.kws + 1),
  okina: (c, h) => (c.end + GROW2 / GROW * RGROW * (c.uses + 1)) * h, yakusha: (c, h) => 2 + c.stayN * h + c.stay1, kensei: (c, h, u) => u.atk * .4 * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 14 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.top * 1.2 * h + (c.n ? c.sum / c.n : 0) * .8, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * Math.min(COMP_MAX, (rate('maneki', u) + STEP.maneki) * 2.5) / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h) => 1.6 * (GISHI_X - 1) * (c.avg + c.up + (c.kiko > 1 ? c.mk : 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * 2 * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * 4.2, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.bw * (c.ward + 1) * h * h * 7.0, kaijin: (c, h) => c.bw * (c.ward + 2) * h * h * 7.0 + (c.n ? 1.7 * (4 + c.pay) * h : 0), daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 9 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 8.16, kagefumi: (c, h) => c.bs * (c.kage + 1) * h * h * 1.04, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * 3.12, karitori: (c, h) => 3 + c.n * 4.8 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * Math.min(COMP_MAX, rate('tamakui', u) * 4) / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 3.6 * h, funka: c => 12 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 12 * c.f * h + starWorth((rate('kenja', u) + STEP.kenja * h / 2) * c.f, c, h), suisei: (c, h) => (c.items + .5 + 8) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
const PAY_ALL = { kataribe: (x, u, p) => 2 + 2 * ringOf(p), wakagi: (x, u, p) => 12 + 6 * ringOf(p), sennen: (x, u, p) => (isC(u, 'mori') ? Math.max(10, (u.atk + u.hp) * Math.min(topId('sennen'), rateOf('sennen', x, p)) / 100) : 0), ootsuno: (x, u, p) => 4.5 + ringOf(p) * 2.1, kafun: (x, u, p) => .8 * (2 + ringOf(p)), tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * Math.min(COMP_MAX, RATE.tamakui * 4) / 100), karitori: (x, u, p) => 4.8 * shadeOf(p) };
const WARDPAY = { oago: 2.5, tsurishi: 1, daio: 3 }, BURNER = { hifuki: 1, bakuchiku: 1, hanabi: 2, sumiuri: 1, haikaburi: 1, entei: 4 };
function context(p, u) {
  const c = { low: 1e9, n: 0, ward: 0, guard: 0, kws: 0, end: 0, death: 0, kinds: 0, items: .7, up: p.shopUp || 0, mk: ((p.mkA || 0) + (p.mkH || 0)) / 2, burnt: p.burnt || 0, star: (p.itemUp || 0) / 40, f: 1 + (p.itemUp || 0) / 100, avg: [0, 3, 4, 5, 7, 8, 8][p.rank] || 3, rg: ringOf(p), cf: coalOf(p), rk: p.rank, uses: 0, pay: 0, burn: 0, top: 0, sum: 0, mean: 0, twin: 0, blast: 0, wu: WAVE + (p.wUp || 0) + (p.wA || 0) / 2, ku: SHADE + (p.kUp || 0) + (p.kA || 0) / 2, bw: bond(p, 'ushio'), bs: bond(p, 'kage'), fl: 2 * flameOf(p) * bond(p, 'homura'), coal: 2 * (1 + COALUP * (p.burnt || 0) / COAL) };
  Object.keys(CLANS).forEach(k => { c[k] = 0; });
  const o = p.board.filter(x => x !== u);
  o.forEach(x => { const k = m(x); c.n++; Object.keys(CLANS).forEach(q => { if (isC(x, q)) c[q]++; }); if (x.ward) c.ward++; if (x.guard) c.guard++; c.kws += skillsOf([x]); if (RUSE[x.id]) c.uses += RUSE[x.id](o.length) * k; c.sum += x.atk + x.hp; if (x.id !== 'gakushi') c.low = Math.min(c.low, x.atk + x.hp); c.top = Math.max(c.top, x.twin ? 0 : x.atk); c.mean += x.twin ? 0 : x.atk / Math.max(1, o.length); if (x.twin) c.twin++; if (BLAST[x.id]) c.blast += BLAST[x.id] * k; if (WARDPAY[x.id]) c.pay += WARDPAY[x.id] * k; if (BURNER[x.id]) c.burn += BURNER[x.id] * k; if (GIVER[x.id] && (D[x.id].onTurnStart || x.id === 'seiza')) c.items += .7 * k * GIVER[x.id]; });
  if (u && u.id === 'yakusha') { c.stayN = c.stay1 = 0; o.forEach(x => { if (STAY[x.id]) { const q = STAY[x.id](c, x); c.stayN += q[0]; c.stay1 += q[1]; } }); if (pw(p) === 'dai') c.stayN += 10 * p.rank * (c.n + 1); if (pw(p) === 'raiden') c.stay1 += c.mean; }
  c.pay *= c.wu / WAVE; RACES.forEach(k => { if (c[k]) c.kinds++; }); if (c.homura) c.burn += c.n > 5 ? 1.5 : .5;   // 控えの団員も、くべていく
  o.forEach(x => { if (V_END[x.id]) c.end += V_END[x.id](c, x) * m(x); if (V_DEATH[x.id]) c.death += V_DEATH[x.id](c, x) * m(x); });
  return c;
}
/* 結束に近づくほど、同じ種族を高く見る */
const starWorth = (pct, c, h) => pct / 100 * c.avg * (c.items + 1.2) * h * (h + 1) / 2;   // 毎晩アイテムを強くしていったとき、これから何点分になるか
const softBond = n => n <= 1 ? 1 : n < BOND[0] ? 1 + (n - 1) / (BOND[0] - 1) : n < BOND[1] ? 2 + (BONDX - 2) * (n - BOND[0]) / (BOND[1] - BOND[0]) : BONDX;
const ROBO = 3;   // 機巧が1体ふえるごとに、毎晩のアイテムの効き目が1人分ふえる
function bondValue(u, p, c, h, t) {
  const W = { mori: 2 * leafOf(p) * h, kage: .85 * c.ku * h, ushio: .6 * c.wu * h, homura: 2 * flameOf(p) * (1 + c.burn * .5) * h, hoshi: starWorth(9, c, h) + 4 * c.f, kiko: (4 + ROBO * c.items * c.f) * h }; let best = 0;
  RACES.forEach(r => {
    if (!isC(u, r)) return; let n = 0; p.board.forEach(x => { if (x !== u && isC(x, r)) n++; });
    const T1 = (softBond(n + 1) + bondOf(n + 1)) / 2, T0 = (softBond(n) + bondOf(n)) / 2, each = r === 'mori' || r === 'kage' || r === 'ushio';
    best = Math.max(best, W[r] * ((T1 - 1) + (T1 - T0) * (each ? n : 1)));
  });
  return best * (t < 4 ? .4 : 1);
}
const EYE = [0.8, 1.1, 0.7, 1, 0.6, .35, 1, 1, 1, 1, 1];   // 護符・腐食・怨恨・連撃・薙ぎ払い・かばう、倒れたとき・毎晩・名乗り・そのほか・結束
function unitValue(u, p) {
  const K = p.wise ? WZ(p).eye : EYE, d = D[u.id], k = m(u), c = context(p, u), here = p.board.indexOf(u) >= 0, t = p.night || 1, h = p.wise ? wiseSpan(p, t) : t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
  let v = u.atk + u.hp + d.tier;
  if (u.ward) v += u.atk * K[0] + 1;
  if (u.venom) v += 2 + t * K[1];
  if (u.revive) v += u.atk * K[2];
  if (u.twin) v += u.atk * K[3] + u.hp * .15;
  if (u.cleave) v += u.atk * K[4];
  if (u.guard) v += 1 + u.hp * K[5];
  if (u.rise2) v += u.atk * K[2] * .7; if (u.ward2) v += u.atk * K[0] * .6; if (u.twin2) v += u.atk * K[3] * .9; if (u.cleave2) v += u.atk * K[4] * 1.5; if (u.guard2) v += u.hp * .1; if (u.venom2) v += t * K[1] * .5;
  if (u.id === 'noraneko' && !here) c.cry = cryBest(p, u).v;
  const vd = V_DEATH[u.id] ? V_DEATH[u.id](c, u) * k : 0, ve = V_END[u.id] ? V_END[u.id](c, u) * k * h : 0, vp = !here && V_PLAY[u.id] ? V_PLAY[u.id](c, h) * k : 0;
  v += vd * K[6] + ve * K[7] + vp * K[8] + (V_ELSE[u.id] ? V_ELSE[u.id](c, h, u) * (u.id === 'taisho' ? 1 : k) * K[9] : 0) + (u.ward ? (c.pay + (isC(u, 'ushio') ? (.5 + c.wu) * k : 0)) * h * (u.ward2 ? 2 : 1) : 0);
  if (isC(u, 'mori')) v += 2 * leafOf(p) * k * h; if (isC(u, 'kage')) v += (u.revive ? 1.7 : .85) * c.ku * k * h; if (isC(u, 'homura') && !c.homura) v += 4 * h; if (!here && isC(u, 'hoshi')) v += 4 * c.f; if (isC(u, 'hoshi')) v += Math.max(0, starWorth(d.tier * STAR_PCT * k, c, h) - 2 * h); if (!here && isC(u, 'kiko')) v += 3;
  p.board.forEach(x => {   // 舞台にいる団員の力との、かみ合わせ
    if (x === u) return; const q = m(x);
    if (PAY_ALL[x.id]) v += PAY_ALL[x.id](x, u, p) * q * h;
    if (x.id === 'komori') v += vd / k * q; else if (x.id === 'okina') v += ve * q; else if (x.id === 'yakusha') { if (STAY[u.id]) { const w = STAY[u.id](c, u); v += w[0] * h + w[1]; } }
    else if (BURNER[u.id] && x.id === 'gouka') v += 3.6 * c.cf * h * q * BURNER[u.id] * (c.n + 1); else if (!here && u.id === 'kisho' && x.id === 'gouka') v += 4 * KISHO * c.cf * (c.n + 1) * q; else if (!here && u.id === 'kisho' && x.id === 'dairyu') v += 2 * DRAGON_T * KISHO * c.cf * q; else if (x.id === 'gishi' && !p.bought && p.shop.includes(u)) v += (GISHI_X - 1) * (u.atk + u.hp) * q; else if (x.id === 'inseki' && u.twin) v += 3 * c.f * q * h; else if (x.id === 'entei' && isC(u, 'homura')) v += 4 * q; else if (x.id === 'monban' && u.guard) v += c.rk * q * h; else if (x.id === 'soken') v += 1.2 * SOKEN * q * skillsOf([u]);
    else if (x.id === 'shiro' && isC(u, 'kiko')) v += Math.max(3, (u.atk + u.hp) * Math.min(COMP_MAX, rate('shiro', x) * q) / 100 * c.n * .5) * h; else if (RINGUP[x.id] && RUSE[u.id]) v += RGROW * RINGUP[x.id] * RUSE[u.id](c.n) * q * h;
    else if (D[x.id].onSpell && GIVER[u.id]) v += 1.5 * q * GIVER[u.id];
  });
  v += bondValue(u, p, c, h, t) * K[10];
  if (u.golden) v += 5;
  if (p.wise) return wiseValue(u, p, v, t);
  if (p.fav && isC(u, p.fav)) v += (p.zeal || 3) * Math.max(1, t * .3);   // 夜がふけるほど数字が大きくなるので、好みの重みも合わせる
  return v;
}
function ownedCount(p, id) { return p.board.concat(p.hand).filter(u => isUnit(u) && u.id === id && !u.golden).length; }
function handUnits(p) { return p.hand.filter(isUnit); }

const PED_SHIPPO = 5, PED = { chukyu: 3, shippo: 2, shokyu: 1 };   // 行商人から、コンピューターが選ぶ順
const botPed = (p, id) => PED[id];
const g0 = null;
function botItem(p) {   // 変化の七宝で、いま一番うれしいアイテム
  const n = p.board.length, top = p.board.reduce((x, u) => Math.max(x, u.atk), 0), pair = p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2);
  const R = robN(p), v = { ryuhige: n ? 14 * R : 0, senryo: 3.2 * n, ozara: 1.6 * n, waraji: n ? 6 + Math.max(top, robKw(p, 'waraji')) * .4 : 0, hane: n ? 6 + Math.max(top, robKw(p, 'hane')) * .25 : 0, dokubin: n ? 6 * R : 0, omamori: n ? 5 + Math.max(top, robKw(p, 'omamori')) * .15 : 0, hoshisuna: n ? itemWorth(g0, p, 'hoshisuna') : 0, utsushie: pair ? 24 : n ? 5 : 0, kubiwa: n ? 3 * R : 0, kinotate: n ? 2 * R : 0, toishi: n ? 2.8 * R : 0, onigiri: n ? 2.6 * R : 0, hesokuri: 3, nefuda: 3, yobisuzu: 1, shokyu: gateWorth(p, 'shokyu'), chukyu: gateWorth(p, 'chukyu'), shippo: PED_SHIPPO };
  if (p.peddler) p.discover.forEach(id => { v[id] = gateHeld(p, id) ? -1 : botPed(p, id); });
  let b = 0; p.discover.forEach((id, i) => { if ((v[id] || 0) > (v[p.discover[b]] || 0)) b = i; }); return b;
}
const GATE_V = { shokyu: 26, chukyu: 44 };   // コンピューターが見る値打ち。早い夜ほど高い
const gateWait = (p, sid) => !!SPELLS[sid].gate && SPELLS[sid].gate.some(t => t >= p.rank);   // 止めるランクより上がるまで、使わずに持っておく
function gateWorth(p, sid) { return SPELLS[sid].gate.every(t => t < p.rank) ? GATE_V[sid] * Math.max(0, 1 - Math.max(0, (p.night || 1) - 6) / 8) : 0; }
const robots = p => p.board.filter(x => isC(x, 'kiko')), robN = p => Math.max(1, robots(p).length);
const TRAIT_ITEM = { waraji: 'twin', hane: 'revive', dokubin: 'venom', omamori: 'ward', kubiwa: 'guard', kinotate: 'guard' };
const robKw = (p, sid) => { const q = TRAIT_ITEM[sid], L = robots(p).filter(u => holds(u, q) && !u[SUP[q]]); return L.length > 1 ? L.reduce((n, u) => n + u.atk * (u[q] ? .5 : 1), 0) : 0; };   // 技能を付けるアイテムで、機巧全員が得をする分（持っていない機巧の攻撃力の合計）
/* 星の砂を x に使うと、いくつ分の得か。機巧なら、ほかの機巧も1.5倍になり、使った機巧に付いた分が、出店の機巧にも付く */
function sunaGain(p, x) {
  const q = u => (u.atk + u.hp) * SUNA / 100, t = p.night || 1, h = t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
  return q(x) * (x.id === 'rikishi' ? 1 + m(x) : 1) + (isC(x, 'kiko') ? robots(p).reduce((n, u) => n + (u === x ? 0 : q(u)), 0) + (robots(p).length > 1 || p.fav === 'kiko' ? q(x) * bondK(p) * h * .7 : 0) : 0);
}
function itemWorth(g, p, sid) {
  if (SPELLS[sid].gate) return gateWorth(p, sid);
  const n = p.board.length, u = x => upItem(p, x), t = p.night || 1, h = t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
  if (sid === 'hoshisuna') return p.board.reduce((v, x) => Math.max(v, sunaGain(p, x)), 0);
  const each = { onigiri: [2, 2], toishi: [3, 0], kinotate: [0, 1], kubiwa: [0, 3], ryuhige: [10, 10], ozara: [1, 1], senryo: [2, 2] }[sid]; if (!each || !n) return 0;
  const a = each.reduce((x, y) => x + (y ? u(y) : 0), 0), all = SPELLS[sid].target ? robN(p) : n, k = p.board.some(x => isC(x, 'kiko')) ? bondK(p) : 0, mk = p.board.filter(x => isC(x, 'kiko')).length;
  return a * all + (mk > 1 || p.fav === 'kiko' ? a * k * h * .7 : 0);
}
function botStar(g, p, all) {   // 星霊の力: 元が取れそうなら使う
  for (let i = 0; i < 8; i++) { const q = starPlan(g, p); if (!q || p.gold < q.cost) return; if (!q.cost) { starUp(g, p); continue; } const c = context(p, null), t = p.night || 1, h = t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
    if (q.pct / 100 * c.avg * (c.items + 1.2) * h * 1.3 < (all ? 1 : p.wise ? WZ(p).star : 4)) return; starUp(g, p); }
}
const KIKO_ITEMS = ['onigiri', 'toishi', 'kinotate', 'kubiwa', 'hoshisuna', 'ryuhige'];   // 団員1人の攻撃力や体力を上げるアイテム
function botCastAll(g, p) {
  for (let n = 0; n < 12; n++) {
    settleHand(g, p); const hi = p.hand.findIndex(c => c.sp && !gateWait(p, c.sp));
    if (hi < 0) return;
    const sid = p.hand[hi].sp, s = SPELLS[sid];
    let t = null;
    if (s.target === 'ally') {
      if (!p.board.length) return;
      const b = p.board;
      const best = (f, filt) => { const c = filt ? b.filter(filt) : b; if (!c.length) return null; let x = c[0]; c.forEach(u => { if (f(u) > f(x)) x = u; }); return x; };
      if (sid === 'kubiwa' || sid === 'kinotate') t = best(u => u.hp, u => !u.guard && holds(u, 'guard')) || best(u => u.hp, u => !u.guard2 && holds(u, 'guard'));
      else if (sid === 'omamori') t = best(u => u.atk, u => !u.ward && holds(u, 'ward')) || best(u => u.atk * (isC(u, 'ushio') ? 2 : 1), u => !u.ward2 && holds(u, 'ward'));
      else if (sid === 'hane') t = best(u => u.atk, u => !u.revive && holds(u, 'revive')) || best(u => u.atk, u => !u.rise2 && holds(u, 'revive'));
      else if (sid === 'waraji') t = best(u => u.atk, u => !u.twin && holds(u, 'twin')) || best(u => u.atk, u => !u.twin2 && holds(u, 'twin'));
      else if (sid === 'dokubin') t = best(u => (u.twin ? 50 : 0) + (u.cleave ? 30 : 0) + u.hp - u.atk, u => !u.venom && holds(u, 'venom')) || best(u => u.hp, u => !u.venom2 && holds(u, 'venom'));
      else if (sid === 'utsushie') t = best(u => (ownedCount(p, u.id) >= 2 ? 100 : 0) + D[u.id].tier, u => !u.golden && !D[u.id].token);
      else if (sid === 'hoshisuna') t = best(u => sunaGain(p, u));
      else if (['onigiri', 'toishi', 'ryuhige'].includes(sid) && b.some(u => u.id === 'rikishi')) t = b.find(u => u.id === 'rikishi');
      else if (sid === 'toishi') t = best(u => u.hp + (u.ward ? 5 : 0) + (u.twin ? 6 : 0) + (u.cleave ? 5 : 0));
      else t = best(u => unitValue(u, p));
      if (t && sid !== 'hoshisuna' && !isC(t, 'kiko') && KIKO_ITEMS.includes(sid) && (p.fav === 'kiko' || b.filter(u => isC(u, 'kiko')).length > 1)) t = best(u => unitValue(u, p) - ((sid === 'kubiwa' || sid === 'kinotate') && u.guard ? 6 : 0), u => isC(u, 'kiko')) || t;
      if (TRAIT_ITEM[sid] && !(t && isC(t, 'kiko')) && robKw(p, sid) > (t ? t.atk : 0)) t = best(u => u.atk, u => isC(u, 'kiko') && holds(u, TRAIT_ITEM[sid]) && !u[TRAIT_ITEM[sid]]) || t;   // 技能を付けるアイテムは、機巧に使えば全員に付く
      if (!t) t = best(u => unitValue(u, p), s.ok);
      if (!t) { p.hand.splice(hi, 1); continue; }
      if (t.id === 'suisei' && sid !== 'utsushie') t = best(u => unitValue(u, p), u => u.id !== 'suisei' && (!s.ok || s.ok(u))) || t;
    }
    if (cast(g, p, hi, t ? t.uid : null)) { p.hand.splice(hi, 1); }
    while (p.discover && SPELLS[p.discover[0]]) pickDiscover(g, p, botItem(p));
  }
}

/* のら猫の左に置く相手: 名乗りの値打ちがいちばん高い団員。{ i: その場所（いなければ -1）, v: 値打ち } */
function cryWorth(p, x, c, h) {
  let v = 0; const one = (id, k) => { if (id !== 'noraneko' && V_PLAY[id]) v += V_PLAY[id](c, h) * k; };
  one(x.id, m(x)); (x.parts || []).forEach(q => one(q.id, q.golden ? 2 : 1)); return v;
}
function cryBest(p, u) {
  const t = p.night || 1, h = p.wise ? wiseSpan(p, t) : t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7; let i = -1, v = 0;
  if (ban(p, 'onplay')) return { i, v };
  p.board.forEach((x, k) => { if (x === u) return; const w = cryWorth(p, x, context(p, x), h); if (w > v) { v = w; i = k; } }); return { i, v };
}
function churn(p, u) { return 0; }   // 舞台がいっぱいのとき、1人売って u を出すと、どれだけ得か
function botPos(p, u) {
  const b = p.board, n = b.length; if (!n) return 0;
  if (u.id === 'noraneko') { const q = cryBest(p, u); return q.i < 0 ? n : q.i + 1; }   // 左隣の名乗りをもう1度働かせる
  const top = f => { let i = 0; b.forEach((x, k) => { if (f(x) > f(b[i])) i = k; }); return i; };
  if (u.id === 'ibara') return top(x => x.hp + (x.guard ? 0 : 3));                     // 右隣に効く
  if (u.id === 'nakagai') return top(x => x.ward ? -1 : x.atk) + 1;                   // 左隣に効く
  if (u.id === 'shihan') { let best = n, v = -1; for (let i = 0; i <= n; i++) { const w = (b[i - 1] ? Math.min(40, b[i - 1].atk) : 0) + (b[i] ? Math.min(40, b[i].atk) : 0); if (w > v) { v = w; best = i; } } return best; }
  if (u.id === 'donguri' || u.id === 'hanabi' || u.id === 'taisho') { let best = n, v = -1; for (let i = 0; i <= n; i++) { const w = (b[i - 1] ? Math.min(10, b[i - 1].atk) : 0) + (b[i] ? Math.min(10, b[i].atk) : 0); if (w > v) { v = w; best = i; } } return best; }
  return n;
}
/* f を t にくべると、攻撃力と体力いくつ分の得か */
function feedGain(p, f, t) {
  const b = burnPlan(p, f, t), o = p.board.filter(x => x !== f), h = (p.night || 1) <= 6 ? 3 : (p.night || 1) <= 10 ? 2.4 : 1.7; let v = b.a + b.h;
  b.kw.forEach(q => { v += q === 'twin' ? t.atk + b.a : q === 'ward' ? (t.atk + b.a) * .8 : q === 'cleave' ? (t.atk + b.a) * (t.cleave ? 1.2 : .6) : q === 'revive' ? (t.atk + b.a) * .5 : 8; });
  o.forEach(x => { const q = m(x); if (x.id === 'haikaburi') v += 3 * q; else if (x.id === 'gouka') v += 2 * o.length * q; else if (x.id === 'dairyu') v += (x.atk + x.hp) * roomOf(x, rate('dairyu', x) * q, 'dairyu') / 100 + 2 * DRAGON_T * coalOf(p) * q; else if (x.id === 'taimatsu') v += 1.6 * q; else if (x.id === 'funka') v += 2.4 * q; else if (BURNER[x.id] && x.id !== 'entei') v += 2 * h * q; });
  return v + (f.id === 'hibana' ? 5 * m(f) : f.id === 'bakuchiku' ? 6 * m(f) * o.length : 0);
}
function hearth(p, no) {   // くべる先: 連撃・薙ぎ払い・護符を持つ焔族、なければいちばん強い焔族
  let b = null, v = -1; p.board.forEach(t => { if (t === no || !isC(t, 'homura')) return; const w = (t.atk + t.hp) * (1 + (t.twin ? .6 : 0) + (t.cleave ? .5 : 0) + (t.ward ? .35 : 0) + (t.id === 'dairyu' ? .8 : 0)); if (w > v) { v = w; b = t; } }); return b;
}
const skyHold = (p, u) => !!D[u.id].sky && p.skyWay !== 'board' && p.board.length >= boardMax(p);   // 控えのまま働くので、舞台の場所を取らない
const spareUnit = (p, u) => !u.reward && !u.golden && ownedCount(p, u.id) < 2;
const canJoinAny = (p, u) => isC(u, 'kiko') && p.board.some(t => canJoin(u, t));
function hostOf(p, u) {   // 合体先: 連撃・薙ぎ払い・護符・からくり大将を持つ機巧、なければいちばん強い機巧
  const L = p.board.filter(t => canJoin(u, t)); let b = L[0], v = -1;
  L.forEach(t => { const w = (t.atk + t.hp) * (1 + (t.twin ? .6 : 0) + (t.cleave ? .5 : 0) + (t.ward ? .35 : 0) + (t.guard ? .4 : 0) + (t.id === 'taisho' ? .8 : 0) + (t.id === 'nejimaki' ? .8 : 0)); if (w > v) { v = w; b = t; } });
  return b;
}
const holdRing = (p, u) => (D[u.id].rest || u.id === 'tanemaki') && !p.rush && !u.golden && p.hp > 12 && p.board.length >= (p.holdAt || boardMax(p)) && (u.slept || 0) < (p.hold || 1) && (D[u.id].tier >= (p.holdT || 3) || u.id === 'donguri') && p.board.some(x => RUSE[x.id]);   // 舞台がいっぱいなら、控えで年輪を増やしてから出す
function botCoal(g, p) {   // 炭の使い道。1つ動いたら true
  const room = p.board.length < boardMax(p), done = p.board.findIndex(u => u.id === 'sumi' && !u.reward), ho = hearth(p);
  if (done >= 0) { if (ho) feed(g, p, 'board', done, ho.uid); else sell(g, p, done); return true; }
  const gold = p.hand.find(u => u.id === 'sumi' && u.golden);
  if (gold) {
    if (room) { play(g, p, p.hand.indexOf(gold), p.board.length); return true; }
    if (ho) { feed(g, p, 'hand', p.hand.indexOf(gold), ho.uid); return true; }   // 満員でも、そのままくべられる
    let w = 0; p.board.forEach((u, i) => { if (unitValue(u, p) < unitValue(p.board[w], p)) w = i; });   // 満員なら、ごほうびのほうが強いときだけ場所を空ける
    const L = BUYABLE.filter(id => D[id].tier === Math.min(rankMax(p), p.rank + 1)), v = L.reduce((n, id) => n + unitValue(makeUnit(g, id), p), 0) / Math.max(1, L.length);
    if (!p.board[w].reward && unitValue(p.board[w], p) < v * 1.2) { const h2 = hearth(p, p.board[w]); if (h2 && !canJoin(p.board[w], h2) && mayFeed(p, p.board[w])) feed(g, p, 'board', w, h2.uid); else sell(g, p, w); return true; }
  }
  const co = p.hand.find(u => u.id === 'sumi' && !u.golden), way = p.coalWay || (pw(p) === 'yami' ? (ho ? 'feed' : 'sell') : '') || (ho && (p.night || 1) > 10 ? 'feed' : 'hold'); if (!co) return false;
  if (way === 'feed' && ho) { feed(g, p, 'hand', p.hand.indexOf(co), ho.uid); return true; }
  if ((room || p.wise) && (way === 'sell' || ban(p, 'kiwami') || p.hand.length > 7)) { if (p.wise) { sellHand(g, p, p.hand.indexOf(co)); return true; } play(g, p, p.hand.indexOf(co), p.board.length); return true; }
  return false;
}
function botPlayHand(g, p) {
  for (let n = 0; n < 30; n++) {
    settleHand(g, p);
    if (p.discover && SPELLS[p.discover[0]]) { pickDiscover(g, p, botItem(p)); continue; }
    if (p.discover) {
      let bi = 0, bv = -1;
      p.discover.forEach((id, i) => { const v = p.wise ? wisePick(g, p, id) : unitValue(makeUnit(g, id), p) + (ownedCount(p, id) ? 6 : 0) + rand(g); if (v > bv) { bv = v; bi = i; } });
      pickDiscover(g, p, bi);
      continue;
    }
    if (botCoal(g, p)) continue;
    const hu = handUnits(p).filter(u => !holdRing(p, u) && !skyHold(p, u) && u.id !== 'sumi');
    const fb = hu.find(u => D[u.id].onBurned && spareUnit(p, u)), fh = fb && mayFeed(p, fb) && hearth(p); if (fh && canBurn(fb, fh) && feedGain(p, fb, fh) > unitValue(fb, p) + 4) { feed(g, p, 'hand', p.hand.indexOf(fb), fh.uid); continue; }   // 燃やすと得をする団員
    if (!hu.length) return;
    let best = hu[0];
    hu.forEach(u => { if (unitValue(u, p) > unitValue(best, p)) best = u; });
    const hi = p.hand.indexOf(best);
    if (p.board.length < boardMax(p) && canPlay(p, best)) { play(g, p, hi, botPos(p, best)); continue; }
    if (!canPlay(p, best) && !canJoinAny(p, best)) {   // 同じ種族がいっぱい: その種族のいちばん弱い団員と入れ替える
      const L = p.board.filter(x => isC(x, D[best.id].clan)).sort((a, b) => unitValue(a, p) - unitValue(b, p));
      if (unitValue(best, p) > unitValue(L[0], p) + (p.wise ? WZ(p).swap + WZ(p).swapK * Math.abs(unitValue(L[0], p)) : 2)) { sell(g, p, p.board.indexOf(L[0])); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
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
    const weak = p.board[wi], fo = !weak.reward && mayFeed(p, weak) && hearth(p, weak), fg = fo && !canJoin(weak, fo) ? feedGain(p, weak, fo) : 0;   // 売る代わりに、焔族にくべる
    if (!keepPair && unitValue(best, p) + Math.max(churn(p, best), p.thrift ? 0 : fg) > unitValue(weak, p) + (p.wise ? WZ(p).swap + WZ(p).swapK * Math.abs(unitValue(weak, p)) : 2)) { if (fg && !p.thrift) feed(g, p, 'board', wi, fo.uid); else sell(g, p, wi); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
    const f = hu.filter(u => spareUnit(p, u)).sort((x, y) => x.atk + x.hp - y.atk - y.hp)[0], ft = f && mayFeed(p, f) && hearth(p);   // 出番のない団員は、くべる
    if (ft && canBurn(f, ft)) { feed(g, p, 'hand', p.hand.indexOf(f), ft.uid); continue; }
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

/* 並べ終わったあと、並ぶ場所で決まる力に合わせる。永久機関がいれば、いちばん強い団員をいちばん右へ。双剣の用心棒は、戦闘開始時に技能を配る味方より右へ */
const hasId = (u, id) => u.id === id || (u.parts || []).some(q => q.id === id);
const KW_GIVERS = ['daio', 'shinen', 'tokoyo', 'dancho'];
/* 伝説の旅団長のための並び: 「連撃」と倍率をいちばん生かせる2人を左へ。自分は右から n番目 */
function dashRow(L, n) { const da = L.find(u => u.id === 'dancho'), w = u => u.atk * (u.twin || !may(u, 'twin') ? 1 : 2.2) + u.hp * .4; if (!da) return null; const r = L.filter(u => u !== da).sort((a, b) => w(b) - w(a)); r.splice(Math.max(0, r.length - (n || 0)), 0, da); return r; }
function placeRight(p) {
  const b = p.board, put = (u, i) => { b.splice(b.indexOf(u), 1); b.splice(i, 0, u); };
  const so = b.find(u => u.id === 'soken'); if (so) { const last = b.reduce((n, u, i) => (KW_GIVERS.includes(u.id) ? i : n), -1); if (last > b.indexOf(so)) put(so, last); }
  if (pw(p) === 'tsumugi' && b.length > 1) { const t = b.reduce((x, u) => (u.atk > x.atk ? u : x)); put(t, 0); }
  if (!b.some(u => hasId(u, 'eikyu'))) return;
  const v = u => u.atk * (1 + (u.twin ? .7 : 0) + (u.cleave ? .5 : 0)) + u.hp, t = b.reduce((x, u) => (v(u) > v(x) ? u : x)); put(t, b.length - 1);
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
  const dash = dashRow(base); if (dash) cands.push(dash);
  const mid = base.find(u => u.id === 'taisho') || base.find(u => u.id === 'hanabi') ;   // 両隣に効く団員は、強い2人のあいだに置く
  if (mid && base.length > 2) { const r = base.filter(u => u !== mid).sort((a, b) => b.atk - a.atk); r.splice(1, 0, mid); cands.push(r); }
  const ts = base.find(u => u.id === 'ryusei');   // 流星の射手の左には、連撃のない、いちばん攻撃力の高い団員を置く
  if (ts) { const r = base.filter(u => u !== ts).sort((a, b) => b.atk - a.atk), w = r.find(u => !u.twin) || r[0]; r.splice(r.indexOf(w) + 1, 0, ts); cands.push(r); }
  const ko = base.find(u => u.id === 'komori');   // こうもり見習いは、倒れると働かないので、いちばん右に置く
  if (ko) { const r = base.filter(u => u !== ko).sort((a, b) => b.atk - a.atk); r.push(ko); cands.push(r); }
  if (!foe || !foe.length) { p.board = dash || cands[0]; placeRight(p); return; }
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
  p.board = cands[bestI]; placeRight(p);
}

const YAMI_HAND = 5;   // くべる先がないとき、コンピューターが炭をためておく枚数
/* ---------- 賢い相手 ----------
   使うのは、人間の団長も見られるものだけ（出店・自分の旅団・前の夜に見せた旅団）。山札の並びや、今夜の相手の動きは見ない */
const WISE = {   // たくさんの対戦で決めた数字
  slack: [0, 0, 2.67, -0.897, 5.567, 4.321], upHp: 19.171, upFull: 4.434, safe: 0.235, t2: 0.738, up3: 2.056,   // ランクを上げるとき、手もとに残すコイン・下げる体力・要る人数
  span: [5.281, 2.983, 1.547], spanAt: [6.5, 10.5], low: 0.463, zeal: -7.102, lean: 4, off: 0.12, clan: { mori: 0, kage: 0, ushio: 0, homura: 0, hoshi: 0, kiko: 0 },   // 先を何夜分見るか・種族をそろえる気持ち
  pair: [-1.574, -0.037], tri: [37.811, 1.034], buy: -5.589, buyK: -0.251, swap: 6.396, swapK: -0.304, feed: 6.611, join: 0.58, clear: -4.839,   // 2人目・3人目・雇う・入れ替える・くべる・合体・控えの余りを売る
  item: 10.025, itemFull: -0.602, roll: 2.719, fund: 26.976, hold: 76.725, star: 22.694, sims: 5, steps: 10,   // アイテム・入れ替え・売って工面・取り置き・並びを試す回数
  eye: [1.191, -0.274, 1.378, -1.223, 0.282, -0.091, 0.066, 0.202, 0.857, 4.141, 1.186],
  u: { zenmai: 0.83, buriki: 1.16, mebuki: 0.69, donguri: 0.3, gyosho: 0.69, shiomaneki: 0.33, hinoko: 1.14, sumiuri: 0.76, kageboshi: 0.85, komori: 0.75, hoshikuzu: 0.89, tsukimi: 0.7, yojinbo: 1.31, noraneko: 0.45, haguruma: 1.29, haihin: 0.35, nejimaki: 0.97, koke: 1.09, kafun: 1.66, kinoko: 0.7, nakagai: 1.11, amimoto: 1.38, taimatsu: 1.45, haikaburi: 1.11, hibana: 0.42, hakamori: 0.56, tozoku: 0.54, kagefumi: 1.47, deshi: 0.89, nagare: 1.32, hoshiuri: 1.17, gakushi: 0.42, monban: 1.33, kujiya: 1.06, jouki: 0.62, drone: 0.84, tokei: 1.47, kataribe: 0.73, ibara: 0.49, tanemaki: 0.82, tsurishi: 0.8, miko: 1.23, odoriko: 0.74, hifuki: 1.22, yogan: 1.14, bakuchiku: 1.07, kagenui: 1.18, chochin: 1.56, yotaka: 0.92, gakusha: 0.42, odorite: 0.5, inseki: 0.45, shihan: 1.03, rikishi: 0.53, taisho: 1.6, bakuretsu: 1.59, kumitate: 1.59, ootsuno: 0.54, kumanushi: 0.83, tsuta: 0.32, oago: 1.33, okami: 0.39, hidori: 1, ooname: 1.07, gouka: 0.57, funka: 1.84, hanabi: 1.52, watashi: 0.57, nakime: 0.3, kagemusha: 0.74, seiza: 1.17, ryusei: 0.89, futago: 0.86, yose: 0.83, oyakata: 0.91, soken: 0.34, seikou: 0.58, wakagi: 0.66, okina: 0.53, kaijin: 0.7, banto: 0.81, kisho: 1, yoruou: 0.95, karitori: 0.35, furashi: 0.3, hokuto: 1.27, kensei: 0.7, yakusha: 1, shiro: 0.91, eikyu: 0.92, sennen: 0.3, daiseirei: 0.65, daio: 2.23, shinen: 1.4, dairyu: 0.3, entei: 2.03, tokoyo: 1.44, tamakui: 1.4, kenja: 0.64, suisei: 1.25, dancho: 1.08, maneki: 1.19 },
  e: { zenmai: 0.32, buriki: 0.82, mebuki: 0.73, donguri: 0.31, gyosho: 1.81, shiomaneki: 1.15, hinoko: 0.8, sumiuri: 2.14, kageboshi: 1.56, komori: 0.3, hoshikuzu: 1.45, tsukimi: 1.18, yojinbo: 0.44, noraneko: 0.3, haguruma: 0.86, haihin: 1.68, nejimaki: 0.35, koke: 0.62, kafun: 0.84, kinoko: 0.3, dokutoge: 1.66, nakagai: 0.57, amimoto: 0.83, taimatsu: 1.73, haikaburi: 2.5, hibana: 0.86, hakamori: 0.31, tozoku: 0.32, kagefumi: 1.67, deshi: 0.3, nagare: 1.49, hoshiuri: 1.18, gakushi: 1.18, monban: 0.83, kujiya: 0.54, jouki: 1.57, drone: 1.33, tokei: 1.97, kataribe: 0.65, ibara: 0.97, tanemaki: 0.59, tsurishi: 0.38, miko: 0.76, odoriko: 1.42, hifuki: 1.43, yogan: 1.61, bakuchiku: 0.71, kagenui: 0.31, chochin: 1.15, yotaka: 0.48, odorite: 1.04, inseki: 0.36, mekiki: 0.88, shihan: 1.73, rikishi: 0.86, bakuretsu: 2.08, kumitate: 0.88, ootsuno: 1.04, kumanushi: 0.57, tsuta: 1.7, oago: 0.5, okami: 1.09, ooname: 0.3, funka: 1.47, hanabi: 0.58, watashi: 1.83, nakime: 0.89, kagemusha: 0.91, seiza: 1.7, ryusei: 0.3, futago: 0.89, yose: 2.03, oyakata: 1.8, soken: 1.54 }
};
const WZ = p => p.w || WISE;
const wiseSpan = (p, t) => { const w = WZ(p); return (t < w.spanAt[0] ? w.span[0] : t < w.spanAt[1] ? w.span[1] : w.span[2]) * (1 - w.low * Math.max(0, 1 - p.hp / 20)); };
function wiseValue(u, p, v, t) {
  const w = WZ(p); if (p.fav && isC(u, p.fav)) v += w.zeal * Math.max(1, t * .3);
  v *= (t < w.spanAt[0] ? w.e : w.u)[u.id] || 1; const c = D[u.id].clan;
  return p.plan && c !== p.plan && RACES.includes(c) && v > 0 ? v * w.off : v;   // 自分のねらう種族でない団員は、低く見る
}
const wisePair = (p, id, v) => { const w = WZ(p), n = ownedCount(p, id); return ban(p, 'kiwami') ? 0 : n === 2 ? w.tri[0] + w.tri[1] * Math.max(0, v) : n === 1 ? w.pair[0] + w.pair[1] * Math.max(0, v) : 0; };
function wisePick(g, p, id) { const v = unitValue(makeUnit(g, id), p); return v + wisePair(p, id, v); }
/* 出店の団員を雇うと、どれだけ得か */
function wiseGain(p, u, weak) {
  const w = WZ(p), v = unitValue(u, p), full = p.board.length >= boardMax(p), n = ownedCount(p, u.id), more = wisePair(p, u.id, v) + 2 * (COST_BUY - hireCost(p, u));
  if (!canPlay(p, u) && !canJoinAny(p, u)) { const L = p.board.filter(x => isC(x, D[u.id].clan)); if (!L.length) return -1e9; return v - Math.min.apply(null, L.map(x => unitValue(x, p))) + more; }
  if (!full) return v + more;
  let gain = v - weak;
  if (n === 2 || (skyHold(p, u) && p.hand.length < handMax(p) - 2)) gain = Math.max(gain, 0);
  else if (canJoinAny(p, u)) gain = Math.max(gain, (u.atk + u.hp) * w.join);
  else if (spareUnit(p, u) && mayFeed(p, u)) { const he = hearth(p); if (he && canBurn(u, he)) { const f = feedGain(p, u, he); if (f > w.feed) gain = Math.max(gain, w.buy + f * .1); } }
  return gain + more;
}
function wiseFavor(p) {   // どの種族を集めるか: 持っている人数と、その種族の伸びしろで決める
  if (p.lock || p.plan) { p.fav = p.lock || p.plan; return; }
  const w = WZ(p); let best = null, bs = -1e9;
  RACES.forEach(c => { let n = w.clan[c] + (p.lean === c ? w.lean : 0); p.board.concat(handUnits(p)).forEach(u => { if (D[u.id].clan === c) n += u.golden ? 2 : 1; else if (D[u.id].clan === 'all') n += .1; }); if (n > bs) { bs = n; best = c; } });
  p.fav = p.night >= 3 ? best : null;
}
const wiseWeak = p => (p.board.length ? Math.min.apply(null, p.board.map(u => unitValue(u, p))) : 0);
/* 前の夜に見せた旅団と、いまの旅団で戦ってみて、勝つ割合を見積もる */
function wiseOdds(g, p, L, n) {
  const f = p.nextOpp >= 0 ? g.players[p.nextOpp] : null, q = f && g.seen ? g.seen[f.idx] : null, foe = q ? q.L : f ? f.shown : g.ghost ? g.ghost.board : [], rnd = () => rand(g); if (!foe || !foe.length) return 1;
  const o = { capA: pw(p), rankA: p.rank, A: infoOf(p), capB: f ? pw(f) : g.ghost.pow, rankB: q ? q.i.rank : f ? f.rank : g.ghost.rank, B: q ? q.i : f ? infoOf(f) : g.ghost.info || {}, aim: [aimOf(p), null] }; let s = 0;
  for (let k = 0; k < n; k++) { const r = combat(cloneBoard(L), cloneBoard(foe), rnd, false, o); s += r.winner === 0 ? 1 + r.tiers * .02 : r.winner === 1 ? -1 - r.tiers * .02 : 0; }
  return s / n;
}
function wiseArrange(g, p) {
  const base = p.board; if (base.length < 2) return;
  botArrange(g, p, null); const seen = {}, key = L => L.map(u => u.uid).join();
  const cands = [base.slice(), p.board.slice()];
  const by = f => base.slice().sort(f); cands.push(by((a, b) => b.guard - a.guard || b.atk - a.atk), by((a, b) => (D[b.id].onDeath ? 1 : 0) - (D[a.id].onDeath ? 1 : 0) || b.atk - a.atk), by((a, b) => a.hp - b.hp), by((a, b) => b.atk - a.atk));
  const mid = base.find(u => u.id === 'taisho' || u.id === 'hanabi'), dash = dashRow(base); if (dash) cands.push(dash); if (mid && base.length > 2) { const r = by((a, b) => b.atk - a.atk).filter(u => u !== mid); r.splice(1, 0, mid); cands.push(r); }
  const ts = base.find(u => u.id === 'ryusei'); if (ts) { const r = by((a, b) => b.atk - a.atk).filter(u => u !== ts), q = r.find(u => !u.twin) || r[0]; r.splice(r.indexOf(q) + 1, 0, ts); cands.push(r); }
  let best = null, bs = -1e9; const n = WZ(p).sims || 6;
  const tryIt = L => { const k = key(L); if (seen[k]) return; seen[k] = 1; const s = wiseOdds(g, p, L, n); if (s > bs) { bs = s; best = L; } };
  cands.forEach(tryIt);
  for (let k = 0; k < (WZ(p).steps || 0) && bs < 1; k++) { const L = best.slice(), i = Math.floor(rand(g) * L.length), j = Math.floor(rand(g) * L.length); L.splice(j, 0, L.splice(i, 1)[0]); tryIt(L); }
  p.board = best; placeRight(p);
}
function wiseItem(p, sid) {   // アイテム1枚の値打ち
  if (SPELLS[sid].gate) return gateWorth(p, sid);
  const n = p.board.length, top = p.board.reduce((x, u) => Math.max(x, u.atk), 0); if (!n) return 0;
  const none = k => p.board.reduce((x, u) => (u[SUP[k]] || !holds(u, k) ? x : Math.max(x, u.atk * (u[k] ? .6 : 1))), 0);
  const v = { waraji: 6 + Math.max(none('twin'), robKw(p, 'waraji')) * .4, hane: 4 + Math.max(none('revive'), robKw(p, 'hane')) * .3, dokubin: 5 * robN(p), omamori: 4 + Math.max(none('ward'), robKw(p, 'omamori')) * .3, utsushie: p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2) ? 24 : 5, hesokuri: 3, nefuda: 3, yobisuzu: 1, shippo: 8 }[sid] || 0;
  return Math.max(v, itemWorth(null, p, sid));
}
/* 舞台に出番のない控えの団員は、売ってコインにする */
function wiseClear(g, p) {
  const w = WZ(p); if (p.board.length < boardMax(p)) return;
  const weak = wiseWeak(p);
  for (let i = p.hand.length - 1; i >= 0; i--) { const u = p.hand[i]; if (!isUnit(u) || u.id === 'sumi' || !spareUnit(p, u) || holdRing(p, u) || skyHold(p, u) || D[u.id].rest || canJoinAny(p, u)) continue; const h = mayFeed(p, u) && hearth(p); if (h && canBurn(u, h)) continue; if (unitValue(u, p) < weak + w.swap + w.swapK * Math.abs(weak) + w.clear) sellHand(g, p, i); }
}
function wiseTurn(g, p) {
  const cap = pw(p), w = WZ(p), fee = cap === 'asa' ? 2 : 0;
  if (cap === 'yami' && p.hp > 8 && !p.skillUsed && (hearth(p) || p.hand.length < YAMI_HAND)) useSkill(g, p);
  wiseFavor(p); const calm = p.board.length && g.turn > 2 && w.safe ? wiseOdds(g, p, p.board, 3) : 0;
  ['shokyu', 'chukyu'].forEach(id => { const i = p.hand.findIndex(c => c.sp === id); if (i >= 0 && !gateWait(p, id)) cast(g, p, i, null); });
  ['yobisuzu', 'nefuda'].forEach(id => { const i = p.hand.findIndex(c => c.sp === id); if (i >= 0 && p.board.length && (id === 'nefuda' || p.gold >= COST_BUY)) cast(g, p, i, null); });
  const ready = () => p.rank < rankMax(p) && p.gold >= p.upCost && !(p.hp < w.upHp && p.board.length < w.upFull);
  if (ready() && ((g.turn === 2 && w.t2 > .5) || p.upCost + fee <= p.gold - w.slack[p.rank] + w.safe * calm)) levelUp(g, p);
  botPlayHand(g, p); botStar(g, p); botCastAll(g, p);
  for (let it = 0; it < 70; it++) {
    if (w.up3 > .5 && p.hand.some(u => u.reward) && ready()) levelUp(g, p);   // 「極」のごほうびは、ランクを上げてから受け取る
    botPlayHand(g, p); wiseClear(g, p);
    const full = p.board.length >= boardMax(p), room = p.hand.length < handMax(p), weak = full ? wiseWeak(p) : 0;
    let bi = -1, bg = -1e9;
    if (room && !buyFull(p)) p.shop.forEach((u, i) => { const v = wiseGain(p, u, weak); if (v > bg) { bg = v; bi = i; } });
    if (bi >= 0 && bg >= w.buy + w.buyK * weak) {
      const need = buyCost(p, p.shop[bi]) - p.gold;
      if (need > 0 && need <= 2 && bg >= w.fund) {   // 足りない1〜2枚を、弱い団員を売って工面する
        const L = p.board.map((u, i) => i).filter(i => spareUnit(p, p.board[i]) && sellValue(p, p.board[i]) > 0 && !D[p.board[i].id].token).sort((a, b) => unitValue(p.board[a], p) - unitValue(p.board[b], p));
        if (L.length && (full || unitValue(p.board[L[0]], p) < bg * .4) && sellValue(p, p.board[L[0]]) >= need) sell(g, p, L[0]);
      }
      if (buyCost(p, p.shop[bi]) <= p.gold) { if (!buy(g, p, bi)) continue; }
    }
    if (p.spell && p.board.length && room && p.gold >= SPELLS[p.spell].cost && wiseItem(p, p.spell) >= SPELLS[p.spell].cost * (full ? w.itemFull : w.item)) { buySpell(g, p); botCastAll(g, p); continue; }
    if (p.freeRerolls <= 0 && bi >= 0 && bg >= w.hold && p.gold < buyCost(p, p.shop[bi])) { p.frozen = true; break; }   // 手が届かない、とても良い団員は取り置く
    if (!rollFull(p) && (p.freeRerolls > 0 || p.gold >= COST_REROLL + w.roll - (p.itemUp >= 60 ? 2 : cap === 'roku' ? 1 : 0))) { reroll(g, p); continue; }
    break;
  }
  if (!p.frozen && ready()) levelUp(g, p);
  if (p.spell && p.board.length && p.hand.length < handMax(p) && p.gold >= SPELLS[p.spell].cost && p.gold < COST_BUY && !p.frozen) { buySpell(g, p); }
  botPlayHand(g, p); botCastAll(g, p); botStar(g, p, true);
  if (p.shop.some(u => p.gold < hireCost(p, u) && ownedCount(p, u.id) >= 2)) p.frozen = true;
  wiseArrange(g, p);
}
function botTurn(g, p) {
  if (p.wise) return wiseTurn(g, p);
  const cap = pw(p);
  if (cap === 'yami' && p.hp > 8 && !p.skillUsed && (hearth(p) || p.hand.length < YAMI_HAND)) useSkill(g, p);
  botFavor(p);
  ['shokyu', 'chukyu'].forEach(id => { const i = p.hand.findIndex(c => c.sp === id); if (i >= 0 && !gateWait(p, id)) cast(g, p, i, null); });
  ['yobisuzu', 'nefuda'].forEach(id => { const i = p.hand.findIndex(c => c.sp === id); if (i >= 0 && p.board.length && (id === 'nefuda' || p.gold >= COST_BUY)) cast(g, p, i, null); });   // 買い物に効くアイテムは先に使う
  // ランク上げ
  const want = p.rank < rankMax(p) && p.gold >= p.upCost && (g.turn === 2 || p.upCost + (cap === 'asa' ? 2 : 0) <= p.gold - 3 + p.style || p.upCost + (cap === 'asa' ? 2 : 0) <= 2);
  if (want && !(p.hp < 14 && p.board.length < 6)) levelUp(g, p);
  botPlayHand(g, p); botStar(g, p); botCastAll(g, p);
  for (let it = 0; it < 50; it++) {
    botPlayHand(g, p);
    if (p.spell && p.board.length && p.hand.length < handMax(p) && p.gold >= SPELLS[p.spell].cost && itemWorth(g, p, p.spell) >= SPELLS[p.spell].cost * (p.board.length >= boardMax(p) ? 3.4 : 6)) { buySpell(g, p); botCastAll(g, p); continue; }
    if (p.shop.some(u => p.gold >= buyCost(p, u)) && p.hand.length < handMax(p) && !buyFull(p)) {
      const full = p.board.length >= boardMax(p);
      const weakest = full ? Math.min.apply(null, p.board.map(u => unitValue(u, p))) : -1e9;
      let best = -1, bs = -1e9;
      p.shop.forEach((u, i) => {
        if (p.gold < buyCost(p, u)) return;
        let sc = unitValue(u, p) + 2 * (COST_BUY - hireCost(p, u)); if (!canPlay(p, u) && !canJoinAny(p, u)) { if (!p.board.some(x => isC(x, D[u.id].clan) && unitValue(x, p) + 3 < sc)) return; }
        const oc = ownedCount(p, u.id);
        if (oc === 2) sc += 16; else if (oc === 1) sc += 3;
        const he = full && oc < 2 && spareUnit(p, u) && mayFeed(p, u) && hearth(p), fu = he && canBurn(u, he) ? feedGain(p, u, he) : 0;   // くべるために雇う
        if (full && oc < 2 && !canJoinAny(p, u) && !(skyHold(p, u) && p.hand.length < handMax(p) - 2) && sc + churn(p, u) < weakest + 4) { if (fu < 11) return; sc = weakest + 4 + fu * .1; }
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
    if (!rollFull(p) && (p.freeRerolls > 0 || p.gold >= COST_REROLL + (p.itemUp >= 60 ? 1 : cap === 'roku' ? COST_BUY - 1 : COST_BUY))) { reroll(g, p); continue; }
    break;
  }
  botPlayHand(g, p);
  botCastAll(g, p); botStar(g, p, true);
  // 買えなかった対子があれば取り置く
  if (p.shop.some(u => p.gold < hireCost(p, u) && ownedCount(p, u.id) >= 2)) p.frozen = true;
  const foe = p.nextOpp >= 0 ? g.players[p.nextOpp].board : (g.ghost ? g.ghost.board : null);
  botArrange(g, p, foe);
}

/* ---------- ターン終了〜戦闘 ---------- */
function cloneBoard(b) { return b.map(u => Object.assign({}, u)); }
function dmgCap(turn) { return turn <= 3 ? 5 : turn <= 7 ? 10 : 15; }

/* 説明の例に使う: だれが、何%（最低いくつ）増えるか */
const LO = { dairyu: 0, eikyu: 0, sennen: 4, daiseirei: 0, daio: 3, tokoyo: 3, tamakui: 2, maneki: 1, dancho: 0 };
/* 「これを強化する」の仕方: 今の倍率、次の夜の倍率、1夜に上がる分、少なくとも増える分 */
function upOf(u, p) {
  if (!(u.id in STEP)) return null;
  const k = u.golden ? 2 : 1, top = u.id === 'kenja' ? 1e9 : topOf(u), r = Math.min(top, k * rateOf(u.id, u, p));
  const Y = u.id === 'shiro' ? v => String(v / 100) : X;   // からくり城だけは、素材の何倍か
  return { now: Y(r), next: Y(Math.min(top, r + k * STEP[u.id])), step: String(k * STEP[u.id] / 100), full: r >= top, lo: k * (LO[u.id] || 0), base: Y(k * RATE[u.id]), cap: u.id === 'kenja' ? '' : u.id === 'dancho' ? `${X(topOf(u))}倍まで。${p && p.board.some(x => hasId(x, 'yakusha')) ? `「${D.yakusha.name}」が舞台にいるので、増えた分はずっと残ります。` : '増えた分はその戦闘の間だけです。'}` : u.id === 'shiro' ? `素材の${COMP_MAX / 100}倍まで。` : `この力で1人が1夜に増えるのは、${X(topOf(u))}倍まで。`, sap: SAPS.includes(u.id) ? [k * SAP / 100, p ? k * sapOf(p) / 100 : 0] : null };
}
function compOf(p, u) {
  const B = p.board, k = m(u), big = L => L.reduce((a, x) => (a && a.atk + a.hp >= x.atk + x.hp ? a : x), null);
  if (!(u.id in LO)) return null;
  const r = rateOf(u.id, u, p);
  const t = u.id === 'dairyu' ? u : u.id === 'dancho' ? B[0] : u.id === 'eikyu' ? B[B.length - 1] : u.id === 'daio' ? B[0] : u.id === 'tokoyo' ? B.find(x => x !== u) : big((u.id === 'sennen' ? skyOf(p) : u.id === 'daiseirei' ? B.concat(p.hand.filter(isUnit)) : B).filter(x => x !== u)) || (SAPS.includes(u.id) ? null : B[0]);
  if (!t) return null;
  const want = Math.min(topOf(u), r * k), get = u.id === 'dancho' ? want : roomOf(t, want, u.id), lo = LO[u.id] * k, z = u.id === 'dairyu' ? DRAGON_T * k * coalOf(p) : 0;   // z: 倍にする前に足す分
  return { t: t, want: want, get: Math.max(0, get), a: z + pct(t.atk + z, get, lo), h: z + pct(t.hp + z, get, lo) };
}
/* 「戦いへ」を押したあとの姿を、写しで試す（本物は変えない） */
function tryNight(g, p, u) {
  const c = JSON.parse(JSON.stringify(g)), q = c.players[g.players.indexOf(p)];
  if (p.shop.includes(u)) q.hand.push(JSON.parse(JSON.stringify(u)));
  endTurn(c, q);
  const x = q.board.concat(q.hand).find(x => x.uid === u.uid) || null; if (x) x.field = ringOf(q); return x;   // field は、夜が終わったあとの場の年輪
}
function tryFeed(g, p, zone, i, uid) {
  const c = JSON.parse(JSON.stringify(g)), q = c.players[g.players.indexOf(p)]; return feed(c, q, zone, i, uid) ? null : q.board.find(x => x.uid === uid) || null;
}
function tryDrop(g, p, zone, i, uid, how) {   // 重ねて離したら、相手の団員がどうなるか
  const c = JSON.parse(JSON.stringify(g)), q = c.players[g.players.indexOf(p)];
  if (zone === 'shop') { const id = q.shop[i] && q.shop[i].uid; if (buy(c, q, i)) return null; i = q.hand.findIndex(x => x.uid === id); zone = 'hand'; if (i < 0) return null; }
  return (how === 'feed' ? feed(c, q, zone, i, uid) : zone === 'board' ? mergeBoard(c, q, i, uid) : merge(c, q, i, uid)) ? null : q.board.find(x => x.uid === uid) || null;
}
/* 年輪の団員を、すぐ舞台に出すのと、控えで1夜待つのとで、3夜に旅団がどれだけ育つか（攻撃力と体力の合計）を比べる */
function holdPlan(g, p, u) {
  if (!D[u.id].rest || p.board.includes(u) || p.board.length >= boardMax(p) || !canPlay(p, u)) return null;
  const sum = L => L.reduce((x, t) => x + t.atk + t.hp, 0), from = sum(p.board) + u.atk + u.hp;
  const run = wait => {
    const c = JSON.parse(JSON.stringify(g)), q = c.players[g.players.indexOf(p)], x = JSON.parse(JSON.stringify(u)); q.hand = q.hand.filter(t => t.uid !== u.uid);
    for (let n = 0; n < 3; n++) {
      if (n === (wait ? 1 : 0)) { q.hand = q.hand.filter(t => t !== x); q.board.push(x); } else if (!n) q.hand.push(x);
      q.board.concat(q.hand).forEach(freshUnit); endTurn(c, q);
    }
    return sum(q.board) - from;
  };
  return { now: run(false), wait: run(true) };
}

function endTurn(g, p, steps) {
  p.ended = true; p.ringF = ringOf(p);
  while (p.discover) { let i = 0; while (i < p.discover.length && pickDiscover(g, p, i)) i++; }
  step(p, steps, null, () => { const k = bond(p, 'mori'); p.board.forEach(u => { if (isC(u, 'mori')) buff(u, leafOf(p) * m(u) * k, leafOf(p) * m(u) * k); }); });   // 森霊の力
  endAll(g, p, null, steps);
  const rs = resters(p), sow = p.hand.filter(u => u.id === 'tanemaki');   // 控え: 先に全員で年輪を増やし、そのあと土中育成の団員が、年輪の数だけ大きくなる
  const add = u => restOf(p) * m(u); rs.concat(sow).forEach(u => ringUp(p, add(u))); if (p.land === 'ring') ringUp(p, 1); ringIn(p);
  rs.forEach(u => { buff(u, ringOf(p), ringOf(p)); u.slept = (u.slept || 0) + 1; });
  if (steps && rs.length + sow.length) steps.push({ up: 0, upAll: p.shopUp || 0, by: null, fire: [], ring: ringOf(p), ch: sow.concat(rs).map(u => ({ uid: u.uid, a: rs.includes(u) ? ringOf(p) : 0, h: rs.includes(u) ? ringOf(p) : 0, ward: false, atk: u.atk, hp: u.hp, rup: add(u) })) });
  if (pw(p) === 'daiseirei') p.board.forEach(u => buff(u, 0, p.rank));
  if (p.gift === 'ha') step(p, steps, null, () => p.board.forEach(u => buff(u, 1, 1)));
  if (pw(p) === 'tsumugi' && p.board[0]) step(p, steps, null, () => buff(p.board[0], pct(p.board[0].atk, TSUMUGI), 0));
  if (pw(p) === 'mari') { const n = p.mariUp = p.rank + 1, L = p.frozen ? p.shop : []; L.forEach(u => buff(u, n, n)); if (steps) steps.push({ up: 0, by: null, fire: [], ch: [], mari: n, shop: L.map(u => u.uid) }); }   // 次の夜に並ぶ団員に付ける。取り置いた団員には、今すぐ付く
  if (pw(p) === 'suzu' && bellNight(g)) { const sid = randomSpell(g, p.rank, p); if (p.isHuman && !ban(p, 'item') && p.hand.length < handMax(p)) p.bell = SPELLS[sid].name; giveSpell(g, p, sid); }
  tame(p); p.shown = cloneBoard(p.board); p.shownTurn = g.turn;
}
const tide = (p, res, i) => { p.wUp = (p.wUp || 0) + res.riseW[i]; p.wA = (p.wA || 0) + res.riseWA[i]; };   // 戦いで大きくなった潮の力は、ずっと残る
const infoOf = p => ({ top: p.top || 0, rank: p.rank, mkA: mkA(p), mkH: mkH(p), ring: p.ended ? p.ringF || 0 : ringOf(p), wu: p.wUp || 0, wa: p.wA || 0, ku: p.kUp || 0, ka: p.kA || 0, bu: bond(p, 'ushio'), bk: bond(p, 'kage'), first: ban(p, 'first') ? 1 : p.land === 'shade' ? 2 : 0, land: p.land, burnt: p.burnt || 0, used: p.spellsCast || 0, itemUp: p.itemUp || 0, bh: bond(p, 'homura') });

/* 相手たちの夜。画面が止まらないように、少しずつ進められる。途中でも、続きから終わらせられる */
const NIGHT = new WeakMap();
function* nightGen(g) {
  for (const p of alivePlayers(g)) {
    if (p.isHuman || p.acted === g.turn) continue;
    if (!p.wise && p.idx >= (g.seats || 1) && !g.tale && g.level && LEVELS[g.level].wise) p.wise = 1;
    if (p.wise && !g.brisk && g.level && LEVELS[g.level].mind && p.idx >= (g.seats || 1)) yield* brGen(g, p); else botTurn(g, p);
    dropWait(g, p); p.acted = g.turn; yield;
  }
}
function think(g, ms) {   // ms だけ進める（なければ最後まで）。終わっていれば true
  if (!g || g.over || g.prep === g.turn) return true;
  let t = NIGHT.get(g); if (!t || t.turn !== g.turn) NIGHT.set(g, t = { turn: g.turn, it: nightGen(g) });
  const end = ms ? Date.now() + ms : 0; do { if (t.it.next().done) return true; } while (!end || Date.now() < end); return false;
}
function prepFight(g) {   // 全員の夜を終わらせ、戦いの準備をする
  if (g.prep === g.turn) return;
  const alive = alivePlayers(g);
  think(g); NIGHT.delete(g);
  alive.forEach(p => { if (!p.ended) endTurn(g, p); });
  g.prep = g.turn; g.fs = Math.floor(rand(g) * 4294967296) | 0;
}
const NOBODY = { board: [], rank: 1, name: '空っぽの屋台', cap: null, idx: -1 };
const aimOf = p => (p.aims ? (p.w && p.w.aim) || AIM : null);   // コンピューターは、どの難易度でも自動だけ（ご指定 2026-12-30）
function bout(g, a, b, rnd, log, picks, dry) {
  const gh = b || g.ghost || NOBODY, bd = x => dry ? cloneBoard(x) : x;
  return combat(bd(a.board), b ? bd(b.board) : cloneBoard(gh.board), rnd, log, { capA: pw(a), capB: b ? pw(b) : gh.pow, rankA: a.rank, rankB: gh.rank, A: infoOf(a), B: b ? infoOf(b) : gh.info || {}, picks: picks, aim: [aimOf(a), b ? aimOf(b) : null], hands: [bd(a.hand), b ? bd(b.hand) : []] });
}
const ownRnd = g => { const f = { rs: g.fs }; return () => rand(f); };
/* 選んだところまでの戦いを、本物の団員は変えずに計算する。続きを選ぶ必要があれば need が付く */
function preview(g, picks) {
  prepFight(g);
  const pr = g.pairs.find(x => x.some(i => i >= 0 && g.players[i].isHuman)); if (!pr) return null;   // 相手を選ぶ戦いは、人間が1人のときだけ
  const me = g.players.find(p => p.isHuman), oi = pr[0] === me.idx ? pr[1] : pr[0], b = oi >= 0 ? g.players[oi] : null, gh = b || g.ghost || NOBODY;
  const r = bout(g, me, b, ownRnd(g), true, picks || null, true);
  return { opp: gh.idx, oppName: gh.name + (b ? '' : 'の幻'), oppCap: gh.cap, ghost: !b, events: r.events, need: r.need || null, boards: r.boards, winner: r.winner };
}
/* 相手の側から見た戦い。計算は同じで、左右の呼び方だけを入れ替える */
function flipEvents(L) {
  return L.map(e => { const x = Object.assign({}, e); if (x.boards) x.boards = [x.boards[1], x.boards[0]]; if (x.side !== undefined) x.side = 1 - x.side; if (x.first !== undefined) x.first = 1 - x.first; return x; });
}
function endShopPhase(g, picks) {
  prepFight(g);
  const alive = alivePlayers(g);

  const report = { turn: g.turn, pairs: [], human: null, eliminated: [], of: {} };
  const rnd = () => rand(g);
  const cap = dmgCap(g.turn);
  const hurt = (p, dmg) => { dmg = Math.min(dmg, cap); if (pw(p) === 'kiri') dmg = Math.max(1, Math.floor(dmg / 2)); p.hp -= dmg; return dmg; };
  const whyOf = (r, ra, rb) => (r.winner < 0 ? null : { tiers: r.tiers, rank: r.winner === 0 ? ra : rb });   // ダメージの内訳
  g.pairs.forEach(pr => {
    let a = g.players[pr[0]], b = pr[1] >= 0 ? g.players[pr[1]] : null;
    if (b && b.isHuman && !a.isHuman) { const t = a; a = b; b = t; }   // 人間は side 0。人間どうしなら、組の順のまま
    const humanIn = !!(a.isHuman || (b && b.isHuman));
    let res, pair, dmg = 0;
    const bring = (p, n) => { p.nextGold += n; if (n && p.isHuman) p.loot = n; };   // 戦いから持ち帰ったコイン
    if (b) {
      res = bout(g, a, b, humanIn ? ownRnd(g) : rnd, humanIn, humanIn ? picks : null);
      bring(a, res.loot[0]); bring(b, res.loot[1]); a.kUp = (a.kUp || 0) + res.rise[0]; b.kUp = (b.kUp || 0) + res.rise[1]; a.kA = (a.kA || 0) + res.riseA[0]; b.kA = (b.kA || 0) + res.riseA[1]; tide(a, res, 0); tide(b, res, 1);
      a.lastOpp = b.idx; b.lastOpp = a.idx;
      if (res.winner === 0) { dmg = hurt(b, a.rank + res.tiers); a.streak = Math.max(1, a.streak + 1); b.streak = Math.min(-1, b.streak - 1); }
      else if (res.winner === 1) { dmg = hurt(a, b.rank + res.tiers); b.streak = Math.max(1, b.streak + 1); a.streak = Math.min(-1, a.streak - 1); }
      else { a.streak = 0; b.streak = 0; }
      pair = { a: a.idx, b: b.idx, ghost: false, winner: res.winner < 0 ? -1 : (res.winner === 0 ? a.idx : b.idx), dmg: dmg };
      if (a.isHuman) report.of[a.idx] = { opp: b.idx, oppName: b.name, oppCap: b.cap, ghost: false, events: res.events, winner: res.winner, dmg: dmg, why: whyOf(res, a.rank, b.rank) };
      if (b.isHuman) report.of[b.idx] = { opp: a.idx, oppName: a.name, oppCap: a.cap, ghost: false, events: flipEvents(res.events), winner: res.winner < 0 ? -1 : 1 - res.winner, dmg: dmg, why: whyOf(res, a.rank, b.rank) };
    } else {
      const gh = g.ghost || NOBODY;
      res = bout(g, a, null, humanIn ? ownRnd(g) : rnd, humanIn, humanIn ? picks : null);
      a.lastOpp = -2; bring(a, res.loot[0]); a.kUp = (a.kUp || 0) + res.rise[0]; a.kA = (a.kA || 0) + res.riseA[0]; tide(a, res, 0);
      if (res.winner === 1) { dmg = hurt(a, gh.rank + res.tiers); a.streak = Math.min(-1, a.streak - 1); }
      else if (res.winner === 0) { dmg = Math.min(cap, a.rank + res.tiers); a.streak = Math.max(1, a.streak + 1); }
      else a.streak = 0;
      pair = { a: a.idx, b: gh.idx, ghost: true, ghostName: gh.name, winner: res.winner < 0 ? -1 : (res.winner === 0 ? a.idx : -2), dmg: dmg };
      if (a.isHuman) report.of[a.idx] = { opp: gh.idx, oppName: gh.name + 'の幻', oppCap: gh.cap, ghost: true, events: res.events, winner: res.winner, dmg: dmg, why: whyOf(res, a.rank, gh.rank) };
    }
    report.pairs.push(pair);
  });

  report.human = report.of[Object.keys(report.of)[0]] || null;
  // 脱落
  alive.forEach(p => { if (p.hp <= 0 && p.gift === 'suzu' && !p.rung) { p.hp = 10; p.rung = 1; p.rang = 1; } });   // お土産「影の鈴」
  const before = alive.length;
  const dead = alive.filter(p => p.hp <= 0).sort((x, y) => x.hp - y.hp);
  dead.forEach((p, i) => {
    p.alive = false;
    p.place = before - i;
    g.ghost = { board: cloneBoard(p.board), rank: p.rank, name: p.name, cap: p.cap, pow: pw(p), idx: p.idx, info: infoOf(p) };
    dropWait(g, p); p.board.concat(p.hand, p.shop).forEach(u => toPool(g, u));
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
  let guard = 0; g.brisk = true;   // 見ていない残りの夜は、手早く決める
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

/* ---------- 友達との対戦 ----------
   夜の始まりの状態 S は、全員が同じ物を持つ。出店の時間は、写しの上で自分の席だけを動かす。
   「戦いへ」を押したら自分の席（pack）を送り、全員分がそろったら、だれもが同じ計算で戦いと次の夜を作る */
const copy = o => JSON.parse(JSON.stringify(o));
const mix = (a, b, c) => { let h = (a | 0) ^ Math.imul((b + 1) | 0, 0x9E3779B1) ^ Math.imul((c + 7) | 0, 0x85EBCA6B); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return (h ^ (h >>> 15)) | 0 || 1; };
function netLocal(S, seat) { const g = copy(S); g.rs = mix(S.rs, seat, S.turn); g.uidc = 1e7 * (seat + 1) + S.turn * 1e5; g.players[seat].isHuman = true; return g; }   // 番号とくじは、席ごとに別
function netPack(S, g, seat) {
  const pool = {}; Object.keys(S.pool).forEach(k => { const d = g.pool[k] - S.pool[k]; if (d) pool[k] = d; });
  return { p: copy(g.players[seat]), pool: pool };
}
/* 届いた席の中身を確かめる。知らない名前や、おかしい数があれば null */
function netClean(S, seat, raw) {
  const base = S.players[seat], ids = o => Object.prototype.hasOwnProperty.call(D, o) || Object.prototype.hasOwnProperty.call(SPELLS, o);
  const okStr = s => ids(s) || /^[a-z]{0,3}\d{1,10}$/.test(s) || Object.prototype.hasOwnProperty.call(CLANS, s) || Object.prototype.hasOwnProperty.call(CAPTAINS, s) || Object.prototype.hasOwnProperty.call(BANS, s) || SPELL_IDS.some(k => SPELLS[k].name === s);
  let left = 40000, bad = false;
  const walk = (o, d, k) => {
    if (bad || --left < 0 || d > 9) { bad = true; return null; }
    if (o === null || typeof o === 'boolean') return o;
    if (typeof o === 'number') { if (!isFinite(o) || Math.abs(o) > 1e100) bad = true; return o; }
    if (typeof o === 'string') { if (!okStr(o)) bad = true; return o; }
    if (Array.isArray(o)) { if (o.length > 400) bad = true; return o.slice(0, 400).map(x => walk(x, d + 1, k)); }
    if (typeof o !== 'object') { bad = true; return null; }
    const r = {}; Object.keys(o).forEach(q => { if (!/^[A-Za-z0-9]{1,16}$/.test(q) || q === 'constructor') { bad = true; return; } r[q] = walk(o[q], d + 1, q); }); return r;
  };
  const unit = u => !!u && typeof u === 'object' && Object.prototype.hasOwnProperty.call(D, u.id) && typeof u.uid === 'string' && Number.isInteger(u.atk) && Number.isInteger(u.hp) && u.atk >= 0 && u.hp > 0 && (!u.parts || (Array.isArray(u.parts) && u.parts.every(x => x && Object.prototype.hasOwnProperty.call(D, x.id))));
  const item = u => !!u && typeof u === 'object' && typeof u.uid === 'string' && Object.prototype.hasOwnProperty.call(SPELLS, u.sp), any = u => (u && u.sp ? item(u) : unit(u)), list = (L, n, f) => Array.isArray(L) && L.length <= n && L.every(f);
  try {
    if (!raw || typeof raw !== 'object' || !raw.p || typeof raw.p !== 'object') return null;
    const src = Object.assign({}, raw.p); delete src.name;
    const p0 = walk(src, 0, ''); if (bad) return null;
    const p = {}; Object.keys(raw.p).forEach(k => { p[k] = k === 'name' ? base.name : p0[k]; });
    if (base.purse) p.purse = base.purse; else delete p.purse;   // 開始コインは、部屋を作った人が決めた枚数のまま
    if (p.idx !== base.idx || p.cap !== base.cap || !Number.isInteger(p.hp) || p.hp > base.hp || p.hp < 1 || p.alive !== true || !p.ended || p.discover) return null;
    if (!list(p.board, MAX_BOARD, unit) || !list(p.hand, MAX_HAND + 1, any) || !list(p.shop, 12, unit) || !list(p.shown, MAX_BOARD, unit) || (p.wait && !list(p.wait, 60, any))) return null;
    if (p.spell && !Object.prototype.hasOwnProperty.call(SPELLS, p.spell)) return null;
    if (!(p.rank >= base.rank && p.rank <= MAX_RANK) || !Number.isInteger(p.rank) || !Number.isInteger(p.gold) || p.gold < 0) return null;
    const pool = {}; Object.keys(raw.pool || {}).forEach(k => { const v = raw.pool[k]; if (Object.prototype.hasOwnProperty.call(S.pool, k) && Number.isInteger(v) && Math.abs(v) < 200) pool[k] = v; });
    return { p: p, pool: pool };
  } catch (e) { return null; }
}
/* 全員分を合わせて、戦いと次の夜を作る。bots は、この夜からコンピューターが動かす席 */
const halves = [];   // 途中まで進めた夜。部屋の進行係と自分の画面が別の夜を計算していても、混ざらない
function netOpen(S, packs, bots) {
  const g = copy(S); g.players.forEach(p => { if (p.idx < g.seats && p.alive) p.isHuman = bots.indexOf(p.idx) < 0; });
  for (let i = 0; i < g.seats; i++) {
    const k = packs[i]; if (!k || !g.players[i].isHuman || !g.players[i].alive) continue;
    g.players[i] = Object.assign(copy(k.p), { isHuman: true }); Object.keys(k.pool).forEach(id => { g.pool[id] = Math.max(0, g.pool[id] + k.pool[id]); });
  }
  return { S: S, packs: packs, bots: bots.join(), g: g };
}
const netHalf = (S, packs, bots) => halves.findIndex(h => h.S === S && h.packs === packs && h.bots === bots.join());
function netThink(S, packs, bots, ms) { let i = netHalf(S, packs, bots); if (i < 0) { i = halves.push(netOpen(S, packs, bots)) - 1; if (i > 3) { halves.shift(); i--; } } return think(halves[i].g, ms); }
function netNight(S, packs, bots) {
  const i = netHalf(S, packs, bots), g = (i < 0 ? netOpen(S, packs, bots) : halves.splice(i, 1)[0]).g;
  const report = endShopPhase(g), next = copy(g); if (!next.over) startTurn(next);
  return { g: g, report: report, next: next, hash: netHash(next) };
}
/* 人間がもう残っていないとき、最後まで決着をつける */
function netFinish(S) { const g = copy(S); g.players.forEach(p => { p.isHuman = false; }); if (!g.over) endShopPhase(g); return copy(finishGame(g)); }
function netHash(o) { const s = typeof o === 'string' ? o : JSON.stringify(o); let a = 0x811C9DC5, b = 0x1B873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5BD1E995); b ^= b >>> 13; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
/* 部屋に n人いるとき、だれも同じ団長にならないように候補を配る */
function netChoices(seed, n, bans) { const g = { rs: (seed | 0) || 1 }, no = [].concat(...(bans || []).map(b => POINTLESS[b] || [])), L = shuffle(g, Object.keys(CAPTAINS)).filter(c => no.indexOf(c) < 0), k = Math.min(3, Math.floor(L.length / n)); return Array.from({ length: n }, (_, i) => L.slice(i * k, i * k + k)); }

root.Engine = {
  netLocal, netPack, netClean, netNight, netFinish, netHash, netChoices,
  MAX_BOARD, MAX_HAND, MAX_RANK, START_HP, PURSE, PURSE_MAX, hpOf, hpFor, hpFoe, taleHp, COST_BUY, COST_NONE, costOf, weakOf, COST_REROLL, GAIN_SELL, SHOP_SIZE, UP_COST, POOL_COPIES,
  CLANS, TRAITS, KEYWORDS, TERMS, kinOf, alsoOf, SOLO, CAPTAINS, noKw, traitOf, lastKinds, clearKw, gated, gateDone, gateHeld, PEDDLER, settleHand, refuse, toss, noTri, buyCost, BOSSES, capOf, LANDS, GIFTS, TALES, CHEER_MAX, SPELLS, DEFS: D, KW,
  newGame, WISE, AIM, captainChoices, startTurn, prepFight, think, netThink, preview, forecast, endShopPhase, finishGame, simulate, combat, botTurn,
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, GISHI_X, DRAGON_T, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, numsOf, SUP, SUPS, holds, may, kwN, kwMax, kwLeft, noWhy, kwOf, kwName, kwNew, skillsOf, SOKEN, SUNA, TSUMUGI, BRIEF, hasId, TOPS, TOP_X: Object.keys(TOPS).map(k => [k, X(TOPS[k])]), coalOf, flameOf, FSTEP, FUP, FLAME, COAL, COALUP, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, FEEDS, feedsLeft, mayFeed, tryFeed, tryDrop, holdPlan, upOf, REST, restOf, GROW, GROW2, GROW3, KISHO, POLAR, EDGE, SAPS, RMULT, RBASE, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  toHand, swapHand, handRoom, mainClan, isC, RACES, BANS, BAN_SHOP, banPay, buyFull, rollFull, rollLeft, BAN_ROLL, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, CARDS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
