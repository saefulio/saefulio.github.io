/**
 * mod-akademik-pesan.js — Absensi & Izin, Materi & Tugas (Google Drive Per-Guru), Nilai, Pesan & AI (v8.5)
 */
(function () {
  'use strict';
  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};
  M._resets = M._resets || [];
  if (!M._resetAll) M._resetAll = function () { M._resets.forEach(function (f) { try { f(); } catch (e) {} }); };

  var MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

  function core() { return window.LMS_CORE || {}; }
  function esc(v) { return typeof core().escapeHTML === 'function' ? core().escapeHTML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function todayISO() { return typeof core().todayISO === 'function' ? core().todayISO() : new Date().toISOString().slice(0, 10); }
  function toast(m) { if (typeof core().showToast === 'function') core().showToast(m); }
  function rerender(i) { if (typeof core().render === 'function') core().render(i ? { instant: true } : undefined); }
  function openModal(o) { core().state.modal = o; if (typeof core().renderModal === 'function') core().renderModal(); }
  function closeModal() { if (typeof core().closeModalAnimated === 'function') core().closeModalAnimated(); }
  function lockSubmit(form, busy) { var b = form && form.querySelector('button[type="submit"]'); if (b) { b.disabled = !!busy; b.classList.toggle('is-loading', !!busy); } }
  function alertBox(k, m) { var cls = k === 'success' ? 'ok' : k; return '<div class="alert-box is-' + cls + '" style="margin-bottom:12px;"><div>' + esc(m) + '</div></div>'; }
  function badge(t, c) { return '<span class="badge ' + c + '">' + esc(t) + '</span>'; }
  function safeUrl(u) {
    var s = String(u || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }
  function renderRichText(txt) {
    var safe = esc(txt || '');
    safe = safe.replace(/(https?:\/\/[^\s<>"']+)/gi, function (url) {
      return '<a href="' + url + '" target="_blank" rel="noopener" style="color:var(--primary-text);text-decoration:underline;word-break:break-all;">' + url + '</a>';
    });
    return safe.replace(/\n/g, '<br/>');
  }
  function modalShell(title, body, w) {
    return '<div class="modal-root" data-backdrop="1"><div class="modal-sheet ' + (w || '') + '"><div class="sheet-handle-zone"><div class="sheet-handle"></div></div>' +
      '<div class="m-head"><div><div class="m-title">' + esc(title) + '</div></div><button type="button" class="m-close" data-action="modal-close">&times;</button></div>' +
      '<div class="m-body">' + body + '</div></div></div>';
  }
  function driveCall(API, methodName, payload) {
    var real = window.LMS_API || API;
    if (real && typeof real[methodName] === 'function') {
      if (methodName === 'saveTeacherDriveFolder') return real.saveTeacherDriveFolder(payload.folder_url);
      if (methodName === 'resetTeacherDriveFolder') return real.resetTeacherDriveFolder(payload.guru_id || '');
      return real[methodName](payload);
    }
    if (real && typeof real.call === 'function') return real.call(methodName, payload || {}, { noCache: true });
    return Promise.resolve({ ok: false, code: 'API_NOT_LOADED', message: 'Koneksi api.js belum termuat.' });
  }
  function readFileAsBase64(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve({ ok: true, empty: true });
      if (file.size > MAX_UPLOAD_BYTES) {
        return resolve({ ok: false, message: 'Ukuran file melebihi batas maksimal 2 MB (' + (file.size / 1048576).toFixed(2) + ' MB).' });
      }
      if (/\.(exe|bat|cmd|msi|sh|js|vbs|ps1|html|htm|php|scr)$/i.test(file.name || '')) {
        return resolve({ ok: false, message: 'Jenis file tersebut tidak diizinkan demi keamanan.' });
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        var result = String(ev.target.result || '');
        var idx = result.indexOf('base64,');
        resolve({
          ok: true,
          file_base64: idx !== -1 ? result.slice(idx + 7) : result,
          file_name: file.name || 'lampiran',
          mime_type: file.type || 'application/octet-stream'
        });
      };
      reader.onerror = function () { resolve({ ok: false, message: 'Gagal membaca file dari perangkat.' }); };
      reader.readAsDataURL(file);
    });
  }

  var MAX_IZIN_BYTES = 500 * 1024; // 500 KB

  function compressIzinImage(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve({ ok: false, message: 'Foto bukti (JPG/PNG) wajib dipilih.' });
      var mime = String(file.type || '').toLowerCase();
      var name = String(file.name || 'bukti.jpg');
      var isJpg = mime === 'image/jpeg' || mime === 'image/jpg' || /\.jpe?g$/i.test(name);
      var isPng = mime === 'image/png' || /\.png$/i.test(name);
      if (!isJpg && !isPng) {
        return resolve({ ok: false, message: 'Hanya foto berformat JPG atau PNG yang diperbolehkan.' });
      }

      if (file.size <= MAX_IZIN_BYTES) {
        var reader = new FileReader();
        reader.onload = function (ev) {
          var dataUrl = String(ev.target.result || '');
          var idx = dataUrl.indexOf('base64,');
          resolve({
            ok: true,
            data_url: dataUrl,
            file_base64: idx !== -1 ? dataUrl.slice(idx + 7) : dataUrl,
            file_name: name,
            mime_type: isPng ? 'image/png' : 'image/jpeg',
            ukuran_byte: file.size,
            orig_size: file.size
          });
        };
        reader.onerror = function () { resolve({ ok: false, message: 'Gagal membaca file foto.' }); };
        reader.readAsDataURL(file);
        return;
      }

      var img = new Image();
      var objUrl = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(objUrl);
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        var maxSide = 1600;
        var canvas = document.createElement('canvas');
        var ctx = canvas.getContext('2d');
        var qualities = [0.85, 0.72, 0.58, 0.45, 0.35];

        for (var s = 0; s < 4; s++) {
          var scale = Math.min(1, maxSide / Math.max(w, h));
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (var q = 0; q < qualities.length; q++) {
            var outUrl = canvas.toDataURL('image/jpeg', qualities[q]);
            var b64 = outUrl.slice(outUrl.indexOf('base64,') + 7);
            var approxBytes = Math.ceil((b64.length * 3) / 4);
            if (approxBytes <= MAX_IZIN_BYTES) {
              return resolve({
                ok: true,
                data_url: outUrl,
                file_base64: b64,
                file_name: name.replace(/\.[^.]+$/, '') + '.jpg',
                mime_type: 'image/jpeg',
                ukuran_byte: approxBytes,
                orig_size: file.size
              });
            }
          }
          maxSide = Math.round(maxSide * 0.7);
        }
        resolve({ ok: false, message: 'Foto terlalu besar dan tidak bisa dikompres di bawah 500 KB.' });
      };
      img.onerror = function () {
        URL.revokeObjectURL(objUrl);
        resolve({ ok: false, message: 'File foto rusak atau tidak didukung.' });
      };
      img.src = objUrl;
    });
  }
  
  function downloadAbsensiPdf(state) {
    var d = ap.abs.data || {};
    var students = d.students || [];
    if (!students.length) return toast('Tidak ada data siswa untuk diunduh.');
    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
      return toast('Library PDF sedang dimuat, silakan klik ulang beberapa detik lagi.');
    }

    var kOpts = d.kelas_options || [];
    var mOpts = d.mapel_options || [];
    var kObj = kOpts.filter(function (x) { return x.id === ap.abs.kelasId; })[0];
    var mObj = mOpts.filter(function (x) { return x.id === ap.abs.mapelId; })[0];
    var namaKelas = kObj ? kObj.nama_kelas : (ap.abs.kelasId || '-');
    var namaMapel = mObj ? mObj.nama_mapel : '';
    var ta = state.tahunAjaran || {};
    var taText = (ta.nama || '-') + (ta.semester ? ' (' + ta.semester + ')' : '');
    var sekolahNama = (state.sekolah && state.sekolah.nama) ? state.sekolah.nama : 'Portal LMS Sekolah';
    var guruNama = (state.auth && state.auth.user && state.auth.user.nama_lengkap) ? state.auth.user.nama_lengkap : '-';

    var doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(String(sekolahNama).toUpperCase(), 14, 16);
    doc.setFontSize(11);
    doc.text('REKAPITULASI ABSENSI SISWA (1 SEMESTER)', 14, 22);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.text('Tahun Ajaran / Semester : ' + taText, 14, 29);
    doc.text('Kelas : ' + namaKelas + (ap.abs.mode === 'MAPEL' && namaMapel ? '   |   Mata Pelajaran : ' + namaMapel : '   |   Mode : Absensi Harian'), 14, 34);
    doc.text('Tanggal Absen : ' + ap.abs.tanggal + '   |   Dicetak oleh : ' + guruNama, 14, 39);

    var totH = 0, totS = 0, totI = 0, totA = 0;
    var rows = students.map(function (st) {
      var r = st.rekap_semester || {};
      var h = Number(r.hadir || 0), s = Number(r.sakit || 0), iz = Number(r.izin || 0), a = Number(r.alfa || 0);
      totH += h; totS += s; totI += iz; totA += a;
      return [st.no_absen || '-', st.nama_siswa || '-', h, s, iz, a, s + iz + a];
    });
    rows.push(['', 'TOTAL KESELURUHAN', totH, totS, totI, totA, totS + totI + totA]);

    var finalY = 44;
    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        startY: 44,
        head: [['No', 'Nama Siswa', 'Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)', 'Total S/I/A']],
        body: rows,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [29, 94, 240], textColor: 255, fontStyle: 'bold' },
        columnStyles: {
          0: { halign: 'center', cellWidth: 12 },
          2: { halign: 'center', cellWidth: 22 },
          3: { halign: 'center', cellWidth: 20 },
          4: { halign: 'center', cellWidth: 20 },
          5: { halign: 'center', cellWidth: 20 },
          6: { halign: 'center', cellWidth: 24 }
        },
        didParseCell: function (data) {
          if (data.section === 'body' && data.row.index === rows.length - 1) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [241, 245, 249];
          }
        }
      });
      finalY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY + 14 : 250;
    } else {
      // Fallback gambar tabel manual jika plugin autoTable gagal dimuat
      var cols = [
        { label: 'No', w: 12, align: 'center' },
        { label: 'Nama Siswa', w: 64, align: 'left' },
        { label: 'Status', w: 30, align: 'center' },
        { label: 'Sakit', w: 18, align: 'center' },
        { label: 'Izin', w: 18, align: 'center' },
        { label: 'Alpa', w: 18, align: 'center' },
        { label: 'Total', w: 22, align: 'center' }
      ];
      var y = 44, rowH = 7.5;
      var drawRow = function (vals, isHead, isTotal) {
        if (y + rowH > 275) { doc.addPage(); y = 18; }
        var x = 14;
        doc.setFont('helvetica', (isHead || isTotal) ? 'bold' : 'normal');
        doc.setFontSize(8.5);
        for (var c = 0; c < cols.length; c++) {
          if (isHead) { doc.setFillColor(29, 94, 240); doc.rect(x, y, cols[c].w, rowH, 'FD'); doc.setTextColor(255, 255, 255); }
          else if (isTotal) { doc.setFillColor(241, 245, 249); doc.rect(x, y, cols[c].w, rowH, 'FD'); doc.setTextColor(15, 23, 42); }
          else { doc.rect(x, y, cols[c].w, rowH, 'S'); doc.setTextColor(15, 23, 42); }
          var txt = String(vals[c] == null ? '' : vals[c]).slice(0, 32);
          var tx = cols[c].align === 'center' ? (x + cols[c].w / 2) : (x + 2);
          doc.text(txt, tx, y + 5, cols[c].align === 'center' ? { align: 'center' } : undefined);
          x += cols[c].w;
        }
        y += rowH;
      };
      drawRow(cols.map(function (c) { return c.label; }), true, false);
      for (var rIdx = 0; rIdx < rows.length; rIdx++) {
        drawRow(rows[rIdx], false, rIdx === rows.length - 1);
      }
      doc.setTextColor(15, 23, 42);
      finalY = y + 12;
    }

    if (finalY > 270) { doc.addPage(); finalY = 20; }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Dicetak pada: ' + todayISO(), 140, finalY);
    doc.text(guruNama, 140, finalY + 18);

    var safeFile = ('Absensi_' + namaKelas + (namaMapel ? '_' + namaMapel : '') + '_' + ap.abs.tanggal).replace(/[^a-zA-Z0-9_-]+/g, '_');
    doc.save(safeFile + '.pdf');
    toast('PDF absensi berhasil diunduh.');
  }

  function extractCsvBlock(text) {
    var m = String(text || '').match(/```csv\s*([\s\S]*?)```/i);
    return m ? m[1].trim() : '';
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

  function initAp() {
    return {
      abs: { loading: false, loaded: false, error: '', data: null, mode: 'HARIAN', subTab: 'absen', kelasId: '', mapelId: '', tanggal: todayISO() },
      ak: { loading: false, loaded: false, error: '', data: null, lastSid: '' },
      grades: { loading: false, loaded: false, error: '', items: [], lastSid: '' },
      msg: { loading: false, loaded: false, error: '', data: null },
      ai: { loading: false, loaded: false, error: '', data: null, mode: 'MODUL_AJAR', model: 'gemini-helium', models: [], exams: [], draftMapel: '', draftTingkat: 'Kelas 7', draftTopik: '', draftInstruksi: '', konteksLanjut: '' },
      izinUpload: null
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
      if (r && r.ok) { ap.abs.data = r; ap.abs.loaded = true; if (!ap.abs.kelasId && r.kelas_id) ap.abs.kelasId = r.kelas_id; }
      else ap.abs.error = (r && r.message) || 'Gagal memuat absensi.';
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
  function ensureMateriOptions(state, API) {
    var hasAkOpts = ap.ak.data && Array.isArray(ap.ak.data.kelas_options) && ap.ak.data.kelas_options.length;
    var hasAbsOpts = ap.abs.data && Array.isArray(ap.abs.data.kelas_options) && ap.abs.data.kelas_options.length;
    if (!hasAkOpts && !hasAbsOpts && !ap.abs.loading) {
      var role = (state.auth && state.auth.user && state.auth.user.peran) ? String(state.auth.user.peran).toUpperCase() : '';
      loadAttendance(state, API, role === 'ADMIN' ? 'HARIAN' : 'MAPEL');
    }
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
    if (window.LMS_API && typeof window.LMS_API.getExamList === 'function' && !ap.ai.exams.length) {
      window.LMS_API.getExamList().then(function (ex) {
        if (ex && ex.ok && Array.isArray(ex.exams)) ap.ai.exams = ex.exams;
      });
    }
  }

  /* ==================== STAFF: ABSENSI & IZIN ==================== */
  function renderAttendanceView(state, API, defaultMode) {
    if (!ap.abs.loaded && !ap.abs.loading && !ap.abs.error) setTimeout(function () { loadAttendance(state, API, defaultMode); }, 0);
    var d = ap.abs.data || {}, kOpts = d.kelas_options || [], mOpts = d.mapel_options || [], students = d.students || [], surat = d.surat_masuk || [];
    var role = String((state.auth && state.auth.user && state.auth.user.peran) || '').toUpperCase();
    var waliIds = (state.auth && state.auth.user && Array.isArray(state.auth.user.wali_kelas_ids)) ? state.auth.user.wali_kelas_ids : [];
    var sub = (ap.abs.subTab === 'izin') ? 'izin' : 'absen', body = '';
    if (sub === 'absen') {
      var noMapelInfo = (ap.abs.mode === 'MAPEL' && kOpts.length && !mOpts.length && !ap.abs.loading)
        ? 'Belum ada mapel yang ditugaskan oleh Admin di menu Pengajar untuk kelas ini.'
        : (ap.abs.loading ? 'Memuat...' : 'Pilih kelas dan mapel terlebih dahulu.');
      body = '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
        '<div style="min-width:140px;"><label class="label">Tanggal</label><input type="date" class="input" id="apAbsTgl" value="' + esc(ap.abs.tanggal) + '" /></div>' +
        '<div style="min-width:150px;"><label class="label">Kelas</label><select class="input" id="apAbsKelas">' + (kOpts.length ? kOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ap.abs.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') : '<option value="">Belum ada kelas</option>') + '</select></div>' +
        (ap.abs.mode === 'MAPEL' ? '<div style="min-width:170px;"><label class="label">Mata Pelajaran</label><select class="input" id="apAbsMapel">' + (mOpts.length ? mOpts.map(function (m) { return '<option value="' + esc(m.id) + '"' + (ap.abs.mapelId === m.id ? ' selected' : '') + '>' + esc(m.nama_mapel) + '</option>'; }).join('') : '<option value="">Belum ditugaskan Admin</option>') + '</select></div>' : '') +
        '<button type="button" class="btn btn-soft btn-sm" data-action="ap-abs-load">Tampilkan</button>' +
        (students.length ? '<button type="button" class="btn btn-outline btn-sm" data-action="ap-abs-pdf">Download PDF</button>' : '') +
        '</div>' +
        '<form id="apAbsForm" class="card"><div class="table-wrap" style="margin-bottom:12px;"><table class="data-table"><thead><tr><th>No</th><th>Nama Siswa</th><th>Status</th><th>Total 1 Semester (S / I / A)</th></tr></thead><tbody>' +
        (students.length ? students.map(function (st) {
          var rkp = st.rekap_semester || { sakit: 0, izin: 0, alfa: 0 };
          return '<tr><td class="tabular">' + esc(st.no_absen) + '</td><td><strong>' + esc(st.nama_siswa) + '</strong>' +
            (st.izin_disetujui ? '<div style="margin-top:3px;">' + badge('Izin disetujui: ' + st.izin_disetujui.jenis, 'b-emerald') + '</div>' : '') +
            '</td><td><select class="input" name="st_' + esc(st.siswa_id) + '" style="padding:6px 10px;">' +
            ['HADIR', 'SAKIT', 'IZIN', 'ALFA'].map(function (opt) { return '<option value="' + opt + '"' + (st.status === opt ? ' selected' : '') + '>' + opt + '</option>'; }).join('') +
            '</select></td><td><div style="display:flex;gap:6px;flex-wrap:wrap;" class="tabular">' +
            badge('S: ' + (rkp.sakit || 0), 'b-amber') + badge('I: ' + (rkp.izin || 0), 'b-primary') + badge('A: ' + (rkp.alfa || 0), 'b-rose') +
            '</div></td></tr>';
        }).join('') : '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-muted);">' + esc(noMapelInfo) + '</td></tr>') +
        '</tbody></table></div>' + (students.length ? '<button type="submit" class="btn btn-primary btn-sm">Simpan Absensi (' + esc(ap.abs.mode) + ')</button>' : '') + '</form>';
    } else {
      body = '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Surat Masuk Pengajuan Sakit / Izin</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Siswa</th><th>Jenis &amp; Tanggal</th><th>Alasan</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (surat.length ? surat.map(function (z) {
          var cls = z.status === 'DISETUJUI' ? 'b-emerald' : (z.status === 'DITOLAK' ? 'b-rose' : 'b-amber');
          var canAct = (typeof z.can_verify === 'boolean') ? z.can_verify : (role === 'ADMIN' || (role === 'GURU' && waliIds.indexOf(z.kelas_id) !== -1));
          return '<tr><td><strong>' + esc(z.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(z.nama_kelas) + '</div></td><td><strong>' + esc(z.jenis) + '</strong><div style="font-size:11px;" class="tabular">' + esc(z.tanggal_mulai) + ' s/d ' + esc(z.tanggal_selesai) + '</div></td><td>' + esc(z.alasan) + (z.drive_url ? '<div style="margin-top:4px;"><a class="btn btn-outline btn-xs" href="' + esc(z.drive_url) + '" target="_blank" rel="noopener">Lihat Foto</a></div>' : '') + '</td><td>' + badge(z.status, cls) + '</td><td style="text-align:right;white-space:nowrap;">' +
            (z.status === 'MENUNGGU'
              ? (canAct
                  ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ap-izin-ver" data-id="' + esc(z.id) + '" data-st="DISETUJUI">Setujui</button> <button type="button" class="btn btn-rose btn-xs" data-action="ap-izin-ver" data-id="' + esc(z.id) + '" data-st="DITOLAK">Tolak</button>'
                  : '<span style="font-size:11.5px;color:var(--text-muted);">Hanya lihat</span>')
              : '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;">Belum ada pengajuan izin.</td></tr>') + '</tbody></table></div></div>';
    }
    return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Absensi &amp; Izin</h1><p class="page-sub">Absensi Harian &amp; Mapel, rekap 1 semester, serta surat izin sakit/izin.</p></div></div>' +
      (ap.abs.error ? alertBox('error', ap.abs.error) : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
        '<button type="button" class="btn btn-sm ' + (sub === 'absen' ? 'btn-primary' : 'btn-outline') + '" data-action="ap-abs-tab" data-tab="absen">Catat Absensi</button>' +
        '<button type="button" class="btn btn-sm ' + (sub === 'izin' ? 'btn-primary' : 'btn-outline') + '" data-action="ap-abs-tab" data-tab="izin">Surat Masuk Izin</button></div>' + body + '</div>';
  }
  M.absen_harian = { onEnter: function (s, A) { loadAttendance(s, A, 'HARIAN'); }, render: function (s, A) { return renderAttendanceView(s, A, 'HARIAN'); } };
  M.absensi = { onEnter: function (s, A) { loadAttendance(s, A, s.auth.user.peran === 'ADMIN' ? 'HARIAN' : 'MAPEL'); }, render: function (s, A) { return renderAttendanceView(s, A, s.auth.user.peran === 'ADMIN' ? 'HARIAN' : 'MAPEL'); } };

  /* ==================== STAFF: MATERI & TUGAS (GOOGLE DRIVE PER-GURU) ==================== */
  M.materi_tugas = {
    onEnter: function (s, A) {
      loadAcademic(s, A);
      if (s.auth && s.auth.user && String(s.auth.user.peran).toUpperCase() === 'GURU') {
        ensureMateriOptions(s, A);
      }
    },
    render: function (s, A) {
      var role = String((s.auth && s.auth.user && s.auth.user.peran) || '').toUpperCase();
      var isAdmin = role === 'ADMIN';
      if (!ap.ak.loaded && !ap.ak.loading && !ap.ak.error) setTimeout(function () { loadAcademic(s, A); if (!isAdmin) ensureMateriOptions(s, A); }, 0);
      var akd = ap.ak.data || {}, mat = akd.materi || [], tgs = akd.tugas || [], subs = akd.submissions || [];

      if (isAdmin) {
        var tList = akd.teachers_drive || [];
        var connectedCnt = tList.filter(function (t) { return !!t.connected; }).length;
        return '<div class="view-enter">' +
          '<div class="page-head"><div><h1 class="page-title">Pemantauan Materi, Tugas &amp; Drive</h1><p class="page-sub">Mode Pantau Admin — masing-masing guru menghubungkan Google Drive sendiri. Admin hanya memantau &amp; reset koneksi.</p></div>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ap-ak-refresh">Muat Ulang</button></div>' +
          (ap.ak.error ? alertBox('error', ap.ak.error) : '') +
          '<div class="card" style="margin-bottom:14px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
              '<h3 style="font-size:15px;font-weight:800;">Status Google Drive Guru (' + connectedCnt + '/' + tList.length + ' terhubung)</h3>' +
              (akd.share_email ? '<span class="badge b-primary">Email Share Editor: ' + esc(akd.share_email) + '</span>' : '') +
            '</div>' +
            '<div class="table-wrap"><table class="data-table" style="min-width:0;"><thead><tr><th>Guru</th><th>Status Drive</th><th>Folder</th><th>Aktivitas</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
              (tList.length ? tList.map(function (t) {
                return '<tr>' +
                  '<td><strong>' + esc(t.nama_lengkap) + '</strong><div style="font-size:11px;color:var(--text-muted);"><code>' + esc(t.identifier) + '</code></div></td>' +
                  '<td>' + badge(t.connected ? 'TERHUBUNG' : 'BELUM', t.connected ? 'b-emerald' : 'b-amber') + '</td>' +
                  '<td>' + (t.connected ? ('<strong>' + esc(t.folder_name || '-') + '</strong>' + (t.connected_at ? '<div style="font-size:11px;color:var(--text-muted);">' + esc(t.connected_at.slice(0, 10)) + '</div>' : '')) : '-') + '</td>' +
                  '<td style="font-size:12px;">' + esc(t.jumlah_materi) + ' materi &bull; ' + esc(t.jumlah_tugas) + ' tugas</td>' +
                  '<td style="text-align:right;white-space:nowrap;">' +
                    (t.connected
                      ? '<div style="display:inline-flex;gap:4px;">' +
                          (t.folder_url ? '<a class="btn btn-outline btn-xs" href="' + esc(t.folder_url) + '" target="_blank" rel="noopener">Folder</a>' : '') +
                          '<button type="button" class="btn btn-rose btn-xs" data-action="ap-drive-reset-confirm" data-gid="' + esc(t.guru_id) + '" data-nama="' + esc(t.nama_lengkap) + '">Reset</button>' +
                        '</div>'
                      : '<span style="font-size:11.5px;color:var(--text-muted);">-</span>') +
                  '</td></tr>';
              }).join('') : '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-muted);">' + (ap.ak.loading ? 'Memuat...' : 'Belum ada akun guru aktif.') + '</td></tr>') +
            '</tbody></table></div>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Ringkasan Materi (' + mat.length + ')</h3>' +
              (mat.length ? mat.map(function (m) {
                var linkUrl = safeUrl(m.drive_url || m.url_media);
                return '<div style="padding:11px 0;border-bottom:1px solid var(--border);font-size:12.5px;">' +
                  '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
                    '<div style="min-width:0;flex:1;">' +
                      '<strong style="font-size:13.5px;">' + esc(m.judul) + '</strong>' +
                      '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">' + esc(m.nama_kelas) + ' &bull; ' + esc(m.nama_mapel) + ' &bull; ' + esc(m.nama_guru) + '</div>' +
                    '</div>' +
                    '<div style="display:flex;gap:4px;flex-shrink:0;">' +
                      (linkUrl ? '<a class="btn btn-outline btn-xs" href="' + esc(linkUrl) + '" target="_blank" rel="noopener">Buka</a>' : '') +
                      '<button type="button" class="btn btn-rose btn-xs" data-action="ap-mat-del-confirm" data-id="' + esc(m.id) + '" data-judul="' + esc(m.judul) + '">Hapus</button>' +
                    '</div>' +
                  '</div>' +
                  (m.deskripsi ? '<div style="margin-top:6px;font-size:12px;color:var(--text-sec);line-height:1.45;">' + renderRichText(m.deskripsi) + '</div>' : '') +
                  (linkUrl ? '<div style="margin-top:5px;font-size:11.5px;color:var(--text-muted);word-break:break-all;">Tautan: <a href="' + esc(linkUrl) + '" target="_blank" rel="noopener" style="color:var(--primary-text);text-decoration:underline;">' + esc(linkUrl) + '</a></div>' : '') +
                '</div>';
              }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada materi.</p>') +
            '</div>' +
            '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Ringkasan Tugas (' + tgs.length + ')</h3>' +
              (tgs.length ? tgs.map(function (t) {
                var tSubs = subs.filter(function (x) { return x.tugas_id === t.id; });
                return '<div style="padding:11px 0;border-bottom:1px solid var(--border);font-size:12.5px;">' +
                  '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
                    '<div style="min-width:0;flex:1;">' +
                      '<strong style="font-size:13.5px;">' + esc(t.judul) + '</strong>' +
                      '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">' + esc(t.nama_kelas) + ' &bull; ' + esc(t.nama_mapel) + ' &bull; ' + esc(t.nama_guru || '') + (t.tenggat ? ' &bull; Tenggat: ' + esc(t.tenggat) : '') + ' &bull; ' + tSubs.length + ' dikumpulkan</div>' +
                    '</div>' +
                    '<button type="button" class="btn btn-rose btn-xs" style="flex-shrink:0;" data-action="ap-tgs-del-confirm" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '">Hapus</button>' +
                  '</div>' +
                  (t.instruksi ? '<div style="margin-top:6px;font-size:12px;color:var(--text-sec);line-height:1.45;">' + renderRichText(t.instruksi) + '</div>' : '') +
                '</div>';
              }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada tugas.</p>') +
            '</div>' +
          '</div>' +
        '</div>';
      }

      // Tampilan GURU
      var dInfo = akd.drive_info || null;
      return '<div class="view-enter">' +
        '<div class="page-head"><div><h1 class="page-title">Materi &amp; Tugas</h1><p class="page-sub">Upload materi &amp; terima tugas siswa (maks. 2 MB) langsung ke folder Google Drive Anda.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ap-ak-refresh">Muat Ulang</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="ap-mat-new">+ Materi</button>' +
          '<button type="button" class="btn btn-emerald btn-sm" data-action="ap-tgs-new">+ Tugas</button>' +
        '</div></div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><strong>Google Drive Saya:</strong> ' +
              (dInfo ? badge('Terhubung: ' + (dInfo.folder_name || 'Folder'), 'b-emerald') : badge('Belum Terhubung', 'b-amber')) +
            '</div>' +
            '<p style="font-size:12px;color:var(--text-muted);margin-top:4px;">' +
              (dInfo ? 'File materi &amp; tugas siswa otomatis tersimpan rapi di dalam folder ini (subfolder Materi/ dan Tugas/).' : 'Hubungkan 1 folder Drive milik Anda agar siswa bisa mengunggah file tugas (maks. 2 MB) langsung ke Drive Anda.') +
            '</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            (dInfo && dInfo.folder_url ? '<a class="btn btn-outline btn-sm" href="' + esc(dInfo.folder_url) + '" target="_blank" rel="noopener">Buka Folder</a>' : '') +
            '<button type="button" class="btn btn-primary btn-sm" data-action="ap-drive-conn">' + (dInfo ? 'Ganti Folder' : 'Hubungkan Drive') + '</button>' +
            (dInfo ? '<button type="button" class="btn btn-rose btn-sm" data-action="ap-drive-reset-confirm" data-gid="" data-nama="Google Drive Saya">Putuskan</button>' : '') +
          '</div>' +
        '</div>' +
        (ap.ak.error ? alertBox('error', ap.ak.error) : '') +
        '<div class="grid-2">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Materi Ajar (' + mat.length + ')</h3><button type="button" class="btn btn-primary btn-xs" data-action="ap-mat-new">+ Materi</button></div>' +
            (mat.length ? mat.map(function (m) {
              var linkUrl = safeUrl(m.drive_url || m.url_media);
              return '<div style="padding:11px 0;border-bottom:1px solid var(--border);font-size:12.5px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<strong style="font-size:13.5px;">' + esc(m.judul) + '</strong>' +
                    '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">' + esc(m.nama_kelas) + ' &bull; ' + esc(m.nama_mapel) + (m.tipe_media === 'DRIVE' ? ' &bull; Drive' : '') + '</div>' +
                  '</div>' +
                  '<div style="display:flex;gap:4px;flex-shrink:0;">' +
                    (linkUrl ? '<a class="btn btn-outline btn-xs" href="' + esc(linkUrl) + '" target="_blank" rel="noopener">Buka</a>' : '') +
                    '<button type="button" class="btn btn-rose btn-xs" data-action="ap-mat-del-confirm" data-id="' + esc(m.id) + '" data-judul="' + esc(m.judul) + '">Hapus</button>' +
                  '</div>' +
                '</div>' +
                (m.deskripsi ? '<div style="margin-top:6px;font-size:12px;color:var(--text-sec);line-height:1.45;">' + renderRichText(m.deskripsi) + '</div>' : '') +
                (linkUrl ? '<div style="margin-top:5px;font-size:11.5px;color:var(--text-muted);word-break:break-all;">Tautan: <a href="' + esc(linkUrl) + '" target="_blank" rel="noopener" style="color:var(--primary-text);text-decoration:underline;">' + esc(linkUrl) + '</a></div>' : '') +
              '</div>';
            }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">' + (ap.ak.loading ? 'Memuat...' : 'Belum ada materi.') + '</p>') +
          '</div>' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Tugas &amp; Pengumpulan (' + tgs.length + ')</h3><button type="button" class="btn btn-emerald btn-xs" data-action="ap-tgs-new">+ Tugas</button></div>' +
            (tgs.length ? tgs.map(function (t) {
              var tSubs = subs.filter(function (x) { return x.tugas_id === t.id; });
              return '<div style="padding:11px 0;border-bottom:1px solid var(--border);font-size:12.5px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<strong style="font-size:13.5px;">' + esc(t.judul) + '</strong>' +
                    '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">' + esc(t.nama_kelas) + (t.nama_mapel ? ' &bull; ' + esc(t.nama_mapel) : '') + (t.tenggat ? ' &bull; Tenggat: ' + esc(t.tenggat) : '') + ' &bull; ' + tSubs.length + ' dikumpulkan</div>' +
                  '</div>' +
                  '<div style="display:flex;gap:4px;flex-shrink:0;">' +
                    '<button type="button" class="btn btn-outline btn-xs" data-action="ap-sub-list" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '">Periksa</button>' +
                    '<button type="button" class="btn btn-rose btn-xs" data-action="ap-tgs-del-confirm" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '">Hapus</button>' +
                  '</div>' +
                '</div>' +
                (t.instruksi ? '<div style="margin-top:6px;font-size:12px;color:var(--text-sec);line-height:1.45;">' + renderRichText(t.instruksi) + '</div>' : '') +
              '</div>';
            }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">' + (ap.ak.loading ? 'Memuat...' : 'Belum ada tugas.') + '</p>') +
          '</div>' +
        '</div>' +
      '</div>';
    }
  };

  /* ==================== PESAN ==================== */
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
    return '<div class="' + (isMobile ? '' : 'view-enter') + '"><div class="page-head" style="margin-bottom:12px;"><div><h1 class="page-title" style="font-size:' + (isMobile ? '17px' : '21px') + ';">Pesan &amp; Pengumuman</h1></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + (isStaff ? '<button type="button" class="btn btn-primary btn-xs" data-action="ap-msg-new" data-tipe="PENGUMUMAN">+ Pengumuman</button>' : '') + '<button type="button" class="btn btn-emerald btn-xs" data-action="ap-msg-new" data-tipe="CHAT">+ Pesan Baru</button></div></div>' +
      (ap.msg.error ? alertBox('error', ap.msg.error) : '') + listHtml + '</div>';
  }
  M.pesan = { onEnter: function (s, A) { loadMessages(s, A); }, render: function (s, A) { return renderMessagesBody(s, A, false); }, renderMobile: function (s, A) { return renderMessagesBody(s, A, true); } };

  /* ==================== ASISTEN MODUL AJAR & GEMINI PRIBADI GURU ==================== */
  M.modul_ai = {
    onEnter: function (s, A) { loadModulAI(s, A); },
    render: function (s, A) {
      if (!ap.ai.loaded && !ap.ai.loading && !ap.ai.error) setTimeout(function () { loadModulAI(s, A); }, 0);
      var d = ap.ai.data || {}, items = d.items || [], hasOwn = !!d.has_personal_key;
      var defaultModels = [{ id: 'gemini-helium', label: 'Gemini Helium (Seimbang & Cerdas)' }, { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Cepat & Hemat Kuota)' }, { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Penalaran Mendalam)' }];
      var modelOpts = ap.ai.models.length ? ap.ai.models : defaultModels;
      var modes = [
        ['MODUL_AJAR', 'Modul Ajar Kurikulum Merdeka'],
        ['BANK_SOAL_CSV', 'Pembuat Bank Soal + CSV Siap Ujian'],
        ['LKPD', 'LKPD & Rubrik Penilaian'],
        ['BAHAN_AJAR', 'Ringkasan Bahan Ajar & Ice Breaking'],
        ['DIFERENSIASI', 'Diferensiasi, Remedial & Pengayaan'],
        ['BEBAS', 'Asisten Pedagogi / Prompt Bebas']
      ];

      return '<div class="view-enter">' +
        '<div class="page-head"><div><h1 class="page-title">Asisten AI Mengajar (Gemini)</h1><p class="page-sub">Hubungkan akun Google AI Studio Anda sendiri untuk kuota pribadi dan peran asisten yang lebih luas.</p></div></div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<div>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><strong>Koneksi Akun Gemini Pribadi:</strong> ' +
              (hasOwn ? badge('Terhubung (' + (d.key_mask || '') + ')', 'b-emerald') : badge(d.school_key_available ? 'Memakai Kuota Sekolah (' + (d.terpakai_hari_ini || 0) + '/' + (d.kuota_harian || 10) + ')' : 'Belum Terhubung (Mode Template)', 'b-amber')) +
            '</div>' +
            '<p style="font-size:12px;color:var(--text-muted);margin-top:4px;">Kunci pribadi disimpan terisolasi di server (tidak tampil di Spreadsheet &amp; tidak terlihat pengguna lain). Jangan masukkan nama/data pribadi siswa ke prompt.</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="ap-ai-conn">' + (hasOwn ? 'Ganti API Key' : 'Hubungkan Akun Gemini') + '</button>' +
            (hasOwn ? '<button type="button" class="btn btn-rose btn-sm" data-action="ap-ai-disc">Putuskan</button>' : '') +
          '</div>' +
        '</div>' +
        (ap.ai.error ? alertBox('error', ap.ai.error) : '') +
        (ap.ai.konteksLanjut ? alertBox('info', 'Mode Revisi/Tindak Lanjut aktif dari hasil sebelumnya. Ketik instruksi perbaikan di bawah atau klik Reset.') : '') +
        '<div class="grid-2"><form id="apAiForm" class="card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Buat Konten Pembelajaran</h3>' + (ap.ai.konteksLanjut ? '<button type="button" class="btn btn-soft btn-xs" data-action="ap-ai-reset-ctx">Reset Konteks</button>' : '') + '</div>' +
          '<div class="field"><label class="label">Peran Asisten</label><select class="input" name="mode_peran" id="apAiModeSel">' + modes.map(function (m) { return '<option value="' + m[0] + '"' + (ap.ai.mode === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select></div>' +
          '<div class="grid-2"><div class="field"><label class="label">Mata Pelajaran</label><input class="input" name="mapel" required value="' + esc(ap.ai.draftMapel) + '" placeholder="Matematika" /></div>' +
          '<div class="field"><label class="label">Model Gemini</label><select class="input" name="model">' + modelOpts.map(function (m) { return '<option value="' + esc(m.id) + '"' + (ap.ai.model === m.id ? ' selected' : '') + '>' + esc(m.label) + '</option>'; }).join('') + '</select></div></div>' +
          '<div class="grid-2"><div class="field"><label class="label">Tingkat / Kelas</label><input class="input" name="tingkat" required value="' + esc(ap.ai.draftTingkat || 'Kelas 7') + '" /></div>' +
          (ap.ai.mode === 'BANK_SOAL_CSV'
            ? '<div class="field"><label class="label">Jumlah Soal</label><input class="input" type="number" name="jumlah_soal" min="3" max="25" value="10" /></div>'
            : '<div class="field"><label class="label">Alokasi Waktu</label><input class="input" name="alokasi_waktu" value="2 x 40 Menit" /></div>') + '</div>' +
          '<div class="field"><label class="label">Topik Materi</label><input class="input" name="topik" value="' + esc(ap.ai.draftTopik) + '" placeholder="Contoh: Persamaan Linear Satu Variabel" /></div>' +
          '<div class="field"><label class="label">Instruksi Khusus / Prompt Bebas</label><textarea class="input" name="instruksi_tambahan" rows="3" placeholder="Contoh: Fokuskan pada soal cerita kontekstual, sertakan rubrik, atau buat versi lebih ringkas...">' + esc(ap.ai.draftInstruksi) + '</textarea></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Generate dengan Asisten AI</button></form>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Riwayat Hasil Asisten AI</h3>' +
          (items.length ? items.map(function (m) {
            return '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><strong>' + esc(m.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(m.sumber) + ' &bull; ' + esc(m.dibuat_pada) + '</div></div><button type="button" class="btn btn-outline btn-xs" data-action="ap-ai-view" data-id="' + esc(m.id) + '">Buka</button></div>';
          }).join('') : '<p style="font-size:13px;color:var(--text-muted);">' + (ap.ai.loading ? 'Memuat...' : 'Belum ada riwayat.') + '</p>') + '</div></div></div>';
    }
  };

  /* ==================== MOBILE SISWA / ORTU ==================== */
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
          var url = safeUrl(m.drive_url || m.url_media);
          return '<div style="padding:10px 0;border-bottom:1px solid var(--border);">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div style="min-width:0;flex:1;">' +
                '<strong>' + esc(m.judul) + '</strong>' +
                '<div style="font-size:11.5px;color:var(--text-muted);">' + esc(m.nama_mapel) + ' &bull; ' + esc(m.nama_guru) + '</div>' +
              '</div>' +
              (url ? '<a class="btn btn-outline btn-xs" style="flex-shrink:0;" href="' + esc(url) + '" target="_blank" rel="noopener">Buka</a>' : '') +
            '</div>' +
            (m.deskripsi ? '<div style="margin-top:6px;font-size:12px;color:var(--text-sec);line-height:1.45;">' + renderRichText(m.deskripsi) + '</div>' : '') +
            (url ? '<div style="margin-top:5px;font-size:11.5px;color:var(--text-muted);word-break:break-all;">Tautan: <a href="' + esc(url) + '" target="_blank" rel="noopener" style="color:var(--primary-text);text-decoration:underline;">' + esc(url) + '</a></div>' : '') +
          '</div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada materi aktif.</p>') + '</div>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Tugas Kelas</h3>' +
        (tgs.length ? tgs.map(function (t) {
          var sub = subMap[t.id];
          return '<div style="padding:10px 0;border-bottom:1px solid var(--border);">' +
            '<strong>' + esc(t.judul) + '</strong>' +
            '<div style="font-size:11.5px;color:var(--text-muted);margin:3px 0;">' + esc(t.nama_mapel) + ' &bull; Tenggat: ' + esc(t.tenggat) + '</div>' +
            (t.instruksi ? '<div style="font-size:12px;color:var(--text-sec);line-height:1.45;margin:5px 0 7px;">' + renderRichText(t.instruksi) + '</div>' : '') +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;">' + badge(sub ? sub.status : 'BELUM', sub ? 'b-emerald' : 'b-amber') +
            (isSiswa ? '<button type="button" class="btn btn-primary btn-xs" data-action="ap-tgs-submit" data-id="' + esc(t.id) + '" data-judul="' + esc(t.judul) + '" data-drive="' + (t.guru_drive_connected ? '1' : '0') + '">' + (sub ? 'Perbarui' : 'Kumpulkan') + '</button>' : '') + '</div></div>';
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
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">' + (ap.grades.loading ? 'Memuat nilai...' : 'Belum ada nilai.') + '</p>') + '</div>';
    }
  };

  M._openIzin = function (s, A) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    ap.izinUpload = null;
    openModal({ kind: 'ap_izin_form', siswa_id: anak ? (anak.id || anak.siswa_id || '') : '', nama: anak ? (anak.nama || anak.nama_siswa || '') : '' });
  };
  M._openNotif = function (state, API) {
    API.getNotifications().then(function (r) {
      if (r && r.ok) {
        state.badgePesan = Number(r.badge_pesan || 0); state.badgeSuratMasuk = Number(r.badge_surat_masuk || 0); state.badgeNotif = Number(r.badge_notif || 0);
        openModal({ kind: 'ap_notif', data: r });
      } else toast((r && r.message) || 'Gagal memuat notifikasi.');
    });
  };

  /* ==================== MODALS ==================== */
  M._modals.ap_drive_form = function () {
    var shareEmail = (ap.ak.data && ap.ak.data.share_email) || 'email akun deploy server';
    return modalShell('Hubungkan Google Drive Saya',
      '<div class="alert-box is-info" style="margin-bottom:12px;"><div>' +
        '1. Buat 1 folder di Google Drive Anda (mis. <strong>LMS Materi &amp; Tugas</strong>).<br/>' +
        '2. Klik kanan folder &rarr; <strong>Share</strong> &rarr; tambahkan <code>' + esc(shareEmail) + '</code> sebagai <strong>Editor</strong>.<br/>' +
        '3. Salin link URL folder tersebut lalu tempel di bawah ini.' +
      '</div></div>' +
      '<div id="apDriveErrBox"></div>' +
      '<form id="apDriveForm">' +
        '<div class="field"><label class="label">URL atau ID Folder Google Drive</label><input class="input" name="folder_url" required placeholder="https://drive.google.com/drive/folders/..." /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Verifikasi &amp; Hubungkan</button>' +
      '</form>', 'compact');
  };

  M._modals.ap_drive_reset_confirm = function (m) {
    var isSelf = !m.guru_id;
    return modalShell(isSelf ? 'Putuskan Google Drive?' : 'Reset Google Drive Guru?',
      '<div style="text-align:center;padding:4px 0;">' +
        '<div style="font-size:14px;font-weight:800;margin-bottom:8px;">' + esc(isSelf ? 'Putuskan koneksi folder Drive Anda?' : 'Reset koneksi folder Drive guru ini?') + '</div>' +
        (m.nama ? '<div style="display:inline-flex;padding:5px 14px;border-radius:999px;background:var(--surface-soft);border:1px solid var(--border-strong);font-weight:700;font-size:13px;margin-bottom:12px;">' + esc(m.nama) + '</div>' : '') +
        '<div style="text-align:left;padding:10px 12px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);font-size:12.5px;color:var(--text-sec);margin-bottom:16px;">File yang sudah tersimpan di Google Drive tidak akan dihapus. Guru bisa menghubungkan ulang folder lain kapan saja.</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="modal-close">Batal</button>' +
          '<button type="button" class="btn btn-rose" id="apDriveResetExecBtn" data-action="ap-drive-reset-exec" data-gid="' + esc(m.guru_id || '') + '">' + (isSelf ? 'Ya, Putuskan' : 'Ya, Reset') + '</button>' +
        '</div>' +
      '</div>', 'compact');
  };

  M._modals.ap_ai_key = function () {
    return modalShell('Hubungkan Akun Gemini Pribadi',
      '<div class="alert-box is-info" style="margin-bottom:12px;"><div>1. Buka <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="text-decoration:underline;font-weight:700;">aistudio.google.com/apikey</a> dan masuk dengan akun Google Anda.<br/>2. Klik <strong>Create API key</strong> lalu salin kuncinya (<code>AIza...</code>).<br/>3. Tempel di bawah ini. Server akan langsung memverifikasi kunci &amp; model yang tersedia untuk akun Anda.</div></div>' +
      '<form id="apAiKeyForm"><div class="field"><label class="label">Gemini API Key Anda</label><input class="input" name="api_key" type="password" required placeholder="AIzaSy..." autocomplete="off" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Verifikasi &amp; Hubungkan Akun</button></form>', 'compact');
  };

  M._modals.ap_ai_view = function (m) {
    var csv = extractCsvBlock(m.konten || '');
    var exOpts = (ap.ai.exams || []).map(function (ex) { return '<option value="' + esc(ex.id) + '">' + esc(ex.judul) + '</option>'; }).join('');
    return modalShell(m.judul || 'Hasil Asisten AI',
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="ap-ai-copy">Salin Semua Teks</button>' +
        (csv ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ap-ai-copy-csv">Salin CSV Soal</button>' : '') +
        '<button type="button" class="btn btn-outline btn-xs" data-action="ap-ai-followup">Revisi / Tindak Lanjut</button>' +
      '</div>' +
      (csv && exOpts ? '<form id="apAiImportExamForm" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);margin-bottom:10px;"><select class="input" name="ujian_id" style="flex:1;min-width:180px;">' + exOpts + '</select><button type="submit" class="btn btn-emerald btn-xs">Kirim Soal ke Paket Ujian Ini</button></form>' : '') +
      '<pre id="apAiPre" style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.55;">' + esc(m.konten || '') + '</pre>', 'wide');
  };

  M._modals.ap_izin_form = function (m) {
    return modalShell('Ajukan Sakit / Izin: ' + (m.nama || ''), '<form id="apIzinForm" data-sid="' + esc(m.siswa_id || '') + '">' +
      '<div class="field"><label class="label">Jenis</label><select class="input" name="jenis"><option value="SAKIT">SAKIT</option><option value="IZIN">IZIN</option></select></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai</label><input class="input" type="date" name="tanggal_mulai" required value="' + esc(todayISO()) + '" /></div><div class="field"><label class="label">Selesai</label><input class="input" type="date" name="tanggal_selesai" required value="' + esc(todayISO()) + '" /></div></div>' +
      '<div class="field"><label class="label">Alasan</label><textarea class="input" name="alasan" rows="3" required minlength="3" placeholder="Jelaskan alasan sakit/izin..."></textarea></div>' +
      '<div class="field"><label class="label"><span>Foto Surat / Bukti (Wajib JPG/PNG)</span><span class="badge b-primary">Maks. 500 KB</span></label>' +
        '<input type="file" class="input" id="apIzinFile" name="foto_bukti" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required />' +
        '<div id="apIzinFileInfo" style="margin-top:6px;font-size:11.5px;color:var(--text-muted);">Foto di atas 500 KB akan otomatis dikompres sebelum dikirim.</div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim ke Wali Kelas</button></form>', 'compact');
  };

  M._modals.ap_del_item_confirm = function (m) {
    var isMat = m.jenis === 'MATERI';
    return modalShell(isMat ? 'Hapus Materi Ajar?' : 'Hapus Tugas Kelas?',
      '<div style="text-align:center;padding:4px 0;">' +
        '<div style="font-size:14px;font-weight:800;margin-bottom:8px;">Yakin ingin menghapus ' + (isMat ? 'materi' : 'tugas') + ' ini?</div>' +
        '<div style="display:inline-flex;padding:5px 14px;border-radius:999px;background:var(--surface-soft);border:1px solid var(--border-strong);font-weight:700;font-size:13px;margin-bottom:12px;">' + esc(m.judul || '-') + '</div>' +
        '<div style="text-align:left;padding:10px 12px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);font-size:12.5px;color:var(--text-sec);margin-bottom:16px;">' +
          (isMat ? 'Materi akan langsung dihapus dari daftar guru dan siswa.' : 'Tugas beserta tampilannya akan dihapus dari daftar guru dan siswa.') +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="modal-close">Batal</button>' +
          '<button type="button" class="btn btn-rose" id="apDelItemExecBtn" data-action="ap-item-del-exec" data-jenis="' + esc(m.jenis) + '" data-id="' + esc(m.id) + '">Ya, Hapus</button>' +
        '</div>' +
      '</div>', 'compact');
  };

  function getKelasOptionsForMapel(mapelId) {
    var akd = ap.ak.data || {}, abd = ap.abs.data || {};
    var pairs = Array.isArray(akd.pengajar_pairs) ? akd.pengajar_pairs : [];
    if (pairs.length && mapelId) {
      var seen = {}, list = [];
      for (var i = 0; i < pairs.length; i++) {
        if (pairs[i].mapel_id === mapelId && !seen[pairs[i].kelas_id]) {
          seen[pairs[i].kelas_id] = true;
          list.push({ id: pairs[i].kelas_id, nama_kelas: pairs[i].nama_kelas || pairs[i].kelas_id });
        }
      }
      return list;
    }
    return (akd.kelas_options && akd.kelas_options.length) ? akd.kelas_options : (abd.kelas_options || []);
  }

  function renderKelasCheckboxes(kList) {
    if (!kList || !kList.length) {
      return '<div style="font-size:12px;color:var(--text-muted);">Belum ada kelas yang ditugaskan Admin untuk mapel ini.</div>';
    }
    return kList.map(function (k, idx) {
      return '<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface-elev);cursor:pointer;font-size:12.5px;font-weight:600;">' +
        '<input type="checkbox" name="kelas_ids" value="' + esc(k.id) + '"' + (idx === 0 ? ' checked' : '') + ' />' +
        '<span>' + esc(k.nama_kelas) + '</span>' +
      '</label>';
    }).join('');
  }

  M._modals.ap_mat_form = function () {
    var akd = ap.ak.data || {}, abd = ap.abs.data || {};
    var mOpts = (akd.mapel_options && akd.mapel_options.length) ? akd.mapel_options : (abd.mapel_options || []);
    var kOpts = getKelasOptionsForMapel(mOpts[0] ? mOpts[0].id : '');
    var hasDrive = !!akd.drive_info;
    return modalShell('Tambah Materi Ajar', '<form id="apMatForm">' +
      '<div class="field"><label class="label">Mata Pelajaran</label><select class="input" name="mapel_id" data-ak-mapel-select="1" required>' + (mOpts.length ? mOpts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nama_mapel) + '</option>'; }).join('') : '<option value="">Belum ditugaskan Admin</option>') + '</select></div>' +
      '<div class="field"><label class="label"><span>Target Kelas (pilih 1 atau banyak)</span>' + (kOpts.length > 1 ? '<button type="button" class="btn btn-soft btn-xs" data-action="ap-ak-toggle-all-kelas">Pilih Semua</button>' : '') + '</label>' +
        '<div id="apModalKelasWrap" style="display:flex;flex-wrap:wrap;gap:6px;max-height:130px;overflow-y:auto;padding:4px 0;">' + renderKelasCheckboxes(kOpts) + '</div>' +
      '</div>' +
      '<div class="field"><label class="label">Judul Materi</label><input class="input" name="judul" required /></div>' +
      '<div class="field"><label class="label"><span>Upload File ke Drive Saya (maks. 2 MB)</span>' + (hasDrive ? '<span class="badge b-emerald">Drive Siap</span>' : '<span class="badge b-amber">Drive Belum Terhubung</span>') + '</label>' +
        '<input type="file" class="input" name="file_materi"' + (hasDrive ? '' : ' disabled') + ' /></div>' +
      '<div class="field"><label class="label">Atau Tautan Media (Drive / YouTube / Web)</label><input class="input" name="url_media" placeholder="https://..." /></div>' +
      '<div class="field"><label class="label">Deskripsi</label><textarea class="input" name="deskripsi" rows="2"></textarea></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Terbitkan Materi</button></form>', 'compact');
  };
  M._modals.ap_tgs_form = function () {
    var akd = ap.ak.data || {}, abd = ap.abs.data || {};
    var mOpts = (akd.mapel_options && akd.mapel_options.length) ? akd.mapel_options : (abd.mapel_options || []);
    var kOpts = getKelasOptionsForMapel(mOpts[0] ? mOpts[0].id : '');
    return modalShell('Buat Tugas Kelas', '<form id="apTgsForm">' +
      '<div class="field"><label class="label">Mata Pelajaran</label><select class="input" name="mapel_id" data-ak-mapel-select="1" required>' + (mOpts.length ? mOpts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nama_mapel) + '</option>'; }).join('') : '<option value="">Belum ditugaskan Admin</option>') + '</select></div>' +
      '<div class="field"><label class="label"><span>Target Kelas (pilih 1 atau banyak)</span>' + (kOpts.length > 1 ? '<button type="button" class="btn btn-soft btn-xs" data-action="ap-ak-toggle-all-kelas">Pilih Semua</button>' : '') + '</label>' +
        '<div id="apModalKelasWrap" style="display:flex;flex-wrap:wrap;gap:6px;max-height:130px;overflow-y:auto;padding:4px 0;">' + renderKelasCheckboxes(kOpts) + '</div>' +
      '</div>' +
      '<div class="field"><label class="label">Judul Tugas</label><input class="input" name="judul" required /></div>' +
      '<div class="field"><label class="label">Tenggat</label><input class="input" type="date" name="tenggat" required value="' + esc(todayISO()) + '" /></div>' +
      '<div class="field"><label class="label">Instruksi</label><textarea class="input" name="instruksi" rows="3"></textarea></div>' +
      '<button type="submit" class="btn btn-emerald btn-block">Terbitkan Tugas</button></form>', 'compact');
  };
  M._modals.ap_sub_list = function (m) {
    var subs = ((ap.ak.data && ap.ak.data.submissions) || []).filter(function (s) { return s.tugas_id === m.tugas_id; });
    return modalShell('Pengumpulan Tugas: ' + (m.judul || ''), '<div class="table-wrap"><table class="data-table" style="min-width:0;"><thead><tr><th>Siswa</th><th>Jawaban &amp; File</th><th>Nilai</th><th style="text-align:right;">Nilai Baru</th></tr></thead><tbody>' +
      (subs.length ? subs.map(function (s) {
        return '<tr><td><strong>' + esc(s.nama_siswa) + '</strong><div style="font-size:11px;">' + esc(s.status) + '</div></td>' +
          '<td style="font-size:12px;">' + esc(s.catatan_siswa || '-') + (s.drive_url ? '<div style="margin-top:4px;"><a class="btn btn-outline btn-xs" href="' + esc(s.drive_url) + '" target="_blank" rel="noopener">Buka File Drive</a></div>' : '') + '</td>' +
          '<td class="tabular"><strong>' + esc(s.nilai !== '' ? s.nilai : '-') + '</strong></td>' +
          '<td style="text-align:right;"><form class="apGradeSubForm" data-id="' + esc(s.id) + '" style="display:inline-flex;gap:4px;"><input class="input" type="number" name="nilai" min="0" max="100" style="width:72px;padding:4px 8px;" required value="' + esc(s.nilai || 0) + '" /><button type="submit" class="btn btn-primary btn-xs">Simpan</button></form></td></tr>';
      }).join('') : '<tr><td colspan="4" style="text-align:center;padding:18px;">Belum ada yang mengumpulkan.</td></tr>') + '</tbody></table></div>', 'wide');
  };
  M._modals.ap_tgs_submit = function (m) {
    var canUpload = m.drive_ready !== false;
    return modalShell('Kumpulkan Tugas: ' + (m.judul || ''), '<form id="apSubmitTgsForm" data-id="' + esc(m.tugas_id) + '">' +
      '<div class="field"><label class="label"><span>Unggah File (maks. 2 MB)</span>' + (canUpload ? '' : '<span class="badge b-amber">Drive Guru Belum Aktif</span>') + '</label>' +
        '<input type="file" class="input" name="file_tugas"' + (canUpload ? '' : ' disabled') + ' /></div>' +
      '<div class="field"><label class="label">Jawaban / Tautan (opsional jika unggah file)</label><textarea class="input" name="catatan_siswa" rows="3"></textarea></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim Tugas</button></form>', 'compact');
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
  M._modals.ap_notif = function (m) {
    var d = m.data || {}, items = d.items || [];
    return modalShell('Notifikasi (' + Number(d.badge_notif || 0) + ')',
      (d.badge_surat_masuk > 0 ? alertBox('warn', 'Terdapat ' + d.badge_surat_masuk + ' pengajuan Sakit/Izin menunggu verifikasi.') : '') +
      (items.length ? items.map(function (it) { return '<div style="padding:10px 0;border-bottom:1px solid var(--border);"><strong>' + esc(it.judul) + '</strong><p style="font-size:12.5px;color:var(--text-muted);">' + esc(it.deskripsi) + '</p></div>'; }).join('') : '<p style="font-size:13px;color:var(--text-muted);">Tidak ada pesan baru.</p>'), 'compact');
  };

  document.addEventListener('change', function (e) {
    if (!e.target) return;
    var tid = e.target.id;
    if (e.target.getAttribute && e.target.getAttribute('data-ak-mapel-select') === '1') {
      var wrap = document.getElementById('apModalKelasWrap');
      if (wrap) wrap.innerHTML = renderKelasCheckboxes(getKelasOptionsForMapel(e.target.value));
      return;
    }
    if (tid === 'apAiModeSel') {
      var frm = document.getElementById('apAiForm');
      if (frm) {
        ap.ai.draftMapel = frm.mapel.value;
        ap.ai.draftTingkat = frm.tingkat.value;
        ap.ai.draftTopik = frm.topik.value;
        ap.ai.draftInstruksi = frm.instruksi_tambahan.value;
      }
      ap.ai.mode = e.target.value;
      rerender(true);
    } else if (tid === 'apAbsKelas' || tid === 'apAbsMapel' || tid === 'apAbsTgl') {
      var t = document.getElementById('apAbsTgl'), k = document.getElementById('apAbsKelas'), mp = document.getElementById('apAbsMapel');
      if (t) ap.abs.tanggal = t.value;
      if (k) ap.abs.kelasId = k.value;
      if (tid === 'apAbsKelas') ap.abs.mapelId = '';
      else if (mp) ap.abs.mapelId = mp.value;
      loadAttendance(core().state, core().API);
    } else if (tid === 'apIzinFile') {
      var infoEl = document.getElementById('apIzinFileInfo');
      var file = (e.target.files && e.target.files[0]) ? e.target.files[0] : null;
      ap.izinUpload = null;
      if (!file) {
        if (infoEl) infoEl.innerHTML = 'Foto bukti (JPG/PNG) wajib dilampirkan.';
        return;
      }
      if (infoEl) infoEl.innerHTML = 'Memproses &amp; mengompres foto...';
      compressIzinImage(file).then(function (res) {
        if (!res.ok) {
          ap.izinUpload = null;
          e.target.value = '';
          if (infoEl) infoEl.innerHTML = '<span style="color:var(--rose-text);font-weight:700;">' + esc(res.message) + '</span>';
          toast(res.message);
          return;
        }
        ap.izinUpload = res;
        var kbOrig = Math.round(res.orig_size / 1024);
        var kbFinal = Math.round(res.ukuran_byte / 1024);
        var note = res.orig_size > MAX_IZIN_BYTES
          ? ('Terkompres otomatis: ' + kbOrig + ' KB &rarr; <strong>' + kbFinal + ' KB</strong>')
          : ('Ukuran siap kirim: <strong>' + kbFinal + ' KB</strong>');
        if (infoEl) {
          infoEl.innerHTML = '<div style="color:var(--emerald-text);margin-bottom:6px;">' + note + ' (' + esc(res.file_name) + ')</div>' +
            '<img src="' + res.data_url + '" alt="Preview" style="max-height:110px;border-radius:10px;border:1px solid var(--border);" />';
        }
      });
    }
  });

  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ap-') !== 0) { if (typeof prevClick === 'function') prevClick(act, el, evt, state, API); return; }
    if (act === 'ap-abs-tab') {
      ap.abs.subTab = el.getAttribute('data-tab') || 'absen';
      rerender(true);
    } else if (act === 'ap-abs-load') {
      var t = document.getElementById('apAbsTgl'), k = document.getElementById('apAbsKelas'), mp = document.getElementById('apAbsMapel');
      if (t) ap.abs.tanggal = t.value; if (k) ap.abs.kelasId = k.value; if (mp) ap.abs.mapelId = mp.value;
      loadAttendance(state, API);
    } else if (act === 'ap-abs-pdf') {
      downloadAbsensiPdf(state);
    } else if (act === 'ap-izin-ver') {
      API.verifyIzin({ izin_id: el.getAttribute('data-id'), status: el.getAttribute('data-st') }).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAttendance(state, API); });
    } else if (act === 'ap-ak-refresh') {
      loadAcademic(state, API);
      if (state.auth && state.auth.user && String(state.auth.user.peran).toUpperCase() === 'GURU') ensureMateriOptions(state, API);
    } else if (act === 'ap-ak-toggle-all-kelas') {
      var kWrap = document.getElementById('apModalKelasWrap');
      if (kWrap) {
        var boxes = kWrap.querySelectorAll('input[name="kelas_ids"]');
        var allChecked = boxes.length > 0 && Array.prototype.every.call(boxes, function (b) { return b.checked; });
        Array.prototype.forEach.call(boxes, function (b) { b.checked = !allChecked; });
        el.textContent = allChecked ? 'Pilih Semua' : 'Batal Semua';
      }
    } else if (act === 'ap-drive-conn') {
      openModal({ kind: 'ap_drive_form' });
    } else if (act === 'ap-drive-reset-confirm') {
      openModal({ kind: 'ap_drive_reset_confirm', guru_id: el.getAttribute('data-gid') || '', nama: el.getAttribute('data-nama') || '' });
    } else if (act === 'ap-drive-reset-exec') {
      var rBtn = document.getElementById('apDriveResetExecBtn');
      if (rBtn) { rBtn.disabled = true; rBtn.classList.add('is-loading'); }
      driveCall(API, 'resetTeacherDriveFolder', { guru_id: el.getAttribute('data-gid') || '' }).then(function (r) {
        toast((r && r.message) || 'Selesai.');
        if (r && r.ok) { closeModal(); loadAcademic(state, API); }
        else if (rBtn) { rBtn.disabled = false; rBtn.classList.remove('is-loading'); }
      });
    } else if (act === 'ap-mat-new') {
      ensureMateriOptions(state, API);
      openModal({ kind: 'ap_mat_form' });
    } else if (act === 'ap-tgs-new') {
      ensureMateriOptions(state, API);
      openModal({ kind: 'ap_tgs_form' });
    } else if (act === 'ap-mat-del-confirm') {
      openModal({ kind: 'ap_del_item_confirm', jenis: 'MATERI', id: el.getAttribute('data-id') || '', judul: el.getAttribute('data-judul') || '' });
    } else if (act === 'ap-tgs-del-confirm') {
      openModal({ kind: 'ap_del_item_confirm', jenis: 'TUGAS', id: el.getAttribute('data-id') || '', judul: el.getAttribute('data-judul') || '' });
    } else if (act === 'ap-item-del-exec') {
      var delBtn = document.getElementById('apDelItemExecBtn');
      if (delBtn) { delBtn.disabled = true; delBtn.classList.add('is-loading'); }
      var jns = el.getAttribute('data-jenis');
      var itemId = el.getAttribute('data-id') || '';
      var reqP = (jns === 'MATERI') ? API.deleteMateri(itemId) : API.deleteTugas(itemId);
      reqP.then(function (r) {
        toast((r && r.message) || 'Selesai.');
        if (r && r.ok) { closeModal(); loadAcademic(state, API); }
        else if (delBtn) { delBtn.disabled = false; delBtn.classList.remove('is-loading'); }
      });
    } else if (act === 'ap-sub-list') {
      openModal({ kind: 'ap_sub_list', tugas_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'ap-tgs-submit') {
      openModal({ kind: 'ap_tgs_submit', tugas_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul'), drive_ready: el.getAttribute('data-drive') === '1' });
    } else if (act === 'ap-msg-new') {
      openModal({ kind: 'ap_msg_form', tipe: el.getAttribute('data-tipe') || 'CHAT' });
    } else if (act === 'ap-msg-read') {
      API.markMessageRead(el.getAttribute('data-id')).then(function (r) { if (r && r.ok) loadMessages(state, API); });
    } else if (act === 'ap-ai-conn') {
      openModal({ kind: 'ap_ai_key' });
    } else if (act === 'ap-ai-disc') {
      API.deleteTeacherGeminiKey().then(function (r) { toast((r && r.message) || 'Diputuskan.'); if (r && r.ok) { ap.ai.models = []; loadModulAI(state, API); } });
    } else if (act === 'ap-ai-reset-ctx') {
      ap.ai.konteksLanjut = '';
      rerender(true);
    } else if (act === 'ap-ai-view') {
      var mod = ((ap.ai.data && ap.ai.data.items) || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (mod) { ap.ai.currentView = mod; openModal({ kind: 'ap_ai_view', judul: mod.judul, konten: mod.konten_modul }); }
    } else if (act === 'ap-ai-copy') {
      var pre = document.getElementById('apAiPre');
      if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.textContent).then(function () { toast('Teks disalin.'); });
    } else if (act === 'ap-ai-copy-csv') {
      var preCsv = document.getElementById('apAiPre'), cTxt = preCsv ? extractCsvBlock(preCsv.textContent) : '';
      if (cTxt && navigator.clipboard) navigator.clipboard.writeText(cTxt).then(function () { toast('CSV soal disalin! Siap ditempel ke Bank Soal.'); });
    } else if (act === 'ap-ai-followup') {
      var p2 = document.getElementById('apAiPre');
      ap.ai.konteksLanjut = p2 ? p2.textContent : '';
      if (ap.ai.currentView) { ap.ai.draftMapel = ap.ai.currentView.mapel_id || ap.ai.draftMapel; ap.ai.draftTopik = ap.ai.currentView.topik || ap.ai.draftTopik; }
      closeModal(); rerender(true); toast('Ketik instruksi revisi/lanjutan lalu klik Generate.');
    }
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '', isGradeSub = form.classList && form.classList.contains('apGradeSubForm');
    if (fid.indexOf('ap') !== 0 && !isGradeSub) { if (typeof prevSubmit === 'function') prevSubmit(form, state, API); return; }
    var fd = new FormData(form);
    lockSubmit(form, true);
    var done = function () { lockSubmit(form, false); };

    if (fid === 'apDriveForm') {
      var dErr = document.getElementById('apDriveErrBox');
      if (dErr) dErr.innerHTML = '';
      driveCall(API, 'saveTeacherDriveFolder', { folder_url: String(fd.get('folder_url') || '').trim() }).then(function (r) {
        done();
        if (r && r.ok) { toast(r.message || 'Google Drive terhubung.'); closeModal(); loadAcademic(state, API); }
        else {
          var msg = (r && r.message) || 'Gagal menghubungkan Google Drive.';
          if (dErr) dErr.innerHTML = alertBox('error', msg);
          toast(msg);
        }
      });
    } else if (fid === 'apAbsForm') {
      var students = (ap.abs.data && ap.abs.data.students) || [];
      API.saveAttendance({
        kelas_id: ap.abs.kelasId,
        tanggal: ap.abs.tanggal,
        mode: ap.abs.mode,
        mapel_id: ap.abs.mapelId,
        records: students.map(function (st) {
          return {
            siswa_id: st.siswa_id,
            status: String(fd.get('st_' + st.siswa_id) || 'HADIR'),
            keterangan: ''
          };
        })
      }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAttendance(state, API); });
    } else if (fid === 'apIzinForm') {
      var fInput = document.getElementById('apIzinFile');
      var fObj = (fInput && fInput.files && fInput.files[0]) ? fInput.files[0] : null;
      var readyPromise = ap.izinUpload ? Promise.resolve(ap.izinUpload) : compressIzinImage(fObj);
      readyPromise.then(function (fr) {
        if (!fr || !fr.ok) {
          done();
          return toast((fr && fr.message) || 'Foto surat/bukti (JPG/PNG, maks. 500 KB) wajib dilampirkan.');
        }
        API.submitIzin({
          siswa_id: form.getAttribute('data-sid') || '',
          jenis: String(fd.get('jenis') || 'SAKIT'),
          tanggal_mulai: String(fd.get('tanggal_mulai') || ''),
          tanggal_selesai: String(fd.get('tanggal_selesai') || ''),
          alasan: String(fd.get('alasan') || '').trim(),
          file_base64: fr.file_base64,
          file_name: fr.file_name,
          mime_type: fr.mime_type,
          ukuran_byte: fr.ukuran_byte
        }).then(function (r) {
          done();
          toast((r && r.message) || 'Selesai.');
          if (r && r.ok) { ap.izinUpload = null; closeModal(); }
        });
      });
    } else if (fid === 'apMatForm') {
      var matKelasIds = Array.prototype.slice.call(form.querySelectorAll('input[name="kelas_ids"]:checked')).map(function (c) { return c.value; });
      if (!matKelasIds.length) { done(); return toast('Pilih minimal 1 kelas tujuan.'); }
      var matFileInp = form.elements.file_materi;
      var matFile = (matFileInp && matFileInp.files && matFileInp.files[0]) ? matFileInp.files[0] : null;
      readFileAsBase64(matFile).then(function (fr) {
        if (!fr.ok) { done(); return toast(fr.message); }
        var p = {
          kelas_ids: matKelasIds,
          kelas_id: matKelasIds[0],
          mapel_id: String(fd.get('mapel_id') || ''),
          judul: String(fd.get('judul') || '').trim(),
          url_media: String(fd.get('url_media') || '').trim(),
          deskripsi: String(fd.get('deskripsi') || '').trim()
        };
        if (!fr.empty) { p.file_base64 = fr.file_base64; p.file_name = fr.file_name; p.mime_type = fr.mime_type; }
        API.saveMateri(p).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); } });
      });
    } else if (fid === 'apTgsForm') {
      var tgsKelasIds = Array.prototype.slice.call(form.querySelectorAll('input[name="kelas_ids"]:checked')).map(function (c) { return c.value; });
      if (!tgsKelasIds.length) { done(); return toast('Pilih minimal 1 kelas tujuan.'); }
      API.saveTugas({
        kelas_ids: tgsKelasIds,
        kelas_id: tgsKelasIds[0],
        mapel_id: String(fd.get('mapel_id') || ''),
        judul: String(fd.get('judul') || '').trim(),
        tenggat: String(fd.get('tenggat') || ''),
        instruksi: String(fd.get('instruksi') || '').trim()
      }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); } });
    } else if (fid === 'apSubmitTgsForm') {
      var tgsFileInp = form.elements.file_tugas;
      var tgsFile = (tgsFileInp && tgsFileInp.files && tgsFileInp.files[0]) ? tgsFileInp.files[0] : null;
      readFileAsBase64(tgsFile).then(function (fr) {
        if (!fr.ok) { done(); return toast(fr.message); }
        var p = { tugas_id: form.getAttribute('data-id'), catatan_siswa: String(fd.get('catatan_siswa') || '').trim() };
        if (!fr.empty) { p.file_base64 = fr.file_base64; p.file_name = fr.file_name; p.mime_type = fr.mime_type; }
        if (!p.catatan_siswa && fr.empty) { done(); return toast('Isi jawaban/tautan atau pilih file tugas (maks. 2 MB).'); }
        API.submitTugas(p).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAcademic(state, API); } });
      });
    } else if (isGradeSub) {
      API.gradeTugas({ submission_id: form.getAttribute('data-id'), nilai: Number(fd.get('nilai')) || 0 }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAcademic(state, API); });
    } else if (fid === 'apMsgForm') {
      API.sendMessage({ tipe: form.getAttribute('data-tipe'), kelas_id: String(fd.get('kelas_id') || ''), penerima_id: String(fd.get('penerima_id') || ''), judul: String(fd.get('judul') || '').trim(), isi: String(fd.get('isi') || '').trim() }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMessages(state, API); } });
    } else if (fid === 'apAiKeyForm') {
      API.saveTeacherGeminiKey(String(fd.get('api_key') || '').trim()).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.');
        if (r && r.ok) {
          if (Array.isArray(r.models) && r.models.length) { ap.ai.models = r.models; ap.ai.model = r.models[0].id; }
          closeModal(); loadModulAI(state, API);
        }
      });
    } else if (fid === 'apAiForm') {
      ap.ai.mode = String(fd.get('mode_peran') || 'MODUL_AJAR');
      ap.ai.model = String(fd.get('model') || 'gemini-helium');
      ap.ai.draftMapel = String(fd.get('mapel') || '').trim();
      ap.ai.draftTingkat = String(fd.get('tingkat') || 'Kelas 7').trim();
      ap.ai.draftTopik = String(fd.get('topik') || '').trim();
      ap.ai.draftInstruksi = String(fd.get('instruksi_tambahan') || '').trim();
      API.generateModuleAI({
        mode_peran: ap.ai.mode, model: ap.ai.model,
        mapel: ap.ai.draftMapel, tingkat: ap.ai.draftTingkat,
        alokasi_waktu: String(fd.get('alokasi_waktu') || '2 x 40 Menit').trim(),
        jumlah_soal: Number(fd.get('jumlah_soal')) || 5,
        topik: ap.ai.draftTopik, instruksi_tambahan: ap.ai.draftInstruksi,
        konteks_lanjut: ap.ai.konteksLanjut
      }).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.');
        if (r && r.ok && r.modul) {
          ap.ai.konteksLanjut = '';
          ap.ai.currentView = r.modul;
          loadModulAI(state, API);
          openModal({ kind: 'ap_ai_view', judul: r.modul.judul, konten: r.modul.konten_modul });
        }
      });
    } else if (fid === 'apAiImportExamForm') {
      var preEl = document.getElementById('apAiPre'), qs = parseQuestionsCsv(preEl ? extractCsvBlock(preEl.textContent) : '');
      if (!qs.length) { done(); return toast('Format CSV soal tidak terbaca.'); }
      window.LMS_API.saveExamQuestions({ ujian_id: String(fd.get('ujian_id') || ''), questions: qs }).then(function (r) {
        done(); toast(r && r.ok ? (r.saved + ' soal dikirim ke Paket Ujian!') : ((r && r.message) || 'Gagal mengirim soal.'));
      });
    }
  };
})();
