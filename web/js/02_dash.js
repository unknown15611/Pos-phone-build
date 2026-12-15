// ===== dashboard helpers =====
function tsKey(s) { const [d = "", t = ""] = String(s || "").split(" "); const p = d.split("/"); return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]} ${t}` : String(s || ""); }
// accessories jin ka stock is branch mein low threshold se kam ya barabar hai
function lowStockList() {
  const br = devBranch();
  return S.products.filter(p => p.kind !== "phone" && bqty(p, br) <= N(p.low));
}
function dashHtml() {
  const t = today();
  const ts = S.sales.filter(s => s.date === t);
  const todayTot = r2(ts.reduce((a, s) => a + N(s.total), 0));
  const cashIn = r2(ts.reduce((a, s) => a + saleMoneyIn(s), 0) + S.payments.filter(p => p.party === "customer" && p.date === t).reduce((a, p) => a + N(p.amount), 0));
  const udhaar = r2(S.customers.reduce((a, c) => a + Math.max(0, N(c.balance)), 0));
  const od = overdueTotals();
  const low = lowStockList();
  const openRep = S.repairs.filter(r => r.status !== "delivered").length;
  const bk = lsGet("pos_bk_" + (currentProfile ? currentProfile.id : "x"), "");
  const old = !bk || (Date.now() - new Date(bk).getTime()) > 7 * 864e5;
  return `<div class="card"><b>Aaj ka hisaab (${t})</b>
    <p>Bikri: <b>${money(todayTot)}</b> (${ts.length} bills) | Wasooli: <b>${money(cashIn)}</b> | Udhaar baqi: <b>${money(udhaar)}</b> | EMI overdue: <span class="${od.amt ? "low" : ""}">${money(od.amt)}</span></p>
    <p>Low stock: <span class="${low.length ? "low" : ""}">${low.length}</span> | Reminders: ${remindersCount()} | Hold bills: ${S.holds.length} | Khuli repairs: ${openRep}</p>
    ${low.length ? `<p class="mut">Low stock: ${low.slice(0, 8).map(p => esc(pname(p)) + " (" + bqty(p, devBranch()) + ")").join(", ")}</p>` : ""}
    ${old ? `<p class="low">Backup 7 din se purana hai ya kabhi nahi hua. Settings mein backup karein.</p>` : ""}
    ${clockCardHtml()}</div>`;
}
