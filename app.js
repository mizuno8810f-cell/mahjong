import { supabase } from "./supabaseClient.js";

// ---------- 小物 ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n).toLocaleString("ja-JP");
const fmtPt = (tenths) => {
  const v = tenths / 10;
  const s = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return v > 0 ? "+" + s : s;
};
const fmtYen = (y) => (y > 0 ? "+" : "") + fmt(y) + "円";
const signCls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const view = $("#view");

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2600);
}

function setConn(ok, err) {
  const c = $("#conn");
  c.className = "conn " + (ok ? "conn--ok" : "conn--error");
  c.title = ok ? "Supabase 接続中" : "接続エラー: " + (err?.message ?? "");
}

function setHeader(title, back) {
  $("#title").textContent = title;
  $("#back").hidden = !back;
}

function setTab(tab) {
  $$(".tab").forEach((a) => a.classList.toggle("is-active", a.dataset.tab === tab));
}

$("#back").addEventListener("click", () => (location.hash = "#/"));

// ---------- 下から出る小画面 ----------
const sheet = $("#sheet");
function openSheet(title, html) {
  $("#sheet-title").textContent = title;
  $("#sheet-body").innerHTML = html;
  sheet.hidden = false;
  document.body.classList.add("no-scroll");
  return $("#sheet-body");
}
function closeSheet() {
  sheet.hidden = true;
  document.body.classList.remove("no-scroll");
}
sheet.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) closeSheet();
});

// ---------- ルール ----------
const DEFAULTS = {
  4: { start: 25000, ret: 30000, uma: [20, 10, -10, -20] },
  3: { start: 35000, ret: 40000, uma: [20, 0, -20] },
};
const UMA_PRESETS = {
  4: [
    { label: "なし", v: [0, 0, 0, 0] },
    { label: "5-10", v: [10, 5, -5, -10] },
    { label: "10-20", v: [20, 10, -10, -20] },
    { label: "10-30", v: [30, 10, -10, -30] },
    { label: "20-30", v: [30, 20, -20, -30] },
  ],
  3: [
    { label: "なし", v: [0, 0, 0] },
    { label: "10", v: [10, 0, -10] },
    { label: "15", v: [15, 0, -15] },
    { label: "20", v: [20, 0, -20] },
  ],
};
const ROUNDING = {
  round56: "五捨六入",
  round45: "四捨五入",
  floor: "切り捨て",
  none: "しない",
};
const RATE_PRESETS = [
  { label: "なし", v: 0 },
  { label: "点1", v: 10 },
  { label: "点2", v: 20 },
  { label: "点3", v: 30 },
  { label: "点5", v: 50 },
  { label: "ピン", v: 100 },
];

// 素点を1000点単位に丸める（マイナスは絶対値で同じ処理）
function roundScore(score, mode) {
  if (mode === "none") return score;
  const sign = score < 0 ? -1 : 1;
  const a = Math.abs(score);
  const k = Math.floor(a / 1000);
  const r = a % 1000;
  const up = mode === "round56" ? r >= 600 : mode === "round45" ? r >= 500 : false;
  return sign * (k + (up ? 1 : 0)) * 1000;
}

// 1半荘の pt を計算（0.1pt 単位の整数で返す）
// 同点は起家側（入力順で上）を上位とする。トップは他家の合計の逆符号（オカ込み）。
function gamePoints(scores, s) {
  const n = scores.length;
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
  const rank = Array(n);
  order.forEach((p, r) => (rank[p] = r));
  const pts = Array(n).fill(0);
  let sum = 0;
  order.forEach((p, r) => {
    if (r === 0) return;
    const t = (roundScore(scores[p], s.rounding) - s.return_points) / 100 + (s.uma[r] ?? 0) * 10;
    pts[p] = t;
    sum += t;
  });
  pts[order[0]] = -sum;
  return { pts, rank };
}

function computeSession(s, games) {
  const n = s.player_count;
  const total = Array(n).fill(0);
  const chips = Array(n).fill(0);
  const rows = games.map((g) => {
    const r = gamePoints(g.scores, s);
    r.pts.forEach((t, i) => (total[i] += t));
    (g.chips || []).forEach((c, i) => (chips[i] += Number(c) || 0));
    return { ...g, ...r };
  });
  const yen = total.map((t, i) => Math.round((t * s.rate) / 10) + chips[i] * s.chip_rate);
  return { rows, total, chips, yen };
}

