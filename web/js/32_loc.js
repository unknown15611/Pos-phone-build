// ===== SHELF LOCATION: har product par optional "loc" (jaise "Rack B-2"). Cart mein dikhta hai taake operator bhool na jaye.
// Operator (cashier) bhi cart se location add ya badal sakta hai; stock screen par bhi button hai.

function locOf(pid) {
  const p = (S.products || []).find(x => x.id === pid);
  return p && p.loc ? String(p.loc) : "";
}
function locTag(pid) {
  const l = locOf(pid);
  return l ? `<div class="loc">📍 ${esc(l)}</div>` : "";
}
// Location badalne ka prompt. Sale, stock ya price right wale sab kar sakte hain.
function setLoc(pid) {
  if (!can("sale") && !can("stock")) return alert("Location badalne ki ijazat nahi.");
  const p = (S.products || []).find(x => x.id === pid);
  if (!p) return;
  const v = prompt(`${pname(p)} ki shelf / location (khali chhorein to hata dein):`, p.loc || "");
  if (v === null) return;
  rf("products", pid).update({ loc: v.trim().slice(0, 60) }).catch(e => alert(e.message));
}
