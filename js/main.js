// 全体：タブの切り替え・全体の描画・入力やボタンの操作・起動
// このファイルは index.html から読み込む（読み込み順は index.html の <script> の順）。
// どのファイルも同じ場所（グローバル）に関数・変数を置くので、ほかのファイルの関数をそのまま呼べる。

function rMode() {
  const r = !!room;
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
  $("#m-home").hidden = r;
  $("#tabs").hidden = !r;
  $("#roombar").hidden = !r;
  $("#guidebtnH").hidden = r; // メイン画面のガイドモード（卓の中は上のバーにある）
  $("#helpH").hidden = r;
  $("#fbH").hidden = r; // ご意見（卓の中は上のバーにある）
  $("#m-seisan").hidden = !r || S.mode !== "seisan";
  $("#m-games").hidden = !r || S.mode !== "games";
  if (r) $("#roomno").textContent = pad(room);
  if (r && typeof guideCheck === "function")
    setTimeout(() => {
      if (typeof presetAfterCreate === "function") presetAfterCreate(); // 作った直後なら、選んでいた過去の設定を入れる
      guideCheck(S.mode); // 利用ガイド（その画面がまだなら）
      shareTip(); // 作った直後なら「メンバーにURLを送りましょう」
    });
}
function all() {
  rMode();
  rMembers();
  rRate();
  rScores();
  rFees();
  rExtras();
  rUnit();
  calc();
  rGames();
  rRuleCard();
  rPay();
}

