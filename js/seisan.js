// 精算タブ：画面の描画と、精算の計算（送金リスト）
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

function rMembers() {
  $("#cnt").textContent = $("#cnt2").textContent = S.players.length + "人";
  $("#minus").disabled = $("#minus2").disabled = S.players.length <= 2;
  $("#plus").disabled = $("#plus2").disabled = S.players.length >= 8;
  $("#members").innerHTML = $("#members2").innerHTML = S.players
    .map(
      (p, i) =>
        `<div class="row"><input data-k="name" data-id="${p.id}" value="${esc(p.name)}" placeholder="P${i + 1}" aria-label="${i + 1}人目の名前"></div>`,
    )
    .join("");
}
function rRate() {
  document
    .querySelectorAll("[data-rate]")
    .forEach((b) => b.classList.toggle("on", b.dataset.rate === S.rateMode));
  $("#custom").value = S.rateMode === "c" ? S.custom : String(rate());
  const r = rate();
  $("#ratehint").textContent = `スコア1あたり ${r.toLocaleString("ja-JP")}pt ／ スコア ＋10 なら ${fpt(10 * r)}`;
}
function rScores() {
  $("#scores").innerHTML = S.players
    .map(
      (p, i) =>
        `<div class="srow"><span class="nm">${esc(nm(p, i))}</span><button class="sign ${p.sign > 0 ? "p" : "m"}" data-act="sign" data-id="${p.id}" aria-label="符号を切り替え">${p.sign > 0 ? "＋" : "−"}</button><input class="num" data-k="score" data-id="${p.id}" value="${esc(p.score)}" inputmode="decimal" placeholder="未入力" aria-label="${esc(nm(p, i))}のスコア"><span class="yen" id="y-${p.id}"></span></div>`,
    )
    .join("");
}
function rFees() {
  const w = S.weightOn;
  $("#wOn").checked = w;
  $("#whint").hidden = !w;
  // 場代の合計の欄に保存済みの値を入れる（入力中なら書き換えない）
  if (document.activeElement !== $("#fee")) $("#fee").value = S.fee || "";
  $("#flbl").className = "lbl frow" + (w ? " w" : "");
  $("#flbl").innerHTML =
    `<span>名前</span><span>立替額</span><span></span>${w ? "<span></span>" : ""}<span style="text-align:right">負担</span>`;
  $("#fees").innerHTML = S.players
    .map(
      (p, i) =>
        `<div class="frow${w ? " w" : ""}"><span class="nm">${esc(nm(p, i))}</span><input class="num" data-k="paid" data-id="${p.id}" value="${esc(p.paid)}" inputmode="numeric" placeholder="立替 0" aria-label="${esc(nm(p, i))}の立替額"><button class="btn sm" data-act="full" data-id="${p.id}">全額</button>${w ? `<label class="wt wl"><span>割合</span><input class="num" data-k="weight" data-id="${p.id}" value="${esc(p.weight)}" inputmode="decimal" aria-label="${esc(nm(p, i))}の負担割合"></label>` : ""}<span class="yen bd" id="b-${p.id}"></span></div>`,
    )
    .join("");
}
const payerOpts = (sel) =>
  [
    ["fee", "場代を立て替えた人と同じ"],
    ...S.players.map((p, i) => [p.id, nm(p, i) + " が立替"]),
    ["self", "各自で支払済み"],
  ]
    .map(([v, t]) => `<option value="${esc(v)}"${sel === v ? " selected" : ""}>${esc(t)}</option>`)
    .join("");
