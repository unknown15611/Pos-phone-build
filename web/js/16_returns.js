// ===== BILLS: bill list, search, wapsi (return) aur exchange =====
// Exchange = wapsi credit mein + nayi sale mein "advance" se payment
let retDraft = null, lastRet = null;
function billRowsHtml(list) {
  return `<tr><th>Bill</th><th>Tareekh</th><th>Customer</th><th>Total</th><th></th></tr>` + list.map(s => `<tr>
    <td>${esc(s.invNo)}<div class="mut">${esc(s.kind === "emi" ? "EMI" : (s.kind === "udhaar" ? "Udhaar" : "Cash"))}${s.status ? " | " + esc(s.status) : ""}</div></td>
    <td>${esc(s.date || "")}</td><td>${esc(s.customerName || s.phone || "-")}</td>
    <td>${money(s.total)}${N(s.refunded) ? `<div class="mut">wapas ${money(s.refunded)}</div>` : ""}</td>
    <td><div class="row"><button class="ghost" onclick="billOpen('${s.id}')">Dekhein</button>${can("ret") && s.kind !== "emi" && s.status !== "returned" ? `<button class="ghost" onclick="openReturn('${s.id}')">Wapsi / exchange</button>` : ""}</div></td></tr>`).join("")
    || `<tr><td class="mut" colspan="5">Koi bill nahi</td></tr>`;
}
function billList(q) {
  const t = String(q || "").trim().toLowerCase();
  return S.sales.filter(s => !t || [s.invNo, s.phone, s.customerName, ...(s.items || []).map(i => `${i.imei} ${i.name} ${i.itemNo || ""}`)]
      .some(v => String(v || "").toLowerCase().includes(t)))
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, 150);
}
function vBills() {
  if (!can("bills")) return `<div class="card">Bills dekhne ki ijazat nahi.</div>`;
  const rets = S.returns.slice().sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, 30);
  return `<div class="card"><div class="row"><input id="bq" class="w" placeholder="Bill no / phone / naam / IMEI" oninput="billFilter(this.value)"></div></div>
    <div class="card"><table id="billTbl">${billRowsHtml(billList(""))}</table></div>
    <div class="card"><b>Wapsi (recent)</b><table>${rets.map(r => `<tr><td>${esc(r.date || "")} ${esc(r.invNo || "")} ${esc(r.customerName || "")}<div class="mut">${(r.items || []).length} items | ${r.mode === "credit" ? "credit" : "cash wapas"}</div></td><td>${money(r.amount)}</td></tr>`).join("") || `<tr><td class="mut">Koi wapsi nahi</td></tr>`}</table></div>`;
}
function billFilter(q) { const el = document.getElementById("billTbl"); if (el) el.innerHTML = billRowsHtml(billList(q)); }
function billOpen(sid) { const s = S.sales.find(x => x.id === sid); if (s) showModal(billHtml(s)); }

