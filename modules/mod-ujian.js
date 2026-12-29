/**
 * mod-ujian.js — Bank Soal, Ujian & Pemantau Layar Anti-Curang (v8.2)
 */
(function () {
  'use strict';
  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};
  M._resets = M._resets || [];
  if (!M._resetAll) M._resetAll = function () { M._resets.forEach(function (f) { try { f(); } catch (e) {} }); };

  function core() { return window.LMS_CORE || {}; }
  function examApi() { return window.LMS_API || null; }
  function esc(v) { return typeof core().escapeHTML === 'function' ? core().escapeHTML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function toast(m) { if (typeof core().showToast === 'function') core().showToast(m); }
  function rerender(i) { if (typeof core().render === 'function') core().render(i ? { instant: true } : undefined); }
  function openModal(o) { core().state.modal = o; if (typeof core().renderModal === 'function') core().renderModal(); }
  function closeModal() { if (typeof core().closeModalAnimated === 'function') core().closeModalAnimated(); }
  function lockSubmit(form, busy) { var b = form && form.querySelector('button[type="submit"]'); if (b) { b.disabled = !!busy; b.classList.toggle('is-loading', !!busy); } }
  function alertBox(k, m) { return '<div class="alert-box is-' + k + '" style="margin-bottom:12px;"><div>' + esc(m) + '</div></div>'; }
  function badge(t, c) { return '<span class="badge ' + c + '">' + esc(t) + '</span>'; }
  function modalShell(title, body, w) {
    return '<div class="modal-root" data-backdrop="1"><div class="modal-sheet ' + (w || '') + '"><div class="sheet-handle-zone"><div class="sheet-handle"></div></div>' +
      '<div class="m-head"><div><div class="m-title">' + esc(title) + '</div></div><button type="button" class="m-close" data-action="modal-close">&times;</button></div>' +
      '<div class="m-body">' + body + '</div></div></div>';
  }

  function nowWibLocalInput() {
    var d = new Date(Date.now() + (new Date().getTimezoneOffset() * 60000) + (7 * 3600000));
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function getDeviceFingerprint() {
    try {
      var key = 'lms_device_fp_v81', fp = window.localStorage.getItem(key);
      if (!fp) { fp = (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0) + '|' + Math.random().toString(36).slice(2, 12); window.localStorage.setItem(key, fp); }
      return fp;
    } catch (e) { return (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0); }
  }

  function parseQuestionsCsv(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return [];
    var delim = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
    function splitLine(line) {
      var out = [], cur = '', inQ = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
        else if (ch === delim && !inQ) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim()); return out;
    }
    var first = splitLine(lines[0]).map(function (h) { return h.toLowerCase(); });
    var startIdx = (first[0] === 'tipe' || first[1] === 'teks_soal') ? 1 : 0;
    var items = [];
    for (var i = startIdx; i < lines.length; i++) {
      var c = splitLine(lines[i]);
      if (!c[1]) continue;
      items.push({ tipe: String(c[0] || 'PG').toUpperCase(), teks_soal: c[1] || '', opsi_a: c[2] || '', opsi_b: c[3] || '', opsi_c: c[4] || '', opsi_d: c[5] || '', opsi_e: c[6] || '', kunci_jawaban: String(c[7] || '').toUpperCase(), bobot: Number(c[8]) || 1, gambar_url: c[9] || '' });
    }
    return items;
  }

  function fmtRemain(ms) {
    var sec = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
  }

  function initUs() {
    return {
      loading: false, loaded: false, error: '', exams: [], schedules: [], kelasList: [],
      subTab: 'paket', monitorJadwalId: '', monitorItems: [], monitorLoading: false,
      session: null, timerHandle: null, saveTimer: null, lastViolationMs: 0
    };
  }
  var us = initUs();
  var listenersBound = false;
  M._resets.push(function () {
    if (us.timerHandle) clearInterval(us.timerHandle);
    if (us.saveTimer) clearTimeout(us.saveTimer);
    us = initUs();
    if (core().state) core().state.examLock = false;
  });

  function loadExamData(state) {
    var api = examApi();
    if (!api || typeof api.getExamList !== 'function') { us.error = 'api.js belum mendukung modul ujian.'; rerender(true); return; }
    if (us.loading) return;
    us.loading = true; us.error = '';
    api.getExamList().then(function (r) {
      us.loading = false;
      if (r && r.ok) {
        us.exams = r.exams || []; us.schedules = r.schedules || []; us.loaded = true;
        if (!us.monitorJadwalId && us.schedules.length) us.monitorJadwalId = us.schedules[0].id;
      } else us.error = (r && r.message) || 'Gagal memuat ujian.';
      rerender(true);
    });
    if (state.auth && state.auth.user && String(state.auth.user.peran).toUpperCase() === 'ADMIN' && typeof api.getMasterOverview === 'function') {
      api.getMasterOverview('').then(function (ov) { if (ov && ov.ok && Array.isArray(ov.kelas)) us.kelasList = ov.kelas; });
    }
  }

  function loadMonitor(jadwalId) {
    var api = examApi();
    if (!api) return;
    us.monitorLoading = true;
    api.getExamMonitor(jadwalId || '').then(function (r) {
      us.monitorLoading = false;
      if (r && r.ok) us.monitorItems = r.items || []; else toast((r && r.message) || 'Gagal memuat pemantauan.');
      rerender(true);
    });
  }

  function reportViolation(jenis, detail) {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;
    var now = Date.now();
    if (now - us.lastViolationMs < 1500) return;
    us.lastViolationMs = now;
    examApi().reportExamViolation({ sesi_id: sess.sesi_id, jenis: jenis, detail: String(detail || '').slice(0, 120) }).then(function (r) {
      if (!us.session || us.session.sesi_id !== sess.sesi_id) return;
      if (r && r.code === 'SUBMITTED') {
        finishLocalExam('TERKUNCI_CURANG', 'Ujian otomatis dikunci karena batas peringatan tercapai.', r.tampilkan_nilai ? r.nilai_akhir : null);
      } else if (r && r.code === 'SESSION_CLOSED') {
        finishLocalExam(r.status || 'SELESAI', 'Sesi ujian telah ditutup oleh server.');
      } else if (r && r.ok) {
        us.session.strikes = Number(r.jumlah_peringatan || us.session.strikes + 1);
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
      examApi().saveExamAnswer({ sesi_id: sess.sesi_id, jawaban: sess.jawaban }).then(function (r) {
        if (r && (r.code === 'SUBMITTED' || r.code === 'SESSION_CLOSED')) finishLocalExam('SELESAI', 'Waktu ujian berakhir dan jawaban dikumpulkan.');
      });
    }, 1000);
  }

  function finishLocalExam(status, msg, nilai) {
    if (us.timerHandle) { clearInterval(us.timerHandle); us.timerHandle = null; }
    if (us.saveTimer) { clearTimeout(us.saveTimer); us.saveTimer = null; }
    if (core().state) core().state.examLock = false;
    if (us.session) { us.session.status = status; us.session.resultMsg = msg; us.session.finalScore = nilai; }
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    rerender(true);
  }

  function submitActiveExam() {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;
    examApi().submitExamSession({ sesi_id: sess.sesi_id, jawaban: sess.jawaban }).then(function (r) {
      if (r && r.ok) finishLocalExam('SELESAI', 'Jawaban berhasil dikumpulkan dan tersimpan di server.', r.tampilkan_nilai ? r.nilai_akhir : null);
      else toast((r && r.message) || 'Gagal mengumpulkan ujian.');
    });
  }

  function bindAntiCheatListeners() {
    if (listenersBound) return;
    listenersBound = true;
    document.addEventListener('visibilitychange', function () { if (document.hidden && us.session && us.session.status === 'BERLANGSUNG') reportViolation('PINDAH_TAB', 'Tab browser tidak aktif'); });
    window.addEventListener('blur', function () { if (us.session && us.session.status === 'BERLANGSUNG') reportViolation('KELUAR_JENDELA', 'Fokus jendela hilang'); });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && us.session && us.session.status === 'BERLANGSUNG') reportViolation('KELUAR_FULLSCREEN', 'Keluar dari layar penuh'); });
    ['copy', 'paste', 'contextmenu'].forEach(function (ev) {
      document.addEventListener(ev, function (e) { if (us.session && us.session.status === 'BERLANGSUNG') { e.preventDefault(); reportViolation(ev.toUpperCase(), 'Aksi ' + ev + ' dicegah'); } });
    });
    document.addEventListener('keydown', function (e) {
      if (!us.session || us.session.status !== 'BERLANGSUNG') return;
      var k = String(e.key || '').toUpperCase();
      if (k === 'F12' || (e.ctrlKey && e.shiftKey && (k === 'I' || k === 'J' || k === 'C')) || (e.ctrlKey && (k === 'U' || k === 'C' || k === 'V'))) {
        e.preventDefault(); reportViolation('SHORTCUT_DILARANG', 'Pintasan dilarang: ' + k);
      }
    });
  }

  function startRunnerTimer() {
    if (us.timerHandle) clearInterval(us.timerHandle);
    us.timerHandle = setInterval(function () {
      var sess = us.session;
      if (!sess || sess.status !== 'BERLANGSUNG') { clearInterval(us.timerHandle); us.timerHandle = null; return; }
      var rem = sess.deadlineMs - (Date.now() + sess.serverOffsetMs);
      var el = document.getElementById('ujTimerVal');
      if (el) el.textContent = fmtRemain(rem);
      if (rem <= 0) submitActiveExam();
    }, 1000);
  }

  M.ujian = {
    onEnter: function (s) { loadExamData(s); },
    render: function (s) {
      if (!us.loaded && !us.loading && !us.error) setTimeout(function () { loadExamData(s); }, 0);
      var tab = us.subTab, exMap = {}, body = '';
      us.exams.forEach(function (ex) { exMap[ex.id] = ex.judul; });

      if (tab === 'paket') {
        body = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h3 style="font-size:15px;font-weight:800;">Daftar Paket Ujian</h3><button type="button" class="btn btn-primary btn-xs" data-action="uj-exam-new">+ Buat Paket Ujian</button></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>Judul Ujian</th><th>Durasi</th><th>Strike</th><th>Acak / Tampil Nilai</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (us.exams.length ? us.exams.map(function (ex) {
            return '<tr><td><strong>' + esc(ex.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(ex.id) + (ex.deskripsi ? ' &bull; ' + esc(ex.deskripsi) : '') + '</div></td><td class="tabular">' + esc(ex.durasi_menit) + ' mnt</td><td class="tabular">' + esc(ex.batas_peringatan) + 'x</td><td>' + esc(ex.acak_soal) + ' / ' + esc(ex.acak_opsi) + ' / ' + esc(ex.tampilkan_nilai) + '</td><td style="text-align:right;white-space:nowrap;">' +
              '<button type="button" class="btn btn-soft btn-xs" data-action="uj-exam-edit" data-id="' + esc(ex.id) + '">Edit</button> ' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="uj-soal-open" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">Kelola Soal</button> ' +
              '<button type="button" class="btn btn-emerald btn-xs" data-action="uj-jadwal-new" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">+ Jadwal</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">' + (us.loading ? 'Memuat...' : 'Belum ada paket ujian.') + '</td></tr>') + '</tbody></table></div></div>';
      } else if (tab === 'jadwal') {
        body = '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:12px;">Jadwal Ujian Aktif</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Ujian</th><th>Kelas</th><th>Waktu</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (us.schedules.length ? us.schedules.map(function (sc) {
            return '<tr><td><strong>' + esc(exMap[sc.ujian_id] || sc.ujian_id) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(sc.id) + ' &bull; ' + esc(sc.jenis) + '</div></td><td>' + esc(sc.kelas_id) + '</td><td class="tabular" style="font-size:12px;">' + esc(sc.mulai_pada) + '<br/>s/d ' + esc(sc.selesai_pada) + '</td><td>' + badge(sc.status, sc.status === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td><td style="text-align:right;"><button type="button" class="btn btn-primary btn-xs" data-action="uj-mon-open" data-id="' + esc(sc.id) + '">Pantau</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;">Belum ada jadwal.</td></tr>') + '</tbody></table></div></div>';
      } else {
        body = '<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;"><select class="input" id="ujMonJadwal" style="min-width:220px;width:auto;"><option value="">Semua Jadwal Saya</option>' +
          us.schedules.map(function (sc) { return '<option value="' + esc(sc.id) + '"' + (us.monitorJadwalId === sc.id ? ' selected' : '') + '>' + esc((exMap[sc.ujian_id] || sc.ujian_id) + ' (' + sc.kelas_id + ')') + '</option>'; }).join('') +
          '</select><button type="button" class="btn btn-primary btn-sm" data-action="uj-mon-refresh">Muat Pemantauan</button></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>Siswa</th><th>Status</th><th>Strike</th><th>Nilai PG / Akhir</th><th>Log Terakhir</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (us.monitorItems.length ? us.monitorItems.map(function (it) {
            var stCls = it.status === 'SELESAI' ? 'b-emerald' : (it.status === 'TERKUNCI_CURANG' ? 'b-rose' : 'b-amber');
            var logs = it.log_pelanggaran || [], lastLog = logs.length ? (logs[logs.length - 1].jenis + ' — ' + (logs[logs.length - 1].detail || '')) : '-';
            return '<tr><td><strong>' + esc(it.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(it.id) + '</div></td><td>' + badge(it.status, stCls) + '</td><td class="tabular"><strong>' + esc(it.jumlah_peringatan) + 'x</strong></td><td class="tabular">' + esc(it.nilai_pg) + ' / <strong>' + esc(it.nilai_akhir) + '</strong></td><td style="font-size:12px;color:var(--text-muted);">' + esc(lastLog) + '</td><td style="text-align:right;white-space:nowrap;">' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="uj-grade-open" data-id="' + esc(it.id) + '" data-nama="' + esc(it.nama_siswa) + '" data-esai="' + esc(it.nilai_esai || 0) + '">Nilai Esai</button> ' +
              (it.status === 'TERKUNCI_CURANG' || it.status === 'BERLANGSUNG' ? '<button type="button" class="btn btn-amber btn-xs" data-action="uj-unlock" data-id="' + esc(it.id) + '">Buka Kunci</button>' : '') + '</td></tr>';
          }).join('') : '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted);">' + (us.monitorLoading ? 'Memuat...' : 'Belum ada sesi peserta.') + '</td></tr>') + '</tbody></table></div></div>';
      }

      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Bank Soal &amp; Ujian</h1><p class="page-sub">Acak soal/opsi aman, timer otoritatif server, &amp; pemantau anti-curang terverifikasi.</p></div><button type="button" class="btn btn-outline btn-sm" data-action="uj-refresh">Muat Ulang</button></div>' +
        (us.error ? alertBox('error', us.error) : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-sm ' + (tab === 'paket' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="paket">Paket &amp; Soal</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'jadwal' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="jadwal">Jadwal &amp; PIN</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'monitor' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="monitor">Monitor Anti-Curang</button></div>' + body + '</div>';
    },

    renderMobile: function (state) {
      bindAntiCheatListeners();
      var sess = us.session;
      if (sess) {
        if (sess.status !== 'BERLANGSUNG') {
          var isLocked = sess.status === 'TERKUNCI_CURANG';
          return '<div class="card" style="text-align:center;padding:24px 18px;"><h3 style="font-size:17px;font-weight:800;margin-bottom:8px;color:' + (isLocked ? 'var(--rose)' : 'var(--emerald)') + ';">' + (isLocked ? 'Sesi Ujian Dikunci' : 'Ujian Selesai') + '</h3>' +
            '<p style="font-size:13px;color:var(--text-muted);margin-bottom:10px;">' + esc(sess.resultMsg || '') + '</p>' +
            (sess.finalScore != null ? '<div style="font-size:26px;font-weight:800;color:var(--primary);margin-bottom:14px;" class="tabular">Nilai: ' + esc(sess.finalScore) + '</div>' : '') +
            '<button type="button" class="btn btn-primary btn-sm" data-action="uj-runner-close">Kembali ke Daftar Ujian</button></div>';
        }
        var q = sess.soal[sess.index] || null, curAns = q ? (sess.jawaban[q.id] || '') : '', remMs = sess.deadlineMs - (Date.now() + sess.serverOffsetMs), optsHtml = '';
        if (q && String(q.tipe).toUpperCase() === 'PG') {
          var visualLetters = ['A', 'B', 'C', 'D', 'E'];
          var opsiList = Array.isArray(q.opsi) ? q.opsi : visualLetters.map(function (k) { return { key: k, text: q['opsi_' + k.toLowerCase()] }; }).filter(function (o) { return !!o.text; });
          optsHtml = opsiList.map(function (opt, idx) {
            var active = curAns === opt.key;
            return '<button type="button" class="btn btn-block ' + (active ? 'btn-primary' : 'btn-outline') + '" style="justify-content:flex-start;text-align:left;margin-bottom:8px;white-space:normal;line-height:1.35;" data-action="uj-ans-pick" data-qid="' + esc(q.id) + '" data-val="' + esc(opt.key) + '"><strong>' + (visualLetters[idx] || opt.key) + '.</strong>&nbsp;' + esc(opt.text) + '</button>';
          }).join('');
        } else if (q) {
          optsHtml = '<textarea class="input" id="ujEssayInp" data-qid="' + esc(q.id) + '" rows="5" placeholder="Ketik jawaban esai Anda...">' + esc(curAns) + '</textarea>';
        }
        return '<div style="display:flex;flex-direction:column;gap:10px;user-select:none;">' +
          '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;"><div><div style="font-size:11px;color:var(--text-muted);">Sisa Waktu</div><div id="ujTimerVal" style="font-size:18px;font-weight:800;" class="tabular">' + esc(fmtRemain(remMs)) + '</div></div><div style="text-align:right;"><div style="font-size:11px;color:var(--text-muted);">Peringatan</div>' + badge(sess.strikes + ' / ' + sess.strikeLimit, sess.strikes > 0 ? 'b-rose' : 'b-emerald') + '</div></div>' +
          (q ? '<div class="card"><div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px;">Soal ' + (sess.index + 1) + ' / ' + sess.soal.length + ' &bull; ' + esc(q.tipe) + '</div><p style="font-size:14px;font-weight:600;line-height:1.5;margin-bottom:14px;">' + esc(q.teks_soal) + '</p>' + optsHtml +
            '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:14px;"><button type="button" class="btn btn-outline btn-sm" data-action="uj-prev"' + (sess.index === 0 ? ' disabled' : '') + '>&larr; Sebelumnya</button>' +
            (sess.index < sess.soal.length - 1 ? '<button type="button" class="btn btn-primary btn-sm" data-action="uj-next">Berikutnya &rarr;</button>' : '<button type="button" class="btn btn-emerald btn-sm" data-action="uj-submit-ask">Kumpulkan</button>') + '</div></div>' : '<div class="card">Tidak ada soal.</div>') +
          (sess.confirmSubmit ? '<div class="card" style="border:1px solid var(--emerald-border);"><p style="font-size:12.5px;margin-bottom:10px;"><strong>Kumpulkan ujian sekarang?</strong></p><div style="display:flex;gap:8px;"><button type="button" class="btn btn-emerald btn-sm" data-action="uj-submit-go">Ya, Kumpulkan</button><button type="button" class="btn btn-soft btn-sm" data-action="uj-submit-cancel">Batal</button></div></div>' : '') + '</div>';
      }
      if (!us.loaded && !us.loading && !us.error) setTimeout(function () { loadExamData(state); }, 0);
      return '<div style="display:flex;flex-direction:column;gap:12px;"><div class="card"><h3 style="font-size:16px;font-weight:800;margin-bottom:4px;">Ujian &amp; Kuis Aktif</h3><p style="font-size:12px;color:var(--text-muted);">Jangan berpindah tab atau keluar layar penuh selama ujian.</p></div>' +
        (us.error ? alertBox('error', us.error) : '') +
        (us.schedules.length ? us.schedules.map(function (sc) {
          var closed = sc.status_sesi === 'SELESAI' || sc.status_sesi === 'TERKUNCI_CURANG';
          return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:8px;"><div><strong>' + esc(sc.judul || sc.ujian_id) + '</strong><div style="font-size:11.5px;color:var(--text-muted);" class="tabular">' + esc(sc.durasi_menit) + ' mnt &bull; Maks strike ' + esc(sc.batas_peringatan) + 'x</div></div>' +
            badge(closed ? sc.status_sesi : (sc.sudah_mulai ? 'DIBUKA' : 'MENUNGGU'), closed ? 'b-muted' : (sc.sudah_mulai ? 'b-emerald' : 'b-amber')) + '</div>' +
            (closed && sc.tampilkan_nilai && sc.nilai_akhir != null ? '<div style="font-size:13px;font-weight:800;color:var(--primary);margin-bottom:8px;" class="tabular">Nilai Akhir: ' + esc(sc.nilai_akhir) + '</div>' : '') +
            '<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:10px;" class="tabular">' + esc(sc.mulai_pada) + ' s/d ' + esc(sc.selesai_pada) + '</div>' +
            (closed ? '' : '<button type="button" class="btn btn-primary btn-block btn-sm" data-action="uj-start-open" data-id="' + esc(sc.id) + '" data-judul="' + esc(sc.judul || '') + '"' + (!sc.sudah_mulai ? ' disabled' : '') + '>' + (sc.status_sesi === 'BERLANGSUNG' ? 'Lanjutkan Ujian' : 'Mulai dengan PIN') + '</button>') + '</div>';
        }).join('') : '<div class="card" style="text-align:center;color:var(--text-muted);font-size:13px;">' + (us.loading ? 'Memuat...' : 'Belum ada jadwal ujian.') + '</div>') + '</div>';
    }
  };

  /* ==================== MODALS ==================== */
  M._modals.uj_exam_form = function (m) {
    var ex = m.exam || null;
    return modalShell(ex ? 'Edit Paket Ujian' : 'Buat Paket Ujian Baru', '<form id="ujExamForm" data-id="' + esc(ex ? ex.id : '') + '">' +
      '<div class="field"><label class="label">Judul Ujian</label><input class="input" name="judul" required value="' + esc(ex ? ex.judul : '') + '" /></div>' +
      '<div class="field"><label class="label">Deskripsi</label><input class="input" name="deskripsi" value="' + esc(ex ? ex.deskripsi : '') + '" /></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Durasi (menit)</label><input class="input" type="number" name="durasi_menit" min="5" max="240" value="' + esc(ex ? ex.durasi_menit : 60) + '" required /></div><div class="field"><label class="label">Batas Peringatan</label><input class="input" type="number" name="batas_peringatan" min="1" max="10" value="' + esc(ex ? ex.batas_peringatan : 3) + '" required /></div></div>' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px;font-size:12.5px;">' +
        '<label><input type="checkbox" name="acak_soal" value="1"' + (!ex || ex.acak_soal === 'YA' ? ' checked' : '') + ' /> Acak Soal</label>' +
        '<label><input type="checkbox" name="acak_opsi" value="1"' + (!ex || ex.acak_opsi === 'YA' ? ' checked' : '') + ' /> Acak Opsi</label>' +
        '<label><input type="checkbox" name="tampilkan_nilai" value="1"' + (ex && ex.tampilkan_nilai === 'YA' ? ' checked' : '') + ' /> Tampilkan Nilai</label></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Paket Ujian</button></form>', 'compact');
  };

  M._modals.uj_soal_form = function (m) {
    var qs = Array.isArray(m.questions) ? m.questions : [];
    return modalShell('Kelola Soal: ' + (m.judul || ''),
      '<div style="margin-bottom:14px;"><strong>Daftar Soal Aktif (' + qs.length + ')</strong>' +
      (qs.length ? '<div class="table-wrap" style="margin-top:6px;max-height:200px;overflow-y:auto;"><table class="data-table"><tbody>' + qs.map(function (q, i) {
        return '<tr><td class="tabular">' + (i + 1) + '</td><td><strong>' + esc(q.tipe) + '</strong>: ' + esc(String(q.teks_soal || '').slice(0, 80)) + ' <span style="color:var(--text-muted);">(Kunci: ' + esc(q.kunci_jawaban || '-') + ')</span></td><td style="text-align:right;"><button type="button" class="btn btn-rose btn-xs" data-action="uj-soal-del" data-id="' + esc(q.id) + '" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">Hapus</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<p style="font-size:12px;color:var(--text-muted);margin-top:4px;">Belum ada soal.</p>') + '</div>' +
      '<p style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">Tambah via CSV (<code>,</code> / <code>;</code>): <code>tipe,teks_soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci_jawaban,bobot,gambar_url</code></p>' +
      '<form id="ujSoalForm" data-id="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul || '') + '"><div class="field"><textarea class="input" name="csv" rows="6" required placeholder="PG,Hasil 6 x 7 adalah?,36,42,48,54,,B,1,"></textarea></div><button type="submit" class="btn btn-primary btn-block">Tambahkan Daftar Soal</button></form>', 'wide');
  };

  M._modals.uj_jadwal_form = function (m) {
    var kOpts = us.kelasList.length ? '<select class="input" name="kelas_id" required>' + us.kelasList.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select>' : '<input class="input" name="kelas_id" required placeholder="Contoh: KLS-7A" />';
    var wibNow = nowWibLocalInput();
    return modalShell('Jadwalkan Ujian: ' + (m.judul || ''), '<form id="ujJadwalForm" data-id="' + esc(m.ujian_id) + '">' +
      '<div class="field"><label class="label">Kelas Target</label>' + kOpts + '</div>' +
      '<div class="grid-2"><div class="field"><label class="label">Jenis</label><select class="input" name="jenis"><option value="REGULER">REGULER</option><option value="SUSULAN">SUSULAN</option></select></div><div class="field"><label class="label">PIN Ujian (min 4 karakter)</label><input class="input" name="pin_ujian" required minlength="4" /></div></div>' +
      '<div class="field"><label class="label">Target Siswa IDs (opsional, khusus SUSULAN, pisahkan koma)</label><input class="input" name="target_siswa_ids" placeholder="Kosongkan untuk seluruh kelas" /></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai (WIB)</label><input class="input" type="datetime-local" name="mulai_pada" required value="' + esc(wibNow) + '" /></div><div class="field"><label class="label">Selesai (WIB)</label><input class="input" type="datetime-local" name="selesai_pada" required value="' + esc(wibNow) + '" /></div></div>' +
      '<button type="submit" class="btn btn-emerald btn-block">Buat Jadwal &amp; Kunci PIN</button></form>', 'compact');
  };

  M._modals.uj_unlock_show = function (m) {
    return modalShell('Jadwal Ujian Dibuat', alertBox('warn', 'Simpan Kode Buka Kunci Guru ini sekarang (ditampilkan 1x).') + '<div class="field"><label class="label">Kode Buka Kunci Guru</label><div class="wa-secret-box">' + esc(m.kode_unlock_guru || '') + '</div></div>', 'compact');
  };

  M._modals.uj_grade_form = function (m) {
    return modalShell('Nilai Esai: ' + (m.nama || ''), '<form id="ujGradeForm" data-id="' + esc(m.sesi_id) + '"><div class="field"><label class="label">Nilai Esai (0-100)</label><input class="input" type="number" min="0" max="100" name="nilai_esai" required value="' + esc(m.nilai_esai || 0) + '" /></div><button type="submit" class="btn btn-primary btn-block">Simpan Nilai Esai</button></form>', 'compact');
  };

  M._modals.uj_start_pin = function (m) {
    return modalShell('Mulai Ujian: ' + (m.judul || ''), alertBox('info', 'Mode layar penuh & pemantau perpindahan tab aktif selama ujian.') +
      '<form id="ujStartPinForm" data-id="' + esc(m.jadwal_id) + '" data-judul="' + esc(m.judul || '') + '"><div class="field"><label class="label">PIN Ujian</label><input class="input" name="pin_ujian" required autocomplete="off" /></div><button type="submit" class="btn btn-primary btn-block">Masuk &amp; Mulai Ujian</button></form>', 'compact');
  };

  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('uj-') !== 0) { if (typeof prevClick === 'function') prevClick(act, el, evt, state, API || core().API); return; }
    var api = examApi();
    if (act === 'uj-refresh') loadExamData(state);
    else if (act === 'uj-tab') { us.subTab = el.getAttribute('data-tab') || 'paket'; if (us.subTab === 'monitor') loadMonitor(us.monitorJadwalId); rerender(true); }
    else if (act === 'uj-exam-new') openModal({ kind: 'uj_exam_form', exam: null });
    else if (act === 'uj-exam-edit') {
      var ex = us.exams.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (ex) openModal({ kind: 'uj_exam_form', exam: ex });
    } else if (act === 'uj-soal-open') {
      var uid = el.getAttribute('data-id'), jdl = el.getAttribute('data-judul');
      api.getExamQuestions(uid).then(function (r) { openModal({ kind: 'uj_soal_form', ujian_id: uid, judul: jdl, questions: (r && r.items) || [] }); });
    } else if (act === 'uj-soal-del') {
      var suid = el.getAttribute('data-uid'), sjdl = el.getAttribute('data-judul');
      api.deleteExamQuestion(el.getAttribute('data-id')).then(function (r) {
        toast((r && r.message) || 'Soal dihapus.');
        api.getExamQuestions(suid).then(function (qRes) { openModal({ kind: 'uj_soal_form', ujian_id: suid, judul: sjdl, questions: (qRes && qRes.items) || [] }); });
      });
    } else if (act === 'uj-jadwal-new') openModal({ kind: 'uj_jadwal_form', ujian_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'uj-mon-open') { us.monitorJadwalId = el.getAttribute('data-id') || ''; us.subTab = 'monitor'; loadMonitor(us.monitorJadwalId); }
    else if (act === 'uj-mon-refresh') { var sel = document.getElementById('ujMonJadwal'); if (sel) us.monitorJadwalId = sel.value; loadMonitor(us.monitorJadwalId); }
    else if (act === 'uj-grade-open') openModal({ kind: 'uj_grade_form', sesi_id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama'), nilai_esai: el.getAttribute('data-esai') });
    else if (act === 'uj-unlock') {
      api.unlockExamSession(el.getAttribute('data-id'), '').then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadMonitor(us.monitorJadwalId); });
    } else if (act === 'uj-start-open') openModal({ kind: 'uj_start_pin', jadwal_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'uj-ans-pick' && us.session) { us.session.jawaban[el.getAttribute('data-qid')] = el.getAttribute('data-val'); scheduleAutosave(); rerender(true); }
    else if (act === 'uj-prev' && us.session && us.session.index > 0) { us.session.index--; rerender(true); }
    else if (act === 'uj-next' && us.session && us.session.index < us.session.soal.length - 1) { us.session.index++; rerender(true); }
    else if (act === 'uj-submit-ask' && us.session) { us.session.confirmSubmit = true; rerender(true); }
    else if (act === 'uj-submit-cancel' && us.session) { us.session.confirmSubmit = false; rerender(true); }
    else if (act === 'uj-submit-go') submitActiveExam();
    else if (act === 'uj-runner-close') { us.session = null; loadExamData(state); }
  };

  var prevInput = M._handleInput;
  M._handleInput = function (t, s, A) {
    if (t && t.id === 'ujEssayInp' && us.session) { us.session.jawaban[t.getAttribute('data-qid')] = t.value; scheduleAutosave(); return; }
    if (typeof prevInput === 'function') prevInput(t, s, A);
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('uj') !== 0) { if (typeof prevSubmit === 'function') prevSubmit(form, state, API); return; }
    var api = examApi(), fd = new FormData(form);
    lockSubmit(form, true);
    var done = function () { lockSubmit(form, false); };

    if (fid === 'ujExamForm') {
      api.saveExam({ id: form.getAttribute('data-id') || '', judul: String(fd.get('judul') || '').trim(), deskripsi: String(fd.get('deskripsi') || '').trim(), durasi_menit: Number(fd.get('durasi_menit')) || 60, batas_peringatan: Number(fd.get('batas_peringatan')) || 3, acak_soal: !!fd.get('acak_soal'), acak_opsi: !!fd.get('acak_opsi'), tampilkan_nilai: !!fd.get('tampilkan_nilai') }).then(function (r) {
        done(); toast(r && r.ok ? 'Paket ujian tersimpan.' : ((r && r.message) || 'Gagal.')); if (r && r.ok) { closeModal(); loadExamData(state); }
      });
    } else if (fid === 'ujSoalForm') {
      var qs = parseQuestionsCsv(fd.get('csv')), uid = form.getAttribute('data-id'), jdl = form.getAttribute('data-judul');
      if (!qs.length) { done(); return toast('CSV tidak valid.'); }
      api.saveExamQuestions({ ujian_id: uid, questions: qs }).then(function (r) {
        done(); toast(r && r.ok ? (r.saved + ' soal disimpan.') : ((r && r.message) || 'Gagal.'));
        if (r && r.ok) api.getExamQuestions(uid).then(function (qRes) { openModal({ kind: 'uj_soal_form', ujian_id: uid, judul: jdl, questions: (qRes && qRes.items) || [] }); });
      });
    } else if (fid === 'ujJadwalForm') {
      api.createExamSchedule({ ujian_id: form.getAttribute('data-id'), kelas_id: String(fd.get('kelas_id') || '').trim(), jenis: String(fd.get('jenis') || 'REGULER'), target_siswa_ids: String(fd.get('target_siswa_ids') || '').trim(), pin_ujian: String(fd.get('pin_ujian') || '').trim(), mulai_pada: String(fd.get('mulai_pada') || '') + ':00+07:00', selesai_pada: String(fd.get('selesai_pada') || '') + ':00+07:00' }).then(function (r) {
        done();
        if (r && r.ok) { loadExamData(state); openModal({ kind: 'uj_unlock_show', kode_unlock_guru: r.kode_unlock_guru }); } else toast((r && r.message) || 'Gagal.');
      });
    } else if (fid === 'ujGradeForm') {
      api.gradeExamEssay(form.getAttribute('data-id'), Number(fd.get('nilai_esai')) || 0).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMonitor(us.monitorJadwalId); } });
    } else if (fid === 'ujStartPinForm') {
      var jid = form.getAttribute('data-id'), judul = form.getAttribute('data-judul') || 'Ujian';
      api.startExamSession({ jadwal_id: jid, pin_ujian: String(fd.get('pin_ujian') || '').trim(), device_fingerprint: getDeviceFingerprint() }).then(function (r) {
        done();
        if (!r || !r.ok) return toast((r && r.message) || 'PIN salah.');
        closeModal();
        var sNow = new Date(r.server_now_iso).getTime();
        us.session = { sesi_id: r.sesi_id, judul: judul, soal: r.soal || [], jawaban: r.jawaban || {}, index: 0, deadlineMs: new Date(r.wajib_selesai_pada).getTime(), serverOffsetMs: isNaN(sNow) ? 0 : (sNow - Date.now()), strikes: Number(r.jumlah_peringatan || 0), strikeLimit: Number(r.batas_peringatan || 3), status: 'BERLANGSUNG', resultMsg: '', confirmSubmit: false };
        state.examLock = true;
        try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); } catch (e) {}
        startRunnerTimer(); rerender(true);
      });
    }
  };
})();
