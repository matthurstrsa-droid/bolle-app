// Minimal service worker. Its only job is to exist so Chrome/Android
// consider the site installable (a required condition alongside the
// manifest) — see the "Add to Home Screen" write-up in SETUP.md and the
// original app's broken PWA attempt this replaces. Intentionally does no
// offline caching: review data must always come from the network.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("fetch", () => {});