// 数字の欄：全角を半角にし、スコアの欄は先頭の＋・−を符号ボタンに移す（その符号 1・-1 を返す。なければ0）。
// 数字・カンマ・小数点1つ以外を含む値（「1e5」「1.2.3」など）は入力エラー：データには入れず、欄を赤くし、
// 入力を終えたときに「再編集」か「変更を破棄」かを選んでもらう。日本語入力の変換中は触らない
const NUMK = ["gv", "score", "paid", "weight", "iamt"];
const isNumEl = (el) => el.id === "custom" || el.id === "fee" || NUMK.includes(el.dataset.k);
const NUM_OK = /^[\d,]*\.?\d*$/;
const signOf = (el) => {
  const d = el.dataset,
    g = d.k === "gv" && S.games.find((x) => x.id === d.g);
  return g ? gcell(g, d.id) : d.k === "score" ? S.players[idx(d.id)] : null;
};
function setSignBtn(el, sg) {
  const b = el.previousElementSibling;
  if (!b || !b.classList.contains(el.dataset.k === "gv" ? "gsg" : "sign")) return;
  b.className = (el.dataset.k === "gv" ? "gsg " : "sign ") + (sg > 0 ? "p" : "m");
  b.textContent = sg > 0 ? "＋" : "−";
}
function cleanNum(el, signed) {
  const o = el.value,
    m = signed ? o.match(/^\s*([-−ー－+＋])/) : null,
    cut = m ? m[0].length : 0,
    v = z2h(o.slice(cut));
  if (!NUM_OK.test(v)) return null; // 入力エラー（欄はそのまま）
  if (v !== o) {
    let p = o.length;
    try {
      p = el.selectionStart;
    } catch (x) {}
    el.value = v;
    try {
      const n = Math.max(0, p - cut);
      el.setSelectionRange(n, n);
    } catch (x) {}
  }
  return m ? (/[+＋]/.test(m[1]) ? 1 : -1) : 0;
}
// 入力を始めたときの値（「変更を破棄」で戻す値）
const origNum = new WeakMap();
document.addEventListener("focusin", (e) => {
  const el = e.target;
  if (!isNumEl(el) || origNum.has(el)) return;
  const o = signOf(el);
  origNum.set(el, { v: el.value, sign: o ? o.sign : 1 });
});
function numError(el) {
  const k = editKey(el) || el.id,
    o = origNum.get(el) || { v: "", sign: 1 };
  ask(`数値を入力してください。\n「${el.value}」は数値として読めません。`, {
    title: "入力エラー",
    ok: "再編集",
    cancel: "変更を破棄",
    onOk: () => {
      // 描き直しで欄が作り直されていたら、同じ項目の欄に戻る
      const t = document.contains(el)
        ? el
        : [...document.querySelectorAll("input")].find((x) => (editKey(x) || x.id) === k);
      if (t) {
        t.focus();
        toEnd(t);
      }
    },
  }).then((re) => {
    if (re) return;
    origNum.delete(el);
    const t = document.contains(el)
      ? el
      : [...document.querySelectorAll("input")].find((x) => (editKey(x) || x.id) === k);
    if (!t) return;
    const s = signOf(t);
    if (s) {
      s.sign = o.sign;
      setSignBtn(t, o.sign);
    }
    t.value = o.v;
    t.classList.remove("bad");
    t.dispatchEvent(new Event("input", { bubbles: true }));
    t.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
document.addEventListener("focusout", (e) => {
  const el = e.target;
  if (!isNumEl(el)) return;
  const bad = el.classList.contains("bad");
  if (!bad) origNum.delete(el);
  if (bad && document.contains(el)) numError(el);
});
document.addEventListener("compositionend", (e) => {
  if (isNumEl(e.target)) e.target.dispatchEvent(new Event("input", { bubbles: true }));
});
document.addEventListener("input", (e) => {
  const el = e.target,
    k = el.dataset.k;
  let sg = 0;
  if (!e.isComposing && isNumEl(el)) {
    sg = cleanNum(el, k === "gv" || k === "score");
    el.classList.toggle("bad", sg === null);
    if (sg === null) return; // 入力エラーの値はデータに入れない
  }
  if (el.id === "custom") {
    S.custom = el.value;
    S.rateMode = "c";
    rRate();
    return calc();
  }
  if (el.id === "fee") {
    S.fee = el.value;
    return calc();
  }
  if (el.id === "wOn") {
    S.weightOn = el.checked;
    rFees();
    return calc();
  }
  if (el.id === "exOn") {
    S.exOn = el.checked;
    rExtras();
    if (S.exOn) {
      S.players.forEach((p) => {
        if (!p.items.length) p.items.push(newItem());
      });
      rExtras();
    }
    return calc();
  }
  if (!k || k === "ipayer") return;
  if (k === "gv") {
    const g = S.games.find((g) => g.id === el.dataset.g);
    if (!g) return;
    const c = gcell(g, el.dataset.id);
    if (c.auto) {
      // 自動の欄に打ったら、手で入れた値にする
      delete c.auto;
      c.sign = 1;
      setSignBtn(el, 1);
    }
    if (sg) {
      c.sign = sg;
      const s = el.previousElementSibling;
      s.className = "gsg " + (sg > 0 ? "p" : "m");
      s.textContent = sg > 0 ? "＋" : "−";
    }
    c.v = el.value;
    return calcG();
  }
  if (el.dataset.i) {
    const it = item(el);
    if (it) {
      it[k === "ilabel" ? "label" : "amount"] = el.value;
      calc();
    }
    return;
  }
  if (el.dataset.id && !el.dataset.x) {
    const p = S.players[idx(el.dataset.id)];
    if (!p) return;
    if (k === "score" && sg) {
      p.sign = sg;
      const s = el.previousElementSibling;
      s.className = "sign " + (sg > 0 ? "p" : "m");
      s.textContent = sg > 0 ? "＋" : "−";
    }
    p[k] = el.value;
    if (k === "name") {
      document.querySelectorAll(`[data-k=name][data-id="${p.id}"]`).forEach((x) => {
        if (x !== el) x.value = el.value;
      });
      rScores();
      rFees();
      rExtras();
      rGames();
      rPay();
    }
    return calc();
  }
});
document.addEventListener("click", (e) => {
  const el = e.target;
  if (!(el.dataset && el.dataset.k === "gv" && el.hasAttribute("readonly"))) return;
  const g = S.games.find((x) => x.id === el.dataset.g);
  if (!g) return;
  el.blur();
  unlockRow(g, () => {
    el.focus();
    try {
      const n = el.value.length;
      el.setSelectionRange(n, n);
    } catch (x) {}
  });
});
document.addEventListener("change", (e) => {
  const t = e.target;
  // 「−0」は「＋0」にそろえる
  if ((t.dataset.k === "gv" || t.dataset.k === "score") && has(t.value) && num(t.value) === 0) {
    const g = t.dataset.k === "gv" && S.games.find((x) => x.id === t.dataset.g),
      o = g ? gcell(g, t.dataset.id) : S.players[idx(t.dataset.id)];
    if (o && o.sign < 0) {
      o.sign = 1;
      const s = t.previousElementSibling;
      s.className = (g ? "gsg" : "sign") + " p";
      s.textContent = "＋";
      g ? calcG() : calc();
    }
  }
  if (t.dataset.k === "ipayer") {
    const it = item(t);
    if (it) {
      it.payer = t.value;
      calc();
    }
  }
});
let resetArm = 0;
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.mode) {
    S.mode = b.dataset.mode;
    rMode();
    $("#imsg").textContent = "スコア記録の合計を「最終スコア」に上書きします。";
    return save();
  }
  if (b.id === "gimport") {
    const rows = S.games.filter((g) => !rowSt(g).none);
    if (!rows.length) {
      $("#imsg").textContent = "スコア記録がまだありません";
      return;
    }
    const bad = S.games
      .map((g, i) => [g, i])
      .filter(([g]) => {
        const st = rowSt(g);
        return !st.none && !st.all;
      })
      .map(([g, i]) => `第${i + 1}半荘`);
    if (bad.length) {
      $("#imsg").textContent =
        `⚠ ${bad.join("・")}に未入力があるため取り込めません（0の人も0と入力してください）`;
      return;
    }
    return guard(
      S.players.some((p) => has(p.score)),
      "入力済みの最終スコアが、スコア記録の合計で上書きされます。\n取り込みますか？",
      () => {
        S.players.forEach((p) => {
          const t = Math.round(rows.reduce((a, g) => a + gval(g, p.id), 0) * 10) / 10;
          p.sign = t < 0 ? -1 : 1;
          p.score = String(Math.abs(t));
        });
        rScores();
        calc();
        $("#imsg").textContent = `スコア記録（${rows.length}半荘）の合計を取り込みました`;
      },
      { title: "上書きの確認", ok: "取り込む" },
    );
  }
  if (b.dataset.rate) {
    if (b.dataset.rate === "c" && !S.custom) S.custom = String(rate());
    S.rateMode = b.dataset.rate;
    rRate();
    if (S.rateMode === "c") $("#custom").focus();
    return calc();
  }
  if (b.dataset.ptunit) {
    S.ptUnit = +b.dataset.ptunit;
    rUnit();
    return calc();
  }
  if (b.dataset.unit) {
    S.unit = +b.dataset.unit;
    rUnit();
    return calc();
  }
  if ((b.id === "plus" || b.id === "plus2") && S.players.length < 8) {
    S.players.push(mkP());
    return all();
  }
  if ((b.id === "minus" || b.id === "minus2") && S.players.length > 2) {
    const last = S.players[S.players.length - 1],
      ls = lossOf(last);
    return guard(
      ls.length,
      `${nm(last, S.players.length - 1)} の入力（${ls.join("・")}）が消えます。\n元に戻せません。人数を減らしますか？`,
      () => {
        const g = S.players.pop();
        if (S.exPayer === g.id) S.exPayer = "fee";
        S.players.forEach((p) =>
          (p.items || []).forEach((it) => {
            if (it.payer === g.id) it.payer = "fee";
          }),
        );
        all();
      },
      { title: "入力が消えます", ok: "減らす" },
    );
  }
  if (b.id === "copy") {
    const t = calc.text;
    const done = () => {
      $("#cmsg").textContent = "コピーしました";
      if (typeof fbAsk === "function") fbAsk(); // 終わったところで、ご意見を聞く（feedback.js）
    };
    try {
      navigator.clipboard.writeText(t).then(done, () => fb(t));
    } catch (err) {
      fb(t);
    }
    return;
  }
  if (b.id === "reset") {
    if (resetArm) {
      // 2回押したあとに、何が消えるかを出して確認する（卓の全員の画面から消えるため）
      resetArm = 0;
      b.textContent = "リセット";
      return ask(
        "精算の入力（名前・最終スコア・レート・場代・立替・個別費用・端数・誰が誰に払うかの調整用）を消し、人数を4人に戻します。\n卓の全員の画面から消えます（履歴からは戻せます）。リセットしますか？",
        {
          title: "リセットの確認",
          ok: "リセットする",
          danger: true,
          onOk: () => {
            {
              const o = S;
              S = fresh();
              S.players.forEach((p, i) => {
                if (o.players[i]) p.id = o.players[i].id;
              });
              S.games = o.games;
              S.mode = o.mode;
              S.rules = o.rules;
            }
            $("#cmsg").textContent = "";
            all();
          },
        },
      );
    }
    resetArm = 1;
    b.textContent = "もう一度押すとリセット";
    setTimeout(() => {
      resetArm = 0;
      b.textContent = "リセット";
    }, 3000);
    return;
  }
  const act = b.dataset.act;
  if (!act) return;
  const gm = b.dataset.g && S.games.find((g) => g.id === b.dataset.g);
  if (act === "gadd") {
    S.games.push({ id: nid(), t: Date.now(), s: {} });
    return rGames();
  }
  if (act === "gsign" && gm) {
    if (isConf(gm)) {
      unlockRow(gm, () => b.click());
      return;
    }
    const c = gcell(gm, b.dataset.id);
    if (c.v === "-") return; // 未参加の欄の符号ボタンは押せない
    if (c.auto) return b.nextElementSibling.focus(); // 自動の欄は符号を切り替えない。押したら電卓を開く
    c.sign *= -1;
    b.className = "gsg " + (c.sign > 0 ? "p" : "m");
    b.textContent = c.sign > 0 ? "＋" : "−";
    const a = document.activeElement;
    if (!(a && a.dataset && a.dataset.g === gm.id && a.dataset.k === "gv")) {
      openRows.delete(gm.id);
      if (advance(gm)) return rGames();
    }
    return calcG();
  }
  if (act === "gfill" && gm) {
    if (!rowSt(gm).othersFilled) return;
    const ps = S.players,
      l = ps[ps.length - 1];
    const rest = ps.slice(0, -1).reduce((a, p) => a + gval(gm, p.id), 0);
    const v = Math.round(-rest * 10) / 10;
    const c = gcell(gm, l.id);
    delete c.auto;
    c.sign = v < 0 ? -1 : 1;
    c.v = String(Math.abs(v));
    openRows.delete(gm.id);
    advance(gm);
    return rGames();
  }
  if (act === "gdel" && gm) {
    const n = S.games.indexOf(gm) + 1;
    return guard(
      S.players.some((p) => gm.s[p.id]?.auto || has(gm.s[p.id]?.v)),
      `第${n}半荘に入力済みのスコアがあります。\n削除すると元に戻せません（履歴からは戻せます）。削除しますか？`,
      () => {
        S.games = S.games.filter((g) => g !== gm);
        rGames();
      },
      { title: "半荘の削除", ok: "削除する" },
    );
  }
  if (act === "sign") {
    const p = S.players[idx(b.dataset.id)];
    p.sign *= -1;
    b.className = "sign " + (p.sign > 0 ? "p" : "m");
    b.textContent = p.sign > 0 ? "＋" : "−";
    return calc();
  }
  if (act === "bulk") {
    const v = $("#exPayer").value;
    if (!v) return;
    S.exPayer = v;
    S.players.forEach((p) => (p.items || []).forEach((it) => (it.payer = v)));
    rExtras();
    return calc();
  }
  if (act === "addi") {
    S.players[idx(b.dataset.id)].items.push(newItem());
    rExtras();
    return calc();
  }
  if (act === "deli") {
    const p = S.players[idx(b.dataset.id)];
    const it = p.items.find((it) => it.id === b.dataset.i);
    return guard(
      it && (has(it.label) || has(it.amount)),
      "入力済みの明細を削除します。\n元に戻せません（履歴からは戻せます）。よろしいですか？",
      () => {
        p.items = p.items.filter((it) => it.id !== b.dataset.i);
        rExtras();
        calc();
      },
      { title: "明細の削除", ok: "削除する" },
    );
  }
  if (act === "full") {
    const id = b.dataset.id;
    return guard(
      S.players.some((p) => p.id !== id && has(p.paid)),
      "他の人に入力済みの立替額が消えます。\n全額をこの人の立替にしますか？",
      () => {
        S.players.forEach((p) => (p.paid = p.id === id ? String(num(S.fee) || "") : ""));
        rFees();
        calc();
      },
      { title: "立替額の上書き", ok: "全額にする" },
    );
  }
  if (act === "fill") {
    const ps = S.players,
      l = ps[ps.length - 1];
    if (!ps.slice(0, -1).every((p) => has(p.score))) return;
    const rest = ps.slice(0, -1).reduce((a, p) => a + p.sign * num(p.score), 0);
    const v = Math.round(-rest * 10) / 10;
    l.sign = v < 0 ? -1 : 1;
    l.score = String(Math.abs(v));
    rScores();
    return calc();
  }
});

