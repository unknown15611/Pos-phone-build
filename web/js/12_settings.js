// ===== SETTINGS: dukaan, payment details, points, warranty, paper, staff, branches, device, backup =====
function vSet() {
  if (!can("set")) return `<div class="card">Settings sirf owner ke liye hain.</div>`;
  const s = S.shop || {}, cfg = shopCfg(), pay = cfg.pay, k = devKeys();
  const sel = (v, cur) => (String(cur) === v ? "selected" : "");
  return catSetHtml() + viewSetHtml() + demoCardHtml() + evCardHtml() + shSetHtml() + catSetCardHtml() + licCardHtml() + licSyncCardHtml() + consentCardHtml() +`<div class="card"><b>Dukaan ki maloomat</b>
      <div class="row" style="margin-top:6px"><input id="sn" placeholder="Dukaan ka naam" value="${esc(s.name || "")}"><input id="sa" placeholder="Address" value="${esc(s.address || "")}"></div>
      <div class="row" style="margin-top:8px"><input id="sntn" placeholder="NTN" value="${esc(s.ntn || "")}"><input id="sstrn" placeholder="STRN" value="${esc(s.strn || "")}">
      <input id="stax" type="number" placeholder="Sales tax %" value="${esc(s.taxRate ?? 18)}"></div>
      <div class="row" style="margin-top:8px"><select id="spaper"><option value="80" ${sel("80", cfg.paper)}>Receipt 80mm</option><option value="58" ${sel("58", cfg.paper)}>Receipt 58mm</option><option value="a5" ${sel("a5", cfg.paper)}>A5 invoice</option><option value="a4" ${sel("a4", cfg.paper)}>A4 invoice</option></select>
      <input id="swar" type="number" min="0" placeholder="Warranty (mahine)" value="${esc(cfg.warrantyMonths)}"></div>
      <div class="row" style="margin-top:8px"><input id="pEarn" type="number" min="0" placeholder="Har Rs kitne par 1 point" value="${esc(cfg.pts.earnRs)}">
      <input id="pVal" type="number" min="0" placeholder="1 point ki qeemat (Rs)" value="${esc(cfg.pts.valueRs)}"></div>
      <div class="row" style="margin-top:8px"><label><input type="checkbox" id="sfbr" ${s.fbrOn ? "checked" : ""}> FBR option ON karein (token bill abhi OFF hai)</label></div>
      <div class="row" style="margin-top:10px"><button onclick="saveSettings()">Save</button><button class="ghost" onclick="logOut()">Log out</button></div></div>
    <div class="card"><b>Payment details (bill aur reminder mein jati hain)</b>
      <div class="row" style="margin-top:6px"><input id="pJazz" placeholder="JazzCash number" value="${esc(pay.jazz || "")}"><input id="pEasy" placeholder="Easypaisa number" value="${esc(pay.easy || "")}"><input id="pRaast" placeholder="Raast ID" value="${esc(pay.raast || "")}"></div>
      <div class="row" style="margin-top:8px"><input id="pBank" placeholder="Bank account / IBAN" value="${esc(pay.bank || "")}"><input id="pBankT" placeholder="Account title" value="${esc(pay.bankTitle || "")}"></div>
      <div class="row" style="margin-top:8px"><button class="ghost" onclick="pickImage(360,d=>root().set({payQr:d},{merge:true}))">Payment QR image upload</button>
      ${s.payQr ? `<img class="thumb" src="${s.payQr}" style="width:70px;height:70px"><button class="ghost" onclick="root().set({payQr:''},{merge:true})">QR hatayein</button>` : ""}</div>
      <div class="row" style="margin-top:10px"><button onclick="saveSettings()">Payment details save</button></div></div>
    ${staffHtml()}
    ${branchesHtml()}
    <div class="card"><b>Is device ki settings</b><p class="mut">Ye keys sirf is device par save hoti hain, cloud par nahi.</p>
      <div class="row"><input id="kGem" type="password" placeholder="Gemini API key" value="${esc(k.gemini || "")}"><input id="kGemM" placeholder="Gemini model" value="${esc(k.geminiModel || GEMINI_DEFAULT)}"></div>
      <div class="row" style="margin-top:8px"><input id="kDrv" class="w" placeholder="Google OAuth Client ID (Drive backup ke liye)" value="${esc(k.driveClientId || "")}"></div>
      <div class="row" style="margin-top:8px"><label><input type="checkbox" id="kDrawer" ${k.drawerOn ? "checked" : ""}> Cash bill par drawer khole (USB drawer, Chrome/Edge)</label>
        <button class="ghost" onclick="drawerPair()">Drawer pair karein</button><button class="ghost" onclick="drawerTest()">Drawer test</button></div>
      <div class="row" style="margin-top:10px"><button onclick="saveDevSettings()">Device settings save</button></div></div>
    <div class="card"><b>Backup</b>
      <div class="row"><button onclick="localBackup()">Local backup (file download)</button>
      <label style="padding:8px;border:1px solid var(--line);border-radius:8px;cursor:pointer">Local file se restore<input type="file" accept="application/json" style="display:none" onchange="restoreFile(this.files[0])"></label></div>
      <div class="row" style="margin-top:8px"><button onclick="driveBackup()">Google Drive par backup</button></div>
      <p class="mut">Last backup: ${esc(lastBackupText())}</p></div>
    <div class="card"><b>Shops is device par</b>
      ${profiles().map(p => `<div class="row" style="margin-top:6px"><span style="flex:1">${esc(p.name)}${currentProfile && p.id === currentProfile.id ? " (abhi chal raha)" : ""}</span>
        ${currentProfile && p.id === currentProfile.id ? "" : `<button class="ghost" onclick="switchProfile('${p.id}')">Switch</button>`}
        <button class="ghost" onclick="removeProfile('${p.id}')">Remove</button></div>`).join("") || `<p class="mut">Koi profile saved nahi. Default config use ho raha hai.</p>`}
      <div class="row" style="margin-top:10px"><button onclick="showCode()">Doosra device jodein (QR / code)</button><button class="ghost" onclick="newShop()">Naya shop add karein</button></div></div>`;
}
function saveSettings() {
  if (ROLE !== "owner") return;
  root().set({ name: $("#sn").value.trim(), address: $("#sa").value.trim(), ntn: $("#sntn").value.trim(), strn: $("#sstrn").value.trim(),
    taxRate: N($("#stax").value), fbrOn: !!$("#sfbr").checked, paper: $("#spaper").value,
    warrantyMonths: Math.max(0, parseInt($("#swar").value, 10) || 0),
    pts: { earnRs: Math.max(0, N($("#pEarn").value)), valueRs: Math.max(0, N($("#pVal").value)) },
    pay: { jazz: $("#pJazz").value.trim(), easy: $("#pEasy").value.trim(), raast: $("#pRaast").value.trim(), bank: $("#pBank").value.trim(), bankTitle: $("#pBankT").value.trim() }
  }, { merge: true }).then(() => { logAct("set", "Settings save"); alert("Save ho gaya."); }).catch(e => alert(e.message));
}

