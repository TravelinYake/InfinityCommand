/**
 * Registers the service worker (installable app, works offline) and keeps it up to date:
 * it checks for a new version whenever the app is opened or brought back to the front, and
 * reloads into it. Game state is saved in localStorage, so a reload loses nothing.
 */
export function registerServiceWorker() {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

    // Only reload when a new version replaces a running one, not on the very first install.
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || reloading) return;
        reloading = true;
        window.location.reload();
    });

    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
            .then(reg => {
                const check = () => reg.update().catch(() => undefined);
                document.addEventListener("visibilitychange", () => {
                    if (document.visibilityState === "visible") check();
                });
            })
            .catch(err => console.warn("Service worker not registered:", err));
    });
}
