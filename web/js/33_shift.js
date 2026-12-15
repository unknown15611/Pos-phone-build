// ===== CASH COUNT (SHIFT): shift khol kar drawer ka cash ginte hain. Shift band karte waqt ginti ko expected se milaya jata hai:
// Matches / Zyada / Kam. Settings mein "Chalu rakhein" se pura feature band ho sakta hai (shop.shiftOn === false).
// Expected = shuru ka cash + shift ke dauran cash bikri - cash kharch (Roznamcha wale hisaab se).
// Hardware drawer (drawerAuto, 22_hw.js) alag hai aur waisa hi chalta hai.

const SH_DENOMS = [5000, 1000, 500, 100, 50, 20, 10];
const shiftOn = () => !!S.shop && S.shop.shiftOn !== false;
const shGetOpen = () => (S.shifts || []).find(s => s.status === "open") || null;

function shCountHtml(prefix) {
  return `<table>${SH_DENOMS.map(d => `<tr><td>Rs ${d} ke notes</td><td><input type="number" min="0" id="${prefix}${d}" value="0" style="max-width:90px" oninput="shTotal('${prefix}')"></td></tr>`).join("")}</table>
    <table><tr><td>Sikkay / baqi (Rs)</td><td><input type="number" min="0" id="${prefix}coin" value="0" style="max-width:90px" oninput="shTotal('${prefix}')"></td></tr></table>
    <p>Total: <b id="${prefix}tot">${money(0)}</b></p>`;
}
function shCount(prefix) { return r2(SH_DENOMS.reduce((a, d) => a + d * N(($("#" + prefix + d) || {}).value), 0) + N(($("#" + prefix + "coin") || {}).value)); }
function shCountObj(prefix) { const o = {}; SH_DENOMS.forEach(d => { o[d] = N(($("#" + prefix + d) || {}).value); }); o.coin = N((($("#" + prefix + "coin") || {}).value)); return o; }
function shTotal(prefix) { const el = document.getElementById(prefix + "tot"); if (el) el.textContent = money(shCount(prefix)); }

// Shift ke dauran cash ka hisaab (Roznamcha ke entries se, sirf shift ke waqt ke baad)
function shExpected(sh) {
  const { inE, outE } = cashEntriesIn(x => x >= sh.openDay);
  const after = e => tsKey(e.t) >= tsKey(sh.openedAt);
  const cIn = inE.filter(e => e.m === "cash" && after(e)).reduce((a, e) => a + N(e.amt), 0);
  const cOut = outE.filter(e => e.m === "cash" && after(e)).reduce((a, e) => a + N(e.amt), 0);
  // locker: drawer se locker mein dala = drawer kam; locker se drawer mein wapas = drawer zyada
  const lk = (S.locker || []).filter(m => tsKey(m.at) >= tsKey(sh.openedAt));
  const lkIn = lk.filter(m => m.type === "in").reduce((a, m) => a + N(m.amount), 0);
  const lkBack = lk.filter(m => m.type === "out" && m.toDrawer).reduce((a, m) => a + N(m.amount), 0);
  return r2(N(sh.opening) + cIn - cOut - lkIn + lkBack);
}
function shDiffText(diff) { return diff === 0 ? "Matches" : (diff > 0 ? "Zyada " + money(diff) : "Kam " + money(-diff)); }

function shHistoryHtml() {
  const closed = (S.shifts || []).filter(s => s.status === "closed").sort((a, b) => (tsKey(b.closedAt) > tsKey(a.closedAt) ? 1 : -1)).slice(0, 5);
  if (!closed.length) return "";
  return `<div class="card"><b>Pichle shifts</b><table>${closed.map(s => `<tr><td>${esc(s.openedAt || "")} → ${esc(s.closedAt || "")}<div class="mut">${esc(s.closedBy || "")}</div></td>
    <td>Expected ${money(s.expected)}<br>Ginti ${money(s.counted)}</td><td>${s.diff === 0 ? '<span class="pill">Matches</span>' : esc(shDiffText(s.diff))}</td></tr>`).join("")}</table></div>`;
}

// Sale screen ka card
function shiftCardHtml() {
  if (!shiftOn() || !can("sale")) return "";
  const open = shGetOpen();
  if (!open) {
    return `<div class="card"><b>Cash drawer: shift kholein</b>
      <p class="mut">Shift shuru karne par drawer mein jitna cash hai, wo ginein.</p>${shCountHtml("sho")}
      <div class="row"><button onclick="shOpen()">Shift kholein</button></div></div>` + shHistoryHtml();
  }
  const exp = shExpected(open);
  return `<div class="card"><b>Cash drawer: shift khula hai</b>
    <p class="mut">${esc(open.openedBy || "")} · ${esc(open.openedAt || "")} se · shuru ka cash: ${money(open.opening)}</p>
    <p>Abhi drawer mein hona chahiye: <b>${money(exp)}</b></p>
    <details><summary>Shift band karein (cash ginein)</summary>${shCountHtml("shc")}
      <div class="row"><button onclick="shClose('${open.id}')">Band karein aur milayein</button></div></details></div>` + shHistoryHtml();
}

