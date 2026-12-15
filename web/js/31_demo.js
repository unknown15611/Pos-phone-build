// ===== DEMO DATA: naye shop (owner ke pehli dafa signup) mein kuch demo items. Har demo item demo:true hota hai.
// Owner Settings se "Demo data hatayein" se sirf demo items hatata hai. Asli data ko nahi chhota jata.
const DEMO_PRODUCTS = [
  ["Mobile cover (demo)", 450, 10], ["Tempered glass (demo)", 200, 20], ["Charger 20W (demo)", 1200, 5],
  ["Earphones (demo)", 800, 8], ["Power bank 10000 (demo)", 2500, 4],
];
const DEMO_CUSTOMERS = [["Demo Customer", "03000000000"]];
const DEMO_SUPPLIERS = [["Demo Supplier", "03000000001"]];

// shopUid: naye shop ka uid (signup ke waqt uid global nahi hota, is liye explicit)
function demoSeed(batch, shopUid) {
  const base = db.collection("shops").doc(shopUid);
  DEMO_PRODUCTS.forEach(([name, price, qty]) => {
    batch.set(base.collection("products").doc(), { name, variant: "", sku: "", kind: "accessory", price, avgCost: 0, qty, low: 2, demo: true });
  });
  DEMO_CUSTOMERS.forEach(([name, phone]) => {
    batch.set(base.collection("customers").doc(), { name, phone: digits(phone), cnic: "", balance: 0, demo: true });
  });
  DEMO_SUPPLIERS.forEach(([name, phone]) => {
    batch.set(base.collection("suppliers").doc(), { name, phone: digits(phone), ntn: "", cnic: "", balance: 0, demo: true });
  });
}

// Owner ke Settings card ke liye: kitne demo items hain, aur hatane ka button
function demoCardHtml() {
  if (ROLE !== "owner") return "";
  const n = ["products", "customers", "suppliers"].reduce((a, c) => a + (S[c] || []).filter(x => x.demo).length, 0);
  if (!n) return "";
  return `<div class="card"><b>Demo data</b>
    <p class="mut">Ye ${n} demo items (products, customers, suppliers) shop ke shuru mein banaye gaye the. Asli data par asar nahi hota.</p>
    <div class="row"><button class="bad" onclick="demoRemove()">Demo data hatayein</button></div></div>`;
}

async function demoRemove() {
  if (!confirm("Demo data hatayein? Sirf wo items jo demo hain, baqi data nahi chhua jayega.")) return;
  const b = db.batch();
  let n = 0;
  ["products", "customers", "suppliers"].forEach(c => (S[c] || []).filter(x => x.demo).forEach(x => { b.delete(rf(c, x.id)); n++; }));
  if (!n) return alert("Demo data nahi mila.");
  try { await b.commit(); alert(n + " demo items hata diye gaye."); } catch (e) { alert(e.message); }
}
