/* エドロワ — 画面と操作 v2 */
(function () {
'use strict';
if (window.HOSHI_OK && !window.HOSHI_OK()) return;   // 部品が届いていないときは始めない（index.html が読みなおして、もう一度ここを呼ぶ）
const E = window.Engine, D = E.DEFS, S = E.SPELLS, Sfx = window.Sfx;
const sndAt = (el, v) => { const r = el && el.getBoundingClientRect(); return { x: r ? r.left + r.width / 2 : undefined, v: v }; };   // 音も、その札のある側から鳴らす
const app = document.getElementById('app');
const tipEl = document.getElementById('tip'), fxLayer = document.getElementById('fx'), dragLayer = document.getElementById('dragLayer');

const KW_MARK = {}; E.KW.forEach(k => { KW_MARK[k] = E.KEYWORDS[k].name; });   // 札の右側に出す名札
const atoOf = x => (x.sp || x.id === 'sumi' || D[x.id].clan === 'all' ? 0 : E.kwLeft(x));   // 技能をあと何個持てるか（印を出さない団員は0）
const KW_ONE = { guard: '盾', ward: '護', venom: '腐', twin: '連', cleave: '薙', revive: '怨' };   // 技能が多い札で使う、1文字の印
const kwHTML = (x, ato, low) => {   // low: 「あと1人」「そろう！」が出ていて、場所がせまい札
  const L = E.KW.filter(k => x[k]), j = x.parts && x.parts.length ? x.parts.length + 1 : 0, a = ato ? atoOf(x) : 0, many = L.length + (j ? 1 : 0) + (a ? 1 : 0) > (low ? 2 : 3);
  const H = (j ? [`<i class="k-join">${many ? '合' : '合体'}${j}</i>`] : []).concat(L.map(k => { const n = E.kwName(x, k); return `<i class="k-${k}${n !== KW_MARK[k] ? ' sup' : ''}${many ? ' one' : ''}">${many ? KW_ONE[k] : n}</i>`; })), h = a ? `<i class="k-ato"><u>技</u>あと<b>${a}</b></i>` : '';
  return many ? `<span class="kmany${H.length > (h ? 4 : 6) ? ' w4' : ''}">${h ? H[j ? 1 : 0] + h + H.filter((q, i) => i !== (j ? 1 : 0)).join('') : H.join('')}</span>` : h + H.join('');
};
/* 「+1/+2」は初めての人に読めないので、画面では言葉にする */
const mkUp = (a, h) => [a ? `攻撃力が${kazu(a)}` : '', h ? `体力が${kazu(h)}` : ''].filter(Boolean).join('、');   // 機巧強化が、いま増えた分
const say = t => String(t).replace(/\+(\d+)\/\+(\d+)/g, '攻撃力+$1・体力+$2').replace(/(\d+)\/(\d+)「([^」]+)」の/g, '攻撃力$1・体力$2で「$3」を持つ').replace(/(\d+)\/(\d+)の/g, '攻撃力$1・体力$2の');
const WORDS = [['名乗り', '舞台に出したときに1度だけ働きます。'], ['形見', '戦闘で倒れたときに働きます。'], ['ターン開始時', '出店が開いたときに働きます。'], ['ターン終了時', '「戦闘開始」を押したあとに働きます。'], ['戦闘開始時', '最初の攻撃の前に働きます。'], ['「極」', '同じ団員が3人そろった2倍強い姿です。']];
WORDS.unshift(...Object.values(E.TERMS).map(t => [t.name, t.desc]));   // このゲームだけの言葉を先に
/* 説明文に出てくる言葉の意味を、その場に並べる */
function gloss(t, kws, u) {
  const L = E.KW.filter(k => (kws && kws.includes(k)) || t.includes(KW_MARK[k])).filter(k => !t.includes('「' + KW_MARK[k] + '」を持つ：')).map(k => { const q = u && u[k] ? E.kwOf(u, k) : E.KEYWORDS[k]; return `<dt><i class="mk k-${k}${q !== E.KEYWORDS[k] ? ' sup' : ''}">${q.name}</i></dt><dd>${q.desc.replace(/もう一度付与されると[^。]*。$/, '<span class="sq">$&</span>')}</dd>`; })
    .concat(WORDS.filter(w => w[0] !== 'これを強化する' && t.includes(w[0])).map(w => `<dt>${w[0].replace(/[「」]/g, '')}</dt><dd>${w[1]}</dd>`));
  return L.length ? `<dl>${L.join('')}</dl>` : '';
}
const NICK = { gon: 'ゴン', mina: 'ミナ', roku: 'ロク', hagane: 'ハガネ', zeni: 'ゼニー', asa: 'アサ', tsumugi: 'ツムギ', raiden: 'ライデン', kagari: 'カガリ', suzu: 'スズ', tome: 'トメ', yami: 'ヤミ', hina: 'ヒナ', kiri: 'キリ', mari: 'マリ', dai: 'ダイ', daiseirei: '大精霊', eikyu: '永久機関', daio: '大王', entei: '炎帝', kenja: '大賢者', tamakui: '魂喰らい', tokoyo: '女王' };
let g = null, me = null;
let view = 'title', tale = null;   // tale: 物語の会話の場面 { ch, part, i }
const TL = window.HoshiTale, TALES = E.TALES;
let talePick = null;              // title | shop | combat | over
let sure = null;   // 「極」のごほうびをまだもらっていない団員を、本当に売るか
let sel = null, mode = null;     // 選択中の札のuid / 'skill'（団長の力の対象選び）
let toast = '';
let modal = null;                // null | 'book' | { peek: idx }
let seed = (Date.now() ^ (Math.random() * 1e9)) | 0;
let report = null, rosterData = null;
let speed = 1, skip = false, playToken = 0, combatDone = false, wake = null;
let seen = {};
let cmap = {}, cmax = {}, lastBoards = null;
let lastGold = null;             // 前に描いたときのコイン。増減を数字で見せる
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では毎回案内する */ } } };
/* チュートリアル（画面の案内）。記録 edogate-tut: '1'＝オン、'0'＝オフ、なし＝まだ触れていない（はじめての1回だけ出す）。edogate-guide: 'done'＝1度終えた */
const tut = { set: store.get('edogate-tut') || '', done: store.get('edogate-guide') === 'done' };
const tutNew = () => tut.set !== '0' && !tut.done, tutOn = () => tut.set === '1' || tutNew();   // tutNew: はじめての人。物語と友達との対戦では、この1回だけ出す
const tutPut = on => { tut.set = on ? '1' : '0'; store.set('edogate-tut', tut.set); };
let guideOn = false, guideOk = {};
let lvOn = false;   // 難易度を選ぶ画面の「あそびかたを見ますか？」から開いた。あそびかたを閉じると、次の画面へ進む
const tutGo = on => { guideOn = !!on; guideOk = {}; };   // ゲームを始めるとき

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- 絵 ---------- */
const V = window.HOSHI_V || 0;
const img = (k, id) => `style="background-image:url(img/${k}_${id}.webp?v=${V})"`;
const por = (cap, id, tip) => `<span class="por"${id ? ` id="${id}"` : ''}${tip ? ` data-tip="c:${cap}"` : ''}><span class="pic" ${img(E.CAPTAINS[cap] ? 'c' : 'u', cap)}></span></span>`;
const P = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--p')) || 1;

/* 縦長の画面では4人ずつ2列に並べる。1〜4人目が前の列（相手に近い側）、5人目からが後ろの列。
   cap: 後ろの列の右はしに団長の絵を置くときは、残りの3か所に並べる */
function cellOf(i, n, foe, cap) {
  const back = i >= 4, k = back ? n - 4 : Math.min(n, 4), w = back && cap ? 3 : 4;
  return `${back === !!foe ? 1 : 2} / ${w - k + 1 + (back ? i - 4 : i) * 2} / span 1 / span 2`;
}

/* ---------- 札 ---------- */
function nameCls(n) { return n.length >= 8 ? ' xlong' : n.length >= 7 ? ' long' : ''; }
const priceHTML = c => `<b class="price${me && me.gold < c ? ' short' : ''}" aria-label="コイン${c}枚">${c || 'ただ'}</b>`;
/* 同じ団員があと何人いれば「極」になるか。'now': 出店の札を雇えばそろう / 'pair': 2人いて、あと1人 */
function triOf(id, extra) {
  if (E.noTri(me, id)) return { own: 0, k: '' };
  const same = u => !u.sp && u.id === id && !u.golden, own = me.board.concat(me.hand).filter(same).length, shop = me.shop.filter(same).length + (extra || 0);
  return { own: own, k: own + shop >= 3 && shop ? 'now' : own === 2 ? 'pair' : '' };
}
const triKey = u => (view === 'shop' && me && !u.sp && !u.golden ? triOf(u.id).k : '');
function triTip(u) {
  if (view !== 'shop' || !me || u.sp || u.golden) return '';
  const pick = me.discover && !me.shop.concat(me.board, me.hand).includes(u) && me.discover.includes(u.id);
  if (!pick && !me.shop.concat(me.board, me.hand).includes(u)) return '';
  const t = triOf(u.id, pick ? 1 : 0);
  if (pick) return t.own === 2 ? '<p class="tritip">仲間にすると3人そろって「極」になります。</p>' : '';
  if (t.k === 'now') return `<p class="tritip">${t.own === 2 ? (me.shop.includes(u) ? '雇うと' : '出店に3人目がいます。雇うと') : `出店にいる${3 - t.own}人を雇うと`}3人そろって「極」になります。</p>`;
  return t.k ? '<p class="tritip">今2人います。あと1人そろうと「極」になります。</p>' : '';
}
function tokHTML(x, o) {
  o = o || {};
  const data = (o.zone ? ` data-zone="${o.zone}" data-i="${o.i}"` : '') + ` data-uid="${x.uid}" data-tip="${o.tip || 'u:' + x.uid}"`;
  const st = ` style="--i:${o.i || 0};--a:${o.a || 0}${o.z != null ? ';--z:' + o.z : ''}${o.at ? ';grid-area:' + o.at : ''}"`;
  const extra = (o.cls ? ' ' + o.cls : '') + (o.sel ? ' sel' : '') + (o.zone ? '' : ' static') + (o.enter ? ' enter' : '') + (o.price != null && me && me.gold < o.price ? ' cant' : '');
  if (x.sp) {
    const s = S[x.sp];
    return `<div class="tok spell${extra}"${data}${st} tabindex="0" role="button" aria-label="アイテム ${esc(s.name)}"><div class="sh"></div><div class="t-art" ${img('s', x.sp)}></div><div class="fr"></div>
      <div class="t-plate"><span class="t-clan">${s.target ? '団員に重ねる' : '舞台で使う'}</span><span class="t-name${nameCls(s.name)}">${esc(s.name)}</span></div>${o.price != null ? priceHTML(o.price) : o.cost != null ? `<b class="t-cost">${o.cost}</b>` : ''}</div>`;
  }
  const d = D[x.id], gm = x.golden ? 2 : 1;
  const tri = o.tri || '', cls = `tok tier-${d.tier} clan-${d.clan}${x.golden ? ' golden' : ''}${x.ward ? ' has-ward' : ''}${x.guard ? ' has-guard' : ''}${x.guard2 ? ' has-guard2' : ''}${x.ward2 ? ' has-ward2' : ''}${tri ? ' tri-' + tri : ''}${extra}`;
  return `<div class="${cls}"${data}${st} tabindex="0" role="button" aria-label="${esc(d.name)} 攻撃${x.atk} 体力${x.hp}${tri ? (tri === 'now' ? ' 3人そろう' : ' あと1人で極') : ''}">${tri === 'now' ? '<div class="t-glow"><div class="fr"></div></div>' : ''}<div class="sh"></div><div class="t-art" ${img('u', x.id)}></div><div class="fr"></div>
    <div class="t-plate"><span class="t-clan">${x.golden ? '極・' : ''}${E.CLANS[d.clan].name}</span><span class="t-name${nameCls(d.name)}">${esc(d.name)}</span></div>
    <div class="t-tier">${d.tier}</div>${d.clan === 'none' ? '' : '<i class="t-mon"></i>'}<div class="t-kws">${kwHTML(x, view === 'shop' && (o.zone === 'board' || o.zone === 'hand'), tri)}</div>
    ${o.doom ? '<b class="t-doom">すぐ倒れる</b>' : ''}${tri ? `<b class="t-tri">${tri === 'now' ? 'そろう！' : 'あと1人'}</b>` : ''}<b class="t-atk${x.atk > d.atk * gm ? ' up' : ''}${numCls(x.atk)}">${kazu(x.atk)}</b><b class="t-hp${x.hp > d.hp * gm ? ' up' : ''}${numCls(x.hp)}">${kazu(Math.max(0, x.hp))}</b>${o.price != null ? priceHTML(o.price) : ''}</div>`;
}
function proto(id) { const d = D[id]; const u = { uid: 'x-' + id, id: id, atk: d.atk, hp: d.hp, golden: false }; E.KW.forEach(k => { u[k] = !!d.kw[k]; }); if (d.kw.rise2) u.rise2 = true; return u; }
function selItem() {
  if (!sel || !me) return null;
  if (sel === 'shopspell') return me.spell ? { zone: 'spell', i: 0, item: { uid: 'shopspell', sp: me.spell } } : null;
  let i = me.shop.findIndex(u => u.uid === sel); if (i >= 0) return { zone: 'shop', i: i, item: me.shop[i] };
  i = me.hand.findIndex(u => u.uid === sel); if (i >= 0) return { zone: 'hand', i: i, item: me.hand[i] };
  i = me.board.findIndex(u => u.uid === sel); if (i >= 0) return { zone: 'board', i: i, item: me.board[i] };
  return null;
}

/* ---------- 詳しいルール（文面は rules.js） ---------- */
/* 図鑑と詳しいルールの「種族の力」の説明文。数はエンジンの値から入れる */
const kinMon = c => (c === 'none' ? '' : `<i class="kmon clan-${c}"></i>`);   // 種族の印
function kinText(c) {
  const q = id => `「${D[id].name}」`, t = {
    kiko: '機巧に|アイテムを|使うと|舞台の|機巧全員の|攻撃力と|体力が|増えます。|技能は|使った|団員だけに|付きます。|「機巧強化」で|出店に|並ぶ|機巧も|ずっと|強く|なります。|機巧どうしは|重ねて|合体|できます。',
    mori: 'ターン終了時に|攻撃力と|体力が|「1+年輪」ずつ|増えます。|年輪は|森霊を|舞台や|控えに|置くと|増えて|いく|数です。|「土中育成」を|持つ|団員は|控えに|いる|間も|育ちます。',
    ushio: `「護符」が|割れるたびに|攻撃力と|体力が|ずっと|${E.WAVE}ずつ|増えます。|護符は|最初に|受ける|ダメージを|0に|する|技能です。|増える|量は|${q('amimoto')}などの|団員の|力で|大きく|なります。`,
    homura: `炭や|団員を|何度でも|「くべる」|ことが|できます。|くべられた側は|くべた側の|強さを|得て、|さらに|攻撃力と|体力が|${E.FLAME}ずつ|増えます。|この|量は|炭が|${E.FSTEP}大きく|なる|ごとに|${E.FUP}ずつ|増えます。`,
    kage: `倒れるたびに|攻撃力と|体力が|ずっと|${E.SHADE}ずつ|増えます。|「怨恨」を|持つ|団員は|倒れても|体力1で|復活します。|増える|量は|${q('komori')}などの|団員の|力で|大きく|なります。`,
    hoshi: `舞台に|出すと|アイテム|「${S.onigiri.name}」を|1枚|得ます。|1夜に|1回、|コイン1枚で|「アイテム強化」が|できます。|アイテムで|増える|攻撃力と|体力が|ずっと|「団員の|ランク×${E.STAR_PCT}」%|大きく|なります。`,
    all: `どの|種族としても|数えて、|6つの|種族の|力を|すべて|持っています。|その代わり、|技能は|${Object.keys(D).filter(i => D[i].clan === 'all' && D[i].skilled).map(q).join('と|')}しか|持つ|ことが|できません。`,
    none: `種族の|力は|ありません。|同じ|種族の|人数にも|数えません。|その代わり、|どの|ランクの|団員も|コイン${E.COST_NONE}枚で|雇うことが|できます。|${q('kujiya')}だけは|${E.costOf('kujiya')}枚です。`
  }[c];
  return t.split('|').map(x => `<span class="nw">${esc(x)}</span>`).join('<wbr>');
}
const RULES = window.buildRules(E, { kinText: kinText, kinMon: kinMon, esc: esc, img: img, por: por, tokHTML: tokHTML, proto: proto, MARK: KW_MARK, ONE: KW_ONE, say: say });
let lastRule = 0;
const kinTo = k => { const r = document.getElementById('rpage'), t = k ? document.getElementById('kin-' + k) : r.querySelector('.kinl'); let y = 0; for (let e = t; e && e !== r; e = e.offsetParent) y += e.offsetTop; r.scrollTop = y - (k ? 0 : 8); };   // 「年輪・炭など」の説明の頭へ

/* ---------- 説明の吹き出し ---------- */
const banned = k => !!(me && E.ban(me, k)), freeRoll = () => Math.min(me.freeRerolls, E.rollLeft(me));   // 「入れ替え 禁止」のときは、残りの回数まで
function partsTip(u) {   // 合体した機巧が持っている、他の機巧の力
  if (!u.parts || !u.parts.length) return '';
  const c = {}; u.parts.forEach(x => { const k = x.id + (x.golden ? '*' : ''); c[k] = (c[k] || 0) + 1; });
  const L = Object.keys(c).map(k => { const gold = k.endsWith('*'), x = D[k.replace('*', '')], t = (x.text ? x.text(gold ? 2 : 1, u, ringNow(u), numNow(u)) : '').replace(/^名乗り: .*?。(?=(?:形見|戦闘開始時|ターン開始時|ターン終了時): |$)/, ''); return t && !t.startsWith('名乗り') ? `<p><b>${esc(x.name)}${gold ? '（極）' : ''}${c[k] > 1 ? '×' + c[k] : ''}</b>　${esc(say(t))}</p>` : ''; }).filter(Boolean);
  return `<div class="parts"><b class="ph1">${u.parts.length + 1}体が合体した姿</b>${L.slice(0, 4).join('')}${L.length > 4 ? `<p>ほかに${L.length - 4}つの力があります。</p>` : ''}</div>`;
}
const isHom = u => !!u && !u.sp && E.isC(u, 'homura');
/* 年輪の団員の文に入れる、今の年輪。図鑑や相手の団員では undefined で、式のまま出る */
const ringNow = u => (view === 'shop' && !!me && (mineNow(u) || (me.discover && !modal)) ? me.ring || 0 : undefined);
/* 札の文に入れる、今の種族の数。図鑑や相手の団員では undefined で、式のまま出る */
const numNow = u => (view === 'shop' && !!me && (mineNow(u) || (me.discover && !modal)) ? E.numsOf(me) : undefined);
const mineNow = u => view === 'shop' && !!me && me.shop.concat(me.board, me.hand).includes(u);
/* 潮族・影の力は、増える量がずっと大きくなる。説明には、今の量を出す */
const CHEAP = `無所属の団員${Object.keys(D).filter(i => D[i].cost === E.COST_NONE).map(i => `と「${D[i].name}」`).join('')}は${E.COST_NONE}枚、「${D.kujiya.name}」は${E.costOf('kujiya')}枚です。`;
const plusNow = c => (c === 'ushio' ? E.WAVE + (me.wUp || 0) : E.SHADE + (me.kUp || 0));
const shopH = () => (me.shopUp || 0) + (me.mari || 0), shopNow = () => (me.shopA ? `+${shopH() + me.shopA}/+${shopH()}` : '+' + shopH());   // 出店の団員に付く力
const waveNow = () => `+${kazu(plusNow('ushio') + (me.wA || 0))}/+${kazu(plusNow('ushio'))}`;
const shadeNow = () => `+${kazu(plusNow('kage') + (me.kA || 0))}/+${kazu(plusNow('kage'))}`;
function traitNow(c) { const t = E.TRAITS[c]; if (view === 'shop' && me && c === 'mori') { const n = E.leafOf(me); return `ターン終了時、+${n}/+${n}（「1+年輪」ずつ）。`; } if (view === 'shop' && me && c === 'homura') { const n = E.flameOf(me); return t.replace(`+${E.FLAME}/+${E.FLAME}`, `+${n}/+${n}`).replace(/炭が.*$/, ''); } if (view !== 'shop' || !me || (c !== 'ushio' && c !== 'kage')) return t; const o = c === 'ushio' ? E.WAVE : E.SHADE; return t.replace(`+${o}/+${o}`, c === 'kage' ? shadeNow() : waveNow()); }
/* 力の数が、何といっしょに大きくなるか */
function srcNote(u) {
  if (!numNow(u)) return ''; const x = E.numsOf(me), i = u.id, P = t => `<p class="tritip src">${t}</p>`;
  if (E.COALERS.includes(i)) return P(`炭が大きいほど数が増えます（今の炭は${x.coal}/${x.coal}）。`);
  if (E.WAVERS.includes(i)) return P(`潮の力が大きいほど数が増えます（今は${x.waveA === x.wave ? `+${x.wave}` : `攻撃力+${x.waveA}・体力+${x.wave}`}）。`);
  if (E.SHADERS.includes(i)) return P(`影の力が大きいほど数が増えます（今は${x.shadeA === x.shade ? `+${x.shade}` : `攻撃力+${x.shadeA}・体力+${x.shade}`}）。`);
  if (E.RINGERS.includes(i) || E.HALFERS.includes(i)) return P(`年輪が多いほど数が増えます（今の年輪は${me.ring || 0}）。`);
  if (i === 'futago') return P((me.twice || 0) >= E.TWICE ? '今夜の分はもう使いました。' : me.board.includes(u) ? `今夜はあと${E.TWICE - (me.twice || 0)}枚、アイテムが${E.twiceOf(me)}回働きます。` : '舞台に出すと今夜から働きます。');
  if (i === 'seiza') { const L = E.lastKinds(me), k = u.golden ? '2枚ずつ' : ''; return P(L.length ? `今のままなら${L.map(q => `「${S[q].name}」`).join('')}が${k}控えに入ります（あとから使った2種類）。` : '今夜はまだアイテムを使っていません。'); }
  if (i === 'deshi') return P(`出店のランクが上がるほど数が増えます（今はランク${x.rank}）。${me.board.includes(u) ? `あと${2 - (me.spellsAll || 0) % 2}枚使うと働きます。` : ''}`);
  if (E.SAPS.includes(i)) return P(`年輪が多いほど倍率が上がります（今の年輪は${me.ring || 0}）。`);
  if (i === 'hokuto') { if (me.board.includes(u)) return ''; const v = 100 + x.item + Math.ceil((100 + x.item) * E.POLAR * (u.golden ? 2 : 1) / 100 - 1e-6); return P(`出るのはランク${x.rank}までのアイテムです。「アイテム強化」は+${x.item}%から+${v - 100}%になります。`); }
  if (i === 'kenja') { const v = 100 + x.item, q = E.upOf(u, me); return P(`出るのはランク${x.rank}までのアイテムです。${me.board.includes(u) && q ? `「アイテム強化」は次の夜の始めに+${x.item}%から+${Math.ceil(v * (u.upN ? q.next : q.now) - 1e-6) - 100}%になります。` : ''}`); }
  if (i === 'furashi' || i === 'suisei') return P(`出るのはランク${x.rank}までのアイテムです。`);
  if (i === 'kumitate' || i === 'seikou') return P('合体して大きくなると、歯車兵も大きくなります。');
  if (i === 'hidori') return P('攻撃力が高いほどダメージも大きくなります。');
  if (i === 'kisho') return me.board.includes(u) ? '' : P(`今の炭は${x.coal}/${x.coal}です。${E.COAL}人くべるごとに${E.COALUP}ずつ大きくなります。`);
  if (i === 'gishi') return P(me.shop.includes(u) ? '舞台に出すと次の夜から働きます。' : me.bought ? '今夜はもう団員を雇ったので、次の夜にまた働きます。' : me.board.includes(u) ? '今夜最初に雇う団員に働きます。' : '舞台に出すと、今夜最初に雇う団員から働きます。');
  if (i === 'bakuretsu') return P('合体して攻撃力が上がると、ダメージも大きくなります。');
  if (E.MKERS.includes(i)) return P(`「機巧強化」が半分付いています（今は+${x.mkA}/+${x.mkH}）。`);
  if (E.ITEMERS.includes(i)) return P(`「アイテム強化」の分も入っています（今は+${x.item}%）。`);
  if (E.RANKERS.includes(i)) return P(`出店のランクが上がるほど数が増えます（今はランク${x.rank}）。`);
  return '';
}
function firstNote(u) {
  if (view !== 'shop' || !me || me.bought || !me.shop.includes(u)) return ''; const k = me.board.reduce((n, x) => (x.id === 'gishi' ? n * (1 + (E.GISHI_X - 1) * (x.golden ? 2 : 1)) : n), 1);
  return k > 1 ? `<p class="tritip">今雇うと「${D.gishi.name}」の力で${say(`${u.atk * k}/${u.hp * k}`)}になります。</p>` : '';
}
function burnNote(u) {   // 今、くべるとどうなるか
  if (!mineNow(u) || !isHom(u) || !me.board.includes(u)) return '';
  const p = E.burnPlan(me, { atk: 0, hp: 0 }, u); return `<p class="tritip">今は1人くべるたびに、さらに${say(`+${p.a}/+${p.h}`)}が加わります。</p>`;
}
function burnSay(L, old) {   // くべた結果
  const R = me.board.map(u => [u, ((100 + (u.comp || 0)) / (100 + ((old[u.uid] || {}).comp || 0)) - 1) * 100]).filter(x => x[0].id === 'dairyu' && x[1] > 0), top = R.sort((x, y) => y[1] - x[1])[0];
  return burnSay0(L, old) + (top ? `さらに「${D.dairyu.name}」が自分の力で${+(1 + top[1] / 100).toFixed(2)}倍になりました。` : '');
}
function burnSay0(L, old) {
  const t = me.board.find(u => u.uid === L[0].to), one = L.every(f => f.to === L[0].to), o = t && t.id !== 'dairyu' && old[t.uid], a = o ? t.atk - o.atk : L.reduce((n, f) => n + f.a, 0), h = o ? t.hp - o.hp : L.reduce((n, f) => n + f.h, 0);
  const who = L.length > 1 ? `${L.length}人` : `「${D[L[0].id].name}」`; return one && t ? `${who}をくべて、「${D[t.id].name}」に${say(`+${a}/+${h}`)}が加わりました。` : `${who}をくべて、味方が強くなりました。`;
}
const noHold = (t, k) => `${E.noWhy(t)}「${E.KEYWORDS[k].name}」は付与されません。`;
const supNote = t => (!E.holds(t, 'guard') ? noHold(t, 'guard') : t.guard2 ? '「超かばう」はそのまま残ります。' : t.guard ? 'すでに「かばう」を持っているので「超かばう」になります。' : '「かばう」も付与されます。');
const RINGUP = ['kataribe', 'ibara', 'tsuta', 'tanemaki', 'okina'];   // 「土中育成」のほかで、年輪を増やす団員
function growNote(u) {
  if (view !== 'shop' || !me || !g || u.sp) return '';
  const q = x => `「${esc(D[x.id].name)}」`, P = t => `<p class="tritip">${t}</p>`, c = E.compOf(me, u); let h = '';
  if (c) h += P(`${u.id === 'daiseirei' ? `今は${1 + c.want / 100}倍です。` : ''}例えば今の${q(c.t)}なら、攻撃力が${c.t.atk}→${c.t.atk + c.a}、体力が${c.t.hp}→${c.t.hp + c.h}になります。${c.get < c.want ? (c.get ? `今夜の上限に近いので${+(1 + c.get / 100).toFixed(2)}倍で止まります。` : `今夜はもう上限まで増えたので${c.a || c.h ? '少ししか増えません' : '増えません'}。`) : ''}${u.id === 'eikyu' ? supNote(c.t) : u.id === 'dancho' ? `${briefNote()}${E.may(c.t, 'twin') ? '' : `${E.noKw(c.t) ? '「全種族」なので' : ''}「連撃」は付与されません。`}` : ''}`);
  if (u.id === 'kensei') { const n = Math.ceil(u.atk * E.EDGE * (u.golden ? 2 : 1) / 100 - 1e-6); h += P(`次の攻撃で攻撃力が${u.atk}→${u.atk + n}になります。1夜に何度でも増えます。`); }
  if (u.id === 'soken') { const L = me.board.concat(me.board.includes(u) ? [] : [u]), n = E.skillsOf(L), v = E.SOKEN * n * (u.golden ? 2 : 1); h += P(`今${me.board.includes(u) ? 'は' : '舞台に出すと'}味方の技能が${n}つあるので${say(`+${v}/+${v}`)}です（自分の「連撃」も数えます）。${briefNote()}`); }
  if (u.id === 'shiro' && mineNow(u)) { const x = me.hand.concat(me.shop, me.board).find(x => x !== u && !x.sp && E.isC(x, 'kiko')); if (x) { const c = E.castleOf(u, x); h += P(`例えば${q(x)}（${x.atk}/${x.hp}）を素材にすると、味方全員に${say(`+${c.a}/+${c.h}`)}が加わります。`); } }   // 素材にできる機巧が見えていれば、その数で出す
  if (mineNow(u) && (D[u.id].rest || RINGUP.includes(u.id))) {   // 場の年輪が、今夜いくつになるか
    const on = me.board.includes(u), r0 = me.ring || 0, n = E.tryNight(g, me, u), w = on || !D[u.id].rest || !me.hand.includes(u) ? null : E.holdPlan(g, me, u);
    if (on) h += n.field > r0 ? P(`年輪は今夜${r0}から${n.field}になります。`) : '';
    else if (!D[u.id].rest && u.id !== 'tanemaki') h += E.RINGERS.includes(u.id) ? '' : P(`今の年輪は${r0}です。`);
    else h += P(`控えに置くと、今夜は年輪が${r0}→${n.field}になります。${D[u.id].rest ? `自分にも${say(`+${n.atk - u.atk}/+${n.hp - u.hp}`)}が加わります。` : ''}`);
    if (w && w.wait !== w.now) h += P(`3夜たつと、${w.wait > w.now ? '控えで1夜待った' : 'すぐ舞台に出した'}ほうが旅団の攻撃力と体力の合計が${Math.abs(w.wait - w.now)}多くなります。`);
  }
  return h;
}
/* 「これを強化する」を押すと出る、強化の仕方（ユーザーの指定 2026-12-25）。縦長の画面では注釈を、横長の画面では札を押すと開く。図鑑・1人選ぶ・戦いの横長の画面では、初めから出す */
let impOpen = null;
const inNote = () => isPort() && !modal && !(me && me.discover) && !!document.getElementById('ntx'), impFold = () => inNote() || (isPort() && touchy());   // 注釈そのものを押して開く画面
const impMine = u => view === 'shop' && !modal && !!me && me.shop.concat(me.board, me.hand).includes(u), impShown = u => (impFold() ? impOpen === u.uid : isPort() || !impMine(u) || sel === u.uid);   // 横長の画面では、札を押して選ぶと開く
const IMP = 'これを強化する', impBtn = (t, u) => (t.includes(IMP) ? t.replace(/これを強化する([。、）]?)/, (_, e) => `<span class="impw"><button type="button" class="impr" data-imp="${u.uid}" aria-expanded="${impShown(u)}">${IMP}</button>${e}</span>`) : t);
function howUp(u) {
  const L = [], P0 = mineNow(u) ? me : undefined, up = E.upOf(u, P0);
  if (up && up.add) {
    L.push(`団員を雇うたびに、増える量が${up.add}ずつ大きくなります${P0 ? `（次に雇うと${say(`+${up.now}/+${up.now}`)}、その次は${say(`+${up.next}/+${up.next}`)}）` : '（出店のランクが1のとき）'}。`, '出店のランクが上がるほど大きくなります。');
    if (!u.golden) L.push(`<b>「極」</b>増える量が2倍になります。`);
  } else if (up) {
    if (up.full) L.push(`上限の${up.now}倍になっています。`);
    else L.push(`この力が働いた夜ごとに+${up.step}倍ずつ上がります（次は${up.next}倍）。`);
    if (!u.golden) L.push(`<b>「極」</b>${up.now}倍→${E.upOf(Object.assign({}, u, { golden: true }), P0).now}倍になります。`);
    if (up.sap) L.push(`<b>年輪</b>1たまるごとに+${up.sap[0]}倍ずつ上がります${P0 ? `（今は+${up.sap[1]}倍）` : ''}。`); if (up.cap) L.push(`<b>上限</b>${up.cap}`); if (up.lo) L.push(`<b>下限</b>弱い団員でも${say(`+${up.lo}/+${up.lo}`)}は加わります。`);
  } else return '';
  return `<div class="howup"><b class="ph1">強化の仕方</b>${L.map(t => `<p>${t}</p>`).join('')}</div>`;
}
document.addEventListener('click', e => {   // 注釈を押すと開き、もう一度押すと閉じる
  const b = e.target.closest && e.target.closest('.impr'); if (!b) return;
  e.stopPropagation(); e.preventDefault(); if (!impFold()) return;
  impOpen = impOpen === b.dataset.imp ? null : b.dataset.imp; Sfx.play('pick');
  const tip = b.closest('#tip'), box = tip ? tip.querySelector('.txt') : document.getElementById('ntx');
  if (tip) { box.innerHTML = tipHTML(tipKey); tipMore(); } else refreshNote();
  const h = box && box.querySelector('.howup'); if (h) { box.scrollTop += h.getBoundingClientRect().top - box.getBoundingClientRect().top - lineH() * .2; if (tip) tipMore(); else moreMark(); }
}, true);
function markTip(u) {   // 札に付いた目印の意味
  if (view !== 'shop' || !me) return '';
  if (u === me.board[0] && banned('first')) return '<p class="tritip">禁止カード「一番乗り」のため、戦闘が始まるとすぐに倒れます。</p>';
  return '';
}
const exLine = u => { const L = E.KW.filter(k => u[k] && u.ex && u.ex[k]); return L.length ? `<wbr>${L.map(k => `<span class="nw">「${E.kwName(u, k)}」</span>`).join('<wbr>')}は数に入りません。` : ''; };   // 「戦闘開始時」の力や団長の力で付き、千両役者で残った技能
function kwLine(u) {   // 技能をあと何個持てるか
  if (view !== 'shop' || !me || u.sp || u.id === 'sumi' || D[u.id].clan === 'all' || !me.shop.concat(me.board, me.hand).includes(u)) return '';
  const a = E.kwLeft(u), t = E.kwMax(u); return `<p class="kwln"><span class="nw">${a ? `技能は<b>あと${a}個</b>持てます` : '技能はいっぱいです'}</span><wbr><span class="nw">（ランク${t}は${t}個まで）。</span>${exLine(u)}</p>`;
}
function unitTip(u) {
  const d = D[u.id], gm = u.golden ? 2 : 1, kws = E.KW.filter(k => u[k]), tr = d.token ? '' : d.skilled ? E.traitOf(d) : mineNow(u) ? traitNow(d.clan) : E.TRAITS[d.clan];
  let h = `<h3>${esc(d.name)}${u.golden ? '（極）' : ''}</h3><div class="sub">ランク${d.tier}・${E.CLANS[d.clan].name}<span class="st">・攻撃力${u.atk}・体力${Math.max(0, u.hp)}</span></div>`;
  const t = d.text ? d.text(gm, u, ringNow(u), numNow(u)) : '';
  if (t) h += `<p>${impBtn(esc(say(t)), u)}</p>`;
  if (!t && !kws.length && !tr) h += `<p>特別な能力はありません。</p>`;
  h += kwLine(u) + srcNote(u) + whoNote(u) + growNote(u) + (impShown(u) ? howUp(u) : !impFold() && t.includes(IMP) ? '<p class="imph">札を押すと強化の仕方が表示されます。</p>' : '') + markTip(u) + firstNote(u) + burnNote(u) + beenNote(u);
  if (/(^|。)名乗り: /.test(t) && banned('onplay')) h += '<p class="nope">禁止カードのため「名乗り」は働きません。</p>';
  if (tr) h += `<p class="trait"><b style="color:${E.CLANS[d.clan].col}">${E.CLANS[d.clan].name}の力</b>${esc(say(tr))}${u.golden && d.clan !== 'kiko' && d.clan !== 'all' ? '（「極」は2倍）' : ''}${bondNote(u)}</p>`;
  if (d.clan === 'none' && !d.token && !d.cost) h += `<p class="trait"><b style="color:${E.CLANS.none.col}">無所属</b>コイン${E.COST_NONE}枚で雇うことができます。</p>`;
  if (tr && d.clan === 'all') h += `<div class="six">${E.RACES.map(c => `<p><b style="color:${E.CLANS[c].col}">${E.CLANS[c].name}</b>${esc(say(mineNow(u) ? traitNow(c) : E.TRAITS[c]))}</p>`).join('')}</div>`;
  h += partsTip(u);
  h = h.replace('</div>', '</div>' + triTip(u));
  if (isPort() || !t.includes(IMP) || !impShown(u)) h += gloss((t + (tr || '')).split(d.name).join(''), kws, u);   // 横長の画面では、強化の仕方を出すあいだ、言葉の説明を引っこめる
  if (u.golden) h += `<p>「極」は同じ団員が3人そろった姿です。強さも能力も2倍になります。${u.reward ? `${prizeWay(u)}上のランクの団員を1人もらえます。` : ''}</p>`;
  return h;
}
const TIPS = {
  coin: `<h3>コイン</h3><p>団員を雇ったりアイテムを買ったりするときに使います。</p><p>団員は1人${E.COST_BUY}枚、入れ替えは${E.COST_REROLL}枚です。${CHEAP}</p><p>コインは毎晩もらえます。使い残しても次の夜に持ち越すことはできません。</p>`,
  hp: `<h3>体力</h3><p>戦闘に負けると減ります。0になると脱落です。</p><p>減る数は、相手の出店のランクと生き残った相手の団員のランクを足した数です。</p><p>1回に減る数には上限があります。第3夜までは${E.dmgCap(3)}、第7夜までは${E.dmgCap(7)}、第8夜からは${E.dmgCap(8)}です。</p>`,
  up: `<h3>出店のランク</h3><p>出店のランクを上げると、出てくる団員のランクも上がります。出店に並ぶ団員の人数も増えます。</p><p>ランクを上げるのに必要なコインは毎晩1枚ずつ減ります。</p><p>「出店のランク」で強さが決まる団員も強くなります。</p>`,
  get reroll() { return `<h3>入れ替え</h3><p>出店の札をすべて新しい札に入れ替えることができます。</p>${banned('reroll') ? `<p>「入れ替え 禁止」のため、毎夜${E.BAN_ROLL}回までです。今夜はあと${E.rollLeft(me)}回です。</p>` : ''}`; },
  freeze: `<h3>取り置き</h3><p>出店の札を次の夜まで残しておくことができます。</p>`,
  go: `<h3>戦闘開始</h3><p>押すと戦闘画面へ進みます。</p>`,
  way: `<h3>自動とマニュアル</h3><p>自動を選ぶと攻撃する相手が自動で決まります。</p><p>マニュアルを選ぶと好きな相手を選んで攻撃できます。</p>`,
  get star() { return starTip(); }
};
const shareOf = id => (id === 'toishi' ? '攻撃力' : id === 'kinotate' || id === 'kubiwa' ? '体力' : '攻撃力と体力');   // 機巧に使うと、舞台の機巧全員で増えるもの
function spellTip(id, zone) {
  const s = S[id], keep = s.target && id !== 'utsushie';
  const how = s.target ? [zone === 'shop' ? `使いたい団員の上に引っ張ると、コイン${s.cost}枚で買ってすぐに使えます。` : '使いたい団員の上に引っ張って重ねてください。', keep ? '効果はその団員にずっと残ります。' : '']
    : [zone === 'shop' ? `舞台に引っ張ると、コイン${s.cost}枚で買ってすぐに使えます。` : '舞台に引っ張ると使えます。', id === 'shippo' ? '選んだアイテムは控えに入り、好きなときに使うことができます。' : ''].concat(s.gate ? [gateNote(id).replace(/<[^>]+>/g, '')] : []);
  return `<h3>${esc(s.name)}</h3><div class="sub">アイテム・${s.gate ? '行商人からもらえます' : `ランク${s.rank}・コイン${s.cost}枚`}</div><p>${esc(say(E.itemText(id, me)))}</p>${view === 'shop' && me && !modal && E.twiceOf(me, id) > 1 ? `<p class='tritip'>「${D.futago.name}」の力で${E.twiceOf(me, id)}回働きます。</p>` : ''}${me && me.itemUp && E.itemText(id, me) !== s.text ? `<p class="trait"><b style="color:${E.CLANS.hoshi.col}">アイテム強化 +${me.itemUp}%</b>強化前の効果: ${esc(say(s.text))}</p>` : me && me.itemUp && id === 'hoshisuna' ? '<p class="tritip">「アイテム強化」をしても1.5倍のままです。</p>' : ''}${me && view === 'shop' && (E.KIKO_ITEMS.includes(id) || id === 'ozara' || id === 'senryo') && me.board.some(u => E.isC(u, 'kiko')) ? `<p class="trait"><b style="color:${E.CLANS.kiko.col}">機巧の力</b>${s.target ? `機巧に使うと舞台の機巧全員の${shareOf(id)}が増えます。${id === 'kinotate' || id === 'kubiwa' ? '「かばう」は使った団員だけに付きます。' : ''}出店に並ぶ機巧もずっと強くなります。` : '舞台に機巧がいるので、出店に並ぶ機巧も1人分だけずっと強くなります。'}</p>` : ''}${gloss(s.text)}<div class="useit"><b>使い方</b>${how.join('')}</div>`;
}
function tipHTML(key) {
  const k = key.slice(0, 1), v = key.slice(2);
  if (k === 'd') return unitTip(proto(v));
  if (k === 's') return spellTip(v, 'shop');
  if (k === 'c') { const c = E.capOf(v); return `<h3>${esc(c.name)}</h3><div class="sub">${E.BOSSES[v] ? 'この章のボス' : '団長'}${c.skill ? '・使う力（1夜に1回）' : '・いつも働く力'}</div><p>${c.skill && c.skill.cost ? `コイン${c.skill.cost}枚: ` : ''}${esc(capSay(c, me && g && me.cap === v ? me.maxHp : 0))}</p>${me && g && v === 'suzu' && me.cap === 'suzu' && !banned('captain') ? `<p class="tritip">${E.bellNight(g) ? '今夜は「戦闘開始」を押すともらえます。' : '今夜はもらえません。次は明日の夜です。'}</p>` : ''}${me && g && v === 'mari' && me.cap === 'mari' && !banned('captain') ? `<p class="tritip">${me.mari ? `今夜出店に並ぶ団員の攻撃力と体力は${me.mari}ずつ増えています。` : ''}今のランクなら次の夜は${me.rank + 1}ずつ増えます。</p>` : ''}${me && v === 'hagane' && me.cap === 'hagane' && !banned('captain') ? `<p class="tritip">今はボタンを押すたびに+${E.HAGANE * me.rank}%増えます。</p>` : ''}${me && v === 'hina' && me.cap === 'hina' && !banned('captain') ? `<p class="tritip">今は毎晩${me.pay || 0}枚多くもらえます。</p>` : ''}${me && v === me.cap && banned('captain') ? '<p class="nope">禁止カードのためこの力は働きません。</p>' : ''}${gloss(c.text)}`; }
  if (k === 'x') return banTip();
  if (k === 'q') return stTips[+v] || '';
  if (k === 'm') return CHIP_TIP[v]();
  if (k === 'b') { const t = v === 'coin' && me && me.cap === 'roku' ? TIPS.coin.replace('枚、入れ替え', '枚（今のランクは1枚安い）、入れ替え') : TIPS[v] || ''; return v === 'coin' && me && me.banGot ? t + `<p class="tritip">今夜は禁止カードの代わりに${me.banGot}枚多くもらいました。</p>` : t; }
  if (k === 'y') return landTip();
  if (k === 'p') { const p = g.players[+v], c = E.capOf(p.cap); return `<h3>${esc(p.name)}</h3><div class="sub">${rankText(+v)}</div>${p.alive && !noRank() ? '<p>順位は体力の多い順に決まります。</p>' : ''}<p>${esc(capSay(c, p.maxHp))}</p><p>押すと、最後に見た旅団を確認することができます。</p>`; }
  if (k === 'u') {
    if (v === 'shopspell' && me && me.spell) return spellTip(me.spell, 'shop');
    const all = me ? me.shop.concat(me.board, me.hand) : [];
    const u = all.find(x => x.uid === v) || cmap[v];
    if (!u) return '';
    return u.sp ? spellTip(u.sp, 'hand') : (view === 'combat' && man && man.ask ? (v === man.ask.from ? '<p class="tritip">敵の団員まで引っ張ると攻撃します。</p>' : aimTip(v)) : '') + unitTip(u);
  }
  return '';
}
let tipKey = '';
function showTip(el) {
  if (ending) return;
  if (isPort() && !modal && !(me && me.discover) && document.getElementById('ntx')) { if (el.dataset.tip !== noteKey) { noteKey = el.dataset.tip || null; refreshNote(); } return; }
  if ((drag && drag.on) || (pull && pull.on)) return;
  const key = el.dataset.tip || '', h = tipHTML(key);
  if (!h) { hideTip(); return; }
  let x = null; const v = key.slice(2);
  if (key[0] === 'd') x = proto(v); else if (key[0] === 's') x = { uid: 't', sp: v };
  else if (key[0] === 'u') x = v === 'shopspell' ? { uid: 't', sp: me.spell } : (me ? me.shop.concat(me.board, me.hand).find(q => q.uid === v) : null) || cmap[v];
  const hand = el.dataset.zone === 'hand', card = x && !hand && !el.closest('.dialog:not(.book)') ? tokHTML(x, { tip: '' }) : '';
  tipKey = key; tipEl.innerHTML = card + `<div class="txt">${h}</div>`; tipEl.style.display = 'flex';
  const tx = tipEl.lastElementChild; if (!isPort()) for (const n of [540, 620, 700, 780, 860, 960, 1080]) { if (tx.offsetHeight <= innerHeight - 12) break; tx.style.width = `calc(var(--p) * ${n})`; } if (!isPort()) for (const c of ['tight', 'brief', 'fine', 'fine2']) { if (tx.offsetHeight <= innerHeight - 12) break; tx.classList.add(c); }
  if (isPort()) { tx.scrollTop = 0; tipMore(); tipEl.classList.toggle('tiphi', !!el.closest('.stbody') && el.getBoundingClientRect().bottom > innerHeight - tipEl.offsetHeight - 4); }
  let r = el.getBoundingClientRect(); if (hand) { const p = el.offsetParent.getBoundingClientRect(), c = p.left + el.offsetLeft + el.offsetWidth / 2, k = el.offsetWidth * .73, b = p.top + el.offsetTop + el.offsetHeight; r = { left: c - k, right: c + k, top: b - el.offsetHeight * 1.45, bottom: b, height: el.offsetHeight * 1.45 }; }
  const tw = tipEl.offsetWidth, th = tipEl.offsetHeight, W = innerWidth, H = innerHeight;
  let X = r.right + 14; if (X + tw > W - 6) X = r.left - tw - 14;
  let Y = r.top + r.height / 2 - th / 2;
  if (X < 6) {
    const mid = app.querySelector('.mid'), shopCard = el.dataset.zone === 'shop' || el.dataset.zone === 'spell';
    X = Math.max(6, Math.min(W - tw - 6, r.left)); Y = r.top - th - 8;
    if (Y < 6 || shopCard) Y = shopCard && mid ? (el.dataset.zone === 'spell' && handFull() && S[me.spell].target ? mid.getBoundingClientRect().top - th - 4 : mid.getBoundingClientRect().bottom + 4) : r.bottom + 8;   // 「雇う」のボタンを隠さない
  }
  tipEl.style.left = X + 'px'; tipEl.style.top = Math.max(6, Math.min(H - th - 6, Y)) + 'px'; offBar(el);
  const gd = app.querySelector('.guide'), a = tipEl.getBoundingClientRect(), b = gd && gd.getBoundingClientRect();   // 案内と重なるときは、案内を引っこめる
  document.body.classList.toggle('tip-on', !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
}
function tipMore() { const cap = tipEl.querySelector('.txt[data-cap]'); if (cap) { tipEl.classList.toggle('more', cap.scrollTop + cap.clientHeight < cap.scrollHeight - 6); return; } const x = tipEl.querySelector('.txt'), over = x && isPort() ? (x.style.maxHeight = '', x.scrollHeight - x.clientHeight) : 0, few = over > 0 && over <= 14, long = over > 14; if (few) x.style.maxHeight = 'none'; if (x) x.classList.toggle('tsc', long); tipEl.classList.toggle('more', long && x.scrollTop + x.clientHeight < x.scrollHeight - 6); }
tipEl.addEventListener('scroll', tipMore, true); ['pointerover', 'pointerdown'].forEach(k => tipEl.addEventListener(k, e => { if (e.pointerType !== 'mouse') e.stopPropagation(); }));   // 説明を指で送っても閉じない
tipEl.addEventListener('click', () => { const x = tipEl.querySelector('.txt.tsc, .txt[data-cap]'); if (x) x.scrollTo({ top: tipEl.classList.contains('more') ? x.scrollTop + x.clientHeight * .8 : 0, behavior: 'smooth' }); });
function offBar(el) {
  if (isPort() || view !== 'shop' || modal || !byTouch() || !sel || tipKey !== 'u:' + sel) return;
  const b = [...app.querySelectorAll('.phase-shop .mid .btn')].filter(x => x.offsetWidth).map(x => x.getBoundingClientRect()); if (!b.length) return;
  const top = Math.min(...b.map(x => x.top)), bot = Math.max(...b.map(x => x.bottom)), a = tipEl.getBoundingClientRect(); if (a.bottom <= top || a.top >= bot || a.right <= Math.min(...b.map(x => x.left)) || a.left >= Math.max(...b.map(x => x.right))) return;
  const low = el.dataset.zone === 'shop' || el.dataset.zone === 'spell', room = low ? innerHeight - bot - 8 : top - 8, k = tipEl.querySelector('.tok'), tx = tipEl.querySelector('.txt'), max = innerWidth - 12; if (k) k.remove();
  const fits = () => tx.offsetHeight <= room, one = Math.min(max, 520);
  for (let w = tx.offsetWidth; !fits() && w < one;) { w = Math.min(one, w * 1.12); tx.style.width = w + 'px'; }
  if (!fits()) { tx.innerHTML = `<div class="tcol2">${tx.innerHTML}</div>`; for (let w = Math.min(max, 540); ; w = Math.min(max, w * 1.1)) { tx.style.width = w - (tx.offsetWidth - tx.clientWidth) + 'px'; if (fits() || w >= max) break; } }
  if (!fits()) tx.classList.add('tight');
  if (!fits()) { tx.style.maxHeight = room + 'px'; tx.dataset.cap = 1; tx.scrollTop = 0; tipMore(); }
  const r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; tipEl.style.top = (low ? Math.min(bot + 4, innerHeight - h - 4) : Math.max(4, top - h - 4)) + 'px';
}
function hideTip() { tipEl.style.display = 'none'; document.body.classList.remove('tip-on'); }

/* ---------- 番付 ---------- */
function snapRoster() { return g.players.map(p => ({ hp: p.hp, rank: p.rank, alive: p.alive, place: p.place, streak: p.streak })); }
/* 今の順位。生き残りは体力の多い順（同じ体力なら同じ順位）、脱落した人は決まった順位 */
const rankOf = (data, i) => data[i].alive ? 1 + data.filter(p => p.alive && p.hp > data[i].hp).length : data[i].place;
const noRank = () => g.turn === 1 && !(view === 'combat' && combatDone);   // 最初の戦いが終わるまでは、順位がない
function rankText(i) { const p = g.players[i]; return p.alive ? (noRank() ? '' : `今${rankOf(snapRoster(), i)}位・`) + `体力${p.hp}・出店のランク${p.rank}` + (p.streak >= 2 ? `・${p.streak}連勝中` : '') : `${p.place}位で脱落`; }
function rosterHTML(data) {
  data = data || snapRoster();
  const order = g.players.map(p => p.idx).sort((a, b) => (data[b].alive - data[a].alive) || (data[b].alive ? data[b].hp - data[a].hp : data[a].place - data[b].place)), none = noRank();
  const foe = view === 'shop' ? (me.alive ? me.nextOpp : -1) : report && report.human && !report.human.ghost ? report.human.opp : -1;
  return order.map(i => {
    const p = g.players[i], d = data[i], n = rankOf(data, i), name = nmOf(i);
    return `<button class="pl${i === ME ? ' me' : ''}${netOn && i !== ME && i < g.seats ? ' hu' : ''}${d.alive ? '' : ' dead'}${i === foe ? ' next' : ''}" data-act="peek" data-i="${i}" data-pl="${i}" data-tip="p:${i}" aria-label="${d.alive && none ? '' : n + '位 '}${esc(p.name)}">${por(p.cap)}${d.alive && none ? '' : `<span class="rnk n${n}"><b>${n}</b>位</span>`}${d.alive ? `<span class="hpb">${Math.max(0, d.hp)}</span><span class="st">${d.rank}</span>${d.streak >= 2 ? `<span class="sk">${d.streak}連勝</span>` : ''}` : '<span class="out">脱落</span>'}<span class="nm${nmL(i)}">${i === foe && view === 'shop' ? '次 ' : ''}${name}</span></button>`;
  }).join('');
}

/* ---------- 種族ごとの育ち具合 ---------- */
/* 結束: いちばんそろっている種族と、その段階 */
function topBond() {
  if (!me || banned('same')) return null; let b = null;
  E.RACES.forEach(c => { const n = E.bondCount(me, c); if (n && (!b || n > b.n || (n === b.n && c === E.mainClan(me)))) b = { c: c, n: n, k: E.bondOf(n, c) }; }); return b;
}
const bondMap = () => { const m = {}; if (!banned('same')) E.RACES.forEach(c => { m[c] = E.bondOf(E.bondCount(me, c), c); }); return m; };
function bondNote(u) {   // 今の結束で、種族の力が何倍になっているか
  if (view !== 'shop' || D[u.id].clan === 'none') return ''; if (![].concat(me.board, me.hand, me.shop).some(x => x === u)) return '';
  const k = Math.max(...E.RACES.filter(c => E.isC(u, c)).map(c => bondMap()[c] || 1)); return k > 1 ? `<em class="bk">結束で${k}倍</em>` : '';
}
const bondRule = () => `舞台に同じ種族が${E.BOND[0]}人そろうと、その種族の力が${E.bondOf(E.BOND[0])}倍になります。${E.BOND[1]}人そろうと${E.bondOf(E.BOND[1])}倍です。機巧だけは${E.bondOf(E.BOND[0], 'kiko')}倍と${E.bondOf(E.BOND[1], 'kiko')}倍になります。`;
const AFF = { homura: ['潮族・影', '大きい団員・機巧'], ushio: ['「腐食」を使って機巧', '焔族'], kage: ['「腐食」を使って機巧', '焔族'], kiko: ['焔族', '「腐食」を持つ相手'] };   // 得意・苦手
const CHIP_TIP = {
  bond: () => { const b = topBond(); if (!b) return ''; const nm = E.CLANS[b.c].name, nx = E.BOND.find(x => x > b.n); return `<h3>${nm}の結束 ${b.n}人</h3><p>${b.k > 1 ? `今は${nm}の力が${b.k}倍になっています。` : ''}${nx ? `あと${nx - b.n}人そろうと${E.bondOf(nx, b.c)}倍になります。` : 'これが上限です。'}</p><p class="trait"><b style="color:${E.CLANS[b.c].col}">${nm}の力</b>${esc(say(traitNow(b.c)))}</p>${AFF[b.c] ? `<p>得意な相手は${AFF[b.c][0]}、苦手な相手は${AFF[b.c][1]}です。</p>` : ''}${banned('clan') ? '' : `<p>出店のランクが${E.FAVOR[0]}になると、舞台でいちばん多い種族の団員が必ず1人出店に並びます。ランク${E.FAVOR[1]}からは2人並びます。</p>`}`; },
  mk: () => `<h3>機巧強化 +${me.mkA || 0}/+${me.mkH || 0}</h3><p>出店に並ぶ機巧の攻撃力が${me.mkA || 0}、体力が${me.mkH || 0}増えています。舞台の機巧にアイテムを使うと、その機巧が強くなった分だけさらに増えます。</p><p>アイテムで増える攻撃力と体力は舞台の他の機巧にも加わります。技能は使った団員だけに付きます。</p><p>${['zenmai', 'haihin'].map(i => `「${D[i].name}」`).join('')}が戦闘で出す機巧にも、この半分が付きます。</p>`,
  pay: () => `<h3>毎晩のコイン +${me.pay}</h3><p>次の夜からもらえるコインが毎晩${me.pay}枚多くなります。「${E.CAPTAINS.hina.name}」の力で、団員が「極」になるたびに1枚ずつ増えます。</p>`,
  up: () => `<h3>出店の団員 ${shopNow()}</h3>${me.mari ? `<p>「${E.CAPTAINS.mari.name}」の力で、今夜出店に並ぶ団員の攻撃力と体力が${me.mari}ずつ増えています。入れ替えたあとに並ぶ団員も同じです。</p>` : ''}${me.shopUp || me.shopA ? `<p>出店に並ぶ団員全員の攻撃力が${(me.shopUp || 0) + (me.shopA || 0)}、体力が${me.shopUp || 0}増えています。これから並ぶ団員も同じです。</p>` : ''}`,
  burnt: () => { const n = E.coalOf(me), b = me.burnt || 0; return `<h3>炭 ${n}/${n}</h3><p>「炭」も他の団員も、1夜に何度でもくべることができます。</p><p>今出てくる「炭」の攻撃力と体力です。${E.COAL}人くべるごとに${E.COALUP}ずつ大きくなります。これまでに${b}人くべたので、あと${E.COAL - b % E.COAL}人くべると${n + E.COALUP}/${n + E.COALUP}になります。</p><p>炭が大きくなるほど次の団員の力も大きくなります。</p><p>${E.COALERS.map(i => D[i].name).join('・')}</p><p>焔族の種族の力は、炭が${E.FSTEP}大きくなるごとに+${E.FUP}/+${E.FUP}ずつ増えます。今は${say(`+${E.flameOf(me)}/+${E.flameOf(me)}`)}で、炭が${(Math.floor(n / E.FSTEP) + 1) * E.FSTEP}/${(Math.floor(n / E.FSTEP) + 1) * E.FSTEP}になると${say(`+${E.flameOf(me) + E.FUP}/+${E.flameOf(me) + E.FUP}`)}になります。</p>`; },
  ring: () => `<h3>年輪 ${me.ring || 0}</h3><p>団員ごとではなく、舞台全体で1つだけたまる数です。森霊の力で増える攻撃力と体力が、今は次の分だけ大きくなっています。</p><p><b>+${me.ring || 0}</b>（年輪の数）${E.RINGERS.map(i => D[i].name + (E.RMULT[i] ? `（この${E.RMULT[i]}倍）` : '')).join('・')}</p><p><b>+${E.halfOf(me.ring || 0)}</b>（年輪の半分）${E.HALFERS.map(i => D[i].name).join('・')}</p><p><b>+${E.leafOf(me)}</b>（1+年輪）森霊の種族の力</p><p>「年輪を増やす」力が働くたびに増えます。「土中育成」の団員を控えに置くと、今は1人につき毎晩${E.restOf(me)}（出店のランク×${E.REST}）ずつ増えます。</p>`,
  wave: () => `<h3>潮族の力 ${waveNow()}</h3><p>「護符」が割れるたびに、潮族の攻撃力と体力がずっと増える量です。「${D.amimoto.name}」「${D.odoriko.name}」「${D.okami.name}」「${D.kaijin.name}」「${D.banto.name}」「${D.shinen.name}」がこの量を増やします。「${D.shiomaneki.name}」は攻撃力だけを増やします。</p><p>${E.WAVERS.map(i => `「${D[i].name}」`).join('と')}の力も一緒に大きくなります。</p>`,
  shade: () => `<h3>影の力 ${shadeNow()}</h3><p>影の団員が倒れるたびに、その攻撃力と体力がずっと増える量です。「${D.kagefumi.name}」「${D.chochin.name}」「${D.kagenui.name}」「${D.yotaka.name}」「${D.nakime.name}」「${D.kagemusha.name}」がこの量を増やします。「${D.komori.name}」「${D.hakamori.name}」は攻撃力だけを増やします。</p><p>${E.SHADERS.map(i => `「${D[i].name}」`).join('')}の力も一緒に大きくなります。</p>`,
  gate: () => `<h3>関所</h3><p>この対戦が終わるまで、出店にランク${[1, 2, 3].filter(t => me.gate[t]).join('・')}の団員が並ばなくなります。</p>`,
  item: () => `<h3>アイテム強化 +${me.itemUp}%</h3><p>アイテムで上がる攻撃力と体力が${me.itemUp}%増えています。</p><p>${E.ITEMERS.map(i => `「${D[i].name}」`).join('')}の力で増える量も大きくなります。</p>`
};
/* 星霊の力: コイン1枚で、アイテムをずっと強くする */
const freeStar = () => !!me && me.cap === 'hagane' && !banned('captain');
function starTip() { return `<h3>アイテム強化（星霊の力）</h3><p>${freeStar() ? '無料' : 'コイン1枚'}で、アイテムで上がる攻撃力と体力をずっと「星霊のランク×${E.STAR_PCT}」%増やすことができます。</p><p>舞台の星霊1人につき1夜に1回使うことができます。${freeStar() ? '星霊がいない夜も1回使うことができます。' : ''}</p>${me && me.cap === 'hagane' && !banned('captain') ? `<p class="tritip">「${E.CAPTAINS.hagane.name}」の力で、1回ごとにさらに+${E.HAGANE * me.rank}%増えます（出店のランク${me.rank}×${E.HAGANE}）。</p>` : ''}${me && me.itemUp ? `<p>今は+${me.itemUp}%です。</p>` : ''}`; }
function starBtn() {
  const s = E.starPlan(g, me); if (!s) return '';
  return `<button class="btn starup" data-act="star" data-tip="b:star" aria-label="アイテム強化 +${s.pct}% ${s.cost ? 'コイン1枚' : '無料'}" ${me.gold < s.cost ? 'disabled' : ''}><i>アイテム強化</i><em${s.pct > 99 ? ' class="w"' : ''}>+${s.pct}%</em>${s.smith ? `<s>ハガネ+${s.smith}%</s>` : ''}<span>${s.cost ? '<b>1</b>' : '<q>無料</q>'}${s.left > 1 ? `<u>あと${s.left}回</u>` : ''}</span></button>`;
}
/* スマホの横木: 力の札が右へはみ出すとき、「機巧強化」「出店の全員」を短くし、まだ入らなければ後ろの札からしまう */
function barFit() {
  const bar = isPort() && app.querySelector('.phase-shop .hbar'); if (!bar) return;
  const c = [...bar.querySelectorAll('.chip')], b = bar.querySelector('.banchip'), R = e => e.getBoundingClientRect(), gap = R(bar).width / 112;
  const over = () => c.length && (R(c[c.length - 1]).right > (b ? R(b).left : R(bar).right) - gap || (b && R(b).right > R(bar).right + 1));
  if (over()) ['up', 'mk'].forEach(k => { const e = over() && bar.querySelector(`.chip[data-chip=${k}]`); if (e) e.querySelector('.sh1').textContent = k === 'mk' ? '強化' : e.querySelector('.lg').textContent; });
  while (c.length > 1 && over()) c.pop().remove();
}
/* 力の札を、出店の左端の札にかからない幅に収める（パソコンと横向き）。長い物は2行にし、縦に入りきらなければつめる。w: 使える幅 */
const emOf = t => [...t].reduce((a, c) => a + (c > '\u00ff' ? 1 : c === '.' ? .32 : c === '%' ? .9 : c === '/' ? .4 : .59), 0);
function chipFit(L, w) {
  const LV = [['', 39, 8, 28, 22], ['n5', 35, 5, 27, 22], ['n6', 30, 3, 24, 20]], H = 194;   // 段: 1行の高さ・すき間・数の字・名前の字
  let r; for (const [cls, h1, gap, fb, fl] of LV) {
    const c = L.map(x => { const lb = emOf(x[2]), v = emOf(String(x[4]).replace(/<[^>]*>/g, '')); if (lb * fl + 5 + v * fb + 16 <= w) return { two: false, h: h1 }; const fv = Math.min(fb, (w - 16) / v); return { two: true, fv: +fv.toFixed(1), h: Math.round(27 + fv * 1.08) }; });
    r = { cls, c, gap, sum: c.reduce((a, x) => a + x.h, 0) + gap * (L.length - 1) }; if (r.sum <= H) break;
  }
  r.s = Math.min(1, H / r.sum); return r;
}
function chipsHTML(goods) {
  const L = [], tb = topBond();
  if (tb && tb.n >= 2) { const nx = E.BOND.find(x => x > tb.n), nm = E.CLANS[tb.c].name; L.push(['bond', tb.c, nm + 'の結束', nm, `${tb.n}${nx ? `<i class="sl">/${nx}</i>` : ''}${tb.k > 1 ? `<i class="x">${tb.k}倍</i>` : ''}`]); }
  if (me.mkA || me.mkH) L.push(['mk', 'kiko', '機巧強化', '機巧強化', me.mkA === me.mkH ? '+' + kazu(me.mkA) : `+${kazu(me.mkA || 0)}/${kazu(me.mkH || 0)}`]);
  if (me.ring || me.board.concat(me.hand).some(u => !u.sp && (D[u.id].rest || RINGUP.includes(u.id)))) L.push(['ring', 'mori', '年輪', '年輪', me.ring || 0]);
  if (me.wUp || me.wA || me.board.concat(me.hand).some(u => E.WAVERS.includes(u.id))) L.push(['wave', 'ushio', '潮の力', '潮の力', me.wA ? waveNow() : '+' + plusNow('ushio')]);
  if (me.kUp || me.kA || me.board.concat(me.hand).some(u => E.SHADERS.includes(u.id))) L.push(['shade', 'kage', '影の力', '影の力', me.kA ? shadeNow() : '+' + plusNow('kage')]);
  if (me.board.concat(me.hand).some(u => !u.sp && (E.COALERS.concat(['sumiuri', 'hibana', 'hifuki', 'hanabi', 'kisho']).includes(u.id) || (me.burnt && E.isC(u, 'homura'))))) L.push(['burnt', 'homura', '炭', '炭', E.coalOf(me)]);
  if (me.itemUp) L.push(['item', 'hoshi', 'アイテム', 'アイテム', `+${kazu(me.itemUp)}%`]);
  if (me.pay) L.push(['pay', 'none', '毎晩コイン', '毎晩のコイン', '+' + me.pay]);
  if (me.shopUp || me.shopA || me.mari) L.push(['up', 'none', '全員', '出店の全員', shopNow()]);
  if (me.gate) L.push(['gate', 'none', '関所', '関所', [1, 2, 3].filter(t => me.gate[t]).join('') + '<i class="x">なし</i>']);
  if (isPort()) L.length = Math.min(L.length, banIds().length > 2 ? 2 : 3);   // 横木に入る数まで
  const one = (c, k) => `<span class="chip${k && k.two ? ' two' : ''}" data-tip="m:${c[0]}" data-chip="${c[0]}" style="--c:${E.CLANS[c[1]].col}${k && k.two ? `;--fv:${k.fv}` : ''}"><i class="lg">${c[2]}</i><i class="sh1">${c[3]}</i><b>${c[4]}</b></span>`, onStage = c => !isPort() && (c[0] === 'bond' || c[0] === 'ring');
  const M = L.filter(c => !onStage(c)), f = isPort() || !M.length ? null : chipFit(M, goods > 6 ? 122 : 138);
  return L.length ? `<div class="chips${f && f.cls ? ' ' + f.cls : ''}" style="--k:${L.length}${f && f.s < 1 ? `;--cs:${f.s.toFixed(3)}` : ''}">${M.map((c, i) => one(c, f && f.c[i])).join('')}${L.some(onStage) ? `<div class="stk">${L.filter(onStage).map(c => one(c)).join('')}</div>` : ''}</div>` : '';
}

/* ---------- 難易度と禁止カード ---------- */
let level = null, bans = [];
/* ---------- 友達との対戦 ---------- */
/* ME: 自分の席 / netOn: 友達との対戦の最中か / netv: 部屋の画面のどこか（door 入口・room 部屋） */
const N = window.Net; let ME = 0, netOn = false, netv = 'door', netMsg = '', netNote = '', netCodeIn = '', netInv = false, netT = 0, netAsked = '', netSentAt = 0;
const netDraw = () => { render(); app.classList.add('still'); };   // 友達の知らせで描き直すときは、出てくる動きをやり直さない
const nmOf = i => (i === ME ? 'あなた' : netOn && i < g.seats ? esc(g.players[i].name) : NICK[g.players[i].cap]);
const nmL = i => (netOn && i !== ME && i < g.seats ? ['', ' l6', ' l8'][g.players[i].name.length > 6 ? 2 : g.players[i].name.length > 4 ? 1 : 0] : '');   // 長い名前は、字を小さくする
const netWait = () => netOn && view === 'shop' && !!N.C && !!N.C.sent;
const netCaps = () => !!(N.C && N.C.caps && N.C.room && N.C.room.phase === 'caps');
const capList = () => (netCaps() ? N.C.caps.ch : E.captainChoices(seed, 3, bans));
const netName = () => { const n = document.getElementById('netName'), v = N.cleanName(n ? n.value : store.get('miyukiss-name')); store.set('miyukiss-name', v); return v; };
function seatState(x, i, phase) {
  if (x.left || x.bot) return ['コンピューターが交代中', 'bot']; if (!x.on) return ['つなぎ直しています', 'off'];
  if (phase === 'caps') return x.ready ? ['決まりました', 'ok'] : ['選んでいます', 'yet'];
  if (phase === 'play') return !x.alive ? ['脱落', 'bot'] : x.ready ? ['準備ができました', 'ok'] : ['準備中です', 'yet'];
  return x.away ? ['結果を見ています', 'yet'] : [i ? '準備ができました' : '部屋を作った人', 'ok'];
}
function netList() {
  const R = N.C && N.C.room; if (!R) return ''; const lobby = R.phase === 'lobby' || R.phase === 'over', boss = N.C.host && !N.C.solo;
  const li = R.seats.map((x, i) => { const s = seatState(x, i, R.phase), b = !boss || i === R.you ? '' : R.phase === 'lobby' ? `<button class="btn small" data-act="netOut" data-i="${i}">外す</button>` : !x.on && !x.bot && (R.phase === 'caps' || x.alive) ? `<button class="btn small" data-act="netLend" data-i="${i}">コンピューターに任せる</button>` : ''; return `<li class="${s[1]}${i === R.you ? ' me' : ''}"><b>${esc(x.name)}</b>${i === R.you ? '<u>あなた</u>' : ''}<span>${s[0]}</span>${b}</li>`; });
  return `<ul class="nseats${lobby ? ' all' : ''}">${li.join('')}</ul>`;
}
const NET_TROUBLE = { sig: 'サーバーにつながりません。電波の状態を確認してください。自動でつなぎ直しています。', nobody: '部屋が見つかりません。合言葉が正しいか確認してください。部屋を作った人が画面を閉じているとつながりません。', link: '相手のスマホやパソコンにつながりませんでした。もう一度つなぎ直しています。何度もつながらないときは、スマホの<span class="nw">Wi-Fi</span>を切り替えてみてください。それでもつながらないときは、2人とも同じ<span class="nw">Wi-Fi</span>につないでください。' };
function netHTML() {
  const c = N.C;
  if (netv === 'door' || !c) {
    const old = N.kept(true);
    return `<div class="select netsel"><h2>友達とあそぶ</h2>${netMsg ? `<p class="netmsg" role="alert">${esc(netMsg)}</p>` : ''}<section class="pbox nabout"><h3>離れていても遊べます</h3><ul><li>同じ<span class="nw">Wi-Fi</span>にいなくても、全員がインターネットにつながっていれば一緒に遊ぶことができます。</li><li>1人に1台スマホかパソコンを用意してください。アプリや会員登録は必要ありません。</li><li>2人から8人まで遊ぶことができます。空いた席にはコンピューターが入ります。</li></ul><button class="btn small" data-act="netHelp">詳しい説明<span class="nh2">・つながらないとき</span></button></section><div class="ndoor${netInv ? ' inv' : ''}">
      <section class="pbox nname"><h3>あなたの名前</h3><input id="netName" type="text" maxlength="8" autocomplete="off" enterkeyhint="done" placeholder="8文字まで" value="${esc(N.cleanName(store.get('miyukiss-name')))}"></section>
      ${netInv ? '' : '<section class="pbox"><h3>部屋を作る</h3><p>1人が部屋を作ります。5けたの合言葉が表示されるので友達に送ってください。</p><button class="btn primary" data-act="netMake">部屋を作る</button></section>'}
      <section class="pbox"><h3>友達の部屋に入る</h3><input id="netCode" type="text" inputmode="numeric" maxlength="5" autocomplete="off" enterkeyhint="go" aria-label="合言葉" placeholder="5けたの合言葉" value="${esc(netCodeIn)}"><button class="btn primary" data-act="netJoin">部屋に入る</button></section></div>
      <p class="lvnote">友達のスマホやパソコンと直接つなぎます。知っている人とだけ遊んでください。</p>
      <div class="nfoot"><button class="btn" data-act="toTitle">もどる</button>${old ? `<button class="btn primary netold" data-act="netBack">前の対戦（第${old.S ? old.S.turn : 1}夜）に戻る</button>` : ''}</div></div>${modalHTML()}`;
  }
  const R = c.room;
  if (!R || (!c.up && !c.host)) return `<div class="select netsel"><h2>部屋につないでいます</h2><section class="pbox nwait"><p class="ncode"><span>合言葉</span><b>${esc(c.code)}</b></p><p>${NET_TROUBLE[c.trouble] || '部屋を作った人を探しています。少しお待ちください。'}</p></section><div class="nfoot"><button class="btn" data-act="netLeave">やめる</button><button class="btn" data-act="netHelp">つながらないとき</button></div></div>${modalHTML()}`;
  const host = c.host, off = R.seats.filter(x => !x.on).length, away = R.seats.filter(x => x.away).length, one = R.seats.length < 2, L = E.LEVELS[R.level], can = host && !one && !off && !away;
  const why = !c.host ? (R.phase === 'over' ? '部屋を作った人が結果を見ています。' : '部屋を作った人が始めるのを待っています。') : one ? '友達が1人入ると始めることができます。' : off ? 'つながっていない人がいます。戻るまで待つか、その人を外してください。' : away ? '結果を見ている人が戻ると始めることができます。' : `${R.seats.length}人${R.seats.length < N.MAX ? `とコンピューター${N.MAX - R.seats.length}人` : ''}で始めます。`;
  const free = N.MAX - R.seats.length, wide = R.seats.length > 3;   // 人が多いときは、行を詰める
  return `<div class="select netsel"><h2>友達とあそぶ</h2><div class="nrm${wide ? ' many' : ''}">
    <section class="pbox ninv">${host && !c.openOk && !c.kept ? '<p class="nready">部屋を用意しています</p>' : `<div class="ncd"><h3>合言葉</h3><p class="nnum">${esc(c.code)}</p></div>`}${host && c.trouble ? `<p class="netmsg">${NET_TROUBLE[c.trouble]}</p>` : '<p class="nsend"><span>友達に合言葉かリンクを送ってください。</span><span class="x2">リンクを開くとこの部屋に参加できます。</span></p>'}
      <div class="nbtns">${navigator.share ? '<button class="btn primary" data-act="netShare">リンクを送る</button>' : ''}<button class="btn${navigator.share ? '' : ' primary'}" data-act="netCopy">リンクをコピー</button></div>${netNote ? `<p class="nok" role="status">${esc(netNote)}</p>` : ''}</section>
    <section class="pbox nset"><h3 id="nsD">難易度</h3>${host ? `<div class="nlvs ndif" role="radiogroup" aria-labelledby="nsD">${LVS.map(k => `<button class="btn small${k === R.level ? ' on' : ''}" role="radio" aria-checked="${k === R.level}" data-act="netLevel" data-k="${k}"${lvOpen(k) ? '' : ` disabled aria-label="${E.LEVELS[k].name}（まだ開いていません）"`}>${E.LEVELS[k].name}</button>`).join('')}</div>` : `<p class="nval"><b class="lv-${R.level}">${L.name}</b></p>`}
      <h3 id="nsB">禁止カード</h3>${host ? `<div class="nlvs nbs" role="radiogroup" aria-labelledby="nsB">${cardBtns(R.cards, 'netCards')}</div>` : `<p class="nval"><b>${cardSay(R.cards)}</b></p>`}
      <h3 id="nsC">開始コイン</h3><div class="ncoin${host ? '' : ' see'}" role="group" aria-labelledby="nsC">${coinStep(NET_WHO[0], R.purse[0], 'netCoin', 0, host)}${free ? coinStep(NET_WHO[1], R.purse[1], 'netCoin', 1, host) : ''}</div>
      <p class="nsay"><span>${L.say.replace(/<br[^>]*>/g, '').replace('相手', 'コンピューター')}</span>${L.hp ? `<span>あなたと友達は体力${L.hp}で始まります。</span>` : ''}${R.cards ? '<span>禁止カードは全員に同じものがかかります。</span>' : ''}${host && lvRec < LVS.length - 1 ? `<span class="nup">「${E.LEVELS[LVS[lvRec]].name}」で優勝すると次の難易度が開きます。</span>` : ''}</p></section>
    <section class="pbox nwho"><div class="nhd"><h3>集まった人（${R.seats.length}/${N.MAX}）</h3>${free ? `<span>あと${free}人まで参加できます</span>` : ''}</div>${netList()}</section></div>
    <div class="ngo"><button class="btn" data-act="netLeave">部屋を出る</button><p role="status">${why}</p>${host ? `<button class="gong${can ? ' ready' : ''}" data-act="netStart" ${can ? '' : 'disabled'}>始める</button><p class="lvnote"><span>対戦が終わるまで、この画面を開いたままにしてください。</span><span>閉じると部屋もなくなります。</span></p>` : '<span class="gsp"></span>'}</div></div>${modalHTML()}`;
}
/* 「戦いへ」を押したあと、全員がそろうまで */
function netWaitHTML() {
  if (!netWait()) return ''; const c = N.C;
  return `<div class="veil netveil" style="animation-delay:${Math.max(-.3, .35 - (Date.now() - netSentAt) / 1000).toFixed(2)}s"><div class="dialog netwait" role="dialog" aria-label="他の人を待っています"><h2>他の人を待っています</h2><p>全員が「戦闘開始」を押すと戦闘画面へ進みます。</p>${c.up ? netList() : '<p class="netmsg">通信が切れました。つなぎ直しています。</p>'}<button class="btn small" data-act="home">対戦から抜ける</button></div></div>`;
}
/* 脱落したあと、残りの人を見る */
function watchHTML() {
  const ps = g.players.slice().sort((a, b) => (b.alive - a.alive) || (a.alive ? b.hp - a.hp : a.place - b.place));
  return `<div class="over netwatch"><h1>${me.place}位でした</h1><p>他の人の対戦がまだ続いています（第${g.turn}夜）。最後の1人が決まると結果が表示されます。</p>
    <ol class="ranklist">${ps.map(p => `<li class="${p.idx === ME ? 'me' : ''}${p.alive ? '' : ' out'}"><span class="n">${p.alive ? `体力${p.hp}` : `${p.place}位`}</span>${por(p.cap)}<span class="rn${nmL(p.idx)}">${nmOf(p.idx)}</span></li>`).join('')}</ol>${N.C && N.C.up ? netList() : ''}<button class="btn" data-act="home">対戦から抜ける</button></div>${modalHTML()}`;
}
const netCapNote = () => (netCaps() ? `<div class="ncaps">${N.C.caps.cap ? '<p>全員が団長を選ぶと始まります。</p>' : '<p>他の人には違う団長が出ています。</p>'}${netList()}</div>` : '');
/* 通信が切れたことを、どの画面でも上に出す */
const netBarEl = document.createElement('div'); netBarEl.id = 'netbar'; netBarEl.setAttribute('role', 'status'); document.body.appendChild(netBarEl);
netBarEl.addEventListener('click', e => { if (e.target.closest('button')) act('netSolo'); });
function netBar() {
  clearTimeout(netT); const c = N.C, on = netOn && c && !c.host && !c.up && !c.over && !(modal && modal.bye); let h = '';
  if (on) { const long = c.gone || Date.now() - c.lostAt > 12000; if (!long) netT = setTimeout(netBar, 12300 - (Date.now() - c.lostAt)); h = `<span>${c.gone ? '部屋を作った人が抜けました' : c.trouble === 'nobody' ? '部屋を作った人の画面が閉じています。戻るのを待っています' : '通信が切れました。つなぎ直しています'}</span>${long ? '<button class="btn small">コンピューター相手に続ける</button>' : ''}`; }
  if (netBarEl.innerHTML !== h) netBarEl.innerHTML = h; netBarEl.className = h ? 'on' : '';
}
{ const f = FX.firework; FX.firework = (x, y, s) => { f(x, y, s); Sfx.play('firework', { x: x, v: fireV }); }; }   // 花火が開くたびに「ドン、パチパチ」。三本締めの邪魔をしない大きさで
const banDrop = () => bans.forEach((k, i) => setTimeout(() => { if (view === 'bans') { Sfx.play('page'); setTimeout(() => { const el = view === 'bans' && app.querySelectorAll('.bc-st')[i]; if (el) { const q = center(el); FX.hit(q.x, q.y, q.r.width * 1.6); quake(false); Sfx.play('stamp', { x: q.x }); } }, 620); } }, 420 + i * 420));
const copyOf = o => JSON.parse(JSON.stringify(o));
function netClear() { playToken++; ending = null; man = null; modal = null; sel = null; mode = null; toast = ''; hideTip(); if (drag) dropDrag(); fxLayer.innerHTML = ''; FX.clear(); UG.clear(); lastBoards = null; bannerEl.className = ''; }
function netShop() { g = E.netLocal(N.C.S, ME); me = g.players[ME]; bans = Object.keys(me.ban || {}); enterShop(); }
function netWatch() { g = copyOf(N.C.S); me = g.players[ME]; logEnd(); view = 'watch'; bannerEl.className = ''; }
function netOver() { g = copyOf(N.C.S); me = g.players[ME]; if (g.seats < N.MAX || N.C.solo) lvClear(); logEnd(); view = 'over'; bannerEl.className = ''; Sfx.play(me.place === 1 ? 'champ' : 'over'); if (me.place === 1) fires(); }
function netShow(why) {   // 届いた対戦の、今の夜を出す
  const c = N.C; if (!c || !c.S) return; netClear(); ME = c.idx; netOn = true; level = c.level;
  if (why === 'begin') { kept = []; keptSeen = 0; seen = {}; report = null; starSaid = false; tutGo(tutNew()); if (Sfx.since('go') > 1.5) Sfx.play('go'); Sfx.play('begin'); }
  if (c.over) netOver(); else if (!c.S.players[ME].alive) netWatch(); else { netShop(); const t = { lent: '対戦に戻りました。いない間はコンピューターが代わりに動かしていました。', behind: 'つなぎ直しました。この夜の始めから続けます。', back: '対戦に戻りました。この夜の始めから続けます。', fix: '他の人とそろえるため、この夜の始めに戻しました。', kept: '続きから始めます。' }[why]; if (t) toast = t; if (why === 'begin') logStart(1); }
  render();
}
function netSend() { ending = null; sel = null; mode = null; if (!netOn || !N.C) return; N.pack(g); netSentAt = Date.now(); render(); }   // 「戦いへ」: 自分の旅団を送って、全員を待つ
function netQuit() { N.leave(); netClear(); netOn = false; ME = 0; g = null; me = null; view = 'title'; netNote = ''; render(); setTimeout(toNew, 0); }
function netResume(old) {   // 開き直したとき、前の部屋に戻る
  const r = N.resume(old); if (!r) return false; const u = r.ui || {}, c = () => N.C; rec = u.rec || null; netv = 'room'; view = 'net'; level = r.level;
  if (r.caps && !r.S) Pics.need('game', () => { if (!netCaps()) return; bans = c().caps.bans; view = 'select'; render(); });
  else if (r.S && r.idx >= 0) { netOn = true; ME = r.idx; Pics.need('game', () => { if (!c() || !c().S) return; if (!c().over && u.g && u.g.turn === c().S.turn && c().S.players[ME].alive) { g = u.g; me = g.players[ME]; bans = Object.keys(me.ban || {}); enterShop(); toast = c().sent ? '' : '続きから始めます。'; render(); } else netShow('kept'); }); }
  render(); return true;
}
if (N && N.ok) Object.assign(N.H, {
  draw(old) { const R = N.C && N.C.room; netBar(); if (old && R && R.seats.length > old.seats.length) Sfx.play('merchant'); if (!modal && !drag && ((view === 'net' && netv === 'room') || (view === 'select' && netCaps()) || netWait() || view === 'watch')) netDraw(); },
  caps(again) { if (again && (view === 'select' || view === 'bans')) { netDraw(); return; } Pics.need('game', () => { if (!netCaps()) return; netClear(); netOn = false; ME = 0; g = null; me = null; const c = N.C.caps; level = N.C.level; bans = c.bans; view = bans.length && !c.cap ? 'bans' : 'select'; if (Sfx.since('go') > 1.5) Sfx.play('go'); render(); if (view === 'bans') banDrop(); }); },
  state(why) { Pics.need('game', () => netShow(why)); },
  night(R, before, packs) {
    if (view === 'watch') { if (N.C.over) netOver(); else netWatch(); render(); return; } if (view !== 'shop' || !netOn || !R.report.of[ME] || !packs[ME]) { if (view === 'shop' && netOn) netShow('behind'); return; }
    if (drag) dropDrag(); hideTip(); modal = null; const was = {}; packs[ME].p.board.concat(packs[ME].p.hand || []).forEach(u => { if (!u.sp) was[u.uid] = [u.atk, u.hp, Object.assign({}, u)]; });
    rosterData = before.players.map((p, i) => { const q = packs[i] ? packs[i].p : p; return { hp: q.hp, rank: q.rank, alive: p.alive, place: p.place, streak: p.streak }; });
    g = R.g; me = g.players[ME]; report = R.report; report.human = report.of[ME]; man = null; ending = null;
    kept = keptOf(was); handWas = was; logNight();
    sel = null; mode = null; skip = false; combatDone = false; view = 'combat'; render(); playCombat();
  },
  fix() { if (view === 'watch' || (view === 'shop' && netOn)) netShow('fix'); },
  final() { if (view === 'combat' && netOn) return; if (view === 'over' && netOn) { const o = g; g = Object.assign(copyOf(N.C.S), { lvSaw: o.lvSaw, lvUp: o.lvUp }); me = g.players[ME]; render(); return; } Pics.need('game', () => netShow('final')); },
  bye() {
    const c = N.C; netBar(); if (!netOn || !c.S || (c.over && view !== 'over' && view !== 'combat')) { if (view === 'over') return; N.leave(); this.stop('closed'); return; }
    if (c.over || (view === 'combat' && !combatDone)) return; if (drag) dropDrag(); hideTip(); modal = { bye: 1 }; netBar(); render();   // 戦いの途中なら、上の帯だけ出して、終わってから聞く
  },
  stop(why, v) {
    netClear(); netOn = false; ME = 0; g = null; me = null; view = 'net'; netv = 'door';
    netMsg = { ver: v > V ? 'このゲームの版が古いようです。ページを開き直してからもう一度入ってください。' : '部屋を作った人のゲームの版が古いようです。ページを開き直してもらってください。', full: 'この部屋はもう8人そろっています。', busy: 'この部屋は対戦の途中です。終わってから入ってください。', moved: '他の画面からこの対戦に入り直しました。', out: '部屋を作った人があなたを部屋から外しました。', closed: '部屋を作った人が部屋を閉じました。' }[why] || '部屋に入ることができませんでした。';
    render(); netBar();
  },
  snap() { if (ln) { const k = ln.keep; return k.netOn && k.g && k.me ? { view: k.view, g: k.view === 'shop' ? k.g : null, rec: k.rec } : null; } return netOn && g && me ? { view: view, g: view === 'shop' ? g : null, rec: rec } : null; }
});
if (N && N.ok) ['caps', 'state', 'night', 'fix', 'final', 'bye', 'stop'].forEach(k => { const f = N.H[k]; N.H[k] = function () { if (ln) lnStop(); return f.apply(this, arguments); }; });   // 練習の間に対戦が動いたら、練習をやめて対戦に戻る
const foeSay = l => (l.foe ? `相手のコインは${l.each > 1 ? '2夜に1回' : '毎晩'}${Math.abs(l.foe)}枚${l.foe > 0 ? '多く' : '少なく'}なります。` : '');   // 説明は、実際に使う数字から作る
const LV_ART = { easy: ['s', 'onigiri'], normal: ['u', 'shihan'], hard: ['u', 'soken'], super: ['u', 'tokoyo'], inferno: ['u', 'entei'] };
let pickLv = E.LEVELS[store.get('edogate-level')] ? store.get('edogate-level') : 'easy', pickN = E.CARDS.includes(+store.get('edogate-cards')) ? +store.get('edogate-cards') : 0;   // 難易度と、禁止カードの枚数。前にえらんだ物を覚えておく
const purseFit = n => Math.max(E.PURSE, Math.min(E.PURSE_MAX, Math.floor(+n) || E.PURSE)), pickC = [0, 1].map(i => purseFit(String(store.get('edogate-purse') || '').split('-')[i]));   // 開始コイン（自分、相手）
/* 記録 edogate-open = 下から続けて優勝した難易度の数。えらべるのは、その1つ上まで */
const LVS = Object.keys(E.LEVELS);
let lvRec = Math.max(0, Math.min(LVS.length, Math.floor(+store.get('edogate-open')) || 0)), lvNew = '', lvRang = '';   // lvNew: たったいま開いた難易度。lvRang: 開いた曲を、もう鳴らした難易度
const lvOpen = k => LVS.indexOf(k) <= lvRec, lvBefore = k => E.LEVELS[LVS[LVS.indexOf(k) - 1]].name;
const lvKept = () => store.get('edogate-open') === String(lvRec);   // この画面で記録が残るか
function lvSet(n) { lvRec = n; store.set('edogate-open', String(n)); lvNew = LVS[n] || ''; if (lvNew) { pickLv = lvNew; store.set('edogate-level', pickLv); } }
/* 対戦が終わったとき。えらべるいちばん上の難易度で優勝したら、1つ上を開く。同じ試合で2度は付けない */
/* ---------- 対戦の記録（分析の画面で使う）。1試合1件
   m: 0=1人 1=友達と 2=ストーリー  l: 難易度（ストーリーは章の番号）  n: 禁止カード  c: 団長  h: 人の数  q: 参加者の数  p: 順位  d: 最後の夜
   w: 開始コイン [自分, 相手]（ふつうの3枚どうしなら、書かない）
   夜ごとの列（1文字目が第1夜） → f: 勝ち負け(WLD。?は見られなかった夜)  o: 相手の種族  r: 出店のランク  hp: 残りの体力  g: 使わずに残したコイン
   u: 舞台に出した団員 {id: [夜の数, 延べ人数, 極になったか]}  y: 雇った数  i: 使ったアイテムの数  e: 入れ替えた数  z: 最後の舞台  x: いちばん大きくなった団員  k: 最後の種族  s: 秒 */
const LOG_KEY = 'edogate-log', LOG_MAX = 1000, LOG_CLAN = { kiko: 'k', mori: 'm', ushio: 'u', homura: 'h', kage: 's', hoshi: 'o' };
let rec = null, logs = null;   // rec: いま遊んでいる対戦。logs: 終わった対戦（保存できない場所でも、ページを閉じるまでは残る）
function logRead() { if (!logs) { try { logs = JSON.parse(store.get(LOG_KEY)) || []; } catch (e) { logs = []; } if (!Array.isArray(logs)) logs = []; logs = logs.filter(x => x && x.v === 1 && x.p > 0); } return logs; }
function logStart(m) { rec = { v: 1, t: Math.round(Date.now() / 1000), b: V, m: m, l: g.tale ? g.tale.ch : g.level, n: Object.keys(me.ban || {}), c: me.cap, h: m === 1 ? g.seats : 1, q: g.players.length, d: 0, f: '', o: '', r: '', hp: [], g: [], u: {}, y: {}, i: {}, e: 0, z: [], x: null, k: null }; const w = m === 0 ? pickC.slice() : m === 1 ? [0, g.seats].filter(i => g.players[i]).map(i => g.players[i].purse || E.PURSE) : []; if (w.some(n => n !== E.PURSE)) rec.w = w; }
function logNight() {   // 戦いが決まったとき。同じ夜を2度書かない
  if (!rec || g.turn <= rec.d) return; const w = report.human || {}, op = w.ghost || w.opp === undefined ? null : g.players[w.opp];
  while (rec.f.length < g.turn - 1) { rec.f += '?'; rec.o += '-'; rec.r += '0'; rec.hp.push(null); rec.g.push(null); }   // 友達との対戦で、つなぎ直して見られなかった夜
  rec.d = g.turn; rec.f += w.winner === 0 ? 'W' : w.winner === 1 ? 'L' : 'D'; rec.o += op ? LOG_CLAN[E.mainClan(op)] || '-' : '-'; rec.r += me.rank; rec.hp.push(Math.max(0, me.hp)); rec.g.push(me.gold);
  const seenId = {}; me.board.forEach(u => { const q = rec.u[u.id] = rec.u[u.id] || [0, 0, 0]; if (!seenId[u.id]) q[0]++; seenId[u.id] = 1; q[1]++; if (u.golden) q[2] = 1; if (!rec.x || u.atk + u.hp > rec.x[1] + rec.x[2]) rec.x = [u.id, u.atk, u.hp]; });
  if (me.board.length) { rec.z = me.board.map(u => [u.id, u.golden ? 1 : 0, u.atk, u.hp]); rec.k = E.mainClan(me); }
}
function logEnd() {   // 順位が決まったとき
  if (!rec || !me || !me.place || !rec.d) return; const q = rec; rec = null; q.p = me.place; q.s = Math.round(Date.now() / 1000) - q.t;
  logFresh(); const L = logRead(); L.push(q); while (L.length > LOG_MAX) L.shift(); store.set(LOG_KEY, JSON.stringify(L));
}
function logFresh() { if (store.get(LOG_KEY) !== null) logs = null; }   // 同じゲームを2つの画面で開いていても、消した記録が戻ったり、新しい記録が消えたりしないように、しまってある物を読み直す
const logAdd = (k, id) => { if (rec) rec[k][id] = (rec[k][id] || 0) + 1; };
const hire = (i, on, onto) => { const u = me.shop[i], err = E.buy(g, me, i, on, onto); if (!err && u) { logAdd('y', u.id); if (D[u.id].tier === E.MAX_RANK) Sfx.play('kenzan'); } return err; };   // 雇う。ランク6なら、登場の曲を流す
function lvClear() { if (g.lvSaw) return; g.lvSaw = 1; g.lvUp = 0; if (!g.tale && me.place === 1 && LVS.indexOf(g.level) === lvRec) { lvSet(lvRec + 1); g.lvUp = lvRec; } }
function lvUpHTML() {   // 結果の画面: 開いたこと、または次に開く物
  const i = LVS.indexOf(g.level); if (g.tale || i < 0) return '';
  if (!g.lvUp) return me.place > 1 && i === lvRec && LVS[i + 1] ? `<p class="lvhint">優勝すると「${E.LEVELS[LVS[i + 1]].name}」が開きます。</p>` : '';
  if (g.lvUp >= LVS.length) return '<section class="pbox lvup"><h3>すべての難易度で優勝しました</h3><p>江戸でいちばんの旅団になりました。禁止カードを増やすとさらに難しくなります。</p></section>';
  return `<section class="pbox lvup"><h3>「${E.LEVELS[LVS[g.lvUp]].name}」が開きました</h3><p>${lvKept() ? '難易度を選ぶ画面で選ぶことができるようになりました。' : 'この画面では記録が残りません。<br>閉じると元に戻ります。'}</p></section>`;
}
if (!lvOpen(pickLv)) pickLv = LVS[lvRec];
const cardSay = n => (n ? `${n}枚` : 'なし');
const cardBtns = (n, act) => E.CARDS.map(i => `<button class="btn small${i === n ? ' on' : ''}" role="radio" aria-checked="${i === n}" data-act="${act}" data-n="${i}">${cardSay(i)}</button>`).join('');
const cardBack = '<span class="cback"><i>禁</i></span>';
const banIds = () => Object.keys(E.BANS).filter(k => banned(k));
function banNote(k) { const c = k === 'clan' && me && E.mainClan(me); return c ? `<em>今は「${E.CLANS[c].name}」が出店に並びません。</em>` : ''; }
function banCard(k, i, flip) {
  const b = E.BANS[k];
  return `<div class="bcard${flip ? ' flip' : ''}" style="--i:${i || 0}"><div class="bc-in"><div class="bc-front"><span class="bc-art" ${img('b', k)}><b class="bc-st">禁止</b></span><div class="bc-tx"><h3>${esc(b.name)}</h3><p>${esc(banSay(k)).replace(`毎夜${E.BAN_ROLL}回までしか`, `<span class="nw">毎夜${E.BAN_ROLL}回まで</span>しか<wbr>`)}${banNote(k)}</p></div></div>${flip ? `<div class="bc-back"><i>禁</i></div>` : ''}</div></div>`;
}
function banTip() { return `<h3>禁止カード ${banIds().length}枚</h3>` + banIds().map(k => `<p><b>${esc(E.BANS[k].name)} 禁止</b><br>${esc(banSay(k))}${banNote(k)}</p>`).join(''); }
const isMan = () => (ln ? ln.man : store.get('edogate-way') === 'manual' || (isMan.v && !store.get('edogate-way')));   // オートかマニュアルか。前に選んだほうを覚えておく
const wayHTML = () => `<button class="waysw${isMan() ? ' man' : ''}" data-act="way" data-tip="b:way" role="switch" aria-checked="${isMan()}" aria-label="マニュアルで戦う"><i></i><span>自動</span><span>マニュアル</span></button>`;
function banChips() { if (g.tale) return `<button class="banchip landchip" data-act="land" data-tip="y:1" aria-label="この章の決まりを見る"><span class="bl">決まり</span><b>${E.LANDS[me.land].name}</b></button>`; const L = me.ban ? banIds() : []; return L.length ? `<button class="banchip" data-act="bans" data-tip="x:1" aria-label="禁止カードを見る"><span class="bl">禁止</span>${L.map(k => `<i ${img('b', k)}></i>`).join('')}</button>` : ''; }
const PURSE_WHO = ['自分', '相手'];
const coinStep = (who, n, act, i, can = true) => { const b = (d, w, off) => !can ? '' : `<button class="btn small" data-act="${act}" data-i="${i}" data-d="${d}" aria-label="${who}の開始コインを1枚${w}"${off ? ' disabled' : ''}><i class="pm${d > 0 ? ' pl' : ''}"></i></button>`; return `<div class="scw${n > E.PURSE ? ' up' : ''}" role="group" aria-label="${who}の開始コイン"><span class="who">${who}</span>${b(-1, '減らす', n <= E.PURSE)}<span class="num" aria-live="polite"><i></i><b>${n}</b><u>枚</u></span>${b(1, '増やす', n >= E.PURSE_MAX)}</div>`; };
const purseHTML1 = i => coinStep(PURSE_WHO[i], pickC[i], 'coinSet', i), NET_WHO = ['あなたと友達', 'コンピューター'];
function purseMark(i) { const e = app.querySelectorAll('.scw')[i]; if (!e) return; const n = pickC[i], b = e.querySelectorAll('.btn'); e.querySelector('.num b').textContent = n; e.classList.toggle('up', n > E.PURSE); b[0].disabled = n <= E.PURSE; b[1].disabled = n >= E.PURSE_MAX; }
const purseSay = (w, m) => { const o = m === 1 ? NET_WHO : PURSE_WHO; return w ? '開始コイン ' + w.map((n, i) => o[i] + n).join('・') : ''; };   // 記録と結果の画面。ふつうの3枚どうしなら出さない
const lvNow = () => (g ? g.level : netCaps() ? N.C.level : level);
const capSay = (c, hp) => say(c.hp && hp > c.hp ? c.text.replace('体力' + c.hp + 'で始める', '体力' + hp + 'で始める') : c.text);   // 朝飯前のゴンは、体力100で始まる
const banSay = k => E.BANS[k].text.replace('体力50', '体力' + E.hpFor(null, lvNow(), true));   // 朝飯前では、はじめの体力が多い
const tutHTML = () => `<button class="tutsw${tutOn() ? ' on' : ''}" style="--i:0" data-act="tut" role="switch" aria-checked="${tutOn()}" aria-label="チュートリアル"><span>チュートリアル</span><i><b>${tutOn() ? 'オン' : 'オフ'}</b></i></button>`;
function tutMark() { const e = app.querySelector('.tutsw'), on = tutOn(); if (!e) return; e.classList.toggle('on', on); e.setAttribute('aria-checked', on); e.querySelector('b').textContent = on ? 'オン' : 'オフ'; }   // つまみをすべらせるので、そこだけ書きかえる
function levelHTML() {
  const card = (k, i) => {
    const l = E.LEVELS[k], on = k === pickLv, lock = !lvOpen(k), won = i < lvRec;
    return `<button class="lvcard lv-${k}${on ? ' on' : ''}${lock ? ' lock' : ''}${k === lvNew ? ' fresh' : ''}" role="radio" aria-checked="${on}"${lock ? ' aria-disabled="true"' : ''} style="--i:${i}" data-act="level" data-k="${k}"><span class="fan"><span class="ease" ${img(LV_ART[k][0], LV_ART[k][1])}></span>${lock ? LOCK : won ? '<span class="won">優勝</span>' : ''}</span><span class="lvtx"><span class="nm">${l.name}${l.hp && !lock ? `<i class="lvhp">体力${l.hp}</i>` : ''}</span>${lock ? `<span class="tx">「${lvBefore(k)}」で優勝すると開きます。</span>` : `<span class="tx">${l.say}</span>${k === lvNew ? '<span class="rec">新しく開きました</span>' : ''}`}</span></button>`;
  };
  return `<div class="select lvsel"><h2>難易度を選ぶ</h2><div class="lvls" role="radiogroup" aria-label="難易度">${LVS.map((k, i) => (k === 'easy' ? `<div class="lvw">${card(k, i)}${tutHTML()}</div>` : card(k, i))).join('')}</div>
    <section class="pbox lvban"><h3 id="lvb">禁止カード</h3><div class="nlvs" role="radiogroup" aria-labelledby="lvb">${cardBtns(pickN, 'cards')}</div><span class="slots" aria-hidden="true">${[1, 2, 3].map(i => `<i${i <= pickN ? ' class="on"' : ''}>禁</i>`).join('')}</span><p><span>あなただけにかかる不利な決まりです。</span><span>どのカードになるかはくじで決まります。</span></p></section>
    <section class="pbox scoin" role="group" aria-labelledby="scn"><h3 id="scn">開始コイン</h3>${purseHTML1(0)}${purseHTML1(1)}</section>
    <p class="lvnote" id="lvn" role="status">${LV_NOTE}</p><div class="lvgo"><button class="btn" data-act="toTitle">もどる</button><button class="btn stbtn" data-act="stats">${BARS}分析</button><button class="btn primary" data-act="lvNext">つぎへ</button></div></div>${modalHTML()}`;
}
const BARS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V11M10 20V4M16 20v-7M22 20H2" fill="none" stroke="#e6d3a0" stroke-width="3.400" stroke-linecap="round"/></svg>';
const LOCK = '<span class="lk"><svg viewBox="0 0 40 46" aria-hidden="true"><path d="M10 20v-7a10 10 0 0 1 20 0v7" fill="none" stroke="#d8c08c" stroke-width="5"/><rect x="4" y="19" width="32" height="25" rx="5" fill="#d8c08c"/><circle cx="20" cy="29" r="3.600" fill="#3a1a08"/><path d="M20 30v7" stroke="#3a1a08" stroke-width="3.400" stroke-linecap="round"/></svg></span>';
const LV_NOTE = `<span>もらえるコインは毎晩1枚ずつ増えて、${E.PURSE_MAX}枚が上限です。</span><span>相手だけ第3夜から${-E.LEVELS.normal.foe}枚少なくなります。</span>`;
function lvMark() {   // えらんだ所だけを書きかえる（札が出てくる動きを、くり返さない）
  const mark = (q, f) => app.querySelectorAll(q).forEach(e => { const on = f(e.dataset); e.classList.toggle('on', on); e.setAttribute('aria-checked', on); });
  mark('.lvcard', d => d.k === pickLv); mark('.lvban .btn', d => +d.n === pickN);
  app.querySelectorAll('.slots i').forEach((e, i) => e.classList.toggle('on', i < pickN));
}
function bansHTML() {
  return `<div class="select bansel"><h2>禁止カード ${bans.length}枚</h2><div class="bcards n${bans.length}">${bans.map((k, i) => banCard(k, i, true)).join('')}</div><div class="bango" style="--i:${bans.length}">${netCaps() ? '' : '<button class="btn backb" data-act="lvBack">もどる</button>'}<button class="gong ready next" data-act="toCaps">団長へ</button></div><p class="lvnote" style="--i:${bans.length}">最後の夜まで続きます。${netCaps() ? '部屋の全員にかかります。' : 'あなただけにかかります。'}</p></div>`;
}

/* ---------- 分析の画面 ----------
   自分: このスマホやパソコンに残した対戦の記録（logRead）から数える。コンピューター: 同じルールで遊ばせて測った数（ref.js の HOSHI_REF）
   集計の列は、どれも [試合, 優勝, 上半分, 順位の合計, …] */
const REF = window.HOSHI_REF || null, ST_TABS = [['sum', '成績'], ['clan', '種族'], ['cap', '団長'], ['unit', '団員'], ['item', 'アイテム'], ['hist', '履歴']];
const ST_F = [['all', 'すべて', x => x.m !== 2]].concat(LVS.map(k => [k, E.LEVELS[k].name, x => x.m === 0 && x.l === k]), [['net', '友達と', x => x.m === 1], ['tale', 'ストーリー', x => x.m === 2]]);
const ST_OPP = Object.keys(LOG_CLAN).reduce((o, k) => { o[LOG_CLAN[k]] = k; return o; }, {}), ST_NI = ['1〜2', '3〜4', '5〜6', '7〜8', '9〜10', '11〜12', '13〜'];
const ST_WHO = [['f', 'ふつう', 'easy'], ['j', '上手', 'normal'], ['t', '達人', 'inferno']].map(w => [w[0], w[1], `「${E.LEVELS[w[2]].name}」の相手と同じ`]), ST_RAMP = ['#77603f', '#ab8a54', '#e6d3a0'], ST_ME = '#bf9049', ST_PC = '#5d98d2';
const st = { who: '', pick: '', tab: 'sum', f: '', sort: 'use', rank: 0, all: false, wiped: false };
let stTips = [];
const stTip = h => { stTips.push(h); return ` data-tip="q:${stTips.length - 1}"`; };
const stRate = (a, b) => (b ? 100 * a / b : 0), stNum = v => (v > 0 && v < 9.95 ? v.toFixed(1) : String(Math.round(v)));   // 小さい割合だけ、小数1けたまで
const stPc = v => `${stNum(v)}<small>%</small>`, stP = (a, b) => (b ? stPc(stRate(a, b)) : '—'), stPl = (s, n) => (n ? `${(s / n).toFixed(1)}<small>位</small>` : '—');
const stBar = (v, max, t) => `<span class="sbar"><i style="width:${Math.min(100, Math.max(v > 0 ? 1.5 : 0, 100 * v / max)).toFixed(1)}%"></i>${t == null ? '' : `<u style="left:${Math.min(100, 100 * t / max).toFixed(1)}%"></u>`}</span>`;
const stShort = c => E.CLANS[c].name.replace('族', ''), stKin = c => `<span class="skin"><i style="background:${E.CLANS[c].col}"></i>${E.CLANS[c].name}</span>`;
const stBox = (t, sub, h, cls) => `<section class="pbox${cls ? ' ' + cls : ''}"><h3>${t}</h3>${sub ? `<p class="ssub">${sub}</p>` : ''}${h}</section>`;
const stTable = (head, rows, cls) => `<table class="stt${cls ? ' ' + cls : ''}"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
const stKeep = () => { store.set('edogate-try', '1'); return store.get('edogate-try') === '1'; };   // 記録が残る場所か
const stGood = x => x.q > 1 && [x.u, x.i, x.n, x.g].every(v => v && typeof v === 'object') && [x.f, x.o, x.r].every(v => typeof v === 'string');   // こわれた記録は数えない

function stAgg(L) {
  const T = { n: L.length, win: 0, top: 0, sum: 0, pl: [0, 0, 0, 0, 0, 0, 0, 0], cl: {}, cap: {}, un: {}, it: {}, vs: {}, ni: {}, rk: {}, ban: {}, mix: {}, left: [0, 0], re: 0, sec: 0, big: null };
  L.forEach(x => {
    const w = x.p === 1 ? 1 : 0, h = x.p <= x.q / 2 ? 1 : 0, up = (o, k, n) => { const q = o[k] = o[k] || [0, 0, 0, 0, 0]; q[0]++; q[1] += w; q[2] += h; q[3] += x.p; q[4] += n || 0; };
    T.win += w; T.top += h; T.sum += x.p; T.pl[x.p - 1]++; T.re += x.e || 0; T.sec += x.s || 0; up(T.ban, x.n.length);
    if (E.RACES.includes(x.k)) up(T.cl, x.k); if (E.CAPTAINS[x.c]) up(T.cap, x.c);
    Object.keys(x.u).forEach(id => { if (!D[id] || D[id].token) return; up(T.un, id, x.u[id][2]); T.mix[D[id].clan] = (T.mix[D[id].clan] || 0) + x.u[id][1]; });
    Object.keys(x.i).forEach(id => { if (S[id]) up(T.it, id, x.i[id]); });
    for (let i = 0; i < x.f.length; i++) {
      const k = 'WLD'.indexOf(x.f[i]), c = ST_OPP[x.o[i]], b = Math.min(6, i >> 1), r = +x.r[i]; if (k < 0) continue;
      (T.ni[b] = T.ni[b] || [0, 0, 0])[k]++; if (c) (T.vs[c] = T.vs[c] || [0, 0, 0])[k]++;
      if (r) { const q = T.rk[i + 1] = T.rk[i + 1] || [0, 0]; q[0]++; q[1] += r; } if (x.g[i] != null) { T.left[0]++; T.left[1] += x.g[i]; }
    }
    if (x.x && D[x.x[0]] && (!T.big || x.x[1] + x.x[2] > T.big[1] + T.big[2])) T.big = x.x;
  });
  return T;
}
const stSum3 = a => a[0] + a[1] + a[2], stTile = (n, t, s) => `<div class="stile"><b>${n}</b><span>${t}</span>${s ? `<em>${s}</em>` : ''}</div>`;

/* 縦の棒。A: [{v: 高さ%, t: 上の字, n: 下の字, c: 色, tip}] */
const stCols = (A, cls) => `<div class="scols${cls ? ' ' + cls : ''}">${A.map(a => `<div class="scol"${a.tip ? stTip(a.tip) : ''}><div class="sc" style="--v:${a.v.toFixed(1)}">${a.t === '' ? '' : `<b>${a.t}</b>`}<i style="background:${a.c || ST_ME}"></i></div><span>${a.n}</span></div>`).join('')}</div>`;
/* 折れ線。点は%で置くので、どの幅でも字と点の大きさは同じ。o: {x: [左, 右], y: [上, 下], ys/xs: [[値, 字]…]} */
function stLine(G, o) {
  const X = v => (100 * (v - o.x[0]) / (o.x[1] - o.x[0] || 1)).toFixed(2), Y = v => (100 * (v - o.y[0]) / (o.y[1] - o.y[0])).toFixed(2);
  return `<div class="sline"><div class="splot">${o.ys.map(y => `<hr style="top:${Y(y[0])}%"><span class="syl" style="top:${Y(y[0])}%">${y[1]}</span>`).join('')}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${G.map(s => `<polyline points="${s.p.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}" stroke="${s.c}"/>`).join('')}</svg>${G.map(s => s.p.map(p => `<span class="sdot" style="left:${X(p[0])}%;top:${Y(p[1])}%;--c:${p[3] || s.c}"${stTip(p[2])}></span>`).join('')).join('')}</div><div class="sxl">${o.xs.map(x => `<span style="left:${X(x[0])}%">${x[1]}</span>`).join('')}</div></div>`;
}
const stKeys = K => `<p class="skeys">${K.map(k => `<span><i style="background:${k[0]}"></i>${k[1]}</span>`).join('')}</p>`;
/* 勝った割合の色: 青=負けやすい 灰=五分 赤=勝ちやすい */
function stHeat(v) { const a = [58, 98, 140], m = [66, 58, 60], b = [158, 80, 54], t = Math.max(-1, Math.min(1, (v - 50) / 25)), e = t < 0 ? a : b; return `rgb(${m.map((x, i) => Math.round(x + (e[i] - x) * Math.abs(t))).join(',')})`; }
const stCell = (q, tip) => (q && stSum3(q) ? `<td style="background:${stHeat(stRate(q[0], stSum3(q)))}"${stTip(`<h3>${tip}</h3><p>勝った割合は${stNum(stRate(q[0], stSum3(q)))}%です（${stSum3(q)}戦）。</p>`)}>${Math.round(stRate(q[0], stSum3(q)))}</td>` : '<td class="no">—</td>');

/* ---- 自分の成績 ---- */
const ST_AGAINST = { kiko: '「腐食」を持つ団員なら、どんなに大きい機巧にも今の体力の半分のダメージを与えることができます。', ushio: '「連撃」や「全体攻撃」で「護符」を先に割ると、次の攻撃からダメージを与えることができます。', kage: '「怨恨」で復活した影は体力が1です。「薙ぎ払い」や「全体攻撃」でまとめて倒すことができます。', homura: '「全体攻撃」に耐えられる体力の高い団員を増やしてみましょう。' };
function stHints(T) {   // 数がそろったものだけ、直すと効く順に3つまで
  const H = [], best = Object.keys(T.cl).filter(c => T.cl[c][0] >= 3).sort((a, b) => T.cl[a][3] / T.cl[a][0] - T.cl[b][3] / T.cl[b][0])[0];
  const bad = Object.keys(T.vs).filter(c => stSum3(T.vs[c]) >= 6).map(c => [c, stRate(T.vs[c][0], stSum3(T.vs[c]))]).sort((a, b) => a[1] - b[1])[0];
  const ni = Object.keys(T.ni).filter(b => stSum3(T.ni[b]) >= 6).map(b => [b, stRate(T.ni[b][0], stSum3(T.ni[b]))]).sort((a, b) => a[1] - b[1])[0], left = T.left[0] ? T.left[1] / T.left[0] : 0;
  const slow = REF && T.n >= 3 ? [5, 6, 7, 8].map(t => (T.rk[t] && REF.rk[t] ? [t, T.rk[t][1] / T.rk[t][0], REF.rk[t][1] / REF.rk[t][0]] : null)).filter(Boolean).sort((a, b) => (b[2] - b[1]) - (a[2] - a[1]))[0] : null;
  if (T.n >= 3 && best && T.cl[best][3] / T.cl[best][0] <= T.sum / T.n) H.push(`<b>${E.CLANS[best].name}が得意</b>です。平均は${(T.cl[best][3] / T.cl[best][0]).toFixed(1)}位でした（${T.cl[best][0]}試合）。`);
  if (bad && bad[1] < 45) H.push(`<b>${E.CLANS[bad[0]].name}が苦手</b>なようです。勝率は${stNum(bad[1])}%です。${ST_AGAINST[bad[0]] || ''}`);
  if (T.n >= 3 && left >= 1) H.push(`<b>コインを毎晩${left.toFixed(1)}枚使い残しています</b>。使い残しても次の夜に持ち越すことはできません。`);
  if (slow && slow[2] - slow[1] >= .6) H.push(`<b>出店のランクが低め</b>です。第${slow[0]}夜の平均は${slow[1].toFixed(1)}ですが、優勝したコンピューターは${slow[2].toFixed(1)}です。`);
  if (ni && ni[1] < 42) H.push(`<b>第${ST_NI[ni[0]]}夜に負けることが多い</b>ようです。勝率は${stNum(ni[1])}%です。`);
  return H.slice(0, 3);
}
function stMySum(L, T) {
  const tale = st.f === 'tale', H = stHints(T), W = tale ? 'クリア' : '優勝', all = logRead().filter(stGood); let h = '';
  h += `<div class="stiles">${stTile(T.n, '試合')}${stTile(stP(T.win, T.n), W + 'した割合', T.win + '回')}${stTile(stP(T.top, T.n), (tale ? 2 : 4) + '位までに入った割合', T.top + '回')}${stTile(stPl(T.sum, T.n), '平均の順位')}</div><div class="stcols">`;
  if (st.f === 'all') {
    const row = (k, n) => { const q = all.filter(ST_F.find(f => f[0] === k)[2]), w = q.filter(x => x.p === 1).length, s = q.reduce((a, x) => a + x.p, 0), r = REF && REF.lv[k] ? REF.lv[k].j[0] : null;
      return `<tr${stTip(`<h3>${n}</h3><p>${q.length ? `${q.length}試合で優勝${w}回（${stNum(stRate(w, q.length))}%）しました。平均は${(s / q.length).toFixed(1)}位です。` : 'まだ遊んでいません。'}</p>${r == null ? '' : `<p>「上手」のコンピューターの優勝率は${stNum(r)}%です。</p>`}`)}><th scope="row">${n}</th><td class="wide">${stBar(stRate(w, q.length), 100, r)}</td><td>${stP(w, q.length)}</td><td>${q.length || '—'}</td><td>${stPl(s, q.length)}</td></tr>`; };
    h += stBox('難易度ごとの優勝率', (REF ? '<u></u>は「上手」のコンピューターの優勝率です。' : '') + (all.some(x => x.w) ? `<br>開始コインを変えた${all.filter(x => x.w).length}試合も含みます。` : ''), stTable(['難易度', '', '優勝', '試合', '平均'], LVS.map(k => row(k, E.LEVELS[k].name)).concat(all.some(x => x.m === 1) ? [row('net', '友達と')] : []), 'lvt'));
  } else if (tale) {
    h += stBox('章ごとのクリア率', REF && REF.tale ? '<u></u>は「上手」のコンピューターのクリア率です。' : '', stTable(['章', '', 'クリア', '回数'], E.TALES.map((t, i) => { const q = L.filter(x => +x.l === i), w = q.filter(x => x.p === 1).length, r = REF && REF.tale ? REF.tale[i] : null; return `<tr><th scope="row">第${i + 1}章</th><td class="wide">${stBar(stRate(w, q.length), 100, r)}</td><td>${stP(w, q.length)}</td><td>${q.length || '—'}</td></tr>`; }), 'lvt'));
  }
  h += stBox('わかったこと', '', H.length ? `<ul class="shint">${H.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${T.n < 3 ? '3試合ほど遊ぶと、得意な種族や苦手な相手がここに表示されます。' : '今のところ目立った弱点はありません。'}</p>`);
  const hi = Math.max(1, ...T.pl), np = tale ? 4 : 8, half = np / 2;
  h += stBox('順位の内訳', '', stCols(T.pl.slice(0, np).map((n, i) => ({ v: 100 * n / hi, t: n || '', n: i + 1 + '位', c: ST_RAMP[i === 0 ? 2 : i < half ? 1 : 0], tip: `<h3>${i + 1}位</h3><p>${n}回（${stNum(stRate(n, T.n))}%）</p>` }))) + stKeys([[ST_RAMP[2], W], [ST_RAMP[1], `2〜${half}位`], [ST_RAMP[0], `${half + 1}位から下`]]));
  const nb = Object.keys(T.ni).map(Number).sort((a, b) => a - b);
  if (nb.length) h += stBox('夜ごとの勝率', '点線は50%です。', stCols(nb.map(b => { const q = T.ni[b], v = stRate(q[0], stSum3(q)); return { v: v, t: Math.round(v) + '<small>%</small>', n: ST_NI[b], tip: `<h3>第${ST_NI[b]}夜</h3><p>${stSum3(q)}戦 ${q[0]}勝${q[1]}敗${q[2] ? `${q[2]}引き分け` : ''}</p>` }; }), 's50') + '<p class="sax">夜</p>');
  const R = L.slice(-20); if (R.length >= 3) h += stBox(`最近の${R.length}試合の順位`, '右に行くほど新しい試合です。', stLine([{ c: ST_ME, p: R.map((x, i) => [i, x.p, `<h3>${x.p}位</h3><p>${stWhen(x)}　${stWhere(x)}${E.CLANS[x.k] ? '　' + E.CLANS[x.k].name : ''}</p>`, x.p === 1 ? ST_RAMP[2] : 0]) }], { x: [0, R.length - 1], y: [1, np], ys: [[1, '1位'], [half, half + '位'], [np, np + '位']], xs: [] }));
  const mine = Object.keys(T.rk).map(Number).filter(t => t <= 12 && T.rk[t][0] >= Math.min(3, T.n)).sort((a, b) => a - b);
  if (mine.length > 2) { const G = [{ c: ST_ME, p: mine.map(t => [t, T.rk[t][1] / T.rk[t][0], `<h3>第${t}夜</h3><p>自分: ランク${(T.rk[t][1] / T.rk[t][0]).toFixed(1)}（${T.rk[t][0]}試合の平均）</p>`]) }]; if (REF && !tale) G.unshift({ c: ST_PC, p: mine.filter(t => REF.rk[t]).map(t => [t, REF.rk[t][1] / REF.rk[t][0], `<h3>第${t}夜</h3><p>優勝したコンピューター: ランク${(REF.rk[t][1] / REF.rk[t][0]).toFixed(1)}</p>`]) });
    h += stBox('出店のランクの上がり方', '', stLine(G, { x: [1, mine[mine.length - 1]], y: [6, 1], ys: [1, 2, 3, 4, 5, 6].map(r => [r, r]), xs: mine.filter(t => t % 2).map(t => [t, t]) }) + '<p class="sax">夜</p>' + (G.length > 1 ? stKeys([[ST_ME, '自分'], [ST_PC, '優勝したコンピューター']]) : '')); }
  const bn = Object.keys(T.ban).map(Number).sort(); if (bn.length > 1 || bn[0] > 0) h += stBox('禁止カードの枚数ごと', '', stTable(['枚数', '', '優勝', '試合', '平均'], bn.map(n => { const q = T.ban[n]; return `<tr><th scope="row">${cardSay(n)}</th><td class="wide">${stBar(stRate(q[1], q[0]), 100)}</td><td>${stP(q[1], q[0])}</td><td>${q[0]}</td><td>${stPl(q[3], q[0])}</td></tr>`; }), 'lvt'));
  const nights = L.reduce((a, x) => a + x.d, 0);
  h += stBox('そのほか', '', `<dl class="sdl"><div><dt>1試合の長さ</dt><dd>${(nights / T.n).toFixed(1)}<small>夜</small>・${Math.max(1, Math.round(T.sec / T.n / 60))}<small>分</small></dd></div><div><dt>1試合の入れ替えの回数</dt><dd>${(T.re / T.n).toFixed(1)}<small>回</small></dd></div>${T.left[0] ? `<div><dt>1夜に使い残したコイン</dt><dd>${(T.left[1] / T.left[0]).toFixed(1)}<small>枚</small></dd></div>` : ''}${T.big ? `<div${stTip(unitTip(Object.assign(proto(T.big[0]), { atk: T.big[1], hp: T.big[2] })))}><dt>いちばん強くなった団員</dt><dd class="sbig"><span class="spic" ${img('u', T.big[0])}></span><span>${esc(D[T.big[0]].name)}<br><span class="snw">攻撃力${kazu(T.big[1])}</span> <span class="snw">体力${kazu(T.big[2])}</span></span></dd></div>` : ''}</dl>`);
  return h + '</div>';
}
const stWhen = x => { const d = new Date(x.t * 1000); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const stWhere = x => (x.m === 2 ? `ストーリー第${+x.l + 1}章` : x.m === 1 ? '友達と' : (E.LEVELS[x.l] || { name: '' }).name);

/* ---- コンピューターの成績 ---- */
function stPcSum() {
  const V = LVS.filter(k => REF.lv[k]), rows = V.map(k => `<div class="sgrp"><h4>${E.LEVELS[k].name}</h4>${ST_WHO.map((w, i) => { const q = REF.lv[k][w[0]]; return `<div class="sg"${stTip(`<h3>${E.LEVELS[k].name}・${w[1]}</h3><p>優勝率は${stNum(q[0])}%、平均は${q[1].toFixed(1)}位です。</p><p>「${w[1]}」は${w[2]}コンピューターがあなたの代わりに遊んだ成績です。</p>`)}><span>${w[1]}</span><span class="sbar"><i style="width:${Math.max(1, q[0]).toFixed(1)}%;background:${ST_RAMP[i]}"></i></span><b>${stPc(q[0])}</b></div>`; }).join('')}</div>`).join('');
  let h = '<div class="stcols">' + stBox('難易度ごとの優勝率', '3つの腕前のコンピューターがあなたの代わりに遊んだ成績です。', rows + `<ul class="swho">${ST_WHO.map((w, i) => `<li><i style="background:${ST_RAMP[i]}"></i><b>${w[1]}</b>${w[2]}腕前</li>`).join('')}</ul>`);
  h += stBox('難易度ごとの平均の順位', '', stTable(['難易度', 'ふつう', '上手', '達人'], V.map(k => `<tr><th scope="row">${E.LEVELS[k].name}</th>${ST_WHO.map(w => `<td>${REF.lv[k][w[0]][1].toFixed(1)}<small>位</small></td>`).join('')}</tr>`), 'num4'));
  if (REF.tale) h += stBox('ストーリーのクリア率', '「上手」のコンピューターの成績です。', stTable(['章', '', 'クリア'], REF.tale.map((v, i) => `<tr><th scope="row">第${i + 1}章</th><td class="wide">${stBar(v, 100)}</td><td>${stPc(v)}</td></tr>`), 'lvt lv3'));
  if (REF.ban) h += stBox('禁止カードの枚数と優勝率', `「${E.LEVELS[REF.ban.l].name}」で「達人」のコンピューターが遊んだ成績です。`, stTable(['枚数', '', '優勝'], REF.ban.v.map((v, i) => `<tr><th scope="row">${cardSay(i)}</th><td class="wide">${stBar(v, 100)}</td><td>${stPc(v)}</td></tr>`), 'lvt lv3'));
  return h + '</div>';
}

/* ---- 種族・団長・団員・アイテム（自分とコンピューターで同じ形） ---- */
function stRank(o, n, kind, few) {   // 使った割合と成績の表。o: {id: [試合, 優勝, 上半分, 順位の合計, …]}、n: 全体の数、few: 成績の順に並べるときに、いる数
  const pcm = st.who === 'pc', P = kind === 'u' ? D : kind === 's' ? S : null, nm = id => (P ? P[id].name : kind === 'c' ? E.CAPTAINS[id].name : E.CLANS[id].name), rk = id => (kind === 'u' ? D[id].tier : kind === 's' ? S[id].rank : 0);
  let ids = Object.keys(o); if (kind === 'u' && st.rank) ids = ids.filter(id => rk(id) === st.rank);
  const use = id => stRate(o[id][0], n), pl = id => o[id][3] / o[id][0], small = st.sort === 'good' ? ids.filter(id => o[id][0] < few).length : 0;
  if (st.sort === 'good') ids = ids.filter(id => o[id][0] >= few);
  ids.sort((a, b) => (st.sort === 'good' ? pl(a) - pl(b) || o[b][0] - o[a][0] : o[b][0] - o[a][0] || pl(a) - pl(b)));
  const max = Math.max(1, ...ids.map(use)), cut = st.all || ids.length <= 14 ? ids : ids.slice(0, 12), it = kind === 's';
  const pic = id => (kind === 'k' ? `<i class="sclan" style="background:${E.CLANS[id].col}"></i>` : `<span class="spic${it ? ' sq' : ''}" ${img(kind, id)}></span>`);
  const tip = id => `${kind === 'u' ? unitTip(proto(id)) : it ? spellTip(id, 'book') : kind === 'c' ? tipHTML('c:' + id) : `<h3>${nm(id)}</h3>`}<p class="trait"><b>${pcm ? 'コンピューター' : '自分'}</b>${o[id][0]}回使って${o[id][1]}回優勝しました。平均は${pl(id).toFixed(1)}位です。${it ? `1試合に平均${(o[id][4] / o[id][0]).toFixed(1)}枚使っています。` : kind === 'u' && o[id][4] ? `「極」になったのは${o[id][4]}回です。` : ''}</p>`;
  const rows = cut.map((id, i) => `<tr${stTip(tip(id))}><td class="sno">${i + 1}</td><th scope="row"><div class="snm">${pic(id)}<div><span class="nm">${esc(nm(id))}</span>${stBar(use(id), max)}</div></div></th><td${st.sort === 'use' ? ' class="on"' : ''}>${stPc(use(id))}</td><td>${stP(o[id][1], o[id][0])}</td><td${st.sort === 'good' ? ' class="on"' : ''}>${stPl(o[id][3], o[id][0])}</td></tr>`);
  const opt = (k, v, t, on) => `<button class="${on ? 'on' : ''}" role="radio" aria-checked="${on}" data-act="${k}" data-v="${v}">${t}</button>`;
  return `<div class="sopts"><span class="sset" role="radiogroup" aria-label="並べ方">${opt('stSort', 'use', '使った順', st.sort === 'use')}${opt('stSort', 'good', '順位の良い順', st.sort === 'good')}</span>${kind === 'u' ? `<span class="sset" role="radiogroup" aria-label="団員のランク"><em>ランク</em>${[0, 1, 2, 3, 4, 5, 6].map(r => opt('stRank', r, r || 'すべて', st.rank === r)).join('')}</span>` : ''}</div>`
    + (rows.length ? stTable(['', { u: '団員', s: 'アイテム', c: '団長', k: '種族' }[kind], '使った', '優勝', '平均'], rows, 'rank') : '<p class="snone">当てはまるものがまだありません。</p>')
    + (small ? `<p class="ssub">使った回数が${few}回より少ない${small}${kind === 's' ? '種類' : kind === 'k' ? '種族' : '人'}は表示していません。</p>` : '') + (cut.length < ids.length ? `<button class="btn small smore" data-act="stMore">残りの${ids.length - cut.length}${it ? '種類' : '人'}も見る</button>` : '');
}
const stSays = { k: '最後の舞台でいちばん多かった種族で数えています。', c: '', u: '「使った」はその団員が1夜でも舞台に出た試合の割合です。', s: '「使った」はそのアイテムを1枚でも使った試合の割合です。' };
function stClan(T, n, few) {
  let h = '<div class="stcols">' + stBox('種族ごとの成績', stSays.k, stRank(T.cl, n, 'k', few));
  if (st.who === 'me') { const V = E.RACES.filter(c => T.vs[c]).sort((a, b) => stRate(T.vs[a][0], stSum3(T.vs[a])) - stRate(T.vs[b][0], stSum3(T.vs[b])));
    h += stBox('相手の種族ごとの勝率', '点線は50%です。上にあるほど苦手な相手です。', V.length ? stTable(['相手', '', '勝率', '戦闘'], V.map(c => { const q = T.vs[c], k = stSum3(q); return `<tr${stTip(`<h3>${E.CLANS[c].name}との戦闘</h3><p>${k}戦 ${q[0]}勝${q[1]}敗${q[2] ? `${q[2]}引き分け` : ''}</p>${ST_AGAINST[c] ? `<p>${ST_AGAINST[c]}</p>` : ''}`)}><th scope="row">${stKin(c)}</th><td class="wide s50">${stBar(stRate(q[0], k), 100)}</td><td>${stP(q[0], k)}</td><td>${k}</td></tr>`; }), 'lvt') : '<p class="snone">まだ記録がありません。</p>');
  } else {
    const key = '<p class="skeys"><span><i style="background:rgb(158,80,54)"></i>勝ちやすい</span><span><i style="background:rgb(66,58,60)"></i>五分</span><span><i style="background:rgb(58,98,140)"></i>負けやすい</span></p>';
    h += stBox('種族の相性', '左の種族が上の種族と戦ったときの勝率（%）です。', `<table class="sheat"><thead><tr><th></th>${E.RACES.map(c => `<th scope="col">${stShort(c)}</th>`).join('')}</tr></thead><tbody>${E.RACES.map(a => `<tr><th scope="row">${stShort(a)}</th>${E.RACES.map(b => stCell(T.mat[a + '-' + b], `${stShort(a)}が${stShort(b)}と戦うと`)).join('')}</tr>`).join('')}</tbody></table>${key}`);
    h += stBox('強い夜・弱い夜', '夜ごとの勝率（%）です。', `<table class="sheat"><thead><tr><th></th>${ST_NI.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${E.RACES.map(a => `<tr><th scope="row">${stShort(a)}</th>${ST_NI.map((t, i) => stCell(T.ni[a + '-' + i], `${E.CLANS[a].name}・第${t}夜`)).join('')}</tr>`).join('')}</tbody></table>${key}`);
    h += stBox('優勝した旅団にいた団員', '種族ごとに多かった順に5人を並べています。絵を押すと名前と能力が表示されます。', E.RACES.map(c => { const q = T.fin[c]; return q ? `<div class="sfin"><h4>${stKin(c)}</h4><div>${q.map(x => `<span${stTip(unitTip(proto(x[0])) + `<p class="trait"><b>コンピューター</b>${E.CLANS[c].name}で優勝した旅団の${x[1]}%にいました。</p>`)}><span class="spic" ${img('u', x[0])}></span><b>${x[1]}<small>%</small></b></span>`).join('')}</div></div>` : ''; }).join(''));
  }
  return h + '</div>';
}
function stMix(T) {   // 使った団員の、種族の割合
  const C = E.RACES.concat('all', 'none').filter(c => T.mix[c]), n = C.reduce((a, c) => a + T.mix[c], 0); if (!n) return '';
  return stBox('舞台に出した団員の種族', '', `<div class="smix">${C.map(c => `<i style="flex:${T.mix[c]};background:${E.CLANS[c].col}"${stTip(`<h3>${E.CLANS[c].name}</h3><p>${stNum(stRate(T.mix[c], n))}%</p>`)}></i>`).join('')}</div><p class="skeys">${C.map(c => `<span><i style="background:${E.CLANS[c].col}"></i>${E.CLANS[c].name} ${stNum(stRate(T.mix[c], n))}%</span>`).join('')}</p>`, 'wide');
}
function stHist(L) {
  return `<ul class="shist">${L.slice(-30).reverse().map(x => `<li class="pbox"><b class="spl${x.p === 1 ? ' p1' : x.p <= x.q / 2 ? ' p2' : ''}">${x.p}<small>位</small></b><div><p class="sh1">${stWhere(x)}${E.CLANS[x.k] ? stKin(x.k) : ''}</p><p class="sh2">${[stWhen(x), E.CAPTAINS[x.c] ? esc(E.CAPTAINS[x.c].name) : '', x.d + '夜', x.n.length ? `禁止${x.n.length}枚` : '', Array.isArray(x.w) ? purseSay(x.w, x.m) : ''].filter(Boolean).map(v => `<span class="snw">${v}</span>`).join('　')}</p></div><div class="sbd">${(Array.isArray(x.z) ? x.z : []).filter(u => D[u[0]]).map(u => `<span class="spic${u[1] ? ' gold' : ''}" ${img('u', u[0])}${stTip(unitTip(Object.assign(proto(u[0]), { golden: !!u[1], atk: u[2], hp: u[3] })))}></span>`).join('')}</div></li>`).join('')}</ul>${L.length > 30 ? '<p class="snone">新しい順に30試合まで表示しています。</p>' : ''}`;
}

/* ---- 組み立て ---- */
function stBody() {
  stTips = []; const pcm = st.who === 'pc';
  if (pcm) {
    if (st.tab === 'sum') return '<p class="snote">12月28日 19:49の版で測った成績です。<br>そのあとに変更したカードと団長はまだ反映していません。</p>' + stPcSum();
    const few = 100, n = REF.g * 8, note = `<p class="snote">「${E.LEVELS.inferno.name}」の相手と同じ強さのコンピューター8人が${REF.g}試合遊んだ成績です。強さに差がなければ、優勝率は12.5%、平均は4.5位になります。<br>12月28日 19:49の版で測った成績です。<br>そのあとに変更したカードと団長はまだ反映していません。</p>`;
    return note + (st.tab === 'clan' ? stClan(REF, n, few) : `<div class="stone">${stBox({ cap: '団長ごとの成績', unit: '団員ごとの成績', item: 'アイテムごとの成績' }[st.tab], stSays[{ cap: 'c', unit: 'u', item: 's' }[st.tab]], st.tab === 'cap' ? stRank(REF.cap, n, 'c', few) : st.tab === 'unit' ? stRank(REF.un, n, 'u', few) : stRank(REF.it, n, 's', few))}</div>`);
  }
  const all = logRead().filter(stGood), F = ST_F.find(f => f[0] === st.f) || ST_F[0], L = all.filter(F[2]);
  if (!L.length) return `<div class="stone"><section class="pbox sempty"><h3>${st.wiped ? '記録を消しました' : '自分の記録はまだありません'}</h3><p>${st.wiped ? '次の試合から新しく数え始めます。' : '1試合終えるとここに表示されます。'}途中でやめた対戦は数えません。</p>${REF ? '<p>それまでは「コンピューター」の成績を参考にしてください。</p>' : ''}</section></div>`;
  const T = stAgg(L), few = Math.min(3, Math.max(1, Math.ceil(T.n / 4)));
  if (st.tab === 'sum') return stMySum(L, T);
  if (st.tab === 'clan') return stClan(T, T.n, few);
  if (st.tab === 'hist') return stHist(L);
  return `<div class="stone">${st.tab === 'unit' ? stMix(T) : ''}${stBox({ cap: '団長ごとの成績', unit: '団員ごとの成績', item: 'アイテムごとの成績' }[st.tab], stSays[{ cap: 'c', unit: 'u', item: 's' }[st.tab]], st.tab === 'cap' ? stRank(T.cap, T.n, 'c', few) : st.tab === 'unit' ? stRank(T.un, T.n, 'u', few) : stRank(T.it, T.n, 's', few))}</div>`;
}
function statsHTML() {
  const all = logRead().filter(stGood), chips = ST_F.map(f => [f[0], f[1], all.filter(f[2]).length]).filter(f => f[2]), me1 = st.who === 'me';
  return `<div class="stats"><div class="sthead"><button class="btn small" data-act="stBack">もどる</button><h2>分析</h2>${REF ? `<div class="stwho" role="radiogroup" aria-label="だれの成績か">${[['me', '自分'], ['pc', 'コンピューター']].map(w => `<button class="${st.who === w[0] ? 'on' : ''}" role="radio" aria-checked="${st.who === w[0]}" data-act="stWho" data-v="${w[0]}">${w[1]}</button>`).join('')}</div>` : ''}</div>
    <div class="sttabs" role="tablist">${ST_TABS.filter(t => me1 || t[0] !== 'hist').map(t => `<button role="tab" class="${st.tab === t[0] ? 'on' : ''}" aria-selected="${st.tab === t[0]}" data-act="stTab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>${me1 ? `<button class="btn small strst" id="stRst" data-act="stAsk"${all.length ? '' : ' disabled'}>リセット</button>` : ''}
    <div class="stbody" id="stb" tabindex="-1">${me1 && chips.length > 1 ? `<div class="stchips" role="radiogroup" aria-label="どの対戦を数えるか">${chips.map(f => `<button role="radio" class="${st.f === f[0] ? 'on' : ''}" aria-checked="${st.f === f[0]}" data-act="stF" data-v="${f[0]}">${f[1]}<small>${f[2]}</small></button>`).join('')}</div>` : ''}${me1 ? '' : all.length ? '' : '<p class="snote">自分の記録はまだありません。1試合終えると「自分」に表示されます。</p>'}${stBody()}${me1 && all.length ? `<p class="snote">${stKeep() ? '記録は遊んだスマホやパソコンごとに残ります。' : 'この画面では記録が残りません。ページを閉じると消えます。'}途中でやめた対戦は数えません。</p>` : ''}</div></div>${modalHTML()}`;
}
/* 自分の記録を消す。開いた難易度とストーリーの進みは、別の所にしまってあるので残る */
const stAskHTML = () => `<div class="veil" data-act="close"><div class="dialog homedlg" role="alertdialog" aria-label="記録を消す確認"><h2>本当に消しますか？</h2><p>自分の${logRead().filter(stGood).length}試合の<span class="snw">成績と履歴が</span><span class="snw">すべて消えます。</span><br>元に戻すことはできません。<br>開いた難易度と<span class="snw">ストーリーの</span><span class="snw">進み具合は残ります。</span></p>
      <div class="homebtns"><button class="btn" data-act="close" id="homeNo">消さない</button><button class="btn" data-act="stWipe">すべて消す</button></div></div></div>`;
function stAsk() { hideTip(); modal = { wipe: 1 }; Sfx.play('go'); render(); const n = document.getElementById('homeNo'); if (n) n.focus({ preventScroll: true }); }
function stWipe() {
  if (!modal || !modal.wipe) return; modal = null; logs = []; store.set(LOG_KEY, '[]'); st.f = 'all'; st.all = false; st.wiped = true; Sfx.play('stamp'); render();
  const n = document.getElementById('stb'); if (n) { n.scrollTop = 0; n.focus({ preventScroll: true }); }
}
function stOpen() {   // 記録があれば自分、なければコンピューターから
  logFresh(); st.wiped = false; const all = logRead().filter(stGood); st.who = st.pick || 'me'; if (st.who === 'me' && !all.length && REF) st.who = 'pc';   // pick: 自分でえらんだほう
  if (!all.some((ST_F.find(f => f[0] === st.f) || [0, 0, () => false])[2])) st.f = (ST_F.find(f => all.some(f[2])) || ST_F[0])[0];
  view = 'stats'; Sfx.play('go'); render();
}
function stAct(name, v) {
  const el = document.getElementById('stb'), y = el ? el.scrollTop : 0, same = name === 'stSort' || name === 'stRank' || name === 'stMore';
  if (name === 'stWho') { st.who = st.pick = v; if (v === 'pc' && st.tab === 'hist') st.tab = 'sum'; st.all = false; } else if (name === 'stTab') { st.tab = v; st.all = false; } else if (name === 'stF') { st.f = v; st.all = false; }
  else if (name === 'stSort') st.sort = v; else if (name === 'stRank') { st.rank = +v; st.all = false; } else if (name === 'stMore') st.all = true;
  render(); const n = document.getElementById('stb'); if (n) n.scrollTop = same || name === 'stF' ? y : 0;
  const f = name !== 'stMore' && app.querySelector(`[data-act="${name}"][data-v="${v}"]`); if (f && f.focus) f.focus({ preventScroll: true });
}

/* ---------- 物語 ---------- */
/* 記録: done=クリアした章の数、lose=章ごとの負けた回数、gift・cap=前に選んだもの、best=章ごとの残り体力 */
let taleRec = (() => { try { const r = JSON.parse(store.get('edogate-story') || '{}'); return r && typeof r === 'object' ? r : {}; } catch (e) { return {}; } })();
function taleSave() { store.set('edogate-story', JSON.stringify(taleRec)); }
const taleKept = () => { try { return JSON.parse(store.get('edogate-story') || '{}').done === taleRec.done; } catch (e) { return false; } };   // この画面で記録が残るか
const taleDone = () => Math.max(0, Math.min(TALES.length, taleRec.done | 0));
const taleTeam = () => ['mina', 'suzu'].concat(...TALES.slice(0, taleDone()).map(t => t.foes));
const taleGifts = () => TALES.slice(0, taleDone()).map(t => t.gift);
const taleNo = i => `第${i + 1}章`;
const cheerOf = ch => (taleDone() > ch ? 0 : Math.min(E.CHEER_MAX, (taleRec.lose || {})[ch] | 0));
const bgImg = n => `style="background-image:url(img/${n}.webp?v=${V})"`;
function storyHTML() {
  const d = taleDone();
  return `<div class="story"><div class="taleh"><h2>${TL.title}</h2><p class="fires" aria-label="集めた種火 ${Math.min(6, d)}個">種火 ${TALES.slice(0, 6).map((t, i) => `<i class="${i < d ? 'on' : ''}"></i>`).join('')}</p></div>
    <ol class="chaps"><li><button class="chap zero" style="--i:0" data-act="taleZero" aria-label="第0章 プロローグを見る"><span class="cimg" ${bgImg('t0')}></span><span class="cno">第0章</span><span class="cnm">プロローグ</span><span class="csee">見る</span></button></li>${TL.chapters.map((c, i) => { const ok = i <= d, b = (taleRec.best || {})[i]; return `<li><button class="chap${i < d ? ' done' : i === d ? ' now' : ' lock'}" style="--i:${i + 1}" data-act="taleCh" data-ch="${i}" ${ok ? '' : 'disabled'}><span class="cimg" ${bgImg('th' + (i + 1))}></span><span class="cno">${taleNo(i)}</span><span class="cnm">${ok ? c.name : '？？？'}</span>${i < d ? `<span class="cst">クリア${b ? `<small>体力${b}で優勝</small>` : ''}</span>` : i === d ? '<span class="cst go">ここへ進む</span>' : ''}${ok ? por(TALES[i].boss) : ''}</button></li>`; }).join('')}</ol>
    <div class="stfoot"><button class="btn" data-act="toTitle">もどる</button><button class="btn" data-act="taleCode">合言葉を入れる</button></div></div>${modalHTML()}`;
}
function sceneLines() { const c = TL.chapters[tale.ch]; return tale.part === 'open' ? TL.opening : tale.part === 'end' ? TL.ending : c[tale.part]; }
const sceneBg = () => (tale.part === 'open' ? 't0' : tale.part === 'end' ? 't8' : 't' + (tale.ch + 1));
/* セリフ [話す人, 文, 区切り]。区切りは、折り返してよいまとまりの字数（36進の1字ずつ）。「.」の前は、なるべく折らない所 */
const sayHTML = (L, one) => { const C = Array.from(L[1]), P = []; for (let i = 0, k = 0; i < C.length; k++) { const n = L[2] ? parseInt(L[2][k], 36) || C.length : C.length, sub = !!L[2] && L[2][k + 1] === '.'; P.push([C.slice(i, i + n), sub]); i += n; if (sub) k++; }
  return P.map(([c, sub]) => `<span${L[2] ? ` class="sayk${sub ? ' sub' : ''}"` : ''}>${one ? c.map(x => `<i>${esc(x)}</i>`).join('') : esc(c.join(''))}</span>`).join('<wbr>'); };
/* 折り返す所を決める。行の数はいちばん少なく、右の空きが目立たないように */
function sayLay(p) {
  const U = Array.from(p.querySelectorAll('.sayk')), n = U.length; if (n < 2) return; p.querySelectorAll('br').forEach(x => x.remove());
  const cap = p.clientWidth - 1, em = parseFloat(getComputedStyle(p).fontSize), W = U.map(u => u.getBoundingClientRect().width), T = U.map(u => u.textContent), best = [0], from = [0];
  for (let j = 1; j <= n; j++) {
    best[j] = 1e9; let w = 0;
    for (let i = j - 1; i >= 0; i--) {
      w += W[i]; if (w > cap && i < j - 1) break; const r = Math.max(0, cap - w) / em; let c = 400;
      if (j < n) c += r * r * (1 - i * .01) * (/[。！？…」]$/.test(T[j - 1]) ? .6 : /、$/.test(T[j - 1]) ? .8 : 1) + (U[j - 1].classList.contains('sub') ? 7 : 0); else if (i && w < em * 4.2) c += (4.2 - w / em) * 8;
      if (best[i] + c < best[j]) { best[j] = best[i] + c; from[j] = i; }
    }
  }
  for (let j = from[n]; j > 0; j = from[j]) U[j - 1].insertAdjacentHTML('afterend', '<br>');
}
function sayFit() {
  const p = document.getElementById('sayT'), n = p && p.parentNode.querySelector('.nexts'); if (!n) return; p.parentNode.classList.remove('long'); sayLay(p);
  const q = n.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(p); if (p.getBoundingClientRect().bottom > p.parentNode.getBoundingClientRect().bottom || Array.from(r.getClientRects()).some(c => c.width && c.bottom > q.top && c.right > q.left)) p.parentNode.classList.add('long');   // 枠の下に出るか、「次へ」に重なるとき、枠を広げる
}
function sceneHTML() {
  const L = sceneLines(), [who] = L[tale.i], left = x => x === 'mina' || x === 'suzu', seen = L.slice(0, tale.i + 1).map(x => x[0]).filter(Boolean);
  const l = seen.filter(left).pop(), r = seen.filter(x => !left(x)).pop(), face = (id, side) => (id ? `<span class="face ${side}${id === who ? ' on' : ''}${E.BOSSES[id] ? ' boss' : ''}${id === who && (tale.i === 0 || L[tale.i - 1][0] !== who) ? ' in' : ''}" ${img(E.CAPTAINS[id] ? 'c' : 'u', id)}></span>` : '');
  return `<div class="scene" data-act="sceneNext"><div class="faces">${face(l, 'l')}${face(r, 'r')}</div><button class="btn skipb" data-act="sceneSkip">とばす</button>
    <div class="tsay${who ? '' : ' tell'}">${who ? `<b class="who ${left(who) ? 'l' : 'r'}">${esc(E.capOf(who).name)}</b>` : ''}<p id="sayT" aria-live="polite">${sayHTML(L[tale.i])}</p><button class="nexts${tale.back && tale.i + 1 === L.length ? ' last' : ''}" data-act="sceneNext" aria-label="次へ">${tale.i + 1 < L.length ? '次へ' : tale.back ? 'もどる' : 'すすむ'}</button></div></div>`;
}
/* セリフを1文字ずつ出す。押すと全部出る */
let typing = null;
function typeOut() {
  const p = document.getElementById('sayT'); if (!p) return; clearInterval(typing); let n = 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { typing = null; return; }
  p.innerHTML = sayHTML(sceneLines()[tale.i], 1); sayLay(p); const S = p.querySelectorAll('i');
  typing = setInterval(() => { for (let k = 0; k < 2 && n < S.length; k++) S[n++].className = 'on'; if (n >= S.length) { clearInterval(typing); typing = null; } }, 50);
}
function sceneGo(ch, part, back) { tale = { ch: ch, part: part, i: 0, back: back }; view = 'scene'; render(); typeOut(); }
function sceneEnd() {
  clearInterval(typing); typing = null; const t = tale;
  if (t.back) { taleRec.zero = 1; taleSave(); act('story', { b: 1 }); return; }   // 「第0章」から見たときは、一覧へ戻る
  if (t.part === 'open') { Sfx.play('page'); sceneGo(0, 'before'); return; }
  if (t.part === 'before') { Sfx.play('go'); taleReady(t.ch); return; }
  if (t.part === 'after' && t.ch === TALES.length - 1) { Pics.need('dawn', () => { sceneGo(t.ch, 'end'); Sfx.play('champ'); fires(); }); return; }
  view = 'over'; render(); Sfx.play('clear');
}
let fireV = .55, fireT = [];
const firesOff = () => { fireT.forEach(clearTimeout); fireT = []; Sfx.hush(); };
const fires = () => { fireT.forEach(clearTimeout); fireT = [];
  const up = (t, x, s, v) => fireT.push(setTimeout(() => { fireV = v; FX.firework(innerWidth * x, innerHeight * (.12 + Math.random() * .36), s * P()); fireV = .55; }, t)), any = () => .1 + Math.random() * .8;
  [0, 420, 840].forEach((t, i) => up(t, [.24, .76, .5][i], 90, .16));           // すぐに、遠くの花火
  up(3856, .22, 115, .5); up(3990, .78, 115, .4);                                  // 1本目の「パン」
  up(6704, .16, 115, .5); up(6830, .5, 115, .4); up(6960, .84, 115, .4);           // 2本目の「パン」
  up(9552, .5, 230, .6); for (let i = 0; i < 9; i++) up(9790 + i * 250, any(), i % 3 ? 135 : 185, .42); };   // 3本目の「パン」から、一気に
/* 準備: 団長とお土産を選ぶ */
function taleReady(ch) {
  const team = taleTeam(), gs = taleGifts(); talePick = { ch: ch, cap: team.includes(taleRec.cap) ? taleRec.cap : 'mina', gift: gs.includes(taleRec.gift) ? taleRec.gift : gs[gs.length - 1] || null };
  tale = null; view = 'prep'; render();
}
const landTxt = k => `<b>${esc(E.LANDS[k].name)}</b><span>${esc(E.LANDS[k].text)}</span>`;
function prepHTML() {
  const q = talePick, t = TALES[q.ch], c = E.CAPTAINS[q.cap], gs = taleGifts(), ch = cheerOf(q.ch), team = taleTeam();
  const box = (h, body, cls) => `<section class="pbox ${cls || ''}"><h3>${h}</h3>${body}</section>`;
  return `<div class="prep"><h2>${taleNo(q.ch)}　${TL.chapters[q.ch].name}</h2><div class="pcols"><div class="pcol">
      ${box('この章の決まり', `<p class="land">${landTxt(t.land)}</p><p class="plan">出店に並ぶ種族: ${t.clans.length > 5 ? 'すべて' : t.clans.map(x => E.CLANS[x].name).join('・')}</p>`)}
      ${box('相手は3人です。最後まで残れば勝ちです。', `<div class="pfoe">${por(t.boss)}<p><b>${esc(E.BOSSES[t.boss].name)}</b>${esc(E.BOSSES[t.boss].text)}</p></div><p class="pals">${t.foes.map(f => `${por(f)}<span>${NICK[f]}</span>`).join('')}</p>`)}</div><div class="pcol">
      ${box('団長を選ぶ', `<div class="pcaps${team.length > 4 ? '' : ' few'}" role="radiogroup" aria-label="団長">${team.map(id => `<button class="pc${id === q.cap ? ' on' : ''}" role="radio" aria-checked="${id === q.cap}" data-act="taleCap" data-cap="${id}" aria-label="${esc(E.CAPTAINS[id].name)}">${por(id)}<span>${NICK[id]}</span></button>`).join('')}</div><p class="ptx"><b>${esc(c.name)}<i class="php${E.taleHp(q.ch, q.cap) > t.hp ? ' up' : ''}">体力${E.taleHp(q.ch, q.cap)}</i></b>${esc(say(c.text))}</p>`)}
      ${gs.length ? box('持っていくお土産を1つ選ぶ', `<div class="pgifts" role="radiogroup" aria-label="お土産">${gs.map(k => `<button class="pg${k === q.gift ? ' on' : ''}" role="radio" aria-checked="${k === q.gift}" data-act="taleGift" data-k="${k}" aria-label="${E.GIFTS[k].name}"><i ${bgImg('g_' + k)}></i></button>`).join('')}</div><p class="ptx"><b>${E.GIFTS[q.gift].name}</b>${E.GIFTS[q.gift].text}</p>`) : ''}</div></div>
    <div class="pgo"><button class="btn" data-act="story" data-b="1">地図へもどる</button><button class="gong ready" data-act="taleGo">出発</button><p class="pcheer">${ch ? `応援で毎晩のコインが${ch}枚多くなります。` : ''}</p></div></div>`;
}
/* 結果 */
function taleOver() {
  const i = g.tale.ch, t = TALES[i], c = TL.chapters[i], win = me.place === 1;
  if (!win) { const n = cheerOf(i); return `<div class="over tover"><h1>${me.place}位でした</h1><p>${taleNo(i)}「${c.name}」　第${g.tale.out || g.turn}夜で脱落</p>
    <section class="pbox"><h3>この章のヒント</h3><p>${c.hint}</p></section>${n ? `<p class="pcheer">次は応援で毎晩のコインが${n}枚多くなります。</p>` : ''}<div class="tbtn"><button class="btn" data-act="story" data-b="1">地図へもどる</button><button class="gong ready" data-act="taleRetry">もう一度</button></div></div>`; }
  return `<div class="over tover"><h1>${taleNo(i)} クリア</h1><p>残り体力 ${me.hp}・第${g.turn}夜で優勝</p><div class="gains">
    <section class="pbox"><h3>団長が仲間になりました</h3><div class="gcaps">${t.foes.map(f => `<span data-tip="c:${f}">${por(f)}<b>${NICK[f]}</b></span>`).join('')}</div><p>次の章から団長に選ぶことができます。</p></section>
    <section class="pbox"><h3>お土産をもらいました</h3><i class="gimg" ${bgImg('g_' + t.gift)}></i><p><b>${E.GIFTS[t.gift].name}</b>${E.GIFTS[t.gift].text}</p></section>
    <section class="pbox"><h3>続きの合言葉</h3><p class="word">${c.word}</p><p>${taleKept() ? '他のスマホやパソコンでこの合言葉を入れると、続きから遊ぶことができます。' : 'この画面では記録が残りません。次に開いたときにこの合言葉を入れると、続きから遊ぶことができます。'}</p></section></div>
    <button class="gong ready" data-act="story">${i + 1 < TALES.length ? '続ける' : '地図へ'}</button></div>`;
}
function taleWon() {   // 記録を付ける。同じ試合で2度は付けない
  if (g.tale.saved) return; g.tale.saved = 1; const i = g.tale.ch;
  if (me.place === 1) { taleRec.done = Math.max(taleDone(), i + 1); (taleRec.best = taleRec.best || {})[i] = Math.max((taleRec.best || {})[i] | 0, me.hp); }
  else { taleRec.lose = taleRec.lose || {}; taleRec.lose[i] = (taleRec.lose[i] | 0) + 1; }
  taleSave();
}
const plainWord = s => String(s).normalize('NFKC').replace(/[\s　]/g, '').replace(/[ァ-ヶ]/g, x => String.fromCharCode(x.charCodeAt(0) - 96));
function codeHTML() {
  return `<div class="veil" data-act="close"><div class="dialog homedlg codedlg" role="dialog" aria-label="合言葉を入れる"><h2>合言葉を入れる</h2><p>章をクリアしたときに表示された合言葉を入れると、次の章から遊ぶことができます。</p>
    <input id="taleWord" type="text" maxlength="12" autocomplete="off" enterkeyhint="done" aria-label="合言葉" placeholder="ひらがなで入力"><p class="codemsg" id="codeMsg" role="status">${modal.msg || ''}</p><div class="homebtns"><button class="btn" data-act="close">やめる</button><button class="btn primary" data-act="taleWord">決める</button></div></div></div>`;
}
/* 対戦中: 土地のきまりとボスの力 */
const landTip = () => { const t = TALES[g.tale.ch], G = g.tale.gift; return `<h3>${taleNo(g.tale.ch)} ${TL.chapters[g.tale.ch].name}</h3><p><b>${E.LANDS[t.land].name}</b><br>${E.LANDS[t.land].text}</p><p><b>ボス ${E.BOSSES[t.boss].name}</b><br>${say(E.BOSSES[t.boss].text)}</p>${G ? `<p><b>お土産 ${E.GIFTS[G].name}</b><br>${E.GIFTS[G].text}${G === 'suzu' ? (me.rung ? '（もう鳴りました）' : '（まだ使えます）') : ''}</p>` : ''}${me.cheer ? `<p><b>応援</b><br>毎晩のコインが${me.cheer}枚多くなっています。</p>` : ''}`; };
function landDlg() { const t = TALES[g.tale.ch], G = g.tale.gift; return `<div class="veil" data-act="close"><div class="dialog homedlg landdlg" role="dialog" aria-label="この章の決まり"><h2>${taleNo(g.tale.ch)}　${TL.chapters[g.tale.ch].name}</h2><section><h3>決まり: ${E.LANDS[t.land].name}</h3><p>${E.LANDS[t.land].text}</p></section><section><h3>ボス: ${E.BOSSES[t.boss].name}</h3><p>${say(E.BOSSES[t.boss].text)}</p></section>${G ? `<section><h3>お土産: ${E.GIFTS[G].name}</h3><p>${E.GIFTS[G].text}</p></section>` : ''}<section><h3>ヒント</h3><p>${TL.chapters[g.tale.ch].hint}</p></section><div class="homebtns"><button class="btn primary" data-act="close">閉じる</button></div></div></div>`; }
function taleNote() {   // 夜の始まりに、届いたものと、章のきまりを知らせる
  if (!g.tale) return; const L = []; if (me.rang) L.push(`「影の鈴」が鳴って、体力${me.hp}で持ちこたえました。`); me.rang = 0;
  if (me.gift === 'tane' && (g.turn === 4 || g.turn === 8)) L.push('「炎のかけら」の力でコインを4枚多くもらいました。');
  if (g.turn === 1) L.push(`決まり「${E.LANDS[me.land].name}」: ${E.LANDS[me.land].text}`);
  const by = {}; (me.came || []).forEach(x => { (by[x[0]] = by[x[0]] || []).push(`「${x[1]}」`); }); me.came = null; if (g.turn > 1 || !L.length || by[E.GIFTS.kagi.name]) Object.keys(by).forEach(k => L.push(`${k}で${by[k].join('')}が控えに入りました。`));
  if (L.length) toast = L.concat(toast || []).join(' ');
}
function rowSay(si, text) {
  const row = document.getElementById(si === 0 ? 'rowA' : 'rowB'), T = row ? Array.from(row.querySelectorAll('.tok')) : []; if (!T.length) return;
  const R = T.map(x => x.getBoundingClientRect()), s = document.createElement('span'), x = (Math.min(...R.map(r => r.left)) + Math.max(...R.map(r => r.right))) / 2; s.className = 'pop who'; s.textContent = text; s.style.left = x + 'px'; s.style.top = Math.min(...R.map(r => r.top)) + 'px';
  fxLayer.appendChild(s); const w = s.offsetWidth / 2 + 4; s.style.left = Math.max(w, Math.min(innerWidth - w, x)) + 'px'; setTimeout(() => s.remove(), 1700);
}

/* ---------- 画面 ---------- */
const phone = () => isPort() || innerHeight <= 500;   // スマホの形の画面か
const RD_ICON = { howto: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.4" fill="none" stroke="currentColor" stroke-width="3"/><path d="M11.4 12.6c0-2.9 2-4.8 4.8-4.8s4.7 1.8 4.7 4.2c0 3.6-4.4 3.7-4.4 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="16.4" cy="23.6" r="2.1" fill="currentColor"/></svg>',
  rules: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 8.2C12.8 5.7 8.2 5 3.4 5.6v19.2c4.8-.6 9.4.1 12.6 2.6 3.2-2.5 7.8-3.2 12.6-2.6V5.6C23.800 5 19.200 5.700 16 8.200zM16 8.200v19.200M7.300 11.300c1.800 0 3.500.3 5 .9M7.300 16.300c1.800 0 3.500.3 5 .9M24.700 11.300c-1.800 0-3.500.3-5 .9M24.700 16.300c-1.800 0-3.500.3-5 .9" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>' };
function titleHTML() {
  const far = taleDone() >= TALES.length ? '全章クリア' : taleDone() ? `第${taleDone() + 1}章から` : '全7章';
  let mid;
  if (phone()) {
    const rd = (a, n) => `<button class="rdbtn" data-act="${a}">${RD_ICON[a]}${n}</button>`, md = (a, p, n, s) => `<button class="mcard" data-act="${a}"><i class="mpic" style="background-image:url(img/${p}.webp?v=${V})"></i><b><i class="fk">${n}</i></b><span><i class="fk">${s}</i></span></button>`;
    mid = `<div class="reads">${rd('howto', 'あそびかた')}${rd('rules', '詳しいルール')}</div><div class="mcards">${md('story', 'm_story', 'ストーリーモード', far)}${N && N.ok ? md('net', 'm_net', '友達とあそぶ', '2〜8人・ネット対戦') : ''}</div>`;
  } else mid = `<div class="modes"><button class="btn primary storyin" data-act="story">ストーリーモード<span>${far}</span></button>${N && N.ok ? '<button class="btn primary storyin netin" data-act="net">友達とあそぶ<span>2〜8人</span></button>' : ''}</div><div class="opts"><button class="btn" data-act="howto">あそびかた</button><button class="btn" data-act="rules">詳しいルール</button><button class="btn" data-act="book">団員図鑑</button><button class="btn" data-act="mute" aria-pressed="${!Sfx.muted}">音 ${Sfx.muted ? 'なし' : 'あり'}</button></div>`;
  return `<div class="title${phone() ? ' home' : ''}"><img class="logo" src="img/logo.webp?v=${V}" alt="エドロワ ～江戸中バトルロワイヤル～"><div class="starts"><button class="gong ready" data-act="toSelect">はじめる</button>${mid}</div><div class="ver">${verText()}</div></div>${modalHTML()}`;
}
/* 開いたままの古いページを、新しい版に切りかえる。ゲームの途中では切りかえず、次のゲームの前に行う */
let newV = 0, askedAt = 0;
function verText() { const d = new Date(V * 1000); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}の版`; }
function toNew() {
  if (!newV || (view !== 'title' && view !== 'level') || drag || modal) return;
  try { const [v, at, n] = String(sessionStorage.getItem('edogate-new') || '').split(':').map(Number), same = v === newV; if (same && (n >= 5 || Date.now() - at < 150000)) return; sessionStorage.setItem('edogate-new', `${newV}:${Date.now()}:${same ? (n || 1) + 1 : 1}`); } catch (e) { return; }
  location.reload();
}
function askNew() {
  if (Date.now() - askedAt < 5000) return; askedAt = Date.now();
  const s = document.createElement('script'); s.src = 'version.js?t=' + Date.now();
  s.onload = () => { s.remove(); if (window.HOSHI_LATEST > V) { newV = window.HOSHI_LATEST; toNew(); } }; s.onerror = () => s.remove();
  document.head.appendChild(s);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) askNew(); });
document.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'Enter' && e.target && e.target.id === 'taleWord') { e.preventDefault(); act('taleWord'); } else if (e.key === 'Enter' && e.target && e.target.id === 'netCode') { e.preventDefault(); act('netJoin'); } else if (e.key === 'Enter' && e.target && e.target.id === 'netName') { e.preventDefault(); netName(); e.target.blur(); } else if (view === 'scene' && (e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); act('sceneNext'); } });
window.addEventListener('focus', askNew); window.addEventListener('pageshow', askNew); setInterval(() => { if (!document.hidden) askNew(); }, 60000);
function selectHTML() {
  const off = bans.includes('captain');
  return `<div class="select"><h2>団長を選ぶ</h2>${bans.length ? `<div class="banline"><span>禁止</span>${bans.map(k => `<b>${esc(E.BANS[k].name)}</b>`).join('')}</div>` : ''}<div class="caps${off ? ' nopow' : ''}">${capList().map((id, i) => { const c = E.CAPTAINS[id], done = netCaps() && N.C.caps.cap; return `<button class="capcard${done ? (done === id ? ' on' : ' off') : ''}" ${done ? 'disabled' : ''} style="--i:${i}" data-act="start" data-cap="${id}"><span class="cpic">${por(id)}<span class="hpb${!off && E.hpFor(id, lvNow()) > E.START_HP ? ' up' : ''}">${E.hpFor(id, lvNow(), off)}</span><span class="chp">体力</span></span><span class="box"><span class="nm">${esc(c.name)}</span><span class="tag">${off ? '能力は禁止' : c.skill ? (c.skill.cost ? `コイン${c.skill.cost}枚で使う力` : 'コインなしで使う力') : 'いつも働く力'}</span><span class="tx">${off ? `どの団長も能力は使えません。体力${E.hpFor(null, lvNow(), true)}で始まります。` : esc(capSay(c, E.hpFor(id, lvNow())))}</span></span></button>`; }).join('')}</div>${netCaps() ? netCapNote() : '<button class="btn backb" data-act="lvBack">もどる</button>'}</div>`;
}

const joinsOf = it => (it && !it.sp ? me.board.filter(t => t.uid !== it.uid && E.canJoin(it, t)).map(t => t.uid) : []);   // 重ねると合体できる、舞台の機巧
const burnsOf = it => (it && !it.sp && E.mayFeed(me, it) ? me.board.filter(t => t.uid !== it.uid && E.canBurn(it, t)).map(t => t.uid) : []);   // 重ねるとくべられる、舞台の焔族
const prizeWay = u => (u && (u.id === 'sumi' || (me && view === 'shop' && burnsOf(u).length)) ? '舞台に出すか焔族にくべると' : '舞台に出すと');   // 「極」のごほうびを、どうすればもらえるか
const swapsOf = s => (!s || !s.item || s.item.sp || s.item.id === 'sumi' ? [] : (s.zone === 'board' ? me.hand : s.zone === 'hand' ? me.board : []).filter(u => !u.sp && u.id !== 'sumi').map(u => u.uid));   // 入れ替えられる、控えか舞台の団員
const lab = (a, b) => (isPort() ? b : a);   // 横長の画面の言い方 / スマホの言い方
const waitBtn = () => (me.wait || hold ? `<button class="btn" data-act="waitOpen">${sel || mode ? '選び直す' : `受け取り待ち ${me.wait ? me.wait.length : 1}枚`}</button>` : '');
/* ボタンが多くて入らないときは、「左へ」「右へ」を出さない（団員は、引っぱっても動かせる）。スマホは3段まで、パソコンは5つまで */
const btnCount = h => h.split('<button').length - 1;
const rowsOf = h => { const n = (h.match(/class="btn[^"]* hf"/g) || []).length; return btnCount(h) - n + Math.ceil(n / 2); };   // スマホの枠での段の数
function actionBar() { let h = actionBar0() + waitBtn(); if (!isPort() && (me.wait || hold)) h = h.replace(/ あと\d+回/, ''); return (isPort() ? rowsOf(h) > 3 : btnCount(h) > 5) ? h.replace(/<button class="btn hf" data-act="move[LR]"[^>]*>[^<]*<\/button>/g, '') : h; }
function actionBar0() {
  const s = selItem();
  if (mode === 'skill') return `<span class="msg">団長の力を使う団員を舞台から選んでください。</span><button class="btn small" data-act="cancel">やめる</button>`;
  if (mode === 'join' && s) return `<span class="msg">合体させる相手を光っている機巧から選んでください。</span><button class="btn small" data-act="cancel">やめる</button>`;
  if (mode === 'burn' && s) return `<span class="msg">「${esc(D[s.item.id].name)}」をくべる相手を光っている焔族から選んでください。</span><button class="btn small" data-act="cancel">やめる</button>`;
  if (mode === 'swap' && s) return `<span class="msg">「${esc(D[s.item.id].name)}」と入れ替える団員を${s.zone === 'board' ? '控え' : '舞台'}の光っている団員から選んでください。</span><button class="btn small" data-act="cancel">やめる</button>`;
  if (!s) return '';
  const sw = swapsOf(s).length, sb = c => (sw ? `<button class="btn${c || ''}" data-act="swap">${lab('入れ替える', '入れ替え')}</button>` : '');
  const bb = s.zone !== 'shop' && burnsOf(s.item).length ? '<button class="btn burnb" data-act="burn">くべる</button>' : '';
  if (s.zone === 'shop') return `<button class="btn primary" data-act="buy" data-i="${s.i}">${handFull() && me.board.length < E.boardMax(me) ? lab('雇って舞台に出す', '雇って出す') : '雇う'} <b>${E.buyCost(me, s.item)}</b></button>`;
  if (s.zone === 'spell' && handFull() && S[me.spell].target && me.gold >= S[me.spell].cost) return `<span class="msg">${me.board.length ? '控えがいっぱいです。光っている団員を押すと買ってすぐに使えます。' : '控えがいっぱいです。'}</span><button class="btn" data-act="keepSpell">控えに入れる <b>${S[me.spell].cost}</b></button>`;
  if (s.zone === 'spell') return `<button class="btn primary" data-act="buySpell">${handFull() && !S[me.spell].target ? lab('買ってすぐに使う', '買って使う') : lab('アイテムを買う', '買う')} <b>${S[me.spell].cost}</b></button>${handFull() && !S[me.spell].target && me.gold >= S[me.spell].cost ? '<button class="btn" data-act="keepSpell">控えに入れる</button>' : ''}`;
  if (s.zone === 'hand') {
    if (s.item.sp) return (S[s.item.sp].target ? `<span class="msg">${!me.board.length ? '舞台に団員を出すと使えます。' : S[s.item.sp].ok && !me.board.some(S[s.item.sp].ok) ? '今の舞台には使える団員がいません。' : 'アイテムを使う相手を光っている団員から選んでください。'}</span>` : `<button class="btn primary" data-act="castSel">${lab('このアイテムを使う', 'これを使う')}</button>`) + (handFull() ? '<button class="btn" data-act="tossSel">捨てる</button>' : '');
    return (E.canPlay(me, s.item) && me.board.length < E.boardMax(me) ? `<button class="btn primary" data-act="playSel">舞台に出す</button>` : `<span class="msg">${me.board.length >= E.boardMax(me) ? '舞台がいっぱいです。' : '同じ種族は2人までです。'}</span>`) + (joinsOf(s.item).length ? '<span class="msg jm">光っている機巧を押すと合体します</span>' : '') + bb + (bb && sw ? sb(' hf') : sb()) + `<button class="btn${bb && sw ? ' hf' : ''}" data-act="sellSel">${sellBtn(s.item)}</button>`;
  }
  const jn = joinsOf(s.item).length, two = isPort() && jn && bb, room = E.handRoom(me);   // two: 合体とくべるが両方できるとき、スマホでは横に並べる
  return `<button class="btn hf" data-act="moveL" ${s.i === 0 ? 'disabled' : ''}>左へ</button><button class="btn hf" data-act="moveR" ${s.i === me.board.length - 1 ? 'disabled' : ''}>右へ</button>${jn ? `<button class="btn primary${two ? ' hf' : ''}" data-act="join">合体する</button>` : ''}${two ? bb.replace('btn burnb', 'btn burnb hf') : bb}${room || !sw ? `<button class="btn${sw ? ' hf' : ''}" data-act="toHand" ${room ? '' : 'disabled'}>${lab('控えへ戻す', sw ? '控えへ' : '控えへ戻す')}</button>` : ''}${sb(room ? ' hf' : '')}<button class="btn" data-act="sellSel">${sellBtn(s.item)}</button>`;
}

function deckHTML(interactive) {
  const c = E.CAPTAINS[me.cap], n = me.hand.length, hm = E.handMax(me);
  const skill = banned('captain') ? `<span class="passive off" data-tip="c:${me.cap}">能力は禁止</span>` : c.skill ? `<button class="btn small${mode === 'skill' ? ' on' : ''}" data-act="skill" data-tip="c:${me.cap}" ${!interactive || me.skillUsed || me.gold < c.skill.cost ? 'disabled' : ''}>${me.skillUsed ? '使用済み' : `力を使う <b>${c.skill.cost}</b>`}</button>` : `<span class="passive" data-tip="c:${me.cap}">${me.cap === 'suzu' ? (E.bellNight(g) ? '今夜もらえる' : '次は明日の夜') : me.cap === 'mari' ? `次の夜 +${me.rank + 1}` : me.cap === 'mina' ? (freeRoll() > 0 ? `無料はあと${freeRoll()}回` : '無料は明日の夜') : 'いつも働く力'}</span>`;
  const s0 = interactive && mode === 'swap' ? selItem() : null, swapT = s0 && s0.zone === 'board' ? swapsOf(s0) : null;
  const hi = interactive && sel ? me.hand.findIndex(u => u.uid === sel) : -1, wide = interactive && (hi >= 0 || !!swapT) && teNarrow(n);   // hi: 選んでいる控えの札。その右側の札は、重なりの順を逆にして右の端を見せる
  const hand = n ? me.hand.map((u, i) => tokHTML(interactive ? u : handOld(u), { z: hi >= 0 ? (i <= hi ? i : n - i) : null, zone: interactive ? 'hand' : null, cls: swapT ? (swapT.includes(u.uid) ? 'target-ok' : 'cant') : '', tri: interactive ? triKey(u) : '', i: i, a: i - (n - 1) / 2, sel: sel === u.uid, enter: interactive && !seen[u.uid] })).join('') : '';
  return `<footer class="deck"><div class="capbox">${por(me.cap, 'capMe', true)}<span class="hpb hp">${Math.max(0, view === 'combat' && !combatDone && rosterData ? rosterData[ME].hp : me.hp)}</span><span class="hptag">体力</span><span class="hplab" data-tip="b:hp"><b>体力</b>0で脱落</span><span class="capnm">あなた</span>${skill}</div>
    <div class="row hand${n >= 7 ? ' many' : ''}${interactive && teKasa(n) ? ' kasa' : ''}${hi >= 0 ? ' pkd' : ''}${wide ? ' hrg' : ''}" id="handRow" style="--n:${Math.max(5, n)};--m:${Math.max(1, n)}">${hand || (interactive ? '<span class="hempty"><span class="nw">雇った団員や</span><wbr><span class="nw">買ったアイテムが</span><wbr><span class="nw">ここに入ります</span></span>' : '')}</div>${interactive ? '<i class="hkbn">控え</i>' : ''}${interactive && !isPort() && n >= Math.min(7, hm) ? `<span class="hcount${n >= hm ? ' full' : ''}${hm < 7 ? ' few' : ''}" role="status">控え <b>${n}</b>/${hm}　${n >= hm ? 'いっぱいです' : `あと${hm - n}枚`}</span>` : ''}
    ${isPort() ? '' : purseHTML(interactive)}</footer>`;
}

/* 控えの札が重なって、1枚の見えている幅が34pxより細くなるか（縦長の画面。390pxのスマホでは6枚から） */
const teKasa = n => { if (!isPort()) return n > 6; const p = Math.min(innerWidth / 900, innerHeight / 1560); return n > 3 && (Math.min(1060, innerWidth / p) - 455 - 118 * n) / (n - 1) < -12; };   // 控えの札どうしが、札の幅の1割より大きく重なるか
const teNarrow = n => { if (!isPort() || n < 2) return false; const p = Math.min(innerWidth / 900, innerHeight / 1560); return (Math.min(1060, innerWidth / p) - 573) / (n - 1) * p < 34; };

/* ---------- 説明の枠（縦長の画面の一番下） ---------- */
const isPort = () => app.classList.contains('port');
let noteKey = null, outNote = '';   // 最後に押したものの説明 / 戦いのあとに知らせること
function noteParts() {
  const say1 = t => `<p class="nt-msg">${esc(t)}</p>`;
  if (view === 'combat') {
    const t = noteKey ? tipHTML(noteKey) : '';
    return { h: t || (combatDone && outNote ? say1(outNote) : '') + (t ? '' : man && man.ask ? `<p class="nt-hint">「${esc(askName())}」を敵の団員まで引っ張ると攻撃します。敵の団員を押すと攻撃の結果の予想が表示されます。${man.ask.guard ? '「かばう」を持った団員がいると先にその団員を倒す必要があります。' : ''}</p>` : gate ? '<p class="nt-hint">相手が先に攻撃します。「つぎへ」を押すと戦闘が始まります。</p>' : '<p class="nt-hint tsume"><span class="nw">団員を押すと、</span><wbr><span class="nw">ここに説明が出ます。</span></p>'), btn: '' };
  }
  const box = document.createElement('div'); box.innerHTML = actionBar();
  let btn = Array.from(box.querySelectorAll('.btn')).map(b => b.outerHTML).join(''), h = toast && !(noteKey && !selItem() && mode !== 'skill') ? `<p class="nt-toast" role="status">${esc(toast)}</p>` : '';
  box.querySelectorAll('.msg').forEach(m => { h += say1(m.textContent); });
  const key = selItem() ? 'u:' + sel : mode === 'skill' ? 'c:' + me.cap : noteKey, t = key ? tipHTML(key) : '', s = guideStep();
  if (t) h += t;
  else if (s) { const gd = `<div class="nt-guide${s.k === 'hikae' ? ' lg' : ''}">${s.k === 'hikae' ? '<i></i>' : ''}<b>${s.t}</b><p>${s.p}</p></div>`; h = toast && toast === nightSay ? gd + h : h + gd; btn = (g.turn > 1 ? `<button class="btn primary" data-act="guideOk" data-k="${s.k}">つぎへ</button>` : '') + '<button class="btn" data-act="guideOff">終了</button>'; }
  else if (!toast) h += '<p class="nt-hint">札や団長を押すと、ここに説明が出ます。<br>舞台と控えで団員を入れ替えできます。</p>';
  app.dataset.guide = !t && s ? s.at : '';
  const tri = rowsOf(btn) > 3 && btnCount(btn) > 4; if (tri) btn = btn.replace(/ あと\d+回/, '').replace('>控えへ戻す<', '>控えへ<');
  return { h: h, btn: btn, wide: rowsOf(btn) > 3, tri: tri };   // wide: 4つのときは、2つずつ2段に並べる。tri: 5つのときは、1つ・2つ・2つの3段
}
function noteHTML() { const q = noteParts(); return `<section class="note" id="note" aria-live="polite"><div class="nt-tx" id="ntx">${q.h}</div><div class="nt-bt${q.wide ? ' wide' : ''}${q.tri ? ' tri' : ''}" id="${view === 'combat' ? 'ctl' : 'nbt'}">${view === 'combat' ? ctlHTML() : q.btn}</div>${view === 'combat' ? sndBtn() : ''}</section>`; }
app.addEventListener('click', e => { const t = e.target.closest && e.target.closest('#ntx'); if (!t) return; if (t.parentNode.classList.contains('more')) t.scrollBy({ top: t.clientHeight - lineH(), behavior: 'smooth' }); else if (t.scrollTop > 4) t.scrollTo({ top: 0, behavior: 'smooth' }); });   // 続きがあるとき、押すと先へ進む
const lineH = () => (document.querySelector('.port .nt-tx .nt-guide:only-child') ? 42 : 48) * parseFloat(document.documentElement.style.getPropertyValue('--p'));
/* 横の帯（パソコン）: ボタンや文が多くて入らないときは、両わきの余白から順につめる */
/* 縦のスマホ: ごほうび・相手の旅団の窓は上へ寄せて、札を押したときの説明（画面の下に出る）が、ボタンや下の段の札にかぶらないようにする */
function liftDlg() { const d = app.querySelector('.veil > .dialog[aria-label="ごほうび"], .veil > .peekdlg'); if (!d) return; const p = Math.min(innerWidth / 900, innerHeight / 1560), free = (innerHeight - d.offsetHeight) / 2 - 8; d.style.position = 'relative'; d.style.top = isPort() ? -Math.max(0, Math.min(310 * p, free)) + 'px' : ''; }
/* 真ん中のお知らせ（パソコン） */
let obiT = 0, obiSay = '', obiAt = 0;
const obiLife = t => Math.max(4200, 1900 + 130 * t.length);   // 読むのにかかる時間
function obi() {
  clearTimeout(obiT); const m = isPort() ? null : app.querySelector('.phase-shop .mid'), el = m && m.querySelector('.toast');
  if (!el) { if (!toast) obiSay = ''; return; }
  const now = performance.now(), life = obiLife(toast); if (toast !== obiSay) { obiSay = toast; obiAt = Math.max(now, bannerAt + 1100); }
  const left = obiAt + life - now, gone = () => { const wait = guideHit(guideStep0()); if (toast === obiSay) toast = ''; obiSay = ''; if (wait && !(drag && drag.on)) { render(); return; } const x = app.querySelector('.phase-shop .mid .toast'); if (x) x.remove(); };
  if (left <= 0) { gone(); return; }
  el.style.animation = `obi ${life}ms linear ${Math.round(obiAt - now)}ms both`; obiT = setTimeout(gone, left);
  if (m.querySelector('.btn')) return;
  m.className = 'mid obi1'; if (el.offsetWidth <= m.clientWidth) return;   // 1行
  m.className = 'mid obi1 obi2'; if (el.offsetWidth > m.clientWidth) m.className = 'mid obi1 obi2 obi3';   // 左へ広げる → 2行
}
function fitMid() { liftDlg(); obi();
  const m = app.classList.contains('port') ? null : document.querySelector('.phase-shop .mid'), c = m && m.children; if (!c || !m.querySelector('.btn')) return;
  const T = m.querySelectorAll('.msg, .toast');
  for (let k = 0; k < 6; k++) { m.className = 'mid' + (k ? ' t' + k : ''); T.forEach(x => { x.style.width = k > 1 ? Math.min(30, Math.ceil(x.textContent.length / 2) + 2.2) + 'em' : ''; });   // 文は、つめるときだけ2行にする
    if (c[c.length - 1].getBoundingClientRect().right - c[0].getBoundingClientRect().left <= m.getBoundingClientRect().width + 1 && Array.from(c).every(x => x.offsetHeight <= m.offsetHeight + 5)) return; }
}
function fitMc() {   // タイトルの札の文字: 端末やアプリの設定で文字が大きくなっても、札の幅に収まるまで縮める
  app.querySelectorAll('.mcard .fk').forEach(e => { e.style.fontSize = ''; const max = e.closest('.mcard').clientWidth * .9; let k = 1; for (let n = 0; n < 4; n++) { const w = e.getBoundingClientRect().width; if (!w || w <= max) break; k *= max / w * .995; e.style.fontSize = k + 'em'; } });
}
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => fitMc());
function itemMore() { const w = app.querySelector('.itemdlg > .items'); if (w) w.parentNode.classList.toggle('more', w.scrollHeight - w.clientHeight > 6 && w.scrollTop + w.clientHeight < w.scrollHeight - 6); }   // 下に続きがある印
function moreMark() { const t = document.getElementById('ntx'); if (!t) return; const L = lineH(); t.style.height = Math.floor((t.parentNode.clientHeight - 36 * L / 48 + 2) / L) * L + 'px'; t.parentNode.classList.toggle('more', t.scrollHeight > t.clientHeight + 6 && t.scrollTop + t.clientHeight < t.scrollHeight - 6); }
function refreshNote() {
  const t = document.getElementById('ntx'); if (!t) return;
  const q = noteParts(), b = document.getElementById('nbt'); if (t.innerHTML !== q.h) { t.innerHTML = q.h; t.scrollTop = 0; } if (b) { b.innerHTML = q.btn; b.classList.toggle('wide', q.wide); b.classList.toggle('tri', !!q.tri); } moreMark();
}
function dropTip(e) { if (e && e.target.closest && e.target.closest('.note, .gong')) return; hideTip(); if (noteKey) { noteKey = null; refreshNote(); } }
app.addEventListener('scroll', e => { if (e.target.id === 'ntx') moreMark(); else if (e.target.classList && e.target.classList.contains('items')) itemMore(); }, true);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(itemMore);
const nightText = () => `第${g.turn}夜`;
const payTip = () => { const c = [...new Set(me.shop.map(u => E.buyCost(me, u)))]; return c.length > 1 ? '札の下に表示されたコインで' : `コイン${c[0] || E.COST_BUY}枚で`; };
const purseHTML = on => `<div class="purse${me.gold < 1 ? ' none' : ''}" data-tip="b:coin" aria-label="コイン ${me.gold}枚"><span class="c"></span><span class="lb">コイン</span><span class="amt"><b class="n">${me.gold}</b>枚</span><span class="use">${!on ? '毎晩もらえます' : me.gold >= Math.min(E.COST_BUY, ...me.shop.map(u => E.buyCost(me, u))) ? '団員を雇うお金' : me.gold > 0 ? '入れ替えに使えます' : '使い切りました'}</span></div>`;
const headHTML = () => `<div class="phead"><button class="btn" data-act="menu">メニュー</button><span class="night">${nightText()}</span>${purseHTML(true)}</div>`;
const barHTML = () => `<div class="hbar"><b class="cnt">舞台 ${me.board.length}/${E.boardMax(me)}</b>${chipsHTML()}${banChips()}</div>`;
/* 攻撃する相手を選ぶ */
const aimOf = uid => (man && man.ask ? man.ask.can.find(c => c.uid === uid) : null);
const touchy = () => ptr !== 'mouse';
function aimTip(uid) {   // 攻撃したときの結果の予想
  const c = aimOf(uid), a = c && cmap[man.ask.from]; if (!a) return ''; const k = man.ask, nm = `「${esc(D[a.id].name)}」`, left = n => `の体力は<span class="nw">残り${kazu(n)}になります</span>`;
  const g1 = c.ward ? '相手の「護符」が割れるだけでダメージはありません' : c.kill ? '相手を倒せます' : '相手' + left(c.left);
  const k1 = k.first ? `「${E.kwName(a, 'twin')}」の${k.nth}回目なので打ち返しは受けません` : !c.take ? '打ち返しは受けません' : c.lose ? `${nm}は打ち返しで倒れます` : nm + left(a.hp - c.take);
  return `<p class="tritip">${g1}。${k1}。${c.half ? `「かばう」で${a.venom ? '攻撃の分' : 'ダメージ'}は半分になります。` : ''}${k.wide ? '全体攻撃なので敵全員に当たります。' : k.cleave ? '両隣の敵にも当たります。' : ''}</p>`;
}
const aimWord = c => (c.lose ? (c.kill ? '相打ち' : '返り討ち') : c.ward ? '護符を割る' : c.kill ? '倒せる' : `残り${kazu(c.left)}`);
const aimCls = c => (c.lose ? (c.kill ? 'even' : 'bad') : c.ward ? 'ward' : c.kill ? 'good' : 'part');
function ctlHTML() {
  if (gate) return '<button class="btn primary" data-act="gate">つぎへ</button>' + (isPort() ? '' : '<button class="btn small" data-act="skip">結果へ</button>');
  if (!man || !man.ask) return speedHTML() + (isPort() ? sndBtn() : '');
  return `${man.sel ? '<button class="btn primary" data-act="hit">攻撃する</button>' : ''}<button class="btn small" data-act="toAuto">残りは自動</button>${man.sel && isPort() ? '' : '<button class="btn small" data-act="skip">結果へ</button>'}`;
}
const askName = () => { const c = man && man.ask && cmap[man.ask.from]; return c ? D[c.id].name : ''; };
function askSay() {
  const k = man.ask, d = pull && pull.on && !pull.no ? pull : null;
  if (d) return d.over ? 'ここで離すと攻撃します' : d.ng ? '先に「かばう」を持った団員を倒す必要があります' : '敵の団員に重ねて離すと攻撃します';
  return man.sel ? 'もう一度押すと攻撃します' : k.can.length < 2 ? (isPort() ? `「${askName()}」の${k.twin ? k.nth + '回目の攻撃' : '番'}です` : `「${askName()}」を敵の団員まで引っ張ると${k.twin ? k.nth + '回目の攻撃をします' : '攻撃します'}`) : `「${askName()}」が${k.twin ? k.nth + '回目に' : ''}攻撃する相手を選んでください`;
}
function showAsk() {   // 攻撃する団員と、選べる相手を光らせる
  bannerEl.className = '';
  const k = man.ask, gm = fieldEl(); if (!gm) return;
  gm.classList.add('ask'); const a = cel(k.from); if (a) a.classList.add('asker');
  app.querySelectorAll('#rowB .tok').forEach(el => {
    const c = aimOf(el.dataset.uid); el.classList.toggle('aim', !!c); el.classList.toggle('noaim', !c); el.classList.toggle('aimed', !!c && man.sel === c.uid); const o = el.querySelector('.t-fc'); if (o) o.remove();
    if (c) { const s = document.createElement('b'); s.className = 't-fc ' + aimCls(c); s.textContent = aimWord(c); el.appendChild(s); }
  });
  setMsg(askSay(), 'askm'); if (ln) { ln.foe = false; ln.t0 = performance.now(); ln.wait = man.picks.length ? 3000 : 500; lnDraw(); } const ctl = document.getElementById('ctl'); if (ctl) ctl.innerHTML = ctlHTML(); refreshNote();
}
function hideAsk() {
  const gm = fieldEl(); if (!gm) return; gm.classList.remove('ask');
  gm.querySelectorAll('.tok').forEach(el => { el.classList.remove('aim', 'aimed', 'noaim', 'asker'); const o = el.querySelector('.t-fc'); if (o) o.remove(); });
  setMsg(''); const ctl = document.getElementById('ctl'); if (ctl && !combatDone) ctl.innerHTML = ctlHTML();
}
const ask = need => new Promise(r => { man.ask = need; man.sel = null; man.done = x => { pullOff(); man.ask = null; man.sel = null; man.done = null; noteKey = null; hideTip(); hideAsk(); refreshNote(); r(x); }; Sfx.play('pick'); showAsk(); });
function aimAt(uid) {
  if (!aimOf(uid)) return;
  if (touchy() && man.sel !== uid) { man.sel = uid; noteKey = 'u:' + uid; Sfx.play('pick'); showAsk(); return; }   // 指では、1回目で説明を見て、2回目で攻撃する
  man.done(uid);
}
let ptr = 'mouse'; document.addEventListener('pointerdown', e => { ptr = e.pointerType || 'mouse'; }, true);
/* 札を引っ張って重ねる操作。マニュアルの戦闘で使う
   PULLS の1つずつが 使える時 live・つかむ札 grab・つかんだ時 start・動かした時 move・離した時 end・元の場所へ戻した時 home を持つ */
const PULLS = []; let pull = null, pullFrom = null, sayT = 0;   // pull: 引っ張っている最中のこと。pullFrom: 離した場所。攻撃はそこから始まる
function liftGhost(d, el, e) {   // 札をつかむ。写しが指やマウスについてくる
  const r = el.getBoundingClientRect(), k = r.width / el.offsetWidth, gh = el.cloneNode(true);
  Object.assign(d, { el: el, w: el.offsetWidth, h: el.offsetHeight, ox: (d.x0 - r.left) / k, oy: (d.y0 - r.top) / k, px: e.clientX, py: e.clientY, fx: e.clientX, vx: 0, ghost: gh });
  gh.classList.remove('asker', 'enter', 'fx', 'safe', 'hitshake'); gh.removeAttribute('data-uid');
  gh.style.cssText = `left:0;top:0;width:${d.w}px;height:${d.h}px;--u:${d.w}px;transform-origin:${d.ox}px ${d.oy}px`;   // つかんだ所を、いつも指やマウスの真下に置く
  dragLayer.innerHTML = ''; dragLayer.append(gh); el.classList.add('lifted'); document.body.classList.add('pulling');
  Sfx.play('pick'); requestAnimationFrame(pullSwing);
}
function pullSwing() { const d = pull; if (!d || !d.ghost) return; d.vx = d.vx * .8 + (d.px - d.fx) * .2; d.fx = d.px; paintGhost(d); requestAnimationFrame(pullSwing); }
function pullHome(el, x, y) {   // 離した所から、元の場所へ戻す
  const c = center(el), dx = x - c.x, dy = y - c.y; if (Math.abs(dx) + Math.abs(dy) < 2) return; el.style.zIndex = 8;
  el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${GROW})` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.3,.9,.3,1)' }).onfinish = () => { el.style.zIndex = ''; };
}
function pullOff(back) {   // 引っ張るのをやめる。back: 元の場所へ戻る動きを見せる
  const d = pull; pull = null; if (!d || !d.on) return;
  document.body.classList.remove('pulling'); dragLayer.innerHTML = ''; if (d.no) return;
  d.el.classList.remove('lifted'); noteKey = null;
  if (back && d.m.live() && d.el.isConnected) { pullHome(d.el, ghostX(d, d.px), ghostY(d, d.py)); d.m.home(d); }
}
app.addEventListener('pointerdown', e => {
  if (pull && pull.on) { if (!e.isPrimary) return; pullOff(true); }
  pull = null; if (e.button > 0 || !e.target.closest) return;
  const m = PULLS.find(q => q.live()), got = m && m.grab(e.target); if (got) pull = Object.assign({ m: m, pid: e.pointerId, x0: e.clientX, y0: e.clientY, on: false }, got);
});
const pullTo = e => { pull.px = e.clientX; pull.py = e.clientY; paintGhost(pull); pull.m.move(pull); };
window.addEventListener('pointermove', e => {
  if (!pull || e.pointerId !== pull.pid) return;
  if (!pull.m.live()) { pullOff(); return; }
  if (e.pointerType === 'mouse' && !(e.buttons & 1)) { pullOff(true); return; }   // 画面の外で離していたら、元の場所へ戻す
  if (!pull.on) {
    if (Math.hypot(e.clientX - pull.x0, e.clientY - pull.y0) < 8) return; pull.on = true;
    try { app.setPointerCapture(pull.pid); } catch (err) { /* 指が先に離れたとき */ }
    hideTip(); pull.m.start(pull, e);
  }
  if (!pull.no) pullTo(e);
});
window.addEventListener('pointerup', e => { if (!pull || e.pointerId !== pull.pid) return; if (!pull.on || pull.no || !pull.m.live()) { pullOff(); return; } pullTo(e); pull.m.end(pull); });
window.addEventListener('pointercancel', e => { if (pull && e.pointerId === pull.pid) pullOff(true); });
app.addEventListener('lostpointercapture', e => { if (e.target === app && pull && pull.on && e.pointerId === pull.pid) pullOff(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pullOff(true); });
/* 今が番の団員を敵まで引っ張って離すと攻撃する。敵のいない所で離すと元の場所へ戻る */
function pullAim(d) {   // 重なっている敵。指やマウスの下にいる敵が先で、いなければいちばん大きく重なっている敵
  const gx = ghostX(d, d.px), gy = ghostY(d, d.py), hw = d.w * GROW / 2, hh = d.h * GROW / 2; let b = null, m = .4;
  app.querySelectorAll('#rowB .tok').forEach(el => {
    const r = el.getBoundingClientRect(), on = d.px >= r.left - r.width * .08 && d.px <= r.right + r.width * .08 && d.py >= r.top - r.height * .06 && d.py <= r.bottom + r.height * .06;
    const w = Math.min(gx + hw, r.right) - Math.max(gx - hw, r.left), h = Math.min(gy + hh, r.bottom) - Math.max(gy - hh, r.top);
    const v = on ? 9 - Math.hypot(d.px - (r.left + r.right) / 2, d.py - (r.top + r.bottom) / 2) / r.width : w > 0 && h > 0 ? w * h / (r.width * r.height) : 0;
    if (v > m) { m = v; b = el; }
  });
  return b;
}
PULLS.push({
  live: () => inAsk(), home: () => showAsk(),
  grab: t => { const el = t.closest('#rowA .tok'); return el && { uid: el.dataset.uid }; },
  start(d, e) {
    const el = cel(d.uid); man.sel = null; noteKey = null;
    if (!el || d.uid !== man.ask.from) { d.no = 1; showAsk(); Sfx.play('error'); saySoon(`今は「${askName()}」が攻撃する番です`); return; }
    d.over = d.ng = null; liftGhost(d, el, e); showAsk();
    d.tip = document.createElement('b'); d.tip.className = 'pulltip'; d.tip.hidden = true; dragLayer.append(d.tip);
  },
  move(d) {
    const el = pullAim(d), id = el ? el.dataset.uid : null, c = id && aimOf(id), over = c ? id : null, ng = el && !c ? id : null;
    if (over === d.over && ng === d.ng) return;
    d.over = over; d.ng = ng; noteKey = over ? 'u:' + over : null;
    app.querySelectorAll('#rowB .tok').forEach(x => x.classList.toggle('aimed', x.dataset.uid === over));
    d.tip.hidden = !c;
    if (c) { const q = center(el); d.tip.className = 'pulltip ' + aimCls(c); d.tip.textContent = aimWord(c); d.tip.style.left = q.x + 'px'; d.tip.style.fontSize = Math.max(13, el.offsetWidth * .26) * TZ + 'px'; d.tip.style.top = Math.max(d.tip.offsetHeight + 4, q.y - el.offsetHeight * .43) + 'px'; }
    setMsg(askSay(), 'askm'); refreshNote();
  },
  end(d) {
    if (!d.over) { pullOff(true); if (d.ng) saySoon('先に「かばう」を持った団員を倒す必要があります'); return; }
    pullFrom = { uid: d.uid, x: ghostX(d, d.px), y: ghostY(d, d.py), t: performance.now() }; man.done(d.over);
  }
});
function saySoon(t) { const k = man.ask; setMsg(t, 'askm'); clearTimeout(sayT); sayT = setTimeout(() => { if (inAsk() && man.ask === k && !pull) setMsg(askSay(), 'askm'); }, 2200); }
app.addEventListener('click', e => { if (!inAsk()) return; const t = e.target.closest && e.target.closest('#rowB .tok.aim'); if (t) aimAt(t.dataset.uid); });
app.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && inAsk()) { const t = e.target.closest && e.target.closest('#rowB .tok.aim'); if (t) { e.preventDefault(); ptr = 'mouse'; aimAt(t.dataset.uid); } } });
const speedHTML = () => [1, 2, 4].map(v => `<button class="btn small${speed === v ? ' on' : ''}" data-act="speed" data-v="${v}">×${v}</button>`).join('') + '<button class="btn small" data-act="skip">結果へ</button>';

/* ---------- はじめての人への案内（3夜目まで。読んだら次へ進む） ---------- */
const guideHit = s => !!s && !isPort() && !!toast && (g.turn > 1 || s.at === 'hand');   // パソコンで、お知らせの帯に重なる吹き出し
/* 重なるときは、夜のはじめのお知らせなら案内が先（お知らせは、読み終わると出る）。押したあとのお知らせなら、お知らせが先 */
const guideStep = () => { const s = guideStep0(); return guideHit(s) && toast !== nightSay ? null : s; };
function guideStep0() {
  if (!guideOn || view !== 'shop' || modal || me.discover || asking() || (!isPort() && (sel || mode))) return null;
  const s = selItem(), held = !!(s && s.zone === 'hand');   // 控えの札を選んだら、案内で隠さない
  const lost = report && report.human && report.human.winner === 1 ? report.human.dmg : 0;
  if (g.turn === 1) {
    if (me.board.length) return { k: 'go', at: 'gong', t: '「戦闘開始」を押しましょう', p: netOn ? '全員が押すと戦闘画面へ進みます。' : 'マニュアルを選ぶと好きな相手を選んで攻撃できます。' };
    if (me.hand.some(u => !u.sp)) return held ? null : { k: 'place', at: 'hand', t: '雇った団員は控えに入ります', p: '控えの団員は戦闘に参加しません。青い<span class="nw">舞台へ</span>引っ張って<span class="nw">出してみましょう。</span>' };
    if (me.gold >= Math.min(E.COST_BUY, ...me.shop.map(u => E.buyCost(me, u)))) return { k: 'buy', at: 'purse', t: payTip().includes('札の下') ? '札の下の数のコインで雇えます' : `${payTip()}1人雇えます`, p: '上に並んだ団員の札を1枚、<span class="nw">青い舞台へ</span>引っ張ってください。' };
    return null;
  }
  if (!guideOk.spell && !held && me.board.length && me.hand.some(u => u.sp)) return { k: 'spell', at: 'hand', t: 'アイテムは1回だけ使えます', p: '札に「団員に重ねる」と書いてあれば団員へ、「舞台で使う」と書いてあれば舞台へ引っ張ってみましょう。' };
  const L = [
    { k: 'hp', at: 'hp', t: 'これがあなたの体力です', p: `${lost ? `さっき負けたので${lost}減りました。` : '戦闘に負けると減ります。'}<span class="nw">0になると</span>脱落です。` },
    { k: 'hikae', at: 'hikae', t: '控え', p: `すぐに使わない団員やアイテムを${E.handMax(me)}枚まで<span class="nw">置いておける</span>場所です。控えの団員は<span class="nw">戦闘に</span><span class="nw">参加しません。</span>団員を<span class="nw">引っ張ると</span><span class="nw">控えに</span><span class="nw">連れていく</span>ことが<span class="nw">できます。</span>` },
    { k: 'coin', at: 'purse', t: 'コインは毎晩もらえます', p: '使い残しても次の夜に<span class="nw">持ち越す</span>ことはできません。' },
    { k: 'up', at: 'rank', t: '出店のランク', p: '出店にはランクがあります。コインを使って出店のランクを上げると、出てくる団員のランクも上がります。' }
  ];
  if (g.turn >= 3 && !E.rollFull(me)) L.push({ k: 'reroll', at: 'reroll', t: '入れ替え', p: me.freeRerolls > 0 ? `出店の札をすべて新しい札に入れ替えることができます。今夜はあと${freeRoll()}回まで無料です。` : `コイン${E.COST_REROLL}枚で出店の札をすべて新しい札に入れ替えることができます。` });
  if (g.turn >= 3) L.push({ k: 'freeze', at: 'freeze', t: '取り置き', p: '出店の札を次の夜まで残しておくことができます。コインが足りないときに便利です。' });
  if (!guideOk.join && me.hand.some(u => !u.sp && joinsOf(u).length)) return held ? null : { k: 'join', at: 'hand', t: '機巧どうしは合体できます', p: '控えの機巧を舞台の機巧に重ねると、強さと力が合わさって1体になります。' };
  if (!guideOk.burn && me.hand.some(u => !u.sp && burnsOf(u).length && (u.id === 'sumi' || D[u.id].onBurned || me.board.length >= E.boardMax(me)))) return held ? null : { k: 'burn', at: 'hand', t: '焔族は炭や団員を「くべる」ことができます', p: 'くべる：くべられた側は<span class="nw">くべた側の</span>強さを得ます。' };
  const tb = topBond(); if (g.turn >= 3 && tb && tb.n >= 2 && tb.n < E.BOND[0]) L.push({ k: 'bond', at: 'bond', t: '同じ種族をそろえる', p: `舞台に同じ種族が${E.BOND[0]}人そろうと、その種族の力が${E.bondOf(E.BOND[0], tb.c)}倍になります。${E.BOND[1]}人そろうと${E.bondOf(E.BOND[1], tb.c)}倍です。` });
  if (g.turn >= 3 && !banned('kiwami')) L.push({ k: 'three', at: 'hand', t: '同じ団員を3人集める', p: '3人そろうと2倍強い「極」になります。「極」を舞台に出すと上のランクの団員を1人もらえます。' });
  return L.find(x => !guideOk[x.k]) || null;
}
function guideHTML() {
  const s = guideStep(); app.dataset.guide = s ? s.at : ''; if (!s) return '';
  return `<div class="guide at-${s.at}" role="status"><b>${s.t}</b><p>${sens(s.p).map(x => `<span class="sen">${x}</span>`).join('')}</p><span class="gb">${g.turn > 1 ? `<button class="btn small primary" data-act="guideOk" data-k="${s.k}">つぎへ</button>` : ''}<button class="btn small" data-act="guideOff">終了</button></span></div>`;
}
function guideEnd() { guideOn = false; tut.done = true; store.set('edogate-guide', 'done'); }

let pressBy = ''; addEventListener('pointerdown', e => { pressBy = e.pointerType; app.classList.toggle('tap', pressBy !== 'mouse'); }, { capture: true, passive: true });
const byTouch = () => (pressBy ? pressBy !== 'mouse' : isPort() || matchMedia('(hover: none)').matches);
const HOW = window.buildHowto(E, { tokHTML: tokHTML, proto: proto, por: por, touch: byTouch, tip: k => spellTip(k, 'shop') });
const sens = t => t.match(/[^。]*。(?:<\/span>)*|[^。]+$/g) || [t];   // 「。」のあとで分ける
/* ---------- あそびかた: 実際の画面で練習する ----------
   練習の間は、今の対戦（なければ題名の画面）をしまい、練習用の対戦に入れ替える。終わると、しまった物をそのまま戻す
   札を引っ張る操作・戦闘の計算・動き・音は、どれも本物と同じ関数が行う。ここにあるのは、文と光と指と、押してよい所の決まりだけ */
let ln = null, lnMine = null; const lnOk = {};   // ln: 練習の今。lnMine: 雇う練習で選んだ団員。lnOk: 試した種族
const lnBox = document.createElement('div'), lnFx = document.createElement('div');
lnBox.id = 'lesson'; lnBox.hidden = true; lnBox.setAttribute('role', 'dialog'); lnBox.setAttribute('aria-label', 'あそびかた'); lnFx.id = 'lnfx'; lnFx.setAttribute('aria-hidden', 'true');
lnBox.innerHTML = `<b class="lt"></b><button class="btn lx" data-ln="close">閉じる</button><div class="lb" aria-live="polite"><h3></h3><p class="ls"></p><p class="la"></p></div><div class="lv"><button class="btn" data-ln="back">もどる</button><span class="hdots">${HOW.map((x, k) => `<button data-ln="dot" data-i="${k}" aria-label="${k + 1}ページ目 ${x.t}"></button>`).join('')}</span><button class="btn primary" data-ln="next">つぎへ</button></div>`;
document.body.append(lnFx, lnBox);
const lnQ = q => lnBox.querySelector(q), lnF = x => (typeof x === 'function' ? x() : x), lnS = () => (ln && ln.S ? ln.S[ln.k] : null);
const lnKeep = () => ({ v: [g, me, ME, netOn, view, kept, keptSeen, seen, report, rosterData, man, starSaid, rec, toast, nightSay, guideOn, guideOk, lastGold, lastBoards, cmap, cmax, combatDone, skip, speed, level, bans, hold, waitHide, twinMsg, discSay, triSeen, wardSoon, mariSeen, outNote, noteKey, sure, tale, sel, mode], n: doIt.n, w: isMan.v, g: g, me: me, view: view, rec: rec, netOn: netOn });
function lnPut(k) { [g, me, ME, netOn, view, kept, keptSeen, seen, report, rosterData, man, starSaid, rec, toast, nightSay, guideOn, guideOk, lastGold, lastBoards, cmap, cmax, combatDone, skip, speed, level, bans, hold, waitHide, twinMsg, discSay, triSeen, wardSoon, mariSeen, outNote, noteKey, sure, tale, sel, mode] = k.v; doIt.n = k.n; isMan.v = k.w; }
function lnClear() {   // 動いている途中の物を、すべて止める
  playToken++; man = null; gate = null; ending = null; pullOff(); if (drag) { drag = null; dragLayer.innerHTML = ''; } clearTimeout(discHold); discHold = null; clearTimeout(ln.t);
  fxLayer.innerHTML = ''; FX.clear(); UG.clear(); lastBoards = null; bannerEl.className = ''; hideTip(); sel = null; mode = null; toast = ''; noteKey = null; skip = false; speed = 1; hold = null; combatDone = false; catchUp = false;
}
let lnTill = 0, lnOsu = null, lnOsi = null; const lnHold = () => { const t = performance.now(); lnOsi = lnOsu; lnOsu = null; lnTill = lnOsi ? t + 1500 : 0; if (lnOsi) requestAnimationFrame(() => requestAnimationFrame(() => { lnTill = Math.max(t + 450, performance.now() + 250); })); };
function lnStop() {   // 練習を終えて、元の画面に戻す。窓を出すか閉じるかは、呼んだ側が決めて描き直す
  if (!ln) return; lnHold(); const k = ln.keep; lnClear(); cancelAnimationFrame(ln.raf); ln = null; lnPut(k); modal = null; lnBox.hidden = true; lnFx.innerHTML = '';
}
function lnShut() { lnStop(); if (lvOn) { act('lvNext', { y: 1, b: 1 }); return; } Sfx.play('click'); render(); if (newV) setTimeout(toNew, 0); }

/* ----- 練習用の対戦 ----- */
const lnU = x => { const a = [].concat(x), u = E.makeUnit(g, a[0]); return Object.assign(u, lnF(a[1])); };   // 'id' か ['id', {違う所}]
const lnC = x => (S[x] ? { uid: 's' + (g.uidc++), sp: x } : lnU(x));
function lnPair(f) { const F = f || 1; g.pairs = [[0, F]]; g.players.forEach(p => { p.nextOpp = p === me ? F : p.idx === F ? 0 : -1; }); }
function lnSet(o) {   // 夜・コイン・出店・舞台・控えを決めて、出店の画面を開く
  g = E.newGame(17, 'kiri', { bans: [], level: 'easy', purse: [3, 3] }); ME = 0; netOn = false; me = g.players[0]; E.startTurn(g); g.turn = o.turn || 1; g.lvSaw = 1; tale = null; level = 'easy'; bans = [];
  g.players.forEach((p, i) => { p.isHuman = true; p.board = []; p.hand = []; p.discover = null; p.peddler = 0; if (i && g.turn > 1) { p.hp -= [0, 9, 16, 5, 12, 3, 14, 8][i] * Math.min(1, (g.turn - 1) / 6) | 0; p.rank = Math.min(3, 1 + (g.turn > 2) + (g.turn > 5)); } });   // 全員を人の席にしておくと、コンピューターは考えない
  Object.assign(me, { rank: o.rank || 1, gold: o.gold == null ? 10 : o.gold, hp: o.hp || me.hp, shop: (o.shop || []).map(lnU), spell: o.spell || null, board: (o.board || []).map(lnU), hand: (o.hand || []).map(lnC), frozen: false }); if (o.up != null) me.upCost = o.up; if (o.more) o.more();
  lnPair(o.foe); kept = []; keptSeen = 9; mariSeen = 9; seen = {}; triSeen = {}; report = null; rec = null; guideOn = false; starSaid = true; lastGold = null; twinMsg = ''; discSay = ''; wardSoon = []; waitHide = false;
  me.shop.concat(me.board, me.hand).forEach(u => { seen[u.uid] = 1; }); lnClear(); enterShop(); bannerEl.className = '';
}
function lnNight(o) {   // 次の夜へ
  o = o || {}; const was = me.shop; lnClear(); E.startTurn(g); g.players.forEach(p => { p.discover = null; p.peddler = 0; });
  if (o.shop) me.shop = o.shop.map(lnU); else if (!o.roll) me.shop = was; me.spell = o.spell || null; if (o.gold != null) me.gold = o.gold; if (o.more) o.more(); lnPair(o.foe); enterShop(); showKept(); nightSnd();
}
function lnFix() {   // 「戦闘開始」を押したとき: 相手と、くじの種を決める。先に計算して、教えたい流れになる戦闘を選ぶ
  const w = lnS() && lnS().war; if (!w) return; const F = g.players[w.opp || 1]; lnPair(w.opp); g.prep = g.turn; F.rank = w.rank || me.rank; let safe = null;
  for (const L of w.alt || [w.foe]) for (let i = 1; i <= (w.fs ? 1 : 60); i++) {
    F.board = L.map(lnU); g.fs = w.fs || i * 104729 | 0; if (w.fs) return; const r = E.preview(g, null), a = r.events.find(e => e.t === 'start').boards[0], z = [...r.events].reverse().find(e => e.boards).boards[0];
    if (r.winner === 0 && !safe) safe = [L, g.fs]; if (r.winner === 0 && w.ok({ start: a, left: z, fall: a.filter(u => !z.some(x => x.uid === u.uid)), n: r.events.filter(e => e.t === 'attack').length, ev: r.events })) return;
  }
  if (safe) { F.board = safe[0].map(lnU); g.fs = safe[1]; }
}

/* ----- 進め方 ----- */
function lnOpen(p, c, b) {   // p: ページ、c: 種族の練習、b: 前へ戻ってきた
  if (!ln) { if (drag) dropDrag(); ln = { keep: lnKeep(), at: 0 }; if (discHold) { clearTimeout(discHold); discHold = null; } ln.raf = requestAnimationFrame(lnLoop); }
  Object.assign(ln, { p: p, c: c || '', k: 0, hist: [], man: false, S: null, key: '', min: 0 }); modal = null; Sfx.play(b ? 'click' : 'go'); ln.S = LN[c || p](); lnStep(0); Pics.ahead('how');
}
function lnPage(i, b) { const q = ln; if (HOW[i].ln) Pics.need(i > 1 ? 'how' : 'how1', () => { if (ln === q) lnOpen(i, '', b); }); else { lnStop(); act('howto', { i: i, b: b ? 1 : '' }); } }
const lnKind = u => u.sp || u.id;
const lnMark = () => { ln.h0 = me.hand.map(u => u.uid); ln.hk = me.hand.map(lnKind); ln.b0 = me.board.map(u => u.uid); ln.did = 0; };
function lnStep(k) {   // 段 k を始める
  const s = ln.S[k]; clearTimeout(ln.t); Object.assign(ln, { k: k, ok: false, hot: null, foe: false, t0: performance.now(), wait: s.slow || 600, min: 0, no: 0 }); if (s.on) s.on(); lnMark();
  if (view === 'shop' && !(s.done && s.done())) ln.hist = ln.hist.filter(q => q.k < k).concat({ k: k, g: JSON.stringify(g), man: ln.man });
  if (s.on) render(); else lnAfter();
}
function lnGoOn() { if (ln.k + 1 < ln.S.length) lnStep(ln.k + 1); else if (ln.c) { lnOk[ln.c] = 1; lnPage(ln.p); } else lnPage(ln.p + 1); }
function lnNext() {   // 「つぎへ」
  const s = lnS(); if (!s || ending || (drag && drag.on)) return;
  if (view === 'combat' && !combatDone) { if (inAsk()) { const c = lnBest(); if (man.sel) man.done(man.sel); else man.done(c.uid); } else if (!man) act('skip'); return; }
  if (ln.ok) { if (s.lag !== 0) { clearTimeout(ln.t); lnGoOn(); } return; }
  if (s.must) { lnNo(); return; }   // must: 自分で操作するまで「つぎへ」では進めない
  if (s.leave) { lnSleep(); return; }
  if (s.done) {   // まだ操作していないときは、代わりに動かして見せる。2.5秒たっても進んでいなければ、次の段へ進む
    const now = performance.now(), L = ln, k = ln.k; if (ln.no && now - ln.no > 2500 && view === 'shop') { lnGoOn(); return; } if (!ln.no) ln.no = now;
    ln.pass = true; try { s.go(); } catch (err) { console.error(err); if (ln === L && ln.k === k && !ln.ok) lnGoOn(); } finally { if (ln) ln.pass = false; } return;
  }
  if (ln.k + 1 < ln.S.length && !ln.S[ln.k + 1].on) Sfx.play('go'); if (ln.k + 1 < ln.S.length || ln.c) { if (ln.k + 1 < ln.S.length && ln.S[ln.k + 1].on) Sfx.play('go'); lnGoOn(); } else lnGoOn();
}
function lnSleep() {   // ターン終了時の力を見せて、次の夜へ進む
  const L = ln, S0 = ln.S, steps = []; Sfx.play('go'); E.endTurn(g, me, steps); (steps.length ? growShow(steps) : Promise.resolve(true)).then(ok => { if (!ok || ln !== L || L.S !== S0) return; ending = null; lnGoOn(); });
}
function lnBack() {   // 「もどる」: 1つ前の、出店の画面の段を、始めた時のまま出し直す
  if (ending || (drag && drag.on)) return; const q = ln.hist.filter(x => x.k < ln.k).pop(); if (!q) { if (ln.c) lnPage(ln.p, 1); else lnPage(ln.p - 1, 1); return; }
  Sfx.play('click'); lnClear(); modal = null; g = JSON.parse(q.g); me = g.players[0]; ln.man = q.man; me.shop.concat(me.board, me.hand).forEach(u => { seen[u.uid] = 1; }); view = 'shop'; lastGold = null;
  ln.hist = ln.hist.filter(x => x.k < q.k).concat(q); Object.assign(ln, { k: q.k, ok: false, hot: null, foe: false, t0: performance.now(), wait: 600, min: 0 }); lnMark(); render();
}
function lnAfter() {   // 画面を描き直したあと・戦闘が終わったとき: できたかを見て、文と光を合わせる
  const s = lnS(); if (!s) return;
  if (s.done && !ln.ok && s.done()) {
    ln.ok = true; const lag = s.lag == null ? (s.yes ? 1900 : 1300) : s.lag, k = ln.k, S0 = ln.S;
    if (lag) { setTimeout(() => { if (ln && ln.S === S0 && ln.k === k && ln.ok) lnNice(s); }, 330); ln.t = setTimeout(() => { if (ln && ln.S === S0 && ln.k === k && ln.ok) lnGoOn(); }, lag); } else { lnGoOn(); return; }
  }
  lnDraw();
}
function lnNice(s) { Sfx.play('star'); const L = lnEls(s.nice); if (L.length < 3) L.forEach(el => { const q = center(el); FX.gold(q.x, q.y, Math.min(q.r.width, q.r.height) * .7); }); }
function lnNo() {   // 今は使わない所を押したとき: することを、もう一度目立たせる
  const e = lnQ('.la'), t = e.textContent ? e : lnQ('.ls'); t.classList.remove('no'); void t.offsetWidth; t.classList.add('no'); if (ln.t0 + ln.wait > performance.now()) ln.t0 = performance.now() - ln.wait;
}
const lnFree = ['mute', 'speed', 'skip', 'gate', 'hit', 'toAuto'];
function lnAct(name) {   // 画面のボタン: 今の段で使う物だけを通す
  if (ln.pass || lnFree.includes(name)) return true; if (name === 'next' || name === 'again') { lnNext(); return false; }
  const s = lnS(); if (!ln.ok && s.can && s.can.includes(name)) return true; lnNo(); return false;
}
const lnUnit = (z, uid) => (z === 'spell' ? { uid: uid, sp: me.spell } : (z === 'shop' ? me.shop : z === 'hand' ? me.hand : me.board).find(u => u.uid === uid));
function lnTok(z, uid) {   // 札を押しただけのとき
  const s = lnS(), u = lnUnit(z, uid); if (!u || ln.ok) return false; if (s.tok && s.tok(z, u)) return true;
  if (s.grab && s.grab(z, u)) { ln.hot = uid; ln.t0 = performance.now() - ln.wait; Sfx.play('pick'); lnDraw(); return false; } lnNo(); return false;
}
function lnGrab(t) { const s = lnS(), z = t.dataset.zone, u = lnUnit(z, t.dataset.uid); if (u && !ln.ok && ((s.grab && s.grab(z, u)) || (s.tok && s.tok(z, u)))) return true; lnNo(); return false; }
function lnDrop(d, q) {   // 札を離したとき。今の段で置く所でなければ、元の場所へ戻す
  const s = lnS(), u = lnUnit(d.zone, d.uid), home = { shop: 'stall', spell: 'stall', hand: 'deck', board: 'stage' }[d.zone]; ln.hot = d.uid; ln.t0 = performance.now() - ln.wait + 500;
  if (!u || ln.ok || !(s.grab && s.grab(d.zone, u))) { if (u && !ln.ok) lnNo(); return false; } if (s.drop ? s.drop(q, d.zone, u) : q.z === 'stage' && d.zone !== 'board') return true; if (q.z && q.z !== home) lnNo(); return false;
}
function lnDid() { const s = lnS(); ln.did++; if (s && s.did) s.did(); }

/* ----- 文の枠 ----- */
const lnTx = t => String(t).split('|').map(x => `<span class="sayk">${esc(x)}</span>`).join('<wbr>');
function lnLay(p) {   // 文を行に分ける（行の数は最も少なく、空きも最も少なく）。少しだけ詰めると1行減るときは、詰めて同じ行につなげる
  const U = Array.from(p.querySelectorAll('.sayk')), n = U.length, T = U.map(u => u.textContent), end = T.map(x => /[。、]$/.test(x)), top = T.map(x => x[0] === '「' || x[0] === '（'); if (n < 2) return;
  const lay = css => {
    p.style.cssText = css; p.querySelectorAll('br').forEach(x => x.remove()); U.forEach(u => { u.style.marginRight = u.style.marginLeft = ''; });
    const cap = p.clientWidth - 1, em = parseFloat(getComputedStyle(p).fontSize), W = U.map(u => u.getBoundingClientRect().width), best = [0], from = [0], cut = [];
    for (let j = 1; j <= n; j++) {
      best[j] = 1e9; let w0 = end[j - 1] ? -.42 * em : 0;   // 行の終わりの「。」の右と、行の初めの「「」の左の空きは、数えない
      for (let i = j - 1; i >= 0; i--) {
        w0 += W[i]; const w = w0 - (top[i] ? .42 * em : 0); if (w0 - .42 * em > cap && i < j - 1) break; if (w > cap && i < j - 1) continue; const r = Math.max(0, cap - w) / em; let c = 400;
        if (j < n) c += r * r * (1 - i * .01) * (end[j - 1] ? .7 : 1); else if (i && w < em * 4.2) c += (4.2 - w / em) * 8;
        if (best[i] + c < best[j]) { best[j] = best[i] + c; from[j] = i; }
      }
    }
    for (let j = n; j > 0; j = from[j]) cut.push(j); cut.forEach(j => { if (top[from[j]]) U[from[j]].style.marginLeft = '-.42em'; if (end[j - 1]) U[j - 1].style.marginRight = '-.42em'; if (j < n) U[j - 1].insertAdjacentHTML('afterend', '<br>'); }); return cut.length;
  };
  const a = lay(''); if (a < 2) return; for (const c of ['letter-spacing:-.02em', 'letter-spacing:-.035em', 'letter-spacing:-.035em;font-size:.97em', 'letter-spacing:-.04em;font-size:.95em']) if (lay(c) < a) return; lay('');
}
function lnDraw(again) {
  const s = lnS(); if (!s) return; const h = lnF(s.h) || '', say = lnF(s.say) || '', ask = lnF(ln.ok && s.yes ? s.yes : s.ask) || '', war = view === 'combat' && !combatDone, btn = war ? (man || s.hand ? 'つぎへ' : '結果へ') : lnF(s.btn) || 'つぎへ', call = !war && (!s.done || (ln.ok && s.lag !== 0));
  const at = lnF(s.at) || (view === 'combat' ? 'bot' : 'up'), key = [ln.p, ln.c, ln.k, h, say, ask, btn, at, war, isPort(), innerWidth, innerHeight].join('\n'), nx = lnQ('[data-ln=next]'); lnBox.hidden = false;
  if (key !== ln.key || again) {
    const same = ln.key && ln.key.split('\n').slice(0, 3).join() === key.split('\n').slice(0, 3).join(); ln.key = key; lnBox.className = `${at}${isPort() ? ' port' : ''}${view === 'combat' ? ' war' : ''}`;
    lnQ('.lt').textContent = ln.c ? E.CLANS[ln.c].name : HOW[ln.p].t; lnQ('h3').innerHTML = h ? `<span class="lp">${lnTx(h)}</span>` : ''; lnQ('.ls').innerHTML = say ? String(say).split('/').map(x => `<span class="lp">${lnTx(x)}</span>`).join('') : ''; lnQ('.la').innerHTML = ask ? `<span class="lp">${lnTx(ask)}</span>` : '';
    nx.textContent = btn; lnBox.querySelectorAll('.hdots button').forEach((b, i) => { if (i === ln.p) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (!same) ln.min = 0; lnBox.style.minHeight = ''; lnBox.querySelectorAll('.lp').forEach(lnLay); ln.min = Math.max(ln.min, lnBox.offsetHeight); if (war) lnBox.style.minHeight = ln.min + 'px';   // 戦闘中は、文が変わっても枠の高さを変えない
    if (!same && !byTouch() && !s.done) nx.focus({ preventScroll: true });
  }
  const a = lnQ('.la'); a.classList.toggle('ok', !!ln.ok && s.lag !== 0); nx.classList.toggle('callme', call); { const off = !!s.must && !ln.ok; nx.style.opacity = off ? '.4' : ''; nx.setAttribute('aria-disabled', off); } lnSpot();
}
function lnSpot() {   // 枠の置き場所。up: 舞台のすぐ上、bot: 画面の下
  const up = lnBox.classList.contains('up'), t = up && app.querySelector(isPort() ? '#stage' : '.phase-shop .mid'); lnBox.style.bottom = t ? innerHeight - t.getBoundingClientRect().top + 8 * parseFloat(document.documentElement.style.getPropertyValue('--p')) + 'px' : '';
}

/* ----- 光と指 ----- */
function lnEls(x) { x = lnF(x); if (!x) return []; if (Array.isArray(x)) return x.reduce((a, y) => a.concat(lnEls(y)), []); if (typeof x === 'string') return Array.from(app.querySelectorAll(x)); return [x]; }
const lnCut = r => { const q = ln.box, a = r[1], b = r[1] + r[3]; if (!q || r[0] + r[2] < q[0] || r[0] > q[2] || b <= q[1] || a >= q[3]) return r; if (a < q[1] && q[1] - a > r[3] * .4) return [r[0], a, r[2], Math.round(q[1] - a - 4)]; if (b > q[3] && b - q[3] > r[3] * .4) return [r[0], Math.round(q[3] + 4), r[2], Math.round(b - q[3] - 4)]; return r; };   // 文の枠に少しだけ隠れる所は、枠の手前までにする
const lnRect = (e, m) => { const r = e.getBoundingClientRect ? e.getBoundingClientRect() : e, pr = e.querySelector && e.querySelector('.price'), b = pr ? pr.getBoundingClientRect().bottom : r.bottom; return [Math.round(r.left - m), Math.round(r.top - m), Math.round(r.width + m * 2), Math.round(Math.max(b, r.bottom) - r.top + m * 2)]; };
const lnBest = () => { const k = man.ask; return k.can.find(c => c.kill && !c.lose) || k.can.find(c => c.kill) || k.can[0]; };
function lnLoop(now) { if (!ln) return; ln.raf = requestAnimationFrame(lnLoop); if (now - ln.at < 33) return; ln.at = now; lnLight(performance.now()); }
function lnLight(now) {
  const s = lnS(); if (!s) return; const u = parseFloat(document.documentElement.style.getPropertyValue('--p')) || 1, shop = view === 'shop' && !ending, on = shop && !ln.ok;
  const glow = on && s.glow ? lnEls(s.glow).map(e => lnCut(lnRect(e, 5 * u))) : [], lit = shop && !ln.ok && (s.lit || s.glow) && !(drag && drag.on && s.free) ? glow.concat(lnEls(s.lit).map(e => lnRect(e, 5 * u))) : [];
  { const q = lnBox.getBoundingClientRect(), t = lnQ('.lt').getBoundingClientRect(); ln.box = [q.left, Math.min(q.top, t.height ? t.top : q.top), q.right, q.bottom]; }
  const k1 = lit.join('|') + '/' + innerWidth + 'x' + innerHeight; if (k1 !== ln.k1) {
    ln.k1 = k1; let d = lnFx.querySelector('.ln-dim'); if (!d) { lnFx.innerHTML = '<svg class="ln-dim"><defs><mask id="lnm"></mask></defs><rect width="100%" height="100%" fill="#050208" mask="url(#lnm)"/></svg><div class="ln-rs"></div><span class="kkh"></span>'; d = lnFx.querySelector('.ln-dim'); }
    d.classList.toggle('on', lit.length > 0); if (lit.length) d.querySelector('mask').innerHTML = '<rect width="100%" height="100%" fill="#fff"/>' + lit.map(r => `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="${12 * u}" fill="#000"/>`).join('');
  }
  const k2 = glow.join('|'); if (k2 !== ln.k2) { ln.k2 = k2; const b = lnFx.querySelector('.ln-rs'); while (b.children.length > glow.length) b.lastChild.remove(); while (b.children.length < glow.length) b.appendChild(document.createElement('i')); glow.forEach((r, i) => { b.children[i].style.cssText = `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px`; }); }
  lnNums(s); lnFing(s, now, u);
}
function lnNums(s) {   // 攻撃する順番の数字
  const n = lnF(s.nums); app.querySelectorAll('.ln-no').forEach(x => { if (!n || !n[x.parentNode.dataset.uid]) x.remove(); }); if (!n) return;
  app.querySelectorAll('#boardRow .tok, #rowA .tok').forEach(el => { const k = n[el.dataset.uid]; if (k && !el.querySelector('.ln-no')) el.insertAdjacentHTML('beforeend', `<b class="ln-no">${k}</b>`); });
}
function lnFing(s, now, u) {   // 指の絵で、引っ張り方や押す所を見せる
  const h = lnFx.querySelector('.kkh'); if (!h) return; let a = null, b = null, html = '', key = '';
  if (now - ln.t0 >= ln.wait && !ln.ok && !(drag && drag.on) && !(pull && pull.on) && !ending && !discHold) {
    if (view === 'combat') { if (inAsk() && !man.sel) { a = cel(man.ask.from); b = cel(lnBest().uid); if (a && b) { key = 'c' + man.ask.from + lnBest().uid; html = tokHTML(cmap[man.ask.from], { tip: 'n:0' }); } } }
    else if (view === 'shop') {
      const p = lnF(s.pull), t = lnF(s.tap);
      if (p) { const L = lnEls(p[0]); a = L.find(e => e.dataset.uid === ln.hot) || L[Math.floor((L.length - 1) / 2)]; b = lnEls(p[1])[0]; if (a && b) { key = 'p' + a.dataset.uid; const c = lnUnit(a.dataset.zone, a.dataset.uid); if (c) html = tokHTML(c, { tip: 'n:0' }); } }
      else if (t) { a = lnEls(t)[0]; if (a) key = 't' + (a.dataset.uid || a.dataset.act || a.className); }
    }
  }
  if (!key || !a) { if (ln.k3) { ln.k3 = ''; lnMove(h); h.className = 'kkh'; h.innerHTML = ''; } return; }
  const mid = e => { if (e.x != null && !e.getBoundingClientRect) return e; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, q = mid(a), z = b && mid(b);
  const pos = z ? [q.x, q.y, z.x - q.x, z.y - q.y] : [q.x + q.w * .22, q.y + q.h * .26, 0, 0], same = key === ln.k3; if (same && pos.every((n, i) => Math.abs(n - ln.k4[i]) < 2)) return;
  ln.k3 = key; ln.k4 = pos; h.style.cssText = `left:${pos[0]}px;top:${pos[1]}px;--dx:${pos[2]}px;--dy:${pos[3]}px;--u:${z ? a.offsetWidth : 0}px`;
  if (!same) { h.innerHTML = html + HOW.finger; h.className = 'kkh ' + (z ? 'go' : 'tap'); } lnMove(h, z && pos);
}
function lnMove(h, p) {   // 引っ張る見本の動き。行き先が変わるたびに、新しい行き先で動きを始め直す（動きの途中で行き先だけを変えると、前の向きのまま動く）
  if (ln.mv) ln.mv.cancel(); ln.mv = null; if (!p) return; const to = `translate(${p[2]}px, ${p[3]}px)`, k = (offset, transform, opacity) => ({ offset: offset, transform: transform, opacity: opacity, easing: 'ease-in-out' });
  ln.mv = h.animate([k(0, 'none', 0), k(.14, 'scale(1.06)', 1), k(.22, 'scale(1.06)', 1), k(.66, to + ' scale(1.06)', 1), k(.82, to + ' scale(1.06)', 1), k(.94, to, 0), k(1, to, 0)], { duration: 2600, iterations: Infinity });
}
app.addEventListener('click', e => { if (lnOsi && e.timeStamp < lnTill && Math.hypot(e.clientX - lnOsi[0], e.clientY - lnOsi[1]) < 48) { e.stopPropagation(); e.preventDefault(); } }, true);   // 練習の「もどる」「つぎへ」を2回押した指が、開いたばかりの窓の外やほかのボタンに当たっても、何も起こさない。見るのは同じ場所（48px以内）の押しだけで、ほかのボタンはすぐ押せる（押した時刻で見る。窓を描くのに時間がかかる端末では、画面に出てから0.25秒まで）
lnBox.addEventListener('click', e => {
  const b = e.target.closest('[data-ln]'); if (!b || !ln) return; const k = b.dataset.ln; lnOsu = [e.clientX, e.clientY];
  if (k === 'close') lnShut(); else if (k === 'next') lnNext(); else if (k === 'back') lnBack(); else if (k === 'dot' && (+b.dataset.i !== ln.p || ln.c)) lnPage(+b.dataset.i, +b.dataset.i < ln.p);
});
window.addEventListener('resize', () => { if (ln) lnDraw(true); });

/* 練習で出る絵（団員、アイテム）。ここにない絵を使うと、読み込む前に出てしまう。lnsee.js が確かめる */
const LN_PIC = ['buriki deshi dokutoge donguri gakushi gyosho haguruma haikaburi hibana hinoko hoshikuzu hoshiuri jouki kageboshi kinoko koke komori mebuki mekiki monban nakagai nejimaki noraneko shiomaneki sumi taimatsu tsukimi tsurishi yojinbo zenmai', 'hesokuri omamori onigiri'];

/* ----- 練習の中身 -----
   say: 説明、ask: してみること（「|」は行を分けてよい所、「/」は段落）、lit・glow: 明るく残す所・光らせる所、pull・tap: 指の絵、grab・tok・drop・can: 使ってよい操作、done: できたか、go: 「つぎへ」で代わりに動かす、on: 始まりの用意 */
const LN_TOK = { shop: '#shopRow .tok[data-zone=shop]', board: '#boardRow .tok', hand: '#handRow .tok' }, lnTokEl = uid => () => tokOf(uid), lnAt = (z, id) => () => { const u = me[z].find(x => x.id === id || x.sp === id); return u ? tokOf(u.uid) : null; };
const LN_MID = 'bot lmid', lnUp = () => (ln.ok ? 'up' : 'bot');   // lmid: パソコンでは舞台に重ねて、コインの枚数を見せる。lnUp: できたら上へよけて、控えを見せる
const lnWarOn = () => view === 'combat', lnWon = () => view === 'combat' && combatDone;
const lnGo = o => Object.assign({ can: ['go'], glow: ['.gong'], lit: ['#stage'], tap: '.gong', done: lnWarOn, lag: 0, go: () => act('go') }, o);
const lnFight = o => Object.assign({ done: lnWon, lag: 0 }, o);
const lnNo1 = () => { const L = view === 'shop' ? me.board : ((report && report.human.events.find(e => e.t === 'start')) || { boards: [[]] }).boards[0], n = {}; L.forEach((u, i) => { n[u.uid] = i + 1; }); return n; };
const lnWin = (o, s) => [lnGo(o), lnFight({ say: s || o.say })];
const lnFell = () => { const e = report.human.events, a = e.find(x => x.t === 'start').boards[0], z = [...e].reverse().find(x => x.boards).boards[0]; return a.map((u, i) => (z.some(x => x.uid === u.uid) ? -1 : i)).filter(i => i >= 0); };   // 倒れた団員が、左から何番目か
const lnOut = (a, b, n) => () => { me.shop = a.map(lnU); me.shop.forEach(u => { if (n) seen[u.uid] = 1; }); if (b) me.spell = b; };   // 入れ替えたあとに並ぶ札
const lnPut1 = { pull: [LN_TOK.hand, '#stage'], grab: (z, u) => z === 'hand' && !u.sp, done: () => me.board.some(u => ln.h0.includes(u.uid)), nice: () => me.board.filter(u => ln.h0.includes(u.uid)).map(u => tokOf(u.uid)), go: () => lnTake('hand', me.hand.findIndex(u => !u.sp)) };
function lnTake(z, i, f) {   // 「つぎへ」だけで進む人に、札が飛んで動くところを見せる
  const u = me[z][i], e = u && tokOf(u.uid); if (e) dropRect = { uid: u.uid, r: e.getBoundingClientRect() }; if (f) f(); else if (z === 'shop') buyToStage(i, me.board.length); else doIt(() => E.play(g, me, i, me.board.length), 'place'); render();
}
const lnBurn = { at: () => (modal && modal.burn ? 'bot' : 'up'), can: ['burnYes', 'close'], lit: () => (modal && modal.burn ? ['.burndlg'] : [LN_TOK.board]), glow: () => (modal && modal.burn ? ['#burnYes'] : [lnAt('board', 'haikaburi')]), pull: () => (modal && modal.burn ? null : [lnAt('hand', 'sumi'), lnAt('board', 'haikaburi')]), tap: () => (modal && modal.burn ? '#burnYes' : null) };   // 「本当にくべますか？」の窓が出ている間は、枠を下へよけて、その窓を見せる
const lnTie = (from, to) => ({ pull: [lnAt('hand', from), lnAt('board', to)], glow: [lnAt('board', to)], grab: (z, u) => z === 'hand' && (u.sp || u.id) === from, tok: (z, u) => (z === 'hand' && (u.sp || u.id) === from) || (z === 'board' && !!sel), done: () => me.hand.filter(u => lnKind(u) === from).length < ln.hk.filter(k => k === from).length });   // 控えの札を、舞台の団員に重ねる
const LN = {
  1: () => [   // 出店で団員を雇う
    { on: () => lnSet({ turn: 1, gold: 6, shop: ['noraneko', 'haikaburi', 'donguri'], spell: 'onigiri' }), at: 'bot', say: '上の|出店側に|ある|札が|団員です。/団員を|自分の舞台である|青いエリアに|引っ張ってみましょう。', ask: '好きな団員を|選んで|自分の舞台まで|引っ張ってみましょう。',
      lit: [LN_TOK.shop], glow: ['#stage'], pull: [LN_TOK.shop, '#stage'], grab: z => z === 'shop', done: () => me.board.length > 0, nice: LN_TOK.board, go: () => lnTake('shop', 1) },
    { at: 'bot', h: '成功です！|選んだ団員を|使えるように|なりました！', say: '自分の舞台に|入った|団員は|新しく|使うことが|できるように|なります。/購入に|必要な|コインは|札の下に|表示されます。', glow: ['#shopRow .price'], lit: [LN_TOK.shop, '#stage'], on: () => { lnMine = me.board[0].id; } },
    { at: 'bot', ask: '次は|選んだ団員で|戦闘の練習を|してみましょう。', lit: ['#stage'], glow: [LN_TOK.board] }
  ],
  2: () => {   // 戦闘画面
    const X = lnMine || 'haikaburi', war = { foe: [['mebuki', { hp: D.mebuki.hp + 1, guard: true }], 'hibana', 'hoshiuri'], fs: 104729, rank: 2 }, sh = ['yojinbo', 'gyosho', 'kinoko', 'buriki'], first = id => (lnMine === id ? '選んだ' : '');
    return [
      lnGo({ on: () => { ln.man = false; lnSet({ turn: 3, rank: 2, gold: 5, shop: sh, board: [X, 'nakagai', 'monban'] }); }, say: '戦闘開始を|押すと|戦闘画面へ|進みます。', ask: '「戦闘開始」を|押してみましょう。', nums: lnNo1, war: war }),
      lnFight({ say: '自動では|左の団員から|順番に|攻撃します。', nums: lnNo1 }),
      { say: '勝ちました！/マニュアルも|試してみましょう。', btn: '次の夜へ' },
      { on: () => { ln.man = false; lnNight({ gold: 6 }); me.hand = []; }, say: '戦闘画面には|自動と|マニュアルがあり、|マニュアルを|選ぶと|好きな相手を|選んで|攻撃できます。', ask: '「マニュアル」を|押してみましょう。', can: ['way'], glow: ['.waysw'], lit: ['#stage'], tap: '.waysw span:nth-of-type(2)', done: () => ln.man, must: true, lag: 800, go: () => act('way') },
      lnGo({ ask: '次は|「戦闘開始」を|押してみましょう。', war: war }),
      lnFight({ hand: 1, say: '相手に|「かばう」を|持った|団員が|いると|先に|その団員を|倒す|必要が|あります。', ask: () => { const c = man && man.ask && cmap[man.ask.from]; if (!c) return ln.foe ? '相手の番です。|相手は|自動で|攻撃します。' : ln.last || ''; return (ln.last = man.picks.length ? `「${D[c.id].name}」の|番です。|好きな敵まで|引っ張ってみましょう。` : `${first(c.id)}「${D[c.id].name}」を|敵の団員まで|引っ張ってみましょう。`); } }),
      { say: '勝ちました！/本番の戦闘でも|同じように|攻撃できます。' }
    ];
  },
  3: () => {   // 勝利条件。残りは自分と相手の2人だけ。2回勝つと優勝する
    const say = '戦闘に|勝つと|生き残った|団員と|出店の|ランクの|合計分の|ダメージを|相手に|与えることが|できます。', more = '戦闘を|繰り返して|相手の体力を|0にすると|相手を|倒すことが|できます。';
    const war = { foe: [['hibana', { atk: 4, hp: 6 }], ['mekiki', { atk: 4, hp: 6 }], ['deshi', { atk: 3, hp: 6 }]], ok: w => !w.fall.length, rank: 3 };
    const rest = () => g.players.forEach((p, i) => { if (i > 1) Object.assign(p, { alive: false, hp: 0, place: i + 1 }); if (i === 1) Object.assign(p, { hp: 18, rank: 3 }); });
    return [
      lnGo({ on: () => { ln.man = false; lnSet({ turn: 10, rank: 3, gold: 10, hp: 31, shop: ['jouki', 'kinoko', 'hibana', 'mekiki'], board: [['nakagai', { atk: 9, hp: 14 }], ['yojinbo', { atk: 7, hp: 12 }], ['jouki', { atk: 9, hp: 15 }]], more: rest }); }, say: say, ask: '「戦闘開始」を|押してみましょう。', war: war }),
      lnFight({}),   // ダメージの説明は戦闘開始の前に出したので、くり返さない
      { say: more, btn: '次の夜へ' },
      lnGo({ on: () => lnNight({ gold: 10 }), say: more, ask: 'もう一度|「戦闘開始」を|押してみましょう。', war: war }),
      lnFight({ say: more }),
      { say: '相手の体力が|0に|なりました！' },
      { on: () => { lnClear(); if (!g.over) E.finishGame(g); view = 'over'; Sfx.play('champ'); fires(); }, say: '自分の体力が|0になる|前に|すべての|相手を|倒すと|優勝です！' }
    ];
  },
  5: () => {   // 舞台と控え
    const war = { alt: [[['hibana', { atk: 7, hp: 4 }], ['deshi', { atk: 6, hp: 3 }]], [['hibana', { atk: 9, hp: 4 }], ['kinoko', { atk: 6, hp: 5 }]], ['hoshiuri', 'kinoko']], ok: w => w.fall.length > 0 && w.left.length > 0 }, back = '戦闘で|倒れた|団員は|次の夜に|戻ってきます。';
    return [
      { on: () => { ln.man = false; lnSet({ turn: 4, rank: 2, gold: 6, shop: ['donguri', 'gyosho', 'hoshiuri', 'mekiki'], board: ['buriki', 'nakagai'], hand: ['koke', 'onigiri'] }); }, say: 'すぐに|使わない|団員や|アイテムは|控えに|置いておくことが|できます。', ask: '控えの団員を|舞台まで|引っ張ってみましょう。', glow: [lnAt('hand', 'koke')], lit: ['#stage', LN_TOK.hand], ...lnPut1, pull: [lnAt('hand', 'koke'), '#stage'] },
      { say: '舞台と|控えの|団員は|いつでも|入れ替えることが|できます。', ask: '今度は|舞台の団員を|控えまで|引っ張ってみましょう。', glow: ['#handRow'], lit: ['#stage'], pull: [LN_TOK.board, '#handRow'], grab: z => z === 'board', drop: q => q.z === 'deck', done: () => me.hand.some(u => ln.b0.includes(u.uid)), nice: () => me.hand.filter(u => ln.b0.includes(u.uid)).map(u => tokOf(u.uid)), go: () => lnTake('board', 0, () => doBack(0)) },
      lnGo({ say: '舞台に|いる|団員が|戦闘に|参加します。', ask: '「戦闘開始」を|押してみましょう。', war: war }),
      lnFight({ say: back }),
      { say: back, btn: '次の夜へ' },
      { on: () => { ln.fell = lnFell(); lnNight({}); ln.fell = ln.fell.map(i => me.board[i]).filter(Boolean); }, say: () => `倒れた${ln.fell.map(u => `「${D[u.id].name}」`).join('と')}も|戻ってきました！`, glow: () => ln.fell.map(u => tokOf(u.uid)), lit: ['#stage'] }
    ];
  },
  6: () => {   // アイテムの使い方
    const use = () => { const b = app.querySelector('[data-act=castSel]'); return b ? b.textContent : 'これを使う'; }, hes = () => me.hand.find(u => u.sp === 'hesokuri'), on = () => { const h = hes(); return !!h && sel === h.uid; }, isH = (z, u) => u.sp === 'hesokuri', atH = lnAt('hand', 'hesokuri');   // on: 「へそくり」を選んでいるか
    return [
      { on: () => lnSet({ turn: 4, rank: 2, gold: 6, shop: ['donguri', 'hoshiuri', 'mekiki', 'buriki'], board: ['gyosho', 'nakagai', 'monban'], hand: ['onigiri', 'hesokuri'] }), say: 'アイテムを|選択したり、|引っ張って|自分の|団員に|重ねると|アイテムを|使用することが|できます。', ask: '「握り飯」を|自分の団員に|重ねてみましょう。', yes: '攻撃力と|体力が|2ずつ|増えました！', lit: [LN_TOK.hand], glow: [LN_TOK.board], ...lnTie('onigiri', 'nakagai'), glow: [LN_TOK.board], nice: () => ln.up && tokOf(ln.up), did: () => { const u = me.board.find(x => x.atk > D[x.id].atk); ln.up = u && u.uid; }, go: () => { useSpell(me.hand.findIndex(u => u.sp === 'onigiri'), me.board[1].uid); sel = null; render(); } },
      { say: 'アイテムの|効果は|アイテムを|選択すると|みることが|できます。', ask: '「へそくり」を|押してみましょう。', glow: [atH], tap: atH, grab: isH, tok: isH, drop: q => q.z === 'stage', done: () => on() || !hes(), lag: 0, go: () => clickToken('hand', hes().uid) },
      { say: 'アイテムの|効果は|アイテムを|選択すると|みることが|できます。', ask: () => (on() ? `「${use()}」を|押してみましょう。` : '「へそくり」を|押してみましょう。'), glow: () => (on() ? ['[data-act=castSel]', '#note', '#tip'] : [atH]), lit: [atH], tap: () => (on() ? '[data-act=castSel]' : atH()), can: ['castSel'], grab: isH, tok: (z, u) => isH(z, u) && !on(), drop: q => q.z === 'stage', done: () => !hes(), yes: '次の夜に|もらえる|コインが|2枚|増えました！', go: () => { useSpell(me.hand.findIndex(u => u.sp === 'hesokuri'), null); sel = null; render(); } },
      { ask: '次の夜へ|進んで|みましょう。', btn: '次の夜へ', lit: ['.purse'] },
      { on: () => lnNight({}), say: 'へそくりの|分だけ|コインが|2枚|増えています！', glow: ['.purse'] }
    ];
  },
  7: () => [   // 出店のボタン
    { on: () => lnSet({ turn: 3, rank: 1, gold: 8, up: 5, shop: ['noraneko', 'haikaburi', 'donguri'], spell: 'onigiri', board: ['buriki', 'mebuki'] }), at: LN_MID, h: 'ランクを上げる', say: '出店に|並ぶ|団員の|ランクが|上がります。/（上の場合は|コインを|5枚|使用します）', ask: '「ランクを上げる」を|押してみましょう。', glow: ['[data-act=up]'], lit: ['.purse', LN_TOK.shop], tap: '[data-act=up]', can: ['up'], done: () => me.rank > 1, go: () => act('up') },
    { at: LN_MID, h: '入れ替え', say: '出店の|団員を|全て|入れ替えます。/（上の場合は|コインを|1枚|使用します）', ask: '「入れ替え」を|押してみましょう。', glow: ['[data-act=reroll]'], lit: ['.purse', LN_TOK.shop], tap: '[data-act=reroll]', can: ['reroll'], did: lnOut(['kinoko', 'gyosho', 'hoshiuri', 'mekiki'], 'hesokuri'), done: () => ln.did > 0, nice: LN_TOK.shop, lag: 1700, go: () => act('reroll') },
    { at: LN_MID, h: '取り置き', say: '出店の札を|次の夜まで|残しておくことが|できます。', ask: '「取り置き」を|押してみましょう。', glow: ['[data-act=freeze]'], lit: [LN_TOK.shop], tap: '[data-act=freeze]', can: ['freeze'], done: () => me.frozen, nice: LN_TOK.shop, go: () => act('freeze') },
    { at: LN_MID, ask: '次の夜へ|進んで|みましょう。', btn: '次の夜へ', lit: [LN_TOK.shop] },
    { on: () => lnNight({}), at: LN_MID, say: '取り置きした|札が|残っています！/ランクを|上げるのに|必要な|コインは|毎晩|1枚ずつ|減ります。', glow: ['[data-act=up]'], lit: [LN_TOK.shop] }
  ],
  8: () => [   // 味方の団員を強くしよう！
    { on: () => lnSet({ turn: 7, rank: 2, gold: 10, up: 6, shop: ['kinoko', 'buriki', 'gyosho', 'hibana'], board: ['buriki', 'buriki', 'nakagai'] }), at: lnUp, h: '同じ団員を3人集める', ask: '3人目の|「ブリキの盾番」を|雇ってみましょう。', lit: ['#stage'], glow: [lnAt('shop', 'buriki')], pull: [lnAt('shop', 'buriki'), '#stage'], grab: (z, u) => z === 'shop' && u.id === 'buriki', done: () => me.hand.concat(me.board).some(u => u.golden), nice: '.tok.golden', lag: 2300, go: () => lnTake('shop', me.shop.findIndex(u => u.id === 'buriki')) },
    { h: '同じ団員を3人集める', say: '「極」に|なることで|パワーアップ！/1つの枠で|2倍の働きが|できるよ！', ask: '「極」の団員を|舞台まで|引っ張ってみましょう。', glow: [LN_TOK.hand], lit: ['#stage'], ...lnPut1, nice: '.tok.golden', lag: 500 },
    { ask: 'ごほうびに|好きな団員を|1人|選んでみましょう。', yes: '選んだ団員が|控えに|入りました！', at: lnUp, can: ['pick'], tap: '[data-act=pick][data-i="1"]', done: () => !me.discover && ln.did > 0, nice: () => me.hand.filter(u => !ln.h0.includes(u.uid)).map(u => tokOf(u.uid)), go: () => { discOpen(); act('pick', { i: 1 }); } }
  ],
  kiko: () => [
    { on: () => lnSet({ turn: 5, rank: 2, gold: 7, shop: ['zenmai', 'haguruma', 'gyosho', 'mekiki'], board: ['nejimaki', 'haguruma'], hand: ['buriki', 'onigiri'] }), h: 'アイテムと|「合体」を|組み合わせて|巨大に成長', ask: '「ブリキの盾番」を|「ねじ巻き鳥」に|重ねてみましょう。', yes: '合体して|1体に|なりました！', lit: [LN_TOK.board], ...lnTie('buriki', 'nejimaki'), drop: q => !!q.jid, nice: LN_TOK.board, go: () => lnTake('hand', 0, () => doJoin(() => E.merge(g, me, 0, me.board[0].uid), me.board[0].uid)) },
    { h: 'アイテムと|「合体」を|組み合わせて|巨大に成長', ask: '「握り飯」を|機巧の団員に|重ねてみましょう。', yes: '機巧の団員が|全員|強くなりました！', lit: [LN_TOK.hand], ...lnTie('onigiri', 'nejimaki'), glow: [LN_TOK.board], drop: q => q.z === 'stage', nice: LN_TOK.board, go: () => { useSpell(me.hand.findIndex(u => u.sp), me.board[0].uid); sel = null; render(); } },
    { say: 'アイテムと|「合体」を|組み合わせて|巨大に成長', lit: ['#stage'], glow: [LN_TOK.board], btn: '種族一覧へ' }
  ],
  mori: () => [
    { on: () => lnSet({ turn: 5, rank: 2, gold: 7, shop: ['donguri', 'gyosho', 'hoshiuri', 'mekiki'], board: ['donguri'], hand: ['kinoko', 'mebuki'] }), h: '「土中育成」で|控えにいる時も|グングン育つ', ask: '次の夜へ|進んで|みましょう。', btn: '次の夜へ', leave: 1, glow: [LN_TOK.hand] },
    { on: () => lnNight({}), h: '「土中育成」で|控えにいる時も|グングン育つ', ask: 'もう一度|次の夜へ|進んで|みましょう。', btn: '次の夜へ', leave: 1, glow: [LN_TOK.hand] },
    { on: () => lnNight({}), h: '「土中育成」で|控えにいる時も|グングン育つ', ask: '育った団員を|舞台まで|引っ張ってみましょう。', glow: [LN_TOK.hand], lit: ['#stage'], ...lnPut1 },
    { say: '「土中育成」で|控えにいる時も|グングン育つ', lit: ['#stage'], glow: [LN_TOK.board], btn: '種族一覧へ' }
  ],
  ushio: () => {
    const h = '割合ダメージの|「腐食」と|ダメージ無効の|「護符」が|得意な|トリッキーな種族';
    return [
      { on: () => { ln.man = false; lnSet({ turn: 8, rank: 3, gold: 10, shop: ['shiomaneki', 'tsurishi', 'kinoko', 'mekiki'], board: ['dokutoge', 'nakagai', 'dokutoge', 'gyosho'], hand: ['omamori'] }); }, say: '「護符」は|最初に受ける|ダメージを|0にします。', ask: '「お守り札」を|「波止場の仲買人」に|重ねてみましょう。', yes: '「護符」が|付きました！', lit: [LN_TOK.board], ...lnTie('omamori', 'nakagai'), drop: (q, z, u) => !!q.over && (me.board.find(x => x.uid === q.over) || {}).id === 'nakagai', go: () => { useSpell(0, me.board[1].uid); sel = null; render(); } },
      ...lnWin({ say: '「腐食」は|相手の|今の体力の|半分の|ダメージを|追加で|与えます。', ask: '「戦闘開始」を|押してみましょう。', war: { foe: [['koke', { atk: 60, hp: 200 }]], ok: w => w.left.length > 1, rank: 3 } }),
      { say: '勝ちました！/' + h, btn: '種族一覧へ' }
    ];
  },
  homura: () => [
    { on: () => { ln.man = false; lnSet({ turn: 5, rank: 2, gold: 7, shop: ['hinoko', 'gyosho', 'hibana', 'mekiki'], board: ['haikaburi', 'taimatsu'], hand: ['sumi'] }); }, h: '焔族は|炭や|団員を|「くべる」ことが|できます', say: 'くべる：|くべられた側は|くべた側の|強さを|得ます。', ask: () => (modal && modal.burn ? '「くべる」を|押してみましょう。' : '「炭」を|「灰かぶりの闘士」に|重ねてみましょう。'), yes: '炭の強さを|得ました！', ...lnTie('sumi', 'haikaburi'), ...lnBurn, drop: q => !!q.bid, go: () => { if (modal && modal.burn) { act('burnYes'); return; } doBurn('hand', 0, me.board[0].uid); sel = null; render(); } },
    ...lnWin({ say: '「全体攻撃」は|敵全員に|同時に|ダメージを|与えます。', ask: '「戦闘開始」を|押してみましょう。', war: { foe: ['mebuki', 'gakushi', 'komori', 'deshi'], ok: w => !w.fall.length } }),
    { say: '勝ちました！/全体攻撃と|「くべる」が|得意な|パワフルな種族', btn: '種族一覧へ' }
  ],
  kage: () => {
    const h = '倒しても倒しても|しつこいほど|復活する|厄介な存在。|しかも|毎回|一回り|大きくなっている';
    return [
      ...lnWin({ on: () => { ln.man = false; lnSet({ turn: 5, rank: 2, gold: 7, shop: ['komori', 'gyosho', 'kageboshi', 'mekiki'], board: ['kageboshi', 'monban'] }); }, say: h, ask: '「戦闘開始」を|押してみましょう。', war: { alt: [['gakushi', 'deshi'], ['gakushi', 'hibana'], [['deshi', { hp: 2 }], ['deshi', { hp: 2 }], ['hibana', { hp: 3 }]]], ok: w => w.left.some(u => u.id === 'kageboshi' && u.atk > D.kageboshi.atk) } }, h),
      { say: '「影ぼうし」が|復活して|勝ちました！', btn: '次の夜へ' },
      { on: () => lnNight({}), say: '「影ぼうし」が|一回り|大きく|なりました！', lit: ['#stage'], glow: [lnAt('board', 'kageboshi')], btn: '種族一覧へ' }
    ];
  },
  hoshi: () => [
    { on: () => lnSet({ turn: 5, rank: 2, gold: 7, shop: ['hoshikuzu', 'gyosho', 'hoshiuri', 'mekiki'], board: ['hoshiuri'], hand: ['tsukimi'] }), say: '唯一|アイテムを|強化できる|貴重な種族。|アイテム強化だけでなく|アイテムの生成も|担っている', ask: '「月見うさぎ」を|舞台まで|引っ張ってみましょう。', yes: '「握り飯」を|作りました！', glow: [LN_TOK.hand], lit: ['#stage'], ...lnPut1, nice: LN_TOK.hand },
    { ask: '「アイテム強化」を|押してみましょう。', yes: 'アイテムの効果が|大きく|なりました！', glow: ['[data-act=star]'], lit: [LN_TOK.hand, '#stage'], tap: '[data-act=star]', can: ['star'], done: () => ln.did > 0, go: () => act('star') },
    { ask: '「握り飯」を|自分の団員に|重ねてみましょう。', yes: () => `攻撃力と|体力が|${ln.up || 0}ずつ|増えました！`, lit: [LN_TOK.hand], ...lnTie('onigiri', 'hoshiuri'), glow: [LN_TOK.board], drop: q => q.z === 'stage', did: () => { const u = me.board.find(x => x.atk > D[x.id].atk); ln.up = u ? u.atk - D[u.id].atk : 0; }, go: () => { useSpell(me.hand.findIndex(u => u.sp), me.board[0].uid); sel = null; render(); } },
    { say: '唯一|アイテムを|強化できる|貴重な種族。|アイテム強化だけでなく|アイテムの生成も|担っている', lit: ['#stage'], glow: [LN_TOK.board], btn: '種族一覧へ' }
  ]
};
function howtoHTML() {
  const i = modal.how, p = HOW[i], last = i === HOW.length - 1;
  const body = (typeof p.s === 'function' ? p.s(modal) : p.s).replace(/data-c="(\w+)"/g, (m, c) => m + (lnOk[c] ? ' data-ok="1"' : ''));
  return `<div class="veil${modal.still ? ' still' : ''}" data-act="close"><div class="dialog wide how" role="dialog" aria-label="あそびかた"><div class="dhead"><span>あそびかた</span><button class="btn" data-act="close">閉じる</button></div>
    <h2>${p.t}</h2>${body}<div${p.p ? '' : ' hidden'} class="say"><span>${(typeof p.p === 'function' ? p.p() : p.p).split('<br>').map(x => `<span class="pg">${x.startsWith('<') ? x : sens(x).map(y => `<span class="sen">${y}</span>`).join('')}</span>`).join('')}</span></div>
    <div class="hnav">${i ? `<button class="btn" data-act="howto" data-i="${i - 1}">もどる</button>` : '<span></span>'}<span class="hdots">${HOW.map((x, k) => `<button data-act="howto" data-i="${k}" aria-label="${k + 1}ページ目 ${x.t}"${k === i ? ' aria-current="page"' : ''}></button>`).join('')}</span>${last ? (g ? '<button class="btn primary" id="hnext" data-act="close">ゲームへ戻る</button>' : '<button class="btn primary" id="hnext" data-act="howStart">はじめる</button>') : `<button class="btn primary" id="hnext" data-act="howto" data-i="${i + 1}">つぎへ</button>`}</div></div></div>`;
}

function shopHTML() {
  const maxed = me.rank >= E.rankMax(me);
  const shop = me.shop.map((u, i) => tokHTML(u, { zone: 'shop', cls: E.buyFull(me) ? 'cant' : '', tri: triKey(u) === 'now' ? 'now' : '', price: E.buyCost(me, u), i: i, sel: sel === u.uid, enter: !seen[u.uid] })).join('')
    + (me.spell ? tokHTML({ uid: 'shopspell', sp: me.spell }, { zone: 'spell', i: 0, sel: sel === 'shopspell', price: S[me.spell].cost, enter: !seen['sp' + g.turn + me.spell] }) : '');
  const items = me.shop.length + (me.spell ? 1 : 0), port = app.classList.contains('port');
  const s = selItem(), castTarget = (s && (s.zone === 'hand' || (s.zone === 'spell' && handFull() && me.gold >= S[me.spell].cost)) && s.item.sp && S[s.item.sp].target) || mode === 'skill';
  const castOk = u => mode === 'skill' || !(s && s.item && s.item.sp && S[s.item.sp].ok) || S[s.item.sp].ok(u);
  const joinT = s && mode === 'burn' ? burnsOf(s.item) : s && (s.zone === 'hand' || mode === 'join') ? joinsOf(s.item) : [];
  const swapT = mode === 'swap' && s && s.zone === 'hand' ? swapsOf(s) : null;
  const board = me.board.length ? me.board.map((u, i) => tokHTML(u, { zone: 'board', doom: !i && banned('first'), tri: triKey(u), i: i, at: cellOf(i, me.board.length, false, !!E.starPlan(g, me)), sel: sel === u.uid, cls: swapT ? (swapT.includes(u.uid) ? 'target-ok' : 'cant') : (castTarget && castOk(u)) || joinT.includes(u.uid) ? 'target-ok' : castTarget ? 'cant' : '', enter: !seen[u.uid] })).join('')
    : `<span class="empty">${guideOn ? 'ここが舞台です。' : ['ここが自分の舞台です。', '上の団員の札を', 'ここに引っ張ると、', payTip(), '雇うことができます。'].map(x => `<span class="nw">${x}</span>`).join('<wbr>')}</span>`;
  const html = `<div class="game phase-shop"><div class="tbl"></div><div class="plist">${rosterHTML()}</div>
    <section class="stall${me.frozen ? ' frozen' : ''}" id="stall"><div class="ctrl"><span class="rankbtn"><span class="rk">${me.rank}</span><button class="btn" data-act="up" data-tip="b:up" ${maxed || me.gold < me.upCost ? 'disabled' : ''}>${maxed ? (me.rank < E.MAX_RANK ? 'これより上は禁止' : 'ランク最大') : `ランクを上げる <b>${me.upCost}</b>`}</button></span><span class="sp"><em>出店</em>第${g.turn}夜</span>
      <button class="btn${banned('reroll') ? ' lim' : ''}" data-act="reroll" data-tip="b:reroll" ${E.rollFull(me) || (me.freeRerolls <= 0 && me.gold < E.COST_REROLL) ? 'disabled' : ''}>入れ替え <b>${me.freeRerolls > 0 ? 0 : E.COST_REROLL}</b>${banned('reroll') ? `<u>あと${E.rollLeft(me)}回</u>` : ''}</button><button class="btn${me.frozen ? ' on' : ''}" data-act="freeze" data-tip="b:freeze" aria-pressed="${me.frozen}">${me.frozen ? '取り置き中' : '取り置き'}</button></div>
      <div class="row" id="shopRow" style="--n:${Math.max(port ? 4 : 6, items)}">${shop || `<span class="empty">売り切れです。</span>`}</div><i class="zlb">出店</i>${port ? '' : chipsHTML(Math.max(6, items))}<div class="sellzone" id="sellzone">ここに置くと売れます</div></section>
    <section class="stage" id="stage"><i class="zlb">舞台</i><div class="row${me.board.length > 3 ? ' lanes' + (me.board.length < 5 ? ' one' : '') : ''}" id="boardRow" style="--n:7">${board}</div></section>
    ${port ? headHTML() + barHTML() + noteHTML() : `<div class="mid">${toast && !guideHit(guideStep()) ? `<span class="toast" role="status">${esc(toast)}</span>` : ''}${actionBar()}</div>`}
    <div class="gobox"><button class="gong${me.gold < 1 ? ' ready' : ''}" data-act="go" data-tip="b:go" aria-label="戦闘開始">戦闘<br>開始</button>${netOn ? '' : wayHTML()}</div>${starBtn()}
    ${port ? '' : `<div class="util u5"><button class="btn small" data-act="home">ホーム</button><button class="btn small" data-act="howto">あそびかた</button><button class="btn small" data-act="rules">ルール</button><button class="btn small" data-act="book">図鑑</button>${sndBtn()}</div>${banChips()}${guideHTML()}`}
    ${deckHTML(true)}</div>${discoverHTML()}${waitHTML()}${netWaitHTML()}${modalHTML()}`;
  me.shop.concat(me.board, me.hand).forEach(u => { seen[u.uid] = 1; });
  if (me.spell) seen['sp' + g.turn + me.spell] = 1;
  return html;
}

/* 「極」を出したときは、先に名乗りなどの結果を見せてから、ごほうびを開く。画面を押すと、すぐ開く */
let discHold = null, discSay = '';
function discOpen() { if (!discHold) return; clearTimeout(discHold); discHold = null; if (view === 'shop') render(); }
/* 関所: 今使うと、出店に並ぶのはどのランクになるか */
function gateNote(id) {
  const t = S[id].gate; if (!t || !me || view !== 'shop') return ''; if (E.gateDone(me, id)) return '<i class="ng">この関所はもう使っています。</i>';
  const open = [1, 2, 3, 4, 5, 6].filter(x => x <= me.rank && !E.gated(me, x) && !t.includes(x));
  return `<i>${open.length ? `今使うと出店に並ぶのはランク${open.join('・')}の団員だけになります。` : `出店に並ぶ団員がいなくなるため、出店のランクが${Math.max(...t, ...[1, 2, 3].filter(x => E.gated(me, x))) + 1}になるまでは今のまま並びます。`}</i>`;
}
function discoverHTML() {
  if (!me.discover || discHold) return '';
  if (me.peddler) return `<div class="veil"><div class="dialog itemdlg peddlg" role="dialog" aria-label="行商人"><div class="phd" ${bgImg('peddler')}><h2>行商人が来ました</h2><p>1つ選ぶと無料でもらえます。</p></div>
    <div class="items">${me.discover.map((id, i) => { const no = E.gateHeld(me, id); return `<button class="itempick${no ? ' no' : ''}" data-act="pick" data-i="${i}" ${no ? 'disabled' : ''}><span class="ic" ${img('s', id)}></span><span class="tx"><b>${esc(S[id].name)}</b><span>${esc(say(E.itemText(id, me)))}</span>${no ? `<i class="ng">${E.gateDone(me, id) ? 'もう使っています' : 'もう持っています'}</i>` : gateNote(id)}</span></button>`; }).join('')}</div></div></div>`;
  if (S[me.discover[0]]) return `<div class="veil"><div class="dialog itemdlg" role="dialog" aria-label="変化の七宝"><h2>変化の七宝</h2>
    <p>1つ選ぶとそのアイテムに変わって控えに入ります。${me.discoverQ && me.discoverQ.length ? `このあともう${me.discoverQ.length}回選ぶことができます。` : ''}</p>
    <div class="items">${me.discover.map((id, i) => `<button class="itempick" data-act="pick" data-i="${i}"><span class="ic" ${img('s', id)}></span><span class="tx"><b>${esc(S[id].name)}</b><span>${esc(say(E.itemText(id, me)))}</span>${Object.keys(E.KEYWORDS).filter(k => S[id].text.includes(`「${E.KEYWORDS[k].name}」`)).map(k => `<i>${esc(E.KEYWORDS[k].name)}：${esc(E.KEYWORDS[k].desc)}</i>`).join('')}</span></button>`).join('')}</div></div></div>`;
  return `<div class="veil"><div class="dialog" role="dialog" aria-label="ごほうび"><h2>「極」のごほうび</h2>
    <p>ランク${Math.min(E.rankMax(me), me.rank + 1)}の団員を1人無料で仲間にすることができます。</p>${discSay ? `<p class="dsay">${esc(discSay)}</p>` : ''}
    <div class="row">${me.discover.map((id, i) => `<div class="pickslot">${tokHTML(proto(id), { tip: 'd:' + id, tri: triOf(id, 1).own === 2 ? 'now' : '' })}<button class="btn primary" data-act="pick" data-i="${i}">仲間にする</button></div>`).join('')}</div></div></div>`;
}

function modalHTML() {
  if (!modal) return '';
  if (modal === 'book') {
    let h = '';
    for (let t = 1; t <= E.MAX_RANK; t++) {
      const ids = Object.keys(D).filter(id => D[id].tier === t && !D[id].token);
      h += `<div class="book-tier">ランク${t}（${ids.length}種）</div><div class="row">${ids.map(id => tokHTML(proto(id), { tip: 'd:' + id })).join('')}</div>`;
    }
    h += `<div class="book-tier">アイテム（${Object.keys(S).length}種）</div><div class="row">${Object.keys(S).map(id => tokHTML({ uid: 'xs-' + id, sp: id }, { tip: 's:' + id, cost: S[id].gate ? null : S[id].cost })).join('')}</div>`;
    h = `<div class="book-tier">種族の力</div><p class="bookp">${bondRule().split('。').filter(Boolean).map((x, i) => `${i === 2 ? '<br>' : ''}${x.split('、').map((y, j, a) => `<span class="nw">${y}${j < a.length - 1 ? '、' : '。'}</span>`).join('<wbr>')}`).join('<wbr>')}</p><div class="traits">${[...Object.keys(E.TRAITS), 'none'].map(c => `<p><b style="color:${E.CLANS[c].col}">${kinMon(c)}${E.CLANS[c].name}</b>${kinText(c)}</p>`).join('')}</div>` + h
      + `<div class="book-tier">禁止カード（${Object.keys(E.BANS).length}種）</div><div class="bcards all">${Object.keys(E.BANS).map((k, i) => banCard(k, i)).join('')}</div>`;
    return `<div class="veil" data-act="close"><div class="dialog wide book" role="dialog" aria-label="団員図鑑"><div class="dhead"><h2>団員図鑑</h2><button class="btn" data-act="close">閉じる</button></div>
      <div class="scroll">${h}</div></div></div>`;
  }
  if (modal.kiku) return `<div class="veil" data-act="close"><div class="dialog homedlg kikudlg" role="alertdialog" aria-label="あそびかたを見る確認"><h2>あそびかたを見ますか？</h2>
      <div class="homebtns"><span class="osusu"><button class="btn primary" data-act="kikuHow" id="kikuHow">あそびかたを見る</button><b>オススメ！</b></span><button class="btn" data-act="lvNext" data-y="1">見ないで進む</button></div></div></div>`;
  if (modal.how != null) return howtoHTML();
  if (modal.netHelp) {
    const c = RULES.find(x => x.net); return `<div class="veil" data-act="close"><div class="dialog wide rules nhelp" role="dialog" aria-label="友達とあそぶ 詳しい説明"><div class="dhead"><h2>友達とあそぶ</h2><button class="btn" data-act="close">閉じる</button></div><div class="rpage" tabindex="0">${c.h(true)}</div></div></div>`;
  }
  if (modal.rules != null) {
    const c = RULES[modal.rules], last = modal.rules === RULES.length - 1;
    return `<div class="veil${modal.still ? ' still' : ''}" data-act="close"><div class="dialog wide rules" role="dialog" aria-label="詳しいルール"><div class="dhead"><h2>詳しいルール</h2><button class="btn" data-act="close">閉じる</button></div>
      <div class="rbody${modal.back ? ' hopped' : ''}"><div class="rnav" role="tablist" aria-label="ルールの項目">${RULES.map((x, i) => `<button role="tab" id="rtab${i}" aria-selected="${i === modal.rules}" aria-controls="rpage" data-act="rules" data-i="${i}">${x.t}</button>`).join('')}</div>
      <div class="rpage" id="rpage" role="tabpanel" aria-labelledby="rtab${modal.rules}" tabindex="0"><h2>${c.t}</h2>${c.h()}<div class="rnext">${last ? '' : `<button class="btn" data-act="rules" data-nx="1" data-i="${modal.rules + 1}">次は「${RULES[modal.rules + 1].t}」</button>`}</div></div>${modal.back ? `<div class="rback"><button type="button" data-act="rules" data-ret="1">「${RULES[modal.back.i].t}」に戻る</button></div>` : ''}</div></div></div>`;
  }
  if (modal.code) return codeHTML();
  if (modal.land && g) return landDlg();
  if (modal.bans && g) return `<div class="veil" data-act="close"><div class="dialog wide bansdlg" role="dialog" aria-label="禁止カード"><div class="dhead"><h2>禁止カード ${banIds().length}枚</h2><button class="btn" data-act="close">閉じる</button></div><div class="bcards n${banIds().length}">${banIds().map((k, i) => banCard(k, i)).join('')}</div></div></div>`;
  if (modal.menu && g) return `<div class="veil" data-act="close"><div class="dialog menudlg" role="dialog" aria-label="メニュー"><h2>メニュー</h2><div class="menubtns"><button class="btn" data-act="home">ホーム</button><button class="btn" data-act="howto">あそびかた</button><button class="btn" data-act="rules">ルール</button><button class="btn" data-act="book">図鑑</button>${g.tale ? '<button class="btn" data-act="land">章の決まり</button>' : ''}${me.ban && banIds().length ? '<button class="btn" data-act="bans">禁止カード</button>' : ''}<div class="twin"><button class="btn" data-act="mute" aria-pressed="${!Sfx.muted}">音 ${Sfx.muted ? 'なし' : 'あり'}</button><button class="btn" data-act="tune" aria-pressed="${Sfx.tuneOn}"${Sfx.muted ? ' disabled' : ''}>曲 ${Sfx.tuneOn ? 'あり' : 'なし'}</button></div><button class="btn primary" data-act="close">ゲームへ戻る</button></div><p class="snote"><span>効果音：ポケットサウンド<br>https://pocket-se.info/</span><span>声：ユーフルカ<br>https://youfulca.com/</span></p></div></div>`;
  if (modal.bye && g) return `<div class="veil"><div class="dialog homedlg" role="alertdialog" aria-label="部屋を作った人が抜けました"><h2>部屋を作った人が抜けました</h2>
      <p>友達との対戦はここまでです。<br>${me.alive ? '残りの席にコンピューターが入り、続きを遊ぶことができます。' : '残りの対戦はコンピューターが決着をつけます。'}</p>
      <div class="homebtns"><button class="btn primary" data-act="netSolo">${me.alive ? 'コンピューター相手に続ける' : '結果を見る'}</button><button class="btn" data-act="netQuit">タイトルへ</button></div></div></div>`;
  if (modal.wipe) return stAskHTML();
  if (modal.burn) { const h = burnAskHTML(); if (!h) modal = null; return h; }
  if (modal.out) return `<div class="veil" data-act="close"><div class="dialog homedlg" role="alertdialog" aria-label="部屋を出る確認"><h2>部屋を閉じますか？</h2><p>あなたが作った部屋なので、入っている友達も部屋から出ることになります。</p>
      <div class="homebtns"><button class="btn" data-act="close" id="homeNo">部屋にいる</button><button class="btn" data-act="netQuit">閉じてタイトルへ</button></div></div></div>`;
  if (modal.home && g && netOn && N.C && !N.C.solo) return `<div class="veil" data-act="close"><div class="dialog homedlg" role="alertdialog" aria-label="対戦から抜ける確認"><h2>対戦から抜けますか？</h2>
      <p>${N.C.host ? 'あなたが作った部屋なので、友達との対戦もここで終わります。<br>友達はコンピューターを相手に続きを遊ぶことができます。' : me.alive ? 'あなたの席はコンピューターが引き継ぎます。' : '残りの人の対戦はそのまま続きます。'}</p>
      <div class="homebtns"><button class="btn" data-act="close" id="homeNo">対戦を続ける</button><button class="btn" data-act="homeYes">抜けてタイトルへ</button></div></div></div>`;
  if (modal.home && g) return `<div class="veil" data-act="close"><div class="dialog homedlg" role="alertdialog" aria-label="${g.tale ? '地図' : 'タイトル'}へ戻る確認"><h2>${g.tale ? '地図' : 'タイトル'}へ戻りますか？</h2>
      <p>${g.tale ? `この章のゲーム（第${g.turn}夜まで）は消えます。<br>クリアした章の記録は残ります。` : `これまでのゲーム（第${g.turn}夜まで）は消えます。<br>あとから続きを遊ぶことはできません。`}</p>
      <div class="homebtns"><button class="btn" data-act="close" id="homeNo">ゲームを続ける</button><button class="btn" data-act="homeYes">消して${g.tale ? '地図' : 'タイトル'}へ戻る</button></div></div></div>`;
  if (modal.peek != null && g) {
    const p = g.players[modal.peek], c = E.capOf(p.cap);
    const b = p.shown && p.shown.length ? p.shown.map(u => tokHTML(u, { tip: 'd:' + u.id })).join('') : `<span class="empty">この団長の旅団はまだ見ていません。</span>`;
    return `<div class="veil" data-act="close"><div class="dialog wide peekdlg" role="dialog" aria-label="団長の情報"><div class="dhead"><h2>${esc(p.name)}${netOn && p.idx < g.seats ? `<small>${esc(E.capOf(p.cap).name)}</small>` : ''}</h2><button class="btn" data-act="close">閉じる</button></div>
      <p>${esc(capSay(c, p.maxHp))}</p><p>${rankText(p.idx)}${p.shownTurn ? `・第${p.shownTurn}夜の戦闘前の旅団` : ''}</p><div class="row">${b}</div></div></div>`;
  }
  return '';
}

function combatHTML() {
  const h = report.human, foeHp = h.opp >= 0 && !h.ghost && rosterData ? rosterData[h.opp].hp : null;
  const most = (man ? E.preview(g, man.picks.concat('auto')) : h).events.reduce((m, e) => e.boards ? Math.max(m, e.boards[0].length, e.boards[1].length) : m, 0);   // この戦いでいちばん多く並ぶ人数。途中で札の大きさを変えない
  return `<div class="game phase-combat ${most > 4 ? 'two' : most > 3 ? 'one' : 'one big'}"><div class="tbl"></div><div class="plist" id="plist">${rosterHTML(rosterData)}</div>${isPort() ? '' : `<div class="util">${sndBtn()}</div>`}
    <section class="stall" id="stall"><div class="foe">${h.oppCap ? por(h.oppCap, 'foePic', true) : ''}${foeHp != null ? `<span class="hpb" id="foeHp">${foeHp}</span>` : ''}<span class="who">${esc(h.oppName)}</span></div><div class="row" id="rowB" style="--n:7"></div></section>
    <section class="stage" id="stage"><div class="row" id="rowA" style="--n:7"></div></section>
    <div class="mid" id="mid"><span class="msg" id="msg"></span>${isPort() ? '' : `<span id="ctl">${ctlHTML()}</span>`}</div>${isPort() ? noteHTML() : ''}
    ${deckHTML(false)}</div>${modalHTML()}`;
}

function overHTML() {
  if (g.tale) return taleOver();
  const ps = g.players.slice().sort((a, b) => a.place - b.place), place = me.place;
  const head = place === 1 ? '優勝！' : `${place}位でした`;
  const sub = place === 1 ? 'すべての相手を倒しました。おめでとうございます！' : place <= 4 ? '上位入賞です。次は優勝を狙いましょう。' : 'もう一度挑戦しましょう。';
  return `<div class="over"><h1>${head}</h1><p>${sub}（${g.turn}夜で決着）</p>${g.level ? `<p class="olv"><b class="lv-${g.level}">${E.LEVELS[g.level].name}</b>${me.ban && banIds().length ? '禁止: ' + banIds().map(k => esc(E.BANS[k].name)).join('・') : ''}</p>` : ''}
    <ol class="ranklist">${ps.map((p, i) => `<li class="${p.idx === ME ? 'me' : ''}" style="animation-delay:${i * 70}ms"><span class="n">${p.place}位</span>${por(p.cap)}<span class="rn${nmL(p.idx)}">${nmOf(p.idx)}</span></li>`).join('')}</ol>${lvUpHTML()}<button class="gong ready" data-act="again">${netOn && !(N.C && N.C.solo) ? '部屋に<br>もどる' : netOn ? 'タイトルへ' : 'もう一度'}</button></div>`;
}

let dropRect = null;   // 引っぱって離した札の位置。ここから置き場所まで動かす
const sndBtn = () => `<button class="btn small sndbtn" data-act="sound">${(Sfx.muted ? ['音', 'なし'] : Sfx.tuneOn ? ['音と', '曲'] : ['音', 'だけ']).map(x => `<span>${x}</span>`).join('')}</button>`;
const tuneNow = () => Sfx.tune(!g || !me ? '' : view === 'shop' ? 'shop' : view === 'combat' && !combatDone ? 'fight' : '');
let fxView = '';
const dlgNow = () => { const d = app.querySelector('.itemdlg, .menudlg, .burndlg'); return d ? d.getAttribute('aria-label') + (me && me.discover ? me.discover.join() : '') : ''; };   // 開いたまま中身だけ変わる窓
function render() {
  tuneNow(); if (fxView !== view) { fxView = view; FX.fresh(); }
  if (fireT.length && view !== 'over' && view !== 'scene') firesOff();
  if (netOn && N.C) N.save();
  if (ending) return;   // ターン終了時の力を見せている間も描き直さない
  if (drag && drag.on) return;   // 引っぱっている間は描き直さない。離したときに必ず描き直す
  pullOff();
  hideTip(); if (ln && view === 'shop' && !(lnS() || {}).toast) toast = nightSay = '';   // 練習では、文の枠と重なるお知らせを出さない
  if (sel && !selItem()) sel = null;
  document.body.classList.remove('drag-back', 'drag-board', 'drag-place', 'drag-target', 'drag-sell', 'drag-still');
  const old = new Map(); if (view === 'shop') app.querySelectorAll('.phase-shop .row .tok').forEach(el => old.set(el.dataset.uid, el.getBoundingClientRect()));
  if (dropRect) old.set(dropRect.uid, dropRect.r);
  const tbg = view === 'scene' ? sceneBg() : view === 'story' ? (taleDone() >= TALES.length ? 't8' : 't0') : view === 'prep' ? 't' + (talePick.ch + 1) : view === 'over' && g.tale ? 't' + (g.tale.ch + 1) : '';
  const bg = document.getElementById('bg'); bg.dataset.p = tbg; bg.className = tbg ? (view === 'scene' ? 'full' : 'far') : view === 'title' ? 'full' : ['level', 'bans', 'select', 'over', 'net', 'watch', 'stats'].includes(view) ? 'hall' : '';
  bg.style.backgroundImage = `url(img/${tbg || view === 'title' ? tbg || (isPort() ? 'title_p' : 'title') : ['level', 'bans', 'select', 'over', 'net', 'watch', 'stats'].includes(view) ? 'hall' : 'board'}.webp?v=${V})`;
  app.classList.remove('still'); const dl0 = dlgNow(), dy0 = dl0 ? (app.querySelector('.itemdlg .items') || {}).scrollTop || 0 : 0;
  if (view === 'title') app.innerHTML = titleHTML();
  else if (view === 'net') { const f = document.activeElement, k = f && f.id, v = f && f.value, wl = app.querySelector('.nwho'), y = wl ? wl.scrollTop : 0; app.innerHTML = netHTML(); if (k === 'netName' || k === 'netCode') { const n = document.getElementById(k); if (n && document.activeElement !== n) { n.value = v; n.focus({ preventScroll: true }); } } if (y) { const w = app.querySelector('.nwho'); if (w) w.scrollTop = y; } }
  else if (view === 'watch') app.innerHTML = watchHTML();
  else if (view === 'story') { app.innerHTML = storyHTML(); const n = app.querySelector('.chap.now'); if (n && isPort()) n.scrollIntoView({ block: 'nearest' }); }
  else if (view === 'scene') { app.innerHTML = sceneHTML(); sayFit(); }
  else if (view === 'prep') app.innerHTML = prepHTML();
  else if (view === 'level') app.innerHTML = levelHTML();
  else if (view === 'stats') { const b = document.getElementById('stb'), y = b ? b.scrollTop : 0; app.innerHTML = statsHTML(); const n = document.getElementById('stb'); if (y && n) n.scrollTop = y; }
  else if (view === 'bans') app.innerHTML = bansHTML();
  else if (view === 'select') app.innerHTML = selectHTML();
  else if (view === 'shop') { app.innerHTML = shopHTML(); barFit(); }
  else if (view === 'combat') { app.innerHTML = combatHTML(); if (lastBoards) syncRows(lastBoards, true); if (combatDone) finishCombatUI(false); else if (man && man.ask) showAsk(); }
  else app.innerHTML = overHTML();
  if (dl0 && dlgNow() === dl0) { app.querySelectorAll('.veil').forEach(e => e.classList.add('still')); if (dy0) { const w = app.querySelector('.itemdlg .items'); if (w) w.scrollTop = dy0; } }
  itemMore();   // 前と同じ窓なら、出直さない
  if (view === 'shop') app.querySelectorAll('.phase-shop .row .tok').forEach(el => {
    const b = old.get(el.dataset.uid); if (!b || !b.width) return;
    el.classList.remove('enter'); const a = el.getBoundingClientRect(), dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, k = b.width / a.width;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    const t = getComputedStyle(el).transform, base = t === 'none' ? '' : ' ' + t; if (!el.closest('.pkd')) el.style.zIndex = 8;
    el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})${base}` }, { transform: `translate(0,0)${base}` }], { duration: 230, easing: 'cubic-bezier(.3,.9,.3,1)' }).onfinish = () => { el.style.zIndex = ''; if (dropRect === null && el.dataset.uid === lastDrop && el.closest('#boardRow')) { const c = center(el); FX.land(c.x, c.y, c.r.width); lastDrop = null; } };
  });
  if (dropRect) { lastDrop = dropRect.uid; dropRect = null; }
  const pz = view === 'shop' && app.querySelector('.purse');
  if (pz) {
    if (lastGold !== null && lastGold !== me.gold) { const n = me.gold - lastGold; pz.classList.add(n > 0 ? 'gain' : 'spend'); pop(pz.querySelector('.c'), (n > 0 ? '+' : '-') + Math.abs(n), n > 0 ? 'coin' : 'coin out', pz.offsetHeight * .12); }
    else if (toast === 'コインが足りません') pz.classList.add('lack');
    lastGold = me.gold;
  }
  if (view === 'shop') {   // 新しくそろう札が出たら、配り終わったところで1度だけきらめかせる
    const now = me.shop.filter(u => triKey(u) === 'now' && !triSeen[u.uid]); now.forEach(u => { triSeen[u.uid] = 1; });
    if (now.length) setTimeout(() => { let n = 0; now.forEach(u => { const el = view === 'shop' && app.querySelector(`#shopRow .tok[data-uid="${u.uid}"]`); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width * .8); n++; } }); if (n) Sfx.play('buff'); }, 520);
  }
  moreMark(); fitMid(); fitMc();
  if (view === 'shop' && sel && !isPort()) { const el = app.querySelector(`.tok[data-uid="${sel}"]`); if (el && mode !== 'burn' && mode !== 'join' && (byTouch() || el.matches(':hover') || (selItem() && !selItem().item.sp && D[selItem().item.id].text && D[selItem().item.id].text(1, selItem().item).includes(IMP)))) showTip(el); }
  if (ln) lnAfter();   // 練習: できたかを見て、文と光を合わせる
}
let lastDrop = null, triSeen = {};
function quake(big) { const c = big ? 'quake2' : 'quake'; app.classList.remove('quake', 'quake2'); void app.offsetWidth; app.classList.add(c); }
const bannerEl = document.getElementById('banner'); let bannerAt = -9999;
function banner(t, cls) { bannerAt = performance.now(); bannerEl.className = ''; void bannerEl.offsetWidth; bannerEl.textContent = t; bannerEl.className = 'go ' + (cls || ''); }

/* ---------- 戦闘の再生 ---------- */
const wait = ms => (skip ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, ms / speed); wake = () => { clearTimeout(t); r(); }; }));
const cel = uid => app.querySelector(`.phase-combat .row .tok[data-uid="${uid}"]`);
const fieldEl = () => app.querySelector('.phase-combat');
const inAsk = () => !!(man && man.ask) && view === 'combat' && !modal;   // 攻撃する相手を選ぶところか
function mkTok(u) { const t = document.createElement('template'); t.innerHTML = tokHTML(u, {}).trim(); return t.content.firstChild; }
function kazu(n) { if (n < 1e5) return String(n); const [d, k] = n < 1e8 ? [1e4, '万'] : n < 1e12 ? [1e8, '億'] : n < 1e16 ? [1e12, '兆'] : n < 1e20 ? [1e16, '京'] : n < 1e24 ? [1e20, '垓'] : [1e24, '秭'], v = n / d; return (v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v)) + k; }
function numLen(n) { const s = kazu(Math.max(0, n)); return s.replace('.', '').length + (n >= 1e5 ? 1 : 0); }
function numCls(n) { const l = numLen(n); return l > 1 ? ' d' + Math.min(6, l) : ''; }   // 桁が増えたら字を縮めて札の中に収める
function setNum(el, n) { el.textContent = kazu(n); const l = numLen(n); for (let i = 3; i < 7; i++) el.classList.toggle('d' + i, Math.min(6, l) === i); }
function updateTok(el, u) {
  cmap[u.uid] = u;
  cmax[u.uid] = Math.max(cmax[u.uid] || 0, u.hp);
  const a = el.querySelector('.t-atk'), h = el.querySelector('.t-hp'), d = D[u.id], gm = u.golden ? 2 : 1;
  setNum(a, u.atk); a.classList.toggle('up', u.atk > d.atk * gm);
  setNum(h, Math.max(0, u.hp)); h.classList.toggle('hurt', u.hp < cmax[u.uid]); h.classList.toggle('up', u.hp >= cmax[u.uid] && u.hp > d.hp * gm);
  el.classList.toggle('has-ward', !!u.ward); el.classList.toggle('has-guard', !!u.guard); el.classList.toggle('has-guard2', !!u.guard2); el.classList.toggle('has-ward2', !!u.ward2);
  el.querySelector('.t-kws').innerHTML = kwHTML(u);
  if (noteKey === 'u:' + u.uid) refreshNote();
}
function center(el) { const r = UG.home(el) || el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r }; }
let modoru = null;   // いま攻撃している札と、自分の場所に戻り終わる時刻
function tsureru(s, el) {
  const rest = modoru && modoru.el === el ? modoru.end - performance.now() : 0, m = rest > 0 && /^matrix(3d)?\(([^)]+)\)/.exec(getComputedStyle(el).transform); if (!m) return;
  const v = m[2].split(',').map(Number), x = v[m[1] ? 12 : 4], y = v[m[1] ? 13 : 5], t = Math.min(rest, modoru.t);
  s.animate([{ marginLeft: '0px', marginTop: '0px' }, { marginLeft: -x + 'px', marginTop: -y + 'px' }], { duration: t, delay: rest - t, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'both' });
}
function pop(el, text, cls, dy) {
  if (!el) return;
  const c = center(el), s = document.createElement('span');
  s.className = 'pop' + (cls ? ' ' + cls : ''); s.textContent = text;
  s.style.left = c.x + 'px'; s.style.top = (c.y + (dy || 0)) + 'px';
  if (el.dataset && el.dataset.uid) s.dataset.u = el.dataset.uid;
  fxLayer.appendChild(s); if (/^half/.test(cls || '')) { const w = s.offsetWidth * .675 + 4; s.style.left = Math.max(w, Math.min(innerWidth - w, c.x)) + 'px'; } tsureru(s, el); setTimeout(() => s.remove(), /kpt/.test(cls) ? 3200 : /sum/.test(cls) ? 1300 : 900);
  return s;
}
const buffPops = {};
function popBuff(el, uid, x, dy, cls) {
  const o = buffPops[uid];
  if (o && o.s && o.s.isConnected) o.s.remove();   // 前の数字が残っていたら消す。足した数は出さない
  const small = el && el.dataset && el.dataset.zone === 'hand', parts = cls === 'keep sum' ? ['合計'] : cls === 'keep sum kpt' ? ['戦闘で'] : []; if (x.a) parts.push((small ? '攻+' : '攻撃+') + kazu(x.a)); if (x.h) parts.push((small ? '体+' : '体力+') + kazu(x.h)); x.kw.forEach(k => parts.push(k));
  if (cls === 'keep' && view === 'combat') parts.push('ずっと');
  pop(el, parts.join('\n'), 'buff' + (cls ? ' ' + cls : '') + (el && el.dataset && el.dataset.zone === 'hand' ? ' hnd' : ''), (dy || 0) - (el && cls === 'keep' && view === 'combat' ? Math.max(0, parts.join('\n').split('\n').length - 2) * el.getBoundingClientRect().width * .124 : 0)); const s = fxLayer.lastElementChild; if (el && s) { const w = s.offsetWidth, m = el.getBoundingClientRect().width * .94; if (w > m && m > 20) s.style.fontSize = parseFloat(getComputedStyle(s).fontSize) * Math.max(.6, m / w) * TZ + 'px'; }
  buffPops[uid] = { s: s, x: x };
}
function deathFx(el) {
  const r = el.getBoundingClientRect(), c = el.cloneNode(true); c.classList.remove('enter', 'hitshake', 'has-ward');
  c.style.cssText += `;position:absolute;margin:0;left:${r.left}px;top:${r.top}px;--u:${r.width}px`; fxLayer.appendChild(c); FX.death(r.left + r.width / 2, r.top + r.height / 2, r.width);
  const an = c.animate([{ transform: 'none', opacity: 1, filter: 'brightness(1.3) saturate(.8)' }, { transform: 'scale(1.05) rotate(3deg)', opacity: .9, filter: 'brightness(.5) sepia(1) saturate(3)', offset: .35 }, { transform: 'translateY(24px) scale(.82) rotate(9deg)', opacity: 0, filter: 'brightness(.1)' }], { duration: 620 / speed, easing: 'ease-in', fill: 'forwards' });
  an.onfinish = () => c.remove(); setTimeout(() => c.remove(), 900);
}
function orb(fromEl, toEl) { if (fromEl && toEl) { const a = center(fromEl); FX.shot(a, center(toEl), a.r.width, .3 / speed); } }
function syncRows(boards, instant) {
  const rows = [document.getElementById('rowA'), document.getElementById('rowB')];
  if (!rows[0] || !rows[1]) return;
  if (UG.on() && !instant) UG.load(boards[0].concat(boards[1]).map(u => u.id));   // 途中で出てきた団員（人魂など）の姿の絵
  const before = new Map();
  app.querySelectorAll('#rowA .tok, #rowB .tok').forEach(el => before.set(el.dataset.uid, el.getBoundingClientRect()));
  let died = false, born = false;
  boards.forEach((units, si) => {
    const row = rows[si], keep = {};
    units.forEach(u => { keep[u.uid] = 1; });
    Array.from(row.children).forEach(el => { if (!keep[el.dataset.uid]) { if (!instant && !el.dataset.fell) { deathFx(el); died = sndAt(el); } el.remove(); } });
    units.forEach((u, i) => {
      let el = row.querySelector(`.tok[data-uid="${u.uid}"]`);
      if (!el) { el = mkTok(u); if (!instant) { el.classList.add('enter'); born = { x: undefined }; } }
      updateTok(el, u);
      if (row.children[i] !== el) row.insertBefore(el, row.children[i] || null);
      el.style.gridArea = cellOf(i, units.length, si === 1, true);
    });
  });
  if (died) Sfx.play('death', died); if (born) Sfx.play('summon', born);
  if (!instant) app.querySelectorAll('#rowA .tok, #rowB .tok').forEach(el => {
    const b = before.get(el.dataset.uid); if (!b) return;
    const a = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 220 / speed, easing: 'ease-out' });
  });
}
let kakeT = -1e9, kakeS = 0, naniT = -1e9, naniE = -1e9, naniN = 9;   // 掛け声を始めた時刻とその側。「な～に～」を始めた時刻、言い終わる時刻、そのあと何回当たったか
function nani(el, must) {   // el: ダメージを受けた団員か団長。0.16秒おいて、やられてから言ったように聞かせる
  const now = performance.now(), mine = !!el.closest('#rowA,#capMe'); naniN++; if (now < naniE || (!must && (naniN < 2 || now - naniT < 2700))) return;
  naniT = now; naniN = 0; naniE = now + (mine ? 1080 : 1150); Sfx.play('nani', { x: center(el).x, r: mine ? 1 : .93, d: .16 });
}
function kake(a, x, ms) {   // ms: 当たるまでのミリ秒
  const s = a.closest('#rowA') ? 1 : 2, now = performance.now(), t = now - kakeT; if (t < 380 || (s === kakeS && t < 620) || now + Math.max(0, ms - 145) < naniE - 60) return;
  kakeT = now; kakeS = s; Sfx.play('kake', { x: x, r: s === 1 ? 1 : .9, d: Math.max(0, ms / 1000 - .145) });
}
async function lunge(from, to, safe) {
  const a = cel(from), t = cel(to);
  if (!a || !t) { await wait(200); return; }
  const ca = center(a), ct = center(t), dx = ct.x - ca.x, dy = ct.y - ca.y, dur = 680, tilt = Math.max(-14, Math.min(14, dx / 40)), p = pullFrom && pullFrom.uid === from && performance.now() - pullFrom.t < 500 ? pullFrom : null; pullFrom = null;
  a.style.zIndex = 9; a.classList.add('fx'); if (safe) { a.classList.add('safe'); setTimeout(() => a.classList.remove('safe'), 1150 / speed); }
  const an = a.animate([
    { transform: p ? `translate(${p.x - ca.x}px,${p.y - ca.y}px) scale(${GROW})` : 'none', easing: 'ease-out' },
    { transform: p ? `translate(${dx * .36}px,${dy * .36}px) scale(1.22) rotate(${-tilt * .5}deg)` : `translate(${-dx * .07}px,${-dy * .16}px) scale(1.17) rotate(${-tilt * .5}deg)`, offset: .36, easing: 'cubic-bezier(.8,0,1,.6)' },
    { transform: `translate(${dx * .74}px,${dy * .74}px) scale(1.12) rotate(${tilt}deg)`, offset: .52 },
    { transform: `translate(${dx * .7}px,${dy * .7}px) scale(1.08) rotate(${tilt * .7}deg)`, offset: .62, easing: 'cubic-bezier(.3,0,.2,1)' },
    { transform: 'none' }], { duration: dur / speed });
  modoru = { el: a, end: performance.now() + dur / speed, t: dur * .38 / speed }; an.onfinish = () => { a.style.zIndex = ''; a.classList.remove('fx'); };
  kake(a, ca.x, dur * .52 / speed); await wait(dur * .3); Sfx.play('swing', { x: ca.x, r: Math.min(1.7, Math.sqrt(speed)) }); await wait(dur * .22);
}
function whoShow(L) {   // 自分の他の団員を強くした力だけ。返すのは、強くなった団員の数
  const S = {}, up = {};
  L.forEach(b => { if (!b.by || b.by.uid === b.uid || !(b.a || b.h || b.kw)) return; const s = S[b.by.side] = S[b.by.side] || {}, k = b.by.h === 'onDeath' ? '形見' : '力'; (s[k] = s[k] || []).includes(b.by.id) || s[k].push(b.by.id); up[b.uid] = 1; });
  Object.keys(S).forEach(si => {
    const row = document.getElementById(si === '0' ? 'rowA' : 'rowB'), T = row ? Array.from(row.querySelectorAll('.tok')) : []; if (!T.length) return;
    const R = T.map(x => x.getBoundingClientRect()), x0 = Math.min(...R.map(r => r.left)), x1 = Math.max(...R.map(r => r.right)), y = Math.min(...R.map(r => r.top)), s = document.createElement('span');
    s.className = 'pop who'; s.textContent = Object.keys(S[si]).map(k => S[si][k].slice(0, 2).map(i => `「${D[i].name}」`).join('') + (S[si][k].length > 2 ? 'ほか' : '') + 'の' + k).join('、');
    s.style.left = (x0 + x1) / 2 + 'px'; s.style.top = y + 'px'; fxLayer.appendChild(s); const w = s.offsetWidth / 2 + 4; s.style.left = Math.max(w, Math.min(innerWidth - w, (x0 + x1) / 2)) + 'px'; setTimeout(() => s.remove(), 1700);
  });
  return Object.keys(up).length;
}
async function showHit(e, cur) {
  const ranged = e.hits.filter(h => h.src && !blasting[h.src] && !(cur && (h.src === cur.from || h.src === cur.to)));
  if (ranged.length) { if (UG.on()) UG.shots(ranged); ranged.forEach(h => orb(cel(h.src), cel(h.uid))); Sfx.play('zap', sndAt(cel(ranged[0].uid))); await wait(300); }
  blasting = {}; const sum = {}, blocked = {}, bit = {}, half = {}, safe = {};
  e.hits.forEach(h => { if (h.safe) safe[h.uid] = 1; else if (h.ward) blocked[h.uid] = h.ward === 2 ? 2 : 1; else { sum[h.uid] = (sum[h.uid] || 0) + h.amt; if (h.bite) bit[h.uid] = Math.max(bit[h.uid] || 1, h.bite2 ? 2 : 1); if (h.half) half[h.uid] = 1; } });
  // 数字と揺れ
  let total = 0, worst = 0;
  Object.keys(sum).forEach(uid => { const el = cel(uid); if (!el) return; total += sum[uid]; if (UG.on()) { worst = Math.max(worst, sum[uid]); UG.hurt(uid, sum[uid], bit[uid], half[uid], cur, e); return; } const q = center(el), big = sum[uid] >= 8; FX.hit(q.x, q.y, q.r.width, big); worst = Math.max(worst, sum[uid]); pop(el, '-' + kazu(sum[uid])); if (bit[uid]) pop(el, bit[uid] > 1 ? E.TERMS.venom2.name : '腐食', 'venom', -Math.max(44, q.r.width * .42)); if (half[uid]) pop(el, bit[uid] ? '攻撃だけ半分' : 'かばうで半分', 'half', q.r.width * .4); el.classList.remove('hitshake'); void el.offsetWidth; el.classList.add('hitshake'); const ar = el.querySelector('.t-art'); if (ar) ar.animate([{ filter: 'brightness(1.35) saturate(.85)' }, { filter: 'none' }], { duration: 200 }); });
  const broke = {}; Object.keys(blocked).forEach(uid => { const el = cel(uid); if (el) { const q = center(el); if (UG.on()) UG.hushOn(uid); FX.ward(q.x, q.y, q.r.width * (UG.on() ? .8 : 1)); broke[uid] = pop(el, blocked[uid] === 2 ? '護符 あと1回' : '護符', 'block', -10); if (UG.on()) UG.fit(broke[uid], q.r.width * .98, q.r.width * .21); } });
  Object.keys(safe).forEach(uid => { const el = cel(uid); if (el) { const q = center(el); if (UG.on()) { UG.fit(pop(el, '無敵', 'safe q', -q.r.width * .1), q.r.width, q.r.width * .21); return; } FX.ward(q.x, q.y, q.r.width); pop(el, '無敵', 'safe', -10); } });
  if (total > 0 && !UG.on()) quake(worst >= 8);   // 当たるたびに画面をゆらさない
  { const w = Object.keys(blocked)[0], t = Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0]; if (w) Sfx.play('ward', sndAt(cel(w)));
    if (total > 0) { const down = e.boards.reduce((n, L) => n + L.filter(u => sum[u.uid] && u.hp <= 0).length, 0), big = down > 2 || (worst > hitTop && worst > 4); Sfx.play(big ? 'bighit' : 'hit', sndAt(cel(t))); hitTop = Math.max(hitTop, worst); if (Object.keys(bit).length) Sfx.play('venom', sndAt(cel(Object.keys(bit)[0]))); const hurt = cel(cur && sum[cur.to] ? cur.to : t); if (hurt) nani(hurt); } }   // 重い音は、この戦いでいちばん大きな一撃と、3人以上が倒れたとき
  const bsum = {};
  (e.buffs || []).forEach(b => { if (b.cover && UG.on()) return; const x = bsum[b.uid] || (bsum[b.uid] = { a: 0, h: 0, kw: [] }); if (b.keep) x.keep = 1; if (b.say) { x.kw.push(b.say); if (!b.full) x.keep = 1; } else if (b.kw) x.kw.push((E.KEYWORDS[b.kw] || E.TERMS[b.kw]).name); else { x.a += b.a; x.h += b.h; } });
  if (app.querySelector('.phase-combat.big') && Object.keys(bsum).some(uid => sum[uid])) await wait(520);
  const quiet = UG.on() ? UG.mass(bsum, sum) : {}, late = UG.on() && total > 0 && Object.keys(bsum).length ? UG.LATE : 0;
  Object.keys(bsum).forEach(uid => { const el = cel(uid), x = bsum[uid]; if (!el || quiet[uid]) return;
    const go = () => { if (!el.isConnected) return; if (UG.on()) UG.hushOn(uid); if (broke[uid]) broke[uid].remove(); const q = center(el); FX.buff(q.x, q.y, q.r.width); popBuff(el, uid, x, sum[uid] && !UG.on() ? 26 : 0, x.keep ? 'keep' : ''); };
    const dl = late ? (sum[uid] ? 480 : 340) : broke[uid] ? 340 : 0; if (dl) setTimeout(go, dl / speed); else go();   // 「護符」と重ねない
  });
  if (Object.keys(bsum).length && !total) Sfx.play('buff');
  const whoN = UG.on() ? UG.who(e.buffs || [], late) : whoShow(e.buffs || []);
  (e.buffs || []).forEach(b => { if (b.hand) handShow(b.hand); });   // 控えの数字も、ここで書きかえる
  // 数値の更新（倒れた団員はまだ消さない）
  e.boards.forEach(units => units.forEach(u => { const el = cel(u.uid); if (el) updateTok(el, u); }));
  await wait(UG.on() ? UG.rest(total || ranged.length, whoN) : (ranged.length || total ? 430 : 300) + (whoN > 1 ? 650 : whoN ? 200 : 0));
}
/* 焔族の全体攻撃: 相手の列を炎がなめる。腐食が付くと緑になる */
let blasting = {}, hitTop = 0;
async function blastFx(e) {
  const el = cel(e.uid); blasting[e.uid] = 1; if (!el) return;
  const row = document.getElementById(el.closest('#rowA') ? 'rowB' : 'rowA'), cv = e.cover && cel(e.cover), r = (cv || row).getBoundingClientRect(), s = document.createElement('div');   // 超かばう: 炎は、その1人だけに向かう
  el.classList.add('fx'); setTimeout(() => el.classList.remove('fx'), 600 / speed); s.className = 'blast' + (e.acid ? ' acid' : ''); s.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;animation-duration:${.62 / speed}s`; fxLayer.appendChild(s); setTimeout(() => s.remove(), 700 / speed);
  setMsg(cv ? `「${D[cmap[e.cover].id].name}」の「${E.TERMS.guard2.name}」` : e.acid ? '全体攻撃（腐食）' : '全体攻撃'); Sfx.play('blast', { x: r.left + r.width / 2 }); if (e.acid) Sfx.play('venom'); await wait(300);
}
/* 超薙ぎ払い: 相手の列ぜんぶを、刃の光がなめる。「超かばう」がいれば、その1人だけ */
function sweepFx(e) {
  const el = cel(e.from); if (!el) return; const cv = typeof e.wide === 'string' && cel(e.wide), r = (cv || document.getElementById(el.closest('#rowA') ? 'rowB' : 'rowA')).getBoundingClientRect(), s = document.createElement('div');
  s.className = 'blast edge'; s.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;animation-duration:${.5 / speed}s`; fxLayer.appendChild(s); setTimeout(() => s.remove(), 600 / speed);
  setMsg(cv ? `「${D[cmap[e.wide].id].name}」の「${E.TERMS.guard2.name}」` : `「${E.TERMS.cleave2.name}」の全体攻撃`);
}
function widen(evs) {   // 選び方で並ぶ人数が増えたときだけ、列の形を変える
  const gm = app.querySelector('.phase-combat'); if (!gm) return; const n = evs.reduce((m, e) => e.boards ? Math.max(m, e.boards[0].length, e.boards[1].length) : m, 0);
  if (n > 3) gm.classList.remove('big'); if (n > 4) { gm.classList.remove('one'); gm.classList.add('two'); }
}
/* マニュアルの戦闘で、押すまで待つ所。gate: 先へ進める関数 */
let gate = null, doneAt = 0;
const gateAt = t => new Promise(r => {
  const gm = fieldEl(), draw = () => { const c = document.getElementById('ctl'); if (c) c.innerHTML = ctlHTML(); refreshNote(); }; if (!gm) { r(); return; }
  gate = () => { gate = null; gm.classList.remove('ask'); setMsg(''); draw(); r(); };
  bannerEl.className = ''; gm.classList.add('ask'); setMsg(t, 'askm'); draw(); const b = app.querySelector('[data-act="gate"]'); if (b) b.focus({ preventScroll: true });
});
async function tell(e) {   // 相手の番: だれが、だれを攻撃するかを見せてから動く
  const a = cel(e.from), t = cel(e.to), u = cmap[e.from]; if (!a || !u) return;
  a.classList.add('foeturn'); if (t) t.classList.add('foeaim'); setMsg(`相手の番です。「${D[u.id].name}」が攻撃します`, 'tell'); Sfx.play('pick', sndAt(a)); if (ln) { ln.foe = true; lnDraw(); }
  await wait(ln ? 1500 : 1100); a.classList.remove('foeturn'); if (t) t.classList.remove('foeaim');
}
/* ---------- 静かな戦闘（2026-12-31 のご指示: 小さく・少なく・動きは小さく・技能の時だけ。見本に「この感じでよい」。2027-01-01「アニメーションも反映して」で本番に入れた） ----------
   ふつうの攻撃: 札が、相手の札のふちに当たる所まで動くだけ。相手の絵と数字は隠さない。
   技能の攻撃（連撃・薙ぎ払い・腐食が働いたとき）: 札は動かず、団員が1人だけ小さく出て、1つ技を出して、札に戻る。
   どちらも、始まる前に「攻撃する札＝金」「受ける札＝赤」のふちで、誰が誰をねらうかを見せる。数字は必ずその札の上に出し、次の攻撃が始まる前に消す。
   絵のない団員の技能・全体攻撃・開始の力・形見・復活も同じ決まり: 働いた札＝金、受ける札＝赤、中央の帯に「だれの・何か」を1行。
   画面のゆれ・寄り・火花・煙は使わない。音は今の戦闘のまま（showHit）。絵は img/ug_*.webp（元は e_moto/）、体の中心と当たる点は ug.json、ゲームに入れるのは ugoki_ui.py。
   絵が1枚だけの団員（ug.json に b がない）は、a の絵のまま前へ傾いて当たる。a の4〜6番目が、当たる点と傾き（度）
   window.UGOFF = 1 にすると、前の動きにもどる（見くらべる時に使う） */
const UG = (() => {
  const M = {"gouka":{"a":[0.47,0.5,1.0],"b":[0.43,0.52,1.1,0.84,0.81],"c":[0.48,0.48,1.04]},"kumanushi":{"a":[0.45,0.55,1.06],"b":[0.48,0.5,1.08,0.82,0.8],"c":[0.48,0.48,1.1]},"tsukimi":{"a":[0.55,0.58,0.98],"b":[0.42,0.48,1.1,0.83,0.84],"c":[0.52,0.5,0.94]},"karitori":{"a":[0.52,0.48,1.04],"b":[0.47,0.46,1.1,0.76,0.8],"c":[0.48,0.46,1.08]},"oago":{"a":[0.5,0.52,1.02],"b":[0.46,0.5,1.12,0.85,0.84],"c":[0.52,0.45,1.18]},"buriki":{"a":[0.58,0.52,0.96],"b":[0.44,0.46,1.06,0.92,0.46],"c":[0.47,0.47,1.02]},"hoshikuzu":{"a":[0.5,0.52,1.0,0.8,0.5,24]},"haikaburi":{"a":[0.45,0.5,1.0,0.93,0.56,12]},"nagare":{"a":[0.5,0.52,1.02,0.82,0.42,24]},"hitodama":{"a":[0.5,0.52,0.96,0.9,0.55,14]},"dokutoge":{"a":[0.5,0.5,0.92,0.88,0.5,24]},"kisho":{"a":[0.42,0.5,1.02,0.96,0.38,18]},"futago":{"a":[0.47,0.58,1.04,0.82,0.55,20]},"tamakui":{"a":[0.48,0.46,1.06,0.92,0.3,16]},"sumiuri":{"a":[0.5,0.5,0.96,0.82,0.48,22]},"entei":{"a":[0.47,0.52,1.0,0.94,0.52,10]},"hinoko":{"a":[0.48,0.46,1.04,0.82,0.42,18]},"kensei":{"a":[0.5,0.5,1.04,0.82,0.42,24]},"kaijin":{"a":[0.38,0.5,1.04,0.95,0.66,6]},"hidori":{"a":[0.42,0.5,1.06,0.87,0.55,10]},"soken":{"a":[0.5,0.55,1.04,0.8,0.42,24]}}, R = {"arc_homura":[0.4506,0.4811,0.4256,-1.4885,1.4833],"arc_kage":[0.4419,0.4839,0.4316,-1.422,1.5512],"arc_hoshi":[0.3272,0.4784,0.4303,-1.1177,1.2554],"arc_ushio":[0.4813,0.4781,0.4258,-1.4588,1.5557],"arc_kiko":[0.2443,0.4911,0.454,-0.9297,1.0599]}, ARC = { homura: 'arc_homura', kage: 'arc_kage', hoshi: 'arc_hoshi', ushio: 'arc_ushio', kiko: 'arc_kiko' }, SUPN = { twin: 'twin2', cleave: 'cleave2', venom: 'venom2' };   // M: 絵のある団員（体の中心・大きさ・当たる点） R: 技の弧
  const arcOf = id => ARC[D[id].clan] || 'arc_kiko', nm = id => `「${D[id].name}」`, kwSay = (u, k) => `「${(u[SUPN[k]] ? E.TERMS[SUPN[k]] : E.KEYWORDS[k]).name}」`;
  const SIZE = 1.2;   // 姿の大きさ（札の幅の何倍か）
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, IM = {}; let box = null, F = null, tk = -1;   // F: いま出ている1人
  const mix = (a, b, q) => a + (b - a) * q, cl = (v, a, b) => Math.max(a, Math.min(b, v)), out = q => 1 - Math.pow(1 - q, 3), io = q => q * q * (3 - 2 * q), back = q => 1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2);
  const gone = () => skip || tk !== playToken, on = () => !window.UGOFF;
  function rect(el) { let x = 0, y = 0, e = el; while (e && e !== app) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } const b = app.getBoundingClientRect(); return { x: x + b.left + el.offsetWidth / 2, y: y + b.top + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight }; }
  const mine = el => !!el.closest('#rowA');
  function layer() { if (!box || !box.isConnected) { box = document.createElement('div'); box.id = 'ug'; document.body.appendChild(box); } return box; }
  const pic = n => { const i = IM[n].cloneNode(); i.alt = ''; i.draggable = false; return i; }, has = n => !!(IM[n] && IM[n].ok);
  const names = id => (M[id] ? ['a', 'b', 'c'].filter(k => M[id][k]).map(k => id + '_' + k) : []);
  const load = L => Promise.all(L.reduce((o, i) => o.concat(names(i)), Object.keys(R)).filter((n, i, a) => !IM[n] && a.indexOf(n) === i).map(n => { const x = IM[n] = new Image(); x.src = `img/ug_${n}.webp?v=${V}`; return x.decode().then(() => { x.ok = 1; }, () => { delete IM[n]; }); }));   // 弧の絵は小さいので、いつも全部（あとから「薙ぎ払い」が付く団員もいる）。読みこめなかった絵は、次の戦闘で取り直す

  const pics = calm ? [] : Object.keys(R).concat(...Object.keys(M).map(names)).map(n => 'ug_' + n);   // ほかの絵を全部読み終わったあと、裏で先に読んでおく絵（Pics の列のいちばん後ろ）。「動きを減らす」設定の人には要らない

  /* この攻撃で働く技能。働かないとき（1人にしか当たらない「薙ぎ払い」、護符で防がれた「腐食」など）は、ふつうの攻撃として見せる */
  function skill(e, hit) {
    const u = cmap[e.from], el = cel(e.from); if (!u || !el) return []; const me = mine(el), H = ((hit && hit.t === 'hit' && hit.hits) || []).filter(h => { const x = cel(h.uid); return x && mine(x) !== me; });
    return ['twin', 'cleave', 'venom'].filter(k => u[k] && (k === 'twin' || (k === 'cleave' ? new Set(H.map(h => h.uid)).size > 1 : H.some(h => h.bite))));
  }
  const can = (e, hit) => { if (!on() || skip || calm) return false; const u = cmap[e.from]; return !!(u && M[u.id] && names(u.id).every(has) && cel(e.to) && skill(e, hit).length); };
  function tell1(u, K, el, ms) {   // 中央の帯に「だれの・どの技能」。働いた印を光らせる
    const s = K.map(k => kwSay(u, k)); while (s.length > 1 && (nm(u.id) + s.join('')).length > 24) s.pop(); const t = nm(u.id) + 'の' + s.join(''), z = '（全体攻撃）'; setMsg(K.includes('cleave') && u.cleave2 && (t + z).length < 27 ? t + z : t); K.forEach(k => lit(el, k, ms, K.length));
  }

  /* ----- 姿1枚の動き。体の中心を (x, y) に置く ----- */
  const tf = (f, v) => `translate(${v[0].toFixed(2)}px,${v[1].toFixed(2)}px) rotate(${(v[3] || 0).toFixed(2)}deg) scale(${(f.dir * v[2] * (v[4] || 1)).toFixed(4)},${(v[2] * (v[5] || 1)).toFixed(4)})`;
  function fly(f, ms, fn) {   // fn(0〜1) → [x, y, 大きさ, 傾き, 横のび, 縦のび, 濃さ]
    const n = Math.max(6, Math.round(ms / 22)), K = []; for (let i = 0; i <= n; i++) { const v = fn(i / n); K.push({ transform: tf(f, v), opacity: v[6] == null ? 1 : v[6] }); }
    f.v = fn(1); f.el.style.transform = K[n].transform; f.el.style.opacity = K[n].opacity; f.el.animate(K, { duration: ms / speed });
  }
  const pose = (f, k) => { if (!f.im[k]) k = f.k || 'a'; f.k = k; Object.keys(f.im).forEach(j => { f.im[j].style.visibility = j === k ? 'visible' : 'hidden'; }); };
  function make(uid, el, H) {
    const id = cmap[uid].id, m = M[id], S = H.w * SIZE, d = document.createElement('div'), im = {}; d.className = 'ugf';
    ['a', 'b', 'c'].forEach(k => { if (!m[k]) return; const s = S * m[k][2], i = im[k] = pic(id + '_' + k); i.style.cssText = `width:${s}px;height:${s}px;left:${-m[k][0] * s}px;top:${-m[k][1] * s}px`; d.appendChild(i); });
    layer().appendChild(d); return { uid: uid, id: id, m: m, S: S, el: d, im: im, card: el, H: H, dir: 1, v: [H.x, H.y, .5, 0], k: 'a' };
  }
  function close(f) { if (!f) return; f.el.remove(); f.card.classList.remove('ugo', 'fx', 'uq'); f.card.style.zIndex = ''; if (F === f) F = null; }
  function clear() { close(F); F = null; if (box) box.innerHTML = ''; app.querySelectorAll('.tok.ugo, .tok.uq, .tok.tgt').forEach(x => x.classList.remove('ugo', 'uq', 'fx', 'tgt')); }

  function lit(el, kw, ms, n) {   // どの技能が働いたか: 札の印が大きくなって光る
    const i = el.querySelector(`.t-kws .k-${kw}`); if (!i) return; i.style.transformOrigin = '100% 50%'; i.animate([{ transform: 'none', filter: 'none' }, { transform: `scale(${n > 1 ? 1.14 : 1.62})`, filter: `brightness(${n > 1 ? 1.6 : 1.35})`, offset: .14 }, { transform: `scale(${n > 1 ? 1.1 : 1.5})`, filter: `brightness(${n > 1 ? 1.4 : 1.2})`, offset: .82 }, { transform: 'none', filter: 'none' }], { duration: ms / speed, easing: 'ease-out' });
  }
  function swing(f, T) {   // 武器の軌跡を1本だけ。体の中心から、当たる所までの弧
    const n = arcOf(f.id), g = R[n]; if (!g || !has(n)) return; const [cx, cy, r, a0, a1] = g, x = f.to[0], y = f.to[1] - f.S * .1, at = a0 + .74 * (a1 - a0), th = Math.atan2(T.ay - y, (T.x - x) * f.dir), S = Math.hypot(T.x - x, T.ay - y) * 1.12 / r, i = pic(n), base = f.dir * (th - at) * 57.2958;
    i.className = 'uga'; i.style.cssText = `width:${S}px;height:${S}px;left:${x - cx * S}px;top:${y - cy * S}px;transform-origin:${cx * 100}% ${cy * 100}%`; box.insertBefore(i, f.el);
    const t = (d, s) => `rotate(${(base + f.dir * d).toFixed(1)}deg) scale(${f.dir * s},${s})`; i.style.opacity = 0; i.animate([{ transform: t(-62, .96), opacity: 0 }, { transform: t(-14, 1), opacity: .95, offset: .34 }, { transform: t(0, 1.01), opacity: .85, offset: .5 }, { transform: t(7, 1.03), opacity: 0 }], { duration: 250 / speed }); setTimeout(() => i.remove(), 280 / speed);
  }
  function sweep(id, up, dir, L) {   // 当たる札の列を、横に1本だけなでる（「薙ぎ払い」と全体攻撃）。列が2つあれば、1本ずつ
    const n = arcOf(id), Q = []; if (!R[n] || !has(n)) return; L.map(u => cel(u)).filter(Boolean).map(rect).forEach(b => { const q = Q.find(x => Math.abs(x[0].y - b.y) < b.h * .3); if (q) q.push(b); else Q.push([b]); }); layer();
    Q.forEach(B => {
      const x0 = Math.min(...B.map(b => b.x - b.w * .5)), x1 = Math.max(...B.map(b => b.x + b.w * .5)), w = Math.max(x1 - x0, B[0].w * 1.6) + B[0].w * .16, y = B[0].y - B[0].h * .12, S = w / .58, d = document.createElement('div'), g2 = document.createElement('div'), i = pic(n), H = Math.min(.36, B[0].h * .42 / (w * .3)), [cx, cy, r] = R[n], e2 = 'linear-gradient(90deg, transparent 0, #000 9%, #000 91%, transparent 100%)';   // 弧の全体が枠に入る高さに合わせ、両はしは薄く消す（ふちがまっすぐ切れて見えないように）
      d.className = 'ugs'; d.style.cssText = `left:${(x0 + x1) / 2 - w / 2}px;top:${y - w * .21}px;width:${w}px;height:${w * .42}px;transform:scale(${dir},${up ? H : -H})`; g2.style.cssText = `position:absolute;left:0;top:0;width:100%;height:100%;-webkit-mask-image:${e2};mask-image:${e2}`; i.style.cssText = `width:${S}px;height:${S}px;left:${w / 2 - S / 2}px;top:${w * .21 - S * .5}px;transform:rotate(-90deg) translate(${-S * (cx - .5 + .866 * r)}px,${S * (.5 - cy)}px)`; g2.appendChild(i); d.appendChild(g2); box.insertBefore(d, box.firstChild);
      const g = 'linear-gradient(90deg, transparent 0, #000 22%, #000 70%, transparent 100%)'; d.style.cssText += `;-webkit-mask-image:${g};mask-image:${g};-webkit-mask-size:240% 100%;mask-size:240% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat`;
      d.style.opacity = 0; d.animate([{ webkitMaskPosition: '172% 0', maskPosition: '172% 0', opacity: 1 }, { webkitMaskPosition: '-72% 0', maskPosition: '-72% 0', opacity: 1 }], { duration: 380 / speed, easing: 'cubic-bezier(.25,.5,.6,1)' }); setTimeout(() => d.remove(), 400 / speed);
    });
  }

  const foes = (e, hit) => { const el = cel(e.from), me = el && mine(el); return Array.from(new Set(((hit && hit.t === 'hit' && hit.hits) || []).map(h => String(h.uid)).concat(String(e.to)))).filter(u => { const x = cel(u); return x && mine(x) !== me; }); };
  function aim(L) { app.querySelectorAll('.tok.tgt').forEach(x => x.classList.remove('tgt')); L.forEach(u => { const x = cel(u); if (x) x.classList.add('tgt'); }); }
  /* 当たったときの見せ方。主役は、ねらわれた札。攻撃した側が受けた分は、ひと呼吸おいて小さく */
  const home = el => { if (!on() || view !== 'combat' || !el.classList || !el.classList.contains('tok') || !el.closest('#rowA,#rowB')) return null; const r = rect(el); return { left: r.x - r.w / 2, top: r.y - r.h / 2, right: r.x + r.w / 2, bottom: r.y + r.h / 2, width: r.w, height: r.h }; };
  const fit = (s, m, z) => { if (!s) return; z *= TZ; s.style.fontSize = z + 'px'; const w = s.offsetWidth; if (w > m) s.style.fontSize = z * m / w + 'px'; };   // z: 字の大きさ（札の幅で決めるので、どの画面でも同じ見え方）。けた数の多い数字も、となりの札に重ねない。TZ: 端末の設定で文字だけが大きくなる分を打ち消す
  function hurt(uid, n, bite, half, cur, e) {
    const el = cel(uid); if (!el) return; const q = rect(el), own = cur && String(uid) === String(cur.from), main = cur ? String(uid) === String(cur.to) : e.hits.length < 3, u = e.boards.reduce((r, L) => r || L.find(x => String(x.uid) === String(uid)), null), dead = u && u.hp <= 0;
    const near = Array.from(new Set(e.hits.filter(h => h.amt).map(h => String(h.uid)))).some(x => { const b = x !== String(uid) && cel(x); if (!b) return false; const r = rect(b); return Math.abs(r.y - q.y) < q.h * .5 && Math.abs(r.x - q.x) < q.w * 1.3; }), W = q.w * (near ? .96 : 1.2);
    const go = () => { if (!el.isConnected || gone0()) return; hushOn(uid); fit(pop(el, '-' + kazu(n), 'q', -q.w * .12), W, q.w * (own ? .29 : .37)); if (bite) fit(pop(el, bite > 1 ? E.TERMS.venom2.name : '腐食', 'venom q', -q.w * (own ? .33 : .37)), W, q.w * .185); if (half) { lit(el, 'guard', 760); fit(pop(el, bite ? '攻撃だけ半分' : '半分', 'half q', q.w * .1), q.w * .96, q.w * .17); } };
    if (own) { setTimeout(go, 150 / speed); return; } go(); if (main && !wide) FX.hit(q.x, q.y - q.h * .06, q.w * (dead ? .78 : .6), false);
    el.classList.remove('hitshake'); void el.offsetWidth; el.classList.add('hitshake'); const ar = el.querySelector('.t-art'); if (ar) ar.animate([{ filter: 'brightness(1.9) saturate(.5)' }, { filter: 'none' }], { duration: 190 / speed });
  }
  function sink(L) {
    setTimeout(() => L.forEach(el => fxLayer.querySelectorAll('.pop.q').forEach(s => { if (s.dataset.u !== el.dataset.uid) return; s.animate([{ opacity: getComputedStyle(s).opacity }, { opacity: 0 }], { duration: 170 / speed, fill: 'forwards' }); setTimeout(() => s.remove(), 180 / speed); })), 230 / speed);   // 倒れた札。その場で暗くなって消える（消えてから syncRows が残りの間をつめる）
    L.forEach(el => { el.dataset.fell = 1; el.classList.remove('hitshake', 'fx', 'uq', 'tgt', 'ugo', 'has-ward', 'has-ward2');
      el.animate([{ transform: 'none', opacity: 1, filter: 'none' }, { transform: 'translateY(1.5%) scale(.985)', opacity: 1, filter: 'brightness(.4) saturate(.3)', offset: .45 }, { transform: 'translateY(7%) scale(.95)', opacity: 0, filter: 'brightness(.16) saturate(0)' }], { duration: 420 / speed, easing: 'ease-in', fill: 'forwards' }); }); if (L[0]) Sfx.play('death', sndAt(L[0]));
  }
  function drop(e, rest) {   // 次の並びにいない団員だけ。倒れるときに強くなる団員（影など）は、その文字を読んでから
    const nb = rest.find(x => x.boards), to = rest.findIndex(x => x.t === 'sync' || x.t === 'attack'), up = [e].concat(rest.slice(0, to < 0 ? rest.length : to)); if (!nb) return; const L = lost(nb.boards).filter(el => { const u = e.boards.reduce((r, B) => r || B.find(x => String(x.uid) === el.dataset.uid), null); return u && u.hp <= 0 && !up.some(x => (x.buffs || []).some(b => String(b.uid) === el.dataset.uid) || (x !== e && (String(x.uid) === el.dataset.uid || (x.hits || []).some(h => String(h.src) === el.dataset.uid)))); }); if (!L.length) return;
    setTimeout(() => { if (!gone0()) { const M = L.filter(el => el.isConnected && !el.dataset.fell); if (M.length) sink(M); } }, 300 / speed);
  }
  const held = uid => { const p = pullFrom && pullFrom.uid === uid && performance.now() - pullFrom.t < 500 ? pullFrom : null; pullFrom = null; return p; };   // マニュアルで引っ張って離した場所
  let last = null; const lost = B => Array.from(app.querySelectorAll('#rowA .tok, #rowB .tok')).filter(x => !B.some(L => L.some(u => String(u.uid) === x.dataset.uid)));
  const hushOn = u => fxLayer.querySelectorAll('.pop').forEach(s => { if (s.dataset.u === String(u)) s.remove(); });
  const gone0 = () => skip || view !== 'combat'; let wide = false;   // wide: 列をなでる技が、当たった光の代わりをする

  let kind = [], combo = false, big = false, brief = false; const beat = () => (combo ? 380 : kind.length ? 640 : 480), LATE = 340, rest = (dmg, n) => (dmg ? beat() : 300) + (big ? (n && !brief ? 880 : 420) : n > 1 ? 420 : n ? 240 : 0) + (dmg && (big || n) ? 160 : 0);   // rest: 1つのでき事を読む間
  function mass(S, dmg) {   // 3人以上がいっぺんに強くなったら、札には文字を出さず、数字を光らせて、中央の帯に1行で出す
    const R = {}, out = []; big = false; line = '';
    [1, 0].forEach(own => {
      const A = Object.keys(S).filter(u => { const el = cel(u); return el && mine(el) === !!own && (S[u].a || S[u].h || S[u].kw.length) && !S[u].kw.some(w => /^控えの/.test(w)); }), G = {}, who = L => `${own ? '味方' : '相手'}の${L.length >= app.querySelectorAll(own ? '#rowA .tok' : '#rowB .tok').length ? '全員' : L.length + '人'}`, ever = L => (L.every(u => S[u].keep) ? '（ずっと）' : '');
      A.forEach(u => { const x = S[u], k = [x.a, x.h, x.kw.join(), !!x.keep].join('|'); (G[k] = G[k] || []).push(u); }); let left = A;
      const take = (L, s, same) => { big = true; out.push(s); left = left.filter(u => !L.includes(u)); L.forEach(u => { R[u] = 1; if (!dmg[u]) hushOn(u); if (!same) cel(u).querySelectorAll('.t-atk, .t-hp').forEach(n => { const k = n.textContent.length; n.animate([{ transform: 'none', filter: 'none' }, { transform: `scale(${k > 3 ? 1.05 : k > 2 ? 1.18 : 1.38})`, filter: `brightness(${k > 3 ? 1.9 : 1.5})`, offset: .3 }, { transform: 'none', filter: 'none' }], { duration: 640 / speed, easing: 'ease-out' }); }); }); };
      const FULL = '今夜は上限', full = A.filter(u => !S[u].a && !S[u].h && S[u].kw.every(w => w === FULL)); if (full.length > 2) take(full, `${who(full)}は「${FULL}」です`, 1); else left = left.filter(u => !full.includes(u));   // 上限で強くならなかった団員は、強くなった団員といっしょに数えない
      const one = Object.keys(G).map(k => G[k]).filter(L => L.length > 2 && !full.includes(L[0])).sort((a, b) => b.length - a.length)[0];
      if (one && left.length - one.length < 3) { const x = S[one[0]], p = [], w = x.kw.filter(w => w !== FULL).map(w => `「${w}」`).join(''); if (x.a) p.push('攻撃力+' + kazu(x.a)); if (x.h) p.push('体力+' + kazu(x.h)); take(one, who(one) + 'に' + p.join('・') + (p.length ? (x.kw.includes(FULL) ? `（${FULL}）` : ever(one)) + (w && 'と' + w) : w + 'が付きました')); }
      if (left.length > 2) { const L = left, a = L.some(u => S[u].a), h = L.some(u => S[u].h), own1 = u => S[u].kw.filter(w => w !== FULL && !/[ +]/.test(w)), kw = own1(L[0]).filter(w => L.every(u => S[u].kw.includes(w))).map(w => `「${w}」`).join(''), v = a && h ? '攻撃力と体力' : a ? '攻撃力' : h ? '体力' : '', all = Array.from(new Set([].concat(...L.map(own1)))).map(w => `「${w}」`).join('');
        take(L, L.every(u => S[u].kw.includes(FULL)) ? `${who(L)}が今夜の上限まで強くなりました` : v && kw ? `${who(L)}が${ever(L) && 'ずっと'}強くなり、${kw}も付きました` : v ? `${who(L)}の${v}が増えました${ever(L)}` : kw || (all && all.length < 13) ? `${who(L)}に${kw || all}が付きました` : `${who(L)}に技能が付きました`); }
    });
    line = out.length > 1 && out.join('、').length > 27 ? out[0] : out.join('、'); return R;
  }
  let line = '', told = {}, toldT = -1; function who(L, ms) {   // だれの力で強くなったか。返すのは、強くなった団員の数。ms: 出すまでの間
    const S = {}, up = {}, G = {}; L.forEach(b => { if (!b.by || b.by.uid === b.uid || !(b.a || b.h || b.kw)) return; const k = b.by.h === 'onDeath' ? '形見' : '力'; (S[k] = S[k] || []).includes(b.by.id) || S[k].push(b.by.id); up[b.uid] = 1; G[b.by.uid] = 1; });
    const K = Object.keys(S), one = k => S[k].slice(0, 2).map(nm).join('') + (S[k].length > 2 ? 'ほか' : '') + 'の' + k, t0 = playToken, ln2 = line; line = ''; let s = K.map(one).join('、'); if (s.length > 25 && K.length) s = nm(S[K[0]][0]) + 'ほかの' + K[0]; if (toldT !== t0) { toldT = t0; told = {}; } brief = !!(s && ln2 && told[s]); if (ln2) told[s] = 1;
    const at = (f, d) => { if (d) setTimeout(() => { if (!gone0() && playToken === t0) f(); }, d / speed); else f(); }; if (s) at(() => { if (!brief) setMsg(s); Object.keys(G).slice(0, 3).forEach(u => { const el = cel(u); if (el && !el.dataset.fell) gold(el, 620); }); }, ms); if (ln2) at(() => setMsg(ln2), ms + (s && !brief ? 640 : 0));
    return Object.keys(up).length;
  }

  /* ----- 技能の攻撃。当たる瞬間まで ----- */
  async function attack(e, hit) {
    tk = playToken; last = e.from; const K = skill(e, hit), el = cel(e.from), U = cmap[e.from], from = held(e.from), t = cel(e.to), H = rect(el), T = rect(t); T.ay = T.y - T.h * .02; const L = foes(e, hit); wide = K.includes('cleave'); kind = K; big = false; aim(L); const again = F && F.uid === e.from && F.v; if (F && !again) close(F);
    const f = again ? F : (F = make(e.from, el, H)), b = f.m.b || f.m.a, lean = f.m.b ? 0 : b[5], lc = Math.cos(lean / 57.2958), ls = Math.sin(lean / 57.2958), bx = (b[3] - b[0]) * f.S * b[2], by = (b[4] - b[1]) * f.S * b[2], ox = bx * lc - by * ls, oy = bx * ls + by * lc, fit = d => { const x = T.x - d * ox; return x > f.S * .36 && x < innerWidth - f.S * .36; };
    let dir = T.x > H.x + T.w * .3 ? 1 : T.x < H.x - T.w * .3 ? -1 : mine(el) ? 1 : -1; if (!fit(dir) && fit(-dir)) dir = -dir; f.dir = dir; f.to = [T.x - dir * ox, T.ay - oy];
    el.style.zIndex = 9; el.classList.add('fx', 'uq'); const lead = again ? 90 : 190 + 170 + 130, leap = again ? 200 : 235, hitAt = lead + leap; tell1(U, K, el, hitAt + 260); kake(el, H.x, hitAt / speed); Sfx.play('swing', { x: H.x, r: Math.min(1.7, Math.sqrt(speed)), d: Math.max(0, hitAt - 150) / 1000 / speed });
    if (!again) {   // 札と技能の印が光る → 札の上に小さく出る → ひと呼吸
      pose(f, 'a'); f.el.style.opacity = 0; if (from) el.animate([{ transform: `translate(${from.x - H.x}px,${from.y - H.y}px) scale(${GROW})` }, { transform: 'none' }], { duration: 190 / speed, easing: 'cubic-bezier(.3,.9,.3,1)' }); else el.animate([{ transform: 'none' }, { transform: 'scale(1.05)', offset: .3 }, { transform: 'none' }], { duration: 380 / speed, easing: 'ease-out' }); await wait(190); if (gone()) { clear(); return; } el.classList.add('ugo'); const y1 = H.y - f.S * .3, y0 = H.y - f.S * .02;
      fly(f, 170, q => { const k = back(q); return [H.x, mix(y0, y1, k), mix(.55, 1, k), 0, 1, 1, Math.min(1, q * 3)]; }); await wait(170); if (gone()) { clear(); return; }
      fly(f, 130, q => { const k = io(q); return [H.x - dir * f.S * .03 * k, y1 + f.S * .035 * k, 1, -dir * 7 * k]; }); await wait(130); if (gone()) { clear(); return; }
    } else { pose(f, 'a'); const [x, y] = f.v; fly(f, 90, q => [x - dir * f.S * .04 * out(q), y + f.S * .02 * out(q), 1, -dir * 7 * out(q)]); await wait(90); if (gone()) { clear(); return; } }
    const [sx, sy] = f.v, [X, Y] = f.to, far = Math.hypot(X - sx, Y - sy), cx = mix(sx, X, .45), cy = Math.min(sy, Y) - Math.min(far * .12, f.S * .3), at = .7;   // 低い弧を描いて、相手の札の上へ
    fly(f, leap, q => { const h = q < .5 ? .5 * Math.pow(2 * q, 1.6) : 1 - .5 * Math.pow(2 - 2 * q, 1.35), i = 1 - h; return [i * i * sx + 2 * i * h * cx + h * h * X, i * i * sy + 2 * i * h * cy + h * h * Y, 1, dir * (lean ? mix(-7, lean, h) : mix(-7, 4, h) * (q < at ? 1 : 1 - (q - at) / (1 - at)))]; });
    await wait(leap * at); if (gone()) { clear(); return; } pose(f, 'b'); if (wide) sweep(f.id, mine(f.card), f.dir, L); else swing(f, T); await wait(leap * (1 - at));
  }
  /* 当たったあと。数字は showHit が出すので、待たずに並んで進める */
  async function after(e, nx) {
    combo = !!(kind.includes('twin') && nx && last === nx.from); if (!combo) setTimeout(() => aim([]), 260 / speed); const f = F; if (!f) return; const u = e.boards.reduce((r, L) => r || L.find(x => x.uid === f.uid), null), dead = !u || u.hp <= 0, stay = !dead && nx && nx.from === f.uid, dir = f.dir, [X, Y] = f.v, R = f.v[3] || 0;   // R: 絵が1枚の団員の、当たったときの傾き。もどる間に0にする
    if (dead) { pose(f, 'c'); fly(f, 420, q => { const k = out(q); return [X - dir * f.S * .2 * k, Y - f.S * .1 * Math.sin(Math.PI * Math.min(1, q * 1.2) * .8), 1 - .06 * q, R * (1 - k) - dir * 13 * k, 1, 1, q < .45 ? 1 : 1 - (q - .45) / .55]; }); await wait(420); if (F === f) { f.card.classList.remove('ugo'); close(f); } return; }
    await wait(stay ? 200 : 250); if (gone() || F !== f) { if (F === f) clear(); return; }
    if (stay) { pose(f, 'a'); fly(f, 200, q => { const k = io(q); return [X - dir * f.S * .3 * k, Y + f.S * .02 * k - f.S * .1 * Math.sin(Math.PI * q), 1, R * (1 - k)]; }); return; }
    const H = f.H; pose(f, 'a'); fly(f, 170, q => { const k = q * q; return [mix(X, H.x, .3 * k), mix(Y, H.y, .3 * k), 1 - .4 * k, R * (1 - k), 1, 1, 1 - Math.pow(q, 1.4)]; }); await wait(70); f.card.classList.remove('ugo'); await wait(100); if (F !== f) return; close(f);
    if (!gone() && f.card.isConnected) f.card.animate([{ transform: 'none' }, { transform: 'scale(1.035)', offset: .35 }, { transform: 'none' }], { duration: 200 / speed });
  }

  /* ----- ふつうの攻撃。相手の方へ、札の幅の半分まで。マニュアルで引っ張ったときは、離した所から当たって戻る ----- */
  async function nudge(e, hit) {
    const a = cel(e.from), t = cel(e.to), u = cmap[e.from], p = held(e.from); tk = playToken; last = e.from; if (!a || !t) { await wait(200); return; } const L = foes(e, hit), wall = typeof e.wide === 'string' && cel(e.wide); aim(L); kind = skill(e, hit); wide = kind.includes('cleave'); big = false;
    const A = rect(a), T = rect(t), dx = T.x - A.x, dy = T.y - A.y, far = Math.hypot(dx, dy) || 1, D0 = Math.min(A.w * .5, far), bx = dx / far, by = dy / far, dur = 660, c = .54, tr = (d, s) => `translate(${(bx * d).toFixed(1)}px,${(by * d).toFixed(1)}px) scale(${s})`, D1 = p ? Math.max(D0, far - A.h * .8) : D0;
    a.style.zIndex = 9; a.classList.add('fx', 'uq'); if (wall) { setMsg(`${nm(cmap[e.wide].id)}の「${E.TERMS.guard2.name}」`); lit(wall, 'guard', dur * c + 260); } else if (kind.length) tell1(u, kind, a, dur * c + 260); kake(a, A.x, dur * c / speed); Sfx.play('swing', { x: A.x, r: Math.min(1.7, Math.sqrt(speed)), d: dur * (c - .24) / 1000 / speed });
    a.animate([p ? { transform: `translate(${(p.x - A.x).toFixed(1)}px,${(p.y - A.y).toFixed(1)}px) scale(${GROW})`, easing: 'ease-out' } : { transform: 'none', easing: 'cubic-bezier(.3,0,.4,1)' }, { transform: p ? tr(D1 - A.w * .22, 1.06) : tr(-A.w * .06, 1.04), offset: .36, easing: 'cubic-bezier(.6,0,.9,.6)' }, { transform: tr(D1, 1.03), offset: c, easing: 'linear' }, { transform: tr(D1 * .96, 1.03), offset: .62, easing: 'cubic-bezier(.35,0,.25,1)' }, { transform: 'none' }], { duration: dur / speed });
    setTimeout(() => { a.style.zIndex = ''; a.classList.remove('fx', 'uq'); }, dur / speed); if (wide) { await wait(dur * (c - .16)); if (gone()) return; sweep(u.id, mine(a), dx < 0 ? -1 : 1, L); await wait(dur * .16); } else await wait(dur * c);
  }

  /* ----- 攻撃のほかの場面 ----- */
  function gold(el, ms) { if (!el) return; el.classList.add('fx', 'uq'); setTimeout(() => el.classList.remove('fx', 'uq'), ms / speed); }   // 力が働いた札
  async function blast(e) {   // 全体攻撃（開始の力・形見など）
    const el = cel(e.uid), u = cmap[e.uid]; if (!el || !u) return; tk = playToken; const own = mine(el), cv = e.cover && cel(e.cover), L = cv ? [String(e.cover)] : Array.from(app.querySelectorAll(own ? '#rowB .tok' : '#rowA .tok')).filter(x => !x.dataset.fell && cmap[x.dataset.uid] && cmap[x.dataset.uid].hp > 0).map(x => x.dataset.uid), b = rect(cv || el);
    kind = []; big = false; wide = true; gold(el, 900); aim(L); setMsg(cv ? `${nm(cmap[e.cover].id)}の「${E.TERMS.guard2.name}」` : `${nm(u.id)}の「全体攻撃」${e.acid ? '（腐食）' : ''}`); if (cv) lit(cv, 'guard', 760); await wait(240); if (gone()) return;
    sweep(u.id, own, 1, L); if (e.acid) box.querySelectorAll('.ugs').forEach(x => { x.style.filter = 'hue-rotate(75deg)'; }); Sfx.play('blast', { x: b.x }); if (e.acid) Sfx.play('venom'); await wait(150);
  }
  function shots(R0) {   // 離れた所から当てる力
    const S = Array.from(new Set(R0.map(h => String(h.src)))); S.forEach(s => gold(cel(s), 760)); aim(Array.from(new Set(R0.map(h => String(h.uid))))); const u = cmap[S[0]]; if (u) setMsg(nm(u.id) + (S.length > 1 ? 'ほか' : '') + 'の力');
  }
  const done = () => { setTimeout(() => aim([]), 320 / speed); };   // 攻撃でない当たりのあと
  const mark = L => { aim(L.map(String)); setTimeout(() => aim([]), 900 / speed); };   // 物語の親玉の力や土地のきまりがかかった札。ゆらさずに、赤いふちだけ
  function rise(B) {   // 「怨恨」で復活する団員。並べ直す前に調べる
    const L = lost(B), N = []; B.forEach((Q, s) => Q.forEach(u => { if (u.hp !== 1 || cel(u.uid)) return; const i = L.findIndex(x => { const o = cmap[x.dataset.uid]; return o && o.id === u.id && mine(x) === !s && (o.revive || o.rise2); }); if (i >= 0) { L.splice(i, 1); N.push(u); } })); return N;
  }
  function rose(N) { setMsg(`${nm(N[0].id)}${N.length > 1 ? 'ほか' : ''}が「${E.KEYWORDS.revive.name}」で復活`); N.forEach(u => { const el = cel(u.uid); if (el) { gold(el, 620); const w = rect(el).w; fit(pop(el, '復活', 'safe q', -w * .1), w, w * .24); } }); }
  function name(uid) { const el = cel(uid), u = cmap[uid]; gold(el, 620); if (u) setMsg(nm(u.id) + 'の力'); }
  return { pics: pics, can: can, attack: attack, after: after, nudge: nudge, blast: blast, shots: shots, done: done, mark: mark, rise: rise, rose: rose, name: name, who: who, rest: rest, LATE: LATE, fit: fit, hurt: hurt, home: home, sink: sink, drop: drop, lost: lost, beat: beat, mass: mass, get big() { return big; }, hushOn: hushOn, load: load, clear: clear, on: on, get out() { return !!F; }, get busy() { return F ? 1 : 0; } };
})();

async function playCombat(hand) {   // hand: マニュアル
  const token = ++playToken; let evs = report.human.events, k = 0; gate = null;
  cmap = {}; cmax = {}; lastBoards = null; noteKey = null; outNote = '';
  let last = null, cur = null;
  const msg = setMsg; hitTop = 0;
  UG.clear(); { const s0 = evs.find(e => e.boards); if (s0 && !skip) UG.load(s0.boards[0].concat(s0.boards[1]).map(u => u.id)); }   // 姿の絵は、最初の知らせ（先手・後手）が出ている間に用意する
  Sfx.play(speed > 1 ? 'battle2' : 'battle', { d: Math.max(0, .5 - Sfx.since('go')) });   // 「戦いへ」のドドンから、ちょうど1拍あと（1分に120拍）
  for (;;) {
   for (; k < evs.length; k++) {
    const e = evs[k]; if (token !== playToken) return;
    if (e.boards) { last = e.boards; lastBoards = last; }
    if (skip || catchUp) continue;
    if (e.t === 'start') { syncRows(e.boards, true); banner(e.first === 0 ? '先手' : '後手'); await wait(1250); if (hand && !skip && e.first && e.boards[0].length && e.boards[1].length) { if (token !== playToken) return; await gateAt('相手が先に攻撃します'); } }
    else if (e.t === 'say') {   // 物語: 土地のきまりとボスの力を、名前つきで見せる
      const nm = e.boss ? `「${E.BOSSES[e.boss].name}」の力` : `決まり「${E.LANDS[e.land].name}」`; if (!UG.on()) rowSay(e.side, nm); msg(nm); Sfx.play('skill');
      if (e.boss) { const c = document.getElementById('foePic'); if (c) { c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse'); } }
      await wait(420); (e.pops || []).forEach(x => { const el = cel(x[0]); if (el) { pop(el, x[1], 'cut'); if (UG.on()) return; el.classList.remove('hitshake'); void el.offsetWidth; el.classList.add('hitshake'); } }); if ((e.pops || []).length) { if (UG.on()) UG.mark(e.pops.map(x => x[0])); else quake(false); Sfx.play('hit'); } await wait(620);
    }
    else if (e.t === 'cap') { const c = document.getElementById(e.side === 0 ? 'capMe' : 'foePic'); if (c) { c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse'); } msg(e.side === 0 ? 'あなたの団長の力' : '相手の団長の力'); await wait(380); }
    else if (e.t === 'fx') { const el = cel(e.uid); if (UG.on() && !e.ban) { const n = evs[k + 1]; if (n && n.t === 'blast' && n.uid === e.uid) continue; UG.name(e.uid); await wait(380); continue; } if (el) { el.classList.add('fx'); setTimeout(() => el.classList.remove('fx'), 600 / speed); if (e.ban) { pop(el, '禁止', 'forbid'); if (!UG.on()) quake(true); Sfx.play('stamp', sndAt(el)); } msg(e.ban ? `禁止カード「${E.BANS[e.ban].name}」` : D[cmap[e.uid].id].name + 'の力'); } await wait(380); }
    else if (e.t === 'attack') { syncRows(e.boards); cur = { from: e.from, to: e.to }; if (hand && !(e.boards[0] || []).some(u => u.uid === e.from)) { await tell(e); if (token !== playToken) return; } msg(''); if (!UG.on()) { await lunge(e.from, e.to, e.safe); if (e.wide) sweepFx(e); } else if (UG.can(e, evs[k + 1])) await UG.attack(e, evs[k + 1]); else await UG.nudge(e, evs[k + 1]); }
    else if (e.t === 'blast') { if (UG.on()) { blasting[e.uid] = 1; await UG.blast(e); } else await blastFx(e); }
    else if (e.t === 'hit') { if (UG.on()) { UG.drop(e, evs.slice(k + 1)); if (cur) UG.after(e, evs.slice(k + 1).find(x => x.t === 'attack')); } await showHit(e, cur); if (!cur && UG.on()) UG.done(); cur = null; }
    else if (e.t === 'sync') { const L = UG.on() ? UG.lost(e.boards) : []; if (L.length) { const M = L.filter(x => !x.dataset.fell); if (M.length) UG.sink(M); await wait(M.length ? 430 : Math.max(60, 740 - UG.beat())); if (token !== playToken) return; } const up = UG.on() ? UG.rise(e.boards) : []; syncRows(e.boards); if (up.length) UG.rose(up); await wait(up.length ? 520 : L.length ? 270 : 300); }
   }
   if (token !== playToken) return;
   catchUp = false;
   if (!man || !man.pv.need) break;
   if (!skip && man.pv.boards) { lastBoards = last = man.pv.boards; syncRows(last); }
   const x = skip ? 'auto' : await ask(man.pv.need);   // 自分の番: 攻撃する相手を選ぶ
   if (token !== playToken) return; if (x === 'auto') hand = false;
   man.picks.push(x); man.pv = E.preview(g, man.picks); evs = man.pv.events; report.human.events = evs; widen(evs);
  }
  if (man) settle();
  if (token !== playToken) return;
  if (skip) UG.clear();
  if (last) syncRows(last, skip);
  if (!skip && app.querySelector('.phase-combat.big')) { await wait(700); if (token !== playToken) return; }   // 最後の一撃を見てから、結果を出す
  combatDone = true; doneAt = performance.now();
  finishCombatUI(true);
}
function setMsg(t, c) { const m = document.getElementById('msg'); if (m) { m.textContent = t; m.className = 'msg' + (c ? ' ' + c : ''); } }
function strike(win) {   // 決着: 生き残りから負けた団長へ光が飛び、ぶつかる
  const t = document.getElementById(win ? 'foePic' : 'capMe'); if (!t) return; const b = center(t);
  app.querySelectorAll(win ? '#rowA .tok' : '#rowB .tok').forEach((el, i) => setTimeout(() => { if (t.isConnected) orb(el, t); }, i * 60));
  setTimeout(() => { if (!t.isConnected) return; FX.hit(b.x, b.y, b.r.width, true); quake(true); Sfx.play('bighit'); if (!win) nani(t, true); t.classList.add('pulse'); if (report && report.human.dmg && !(win && report.human.ghost)) pop(t, '-' + report.human.dmg); }, 420);
}
function endWhy() {
  const h = report.human, w = h.why, end = lastBoards || [[], []], st = (h.events.find(e => e.t === 'start') || {}).boards || [[], []], sp = (...L) => L.map(x => `<span class="nw">${x}</span>`).join('<wbr>');
  if (end[0].length && end[1].length) return null;
  if (h.winner < 0) return { t: st[0].length || st[1].length ? 'どちらの団員も全員倒れました。' : 'どちらの舞台にも団員がいませんでした。', p: sp('引き分けなので', '体力は減りません。') };
  const win = h.winner === 0, t = win ? (st[1].length ? '相手の団員を全員倒しました！' : '相手の舞台に団員がいませんでした。') : st[0].length ? 'あなたの団員は全員倒れました。' : 'あなたの舞台に団員がいませんでした。';
  if (win && h.ghost) return { win: win, t: t, p: sp('幻の相手なので', 'ダメージはありません。') }; if (!w) return { win: win, t: t, p: '' };
  const cap = E.dmgCap(report.turn), sum = w.tiers + w.rank, who = win ? h.oppCap : me.cap, my = win ? '' : '相手の', L = [`${my}生き残った団員のランクの合計<b>${w.tiers}</b>`, `＋${my}出店のランク<b>${w.rank}</b>`, `＝<b>${sum}</b>ダメージ`];
  return { win: win, t: t, p: sp(...L) + (sum > cap ? `<br>${sp('この夜のダメージは', `<b>${cap}</b>までです。`)}` : '') + (h.dmg < Math.min(sum, cap) && who ? `<br>${sp(`「${esc(E.capOf(who).name)}」の力で`, `ダメージが半分の<b>${h.dmg}</b>になりました。`)}` : '') };
}
function rankOn(first) {   // 生き残った団員のランクの星を光らせる（内訳が出ない引き分け・幻の相手への勝ちのほか）
  const h = report.human, w = h.winner, gm = app.querySelector('.phase-combat'), row = w >= 0 && h.why && !(w === 0 && h.ghost) && document.getElementById(w ? 'rowB' : 'rowA'); if (!row) return; if (gm) gm.classList.toggle('rkw', !w);
  Array.from(row.children).forEach((e, i) => { const t = e.querySelector('.t-tier'); if (!t) return; e.classList.add('rkon'); e.classList.toggle('rkin', !!first); e.style.setProperty('--ri', i); if (!e.querySelector('.rkg')) t.insertAdjacentHTML('beforebegin', '<i class="rkg"></i>'); });
}
function finishCombatUI(first) { handShow();   // calc: 「勝利条件」の練習では、戦闘の前にダメージの説明をしたので、計算をくり返さない
  tuneNow();
  const h = report.human, msg = setMsg, why = endWhy(), calc = !(ln && !ln.c && ln.p === 3), wb = why && document.getElementById(why.win ? 'stall' : 'stage'); app.querySelectorAll('.endwhy').forEach(x => x.remove());
  const outs = report.eliminated.filter(i => i !== ME).map(i => g.players[i].name);
  if (wb) wb.insertAdjacentHTML('beforeend', `<div class="endwhy${why.win ? ' win' : h.winner === 1 ? ' lose' : ''}${first ? ' in' : ''}" role="status"><p class="t">${why.t}</p>${calc ? `<p>${why.p}</p>` : ''}${outs.length && !isPort() ? `<p class="o">${esc(outs.join('、'))}が脱落しました。</p>` : ''}</div>`);
  rankOn(first); const gm0 = app.querySelector('.phase-combat'); if (gm0) gm0.classList.add('done'); if (first) [900, 2300].forEach(t => setTimeout(FX.fresh, t));
  if (h.winner === 0) { msg(h.ghost ? '勝ち！' : `勝ち！相手の体力を${h.dmg}減らしました`, 'win'); if (first) { Sfx.play('win'); strike(true); } }
  else if (h.winner === 1) { msg(`負け…体力が${h.dmg}減りました`, 'lose'); if (first) { Sfx.play('lose'); strike(false); } }
  else { msg('引き分け！体力は減りません', 'draw'); if (first) Sfx.play('draw'); }
  const pl = document.getElementById('plist');
  if (pl) {   // 順位が入れ替わったら、その場所まで動かして見せる
    const was = {}; pl.querySelectorAll('.pl').forEach(el => { was[el.dataset.pl] = el.getBoundingClientRect(); });
    pl.innerHTML = rosterHTML();
    if (first) pl.querySelectorAll('.pl').forEach(el => { const o = was[el.dataset.pl], r = el.getBoundingClientRect(), dx = o.left - r.left, dy = o.top - r.top; if (Math.abs(dx) + Math.abs(dy) > 2) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 620, delay: 380, fill: 'backwards', easing: 'cubic-bezier(.4,0,.2,1)' }); });
  }
  const hpEl = app.querySelector('.capbox .hp'); if (hpEl) hpEl.textContent = Math.max(0, me.hp);
  const fh = document.getElementById('foeHp'); if (fh && h.opp >= 0) fh.textContent = Math.max(0, g.players[h.opp].hp);
  if (first) {
    const loser = h.winner === 1 ? ME : h.winner === 0 && !h.ghost ? h.opp : -1;
    const le = app.querySelector(`.pl[data-pl="${loser}"]`); if (le) le.classList.add('shake');
  }
  const ctl = document.getElementById('ctl');
  if (ctl) {
    const out = report.eliminated.filter(i => i !== ME).map(i => g.players[i].name);
    const label = !me.alive || g.over ? '結果を見る' : '次の夜へ';
    outNote = out.length ? `${out.join('、')}が脱落しました。` : ''; refreshNote(); const n = document.getElementById('note'); if (n) n.classList.add('fin');
    ctl.innerHTML = `${out.length && !isPort() && !wb ? `<span class="toast nowr">${esc(out.join('、'))}が脱落</span>` : ''}<button class="btn primary" data-act="next">${label}</button>`;
    const b = ctl.querySelector('button'); if (b && first) b.focus();
  }
  if (ln && first) lnAfter();
}

/* ---------- 操作 ---------- */
const handFull = () => me.hand.length >= E.handMax(me);
function lootNote() { if (me.loot && !toast) toast = `「${D.tozoku.name}」がコインを${me.loot}枚持ち帰りました。`; me.loot = 0; }
/* 何かをするたびに、強くなった団員の上へ、変わった分を出す。くべた団員は、燃えながら飛んでいく */
const tokOf = uid => app.querySelector(`.phase-shop .row .tok[data-uid="${uid}"]`);
const unitsOf = () => me.board.concat(me.hand, me.shop).filter(u => !u.sp);
function grabShop() { const c = {}; app.querySelectorAll('.phase-shop .row .tok').forEach(el => { c[el.dataset.uid] = { r: el.getBoundingClientRect(), el: el.cloneNode(true) }; }); return c; }
function burnFx(card, to, delay) {
  if (!card || !to) return;
  const c = card.el, a = card.r, b = center(to), dx = b.x - a.left - a.width / 2, dy = b.y - a.top - a.height / 2, hot1 = 'sepia(1) saturate(5) hue-rotate(-22deg)';
  c.className = c.className.replace(/ (enter|sel|cant|tri-now|lifted|join|target-ok)/g, ''); c.style.cssText += `;position:absolute;margin:0;left:${a.left}px;top:${a.top}px;--u:${a.width}px;z-index:5`; fxLayer.appendChild(c);
  const an = c.animate([{ transform: 'none', filter: 'none' }, { transform: `translate(0,${-a.height * .06}px) scale(1.06)`, filter: `brightness(1.5) ${hot1}`, offset: .4 }, { transform: `translate(${dx}px,${dy}px) scale(.16) rotate(16deg)`, filter: `brightness(2.2) ${hot1}` }], { duration: 520, delay: delay || 0, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'both' });
  FX.buff(a.left + a.width / 2, a.top + a.height / 2, a.width, '255,140,60');
  an.onfinish = () => { c.remove(); if (view === 'shop') { FX.hit(b.x, b.y, b.r.width); Sfx.play('burn', { x: b.x }); } }; setTimeout(() => c.remove(), 1400 + (delay || 0));
}
function showGain(old, cards, wait1, sound0) {
  const fire = me.fire || []; me.fire = []; if (dropRect) fire.forEach(f => { if (f.uid === dropRect.uid && cards[f.uid]) cards[f.uid].r = dropRect.r; });
  const ch = unitsOf().filter(u => old[u.uid]).map(u => { const o = old[u.uid]; return { uid: u.uid, x: { a: Math.max(0, u.atk - o.atk), h: Math.max(0, u.hp - o.hp), kw: E.kwNew(u, o) } }; }).filter(c => c.x.a || c.x.h || c.x.kw.length);
  if (!ch.length && !fire.length) return;
  setTimeout(() => {
    if (view !== 'shop') return;
    fire.forEach((f, i) => burnFx(cards[f.uid], tokOf(f.to), i * 140));
    setTimeout(() => { if (view === 'shop') { if (ch.length && (sound0 !== 'spell' || fire.length)) Sfx.play('buff'); ch.forEach(c => { const el = tokOf(c.uid); if (el) { popBuff(el, c.uid, c.x, 0); el.classList.add('fx'); setTimeout(() => el.classList.remove('fx'), 600); } }); } }, fire.length ? 440 : 0);
  }, wait1);
}
/* ターン終了時の力を、左の団員から順に見せてから戦いへ進む。画面を押すと早く進む */
let ending = null, kept = [], keptSeen = 0;
/* 控えで一度に育つ団員の札どうしが近くて、数字が重なるときは、その人数。重ならないときは 0 */
const teChikai = L => { const x = L.map(u => tokOf(u)).filter(e => e && e.dataset.zone === 'hand').map(e => center(e)).sort((a, b) => a.x - b.x); return x.some((c, i) => i && c.x - x[i - 1].x < c.r.width * .94) ? x.length : 0; };
const teHikaru = el => { el.classList.remove('hkp'); void el.offsetWidth; el.classList.add('hkp'); setTimeout(() => el.classList.remove('hkp'), 1500); };
const teKesu = q => fxLayer.querySelectorAll('.pop.hnd, .pop.tem').forEach(x => { if (!q || x.classList.contains('tem') || Math.abs(parseFloat(x.style.left) - q.x) < q.r.width) x.remove(); });   // 控えの上の、前の言葉を消す
async function growShow(steps) {
  const tk = ending = { fast: false, wake: null }, gm = app.querySelector('.phase-shop'), mid = app.querySelector('.mid'), T = Math.max(170, Math.min(480, 3600 / steps.length));
  const w = ms => tk.fast ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, ms); tk.wake = () => { clearTimeout(t); r(); }; });
  const put = (el, a, h, ward) => { const p = el.querySelector('.t-atk'), q = el.querySelector('.t-hp'); setNum(p, a); setNum(q, h); if (ward) el.classList.add('has-ward'); }, tot = {};
  gm.classList.add('ending'); if (mid) mid.innerHTML = '<span class="msg">ターン終了時の力</span>'; else { document.getElementById('ntx').innerHTML = '<p class="nt-msg">ターン終了時の力が働いています。</p><p class="nt-hint">画面を押すと早く進みます。</p>'; document.getElementById('nbt').innerHTML = ''; } await w(320);
  for (const s of steps) {
    if (ending !== tk) return false;
    const by = s.by && tokOf(s.by); if (by) { by.classList.remove('fx'); void by.offsetWidth; by.classList.add('fx'); }
    s.fire.forEach((f, i) => { const el = tokOf(f.uid); if (el) { if (!tk.fast) burnFx({ r: el.getBoundingClientRect(), el: el.cloneNode(true) }, tokOf(f.to), i * 90); el.style.visibility = 'hidden'; } });
    if (s.fire.some(f => tokOf(f.uid))) await w(430);
    if (s.say && by && !tk.fast) popBuff(by, s.by, { a: 0, h: 0, kw: [s.say] }, 0);
    if ((s.got || []).length) { const t = s.got.map(q => `「${q}」`).join('') + 'が控えに入りました。', o = mid || document.querySelector('#ntx .nt-msg'); if (by && !tk.fast) popBuff(by, s.by, { a: 0, h: 0, kw: s.got }, 0); if (o) { if (mid) mid.innerHTML = `<span class="msg">${t}</span>`; else o.textContent = t; } }
    const te = teChikai(s.ch.filter(c => c.a || c.h || c.rup || (c.kw || []).length).map(c => c.uid));
    s.ch.forEach(c => { const el = tokOf(c.uid); if (!el) return; put(el, c.atk, c.hp, c.ward); if ((c.kw || []).length) { const v = Object.assign({}, me.board.concat(me.hand).find(x => x.uid === c.uid)); E.KW.concat(E.SUPS).forEach(k => { v[k] = c.on.includes(k); }); el.querySelector('.t-kws').innerHTML = kwHTML(v, true, /tri-/.test(el.className)); el.classList.toggle('has-guard', v.guard); el.classList.toggle('has-guard2', v.guard2); el.classList.toggle('has-ward2', !!v.ward2); } const o = tot[c.uid] = tot[c.uid] || { a: 0, h: 0, n: 0 }; o.a += Math.max(0, c.a); o.h += Math.max(0, c.h); if (c.a || c.h) o.n++; if (tk.fast) return; const hz = el.dataset.zone === 'hand'; if (te && hz) { teHikaru(el); return; } const q = center(el); if (hz) teKesu(q); FX.buff(q.x, q.y, q.r.width); popBuff(el, c.uid, { a: Math.max(0, c.a), h: Math.max(0, c.h), kw: (s.fire.some(f => f.to === c.uid && f.id === 'sumi') ? ['炭をくべた'] : []).concat(c.kw || []).concat(c.rup ? ['年輪+' + c.rup] : []) }, 0); });
    if (s.up) { me.shop.forEach(u => { const el = tokOf(u.uid); if (el) { put(el, u.atk, u.hp); if (!tk.fast) popBuff(el, u.uid, { a: s.up, h: s.up, kw: [] }, 0); } }); const b = app.querySelector('[data-chip="up"] b'); if (b) b.textContent = s.upA ? `+${s.upAll + s.upA}/+${s.upAll}` : '+' + s.upAll; }
    if (s.mari) {
      const el = document.getElementById('capMe'), t = `マリの力で、次の夜に出店に並ぶ団員の攻撃力と体力が${s.mari}ずつ増えます。`, o = document.querySelector('#ntx .nt-msg'); if (mid) mid.innerHTML = `<span class="msg">${t}</span>`; else if (o) o.textContent = t;
      if (el && !tk.fast) { const q = center(el); FX.buff(q.x, q.y, q.r.width); popBuff(el, 'capMe', { a: 0, h: 0, kw: [`次の夜\n+${s.mari}/+${s.mari}`] }, -q.r.height * .62); }
      s.shop.forEach(id => { const u = me.shop.find(x => x.uid === id), e = tokOf(id); if (!u || !e) return; put(e, u.atk, u.hp); if (!tk.fast) popBuff(e, id, { a: s.mari, h: s.mari, kw: [] }, 0); });
    }
    const rc = s.ring === undefined ? null : app.querySelector('[data-chip=ring] b'); if (rc && rc.textContent !== String(s.ring)) { rc.textContent = s.ring; if (!tk.fast) rc.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], 360); }   // 場の年輪も、その場で増やす
    if (!tk.fast) Sfx.play('buff');
    if (te && !tk.fast) { const row = document.getElementById('handRow'); teKesu(); const tl = s.ch.filter(c => { const e = tokOf(c.uid); return e && e.dataset.zone === 'hand'; }), tg = tl.filter(c => c.a || c.h), tr = tl.reduce((n, c) => n + (c.rup || 0), 0); pop(row, [tg.length ? `控えの${tg.length}人` : '控え'].concat(!tg.length ? [] : s.rx ? s.rx + '倍' : tg.every(c => c.a === tg[0].a && c.h === tg[0].h) ? `攻+${kazu(tg[0].a)} 体+${kazu(tg[0].h)}` : '育ちました', tr ? '年輪+' + tr : []).join('\n'), 'buff keep sum tem', -row.getBoundingClientRect().height * .2); }
    await w(s.mari ? Math.max(T, 900) : te ? Math.max(T, 900) : T); if (by) by.classList.remove('fx');
  }
  const many = Object.keys(tot).filter(u => tot[u].n > 1);   // 2回以上育った団員には、最後に今夜の合計を出す
  if (many.length && !tk.fast) { await w(380); if (ending === tk && !tk.fast) { const te = teChikai(many); teKesu(); many.forEach(u => { const el = tokOf(u); if (!el) return; if (te && el.dataset.zone === 'hand') { teHikaru(el); return; } popBuff(el, u, { a: tot[u].a, h: tot[u].h, kw: [] }, -el.getBoundingClientRect().height * .19, 'keep sum'); }); } await w(900); }
  await w(520); return ending === tk;
}
function hurry() { if (!ending) return false; ending.fast = true; if (ending.wake) ending.wake(); return true; }
const toFight = m => (netOn ? netSend() : fight(m));
function goFight(manual) {   // ターン終了時の力を見せてから、戦いを始める
  const steps = []; sel = null; mode = null; toast = ''; render(); hideTip();
  if (!me.ended) E.endTurn(g, me, steps); if (ln) lnFix();
  if (!netOn) think();
  if (steps.length) growShow(steps).catch(e => { setTimeout(() => { throw e; }); return view === 'shop' && !!ending; }).then(ok => { if (ok) whenReady(() => toFight(manual)); }); else whenReady(() => toFight(manual));
}
/* 相手たちが、出店の手を決める。自分の「ターン終了時」を見ている間に、少しずつ進めておく */
function think() { const my = g; if (E.think(my, 9)) return; setTimeout(() => { if (g === my && me.ended && view === 'shop') think(); }, 7); }
function whenReady(f) {
  const my = g; let n = 0; if (netOn || E.think(my, 9)) return f(); if (!ending) ending = { fast: true, wake: null };   // 待っている間は、出店を動かせない
  (function go() {
    if (g !== my) return; if (E.think(my, 14)) return f();
    if (++n === 14) { const mid = app.querySelector('.mid'), nt = document.getElementById('ntx'), t = '相手の団長たちが旅団を整えています。'; if (mid) mid.innerHTML = `<span class="msg">${t}</span>`; else if (nt) nt.innerHTML = `<p class="nt-msg">${t}</p>`; }
    setTimeout(go, 0);
  })();
}
/* マニュアルの戦い: 選んだ相手を picks にためて、そこまでの戦いを計算し直す。同じ選び方なら同じ戦いになる */
let catchUp = false;   // 更新のあと、もう見たところまでを飛ばす
const keptOf = was => me.board.concat(me.hand).filter(u => was[u.uid]).map(u => ({ uid: u.uid, hand: me.hand.includes(u), a: Math.max(0, u.atk - was[u.uid][0]), h: Math.max(0, u.hp - was[u.uid][1]), kw: was[u.uid][2] ? E.kwNew(u, was[u.uid][2]) : [] })).filter(c => c.a || c.h || c.kw.length);   // 戦闘で育った団員（控えも）
let handWas = null;   // 戦闘中に見せる控えの数字 { uid: [攻撃力, 体力] }。null = 今の数字
const handOld = u => { const o = !u.sp && handWas && handWas[u.uid]; return o ? Object.assign({}, u, { atk: o[0], hp: o[1] }) : u; };
function handShow(L) {   // L: 育ったあとの数字 [[uid, 攻撃力, 体力], …]。無いとき（戦闘の終わり）は今の数字にする
  const P = me && me.hand ? me.hand.filter(u => !u.sp) : []; if (!L) handWas = null;
  P.forEach(u => { const q = L ? L.find(x => x[0] === u.uid) : [u.uid, u.atk, u.hp]; if (!q) return; if (L) { handWas = handWas || {}; handWas[u.uid] = [q[1], q[2]]; }
    const el = app.querySelector(`.phase-combat #handRow .tok[data-uid="${u.uid}"]`), a = el && el.querySelector('.t-atk'), h = el && el.querySelector('.t-hp'); if (!a || !h || (a.textContent === kazu(q[1]) && h.textContent === kazu(q[2]))) return;
    const d = D[u.id], gm = u.golden ? 2 : 1; setNum(a, q[1]); a.classList.toggle('up', q[1] > d.atk * gm); setNum(h, q[2]); h.classList.toggle('up', q[2] > d.hp * gm);
    if (L) { el.classList.remove('hkp'); void el.offsetWidth; el.classList.add('hkp'); setTimeout(() => el.classList.remove('hkp'), 1500); } });
}
let man = null;   // { picks, pv: 選んだところまでの戦い, ask: 今えらぶこと, sel: 指で1回押した相手 }
function fight(manual) {
  ending = null; rosterData = snapRoster(); man = null; handWas = null;
  if (manual) { const pv = E.preview(g, []); if (pv && pv.need) { man = { picks: [], pv: pv, ask: null, sel: null }; report = { turn: g.turn, pairs: [], eliminated: [], human: Object.assign({ dmg: 0 }, pv) }; } }
  if (!man) settle();
  sel = null; mode = null; skip = false; combatDone = false; view = 'combat';
  render(); playCombat(!!manual);
}
function resume(picks) {
  const pv = E.preview(g, picks); rosterData = snapRoster(); man = { picks: picks, pv: pv, ask: null, sel: null }; catchUp = true;
  report = { turn: g.turn, pairs: [], eliminated: [], human: Object.assign({ dmg: 0 }, pv) };
  sel = null; mode = null; skip = false; combatDone = false; view = 'combat'; render(); playCombat(true);
}
function settle() {   // 戦いの結果を決める
  const was = {}; me.board.concat(me.hand).forEach(u => { if (!u.sp) was[u.uid] = [u.atk, u.hp, Object.assign({}, u)]; });
  const auto = !man; report = E.endShopPhase(g, man ? man.picks : null); man = null; logNight(); if (auto) handWas = was;
  kept = keptOf(was);
}
['pointerdown', 'keydown'].forEach(k => document.addEventListener(k, () => fxLayer.querySelectorAll('.pop.kpt').forEach(s => s.remove()), true));
let wardSoon = [];   // この夜のはじめに「護符」の知らせが出る団員
function showKept() {   // 前の戦いで育ち、ずっと残る分
  const L = kept; kept = []; if (!L.length) return;
  if (!toast && keptSeen < 3 && !guideStep()) { keptSeen++; const u = me.board.concat(me.hand).find(u => u.uid === L[0].uid), hn = L.filter(c => c.hand).length; toast = `さっきの戦闘で${hn && hn === L.length ? `控えの団員${hn}人` : L.length > 1 || !u ? `団員${L.length}人${hn ? `（うち控え${hn}人）` : ''}` : `「${D[u.id].name}」`}${L.some(c => c.a || c.h) ? `が育ちました。増えた分${L.some(c => c.kw.length) ? 'と技能' : ''}はずっと残ります。` : 'に付いた技能はずっと残ります。'}`; }
  const n = g.turn, wd = wardSoon; L.forEach(c => setTimeout(function go() { if (view !== 'shop' || modal || g.turn !== n) return; if (me.peddler || me.discover) { setTimeout(go, 300); return; } const el = tokOf(c.uid); if (el && c.hand) { el.classList.add('hkp'); setTimeout(() => el.classList.remove('hkp'), 1500); } else if (el) { const q = center(el); FX.buff(q.x, q.y, q.r.width, '255,215,110'); popBuff(el, c.uid, { a: c.a, h: c.h, kw: c.kw }, 0, 'keep sum kpt'); const s = buffPops[c.uid].s, a = el.querySelector('.t-atk'); if (a) s.style.top = a.getBoundingClientRect().top - s.offsetHeight / 2 - 2 + 'px'; } }, wd.includes(c.uid) ? 1950 : 950));
}
function bondUp(was) {   // 結束の段階が上がったら、その種族を光らせて知らせる
  const now = bondMap(), c = E.RACES.filter(k => now[k] > was[k]).sort((a, b) => now[b] - now[a])[0]; if (!c) return;
  if (!toast) toast = `${E.CLANS[c].name}が${E.bondCount(me, c)}人になり、${E.CLANS[c].name}の力が${now[c]}倍になりました。`;
  setTimeout(() => { if (view !== 'shop') return; Sfx.play('star'); me.board.forEach(u => { const el = E.isC(u, c) && tokOf(u.uid); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width * .8); el.classList.add('fx'); setTimeout(() => el.classList.remove('fx'), 900); } }); const chip = app.querySelector('[data-chip="bond"]'); if (chip) chip.classList.add('up'); }, 420);
}
let starSaid = false;   // 星霊の力の案内は、1試合に1回だけ
function triNote() { toast = `「${D[me.lastTriple].name}」が3人そろって「極」になりました。${me.pay ? `毎晩のコインが合わせて${me.pay}枚増えます。` : `${prizeWay(me.hand.find(u => u.id === me.lastTriple && u.reward))}ごほうびがもらえます。`}`; Sfx.play('triple'); setTimeout(() => { const el = app.querySelector('#handRow .tok.golden:last-child'); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width); quake(false); } }, 60); }
window.addEventListener('pointerup', () => { if (discHold) setTimeout(discOpen, 40); }, true);   // どこを押しても、すぐ開く。指を離した場所のボタンは押さない
/* 今の操作で、だれがどう変わったかを1文にする */
function gainSay(old, h0) {
  const nm = u => `「${D[u.id].name}」`, L = me.board.concat(me.hand, me.shop).filter(u => !u.sp && old[u.uid]).map(u => { const o = old[u.uid], a = u.atk - o.atk, h = u.hp - o.hp, k = E.kwNew(u, o).map(q => `「${q}」`).join(''); return { u: u, t: [a > 0 ? `攻撃+${a}` : '', h > 0 ? `体力+${h}` : '', k].filter(Boolean).join('・') }; }).filter(x => x.t);
  const by = {}; L.forEach(x => { (by[x.t] = by[x.t] || []).push(x.u); });
  const P = Object.keys(by).slice(0, 3).map(t => `${by[t].length > 2 ? `味方${by[t].length}人` : by[t].map(nm).join('')}が${t}`), n = {};
  me.hand.filter(u => !h0.includes(u.uid)).forEach(u => { const k = u.sp ? S[u.sp].name : D[u.id].name; n[k] = (n[k] || 0) + 1; });
  const Q = Object.keys(n).map(k => `「${k}」${n[k] > 1 ? `${n[k]}枚` : ''}`); if (Q.length) P.push(`${Q.join('')}が控えに入りました`);
  return P.length ? P.join('、') + '。' : '';
}
/* 「味方の○○の力が」と書いてある団員は、今だれが当てはまるかを名前で出す */
const WHO = { noraneko: ['onPlay', '今名乗りを持つ味方は'], tanemaki: ['onTurnEnd', '今出すと力が働くのは'], okina: ['onTurnEnd', '今2回働くのは'], komori: ['onDeath', '今2回働くのは'], yakusha: ['', '今の舞台で効果がずっと残るのは'] };
const stays = () => !!me && !!me.board && me.board.some(x => E.hasId(x, 'yakusha'));   // 千両役者が舞台にいる（戦闘中に付いた攻撃力・体力・技能が、戦闘のあとも残る）
const briefNote = () => (stays() ? `「${D.yakusha.name}」が舞台にいるので効果はずっと残ります。` : '効果は戦闘の間だけです。');
function whoList(u) {
  const w = WHO[u.id]; if (!w || !mineNow(u)) return null; if ((u.id === 'tanemaki' || u.id === 'noraneko') && (u.been || me.board.includes(u))) return null; if (u.id === 'noraneko') return banned('onplay') ? null : me.board.filter(x => x.id !== 'noraneko' && E.has(x, 'onPlay'));
  if (u.id === 'yakusha') return me.board.filter(x => x !== u && E.BRIEF.some(i => E.hasId(x, i)));
  return me.board.filter(x => x !== u && !x.sp && !(w[0] === 'onPlay' && x.been) && (w[0] ? E.has(x, w[0]) : /「全体攻撃」/.test(D[x.id].text ? D[x.id].text(1, x) : '')));
}
function weakNote(u) {   // 旅の楽師・鍛冶屋の親方
  const w = view === 'shop' && me && (me.board.includes(u) || me.hand.includes(u) || me.shop.includes(u)) ? E.weakOf(me, u) : null;
  return `<p class="tritip">${w ? `今いちばん弱い味方は「${esc(D[w.id].name)}」（攻撃力${kazu(w.atk)}・体力${kazu(w.hp)}）です。` : 'いちばん弱い味方とは、自分以外で攻撃力と体力の合計がいちばん小さい団員のことです。'}${u.id === 'gakushi' ? 'どの味方に追加されるかはくじで決まります。' : ''}</p>`;
}
function whoNote(u) {
  if (u.id === 'gakushi' || u.id === 'oyakata') return weakNote(u);
  const L = whoList(u); if (!L) return ''; const n = [...new Set(L.map(x => D[x.id].name))], w = WHO[u.id][1].replace('2回', u.golden ? '3回' : '2回');
  return `<p class="tritip">${L.length ? `${w}${n.map(x => `「${esc(x)}」`).join('')}です。` : u.id === 'yakusha' ? '今は舞台に戦闘の間だけの効果を持つ味方がいません。' : u.id === 'noraneko' ? '今は舞台に名乗りを持つ味方がいません。' : '今は舞台に当てはまる味方がいません。'}</p>${u.id === 'yakusha' && !banned('captain') && (me.cap === 'dai' || me.cap === 'raiden') ? `<p class="tritip">「${E.CAPTAINS[me.cap].name}」の力で付いた${me.cap === 'dai' ? '体力' : '「護符」'}もずっと残ります。</p>` : ''}`;
}
let twinMsg = '';
/* 控えがいっぱいのとき: 控えのどれを使うかを選んでから受け取る。hold は、雇う・買うために空けたいとき */
let hold = null, waitHide = false;
const nameOf = c => (c.sp ? S[c.sp].name : D[c.id].name);
const holdItem = () => { if (!hold) return null; if (hold.sp) return me.spell === hold.sp ? { sp: hold.sp } : null; return me.shop.find(u => u.uid === hold.uid) || null; };
const asking = () => view === 'shop' && !!me && !me.discover && !discHold && !modal && !sel && !mode && (hold ? !!holdItem() : !!me.wait && !waitHide) && handFull();
const waitName = () => { const c = hold ? holdItem() : me.wait[0]; return c ? nameOf(c) : ''; };
/* 控えの札を今どう使えるか: [ボタンの言葉, 使えるか] */
function useWay(u) {
  if (u.sp) { if (S[u.sp].gate && E.gateDone(me, u.sp)) return ['もう使っています', 0]; return S[u.sp].target ? (me.board.length ? ['相手を選ぶ', 1] : ['相手がいません', 0]) : ['使う', 1]; }
  if (E.canPlay(me, u) && me.board.length < E.boardMax(me)) return ['舞台に出す', 1];
  const j = joinsOf(u).length, b = burnsOf(u).length; return j ? ['合体する', 1] : b ? ['くべる', 1] : ['舞台がいっぱい', 0];
}
/* 控えの団員を売る。ごほうびをもらう前の「極」だけは、もう一度押すまで売らない */
function sellHand(i) {
  const u = me.hand[i]; if (!u || u.sp) return false;
  if (u.reward && sure !== u.uid) { sure = u.uid; toast = `${prizeWay(u)}上のランクの団員を1人もらえます。それでも売るときはもう一度売ってください。`; Sfx.play('error'); return false; }
  sure = null; return doIt(() => E.sellHand(g, me, i), 'sell');
}
/* 控えのアイテムを捨てる（控えがいっぱいのときだけ）。待っていた物があれば、そのまま控えに入る */
const tossHand = i => { const c = me.hand[i]; return !!c && !!c.sp && doIt(() => { const e = E.toss(g, me, i); if (!e) twinMsg = `「${S[c.sp].name}」を捨てました。`; return e; }, 'click'); };
const tossed = () => toast.endsWith('を捨てました。');
const sellBtn = u => `売る <b>${E.sellValue(me, u)}</b>`;
function waitHTML() {
  if (!asking()) return '';
  const n = hold ? 1 : me.wait.length, nm = esc(waitName()), rows = me.hand.map((u, i) => {
    const w = useWay(u); return `<div class="wcell two"><button class="itempick wrow${u.sp ? ' wit' : ''}${w[1] ? '' : ' no'}" data-act="waitUse" data-i="${i}" ${w[1] ? '' : 'disabled'}><span class="ic" ${img(u.sp ? 's' : 'u', u.sp || u.id)}></span><span class="tx"><b class="n${Math.min(8, nameOf(u).length)}">${esc(nameOf(u))}${u.golden ? '<u>極</u>' : ''}</b><span>${u.sp ? esc(say(E.itemText(u.sp, me))) : `攻撃${kazu(u.atk)}・体力${kazu(u.hp)}`}</span></span><em>${w[0]}</em></button>${u.sp ? `<button class="btn small wsell wtoss" data-act="waitToss" data-i="${i}" aria-label="${esc(nameOf(u))}を捨てる">捨てる</button>` : `<button class="btn small wsell" data-act="waitSell" data-i="${i}" aria-label="${esc(nameOf(u))}を売る">${sure === u.uid ? '本当に売る' : sellBtn(u)}</button>`}</div>`; }).join('');
  const got = hold ? holdItem() : me.wait[0], pic = `<span class="ic big" ${img(got.sp ? 's' : 'u', got.sp || got.id)}></span>`;
  return `<div class="veil"><div class="dialog itemdlg waitdlg" role="dialog" aria-label="控えがいっぱいです"><div class="whead">${pic}<div><h2>控えがいっぱいです</h2>
    <p>控えの札を${me.hand.every(u => u.sp) ? '使うか捨てる' : me.hand.some(u => u.sp) ? '使うか売るか捨てる' : '使うか売る'}と、<span class="wh2">「${nm}」${hold ? (hold.sp ? 'を買えます' : 'を雇えます') : n > 1 ? `など${n}枚が順に入ります` : 'が入ります'}。</span></p></div></div>
    <div class="items">${rows}</div>
    <div class="wfoot">${hold ? '<button class="btn" data-act="waitNo">やめる</button>' : `<button class="btn" data-act="waitLater">自分で空きを作る</button><button class="btn" data-act="waitNo">「${nm}」をあきらめる</button>`}</div></div></div>`;
}
/* 空きができたら、待っていた札を入れる。雇う・買う途中だったら、続きをする */
function settleWait() {
  if (view !== 'shop' || !me) return;
  if (me.wait) { const w = me.wait.map(c => c), had = w.length; E.settleHand(g, me); const left = me.wait || [], got = w.filter(c => !left.includes(c)); if (got.length) { if (!toast || tossed()) toast += `${got.map(c => `「${nameOf(c)}」`).join('')}が控えに入りました。`; } if (!me.wait) waitHide = false; else if (left.length > had) waitHide = false; }
  if (hold) { const c = holdItem(); if (!c) hold = null; else if (!handFull()) { const h = hold, t0 = tossed() ? toast : ''; hold = null; if (h.sp) doIt(() => E.buySpell(g, me), 'buy'); else doIt(() => hire(me.shop.findIndex(u => u.uid === h.uid)), 'buy'); toast = t0 + toast; } }
}
/* 雇う・買うとき、控えも舞台もいっぱいなら、使う物を選ぶ画面を出す */
function getOr(fn, h) { if (doIt(fn, 'buy')) return true; if (toast.startsWith('控えがいっぱい')) { hold = h; toast = ''; sel = null; } return false; }
const buyOr = i => { const u = me.shop[i]; return getOr(() => hire(i), { uid: u && u.uid }); }, spellOr = () => getOr(() => E.buySpell(g, me), { sp: me.spell });
function playSay(old, h0, b0, cry) {
  const u = me.board.find(x => !b0.includes(x.uid)), q = L => L.map(x => `「${x}」`).join(''); if (!u) return '';
  if (u.id === 'noraneko' && cry.length) { const s = me.board[me.board.indexOf(u) - 1], k = s && s.id === 'yose' && old[s.uid] ? E.kwNew(s, old[s.uid]) : []; if (k.length) return `${q(k)}を得ました。`; if (!cry.some(i => i === 'kujiya' || i === 'mekiki')) return ''; }
  if (u.id === 'yose') { const k = E.kwNew(u, old[u.uid] || {}); return k.length ? `「${D.yose.name}」が${q(k)}を得ました。` : ''; }
  if (u.id === 'kujiya' || u.id === 'mekiki' || u.id === 'noraneko') { const L = me.hand.concat(me.wait || []).filter(c => !c.sp && !h0.includes(c.uid) && c !== u); return L.length ? `${q(L.map(c => D[c.id].name))}が控えに入りました。` : ''; }
  return '';
}
function doIt(fn, sound) {
  toast = ''; obiSay = ''; me.lastTriple = null; me.fire = []; me.kin = 0; const gold0 = me.gold, d0 = me.discover, h0 = me.hand.map(u => u.uid), b0 = me.board.map(u => u.uid), pw0 = [me.wUp || 0, me.kUp || 0, me.wA || 0, me.kA || 0, me.shopA || 0];
  const m0 = [me.mkA || 0, me.mkH || 0], st0 = E.starPlan(g, me); const was = view === 'shop' ? bondMap() : null, old = {}, cards = view === 'shop' ? grabShop() : {}; unitsOf().forEach(u => { old[u.uid] = Object.assign({}, u); });
  me.cried = []; twinMsg = ''; const err = fn(); if (!err && ln) lnDid(); const fired = (me.fire || []).slice(), cry = me.cried.filter(i => i !== 'noraneko'); delete me.cried; if (!err && twinMsg) toast = twinMsg;
  if (err) { toast = err; Sfx.play('error'); return false; }
  const got = view === 'shop' && sound !== 'buy' && sound !== 'gain' && me.discover && !d0 && !S[me.discover[0]] ? gainSay(old, h0) : ''; if (!me.discover || !d0) discSay = got; if (got) discHold = setTimeout(discOpen, 1700);
  if (!toast && !got && view === 'shop' && (me.shopA || 0) > pw0[4]) toast = `出店の団員がずっと強くなりました。今は${say(shopNow())}です。`;
  { const w = (me.wUp || 0) - pw0[0], k = (me.kUp || 0) - pw0[1], a = (me.wA || 0) - pw0[2], b = (me.kA || 0) - pw0[3]; if (!toast && !got && view === 'shop' && (w > 0 || k > 0 || a > 0 || b > 0)) toast = b > 0 ? `影の力が大きくなりました。今は${shadeNow()}です。` : w > 0 ? `潮の力が${w}大きくなりました。今は${waveNow()}です。` : a > 0 ? `潮の力が大きくなりました。今は${waveNow()}です。` : `影の力が${k}大きくなりました。今は${shadeNow()}です。`; } if (got && !toast) toast = got; if (!toast && view === 'shop') toast = playSay(old, h0, b0, cry); showGain(old, cards, sound === 'spell' || sound === 'skill' ? 50 : 250, sound); if (was) bondUp(was);
  const n0 = me.wait ? me.wait.length : 0; if (n0 > (doIt.n || 0)) waitHide = false; settleWait(); doIt.n = me.wait ? me.wait.length : 0;
  if (sound !== 'sell' && me.gold > gold0) setTimeout(() => Sfx.play('coin'), sound === 'page' ? 620 : 140);
  if (me.lastTriple) triNote();
  else if (sound) { const u = sound === 'place' && me.board.find(x => h0.includes(x.uid)); Sfx.play(u && (u.golden || D[u.id].tier > 3) ? 'place2' : sound, u ? sndAt(tokOf(u.uid)) : undefined); }
  if (!toast && sound === 'place' && !cry.length) toast = nearNote(old, h0);
  if (!toast && fired.length) toast = burnSay(fired, old);
  if (!toast && ((me.mkA || 0) > m0[0] || (me.mkH || 0) > m0[1])) toast = me.kin ? `機巧の力で舞台の機巧${me.kin + 1}人全員の${[(me.mkA || 0) > m0[0] ? '攻撃力' : '', (me.mkH || 0) > m0[1] ? '体力' : ''].filter(Boolean).join('と')}が増えました。「機巧強化」も${mkUp((me.mkA || 0) - m0[0], (me.mkH || 0) - m0[1])}増えました。` : `機巧の力で「機巧強化」も${mkUp((me.mkA || 0) - m0[0], (me.mkH || 0) - m0[1])}増えました。`;
  if (cry.length && !me.lastTriple) toast = crySay(cry) + toast;
  if (!toast && !st0 && !starSaid && (E.starPlan(g, me) || {}).cost) { starSaid = true; toast = '星霊が舞台に出ました。「アイテム強化」を押すと、コイン1枚でアイテムを強くすることができます。'; }
  return true;
}
const crySay = L => [...new Set(L)].map(i => { const n = L.filter(x => x === i).length; return `「${D[i].name}」の名乗りが${n > 1 ? `${n}回` : ''}発動しました。`; }).join('');
function nearNote(old, h0) {   // 置いたあと
  const i = me.board.findIndex(x => h0.includes(x.uid)), t = i < 0 ? '' : nearSay(me.board[i], me.board[i - 1], me.board[i + 1], old); return t ? t.split('\n').join('。') + '。' : '';
}
function bellNote() { if (me.bell && !toast) toast = `スズの力で「${me.bell}」が控えに入りました。`; me.bell = null; }
let mariSeen = 0;   // マリの力の知らせを、言葉で出した回数
function wardNote() {
  const q = me.morn; me.morn = null; wardSoon = []; if (!q || !me.board) return;
  const L = me.board.filter(u => q.u.includes(u.uid)), say = [];
  if (L.length) say.push(`${L.slice(0, 3).map(u => `「${D[u.id].name}」`).join('')}${L.length > 3 ? `ほか${L.length - 3}人` : ''}に「護符」が付与されました。`);
  if (q.w > 0) say.push(`潮の力が${q.w}大きくなりました。今は${waveNow()}です。`);
  if (say.length && !toast) toast = 'ターン開始時の力で、' + say.join('');
  if (q.m) {
    if (!toast && mariSeen < 2 && !guideStep()) { mariSeen++; toast = `マリの力で、出店の団員全員の攻撃力と体力が${q.m}ずつ増えています。`; }
    setTimeout(() => { if (view === 'shop' && !modal) (q.s || []).forEach(id => { const el = tokOf(id); if (el) { const c = center(el); FX.buff(c.x, c.y, c.r.width); popBuff(el, id, { a: q.m, h: q.m, kw: [] }, 0); } }); }, 950);
  }
  wardSoon = L.map(u => u.uid);
  L.forEach(u => setTimeout(() => { if (view !== 'shop' || modal) return; const el = tokOf(u.uid); if (el) { const q = center(el); FX.buff(q.x, q.y, q.r.width, '150,210,255'); popBuff(el, u.uid, { a: 0, h: 0, kw: ['護符'] }, 0); } }, 950));
}
const nightSnd = () => { Sfx.play('night'); if (me.peddler) Sfx.play('merchant', { d: 1.846 }); };
let nightSay = '';   // 夜のはじめのお知らせ
function enterShop() { view = 'shop'; lastGold = 0; if (guideOn && g.turn > 4) guideEnd(); sel = null; mode = null; toast = ''; hold = null; waitHide = false; doIt.n = me.wait ? me.wait.length : 0; lootNote(); if (me.lastTriple && !toast) triNote(); bellNote(); taleNote(); wardNote(); nightSay = toast; banner(`第${g.turn}夜`); }
function act(name, ds) {
  ds = ds || {}; if (ln && !lnAct(name)) return; if (!['mute', 'tune', 'sound'].includes(name)) obiSay = '';
  if (hurry() && !['mute', 'tune', 'sound'].includes(name)) return;
  noteKey = null;
  if (GATE[name]) { const k = GATE[name](ds); if (!Pics.have(k)) { const n = ds.b ? 'click' : name === 'taleCh' && +ds.ch > taleDone() ? '' : 'go'; if (n) Sfx.play(n); Pics.need(k, () => { Sfx.skip(n); act(name, ds); Sfx.skip(''); }); return; } }
  if (name === 'mute') { Sfx.toggle(); Sfx.play('click'); render(); return; }
  if (name === 'tune') { Sfx.toggleTune(); Sfx.play('click'); render(); return; }
  if (name === 'sound') { if (Sfx.muted) { if (!Sfx.tuneOn) Sfx.toggleTune(); Sfx.toggle(); } else if (Sfx.tuneOn) Sfx.toggleTune(); else Sfx.toggle(); Sfx.play('click'); if (view === 'combat') { app.querySelectorAll('.sndbtn').forEach(b => { b.outerHTML = sndBtn(); }); } else render(); return; }
  if (name === 'book') { modal = 'book'; Sfx.play('go'); render(); return; }
  if (name === 'howto') {
    const i = ds.i != null ? +ds.i : 0, from = !!modal && modal.how != null, was = from ? modal.how : -1; if (!from) { tutPut(false); guideOn = false; } if (HOW[i].ln || ds.c) { lnOpen(i, ds.c, from && i < was); return; }   // 実際の画面で練習するページ
    modal = { how: i, still: from }; Sfx.play(ds.b || (from && i < was) ? 'click' : 'go'); render(); Pics.ahead('how'); Pics.ahead('how1');
    const n = document.getElementById('hnext'); if (from && n) n.focus({ preventScroll: true });
    return;
  }
  if (name === 'taleKey') return;
  if (name === 'howStart') { modal = null; if (lvOn) act('lvNext', { y: 1 }); else act('toSelect'); return; }
  if (name === 'rules') {
    const from = modal && modal.rules != null, rp = () => document.getElementById('rpage'), bk = from && ds.ret ? modal.back : null;
    const i = ds.hop ? RULES.findIndex(x => x.t === ds.hop) : bk ? bk.i : ds.i != null ? +ds.i : lastRule;
    const back = from && ds.hop && rp() ? { i: modal.rules, y: rp().scrollTop / rp().scrollHeight } : null;   // 文の中のリンクから来たときだけ、戻る所を覚える
    lastRule = i; modal = { rules: i, still: from, back }; Sfx.play(from && !ds.nx ? 'click' : 'go'); render();
    const t = document.getElementById('rtab' + i); if (from && t) t.focus({ preventScroll: true });
    if (bk) rp().scrollTop = bk.y * rp().scrollHeight; else if (ds.to) kinTo(ds.to);
    return;
  }
  if (name === 'stats') { stOpen(); return; }
  if (name === 'stBack') { view = 'level'; Sfx.play('click'); render(); return; }
  if (name === 'stAsk') { stAsk(); return; }
  if (name === 'stWipe') { stWipe(); return; }
  if (name === 'stWho' || name === 'stTab' || name === 'stF' || name === 'stSort' || name === 'stRank' || name === 'stMore') { stAct(name, ds.v); return; }
  if (name === 'toSelect') { view = 'level'; Sfx.play('go'); if (lvNew && lvRang !== lvNew) { lvRang = lvNew; Sfx.play('unlock', { d: .55 }); } render(); return; }
  if (name === 'toTitle') { view = 'title'; Sfx.play('click'); render(); return; }
  if (name === 'level') {
    const n = document.getElementById('lvn'), no = !lvOpen(ds.k); if (n) { n.innerHTML = no ? `「${E.LEVELS[ds.k].name}」はまだ選ぶことができません。先に「${lvBefore(ds.k)}」で優勝してください。` : LV_NOTE; n.classList.toggle('no', no); }
    if (no) { Sfx.play('click'); const c = app.querySelector(`.lvcard[data-k="${ds.k}"]`); if (c) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); } return; }
    pickLv = ds.k; store.set('edogate-level', pickLv); Sfx.play('pick'); lvMark(); return;
  }
  if (name === 'cards') { pickN = +ds.n; store.set('edogate-cards', String(pickN)); Sfx.play('pick'); lvMark(); return; }
  if (name === 'tut') { tutPut(!tutOn()); if (tutOn() && pickLv !== 'easy') act('level', { k: 'easy' }); else Sfx.play('pick'); tutMark(); return; }   // オンにしたら、「朝飯前」もえらぶ
  if (name === 'coinSet') { const i = ds.i === '1' ? 1 : 0, n = purseFit(pickC[i] + +ds.d); if (n === pickC[i]) return; pickC[i] = n; store.set('edogate-purse', pickC.join('-')); Sfx.play('pick'); purseMark(i); return; }
  if (name === 'lvNext') {   // ds.y: 「あそびかたを見ますか？」に答えたあと
    if (!lvOpen(pickLv)) pickLv = LVS[lvRec]; lvNew = '';
    if (pickLv === 'easy' && !ds.y) { modal = { kiku: 1 }; Sfx.play('go'); render(); const n = document.getElementById('kikuHow'); if (n) n.focus({ preventScroll: true }); Pics.ahead('how0'); Pics.ahead(pickN ? 'bans' : 'caps'); return; }
    lvOn = false; modal = null; level = pickLv; bans = E.drawBans(seed, pickN); view = bans.length ? 'bans' : 'select'; Sfx.play(ds.b ? 'click' : 'go'); render();
    banDrop();
    return;
  }
  if (name === 'kikuHow') { lvOn = true; act('howto', { i: 0 }); return; }
  if (netWait() && !['home', 'homeYes', 'close', 'netLend', 'netSolo', 'netQuit'].includes(name)) return;
  if (name === 'net') { view = 'net'; netv = 'door'; netMsg = ''; netInv = false; Sfx.play('go'); render(); return; }
  if (name === 'netMake') { const n = netName(); N.make(n); netv = 'room'; netMsg = netNote = ''; Sfx.play('go'); render(); return; }
  if (name === 'netJoin') {
    const e = document.getElementById('netCode'), v = (e ? e.value : '').normalize('NFKC').replace(/\D/g, ''); netCodeIn = v; const n = netName(); if (v.length !== 5) { netMsg = '友達から聞いた5けたの数字を入れてください。'; Sfx.play('error'); render(); const q = document.getElementById('netCode'); if (q) q.focus({ preventScroll: true }); return; }
    N.join(v, n); netv = 'room'; netMsg = netNote = ''; Sfx.play('go'); render(); return;
  }
  if (name === 'netHelp') { modal = { netHelp: 1 }; Sfx.play('go'); render(); if (view === 'net') app.classList.add('still'); return; }
  if (name === 'netBack') { Sfx.play('go'); if (!netResume(true)) render(); return; }
  if (name === 'netLevel') { if (!lvOpen(ds.k)) return; Sfx.play('pick'); N.level(ds.k); return; }
  if (name === 'netCoin') { const R = N.C && N.C.room, i = ds.i === '1' ? 1 : 0; if (!R) return; const n = purseFit(R.purse[i] + +ds.d); if (n === R.purse[i]) return; Sfx.play('pick'); N.coin(i, n); return; }
  if (name === 'netCards') { Sfx.play('pick'); N.cards(+ds.n); return; }
  if (name === 'netShare') { Sfx.play('go'); const u = N.link(); navigator.share({ title: 'エドロワ ～江戸中バトルロワイヤル～', text: `エドロワで対戦しよう！合言葉は「${N.C.code}」です。`, url: u }).catch(() => {}); return; }
  if (name === 'netCopy') {
    const u = N.link(), done = ok => { netNote = ok ? 'リンクをコピーしました。友達に貼り付けて送ってください。' : u; if (view === 'net') render(); }; Sfx.play('pick');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(() => done(true), () => done(false)); else done(false); return;
  }
  if (name === 'netOut') { Sfx.play('click'); N.out(+ds.i); return; }
  if (name === 'netLend') { Sfx.play('click'); N.lend(+ds.i); return; }
  if (name === 'netStart') { if (N.start(N.C.room.level)) Sfx.play('go'); return; }
  if (name === 'netLeave') { if (N.C && N.C.host && N.C.room && N.C.room.seats.length > 1) { modal = { out: 1 }; Sfx.play('click'); render(); return; } Sfx.play('click'); N.leave(); netv = 'door'; netMsg = ''; view = 'net'; modal = null; render(); return; }
  if (name === 'netQuit') { Sfx.play('click'); netQuit(); return; }
  if (name === 'netSolo') { modal = null; Sfx.play('go'); if (N.solo()) { toast = ''; netBar(); render(); } return; }
  if (name === 'story') { hideTip(); modal = null; tale = null; g = null; me = null; view = 'story'; Sfx.play(ds.b ? 'click' : 'go'); render(); return; }
  if (name === 'taleCode') { modal = { code: 1 }; Sfx.play('go'); render(); const n = document.getElementById('taleWord'); if (n) n.focus({ preventScroll: true }); return; }
  if (name === 'taleWord') {
    const n = document.getElementById('taleWord'), w = n ? plainWord(n.value) : '', k = TL.chapters.findIndex(c => c.word === w);
    if (k < 0) { const m = document.getElementById('codeMsg'); if (m) m.textContent = w ? 'この合言葉は見つかりませんでした。もう一度確認してください。' : '合言葉を入れてください。'; Sfx.play('error'); if (n) n.focus({ preventScroll: true }); return; }
    if (k + 1 > taleDone()) { taleRec.done = k + 1; taleSave(); } modal = null; Sfx.play('unlock'); render(); return;
  }
  if (name === 'taleZero') { Sfx.play('go'); sceneGo(0, 'open', 1); return; }
  if (name === 'taleCh') { const ch = +ds.ch; if (ch > taleDone()) return; Sfx.play('go'); if (ch === 0 && !taleDone() && !taleRec.zero) sceneGo(0, 'open'); else sceneGo(ch, 'before'); return; }
  if (name === 'sceneNext') {
    if (view !== 'scene') return; if (typing) { clearInterval(typing); typing = null; const p = document.getElementById('sayT'); if (p) { p.innerHTML = sayHTML(sceneLines()[tale.i]); sayLay(p); } return; }
    if (tale.i + 1 < sceneLines().length) { tale.i++; Sfx.play('page'); render(); typeOut(); } else sceneEnd(); return;
  }
  if (name === 'sceneSkip') { if (view !== 'scene') return; if (tale.part === 'open' && !tale.back) tale.part = 'before'; sceneEnd(); return; }
  if (name === 'taleCap') { talePick.cap = taleRec.cap = ds.cap; taleSave(); Sfx.play('pick'); render(); return; }
  if (name === 'taleGift') { talePick.gift = taleRec.gift = ds.k; taleSave(); Sfx.play('pick'); render(); return; }
  if (name === 'taleRetry') { const c = g.tale.ch; g = null; me = null; taleReady(c); Sfx.play('go'); return; }
  if (name === 'taleGo') {
    if (view !== 'prep') return; const q = talePick; seed = (seed * 1103515245 + 12345) | 0; bans = []; level = null;
    g = E.newGame(seed, q.cap, { tale: { ch: q.ch, gift: q.gift, cheer: cheerOf(q.ch) } }); kept = []; keptSeen = 0; ME = 0; netOn = false; me = g.players[0]; seen = {}; report = null; man = null; starSaid = false; logStart(2); tutGo(tutNew());
    E.startTurn(g); enterShop(); Sfx.play('go'); Sfx.play('begin'); render(); return;
  }
  if (name === 'land') { if (!g || !g.tale) return; hideTip(); modal = { land: 1 }; Sfx.play('go'); render(); return; }
  if (name === 'lvBack') { if (netCaps() || (view !== 'select' && view !== 'bans')) return; view = 'level'; Sfx.play('click'); render(); return; }
  if (name === 'toCaps') { view = 'select'; Sfx.play('go'); render(); return; }
  if (name === 'bans') { modal = { bans: 1 }; Sfx.play('go'); render(); return; }
  if (name === 'peek') { modal = { peek: +ds.i }; Sfx.play('go'); render(); return; }
  if (name === 'close') { if (lvOn && modal && !modal.kiku) { modal = null; act('lvNext', { y: 1, b: 1 }); return; } if (modal) Sfx.play('click'); modal = null; render(); if (newV) setTimeout(toNew, 0); return; }
  if (name === 'kin') { Sfx.play('pick'); kinTo(ds.kin); return; }
  if (name === 'menu') { hideTip(); sel = null; mode = null; modal = { menu: 1 }; Sfx.play('go'); render(); return; }
  if (name === 'home') { if (!g) return; hideTip(); sel = null; mode = null; modal = { home: 1 }; Sfx.play('click'); render(); const n = document.getElementById('homeNo'); if (n) n.focus({ preventScroll: true }); return; }
  if (name === 'homeYes' && netOn) { Sfx.play('click'); netQuit(); return; }
  if (name === 'homeYes') { if (!modal || !modal.home) return; modal = null; sel = null; mode = null; toast = ''; playToken++; man = null; gate = null; FX.clear(); UG.clear(); act('again', { b: 1 }); return; }
  if (name === 'burnYes') { if (!modal || !modal.burn) return; const i = me.hand.findIndex(u => u.uid === modal.burn), to = modal.to; modal = null; sel = null; mode = null; if (i >= 0) doBurn('hand', i, to, 1); render(); return; }
  if (name === 'star' && modal) return;
  if (modal) return;
  if (name === 'guideOff') { guideEnd(); tutPut(false); toast = 'チュートリアルをオフにしました。難易度を選ぶ画面でオンに戻すことができます。'; Sfx.play('click'); render(); return; }
  if (name === 'guideOk') { guideOk[ds.k] = 1; if (ds.k === 'three') guideEnd(); Sfx.play('click'); render(); return; }
  if (name === 'start' && netCaps()) { N.cap(ds.cap); Sfx.play('go'); netDraw(); return; }
  if (name === 'start') {
    g = E.newGame(seed, ds.cap, { bans: bans, level: level || 'easy', purse: pickC }); kept = []; keptSeen = 0; ME = 0; netOn = false; me = g.players[0]; seen = {}; report = null; man = null; starSaid = false; logStart(0); tutGo(g.level === 'easy' && tutOn());
    E.startTurn(g); enterShop(); Sfx.play('go'); Sfx.play('begin');
  } else if (name === 'again' && netOn) {
    const c = N.C; if (!c || c.solo) { netQuit(); return; } if (c.gone) { N.leave(); N.H.stop('closed'); return; }
    N.back(); netClear(); netOn = false; ME = 0; g = null; me = null; view = 'net'; netv = 'room'; netNote = ''; Sfx.play('click');
  } else if (name === 'again' && g && g.tale) {
    act('story', ds); return;
  } else if (name === 'again') {
    seed = (seed * 1103515245 + 12345) | 0; g = null; me = null; view = 'title'; Sfx.play(ds.b ? 'click' : 'go'); setTimeout(toNew, 0);
  } else if (view === 'shop') {
    if (discHold) { discOpen(); return; }
    if (me.discover && name !== 'pick') return;
    if (name === 'waitUse') {
      if (!asking()) return; const i = +ds.i, u = me.hand[i], w = u && useWay(u); if (!w || !w[1]) return;
      if (u.sp && !S[u.sp].target) useSpell(i, null);
      else if (!u.sp && me.board.length < E.boardMax(me)) doIt(() => E.play(g, me, i, me.board.length), 'place');
      else { sel = u.uid; mode = !u.sp && !joinsOf(u).length ? 'burn' : null; Sfx.play('pick'); }
      render(); return;
    }
    if (name === 'waitSell') { if (asking()) sellHand(+ds.i); render(); return; }
    if (name === 'waitToss') { if (asking()) tossHand(+ds.i); render(); return; }
    if (name === 'waitLater') { waitHide = true; toast = '受け取り待ちの札は、控えに空きができると入ります。'; Sfx.play('click'); render(); return; }
    if (name === 'waitOpen') { waitHide = false; sel = null; mode = null; toast = ''; Sfx.play('go'); render(); return; }
    if (name === 'waitNo') { if (!asking()) return; const nm = waitName(); if (hold) hold = null; else { E.refuse(g, me, 0); doIt.n = me.wait ? me.wait.length : 0; toast = `「${nm}」をあきらめました。`; } Sfx.play('click'); render(); return; }
    if (asking() && !['menu', 'home'].includes(name)) return;
    const s = selItem();
    if (name === 'cancel') { mode = null; sel = null; Sfx.play('click'); }
    else if (name === 'buy') { if (handFull() && me.board.length < E.boardMax(me)) buyToStage(+ds.i, me.board.length); else buyOr(+ds.i); sel = null; }
    else if (name === 'buySpell') { if (handFull() && !S[me.spell].target) buyUse(null); else spellOr(); sel = null; }
    else if (name === 'keepSpell') { spellOr(); sel = null; }
    else if (name === 'playSel' && s && s.zone === 'hand') { doIt(() => E.play(g, me, s.i, me.board.length), 'place'); sel = null; }
    else if (name === 'castSel' && s && s.zone === 'hand') { useSpell(s.i, null); sel = null; }
    else if (name === 'sellSel' && s && s.zone === 'hand') { if (sellHand(s.i) || sure !== s.item.uid) sel = null; }
    else if (name === 'tossSel' && s && s.zone === 'hand') { tossHand(s.i); sel = null; }
    else if (name === 'sellSel' && s && s.zone === 'board') { doIt(() => E.sell(g, me, s.i), 'sell'); sel = null; }
    else if (name === 'join' && s && s.zone === 'board') { mode = 'join'; Sfx.play('pick'); }
    else if (name === 'toHand' && s && s.zone === 'board') { doBack(s.i); sel = null; }
    else if (name === 'swap' && swapsOf(s).length) { mode = 'swap'; hideTip(); Sfx.play('pick'); }
    else if (name === 'burn' && s && burnsOf(s.item).length) { mode = 'burn'; hideTip(); Sfx.play('pick'); }
    else if (name === 'moveL' && s && s.zone === 'board') doIt(() => E.move(g, me, s.i, s.i - 1), 'pick');
    else if (name === 'moveR' && s && s.zone === 'board') doIt(() => E.move(g, me, s.i, s.i + 1), 'pick');
    else if (name === 'up') { if (doIt(() => E.levelUp(g, me), 'level')) setTimeout(() => { const el = app.querySelector('.rk'); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width); el.classList.add('pulse'); } }, 30); }
    else if (name === 'reroll') { doIt(() => { const err = E.reroll(g, me); if (!err && rec) rec.e++; return err; }, 'reroll'); sel = null; }
    else if (name === 'star') {
      const s = E.starPlan(g, me);
      if (doIt(() => E.starUp(g, me), 'star')) { toast = `アイテムで上がる攻撃力と体力がずっと${s.pct}%増えました（${s.smith ? `うちハガネの力で+${s.smith}%。` : ''}合わせて+${me.itemUp}%）。`; setTimeout(() => { const el = view === 'shop' && (s.uid ? tokOf(s.uid) : document.getElementById('capMe')); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width); pop(el, `強化\n+${s.pct}%`, 'buff keep'); } }, 60); }
    }
    else if (name === 'way') {
      const m = !isMan(); if (ln) ln.man = m; else { store.set('edogate-way', m ? 'manual' : 'auto'); isMan.v = m; } Sfx.play('click'); sel = null; mode = null; hideTip();
      toast = m ? 'マニュアルにしました。好きな相手を選んで攻撃できます。' : '自動にしました。攻撃する相手が自動で決まります。';
      setTimeout(() => { const b = app.querySelector('.waysw'); if (b) { b.classList.toggle('man', !m); void b.offsetWidth; b.classList.toggle('man', m); } }, 0);   // つまみをすべらせる
    }
    else if (name === 'freeze') { E.toggleFreeze(g, me); Sfx.play('freeze'); }
    else if (name === 'skill') {
      const sk = E.CAPTAINS[me.cap].skill;
      if (sk && sk.target) { mode = mode === 'skill' ? null : 'skill'; sel = null; Sfx.play('pick'); }
      else withFx(() => E.useSkill(g, me), 'skill');
    }
    else if (name === 'pick') doIt(() => E.pickDiscover(g, me, +ds.i), 'gain');
    else if (name === 'go') {
      hideTip(); sel = null; mode = null; toast = '';
      if (me.wait) { E.settleHand(g, me); if (me.wait) { waitHide = false; Sfx.play('error'); render(); return; } }   // 受け取り待ちを決めてから戦う
      Sfx.play('go'); goFight(!netOn && isMan() && me.board.length > 0);   // 団員がいなければ、選ぶ攻撃がない
      return;
    }
  } else if (view === 'combat') {
    if (name === 'speed') { speed = +ds.v; app.querySelectorAll('[data-act="speed"]').forEach(b => b.classList.toggle('on', +b.dataset.v === speed)); Sfx.play('click'); return; }
    if (name === 'gate') { if (gate) { Sfx.play('click'); gate(); } return; }
    if (name === 'skip') { skip = true; if (gate) gate(); else if (man && man.ask) man.done('auto'); else if (wake) wake(); return; }
    if (name === 'toAuto') { if (man && man.ask) { Sfx.play('click'); man.done('auto'); } return; }
    if (name === 'hit') { if (man && man.ask && man.sel) man.done(man.sel); return; }
    if (name === 'next' && combatDone) {
      playToken++; fxLayer.innerHTML = ''; FX.clear(); UG.clear(); lastBoards = null;
      if (netOn) { const c = N.C; if (!c || !c.S) { netQuit(); return; } if (c.over) netOver(); else if (!me.alive) netWatch(); else { netShop(); showKept(); nightSnd(); } if (c.gone && !c.solo && !c.over) { modal = { bye: 1 }; netBar(); } render(); return; }
      if ((!me.alive || g.over) && g.tale) { g.tale.out = g.turn; E.finishGame(g); taleWon(); logEnd(); if (me.place === 1) { Sfx.play('champ'); fires(); sceneGo(g.tale.ch, 'after'); return; } view = 'over'; Sfx.play('over'); }
      else if (!me.alive || g.over) { E.finishGame(g); lvClear(); logEnd(); view = 'over'; Sfx.play(me.place === 1 ? 'champ' : 'over'); if (me.place === 1) fires(); }
      else { E.startTurn(g); enterShop(); showKept(); nightSnd(); }
    } else return;
  }
  render();
}

function clickToken(zone, uid) {
  if (hurry()) return; if (ln && !lnTok(zone, uid)) return;
  noteKey = null;
  if (discHold) { discOpen(); return; }
  if (view !== 'shop' || me.discover || modal || asking() || netWait()) return;
  if (mode === 'swap') {
    const s = selItem(), hit = swapsOf(s).includes(uid);
    if (hit) { mode = null; sel = null; if (s.zone === 'board') doSwap(s.i, me.hand.findIndex(u => u.uid === uid)); else doSwap(me.board.findIndex(u => u.uid === uid), s.i); }
    if (hit || (s && zone === (s.zone === 'board' ? 'hand' : 'board'))) { render(); return; }   // 光っていない札を押しても、選び直しにしない
  }
  if (zone === 'board') {
    if (mode === 'skill') { const i0 = me.itemUp || 0, t = me.board.find(u => u.uid === uid), a0 = t ? [t.atk, t.hp] : null; withFx(() => E.useSkill(g, me, uid), 'skill'); mode = null; const up = (me.itemUp || 0) - i0; if (up > 0 && t) toast = `「${D[t.id].name}」に${say(`+${t.atk - a0[0]}/+${t.hp - a0[1]}`)}が加わりました。アイテム強化も${up}%増えました（合わせて+${me.itemUp}%）。`; render(); return; }
    const s = selItem();
    if (mode === 'burn') { if (s && burnsOf(s.item).includes(uid)) { mode = null; doBurn(s.zone, s.i, uid); sel = null; } render(); return; }
    if (mode === 'join' && s && joinsOf(s.item).includes(uid)) { mode = null; doJoin(() => E.mergeBoard(g, me, s.i, uid), uid); sel = null; render(); return; }
    if (s && s.zone === 'hand' && joinsOf(s.item).includes(uid)) { doJoin(() => E.merge(g, me, s.i, uid), uid); sel = null; render(); return; }
    if (s && s.zone === 'hand' && s.item.sp && S[s.item.sp].target) { useSpell(s.i, uid); sel = null; render(); return; }
    if (s && s.zone === 'spell' && handFull() && S[me.spell].target && me.gold >= S[me.spell].cost) { buyUse(uid); sel = null; render(); return; }
  }
  mode = null; toast = '';
  sel = sel === uid ? null : uid;
  Sfx.play('pick'); render();
}

const withFx = (fn, sound) => doIt(fn, sound);
/* 双子星の姉妹が働いたら、文で出す */
function twinSay(sid, fn) { const n = sid ? E.twiceOf(me, sid) : 1, r = fn(); if (!r && n > 1) twinMsg = `「${D.futago.name}」の力で「${S[sid].name}」が${n}回働きました。`; return r; }
const noGuard = (sp, uid) => { const t = ['kinotate', 'kubiwa'].includes(sp) && me.board.find(u => u.uid === uid); return t && !t.guard ? () => { if (!toast) toast = `「${D[t.id].name}」は${E.noWhy(t)}「かばう」は付与されませんでした。体力は増えました。`; } : () => {}; };
const useSpell = (i, uid) => { const sp = me.hand[i] && me.hand[i].sp, ok = withFx(() => twinSay(sp, () => E.cast(g, me, i, uid)), 'spell'); if (ok) { noGuard(sp, uid)(); guideOk.spell = true; logAdd('i', sp); } return ok; };   // 使えたら、使い方の案内はもう出さない

const buyUse = uid => { const sp = me.spell, ok = withFx(() => twinSay(sp, () => E.buyCast(g, me, uid)), 'spell'); if (ok) { noGuard(sp, uid)(); guideOk.spell = true; logAdd('i', sp); } return ok; };   // 控えに入れずに、買ってそのまま使う
function buyToStage(i, idx) {   // 雇って、そのまま舞台に出す。3人そろって「極」になったときは控えに入る
  const uid = me.shop[i] && me.shop[i].uid;
  if (!doIt(() => hire(i, true), 'buy')) return;
  const hi = me.hand.findIndex(u => u.uid === uid); if (hi < 0) return;
  if (me.board.length < E.boardMax(me)) { const keep = toast; if (!E.canPlay(me, me.hand[hi])) { toast = '禁止カード「同じ種族」のため控えに入りました。'; return; } doIt(() => E.play(g, me, hi, idx), 'place'); if (keep && !toast) toast = keep; }
  else if (!toast) toast = `舞台が${E.boardMax(me)}人でいっぱいなので控えに入りました。`;
}

/* 舞台の団員を控えへ戻す・控えの団員と入れ替える */
const onceWord = u => { const a = /(^|。)名乗り: /.test(D[u.id].text ? D[u.id].text(1, u) : '') && !banned('onplay'), b = E.isC(u, 'hoshi'); return a && b ? '「名乗り」と星霊の力' : a ? '「名乗り」' : b ? '星霊の力' : ''; };   // 舞台に出したときだけ働く力
function doBack(i) {
  const u = me.board[i]; if (!u || !doIt(() => E.toHand(g, me, i), 'place')) return false;
  if (!toast) toast = `「${D[u.id].name}」を控えに戻しました。${onceWord(u) ? `もう一度出しても${onceWord(u)}は働きません。` : ''}`;
  return true;
}
function doSwap(i, h) {
  const a = me.board[i], b = me.hand[h]; if (!a || !b || !doIt(() => E.swapHand(g, me, i, h), 'place')) return false;
  if (!toast) toast = `「${D[a.id].name}」を控えに戻し、「${D[b.id].name}」を舞台に出しました。`;
  return true;
}
function beenNote(u) { const w = u.been && view === 'shop' && me && me.hand.includes(u) ? onceWord(u) : ''; return w ? `<p class="nope">一度舞台に出したので、${w}はもう働きません。</p>` : ''; }

const lostKw = (f, to, no) => { const t = me.board.find(u => u.uid === to), L = f && t && D[t.id].clan !== 'all' ? E.KW.filter(k => f[k] && k !== no && !t[k]) : []; return L.length ? `技能がいっぱいなので${L.map(k => `「${E.KEYWORDS[k].name}」`).join('')}は引き継げませんでした。` : ''; };   // いっぱいで移らなかった技能
function doJoin(fn, to) {   // 機巧を重ねて1体にする
  const old = me.board.concat(me.hand); if (!doIt(fn, 'join')) return;
  const t = me.board.find(u => u.uid === to), f = old.find(u => u.uid !== to && !me.board.concat(me.hand).includes(u)); if (t && !toast) toast = `合体しました。「${D[t.id].name}」は攻撃力${kazu(t.atk)}・体力${kazu(t.hp)}になりました。${lostKw(f, to)}`;
  guideOk.join = 1;
  setTimeout(() => { const el = tokOf(to); if (el) { const q = center(el); FX.gold(q.x, q.y, q.r.width); quake(false); } }, 60);
}
let burnAt = 0;
function askBurn(i, to) {   // 控えからくべる前の確認。描き直すのは、呼んだ側
  const u = me.hand[i]; if (!u || !me.board.some(x => x.uid === to)) return;
  modal = { burn: u.uid, to: to }; burnAt = performance.now(); hideTip(); Sfx.play('pick'); setTimeout(() => { const n = document.getElementById('burnYes'); if (n) n.focus({ preventScroll: true }); }, 0);
}
function burnAskHTML() {
  const i = me.hand.findIndex(u => u.uid === modal.burn), u = me.hand[i], t = me.board.find(x => x.uid === modal.to), r = u && t && E.tryDrop(g, me, 'hand', i, t.uid, 'feed'); if (!r) return '';
  const kw = E.KW.concat(E.SUPS).filter(k => r[k] && !t[k]), nm = L => L.filter(k => !L.some(q => E.SUP[k] === q)).map(k => `「${E.kwName(r, E.KW.includes(k) ? k : E.KW.find(q => E.SUP[q] === k))}」`).join('');
  return `<div class="veil" data-act="close"><div class="dialog homedlg burndlg" role="alertdialog" aria-label="くべる確認"><h2>本当にくべますか？</h2>
      <p><span class="nw">「${esc(D[u.id].name)}」を</span><wbr><span class="nw">「${esc(D[t.id].name)}」に</span><wbr><span class="nw">くべます。</span></p><p class="bnum"><span class="nw">攻撃力${kazu(t.atk)}→<b>${kazu(r.atk)}</b></span> <span class="nw">体力${kazu(t.hp)}→<b>${kazu(r.hp)}</b></span></p>${kw.length ? `<p>${nm(kw)}も付与されます。</p>` : ''}
      <div class="homebtns"><button class="btn primary" data-act="burnYes" id="burnYes">くべる</button><button class="btn" data-act="close">やめる</button></div></div></div>`;
}
function doBurn(zone, i, to, ok) {
  if (zone === 'hand' && !ok) { askBurn(i, to); return; }
  const f = (zone === 'hand' ? me.hand : me.board)[i]; if (!doIt(() => E.feed(g, me, zone, i, to), 'page')) return; guideOk.burn = 1;
  const no = lostKw(f, to, 'guard'); if (no && toast) toast += no;
}   // 団員を燃やして、舞台の焔族に強さを渡す
function buyBurn(i, to) {   // 雇って、そのままくべる
  const uid = me.shop[i] && me.shop[i].uid;
  if (!doIt(() => hire(i, true, true), 'buy')) return;
  const hi = me.hand.findIndex(u => u.uid === uid); if (hi >= 0) doBurn('hand', hi, to, 1);
}
function buyJoin(i, to) {   // 雇って、そのまま舞台の機巧に重ねる
  const uid = me.shop[i] && me.shop[i].uid;
  if (!doIt(() => hire(i, true, true), 'buy')) return;
  const hi = me.hand.findIndex(u => u.uid === uid); if (hi >= 0) doJoin(() => E.merge(g, me, hi, to), to);
}

/* ---------- 引っぱって置く ---------- */
let drag = null;
function zoneAt(x, y) {
  const inside = id => { const el = document.getElementById(id); if (!el) return false; const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  if (inside('stage')) return 'stage';
  if (inside('stall')) return 'stall';
  const dk = app.querySelector('.deck'); if (dk) { const r = dk.getBoundingClientRect(); if (y >= r.top) return 'deck'; }
  return null;
}
function boardToks() { return Array.from(document.querySelectorAll('#boardRow .tok')).filter(el => !(drag && drag.zone === 'board' && el.dataset.uid === drag.uid)); }
/* 指やマウスを離すとどこに入るか。舞台の団員は、出店に入らないかぎり並び替えとして扱う */
function dropZone(d, x, y) {
  const z = zoneAt(x, y);
  if (d.zone === 'board') { if (z === 'stall') return z; if (z !== 'deck') return 'stage'; const r = app.querySelector('.deck').getBoundingClientRect(); return y > r.top + Math.min(r.height, d.tw * 1.6) * .1 ? 'deck' : 'stage'; }   // 並べ替えのときに少し下がっただけでは、控えに戻さない
  if (z) return z;
  const st = document.getElementById('stage').getBoundingClientRect(), sl = document.getElementById('stall').getBoundingClientRect();
  return x >= st.left && x <= st.right && y < st.top && y > (sl.bottom + st.top) / 2 ? 'stage' : null;
}
/* 置き場所は、引っぱり始めたときの並びから1度だけ計算する。よけて動いている最中の札は測らない */
function layBoard(d) {
  const row = document.getElementById('boardRow'), r = row.getBoundingClientRect(), els = Array.from(row.querySelectorAll('.tok'));
  d.rest = els.filter(el => el.dataset.uid !== d.uid);
  d.tw = els.length ? parseFloat(getComputedStyle(els[0]).width) : 0;
  const cs = getComputedStyle(row); d.wrap = cs.display === 'grid';   // 縦長の画面は4人ずつ2列
  d.pitch = d.wrap ? d.tw * 1.1 : d.tw + (parseFloat(cs.columnGap) || 0); d.lane = d.tw * 1.5 + (parseFloat(cs.rowGap) || 0);
  d.mx = r.left + r.width / 2; d.my = r.top + r.height / 2;
  d.home = new Map(els.map((el, i) => [el, slotAt(d, i, els.length)]));
}
function slotAt(d, i, n) {   // n人並ぶときの、i番目の札の中心
  const two = d.wrap && n > 4, back = two && i >= 4, k = two ? (back ? n - 4 : 4) : n;
  return [d.mx + ((back ? i - 4 : i) - (k - 1) / 2 - (back && isPort() && E.starPlan(g, me) ? .5 : 0)) * d.pitch, d.my + (two ? (back ? .5 : -.5) * d.lane : 0)];
}
const ghostX = (d, x) => x + (d.w / 2 - d.ox) * GROW, ghostY = (d, y) => y + (d.h / 2 - d.oy) * GROW;   // 引っぱっている札の中心
function dropIndex(d, x, y) {
  const n = d.rest.length + 1; if (!d.pitch) return 0;
  const far = i => { const p = slotAt(d, i, n); return Math.hypot(x - p[0], d.wrap && n > 4 ? y - p[1] : 0); };
  let b = 0; for (let i = 1; i < n; i++) if (far(i) < far(b)) b = i;
  return d.idx != null && d.idx < n && far(d.idx) < far(b) + d.pitch * .12 ? d.idx : b;   // 境目で行ったり来たりさせない
}
function openSlot(d, idx) {
  if (d.idx === idx) return;
  d.idx = idx; const n = d.rest.length + (idx == null ? 0 : 1);
  d.rest.forEach((el, j) => { const p = slotAt(d, idx == null || j < idx ? j : j + 1, n), h = d.home.get(el), dx = p[0] - h[0], dy = p[1] - h[1]; el.style.translate = Math.abs(dx) + Math.abs(dy) < .5 ? '' : `${dx}px ${dy}px`; });
  d.mark.hidden = idx == null || !d.tw;
  if (idx != null) { const p = slotAt(d, idx, n); d.mark.style.width = d.tw + 'px'; d.mark.style.height = d.tw * 1.5 + 'px'; d.mark.style.left = p[0] + 'px'; d.mark.style.top = p[1] + 'px'; }
}
/* アイテムを使う相手。指の下の団員を先に、なければ札の中心にいちばん近い団員を選ぶ */
function aimTok(d, x, y) {
  const under = boardToks().find(el => { const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (under) return under;
  const gx = ghostX(d, x), gy = ghostY(d, y); let b = null, m = 1e9;
  boardToks().forEach(el => { const r = el.getBoundingClientRect(), dx = Math.abs(r.left + r.width / 2 - gx), k = Math.hypot(dx, d.wrap ? r.top + r.height / 2 - gy : 0); if (k < m && dx < r.width * .9) { m = k; b = el; } }); return b;
}
/* 重ねると合体する機巧。札のまん中に重ねたときだけ選び、札と札の間なら並べる */
function aimJoin(d, x, y) {
  if (!d.join || !d.join.length) return null;
  const only = me.board.length >= E.boardMax(me) || !E.canPlay(me, d.item); let b = null, m = 1e9;
  d.join.forEach(uid => { const el = d.rest.find(q => q.dataset.uid === uid), h = el && d.home.get(el); if (!h) return; const dx = Math.abs(x - h[0]), dy = Math.abs(y - h[1]), k = Math.hypot(dx, dy); if (dx < d.pitch * (only ? .6 : .3) && dy < d.tw * (only ? 1.2 : .8) && k < m) { m = k; b = el; } });
  return b;
}
const DWELL = 320;
function layHand(d) { d.hd = Array.from(document.querySelectorAll('#handRow .tok')).map(el => { const r = el.getBoundingClientRect(); return { el: el, uid: el.dataset.uid, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }); }
function aimHand(d, x, y) {   // 舞台から: 指の下にある、控えの団員
  let b = null, m = 1e9; d.hd.forEach(q => { const dx = Math.abs(x - q.x); if (dx < q.w * .5 && Math.abs(y - q.y) < q.h * .62 && dx < m) { m = dx; b = q; } });
  const el = b && swapsOf({ zone: 'board', item: d.item }).includes(b.uid) ? b.el : null;
  if (el !== d.hEl) { d.hEl = el; d.hAt = performance.now(); clearTimeout(d.hT); if (el) d.hT = setTimeout(() => { if (drag === d && d.on) moveDrag({ clientX: d.px, clientY: d.py }); }, DWELL + 20); }
  return el && (!E.handRoom(me) || performance.now() - d.hAt >= DWELL) ? el : null;
}
function aimSwap(d, x, y) {   // 控えから: いっぱいの舞台で、重ねた団員。合体・くべるができる相手は、そちらを先にする
  if (d.zone !== 'hand' || d.kind !== 'unit' || d.still || me.board.length < E.boardMax(me)) return null;
  const L = swapsOf({ zone: 'hand', item: d.item }); let b = null, m = 1e9;
  d.rest.forEach(el => { const uid = el.dataset.uid, h = d.home.get(el); if (!L.includes(uid) || d.join.includes(uid) || d.burn.includes(uid)) return; const dx = Math.abs(x - h[0]), dy = Math.abs(y - h[1]), k = Math.hypot(dx, dy); if (dx < d.pitch * .5 && dy < d.tw * .95 && k < m) { m = k; b = el; } });
  return b;
}
const swapAim = (d, z, x, y) => (d.zone === 'board' ? (z === 'deck' ? aimHand(d, x, y) : (d.hEl = null)) : z === 'stage' ? aimSwap(d, ghostX(d, x), ghostY(d, y)) : null);
function showSwap(d, z) {
  const el = swapAim(d, z, d.px, d.py), down = d.zone === 'board' && z === 'deck', room = E.handRoom(me), hr = document.getElementById('handRow');
  if (d.sw !== el) { if (d.sw) d.sw.classList.remove('join'); d.sw = el; if (el) el.classList.add('join'); }
  if (d.zone === 'board' && hr) hr.classList.toggle('hot', down && room && !el);
  d.sm.hidden = !el;
  if (el) { const r = d.zone === 'board' ? d.hd.find(q => q.el === el) : { x: d.home.get(el)[0], y: d.home.get(el)[1] + d.tw * .12 }; d.sm.style.left = r.x + 'px'; d.sm.style.top = (d.zone === 'board' ? r.y - r.h * .52 : r.y) + 'px'; }
  const L = d.zone === 'board' ? me.hand : me.board, i = el ? L.findIndex(u => u.uid === el.dataset.uid) : -1, nm = i >= 0 ? D[L[i].id].name : '', w = d.hEl && !el ? L.find(u => u.uid === d.hEl.dataset.uid) : null;
  if (el) { const n = d.zone === 'hand' ? nearSay(d.item, me.board[i - 1], me.board[i + 1]) : ''; tipSet(d, `離すと「${nm}」と入れ替わります${n ? '\n' + n : ''}`); }
  else if (down) tipSet(d, room ? `離すと控えに戻ります${w ? `\n少し待つと「${D[w.id].name}」と入れ替わります` : ''}` : swapsOf({ zone: 'board', item: d.item }).length ? '控えがいっぱいです。控えの団員に重ねると入れ替わります' : '控えがいっぱいなので戻すことができません');
  else if (d.zone === 'board') tipSet(d, '');
}
/* 「炭」は、団員が動かないので、重ねたらすぐくべられる。指の下の焔族を先に、なければ札の中心にいちばん近い焔族 */
function aimCoal(d, x, y) {
  let b = null, m = 1e9;
  d.burn.forEach(uid => {
    const el = d.rest.find(q => q.dataset.uid === uid), h = el && d.home.get(el); if (!h) return;
    const on = Math.abs(d.px - h[0]) <= d.tw * .5 && Math.abs(d.py - h[1]) <= d.tw * .75, dx = Math.abs(x - h[0]), dy = Math.abs(y - h[1]), k = on ? -1 : Math.hypot(dx, dy);
    if ((on || (dx < d.tw * .5 && dy < d.tw * .9)) && k < m) { m = k; b = el; }
  });
  return b;
}
/* 「炭」を並べる場所。団員は動かさず、入る所に線だけを出す */
function gapOf(d, x, y) {
  let b = { i: 0 }, m = 1e9;
  d.rest.forEach((el, j) => { const h = d.home.get(el); [-1, 1].forEach(s => { const px = h[0] + s * d.pitch / 2, k = Math.hypot(x - px, d.wrap ? y - h[1] : 0); if (k < m - .5) { m = k; b = { i: j + (s > 0 ? 1 : 0), x: px, y: h[1] }; } }); });
  return b;
}
function showGap(d, q) { d.mark.hidden = !q || !d.tw; d.mark.classList.add('gap'); if (q) { d.mark.style.height = d.tw * 1.5 + 'px'; d.mark.style.left = q.x + 'px'; d.mark.style.top = q.y + 'px'; } }
function aimBurn(d, x, y) {
  if (!d.burn || !d.burn.length) return null;
  if (d.still) return aimCoal(d, x, y);
  let b = null, m = 1e9; d.burn.forEach(uid => { const el = d.rest.find(q => q.dataset.uid === uid), h = el && d.home.get(el); if (!h) return; const dx = Math.abs(x - h[0]), dy = Math.abs(y - h[1]), k = Math.hypot(dx, dy); if (dx < d.pitch * .36 && dy < d.tw * .75 && k < m) { m = k; b = el; } });
  if (b !== d.bEl) { d.bEl = b; d.bAt = performance.now(); clearTimeout(d.bT); if (b) d.bT = setTimeout(() => { if (drag === d && d.on) moveDrag({ clientX: d.px, clientY: d.py }); }, DWELL + 20); }
  return b && performance.now() - d.bAt >= DWELL ? b : null;
}
function showJoin(d, el, burn) {
  d.jm.hidden = !el; if (d.over === el) return; d.over = el; d.jm.classList.toggle('burn', !!burn);
  if (el) { const t = me.board.find(u => u.uid === el.dataset.uid), h = d.home.get(el); el.classList.add('join'); const bp = E.tryDrop(g, me, d.zone, (d.zone === 'board' ? me.board : d.zone === 'shop' ? me.shop : me.hand).indexOf(d.item), t.uid, burn ? 'feed' : 'join') || { atk: t.atk + d.item.atk, hp: t.hp + d.item.hp }; d.jm.innerHTML = `<b>${burn ? 'くべる' : '合体'}</b><span>攻撃${kazu(bp.atk)}・体力${kazu(bp.hp)}</span>`; d.jm.style.left = h[0] + 'px'; d.jm.style.top = h[1] + d.tw * .12 + 'px'; }
}
function clearMarks() { app.querySelectorAll('#boardRow .target-ok').forEach(el => el.classList.remove('target-ok', 'aim', 'also')); const sz = document.getElementById('sellzone'); if (sz) sz.classList.remove('hot'); }
const GROW = 1.14;
function paintGhost(d) { d.ghost.style.transform = `translate(${d.px - d.ox}px,${d.py - d.oy}px) scale(${GROW}) rotate(${Math.max(-6, Math.min(6, d.vx * .5))}deg)`; }
function swing() { const d = drag; if (!d || !d.on) return; d.vx = d.vx * .8 + (d.px - d.fx) * .2; d.fx = d.px; paintGhost(d); requestAnimationFrame(swing); }   // 止めたら傾きも戻す
function dropDrag() { const on = drag && drag.on; drag = null; dragLayer.innerHTML = ''; if (on) render(); }
function dragKind(d) {
  if (d.zone === 'shop' || d.zone === 'board') return 'unit';
  if (d.zone === 'spell') return S[me.spell].target ? 'tspell' : 'spell';
  const it = me.hand[d.i]; if (!it) return null;
  return it.sp ? (S[it.sp].target ? 'tspell' : 'spell') : 'unit';
}
function startDrag(e) {
  const d = drag;
  if (!d.el.isConnected) { const el = app.querySelector(`.tok[data-zone="${d.zone}"][data-uid="${d.uid}"]`); if (!el) { drag = null; return; } d.el = el; d.i = +el.dataset.i; }
  d.on = true; d.kind = dragKind(d);
  try { app.setPointerCapture(d.pid); } catch (err) { /* 指が先に離れたとき */ }
  hideTip(); sel = null; mode = null;
  const r = d.el.getBoundingClientRect();
  d.ox = d.x0 - r.left; d.oy = d.y0 - r.top;
  const ghost = d.el.cloneNode(true); ghost.classList.remove('sel', 'enter');
  ghost.style.width = r.width + 'px'; ghost.style.height = r.height + 'px'; ghost.style.setProperty('--u', r.width + 'px');
  d.mark = document.createElement('div'); d.mark.className = 'slotmark'; d.mark.hidden = true; dragLayer.appendChild(d.mark);
  dragLayer.appendChild(ghost); d.ghost = ghost; ghost.style.transformOrigin = `${d.ox}px ${d.oy}px`;   // つかんだ所を、いつも指やマウスの真下に置く
  ghost.style.left = '0'; ghost.style.top = '0'; d.w = r.width; d.h = r.height; d.vx = 0; d.fx = d.px = e.clientX; d.py = e.clientY;
  layBoard(d); d.item = d.kind === 'unit' ? (d.zone === 'shop' ? me.shop : d.zone === 'hand' ? me.hand : me.board)[d.i] : null; d.join = d.item && d.zone !== 'board' ? joinsOf(d.item) : []; d.still = !!d.item && d.item.id === 'sumi'; d.burn = d.item && (d.zone !== 'board' || d.still) ? burnsOf(d.item) : [];   // still: 「炭」のときは、他の団員をよけさせない
  document.body.classList.toggle('drag-still', d.still); if (d.still) d.rest.forEach(el => el.classList.toggle('burnok', d.burn.includes(el.dataset.uid)));
  d.jm = document.createElement('div'); d.jm.className = 'joinmark'; d.jm.hidden = true; dragLayer.appendChild(d.jm);
  d.sm = document.createElement('div'); d.sm.className = 'joinmark swapmark'; d.sm.innerHTML = '<b>入れ替え</b>'; d.sm.hidden = true; dragLayer.appendChild(d.sm);
  d.el.classList.add('lifted'); if (d.zone === 'board') { d.el.style.visibility = 'hidden'; if (teNarrow(me.hand.length)) document.getElementById('handRow').classList.add('hrg'); layHand(d); if (E.handRoom(me)) document.body.classList.add('drag-back'); }
  document.body.classList.add(d.zone === 'board' ? 'drag-board' : 'drag-place');
  d.sells = d.zone === 'board' || (d.zone === 'hand' && d.kind === 'unit'); if (d.sells) document.body.classList.add('drag-sell');
  if (d.kind === 'tspell') { document.body.classList.add('drag-target'); boardToks().forEach(el => { const u = me.board.find(x => x.uid === el.dataset.uid); el.classList.toggle('notake', !!u && !takes(d, u)); }); }
  const none = d.kind === 'tspell' && !me.board.length;
  const tip = document.createElement('div'); tip.className = 'dragtip'; tip.textContent = d.zone === 'board' && d.still && d.burn.length ? burnTip(d) : d.zone === 'board' ? `上の出店に置くとコイン${E.sellValue(me, me.board[d.i])}枚で売れます${E.handRoom(me) ? '\n下の控えに置くと控えに戻ります' : ''}` : d.kind === 'unit' && d.zone === 'hand' && !d.still && me.board.length >= E.boardMax(me) && swapsOf({ zone: 'hand', item: d.item }).some(k => !d.join.includes(k) && !d.burn.includes(k)) ? fullTip(d) : d.join.length ? '機巧に重ねると合体し、間に置くと並びます' : d.item && !E.canPlay(me, d.item) ? '同じ種族は舞台に2人までです' : none ? '舞台に団員を出すと使えます' : d.kind === 'tspell' ? '使いたい団員に重ねてください' : d.kind === 'spell' ? '舞台に置くと使えます' : burnTip(d) || (d.zone === 'shop' ? '舞台に置くと雇えます' : `舞台に置くと出せます。上の出店に置くとコイン${E.sellValue(me, d.item)}枚で売れます`);
  const sr = document.getElementById('stage').getBoundingClientRect(); tip.style.left = sr.left + sr.width / 2 + 'px'; tip.style.top = sr.top + 'px'; dragLayer.appendChild(tip); d.tipEl = tip; d.tip0 = tip.textContent;
  Sfx.play('pick'); requestAnimationFrame(swing);
}
const takes = (d, u) => { const s = S[d.zone === 'spell' ? me.spell : (me.hand[d.i] || {}).sp]; return !s || !s.ok || s.ok(u); };   // このアイテムを使える団員か
const NEAR = { noraneko: () => 'L', nakagai: g => (g ? 'LR' : 'L'), ibara: () => 'R', donguri: () => 'LR', shihan: () => 'LR' };   // L: 左隣、R: 右隣
function nearSay(u, l, r, was) {   // was: 置いたあとなら、置く前の団員の写し
  if (!u || u.sp || !NEAR[u.id]) return ''; if (u.been) return was ? '' : '一度舞台に出したので「名乗り」はもう働きません'; if (banned('onplay')) return was ? '' : '禁止カードのため「名乗り」は働きません';
  const at = NEAR[u.id](u.golden), side = { L: l, R: r }, nm = { L: '左', R: '右' }, on = at.split('').filter(k => side[k]), q = k => `${nm[k]}の「${D[side[k].id].name}」`;
  if (!on.length) return `${at.length > 1 ? '' : nm[at]}隣に味方がいないので力は働きま${was ? 'せんでした' : 'せん'}`;
  if (u.id === 'nakagai') return on.map(k => { const x = side[k], y = (was && was[x.uid]) || x; return !E.holds(x, 'ward') ? `${q(k)}は${E.noWhy(x).replace(/[「」]/g, '')}「護符」を持てません` : y.ward2 ? `${q(k)}はすでに「超護符」を持っています` : y.ward ? `${q(k)}が「超護符」にな${was ? 'りました' : 'ります'}` : `${q(k)}に「護符」が付与され${was ? 'ました' : 'ます'}`; }).join('\n');
  if (u.id === 'noraneko') {   // 左がのら猫なら、さらに左へたどる
    let k = me.board.indexOf(l), n = u.golden ? 2 : 1; const cat = l.id === 'noraneko'; while (k >= 0 && me.board[k].id === 'noraneko') { n *= me.board[k].golden ? 2 : 1; k--; }
    const t = k >= 0 ? me.board[k] : null;
    if (!t || !E.has(t, 'onPlay')) return `${cat ? 'のら猫の左に' : `${q('L')}は`}${cat ? '名乗りを持つ団員がいない' : '名乗りを持たない'}ので何も起こりま${was ? 'せんでした' : 'せん'}`;
    return `${cat ? '' : '左の'}「${D[t.id].name}」の名乗りが${n > 1 ? `${n}回` : ''}発動しま${was ? 'した' : 'す'}`;
  }
  if (u.id === 'ibara') return `${q('R')}が強くな${was ? 'り' : 'って'}、「かばう」${E.holds(r, 'guard') ? (was ? 'も付与されました' : 'も付与されます') : (was ? 'は付与されませんでした' : 'は付与されません')}`;
  return `${on.map(q).join('と')}が強くな${was ? 'りました' : 'ります'}`;
}
function tipSet(d, t) { const e = d.tipEl; if (!e) return; e.classList.toggle('near', !!t); if (e.textContent !== (t || d.tip0)) e.textContent = t || d.tip0; }
const fullTip = d => { const o = d.join.length ? '機巧に重ねると合体します' : d.burn.length ? '焔族に重ねて少し待つとくべることができます' : ''; return `${o ? o + '\n' : '舞台はいっぱいです\n'}${o ? '他の団員' : '団員'}に重ねると入れ替わります`; };   // 舞台がいっぱいのとき
function burnTip(d) { return d.still && d.burn.length ? `光っている焔族に重ねるとくべることができます${isPort() || d.zone === 'board' || me.board.length >= E.boardMax(me) ? '' : '。他の場所に置くと舞台に出ます'}` : d.burn && d.burn.length ? `${isPort() ? '' : me.board.length >= E.boardMax(me) ? '舞台はいっぱいです。' : d.zone === 'shop' ? '舞台に置くと雇えます。' : '舞台に置くと出せます。'}焔族に重ねて少し待つとくべることができます` : ''; }
function moveDrag(e) {
  const d = drag; d.px = e.clientX; d.py = e.clientY;
  paintGhost(d); clearMarks();
  const z = dropZone(d, d.px, d.py), ji = z === 'stage' ? aimJoin(d, ghostX(d, d.px), ghostY(d, d.py)) : null, bi = !ji && z === 'stage' ? aimBurn(d, ghostX(d, d.px), ghostY(d, d.py)) : null, jo = ji || bi, unit = d.kind === 'unit' && z === 'stage' && !jo && (d.zone === 'board' || (me.board.length < E.boardMax(me) && E.canPlay(me, d.item)));
  if (d.over && d.over !== jo) d.over.classList.remove('join'); showJoin(d, jo, !!bi); if (z !== 'stage') d.bEl = null;
  const swq = d.kind === 'unit' && d.zone !== 'shop' && !jo;
  if (d.still && d.rest.length) showGap(d, unit ? gapOf(d, ghostX(d, d.px), ghostY(d, d.py)) : null);
  else if (d.kind === 'unit') { openSlot(d, unit ? dropIndex(d, ghostX(d, d.px), ghostY(d, d.py)) : null); if (d.zone !== 'board' && NEAR[(d.item || {}).id]) tipSet(d, unit ? nearSay(d.item, me.board[d.idx - 1], me.board[d.idx]) : ''); }
  if (z === 'stage' && d.kind === 'tspell') { const t = aimTok(d, d.px, d.py); if (t && !t.classList.contains('notake')) { t.classList.add('target-ok', 'aim'); const tu = me.board.find(u => u.uid === t.dataset.uid), sid = d.zone === 'spell' ? me.spell : (me.hand[d.i] || {}).sp, L = tu && sid ? E.alsoOf(me, sid, tu).map(u => u.uid) : []; if (L.length) boardToks().forEach(el => { if (L.includes(el.dataset.uid)) el.classList.add('target-ok', 'also'); }); if (d.tipEl) tipSet(d, L.length ? (E.kinOf(me, sid, tu).length ? `${L.length + 1}人の${shareOf(sid)}が増えます` : `${L.length + 1}人に働きます`) : ''); } else if (d.tipEl) tipSet(d, ''); }
  else if (z === 'stall' && d.sells) { const sz = document.getElementById('sellzone'); if (sz) sz.classList.add('hot'); }
  if (swq && (d.zone === 'board' || me.board.length >= E.boardMax(me))) showSwap(d, z); else if (d.sw) { d.sw.classList.remove('join'); d.sw = null; d.sm.hidden = true; }
}
function endDrag(d, e) {
  const x = d.px = e.clientX, y = d.py = e.clientY, z = dropZone(d, x, y), gx = ghostX(d, x), gy = ghostY(d, y), idx = d.still && d.rest.length ? gapOf(d, gx, gy).i : dropIndex(d, gx, gy), over = d.kind === 'tspell' ? aimTok(d, x, y) : null, jo = z === 'stage' && d.kind === 'unit' ? aimJoin(d, gx, gy) : null, jid = jo && jo.dataset.uid, bo = !jo && z === 'stage' && d.kind === 'unit' ? aimBurn(d, gx, gy) : null, bid = bo && bo.dataset.uid;
  const so = d.kind === 'unit' && d.zone !== 'shop' && !jo && !bo ? swapAim(d, z, x, y) : null, sid = so && so.dataset.uid; clearTimeout(d.hT);
  if (ln && !lnDrop(d, { z: z, jid: jid, bid: bid, sid: sid, over: over && over.dataset.uid })) { dragLayer.innerHTML = ''; render(); return; }
  dropRect = { uid: d.uid, r: { left: gx - d.w * GROW / 2, top: gy - d.h * GROW / 2, width: d.w * GROW, height: d.h * GROW } };
  dragLayer.innerHTML = '';
  if (z === 'stall' && d.sells && !(d.item && d.item.reward && sure !== d.item.uid)) FX.coins(x, y, d.w);
  if (d.zone === 'shop') {
    if (jid) buyJoin(d.i, jid);
    else if (bid) buyBurn(d.i, bid);
    else if (z === 'stage') buyToStage(d.i, idx);
    else if (z === 'deck') buyOr(d.i);
  } else if (d.zone === 'spell') {
    const sp = S[me.spell];
    if (z === 'stage' && (over || !sp.target)) buyUse(over ? over.dataset.uid : null);
    else if ((z === 'stage' || z === 'deck') && spellOr() && z === 'stage') toast = `「${sp.name}」は控えに入りました。団員に重ねると使えます。`;
  } else if (d.zone === 'hand') {
    const it = me.hand[d.i];
    if (it && !it.sp && z === 'stall') sellHand(d.i);
    else if (it && z === 'stage') {
      if (jid) doJoin(() => E.merge(g, me, d.i, jid), jid);
      else if (bid) doBurn('hand', d.i, bid);
      else if (sid) doSwap(me.board.findIndex(u => u.uid === sid), d.i);
      else if (!it.sp) doIt(() => E.play(g, me, d.i, idx), 'place');
      else if (!S[it.sp].target) useSpell(d.i, null);
      else if (over) useSpell(d.i, over.dataset.uid);
      else toast = me.board.length ? '団員の上に重ねると使えます。' : '舞台に団員を出すと使えます。';
    }
  } else if (d.zone === 'board') {
    if (bid) doBurn('board', d.i, bid);
    else if (z === 'stage') doIt(() => E.move(g, me, d.i, idx), 'place');
    else if (z === 'stall') doIt(() => E.sell(g, me, d.i), 'sell');
    else if (z === 'deck') { if (sid) doSwap(d.i, me.hand.findIndex(u => u.uid === sid)); else doBack(d.i); }
  }
  if (toast) noteKey = null;
  render();
}
app.addEventListener('pointerdown', e => {
  let from = e.target; if (hurry()) return;
  if (drag && drag.on) { if (!e.isPrimary) return; dropDrag(); from = document.elementFromPoint(e.clientX, e.clientY) || app; }   // 前の引っぱりが終わらずに残っていた
  if (view !== 'shop' || e.button > 0 || modal || (me && me.discover) || asking()) return;
  const t = from.closest('.tok[data-zone]');
  if (!t || (ln && !lnGrab(t))) return;
  drag = { pid: e.pointerId, el: t, zone: t.dataset.zone, uid: t.dataset.uid, i: +t.dataset.i, x0: e.clientX, y0: e.clientY, on: false };
});
window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (e.pointerType === 'mouse' && !(e.buttons & 1)) { dropDrag(); return; }   // 画面の外で離していたら、元の場所へ戻す
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return; try { startDrag(e); } catch (err) { console.error(err); dropDrag(); } if (!drag) return; }
  moveDrag(e);
});
window.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag; drag = null;
  if (!d.on) { clickToken(d.zone, d.uid); return; }
  try { endDrag(d, e); } catch (err) { console.error(err); dragLayer.innerHTML = ''; render(); }
});
window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) dropDrag(); });
app.addEventListener('lostpointercapture', e => { if (e.target === app && drag && drag.on && e.pointerId === drag.pid) dropDrag(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && drag) dropDrag(); });

app.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a) {
    if (a.dataset.act === 'close' && e.target.closest('.dialog') && !e.target.closest('button:not(.nm)')) return;
    if (modal && modal.burn && performance.now() - burnAt < 350) return;   // 焔族を押した指が、出たばかりの確認の窓に当たっても、何も起こさない
    if (a.dataset.act === 'next' && performance.now() - doneAt < 450) return;   // 攻撃の続きで押した指が、出たばかりの「次の夜へ」に当たっても進まない
    if (!a.disabled) act(a.dataset.act, a.dataset);
    return;
  }
  if (gate && view === 'combat' && !e.target.closest('.tok, .note, .plist')) { gate(); return; }
  if (view === 'shop' && !e.target.closest('.tok, .note') && (sel || mode)) { sel = null; mode = null; render(); }
});
document.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('nm')) showTip(e.target); });
let swipe = null;                // 「あそびかた」は指ではらってもめくれる
document.addEventListener('pointerdown', e => { swipe = modal && modal.how != null && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
document.addEventListener('pointerup', e => {
  if (!swipe || !modal || modal.how == null) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, to = modal.how + (dx < 0 ? 1 : -1); swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && HOW[to]) act('howto', { i: to });
});
window.addEventListener('keydown', e => {
  if (ln) { if (e.key === 'Escape') lnShut(); else if (e.key === 'ArrowRight') lnNext(); else if (e.key === 'ArrowLeft') lnBack(); return; }
  if (e.key === 'Escape' && modal) { act('close'); return; }
  if (modal && modal.how != null) { const to = modal.how + ({ ArrowRight: 1, ArrowLeft: -1 }[e.key] || 0); if (to !== modal.how && HOW[to]) act('howto', { i: to }); return; }
  const tab = e.target.closest && e.target.closest('.rnav [role=tab]');
  if (!tab) return;
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (d) { e.preventDefault(); act('rules', { i: (+tab.dataset.i + d + RULES.length) % RULES.length }); }
});
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target.closest && e.target.closest('.tok[data-zone]');
  if (t) { e.preventDefault(); clickToken(t.dataset.zone, t.dataset.uid); }
});
let overX = -1, overY = -1, overWait = false;   // マウスが止まったまま、下の絵だけが変わったときは、動かすまで待つ
const tipOver = e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t); else dropTip(e); };
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse' && view === 'stats' && e.target.closest && e.target.closest('.stats [data-tip]')) return; if (e.pointerType === 'mouse' && e.clientX === overX && e.clientY === overY) { overWait = true; if (!(sel && tipKey === 'u:' + sel && tipEl.querySelector('.howup'))) hideTip(); return; } overWait = false; tipOver(e); });
document.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const far = Math.abs(e.clientX - overX) + Math.abs(e.clientY - overY); if (overWait && far > 3) { overWait = false; if (!drag) tipOver(e); } if (!overWait) { overX = e.clientX; overY = e.clientY; } });
document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { overX = e.clientX; overY = e.clientY; } }, true);
document.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { if (e.target.closest && e.target.closest('#tip')) return; const t = e.target.closest && e.target.closest('[data-tip]'); if (t && view === 'stats' && t.closest('.stats')) return; if (t) showTip(t); else dropTip(e); } }, true);
app.addEventListener('click', e => { if (view !== 'stats' || ptr === 'mouse') return; const t = e.target.closest && e.target.closest('[data-tip]'); if (!t || e.target.closest('[data-act]')) return; if (tipKey === t.dataset.tip && tipEl.style.display !== 'none') hideTip(); else showTip(t); });
app.addEventListener('scroll', e => { if (e.target.id === 'stb' && tipKey[0] === 'q') hideTip(); }, true);

/* 表示領域の実寸をCSSに渡す（札の大きさはここから決まる） */
let TZ = 1;   // 端末の設定で文字だけが大きくなる分を打ち消す倍率（ふつうの端末では 1）
function mojiFit() {
  let e = document.getElementById('tz'); if (!e) { e = document.createElement('div'); e.id = 'tz'; e.textContent = '字'; e.style.cssText = 'position:absolute;left:0;top:0;width:1em;overflow:hidden;visibility:hidden;pointer-events:none;font:100px/1 sans-serif'; document.body.appendChild(e); }
  const r = e.offsetHeight / 100 || 1, w = e.offsetWidth / 100 || 1, on = Math.abs(r - 1) > .015, st = document.documentElement.style; TZ = on ? 1 / r : 1; st.setProperty('--tz', TZ); st.setProperty('--ez', on ? r / w : 1);
}
function fit() {
  mojiFit();
  const W = innerWidth, H = innerHeight, port = W < H * .95, turned = app.classList.contains('port') !== port; app.classList.toggle('port', port);
  const p = port ? Math.min(W / 900, H / 1560) : Math.min(W / 1600, H / 900), st = document.documentElement.style;
  st.setProperty('--p', p + 'px'); st.setProperty('--h', port ? H / p : 900); st.setProperty('--w', port ? Math.min(1060, W / p) : 1600); st.setProperty('--e', port ? Math.max(0, Math.min(165, (H / p - 1560) * .5)) : 0);
  if (turned && g && (view === 'shop' || view === 'combat') && !ending) { if (drag) dropDrag(); render(); }
}
fit();
let phoneWas = phone() + '/' + isPort(); window.addEventListener('resize', () => { fit(); moreMark(); fitMid(); fitMc(); if (view === 'scene') sayFit(); const q = phone() + '/' + isPort(); if (q !== phoneWas) { phoneWas = q; if (view === 'title') render(); } });

/* ---------- 起動（ページが更新されても続きから遊べるようにする） ---------- */
function start(data) {
  try {
    if (data && data.g && data.g.players) {
      g = E.clearKw(data.g); ME = 0; netOn = false; me = g.players[0]; seed = data.seed || seed; rec = data.rec || null;
      if (data.view === 'shop') { level = g.level; bans = Object.keys(me.ban || {}); enterShop(); }
      else if (data.view === 'combat') { level = g.level; bans = Object.keys(me.ban || {}); if (data.picks) return resume(data.one ? data.picks : []);   // 前の版は、相手が1人だけのときを数えていない
        if (!me.alive || g.over) { E.finishGame(g); logEnd(); view = 'over'; } else { E.startTurn(g); enterShop(); } }
      else if (data.view === 'over' || (data.view === 'scene' && g.tale)) view = 'over';
      else { g = null; me = null; view = 'title'; }
    } else if (data && ['story', 'scene', 'prep'].includes(data.view)) view = 'story';
  } catch (err) { g = null; me = null; view = 'title'; }
  render();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => (ln ? { g: ln.keep.g, view: ln.keep.view, seed: seed, picks: null, one: 1, rec: ln.keep.rec } : { g: g, view: view, seed: seed, picks: man ? man.picks : null, one: 1, rec: rec }));
/* 絵と書体: 画面ごとに要る絵がそろってから見せる。残りは、遊んでいるあいだに裏で読む */
const Pics = (() => {
  const st = {}, tries = {}, keep = window.__hoshiImgs = [], queue = []; let run = 0, job = null, box = document.getElementById('wait');
  const ui = 'plank plank_red go panel portrait coin coins tier atk hp mon frame1 frame2 frame3 frame4 frame_spell guard ward'.split(' ').map(x => 'ui_' + x);
  const units = a => Object.keys(D).filter(k => a.includes(D[k].tier)).map(x => 'u_' + x);
  const L = { boot: [isPort() ? 'title_p' : 'title', 'logo'].concat(phone() ? ['m_story'].concat(N && N.ok ? 'm_net' : []) : [], [ 'home_go', 'home_plank', 'home_plank_red', '@0']), level: ['hall', 'ui_panel', 'ui_plank', 'ui_plank_red'].concat(Object.keys(LV_ART).map(k => LV_ART[k].join('_'))), caps: ['hall', 'ui_panel', 'ui_portrait', 'ui_go'].concat(Object.keys(E.CAPTAINS).map(x => 'c_' + x)) };
  L.bans = L.level.concat('ui_go', Object.keys(E.BANS).map(x => 'b_' + x)); L.door = L.bans.concat(ui);
  L.first = L.door.concat(L.caps, 'board', units([1]), Object.keys(S).map(x => 's_' + x)); L.game = L.first.concat(units([2]), 'peddler'); L.all = L.boot.concat(L.game, units([3]), units([4]), units([5, 6, 7]));
  L.how0 = 'ui_panel ui_plank ui_plank_red board ui_portrait ui_frame1 ui_tier ui_atk ui_hp ui_mon u_noraneko u_hinoko u_haguruma'.split(' ').concat('asa kiri dai mina raiden suzu gon yami'.split(' ').map(x => 'c_' + x));   // 「ゲームの流れ」の絵
  L.how1 = 'ui_go ui_panel ui_plank ui_plank_red board ui_portrait ui_coin ui_coins ui_tier ui_atk ui_hp ui_mon ui_frame1 ui_frame_spell u_noraneko u_haikaburi u_donguri s_onigiri'.split(' ').concat('kiri asa hagane gon yami tsumugi dai suzu'.split(' ').map(x => 'c_' + x));   // 雇う練習の絵
  L.how = L.how1.concat(ui, 'hall', LN_PIC[0].split(' ').map(x => 'u_' + x), LN_PIC[1].split(' ').map(x => 's_' + x));   // あそびかたの練習で出る絵
  L.story = ui.concat('t0', TALES.map((t, i) => 'th' + (i + 1)), TALES.map(t => 'u_' + t.boss)); L.dawn = ['t8']; L.zero = L.story.concat('c_mina', 'c_suzu');
  TALES.forEach((t, i) => { L['ch' + i] = L.story.concat('t' + (i + 1), L.caps, TALES.slice(0, i + 1).map(x => 'g_' + x.gift)); }); L.all = L.all.concat(L.story, TALES.map((t, i) => 't' + (i + 1)), TALES.map(t => 'g_' + t.gift), 't8');
  Object.keys(L).forEach(k => { L[k] = [...new Set(L[k])]; });
  let fontOk = false;
  const have = k => fontOk && L[k].every(n => st[n] === 'ok');
  // 一度に取りに行く数: 画面が絵を待っていて、1枚が早く届くなら多く。音を読んでいる間は少なくして、音を先に通す
  let quick = false; const room = () => (job ? (quick ? 24 : 8) : Sfx.busy() ? 1 : 8);
  const pump = () => { while (run < room() && queue.length && !(job && !L[job.k].includes(queue[0]))) load(queue.shift()); };
  function load(n) {
    const m = n[0] === '@' ? null : new Image(), t0 = performance.now(); let tm = 0; run++; st[n] = 'l';
    const end = ok => {
      clearTimeout(tm); if (m) m.onload = m.onerror = null; run--;
      if (ok) { st[n] = 'ok'; if (m) { keep.push(m); quick = performance.now() - t0 < 1500; } }
      else if ((tries[n] = (tries[n] || 0) + 1) % 4) { st[n] = 'w'; setTimeout(() => { if (st[n] === 'w') { st[n] = 'q'; queue.unshift(n); pump(); } }, 800); }
      else { st[n] = 'ng'; setTimeout(() => { if (st[n] === 'ng') { st[n] = 'q'; queue.push(n); pump(); } }, 20000); }
      show(); pump();
    };
    if (n === '@0') { Sfx.first().then(() => end(true)); return; }   // 開いてすぐ鳴る音。届かなくても、画面は止めない
    if (!m) { Sfx.part(+n[1]).then(() => end(true), () => end(false)); return; }   // 音
    tm = setTimeout(() => end(false), 45000); m.onload = () => end(true); m.onerror = () => end(false); m.src = `img/${n}.webp?v=${V}`;
  }
  function want(list) {   // まだの絵を、列の先頭に入れる
    const a = list.filter(n => !st[n] || st[n] === 'q' || st[n] === 'ng'); a.forEach(n => { const i = queue.indexOf(n); if (i >= 0) queue.splice(i, 1); st[n] = 'q'; });
    queue.unshift(...a); pump();
  }
  function show() {
    if (!job) return;
    if (have(job.k)) { const f = job.f; job = null; if (box) { box.remove(); box = null; } f(); return; }
    const list = L[job.k], ok = list.filter(n => st[n] === 'ok').length, ng = list.filter(n => st[n] === 'ng').length, n = Math.min(99, Math.round(ok / list.length * 100)), bad = ng && ok + ng === list.length;
    if (!box) { box = document.createElement('div'); box.id = 'wait'; document.body.appendChild(box); }
    box.className = job.k === 'boot' ? 'boot' : '';
    box.innerHTML = `<div class="loading"><i style="width:${n}%"></i>` + (bad ? `<p>読み込めない絵が${ng}枚あります</p><p class="sm">電波の良い場所でもう一度お試しください</p><button class="btn">もう一度読み込む</button></div>` : `<p>絵を読み込んでいます　${n}%</p><p class="sm">はじめて開くときは少し時間がかかります</p></div>`);
    if (bad) box.querySelector('button').onclick = () => { want(list); show(); };
  }
  function need(k, f) { if (have(k)) { f(); return; } job = { k: k, f: f }; want(L[k]); show(); }
  // 書体は画面を止めずに読む（media=print で受け取り、そろったら使う）
  const sheets = Promise.all([...document.querySelectorAll('link.gf')].map(l => new Promise(r => { const ok = () => { l.media = 'all'; r(); }; if (l.sheet) ok(); else { l.onload = ok; l.onerror = r; } })));
  const fonts = document.fonts ? Promise.race([sheets.then(() => Promise.all(['"Reggae One"', '"Kaisei Decol"', '"Zen Kaku Gothic New"', '"Lilita One"'].map((f, i) => document.fonts.load('700 20px ' + f, i < 3 ? 'あ団1' : '1').catch(() => 0)))), new Promise(r => setTimeout(r, 6000))]) : Promise.resolve();
  const boot = f => { fonts.then(() => { fontOk = true; show(); }); need('boot', () => { f(); ['@1'].concat(L.level, L.how0, L.how1, L.bans, L.caps, L.first, '@2', '@3', L.game, L.all, UG.pics).forEach(n => { if (!st[n]) { st[n] = 'q'; queue.push(n); } }); pump(); }); };
  return { need: need, have: have, boot: boot, ahead: k => { if (!have(k)) want(L[k]); } };
})();
const GATE = { howto: ds => (ds.c || +ds.i > 1 ? 'how' : 'how' + (+ds.i || 0)), story: () => (taleDone() >= TALES.length && !Pics.have('dawn') ? 'dawn' : 'story'), taleZero: () => 'zero', taleCh: ds => 'ch' + ds.ch, taleGo: () => 'game', toSelect: () => 'level', net: () => 'door', netMake: () => 'door', netJoin: () => 'door', lvNext: ds => (pickLv === 'easy' && !ds.y ? 'level' : pickN ? 'bans' : 'caps'), toCaps: () => 'caps', start: () => 'first' };
Pics.boot(() => { const go = d => d && d.g ? Pics.need('all', () => start(d)) : start(d || {}); if (hot && hot.ready) { hot.ready(go); return; } if (hot && hot.data) { go(hot.data); return; }
  const code = N && N.ok ? (/[?&]room=(\d{5})(&|$)/.exec(location.search) || [])[1] : ''; if (code) { try { history.replaceState(null, '', location.pathname + (location.search.replace(/([?&])room=\d{5}&?/, '$1').replace(/[?&]$/, ''))); } catch (e) { /* ファイルで開いているとき */ } }
  if (N && N.ok && netResume(false)) return;
  if (code) { netCodeIn = code; netInv = true; Pics.need('door', () => { view = 'net'; netv = 'door'; netMsg = '友達の部屋に招待されました。名前を入れて「部屋に入る」を押してください。'; render(); const n = document.getElementById('netName'); if (n && !n.value) n.focus({ preventScroll: true }); }); return; }
  go(null); });

window.Hoshi = { get g() { return g; }, get view() { return view; }, act: act, get me() { return ME; }, get report() { return report; }, get modal() { return modal; }, get ln() { return ln; } };
})();
