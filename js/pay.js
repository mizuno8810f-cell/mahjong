// 誰が誰に払うかの計算（場代などの立替の精算用）
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・人ごとに「場代」（場代などの±円。精算の入力に合わせて自動で変わる）と「調整用」（±と金額（円）を入れる）を横に並べ、
//   その合計で誰が誰に何円払うかを出す
// ・入力した金額と結果は DB に保存しない（ほかの人と共有しない・変更履歴にも残らない）。
//   この端末の中（localStorage `mj-pay-<部屋ID>`）にだけ置き、卓が閲覧のみになったら消す

const PAY_KEY = () => "mj-pay-" + room;
let payState = null,
  paySig = ""; // 入力画面を作ったときのメンバー（変わったときだけ作り直す） // { open, vals: { プレイヤーID: { sign, v } }, result, t }
function payLoad() {
  try {
    payState = JSON.parse(localStorage.getItem(PAY_KEY())) || null;
  } catch (e) {
    payState = null;
  }
  // 前の形（場代込みの金額）で残っている分は、場代を引いて調整用の金額にする
  if (payState && payState.vals && payState.v !== 2) {
    const R = settle(S);
    S.players.forEach((p, i) => {
      const c = payState.vals[p.id];
      if (!c || !has(c.v)) return;
      const a = payVal(c) - R.yenR[i];
      payState.vals[p.id] = { sign: a < 0 ? -1 : 1, v: a ? String(Math.abs(a)) : "" };
    });
    payState.result = null;
  }
  if (payState) payState.v = 2;
}
function paySave() {
  try {
    if (payState) localStorage.setItem(PAY_KEY(), JSON.stringify({ ...payState, t: Date.now() }));
    else localStorage.removeItem(PAY_KEY());
  } catch (e) {}
}
// 閲覧のみになった卓の分は消す。ほかの卓の分も、2日以上たったものは消す（閲覧のみは最終更新から24時間なので）
function payPurge() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("mj-pay-")) continue;
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      if (!v.t || Date.now() - v.t > 2 * RO_MS) localStorage.removeItem(k);
    }
  } catch (e) {}
}
// 場代などの±円（精算の入力から毎回計算する）
const payFee = () => settle(S).yenR;
const payVal = (c) => (c && has(c.v) ? c.sign * num(c.v) : 0);
function rPay() {
  const wrap = $("#paywrap");
  if (!wrap) return;
  if (!room || ro) {
    // 閲覧のみの卓：ボタンも入力も出さず、この端末に残っている分も消す
    if (room && ro) {
      payState = null;
      paySave();
    }
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  if (!payState || payState.room !== room) {
    payLoad();
    if (payState) payState.room = room;
  }
  const open = !!(payState && payState.open);
  $("#payopen").hidden = open;
  $("#pay").hidden = !open;
  if (!open) {
    paySig = "";
    return;
  }
  // メンバー（名前・人数）が同じなら作り直さない（ほかの人の更新で画面全体を描き直しても、入力中のカーソルが外れないように）
  const sig = S.players.map((p, i) => p.id + ":" + nm(p, i)).join("|");
  if (sig === paySig && $("#pay").innerHTML) return payFeeUpd(); // 場代の欄だけ最新にする
  paySig = sig;
  const act = document.activeElement,
    focusId = act && act.dataset && act.dataset.pay === "v" ? act.dataset.id : null; // 作り直したあと、入力中の欄にカーソルを戻す
  const vals = payState.vals || {};
  $("#pay").innerHTML = `<div class="rsh">誰が誰に払うかを計算</div>
  <p class="note warn paywarn">⚠ 賭け麻雀（お金を賭けること）は法律で禁止されています。絶対にやめましょう。<br>この計算は、場代などの立替を精算するためのものです。</p>
  <p class="hint" style="margin:6px 0 0">場代などは精算の入力から自動で入ります。ほかに受け取る額は＋、払う額は−で「調整用」に入れてください（円）。</p>
  <div class="payrow payhd"><span></span><span>場代など(円)</span><span>調整用(円)</span></div>
  ${S.players
    .map((p, i) => {
      const c = vals[p.id] || { sign: 1, v: "" };
      return `<div class="payrow"><span class="nm">${esc(nm(p, i))}</span><span class="payfee" id="pf-${p.id}"></span><button class="sign ${c.sign > 0 ? "p" : "m"}" data-pay="sign" data-id="${p.id}" aria-label="符号を切り替え">${c.sign > 0 ? "＋" : "−"}</button><input class="num" data-pay="v" data-id="${p.id}" value="${esc(c.v)}" inputmode="none" data-calc="signed" placeholder="0" aria-label="${esc(nm(p, i))}の調整用の金額"></div>`;
    })
    .join("")}
  <div class="sum" id="paysum"></div>
  <button class="btn pri paycalc" data-pay="calc">精算する</button>
  <div class="acts paysub"><button class="btn sm" data-pay="reset">調整用をリセット</button><button class="btn sm" data-pay="close">閉じる</button></div>
  <div id="payres"></div>`;
  payFeeUpd();
  rPayResult();
  if (focusId) {
    const el = document.querySelector(`[data-pay=v][data-id="${focusId}"]`);
    if (el) el.focus();
  }
}
// 場代の欄を最新にする。場代が変わったら出ている精算の結果は消す（古い金額のままにしない）
function payFeeUpd() {
  const fee = payFee(),
    sig = fee.join(",");
  S.players.forEach((p, i) => {
    const el = document.getElementById("pf-" + p.id);
    if (el) el.textContent = fee[i] ? (fee[i] > 0 ? "+" : "−") + Math.abs(fee[i]).toLocaleString("ja-JP") : "0";
  });
  if (payState.feeSig !== undefined && payState.feeSig !== sig && payState.result) {
    payState.result = null;
    rPayResult();
  }
  payState.feeSig = sig;
  paySave();
  paySum();
}
// 1人ずつの合計（場代＋調整用）
const payTotals = () => {
  const fee = payFee();
  return S.players.map((p, i) => fee[i] + payVal((payState.vals || {})[p.id]));
};
function paySum() {
  const s = payTotals().reduce((a, v) => a + v, 0),
    ok = Math.abs(s) < 0.5;
  const el = $("#paysum");
  if (el) el.innerHTML = `<span>合計</span><b class="${ok ? "ok" : "warn"}">${fyen(s)}${ok ? " ✓" : "（0になるように入れてください）"}</b>`;
  return ok;
}
function rPayResult() {
  const el = $("#payres");
  if (!el) return;
  const r = payState.result;
  el.innerHTML = r
    ? r.length
      ? `<div class="ylist" style="margin-top:8px">${r
          .map(
            ([f, t, m]) =>
              `<div class="yrow"><span class="who">${esc(f)}</span><span class="ar">→</span><span class="who">${esc(t)}</span><b>${m.toLocaleString("ja-JP")}円</b></div>`,
          )
          .join("")}</div>`
      : '<div class="empty" style="margin-top:8px">払う人はいません</div>'
    : "";
}
function payCalc() {
  if (!paySum()) {
    payState.result = null;
    rPayResult();
    return;
  }
  const ps = S.players,
    rn = roundNet(payTotals(), 1);
  payState.result = transfersOf(rn).map(([f, t, m]) => [nm(ps[f], f), nm(ps[t], t), m]);
  paySave();
  rPayResult();
}
$("#payopen").addEventListener("click", () => {
  if (!room || ro) return;
  if (!payState || !payState.vals) payState = { room, v: 2, vals: {}, result: null };
  payState.open = true;
  paySave();
  rPay();
  guideCheck("pay"); // 利用ガイド（誰が誰に払うか）
});
$("#pay").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-pay]"); // ボタンだけ（入力欄を押したときに画面を作り直さない）
  if (!b || !payState) return;
  const a = b.dataset.pay;
  if (a === "sign") {
    const c = ((payState.vals ||= {})[b.dataset.id] ||= { sign: 1, v: "" });
    c.sign *= -1;
    b.className = "sign " + (c.sign > 0 ? "p" : "m");
    b.textContent = c.sign > 0 ? "＋" : "−";
    payState.result = null;
    paySave();
    paySum();
    return rPayResult();
  }
  if (a === "reset") {
    payState.vals = {};
    payState.result = null;
  }
  if (a === "close") payState.open = false;
  if (a === "calc") return payCalc();
  paySave();
  paySig = "";
  rPay();
});
$("#pay").addEventListener("input", (e) => {
  const el = e.target;
  if (el.dataset.pay !== "v" || !payState) return;
  const c = ((payState.vals ||= {})[el.dataset.id] ||= { sign: 1, v: "" });
  if (/^[-−ー]/.test(el.value)) {
    c.sign = -1;
    el.value = el.value.replace(/^[-−ー]/, "");
    const s = el.previousElementSibling;
    s.className = "sign m";
    s.textContent = "−";
  }
  c.v = el.value.replace(/[^\d]/g, "");
  payState.result = null;
  paySave();
  paySum();
  rPayResult();
});
payPurge();
