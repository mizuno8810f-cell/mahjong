// ===== 過去の設定を引き継ぐ =====
// ・この端末で使った卓のメンバー（名前・人数）・ルール・レートを、新しい順に最大5つ、自動で覚える（localStorage `mj-presets`）
//   中身が全く同じ卓は1つにまとめる（同じ顔ぶれで何回遊んでも、ほかの組み合わせが押し出されない）。
//   名前もルールもなく、レートも最初のまま（点3）の卓は覚えない
// ・「新しい卓を作る」を押したとき：覚えている卓があれば一覧を出し、引き継ぐ卓と、引き継ぐもの（メンバー・ルール・レート）を選ぶ。
//   「新しい設定で開始」なら引き継がずに作る
// ・卓に入ったあと：「☰ メニュー」の「📋 過去の設定を引き継ぐ」から、今の卓に引き継ぐ（今の卓の内容を上書きする）
// ・スコア・場代・調整用などは引き継がない
const PRKEY = "mj-presets",
  PR_MAX = 5;
let prList = [];
try {
  prList = JSON.parse(localStorage.getItem(PRKEY)) || [];
} catch (e) {}
const prSig = (d) => JSON.stringify([d.names, d.rules, d.rateMode, d.custom]);
let prT = 0;
// save() のたびに呼ぶ（core.js）。少し待ってから、今の卓の設定を覚える
function presetKeep() {
  if (!room || ro) return;
  clearTimeout(prT);
  prT = setTimeout(() => {
    if (!room || ro) return;
    const d = { names: S.players.map((p) => p.name.trim()), rules: S.rules || null, rateMode: S.rateMode, custom: S.rateMode === "c" ? S.custom : "" };
    if (!d.names.some((x) => x) && !d.rules && d.rateMode === "3") return;
    const sig = prSig(d);
    prList = [{ room, t: Date.now(), ...d }, ...prList.filter((x) => x.room !== room && prSig(x) !== sig)].slice(0, PR_MAX);
    try {
      localStorage.setItem(PRKEY, JSON.stringify(prList));
    } catch (e) {}
  }, 1500);
}
const prRate = (x) => (x.rateMode === "3" ? "点3" : x.rateMode === "5" ? "点5" : `${x.custom || 0}pt`);
const prNames = (x) => x.names.map((n, i) => n || "P" + (i + 1)).join("・");
const prDate = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};
// 今の卓にスコアが入っているか（スコア記録か、精算の最終スコア）。入っていれば、メンバーは引き継げない
// （人数や並びが変わると、入っているスコアが別の人のものになったり、消えたりするため）
const prScored = () => S.games.some((g) => !rowSt(g).none) || S.players.some((p) => has(p.score));
let prMode = "create"; // create：新しい卓を作るとき／room：今の卓に引き継ぐとき
let prPending = null; // 作った卓に入ったら引き継ぐもの
// 一覧（今の卓は出さない）
const prItems = () => prList.filter((x) => !room || x.room !== room);
function openPreset(mode) {
  prMode = mode;
  const L = prItems();
  const create = mode === "create",
    lockM = !create && prScored();
  $("#prb").innerHTML = `<h2>${create ? "新しい卓を作る" : "過去の設定を引き継ぐ"}<button class="btn sm" data-pr="close">閉じる</button></h2>
  <p class="hint" style="margin:0 0 8px">${
    L.length
      ? `過去の設定を引き継げます。引き継ぐ卓と、引き継ぐものを選んでください。${create ? "" : "<br><b>今の卓のメンバー・ルール・レートを上書きします</b>（スコア・場代などはそのまま）。"}`
      : "引き継げる過去の設定はまだありません（この端末で使った卓の設定が、ここに出ます）。"
  }</p>
  ${
    L.length
      ? `<div class="prlist">${L.map(
          (x, i) => `<label class="prrow"><input type="radio" name="pr" value="${i}"${i ? "" : " checked"}><span><b>${esc(prNames(x))}</b><small>${prDate(x.t)} ／ ${x.names.length}人 ／ ${prRate(x)} ／ ${x.rules ? "ルールあり" : "ルールなし"}</small></span></label>`,
        ).join("")}</div>
  <div class="prwhat"><span class="hint">引き継ぐもの</span>
    <label${lockM ? ' class="off"' : ""}><input type="checkbox" data-pw="m"${lockM ? " disabled" : " checked"}> メンバー（名前・人数）</label>
    <label><input type="checkbox" data-pw="r" checked> ルール</label>
    <label><input type="checkbox" data-pw="t" checked> レート</label>
    ${lockM ? '<span class="hint">この卓にはスコアが入っているため、メンバーは引き継げません（ルール・レートは引き継げます）。</span>' : ""}
  </div>`
      : ""
  }
  <p class="note warn" id="prmsg" style="margin:6px 0 0"></p>
  <div class="tbtns">${create ? '<button class="btn" data-pr="fresh">新しい設定で開始</button>' : ""}${L.length ? `<button class="btn pri" data-pr="use">${create ? "引き継いで開始" : "引き継ぐ"}</button>` : ""}</div>`;
  $("#prm").hidden = false;
}
// 選んだ卓の設定を、今の S に入れる
function prApply(x, w) {
  if (w.m && room && madeRoom !== room && prScored()) w.m = false; // 念のため（スコアが入った卓では、メンバーは引き継がない）
  if (w.m) {
    const n = Math.max(2, x.names.length);
    while (S.players.length < n) S.players.push(mkP());
    S.players.length = n;
    S.players.forEach((p, i) => (p.name = x.names[i] || ""));
  }
  if (w.r) S.rules = x.rules ? JSON.parse(JSON.stringify(x.rules)) : null;
  if (w.t) {
    S.rateMode = x.rateMode;
    S.custom = x.custom || "";
  }
  save();
  all();
}
// 作った卓に入った直後（main.js から）：選んでいた設定を入れる
function presetAfterCreate() {
  if (!prPending || !room || madeRoom !== room) return;
  const { x, w } = prPending;
  prPending = null;
  prApply(x, w);
}
$("#prm").addEventListener("click", (e) => {
  if (e.target.id === "prm") return ($("#prm").hidden = true);
  const b = e.target.closest("[data-pr]");
  if (!b) return;
  const a = b.dataset.pr;
  if (a === "close") return ($("#prm").hidden = true);
  if (a === "fresh") {
    prPending = null;
    $("#prm").hidden = true;
    return createRoom();
  }
  if (a === "use") {
    const r = $("#prb input[name=pr]:checked"),
      x = r && prItems()[+r.value],
      w = {};
    document.querySelectorAll("#prb [data-pw]").forEach((c) => (w[c.dataset.pw] = c.checked));
    if (!x) return;
    if (!w.m && !w.r && !w.t) return ($("#prmsg").textContent = "引き継ぐものを1つ以上選んでください");
    $("#prm").hidden = true;
    if (prMode === "create") {
      prPending = { x, w };
      return createRoom();
    }
    if (!room || ro) return;
    prApply(x, w);
    setSync("過去の設定を引き継ぎました");
  }
});
$("#presetbtn").addEventListener("click", () => {
  if (ro) return setSync("閲覧のみの卓では引き継げません");
  openPreset("room");
});
