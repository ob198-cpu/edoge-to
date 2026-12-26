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
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 5, { ward: 1 }, g => `ターン終了時: 「護符」が割れて増える量を、ずっと+${5 * g}/+${5 * g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + 5 * m(s); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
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
U('banto', '大店の番頭', 'ushio', 5, 7, 9, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${120 * g}/+${120 * g}。`, {
  onPlay(g, p, s) { p.wUp = (p.wUp || 0) + 120 * m(s); } }, { sp: 'seal', c: '#b0c4d4', hat: 'top', item: 'coin', a: '#ffd24a' });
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
const BAN_RANK = 5, BAN_BUY = 2, BAN_PAY = { item: 2, clan: 2, buy: 2 };
const banMore = k => `代わりに、毎晩のコインが${BAN_PAY[k]}枚多い。`;
const BANS = {
  captain: { name: '団長の力', text: '団長の力が働かない。代わりに、体力50で始める。' },
  item:    { name: 'アイテム', text: 'アイテムが並ばず、もらうこともできない。' + banMore('item') },
  reroll:  { name: '入れ替え', text: 'お店を入れ替えられない。代わりに、団員が1人多く並ぶ。' },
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
  { land: 'parts',  clans: ['kiko', 'ushio', 'hoshi'],   foes: ['hagane', 'dai'],    boss: 'eikyu',     gift: 'kagi',  hp: 30, bossHp: 26, foe: -5, each: 2 },
  { land: 'tide',   clans: ['ushio', 'homura', 'mori'],  foes: ['zeni', 'raiden'],   boss: 'daio',      gift: 'kobin', hp: 30, bossHp: 30, foe: -2, each: 1 },
  { land: 'spark',  clans: ['homura', 'kiko', 'kage'],   foes: ['kagari', 'mari'],   boss: 'entei',     gift: 'tane',  hp: 30, bossHp: 32, foe: -3, each: 2 },
  { land: 'meteor', clans: ['hoshi', 'kage', 'mori'],    foes: ['roku', 'tsumugi'],  boss: 'kenja',     gift: 'hoshi', hp: 30, bossHp: 30, foe: -4, each: 2 },
  { land: 'shade',  clans: ['kage', 'homura', 'hoshi'],  foes: ['kiri', 'yami'],     boss: 'tamakui',   gift: 'suzu',  hp: 30, bossHp: 42, foe: -3, each: 2 },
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
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.4602496e-05],"A":[1536,3.7622303e-05],"b":[96,5.274514e-06],"P":[6144,2.6975005e-05],"S":[4608,4.0855434e-05],"sb":[64,5.478683e-06],"h":[2048,2.5892514e-05],"hb":[32,7.301248e-06],"o":[32,7.027802e-06],"ob":[1,5.201575e-06],"C0":[1280,3.6131474e-05],"C1":[384,2.4664754e-05],"C2":[832,1.1686148e-05],"C3":[1088,2.0744652e-05],"C4":[1280,1.2689596e-05],"C5":[448,1.6601459e-05],"C6":[512,1.4161809e-05]}, d: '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' };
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
  hard:    { name: 'ハード', wise: 1, mind: { slip: .03, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、研究した勝ち方で遊びます。', foeIs: '研究した勝ち方を使う（読みちがいもする）' },
  super:   { name: 'スーパーハード', wise: 1, mind: { slip: .015, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、めったに読みちがえません。', foeIs: '研究した勝ち方を使い、めったに読みちがえない' },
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
const V_PLAY = { donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => 1.5 * c.rk, kujiya: () => 3, jouki: () => 6, ibara: c => c.n ? 8 + 2 * c.rg : 0, tanemaki: c => c.end, mekiki: () => 7, shihan: c => Math.min(2, c.n) * Math.min(20, Math.max(2, c.mean * .5)), oyakata: c => c.n * 3.2 * c.rk, hokuto: c => c.used * 2, haguruma: c => (c.kiko ? 24 : 12) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 160.0 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5 };
const V_ELSE = {
  hokuto: (c, h) => 2 * (c.used + 2) * 1.5 * c.items * h,
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 3 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 4 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.ushio * 1.6 * h, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 3.0, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 4 * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: c => c.rk,
  komori: c => c.death, yose: c => c.kinds * 4.5 * c.rk, soken: c => c.guard * 3.5 * c.rk,
  okina: (c, h) => (c.end + GROW2 / GROW * RGROW * (c.uses + 1)) * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * c.f * h, yakusha: (c, h) => 6 + 1.4 * c.n * c.rk * h, kensei: (c, h) => 6 * c.rk * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 2.8 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.mean * 1.2 * h, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * rate('maneki', u) * 2.5 / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h, u) => 2.5 * c.rk * (2 + ((u && u.up) || 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * 3.5, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, kaijin: (c, h) => (c.ward + 1) * 1.3 * c.wu * h, daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 6.75 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 5.44, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * .8, karitori: (c, h) => 3 + c.n * 3.2 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * rate('tamakui', u) * 3 / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 1.8 * h, funka: c => 12 * c.cf, kisho: c => 14 * c.cf + c.blast * 4 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 6 * c.f * h + starWorth(rate('kenja', u) * c.f, c, h), suisei: (c, h) => (c.items + .5) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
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
