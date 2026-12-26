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
  mori:   'ターン終了時、+1/+1。年輪10ごとに、さらに+1/+1。',
  ushio:  '「護符」が割れるたび、ずっと+3/+3。',
  homura: 'これに団員を重ねると、くべる。くべるたび、さらに+2/+2。炭が3大きくなるごとに、+1/+1ずつ増える。',
  kage:   '倒れるたび、ずっと+1/+1。',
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
  rest: { name: '土中育成', desc: '控えに置くと、毎晩、年輪を3増やし、自分の攻撃力と体力も年輪の数だけ上がる。' },
  ring: { name: '年輪',   desc: '場に1つだけたまる数。たまるほど、森霊の力で増える攻撃力と体力が、全部大きくなる。団員を売っても減らない。' }
};
TERMS.rise2 = { name: '超怨恨', desc: '「怨恨」で復活できる回数が、もう1回増えて、2回になる。' };
TERMS.wave = { name: '潮の力', desc: '「護符」が割れるたびに、潮族がずっと増える量。はじめは3。「網元の見習い」「渦潮の踊り子」「大店の番頭」「深淵の大だこ」が増やす。「しおまねき」は、攻撃力だけを増やす。' };
TERMS.shade = { name: '影の力', desc: '倒れるたびに、影がずっと増える量。はじめは1。「墓守りフクロウ」「影縫い」「夜鷹」「泣き女」「影武者」が増やす。' };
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
const WAVE = 3, SHADE = 1;   // 潮族・影の力で増える量のもと
/* 森霊: 年輪。旅団に1つだけの数で、1たまるごとに、年輪の力で追加する量が1増える。団員が売られても、入れ替わっても減らない。
   夜のあいだに増えた分は ringNew にためておき、全員の力が働いたあとで足す（同じ夜は、全員が同じ数で働く。札の数と本当の数をそろえるため） */
const SEED = 3;   // 種まき娘が控えで毎晩増やす年輪
const REST = 3;   // 土中育成: 控えの団員1人が、毎晩増やす年輪
const ringOf = p => p.ring || 0;
function ringUp(p, n) { p.ringNew = (p.ringNew || 0) + n; }
function ringIn(p) { p.ring = ringOf(p) + (p.ringNew || 0); p.ringNew = 0; }
const resters = p => p.hand.filter(u => !u.sp && D[u.id].rest);
/* 説明に出す量。r は今の年輪で、分からないとき（図鑑・相手の団員）は式で書く */
const amt = (b, g, r) => (r === undefined ? `「${b}+年輪」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + r)));
/* 年輪の半分（切り上げ）だけ増えるもの。範囲の広い力に使う */
const halfOf = r => Math.ceil(r / 2), amh = (b, g, r) => (r === undefined ? `「${b}+年輪の半分」${g > 1 ? `の${g}倍` : ''}` : String(g * (b + halfOf(r))));
const RSTEP = 10, LEAF = 1, leafOf = p => LEAF + Math.floor(ringOf(p) / RSTEP);   // 森霊の力: 年輪10ごとに1増える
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
const RINGERS = ['mebuki', 'kinoko', 'koke', 'kumanushi', 'tsuta', 'ootsuno'], HALFERS = ['donguri', 'kafun', 'kataribe', 'ibara', 'wakagi'];   // 追加する量が、年輪の数だけ・年輪の半分だけ増える団員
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
U('mebuki', '芽吹きの子', 'mori', 1, 1, 2, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の体力を${amt(1, g, r)}追加し、年輪を${g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, 0, m(s) * (1 + ringOf(p))); ringUp(p, m(s)); } }, { sp: 'sprout', c: '#a8e08a' });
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
U('kafun', '花粉はこび', 'mori', 2, 1, 1, {}, (g, u, r) => `ターン終了時: 他の味方からランダムに2人、攻撃力と体力を${amh(1, g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const L = others(p, s); for (let i = 0; i < 2 && L.length; i++) buff(L.splice(Math.floor(rand(g) * L.length), 1)[0], m(s) * (1 + halfOf(ringOf(p))), m(s) * (1 + halfOf(ringOf(p)))); } }, { sp: 'bee', c: '#ffd24a' });
U('kinoko', 'きのこ番', 'mori', 2, 2, 3, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力を${amt(1, g, r)}追加し、年輪を${g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { buff(s, m(s) * (1 + ringOf(p)), 0); ringUp(p, m(s)); } }, { sp: 'sprout', c: '#f1e3c8', o: { ears: 'none' }, hat: 'shellhat', item: 'spear' });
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
U('kataribe', '古樹の語り部', 'mori', 3, 2, 4, {}, (g, u, r) => `ターン終了時: 他の味方全員の攻撃力と体力を${amh(1, g, r)}ずつ追加し、年輪を${g}増やす。`, {
  onTurnEnd(g, p, s) { const n = m(s) * (1 + halfOf(ringOf(p))); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, m(s)); } }, { sp: 'tree', c: '#c9a26b' });