// 支払いの組み合わせ（回数が少なくなるよう大きい順に相殺）
function settle(bal) {
  const cred = [];
  const debt = [];
  bal.forEach((b, i) => {
    if (b > 0) cred.push({ i, a: b });
    else if (b < 0) debt.push({ i, a: -b });
  });
  cred.sort((a, b) => b.a - a.a);
  debt.sort((a, b) => b.a - a.a);
  const out = [];
  let ci = 0;
  let di = 0;
  while (ci < cred.length && di < debt.length) {
    const x = Math.min(cred[ci].a, debt[di].a);
    if (x > 0) out.push({ from: debt[di].i, to: cred[ci].i, amount: x });
    cred[ci].a -= x;
    debt[di].a -= x;
    if (cred[ci].a === 0) ci++;
    if (debt[di].a === 0) di++;
  }
  return out;
}

function ruleText(s) {
  const uma = s.uma.every((u) => u === 0) ? "ウマなし" : "ウマ " + s.uma.map((u) => (u > 0 ? "+" + u : u)).join(" / ");
  const parts = [
    `${s.player_count}人`,
    `${fmt(s.start_points)}持ち ${fmt(s.return_points)}返し`,
    uma,
    `端数${ROUNDING[s.rounding] ?? ""}`,
    s.rate ? `1pt=${fmt(s.rate)}円` : "レートなし",
  ];
  if (s.chip_rate) parts.push(`チップ${fmt(s.chip_rate)}円`);
  if (s.fee) parts.push(`場代${fmt(s.fee)}円`);
  return parts.join(" · ");
}

// ---------- DB ----------
function friendlyError(error) {
  const msg = error?.message ?? String(error);
  if (/relation .* does not exist|Could not find the table/i.test(msg)) {
    return "テーブルがまだありません。Supabase の SQL Editor で schema.sql を実行してください。";
  }
  return "エラー: " + msg;
}

