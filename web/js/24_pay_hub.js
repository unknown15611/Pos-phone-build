// ===== PAYMENTS HUB: kisht, advance, udhaar aur supplier dues ek screen par =====
// Paise ka har write purane functions se hota hai (emiPay, custPay, supPay, khata). Balance yahan direct nahi likha jata.
// customers.balance: + = customer ka udhaar (hum ko milna), - = customer ka credit (advance). Repair advance alag hai (repairs.advance).
let phSub = "kisht";
const PH_SUBS = [["kisht", "Kisht"], ["advance", "Advance"], ["udhaar", "Udhaar"], ["supplier", "Supplier"]];
const PH_PERM = { kisht: ["emi"], advance: ["cust", "repair"], udhaar: ["cust"], supplier: ["sup"] };
function phOk(sub) { return (PH_PERM[sub] || []).every(k => can(k)) && (sub !== "kisht" || featOn("emi")); }
function phSet(sub) { if (!PH_PERM[sub]) return; phSub = sub; render(true); }
function phEmpty(t, msg) { return `<p class="mut">${t ? `"${esc(t)}" ka koi match nahi` : msg}</p>`; }

// search box: input ki asal value, aur match ke liye lowercase term (vPay / phFilter dono yahin se)
function phRaw() { const el = document.getElementById("phq"); return el ? String(el.value || "") : ""; }
// naam mein text, ya phone mein (0300 likhne par 92 wali shakl bhi check hoti hai)
function phMatch(name, phone, t) {
  if (!t) return true;
  if (String(name || "").toLowerCase().includes(t)) return true;
  const d = t.replace(/\D/g, ""), ph = String(phone || "");
  return !!d && (ph.includes(d) || ph.includes(digits(t)));
}

// ----- summary: cards aur lists dono ka hisaab yahin se -----
function phTotals() {
  const td = today();
  let upcoming = 0, upN = 0;
  S.installments.forEach(i => { const l = Math.max(0, N(i.amount) - N(i.paid)); if (l > 0 && i.due >= td) { upcoming += l; upN++; } });
  const udh = S.customers.filter(c => N(c.balance) > 0), cred = S.customers.filter(c => N(c.balance) < 0);
  const repAdv = S.repairs.filter(r => r.status !== "delivered" && N(r.advance) > 0), sup = S.suppliers.filter(s => N(s.balance) > 0);
  const credit = r2(cred.reduce((a, c) => a - N(c.balance), 0)), repTot = r2(repAdv.reduce((a, r) => a + N(r.advance), 0));
  return {
    od: overdueTotals(), upcoming: r2(upcoming), upN,
    udhaar: r2(udh.reduce((a, c) => a + N(c.balance), 0)), udhN: udh.length,
    credit, creditN: cred.length, repTot, repN: repAdv.length, advance: r2(credit + repTot),
    sup: r2(sup.reduce((a, s) => a + N(s.balance), 0)), supN: sup.length
  };
}