// wapsi ka hisaab: ratio = total / subtotal (discount + tax ka hissa), ex-tax alag
function retCalc(s, qty) {
  const sub = N(s.subtotal ?? s.sub), ratio = sub > 0 ? N(s.total) / sub : 1, rate = N(s.taxRate);
  const lines = []; let amount = 0, cost = 0;
  Object.keys(qty || {}).forEach(k => {
    const idx = Number(k), q = N(qty[k]), it = (s.items || [])[idx];
    if (!it || q <= 0) return;
    const a = r2(q * N(it.price) * ratio);
    lines.push({ idx, kind: it.kind, name: it.name, imei: it.imei || "", productId: it.productId || "", qty: q, amount: a, cost: r2(q * N(it.cost)) });
    amount += a; cost += q * N(it.cost);
  });
  amount = r2(amount);
  return { lines, amount, exAmount: r2(amount * 100 / (100 + rate)), cost: r2(cost) };
}
function openReturn(sid) {
  if (!can("ret")) return;
  const s = S.sales.find(x => x.id === sid); if (!s) return;
  if (s.kind === "emi") return alert("EMI bill ki wapsi app mein nahi. Manual settle karein.");
  retDraft = { saleId: sid, qty: {}, mode: "cash" };
  const rows = (s.items || []).map((it, idx) => {
    const left = Math.max(0, N(it.qty) - N(it.ret));
    if (!left) return `<tr><td>${esc(it.name)}</td><td class="mut" colspan="2">wapas ho chuka</td></tr>`;
    if (it.kind === "unit") return `<tr><td>${esc(it.name)}<div class="mut">${esc(it.imei)} ${esc(it.itemNo || "")}</div></td>
      <td><input type="checkbox" onchange="retSet(${idx},this.checked?1:0)"></td><td>${money(it.price)}</td></tr>`;
    return `<tr><td>${esc(it.name)}<div class="mut">bika ${it.qty}, wapas ${N(it.ret)}</div></td>
      <td><input type="number" min="0" max="${left}" value="0" oninput="retSet(${idx},this.value)" style="max-width:90px"></td><td>${money(it.price)}</td></tr>`;
  }).join("");
  showModal(`<b>Wapsi / exchange: ${esc(s.invNo)}</b><table>${rows}</table>
    <div class="row" style="margin-top:8px"><select id="retMode" onchange="retDraft.mode=this.value;retSum()">
      <option value="cash">Cash wapas (refund)</option><option value="credit">Credit (agli khareed mein)</option></select></div>
    <div id="retSum" style="margin-top:8px"></div>
    <div class="row" style="margin-top:10px"><button id="retBtn" onclick="commitReturn()" disabled>Wapsi save</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
  retSum();
}
function retSet(idx, v) {
  const s = S.sales.find(x => x.id === retDraft.saleId); if (!s) return;
  const left = Math.max(0, N(s.items[idx].qty) - N(s.items[idx].ret));
  const q = Math.max(0, Math.min(left, parseInt(v, 10) || 0));
  if (q) retDraft.qty[idx] = q; else delete retDraft.qty[idx];
  retSum();
}
function retSum() {
  const s = S.sales.find(x => x.id === retDraft.saleId); if (!s) return;
  const c = retCalc(s, retDraft.qty), cust = s.customerId ? S.customers.find(x => x.id === s.customerId) : null;
  const el = document.getElementById("retSum");
  if (el) el.innerHTML = `Wapsi rakam: <b>${money(c.amount)}</b>` + (N(s.balance) > 0 ? ` | is bill ka udhaar pehle kam hoga` : "") +
    `<p class="mut">${retDraft.mode === "credit" ? (cust ? "Credit customer ke khate mein jayega; agli sale mein advance ke tor par use hoga." : "Credit ke liye bill par customer hona chahiye.") : "Cash drawer se wapas jayega (udhaar ho to pehle wo kam hoga)."}</p>`;
  const btn = document.getElementById("retBtn");
  if (btn) btn.disabled = !c.lines.length || (retDraft.mode === "credit" && !cust);
}
function commitReturn() {
  const s = S.sales.find(x => x.id === retDraft.saleId); if (!s) return;
  const c = retCalc(s, retDraft.qty);
  if (!c.lines.length) return alert("Koi item chunein.");
  const mode = retDraft.mode === "credit" ? "credit" : "cash";
  const cust = s.customerId ? S.customers.find(x => x.id === s.customerId) : null;
  if (mode === "credit" && !cust) return alert("Credit ke liye bill par customer chahiye.");
  let balanceCut = 0, cashOut = 0;
  if (mode === "credit") balanceCut = c.amount;
  else { balanceCut = Math.min(c.amount, Math.max(0, N(cust && cust.balance)), N(s.balance)); cashOut = r2(c.amount - balanceCut); }
  const br = s.branch || devBranch(), b = db.batch(), accAgg = {};
  c.lines.forEach(l => {
    if (l.kind === "unit") {
      const u = S.units.find(x => x.id === l.imei);
      b.update(rf("units", l.imei), { status: "in_stock", saleId: "", soldAt: "", warrantyEnd: "", branch: br,
        hist: [...((u && u.hist) || []), { at: nowS(), t: `Wapsi (${s.invNo}) - stock mein` }] });
    } else if (l.productId) accAgg[l.productId] = (accAgg[l.productId] || 0) + l.qty;
  });
  for (const pid in accAgg) { const p = S.products.find(x => x.id === pid); if (p) qtyDelta(b, p, br, accAgg[pid]); }
  const ptsBack = s.total > 0 ? Math.min(N(s.pointsEarned), Math.round(N(s.pointsEarned) * c.amount / N(s.total))) : 0;
  const items = (s.items || []).map((it, idx) => ({ ...it, ret: N(it.ret) + N(retDraft.qty[idx]) }));
  const allBack = items.every(it => N(it.ret) >= N(it.qty));
  b.update(rf("sales", s.id), { items, status: allBack ? "returned" : "partial", refunded: FV.increment(c.amount) });
  const ret = { invNo: s.invNo, saleId: s.id, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", branch: br, custId: s.customerId || "",
    customerName: s.customerName || "", items: c.lines.map(({ idx, ...x }) => x), amount: c.amount, exAmount: c.exAmount, cost: c.cost, mode, cashOut, balanceCut, ptsBack };
  b.set(root().collection("returns").doc(), ret);
  if (cust && (balanceCut || ptsBack)) {
    const inc = {};
    if (balanceCut) inc.balance = FV.increment(-balanceCut);
    if (ptsBack) inc.points = FV.increment(-ptsBack);
    b.update(rf("customers", cust.id), inc);
  }
  b.commit().catch(e => alert("Save error: " + e.message));
  logAct("ret", `Wapsi ${s.invNo} ${money(c.amount)} (${mode})`, s.id);
  lastRet = ret; retDraft = null;
  showModal(`<b>Wapsi save: ${esc(s.invNo)}</b>
    <p>Wapsi ${money(c.amount)} | ${mode === "credit" ? "customer ke credit mein gaya" : `cash wapas ${money(cashOut)}${balanceCut ? ` | udhaar mein ${money(balanceCut)} kam` : ""}`}${ptsBack ? ` | points wapas ${ptsBack}` : ""}</p>
    <div class="row"><button class="ghost" onclick="retPrint()">Print slip</button><button onclick="closeModal()">Theek</button></div>`);
}
function retPrint() {
  const r = lastRet; if (!r) return;
  const R = (a, b) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const html = `<div class="rcpt p80"><div class="c"><b>${esc(S.shop.name || "Shop")}</b></div><hr>
    ${R("Wapsi slip", r.invNo)}${R("Tareekh", r.date)}${r.customerName ? R("Customer", r.customerName) : ""}<hr>
    ${(r.items || []).map(i => `<div>${esc(i.name)}${i.imei ? " [" + esc(i.imei) + "]" : ""}</div>${R(`${i.qty} wapas`, money(i.amount).replace("Rs. ", ""))}`).join("")}
    <hr>${R("Wapsi kul", money(r.amount).replace("Rs. ", ""))}
    ${r.mode === "credit" ? `<div>Credit customer ke khate mein.</div>` : R("Cash wapas", money(r.cashOut).replace("Rs. ", ""))}
    ${N(r.balanceCut) && r.mode !== "credit" ? R("Udhaar kam", money(r.balanceCut).replace("Rs. ", "")) : ""}</div>`;
  printWith("@page{size:80mm auto;margin:2mm}", html);
}
