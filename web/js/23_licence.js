// ===== LICENCE: har device (Device ID) ko 90 din ka trial. Uske baad vendor ki signed key se renewal. =====
// LIC_PUB: vendor ki public key (vendor/licence_admin.html se copy karein). Private key sirf vendor ke paas rehti hai.
const LIC_PUB = "PASTE_LICENCE_PUBLIC_KEY";
const LIC_TRIAL_DAYS = 90, LIC_WARN_DAYS = 7, LIC_DAY = 86400000;
// ABHI: software sab ke liye free hai. Licence on karne ka switch Oracle (licence project) ke config/global doc mein enforce:true hai.
// Wo flag pos_lic_remote mein cache hota hai (offline bhi chalta hai). Default band: koi wall, banner ya trial count nahi.
const LIC_ENFORCE_DEFAULT = false;
let LIC = { mode: "pending", active: true, warn: false, exp: null, days: 0, shop: "", err: "" };
let licPub = null;
function b64uBytes(s) { let t = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), c => c.charCodeAt(0)); }
function b64uOf(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function licDate(d) { return d ? d.toLocaleDateString("en-GB") : "-"; }
async function licPubKey() {
  if (licPub) return licPub;
  if (!window.crypto || !crypto.subtle) throw new Error("Ye browser licence check nahi kar sakta. App ko https ya localhost par chalayein.");
  if (!LIC_PUB || LIC_PUB.startsWith("PASTE")) throw new Error("Vendor public key app mein nahi hai.");
  licPub = await crypto.subtle.importKey("spki", Uint8Array.from(atob(LIC_PUB), c => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  return licPub;
}
// key = "MSP1.<payload>.<signature>"; payload = base64url of {"d":"<device id>","e":"YYYY-MM-DD","s":"<dukaan>"}
async function licParse(key) {
  const parts = String(key || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "MSP1") throw new Error("Key ka format sahi nahi hai.");
  const sig = b64uBytes(parts[2]);
  if (b64uOf(sig) !== parts[2]) throw new Error("Key sahi nahi hai (signature ki encoding).");   // ek license ki ek hi shakl
  const ok = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, await licPubKey(), sig, new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) throw new Error("Key sahi nahi hai (signature match nahi hui).");
  const p = JSON.parse(new TextDecoder().decode(b64uBytes(parts[1])));
  if (p.d !== devId) throw new Error("Ye key is device ke liye nahi hai. Device ID: " + devId);
  return { exp: new Date(p.e + "T23:59:59"), shop: p.s || "" };
}
function licTrialStart() { let t = lsGet("pos_trial", null); if (!t) { t = Date.now(); lsSet("pos_trial", t); } return t; }
// Trial = 90 ACTIVE din (jin dinon app khuli). Har naye din par ek entry; 90 ho jayein to trial khatam.
function licTouchDay() {
  try {
    const d = new Date(), k = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
    let days = lsGet("pos_days", []);
    if (!Array.isArray(days)) days = [];
    if (!days.includes(k)) { days.push(k); if (days.length > 400) days = days.slice(-400); lsSet("pos_days", days); }
    return days.length;
  } catch (e) { return 0; }
}
// Licence on hai ya nahi: pehle remote flag (pos_lic_remote, Oracle se), warna LIC_ENFORCE_DEFAULT
function licEnforced() {
  const r = lsGet("pos_lic_remote", null);
  return r && typeof r.enforce === "boolean" ? r.enforce : LIC_ENFORCE_DEFAULT;
}
// pehle is device ki vendor key dekhta hai, warna 90 active din ka trial
async function licCheck() {
  if (!licEnforced()) { LIC = { mode: "free", exp: null, shop: "", err: "", active: true, days: 0, warn: false }; return LIC; }
  let exp = null, mode = "trial", shop = "", err = "";
  const k = lsGet("pos_lic", "");
  if (k) { try { const r = await licParse(k); exp = r.exp; shop = r.shop; mode = "key"; } catch (e) { err = e.message; } }
  if (!exp) {
    const used = licTouchDay();
    exp = new Date(Date.now() + Math.max(0, LIC_TRIAL_DAYS - used) * LIC_DAY);
  }
  const left = exp.getTime() - Date.now();
  LIC = { mode, exp, shop, err, active: left > 0, days: Math.max(0, Math.ceil(left / LIC_DAY)), warn: left > 0 && left <= LIC_WARN_DAYS * LIC_DAY };
  return LIC;
}
function licWall() { return LIC.mode !== "pending" && !LIC.active; }
// akhri 7 din se pehle koi banner nahi
function licBannerHtml() {
  if (!LIC.warn) return "";
  return `<div class="card" style="border-color:var(--bad)"><b>Licence ${LIC.days} din mein khatam ho rahi hai</b> (${esc(licDate(LIC.exp))}). Renewal ke liye Device ID <b>${esc(devId)}</b> vendor ko bhejein.</div>`;
}
function licFormHtml(id) {
  return `<div class="row" style="margin-top:8px"><input id="${id}" class="w" placeholder="Vendor ki di hui key (MSP1....)"><button onclick="licSaveFrom('${id}')">Key lagayein</button></div>`;
}
async function licSaveFrom(id) {
  const el = document.getElementById(id), v = el ? el.value.trim() : "";
  if (!v) return alert("Pehle key paste karein.");
  try {
    await licParse(v);
    lsSet("pos_lic", v);
    await licCheck();
    alert("Key lag gayi. Licence khatam hogi: " + licDate(LIC.exp));
  } catch (e) { alert(e.message); }
  render(true);
}
function licWallHtml() {
  return `<div class="card" style="max-width:560px;margin:12px auto">
    <h3>Licence khatam ho gayi</h3>
    <p class="mut">Is device par app abhi band hai. Aapka data mehfooz hai: owner "Local backup" se file download kar sakta hai. Renewal key lagane ke baad sab wapas chalne lagta hai.</p>
    <p>Device ID: <b>${esc(devId)}</b> <span class="mut">(ye vendor ko bhejein)</span></p>
    ${licFormHtml("lic_w")}
    ${LIC.err ? `<p class="low">${esc(LIC.err)}</p>` : ""}
    <div class="row" style="margin-top:12px"><button class="ghost" onclick="localBackup()">Local backup (file download)</button></div>
  </div>`;
}
// Settings ka licence card: expiry date hamesha dikhti hai, taake customer ko pata rahe
function licCardHtml() {
  if (!licEnforced()) return `<div class="card"><b>Licence</b><p class="mut" style="margin:6px 0">Ye software abhi sab ke liye <b>free</b> hai. Device ID: <b>${esc(devId)}</b></p></div>`;
  return `<div class="card"><b>Licence</b>
    <p class="mut" style="margin:6px 0">Mode: <b>${LIC.mode === "key" ? "vendor key" : "trial (90 active din)"}</b> · Khatam hogi: <b>${esc(licDate(LIC.exp))}</b> · Device ID: <b>${esc(devId)}</b></p>
    ${licFormHtml("lic_s")}
  </div>`;
}
// Password bhool gaye: reset link customer ke apne email par jata hai
async function resetPw() {
  const em = (document.getElementById("em") ? document.getElementById("em").value : "").trim().toLowerCase();
  const err = document.getElementById("lerr");
  if (!em) { if (err) err.textContent = "Pehle apni email likhein."; return; }
  try { await auth.sendPasswordResetEmail(em); alert("Password reset ka link is email par bhej diya gaya: " + em); }
  catch (e) { if (err) err.textContent = e.message; }
}
