/**
 * mod-akademik-pesan.js — Modul Absensi & Izin, Materi/Tugas/Nilai, Pesan/Notifikasi & Asisten Modul Ajar AI (v8.2)
 */
(function () {
  'use strict';
  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};
  M._resets = M._resets || [];
  if (!M._resetAll) M._resetAll = function () { M._resets.forEach(function (f) { try { f(); } catch (e) {} }); };

  function core() { return window.LMS_CORE || {}; }
  function esc(v) { return typeof core().escapeHTML === 'function' ? core().escapeHTML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function todayISO() { return typeof core().todayISO === 'function' ? core().todayISO() : new Date().toISOString().slice(0, 10); }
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

  function initAp() {
    return {
      abs: { loading: false, loaded: false, error: '', data: null, mode: 'HARIAN', subTab: 'absen', kelasId: '', mapelId: '', tanggal: todayISO() },
      ak: { loading: false, loaded: false, error: '', data: null, lastSid: '' },
      grades: { loading: false, loaded: false, error: '', items: [], lastSid: '' },
      msg: { loading: false, loaded: false, error: '', data: null, filter: 'SEMUA' },
      ai: { loading: false, loaded: false, error: '', data: null }
    };
  }
  var ap = initAp();
  M._resets.push(function () { ap = initAp(); });

  function loadAttendance(state, API, modeOverride) {
    if (modeOverride) ap.abs.mode = modeOverride;
    if (ap.abs.loading) return;
    ap.abs.loading = true; ap.abs.error = '';
    API.getAttendance({ mode: ap.abs.mode, kelas_id: ap.abs.kelasId, mapel_id: ap.abs.mapelId, tanggal: ap.abs.tanggal }).then(function (r) {
      ap.abs.loading = false;
      if (r && r.ok) {
        ap.abs.data = r; ap.abs.loaded = true;
        if (!ap.abs.kelasId && r.kelas_id) ap.abs.kelasId = r.kelas_id;
      } else ap.abs.error = (r && r.message) || 'Gagal memuat absensi.';
      rerender(true);
    });
  }

  function loadAcademic(state, API) {
    if (ap.ak.loading) return;
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    ap.ak.loading = true; ap.ak.error = ''; ap.ak.lastSid = sid;
    API.getAcademicOverview({ siswa_id: sid }).then(function (r) {
      ap.ak.loading = false;
      if (r && r.ok) { ap.ak.data = r; ap.ak.loaded = true; } else ap.ak.error = (r && r.message) || 'Gagal memuat akademik.';
      rerender(true);
    });
  }

  function loadGrades(state, API) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    if (!sid || ap.grades.loading) return;
    ap.grades.loading = true; ap.grades.error = ''; ap.grades.lastSid = sid;
    API.getMyGrades(sid).then(function (r) {
      ap.grades.loading = false;
      if (r && r.ok) { ap.grades.items = r.items || []; ap.grades.loaded = true; } else ap.grades.error = (r && r.message) || 'Gagal memuat nilai.';
      rerender(true);
    });
  }

  function loadMessages(state, API) {
    if (ap.msg.loading) return;
    ap.msg.loading = true; ap.msg.error = '';
    API.getMessages({}).then(function (r) {
      ap.msg.loading = false;
      if (r && r.ok) { ap.msg.data = r; ap.msg.loaded = true; } else ap.msg.error = (r && r.message) || 'Gagal memuat pesan.';
      rerender(true);
    });
  }

  function loadModulAI(state, API) {
    if (ap.ai.loading) return;
    ap.ai.loading = true; ap.ai.error = '';
    API.listModulAjar().then(function (r) {
      ap.ai.loading = false;
      if (r && r.ok) { ap.ai.data = r; ap.ai.loaded = true; } else ap.ai.error = (r && r.message) || 'Gagal memuat modul ajar.';
      rerender(true);
    });
  }

  /* ==================== STAFF: ABSENSI, IZIN & MATERI/TUGAS ==================== */
  function renderAttendanceView(state, API, defaultMode) {
    if (!ap.abs.loaded && !ap.abs.loading && !ap.abs.error) setTimeout(function () { loadAttendance(state, API, defaultMode); }, 0);
    var d = ap.abs.data || {}, kOpts = d.kelas_options || [], mOpts = d.mapel_options || [], students = d.students || [], surat = d.surat_masuk || [];
    var sub = ap.abs.subTab, body = '';

    if (sub === 'absen') {
      body = '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
        '<div style="min-width:140px;"><label class="label">Tanggal</label><input type="date" class="input" id="apAbsTgl" value="' + esc(ap.abs.tanggal) + '" /></div>' +
        '<div style="min-width:150px;"><label class="label">Kelas</label><select class="input" id="apAbsKelas">' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ap.abs.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
        (ap.abs.mode === 'MAPEL' ? '<div style="min-width:160px;"><label class="label">Mata Pelajaran</label><select class="input" id="apAbsMapel">' + mOpts.map(function (m) { return '<option value="' + esc(m.id) + '"' + (ap.abs.mapelId === m.id ? ' selected' : '') + '>' + esc(m.nama_mapel) + '</option>'; }).join('') + '</select></div>' : '') +
        '<button type="button" class="btn btn-soft btn-sm" data-action="ap-abs-load">Tampilkan</button></div>' +
        '<form id="apAbsForm" class="card"><div class="table-wrap" style="margin-bottom:12px;"><table class="data-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' +
        (students.length ? students.map(function (st) {
          return '<tr><td class="tabular">' + esc(st.no_absen) + '</td><td><strong>' + esc(st.nama_siswa) + '</strong></td><td><select class="input" name="st_' + esc(st.siswa_id) + '" style="padding:6px 10px;">' +
            ['HADIR', 'SAKIT', 'IZIN', 'ALFA'].map(function (opt) { return '<option value="' + opt + '"' + (st.status === opt ? ' selected' : '') + '>' + opt + '</option>'; }).join('') +
            '</select></td><td><input class="input" name="ket_' + esc(st.siswa_id) + '" value="' + esc(st.keterangan || '') + '" style="padding:6px 10px;" placeholder="Opsional" /></td></tr>';
        }).join('') : '<tr><td colspan="4" style="text-align:center;padding:20px;">' + (ap.abs.loading ? 'Memuat...' : 'Pilih kelas terlebih dahulu.') + '</td></tr>') +
        '</tbody></table></div>' + (students.length ? '<button type="submit" class="btn btn-primary btn-sm">Simpan Absensi (' + esc(ap.abs.mode) + ')</button>' : '') + '</form>';
    } else if (sub === 'izin') {
      body = '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Surat Masuk Pengajuan Sakit / Izin</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Siswa</th><th>Jenis &amp; Tanggal</th><th>Alasan</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (surat.length ? surat.map(function (z) {
          var cls = z.status === 'DISETUJUI' ? 'b-emerald' : (z.status === 'DITOLAK' ? 'b-rose' : 'b-amber');
          return '<tr><td><strong>' + esc(z.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(z.nama_kelas) + '</div></td><td><strong>' + esc(z.jenis) + '</strong><div style="font-size:11px;" class="tabular">' + esc(z.tanggal_mulai) + ' s/d ' + esc(z.tanggal_selesai) + '</div></td><td>' + esc(z.alasan) + '</td><td>' + badge(z.status, cls) + '</td><td style="text-align:right;white-space:nowrap;">' +
            (z.status === 'MENUNGGU' ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ap-izin-ver" data-id="' + esc(z.id) + '" data-st="DISETUJUI">Setujui</button> <button type="button" class="btn btn-rose btn-xs" data-action="ap-izin-ver" data-id="' + esc(z.id) + '" data-st="DITOLAK">Tolak</button>' : '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;">Belum ada pengajuan izin.</td></tr>') + '</tbody></table></div></div>';
    } else {
      if (!ap.ak.loaded && !ap.ak.loading) setTimeout(function () { loadAcademic(state, API); }, 0);
      var akd = ap.ak.data || {}, mat = akd.materi || [], tgs = akd.tugas || [], subs = akd.submissions || [];
      body = '<div class="grid-2">' +
        '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Materi Ajar (' + mat.length + ')</h3><button type="button" class="btn btn-primary btn-xs" data-action="ap-mat-new">+ Materi</button></div>' +
        (mat.length ? mat.map(function (m) { return '<div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:12.5px;"><strong>' + esc(m.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(m.nama_kelas) + ' &bull; ' + esc(m.nama_mapel) + '</div></div>'; }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada materi.</p>') + '</div>' +
        '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Tugas &amp; Pengumpulan (' + tgs.length + ')</h3><button type="button" class="btn btn-emerald btn-xs" data-action="ap-tgs-new">+ Tugas</button></div>' +
        (tgs.length ? tgs.map(function (t) {
          var tSubs = subs.filter(function (s) { return s.tugas_id === t.id; });
          return '<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;"><div><strong>' + esc(t.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(t.nama_kelas) + ' &bull; ' + tSubs.length + ' dikumpulkan</div></div><button type="button" class="btn btn-outline btn-xs" data-action="ap-sub-list" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '">Periksa</button></div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada tugas.</p>') + '</div></div>';
    }

    return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Absensi, Izin &amp; Pembelajaran</h1><p class="page-sub">Absensi Harian &amp; Mapel, verifikasi surat izin, serta materi &amp; tugas kelas.</p></div></div>' +
      (ap.abs.error ? alertBox('error', ap.abs.error) : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
        '<button type="button" class="btn btn-sm ' + (sub === 'absen' ? 'btn-primary' : 'btn-outline') + '" data-action="ap-abs-tab" data-tab="absen">Catat Absensi</button>' +
        '<button type="button" class="btn btn-sm ' + (sub === 'izin' ? 'btn-primary' : 'btn-outline') + '" data-action="ap-abs-tab" data-tab="izin">Surat Masuk Izin</button>' +
        '<button type="button" class="btn btn-sm ' + (sub === 'materi' ? 'btn-primary' : 'btn-outline') + '" data-action="ap-abs-tab" data-tab="materi">Materi &amp; Tugas</button></div>' + body + '</div>';
  }

  M.absen_harian = { onEnter: function (s, A) { loadAttendance(s, A, 'HARIAN'); }, render: function (s, A) { return renderAttendanceView(s, A, 'HARIAN'); } };
  M.absensi = { onEnter: function (s, A) { loadAttendance(s, A, s.auth.user.peran === 'ADMIN' ? 'HARIAN' : 'MAPEL'); }, render: function (s, A) { return renderAttendanceView(s, A, s.auth.user.peran === 'ADMIN' ? 'HARIAN' : 'MAPEL'); } };

  /* ==================== PESAN (STAFF & MOBILE) ==================== */
  function renderMessagesBody(state, API, isMobile) {
    if (!ap.msg.loaded && !ap.msg.loading && !ap.msg.error) setTimeout(function () { loadMessages(state, API); }, 0);
    var d = ap.msg.data || {}, items = d.items || [], role = String((state.auth && state.auth.user && state.auth.user.peran) || '').toUpperCase();
    var isStaff = role === 'ADMIN' || role === 'GURU';
    var listHtml = items.length ? items.map(function (m) {
      var isUnread = m.penerima_id === state.auth.user.id && !m.dibaca_pada;
      return '<div class="card" style="padding:14px;margin-bottom:10px;' + (isUnread ? 'border-color:var(--primary);' : '') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:6px;"><div>' + badge(m.tipe, m.tipe === 'PENGUMUMAN' ? 'b-primary' : 'b-emerald') + ' <strong style="font-size:13.5px;">' + esc(m.judul) + '</strong></div>' +
        (isUnread ? '<button type="button" class="btn btn-soft btn-xs" data-action="ap-msg-read" data-id="' + esc(m.id) + '">Tandai Dibaca</button>' : '') + '</div>' +
        '<p style="font-size:13px;line-height:1.45;margin-bottom:6px;">' + esc(m.isi) + '</p>' +
        '<div style="font-size:11px;color:var(--text-muted);">Dari: ' + esc(m.nama_pengirim) + (m.tipe === 'PENGUMUMAN' ? ' &bull; ' + esc(m.nama_kelas) : (m.nama_penerima ? ' &rarr; ' + esc(m.nama_penerima) : '')) + ' &bull; ' + esc(m.dibuat_pada) + '</div></div>';
    }).join('') : '<div class="card" style="text-align:center;color:var(--text-muted);">' + (ap.msg.loading ? 'Memuat pesan...' : 'Belum ada pesan atau pengumuman.') + '</div>';

    return '<div class="' + (isMobile ? '' : 'view-enter') + '">' +
      '<div class="page-head" style="margin-bottom:12px;"><div><h1 class="page-title" style="font-size:' + (isMobile ? '17px' : '21px') + ';">Pesan &amp; Pengumuman</h1></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + (isStaff ? '<button type="button" class="btn btn-primary btn-xs" data-action="ap-msg-new" data-tipe="PENGUMUMAN">+ Pengumuman</button>' : '') + '<button type="button" class="btn btn-emerald btn-xs" data-action="ap-msg-new" data-tipe="CHAT">+ Pesan Baru</button></div></div>' +
      (ap.msg.error ? alertBox('error', ap.msg.error) : '') + listHtml + '</div>';
  }
  M.pesan = { onEnter: function (s, A) { loadMessages(s, A); }, render: function (s, A) { return renderMessagesBody(s, A, false); }, renderMobile: function (s, A) { return renderMessagesBody(s, A, true); } };

  /* ==================== MODUL AJAR AI (STAFF) ==================== */
  M.modul_ai = {
    onEnter: function (s, A) { loadModulAI(s, A); },
    render: function (s, A) {
      if (!ap.ai.loaded && !ap.ai.loading && !ap.ai.error) setTimeout(function () { loadModulAI(s, A); }, 0);
      var d = ap.ai.data || {}, items = d.items || [];
      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Asisten Modul Ajar AI</h1><p class="page-sub">Generator modul ajar terpandu tanpa data pribadi siswa (Kuota: ' + esc(d.terpakai_hari_ini || 0) + ' / ' + esc(d.kuota_harian || 10) + ' hari ini).</p></div></div>' +
        (ap.ai.error ? alertBox('error', ap.ai.error) : '') +
        '<div class="grid-2"><form id="apAiForm" class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Buat Modul Ajar Baru</h3>' +
          '<div class="field"><label class="label">Mata Pelajaran</label><input class="input" name="mapel" required placeholder="Matematika" /></div>' +
          '<div class="grid-2"><div class="field"><label class="label">Tingkat / Kelas</label><input class="input" name="tingkat" required value="Kelas 7" /></div><div class="field"><label class="label">Alokasi Waktu</label><input class="input" name="alokasi_waktu" value="2 x 40 Menit" /></div></div>' +
          '<div class="field"><label class="label">Topik Materi</label><input class="input" name="topik" required placeholder="Bilangan Bulat & Operasinya" /></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Generate Modul Ajar</button></form>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Riwayat Modul Tersimpan</h3>' +
          (items.length ? items.map(function (m) {
            return '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><strong>' + esc(m.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(m.sumber) + ' &bull; ' + esc(m.dibuat_pada) + '</div></div><button type="button" class="btn btn-outline btn-xs" data-action="ap-ai-view" data-id="' + esc(m.id) + '">Lihat</button></div>';
          }).join('') : '<p style="font-size:13px;color:var(--text-muted);">' + (ap.ai.loading ? 'Memuat...' : 'Belum ada modul tersimpan.') + '</p>') + '</div></div></div>';
    }
  };

  /* ==================== MOBILE SISWA / ORTU: AKADEMIK & NILAI ==================== */
  M.akademik = {
    onEnter: function (s, A) { loadAcademic(s, A); },
    renderMobile: function (s, A) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ap.ak.loaded || ap.ak.lastSid !== sid) && !ap.ak.loading && !ap.ak.error) setTimeout(function () { loadAcademic(s, A); }, 0);
      var d = ap.ak.data || {}, mat = d.materi || [], tgs = d.tugas || [], subs = d.submissions || [], isSiswa = s.auth.user.peran === 'SISWA';
      var subMap = {}; subs.forEach(function (x) { subMap[x.tugas_id] = x; });
      return '<div style="display:flex;flex-direction:column;gap:12px;">' + (ap.ak.error ? alertBox('error', ap.ak.error) : '') +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Materi Ajar Kelas</h3>' +
        (mat.length ? mat.map(function (m) {
          return '<div style="padding:9px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><strong>' + esc(m.judul) + '</strong><div style="font-size:11.5px;color:var(--text-muted);">' + esc(m.nama_mapel) + ' &bull; ' + esc(m.nama_guru) + '</div></div>' + (m.url_media ? '<a class="btn btn-outline btn-xs" href="' + esc(m.url_media) + '" target="_blank" rel="noopener">Buka</a>' : '') + '</div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada materi aktif.</p>') + '</div>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Tugas Kelas</h3>' +
        (tgs.length ? tgs.map(function (t) {
          var sub = subMap[t.id];
          return '<div style="padding:10px 0;border-bottom:1px solid var(--border);"><strong>' + esc(t.judul) + '</strong><div style="font-size:11.5px;color:var(--text-muted);margin:3px 0;">' + esc(t.nama_mapel) + ' &bull; Tenggat: ' + esc(t.tenggat) + '</div>' +
            (t.instruksi ? '<p style="font-size:12px;margin-bottom:6px;">' + esc(t.instruksi) + '</p>' : '') +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' + badge(sub ? sub.status : 'BELUM', sub ? 'b-emerald' : 'b-amber') +
            (isSiswa ? '<button type="button" class="btn btn-primary btn-xs" data-action="ap-tgs-submit" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '">' + (sub ? 'Perbarui' : 'Kumpulkan') + '</button>' : '') + '</div></div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada tugas aktif.</p>') + '</div></div>';
    }
  };

  M.nilai = {
    onEnter: function (s, A) { loadGrades(s, A); },
    renderMobile: function (s, A) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ap.grades.loaded || ap.grades.lastSid !== sid) && !ap.grades.loading && !ap.grades.error) setTimeout(function () { loadGrades(s, A); }, 0);
      return '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Rekap Nilai Ujian &amp; Tugas</h3>' + (ap.grades.error ? alertBox('error', ap.grades.error) : '') +
        (ap.grades.items.length ? ap.grades.items.map(function (it) {
          return '<div style="padding:9px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;"><div>' + badge(it.jenis, it.jenis === 'UJIAN' ? 'b-primary' : 'b-emerald') + ' <strong>' + esc(it.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(it.mapel) + '</div></div><div style="font-size:18px;font-weight:800;" class="tabular">' + esc(it.nilai) + '</div></div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">' + (ap.grades.loading ? 'Memuat nilai...' : 'Belum ada nilai yang dipublikasikan.') + '</p>') + '</div>';
    }
  };

  /* ==================== HOOKS: AJUKAN IZIN & NOTIFIKASI ==================== */
  M._openIzin = function (state, API) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    openModal({ kind: 'ap_izin_form', siswa_id: sid, nama: anak ? (anak.nama || anak.nama_siswa || '') : '' });
  };

  M._openNotif = function (state, API) {
    API.getNotifications().then(function (r) {
      if (r && r.ok) {
        state.badgePesan = Number(r.badge_pesan || 0);
        state.badgeSuratMasuk = Number(r.badge_surat_masuk || 0);
        state.badgeNotif = Number(r.badge_notif || 0);
        openModal({ kind: 'ap_notif', data: r });
      } else toast((r && r.message) || 'Gagal memuat notifikasi.');
    });
  };

  /* ==================== MODALS ==================== */
  M._modals.ap_izin_form = function (m) {
    return modalShell('Ajukan Sakit / Izin: ' + (m.nama || ''), '<form id="apIzinForm" data-sid="' + esc(m.siswa_id || '') + '">' +
      '<div class="field"><label class="label">Jenis</label><select class="input" name="jenis"><option value="SAKIT">SAKIT</option><option value="IZIN">IZIN</option></select></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai</label><input class="input" type="date" name="tanggal_mulai" required value="' + esc(todayISO()) + '" /></div><div class="field"><label class="label">Selesai</label><input class="input" type="date" name="tanggal_selesai" required value="' + esc(todayISO()) + '" /></div></div>' +
      '<div class="field"><label class="label">Alasan</label><textarea class="input" name="alasan" rows="3" required minlength="3" placeholder="Tuliskan keterangan sakit/izin..."></textarea></div>' +
      '<div class="field"><label class="label">Tautan Surat / Bukti (opsional)</label><input class="input" name="drive_file_id" placeholder="ID/Link Google Drive jika ada" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim ke Wali Kelas</button></form>', 'compact');
  };

  M._modals.ap_mat_form = function () {
    var d = ap.abs.data || {}, kOpts = d.kelas_options || [], mOpts = d.mapel_options || [];
    return modalShell('Tambah Materi Ajar', '<form id="apMatForm">' +
      '<div class="grid-2"><div class="field"><label class="label">Kelas</label><select class="input" name="kelas_id" required>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label">Mapel</label><select class="input" name="mapel_id" required>' + mOpts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nama_mapel) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label class="label">Judul Materi</label><input class="input" name="judul" required /></div>' +
      '<div class="field"><label class="label">Tautan Media / Drive (opsional)</label><input class="input" name="url_media" placeholder="https://..." /></div>' +
      '<div class="field"><label class="label">Deskripsi</label><textarea class="input" name="deskripsi" rows="2"></textarea></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Terbitkan Materi</button></form>', 'compact');
  };

  M._modals.ap_tgs_form = function () {
    var d = ap.abs.data || {}, kOpts = d.kelas_options || [], mOpts = d.mapel_options || [];
    return modalShell('Buat Tugas Kelas', '<form id="apTgsForm">' +
      '<div class="grid-2"><div class="field"><label class="label">Kelas</label><select class="input" name="kelas_id" required>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label">Mapel</label><select class="input" name="mapel_id" required>' + mOpts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nama_mapel) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label class="label">Judul Tugas</label><input class="input" name="judul" required /></div>' +
      '<div class="field"><label class="label">Tenggat</label><input class="input" type="date" name="tenggat" required value="' + esc(todayISO()) + '" /></div>' +
      '<div class="field"><label class="label">Instruksi</label><textarea class="input" name="instruksi" rows="3"></textarea></div>' +
      '<button type="submit" class="btn btn-emerald btn-block">Terbitkan Tugas</button></form>', 'compact');
  };

  M._modals.ap_sub_list = function (m) {
    var subs = ((ap.ak.data && ap.ak.data.submissions) || []).filter(function (s) { return s.tugas_id === m.tugas_id; });
    return modalShell('Pengumpulan Tugas: ' + (m.judul || ''), '<div class="table-wrap"><table class="data-table"><thead><tr><th>Siswa</th><th>Jawaban / Catatan</th><th>Nilai</th><th style="text-align:right;">Nilai Baru</th></tr></thead><tbody>' +
      (subs.length ? subs.map(function (s) {
        return '<tr><td><strong>' + esc(s.nama_siswa) + '</strong><div style="font-size:11px;">' + esc(s.status) + '</div></td><td style="font-size:12px;">' + esc(s.catatan_siswa || '-') + '</td><td class="tabular"><strong>' + esc(s.nilai !== '' ? s.nilai : '-') + '</strong></td>' +
          '<td style="text-align:right;"><form class="apGradeSubForm" data-id="' + esc(s.id) + '" style="display:inline-flex;gap:4px;"><input class="input" type="number" name="nilai" min="0" max="100" style="width:72px;padding:4px 8px;" required value="' + esc(s.nilai || 0) + '" /><button type="submit" class="btn btn-primary btn-xs">Simpan</button></form></td></tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;padding:18px;">Belum ada siswa mengumpulkan.</td></tr>') + '</tbody></table></div>', 'wide');
  };

  M._modals.ap_tgs_submit = function (m) {
    return modalShell('Kumpulkan Tugas: ' + (m.judul || ''), '<form id="apSubmitTgsForm" data-id="' + esc(m.tugas_id) + '">' +
      '<div class="field"><label class="label">Jawaban / Tautan Tugas</label><textarea class="input" name="catatan_siswa" rows="4" required placeholder="Ketik jawaban atau tempel tautan dokumen..."></textarea></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim Jawaban</button></form>', 'compact');
  };

  M._modals.ap_msg_form = function (m) {
    var d = ap.msg.data || {}, contacts = d.contacts || [], kOpts = d.kelas_options || [], isAnn = m.tipe === 'PENGUMUMAN';
    return modalShell(isAnn ? 'Kirim Pengumuman Kelas' : 'Kirim Pesan Langsung', '<form id="apMsgForm" data-tipe="' + esc(m.tipe) + '">' +
      (isAnn ? '<div class="field"><label class="label">Target Kelas</label><select class="input" name="kelas_id"><option value="">Semua Kelas</option>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>'
             : '<div class="field"><label class="label">Penerima</label><select class="input" name="penerima_id" required>' + contacts.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nama) + ' (' + esc(c.peran) + ')</option>'; }).join('') + '</select></div>') +
      '<div class="field"><label class="label">Judul</label><input class="input" name="judul" required /></div>' +
      '<div class="field"><label class="label">Isi Pesan</label><textarea class="input" name="isi" rows="4" required></textarea></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim</button></form>', 'compact');
  };

  M._modals.ap_ai_view = function (m) {
    return modalShell(m.judul || 'Modul Ajar', '<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.55;">' + esc(m.konten || '') + '</pre>', 'wide');
  };

  M._modals.ap_notif = function (m) {
    var d = m.data || {}, items = d.items || [];
    return modalShell('Notifikasi (' + Number(d.badge_notif || 0) + ')',
      (d.badge_surat_masuk > 0 ? alertBox('warn', 'Terdapat ' + d.badge_surat_masuk + ' pengajuan Sakit/Izin menunggu verifikasi.') : '') +
      (items.length ? items.map(function (it) {
        return '<div style="padding:10px 0;border-bottom:1px solid var(--border);"><strong>' + esc(it.judul) + '</strong><p style="font-size:12.5px;color:var(--text-muted);">' + esc(it.deskripsi) + '</p></div>';
      }).join('') : '<p style="font-size:13px;color:var(--text-muted);">Tidak ada pesan baru yang belum dibaca.</p>'), 'compact');
  };

  /* ==================== EVENT HANDLERS ==================== */
  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ap-') !== 0) { if (typeof prevClick === 'function') prevClick(act, el, evt, state, API); return; }
    if (act === 'ap-abs-tab') { ap.abs.subTab = el.getAttribute('data-tab') || 'absen'; rerender(true); }
    else if (act === 'ap-abs-load') {
      var t = document.getElementById('apAbsTgl'), k = document.getElementById('apAbsKelas'), mp = document.getElementById('apAbsMapel');
      if (t) ap.abs.tanggal = t.value; if (k) ap.abs.kelasId = k.value; if (mp) ap.abs.mapelId = mp.value;
      loadAttendance(state, API);
    } else if (act === 'ap-izin-ver') {
      API.verifyIzin({ izin_id: el.getAttribute('data-id'), status: el.getAttribute('data-st') }).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAttendance(state, API); });
    } else if (act === 'ap-mat-new') openModal({ kind: 'ap_mat_form' });
    else if (act === 'ap-tgs-new') openModal({ kind: 'ap_tgs_form' });
    else if (act === 'ap-sub-list') openModal({ kind: 'ap_sub_list', tugas_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'ap-tgs-submit') openModal({ kind: 'ap_tgs_submit', tugas_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'ap-msg-new') openModal({ kind: 'ap_msg_form', tipe: el.getAttribute('data-tipe') || 'CHAT' });
    else if (act === 'ap-msg-read') {
      API.markMessageRead(el.getAttribute('data-id')).then(function (r) { if (r && r.ok) loadMessages(state, API); });
    } else if (act === 'ap-ai-view') {
      var mod = ((ap.ai.data && ap.ai.data.items) || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (mod) openModal({ kind: 'ap_ai_view', judul: mod.judul, konten: mod.konten_modul });
    }
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '', isGradeSub = form.classList && form.classList.contains('apGradeSubForm');
    if (fid.indexOf('ap') !== 0 && !isGradeSub) { if (typeof prevSubmit === 'function') prevSubmit(form, state, API); return; }
    var fd = new FormData(form);
    lockSubmit(form, true);
    var done = function () { lockSubmit(form, false); };

    if (fid === 'apAbsForm') {
      var students = (ap.abs.data && ap.abs.data.students) || [];
      var recs = students.map(function (st) { return { siswa_id: st.siswa_id, status: String(fd.get('st_' + st.siswa_id) || 'HADIR'), keterangan: String(fd.get('ket_' + st.siswa_id) || '').trim() }; });
      API.saveAttendance({ kelas_id: ap.abs.kelasId, tanggal: ap.abs.tanggal, mode: ap.abs.mode, mapel_id: ap.abs.mapelId, records: recs }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAttendance(state, API);
      });
    } else if (fid === 'apIzinForm') {
      API.submitIzin({ siswa_id: form.getAttribute('data-sid') || '', jenis: String(fd.get('jenis') || 'SAKIT'), tanggal_mulai: String(fd.get('tanggal_mulai') || ''), tanggal_selesai: String(fd.get('tanggal_selesai') || ''), alasan: String(fd.get('alasan') || '').trim(), drive_file_id: String(fd.get('drive_file_id') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) closeModal();
      });
    } else if (fid === 'apMatForm') {
      API.saveMateri({ kelas_id: String(fd.get('kelas_id') || ''), mapel_id: String(fd.get('mapel_id') || ''), judul: String(fd.get('judul') || '').trim(), url_media: String(fd.get('url_media') || '').trim(), deskripsi: String(fd.get('deskripsi') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); }
      });
    } else if (fid === 'apTgsForm') {
      API.saveTugas({ kelas_id: String(fd.get('kelas_id') || ''), mapel_id: String(fd.get('mapel_id') || ''), judul: String(fd.get('judul') || '').trim(), tenggat: String(fd.get('tenggat') || ''), instruksi: String(fd.get('instruksi') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); }
      });
    } else if (fid === 'apSubmitTgsForm') {
      API.submitTugas({ tugas_id: form.getAttribute('data-id'), catatan_siswa: String(fd.get('catatan_siswa') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); }
      });
    } else if (isGradeSub) {
      API.gradeTugas({ submission_id: form.getAttribute('data-id'), nilai: Number(fd.get('nilai')) || 0 }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAcademic(state, API);
      });
    } else if (fid === 'apMsgForm') {
      API.sendMessage({ tipe: form.getAttribute('data-tipe'), kelas_id: String(fd.get('kelas_id') || ''), penerima_id: String(fd.get('penerima_id') || ''), judul: String(fd.get('judul') || '').trim(), isi: String(fd.get('isi') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMessages(state, API); }
      });
    } else if (fid === 'apAiForm') {
      API.generateModuleAI({ mapel: String(fd.get('mapel') || '').trim(), tingkat: String(fd.get('tingkat') || 'Kelas 7').trim(), alokasi_waktu: String(fd.get('alokasi_waktu') || '').trim(), topik: String(fd.get('topik') || '').trim() }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadModulAI(state, API);
      });
    }
  };
})();