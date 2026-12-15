// ===== EXPENSES =====
const EXP_CATS = ["Rent","Bijli/Gas","Pani","Salary","Transport","Repair/Maintenance","Packing","Other"];
function vExp() {
  const m = VS.em;
  const rs = S.expenses.filter(e => (e.date || "").startsWith(m)).sort((a, b) => (b.date > a.date ? 1 : -1));
  const tot = {}; rs.forEach(e => tot[e.category] = (tot[e.category] || 0) + N(e.amount));
  return `<div class="card"><div class="row"><input id="emonth" type="month" value="${m}" onchange="VS.em=this.value;render()"></div></div>
    <div class="card"><div class="row"><select id="ecat">${EXP_CATS.map(c => `<option>${c}</option>`).join("")}</select>
      <input id="eamt" type="number" placeholder="Amount"><input id="enote" placeholder="Note"><button onclick="addExpense()">Save</button></div></div>
    <div class="card"><b>Category wise (${m})</b><table>${Object.entries(tot).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${money(v)}</td></tr>`).join("")}
      <tr><th>TOTAL</th><th>${money(Object.values(tot).reduce((a, b) => a + b, 0))}</th></tr></table></div>
    <div class="card"><table>${rs.map(e => `<tr><td>${e.date}</td><td>${esc(e.category)}</td><td>${esc(e.note)}</td><td>${money(e.amount)}</td>
      <td><button class="ghost" onclick="delExpense('${e.id}')">Delete</button></td></tr>`).join("") || `<tr><td class="mut">Is mahine koi expense nahi</td></tr>`}</table></div>`;
}
function addExpense() {
  const amt = N($("#eamt").value);
  if (amt <= 0) return alert("Amount likhein.");
  root().collection("expenses").add({ date:today(), createdAt:nowS(), category:$("#ecat").value, amount:r2(amt), note:($("#enote").value || "").trim() }).catch(e => alert(e.message));
  $("#eamt").value = ""; $("#enote").value = "";
}
function delExpense(id) { if (confirm("Ye expense delete karein?")) rf("expenses", id).delete().catch(e => alert(e.message)); }

