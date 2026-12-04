// スコア記録タブ：表・確定・順位の色・合計
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

// 行の状態：0も明示的に入力したものだけ「入力済み」。全員入力済み かつ 合計0 で「確定」
const openRows = new Set(); // この端末で編集中（確定を解除した／入力中）の行
const rowSt = (g) => {
  const ps = S.players,
    f = ps.filter((p) => gfilled(g, p.id)).length,
    sum = ps.reduce((a, p) => a + gval(g, p.id), 0);
  const othersFilled = ps.slice(0, -1).every((p) => gfilled(g, p.id));
  return { all: f === ps.length, none: f === 0, sum, othersFilled };
};
const isConf = (g) => {
  const st = rowSt(g);
  return st.all && Math.abs(st.sum) < 0.05 && !openRows.has(g.id);
};
// 確定した行が最後の行なら、次の半荘の行を追加（IDを決め打ちにして、複数の端末が同時に追加しても1行になるように）
function advance(g) {
  if (!isConf(g) || S.games[S.games.length - 1] !== g) return false;
  const id = g.id + "n";
  if (S.games.some((x) => x.id === id)) return false;
  S.games.push({ id, t: (g.t || 0) + 1, s: {} });
  return true;
}
// 確定した行はグレー表示・入力不可（押すと確認して解除）
function paintConf() {
  S.games.forEach((g) => {
    const tr = document.querySelector(`tr[data-g="${g.id}"]`);
    if (!tr) return;
    const c = isConf(g);
    tr.classList.toggle("conf", c);
    tr.querySelectorAll("input").forEach((el) => {
      if (c) el.setAttribute("readonly", "");
      else el.removeAttribute("readonly");
    });
  });
}
function unlockRow(g, then) {
  const n = S.games.indexOf(g) + 1;
  ask(`第${n}半荘は確定済みです。\n変更すると確定が解除されます。変更しますか？`, {
    title: "確定済みの半荘",
    ok: "変更する",
    onOk: () => {
      openRows.add(g.id);
      paintConf();
      if (then) then();
    },
  });
}
// 人数を減らすと消える入力の一覧
const lossOf = (p) => {
  const l = [];
  if (has(p.name)) l.push("名前");
  const gn = S.games.filter((g) => g.s[p.id]?.auto || has(g.s[p.id]?.v)).length;
  if (gn) l.push(`スコア記録 ${gn}半荘分`);
  if (has(p.score)) l.push("最終スコア");
  if (has(p.paid)) l.push("場代の立替");
  if ((p.items || []).some((it) => has(it.label) || has(it.amount))) l.push("個別費用");
  return l;
};
// 表に出す値：自動の欄は計算した値（未計算なら空欄）
const gshow = (g, id) => {
  const c = g.s[id] || { sign: 1, v: "" };
  if (!c.auto) return c;
  const v = gauto(g, id);
  return { auto: true, sign: v !== null && v < 0 ? -1 : 1, v: v === null ? "" : String(Math.abs(v)) };
};
// 符号ボタン：未参加の欄は灰色で無地
const gsgCls = (c) => "gsg " + (c.v === "-" ? "off" : c.sign > 0 ? "p" : "m");
const gsgTxt = (c) => (c.v === "-" ? "" : c.sign > 0 ? "＋" : "−");
// 自動の欄の表示を、ほかの人の入力に合わせて書き直す
function paintAuto() {
  S.games.forEach((g) =>
    S.players.forEach((p) => {
      const el = document.querySelector(`[data-k=gv][data-g="${g.id}"][data-id="${p.id}"]`);
      if (!el) return;
      const c = gshow(g, p.id);
      el.parentElement.classList.toggle("auto", !!c.auto);
      el.parentElement.classList.toggle("out", c.v === "-");
      const b = el.previousElementSibling;
      if (!c.auto) {
        // 未参加の欄の符号ボタン（ほかの人が「未参加」にした・やめたときも合わせる）
        b.className = gsgCls(c);
        b.textContent = gsgTxt(c);
        if (c.v === "-") {
          b.setAttribute("aria-disabled", "true");
          b.tabIndex = -1;
        } else {
          b.removeAttribute("aria-disabled");
          b.removeAttribute("tabindex");
        }
        return;
      }
      el.value = c.v;
      b.className = gsgCls(c);
      b.textContent = gsgTxt(c);
    }),
  );
}
function rGames() {
  if (!S.games.length && room && !ro) S.games.push({ id: "g1", t: 0, s: {} });
  $("#games").innerHTML = S.games.length
    ? `<div class="gtab"><table class="gtbl" style="--n:${S.players.length}"><thead><tr><th style="width:28px"></th>${S.players.map((p, i) => `<th>${esc(nm(p, i))}</th>`).join("")}</tr></thead><tbody>` +
      S.games
        .map(
          (g, gi) =>
            `<tr data-g="${g.id}"><td class="gno"><button class="gnb" data-act="gdel" data-g="${g.id}" aria-label="第${gi + 1}半荘を削除">${gi + 1}</button></td>` +
            S.players
              .map((p, i) => {
                const c = gshow(g, p.id);
                return `<td><div class="gc${c.auto ? " auto" : ""}${c.v === "-" ? " out" : ""}"><button class="${gsgCls(c)}" data-act="gsign" data-g="${g.id}" data-id="${p.id}" aria-label="符号を切り替え"${c.v === "-" ? ' aria-disabled="true" tabindex="-1"' : ""}>${gsgTxt(c)}</button><input class="num" data-k="gv" data-calc="score" data-g="${g.id}" data-id="${p.id}" value="${esc(c.v)}" inputmode="none" placeholder="" aria-label="第${gi + 1}半荘 ${esc(nm(p, i))}のスコア"></div></td>`;
              })
              .join("") +
            `</tr>`,
        )
        .join("") +
      `</tbody><tfoot><tr><td class="gno">計</td>${S.players.map((p) => `<td id="gt-${p.id}"></td>`).join("")}</tr></tfoot></table></div>` +
      glegend()
    : '<div class="empty">「＋ 半荘を追加」で1半荘ごとのスコアを記録できます</div>';
  calcG();
}
// 各半荘の順位を色で表示（全員入力済みの半荘のみ。同点は同順位）
// 順位の色（n＝その半荘の参加者の数）。4麻は 1位 黄・2位 薄い黄・3位 薄い赤・4位 赤、3麻は 1位 黄・2位 薄い灰色・3位 赤
const rkCls = (r, n) =>
  r === 0 ? "r1" : r === n - 1 ? "rl" : r === 1 ? (n === 3 ? "r2s" : "r2") : "r3";
