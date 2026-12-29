/**
 * mod-keuangan.js — Keuangan Dua Laci, Koreksi Audit, Ekspor Excel 2-Sheet & Cetak PDF A4 (v8.2)
 */
(function () {
  'use strict';
  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};
  M._resets = M._resets || [];
  if (!M._resetAll) M._resetAll = function () { M._resets.forEach(function (f) { try { f(); } catch (e) {} }); };

  function core() { return window.LMS_CORE || {}; }
  function esc(v) { return typeof core().escapeHTML === 'function' ? core().escapeHTML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function xmlEsc(v) { return typeof core().escapeXML === 'function' ? core().escapeXML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
  function rp(n) { return typeof core().rp === 'function' ? core().rp(n) : ('Rp' + (Number(n) || 0).toLocaleString('id-ID')); }
  function todayISO() { return typeof core().todayISO === 'function' ? core().todayISO() : new Date().toISOString().slice(0, 10); }
  function toast(m) { if (typeof core().showToast === 'function') core().showToast(m); }
  function rerender(i) { if (typeof core().render === 'function') core().render(i ? { instant: true } : undefined); }
  function openModal(o) { core().state.modal = o; if (typeof core().renderModal === 'function') core().renderModal(); }
  function closeModal() { if (typeof core().closeModalAnimated === 'function') core().closeModalAnimated(); }
  function isArchive(s) { return !!(s.tahunAjaran && (s.tahunAjaran.is_archive_mode || s.tahunAjaran.is_arsip || s.tahunAjaran.status === 'ARSIP')); }
  function lockSubmit(form, busy) { var b = form && form.querySelector('button[type="submit"]'); if (b) { b.disabled = !!busy; b.classList.toggle('is-loading', !!busy); } }
  function alertBox(k, m) { return '<div class="alert-box is-' + k + '" style="margin-bottom:12px;"><div>' + esc(m) + '</div></div>'; }
  function badge(t, c) { return '<span class="badge ' + c + '">' + esc(t) + '</span>'; }
  function modalShell(title, body, w) {
    return '<div class="modal-root" data-backdrop="1"><div class="modal-sheet ' + (w || '') + '"><div class="sheet-handle-zone"><div class="sheet-handle"></div></div>' +
      '<div class="m-head"><div><div class="m-title">' + esc(title) + '</div></div><button type="button" class="m-close" data-action="modal-close" aria-label="Tutup">&times;</button></div>' +
      '<div class="m-body">' + body + '</div></div></div>';
  }

  function downloadExcel2Sheet(filename, sheet1Name, hdr1, rows1, sheet2Name, hdr2, rows2) {
    function buildSheet(name, hdr, rows) {
      var rXml = '<Row>' + hdr.map(function (h) { return '<Cell ss:StyleID="hdr"><Data ss:Type="String">' + xmlEsc(h) + '</Data></Cell>'; }).join('') + '</Row>';
      rows.forEach(function (row) {
        rXml += '<Row>' + row.map(function (cell) {
          var isNum = typeof cell === 'number' && isFinite(cell);
          var safeStr = isNum ? String(cell) : String(cell == null ? '' : cell).replace(/^[=+\-@\t\r]/, "'$&");
          return '<Cell><Data ss:Type="' + (isNum ? 'Number' : 'String') + '">' + xmlEsc(safeStr) + '</Data></Cell>';
        }).join('') + '</Row>';
      });
      return '<Worksheet ss:Name="' + xmlEsc(name.slice(0, 31)) + '"><Table>' + rXml + '</Table></Worksheet>';
    }
    var xml = '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Styles><Style ss:ID="hdr"><Font ss:Bold="1"/></Style></Styles>' +
      buildSheet(sheet1Name, hdr1, rows1) + buildSheet(sheet2Name, hdr2, rows2) + '</Workbook>';
    var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function initKs() {
    return {
      tb: { loading: false, loaded: false, error: '', data: null, kelasId: '', search: '' },
      prg: { loading: false, loaded: false, error: '', data: null, kelasId: '', programId: '', search: '' },
      my: { loading: false, loaded: false, error: '', data: null, lastSid: '' }
    };
  }
  var ks = initKs();
  M._resets.push(function () { ks = initKs(); });

  function refreshHome() { if (typeof core().loadStaffHomeSummary === 'function') core().loadStaffHomeSummary(); }
  function loadTabungan(state, API) {
    if (ks.tb.loading) return;
    ks.tb.loading = true; ks.tb.error = '';
    API.getTabunganDashboard({ kelas_id: ks.tb.kelasId }).then(function (r) {
      ks.tb.loading = false;
      if (r && r.ok) { ks.tb.data = r; ks.tb.loaded = true; state.tbData = r; } else ks.tb.error = (r && r.message) || 'Gagal memuat tabungan.';
      rerender(true);
    });
  }
  function loadProgram(state, API) {
    if (ks.prg.loading) return;
    ks.prg.loading = true; ks.prg.error = '';
    API.getProgramDashboard({ kelas_id: ks.prg.kelasId, program_id: ks.prg.programId }).then(function (r) {
      ks.prg.loading = false;
      if (r && r.ok) {
        ks.prg.data = r; ks.prg.loaded = true; state.prgData = r;
        if (!ks.prg.programId && r.selected_program) ks.prg.programId = r.selected_program.id;
      } else ks.prg.error = (r && r.message) || 'Gagal memuat program.';
      rerender(true);
    });
  }
  function loadMyFinance(state, API) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    if (!sid || ks.my.loading) return;
    ks.my.loading = true; ks.my.error = ''; ks.my.lastSid = sid;
    API.getMyFinance(sid).then(function (r) {
      ks.my.loading = false;
      if (r && r.ok) { ks.my.data = r; ks.my.loaded = true; state.myFinData = r; } else ks.my.error = (r && r.message) || 'Gagal memuat keuangan.';
      rerender(true);
    });
  }

  M.tabungan = {
    onEnter: function (s, A) { loadTabungan(s, A); },
    render: function (s, A) {
      if (!ks.tb.loaded && !ks.tb.loading && !ks.tb.error) setTimeout(function () { loadTabungan(s, A); }, 0);
      var d = ks.tb.data, kpi = (d && d.kpi) || { total_saldo: 0, rata_rata_saldo: 0, total_penarikan: 0, jumlah_siswa: 0, jumlah_transaksi_aktif: 0 };
      var kOpts = (d && d.kelas_options) || [], q = ks.tb.search.toLowerCase();
      var students = ((d && d.students) || []).filter(function (x) { return !q || (x.nama_siswa + ' ' + x.nis + ' ' + x.nama_kelas).toLowerCase().indexOf(q) !== -1; });
      var arch = isArchive(s);

      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Tabungan Siswa</h1><p class="page-sub">Laci 1 — saldo aktif, transaksi setor/tarik, koreksi audit, ekspor Excel 2-sheet &amp; cetak PDF A4.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-outline btn-sm" data-action="ku-export-xls" data-jenis="TABUNGAN">Excel (.xls)</button><button type="button" class="btn btn-outline btn-sm" data-action="ku-export-pdf" data-jenis="TABUNGAN">Cetak A4 / PDF</button><button type="button" class="btn btn-emerald btn-sm" data-action="ku-tb-new"' + (arch ? ' disabled' : '') + '>+ Catat Setor/Tarik</button></div></div>' +
        (ks.tb.error ? alertBox('error', ks.tb.error) : '') +
        '<div class="kpi-grid-3"><div class="card kpi-mini"><div class="kpi-mini-label">Total Saldo Aktif</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + esc(rp(kpi.total_saldo)) + '</div><div class="kpi-mini-sub">' + kpi.jumlah_siswa + ' siswa &bull; ' + kpi.jumlah_transaksi_aktif + ' tx</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Rata-rata Saldo</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.rata_rata_saldo)) + '</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Total Penarikan</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + esc(rp(kpi.total_penarikan)) + '</div></div></div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;"><div style="flex:1;min-width:180px;"><label class="label">Cari Siswa</label><input type="search" class="input" id="kuTbSearch" value="' + esc(ks.tb.search) + '" /></div>' +
          (kOpts.length > 1 ? '<div style="min-width:150px;"><label class="label">Kelas</label><select class="input" id="kuTbKelas"><option value="">Semua</option>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ks.tb.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ku-tb-filter">Terapkan</button></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Siswa</th><th>Kelas</th><th style="text-align:right;">Setor</th><th style="text-align:right;">Tarik</th><th style="text-align:right;">Saldo</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (students.length ? students.map(function (st) {
          return '<tr><td><strong>' + esc(st.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(st.jumlah_transaksi || 0) + ' tx &bull; ' + esc(st.terakhir_transaksi || '-') + '</div></td><td>' + esc(st.nama_kelas || '-') + '</td><td style="text-align:right;" class="tabular">' + esc(rp(st.total_setor)) + '</td><td style="text-align:right;" class="tabular">' + esc(rp(st.total_tarik)) + '</td><td style="text-align:right;font-weight:800;" class="tabular">' + esc(rp(st.saldo)) + '</td><td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-outline btn-xs" data-action="ku-tb-ledger" data-sid="' + esc(st.siswa_id) + '" data-nama="' + esc(st.nama_siswa) + '">Buku Besar</button> ' + (!arch ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ku-tb-quick" data-sid="' + esc(st.siswa_id) + '" data-nama="' + esc(st.nama_siswa) + '">+ Tx</button>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:22px;color:var(--text-muted);">' + (ks.tb.loading ? 'Memuat...' : 'Belum ada data.') + '</td></tr>') + '</tbody></table></div></div>';
    }
  };

  M.program = {
    onEnter: function (s, A) { loadProgram(s, A); },
    render: function (s, A) {
      if (!ks.prg.loaded && !ks.prg.loading && !ks.prg.error) setTimeout(function () { loadProgram(s, A); }, 0);
      var d = ks.prg.data, programs = (d && d.programs) || [], sel = (d && d.selected_program) || null;
      var kpi = (d && d.kpi) || { target_total: 0, terkumpul: 0, disetor: 0, sisa_belum_disetor: 0, lunas_count: 0, cicilan_count: 0 };
      var kOpts = (d && d.kelas_options) || [], q = ks.prg.search.toLowerCase();
      var students = ((d && d.students) || []).filter(function (x) { return !q || (x.nama_siswa + ' ' + x.nama_kelas).toLowerCase().indexOf(q) !== -1; });
      var setoran = (d && d.setoran_manual) || [], arch = isArchive(s);

      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Program Sekolah</h1><p class="page-sub">Laci 2 — pembayaran siswa, koreksi audit kuitansi, serah terima bendahara, &amp; ekspor laporan.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' + (sel ? '<button type="button" class="btn btn-outline btn-sm" data-action="ku-export-xls" data-jenis="PROGRAM">Excel (.xls)</button><button type="button" class="btn btn-outline btn-sm" data-action="ku-export-pdf" data-jenis="PROGRAM">Cetak A4 / PDF</button>' : '') +
        (sel && !arch ? '<button type="button" class="btn btn-outline btn-sm" data-action="ku-setoran-new">+ Setor Bendahara</button><button type="button" class="btn btn-primary btn-sm" data-action="ku-pay-new">+ Pembayaran</button>' : '') + '</div></div>' +
        (ks.prg.error ? alertBox('error', ks.prg.error) : '') +
        (programs.length ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' + programs.map(function (p) {
          return '<button type="button" class="btn btn-sm ' + (sel && sel.id === p.id ? 'btn-primary' : 'btn-outline') + '" data-action="ku-prg-select" data-id="' + esc(p.id) + '">' + esc(p.nama_program) + (p.perlu_setoran_susulan ? ' (Sisa Kas)' : '') + '</button>';
        }).join('') + '</div>' : '<div class="card" style="margin-bottom:14px;">' + (ks.prg.loading ? 'Memuat...' : 'Belum ada program aktif.') + '</div>') +
        (sel ? '<div class="kpi-grid-4"><div class="card kpi-mini"><div class="kpi-mini-label">Target Total</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.target_total)) + '</div><div class="kpi-mini-sub">' + esc(rp(sel.target_nominal)) + ' / siswa</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Terkumpul</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + esc(rp(kpi.terkumpul)) + '</div><div class="kpi-mini-sub">' + kpi.lunas_count + ' lunas &bull; ' + kpi.cicilan_count + ' cicil</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Sudah Disetor</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.disetor)) + '</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Sisa Belum Disetor</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + esc(rp(kpi.sisa_belum_disetor)) + '</div></div></div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;"><div style="flex:1;min-width:180px;"><label class="label">Cari Siswa</label><input type="search" class="input" id="kuPrgSearch" value="' + esc(ks.prg.search) + '" /></div>' +
          (kOpts.length > 1 ? '<div style="min-width:150px;"><label class="label">Kelas</label><select class="input" id="kuPrgKelas"><option value="">Semua</option>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ks.prg.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ku-prg-filter">Terapkan</button></div>' +
        '<div class="table-wrap" style="margin-bottom:16px;"><table class="data-table"><thead><tr><th>Siswa</th><th>Kelas</th><th style="text-align:right;">Dibayar</th><th style="text-align:right;">Sisa</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (students.length ? students.map(function (st) {
          var cls = st.status_bayar === 'LUNAS' ? 'b-emerald' : (st.status_bayar === 'CICILAN' ? 'b-amber' : 'b-muted');
          return '<tr><td><strong>' + esc(st.nama_siswa) + '</strong></td><td>' + esc(st.nama_kelas || '-') + '</td><td style="text-align:right;" class="tabular">' + esc(rp(st.total_bayar)) + '</td><td style="text-align:right;" class="tabular">' + esc(rp(st.sisa_tagihan)) + '</td><td>' + badge(st.status_bayar, cls) + '</td><td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-outline btn-xs" data-action="ku-pay-ledger" data-sid="' + esc(st.siswa_id) + '" data-nama="' + esc(st.nama_siswa) + '">Riwayat</button> ' + (!arch && sel.status === 'AKTIF' ? '<button type="button" class="btn btn-primary btn-xs" data-action="ku-pay-quick" data-sid="' + esc(st.siswa_id) + '" data-nama="' + esc(st.nama_siswa) + '">+ Bayar</button>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">Kosong.</td></tr>') + '</tbody></table></div>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Riwayat Setoran Manual ke Bendahara</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Tanggal</th><th>Kelas</th><th>Diterima Oleh</th><th style="text-align:right;">Nominal</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (setoran.length ? setoran.map(function (sr) {
          var st = String(sr.status || 'AKTIF').toUpperCase();
          return '<tr><td class="tabular">' + esc(sr.tanggal) + '</td><td>' + esc(sr.nama_kelas) + '</td><td>' + esc(sr.diterima_oleh || '-') + (sr.alasan_koreksi ? '<div style="font-size:11px;color:var(--rose-text);">' + esc(sr.alasan_koreksi) + '</div>' : '') + '</td><td style="text-align:right;font-weight:700;" class="tabular">' + esc(rp(sr.nominal)) + '</td><td>' + badge(st, st === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td><td style="text-align:right;">' + (!arch && st === 'AKTIF' ? '<button type="button" class="btn btn-amber btn-xs" data-action="ku-setoran-correct" data-orig="' + esc(sr.id) + '" data-kid="' + esc(sr.kelas_id) + '" data-nom="' + esc(sr.nominal) + '" data-tgl="' + esc(sr.tanggal) + '" data-rec="' + esc(sr.diterima_oleh || '') + '" data-cat="' + esc(sr.catatan || '') + '">Koreksi</button>' : '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-muted);">Belum ada setoran manual.</td></tr>') + '</tbody></table></div></div>' : '') + '</div>';
    }
  };

  M.keuangan = {
    onEnter: function (s, A) { loadMyFinance(s, A); },
    renderMobile: function (s, A) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ks.my.loaded || ks.my.lastSid !== sid) && !ks.my.loading && !ks.my.error) setTimeout(function () { loadMyFinance(s, A); }, 0);
      var d = ks.my.data;
      if (!d) return '<div class="card">' + (ks.my.error ? alertBox('error', ks.my.error) : '<p style="font-size:13px;color:var(--text-muted);">Memuat informasi keuangan...</p>') + '</div>';
      var tb = d.tabungan || { saldo: 0, total_setor: 0, total_tarik: 0, riwayat: [] }, prgs = d.program || [];
      return '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div class="card" style="background:linear-gradient(135deg,#059669,#047857);color:#fff;"><div style="font-size:11.5px;opacity:0.9;">Saldo Tabungan Saya</div><div style="font-size:26px;font-weight:800;margin:4px 0;" class="tabular">' + esc(rp(tb.saldo)) + '</div><div style="font-size:12px;opacity:0.9;">Total Setor: ' + esc(rp(tb.total_setor)) + ' &bull; Tarik: ' + esc(rp(tb.total_tarik)) + '</div></div>' +
        '<div class="card"><h3 style="font-size:14.5px;font-weight:800;margin-bottom:8px;">Program Sekolah Aktif</h3>' +
        (prgs.length ? prgs.map(function (p) {
          var cls = p.status_bayar === 'LUNAS' ? 'b-emerald' : (p.status_bayar === 'CICILAN' ? 'b-amber' : 'b-muted');
          return '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><strong>' + esc(p.nama_program) + '</strong><div style="font-size:11.5px;color:var(--text-muted);" class="tabular">Terbayar ' + esc(rp(p.total_bayar)) + ' / ' + esc(rp(p.target_nominal)) + '</div></div><div style="text-align:right;">' + badge(p.status_bayar, cls) + '<div style="margin-top:4px;"><button type="button" class="btn btn-outline btn-xs" data-action="ku-my-receipt" data-pid="' + esc(p.id) + '">Kuitansi</button></div></div></div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada program aktif.</p>') + '</div>' +
        '<div class="card"><h3 style="font-size:14.5px;font-weight:800;margin-bottom:8px;">Riwayat Tabungan Terakhir</h3>' +
        ((tb.riwayat && tb.riwayat.length) ? tb.riwayat.slice(0, 15).map(function (r) {
          var isSetor = String(r.jenis).toUpperCase() === 'SETOR', corr = String(r.status).toUpperCase() === 'DIKOREKSI';
          return '<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;font-size:12.5px;' + (corr ? 'opacity:0.55;' : '') + '"><div><strong>' + esc(r.jenis) + '</strong> ' + (corr ? badge('DIKOREKSI', 'b-muted') : '') + ' <span style="color:var(--text-muted);">' + esc(r.tanggal) + '</span><div style="font-size:11px;color:var(--text-muted);">' + esc(r.keterangan || '-') + (r.saldo_setelah != null ? ' &bull; Saldo: ' + esc(rp(r.saldo_setelah)) : '') + '</div></div><div style="font-weight:800;color:' + (isSetor ? 'var(--emerald)' : 'var(--rose)') + ';" class="tabular">' + (isSetor ? '+' : '-') + esc(rp(r.nominal)) + '</div></div>';
        }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada transaksi.</p>') + '</div></div>';
    }
  };

  /* ==================== MODALS ==================== */
  M._modals.ku_tb_form = function (m) {
    var list = (ks.tb.data && ks.tb.data.students) || [];
    return modalShell(m.orig_id ? 'Koreksi Audit Tabungan' : 'Catat Setor / Tarik Tabungan',
      (m.orig_id ? alertBox('warn', 'Baris lama tetap tersimpan sebagai DIKOREKSI dan diganti baris baru AKTIF.') : '') +
      '<form id="kuTbForm" data-orig="' + esc(m.orig_id || '') + '" data-sid="' + esc(m.siswa_id || '') + '">' +
        (m.orig_id || m.siswa_id ? '<div class="field"><label class="label">Siswa</label><input class="input" readonly value="' + esc(m.nama || m.siswa_id) + '" /></div>'
          : '<div class="field"><label class="label">Siswa</label><select class="input" name="siswa_id" required>' + list.map(function (s) { return '<option value="' + esc(s.siswa_id) + '">' + esc(s.nama_siswa) + ' (' + esc(s.nama_kelas) + ')</option>'; }).join('') + '</select></div>') +
        '<div class="grid-2"><div class="field"><label class="label">Jenis</label><select class="input" name="jenis"><option value="SETOR"' + (m.jenis === 'TARIK' ? '' : ' selected') + '>SETOR</option><option value="TARIK"' + (m.jenis === 'TARIK' ? ' selected' : '') + '>TARIK</option></select></div><div class="field"><label class="label">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(m.tanggal || todayISO()) + '" /></div></div>' +
        '<div class="field"><label class="label">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required value="' + esc(m.nominal || '') + '" /></div>' +
        '<div class="field"><label class="label">Keterangan</label><input class="input" name="keterangan" value="' + esc(m.keterangan || '') + '" /></div>' +
        (m.orig_id ? '<div class="field"><label class="label">Alasan Koreksi (min. 3 huruf)</label><input class="input" name="alasan_koreksi" required minlength="3" /></div>' : '') +
        '<button type="submit" class="btn btn-emerald btn-block">Simpan</button></form>', 'compact');
  };

  M._modals.ku_tb_ledger = function (m) {
    var rows = (m.data && m.data.items) || [];
    return modalShell('Buku Besar Tabungan: ' + (m.nama || ''), '<div class="table-wrap"><table class="data-table"><thead><tr><th>Tanggal</th><th>Jenis</th><th style="text-align:right;">Nominal</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var st = String(r.status || 'AKTIF').toUpperCase();
        return '<tr><td class="tabular">' + esc(r.tanggal) + '</td><td>' + esc(r.jenis) + '<div style="font-size:11px;color:var(--text-muted);">' + esc(r.keterangan || '') + '</div></td><td style="text-align:right;font-weight:700;" class="tabular">' + esc(rp(r.nominal)) + '</td><td>' + badge(st, st === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td><td style="text-align:right;">' + (st === 'AKTIF' ? '<button type="button" class="btn btn-amber btn-xs" data-action="ku-tb-correct" data-orig="' + esc(r.id) + '" data-sid="' + esc(m.siswa_id) + '" data-nama="' + esc(m.nama) + '" data-jenis="' + esc(r.jenis) + '" data-nominal="' + esc(r.nominal) + '" data-tanggal="' + esc(r.tanggal) + '" data-ket="' + esc(r.keterangan || '') + '">Koreksi</button>' : '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;padding:18px;">Belum ada transaksi.</td></tr>') + '</tbody></table></div>', 'wide');
  };

  M._modals.ku_pay_form = function (m) {
    var list = (ks.prg.data && ks.prg.data.students) || [];
    return modalShell(m.orig_id ? 'Koreksi Audit Pembayaran Program' : 'Catat Pembayaran Program',
      (m.orig_id ? alertBox('warn', 'Kuitansi lama akan ditandai DIKOREKSI dan diterbitkan nomor kuitansi revisi (-R).') : '') +
      '<form id="kuPayForm" data-orig="' + esc(m.orig_id || '') + '" data-sid="' + esc(m.siswa_id || '') + '">' +
        (m.orig_id || m.siswa_id ? '<div class="field"><label class="label">Siswa</label><input class="input" readonly value="' + esc(m.nama || m.siswa_id) + '" /></div>'
          : '<div class="field"><label class="label">Siswa</label><select class="input" name="siswa_id" required>' + list.map(function (s) { return '<option value="' + esc(s.siswa_id) + '">' + esc(s.nama_siswa) + ' (' + esc(s.nama_kelas) + ')</option>'; }).join('') + '</select></div>') +
        '<div class="grid-2"><div class="field"><label class="label">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required value="' + esc(m.nominal || '') + '" /></div><div class="field"><label class="label">Metode</label><select class="input" name="metode"><option value="Tunai"' + (m.metode === 'Transfer' ? '' : ' selected') + '>Tunai</option><option value="Transfer"' + (m.metode === 'Transfer' ? ' selected' : '') + '>Transfer</option></select></div></div>' +
        '<div class="field"><label class="label">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(m.tanggal || todayISO()) + '" /></div>' +
        '<div class="field"><label class="label">Catatan</label><input class="input" name="catatan" value="' + esc(m.catatan || '') + '" /></div>' +
        (m.orig_id ? '<div class="field"><label class="label">Alasan Koreksi (min. 3 huruf)</label><input class="input" name="alasan_koreksi" required minlength="3" /></div>' : '') +
        '<button type="submit" class="btn btn-primary btn-block">Simpan</button></form>', 'compact');
  };

  M._modals.ku_pay_ledger = function (m) {
    var rows = (m.data && m.data.items) || [];
    return modalShell('Riwayat Pembayaran: ' + (m.nama || ''), '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kuitansi</th><th>Tanggal</th><th>Metode</th><th style="text-align:right;">Nominal</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var st = String(r.status || 'AKTIF').toUpperCase();
        return '<tr><td><code>' + esc(r.no_kuitansi || '-') + '</code></td><td class="tabular">' + esc(r.tanggal) + '</td><td>' + esc(r.metode || 'Tunai') + '</td><td style="text-align:right;font-weight:700;" class="tabular">' + esc(rp(r.nominal)) + '</td><td>' + badge(st, st === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td><td style="text-align:right;">' + (!m.readonly && st === 'AKTIF' ? '<button type="button" class="btn btn-amber btn-xs" data-action="ku-pay-correct" data-orig="' + esc(r.id) + '" data-sid="' + esc(m.siswa_id || '') + '" data-nama="' + esc(m.nama || '') + '" data-nom="' + esc(r.nominal) + '" data-met="' + esc(r.metode || 'Tunai') + '" data-tgl="' + esc(r.tanggal) + '" data-cat="' + esc(r.catatan || '') + '">Koreksi</button>' : '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" style="text-align:center;padding:18px;">Belum ada pembayaran.</td></tr>') + '</tbody></table></div>', 'wide');
  };

  M._modals.ku_setoran_form = function (m) {
    var kOpts = (ks.prg.data && ks.prg.data.kelas_options) || [];
    return modalShell(m.orig_id ? 'Koreksi Setoran Manual ke Bendahara' : 'Catat Setoran Manual ke Bendahara',
      '<form id="kuSetoranForm" data-orig="' + esc(m.orig_id || '') + '" data-kid="' + esc(m.kelas_id || '') + '">' +
        (m.orig_id ? '' : '<div class="field"><label class="label">Kelas</label><select class="input" name="kelas_id" required>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>') +
        '<div class="grid-2"><div class="field"><label class="label">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required value="' + esc(m.nominal || '') + '" /></div><div class="field"><label class="label">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(m.tanggal || todayISO()) + '" /></div></div>' +
        '<div class="field"><label class="label">Diterima Oleh (Bendahara)</label><input class="input" name="diterima_oleh" required value="' + esc(m.diterima_oleh || '') + '" /></div>' +
        '<div class="field"><label class="label">Catatan</label><input class="input" name="catatan" value="' + esc(m.catatan || '') + '" /></div>' +
        (m.orig_id ? '<div class="field"><label class="label">Alasan Koreksi (min. 3 huruf)</label><input class="input" name="alasan_koreksi" required minlength="3" /></div>' : '') +
        '<button type="submit" class="btn btn-primary btn-block">Simpan</button></form>', 'compact');
  };

  M._modals.ku_print_a4 = function (m) {
    var d = m.data || {}, isTb = d.jenis === 'TABUNGAN';
    return '<div class="modal-root" data-backdrop="1"><div class="modal-sheet wide"><div class="m-head"><div><div class="m-title">Pratinjau Laporan Keuangan A4 (WIB)</div><div class="m-sub">' + esc(d.nama_sekolah || '') + ' &bull; ' + esc(d.exported_at_wib || '') + '</div></div><div style="display:flex;gap:8px;"><button type="button" class="btn btn-primary btn-sm" data-action="ku-do-print">Cetak / Simpan PDF</button><button type="button" class="m-close" data-action="modal-close">&times;</button></div></div>' +
      '<div class="m-body"><div class="paper" style="background:#fff;color:#0f172a;padding:18px;border:1px solid var(--border);border-radius:12px;">' +
        '<h2 style="font-size:17px;margin-bottom:2px;">' + esc(d.nama_sekolah || 'Sekolah') + '</h2>' +
        '<p style="font-size:12px;color:#475569;margin-bottom:12px;">Laporan ' + (isTb ? 'Tabungan Siswa' : ('Program ' + esc((d.program && d.program.nama_program) || ''))) + ' &bull; TA ' + esc((d.tahun_ajaran && d.tahun_ajaran.nama) || '') + ' &bull; Dicetak: ' + esc(d.dicetak_oleh || '') + ' (' + esc(d.exported_at_wib || '') + ')</p>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="border-bottom:2px solid #0f172a;text-align:left;"><th style="padding:6px;">Nama Siswa</th><th style="padding:6px;">Kelas</th>' +
        (isTb ? '<th style="padding:6px;text-align:right;">Setor</th><th style="padding:6px;text-align:right;">Tarik</th><th style="padding:6px;text-align:right;">Saldo</th>'
              : '<th style="padding:6px;text-align:right;">Dibayar</th><th style="padding:6px;text-align:right;">Sisa</th><th style="padding:6px;">Status</th>') +
        '</tr></thead><tbody>' + (d.rekap || []).map(function (r) {
          return '<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:6px;">' + esc(r.nama_siswa) + '</td><td style="padding:6px;">' + esc(r.nama_kelas) + '</td>' +
            (isTb ? '<td style="padding:6px;text-align:right;">' + esc(rp(r.total_setor)) + '</td><td style="padding:6px;text-align:right;">' + esc(rp(r.total_tarik)) + '</td><td style="padding:6px;text-align:right;font-weight:700;">' + esc(rp(r.saldo)) + '</td>'
                  : '<td style="padding:6px;text-align:right;">' + esc(rp(r.total_bayar)) + '</td><td style="padding:6px;text-align:right;">' + esc(rp(r.sisa_tagihan)) + '</td><td style="padding:6px;">' + esc(r.status_bayar) + '</td>') + '</tr>';
        }).join('') + '</tbody></table></div></div></div></div>';
  };

  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ku-') !== 0) { if (typeof prevClick === 'function') prevClick(act, el, evt, state, API); return; }
    if (act === 'ku-tb-filter') {
      var ts = document.getElementById('kuTbSearch'), tk = document.getElementById('kuTbKelas');
      if (ts) ks.tb.search = ts.value.trim();
      if (tk && tk.value !== ks.tb.kelasId) { ks.tb.kelasId = tk.value; loadTabungan(state, API); } else rerender(true);
    } else if (act === 'ku-tb-new') { openModal({ kind: 'ku_tb_form' }); }
    else if (act === 'ku-tb-quick') { openModal({ kind: 'ku_tb_form', siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama') }); }
    else if (act === 'ku-tb-ledger') {
      var sid = el.getAttribute('data-sid'), nama = el.getAttribute('data-nama');
      API.getTabunganLedger(sid, true).then(function (r) { if (r && r.ok) openModal({ kind: 'ku_tb_ledger', siswa_id: sid, nama: nama, data: r }); else toast((r && r.message) || 'Gagal.'); });
    } else if (act === 'ku-tb-correct') {
      openModal({ kind: 'ku_tb_form', orig_id: el.getAttribute('data-orig'), siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama'), jenis: el.getAttribute('data-jenis'), nominal: el.getAttribute('data-nominal'), tanggal: el.getAttribute('data-tanggal'), keterangan: el.getAttribute('data-ket') });
    } else if (act === 'ku-prg-select') { ks.prg.programId = el.getAttribute('data-id') || ''; loadProgram(state, API); }
    else if (act === 'ku-prg-filter') {
      var ps = document.getElementById('kuPrgSearch'), pk = document.getElementById('kuPrgKelas');
      if (ps) ks.prg.search = ps.value.trim();
      if (pk && pk.value !== ks.prg.kelasId) { ks.prg.kelasId = pk.value; loadProgram(state, API); } else rerender(true);
    } else if (act === 'ku-pay-new') { openModal({ kind: 'ku_pay_form' }); }
    else if (act === 'ku-pay-quick') { openModal({ kind: 'ku_pay_form', siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama') }); }
    else if (act === 'ku-pay-ledger') {
      var psid = el.getAttribute('data-sid'), pnama = el.getAttribute('data-nama');
      API.getPembayaranLedger(psid, ks.prg.programId, true).then(function (r) { if (r && r.ok) openModal({ kind: 'ku_pay_ledger', siswa_id: psid, nama: pnama, data: r, readonly: isArchive(state) }); else toast((r && r.message) || 'Gagal.'); });
    } else if (act === 'ku-pay-correct') {
      openModal({ kind: 'ku_pay_form', orig_id: el.getAttribute('data-orig'), siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama'), nominal: el.getAttribute('data-nom'), metode: el.getAttribute('data-met'), tanggal: el.getAttribute('data-tgl'), catatan: el.getAttribute('data-cat') });
    } else if (act === 'ku-setoran-new') { openModal({ kind: 'ku_setoran_form' }); }
    else if (act === 'ku-setoran-correct') {
      openModal({ kind: 'ku_setoran_form', orig_id: el.getAttribute('data-orig'), kelas_id: el.getAttribute('data-kid'), nominal: el.getAttribute('data-nom'), tanggal: el.getAttribute('data-tgl'), diterima_oleh: el.getAttribute('data-rec'), catatan: el.getAttribute('data-cat') });
    } else if (act === 'ku-my-receipt') {
      var pid = el.getAttribute('data-pid'), prg = (ks.my.data && ks.my.data.program || []).filter(function (x) { return x.id === pid; })[0];
      if (prg) openModal({ kind: 'ku_pay_ledger', nama: prg.nama_program, data: { items: prg.riwayat || [] }, readonly: true });
    } else if (act === 'ku-export-xls' || act === 'ku-export-pdf') {
      var jenis = el.getAttribute('data-jenis') || 'TABUNGAN';
      API.getFinanceExportData({ jenis: jenis, kelas_id: jenis === 'TABUNGAN' ? ks.tb.kelasId : ks.prg.kelasId, program_id: ks.prg.programId }).then(function (r) {
        if (!r || !r.ok) return toast((r && r.message) || 'Gagal memuat ekspor.');
        if (act === 'ku-export-pdf') return openModal({ kind: 'ku_print_a4', data: r });
        if (jenis === 'TABUNGAN') {
          downloadExcel2Sheet('tabungan-siswa.xls', 'Rekap Saldo', ['NIS', 'Nama Siswa', 'Kelas', 'Total Setor', 'Total Tarik', 'Saldo'],
            (r.rekap || []).map(function (s) { return [s.nis, s.nama_siswa, s.nama_kelas, s.total_setor, s.total_tarik, s.saldo]; }),
            'Detail Transaksi', ['ID', 'Tanggal', 'Siswa', 'Kelas', 'Jenis', 'Nominal', 'Keterangan', 'Status'],
            (r.transaksi || []).map(function (t) { return [t.id, t.tanggal, t.nama_siswa, t.nama_kelas, t.jenis, t.nominal, t.keterangan, t.status]; }));
        } else {
          downloadExcel2Sheet('program-' + ((r.program && r.program.kode) || 'sekolah') + '.xls', 'Rekap Siswa', ['Nama Siswa', 'Kelas', 'Total Bayar', 'Sisa Tagihan', 'Status'],
            (r.rekap || []).map(function (s) { return [s.nama_siswa, s.nama_kelas, s.total_bayar, s.sisa_tagihan, s.status_bayar]; }),
            'Detail Pembayaran', ['Kuitansi', 'Tanggal', 'Siswa', 'Kelas Transaksi', 'Metode', 'Nominal', 'Status'],
            (r.pembayaran || []).map(function (p) { return [p.no_kuitansi, p.tanggal, p.nama_siswa, p.nama_kelas_transaksi || p.nama_kelas, p.metode, p.nominal, p.status]; }));
        }
        toast('File Excel (.xls) 2-sheet berhasil diunduh.');
      });
    } else if (act === 'ku-do-print') { window.print(); }
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('ku') !== 0) { if (typeof prevSubmit === 'function') prevSubmit(form, state, API); return; }
    var fd = new FormData(form);
    lockSubmit(form, true);
    var done = function () { lockSubmit(form, false); };

    if (fid === 'kuTbForm') {
      var orig = form.getAttribute('data-orig'), payload = { siswa_id: form.getAttribute('data-sid') || String(fd.get('siswa_id') || ''), jenis: String(fd.get('jenis') || 'SETOR'), nominal: Number(fd.get('nominal')) || 0, tanggal: String(fd.get('tanggal') || todayISO()), keterangan: String(fd.get('keterangan') || '').trim() };
      (orig ? API.correctTabungan(Object.assign({ orig_id: orig, alasan_koreksi: String(fd.get('alasan_koreksi') || '').trim() }, payload)) : API.recordTabungan(payload)).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadTabungan(state, API); refreshHome(); }
      });
    } else if (fid === 'kuPayForm') {
      var pOrig = form.getAttribute('data-orig'), pLoad = { program_id: ks.prg.programId, siswa_id: form.getAttribute('data-sid') || String(fd.get('siswa_id') || ''), nominal: Number(fd.get('nominal')) || 0, metode: String(fd.get('metode') || 'Tunai'), tanggal: String(fd.get('tanggal') || todayISO()), catatan: String(fd.get('catatan') || '').trim() };
      (pOrig ? API.correctPembayaranProgram({ orig_id: pOrig, nominal: pLoad.nominal, metode: pLoad.metode, tanggal: pLoad.tanggal, catatan: pLoad.catatan, alasan_koreksi: String(fd.get('alasan_koreksi') || '').trim() }) : API.recordPembayaranProgram(pLoad)).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadProgram(state, API); refreshHome(); }
      });
    } else if (fid === 'kuSetoranForm') {
      var sOrig = form.getAttribute('data-orig'), sLoad = { program_id: ks.prg.programId, kelas_id: form.getAttribute('data-kid') || String(fd.get('kelas_id') || ''), nominal: Number(fd.get('nominal')) || 0, tanggal: String(fd.get('tanggal') || todayISO()), diterima_oleh: String(fd.get('diterima_oleh') || '').trim(), catatan: String(fd.get('catatan') || '').trim() };
      (sOrig ? API.correctSetoranManual({ orig_id: sOrig, nominal: sLoad.nominal, tanggal: sLoad.tanggal, diterima_oleh: sLoad.diterima_oleh, catatan: sLoad.catatan, alasan_koreksi: String(fd.get('alasan_koreksi') || '').trim() }) : API.recordSetoranManual(sLoad)).then(function (r) {
        done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadProgram(state, API); refreshHome(); }
      });
    }
  };
})();
```
