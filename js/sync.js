// 卓（部屋）の共有：Supabase への保存・リアルタイム反映・オフライン・閲覧のみ・入室と退出
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

// ===== 卓（部屋）の共有：Supabase =====
// ・入力は項目ごとに保存。オンライン中は後から保存したほうが有効
// ・電波がないとき／送れなかったときは端末にためておき、つながったら送る。
//   このとき、入力した時点で知っていた値（base）からDBの値が変わっていたら送らない（新しい情報を優先）
// ・ほかの人が編集中の欄は点線で表示（編集は止めない）
const SB_URL = "https://atmkflbtpeuyciljwtzp.supabase.co",
  SB_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0bWtmbGJ0cGV1eWNpbGp3dHpwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5OTYyMTQsImV4cCI6MjEwMzU3MjIxNH0.2c2uf-MqsUIzDZh3hzGPIBGWeChCuE6tsoMaKHYqmIY";
const sb = window.supabase ? window.supabase.createClient(SB_URL, SB_KEY) : null;
const pad = (n) => String(n).padStart(6, "0");
// 閲覧のみ：最終更新から24時間たった卓は編集できない
const RO_MS = 24 * 60 * 60 * 1000;
let ro = false,
  lastUpd = 0;
function applyRO() {
  $("#rotip").hidden = !ro;
  document
    .querySelectorAll(
      "#m-games input,#m-games button,#m-seisan input,#m-seisan select,#m-seisan button",
    )
    .forEach((el) => {
      if (el.id === "copy" || el.dataset.tm === "rview") return;
      if (ro) {
        if (!el.disabled) {
          el.disabled = true;
          el.dataset.ro = "1";
        }
      } else if (el.dataset.ro) {
        el.disabled = false;
        delete el.dataset.ro;
      }
    });
}
function checkRO() {
  if (!room || ro || !lastUpd) return;
  if (Date.now() - lastUpd > RO_MS) {
    ro = true;
    const n = Object.keys(pend).length;
    pend = {};
    keepPend();
    applyRO();
    // 送れていなかった変更を捨てたことを知らせる（入室時・通信が戻ったときと同じ）
    if (n) setSync(`⚠ 閲覧のみの卓のため、送れていなかった変更 ${n} 件は反映しませんでした`);
    rPay(); // 閲覧のみになったら「誰が誰に払うか」の入力画面を出さない
  }
}
setInterval(checkRO, 60000);
const me = nid();
let room = null,
  synced = {},
  view = {}, // 自分の画面（S）を最後に送った／反映したときの項目一覧。自分が変えた項目だけを送るための比較用
  srv = {},
  pend = {},
  late = {},
  chan = null,
  editing = {},
  ptimer = 0,
  applyT = 0,
  sending = false,
  offl = false; // オフラインで開いている（DBとつながっていない。入力は端末にためておく）
