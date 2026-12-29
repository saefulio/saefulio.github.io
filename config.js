/**
 * config.js — Konfigurasi Publik Frontend (GitHub Pages)
 * DILARANG menyimpan rahasia, SPREADSHEET_ID, atau API Key di file ini.
 */
window.LMS_CONFIG = {
  APP_NAME: 'SMPN 1 NEGORO ANGIN',
  VERSION: 'v8.1',

  // Pilihan arsitektur backend: 'gas' | 'hybrid' | 'rest'
  BACKEND_MODE: 'gas',

  // Tahap 1: Google Apps Script Web App
  GAS_WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbw9cIyRTivgqFMWa8nddMTD2A18W9sHb273R9WjR8FSDcZbbQr1_Qpz-vbozb24gXYqZA/exec',

  // Tahap 2/3 (isi saat migrasi mandiri ke VPS / Cloud Run / Supabase)
  API_BASE_URL: '',

  // Optimasi jaringan saat traffic sekolah ramai
  REQUEST_TIMEOUT_MS: 20000,
  MAX_RETRIES: 2,
  READ_CACHE_TTL_MS: 25000,

  // Kebijakan default pemantau layar anti-curang ujian
  ANTI_CHEAT: {
    DEFAULT_STRIKE_LIMIT: 3,
    REQUIRE_FULLSCREEN: true,
    DETECT_DEVTOOLS_RESIZE: true
  }
};