async function fetchSessions() {
  const { data, error } = await supabase
    .from("mahjong_sessions")
    .select("*, mahjong_games(count)")
    .order("played_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function fetchSession(id) {
  const [s, g] = await Promise.all([
    supabase.from("mahjong_sessions").select("*").eq("id", id).maybeSingle(),
    supabase.from("mahjong_games").select("*").eq("session_id", id).order("created_at"),
  ]);
  if (s.error) throw s.error;
  if (g.error) throw g.error;
  return { session: s.data, games: g.data };
}

let lastSessions = [];

// ---------- 画面: 対局一覧 ----------
async function renderHome() {
  setHeader("麻雀スコア", false);
  setTab("games");
  view.innerHTML = `
    <div class="pad">
      <button id="new-session" class="btn-primary block" type="button">＋ 新しい対局</button>
      <div id="list" class="list"><p class="muted center">読み込み中…</p></div>
    </div>`;
  $("#new-session").addEventListener("click", () => openSessionForm(null, false));

  try {
    lastSessions = await fetchSessions();
    setConn(true);
  } catch (e) {
    setConn(false, e);
    $("#list").innerHTML = `<p class="error">${esc(friendlyError(e))}</p>`;
    return;
  }

  if (!lastSessions.length) {
    $("#list").innerHTML = `<p class="muted center">まだ対局がありません。<br>「新しい対局」から始めましょう。</p>`;
    return;
  }
  $("#list").innerHTML = lastSessions
    .map((s) => {
      const count = s.mahjong_games?.[0]?.count ?? 0;
      const d = s.played_on.replaceAll("-", "/");
      return `
        <a class="card s-item" href="#/s/${s.id}">
          <div class="s-top"><span class="s-date">${d}</span><span class="s-count">${count}半荘</span></div>
          <div class="s-title">${esc(s.title || s.players.join("・"))}</div>
          ${s.title ? `<div class="s-meta">${esc(s.players.join("・"))}</div>` : ""}
        </a>`;
    })
    .join("");
}

// ---------- 画面: 対局詳細 ----------
async function renderSession(id) {
  setHeader("対局", true);
  setTab("games");
  view.innerHTML = `<div class="pad"><p class="muted center">読み込み中…</p></div>`;

  let session, games;
  try {
    ({ session, games } = await fetchSession(id));
    setConn(true);
  } catch (e) {
    setConn(false, e);
    view.innerHTML = `<div class="pad"><p class="error">${esc(friendlyError(e))}</p></div>`;
    return;
  }
  if (!session) {
    location.hash = "#/";
    return;
  }

  const s = session;
  const n = s.player_count;
  const { rows, total, chips, yen } = computeSession(s, games);
  setHeader(s.title || s.played_on.replaceAll("-", "/"), true);

  const head = `<div class="st-c st-no"></div>` + s.players.map((p) => `<div class="st-c st-name">${esc(p)}</div>`).join("");

  const body = rows.length
    ? rows
        .map(
          (g, gi) =>
            `<button class="st-row" type="button" data-game="${g.id}">
              <div class="st-c st-no">${gi + 1}</div>
              ${g.scores
                .map(
                  (sc, i) => `
                <div class="st-c ${g.rank[i] === 0 ? "is-top" : ""}">
                  <span class="pt ${signCls(g.pts[i])}">${fmtPt(g.pts[i])}</span>
                  <span class="sc">${fmt(sc)}</span>
                </div>`
                )
                .join("")}
            </button>`
        )
        .join("")
    : `<p class="muted center st-empty">まだ記録がありません</p>`;

  const totals =
    `<div class="st-c st-no">計</div>` +
    total.map((t) => `<div class="st-c"><span class="pt big ${signCls(t)}">${fmtPt(t)}</span></div>`).join("");
  const chipRow = s.chip_rate
    ? `<div class="st-c st-no">枚</div>` + chips.map((c) => `<div class="st-c small ${signCls(c)}">${c > 0 ? "+" : ""}${c}</div>`).join("")
    : "";
  const yenRow =
    s.rate || s.chip_rate
      ? `<div class="st-c st-no">円</div>` + yen.map((y) => `<div class="st-c small ${signCls(y)}">${fmtYen(y)}</div>`).join("")
      : "";

  const pays = settle(yen);
  const feeShare = s.fee ? Math.ceil(s.fee / n) : 0;
  const settleHtml =
    s.rate || s.chip_rate
      ? `
      <section class="card">
        <h3>精算</h3>
        ${
          pays.length
            ? `<ul class="pay-list">${pays
                .map(
                  (p) =>
                    `<li><span class="pay-from">${esc(s.players[p.from])}</span><span class="arrow">→</span><span class="pay-to">${esc(
                      s.players[p.to]
                    )}</span><span class="pay-amt">${fmt(p.amount)}円</span></li>`
                )
                .join("")}</ul>`
            : `<p class="muted">支払いはありません</p>`
        }
        ${
          s.fee
            ? `<p class="fee">場代 ${fmt(s.fee)}円 → 1人 ${fmt(feeShare)}円<br>
               <span class="muted">場代込みの収支: ${s.players
                 .map((p, i) => `${esc(p)} ${fmtYen(yen[i] - feeShare)}`)
                 .join(" / ")}</span></p>`
            : ""
        }
      </section>`
      : "";

  view.innerHTML = `
    <div class="pad">
      <section class="card table-card">
        <div class="score-table" style="--n:${n}">
          <div class="st-head">${head}</div>
          ${body}
          <div class="st-foot">${totals}${chipRow}${yenRow}</div>
        </div>
      </section>
      <button id="add-game" class="btn-primary block" type="button">＋ 半荘を記録</button>
      ${settleHtml}
      <section class="card">
        <h3>ルール</h3>
        <p class="rule-text">${esc(ruleText(s))}</p>
        <p class="muted small">同点は起家側（左の人）を上位として計算します。</p>
        <div class="row-actions">
          <button id="edit-session" class="btn-sub" type="button">ルール・メンバーを編集</button>
          <button id="del-session" class="btn-danger-sub" type="button">この対局を削除</button>
        </div>
      </section>
    </div>`;

  $("#add-game").addEventListener("click", () => openGameForm(s, null));
  $$("[data-game]").forEach((b) =>
    b.addEventListener("click", () => openGameForm(s, games.find((g) => g.id === b.dataset.game)))
  );
  $("#edit-session").addEventListener("click", () => openSessionForm(s, games.length > 0));
  $("#del-session").addEventListener("click", async () => {
    if (!confirm("この対局と半荘の記録をすべて削除します。よろしいですか？")) return;
    const { error } = await supabase.from("mahjong_sessions").delete().eq("id", s.id);
    if (error) return toast(friendlyError(error));
    toast("削除しました");
    location.hash = "#/";
  });
}

// ---------- フォーム: 対局の作成・編集 ----------
function openSessionForm(s, hasGames) {
  const prevPlayers = s?.players ?? lastSessions[0]?.players ?? [];
  let n = s?.player_count ?? 4;
  const names = [0, 1, 2, 3].map((i) => prevPlayers[i] ?? "");
  const uma = s ? [...s.uma] : [...DEFAULTS[n].uma];
  while (uma.length < 4) uma.push(0);

  const body = openSheet(
    s ? "対局を編集" : "新しい対局",
    `
    <form id="sform" class="form">
      <div class="field-row">
        <label class="field"><span>日付</span><input name="played_on" type="date" value="${s?.played_on ?? today()}" required></label>
        <label class="field grow"><span>メモ（任意）</span><input name="title" type="text" value="${esc(s?.title ?? "")}" placeholder="店名など"></label>
      </div>

      <div class="field">
        <span>人数</span>
        <div class="seg" id="count-seg">
          <button type="button" data-n="4">4人</button>
          <button type="button" data-n="3">3人</button>
        </div>
        ${hasGames ? `<small class="muted">記録があるため人数は変更できません</small>` : ""}
      </div>

      <div class="field">
        <span>メンバー（起家から順に）</span>
        <div class="names">
          ${names
            .map(
              (nm, i) =>
                `<input name="p${i}" type="text" value="${esc(nm)}" placeholder="${["東", "南", "西", "北"][i]}家" data-seat="${i}">`
            )
            .join("")}
        </div>
      </div>

      <div class="field-row">
        <label class="field"><span>持ち点</span><input name="start_points" type="number" step="100" value="${s?.start_points ?? DEFAULTS[n].start}" required></label>
        <label class="field"><span>返し</span><input name="return_points" type="number" step="100" value="${s?.return_points ?? DEFAULTS[n].ret}" required></label>
      </div>

      <div class="field">
        <span>ウマ（着順ごとの pt）</span>
        <div class="chips" id="uma-presets"></div>
        <div class="uma-inputs">
          ${uma.map((u, i) => `<label data-seat="${i}"><small>${i + 1}着</small><input name="u${i}" type="number" step="1" value="${u}"></label>`).join("")}
        </div>
      </div>

      <label class="field"><span>端数処理（素点の100点の位）</span>
        <select name="rounding">
          ${Object.entries(ROUNDING)
            .map(([v, l]) => `<option value="${v}" ${(s?.rounding ?? "round56") === v ? "selected" : ""}>${l}</option>`)
            .join("")}
        </select>
      </label>

      <div class="field">
        <span>レート（1pt = 1000点 あたりの円）</span>
        <div class="chips" id="rate-presets">
          ${RATE_PRESETS.map((r) => `<button type="button" data-rate="${r.v}">${r.label}</button>`).join("")}
        </div>
        <input name="rate" type="number" step="1" min="0" value="${s?.rate ?? 0}">
      </div>

      <div class="field-row">
        <label class="field"><span>チップ 1枚の円</span><input name="chip_rate" type="number" step="1" min="0" value="${s?.chip_rate ?? 0}"></label>
        <label class="field"><span>場代 合計(円)</span><input name="fee" type="number" step="1" min="0" value="${s?.fee ?? 0}"></label>
      </div>

      <div class="form-actions">
        <button type="submit" class="btn-primary block">${s ? "保存" : "作成"}</button>
      </div>
    </form>`
  );

  const form = $("#sform", body);

  function applyCount() {
    $$("#count-seg button", body).forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.n) === n);
      b.disabled = hasGames;
    });
    $$("[data-seat='3']", body).forEach((el) => (el.hidden = n === 3));
    $("#uma-presets", body).innerHTML = UMA_PRESETS[n]
      .map((p, i) => `<button type="button" data-uma="${i}">${p.label}</button>`)
      .join("");
    markUma();
  }
  function readUma() {
    return [0, 1, 2, 3].slice(0, n).map((i) => Number(form[`u${i}`].value) || 0);
  }
  function markUma() {
    const cur = readUma().join(",");
    $$("#uma-presets button", body).forEach((b) =>
      b.classList.toggle("is-active", UMA_PRESETS[n][b.dataset.uma].v.join(",") === cur)
    );
  }
  function markRate() {
    $$("#rate-presets button", body).forEach((b) =>
      b.classList.toggle("is-active", Number(b.dataset.rate) === Number(form.rate.value))
    );
  }

  $("#count-seg", body).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-n]");
    if (!b || hasGames) return;
    n = Number(b.dataset.n);
    form.start_points.value = DEFAULTS[n].start;
    form.return_points.value = DEFAULTS[n].ret;
    DEFAULTS[n].uma.forEach((u, i) => (form[`u${i}`].value = u));
    applyCount();
  });
  $("#uma-presets", body).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-uma]");
    if (!b) return;
    UMA_PRESETS[n][b.dataset.uma].v.forEach((u, i) => (form[`u${i}`].value = u));
    markUma();
  });
  $(".uma-inputs", body).addEventListener("input", markUma);
  $("#rate-presets", body).addEventListener("click", (e) => {
    const b = e.target.closest("button[data-rate]");
    if (!b) return;
    form.rate.value = b.dataset.rate;
    markRate();
  });
  form.rate.addEventListener("input", markRate);
  applyCount();
  markRate();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const players = [0, 1, 2, 3].slice(0, n).map((i) => form[`p${i}`].value.trim() || ["東家", "南家", "西家", "北家"][i]);
    if (new Set(players).size !== players.length) return toast("メンバー名が重複しています");
    const umaV = readUma();
    if (umaV.reduce((a, b) => a + b, 0) !== 0) return toast("ウマの合計が 0 になるようにしてください");

    const row = {
      played_on: form.played_on.value || today(),
      title: form.title.value.trim() || null,
      player_count: n,
      players,
      start_points: Number(form.start_points.value),
      return_points: Number(form.return_points.value),
      uma: umaV,
      rounding: form.rounding.value,
      rate: Number(form.rate.value) || 0,
      chip_rate: Number(form.chip_rate.value) || 0,
      fee: Number(form.fee.value) || 0,
    };

    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    const res = s
      ? await supabase.from("mahjong_sessions").update(row).eq("id", s.id).select().single()
      : await supabase.from("mahjong_sessions").insert(row).select().single();
    btn.disabled = false;
    if (res.error) return toast(friendlyError(res.error));
    closeSheet();
    if (s) route();
    else location.hash = `#/s/${res.data.id}`;
  });
}

