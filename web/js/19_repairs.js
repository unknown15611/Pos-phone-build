// ===== REPAIRS: job card (RJ no), parts + labour, status, deliver (bill usi sale engine se) =====
const REP_ST = { received: "Aaya", repairing: "Kaam ho raha", ready: "Tayyar", delivered: "Diya gaya" };
let repLast = 0, repDraft = null, repDeliverDraft = null;
// RJ-<devId>-0001 (har device ka apna counter; ek hi device par jaldi jaldi bhi unique)
function repNo() {
  const pre = "RJ-" + devId + "-";
  let mx = repLast;
  S.repairs.forEach(r => { if (String(r.no || "").startsWith(pre)) mx = Math.max(mx, parseInt(String(r.no).slice(pre.length), 10) || 0); });
  repLast = mx + 1;
  return pre + String(repLast).padStart(4, "0");
}
function repTotals(r) {
  const parts = r2((r.parts || []).reduce((a, p) => a + N(p.qty) * N(p.price), 0));
  const total = r2(parts + N(r.labour));
  return { parts, total, left: Math.max(0, r2(total - N(r.advance))) };
}
function vRepair() {
  if (!can("repair")) return `<div class="card">Repairs dekhne ki ijazat nahi.</div>`;
  const open = S.repairs.filter(r => r.status !== "delivered").sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  const done = S.repairs.filter(r => r.status === "delivered").sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, 30);
  return `<div class="card"><b>Naya repair card (job card)</b>
      <div class="row" style="margin-top:6px"><input id="rp_name" placeholder="Customer naam"><input id="rp_phone" placeholder="Phone" inputmode="tel"><input id="rp_imei" placeholder="IMEI (optional)" inputmode="numeric"></div>
      <div class="row" style="margin-top:8px"><input id="rp_model" placeholder="Model (Samsung A15)"><input id="rp_prob" placeholder="Masla (screen, charging...)"></div>
      <div class="row" style="margin-top:8px"><input id="rp_est" type="number" min="0" placeholder="Andazan (Rs)" style="max-width:150px"><input id="rp_adv" type="number" min="0" placeholder="Advance (Rs)" style="max-width:150px"><button onclick="repAdd()">Card banayein</button></div></div>
    <div class="card"><b>Khuli repairs (${open.length})</b>${open.map(repHtml).join("") || `<p class="mut">Koi khuli repair nahi</p>`}</div>
    <div class="card"><b>Diye gaye (recent)</b><table>${done.map(r => `<tr><td>${esc(r.no)} ${esc(r.model)}<div class="mut">${esc(r.custName || "")} | ${esc(r.date || "")}</div></td>
      <td>${money(r.total || 0)}</td><td><button class="ghost" onclick="repPrint('${r.id}')">Card print</button></td></tr>`).join("") || `<tr><td class="mut">Abhi koi nahi</td></tr>`}</table></div>`;
}
function repHtml(r) {
  const t = repTotals(r);
  return `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
    <div><b>${esc(r.no)}</b> ${esc(r.model || "")} <span class="pill">${esc(REP_ST[r.status] || r.status)}</span></div>
    <div class="mut">${esc(r.custName || "")} ${esc(r.phone || "")}${r.imei ? " | IMEI " + esc(r.imei) : ""} | ${esc(r.problem || "")}</div>
    <div class="mut">Andazan ${money(r.estimate)} | Advance ${money(r.advance)} | Parts ${money(t.parts)} | Labour ${money(r.labour)} | Total ${money(t.total)}</div>
    <div class="row" style="margin-top:6px">
      <select onchange="repStatus('${r.id}',this.value)">${Object.keys(REP_ST).filter(k => k !== "delivered").map(k => `<option value="${k}" ${r.status === k ? "selected" : ""}>${REP_ST[k]}</option>`).join("")}</select>
      <button class="ghost" onclick="repParts('${r.id}')">Parts / labour</button>
      <button class="ghost" onclick="repPrint('${r.id}')">Card print</button>
      <button onclick="repDeliver('${r.id}')">Deliver + bill</button></div></div>`;
}
function repAdd() {
  const custName = ($("#rp_name").value || "").trim(), phone = digits($("#rp_phone").value);
  const model = ($("#rp_model").value || "").trim(), problem = ($("#rp_prob").value || "").trim();
  const estimate = r2($("#rp_est").value), advance = r2($("#rp_adv").value), imei = ($("#rp_imei").value || "").replace(/\D/g, "");
  if (!model) return alert("Phone ka model likhein.");
  if (!custName && !phone) return alert("Customer ka naam ya phone likhein.");
  if (imei && imei.length !== 15) return alert("IMEI 15 digit ka hona chahiye (ya khali chhod dein).");
  const no = repNo();
  root().collection("repairs").add({ no, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "", custName, phone, imei, model, problem,
    estimate, advance, labour: 0, parts: [], status: "received", saleId: "", branch: devBranch() })
    .then(() => logAct("repair", `Repair card ${no} ${model}`, no)).catch(e => alert(e.message));
  ["rp_name","rp_phone","rp_imei","rp_model","rp_prob","rp_est","rp_adv"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  alert("Repair card ban gaya: " + no + (advance ? " (advance " + money(advance) + " cash mein)" : ""));
}
function repStatus(id, st) {
  if (!REP_ST[st] || st === "delivered") return;
  rf("repairs", id).update({ status: st }).then(() => logAct("repair", `Status ${REP_ST[st]}`, id)).catch(e => alert(e.message));
}

// ----- parts aur labour -----
function repParts(id) {
  const r = S.repairs.find(x => x.id === id); if (!r) return;
  repDraft = { id, parts: (r.parts || []).map(p => ({ ...p })), labour: N(r.labour) };
  repPartsRender();
}
function repPartsRender() {
  const le = document.getElementById("rq_lab"); if (le && repDraft) repDraft.labour = r2(le.value);
  const br = devBranch(), accs = S.products.filter(p => p.kind !== "phone" && bqty(p, br) > 0);
  const rows = repDraft.parts.map((p, i) => `<tr><td>${esc(p.name)}</td><td>${p.qty}</td><td>${money(p.price)}</td><td><button class="ghost" onclick="repDraft.parts.splice(${i},1);repPartsRender()">x</button></td></tr>`).join("");
  showModal(`<b>Parts aur labour</b>
    <div class="row" style="margin-top:6px"><input id="rq_name" list="rq_pl" placeholder="Accessory / part naam" style="flex:2 1 160px"><datalist id="rq_pl">${accs.map(p => `<option value="${esc(pname(p))}">`).join("")}</datalist>
      <input id="rq_qty" type="number" min="1" value="1" style="max-width:80px"><button onclick="repPartAdd()">Part add</button></div>
    <table style="margin-top:8px"><tr><th>Part</th><th>Qty</th><th>Price</th><th></th></tr>${rows || `<tr><td class="mut" colspan="4">Koi part nahi</td></tr>`}</table>
    <div class="row" style="margin-top:8px"><input id="rq_lab" type="number" min="0" value="${repDraft.labour || ""}" placeholder="Labour (Rs)" style="max-width:180px"></div>
    <div class="row" style="margin-top:10px"><button onclick="repPartsSave()">Save</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function repPartAdd() {
  const br = devBranch(), name = ($("#rq_name").value || "").trim(), q = Math.max(1, parseInt($("#rq_qty").value, 10) || 1);
  const p = S.products.find(x => x.kind !== "phone" && pname(x) === name) || S.products.find(x => x.kind !== "phone" && x.name === name);
  if (!p) return alert("Accessory ka naam list se chunein.");
  const have = repDraft.parts.filter(x => x.productId === p.id).reduce((a, x) => a + x.qty, 0);
  if (have + q > bqty(p, br)) return alert("Stock kam hai. Is branch mein: " + bqty(p, br));
  repDraft.parts.push({ productId: p.id, name: pname(p), qty: q, price: N(p.price), cost: N(p.avgCost) });
  repPartsRender();
}
function repPartsSave() {
  const le = document.getElementById("rq_lab"); if (le) repDraft.labour = r2(le.value);
  rf("repairs", repDraft.id).update({ parts: repDraft.parts, labour: repDraft.labour })
    .then(() => logAct("repair", "Parts/labour update", repDraft.id)).catch(e => alert(e.message));
  repDraft = null;
  closeModal();
}

// ----- deliver: parts + labour ka bill usi sale engine (commitSale) se; advance "radv" payment ban kar katt jata hai -----
function repDeliver(id) {
  if (!can("repair") || !can("sale")) return;
  const r = S.repairs.find(x => x.id === id); if (!r) return;
  if (r.saleId) return alert("Ye repair pehle deliver ho chuki hai.");
  const br = devBranch(), lines = [];
  (r.parts || []).forEach(p => {
    const pr = S.products.find(x => x.id === p.productId);
    if (!pr || bqty(pr, br) < N(p.qty)) return;
    lines.push({ kind: "acc", productId: p.productId, name: p.name, imei: "", itemNo: pr.itemNo || "", qty: N(p.qty), price: N(p.price), cost: N(p.cost) });
  });
  if ((r.parts || []).length !== lines.length) return alert("Kuch parts stock mein kam hain. Stock check karein.");
  if (N(r.labour) > 0) lines.push({ kind: "svc", productId: "", name: "Labour (" + r.no + ")", imei: "", itemNo: "", qty: 1, price: N(r.labour), cost: 0 });
  if (!lines.length) return alert("Parts ya labour likhein (Parts / labour button).");
  repDeliverDraft = { id, lines, adv: N(r.advance), method: "cash" };
  repDeliverRender();
}
function repDeliverRender() {
  const d = repDeliverDraft; if (!d) return;
  const r = S.repairs.find(x => x.id === d.id); if (!r) return closeModal();
  const c = calcSale(d.lines, { disc: "", pays: [{ m: "radv", a: d.adv }, { m: d.method, a: "" }], emi: false, voucher: null, trade: null });
  showModal(`<b>Deliver: ${esc(r.no)} ${esc(r.model || "")}</b>
    <table>${d.lines.map(l => `<tr><td>${esc(l.name)}</td><td>${l.qty}</td><td>${money(l.qty * l.price)}</td></tr>`).join("")}
      <tr><td>Tax (${c.t.rate}%)</td><td></td><td>${money(c.t.tax)}</td></tr><tr><th>TOTAL</th><th></th><th>${money(c.t.total)}</th></tr>
      <tr><td>Advance (pehle diya)</td><td></td><td>${money(d.adv)}</td></tr></table>
    <div class="row" style="margin-top:8px"><select onchange="repDeliverDraft.method=this.value;repDeliverRender()">${PAY_IN.map(([k, l]) => `<option value="${k}" ${k === d.method ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span>${c.balance > 0 ? `<b class="low">Baqi udhaar ${money(c.balance)}</b>` : (c.change > 0 ? `Wapas: ${money(c.change)}` : `<span class="good">Poora ada</span>`)}</span></div>
    <div class="row" style="margin-top:8px"><input id="dl_phone" placeholder="Customer phone (udhaar ke liye zaroori)" value="${esc(r.phone || "")}"></div>
    <div class="row" style="margin-top:10px"><button onclick="repDeliverSave()">Bill banayein aur deliver</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function repDeliverSave() {
  const d = repDeliverDraft; if (!d) return;
  const r = S.repairs.find(x => x.id === d.id); if (!r) return;
  const phone = digits(($("#dl_phone") || {}).value || r.phone || "");
  const cust = phone ? custByPhone(phone) : null;
  const c = calcSale(d.lines, { disc: "", pays: [{ m: "radv", a: d.adv }, { m: d.method, a: "" }], emi: false, voucher: null, trade: null });
  if (c.balance > 0 && !phone) return alert("Udhaar ke liye customer phone zaroori hai.");
  const sale = commitSale(d.lines, c, { phone, cust, cname: r.custName || "", ccnic: "", emi: null, gName: "", gPhone: "", trade: null });
  rf("repairs", d.id).update({ status: "delivered", saleId: sale.id, total: c.t.total }).catch(e => alert(e.message));
  if (c.rows.some(x => x.m === "cash" && x.val > 0)) drawerAuto();
  repDeliverDraft = null;
  closeModal();
  showModal(billHtml(sale));
  render(true);
}
function repPrint(id) {
  const r = S.repairs.find(x => x.id === id); if (!r) return;
  const R = (a, b) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
  const html = `<div class="rcpt p80"><div class="c"><b>${esc(S.shop.name || "Shop")}</b></div><div class="c">REPAIR JOB CARD</div><hr>
    ${R("Card no", r.no)}${R("Tareekh", r.date || "")}${R("Customer", r.custName || "-")}${R("Phone", r.phone || "-")}<hr>
    <div>${esc(r.model || "")}</div>${r.imei ? `<div>IMEI ${esc(r.imei)}</div>` : ""}<div>Masla: ${esc(r.problem || "-")}</div><hr>
    ${R("Andazan", money(r.estimate).replace("Rs. ", ""))}${R("Advance", money(r.advance).replace("Rs. ", ""))}
    <div class="c" style="margin-top:6px">Card ke bagair phone wapas nahi hoga. Shukriya.</div></div>`;
  printWith("@page{size:80mm auto;margin:2mm}", html);
}
