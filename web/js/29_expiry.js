// ===== EXPIRY: dawai / khane ki cheezon ki expiry date. Sirf "expiry" feature on ho to dikhti hai. =====
// Har product ki ek expiry date (products.expiry, YYYY-MM-DD). Batch-wise expiry (har lot alag) abhi nahi hai.
const EXP_WARN_DAYS = 30;
// aaj se kitne din baad expire hoga (manfi = expire ho chuka). Dono taraf local midnight, to time ka farq nahi aata.
function expDays(d) {
  if (!d) return null;
  const t = new Date(String(d) + "T00:00:00").getTime(), now = new Date(today() + "T00:00:00").getTime();
  return Number.isFinite(t) ? Math.round((t - now) / 86400000) : null;
}
// product detail mein expiry ka form (jinke paas stock adjust ki ijazat hai)
function expFormHtml(p) {
  if (!p || !featOn("expiry") || !can("adj") || p.kind === "phone") return "";
  return `<div class="row" style="margin-top:10px"><label>Expiry date <input id="expD" type="date" value="${esc(p.expiry || "")}"></label>
    <button class="ghost" onclick="expSave('${p.id}')">Expiry save</button></div>`;
}
function expSave(pid) {
  const v = ((document.getElementById("expD") || {}).value || "").trim();
  if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return alert("Expiry date sahi format mein dalein.");
  rf("products", pid).update({ expiry: v }).then(() => logAct("expiry", "Expiry: " + (v || "khali"), pid)).catch(e => alert(e.message));
}
// stock tab ka alert: 30 din ke andar expire hone wali ya ho chuki cheezein (is branch ka stock)
function expAlertHtml() {
  if (!featOn("expiry")) return "";
  const br = devBranch();
  const rows = S.products.filter(p => p.expiry && p.kind !== "phone" && bqty(p, br) > 0)
    .map(p => ({ p, d: expDays(p.expiry) })).filter(x => x.d !== null && x.d <= EXP_WARN_DAYS)
    .sort((a, b) => a.d - b.d);
  if (!rows.length) return "";
  return `<div class="card" style="border-color:var(--bad)"><b>Expiry alert (${rows.length})</b>
    <table>${rows.map(({ p, d }) => `<tr><td>${esc(pname(p))}</td><td>${esc(p.expiry)}</td>
      <td class="${d < 0 ? "low" : ""}">${d < 0 ? "Expire ho chuki" : d === 0 ? "Aaj expire" : d + " din baqi"}</td>
      <td>stock ${bqty(p, br)}</td></tr>`).join("")}</table></div>`;
}