// ----- kisht: plans customer ke hisaab se group (ek customer ke ek se zyada plan ho sakte hain) -----
function phKistGroups(t) {
  const map = {};
  emiPlans().filter(p => p.left > 0 && phMatch(p.customerName, p.phone, t)).forEach(p => {
    const key = p.customerId ? "c:" + p.customerId : "s:" + p.saleId;
    const g = map[key] || (map[key] = { name: p.customerName || "", phone: p.phone || "", plans: [], left: 0, overAmt: 0, overInv: [], firstOver: "", nextDue: "", nextAmt: 0 });
    g.plans.push(p);
    g.left = r2(g.left + p.left);
    g.overAmt = r2(g.overAmt + p.overAmt);
    if (p.overAmt > 0) { g.overInv.push(p.invNo); const d = p.overdue[0].due; if (!g.firstOver || d < g.firstOver) g.firstOver = d; }
    if (p.next) {
      if (!g.nextDue || p.next.due < g.nextDue) { g.nextDue = p.next.due; g.nextAmt = 0; }
      if (p.next.due === g.nextDue) g.nextAmt = r2(g.nextAmt + p.next.left);
    }
  });
  return Object.values(map).sort((a, b) => (b.overAmt - a.overAmt) || a.name.localeCompare(b.name));
}
// WhatsApp reminder: emiRemindHref wala message, customer ke sab plans ka ek saath
function phKistHref(g) {
  if (!g.phone) return "#";
  const shop = S.shop.name || "Shop", pi = payInfoLines();
  const payTxt = pi.length ? " Payment ke liye: " + pi.join(", ") + "." : "";
  const who = g.name ? " " + g.name : "";
  const msg = g.overAmt > 0
    ? `Assalam o alaikum${who}. Aap ki kisht (${g.overInv.join(", ")}) ${g.firstOver} se pending hai, Rs ${g.overAmt.toFixed(2)} baqi hain. Meherbani kar ke jald ada karein.${payTxt} - ${shop}`
    : `Assalam o alaikum${who}. Aap ki kisht ka baqi amount Rs ${g.left.toFixed(2)} hai${g.nextDue ? `, agli kisht ${g.nextDue} ko Rs ${g.nextAmt.toFixed(2)} hai` : ""}.${payTxt} - ${shop}`;
  return `https://wa.me/${String(g.phone).replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`;
}
function phKistHtml(t) {
  const td = today(), groups = phKistGroups(t);
  const rows = groups.map(g => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(g.name || "Customer")}</b> <span class="mut">${esc(g.phone || "phone nahi")}</span></div>
      <div>Agli kisht: ${g.nextDue ? `<b class="${g.nextDue < td ? "low" : ""}">${esc(g.nextDue)}</b> (${money(g.nextAmt)})` : "-"}
        | Overdue: <span class="${g.overAmt ? "low" : ""}">${money(g.overAmt)}</span> | Baqi kul: <b>${money(g.left)}</b></div>
      <div class="row" style="margin-top:6px">${g.plans.map(p => `<button class="ghost" onclick="emiPay('${p.saleId}')">Payment${g.plans.length > 1 ? " " + esc(p.invNo) : ""}</button>`).join("")}
        ${g.phone ? `<a href="${phKistHref(g)}" target="_blank"><button class="ghost">WhatsApp</button></a>` : ""}</div></div>`).join("");
  return `<b>Kisht wale customers (${groups.length})</b>` + (rows || phEmpty(t, "Koi kisht baqi nahi"));
}

// ----- advance: customer credit (balance < 0) aur khuli repairs ka advance. Sirf text mein batana ke kahan use hota hai -----
function phAdvHtml(t) {
  const hasKhata = typeof khata === "function";
  const cust = S.customers.filter(c => N(c.balance) < 0 && phMatch(c.name, c.phone, t)).sort((a, b) => N(a.balance) - N(b.balance));
  const reps = S.repairs.filter(r => r.status !== "delivered" && N(r.advance) > 0 && phMatch(r.custName, r.phone, t)).sort((a, b) => N(b.advance) - N(a.advance));
  const cRows = cust.map(c => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(c.name)}</b> <span class="mut">${esc(c.phone || "phone nahi")}</span></div>
      <div>Customer credit: <b>${money(-N(c.balance))}</b></div>
      <div class="mut">Sale ki payment mein "Advance (credit)" ke tor par use hota hai (customer ka phone likh kar chunein).</div>
      ${hasKhata ? `<div class="row" style="margin-top:6px"><button class="ghost" onclick="khata('${c.id}')">Khata</button></div>` : ""}</div>`).join("");
  const rRows = reps.map(r => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(r.no || "")}</b> ${esc(r.model || "")} <span class="pill">${esc(REP_ST[r.status] || r.status || "")}</span></div>
      <div class="mut">${esc(r.custName || "")} ${esc(r.phone || "")}</div>
      <div>Repair advance: <b>${money(r.advance)}</b></div>
      <div class="mut">Repair deliver karte waqt bill mein "Repair advance" ke tor par katt jata hai (Repairs tab).</div></div>`).join("");
  return `<b>Advance (${cust.length + reps.length})</b>` + (cRows + rRows || phEmpty(t, "Koi advance nahi"));
}

// ----- udhaar: customer balance > 0, sabse zyada pehle -----
function phUdhHtml(t) {
  const hasKhata = typeof khata === "function";
  const list = S.customers.filter(c => N(c.balance) > 0 && phMatch(c.name, c.phone, t)).sort((a, b) => N(b.balance) - N(a.balance));
  const emiIds = new Set(emiPlans().filter(p => p.left > 0 && p.customerId).map(p => p.customerId));
  const rows = list.map(c => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(c.name)}</b> <span class="mut">${esc(c.phone || "phone nahi")}</span></div>
      <div>Baqi: <b>${money(c.balance)}</b></div>
      ${emiIds.has(c.id) ? `<div class="mut">EMI plan bhi hai: kisht ki rakam Kisht wale Payment se dein. Yahan ka Payment kisht ko paid nahi karta.</div>` : ""}
      <div class="row" style="margin-top:6px"><button class="ghost" onclick="custPay('${c.id}')">Payment</button>
        ${hasKhata ? `<button class="ghost" onclick="khata('${c.id}')">Khata</button>` : ""}
        ${c.phone ? `<a href="${remindHref(c)}" target="_blank"><button class="ghost">WhatsApp</button></a>` : ""}</div></div>`).join("");
  return `<b>Udhaar wale customers (${list.length})</b>` + (rows || phEmpty(t, "Koi udhaar baqi nahi"));
}

