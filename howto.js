/* エドロワ — あそびかた（1ページに1つの話。絵はゲームと同じ部品で組む） */
(function () {
'use strict';
window.buildHowto = function (E, ui) {
  const { tokHTML, proto, por } = ui;
  const arrow = c => `<svg class="har ${c || ''}" viewBox="0 0 100 64" aria-hidden="true"><path d="M5 22h52V5l38 27-38 27V42H5z"/></svg>`;
  const finger = '<svg class="finger" viewBox="0 0 56 72" aria-hidden="true"><path d="M21 4c4 0 7 3 7 7v18l15 4c5 1 8 5 7 10l-3 15c-1 6-5 10-11 10H25c-5 0-8-2-10-6L4 45c-3-5 3-10 7-6l4 4V11c0-4 2-7 6-7z"/></svg>';
  const unit = (id, o) => tokHTML(Object.assign(proto(id), (o && o.x) || {}), Object.assign({ tip: 'n:0' }, o));
  const item = (id, o) => tokHTML({ uid: 'h-' + id, sp: id }, Object.assign({ tip: 'n:0' }, o));
  const C = E.COST_BUY, coin = n => `<span class="hcoin">コイン${n}枚</span>`;
  const m = E.DEFS.hibana, e = E.DEFS.kinoko;
  const face = (hp, cap, cls) => `<figure class="hface ${cls || ''}"><span class="hpic">${por('asa')}<span class="hpb">${hp}</span></span><figcaption>${cap}</figcaption></figure>`;
  const call = (k, t, p) => `<div class="hcall c-${k}"><b>${t}</b><span>${p}</span></div>`;
  const say = (...lines) => lines.map(l => l.map(x => `<span class="ph">${x}</span>`).join('')).join('<br>');   // 文の途中で改行しない
  const touch = !!(window.matchMedia && matchMedia('(hover: none)').matches);

  return [
    { t: 'お店で団員を雇う',
      p: say(['上の「お店」の札を下の「舞台」へ引っぱると、', 'あなたの団員になります。'], [`1人につきコイン${C}枚、無所属は${E.COST_NONE}枚。`, 'コインは毎晩もらえます。']),
      s: `<div class="hs hboard"><i class="hlb top">お店</i><i class="hlb bot">自分の舞台</i>
        <div class="hrow top">${unit('noraneko', { price: E.costOf('noraneko') })}<span class="hslot"></span>${unit('kinoko', { price: E.costOf('kinoko') })}</div>
        <div class="hrow bot"><span class="hslot"></span></div>${arrow('down')}${coin(C)}
        <div class="hmove">${unit('hinoko', { price: E.costOf('hinoko') })}${finger}</div></div>` },

    { t: '札の見方',
      p: touch ? '札を押すと、くわしい説明が出ます。' : '札にマウスを重ねると、くわしい説明が出ます。',
      s: `<div class="hs hread">${unit('monban', { price: E.costOf('monban'), tip: 'd:monban' })}
        ${call('tier', 'ランク', '強さの段階')}${call('kw', '特別な力', '「かばう」は、敵の攻撃を<br>先に受ける力')}
        ${call('atk', '攻撃力', '相手に与えるダメージ')}${call('hp', '体力', '0になると倒れる')}${call('cost', '値段', '雇うコインの枚数')}</div>` },

    { t: '「戦いへ」を押して戦う',
      p: say(['押すと始まり、自動で進みます。', '「マニュアル」にすると、相手を選べます。'], ['攻撃力の分だけ、両方の体力が減ります。', '倒れた団員も、次の夜には戻ります。']),
      s: `<div class="hs hboard hfight"><i class="hlb top">相手</i><i class="hlb bot">自分</i>
        <div class="hrow top">${unit('noraneko')}<div class="hfoe">${unit('kinoko')}<b class="hpop">-${m.atk}</b></div>${unit('taimatsu')}</div>
        <div class="hrow bot">${unit('hinoko')}<div class="hhit">${unit('hibana')}<b class="hpop">-${e.atk}</b></div>${unit('monban')}</div>
        <span class="gong ready">戦いへ</span></div>` },

    { t: 'あなたの体力（HP）を守る',
      p: say(['勝ちと引き分けでは減りません。'], ['8人で戦い、最後の1人まで残れば優勝です。']),
      s: `<div class="hs hlife">${face(E.START_HP, `はじめは${E.START_HP}`)}${arrow()}${face(E.START_HP - 9, '負けると減る', 'hurt')}${arrow()}${face(0, '0になると脱落', 'dead')}</div>` },

    { t: 'アイテムを使う',
      p: say(['アイテムもお店に並びます。', '使えるのは1回だけです。'], ['使い方は2つ。', 'どちらなのかは、札に書いてあります。']),
      s: `<div class="hs hpair"><section><h4>団員に重ねる</h4><div>${item('onigiri')}${arrow()}${unit('hinoko')}</div></section>
        <section><h4>舞台で使う</h4><div>${item('hesokuri')}${arrow()}<span class="hmini">舞台</span></div></section></div>` },

    { t: '団員を強くする',
      p: 'ランクを上げるのにも、コインを使います。',
      s: `<div class="hs hpair hgrow"><section><h4>同じ団員を3人集める</h4><div><span class="hthree">${unit('hinoko')}${unit('hinoko')}${unit('hinoko')}</span>${arrow()}${unit('hinoko', { x: { golden: true, atk: E.DEFS.hinoko.atk * 2, hp: E.DEFS.hinoko.hp * 2 } })}</div><p>2倍強い「極」になる</p></section>
        <section><h4>お店のランクを上げる</h4><div><span class="hstar">1</span>${arrow()}<span class="hstar big">2</span></div><p>強い団員がお店に並ぶ</p></section></div>` },

    { t: '種族ごとに育て方が違う',
      p: '同じ種族が4人、6人とそろうほど、その種族の力が強くなります。<br><button class="lnk" data-act="rules">詳しいルールを読む</button><button class="lnk gon" data-act="guideOn">画面の案内をもう一度出す</button>',
      s: `<div class="hs hkin">${[['kiko', 'アイテムと合体で巨大に'], ['mori', '毎晩育つ。「土中育成」で巨大に'], ['ushio', '「護符」が割れると育つ'], ['homura', '敵全員をまとめて攻撃'], ['kage', '倒れるほど育つ'], ['hoshi', 'アイテムを強化し、2回攻撃']].map(x => `<p><b style="--c:${x[0] === 'kage' ? '#b99cff' : E.CLANS[x[0]].col}">${E.CLANS[x[0]].name}</b><span>${x[1]}</span></p>`).join('')}</div>` }
  ];
};
})();