U('ibara', '茨の番人', 'mori', 3, 4, 7, {}, (g, u, r) => `名乗り: 右隣の味方の攻撃力を${amh(3, g, r)}、体力を${amh(5, g, r)}追加し、「かばう」を与える。`, {
  onPlay(g, p, s) { const t = p.board[p.board.indexOf(s) + 1]; if (t) { buff(t, m(s) * (3 + halfOf(ringOf(p))), m(s) * (5 + halfOf(ringOf(p)))); t.guard = true; } } }, { sp: 'frog', c: '#7fc46f', item: 'spear', back: 'leaves' });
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
U('kagenui', '影縫い', 'kage', 3, 4, 4, {}, g => `ターン終了時: 影が倒れて増える量を、ずっと+${2 * g}/+${2 * g}。`, {
  onTurnEnd(g, p, s) { p.kUp = (p.kUp || 0) + 2 * m(s); } }, { sp: 'cat', c: '#5a5070', c2: '#9a90b5', hat: 'hood', item: 'sword', a: '#3a2f55' });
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
U('kumanushi', '森の主', 'mori', 4, 6, 8, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 自分の攻撃力と体力を${amt(5, g, r)}ずつ追加し、年輪を${g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = m(s) * (5 + ringOf(p)); buff(s, n, n); ringUp(p, m(s)); } }, { sp: 'bear', c: '#6f8f5a', c2: '#b9d6a0', back: 'leaves', e: 'sleepy' });
U('tsuta', 'つたの織り姫', 'mori', 4, 4, 6, {}, (g, u, r) => `ターン終了時: 両隣の味方の攻撃力と体力を${amt(3, 2 * g, r)}ずつ追加する。`, {
  onTurnEnd(g, p, s) { const n = 2 * m(s) * (3 + ringOf(p)); adjOf(p, s).forEach(u => buff(u, n, n)); } }, { sp: 'human', c: '#8a6a4c', h: '#4f8a3c', hat: 'flower', a: '#6fae4a' });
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
U('watashi', '冥府の渡し守', 'kage', 4, 4, 5, {}, (g, u, r, x) => `味方が倒れるたび、自分の${shx(x, 2 * g)}`, {
  onAllyDeath(C, s) { const q = C.nums(s), n = 2 * m(s); C.grow(s, n * q.shadeA, n * q.shade); } }, { sp: 'elder', c: '#cfc6de', h: '#8a80a8', hat: 'hood', item: 'spear', outfit: 1, a: '#4a3f6b' });
U('nakime', '泣き女', 'kage', 4, 3, 6, {}, g => `形見: 影が倒れて増える量を、ずっと+${4 * g}/+${4 * g}。`, {
  onDeath(C, s) { C.shade(s, 4 * m(s)); } }, { sp: 'ghost', c: '#c9d6f0', hat: 'flower' });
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
U('wakagi', '世界樹の若木', 'mori', 5, 3, 9, {}, (g, u, r) => `「土中育成」を持つ。ターン終了時: 他の味方全員の攻撃力と体力を${amh(2, g, r)}ずつ追加し、年輪を${g}増やす。`, {
  rest: 1, onTurnEnd(g, p, s) { const n = m(s) * (2 + halfOf(ringOf(p))); others(p, s).forEach(u => buff(u, n, n)); ringUp(p, m(s)); } }, { sp: 'tree', c: '#d9b27a', hat: 'halo' });
