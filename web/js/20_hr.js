// ===== STAFF / PAYROLL: employees, attendance (P/A/L/H), clock in/out, advance, tankhwah, payslip =====
// Tankhwah approximation: salary x paid days / 30. Paid days = P + L + H. A = unpaid.
function myEmp() {
  const em = String((ACC && ACC.email) || "").toLowerCase();
  return S.employees.find(e => String(e.email || "").toLowerCase() === em) || null;
}
function attId(empId, d) { return empId + "_" + d; }
function clockCardHtml() {
  if (!can("att") || ROLE === "owner") return "";
  const e = myEmp();
  if (!e) return `<p class="mut">Clock-in ke liye owner aapki login email Staff/Payroll mein employee ke tor par daale.</p>`;
  const a = S.attendance.find(x => x.id === attId(e.id, today()));
  const btn = !a || !a.inAt ? `<button onclick="clockIn()">Clock in</button>` : (!a.outAt ? `<button onclick="clockOut()">Clock out</button>` : `<span class="good">Aaj ki duty khatam</span>`);
  return `<p>Clock (${esc(e.name)}): ${a && a.inAt ? "in " + esc(a.inAt) : "abhi clock-in nahi"}${a && a.outAt ? " | out " + esc(a.outAt) : ""} ${btn}</p>`;
}
function clockIn() {
  const e = myEmp(); if (!e) return alert("Employee record nahi mila.");
  const id = attId(e.id, today()), a = S.attendance.find(x => x.id === id);
  if (a && a.inAt) return alert("Aap pehle se clock-in hain.");
  rf("attendance", id).set({ empId: e.id, date: today(), status: "P", inAt: nowS().slice(11, 16), outAt: (a && a.outAt) || "", by: ACC ? ACC.email : "" }, { merge: true })
    .then(() => logAct("att", `${e.name} clock-in`, e.id)).catch(err => alert(err.message));
}
function clockOut() {
  const e = myEmp(); if (!e) return;
  const id = attId(e.id, today()), a = S.attendance.find(x => x.id === id);
  if (!a || !a.inAt) return alert("Pehle clock-in karein.");
  rf("attendance", id).set({ outAt: nowS().slice(11, 16) }, { merge: true })
    .then(() => logAct("att", `${e.name} clock-out`, e.id)).catch(err => alert(err.message));
}
function attMark(empId, st) {
  if (!can("hr")) return;
  const d = VS.ad || today();
  rf("attendance", attId(empId, d)).set({ empId, date: d, status: st, by: ACC ? ACC.email : "" }, { merge: true })
    .catch(e => alert(e.message));
}

