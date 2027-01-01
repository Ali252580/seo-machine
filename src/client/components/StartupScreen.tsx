import { Brand } from "@/client/components/BrandMark";
// This must work before the main module has loaded, including when a stale
// document points at an entry file from a previous deployment.
export const startupScript = `(() => {
  const panel = () => document.getElementById("app-startup");
  const showRetry = () => {
    const screen = panel();
    if (screen) screen.setAttribute("data-delayed", "");
  };
  setTimeout(showRetry, 15000);
  addEventListener("error", event => {
    const tag = event.target;
    if (!panel() || !(tag instanceof HTMLScriptElement) || tag.type !== "module" || !tag.src) return;
    const url = new URL(tag.src);
    if (url.origin !== location.origin || !url.pathname.startsWith("/assets/")) return;
    showRetry();
    try {
      const key = "vite-preload-error-reloaded-at";
      if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 30000) return;
      sessionStorage.setItem(key, String(Date.now()));
      location.reload();
    } catch { /* The regular link also works without storage. */ }
  }, true);
})();`;

export function StartupScreen() {
  return (
    <main
      id="app-startup"
      suppressHydrationWarning
      dir="rtl"
      style={{
        minHeight: "90vh",
        display: "grid",
        placeContent: "center",
        textAlign: "center",
        padding: "1rem",
        lineHeight: 2,
      }}
    >
      <style>{`
        #app-startup:not([data-delayed]) .retry { display:none }
        #app-startup[data-delayed] .loading-note { display:none }
      `}</style>
      <strong
        style={{
          fontSize: "1.25rem",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <Brand size={36} />
      </strong>
      <p className="loading-note" role="status">
        در حال بارگذاری برنامه…
      </p>
      <div className="retry" role="alert">
        <p>
          بارگذاری برنامه کامل نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش
          کنید.
        </p>
        <a href="" style={{ textDecoration: "underline" }}>
          بارگذاری دوباره
        </a>
      </div>
      <noscript>
        برای استفاده از برنامه، جاوااسکریپت مرورگر را فعال کنید.
      </noscript>
    </main>
  );
}
