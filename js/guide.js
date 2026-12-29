// 利用ガイド：卓を作ったとき・卓に入ったときに「ガイドを表示しますか？」と聞き、
// 「表示する」なら、各画面（スコア記録・精算・スコアのキーパッド・誰が誰に払うか）を開いたときに、吹き出しで使い方を順に出す。
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順。main の後）。
//
// ・ガイドの状態はこの端末だけ（localStorage `mj-guide`：{ on, seen: { 画面: 1 } }）。各画面は1回ずつ出す
// ・同じタブで読み込み直したときは聞き直さない（sessionStorage `mj-guide-asked` に卓番号）

const GUIDES = {
  games: [
    ["#tabs", "「スコア記録」と「精算」の画面を、ここで切り替えます。"],
    ["#members2", "メンバーの名前を入れます。人数は右上の − ＋ で変えられます（精算と共通）。"],
    ["[data-k=gv]", "1半荘ごとのスコア（例 +22.5）をここに入れます。タップすると専用のキーパッドが開きます。"],
    ["[data-act=gadd]", "半荘を増やすときはここを押します。表の左の番号を押すと、その半荘を削除できます。"],
    ["#share", "「URLをコピー」してメンバーに送ると、開くだけで同じ卓に入れます。入力はみんなの画面にすぐ反映されます。"],
  ],
  pad: [
    ["#cpx [data-cp=auto]", "合計を0に（自動）：ほかの人の入力に合わせて、合計が0になるスコアが自動で入ります。全員が入れるまでは空欄です。"],
    ["#cpx [data-cp=out]", "未参加：その半荘に入っていない人は、ここを押すと「-」になります。"],
    ["#cpx [data-cp=tool]", "点数⇔スコア：終わったときの点数からスコアを計算できます（スコアから点数も）。"],
    ["#cpad [data-cp=ok]", "打ち終わったら「入れる」を押します。"],
  ],
  seisan: [
    ["#gimport", "スコア記録の合計を、下の「最終スコア」にまとめて取り込みます。"],
    ["#custom", "レート（スコア1あたりのpt）を選びます。", ".card"],
    ["#scores", "1日の合計スコアです。取り込まずに直接入れることもできます。"],
    ["#fee", "場代の合計と、誰がいくら立て替えたかを入れます。", ".card"],
    ["#transfers", "精算結果：人ごとの pt と、場代などの±円が出ます。"],
    ["#payopen", "誰が誰に何円払うかは、ここから計算できます。"],
  ],
  pay: [
    [".payfee", "場代などの±円は、精算の入力から自動で入ります。"],
    ["[data-pay=v]", "ほかに受け取る額は＋、払う額は−で、「調整用」に入れます。"],
    [".paycalc", "「精算する」を押すと、誰が誰に何円払うかが出ます。"],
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
};

// 卓を開いたあと（sync.js の enter から呼ぶ）
let gAsking = false; // 聞いている間は吹き出しを出さない
function guideAsk(no) {
  if (ro) return; // 閲覧のみの卓では聞かない
  try {
    if (sessionStorage.getItem("mj-guide-asked") === String(no)) return;
    sessionStorage.setItem("mj-guide-asked", String(no));
  } catch (e) {}
  gAsking = true;
  setTimeout(() => {
    if (room !== no || !$("#dlg").hidden) return (gAsking = false);
    ask("使い方のガイドを表示しますか？\n「表示する」にすると、各画面を開いたときに吹き出しで使い方を説明します。", {
      title: "利用ガイド",
      ok: "表示する",
      cancel: "いらない",
    }).then((v) => {
      gAsking = false;
      guide = { on: v, seen: {} };
      guideSave();
      if (v) guideCheck(S.mode);
    });
  }, 300);
}

// 画面を開いたときに呼ぶ。ガイドがオンで、その画面がまだなら出す
let gNow = null; // { name, steps, i }
function guideCheck(name) {
  if (!guide.on || guide.seen[name] || gNow || gAsking || !room || ro || !$("#dlg").hidden) return;
  const steps = (GUIDES[name] || []).filter(([s]) => {
    const el = document.querySelector(s);
    return el && el.offsetParent !== null;
  });
  if (!steps.length) return;
  gNow = { name, steps, i: 0 };
  setTimeout(gShow, name === "pad" ? 350 : 100); // キーパッドは開いてスクロールが終わってから
}
function gTarget() {
  const [s, , up] = gNow.steps[gNow.i],
    el = document.querySelector(s);
  return el && up ? el.closest(up) || el : el;
}
function gShow() {
  if (!gNow) return;
  const el = gTarget();
  if (!el || el.offsetParent === null) return gNext();
  if (gNow.name !== "pad") {
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight - 160) el.scrollIntoView({ block: "center" });
  }
  let g = $("#guide");
  if (!g) {
    g = document.createElement("div");
    g.id = "guide";
    g.innerHTML = `<div class="gspot"></div><div class="gbub" role="dialog" aria-live="polite"><p></p><div class="gacts"><button class="btn sm" data-gd="stop">ガイドをやめる</button><button class="btn sm pri" data-gd="next"></button></div></div>`;
    document.body.appendChild(g);
    // 押してもキーパッドの欄からフォーカスを外さない（キーパッドが閉じないように）
    g.addEventListener("pointerdown", (e) => e.preventDefault());
    g.addEventListener("click", (e) => {
      const b = e.target.closest("[data-gd]");
      if (!b) return;
      if (b.dataset.gd === "stop") {
        guide.on = false;
        guideSave();
        return gEnd();
      }
      gNext();
    });
  }
  const last = gNow.i === gNow.steps.length - 1;
  g.querySelector("p").textContent = gNow.steps[gNow.i][1];
  g.querySelector("[data-gd=next]").textContent = last ? "OK" : `次へ（${gNow.i + 1}/${gNow.steps.length}）`;
  g.hidden = false;
  gPlace();
}
// 吹き出しを対象の上か下に置く（下に入らなければ上）
function gPlace() {
  const g = $("#guide");
  if (!gNow || !g || g.hidden) return;
  const el = gTarget();
  if (!el) return;
  const r = el.getBoundingClientRect(),
    sp = g.querySelector(".gspot"),
    bub = g.querySelector(".gbub"),
    m = 6;
  Object.assign(sp.style, { left: r.left - m + "px", top: r.top - m + "px", width: r.width + m * 2 + "px", height: r.height + m * 2 + "px" });
  const bw = Math.min(320, innerWidth - 24),
    bh = bub.offsetHeight,
    below = r.bottom + m + 12 + bh < innerHeight - 8;
  const top = below ? r.bottom + m + 12 : Math.max(8, r.top - m - 12 - bh);
  const left = Math.min(innerWidth - bw - 12, Math.max(12, r.left + r.width / 2 - bw / 2));
  Object.assign(bub.style, { width: bw + "px", left: left + "px", top: top + "px" });
  bub.classList.toggle("up", !below);
  bub.style.setProperty("--ax", Math.min(bw - 20, Math.max(20, r.left + r.width / 2 - left)) + "px");
}
function gNext() {
  if (!gNow) return;
  if (++gNow.i >= gNow.steps.length) {
    guide.seen[gNow.name] = 1;
    guideSave();
    return gEnd();
  }
  gShow();
}
function gEnd() {
  const g = $("#guide");
  if (g) g.hidden = true;
  const n = gNow && gNow.name;
  gNow = null;
  // スコア記録のガイドのあと、キーパッドが開いていればそのまま続ける
  if (n !== "pad" && padEl && padScore()) guideCheck("pad");
}
addEventListener("scroll", gPlace, { passive: true });
addEventListener("resize", gPlace);
