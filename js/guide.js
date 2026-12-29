// 利用ガイド：メイン画面を出したときに「ガイドを表示しますか？」と聞き、
// 「表示する」なら、メイン画面（できること・メイン画面・入り方）と、各画面（スコア記録・精算・スコアのキーパッド・誰が誰に払うか）を開いたときに、吹き出しで使い方を順に出す。
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順。main の後）。
//
// ・ガイドの状態はこの端末だけ（localStorage `mj-guide`：{ on, seen: { 画面: 1 } }）。各画面は1回ずつ出す
// ・聞くのはこのタブで1回だけ（sessionStorage `mj-guide-asked`）

// 吹き出し1つ＝{ sel：説明する場所（なければ画面の真ん中に出す）, text：文, html：画像つきの説明, up：明るくする範囲を広げる親,
//   opt：場所が出ていないときも飛ばさず、画面の真ん中に出す }
const INTRO = `<h3>雀帳でできること</h3>
<p>📱 <b>スコアをみんなのスマホで入力・共有</b>：入力はリアルタイムでみんなの画面に反映されます。紙に書かなくていいし、紙を見に行かなくても自分のスマホでスコアを確認できます。</p>
<img src="guide/score.png" alt="スコア記録の画面" width="328" height="277">
<p>🧮 <b>便利ツールでスコアの計算が楽に</b>：終わったときの点数からスコアを計算できます。</p>
<p>💴 <b>場代の計算もできる</b>：誰がいくら立て替えたかを入れると、終わったあとの「誰が誰に何円払う？」がすぐわかります。フード・ドリンクなどの個別費用にも対応しています。</p>
<img src="guide/seisan.png" alt="精算結果" width="328" height="214">
<img src="guide/pay.png" alt="誰が誰に何円払うか" width="328" height="116">`;
const GUIDES = {
  home: () => [
    { html: INTRO },
    { text: "ここがメイン画面です。卓（みんなでスコアを入れる場所）を作ったり、メンバーの卓に入ったり、今までの実績を見たりできます。" },
    // 卓への入り方：開き方で文を変えない（前にもらったリンクから開いて、新しく卓を作る人もいるので）。
    // 卓番号のカードが出ていればそこを明るくし、出ていなければ画面の真ん中に同じ文を出す
    { sel: "#linkcard", opt: true, text: "メンバーから送られたリンク（URL）を開くと、メイン画面のいちばん上に、その卓の番号が出ます。その卓に入るときは「この卓に入る」を押してください。" },
    { sel: "#joinno", up: ".card", text: "部屋ID（6桁）を教えてもらったときは、部屋IDを入れて「参加」を押してください。" },
    { sel: "#create", up: ".card", text: "自分で新しい卓を作る人（代表者）は、「新しい卓を作る」を押してください。卓ができたら「URLをコピー」でメンバーに送ります。卓は最後の更新から24時間たつと閲覧のみになり、編集できなくなります。後日また遊ぶときは、新しい卓を作ってください。" },
    { sel: "#recbtn", up: ".card", text: "今までの実績です。専用のIDを作成すれば、卓の画面の「📌 実績に記録」で記録した卓の結果（スコア・順位・精算）を、「今までの実績を見る」でまとめて見られます。IDはメールアドレスなどの登録なしで、自分で決めて作れます。" },
    // ホーム画面に追加の欄は、スマホ・タブレットで、まだ追加していないときだけ出ている（出ていなければ飛ばす）
    { sel: "#a2hsbtn", up: ".card", text: "このアプリを今後も使ってくれる人は、ホーム画面に追加してください。アプリのようにワンタップで開けます。" },
    { sel: "#applink", text: "友達にもシェアしてください。「このアプリのリンクをコピー」を押すと、このアプリのリンクがコピーされます。" },
  ],
  games: [
    { sel: "#tabs", text: "「スコア記録」は1半荘ごとのスコアを記録する画面、「精算」は1日の結果と場代などの精算をする画面です。上のタブで切り替えます。スコア記録だけ使って場代は手で計算しても、スコアは紙に書いて場代の精算だけ使っても大丈夫です。" },
    { sel: "#members2", text: "代表者がメンバーの名前を入れます。人数は右上の − ＋ で変えられます（精算と共通）。4麻を5人で交代しながら打つときも、5人にしておけば大丈夫です。" },
    { sel: "#rulesum", up: ".card", text: "ルールの設定です。終わったときの点数からスコアを自動で計算する機能を使う場合は、代表者がルール（何麻か・持ち点・返し・ウマなど）を設定してください。" },
    { sel: "[data-k=gv]", text: "1半荘ごとのスコア（例 +22.5）を、表のスコアの欄に入れます。代表者がまとめて入れなくても、メンバーがそれぞれ自分のスマホで入れられます。スコアの欄をタップすると、専用のキーパッドが開きます。キーパッドでは、点数からスコアを計算したり、ほかの人の入力に合わせて合計が0になるスコアを自動で入れたりできます。" },
    { sel: "[data-act=gadd]", text: "半荘を増やすときは「＋ 半荘を追加」を押します。全員のスコアを入れ終わって合計が0になると、次の半荘の行は自動で増えます。表の左の番号を押すと、その半荘を削除できます。" },
    { sel: "#share", text: "「URLをコピー」してメンバーに送ると、開くだけで同じ卓に入れます。入力はみんなの画面にすぐ反映されます。" },
    { sel: "#rbmenu", menu: true, text: "「☰ メニュー」を押すと、このボタンが出ます。ガイドモードのON／OFF、操作方法、ご意見、実績に記録（自分のIDに、この卓の結果を記録）、履歴（変更の記録・前の時点に戻す）、過去の設定を引き継ぐ（前に使った卓のメンバー・ルール・レートを、この卓に入れる）です。" },
  ],
  pad: [
    {
      sel: "#cpad .cpe",
      html: `<p>ここには<b>点数ではなく、スコア</b>を入力してください。</p><p>例：3位・15,000点で終わったとき → <b>−25</b><br><small>（25,000点持ち・30,000点返し・ウマ10-30 の場合）</small></p>`,
    },
    {
      sel: "#cpx [data-cp=auto]",
      html: `<p>合計を0に（自動）：ほかの人の入力に合わせて、合計が0になるスコアが自動で入ります。全員が入れるまでは空欄です。</p><p><b>1つの半荘で使えるのは1人だけ</b>です（2人以上が押すと、どちらも空欄のままになります）。</p><p>四捨五入や五捨六入のルールでは、1人ずつ計算すると合計が0にならないことがあるため、1位のスコアはほかの人のスコアから計算します。<b>1位の人はこのボタンを押してください。</b></p>`,
    },
    { sel: "#cpx [data-cp=out]", text: "未参加：その半荘に入っていない人は、「未参加」を押すと「-」になります。" },
    {
      sel: "#cpx [data-cp=tool]",
      html: `<p>点数⇔スコア：終わったときの点数からスコアを計算できます（スコア→点数で、自分の計算したスコアの検算も可能）。ルールが設定されていない場合は、初回のみルールの設定が必要です。</p><p>押すと、この画面が開きます。</p><img src="guide/tool.png" alt="点数⇔スコアの画面" width="366" height="612">`,
    },
    { sel: "#cpad [data-cp=ok]", text: "打ち終わったら「入れる」を押します。入れたスコアは、みんなの画面にリアルタイムで反映されます。" },
  ],
  seisan: [
    { sel: "#gimport", text: "スコア記録の合計を、下の「最終スコア」にまとめて取り込みます。取り込んだ内容は、みんなの画面にリアルタイムで反映されます。" },
    { sel: "#custom", up: ".card", text: "レート（スコア1あたりのpt）を選びます。" },
    { sel: "#scores", text: "1日の合計スコアです。取り込まずに直接入れることもできます。" },
    { sel: "#fee", up: ".card", text: "場代の合計と、誰がいくら立て替えたかを入れます。" },
    { sel: "#wOn", up: "label", text: "途中参加の人や、場代を払わない人がいるときはチェックします。人ごとの割合（半分なら0.5、払わないなら0）で場代を分けられます。" },
    { sel: "#exOn", up: ".card", text: "フード・ドリンクなど、人ごとにかかった費用があるときはチェックして入れます。誰が立て替えたかも選べます。" },
    { sel: "#transfers", text: "精算結果：人ごとの pt と、場代などの±円が出ます。" },
    { sel: "#payopen", text: "誰が誰に何円払うかは、「💴 誰が誰に払うかを計算」から計算できます。" },
  ],
  pay: [
    { sel: ".payfee", text: "場代などの±円は、精算の入力から自動で入ります。" },
    { sel: "[data-pay=v]", text: "調整用：場代など以外にも精算したい額があるときに使います。受け取る額は＋、払う額は−で入れてください。使わない場合は空欄のままで大丈夫です。調整用の金額（内訳）は、卓が閲覧のみになったあと自動で削除されます（誰が±何円か・誰が誰に何円払うかの結果は残ります）。" },
    { sel: ".paycalc", text: "「精算する」を押すと、誰が誰に何円払うかが出ます。" },
  ],
};
let guide = { on: false, seen: {} };
try {
  guide = { ...guide, ...JSON.parse(localStorage.getItem("mj-guide")) };
} catch (e) {}
const guideSave = () => {
  try {
    localStorage.setItem("mj-guide", JSON.stringify(guide));
  } catch (e) {}
  rGuideBtn();
};
// 卓の上のバーの「ガイド」トグル：オンにすると、卓の中の各画面のガイドをもう一度出す
function rGuideBtn() {
  document.querySelectorAll(".gtog").forEach((b) => {
    b.classList.toggle("on", !!guide.on);
    b.setAttribute("aria-pressed", guide.on ? "true" : "false");
    b.textContent = guide.on ? "ガイドモード ON" : "ガイドモード OFF";
  });
}
document.addEventListener("DOMContentLoaded", rGuideBtn);
if (document.readyState !== "loading") setTimeout(rGuideBtn);
document.addEventListener("click", (e) => {
  if (!e.target.closest(".gtog")) return;
  if (guide.on) {
    guide.on = false;
    guideSave();
    if (gNow) gEnd();
    return;
  }
  // 全部の画面をまだ見ていないことにする（卓の中では、メイン画面のガイドは見たことにする）
  guide = { on: true, seen: room ? { home: 1 } : {} };
  guideSave();
  guideCheck(guideCur());
});
// いま開いている画面のガイドの名前
const guideCur = () => (!room ? "home" : padEl && padScore() ? "pad" : $("#pay") && !$("#pay").hidden ? "pay" : S.mode);
// 「操作方法」ボタン：長押しの使い方を知らせてから、いま開いている画面のガイドを出す（ガイドモードは変えない）
const HOW = "わからないボタンは、長押しすると、そのボタンの説明が出ます。\n続けて、この画面の使い方を説明します。";
document.addEventListener("click", (e) => {
  if (!e.target.closest(".ghow")) return;
  guideCheck(guideCur(), true, { text: HOW });
});

