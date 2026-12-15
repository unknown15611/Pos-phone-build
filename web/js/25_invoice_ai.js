// ===== INVOICE PHOTO -> PURCHASE DRAFT (Gemini) =====
// Photo kahin save nahi hoti: Gemini ko jati hai, JSON se review modal banta hai.
// Stock sirf "Purchase save" par commitPurchase se badhta hai.
let invDraft = null, invRun = 0;
const invPrompt = "This image is a supplier purchase invoice or bill from a Pakistani shop. Read it and reply with ONLY one JSON object: no prose, no markdown, no code fence.\n" +
  'Schema: {"supplier": string|null, "invoiceNo": string|null, "date": "YYYY-MM-DD"|null, "items": [{"name": string|null, "variant": string|null, "kind": "phone"|"accessory", "qty": number|null, "unitCost": number|null, "imei": [string], "barcode": string|null}]}\n' +
  "Rules:\n" +
  "- Never invent or guess a value. If a value is not clearly readable in the image, use null (for imei use an empty array).\n" +
  "- One item per invoice line. qty = number of units bought. unitCost = price of ONE unit, not the line total; if only a line total is shown, use null. Plain number, no currency symbol, no commas.\n" +
  '- kind is "phone" for mobile phones and "accessory" for everything else.\n' +
  "- imei: only 15-digit IMEI numbers clearly visible in the image, digits only, phones only. Accessories get [].\n" +
  "- barcode: only a barcode or SKU number printed for that line, else null.\n" +
  "- variant: colour, storage or size if shown separately from the model name, else null.\n" +
  "- date: invoice date as YYYY-MM-DD, else null. supplier: seller's business name, else null. invoiceNo: invoice or bill number as printed, else null.";

// ----- photo: picker (camera / gallery) aur resize (max 1600px, JPEG 0.85) -----
function invPickFile(cb) {
  const i = document.createElement("input");
  i.type = "file"; i.accept = "image/*"; i.setAttribute("capture", "environment");
  i.onchange = () => cb(i.files && i.files[0]);
  i.click();
}
function invResize(file, max, q) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        if (!img.width || !img.height) throw new Error("photo khali hai");
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", q));
      } catch (e) { reject(e); }
      finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("photo load nahi hui")); };
    img.src = url;
  });
}

// ----- entry point: vBuy ka button yahin se chalta hai -----
function invOpenPhoto() {
  if (!can("buy")) return;
  if (!devKeys().gemini) return alert("Device settings mein Gemini API key daalein.");
  invPickFile(async file => {
    if (!file) return;
    const run = ++invRun;
    const stillOpen = () => run === invRun && $("#modal").style.display === "flex";
    showModal(`<b>Invoice padh raha hai...</b><p class="mut">Photo Gemini ko bheji ja rahi hai. Thodi der lagegi.</p>`);
    try {
      const dataUrl = await invResize(file, 1600, 0.85);
      const txt = await gemini([{ text: invPrompt }, { inline_data: { mime_type: "image/jpeg", data: dataUrl.split(",")[1] } }]);
      const j = invParse(txt);
      if (!stillOpen()) return;          // user ne modal band kar diya
      invDraft = invFromAi(j);
      invRender();
    } catch (e) {
      if (stillOpen()) { closeModal(); alert("Invoice padhne mein masla: " + e.message); }
    }
  });
}

