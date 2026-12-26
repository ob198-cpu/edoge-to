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
  kiko:   '機巧にアイテムを使うと、上がった分だけ、お店の機巧もずっと上がる。機巧どうしは、重ねて合体できる。',
  mori:   'ターン終了時、+1/+1。年輪5ごとに、さらに+1/+1。',
  ushio:  '「護符」が割れるたび、ずっと+3/+3。',
  homura: 'これに団員を重ねると、くべる。くべるたび、さらに+2/+2。炭が3大きくなるごとに、+1/+1ずつ増える。',
  kage:   '倒れるたび、ずっと+3/+3。',
  hoshi:  '舞台に出すと、「握り飯」を1枚得る。1夜に1回、コイン1枚で「アイテム強化」+（ランク×10）%。',
  all:    'どの種族としても数え、6種族の力をすべて持つ。'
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
  burn: { name: 'くべる', desc: '団員を1人燃やして、その攻撃力と体力と符（「かばう」のほか）を、全部もらう。' },
  sumi: { name: '炭', desc: 'くべるための団員。3人くべるごとに、攻撃力と体力が1ずつ大きくなって出てくる。' },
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
  hagane:  { name: '鍛冶師ハガネ', text: '「アイテム強化」のボタンを無料で使え、星霊がいない夜も1回使える。増える割合に「お店のランク×10」%を足す。', art: { sp: 'human', c: '#e8b48c', h: '#3a2a22', item: 'hammer', hat: 'band', outfit: 1, a: '#7a4a2b' } },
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
const isC = (u, c) => D[u.id].clan === c || (D[u.id].clan === 'all' && c !== 'none');
const mates = (p, s, c) => p.board.filter(u => u !== s && isC(u, c));
/* 機巧: お店の機巧をずっと強くする */
const bondK = p => ({ 2: 1.2, 4: 1.5 }[bond(p, 'kiko')] || 1);   // 機巧の力は、4人で1.2倍、6人で1.5倍
function addMk(p, a, h) { p.mkA = (p.mkA || 0) + a; p.mkH = (p.mkH || 0) + h; p.shop.forEach(u => { if (isC(u, 'kiko')) buff(u, a, h); }); }
/* 星霊: アイテムの強化（p.itemUp %）。アイテムで上がる攻撃力と体力が、その分だけ大きくなる（端数は切り上げ） */
const upItem = (p, n) => Math.ceil(n * (100 + ((p && p.itemUp) || 0)) / 100);
const itemText = (sid, p) => (p && p.itemUp ? SPELLS[sid].text.replace(/\+(\d+)/g, (_, n) => '+' + upItem(p, +n)) : SPELLS[sid].text);
function addItemUp(p, n) { p.itemUp = (p.itemUp || 0) + n; }
const STAR_PCT = 10, smithOf = p => (pw(p) === 'hagane' ? HAGANE * p.rank : 0);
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
  return { a: f.atk + k, h: f.hp + k, kw: KW.filter(q => f[q] && q !== 'guard' && !s[q]) };
}
function burn(g, p, s, f) {
  const b = burnPlan(p, f, s); toPool(g, f); buff(s, b.a, b.h); b.kw.forEach(q => { s[q] = true; });
  if (p.isHuman) (p.fire = p.fire || []).push({ uid: f.uid, id: f.id, to: s.uid, a: b.a, h: b.h });
  fire(f, 'onBurned', g, p, f, s);
  p.board.slice().forEach(b => fire(b, 'onBurn', g, p, b, s));
  p.burnt = (p.burnt || 0) + 1;
}
function feed(g, p, zone, i, uid) {   // 控えか舞台の団員を、舞台の焔族に重ねて燃やす
  const L = zone === 'board' ? p.board : p.hand, f = L[i], t = p.board.find(u => u.uid === uid);
  if (!f || !t) return '団員がいません';
  if (!canBurn(f, t)) return 'くべられるのは、舞台の焔族に重ねたときだけです';
  if (f.reward) return '「極」は、先に舞台に出すとごほうびがもらえます。くべるのは、そのあとにしてください。';
  L.splice(i, 1); burn(g, p, t, f); return null;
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
U('sumi', '炭', 'none', 1, 1, 1, {}, (g, u, r, x) => '焔族に重ねて、くべるための団員。売るとコインを1枚もらえる。' + (g > 1 ? '' : 'もとは攻撃1・体力1で、3人くべるごとに、どちらも1ずつ増えて出てくる。' + (x && x.noTri ? '' : '3人そろうと「極」になる。')), { token: true }, { sp: 'flame', c: '#4a4048' });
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
  onPlay(g, p, s) { const i = p.board.indexOf(s); (m(s) > 1 ? [p.board[i - 1], p.board[i + 1]] : [p.board[i - 1]]).filter(Boolean).forEach(u => { u.ward = true; }); } }, { sp: 'seal', c: '#8fb0c4', hat: 'top', item: 'book', a: '#3a8ec0' });