// ===== ボタンの長押し（0.5秒）で、そのボタンの説明を出す =====
// 上から順に探して、最初に当てはまった説明を出す（説明のないボタンは何もしない）
// 説明の文は、利用ガイド（GUIDES）にあるものはそれを使い回す：G("画面", "ガイドの sel")
const G = (g, sel) => ({ g, sel });
const HELP = [
  // 上のバー
  [".gtog", "ガイドモード：ON にすると、各画面を開いたときに使い方の説明が出ます。OFF にすると出ません。"],
  [".ghow", "操作方法：わからないボタンの長押しのしかたと、いま開いている画面の使い方を説明します。"],
  ["#a2hsTop, #a2hsbtn, [data-help=a2hs]", G("home", "#a2hsbtn")],
  ["#menubtn", "メニュー：ガイドモード・操作方法・ご意見・実績に記録・履歴・過去の設定を引き継ぐのボタンを出します。"],
  ["#presetbtn", "過去の設定を引き継ぐ：この端末で前に使った卓（最大5つ）から、メンバー（名前・人数）・ルール・レートを選んで、この卓に入れます。今の卓の内容は上書きされます。"],
  ["#linkbtn", "実績に記録：この卓の結果を、自分のIDの「今までの実績」に記録します。自分がどのプレイヤーだったかを選びます。"],
  ["#histbtn", "履歴：この卓の変更の記録です。前の時点の内容に戻すこともできます。"],
  ["#share", G("games", "#share")],
  ["#leave", "退出：この卓を出て、メイン画面に戻ります。卓の内容は消えません。"],
  ["#histclose", "閉じる：履歴を閉じます。"],
  ["[data-help=hist]", "変更履歴：この卓の変更の記録です。「この時点に戻す」で、その時刻の内容に戻せます。"],
  ["[data-mode]", G("games", "#tabs")],
  // メイン画面
  ["#linkgo, [data-help=link]", G("home", "#linkcard")],
  ["#resumeBtn, [data-help=resume]", "前回の卓：前に入っていた卓です。「続きから開く」で戻れます。"],
  ["#create, [data-help=create]", G("home", "#create")],
  ["#join, [data-help=join]", G("home", "#joinno")],
  ["#recbtn, [data-help=rec]", G("home", "#recbtn")],
  ["#fbH, #fbbtn", "ご意見：使ってみた感想や、困ったこと・ほしい機能などを送れます。お名前やIDは送られません。"],
  ["#applink", G("home", "#applink")],
  // メンバー
  ["#minus2, #minus", "人数を1人減らします（スコア記録と精算で共通）。"],
  ["#plus2, #plus", "人数を1人増やします（スコア記録と精算で共通）。"],
  ["[data-help=members]", G("games", "#members2")],
  // スコア記録
  ["[data-tm=rset], [data-help=rules]", G("games", "#rulesum")],
  ["[data-tm=rview]", "ルールを見る：設定したルールを確認・変更します。"],
  ["[data-help=scores]", G("games", "[data-k=gv]")],
  ["[data-act=gdel]", "半荘の番号：押すと、その半荘を削除します（削除の前に確認が出ます）。"],
  ["[data-act=gsign], [data-act=sign]", "＋／−：スコアのプラス・マイナスを切り替えます。"],
  ["[data-act=gadd]", G("games", "[data-act=gadd]")],
  ["[data-act=gfill], [data-act=fill]", "最後の人で0に合わせる：まだ入れていない最後の1人のスコアを、合計が0になるように入れます。"],
  ["#tool2btn", "その他の便利機能：スコアから点数を逆算して確認したり、点棒の数から点数を数えたりできます。"],
  // キーパッド
  ["#cpad [data-cp=auto]", G("pad", "#cpx [data-cp=auto]")],
  ["#cpad [data-cp=out]", G("pad", "#cpx [data-cp=out]")],
  ["#cpad [data-cp=tool]", G("pad", "#cpx [data-cp=tool]")],
  ["#cpad [data-cp=ok]", G("pad", "#cpad [data-cp=ok]")],
  ["#cpad [data-cp=cancel]", "キャンセル：打った内容を取り消して、キーパッドを閉じます。"],
  ["#cpad [data-cp=bs]", "1文字消します。"],
  ["#cpad [data-cp=c]", "C：打った内容を全部消します。"],
  ["#cpad [data-cp=eq]", "＝：打った式（例 30000−25000）を計算します。"],
  // 精算
  ["#gimport", G("seisan", "#gimport")],
  ["[data-rate], [data-help=rate]", G("seisan", "#custom")],
  ["[data-help=final]", G("seisan", "#scores")],
  ["[data-help=fee]", G("seisan", "#fee")],
  ["[data-act=full]", "全額：この人が場代を全額立て替えたことにします。"],
  ["[data-help=weight]", G("seisan", "#wOn")],
  ["[data-help=extra], [data-help=exon]", G("seisan", "#exOn")],
  ["[data-act=addi]", "明細を追加：フード・ドリンクなどの個別費用を1行増やします。"],
  ["[data-act=deli]", "この明細を消します。"],
  ["[data-act=bulk]", "全部の明細の立て替えた人を、選んだ人にまとめて変えます。"],
  ["[data-ptunit]", "pt の端数をそろえる単位です。"],
  ["[data-unit]", "円の端数をそろえる単位です。"],
  ["[data-help=result]", G("seisan", "#transfers")],
  ["#payopen, [data-help=pay]", G("seisan", "#payopen")],
  ["#copy", "結果をコピー：精算結果を文字でコピーします。LINE などに貼り付けて送れます。"],
  ["#reset", "リセット：精算の入力を消します。消す前に確認が出ます。"],
  // 誰が誰に払うか
  ["[data-pay=sign]", "＋／−：調整用の額の、受け取る（＋）・払う（−）を切り替えます。"],
  ["[data-pay=calc]", G("pay", ".paycalc")],
  ["[data-pay=reset]", "調整用をリセット：調整用に入れた額を消します。"],
  ["[data-pay=close]", "閉じる：この画面を閉じます。"],
];
// 押した要素の説明（{ text } か { html }）。ガイドの文を使い回すものは、その吹き出しの中身をそのまま使う
function helpOf(b) {
  const h = (HELP.find(([sel]) => b.matches(sel)) || [])[1];
  if (!h) return null;
  if (typeof h === "string") return { text: h };
  const g = GUIDES[h.g],
    t = (typeof g === "function" ? g() : g).find((x) => x.sel === h.sel);
  return t ? (t.html ? { html: t.html } : { text: t.text }) : null;
}
let hpT = 0,
  hpXY = null,
  hpDone = false;
