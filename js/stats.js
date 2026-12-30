// 雀帳の利用状況ページ（stats.html）。数だけ集計して表示する（卓の番号・名前・スコアは出さない）
const SB_URL = "https://atmkflbtpeuyciljwtzp.supabase.co",
  SB_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0bWtmbGJ0cGV1eWNpbGp3dHpwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5OTYyMTQsImV4cCI6MjEwMzU3MjIxNH0.2c2uf-MqsUIzDZh3hzGPIBGWeChCuE6tsoMaKHYqmIY";
const sb = window.supabase.createClient(SB_URL, SB_KEY);
const $ = (id) => document.getElementById(id);
const DAY = 864e5;
// 日本時間の日付 "YYYY-MM-DD"
const jst = (t) => new Date(new Date(t).getTime() + 9 * 36e5).toISOString().slice(0, 10);
const fmt = (n) => n.toLocaleString("ja-JP");

// 1000行ずつ全部取る
async function all(table, cols, q = (x) => x, order = "room_id") {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(sb.from(table).select(cols)).order(order).range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
async function count(table) {
  const { count: n, error } = await sb.from(table).select("*", { count: "exact", head: true });
  if (error) throw error;
  return n;
}

async function load() {
  $("meta").className = "meta";
  $("meta").textContent = "読み込み中…";
  const since = new Date(Date.now() - 31 * DAY).toISOString();
  const [rooms, gcells, orders, hist, users, links, test] = await Promise.all([
    all("mj_rooms", "id,created_at", undefined, "id"),
    all("mj_cells", "room_id,key,value", (x) => x.like("key", "g:%").not("value", "is", null)),
    all("mj_cells", "room_id,value", (x) => x.eq("key", "order:players")),
    all("mj_history", "room_id,changed_at", (x) => x.gte("changed_at", since), "id"),
    all("mj_users", "id", undefined, "id"),
    all("mj_links", "user_id,room_id"),
    // 除外用の表がまだ無いときは null（「テストを含む」だけ出す）
    all("mj_test_rooms", "room_id").catch(() => null),
  ]);
  loadedAt = new Date().toLocaleString("ja-JP");
  data = { rooms, gcells, orders, hist, users, links, test: test && new Set(test.map((t) => t.room_id)) };
  draw();
}

// テストを含む／含まない
let data = null, withTest = false;
try { withTest = localStorage.getItem("mj-stats-test") === "1"; } catch {}
function draw() {
  if (!data) return;
  const { rooms, gcells, orders, hist, users, links, test } = data;
  const ex = !withTest && test ? (r) => !test.has(r.room_id) : () => true;
  document.querySelectorAll("#mode button").forEach((b) => b.classList.toggle("on", (b.dataset.t === "1") === (withTest || !test)));
  $("mode").hidden = !test;
  const lk = links.filter(ex);
  // テストを除くときの実績IDは、テスト以外の卓と紐付いているIDだけ
  const us = !withTest && test ? new Set(lk.map((l) => l.user_id)).size : users.length;
  render(rooms.filter((r) => ex({ room_id: r.id })), gcells.filter(ex), orders.filter(ex), hist.filter(ex), us, lk.length);
  $("meta").textContent = `${loadedAt} 時点` + (test ? `（テスト卓 ${fmt(test.size)}卓を${withTest ? "含む" : "除く"}）` : "");
}
let loadedAt = "";
document.querySelectorAll("#mode button").forEach((b) =>
  b.addEventListener("click", () => {
    withTest = b.dataset.t === "1";
    try { localStorage.setItem("mj-stats-test", withTest ? "1" : "0"); } catch {}
    draw();
  }),
);

function render(rooms, gcells, orders, hist, users, links) {
  const now = Date.now(), today = jst(now);
  const within = (t, d) => now - new Date(t).getTime() < d * DAY;

  // スコアが入った半荘・卓
  const games = new Set(), used = new Set(), pids = {};
  let inputs = 0;
  gcells.forEach((c) => {
    const v = c.value || {};
    if (!(v.auto || (v.v !== undefined && v.v !== ""))) return;
    inputs++;
    const [, gid, pid] = c.key.split(":");
    (pids[c.room_id] ||= new Set()).add(pid);
    games.add(c.room_id + ":" + gid);
    used.add(c.room_id);
  });
  const act1 = new Set(hist.filter((h) => within(h.changed_at, 1)).map((h) => h.room_id));
  const act7 = new Set(hist.filter((h) => within(h.changed_at, 7)).map((h) => h.room_id));

  const tile = (lb, v, unit, s = "") =>
    `<div class="tile"><div class="lb">${lb}</div><div class="v">${v}<small>${unit}</small></div><div class="s">${s}</div></div>`;
  $("tiles").innerHTML = [
    tile("作られた卓（累計）", fmt(rooms.length), "卓",
      `今日 ${fmt(rooms.filter((r) => jst(r.created_at) === today).length)} ／ 7日 ${fmt(rooms.filter((r) => within(r.created_at, 7)).length)}`),
    tile("スコアが入った卓", fmt(used.size), "卓", rooms.length ? `全体の ${Math.round((used.size / rooms.length) * 100)}%` : ""),
    tile("使われた卓（24時間）", fmt(act1.size), "卓", `7日 ${fmt(act7.size)}卓`),
    tile("記録された半荘", fmt(games.size), "半荘", used.size ? `1卓あたり ${(games.size / used.size).toFixed(1)}半荘` : ""),
    tile("スコアの入力", fmt(inputs), "件"),
    tile("実績ID", fmt(users), "人", `卓との紐付け ${fmt(links)}件`),
  ].join("");

  // 日別（直近30日）
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(jst(now - i * DAY));
  const made = Object.fromEntries(days.map((d) => [d, 0]));
  rooms.forEach((r) => { const d = jst(r.created_at); if (d in made) made[d]++; });
  const actSets = Object.fromEntries(days.map((d) => [d, new Set()]));
  hist.forEach((h) => { const d = jst(h.changed_at); if (d in actSets) actSets[d].add(h.room_id); });
  last = [days, made, actSets];
  drawCharts();

  // 人数の分布
  // メンバーの並び順が保存されていない卓は、スコアが入った人の数で数える
  const order = Object.fromEntries(orders.map((o) => [o.room_id, o.value]));
  const sizes = {};
  used.forEach((id) => {
    const n = Array.isArray(order[id]) ? order[id].length : pids[id].size;
    const k = n >= 8 ? "8人以上" : n + "人";
    sizes[k] = (sizes[k] || 0) + 1;
  });
  const keys = Object.keys(sizes).sort((a, b) => parseInt(a) - parseInt(b));
  const max = Math.max(1, ...Object.values(sizes));
  $("sizes").innerHTML = keys.length
    ? keys.map((k) => `<span>${k}</span><div class="track"><div class="fill" style="width:${(sizes[k] / max) * 100}%"></div></div><span class="n">${fmt(sizes[k])}卓</span>`).join("")
    : '<span class="n">まだありません</span>';

}

// グラフは画面幅に合わせて描き直す
let last = null, rt = 0;
function drawCharts() {
  if (!last) return;
  const [days, made, actSets] = last;
  chart($("c-made"), days.map((d) => [d, made[d]]), "作成");
  chart($("c-act"), days.map((d) => [d, actSets[d].size]), "卓");
}
addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(drawCharts, 150); });

