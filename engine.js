/* エドロワ — ゲームエンジン v2（DOMに依存しない純粋なロジック）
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
  kiko:   '機巧にアイテムを使うと、上がった分だけ、お店の機巧もずっと上がる。機巧どうしは、重ねて合体できる。',
  mori:   'ターン終了時、攻撃力と体力が「1+年輪」ずつ増える。',
  ushio:  '「護符」が割れるたび、ずっと+3/+3。',
  homura: 'これに団員を重ねると、くべる（1ターンに1回。「炭」は何回でも）。くべるたび、さらに+2/+2。炭が3大きくなるごとに、+1/+1ずつ増える。',
  kage:   '倒れるたび、ずっと+3/+3。',
  hoshi:  '舞台に出すと、「握り飯」を1枚得る。1夜に1回、コイン1枚で「アイテム強化」+（ランク×50）%。',
  all:    'どの種族としても数え、6種族の力をすべて持つ。「護符」「腐食」などの符は持てない。'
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
const TERMS = {   // 符ではない言葉の説明
  join: { name: '合体',   desc: 'お店か控えの機巧を、舞台の機巧に重ねると1体になる。重ねたほう（素材）の攻撃力も体力も力も、全部足される。' },
  blast: { name: '全体攻撃', desc: '敵全員に同時にダメージ。「怨恨」と、「護符が割れるたび」「倒れるたび」の力を働かせない。' },
  burn: { name: 'くべる', desc: '団員を1人燃やして、その攻撃力と体力と符（「かばう」のほか）を、全部もらう。1ターンに1回まで。「炭」は何回でもくべられる。' },
  sumi: { name: '炭', desc: '何回でもくべられる団員。3人くべるごとに、攻撃力と体力が1ずつ大きくなって出てくる。' },
  bond: { name: '結束', desc: '舞台に同じ種族が4人で、種族の力が2倍。6人で4倍。機巧は1.2倍と1.5倍。' },
  comp: { name: 'これを強化する',   desc: '力が働くたびに、同じ力の効き目が大きくなる。' },
  rest: { name: '土中育成', desc: '控えに置くと、毎晩、年輪を「お店のランク×2」増やし、自分の攻撃力と体力も年輪の数だけ上がる。' },
  ring: { name: '年輪',   desc: '場に1つだけたまる数。たまるほど、森霊の力で増える攻撃力と体力が、全部大きくなる。団員を売っても減らない。' }
};
TERMS.rise2 = { name: '超怨恨', desc: '「怨恨」で復活できる回数が、もう1回増えて、2回になる。' };
TERMS.wave = { name: '潮の力', desc: '「護符」が割れるたびに、潮族がずっと増える量。はじめは3。「網元の見習い」「渦潮の踊り子」「大店の番頭」「深淵の大だこ」が増やす。「しおまねき」は、攻撃力だけを増やす。' };
TERMS.shade = { name: '影の力', desc: '倒れるたびに、影がずっと増える量。はじめは3。「墓守りフクロウ」「影縫い」「夜鷹」「泣き女」「影武者」が増やす。' };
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
const noKw = u => D[u.id].clan === 'all', holds = u => !noKw(u);   // 全種族の団員は、符を持てない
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
/* 焔族: 自分の団員 f を燃やして、舞台の s が攻撃力・体力・符（かばうはのぞく）を全部もらう。s が焔族なら、さらに +FLAME（結束と「極」で増える） */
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
const STEP = { shiro: 10, eikyu: 10, sennen: 4, daiseirei: 10, daio: 6, dairyu: 7, tokoyo: 6, tamakui: 3, kenja: 10, maneki: 3, dancho: 10 };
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
const DRAGON_MAX = 35, topOf = u => (u.id === 'dairyu' ? DRAGON_MAX : COMP_MAX);   // 大噴火の竜だけは、1.35倍まで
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
function addShop(p, n) { p.shopUp = (p.shopUp || 0) + n; p.shop.forEach(u => buff(u, n, n)); }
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
  if (ch.length || p.fire.length || say || (p.shopUp || 0) > up) steps.push({ say: say, ring: ringOf(p) + (p.ringNew || 0), up: (p.shopUp || 0) - up, upAll: p.shopUp || 0, by: u ? u.uid : null, ch: ch, fire: p.fire });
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
U('hinoko', '火の粉の精', 'homura', 1, 3, 3, {}, (g, u, r, x) => `形見: ${blastT(x, g)}。`, {
  onDeath(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'flame', c: '#ffb44a' });
U('sumiuri', '炭売りの小鬼', 'homura', 2, 2, 3, {}, g => `ターン開始時: 「炭」を${g}つ、控えに加える。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); } }, { sp: 'imp', c: '#e8735a', item: 'coin' });
U('kageboshi', '影ぼうし', 'kage', 1, 2, 1, { revive: 1 }, null, {}, { sp: 'ghost', c: '#7d6bb0' });
U('komori', 'こうもり見習い', 'kage', 1, 2, 1, {}, g => `味方の「形見」が、それぞれ${g + 1}回働く。`, {}, { sp: 'bat', c: '#8f7ac8' });
U('hoshikuzu', '星くずの子', 'hoshi', 1, 1, 3, { twin: 1 }, (g, u, r, x) => `アイテムを使うたび、攻撃${itx(x, g, 1)}。`, {
  onSpell(g, p, s) { buff(s, upItem(p, m(s)), 0); } }, { sp: 'starkid', c: '#ffe27a' });
U('tsukimi', '月見うさぎ', 'hoshi', 1, 2, 3, {}, g => `名乗り: アイテム「握り飯」を${g}枚得る。`, {
  onPlay(g, p, s) { times(m(s), () => giveSpell(g, p, 'onigiri')); } }, { sp: 'rabbit', c: '#fff4d6', mark: 'moon' });
U('yojinbo', '野良の用心棒', 'none', 1, 3, 4, { guard: 1 }, null, {}, { sp: 'dog', c: '#c9a27a', hat: 'band', mark: 'scar' });
U('noraneko', 'のら猫', 'none', 1, 2, 3, {}, (g, u, r, x) => `名乗り: お店の団員全員の攻撃力を${amx(x, g, 'rank', { b: 1 })}、体力を${amx(x, g, 'rank')}追加する。`, {
  onPlay(g, p, s) { p.shop.forEach(u => buff(u, (p.rank + 1) * m(s), p.rank * m(s))); } }, { sp: 'cat', c: '#e8d9c0' });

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
U('taimatsu', 'たいまつ持ち', 'homura', 2, 3, 4, {}, (g, u, r, x) => `戦闘開始時: ${blastT(x, g)}。`, {
  onCombatStart(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'imp', c: '#f08a5a', item: 'torch' });
U('haikaburi', '灰かぶりの闘士', 'homura', 1, 3, 4, {}, (g, u, r, x) => `ターン開始時: 「炭」を${g}つ、控えに加える。味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { half: 1 })}ずつ追加する。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveCoal(g, p)); },
  onBurn(g, p, s) { const n = m(s) * halfOf(coalOf(p)); buff(s, n, n); } }, { sp: 'human', c: '#e2b48f', h: '#7a7a85', hat: 'band', outfit: 1, a: '#e0622f', e: 'angry' });
