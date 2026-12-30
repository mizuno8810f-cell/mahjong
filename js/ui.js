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
  if (ok && typeof fbAsk === "function") fbAsk(); // 終わったところで、ご意見を聞く（feedback.js）
}

// ===== ホーム画面に追加 =====
// すでにホーム画面から開いている（アプリとして起動している）ときは案内を出さない
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installPrompt = null; // Android の Chrome などで使える「インストール」の呼び出し
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  $("#a2hs").hidden = true;
});
// スマホ・タブレットだけに案内を出す（パソコンでは出さない）
const UA = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const isMobile = isIOS || /Android/.test(UA);
// 端末ごとの手順（ダイアログ上部のタブで切り替える。開いたときは使っている端末のタブ）
const A2HS = [
  {
    k: "safari",
    t: "iPhone（Safari）",
    steps: [
      "アドレスバーの左にある「≡」（横線3本）のボタンを押す",
      "「共有」を押す<small>（四角から↑が出ているマーク）</small>",
      "メニューを下にスクロールして「ホーム画面に追加」を押す",
      "「Webアプリとして開く」をオンにして、右上の「追加」を押す",
    ],
  },
  {
    k: "ichrome",
    t: "iPhone（Chrome）",
    steps: [
      "アドレスバーの右にある共有ボタンを押す<small>（四角から↑が出ているマーク）</small>",
      "「ホーム画面に追加」を押す",
      "右上の「追加」を押す",
    ],
  },
  {
    k: "android",
    t: "Android",
    steps: [
      "右上の「︙」（メニュー）を押す",
      "「ホーム画面に追加」または「アプリをインストール」を押す",
      "「追加」または「インストール」を押す",
    ],
  },
];
let a2Tab = isIOS ? (/CriOS|FxiOS|EdgiOS/.test(UA) ? "ichrome" : "safari") : "android";
function rA2hs() {
  const cur = A2HS.find((x) => x.k === a2Tab);
  $("#a2b").innerHTML = `<h2>ホーム画面に追加する方法<button class="btn sm" data-a2="close">閉じる</button></h2>
  <div class="chips tbar">${A2HS.map((x) => `<button class="btn sm${x.k === a2Tab ? " on" : ""}" data-a2="tab" data-v="${x.k}">${x.t}</button>`).join("")}</div>
  <ol class="a2steps">${cur.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
  ${cur.k === "android" && installPrompt ? '<div class="tbtns"><button class="btn pri" data-a2="install">今すぐホーム画面に追加</button></div>' : ""}`;
}
function openA2hs() {
  rA2hs();
  $("#a2m").hidden = false;
}
$("#a2m").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a2]");
  if (!b) return;
  const a = b.dataset.a2;
  if (a === "close") $("#a2m").hidden = true;
  if (a === "tab") {
    a2Tab = b.dataset.v;
    rA2hs();
  }
  if (a === "install" && installPrompt) {
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch (x) {}
    installPrompt = null;
    $("#a2m").hidden = true;
  }
});
// 最初の画面のカードと、画面上部のボタン（どの画面からでも押せる）
$("#a2hs").hidden = $("#a2hsTop").hidden = !isMobile || isStandalone();
$("#a2hsbtn").addEventListener("click", openA2hs);
$("#a2hsTop").addEventListener("click", openA2hs);

// 文字をコピー（使えないブラウザでは、選択してコピーする方法に切り替える）
async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch (e) {
    const a = document.createElement("textarea");
    a.value = t;
    document.body.appendChild(a);
    a.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (x) {}
    a.remove();
    return ok;
  }
}
// アプリ（最初の画面）のURL。ホーム画面から開いていてアドレスバーがなくても正しいURLを作る
const appUrl = () => location.origin + location.pathname;
$("#applink").addEventListener("click", async (e) => {
  const b = e.currentTarget,
    ok = await copyText(appUrl());
  b.textContent = ok ? "✓ リンクをコピーしました" : "コピーできませんでした：" + appUrl();
  setTimeout(() => (b.textContent = "🔗 このアプリのリンクをコピー"), 2500);
});
