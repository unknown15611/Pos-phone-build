// ===== BRANCHES (device ki branch, stock branch-wise, transfer) aur LOG (activity) =====
function devBranchSet(id) {
  lsSet("pos_branch_" + (currentProfile ? currentProfile.id : "x"), id);
  render(true);
}
function vBranch() {
  if (!can("branch")) return `<div class="card">Branches sirf manager aur owner ke liye.</div>`;
  const brs = branchList(), cur = devBranch();
  const accs = S.products.filter(p => p.kind !== "phone").sort((a, b) => pname(a).localeCompare(pname(b)));
  const phonesIn = bid => S.units.filter(u => u.status === "in_stock" && brOf(u) === bid).length;
  const opts = brs.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("");
  return `<div class="card"><b>Is device ki branch</b> <select onchange="devBranchSet(this.value)">${brs.map(b => `<option value="${esc(b.id)}" ${b.id === cur ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>
      <p class="mut">Sale, buying, stock aur bills is device ki branch ke hisaab se chalte hain. Nayi branch Settings mein owner banata hai.</p></div>
    <div class="card"><b>Stock branch wise</b><table><tr><th>Item</th>${brs.map(b => `<th>${esc(b.name)}</th>`).join("")}<th>Kul</th></tr>
      ${accs.map(p => `<tr><td>${esc(pname(p))}</td>${brs.map(b => `<td>${bqty(p, b.id)}</td>`).join("")}<td>${N(p.qty)}</td></tr>`).join("")}
      <tr><th>Phones (IMEI)</th>${brs.map(b => `<th>${phonesIn(b.id)}</th>`).join("")}<th>${S.units.filter(u => u.status === "in_stock").length}</th></tr></table></div>
    <div class="card"><b>Transfer (ek entry)</b>
      <div class="row" style="margin-top:6px"><select id="trFrom">${opts}</select><span>to</span><select id="trTo">${opts}</select></div>
      <div class="row" style="margin-top:8px"><select id="trKind" style="max-width:160px"><option value="acc">Accessory</option><option value="unit">Phone (IMEI)</option></select>
      <input id="trItem" list="trPl" placeholder="Accessory naam ya phone ka IMEI"><datalist id="trPl">${accs.map(p => `<option value="${esc(pname(p))}">`).join("")}</datalist>
      <input id="trQty" type="number" min="1" value="1" style="max-width:90px"><button onclick="transferSave()">Transfer karein</button></div></div>
    <div class="card"><b>Recent transfers</b><table>${S.transfers.slice().sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, 30).map(t => `<tr>
      <td>${esc(t.date || "")}</td><td>${esc(branchName(t.from))} to ${esc(branchName(t.to))}</td>
      <td>${esc((t.items || []).map(i => i.kind === "unit" ? i.name + " [" + i.imei + "]" : i.name + " x" + i.qty).join(", "))}</td></tr>`).join("") || `<tr><td class="mut">Koi transfer nahi</td></tr>`}</table></div>`;
}
function transferSave() {
  if (!can("branch")) return;
  const from = $("#trFrom").value, to = $("#trTo").value, kind = $("#trKind").value, item = ($("#trItem").value || "").trim();
  if (from === to) return alert("Dono branch alag chunein.");
  const b = db.batch(), dt = { date: today(), createdAt: nowS(), from, to, by: ACC ? ACC.email : "" };
  if (kind === "unit") {
    const im = item.replace(/\D/g, ""), u = S.units.find(x => x.id === im);
    if (!u || u.status !== "in_stock") return alert("Ye IMEI stock mein nahi hai.");
    if (brOf(u) !== from) return alert("Ye phone " + branchName(brOf(u)) + " mein hai. 'From' branch wahi chunein.");
    b.update(rf("units", im), { branch: to, hist: [...(u.hist || []), { at: nowS(), t: `Transfer ${branchName(from)} to ${branchName(to)}` }] });
    dt.items = [{ kind: "unit", imei: im, name: u.name, productId: u.productId, qty: 1 }];
  } else {
    const p = S.products.find(x => x.kind !== "phone" && pname(x) === item) || S.products.find(x => x.kind !== "phone" && x.name === item);
    if (!p) return alert("Accessory ka naam list se chunein.");
    const q = Math.max(1, parseInt($("#trQty").value, 10) || 1);
    if (bqty(p, from) < q) return alert("From branch mein stock kam hai: " + bqty(p, from));
    qtyMove(b, p, from, to, q);
    dt.items = [{ kind: "acc", productId: p.id, name: pname(p), qty: q }];
  }
  b.set(root().collection("transfers").doc(), dt);
  b.commit().then(() => logAct("transfer", `${branchName(from)} to ${branchName(to)}: ${dt.items[0].name}`, "")).catch(e => alert(e.message));
  $("#trItem").value = "";
}

// ----- activity log: kisne kya kiya (newest 300) -----
function logRowsHtml(list) {
  return list.map(a => `<tr><td>${esc(a.at || "")}</td><td>${esc(a.by || "")}<div class="mut">${esc(a.role || "")}</div></td>
    <td>${esc(a.action || "")}</td><td>${esc(a.text || "")}</td></tr>`).join("") || `<tr><td class="mut" colspan="4">Koi entry nahi</td></tr>`;
}
function logFilter(q) {
  const t = String(q || "").trim().toLowerCase();
  const list = S.activity.filter(a => !t || [a.by, a.action, a.text, a.role].some(v => String(v || "").toLowerCase().includes(t)));
  const el = document.getElementById("logTbl"); if (el) el.innerHTML = logRowsHtml(list);
}
function vLog() {
  if (!can("log")) return `<div class="card">Log dekhne ki ijazat nahi.</div>`;
  return `<div class="card"><input id="lq" class="w" placeholder="Search (email, action, text)" oninput="logFilter(this.value)"></div>
    <div class="card"><table id="logTbl">${logRowsHtml(S.activity)}</table></div>`;
}
