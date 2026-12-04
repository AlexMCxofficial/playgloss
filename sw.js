// Retire a local worker previously registered at the source root.
self.addEventListener("install", function (event) { event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    await self.clients.claim();
    var root = new URL(self.registration.scope);
    var pages = await self.clients.matchAll({ type: "window" });
    await self.registration.unregister();
    await Promise.allSettled(pages.filter(function (page) {
      var path = new URL(page.url).pathname;
      return path === root.pathname || path === new URL("index.html", root).pathname;
    }).map(function (page) { return page.navigate(new URL("web/", root).href); }));
  })());
});
