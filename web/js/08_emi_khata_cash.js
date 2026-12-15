// ===== EMI (kisht), Roznamcha (cash book), tareeqa (payment method) =====
function addMonths(ymd, n) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  const t = new Date(y, m - 1 + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(d, last));
  return t.toLocaleDateString("en-CA");
}
function overdueTotals() {
  let amt = 0; const plans = {};
  S.installments.forEach(i => { const l = Math.max(0, N(i.amount) - N(i.paid)); if (l > 0 && i.due < today()) { amt += l; plans[i.saleId] = 1; } });
  return { amt: r2(amt), plans: Object.keys(plans).length };
}
// paise ka tareeqa poochna (payment ke saath save hota hai)
const PAY_IN = [["cash","Cash"],["jazz","JazzCash"],["easy","Easypaisa"],["raast","Raast"],["bank","Bank"],["card","Card/POS"]];
function askMethod() {
  const v = prompt("Paise kis tareeqe se aaye? (cash / jazz / easy / raast / bank / card)", "cash");
  if (v === null) return null;
  const k = String(v).trim().toLowerCase() || "cash";
  if (PAY_IN.some(x => x[0] === k)) return k;
  alert("Tareeqa galat hai. cash, jazz, easy, raast, bank ya card likhein.");
  return null;
}