// ----- staff: owner add/remove karta hai. staff apne account se login karta hai (06 ki access logic) -----
function staffHtml() {
  if (ROLE !== "owner") return "";
  return `<div class="card"><b>Staff (login)</b>
    <p class="mut">Staff pehle apni email se "Naya account" banaye (usi app mein), phir yahan uski email add karein. Hatane par access foran band.</p>
    <div class="row"><input id="stE" type="email" placeholder="Staff email"><input id="stN" placeholder="Naam"><select id="stR"><option value="cashier">Cashier</option><option value="manager">Manager</option></select><button onclick="staffAdd()">Add</button></div>
    <table style="margin-top:8px">${S.staff.map(x => `<tr><td>${esc(x.name || x.id)}<div class="mut">${esc(x.id)}</div></td>
      <td><select onchange="staffRole('${esc(x.id)}',this.value)"><option value="cashier" ${x.role !== "manager" ? "selected" : ""}>Cashier</option><option value="manager" ${x.role === "manager" ? "selected" : ""}>Manager</option></select></td>
      <td><div class="row"><button class="ghost" onclick="staffToggle('${esc(x.id)}')">${x.active === false ? "Active karein" : "Band karein"}</button><button class="ghost" onclick="staffDel('${esc(x.id)}')">Hatayein</button></div></td></tr>`).join("") || `<tr><td class="mut">Abhi koi staff nahi</td></tr>`}</table></div>`;
}
function staffAdd() {
  const email = ($("#stE").value || "").trim().toLowerCase(), name = ($("#stN").value || "").trim();
  const role = $("#stR").value === "manager" ? "manager" : "cashier";
  if (!/^\S+@\S+\.\S+$/.test(email)) return alert("Sahi email likhein.");
  if (S.staff.some(x => x.id === email)) return alert("Ye email pehle se staff mein hai.");
  const b = db.batch();
  b.set(rf("staff", email), { email, name: name || email, role, active: true, createdAt: nowS() });
  b.set(db.collection("staffIndex").doc(email), { shopUid: uid, role });
  b.commit().then(() => logAct("staff", `Staff add: ${email} (${role})`, email)).catch(e => alert(e.message));
  $("#stE").value = ""; $("#stN").value = "";
}
function staffRole(email, role) {
  rf("staff", email).update({ role: role === "manager" ? "manager" : "cashier" }).then(() => logAct("staff", `${email} role ${role}`, email)).catch(e => alert(e.message));
}
function staffToggle(email) {
  const st = S.staff.find(x => x.id === email); if (!st) return;
  rf("staff", email).update({ active: st.active === false }).then(() => logAct("staff", `${email} ${st.active === false ? "active" : "band"}`, email)).catch(e => alert(e.message));
}
function staffDel(email) {
  if (!confirm(`${email} ka access hata dein? Ye foran band ho jayega.`)) return;
  const b = db.batch();
  b.delete(rf("staff", email));
  b.delete(db.collection("staffIndex").doc(email));
  b.commit().then(() => logAct("staff", `Staff hataya: ${email}`, email)).catch(e => alert(e.message));
}

// ----- branches: owner naya branch banata hai; har device apni branch Branches tab se chunti hai -----
function branchesHtml() {
  if (ROLE !== "owner") return "";
  return `<div class="card"><b>Branches (dukaanein / godown)</b>
    <div class="row"><input id="brN" placeholder="Branch naam (jaise Saddar)"><button onclick="branchAdd()">Add</button></div>
    <p class="mut">Abhi: ${branchList().map(x => esc(x.name)).join(", ")}. Branch hatane se pehle uska stock transfer karein.</p></div>`;
}
function branchAdd() {
  const name = ($("#brN").value || "").trim();
  if (!name) return alert("Naam likhein.");
  const id = "b" + Date.now().toString(36);
  root().set({ branches: [...branchList(), { id, name }] }, { merge: true }).then(() => logAct("branch", `Branch add: ${name}`, id)).catch(e => alert(e.message));
  $("#brN").value = "";
}
