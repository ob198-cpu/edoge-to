/* エドロワ — ゲームエンジン v2（DOMに依存しない純粋なロジック）
   window.Engine として読み込む。状態 g はそのままJSONにできる。 */
(function (root) {
'use strict';

const MAX_BOARD = 7, MAX_HAND = 10, MAX_RANK = 6, START_HP = 40;
const COST_NONE = 2, COST_BUY = 3, GAIN_SELL = 1, COST_REROLL = 1;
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
  kiko:   '機巧にアイテムを使うと、上がった分だけ、お店の機巧もずっと上がる。機巧どうしは、重ねて合体できる。',
  mori:   'ターン終了時、攻撃力と体力が「1+年輪」ずつ増える。',
  ushio:  '「護符」が割れるたび、ずっと+3/+3。',
  homura: 'これに団員を重ねると、くべる（1ターンに1回。「炭」は何回でも）。くべるたび、さらに+2/+2。炭が3大きくなるごとに、+1/+1ずつ増える。',
  kage:   '倒れるたび、ずっと+3/+3。',
  hoshi:  '舞台に出すと、「握り飯」を1枚得る。1夜に1回、コイン1枚で「アイテム強化」+（ランク×50）%。',
  all:    'どの種族としても数え、6種族の力をすべて持つ。「護符」「腐食」などの技能は持てない。'
};
const RACES = Object.keys(CLANS).filter(c => c !== 'none' && c !== 'all');

const KEYWORDS = {
  guard:  { name: 'かばう', desc: '敵の攻撃を、先に受ける。攻撃されたときは、ダメージが半分。自分から攻撃したときは、そのまま受ける。' },
  ward:   { name: '護符',   desc: '最初に受けるダメージを0にする。' },
  venom:  { name: '腐食',   desc: '攻撃し合った相手に、今の体力の半分を追加でダメージ。機巧には9割。「護符」で防げる。' },
  twin:   { name: '連撃',   desc: '2回続けて攻撃する。1回目はダメージを受けない。' },
  cleave: { name: '薙ぎ払い', desc: 'ねらった相手の両隣にも、同じダメージ。' },
  revive: { name: '怨恨',   desc: '倒れると、1度だけ体力1で復活する。持っていた「護符」も戻る。' }
};
const TERMS = {   // 技能ではない言葉の説明
  join: { name: '合体',   desc: 'お店か控えの機巧を、舞台の機巧に重ねると1体になる。重ねたほう（素材）の攻撃力も体力も力も、全部足される。' },
  blast: { name: '全体攻撃', desc: '敵全員に同時にダメージ。「怨恨」と、「護符が割れるたび」「倒れるたび」の力を働かせない。' },
  burn: { name: 'くべる', desc: '団員を1人燃やして、その攻撃力と体力と技能（「かばう」のほか）を、全部もらう。1ターンに1回まで。「炭」は何回でもくべられる。' },
  sumi: { name: '炭', desc: '何回でもくべられる団員。3人くべるごとに、攻撃力と体力が1ずつ大きくなって出てくる。' },
  bond: { name: '結束', desc: '舞台に同じ種族が4人で、種族の力が2倍。6人で4倍。機巧は1.2倍と1.5倍。' },
  comp: { name: 'これを強化する',   desc: '力が働くたびに、同じ力の効き目が大きくなる。' },
  rest: { name: '土中育成', desc: '控えに置くと、毎晩、年輪を「お店のランク×2」増やし、自分の攻撃力と体力も年輪の数だけ上がる。' },
  ring: { name: '年輪',   desc: '場に1つだけたまる数。たまるほど、森霊の力で増える攻撃力と体力が、全部大きくなる。団員を売っても減らない。' }
};
TERMS.rise2 = { name: '超怨恨', desc: '「怨恨」で復活できる回数が、もう1回増えて、2回になる。' };
TERMS.wave = { name: '潮の力', desc: '「護符」が割れるたびに、潮族がずっと増える量。はじめは3。「網元の見習い」「渦潮の踊り子」「大店の番頭」「深淵の大だこ」が増やす。「しおまねき」は、攻撃力だけを増やす。' };
TERMS.shade = { name: '影の力', desc: '倒れるたびに、影がずっと増える量。はじめは3。「こうもり見習い」「墓守りフクロウ」「影踏み童子」「影縫い」「夜鷹」「泣き女」「影武者」が増やす。' };
TERMS.mk = { name: '「店の機巧」', desc: '舞台の機巧にアイテムを使うたびに増える、お店の機巧の強化。' };
TERMS.up = { name: 'アイテム強化', desc: 'アイテムで上がる攻撃力と体力が、この%だけ増える。' };
const KW = ['guard', 'ward', 'venom', 'twin', 'cleave', 'revive'];

/* ---------- 団長 ---------- */
const CAPTAINS = {
  gon:     { name: '大食らいのゴン', text: '体力70で始める。', art: { sp: 'bear', c: '#b98455', hat: 'chef', item: 'drum' } },
  mina:    { name: '値切りのミナ', text: '毎ターン、最初の入れ替えが3回無料。', art: { sp: 'fox', c: '#f08a4b', item: 'fan', hat: 'flower' } },
  roku:    { name: '目利きのロク', text: 'お店に並ぶ団員に今のランクを1人追加。今のランクの団員は、雇う時のコインが1枚安い。', art: { sp: 'owl', c: '#9a8f86', item: 'mirror', hat: 'top' } },
  hagane:  { name: '鍛冶師ハガネ', text: '「アイテム強化」のボタンを無料で使え、星霊がいない夜も1回使える。増える割合に「お店のランク×50」%を足す。', art: { sp: 'human', c: '#e8b48c', h: '#3a2a22', item: 'hammer', hat: 'band', outfit: 1, a: '#7a4a2b' } },
  zeni:    { name: '金庫番ゼニー', text: '第2夜から、毎晩コイン+1枚。', art: { sp: 'raccoon', c: '#8c8c9c', item: 'coin', hat: 'top' } },
  asa:     { name: '早起きのアサ', text: 'ランクを上げる値段が、いつもコイン2枚安い。', art: { sp: 'bird', c: '#f6ecd6', a: '#e5484d', item: 'bell' } },
  tsumugi: { name: '糸紡ぎのツムギ', text: 'ターン終了時、いちばん左の団員の攻撃力を「お店のランク×3」上げる。', art: { sp: 'human', c: '#f3d2b3', h: '#5b3b6b', item: 'scroll', hat: 'flower', outfit: 1, a: '#c05a9a' } },
  raiden:  { name: '用心棒ライデン', text: '戦闘開始時、「護符」のない団員のうち、いちばん左の1人に「護符」を与える。', art: { sp: 'dog', c: '#d9b27a', item: 'shield', hat: 'helm', a: '#f6a93f' } },
  kagari:  { name: '篝火のカガリ', text: '戦闘開始時、敵全体に「お店のランク+1」ダメージ。', art: { sp: 'imp', c: '#e0624a', item: 'torch', hat: 'band', a: '#ffd24a' } },
  suzu:    { name: '鈴鳴らしのスズ', text: 'ターン終了時にランダムなアイテムを1枚得る（2夜目から）。', art: { sp: 'rabbit', c: '#f5e9f0', item: 'bell', hat: 'witch', a: '#7a5fb8' } },
  tome:    { name: '質屋のトメ', text: '団員を売ると、コイン+1枚。毎晩の1人目は+3枚。「炭」には働かない。', art: { sp: 'elder', c: '#e8c9a0', h: '#cfcfcf', item: 'coin', outfit: 1, a: '#3f6b5a' } },
  yami:    { name: '闇市のヤミ', text: '体力を1払い、炭を2枚もらう。炭が極にならなくなる。', skill: { cost: 0, target: null }, art: { sp: 'cat', c: '#4a4458', c2: '#8f86a8', item: 'bottle', hat: 'hood', a: '#6f55ad' } },
  hina:    { name: '雛壇のヒナ', text: '団員が「極」になるたび、毎晩配られるコインが、ずっと1枚増える。入れ替えるたび、舞台でいちばん多い種族が必ず並ぶ。', art: { sp: 'human', c: '#f6dcc6', h: '#2a2030', hat: 'crown', item: 'fan', outfit: 1, a: '#e5484d' } },
  kiri:    { name: '霧隠れのキリ', text: '戦いに負けたときのダメージが、3分の2になる。', art: { sp: 'ghost', c: '#dfe7ef', hat: 'kasa', item: 'lantern' } },
  mari:    { name: '手毬のマリ', text: 'コインを1枚払って、お店の団員全員の攻撃力と体力を「お店のランク+1」上げる。', skill: { cost: 1, target: null }, art: { sp: 'squirrel', c: '#d98c5f', item: 'orb', hat: 'flower', a: '#58c79a' } },
  dai:     { name: '大工のダイ', text: '戦闘開始時、自分の団員全員の体力を「お店のランク×3」上げる。', art: { sp: 'bear', c: '#8a6b52', item: 'pick', hat: 'helm', a: '#f6a93f' } }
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
const noKw = u => D[u.id].clan === 'all', holds = u => !noKw(u);   // 全種族の団員は、技能を持てない
const isC = (u, c) => D[u.id].clan === c || (D[u.id].clan === 'all' && c !== 'none');
const mates = (p, s, c) => p.board.filter(u => u !== s && isC(u, c));
/* 機巧: お店の機巧をずっと強くする */
const bondK = p => ({ 2: 1.2, 4: 1.5 }[bond(p, 'kiko')] || 1);   // 機巧の力は、4人で1.2倍、6人で1.5倍
function addMk(p, a, h) { p.mkA = (p.mkA || 0) + a; p.mkH = (p.mkH || 0) + h; p.shop.forEach(u => { if (isC(u, 'kiko')) buff(u, a, h); }); }
/* 星霊: アイテムの強化（p.itemUp %）。アイテムで上がる攻撃力と体力が、その分だけ大きくなる（端数は切り上げ） */
const upItem = (p, n) => Math.ceil(n * (100 + ((p && p.itemUp) || 0)) / 100);
const itemText = (sid, p) => (p && p.itemUp ? SPELLS[sid].text.replace(/\+(\d+)/g, (_, n) => '+' + upItem(p, +n)) : SPELLS[sid].text);
function addItemUp(p, n) { p.itemUp = (p.itemUp || 0) + n; }
const STAR_PCT = 50, smithOf = p => (pw(p) === 'hagane' ? HAGANE * p.rank : 0);
function starPlan(g, p) {   // 次にアイテムを強くする星霊（1夜に1人1回。ランクの高い順）と、あと何人残っているか
  const L = p.board.filter(u => isC(u, 'hoshi') && u.starNight !== g.turn).sort((a, b) => D[b.id].tier * m(b) - D[a.id].tier * m(a));
  if (smithOf(p) && p.smithN !== g.turn && !p.board.some(u => isC(u, 'hoshi'))) return { uid: null, pct: smithOf(p), smith: smithOf(p), left: 1, cost: 0 };   // ハガネは、星霊がいない夜も1回
  return L.length ? { uid: L[0].uid, pct: D[L[0].id].tier * STAR_PCT * m(L[0]) * bond(p, 'hoshi') + smithOf(p), smith: smithOf(p), left: L.length, cost: smithOf(p) ? 0 : 1 } : null;
}
function starUp(g, p) {
  const s = starPlan(g, p);
  if (!s) return p.board.some(u => isC(u, 'hoshi')) ? '今夜は、舞台の星霊全員がアイテムを強くしました' : '舞台に星霊がいません';
  if (p.gold < s.cost) return 'コインが足りません';
  p.gold -= s.cost; if (smithOf(p)) p.smithN = g.turn; if (s.uid) p.board.find(u => u.uid === s.uid).starNight = g.turn; addItemUp(p, s.pct);
  return null;
}
/* 焔族: 自分の団員 f を燃やして、舞台の s が攻撃力・体力・技能（かばうはのぞく）を全部もらう。s が焔族なら、さらに +FLAME（結束と「極」で増える） */
const FLAME = 2;
const flame = (p, s) => (isC(s, 'homura') ? flameOf(p) * m(s) * bond(p, 'homura') : 0);
const canBurn = (f, t) => isUnit(f) && isUnit(t) && f !== t && isC(t, 'homura') && !canJoin(f, t);
function burnPlan(p, f, s) {   // f を s にくべると、どれだけもらえるか
  const k = flame(p.board.includes(f) ? Object.assign({}, p, { board: p.board.filter(u => u !== f) }) : p, s);
  return { a: f.atk + k, h: f.hp + k, kw: noKw(s) ? [] : KW.filter(q => f[q] && q !== 'guard' && !s[q]) };
}
function burn(g, p, s, f) {
  const b = burnPlan(p, f, s); toPool(g, f); buff(s, b.a, b.h); b.kw.forEach(q => { s[q] = true; });
  if (p.isHuman) (p.fire = p.fire || []).push({ uid: f.uid, id: f.id, to: s.uid, a: b.a, h: b.h });
  fire(f, 'onBurned', g, p, f, s);
  p.board.slice().forEach(b => fire(b, 'onBurn', g, p, b, s));
  p.burnt = (p.burnt || 0) + 1;
}
const mayFeed = (p, f) => f.id === 'sumi' || !p.fed;   // 団員をくべられるのは、1ターンに1回まで。炭は何回でも
function feed(g, p, zone, i, uid) {   // 控えか舞台の団員を、舞台の焔族に重ねて燃やす
  const L = zone === 'board' ? p.board : p.hand, f = L[i], t = p.board.find(u => u.uid === uid);
  if (!f || !t) return '団員がいません';
  if (!canBurn(f, t)) return 'くべられるのは、舞台の焔族に重ねたときだけです';
  if (f.reward) return '「極」は、先に舞台に出すとごほうびがもらえます。くべるのは、そのあとにしてください。';
  if (!mayFeed(p, f)) return '団員をくべられるのは、1ターンに1回までです。炭は、何回でもくべられます。';
  L.splice(i, 1); if (f.id !== 'sumi') p.fed = true; burn(g, p, t, f); return null;
}
/* 炭: 燃やすための小さな団員。くべるほど大きくなって出てくる */
const COAL = 3;   // 何人くべるごとに、炭が1大きくなるか
function coal(g, p) { const u = makeUnit(g, 'sumi'), n = Math.floor((p.burnt || 0) / COAL); buff(u, n, n); return u; }
const noTri = (p, id) => ban(p, 'kiwami') || (id === 'sumi' && pw(p) === 'yami');   // 3人そろっても「極」にならない団員
function giveCoal(g, p) {   // 控えがいっぱいでも、3人目なら1枚にまとまるので受け取れる
  const pair = !noTri(p, 'sumi') && ownedCount(p, 'sumi') >= 2 && p.hand.some(u => u.id === 'sumi' && !u.golden);
  if (pair) p.hand.push(coal(g, p)); else take(g, p, coal(g, p));
  checkTriple(g, p);
}
const bellNight = g => g.turn >= 2;   // スズの力が働く夜
/* 複利: 今の攻撃力と体力の r% ずつ増える（少なくとも lo）。戦いの中では、傷つく前の値（src）で数える */
const DAIRYU = 5;
const RATE = { shiro: 30, eikyu: 30, sennen: 12, daiseirei: 20, daio: 30, dairyu: DAIRYU, tokoyo: 12, tamakui: 3, kenja: 30, maneki: 6, dancho: 20 };
/* これを強化する: 力が働いた夜ごとに、次の夜の倍率がこれだけ上がる（u.up が強化した夜の数。1夜に1つまで） */
const STEP = { shiro: 10, eikyu: 10, sennen: 4, daiseirei: 10, daio: 6, dairyu: 10, tokoyo: 6, tamakui: 3, kenja: 10, maneki: 3, dancho: 10 };
const rate = (id, u) => RATE[id] + STEP[id] * ((u && u.up) || 0);
const SAP = 1, sapOf = p => Math.floor(ringOf(p) * SAP);   // 千年の世界樹: 年輪1ごとに、倍率が上がる%
const rateOf = (id, u, p) => rate(id, u) + (id === 'sennen' && p ? sapOf(p) : 0);
/* 天守のからくり城: 素材 f が合体したとき、味方全員に足す量 */
const castleOf = (s, f) => { const r = Math.min(COMP_MAX, rate('shiro', s) * m(s)); return { a: Math.ceil(f.atk * r / 100), h: Math.ceil(f.hp * r / 100) }; };
const gishiOf = (r, u, k) => k * r * (1 + ((u && u.up) || 0));   // 大からくり技師が、次に雇ったときに追加する量
/* 歯車兵の大きさ: 出した団員（戦いの前の数）と同じ。2体出す星鋼の巨兵は、その半分。極は2倍 */
const heiOf = (u, k, id) => [u.atk, u.hp].map(v => (id === 'seikou' ? Math.ceil(v * k / 2) : v * k));
const TWICE = 2;   // 双子星の姉妹が、1夜に働く回数
const usedOf = p => p.spellsAll || 0;   // これまで使ったアイテムの枚数
const upped = u => { (u.src || u).upN = 1; };   // 今夜、働いた
const X = r => String((100 + r) / 100), thenUp = (r, top) => (r >= (top || COMP_MAX) ? 'にする。' : 'にし、これを強化する。');
const pct = (v, r, lo) => Math.max(lo || 0, Math.ceil(v * r / 100));
const DRAGON_MAX = 60, topOf = u => (u.id === 'dairyu' ? DRAGON_MAX : COMP_MAX);   // 大噴火の竜だけは、1.6倍まで（ご指定 2026-12-27。前は1.35倍）
const COMP_MAX = 100;   // 1人が1夜に複利で増えるのは、合わせてこの%まで。その先は lo の分だけ
function room(u, r) { const k = Math.max(0, Math.min(r, topOf(u) - (u.comp || 0))); u.comp = (u.comp || 0) + k; return k; }
function swell(u, r, lo, lh) { r = room(u, r); buff(u, pct(u.atk, r, lo), pct(u.hp, r, lh === undefined ? lo : lh)); }
const WAVE = 3, SHADE = 3;   // 潮族・影の力で増える量のもと
/* 森霊: 年輪。旅団に1つだけの数で、1たまるごとに、年輪の力で追加する量が1増える。団員が売られても、入れ替わっても減らない。
   夜のあいだに増えた分は ringNew にためておき、全員の力が働いたあとで足す（同じ夜は、全員が同じ数で働く。札の数と本当の数をそろえるため） */
const GROW = 2, GROW2 = 4;   // 舞台で1回働くたびに増える年輪（花咲かの翁は GROW2）
const REST = 2, restOf = p => REST * p.rank;   // 控えの団員（土中育成・種まき娘）1人が毎晩増やす年輪は「お店のランク×2」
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
const coalOf = p => 1 + Math.floor((p.burnt || 0) / 3);   // 今の「炭」の大きさ
const flameOf = p => FLAME + Math.floor(coalOf(p) / FSTEP), FSTEP = 3;   // 焔族の種族の力: 炭が3大きくなるごとに1増える
const waveOf = p => WAVE + (p.wUp || 0), waveA = p => waveOf(p) + (p.wA || 0), shadeOf = p => SHADE + (p.kUp || 0), shadeA = p => shadeOf(p) + (p.kA || 0);
const mkA = p => halfOf(p.mkA || 0), mkH = p => halfOf(p.mkH || 0);   // 店の機巧の半分
const numsOf = p => ({ noTri: noTri(p, 'sumi'), coal: coalOf(p), wave: waveOf(p), waveA: waveA(p), shade: shadeOf(p), shadeA: shadeA(p), mkA: mkA(p), mkH: mkH(p), item: p.itemUp || 0, rank: p.rank });
/* 説明に出す量。x がないとき（図鑑・相手の団員）は式で書く。t: 何倍か、b: 足す数、half: 半分だけ */
const NAME = { coal: '炭の大きさ', wave: '潮の力', shade: '影の力', rank: 'お店のランク' };
const amx = (x, g, k, o) => { const { b = 0, t = 1, half } = o || {}, v = x && (half ? halfOf(x[k]) : x[k]); return x ? String(g * (b + t * v)) : `「${b ? b + '+' : ''}${NAME[k]}${half ? 'の半分' : ''}」${g * t > 1 ? `の${g * t}倍` : ''}`; };
const shx = (x, g) => x && x.shadeA !== x.shade ? `攻撃力を${g * x.shadeA}、体力を${g * x.shade}、ずっと追加する。` : `攻撃力と体力を、ずっと${amx(x, g, 'shade')}ずつ追加する。`;   // 影の力の数だけ育つ
const wvx = (x, g, o, e) => { const { b = 0, t = 1 } = o || {}; return x && x.waveA !== x.wave ? `攻撃力を${g * (b + t * x.waveA)}、体力を${g * (b + t * x.wave)}、${e ? 'ずっと' : ''}追加する。` : `攻撃力と体力を${e ? '、ずっと' : ''}${amx(x, g, 'wave', o)}ずつ追加する。`; };   // 潮の力の数だけ育つ
const itx = (x, n, one) => { const v = x ? Math.ceil(n * (100 + x.item) / 100) : n; return `+${v}${one ? '' : `/+${v}`}${x ? '' : '（「アイテム強化」も乗る）'}`; };   // アイテム強化が乗る量
const blastT = (x, g, o) => `「全体攻撃」で${amx(x, g, 'coal', o)}${x ? '' : 'の'}ダメージ`;
const RMULT = { tsuta: 3, kumanushi: 4, wakagi: 3, ootsuno: 2 };   // 年輪の何倍か（書いていない団員は1倍）
const RINGERS = ['mebuki', 'kafun', 'kinoko', 'koke', 'kataribe', 'ibara', 'kumanushi', 'tsuta', 'ootsuno', 'wakagi'], HALFERS = ['donguri'];   // 追加する量が、年輪の数だけ・年輪の半分だけ増える団員
const isUnit = x => !!x && !x.sp;
/* 種族の結束: 舞台の同じ種族が4人で種族の力が2倍、6人で4倍。合体した機巧は、1体と数える */
const BOND = [4, 6], BONDX = 4, FAVOR = [3, 5];
const bondCount = (p, c) => p.board.reduce((n, u) => n + (isC(u, c) ? 1 : 0), 0);
const bondOf = n => n >= BOND[1] ? BONDX : n >= BOND[0] ? 2 : 1;
const bond = (p, c) => (ban(p, 'same') ? 1 : bondOf(bondCount(p, c)));
/* お店の団員全員を、ずっと強くする */
function addShop(p, n, a) { p.shopUp = (p.shopUp || 0) + n; if (a) p.shopA = (p.shopA || 0) + a; p.shop.forEach(u => buff(u, n + (a || 0), n)); }   // a: 攻撃力だけ余分に付く分
const shopFit = (p, u) => { const h = p.shopUp || 0, a = h + (p.shopA || 0); if (a || h) buff(u, a, h); };   // 新しく並ぶ団員に付ける
const weakOf = (p, s) => others(p, s).reduce((w, u) => (!w || u.atk + u.hp < w.atk + w.hp ? u : w), null);   // 自分を除いて、いちばん弱い味方
function adjOf(p, u) { const i = p.board.indexOf(u); return [p.board[i - 1], p.board[i + 1]].filter(Boolean); }
function buff(u, a, h) { u.atk += a; u.hp += h; }
function gainUnit(g, p, id) { if (!id) return; g.pool[id]--; take(g, p, fresh(g, p, id)); }
function gainMain(g, p) { const c = mainClan(p) || pick(g, RACES); gainUnit(g, p, pick(g, BUYABLE.filter(id => D[id].clan === c && D[id].tier <= p.rank && g.pool[id] > 0))); }   // 舞台でいちばん多い種族から1人
function others(p, s) { return p.board.filter(u => u !== s); }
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
  const old = p.board.map(x => [x, x.atk, x.hp, x.ward]), up = p.shopUp || 0, w0 = p.wUp || 0, k0 = p.kUp || 0, r0 = p.ringNew || 0; p.fire = [];
  f();
  const ch = old.filter(o => o[0].atk !== o[1] || o[0].hp !== o[2] || o[0].ward !== o[3]).map(o => ({ uid: o[0].uid, a: o[0].atk - o[1], h: o[0].hp - o[2], ward: o[0].ward && !o[3], atk: o[0].atk, hp: o[0].hp }));
  const say = (p.wUp || 0) > w0 ? `潮族の力 +${p.wUp - w0}` : (p.kUp || 0) > k0 ? `影の力 +${p.kUp - k0}` : (p.ringNew || 0) > r0 ? `年輪 +${p.ringNew - r0}` : null;
  if (ch.length || p.fire.length || say || (p.shopUp || 0) > up) steps.push({ say: say, ring: ringOf(p) + (p.ringNew || 0), up: (p.shopUp || 0) - up, upAll: p.shopUp || 0, upA: p.shopA || 0, by: u ? u.uid : null, ch: ch, fire: p.fire });
  p.fire = [];
}

// トークン
U('neji', 'ねじくず', 'kiko', 1, 2, 2, {}, null, { token: true }, { sp: 'golem', c: '#aab7c4', o: { ears: 'none' }, mark: 'gear' });
U('hei', '歯車兵', 'kiko', 1, 3, 4, { guard: 1 }, null, { token: true }, { sp: 'robot', c: '#8ea4bb', item: 'spear', a: '#ffd24a' });
U('sumi', '炭', 'none', 1, 1, 1, {}, (g, u, r, x) => '焔族に重ねて、何回でもくべられる団員。売るとコインを1枚もらえる。' + (g > 1 ? '' : 'もとは攻撃1・体力1で、3人くべるごとに、どちらも1ずつ増えて出てくる。' + (x && x.noTri ? '' : '3人そろうと「極」になる。')), { token: true }, { sp: 'flame', c: '#4a4048' });
U('hitodama', '人魂', 'kage', 1, 1, 1, { venom: 1 }, null, { token: true }, { sp: 'flame', c: '#b9a6ee' });

/* ランク1 */
U('zenmai', 'ぜんまいネズミ', 'kiko', 1, 3, 4, {}, (g, u, r, x) => `形見: ${x ? 2 + x.mkA : 2}/${x ? 2 + x.mkH : 2}の「ねじくず」を${g}体出す。${x ? '' : '「店の機巧」の強化も、半分付く。'}`, {
  onDeath(C, s) { times(m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'mouse', c: '#b9c6d3', mark: 'gear' });
U('buriki', 'ブリキの盾番', 'kiko', 1, 3, 6, { guard: 1 }, () => 'コイン2枚で雇える。', { cost: 2 }, { sp: 'robot', c: '#c7b299', item: 'shield', a: '#3fa7d6' });
U('mebuki', '芽吹きの子', 'mori', 1, 1, 2, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の体力を${amt(1, g, r)}追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, 0, m(s) * (1 + ringOf(p))); ringUp(p, GROW * m(s)); } }, { sp: 'sprout', c: '#a8e08a' });
U('donguri', 'どんぐり投げ', 'mori', 1, 3, 2, {}, (g, u, r) => `「土中育成」を持つ。名乗り: 両隣の味方の攻撃力と体力を${amh(1, g, r)}ずつ追加する。`, {
  rest: 1, onPlay(g, p, s) { const n = m(s) * (1 + halfOf(ringOf(p))); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'squirrel', c: '#c98a55', hat: 'band', a: '#5d9c5c' });
U('gyosho', '小舟の行商', 'ushio', 1, 3, 4, { ward: 1 }, g => `「護符」を持つ。この団員を売るとコインを${1 + g}枚もらえる。`, { sellBonus: 1 }, { sp: 'seal', c: '#9fc6dc', hat: 'kasa', item: 'coin' });
U('shiomaneki', 'しおまねき', 'ushio', 1, 1, 2, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${g}/+0。`, {
  onPlay(g, p, s) { p.wA = (p.wA || 0) + m(s); } }, { sp: 'crab', c: '#f0728a' });
U('hinoko', '火の粉の精', 'homura', 1, 3, 3, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。形見: ${blastT(x, g)}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onDeath(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'flame', c: '#ffb44a' });
U('sumiuri', '炭売りの小鬼', 'homura', 2, 2, 3, {}, g => `名乗り: 「炭」を${g}つ、控えに加える。ターン開始時: 「炭」を${g}つ、控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); } }, { sp: 'imp', c: '#e8735a', item: 'coin' });
U('kageboshi', '影ぼうし', 'kage', 1, 2, 1, { revive: 1 }, null, {}, { sp: 'ghost', c: '#7d6bb0' });
U('komori', 'こうもり見習い', 'kage', 1, 2, 1, {}, g => `味方の「形見」が、それぞれ${g + 1}回働く。名乗り: 影が倒れて増える量を、ずっと+${g}/+0。`, {
  onPlay(g, p, s) { p.kA = (p.kA || 0) + m(s); } }, { sp: 'bat', c: '#8f7ac8' });
