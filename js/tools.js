// ルール設定と便利ツール（点数→スコア／スコアの確認／点棒→点数）、スコアの長押し
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

// ===== ルール設定とスコア計算ツール =====
const RDEF = {
  4: { start: "25000", ret: "30000", uma: ["30", "10", "-10", "-30"] },
  3: { start: "35000", ret: "40000", uma: ["20", "0", "-20"] },
};
const UMAP = {
  4: [
    ["なし", [0, 0, 0, 0]],
    ["5-10", [10, 5, -5, -10]],
    ["10-20", [20, 10, -10, -20]],
    ["10-30", [30, 10, -10, -30]],
    ["20-30", [30, 20, -20, -30]],
  ],
  3: [
    ["なし", [0, 0, 0]],
    ["0-10", [10, 0, -10]],
    ["0-20", [20, 0, -20]],
    ["0-30", [30, 0, -30]],
  ],
};
const RND = {
  56: "五捨六入",
  45: "四捨五入",
  floor: "切り捨て",
  ceil: "切り上げ",
  none: "しない（100点単位）",
};
const fmtN = (v) => Number(v).toLocaleString("ja-JP");
const okaPt = (r) => (r.oka ? ((num(r.ret) - num(r.start)) * r.mode) / 1000 : 0);
const umaTxt = (u) => u.map((x) => (num(x) > 0 ? "+" : "") + num(x)).join(" / ");
const ruleTxt = (r) =>
  `${r.mode}麻・${fmtN(r.start)}点持ち ${fmtN(r.ret)}点返し・ウマ ${umaTxt(r.uma)}・オカ${r.oka ? "あり" : "なし"}・端数${RND[r.round]}・飛び賞${r.tobi ? " " + num(r.tobiPt) + "pt" : "なし"}`;
const draft = (r) =>
  r
    ? JSON.parse(JSON.stringify(r))
    : ((m) => ({
        mode: m,
        start: RDEF[m].start,
        ret: RDEF[m].ret,
        uma: [...RDEF[m].uma],
        oka: true,
        round: "56",
        tobi: false,
        tobiPt: "10",
      }))(S.players.length === 3 ? 3 : 4);
let tmCtx = "setup",
  rd = null,
  tv = null;