document.addEventListener(
  "pointerdown",
  (e) => {
    hpDone = false; // 前の長押しのあとの「押した」は、次に触れた時点で無効
    const b = e.target.closest && e.target.closest("button, [data-help]"); // ボタンか、説明のある見出し・ラベル
    if (!b || b.closest("#guide") || gNow || gAsking || !$("#dlg").hidden) return;
    const t = helpOf(b);
    if (!t) return;
    hpXY = [e.clientX, e.clientY];
    clearTimeout(hpT);
    hpT = setTimeout(() => {
      hpDone = true;
      gNow = { name: "help", tip: true, steps: [{ el: b, ...t }], i: 0 };
      gShow();
    }, 500);
  },
  true,
);
document.addEventListener(
  "pointermove",
  (e) => {
    if (hpXY && Math.hypot(e.clientX - hpXY[0], e.clientY - hpXY[1]) > 10) clearTimeout(hpT);
  },
  true,
);
// iPhone では、長押しで文字の選択が始まると pointercancel が来るので、それでは取りやめない（離したとき・動いたときだけ）
document.addEventListener(
  "touchmove",
  (e) => {
    const t = e.touches[0];
    if (hpXY && t && Math.hypot(t.clientX - hpXY[0], t.clientY - hpXY[1]) > 10) clearTimeout(hpT);
  },
  true,
);
["pointerup", "touchend", "touchcancel"].forEach((t) =>
  document.addEventListener(
    t,
    () => {
      clearTimeout(hpT);
      hpXY = null;
    },
    true,
  ),
);
// 長押しのあとの「押した」は無視する（ボタンの動作はしない）
document.addEventListener(
  "click",
  (e) => {
    if (!hpDone) return;
    hpDone = false;
    if (e.target.closest && e.target.closest("#guide")) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  },
  true,
);
// 長押しで文字の選択を始めない
document.addEventListener("selectstart", (e) => {
  const el = e.target.nodeType === 1 ? e.target : e.target.parentElement;
  if (el && el.closest("button, [data-help]")) e.preventDefault();
});
document.addEventListener("contextmenu", (e) => {
  if (e.target.closest && e.target.closest("button, [data-help]")) e.preventDefault();
});

