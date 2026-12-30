// 共通：状態（S）・ID・数値や表示用の小さな関数
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

const $ = (s) => document.querySelector(s);
const KEY = "mj-ui-v1";
let seq = 0;
const nid = () => "i" + Date.now().toString(36) + seq++ + Math.random().toString(36).slice(2, 7); // 複数の端末で同時に作ってもぶつからないようにランダムを足す
const mkP = () => ({ id: nid(), name: "", sign: 1, score: "", paid: "", weight: "1", adj: "", adjSign: 1 }); // adj・adjSign：誰が誰に払うかの調整用（円）
const fresh = () => ({
  // 最初の4人のIDは決め打ち（卓を開いたことのない端末がオフラインで入力しても、DBの同じ人の欄に入るように）
  players: [1, 2, 3, 4].map((i) => ({ ...mkP(), id: "p" + i })),
  rateMode: "3",
  custom: "",
  fee: "",
  weightOn: false,
  exOn: false,
  exPayer: "fee",
  unit: 1,
  ptUnit: 1,
  games: [],
  mode: "seisan",
  rules: null,
  payRes: null, // 誰が誰に払うか：「精算する」で出した結果 { tot: [[プレイヤーID, ±円]], tr: [[払う人ID, もらう人ID, 円]] }
});
let S = fresh();
// 端末ごとに覚えておくのは表示中のタブだけ（入力内容は卓ごとに DB に保存）
try {
  S.mode = (JSON.parse(localStorage.getItem(KEY)) || {}).mode || "games";
} catch (e) {
  S.mode = "games";
}
const newItem = () => ({ id: nid(), t: Date.now(), label: "", amount: "", payer: S.exPayer || "fee" });
const item = (el) => {
  const p = S.players[idx(el.dataset.id)];
  return p && (p.items || []).find((it) => it.id === el.dataset.i);
};
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ mode: S.mode }));
  } catch (e) {}
  if (room) {
    if (!ro) push();
    if (typeof presetKeep === "function") presetKeep(); // 過去の設定として覚える（presets.js）
    applyLocks();
    applyRO();
  }
};
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
// 全角の数字・記号を半角にする（PC・外付けキーボード・貼り付けで全角が入っても計算できるように）
const z2h = (s) => String(s ?? "").replace(/[０-９．＋－，]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
// 数字として読めるものだけ数値にする（「1e5」「1.2.3」のような値は 0）
const num = (v) => {
  const s = z2h(v).replace(/[,\s]/g, "");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? +s : 0;
};
const nm = (p, i) => p.name.trim() || "P" + (i + 1);
const yen = (v) => "¥" + Math.round(Math.abs(v)).toLocaleString("ja-JP");
const syen = (v) => (Math.round(v) > 0 ? "+" : Math.round(v) < 0 ? "−" : "±") + yen(v);
const idx = (id) => S.players.findIndex((p) => p.id === id);
const rate = () => (S.rateMode === "3" ? 30 : S.rateMode === "5" ? 50 : num(S.custom));

// スコア記録モード
const gcell = (g, id) => g.s[id] || (g.s[id] = { sign: 1, v: "" });
// 自動の欄（auto）：ほかの全員が自動でない値を入力済みなら、その合計の逆。そうでなければ未入力（null）。
// 値は保存せず、各端末で計算する（ほかの人の入力が変わると、その場で計算し直す）
function gauto(g, id, ps = S.players) {
  let s = 0;
  for (const p of ps) {
    if (p.id === id) continue;
    const c = g.s[p.id];
    if (!c || c.auto || !has(c.v)) return null;
    s += c.sign * num(c.v);
  }
  return Math.round(-s * 10) / 10 || 0;
}
// 未参加の欄（電卓の「未参加」で「-」を入れた欄）：入力済み・0として扱い、順位には入れない
const gout = (g, id) => g.s[id]?.v === "-";
// 欄の値（自動の欄は計算した値）。未入力は null
const gnum = (g, id, ps = S.players) => {
  const c = g.s[id];
  if (!c) return null;
  if (c.auto) return gauto(g, id, ps);
  if (c.v === "-") return 0;
  return has(c.v) ? c.sign * num(c.v) : null;
};
const gval = (g, id, ps) => gnum(g, id, ps) ?? 0;
const gfilled = (g, id, ps) => gnum(g, id, ps) !== null;
const pt = (v) => {
  const r = Math.round(v * 10) / 10;
  return (r > 0 ? "+" : r < 0 ? "−" : "±") + Math.abs(r).toLocaleString("ja-JP");
};
const has = (v) => String(v ?? "").trim() !== "";