function rRuleCard() {
  $("#rulesum").innerHTML = S.rules
    ? `<span>${esc(ruleTxt(S.rules))}</span><button class="btn sm" data-tm="rview">ルールを見る</button>`
    : '<span class="hint" style="margin:0">未設定です（スコア計算ツールを使うには設定が必要です）</span><button class="btn sm pri" data-tm="rset">設定する</button>';
  applyRO();
}
const tmShow = (h) => {
  $("#tmb").innerHTML = h;
  $("#tm").hidden = false;
};
const tmClose = () => {
  $("#tm").hidden = true;
};
// ルールを見る（参照）
function rRuleView() {
  const r = S.rules;
  tmShow(`<h2>ルール<button class="btn sm" data-tm="close">閉じる</button></h2>
  <table class="rtab"><tbody>
  <tr><td>人数</td><td>${r.mode}麻</td></tr><tr><td>持ち点</td><td>${fmtN(r.start)}点</td></tr><tr><td>返し</td><td>${fmtN(r.ret)}点</td></tr>
  <tr><td>ウマ</td><td>${esc(umaTxt(r.uma))}</td></tr><tr><td>オカ</td><td>${r.oka ? `あり（トップに ${pt((okaPt(r) * 10) / 10)}）` : "なし"}</td></tr>
  <tr><td>端数</td><td>${RND[r.round]}</td></tr><tr><td>飛び賞</td><td>${r.tobi ? `あり（1人につき ${num(r.tobiPt)}pt）` : "なし"}</td></tr></tbody></table>
  <div class="tbtns">${tmCtx === "tool" ? '<button class="btn" data-tm="back">ツールに戻る</button>' : ""}<button class="btn pri" data-tm="redit"${ro ? " disabled" : ""}>変更</button></div>`);
}
// ルールの設定・変更
function rRuleEdit() {
  const r = rd,
    n = r.mode,
    tool = tmCtx === "tool" && !S.rules;
  tmShow(
    (tool
      ? `<h2>${toolTitle()}<button class="btn sm" data-tm="close">閉じる</button></h2>${toolBar()}<p class="note warn" style="margin:0 0 4px">${tv.mode === "calc" ? "スコアの計算" : "スコアの確認"}には、先にルールの設定が必要です${tv.mode === "calc" ? "" : "（点棒→点数はそのまま使えます）"}</p>`
      : "") +
      `<h2>ルール設定</h2>
  <div class="fld"><span class="lb">人数</span><div class="chips"><button class="btn sm${n === 4 ? " on" : ""}" data-tm="rmode" data-v="4">4麻</button><button class="btn sm${n === 3 ? " on" : ""}" data-tm="rmode" data-v="3">3麻</button></div></div>
  <div class="fld row2"><label>持ち点<input class="num" data-rf="start" inputmode="numeric" value="${esc(r.start)}"></label><label>返し<input class="num" data-rf="ret" inputmode="numeric" value="${esc(r.ret)}"></label></div>
  <div class="fld"><span class="lb">ウマ（順位ごとの pt）</span><div class="chips">${UMAP[n].map(([t, u]) => `<button class="btn sm${u.join() === r.uma.map(num).join() ? " on" : ""}" data-tm="ruma" data-v="${u.join()}">${t}</button>`).join("")}</div>
    <div class="umai" style="--n:${n}">${r.uma.map((u, i) => `<label>${i + 1}位<input class="num" data-rf="uma" data-i="${i}" value="${esc(u)}"></label>`).join("")}</div></div>
  <label class="tog"><input type="checkbox" data-rf="oka"${r.oka ? " checked" : ""}>オカあり（トップに <b id="okapt">${pt((okaPt(r) * 10) / 10)}</b>）</label>
  <div class="fld"><span class="lb">端数（素点の100点の位）</span><select data-rf="round">${Object.entries(
    RND,
  )
    .map(([k, t]) => `<option value="${k}"${r.round === k ? " selected" : ""}>${t}</option>`)
    .join("")}</select></div>
  <div class="fld"><span class="lb">飛び賞</span><div class="chips"><button class="btn sm${!r.tobi ? " on" : ""}" data-tm="rtobi" data-v="0">なし</button><button class="btn sm${r.tobi ? " on" : ""}" data-tm="rtobi" data-v="1">あり</button>
    ${r.tobi ? `<span>1人につき</span><input class="num" data-rf="tobiPt" inputmode="decimal" value="${esc(r.tobiPt)}" style="width:70px"><span>pt</span>` : ""}</div>
    ${r.tobi ? '<p class="hint">飛ばした人が、飛ばされた人から受け取ります</p>' : ""}</div>
  <p class="note warn" id="rerr"></p>
  <div class="tbtns"><button class="btn" data-tm="rcancel">キャンセル</button><button class="btn pri" data-tm="rsave">${tool ? "保存して次へ" : "保存"}</button></div>`,
  );
}
function saveRule() {
  const r = rd,
    e = $("#rerr"),
    bad = (t) => {
      e.textContent = "⚠ " + t;
    };
  for (const k of ["start", "ret"]) if (!(num(r[k]) > 0)) return bad("持ち点と返しを入力してください");
  if (r.uma.some((u) => !has(u) || !isFinite(parseFloat(u)))) return bad("ウマを入力してください");
  if (Math.abs(r.uma.reduce((a, u) => a + num(u), 0)) > 0.01)
    return bad("ウマの合計が0になるようにしてください");
  if (r.tobi && !(num(r.tobiPt) > 0)) return bad("飛び賞の pt を入力してください");
  S.rules = {
    mode: r.mode,
    start: String(num(r.start)),
    ret: String(num(r.ret)),
    uma: r.uma.map((u) => String(num(u))),
    oka: !!r.oka,
    round: r.round,
    tobi: !!r.tobi,
    tobiPt: String(num(r.tobiPt) || 10),
  };
  save();
  rRuleCard();
  if (tmCtx === "tool") {
    rd = null;
    rTool();
  } else rRuleView();
}
// 素点の端数処理（100点の位）。マイナスは絶対値で同じように処理
function roundPts(x, mode) {
  if (mode === "none") return x;
  const sg = x < 0 ? -1 : 1,
    a = Math.abs(x),
    th = Math.floor(a / 1000) * 1000,
    rem = a - th;
  const up = mode === "56" ? rem >= 600 : mode === "45" ? rem >= 500 : mode === "ceil" ? rem > 0 : false;
  return sg * (th + (up ? 1000 : 0));
}
// ===== 便利ツール（点数→スコア／スコアの確認／点棒→点数） =====
const TMODES = [
  ["rev", "スコアの確認"],
  ["stick", "点棒→点数"],
];
const STICKS = [10000, 5000, 1000, 500, 100];
// 電卓の「点数⇔スコア」から開いたときは、点数→スコアとスコア→点数を切り替えられる
const PADMODES = [
  ["calc", "点数→スコア"],
  ["rev", "スコア→点数"],
];
const toolTitle = () =>
  tv.fromPad ? "点数⇔スコア" : tv.mode === "calc" ? "点数からスコアを計算" : "その他の便利機能";
