// ===== CHEER: sale complete hone par chhota positive message (non-blocking, 2.8s).
// Reduced-motion users ke liye animation band hai (head.html ka CSS).
const CHEER_MSGS = ["Shabash! 🎉", "Zabardast! 💪", "Wah, kamal! ⭐", "Mubarak ho! 🥳"];
function cheer(msg) {
  try {
    const d = document.createElement("div");
    d.className = "cheer";
    d.textContent = msg || CHEER_MSGS[Math.floor(Math.random() * CHEER_MSGS.length)];
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2800);
  } catch (e) {}
}
