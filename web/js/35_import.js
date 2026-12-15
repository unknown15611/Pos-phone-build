// ===== STOCK IMPORT: purane software ki CSV export ko stock mein dalna.
// Column mapping pehle heuristic (header ke naam) se hota hai. Gemini key ho to AI bhi mapping sujha sakta hai.
// Owner ko preview aur mapping badalne ka mauqa milta hai, phir save. Photo wale invoice ke liye alag feature hai (25_invoice_ai.js).
// Note: sirf accessories / qty wali entries import hoti hain. IMEI wale phones ke units is import mein nahi bante.

const IMP_FIELDS = {
  name: ["name", "item", "item name", "product", "product name", "naam", "description", "title"],
  variant: ["variant", "model", "color", "colour", "size"],
  sku: ["sku", "code", "barcode", "item code", "itemno", "item no", "part no", "part number"],
  price: ["price", "sale price", "sell price", "selling price", "rate", "mrp", "qeemat"],
  avgCost: ["cost", "cost price", "purchase price", "buy price", "purchase", "kharid"],
  qty: ["qty", "quantity", "stock", "balance", "units", "stock qty", "maujood"],
  low: ["low", "min", "minimum", "reorder", "alert", "low stock"],
  category: ["category", "cat", "type", "group", "kisam"],
  location: ["location", "shelf", "rack", "bin"],
};
const IMP_LABEL = { name: "Naam", variant: "Variant", sku: "Code / SKU", price: "Sale price", avgCost: "Purchase cost", qty: "Stock (qty)", low: "Low alert", category: "Category", location: "Location" };
let impState = { headers: [], rows: [], map: {}, useAi: false };

// CSV parser: quotes, "" escape, CRLF, BOM
function impParse(text) {
  const t = String(text || "").replace(/^﻿/, "");
  const rows = [];
  let row = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some(x => x.trim() !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some(x => x.trim() !== "")) rows.push(row);
  return rows;
}

// Header ke naam se mapping (AI ke bina)
function impAuto(headers) {
  const map = {};
  const norm = h => String(h || "").toLowerCase().trim();
  Object.keys(IMP_FIELDS).forEach(f => {
    const idx = headers.findIndex(h => IMP_FIELDS[f].includes(norm(h)));
    if (idx >= 0) map[f] = idx;
  });
  return map;
}

// Gemini se mapping: sirf headers aur 3 sample rows jate hain (poori file nahi)
async function impAiMap(headers, sample) {
  const prompt = `CSV headers: ${JSON.stringify(headers)}
Sample rows: ${JSON.stringify(sample)}
Map these fields to one of the header names (exact text) or null: name, variant, sku, price (selling price), avgCost (purchase cost), qty (stock quantity), low (low stock alert), category, location.
Reply ONLY one JSON object with those keys. No prose, no code fence.`;
  const txt = await gemini([{ text: prompt }]);
  const a = txt.indexOf("{"), b = txt.lastIndexOf("}");
  const j = JSON.parse(txt.slice(a, b + 1));
  const map = {};
  Object.keys(IMP_FIELDS).forEach(f => {
    const idx = headers.indexOf(j[f]);
    if (idx >= 0) map[f] = idx;
  });
  return map;
}

function importOpen() {
  if (!can("stock") && !can("price")) return alert("Stock import ki ijazat nahi.");
  const aiOk = featOn("ai") && !!devKeys().gemini;
  showModal(`<b>Stock import (CSV)</b>
    <p class="mut">Purane software se "Save as CSV" / "Export CSV" karke file chunein. Excel ho to File > Save As > CSV.</p>
    <input type="file" accept=".csv,text/csv" onchange="impFileRead(this)">
    ${aiOk ? `<label style="display:block;margin-top:8px"><input type="checkbox" id="impAi" checked> AI se columns pehchanein (Gemini ko sirf headers aur 3 rows jayengi)</label>` : `<p class="mut">AI mapping ke liye Device settings mein Gemini key daalein.</p>`}`);
}

