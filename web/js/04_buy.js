// ===== BUYING: form + purchase engine (purchase order receive bhi isi engine se) =====
// product key = naam + variant. Naya product batch mein banta hai; pm map us batch ke liye hai.
function findOrNewProduct(b, pm, name, variant, kind, price, gen) {
  const key = (name + "|" + (variant || "")).toLowerCase();
  if (pm[key]) return pm[key].id;
  const ex = S.products.find(x => (x.name + "|" + (x.variant || "")).toLowerCase() === key);
  if (ex) {
    pm[key] = { id: ex.id, obj: ex, isNew: false };
    if (kind !== "phone" && !ex.itemNo) b.update(rf("products", ex.id), { itemNo: gen() });
    return ex.id;
  }
  const id = root().collection("products").doc().id;
  const pd = { name, variant: variant || "", sku: "", kind: kind === "phone" ? "phone" : "accessory", price: r2(price), avgCost: 0, qty: 0, low: 2 };
  if (kind !== "phone") pd.itemNo = gen();
  b.set(rf("products", id), pd);
  pm[key] = { id, obj: { id, ...pd }, isNew: true };
  return id;
}
function vBuy() {
  if (!can("buy")) return `<div class="card">Is account ke liye Buying band hai.</div>`;
  const sups = S.suppliers.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
  const lines = buyCart.map((l, i) => `<tr><td>${esc(pname({ name: l.name, variant: l.variant }))} <span class="mut">(${l.kind === "phone" ? "phone" : "acc"})</span></td>
    <td>${l.qty}</td><td>${money(l.cost)}</td><td>${money(l.qty * l.cost)}</td>
    <td><button class="ghost" onclick="buyCart.splice(${i},1);render(true)">x</button></td></tr>`).join("");
  const total = r2(buyCart.reduce((a, l) => a + l.qty * l.cost, 0));
  return `<div class="card"><div class="row">
      <select id="bsup"><option value="">-- Supplier chunein --</option>${sups}<option value="new">+ Naya supplier</option></select>
      <input id="bsupn" placeholder="Naya supplier naam">
      <input id="bref" placeholder="Invoice / ref (optional)"></div></div>
    <div class="card"><div class="row">
      <select id="bkind"><option value="phone">Phone (IMEI)</option><option value="acc">Accessory</option></select>
      <input id="bname" list="pl" placeholder="Model / accessory naam">
      <datalist id="pl">${S.products.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
      <input id="bvar" placeholder="Variant (rang / size, optional)">
      <input id="bsku" placeholder="SKU / barcode (optional)">
      <input id="bcost" type="number" placeholder="Cost (har unit)">
      <input id="bprice" type="number" placeholder="Sale price (optional)"></div>
      <div class="row" style="margin-top:8px"><textarea id="bimei" rows="2" class="w" placeholder="Phone: IMEI paste karein (comma / space / nayi line se)"></textarea>
      <input id="bqty" type="number" min="1" value="1" placeholder="Accessory qty" style="max-width:150px">
      <button onclick="addBuyLine()">Line add</button>
      ${featOn("ai") ? `<button class="ghost" onclick="imeiFromPhoto()">Photo se IMEI (Gemini)</button>
      <button class="ghost" onclick="invOpenPhoto()">Invoice photo se bharein (AI)</button>` : ""}</div></div>
    <div class="card">${buyCart.length ? `<table><tr><th>Item</th><th>Qty</th><th>Cost</th><th>Amount</th><th></th></tr>${lines}</table>` : `<p class="mut">Koi line nahi</p>`}
      <p>Total kharid: <b>${money(total)}</b></p>
      <div class="row"><input id="btax" type="number" placeholder="Input tax (optional)"><input id="bpaid" type="number" placeholder="Abhi diya (khali = poora)"></div>
      <div class="row" style="margin-top:10px"><button onclick="savePurchase()" ${buyCart.length ? "" : "disabled"}>Purchase save</button>
      <button class="ghost" onclick="buyCart=[];render(true)">Clear</button></div></div>`;
}
function addBuyLine() {
  if (!can("buy")) return;
  const kind = $("#bkind").value, name = ($("#bname").value || "").trim(), variant = ($("#bvar").value || "").trim(), sku = ($("#bsku").value || "").trim();
  const cost = N($("#bcost").value), price = N($("#bprice").value);
  if (!name) return alert("Naam likhein.");
  if (!cost) return alert("Cost likhein.");
  if (kind === "phone") {
    const ims = [...new Set(($("#bimei").value.match(/\d{15}/g)) || [])];
    if (!ims.length) return alert("15 digit IMEI paste karein.");
    const taken = i => S.units.some(u => u.id === i) || buyCart.some(l => l.imeis.includes(i));
    const bad = ims.filter(taken), good = ims.filter(i => !taken(i));
    if (bad.length) alert("Ye pehle se stock mein hain (skip):\n" + bad.join("\n"));
    if (!good.length) return;
    buyCart.push({ kind, name, variant, sku, imeis: good, qty: good.length, cost, price });
  } else {
    const q = Math.max(1, parseInt($("#bqty").value) || 1);
    buyCart.push({ kind, name, variant, sku, imeis: [], qty: q, cost, price });
  }
  ["bname","bvar","bsku","bcost","bprice","bimei"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("bqty").value = "1";
  render(true);
  const el = document.getElementById("bname"); if (el) el.focus();
}
// meta: {supId, supNew, supName, ref, tax, paid, poId}
function commitPurchase(lines, meta) {
  const br = devBranch(), gen = itemNoGen(), b = db.batch();
  const pur = root().collection("purchases").doc().id;
  const pm = {}, accAgg = {};
  let total = 0;
  for (const l of lines) {
    const kind = l.kind === "phone" ? "phone" : "accessory";
    const pid = findOrNewProduct(b, pm, l.name, l.variant, kind, l.price, gen);
    const entry = pm[(l.name + "|" + (l.variant || "")).toLowerCase()];
    if (!entry.isNew) {
      if (l.price) b.update(rf("products", pid), { price: r2(l.price) });
      if (l.sku) b.update(rf("products", pid), { sku: l.sku });
    }
    if (kind === "phone") {
      for (const im of l.imeis) b.set(rf("units", im), { productId: pid, name: pname({ name: l.name, variant: l.variant }), cost: r2(l.cost), status: "in_stock", purchaseId: pur,
        saleId: "", source: "purchase", itemNo: gen(), branch: br, noImei: false, warrantyEnd: "", soldAt: "",
        hist: [{ at: nowS(), t: "Kharid (" + (meta.supName || "supplier") + ") cost " + money(l.cost) }] });
      total += l.imeis.length * l.cost;
    } else {
      const cur = entry.obj;
      const a = accAgg[pid] || (accAgg[pid] = { add: 0, c: N(cur.avgCost), q: N(cur.qty), obj: cur });
      a.c = (a.q * a.c + l.qty * l.cost) / (a.q + l.qty);
      a.q += l.qty; a.add += l.qty;
      total += l.qty * l.cost;
    }
  }
  for (const pid in accAgg) { const a = accAgg[pid]; qtyDelta(b, a.obj, br, a.add); b.update(rf("products", pid), { avgCost: r2(a.c) }); }
  const tax = r2(meta.tax);
  const payable = r2(total + tax);
  const paid = r2(Math.min(meta.paid === "" || meta.paid == null ? payable : N(meta.paid), payable));
  const balanceDelta = r2(payable - paid);
  let supId = meta.supId || "", supName = meta.supName || "";
  if (meta.supNew) {
    supId = root().collection("suppliers").doc().id; supName = meta.supNew;
    b.set(rf("suppliers", supId), { name: meta.supNew, phone: "", ntn: "", cnic: "", balance: balanceDelta });
  } else if (supId) {
    const s = S.suppliers.find(x => x.id === supId);
    if (s) supName = s.name;
    if (balanceDelta) b.update(rf("suppliers", supId), { balance: FV.increment(balanceDelta) });
  }
  b.set(rf("purchases", pur), { date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", branch: br, supplierId: supId, supplierName: supName,
    ref: meta.ref || "", tax, total: r2(total), payable, paid, poId: meta.poId || "", cnicPic: "",
    items: lines.map(l => ({ kind: l.kind === "phone" ? "phone" : "acc", name: l.name, variant: l.variant || "", qty: l.qty, cost: r2(l.cost), imeis: l.imeis || [] })) });
  b.commit().catch(e => alert("Save error: " + e.message));
  logAct("buy", `${money(payable)} ${supName} (${lines.length} lines)`, pur);
  return { pur, supId, supName, payable, paid };
}
function savePurchase() {
  if (!can("buy") || !buyCart.length) return;
  const sup = $("#bsup").value;
  let supId = "", supNew = "", supName = "";
  if (sup === "new") { supNew = ($("#bsupn").value || "").trim(); if (!supNew) return alert("Supplier naam likhein."); }
  else if (sup) { supId = sup; const s = S.suppliers.find(x => x.id === sup); supName = s ? s.name : ""; }
  commitPurchase(buyCart, { supId, supNew, supName: supNew || supName, ref: ($("#bref").value || "").trim(), tax: $("#btax").value, paid: $("#bpaid").value });
  buyCart = [];
  ["bsup","bsupn","bref","btax","bpaid"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  render(true);
  alert("Purchase save ho gayi (internet na ho to aate hi sync ho jayegi).");
}
