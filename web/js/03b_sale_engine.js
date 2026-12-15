// ===== SALE ENGINE: checks, save, bill text, receipt print =====
let lastBill = "", lastBillSale = null;
// print ke liye page size (#pgsz) set karke modal mein content dikhata hai
function printWith(pageCss, html) {
  let st = document.getElementById("pgsz");
  if (!st) { st = document.createElement("style"); st.id = "pgsz"; document.head.appendChild(st); }
  st.textContent = pageCss || "";
  showModal(html);
  setTimeout(() => window.print(), 120);
}
// bill mein payments ki list: [label, rakam]
function payPairs(s) {
  const out = (s.payments || []).map(p => [METHOD_LABEL[p.m] || p.m, N(p.a)]);
  if (s.trade && N(s.trade.value)) out.push(["Trade-in" + (s.trade.name ? " (" + s.trade.name + ")" : ""), N(s.trade.value)]);
  return out;
}
function payInfoLines() {
  const p = shopCfg().pay, L = [];
  if (p.jazz) L.push("JazzCash: " + p.jazz);
  if (p.easy) L.push("Easypaisa: " + p.easy);
  if (p.raast) L.push("Raast: " + p.raast);
  if (p.bank) L.push("Bank: " + p.bank + (p.bankTitle ? " (" + p.bankTitle + ")" : ""));
  return L;
}
// sale se pehle sab checks; string = galti ka message, "" = theek
function saleProblem(c, phone, cust) {
  if (!cart.length) return "Cart khali hai.";
  const br = devBranch();
  for (const l of cart) {
    if (l.kind !== "unit") continue;
    const u = S.units.find(x => x.id === l.imei);
    if (!u || u.status !== "in_stock") return `${l.name} (${l.imei}) ab stock mein nahi hai.`;
    if (brOf(u) !== br) return `${l.name} (${l.imei}) is branch mein nahi hai.`;
  }
  const need = {};
  cart.filter(l => l.kind === "acc").forEach(l => { need[l.productId] = (need[l.productId] || 0) + l.qty; });
  for (const pid in need) {
    const p = S.products.find(x => x.id === pid);
    if (!p) return "Ek item nahi mila.";
    if (bqty(p, br) < need[pid]) return `Stock kam hai: ${pname(p)} (available ${bqty(p, br)}).`;
  }
  if (c.balance > 0 && !phone) return "Udhaar / EMI ke liye customer phone zaroori hai.";
  if (sIn.emi && (!c.balance || !emiPlan(c))) return "EMI ke liye baqi rakam aur kisht ki tadad (1-36) check karein.";
  let moneyRow = false;
  for (const p of c.rows) {
    if (p.val <= 0) continue;
    if (MONEY_M.includes(p.m)) moneyRow = true;
    if (p.m === "gift") { const g = findGift(p.ref); if (!g) return "Gift card ka code galat hai."; if (N(g.balance) < p.val) return `Gift card mein sirf ${money(g.balance)} hai.`; }
    if (p.m === "points") { if (!cust) return "Points ke liye customer chunein (phone likhein)."; const k = Math.ceil(p.val / shopCfg().pts.valueRs); if (N(cust.points) < k) return `Customer ke paas sirf ${N(cust.points)} points hain.`; }
    if (p.m === "advance") { if (!cust) return "Advance ke liye customer chunein (phone likhein)."; if (p.val > custCredit(cust)) return `Customer ka credit sirf ${money(custCredit(cust))} hai.`; }
  }
  if (c.change > 0 && !moneyRow) return "Zyada rakam hai. Wapas dene ke liye cash/card row chahiye.";
  if (c.trade > 0) {
    const tr = sIn.trade || {};
    if (!String(tr.name || "").trim()) return "Trade-in phone ka model likhein.";
    const im = String(tr.imei || "").trim();
    if (im && S.units.some(u => u.id === im)) return "Trade-in IMEI pehle se stock mein hai.";
  }
  return "";
}
// sale save: customer, sale doc, installments, units, stock, points, gift card, voucher, trade-in
function commitSale(lines, c, info) {
  const br = devBranch(), cfg = shopCfg(), itemGen = itemNoGen();
  const phone = info.phone || "", cust = info.cust || null;
  const pays = [], gifts = [];
  let ptsUsed = 0, advUsed = 0;
  for (const p of c.rows) {
    if (p.val <= 0) continue;
    const row = { m: p.m, a: p.val };
    if (p.m === "gift") { const g = findGift(p.ref); row.ref = g ? g.code : String(p.ref || ""); gifts.push({ id: g ? g.id : "", amt: p.val }); }
    if (p.m === "points") { row.pts = Math.ceil(p.val / cfg.pts.valueRs); ptsUsed += row.pts; }
    if (p.m === "advance") advUsed += p.val;
    pays.push(row);
  }
  if (c.trade > 0) pays.push({ m: "tradein", a: c.trade });
  const earned = featOn("loyalty") && cfg.pts.earnRs > 0 ? Math.floor(c.t.total / cfg.pts.earnRs) : 0;
  const b = db.batch();
  const sid = root().collection("sales").doc().id;
  const invNo = nextInv();
  let cid = cust ? cust.id : "";
  const cname = (info.cname || "").trim() || (cust ? cust.name : "");
  const ccnic = (info.ccnic || "").trim() || (cust ? cust.cnic : "");
  if (phone && !cust) {
    cid = root().collection("customers").doc().id;
    b.set(rf("customers", cid), { name: cname || "Customer", phone, cnic: ccnic, photo: "", cnicPic: "", balance: r2(c.balance), points: earned });
  } else if (cust) {
    const inc = {};
    const dBal = r2(c.balance + advUsed);            // udhaar badhega, advance (credit) ghategi
    if (dBal) inc.balance = FV.increment(dBal);
    const dPts = earned - ptsUsed;
    if (dPts) inc.points = FV.increment(dPts);
    if (Object.keys(inc).length) b.update(rf("customers", cid), inc);
  }
  gifts.forEach(g => { if (g.id) b.update(rf("giftcards", g.id), { balance: FV.increment(-g.amt) }); });
  const sale = {
    invNo, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", branch: br,
    customerId: cid, customerName: phone ? cname : "", customerCnic: phone ? ccnic : "", phone,
    items: lines.map(l => ({ kind: l.kind, productId: l.productId || "", name: l.name, imei: l.imei || "", itemNo: l.itemNo || "", qty: l.qty, price: r2(l.price), cost: r2(l.cost), ret: 0 })),
    subtotal: c.t.sub, discount: r2(c.t.disc + c.t.vdisc), sub: c.t.sub, disc: c.t.disc, vdisc: c.t.vdisc,
    voucher: c.voucher ? { code: c.voucher.code, amt: c.vd, id: c.voucher.id } : null,
    taxRate: c.t.rate, tax: c.t.tax, total: c.t.total, paid: c.paid, balance: c.balance, change: c.change,
    payments: pays, trade: c.trade > 0 ? { name: String((info.trade && info.trade.name) || "").trim(), imei: String((info.trade && info.trade.imei) || "").trim(), value: c.trade } : null,
    kind: info.emi ? "emi" : (c.balance > 0 ? "udhaar" : "cash"), status: "", refunded: 0, pointsEarned: earned, warrantyMonths: cfg.warrantyMonths
  };
  if (info.emi) Object.assign(sale, { emiN: info.emi.n, emiFirst: info.emi.first, emiMonthly: info.emi.monthly, schedule: info.emi.schedule,
    guarantorName: String(info.gName || "").trim(), guarantorPhone: digits(info.gPhone) });
  b.set(rf("sales", sid), sale);
  if (info.emi) info.emi.schedule.forEach(x => {
    const iid = root().collection("installments").doc().id;
    b.set(rf("installments", iid), { saleId: sid, invNo, customerId: cid, customerName: cname, phone, no: x.no, due: x.due, amount: x.amount, paid: 0 });
  });
  for (const l of lines) {
    if (l.kind !== "unit") continue;
    const u = S.units.find(x => x.id === l.imei);
    b.update(rf("units", l.imei), { status: "sold", saleId: sid, soldAt: today(), warrantyEnd: warrantyEndFrom(today()),
      hist: [...((u && u.hist) || []), { at: nowS(), t: "Bik gaya " + invNo + " (" + money(l.price) + ")" }] });
  }
  const accAgg = {};
  lines.forEach(l => { if (l.kind === "acc" && l.productId) accAgg[l.productId] = (accAgg[l.productId] || 0) + l.qty; });
  for (const pid in accAgg) { const p = S.products.find(x => x.id === pid); if (p) qtyDelta(b, p, br, -accAgg[pid]); }
  if (c.trade > 0) {
    const tr = info.trade || {};
    const pm = {};
    const pid = findOrNewProduct(b, pm, String(tr.name || "").trim(), "", "phone", 0, itemGen);
    const im = String(tr.imei || "").trim();
    const tid = im || ("TI-" + Math.random().toString(36).slice(2, 10).toUpperCase());
    b.set(rf("units", tid), { productId: pid, name: String(tr.name || "").trim(), cost: c.trade, status: "in_stock", purchaseId: "", saleId: "", source: "tradein",
      itemNo: itemGen(), branch: br, noImei: !im, warrantyEnd: "", soldAt: "", hist: [{ at: nowS(), t: "Trade-in se aaya (" + invNo + ") value " + money(c.trade) }] });
  }
  if (c.voucher) b.update(rf("vouchers", c.voucher.id), { uses: FV.increment(1) });
  b.commit().catch(e => alert("Save error: " + e.message));   // offline mein bhi queue hota hai
  logAct("sale", `${invNo} ${money(c.t.total)} (${sale.kind})${cname ? " " + cname : ""}`, sid);
  cheer();
  return { ...sale, id: sid };
}
function checkout() {
  if (!can("sale") || !cart.length) return;
  const c = calcSale();
  const phone = digits(sIn.cphone);
  const cust = custByPhone(phone);
  const prob = saleProblem(c, phone, cust);
  if (prob) return alert(prob);
  const emi = sIn.emi ? emiPlan(c) : null;
  const lines = cart.map(l => ({ ...l }));
  const msg = `Total ${money(c.t.total)}\nAbhi ada: ${money(c.paid)}` + (c.balance > 0 ? `\nBaqi: ${money(c.balance)} (${sIn.emi ? "EMI" : "udhaar"})` : "") + (c.change > 0 ? `\nWapas dena: ${money(c.change)}` : "") + "\n\nSale save karein?";
  if (!confirm(msg)) return;
  const sale = commitSale(lines, c, { phone, cust, cname: sIn.cname, ccnic: sIn.ccnic, emi, gName: sIn.gName, gPhone: sIn.gPhone, trade: c.trade > 0 ? { ...sIn.trade } : null });
  if (c.rows.some(r => r.m === "cash" && r.val > 0)) drawerAuto();
  cart = []; sIn = blankSIn(); lastTab = null;   // lastTab=null: render purane input values wapas nahi bharega (phone/naam khali rahen)
  showModal(billHtml(sale));
  render(true);
}