// ----- EMI plans (installments se banta hai) -----
function emiPlans() {
  const by = {};
  S.installments.forEach(i => { const p = by[i.saleId] || (by[i.saleId] = { saleId: i.saleId, invNo: i.invNo, customerId: i.customerId, customerName: i.customerName || "", phone: i.phone || "", items: [] }); p.items.push(i); });
  return Object.values(by).map(p => {
    p.items.sort((a, b) => N(a.no) - N(b.no));
    p.items.forEach(i => { i.left = r2(Math.max(0, N(i.amount) - N(i.paid))); });
    p.left = r2(p.items.reduce((a, i) => a + i.left, 0));
    p.next = p.items.find(i => i.left > 0);
    p.overdue = p.items.filter(i => i.left > 0 && i.due < today());
    p.overAmt = r2(p.overdue.reduce((a, i) => a + i.left, 0));
    return p;
  }).sort((a, b) => (b.overAmt - a.overAmt) || a.customerName.localeCompare(b.customerName));
}
function emiRemindHref(p) {
  const shop = S.shop.name || "Shop";
  const pi = payInfoLines();
  const payTxt = pi.length ? " Payment ke liye: " + pi.join(", ") + "." : "";
  const msg = p.overAmt > 0
    ? `Assalam o alaikum ${p.customerName}. Aap ki kisht (${p.invNo}) ${p.overdue[0].due} se pending hai, Rs ${p.overAmt.toFixed(2)} baqi hain. Meherbani kar ke jald ada karein.${payTxt} - ${shop}`
    : `Assalam o alaikum ${p.customerName}. Aap ki kisht (${p.invNo}) ka baqi amount Rs ${p.left.toFixed(2)} hai${p.next ? `, agli kisht ${p.next.due} ko Rs ${p.next.left.toFixed(2)} hai` : ""}.${payTxt} - ${shop}`;
  return p.phone ? `https://wa.me/${p.phone}?text=${encodeURIComponent(msg)}` : "#";
}
function vEmi() {
  if (!can("emi")) return `<div class="card">EMI dekhne ki ijazat nahi.</div>`;
  const plans = emiPlans(), act = plans.filter(p => p.left > 0), od = overdueTotals();
  return `<div class="card"><b>EMI (kisht) summary</b>
    <p>Active plans: ${act.length} | Baqi kul: ${money(r2(act.reduce((a, p) => a + p.left, 0)))} | Overdue: <span class="${od.amt ? "low" : ""}">${money(od.amt)} (${od.plans} plan)</span> | Complete: ${plans.length - act.length}</p></div>
    <div class="card">${act.map(p => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(p.customerName)}</b> <span class="mut">${esc(p.phone)}</span></div>
      <div class="mut">${esc(p.invNo)} | ${p.items.filter(i => i.left <= 0).length}/${p.items.length} kisht paid | Baqi <b>${money(p.left)}</b></div>
      <div>Agli kisht: ${p.next ? `${esc(p.next.due)} ${money(p.next.left)}` : "-"} ${p.overAmt ? `<span class="low">Overdue ${money(p.overAmt)}</span>` : ""}</div>
      <div class="row" style="margin-top:6px"><button class="ghost" onclick="emiPay('${p.saleId}')">Payment</button>
        <button class="ghost" onclick="emiSchedule('${p.saleId}')">Schedule</button>
        <a href="${emiRemindHref(p)}" target="_blank"><button class="ghost">WhatsApp</button></a></div></div>`).join("") || `<p class="mut">Abhi koi active EMI plan nahi</p>`}</div>`;
}
function emiPay(saleId) {
  const p = emiPlans().find(x => x.saleId === saleId);
  if (!p || p.left <= 0) return;
  const amt = Math.min(r2(prompt(`${p.customerName} ki kisht payment (baqi ${money(p.left)}):`, p.next ? p.next.left : p.left) || 0), p.left);
  if (amt <= 0) return;
  const m = askMethod(); if (!m) return;
  const b = db.batch();
  let rest = amt;
  for (const i of p.items) {
    if (rest <= 0) break;
    if (i.left <= 0) continue;
    const pay = Math.min(i.left, rest);
    b.update(rf("installments", i.id), { paid: FV.increment(pay) });
    rest = r2(rest - pay);
  }
  if (p.customerId) b.update(rf("customers", p.customerId), { balance: FV.increment(-amt) });
  b.set(root().collection("payments").doc(), { date: today(), createdAt: nowS(), party: "customer", partyId: p.customerId, amount: amt, saleId, invNo: p.invNo, kind: "emi", m });
  b.commit().catch(e => alert(e.message));
  logAct("emi", `${p.customerName} kisht ${money(amt)} (${m}) ${p.invNo}`, saleId);
}
function emiSchedule(saleId) {
  const p = emiPlans().find(x => x.saleId === saleId);
  if (!p) return;
  showModal(`<b>${esc(p.customerName)} | ${esc(p.invNo)}</b><table><tr><th>#</th><th>Due</th><th>Kisht</th><th>Paid</th><th>Baqi</th></tr>${p.items.map(i => `<tr><td>${i.no}</td><td class="${i.left > 0 && i.due < today() ? "low" : ""}">${esc(i.due)}</td><td>${money(i.amount)}</td><td>${money(i.paid)}</td><td>${money(i.left)}</td></tr>`).join("")}</table>`);
}

