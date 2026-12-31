/**
 * api.js — Klien API Adaptif (GAS <-> REST) + Retry Jitter + Cache sessionStorage (v8.8)
 */
window.LMS_API = (function () {
  'use strict';

  var TOKEN_KEY = 'lms_smpn1_session_token';
  var CACHE_KEY = 'lms_read_cache_v1';
  var _inFlight = {};
  var _readCache = {};

  var CACHEABLE_READS = {
    me: true, getSettings: true, getMasterOverview: true,
    listPrograms: true, getTabunganDashboard: true, getProgramDashboard: true,
    getBiodataList: true, listAccounts: true, getMyFinance: true, getExamList: true,
    getAttendance: true, getAcademicOverview: true, getMyGrades: true,
    getMessages: true, getNotifications: true, listModulAjar: true
  };
  var HYBRID_REST_ACTIONS = {
    login: true, logout: true, me: true,
    startExamSession: true, saveExamAnswer: true, reportExamViolation: true,
    submitExamSession: true, getExamMonitor: true, deleteExam: true,
    updateExamSchedule: true, deleteExamSchedule: true, updateExamQuestion: true
  };

  function getToken() {
    try { return window.sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(tok) {
    try {
      if (tok) window.sessionStorage.setItem(TOKEN_KEY, tok);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }
  function clearReadCache() {
    _readCache = {};
    try { window.sessionStorage.removeItem(CACHE_KEY); } catch (e) {}
  }
  function loadReadCache() {
    try {
      if (!getToken()) { window.sessionStorage.removeItem(CACHE_KEY); return; }
      var raw = window.sessionStorage.getItem(CACHE_KEY);
      if (raw) _readCache = JSON.parse(raw) || {};
    } catch (e) { _readCache = {}; }
  }
  function persistReadCache() {
    try {
      var s = JSON.stringify(_readCache);
      if (s.length < 1500000) window.sessionStorage.setItem(CACHE_KEY, s);
    } catch (e) {}
  }
  function clearToken() { setToken(''); clearReadCache(); }
  function getCached(action, payload, maxAgeMs) {
    if (!CACHEABLE_READS[action] || !getToken()) return null;
    var reqKey = action + '|' + JSON.stringify(payload || {});
    var hit = _readCache[reqKey];
    if (!hit) return null;
    var limit = maxAgeMs || 900000; // 15 menit window stale-while-revalidate
    return (Date.now() - hit.t < limit) ? hit.data : null;
  }
  loadReadCache();

  function pickTransport(action) {
    var cfg = window.LMS_CONFIG || {};
    var mode = String(cfg.BACKEND_MODE || 'gas').toLowerCase();
    if (mode === 'rest' && cfg.API_BASE_URL) return 'rest';
    if (mode === 'hybrid' && cfg.API_BASE_URL && HYBRID_REST_ACTIONS[action]) return 'rest';
    return 'gas';
  }

  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function sendOnce(action, payload, opts) {
    var cfg = window.LMS_CONFIG || {};
    var transport = pickTransport(action);
    var timeoutMs = (payload && payload.file_base64) ? 60000 : (Number(cfg.REQUEST_TIMEOUT_MS) || 20000);
    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

    var fetchPromise;
    if (transport === 'rest') {
      var base = String(cfg.API_BASE_URL).replace(/\/+$/, '');
      var headers = { 'Content-Type': 'application/json' };
      var tok = opts.skipAuth ? '' : getToken();
      if (tok) headers.Authorization = 'Bearer ' + tok;
      fetchPromise = fetch(base + '/v1/' + encodeURIComponent(action), {
        method: 'POST', headers: headers, body: JSON.stringify(payload || {}),
        signal: controller ? controller.signal : undefined
      });
    } else {
      var url = String(cfg.GAS_WEB_APP_URL || '').trim();
      if (!url || url.indexOf('GANTI_DENGAN_DEPLOYMENT_ID') !== -1) {
        if (timer) clearTimeout(timer);
        return Promise.resolve({ ok: false, code: 'CONFIG_MISSING', message: 'URL Web App di config.js belum diisi.' });
      }
      fetchPromise = fetch(url, {
        method: 'POST', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: action,
          token: opts.skipAuth ? '' : getToken(),
          payload: payload || {},
          client_info: (navigator && navigator.userAgent) ? navigator.userAgent.slice(0, 140) : ''
        }),
        signal: controller ? controller.signal : undefined
      });
    }

    return fetchPromise
      .then(function (res) { return res.text(); })
      .then(function (text) {
        if (timer) clearTimeout(timer);
        var data;
        try { data = JSON.parse(text); } catch (e) {
          return { ok: false, code: 'BAD_RESPONSE', message: 'Respons server bukan JSON valid.' };
        }
        if (data && (data.code === 'SESSION_EXPIRED' || data.code === 'UNAUTHORIZED')) clearToken();
        return data;
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        var isTimeout = err && err.name === 'AbortError';
        return {
          ok: false,
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isTimeout ? 'Koneksi melebihi batas waktu.' : 'Tidak dapat menghubungi server. Periksa koneksi internet.'
        };
      });
  }

  function call(action, payload, opts) {
    opts = opts || {};
    var cfg = window.LMS_CONFIG || {};
    var isRead = !!CACHEABLE_READS[action] && !opts.noCache;
    var reqKey = action + '|' + JSON.stringify(payload || {});
    var ttl = Number(cfg.READ_CACHE_TTL_MS) || 180000; // 3 menit fresh

    if (isRead && _readCache[reqKey] && (Date.now() - _readCache[reqKey].t < ttl)) {
      return Promise.resolve(_readCache[reqKey].data);
    }
    if (isRead && _inFlight[reqKey]) return _inFlight[reqKey];

    var maxRetries = Math.min(3, Number(cfg.MAX_RETRIES) || 2);
    var attempt = 0;

    function execWithRetry() {
      return sendOnce(action, payload, opts).then(function (res) {
        var retryable = res && (res.code === 'SERVER_BUSY' || res.code === 'TIMEOUT' || res.code === 'NETWORK_ERROR');
        if (retryable && attempt < maxRetries && action !== 'login') {
          attempt++;
          var waitMs = Math.min(3200, 450 * Math.pow(2, attempt) + Math.floor(Math.random() * 250));
          return delay(waitMs).then(execWithRetry);
        }
        if (res && res.ok !== false) {
          if (isRead) {
            _readCache[reqKey] = { t: Date.now(), data: res };
            persistReadCache();
          } else {
            clearReadCache();
          }
        }
        return res;
      });
    }

    var p = execWithRetry().finally(function () { delete _inFlight[reqKey]; });
    if (isRead) _inFlight[reqKey] = p;
    return p;
  }

  return {
    getToken: getToken, setToken: setToken, clearToken: clearToken, clearReadCache: clearReadCache, getCached: getCached, call: call,
    health: function () { return call('health', {}, { skipAuth: true, noCache: true }); },
    login: function (id, pw) {
      return call('login', { identifier: id, password: pw }, { skipAuth: true, noCache: true })
        .then(function (res) { if (res && res.ok && res.token) { clearReadCache(); setToken(res.token); } return res; });
    },
    logout: function () { return call('logout', {}, { noCache: true }).then(function (r) { clearToken(); return r; }); },
    me: function () { return call('me', {}, { noCache: true }); },
    forceChangePassword: function (pw) {
      return call('forceChangePassword', { new_password: pw }, { noCache: true })
        .then(function (res) { if (res && res.ok && res.token) setToken(res.token); return res; });
    },
    changePassword: function (oldPw, newPw) {
      return call('changePassword', { old_password: oldPw, new_password: newPw }, { noCache: true })
        .then(function (res) { if (res && res.ok && res.token) setToken(res.token); return res; });
    },
    resetPassword: function (id) { return call('resetPassword', { target_user_id: id }); },
    unlockAccount: function (id) { return call('unlockAccount', { target_user_id: id }); },
    getBiodataList: function (f) { return call('getBiodataList', f || {}); },
    getBiodata: function (id) { return call('getBiodata', { siswa_id: id }); },
    updateBiodata: function (id, fields, taId) { return call('updateBiodata', { siswa_id: id, fields: fields, tahun_ajaran_id: taId || '' }); },
    listAccounts: function (f) { return call('listAccounts', f || {}); },
    createAccount: function (d) { return call('createAccount', d || {}); },
    importAccounts: function (rows) { return call('importAccounts', { rows: rows || [] }); },
    updateAccount: function (d) { return call('updateAccount', d || {}); },
    deactivateAccount: function (id, a) { return call('deactivateAccount', { target_user_id: id, alasan_nonaktif: a || '' }); },
    reactivateAccount: function (id) { return call('reactivateAccount', { target_user_id: id }); },
    deleteAccountPermanent: function (id, txt) { return call('deleteAccountPermanent', { target_user_id: id, confirm_text: txt }); },
    getMasterOverview: function (taId) { return call('getMasterOverview', { tahun_ajaran_id: taId || '' }); },
    saveTahunAjaran: function (d) { return call('saveTahunAjaran', d || {}); },
    switchTahunAjaran: function (mode, extra) { return call('switchTahunAjaran', Object.assign({ mode: mode }, extra || {})); },
    promoteStudents: function (d) { return call('promoteStudents', d || {}); },
    importPromosiRombel: function (d) { return call('importPromosiRombel', d || {}); },
    graduateClasses: function (d) { return call('graduateClasses', d || {}); },
    saveKelas: function (d) { return call('saveKelas', d || {}); },
    assignWaliKelas: function (kId, wId) { return call('assignWaliKelas', { kelas_id: kId, wali_kelas_id: wId || '' }); },
    setClassEnrollment: function (sId, kId, mode, noAbsen, taId) {
      return call('setClassEnrollment', { siswa_id: sId, kelas_id: kId || '', mode: mode || 'ENROLL', no_absen: noAbsen || 0, tahun_ajaran_id: taId || '' });
    },
    saveMapel: function (d) { return call('saveMapel', d || {}); },
    savePengajarKelas: function (d) { return call('savePengajarKelas', d || {}); },
    deleteKelas: function (id) { return call('deleteKelas', { id: id }); },
    deleteMapel: function (id) { return call('deleteMapel', { id: id }); },
    deletePengajarKelas: function (id) { return call('deletePengajarKelas', { id: id }); },
    getSettings: function () { return call('getSettings', {}); },
    updateSettings: function (s) { return call('updateSettings', { settings: s || {} }); },
    listPrograms: function (taId) { return call('listPrograms', { tahun_ajaran_id: taId || '' }); },
    saveProgram: function (d) { return call('saveProgram', d || {}); },
    deleteProgram: function (id) { return call('deleteProgram', { id: id }); },
    getTabunganDashboard: function (f) { return call('getTabunganDashboard', f || {}); },
    getTabunganLedger: function (id, inc) { return call('getTabunganLedger', { siswa_id: id, include_corrected: inc !== false }); },
    recordTabungan: function (d) { return call('recordTabungan', d || {}); },
    correctTabungan: function (d) { return call('correctTabungan', d || {}); },
    getProgramDashboard: function (f) { return call('getProgramDashboard', f || {}); },
    getPembayaranLedger: function (sId, pId, inc) { return call('getPembayaranLedger', { siswa_id: sId, program_id: pId, include_corrected: inc !== false }); },
    recordPembayaranProgram: function (d) { return call('recordPembayaranProgram', d || {}); },
    correctPembayaranProgram: function (d) { return call('correctPembayaranProgram', d || {}); },
    getSetoranManualList: function (f) { return call('getSetoranManualList', f || {}); },
    recordSetoranManual: function (d) { return call('recordSetoranManual', d || {}); },
    correctSetoranManual: function (d) { return call('correctSetoranManual', d || {}); },
    getMyFinance: function (sId) { return call('getMyFinance', { siswa_id: sId || '' }); },
    getFinanceExportData: function (d) { return call('getFinanceExportData', d || {}, { noCache: true }); },

    // UjianAntiCurang
    getExamList: function () { return call('getExamList', {}, { noCache: true }); },
    saveExam: function (d) { return call('saveExam', d || {}); },
    deleteExam: function (ujianId) { return call('deleteExam', { ujian_id: ujianId }); },
    getExamQuestions: function (ujianId) { return call('getExamQuestions', { ujian_id: ujianId }, { noCache: true }); },
    saveExamQuestions: function (d) { return call('saveExamQuestions', d || {}); },
    updateExamQuestion: function (d) { return call('updateExamQuestion', d || {}); },
    deleteExamQuestion: function (soalId) { return call('deleteExamQuestion', { soal_id: soalId }); },
    createExamSchedule: function (d) { return call('createExamSchedule', d || {}); },
    updateExamSchedule: function (d) { return call('updateExamSchedule', d || {}); },
    deleteExamSchedule: function (jadwalId) { return call('deleteExamSchedule', { jadwal_id: jadwalId }); },
    startExamSession: function (d) { return call('startExamSession', d || {}, { noCache: true }); },
    saveExamAnswer: function (d) { return call('saveExamAnswer', d || {}, { noCache: true }); },
    reportExamViolation: function (d) { return call('reportExamViolation', d || {}, { noCache: true }); },
    submitExamSession: function (d) { return call('submitExamSession', d || {}, { noCache: true }); },
    unlockExamSession: function (id, kode) { return call('unlockExamSession', { sesi_id: id, kode_unlock_guru: kode || '' }, { noCache: true }); },
    getExamMonitor: function (jId) { return call('getExamMonitor', { jadwal_id: jId || '' }, { noCache: true }); },
    gradeExamEssay: function (sesiId, nilaiEsai) { return call('gradeExamEssay', { sesi_id: sesiId, nilai_esai: nilaiEsai }); },

    // Akademik, Absensi, Izin, Pesan & Modul AI
    getAttendance: function (f) { return call('getAttendance', f || {}); },
    saveAttendance: function (d) { return call('saveAttendance', d || {}); },
    submitIzin: function (d) { return call('submitIzin', d || {}); },
    verifyIzin: function (d) { return call('verifyIzin', d || {}); },
    getAcademicOverview: function (f) { return call('getAcademicOverview', f || {}); },
    saveMateri: function (d) { return call('saveMateri', d || {}); },
    saveTugas: function (d) { return call('saveTugas', d || {}); },
    deleteMateri: function (id) { return call('deleteMateri', { materi_id: id }); },
    deleteTugas: function (id) { return call('deleteTugas', { tugas_id: id }); },
    submitTugas: function (d) { return call('submitTugas', d || {}); },
    gradeTugas: function (d) { return call('gradeTugas', d || {}); },
    getMyGrades: function (sId) { return call('getMyGrades', { siswa_id: sId || '' }); },
    getMessages: function (f) { return call('getMessages', f || {}); },
    sendMessage: function (d) { return call('sendMessage', d || {}); },
    markMessageRead: function (id) { return call('markMessageRead', { pesan_id: id }); },
    getNotifications: function () { return call('getNotifications', {}, { noCache: true }); },
    listModulAjar: function () { return call('listModulAjar', {}); },
    generateModuleAI: function (d) { return call('generateModuleAI', d || {}); },
    saveTeacherGeminiKey: function (apiKey) { return call('saveTeacherGeminiKey', { api_key: apiKey }, { noCache: true }); },
    deleteTeacherGeminiKey: function () { return call('deleteTeacherGeminiKey', {}, { noCache: true }); },
    saveTeacherDriveFolder: function (folderUrl) { return call('saveTeacherDriveFolder', { folder_url: folderUrl }, { noCache: true }); },
    resetTeacherDriveFolder: function (guruId) { return call('resetTeacherDriveFolder', { guru_id: guruId || '' }, { noCache: true }); },
    getTeacherDriveStatus: function () { return call('getTeacherDriveStatus', {}, { noCache: true }); }
  };
})();