const toolBar = () =>
  tv.fromPad
    ? `<div class="chips tbar">${PADMODES.map(([k, t]) => `<button class="btn sm${tv.mode === k ? " on" : ""}" data-tm="mode" data-v="${k}">${t}</button>`).join("")}</div>`
    : tv.mode === "calc"
    ? ""
    : `<div class="chips tbar">${TMODES.map(([k, t]) => `<button class="btn sm${tv.mode === k ? " on" : ""}" data-tm="mode" data-v="${k}">${t}</button>`).join("")}</div>`;
function defTarget() {
  const ps = S.players,
    g = S.games.find((g) => !isConf(g) && ps.some((p) => !gfilled(g, p.id))) || S.games[S.games.length - 1];
  return g ? g.id : "";
}
const defPlayer = (gid) => {
  const g = S.games.find((x) => x.id === gid);
  const p = g && S.players.find((p) => !gfilled(g, p.id));
  return (p || S.players[0]).id;
};
const tvInit = () => {
  const gid = defTarget();
  return {
    mode: "calc",
    gid,
    pid: defPlayer(gid),
    rank: 0,
    raw: "",
    sign: 1,
    tobi: "none",
    tobiN: 1,
    msg: "",
    rgid: gid,
    rpid: S.players[0].id,
    rscore: "",
    rsign: 1,
    rrank: 0,
    rtobi: "none",
    rtobiN: 1,
    rraw: "",
    st: {},
  };
};
const cellOf = (gid, pid) => {
  const g = S.games.find((x) => x.id === gid);
  return g ? gnum(g, pid) : null;
};
const nmId = (id) => {
  const i = S.players.findIndex((p) => p.id === id);
  return i < 0 ? "" : nm(S.players[i], i);
};
const tobiAdj = (r, kind, n) =>
  r.tobi ? (kind === "did" ? num(r.tobiPt) * n : kind === "got" ? -num(r.tobiPt) : 0) : 0;
const tobiHtml = (r, kind, n, pre) =>
  r.tobi
    ? `<div class="fld"><span class="lb">飛び</span><div class="chips">${[
        ["none", "なし"],
        ["got", "飛ばされた"],
        ["did", "飛ばした"],
      ]
        .map(
          ([k, t]) =>
            `<button class="btn sm${kind === k ? " on" : ""}" data-tm="${pre}tobi" data-v="${k}">${t}</button>`,
        )
        .join("")}
  ${kind === "did" ? `<span class="count" style="margin-left:0"><button class="btn sm" data-tm="${pre}tn" data-d="-1">−</button><b>${n}人</b><button class="btn sm" data-tm="${pre}tn" data-d="1">＋</button></span>` : ""}</div></div>`
    : "";
const rankHtml = (n, cur, act) =>
  `<div class="fld"><span class="lb">順位</span><div class="chips">${Array.from({ length: n }, (_, i) => `<button class="btn sm${cur === i + 1 ? " on" : ""}" data-tm="${act}" data-v="${i + 1}">${i + 1}位</button>`).join("")}</div></div>`;
const gidOpts = (sel, withNew) =>
  S.games
    .map(
      (g, i) =>
        `<option value="${g.id}"${g.id === sel ? " selected" : ""}>第${i + 1}半荘${isConf(g) ? "（確定済み）" : ""}</option>`,
    )
    .join("") +
  (S.games.length || !withNew ? "" : `<option value="new" selected>第1半荘（新しく追加）</option>`);
const pidOpts = (sel) =>
  S.players
    .map((p, i) => `<option value="${p.id}"${p.id === sel ? " selected" : ""}>${esc(nm(p, i))}</option>`)
    .join("");
