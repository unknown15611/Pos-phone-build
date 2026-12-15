// ===== PURCHASE ORDERS (PO) aur SUPPLIER WAPSI =====
// PO maal aane par commitPurchase() se receive hota hai (stock, units, supplier balance wahi engine karta hai)
let poDraft = { supId: "", lines: [] };
function poListHtml() {
  const open = S.orders.filter(o => o.status === "open").sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  if (!open.length) return `<p class="mut">Koi khula PO nahi</p>`;
  return `<table>${open.map(o => {
    const items = o.items || [];
    const qty = items.reduce((a, i) => a + N(i.qty), 0), rcv = items.reduce((a, i) => a + Math.min(N(i.recv), N(i.qty)), 0);
    const val = r2(items.reduce((a, i) => a + N(i.qty) * N(i.cost), 0));
    return `<tr><td>${esc(o.supplierName || "")}<div class="mut">${esc(o.date || "")} | ${items.length} items | ${rcv}/${qty} aa chuka | ${money(val)}${o.note ? " | " + esc(o.note) : ""}</div></td>
      <td><div class="row">${can("po") ? `<button class="ghost" onclick="poReceive('${o.id}')">Maal aaya</button><button class="ghost" onclick="poCancel('${o.id}')">Cancel</button>` : ""}</div></td></tr>`;
  }).join("")}</table>`;
}
function poOpen(supId) {
  if (!can("po")) return;
  poDraft = { supId: supId || "", lines: [] };
  poRender();
}
function poRender() {
  const sups = S.suppliers.map(s => `<option value="${s.id}" ${s.id === poDraft.supId ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  const rows = poDraft.lines.map((l, i) => `<tr><td>${l.kind === "phone" ? "Phone" : "Acc"}</td><td>${esc(pname({ name: l.name, variant: l.variant }))}</td><td>${l.qty}</td><td>${money(l.cost)}</td><td>${money(l.qty * l.cost)}</td>
    <td><button class="ghost" onclick="poDraft.lines.splice(${i},1);poRender()">x</button></td></tr>`).join("");
  const total = r2(poDraft.lines.reduce((a, l) => a + l.qty * l.cost, 0));
  showModal(`<b>Naya purchase order</b>
    <div class="row" style="margin-top:6px"><select onchange="poDraft.supId=this.value"><option value="">-- Supplier chunein --</option>${sups}</select></div>
    <div class="row" style="margin-top:8px"><select id="po_kind" style="max-width:130px"><option value="acc">Accessory</option><option value="phone">Phone model</option></select>
      <input id="po_name" list="po_pl" placeholder="Naam" style="flex:2 1 160px"><datalist id="po_pl">${S.products.map(p => `<option value="${esc(pname(p))}">`).join("")}</datalist>
      <input id="po_var" placeholder="Variant"><input id="po_qty" type="number" min="1" value="1" style="max-width:80px"><input id="po_cost" type="number" placeholder="Cost">
      <button onclick="poAddLine()">Line add</button></div>
    ${poDraft.lines.length ? `<table style="margin-top:8px"><tr><th>Tip</th><th>Item</th><th>Qty</th><th>Cost</th><th>Amount</th><th></th></tr>${rows}</table><p>Total: <b>${money(total)}</b></p>` : `<p class="mut">Koi line nahi</p>`}
    <input id="po_note" class="w" placeholder="Note (optional)" style="margin-top:8px">
    <div class="row" style="margin-top:10px"><button onclick="poSave()">PO save</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function poAddLine() {
  const kind = $("#po_kind").value, name = ($("#po_name").value || "").trim(), variant = ($("#po_var").value || "").trim();
  const qty = Math.max(1, parseInt($("#po_qty").value, 10) || 1), cost = r2($("#po_cost").value);
  if (!name) return alert("Naam likhein.");
  if (!(cost > 0)) return alert("Cost likhein.");
  poDraft.lines.push({ kind, name, variant, qty, cost });
  poRender();
}
function poSave() {
  const s = S.suppliers.find(x => x.id === poDraft.supId);
  if (!s) return alert("Supplier chunein.");
  if (!poDraft.lines.length) return alert("Kam az kam ek line add karein.");
  const note = (($("#po_note") && $("#po_note").value) || "").trim();
  root().collection("orders").add({ supplierId: s.id, supplierName: s.name, status: "open", note, items: poDraft.lines.map(l => ({ ...l, recv: 0 })),
    date: today(), createdAt: nowS(), by: ACC ? ACC.email : "" }).catch(e => alert(e.message));
  logAct("po", `PO ${s.name} (${poDraft.lines.length} lines)`, s.id);
  poDraft = { supId: "", lines: [] };
  closeModal();
}
function poReceive(oid) {
  if (!can("po")) return;
  const o = S.orders.find(x => x.id === oid); if (!o) return;
  const rows = (o.items || []).map((it, i) => {
    const left = Math.max(0, N(it.qty) - N(it.recv)), nm = esc(pname({ name: it.name, variant: it.variant }));
    if (it.kind === "phone") return `<tr><td>${nm}<div class="mut">baki ${left}</div></td><td><textarea id="rc_im_${i}" rows="2" class="w" placeholder="IMEI (${left} tak)"></textarea></td></tr>`;
    return `<tr><td>${nm}<div class="mut">${money(it.cost)} | baki ${left}</div></td><td><input id="rc_q_${i}" type="number" min="0" max="${left}" value="${left}" style="max-width:100px"></td></tr>`;
  }).join("");
  showModal(`<b>Maal aaya: ${esc(o.supplierName || "")}</b>
    <table><tr><th>Item</th><th>Is baar aaya</th></tr>${rows}</table>
    <div class="row" style="margin-top:8px"><input id="rc_ref" placeholder="Invoice / ref (optional)"><input id="rc_tax" type="number" placeholder="Input tax (optional)"><input id="rc_paid" type="number" placeholder="Abhi diya (khali = poora)"></div>
    <div class="row" style="margin-top:10px"><button onclick="poReceiveSave('${oid}')">Receive save</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function poReceiveSave(oid) {
  const o = S.orders.find(x => x.id === oid); if (!o) return;
  const items = (o.items || []).map(x => ({ ...x })), lines = [], seen = new Set();
  for (let i = 0; i < items.length; i++) {
    const it = items[i], left = Math.max(0, N(it.qty) - N(it.recv));
    if (it.kind === "phone") {
      const el = document.getElementById("rc_im_" + i);
      const ims = [...new Set(((el && el.value.match(/\d{15}/g)) || []))];
      if (!ims.length) continue;
      if (ims.length > left) return alert(`${it.name}: ${left} se zyada IMEI nahi aa sakte.`);
      const bad = ims.filter(im => S.units.some(u => u.id === im) || seen.has(im));
      if (bad.length) return alert("Ye IMEI pehle se stock mein hain ya list mein doharaye gaye:\n" + bad.join("\n"));
      ims.forEach(im => seen.add(im));
      lines.push({ kind: "phone", name: it.name, variant: it.variant || "", qty: ims.length, cost: N(it.cost), price: 0, imeis: ims });
      it.recv = N(it.recv) + ims.length;
    } else {
      const el = document.getElementById("rc_q_" + i);
      const q = Math.min(left, Math.max(0, parseInt(el ? el.value : "0", 10) || 0));
      if (!q) continue;
      lines.push({ kind: "acc", name: it.name, variant: it.variant || "", qty: q, cost: N(it.cost), price: 0, imeis: [] });
      it.recv = N(it.recv) + q;
    }
  }
  if (!lines.length) return alert("Koi maal entry nahi hua.");
  commitPurchase(lines, { supId: o.supplierId || "", supNew: "", supName: o.supplierName || "", ref: ($("#rc_ref").value || "").trim(), tax: $("#rc_tax").value, paid: $("#rc_paid").value, poId: oid });
  const status = items.every(x => N(x.recv) >= N(x.qty)) ? "received" : "open";
  rf("orders", oid).update({ items, status }).catch(e => alert(e.message));
  closeModal();
  alert("Maal receive ho gaya" + (status === "received" ? " (PO poora ho gaya)." : "."));
}
function poCancel(oid) {
  if (!can("po") || !confirm("Ye PO cancel karein?")) return;
  rf("orders", oid).update({ status: "cancelled" }).then(() => logAct("po", "PO cancel", oid)).catch(e => alert(e.message));
}

// ----- supplier wapsi: maal supplier ko wapas. mode adjust = hum ne dena kam; cash = supplier ne cash diya -----
let sretDraft = { supId: "", mode: "adjust", items: [] };
function sretListHtml() {
  const rs = S.supRets.slice().sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, 20);
  return `<table>${rs.map(r => `<tr><td>${esc(r.date || "")} ${esc(r.supplierName || "")}<div class="mut">${(r.items || []).length} items | ${r.mode === "cash" ? "cash mila" : "hisaab mein kami"}</div></td><td>${money(r.amount)}</td></tr>`).join("") || `<tr><td class="mut">Koi wapsi nahi</td></tr>`}</table>`;
}
function sretOpen(supId) {
  if (!can("ret")) return;
  sretDraft = { supId: supId || "", mode: "adjust", items: [] };
  sretRender();
}
function sretRender() {
  const br = devBranch();
  const sups = S.suppliers.map(s => `<option value="${s.id}" ${s.id === sretDraft.supId ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  const accs = S.products.filter(p => p.kind !== "phone" && bqty(p, br) > 0);
  const rows = sretDraft.items.map((it, i) => `<tr><td>${esc(it.name)}${it.imei ? `<div class="mut">${esc(it.imei)}</div>` : ""}</td><td>${it.qty}</td><td>${money(it.amount)}</td>
    <td><button class="ghost" onclick="sretDraft.items.splice(${i},1);sretRender()">x</button></td></tr>`).join("");
  const total = r2(sretDraft.items.reduce((a, it) => a + it.amount, 0));
  showModal(`<b>Supplier ko wapsi (return)</b>
    <div class="row" style="margin-top:6px"><select onchange="sretDraft.supId=this.value"><option value="">-- Supplier chunein --</option>${sups}</select>
      <select onchange="sretDraft.mode=this.value"><option value="adjust" ${sretDraft.mode === "adjust" ? "selected" : ""}>Supplier ke hisaab mein kami</option><option value="cash" ${sretDraft.mode === "cash" ? "selected" : ""}>Supplier ne cash wapas diya</option></select></div>
    <div class="row" style="margin-top:8px"><input id="sr_name" list="sr_pl" placeholder="Accessory naam" style="flex:2 1 160px"><datalist id="sr_pl">${accs.map(p => `<option value="${esc(pname(p))}">`).join("")}</datalist>
      <input id="sr_qty" type="number" min="1" value="1" style="max-width:80px"><button onclick="sretAddAcc()">Add</button></div>
    <div class="row" style="margin-top:8px"><input id="sr_imei" placeholder="Phone ka IMEI" inputmode="numeric"><button onclick="sretAddImei()">IMEI add</button></div>
    ${sretDraft.items.length ? `<table style="margin-top:8px"><tr><th>Item</th><th>Qty</th><th>Amount (cost)</th><th></th></tr>${rows}</table><p>Kul: <b>${money(total)}</b></p>` : `<p class="mut">Koi item nahi</p>`}
    <div class="row" style="margin-top:10px"><button onclick="sretSave()">Wapsi save</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function sretAddAcc() {
  const br = devBranch();
  const q = Math.max(1, parseInt($("#sr_qty").value, 10) || 1), name = ($("#sr_name").value || "").trim();
  const p = S.products.find(x => x.kind !== "phone" && pname(x) === name) || S.products.find(x => x.kind !== "phone" && x.name === name);
  if (!p) return alert("Accessory ka naam list se chunein.");
  const inList = sretDraft.items.filter(i => i.productId === p.id).reduce((a, i) => a + i.qty, 0);
  if (inList + q > bqty(p, br)) return alert("Stock kam hai. Is branch mein: " + bqty(p, br));
  sretDraft.items.push({ kind: "acc", productId: p.id, name: pname(p), imei: "", qty: q, amount: r2(q * N(p.avgCost)) });
  sretRender();
}
function sretAddImei() {
  const br = devBranch(), im = ($("#sr_imei").value || "").replace(/\D/g, "");
  const u = S.units.find(x => x.id === im);
  if (!u || u.status !== "in_stock") return alert("Ye IMEI stock mein nahi hai.");
  if (brOf(u) !== br) return alert("Ye phone " + branchName(brOf(u)) + " mein hai.");
  if (sretDraft.items.some(i => i.imei === im)) return alert("Ye IMEI list mein already hai.");
  sretDraft.items.push({ kind: "unit", productId: u.productId, name: u.name, imei: im, qty: 1, amount: r2(u.cost) });
  sretRender();
}
function sretSave() {
  const sup = S.suppliers.find(x => x.id === sretDraft.supId);
  if (!sup) return alert("Supplier chunein.");
  if (!sretDraft.items.length) return alert("Koi item nahi.");
  const br = devBranch(), b = db.batch(), accAgg = {};
  const total = r2(sretDraft.items.reduce((a, i) => a + i.amount, 0));
  sretDraft.items.forEach(it => {
    if (it.kind === "acc") { accAgg[it.productId] = (accAgg[it.productId] || 0) + it.qty; return; }
    const u = S.units.find(x => x.id === it.imei);
    b.update(rf("units", it.imei), { status: "sup_return", hist: [...((u && u.hist) || []), { at: nowS(), t: "Supplier ko wapas (" + sup.name + ")" }] });
  });
  for (const pid in accAgg) { const p = S.products.find(x => x.id === pid); if (p) qtyDelta(b, p, br, -accAgg[pid]); }
  const mode = sretDraft.mode === "cash" ? "cash" : "adjust";
  b.set(root().collection("supRets").doc(), { supplierId: sup.id, supplierName: sup.name, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", branch: br, mode,
    items: sretDraft.items.map(i => ({ kind: i.kind, name: i.name, imei: i.imei, productId: i.productId, qty: i.qty, amount: i.amount })), amount: total });
  if (mode === "adjust") b.update(rf("suppliers", sup.id), { balance: FV.increment(-total) });
  b.commit().catch(e => alert("Save error: " + e.message));
  logAct("ret", `Supplier wapsi ${sup.name} ${money(total)} (${mode})`, sup.id);
  sretDraft = { supId: "", mode: "adjust", items: [] };
  closeModal();
}