// 凡例は参加者の数で出す（メンバーの人数とルールの人数の少ないほう。5人の回し打ちなら4麻、3人なら3麻）
function glegend() {
  const n = Math.min(S.players.length, S.rules ? S.rules.mode : 4);
  const l = [["r1", "1位"]];
  if (n >= 3) l.push([n === 3 ? "r2s" : "r2", "2位"]);
  for (let i = 3; i < n; i++) l.push(["r3", i + "位"]);
  l.push(["rl", n + "位"]);
  return `<div class="glg">順位：${l.map(([c, t]) => `<span class="${c}">${t}</span>`).join("")}<span style="background:var(--chip);color:var(--mute)">未入力あり</span></div>`;
}
function rankG() {
  S.games.forEach((g) => {
    // 未参加の人は順位に入れない（順位の色は参加した人の中で付ける）
    const full = S.players.every((p) => gfilled(g, p.id)),
      vs = S.players.map((p) => (gout(g, p.id) ? null : gval(g, p.id))),
      n = vs.filter((v) => v !== null).length;
    S.players.forEach((p, i) => {
      const el = document.querySelector(`[data-k=gv][data-g="${g.id}"][data-id="${p.id}"]`);
      if (!el) return;
      el.classList.remove("r1", "r2", "r2s", "r3", "rl");
      if (full && vs[i] !== null) {
        const r = vs.filter((v) => v !== null && v > vs[i] + 1e-9).length;
        el.classList.add(rkCls(r, n));
      }
    });
  });
}
function calcG() {
  // 最後の行が確定していたら次の行を足す（ほかの人の入力・自動の欄で確定した場合も。行のIDは決め打ちなので重ならない）
  const last = S.games[S.games.length - 1];
  if (room && !ro && last && advance(last)) return rGames();
  paintAuto();
  rankG();
  const ws = [];
  S.games.forEach((g, gi) => {
    const st = rowSt(g);
    if (st.none) return; // 全部空の行（次の半荘用）は対象外
    const fill = st.othersFilled
      ? ` <button class="btn sm" data-act="gfill" data-g="${g.id}">最後の人で0に合わせる</button>`
      : "";
    if (!st.all)
      ws.push(`<p class="note warn">⚠ 第${gi + 1}半荘に未入力があります（0の人も0と入力）${fill}</p>`);
    else if (Math.abs(st.sum) >= 0.05)
      ws.push(`<p class="note warn">⚠ 第${gi + 1}半荘の合計が${pt(st.sum)}です${fill}</p>`);
  });
  const done = S.games.filter((g) => rowSt(g).all); // 合計は全員入力済みの半荘だけ
  S.players.forEach((p) => {
    const t = done.reduce((a, g) => a + gval(g, p.id), 0),
      e = document.getElementById("gt-" + p.id);
    if (e) {
      e.textContent = pt(t);
      e.className = t > 0.05 ? "p" : t < -0.05 ? "m" : "";
    }
  });
  paintConf();
  $("#gwarn").innerHTML = ws.join("");
  if (padEl) rPad(); // 電卓が出ていれば、点数の逆算などを出し直す
  save();
}
