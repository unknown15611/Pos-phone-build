// ===== KISAM (CATEGORY): dukaan ki kisam chunein. Kisam se features on hote hain; Settings mein har feature alag se on/off ho sakta hai. =====
// Shop doc mein do cheezein: cat (kisam ka id) aur feat ({feature: true/false}, poori list). Purani dukan (cat nahi) = "general" (sab on).
const FEAT_LIST = [
  ["emi", "EMI / kisht par bechna aur EMI tab"],
  ["tradein", "Trade-in (purana phone lena)"],
  ["loyalty", "Points / loyalty (points se payment bhi)"],
  ["repair", "Repairs (job card, parts, delivery)"],
  ["expiry", "Expiry date (dawai, khane ki cheezein) aur alert"],
  ["pay", "Payments hub (kisht, advance, udhaar, supplier due)"],
  ["ai", "AI tab aur invoice / IMEI photo (Gemini)"],
  ["thumbs", "Product thumbnails (internet ya photo se)"],
  ["hr", "Staff, payroll aur attendance"],
  ["branch", "Branches (kai dukanein ya godown)"],
  ["fbr", "FBR tab (token bill baad mein aayega)"]
];
const CAT_LIST = [
  ["general", "General (sab features on)"],
  ["mobile", "Mobile phone shop"],
  ["repair", "Mobile repair / service"],
  ["installment", "Kisht (installment) shop"],
  ["electronics", "Electronics / appliances"],
  ["hardware", "Hardware"],
  ["kiryana", "Kiryana / grocery"],
  ["medstore", "Medical store / pharmacy"]
];
const CAT_PRESET = {
  general: FEAT_LIST.map(f => f[0]),
  mobile: ["emi", "tradein", "loyalty", "pay", "ai", "thumbs", "hr", "branch", "fbr"],
  repair: ["loyalty", "repair", "pay", "ai", "hr", "fbr"],
  installment: ["emi", "tradein", "pay", "ai", "thumbs", "hr", "fbr"],
  electronics: ["tradein", "loyalty", "pay", "ai", "thumbs", "hr", "branch", "fbr"],
  hardware: ["pay", "ai", "thumbs", "hr", "branch", "fbr"],
  kiryana: ["loyalty", "expiry", "pay", "ai", "thumbs", "fbr"],
  medstore: ["loyalty", "expiry", "pay", "ai", "thumbs", "hr", "fbr"]
};
// tab ka feature: feature band ho to tab chhup jata hai (data nahi mitta, sirf screen chhupti hai)
const TAB_FEAT = { emi: "emi", repair: "repair", pay: "pay", ai: "ai", hr: "hr", branch: "branch", fbr: "fbr" };

function catKey() { const c = S.shop && S.shop.cat; return CAT_PRESET[c] ? c : "general"; }
function catLabel(c) { const x = CAT_LIST.find(e => e[0] === c); return x ? x[1] : c; }
// feature on hai ya nahi: pehle manual (shop doc), warna kisam ka default
function featOn(k) {
  const f = S.shop && S.shop.feat;
  if (f && typeof f[k] === "boolean") return f[k];
  return CAT_PRESET[catKey()].includes(k);
}
function tabOn(key) { const f = TAB_FEAT[key]; return !f || featOn(f); }
function catMap(cat) { const on = CAT_PRESET[cat] || CAT_PRESET.general, m = {}; FEAT_LIST.forEach(([k]) => { m[k] = on.includes(k); }); return m; }

// kisam badalna: us kisam ke default features lagte hain, pehle ke manual badlav reset ho jate hain
function catPick(cat) {
  if (!can("set") || !CAT_PRESET[cat] || cat === catKey()) return;
  if (!confirm("Kisam badalein: " + catLabel(cat) + "?\nFeatures us kisam ke default par chale jayenge.")) {
    const el = document.getElementById("catSel"); if (el) el.value = catKey();
    return;
  }
  root().set({ cat, feat: catMap(cat) }, { merge: true }).then(() => logAct("cats", "Kisam: " + catLabel(cat), cat)).catch(e => alert(e.message));
}
// ek feature manually on/off: sirf wahi badalta hai
function catToggle(k, on) {
  if (!can("set") || !FEAT_LIST.some(f => f[0] === k)) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // checkbox par focus ho to render ruk jata hai
  root().set({ feat: { [k]: !!on } }, { merge: true }).then(() => logAct("cats", (on ? "On" : "Off") + ": " + k, k)).catch(e => alert(e.message));
}
// kisam ke mutabiq reset: sab manual badlav hat jate hain
function catReset() {
  if (!can("set")) return;
  const cat = catKey();
  root().set({ cat, feat: catMap(cat) }, { merge: true }).then(() => logAct("cats", "Features reset: " + catLabel(cat), cat)).catch(e => alert(e.message));
}
// Settings ka card (sirf owner)
function catSetHtml() {
  if (!can("set")) return "";
  const cat = catKey(), f = (S.shop && S.shop.feat) || {};
  const opts = CAT_LIST.map(([k, l]) => `<option value="${k}" ${k === cat ? "selected" : ""}>${esc(l)}</option>`).join("");
  const rows = FEAT_LIST.map(([k, l]) => {
    const manual = typeof f[k] === "boolean" && f[k] !== CAT_PRESET[cat].includes(k);
    return `<label class="catrow"><input type="checkbox" ${featOn(k) ? "checked" : ""} onchange="catToggle('${k}',this.checked)"><span>${esc(l)}${manual ? ' <span class="mut">(manual)</span>' : ""}</span></label>`;
  }).join("");
  return `<div class="card"><b>Dukaan ki kisam (category)</b>
    <p class="mut" style="margin:6px 0">Kisam chunne se us ke features on ho jate hain. Neeche kisi bhi feature ko alag se on/off kar sakte hain.</p>
    <div class="row"><select id="catSel" onchange="catPick(this.value)">${opts}</select>
    <button class="ghost" onclick="catReset()">Kisam ke mutabiq reset</button></div>
    <div class="catgrid">${rows}</div>
    <style>.catgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px;margin-top:10px}.catrow{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line);border-radius:8px;padding:8px}</style></div>`;
}