U('hoshikuzu', '星くずの子', 'hoshi', 1, 1, 3, { twin: 1 }, (g, u, r, x) => `アイテムを使うたび、攻撃${itx(x, g, 1)}。`, {
  onSpell(g, p, s) { buff(s, upItem(p, m(s)), 0); } }, { sp: 'starkid', c: '#ffe27a' });
U('tsukimi', '月見うさぎ', 'hoshi', 1, 2, 3, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'rabbit', c: '#fff4d6', mark: 'moon' });
U('yojinbo', '野良の用心棒', 'none', 1, 3, 4, { guard: 1 }, (g, u, r, x) => `名乗り: 自分の攻撃力と体力を${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
  onPlay(g, p, s) { const n = 2 * p.rank * m(s); buff(s, n, n); } }, { sp: 'dog', c: '#c9a27a', hat: 'band', mark: 'scar' });
U('noraneko', 'のら猫', 'none', 1, 2, 3, {}, (g, u, r, x) => `名乗り: お店の団員全員の攻撃力を${amx(x, g, 'rank', { b: 1 })}、体力を${amx(x, g, 'rank')}ずっと追加する。`, {
  onPlay(g, p, s) { addShop(p, p.rank * m(s), m(s)); } }, { sp: 'cat', c: '#e8d9c0' });

/* ランク2 */
U('haguruma', '歯車職人', 'kiko', 2, 3, 5, {}, g => `名乗り: アイテム「握り飯」を${3 * g}枚得る。`, {
  onPlay(g, p, s) { times(3 * m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'human', c: '#f0cba8', h: '#6b4a2b', item: 'wrench', hat: 'gearhat', outfit: 1, a: '#7f97ad' });
U('haihin', '廃品ゴーレム', 'kiko', 2, 5, 6, { guard: 1 }, (g, u, r, x) => `形見: ${x ? 2 + x.mkA : 2}/${x ? 2 + x.mkH : 2}の「ねじくず」を${2 * g}体出す。${x ? '' : '「店の機巧」の強化も、半分付く。'}`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'neji', false)); } }, { sp: 'golem', c: '#a58f7a' });
U('nejimaki', 'ねじ巻き鳥', 'kiko', 2, 5, 5, {}, (g, u, r, x) => `これに機巧が合体するたび、その機巧の攻撃力と体力を、さらに${g > 1 ? `${g}倍` : ''}足す。`, {
  onMerge(g, p, s, t, f) { if (s === t) buff(s, f.atk * m(s), f.hp * m(s)); } }, { sp: 'bird', c: '#c9d6e2', a: '#f6a93f', mark: 'gear' });
U('koke', '苔むす守り手', 'mori', 2, 2, 6, { guard: 1 }, (g, u, r) => `ダメージを受けて生き残るたび、自分の攻撃力を${amt(2, g, r)}追加する。`, {
  onDamaged(C, s) { C.buff(s, m(s) * (2 + (C.info(s).ring || 0)), 0); } }, { sp: 'turtle', c: '#9ccf7a', a: '#5d8f4f' });
U('kafun', '花粉はこび', 'mori', 2, 1, 1, {}, (g, u, r) => `ターン終了時: 他の味方からランダムに2人、攻撃力と体力を${amt(1, g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const L = others(p, s); for (let i = 0; i < 2 && L.length; i++) buff(L.splice(Math.floor(rand(g) * L.length), 1)[0], m(s) * (1 + ringOf(p)), m(s) * (1 + ringOf(p))); } }, { sp: 'bee', c: '#ffd24a' });
U('kinoko', 'きのこ番', 'mori', 2, 2, 3, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力を${amt(1, g, r)}追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, m(s) * (1 + ringOf(p)), 0); ringUp(p, GROW * m(s)); } }, { sp: 'sprout', c: '#f1e3c8', o: { ears: 'none' }, hat: 'shellhat', item: 'spear' });
U('dokutoge', '岩礁の腐食トゲ', 'ushio', 2, 5, 6, { venom: 1, ward: 1 }, () => '「腐食」を持つ：攻撃し合った相手に、今の体力の半分を追加でダメージ。「護符」を持つ。', {}, { sp: 'puffer', c: '#e9d27a' });
U('nakagai', '波止場の仲買人', 'ushio', 2, 3, 4, {}, g => g === 1 ? '名乗り: 左隣の味方に「護符」を与える。' : '名乗り: 両隣の味方に「護符」を与える。', {
  onPlay(g, p, s) { const i = p.board.indexOf(s); (m(s) > 1 ? [p.board[i - 1], p.board[i + 1]] : [p.board[i - 1]]).filter(u => u && holds(u)).forEach(u => { u.ward = true; }); } }, { sp: 'seal', c: '#8fb0c4', hat: 'top', item: 'book', a: '#3a8ec0' });
U('amimoto', '網元の見習い', 'ushio', 2, 4, 4, {}, g => `売ると、舞台でいちばん多い種族の団員（お店のランクまで）を${g}人、控えに加える。形見: 「護符」が割れて増える量を、ずっと+${g}/+${g}。`, {
  onSold(g, p, s) { times(m(s), () => gainMain(g, p)); checkTriple(g, p); },
  onDeath(C, s) { C.wave(s, m(s)); } }, { sp: 'fish', c: '#6cc0ea', item: 'net' });
U('taimatsu', 'たいまつ持ち', 'homura', 2, 3, 4, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。戦闘開始時: ${blastT(x, g)}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onCombatStart(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'imp', c: '#f08a5a', item: 'torch' });
U('haikaburi', '灰かぶりの闘士', 'homura', 1, 3, 4, {}, (g, u, r, x) => `ターン開始時: 「炭」を${g}つ、控えに加える。味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { half: 1 })}ずつ追加する。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onBurn(g, p, s) { const n = m(s) * halfOf(coalOf(p)); buff(s, n, n); } }, { sp: 'human', c: '#e2b48f', h: '#7a7a85', hat: 'band', outfit: 1, a: '#e0622f', e: 'angry' });
U('hibana', '火花散らし', 'homura', 2, 3, 4, {}, g => `名乗り: 「炭」を${g}つ、控えに加える。くべられると、コインを${2 * g}枚もらえる。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onBurned(g, p, s) { p.gold += 2 * m(s); } }, { sp: 'flame', c: '#ff7a45', hat: 'band', a: '#ffe27a' });
U('hakamori', '墓守りフクロウ', 'kage', 2, 2, 2, {}, g => `形見: 影が倒れて増える量を、ずっと攻撃力+${g}。`, {
  onDeath(C, s) { C.shade(s, m(s), 0); } }, { sp: 'owl', c: '#7f72a8', item: 'lantern' });
