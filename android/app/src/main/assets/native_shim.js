/* Mobile Shop POS: Android bridge.
 * MainActivity runs this after each page load. It does nothing outside the APK
 * (window.PosNative is missing there). It sends printing, file downloads and
 * external links to Android.
 */
(function () {
  if (window.__posNativeShim || !window.PosNative) return;
  window.__posNativeShim = true;

  var APP_HOST = "appassets.androidplatform.net";
  var EXTERNAL = /^(https?:|mailto:|tel:|whatsapp:)/i;

  // Printing: window.print() opens the Android print dialog for the current page.
  window.print = function () {
    try { window.PosNative.print(); } catch (e) {}
  };

  // Pop-up windows (such as the customer display) are not used in the app.
  // Links to other websites or apps open outside the app.
  window.open = function (url) {
    var u = url ? String(url) : "";
    if (u.indexOf(APP_HOST) === -1 && EXTERNAL.test(u)) {
      try { window.PosNative.openExternal(u); } catch (e) {}
    }
    return null;
  };

  // Downloads: the app saves files through a temporary blob: link.
  // Keep each Blob until its URL is revoked, so the save still works when the
  // page revokes the URL right after the click.
  var blobs = Object.create(null);
  var createURL = URL.createObjectURL;
  var revokeURL = URL.revokeObjectURL;
  URL.createObjectURL = function (obj) {
    var u = createURL.call(URL, obj);
    blobs[u] = obj;
    return u;
  };
  URL.revokeObjectURL = function (u) {
    setTimeout(function () { delete blobs[u]; }, 60000);
    return revokeURL.call(URL, u);
  };

  function saveBlob(name, blob) {
    var reader = new FileReader();
    reader.onload = function () {
      try { window.PosNative.saveFile(name, String(reader.result)); } catch (e) {}
    };
    reader.readAsDataURL(blob);
  }

  var nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    var href = a.href || "";
    if (href.indexOf("blob:") === 0 && a.hasAttribute("download")) {
      var name = a.getAttribute("download") || "download";
      var blob = blobs[href];
      if (blob) { saveBlob(name, blob); return; }
      fetch(href)
        .then(function (r) { return r.blob(); })
        .then(function (b) { saveBlob(name, b); })
        .catch(function () { nativeClick.call(a); });
      return;
    }
    return nativeClick.call(a);
  };
})();