// ----- Roznamcha: cash entries. inR(date) se filter; din ke liye cashEntries(d) -----
// IN = paisa aaya, OUT = paisa gaya. m = tareeqa (cash ya digital)
function cashEntries(d) { return cashEntriesIn(x => x === d); }
function cashEntriesIn(inR) {
  const inE = [], outE = [];
  S.sales.filter(s => inR(s.date)).forEach(s => {
    if (!Array.isArray(s.payments)) { if (N(s.paid) > 0) inE.push({ t: s.createdAt, what: `Bikri ${s.invNo}`, amt: N(s.paid), m: "cash" }); return; }
    s.payments.filter(p => MONEY_M.includes(p.m)).forEach(p => inE.push({ t: s.createdAt, what: `Bikri ${s.invNo}`, amt: N(p.a), m: p.m }));
    if (N(s.change) > 0) outE.push({ t: s.createdAt, what: `Wapas (change) ${s.invNo}`, amt: N(s.change), m: "cash" });
  });
  S.payments.filter(p => inR(p.date)).forEach(p => {
    const m = p.m || "cash";
    if (p.party === "customer") inE.push({ t: p.createdAt, what: `Customer wasooli${p.invNo ? " " + p.invNo : ""}`, amt: N(p.amount), m });
    else outE.push({ t: p.createdAt, what: "Supplier payment", amt: N(p.amount), m });
  });
  S.purchases.filter(p => inR(p.date) && N(p.paid) > 0).forEach(p => outE.push({ t: p.createdAt, what: `Kharid ${p.supplierName || ""}`.trim(), amt: N(p.paid), m: "cash" }));
  S.expenses.filter(e => inR(e.date)).forEach(e => outE.push({ t: e.createdAt, what: `Expense: ${e.category}${e.note ? " - " + e.note : ""}`, amt: N(e.amount), m: "cash" }));
  S.returns.filter(r => inR(r.date) && N(r.cashOut) > 0).forEach(r => outE.push({ t: r.createdAt, what: `Wapsi refund ${r.invNo || ""}`, amt: N(r.cashOut), m: "cash" }));
  S.supRets.filter(r => inR(r.date) && r.mode === "cash").forEach(r => inE.push({ t: r.createdAt, what: `Supplier wapsi (cash) ${r.supplierName || ""}`, amt: N(r.amount), m: "cash" }));
  S.repairs.filter(r => inR(r.date) && N(r.advance) > 0).forEach(r => inE.push({ t: r.createdAt, what: `Repair advance ${r.no || ""}`, amt: N(r.advance), m: "cash" }));
  S.giftcards.forEach(g => (g.topups || []).filter(t => inR(t.date)).forEach(t => inE.push({ t: t.at, what: "Gift card top-up " + g.code, amt: N(t.amt), m: t.m || "cash" })));
  S.giftcards.filter(g => inR(g.issued) && N(g.amount) > 0).forEach(g => inE.push({ t: g.createdAt, what: `Gift card bika ${g.code}`, amt: N(g.amount), m: g.method || "cash" }));
  S.payroll.filter(p => inR(p.date)).forEach(p => outE.push({ t: p.createdAt, what: `${p.type === "advance" ? "Advance" : "Tankhwah"}: ${p.empName || ""}`, amt: N(p.amount), m: "cash" }));
  return { inE, outE };
}
function vCash() {
  if (!can("cash")) return `<div class="card">Roznamcha dekhne ki ijazat nahi.</div>`;
  const d = VS.cd || today();
  const { inE, outE } = cashEntries(d);
  const sum = (a, f) => r2(a.filter(f).reduce((x, e) => x + e.amt, 0));
  const cIn = sum(inE, e => e.m === "cash"), dIn = sum(inE, e => e.m !== "cash");
  const cOut = sum(outE, e => e.m === "cash"), dOut = sum(outE, e => e.m !== "cash");
  const all = [...inE.map(e => ({ k: "IN", ...e })), ...outE.map(e => ({ k: "OUT", ...e }))].sort((a, b) => (tsKey(a.t) > tsKey(b.t) ? 1 : -1));
  return `<div class="card"><div class="row"><input id="cd" type="date" value="${d}" onchange="VS.cd=this.value;render()"></div></div>
    <div class="card"><p><b>Cash (drawer):</b> in ${money(cIn)} | out ${money(cOut)} | <b>Drawer mein hona chahiye: ${money(r2(cIn - cOut))}</b></p>
      <p class="mut">Digital (JazzCash, Easypaisa, Raast, bank, card): in ${money(dIn)} | out ${money(dOut)} | net ${money(r2(dIn - dOut))}</p></div>
    <div class="card"><table><tr><th>Waqt</th><th></th><th>Detail</th><th>Tareeqa</th><th>Rakam</th></tr>${all.map(e => `<tr><td>${esc(e.t || "")}</td><td>${e.k}</td><td>${esc(e.what)}</td><td>${esc(METHOD_LABEL[e.m] || e.m)}</td><td>${money(e.amt)}</td></tr>`).join("") || `<tr><td class="mut" colspan="5">Is din ka entry nahi</td></tr>`}</table></div>`;
}
