// アプリ内の電卓：金額の欄（data-calc）を押すと、スマホのキーボードの代わりに画面下に電卓を出す
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・対象の欄は inputmode="none"（キーボードを出さない）＋ data-calc を付ける
//   data-calc="1"：マイナスにならない欄（場代・立替額・個別費用の金額）
//   data-calc="signed"：±ボタンのある欄（誰が誰に払うかの金額）。結果がマイナスなら符号も「−」に
// ・キー：数字・00・+・−・⌫（1文字消す）・C（全部消す）・=（計算）。「入れる」で欄に入れる

let padEl = null, // 計算中の欄
  padExpr = "";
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
function rPad(msg) {
  const r = padEval(padExpr);
  $("#cpexpr").textContent = (padExpr || "0").replace(/-/g, "−").replace(/\+/g, "＋");
  $("#cpres").textContent = r === null ? "" : "＝ " + (r < 0 ? "−" : "") + Math.abs(r).toLocaleString("ja-JP") + "円";
  $("#cpmsg").textContent = msg || "";
}
function openPad(el) {
  if (el.disabled || el.readOnly) return;
  padEl = el;
  padExpr = padInitial(el);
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
}
// 結果を欄に入れる（アプリの通常の入力と同じく input を発生させて、計算・保存を走らせる）
function padApply() {
  if (!padEl) return closePad();
  const r = padExpr ? padEval(padExpr) : 0;
  if (r === null) return rPad("式が途中です");
  if (r < 0 && !padSigned()) return rPad("この欄はマイナスにできません");
  if (padSigned()) {
    const s = padEl.previousElementSibling;
    const want = r < 0 ? "−" : "＋";
    if (s && s.textContent !== want) s.click(); // ±ボタンで符号を合わせる
  }
  padEl.value = padExpr ? String(Math.abs(r)) : "";
  padEl.dispatchEvent(new Event("input", { bubbles: true }));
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
  if (k === "cancel") return closePad();
  if (k === "c") padExpr = "";
  else if (k === "bs") padExpr = padExpr.slice(0, -1);
  else if (k === "eq") {
    const r = padEval(padExpr);
    if (r !== null) padExpr = String(r);
  } else if (k === "+" || k === "-") {
    if (/[+-]$/.test(padExpr)) padExpr = padExpr.slice(0, -1) + k; // 記号の連続は置き換え
    else if (padExpr || k === "-") padExpr += k;
  } else if (padExpr.replace(/^.*[+-]/, "").length < 9) padExpr += k; // 1つの数は9桁まで
  rPad();
});
// 電卓の外を押したら閉じる（入れずに閉じる）
document.addEventListener("pointerdown", (e) => {
  if (!padEl) return;
  if (e.target.closest("#cpad") || e.target === padEl) return;
  if (e.target.dataset && e.target.dataset.calc) return; // ほかの金額の欄に移るときは focusin で切り替え
  closePad();
});
