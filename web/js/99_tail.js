// ===== start =====
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
// ?display=1 wali window login nahi maangti: sirf customer display dikhati hai
if (new URLSearchParams(location.search).get("display") === "1") displayBoot();
else boot();