U('tozoku', '月夜の盗賊', 'kage', 2, 3, 3, { venom: 1 }, g => `敵を倒すたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onKill(C, s) { C.loot(s); } }, { sp: 'raccoon', c: '#9a90b5', hat: 'hood', a: '#4a3f6b' });
U('kagefumi', '影踏み童子', 'kage', 2, 3, 3, {}, g => `形見: 影が倒れて増える量を、ずっと+${g}/+${g}。1/1「腐食」の「人魂」を${2 * g}体出す。`, {
  onDeath(C, s) { C.shade(s, m(s)); times(2 * m(s), () => C.summon(s.side, s.idx, 'hitodama', false)); } }, { sp: 'human', c: '#d9cfe8', h: '#3a2f55', outfit: 1, a: '#6f55ad', e: 'happy' });
U('deshi', '星読みの弟子', 'hoshi', 2, 3, 3, {}, (g, u, r, x) => `アイテムを3枚使うたび、「アイテム強化」+${x ? 25 * g * x.rank : `（お店のランク×${25 * g}）`}%。`, {
  onSpell(g, p, s) { if (p.spellsAll % 3 === 0) addItemUp(p, 25 * p.rank * m(s)); } }, { sp: 'human', c: '#f3d9b8', h: '#4a5fa8', hat: 'witch', item: 'book', outfit: 1, a: '#4a5fa8' });
U('nagare', '流れ星の使い', 'hoshi', 2, 3, 3, { twin: 1 }, g => `ターン開始時: アイテム「研ぎ石」を${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, 'toishi')); } }, { sp: 'starkid', c: '#ffd76a', hat: 'band', a: '#e5484d' });
U('hoshiuri', '星売りの少年', 'hoshi', 2, 4, 5, {}, g => `売ると、ランク3以下のアイテムを${g}枚得る。`, {
  onSold(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'human', c: '#f3e2d0', h: '#f4f4ff', hat: 'hood', item: 'orb', a: '#3a4a8c' });
U('gakushi', '旅の楽師', 'none', 2, 1, 2, {}, g => `ターン終了時: 他の味方2人に、攻撃力と体力を「一番弱い味方の攻撃力と体力」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const w = weakOf(p, s); if (!w) return; const a = w.atk * m(s), h = w.hp * m(s), L = others(p, s), t = pick(g, L), q = pick(g, L.filter(u => u !== t)); [t, q].forEach(u => { if (u) buff(u, a, h); }); } }, { sp: 'human', c: '#f0cfae', h: '#8a5a33', item: 'violin', hat: 'top', outfit: 1, a: '#b0965f' });
U('monban', '門番の大男', 'none', 2, 3, 5, { guard: 1 }, g => `名乗り: アイテム「値札はがし」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'nefuda')); } }, { sp: 'bear', c: '#a07a5a', hat: 'helm', item: 'shield', a: '#b0965f' });
U('kujiya', 'くじ引き屋', 'none', 3, 2, 2, {}, g => `名乗り: 奇数ランク（1・3・5）の団員をランダムに${g}人、控えに加える。お店のランクより上も出る。`, {
  onPlay(g, p, s) { const even = BUYABLE.filter(id => D[id].tier % 2 === 0); times(m(s), () => gainUnit(g, p, drawId(g, 6, 0, even))); checkTriple(g, p); } }, { sp: 'fox', c: '#f2a65a', item: 'fan', hat: 'kasa' });
U('jouki', '蒸気の重騎', 'kiko', 3, 7, 12, { guard: 1 }, g => `名乗り: アイテム「値札はがし」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'nefuda')); } }, { sp: 'robot', c: '#7f97ad', hat: 'helm', item: 'spear', a: '#e5484d' });
U('drone', '修繕ドローン', 'kiko', 3, 4, 7, {}, g => `ターン開始時: アイテム「握り飯」を${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'robot', c: '#d6e0ea', back: 'wings', e: 'one', a: '#e5484d' });
U('tokei', '時計塔の番人', 'kiko', 3, 5, 8, {}, g => `毎晩2人目を雇うと、舞台でいちばん多い種族の団員（お店のランクまで）を${g}人、控えに加える。`, {
  onBuy(g, p, s, o) { if (p.bought === 2) times(m(s), () => gainMain(g, p)); } }, { sp: 'golem', c: '#c8b089', hat: 'top', item: 'bell', back: 'gear' });
U('kataribe', '古樹の語り部', 'mori', 3, 2, 4, {}, (g, u, r) => `ターン終了時: 他の味方全員の攻撃力と体力を${amt(1, g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  onTurnEnd(g, p, s) { const n = m(s) * (1 + ringOf(p)); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW * m(s)); } }, { sp: 'tree', c: '#c9a26b' });
U('ibara', '茨の番人', 'mori', 3, 4, 7, {}, (g, u, r) => `名乗り: 右隣の味方の攻撃力を${amt(3, g, r)}、体力を${amt(5, g, r)}追加し、「かばう」を与える。`, {
  onPlay(g, p, s) { const t = p.board[p.board.indexOf(s) + 1]; if (t) { buff(t, m(s) * (3 + ringOf(p)), m(s) * (5 + ringOf(p))); if (holds(t)) t.guard = true; } } }, { sp: 'frog', c: '#7fc46f', item: 'spear', back: 'leaves' });
U('tanemaki', '種まき娘', 'mori', 3, 5, 7, {}, (g, u, r) => `名乗り: 舞台にいる味方の「ターン終了時」の力を、今すぐ${g}回ずつ働かせる。控えに置くと、毎晩、年輪を「お店のランク×${REST * g}」増やす。`, {
  onPlay(g, p, s) { times(m(s), () => endAll(g, p, s)); } }, { sp: 'human', c: '#f3d6b8', h: '#6a9a3a', hat: 'flower', item: 'scroll', outfit: 1, a: '#5d9c5c' });
U('tsurishi', '深みの釣り師', 'ushio', 3, 6, 7, {}, g => `味方の「護符」が割れるたび、次の夜のコイン+1枚（1夜に${4 * g}枚まで）。`, {
  onAllyWardLost(C, s) { C.loot(s, 4); } }, { sp: 'cat', c: '#b9c9d6', hat: 'kasa', item: 'rod' });
U('miko', '潮呼びの巫女', 'ushio', 3, 5, 6, {}, g => `ターン開始時: 「護符」のない味方${2 * g}人に「護符」（左から順に）。`, {
  onTurnStart(g, p, s) { let n = 2 * m(s); p.board.forEach(u => { if (n && !u.ward && holds(u)) { u.ward = true; n--; } }); } }, { sp: 'mer', c: '#f3d6c6', h: '#3a8ec0', item: 'staff', a: '#bfeaff' });
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 5, { ward: 1 }, g => `ターン終了時: 「護符」が割れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 4 * m(s); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
U('hifuki', '火吹き芸人', 'homura', 3, 4, 5, {}, g => `ターン終了時: 「炭」を${2 * g}つくべる。`, {
  onTurnEnd(g, p, s) { times(2 * m(s), () => burn(g, p, s, coal(g, p))); } }, { sp: 'human', c: '#eac09a', h: '#c0392b', item: 'torch', hat: 'band', outfit: 1, a: '#e0622f' });
U('yogan', '溶岩の子', 'homura', 3, 5, 9, {}, (g, u, r, x) => `名乗り: 「炭」を${g}つ、控えに加える。この団員がダメージを受けて生き残るたび、${blastT(x, g, { b: 1 })}。`, {
  onPlay(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onDamaged(C, s) { C.blast(s, m(s) * (1 + C.nums(s).coal)); } }, { sp: 'golem', c: '#c0503a', back: 'aura', a: '#ffd24a' });
U('bakuchiku', '爆竹売り', 'homura', 3, 5, 6, {}, (g, u, r, x) => `ターン終了時: 「炭」を${g}つくべる。くべられると、味方全員の攻撃力と体力を${amx(x, g, 'coal', { b: 2 })}ずつ追加する。`, {
  onTurnEnd(g, p, s) { times(m(s), () => burn(g, p, s, coal(g, p))); },
  onBurned(g, p, s) { const n = m(s) * (2 + coalOf(p)); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'fox', c: '#ef8f5a', item: 'bomb', hat: 'band' });
U('kagenui', '影縫い', 'kage', 3, 4, 4, {}, g => `ターン終了時: 影が倒れて増える量を、ずっと+${5 * g}/+${5 * g}。`, {
  onTurnEnd(g, p, s) { p.kUp = (p.kUp || 0) + 5 * m(s); } }, { sp: 'cat', c: '#5a5070', c2: '#9a90b5', hat: 'hood', item: 'sword', a: '#3a2f55' });
U('chochin', '提灯おばけ', 'kage', 3, 3, 3, { revive: 1, guard: 1 }, null, {}, { sp: 'lamp', c: '#f0a35a' });
U('yotaka', '夜鷹', 'kage', 3, 5, 5, { venom: 1, guard: 1 }, g => `形見: 影が倒れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onDeath(C, s) { C.shade(s, 4 * m(s)); } }, { sp: 'bird', c: '#5f557a', hat: 'hood', a: '#3a2f55', e: 'angry' });
U('gakusha', '天文の学者', 'hoshi', 3, 3, 4, {}, g => `ターン開始時: ランク3以下のアイテムを${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'elder', c: '#ecd2b0', h: '#d8d8e8', hat: 'witch', item: 'mirror', outfit: 1, a: '#4a5fa8' });
U('odorite', '星祭りの踊り手', 'hoshi', 3, 4, 5, {}, (g, u, r, x) => `アイテムを使うたび、両隣の味方に${itx(x, 2 * g)}。`, {
  onSpell(g, p, s) { const n = upItem(p, 2 * m(s)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'rabbit', c: '#ffe9a8', item: 'fan', back: 'stars' });
U('inseki', '隕石拾い', 'hoshi', 3, 5, 6, {}, (g, u, r, x) => `「連撃」を持つ味方が攻撃するたび、その味方はずっと${itx(x, 2 * g)}。`, {
  onAllyAttack(C, s, a) { const n = upItem(C.info(s), 2 * m(s)); if (a.twin) C.grow(a, n, n); } }, { sp: 'starkid', c: '#f4c95e', item: 'pick', hat: 'helm' });
U('mekiki', '市場の目利き', 'none', 2, 3, 3, {}, (g, u, r, x) => `名乗り: ${x ? `今のお店のランク（${x.rank}）` : 'お店のランク'}の団員をランダムに${g}人、ただで控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => gainUnit(g, p, drawId(g, 0, p.rank))); checkTriple(g, p); } }, { sp: 'human', c: '#efd0b0', h: '#2f2a3a', hat: 'top', item: 'mirror', outfit: 1, a: '#6b4a8a' });
U('shihan', '旅の師範', 'none', 3, 4, 5, {}, g => `名乗り: 両隣の味方の攻撃力を${g + 1}倍にする（増えるのは100まで）。`, {
  onPlay(g, p, s) { adjOf(p, s).forEach(u => buff(u, Math.min(u.atk * m(s), 100), 0)); } }, { sp: 'elder', c: '#e6c6a0', h: '#eeeeee', item: 'staff', hat: 'kasa', outfit: 1, a: '#7a5632' });
U('rikishi', '大食い力士', 'all', 3, 2, 4, {}, g => `この団員にアイテムを使うたび、さらに攻撃力と体力を「増えた分」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onFed(g, p, s, a, h) { buff(s, a * m(s), h * m(s)); } }, { sp: 'bear', c: '#f0cba8', c2: '#f7e3cf', hat: 'band', a: '#3a4a8a', e: 'angry' });

/* ランク4 */
U('taisho', 'からくり大将', 'kiko', 4, 6, 9, {}, g => `戦闘開始時: 両隣の味方に、自分の攻撃力と体力${g > 1 ? 'の2倍を' : 'と同じだけ'}足す。`, {
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s), x = s.atk * m(s), y = s.hp * m(s); [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => C.buff(u, x, y)); } }, { sp: 'robot', c: '#b08f5a', hat: 'crown', item: 'fan', a: '#e5484d' });
U('bakuretsu', '爆裂ぜんまい箱', 'kiko', 4, 4, 5, { guard: 1 }, (g, u, r, x) => `形見: 敵全員に「自分の攻撃の半分」${g > 1 ? 'の2倍' : ''}${x && u && u.uid ? `（今は${g * halfOf(u.atk)}）` : ''}のダメージ。`, {
  onDeath(C, s) { const n = m(s) * halfOf(s.atk); C.foes(s).forEach(t => C.deal(t, n, s)); } }, { sp: 'golem', c: '#5a5568', item: 'bomb', e: 'angry' });
U('kumitate', '組み立て工', 'kiko', 4, 5, 8, { guard: 1 }, (g, u, r, x) => (x && u && u.uid ? `形見: ${heiOf(u, g, 'kumitate').join('/')}「かばう」の歯車兵を1体出す。` : `形見: ${g > 1 ? '自分の2倍の' : '自分と同じ'}攻撃力と体力で「かばう」を持つ歯車兵を1体出す。`), {
  onDeath(C, s) { const v = heiOf(s.src || s, m(s), 'kumitate'); times(1, () => C.summon(s.side, s.idx, 'hei', s.golden, { atk: v[0], hp: v[1] })); } }, { sp: 'human', c: '#e8c4a0', h: '#4a4a55', hat: 'gearhat', item: 'hammer', outfit: 1, a: '#7f97ad' });
U('ootsuno', '実りの大角鹿', 'mori', 4, 5, 6, {}, (g, u, r) => `形見: 味方全員の攻撃力と体力を、ずっと${amt(2, 2 * g, r)}ずつ追加する。`, {
  onDeath(C, s) { const n = 2 * m(s) * (2 + (C.info(s).ring || 0)); C.friends(s).forEach(t => C.grow(t, n, n)); } }, { sp: 'deer', c: '#c99a66', back: 'leaves' });
U('kumanushi', '森の主', 'mori', 4, 6, 8, { guard: 1, ward: 1 }, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力と体力を${amt(5, 4 * g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = 4 * m(s) * (5 + ringOf(p)); buff(s, n, n); ringUp(p, GROW * m(s)); } }, { sp: 'bear', c: '#6f8f5a', c2: '#b9d6a0', back: 'leaves', e: 'sleepy' });
U('tsuta', 'つたの織り姫', 'mori', 4, 4, 6, {}, (g, u, r) => `ターン終了時: 両隣の味方の攻撃力と体力を${amt(3, 3 * g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const n = 3 * m(s) * (3 + ringOf(p)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'human', c: '#8a6a4c', h: '#4f8a3c', hat: 'flower', a: '#6fae4a' });
U('oago', '深海の大顎', 'ushio', 4, 8, 12, { venom: 1, guard: 1 }, (g, u, r, x) => `ターン終了時: 「護符」を持つ味方全員の${wvx(x, g)}`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, m(s) * waveA(p), m(s) * waveOf(p)); }); } }, { sp: 'shark', c: '#6f8fb0' });
U('okami', '真珠商の女将', 'ushio', 4, 7, 9, {}, g => `ターン開始時: 「護符」が割れて増える量を、ずっと+${10 * g}/+${10 * g}。`, {
  onTurnStart(g, p, s) { p.wUp = (p.wUp || 0) + 10 * m(s); } }, { sp: 'mer', c: '#f3d6c6', h: '#c05a9a', hat: 'shellhat', item: 'coin' });
U('ooname', '大波乗り', 'ushio', 4, 5, 7, {}, g => `形見: 「護符」のない味方${2 * g}人に「護符」を付ける（左から順に）。`, {
  onDeath(C, s) { C.friends(s).filter(u => !u.ward && holds(u)).slice(0, 2 * m(s)).forEach(u => C.give(u, 'ward')); } }, { sp: 'whale', c: '#5f9fd0', back: 'bubbles' });
U('gouka', '業火の将', 'homura', 4, 5, 7, {}, (g, u, r, x) => `味方がくべるたび、味方全員の攻撃力と体力を${amx(x, g, 'coal')}ずつ追加する。`, {
  onBurn(g, p, s) { const n = m(s) * coalOf(p); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'imp', c: '#c0392b', hat: 'helm', item: 'sword', a: '#ffd24a' });
U('funka', '噴火獣', 'homura', 4, 4, 6, {}, (g, u, r, x) => `戦闘開始時: ${blastT(x, g, { t: 3 })}。`, {
  onCombatStart(C, s) { C.blast(s, 3 * m(s) * C.nums(s).coal); } }, { sp: 'dragon', c: '#d0553a', back: 'aura' });
U('hanabi', '花火師', 'homura', 4, 5, 6, {}, g => `ターン終了時: 両隣の味方が、「炭」を${g}つずつくべる。`, {
  onTurnEnd(g, p, s) { adjOf(p, s).forEach(u => times(m(s), () => burn(g, p, u, coal(g, p)))); } }, { sp: 'human', c: '#eac6a0', h: '#2f2a3a', hat: 'band', item: 'bomb', outfit: 1, a: '#3a4a8a' });
U('watashi', '冥府の渡し守', 'kage', 4, 4, 5, {}, (g, u, r, x) => `味方が倒れるたび、自分の${shx(x, 3 * g)}`, {
  onAllyDeath(C, s) { const q = C.nums(s), n = 3 * m(s); C.grow(s, n * q.shadeA, n * q.shade); } }, { sp: 'elder', c: '#cfc6de', h: '#8a80a8', hat: 'hood', item: 'spear', outfit: 1, a: '#4a3f6b' });
U('nakime', '泣き女', 'kage', 4, 3, 6, { revive: 1 }, g => `形見: 影が倒れて増える量を、ずっと+${8 * g}/+${8 * g}。`, {
  onDeath(C, s) { C.shade(s, 8 * m(s)); } }, { sp: 'ghost', c: '#c9d6f0', hat: 'flower' });
U('kagemusha', '影武者', 'kage', 4, 7, 8, {}, g => `名乗り: 影が倒れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onPlay(g, p, s) { p.kUp = (p.kUp || 0) + 4 * m(s); } }, { sp: 'human', c: '#4a4458', h: '#2a2438', hat: 'hood', item: 'sword', outfit: 1, a: '#2f2a3a', e: 'glow', blush: 0 });
U('seiza', '星座の導き手', 'hoshi', 4, 4, 5, {}, (g, u, r, x) => `ターン終了時: 今夜使ったアイテム1種類につき、他の味方全員に${itx(x, g)}。`, {
  onTurnEnd(g, p, s) { const n = Object.keys(p.kinds || {}).length * upItem(p, m(s)); if (n) others(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'owl', c: '#e9dca8', hat: 'witch', item: 'staff', a: '#4a5fa8' });
U('ryusei', '流星の射手', 'hoshi', 4, 6, 6, {}, (g, u, r, x) => `戦闘開始時: ${g === 1 ? '右隣' : '両隣'}の味方に「連撃」を与え、ずっと${itx(x, 6 * g)}。`, {
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s), n = upItem(C.info(s), 6 * m(s)); (m(s) > 1 ? [a[i - 1], a[i + 1]] : [a[i + 1]]).filter(Boolean).forEach(u => { C.give(u, 'twin'); C.grow(u, n, n); }); } }, { sp: 'rabbit', c: '#ffeeb8', item: 'bow', hat: 'band', a: '#4a5fa8' });
U('futago', '双子星の姉妹', 'hoshi', 4, 5, 7, { twin: 1 }, g => `毎晩${TWICE}回まで、アイテムが${g + 1}回働く（2回目が効かないアイテムは数えない）。`, {}, { sp: 'human', c: '#f6e6da', h: '#e8ecff', item: 'orb', a: '#4a5cb0' });
U('yose', '寄せ集め隊長', 'all', 4, 3, 3, {}, (g, u, r, x) => `戦闘開始時: 他の味方の種族1種類につき、自分の攻撃力と体力を${amx(x, g, 'rank', { t: 3 })}ずつ追加する。`, {
  onCombatStart(C, s) { const set = {}; C.side(s.side).forEach(u => { if (u !== s) RACES.forEach(c => { if (isC(u, c)) set[c] = 1; }); }); const n = Object.keys(set).length; const k = 3 * m(s) * n * C.nums(s).rank; C.buff(s, k, k); } }, { sp: 'fox', c: '#e8a05a', hat: 'crown', item: 'fan' });
U('oyakata', '鍛冶屋の親方', 'none', 4, 4, 5, {}, g => `名乗り: 他の味方全員の攻撃力と体力を「一番弱い味方の攻撃力と体力」${g > 1 ? `の${g}倍` : ''}ずつ追加する。`, {
  onPlay(g, p, s) { const w = weakOf(p, s); if (!w) return; const a = w.atk * m(s), h = w.hp * m(s); others(p, s).forEach(u => buff(u, a, h)); } }, { sp: 'bear', c: '#8a6a55', hat: 'band', item: 'hammer', a: '#e5484d' });
U('soken', '双剣の用心棒', 'none', 4, 5, 5, { twin: 1 }, (g, u, r, x) => `戦闘開始時: 「かばう」を持つ味方1人につき、自分の攻撃力と体力を${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
  onCombatStart(C, s) { const n = C.side(s.side).filter(u => u.guard).length; const k = 2 * m(s) * n * C.nums(s).rank; C.buff(s, k, k); } }, { sp: 'dog', c: '#e0d6c8', hat: 'kasa', item: 'sword', mark: 'scar' });

/* ランク5 */
U('seikou', '星鋼の巨兵', 'kiko', 5, 8, 10, { guard: 1 }, (g, u, r, x) => (x && u && u.uid ? `形見: ${heiOf(u, g, 'seikou').join('/')}「かばう」の歯車兵を2体出す。` : `形見: ${g > 1 ? '自分と同じ' : '自分の半分の'}攻撃力と体力で「かばう」を持つ歯車兵を2体出す。`), {
  onDeath(C, s) { const v = heiOf(s.src || s, m(s), 'seikou'); times(2, () => C.summon(s.side, s.idx, 'hei', s.golden, { atk: v[0], hp: v[1] })); } }, { sp: 'golem', c: '#7f8fb0', hat: 'helm', item: 'hammer', mark: 'star', a: '#ffd24a' });
U('gishi', '大からくり技師', 'kiko', 5, 4, 6, {}, (g, u, r, x) => `団員を雇うたび、お店の団員全員の攻撃力と体力を、ずっと${x ? gishiOf(x.rank, u, g) : amx(x, g, 'rank')}ずつ追加し、これを強化する。`, {
  onBuy(g, p, s, o) { addShop(p, gishiOf(p.rank, s, m(s))); s.up = (s.up || 0) + 1; } }, { sp: 'elder', c: '#e6c8a8', h: '#b9c6d3', hat: 'gearhat', item: 'wrench', outfit: 1, a: '#7f97ad' });
U('wakagi', '世界樹の若木', 'mori', 5, 3, 9, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 他の味方全員の攻撃力と体力を${amt(2, 3 * g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = 3 * m(s) * (2 + ringOf(p)); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW * m(s)); } }, { sp: 'tree', c: '#d9b27a', hat: 'halo' });
U('okina', '花咲かの翁', 'mori', 5, 5, 7, {}, g => `舞台にいる味方の「ターン終了時」の力が、それぞれ${g + 1}回働く。ターン終了時: 年輪を${GROW2 * g}増やす。`, {
  onTurnEnd(g, p, s) { ringUp(p, GROW2 * m(s)); } }, { sp: 'elder', c: '#ecd0b0', h: '#ffffff', hat: 'flower', item: 'staff', outfit: 1, a: '#e58fa6' });
U('kaijin', '海神の使い', 'ushio', 5, 7, 9, { ward: 1, venom: 1 }, (g, u, r, x) => `味方の「護符」が割れるたび、その味方の${wvx(x, g, { b: 1 }, 1)}`, {
  onAllyWardLost(C, s, t) { const q = C.nums(s), n = m(s); C.grow(t, n * (1 + q.waveA), n * (1 + q.wave)); } }, { sp: 'mer', c: '#cfe8f0', h: '#2f6fa8', hat: 'crown', item: 'spear', a: '#ffd24a' });
U('banto', '大店の番頭', 'ushio', 5, 7, 9, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${80 * g}/+${80 * g}。`, {
  onPlay(g, p, s) { p.wUp = (p.wUp || 0) + 80 * m(s); } }, { sp: 'seal', c: '#b0c4d4', hat: 'top', item: 'coin', a: '#ffd24a' });
U('hidori', '熾天の火鳥', 'homura', 5, 6, 4, { revive: 1, cleave: 1 }, (g, u, r, x) => `形見: ${blastT(x, g, { t: 3 })}。`, {
  onDeath(C, s) { C.blast(s, 3 * m(s) * C.nums(s).coal); } }, { sp: 'bird', c: '#ff9a3c', a: '#ffe27a', back: 'aura', hat: 'crown' });
U('kisho', '炎の鬼将', 'homura', 5, 7, 9, {}, (g, u, r, x) => `戦闘開始時: ${blastT(x, g, { t: 2 })}。味方の「全体攻撃」のダメージが${g + 1}倍になる。`, {
  onCombatStart(C, s) { C.blast(s, 2 * m(s) * C.nums(s).coal); } }, { sp: 'imp', c: '#a8322a', hat: 'crown', item: 'spear', back: 'aura' });
U('yoruou', '夜の王', 'kage', 5, 7, 9, {}, g => `形見: 先に倒れた味方を${2 * g}体、体力を半分にして呼び戻す。`, {
  onDeath(C, s) { const gr = C.grave(s.side); for (let i = 0; i < 2 * m(s) && gr.length; i++) { const d = gr.shift(); C.summon(s.side, s.idx, d.id, d.golden, { atk: d.atk, hp: Math.max(1, Math.ceil((d.src || d).hp / 2)), ward: false, revive: false, guard: d.guard, venom: d.venom, twin: d.twin, cleave: d.cleave, src: d.src, parts: d.parts, up: d.up }); } } }, { sp: 'bat', c: '#5a4a8a', hat: 'crown', back: 'cape', a: '#a8322a' });
U('karitori', '刈り取りの影', 'kage', 5, 6, 7, { venom: 1 }, (g, u, r, x) => `味方が敵を倒すたび、味方全員の${shx(x, 2 * g)}`, {
  onAllyKill(C, s) { const q = C.nums(s), n = 2 * m(s); C.side(s.side).forEach(t => { if (t.hp > 0) C.grow(t, n * q.shadeA, n * q.shade); }); } }, { sp: 'ghost', c: '#3f3a55', hat: 'hood', item: 'pick', a: '#2a2438', blush: 0 });
U('furashi', '星降らしの巫女', 'hoshi', 5, 4, 7, {}, (g, u, r, x) => `アイテムを使うたび、味方全員に${itx(x, g)}。`, {
  onSpell(g, p, s) { const n = upItem(p, m(s)); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'human', c: '#f6e0cc', h: '#f4d35e', hat: 'halo', item: 'orb', outfit: 1, a: '#f6ecd6', back: 'stars' });
U('hokuto', '北斗の剣士', 'hoshi', 5, 7, 8, { twin: 1 }, g => `名乗り: 自分の攻撃力と体力に、これまで使ったアイテムの枚数${g > 1 ? 'の2倍' : ''}を足す。舞台では、アイテムを使うたびにも足す。`, {
  onPlay(g, p, s) { const n = usedOf(p) * m(s); buff(s, n, n); }, onSpell(g, p, s) { const n = usedOf(p) * m(s); buff(s, n, n); } }, { sp: 'starkid', c: '#ffe9a0', item: 'sword', hat: 'band', a: '#3a4a8a' });
U('kensei', '白銀の剣聖', 'all', 5, 5, 5, {}, (g, u, r, x) => `味方が攻撃するたび、自分の攻撃力と体力を、ずっと${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
  onAllyAttack(C, s) { const n = 2 * m(s) * C.nums(s).rank; C.grow(s, n, n); } }, { sp: 'cat', c: '#f1f1f5', hat: 'helm', item: 'sword', a: '#3fa7d6' });
U('yakusha', '千両役者', 'all', 5, 7, 8, {}, (g, u, r, x) => `舞台に出した味方の「名乗り」が、それぞれ${g + 1}回働く。味方を舞台に出すたび、味方全員の攻撃力と体力を${amx(x, g, 'rank')}ずつ追加する。`, {
  onAllyPlayed(g, p, s, o) { const n = m(s) * p.rank; p.board.forEach(u => buff(u, n, n)); } }, { sp: 'fox', c: '#f6ecd6', c2: '#ffffff', item: 'fan', hat: 'crown', mark: 'scar' });

/* ランク6 */
U('shiro', '天守のからくり城', 'kiko', 6, 11, 13, { guard: 1 }, (g, u) => { const R = Math.min(COMP_MAX, g * rate('shiro', u)); return `機巧が合体するたび、素材にした団員の攻撃力と体力の${R / 100}倍を、味方全員に足${R >= COMP_MAX ? 'す。' : 'し、これを強化する。'}`; }, {
  onMerge(g, p, s, t, f) { const x = castleOf(s, f); p.board.forEach(u => buff(u, x.a, x.h)); upped(s); } }, { sp: 'golem', c: '#6f7f9a', hat: 'crown', item: 'shield', back: 'gear', a: '#e5484d' });
U('eikyu', '永久機関', 'kiko', 6, 6, 7, {}, (g, u) => `ターン終了時: いちばん左の味方の攻撃力と体力を今の${X(Math.min(COMP_MAX, g * rate('eikyu', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('eikyu', u)))}`, {
  onTurnEnd(g, p, s) { if (p.board[0]) swell(p.board[0], rate('eikyu', s) * m(s), 10 * m(s)); upped(s); } }, { sp: 'robot', c: '#e9d79a', hat: 'halo', item: 'orb', back: 'gear', a: '#3fa7d6' });
U('sennen', '千年の世界樹', 'mori', 6, 7, 12, {}, (g, u, r) => { const R = Math.min(COMP_MAX, g * (rate('sennen', u) + Math.floor((r || 0) * SAP))); return `「土中育成」を持つ。ターン終了時: 他の味方全員の攻撃力と体力を今の${X(R)}倍${r === undefined ? `（年輪が1たまるごとに+${g * SAP / 100}倍）` : ''}${thenUp(R)}控えにいても働く。`; }, {
  rest: 1, sky: 1, onTurnEnd(g, p, s) { others(p, s).forEach(u => swell(u, m(s) * rateOf('sennen', s, p), 4 * m(s))); upped(s); } }, { sp: 'tree', c: '#b98f5a', hat: 'crown', back: 'leaves' });
U('daiseirei', '森の大精霊', 'mori', 6, 8, 9, {}, (g, u) => `形見: 味方全員の攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('daiseirei', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('daiseirei', u)))}`, {
  onDeath(C, s) { const L = C.friends(s), n = rate('daiseirei', s) * m(s); L.forEach(t => C.swell(t, n, 0)); upped(s); } }, { sp: 'deer', c: '#e9f3d6', hat: 'halo', back: 'leaves' });
U('daio', '海の大王', 'ushio', 6, 10, 11, {}, (g, u) => `戦闘開始時: 「護符」のない味方${4 * g}人に「護符」（左から順に）。「護符」を持つ味方全員の攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('daio', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('daio', u)))}`, {
  onCombatStart(C, s) { fromLeft(C, s.side, 'ward', 4 * m(s)); C.side(s.side).forEach(u => { if (u.ward) C.swell(u, rate('daio', s) * m(s), 3 * m(s)); }); upped(s); } }, { sp: 'whale', c: '#3f7fc0', hat: 'crown', item: 'spear', back: 'bubbles' });
U('shinen', '深淵の大だこ', 'ushio', 6, 6, 9, { venom: 1 }, g => `戦闘開始時: ${g === 1 ? '「腐食」のない味方5人に「腐食」を与える（左から順に）。' : '味方全員に「腐食」を与える。'}ターン終了時: 「護符」が割れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 4 * m(s); },
  onCombatStart(C, s) { fromLeft(C, s.side, 'venom', m(s) === 1 ? 5 : 7); } }, { sp: 'octo', c: '#5a4a8a', hat: 'crown', e: 'angry' });