U('hibana', '火花散らし', 'homura', 2, 3, 4, {}, g => `くべられると、コインを${2 * g}枚もらえる。`, {
  onBurned(g, p, s) { p.gold += 2 * m(s); } }, { sp: 'flame', c: '#ff7a45', hat: 'band', a: '#ffe27a' });
U('hakamori', '墓守りフクロウ', 'kage', 2, 2, 2, {}, g => `形見: 影が倒れて増える量を、ずっと攻撃力+${g}。`, {
  onDeath(C, s) { C.shade(s, m(s), 0); } }, { sp: 'owl', c: '#7f72a8', item: 'lantern' });
U('tozoku', '月夜の盗賊', 'kage', 2, 3, 3, { venom: 1 }, g => `敵を倒すたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onKill(C, s) { C.loot(s); } }, { sp: 'raccoon', c: '#9a90b5', hat: 'hood', a: '#4a3f6b' });
U('kagefumi', '影踏み童子', 'kage', 2, 3, 3, {}, g => `形見: 1/1「腐食」の「人魂」を${2 * g}体出す。`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'hitodama', false)); } }, { sp: 'human', c: '#d9cfe8', h: '#3a2f55', outfit: 1, a: '#6f55ad', e: 'happy' });
U('deshi', '星読みの弟子', 'hoshi', 2, 3, 3, {}, (g, u, r, x) => `アイテムを3枚使うたび、「アイテム強化」+${x ? 25 * g * x.rank : `（お店のランク×${25 * g}）`}%。`, {
  onSpell(g, p, s) { if (p.spellsAll % 3 === 0) addItemUp(p, 25 * p.rank * m(s)); } }, { sp: 'human', c: '#f3d9b8', h: '#4a5fa8', hat: 'witch', item: 'book', outfit: 1, a: '#4a5fa8' });
U('nagare', '流れ星の使い', 'hoshi', 2, 3, 3, { twin: 1 }, g => `ターン開始時: アイテム「研ぎ石」を${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, 'toishi')); } }, { sp: 'starkid', c: '#ffd76a', hat: 'band', a: '#e5484d' });
U('hoshiuri', '星売りの少年', 'hoshi', 2, 4, 5, {}, g => `売ると、ランク3以下のアイテムを${g}枚得る。`, {
  onSold(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'human', c: '#f3e2d0', h: '#f4f4ff', hat: 'hood', item: 'orb', a: '#3a4a8c' });
U('gakushi', '旅の楽師', 'none', 2, 1, 2, {}, (g, u, r, x) => `ターン終了時: 他の味方から種族のちがう2人に、攻撃力と体力を${amx(x, g, 'rank')}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const L = others(p, s).filter(u => D[u.id].clan !== 'none'), t = pick(g, L), w = t && pick(g, L.filter(u => D[u.id].clan !== D[t.id].clan)); if (w) [t, w].forEach(u => buff(u, p.rank * m(s), p.rank * m(s))); } }, { sp: 'human', c: '#f0cfae', h: '#8a5a33', item: 'violin', hat: 'top', outfit: 1, a: '#b0965f' });
U('monban', '門番の大男', 'none', 2, 3, 5, { guard: 1 }, (g, u, r, x) => `ターン終了時: 「かばう」を持つ味方全員の体力を${amx(x, g, 'rank')}追加する。`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.guard) buff(u, 0, p.rank * m(s)); }); } }, { sp: 'bear', c: '#a07a5a', hat: 'helm', item: 'shield', a: '#b0965f' });
U('kujiya', 'くじ引き屋', 'none', 2, 2, 2, {}, g => `名乗り: ランク2以下の団員をランダムに${g}人、控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => gainUnit(g, p, drawId(g, 2))); checkTriple(g, p); } }, { sp: 'fox', c: '#f2a65a', item: 'fan', hat: 'kasa' });

