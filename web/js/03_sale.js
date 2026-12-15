// ===== SALE: cart, payments, customer, hold (checkout engine 03b_sale_engine.js mein hai) =====
const METHODS = [["cash","Cash"],["card","Card / POS"],["jazz","JazzCash"],["easy","Easypaisa"],["raast","Raast"],["bank","Bank transfer"],["gift","Gift card"],["points","Points"],["advance","Advance (credit)"]];
const METHOD_LABEL = {cash:"Cash", card:"Card/POS", jazz:"JazzCash", easy:"Easypaisa", raast:"Raast", bank:"Bank transfer", gift:"Gift card", points:"Points", advance:"Advance", radv:"Repair advance", tradein:"Trade-in"};
const MONEY_M = ["cash","card","jazz","easy","raast","bank"];
// bill ka paisa jo asal mein aaya (cash flow ke liye). Purane bills (payments nahi) mein paid = cash.
function saleMoneyIn(s) {
  if (!Array.isArray(s.payments)) return r2(N(s.paid));
  const m = s.payments.filter(p => MONEY_M.includes(p.m)).reduce((a, p) => a + N(p.a), 0);
  return r2(m - N(s.change));
}
function saleTotals(lines, disc, vdisc) {
  const cfg = shopCfg();
  const sub = r2(lines.reduce((a, l) => a + N(l.qty) * N(l.price), 0));
  const d = r2(Math.min(Math.max(0, N(disc)), sub));
  const vd = r2(Math.min(Math.max(0, N(vdisc)), sub - d));
  const taxable = r2(sub - d - vd);
  const tax = r2(taxable * cfg.taxRate / 100);
  return { sub, disc: d, vdisc: vd, taxable, rate: cfg.taxRate, tax, total: r2(taxable + tax) };
}
function voucherAmt(v, base) {
  if (!v) return 0;
  const amt = v.kind === "pct" ? r2(base * N(v.val) / 100) : r2(N(v.val));
  return r2(Math.min(amt, base));
}
// poori sale ka hisaab: total, rows (har payment ki asal rakam), paid, baqi (udhaar/EMI), change
// ln/inp na diye jayein to abhi ki cart aur sale-form (sIn) par hisaab; repair delivery apni lines dekar chalati hai
function calcSale(ln, inp) {
  ln = ln || cart; inp = inp || sIn;
  const pre = saleTotals(ln, inp.disc, 0);
  const vd = inp.voucher ? voucherAmt(inp.voucher, pre.sub - pre.disc) : 0;
  const t = saleTotals(ln, inp.disc, vd);
  const trade = inp.trade && N(inp.trade.value) > 0 ? r2(inp.trade.value) : 0;
  const fixed = inp.pays.reduce((a, p) => a + (p.a === "" ? 0 : Math.max(0, N(p.a))), 0);
  let autoUsed = false;
  const rows = inp.pays.map(p => {
    let val;
    if (p.a === "") { val = (!inp.emi && !autoUsed) ? Math.max(0, r2(t.total - fixed - trade)) : 0; autoUsed = true; }
    else val = Math.max(0, r2(p.a));
    return { m: p.m, a: p.a, ref: p.ref || "", val: r2(val) };
  });
  const paid = r2(rows.reduce((a, p) => a + p.val, 0) + trade);
  const diff = r2(t.total - paid);
  return { t, vd, voucher: inp.voucher ? { ...inp.voucher, amt: vd } : null, trade, rows, paid, balance: diff > 0 ? diff : 0, change: diff < 0 ? r2(-diff) : 0, kind: inp.emi ? "emi" : (diff > 0 ? "udhaar" : "cash") };
}
// EMI: baqi rakam (total - paid) ko kishton mein baant kar schedule
function emiPlan(c) {
  if (!sIn.emi) return null;
  const k = c || calcSale();
  const rem = r2(k.t.total - k.paid);
  const n = Math.floor(N(sIn.emiN));
  if (rem <= 0 || n < 1 || n > 36) return null;
  const first = sIn.emiFirst || addMonths(today(), 1);
  const monthly = r2(Math.ceil((rem / n) * 100) / 100);
  const schedule = [];
  let left = rem;
  for (let i = 1; i <= n; i++) {
    const amt = i === n ? r2(left) : monthly;
    schedule.push({ no: i, due: addMonths(first, i - 1), amount: amt });
    left = r2(left - amt);
  }
  if (schedule[n - 1].amount <= 0) return null;
  return { down: k.paid, rem, n, monthly, first, schedule };
}
function emiPrevHtml(c) {
  if (!sIn.emi) return "";
  const e = emiPlan(c);
  return e ? `Down ${money(e.down)} | Baqi ${money(e.rem)} | ${e.n} kisht x ${money(e.monthly)} (pehli ${e.first})`
           : `<span class="low">Down payment, kisht ki tadad (1-36) aur baqi rakam check karein</span>`;
}
function custByPhone(ph) { const p = digits(ph); return p ? (S.customers.find(c => c.phone === p) || null) : null; }
function custCredit(c) { return c ? Math.max(0, -N(c.balance)) : 0; }
function findGift(code) { const c = String(code || "").trim().toUpperCase(); return c ? (S.giftcards.find(g => g.code === c) || null) : null; }

