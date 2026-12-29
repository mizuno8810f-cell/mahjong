// アプリ内の電卓：誰が誰に払うかの金額の欄・スコア記録のスコアの欄（data-calc）を押すと、スマホのキーボードの代わりに画面下に電卓を出す
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・対象の欄は inputmode="none"（キーボードを出さない）＋ data-calc を付ける
//   data-calc="signed"：±ボタンのある欄（誰が誰に払うかの金額）。結果がマイナスなら符号も「−」に
//   data-calc="score"：スコア記録のスコアの欄。「00」の代わりに「.」（小数）。下に「合計を0に（自動）」「未参加」「点数⇔スコア」のボタン。
//                     上部の精算結果の表は出さない
//   data-calc="1"：マイナスにならない欄用（今は使っていない。場代などは電卓を使わない）
// ・キー：数字・00・+・−・⌫（1文字消す）・C（全部消す）・=（計算）
// ・キーを押すたびに計算結果をその場で欄に入れ、精算も計算し直す。電卓の上部に精算結果の表を出す
//   「入れる」（または電卓の外を押す）でそのまま確定、「キャンセル」で開いたときの値に戻す

let padEl = null, // 計算中の欄
  padExpr = "",
  padOrig = null; // 開いたときの値（キャンセルで戻す）
