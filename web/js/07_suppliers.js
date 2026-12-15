// ===== SUPPLIERS: list, payment, statement (purchase order aur supplier wapsi 07b_orders.js mein) =====
function vSup() {
  if (!can("sup")) return `<div class="card">Suppliers dekhne ki ijazat nahi.</div>`;
  return `<div class="card"><div class="row"><input id="ns_name" placeholder="Supplier naam"><input id="ns_phone" placeholder="Phone">
      <input id="ns_ntn" placeholder="NTN (optional)"><input id="ns_cnic" placeholder="CNIC (optional)"><button onclick="addSupplier()">Naya supplier</button></div></div>
    <div class="card"><table>${S.suppliers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(s => `<tr>
      <td>${esc(s.name)}<div class="mut">${esc(s.phone)} ${s.ntn ? "| NTN " + esc(s.ntn) : ""}</div></td>
      <td>${N(s.balance) > 0 ? `hum ne dena ${money(s.balance)}` : (N(s.balance) < 0 ? `supplier ne dena ${money(-N(s.balance))}` : "hisaab saaf")}</td>
      <td><div class="row"><button class="ghost" onclick="supPay('${s.id}')">Payment</button>
        <button class="ghost" onclick="supStatement('${s.id}')">Statement</button>
        ${can("po") ? `<button class="ghost" onclick="poOpen('${s.id}')">Purchase order</button>` : ""}
        ${can("ret") ? `<button class="ghost" onclick="sretOpen('${s.id}')">Wapsi (return)</button>` : ""}
        <button class="ghost" onclick="pickImage(600,d=>rf('suppliers','${s.id}').update({cnicPic:d}))">CNIC pic</button></div></td></tr>`).join("") || `<tr><td class="mut">Abhi koi supplier nahi</td></tr>`}</table></div>
    <div class="card"><b>Purchase orders (khule)</b>${poListHtml()}</div>
    <div class="card"><b>Supplier wapsi (recent)</b>${sretListHtml()}</div>`;
}
function addSupplier() {
  const name = ($("#ns_name").value || "").trim();
  if (!name) return alert("Naam likhein.");
  root().collection("suppliers").add({ name, phone: digits($("#ns_phone").value), ntn: ($("#ns_ntn").value || "").trim(),
    cnic: ($("#ns_cnic").value || "").trim(), balance: 0 }).catch(e => alert(e.message));
  ["ns_name","ns_phone","ns_ntn","ns_cnic"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
}
function supPay(sid) {
  const s = S.suppliers.find(x => x.id === sid); if (!s) return;
  const amt = r2(prompt(`${s.name} ko payment (dena ${money(s.balance)}):`) || 0);
  if (amt <= 0) return;
  const m = askMethod(); if (!m) return;
  const b = db.batch();
  b.update(rf("suppliers", sid), { balance: FV.increment(-amt) });
  b.set(root().collection("payments").doc(), { date: today(), createdAt: nowS(), party: "supplier", partyId: sid, amount: amt, m });
  b.commit().catch(e => alert(e.message));
  logAct("sup", `${s.name} ko payment ${money(amt)} (${m})`, sid);
}
// supplier ka khata: kharid (add), payment aur wapsi (sub). Running balance = supplier.balance
function supRows(sid) {
  const rows = [];
  S.purchases.filter(p => p.supplierId === sid).forEach(p => rows.push({ date: p.date || "", what: `Kharid ${p.ref ? p.ref + " " : ""}(${(p.items || []).length} lines)`, add: N(p.payable), sub: N(p.paid) }));
  S.payments.filter(p => p.party === "supplier" && p.partyId === sid).forEach(p => rows.push({ date: p.date || "", what: "Payment", add: 0, sub: N(p.amount) }));
  S.supRets.filter(r => r.supplierId === sid).forEach(r => rows.push({ date: r.date || "", what: `Wapsi (${r.mode === "cash" ? "cash mila" : "hisaab mein kami"})`, add: 0, sub: r.mode === "adjust" ? N(r.amount) : 0 }));
  rows.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
  let bal = 0;
  return rows.map(r => { bal = r2(bal + r.add - r.sub); return { ...r, bal }; });
}
function supTable(rows) {
  return `<table><tr><th>Date</th><th>Detail</th><th>Kharid</th><th>Payment / wapsi</th><th>Baqi</th></tr>${rows.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.what)}</td><td>${r.add ? money(r.add) : ""}</td><td>${r.sub ? money(r.sub) : ""}</td><td>${money(r.bal)}</td></tr>`).join("") || `<tr><td class="mut" colspan="5">Koi entry nahi</td></tr>`}</table>`;
}
function supStatement(sid) {
  const s = S.suppliers.find(x => x.id === sid); if (!s) return;
  showModal(`<b>${esc(s.name)} ka hisaab</b>${supTable(supRows(sid))}
    <p class="mut">Supplier record ka baqi: ${money(s.balance)}</p>
    <div class="row"><button class="ghost" onclick="supPrint('${sid}')">Print (A4)</button></div>`);
}
function supPrint(sid) {
  const s = S.suppliers.find(x => x.id === sid); if (!s) return;
  const html = `<div class="rcpt a4"><div class="c"><b>${esc(S.shop.name || "Shop")}</b></div>
    <hr><div><b>Supplier:</b> ${esc(s.name)} ${s.phone ? "(" + esc(s.phone) + ")" : ""}</div><div>Statement tareekh: ${today()}</div><br>
    ${supTable(supRows(sid))}<p><b>Baqi (hum ne dena): ${money(s.balance)}</b></p></div>`;
  printWith("@page{size:A4;margin:12mm}", html);
}