// scan/keyboard/naam se item dhoondna: IMEI -> QR mapping -> ITM no -> SKU -> naam
function resolveItem(text) {
  const q = String(text || "").trim();
  if (!q) return null;
  if (/^\d{15}$/.test(q)) { const u = S.units.find(x => x.id === q); return u ? { kind:"unit", unit:u } : null; }
  const ql = q.toLowerCase();
  const m = S.codes.find(c => c.code === q);
  if (m) {
    if (m.refType === "unit") { const u = S.units.find(x => x.id === m.ref); if (u) return { kind:"unit", unit:u }; }
    else { const p = S.products.find(x => x.id === m.ref); if (p) return { kind:"acc", product:p }; }
  }
  const u2 = S.units.find(x => x.itemNo && x.itemNo.toLowerCase() === ql);
  if (u2) return { kind:"unit", unit:u2 };
  const p2 = S.products.find(x => x.kind !== "phone" && ((x.itemNo && x.itemNo.toLowerCase() === ql) || (x.sku && x.sku.toLowerCase() === ql)));
  if (p2) return { kind:"acc", product:p2 };
  const acc = S.products.filter(x => x.kind !== "phone");
  const p3 = acc.filter(x => pname(x).toLowerCase() === ql);
  if (p3.length === 1) return { kind:"acc", product:p3[0] };
  const p4 = acc.filter(x => x.name.toLowerCase() === ql);
  if (p4.length === 1) return { kind:"acc", product:p4[0] };
  const pm = S.products.find(x => x.kind === "phone" && pname(x).toLowerCase() === ql);
  if (pm) return { kind:"model", product:pm };
  return null;
}

