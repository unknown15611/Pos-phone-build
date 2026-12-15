// ===== VIEWS: products ka grid/list tareeqa, Stock cards, Sale ka Products panel =====
// thThumb(p) aur thPanelHtml(p) 26_thumbs.js mein define hain (yahan nahi).
let gvPanelOpen = false;   // Sale ka Products panel khula hai ya nahi (re-render ke baad bhi wahi rahe)

// ----- view mode: "list" (default) ya "grid", is device par save -----
function viewMode() { return lsGet("pos_view", "list") === "grid" ? "grid" : "list"; }
function setViewMode(v) { lsSet("pos_view", v === "grid" ? "grid" : "list"); render(true); }
// Settings tab mein lagane ke liye card
function viewSetHtml() {
  const cur = viewMode();
  return `<div class="card"><b>Products dikhane ka tareeqa</b>
    <p class="mut">Stock aur Sale tab mein products Grid (cards) ya List (table) mein dikhen.</p>
    <div class="row" style="margin-top:6px"><select id="gvSel" onchange="setViewMode(this.value)">
      <option value="grid" ${cur === "grid" ? "selected" : ""}>Grid</option>
      <option value="list" ${cur === "list" ? "selected" : ""}>List</option></select></div></div>`;
}

// ----- CSS (sirf gv- classes) -----
function gvCss() {
  return `<style>
.gv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.gv-card{display:flex;flex-direction:column;gap:6px;min-width:0;border:1px solid var(--line);border-radius:10px;padding:8px}
.gv-tap{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;margin:0;padding:0;background:transparent;color:var(--ink);border:0;text-align:left;white-space:normal;overflow-wrap:anywhere}
.gv-card .thumb{width:100%;height:auto;aspect-ratio:1/1}
.gv-nm{font-weight:600;overflow-wrap:anywhere}
.gv-badge{display:inline-block;padding:1px 8px;border-radius:999px;background:var(--bad);color:#fff;font-size:12px}
.gv-panel summary{cursor:pointer;font-weight:600}
.gv-scroll{max-height:45vh;overflow:auto;margin-top:8px}
.gv-sec{margin:10px 0 6px;color:var(--mut);font-size:13px;font-weight:600}
.gv-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.gv-rows{display:flex;flex-direction:column;gap:6px}
.gv-pick{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;min-width:0;padding:8px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;text-align:left;white-space:normal;overflow-wrap:anywhere}
.gv-rows .gv-pick{flex-direction:row;justify-content:space-between;align-items:center;gap:8px}
.gv-pick:disabled{opacity:.5;cursor:default}
</style>`;
}

// ----- Stock tab: grid mode ke cards (count wahi jo table mein hai) -----
function gvStockGrid(list, isPhone, br, adj) {
  if (!list.length) return `<p class="mut">${isPhone ? "Abhi koi phone model nahi" : "Abhi koi accessory nahi"}</p>`;
  const cards = list.map(p => {
    const cnt = isPhone ? stockOf(p.id, br) : bqty(p, br);
    const low = cnt <= N(p.low);
    const sub = isPhone ? `sab: ${stockOf(p.id)}` : (Object.keys(p.qtyBy || {}).length > 1 ? `kul ${N(p.qty)}` : "");
    return `<div class="gv-card">
      <button class="gv-tap" onclick="gvOpenProduct('${p.id}')">
        <img class="thumb" src="${esc(thThumb(p))}" alt="">
        <span class="gv-nm">${esc(p.name)}</span>
        ${p.variant ? `<span class="mut">${esc(p.variant)}</span>` : ""}
        <b>${money(p.price)}</b>
        <span class="${low ? "low" : ""}">stock ${cnt}${sub ? ` <span class="mut">(${sub})</span>` : ""}</span>
        ${low ? `<span class="gv-badge">Low stock</span>` : ""}
      </button>
      ${adj && !isPhone ? `<div class="row"><button class="ghost" onclick="setLow('${p.id}')">Low: ${N(p.low)}</button></div>` : ""}
    </div>`;
  }).join("");
  return `${gvCss()}<div class="gv-grid">${cards}</div>`;
}
// card par tap: wahi product detail (productDetailHtml) modal mein
function gvOpenProduct(pid) { const p = S.products.find(x => x.id === pid); if (p) showModal(productDetailHtml(p)); }