// 起動
// ホーム画面のアイコンから開いたときは、保存されたURLに卓番号が付いていても最初の画面から始める
// （前回の卓が24時間以内なら、最初の画面に「続きから開く」を出す）
try {
  if (isStandalone() && !sessionStorage.getItem("mj-launched") && location.hash)
    history.replaceState(null, "", location.pathname + location.search);
  sessionStorage.setItem("mj-launched", "1");
} catch (e) {}
rMode();
route();

// 卓の上のバーの「☰ メニュー」：ガイドモード・操作方法・ご意見・実績に記録・履歴をまとめる
// byGuide：ガイドが開け閉めする（ガイドで開いたものだけ、ガイドが閉じる）
let rbByGuide = false;
function rbMenu(open, byGuide) {
  const m = $("#rbmenu"),
    b = $("#menubtn");
  if (!m) return;
  if (byGuide) {
    if (open) {
      if (m.hidden) rbByGuide = true;
    } else if (!rbByGuide) return;
    else rbByGuide = false;
  } else rbByGuide = false;
  m.hidden = !open;
  b.setAttribute("aria-expanded", open ? "true" : "false");
  b.classList.toggle("on", open);
}
document.addEventListener("click", (e) => {
  if (document.documentElement.classList.contains("guiding")) return;
  if (e.target.closest("#menubtn")) return rbMenu($("#rbmenu").hidden);
  // メニューの中のボタンを押したとき・メニューの外を押したときは閉じる
  if (!$("#rbmenu").hidden) rbMenu(false);
});