// 値の比較（DBの jsonb はキーの並び順が変わるので、並べ替えてから比べる）
const canon = (v) =>
  JSON.stringify(v ?? null, (k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.keys(x)
          .sort()
          .reduce((o, y) => ((o[y] = x[y]), o), {})
      : x,
  );
const eq = (a, b) => canon(a) === canon(b);
const SCAL = ["rateMode", "custom", "fee", "weightOn", "exOn", "exPayer", "unit", "ptUnit", "rules", "payRes"],
  PF = ["name", "sign", "score", "paid", "weight", "adj", "adjSign"],
  IF = ["label", "amount", "payer"];
const homeMsg = (t) => {
  $("#homemsg").textContent = t;
};
const setSync = (t) => {
  $("#sync").textContent = t;
};
const PKEY = () => "mj-pend-" + room;
const keepPend = () => {
  try {
    Object.keys(pend).length
      ? localStorage.setItem(PKEY(), JSON.stringify(pend))
      : localStorage.removeItem(PKEY());
  } catch (e) {}
};
// 卓のDBの値の控え（端末の localStorage、最近開いた5卓まで）。電波がないときに「オフラインで開く」ための元データ
const CKEY = "mj-cache";
let cacheT = 0;
function keepCache() {
  clearTimeout(cacheT);
  cacheT = setTimeout(() => {
    if (!room) return;
    try {
      const c = JSON.parse(localStorage.getItem(CKEY)) || {};
      c[room] = { srv, lastUpd, at: Date.now() };
      Object.keys(c)
        .sort((a, b) => c[b].at - c[a].at)
        .slice(5)
        .forEach((k) => delete c[k]);
      localStorage.setItem(CKEY, JSON.stringify(c));
    } catch (e) {}
  }, 1000);
}
const OFF_MSG = "オフラインで開いています：入力はこの端末にためて、つながったら同期します";
const isNet = (err) =>
  !navigator.onLine || /fetch|network|Load failed|abort/i.test(String(err && (err.message || err)));
// 状態 S ⇔ 項目ごとの {key: value}
// 初期値と同じ値は「なし（null）」として扱い、保存しない（画面表示で自動的にできた値で他人の入力を上書きしないため）
const DEF = {
  rules: null,
  rateMode: "3",
  custom: "",
  fee: "",
  weightOn: false,
  exOn: false,
  exPayer: "fee",
  unit: 1,
  ptUnit: 1,
  name: "",
  sign: 1,
  score: "",
  paid: "",
  weight: "1",
  adj: "",
  adjSign: 1,
  payRes: null,
  label: "",
  amount: "",
  payer: "fee",
};
const nz = (v, d) => (v === undefined || v === null || eq(v, d) ? null : v);
function flat(st) {
  const m = {};
  SCAL.forEach((k) => (m[k] = nz(st[k], DEF[k])));
  m["order:players"] = st.players.map((p) => p.id);
  st.players.forEach((p) => {
    PF.forEach((f) => (m[`p:${p.id}:${f}`] = nz(p[f], DEF[f])));
    (p.items || []).forEach((it) => {
      m[`item:${p.id}:${it.id}`] = { t: it.t || 0 };
      IF.forEach((f) => (m[`i:${p.id}:${it.id}:${f}`] = nz(it[f], DEF[f])));
    });
  });
  st.games.forEach((g) => {
    m[`game:${g.id}`] = { t: g.t || 0 };
    for (const pid in g.s) {
      const c = g.s[pid];
      m[`g:${g.id}:${pid}`] = nz(c.auto ? { sign: 1, v: "", auto: true } : { sign: c.sign, v: c.v }, { sign: 1, v: "" });
    }
  });
  return m;
}
const byT = (a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function unflat(m) {
  const st = fresh();
  SCAL.forEach((k) => {
    if (m[k] != null) st[k] = typeof m[k] === "object" ? JSON.parse(JSON.stringify(m[k])) : m[k];
  });
  st.players = (m["order:players"] || []).map((id) => {
    const p = { id, name: "", sign: 1, score: "", paid: "", weight: "1", adj: "", adjSign: 1 };
    PF.forEach((f) => {
      if (m[`p:${id}:${f}`] != null) p[f] = m[`p:${id}:${f}`];
    });
    const pre = `item:${id}:`,
      its = [];
    for (const k in m)
      if (k.startsWith(pre) && m[k]) {
        const iid = k.slice(pre.length);
        its.push({
          id: iid,
          t: m[k].t || 0,
          label: m[`i:${id}:${iid}:label`] ?? "",
          amount: m[`i:${id}:${iid}:amount`] ?? "",
          payer: m[`i:${id}:${iid}:payer`] ?? "fee",
        });
      }
    if (its.length) p.items = its.sort(byT);
    return p;
  });
  if (!st.players.length) st.players = fresh().players;
  const gs = [];
  for (const k in m) if (k.startsWith("game:") && m[k]) gs.push({ id: k.slice(5), t: m[k].t || 0, s: {} });
  st.games = gs.sort(byT);
  st.games.forEach((g) => {
    const pre = `g:${g.id}:`;
    for (const k in m) if (k.startsWith(pre) && m[k]) g.s[k.slice(pre.length)] = { ...m[k] };
  });
  return st;
}
// 自分の変更 → 変わった項目を送信待ちに入れる（base＝入力した時点で知っていたDBの値）
// 比べる相手は「自分の画面の前回の状態（view）」。DBの状態（synced）と比べると、
// 届いたばかりでまだ画面に反映していないほかの人の変更（行の追加など）を、消したり戻したりしてしまうため
function push() {
  const m = flat(S);
  let n = 0;
  const mark = (k, v) => {
    synced[k] = v;
    if (pend[k]) pend[k].v = v;
    else pend[k] = { v, base: srv[k] ?? null, off: !navigator.onLine || offl };
    if (!navigator.onLine || offl) pend[k].off = true;
    n++;
  };
  for (const k in m) if (!eq(m[k], view[k])) mark(k, m[k] ?? null);
  for (const k in view) if (!(k in m) && view[k] !== null) mark(k, null); // 自分が消した項目
  view = m;
  if (n) {
    keepPend();
    clearTimeout(ptimer);
    ptimer = setTimeout(flush, 250);
    setSync(offl ? OFF_MSG : navigator.onLine ? "保存中…" : "オフライン：つながったら同期します");
  }
}
async function flush() {
  ptimer = 0;
  if (!room || offl) return; // オフラインで開いている間は送らない（つながったら goOnline で送る）
  if (sending) {
    ptimer = setTimeout(flush, 250);
    return;
  }
  const ks = Object.keys(pend);
  if (!ks.length) return;
  if (!navigator.onLine) {
    ks.forEach((k) => (pend[k].off = true));
    keepPend();
    setSync("オフライン：つながったら同期します");
    return;
  }
  sending = true;
  const r = room,
    sent = {};
  ks.forEach((k) => (sent[k] = { ...pend[k] }));
  const done = (k) => {
    srv[k] = sent[k].v;
    if (pend[k] && eq(pend[k].v, sent[k].v)) delete pend[k];
    else if (pend[k]) {
      pend[k].base = sent[k].v;
      pend[k].off = false;
    }
  };
  let err = null,
    dropped = 0;
  try {
    const on = ks.filter((k) => !sent[k].off),
      off = ks.filter((k) => sent[k].off);
    // オンライン中の変更：そのまま保存（同じ欄を同時に編集したら後から保存したほうが有効）。10秒で打ち切り
    if (on.length) {
      const ac = new AbortController(),
        tm = setTimeout(() => ac.abort(), 10000),
        now = new Date().toISOString();
      on.forEach((k) => noteMine(k, now));
      const { error } = await sb
        .from("mj_cells")
        .upsert(on.map((k) => ({ room_id: r, key: k, value: sent[k].v, updated_at: now })))
        .abortSignal(ac.signal);
      clearTimeout(tm);
      if (error) throw error;
      on.forEach(done);
    }
    // オフライン中・送れなかった変更：入力した時点で知っていたDBの値（base）のままなら保存。変わっていたら保存しない（mj_put_if）
    if (off.length) {
      const ac = new AbortController(),
        tm = setTimeout(() => ac.abort(), 10000);
      const { data, error } = await sb
        .rpc("mj_put_if", {
          p_room: r,
          p_rows: off.map((k) => ({ key: k, base: sent[k].base, value: sent[k].v })),
        })
        .abortSignal(ac.signal);
      clearTimeout(tm);
      if (error) throw error;
      const rej = {};
      (data || []).forEach((x) => (rej[x.key] = x.value ?? null));
      off.forEach((k) => {
        if (!(k in rej) || eq(rej[k], sent[k].v)) return done(k); // 保存できた（打ち切った送信が実は届いていて、すでに同じ値だった場合も含む）
        srv[k] = rej[k];
        if (pend[k] && eq(pend[k].v, sent[k].v)) {
          delete pend[k];
          synced[k] = rej[k];
          dropped++;
          if (!applyPatch(k, rej[k])) scheduleFull();
        }
      });
    }
  } catch (e) {
    err = e;
  }
  sending = false;
  keepPend();
  if (room !== r) return;
  if (!err) lastUpd = Date.now();
  keepCache();
  let lt = false;
  for (const k in late)
    if (!(k in pend)) {
      const v = late[k];
      delete late[k];
      if (!eq(v, synced[k])) {
        synced[k] = v;
        if (!applyPatch(k, v)) scheduleFull();
        lt = true;
      }
    }
  if (lt || dropped) {
    calc();
    calcG();
  }
  if (err) {
    if (isNet(err)) {
      ks.forEach((k) => {
        if (pend[k]) pend[k].off = true;
      });
      keepPend();
      setSync("オフライン：つながったら同期します");
    } else setSync("⚠ 保存できませんでした（自動で再試行します）");
    return;
  }
  if (dropped)
    setSync(`⚠ オフライン中の変更 ${dropped} 件は、ほかの人の更新のほうが新しいため反映しませんでした`);
  else setSync("同期済み ✓");
  if (Object.keys(pend).length && !ptimer) ptimer = setTimeout(flush, 250);
}
// 他の人の変更 → 値だけなら該当欄を書き換え、構成の変更なら描き直し（入力中の欄は書き換えない）
// ほかの人の値を画面（S）に反映し、view も合わせる（反映した値を自分の変更として送り返さないため）
function applyPatch(key, v) {
  if (!patch(key, v)) return false;
  view[key] = flat(S)[key] ?? null;
  return true;
}
function patch(key, v) {
  // 入力中の欄は、画面もデータ（S）も書き換えない（入力を終えたときに反映する）。
  // データだけ書き換えると、あとで表を描き直したときに入力中の欄にほかの人の値が入り、続けて打った数字がつながるため
  const ae = document.activeElement;
  if (ae && ae.tagName !== "BUTTON" && editKey(ae) === key) return true;
  // 入力エラー中の欄（「再編集」か「変更を破棄」を選ぶまで）も書き換えない
  if ([...document.querySelectorAll("input.bad")].some((x) => editKey(x) === key)) return true;
  const a = key.split(":");
  if (key === "custom" || key === "fee") {
    S[key] = v ?? "";
    const el = $("#" + key);
    if (el && document.activeElement !== el) el.value = S[key];
    if (key === "custom" && document.activeElement !== el) rRate();
    return true;
  }
  if (key === "unit" || key === "ptUnit" || key === "rateMode") {
    S[key] = v ?? DEF[key]; // 「なし」は初期値（点3・1円）
    rRate();
    rUnit();
    return true;
  }
  if (a[0] === "p" && a[2] !== "name") {
    const p = S.players.find((p) => p.id === a[1]);
    if (!p) return false;
    p[a[2]] = v ?? (a[2] === "sign" ? 1 : a[2] === "weight" ? "1" : "");
    if (a[2] === "sign") {
      const b = document.querySelector(`[data-act=sign][data-id="${p.id}"]`);
      if (b) {
        b.className = "sign " + (p.sign > 0 ? "p" : "m");
        b.textContent = p.sign > 0 ? "＋" : "−";
      }
    } else {
      const el = document.querySelector(`[data-k="${a[2]}"][data-id="${p.id}"]`);
      if (el && document.activeElement !== el) el.value = p[a[2]];
    }
    return true;
  }
  if (a[0] === "g") {
    const g = S.games.find((g) => g.id === a[1]);
    if (!g || !S.players.some((p) => p.id === a[2])) return false;
    g.s[a[2]] = v ? { ...v } : { sign: 1, v: "" };
    const c = g.s[a[2]];
    const el = document.querySelector(`[data-k=gv][data-g="${g.id}"][data-id="${a[2]}"]`);
    if (!el) return false;
    if (document.activeElement !== el) el.value = c.v;
    const b = el.previousElementSibling;
    b.className = "gsg " + (c.sign > 0 ? "p" : "m");
    b.textContent = c.sign > 0 ? "＋" : "−";
    return true;
  }
  if (a[0] === "i") {
    const p = S.players.find((p) => p.id === a[1]),
      it = p && (p.items || []).find((i) => i.id === a[2]);
    if (!it) return false;
    it[a[3]] = v ?? (a[3] === "payer" ? "fee" : "");
    const el = document.querySelector(
      `[data-k="${{ label: "ilabel", amount: "iamt", payer: "ipayer" }[a[3]]}"][data-i="${it.id}"]`,
    );
    if (el && document.activeElement !== el) el.value = it[a[3]];
    return true;
  }
  return false;
}
const scheduleFull = () => {
  clearTimeout(applyT);
  applyT = setTimeout(fullApply, 80);
};
// 自分が送った保存の控え：項目ごとに、送ったときの時刻（updated_at）を最近10件・30秒だけ覚える。
// 自分の古い保存の知らせが、新しい保存より後に届いたときに、それを「ほかの人の変更」と取り違えないため。
// ほかの人の保存は時刻が一致しないので、取り違えない
const mine = {};
function noteMine(k, at) {
  const now = Date.now(),
    l = (mine[k] = (mine[k] || []).filter((x) => now - x.t < 30000));
  l.push({ ms: Date.parse(at), t: now });
  if (l.length > 10) l.shift();
}
// 届いた知らせが、自分の「最後ではない」送信のもの＝古い知らせ
function staleMine(k, at) {
  const l = mine[k],
    ms = Date.parse(at);
  if (!l || !l.length || !ms) return false;
  const i = l.findIndex((x) => x.ms === ms);
  return i >= 0 && i < l.length - 1;
}
// リアルタイムの知らせでは、supabase-js が "5" のような数字に見える文字を数値の 5 に変えてしまうので、
// 項目ごとに本来の型（文字・数値・はい/いいえ）に戻す
const STR_KEYS = /^(rateMode|custom|fee|exPayer|p:[^:]+:(name|score|paid|weight)|i:[^:]+:[^:]+:(label|amount|payer))$/;
function fixType(k, v) {
  if (v === null || v === undefined) return null;
  if (STR_KEYS.test(k)) return typeof v === "string" ? v : String(v);
  if (k === "unit" || k === "ptUnit" || /^p:[^:]+:sign$/.test(k)) return Number(v);
  if (k === "weightOn" || k === "exOn") return v === true || v === "true";
  return v;
}
function onRemote(key, v, at) {
  v = fixType(key, v);
  lastUpd = Date.now();
  srv[key] = v ?? null;
  keepCache();
  // 自分の送信待ち・送信中の項目に届いた値は取っておき、送信が終わってから反映する
  if (staleMine(key, at)) return; // 自分の古い保存の知らせ
  if (key in pend) {
    late[key] = v ?? null;
    return;
  }
  if (eq(synced[key], v)) return;
  synced[key] = v ?? null;
  if (applyPatch(key, v)) {
    calc();
    calcG();
  } else scheduleFull();
}
function fullApply() {
  const a = document.activeElement,
    k = a && a.tagName !== "BUTTON" && editKey(a);
  let sel = null;
  try {
    sel = a.selectionStart;
  } catch (e) {}
  const mode = S.mode,
    m = { ...synced };
  if (k) m[k] = flat(S)[k] ?? null; // 入力中の欄は、いま画面にある値のまま
  S = unflat(m);
  S.mode = mode;
  view = flat(S);
  all();
  if (k) {
    const el = [...document.querySelectorAll("input,select")].find((x) => editKey(x) === k);
    if (el) {
      el.focus();
      try {
        if (sel != null) el.setSelectionRange(sel, sel);
      } catch (e) {}
    }
  }
}
// 入力欄 → 項目キー
function editKey(el) {
  const d = el.dataset || {};
  if (el.id === "custom" || el.id === "fee") return el.id;
  if (d.k === "gv" || d.act === "gsign") return `g:${d.g}:${d.id}`;
  if (d.act === "sign") return `p:${d.id}:score`;
  if (d.i && d.k) return `i:${d.id}:${d.i}:${{ ilabel: "label", iamt: "amount", ipayer: "payer" }[d.k]}`;
  if (d.k && d.id && ["name", "score", "paid", "weight"].includes(d.k)) return `p:${d.id}:${d.k}`;
  return null;
}
// ほかの人が編集中の欄に印を付ける（編集は止めない）
function applyLocks() {
  document.querySelectorAll("input,select,button.sign,button.gsg").forEach((el) => {
    const k = editKey(el);
    if (!k) return;
    if (editing[k]) {
      el.classList.add("ed");
      el.title = "ほかの人が編集中";
    } else if (el.classList.contains("ed")) {
      el.classList.remove("ed");
      el.title = "";
    }
  });
}
// 「編集中」の送信は回数制限があるので、1秒に1回までにまとめて、変わったときだけ送る
let trWant = null,
  trSent,
  trT = 0,
  trLast = 0;
function track(f) {
  trWant = f;
  if (trT || !chan) return;
  trT = setTimeout(
    () => {
      trT = 0;
      if (!chan || trWant === trSent) return;
      trSent = trWant;
      trLast = Date.now();
      chan.track({ f: trWant });
    },
    Math.max(0, 1000 - (Date.now() - trLast)),
  );
}
document.addEventListener("focusin", (e) => {
  if (e.target.tagName !== "BUTTON") track(editKey(e.target) || null);
});
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.k === "gv" && !el.hasAttribute("readonly")) openRows.add(el.dataset.g);
});
document.addEventListener("focusout", (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.k === "gv") {
    const gid = el.dataset.g,
      to = e.relatedTarget;
    if (!(to && to.dataset && to.dataset.g === gid && to.dataset.k === "gv"))
      setTimeout(() => {
        const a = document.activeElement;
        if (a && a.dataset && a.dataset.g === gid && a.dataset.k === "gv") return;
        openRows.delete(gid);
        const g = S.games.find((x) => x.id === gid);
        if (g && advance(g)) rGames();
        else calcG();
      }, 0);
  }
  if (el.tagName === "BUTTON") return;
  track(null);
  if (el.classList.contains("bad")) return; // 入力エラー中は、ほかの人の値を出さない（選んだあとで反映）
  // 自分が入力していた間に届いたほかの人の値を、入力を終えたら画面に出す
  const k = editKey(el);
  if (k && !(k in pend) && k in synced)
    setTimeout(() => {
      if (document.activeElement !== el && applyPatch(k, synced[k])) {
        calc();
        calcG();
      }
    }, 0);
});
// 全部の行を読む：Supabase は1回に1000行までしか返さないので、1000行ずつ、足りなくなるまで続けて読む。
// mk は、読むたびに新しい問い合わせを作る関数（並び順を決めておくこと。同じ順で続きを読むため）。
// 返り値は { data, error }（1回目の問い合わせと同じ形）
async function allRows(mk) {
  const N = 1000,
    out = [];
  for (;;) {
    const r = await mk().range(out.length, out.length + N - 1);
    if (r.error) return { data: null, error: r.error };
    out.push(...r.data);
    if (r.data.length < N) return { data: out, error: null };
  }
}
// 入室・退出
async function loadCells(no) {
  const c = await allRows(() => sb.from("mj_cells").select("key,value,updated_at").eq("room_id", no).order("key"));
  if (c.error) throw c.error;
  return c.data;
}
async function enter(no) {
  if (!sb) {
    homeMsg("通信ライブラリを読み込めませんでした。電波を確認して再読み込みしてください");
    return;
  }
  homeMsg("接続中…");
  let cells = null;
  try {
    const r = await sb.from("mj_rooms").select("id,created_at").eq("id", no).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) {
      homeMsg(`部屋ID ${pad(no)} は見つかりません`);
      history.replaceState(null, "", location.pathname);
      return;
    }
    cells = await loadCells(no);
    lastUpd = Date.parse(r.data.created_at) || 0;
  } catch (e) {
    if (!isNet(e)) return homeMsg("接続できませんでした：" + (e.message || e));
    // 電波がないとき：開き直すか、オフラインで開くかを選んでもらう（つながったら自動で開き直す）
    homeMsg(`電波がないため、卓 ${pad(no)} を開けません`);
    offDlg = true;
    const off = await ask(
      `電波がないため、卓 ${pad(no)} を開けません。\n\nオフラインで開くと、この端末で入力しておけます。つながったら自動で同期します（ほかの人が同じ欄を先に入れていたら、ほかの人の値を優先します）。\nこの端末で前に開いた卓なら、そのときの内容から続けられます。`,
      { title: "電波がありません", ok: "オフラインで開く", cancel: "開き直す" },
    );
    offDlg = false;
    if (location.hash !== "#" + pad(no) || room) return;
    if (!off) return enter(no);
  }
  homeMsg("");
  room = no;
  offl = !cells;
  try {
    localStorage.setItem("mj-last", JSON.stringify({ no })); // 最初の画面の「前回の卓」用
  } catch (e) {}
  synced = {};
  srv = {};
  pend = {};
  late = {};
  if (cells)
    cells.forEach((x) => {
      srv[x.key] = x.value;
      lastUpd = Math.max(lastUpd, Date.parse(x.updated_at) || 0);
    });
  else {
    // オフライン：この端末に控えがあればその内容から（なければ空の卓から）
    let c = null;
    try {
      c = (JSON.parse(localStorage.getItem(CKEY)) || {})[no];
    } catch (e) {}
    srv = (c && c.srv) || {};
    lastUpd = (c && c.lastUpd) || Date.now();
  }
  const known = Object.keys(srv).length;
  for (const k in srv) synced[k] = srv[k];
  ro = Date.now() - lastUpd > RO_MS;
  // 前回送れなかった変更（端末に保存）を画面に戻し、つながっているので送る（閲覧のみの卓なら捨てる）
  try {
    pend = JSON.parse(localStorage.getItem(PKEY())) || {};
  } catch (e) {
    pend = {};
  }
  let roDropped = 0;
  if (ro) {
    roDropped = Object.keys(pend).length;
    pend = {};
    keepPend();
  }
  for (const k in pend) {
    pend[k].off = true;
    synced[k] = pend[k].v;
  }
  const mode = S.mode;
  S = known || Object.keys(pend).length ? unflat(synced) : fresh();
  S.mode = mode;
  view = known || Object.keys(pend).length ? flat(S) : {}; // 新しい卓は全部を送る
  if (offl) setSync(OFF_MSG);
  else {
    openChan(no);
    keepCache();
  }
  all();
  applyRO();
  if (roDropped)
    setTimeout(
      () => setSync(`⚠ 閲覧のみの卓のため、送れていなかった変更 ${roDropped} 件は反映しませんでした`),
      1500,
    );
  if (Object.keys(pend).length) flush();
  try {
    sessionStorage.setItem("mj-in", String(no)); // このタブで入った卓（読み込み直したときは、メイン画面を挟まずにそのまま開く）
  } catch (e) {}
}
// リアルタイム接続。切れたら2秒後につなぎ直し、取りこぼしを読み直す
function openChan(no) {
  const ch = sb.channel("mj-room-" + no, { config: { presence: { key: me } } });
  chan = ch;
  trSent = undefined;
  ch.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "mj_cells", filter: "room_id=eq." + no },
    (pl) => {
      const n = pl.new;
      if (n && n.key) onRemote(n.key, n.value, n.updated_at);
    },
  )
    .on("presence", { event: "sync" }, () => {
      const st = ch.presenceState();
      editing = {};
      for (const k in st)
        if (k !== me)
          st[k].forEach((x) => {
            if (x.f) editing[x.f] = 1;
          });
      applyLocks();
    })
    .subscribe((s) => {
      if (chan !== ch) return;
      if (s === "SUBSCRIBED") {
        setSync(Object.keys(pend).length ? "保存中…" : "同期済み ✓");
        trSent = undefined;
        track(trWant);
        // 読み込んでから受け取りを始めるまでの間に入ったほかの人の変更を、取りこぼさないよう読み直す
        resync();
      } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
        setSync(navigator.onLine ? "再接続中…" : "オフライン：つながったら同期します");
        chan = null;
        editing = {};
        applyLocks();
        setTimeout(() => {
          sb.removeChannel(ch);
          if (room === no && !chan) {
            openChan(no);
            resync();
          }
        }, 2000);
      }
    });
}
async function leave() {
  try {
    sessionStorage.removeItem("mj-in");
  } catch (e) {}
  if (ptimer) {
    clearTimeout(ptimer);
    ptimer = 0;
    await flush();
  }
  if (chan) {
    const ch = chan;
    chan = null;
    sb.removeChannel(ch);
  }
  room = null;
  ro = false;
  offl = false;
  lastUpd = 0;
  editing = {};
  synced = {};
  view = {};
  srv = {};
  pend = {};
  late = {};
  const mode = S.mode;
  S = fresh();
  S.mode = mode;
  rMode();
}
// 画面の切り替えは1つずつ順番に処理する（退出直後の参加などで重ならないように）
let rq = Promise.resolve();
function route() {
  rq = rq.then(doRoute, doRoute);
  return rq;
}
// 最初の画面の「前回の卓」：最終更新から24時間以内（閲覧のみになっていない）の卓だけ出す
async function checkResume() {
  const el = $("#resume");
  el.hidden = true;
  let last = null;
  try {
    last = JSON.parse(localStorage.getItem("mj-last"));
  } catch (e) {}
  if (!last || !last.no || !sb) return;
  try {
    const [r, c] = await Promise.all([
      sb.from("mj_rooms").select("created_at").eq("id", last.no).maybeSingle(),
      sb.from("mj_cells").select("updated_at").eq("room_id", last.no).order("updated_at", { ascending: false }).limit(1),
    ]);
    if (r.error || c.error) return;
    const t = r.data ? Math.max(Date.parse(r.data.created_at) || 0, Date.parse(c.data?.[0]?.updated_at) || 0) : 0;
    if (!r.data || Date.now() - t > RO_MS) {
      localStorage.removeItem("mj-last"); // なくなった卓・閲覧のみになった卓は出さない
      return;
    }
    if (room || last.no === linkNo) return; // 開いたリンクの卓と同じなら、そちらだけ出す
    $("#resumeNo").textContent = pad(last.no);
    el.hidden = false;
  } catch (e) {}
}
// 卓を開く（URLが同じで画面が切り替わらないとき＝開けなかった卓をもう一度開くときは、開き直す）
function openNo(no) {
  direct = true;
  const h = "#" + pad(no);
  if (location.hash === h) retryEnter();
  else location.hash = h;
}
$("#resumeBtn").addEventListener("click", () => {
  openNo(+$("#resumeNo").textContent);
});
// リンク（卓番号付きのURL）から開いたときは、すぐ卓に入らず、まずメイン画面に「開いたリンクの卓」を出す。
// アプリの中の操作（新しい卓を作る・部屋IDで参加・続きから開く・この卓に入る）と、このタブで入っていた卓の読み込み直しは、そのまま開く
let direct = false,
  linkNo = 0;
