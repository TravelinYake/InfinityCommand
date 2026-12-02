/* Infinity Command service worker. Built into sw.js by vite.config.ts; don't import it. */
const VERSION = "__VERSION__";
const FILES = __FILES__;
const APP_CACHE = `app-${VERSION}`;
const DATA_CACHE = "army-data";
const LOGO_CACHE = "faction-logos";

self.addEventListener("install", event => {
    // Keep this version's files, then take over straight away (the page reloads into it).
    event.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k.startsWith("app-") && k !== APP_CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", event => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== "GET") return;

    // Faction logos (from the army metadata): keep a copy once seen, so they show offline too.
    if (url.hostname === "assets.corvusbelli.net" && url.pathname.includes("/logo/")) {
        event.respondWith(
            caches.open(LOGO_CACHE).then(async cache => {
                const hit = await cache.match(req);
                if (hit) return hit;
                const res = await fetch(req);
                if (res.ok || res.type === "opaque") cache.put(req, res.clone());
                return res;
            }),
        );
        return;
    }
    if (url.origin !== self.location.origin) return;

    // The page: always try the network first so a new version shows up; offline, use the saved copy.
    if (req.mode === "navigate") {
        event.respondWith(
            fetch(req)
                .then(res => {
                    const copy = res.clone();
                    caches.open(APP_CACHE).then(c => c.put("./", copy));
                    return res;
                })
                .catch(() => caches.match("./", { cacheName: APP_CACHE })),
        );
        return;
    }

    // Army data: answer from the cache at once, refresh it in the background.
    if (url.pathname.includes("/army-data/")) {
        event.respondWith(
            caches.open(DATA_CACHE).then(async cache => {
                const cached = await cache.match(req);
                const fresh = fetch(req).then(res => {
                    if (res.ok) cache.put(req, res.clone());
                    return res;
                });
                if (cached) {
                    event.waitUntil(fresh.catch(() => undefined));
                    return cached;
                }
                return fresh;
            }),
        );
        return;
    }

    // Built files have content hashes in their names, so a cached copy is always right.
    event.respondWith(caches.match(req).then(hit => hit ?? fetch(req)));
});
