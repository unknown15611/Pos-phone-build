// ===== FBR CSV =====
function vFbr() {
  const m = VS.fm;
  const sal = S.sales.filter(s => (s.date || "").startsWith(m));
  const pur = S.purchases.filter(p => (p.date || "").startsWith(m));
  return `<div class="card"><div class="row"><input id="fm" type="month" value="${m}" onchange="VS.fm=this.value;render()"></div>
      <p class="mut">Sales ${sal.length} bills | Purchases ${pur.length} bills</p>
      <div class="row"><button onclick="exportFbr('${m}')">CSV download (sales + purchases)</button></div>
      <p class="mut" style="margin-top:10px">Ye record ke liye CSV hai. FBR portal par final filing aur tax rules ki tasdeeq apne tax consultant se karwayein.</p></div>
    <div class="card"><b>FBR token bill (digital invoicing)</b>
      <p class="mut">Status: ${S.shop.fbrOn ? "FBR option ON (token bill abhi add nahi hua)" : "FBR option OFF (default)"}. Token bill ka feature baad mein add hoga, tab tak ye disabled hai.</p>
      <button disabled title="Baad mein add hoga">Token bill bhejein (jald)</button></div>`;
}
function exportFbr(m) {
  const sal = S.sales.filter(s => (s.date || "").startsWith(m)).sort((a, b) => (a.invNo > b.invNo ? 1 : -1));
  const pur = S.purchases.filter(p => (p.date || "").startsWith(m));
  const sRows = [["Invoice No","Date","Buyer Name","Buyer NTN/CNIC","Description","Value (excl. tax)","Tax Rate %","Sales Tax","Total"]];
  sal.forEach(s => sRows.push([s.invNo, s.date, s.customerName || "Walk-in", s.customerCnic || "", s.items.map(i => `${i.name} x${i.qty}`).join("; "),
    r2(N(s.subtotal) - N(s.discount)), s.taxRate, s.tax, s.total]));
  const pRows = [["Date","Supplier Name","Supplier Ref","Value","Input Tax","Paid"]];
  pur.forEach(p => pRows.push([p.date, p.supplierName || "-", p.ref || "", p.total, p.tax, p.paid]));
  download(`fbr_sales_${m}.csv`, csvLine(sRows));
  setTimeout(() => download(`fbr_purchases_${m}.csv`, csvLine(pRows)), 600);
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

