// ===== 26. PRODUCT THUMBNAILS =====
// Order: p.photo / p.thumb (saved) -> Wikimedia Commons (sirf user ke kehne par) -> generated tile (offline bhi chalta hai).
// Exported: thThumb(p), thPanelHtml(p), thSearch(pid), thPick(pid, idx), thUpload(pid).
// Sirf metadata likhte hain (photo, thumb, thumbCredit, thumbSrc). Qty ya stock ka koi field nahi chhedte.
const TH_MAX_LEN = 60 * 1024;                        // stored data URL ki hadd (60 KB)
const TH_BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"; // 1x1 transparent, aakhri fallback
const TH_BLUE = ["#1e3a8a", "#1d4ed8", "#2563eb", "#1e40af", "#1e4fa8"];
const TH_GREEN = ["#14532d", "#166534", "#15803d", "#047857", "#0f5132"];
const TH_GREY = ["#374151", "#4b5563", "#52525b", "#57534e", "#475569"];
const TH_GEN = new Map();                            // "kind|name" -> generated tile (data URL), cache
let TH_LAST = null, TH_BUSY = false;                 // TH_LAST = { pid, list }: aakhri search; TH_BUSY: double click par do download na hon

const thSid = s => String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "");   // onclick attribute ke liye id saaf
const thLabel = p => [p.name, p.variant].filter(Boolean).join(" - ");
const thOkSrc = u => typeof u === "string" && /^https:\/\/commons\.wikimedia\.org\//.test(u);
const thProd = pid => { const s = thSid(pid); return (S.products || []).find(x => thSid(x.id) === s) || null; };
const thHead = p => `<b>${esc(thLabel(p))}</b>`;
const thNote = t => `<p class="mut" style="margin:8px 0">${esc(t)}</p>`;
const thClip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function thHash(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; }
// HTML tags hatao aur entities (&amp; etc.) decode karo; output phir esc() se hi HTML mein jata hai
function thText(h) {
  const raw = String(h || "").replace(/<[^>]*>/g, " ");
  try { return ((new DOMParser().parseFromString(raw, "text/html").documentElement.textContent) || "").replace(/\s+/g, " ").trim(); }
  catch (e) { return raw.replace(/\s+/g, " ").trim(); }
}
// pehle do lafzon ka pehla harf (ek lafz ho to pehle do harf), bara harf.
// "(demo)" jaise bracket wala hissa aur number se shuru hone wale lafz initials mein nahi jatay (pehle "E(" ban raha tha).
function thInitials(name) {
  const tokens = String(name || "").trim().replace(/\([^)]*\)/g, " ").split(/\s+/).filter(Boolean);
  let w = tokens.filter(t => /^[A-Za-z\u00C0-\u024F\u0600-\u06FF]/.test(t));
  if (!w.length) w = tokens.filter(t => /[A-Za-z0-9\u00C0-\u024F\u0600-\u06FF]/.test(t));
  if (!w.length) return "?";
  const s = w.length > 1 ? Array.from(w[0])[0] + Array.from(w[1])[0] : Array.from(w[0]).slice(0, 2).join("");
  return s.toUpperCase();
}
// kind: phone -> blue, accessory -> green, baqi -> grey; shade naam ke hash se
function thShade(kind, name) {
  const a = kind === "phone" ? TH_BLUE : kind === "accessory" ? TH_GREEN : TH_GREY;
  return a[thHash(name) % a.length];
}
function thRR(g, x, y, w, h, r) {                    // rounded rectangle path
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
// 160x160 generated tile: rang + initials; phone ho to phone ka silhouette bhi
function thDrawTile(kind, name) {
  const cv = document.createElement("canvas");
  cv.width = 160; cv.height = 160;
  const g = cv.getContext("2d");
  if (!g) throw new Error("no 2d context");
  const phone = kind === "phone";
  g.fillStyle = thShade(kind, name);
  g.fillRect(0, 0, 160, 160);
  if (phone) {
    thRR(g, 96, 26, 46, 108, 9);                     // body
    g.fillStyle = "rgba(255,255,255,0.22)"; g.fill();
    g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,0.9)"; g.stroke();
    thRR(g, 102, 38, 34, 84, 4);                     // screen
    g.fillStyle = "rgba(255,255,255,0.35)"; g.fill();
    thRR(g, 112, 30, 14, 3, 1.5);                    // speaker
    g.fillStyle = "rgba(255,255,255,0.9)"; g.fill();
    g.beginPath(); g.arc(119, 127, 3.5, 0, Math.PI * 2); g.fill();   // home button
  }
  g.fillStyle = "#fff";
  g.font = "bold 50px Arial, Helvetica, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(thInitials(name), phone ? 50 : 80, 82);
  return cv.toDataURL("image/png");
}
function thTileUrl(p) {
  const kind = String(p.kind || ""), name = String(p.name || "");
  const key = kind + "|" + name;
  let url = TH_GEN.get(key);
  if (!url) {
    url = thDrawTile(kind, name);
    if (TH_GEN.size >= 300) TH_GEN.clear();
    TH_GEN.set(key, url);
  }
  return url;
}
// canvas kaam na kare to (bahut kam hota hai) SVG tile
function thSvgTile(p) {
  const kind = String((p && p.kind) || ""), name = String((p && p.name) || "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="${thShade(kind, name)}"/><text x="80" y="82" fill="#fff" font-family="Arial,sans-serif" font-size="50" font-weight="bold" text-anchor="middle" dominant-baseline="central">${esc(thInitials(name))}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

// Exported: product ki tasveer ka URL. Kabhi "" nahi, kabhi throw nahi.
function thThumb(p) {
  try {
    if (p && p.photo) return String(p.photo);
    if (p && p.thumb) return String(p.thumb);
    return thTileUrl(p || {});
  } catch (e) {
    try { return thSvgTile(p || {}); } catch (e2) { return TH_BLANK; }
  }
}

// Exported: product detail ke upar ka panel (thumbnail, credit, do buttons)
function thPanelHtml(p) {
  try {
    p = p || {};
    const sid = thSid(p.id);
    const credit = p.thumbCredit ? `<div class="mut">${esc(p.thumbCredit)}</div>` : "";
    const link = thOkSrc(p.thumbSrc) ? `<div><a class="mut" href="${esc(p.thumbSrc)}" target="_blank" rel="noopener noreferrer">Commons par asal file dekhein</a></div>` : "";
    const btns = sid && can("stock") && featOn("thumbs") ? `<div class="row" style="margin-top:10px"><button class="ghost" onclick="thSearch('${sid}')">Internet se thumbnail dhoondein</button><button class="ghost" onclick="thUpload('${sid}')">Photo upload</button></div>` : "";
    return `<div class="row" style="align-items:flex-start;margin:4px 0 12px">
      <img src="${esc(thThumb(p))}" alt="${esc(thLabel(p))}" style="width:160px;height:160px;max-width:100%;object-fit:cover;border-radius:10px;border:1px solid var(--line);flex:0 0 auto">
      <div style="flex:1 1 180px;min-width:0">${credit}${link}${btns}</div></div>`;
  } catch (e) { return ""; }
}

function thAllowed() { if (can("stock")) return true; alert("Thumbnail badalne ki ijazat nahi."); return false; }
// product detail ka panel dobara dikhao (naya thumbnail/credit ke saath)
function thShow(pid, msg, extra) {
  const base = thProd(pid); if (!base) return closeModal();
  const p = Object.assign({}, base, extra || {});
  showModal(thHead(p) + thPanelHtml(p) + thNote(msg));
}

// Upload: pehle se bani pickImage flow (240px, JPEG) se p.photo save hota hai
function thUpload(pid) {
  if (!thAllowed()) return;
  const p = thProd(pid); if (!p) return;
  const id = p.id;
  pickImage(240, d => {
    if (!d) return;
    if (d.length > TH_MAX_LEN) return alert("Photo bahut bari hai. Chhoti image chunein.");
    rf("products", id).update({ photo: d }).catch(e => alert("Save nahi hua: " + e.message));
    thShow(id, "Photo save ho gayi.", { photo: d });
  });
}

// Wikimedia Commons: 8 second ka timeout; CORS ke liye origin=*
async function thFind(p) {
  const q = [p.name, p.variant].filter(Boolean).join(" ");
  const url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent(q) +
    "&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=160&format=json&origin=*";
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    return pages.sort((a, b) => (a.index || 0) - (b.index || 0)).map(thCand).filter(Boolean).slice(0, 6);
  } finally { clearTimeout(timer); }
}
function thCand(pg) {
  const ii = pg && pg.imageinfo && pg.imageinfo[0];
  if (!ii || !/^https:\/\//.test(String(ii.thumburl || ""))) return null;
  const em = ii.extmetadata || {};
  const meta = k => thText(em[k] && em[k].value);
  const title = thClip(String(pg.title || "").replace(/^File:/i, "").replace(/\.[A-Za-z0-9]{2,5}$/, "").replace(/_/g, " "), 70);
  const lic = thClip(meta("LicenseShortName"), 40), artist = thClip(meta("Artist"), 60);
  const src = thOkSrc(ii.descriptionurl) ? ii.descriptionurl : "https://commons.wikimedia.org/wiki/" + encodeURIComponent(String(pg.title || "").replace(/ /g, "_"));
  return { thumb: ii.thumburl, title, src, credit: ["Wikimedia Commons", lic, artist].filter(Boolean).join(" · ") };
}
function thCandHtml(c, i, sid) {
  return `<div class="row" style="align-items:center;padding:8px 0;border-top:1px solid var(--line)">
    <img src="${esc(c.thumb)}" alt="" style="width:80px;height:80px;object-fit:cover;border-radius:6px;border:1px solid var(--line);flex:0 0 auto">
    <div style="flex:1 1 150px;min-width:0"><div>${esc(c.title)}</div><div class="mut">${esc(c.credit)}</div></div>
    <button onclick="thPick('${sid}', ${i})">Ye lagayein</button></div>`;
}
function thList(pid) {
  const p = thProd(pid); if (!p) return closeModal();
  const sid = thSid(p.id);
  if (!TH_LAST || TH_LAST.pid !== sid) return showModal(thHead(p) + thNote("Ye list purani ho gayi. 'Internet se thumbnail dhoondein' dobara dabayein."));
  showModal(thHead(p) + thNote("Ye Wikimedia Commons ki images hain. Har image ka licence aur credit neeche hai. Sirf wo image save hogi jo aap 'Ye lagayein' se chunein.") +
    TH_LAST.list.map((c, i) => thCandHtml(c, i, sid)).join(""));
}

// Exported: sirf user ke button dabane par search; kuch save nahi hota
async function thSearch(pid) {
  if (!thAllowed()) return;
  const p = thProd(pid); if (!p) return;
  const sid = thSid(p.id);
  if (navigator.onLine === false) return showModal(thHead(p) + thNote("Internet nahi hai. Wikimedia se thumbnail internet par hi milta hai. Abhi generated tile dikh raha hai; photo upload bhi kar sakte hain."));
  showModal(thHead(p) + thNote("Wikimedia Commons par dhoond rahe hain..."));
  let list;
  try { list = await thFind(p); }
  catch (e) {
    const nm = e && e.name;
    const msg = nm === "AbortError" ? "Wikimedia ne 8 second mein jawab nahi diya. Internet slow hai, thori dair baad dobara koshish karein."
      : nm === "TypeError" ? "Wikimedia tak pohanch nahi hui. Internet check karein, phir dobara koshish karein."
      : "Wikimedia ne theek jawab nahi diya (" + (e && e.message) + "). Thori dair baad dobara koshish karein.";
    return showModal(thHead(p) + thNote(msg) + `<div class="row"><button class="ghost" onclick="thSearch('${sid}')">Dobara koshish karein</button></div>`);
  }
  if (!list.length) return showModal(thHead(p) + thNote("Is naam se Wikimedia par koi image nahi mili.") + `<div class="row"><button class="ghost" onclick="thUpload('${sid}')">Photo upload</button></div>`);
  TH_LAST = { pid: sid, list };
  thList(p.id);
}

// candidate ki image download karke 160x160 cover-fit canvas, phir JPEG (60 KB se chhota)
async function thDownload(url) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10000);
  let blob;
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    blob = await r.blob();
  } finally { clearTimeout(timer); }
  const obj = URL.createObjectURL(blob);               // same-origin blob: canvas kabhi tainted nahi hota
  try {
    const im = await new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => res(i); i.onerror = () => rej(new Error("image load"));
      i.src = obj;
    });
    const W = im.naturalWidth, H = im.naturalHeight;
    if (!W || !H) throw new Error("image size");
    const cv = document.createElement("canvas");
    cv.width = 160; cv.height = 160;
    const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, 160, 160);
    const s = Math.max(160 / W, 160 / H);               // cover: bahar ka hissa kat jaye
    g.drawImage(im, (160 - W * s) / 2, (160 - H * s) / 2, W * s, H * s);
    for (const q of [0.8, 0.6, 0.45]) { const d = cv.toDataURL("image/jpeg", q); if (d.length <= TH_MAX_LEN) return d; }
    return null;
  } finally { URL.revokeObjectURL(obj); }
}

