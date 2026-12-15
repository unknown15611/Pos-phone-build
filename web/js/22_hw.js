// ===== HARDWARE: customer display (doosri window), cash drawer (WebUSB ESC/POS), display mode =====
// Cash drawer ka code is environment mein test nahi ho saka: "Drawer test" button se khud check karein.
let dispChan = null, drawerDev = null;
const DRAWER_CMD = new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);   // ESC p 0 25 250 (drawer pulse)
function dispChannel() {
  if (dispChan) return dispChan;
  try { if ("BroadcastChannel" in window) dispChan = new BroadcastChannel("pos-display"); } catch (e) { dispChan = null; }
  return dispChan;
}
// sale screen ka hisaab customer display ko bhejna (sirf BroadcastChannel; internet nahi chahiye)
function pushDisplay() {
  const ch = dispChannel(); if (!ch) return;
  try {
    const c = calcSale();
    ch.postMessage({ shop: S.shop.name || "", items: cart.map(l => ({ name: l.name, qty: l.qty, amount: r2(l.qty * l.price) })),
      total: c.t.total, tax: c.t.tax, paid: c.paid, balance: c.balance, change: c.change });
  } catch (e) {}
}
function openDisplay() {
  const u = new URL(location.href);
  u.search = "?display=1";
  window.open(u.href, "pos_display", "width=800,height=600");
}
// display window: login nahi, sirf sale ka live hisaab dikhata hai
function displayBoot() {
  document.body.classList.add("disp");
  $("#title").textContent = "Customer display";
  const app = $("#app");
  const draw = d => {
    if (!d || !d.items || !d.items.length) { app.innerHTML = `<div class="dsp"><div class="big">Khush aamdeed</div></div>`; return; }
    const rows = d.items.map(i => `<div style="display:flex;justify-content:space-between;gap:12px"><span>${esc(i.name)} x${i.qty}</span><span>${money(i.amount)}</span></div>`).join("");
    app.innerHTML = `<div class="dsp"><div>${esc(d.shop)}</div>${rows}<hr>
      <div style="display:flex;justify-content:space-between;align-items:baseline"><span>TOTAL</span><span class="big">${money(d.total)}</span></div>
      ${d.balance > 0 ? `<div>Baqi (udhaar): ${money(d.balance)}</div>` : ""}${d.change > 0 ? `<div>Wapas: ${money(d.change)}</div>` : ""}</div>`;
  };
  draw(null);
  const ch = dispChannel();
  if (ch) ch.onmessage = e => draw(e.data);
}

// ----- cash drawer: WebUSB (Chrome/Edge). Pehle "Drawer pair karein" (click par), phir bill par khud khulta hai -----
async function drawerPair() {
  if (!navigator.usb) return alert("Ye browser USB drawer support nahi karta. Chrome ya Edge istemal karein.");
  try {
    drawerDev = await navigator.usb.requestDevice({ filters: [] });
    alert("Pair ho gaya: " + (drawerDev.productName || "USB device") + ". Ab 'Drawer test' dabakar check karein.");
  } catch (e) { alert("Pair nahi hua: " + e.message); }
}
async function drawerOpen() {
  if (!navigator.usb) throw new Error("USB support nahi");
  const dev = drawerDev || (await navigator.usb.getDevices())[0];
  if (!dev) throw new Error("Drawer pair nahi hai (Settings mein Drawer pair karein)");
  if (!dev.opened) await dev.open();
  if (!dev.configuration) await dev.selectConfiguration(1);
  let ep = null, ifn = null;
  for (const itf of dev.configuration.interfaces) {
    for (const alt of itf.alternates) {
      const out = alt.endpoints.find(e => e.direction === "out");
      if (out && ep === null) { ep = out; ifn = itf.interfaceNumber; }
    }
  }
  if (ep === null) throw new Error("OUT endpoint nahi mila");
  await dev.claimInterface(ifn);
  try { await dev.transferOut(ep.endpointNumber, DRAWER_CMD); }
  finally { await dev.releaseInterface(ifn); }
}
function drawerAuto() {
  if (!devKeys().drawerOn) return;
  drawerOpen().catch(e => console.warn("Cash drawer: " + e.message));
}
async function drawerTest() {
  try { await drawerOpen(); alert("Drawer ka signal chala gaya. Agar nahi khula to drawer ka cable aur printer check karein."); }
  catch (e) { alert("Drawer error: " + e.message); }
}
