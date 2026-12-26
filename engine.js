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
  mori:   'ターン終了時、+1/+1。年輪5ごとに、さらに+1/+1。',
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
  rest: { name: '土中育成', desc: '控えに置くと、毎晩、年輪を4増やし、自分の攻撃力と体力も年輪の数だけ上がる。' },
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
const SEED = 4;   // 種まき娘が控えで毎晩増やす年輪
const REST = 4;   // 土中育成: 控えの団員1人が、毎晩増やす年輪
const ringOf = p => p.ring || 0;
function ringUp(p, n) { p.ringNew = (p.ringNew || 0) + n; }
function ringIn(p) { p.ring = ringOf(p) + (p.ringNew || 0); p.ringNew = 0; }
const resters = p => p.hand.filter(u => !u.sp && D[u.id].rest);
/* 説明に出す量。r は今の年輪で、分からないとき（図鑑・相手の団員）は式で書く */
const amt = (b, g, r) => (r === undefined ? `「${b}+年輪」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + r)));
/* 年輪の半分（切り上げ）だけ増えるもの。範囲の広い力に使う */
const halfOf = r => Math.ceil(r / 2), amh = (b, g, r) => (r === undefined ? `「${b}+年輪の半分」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + halfOf(r))));
const RSTEP = 5, LEAF = 1, leafOf = p => LEAF + Math.floor(ringOf(p) / RSTEP);   // 森霊の力: 年輪10ごとに1増える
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
const RMULT = { tsuta: 3, kumanushi: 4 };   // 年輪の何倍か（書いていない団員は1倍）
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
U('tanemaki', '種まき娘', 'mori', 3, 5, 7, {}, (g, u, r) => `名乗り: 舞台にいる味方の「ターン終了時」の力を、今すぐ${g}回ずつ働かせる。控えに置くと、毎晩、年輪を${SEED * g}増やす。`, {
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
U('ootsuno', '実りの大角鹿', 'mori', 4, 5, 6, {}, (g, u, r) => `形見: 味方全員の攻撃力と体力を、ずっと${amt(2, g, r)}ずつ追加する。`, {
  onDeath(C, s) { const n = m(s) * (2 + (C.info(s).ring || 0)); C.friends(s).forEach(t => C.grow(t, n, n)); } }, { sp: 'deer', c: '#c99a66', back: 'leaves' });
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
U('wakagi', '世界樹の若木', 'mori', 5, 3, 9, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 他の味方全員の攻撃力と体力を${amt(2, g, r)}ずつ追加し、年輪を${GROW * g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = m(s) * (2 + ringOf(p)); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, GROW * m(s)); } }, { sp: 'tree', c: '#d9b27a', hat: 'halo' });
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
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.1478622e-05],"A":[1536,3.6221198e-05],"b":[96,6.006348e-06],"P":[6144,2.8473159e-05],"S":[4608,4.4656514e-05],"sb":[64,5.552538e-06],"h":[2048,2.5736564e-05],"hb":[32,7.424848e-06],"o":[32,6.573992e-06],"ob":[1,5.191198e-06],"C0":[1280,4.0069887e-05],"C1":[384,2.621662e-05],"C2":[832,1.0670797e-05],"C3":[1088,2.2923063e-05],"C4":[1280,1.2331309e-05],"C5":[448,1.9564501e-05],"C6":[512,1.516892e-05]}, d: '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' };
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
const RUSE = { mebuki: () => 1, kinoko: () => 1, kumanushi: () => 8, wakagi: n => 2 * n, kataribe: n => 2 * n, kafun: n => 2 * Math.min(2, n), tsuta: n => 6 * Math.min(2, n) };   // 年輪が1増えると、毎晩どれだけ多く育つか
const RGROW = 1.2 * GROW;
const HAKA_V = 3, ASH_V = .8;
const V_DEATH = { ootsuno: c => c.n * 1.5 * (2 + c.rg), daiseirei: c => 2 * Math.max(c.n * 5, c.sum * rate('daiseirei') / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: c => 8 * c.cf, yotaka: () => 6, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: c => 4 + c.used * 0, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 11 + 1.6 * c.mk, seikou: c => 18 + 2.4 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => c.kinds > 1 ? 4 * c.rk : 0, kafun: c => Math.min(2, c.n) * 2 * (1 + c.rg), monban: c => (c.guard + 1) * c.rk, mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * 4 * (5 + c.rg) + RGROW * (c.uses + 2 * 4), tsuta: c => Math.min(2, c.n) * 6 * (3 + c.rg), oago: c => 4 * c.wu, wakagi: c => c.n * 2 * (2 + c.rg) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.n * 10, c.sum * Math.min(COMP_MAX, rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg) + RGROW * (c.uses + c.n), eikyu: (c, u) => Math.max(c.mk, c.n ? c.sum / c.n * rate('eikyu', u) / 100 : 0), miko: c => c.ward * 1.1 * (1 + c.wu), hifuki: c => c.coal + c.fl, bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => c.n * 2.2 * c.f };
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
const PAY_ALL = { kataribe: (x, u, p) => 2 + 2 * ringOf(p), wakagi: (x, u, p) => 4 + 2 * ringOf(p), sennen: (x, u, p) => Math.max(10, (u.atk + u.hp) * Math.min(COMP_MAX, rateOf('sennen', x, p)) / 100), ootsuno: (x, u, p) => 1.5 + ringOf(p) * .7, kafun: (x, u, p) => .8 * (1 + ringOf(p)), seiza: () => 1.8, furashi: () => 1.6, tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * RATE.tamakui * 3 / 100), karitori: (x, u, p) => 3.2 * shadeOf(p) };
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
  const add = u => (u.id === 'tanemaki' ? SEED : REST) * m(u); rs.concat(sow).forEach(u => ringUp(p, add(u))); if (p.land === 'ring') ringUp(p, 1); ringIn(p);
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
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, usedOf, numsOf, coalOf, flameOf, FSTEP, FLAME, COAL, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, mayFeed, tryFeed, tryDrop, holdPlan, upOf, REST, SEED, GROW, GROW2, RMULT, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BAN_SHOP, banPay, buyFull, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, CARDS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
