// ===== device settings, shops, backup, Google Drive, Gemini =====
const GEMINI_DEFAULT = "gemini-3.8-flash";
let lastCopy = "";
function copyLast() { if (navigator.clipboard) navigator.clipboard.writeText(lastCopy); }
function saveDevSettings() {
  saveDevKeys({ gemini: ($("#kGem").value || "").trim(), geminiModel: ($("#kGemM").value || "").trim() || GEMINI_DEFAULT, driveClientId: ($("#kDrv").value || "").trim(), drawerOn: !!($("#kDrawer") && $("#kDrawer").checked) });
  alert("Device settings save ho gayi.");
}
function switchProfile(id) { lsSet(ACTIVE_KEY, id); location.reload(); }
function removeProfile(id) {
  if (!confirm("Ye shop is device se hata dein? Cloud ka data delete nahi hoga.")) return;
  lsSet(PROFILES_KEY, profiles().filter(p => p.id !== id));
  if (lsGet(ACTIVE_KEY, "") === id) { try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {} }
  location.reload();
}
function showCode() {
  lastCopy = encodeCfg(currentProfile.config);
  showModal(`<b>Doosra device jodein</b><p class="mut">Doosre device (PC ya naye mobile) par app kholein, "Ya doosre device ka config code" mein ye code paste karein, phir wahi Google account se login karein. Ye code kisi ko na dikhayein.</p>
    <div style="max-width:240px;margin:8px auto;background:#fff;padding:6px;border-radius:8px">${qrSvg(lastCopy)}</div>
    <p class="mut">QR: doosre phone ke camera ya Google Lens se scan karke text copy karein, ya code copy karke paste karein.</p>
    <pre>${esc(lastCopy)}</pre><button class="ghost" onclick="copyLast()">Copy</button>`);
}
function newShop() { stopSync(); uid = null; renderSetup(); }
function lastBackupText() { const v = lsGet("pos_bk_" + (currentProfile ? currentProfile.id : "x"), ""); return v ? new Date(v).toLocaleString() : "abhi tak nahi"; }
function markBackup() { lsSet("pos_bk_" + (currentProfile ? currentProfile.id : "x"), new Date().toISOString()); }
function backupObj() { const data = {}; COLLS.forEach(c => { data[c] = S[c]; }); return { app: "mobile-shop-pos", version: 3, exportedAt: nowS(), shop: S.shop, data }; }
function fileName() { return `mobile-pos-backup-${(S.shop.name || "shop").replace(/[^\w-]+/g, "_")}-${today()}.json`; }
function downloadFile(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function localBackup() { downloadFile(fileName(), JSON.stringify(backupObj()), "application/json"); markBackup(); }
async function restoreFile(file) {
  if (!file) return;
  let j = null;
  try { j = JSON.parse(await file.text()); } catch (e) { return alert("Ye file JSON nahi hai."); }
  if (!j || j.app !== "mobile-shop-pos" || !j.data) return alert("Ye backup file is app ki nahi lagti.");
  if (!confirm(`Restore karein? ${file.name} ka data cloud DB mein merge hoga (update/add). Kuch delete nahi hoga.`)) return;
  const ops = [];
  COLLS.forEach(c => (j.data[c] || []).forEach(d => { const { id, ...rest } = d; ops.push({ ref: rf(c, id), data: rest }); }));
  try {
    await batchOps(ops);
    if (j.shop) await root().set(j.shop, { merge: true });
    alert(`Restore ho gaya: ${ops.length} records.`);
  } catch (e) { alert("Restore error: " + e.message); }
}
const BOUND = "mposbackupboundary7d2f";
function multipartBody(name, text) {
  return [`--${BOUND}`, "Content-Type: application/json; charset=UTF-8", "", JSON.stringify({ name, mimeType: "application/json" }),
    `--${BOUND}`, "Content-Type: application/json", "", text, `--${BOUND}--`, ""].join("\r\n");
}
function driveToken(clientId) {
  return new Promise((resolve, reject) => {
    if (!window.google || !google.accounts || !google.accounts.oauth2) return reject(new Error("Google sign-in script load nahi hua (internet check karein)."));
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file",
      callback: r => (r && r.access_token ? resolve(r.access_token) : reject(new Error((r && r.error) || "Token nahi mila"))),
      error_callback: e => reject(new Error((e && (e.message || e.type)) || "Google popup band ho gaya"))
    });
    tc.requestAccessToken({ prompt: "" });
  });
}
async function driveBackup() {
  const k = devKeys();
  if (!k.driveClientId) return alert("Device settings mein Google OAuth Client ID daalein.");
  try {
    const token = await driveToken(k.driveClientId);
    const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": `multipart/related; boundary=${BOUND}` },
      body: multipartBody(fileName(), JSON.stringify(backupObj()))
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || ("HTTP " + r.status));
    markBackup();
    alert("Google Drive par backup ho gaya: " + j.name);
  } catch (e) { alert("Drive backup error: " + e.message); }
}
async function gemini(parts) {
  const k = devKeys();
  if (!k.gemini) throw new Error("Device settings mein Gemini API key daalein.");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(k.geminiModel || GEMINI_DEFAULT)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": k.gemini },
    body: JSON.stringify({ contents: [{ parts }] })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || ("HTTP " + r.status));
  return ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || "").join("").trim();
}
function luhnOk(s) { let sum = 0; for (let i = 0; i < s.length; i++) { let d = +s[s.length - 1 - i]; if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; } return sum % 10 === 0; }
function imeiFromPhoto() {
  pickImage(1024, async dataUrl => {
    try {
      const txt = await gemini([
        { text: "Is photo mein phone ka IMEI number(s) dhoondein. Sirf JSON array dein, jaise [\"356938035643809\"]. Har IMEI 15 digit ka ho. Kuch na mile to []." },
        { inline_data: { mime_type: "image/jpeg", data: dataUrl.split(",")[1] } }
      ]);
      const found = [...new Set((txt.match(/\d{15}/g) || []).filter(luhnOk))];
      const ta = document.getElementById("bimei");
      if (ta && found.length) ta.value = ((ta.value ? ta.value + " " : "") + found.join(" ")).trim();
      alert(found.length ? `${found.length} IMEI mile. Check karke Line add karein.` : "IMEI nahi mila. Photo saaf le kar dobara try karein.");
    } catch (e) { alert("Gemini error: " + e.message); }
  });
}
function shopSummary() {
  const t = today(), m = t.slice(0, 7);
  const sm = S.sales.filter(s => (s.date || "").startsWith(m));
  const models = {};
  sm.forEach(s => (s.items || []).forEach(i => { models[i.name] = (models[i.name] || 0) + N(i.qty); }));
  const st = S.sales.filter(s => s.date === t);
  return {
    shop: S.shop.name || "", date: t,
    today: { bills: st.length, total: r2(st.reduce((a, s) => a + N(s.total), 0)) },
    month: { bills: sm.length, sales_total: r2(sm.reduce((a, s) => a + N(s.total), 0)), expenses: r2(S.expenses.filter(e => (e.date || "").startsWith(m)).reduce((a, e) => a + N(e.amount), 0)) },
    top_models_month: Object.entries(models).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty })),
    phones_in_stock: S.units.filter(u => u.status === "in_stock").length,
    udhaar_customers: S.customers.filter(c => N(c.balance) > 0).length,
    udhaar_total: r2(S.customers.reduce((a, c) => a + Math.max(0, N(c.balance)), 0)),
    emi_overdue: overdueTotals(),
    low_stock_accessories: S.products.filter(p => p.kind !== "phone" && N(p.qty) <= N(p.low)).map(p => ({ name: p.name, qty: N(p.qty) }))
  };
}
async function askAi() {
  const q = ($("#aiq").value || "").trim();
  if (!q) return;
  aiBusy = true; aiAnswer = ""; render(true);
  try {
    aiAnswer = (await gemini([{ text: "Aap is dukaan ke munshi hain. Neeche dukaan ka summary JSON hai. Sawal ka jawab Roman Urdu/Hinglish mein chhota aur saaf dein. Sirf diye gaye data par bharosa karein, andaza na lagayein.\n\nSUMMARY:\n" + JSON.stringify(shopSummary()) + "\n\nSAWAL: " + q }])) || "Jawab khali aaya.";
  } catch (e) { aiAnswer = "Gemini error: " + e.message; }
  aiBusy = false; render(true);
}
function vAi() {
  return `<div class="card"><b>Gemini se shop ka sawal-jawab</b>
    <p class="mut">Sirf totals aur stock ka summary Gemini ko jata hai. Customer ke naam aur phone nahi jate. Device settings mein API key zaroor daalein.</p>
    <div class="row"><input id="aiq" class="w" placeholder="Jaise: is mahine kitna profit hua? / udhaar kitna baqi hai?"><button onclick="askAi()" ${aiBusy ? "disabled" : ""}>Pucho</button></div>
    <p style="white-space:pre-wrap;margin-top:10px">${esc(aiBusy ? "Gemini soch raha hai..." : aiAnswer)}</p></div>`;
}