async function impFileRead(el) {
  const f = el.files && el.files[0];
  if (!f) return;
  const rows = impParse(await f.text());
  if (rows.length < 2) return alert("File mein header aur kam se kam 1 row honi chahiye.");
  const headers = rows[0].map(h => h.trim());
  const dataRows = rows.slice(1);
  let map = impAuto(headers);
  const useAi = !!(document.getElementById("impAi") || {}).checked;
  if (useAi) {
    showModal(`<b>AI columns pehchan raha hai...</b>`);
    try { map = { ...map, ...(await impAiMap(headers, dataRows.slice(0, 3))) }; }
    catch (e) { alert("AI mapping nahi hui, header ke naam se mapping chal rahi hai. " + e.message); }
  }
  impState = { headers, rows: dataRows, map, useAi };
  impPreview();
}

function impCell(row, f) {
  const idx = impState.map[f];
  return idx === undefined ? "" : String(row[idx] ?? "").trim();
}
function impNum(x) { return N(String(x || "").replace(/[^0-9.\-]/g, "")); }

function impPreview() {
  const h = impState.headers;
  const sel = f => `<tr><td>${IMP_LABEL[f]}</td><td><select onchange="impSetMap('${f}',this.value)"><option value="">-- nahi --</option>${h.map((x, i) => `<option value="${i}" ${impState.map[f] === i ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></td></tr>`;
  const sample = impState.rows.slice(0, 5);
  showModal(`<b>Import preview</b> <span class="mut">(${impState.rows.length} rows)</span>
    <table>${Object.keys(IMP_FIELDS).map(sel).join("")}</table>
    <div style="overflow:auto;margin-top:8px"><table>${sample.map(r => `<tr>${["name", "qty", "price"].map(f => `<td>${esc(impCell(r, f))}</td>`).join("")}</tr>`).join("")}</table></div>
    <div class="row" style="margin-top:10px"><button onclick="impCommit()">Stock mein dalein</button><button class="ghost" onclick="closeModal()">Band</button></div>`);
}
function impSetMap(f, v) { if (v === "") delete impState.map[f]; else impState.map[f] = Number(v); }

async function impCommit() {
  if (impState.map.name === undefined) return alert("Naam ka column chunein.");
  const existing = S.products || [];
  const cats = new Set((S.categories || []).map(c => c.name));
  let created = 0, updated = 0, skipped = 0;
  const ops = [];
  impState.rows.forEach(r => {
    const name = impCell(r, "name");
    if (!name) { skipped++; return; }
    const variant = impCell(r, "variant");
    const qty = impNum(impCell(r, "qty"));
    const price = impNum(impCell(r, "price"));
    const avgCost = impNum(impCell(r, "avgCost"));
    const low = impNum(impCell(r, "low")) || 2;
    const category = catClean(impCell(r, "category"));
    const location = impCell(r, "location").slice(0, 60);
    const hit = existing.find(p => p.kind !== "phone" && String(p.name || "").toLowerCase() === name.toLowerCase() && String(p.variant || "") === variant);
    if (hit) {
      ops.push({ type: "update", ref: rf("products", hit.id), data: { qty: N(hit.qty) + qty } });
      updated++;
    } else {
      const data = { name, variant, sku: impCell(r, "sku"), kind: "accessory", price, avgCost, qty, low, cats: category ? [category] : [], loc: location, imported: true, createdAt: nowS() };
      ops.push({ type: "set", ref: root().collection("products").doc(), data });
      created++;
    }
    if (category && !cats.has(category)) { cats.add(category); ops.push({ type: "set", ref: root().collection("categories").doc(), data: { name: category } }); }
  });
  if (!ops.length) return alert("Koi valid row nahi mili.");
  try {
    // Firestore batch ki limit 500 hai, is liye chunks mein
    for (let i = 0; i < ops.length; i += 400) {
      const b = db.batch();
      ops.slice(i, i + 400).forEach(o => (o.type === "set" ? b.set(o.ref, o.data) : b.update(o.ref, o.data)));
      await b.commit();
    }
    closeModal();
    alert(`Import ho gaya.\nNaye items: ${created}\nQty badhai: ${updated}\nChhoda (naam khali): ${skipped}`);
  } catch (e) { alert("Import mein masla: " + e.message); }
}
