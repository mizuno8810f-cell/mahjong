// ===== ご意見（フィードバック） =====
// ・画面上部の「💬 ご意見」ボタン（メイン画面は #fbH、卓の中は #fbbtn）から、いつでも送れる
// ・精算の「結果をコピー」を押したあと、アプリから「雀帳はいかがでしたか？」と1回だけ聞く（fbAsk）
//   出すのは：2つ目以降の卓（今の卓のほかに、この端末で入ったことのある卓がある）・閲覧のみでない・ガイドの最中でない・
//   まだ送っていない・「もう聞かない」を押していない・「あとで」から2週間たっている、のすべてを満たすとき
// ・聞いた画面を閉じたら、「💬 ご意見」ボタンを指して、いつでも送れることを知らせる
// ・送った内容は DB の mj_feedback に入れる（満足度1〜4・文章・送った画面・卓の番号。名前やIDは入れない）
const FBKEY = "mj-fb"; // { done: 送った, never: もう聞かない, later: 「あとで」を押した時刻 }
const FB_LATER = 14 * 864e5;
let fbSt = {};
try {
  fbSt = JSON.parse(localStorage.getItem(FBKEY)) || {};
} catch (e) {}
const fbSave = () => {
  try {
    localStorage.setItem(FBKEY, JSON.stringify(fbSt));
  } catch (e) {}
};
let fbRate = 0,
  fbAsked = false; // アプリから聞いて開いた
const FB_FACE = ["😞", "😐", "🙂", "😄"];
function rFb() {
  $("#fbb").innerHTML = `<h2>${fbAsked ? "雀帳はいかがでしたか？" : "雀帳へのご意見"}<button class="btn sm" data-fb="close">閉じる</button></h2>
  <p class="hint" style="margin:0 0 10px">${fbAsked ? "よろしければ、使ってみた感想を教えてください。" : "使ってみた感想や、困ったこと・ほしい機能などを教えてください。"}お名前やIDは送られません。</p>
  <div class="fbface">${FB_FACE.map((f, i) => `<button class="btn" data-fb="rate" data-v="${i + 1}" aria-label="満足度${i + 1}">${f}</button>`).join("")}</div>
  <textarea id="fbtext" rows="4" maxlength="1000" placeholder="自由にお書きください（任意）"></textarea>
  <p class="hint" id="fbmsg" style="margin:6px 0 0"></p>
  <div class="tbtns">${fbAsked ? '<button class="btn" data-fb="never">もう聞かない</button><button class="btn" data-fb="later">あとで</button>' : ""}<button class="btn pri" data-fb="send">送る</button></div>`;
}
function openFb(asked) {
  fbAsked = !!asked;
  fbRate = 0;
  rFb();
  $("#fbm").hidden = false;
}
function closeFb() {
  $("#fbm").hidden = true;
  if (!fbAsked) return;
  fbAsked = false;
  // アプリから聞いたあと：いつでも送れることを、ボタンを指して知らせる
  gNow = {
    name: "fb",
    tip: true,
    steps: [
      room
        ? { sel: "#fbbtn", menu: true, text: "「☰ メニュー」の中の「💬 ご意見」のボタンから、いつでもご意見を送れます。" }
        : { sel: "#fbH", text: "この「💬 ご意見」のボタンから、いつでもご意見を送れます。" },
    ],
    i: 0,
  };
  setTimeout(gShow, 100);
}
function fbAsk() {
  if (fbSt.done || fbSt.never || Date.now() - (fbSt.later || 0) < FB_LATER) return;
  if (!room || ro || gNow || !$("#fbm").hidden) return;
  let n = 0;
  try {
    n = Object.keys(JSON.parse(localStorage.getItem("mj-cache")) || {}).filter((k) => +k !== +room).length;
  } catch (e) {}
  if (!n) return; // 初めての卓では聞かない（今の卓のほかに、この端末で入ったことのある卓がない）
  setTimeout(() => {
    if (room && !gNow && $("#fbm").hidden && $("#dlg").hidden) openFb(true);
  }, 1500); // 「コピーしました」を見てから
}
$("#fbm").addEventListener("click", async (e) => {
  if (e.target.id === "fbm") return closeFb(); // 外側を押したら閉じる
  const b = e.target.closest("[data-fb]");
  if (!b) return;
  const a = b.dataset.fb;
  if (a === "close") return closeFb();
  if (a === "later" || a === "never") {
    if (a === "later") fbSt.later = Date.now();
    else fbSt.never = 1;
    fbSave();
    return closeFb();
  }
  if (a === "rate") {
    fbRate = +b.dataset.v;
    document.querySelectorAll("#fbb [data-fb=rate]").forEach((x) => x.classList.toggle("on", +x.dataset.v === fbRate));
    return;
  }
  if (a === "send") {
    const body = $("#fbtext").value.trim(),
      msg = $("#fbmsg");
    if (!fbRate && !body) return (msg.textContent = "満足度を選ぶか、ご意見を書いてください");
    if (!sb) return (msg.textContent = "送れませんでした。通信を確かめて、もう一度お試しください");
    b.disabled = true;
    msg.textContent = "送っています…";
    const { error } = await sb.from("mj_feedback").insert({
      rating: fbRate || null,
      body: body || null,
      screen: room ? (S.mode === "seisan" ? "精算" : "スコア記録") : "メイン",
      room_id: room || null,
      asked: fbAsked,
    });
    b.disabled = false;
    if (error) return (msg.textContent = "送れませんでした。通信を確かめて、もう一度お試しください");
    fbSt.done = 1;
    fbSave();
    $("#fbb").innerHTML = `<h2>ありがとうございました<button class="btn sm" data-fb="close">閉じる</button></h2>
  <p class="hint" style="margin:0">いただいたご意見は、雀帳をよくするために使わせていただきます。</p>`;
  }
});
$("#fbH").addEventListener("click", () => openFb(false));
$("#fbbtn").addEventListener("click", () => openFb(false));
