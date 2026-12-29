// 実績：自分で決めたIDに、参加した卓と「自分がどのプレイヤーだったか」をひもづけて、今までの結果を見る
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。
//
// ・IDはメールアドレスなどとつながっていない。忘れると確認できないので、作ったときにスクリーンショットを促す
// ・ログインはこの端末に ID を覚えておくだけ（localStorage `mj-user`）。ログアウトで消す
// ・実績は、記録した卓の今の内容（スコア記録・精算）をその場で集計して表示する（あとから直した分も反映）

const ME_KEY = "mj-user";
let myId = null;
try {
  myId = localStorage.getItem(ME_KEY) || null;
} catch (e) {}
const normId = (s) => String(s || "").trim().toLowerCase();
const validId = (s) => /^[a-z0-9_-]{3,20}$/.test(s);
const setMe = (id) => {
  myId = id;
  try {
    if (id) localStorage.setItem(ME_KEY, id);
    else localStorage.removeItem(ME_KEY);
  } catch (e) {}
  rRecCard();
};
const recShow = (h) => {
  $("#recb").innerHTML = h;
  $("#rec").hidden = false;
};
const recClose = () => {
  $("#rec").hidden = true;
};
const recHead = (t) => `<h2>${t}<button class="btn sm" data-r="close">閉じる</button></h2>`;
const fmtDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};
let recCtx = "view"; // view：実績を見る / link：卓を実績に記録する

// 最初の画面のカード
function rRecCard() {
  $("#recme").textContent = myId
    ? `ID「${myId}」でログイン中です。`
    : "IDを入れると、今までの卓の結果（スコア・順位・精算）をまとめて見られます。";
}

// ---------- ログイン・IDを作る ----------
function rLogin(msg) {
  recShow(`${recHead(recCtx === "link" ? "実績に記録" : "今までの実績")}
  <p class="hint" style="margin:0">${recCtx === "link" ? "記録に使うIDでログインしてください。" : "IDを入れると、今までの結果を見られます。"}一度ログインすると、この端末では次から入力しなくて大丈夫です。</p>
  <div class="fld"><label>ID<input id="recid" autocapitalize="off" autocomplete="username" spellcheck="false"></label></div>
  <p class="note warn" id="recerr">${esc(msg || "")}</p>
  <div class="tbtns"><button class="btn" data-r="new">IDを作る</button><button class="btn pri" data-r="login">ログイン</button></div>`);
}
function rRegister(msg, val) {
  recShow(`${recHead("IDを作る")}
  <p class="hint" style="margin:0">好きなIDを決めてください。半角の英小文字・数字・「-」「_」で3〜20文字です（大文字は小文字として扱います）。</p>
  <p class="note" style="margin:6px 0 0">IDにパスワードはありません。IDを知っている人は誰でも、その実績を見たり、そのIDで卓を記録したりできます。名前そのままより、少しひねったIDがおすすめです。ほかの人には教えないでください。</p>
  <div class="fld"><label>作るID<input id="recnew" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(val || "")}"></label></div>
  <p class="note warn" id="recerr">${esc(msg || "")}</p>
  <div class="tbtns"><button class="btn" data-r="back">戻る</button><button class="btn pri" data-r="create">このIDで作る</button></div>`);
}
// IDができたとき：忘れると確認できないので、スクリーンショットを促す
function rCreated(id) {
  recShow(`<h2>IDができました</h2>
  <div class="idbox">${esc(id)}</div>
  <p class="note warn idwarn">⚠ このIDはメールアドレスなどとつながっていないため、<b>忘れると確認する方法がありません。</b><br>今この画面のスクリーンショットを撮っておいてください。</p>
  <div class="tbtns"><button class="btn pri" data-r="created">スクリーンショットを撮った（次へ）</button></div>`);
}
async function doLogin() {
  const id = normId($("#recid").value);
  if (!validId(id)) return rLogin("IDは半角の英小文字・数字・「-」「_」で3〜20文字です");
  const r = await sb.from("mj_users").select("id").eq("id", id).maybeSingle();
  if (r.error) return rLogin("接続できませんでした：" + r.error.message);
  if (!r.data) return rLogin(`ID「${id}」は見つかりません。新しく作るときは「IDを作る」を押してください`);
  setMe(id);
  next();
}
async function doCreate() {
  const id = normId($("#recnew").value);
  if (!validId(id)) return rRegister("IDは半角の英小文字・数字・「-」「_」で3〜20文字です", id);
  const r = await sb.from("mj_users").insert({ id });
  if (r.error) {
    if (r.error.code === "23505") return rRegister(`ID「${id}」はすでに使われています。別のIDにしてください`, id);
    return rRegister("作れませんでした：" + r.error.message, id);
  }
  setMe(id);
  rCreated(id);
}
const next = () => (recCtx === "link" ? rLink() : rRecords());

