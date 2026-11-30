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
function a2hsSteps() {
  const ua = UA,
    ios = isIOS;
  if (ios && !/CriOS|FxiOS|EdgiOS/.test(ua))
    return "1. 画面右下の「…」ボタンを押す\n2. 「共有」を押す\n3. メニューを下にスクロールして「ホーム画面に追加」を押す\n4. 「Webアプリとして開く」をオンにして、右上の「追加」を押す\n\n※ 画面の下に共有ボタン（四角から↑が出ているマーク）が出ている場合は、それを押して3.へ\n※「ホーム画面に追加」が見つからないときは、メニューの一番下の「アクションを編集」から追加できます";
  if (ios)
    return "1. アドレスバーの横にある共有ボタン（四角から↑が出ているマーク）を押す\n2. 「ホーム画面に追加」を押す\n3. 右上の「追加」を押す\n\n※ うまくいかないときは Safari で開いてから追加してください";
  return "1. 右上の「︙」（メニュー）を押す\n2. 「ホーム画面に追加」または「アプリをインストール」を押す\n3. 「追加」または「インストール」を押す";
}
function openA2hs() {
  const note = "\n\nホーム画面のアイコンから開くと、最初の画面から始まります（前回の卓が24時間以内なら「続きから開く」が出ます）。";
  if (installPrompt)
    return ask("このアプリをホーム画面に追加します。" + note, {
      title: "ホーム画面に追加",
      ok: "追加する",
      onOk: async () => {
        installPrompt.prompt();
        try {
          await installPrompt.userChoice;
        } catch (e) {}
        installPrompt = null;
      },
    });
  ask(a2hsSteps() + note, { title: "ホーム画面に追加する方法", ok: "閉じる", alert: true });
}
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