function rExtras() {
  $("#exOn").checked = !!S.exOn;
  if (!S.exOn) {
    $("#extras").innerHTML = "";
    return;
  }
  S.players.forEach((p) => {
    if (!Array.isArray(p.items)) {
      p.items = num(p.extra) ? [{ id: nid(), label: "", amount: p.extra, payer: S.exPayer || "fee" }] : [];
    }
  });
  $("#extras").innerHTML =
    `<div class="bulk"><span>立て替えた人を一括変更</span><select id="exPayer" aria-label="全明細の立替者を一括変更"><option value="" selected>選択…</option>${payerOpts("")}</select><button class="btn sm on" data-act="bulk">一括変更</button></div>` +
    S.players
      .map(
        (p, i) =>
          `<div class="xp"><div class="xph"><span class="nm">${esc(nm(p, i))}</span><span class="xt" id="xt-${p.id}"></span></div>` +
          p.items
            .map(
              (it) =>
                `<div class="xi"><input data-k="ilabel" data-id="${p.id}" data-i="${it.id}" value="${esc(it.label)}" placeholder="内容（例: ドリンク）" aria-label="内容"><input class="num" data-k="iamt" data-id="${p.id}" data-i="${it.id}" value="${esc(it.amount)}" inputmode="numeric" placeholder="金額" aria-label="${esc(nm(p, i))}の個別費用の金額"><select data-k="ipayer" data-id="${p.id}" data-i="${it.id}" aria-label="立て替えた人">${payerOpts(it.payer || "fee")}</select><button class="btn sm" data-act="deli" data-id="${p.id}" data-i="${it.id}" aria-label="明細を削除">×</button></div>`,
            )
            .join("") +
          `<button class="btn sm add" data-act="addi" data-id="${p.id}">＋ 明細を追加</button></div>`,
      )
      .join("") +
    `<div class="sum"><span>個別費用 合計</span><b id="xsum"></b></div>`;
}
function rUnit() {
  document
    .querySelectorAll("[data-unit]")
    .forEach((b) => b.classList.toggle("on", +b.dataset.unit === S.unit));
  document
    .querySelectorAll("[data-ptunit]")
    .forEach((b) => b.classList.toggle("on", +b.dataset.ptunit === (S.ptUnit || 1)));
  // 端数は普段は畳んでおき、見出しに今の設定だけ出す
  const rs = $("#rndsum");
  if (rs) rs.textContent = `端数（${S.ptUnit || 1}pt・${S.unit || 1}円）`;
}
// 内訳表（円だけ）：名前・場代・調整用・個別・立替・円の差引
// 調整用(円)＝「誰が誰に払うか」で入れた金額 − 場代などの±円（入れていなければ空）。この端末の入力から出すので、ほかの人の画面には出ない
let bdData = null;
function rBd() {
  if (!bdData) return;
  const { ps, fb, xb, paid, xp, yenR } = bdData;
  const f = (v) =>
    Math.abs(v) < 0.5 ? "" : (v > 0 ? "+" : "−") + Math.round(Math.abs(v)).toLocaleString("ja-JP");
  const pv = typeof payState !== "undefined" && payState && payState.vals ? payState.vals : null,
    usePay = pv && ps.some((p) => pv[p.id] && has(pv[p.id].v));
  $("#tbody").innerHTML = ps
    .map(
      (p, i) =>
        `<tr><td>${esc(nm(p, i))}</td><td>${f(-fb[i])}</td><td>${usePay ? f(payVal(pv[p.id]) - yenR[i]) : ""}</td><td>${f(-xb[i])}</td><td>${f(paid[i] + xp[i])}</td><td class="t">${f(yenR[i]) || "0"}</td></tr>`,
    )
    .join("");
}
// ===== 精算の計算 =====
// 麻雀の結果は pt（スコア × レート）、場代・個別費用は円。pt と円は混ぜずに、別々に「誰が誰に」を出す
const rateOf = (st) => (st.rateMode === "3" ? 30 : st.rateMode === "5" ? 50 : num(st.custom));
const fpt = (v) => {
  const r = Math.round(v);
  return (r > 0 ? "+" : r < 0 ? "−" : "±") + Math.abs(r).toLocaleString("ja-JP") + "pt";
};
const fyen = (v) => {
  const r = Math.round(v);
  return (r > 0 ? "+" : r < 0 ? "−" : "±") + Math.abs(r).toLocaleString("ja-JP") + "円";
};
// 各人の差引を単位 u に丸める（最大剰余法で全員の合計を保つ）
function roundNet(net, u) {
  const fl = net.map((v) => Math.floor(v / u + 1e-9) * u);
  let rem = Math.round((net.reduce((a, b) => a + b, 0) - fl.reduce((a, b) => a + b, 0)) / u);
  const rn = fl.slice();
  net
    .map((v, i) => [i, v - fl[i]])
    .sort((a, b) => b[1] - a[1])
    .forEach(([i]) => {
      if (rem > 0) {
        rn[i] += u;
        rem--;
      }
    });
  return rn.map((v) => Math.round(v));
}
// 送り合いのリスト（最大の支払側と最大の受取側を順に組み合わせる）
function transfersOf(rn) {
  const cr = [],
    db = [];
  rn.forEach((v, i) => {
    if (v > 0) cr.push([i, v]);
    else if (v < 0) db.push([i, -v]);
  });
  cr.sort((a, b) => b[1] - a[1]);
  db.sort((a, b) => b[1] - a[1]);
  const T = [];
  let a = 0,
    b = 0;
  while (a < db.length && b < cr.length) {
    const m = Math.min(db[a][1], cr[b][1]);
    T.push([db[a][0], cr[b][0], m]);
    db[a][1] -= m;
    cr[b][1] -= m;
    if (!db[a][1]) a++;
    if (!cr[b][1]) b++;
  }
  return T;
}
// 卓の状態 st から精算を計算する（画面には触らない。実績画面からも使う）
function settle(st) {
  const ps = st.players,
    n = ps.length,
    r = rateOf(st),
    z = () => Array(n).fill(0);
  const mj = ps.map((p) => p.sign * num(p.score) * r); // 麻雀の結果（pt）
  const fee = num(st.fee);
  const ws = ps.map((p) => (st.weightOn ? Math.max(0, num(p.weight)) : 1)),
    wsum = ws.reduce((a, b) => a + b, 0);
  const fb = ws.map((w) => (wsum ? (fee * w) / wsum : 0)); // 場代の負担（円）
  const paid = ps.map((p) => num(p.paid)); // 場代の立替（円）
  const xb = z(), // 個別費用の自己負担（円）
    xp = z(), // 個別費用の立替（円）
    subs = z();
  let X = 0,
    noFee = false;
  if (st.exOn) {
    const pt = paid.reduce((a, b) => a + b, 0);
    ps.forEach((p, i) => {
      (p.items || []).forEach((it) => {
        const a = num(it.amount);
        if (!a) return;
        subs[i] += a;
        const pv = it.payer || "fee";
        if (pv === "self") return;
        if (pv === "fee") {
          if (pt > 0) {
            xb[i] += a;
            paid.forEach((v, j) => (xp[j] += (a * v) / pt));
          } else noFee = true;
          return;
        }
        const pi = ps.findIndex((q) => q.id === pv);
        if (pi >= 0) {
          xb[i] += a;
          xp[pi] += a;
        }
      });
      X += subs[i];
    });
  }
  const miss = ps.map((p, i) => (has(p.score) ? null : nm(p, i))).filter((x) => x); // 最終スコアが未入力の人
  const ptR = roundNet(mj, st.ptUnit || 1); // 麻雀の差引（pt。端数の単位で丸める）
  const yen = ps.map((p, i) => paid[i] - fb[i] + xp[i] - xb[i]);
  const yenR = roundNet(yen, st.unit || 1); // 場代・個別費用の差引（円。端数の単位で丸める）
  return {
    r, mj, fee, ws, wsum, fb, paid, xb, xp, subs, X, noFee, miss, ptR, yenR,
    yenT: transfersOf(yenR), // 円（場代など）だけ「誰が誰に」を出す。pt は各人の結果を出すだけ
  };
}
function calc() {
  const ps = S.players,
    R = settle(S),
    { r, mj, fee, fb, paid, xb, xp, miss } = R,
    warns = [];
  if (S.exOn) {
    ps.forEach((p, i) => {
      const e = document.getElementById("xt-" + p.id);
      if (e) e.textContent = R.subs[i] ? "小計 " + yen(R.subs[i]) : "";
    });
    const h = $("#xsum");
    if (h) h.textContent = yen(R.X);
    if (R.noFee) warns.push("「場代を立て替えた人と同じ」の明細がありますが、場代の立替額が未入力です");
  }
  ps.forEach((p, i) => {
    const e = document.getElementById("y-" + p.id);
    if (e) {
      if (!has(p.score)) {
        e.textContent = "未入力";
        e.className = "yen";
      } else {
        e.textContent = fpt(mj[i]);
        e.className = "yen " + (mj[i] > 0.5 ? "p" : mj[i] < -0.5 ? "m" : "");
      }
    }
    const b = document.getElementById("b-" + p.id);
    if (b) b.textContent = fee ? "負担 " + yen(fb[i]) : "";
  });
  const ss = ps.reduce((a, p) => a + p.sign * num(p.score), 0),
    sOk = Math.abs(ss) < 0.05;
  const sFill =
    ps.slice(0, -1).every((p) => has(p.score)) && (!sOk || miss.length)
      ? '<button class="btn sm" data-act="fill">最後の人で0に合わせる</button>'
      : "";
  $("#ssum").innerHTML = miss.length
    ? `<span>スコア合計 <b class="warn">未入力あり</b></span>${sFill}`
    : `<span>スコア合計 <b class="${sOk ? "ok" : "warn"}">${ss > 0 ? "+" : ""}${(Math.round(ss * 10) / 10).toLocaleString("ja-JP")}${sOk ? " ✓" : ""}</b></span>${sFill}`;
  if (miss.length && miss.length < ps.length)
    warns.push(`最終スコアが未入力の人がいます（${miss.join("・")}）。0の人も0と入力してください`);
  else if (!sOk) warns.push("スコア合計が0になっていません");
  const ps2 = paid.reduce((a, b) => a + b, 0),
    fOk = Math.abs(ps2 - fee) < 0.5;
  $("#fsum").innerHTML =
    fee || ps2
      ? `<span>立替合計 ${yen(ps2)} / 場代 ${yen(fee)}</span><b class="${fOk ? "ok" : "warn"}">${fOk ? "一致 ✓" : ps2 < fee ? "あと " + yen(fee - ps2) : yen(ps2 - fee) + " 多い"}</b>`
      : "";
  if (!fOk) warns.push("場代の立替額の合計が場代と一致していません");
  if (S.weightOn && !R.wsum && fee) warns.push("負担割合がすべて0です");
  // 精算結果：人ごとに「麻雀の pt」と「場代などの±円」を1つの表で（pt の多い順・順位つき）
  const order = ps.map((p, i) => i).sort((x, y) => R.ptR[y] - R.ptR[x] || x - y);
  const showYen = !!(fee || S.exOn || R.yenR.some((v) => v));
  const cls = (v) => (v > 0 ? "p" : v < 0 ? "m" : "");
  const rows = order
    .map((i) => {
      const v = R.ptR[i],
        rk = R.ptR.filter((w) => w > v).length + 1,
        ok = has(ps[i].score);
      return `<tr class="${!miss.length && rk === 1 ? "top" : ""}"><td class="rk">${miss.length ? "" : rk}</td><td class="who">${esc(nm(ps[i], i))}</td><td class="${ok ? cls(v) : ""}">${ok ? fpt(miss.length ? mj[i] : v) : "未入力"}</td>${showYen ? `<td class="${cls(R.yenR[i])}">${fyen(R.yenR[i])}</td>` : ""}</tr>`;
    })
    .join("");
  $("#transfers").innerHTML =
    miss.length === ps.length && !showYen
      ? '<div class="empty">最終スコアを入力すると、ここに各人の pt が出ます</div>'
      : `<table class="restab"><thead><tr><th></th><th>名前</th><th>麻雀</th>${showYen ? "<th>場代など</th>" : ""}</tr></thead><tbody>${rows}</tbody></table>` +
        (miss.length ? '<p class="note">全員の最終スコアを入力すると順位が出ます（0の人も0と入力）</p>' : "");
  $("#rwarn").innerHTML = warns.map((w) => `<p class="note warn">⚠ ${w}</p>`).join("");
  bdData = { ps, fb, xb, paid, xp, yenR: R.yenR };
  rBd();
  calc.text = [
    "【雀帳 精算】レート スコア1あたり " + r + "pt",
    ...order.map(
      (i) =>
        `${nm(ps[i], i)}：麻雀 ${has(ps[i].score) ? fpt(miss.length ? mj[i] : R.ptR[i]) : "未入力"}${showYen ? ` ／ 場代など ${fyen(R.yenR[i])}` : ""}`,
    ),
  ].join("\n");
  save();
}
