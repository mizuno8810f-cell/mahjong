// アプリ内の電卓：金額の欄（data-calc）を押すと、スマホのキーボードの代わりに画面下に電卓を出す
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・対象の欄は inputmode="none"（キーボードを出さない）＋ data-calc を付ける
//   data-calc="1"：マイナスにならない欄（場代・立替額・個別費用の金額）
//   data-calc="signed"：±ボタンのある欄（誰が誰に払うかの金額）。結果がマイナスなら符号も「−」に
// ・キー：数字・00・+・−・⌫（1文字消す）・C（全部消す）・=（計算）
// ・キーを押すたびに計算結果をその場で欄に入れ、精算も計算し直す。電卓の上部に精算の見込みを出す
//   「入れる」（または電卓の外を押す）でそのまま確定、「キャンセル」で開いたときの値に戻す

let padEl = null, // 計算中の欄
  padExpr = "",
  padOrig = null; // 開いたときの値（キャンセルで戻す）
const padSigned = () => padEl && padEl.dataset.calc === "signed";
// 欄の今の値（±ボタンのある欄は符号込み）
function padInitial(el) {
  const v = String(el.value || "").replace(/[^\d]/g, "");
  if (!v) return "";
  if (el.dataset.calc === "signed") {
    const s = el.previousElementSibling;
    if (s && s.textContent === "−") return "-" + v;
  }
  return v;
}
// 式を計算（整数の足し算・引き算だけ）。途中の式なら null
function padEval(x) {
  const t = x.replace(/[+-]+$/, "");
  if (!t) return null;
  const m = t.match(/^-?\d+([+-]\d+)*$/);
  if (!m) return null;
  return t.match(/[+-]?\d+/g).reduce((a, s) => a + Number(s), 0);
}
// 欄に値を入れる（r が null なら空欄）。アプリの通常の入力と同じく input を発生させて、計算・保存を走らせる
function padSet(r, sign) {
  if (!padEl) return;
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
// 電卓の上部に、精算の見込みを出す（電卓で精算結果の欄が隠れても分かるように）
function rPrev() {
  const el = $("#cpprev");
  if (!padEl) return (el.innerHTML = "");
  const ps = S.players,
    cl = (v) => (v > 0 ? "p" : v < 0 ? "m" : "");
  if (padSigned()) {
    const vals = ps.map((p) => payVal(((payState && payState.vals) || {})[p.id])),
      sum = vals.reduce((a, b) => a + b, 0);
    let body;
    if (Math.abs(sum) >= 0.5) body = `<div class="pvw">合計 ${fyen(sum)}：0になるように入れてください</div>`;
    else {
      const T = transfersOf(roundNet(vals, 1));
      body = T.length
        ? `<div class="pvt">${T.map(([f, t, m]) => `<span>${esc(nm(ps[f], f))} → ${esc(nm(ps[t], t))} <b>${m.toLocaleString("ja-JP")}円</b></span>`).join("")}</div>`
        : '<div class="pvw">払う人はいません</div>';
    }
    el.innerHTML = `<div class="pvh">誰が誰に払うか（見込み）</div>${body}`;
  } else {
    const R = settle(S),
      paidT = R.paid.reduce((a, b) => a + b, 0);
    el.innerHTML = `<div class="pvh">場代などの精算（見込み）${R.fee ? ` ・ 立替 ${yen(paidT)} ／ 場代 ${yen(R.fee)} ${Math.abs(paidT - R.fee) < 0.5 ? "✓" : "⚠"}` : ""}</div>
      <div class="pvt">${ps.map((p, i) => `<span>${esc(nm(p, i))} <b class="${cl(R.yenR[i])}">${fyen(R.yenR[i])}</b></span>`).join("")}</div>`;
  }
}
function rPad(msg) {
  const r = padEval(padExpr);
  $("#cpexpr").textContent = (padExpr || "0").replace(/-/g, "−").replace(/\+/g, "＋");
  $("#cpres").textContent = r === null ? "" : "＝ " + (r < 0 ? "−" : "") + Math.abs(r).toLocaleString("ja-JP") + "円";
  $("#cpmsg").textContent = msg || "";
  rPrev();
}
function openPad(el) {
  if (el.disabled || el.readOnly) return;
  padEl = el;
  padExpr = padInitial(el);
  const s = el.previousElementSibling;
  padOrig = { v: el.value, sign: el.dataset.calc === "signed" && s ? s.textContent : null };
  $("#cpad").hidden = false;
  document.body.classList.add("padopen");
  rPad();
  // 電卓で欄が隠れないように
  setTimeout(() => {
    // 電卓は画面の下半分を使うので、欄を画面の上から2割くらいの位置に動かす
    const top = el.getBoundingClientRect().top;
    window.scrollBy({ top: top - window.innerHeight * 0.2, behavior: "smooth" });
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
    const v = String(padOrig.v || "").replace(/[^\d]/g, "");
    padSet(v ? Number(v) : null, padOrig.sign);
  }
  closePad();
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
  if (e.target.closest("#cpad") || e.target === padEl) return;
  if (e.target.dataset && e.target.dataset.calc) return; // ほかの金額の欄に移るときは focusin で切り替え
  closePad();
});
