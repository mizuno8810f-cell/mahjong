// 画面の共通部品：確認ダイアログ、入力欄の使い勝手（カーソル位置・±ボタン）、コピー、表の見出し
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

// スマホ表示の内訳表で、各セルに見出し（data-l）を付ける
new MutationObserver(() => {
  for (const c of document.querySelectorAll(".stack td:not([data-l])")) {
    let i = 0,
      p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest("table").rows[0].cells[i]?.textContent || "";
  }
}).observe(document, { childList: true, subtree: true });

// 確認ダイアログ（アプリと同じデザイン）。onOk は「OK」を押した処理の中でそのまま実行する（スマホで入力欄にフォーカスしてキーボードを出せるように）
function ask(msg, o = {}) {
  return new Promise((res) => {
    const d = $("#dlg"),
      ok = $("#dlgOk"),
      no = $("#dlgNo");
    $("#dlgT").textContent = o.title || "確認";
    $("#dlgM").textContent = msg;
    ok.textContent = o.ok || "OK";
    ok.className = "btn " + (o.danger ? "dng" : "pri");
    no.textContent = o.cancel || "キャンセル";
    no.hidden = !!o.alert;
    d.hidden = false;
    const close = (v) => {
      d.hidden = true;
      ok.onclick = no.onclick = null;
      if (v && o.onOk) o.onOk();
      res(v);
    };
    ok.onclick = () => close(true);
    no.onclick = () => close(false);
  });
}
const guard = (cond, msg, fn, o = {}) => {
  if (cond) ask(msg, { danger: true, ...o, onOk: fn });
  else fn();
};
// 入力欄にカーソルを合わせたら、最後の文字の右にカーソルを置く
let focusT = 0;
const toEnd = (el) => {
  try {
    const n = el.value.length;
    el.setSelectionRange(n, n);
  } catch (e) {}
};
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.tagName !== "INPUT" || el.type === "checkbox") return;
  focusT = Date.now();
  setTimeout(() => toEnd(el), 0);
});
document.addEventListener("pointerup", (e) => {
  const el = e.target;
  if (el.tagName === "INPUT" && el.type !== "checkbox" && Date.now() - focusT < 500)
    setTimeout(() => toEnd(el), 0);
});
// ±ボタンを押しても入力中の欄からフォーカスを外さない（キーボードを閉じない）
let lastIn = null,
  blurT = 0;
document.addEventListener("focusout", (e) => {
  if (e.target.tagName === "INPUT" && e.target.type !== "checkbox") {
    lastIn = e.target;
    blurT = Date.now();
  }
});
["pointerdown", "mousedown", "touchend"].forEach((t) =>
  document.addEventListener(
    t,
    (e) => {
      const s = e.target.closest && e.target.closest(".sign,.gsg");
      const a = document.activeElement;
      if (!s || !a || a.tagName !== "INPUT" || a.type === "checkbox") return;
      if (t === "touchend") {
        e.preventDefault();
        s.click();
      } else e.preventDefault();
    },
    { passive: false },
  ),
);
document.addEventListener("click", (e) => {
  if (!e.target.closest(".sign,.gsg")) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (lastIn && document.contains(lastIn) && Date.now() - blurT < 800 && (!a || a.tagName !== "INPUT"))
      lastIn.focus();
  }, 0);
});
function fb(t) {
  const a = document.createElement("textarea");
  a.value = t;
  document.body.appendChild(a);
  a.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {}
  a.remove();
  $("#cmsg").textContent = ok ? "コピーしました" : "コピーできませんでした。表を長押しで選択してください";
}
