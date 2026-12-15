// ===== 1. Firebase config: apne Firebase project ki values yahan paste karein =====
const FIREBASE_CONFIG = { apiKey:"PASTE_HERE", authDomain:"PASTE_HERE", projectId:"PASTE_HERE", appId:"PASTE_HERE" };

// ===== helpers =====
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const N = v => Number(v || 0);
const r2 = v => Math.round(N(v) * 100) / 100;
const money = v => "Rs. " + r2(v).toLocaleString("en-PK", {minimumFractionDigits:2, maximumFractionDigits:2});
const today = () => new Date().toLocaleDateString("en-CA");
const nowS = () => new Date().toLocaleString("en-GB", {hour12:false}).replace(",", "");
const digits = s => { let d = String(s || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "92" + d.slice(1); return d; };
const csvLine = rows => rows.map(r => r.map(v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
const devId = (() => { try { let d = localStorage.getItem("pos_dev"); if (!d) { d = Math.random().toString(36).slice(2, 6).toUpperCase(); localStorage.setItem("pos_dev", d); } return d; } catch (e) { return "D" + Math.random().toString(36).slice(2, 6).toUpperCase(); } })();
function nextInv() { const k = "pos_seq_" + (currentProfile ? currentProfile.id : "x"); const n = Number(lsGet(k, 0)) + 1; lsSet(k, n); return `INV-${devId}-${String(n).padStart(4, "0")}`; }
const MAIN = "main";

// ===== state =====
let auth, db, FV, uid = null, unsubs = [], pending = false, ACC = null, ROLE = "owner", authSeq = 0, lastTab = null;
let loginMsg = "", denyHandled = false;
const COLLS = ["products","units","customers","suppliers","purchases","sales","expenses","payments","installments","codes","holds","returns","orders","supRets","transfers","vouchers","giftcards","adjustments","repairs","employees","attendance","payroll","events","shifts","locker","categories"];
const S = { shop:{}, activity:[], staff:[], products:[], units:[], customers:[], suppliers:[], purchases:[], sales:[], expenses:[], payments:[], installments:[], codes:[], holds:[], returns:[], orders:[], supRets:[], transfers:[], vouchers:[], giftcards:[], adjustments:[], repairs:[], employees:[], attendance:[], payroll:[] };
let tab = "sale", cart = [], buyCart = [], sIn = blankSIn(), aiAnswer = "", aiBusy = false;
// [key, label, permission]
const TABS = [["sale","Sale","sale"],["bills","Bills","bills"],["buy","Buying","buy"],["stock","Stock","stock"],["cust","Customers","cust"],["sup","Suppliers","sup"],["emi","EMI","emi"],["pay","Payments","pay"],["rem","Reminders","rem"],["repair","Repairs","repair"],["cash","Roznamcha","cash"],["exp","Expenses","exp"],["rep","Buy/Sell","rep"],["pnl","P&L","pnl"],["hr","Staff/Payroll","hr"],["branch","Branches","branch"],["log","Log","log"],["fbr","FBR","fbr"],["ai","AI","ai"],["set","Settings","set"]];
const ROLE_PERMS = {
  manager: ["sale","bills","ret","hold","disc","price","buy","stock","adj","po","cust","loy","sup","emi","pay","rem","cash","exp","rep","pnl","repair","hr","branch","log","fbr","ai","att"],
  cashier: ["sale","bills","hold","cust","repair","att"]
};
function can(k) { if (ROLE === "owner") return true; const l = ROLE_PERMS[ROLE]; return !!l && l.includes(k); }
const VS = { rf: today().slice(0, 8) + "01", rt: today(), em: today().slice(0, 7), fm: today().slice(0, 7), cd: today(), pf: today().slice(0, 8) + "01", pt: today(), pb: "all" };
function blankSIn() { return { disc:"", pays:[{m:"cash", a:""}], emi:false, emiN:"", emiFirst:"", gName:"", gPhone:"", vcode:"", voucher:null, trade:null, cphone:"", cname:"", ccnic:"" }; }

// ===== device-level settings: har shop ka Firebase config is device par alag save hota hai =====
const PROFILES_KEY = "pos_profiles", ACTIVE_KEY = "pos_active", KEYS_KEY = "pos_keys";
let currentProfile = null;
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function validConfig(c) { return !!(c && c.apiKey && c.projectId && !String(c.apiKey).startsWith("PASTE") && !String(c.projectId).startsWith("PASTE")); }
function profiles() { return lsGet(PROFILES_KEY, []); }
function activeProfile() {
  const list = profiles();
  const p = list.find(x => x.id === lsGet(ACTIVE_KEY, "")) || list[0];
  if (p && validConfig(p.config)) return p;
  if (validConfig(FIREBASE_CONFIG)) return { id: "default", name: "Default", config: FIREBASE_CONFIG };
  return null;
}
function devKeys() { return (lsGet(KEYS_KEY, {})[currentProfile ? currentProfile.id : "x"]) || {}; }
function saveDevKeys(k) { const all = lsGet(KEYS_KEY, {}); all[currentProfile.id] = k; lsSet(KEYS_KEY, all); }
function parseConfig(text) {
  const t = String(text || ""), out = {};
  ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"].forEach(k => {
    const m = t.match(new RegExp(k + "\\s*:\\s*[\"']([^\"']+)[\"']")) || t.match(new RegExp("\"" + k + "\"\\s*:\\s*\"([^\"]+)\""));
    if (m) out[k] = m[1];
  });
  return out;
}
function encodeCfg(c) { return btoa(unescape(encodeURIComponent(JSON.stringify(c)))); }
function decodeCfg(s) { return JSON.parse(decodeURIComponent(escape(atob(String(s).trim())))); }
function renderSetup(msg) {
  $("#title").textContent = "Shop setup";
  $("#app").innerHTML = `<div class="card" style="max-width:560px;margin:12px auto">
    <h3>Shop setup</h3>
    <p class="mut">Har shop ka apna Firebase project hota hai. Firebase console mein: Firestore banayein, Authentication > Email/Password on karein, Firestore Rules paste karein, aur collection "allowed" mein apni email (chhote huruf mein) ka doc banayein. Phir Web app ka config yahan paste karein.</p>
    <div class="row"><input id="sp_name" class="w" placeholder="Shop ka naam"></div>
    <div class="row" style="margin-top:8px"><textarea id="sp_cfg" class="w" rows="6" placeholder="Firebase config paste karein (apiKey, projectId wala object ya JSON)"></textarea></div>
    <div class="row" style="margin-top:8px"><input id="sp_code" class="w" placeholder="Ya doosre device ka config code paste karein"></div>
    <div class="row" style="margin-top:10px"><button onclick="saveProfileFromForm()">Save aur chalayein</button>${profiles().length ? `<button class="ghost" onclick="location.reload()">Wapas</button>` : ""}</div>
    <p id="sp_err" class="low">${esc(msg || "")}</p></div>`;
}
function saveProfileFromForm() {
  let cfg = null;
  try { cfg = $("#sp_code").value.trim() ? decodeCfg($("#sp_code").value) : parseConfig($("#sp_cfg").value); } catch (e) { cfg = null; }
  if (!validConfig(cfg)) { $("#sp_err").textContent = "Config sahi nahi hai. apiKey aur projectId zaroor hon."; return; }
  const id = "s" + Date.now().toString(36);
  lsSet(PROFILES_KEY, [...profiles(), { id, name: ($("#sp_name").value || "").trim() || "Meri Dukaan", config: cfg }]);
  lsSet(ACTIVE_KEY, id);
  location.reload();
}

// ===== boot, auth, roles =====
function boot() {
  if (typeof firebase === "undefined") { $("#app").innerHTML = `<div class="card" style="margin:12px">Firebase SDK load nahi hua. Internet check karein.</div>`; return; }
  currentProfile = activeProfile();
  if (!currentProfile) { renderSetup(); return; }
  firebase.initializeApp(currentProfile.config);
  auth = firebase.auth(); db = firebase.firestore(); FV = firebase.firestore.FieldValue;
  db.enablePersistence({synchronizeTabs:true}).catch(() => {});   // offline cache + queue
  window.addEventListener("online", () => setStatus("Online"));
  window.addEventListener("offline", () => setStatus("Offline - changes device par save hain"));
  document.addEventListener("focusout", () => { if (pending) setTimeout(() => render(), 150); });
  auth.onAuthStateChanged(u => { onAuth(u); });
  licCheck().then(() => render(true));
}
// Login ke baad: owner (apna shop) ya staff (owner ka shop, role ke saath)
async function onAuth(u) {
  const seq = ++authSeq;
  if (!u) { uid = null; ACC = null; stopSync(); renderLogin(); return; }
  const acc = await resolveAccess(u);
  if (seq !== authSeq) return;
  // naya device / cache nahi, aur net nahi: owner screen nahi, sirf message (sign out nahi)
  if (acc && acc.needNet) { ACC = null; uid = null; stopSync(); loginMsg = "Pehli login ke liye internet chahiye. Net aane par dobara login karein."; renderLogin(); return; }
  if (!acc || acc.denied) return denied(acc && acc.denied ? "Aap ka staff access band hai. Owner se rabta karein." : "Access nahi mila. Owner se rabta karein.");
  ACC = acc; uid = acc.shopUid; ROLE = acc.role;
  startSync();
  render(true);
}
async function resolveAccess(u) {
  const email = String(u.email || "").toLowerCase();
  const ck = "pos_acc_" + (currentProfile ? currentProfile.id : "x") + "_" + email;
  try {
    const idx = await db.collection("staffIndex").doc(email).get();
    if (idx.exists && idx.data().shopUid && idx.data().shopUid !== u.uid) {
      const st = await db.collection("shops").doc(idx.data().shopUid).collection("staff").doc(email).get();
      if (!st.exists || st.data().active === false) return { denied: true };
      const acc = { shopUid: idx.data().shopUid, role: st.data().role === "manager" ? "manager" : "cashier", name: st.data().name || email, email, staff: true };
      lsSet(ck, acc);
      return acc;
    }
    const acc = { shopUid: u.uid, role: "owner", name: email, email, staff: false };
    lsSet(ck, acc);
    return acc;
  } catch (e) {
    const c = lsGet(ck, null);          // offline: pichli baar ka access
    if (c) return c;                    // pichli dafa ka role (owner ya staff) wahi rahega
    return { needNet: true };           // naya device, net nahi: owner ka screen nahi
  }
}
function setStatus(t) { $("#status").textContent = t; }
function root() { return db.collection("shops").doc(uid); }
function rf(c, id) { return root().collection(c).doc(id); }
function startSync() {
  stopSync();
  const r = root();
  unsubs.push(r.onSnapshot(s => { S.shop = s.exists ? s.data() : {}; render(); }, e => { if (e.code === "permission-denied") denied("Ye account is shop ka data nahi dekh sakta. Owner se rabta karein."); }));
  COLLS.forEach(c => unsubs.push(r.collection(c).onSnapshot(qs => {
    S[c] = qs.docs.map(d => ({ id: d.id, ...d.data() }));
    setStatus(qs.metadata.hasPendingWrites ? "Sync ho raha hai..." : (navigator.onLine ? "Synced" : "Offline"));
    render();
  }, e => (e.code === "permission-denied" ? denied() : setStatus("Error: " + e.message)))));
  unsubs.push(r.collection("activity").orderBy("ts", "desc").limit(300).onSnapshot(qs => { S.activity = qs.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {}));
  if (ROLE === "owner") unsubs.push(r.collection("staff").onSnapshot(qs => { S.staff = qs.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {}));
}
function stopSync() { unsubs.forEach(u => u()); unsubs = []; }
function denied(msg) {
  if (denyHandled) return;
  denyHandled = true;
  loginMsg = msg || "Ye email is shop mein allowed nahi hai. Owner se rabta karein.";
  setTimeout(() => { stopSync(); if (auth) auth.signOut().catch(() => {}).finally(() => { denyHandled = false; }); }, 0);
}
function logOut() { stopSync(); if (auth) auth.signOut().catch(() => {}); }

// ===== auth UI =====
function renderLogin() {
  const msg = loginMsg; loginMsg = "";
  $("#title").textContent = "Mobile Shop POS";
  $("#app").innerHTML = `<div class="card" style="max-width:380px;margin:40px auto">
    <h3>Login</h3>
    <div class="row"><input id="em" class="w" type="email" placeholder="Email"></div>
    <div class="row" style="margin-top:8px"><input id="pw" class="w" type="password" placeholder="Password (6+ characters)"></div>
    <div class="row" style="margin-top:10px"><button onclick="login()">Login</button><button class="ghost" onclick="signup()">Naya account</button><button class="ghost" onclick="resetPw()">Password bhool gaye</button></div>
    <p class="mut">Owner: apni email se login. Staff: owner se mili email se "Naya account" banayein, phir login karein. Data cloud par sync hota hai.</p>
    <p id="lerr" class="low">${esc(msg)}</p></div>`;
}
async function login() {
  try { await auth.signInWithEmailAndPassword($("#em").value.trim().toLowerCase(), $("#pw").value); }
  catch (e) { $("#lerr").textContent = e.message; }
}
async function signup() {
  const em = $("#em").value.trim().toLowerCase();
  try {
    const c = await auth.createUserWithEmailAndPassword(em, $("#pw").value);
    let isStaff = false;
    try { isStaff = (await db.collection("staffIndex").doc(em).get()).exists; } catch (e) { isStaff = false; }
    if (!isStaff) {
      // naya shop: shop doc + demo items ek hi batch mein (owner Settings se demo hata sakta hai)
      const sb = db.batch();
      sb.set(db.collection("shops").doc(c.user.uid), { name:"Meri Dukaan", taxRate:18, warrantyMonths:6, paper:"80", createdAt:nowS() });
      demoSeed(sb, c.user.uid);
      await sb.commit();
    }
  } catch (e) {
    if (e.code === "permission-denied") denied();
    else $("#lerr").textContent = e.message;
  }
}

// ===== shop settings, permissions, activity =====
function shopCfg() {
  const s = S.shop || {};
  return {
    paper: s.paper || "80",
    warrantyMonths: s.warrantyMonths == null ? 6 : N(s.warrantyMonths),
    taxRate: s.taxRate == null ? 18 : N(s.taxRate),
    pts: { earnRs: s.pts && s.pts.earnRs != null ? N(s.pts.earnRs) : 100, valueRs: s.pts && s.pts.valueRs != null ? N(s.pts.valueRs) : 1 },
    pay: s.pay || {}
  };
}
function logAct(action, text, ref) {
  try {
    if (!db || !uid) return;
    root().collection("activity").add({ ts: Date.now(), at: nowS(), by: ACC ? ACC.email : "", role: ROLE, action, text: String(text || "").slice(0, 300), ref: String(ref || "") }).catch(() => {});
  } catch (e) {}
}
function warrantyEndFrom(d) { const m = shopCfg().warrantyMonths; return m > 0 ? addMonths(d, m) : ""; }
function warrantyText(u) { if (!u.warrantyEnd) return "-"; return (u.warrantyEnd >= today() ? "Chal rahi hai, " : "Khatam, ") + u.warrantyEnd; }
function statusWord(u) {
  if (u.status === "in_stock") return "stock mein";
  if (u.status === "sold") return "BIK GAYA" + (u.soldAt ? " (" + u.soldAt + ")" : "");
  if (u.status === "lost") return "Lost / damage";
  if (u.status === "sup_return") return "Supplier ko wapas";
  return u.status || "";
}

// ===== branches (stock har branch ka alag) =====
function devBranch() { return lsGet("pos_branch_" + (currentProfile ? currentProfile.id : "x"), MAIN); }
function branchList() { return (S.shop.branches && S.shop.branches.length) ? S.shop.branches : [{ id: MAIN, name: "Main" }]; }
function branchName(id) { const b = branchList().find(x => x.id === id); return b ? b.name : (id || "Main"); }
function brOf(x) { return (x && x.branch) || MAIN; }
function bqty(p, br) { if (!p) return 0; return p.qtyBy ? N(p.qtyBy[br]) : (br === MAIN ? N(p.qty) : 0); }
// total qty aur branch qty ek saath badlti hai (purane products ka qtyBy pehli baar banta hai)
function qtyDelta(b, p, br, d) {
  const ref = rf("products", p.id);
  if (!p.qtyBy) { const m = { [MAIN]: N(p.qty) }; m[br] = N(m[br]) + d; b.update(ref, { qty: FV.increment(d), qtyBy: m }); }
  else b.update(ref, { qty: FV.increment(d), ["qtyBy." + br]: FV.increment(d) });
}
// transfer: total qty nahi badlti
function qtyMove(b, p, from, to, q) {
  const ref = rf("products", p.id);
  if (!p.qtyBy) b.update(ref, { qtyBy: { [MAIN]: N(p.qty) } });
  b.update(ref, { ["qtyBy." + from]: FV.increment(-q), ["qtyBy." + to]: FV.increment(q) });
}
function pname(p) { return p ? p.name + (p.variant ? " - " + p.variant : "") : ""; }
function stockOf(pid, br) { return S.units.filter(u => u.productId === pid && u.status === "in_stock" && (!br || brOf(u) === br)).length; }

// ===== item numbers: ITM-<devId>-00001 (har device ka apna counter, collision nahi) =====
function itemNoGen() {
  const pre = "ITM-" + devId + "-";
  let mx = 0;
  S.products.concat(S.units).forEach(x => { if (x.itemNo && x.itemNo.startsWith(pre)) mx = Math.max(mx, parseInt(x.itemNo.slice(pre.length), 10) || 0); });
  return () => pre + String(++mx).padStart(5, "0");
}
// batch ki 500 limit ke liye chunks
async function batchOps(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    ops.slice(i, i + 400).forEach(o => {
      if (o.op === "delete") b.delete(o.ref);
      else if (o.op === "update") b.update(o.ref, o.data);
      else if (o.merge) b.set(o.ref, o.data, { merge: true });
      else b.set(o.ref, o.data);
    });
    await b.commit();
  }
}

// ===== render =====
function go(k) { tab = k; pending = false; render(); }
function busyTyping() { const a = document.activeElement; const m = $("#main"); return !!(a && m && a.tagName === "INPUT" && m.contains(a)); }
// IMEI jo do ya zyada bills mein bika hua mile (offline mein do devices ne bech diya ho)
function dupSold() {
  const seen = {};
  S.sales.forEach(s => (s.items || []).forEach(i => { if (i.imei) (seen[i.imei] = seen[i.imei] || []).push(s.invNo); }));
  return Object.entries(seen).filter(([, v]) => v.length > 1);
}
function render(force) {
  if (!uid) return;
  if (!force && busyTyping()) { pending = true; return; }
  pending = false;
  if (licWall()) { $("#title").textContent = "Licence"; $("#app").innerHTML = `<main id="main">${licWallHtml()}</main>`; return; }
  const vis = TABS.filter(t => can(t[2]) && tabOn(t[0]));
  if (!vis.some(t => t[0] === tab)) tab = vis.length ? vis[0][0] : "sale";
  const keep = {};
  if (lastTab === tab && $("#main")) $("#main").querySelectorAll("input[id],select[id],textarea[id]").forEach(el => { keep[el.id] = el.value; });
  $("#title").textContent = (S.shop.name || "Mobile Shop POS") + (ROLE !== "owner" ? " (" + ROLE + ")" : "");
  $("#app").innerHTML = `<nav>${vis.map(([k, l]) => `<button class="${tab === k ? "" : "ghost"}" onclick="go('${k}')">${l}</button>`).join("")}</nav><main id="main"></main>`;
  const views = {sale:vSale, bills:vBills, buy:vBuy, stock:vStock, cust:vCust, sup:vSup, emi:vEmi, rem:vRem, repair:vRepair, cash:vCash, exp:vExp, rep:vRep, pnl:vPnl, hr:vHr, branch:vBranch, log:vLog, fbr:vFbr, ai:vAi, pay:vPay, set:vSet};
  const dups = dupSold();
  const banner = dups.length ? `<div class="card" style="border-color:var(--bad);color:var(--bad)"><b>Dhyan do:</b><br>${dups.map(([im, inv]) => `IMEI ${esc(im)} do bills mein hai (${inv.map(esc).join(", ")}). Ek bill ko check karein.`).join("<br>")}</div>` : "";
  $("#main").innerHTML = licBannerHtml() + banner + (views[tab] ? views[tab]() : "");
  Object.keys(keep).forEach(id => { const el = document.getElementById(id); if (el) el.value = keep[id]; });
  lastTab = tab;
  if (tab === "sale") pushDisplay();
}
function showModal(html) { $("#mbody").innerHTML = html; $("#modal").style.display = "flex"; }
function closeModal() { stopScanner(); $("#modal").style.display = "none"; }