// メイン画面を出したとき（sync.js の doRoute から呼ぶ）。このタブで1回だけ聞く
let gAsking = false; // 聞いている間は吹き出しを出さない
function guideHome() {
  let asked = false;
  try {
    asked = !!sessionStorage.getItem("mj-guide-asked");
    sessionStorage.setItem("mj-guide-asked", "1");
  } catch (e) {}
  if (asked) return guideCheck("home");
  gAsking = true;
  setTimeout(() => {
    if (room || !$("#dlg").hidden) return (gAsking = false);
    ask("使い方のガイドを表示しますか？\n「表示する」にすると、このアプリでできることと、各画面の使い方を吹き出しで説明します。", {
      title: "利用ガイド",
      ok: "表示する",
      cancel: "いらない",
    }).then((v) => {
      gAsking = false;
      guide = { on: v, seen: {} };
      guideSave();
      if (v) guideCheck(room ? S.mode : "home");
    });
  }, 300);
}

// 画面を開いたときに呼ぶ。ガイドがオンで、その画面がまだなら出す
let gNow = null; // { name, steps, i }
// force：「操作方法」ボタンから。pre：はじめに足す説明。ガイドモードの ON／OFF や見たかどうかに関係なく、その画面のガイドを出す
function guideCheck(name, force, pre) {
  if (gNow || gAsking || !$("#dlg").hidden) return;
  if (!force && (!guide.on || guide.seen[name])) return;
  if (name === "home" ? room : !room || ro) return;
  const g = GUIDES[name],
    steps = (typeof g === "function" ? g() : g || []).filter((t) => {
      if (!t.sel || t.opt) return true;
      const el = document.querySelector(t.sel);
      if (t.menu) return !!el; // メニューの中は、閉じていても出す（出すときにメニューを開く）
      return el && el.offsetParent !== null;
    });
  if (pre) steps.unshift(pre);
  if (!steps.length) return;
  gNow = { name, steps, i: 0 };
  setTimeout(gShow, name === "pad" ? 350 : 100); // キーパッドは開いてスクロールが終わってから
}
function gTarget() {
  const t = gNow.steps[gNow.i];
  let el = t.el || (t.sel && document.querySelector(t.sel));
  if (el && t.opt && el.offsetParent === null) el = null; // 出ていなければ真ん中に
  return el && t.up ? el.closest(t.up) || el : el;
}
function gShow() {
  if (!gNow) return;
  const t0 = gNow.steps[gNow.i];
  rbMenu(!!t0.menu, true); // メニューの中のボタンを説明するときは、メニューを開いた状態にする
  const t = t0,
    el = gTarget();
  if (t.sel && !t.opt && (!el || el.offsetParent === null)) return gNext();
  if (el && gNow.name !== "pad" && !el.closest("#cpad")) {
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 160) el.scrollIntoView({ block: "center" });
  }
  let g = $("#guide");
  if (!g) {
    g = document.createElement("div");
    g.id = "guide";
    g.innerHTML = `<div class="gspot"></div><div class="gbub" role="dialog" aria-live="polite"><div class="gtx"></div><div class="gacts"><button class="btn sm" data-gd="stop">ガイドモードをOFF</button><button class="btn sm" data-gd="skip">スキップ</button><button class="btn sm pri" data-gd="next"></button></div></div>`;
    document.body.appendChild(g);
    // 押してもキーパッドの欄からフォーカスを外さない（キーパッドが閉じないように）
    g.addEventListener("pointerdown", (e) => e.preventDefault());
    // ガイド中は画面のスクロールもさせない（「できること」の説明の中だけはスクロールできる）
    const stopScroll = (e) => {
      const tx = e.target.closest && e.target.closest(".gtx");
      if (!tx || tx.scrollHeight <= tx.clientHeight) e.preventDefault();
    };
    g.addEventListener("touchmove", stopScroll, { passive: false });
    g.addEventListener("wheel", stopScroll, { passive: false });
    g.addEventListener("click", (e) => {
      const b = e.target.closest("[data-gd]");
      if (!b) return;
      if (b.dataset.gd === "stop") {
        guide.on = false;
        guideSave();
        gEnd();
        return gOffTip();
      }
      if (b.dataset.gd === "skip") {
        // この画面のガイドだけ飛ばす（ガイドモードはONのまま。次の画面のガイドは出る）
        gNow.i = gNow.steps.length - 1;
      }
      gNext();
    });
  }
  const last = gNow.i === gNow.steps.length - 1;
  g.querySelector("[data-gd=stop]").hidden = !!gNow.tip;
  g.querySelector("[data-gd=skip]").hidden = !!gNow.tip || last;
  const tx = g.querySelector(".gtx");
  if (t.html) tx.innerHTML = t.html;
  else tx.innerHTML = t.text.split("\n").map((x) => `<p>${esc(x)}</p>`).join("");
  tx.scrollTop = 0;
  g.querySelector("[data-gd=next]").textContent = last ? "OK" : `次へ（${gNow.i + 1}/${gNow.steps.length}）`;
  g.hidden = false;
  document.documentElement.classList.add("guiding"); // ガイド中は操作全般を止める（下の keydown と style.css）
  gPlace();
}
// 吹き出しを対象の上か下に置く（下に入らなければ上）
function gPlace() {
  const g = $("#guide");
  if (!gNow || !g || g.hidden) return;
  const el = gTarget(),
    sp = g.querySelector(".gspot"),
    bub = g.querySelector(".gbub"),
    m = 6;
  // 場所のない説明（できること・メイン画面）は、画面の真ん中に大きめに出す
  bub.classList.toggle("mid", !el);
  bub.querySelector(".gtx").style.maxHeight = "";
  if (!el) {
    Object.assign(sp.style, { left: "50%", top: "50%", width: "0px", height: "0px" });
    const bw = Math.min(400, innerWidth - 24);
    Object.assign(bub.style, { width: bw + "px", left: (innerWidth - bw) / 2 + "px", top: "" });
    bub.style.top = Math.max(12, (innerHeight - bub.offsetHeight) / 2) + "px";
    return;
  }
  const r = el.getBoundingClientRect();
  Object.assign(sp.style, { left: r.left - m + "px", top: r.top - m + "px", width: r.width + m * 2 + "px", height: r.height + m * 2 + "px" });
  const bw = Math.min(320, innerWidth - 24),
    tx = bub.querySelector(".gtx"),
    spB = innerHeight - (r.bottom + m + 12) - 8, // 対象の下の空き
    spA = r.top - m - 12 - 8; // 対象の上の空き
  bub.style.width = bw + "px";
  tx.style.maxHeight = "";
  let bh = bub.offsetHeight;
  const below = bh <= spB || (bh > spA && spB >= spA);
  // 入りきらないときは、吹き出しの中だけスクロールする
  const room2 = below ? spB : spA;
  if (bh > room2) {
    tx.style.maxHeight = Math.max(60, room2 - (bh - tx.offsetHeight)) + "px";
    bh = bub.offsetHeight;
  }
  const top = below ? r.bottom + m + 12 : Math.max(8, r.top - m - 12 - bh);
  const left = Math.min(innerWidth - bw - 12, Math.max(12, r.left + r.width / 2 - bw / 2));
  Object.assign(bub.style, { left: left + "px", top: top + "px" });
  bub.classList.toggle("up", !below);
  bub.style.setProperty("--ax", Math.min(bw - 20, Math.max(20, r.left + r.width / 2 - left)) + "px");
}
// ガイドが終わったあとに出すもの（作った直後の「メンバーにURLを送りましょう」など）
let gAfter = null;
// 新しく作った卓に入った直後：「URLをコピー」を指して、メンバーに送るよう1回だけ知らせる（ガイドモードの ON／OFF に関係なく）。
// ガイドの最中なら、ガイドが終わってから出す
function shareTip() {
  if (!room || madeRoom !== room) return;
  madeRoom = 0;
  const f = () => {
    if (!room || gNow) return;
    gNow = { name: "share", tip: true, steps: [{ sel: "#share", text: "卓ができました。メンバーにURLを送りましょう。「URLをコピー」を押して LINE などに貼り付けて送ると、開くだけで同じ卓に入れます。" }], i: 0 };
    setTimeout(gShow, 100);
  };
  if (gNow) gAfter = f;
  else setTimeout(() => (gNow ? (gAfter = f) : f()), 200); // その画面のガイドが始まるのを待ってから
}
// 「ガイドモードをOFF」を押したあと：いつでもオンにできることを知らせる（1つだけの吹き出し）
function gOffTip() {
  gNow = {
    name: "off",
    tip: true,
    steps: [
      room
        ? { sel: "#guidebtn", menu: true, text: "ガイドモードをオフにしました。「☰ メニュー」の中の「ガイドモード」のボタンで、いつでもガイドモードをオンにできます。" }
        : { sel: "#guidebtnH", text: "ガイドモードをオフにしました。この「ガイドモード」のボタンで、いつでもガイドモードをオンにできます。" },
    ],
    i: 0,
  };
  setTimeout(gShow, 100);
}
function gNext() {
  if (!gNow) return;
  if (++gNow.i >= gNow.steps.length) {
    if (gNow.tip) return gEnd();
    guide.seen[gNow.name] = 1;
    guideSave();
    return gEnd();
  }
  gShow();
}
function gEnd() {
  const g = $("#guide");
  if (g) g.hidden = true;
  document.documentElement.classList.remove("guiding");
  const n = gNow && gNow.name;
  gNow = null;
  rbMenu(false, true); // ガイドで開いたメニューは閉じる
  if (gAfter) {
    const f = gAfter;
    gAfter = null;
    return setTimeout(f, 100);
  }
  // スコア記録のガイドのあと、キーパッドが開いていればそのまま続ける
  if (n !== "pad" && padEl && padScore()) guideCheck("pad");
}
addEventListener("scroll", gPlace, { passive: true });
addEventListener("resize", gPlace);
// ガイド中はキーボードの操作も止める（吹き出しのボタンの操作だけ通す）
document.addEventListener(
  "keydown",
  (e) => {
    if (!gNow || (e.target.closest && e.target.closest("#guide"))) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