// ---------- フォーム: 半荘の記録 ----------
function openGameForm(s, game) {
  const n = s.player_count;
  const target = s.start_points * n;

  const body = openSheet(
    game ? "半荘を編集" : "半荘を記録",
    `
    <form id="gform" class="form">
      <p class="muted small">素点を<b>百点単位</b>で入力（例: 325 → 32,500点）。1人だけ空欄なら自動で計算します。</p>
      ${s.players
        .map(
          (p, i) => `
        <div class="score-row">
          <span class="pname">${esc(p)}</span>
          <button type="button" class="btn-sign" data-sign="${i}" aria-label="プラスマイナス切替">±</button>
          <span class="score-input">
            <input name="s${i}" type="number" inputmode="numeric" step="1" value="${game ? game.scores[i] / 100 : ""}">
            <span class="suffix">00</span>
          </span>
        </div>`
        )
        .join("")}
      <p id="gsum" class="gsum"></p>

      ${
        s.chip_rate
          ? `<div class="field">
              <span>チップ（枚・増減）</span>
              <div class="uma-inputs">
                ${s.players
                  .map(
                    (p, i) =>
                      `<label><small>${esc(p)}</small><input name="c${i}" type="number" step="1" value="${game?.chips?.[i] ?? ""}" placeholder="0"></label>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="form-actions">
        ${game ? `<button type="button" id="gdel" class="btn-danger-sub">削除</button>` : ""}
        <button type="submit" class="btn-primary grow">保存</button>
      </div>
    </form>`
  );

  const form = $("#gform", body);
  const inputs = [...Array(n)].map((_, i) => form[`s${i}`]);

  function read() {
    return inputs.map((el) => (el.value.trim() === "" ? null : Math.round(Number(el.value) * 100)));
  }

  function update() {
    const vals = read();
    const empty = vals.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    const sum = vals.reduce((a, v) => a + (v ?? 0), 0);
    inputs.forEach((el) => (el.placeholder = ""));
    const g = $("#gsum", body);
    if (empty.length === 1) {
      inputs[empty[0]].placeholder = String((target - sum) / 100);
      g.innerHTML = `残り <b>${fmt(target - sum)}</b> 点を ${esc(s.players[empty[0]])} に自動入力`;
      g.className = "gsum";
    } else if (empty.length === 0) {
      const diff = sum - target;
      g.innerHTML = diff === 0 ? `合計 ${fmt(sum)} 点 ✓` : `合計 ${fmt(sum)} 点（${diff > 0 ? "+" : ""}${fmt(diff)} 点ずれ）`;
      g.className = "gsum " + (diff === 0 ? "ok" : "ng");
    } else {
      g.textContent = `合計 ${fmt(target)} 点になるように入力`;
      g.className = "gsum";
    }
  }

  form.addEventListener("input", update);
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sign]");
    if (!b) return;
    const el = inputs[Number(b.dataset.sign)];
    if (el.value.trim() === "") return toast("数字を入れてから ± を押してください");
    el.value = String(-Number(el.value));
    el.focus();
    update();
  });
  update();

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const vals = read();
    if (vals.some((v) => v !== null && Number.isNaN(v))) return toast("数字を入力してください");
    const empty = vals.filter((v) => v === null).length;
    if (empty > 1) return toast("空欄は1人までにしてください");
    if (empty === 1) {
      const sum = vals.reduce((a, v) => a + (v ?? 0), 0);
      vals[vals.indexOf(null)] = target - sum;
    }
    const sum = vals.reduce((a, v) => a + v, 0);
    if (sum !== target) return toast(`合計が ${fmt(sum - target)} 点ずれています`);

    let chips = null;
    if (s.chip_rate) {
      chips = s.players.map((_, i) => Math.round(Number(form[`c${i}`].value) || 0));
      if (chips.reduce((a, b) => a + b, 0) !== 0) return toast("チップの合計が 0 になるようにしてください");
      if (chips.every((c) => c === 0)) chips = null;
    }

    const row = { session_id: s.id, scores: vals, chips };
    const res = game
      ? await supabase.from("mahjong_games").update(row).eq("id", game.id)
      : await supabase.from("mahjong_games").insert(row);
    if (res.error) return toast(friendlyError(res.error));
    closeSheet();
    route();
  });

  $("#gdel", body)?.addEventListener("click", async () => {
    if (!confirm("この半荘を削除しますか？")) return;
    const { error } = await supabase.from("mahjong_games").delete().eq("id", game.id);
    if (error) return toast(friendlyError(error));
    closeSheet();
    route();
  });

  if (!game) setTimeout(() => inputs[0].focus(), 50);
}