// 1位を選んだときの注記
function topNote(gid, pid) {
  const r = S.rules,
    g = S.games.find((x) => x.id === gid);
  let t = `ℹ 1位には${r.oka ? `オカ（${pt(okaPt(r))}）` : ""}${r.oka ? "が入ります。" : ""}1人ずつ計算するので、端数処理の都合で全員の合計がぴったり0にならないことがあります。ずれたときは、1位のスコアを「ほかの人の合計の逆」にするのが一般的です。`;
  if (g) {
    const others = S.players.filter((p) => p.id !== pid);
    if (others.every((p) => gfilled(g, p.id))) {
      const sm = others.reduce((a, p) => a + gval(g, p.id), 0);
      t += `\nこの半荘のほかの人の合計は ${pt(sm)} なので、その場合の1位は ${pt(-sm)} です。`;
    }
  }
  return `<p class="note tnote">${esc(t)}</p>`;
}
function rTool() {
  if (!tv) tv = tvInit();
  if (tv.mode !== "stick" && !S.rules) {
    rd = rd || draft(null);
    return rRuleEdit();
  }
  if (tv.mode === "calc") return rCalc();
  if (tv.mode === "rev") return rRev();
  return rStick();
}
// --- 点数→スコア
function rCalc() {
  const r = S.rules,
    n = r.mode;
  if (!S.games.some((g) => g.id === tv.gid)) {
    tv.gid = defTarget();
    tv.pid = defPlayer(tv.gid);
  }
  if (!S.players.some((p) => p.id === tv.pid)) tv.pid = defPlayer(tv.gid);
  if (tv.rank > n) tv.rank = 0;
  tmShow(`<h2>${toolTitle()}<button class="btn sm" data-tm="close">閉じる</button></h2>${toolBar()}
  <p class="hint" style="margin:0">${esc(ruleTxt(r))}</p>${S.players.length !== n ? `<p class="note warn">⚠ メンバーは${S.players.length}人ですが、ルールは${n}麻です</p>` : ""}
  <div class="fld row2"><label>半荘<select data-cf="gid">${gidOpts(tv.gid, false)}</select></label><label>プレイヤー<select data-cf="pid">${pidOpts(tv.pid)}</select></label></div>
  ${rankHtml(n, tv.rank, "crank")}${tv.rank === 1 ? topNote(tv.gid, tv.pid) : ""}
  <div class="fld"><span class="lb">点数（終了時の持ち点）</span><div class="cpt"><button class="sign ${tv.sign > 0 ? "p" : "m"}" data-tm="csign" aria-label="符号を切り替え">${tv.sign > 0 ? "＋" : "−"}</button><input class="num" data-cf="raw" inputmode="numeric" placeholder="例 32400" value="${esc(tv.raw)}"><span>点</span></div></div>
  ${tobiHtml(r, tv.tobi, tv.tobiN, "c")}
  <div class="resb" id="cres"></div>
  <p class="note" id="cmsg2">${esc(tv.msg || "")}</p>
  <div class="tbtns"><button class="btn" data-tm="rview">ルールを確認・変更</button><button class="btn pri" data-tm="capply" id="capply">表に入れる</button></div>`);
  updCalc();
}
function calcScore() {
  const r = S.rules,
    v = tv;
  if (!v.rank || !has(v.raw)) return null;
  const raw = v.sign * num(v.raw),
    rd2 = roundPts(raw, r.round);
  const lines = [
    [`素点 ${fmtN(raw)}点${rd2 !== raw ? ` → ${fmtN(rd2)}点（${RND[r.round]}）` : ""}`, ""],
    [`返し ${fmtN(r.ret)}点との差`, (rd2 - num(r.ret)) / 1000],
    [`ウマ（${v.rank}位）`, num(r.uma[v.rank - 1])],
  ];
  if (v.rank === 1 && r.oka) lines.push(["オカ（トップ）", okaPt(r)]);
  if (r.tobi && v.tobi === "did") lines.push([`飛び賞（${v.tobiN}人飛ばした）`, num(r.tobiPt) * v.tobiN]);
  if (r.tobi && v.tobi === "got") lines.push(["飛び賞（飛ばされた）", -num(r.tobiPt)]);
  const tot = Math.round(lines.reduce((a, l) => a + (typeof l[1] === "number" ? l[1] : 0), 0) * 10) / 10;
  return { lines, tot };
}
function updCalc() {
  const c = calcScore(),
    el = $("#cres");
  if (!el) return;
  $("#capply").disabled = !c || ro;
  el.innerHTML = c
    ? c.lines
        .map(
          ([t, v]) =>
            `<div class="ln"><span>${esc(t)}</span><span>${typeof v === "number" ? pt(v) : ""}</span></div>`,
        )
        .join("") + `<div class="tot"><span>スコア</span><b>${pt(c.tot)}</b></div>`
    : '<div class="ln"><span>順位と点数を入力すると、スコアを計算します</span></div>';
}
function applyCalc() {
  const c = calcScore();
  if (!c || ro) return;
  const g = S.games.find((x) => x.id === tv.gid);
  if (!g) return;
  const doIt = () => {
    const cell = gcell(g, tv.pid);
    delete cell.auto;
    cell.sign = c.tot < 0 ? -1 : 1;
    cell.v = String(Math.abs(c.tot));
    openRows.delete(g.id);
    advance(g);
    rGames();
    if (tv.fromPad) return tmClose(); // 電卓の「点数から計算」から開いたときは、入れたら閉じる
    const n = S.games.indexOf(g) + 1,
      who = nmId(tv.pid);
    Object.assign(tv, {
      pid: defPlayer(tv.gid),
      rank: 0,
      raw: "",
      sign: 1,
      tobi: "none",
      tobiN: 1,
      msg: `第${n}半荘の ${who} に ${pt(c.tot)} を入れました`,
    });
    if (isConf(g)) {
      const ng = S.games[S.games.indexOf(g) + 1];
      if (ng) {
        tv.gid = ng.id;
        tv.pid = defPlayer(ng.id);
      }
    }
    rCalc();
  };
  // すでに値があり、計算結果と違うときは、今のスコアと比べて確認
  const over = () => {
    const cur = cellOf(g.id, tv.pid);
    if (cur === null || Math.abs(cur - c.tot) < 0.05) return doIt();
    ask(
      `第${S.games.indexOf(g) + 1}半荘の ${nmId(tv.pid)} には、すでに違うスコアが入っています。\n\n今のスコア　　　${pt(cur)}\n計算したスコア　${pt(c.tot)}（差 ${pt(c.tot - cur)}）\n\n計算したスコアで上書きしますか？`,
      { title: "スコアが違います", ok: "上書きする", danger: true, onOk: doIt },
    );
  };
  if (isConf(g) && !(cellOf(g.id, tv.pid) !== null && Math.abs(cellOf(g.id, tv.pid) - c.tot) < 0.05))
    unlockRow(g, over);
  else over();
}
// --- スコアの確認（スコアから点数を逆算）
function rRev() {
  const r = S.rules,
    n = r.mode;
  if (tv.rrank > n) tv.rrank = 0;
  if (!S.players.some((p) => p.id === tv.rpid)) tv.rpid = S.players[0].id;
  if (tv.rgid !== "none" && !S.games.some((g) => g.id === tv.rgid))
    tv.rgid = S.games.length ? S.games[0].id : "none";
  tmShow(`<h2>${toolTitle()}<button class="btn sm" data-tm="close">閉じる</button></h2>${toolBar()}
  <p class="hint" style="margin:0">入力したスコアから点数を逆算して、スコアが合っているかを確かめます。<br>${esc(ruleTxt(r))}</p>
  ${S.games.length ? `<div class="fld row2"><label>表から読み込む<select data-rf2="rgid"><option value="none"${tv.rgid === "none" ? " selected" : ""}>読み込まない</option>${gidOpts(tv.rgid, false)}</select></label><label>プレイヤー<select data-rf2="rpid">${pidOpts(tv.rpid)}</select></label></div>` : ""}
  <div class="fld"><span class="lb">スコア</span><div class="cpt"><button class="sign ${tv.rsign > 0 ? "p" : "m"}" data-tm="rsign" aria-label="符号を切り替え">${tv.rsign > 0 ? "＋" : "−"}</button><input class="num" data-rf2="rscore" inputmode="decimal" placeholder="例 22.5" value="${esc(tv.rscore)}"><span>pt</span></div></div>
  ${rankHtml(n, tv.rrank, "rrank")}${tobiHtml(r, tv.rtobi, tv.rtobiN, "v")}
  <div class="fld"><span class="lb">自分の点数（任意・入れると照らし合わせます）</span><div class="cpt"><span></span><input class="num" data-rf2="rraw" inputmode="numeric" placeholder="例 32400" value="${esc(tv.rraw)}"><span>点</span></div></div>
  <div class="resb" id="rres"></div>`);
  updRev();
}
function revCalc() {
  const r = S.rules,
    v = tv;
  if (!v.rrank || !has(v.rscore)) return null;
  const sc = v.rsign * num(v.rscore);
  const uma = num(r.uma[v.rrank - 1]),
    oka = v.rrank === 1 && r.oka ? okaPt(r) : 0,
    tb = tobiAdj(r, v.rtobi, v.rtobiN);
  const R = Math.round((sc - uma - oka - tb) * 1000) + num(r.ret),
    unit = r.round === "none" ? 100 : 1000;
  const lines = [
    [`スコア ${pt(sc)} から`, ""],
    [`ウマ（${v.rrank}位）を引く`, -uma],
  ];
  if (oka) lines.push(["オカを引く", -oka]);
  if (tb) lines.push(["飛び賞を引く", -tb]);
  lines.push([`返し ${fmtN(r.ret)}点を足す`, ""]);
  if (Math.abs(R % unit) > 0.5) return { lines, bad: true, R };
  const m = r.round;
  let lo, hi;
  if (m === "none") {
    lo = hi = R;
  } else if (m === "56") {
    [lo, hi] = R > 0 ? [R - 400, R + 500] : R < 0 ? [R - 500, R + 400] : [-500, 500];
  } else if (m === "45") {
    [lo, hi] = R > 0 ? [R - 500, R + 400] : R < 0 ? [R - 400, R + 500] : [-400, 400];
  } else if (m === "floor") {
    [lo, hi] = R > 0 ? [R, R + 900] : R < 0 ? [R - 900, R] : [-900, 900];
  } else {
    [lo, hi] = R > 0 ? [R - 900, R] : R < 0 ? [R, R + 900] : [0, 0];
  }
  return { lines, R, lo, hi };
}
function updRev() {
  const el = $("#rres");
  if (!el) return;
  const c = revCalc(),
    r = S.rules;
  if (!c) {
    el.innerHTML = '<div class="ln"><span>スコアと順位を入力すると、点数を逆算します</span></div>';
    return;
  }
  let h = c.lines
    .map(
      ([t, v]) =>
        `<div class="ln"><span>${esc(t)}</span><span>${typeof v === "number" ? pt(v) : ""}</span></div>`,
    )
    .join("");
  if (c.bad) {
    el.innerHTML =
      h +
      `<div class="tot"><span>⚠ このルールでは出ないスコアです</span></div><p class="note warn" style="margin:4px 0 0">端数処理（${RND[r.round]}）のあとの点数は${r.round === "none" ? "100" : "1,000"}点単位になるはずですが、逆算すると ${fmtN(c.R)}点 になります。スコア・順位・飛びを確かめてください。</p>`;
    return;
  }
  h += `<div class="tot"><span>点数は</span><b style="font-size:20px">${c.lo === c.hi ? fmtN(c.lo) + "点" : `${fmtN(c.lo)}〜${fmtN(c.hi)}点`}</b></div>`;
  if (has(tv.rraw)) {
    const raw = num(tv.rraw),
      ok = raw >= c.lo && raw <= c.hi;
    if (ok) h += `<p class="note ok" style="margin:6px 0 0">✓ 自分の点数 ${fmtN(raw)}点 と合っています</p>`;
    else {
      const keep = tv;
      tv = {
        ...tv,
        mode: "calc",
        rank: tv.rrank,
        raw: String(Math.abs(raw)),
        sign: raw < 0 ? -1 : 1,
        tobi: tv.rtobi,
        tobiN: tv.rtobiN,
      };
      const fw = calcScore();
      tv = keep;
      h += `<p class="note warn" style="margin:6px 0 0">⚠ 自分の点数 ${fmtN(raw)}点 とは合いません。${fw ? `${fmtN(raw)}点なら、スコアは ${pt(fw.tot)} です。` : ""}</p>`;
    }
  }
  el.innerHTML = h;
}
// --- 点棒→点数
function rStick() {
  const st = tv.st;
  const tot = STICKS.reduce((a, v) => a + v * num(st[v]), 0);
  tmShow(`<h2>${toolTitle()}<button class="btn sm" data-tm="close">閉じる</button></h2>${toolBar()}
  <p class="hint" style="margin:0">雀卓の点数表示と点棒が合わないときに、点棒の本数から点数を数えます。</p>
  ${STICKS.map((v) => `<div class="stk"><span>${fmtN(v)}点棒</span><span class="count" style="margin-left:0"><button class="btn sm" data-tm="sk" data-v="${v}" data-d="-1">−</button><input class="num" data-sk="${v}" inputmode="numeric" placeholder="0" value="${esc(st[v] ?? "")}"><button class="btn sm" data-tm="sk" data-v="${v}" data-d="1">＋</button></span><span class="sks" id="sks-${v}">${num(st[v]) ? fmtN(v * num(st[v])) : ""}</span></div>`).join("")}
  <div class="resb"><div class="tot"><span>合計</span><b id="sktot">${fmtN(tot)}点</b></div></div>
  <div class="tbtns"><button class="btn" data-tm="skclear">クリア</button><button class="btn pri" data-tm="skuse">この点数でスコアを計算</button></div>`);
}
function updStick() {
  const st = tv.st;
  STICKS.forEach((v) => {
    const e = $("#sks-" + v);
    if (e) e.textContent = num(st[v]) ? fmtN(v * num(st[v])) : "";
  });
  $("#sktot").textContent = fmtN(STICKS.reduce((a, v) => a + v * num(st[v]), 0)) + "点";
}
// スコアの長押し（0.5秒）で、その欄のスコアの確認を開く
let lpT = 0,
  lpDone = false,
  lpXY = null;