U('okina', '花咲かの翁', 'mori', 5, 5, 7, {}, g => `舞台にいる味方の「ターン終了時」の力が、それぞれ${g + 1}回働く。ターン終了時: 年輪を${2 * g}増やす。`, {
  onTurnEnd(g, p, s) { ringUp(p, 2 * m(s)); } }, { sp: 'elder', c: '#ecd0b0', h: '#ffffff', hat: 'flower', item: 'staff', outfit: 1, a: '#e58fa6' });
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
U('karitori', '刈り取りの影', 'kage', 5, 6, 7, { venom: 1 }, (g, u, r, x) => `味方が敵を倒すたび、味方全員の${shx(x, g)}`, {
  onAllyKill(C, s) { const q = C.nums(s), n = m(s); C.side(s.side).forEach(t => { if (t.hp > 0) C.grow(t, n * q.shadeA, n * q.shade); }); } }, { sp: 'ghost', c: '#3f3a55', hat: 'hood', item: 'pick', a: '#2a2438', blush: 0 });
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
const BANS = {
  captain: { name: '団長の力', text: '団長の力が働かない。代わりに、体力50で始める。' },
  item:    { name: 'アイテム', text: 'アイテムが並ばず、もらうこともできない。' },
  reroll:  { name: '入れ替え', text: 'お店を入れ替えられない。代わりに、団員が1人多く並ぶ。' },
  kiwami:  { name: '極', text: '同じ団員が3人そろっても「極」にならない。' },
  rank:    { name: '高いランク', text: 'お店のランクは4までしか上がらない。' },
  seat:    { name: '大所帯', text: '舞台に置けるのは6人まで。' },
  first:   { name: '一番乗り', text: '戦いが始まると、いちばん左の団員がすぐ倒れる（「形見」「怨恨」は働く）。' },
  clan:    { name: '推しの種族', text: '舞台でいちばん多い種族が、お店に並ばない。' },
  same:    { name: '結束', text: '同じ種族がそろっても、種族の力が強くならない。' },
  buy:     { name: 'まとめ買い', text: '1夜に雇える団員は1人まで。' },
  onplay:  { name: '名乗り', text: '「名乗り」が働かない。' },
  hand:    { name: 'ため込み', text: '控えに持てるのは3枚まで。' }
};
const ban = (p, k) => !!(p.ban && p.ban[k]);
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
  { land: 'ring',   clans: ['mori', 'kiko', 'ushio'],    foes: ['gon', 'asa'],       boss: 'daiseirei', gift: 'ha',    hp: 30, bossHp: 30, foe: -3, each: 1 },
  { land: 'parts',  clans: ['kiko', 'ushio', 'hoshi'],   foes: ['hagane', 'dai'],    boss: 'eikyu',     gift: 'kagi',  hp: 30, bossHp: 26, foe: -5, each: 2 },
  { land: 'tide',   clans: ['ushio', 'homura', 'mori'],  foes: ['zeni', 'raiden'],   boss: 'daio',      gift: 'kobin', hp: 30, bossHp: 30, foe: -2, each: 1 },
  { land: 'spark',  clans: ['homura', 'kiko', 'kage'],   foes: ['kagari', 'mari'],   boss: 'entei',     gift: 'tane',  hp: 30, bossHp: 32, foe: -2, each: 2 },
  { land: 'meteor', clans: ['hoshi', 'kage', 'mori'],    foes: ['roku', 'tsumugi'],  boss: 'kenja',     gift: 'hoshi', hp: 30, bossHp: 30, foe: -1, each: 2 },
  { land: 'shade',  clans: ['kage', 'homura', 'hoshi'],  foes: ['kiri', 'yami'],     boss: 'tamakui',   gift: 'suzu',  hp: 30, bossHp: 38, foe: -1, each: 2 },
  { land: 'allies', clans: RACES,                         foes: ['hina', 'tome'],     boss: 'tokoyo',    gift: 'asahi', hp: 30, bossHp: 60, foe: 2, each: 1 }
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
const rankMax = p => (ban(p, 'rank') ? 4 : MAX_RANK);
const canPlay = () => true;
const SAME_NG = '「同じ種族 禁止」のため、同じ種族は舞台に2人までです';
function drawBans(seed, n) { const g = { rs: (seed ^ 0x5bd1e995) | 0 || 1 }; return shuffle(g, Object.keys(BANS)).slice(0, n); }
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
const BRAIN_W = { U: 24, H: 64, K: 32, t: {"E":[12288,3.4813379e-05],"A":[1536,3.4415113e-05],"b":[96,4.816736e-06],"P":[6144,2.650502e-05],"S":[4608,3.477401e-05],"sb":[64,5.629139e-06],"h":[2048,2.7769707e-05],"hb":[32,7.231666e-06],"o":[32,6.888943e-06],"ob":[1,5.229347e-06],"C0":[1280,3.6527299e-05],"C1":[384,2.4136479e-05],"C2":[832,1.239967e-05],"C3":[1088,2.2569353e-05],"C4":[1280,1.5566881e-05],"C5":[448,1.5572375e-05],"C6":[512,1.5068514e-05]}, d: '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' };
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
  if (!ban(p, 'buy') || !p.bought) p.shop.forEach(u => {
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
/* 1人の夜。途中で何度か手を止められる（画面が固まらないように、少しずつ進める） */
function* brGen(g, p) {
  const o = brFoes(g, p), w = brain(), z = (g.level && LEVELS[g.level].mind) || {}, roll = z.roll || 2, slip = z.slip || 0, way = p.plan ? 12 + RACES.indexOf(p.plan) : 0, love = way ? z.love || 0 : 0, base = Math.imul(g.rs ^ 0x5BD1E995, 0x2C1B3C6D) ^ Math.imul(p.idx + 1, 0x9E3779B1), die = { rs: (base ^ 0x3C6EF372) | 0 || 1 }, lazy = z.lazy || 0, old = new Map(); let sn = 0;   // lazy: 前の一手で大きく劣っていた手は、しばらく試さない
  const score = Array.isArray(w) ? b => { let v = 0; for (let i = 0; i < w.length; i++) v += brScore(b, w[i]); return v / w.length; } : b => brScore(b, w); let left = null; const twin = () => brCopy(g, p, (base + Math.imul(++sn, 0x6A09E667)) | 0 || 1, left);
  const goal = (z.pace ? [1, 1, 1, 1, 2, 2, 3, 4, 5, 6][Math.min(9, g.turn)] : 7) / 7, tilt = b => (way ? love * Math.min(b.s[way], goal) : 0);   // 受け持ちの種族を、勝つ旅団と同じ速さで集める
  const far = way && z.own && g.turn >= z.own ? u => { const k = D[u.id] ? D[u.id].clan : 'none'; return k !== 'none' && k !== 'all' && k !== p.plan; } : null;   // 中盤からは、受け持ちでない種族を雇わない
  const look = (a, end) => {   // end: 0 夜の途中、1 ここで終える、2 お店を取り置いて終える
    const c = twin(), q = c.players[0]; if (a && brDo(c, q, a)) return -1e9; brRest(c, q); settleHand(c, q);
    if (end) { q.frozen = end > 1; endTurn(c, q); q.wait = null; }
    const b = brSee(c, q, o, !!end); return score(b) + tilt(b) + (slip ? (rand(die) + rand(die) - 1) * slip : 0);
  };
  for (let it = 0; it < 60; it++) {
    settleHand(g, p); if (p.wait) dropWait(g, p); left = brPool(g, p);
    if (p.discover) {
      let b = 0, bv = -1e9; const can = far && p.discover.some(x => !far({ id: x })) ? x => !far({ id: x }) : () => true; for (let i = 0; i < p.discover.length; i++) { if (!can(p.discover[i])) continue; const c = twin(), q = c.players[0]; if (pickDiscover(c, q, i)) continue; brRest(c, q); settleHand(c, q); const e = brSee(c, q, o, false), v = score(e) + tilt(e); if (v > bv) { bv = v; b = i; } }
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
  hard:    { name: 'ハード', cards: 1, wise: 1, mind: { slip: .04, roll: 1, swap: 1, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、研究した勝ち方で遊びます。', foeIs: '研究した勝ち方を使う（読みちがいもする）' },
  super:   { name: 'スーパーハード', cards: 2, wise: 1, mind: { slip: .015, roll: 1, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、めったに読みちがえません。', foeIs: '研究した勝ち方を使い、めったに読みちがえない' },
  inferno: { name: 'インフェルノ', cards: 3, wise: 1, mind: { slip: 0, roll: 2, swap: 2, love: .8, pace: 1 }, foe: -1, each: 1, say: '相手は、いつも最善の手をねらいます。', foeIs: 'いつも、見つけた最善の手を打つ' }
};
const foeGold = (g, p) => { const l = g.tale ? TALES[g.tale.ch] : LEVELS[g.level]; return l && p.idx >= (g.seats || 1) && g.turn >= 3 && g.turn % l.each === 0 ? l.foe : 0; };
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

const PEDDLER = { nights: [6, 9], goods: ['shokyu', 'chukyu', 'shippo'] };
function startTurn(g) {
  g.turn++;
  if (g.players.some(p => p.wise) || (g.level && !g.tale && LEVELS[g.level].wise)) g.seen = g.players.map(p => ({ L: p.shown, i: infoOf(p) }));
  alivePlayers(g).forEach(p => {
    p.gold = Math.min(10, 2 + g.turn) + (pw(p) === 'zeni' && g.turn >= 2 ? 1 : 0) + (p.pay || 0) + foeGold(g, p) + (g.tale ? taleGold(g, p) : 0) + p.nextGold;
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
  if (ban(p, 'buy') && p.bought >= 1) return '「まとめ買い 禁止」のため、1夜に雇えるのは1人だけです';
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
const RUSE = { mebuki: () => 1, kinoko: () => 1, kumanushi: () => 2, wakagi: n => n, kataribe: n => n, kafun: n => Math.min(2, n), tsuta: n => Math.min(2, n) };   // 年輪が1増えると、毎晩どれだけ多く育つか
const RGROW = 1.2;
const HAKA_V = 3, ASH_V = .4;
const V_DEATH = { ootsuno: c => c.n * 1.5 * (2 + c.rg), daiseirei: c => 2 * Math.max(c.n * 5, c.sum * rate('daiseirei') / 100), ooname: c => Math.min(2, c.n) * 5, hinoko: c => 3 * c.cf, hidori: c => 8 * c.cf, yotaka: () => 6, amimoto: () => 6, hakamori: () => HAKA_V, kagefumi: c => 4 + c.used * 0, bakuretsu: (c, u) => 1 + 2 * u.atk, yoruou: () => 14, zenmai: c => 2 + .5 * c.mk, haihin: c => 4 + c.mk, kumitate: c => 11 + 1.6 * c.mk, seikou: c => 18 + 2.4 * c.mk, kagenui: () => 6, kageboshi: () => 5 };
const V_END = { gakushi: c => c.kinds > 1 ? 4 * c.rk : 0, kafun: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), monban: c => (c.guard + 1) * c.rk, mebuki: c => 1 + c.rg + RGROW * (c.uses + 1), kinoko: c => 1 + c.rg + RGROW * (c.uses + 1), kumanushi: c => 2 * (5 + c.rg) + RGROW * (c.uses + 2), tsuta: c => Math.min(2, c.n) * 4 * (3 + c.rg), oago: c => 4 * c.wu, wakagi: c => c.n * 2 * (2 + c.rg / 2) + RGROW * (c.uses + c.n), sennen: (c, u) => Math.max(c.n * 10, c.sum * Math.min(COMP_MAX, rate('sennen', u) + Math.floor(c.rg * SAP)) / 100), kataribe: c => c.n * 2 * (1 + c.rg / 2) + RGROW * (c.uses + c.n), eikyu: (c, u) => Math.max(c.mk, c.n ? c.sum / c.n * rate('eikyu', u) / 100 : 0), miko: c => c.ward * 1.1 * (1 + c.wu), hifuki: c => c.coal + c.fl, bakuchiku: c => c.coal + c.fl, hanabi: c => Math.min(2, c.n) * (c.coal + (c.homura ? c.fl : 0)), seiza: c => c.n * 2.2 * c.f };
const V_PLAY = { donguri: c => Math.min(2, c.n) * 2 * (1 + c.rg / 2), tsukimi: c => 3 * c.f, noraneko: c => 1.5 * c.rk, kujiya: () => 3, jouki: () => 6, ibara: c => c.n ? 8 + c.rg : 0, tanemaki: c => c.end, mekiki: () => 7, shihan: c => Math.min(2, c.n) * Math.min(20, Math.max(2, c.mean * .5)), oyakata: c => c.n * 3.2 * c.rk, hokuto: c => c.used * 2, haguruma: c => (c.kiko ? 24 : 12) * c.f, nakagai: c => c.n ? 5 + c.pay : 0, banto: c => 8 * c.bw * (c.ward + 1) * 4, shiomaneki: c => 2.7 * c.bw * (c.ward + 1), kagemusha: c => 8 * c.bs * (c.kage + 1) * 1.5 };
const V_ELSE = {
  hokuto: (c, h) => 2 * (c.used + 2) * 1.5 * c.items * h,
  shiro: (c, h, u) => Math.max(6, 1.5 * (c.n + 1) * (10 + 2 * c.mk) * rate('shiro', u) / 100) * h,
  hoshiuri: c => -2 + 2 * c.f, futago: (c, h) => 7 * c.f * h,
  koke: c => 3 + c.rg * .8, kinoko: (c, h) => 1.6 * h, nakagai: (c, h) => 2.8 * h, taimatsu: c => 4 * c.cf, tozoku: () => 5, 
  miko: (c, h) => c.ushio * 1.6 * h, yogan: c => 5 * (1 + c.cf), kagenui: (c, h) => c.bs * (c.kage + 1) * h * h * 1.2, sumiuri: (c, h) => (c.homura ? c.coal + c.fl + 1 : 3) * h, dairyu: (c, h, u) => ((u.atk + u.hp) * Math.min(DRAGON_MAX, rate('dairyu', u) * c.burn) / 100 + 4 * c.cf * c.burn) * h, gakusha: (c, h) => 4.4 * c.f * h, rikishi: c => c.rk,
  komori: c => c.death, yose: c => c.kinds * 4.5 * c.rk, soken: c => c.guard * 3.5 * c.rk,
  okina: (c, h) => (c.end + 2 * RGROW * (c.uses + 1)) * h, furashi: (c, h) => (c.n + 1) * 2 * c.items * c.f * h, yakusha: (c, h) => 6 + 1.4 * c.n * c.rk * h, kensei: (c, h) => 6 * c.rk * h,
  shinen: (c, h) => 6 + Math.min(3, c.n) * 4 + 2.8 * c.bw * (c.ward + 1) * h * h, dancho: (c, h) => 12 + c.mean * 1.2 * h, maneki: (c, h, u) => 6 + Math.max(c.n * 4, c.sum * rate('maneki', u) * 2.5 / 100) * h, nejimaki: (c, h) => (c.kiko ? 2 + .8 * (c.mk + 3) : 0) * h, tokei: (c, h) => 3.5 * h, gishi: (c, h, u) => 2.5 * c.rk * (2 + ((u && u.up) || 0)) * h, drone: (c, h) => (c.kiko > 1 ? 5 : 3.5) * c.f * h, ryusei: (c, h) => c.n ? c.top * .6 + 9 * c.f * h : 0, inseki: (c, h) => (c.twin + .5) * 3 * c.f * h, nagare: (c, h) => 2.6 * c.f * h, entei: c => 10 + c.homura * 3, taisho: (c, h, u) => c.n > 1 ? (u.atk + u.hp) * 1.6 : 0, shiro: (c, h, u) => Math.min(2, c.kiko * .6) * Math.max(c.n * 6, c.sum * rate('shiro', u) / 100) * h, tsurishi: (c, h) => Math.min(4, c.ward) * 1.6 * h, odoriko: (c, h) => c.bw * (c.ward + 1) * h * h * .7, amimoto: (c, h) => -2 + c.bw * (c.ward + 1) * h * h * .5, okami: (c, h) => c.n ? 1.7 * (4 + c.pay) * h : 0, kaijin: (c, h) => (c.ward + 1) * 1.3 * c.wu * h, daio: (c, h, u) => 6 + Math.min(4, c.n + 1) * (4 + c.pay) * h * .7 + Math.min(1, (c.ward + 4) / (c.n + 1)) * c.sum * rate('daio', u) / 100 * h * .7, watashi: (c, h) => 4.5 * c.ku * h, nakime: (c, h) => c.bs * (c.kage + 1) * h * h * 1.6, yotaka: (c, h) => c.bs * (c.kage + 1) * h * h * .8, karitori: (c, h) => 3 + c.n * 1.6 * c.ku * h, tokoyo: (c, h, u) => 10 + Math.min(3, c.n) * Math.max(4, c.n ? c.sum / c.n * rate('tokoyo', u) / 100 : 0) * h, tamakui: (c, h, u) => Math.max((c.n + 1) * 4, c.sum * rate('tamakui', u) * 3 / 100) * h, haikaburi: (c, h) => (c.burn * .75 * c.cf + ASH_V * (c.homura ? c.coal + c.fl + 1 : 3)) * h, hibana: c => (c.homura ? 3 : 0), bakuchiku: c => (c.homura ? 1.4 * (2 + c.cf) * c.n : 0), gouka: (c, h) => c.burn * (c.n + 1) * c.cf * 1.8 * h, funka: c => 12 * c.cf, kisho: c => 14 * c.cf + c.blast * 4 * c.cf, deshi: (c, h) => (1 + c.items) * 1.6 * h, odorite: (c, h) => 6 * c.items * c.f * h, kenja: (c, h, u) => 6 * c.f * h + starWorth(rate('kenja', u) * c.f, c, h), suisei: (c, h) => (c.items + .5) * 6 * c.f * h, hoshikuzu: (c, h) => c.items * c.f * h };
const PAY_ALL = { kataribe: (x, u, p) => 2 + ringOf(p), wakagi: (x, u, p) => 4 + ringOf(p), sennen: (x, u, p) => Math.max(10, (u.atk + u.hp) * Math.min(COMP_MAX, rateOf('sennen', x, p)) / 100), ootsuno: (x, u, p) => 1.5 + ringOf(p) * .7, kafun: (x, u, p) => .8 * (1 + ringOf(p) / 2), seiza: () => 1.8, furashi: () => 1.6, tamakui: (x, u) => Math.max(4, (u.atk + u.hp) * RATE.tamakui * 3 / 100), karitori: (x, u, p) => 1.6 * shadeOf(p) };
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
    if (room && !(ban(p, 'buy') && p.bought >= 1)) p.shop.forEach((u, i) => { const v = wiseGain(p, u, weak); if (v > bg) { bg = v; bi = i; } });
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
    if (p.shop.some(u => p.gold >= buyCost(p, u)) && p.hand.length < handMax(p) && !(ban(p, 'buy') && p.bought >= 1)) {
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
  buy, buySpell, buyCast, cast, play, merge, mergeBoard, canJoin, endTurn, compOf, has, infoOf, HAGANE, STAR_PCT, COMP_X: X(COMP_MAX), DRAGON_X: X(DRAGON_MAX), STACK, twiceOf, TWICE, SAP, sapOf, castleOf, usedOf, numsOf, coalOf, flameOf, FSTEP, FLAME, COAL, waveOf, waveA, shadeOf, shadeA, COALERS, WAVERS, SHADERS, MKERS, ITEMERS, RANKERS, tryNight, tryFeed, tryDrop, holdPlan, upOf, REST, SEED, RINGERS, HALFERS, RSTEP, LEAF, leafOf, halfOf, amt, amh, COMP_MAX, canBurn, burnPlan, feed, WAVE, SHADE, bellNight, starPlan, starUp, KIKO_ITEMS, upItem, itemText, sell, sellValue, sellHand, reroll, toggleFreeze, levelUp, move, pickDiscover, useSkill,
  mainClan, isC, RACES, BANS, BOND, FAVOR, bondCount, bondOf: (n, c) => (c === 'kiko' ? { 2: 1.2, 4: 1.5 }[bondOf(n)] || 1 : bondOf(n)), LEVELS, drawBans, ban, handMax, boardMax, rankMax, canPlay, alivePlayers, shopSize, makeUnit, rand, isUnit, dmgCap
};
})(typeof window !== 'undefined' ? window : globalThis);