const inTab = (no) => {
  try {
    return sessionStorage.getItem("mj-in") === String(no);
  } catch (e) {
    return false;
  }
};
function rLinkCard() {
  $("#linkcard").hidden = !linkNo || !!room;
  if (linkNo) $("#linkNo").textContent = pad(linkNo);
}
async function doRoute() {
  const m = location.hash.match(/^#(\d{1,10})$/),
    no = m ? +m[1] : 0;
  const go = direct || inTab(no);
  direct = false;
  if (no && no !== room && !go) {
    if (room) await leave();
    linkNo = no;
  } else {
    linkNo = 0;
    if (no && no !== room) {
      if (room) await leave();
      await enter(no);
    } else if (!no && room) await leave();
  }
  rMode();
  rLinkCard();
  if (!room) {
    checkResume();
    // 利用ガイドを表示するか聞く（guide.js。起動直後でまだ読み込まれていなければ、読み込み終わってから）
    if (typeof guideHome === "function") guideHome();
    else addEventListener("DOMContentLoaded", () => !room && guideHome(), { once: true });
  }
}
$("#linkgo").addEventListener("click", () => {
  if (linkNo) openNo(linkNo);
});
window.addEventListener("hashchange", route);
// 開けなかった卓を開き直す（URLの卓番号はそのまま）
// 開けなかった卓を開き直す（URLの卓番号はそのまま）。「電波がありません」を出している間なら「開き直す」と同じ
let offDlg = false;
function retryEnter() {
  if (offDlg) $("#dlgNo").click();
  else if (!room && /^#\d{1,10}$/.test(location.hash)) route();
}
// オフラインで開いている卓を、つながったらDBとつなぐ：読み直して、ためていた変更を送り（mj_put_if）、リアルタイム接続を始める
let goingOn = false;
async function goOnline() {
  if (!offl || !room || goingOn || !navigator.onLine) return;
  goingOn = true;
  const no = room;
  try {
    const r = await sb.from("mj_rooms").select("id,created_at").eq("id", no).maybeSingle();
    if (r.error) throw r.error;
    if (room !== no || !offl) return;
    if (!r.data) return setSync(`⚠ 部屋ID ${pad(no)} は見つかりません。この端末の入力は送れません`);
    const cells = await loadCells(no);
    if (room !== no || !offl) return;
    offl = false;
    srv = {};
    lastUpd = Date.parse(r.data.created_at) || 0;
    cells.forEach((x) => {
      srv[x.key] = x.value;
      lastUpd = Math.max(lastUpd, Date.parse(x.updated_at) || 0);
    });
    synced = { ...srv };
    let roDropped = 0;
    if (Date.now() - lastUpd > RO_MS) {
      ro = true;
      roDropped = Object.keys(pend).length;
      pend = {};
      keepPend();
    }
    for (const k in pend) {
      pend[k].off = true;
      synced[k] = pend[k].v;
    }
    fullApply();
    applyRO();
    openChan(no);
    keepCache();
    if (roDropped) setSync(`⚠ 閲覧のみの卓のため、送れていなかった変更 ${roDropped} 件は反映しませんでした`);
    else if (Object.keys(pend).length) flush();
  } catch (e) {
  } finally {
    goingOn = false;
  }
}
// つながったとき・スリープから戻ったとき：ためていた変更を送り、取りこぼした変更を読み直す
async function resync() {
  if (!room || !navigator.onLine) return;
  if (offl) return goOnline();
  await flush();
  try {
    const cells = await loadCells(room);
    let ch = false;
    cells.forEach((x) => {
      srv[x.key] = x.value;
      if (!(x.key in pend) && !eq(synced[x.key], x.value)) {
        synced[x.key] = x.value;
        ch = true;
      }
    });
    if (ch) fullApply();
  } catch (e) {}
}
window.addEventListener("online", () => (room ? resync() : retryEnter()));
window.addEventListener("offline", () => {
  if (room) setSync(offl ? OFF_MSG : "オフライン：つながったら同期します");
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") room ? resync() : retryEnter();
});
setInterval(() => {
  if (room && offl) goOnline();
  if (room && navigator.onLine && !ro && !sending && Object.keys(pend).length) flush();
}, 5000);
let madeRoom = 0;
// 「新しい卓を作る」：覚えている過去の設定があれば、引き継ぐかを先に聞く（presets.js）
$("#create").addEventListener("click", () => {
  if (typeof prItems === "function" && prItems().length) return openPreset("create");
  createRoom();
});
async function createRoom() {
  if (!sb) return homeMsg("通信ライブラリを読み込めませんでした");
  homeMsg("作成中…");
  // 部屋IDは 100000〜999999 のランダム（重複したら選び直す）
  for (let i = 0; i < 8; i++) {
    const id = 100000 + Math.floor(Math.random() * 900000);
    const r = await sb.from("mj_rooms").insert({ id }).select("id").single();
    if (!r.error) {
      direct = true;
      madeRoom = r.data.id; // 入ったら「メンバーにURLを送りましょう」を1回だけ出す（guide.js の shareTip）
      // 新しく作った卓は、前に見ていたタブに関係なく「スコア記録」で開く
      S.mode = "games";
      try {
        localStorage.setItem(KEY, JSON.stringify({ mode: S.mode }));
      } catch (e) {}
      location.hash = "#" + pad(r.data.id);
      return;
    }
    if (r.error.code !== "23505") return homeMsg("作成できませんでした：" + r.error.message);
  }
  homeMsg("作成できませんでした。もう一度お試しください");
}
const join = () => {
  const v = $("#joinno").value.replace(/\D/g, "");
  if (!+v) return homeMsg("部屋IDを入力してください");
  openNo(+v);
};
$("#join").addEventListener("click", join);
$("#joinno").addEventListener("keydown", (e) => {
  if (e.key === "Enter") join();
});
$("#leave").addEventListener("click", () => {
  location.hash = "";
});
$("#share").addEventListener("click", async () => {
  const t = appUrl() + "#" + pad(room);
  setSync((await copyText(t)) ? "URLをコピーしました" : t);
});