document.addEventListener("pointerdown", (e) => {
  const el = e.target;
  if (!(el.dataset && el.dataset.k === "gv") || !room) return;
  lpDone = false;
  lpXY = [e.clientX, e.clientY];
  clearTimeout(lpT);
  lpT = setTimeout(() => {
    lpDone = true;
    el.blur();
    tmCtx = "tool";
    rd = null;
    tv = tvInit();
    Object.assign(tv, { mode: "rev", rgid: el.dataset.g, rpid: el.dataset.id });
    loadRev();
    rTool();
  }, 500);
});
document.addEventListener("pointermove", (e) => {
  if (lpXY && Math.hypot(e.clientX - lpXY[0], e.clientY - lpXY[1]) > 10) clearTimeout(lpT);
});
["pointerup", "pointercancel"].forEach((t) =>
  document.addEventListener(t, () => {
    clearTimeout(lpT);
    lpXY = null;
  }),
);
document.addEventListener(
  "click",
  (e) => {
    if (lpDone && e.target.dataset && e.target.dataset.k === "gv") {
      lpDone = false;
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true,
);
document.addEventListener("contextmenu", (e) => {
  if (e.target.dataset && e.target.dataset.k === "gv") e.preventDefault();
});
// 操作
$("#tm").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tm]");
  if (!b) return;
  const a = b.dataset.tm;
  if (a === "close") return tmClose();
  if (a === "mode") {
    tv.mode = b.dataset.v;
    tv.msg = "";
    if (tv.fromPad && tv.mode === "rev") loadRev(); // 表の今のスコアを読み直す
    return rTool();
  }
  if (a === "back") {
    tmCtx = "tool";
    return rTool();
  }
  if (a === "redit")
    return ask(
      "ルールを変更すると、これから計算するスコアに反映されます。\n（入力済みのスコアは変わりません）\n変更しますか？",
      {
        title: "ルールの変更",
        ok: "変更する",
        onOk: () => {
          rd = draft(S.rules);
          rRuleEdit();
        },
      },
    );
  if (a === "rcancel") {
    if (S.rules && tmCtx === "setup") return rRuleView();
    if (S.rules && tmCtx === "tool") return rTool();
    return tmClose();
  }
  if (a === "rsave") return saveRule();
  if (a === "rmode") {
    const m = +b.dataset.v;
    if (m !== rd.mode) {
      rd.mode = m;
      rd.start = RDEF[m].start;
      rd.ret = RDEF[m].ret;
      rd.uma = [...RDEF[m].uma];
    }
    return rRuleEdit();
  }
  if (a === "ruma") {
    rd.uma = b.dataset.v.split(",");
    return rRuleEdit();
  }
  if (a === "rtobi") {
    rd.tobi = b.dataset.v === "1";
    return rRuleEdit();
  }
  if (a === "rview") {
    return rRuleView();
  }
  if (a === "crank") {
    tv.rank = +b.dataset.v;
    return rCalc();
  }
  if (a === "csign") {
    tv.sign *= -1;
    b.className = "sign " + (tv.sign > 0 ? "p" : "m");
    b.textContent = tv.sign > 0 ? "＋" : "−";
    return updCalc();
  }
  if (a === "ctobi") {
    tv.tobi = b.dataset.v;
    return rCalc();
  }
  if (a === "ctn") {
    tv.tobiN = Math.min(S.rules.mode - 1, Math.max(1, tv.tobiN + +b.dataset.d));
    return rCalc();
  }
  if (a === "capply") return applyCalc();
  if (a === "rrank") {
    tv.rrank = +b.dataset.v;
    return rRev();
  }
  if (a === "rsign") {
    tv.rsign *= -1;
    b.className = "sign " + (tv.rsign > 0 ? "p" : "m");
    b.textContent = tv.rsign > 0 ? "＋" : "−";
    return updRev();
  }
  if (a === "vtobi") {
    tv.rtobi = b.dataset.v;
    return rRev();
  }
  if (a === "vtn") {
    tv.rtobiN = Math.min(S.rules.mode - 1, Math.max(1, tv.rtobiN + +b.dataset.d));
    return rRev();
  }
  if (a === "sk") {
    const v = b.dataset.v;
    tv.st[v] = String(Math.max(0, num(tv.st[v]) + +b.dataset.d));
    const el = document.querySelector(`[data-sk="${v}"]`);
    if (el) el.value = tv.st[v];
    return updStick();
  }
  if (a === "skclear") {
    tv.st = {};
    return rStick();
  }
  if (a === "skuse") {
    const tot = STICKS.reduce((s2, v) => s2 + v * num(tv.st[v]), 0);
    Object.assign(tv, { mode: "calc", raw: String(tot), sign: 1, msg: "" });
    return rTool();
  }
});
// 表から読み込む：選んだ半荘・プレイヤーのスコアをスコア欄に入れる
const loadRev = () => {
  const v = tv.rgid === "none" ? null : cellOf(tv.rgid, tv.rpid);
  if (v !== null) {
    tv.rsign = v < 0 ? -1 : 1;
    tv.rscore = String(Math.abs(v));
  }
};
$("#tm").addEventListener("input", (e) => {
  const el = e.target,
    f = el.dataset.rf,
    c = el.dataset.cf,
    f2 = el.dataset.rf2,
    sk = el.dataset.sk;
  if (f) {
    if (f === "uma") rd.uma[+el.dataset.i] = el.value;
    else if (f === "oka") rd.oka = el.checked;
    else rd[f] = el.value;
    const o = $("#okapt");
    if (o) o.textContent = pt((okaPt(rd) * 10) / 10);
    if (f === "uma")
      document
        .querySelectorAll("[data-tm=ruma]")
        .forEach((x) => x.classList.toggle("on", x.dataset.v === rd.uma.map(num).join()));
    return;
  }
  const neg = (k, sk2) => {
    if (/^[-−ー]/.test(el.value)) {
      tv[sk2] = -1;
      el.value = el.value.replace(/^[-−ー]/, "");
      const s2 = el.previousElementSibling;
      s2.className = "sign m";
      s2.textContent = "−";
    }
    tv[k] = el.value.replace(/[^\d.]/g, "");
  };
  if (c === "raw") {
    neg("raw", "sign");
    return updCalc();
  }
  if (f2 === "rscore") {
    neg("rscore", "rsign");
    return updRev();
  }
  if (f2 === "rraw") {
    tv.rraw = el.value.replace(/[^\d.-]/g, "");
    return updRev();
  }
  if (sk) {
    tv.st[sk] = el.value.replace(/\D/g, "");
    return updStick();
  }
});
$("#tm").addEventListener("change", (e) => {
  const el = e.target,
    f = el.dataset.rf,
    c = el.dataset.cf,
    f2 = el.dataset.rf2;
  if (f === "round") {
    rd.round = el.value;
    return;
  }
  if (f === "oka") {
    rd.oka = el.checked;
    const o = $("#okapt");
    if (o) o.textContent = pt((okaPt(rd) * 10) / 10);
    return;
  }
  if (c === "gid") {
    tv.gid = el.value;
    tv.pid = defPlayer(el.value);
    tv.msg = "";
    return rCalc();
  }
  if (c === "pid") {
    tv.pid = el.value;
    tv.msg = "";
    return rCalc();
  }
  if (f2 === "rgid" || f2 === "rpid") {
    tv[f2] = el.value;
    loadRev();
    return rRev();
  }
});
// 電卓の「点数⇔スコア」：その半荘・その人を選んだ状態でツールを開く。
// 欄にスコアが入っていればスコア→点数（順位を選ぶと点数を逆算）、空なら点数→スコア
function openCalcFor(gid, pid) {
  tmCtx = "tool";
  tv = tvInit();
  Object.assign(tv, { gid, pid, rgid: gid, rpid: pid, fromPad: true });
  loadRev();
  tv.mode = cellOf(gid, pid) === null ? "calc" : "rev";
  rd = null;
  rTool();
}
// 入り口：ルールのカード（初期設定・参照）と、計算ツールのボタン
document.addEventListener("click", (e) => {
  const b = e.target.closest("#m-games [data-tm]");
  if (!b || !room) return;
  const a = b.dataset.tm;
  if (a === "rset") {
    tmCtx = "setup";
    rd = draft(null);
    return rRuleEdit();
  }
  if (a === "rview") {
    tmCtx = "setup";
    return rRuleView();
  }
  if (a === "tool") {
    tmCtx = "tool";
    tv = null;
    rd = null;
    return rTool();
  }
  if (a === "tool2") {
    tmCtx = "tool";
    tv = tvInit();
    tv.mode = "rev";
    rd = null;
    return rTool();
  }
});
