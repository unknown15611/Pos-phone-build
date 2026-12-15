// ===== CATEGORIES: ek product ki kai categories ho sakti hain (products.cats = [..]).
// Sale screen par chips se jaldi dhoondna. Categories ki list: collection "categories" ({name}).
// Chuni hui category sirf accessories dikhati hai (phones ke IMEI is filter mein nahi).

const catSelName = () => lsGet("pos_cat", "") || "";
const catsOf = p => (p && Array.isArray(p.cats) ? p.cats : []);
const catMatch = p => !catSelName() || catsOf(p).includes(catSelName());
const catClean = s => String(s || "").replace(/['"<>]/g, "").trim().slice(0, 30);
const catSorted = () => (S.categories || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
function pcatPick(name) { lsSet("pos_cat", name || ""); render(true); }

// Sale screen ka panel: chips + (list mode mein) chuni hui category ke items
function catPanelHtml() {
  const cats = catSorted();
  if (!cats.length) return "";
  const sel = catSelName();
  const count = name => S.products.filter(p => p.kind !== "phone" && catsOf(p).includes(name)).length;
  let html = `<div class="card"><b>Categories</b><div class="chips" style="margin-top:6px">
    <button class="chip ${!sel ? "on" : ""}" onclick="pcatPick('')">Sab</button>
    ${cats.map(c => `<button class="chip ${sel === c.name ? "on" : ""}" onclick="pcatPick('${c.name}')">${esc(c.name)} <span class="mut">${count(c.name)}</span></button>`).join("")}</div>`;
  if (sel && viewMode() !== "grid") {
    const br = devBranch();
    const items = S.products.filter(p => p.kind !== "phone" && catMatch(p) && bqty(p, br) > 0).sort((a, b) => pname(a).localeCompare(pname(b)));
    html += items.length
      ? `<div class="gv-rows" style="margin-top:8px">${items.map(p => `<button class="gv-pick" onclick="gvTapAcc('${p.id}')"><span class="gv-nm">${esc(pname(p))}</span><span class="mut">stock ${bqty(p, br)}</span><b>${money(p.price)}</b></button>`).join("")}</div>`
      : `<p class="mut">Is category mein stock wala item nahi.</p>`;
  }
  return html + "</div>";
}

// Product ki categories tick karne ka popup (stock ke 🏷 button se)
function catOpenEdit(pid) {
  if (!can("price") && !can("stock")) return alert("Category badalne ki ijazat nahi.");
  const p = S.products.find(x => x.id === pid);
  if (!p) return;
  const mine = catsOf(p);
  const cats = catSorted();
  showModal(`<b>${esc(pname(p))}: categories</b>
    <p class="mut">Ek product ki kai categories ho sakti hain.</p>
    ${cats.length ? cats.map(c => `<label style="display:block"><input type="checkbox" class="catCk" value="${esc(c.name)}" ${mine.includes(c.name) ? "checked" : ""}> ${esc(c.name)}</label>`).join("") : "<p class='mut'>Abhi koi category nahi. Neeche naya banayein.</p>"}
    <div class="row" style="margin-top:8px"><input id="catNew" placeholder="Naya category (jaise Cover)" class="w"></div>
    <div class="row" style="margin-top:10px"><button onclick="catSaveProduct('${pid}')">Save</button><button class="ghost" onclick="closeModal()">Band</button></div>`);
}
async function catSaveProduct(pid) {
  const picked = [...document.querySelectorAll(".catCk:checked")].map(e => e.value);
  const nw = catClean((($("#catNew") || {}).value) || "");
  if (nw && !picked.includes(nw)) picked.push(nw);
  const b = db.batch();
  b.update(rf("products", pid), { cats: picked });
  if (nw && !(S.categories || []).some(c => c.name === nw)) b.set(root().collection("categories").doc(), { name: nw });
  try { await b.commit(); closeModal(); } catch (e) { alert(e.message); }
}

// Settings card: categories banana aur hatana
function catSetCardHtml() {
  if (!can("price") && !can("stock")) return "";
  const cats = catSorted();
  return `<div class="card"><b>Categories</b>
    <p class="mut">Sale screen par chips se product jaldi milta hai. Ek product ki kai categories ho sakti hain (stock ke 🏷 button se).</p>
    <div class="row"><input id="catAddName" placeholder="Naya category" class="w"><button onclick="catAdd()">Add</button></div>
    <div class="chips" style="margin-top:8px">${cats.map(c => `<span class="chip">${esc(c.name)} <button class="ghost" onclick="catDel('${c.id}','${c.name}')">x</button></span>`).join("") || "<span class='mut'>Abhi koi nahi</span>"}</div></div>`;
}
async function catAdd() {
  const name = catClean((($("#catAddName") || {}).value) || "");
  if (!name) return alert("Naam likhein.");
  if ((S.categories || []).some(c => c.name === name)) return alert("Ye category pehle se hai.");
  try { await root().collection("categories").add({ name }); } catch (e) { alert(e.message); }
}
async function catDel(id, name) {
  if (!confirm(`"${name}" category hata dein? Products se bhi ye nikal jayegi.`)) return;
  const b = db.batch();
  b.delete(rf("categories", id));
  (S.products || []).filter(p => catsOf(p).includes(name)).forEach(p => b.update(rf("products", p.id), { cats: catsOf(p).filter(x => x !== name) }));
  try { await b.commit(); } catch (e) { alert(e.message); }
}