async function shOpen() {
  if (shGetOpen()) return alert("Shift pehle se khula hai.");
  const amt = shCount("sho");
  if (!confirm(`Shift kholen? Shuru ka cash: ${money(amt)}`)) return;
  try {
    await root().collection("shifts").add({ status: "open", openDay: today(), openedAt: nowS(), openedBy: ACC ? ACC.email : "", opening: amt, openCount: shCountObj("sho"), createdAt: nowS() });
  } catch (e) { alert(e.message); }
}

async function shClose(id) {
  const sh = (S.shifts || []).find(x => x.id === id);
  if (!sh || sh.status !== "open") return alert("Ye shift khula nahi hai.");
  const counted = shCount("shc");
  const expected = shExpected(sh);
  const diff = r2(counted - expected);
  if (!confirm(`Cash ginti: ${money(counted)}\nExpected: ${money(expected)}\n${shDiffText(diff)}\n\nShift band karein?`)) return;
  try {
    await rf("shifts", id).update({ status: "closed", closedAt: nowS(), closedBy: ACC ? ACC.email : "", counted, expected, diff, closeCount: shCountObj("shc") });
  } catch (e) { alert(e.message); }
}

// Settings card: on/off (owner aur manager, cash right wale)
function shSetHtml() {
  if (!can("cash")) return "";
  return `<div class="card"><b>Cash drawer aur shift ginti</b>
    <p class="mut">Band karne par Sale screen se shift ka card chhup jata hai. Pichle shifts ka record rehta hai.</p>
    <label><input type="checkbox" ${shiftOn() ? "checked" : ""} onchange="shSetOn(this.checked)"> Chalu rakhein</label></div>`;
}
function shSetOn(v) { root().update({ shiftOn: !!v }).catch(e => alert(e.message)); }

// ===== LOCKER (safe): drawer se paisa locker mein (dala) aur locker se nikala, wajah ke saath. Shift ki expected drawer cash par asar.
function lockerRows() { return (S.locker || []).slice().sort((a, b) => (tsKey(b.at) > tsKey(a.at) ? 1 : -1)); }
function lockerBal() { return r2((S.locker || []).reduce((a, m) => a + (m.type === "in" ? N(m.amount) : -N(m.amount)), 0)); }
function lockerCardHtml() {
  if (!shiftOn() || !can("sale")) return "";
  const rows = lockerRows();
  const dala = r2(rows.filter(m => m.type === "in").reduce((a, m) => a + N(m.amount), 0));
  const nikala = r2(rows.filter(m => m.type === "out").reduce((a, m) => a + N(m.amount), 0));
  return `<div class="card"><b>Locker (safe)</b>
    <p>Abhi locker mein: <b>${money(lockerBal())}</b> · Total dala: ${money(dala)} · Total nikala: ${money(nikala)}</p>
    <div class="row"><input type="number" min="0" id="lkAmt" placeholder="Rakam" style="max-width:120px"><input id="lkWhy" class="w" placeholder="Wajah (kyun)"></div>
    <div class="row" style="margin-top:6px"><label><input type="checkbox" id="lkDrawer" checked> Nikala to drawer mein wapas</label></div>
    <div class="row" style="margin-top:6px"><button onclick="lockerAdd('in')">Locker mein dala</button><button class="ghost" onclick="lockerAdd('out')">Locker se nikala</button></div>
    <table style="margin-top:8px">${rows.slice(0, 20).map(m => `<tr><td>${esc(m.at || "")}<div class="mut">${esc(m.by || "")}</div></td><td>${m.type === "in" ? "Dala" : "Nikala"}${m.type === "out" && m.toDrawer ? " (drawer mein)" : ""}<div class="mut">${esc(m.reason || "-")}</div></td><td>${money(m.amount)}</td></tr>`).join("") || `<tr><td class="mut">Abhi koi entry nahi</td></tr>`}</table></div>`;
}
async function lockerAdd(type) {
  const amt = r2(N(($("#lkAmt") || {}).value));
  const why = (($("#lkWhy") || {}).value || "").trim();
  if (!(amt > 0)) return alert("Rakam likhein.");
  if (type === "out" && !why) return alert("Locker se nikalne ki wajah (kyun) likhna zaroori hai.");
  if (type === "out" && lockerBal() < amt) return alert("Locker mein itna cash nahi hai. Balance: " + money(lockerBal()));
  const toDrawer = type === "out" && !!(($("#lkDrawer") || {}).checked);
  try { await root().collection("locker").add({ type, amount: amt, reason: why, toDrawer, by: ACC ? ACC.email : "", at: nowS(), day: today() }); }
  catch (e) { alert(e.message); }
}