// ---------- 卓を実績に記録（自分がどのプレイヤーだったかを選ぶ） ----------
async function rLink(msg) {
  if (!room) return recClose();
  recShow(`${recHead("実績に記録")}<p class="hint">読み込み中…</p>`);
  const r = await sb.from("mj_links").select("player_id").eq("user_id", myId).eq("room_id", room).maybeSingle();
  if (r.error) return recShow(`${recHead("実績に記録")}<p class="note warn">読み込めませんでした：${esc(r.error.message)}</p>`);
  const cur = r.data && r.data.player_id;
  recShow(`${recHead("実績に記録")}
  <p class="hint" style="margin:0">卓 ${pad(room)} を、ID「${esc(myId)}」の実績に記録します。あなたはどのプレイヤーでしたか？</p>
  <div class="plist">${S.players
    .map(
      (p, i) =>
        `<label class="pchoice"><input type="radio" name="recp" value="${p.id}"${p.id === cur ? " checked" : ""}><span>${esc(nm(p, i))}</span></label>`,
    )
    .join("")}</div>
  <p class="hint">この卓のスコア記録と精算が、そのまま実績になります（あとから直した分も反映されます）。</p>
  <p class="note ${msg && msg.startsWith("✓") ? "ok" : "warn"}" id="recerr">${esc(msg || (cur ? "✓ 記録済みです（変えるときは選び直してください）" : ""))}</p>
  <div class="tbtns">${cur ? '<button class="btn" data-r="unlink">記録をやめる</button>' : ""}<button class="btn" data-r="records">実績を見る</button><button class="btn pri" data-r="save">${cur ? "変更する" : "記録する"}</button></div>
  <p class="hint" style="text-align:right;margin-top:10px">ID「${esc(myId)}」でログイン中 ・ <a href="#" data-r="switch">別のIDにする</a></p>`);
}
async function saveLink() {
  const sel = document.querySelector("#recb input[name=recp]:checked");
  if (!sel) return ($("#recerr").textContent = "自分のプレイヤーを選んでください");
  const r = await sb.from("mj_links").upsert({ user_id: myId, room_id: room, player_id: sel.value, linked_at: new Date().toISOString() });
  if (r.error) return ($("#recerr").textContent = "記録できませんでした：" + r.error.message);
  const i = S.players.findIndex((p) => p.id === sel.value);
  rLink(`✓ 卓 ${pad(room)} を「${nm(S.players[i], i)}」として記録しました`);
}

