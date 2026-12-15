// ===== CODES: QR labels, existing (distributor) QR ka mapping, camera scanner, item number backfill =====
let mapPending = "", scanTarget = "sale", scanStream = null, scanTimer = null, scanLast = "", scanLastAt = 0;

// QR SVG (quiet zone 4 modules). Text = item number (ITM-...), taake scan se item mil jaye.
function qrSvg(text) {
  const q = new QRLIB.QRCode(-1, QRLIB.QRErrorCorrectLevel.M);
  q.addData(String(text)); q.make();
  const n = q.getModuleCount(), qz = 4, size = n + qz * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + qz} ${r + qz}h1v1h-1z`;
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// item: {name, price, code, sub}; cls: t50 | t40 | a4
function labelHtml(item, cls) {
  return `<div class="lbl ${cls}">${qrSvg(item.code)}<div class="tx"><div class="nm">${esc(item.name)}</div>
    ${item.sub ? `<div>${esc(item.sub)}</div>` : ""}${item.noPrice ? "" : `<div class="pr">${item.old ? `<s class="old">${money(item.old)}</s> ` : ""}${money(item.price)}</div>`}<div>${esc(item.code)}</div></div></div>`;
}
function printLabelItems(items, lay) {
  const css = lay === "t50" ? "@page{size:50mm 30mm;margin:0}" : (lay === "t40" ? "@page{size:40mm 25mm;margin:0}" : lay === "sh" ? "@page{size:90mm 30mm;margin:0}" : "@page{size:A4;margin:8mm}");
  const body = items.map(it => labelHtml(it, lay)).join("");
  printWith(css, lay === "a4" ? `<div class="lblsheet">${body}</div>` : body);
}
// pid diya to us accessory ka label; warna sab accessories aur branch ke phones chunne ki list
function openLabels(pid) {
  const br = devBranch();
  const accs = S.products.filter(p => p.kind !== "phone").sort((a, b) => pname(a).localeCompare(pname(b)));
  const phones = S.units.filter(u => u.status === "in_stock" && brOf(u) === br);
  showModal(`<b>Labels print</b>
    <div class="row"><select id="lbLay"><option value="t50">Thermal 50x30mm</option><option value="t40">Thermal 40x25mm</option><option value="sh">Shelf 90x30mm</option><option value="a4">A4 sheet (3 per row)</option></select> <label><input type="checkbox" id="lbShow" checked> Price print karein</label></div>
    <p class="mut">Accessory: tick karke copies likhein. Phone: tick karein. QR par item number hota hai.</p>
    <table>${accs.map(p => `<tr><td><label><input type="checkbox" class="lbA" value="${p.id}" ${p.id === pid ? "checked" : ""}> ${esc(pname(p))}</label><div class="mut">${esc(p.itemNo || "item no baad mein banega")}</div></td>
      <td><input type="number" min="1" value="1" id="lbq_${p.id}" style="max-width:70px"></td><td><input type="number" id="lbp_${p.id}" value="${evPrice(p)}" style="max-width:90px" title="Price"></td><td><input type="number" id="lbo_${p.id}" placeholder="purana" style="max-width:90px" title="Purana price (cut)"></td></tr>`).join("")}</table>
    ${phones.length ? `<table style="margin-top:8px">${phones.map(u => `<tr><td><label><input type="checkbox" class="lbU" value="${u.id}"> ${esc(u.name)}</label><div class="mut">${esc(u.id)}</div></td></tr>`).join("")}</table>` : ""}
    <div class="row" style="margin-top:10px"><button onclick="printLabels()">Print</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function printLabels() {
  const lay = ($("#lbLay") || {}).value || "t50", gen = itemNoGen(), b = db.batch(), showPr = ($("#lbShow") || {}).checked !== false;
  let wrote = false;
  const items = [];
  document.querySelectorAll(".lbA").forEach(el => {
    if (!el.checked) return;
    const p = S.products.find(x => x.id === el.value); if (!p) return;
    let code = p.itemNo;
    if (!code) { code = gen(); b.update(rf("products", p.id), { itemNo: code }); wrote = true; }
    const qEl = document.getElementById("lbq_" + p.id);
    const copies = Math.max(1, Math.min(200, parseInt(qEl ? qEl.value : "1", 10) || 1));
    const pEl = document.getElementById("lbp_" + p.id), oEl = document.getElementById("lbo_" + p.id);
    const price = pEl && pEl.value !== "" ? N(pEl.value) : evPrice(p);
    const oldIn = oEl && oEl.value !== "" ? N(oEl.value) : 0;
    const old = oldIn > 0 ? oldIn : (price !== N(p.price) ? N(p.price) : 0);
    for (let i = 0; i < copies; i++) items.push({ name: pname(p), price, old: old !== price ? old : 0, noPrice: !showPr, code, sub: p.sku ? "SKU " + p.sku : "" });
  });
  document.querySelectorAll(".lbU").forEach(el => {
    if (!el.checked) return;
    const u = S.units.find(x => x.id === el.value); if (!u) return;
    let code = u.itemNo;
    if (!code) { code = gen(); b.update(rf("units", u.id), { itemNo: code }); wrote = true; }
    const p = S.products.find(x => x.id === u.productId) || {};
    items.push({ name: u.name, price: evPrice(p), old: evOld(p), noPrice: !showPr, code, sub: "IMEI " + u.id });
  });
  if (!items.length) return alert("Kuch chunein.");
  if (wrote) b.commit().catch(e => alert(e.message));
  printLabelItems(items, lay);
}

