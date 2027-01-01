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
    { t: '出店で団員を雇う', ln: 1 },   // ln: 実際の画面で練習するページ。中身は lesson.src.js
    { t: '戦闘画面', ln: 1 },
    { t: '勝利条件', ln: 1 },
    { t: '札の見方', p: () => (ui.touch() ? '札を押すと詳しい説明が表示されます。' : '札にマウスを重ねると詳しい説明が表示されます。') + `<br><span class="howato"><span class="howtag"><u>技</u>あと<b>1</b></span>${nw('は技能をあと1個', '持てる印です。')}</span>`,   // ペンの付いたスマホは「マウスあり」と名乗るので、実際に何で押したかで決める
      s: `<div class="hs hread">${unit('monban', { price: E.costOf('monban'), tip: 'd:monban' })}
        ${call('tier', 'ランク', nw('この数字が', '大きくなるほど', '高級になり、', '高い出店のランクが', '必要になります'))}${call('kw', '技能', `<span class="ln">${nw('かばう：他の団員の', 'ダメージを', '代わりに', '受けます。')}</span><span class="ln">${nw('その時のダメージは', '半分になります。')}</span>`)}
        ${call('atk', '攻撃力', nw('相手にダメージを', '与える量'))}${call('hp', '体力', nw('0になると', '倒れる'))}${call('cost', '値段', nw('雇う時に必要な', 'コインの枚数'))}</div>` },
    { t: '舞台と控え', ln: 1 },
    { t: 'アイテムの使い方', ln: 1 },
    { t: '出店のボタン', ln: 1 },
    { t: '味方の団員を強くしよう！', ln: 1 },
    { t: '種族ごとの特徴', p: `<button class="lnk" data-act="rules">詳しいルールを読む</button>`,
      s: `<div class="hs hkin">${[['kiko', 'アイテムと「合体」を組み合わせて<span class="nw">巨大に成長</span>'], ['mori', '「土中育成」で<span class="nw">控えにいる時も</span>グングン育つ'], ['ushio', '割合ダメージの「腐食」と<span class="nw">ダメージ無効の「護符」</span>が得意な<span class="nw">トリッキーな種族</span>'], ['homura', '全体攻撃と「くべる」が得意な<span class="nw">パワフルな種族</span>'], ['kage', nw('倒しても倒しても', 'しつこいほど', '復活する', '厄介な存在。', 'しかも', '毎回一回り', '大きくなっている')], ['hoshi', '唯一アイテムを強化できる貴重な種族。アイテム強化だけでなく<span class="nw">アイテムの生成も担っている</span>']].map(x => `<button data-act="howto" data-i="9" data-c="${x[0]}"><b style="--c:${x[0] === 'kage' ? '#b5a5e3' : E.CLANS[x[0]].col}">${E.CLANS[x[0]].name}<i class="hkt">試す</i></b><span>${x[1]}</span></button>`).join('')}</div>` }
  ];
  pages.finger = finger; return pages;
};
})();
