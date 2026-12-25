/* ミユキッス — 詳しいルール（数字と一覧はエンジンの値から作るので、ゲームの中身とずれない） */
(function () {
'use strict';
window.buildRules = function (E, ui) {
  const D = E.DEFS, S = E.SPELLS, { esc, img, por, tokHTML, proto, MARK } = ui;
  const KIN = E.CLANS;
  const spec = (id, o) => Object.assign(proto(id), o || {}, { uid: 'r-' + id + Math.random() });
  const card = (id, o) => tokHTML(spec(id, o), { tip: 'd:' + id });
  const mark = k => `<i class="mk k-${k}">${MARK[k]}</i>`;
  const table = (head, rows, cls) => `<div class="tw"><table class="${cls || ''}"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const defs = rows => `<dl class="defs">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>`;
  /* 文の中の名前: 小さな絵を付け、押すと説明が出る（d 団員・s アイテム・c 団長） */
  const nm = (k, id) => `<button type="button" class="nm" data-tip="${k}:${id}"><i ${img(k === 'd' ? 'u' : k, id)}></i>${esc((k === 'd' ? D : k === 's' ? S : E.CAPTAINS)[id].name)}</button>`;
  const names = ids => ids.map(id => nm('d', id)).join('');
  const kinds = [0, 0, 0, 0, 0, 0, 0]; Object.values(D).forEach(d => { if (!d.token) kinds[d.tier]++; });
  const R = [1, 2, 3, 4, 5, 6];
  const gold = n => Math.min(10, 2 + n);

  /* 「極」の計算例：控えの1人だけアイテムで+1/+2されている場合 */
  const ex = 'tozoku', base = D[ex], g3 = { atk: base.atk * 2 + 1, hp: base.hp * 2 + 2 };

  const FOREVER = Object.keys(D).filter(id => !D[id].token && /ずっと/.test(D[id].text ? D[id].text(1) : '') && !['gishi'].includes(id));
  const kin = c => `<span style="color:${KIN[c].col}">${KIN[c].name}</span>`, trait = c => esc(ui.say(E.TRAITS[c]));

  return [
    { t: '一夜の流れ', h: () => `
      <p class="lead">8人の団長が、夜ごとに「お店」と「戦い」をくり返します。体力がなくなると脱落。最後まで残れば優勝です。相手の7人はコンピューターです。</p>
      <ol class="flow"><li><b>お店</b>コインで団員とアイテムをそろえ、舞台に並べます。</li><li><b>戦い</b>「戦いへ」を押すと始まります。攻撃する相手は、オートなら自動で決まり、マニュアルなら自分で選びます。</li><li><b>決着</b>負けた側の団長だけが体力を失い、次の夜へ進みます。</li></ol>
      <h3>はじめに</h3>
      <ol><li>難易度をえらびます。</li><li>難易度に合わせて、「禁止カード」がランダムに配られます。</li><li>3人の候補から、団長を1人えらびます。体力はふつう${E.START_HP}です。</li></ol>
      <h3>コイン</h3>
      <p>団員やアイテムを手に入れるためのお金です。夜のはじめに、決まった枚数をもらえます。使い残しは次の夜へ持ちこせません。</p>
      ${table(['夜'].concat([1, 2, 3, 4, 5, 6, 7].map(String), '8から'), [['コイン'].concat([1, 2, 3, 4, 5, 6, 7, 8].map(gold))], 'num')}
      <h3>考える時間</h3>
      <p>時間の制限はありません。ページを閉じたり読みこみ直したりすると、そのゲームは消えます。</p>` },

    { t: 'お店', h: () => `
      <p class="lead">お店には団員が数人と、アイテムが1枚並びます。どれも、お店のランク以下のものです。</p>
      <h3>できること</h3>
      ${table(['すること', 'コイン', 'くわしく'], [
        ['団員を雇う', `${E.COST_BUY}`, `どのランクでも同じです。団長が「${E.CAPTAINS.roku.name}」なら、今のランクの団員は1枚安くなります。`],
        ['アイテムを買う', `1～${Math.max(...Object.keys(S).map(k => S[k].cost))}`, '値段は札の下に出ます。'],
        ['団員を売る', `${E.GAIN_SELL}もらう`, '舞台の団員をお店へ引っぱります。「極」でも同じです。'],
        ['入れ替え', `${E.COST_REROLL}`, '並んでいる団員とアイテムを、すべて新しくします。何度でもできます。'],
        ['取り置き', '0', '今の並びを次の夜まで残します。'],
        ['ランクを上げる', '下の表', '強い団員が並ぶようになります。'],
        ['アイテム強化', '1', '舞台に星霊がいる夜だけできます。']
      ])}
      <h3>お店のランク</h3>
      ${table(['ランク'].concat(R), [
        ['並ぶ団員'].concat(R.map(r => E.SHOP_SIZE[r] + '人')),
        ['次のランクへの費用'].concat(R.map(r => r < 6 ? E.UP_COST[r] : '最高')),
        ['新しく出る団員'].concat(R.map(r => kinds[r] + '種')),
        ['同じ団員の数'].concat(R.map(r => E.POOL_COPIES[r] + '人'))
      ], 'num')}
      <p>費用は、毎晩1ずつ安くなります。</p>
      <p>団員の数には限りがあり、8人で取り合います。売られた団員と、脱落した団長の団員は、お店に戻ります。</p>` },

    { t: '舞台と控え', h: () => `
      <p class="lead">画面のまん中が「舞台」、いちばん下が「控え」です。</p>
      <div class="two"><section><h3>舞台</h3><p>${E.MAX_BOARD}人まで置けます。戦うのは舞台の団員だけです。左から順に攻撃します。</p></section>
      <section><h3>控え</h3><p>団員とアイテムを合わせて${E.MAX_HAND}枚まで持てます。控えの団員は戦わず、力も働きません（「土中育成」と${names(['tanemaki', 'sennen'])}のほか）。</p></section></div>
      <h3>札の動かし方</h3>
      ${table(['どこから', 'どこへ', 'どうなるか'], [
        ['お店', '控え', '雇うだけで、まだ舞台には出しません。'],
        ['お店', '舞台', '雇って、すぐ舞台に出します。舞台がいっぱいなら控えに入ります。'],
        ['控え', '舞台', '団員を出します。「名乗り」はこのときに働きます。'],
        ['舞台', '舞台', '並び順を変えます。何度でも無料です。'],
        ['控え・お店の機巧', '舞台の機巧', '合体して1体になります。'],
        ['舞台', 'お店', '団員を売ります。']
      ])}
      <p>舞台にいる機巧どうしは、押して「合体する」を選ぶと重なります。</p>
      <p>舞台に出した団員は、控えに戻せません。</p>
      <h3>控えの使いどころ</h3>
      <ul><li>「土中育成」の団員を置いて、年輪を増やす（年輪の説明は「年輪・炭など」のページ）。</li><li>同じ団員が3人そろうのを待つ。</li><li>「名乗り」の団員やアイテムを、いちばん得な夜まで取っておく。</li></ul>
      <h3>控えがいっぱいのとき</h3>
      <p>控えは${E.MAX_HAND}枚までです。いっぱいのときに何かをもらうと、「どれを使うか」を選ぶ画面が出ます。1枚使うと、もらった物が控えに入ります。</p>
      <ul><li>「自分で空きを作る」を押すと、いったんお店にもどれます。売る、合体する、くべるなどで空きができると、自動で入ります。</li><li>もらうのをあきらめることもできます。</li><li>決めるまで、「戦いへ」は進みません。</li><li>控えも舞台もいっぱいのときに団員を雇うときも、同じ画面が出ます。</li></ul>` },

    { t: '符とは', h: () => `
      <p class="lead">「符」は、団員が持つ特別な力の呼び名です。</p>
      <p>${E.KW.map(k => `「${E.KEYWORDS[k].name}」`).join('')}の${E.KW.length}つです。持っている団員は、札の右側に名前が出ます。</p>
      <div class="marks">${[
        ['ward', 'shiomaneki', '最初に受けるダメージを0にして、割れます。「腐食」も防ぎます。次の夜には元に戻ります。'],
        ['guard', 'monban', '敵の攻撃を、先に受けます。攻撃されたときに受けるダメージは、「全体攻撃」も「腐食」で増えた分も、ぜんぶ半分です。戦いでは「かばうで半分」と出ます。自分から攻撃したときの打ち返しと、攻撃でないダメージは、そのまま受けます。'],
        ['venom', 'dokutoge', '攻撃し合った相手に、今の体力の半分を追加でダメージ。攻撃力4で体力10の相手を攻撃すると、4＋5で9ダメージです。機巧には9割になります。'],
        ['twin', 'nagare', '2回続けて攻撃します。1回目はダメージを受けません。'],
        ['cleave', 'dairyu', 'ねらった相手の両隣にも、同じダメージ。打ち返してくるのは、ねらった相手だけです。'],
        ['revive', 'kageboshi', `倒れると、1度だけ体力1で復活します。攻撃力と、ほかの符は残ります。${names(['tokoyo'])}が付ける「超怨恨」なら、2度復活します。`]
      ].map(r => `<section><div class="mc">${card(r[1])}</div><div><h3>${mark(r[0])}</h3><p>${r[2]}</p></div></section>`).join('')}</div>
      <h3>符を増やすには</h3>
            ${defs([
        ['かばう', nm('s', 'kinotate') + nm('s', 'kubiwa') + names(['ibara'])],
        ['護符', nm('s', 'omamori') + names(['nakagai', 'okami', 'daio']) + nm('c', 'raiden')],
        ['腐食', nm('s', 'dokubin') + names(['shinen'])],
        ['連撃', nm('s', 'waraji') + names(['ryusei', 'dancho'])],
        ['怨恨', nm('s', 'hane') + names(['tokoyo'])]
      ])}
      <p>焔族が団員をくべたときと、機巧が合体したときは、相手が持っていた符も受けつぎます（くべたときの「かばう」のほか）。</p>
      <h3>力が働くとき</h3>
      ${defs([
        ['名乗り', '舞台に出したときに、1度だけ。'],
        ['形見', '戦いで倒れたとき。「怨恨」で復活すれば、もう1度働きます。'],
        ['ターン開始時', 'お店が開いたとき。'],
        ['ターン終了時', '「戦いへ」を押したあと。左の団員から順に働きます。'],
        ['戦闘開始時', '最初の攻撃の前。'],
        ['～するたび', '何度でも働きます。']
      ])}` },

    { t: 'パワーアップ', h: () => `
      <p class="lead">団員を強くする方法は5つあります。</p>
      <h3>1. 3人そろえて「極」にする</h3>
      <div class="kiwami"><div class="mc">${card(ex)}</div><b>＋</b><div class="mc">${card(ex)}</div><b>＋</b><div class="mc">${card(ex, { atk: base.atk + 1, hp: base.hp + 2 })}</div><b>→</b><div class="mc">${card(ex, { golden: true, atk: g3.atk, hp: g3.hp })}</div></div>
      <p class="cap">「${esc(base.name)}」（${base.atk}/${base.hp}）3人のうち、1人だけ+1/+2されていた場合。${base.atk * 2}/${base.hp * 2}に、増えた分の+1/+2が足されて${g3.atk}/${g3.hp}になります。</p>
      <ul><li>舞台と控えで3人そろうと、自動で1人の「極」になり、控えに入ります。</li><li>元の攻撃力と体力は2倍。3人がそれまでに増やした分と、符も引きつぎます。</li><li>団員の力も2倍になります。</li><li>舞台に出すと、お店のランクより1つ上の団員を、3人の中から1人もらえます（最高はランク${E.MAX_RANK}）。</li></ul>
      <h3>2. お店のランクを上げる</h3><p>強い団員が並びます。勝ったときに相手へ与えるダメージも、「お店のランク」で決まる力も大きくなります。</p>
      <h3>3. アイテムを使う</h3><p>増えた攻撃力と体力も、付けた符も、ずっと残ります。</p>
      <h3>4. 団員と団長の力で育てる</h3>
      ${table(['いつ増えたか', 'いつまで残るか'], [['お店のあいだ', 'ずっと残ります。'], ['戦いのあいだ', 'その戦いだけです。'], ['「ずっと」と書いてある力', `戦いのあいだに増えても残ります。潮族の力、影の力、${names(FOREVER)}です。`]])}
      <p>力の数は、だんだん大きくなります。何といっしょに大きくなるかは、「年輪・炭など」のページにあります。</p>
      <h3>「これを強化する」</h3>
      <p>この文がある力は、働くほど強くなります。団員を押して「これを強化する」を押すと、強化の仕方が出ます。</p>
      ${table(['「' + D.eikyu.name + '」なら', '攻撃力', '増えた分'], (() => { let v = 40; return [0, 1, 2].map(k => { const r = E.upOf({ id: 'eikyu', up: k }).now, w = Math.ceil(v * r - 1e-9), o = [(k + 1) + '夜目 ' + r + '倍', v + ' → ' + w, '+' + (w - v)]; v = w; return o; }); })())}
      <ul><li>${names(['gishi'])}は、倍率ではなく、増える量そのものが大きくなります。団員を雇うたびに強化されます。</li><li>札の「強化2」は、2回強化したしるしです。</li><li>1人の団員が1夜に増えるのは、合わせて今の${E.COMP_X}倍までです（${names(['dairyu'])}だけは${E.DRAGON_X}倍まで）。小さい団員には、最低で増える量があります。</li></ul>
      <h3>5. 種族の力で育てる</h3><p>次の2ページにあります。</p>` },

    { t: '種族の力', h: () => `
      <p class="lead">札に書かれた力とは別に、種族ごとの力がいつも働きます。</p>
      ${defs(E.RACES.map(c => [kin(c), trait(c)]))}
      <p>「年輪」は、場に1つだけたまる数です。舞台や控えに森霊を置くと増えます。「炭」は、くべるための団員です。どちらも、次の「年輪・炭など」のページでくわしく説明します。</p>
      <p>「極」の団員は、この力も2倍になります。機巧の力だけは変わりません。</p>
      <h3>結束</h3>
      <p>舞台に同じ種族が${E.BOND[0]}人そろうと、その種族の力が${E.bondOf(E.BOND[0])}倍。${E.BOND[1]}人で${E.bondOf(E.BOND[1])}倍です。機巧は${E.bondOf(E.BOND[0], 'kiko')}倍と${E.bondOf(E.BOND[1], 'kiko')}倍です。</p>
      <ul><li>戦いのあいだは、始まったときの人数で決まります。</li><li>合体した機巧は、1体と数えます。</li></ul>
      <h3>ごひいき</h3>
      <p>舞台でいちばん多い種族（2人以上）が、お店のランク${E.FAVOR[0]}からは1人、ランク${E.FAVOR[1]}からは2人、必ず並びます。</p>
      <h3>種族の相性</h3>
      ${table(['種族', '得意な相手', '苦手な相手'], [
        [kin('homura'), kin('ushio') + '・' + kin('kage'), '大きい団員・' + kin('kiko')],
        [kin('ushio'), '「腐食」で' + kin('kiko'), kin('homura')],
        [kin('kage'), '「腐食」で' + kin('kiko'), kin('homura')],
        [kin('kiko'), kin('homura'), '「腐食」を持つ相手']
      ])}
      <p>焔族でも、${names(['entei'])}の「腐食」は機巧によく効きます。</p>
      <h3>全種族</h3>
      <p>${names(Object.keys(D).filter(id => D[id].clan === 'all'))}は、どの種族としても数え、6種族の力をすべて持ちます。</p>
      <h3>無所属</h3><p>種族の力を持ちません。</p>` },

    { t: '年輪・炭など', h: () => `
      <p class="lead">種族ごとに、だんだん大きくなる数が1つあります。その数が大きくなると、団員の力も大きくなります。</p>
      <p>押すと、その説明へ進みます。今の数は、お店の画面に「年輪 35」「炭 5」のように出ます。</p>
      <div class="kinl"><button type="button" data-act="kin" data-kin="kiko"><b>店の機巧</b>${kin('kiko')}<i>お店の機巧に付く強化。機巧にアイテムを使うと増える。</i></button><button type="button" data-act="kin" data-kin="mori"><b>年輪</b>${kin('mori')}<i>場に1つだけたまる数。森霊を舞台や控えに置くと増える。</i></button><button type="button" data-act="kin" data-kin="ushio"><b>潮の力</b>${kin('ushio')}<i>「護符」が割れたとき、潮族の攻撃力と体力が増える量。</i></button><button type="button" data-act="kin" data-kin="homura"><b>炭</b>${kin('homura')}<i>くべるための団員。3人くべるごとに大きくなる。</i></button><button type="button" data-act="kin" data-kin="kage"><b>影の力</b>${kin('kage')}<i>倒れたとき、影の攻撃力と体力が増える量。</i></button><button type="button" data-act="kin" data-kin="hoshi"><b>アイテム強化</b>${kin('hoshi')}<i>アイテムの効き目が増える割合。コイン1枚で増やす。</i></button><button type="button" data-act="kin" data-kin="rank"><b>お店のランク</b><span>そのほか</span><i>種族に関係なく、力の数を大きくする。</i></button></div>
      <h3 class="kinh" id="kin-kiko">店の機巧（機巧）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>舞台の機巧にアイテムを使うと、上がった分だけ、お店の機巧もずっと上がります。</p>
      <ul><li>「店の機巧 +5/7」は、攻撃力5、体力7のことです。</li><li>${nm('s', 'ozara')}のように味方全員に効くアイテムは、1人分だけ数えます。</li><li>${names(['zenmai', 'haihin'])}が戦いで出す機巧には、この半分が付きます。</li><li>${names(['kumitate', 'seikou'])}が出す歯車兵は、出した団員の大きさで決まります。合体して大きくするほど、歯車兵も大きくなります。</li><li>${names(['bakuretsu'])}のダメージも、攻撃力の半分だけ増えます。</li></ul>
      <h4>合体</h4>
      <p>お店か控えの機巧を、舞台の機巧に重ねると1体になります。攻撃力、体力、符、力を全部足します。元には戻せません。</p>
      <ul><li>舞台の機巧どうしは、片方を押して「合体する」をえらび、残す機巧を押します。</li><li>重ねるときにも「名乗り」は働きます。</li><li>舞台がいっぱいでも合体できます。</li><li>${names(['nejimaki'])}に重ねると、重ねた機巧の攻撃力と体力の半分が、さらに足されます。</li><li>重ねたほうの機巧を「素材」と言います。${names(['shiro'])}がいると、素材の攻撃力と体力の一部が、味方全員に足されます。</li></ul>
      <h3 class="kinh" id="kin-mori">年輪（森霊）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>場に1つだけたまる数です。団員を売っても減りません。</p>
      ${defs([
        ['年輪の数だけ大きくなる力', `${names(E.RINGERS)}<br>${names(['tsuta'])}は、この2倍です。`],
        ['年輪の半分だけ大きくなる力', names(E.HALFERS)],
        ['森霊の種族の力', `年輪${E.RSTEP}ごとに、1大きくなります。`]
      ])}
      <p>たとえば、「${D.kumanushi.name}」が自分に足す量、「${D.wakagi.name}」が味方に足す量、種族の力は、こう変わります。</p>
      ${table(['年輪', '森の主', '若木', '種族'], [0, 10, 20, 40].map(n => [String(n), '+' + (5 + n), '+' + (2 + E.halfOf(n)), '+' + E.leafOf({ ring: n })]))}
      <h4>年輪の増やし方</h4>
      <ul><li><b>舞台</b>: ${names(['mebuki', 'kinoko', 'kataribe', 'kumanushi', 'wakagi'])}の力が1回働くたびに、1増えます。${names(['okina'])}は、毎晩4増やします（年輪を2増やす力が、自分の力で2回働くため）。</li><li><b>控え</b>: ${names(Object.keys(D).filter(id => D[id].rest).concat('tanemaki'))}を置くと、1人につき毎晩${E.REST}増えます。何人置いても、その分だけ重なります。</li><li>「極」は、増える量も、増やす年輪も2倍です。</li><li>今夜増えた分は、舞台の団員には次の夜から効きます。</li></ul>
      <h4>土中育成</h4>
      <p>控えに置くと、毎晩、年輪を${E.REST}増やします。そのあと、自分の攻撃力と体力も、年輪の数だけ上がります。</p>
      <ul><li>${names(['sennen'])}は、控えにいても、毎晩「ターン終了時」の力で舞台の味方を強くします。年輪が1たまるごとに、倍率が${E.SAP / 100}倍上がります。</li><li>控えの団員は戦えません。舞台がいっぱいの夜は、控えに置くだけ得です。</li></ul>
      <h3 class="kinh" id="kin-ushio">潮の力（潮族）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>「護符」が割れるたびに、潮族がずっと増える量です。はじめは${ui.say(`+${E.WAVE}/+${E.WAVE}`)}です。</p>
      <ul><li><b>増やす団員</b>: ${names(['odoriko', 'banto'])}</li><li><b>いっしょに大きくなる力</b>: ${names(E.WAVERS)}</li></ul>
      <h3 class="kinh" id="kin-homura">炭（焔族）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <h4>くべる</h4>
      <p>団員を、舞台の焔族に重ねると燃えます。攻撃力、体力、符を、全部その焔族に渡します。「かばう」は渡せません。元には戻せません。</p>
      <ul><li>お店と控えの札: 焔族の上に重ねて少し待ち、「くべる」と出たら離します。</li><li>舞台の団員: 押して「くべる」をえらび、強さを渡す焔族を押します。</li><li>焔族がくべるたびに、さらに${ui.say(`+${E.FLAME}/+${E.FLAME}`)}。「極」と結束で増えます。</li><li>控えの「極」は、先に舞台へ出すまでくべられません。</li></ul>
      <h4>炭</h4>
      <p>くべるための団員です。もとは攻撃1・体力1。${E.COAL}人くべるごとに、どちらも1ずつ大きくなって出てきます。</p>
      <ul><li><b>くべる</b>: 焔族を強くします。</li><li><b>売る</b>: 舞台に出してから売ると、コイン1枚です。</li><li><b>「極」にする</b>: 3人そろうと「極」になります。舞台に出すと、上のランクの団員を1人もらえます。団長が「${E.CAPTAINS.yami.name}」のときは、なりません。</li><li><b>控えに加える団員</b>: ${names(['haikaburi', 'sumiuri'])}</li><li><b>そのままくべる団員</b>: ${names(['hifuki', 'bakuchiku', 'hanabi'])}</li></ul>
      <h4>炭といっしょに大きくなる力</h4>
      <p>${names(E.COALERS)}</p>
      <p>焔族の種族の力も、炭が${E.FSTEP}大きくなるごとに1増えます。</p>
      <p>たとえば、「${D.funka.name}」のダメージ、「${D.bakuchiku.name}」が味方に足す量、種族の力は、こう変わります。</p>
      ${table(['くべた人数', '炭', '噴火獣', '爆竹', '種族'], [0, 9, 18, 36].map(n => { const c = E.coalOf({ burnt: n }); return [n + '人', c + '/' + c, String(2 * c), '+' + (2 + c), '+' + E.flameOf({ burnt: n })]; }))}
      <h4>全体攻撃</h4>
      <p>敵全員に、同時にダメージを与えます。「怨恨」と、「護符が割れるたび」「倒れるたび」の力を働かせません。「形見」は働きます。</p>
      <h3 class="kinh" id="kin-kage">影の力（影）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>倒れるたびに、影がずっと増える量です。はじめは${ui.say(`+${E.SHADE}/+${E.SHADE}`)}です。</p>
      <ul><li><b>増やす団員</b>: ${names(['kagenui', 'yotaka', 'nakime', 'kagemusha'])}</li><li><b>攻撃力だけを増やす団員</b>: ${names(['hakamori'])}</li><li><b>いっしょに大きくなる力</b>: ${names(E.SHADERS)}</li></ul>
      <h3 class="kinh" id="kin-hoshi">アイテム強化（星霊）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>舞台に星霊がいる夜は、コイン1枚で、アイテムで上がる攻撃力と体力を、ずっと「ランク×3」%増やせます。</p>
      <ul><li>星霊1人につき、1夜に1回。ランクの高い星霊から使います。</li><li>「極」と結束で、さらに増えます。</li><li>端数は切り上げ。${nm('s', 'onigiri')}（+2/+2）は、1%の強化でも+3/+3になります。</li><li><b>さらに増やす団員</b>: ${names(['deshi', 'kenja'])}</li><li>団長が${nm('c', 'hagane')}なら、ボタンは無料で、星霊がいない夜も1回使えます。1回ごとに、さらに「お店のランク×${E.HAGANE}」%多く増えます。</li><li><b>強化が乗る力</b>: ${names(E.ITEMERS)}</li></ul>
      <h3 class="kinh" id="kin-rank">お店のランク（そのほか）<button type="button" class="kinup" data-act="kin">一覧へ</button></h3>
      <p>次の団員の力は、お店のランクが上がると大きくなります。</p>
      <p>${names(E.RANKERS)}</p>
      ` },

    { t: '組み合わせ', h: () => `
      <p class="lead">1つの種族を中心にそろえ、ほかの種族から1人か2人借ります。</p>
      <h3>夜ごとの進め方</h3>
      ${defs([['はじめの夜', '種族にこだわらず、強い団員を雇います。'], [`ランク${E.FAVOR[0]}から`, `種族を決めて、${E.BOND[0]}人をめざします。`], [`ランク${E.FAVOR[1]}から`, `${E.BOND[1]}人そろえて、種族の力を${E.bondOf(E.BOND[1])}倍にします。`]])}
      <h3>種族ごとの戦い方</h3>
      ${defs([
        ['kiko', ['haguruma', 'drone', 'nejimaki', 'taisho'], '機巧にアイテムを使ってお店の機巧を強くし、合体で「かばう」を持つ大きな1体を作る。'],
        ['mori', ['kumanushi', 'wakagi', 'kataribe', 'okina'], '年輪をためて、毎晩育つ量を大きくする。「土中育成」の団員は控えに置く。'],
        ['ushio', ['nakagai', 'okami', 'odoriko', 'kaijin'], '「護符」を多く貼って何度も割らせ、増える量も大きくする。'],
        ['homura', ['sumiuri', 'hifuki', 'gouka', 'entei'], '「炭」や団員をくべて炭を大きくし、「全体攻撃」で敵全員を削る。'],
        ['kage', ['kageboshi', 'kagenui', 'nakime', 'tamakui'], '倒れるほど強くなる。「怨恨」で2度倒れさせ、増える量も大きくする。'],
        ['hoshi', ['nagare', 'odorite', 'inseki', 'futago'], '毎晩「アイテム強化」を使い、「連撃」を持つ団員にアイテムを重ねる。']
      ].map(x => [kin(x[0]), `${x[2]}<br>${names(x[1])}`]))}
      <h3>ほかの種族から借りる</h3>
      ${defs([
        ['「怨恨」を付ける', `${names(['tokoyo'])}　潮族なら「護符」が2度割れ、機巧なら大きな1体が復活します。`],
        ['「護符」を付ける', `${names(['nakagai', 'okami'])}　${names(['kaijin'])}がいれば、割れるたびに育ちます。`],
        ['「連撃」を付ける', `${names(['ryusei'])}　右には、「腐食」を持つ団員か、攻撃力の高い団員を置きます。`],
        ['「腐食」を付ける', `${names(['shinen'])}　大きく育った機巧によく効きます。`],
        ['味方が敵を倒して全員を育てる', names(['karitori'])],
        ['ほかの種族にくべさせる', names(['hanabi'])],
        ['お店の団員を強くする', `${names(['gishi'])}　雇うたびに、増える量も大きくなります。`],
        ['味方を出すたびに全員を育てる', names(['yakusha'])],
        ['「ターン終了時」を増やす', `${names(['okina', 'tanemaki'])}　${names(['hifuki', 'odoriko', 'kagenui', 'eikyu'])}と組めます。`],
        ['アイテムを強くする', `${names(['deshi', 'kenja'])}　${names(['odorite', 'furashi', 'suisei'])}がいると、さらに伸びます。`],
        ['アイテムを使うたびに育つ', `${names(['hokuto', 'rikishi'])}　${names(['hokuto'])}は、ゲームを通して使ったアイテムが多いほど、1回に増える量も大きくなります。`],
        ['合体で全員を育てる', `${names(['shiro'])}　舞台の大きな機巧を素材にするほど、味方全員が大きく育ちます。`],
        ['味方が攻撃するたびに育つ', `${names(['kensei'])}　「連撃」を持つ味方が多いほど、早く育ちます。`]
      ])}
      <h3>回数を増やす</h3>
      <p>${names(['yakusha'])}は「名乗り」を、${names(['okina'])}は「ターン終了時」を、${names(['komori'])}は「形見」を、${names(['futago'])}は毎晩${E.TWICE}回までアイテムを、2回働かせます。「極」なら3回です。同じ団員が2人いても、回数は増えません。</p>
      <p>${names(['futago'])}が2回働かせるのは、${E.STACK.map(i => nm('s', i)).join('')}です。ほかのアイテムは、回数に数えません。</p>
      <h3>かばう</h3>
      <p>${names(['monban', 'soken'])}は、「かばう」を持つ味方が多いほど強くなります。アイテム${nm('s', 'kinotate')}${nm('s', 'kubiwa')}で増やせます。</p>
      <h3>種族を混ぜる</h3>
      <p>${names(['gakushi', 'yose'])}は、種族がばらばらなほど強くなります。</p>` },

    { t: 'アイテム', h: () => `
      <p class="lead">アイテムは、1回だけ使える札です。1夜に何枚でも使えます。</p>
      <ul><li>「団員に重ねる」札は、舞台の団員に重ねます。「舞台で使う」札は、舞台に出すだけで働きます。</li><li>お店から直接重ねると、買ってすぐ使えます。</li></ul>
      <h3>行商人</h3>
      <p>第${E.PEDDLER.nights.join('夜と第')}夜の始めに来て、${E.PEDDLER.goods.map(i => nm('s', i)).join('')}から1つ、ただでくれます。「アイテム 禁止」のときは来ません。</p>
      <h3>関所</h3>
      <p>${nm('s', 'shokyu')}と${nm('s', 'chukyu')}は、使った人のお店だけに働きます。弱い団員が出なくなり、上のランクの団員に会いやすくなります。お店のランクが、止めるランクより上がってから使うのがおすすめです。</p>
      <h3>全${Object.keys(S).length}種</h3>
      <div class="list">${Object.keys(S).map(id => `<section><span class="ic" ${img('s', id)}></span><div><h4>${esc(S[id].name)}</h4><p>${esc(ui.say(S[id].text))}</p></div><span class="meta">ランク${S[id].rank}<b>${S[id].cost}</b></span></section>`).join('')}</div>` },

    { t: '団長の力', h: () => `
      <p class="lead">「いつも」の力は自動で働きます。「使う力」は、コインを払って1夜に1回使えます。</p>
      <div class="list">${Object.keys(E.CAPTAINS).map(id => { const c = E.CAPTAINS[id]; return `<section>${por(id)}<div><h4>${esc(c.name)}</h4><p>${esc(ui.say(c.text))}</p></div><span class="meta">${c.skill ? `使う力<b>${c.skill.cost}</b>` : 'いつも'}</span></section>`; }).join('')}</div>` },

    { t: '難易度と禁止カード', h: () => `
      <p class="lead">難しいほど「禁止カード」が増え、相手のコインも多くなります。</p>
      ${table(['難易度', '禁止カード', '相手のコイン'], Object.keys(E.LEVELS).map(k => { const l = E.LEVELS[k]; return ['<span class="nw">' + l.name + '</span>', l.cards ? l.cards + '枚' : 'なし', l.foe ? `${l.each > 1 ? '1夜おきに' : '毎晩'}${l.foe > 0 ? l.foe + '枚多い' : -l.foe + '枚少ない'}` : 'あなたと同じ']; }))}
      <p>相手のコインが変わるのは、第3夜からです。</p>
      <h3>禁止カード 全${Object.keys(E.BANS).length}種</h3>
      <p>ランダムに配られ、最後の夜まで、あなただけに働きます。</p>
      <div class="list">${Object.keys(E.BANS).map(k => `<section><span class="ic" style="background-image:url(img/b_${k}.webp)"></span><div><h4>${esc(E.BANS[k].name)} 禁止</h4><p>${esc(ui.say(E.BANS[k].text))}</p></div></section>`).join('')}</div>
` },

    { t: 'ストーリー', h: () => `
      <p class="lead">タイトルの「ストーリー」から、${E.TALES.length}つの章を順に遊びます。</p>
      <h3>ふつうの対戦とのちがい</h3>
      <ul><li>相手は3人です。あなたが最後まで残ると、章をクリアします。</li><li>体力は${E.TALES[0].hp}で始まります（${E.CAPTAINS.gon.name}は、いつもどおり多く始まります）。</li><li>お店に並ぶ種族は、章ごとに決まっています。</li><li>章ごとに「きまり」とボスがいます。対戦中に「きまり」を押すと、内容とヒントを読めます。</li><li>禁止カードはありません。</li></ul>
      <h3>クリアすると</h3>
      <ul><li>相手だった団長が仲間になり、次の章から団長にえらべます。</li><li>「お土産」をもらえます。次の章から、1つだけ持っていけます。</li><li>「合言葉」が出ます。ほかのスマホやパソコンで入れると、続きから遊べます。</li></ul>
      <h3>負けたとき</h3>
      <p>何度でもやり直せます。負けるたびに応援が付き、毎晩のコインが1枚多くなります（${E.CHEER_MAX}枚まで）。</p>
      <h3>お土産</h3>
      ${table(['お土産', '力'], E.TALES.map(t => ['<span class="nw">' + E.GIFTS[t.gift].name + '</span>', E.GIFTS[t.gift].text]))}` },
    { t: '戦いと勝敗', h: () => `
      <p class="lead">どちらかの舞台の団員がいなくなると決着です。</p>
      <h3>オートとマニュアル</h3>
      ${defs([
        ['オート', '攻撃する相手は、自動で決まります。'],
        ['マニュアル', '自分の団員が攻撃する相手を、自分で選びます。相手の札には「倒せる」「残り5」などの見こみが出ます（団員の力で変わる分は入りません）。']
      ])}
      <p>「戦いへ」のそばのスイッチで切り替えます。</p>
      <h3>攻撃の順番</h3>
      <ol><li>団員の多い側から始めます。同じ数ならランダムです。</li><li>左端の団員から順に、敵と味方が1人ずつ交互に攻撃します。攻撃力0の団員は攻撃しません。</li><li>自動のときは、ねらう相手はランダムです。「かばう」がいれば、その中から選ばれます。</li><li>おたがいの攻撃力の分だけ、体力が減ります。</li></ol>
      <h3>戦闘開始時の順番</h3>
      <p>団長の力、先に攻撃する側の団員、相手側の団員の順です。団員は左から順に働きます。</p>
      <h3>倒れた団員</h3>
      <p>次の夜には全員が戻ります。戦いの途中で呼び出された団員は、その戦いだけです。舞台が${E.MAX_BOARD}人でいっぱいだと、呼び出せません。</p>
      <h3>負けたときのダメージ</h3>
      <p class="formula">勝った団長のお店のランク ＋ 生き残った団員のランクの合計</p>
      <p>お店のランク3の団長が、ランク2とランク3の団員を残して勝つと、3＋2＋3で8ダメージです。引き分けなら、どちらも減りません。</p>
      ${table(['夜', '1回のダメージの上限'], [['第1夜～第3夜', E.dmgCap(3)], ['第4夜～第7夜', E.dmgCap(7)], ['第8夜から', 'なし']], 'num')}
      <h3>脱落と順位</h3>
      <p>体力が0になると脱落です。同じ夜なら、体力の低いほうが下の順位になります。</p>
      <h3>相手の決まり方</h3>
      <p>団長の一覧で「次」と出ている団長が、次の相手です。残りの人数が奇数のときは、1人が、最後に脱落した団長の「幻」と戦います。</p>` }
  ];
};
})();