// ----- supplier: hum ne dena (balance > 0) -----
function phSupHtml(t) {
  const list = S.suppliers.filter(s => N(s.balance) > 0 && phMatch(s.name, s.phone, t)).sort((a, b) => N(b.balance) - N(a.balance));
  const rows = list.map(s => `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
      <div><b>${esc(s.name)}</b> <span class="mut">${esc(s.phone || "phone nahi")}</span></div>
      <div>Hum ne dena: <b>${money(s.balance)}</b></div>
      <div class="row" style="margin-top:6px"><button class="ghost" onclick="supPay('${s.id}')">Pay</button></div></div>`).join("");
  return `<b>Supplier ko dena (${list.length})</b>` + (rows || phEmpty(t, "Kisi supplier ko dena baqi nahi"));
}

function phListHtml(t) {
  if (!phOk(phSub)) return `<p class="mut">Is section ki ijazat nahi.</p>`;
  if (phSub === "advance") return phAdvHtml(t);
  if (phSub === "udhaar") return phUdhHtml(t);
  if (phSub === "supplier") return phSupHtml(t);
  return phKistHtml(t);
}
// search box: sirf list badalti hai, input ko nahi chhedte (typing ka focus na jaye)
function phFilter() { const el = document.getElementById("phList"); if (el) el.innerHTML = phListHtml(phRaw().trim().toLowerCase()); }

function phTile(title, ok, big, rows) {
  return `<div class="card" style="margin-bottom:0"><div class="mut">${title}</div>` +
    (ok ? `<div style="font-size:18px;font-weight:700;margin:4px 0">${big}</div>${rows.map(r => `<div style="font-size:13px">${r}</div>`).join("")}` : `<div class="mut">Ijazat nahi</div>`) +
    `</div>`;
}

// ----- Payments screen (tab "pay") -----
function vPay() {
  if (!phOk(phSub)) { const first = PH_SUBS.find(([k]) => phOk(k)); if (first) phSub = first[0]; }
  if (!can("pay")) return `<div class="card">Payments dekhne ki ijazat nahi.</div>`;
  const t = phTotals(), raw = phRaw(), term = raw.trim().toLowerCase();
  const tiles = phTile("Kisht", phOk("kisht"), `<span class="${t.od.amt ? "low" : ""}">${money(t.od.amt)}</span>`,
      [`Overdue (${t.od.plans} plan)`, `Aane wali kisht: <b>${money(t.upcoming)}</b> (${t.upN})`])
    + phTile("Udhaar", phOk("udhaar"), money(t.udhaar),
      [`${t.udhN} customer ka baqi`, `EMI wale customers ka baqi bhi shamil`])
    + phTile("Advance", phOk("advance"), money(t.advance),
      [`Customer credit ${money(t.credit)} (${t.creditN} customer)`, `Repair advance ${money(t.repTot)} (${t.repN} khuli repair)`])
    + phTile("Supplier dues", phOk("supplier"), money(t.sup),
      [`${t.supN} supplier ko dena hai`]);
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:12px">${tiles}</div>
    <div class="row" style="margin-bottom:12px">${PH_SUBS.filter(([k]) => phOk(k)).map(([k, l]) => `<button class="${phSub === k ? "" : "ghost"}" aria-pressed="${phSub === k}" onclick="phSet('${k}')">${l}</button>`).join("")}</div>
    <div class="card"><input id="phq" class="w" type="search" placeholder="Naam ya phone se dhoondein" aria-label="Naam ya phone se dhoondein" value="${esc(raw)}" oninput="phFilter()"></div>
    <div class="card" id="phList">${phListHtml(term)}</div>`;
}