// ----- AI jawab parse (fences hatayein, JSON, items array check) -----
function invParse(txt) {
  const s = String(txt || "").trim().replace(/^```[a-zA-Z]*\s*/, "").replace(/\s*```$/, "");
  let j = null;
  try { j = JSON.parse(s); }
  catch (e) { try { j = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)); } catch (e2) { j = null; } }
  if (!j || typeof j !== "object" || !Array.isArray(j.items)) throw new Error("AI ka jawab JSON ki shakal mein nahi tha ya items nahi the. Photo saaf le kar dobara try karein.");
  return j;
}
function invDateOk(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return false;
  const y = +m[1], mo = +m[2], dd = +m[3], t = new Date(y, mo - 1, dd);
  return t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === dd;
}
function invSupMatch(name) {
  const k = String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!k) return null;
  return S.suppliers.find(s => String(s.name || "").trim().replace(/\s+/g, " ").toLowerCase() === k) || null;
}
function invProdExists(name, variant) {
  const k = (name + "|" + (variant || "")).toLowerCase();
  return S.products.some(p => ((p.name || "") + "|" + (p.variant || "")).toLowerCase() === k);
}
// AI ka JSON -> review draft (saari values string mein, inputs ke liye)
function invFromAi(j) {
  const str = v => (v == null ? "" : String(v).trim());
  const num = v => {
    if (typeof v === "number") return isFinite(v) ? String(v) : "";
    const n = parseFloat(str(v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? String(n) : "";
  };
  const sup = str(j.supplier), hit = invSupMatch(sup);
  const d = { sup: hit ? hit.id : (sup ? "new" : ""), supNew: hit ? "" : sup, ref: str(j.invoiceNo), date: invDateOk(str(j.date)) ? str(j.date) : "", paid: "", rows: [] };
  d.rows = j.items.filter(x => x && typeof x === "object").map(x => {
    const phone = /phone/i.test(str(x.kind));
    const imei = Array.isArray(x.imei) ? x.imei.map(v => str(v).replace(/\D/g, "")).filter(Boolean) : [];
    let qty = num(x.qty);
    if (phone && !qty && imei.length) qty = String(imei.length);
    return { kind: phone ? "phone" : "accessory", name: str(x.name), variant: str(x.variant), qty, cost: num(x.unitCost), barcode: str(x.barcode), imeiText: imei.join("\n") };
  });
  return d;
}

// ----- review: har line check, warnings, totals (save sirf tab jab koi line galat na ho) -----
function invAnalyze() {
  const d = invDraft, unitIds = new Set(S.units.map(u => u.id)), cartIds = new Set(buyCart.flatMap(l => l.imeis || []));
  const seen = new Map(), rows = [];
  d.rows.forEach((r, i) => {
    const errs = [], name = String(r.name || "").trim(), variant = String(r.variant || "").trim(), barcode = String(r.barcode || "").trim();
    const qRaw = String(r.qty ?? "").trim(), cRaw = String(r.cost ?? "").trim();
    const qty = qRaw === "" ? NaN : Number(qRaw), cost = cRaw === "" ? NaN : Number(cRaw);
    const phone = r.kind === "phone";
    let imeis = [];
    if (!name) errs.push("Naam likhein.");
    if (phone) {
      const toks = String(r.imeiText || "").split(/[\s,;]+/).filter(Boolean);
      if (!toks.length) errs.push("Phone ke liye IMEI likhein (ya kind Accessory karein).");
      toks.forEach(t => {
        if (!/^\d{15}$/.test(t)) errs.push(`IMEI ${t}: 15 digit nahi hai.`);
        else if (!luhnOk(t)) errs.push(`IMEI ${t}: galat number lagta hai (Luhn check fail).`);
        else if (seen.has(t)) errs.push(seen.get(t) === i ? `IMEI ${t}: is line mein do dafa hai.` : `IMEI ${t}: doosri line mein bhi hai.`);
        else if (unitIds.has(t)) errs.push(`IMEI ${t}: pehle se stock ya bikri ke record mein hai.`);
        else if (cartIds.has(t)) errs.push(`IMEI ${t}: buying list mein pehle se hai.`);
        else { seen.set(t, i); imeis.push(t); }
      });
      if (toks.length && qty !== toks.length) errs.push(`Qty ${qRaw || "khali"}: IMEI ${toks.length} hain, qty bhi ${toks.length} honi chahiye.`);
    } else if (!(qty > 0)) errs.push(qRaw === "" ? "Qty likhein." : "Qty 0 se zyada honi chahiye.");
    if (!(cost > 0)) errs.push(cRaw === "" ? "Cost likhein." : "Cost 0 se zyada honi chahiye.");
    const ok = !errs.length, q2 = phone ? imeis.length : qty;
    rows.push({ ok, errs, kind: phone ? "phone" : "accessory", name, variant, barcode, imeis: phone ? imeis : [], qty: q2, cost,
      total: ok ? r2(q2 * cost) : 0,
      note: ok && barcode && !invProdExists(name, variant) ? "Barcode naye item par abhi save nahi hota." : "" });
  });
  const okRows = rows.filter(x => x.ok).length;
  return { rows, okRows, errRows: rows.length - okRows, total: r2(rows.reduce((a, x) => a + x.total, 0)) };
}
function invReviewHtml() {
  const d = invDraft;
  const sups = S.suppliers.map(s => `<option value="${esc(s.id)}" ${d.sup === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  const rows = d.rows.map((r, i) => `<div class="card" style="padding:10px">
      <div class="row"><input value="${esc(r.name)}" placeholder="Model / accessory naam" oninput="invSetRow(${i},'name',this.value)">
        <input value="${esc(r.variant)}" placeholder="Variant (rang / size)" oninput="invSetRow(${i},'variant',this.value)">
        <select onchange="invSetKind(${i},this.value)"><option value="phone" ${r.kind === "phone" ? "selected" : ""}>Phone (IMEI)</option><option value="accessory" ${r.kind === "phone" ? "" : "selected"}>Accessory</option></select></div>
      <div class="row" style="margin-top:6px"><input type="number" value="${esc(r.qty)}" placeholder="Qty" style="max-width:110px" oninput="invSetRow(${i},'qty',this.value)">
        <input type="number" value="${esc(r.cost)}" placeholder="Cost (har unit)" style="max-width:150px" oninput="invSetRow(${i},'cost',this.value)">
        <input value="${esc(r.barcode)}" placeholder="Barcode / SKU" oninput="invSetRow(${i},'barcode',this.value)">
        <span>Total: <b id="invt${i}"></b></span>
        <button class="ghost" onclick="invDelRow(${i})">Line hatayein</button></div>
      ${r.kind === "phone" ? `<textarea class="w" rows="2" style="margin-top:6px" placeholder="IMEI (15 digit; comma, space ya nayi line se)" oninput="invSetRow(${i},'imeiText',this.value)">${esc(r.imeiText)}</textarea>` : ""}
      <div id="invw${i}" style="margin-top:6px"></div></div>`).join("");
  return `<b>Invoice check karein</b>
    <p class="mut">Photo aap ki Gemini key ke zariye Google ko bheji gayi.</p>
    <p class="mut">Har line check karein. Laal warning wali line save nahi hogi: theek karein ya hata dein.</p>
    <div class="row" style="margin-top:8px">
      <select onchange="invSetSup(this.value)"><option value="">-- Supplier chunein --</option>${sups}<option value="new" ${d.sup === "new" ? "selected" : ""}>+ Naya supplier</option></select>
      ${d.sup === "new" ? `<input placeholder="Naya supplier naam" value="${esc(d.supNew)}" oninput="invSetHead('supNew',this.value)">` : ""}
      <input placeholder="Invoice number" value="${esc(d.ref)}" oninput="invSetHead('ref',this.value)">
      <input type="date" value="${esc(d.date)}" oninput="invSetHead('date',this.value)">
      <input type="number" placeholder="Abhi diya (khali = poora)" value="${esc(d.paid)}" oninput="invSetHead('paid',this.value)">
    </div>
    <div style="margin-top:10px">${rows || `<p class="mut">Invoice mein koi item nahi mila. Neeche + Naya line se khud likhein.</p>`}</div>
    <div class="row"><button class="ghost" onclick="invAddRow()">+ Naya line</button></div>
    <p id="invsum" style="margin-top:10px"></p>
    <p class="mut">Naye items ki sale price abhi 0 save hogi.</p>
    <div class="row" style="margin-top:8px"><button id="invsave" onclick="invSave()">Purchase save</button></div>`;
}
function invRender() {
  const box = document.querySelector("#modal .box"), y = box ? box.scrollTop : 0;
  showModal(invReviewHtml());
  invRefresh();
  const box2 = document.querySelector("#modal .box"); if (box2) box2.scrollTop = y;
}
// sirf warnings, totals aur save button badalta hai (inputs ko dobara nahi banata, focus nahi jata)
function invRefresh() {
  if (!invDraft) return;
  const a = invAnalyze();
  a.rows.forEach((x, i) => {
    const w = document.getElementById("invw" + i), t = document.getElementById("invt" + i);
    if (w) w.innerHTML = (x.ok ? `<span class="good">Theek hai</span>` : x.errs.map(e => "&bull; " + esc(e)).join("<br>")) + (x.note ? `<div class="mut">${esc(x.note)}</div>` : "");
    if (t) t.textContent = x.ok ? money(x.total) : "-";
  });
  const s = document.getElementById("invsum");
  if (s) s.innerHTML = !a.rows.length ? `<span class="mut">Koi line nahi.</span>`
    : a.errRows ? `<span class="low">${a.errRows} line mein galti hai. Theek karein ya hata dein, phir save hoga.</span>`
    : `<b>${a.okRows} line(s), total ${money(a.total)}</b>`;
  const b = document.getElementById("invsave");
  if (b) b.disabled = !a.okRows || a.errRows > 0;
}
function invSetRow(i, f, v) { if (!invDraft || !invDraft.rows[i]) return; invDraft.rows[i][f] = v; invRefresh(); }
function invSetKind(i, v) { if (!invDraft || !invDraft.rows[i]) return; invDraft.rows[i].kind = v === "phone" ? "phone" : "accessory"; invRender(); }
function invSetHead(f, v) { if (!invDraft) return; invDraft[f] = v; invRefresh(); }
function invSetSup(v) { if (!invDraft) return; invDraft.sup = v; invRender(); }
function invAddRow() { if (!invDraft) return; invDraft.rows.push({ kind: "accessory", name: "", variant: "", qty: "", cost: "", barcode: "", imeiText: "" }); invRender(); }
function invDelRow(i) { if (!invDraft) return; invDraft.rows.splice(i, 1); invRender(); }

// ----- save: sirf yahin commitPurchase chalta hai (same meta jo savePurchase bhejta hai) -----
function invSave() {
  if (!can("buy") || !invDraft) return;
  const a = invAnalyze();
  if (a.errRows || !a.okRows) return alert("Pehle sab lines ki galtiyan theek karein ya line hata dein.");
  const d = invDraft;
  let supId = "", supNew = "", supName = "";
  if (d.sup === "new") {
    supNew = String(d.supNew || "").trim();
    if (!supNew) return alert("Supplier naam likhein.");
    const ex = invSupMatch(supNew);
    if (ex) { supId = ex.id; supName = ex.name; supNew = ""; }
  } else if (d.sup) {
    const s = S.suppliers.find(x => x.id === d.sup);
    if (!s) return alert("Supplier nahi mila. Dobara chunein.");
    supId = s.id; supName = s.name;
  }
  const lines = a.rows.map(x => ({ kind: x.kind, name: x.name, variant: x.variant, sku: x.barcode, imeis: x.imeis, qty: x.qty, cost: x.cost, price: 0 }));
  let res = null;
  try { res = commitPurchase(lines, { supId, supNew, supName: supNew || supName, ref: String(d.ref || "").trim(), tax: 0, paid: d.paid }); }
  catch (e) { return alert("Save error: " + e.message); }
  // commitPurchase purchase ki date aaj ki rakhta hai; invoice ki date alag se set karein (stock par asar nahi)
  if (invDateOk(d.date) && d.date !== today()) rf("purchases", res.pur).update({ date: d.date }).catch(() => {});
  invDraft = null;
  closeModal();
  go(can("stock") ? "stock" : "buy");
  alert(`Invoice ka purchase save ho gaya: ${lines.length} line(s), ${money(res.payable)}.\nInternet na ho to aate hi sync ho jayega.`);
}