// ----- bill (WhatsApp/text) -----
function billText(s) {
  const L = [`*${S.shop.name || "Shop"}*`];
  if (S.shop.address) L.push(S.shop.address);
  if (S.shop.ntn) L.push("NTN: " + S.shop.ntn);
  if (S.shop.strn) L.push("STRN: " + S.shop.strn);
  L.push(`Invoice: ${s.invNo}  ${s.createdAt || ""}`);
  if (s.customerName) L.push(`Buyer: ${s.customerName}${s.customerCnic ? "  CNIC: " + s.customerCnic : ""}`);
  L.push("--------------------------------");
  (s.items || []).forEach(i => {
    L.push(`${i.name}${i.imei ? " [IMEI " + i.imei + "]" : ""}${i.itemNo ? " (" + i.itemNo + ")" : ""}`);
    L.push(`  ${i.qty} x ${N(i.price).toFixed(2)} = ${(i.qty * N(i.price)).toFixed(2)}${N(i.ret) ? "  (wapas " + i.ret + ")" : ""}`);
  });
  L.push("--------------------------------");
  L.push(`Subtotal: ${N(s.subtotal ?? s.sub).toFixed(2)}`);
  if (N(s.discount)) L.push(`Discount: ${N(s.discount).toFixed(2)}`);
  if (s.voucher && N(s.voucher.amt)) L.push(`Voucher ${s.voucher.code}: ${N(s.voucher.amt).toFixed(2)}`);
  L.push(`Sales tax (${s.taxRate}%): ${N(s.tax).toFixed(2)}`);
  L.push(`*TOTAL: ${N(s.total).toFixed(2)}*`);
  payPairs(s).forEach(([k, v]) => L.push(`${k}: ${v.toFixed(2)}`));
  L.push(`Paid: ${N(s.paid).toFixed(2)}`);
  if (N(s.change) > 0) L.push(`Wapas (change): ${N(s.change).toFixed(2)}`);
  if (N(s.balance) > 0) L.push(`Baqi (udhaar): ${N(s.balance).toFixed(2)}`);
  if (s.kind === "emi" && s.schedule) {
    L.push(`EMI: ${s.schedule.length} kisht`);
    s.schedule.forEach(x => L.push(`  ${x.no}. ${x.due}  ${N(x.amount).toFixed(2)}`));
    if (s.guarantorName) L.push(`Guarantor: ${s.guarantorName}`);
  }
  (s.items || []).forEach(i => {
    if (i.kind !== "unit" || !i.imei) return;
    const u = S.units.find(x => x.id === i.imei);
    if (u && u.warrantyEnd) L.push(`Warranty ${i.imei}: ${u.warrantyEnd} tak`);
  });
  if (N(s.pointsEarned)) L.push(`Points mile: ${N(s.pointsEarned)}`);
  if (N(s.balance) > 0 && payInfoLines().length) { L.push("Payment ke liye:"); payInfoLines().forEach(x => L.push(x)); }
  L.push("Shukriya!");
  return L.join("\n");
}
function copyBill() { if (navigator.clipboard) navigator.clipboard.writeText(lastBill); }
function billHtml(s) {
  lastBillSale = s;
  const text = billText(s);
  lastBill = text;
  const wa = s.phone ? `<a href="https://wa.me/${s.phone}?text=${encodeURIComponent(text)}" target="_blank"><button>WhatsApp par bhejein</button></a>` : "";
  return `<pre>${esc(text)}</pre><div class="row">${wa}<button class="ghost" onclick="copyBill()">Copy</button><button class="ghost" onclick="printReceipt()">Print (receipt)</button><button class="ghost" onclick="printInvoice()">Print (A4)</button></div>`;
}