U('amimoto', '網元の見習い', 'ushio', 2, 4, 4, {}, g => `売ると、舞台でいちばん多い種族の団員（お店のランクまで）を${g}人、控えに加える。形見: 「護符」が割れて増える量を、ずっと+${g}/+${g}。`, {
  onSold(g, p, s) { times(m(s), () => gainMain(g, p)); checkTriple(g, p); },
  onDeath(C, s) { C.wave(s, m(s)); } }, { sp: 'fish', c: '#6cc0ea', item: 'net' });
U('taimatsu', 'たいまつ持ち', 'homura', 2, 3, 4, {}, (g, u, r, x) => `戦闘開始時: ${blastT(x, g)}。`, {
  onCombatStart(C, s) { C.blast(s, m(s) * C.nums(s).coal); } }, { sp: 'imp', c: '#f08a5a', item: 'torch' });
U('haikaburi', '灰かぶりの闘士', 'homura', 1, 3, 4, {}, (g, u, r, x) => `ターン開始時: 偶数の夜だけ、「炭」を${g}つ、控えに加える。味方がくべるたび、自分の攻撃力と体力を${amx(x, g, 'coal', { half: 1 })}ずつ追加する。`, {
  onTurnStart(g, p, s) { if (g.turn % 2 === 0) times(m(s), () => giveCoal(g, p)); },
  onBurn(g, p, s) { const n = m(s) * halfOf(coalOf(p)); buff(s, n, n); } }, { sp: 'human', c: '#e2b48f', h: '#7a7a85', hat: 'band', outfit: 1, a: '#e0622f', e: 'angry' });
U('hibana', '火花散らし', 'homura', 2, 3, 4, {}, g => `くべられると、コインを${2 * g}枚もらえる。`, {
  onBurned(g, p, s) { p.gold += 2 * m(s); } }, { sp: 'flame', c: '#ff7a45', hat: 'band', a: '#ffe27a' });
U('hakamori', '墓守りフクロウ', 'kage', 2, 2, 2, {}, g => `形見: 影が倒れて増える量を、ずっと攻撃力+${g}。`, {
  onDeath(C, s) { C.shade(s, m(s), 0); } }, { sp: 'owl', c: '#7f72a8', item: 'lantern' });
U('tozoku', '月夜の盗賊', 'kage', 2, 3, 3, { venom: 1 }, g => `敵を倒すたび、次の夜のコイン+1枚（1夜に${2 * g}枚まで）。`, {
  onKill(C, s) { C.loot(s); } }, { sp: 'raccoon', c: '#9a90b5', hat: 'hood', a: '#4a3f6b' });
U('kagefumi', '影踏み童子', 'kage', 2, 3, 3, {}, g => `形見: 1/1「腐食」の「人魂」を${2 * g}体出す。`, {
  onDeath(C, s) { times(2 * m(s), () => C.summon(s.side, s.idx, 'hitodama', false)); } }, { sp: 'human', c: '#d9cfe8', h: '#3a2f55', outfit: 1, a: '#6f55ad', e: 'happy' });
U('deshi', '星読みの弟子', 'hoshi', 2, 3, 3, {}, (g, u, r, x) => `アイテムを3枚使うたび、「アイテム強化」+${x ? 5 * g * x.rank : `（お店のランク×${5 * g}）`}%。`, {
  onSpell(g, p, s) { if (p.spellsAll % 3 === 0) addItemUp(p, 5 * p.rank * m(s)); } }, { sp: 'human', c: '#f3d9b8', h: '#4a5fa8', hat: 'witch', item: 'book', outfit: 1, a: '#4a5fa8' });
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
  onPlay(g, p, s) { const t = p.board[p.board.indexOf(s) + 1]; if (t) { buff(t, m(s) * (3 + ringOf(p)), m(s) * (5 + ringOf(p))); t.guard = true; } } }, { sp: 'frog', c: '#7fc46f', item: 'spear', back: 'leaves' });
