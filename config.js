/* ============================================================================
 * Clash Royal API v3 — Configuration (config.js)
 * ============================================================================ */

const APP_CONFIG = {
  APP_NAME: "Clash Royal API",
  SHORT_NAME: "Clash Royal API",
  LOGO_URL: "https://i.supaimg.com/813ec4a3-9295-4aa3-bda2-c7c7c656a8e2/893e3c8e-7919-4512-9567-ecff30f53ccc.jpg",
  DEV_NAME: "حسن فاضل",
  DEV_INSTAGRAM: "https://www.instagram.com/hh22f.f?fqnt=MWJqajAxa3hmdXUwNw==",

  // رابط Cloudflare Worker المرتبط بالموقع (بدون شرطة مائلة في النهاية)
  DEFAULT_WORKER_URL: "https://clashofroyal.sabahfadel9.workers.dev",

  STORAGE_KEYS: {
    HISTORY: "cr_api_history_v3",
    FAVORITES: "cr_api_favorites_v3",
    THEME: "cr_api_theme_v3"
  }
};

function getWorkerBaseUrl() {
  return APP_CONFIG.DEFAULT_WORKER_URL.replace(/\/+$/, "");
}
