/* エドロワ — あそびかた（1ページに1つの話。絵はゲームと同じ部品で組む） */
(function () {
'use strict';
window.buildHowto = function (E, ui) {
  const { tokHTML, proto, por } = ui;
  const arrow = c => `<svg class="har ${c || ''}" viewBox="0 0 100 64" aria-hidden="true"><path d="M5 22h52V5l38 27-38 27V42H5z"/></svg>`;
  const finger = '<svg class="finger" viewBox="0 0 56 72" aria-hidden="true"><path d="M21 4c4 0 7 3 7 7v18l15 4c5 1 8 5 7 10l-3 15c-1 6-5 10-11 10H25c-5 0-8-2-10-6L4 45c-3-5 3-10 7-6l4 4V11c0-4 2-7 6-7z"/></svg>';
  const unit = (id, o) => tokHTML(Object.assign(proto(id), (o && o.x) || {}), Object.assign({ tip: 'n:0' }, o));
  const item = (id, o) => tokHTML({ uid: 'h-' + id, sp: id }, Object.assign({ tip: 'n:0' }, o));
  const press = (id, o, call) => `<span class="hxw${o.hx === id ? ' on' : ''}" data-hx="${id}"><button class="hxb" data-act="hx" data-id="${id}" aria-expanded="${o.hx === id}" aria-label="「${E.SPELLS[id].name}」の効果を見る">${item(id)}${call || ''}</button><aside class="hxp">${ui.tip(id).split('</p>')[0].replace('アイテム・', '')}</p></aside></span>`;   // 押すと効果が出るアイテム
  const C = E.COST_BUY, coin = n => `<span class="hcoin">コイン${n}枚</span>`;
  const face = (hp, cap, cls) => `<figure class="hface ${cls || ''}"><span class="hpic">${por('asa')}<span class="hpb">${hp}</span></span><figcaption>${cap}</figcaption></figure>`;
  const nw = (...a) => a.map(x => `<span class="nw">${x}</span>`).join('<wbr>');
  const clash = '<svg class="hclash" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 3l8 27 21-19-9 27 28-3-24 15 24 15-28-3 9 27-21-19-8 27-8-27-21 19 9-27-28 3 24-15L2 35l28 3-9-27 21 19z"/></svg>';
  const call = (k, t, p) => `<div class="hcall c-${k}"><b>${t}</b><span>${p}</span></div>`;

  const gold = unit('hinoko', { x: { golden: true, atk: E.DEFS.hinoko.atk * 2, hp: E.DEFS.hinoko.hp * 2 } });
  const pages = [
    { t: 'ゲームの流れ', p: nw('8人の', '団長が', '戦う', 'バトルロワイヤル', 'ゲームです。', '各夜には', '出店で', '買い物や', '戦闘の', '準備を', '行い、', 'ランダムに', '選ばれた', '団長との', '戦闘が', 'あります。', '戦闘が', '終わると', 'また', '次の', '団長が', '選ばれて', '出店での', '買い物や', '準備に', '進みます。', '戦闘を', '繰り返して', '相手の', '団長を', '倒し', '最後の', '1人まで', '残れば', '優勝です！'),   // 詳しいルールの「ゲームの流れ」と同じ文（ユーザーの文）
      s: `<div class="hs hflow"><section class="hfa"><h4>出店</h4><div>${unit('noraneko')}${unit('hinoko')}</div><p>${nw('コインで', '団員を雇う')}</p></section>
        <div class="hfm">${arrow()}<b>毎晩</b>${arrow('rev')}</div>
        <section class="hfb"><h4>戦闘</h4><div>${unit('hinoko')}${clash}${unit('haguruma')}</div><p>${nw('相手の団員を', '倒す')}</p></section>
        <section class="hfc"><h4>8人の団長</h4><div>${['asa', 'kiri', 'dai', 'mina', 'raiden', 'suzu', 'gon', 'yami'].map((c, k) => `<span>${por(c)}${k ? '' : '<em>あなた</em><b>優勝</b>'}</span>`).join('')}</div></section></div>` },
    { t: '出店で団員を雇う', yt: 1, p: '上の出店側にある赤い札が団員です。団員を自分の舞台である青いエリアに引っ張ってみましょう。<br>自分の舞台に入った団員は新しく使うことができるようになります。購入に必要なコインは札の下に表示されます。',
      s: `<div class="hs hboard hbuy" data-st="set"><i class="hlb top">出店</i><i class="hlb bot">自分の舞台</i><div class="hrow top"></div><div class="hrow bot"></div>${arrow('down')}${coin(C)}<p class="msg" aria-live="polite"></p><span class="kkh"></span></div>` },   // 中身は ui.js の ytShow が入れる
    { t: '戦闘画面', kk: 1, p: '戦闘開始を押すと戦闘画面へ進みます。団員は左から順番に攻撃します。戦闘画面には自動とマニュアルがあり、マニュアルを選ぶと好きな相手を選んで攻撃できます。相手に「かばう」を持った団員がいると先にその団員を倒す必要があります。',
      s: `<div class="hs hboard hfight" data-st="set"><i class="hlb top">相手</i><i class="hlb bot">自分</i>
        <div class="hrow top" id="rowB"></div><div class="hrow bot" id="rowA"></div><p class="msg" id="msg" aria-live="polite"></p>
        <button class="gong ready" data-act="kkGo">戦闘<br>開始</button><button class="waysw" data-act="kkWay" role="switch" aria-checked="false" aria-label="マニュアルで戦う"><i></i><span>自動</span><span>マニュアル</span></button><span class="kkh"></span></div>` },   // 中身は ui.js の kkShow が入れる
    { t: '勝利条件', p: '戦闘に勝つと生き残った団員と出店のランクの合計分のダメージを相手に与えることができます。戦闘を繰り返して相手の体力を0にすると相手を倒すことができます。自分の体力が0になる前にすべての相手を倒すと優勝です！',
      s: `<div class="hs hlife">${face(E.LEVELS.easy.hp, 'はじめ')}${arrow()}${face(E.LEVELS.easy.hp - 9, '負けると減る', 'hurt')}${arrow()}${face(0, '0になると脱落', 'dead')}</div>` },
    { t: '札の見方', p: () => (ui.touch() ? '札を押すと詳しい説明が表示されます。' : '札にマウスを重ねると詳しい説明が表示されます。'),   // ペンの付いたスマホは「マウスあり」と名乗るので、実際に何で押したかで決める
      s: `<div class="hs hread">${unit('monban', { price: E.costOf('monban'), tip: 'd:monban' })}
        ${call('tier', 'ランク', nw('この数字が', '大きくなるほど', '高級になり、', '高い出店のランクが', '必要になります'))}${call('kw', '技能', `<span class="ln">${nw('かばう：他の団員の', 'ダメージを', '代わりに', '受けます。')}</span><span class="ln">${nw('その時のダメージは', '半分になります。')}</span>`)}
        ${call('atk', '攻撃力', nw('相手にダメージを', '与える量'))}${call('hp', '体力', nw('0になると', '倒れる'))}${call('cost', '値段', nw('雇う時に必要な', 'コインの枚数'))}</div>` },
    { t: '舞台と控え', p: '舞台にいる団員が戦闘に参加します。戦闘で倒れた団員は次の夜に戻ってきます。<br>すぐに使わない団員やアイテムは控えに置いておくことができます。舞台と控えの団員はいつでも入れ替えることができます。',
      s: `<div class="hs hdeck"><i class="hlb top">舞台</i><i class="hlb bot">控え</i><span class="hpanel"></span>
        <div class="hrow top">${unit('hibana')}<span class="hslot"></span>${unit('kinoko')}</div>
        <div class="hrow bot">${item('onigiri')}${unit('hinoko')}${unit('monban')}</div>
        <span class="hgo up">${arrow()}<b>出す</b></span><span class="hgo back">${arrow()}<b>戻す</b></span></div>` },
    { t: 'アイテムの使い方', p: 'アイテムを選択したり、引っ張って自分の団員に重ねるとアイテムを使用することができます。アイテムの効果はアイテムを選択するとみることができます。',
      s: o => `<div class="hs hpair hitem"><section class="hxs"><h4>団員に重ねる</h4><div>${press('onigiri', o)}${arrow()}${unit('hinoko')}</div></section>
        <section class="hxs${o.hx == null ? ' yet' : ''}"><h4>舞台で使う</h4><div>${press('hesokuri', o, `<span class="hxt">押してみましょう</span><span class="kkh tap">${finger}</span>`)}${arrow()}<span class="hmini">舞台</span></div></section></div>` },
    { t: '出店のボタン', p: 'ランクを上げるのに必要なコインは毎晩1枚ずつ減ります。',
      s: `<div class="hs hbtns"><p><span class="rankbtn"><span class="rk">1</span><span class="btn">ランクを上げる <b>${E.UP_COST[1]}</b></span></span><span class="hx">出店に並ぶ団員のランクが上がります。<i>（上の場合はコインを${E.UP_COST[1]}枚使用します）</i></span></p>
        <p><span class="btn">入れ替え <b>${E.COST_REROLL}</b></span><span class="hx">出店の団員を全て入れ替えます。<i>（上の場合はコインを${E.COST_REROLL}枚使用します）</i></span></p>
        <p><span class="btn">取り置き</span><span class="hx">出店の札を次の夜まで残しておくことができます。</span></p></div>` },
    { t: '味方の団員を強くしよう！', p: '',
      s: `<div class="hs hpair hgrow"><section><h4>同じ団員を3人集める</h4><div><span class="hthree">${unit('hinoko')}${unit('hinoko')}${unit('hinoko')}</span>${arrow()}${gold}</div><p>${nw('「極」になることでパワーアップ！')}<br>${nw('1つの枠で2倍の働きができるよ！')}</p></section>
        <section><h4>出店のランクを上げる</h4><div><span class="hstar">1</span>${arrow()}<span class="hstar big">2</span></div><p>${nw('より強い団員が', '出店に並ぶようになる')}</p></section></div>` },
    { t: '種族ごとの特徴', p: `<button class="lnk" data-act="rules">詳しいルールを読む</button><button class="lnk gon" data-act="guideOn">チュートリアルをオンにする</button>`,
      s: `<div class="hs hkin">${[['kiko', 'アイテムと「合体」を組み合わせて<span class="nw">巨大に成長</span>'], ['mori', '「土中育成」で<span class="nw">控えにいる時も</span>グングン育つ'], ['ushio', '割合ダメージの「腐食」と<span class="nw">ダメージ無効の「護符」</span>が得意な<span class="nw">トリッキーな種族</span>'], ['homura', '全体攻撃と「くべる」が得意な<span class="nw">パワフルな種族</span>'], ['kage', nw('倒しても倒しても', 'しつこいほど', '復活する', '厄介な存在。', 'しかも', '毎回一回り', '大きくなっている')], ['hoshi', '唯一アイテムを強化できる貴重な種族。アイテム強化だけでなく<span class="nw">アイテムの生成も担っている</span>']].map(x => `<p><b style="--c:${x[0] === 'kage' ? '#b99cff' : E.CLANS[x[0]].col}">${E.CLANS[x[0]].name}</b><span>${x[1]}</span></p>`).join('')}</div>` }
  ];
  pages.finger = finger; return pages;
};
})();