const padSigned = () => padEl && (padEl.dataset.calc === "signed" || padEl.dataset.calc === "score");
const padScore = () => padEl && padEl.dataset.calc === "score";
const padCell = () => padScore() && signOf(padEl); // スコアの欄のデータ（{sign, v, auto}）
// 欄の今の値（±ボタンのある欄は符号込み）
function padInitial(el) {
  if (el.dataset.calc === "score" && (signOf(el) || {}).auto) return ""; // 自動の欄は空から
  const v = String(el.value || "").replace(/[^\d.]/g, "");
  if (!v) return "";
  if (el.dataset.calc !== "1") {
    const s = el.previousElementSibling;
    if (s && s.textContent === "−") return "-" + v;
  }
  return v;
}
// 式を計算（足し算・引き算だけ。小数はスコアの欄だけ）。途中の式なら null
function padEval(x) {
  const t = x.replace(/[+-]+$/, "").replace(/\.$/, "");
  if (!t) return null;
  const m = t.match(/^-?\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/);
  if (!m) return null;
  return Math.round(t.match(/[+-]?[\d.]+/g).reduce((a, s) => a + Number(s), 0) * 1e6) / 1e6;
}
// 欄に値を入れる（r が null なら空欄）。アプリの通常の入力と同じく input を発生させて、計算・保存を走らせる
function padSet(r, sign) {
  if (!padEl) return;
  const c = padCell();
  if (c && (c.auto || c.v === "-")) {
    // 自動・未参加の欄に入れたら、手で入れた値にする
    delete c.auto;
    c.v = "";
    c.sign = 1;
    setSignBtn(padEl, 1);
    padEl.parentElement.classList.remove("auto");
  }
  if (padSigned()) {
    const s = padEl.previousElementSibling,
      want = sign || (r !== null && r < 0 ? "−" : "＋");
    if (s && s.textContent !== want) s.click(); // ±ボタンで符号を合わせる
  }
  padEl.value = r === null ? "" : String(Math.abs(r));
  padEl.dispatchEvent(new Event("input", { bubbles: true }));
}
// 今の式をその場で欄に反映（式が途中のとき・マイナスにならない欄でマイナスのときは反映しない）
function padLive() {
  if (!padExpr) {
    padSet(null);
    return "";
  }
  const r = padEval(padExpr);
  if (r === null) return "";
  if (r < 0 && !padSigned()) return "この欄はマイナスにできません（反映していません）";
  padSet(r);
  return "";
}
// 電卓の上部に、精算結果の表（順位・名前・麻雀の pt・場代などの±円）を小さく出す。表を見ながら打てるように
function rPrev() {
  const el = $("#cpprev");
  if (!padEl) return (el.innerHTML = "");
  if (padScore()) return (el.innerHTML = ""); // スコアの欄は出さない（点数の逆算は「点数⇔スコア」で）
  const t = document.querySelector("#transfers .restab");
  let h = `<div class="pvh">精算結果</div>${t ? t.outerHTML : '<div class="pvw">最終スコアを入力すると、ここに結果が出ます</div>'}`;
  if (padSigned()) {
    // 誰が誰に払うかの欄：入力の合計が0になっているか
    const sum = S.players.reduce((a, p) => a + payVal(((payState && payState.vals) || {})[p.id]), 0);
    h += Math.abs(sum) < 0.5 ? '<div class="pvok">入力の合計 ±0円 ✓</div>' : `<div class="pvw">入力の合計 ${fyen(sum)}：0になるように入れてください</div>`;
  }
  el.innerHTML = h;
}
function rPad(msg) {
  const r = padEval(padExpr),
    c = padCell();
  $("#cpexpr").textContent = (padExpr || "0").replace(/-/g, "−").replace(/\+/g, "＋");
  $("#cpres").textContent = r === null ? "" : "＝ " + (r < 0 ? "−" : "") + Math.abs(r).toLocaleString("ja-JP") + (padScore() ? "" : "円");
  if (c && c.auto) {
    const g = S.games.find((x) => x.id === padEl.dataset.g),
      v = g && gauto(g, padEl.dataset.id);
    $("#cpexpr").textContent = "合計を0に（自動）";
    $("#cpres").textContent = v === null || v === undefined ? "ほかの全員の入力待ち" : "＝ " + pt(v);
  }
  $("#cpmsg").textContent = msg || "";
  rPrev();
}
function openPad(el) {
  if (el.disabled || el.readOnly) return;
  padEl = el;
  padExpr = padInitial(el);
  const s = el.previousElementSibling;
  padOrig = {
    v: el.value,
    sign: el.dataset.calc !== "1" && s ? s.textContent : null,
    auto: !!(padCell() || {}).auto,
    out: (padCell() || {}).v === "-",
  };
  // スコアの欄：「00」を「.」にし、下のボタン（合計を0に・未参加・点数⇔スコア）を出す
  const k00 = $("#cp00");
  k00.dataset.cp = padScore() ? "." : "00";
  k00.textContent = padScore() ? "." : "00";
  $("#cpx").hidden = !padScore();
  $("#cphelp").hidden = !padScore(); // 「？」：キーパッドのガイド（スコアの欄だけ）
  $("#cpad").hidden = false;
  document.body.classList.add("padopen");
  $("#cplbl").textContent = el.getAttribute("aria-label") || ""; // どの欄を打っているか
  rPad();
  if (padScore()) guideCheck("pad"); // 利用ガイド（スコアのキーパッド）
  // 電卓で欄が隠れないように
  setTimeout(() => {
    // 欄が電卓のすぐ上に見えるようにスクロールする（電卓の実際の高さに合わせる）
    const ph = $("#cpad .cpd").offsetHeight,
      r = el.getBoundingClientRect(),
      want = Math.max(8, window.innerHeight - ph - r.height - 12);
    window.scrollBy({ top: r.top - want, behavior: "smooth" });
  }, 50);
}
function closePad() {
  $("#cpad").hidden = true;
  document.body.classList.remove("padopen");
  if (padEl) padEl.blur();
  padEl = null;
  padOrig = null;
}
// 「入れる」：その場で反映済みなので、式が正しければそのまま閉じる
function padApply() {
  if (!padEl) return closePad();
  if (padExpr && padEval(padExpr) === null) return rPad("式が途中です");
  if (padExpr && padEval(padExpr) < 0 && !padSigned()) return rPad("この欄はマイナスにできません");
  closePad();
}
// 「キャンセル」：開いたときの値に戻す
function padCancel() {
  if (padEl && padOrig) {
    if (padOrig.auto) padAuto();
    else if (padOrig.out) padOut();
    else {
      const v = String(padOrig.v || "").replace(/[^\d.]/g, "");
      padSet(v ? Number(v) : null, padOrig.sign);
    }
  }
  closePad();
}
// 「未参加」：0ではなく「-」を入れる（入力済み・0として扱い、順位には入れない）
function padOut() {
  const c = padCell();
  if (!c) return;
  delete c.auto;
  c.sign = 1;
  c.v = "-";
  padEl.value = "-";
  padExpr = "";
  calcG();
}
// 「合計を0に（自動）」：ほかの全員の入力から計算する欄にする（ほかの人が入力を変えると、全員の画面で計算し直す）
function padAuto() {
  const c = padCell();
  if (!c) return;
  c.auto = true;
  c.v = "";
  c.sign = 1;
  padExpr = "";
  calcG();
}
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.calc) openPad(el);
  else if (padEl && !e.target.closest("#cpad")) closePad();
});
// 電卓のキー：押してもフォーカスを欄に残す
$("#cpad").addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) e.preventDefault();
});
$("#cpad").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cp]");
  if (!b) return;
  const k = b.dataset.cp;
  if (k === "ok") return padApply();
  if (k === "cancel") return padCancel();
  if (k === "auto") {
    padAuto();
    return closePad();
  }
  if (k === "out") {
    padOut();
    return closePad();
  }
  if (k === "tool") {
    // 点数⇔スコアのツールを、この半荘・この人で開く
    const g = padEl.dataset.g,
      id = padEl.dataset.id;
    closePad();
    return openCalcFor(g, id);
  }
  if (k === ".") {
    const cur = padExpr.replace(/^.*[+-]/, "");
    if (!cur.includes(".")) padExpr += cur ? "." : "0.";
    return rPad(padLive());
  }
  if (k === "c") padExpr = "";
  else if (k === "bs") padExpr = padExpr.slice(0, -1);
  else if (k === "eq") {
    const r = padEval(padExpr);
    if (r !== null) padExpr = String(r);
  } else if (k === "+" || k === "-") {
    if (/[+-]$/.test(padExpr)) padExpr = padExpr.slice(0, -1) + k; // 記号の連続は置き換え
    else if (padExpr || k === "-") padExpr += k;
  } else if (padExpr.replace(/^.*[+-]/, "").length < 9) padExpr += k; // 1つの数は9桁まで
  rPad(padLive());
});
// 電卓の外を押したら閉じる（その場で反映した値のまま）
document.addEventListener("pointerdown", (e) => {
  if (!padEl) return;
  if (e.target.closest("#cpad") || e.target.closest("#guide") || e.target === padEl) return;
  if (e.target.dataset && e.target.dataset.calc) return; // ほかの金額の欄に移るときは focusin で切り替え
  closePad();
});
