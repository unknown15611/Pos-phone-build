// ===== LICENCE SYNC: device ki licence licence project (licence_admin_app wala) se real-time aati hai =====
// Admin app ka Firebase config yahan paste karein (licence_admin_app/README.md dekhein). PASTE rehne tak ye band rehta hai,
// aur purana offline key + 90 din ka trial (23_licence.js) hi chalta hai. Ye shop ke apne Firebase project se alag hai.
const LICSYNC_CFG = { apiKey: "PASTE_LIC_APIKEY", authDomain: "PASTE_LIC_AUTHDOMAIN", projectId: "PASTE_LIC_PROJECTID", appId: "PASTE_LIC_APPID" };
const LIC_SYNC_VER = "2026.11";
const LIC_MID_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
let licSyncDb = null, licSyncAuth = null, licSyncUnsub = null, licSyncBusy = false, licSyncTrialDone = false, licSyncErr = "";

function licSyncOn() {
  return typeof firebase !== "undefined" && typeof firebase.initializeApp === "function" &&
    Object.keys(LICSYNC_CFG).every(k => LICSYNC_CFG[k] && !String(LICSYNC_CFG[k]).startsWith("PASTE"));
}
// Machine ID: pehli dafa ban kar is browser ke liye pakki ho jaati hai (12 characters, sirf A-Z aur 2-9)
function licMid() {
  let m = lsGet("pos_mid", "");
  if (!/^[A-Z2-9]{12}$/.test(m || "")) {
    const r = new Uint8Array(12); crypto.getRandomValues(r);
    m = Array.from(r, b => LIC_MID_CHARS[b % LIC_MID_CHARS.length]).join("");
    lsSet("pos_mid", m);
  }
  return m;
}
const licFmtMid = m => String(m || "").replace(/(.{4})(?=.)/g, "$1-");
const licTsMs = t => !t ? null : typeof t.toMillis === "function" ? t.toMillis() : (t.seconds != null ? t.seconds * 1000 : null);
const licDevName = () => lsGet("pos_devname", "") || (((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "Device") + " " + devId);
const licSrvGet = () => lsGet("pos_lsrv", null);
const licHash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
function licSrvSave(rec) { lsSet("pos_lsrv", rec); }

// Server ka aakhri record (cache, offline mein bhi kaam aata hai) device ka licence badalta hai.
// Block / suspend sab par bhaari. Warna server ki expiry lagti hai.
function licOverlay(base) {
  if (!licEnforced()) return base;   // free mode: server ka block ya expiry bhi lagu nahi hoti
  const s = licSrvGet();
  if (!s || s.mid !== licMid()) return base;
  if (s.status === "blocked" || s.status === "suspended") {
    const why = s.status === "blocked" ? "Ye machine admin ne block ki hui hai" : "Is machine ki licence admin ne suspend ki hui hai";
    return Object.assign({}, base, { mode: "server", active: false, warn: false, days: 0, err: why + ". Machine ID: " + licFmtMid(s.mid) + " (admin ko bhejein)" });
  }
  let exp = null, mode = "trial";
  if (s.type === "paid" && s.expMs) { exp = new Date(s.expMs); mode = "server"; }
  // trial ka waqt device par active din se chalta hai (23_licence.js). Admin ka trial reset device ke din bhi reset karta hai.
  if (s.type === "trial" && s.trialMs) {
    const seen = lsGet("pos_trial_seen", 0);
    if (!seen) lsSet("pos_trial_seen", s.trialMs);
    else if (seen !== s.trialMs) { lsSet("pos_days", []); lsSet("pos_trial_seen", s.trialMs); }
  }
  if (!exp) return base;
  if (base.mode === "key" && base.exp && base.exp > exp) return base;   // purani vendor key abhi zyada lambi hai
  const left = exp.getTime() - Date.now();
  return Object.assign({}, base, { mode, exp, active: left > 0, days: Math.max(0, Math.ceil(left / LIC_DAY)), warn: left > 0 && left <= LIC_WARN_DAYS * LIC_DAY,
    err: left > 0 ? "" : "Licence khatam ho gayi. Machine ID: " + licFmtMid(s.mid) + " (admin ko bhejein)" });
}
// 23_licence.js ka licCheck wrap: pehle wahi purana logic, phir server ka record. 23_licence.js mein koi change nahi.
const licCheckBase = licCheck;
licCheck = async function () { await licCheckBase(); LIC = licOverlay(LIC); return LIC; };
async function licSyncApply() {
  await licCheck();
  if (typeof render === "function") render(true);
}

// ----- connection: licence project ka alag Firebase app (shop ka app nahi chhedte) -----
async function licSyncConnect() {
  if (licSyncDb) return;
  const app = firebase.apps.some(a => a.name === "licence") ? firebase.app("licence") : firebase.initializeApp(LICSYNC_CFG, "licence");
  const a2 = app.auth(), d2 = app.firestore();
  // pehle pata chalne do ke pichhli login hai ya nahi; phir hi naya anonymous account banta hai
  await new Promise(res => { let un = null; un = a2.onAuthStateChanged(() => { if (typeof un === "function") un(); res(); }); });
  if (!a2.currentUser) await a2.signInAnonymously();
  licSyncAuth = a2; licSyncDb = d2;
}
// real-time: is device ka licence doc badlega to turant cache aur screen dono update
function licSyncListen() {
  if (licSyncUnsub || !licSyncDb) return;
  const mid = licMid();
  licSyncUnsub = licSyncDb.collection("licences").doc(mid).onSnapshot(snap => {
    if (!snap.exists) return;
    const d = snap.data() || {};
    licSrvSave({ mid, type: d.type || "trial", status: d.status || "active", key: d.key || "", expMs: licTsMs(d.expiresAt), trialMs: licTsMs(d.trialStart), at: Date.now() });
    licSyncApply();
  }, e => { licSyncErr = (e && e.message) || "licence listener band hua"; licSyncUnsub = null; });
}
// remote on/off flag: licence project ke config/global doc mein { enforce: true | false }. Sirf ye flag padhta hai, device ki koi maloomat nahi bhejta.
let licCfgUnsub = null;
function licCfgListen() {
  if (licCfgUnsub || !licSyncDb) return;
  licCfgUnsub = licSyncDb.collection("config").doc("global").onSnapshot(snap => {
    const d = snap.data() || {};
    if (typeof d.enforce !== "boolean") return;
    const was = licEnforced();
    lsSet("pos_lic_remote", { enforce: d.enforce });
    if (was !== d.enforce) licSyncApply();
  }, () => { licCfgUnsub = null; });
}
// pehli dafa: server par is machine ka record nahi to 90 din ka trial banta hai.
// trialStart = pehle wala local trial (agar pehle se chal raha tha), taake local trial ka waqt zaya na ho.
async function licEnsureTrial() {
  const mid = licMid(), ref = licSyncDb.collection("licences").doc(mid);
  const snap = await ref.get();
  if (snap.exists) return;
  const F = firebase.firestore;
  const startMs = Math.min(licTrialStart(), Date.now());
  await ref.set({ mid, type: "trial", status: "active", key: "TRIAL-" + mid.slice(-6), trialStart: F.Timestamp.fromMillis(startMs), createdAt: F.FieldValue.serverTimestamp(), updatedAt: F.FieldValue.serverTimestamp() });
}
// machines/{mid}: anonymous hissa (device ID, naam, app version) sirf usage consent par. Shop ki maloomat (naam, address, photo, owner email) sirf profile consent par. Badalne par, ya har 12 ghante.
async function licSyncProfile(force, withPii) {
  if (!licSyncDb || !licSyncAuth || !licSyncAuth.currentUser) return;
  const mid = licMid(), u = (typeof auth !== "undefined" && auth) ? auth.currentUser : null;
  const data = { mid, devId, deviceName: licDevName(), appVer: LIC_SYNC_VER, uid: licSyncAuth.currentUser.uid };
  if (withPii && u && u.email && typeof S !== "undefined" && S.shop) Object.assign(data, { ownerEmail: u.email, shopName: S.shop.name || "", address: S.shop.address || "", photo: S.shop.photo || "" });
  const h = String(licHash(JSON.stringify(data)));
  const fresh = Date.now() - Number(lsGet("pos_lsprofAt", 0)) < 12 * 3600000;
  if (!force && fresh && lsGet("pos_lsprof", "") === h) return;
  await licSyncDb.collection("machines").doc(mid).set(Object.assign({}, data, { lastSeen: firebase.firestore.FieldValue.serverTimestamp() }), { merge: true });
  lsSet("pos_lsprof", h); lsSet("pos_lsprofAt", Date.now());
}
// ek poora sync round: connect, trial (ek dafa), listener, profile. Offline ho to khamosh, agli dafa phir koshish.
async function licSyncRun(force) {
  if (licSyncBusy || !licSyncOn()) return;
  if (new URLSearchParams(location.search).get("display") === "1") return;
  licSyncBusy = true;
  try {
    await licSyncConnect();
    licCfgListen();   // remote on/off flag: sirf padhta hai, device ki koi maloomat nahi bhejta
    // device registration (licence doc, trial) sirf licence on hone par ya owner ke usage consent par. Free mode mein kuch nahi jata.
    if (licEnforced() || consentOn("usage")) {
      licSyncListen();   // listener pehle: offline ho to bhi cache se chalta hai, net aate hi khud update hota hai
      if (!licSyncTrialDone) { await licEnsureTrial(); licSyncTrialDone = true; }
    }
    if (consentOn("usage") || consentOn("profile")) await licSyncProfile(!!force, consentOn("profile"));
    licSyncErr = "";
  } catch (e) { licSyncErr = e && e.code === "unavailable" ? "Internet nahi hai. Net aane par khud sync hoga." : ((e && e.message) || String(e)); }
  finally { licSyncBusy = false; }
}
if (licSyncOn()) { licSyncRun(); setInterval(() => licSyncRun(), 60000); window.addEventListener("online", () => licSyncRun()); }

// ----- Data sharing: sab OFF (default). Customer ka naam, number, bill, invoice, prescription, stock ya sales kabhi vendor ko nahi jata. -----
function consentGet() { const c = lsGet("pos_consent", null); return c && typeof c === "object" ? c : {}; }
function consentOn(k) { return consentGet()[k] === true; }
function consentSet(k, v) {
  const c = consentGet();
  c[k] = !!v;
  lsSet("pos_consent", c);
  if (v) { lsSet("pos_lsprof", ""); licSyncRun(true); }
  else licConsentApply();
  render(true);
}
// consent band hone par vendor project se us ki maloomat hat jati hai (dono band = poora machine record hat jata hai)
async function licConsentApply() {
  try {
    if (!licSyncDb || !licSyncAuth || !licSyncAuth.currentUser) return;
    const ref = licSyncDb.collection("machines").doc(licMid()), F = firebase.firestore.FieldValue;
    if (!consentOn("usage") && !consentOn("profile")) await ref.delete();
    else if (!consentOn("profile")) await ref.set({ mid: licMid(), uid: licSyncAuth.currentUser.uid, ownerEmail: F.delete(), shopName: F.delete(), address: F.delete(), photo: F.delete() }, { merge: true });
    lsSet("pos_lsprof", "");
  } catch (e) { licSyncErr = (e && e.message) || String(e); }
}
function consentCardHtml() {
  const ck = k => (consentOn(k) ? " checked" : "");
  return `<div class="card"><b>Data sharing (optional)</b>
    <p class="mut" style="margin:6px 0">Dono default mein band hain. Customers ka naam, number, bill, invoice, prescription, stock aur sales kabhi vendor ko nahi jate.</p>
    <label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox"${ck("usage")} onchange="consentSet('usage', this.checked)"><span>Anonymous usage: sirf device ID aur app version</span></label>
    <label class="row" style="gap:8px;align-items:flex-start;margin-top:8px"><input type="checkbox"${ck("profile")} onchange="consentSet('profile', this.checked)"><span>Dukaan ki maloomat: dukaan ka naam, address, photo aur owner ka email</span></label>
  </div>`;
}

// ----- Settings ka card -----
function licSyncCardHtml() {
  const s = licSrvGet(), shop = (typeof S !== "undefined" && S.shop) || {};
  const state = !licSyncOn() ? "band (config paste nahi hua)" : licSyncDb ? "connected" : "connect ho raha hai (offline ho to baad mein)";
  return `<div class="card"><b>Licence sync (real-time)</b>
    <p class="mut" style="margin:6px 0">Machine ID: <b>${esc(licFmtMid(licMid()))}</b> · Device ID: <b>${esc(devId)}</b> · Status: <b>${esc(state)}</b>${s ? ` · Server: <b>${esc(s.type)} / ${esc(s.status)}</b>` : ""}</p>
    <div class="row"><input id="ldn" class="w" placeholder="Device ka naam (jaise: Counter 1)" value="${esc(lsGet("pos_devname", ""))}"><button class="ghost" onclick="licDevNameSave()">Naam save</button></div>
    ${can("set") ? `<div class="row" style="margin-top:8px"><span class="mut">Dukaan ki photo (vendor ko sirf "Dukaan ki maloomat" share par jayegi):</span><input type="file" accept="image/*" onchange="licShopPhotoPick(this)">${shop.photo ? `<img src="${esc(shop.photo)}" alt="" style="height:44px;border-radius:8px">` : ""}</div>` : ""}
    <div class="row" style="margin-top:8px"><button class="ghost" onclick="licSyncNow()">Abhi sync karein</button>${licSyncErr ? `<span class="low">${esc(licSyncErr)}</span>` : ""}</div>
  </div>`;
}
function licDevNameSave() {
  const v = ((document.getElementById("ldn") || {}).value || "").trim();
  lsSet("pos_devname", v); lsSet("pos_lsprof", "");
  licSyncRun(true).then(() => { if (typeof render === "function") render(true); });
}
function licSyncNow() {
  lsSet("pos_lsprof", "");
  licSyncRun(true).then(() => alert(licSyncErr ? "Sync nahi hua: " + licSyncErr : "Sync ho gaya. Machine ID: " + licFmtMid(licMid())));
}
function licShopPhotoPick(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  if (!can("set")) return alert("Sirf owner dukaan ki photo badal sakta hai.");
  licResizeImg(f, 240, url => root().set({ photo: url }, { merge: true })
    .then(() => { S.shop.photo = url; alert("Photo save ho gayi."); licSyncRun(true); render(true); })
    .catch(e => alert(e.message)));
}
// photo ko chhota (240px) JPEG banata hai, taake Firestore ka doc halka rahe
function licResizeImg(file, max, cb) {
  const fr = new FileReader();
  fr.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.72));
    };
    im.onerror = () => alert("Ye photo nahi khul rahi.");
    im.src = fr.result;
  };
  fr.readAsDataURL(file);
}
