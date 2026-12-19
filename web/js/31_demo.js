// ===== DEMO DATA: naye shop (owner ke pehli dafa signup) mein demo items. Har demo item demo:true hota hai.
// Owner Settings se: "Naye demo items jodein" sirf wo demo items jodta hai jo abhi nahi hain (purane shops ke liye);
// "Demo data hatayein" sirf demo items hatata hai (products, phone IMEI, customers, suppliers). Asli data ko nahi chhota jata.
// Demo phones ke IMEI "00" se shuru hote hain aur Luhn-valid hain, is liye asli device ke IMEI se match nahi karte.
const DEMO_COLLS = ["products", "customers", "suppliers", "units"];
// [naam, sale price, cost, stock]. Car charger ka stock 1 hai (low = 2), is liye dashboard par Low stock alert dikhta hai.
const DEMO_ACCESSORIES = [
  ["Mobile cover (demo)", 450, 180, 10], ["Tempered glass (demo)", 200, 60, 20], ["Charger 20W (demo)", 1200, 700, 5],
  ["Earphones (demo)", 800, 420, 8], ["Power bank 10000 (demo)", 2500, 1650, 4], ["Data cable Type-C (demo)", 350, 120, 12],
  ["Car charger (demo)", 900, 480, 1],
];
// [naam, variant, sale price, cost, IMEI list]. Har IMEI ek alag unit (stock) hai.
const DEMO_PHONES = [
  ["Samsung Galaxy A15 (demo)", "6/128", 48000, 42000, ["001100000000015", "001100000000023", "001100000000031"]],
  ["Infinix Hot 40 (demo)", "8/256", 27500, 23000, ["001200000000013", "001200000000021"]],
  ["Redmi 13C (demo)", "4/128", 31000, 26500, ["001300000000011", "001300000000029"]],
];
const DEMO_CUSTOMERS = [["Demo Customer", "03000000000"], ["Ali Raza (demo)", "03001111111"]];
const DEMO_SUPPLIERS = [["Demo Supplier", "03000000001"], ["Sahil Wholesale (demo)", "03003333333"]];

// Demo items batch mein likhta hai. have = null (naya shop: kuch check nahi) ya function(collection, key, variant)
// jo maujood demo item ki id (units ke liye true/false) de. Wapas: kitne items jode.
function demoBuild(batch, base, have) {
  const has = have || (() => null);
  let added = 0;
  DEMO_ACCESSORIES.forEach(([name, price, cost, qty]) => {
    if (has("products", name, "")) return;
    batch.set(base.collection("products").doc(), { name, variant: "", sku: "", kind: "accessory", price, avgCost: cost, qty, low: 2, demo: true });
    added++;
  });
  DEMO_PHONES.forEach(([name, variant, price, cost, imeis]) => {
    let pid = has("products", name, variant);
    if (!pid) {
      const ref = base.collection("products").doc();
      pid = ref.id;
      batch.set(ref, { name, variant, sku: "", kind: "phone", price, avgCost: 0, qty: 0, low: 2, demo: true });
      added++;
    }
    const uname = variant ? name + " - " + variant : name;
    imeis.forEach(im => {
      if (has("units", im)) return;
      batch.set(base.collection("units").doc(im), { productId: pid, name: uname, cost, status: "in_stock", purchaseId: "", saleId: "", source: "purchase",
        itemNo: "", branch: MAIN, noImei: false, warrantyEnd: "", soldAt: "", hist: [], demo: true });
      added++;
    });
  });
  DEMO_CUSTOMERS.forEach(([name, phone]) => {
    if (has("customers", name, "")) return;
    batch.set(base.collection("customers").doc(), { name, phone: digits(phone), cnic: "", balance: 0, demo: true });
    added++;
  });
  DEMO_SUPPLIERS.forEach(([name, phone]) => {
    if (has("suppliers", name, "")) return;
    batch.set(base.collection("suppliers").doc(), { name, phone: digits(phone), ntn: "", cnic: "", balance: 0, demo: true });
    added++;
  });
  return added;
}

// shopUid: naye shop ka uid (signup ke waqt uid global nahi hota, is liye explicit)
function demoSeed(batch, shopUid) {
  demoBuild(batch, db.collection("shops").doc(shopUid), null);
}

// Top-up ke liye: is shop ke data (S) mein demo item dhoondhta hai
function demoHas(c, key, variant) {
  if (c === "units") return (S.units || []).some(u => u.id === key);
  const x = (S[c] || []).find(x => x.demo && x.name === key && (c !== "products" || (x.variant || "") === (variant || "")));
  return x ? x.id : null;
}

// Owner ke Settings card ke liye: kitne demo items hain, naye jodne aur hatane ke buttons
function demoCardHtml() {
  if (ROLE !== "owner") return "";
  const n = DEMO_COLLS.reduce((a, c) => a + (S[c] || []).filter(x => x.demo).length, 0);
  if (!n) return "";
  return `<div class="card"><b>Demo data</b>
    <p class="mut">Ye ${n} demo items shop ke shuru mein banaye gaye the (products, phone IMEI, customers, suppliers). Asli data par asar nahi hota.</p>
    <div class="row"><button class="ghost" onclick="demoTopUp()">Naye demo items jodein</button>
    <button class="bad" onclick="demoRemove()">Demo data hatayein</button></div></div>`;
}

// Purane shops ke liye: jo demo items abhi nahi hain sirf wo jodta hai (dobara seed nahi karta, duplicate nahi banta)
async function demoTopUp() {
  if (ROLE !== "owner") return;
  const b = db.batch();
  const n = demoBuild(b, root(), demoHas);
  if (!n) return alert("Demo data pehle se poora hai.");
  try { await b.commit(); alert(n + " naye demo items jod diye gaye."); } catch (e) { alert(e.message); }
}

async function demoRemove() {
  if (ROLE !== "owner") return;
  if (!confirm("Demo data hatayein? Sirf wo items jo demo hain, baqi data nahi chhua jayega.")) return;
  const b = db.batch();
  let n = 0;
  DEMO_COLLS.forEach(c => (S[c] || []).filter(x => x.demo).forEach(x => { b.delete(rf(c, x.id)); n++; }));
  if (!n) return alert("Demo data nahi mila.");
  try { await b.commit(); alert(n + " demo items hata diye gaye."); } catch (e) { alert(e.message); }
}
