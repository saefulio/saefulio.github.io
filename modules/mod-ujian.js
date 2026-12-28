/**
 * mod-ujian.js — Modul Bank Soal, Ujian & Anti-Curang Pemantau Layar (v8.1)
 * Membuka tab: ujian (Desktop Guru/Admin & Mobile Siswa)
 * Simpan di repository GitHub Pages pada folder: modules/mod-ujian.js
 */
(function () {
  'use strict';

  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};

  function core() { return window.LMS_CORE || {}; }
  function examApi() { return window.LMS_API || null; }
  function esc(v) {
    var c = core();
    if (typeof c.escapeHTML === 'function') return c.escapeHTML(v);
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg) {
    var c = core();
    if (typeof c.showToast === 'function') c.showToast(msg);
  }
  function rerender(instant) {
    var c = core();
    if (typeof c.render === 'function') c.render(instant ? { instant: true } : undefined);
  }
  function openModal(modalObj) {
    var c = core();
    c.state.modal = modalObj;
    if (typeof c.renderModal === 'function') c.renderModal();
  }
  function closeModal() {
    var c = core();
    if (typeof c.closeModalAnimated === 'function') c.closeModalAnimated();
  }
  function alertBox(kind, msg) {
    return '<div class="alert-box is-' + kind + '" style="margin-bottom:12px;"><div>' + esc(msg) + '</div></div>';
  }
  function badge(text, cls) {
    return '<span class="badge ' + cls + '">' + esc(text) + '</span>';
  }
  function modalShell(title, bodyHtml, widthCls) {
    return '<div class="modal-root" data-action="modal-close"><div class="modal-sheet ' + (widthCls || '') + '" data-action="uj-noop">' +
      '<div class="m-head" style="padding:18px 20px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">' +
        '<h3 style="font-size:16px;font-weight:800;">' + esc(title) + '</h3>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="modal-close">Tutup</button>' +
      '</div>' +
      '<div class="m-body" style="padding:18px 20px;max-height:76vh;overflow-y:auto;">' + bodyHtml + '</div>' +
    '</div></div>';
  }

  function getDeviceFingerprint() {
    try {
      var key = 'lms_device_fp_v81';
      var fp = window.localStorage.getItem(key);
      if (!fp) {
        fp = (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0) + '|' + Math.random().toString(36).slice(2, 12);
        window.localStorage.setItem(key, fp);
      }
      return fp;
    } catch (e) {
      return (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0);
    }
  }

  function parseQuestionsCsv(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return [];
    function splitLine(line) {
      var out = [], cur = '', inQ = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          out.push(cur.trim()); cur = '';
        } else cur += ch;
      }
      out.push(cur.trim());
      return out;
    }
    var first = splitLine(lines[0]).map(function (h) { return h.toLowerCase(); });
    var startIdx = (first[0] === 'tipe' || first[1] === 'teks_soal') ? 1 : 0;
    var items = [];
    for (var i = startIdx; i < lines.length; i++) {
      var c = splitLine(lines[i]);
      if (!c[1]) continue;
      items.push({
        tipe: String(c[0] || 'PG').toUpperCase(),
        teks_soal: c[1] || '',
        opsi_a: c[2] || '',
        opsi_b: c[3] || '',
        opsi_c: c[4] || '',
        opsi_d: c[5] || '',
        opsi_e: c[6] || '',
        kunci_jawaban: String(c[7] || '').toUpperCase(),
        bobot: Number(c[8]) || 1,
        gambar_url: c[9] || ''
      });
    }
    return items;
  }

  function fmtRemain(ms) {
    var sec = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
  }

  var us = {
    loading: false, loaded: false, error: '',
    exams: [], schedules: [], kelasList: [],
    subTab: 'paket', // paket | jadwal | monitor
    monitorJadwalId: '', monitorItems: [], monitorLoading: false, monitorTimer: null,
    // Student active exam session
    session: null, // { sesi_id, judul, soal, jawaban, index, deadlineMs, serverOffsetMs, strikes, strikeLimit, status, resultMsg, confirmSubmit }
    timerHandle: null,
    saveTimer: null,
    lastViolationMs: 0,
    listenersBound: false
  };

  function loadExamData(state) {
    var api = examApi();
    if (!api || typeof api.getExamList !== 'function') {
      us.error = 'Endpoint ujian belum tersedia di api.js. Pasang api.js v8.1 dan UjianAntiCurang.gs terlebih dahulu.';
      rerender(true);
      return;
    }
    if (us.loading) return;
    us.loading = true; us.error = '';
    api.getExamList().then(function (res) {
      us.loading = false;
      if (res && res.ok) {
        us.exams = Array.isArray(res.exams) ? res.exams : [];
        us.schedules = Array.isArray(res.schedules) ? res.schedules : [];
        us.loaded = true;
        if (!us.monitorJadwalId && us.schedules.length) us.monitorJadwalId = us.schedules[0].id;
      } else {
        us.error = (res && res.message) || 'Gagal memuat daftar ujian.';
      }
      rerender(true);
    });
    if (state.auth && state.auth.user && String(state.auth.user.peran).toUpperCase() === 'ADMIN' && typeof api.getMasterOverview === 'function') {
      api.getMasterOverview('').then(function (ov) {
        if (ov && ov.ok && Array.isArray(ov.kelas)) us.kelasList = ov.kelas;
      });
    }
  }

  function loadMonitor(jadwalId) {
    var api = examApi();
    if (!api || typeof api.getExamMonitor !== 'function') return;
    us.monitorLoading = true;
    api.getExamMonitor(jadwalId || '').then(function (res) {
      us.monitorLoading = false;
      if (res && res.ok) us.monitorItems = Array.isArray(res.items) ? res.items : [];
      else toast((res && res.message) || 'Gagal memuat pemantauan.');
      rerender(true);
    });
  }

  /* ==================== ANTI-CHEAT RUNNER (SISWA) ==================== */
  function reportViolation(jenis, detail) {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;
    var now = Date.now();
    if (now - us.lastViolationMs < 1500) return; // cegah double-strike blur + visibilitychange
    us.lastViolationMs = now;
    var api = examApi();
    if (!api || typeof api.reportExamViolation !== 'function') return;
    api.reportExamViolation({ sesi_id: sess.sesi_id, jenis: jenis, detail: String(detail || '').slice(0, 120) }).then(function (res) {
      if (!us.session || us.session.sesi_id !== sess.sesi_id) return;
      if (res && res.code === 'SUBMITTED') {
        finishLocalExam('TERKUNCI_CURANG', 'Ujian otomatis dikunci dan dikumpulkan karena batas peringatan tercapai.');
      } else if (res && res.ok) {
        us.session.strikes = Number(res.jumlah_peringatan || us.session.strikes + 1);
        toast('Peringatan layar ' + us.session.strikes + '/' + us.session.strikeLimit + ' (' + jenis + ')');
        rerender(true);
      }
    });
  }

  function scheduleAutosave() {
    if (us.saveTimer) clearTimeout(us.saveTimer);
    us.saveTimer = setTimeout(function () {
      var sess = us.session;
      if (!sess || sess.status !== 'BERLANGSUNG') return;
      var api = examApi();
      if (api && typeof api.saveExamAnswer === 'function') {
        api.saveExamAnswer({ sesi_id: sess.sesi_id, jawaban: sess.jawaban });
      }
    }, 1000);
  }

  function finishLocalExam(status, msg) {
    if (us.timerHandle) { clearInterval(us.timerHandle); us.timerHandle = null; }
    if (us.saveTimer) { clearTimeout(us.saveTimer); us.saveTimer = null; }
    if (core().state) core().state.examLock = false;
    if (us.session) {
      us.session.status = status;
      us.session.resultMsg = msg;
    }
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    rerender(true);
  }

  function submitActiveExam() {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;
    var api = examApi();
    if (!api || typeof api.submitExamSession !== 'function') return;
    api.submitExamSession({ sesi_id: sess.sesi_id, jawaban: sess.jawaban }).then(function (res) {
      if (res && res.ok) {
        finishLocalExam('SELESAI', 'Jawaban berhasil dikumpulkan dan tersimpan di server.');
      } else {
        toast((res && res.message) || 'Gagal mengumpulkan ujian.');
      }
    });
  }

  function bindAntiCheatListeners() {
    if (us.listenersBound) return;
    us.listenersBound = true;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('PINDAH_TAB', 'Tab browser tidak aktif');
      }
    });
    window.addEventListener('blur', function () {
      if (us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('KELUAR_JENDELA', 'Fokus jendela hilang');
      }
    });
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('KELUAR_FULLSCREEN', 'Siswa keluar dari mode layar penuh');
      }
    });
    ['copy', 'paste', 'contextmenu'].forEach(function (evName) {
      document.addEventListener(evName, function (e) {
        if (us.session && us.session.status === 'BERLANGSUNG') {
          e.preventDefault();
          reportViolation(evName.toUpperCase(), 'Aksi ' + evName + ' dicegah');
        }
      });
    });
    document.addEventListener('keydown', function (e) {
      if (!us.session || us.session.status !== 'BERLANGSUNG') return;
      var k = String(e.key || '').toUpperCase();
      var blocked = k === 'F12' || (e.ctrlKey && e.shiftKey && (k === 'I' || k === 'J' || k === 'C')) || (e.ctrlKey && (k === 'U' || k === 'C' || k === 'V'));
      if (blocked) {
        e.preventDefault();
        reportViolation('SHORTCUT_DILARANG', 'Pintasan ' + (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + k);
      }
    });
  }

  function startRunnerTimer() {
    if (us.timerHandle) clearInterval(us.timerHandle);
    us.timerHandle = setInterval(function () {
      var sess = us.session;
      if (!sess || sess.status !== 'BERLANGSUNG') {
        clearInterval(us.timerHandle); us.timerHandle = null; return;
      }
      var rem = sess.deadlineMs - (Date.now() + sess.serverOffsetMs);
      var el = document.getElementById('ujTimerVal');
      if (el) el.textContent = fmtRemain(rem);
      if (rem <= 0) submitActiveExam();
    }, 1000);
  }

  /* ==================== TAB: UJIAN (DESKTOP GURU / ADMIN) ==================== */
  M.ujian = {
    onEnter: function (state) { loadExamData(state); },
    render: function (state) {
      if (!us.loaded && !us.loading && !us.error) {
        setTimeout(function () { loadExamData(state); }, 0);
      }
      var tab = us.subTab;
      var examMap = {};
      us.exams.forEach(function (ex) { examMap[ex.id] = ex.judul; });
      var body = '';

      if (tab === 'paket') {
        body = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;"><h3 style="font-size:15px;font-weight:800;">Daftar Paket Ujian</h3><button type="button" class="btn btn-primary btn-xs" data-action="uj-exam-new">+ Buat Paket Ujian</button></div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Judul Ujian</th><th style="padding:10px 12px;">Durasi</th><th style="padding:10px 12px;">Batas Strike</th><th style="padding:10px 12px;">Acak Soal/Opsi</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (us.exams.length ? us.exams.map(function (ex) {
            return '<tr><td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(ex.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(ex.id) + (ex.deskripsi ? ' &bull; ' + esc(ex.deskripsi) : '') + '</div></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);" class="tabular">' + esc(ex.durasi_menit) + ' menit</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);" class="tabular">' + esc(ex.batas_peringatan) + 'x</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(ex.acak_soal) + ' / ' + esc(ex.acak_opsi) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap;">' +
                '<button type="button" class="btn btn-outline btn-xs" data-action="uj-soal-open" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">Tambah / Impor Soal</button> ' +
                '<button type="button" class="btn btn-emerald btn-xs" data-action="uj-jadwal-new" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">+ Jadwalkan</button>' +
              '</td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:var(--text-muted);">' + (us.loading ? 'Memuat paket ujian...' : 'Belum ada paket ujian.') + '</td></tr>') +
          '</tbody></table></div></div>';
      } else if (tab === 'jadwal') {
        body = '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:12px;">Jadwal Ujian Aktif</h3>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Ujian</th><th style="padding:10px 12px;">Kelas</th><th style="padding:10px 12px;">Waktu Pelaksanaan</th><th style="padding:10px 12px;">Status</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (us.schedules.length ? us.schedules.map(function (s) {
            return '<tr><td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(examMap[s.ujian_id] || s.ujian_id) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(s.id) + ' &bull; ' + esc(s.jenis) + '</div></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(s.kelas_id) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);font-size:12px;" class="tabular">' + esc(s.mulai_pada) + '<br/>s/d ' + esc(s.selesai_pada) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + badge(s.status, s.status === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;"><button type="button" class="btn btn-primary btn-xs" data-action="uj-mon-open" data-id="' + esc(s.id) + '">Pantau Siswa</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:var(--text-muted);">Belum ada jadwal ujian.</td></tr>') +
          '</tbody></table></div></div>';
      } else {
        body = '<div class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
            '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
              '<select class="input" id="ujMonJadwal" style="min-width:220px;"><option value="">Semua Jadwal</option>' + us.schedules.map(function (s) { return '<option value="' + esc(s.id) + '"' + (us.monitorJadwalId === s.id ? ' selected' : '') + '>' + esc((examMap[s.ujian_id] || s.ujian_id) + ' (' + s.kelas_id + ')') + '</option>'; }).join('') + '</select>' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="uj-mon-refresh">Muat Pemantauan</button>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Siswa</th><th style="padding:10px 12px;">Status</th><th style="padding:10px 12px;">Peringatan</th><th style="padding:10px 12px;">Log Terakhir</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (us.monitorItems.length ? us.monitorItems.map(function (it) {
            var stCls = it.status === 'SELESAI' ? 'b-emerald' : (it.status === 'TERKUNCI_CURANG' ? 'b-rose' : 'b-amber');
            var logs = Array.isArray(it.log_pelanggaran) ? it.log_pelanggaran : [];
            var lastLog = logs.length ? (logs[logs.length - 1].jenis + ' — ' + (logs[logs.length - 1].detail || '')) : '-';
            return '<tr><td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(it.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(it.id) + '</div></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + badge(it.status, stCls) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);font-weight:700;" class="tabular">' + esc(it.jumlah_peringatan) + 'x</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);font-size:12px;color:var(--text-muted);">' + esc(lastLog) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;">' +
                (it.status === 'TERKUNCI_CURANG' || it.status === 'BERLANGSUNG'
                  ? '<button type="button" class="btn btn-amber btn-xs" data-action="uj-unlock" data-id="' + esc(it.id) + '">Buka Kunci / Reset Perangkat</button>'
                  : '-') +
              '</td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:var(--text-muted);">' + (us.monitorLoading ? 'Memuat status peserta...' : 'Belum ada sesi peserta ujian.') + '</td></tr>') +
          '</tbody></table></div></div>';
      }

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Bank Soal &amp; Ujian</h1><p class="page-sub">Paket ujian aman tanpa bocoran kunci jawaban, timer server, &amp; pemantau anti-curang real-time.</p></div>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="uj-refresh">Muat Ulang</button>' +
        '</div>' +
        (us.error ? alertBox('error', us.error) : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-sm ' + (tab === 'paket' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="paket">Paket &amp; Bank Soal</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'jadwal' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="jadwal">Jadwal &amp; PIN</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'monitor' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="monitor">Monitor Anti-Curang</button>' +
        '</div>' +
        body +
      '</div>';
    },

    /* ==================== TAB: UJIAN (MOBILE SISWA) ==================== */
    renderMobile: function (state) {
      bindAntiCheatListeners();
      var sess = us.session;
      if (sess) {
        if (sess.status !== 'BERLANGSUNG') {
          var isLocked = sess.status === 'TERKUNCI_CURANG';
          return '<div class="card" style="text-align:center;padding:24px 18px;">' +
            '<h3 style="font-size:17px;font-weight:800;margin-bottom:8px;color:' + (isLocked ? 'var(--rose)' : 'var(--emerald)') + ';">' + (isLocked ? 'Sesi Ujian Dikunci' : 'Ujian Selesai') + '</h3>' +
            '<p style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">' + esc(sess.resultMsg || '') + '</p>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="uj-runner-close">Kembali ke Daftar Ujian</button>' +
          '</div>';
        }
        var q = sess.soal[sess.index] || null;
        var curAns = q ? (sess.jawaban[q.id] || '') : '';
        var remMs = sess.deadlineMs - (Date.now() + sess.serverOffsetMs);
        var optsHtml = '';
        if (q && String(q.tipe).toUpperCase() === 'PG') {
          optsHtml = ['A', 'B', 'C', 'D', 'E'].map(function (ltr) {
            var txt = q['opsi_' + ltr.toLowerCase()];
            if (!txt) return '';
            var active = curAns === ltr;
            return '<button type="button" class="btn btn-block ' + (active ? 'btn-primary' : 'btn-outline') + '" style="justify-content:flex-start;text-align:left;margin-bottom:8px;" data-action="uj-ans-pick" data-qid="' + esc(q.id) + '" data-val="' + ltr + '">' +
              '<strong>' + ltr + '.</strong>&nbsp;' + esc(txt) + '</button>';
          }).join('');
        } else if (q) {
          optsHtml = '<textarea class="input" id="ujEssayInp" data-qid="' + esc(q.id) + '" rows="5" placeholder="Ketik jawaban esai Anda...">' + esc(curAns) + '</textarea>';
        }

        return '<div style="display:flex;flex-direction:column;gap:10px;user-select:none;">' +
          '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;">' +
            '<div><div style="font-size:11px;color:var(--text-muted);">Sisa Waktu (Server)</div><div id="ujTimerVal" style="font-size:18px;font-weight:800;" class="tabular">' + esc(fmtRemain(remMs)) + '</div></div>' +
            '<div style="text-align:right;"><div style="font-size:11px;color:var(--text-muted);">Peringatan Layar</div>' + badge(sess.strikes + ' / ' + sess.strikeLimit, sess.strikes > 0 ? 'b-rose' : 'b-emerald') + '</div>' +
          '</div>' +
          (q ? '<div class="card">' +
            '<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px;">Soal ' + (sess.index + 1) + ' dari ' + sess.soal.length + ' &bull; ' + esc(q.tipe) + '</div>' +
            '<p style="font-size:14px;font-weight:600;line-height:1.5;margin-bottom:14px;">' + esc(q.teks_soal) + '</p>' +
            optsHtml +
            '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:14px;">' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="uj-prev"' + (sess.index === 0 ? ' disabled' : '') + '>&larr; Sebelumnya</button>' +
              (sess.index < sess.soal.length - 1
                ? '<button type="button" class="btn btn-primary btn-sm" data-action="uj-next">Berikutnya &rarr;</button>'
                : '<button type="button" class="btn btn-emerald btn-sm" data-action="uj-submit-ask">Kumpulkan</button>') +
            '</div>' +
          '</div>' : '<div class="card">Tidak ada soal aktif.</div>') +
          (sess.confirmSubmit ? '<div class="card" style="border:1px solid var(--emerald-border);"><p style="font-size:12.5px;margin-bottom:10px;"><strong>Kumpulkan ujian sekarang?</strong> Jawaban tidak dapat diubah setelah dikumpulkan.</p><div style="display:flex;gap:8px;"><button type="button" class="btn btn-emerald btn-sm" data-action="uj-submit-go">Ya, Kumpulkan</button><button type="button" class="btn btn-soft btn-sm" data-action="uj-submit-cancel">Batal</button></div></div>' : '') +
        '</div>';
      }

      if (!us.loaded && !us.loading && !us.error) {
        setTimeout(function () { loadExamData(state); }, 0);
      }
      return '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div class="card"><h3 style="font-size:16px;font-weight:800;margin-bottom:4px;">Ujian &amp; Kuis Aktif</h3><p style="font-size:12px;color:var(--text-muted);">Jangan berpindah tab atau keluar layar penuh selama ujian berlangsung.</p></div>' +
        (us.error ? alertBox('error', us.error) : '') +
        (us.schedules.length ? us.schedules.map(function (s) {
          return '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:8px;">' +
              '<div><strong>' + esc(s.judul || s.ujian_id) + '</strong><div style="font-size:11.5px;color:var(--text-muted);" class="tabular">' + esc(s.durasi_menit) + ' menit &bull; Maks peringatan ' + esc(s.batas_peringatan) + 'x</div></div>' +
              badge(s.sudah_mulai ? 'DIBUKA' : 'MENUNGGU', s.sudah_mulai ? 'b-emerald' : 'b-amber') +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:10px;" class="tabular">' + esc(s.mulai_pada) + ' s/d ' + esc(s.selesai_pada) + '</div>' +
            '<button type="button" class="btn btn-primary btn-block btn-sm" data-action="uj-start-open" data-id="' + esc(s.id) + '" data-judul="' + esc(s.judul || '') + '"' + (!s.sudah_mulai ? ' disabled' : '') + '>Mulai dengan PIN</button>' +
          '</div>';
        }).join('') : '<div class="card" style="text-align:center;color:var(--text-muted);font-size:13px;">' + (us.loading ? 'Memuat jadwal ujian...' : 'Belum ada jadwal ujian untuk kelas Anda.') + '</div>') +
      '</div>';
    }
  };

  /* ==================== MODALS ==================== */
  M._modals.uj_exam_form = function () {
    return modalShell('Buat Paket Ujian Baru',
      '<form id="ujExamForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Judul Ujian</label><input class="input" name="judul" required placeholder="PTS Matematika Kelas 7" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Deskripsi</label><input class="input" name="deskripsi" placeholder="Opsional" /></div>' +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Durasi (menit)</label><input class="input" type="number" name="durasi_menit" min="5" max="240" value="60" required /></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Batas Peringatan Layar</label><input class="input" type="number" name="batas_peringatan" min="1" max="10" value="3" required /></div>' +
        '</div>' +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px;font-size:12.5px;">' +
          '<label><input type="checkbox" name="acak_soal" value="1" checked /> Acak Soal</label>' +
          '<label><input type="checkbox" name="acak_opsi" value="1" checked /> Acak Opsi</label>' +
          '<label><input type="checkbox" name="tampilkan_nilai" value="1" /> Tampilkan Nilai</label>' +
        '</div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Paket Ujian</button>' +
      '</form>', 'compact');
  };

  M._modals.uj_soal_form = function (m) {
    return modalShell('Impor / Tambah Soal: ' + (m.judul || ''),
      '<p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Tempel CSV 10 kolom: <code>tipe,teks_soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci_jawaban,bobot,gambar_url</code></p>' +
      '<form id="ujSoalForm" data-id="' + esc(m.ujian_id) + '">' +
        '<div class="field"><textarea class="input" name="csv" rows="8" required placeholder="PG,Hasil 6 x 7 adalah?,36,42,48,54,,B,1,"></textarea></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Daftar Soal</button>' +
      '</form>', 'wide');
  };

  M._modals.uj_jadwal_form = function (m) {
    var kOpts = us.kelasList.length
      ? '<select class="input" name="kelas_id" required>' + us.kelasList.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select>'
      : '<input class="input" name="kelas_id" required placeholder="Contoh: KLS-7A" />';
    var nowStr = new Date().toISOString().slice(0, 16);
    return modalShell('Jadwalkan Ujian: ' + (m.judul || ''),
      '<form id="ujJadwalForm" data-id="' + esc(m.ujian_id) + '">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kelas Target</label>' + kOpts + '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Jenis</label><select class="input" name="jenis"><option value="REGULER">REGULER</option><option value="SUSULAN">SUSULAN</option></select></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">PIN Ujian (min 4 karakter)</label><input class="input" name="pin_ujian" required minlength="4" placeholder="1234" /></div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Mulai</label><input class="input" type="datetime-local" name="mulai_pada" required value="' + esc(nowStr) + '" /></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Selesai</label><input class="input" type="datetime-local" name="selesai_pada" required value="' + esc(nowStr) + '" /></div>' +
        '</div>' +
        '<button type="submit" class="btn btn-emerald btn-block">Buat Jadwal &amp; Kunci PIN</button>' +
      '</form>', 'compact');
  };

  M._modals.uj_unlock_show = function (m) {
    return modalShell('Jadwal Ujian Dibuat',
      alertBox('warn', 'Simpan Kode Buka Kunci Guru ini sekarang (ditampilkan 1x saja). PIN dan kode disimpan dalam bentuk hash di server.') +
      '<div class="field"><label style="font-size:12px;font-weight:700;">Kode Buka Kunci Guru</label><input class="input" readonly value="' + esc(m.kode_unlock_guru || '') + '" style="font-family:monospace;font-size:16px;font-weight:700;" /></div>', 'compact');
  };

  M._modals.uj_start_pin = function (m) {
    return modalShell('Mulai Ujian: ' + (m.judul || ''),
      alertBox('info', 'Saat ujian dimulai, sistem mengaktifkan mode layar penuh dan memantau perpindahan tab, kehilangan fokus, serta pintasan salin/DevTools.') +
      '<form id="ujStartPinForm" data-id="' + esc(m.jadwal_id) + '" data-judul="' + esc(m.judul || '') + '">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Masukkan PIN Ujian dari Pengawas</label><input class="input" name="pin_ujian" required autocomplete="off" placeholder="PIN ujian..." /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Masuk &amp; Mulai Ujian</button>' +
      '</form>', 'compact');
  };

  /* ==================== EVENT HANDLERS (SAFE CHAINING) ==================== */
  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state) {
    if (act.indexOf('uj-') !== 0) {
      if (typeof prevClick === 'function') prevClick(act, el, evt, state, core().API);
      return;
    }
    var api = examApi();
    if (act === 'uj-noop') { evt.stopPropagation(); return; }
    if (act === 'uj-refresh') { loadExamData(state); }
    else if (act === 'uj-tab') {
      us.subTab = el.getAttribute('data-tab') || 'paket';
      if (us.subTab === 'monitor') loadMonitor(us.monitorJadwalId);
      rerender(true);
    } else if (act === 'uj-exam-new') {
      openModal({ kind: 'uj_exam_form' });
    } else if (act === 'uj-soal-open') {
      openModal({ kind: 'uj_soal_form', ujian_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'uj-jadwal-new') {
      openModal({ kind: 'uj_jadwal_form', ujian_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'uj-mon-open') {
      us.monitorJadwalId = el.getAttribute('data-id') || '';
      us.subTab = 'monitor';
      loadMonitor(us.monitorJadwalId);
    } else if (act === 'uj-mon-refresh') {
      var sel = document.getElementById('ujMonJadwal');
      if (sel) us.monitorJadwalId = sel.value;
      loadMonitor(us.monitorJadwalId);
    } else if (act === 'uj-unlock') {
      if (!api) return;
      api.unlockExamSession(el.getAttribute('data-id')).then(function (res) {
        toast((res && res.message) || 'Kunci sesi diperbarui.');
        if (res && res.ok) loadMonitor(us.monitorJadwalId);
      });
    } else if (act === 'uj-start-open') {
      openModal({ kind: 'uj_start_pin', jadwal_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'uj-ans-pick' && us.session) {
      us.session.jawaban[el.getAttribute('data-qid')] = el.getAttribute('data-val');
      scheduleAutosave();
      rerender(true);
    } else if (act === 'uj-prev' && us.session && us.session.index > 0) {
      us.session.index--; rerender(true);
    } else if (act === 'uj-next' && us.session && us.session.index < us.session.soal.length - 1) {
      us.session.index++; rerender(true);
    } else if (act === 'uj-submit-ask' && us.session) {
      us.session.confirmSubmit = true; rerender(true);
    } else if (act === 'uj-submit-cancel' && us.session) {
      us.session.confirmSubmit = false; rerender(true);
    } else if (act === 'uj-submit-go') {
      submitActiveExam();
    } else if (act === 'uj-runner-close') {
      us.session = null;
      loadExamData(state);
    }
  };

  var prevInput = M._handleInput;
  M._handleInput = function (t, state, API) {
    if (t && t.id === 'ujEssayInp' && us.session) {
      us.session.jawaban[t.getAttribute('data-qid')] = t.value;
      scheduleAutosave();
      return;
    }
    if (typeof prevInput === 'function') prevInput(t, state, API);
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('uj') !== 0) {
      if (typeof prevSubmit === 'function') prevSubmit(form, state, API);
      return;
    }
    var api = examApi();
    if (!api) return toast('api.js v8.1 belum terpasang.');
    var fd = new FormData(form);
    if (fid === 'ujExamForm') {
      api.saveExam({
        judul: String(fd.get('judul') || '').trim(),
        deskripsi: String(fd.get('deskripsi') || '').trim(),
        durasi_menit: Number(fd.get('durasi_menit')) || 60,
        batas_peringatan: Number(fd.get('batas_peringatan')) || 3,
        acak_soal: !!fd.get('acak_soal'),
        acak_opsi: !!fd.get('acak_opsi'),
        tampilkan_nilai: !!fd.get('tampilkan_nilai')
      }).then(function (res) {
        toast(res && res.ok ? 'Paket ujian dibuat.' : ((res && res.message) || 'Gagal membuat ujian.'));
        if (res && res.ok) { closeModal(); loadExamData(state); }
      });
    } else if (fid === 'ujSoalForm') {
      var qs = parseQuestionsCsv(fd.get('csv'));
      if (!qs.length) return toast('Format CSV tidak berisi soal yang valid.');
      api.saveExamQuestions({ ujian_id: form.getAttribute('data-id'), questions: qs }).then(function (res) {
        toast(res && res.ok ? (res.saved + ' soal berhasil disimpan.') : ((res && res.message) || 'Gagal menyimpan soal.'));
        if (res && res.ok) closeModal();
      });
    } else if (fid === 'ujJadwalForm') {
      api.createExamSchedule({
        ujian_id: form.getAttribute('data-id'),
        kelas_id: String(fd.get('kelas_id') || '').trim(),
        jenis: String(fd.get('jenis') || 'REGULER'),
        pin_ujian: String(fd.get('pin_ujian') || '').trim(),
        mulai_pada: String(fd.get('mulai_pada') || '') + ':00+07:00',
        selesai_pada: String(fd.get('selesai_pada') || '') + ':00+07:00'
      }).then(function (res) {
        if (res && res.ok) {
          loadExamData(state);
          openModal({ kind: 'uj_unlock_show', kode_unlock_guru: res.kode_unlock_guru });
        } else toast((res && res.message) || 'Gagal membuat jadwal.');
      });
    } else if (fid === 'ujStartPinForm') {
      var jid = form.getAttribute('data-id');
      var judul = form.getAttribute('data-judul') || 'Ujian';
      api.startExamSession({
        jadwal_id: jid,
        pin_ujian: String(fd.get('pin_ujian') || '').trim(),
        device_fingerprint: getDeviceFingerprint()
      }).then(function (res) {
        if (!res || !res.ok) {
          toast((res && res.message) || 'PIN tidak valid atau jadwal tertutup.');
          return;
        }
        closeModal();
        var serverNow = new Date(res.server_now_iso).getTime();
        var offset = isNaN(serverNow) ? 0 : (serverNow - Date.now());
        us.session = {
          sesi_id: res.sesi_id, judul: judul,
          soal: Array.isArray(res.soal) ? res.soal : [],
          jawaban: res.jawaban || {},
          index: 0,
          deadlineMs: new Date(res.wajib_selesai_pada).getTime(),
          serverOffsetMs: offset,
          strikes: Number(res.jumlah_peringatan || 0),
          strikeLimit: Number(res.batas_peringatan || 3),
          status: 'BERLANGSUNG',
          resultMsg: '',
          confirmSubmit: false
        };
        state.examLock = true;
        try {
          if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
        } catch (e) {}
        startRunnerTimer();
        rerender(true);
      });
    }
  };
})();