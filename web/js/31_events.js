// ===== SALE EVENTS: date / time window ke andar item ka price badalna (discount ya evening mein increase).
// Event: {name, from, to (YYYY-MM-DD), tFrom, tTo (HH:MM, khali = poora din), pct (+ increase, - discount),
//         all (sab items par pct), items: [{productId, price}] (manual price, pct se pehle), active}
// Cart mein har line ka price bhi haath se badla ja sakta hai (cartPrice).

function evNowParts() {
  const d = new Date();
  const day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  return { day, hm };
}
function evInWindow(ev, now) {
  if (ev.active === false) return false;
  if (ev.from && now.day < ev.from) return false;
  if (ev.to && now.day > ev.to) return false;
  if (ev.tFrom && ev.tTo) {
    // tFrom > tTo ho to window raat ke waqt se guzarti hai (jaise 22:00 se 02:00)
    const ok = ev.tFrom <= ev.tTo ? (now.hm >= ev.tFrom && now.hm <= ev.tTo) : (now.hm >= ev.tFrom || now.hm <= ev.tTo);
    if (!ok) return false;
  }
  return true;
}
function evActiveNow() {
  const now = evNowParts();
  return (S.events || []).filter(e => evInWindow(e, now));
}
// Item ka effective price. Pehle item ka manual price, phir sab items par pct.
function evPrice(p) {
  const base = N(p && p.price);
  const act = evActiveNow();
  for (const ev of act) {
    const it = (ev.items || []).find(x => x.productId === (p && p.id));
    if (it && N(it.price) > 0) return r2(N(it.price));
  }
  for (const ev of act) {
    if (ev.all && N(ev.pct) !== 0) return r2(Math.max(0, base * (1 + N(ev.pct) / 100)));
  }
  return base;
}
// Label par purana price (cut) dikhane ke liye: sirf jab event se price badla ho
function evOld(p) { const base = N(p && p.price), now = evPrice(p); return now !== base ? base : 0; }

// Cart line ka price haath se
function cartPrice(i, v) {
  const n = N(v);
  if (!cart[i] || !(n >= 0)) return;
  cart[i].price = r2(n);
  render(true);
}

// ----- Settings / Stock ka event card (owner aur manager, price right wale) -----
let evDraftItems = [];
function evCardHtml() {
  if (!can("price")) return "";
  const prods = S.products.slice().sort((a, b) => pname(a).localeCompare(pname(b)));
  const evs = (S.events || []).slice().sort((a, b) => String(b.from || "").localeCompare(String(a.from || "")));
  const act = evActiveNow();
  return `<div class="card"><b>Sale events</b>
    <p class="mut">Event ke andar price badalta hai. Discount ke liye % minus (-10), evening mein badhane ke liye % plus (+5) aur time window (jaise 18:00 se 23:59). Items par haath se price bhi likh sakte hain.</p>
    <div class="row"><input id="evName" placeholder="Event naam (jaise Eid sale)" class="w"></div>
    <div class="row" style="margin-top:6px"><label class="mut">Se <input type="date" id="evFrom"></label><label class="mut">Tak <input type="date" id="evTo"></label></div>
    <div class="row" style="margin-top:6px"><label class="mut">Time se <input type="time" id="evTFrom"></label><label class="mut">Time tak <input type="time" id="evTTo"></label></div>
    <div class="row" style="margin-top:6px"><input type="number" id="evPct" placeholder="% (-10 ya +5)" style="max-width:150px"><label><input type="checkbox" id="evAll" checked> Sab items par</label></div>
    <div class="row" style="margin-top:6px"><select id="evItemSel" class="w"><option value="">-- item chunein (manual price) --</option>${prods.map(p => `<option value="${p.id}">${esc(pname(p))}</option>`).join("")}</select>
      <input type="number" id="evItemPrice" placeholder="Price" style="max-width:110px"><button class="ghost" onclick="evDraftAdd()">Item add</button></div>
    ${evDraftItems.length ? `<table style="margin-top:6px">${evDraftItems.map((it, i) => `<tr><td>${esc(pname(S.products.find(p => p.id === it.productId) || {}))}</td><td>${money(it.price)}</td><td><button class="ghost" onclick="evDraftDel(${i})">x</button></td></tr>`).join("")}</table>` : ""}
    <div class="row" style="margin-top:8px"><button onclick="evSave()">Event save</button><button class="ghost" onclick="evDraftClear()">Clear</button></div>
    ${act.length ? `<p class="mut" style="margin-top:8px">Abhi chal rahe events: <b>${act.map(e => esc(e.name)).join(", ")}</b></p>` : ""}
    <table style="margin-top:8px">${evs.map(e => `<tr><td><b>${esc(e.name)}</b> ${e.active === false ? '<span class="pill">band</span>' : ""}
      <div class="mut">${esc(e.from || "")} se ${esc(e.to || "")}${e.tFrom && e.tTo ? " · " + esc(e.tFrom) + "-" + esc(e.tTo) : ""} · ${e.all ? (N(e.pct) >= 0 ? "+" : "") + N(e.pct) + "%" : ""}${(e.items || []).length ? " · " + e.items.length + " item manual" : ""}</div></td>
      <td><button class="ghost" onclick="evToggle('${e.id}')">${e.active === false ? "Chalu karein" : "Band karein"}</button> <button class="bad" onclick="evDel('${e.id}')">Hatayein</button></td></tr>`).join("")}</table></div>`;
}
function evDraftAdd() {
  const pid = ($("#evItemSel") || {}).value, price = N(($("#evItemPrice") || {}).value);
  if (!pid) return alert("Item chunein.");
  if (!(price > 0)) return alert("Price likhein.");
  evDraftItems = evDraftItems.filter(x => x.productId !== pid).concat([{ productId: pid, price: r2(price) }]);
  render(true);
}
function evDraftDel(i) { evDraftItems.splice(i, 1); render(true); }
function evDraftClear() { evDraftItems = []; render(true); }
async function evSave() {
  const name = (($("#evName") || {}).value || "").trim();
  const from = ($("#evFrom") || {}).value || "", to = ($("#evTo") || {}).value || "";
  if (!name) return alert("Event ka naam likhein.");
  if (!from || !to) return alert("Shuru aur akhri tareekh chunein.");
  if (to < from) return alert("Akhri tareekh shuru ki tareekh se pehle nahi ho sakti.");
  const pct = N(($("#evPct") || {}).value);
  const all = !!(($("#evAll") || {}).checked);
  if (!all && !evDraftItems.length) return alert("Ya to 'Sab items par' chunein, ya items add karein.");
  const doc = { name, from, to, tFrom: ($("#evTFrom") || {}).value || "", tTo: ($("#evTTo") || {}).value || "",
    pct, all, items: evDraftItems.slice(), active: true, createdAt: nowS() };
  try { await root().collection("events").add(doc); evDraftItems = []; alert("Event save ho gaya."); }
  catch (e) { alert(e.message); }
}
function evToggle(id) { const e = (S.events || []).find(x => x.id === id); if (!e) return; rf("events", id).update({ active: e.active === false }).catch(err => alert(err.message)); }
function evDel(id) { if (!confirm("Ye event hata dein?")) return; rf("events", id).delete().catch(err => alert(err.message)); }
