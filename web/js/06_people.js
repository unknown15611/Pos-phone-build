// ===== CUSTOMERS: list, payment, points, khata / statement =====
function resizeImg(file, max, cb) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    cb(c.toDataURL("image/jpeg", 0.6)); URL.revokeObjectURL(url);
  };
  img.src = url;
}
function pickImage(max, cb) {
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
  i.onchange = () => { if (i.files[0]) resizeImg(i.files[0], max, cb); };
  i.click();
}
function vCust() {
  if (!can("cust")) return `<div class="card">Customers dekhne ki ijazat nahi.</div>`;
  return `<div class="card"><div class="row">
      <input id="nc_name" placeholder="Naam"><input id="nc_phone" placeholder="Phone" inputmode="tel"><input id="nc_cnic" placeholder="CNIC (optional)">
      <button onclick="addCustomer()">Naya customer</button></div></div>
    <div class="card"><table>${S.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => `<tr>
      <td>${c.photo ? `<img class="thumb" src="${c.photo}">` : ""} ${c.cnicPic ? `<img class="thumb" src="${c.cnicPic}" title="CNIC">` : ""}</td>
      <td>${esc(c.name)}<div class="mut">${esc(c.phone)} ${c.cnic ? "| CNIC " + esc(c.cnic) : ""}</div></td>
      <td>${N(c.balance) > 0 ? `baqi ${money(c.balance)}` : (N(c.balance) < 0 ? `credit ${money(-N(c.balance))}` : "khata saaf")}<div class="mut">Points ${N(c.points)}</div></td>
      <td><div class="row"><button class="ghost" onclick="custPay('${c.id}')">Payment</button>
        <button class="ghost" onclick="khata('${c.id}')">Khata / statement</button>
        ${c.phone && N(c.balance) > 0 ? `<a href="${remindHref(c)}" target="_blank"><button class="ghost">Reminder</button></a>` : ""}
        ${can("loy") && featOn("loyalty") ? `<button class="ghost" onclick="custPoints('${c.id}')">Points</button>` : ""}
        <button class="ghost" onclick="pickImage(240,d=>rf('customers','${c.id}').update({photo:d}))">Photo</button>
        <button class="ghost" onclick="pickImage(600,d=>rf('customers','${c.id}').update({cnicPic:d}))">CNIC pic</button></div></td></tr>`).join("") || `<tr><td class="mut">Abhi koi customer nahi</td></tr>`}</table></div>
    ${featOn("loyalty") ? loyaltyHtml() : ""}`;
}
function addCustomer() {
  const name = ($("#nc_name").value || "").trim(), phone = digits($("#nc_phone").value), cnic = ($("#nc_cnic").value || "").trim();
  if (!name || !phone) return alert("Naam aur phone likhein.");
  if (S.customers.some(c => c.phone === phone)) return alert("Ye phone pehle se customer hai.");
  ["nc_name","nc_phone","nc_cnic"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  root().collection("customers").add({ name, phone, cnic, photo: "", cnicPic: "", balance: 0, points: 0 }).catch(e => alert(e.message));
}
function custPay(cid) {
  const c = S.customers.find(x => x.id === cid); if (!c) return;
  const amt = r2(prompt(`${c.name} se payment (baqi ${money(c.balance)}):`) || 0);
  if (amt <= 0) return;
  const m = askMethod(); if (!m) return;
  const b = db.batch();
  b.update(rf("customers", cid), { balance: FV.increment(-amt) });
  b.set(root().collection("payments").doc(), { date: today(), createdAt: nowS(), party: "customer", partyId: cid, amount: amt, m });
  b.commit().catch(e => alert(e.message));
  logAct("cust", `${c.name} se payment ${money(amt)}`, cid);
}
// points khud badalne ke liye (owner/manager): + ya - number
function custPoints(cid) {
  if (!can("loy")) return;
  const c = S.customers.find(x => x.id === cid); if (!c) return;
  const v = parseInt(prompt(`${c.name} ke points abhi ${N(c.points)}. Kitne badlein? (+ ya - likhein)`, "0"), 10);
  if (!v) return;
  rf("customers", cid).update({ points: FV.increment(v) }).catch(e => alert(e.message));
  logAct("loy", `${c.name} points ${v > 0 ? "+" : ""}${v}`, cid);
}
// ----- khata (statement) -----
let lastKhataText = "";
function khataRows(cid) {
  const rows = [];
  S.sales.filter(s => s.customerId === cid).forEach(s => rows.push({ date: s.date || "", what: `Bill ${s.invNo}${s.kind === "emi" ? " (EMI)" : ""} total ${money(s.total)}`, dr: N(s.balance), cr: 0 }));
  S.payments.filter(p => p.party === "customer" && p.partyId === cid).forEach(p => rows.push({ date: p.date || "", what: p.invNo ? `Kisht payment (${p.invNo})` : "Payment", dr: 0, cr: N(p.amount) }));
  S.returns.filter(r => r.custId === cid && N(r.balanceCut) > 0).forEach(r => rows.push({ date: r.date || "", what: `Return ${r.invNo || ""}${r.mode === "cash" ? " (udhaar kam)" : " (credit)"}`, dr: 0, cr: N(r.balanceCut) }));
  rows.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
  let bal = 0;
  return rows.map(r => { bal = r2(bal + r.dr - r.cr); return { ...r, bal }; });
}
function khataTable(rows) {
  return `<table><tr><th>Date</th><th>Detail</th><th>Udhaar</th><th>Wasooli</th><th>Baqi</th></tr>${rows.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.what)}</td><td>${r.dr ? money(r.dr) : ""}</td><td>${r.cr ? money(r.cr) : ""}</td><td>${money(r.bal)}</td></tr>`).join("") || `<tr><td class="mut" colspan="5">Koi entry nahi</td></tr>`}</table>`;
}
function khata(cid) {
  const c = S.customers.find(x => x.id === cid);
  if (!c) return;
  const rows = khataRows(cid);
  lastKhataText = [`*${S.shop.name || "Shop"} - Khata*`, `${c.name} (${c.phone})`,
    ...rows.map(r => `${r.date}  ${r.what}  Udhaar ${r.dr.toFixed(2)}  Wasooli ${r.cr.toFixed(2)}  Baqi ${r.bal.toFixed(2)}`),
    `*Baqi: Rs ${r2(c.balance).toFixed(2)}*`].join("\n");
  const wa = c.phone ? `https://wa.me/${c.phone}?text=${encodeURIComponent(lastKhataText)}` : "#";
  showModal(`<b>${esc(c.name)} ka khata</b>${khataTable(rows)}
    <p class="mut">Customer record ka baqi: ${money(c.balance)} | Points: ${N(c.points)}</p>
    <div class="row"><a href="${wa}" target="_blank"><button>WhatsApp par khata bhejein</button></a><button class="ghost" onclick="copyKhata()">Copy</button><button class="ghost" onclick="printStatement('${cid}')">Print (A4 statement)</button></div>`);
}
function copyKhata() { if (navigator.clipboard) navigator.clipboard.writeText(lastKhataText); }
function printStatement(cid) {
  const c = S.customers.find(x => x.id === cid); if (!c) return;
  const rows = khataRows(cid);
  const pi = payInfoLines();
  const html = `<div class="rcpt a4"><div class="c"><b>${esc(S.shop.name || "Shop")}</b></div>
    ${S.shop.address ? `<div class="c">${esc(S.shop.address)}</div>` : ""}
    <hr><div><b>Customer:</b> ${esc(c.name)} (${esc(c.phone)})</div><div>Statement tareekh: ${today()}</div><br>
    ${khataTable(rows)}
    <p><b>Baqi: ${money(c.balance)}</b></p>
    ${pi.length ? `<p>${pi.map(x => esc(x)).join("<br>")}</p>` : ""}</div>`;
  printWith("@page{size:A4;margin:12mm}", html);
}
