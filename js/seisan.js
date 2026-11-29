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
  $("#ratehint").textContent =
    `1,000点あたり ${r.toLocaleString("ja-JP")}円 ／ スコア ＋10 なら ${syen(10 * r)}`;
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
                `<div class="xi"><input data-k="ilabel" data-id="${p.id}" data-i="${it.id}" value="${esc(it.label)}" placeholder="内容（例: ドリンク）" aria-label="内容"><input class="num" data-k="iamt" data-id="${p.id}" data-i="${it.id}" value="${esc(it.amount)}" inputmode="numeric" placeholder="金額" aria-label="金額"><select data-k="ipayer" data-id="${p.id}" data-i="${it.id}" aria-label="立て替えた人">${payerOpts(it.payer || "fee")}</select><button class="btn sm" data-act="deli" data-id="${p.id}" data-i="${it.id}" aria-label="明細を削除">×</button></div>`,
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
}
function calc() {
  const ps = S.players,
    n = ps.length,
    r = rate(),
    z = () => Array(n).fill(0);
  const mj = ps.map((p) => p.sign * num(p.score) * r);
  const fee = num(S.fee);
  const ws = ps.map((p) => (S.weightOn ? Math.max(0, num(p.weight)) : 1)),
    wsum = ws.reduce((a, b) => a + b, 0);
  const fb = ws.map((w) => (wsum ? (fee * w) / wsum : 0));
  const paid = ps.map((p) => num(p.paid));
  const xb = z(),
    xp = z(),
    warns = [];
  if (S.exOn) {
    const pt = paid.reduce((a, b) => a + b, 0);
    let X = 0,
      noFee = false;
    ps.forEach((p, i) => {
      let sub = 0;
      (p.items || []).forEach((it) => {
        const a = num(it.amount);
        if (!a) return;
        sub += a;
        const pv = it.payer || "fee";
        if (pv === "self") return;
        if (pv === "fee") {
          if (pt > 0) {
            xb[i] += a;
            paid.forEach((v, j) => (xp[j] += (a * v) / pt));
          } else noFee = true;
          return;
        }
        const pi = idx(pv);
        if (pi >= 0) {
          xb[i] += a;
          xp[pi] += a;
        }
      });
      X += sub;
      const e = document.getElementById("xt-" + p.id);
      if (e) e.textContent = sub ? "小計 " + yen(sub) : "";
    });
    const h = $("#xsum");
    if (h) h.textContent = yen(X);
    if (noFee) warns.push("「場代を立て替えた人と同じ」の明細がありますが、場代の立替額が未入力です");
  }
  const miss = ps.map((p, i) => (has(p.score) ? null : nm(p, i))).filter((x) => x); // 最終スコアが未入力の人（0も「0」と入力）
  ps.forEach((p, i) => {
    const e = document.getElementById("y-" + p.id);
    if (e) {
      if (!has(p.score)) {
        e.textContent = "未入力";
        e.className = "yen";
      } else {
        e.textContent = syen(mj[i]);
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
  if (S.weightOn && !wsum && fee) warns.push("負担割合がすべて0です");
  const net = ps.map((p, i) => mj[i] + paid[i] - fb[i] + xp[i] - xb[i]);
  // 送金（最少回数に近い貪欲法）
  // 各人の差引を端数単位に丸める（最大剰余法で合計を保つ）→ 整数で送金を組む
  const u = S.unit,
    fl = net.map((v) => Math.floor(v / u + 1e-9) * u);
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
  const cr = [],
    db = [];
  rn.forEach((v, i) => {
    v = Math.round(v);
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
  if (miss.length) T.length = 0; // 未入力があるうちは精算しない
  $("#transfers").innerHTML = miss.length
    ? '<div class="empty">全員の最終スコアを入力すると、ここに「誰が誰にいくら」が出ます（0の人も0と入力）</div>'
    : T.length
      ? T.map(
          ([f, t, m]) =>
            `<div class="tr"><span class="who">${esc(nm(ps[f], f))}</span><span class="ar">→</span><span class="who">${esc(nm(ps[t], t))}</span><span class="amt">${yen(m)}</span></div>`,
        ).join("")
      : '<div class="empty">スコアや場代を入れると、ここに「誰が誰にいくら」が出ます</div>';
  $("#rwarn").innerHTML = warns.map((w) => `<p class="note warn">⚠ ${w}</p>`).join("");
  const f = (v) =>
    Math.abs(v) < 0.5 ? "" : (v > 0 ? "+" : "−") + Math.round(Math.abs(v)).toLocaleString("ja-JP");
  $("#tbody").innerHTML = ps
    .map(
      (p, i) =>
        `<tr><td>${esc(nm(p, i))}</td><td>${has(p.score) ? f(mj[i]) : "未入力"}</td><td>${f(-fb[i])}</td><td>${f(-xb[i])}</td><td>${f(paid[i] + xp[i])}</td><td class="t">${miss.length ? "—" : f(rn[i]) || "0"}</td></tr>`,
    )
    .join("");
  calc.text = miss.length
    ? "【麻雀精算】最終スコアが未入力の人がいます（" + miss.join("・") + "）"
    : [
        "【麻雀精算】レート " + r + "円/千点",
        ...ps.map((p, i) => `${nm(p, i)}：麻雀 ${syen(mj[i])} ／ 差引 ${syen(rn[i])}`),
        "― 支払い ―",
        ...(T.length ? T.map(([f, t, m]) => `${nm(ps[f], f)} → ${nm(ps[t], t)}：${yen(m)}`) : ["なし"]),
      ].join("\n");
  save();
}