// ---------- 画面: 点数計算 ----------
const calc = {
  oya: false,
  tsumo: false,
  han: 3,
  fu: 30,
  honba: 0,
  kyotaku: 0,
  helperOpen: false,
  h: { agari: "menzen_ron", wait: 0, head: 0, chiitoi: false, m: [0, 0, 0, 0, 0, 0, 0, 0] },
};
const HAN_OPTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 26];
const FU_OPTS = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110];
const MELDS = [
  { label: "明刻 2〜8", fu: 2 },
  { label: "明刻 么九", fu: 4 },
  { label: "暗刻 2〜8", fu: 4 },
  { label: "暗刻 么九", fu: 8 },
  { label: "明槓 2〜8", fu: 8 },
  { label: "明槓 么九", fu: 16 },
  { label: "暗槓 2〜8", fu: 16 },
  { label: "暗槓 么九", fu: 32 },
];

const ceil100 = (x) => Math.ceil(x / 100) * 100;

function handScore(han, fu, oya, tsumo) {
  let base;
  let name = "";
  if (han >= 26) [base, name] = [16000, "ダブル役満"];
  else if (han >= 13) [base, name] = [8000, "役満"];
  else if (han >= 11) [base, name] = [6000, "三倍満"];
  else if (han >= 8) [base, name] = [4000, "倍満"];
  else if (han >= 6) [base, name] = [3000, "跳満"];
  else {
    base = fu * 2 ** (han + 2);
    if (han >= 5 || base >= 2000) [base, name] = [2000, "満貫"];
  }
  if (!tsumo) return { name, ron: ceil100(base * (oya ? 6 : 4)) };
  if (oya) return { name, all: ceil100(base * 2) };
  return { name, ko: ceil100(base), oyaPay: ceil100(base * 2) };
}