// ----- Sale tab: Products panel -----
// cart mein kya hai: accessories ki qty (productId wise) aur phone IMEIs
function gvCartState() {
  const used = {}, imei = new Set();
  cart.forEach(l => { if (l.kind === "acc") used[l.productId] = N(used[l.productId]) + N(l.qty); else if (l.imei) imei.add(l.imei); });
  return { used, imei };
}
// phones: model (productId) ke hisaab se is branch ke in-stock IMEIs
function gvPhoneGroups(br) {
  const pm = new Map(S.products.map(p => [p.id, p]));
  const m = new Map();
  S.units.forEach(u => {
    if (u.status !== "in_stock" || brOf(u) !== br) return;
    const k = u.productId || "";
    if (!m.has(k)) { const p = pm.get(k) || null; m.set(k, { k, p, label: p ? pname(p) : (u.name || "Phone"), units: [] }); }
    m.get(k).units.push(u);
  });
  return [...m.values()].sort((a, b) => a.label.localeCompare(b.label));
}
// accessory ko search box wali value se add karne ke liye key (ITM no / SKU / naam): resolveItem se check hota hai
function gvAccKey(p) {
  for (const k of [p.itemNo, p.sku, pname(p), p.name]) {
    const hit = k ? resolveItem(k) : null;
    if (hit && hit.kind === "acc" && hit.product.id === p.id) return k;
  }
  return "";
}
// phone unit ki key: IMEI, nahi to item no (IMEI ke bina trade-in). Search mein yahi value chalegi.
function gvUnitKey(u) {
  for (const k of [u.id, u.itemNo]) {
    const hit = k ? resolveItem(k) : null;
    if (hit && hit.kind === "unit" && hit.unit.id === u.id) return k;
  }
  return "";
}
// Products panel (default band). Accessories: in-stock, qty = bachi hui stock. Phones: model wise count.
function gvPanelHtml() {
  const br = devBranch(), box = viewMode() === "grid" ? "gv-tiles" : "gv-rows", st = gvCartState();
  const accs = S.products.filter(p => p.kind !== "phone" && bqty(p, br) > 0 && catMatch(p)).sort((a, b) => pname(a).localeCompare(pname(b)))
    .map(p => ({ p, left: bqty(p, br) - N(st.used[p.id]) }));
  const phones = catSelName() ? [] : gvPhoneGroups(br).map(g => ({ ...g, avail: g.units.filter(u => !st.imei.has(u.id)).length }));
  const n = accs.filter(x => x.left > 0).length + phones.filter(g => g.avail > 0).length;
  const accBtn = x => `<button class="gv-pick" ${x.left > 0 ? "" : "disabled"} onclick="gvTapAcc('${x.p.id}')">
      <span class="gv-nm">${esc(pname(x.p))}</span>
      <span class="mut">stock ${x.left}${N(st.used[x.p.id]) ? ` (cart mein ${N(st.used[x.p.id])})` : ""}</span>
      <b>${money(x.p.price)}</b></button>`;
  const phBtn = g => `<button class="gv-pick" ${g.avail > 0 ? "" : "disabled"} onclick="gvOpenModel('${g.k}')">
      <span class="gv-nm">${esc(g.label)}</span>
      <span class="mut">${g.avail} IMEI</span>
      ${g.p ? `<b>${money(g.p.price)}</b>` : ""}</button>`;
  const body = (accs.length ? `<div class="gv-sec">Accessories</div><div class="${box}">${accs.map(accBtn).join("")}</div>` : "")
    + (phones.length ? `<div class="gv-sec">Phone models</div><div class="${box}">${phones.map(phBtn).join("")}</div>` : "");
  return `<details class="card gv-panel" ${gvPanelOpen ? "open" : ""} ontoggle="gvPanelOpen=this.open">
    <summary>Products (tap karke cart mein dalein) <span class="mut">${n}</span></summary>
    ${gvCss()}
    <div class="gv-scroll">${body || `<p class="mut">Is branch mein stock mein koi item nahi</p>`}</div>
  </details>`;
}
// tap par wahi addToCart: #code mein key daal kar. Search box ka apna text wapas rakhte hain.
// #qty aur #price wahi rehte hain jo search mein hain (addToCart unhe khud saaf karta hai).
function gvAddCode(code) {
  const c = $("#code"); if (!c) return;
  const own = c.value;
  c.value = code;
  addToCart();
  const c2 = $("#code"); if (c2) c2.value = own;
}
function gvTapAcc(pid) {
  const p = S.products.find(x => x.id === pid); if (!p) return;
  const key = gvAccKey(p);
  if (!key) return alert("Is item ka ITM no ya SKU nahi hai, isliye tap se add nahi ho sakta. Stock tab mein 'Item no lagayein' chalayein.");
  gvAddCode(key);
}
// phone model par tap: is model ke in-stock IMEIs ki modal (jo cart mein hain wo nahi dikhte)
function gvOpenModel(k) {
  const g = gvPhoneGroups(devBranch()).find(x => x.k === k); if (!g) return;
  const st = gvCartState();
  const list = g.units.filter(u => !st.imei.has(u.id)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const rows = list.map(u => {
    const key = gvUnitKey(u);
    return `<tr><td>${esc(u.id)}<div class="mut">${esc(u.itemNo || "item no nahi")}${u.noImei ? " | trade-in" : ""}</div></td>
      <td><button ${key ? "" : "disabled"} onclick="gvPickImei('${key}')">Add</button></td></tr>`;
  }).join("");
  showModal(`<b>${esc(g.label)}</b> <span class="pill">${list.length} IMEI</span>
    <p class="mut">IMEI chunein. Add dabane par wahi cart mein jaye ga jo IMEI search se jaata hai.</p>
    <table>${rows || `<tr><td class="mut">Is model ka koi IMEI stock mein nahi</td></tr>`}</table>`);
}
function gvPickImei(key) { closeModal(); gvAddCode(key); }
