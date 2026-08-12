/* =================================================================
   EDUVERSE — PWA REGISTRATION
   Included on every page. Registers sw.js (offline app-shell caching)
   and remembers the browser's "install this app" prompt so any page
   can offer an Install button later via PWA.promptInstall().
   Fails silently on browsers/contexts without service worker support
   (e.g. file://) — it never blocks the rest of the page.
   ================================================================= */

const PWA = (function () {
  let deferredInstallPrompt = null;

  /**
   * FAIL-SAFE for the branded `.page-loader` splash overlay.
   * Normally the overlay fades itself out via a pure-CSS animation
   * (see css/style.css) about 1s after the page starts rendering.
   * That's intentionally CSS-only so it can never get stuck if a
   * script fails to load — but as extra insurance (some older
   * WebViews / reduced-motion setups can behave unpredictably with
   * long-running fixed-position overlays), this forces the loader
   * out of the way after a short timeout no matter what, so it can
   * never sit on top of the page and swallow clicks/taps.
   */
  function failSafeHideLoader() {
    window.setTimeout(() => {
      const loader = document.querySelector(".page-loader");
      if (!loader) return;
      loader.style.opacity = "0";
      loader.style.visibility = "hidden";
      loader.style.pointerEvents = "none";
    }, 1200);
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    // file:// and some sandboxed contexts don't support SW registration —
    // guard so this never throws and breaks page load.
    if (window.location.protocol === "file:") return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        /* offline-support just won't be available this session */
      });
    });
  }

  function listenForInstallPrompt() {
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      document.dispatchEvent(new CustomEvent("pwa-installable"));
    });
  }

  async function promptInstall() {
    if (!deferredInstallPrompt) return false;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    return outcome === "accepted";
  }

  function isInstallable() {
    return Boolean(deferredInstallPrompt);
  }

  registerServiceWorker();
  listenForInstallPrompt();
  failSafeHideLoader();

  return { promptInstall, isInstallable };
})();