U('tanemaki', '種まき娘', 'mori', 3, 5, 7, {}, (g, u, r) => `名乗り: 舞台にいる味方の「ターン終了時」の力を、今すぐ${g}回ずつ働かせる。控えに置くと、毎晩、年輪を${SEED * g}増やす。`, {
  onPlay(g, p, s) { times(m(s), () => endAll(g, p, s)); } }, { sp: 'human', c: '#f3d6b8', h: '#6a9a3a', hat: 'flower', item: 'scroll', outfit: 1, a: '#5d9c5c' });
U('tsurishi', '深みの釣り師', 'ushio', 3, 6, 7, {}, g => `味方の「護符」が割れるたび、次の夜のコイン+1枚（1夜に${4 * g}枚まで）。`, {
  onAllyWardLost(C, s) { C.loot(s, 4); } }, { sp: 'cat', c: '#b9c9d6', hat: 'kasa', item: 'rod' });
U('miko', '潮呼びの巫女', 'ushio', 3, 5, 6, {}, (g, u, r, x) => `ターン終了時: 「護符」を持つ味方全員の${wvx(x, g, { b: 1 })}`, {
  onTurnEnd(g, p, s) { p.board.forEach(u => { if (u.ward) buff(u, m(s) * (1 + waveA(p)), m(s) * (1 + waveOf(p))); }); } }, { sp: 'mer', c: '#f3d6c6', h: '#3a8ec0', item: 'staff', a: '#bfeaff' });
U('odoriko', '渦潮の踊り子', 'ushio', 3, 3, 5, { ward: 1 }, g => `ターン終了時: 「護符」が割れて増える量を、ずっと+${g}/+${g}。`, {
  onTurnEnd(g, p, s) { p.wUp = (p.wUp || 0) + m(s); } }, { sp: 'octo', c: '#e58fb8', item: 'fan' });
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
U('rikishi', '大食い力士', 'all', 3, 2, 4, { guard: 1 }, (g, u, r, x) => `これにアイテムを使うたび、さらに攻撃力と体力を${amx(x, g, 'rank')}ずつ追加する。`, {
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
  onTurnStart(g, p, s) { let n = 2 * m(s); p.board.forEach(u => { if (n && !u.ward) { u.ward = true; n--; } }); } }, { sp: 'mer', c: '#f3d6c6', h: '#c05a9a', hat: 'shellhat', item: 'coin' });