U('dairyu', '大噴火の竜', 'homura', 6, 8, 6, { cleave: 1 }, (g, u, r, x) => `味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { t: 2 })}ずつ追加し、今の${X(Math.min(DRAGON_MAX, g * rate('dairyu', u)))}倍${thenUp(g * rate('dairyu', u), DRAGON_MAX)}`, {
  onBurn(g, p, s) { const n = 2 * m(s) * coalOf(p); buff(s, n, n); swell(s, rate('dairyu', s) * m(s), 0); upped(s); } }, { sp: 'dragon', c: '#b0302a', hat: 'crown', back: 'aura' });
U('entei', '不滅の炎帝', 'homura', 6, 4, 5, { revive: 1 }, g => `焔族の味方が攻撃するたび、その攻撃力と同じダメージの「全体攻撃」（1戦に${g}回まで）。焔族が${BOND[0]}人以上なら「腐食」も付く。`, {
  onAllyAttack(C, s, a) { if (isC(a, 'homura') && (s.shots || 0) < m(s)) { s.shots = (s.shots || 0) + 1; C.blast(s, a.atk, (C.info(s).bh || 1) > 1); } } }, { sp: 'flame', c: '#ff5a3c', hat: 'crown', item: 'staff', a: '#ffe27a' });
U('tokoyo', '常夜の女王', 'kage', 6, 8, 10, {}, (g, u) => `戦闘開始時: 「怨恨」のない味方${3 * g}人に「怨恨」（左から順に）。すでに「怨恨」を持つ味方には「超怨恨」。味方が「怨恨」で復活するたび、その攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('tokoyo', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('tokoyo', u)))}`, {
  onCombatStart(C, s) { const L = C.side(s.side).filter(u => u.revive && !u.rise2); fromLeft(C, s.side, 'revive', 3 * m(s), s); L.forEach(u => C.rise2(u)); },
  onAllyRise(C, s, t) { C.swell(t, rate('tokoyo', s) * m(s), 3 * m(s)); upped(s); } }, { sp: 'ghost', c: '#e6dcf5', hat: 'crown', item: 'staff', a: '#6f55ad' });
U('tamakui', '魂喰らい', 'kage', 6, 7, 8, { venom: 1 }, (g, u) => `味方が倒れるたび、味方全員の攻撃力と体力を、ずっと今の${X(Math.min(COMP_MAX, g * rate('tamakui', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('tamakui', u)))}`, {
  onAllyDeath(C, s) { C.side(s.side).forEach(t => { if (t.hp > 0) C.swell(t, rate('tamakui', s) * m(s), 2 * m(s)); }); upped(s); } }, { sp: 'bat', c: '#3a2f55', hat: 'hood', e: 'glow', m: 'teeth', a: '#2a2438', blush: 0 });
