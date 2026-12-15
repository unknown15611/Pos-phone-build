// ===== REPORTS: Buy/Sell (vRep) aur P&L + cash flow (vPnl) =====
// ek hi jagah se hisaab: bikri - wapsi, cost, expenses, tankhwah, cash flow, snapshot
function periodSums(f, t) {
  const inR = d => (d || "") >= f && (d || "") <= t;
  const sal = S.sales.filter(s => inR(s.date)), ret = S.returns.filter(r => inR(r.date));
  const pur = S.purchases.filter(p => inR(p.date)), exp = S.expenses.filter(e => inR(e.date)), pay = S.payroll.filter(p => inR(p.date));
  const sum = (arr, fn) => r2(arr.reduce((a, x) => a + N(fn(x)), 0));
  const x = {};
  x.bills = sal.length; x.purBills = pur.length; x.retCount = ret.length;
  x.salesEx = sum(sal, s => N(s.subtotal) - N(s.discount));
  x.salesTax = sum(sal, s => s.tax);
  x.salesTot = sum(sal, s => s.total);
  x.retEx = sum(ret, r => r.exAmount);
  x.retTot = sum(ret, r => r.amount);
  x.netSales = r2(x.salesEx - x.retEx);
  x.cogs = r2(sum(sal, s => (s.items || []).reduce((a, i) => a + N(i.qty) * N(i.cost), 0)) - sum(ret, r => r.cost));
  x.gross = r2(x.netSales - x.cogs);
  x.expenses = sum(exp, e => e.amount);
  x.payroll = sum(pay, p => p.amount);
  x.net = r2(x.gross - x.expenses - x.payroll);
  x.purTotal = sum(pur, p => p.total);
  x.inputTax = sum(pur, p => p.tax);
  x.purPaid = sum(pur, p => p.paid);
  // cash flow (roznamcha ke entries se)
  const ce = cashEntriesIn(inR);
  const tot = (arr, pred) => r2(arr.filter(pred).reduce((a, e) => a + e.amt, 0));
  x.cIn = tot(ce.inE, e => e.m === "cash"); x.cOut = tot(ce.outE, e => e.m === "cash");
  x.dIn = tot(ce.inE, e => e.m !== "cash"); x.dOut = tot(ce.outE, e => e.m !== "cash");
  // abhi ki position (snapshot, date ke bagair)
  x.recv = r2(S.customers.reduce((a, c) => a + Math.max(0, N(c.balance)), 0));
  x.payable = r2(S.suppliers.reduce((a, s) => a + Math.max(0, N(s.balance)), 0));
  x.stockPh = r2(S.units.filter(u => u.status === "in_stock").reduce((a, u) => a + N(u.cost), 0));
  x.stockAc = r2(S.products.filter(p => p.kind !== "phone").reduce((a, p) => a + N(p.qty) * N(p.avgCost), 0));
  x.gift = r2(S.giftcards.reduce((a, g) => a + N(g.balance), 0));
  return x;
}
function vRep() {
  if (!can("rep")) return `<div class="card">Buy/Sell report dekhne ki ijazat nahi.</div>`;
  const f = VS.rf, t = VS.rt, x = periodSums(f, t);
  const sal = S.sales.filter(s => (s.date || "") >= f && (s.date || "") <= t);
  const models = {};
  sal.forEach(s => (s.items || []).forEach(i => { const m = models[i.name] || (models[i.name] = { q: 0, v: 0, c: 0 }); m.q += N(i.qty); m.v += N(i.qty) * N(i.price); m.c += N(i.qty) * N(i.cost); }));
  return `<div class="card"><div class="row"><input id="rf" type="date" value="${f}" onchange="VS.rf=this.value;render()"><input id="rt" type="date" value="${t}" onchange="VS.rt=this.value;render()"></div></div>
    <div class="card"><b>KHARID (buying)</b><p>Bills ${x.purBills} | Value ${money(x.purTotal)} | Input tax ${money(x.inputTax)} | Paid ${money(x.purPaid)}</p></div>
    <div class="card"><b>BIKRI (selling)</b><p>Bills ${x.bills} | Sales (ex-tax, discount ke baad) ${money(x.salesEx)} | Tax ${money(x.salesTax)} | Total ${money(x.salesTot)}</p>
      <p>Wapsi: ${x.retCount} | Wapsi ki rakam ${money(x.retTot)} (ex-tax ${money(x.retEx)})</p>
      <p>Net bikri ${money(x.netSales)} | Cost of goods ${money(x.cogs)} | Gross profit <b>${money(x.gross)}</b></p>
      <p>Expenses ${money(x.expenses)} | Tankhwah/advance ${money(x.payroll)} | <b>NET PROFIT (approx): ${money(x.net)}</b></p></div>
    <div class="card"><b>Model wise</b><table><tr><th>Model</th><th>Qty</th><th>Sale</th><th>Profit</th></tr>
      ${Object.entries(models).sort((a, b) => (b[1].v - b[1].c) - (a[1].v - a[1].c)).map(([k, m]) => `<tr><td>${esc(k)}</td><td>${m.q}</td><td>${money(m.v)}</td><td>${money(m.v - m.c)}</td></tr>`).join("") || `<tr><td class="mut" colspan="4">Is range mein sale nahi</td></tr>`}</table></div>
    <div class="card"><b>Stock value (abhi)</b><p>Phones (cost): ${money(x.stockPh)} | Accessories (cost): ${money(x.stockAc)}</p></div>`;
}
function pnlRange(k) {
  const now = today();
  if (k === "day") { VS.pf = now; VS.pt = now; }
  else if (k === "month") { VS.pf = now.slice(0, 8) + "01"; VS.pt = now; }
  else { VS.pf = now.slice(0, 4) + "-01-01"; VS.pt = now; }
  render();
}
function vPnl() {
  if (!can("pnl")) return `<div class="card">P&L dekhne ki ijazat nahi.</div>`;
  const f = VS.pf, t = VS.pt, x = periodSums(f, t);
  const cls = v => (v < 0 ? "low" : "good");
  return `<div class="card"><div class="row"><input id="pf" type="date" value="${f}" onchange="VS.pf=this.value;render()"><input id="pt" type="date" value="${t}" onchange="VS.pt=this.value;render()"></div>
    <div class="row" style="margin-top:8px"><button class="ghost" onclick="pnlRange('day')">Aaj</button><button class="ghost" onclick="pnlRange('month')">Is mahine</button><button class="ghost" onclick="pnlRange('year')">Is saal</button></div></div>
    <div class="card"><b>Profit & Loss (${esc(f)} se ${esc(t)})</b><table>
      <tr><td>Bikri (ex-tax, discount ke baad)</td><td>${money(x.salesEx)}</td></tr>
      <tr><td>Wapsi (returns, ex-tax)</td><td>- ${money(x.retEx)}</td></tr>
      <tr><th>Net bikri</th><th>${money(x.netSales)}</th></tr>
      <tr><td>Cost of goods (bika hua maal)</td><td>- ${money(x.cogs)}</td></tr>
      <tr><th>Gross profit</th><th class="${cls(x.gross)}">${money(x.gross)}</th></tr>
      <tr><td>Expenses</td><td>- ${money(x.expenses)}</td></tr>
      <tr><td>Tankhwah aur advance (cash basis)</td><td>- ${money(x.payroll)}</td></tr>
      <tr><th>NET PROFIT (approx)</th><th class="${cls(x.net)}">${money(x.net)}</th></tr></table>
      <p class="mut">Sales tax (${money(x.salesTax)}) aur input tax (${money(x.inputTax)}) profit mein shamil nahi. Repair ki labour bikri mein shamil hai.</p></div>
    <div class="card"><b>Cash flow (${esc(f)} se ${esc(t)})</b><table>
      <tr><td>Cash in</td><td>${money(x.cIn)}</td></tr>
      <tr><td>Cash out</td><td>- ${money(x.cOut)}</td></tr>
      <tr><th>Cash net</th><th>${money(r2(x.cIn - x.cOut))}</th></tr>
      <tr><td>Digital in (JazzCash, Easypaisa, Raast, bank, card)</td><td>${money(x.dIn)}</td></tr>
      <tr><td>Digital out</td><td>- ${money(x.dOut)}</td></tr>
      <tr><th>Total net cash</th><th>${money(r2(x.cIn - x.cOut + x.dIn - x.dOut))}</th></tr></table></div>
    <div class="card"><b>Abhi ki position</b><table>
      <tr><td>Customers ka udhaar (hum ko milna)</td><td>${money(x.recv)}</td></tr>
      <tr><td>Suppliers ka hisaab (hum ne dena)</td><td>${money(x.payable)}</td></tr>
      <tr><td>Stock value: phones (cost)</td><td>${money(x.stockPh)}</td></tr>
      <tr><td>Stock value: accessories (cost)</td><td>${money(x.stockAc)}</td></tr>
      <tr><td>Gift card balance (customers ki amanat)</td><td>${money(x.gift)}</td></tr></table></div>`;
}