// 1系列の棒グラフ（SVG）＋ホバー表示＋表
function chart(el, rows, unit) {
  const W = Math.max(280, el.clientWidth), H = 180, L = 34, B = 22, T = 8;
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const bw = (W - L) / rows.length;
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="日別の${unit}数">`;
  [0, top / 2, top].forEach((v) => {
    s += `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${fmt(Math.round(v))}</text>`;
  });
  rows.forEach(([d, v], i) => {
    const x = L + i * bw, w = Math.max(2, bw - 4), h = y(0) - y(v);
    const r = Math.min(4, w / 2, h);
    // 上だけ角丸
    const path = v ? `M${x + 2},${y(0)}V${y(v) + r}Q${x + 2},${y(v)} ${x + 2 + r},${y(v)}H${x + 2 + w - r}Q${x + 2 + w},${y(v)} ${x + 2 + w},${y(v) + r}V${y(0)}Z` : "";
    s += `<rect class="hit" data-i="${i}" x="${x}" y="${T}" width="${bw}" height="${H - T - B}"/><path class="bar" d="${path}"/>`;
    if ((rows.length - 1 - i) % 7 === 0) s += `<text class="ax" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${+d.slice(5, 7)}/${+d.slice(8)}</text>`;
  });
  s += "</svg>";
  el.innerHTML = s + '<div class="tip" hidden></div>' +
    `<details><summary>表で見る</summary><table><tr><th>日付</th><th>${unit}数</th></tr>${rows.slice().reverse().map(([d, v]) => `<tr><td>${d}</td><td>${fmt(v)}</td></tr>`).join("")}</table></details>`;
  const tip = el.querySelector(".tip");
  el.querySelectorAll(".hit").forEach((h) => {
    const show = () => {
      const [d, v] = rows[+h.dataset.i];
      tip.textContent = `${+d.slice(5, 7)}月${+d.slice(8)}日　${fmt(v)}卓`;
      tip.hidden = false;
      // 端ではみ出さないように寄せる
      const half = tip.offsetWidth / 2;
      tip.style.left = Math.min(W - half, Math.max(half, +h.getAttribute("x") + bw / 2)) + "px";
      tip.style.top = Math.max(tip.offsetHeight, y(v) - 6) + "px";
    };
    h.addEventListener("mouseenter", show);
    h.addEventListener("click", show);
    h.addEventListener("mouseleave", () => (tip.hidden = true));
  });
}

function run() {
  load().catch((e) => {
    $("meta").className = "meta err";
    $("meta").textContent = "読み込めませんでした（" + (e.message || e) + "）";
  });
}
$("reload").addEventListener("click", run);
run();