function invalidCombo(han, fu, tsumo) {
  if (han >= 5) return false;
  if (fu === 20 && !tsumo) return true; // 20符ロンはない
  if (han === 1 && (fu === 20 || fu === 25)) return true;
  return false;
}

function scoreLabel(r) {
  if (r.ron != null) return `${fmt(r.ron)}`;
  if (r.all != null) return `${fmt(r.all)}オール`;
  return `${fmt(r.ko)}-${fmt(r.oyaPay)}`;
}

function helperFu() {
  const h = calc.h;
  if (h.chiitoi) return 25;
  const melds = h.m.reduce((a, c, i) => a + c * MELDS[i].fu, 0);
  const extras = melds + Number(h.wait) + Number(h.head);
  let fu = 20 + extras;
  if (h.agari === "menzen_ron") fu += 10;
  if (h.agari === "menzen_tsumo") {
    if (extras === 0) return 20; // 平和ツモ
    fu += 2;
  }
  if (h.agari === "open_tsumo") fu += 2;
  fu = Math.ceil(fu / 10) * 10;
  if (h.agari.startsWith("open") && fu < 30) fu = 30; // 鳴き平和形
  return fu;
}

function renderCalc() {
  setHeader("点数計算", false);
  setTab("calc");
  const { oya, tsumo, han, fu, honba, kyotaku } = calc;
  const r = handScore(han, fu, oya, tsumo);
  const bad = invalidCombo(han, fu, tsumo);
  const needFu = han < 5;

  let detail;
  let get;
  if (r.ron != null) {
    const pay = r.ron + 300 * honba;
    get = pay + kyotaku * 1000;
    detail = `放銃者が <b>${fmt(pay)}</b> 点を支払い`;
  } else if (r.all != null) {
    const each = r.all + 100 * honba;
    get = each * 3 + kyotaku * 1000;
    detail = `子が各 <b>${fmt(each)}</b> 点を支払い`;
  } else {
    const ko = r.ko + 100 * honba;
    const op = r.oyaPay + 100 * honba;
    get = ko * 2 + op + kyotaku * 1000;
    detail = `子が各 <b>${fmt(ko)}</b> 点、親が <b>${fmt(op)}</b> 点を支払い`;
  }

  const table = [1, 2, 3, 4]
    .map((h) => `<div class="qt-h">${h}翻</div>`)
    .join("");
  const tableRows = FU_OPTS.map(
    (f) =>
      `<div class="qt-f">${f}符</div>` +
      [1, 2, 3, 4]
        .map((h) => {
          if (invalidCombo(h, f, tsumo)) return `<div class="qt-c na">–</div>`;
          const x = handScore(h, f, oya, tsumo);
          const sel = h === han && f === fu ? "is-sel" : "";
          const mg = x.name ? "mg" : "";
          return `<button type="button" class="qt-c ${sel} ${mg}" data-qh="${h}" data-qf="${f}">${scoreLabel(x)}</button>`;
        })
        .join("")
  ).join("");

  const hh = calc.h;
  view.innerHTML = `
    <div class="pad">
      <section class="card result-card ${bad ? "is-bad" : ""}">
        <div class="res-cond">${oya ? "親" : "子"} · ${tsumo ? "ツモ" : "ロン"} · ${han >= 26 ? "W役満" : han >= 13 ? "役満" : han + "翻"}${needFu ? " " + fu + "符" : ""}${honba ? ` · ${honba}本場` : ""}</div>
        <div class="res-main">${scoreLabel(r)}<small>点</small></div>
        ${r.name ? `<div class="res-name">${r.name}</div>` : ""}
        <div class="res-detail">${detail}</div>
        <div class="res-get">和了者の収入 合計 <b>${fmt(get)}</b> 点${kyotaku ? `（供託 ${kyotaku}本込み）` : ""}</div>
        ${bad ? `<div class="res-warn">この翻・符の組み合わせは通常ありません</div>` : ""}
      </section>

      <section class="card">
        <div class="seg-row">
          <div class="seg" data-key="oya">
            <button type="button" data-v="0" class="${!oya ? "is-active" : ""}">子</button>
            <button type="button" data-v="1" class="${oya ? "is-active" : ""}">親</button>
          </div>
          <div class="seg" data-key="tsumo">
            <button type="button" data-v="0" class="${!tsumo ? "is-active" : ""}">ロン</button>
            <button type="button" data-v="1" class="${tsumo ? "is-active" : ""}">ツモ</button>
          </div>
        </div>

        <div class="field"><span>翻</span>
          <div class="chips wrap" data-key="han">
            ${HAN_OPTS.map(
              (h) => `<button type="button" data-v="${h}" class="${h === han ? "is-active" : ""}">${h === 13 ? "役満" : h === 26 ? "W役満" : h}</button>`
            ).join("")}
          </div>
        </div>

        <div class="field ${needFu ? "" : "is-dim"}"><span>符${needFu ? "" : "（5翻以上は不要）"}</span>
          <div class="chips wrap" data-key="fu">
            ${FU_OPTS.map((f) => `<button type="button" data-v="${f}" class="${f === fu ? "is-active" : ""}">${f}</button>`).join("")}
          </div>
        </div>

        <div class="seg-row">
          <div class="stepper"><span>本場</span>
            <button type="button" data-step="honba" data-d="-1">−</button><b>${honba}</b><button type="button" data-step="honba" data-d="1">＋</button>
          </div>
          <div class="stepper"><span>供託</span>
            <button type="button" data-step="kyotaku" data-d="-1">−</button><b>${kyotaku}</b><button type="button" data-step="kyotaku" data-d="1">＋</button>
          </div>
        </div>
      </section>

      <details class="card helper" ${calc.helperOpen ? "open" : ""}>
        <summary>符計算をてつだう</summary>
        <div class="helper-body">
          <label class="check"><input type="checkbox" data-h="chiitoi" ${hh.chiitoi ? "checked" : ""}> 七対子（25符固定）</label>
          <div class="${hh.chiitoi ? "is-dim" : ""}">
            <label class="field"><span>和了の形</span>
              <select data-h="agari">
                <option value="menzen_ron" ${hh.agari === "menzen_ron" ? "selected" : ""}>門前でロン（+10）</option>
                <option value="menzen_tsumo" ${hh.agari === "menzen_tsumo" ? "selected" : ""}>門前でツモ（+2／平和は20符）</option>
                <option value="open_ron" ${hh.agari === "open_ron" ? "selected" : ""}>鳴いてロン</option>
                <option value="open_tsumo" ${hh.agari === "open_tsumo" ? "selected" : ""}>鳴いてツモ（+2）</option>
              </select>
            </label>
            <div class="field-row">
              <label class="field"><span>待ち</span>
                <select data-h="wait">
                  <option value="0" ${hh.wait == 0 ? "selected" : ""}>両面・シャンポン（0）</option>
                  <option value="2" ${hh.wait == 2 ? "selected" : ""}>嵌張・辺張・単騎（+2）</option>
                </select>
              </label>
              <label class="field"><span>雀頭</span>
                <select data-h="head">
                  <option value="0" ${hh.head == 0 ? "selected" : ""}>数牌・客風（0）</option>
                  <option value="2" ${hh.head == 2 ? "selected" : ""}>役牌（+2）</option>
                  <option value="4" ${hh.head == 4 ? "selected" : ""}>連風牌（+4）</option>
                </select>
              </label>
            </div>
            <div class="field"><span>面子（刻子・槓子の数）<small class="muted">ロンで完成した刻子は明刻</small></span>
              <div class="meld-grid">
                ${MELDS.map(
                  (m, i) => `
                  <div class="meld">
                    <span>${m.label}<small>(${m.fu})</small></span>
                    <button type="button" data-meld="${i}" data-d="-1">−</button><b>${hh.m[i]}</b><button type="button" data-meld="${i}" data-d="1">＋</button>
                  </div>`
                ).join("")}
              </div>
            </div>
          </div>
          <div class="helper-result">
            <span>合計 <b>${helperFu()}</b> 符</span>
            <button type="button" id="use-fu" class="btn-sub">この符を使う</button>
          </div>
        </div>
      </details>

      <section class="card">
        <h3>早見表（${oya ? "親" : "子"}・${tsumo ? "ツモ" : "ロン"}）</h3>
        <div class="quick-table">
          <div class="qt-f"></div>${table}
          ${tableRows}
        </div>
        <p class="muted small">太字は満貫。タップするとその翻・符を選べます。</p>
      </section>
    </div>`;

  // イベント
  view.querySelectorAll("[data-key]").forEach((group) =>
    group.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]");
      if (!b) return;
      const key = group.dataset.key;
      const v = Number(b.dataset.v);
      calc[key] = key === "oya" || key === "tsumo" ? v === 1 : v;
      renderCalc();
    })
  );
  view.querySelectorAll("[data-step]").forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.step;
      calc[k] = Math.max(0, calc[k] + Number(b.dataset.d));
      renderCalc();
    })
  );
  view.querySelectorAll("[data-qh]").forEach((b) =>
    b.addEventListener("click", () => {
      calc.han = Number(b.dataset.qh);
      calc.fu = Number(b.dataset.qf);
      renderCalc();
      window.scrollTo({ top: 0, behavior: "smooth" });
    })
  );
  const helper = $(".helper", view);
  helper.addEventListener("toggle", () => (calc.helperOpen = helper.open));
  helper.addEventListener("change", (e) => {
    const k = e.target.dataset.h;
    if (!k) return;
    calc.h[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    renderCalc();
  });
  helper.querySelectorAll("[data-meld]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number(b.dataset.meld);
      const total = calc.h.m.reduce((a, c) => a + c, 0);
      const d = Number(b.dataset.d);
      if (d > 0 && total >= 4) return toast("面子は4つまでです");
      calc.h.m[i] = Math.max(0, calc.h.m[i] + d);
      renderCalc();
    })
  );
  $("#use-fu", view).addEventListener("click", () => {
    const f = helperFu();
    calc.fu = FU_OPTS.includes(f) ? f : Math.min(110, f);
    if (calc.h.agari.includes("tsumo")) calc.tsumo = true;
    else if (!calc.h.chiitoi) calc.tsumo = false;
    renderCalc();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

// ---------- ルーティング ----------
function route() {
  closeSheet();
  const h = location.hash || "#/";
  if (h.startsWith("#/calc")) return renderCalc();
  const m = h.match(/^#\/s\/([0-9a-f-]+)$/i);
  if (m) return renderSession(m[1]);
  return renderHome();
}
window.addEventListener("hashchange", route);
route();