// ----- sale screen -----
function totHtml(c) {
  const t = c.t;
  return `Subtotal ${money(t.sub)} | Discount ${money(t.disc)}${t.vdisc ? " | Voucher " + money(t.vdisc) : ""} | Tax ${t.rate}% ${money(t.tax)}<br><b>TOTAL: ${money(t.total)}</b>`;
}
function remHtml(c) {
  if (c.balance > 0) return `Baqi (${sIn.emi ? "EMI" : "udhaar"}): <b class="low">${money(c.balance)}</b>`;
  if (c.change > 0) return `Wapas dena hai (change): <b>${money(c.change)}</b>`;
  return `<span class="good">Poora ada ho gaya</span>`;
}
function payRowsHtml(cust) {
  return sIn.pays.map((p, i) => {
    let extra = "";
    if (p.m === "gift") extra = `<input placeholder="Gift card code" value="${esc(p.ref || "")}" oninput="sIn.pays[${i}].ref=this.value.trim().toUpperCase()" style="flex:1 1 140px">`;
    else if (p.m === "points") extra = `<span class="mut">${cust ? "Points " + N(cust.points) + " (1 point = " + money(shopCfg().pts.valueRs) + ")" : "Pehle customer phone likhein"}</span>`;
    else if (p.m === "advance") extra = `<span class="mut">${cust ? "Credit " + money(custCredit(cust)) : "Pehle customer phone likhein"}</span>`;
    return `<div class="row" style="margin-top:6px">
      <select onchange="sIn.pays[${i}].m=this.value;render(true)">${METHODS.filter(([k]) => k !== "points" || featOn("loyalty")).map(([k, l]) => `<option value="${k}" ${p.m === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <input type="number" min="0" placeholder="baqi sab" value="${esc(p.a)}" oninput="sIn.pays[${i}].a=this.value;updTotals()" style="max-width:150px">
      ${extra}${sIn.pays.length > 1 ? `<button class="ghost" onclick="sIn.pays.splice(${i},1);render(true)">x</button>` : ""}</div>`;
  }).join("");
}
function custBoxHtml(c) {
  if (!c) return `<p class="mut">Naya customer: naam likhein. Udhaar, EMI aur points ke liye phone zaroori hai.</p>`;
  return `<p class="mut">Purana customer: <b>${esc(c.name)}</b> | Baqi ${money(c.balance)} | Points ${N(c.points)} | Credit ${money(custCredit(c))}</p>`;
}
function tradeHtml() {
  if (!sIn.trade) return `<button class="ghost" onclick="sIn.trade={name:'',imei:'',value:''};render(true)">Trade-in (purana phone) add karein</button>`;
  const tr = sIn.trade;
  return `<b>Trade-in (purana phone)</b> <button class="ghost" onclick="sIn.trade=null;render(true)">Hata dein</button>
    <div class="row" style="margin-top:6px"><input id="tr_name" placeholder="Model (jaise Samsung A15 128GB)" value="${esc(tr.name)}" oninput="setTrade('name',this.value)">
    <input id="tr_imei" placeholder="IMEI (optional)" inputmode="numeric" value="${esc(tr.imei)}" oninput="setTrade('imei',this.value)">
    <input id="tr_val" type="number" placeholder="Trade value (Rs)" value="${esc(tr.value)}" oninput="setTrade('value',this.value)"></div>
    <p class="mut">Trade value bill mein payment ki tarah katt jati hai. Ye phone stock mein aa jayega.</p>`;
}
function setTrade(k, v) { sIn.trade = Object.assign({ name:"", imei:"", value:"" }, sIn.trade || {}, { [k]: v }); updTotals(); }
function holdsHtml() {
  if (!can("hold") || !S.holds.length) return "";
  return `<div class="card"><b>Hold bills (${S.holds.length})</b><table>${S.holds.map(h => `<tr><td>${esc(h.name)}<div class="mut">${(h.cart || []).length} items | ${esc(h.date || "")}</div></td>
    <td><div class="row"><button class="ghost" onclick="resumeHold('${h.id}')">Resume</button><button class="ghost" onclick="deleteHold('${h.id}')">Delete</button></div></td></tr>`).join("")}</table></div>`;
}
function vSale() {
  if (!featOn("emi")) sIn.emi = false;
  if (!featOn("tradein")) sIn.trade = null;
  if (!featOn("loyalty")) sIn.pays.forEach(p => { if (p.m === "points") p.m = "cash"; });
  const c = calcSale();
  const cust = custByPhone(sIn.cphone);
  const opts = S.products.filter(p => p.kind !== "phone").map(p => `<option value="${esc(pname(p))}">`).join("");
  const rows = cart.map((l, i) => `<tr><td>${esc(l.name)}${locTag(l.productId)} <button class="ghost loc-btn" onclick="setLoc('${l.productId}')">📍 Location</button>${l.imei ? `<div class="mut">IMEI ${esc(l.imei)}${l.itemNo ? " | " + esc(l.itemNo) : ""}</div>` : (l.itemNo ? `<div class="mut">${esc(l.itemNo)}</div>` : "")}</td>
    <td>${l.qty}</td><td><input type="number" min="0" value="${l.price}" onchange="cartPrice(${i},this.value)" style="max-width:90px"></td><td>${money(l.qty * l.price)}</td>
    <td><button class="ghost" onclick="cart.splice(${i},1);render(true)">x</button></td></tr>`).join("");
  return dashHtml() + shiftCardHtml() + lockerCardHtml() + catPanelHtml() + `<div class="card"><div class="row">
      <input id="code" class="w" list="pl" placeholder="IMEI (15 digit), ITM no, QR/barcode ya accessory naam" onkeydown="if(event.key==='Enter')addToCart()">
      <datalist id="pl">${opts}</datalist>
      <input id="qty" type="number" min="1" value="1" style="max-width:90px">
      <input id="price" type="number" placeholder="Price (khali = default)">
      <button onclick="addToCart()">Add</button>
      <button class="ghost" onclick="openScanner()">Scan</button></div></div>
    ${viewMode() === "grid" ? gvPanelHtml() : ""}
    <div class="card">${cart.length ? `<table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th><th></th></tr>${rows}</table>` : `<p class="mut">Cart khali hai</p>`}
      <div class="row" style="margin-top:10px">
        <input id="disc" type="number" placeholder="Discount (Rs)" value="${esc(sIn.disc)}" ${can("disc") ? "" : "disabled"} oninput="sIn.disc=this.value;updTotals()">
        <input id="vcode" placeholder="Voucher code" value="${esc(sIn.vcode)}" oninput="sIn.vcode=this.value">
        <button class="ghost" onclick="applyVoucher()">Voucher lagayein</button>
        ${sIn.voucher ? `<span class="good">${esc(sIn.voucher.code)} (-${money(c.vd)})</span>` : ""}</div>
      <p id="tot">${totHtml(c)}</p></div>
    <div class="card"><b>Payment</b>
      <div id="payBox">${payRowsHtml(cust)}</div>
      <div class="row" style="margin-top:8px"><button class="ghost" onclick="addPayRow()">+ Payment row</button></div>
      <p id="payRem" style="margin-top:8px">${remHtml(c)}</p></div>
    <div class="card"><b>Customer</b>
      <div class="row" style="margin-top:6px"><input id="cphone" placeholder="Phone (udhaar / points / record)" inputmode="tel" value="${esc(sIn.cphone)}" oninput="sIn.cphone=this.value;updCust()">
      <input id="cname" placeholder="Naam (naya ho to)" value="${esc(sIn.cname)}" oninput="sIn.cname=this.value">
      <input id="ccnic" placeholder="CNIC (optional)" value="${esc(sIn.ccnic)}" oninput="sIn.ccnic=this.value"></div>
      <div id="custBox">${custBoxHtml(cust)}</div></div>
    ${featOn("tradein") ? `<div class="card">${tradeHtml()}</div>` : ""}
    ${featOn("emi") ? `<div class="card"><label><input type="checkbox" ${sIn.emi ? "checked" : ""} onchange="sIn.emi=this.checked;render(true)"> EMI (kisht) par bech rahe hain</label>
      ${sIn.emi ? `<div class="row" style="margin-top:8px"><input id="emiN" type="number" min="1" max="36" placeholder="Kitni kisht (mahine)" value="${esc(sIn.emiN)}" oninput="sIn.emiN=this.value;updTotals()">
      <input id="emiFirst" type="date" value="${esc(sIn.emiFirst)}" onchange="sIn.emiFirst=this.value;updTotals()"></div>
      <div class="row" style="margin-top:8px"><input id="gName" placeholder="Guarantor naam (optional)" value="${esc(sIn.gName)}" oninput="sIn.gName=this.value">
      <input id="gPhone" placeholder="Guarantor phone (optional)" value="${esc(sIn.gPhone)}" oninput="sIn.gPhone=this.value" inputmode="tel"></div>
      <p id="emiPrev" class="mut">${emiPrevHtml(c)}</p>` : ""}</div>` : ""}
    <div class="row"><button onclick="checkout()" ${cart.length && can("sale") ? "" : "disabled"}>Checkout</button>
      ${can("hold") ? `<button class="ghost" onclick="holdSale()" ${cart.length ? "" : "disabled"}>Hold karein</button>` : ""}
      <button class="ghost" onclick="clearCart()">Cart khali karein</button>
      <button class="ghost" onclick="openDisplay()">Customer display</button></div>
    ${holdsHtml()}`;
}
// total, baqi, rows sirf update hon (typing ke dauran focus na jaye)
function updTotals() {
  const c = calcSale();
  const el = document.getElementById("tot"); if (el) el.innerHTML = totHtml(c);
  const pv = document.getElementById("emiPrev"); if (pv) pv.innerHTML = emiPrevHtml(c);
  const pr = document.getElementById("payRem"); if (pr) pr.innerHTML = remHtml(c);
}
function updCust() {
  const cust = custByPhone(sIn.cphone);
  const cb = document.getElementById("custBox"); if (cb) cb.innerHTML = custBoxHtml(cust);
  const pb = document.getElementById("payBox"); if (pb) pb.innerHTML = payRowsHtml(cust);
  updTotals();
}
function addPayRow() { sIn.pays.push({ m: "card", a: "" }); render(true); }
function clearCart() { cart = []; sIn = blankSIn(); render(true); }

function addToCart() {
  const code = ($("#code").value || "").trim();
  if (!code) return;
  const price = N($("#price").value);
  const qtyIn = Math.max(1, parseInt($("#qty").value) || 1);
  const br = devBranch();
  if (/^\d{15}$/.test(code) && !S.units.some(x => x.id === code)) return alert("Ye IMEI stock mein nahi hai.");
  const hit = resolveItem(code);
  if (!hit) {
    if (confirm("Ye code kisi item se linked nahi hai. Abhi kisi item se map karein?")) return openMapCode(code);
    return;
  }
  if (hit.kind === "model") return alert("Phone ke liye IMEI likhein ya scan karein.");
  if (hit.kind === "unit") {
    const u = hit.unit;
    if (u.status !== "in_stock") return alert("Ye phone stock mein nahi hai (" + statusWord(u) + ").");
    if (brOf(u) !== br) return alert("Ye phone " + branchName(brOf(u)) + " mein hai. Pehle transfer karein.");
    if (cart.some(l => l.imei === u.id)) return alert("Ye IMEI cart mein already hai.");
    const p = S.products.find(x => x.id === u.productId) || {};
    cart.push({ kind:"unit", productId:u.productId, name:pname(p) || u.name, imei:u.id, itemNo:u.itemNo || "", qty:1, price: price || evPrice(p), cost:N(u.cost) });
  } else {
    const p = hit.product;
    const inCart = cart.filter(l => l.kind === "acc" && l.productId === p.id).reduce((a, l) => a + l.qty, 0);
    if (inCart + qtyIn > bqty(p, br)) return alert("Stock kam hai. Is branch mein available: " + bqty(p, br));
    const line = cart.find(l => l.kind === "acc" && l.productId === p.id);
    if (line) { line.qty += qtyIn; if (price) line.price = price; }
    else cart.push({ kind:"acc", productId:p.id, name:pname(p), imei:"", itemNo:p.itemNo || "", qty:qtyIn, price: price || evPrice(p), cost:N(p.avgCost) });
  }
  $("#code").value = ""; $("#price").value = ""; $("#qty").value = "1";
  render(true);
  const el = document.getElementById("code"); if (el) el.focus();
}
function applyVoucher() {
  const code = (sIn.vcode || "").trim().toUpperCase();
  sIn.vcode = code;
  if (!code) { sIn.voucher = null; return render(true); }
  const v = S.vouchers.find(x => x.code === code);
  const pre = saleTotals(cart, sIn.disc, 0);
  let msg = "";
  if (!v || v.active === false) msg = "Voucher nahi mila ya band hai.";
  else if (v.expires && v.expires < today()) msg = "Voucher ki tareekh guzar gayi.";
  else if (N(v.maxUses) > 0 && N(v.uses) >= N(v.maxUses)) msg = "Voucher ki limit khatam ho gayi.";
  else if (pre.sub - pre.disc < N(v.min)) msg = "Is voucher ke liye kam az kam " + money(v.min) + " ka bill chahiye.";
  if (msg) { sIn.voucher = null; alert(msg); return render(true); }
  sIn.voucher = { id: v.id, code: v.code, kind: v.kind, val: N(v.val) };
  render(true);
}

// ----- hold bills (stock reserve nahi hota; resume par dobara check) -----
function holdSale() {
  if (!cart.length || !can("hold")) return;
  const name = (digits(sIn.cphone) || sIn.cname || "Hold") + " " + nowS().slice(11, 16);
  root().collection("holds").add({ name, cart: cart.map(l => ({ ...l })), cust: { phone: digits(sIn.cphone), name: sIn.cname || "", cnic: sIn.ccnic || "" }, disc: sIn.disc || "", date: today(), createdAt: nowS(), by: ACC ? ACC.email : "" }).catch(e => alert(e.message));
  logAct("hold", name);
  cart = []; sIn = blankSIn(); render(true);
}
function resumeHold(id) {
  const h = S.holds.find(x => x.id === id); if (!h) return;
  if (cart.length && !confirm("Abhi wala cart khali ho jayega. Jari rakhein?")) return;
  const br = devBranch(), bad = [], keep = [];
  (h.cart || []).forEach(l => {
    if (l.kind === "unit") { const u = S.units.find(x => x.id === l.imei); if (u && u.status === "in_stock" && brOf(u) === br) keep.push(l); else bad.push(l.name + " " + l.imei); }
    else keep.push(l);
  });
  cart = keep; sIn = blankSIn();
  sIn.cphone = (h.cust && h.cust.phone) || ""; sIn.cname = (h.cust && h.cust.name) || ""; sIn.ccnic = (h.cust && h.cust.cnic) || ""; sIn.disc = h.disc || "";
  root().collection("holds").doc(id).delete().catch(() => {});
  if (bad.length) alert("Ye items ab available nahi hain:\n" + bad.join("\n"));
  render(true);
}
function deleteHold(id) { if (confirm("Ye hold bill delete karein?")) root().collection("holds").doc(id).delete().catch(e => alert(e.message)); }