// Exported: user ne candidate chuna; ab download, draw aur save
async function thPick(pid, idx) {
  if (TH_BUSY || !thAllowed()) return;
  const p = thProd(pid); if (!p) return;
  const sid = thSid(p.id);
  const c = TH_LAST && TH_LAST.pid === sid ? TH_LAST.list[idx] : null;
  if (!c) return thList(p.id);
  TH_BUSY = true;
  showModal(thHead(p) + thNote("Thumbnail download ho raha hai..."));
  try {
    const data = await thDownload(c.thumb);
    if (!data) return showModal(thHead(p) + thNote("Thumbnail ka size zyada ho gaya. Koi aur image chunein.") + `<div class="row"><button class="ghost" onclick="thList('${sid}')">Wapas list par</button></div>`);
    const fields = { thumb: data, thumbCredit: c.credit, thumbSrc: c.src };
    rf("products", p.id).update(fields).catch(e => alert("Save nahi hua: " + e.message));
    thShow(p.id, p.photo ? "Thumbnail save ho gaya. Is product ki upload ki hui photo pehle se lagi hai, isliye wo upar dikhegi." : "Thumbnail lag gaya.", fields);
  } catch (e) {
    showModal(thHead(p) + thNote("Thumbnail download nahi hua. Internet check karein ya koi aur image chunein.") + `<div class="row"><button class="ghost" onclick="thList('${sid}')">Wapas list par</button></div>`);
  } finally { TH_BUSY = false; }
}