// ----- existing QR/barcode ko item se link karna (codes collection; doc id = c_ + hex code) -----
function codeDocId(code) {
  let h = "c_";
  for (let i = 0; i < code.length; i++) h += code.charCodeAt(i).toString(16).padStart(4, "0");
  return h;
}
function mapCodePrompt() {
  const code = (prompt("Jo QR ya barcode link karna hai, scan karein ya likhein:") || "").trim();
  if (code) openMapCode(code);
}
function openMapCode(code) {
  mapPending = code;
  const ex = S.codes.find(c => c.code === code);
  if (ex) return showModal(`<b>Ye code pehle se link hai</b><p class="mut">Ye ${ex.refType === "unit" ? "phone" : "accessory"} se linked hai. Badalna ho to pehle link hatayein.</p>
    <div class="row"><button class="ghost" onclick="codeDelete()">Link hatayein</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
  showModal(`<b>Code ko item se link karein</b><p class="mut">${esc(code)}</p>
    <div class="row"><input id="mcq" class="w" placeholder="Accessory naam / IMEI / ITM no / SKU"></div>
    <div class="row" style="margin-top:8px"><button onclick="mapCodeSave()">Link karein</button><button class="ghost" onclick="closeModal()">Band karein</button></div>`);
}
function mapCodeSave() {
  const code = mapPending; if (!code) return;
  const hit = resolveItem(($("#mcq").value || "").trim());
  if (!hit || hit.kind === "model") return alert("Item nahi mila. Accessory naam, IMEI, ITM no ya SKU likhein.");
  const refType = hit.kind === "unit" ? "unit" : "product", ref = hit.kind === "unit" ? hit.unit.id : hit.product.id;
  root().collection("codes").doc(codeDocId(code)).set({ code, refType, ref, date: today(), createdAt: nowS(), by: ACC ? ACC.email : "" })
    .then(() => logAct("code", `QR link ${refType} ${ref}`, ref)).catch(e => alert(e.message));
  mapPending = "";
  closeModal();
}
function codeDelete() {
  if (!mapPending) return;
  root().collection("codes").doc(codeDocId(mapPending)).delete().catch(e => alert(e.message));
  mapPending = "";
  closeModal();
}

// ----- camera scanner (BarcodeDetector: Chrome Android). Keyboard scanner har jagah chalta hai -----
async function openScanner() {
  scanTarget = tab === "stock" ? "stock" : "sale";
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return showModal(`<b>Scanner</b><p class="mut">Is browser mein camera scan support nahi (Chrome Android par chalta hai). Keyboard wala barcode scanner seedha input box mein scan karein, Enter khud aa jata hai.</p>`);
  }
  showModal(`<b>Barcode / QR scan karein</b><video id="scanVid" playsinline muted style="width:100%;border-radius:8px;background:#000"></video><p id="scanMsg" class="mut">Camera chalu ho raha hai...</p>`);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    const v = document.getElementById("scanVid");
    if (!v || !scanStream) return stopScanner();
    v.srcObject = scanStream; await v.play();
    const det = new BarcodeDetector({ formats: ["qr_code", "code_128", "ean_13", "ean_8", "code_39", "upc_a"] });
    scanTimer = setInterval(async () => {
      const vv = document.getElementById("scanVid");
      if (!vv || vv.readyState < 2) return;
      try {
        const codes = await det.detect(vv);
        const txt = codes && codes.length ? String(codes[0].rawValue || "") : "";
        if (!txt) return;
        const now = Date.now();
        if (txt === scanLast && now - scanLastAt < 2000) return;
        scanLast = txt; scanLastAt = now;
        onScanned(txt);
      } catch (e) {}
    }, 350);
    const msg = document.getElementById("scanMsg"); if (msg) msg.textContent = "Code camera ke saamne laayein.";
  } catch (e) {
    const msg = document.getElementById("scanMsg");
    if (msg) msg.textContent = "Camera nahi chal saka (" + (e.message || e.name) + "). Permission check karein ya keyboard scanner istemal karein.";
  }
}
function stopScanner() {
  if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
}
function onScanned(txt) {
  stopScanner();
  closeModal();
  const el = document.getElementById(scanTarget === "stock" ? "sq" : "code");
  if (!el) return;
  el.value = txt;
  if (scanTarget === "stock") stockSearch(); else addToCart();
}

// ----- purane items (product / phone) par item number lagana -----
function backfillItemNos() {
  if (!can("adj")) return;
  const pl = S.products.filter(p => p.kind !== "phone" && !p.itemNo), ul = S.units.filter(u => !u.itemNo);
  if (!pl.length && !ul.length) return alert("Sab items par item number hai.");
  if (!confirm(`${pl.length} accessories aur ${ul.length} phones ko item number diya jayega. Chalein?`)) return;
  const gen = itemNoGen(), ops = [];
  pl.forEach(p => ops.push({ op: "update", ref: rf("products", p.id), data: { itemNo: gen() } }));
  ul.forEach(u => ops.push({ op: "update", ref: rf("units", u.id), data: { itemNo: gen() } }));
  batchOps(ops).then(() => logAct("code", `Item no backfill: ${ops.length}`, "")).catch(e => alert(e.message));
}
