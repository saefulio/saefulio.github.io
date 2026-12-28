/**
 * api.js — Klien API Bebas CORS (POST text/plain;charset=utf-8)
 * Tahap 2 (Auth) + Gelombang A (Biodata, Akun, Kelas/TA, Program) + Gelombang B (Keuangan)
 */
window.LMS_API = (function () {
  'use strict';

  var TOKEN_KEY = 'lms_smpn1_session_token';

  function getToken() {
    try { return window.sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(tok) {
    try {
      if (tok) window.sessionStorage.setItem(TOKEN_KEY, tok);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }
  function clearToken() { setToken(''); }

  function call(action, payload, opts) {
    opts = opts || {};
    var cfg = window.LMS_CONFIG || {};
    var url = String(cfg.GAS_WEB_APP_URL || '').trim();
    if (!url || url.indexOf('GANTI_DENGAN_DEPLOYMENT_ID') !== -1) {
      return Promise.resolve({
        ok: false,
        code: 'CONFIG_MISSING',
        message: 'URL Web App di config.js belum diisi.'
      });
    }

    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timeoutMs = Number(opts.timeoutMs) || Number(cfg.REQUEST_TIMEOUT_MS) || 30000;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

    var body = JSON.stringify({
      action: action,
      token: opts.skipAuth ? '' : getToken(),
      payload: payload || {},
      client_info: (navigator && navigator.userAgent) ? navigator.userAgent.slice(0, 140) : ''
    });

    return fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) { return res.text(); })
      .then(function (text) {
        if (timer) clearTimeout(timer);
        var data;
        try { data = JSON.parse(text); } catch (e) {
          return { ok: false, code: 'BAD_RESPONSE', message: 'Respons server bukan JSON valid.' };
        }
        if (data && (
          data.code === 'SESSION_EXPIRED' ||
          data.code === 'UNAUTHORIZED' ||
          data.code === 'ACCOUNT_DISABLED'
        )) {
          clearToken();
        }
        return data;
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        var isTimeout = err && err.name === 'AbortError';
        return {
          ok: false,
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isTimeout ? 'Koneksi ke server melebihi batas waktu.' : 'Tidak dapat menghubungi server. Periksa koneksi internet.'
        };
      });
  }

  return {
    getToken: getToken,
    setToken: setToken,
    clearToken: clearToken,
    call: call,

    // === Auth (Tahap 2) ===
    health: function () { return call('health', {}, { skipAuth: true }); },
    login: function (identifier, password) {
      return call('login', { identifier: identifier, password: password }, { skipAuth: true })
        .then(function (res) {
          if (res && res.ok && res.token) setToken(res.token);
          return res;
        });
    },
    logout: function () {
      return call('logout', {}).then(function (res) { clearToken(); return res; });
    },
    me: function () { return call('me', {}); },
    forceChangePassword: function (newPassword) {
      return call('forceChangePassword', { new_password: newPassword })
        .then(function (res) { if (res && res.ok && res.token) setToken(res.token); return res; });
    },
    changePassword: function (oldPassword, newPassword) {
      return call('changePassword', { old_password: oldPassword, new_password: newPassword })
        .then(function (res) { if (res && res.ok && res.token) setToken(res.token); return res; });
    },
    resetPassword: function (targetUserId) { return call('resetPassword', { target_user_id: targetUserId }); },
    unlockAccount: function (targetUserId) { return call('unlockAccount', { target_user_id: targetUserId }); },

    // === Biodata Siswa (12 field) ===
    getBiodataList: function (filters) { return call('getBiodataList', filters || {}); },
    getBiodata: function (siswaId) { return call('getBiodata', { siswa_id: siswaId }); },
    updateBiodata: function (siswaId, fields, taId) {
      return call('updateBiodata', { siswa_id: siswaId, fields: fields, tahun_ajaran_id: taId || '' });
    },

    // === Manajemen Akun (Admin) ===
    listAccounts: function (filters) { return call('listAccounts', filters || {}); },
    createAccount: function (data) { return call('createAccount', data || {}); },
    importAccounts: function (rows) { return call('importAccounts', { rows: rows || [] }, { timeoutMs: 60000 }); },
    updateAccount: function (data) { return call('updateAccount', data || {}); },
    deactivateAccount: function (targetUserId, alasan) {
      return call('deactivateAccount', { target_user_id: targetUserId, alasan_nonaktif: alasan || '' });
    },
    reactivateAccount: function (targetUserId) { return call('reactivateAccount', { target_user_id: targetUserId }); },
    deleteAccountPermanent: function (targetUserId, confirmText) {
      return call('deleteAccountPermanent', { target_user_id: targetUserId, confirm_text: confirmText });
    },

    // === Kelas, Tahun Ajaran (wali_kelas_id), Mapel & Pengajar ===
    getMasterOverview: function (taId) { return call('getMasterOverview', { tahun_ajaran_id: taId || '' }); },
    saveTahunAjaran: function (data) { return call('saveTahunAjaran', data || {}); },
    switchTahunAjaran: function (mode, extra) {
      return call('switchTahunAjaran', Object.assign({ mode: mode }, extra || {}));
    },
    promoteStudents: function (data) { return call('promoteStudents', data || {}); },
    saveKelas: function (data) { return call('saveKelas', data || {}); },
    assignWaliKelas: function (kelasId, waliKelasId) {
      return call('assignWaliKelas', { kelas_id: kelasId, wali_kelas_id: waliKelasId || '' });
    },
    setClassEnrollment: function (siswaId, kelasId, mode, noAbsen, taId) {
      return call('setClassEnrollment', {
        siswa_id: siswaId, kelas_id: kelasId || '', mode: mode || 'ENROLL',
        no_absen: noAbsen || 0, tahun_ajaran_id: taId || ''
      });
    },
    saveMapel: function (data) { return call('saveMapel', data || {}); },
    savePengajarKelas: function (data) { return call('savePengajarKelas', data || {}); },

    // === Pengaturan & Program Sekolah ===
    getSettings: function () { return call('getSettings', {}); },
    updateSettings: function (settings) { return call('updateSettings', { settings: settings || {} }); },
    listPrograms: function (taId) { return call('listPrograms', { tahun_ajaran_id: taId || '' }); },
    saveProgram: function (data) { return call('saveProgram', data || {}); },
    deleteProgram: function (id) { return call('deleteProgram', { id: id }); },

    // === Keuangan Dua Laci (Gelombang B) ===
    getTabunganDashboard: function (filters) { return call('getTabunganDashboard', filters || {}); },
    getTabunganLedger: function (siswaId, includeCorrected) {
      return call('getTabunganLedger', { siswa_id: siswaId, include_corrected: includeCorrected !== false });
    },
    recordTabungan: function (data) { return call('recordTabungan', data || {}); },
    correctTabungan: function (data) { return call('correctTabungan', data || {}); },
    getProgramDashboard: function (filters) { return call('getProgramDashboard', filters || {}); },
    getPembayaranLedger: function (siswaId, programId, includeCorrected) {
      return call('getPembayaranLedger', {
        siswa_id: siswaId, program_id: programId, include_corrected: includeCorrected !== false
      });
    },
    recordPembayaranProgram: function (data) { return call('recordPembayaranProgram', data || {}); },
    correctPembayaranProgram: function (data) { return call('correctPembayaranProgram', data || {}); },
    getSetoranManualList: function (filters) { return call('getSetoranManualList', filters || {}); },
    recordSetoranManual: function (data) { return call('recordSetoranManual', data || {}); },
    correctSetoranManual: function (data) { return call('correctSetoranManual', data || {}); },
    getMyFinance: function (siswaId) { return call('getMyFinance', { siswa_id: siswaId || '' }); },
    getFinanceExportData: function (data) { return call('getFinanceExportData', data || {}); }
  };
})();