U('kenja', '銀河の大賢者', 'hoshi', 6, 5, 8, {}, (g, u) => `ターン開始時: アイテムを${g}枚得る。アイテムで上がる攻撃力と体力を、今の${X(g * rate('kenja', u))}倍にし、これを強化する。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, p.rank, p))); addItemUp(p, pct(100 + (p.itemUp || 0), rate('kenja', s) * m(s))); upped(s); } }, { sp: 'elder', c: '#e9d6c0', h: '#c9c0f0', hat: 'witch', item: 'staff', outfit: 1, a: '#2f2a6b', back: 'stars' });
U('suisei', '彗星の騎士', 'hoshi', 6, 9, 8, { twin: 1, ward: 1 }, g => `ほかの味方にアイテムを使うと、これにも同じ効果が${g === 2 ? '2回' : ''}働く（「写し絵」のほか）。`, {}, { sp: 'starkid', c: '#bfe6ff', hat: 'helm', item: 'spear', a: '#ffd24a' });
U('dancho', '伝説の旅団長', 'all', 6, 8, 10, {}, (g, u) => `戦闘開始時: 両隣の味方に「連撃」を与え、攻撃力と体力をずっと今の${X(Math.min(COMP_MAX, g * rate('dancho', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('dancho', u)))}`, {
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s); [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => { C.give(u, 'twin'); C.swell(u, rate('dancho', s) * m(s), 0); }); upped(s); } }, { sp: 'bear', c: '#d9a05a', hat: 'crown', item: 'sword', back: 'cape', a: '#a8322a' });
U('maneki', '金の招き猫', 'none', 6, 6, 9, {}, (g, u) => `ターン開始時: コイン+${2 * g}枚。団員を雇うたび、味方全員の攻撃力と体力を今の${X(Math.min(COMP_MAX, g * rate('maneki', u)))}倍${thenUp(Math.min(COMP_MAX, g * rate('maneki', u)))}`, {
  onTurnStart(g, p, s) { p.gold += 2 * m(s); },
  onBuy(g, p, s) { p.board.forEach(u => swell(u, rate('maneki', s) * m(s), m(s))); upped(s); } }, { sp: 'cat', c: '#ffd24a', c2: '#fff1b8', item: 'coin', hat: 'halo', e: 'happy' });

/* どの団員の力が、どの数といっしょに大きくなるか（札の注釈と、詳しいルールに出す） */
const COALERS = ['hinoko', 'haikaburi', 'taimatsu', 'yogan', 'bakuchiku', 'gouka', 'funka', 'hidori', 'kisho', 'dairyu'], WAVERS = ['oago', 'kaijin'], SHADERS = ['watashi', 'karitori'];
const MKERS = ['zenmai', 'haihin'], ITEMERS = ['hoshikuzu', 'odorite', 'inseki', 'seiza', 'ryusei', 'furashi'], RANKERS = ['yojinbo', 'noraneko', 'deshi', 'yose', 'soken', 'gishi', 'kensei', 'yakusha'];
const BUYABLE = Object.keys(D).filter(id => !D[id].token);

/* ---------- アイテム ---------- */
/* 関所: 使った人のお店に、そのランクの団員が、対戦が終わるまで現れなくなる */
const GATE_COST = [2, 3];
const gateItem = (name, cost, rank, tiers) => ({ name: name, cost: cost, rank: rank, target: null, gate: tiers, text: `この対戦が終わるまで、自分のお店にランク${tiers.join('と')}の団員が現れなくなる。`,
  fx(g, p) { p.gate = p.gate || {}; tiers.forEach(t => { p.gate[t] = 1; }); } });
const gated = (p, t) => !!(p.gate && p.gate[t]);
const gateDone = (p, sid) => { const s = SPELLS[sid]; return !!s.gate && s.gate.every(t => gated(p, t)); };
const gateHeld = (p, sid) => !!SPELLS[sid].gate && (gateDone(p, sid) || p.spell === sid || p.hand.some(c => c.sp === sid));   // もう働いているか、持っている関所は、重ねて出さない
const SPELLS = {
  onigiri:   { name: '握り飯', cost: 1, rank: 1, target: 'ally', text: '団員1人に+2/+2。', fx(g, p, t) { buff(t, upItem(p, 2), upItem(p, 2)); } },
  toishi:    { name: '研ぎ石', cost: 1, rank: 1, target: 'ally', text: '団員1人に攻撃+3。', fx(g, p, t) { buff(t, upItem(p, 3), 0); } },
  kinotate:  { name: '木の盾', cost: 1, rank: 1, target: 'ally', text: '団員1人に体力+1と「かばう」を与える。', fx(g, p, t) { buff(t, 0, upItem(p, 1)); if (holds(t)) t.guard = true; } },
  hesokuri:  { name: 'へそくり', cost: 1, rank: 1, target: null, text: '次の夜、コインを2枚多くもらえる。', fx(g, p) { p.nextGold += 2; } },
  omamori:   { name: 'お守り札', cost: 3, rank: 2, target: 'ally', text: '団員1人に「護符」を与える。', ok: holds, fx(g, p, t) { t.ward = true; } },
  kubiwa:    { name: '番犬の首輪', cost: 1, rank: 2, target: 'ally', text: '団員1人に体力+3と「かばう」を与える。', fx(g, p, t) { buff(t, 0, upItem(p, 3)); if (holds(t)) t.guard = true; } },
  yobisuzu:  { name: '呼び込みの鈴', cost: 2, rank: 2, target: null, text: 'お店の団員を入れ替える。舞台でいちばん多い種族だけが並ぶ。', fx(g, p) {
    const c = mainClan(p), L = BUYABLE.filter(id => D[id].clan !== c && c); rollShop(g, p, false, true, L); } },
  nefuda:    { name: '値札はがし', cost: 2, rank: 2, target: null, text: '今夜、次に雇う団員1人が無料になる。', fx(g, p) { p.freeBuy++; } },
  ozara:     { name: '宴の大皿', cost: 2, rank: 2, target: null, text: '味方全員に+1/+1。', fx(g, p) { p.board.forEach(u => buff(u, upItem(p, 1), upItem(p, 1))); } },
  hoshisuna: { name: '星の砂', cost: 2, rank: 3, target: 'ally', text: '団員1人に+4/+4。', fx(g, p, t) { buff(t, upItem(p, 4), upItem(p, 4)); } },
  shippo:    { name: '変化の七宝', cost: 4, rank: 3, target: null, text: 'ランダムな7つのアイテムから1つを選ぶと、そのアイテムに変化する（お店のランクまで）。', fx(g, p) { offerItems(g, p); } },
  hane:      { name: '火鳥の羽', cost: 3, rank: 4, target: 'ally', text: '団員1人に「怨恨」を与える。', ok: holds, fx(g, p, t) { t.revive = true; } },
  utsushie:  { name: '写し絵', cost: 5, rank: 4, target: 'ally', text: '選んだ団員と同じ団員を1人、控えに加える（「極」は選べない）。',
    ok(t) { return !t.golden && (!D[t.id].token || t.id === 'sumi'); },
    fx(g, p, t) { if (g.pool[t.id] > 0) g.pool[t.id]--; take(g, p, fresh(g, p, t.id)); checkTriple(g, p); } },
  ryuhige:   { name: '龍のひげ', cost: 3, rank: 4, target: 'ally', text: '団員1人に+10/+10。', fx(g, p, t) { buff(t, upItem(p, 10), upItem(p, 10)); } },
  waraji:    { name: '疾風の草鞋', cost: 3, rank: 5, target: 'ally', text: '団員1人に「連撃」を与える。', ok: holds, fx(g, p, t) { t.twin = true; } },
  dokubin:   { name: '腐食の小瓶', cost: 4, rank: 5, target: 'ally', text: '団員1人に「腐食」を与える。', ok: holds, fx(g, p, t) { t.venom = true; } },
  senryo:    { name: '千両箱', cost: 3, rank: 5, target: null, text: '味方全員に+2/+2。', fx(g, p) { p.board.forEach(u => buff(u, upItem(p, 2), upItem(p, 2))); } },
  shokyu:    gateItem('初級関所', GATE_COST[0], 2, [1]),
  chukyu:    gateItem('中級関所', GATE_COST[1], 4, [2, 3])
};
const SPELL_IDS = Object.keys(SPELLS);

/* ---------- 禁止カード ---------- */
/* 禁止カードの重さ。対戦で測って、どの1枚が入っても、いちばん難しい難易度で優勝できる数にした */
const BAN_RANK = 5, BAN_BUY = 2, BAN_PAY = { item: 2, clan: 2, buy: 2, reroll: 1 };
const banMore = k => `代わりに、毎晩のコインが${BAN_PAY[k]}枚多い。`;
const BANS = {
  captain: { name: '団長の力', text: '団長の力が働かない。代わりに、体力50で始める。' },
  item:    { name: 'アイテム', text: 'アイテムが並ばず、もらうこともできない。' + banMore('item') },
  reroll:  { name: '入れ替え', text: `お店を入れ替えられない。代わりに、団員が1人多く並び、毎晩のコインが${BAN_PAY.reroll}枚多い。` },
  kiwami:  { name: '極', text: '同じ団員が3人そろっても「極」にならない。' },
  rank:    { name: '高いランク', text: `お店のランクは${BAN_RANK}までしか上がらない。` },
  seat:    { name: '大所帯', text: '舞台に置けるのは6人まで。' },
  first:   { name: '一番乗り', text: '戦いが始まると、いちばん左の団員がすぐ倒れる（「形見」「怨恨」は働く）。' },
  clan:    { name: '推しの種族', text: '舞台でいちばん多い種族が、お店に並ばない。' + banMore('clan') },
  same:    { name: '結束', text: '同じ種族がそろっても、種族の力が強くならない。' },
  buy:     { name: 'まとめ買い', text: `1夜に雇える団員は${BAN_BUY}人まで。` + banMore('buy') },
  onplay:  { name: '名乗り', text: '「名乗り」が働かない。' },
  hand:    { name: 'ため込み', text: '控えに持てるのは3枚まで。' }
};
const ban = (p, k) => !!(p.ban && p.ban[k]);
const banPay = p => Object.keys(BAN_PAY).reduce((n, k) => n + (ban(p, k) ? BAN_PAY[k] : 0), 0);   // 禁止カードの代わりに、毎晩多くもらえるコイン
const buyFull = p => ban(p, 'buy') && (p.bought || 0) >= BAN_BUY;   // もう今夜は雇えない
/* ---------- 物語 ---------- */
const BOSSES = {   // 物語だけに出る相手。団長には選べない
  daiseirei: { name: '森の大精霊', clan: 'mori', text: 'ターン終了時、自分の団員全員の体力を「お店のランク」だけ上げる。' },
  eikyu:     { name: '永久機関', clan: 'kiko', text: '戦闘開始時、自分のいちばん右の団員に「かばう」と「護符」を与える。' },
  daio:      { name: '海の大王', clan: 'ushio', text: '戦闘開始時、相手のいちばん左の団員の攻撃力を半分にする。' },
  entei:     { name: '不滅の炎帝', clan: 'homura', text: '戦闘開始時、相手全員に「お店のランク×2」ダメージ。' },
  kenja:     { name: '銀河の大賢者', clan: 'hoshi', text: '戦闘開始時、自分のいちばん左の団員に「連撃」を与える。' },
  tamakui:   { name: '魂喰らい', clan: 'kage', text: '戦闘開始時、相手のいちばん体力の低い団員1人を倒す（「形見」「怨恨」は働く）。' },
  tokoyo:    { name: '常夜の女王', clan: 'kage', text: '戦闘開始時、相手全員の体力を25%減らす。' }
};
const capOf = id => CAPTAINS[id] || BOSSES[id];
const LANDS = {   // 土地のきまり。全員にかかる（仲間の加勢だけは、あなただけ）
  ring:   { name: '森の恵み', text: '全員、ターン終了時に「年輪」が1増える。' },
  parts:  { name: '部品の配達', text: '全員、毎晩アイテムを1枚もらう。' },
  tide:   { name: '満ち潮', text: '全員、毎晩の入れ替えが2回無料。' },
  spark:  { name: '火山の灰', text: '全員、毎晩「炭」を1つもらう。焔族にくべるか、売ってコインにできる。' },
  meteor: { name: '流れ星の夜', text: '戦闘開始時、全員のいちばん右の団員に「連撃」が付く（もう持っていれば、その左）。' },
  shade:  { name: '影踏み', text: '戦いが始まると、全員のいちばん左の団員がすぐ倒れる（「形見」「怨恨」は働く）。' },
  allies: { name: '仲間の加勢', text: 'あなただけ、2夜ごとに、仲間が団員を1人連れてくる。舞台でいちばん多い種族から選ばれる。' }
};
const GIFTS = {   // お土産。章をこえて1つだけ持っていける
  ha:     { name: '世界樹の葉', text: 'ターン終了時、自分の団員全員の攻撃力と体力が1上がる。' },
  kagi:   { name: 'ぜんまいの鍵', text: '第1夜に、ランク2の団員を1人もらう。' },
  kobin:  { name: '潮の小びん', text: '毎晩、最初の入れ替えが2回無料。' },
  tane:   { name: '炎のかけら', text: '第4夜と第8夜に、コインを4枚多くもらう。' },
  hoshi:  { name: '星くずの袋', text: '2夜ごとに、アイテムを1枚もらう。' },
  suzu:   { name: '影の鈴', text: '1度だけ、体力が0になっても10で持ちこたえる。' },
  asahi:  { name: '朝の光', text: '毎晩、コインを1枚多くもらう。' }
};
const TALES = [   // hp: 全員の体力。boss: ボスの体力。foe: 第3夜から、相手のコインの増減（each夜ごと）
  { land: 'ring',   clans: ['mori', 'kiko', 'ushio'],    foes: ['gon', 'asa'],       boss: 'daiseirei', gift: 'ha',    hp: 30, bossHp: 30, foe: -4, each: 1 },
  { land: 'parts',  clans: ['kiko', 'ushio', 'hoshi'],   foes: ['hagane', 'dai'],    boss: 'eikyu',     gift: 'kagi',  hp: 30, bossHp: 26, foe: -4, each: 1 },
  { land: 'tide',   clans: ['ushio', 'homura', 'mori'],  foes: ['zeni', 'raiden'],   boss: 'daio',      gift: 'kobin', hp: 30, bossHp: 30, foe: -2, each: 1 },
  { land: 'spark',  clans: ['homura', 'kiko', 'kage'],   foes: ['kagari', 'mari'],   boss: 'entei',     gift: 'tane',  hp: 30, bossHp: 32, foe: -3, each: 2 },
  { land: 'meteor', clans: ['hoshi', 'kage', 'mori'],    foes: ['roku', 'tsumugi'],  boss: 'kenja',     gift: 'hoshi', hp: 30, bossHp: 30, foe: -2, each: 2 },
  { land: 'shade',  clans: ['kage', 'homura', 'hoshi'],  foes: ['kiri', 'yami'],     boss: 'tamakui',   gift: 'suzu',  hp: 30, bossHp: 42, foe: 0, each: 2 },
  { land: 'allies', clans: RACES,                         foes: ['hina', 'tome'],     boss: 'tokoyo',    gift: 'asahi', hp: 30, bossHp: 52, foe: 2, each: 1 }
];
const CHEER_MAX = 2;   // 応援: 負けるたびに、次の挑戦で毎晩のコインが1枚多くなる
function taleSetup(g, o) {
  const t = TALES[o.ch]; g.tale = { ch: o.ch, gift: o.gift || null, cheer: Math.min(CHEER_MAX, o.cheer || 0) };
  BUYABLE.forEach(id => { const c = D[id].clan; if (c !== 'none' && c !== 'all' && !t.clans.includes(c)) g.pool[id] = 0; });
  g.players.forEach((p, i) => {
    p.land = t.land; p.hp = i === 3 ? t.bossHp : p.cap === 'gon' ? GON_HP : t.hp; p.lean = pick(g, t.clans);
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
const BAN_SHOP = ['item', 'reroll', 'rank', 'clan', 'buy'];   // お店の買い方をしばる札。重なると勝てなくなるので、合わせて1枚まで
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
/* 1回のダメージ。腐食は今の体力の半分を足す（機巧には9割）。「かばう」は、敵に攻撃されたとき（foe）だけ、ダメージが半分。腐食で増えた分も半分になる */
const melts = (t, src, hit) => !!(src && src.venom && hit && isC(t, 'kiko'));   // 腐食は、機巧によく効く。護符なら防げる
function dmgOf(t, amt, src, hit, acid, foe) {
  const bite = src && (acid || (src.venom && hit)) && t.hp > 0 ? Math.ceil(t.hp * (melts(t, src, hit) ? .9 : .5)) : 0;
  const half = !!(t.guard && foe);
  return { amt: half ? Math.ceil((amt + bite) / 2) : amt + bite, bite: bite, half: half };
}
/* a が t を攻撃したらどうなるか（力で変わる分は入れない） */
const fromLeft = (C, side, k, n, self) => C.side(side).filter(u => u !== self && !u[k] && holds(u) && u.hp > 0).slice(0, n).forEach(u => C.give(u, k));   // 左から順に、まだ持っていない n人へ
function forecast(a, t, first) {
  const blk = x => x.ward, g = blk(t, a) ? 0 : dmgOf(t, a.atk, a, true, false, true).amt, k = first || t.atk <= 0 || blk(a, t) ? 0 : dmgOf(a, t.atk, t, true).amt;
  return { give: g, take: k, half: !!t.guard, ward: blk(t, a), kill: g >= t.hp, lose: k >= a.hp, left: Math.max(0, t.hp - g) };
}
/* だれを攻撃するか: 倒せるか・倒されるか・相手の怖さで点を付ける */
const AIM = { kill: 1.31, rise: 0.238, hurt: -0.083, ward: 0.091, waste: 0.106, lose: 1.884, tail: -0.497, live: -0.179 };
const dread = u => u.atk * (1 + (u.twin ? .8 : 0) + (u.cleave ? .6 : 0)) * (u.venom ? 1.3 : 1) + u.hp * .6;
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
  const info = [Object.assign({}, opts.A), Object.assign({}, opts.B)];   // その旅団の、お店の機巧の強化（mk）・くべた数（burnt）・今夜使ったアイテムの数（used）
  const sides = [{ units: [], grave: [], next: 0 }, { units: [], grave: [], next: 0 }];
  [boardA, boardB].forEach((b, si) => {
    b.forEach(u => {
      const c = { uid: 'c' + (n++), id: u.id, atk: u.atk, hp: u.hp, golden: !!u.golden, side: si, src: u, dead: false, killer: null, had: !!u.ward };
      KW.forEach(k => { c[k] = !!u[k]; }); if (u.parts) c.parts = u.parts; if (u.up) c.up = u.up;
      sides[si].units.push(c);
    });
  });
  const view = u => { const v = { uid: u.uid, id: u.id, atk: u.atk, hp: u.hp, golden: u.golden }; KW.forEach(k => { v[k] = u[k]; }); if (u.rise2) v.rise2 = true; if (u.parts) v.parts = u.parts; if (u.up) v.up = u.up; return v; };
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
    deal: (t, amt, s) => { const o = strike; strike = false; deal(t, amt, s); strike = o; },
    blast(s, n, acid) {   // 焔族: 敵全員に同時にダメージ
      const L = C.foes(s), k = repeat(sides[s.side].units.filter(live), 'kisho'), o = strike; if (!L.length || n <= 0) return;
      ev({ t: 'blast', uid: s.uid, acid: !!acid }); strike = false; scorch = true; L.forEach(t => { t.revive = t.rise2 = false; deal(t, n * k, s, acid); if (t.hp <= 0) t.burned = true; }); scorch = false; strike = o;
    },
    info: u => info[u.side],
    nums: u => { const i = info[u.side]; return { coal: coalOf(i), wave: WAVE + (i.wu || 0), waveA: WAVE + (i.wu || 0) + (i.wa || 0), shade: SHADE + (i.ku || 0), shadeA: SHADE + (i.ku || 0) + (i.ka || 0), rank: i.rank || 1 }; },
    wave(u, a, h = a) { const i = info[u.side]; i.wu = (i.wu || 0) + h; i.wa = (i.wa || 0) + a - h; riseW[u.side] += h; riseWA[u.side] += a - h; if (log) buffs.push({ uid: u.uid, say: h ? `潮の力 +${h}` : `潮の力 攻撃+${a}` }); },   // 潮の力で増える量を、ずっと大きくする
    shade(u, a, h = a) { const i = info[u.side]; i.ku = (i.ku || 0) + h; i.ka = (i.ka || 0) + a - h; rise[u.side] += h; riseA[u.side] += a - h; if (log) buffs.push({ uid: u.uid, say: h ? `影の力 +${h}` : `影の力 攻撃+${a}` }); },   // 影の力で増える量が、ずっと大きくなる
    fell(u) { u.hp = 0; },
    loot(u, top) { if ((u.loot || 0) < (top || 2) * m(u)) { u.loot = (u.loot || 0) + 1; loot[u.side]++; } },
    buff(u, a, h) { if (!a && !h) return; u.atk += a; u.hp += h; if (log) buffs.push({ uid: u.uid, a: a, h: h, by: actBy() }); },
    grow(u, a, h) { u.atk += a; u.hp += h; if (u.src) { u.src.atk += a; u.src.hp += h; } if (log) buffs.push({ uid: u.uid, a: a, h: h, keep: !!u.src, by: actBy() }); },   // 戦いが終わっても残る
    swell(u, r, lo) { const b = u.src || u; r = room(b, r); C.grow(u, pct(b.atk, r, lo), pct(b.hp, r, lo)); },   // 複利で、ずっと増える
    rise2(u) { u.rise2 = true; if (log) buffs.push({ uid: u.uid, kw: 'rise2', by: actBy() }); },   // 超怨恨: 怨恨の復活が、もう1回増える
    give(u, k) { if (!u[k] && holds(u)) { u[k] = true; if (k === 'ward') u.had = true; if (log) buffs.push({ uid: u.uid, kw: k, by: actBy() }); } },
    summon(si, idx, id, golden, over) {
      const s = sides[si];
      if (s.units.length >= MAX_BOARD) return null;
      const d = D[id], mult = golden ? 2 : 1;
      const u = { uid: 'c' + (n++), id: id, atk: d.atk * mult, hp: d.hp * mult, golden: !!golden, side: si, src: null, dead: false, killer: null };
      KW.forEach(k => { u[k] = !!d.kw[k]; });
      if (d.clan === 'kiko' && !over) { u.atk += info[si].mkA || 0; u.hp += info[si].mkH || 0; }   // 戦いで出てくる機巧にも、店の機巧の強化が半分付く
      Object.assign(u, over || {}); u.had = u.ward;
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
      t.ward = false;
      hits.push({ uid: t.uid, ward: true, src: src ? src.uid : null });
      if (isC(t, 'ushio') && !scorch) { const q = C.nums(t), k = m(t) * (info[t.side].bu || 1); noAct(() => C.grow(t, k * q.waveA, k * q.wave)); }   // 潮族の力
      if (depth < 40 && !scorch) {
        depth++;
        sides[t.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyWardLost', C, a, t); });
        depth--;
      }
      return;
    }
    const q = dmgOf(t, amt, src, strike, acid, (strike && !back) || scorch), bite = q.bite;
    amt = q.amt; t.hp -= amt;
    hits.push({ uid: t.uid, amt: amt, src: src ? src.uid : null, bite: bite, half: q.half });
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
        if (isC(d, 'kage') && !dd.token && !d.burned) { const q = C.nums(d), k = m(d) * (info[d.side].bk || 1); noAct(() => C.grow(d, k * q.shadeA, k * q.shade)); }   // 影の力
        if (d.killer && live(d.killer)) { const k = d.killer; fire(k, 'onKill', C, k, d); sides[k.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyKill', C, a, k); }); }
        if (has(d, 'onDeath')) times(repeat(sides[d.side].units.filter(live), 'komori'), () => fire(d, 'onDeath', C, d));
        if (!d.burned) sides[d.side].units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyDeath', C, a, d); });
        if (d.revive) {   // 怨恨: 護符を持っていた団員は、護符も貼り直す
          const r = C.summon(d.side, d.idx, d.id, d.golden, { atk: d.atk, hp: 1, ward: d.had, revive: !!d.rise2, guard: d.guard, venom: d.venom, twin: d.twin, cleave: d.cleave, src: d.src, parts: d.parts, up: d.up });   // 超怨恨なら、もう1回残る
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
  [0, 1].forEach(si => { const u = info[si].land === 'meteor' && sides[si].units.slice().reverse().find(x => !x.twin && holds(x)); if (u) { ev({ t: 'say', side: si, land: 'meteor', pops: [] }); C.give(u, 'twin'); settle(); } });
  // 団長の戦闘開始効果
  [[opts.capA, opts.rankA], [opts.capB, opts.rankB]].forEach((x, si) => {
    const cap = x[0], rank = x[1] || 1, us = sides[si].units;
    if (!us.length) return;
    if (cap === 'raiden') fromLeft(C, si, 'ward', 1);
    if (cap === 'dai') us.slice().forEach(u => C.buff(u, 0, rank * 3));
    if (cap === 'kagari') sides[1 - si].units.filter(live).forEach(t => deal(t, rank + 1, null));
    if (hits.length || buffs.length) { ev({ t: 'cap', side: si }); settle(); }
    if (BOSSES[cap]) {   // 物語のボスの力
      const them = sides[1 - si].units.filter(live), show = (pops, f) => { ev({ t: 'say', side: si, boss: cap, pops: pops }); f(); settle(); ev({ t: 'sync', boards: log ? snap() : null }); }, last = us.filter(holds).pop();
      if (cap === 'eikyu' && last) show([], () => { C.give(last, 'guard'); C.give(last, 'ward'); });
      if (cap === 'kenja') { const u = us.find(x => !x.twin && holds(x)); if (u) show([], () => C.give(u, 'twin')); }
      if (cap === 'entei' && them.length) show([], () => them.forEach(t => deal(t, rank * 2, null)));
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
    const swings = att.twin ? 2 : 1;
    for (let k = 0; k < swings; k++) {
      if (att.dead || !sides[1 - turn].units.length) break;
      s.units.slice().forEach(a => { if (live(a)) fire(a, 'onAllyAttack', C, a, att); });
      if (hits.length || buffs.length) settle();
      const foes = sides[1 - turn].units;
      if (att.dead || att.hp <= 0 || !foes.length) break;
      const guards = foes.filter(u => u.guard);
      const can = guards.length ? guards : foes; let tgt = null;
      if (!auto && turn === 0 && can.length > 1) {
        const x = P[pi++];
        if (x === undefined) { need = { from: att.uid, first: swings === 2 && k === 0, twin: swings === 2, cleave: att.cleave, guard: guards.length > 0, can: can.map(u => Object.assign({ uid: u.uid }, forecast(att, u, swings === 2 && k === 0))) }; break; }
        if (x === 'auto') auto = true; else tgt = can.find(u => u.uid === x) || null;
      }
      if (!tgt && can.length > 1 && opts.aim && opts.aim[turn]) tgt = takeAim(att, can, swings === 2 && k === 0, opts.aim[turn]);
      if (!tgt) tgt = C.rnd(can);
      att.safe = swings === 2 && k === 0;
      ev({ t: 'attack', from: att.uid, to: tgt.uid, safe: att.safe, boards: log ? snap() : null });
      const ti = foes.indexOf(tgt);
      const nb = att.cleave ? [foes[ti - 1], foes[ti + 1]].filter(Boolean) : [];
      const aAtk = att.atk, tAtk = tgt.atk;
      strike = true; deal(tgt, aAtk, att);
      nb.forEach(x => deal(x, aAtk, att));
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
  KW.forEach(k => { u[k] = !!d.kw[k]; });
  return u;
}
/* お店・ごほうび・力で新しく手に入る団員。機巧には、お店の機巧の強化が付いている */
function fresh(g, p, id) { const u = makeUnit(g, id); if (isC(u, 'kiko') && (p.mkA || p.mkH)) buff(u, p.mkA || 0, p.mkH || 0); return u; }
function clearKw(g) { g.players.forEach(p => [p.board, p.hand, p.shop, p.shown, p.wait].forEach(L => (L || []).forEach(u => { if (isUnit(u) && noKw(u)) KW.forEach(k => { u[k] = false; }); }))); return g; }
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
const dropWait = (g, p) => { while (p.wait) refuse(g, p, 0); };
function giveSpell(g, p, sid) { if (!sid || ban(p, 'item')) return; take(g, p, { uid: 's' + (g.uidc++), sp: sid }); }
/* お店のランクに近いアイテムほど出やすい */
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

function shopSize(p) { return SHOP_SIZE[p.rank] + (pw(p) === 'roku' ? 1 : 0) + (ban(p, 'reroll') ? 1 : 0); }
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

const GON_HP = 70;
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
      hp: cap === 'gon' ? GON_HP : START_HP, maxHp: cap === 'gon' ? GON_HP : START_HP, rank: 1, gold: 0, upCost: 0,
      board: [], hand: [], shop: [], spell: null, frozen: false, freeRerolls: 0, freeBuy: 0, nextGold: 0, spellsCast: 0, skillUsed: false, fed: false,
      discover: null, alive: true, place: 0, lastOpp: -1, nextOpp: -1, streak: 0, shown: [], shownTurn: 0,
      style: Math.floor(rand(g) * 3) - 1, fav: null, lean: pick(g, RACES), zeal: 3 + Math.floor(rand(g) * 4)
    });
  }
  if (opts.bans) {   // 禁止カードは、人間の団長だけに付く
    g.players.slice(0, seats ? seats.length : 1).forEach(p => { p.ban = {}; opts.bans.forEach(k => { p.ban[k] = 1; }); if (ban(p, 'captain')) p.hp = p.maxHp = 50; });
  }
  if (seats) g.seats = seats.length;
  g.level = opts.level || null; if (opts.tale) taleSetup(g, opts.tale);
  if (g.level && !opts.tale && LEVELS[g.level].wise) { const R = shuffle(g, RACES.slice()); g.players.slice(seats ? seats.length : 1).forEach((p, i) => { p.plan = R[i % R.length]; }); }
  g.players.forEach(p => { p.upCost = baseUpCost(p) + 1; });  // 1ターン目の開始時に1下がる
  return g;
}

/* ---------- 学んだ相手 ----------
   たくさんの対戦から「この場面は、どれだけ勝ちに近いか」を学んだ数（BRAIN）で、手を選ぶ。打てる手を1つずつ写しの上で試し、いちばん勝ちに近づく手を打つ。
   見るのは、人間の団長も見られるものだけ（お店・自分の旅団・前の夜に見せた旅団・みんなの体力）。くじの結果は、別のくじで見積もる。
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
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.0511185e-05],"A":[1536,4.5914182e-05],"b":[96,8.477737e-06],"P":[6144,3.2307505e-05],"S":[4608,5.4160894e-05],"sb":[64,5.752434e-06],"h":[2048,3.5690786e-05],"hb":[32,7.566759e-06],"o":[32,5.880001e-06],"ob":[1,5.304117e-06],"C0":[1280,4.2700278e-05],"C1":[384,2.6465346e-05],"C2":[832,1.0886258e-05],"C3":[1088,2.2041078e-05],"C4":[1280,1.2112186e-05],"C5":[448,2.4578997e-05],"C6":[512,2.015717e-05]}, d: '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' };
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
/* お店に残っている数の見積もり。自分の札と、前の夜に見た旅団から数える（本当の残りは見ない） */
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
  const look = (a, end) => {   // end: 0 夜の途中、1 ここで終える、2 お店を取り置いて終える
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
    if (!ban(p, 'reroll') && (p.freeRerolls > 0 || p.gold >= COST_REROLL)) { let v = 0; for (let i = 0; i < roll; i++) v += look(['roll'], 0) / roll; if (v > bv) { bv = v; best = ['roll']; } }
    for (let i = 0; i < now.length; i += 2) old.set(now[i], now[i + 1] - bv);
    const e1 = look(null, 1), e2 = p.shop.length ? look(null, 2) : -1e9;
    if (!best || Math.max(e1, e2) >= bv) { p.frozen = e2 > e1; break; }
    if (brDo(g, p, best)) break; yield;
  }
  wiseArrange(g, p);
}
/* 難易度: 相手の賢さだけを決める */
const CARDS = [0, 1, 2, 3];   // えらべる禁止カードの枚数。難易度とは別にえらぶ
const LEVELS = {   // wise: かしこい相手。mind: 対戦から学んだ頭を使う（slip: 読みちがい、roll: 引き直しを試す回数、swap: 入れ替えを試す人数、love: 受け持ちの種族を集める気持ち、pace: 夜が進むほど、たくさん集める）。foe: 第3夜から、相手がもらうコインの増減。each: 何夜ごとか
  easy:    { name: 'イージー', wise: 0, foe: -1, each: 1, say: 'はじめての方でも<br>楽しめる難易度です。', foeIs: 'はじめての方でも楽しめる', rec: '最初はここから' },
  normal:  { name: 'ノーマル', wise: 1, foe: -1, each: 1, say: '相手は、倒せる団員を<br>えらんで攻撃します。', foeIs: '相手が、倒せる団員や攻撃力の高い団員をえらんで攻撃する。団員の集め方もうまくなる' },
  hard:    { name: 'ハード', wise: 1, mind: { slip: .025, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、勝ちやすい<br>手を考えます。', foeIs: '相手が、たくさんの対戦で学んだ、勝ちやすい手をえらぶ。ときどき、まちがえる' },
  super:   { name: 'スーパーハード', wise: 1, mind: { slip: .016, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: 'ハードより、相手の<br>まちがいが減ります。', foeIs: '「ハード」と同じ考え方で、めったにまちがえない' },
  inferno: { name: 'インフェルノ', wise: 1, mind: { slip: 0, roll: 2, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、いちばん良い<br>手をえらびます。', foeIs: '「ハード」と同じ考え方で、まちがえない' }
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

const PEDDLER = { nights: [6, 9], goods: ['shokyu', 'chukyu', 'shippo'] };
function startTurn(g) {
  g.turn++;
  if (g.players.some(p => p.wise) || (g.level && !g.tale && LEVELS[g.level].wise)) g.seen = g.players.map(p => ({ L: p.shown, i: infoOf(p) }));
  alivePlayers(g).forEach(p => {
    p.gold = Math.min(10, 2 + g.turn) + (pw(p) === 'zeni' && g.turn >= 2 ? 1 : 0) + (p.pay || 0) + (p.banGot = banPay(p)) + foeGold(g, p) + (g.tale ? taleGold(g, p) : 0) + p.nextGold;
    p.board.concat(p.hand).forEach(u => { if (u.comp) u.comp = 0; if (u.upN) { u.upN = 0; u.up = (u.up || 0) + 1; } }); p.nextGold = 0; p.spellsCast = 0; p.twice = 0; p.lastTriple = null; p.kinds = {}; p.ended = false; p.skillUsed = false; p.fed = false; p.freeBuy = 0; p.night = g.turn;
    p.bought = 0; if (p.rank < rankMax(p)) p.upCost = Math.max(0, p.upCost - 1);
    rollShop(g, p, p.frozen);
    p.frozen = false;
    p.freeRerolls = (pw(p) === 'mina' ? 3 : 0) + (p.land === 'tide' ? 2 : 0) + (p.gift === 'kobin' ? 2 : 0);
    const m0 = p.board.filter(u => u.ward).map(u => u.uid), m1 = p.wUp || 0;
    p.board.slice().forEach(u => { fire(u, 'onTurnStart', g, p, u); });
    if (p.isHuman) p.morn = { w: (p.wUp || 0) - m1, u: p.board.filter(u => u.ward && !m0.includes(u.uid)).map(u => u.uid) };
    if (g.tale) taleNight(g, p);
    settleHand(g, p);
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
      KW.forEach(k => { if (u[k] && holds(gold)) gold[k] = true; });
      if (u.parts) gold.parts = (gold.parts || []).concat(u.parts); if ((u.up || 0) > (gold.up || 0)) gold.up = u.up; if (u.upN) gold.upN = 1;
      let i = p.board.indexOf(u); if (i >= 0) p.board.splice(i, 1);
      i = p.hand.indexOf(u); if (i >= 0) p.hand.splice(i, 1);
    });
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
  if (buyFull(p)) return `「まとめ買い 禁止」のため、1夜に雇えるのは${BAN_BUY}人までです`;
  if (onStage && !onto && !canPlay(p, u)) onStage = false;
  if (p.gold < cost) return 'コインが足りません';
  if (p.hand.length >= handMax(p)) {
    const same = x => isUnit(x) && x.id === u.id && !x.golden, merge = !ban(p, 'kiwami') && p.hand.some(same) && p.hand.concat(p.board).filter(same).length >= 2;   // 3人そろえば1枚にまとまる
    if (!merge && !(onStage && (p.board.length < boardMax(p) || onto))) return HAND_FULL + (p.board.length < boardMax(p) ? '舞台に直接置けば雇えます。' : '控えの札を使うか、売ってください。');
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
  if (p.hand.length >= handMax(p)) return HAND_FULL + (s.target ? '団員に直接重ねれば、買ってすぐ使えます。' : '舞台に直接置けば、買ってすぐ使えます。');
  p.gold -= s.cost;
  giveSpell(g, p, p.spell);
  p.spell = null;
  return null;
}

function aimSpell(p, sid, targetUid) {   // 使う相手を調べる。{ t } か { err } を返す
  const s = SPELLS[sid];
  if (gateDone(p, sid)) return { err: 'この関所は、もう働いています' };
  if (s.target !== 'ally') return { t: null };
  const t = p.board.find(u => u.uid === targetUid);
  if (!t) return { err: '舞台の団員に重ねると使えます' };
  return s.ok && !s.ok(t) ? { err: s.ok === holds ? `${D[t.id].name}は「全種族」なので、${(s.text.match(/「[^」]+」/) || ['技能'])[0]}を持てません` : 'その団員には使えません' } : { t: t };
}
/* 2回目も効くアイテム。「護符」などを付けるだけのもの、お店を替える鈴、変化の七宝は入れない */
const STACK = ['onigiri', 'toishi', 'kinotate', 'hesokuri', 'kubiwa', 'nefuda', 'ozara', 'hoshisuna', 'utsushie', 'ryuhige', 'senryo'];
const twiceOf = (p, sid) => ((p.twice || 0) >= TWICE || (sid && !STACK.includes(sid)) ? 1 : repeat(p.board, 'futago'));   // 双子星の姉妹で、今何回働くか
function runSpell(g, p, sid, t) {
  const n = twiceOf(p, sid); if (n > 1) p.twice = (p.twice || 0) + 1;
  const w = t ? (isC(t, 'kiko') ? t : null) : p.board.find(u => isC(u, 'kiko')), a0 = w ? w.atk : 0, h0 = w ? w.hp : 0;
  const a1 = t ? t.atk : 0, h1 = t ? t.hp : 0; times(n, () => SPELLS[sid].fx(g, p, t));
  if (w && (w.atk > a0 || w.hp > h0)) { const k = bondK(p); addMk(p, Math.ceil((w.atk - a0) * k), Math.ceil((w.hp - h0) * k)); }   // 機巧の力
  if (t && sid !== 'utsushie') p.board.slice().forEach(b => { if (b.id === 'suisei' && b !== t) times(n * m(b), () => SPELLS[sid].fx(g, p, b)); });
  p.spellsCast++; p.spellsAll = (p.spellsAll || 0) + 1; (p.kinds = p.kinds || {})[sid] = 1;
  if (t) fire(t, 'onFed', g, p, t, Math.max(0, t.atk - a1), Math.max(0, t.hp - h1));   // 大食い力士: このアイテムで増えた分
  p.board.slice().forEach(b => fire(b, 'onSpell', g, p, b));
}
/* お店のアイテムを、控えに入れずにそのまま使う */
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
  const d = D[u.id];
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
/* 合体: 機巧を、舞台の機巧に重ねて1体にする。攻撃力・体力・技能・力を全部足す */
const canJoin = (u, t) => isUnit(u) && isUnit(t) && u !== t && isC(u, 'kiko') && isC(t, 'kiko');
function join(g, p, u, t) {
  t.atk += u.atk; t.hp += u.hp; KW.forEach(k => { if (u[k] && holds(t)) t[k] = true; }); if ((u.up || 0) > (t.up || 0)) t.up = u.up; if (u.upN) t.upN = 1;
  p.board.slice().forEach(b => fire(b, 'onMerge', g, p, b, t, u));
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
  if (p.peddler && SPELLS[id] && gateHeld(p, id)) return gateDone(p, id) ? 'この関所は、もう働いています' : 'この関所は、もう持っています';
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
  if (ban(p, 'reroll')) return '「入れ替え 禁止」のため、入れ替えられません';
  if (p.freeRerolls > 0) p.freeRerolls--;
  else if (p.gold >= COST_REROLL) p.gold -= COST_REROLL;
  else return 'コインが足りません';
  p.frozen = false;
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

function move(g, p, from, to) {
  if (from < 0 || from >= p.board.length) return '動かせません';
  const u = p.board.splice(from, 1)[0];
  p.board.splice(Math.max(0, Math.min(to, p.board.length)), 0, u);
  return null;
}

const HAGANE = 50;   // 鍛冶師ハガネが増やすアイテム強化（お店のランクの何倍%か）
function useSkill(g, p, targetUid) {
  const sk = capOf(p.cap).skill;
  if (ban(p, 'captain')) return '「団長の力 禁止」のため、使えません';
  if (!sk) return 'この団長の力は自動で働きます';
  if (p.skillUsed) return '団長の力は1ターンに1回です';
  if (p.gold < sk.cost) return 'コインが足りません';
  let t = null;
  if (sk.target === 'ally') { t = p.board.find(u => u.uid === targetUid); if (!t) return '舞台の団員を選んでください'; }
  if (pw(p) === 'yami' && p.hp <= 1) return '体力が足りません';
  p.gold -= sk.cost; p.skillUsed = true;
  if (pw(p) === 'yami') { p.hp -= 1; times(2, () => giveCoal(g, p)); }
  else if (pw(p) === 'mari') p.shop.forEach(u => buff(u, p.rank + 1, p.rank + 1));
  return null;
}

/* ---------- ボット ---------- */
/* 札の値打ちの目安。力が「攻撃力や体力いくつ分」にあたるかを、今の旅団との相性から見積もる */
const BLAST = { hinoko: 1, taimatsu: 1, yogan: 2, funka: 3, hidori: 3, kisho: 2, entei: 2 };
const GIVER = { drone: 1, tsukimi: 1, nagare: 1, gakusha: 1, kenja: 1 };
const RUSE = { mebuki: () => 1, kinoko: () => 1, kumanushi: () => 8, wakagi: n => 6 * n, kataribe: n => 2 * n, kafun: n => 2 * Math.min(2, n), tsuta: n => 6 * Math.min(2, n) };   // 年輪が1増えると、毎晩どれだけ多く育つか
const RGROW = 1.2 * GROW;
const HAKA_V = 3, ASH_V = .8;
const V_DEATH = { ootsuno: c => c.n * 3.0 * (2 + c.rg), daiseirei: c => 2 * Math.max(c.n * 5, c.sum * rate('daiseirei') / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: c => 8 * c.cf, yotaka: () => 10, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: () => 7, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 11 + 1.6 * c.mk, seikou: c => 18 + 2.4 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => (c.n ? Math.min(2, c.n) * Math.min(c.low, 400) : 0), kafun: c => Math.min(2, c.n) * 2 * (1 + c.rg),  mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * 4 * (5 + c.rg) + RGROW * (c.uses + 2 * 4), tsuta: c => Math.min(2, c.n) * 6 * (3 + c.rg), oago: c => 1.6 * c.ward * c.wu, wakagi: c => c.n * 6 * (2 + c.rg) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.n * 10, c.sum * Math.min(COMP_MAX, rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg) + RGROW * (c.uses + c.n), eikyu: (c, u) => Math.max(c.mk, c.n ? c.sum / c.n * rate('eikyu', u) / 100 : 0), hifuki: c => 2 * (c.coal + c.fl), bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => c.n * 2.2 * c.f };
const coalV = c => (c.homura ? c.coal + c.fl + 1 : 3);
const V_PLAY = { hinoko: coalV, sumiuri: coalV, taimatsu: coalV, hibana: coalV, yogan: coalV, donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => 3 + 3 * c.rk, yojinbo: c => 3.2 * c.rk, kujiya: () => 5.5, monban: () => 6, jouki: () => 6, ibara: c => c.n ? 8 + 2 * c.rg : 0, tanemaki: c => c.end, mekiki: c => 4 + 1.5 * c.rk, shihan: c => Math.min(2, c.n) * Math.min(50, Math.max(2, c.mean * .5)), oyakata: c => (c.n ? c.n * Math.min(c.low, 400) : 0), hokuto: c => c.used * 2, haguruma: c => (c.kiko ? 24 : 12) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 106.7 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5, komori: c => 1.2 * c.bs * (c.kage + 1) };
const V_ELSE = {
  hokuto: (c, h) => 2 * (c.used + 2) * 1.5 * c.items * h,
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 3 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 4 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 3.0, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 4 * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: (c, h) => 6 * c.items * c.f * h,
  komori: c => c.death, yose: c => c.kinds * 4.5 * c.rk, soken: c => c.guard * 3.5 * c.rk,
  okina: (c, h) => (c.end + GROW2 / GROW * RGROW * (c.uses + 1)) * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * c.f * h, yakusha: (c, h) => 6 + 1.4 * c.n * c.rk * h, kensei: (c, h) => 6 * c.rk * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 2.8 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.mean * 1.2 * h, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * rate('maneki', u) * 2.5 / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h, u) => 2.5 * c.rk * (2 + ((u && u.up) || 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * 2.8, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.bw * (c.ward + 1) * h * h * 7.0, kaijin: (c, h) => (c.ward + 1) * 1.3 * c.wu * h, daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 6.75 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 5.44, kagefumi: (c, h) => c.bs * (c.kage + 1) * h * h * 0.52, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * 2.08, karitori: (c, h) => 3 + c.n * 3.2 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * rate('tamakui', u) * 3 / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 1.8 * h, funka: c => 12 * c.cf, kisho: c => 14 * c.cf + c.blast * 4 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 6 * c.f * h + starWorth(rate('kenja', u) * c.f, c, h), suisei: (c, h) => (c.items + .5) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
const PAY_ALL = { kataribe: (x, u, p) => 2 + 2 * ringOf(p), wakagi: (x, u, p) => 12 + 6 * ringOf(p), sennen: (x, u, p) => Math.max(10, (u.atk + u.hp) * Math.min(COMP_MAX, rateOf('sennen', x, p)) / 100), ootsuno: (x, u, p) => 3.0 + ringOf(p) * 1.4, kafun: (x, u, p) => .8 * (1 + ringOf(p)), seiza: () => 1.8, furashi: () => 1.6, tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * RATE.tamakui * 3 / 100), karitori: (x, u, p) => 3.2 * shadeOf(p) };
const WARDPAY = { oago: 2.5, kaijin: 5, tsurishi: 1, daio: 3 }, BURNER = { hifuki: 1, bakuchiku: 1, hanabi: 2, sumiuri: 1, haikaburi: 1, entei: 4 };
function context(p, u) {
  const c = { low: 1e9, n: 0, ward: 0, guard: 0, end: 0, death: 0, kinds: 0, used: p.spellsAll || 0, items: .7, up: p.shopUp || 0, mk: ((p.mkA || 0) + (p.mkH || 0)) / 2, burnt: p.burnt || 0, star: (p.itemUp || 0) / 40, f: 1 + (p.itemUp || 0) / 100, avg: [0, 3, 4, 5, 7, 8, 8][p.rank] || 3, rg: ringOf(p), cf: coalOf(p), rk: p.rank, uses: 0, pay: 0, burn: 0, top: 0, sum: 0, mean: 0, twin: 0, blast: 0, wu: WAVE + (p.wUp || 0) + (p.wA || 0) / 2, ku: SHADE + (p.kUp || 0) + (p.kA || 0) / 2, bw: bond(p, 'ushio'), bs: bond(p, 'kage'), fl: 2 * flameOf(p) * bond(p, 'homura'), coal: 2 * (1 + (p.burnt || 0) / COAL) };
  Object.keys(CLANS).forEach(k => { c[k] = 0; });
  const o = p.board.filter(x => x !== u);
  o.forEach(x => { const k = m(x); c.n++; Object.keys(CLANS).forEach(q => { if (isC(x, q)) c[q]++; }); if (x.ward) c.ward++; if (x.guard) c.guard++; if (RUSE[x.id]) c.uses += RUSE[x.id](o.length) * k; c.sum += x.atk + x.hp; if (x.id !== 'gakushi') c.low = Math.min(c.low, x.atk + x.hp); c.top = Math.max(c.top, x.twin ? 0 : x.atk); c.mean += x.twin ? 0 : x.atk / Math.max(1, o.length); if (x.twin) c.twin++; if (BLAST[x.id]) c.blast += BLAST[x.id] * k; if (WARDPAY[x.id]) c.pay += WARDPAY[x.id] * k; if (BURNER[x.id]) c.burn += BURNER[x.id] * k; if (GIVER[x.id] && D[x.id].onTurnStart) c.items += .7 * k; });
  c.pay *= c.wu / WAVE; RACES.forEach(k => { if (c[k]) c.kinds++; }); if (c.homura) c.burn += c.n > 5 ? 1 : .5;   // 控えの団員も、1ターンに1人はくべていく
  o.forEach(x => { if (V_END[x.id]) c.end += V_END[x.id](c, x) * m(x); if (V_DEATH[x.id]) c.death += V_DEATH[x.id](c, x) * m(x); });
  return c;
}
/* 結束に近づくほど、同じ種族を高く見る */
const starWorth = (pct, c, h) => pct / 100 * c.avg * (c.items + 1.2) * h * (h + 1) / 2;   // 毎晩アイテムを強くしていったとき、これから何点分になるか
const softBond = n => n <= 1 ? 1 : n < BOND[0] ? 1 + (n - 1) / (BOND[0] - 1) : n < BOND[1] ? 2 + (BONDX - 2) * (n - BOND[0]) / (BOND[1] - BOND[0]) : BONDX;
function bondValue(u, p, c, h, t) {
  const W = { mori: 2 * leafOf(p) * h, kage: .85 * c.ku * h, ushio: .6 * c.wu * h, homura: 2 * flameOf(p) * (1 + c.burn * .5) * h, hoshi: starWorth(9, c, h) + 4 * c.f, kiko: 4 * h }; let best = 0;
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
  const vd = V_DEATH[u.id] ? V_DEATH[u.id](c, u) * k : 0, ve = V_END[u.id] ? V_END[u.id](c, u) * k * h : 0, vp = !here && V_PLAY[u.id] ? V_PLAY[u.id](c) * k : 0;
  v += vd * K[6] + ve * K[7] + vp * K[8] + (V_ELSE[u.id] ? V_ELSE[u.id](c, h, u) * k * K[9] : 0) + (u.ward ? (c.pay + (isC(u, 'ushio') ? (.5 + c.wu) * k : 0)) * h : 0);
  if (isC(u, 'mori')) v += 2 * leafOf(p) * k * h; if (isC(u, 'kage')) v += (u.revive ? 1.7 : .85) * c.ku * k * h; if (isC(u, 'homura') && !c.homura) v += 4 * h; if (!here && isC(u, 'hoshi')) v += 4 * c.f; if (isC(u, 'hoshi')) v += Math.max(0, starWorth(d.tier * STAR_PCT * k, c, h) - 2 * h); if (!here && isC(u, 'kiko')) v += 3;
  p.board.forEach(x => {   // 舞台にいる団員の力との、かみ合わせ
    if (x === u) return; const q = m(x);
    if (PAY_ALL[x.id]) v += PAY_ALL[x.id](x, u, p) * q * h;
    if (x.id === 'komori') v += vd / k * q; else if (x.id === 'okina') v += ve * q; else if (x.id === 'yakusha') v += vp * q;
    else if (BURNER[u.id] && x.id === 'gouka') v += 1.8 * c.cf * h * q * BURNER[u.id] * (c.n + 1); else if (BLAST[u.id] && x.id === 'kisho') v += 4 * c.cf * q * BLAST[u.id]; else if (x.id === 'inseki' && u.twin) v += 3 * c.f * q * h; else if (x.id === 'entei' && isC(u, 'homura')) v += 4 * q; else if (x.id === 'monban' && u.guard) v += c.rk * q * h; else if (x.id === 'soken' && u.guard) v += 3.5 * c.rk * q;
    else if (x.id === 'shiro' && isC(u, 'kiko')) v += Math.max(3, (u.atk + u.hp) * Math.min(COMP_MAX, rate('shiro', x) * q) / 100 * c.n * .5) * h; else if (x.id === 'kataribe' && RUSE[u.id]) v += RGROW * RUSE[u.id](c.n) * q * h;
    else if (x.id === 'yose' && RACES.some(r => isC(u, r) && !c[r])) v += 3 * c.rk * q;
    else if (D[x.id].onSpell && GIVER[u.id]) v += 1.5 * q;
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
function botItem(p) {   // 変化の七宝で、いま一番うれしいアイテム
  const n = p.board.length, top = p.board.reduce((x, u) => Math.max(x, u.atk), 0), pair = p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2);
  const v = { ryuhige: n ? 14 : 0, senryo: 3.2 * n, ozara: 1.6 * n, waraji: n ? 6 + top * .4 : 0, hane: n ? 6 + top * .25 : 0, dokubin: n ? 6 : 0, omamori: n ? 5 + top * .15 : 0, hoshisuna: n ? 7 : 0, utsushie: pair ? 24 : n ? 5 : 0, kubiwa: n ? 3 : 0, kinotate: n ? 2 : 0, toishi: n ? 2.8 : 0, onigiri: n ? 2.6 : 0, hesokuri: 3, nefuda: 3, yobisuzu: 1, shokyu: gateWorth(p, 'shokyu'), chukyu: gateWorth(p, 'chukyu'), shippo: PED_SHIPPO };
  if (p.peddler) p.discover.forEach(id => { v[id] = gateHeld(p, id) ? -1 : botPed(p, id); });
  let b = 0; p.discover.forEach((id, i) => { if ((v[id] || 0) > (v[p.discover[b]] || 0)) b = i; }); return b;
}
const GATE_V = { shokyu: 26, chukyu: 44 };   // コンピューターが見る値打ち。早い夜ほど高い
const gateWait = (p, sid) => !!SPELLS[sid].gate && SPELLS[sid].gate.some(t => t >= p.rank);   // 止めるランクより上がるまで、使わずに持っておく
function gateWorth(p, sid) { return SPELLS[sid].gate.every(t => t < p.rank) ? GATE_V[sid] * Math.max(0, 1 - Math.max(0, (p.night || 1) - 6) / 8) : 0; }
function itemWorth(g, p, sid) {
  if (SPELLS[sid].gate) return gateWorth(p, sid);
  const n = p.board.length, u = x => upItem(p, x), t = p.night || 1, h = t <= 6 ? 3 : t <= 10 ? 2.4 : 1.7;
  const each = { onigiri: [2, 2], toishi: [3, 0], kinotate: [0, 1], kubiwa: [0, 3], hoshisuna: [4, 4], ryuhige: [10, 10], ozara: [1, 1], senryo: [2, 2] }[sid]; if (!each || !n) return 0;
  const a = each.reduce((x, y) => x + (y ? u(y) : 0), 0), all = SPELLS[sid].target ? 1 : n, k = p.board.some(x => isC(x, 'kiko')) ? bondK(p) : 0, mk = p.board.filter(x => isC(x, 'kiko')).length;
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
      if (sid === 'kubiwa' || sid === 'kinotate') t = best(u => u.hp, u => !u.guard && holds(u));
      else if (sid === 'omamori') t = best(u => u.atk, u => !u.ward && holds(u));
      else if (sid === 'hane') t = best(u => u.atk, u => !u.revive && holds(u));
      else if (sid === 'waraji') t = best(u => u.atk, u => !u.twin && holds(u));
      else if (sid === 'dokubin') t = best(u => (u.twin ? 50 : 0) + (u.cleave ? 30 : 0) + u.hp - u.atk, u => !u.venom && holds(u));
      else if (sid === 'utsushie') t = best(u => (ownedCount(p, u.id) >= 2 ? 100 : 0) + D[u.id].tier, u => !u.golden && !D[u.id].token);
      else if (['onigiri', 'toishi', 'hoshisuna', 'ryuhige'].includes(sid) && b.some(u => u.id === 'rikishi')) t = b.find(u => u.id === 'rikishi');
      else if (sid === 'toishi') t = best(u => u.hp + (u.ward ? 5 : 0) + (u.twin ? 6 : 0) + (u.cleave ? 5 : 0));
      else t = best(u => unitValue(u, p));
      if (t && !isC(t, 'kiko') && KIKO_ITEMS.includes(sid) && (p.fav === 'kiko' || b.filter(u => isC(u, 'kiko')).length > 1)) t = best(u => unitValue(u, p) - ((sid === 'kubiwa' || sid === 'kinotate') && u.guard ? 6 : 0), u => isC(u, 'kiko')) || t;
      if (!t) t = best(u => unitValue(u, p), s.ok);
      if (!t) { p.hand.splice(hi, 1); continue; }
    }
    if (cast(g, p, hi, t ? t.uid : null)) { p.hand.splice(hi, 1); }
    while (p.discover && SPELLS[p.discover[0]]) pickDiscover(g, p, botItem(p));
  }
}

function churn(p, u) { return 0; }   // 舞台がいっぱいのとき、1人売って u を出すと、どれだけ得か
function botPos(p, u) {
  const b = p.board, n = b.length; if (!n) return 0;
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
  b.kw.forEach(q => { v += q === 'twin' ? t.atk + b.a : q === 'ward' ? (t.atk + b.a) * .8 : q === 'cleave' ? (t.atk + b.a) * .6 : q === 'revive' ? (t.atk + b.a) * .5 : 8; });
  o.forEach(x => { const q = m(x); if (x.id === 'haikaburi') v += 3 * q; else if (x.id === 'gouka') v += o.length * q; else if (x.id === 'dairyu') v += (x.atk + x.hp) * Math.min(DRAGON_MAX - (x.comp || 0), rate('dairyu', x) * q) / 100; else if (x.id === 'taimatsu') v += .8 * q; else if (x.id === 'funka') v += 2.4 * q; else if (BURNER[x.id] && x.id !== 'entei') v += 2 * h * q; });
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

function botArrange(g, p, foe) {
  if (p.board.length < 2) return;
  const base = p.board.slice();
  const cands = [];
  cands.push(base.slice().sort((a, b) => (b.cleave - a.cleave) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => (b.guard - a.guard) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => ((D[b.id].onDeath ? 1 : 0) - (D[a.id].onDeath ? 1 : 0)) || (b.atk - a.atk)));
  cands.push(base.slice().sort((a, b) => (a.hp - b.hp)));
  cands.push(base.slice());
  const mid = base.find(u => u.id === 'dancho') || base.find(u => u.id === 'taisho') || base.find(u => u.id === 'hanabi') ;   // 両隣に効く団員は、強い2人のあいだに置く
  if (mid && base.length > 2) { const r = base.filter(u => u !== mid).sort((a, b) => b.atk - a.atk); r.splice(1, 0, mid); cands.push(r); }
  const ts = base.find(u => u.id === 'ryusei');   // 流星の射手の右には、連撃のない、いちばん攻撃力の高い団員を置く
  if (ts) { const r = base.filter(u => u !== ts).sort((a, b) => b.atk - a.atk), w = r.find(u => !u.twin) || r[0]; r.splice(r.indexOf(w), 0, ts); cands.push(r); }
  const ko = base.find(u => u.id === 'komori');   // こうもり見習いは、倒れると働かないので、いちばん右に置く
  if (ko) { const r = base.filter(u => u !== ko).sort((a, b) => b.atk - a.atk); r.push(ko); cands.push(r); }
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

const YAMI_HAND = 5;   // くべる先がないとき、コンピューターが炭をためておく枚数
const MARI_AT = 7;   // コンピューターが、夜の始めにマリの力を使うコインの枚数
/* ---------- 賢い相手 ----------
   使うのは、人間の団長も見られるものだけ（お店・自分の旅団・前の夜に見せた旅団）。山札の並びや、今夜の相手の動きは見ない */
const WISE = {   // たくさんの対戦で決めた数字
  slack: [0, 0, 2.67, -0.897, 5.567, 4.321], upHp: 19.171, upFull: 4.434, safe: 0.235, t2: 0.738, up3: 2.056,   // ランクを上げるとき、手もとに残すコイン・下げる体力・要る人数
  span: [5.281, 2.983, 1.547], spanAt: [6.5, 10.5], low: 0.463, zeal: -7.102, lean: 4, off: 0.12, clan: { mori: 0, kage: 0, ushio: 0, homura: 0, hoshi: 0, kiko: 0 },   // 先を何夜分見るか・種族をそろえる気持ち
  pair: [-1.574, -0.037], tri: [37.811, 1.034], buy: -5.589, buyK: -0.251, swap: 6.396, swapK: -0.304, feed: 6.611, join: 0.58, clear: -4.839,   // 2人目・3人目・雇う・入れ替える・くべる・合体・控えの余りを売る
  item: 10.025, itemFull: -0.602, roll: 2.719, fund: 26.976, hold: 76.725, star: 22.694, mari: 7.07, sims: 5, steps: 10,   // アイテム・入れ替え・売って工面・取り置き・並びを試す回数
  eye: [1.191, -0.274, 1.378, -1.223, 0.282, -0.091, 0.066, 0.202, 0.857, 4.141, 1.186],
  u: { zenmai: 0.83, buriki: 1.16, mebuki: 0.69, donguri: 0.3, gyosho: 0.69, shiomaneki: 0.33, hinoko: 1.14, sumiuri: 0.76, kageboshi: 0.85, komori: 0.75, hoshikuzu: 0.89, tsukimi: 0.7, yojinbo: 1.31, noraneko: 0.45, haguruma: 1.29, haihin: 0.35, nejimaki: 0.97, koke: 1.09, kafun: 1.66, kinoko: 0.7, nakagai: 1.11, amimoto: 1.38, taimatsu: 1.45, haikaburi: 1.11, hibana: 0.42, hakamori: 0.56, tozoku: 0.54, kagefumi: 1.47, deshi: 0.89, nagare: 1.32, hoshiuri: 1.17, gakushi: 0.42, monban: 1.33, kujiya: 1.06, jouki: 0.62, drone: 0.84, tokei: 1.47, kataribe: 0.73, ibara: 0.49, tanemaki: 0.82, tsurishi: 0.8, miko: 1.23, odoriko: 0.74, hifuki: 1.22, yogan: 1.14, bakuchiku: 1.07, kagenui: 1.18, chochin: 1.56, yotaka: 0.92, gakusha: 0.42, odorite: 0.5, inseki: 0.45, shihan: 1.03, rikishi: 0.53, taisho: 1.6, bakuretsu: 1.59, kumitate: 1.59, ootsuno: 0.54, kumanushi: 0.83, tsuta: 0.32, oago: 1.33, okami: 0.39, ooname: 1.07, gouka: 0.57, funka: 1.84, hanabi: 1.52, watashi: 0.57, nakime: 0.3, kagemusha: 0.74, seiza: 1.17, ryusei: 0.89, futago: 0.86, yose: 0.83, oyakata: 0.91, soken: 0.34, seikou: 0.58, wakagi: 0.66, okina: 0.53, kaijin: 0.62, banto: 0.81, kisho: 1.69, yoruou: 0.95, karitori: 0.35, furashi: 0.3, hokuto: 1.27, kensei: 0.7, yakusha: 2.08, shiro: 0.91, eikyu: 0.92, sennen: 0.3, daiseirei: 0.65, daio: 2.23, shinen: 1.4, dairyu: 0.3, entei: 2.03, tokoyo: 1.44, tamakui: 1.4, kenja: 0.64, suisei: 1.25, dancho: 1.08, maneki: 1.19 },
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
/* お店の団員を雇うと、どれだけ得か */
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
  const o = { capA: pw(p), rankA: p.rank, A: infoOf(p), capB: f ? pw(f) : g.ghost.pow, rankB: q ? q.i.rank : f ? f.rank : g.ghost.rank, B: q ? q.i : f ? infoOf(f) : g.ghost.info || {}, aim: [aimOf(p), f && f.wise && !f.isHuman ? AIM : null] }; let s = 0;
  for (let k = 0; k < n; k++) { const r = combat(cloneBoard(L), cloneBoard(foe), rnd, false, o); s += r.winner === 0 ? 1 + r.tiers * .02 : r.winner === 1 ? -1 - r.tiers * .02 : 0; }
  return s / n;
}
function wiseArrange(g, p) {
  const base = p.board; if (base.length < 2) return;
  botArrange(g, p, null); const seen = {}, key = L => L.map(u => u.uid).join();
  const cands = [base.slice(), p.board.slice()];
  const by = f => base.slice().sort(f); cands.push(by((a, b) => b.guard - a.guard || b.atk - a.atk), by((a, b) => (D[b.id].onDeath ? 1 : 0) - (D[a.id].onDeath ? 1 : 0) || b.atk - a.atk), by((a, b) => a.hp - b.hp), by((a, b) => b.atk - a.atk));
  const mid = base.find(u => u.id === 'dancho' || u.id === 'taisho' || u.id === 'hanabi'); if (mid && base.length > 2) { const r = by((a, b) => b.atk - a.atk).filter(u => u !== mid); r.splice(1, 0, mid); cands.push(r); }
  const ts = base.find(u => u.id === 'ryusei'); if (ts) { const r = by((a, b) => b.atk - a.atk).filter(u => u !== ts), q = r.find(u => !u.twin) || r[0]; r.splice(r.indexOf(q), 0, ts); cands.push(r); }
  let best = null, bs = -1e9; const n = WZ(p).sims || 6;
  const tryIt = L => { const k = key(L); if (seen[k]) return; seen[k] = 1; const s = wiseOdds(g, p, L, n); if (s > bs) { bs = s; best = L; } };
  cands.forEach(tryIt);
  for (let k = 0; k < (WZ(p).steps || 0) && bs < 1; k++) { const L = best.slice(), i = Math.floor(rand(g) * L.length), j = Math.floor(rand(g) * L.length); L.splice(j, 0, L.splice(i, 1)[0]); tryIt(L); }
  p.board = best;
}
function wiseItem(p, sid) {   // アイテム1枚の値打ち
  if (SPELLS[sid].gate) return gateWorth(p, sid);
  const n = p.board.length, top = p.board.reduce((x, u) => Math.max(x, u.atk), 0); if (!n) return 0;
  const none = k => p.board.reduce((x, u) => (u[k] || noKw(u) ? x : Math.max(x, u.atk)), 0);
  const v = { waraji: 6 + none('twin') * .4, hane: 4 + none('revive') * .3, dokubin: 5, omamori: 4 + none('ward') * .3, utsushie: p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2) ? 24 : 5, hesokuri: 3, nefuda: 3, yobisuzu: 1, shippo: 8 }[sid] || 0;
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
  if (cap === 'mari' && !p.skillUsed && p.gold >= w.mari) useSkill(g, p);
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
    if (!ban(p, 'reroll') && (p.freeRerolls > 0 || p.gold >= COST_REROLL + w.roll - (p.itemUp >= 60 ? 2 : cap === 'roku' ? 1 : 0))) { reroll(g, p); continue; }
    break;
  }
  if (!p.frozen && ready()) levelUp(g, p);
  if (p.spell && p.board.length && p.hand.length < handMax(p) && p.gold >= SPELLS[p.spell].cost && p.gold < COST_BUY && !p.frozen) { buySpell(g, p); }
  botPlayHand(g, p); botCastAll(g, p); botStar(g, p, true);
  if (cap === 'mari' && !p.skillUsed && p.gold >= 1 && p.shop.length > 2) { useSkill(g, p); p.frozen = true; }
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
  if (cap === 'mari' && !p.skillUsed && p.gold >= MARI_AT) useSkill(g, p);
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
    if (!ban(p, 'reroll') && (p.freeRerolls > 0 || p.gold >= COST_REROLL + (p.itemUp >= 60 ? 1 : cap === 'roku' ? COST_BUY - 1 : COST_BUY))) { reroll(g, p); continue; }
    break;
  }
  botPlayHand(g, p);
  botCastAll(g, p); botStar(g, p, true);
  if (cap === 'mari' && !p.skillUsed && p.gold >= 1 && p.shop.length > 2) { useSkill(g, p); p.frozen = true; }   // 残ったコインでお店を育て、次の夜に雇う
  // 買えなかった対子があれば取り置く
  if (p.shop.some(u => p.gold < hireCost(p, u) && ownedCount(p, u.id) >= 2)) p.frozen = true;
  const foe = p.nextOpp >= 0 ? g.players[p.nextOpp].board : (g.ghost ? g.ghost.board : null);
  botArrange(g, p, foe);
}

/* ---------- ターン終了〜戦闘 ---------- */
function cloneBoard(b) { return b.map(u => Object.assign({}, u)); }
function dmgCap(turn) { return turn <= 3 ? 5 : turn <= 7 ? 10 : 15; }

/* 説明の例に使う: だれが、何%（最低いくつ）増えるか */
const LO = { dairyu: 0, eikyu: 10, sennen: 4, daiseirei: 0, daio: 3, tokoyo: 3, tamakui: 2, maneki: 1, dancho: 0 };
/* 「これを強化する」の仕方: 今の倍率、次の夜の倍率、1夜に上がる分、少なくとも増える分 */
function upOf(u, p) {
  if (u.id === 'gishi') { const k = u.golden ? 2 : 1, r = p ? p.rank : 1, n = gishiOf(r, u, k); return { add: k * r, now: n, next: n + k * r }; }   // 倍率ではなく、足す量が増える
  if (!(u.id in STEP)) return null;
  const k = u.golden ? 2 : 1, top = u.id === 'kenja' ? 1e9 : topOf(u), r = Math.min(top, k * rateOf(u.id, u, p));
  const Y = u.id === 'shiro' ? v => String(v / 100) : X;   // からくり城だけは、素材の何倍か
  return { now: Y(r), next: Y(Math.min(top, r + k * STEP[u.id])), step: String(k * STEP[u.id] / 100), full: r >= top, lo: k * (LO[u.id] || 0), base: Y(k * RATE[u.id]), cap: u.id === 'kenja' ? '' : u.id === 'shiro' ? `素材の${COMP_MAX / 100}倍まで。` : `1人が1夜に増えるのは、合わせて${X(topOf(u))}倍まで。`, sap: u.id === 'sennen' ? [k * SAP / 100, p ? k * sapOf(p) / 100 : 0] : null };
}
function compOf(p, u) {
  const B = p.board, k = m(u), big = L => L.reduce((a, x) => (a && a.atk + a.hp >= x.atk + x.hp ? a : x), null);
  if (!(u.id in LO)) return null;
  const r = rateOf(u.id, u, p);
  const t = u.id === 'dairyu' ? u : u.id === 'dancho' ? B[B.indexOf(u) + 1] || B[B.indexOf(u) - 1] : u.id === 'eikyu' || u.id === 'daio' ? B[0] : u.id === 'tokoyo' ? B.find(x => x !== u) : big(B.filter(x => x !== u)) || (u.id === 'sennen' ? null : B[0]);
  if (!t) return null;
  const want = Math.min(topOf(u), r * k), get = Math.min(want, topOf(t) - (t.comp || 0)), lo = LO[u.id] * k, z = u.id === 'dairyu' ? 2 * k * coalOf(p) : 0;   // z: 倍にする前に足す分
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
      q.board.concat(q.hand).forEach(t => { if (t.comp) t.comp = 0; }); endTurn(c, q);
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
  if (pw(p) === 'tsumugi' && p.board[0]) step(p, steps, null, () => buff(p.board[0], p.rank * 3, 0));
  if (pw(p) === 'suzu' && bellNight(g)) { const sid = randomSpell(g, p.rank, p); if (p.isHuman && !ban(p, 'item') && p.hand.length < handMax(p)) p.bell = SPELLS[sid].name; giveSpell(g, p, sid); }
  p.shown = cloneBoard(p.board); p.shownTurn = g.turn;
}
const tide = (p, res, i) => { p.wUp = (p.wUp || 0) + res.riseW[i]; p.wA = (p.wA || 0) + res.riseWA[i]; };   // 戦いで大きくなった潮の力は、ずっと残る
const infoOf = p => ({ rank: p.rank, mkA: mkA(p), mkH: mkH(p), ring: p.ended ? p.ringF || 0 : ringOf(p), wu: p.wUp || 0, wa: p.wA || 0, ku: p.kUp || 0, ka: p.kA || 0, bu: bond(p, 'ushio'), bk: bond(p, 'kage'), first: ban(p, 'first') ? 1 : p.land === 'shade' ? 2 : 0, land: p.land, burnt: p.burnt || 0, used: p.spellsCast || 0, itemUp: p.itemUp || 0, bh: bond(p, 'homura') });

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
const aimOf = p => (p.wise ? (p.w && p.w.aim) || AIM : null);
function bout(g, a, b, rnd, log, picks, dry) {
  const gh = b || g.ghost || NOBODY, bd = x => dry ? cloneBoard(x) : x;
  return combat(bd(a.board), b ? bd(b.board) : cloneBoard(gh.board), rnd, log, { capA: pw(a), capB: b ? pw(b) : gh.pow, rankA: a.rank, rankB: gh.rank, A: infoOf(a), B: b ? infoOf(b) : gh.info || {}, picks: picks, aim: [aimOf(a), b ? aimOf(b) : gh.wise ? AIM : null] });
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
  const hurt = (p, dmg) => { dmg = Math.min(dmg, cap); if (pw(p) === 'kiri') dmg = Math.max(1, Math.floor(dmg * 2 / 3)); p.hp -= dmg; return dmg; };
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
      if (a.isHuman) report.of[a.idx] = { opp: b.idx, oppName: b.name, oppCap: b.cap, ghost: false, events: res.events, winner: res.winner, dmg: dmg };
      if (b.isHuman) report.of[b.idx] = { opp: a.idx, oppName: a.name, oppCap: a.cap, ghost: false, events: flipEvents(res.events), winner: res.winner < 0 ? -1 : 1 - res.winner, dmg: dmg };
    } else {
      const gh = g.ghost || NOBODY;
      res = bout(g, a, null, humanIn ? ownRnd(g) : rnd, humanIn, humanIn ? picks : null);
      a.lastOpp = -2; bring(a, res.loot[0]); a.kUp = (a.kUp || 0) + res.rise[0]; a.kA = (a.kA || 0) + res.riseA[0]; tide(a, res, 0);
      if (res.winner === 1) { dmg = hurt(a, gh.rank + res.tiers); a.streak = Math.min(-1, a.streak - 1); }
      else if (res.winner === 0) { dmg = Math.min(cap, a.rank + res.tiers); a.streak = Math.max(1, a.streak + 1); }
      else a.streak = 0;
      pair = { a: a.idx, b: gh.idx, ghost: true, ghostName: gh.name, winner: res.winner < 0 ? -1 : (res.winner === 0 ? a.idx : -2), dmg: dmg };
      if (a.isHuman) report.of[a.idx] = { opp: gh.idx, oppName: gh.name + 'の幻', oppCap: gh.cap, ghost: true, events: res.events, winner: res.winner, dmg: dmg };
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
    g.ghost = { board: cloneBoard(p.board), rank: p.rank, name: p.name, cap: p.cap, pow: pw(p), idx: p.idx, info: infoOf(p), wise: p.wise };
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
   夜の始まりの状態 S は、全員が同じ物を持つ。お店の時間は、写しの上で自分の席だけを動かす。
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
    if (typeof o === 'number') { if (!isFinite(o) || Math.abs(o) > 1e13) bad = true; return o; }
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
  MAX_BOARD, MAX_HAND, MAX_RANK, START_HP, COST_BUY, COST_NONE, costOf, weakOf, COST_REROLL, GAIN_SELL, SHOP_SIZE, UP_COST, POOL_COPIES,
  CLANS, TRAITS, KEYWORDS, TERMS, CAPTAINS, noKw, clearKw, gated, gateDone, gateHeld, PEDDLER, settleHand, refuse, noTri, buyCost, BOSSES, capOf, LANDS, GIFTS, TALES, CHEER_MAX, SPELLS, DEFS: D, KW,
  newGame, WISE, AIM, captainChoices, startTurn, prepFight, think, netThink, preview, forecast, endShopPhase, finishGame, simulate, combat, botTurn,
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, usedOf, numsOf, coalOf, flameOf, FSTEP, FLAME, COAL, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, mayFeed, tryFeed, tryDrop, holdPlan, upOf, REST, restOf, GROW, GROW2, RMULT, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BAN_SHOP, banPay, buyFull, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, CARDS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
