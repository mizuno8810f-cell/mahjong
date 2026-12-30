// 誰が誰に払うかの計算（場代などの立替の精算用）
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・人ごとに「場代など」（場代などの±円。精算の入力に合わせて自動で変わる）と「調整用」（±と金額（円）を入れる）を横に並べ、
//   その合計で誰が誰に何円払うかを出す
// ・調整用の金額と「精算する」の結果は、ほかの入力と同じく卓ごとに DB に保存し、みんなの画面にリアルタイムで反映する
//   （プレイヤーごとの adj・adjSign、卓の payRes）。
// ・調整用の金額（内訳）は、卓が閲覧のみになったあと DB から消す（GitHub Actions が3日おきに mj_purge_pay を呼ぶ）。
//   閲覧のみの卓では、結果（誰が±何円か・誰が誰に何円）だけを出す
// ・入力画面を開いているかどうかだけは、この端末の中（localStorage `mj-pay-<部屋ID>`）に置く

const PAY_KEY = () => "mj-pay-" + room;
let payState = null, // { room, open }
  paySig = ""; // 入力画面を作ったときのメンバー（変わったときだけ作り直す）
function payLoad() {
  try {
    const v = JSON.parse(localStorage.getItem(PAY_KEY())) || null;
    payState = v ? { room, open: !!v.open } : null; // 前の版で端末に残していた金額・結果は使わない
  } catch (e) {
    payState = null;
  }
  paySave();
}
function paySave() {
  try {
    if (payState) localStorage.setItem(PAY_KEY(), JSON.stringify({ open: !!payState.open, t: Date.now() }));
    else localStorage.removeItem(PAY_KEY());
  } catch (e) {}
}
// 2日以上たった分と、前の版で金額・結果を残していた分は消す
function payPurge() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("mj-pay-")) continue;
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      if (!v.t || Date.now() - v.t > 2 * RO_MS || v.vals || v.result) localStorage.removeItem(k);
    }
  } catch (e) {}
}
// 場代などの±円（精算の入力から毎回計算する）
const payFee = () => settle(S).yenR;
const payVal = (c) => (c && has(c.v) ? c.sign * num(c.v) : 0);
const payAdj = (p) => payVal({ sign: p.adjSign || 1, v: p.adj });
function rPay() {
  const wrap = $("#paywrap");
  if (!wrap) return;
  if (!room) return (wrap.hidden = true);
  if (ro) {
    // 閲覧のみの卓：調整用の内訳は出さず、「精算する」で出した結果だけを出す（あとから払う人が見られるように）
    wrap.hidden = !S.payRes;
    $("#payopen").hidden = true;
    $("#pay").hidden = false;
    paySig = "";
    $("#pay").innerHTML = S.payRes ? payResHtml(true) : "";
    return;
  }
  wrap.hidden = false;
  if (!payState || payState.room !== room) payLoad();
  const open = !!(payState && payState.open);
  $("#payopen").hidden = open;
  $("#pay").hidden = !open;
  if (!open) {
    paySig = "";
    return;
  }
  // メンバー（名前・人数）が同じなら作り直さず、値だけ最新にする（ほかの人の更新で、入力中のカーソルが外れないように）
  const sig = S.players.map((p, i) => p.id + ":" + nm(p, i)).join("|");
  if (sig === paySig && $("#pay").innerHTML) return payUpd();
  paySig = sig;
  const act = document.activeElement,
    focusId = act && act.dataset && act.dataset.pay === "v" ? act.dataset.id : null; // 作り直したあと、入力中の欄にカーソルを戻す
  $("#pay").innerHTML = `  <p class="note warn paywarn">⚠ 賭け麻雀（お金を賭けること）は法律で禁止されています。絶対にやめましょう。<br>この計算は、場代などの立替を精算するためのものです。</p>
  <p class="hint" style="margin:6px 0 0">場代などは精算の入力から自動で入ります。ほかに受け取る額は＋、払う額は−で「調整用」に入れてください（円）。<br>調整用の金額（内訳）は、卓が閲覧のみになったあと自動で削除されます。誰が±何円か・誰が誰に何円払うかの結果は残ります。</p>
  <div class="payrow payhd"><span></span><span>場代など(円)</span><span>調整用(円)</span></div>
  ${S.players
    .map(
      (p, i) =>
        `<div class="payrow"><span class="nm">${esc(nm(p, i))}</span><span class="payfee" id="pf-${p.id}"></span><button class="sign" data-pay="sign" data-id="${p.id}" aria-label="符号を切り替え"></button><input class="num" data-pay="v" data-id="${p.id}" inputmode="none" data-calc="signed" placeholder="0" aria-label="${esc(nm(p, i))}の調整用の金額"></div>`,
    )
    .join("")}
  <div class="sum" id="paysum"></div>
  <button class="btn pri paycalc" data-pay="calc">精算する</button>
  <div class="acts paysub"><button class="btn sm" data-pay="reset">調整用をリセット</button><button class="btn sm" data-pay="close">閉じる</button></div>
  <div id="payres"></div>`;
  payUpd();
  if (focusId) {
    const el = document.querySelector(`[data-pay=v][data-id="${focusId}"]`);
    if (el) el.focus();
  }
}
// 画面の値を S（DB と同じ内容）に合わせる。入力中の欄はそのまま
function payUpd() {
  S.players.forEach((p) => {
    const b = document.querySelector(`[data-pay=sign][data-id="${p.id}"]`),
      el = document.querySelector(`[data-pay=v][data-id="${p.id}"]`),
      sg = p.adjSign || 1;
    if (b) {
      b.className = "sign " + (sg > 0 ? "p" : "m");
      b.textContent = sg > 0 ? "＋" : "−";
    }
    if (el && el !== document.activeElement && el.value !== (p.adj || "")) el.value = p.adj || "";
  });
  payFeeUpd();
}
// 場代の欄・合計・結果を最新にする（結果は、今の値から毎回計算する）
function payFeeUpd() {
  const fee = payFee();
  S.players.forEach((p, i) => {
    const el = document.getElementById("pf-" + p.id);
    if (el) el.textContent = fee[i] ? (fee[i] > 0 ? "+" : "−") + Math.abs(fee[i]).toLocaleString("ja-JP") : "0";
  });
  payKeep();
  paySum();
  rPayResult();
}
// 場代などが変わって、出ている結果と合わなくなったら、計算し直す（合計が0でなければ結果を消す）。
// 入力画面を開いていなくても、精算の入力が変わるたびに呼ぶ（seisan.js の calc）
function payKeep() {
  if (!room || ro || !S.payRes) return;
  const n = payMake();
  if (JSON.stringify(n) !== JSON.stringify(S.payRes)) {
    S.payRes = n;
    save();
  }
}
// 1人ずつの合計（場代＋調整用）
const payTotals = () => {
  const fee = payFee();
  return S.players.map((p, i) => fee[i] + payAdj(p));
};
function paySum() {
  const s = payTotals().reduce((a, v) => a + v, 0),
    ok = Math.abs(s) < 0.5;
  const el = $("#paysum");
  if (el) el.innerHTML = `<span>合計</span><b class="${ok ? "ok" : "warn"}">${fyen(s)}${ok ? " ✓" : "（0になるように入れてください）"}</b>`;
  return ok;
}
// 今の入力から結果を作る（合計が0でなければ null）
function payMake() {
  if (!paySum()) return null;
  const ps = S.players,
    rn = roundNet(payTotals(), 1);
  return { tot: ps.map((p, i) => [p.id, rn[i]]), tr: transfersOf(rn).map(([f, t, m]) => [ps[f].id, ps[t].id, m]) };
}
// 結果の表示。ro：閲覧のみの卓（誰が±何円か も出す）
function payResHtml(ro) {
  const r = S.payRes;
  if (!r) return "";
  const nmOf = (id) => {
    const i = S.players.findIndex((p) => p.id === id);
    return i < 0 ? "（抜けた人）" : nm(S.players[i], i);
  };
  const yen = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v).toLocaleString("ja-JP") + "円";
  const tot = ro
    ? `<div class="ylist" style="margin-top:6px">${r.tot.map(([id, v]) => `<div class="yrow ytot"><span class="who">${esc(nmOf(id))}</span><b>${yen(v)}</b></div>`).join("")}</div>`
    : "";
  const tr = r.tr.length
    ? `<div class="ylist" style="margin-top:8px">${r.tr
        .map(([f, t, m]) => `<div class="yrow"><span class="who">${esc(nmOf(f))}</span><span class="ar">→</span><span class="who">${esc(nmOf(t))}</span><b>${m.toLocaleString("ja-JP")}円</b></div>`)
        .join("")}</div>`
    : '<div class="empty" style="margin-top:8px">払う人はいません</div>';
  return ro
    ? `<p class="hint" style="margin:0">この卓は閲覧のみのため、精算の結果だけを表示しています（調整用の内訳は、閲覧のみになったあと自動で削除されます）。</p>
  <div class="rsh" style="margin-top:10px">1人ずつの精算（場代など＋調整用）</div>${tot}
  <div class="rsh" style="margin-top:10px">誰が誰に払うか</div>${tr}`
    : tr;
}
function rPayResult() {
  const el = $("#payres");
  if (el) el.innerHTML = payResHtml(false);
}
// 調整用を変えたら、出ている結果は消す（もう一度「精算する」を押す）
function payChanged() {
  S.payRes = null;
  save();
  payFeeUpd();
}
$("#payopen").addEventListener("click", () => {
  if (!room || ro) return;
  payState = { room, open: true };
  paySave();
  rPay();
  guideCheck("pay"); // 利用ガイド（誰が誰に払うか）
});
$("#pay").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-pay]"); // ボタンだけ（入力欄を押したときに画面を作り直さない）
  if (!b || !payState || ro) return;
  const a = b.dataset.pay;
  if (a === "sign") {
    const p = S.players.find((x) => x.id === b.dataset.id);
    if (!p) return;
    p.adjSign = (p.adjSign || 1) * -1;
    payUpd();
    return payChanged();
  }
  if (a === "reset") {
    S.players.forEach((p) => {
      p.adj = "";
      p.adjSign = 1;
    });
    payUpd();
    return payChanged();
  }
  if (a === "calc") {
    S.payRes = payMake();
    save();
    return rPayResult();
  }
  if (a === "close") {
    payState.open = false;
    paySave();
    paySig = "";
    rPay();
  }
});
$("#pay").addEventListener("input", (e) => {
  const el = e.target;
  if (el.dataset.pay !== "v" || !payState || ro) return;
  const p = S.players.find((x) => x.id === el.dataset.id);
  if (!p) return;
  if (/^[-−ー]/.test(el.value)) {
    p.adjSign = -1;
    el.value = el.value.replace(/^[-−ー]/, "");
  }
  p.adj = el.value.replace(/[^\d]/g, "");
  payUpd();
  payChanged();
});
payPurge();
