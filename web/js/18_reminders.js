// ===== REMINDERS: udhaar aur EMI overdue ke WhatsApp messages (payment details ke saath) =====
// WhatsApp app khud auto nahi bhejta: har message ek tap mein khulta hai (wa.me link)
function custReminderText(c) {
  const pi = payInfoLines();
  return `Assalam o alaikum ${c.name}. ${S.shop.name || "Hamari dukaan"} ka aap ka baqi udhaar Rs ${r2(c.balance).toFixed(2)} hai. Meherbani kar ke jald ada karein.` + (pi.length ? " Payment ke liye: " + pi.join(", ") + "." : "") + " Shukriya.";
}
function remindHref(c) {
  return c.phone ? `https://wa.me/${c.phone}?text=${encodeURIComponent(custReminderText(c))}` : "#";
}
function reminderList() {
  return {
    cust: S.customers.filter(c => N(c.balance) > 0).sort((a, b) => N(b.balance) - N(a.balance)),
    emi: emiPlans().filter(p => p.left > 0 && p.overAmt > 0)
  };
}
function remindersCount() { const r = reminderList(); return r.cust.length + r.emi.length; }
function vRem() {
  if (!can("rem")) return `<div class="card">Reminders dekhne ki ijazat nahi.</div>`;
  const r = reminderList();
  return `<div class="card"><b>Reminders (WhatsApp)</b>
    <p class="mut">Har message ek tap mein WhatsApp par khulta hai, aap bhejte hain. Payment ki details message mein shamil hain (Settings mein bharein).</p>
    <div class="row"><button class="ghost" onclick="copyReminders()">Sab ki list copy</button></div></div>
    <div class="card"><b>Udhaar wale customers (${r.cust.length})</b><table>${r.cust.map(c => `<tr><td>${esc(c.name)}<div class="mut">${esc(c.phone || "phone nahi")}</div></td>
      <td>${money(c.balance)}</td><td>${c.phone ? `<a href="${remindHref(c)}" target="_blank"><button class="ghost">WhatsApp</button></a>` : ""}</td></tr>`).join("") || `<tr><td class="mut">Koi udhaar baqi nahi</td></tr>`}</table></div>
    <div class="card"><b>EMI overdue (${r.emi.length})</b><table>${r.emi.map(p => `<tr><td>${esc(p.customerName)}<div class="mut">${esc(p.invNo)} | pehli overdue kisht ${esc(p.overdue[0] ? p.overdue[0].due : "")}</div></td>
      <td>${money(p.overAmt)}</td><td>${p.phone ? `<a href="${emiRemindHref(p)}" target="_blank"><button class="ghost">WhatsApp</button></a>` : ""}</td></tr>`).join("") || `<tr><td class="mut">Koi overdue kisht nahi</td></tr>`}</table></div>`;
}
function copyReminders() {
  const r = reminderList();
  const t = r.cust.map(c => `${c.name} | ${c.phone || "-"} | Rs ${r2(c.balance).toFixed(2)}`)
    .concat(r.emi.map(p => `${p.customerName} | ${p.phone || "-"} | EMI overdue Rs ${p.overAmt.toFixed(2)}`)).join("\n");
  if (navigator.clipboard) navigator.clipboard.writeText(t);
  alert("List copy ho gayi.");
}