// ---------- 今までの実績 ----------
// 1つの卓での自分の結果
function roomStats(st, pid) {
  const ps = st.players,
    pi = ps.findIndex((p) => p.id === pid);
  if (pi < 0) return null;
  const games = st.games.filter((g) => ps.every((p) => gfilled(g, p.id, ps))); // 全員入力済みの半荘だけ
  const ranks = Array(ps.length).fill(0);
  let sum = 0;
  games.forEach((g) => {
    if (gout(g, pid)) return; // 未参加の半荘は数えない
    const vs = ps.map((p) => (gout(g, p.id) ? null : gval(g, p.id, ps)));
    ranks[vs.filter((v) => v !== null && v > vs[pi] + 1e-9).length]++; // 同点は同順位
    sum += vs[pi];
  });
  const R = settle(st);
  return {
    name: nm(ps[pi], pi),
    n: ps.length,
    games: games.filter((g) => !gout(g, pid)).length, // 未参加の半荘は数えない
    ranks,
    sum,
    pt: has(ps[pi].score) && !R.miss.length ? R.ptR[pi] : null,
    yen: R.yenR[pi],
  };
}
async function rRecords() {
  recShow(`${recHead("今までの実績")}<p class="hint">読み込み中…</p>`);
  const fail = (e) => recShow(`${recHead("今までの実績")}<p class="note warn">読み込めませんでした：${esc(e.message || e)}</p>`);
  const L = await sb.from("mj_links").select("room_id,player_id,linked_at").eq("user_id", myId).order("linked_at", { ascending: false });
  if (L.error) return fail(L.error);
  const ids = L.data.map((x) => x.room_id);
  let rooms = {},
    cells = {};
  if (ids.length) {
    const [Rm, C] = await Promise.all([
      sb.from("mj_rooms").select("id,created_at").in("id", ids),
      allRows(() => sb.from("mj_cells").select("room_id,key,value").in("room_id", ids).order("room_id").order("key")),
    ]);
    if (Rm.error) return fail(Rm.error);
    if (C.error) return fail(C.error);
    Rm.data.forEach((x) => (rooms[x.id] = x));
    C.data.forEach((x) => ((cells[x.room_id] ||= {})[x.key] = x.value));
  }
  const list = L.data
    .filter((x) => rooms[x.room_id])
    .map((x) => ({ ...x, at: rooms[x.room_id].created_at, s: roomStats(unflat(cells[x.room_id] || {}), x.player_id) }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  // 合計
  const ok = list.filter((x) => x.s),
    tg = ok.reduce((a, x) => a + x.s.games, 0),
    rankSum = ok.reduce((a, x) => a + x.s.ranks.reduce((b, c, i) => b + c * (i + 1), 0), 0),
    tops = ok.reduce((a, x) => a + x.s.ranks[0], 0),
    tsum = ok.reduce((a, x) => a + x.s.sum, 0),
    tpt = ok.reduce((a, x) => a + (x.s.pt || 0), 0);
  const sumHtml = ok.length
    ? `<div class="recsum">
      <div><span>卓</span><b>${ok.length}</b></div><div><span>半荘</span><b>${tg}</b></div>
      <div><span>平均順位</span><b>${tg ? (rankSum / tg).toFixed(2) : "—"}</b></div><div><span>1位率</span><b>${tg ? Math.round((tops / tg) * 100) + "%" : "—"}</b></div>
      <div><span>スコア合計</span><b class="${tsum > 0.05 ? "p" : tsum < -0.05 ? "m" : ""}">${pt(tsum)}</b></div><div><span>pt合計</span><b class="${tpt > 0 ? "p" : tpt < 0 ? "m" : ""}">${fpt(tpt)}</b></div>
    </div>`
    : "";
  const items = list
    .map((x) => {
      const s = x.s;
      if (!s) return `<div class="recitem"><div class="rh"><b>${fmtDay(x.at)}</b><span>卓 ${pad(x.room_id)}</span></div><p class="note warn" style="margin:4px 0 0">選んだプレイヤーがこの卓にいません（人数が減った可能性があります）</p></div>`;
      const rk = s.ranks.map((c, i) => `${i + 1}位 ${c}`).join(" / ");
      const money = [s.pt !== null ? "麻雀 " + fpt(s.pt) : "麻雀 —（最終スコア未入力）", s.yen ? "場代など " + fyen(s.yen) : ""].filter((t) => t).join(" ／ ");
      return `<div class="recitem"><div class="rh"><b>${fmtDay(x.at)}</b><span>卓 ${pad(x.room_id)} ・ ${esc(s.name)} として（${s.n}人）</span></div>
        <div class="rl">半荘 ${s.games}回　${s.games ? rk : ""}</div>
        <div class="rl">スコア合計 <b class="${s.sum > 0.05 ? "p" : s.sum < -0.05 ? "m" : ""}">${pt(s.sum)}</b>　${money}</div>
        <div class="tbtns" style="margin-top:6px"><button class="btn sm" data-r="open" data-room="${x.room_id}">この卓を開く</button></div></div>`;
    })
    .join("");
  recShow(`${recHead("今までの実績")}
  <p class="hint" style="margin:0">ID「${esc(myId)}」 ・ <a href="#" data-r="logout">ログアウト</a></p>
  ${sumHtml}
  ${items || '<p class="hint">まだ記録がありません。卓の画面の「📌 実績に記録」から、その卓を記録できます。</p>'}
  <p class="hint">スコア合計・順位は、全員が入力済みの半荘だけで数えています。</p>`);
}

// ---------- 操作 ----------
$("#rec").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-r]");
  if (!b) return;
  e.preventDefault();
  const a = b.dataset.r;
  if (a === "close") return recClose();
  if (a === "new") return rRegister();
  if (a === "back") return rLogin();
  if (a === "login") return doLogin();
  if (a === "create") return doCreate();
  if (a === "created") return next();
  if (a === "save") return saveLink();
  if (a === "records") {
    recCtx = "view";
    return rRecords();
  }
  if (a === "unlink")
    return ask(`卓 ${pad(room)} を実績から外します。よろしいですか？\n（卓の内容は消えません）`, {
      title: "記録をやめる",
      ok: "外す",
      danger: true,
      onOk: async () => {
        const r = await sb.from("mj_links").delete().eq("user_id", myId).eq("room_id", room);
        rLink(r.error ? "外せませんでした：" + r.error.message : "記録をやめました");
      },
    });
  if (a === "switch" || a === "logout")
    return ask(`ID「${myId}」からログアウトします。\nもう一度見るときはIDの入力が必要です。IDを忘れないようにしてください。`, {
      title: "ログアウト",
      ok: "ログアウト",
      onOk: () => {
        setMe(null);
        rLogin();
      },
    });
  if (a === "open") {
    recClose();
    direct = true; // 実績から開くときは、メイン画面を挟まずにそのまま卓へ
    location.hash = "#" + pad(+b.dataset.room);
  }
});
$("#rec").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  if (e.target.id === "recid") doLogin();
  if (e.target.id === "recnew") doCreate();
});
// 入り口：最初の画面の「今までの実績」と、卓の画面の「実績に記録」
$("#recbtn").addEventListener("click", () => {
  recCtx = "view";
  if (!sb) return;
  myId ? rRecords() : rLogin();
});
$("#linkbtn").addEventListener("click", () => {
  recCtx = "link";
  if (!sb || !room) return;
  myId ? rLink() : rLogin();
});
rRecCard();
