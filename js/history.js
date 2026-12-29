// 変更履歴（バックアップ）：一覧と「この時点に戻す」
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

// 変更履歴：DBの mj_history（mj_cells の変更をトリガーで記録）から、分単位の「時点」を一覧にする
const fmtT = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
let histRows = [];
async function openHist() {
  $("#hist").hidden = false;
  $("#histlist").innerHTML = '<p class="hint">読み込み中…</p>';
  const h = await allRows(() =>
    sb
      .from("mj_history")
      .select("key,old_value,new_value,changed_at")
      .eq("room_id", room)
      .order("changed_at", { ascending: false })
      .order("id", { ascending: false }),
  );
  if (h.error) {
    $("#histlist").innerHTML = `<p class="note warn">履歴を読み込めませんでした：${esc(h.error.message)}</p>`;
    return;
  }
  histRows = h.data;
  const pts = [];
  for (const x of histRows) {
    const m = x.changed_at.slice(0, 16);
    const last = pts[pts.length - 1];
    if (last && last.m === m) last.n++;
    else pts.push({ m, t: x.changed_at, n: 1 });
  }
  $("#histlist").innerHTML = pts.length
    ? pts
        .slice(0, 100)
        .map(
          (p, i) =>
            `<div class="hrow"><span>${fmtT(p.t)} <small>${p.n}件の変更</small></span>${i === 0 ? "<small>現在</small>" : `<button class="btn sm" data-hist="${esc(p.m)}"${ro ? " disabled" : ""}>この時点に戻す</button>`}</div>`,
        )
        .join("")
    : '<p class="hint">まだ変更はありません</p>';
}
async function restoreTo(m) {
  const after = histRows.filter((x) => x.changed_at.slice(0, 16) > m);
  if (!after.length) return;
  const pt = histRows.find((x) => x.changed_at.slice(0, 16) === m);
  if (
    !(await ask(
      `${fmtT(pt.changed_at)} の状態に戻します。\nそれ以降の変更（${after.length}件）が取り消されます。\n（戻した操作も履歴に残るので、やり直せます）`,
      { title: "この時点に戻す", ok: "戻す", danger: true },
    ))
  )
    return;
  await flush();
  let cur;
  try {
    cur = {};
    (await loadCells(room)).forEach((x) => (cur[x.key] = x.value));
  } catch (e) {
    return ask("読み込めませんでした。電波を確認してください", { title: "エラー", alert: true });
  }
  const val = { ...cur };
  after.forEach((x) => {
    val[x.key] = x.old_value ?? null;
  }); // 新しい順に、変更前の値へ戻す
  const rows = Object.keys(val)
    .filter((k) => !eq(val[k], cur[k]))
    .map((k) => ({ key: k, base: cur[k] ?? null, value: val[k] ?? null }));
  if (rows.length) {
    const { data, error } = await sb.rpc("mj_put_if", { p_room: room, p_rows: rows });
    if (error) return ask("戻せませんでした：" + error.message, { title: "エラー", alert: true });
    if (data && data.length)
      await ask(`戻している間にほかの人が変更した ${data.length} 件は、その人の値のままにしました`, {
        title: "お知らせ",
        alert: true,
      });
  }
  $("#hist").hidden = true;
  await resync();
  setSync(`${fmtT(pt.changed_at)} の状態に戻しました`);
}
$("#histbtn").addEventListener("click", () => {
  if (room) openHist();
});
$("#histclose").addEventListener("click", () => {
  $("#hist").hidden = true;
});
$("#histlist").addEventListener("click", (e) => {
  const b = e.target.closest("[data-hist]");
  if (b) restoreTo(b.dataset.hist);
});
