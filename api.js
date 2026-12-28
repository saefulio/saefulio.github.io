/**
 * api.js — Klien API Bebas CORS (POST text/plain;charset=utf-8)
 * Terhubung ke Code.gs & Auth.gs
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
    var timeoutMs = Number(cfg.REQUEST_TIMEOUT_MS) || 20000;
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
        if (data && (data.code === 'SESSION_EXPIRED' || data.code === 'UNAUTHORIZED')) {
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

    health: function () {
      return call('health', {}, { skipAuth: true });
    },
    login: function (identifier, password) {
      return call('login', { identifier: identifier, password: password }, { skipAuth: true })
        .then(function (res) {
          if (res && res.ok && res.token) setToken(res.token);
          return res;
        });
    },
    logout: function () {
      return call('logout', {}).then(function (res) {
        clearToken();
        return res;
      });
    },
    me: function () {
      return call('me', {});
    },
    forceChangePassword: function (newPassword) {
      return call('forceChangePassword', { new_password: newPassword })
        .then(function (res) {
          if (res && res.ok && res.token) setToken(res.token);
          return res;
        });
    },
    changePassword: function (oldPassword, newPassword) {
      return call('changePassword', { old_password: oldPassword, new_password: newPassword })
        .then(function (res) {
          if (res && res.ok && res.token) setToken(res.token);
          return res;
        });
    },
    resetPassword: function (targetUserId) {
      return call('resetPassword', { target_user_id: targetUserId });
    },
    unlockAccount: function (targetUserId) {
      return call('unlockAccount', { target_user_id: targetUserId });
    }
  };
})();