function vHr() {
  if (!can("hr")) return `<div class="card">Staff aur payroll sirf manager aur owner ke liye.</div>`;
  const d = VS.ad || today(), m = VS.hm || today().slice(0, 7);
  const emps = S.employees.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  const act = emps.filter(e => e.active !== false);
  const paidDays = e => S.attendance.filter(a => a.empId === e.id && String(a.date || "").startsWith(m) && ["P", "L", "H"].includes(a.status)).length;
  const sumPay = (e, type) => S.payroll.filter(p => p.empId === e.id && p.month === m && p.type === type).reduce((a, p) => a + N(p.amount), 0);
  const attRows = act.map(e => {
    const a = S.attendance.find(x => x.id === attId(e.id, d)) || {};
    return `<tr><td>${esc(e.name)}</td><td>${["P", "A", "L", "H"].map(st => `<button class="${a.status === st ? "" : "ghost"}" onclick="attMark('${e.id}','${st}')">${st}</button>`).join(" ")}</td>
      <td>${esc(a.inAt || "-")} / ${esc(a.outAt || "-")}</td></tr>`;
  }).join("");
  const payRows = act.map(e => {
    const earned = r2(N(e.salary) * paidDays(e) / 30), adv = sumPay(e, "advance"), sal = sumPay(e, "salary"), due = r2(earned - adv - sal);
    return `<tr><td>${esc(e.name)}<div class="mut">paid days ${paidDays(e)} | tankhwah ${money(e.salary)}</div></td>
      <td>${money(earned)}</td><td>${money(adv)}</td><td>${money(sal)}</td><td class="${due < 0 ? "low" : ""}">${money(due)}</td>
      <td><div class="row"><button class="ghost" onclick="payAdvance('${e.id}')">Advance</button><button class="ghost" onclick="paySalary('${e.id}')">Tankhwah</button><button class="ghost" onclick="paySlip('${e.id}')">Payslip</button></div></td></tr>`;
  }).join("");
  return `<div class="card"><b>Employees</b>
      <div class="row" style="margin-top:6px"><input id="emN" placeholder="Naam"><input id="emP" placeholder="Phone" inputmode="tel"><input id="emE" type="email" placeholder="Login email (clock ke liye)"><input id="emS" type="number" min="0" placeholder="Tankhwah (monthly Rs)" style="max-width:170px"><button onclick="empAdd()">Add</button></div>
      <table style="margin-top:8px">${emps.map(e => `<tr><td>${esc(e.name)}<div class="mut">${esc(e.phone || "")} ${esc(e.email || "")} | ${money(e.salary)}/mahina${e.active === false ? " | band" : ""}</div></td>
        <td><div class="row"><button class="ghost" onclick="empSalary('${e.id}')">Tankhwah</button><button class="ghost" onclick="empToggle('${e.id}')">${e.active === false ? "Chalu karein" : "Band karein"}</button></div></td></tr>`).join("") || `<tr><td class="mut">Abhi koi employee nahi</td></tr>`}</table></div>
    <div class="card"><b>Attendance</b> <input type="date" value="${d}" onchange="VS.ad=this.value;render()">
      <table style="margin-top:6px"><tr><th>Naam</th><th>P / A / L / H</th><th>In / Out</th></tr>${attRows || `<tr><td class="mut" colspan="3">Employee nahi</td></tr>`}</table>
      <p class="mut">P = hazir, A = ghair hazir, L = chhutti (paid), H = holiday (paid). Staff khud clock-in karta hai (Dashboard par).</p></div>
    <div class="card"><b>Tankhwah aur advance</b> <input type="month" value="${m}" onchange="VS.hm=this.value;render()">
      <table style="margin-top:6px"><tr><th>Naam</th><th>Bana</th><th>Advance</th><th>Di gayi tankhwah</th><th>Baqi</th><th></th></tr>${payRows || `<tr><td class="mut" colspan="6">Employee nahi</td></tr>`}</table></div>`;
}
function empAdd() {
  if (!can("hr")) return;
  const name = ($("#emN").value || "").trim(), salary = r2($("#emS").value), email = ($("#emE").value || "").trim().toLowerCase();
  if (!name) return alert("Naam likhein.");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return alert("Email sahi nahi hai (khali chhod dein ya sahi likhein).");
  root().collection("employees").add({ name, phone: digits($("#emP").value), email, salary, active: true, joinDate: today(), createdAt: nowS() })
    .then(() => logAct("hr", `Employee add: ${name}`, name)).catch(e => alert(e.message));
  ["emN", "emP", "emE", "emS"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
}
function empSalary(id) {
  const e = S.employees.find(x => x.id === id); if (!e) return;
  const v = prompt(`${e.name} ki monthly tankhwah (abhi ${money(e.salary)}):`, String(N(e.salary))); if (v === null) return;
  rf("employees", id).update({ salary: r2(v) }).then(() => logAct("hr", `${e.name} tankhwah ${money(r2(v))}`, id)).catch(err => alert(err.message));
}
function empToggle(id) {
  const e = S.employees.find(x => x.id === id); if (!e) return;
  rf("employees", id).update({ active: e.active === false }).then(() => logAct("hr", `${e.name} ${e.active === false ? "chalu" : "band"}`, id)).catch(err => alert(err.message));
}
function payRecord(e, type, amt, note) {
  const m = VS.hm || today().slice(0, 7);
  root().collection("payroll").add({ type, empId: e.id, empName: e.name, amount: r2(amt), month: m, date: today(), createdAt: nowS(), note: note || "" })
    .then(() => logAct("pay", `${e.name} ${type === "advance" ? "advance" : "tankhwah"} ${money(amt)}`, e.id)).catch(err => alert(err.message));
}
function payAdvance(id) {
  if (!can("hr")) return;
  const e = S.employees.find(x => x.id === id); if (!e) return;
  const amt = r2(prompt(`${e.name} ko advance (Rs):`) || 0);
  if (amt <= 0) return;
  payRecord(e, "advance", amt, "");
}
function paySalary(id) {
  if (!can("hr")) return;
  const e = S.employees.find(x => x.id === id); if (!e) return;
  const m = VS.hm || today().slice(0, 7);
  const earned = r2(N(e.salary) * (S.attendance.filter(a => a.empId === e.id && String(a.date || "").startsWith(m) && ["P", "L", "H"].includes(a.status)).length) / 30);
  const adv = S.payroll.filter(p => p.empId === e.id && p.month === m && p.type === "advance").reduce((a, p) => a + N(p.amount), 0);
  const amt = r2(prompt(`${e.name} ki tankhwah (${m}). Bani ${money(earned)}, advance ${money(adv)}. Di gayi rakam:`, String(r2(earned - adv))) || 0);
  if (amt <= 0) return;
  payRecord(e, "salary", amt, "");
}
function paySlip(id) {
  const e = S.employees.find(x => x.id === id); if (!e) return;
  const m = VS.hm || today().slice(0, 7);
  const days = S.attendance.filter(a => a.empId === e.id && String(a.date || "").startsWith(m));
  const paid = days.filter(a => ["P", "L", "H"].includes(a.status)).length;
  const earned = r2(N(e.salary) * paid / 30);
  const pays = S.payroll.filter(p => p.empId === e.id && p.month === m);
  const adv = r2(pays.filter(p => p.type === "advance").reduce((a, p) => a + N(p.amount), 0));
  const sal = r2(pays.filter(p => p.type === "salary").reduce((a, p) => a + N(p.amount), 0));
  const html = `<div class="rcpt a4"><div class="c"><b>${esc(S.shop.name || "Shop")}</b></div><div class="c">Salary slip: ${esc(m)}</div><hr>
    <div><b>${esc(e.name)}</b> ${esc(e.phone || "")}</div>
    <table><tr><td>Monthly tankhwah</td><td>${money(e.salary)}</td></tr>
    <tr><td>Paid days (P/L/H)</td><td>${paid}</td></tr>
    <tr><td>Ghair hazir (A)</td><td>${days.filter(a => a.status === "A").length}</td></tr>
    <tr><td>Bani tankhwah (salary x paid days / 30)</td><td>${money(earned)}</td></tr>
    <tr><td>Advance</td><td>- ${money(adv)}</td></tr>
    <tr><td>Di gayi tankhwah</td><td>- ${money(sal)}</td></tr>
    <tr><th>Baqi</th><th>${money(r2(earned - adv - sal))}</th></tr></table></div>`;
  printWith("@page{size:A4;margin:14mm}", html);
}
