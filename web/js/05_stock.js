// ===== STOCK: list, search, detail, adjust, count, lost/damage, warranty =====
function vStock() {
  if (!can("stock")) return `<div class="card">Stock dekhne ki ijazat nahi.</div>`;
  const br = devBranch();
  const phones = S.products.filter(p => p.kind === "phone");
  const accs = S.products.filter(p => p.kind !== "phone").sort((a, b) => pname(a).localeCompare(pname(b)));
  const inStock = S.units.filter(u => u.status === "in_stock").sort((a, b) => a.name.localeCompare(b.name));
  const low = lowStockList();
  const adj = can("adj"), pr = can("price"), grid = viewMode() === "grid";
  return `<div class="card"><div class="row"><input id="sq" class="w" placeholder="IMEI / ITM no / QR / invoice (INV-...) / naam" onkeydown="if(event.key==='Enter')stockSearch()"><button onclick="stockSearch()">Search</button><button class="ghost" onclick="openScanner()">Scan</button></div><div id="sres" class="mut" style="margin-top:8px"></div></div>
    <div class="card"><div class="row"><button onclick="openLabels()">Labels print</button><button onclick="importOpen()">Import (CSV)</button>
      ${adj ? `<button class="ghost" onclick="stockCount()">Stock count</button><button class="ghost" onclick="backfillItemNos()">Item no lagayein</button><button class="ghost" onclick="mapCodePrompt()">QR map karein</button>` : ""}</div>
      ${low.length ? `<p class="low" style="margin-top:8px">Low stock (${low.length}): ${low.map(p => esc(pname(p)) + " = " + bqty(p, br)).join(", ")}</p>` : ""}</div>
    ${expAlertHtml()}
    <div class="card"><b>Phone models</b>${grid ? gvStockGrid(phones, true, br, adj) : `<table>${phones.map(p => `<tr><td><img class="thumb" src="${esc(thThumb(p))}" alt=""></td><td>${esc(pname(p))}</td><td>stock ${stockOf(p.id, br)} <span class="mut">(sab: ${stockOf(p.id)})</span></td><td>${money(p.price)}</td>
      <td>${pr ? `<button class="ghost" onclick="editPrice('${p.id}')">Price</button>` : ""}<button class="ghost loc-btn" title="Location" onclick="setLoc('${p.id}')">📍</button><button class="ghost loc-btn" title="Category" onclick="catOpenEdit('${p.id}')">🏷</button></td></tr>`).join("") || `<tr><td class="mut">Abhi koi phone model nahi</td></tr>`}</table>`}</div>
    <div class="card"><b>Accessories</b>${grid ? gvStockGrid(accs, false, br, adj) : `<table>${accs.map(p => `<tr><td><img class="thumb" src="${esc(thThumb(p))}" alt=""></td><td>${esc(pname(p))}<div class="mut">${esc(p.itemNo || "item no nahi")}${p.sku ? " | SKU " + esc(p.sku) : ""}</div></td>
      <td class="${bqty(p, br) <= N(p.low) ? "low" : ""}">stock ${bqty(p, br)}${Object.keys(p.qtyBy || {}).length > 1 ? `<div class="mut">kul ${N(p.qty)}</div>` : ""}</td>
      <td>${money(p.price)}</td>
      <td><div class="row">${pr ? `<button class="ghost" onclick="editPrice('${p.id}')">Price</button>` : ""}<button class="ghost loc-btn" title="Location" onclick="setLoc('${p.id}')">📍</button><button class="ghost loc-btn" title="Category" onclick="catOpenEdit('${p.id}')">🏷</button>${adj ? `<button class="ghost" onclick="adjustAcc('${p.id}')">Adjust</button><button class="ghost" onclick="setLow('${p.id}')">Low: ${N(p.low)}</button>` : ""}<button class="ghost" onclick="openLabels('${p.id}')">Label</button></div></td></tr>`).join("") || `<tr><td class="mut">Abhi koi accessory nahi</td></tr>`}</table>`}</div>
    <div class="card"><b>IMEI stock (${inStock.length})</b><table>${inStock.map(u => `<tr><td>${esc(u.name)}<div class="mut">${esc(u.id)} ${u.itemNo ? "| " + esc(u.itemNo) : ""}</div><div class="mut">${esc(branchName(brOf(u)))}${u.source === "tradein" ? " | trade-in" : ""}</div></td>
      <td>${pr ? money(u.cost) : ""}</td>
      <td><div class="row"><button class="ghost" onclick="unitDetail('${u.id}')">Detail</button>${adj ? `<button class="ghost" onclick="unitLost('${u.id}')">Lost/damage</button>` : ""}</div></td></tr>`).join("") || `<tr><td class="mut">Khali</td></tr>`}</table></div>
    <div class="card"><b>Lost / damage</b><table>${S.units.filter(u => u.status === "lost").map(u => `<tr><td>${esc(u.name)} <span class="mut">${esc(u.id)}</span></td><td>${adj ? `<button class="ghost" onclick="unitFound('${u.id}')">Wapas stock mein</button>` : ""}</td></tr>`).join("") || `<tr><td class="mut">Koi nahi</td></tr>`}</table></div>`;
}
function setRes(t) { const el = document.getElementById("sres"); if (el) el.textContent = t; }
// search: IMEI, ITM no, QR, SKU, naam, invoice
function stockSearch() {
  const q = ($("#sq").value || "").trim();
  if (!q) return;
  if (/^INV-/i.test(q)) {
    const s = S.sales.find(x => String(x.invNo).toUpperCase() === q.toUpperCase());
    if (s) return showModal(billHtml(s));
    return setRes("Bill nahi mila.");
  }
  const hit = resolveItem(q);
  if (!hit) return setRes("Nahi mila. Naya QR/barcode ho to 'QR map karein' se item se link karein.");
  if (hit.kind === "unit") return showModal(unitDetailHtml(hit.unit));
  if (hit.kind === "model") return showModal(`<b>${esc(pname(hit.product))}</b><p class="mut">Phone model hai. IMEI ke liye IMEI stock list se unit chunein.</p>`);
  return showModal(productDetailHtml(hit.product));
}
function unitDetail(id) { const u = S.units.find(x => x.id === id); if (u) showModal(unitDetailHtml(u)); }
function unitDetailHtml(u) {
  const pr = can("price"), adj = can("adj");
  const sale = u.saleId ? S.sales.find(s => s.id === u.saleId) : null;
  return `<b>${esc(u.name)}</b> <span class="pill">${esc(statusWord(u))}</span>
    <table>
      <tr><td>IMEI</td><td>${esc(u.id)}</td></tr>
      <tr><td>Item no</td><td>${esc(u.itemNo || "-")}</td></tr>
      <tr><td>Branch</td><td>${esc(branchName(brOf(u)))}</td></tr>
      ${pr ? `<tr><td>Cost</td><td>${money(u.cost)}</td></tr>` : ""}
      <tr><td>Warranty</td><td>${esc(warrantyText(u))}</td></tr>
      ${sale ? `<tr><td>Bill</td><td>${esc(sale.invNo)} ${esc(sale.customerName || "")}</td></tr>` : ""}
    </table>
    <b>History</b>
    <ul>${(u.hist || []).map(h => `<li>${esc(h.at)} - ${esc(h.t)}</li>`).join("") || `<li class="mut">Koi entry nahi</li>`}</ul>
    <div class="row">
      <a href="sms:8484?body=${esc(u.id)}"><button class="ghost">PTA check (SMS 8484)</button></a>
      ${u.status === "sold" ? `<button class="ghost" onclick="warrantyClaim('${u.id}')">Warranty claim</button>` : ""}
      ${adj && u.status === "in_stock" ? `<button class="ghost" onclick="unitLost('${u.id}')">Lost / damage</button>` : ""}
      ${adj && u.status === "lost" ? `<button class="ghost" onclick="unitFound('${u.id}')">Wapas stock mein</button>` : ""}
    </div>
    <p class="mut" style="margin-top:8px">PTA: *#06# dial karke IMEI dekhein. SMS 8484 par IMEI bhejne se PTA ka check hota hai. Result PTA se aata hai, app se nahi.</p>`;
}
function productDetailHtml(p) {
  const br = devBranch(), pr = can("price"), adj = can("adj");
  return `${thPanelHtml(p)}<b>${esc(pname(p))}</b> <span class="pill">${p.kind === "phone" ? "phone" : "accessory"}</span>
    <table><tr><td>Item no</td><td>${esc(p.itemNo || "-")}</td></tr><tr><td>Location</td><td>${esc(p.loc || "-")}</td></tr>${p.sku ? `<tr><td>SKU</td><td>${esc(p.sku)}</td></tr>` : ""}
    <tr><td>Stock (${esc(branchName(br))})</td><td>${bqty(p, br)}</td></tr>
    <tr><td>Stock (sab branches)</td><td>${N(p.qty)}</td></tr>
    <tr><td>Low alert</td><td>${N(p.low)}</td></tr>
    <tr><td>Sale price</td><td>${money(p.price)}</td></tr>
    ${pr ? `<tr><td>Avg cost</td><td>${money(p.avgCost)}</td></tr>` : ""}</table>
    ${expFormHtml(p)}
    <div class="row">${adj ? `<button class="ghost" onclick="adjustAcc('${p.id}')">Adjust</button>` : ""}${pr ? `<button class="ghost" onclick="editPrice('${p.id}')">Price</button>` : ""}<button class="ghost loc-btn" title="Location" onclick="setLoc('${p.id}')">📍</button><button class="ghost loc-btn" title="Category" onclick="catOpenEdit('${p.id}')">🏷</button><button class="ghost" onclick="openLabels('${p.id}')">Label</button></div>`;
}
function editPrice(pid) {
  if (!can("price")) return;
  const p = S.products.find(x => x.id === pid); if (!p) return;
  const v = prompt(`${pname(p)} ki nayi sale price:`, p.price); if (v === null) return;
  const np = r2(v);
  rf("products", pid).update({ price: np }).then(() => logAct("price", `${pname(p)} price ${money(p.price)} -> ${money(np)}`, pid)).catch(e => alert(e.message));
}
function setLow(pid) {
  if (!can("adj")) return;
  const p = S.products.find(x => x.id === pid); if (!p) return;
  const v = prompt(`${pname(p)} - low stock alert kis quantity par (abhi ${N(p.low)}):`, String(N(p.low))); if (v === null) return;
  rf("products", pid).update({ low: Math.max(0, parseInt(v, 10) || 0) }).catch(e => alert(e.message));
}
function adjustAcc(pid) {
  if (!can("adj")) return;
  const p = S.products.find(x => x.id === pid); if (!p) return;
  const br = devBranch(), cur = bqty(p, br);
  const v = prompt(`${pname(p)}: is branch mein abhi ${cur}. Sahi (ginti wali) quantity likhein:`, String(cur));
  if (v === null) return;
  const nq = parseInt(v, 10);
  if (!(nq >= 0)) return alert("Sahi number likhein.");
  const d = nq - cur;
  if (!d) return;
  const reason = (prompt("Wajah (jaise damaged, count, gift):", d < 0 ? "kam / damaged" : "count") || "").trim();
  const b = db.batch();
  qtyDelta(b, p, br, d);
  b.set(root().collection("adjustments").doc(), { date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", kind: "adj", productId: p.id, name: pname(p), branch: br, delta: d, before: cur, after: nq, reason });
  b.commit().catch(e => alert(e.message));
  logAct("stock", `${pname(p)} adjust ${d > 0 ? "+" : ""}${d} (${reason})`, p.id);
}
function unitLost(imei) {
  if (!can("adj")) return;
  const u = S.units.find(x => x.id === imei); if (!u) return;
  const why = prompt(`${u.name} (${imei}) ko lost/damage mark karein? Wajah likhein:`, "damaged"); if (why === null) return;
  const b = db.batch();
  b.update(rf("units", imei), { status: "lost", hist: [...(u.hist || []), { at: nowS(), t: "Lost/damage: " + why }] });
  b.set(root().collection("adjustments").doc(), { date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", kind: "lost", unitId: imei, name: u.name, branch: brOf(u), delta: -1, before: 1, after: 0, reason: why });
  b.commit().catch(e => alert(e.message));
  logAct("stock", `${u.name} ${imei} lost/damage (${why})`, imei);
  closeModal();
}
function unitFound(imei) {
  if (!can("adj")) return;
  const u = S.units.find(x => x.id === imei); if (!u) return;
  const b = db.batch();
  b.update(rf("units", imei), { status: "in_stock", hist: [...(u.hist || []), { at: nowS(), t: "Wapas stock mein" }] });
  b.set(root().collection("adjustments").doc(), { date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", kind: "found", unitId: imei, name: u.name, branch: brOf(u), delta: 1, before: 0, after: 1, reason: "wapas stock" });
  b.commit().catch(e => alert(e.message));
  logAct("stock", `${u.name} ${imei} wapas stock mein`, imei);
  closeModal();
}
// sold phone par warranty claim: repair card ban jata hai
function warrantyClaim(imei) {
  const u = S.units.find(x => x.id === imei); if (!u) return;
  const sale = u.saleId ? S.sales.find(s => s.id === u.saleId) : null;
  const no = repNo();
  root().collection("repairs").add({ no, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", custName: sale ? (sale.customerName || "") : "", phone: sale ? (sale.phone || "") : "",
    imei, model: u.name, problem: "Warranty claim", estimate: 0, advance: 0, labour: 0, parts: [], status: "received", saleId: "", branch: devBranch() }).catch(e => alert(e.message));
  rf("units", imei).update({ hist: [...(u.hist || []), { at: nowS(), t: "Warranty claim (repair card " + no + ")" }] }).catch(() => {});
  logAct("repair", `Warranty claim ${u.name} ${imei} (${no})`, imei);
  alert("Warranty claim ka repair card ban gaya: " + no);
}

// ----- stock count -----
function stockCount() {
  if (!can("adj")) return;
  const br = devBranch();
  const accs = S.products.filter(p => p.kind !== "phone").sort((a, b) => pname(a).localeCompare(pname(b)));
  const phones = S.units.filter(u => u.status === "in_stock" && brOf(u) === br);
  showModal(`<b>Stock count (${esc(branchName(br))})</b>
    <p class="mut">Accessories: sirf wo khane bharein jo ginti kiye hain. Khali chhode hue par koi change nahi hoga.</p>
    <table><tr><th>Item</th><th>System</th><th>Ginti</th></tr>${accs.map(p => `<tr><td>${esc(pname(p))}</td><td>${bqty(p, br)}</td><td><input type="number" min="0" id="cnt_${p.id}" style="max-width:90px"></td></tr>`).join("") || `<tr><td class="mut" colspan="3">Accessory nahi</td></tr>`}</table>
    <p class="mut" style="margin-top:8px">Phones: jo IMEI haath se gine hain unhe paste karein (system mein ${phones.length} hain).</p>
    <textarea id="cnt_imei" rows="3" class="w" placeholder="IMEI list (comma / nayi line)"></textarea>
    <div class="row" style="margin-top:10px"><button onclick="saveCount()">Count save</button></div>`);
}
function saveCount() {
  const br = devBranch(), b = db.batch();
  let n = 0;
  S.products.filter(p => p.kind !== "phone").forEach(p => {
    const el = document.getElementById("cnt_" + p.id);
    if (!el || el.value === "") return;
    const cur = bqty(p, br), nq = parseInt(el.value, 10), d = nq - cur;
    if (!d) return;
    qtyDelta(b, p, br, d); n++;
    b.set(root().collection("adjustments").doc(), { date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", kind: "adj", productId: p.id, name: pname(p), branch: br, delta: d, before: cur, after: nq, reason: "stock count" });
  });
  const found = new Set((document.getElementById("cnt_imei").value.match(/\d{15}/g)) || []);
  const phones = S.units.filter(u => u.status === "in_stock" && brOf(u) === br);
  const missing = phones.filter(u => !found.has(u.id));
  if (found.size && missing.length && confirm(`Ye ${missing.length} phone system mein hain par ginti mein nahi aaye. Inhe lost/damage mark karein?\n` + missing.slice(0, 10).map(u => u.name + " " + u.id).join("\n"))) {
    missing.forEach(u => { b.update(rf("units", u.id), { status: "lost", hist: [...(u.hist || []), { at: nowS(), t: "Count mein nahi mila" }] }); n++; });
  }
  const extra = [...found].filter(im => !phones.some(u => u.id === im));
  if (extra.length) alert("Ye IMEI is branch ke stock mein system se match nahi hue (check karein):\n" + extra.join("\n"));
  if (!n) return alert("Koi change nahi hua.");
  b.commit().catch(e => alert(e.message));
  logAct("stock", `Stock count (${n} change)`, br);
  closeModal();
}