// ----- receipt (thermal 80/58mm ya A4) -----
function receiptHtml(s, cls) {
  const R = (a, b) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const L = [];
  L.push(`<div class="c"><b>${esc(S.shop.name || "Shop")}</b></div>`);
  if (S.shop.address) L.push(`<div class="c">${esc(S.shop.address)}</div>`);
  if (S.shop.ntn) L.push(`<div class="c">NTN: ${esc(S.shop.ntn)}${S.shop.strn ? " | STRN: " + esc(S.shop.strn) : ""}</div>`);
  L.push("<hr>", R("Invoice", s.invNo), R("Date", s.createdAt || s.date || ""));
  if (s.customerName) L.push(R("Buyer", s.customerName));
  L.push("<hr>");
  (s.items || []).forEach(i => {
    L.push(`<div>${esc(i.name)}</div>`);
    if (i.imei) L.push(`<div>IMEI ${esc(i.imei)}</div>`);
    if (i.itemNo) L.push(`<div>${esc(i.itemNo)}</div>`);
    L.push(R(`${i.qty} x ${N(i.price).toFixed(2)}`, (i.qty * N(i.price)).toFixed(2)));
    if (N(i.ret)) L.push(`<div>Wapas: ${N(i.ret)}</div>`);
  });
  L.push("<hr>", R("Subtotal", N(s.subtotal ?? s.sub).toFixed(2)));
  if (N(s.discount)) L.push(R("Discount", N(s.discount).toFixed(2)));
  if (s.voucher && N(s.voucher.amt)) L.push(R("Voucher " + s.voucher.code, N(s.voucher.amt).toFixed(2)));
  L.push(R(`Tax (${s.taxRate}%)`, N(s.tax).toFixed(2)), R("TOTAL", N(s.total).toFixed(2)), "<hr>");
  payPairs(s).forEach(([k, v]) => L.push(R(k, v.toFixed(2))));
  L.push(R("Paid", N(s.paid).toFixed(2)));
  if (N(s.change) > 0) L.push(R("Wapas (change)", N(s.change).toFixed(2)));
  if (N(s.balance) > 0) L.push(R(s.kind === "emi" ? "Baqi (EMI)" : "Baqi (udhaar)", N(s.balance).toFixed(2)));
  if (s.kind === "emi" && s.schedule) { L.push("<hr>"); s.schedule.forEach(x => L.push(R(`Kisht ${x.no} (${x.due})`, N(x.amount).toFixed(2)))); }
  (s.items || []).forEach(i => {
    if (i.kind !== "unit" || !i.imei) return;
    const u = S.units.find(x => x.id === i.imei);
    if (u && u.warrantyEnd) L.push(`<div>Warranty ${esc(i.imei)}: ${esc(u.warrantyEnd)}</div>`);
  });
  if (N(s.pointsEarned)) L.push(`<div>Points mile: ${N(s.pointsEarned)}</div>`);
  if (N(s.balance) > 0) {
    const pi = payInfoLines();
    if (pi.length) { L.push("<hr>"); pi.forEach(x => L.push(`<div>${esc(x)}</div>`)); }
    if (S.shop.payQr) L.push(`<div class="c" style="margin-top:6px"><img src="${S.shop.payQr}" style="width:36mm;max-width:100%"></div>`);
  }
  L.push(`<div class="c" style="margin-top:6px">Shukriya!</div>`);
  return `<div class="rcpt ${cls}">${L.join("")}</div>`;
}
function printReceipt() {
  const s = lastBillSale; if (!s) return;
  const p = shopCfg().paper;
  if (p === "a4") return printInvoice();
  if (p === "a5") return printWith("@page{size:A5;margin:8mm}", receiptHtml(s, "a4"));
  printWith(`@page{size:${p === "58" ? "58mm" : "80mm"} auto;margin:2mm}`, receiptHtml(s, p === "58" ? "p58" : "p80"));
}
// F2 = IMEI/code box par focus, F9 = checkout (sirf Sale tab mein, jab modal band ho)
document.addEventListener("keydown", e => {
  const code = document.getElementById("code"), modal = document.getElementById("modal");
  if (!code || (modal && modal.style.display === "flex")) return;
  if (e.key === "F2") { e.preventDefault(); code.focus(); }
  else if (e.key === "F9") { e.preventDefault(); if (cart.length) checkout(); }
});
function printInvoice() {
  const s = lastBillSale; if (!s) return;
  printWith("@page{size:A4;margin:10mm}", receiptHtml(s, "a4"));
}