/* ランク3 */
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
U('miko', '潮呼びの巫女', 'ushio', 3, 5, 6, {}, (g, u, r, x) => `ターン終了時: 「護符」を持つ味方全員の${wvx(x, g, { b: 1 })}`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, m(s) * (1 + waveA(p)), m(s) * (1 + waveOf(p))); }); } }, { sp: 'mer', c: '#f3d6c6', h: '#3a8ec0', item: 'staff', a: '#bfeaff' });
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 5, { ward: 1 }, g => `ターン終了時: 「護符」が割れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 4 * m(s); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
U('hifuki', '火吹き芸人', 'homura', 3, 4, 5, {}, g => `ターン終了時: 「炭」を${g}つくべる。`, {
  onTurnEnd(g, p, s) { times(m(s), () => burn(g, p, s, coal(g, p))); } }, { sp: 'human', c: '#eac09a', h: '#c0392b', item: 'torch', hat: 'band', outfit: 1, a: '#e0622f' });
U('yogan', '溶岩の子', 'homura', 3, 5, 9, {}, (g, u, r, x) => `ダメージを受けて生き残るたび、${blastT(x, g, { b: 1 })}。`, {
  onDamaged(C, s) { C.blast(s, m(s) * (1 + C.nums(s).coal)); } }, { sp: 'golem', c: '#c0503a', back: 'aura', a: '#ffd24a' });
U('bakuchiku', '爆竹売り', 'homura', 3, 5, 6, {}, (g, u, r, x) => `ターン終了時: 「炭」を${g}つくべる。くべられると、味方全員の攻撃力と体力を${amx(x, g, 'coal', { b: 2 })}ずつ追加する。`, {
  onTurnEnd(g, p, s) { times(m(s), () => burn(g, p, s, coal(g, p))); },
  onBurned(g, p, s) { const n = m(s) * (2 + coalOf(p)); p.board.forEach(u => buff(u, n, n)); } }, { sp: 'fox', c: '#ef8f5a', item: 'bomb', hat: 'band' });
U('kagenui', '影縫い', 'kage', 3, 4, 4, {}, g => `ターン終了時: 影が倒れて増える量を、ずっと+${5 * g}/+${5 * g}。`, {
  onTurnEnd(g, p, s) { p.kUp = (p.kUp || 0) + 5 * m(s); } }, { sp: 'cat', c: '#5a5070', c2: '#9a90b5', hat: 'hood', item: 'sword', a: '#3a2f55' });
U('chochin', '提灯おばけ', 'kage', 3, 3, 3, { revive: 1, guard: 1 }, null, {}, { sp: 'lamp', c: '#f0a35a' });
U('yotaka', '夜鷹', 'kage', 3, 5, 5, { venom: 1 }, g => `形見: 影が倒れて増える量を、ずっと+${g}/+${g}。`, {
  onDeath(C, s) { C.shade(s, m(s)); } }, { sp: 'bird', c: '#5f557a', hat: 'hood', a: '#3a2f55', e: 'angry' });
U('gakusha', '天文の学者', 'hoshi', 3, 3, 4, {}, g => `ターン開始時: ランク3以下のアイテムを${g}枚得る。`, {
  onTurnStart(g, p, s) { times(m(s), () => giveSpell(g, p, randomSpell(g, 3, p))); } }, { sp: 'elder', c: '#ecd2b0', h: '#d8d8e8', hat: 'witch', item: 'mirror', outfit: 1, a: '#4a5fa8' });
U('odorite', '星祭りの踊り手', 'hoshi', 3, 4, 5, {}, (g, u, r, x) => `アイテムを使うたび、両隣の味方に${itx(x, 2 * g)}。`, {
  onSpell(g, p, s) { const n = upItem(p, 2 * m(s)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'rabbit', c: '#ffe9a8', item: 'fan', back: 'stars' });
U('inseki', '隕石拾い', 'hoshi', 3, 5, 6, {}, (g, u, r, x) => `「連撃」を持つ味方が攻撃するたび、その味方はずっと${itx(x, 2 * g)}。`, {
  onAllyAttack(C, s, a) { const n = upItem(C.info(s), 2 * m(s)); if (a.twin) C.grow(a, n, n); } }, { sp: 'starkid', c: '#f4c95e', item: 'pick', hat: 'helm' });
U('mekiki', '市場の目利き', 'none', 3, 3, 3, {}, g => `名乗り: お店でいちばんランクの高い団員を${g}人、ただで控えに加える。`, {
  onPlay(g, p, s) { times(m(s), () => { if (!p.shop.length) return; let i = 0; p.shop.forEach((u, k) => { if (D[u.id].tier > D[p.shop[i].id].tier) i = k; }); take(g, p, p.shop.splice(i, 1)[0]); }); checkTriple(g, p); } }, { sp: 'human', c: '#efd0b0', h: '#2f2a3a', hat: 'top', item: 'mirror', outfit: 1, a: '#6b4a8a' });
U('shihan', '旅の師範', 'none', 3, 4, 5, {}, g => `名乗り: 両隣の味方の攻撃力を${g + 1}倍にする（増えるのは40まで）。`, {
  onPlay(g, p, s) { adjOf(p, s).forEach(u => buff(u, Math.min(u.atk * m(s), 40), 0)); } }, { sp: 'elder', c: '#e6c6a0', h: '#eeeeee', item: 'staff', hat: 'kasa', outfit: 1, a: '#7a5632' });
U('rikishi', '大食い力士', 'all', 3, 2, 4, {}, (g, u, r, x) => `これにアイテムを使うたび、さらに攻撃力と体力を${amx(x, g, 'rank')}ずつ追加する。`, {
  onFed(g, p, s) { buff(s, p.rank * m(s), p.rank * m(s)); } }, { sp: 'bear', c: '#f0cba8', c2: '#f7e3cf', hat: 'band', a: '#3a4a8a', e: 'angry' });

/* ランク4 */
U('taisho', 'からくり大将', 'kiko', 4, 6, 9, { guard: 1 }, g => `戦闘開始時: 両隣の味方に、自分の攻撃力と体力${g > 1 ? 'の2倍を' : 'と同じだけ'}足す。`, {
  onCombatStart(C, s) { const a = C.side(s.side), i = a.indexOf(s), x = s.atk * m(s), y = s.hp * m(s); [a[i - 1], a[i + 1]].filter(Boolean).forEach(u => C.buff(u, x, y)); } }, { sp: 'robot', c: '#b08f5a', hat: 'crown', item: 'fan', a: '#e5484d' });
U('bakuretsu', '爆裂ぜんまい箱', 'kiko', 4, 4, 5, {}, (g, u, r, x) => `形見: 敵全員に「自分の攻撃の半分」${g > 1 ? 'の2倍' : ''}${x && u && u.uid ? `（今は${g * halfOf(u.atk)}）` : ''}のダメージ。`, {
  onDeath(C, s) { const n = m(s) * halfOf(s.atk); C.foes(s).forEach(t => C.deal(t, n, s)); } }, { sp: 'golem', c: '#5a5568', item: 'bomb', e: 'angry' });
U('kumitate', '組み立て工', 'kiko', 4, 5, 8, { guard: 1 }, (g, u, r, x) => (x && u && u.uid ? `形見: ${heiOf(u, g, 'kumitate').join('/')}「かばう」の歯車兵を1体出す。` : `形見: ${g > 1 ? '自分の2倍の' : '自分と同じ'}攻撃力と体力で「かばう」を持つ歯車兵を1体出す。`), {
  onDeath(C, s) { const v = heiOf(s.src || s, m(s), 'kumitate'); times(1, () => C.summon(s.side, s.idx, 'hei', s.golden, { atk: v[0], hp: v[1] })); } }, { sp: 'human', c: '#e8c4a0', h: '#4a4a55', hat: 'gearhat', item: 'hammer', outfit: 1, a: '#7f97ad' });
U('ootsuno', '実りの大角鹿', 'mori', 4, 5, 6, {}, (g, u, r) => `形見: 味方全員の攻撃力と体力を、ずっと${amt(2, 2 * g, r)}ずつ追加する。`, {
  onDeath(C, s) { const n = 2 * m(s) * (2 + (C.info(s).ring || 0)); C.friends(s).forEach(t => C.grow(t, n, n)); } }, { sp: 'deer', c: '#c99a66', back: 'leaves' });
U('kumanushi', '森の主', 'mori', 4, 6, 8, { guard: 1, ward: 1 }, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力と体力を${amt(5, 4 * g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = 4 * m(s) * (5 + ringOf(p)); buff(s, n, n); ringUp(p, GROW * m(s)); } }, { sp: 'bear', c: '#6f8f5a', c2: '#b9d6a0', back: 'leaves', e: 'sleepy' });
U('tsuta', 'つたの織り姫', 'mori', 4, 4, 6, {}, (g, u, r) => `ターン終了時: 両隣の味方の攻撃力と体力を${amt(3, 3 * g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const n = 3 * m(s) * (3 + ringOf(p)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'human', c: '#8a6a4c', h: '#4f8a3c', hat: 'flower', a: '#6fae4a' });
U('oago', '深海の大顎', 'ushio', 4, 8, 12, { venom: 1, guard: 1 }, (g, u, r, x) => `ターン終了時: 自分の${wvx(x, g, { t: 2 })}`, {
  onTurnEnd(g, p, s) { const n = 2 * m(s); buff(s, n * waveA(p), n * waveOf(p)); } }, { sp: 'shark', c: '#6f8fb0' });
U('okami', '真珠商の女将', 'ushio', 4, 7, 9, {}, g => `ターン開始時: 「護符」のない味方${2 * g}人に「護符」（左から順に）。`, {
  onTurnStart(g, p, s) { let n = 2 * m(s); p.board.forEach(u => { if (n && !u.ward && holds(u)) { u.ward = true; n--; } }); } }, { sp: 'mer', c: '#f3d6c6', h: '#c05a9a', hat: 'shellhat', item: 'coin' });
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
U('oyakata', '鍛冶屋の親方', 'none', 4, 4, 5, {}, (g, u, r, x) => `名乗り: 他の味方全員の攻撃力と体力を${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
  onPlay(g, p, s) { const n = 2 * p.rank * m(s); others(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'bear', c: '#8a6a55', hat: 'band', item: 'hammer', a: '#e5484d' });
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
const COALERS = ['hinoko', 'haikaburi', 'taimatsu', 'yogan', 'bakuchiku', 'gouka', 'funka', 'hidori', 'kisho', 'dairyu'], WAVERS = ['miko', 'oago', 'kaijin'], SHADERS = ['watashi', 'karitori'];
const MKERS = ['zenmai', 'haihin'], ITEMERS = ['hoshikuzu', 'odorite', 'inseki', 'seiza', 'ryusei', 'furashi'], RANKERS = ['noraneko', 'gakushi', 'monban', 'deshi', 'rikishi', 'yose', 'oyakata', 'soken', 'gishi', 'kensei', 'yakusha'];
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
    if (own) { g.pool[own]--; const w = fresh(g, p, own); if (p.shopUp) buff(w, p.shopUp, p.shopUp); w.fav = true; p.shop.push(w); continue; }
    const id = (best && drawId(g, 0, p.rank, not)) || drawId(g, p.rank, 0, not) || (shut.length && drawId(g, p.rank, 0, shut)) || (not && drawId(g, p.rank));
    if (!id) break;
    g.pool[id]--;
    const nu = fresh(g, p, id); if (p.shopUp) buff(nu, p.shopUp, p.shopUp);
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
  put(lg(p.burnt || 0) / 8); put(lg(ringOf(p)) / 8); put(lg(waveOf(p) + waveA(p)) / 5); put(lg(shadeA(p)) / 8); put(lg(p.itemUp || 0) / 10); put(lg((p.mkA || 0) + (p.mkH || 0)) / 10); put((p.shopUp || 0) / 6); put(lg(p.spellsAll || 0) / 8); put((p.pay || 0) / 4); put((p.nextGold || 0) / 4); put(p.skillUsed ? 1 : 0);
  put(gated(p, 1) ? 1 : 0); put(gated(p, 2) ? 1 : 0); put(lg(sa) / 10); put(lg(sh) / 10); put(f / 10); put(lg(ma) / 10); put(lg(m2) / 10);
  put(o.n / 7); put(o.mh / 40); put(o.lo / 40); put(o.hi / 40); put(o.up); put(o.mr / 6); put((p.rank - o.mr) / 3); put(o.nf / 10); put((f - o.nf) / 4); put(o.mf / 10); put((f - o.mf) / 4); put((f - o.xf) / 4); put(o.nh / 40);
  for (let r = 0; r < 6; r++) put(o.cl[r] / 7); put(Math.max(-1, Math.min(1, (p.streak || 0) / 5))); put(pr / 3); put(ended ? 1 : 0); put(p.frozen ? 1 : 0); put((p.freeBuy || 0) / 2);
  c[0] = Math.min(20, t) - 1; c[1] = p.rank - 1; c[2] = Math.min(12, gold); c[3] = BR_CAPS.indexOf(pw(p)) + 1; c[4] = p.spell && (!ended || p.frozen) ? SPELL_IDS.indexOf(p.spell) + 1 : 0; c[5] = p.plan ? RACES.indexOf(p.plan) + 1 : 0; c[6] = B.length;
  BRB.n = n; BRB.k = k; return BRB;
}
/* 場面の点数。ふつうの足し算とかけ算だけ */
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.0223395e-05],"A":[1536,4.0311594e-05],"b":[96,6.408277e-06],"P":[6144,3.0228889e-05],"S":[4608,4.9331034e-05],"sb":[64,5.5562e-06],"h":[2048,2.8001953e-05],"hb":[32,7.633595e-06],"o":[32,6.609088e-06],"ob":[1,5.18479e-06],"C0":[1280,3.852504e-05],"C1":[384,2.585284e-05],"C2":[832,1.0708945e-05],"C3":[1088,2.1439558e-05],"C4":[1280,1.2330088e-05],"C5":[448,2.1796014e-05],"C6":[512,1.8183538e-05]}, d: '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' };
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
  easy:    { name: 'イージー', wise: 0, foe: -1, each: 1, say: '相手は、のんびり遊びます。', foeIs: 'のんびり', rec: '最初はここから' },
  normal:  { name: 'ノーマル', wise: 1, foe: -1, each: 1, say: '相手がかしこくなり、弱い所をねらいます。', foeIs: 'かしこい' },
  hard:    { name: 'ハード', wise: 1, mind: { slip: .025, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、研究した勝ち方で遊びます。', foeIs: '研究した勝ち方を使う（読みちがいもする）' },
  super:   { name: 'スーパーハード', wise: 1, mind: { slip: .016, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、めったに読みちがえません。', foeIs: '研究した勝ち方を使い、めったに読みちがえない' },
  inferno: { name: 'インフェルノ', wise: 1, mind: { slip: 0, roll: 2, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、いつも最善の手をねらいます。', foeIs: 'いつも、見つけた最善の手を打つ' }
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
    p.board.slice().forEach(u => { fire(u, 'onTurnStart', g, p, u); });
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
const hireCost = (p, u) => (D[u.id].cost || COST_BUY) - (pw(p) === 'roku' && D[u.id].tier === p.rank ? 1 : 0);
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
  return s.ok && !s.ok(t) ? { err: s.ok === holds ? `${D[t.id].name}は「全種族」なので、${(s.text.match(/「[^」]+」/) || ['符'])[0]}を持てません` : 'その団員には使えません' } : { t: t };
}
/* 2回目も効くアイテム。「護符」などを付けるだけのもの、お店を替える鈴、変化の七宝は入れない */
const STACK = ['onigiri', 'toishi', 'kinotate', 'hesokuri', 'kubiwa', 'nefuda', 'ozara', 'hoshisuna', 'utsushie', 'ryuhige', 'senryo'];
const twiceOf = (p, sid) => ((p.twice || 0) >= TWICE || (sid && !STACK.includes(sid)) ? 1 : repeat(p.board, 'futago'));   // 双子星の姉妹で、今何回働くか
function runSpell(g, p, sid, t) {
  const n = twiceOf(p, sid); if (n > 1) p.twice = (p.twice || 0) + 1;
  const w = t ? (isC(t, 'kiko') ? t : null) : p.board.find(u => isC(u, 'kiko')), a0 = w ? w.atk : 0, h0 = w ? w.hp : 0;
  times(n, () => SPELLS[sid].fx(g, p, t));
  if (w && (w.atk > a0 || w.hp > h0)) { const k = bondK(p); addMk(p, Math.ceil((w.atk - a0) * k), Math.ceil((w.hp - h0) * k)); }   // 機巧の力
  if (t && sid !== 'utsushie') p.board.slice().forEach(b => { if (b.id === 'suisei' && b !== t) times(n * m(b), () => SPELLS[sid].fx(g, p, b)); });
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
/* 合体: 機巧を、舞台の機巧に重ねて1体にする。攻撃力・体力・符・力を全部足す */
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
const V_DEATH = { ootsuno: c => c.n * 3.0 * (2 + c.rg), daiseirei: c => 2 * Math.max(c.n * 5, c.sum * rate('daiseirei') / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: c => 8 * c.cf, yotaka: () => 6, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: c => 4 + c.used * 0, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 11 + 1.6 * c.mk, seikou: c => 18 + 2.4 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => c.kinds > 1 ? 4 * c.rk : 0, kafun: c => Math.min(2, c.n) * 2 * (1 + c.rg), monban: c => (c.guard + 1) * c.rk, mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * 4 * (5 + c.rg) + RGROW * (c.uses + 2 * 4), tsuta: c => Math.min(2, c.n) * 6 * (3 + c.rg), oago: c => 4 * c.wu, wakagi: c => c.n * 6 * (2 + c.rg) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.n * 10, c.sum * Math.min(COMP_MAX, rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg) + RGROW * (c.uses + c.n), eikyu: (c, u) => Math.max(c.mk, c.n ? c.sum / c.n * rate('eikyu', u) / 100 : 0), miko: c => c.ward * 1.1 * (1 + c.wu), hifuki: c => c.coal + c.fl, bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => c.n * 2.2 * c.f };
const V_PLAY = { donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => 1.5 * c.rk, kujiya: () => 3, jouki: () => 6, ibara: c => c.n ? 8 + 2 * c.rg : 0, tanemaki: c => c.end, mekiki: () => 7, shihan: c => Math.min(2, c.n) * Math.min(20, Math.max(2, c.mean * .5)), oyakata: c => c.n * 3.2 * c.rk, hokuto: c => c.used * 2, haguruma: c => (c.kiko ? 24 : 12) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 106.7 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5 };
const V_ELSE = {
  hokuto: (c, h) => 2 * (c.used + 2) * 1.5 * c.items * h,
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 3 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 4 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.ushio * 1.6 * h, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 3.0, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 4 * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: c => c.rk,
  komori: c => c.death, yose: c => c.kinds * 4.5 * c.rk, soken: c => c.guard * 3.5 * c.rk,
  okina: (c, h) => (c.end + GROW2 / GROW * RGROW * (c.uses + 1)) * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * c.f * h, yakusha: (c, h) => 6 + 1.4 * c.n * c.rk * h, kensei: (c, h) => 6 * c.rk * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 2.8 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.mean * 1.2 * h, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * rate('maneki', u) * 2.5 / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h, u) => 2.5 * c.rk * (2 + ((u && u.up) || 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * 2.8, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, kaijin: (c, h) => (c.ward + 1) * 1.3 * c.wu * h, daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 6.75 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 5.44, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * .8, karitori: (c, h) => 3 + c.n * 3.2 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * rate('tamakui', u) * 3 / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 1.8 * h, funka: c => 12 * c.cf, kisho: c => 14 * c.cf + c.blast * 4 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 6 * c.f * h + starWorth(rate('kenja', u) * c.f, c, h), suisei: (c, h) => (c.items + .5) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
const PAY_ALL = { kataribe: (x, u, p) => 2 + 2 * ringOf(p), wakagi: (x, u, p) => 12 + 6 * ringOf(p), sennen: (x, u, p) => Math.max(10, (u.atk + u.hp) * Math.min(COMP_MAX, rateOf('sennen', x, p)) / 100), ootsuno: (x, u, p) => 3.0 + ringOf(p) * 1.4, kafun: (x, u, p) => .8 * (1 + ringOf(p)), seiza: () => 1.8, furashi: () => 1.6, tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * RATE.tamakui * 3 / 100), karitori: (x, u, p) => 3.2 * shadeOf(p) };
const WARDPAY = { miko: 2.5, kaijin: 5, tsurishi: 1, daio: 3 }, BURNER = { hifuki: 1, bakuchiku: 1, hanabi: 2, sumiuri: 1, haikaburi: 1, entei: 4 };
function context(p, u) {
  const c = { n: 0, ward: 0, guard: 0, end: 0, death: 0, kinds: 0, used: p.spellsAll || 0, items: .7, up: p.shopUp || 0, mk: ((p.mkA || 0) + (p.mkH || 0)) / 2, burnt: p.burnt || 0, star: (p.itemUp || 0) / 40, f: 1 + (p.itemUp || 0) / 100, avg: [0, 3, 4, 5, 7, 8, 8][p.rank] || 3, rg: ringOf(p), cf: coalOf(p), rk: p.rank, uses: 0, pay: 0, burn: 0, top: 0, sum: 0, mean: 0, twin: 0, blast: 0, wu: WAVE + (p.wUp || 0) + (p.wA || 0) / 2, ku: SHADE + (p.kUp || 0) + (p.kA || 0) / 2, bw: bond(p, 'ushio'), bs: bond(p, 'kage'), fl: 2 * flameOf(p) * bond(p, 'homura'), coal: 2 * (1 + (p.burnt || 0) / COAL) };
  Object.keys(CLANS).forEach(k => { c[k] = 0; });
  const o = p.board.filter(x => x !== u);
  o.forEach(x => { const k = m(x); c.n++; Object.keys(CLANS).forEach(q => { if (isC(x, q)) c[q]++; }); if (x.ward) c.ward++; if (x.guard) c.guard++; if (RUSE[x.id]) c.uses += RUSE[x.id](o.length) * k; c.sum += x.atk + x.hp; c.top = Math.max(c.top, x.twin ? 0 : x.atk); c.mean += x.twin ? 0 : x.atk / Math.max(1, o.length); if (x.twin) c.twin++; if (BLAST[x.id]) c.blast += BLAST[x.id] * k; if (WARDPAY[x.id]) c.pay += WARDPAY[x.id] * k; if (BURNER[x.id]) c.burn += BURNER[x.id] * k; if (GIVER[x.id] && D[x.id].onTurnStart) c.items += .7 * k; });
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
      else if ((sid === 'onigiri' || sid === 'hoshisuna') && b.some(u => u.id === 'rikishi')) t = b.find(u => u.id === 'rikishi');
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
function dmgCap(turn) { return turn <= 3 ? 5 : turn <= 7 ? 10 : 99; }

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
  MAX_BOARD, MAX_HAND, MAX_RANK, START_HP, COST_BUY, COST_REROLL, GAIN_SELL, SHOP_SIZE, UP_COST, POOL_COPIES,
  CLANS, TRAITS, KEYWORDS, TERMS, CAPTAINS, noKw, clearKw, gated, gateDone, gateHeld, PEDDLER, settleHand, refuse, noTri, buyCost, BOSSES, capOf, LANDS, GIFTS, TALES, CHEER_MAX, SPELLS, DEFS: D, KW,
  newGame, WISE, AIM, captainChoices, startTurn, prepFight, think, netThink, preview, forecast, endShopPhase, finishGame, simulate, combat, botTurn,
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, usedOf, numsOf, coalOf, flameOf, FSTEP, FLAME, COAL, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, mayFeed, tryFeed, tryDrop, holdPlan, upOf, REST, restOf, GROW, GROW2, RMULT, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BAN_SHOP, banPay, buyFull, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, CARDS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