U('ooname', '大波乗り', 'ushio', 4, 5, 7, {}, g => `形見: 「護符」のない味方${2 * g}人に「護符」を付ける（左から順に）。`, {
  onDeath(C, s) { C.friends(s).filter(u => !u.ward).slice(0, 2 * m(s)).forEach(u => C.give(u, 'ward')); } }, { sp: 'whale', c: '#5f9fd0', back: 'bubbles' });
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
U('banto', '大店の番頭', 'ushio', 5, 7, 9, { ward: 1 }, g => `名乗り: 「護符」が割れて増える量を、ずっと+${6 * g}/+${6 * g}。`, {
  onPlay(g, p, s) { p.wUp = (p.wUp || 0) + 6 * m(s); } }, { sp: 'seal', c: '#b0c4d4', hat: 'top', item: 'coin', a: '#ffd24a' });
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
U('kensei', '白銀の剣聖', 'all', 5, 5, 5, { twin: 1 }, (g, u, r, x) => `味方が攻撃するたび、自分の攻撃力と体力を、ずっと${amx(x, g, 'rank', { t: 2 })}ずつ追加する。`, {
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
  kinotate:  { name: '木の盾', cost: 1, rank: 1, target: 'ally', text: '団員1人に体力+1と「かばう」を与える。', fx(g, p, t) { buff(t, 0, upItem(p, 1)); t.guard = true; } },
  hesokuri:  { name: 'へそくり', cost: 1, rank: 1, target: null, text: '次の夜、コインを2枚多くもらえる。', fx(g, p) { p.nextGold += 2; } },
  omamori:   { name: 'お守り札', cost: 3, rank: 2, target: 'ally', text: '団員1人に「護符」を与える。', fx(g, p, t) { t.ward = true; } },
  kubiwa:    { name: '番犬の首輪', cost: 1, rank: 2, target: 'ally', text: '団員1人に体力+3と「かばう」を与える。', fx(g, p, t) { buff(t, 0, upItem(p, 3)); t.guard = true; } },
  yobisuzu:  { name: '呼び込みの鈴', cost: 2, rank: 2, target: null, text: 'お店の団員を入れ替える。舞台でいちばん多い種族だけが並ぶ。', fx(g, p) {
    const c = mainClan(p), L = BUYABLE.filter(id => D[id].clan !== c && c); rollShop(g, p, false, true, L); } },
  nefuda:    { name: '値札はがし', cost: 2, rank: 2, target: null, text: '今夜、次に雇う団員1人が無料になる。', fx(g, p) { p.freeBuy++; } },
  ozara:     { name: '宴の大皿', cost: 2, rank: 2, target: null, text: '味方全員に+1/+1。', fx(g, p) { p.board.forEach(u => buff(u, upItem(p, 1), upItem(p, 1))); } },
  hoshisuna: { name: '星の砂', cost: 2, rank: 3, target: 'ally', text: '団員1人に+4/+4。', fx(g, p, t) { buff(t, upItem(p, 4), upItem(p, 4)); } },
  shippo:    { name: '変化の七宝', cost: 4, rank: 3, target: null, text: 'ランダムな7つのアイテムから1つを選ぶと、そのアイテムに変化する（お店のランクまで）。', fx(g, p) { offerItems(g, p); } },
  hane:      { name: '火鳥の羽', cost: 3, rank: 4, target: 'ally', text: '団員1人に「怨恨」を与える。', fx(g, p, t) { t.revive = true; } },
  utsushie:  { name: '写し絵', cost: 5, rank: 4, target: 'ally', text: '選んだ団員と同じ団員を1人、控えに加える（「極」は選べない）。',
    ok(t) { return !t.golden && (!D[t.id].token || t.id === 'sumi'); },
    fx(g, p, t) { if (g.pool[t.id] > 0) g.pool[t.id]--; take(g, p, fresh(g, p, t.id)); checkTriple(g, p); } },
  ryuhige:   { name: '龍のひげ', cost: 3, rank: 4, target: 'ally', text: '団員1人に+10/+10。', fx(g, p, t) { buff(t, upItem(p, 10), upItem(p, 10)); } },
  waraji:    { name: '疾風の草鞋', cost: 3, rank: 5, target: 'ally', text: '団員1人に「連撃」を与える。', fx(g, p, t) { t.twin = true; } },
  dokubin:   { name: '腐食の小瓶', cost: 4, rank: 5, target: 'ally', text: '団員1人に「腐食」を与える。', fx(g, p, t) { t.venom = true; } },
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
  const L = SPELL_IDS.filter(id => id !== 'shippo' && SPELLS[id].rank <= Math.max(2, p.rank) && !gateHeld(p, id)), o = [];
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
const fromLeft = (C, side, k, n, self) => C.side(side).filter(u => u !== self && !u[k] && u.hp > 0).slice(0, n).forEach(u => C.give(u, k));   // 左から順に、まだ持っていない n人へ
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
    give(u, k) { if (!u[k]) { u[k] = true; if (k === 'ward') u.had = true; if (log) buffs.push({ uid: u.uid, kw: k, by: actBy() }); } },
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
  [0, 1].forEach(si => { const u = info[si].land === 'meteor' && sides[si].units.slice().reverse().find(x => !x.twin); if (u) { ev({ t: 'say', side: si, land: 'meteor', pops: [] }); C.give(u, 'twin'); settle(); } });
  // 団長の戦闘開始効果
  [[opts.capA, opts.rankA], [opts.capB, opts.rankB]].forEach((x, si) => {
    const cap = x[0], rank = x[1] || 1, us = sides[si].units;
    if (!us.length) return;
    if (cap === 'raiden') fromLeft(C, si, 'ward', 1);
    if (cap === 'dai') us.slice().forEach(u => C.buff(u, 0, rank * 3));
    if (cap === 'kagari') sides[1 - si].units.filter(live).forEach(t => deal(t, rank + 1, null));
    if (hits.length || buffs.length) { ev({ t: 'cap', side: si }); settle(); }
    if (BOSSES[cap]) {   // 物語のボスの力
      const them = sides[1 - si].units.filter(live), show = (pops, f) => { ev({ t: 'say', side: si, boss: cap, pops: pops }); f(); settle(); ev({ t: 'sync', boards: log ? snap() : null }); }, last = us[us.length - 1];
      if (cap === 'eikyu') show([], () => { C.give(last, 'guard'); C.give(last, 'ward'); });
      if (cap === 'kenja') { const u = us.find(x => !x.twin); if (u) show([], () => C.give(u, 'twin')); }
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
function randomSpell(g, maxRank, p) { const L = []; SPELL_IDS.forEach(id => { const d = maxRank - SPELLS[id].rank; if (d >= 0 && !(p && gateHeld(p, id))) times(d <= 1 ? 3 : d === 2 ? 2 : 1, () => L.push(id)); }); return pick(g, L); }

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
      board: [], hand: [], shop: [], spell: null, frozen: false, freeRerolls: 0, freeBuy: 0, nextGold: 0, spellsCast: 0, skillUsed: false,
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
  put(lg(p.burnt || 0) / 8); put(lg(ringOf(p)) / 8); put((waveOf(p) + waveA(p)) / 20); put(lg(shadeA(p)) / 8); put(lg(p.itemUp || 0) / 10); put(lg((p.mkA || 0) + (p.mkH || 0)) / 10); put((p.shopUp || 0) / 6); put(lg(p.spellsAll || 0) / 8); put((p.pay || 0) / 4); put((p.nextGold || 0) / 4); put(p.skillUsed ? 1 : 0);
  put(gated(p, 1) ? 1 : 0); put(gated(p, 2) ? 1 : 0); put(lg(sa) / 10); put(lg(sh) / 10); put(f / 10); put(lg(ma) / 10); put(lg(m2) / 10);
  put(o.n / 7); put(o.mh / 40); put(o.lo / 40); put(o.hi / 40); put(o.up); put(o.mr / 6); put((p.rank - o.mr) / 3); put(o.nf / 10); put((f - o.nf) / 4); put(o.mf / 10); put((f - o.mf) / 4); put((f - o.xf) / 4); put(o.nh / 40);
  for (let r = 0; r < 6; r++) put(o.cl[r] / 7); put(Math.max(-1, Math.min(1, (p.streak || 0) / 5))); put(pr / 3); put(ended ? 1 : 0); put(p.frozen ? 1 : 0); put((p.freeBuy || 0) / 2);
  c[0] = Math.min(20, t) - 1; c[1] = p.rank - 1; c[2] = Math.min(12, gold); c[3] = BR_CAPS.indexOf(pw(p)) + 1; c[4] = p.spell && (!ended || p.frozen) ? SPELL_IDS.indexOf(p.spell) + 1 : 0; c[5] = p.plan ? RACES.indexOf(p.plan) + 1 : 0; c[6] = B.length;
  BRB.n = n; BRB.k = k; return BRB;
}
/* 場面の点数。ふつうの足し算とかけ算だけ */
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.516831e-05],"A":[1536,3.721305e-05],"b":[96,5.360271e-06],"P":[6144,2.7068697e-05],"S":[4608,4.0385449e-05],"sb":[64,5.400861e-06],"h":[2048,2.5621509e-05],"hb":[32,7.303995e-06],"o":[32,6.975005e-06],"ob":[1,5.200964e-06],"C0":[1280,3.6297189e-05],"C1":[384,2.4669942e-05],"C2":[832,1.165746e-05],"C3":[1088,2.0055239e-05],"C4":[1280,1.260506e-05],"C5":[448,1.6173284e-05],"C6":[512,1.4469131e-05]}, d: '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' };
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
  const L = [['sell', u.uid]], h = hearth(p, u); if (h && canBurn(u, h)) L.push(['burn', u.uid, h.uid]);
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
    if (he && canBurn(u, he) && !u.reward) L.push(['feed', u.uid, he.uid]); if (isC(u, 'kiko')) { const t = hostOf(p, u); if (t) L.push(['join', u.uid, t.uid]); }
  });
  if (!buyFull(p)) p.shop.forEach(u => {
    const c = buyCost(p, u), key = 's' + u.id + u.atk + '/' + u.hp; if (seen[key]) return; seen[key] = 1;
    const own = !far || !far(u) || p.board.concat(p.hand).filter(x => x.id === u.id && !x.golden).length > 1; if (own) free.forEach(f => { if (p.gold + (f && f[0] === 'sell' ? 1 : 0) >= c) L.push(['hire', u.uid, 'play', f]); }); if (p.gold < c) return;
    if (max && own) L.push(['hire', u.uid, 'keep', null]); if (he && canBurn(u, he)) L.push(['hire', u.uid, 'feed', null, he.uid]); if (isC(u, 'kiko')) { const t = hostOf(p, u); if (t) L.push(['hire', u.uid, 'join', null, t.uid]); }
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
/* 難易度: 禁止カードの枚数と、相手の賢さ */
const LEVELS = {   // cards: 禁止カードの枚数。wise: かしこい相手。mind: 対戦から学んだ頭を使う（slip: 読みちがい、roll: 引き直しを試す回数、swap: 入れ替えを試す人数、love: 受け持ちの種族を集める気持ち、pace: 夜が進むほど、たくさん集める）。foe: 第3夜から、相手がもらうコインの増減。each: 何夜ごとか
  easy:    { name: 'イージー', cards: 0, wise: 0, foe: -1, each: 1, say: '相手は、のんびり遊びます。', foeIs: 'のんびり', rec: '最初はここから' },
  normal:  { name: 'ノーマル', cards: 0, wise: 1, foe: -1, each: 1, say: '相手がかしこくなり、弱い所をねらいます。', foeIs: 'かしこい' },
  hard:    { name: 'ハード', cards: 1, wise: 1, mind: { slip: .03, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、研究した勝ち方で遊びます。', foeIs: '研究した勝ち方を使う（読みちがいもする）' },
  super:   { name: 'スーパーハード', cards: 2, wise: 1, mind: { slip: .015, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、めったに読みちがえません。', foeIs: '研究した勝ち方を使い、めったに読みちがえない' },
  inferno: { name: 'インフェルノ', cards: 3, wise: 1, mind: { slip: 0, roll: 2, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、いつも最善の手をねらいます。', foeIs: 'いつも、見つけた最善の手を打つ' }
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
    p.board.concat(p.hand).forEach(u => { if (u.comp) u.comp = 0; if (u.upN) { u.upN = 0; u.up = (u.up || 0) + 1; } }); p.nextGold = 0; p.spellsCast = 0; p.twice = 0; p.lastTriple = null; p.kinds = {}; p.ended = false; p.skillUsed = false; p.freeBuy = 0; p.night = g.turn;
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
      KW.forEach(k => { if (u[k]) gold[k] = true; });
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
  return s.ok && !s.ok(t) ? { err: 'その団員には使えません' } : { t: t };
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
  t.atk += u.atk; t.hp += u.hp; KW.forEach(k => { if (u[k]) t[k] = true; }); if ((u.up || 0) > (t.up || 0)) t.up = u.up; if (u.upN) t.upN = 1;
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

const HAGANE = 10;   // 鍛冶師ハガネが増やすアイテム強化（お店のランクの何倍%か）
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
const HAKA_V = 3, ASH_V = .4;
const V_DEATH = { ootsuno: c => c.n * 1.5 * (2 + c.rg), daiseirei: c => 2 * Math.max(c.n * 5, c.sum * rate('daiseirei') / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: c => 8 * c.cf, yotaka: () => 6, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: c => 4 + c.used * 0, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 11 + 1.6 * c.mk, seikou: c => 18 + 2.4 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => c.kinds > 1 ? 4 * c.rk : 0, kafun: c => Math.min(2, c.n) * 2 * (1 + c.rg), monban: c => (c.guard + 1) * c.rk, mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * 4 * (5 + c.rg) + RGROW * (c.uses + 2 * 4), tsuta: c => Math.min(2, c.n) * 6 * (3 + c.rg), oago: c => 4 * c.wu, wakagi: c => c.n * 2 * (2 + c.rg) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.n * 10, c.sum * Math.min(COMP_MAX, rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg) + RGROW * (c.uses + c.n), eikyu: (c, u) => Math.max(c.mk, c.n ? c.sum / c.n * rate('eikyu', u) / 100 : 0), miko: c => c.ward * 1.1 * (1 + c.wu), hifuki: c => c.coal + c.fl, bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => c.n * 2.2 * c.f };
const V_PLAY = { donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => 1.5 * c.rk, kujiya: () => 3, jouki: () => 6, ibara: c => c.n ? 8 + 2 * c.rg : 0, tanemaki: c => c.end, mekiki: () => 7, shihan: c => Math.min(2, c.n) * Math.min(20, Math.max(2, c.mean * .5)), oyakata: c => c.n * 3.2 * c.rk, hokuto: c => c.used * 2, haguruma: c => (c.kiko ? 24 : 12) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 8 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5 };
const V_ELSE = {
  hokuto: (c, h) => 2 * (c.used + 2) * 1.5 * c.items * h,
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 3 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 4 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.ushio * 1.6 * h, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 3.0, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 4 * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: c => c.rk,
  komori: c => c.death, yose: c => c.kinds * 4.5 * c.rk, soken: c => c.guard * 3.5 * c.rk,
  okina: (c, h) => (c.end + GROW2 / GROW * RGROW * (c.uses + 1)) * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * c.f * h, yakusha: (c, h) => 6 + 1.4 * c.n * c.rk * h, kensei: (c, h) => 6 * c.rk * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 2.8 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.mean * 1.2 * h, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * rate('maneki', u) * 2.5 / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h, u) => 2.5 * c.rk * (2 + ((u && u.up) || 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * .7, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, kaijin: (c, h) => (c.ward + 1) * 1.3 * c.wu * h, daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 6.75 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 5.44, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * .8, karitori: (c, h) => 3 + c.n * 3.2 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * rate('tamakui', u) * 3 / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 1.8 * h, funka: c => 12 * c.cf, kisho: c => 14 * c.cf + c.blast * 4 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 6 * c.f * h + starWorth(rate('kenja', u) * c.f, c, h), suisei: (c, h) => (c.items + .5) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
const PAY_ALL = { kataribe: (x, u, p) => 2 + 2 * ringOf(p), wakagi: (x, u, p) => 4 + 2 * ringOf(p), sennen: (x, u, p) => Math.max(10, (u.atk + u.hp) * Math.min(COMP_MAX, rateOf('sennen', x, p)) / 100), ootsuno: (x, u, p) => 1.5 + ringOf(p) * .7, kafun: (x, u, p) => .8 * (1 + ringOf(p)), seiza: () => 1.8, furashi: () => 1.6, tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * RATE.tamakui * 3 / 100), karitori: (x, u, p) => 3.2 * shadeOf(p) };
const WARDPAY = { miko: 2.5, kaijin: 5, tsurishi: 1, daio: 3 }, BURNER = { hifuki: 1, bakuchiku: 1, hanabi: 2, sumiuri: 1, haikaburi: 1, entei: 4 };
function context(p, u) {
  const c = { n: 0, ward: 0, guard: 0, end: 0, death: 0, kinds: 0, used: p.spellsAll || 0, items: .7, up: p.shopUp || 0, mk: ((p.mkA || 0) + (p.mkH || 0)) / 2, burnt: p.burnt || 0, star: (p.itemUp || 0) / 40, f: 1 + (p.itemUp || 0) / 100, avg: [0, 3, 4, 5, 7, 8, 8][p.rank] || 3, rg: ringOf(p), cf: coalOf(p), rk: p.rank, uses: 0, pay: 0, burn: 0, top: 0, sum: 0, mean: 0, twin: 0, blast: 0, wu: WAVE + (p.wUp || 0) + (p.wA || 0) / 2, ku: SHADE + (p.kUp || 0) + (p.kA || 0) / 2, bw: bond(p, 'ushio'), bs: bond(p, 'kage'), fl: 2 * flameOf(p) * bond(p, 'homura'), coal: 2 * (1 + (p.burnt || 0) / COAL) };
  Object.keys(CLANS).forEach(k => { c[k] = 0; });
  const o = p.board.filter(x => x !== u);
  o.forEach(x => { const k = m(x); c.n++; Object.keys(CLANS).forEach(q => { if (isC(x, q)) c[q]++; }); if (x.ward) c.ward++; if (x.guard) c.guard++; if (RUSE[x.id]) c.uses += RUSE[x.id](o.length) * k; c.sum += x.atk + x.hp; c.top = Math.max(c.top, x.twin ? 0 : x.atk); c.mean += x.twin ? 0 : x.atk / Math.max(1, o.length); if (x.twin) c.twin++; if (BLAST[x.id]) c.blast += BLAST[x.id] * k; if (WARDPAY[x.id]) c.pay += WARDPAY[x.id] * k; if (BURNER[x.id]) c.burn += BURNER[x.id] * k; if (GIVER[x.id] && D[x.id].onTurnStart) c.items += .7 * k; });
  c.pay *= c.wu / WAVE; RACES.forEach(k => { if (c[k]) c.kinds++; }); if (c.homura) c.burn += c.n > 5 ? 1.5 : .5;   // 控えの団員も、くべていく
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
      if (sid === 'kubiwa' || sid === 'kinotate') t = best(u => u.hp, u => !u.guard);
      else if (sid === 'omamori') t = best(u => u.atk, u => !u.ward);
      else if (sid === 'hane') t = best(u => u.atk, u => !u.revive);
      else if (sid === 'waraji') t = best(u => u.atk, u => !u.twin);
      else if (sid === 'dokubin') t = best(u => (u.twin ? 50 : 0) + (u.cleave ? 30 : 0) + u.hp - u.atk, u => !u.venom);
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
    if (!p.board[w].reward && unitValue(p.board[w], p) < v * 1.2) { const h2 = hearth(p, p.board[w]); if (h2 && !canJoin(p.board[w], h2)) feed(g, p, 'board', w, h2.uid); else sell(g, p, w); return true; }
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
    const fb = hu.find(u => D[u.id].onBurned && spareUnit(p, u)), fh = fb && hearth(p); if (fh && canBurn(fb, fh) && feedGain(p, fb, fh) > unitValue(fb, p) + 4) { feed(g, p, 'hand', p.hand.indexOf(fb), fh.uid); continue; }   // 燃やすと得をする団員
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
    const weak = p.board[wi], fo = !weak.reward && hearth(p, weak), fg = fo && !canJoin(weak, fo) ? feedGain(p, weak, fo) : 0;   // 売る代わりに、焔族にくべる
    if (!keepPair && unitValue(best, p) + Math.max(churn(p, best), p.thrift ? 0 : fg) > unitValue(weak, p) + (p.wise ? WZ(p).swap + WZ(p).swapK * Math.abs(unitValue(weak, p)) : 2)) { if (fg && !p.thrift) feed(g, p, 'board', wi, fo.uid); else sell(g, p, wi); play(g, p, p.hand.indexOf(best), botPos(p, best)); continue; }
    const f = hu.filter(u => spareUnit(p, u)).sort((x, y) => x.atk + x.hp - y.atk - y.hp)[0], ft = f && hearth(p);   // 出番のない団員は、くべる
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
  else if (spareUnit(p, u)) { const he = hearth(p); if (he && canBurn(u, he)) { const f = feedGain(p, u, he); if (f > w.feed) gain = Math.max(gain, w.buy + f * .1); } }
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
  const none = k => p.board.reduce((x, u) => (u[k] ? x : Math.max(x, u.atk)), 0);
  const v = { waraji: 6 + none('twin') * .4, hane: 4 + none('revive') * .3, dokubin: 5, omamori: 4 + none('ward') * .3, utsushie: p.board.some(u => !u.golden && !D[u.id].token && ownedCount(p, u.id) >= 2) ? 24 : 5, hesokuri: 3, nefuda: 3, yobisuzu: 1, shippo: 8 }[sid] || 0;
  return Math.max(v, itemWorth(null, p, sid));
}
/* 舞台に出番のない控えの団員は、売ってコインにする */
function wiseClear(g, p) {
  const w = WZ(p); if (p.board.length < boardMax(p)) return;
  const weak = wiseWeak(p);
  for (let i = p.hand.length - 1; i >= 0; i--) { const u = p.hand[i]; if (!isUnit(u) || u.id === 'sumi' || !spareUnit(p, u) || holdRing(p, u) || skyHold(p, u) || D[u.id].rest || canJoinAny(p, u)) continue; const h = hearth(p); if (h && canBurn(u, h)) continue; if (unitValue(u, p) < weak + w.swap + w.swapK * Math.abs(weak) + w.clear) sellHand(g, p, i); }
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
        const he = full && oc < 2 && spareUnit(p, u) && hearth(p), fu = he && canBurn(u, he) ? feedGain(p, u, he) : 0;   // くべるために雇う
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
  CLANS, TRAITS, KEYWORDS, TERMS, CAPTAINS, gated, gateDone, gateHeld, PEDDLER, settleHand, refuse, noTri, buyCost, BOSSES, capOf, LANDS, GIFTS, TALES, CHEER_MAX, SPELLS, DEFS: D, KW,
  newGame, WISE, AIM, captainChoices, startTurn, prepFight, think, netThink, preview, forecast, endShopPhase, finishGame, simulate, combat, botTurn,
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, usedOf, numsOf, coalOf, flameOf, FSTEP, FLAME, COAL, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, tryFeed, tryDrop, holdPlan, upOf, REST, SEED, GROW, GROW2, RMULT, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BAN_SHOP, banPay, buyFull, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
