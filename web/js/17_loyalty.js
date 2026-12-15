// ===== LOYALTY: vouchers (discount codes) aur gift cards. Points customers ke page par (06) =====
function genCode(prefix) { return prefix + Math.random().toString(36).slice(2, 8).toUpperCase(); }
function loyaltyHtml() {
  if (!can("loy")) return "";
  const vs = S.vouchers.slice().sort((a, b) => (a.code > b.code ? 1 : -1));
  const gs = S.giftcards.slice().sort((a, b) => (b.issued > a.issued ? 1 : -1)).slice(0, 60);
  return `<div class="card"><b>Vouchers (discount codes)</b>
      <div class="row" style="margin-top:6px"><input id="vc_code" placeholder="Code (khali = auto)" style="max-width:170px"><select id="vc_kind" style="max-width:130px"><option value="pct">% discount</option><option value="flat">Rs. discount</option></select>
      <input id="vc_val" type="number" min="0" placeholder="Value" style="max-width:110px"><input id="vc_min" type="number" min="0" placeholder="Min bill (Rs)" style="max-width:130px">
      <input id="vc_exp" type="date" title="Expiry (khali = koi nahi)" style="max-width:170px"><input id="vc_max" type="number" min="0" placeholder="Max use (0 = be-hadd)" style="max-width:160px"><button onclick="vchAdd()">Voucher banayein</button></div>
      <table style="margin-top:8px">${vs.map(v => `<tr><td>${esc(v.code)}<div class="mut">${v.kind === "pct" ? N(v.val) + "%" : money(v.val)} | min ${money(v.min)} | ${v.expires ? "tak " + esc(v.expires) : "expiry nahi"} | use ${N(v.uses)}${N(v.maxUses) ? "/" + N(v.maxUses) : ""}${v.active === false ? " | band" : ""}</div></td>
        <td><div class="row"><button class="ghost" onclick="vchToggle('${v.id}')">${v.active === false ? "Chalu karein" : "Band karein"}</button><button class="ghost" onclick="vchDel('${v.id}')">Hatayein</button></div></td></tr>`).join("") || `<tr><td class="mut">Koi voucher nahi</td></tr>`}</table></div>
    <div class="card"><b>Gift cards</b>
      <div class="row" style="margin-top:6px"><input id="gc_amt" type="number" min="1" placeholder="Rakam (Rs)" style="max-width:150px"><input id="gc_phone" placeholder="Customer phone (optional)" inputmode="tel" style="max-width:220px">
      <button onclick="gcAdd()">Gift card bechein</button></div>
      <table style="margin-top:8px">${gs.map(g => `<tr><td>${esc(g.code)}<div class="mut">balance ${money(g.balance)} | bika ${money(g.amount)} (${esc(g.issued || "")})</div></td>
        <td><div class="row"><button class="ghost" onclick="gcTopup('${g.id}')">Top-up</button></div></td></tr>`).join("") || `<tr><td class="mut">Koi gift card nahi</td></tr>`}</table></div>`;
}
function vchAdd() {
  const code = (($("#vc_code").value || "").trim().toUpperCase()) || genCode("V");
  const kind = $("#vc_kind").value === "flat" ? "flat" : "pct";
  const val = r2($("#vc_val").value), min = r2($("#vc_min").value), expires = $("#vc_exp").value || "";
  const maxUses = Math.max(0, parseInt($("#vc_max").value, 10) || 0);
  if (!(val > 0)) return alert("Value likhein.");
  if (kind === "pct" && val > 100) return alert("% 100 se zyada nahi ho sakta.");
  if (S.vouchers.some(v => v.code === code)) return alert("Ye code pehle se hai.");
  root().collection("vouchers").add({ code, kind, val, min, expires, maxUses, uses: 0, active: true, createdAt: nowS() })
    .then(() => logAct("loy", `Voucher ${code}`, code)).catch(e => alert(e.message));
  ["vc_code", "vc_val", "vc_min", "vc_exp", "vc_max"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
}
function vchToggle(id) {
  const v = S.vouchers.find(x => x.id === id); if (!v) return;
  rf("vouchers", id).update({ active: v.active === false }).then(() => logAct("loy", `Voucher ${v.code} ${v.active === false ? "chalu" : "band"}`, id)).catch(e => alert(e.message));
}
function vchDel(id) { if (confirm("Ye voucher hatayein?")) rf("vouchers", id).delete().catch(e => alert(e.message)); }

// gift card: bechne par cash/digital entry (Roznamcha mein giftcards.issued + amount se); top-up ka alag record (topups)
function gcAdd() {
  const amt = r2($("#gc_amt").value);
  if (!(amt > 0)) return alert("Rakam likhein.");
  const phone = digits($("#gc_phone").value);
  const cust = phone ? S.customers.find(c => c.phone === phone) : null;
  if (phone && !cust) return alert("Ye phone customer list mein nahi. Pehle customer banayein ya khali chhod dein.");
  const m = askMethod(); if (!m) return;
  let code = genCode("G");
  while (S.giftcards.some(g => g.code === code)) code = genCode("G");
  root().collection("giftcards").add({ code, balance: amt, amount: amt, issued: today(), createdAt: nowS(), by: ACC ? ACC.email : "", customerId: cust ? cust.id : "", method: m, topups: [] })
    .then(() => logAct("loy", `Gift card ${code} ${money(amt)}`, code)).catch(e => alert(e.message));
  $("#gc_amt").value = ""; $("#gc_phone").value = "";
  alert("Gift card code: " + code + " (customer ko bata dein)");
}
function gcTopup(id) {
  const g = S.giftcards.find(x => x.id === id); if (!g) return;
  const amt = r2(prompt(`${g.code} mein top-up rakam (abhi ${money(g.balance)}):`) || 0);
  if (amt <= 0) return;
  const m = askMethod(); if (!m) return;
  const topups = (g.topups || []).concat([{ date: today(), at: nowS(), amt, m }]);
  rf("giftcards", id).update({ balance: FV.increment(amt), topups })
    .then(() => logAct("loy", `Gift card ${g.code} top-up ${money(amt)}`, id)).catch(e => alert(e.message));
}
