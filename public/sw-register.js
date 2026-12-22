/* Registers the one service worker of the site (at the site root) from any page: the landing page and both editors. */
(function () {
  if (!('serviceWorker' in navigator) || !document.currentScript) return;
  var root = new URL('./', document.currentScript.src);
  addEventListener('load', function () {
    navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.href });
  });
})();
