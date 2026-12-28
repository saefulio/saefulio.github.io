/**
 * mod-keuangan.js — Modul Keuangan Dua Laci LMS Sekolah (v8.1)
 * Membuka tab: tabungan (Staff), program (Staff), keuangan (Mobile Siswa/Ortu)
 * Simpan di repository GitHub Pages pada folder: modules/mod-keuangan.js
 */
(function () {
  'use strict';

  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};

  function core() { return window.LMS_CORE || {}; }
  function esc(v) {
    var c = core();
    if (typeof c.escapeHTML === 'function') return c.escapeHTML(v);
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function safeCsvCell(val) {
    var c = core();
    if (typeof c.safeCsvCell === 'function') return c.safeCsvCell(val);
    var s = String(val == null ? '' : val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function rp(n) {
    var c = core();
    return typeof c.rp === 'function' ? c.rp(n) : ('Rp' + (Number(n) || 0).toLocaleString('id-ID'));
  }
  function todayISO() {
    var c = core();
    return typeof c.todayISO === 'function' ? c.todayISO() : new Date().toISOString().slice(0, 10);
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
  function isArchive(state) {
    return !!(state.tahunAjaran && (state.tahunAjaran.is_archive_mode || state.tahunAjaran.is_arsip || state.tahunAjaran.status === 'ARSIP'));
  }
  function alertBox(kind, msg) {
    return '<div class="alert-box is-' + kind + '" style="margin-bottom:12px;"><div>' + esc(msg) + '</div></div>';
  }
  function badge(text, cls) {
    return '<span class="badge ' + cls + '">' + esc(text) + '</span>';
  }
  function downloadCsv(filename, headers, rows) {
    var lines = [headers.map(safeCsvCell).join(',')];
    for (var i = 0; i < rows.length; i++) lines.push(rows[i].map(safeCsvCell).join(','));
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function modalShell(title, bodyHtml, widthCls) {
    return '<div class="modal-root" data-action="modal-close"><div class="modal-sheet ' + (widthCls || '') + '" data-action="ku-noop">' +
      '<div class="m-head" style="padding:18px 20px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">' +
        '<h3 style="font-size:16px;font-weight:800;">' + esc(title) + '</h3>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="modal-close">Tutup</button>' +
      '</div>' +
      '<div class="m-body" style="padding:18px 20px;max-height:76vh;overflow-y:auto;">' + bodyHtml + '</div>' +
    '</div></div>';
  }

  var ks = {
    tb: { loading: false, loaded: false, error: '', data: null, kelasId: '', search: '' },
    prg: { loading: false, loaded: false, error: '', data: null, kelasId: '', programId: '', search: '' },
    my: { loading: false, loaded: false, error: '', data: null, lastSid: '' }
  };

  function refreshHomeSummary() {
    var c = core();
    if (typeof c.loadStaffHomeSummary === 'function') c.loadStaffHomeSummary();
  }

  function loadTabungan(state, API) {
    if (ks.tb.loading) return;
    ks.tb.loading = true; ks.tb.error = '';
    API.getTabunganDashboard({ kelas_id: ks.tb.kelasId }).then(function (res) {
      ks.tb.loading = false;
      if (res && res.ok) { ks.tb.data = res; ks.tb.loaded = true; state.tbData = res; }
      else ks.tb.error = (res && res.message) || 'Gagal memuat dasbor tabungan.';
      rerender(true);
    });
  }

  function loadProgram(state, API) {
    if (ks.prg.loading) return;
    ks.prg.loading = true; ks.prg.error = '';
    API.getProgramDashboard({ kelas_id: ks.prg.kelasId, program_id: ks.prg.programId }).then(function (res) {
      ks.prg.loading = false;
      if (res && res.ok) {
        ks.prg.data = res; ks.prg.loaded = true; state.prgData = res;
        if (!ks.prg.programId && res.selected_program) ks.prg.programId = res.selected_program.id;
      } else ks.prg.error = (res && res.message) || 'Gagal memuat dasbor program.';
      rerender(true);
    });
  }

  function loadMyFinance(state, API) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    if (!sid || ks.my.loading) return;
    ks.my.loading = true; ks.my.error = ''; ks.my.lastSid = sid;
    API.getMyFinance(sid).then(function (res) {
      ks.my.loading = false;
      if (res && res.ok) { ks.my.data = res; ks.my.loaded = true; state.myFinData = res; }
      else ks.my.error = (res && res.message) || 'Gagal memuat data keuangan.';
      rerender(true);
    });
  }

  /* ==================== TAB: TABUNGAN SISWA (LACI 1) ==================== */
  M.tabungan = {
    onEnter: function (state, API) { loadTabungan(state, API); },
    render: function (state, API) {
      if (!ks.tb.loaded && !ks.tb.loading && !ks.tb.error) {
        setTimeout(function () { loadTabungan(state, API); }, 0);
      }
      var d = ks.tb.data;
      var kpi = (d && d.kpi) || { total_saldo: 0, rata_rata_saldo: 0, total_penarikan: 0, jumlah_siswa: 0, jumlah_transaksi_aktif: 0 };
      var kelasOpts = (d && Array.isArray(d.kelas_options)) ? d.kelas_options : [];
      var q = ks.tb.search.toLowerCase();
      var students = ((d && d.students) || []).filter(function (s) {
        if (!q) return true;
        return (String(s.nama_siswa || '') + ' ' + String(s.nis || '') + ' ' + String(s.nama_kelas || '')).toLowerCase().indexOf(q) !== -1;
      });
      var arch = isArchive(state);

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Tabungan Siswa</h1><p class="page-sub">Laci 1 — saldo aktif, transaksi setor/tarik, &amp; buku besar dengan jejak audit koreksi.</p></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="ku-tb-export">Ekspor CSV</button>' +
            '<button type="button" class="btn btn-emerald btn-sm" data-action="ku-tb-new"' + (arch ? ' disabled' : '') + '>+ Catat Setor/Tarik</button>' +
          '</div>' +
        '</div>' +
        (ks.tb.error ? alertBox('error', ks.tb.error) : '') +
        '<div class="kpi-grid-3">' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Total Saldo Aktif</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + esc(rp(kpi.total_saldo)) + '</div><div class="kpi-mini-sub">' + kpi.jumlah_siswa + ' siswa &bull; ' + kpi.jumlah_transaksi_aktif + ' transaksi aktif</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Rata-rata per Siswa</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.rata_rata_saldo)) + '</div><div class="kpi-mini-sub">Dari saldo berjalan</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Total Penarikan</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + esc(rp(kpi.total_penarikan)) + '</div><div class="kpi-mini-sub">Akumulasi baris AKTIF</div></div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:190px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Cari Siswa</label><input type="search" class="input" id="kuTbSearch" value="' + esc(ks.tb.search) + '" placeholder="Ketik nama siswa..." /></div>' +
          (kelasOpts.length > 1 ? '<div style="min-width:150px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Filter Kelas</label><select class="input" id="kuTbKelas"><option value="">Semua Kelas</option>' + kelasOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ks.tb.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ku-tb-filter">Terapkan</button>' +
        '</div>' +
        '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:11px 12px;">Siswa</th><th style="padding:11px 12px;">Kelas</th><th style="padding:11px 12px;text-align:right;">Total Setor</th><th style="padding:11px 12px;text-align:right;">Total Tarik</th><th style="padding:11px 12px;text-align:right;">Saldo</th><th style="padding:11px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (students.length ? students.map(function (s) {
            return '<tr>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(s.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(s.jumlah_transaksi || 0) + ' transaksi &bull; Terakhir: ' + esc(s.terakhir_transaksi || '-') + '</div></td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + esc(s.nama_kelas || '-') + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;" class="tabular">' + esc(rp(s.total_setor)) + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;" class="tabular">' + esc(rp(s.total_tarik)) + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;font-weight:800;" class="tabular">' + esc(rp(s.saldo)) + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap;">' +
                '<button type="button" class="btn btn-outline btn-xs" data-action="ku-tb-ledger" data-sid="' + esc(s.siswa_id) + '" data-nama="' + esc(s.nama_siswa) + '">Buku Besar</button> ' +
                (!arch ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ku-tb-quick" data-sid="' + esc(s.siswa_id) + '" data-nama="' + esc(s.nama_siswa) + '">+ Transaksi</button>' : '') +
              '</td></tr>';
          }).join('') : '<tr><td colspan="6" style="padding:22px;text-align:center;color:var(--text-muted);">' + (ks.tb.loading ? 'Memuat tabungan siswa...' : 'Belum ada data siswa.') + '</td></tr>') +
          '</tbody></table></div>' +
      '</div>';
    }
  };

  /* ==================== TAB: PROGRAM SEKOLAH (LACI 2) ==================== */
  M.program = {
    onEnter: function (state, API) { loadProgram(state, API); },
    render: function (state, API) {
      if (!ks.prg.loaded && !ks.prg.loading && !ks.prg.error) {
        setTimeout(function () { loadProgram(state, API); }, 0);
      }
      var d = ks.prg.data;
      var programs = (d && Array.isArray(d.programs)) ? d.programs : [];
      var sel = (d && d.selected_program) || null;
      var kpi = (d && d.kpi) || { target_total: 0, terkumpul: 0, disetor: 0, sisa_belum_disetor: 0, lunas_count: 0, cicilan_count: 0, belum_count: 0 };
      var kelasOpts = (d && Array.isArray(d.kelas_options)) ? d.kelas_options : [];
      var q = ks.prg.search.toLowerCase();
      var students = ((d && d.students) || []).filter(function (s) {
        if (!q) return true;
        return (String(s.nama_siswa || '') + ' ' + String(s.nama_kelas || '')).toLowerCase().indexOf(q) !== -1;
      });
      var setoran = (d && Array.isArray(d.setoran_manual)) ? d.setoran_manual : [];
      var arch = isArchive(state);

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Program Sekolah</h1><p class="page-sub">Laci 2 — pembayaran siswa, status lunas/cicilan, &amp; serah terima ke bendahara.</p></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            (sel && !arch ? '<button type="button" class="btn btn-outline btn-sm" data-action="ku-setoran-new">+ Setor ke Bendahara</button>' : '') +
            (sel && !arch ? '<button type="button" class="btn btn-primary btn-sm" data-action="ku-pay-new">+ Catat Pembayaran</button>' : '') +
          '</div>' +
        '</div>' +
        (ks.prg.error ? alertBox('error', ks.prg.error) : '') +
        (programs.length ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          programs.map(function (p) {
            var active = sel && sel.id === p.id;
            return '<button type="button" class="btn btn-sm ' + (active ? 'btn-primary' : 'btn-outline') + '" data-action="ku-prg-select" data-id="' + esc(p.id) + '">' + esc(p.nama_program) + '</button>';
          }).join('') +
        '</div>' : '<div class="card" style="margin-bottom:14px;">' + (ks.prg.loading ? 'Memuat program...' : 'Belum ada program sekolah aktif.') + '</div>') +
        (sel ? '<div class="kpi-grid-4">' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Target Total</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.target_total)) + '</div><div class="kpi-mini-sub">' + esc(rp(sel.target_nominal)) + ' / siswa</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Terkumpul</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + esc(rp(kpi.terkumpul)) + '</div><div class="kpi-mini-sub">' + kpi.lunas_count + ' lunas &bull; ' + kpi.cicilan_count + ' cicilan</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Sudah Disetor</div><div class="kpi-mini-val tabular">' + esc(rp(kpi.disetor)) + '</div><div class="kpi-mini-sub">Ke bendahara</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Sisa Belum Disetor</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + esc(rp(kpi.sisa_belum_disetor)) + '</div><div class="kpi-mini-sub">Khusus internal</div></div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:190px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Cari Siswa</label><input type="search" class="input" id="kuPrgSearch" value="' + esc(ks.prg.search) + '" placeholder="Ketik nama siswa..." /></div>' +
          (kelasOpts.length > 1 ? '<div style="min-width:150px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Filter Kelas</label><select class="input" id="kuPrgKelas"><option value="">Semua Kelas</option>' + kelasOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ks.prg.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ku-prg-filter">Terapkan</button>' +
        '</div>' +
        '<div class="table-wrap" style="margin-bottom:16px;"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Siswa</th><th style="padding:10px 12px;">Kelas</th><th style="padding:10px 12px;text-align:right;">Dibayar</th><th style="padding:10px 12px;text-align:right;">Sisa</th><th style="padding:10px 12px;">Status</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (students.length ? students.map(function (s) {
            var stCls = s.status_bayar === 'LUNAS' ? 'b-emerald' : (s.status_bayar === 'CICILAN' ? 'b-amber' : 'b-muted');
            return '<tr>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(s.nama_siswa) + '</strong></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(s.nama_kelas || '-') + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;" class="tabular">' + esc(rp(s.total_bayar)) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;" class="tabular">' + esc(rp(s.sisa_tagihan)) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + badge(s.status_bayar, stCls) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap;">' +
                '<button type="button" class="btn btn-outline btn-xs" data-action="ku-pay-ledger" data-sid="' + esc(s.siswa_id) + '" data-nama="' + esc(s.nama_siswa) + '">Riwayat</button> ' +
                (!arch ? '<button type="button" class="btn btn-primary btn-xs" data-action="ku-pay-quick" data-sid="' + esc(s.siswa_id) + '" data-nama="' + esc(s.nama_siswa) + '">+ Bayar</button>' : '') +
              '</td></tr>';
          }).join('') : '<tr><td colspan="6" style="padding:20px;text-align:center;color:var(--text-muted);">Belum ada data siswa.</td></tr>') +
          '</tbody></table></div>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:10px;">Riwayat Setoran Manual ke Bendahara</h3>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:12.5px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:9px 12px;">Tanggal</th><th style="padding:9px 12px;">Kelas</th><th style="padding:9px 12px;">Diterima Oleh</th><th style="padding:9px 12px;text-align:right;">Nominal</th><th style="padding:9px 12px;">Status</th></tr></thead>' +
          '<tbody>' + (setoran.length ? setoran.map(function (sr) {
            return '<tr><td style="padding:9px 12px;border-bottom:1px solid var(--border);" class="tabular">' + esc(sr.tanggal) + '</td>' +
              '<td style="padding:9px 12px;border-bottom:1px solid var(--border);">' + esc(sr.nama_kelas) + '</td>' +
              '<td style="padding:9px 12px;border-bottom:1px solid var(--border);">' + esc(sr.diterima_oleh || '-') + '</td>' +
              '<td style="padding:9px 12px;border-bottom:1px solid var(--border);text-align:right;font-weight:700;" class="tabular">' + esc(rp(sr.nominal)) + '</td>' +
              '<td style="padding:9px 12px;border-bottom:1px solid var(--border);">' + badge(sr.status, sr.status === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:16px;text-align:center;color:var(--text-muted);">Belum ada serah terima tercatat.</td></tr>') +
          '</tbody></table></div></div>' : '') +
      '</div>';
    }
  };

  /* ==================== TAB: KEUANGAN SAYA (MOBILE SISWA / ORTU) ==================== */
  M.keuangan = {
    onEnter: function (state, API) { loadMyFinance(state, API); },
    renderMobile: function (state, API) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ks.my.loaded || ks.my.lastSid !== sid) && !ks.my.loading && !ks.my.error) {
        setTimeout(function () { loadMyFinance(state, API); }, 0);
      }
      var d = ks.my.data;
      if (!d) {
        return '<div class="card">' + (ks.my.error ? alertBox('error', ks.my.error) : '<p style="font-size:13px;color:var(--text-muted);">Memuat informasi keuangan...</p>') + '</div>';
      }
      var tb = d.tabungan || { saldo: 0, total_setor: 0, total_tarik: 0, riwayat: [] };
      var prgs = Array.isArray(d.program) ? d.program : [];
      return '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div class="card" style="background:linear-gradient(135deg,#059669,#047857);color:#fff;">' +
          '<div style="font-size:11.5px;opacity:0.9;">Saldo Tabungan Saya</div>' +
          '<div style="font-size:26px;font-weight:800;margin:4px 0;" class="tabular">' + esc(rp(tb.saldo)) + '</div>' +
          '<div style="font-size:12px;opacity:0.9;">Total Setor: ' + esc(rp(tb.total_setor)) + ' &bull; Tarik: ' + esc(rp(tb.total_tarik)) + '</div>' +
        '</div>' +
        '<div class="card"><h3 style="font-size:14.5px;font-weight:800;margin-bottom:8px;">Program Sekolah Aktif</h3>' +
          (prgs.length ? prgs.map(function (p) {
            var stCls = p.status_bayar === 'LUNAS' ? 'b-emerald' : (p.status_bayar === 'CICILAN' ? 'b-amber' : 'b-muted');
            return '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
              '<div><strong>' + esc(p.nama_program) + '</strong><div style="font-size:11.5px;color:var(--text-muted);" class="tabular">Terbayar ' + esc(rp(p.total_bayar)) + ' / ' + esc(rp(p.target_nominal)) + '</div></div>' +
              '<div style="text-align:right;">' + badge(p.status_bayar, stCls) + '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;" class="tabular">Sisa ' + esc(rp(p.sisa_tagihan)) + '</div></div></div>';
          }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada program aktif.</p>') +
        '</div>' +
        '<div class="card"><h3 style="font-size:14.5px;font-weight:800;margin-bottom:8px;">Riwayat Tabungan Terakhir</h3>' +
          ((tb.riwayat && tb.riwayat.length) ? tb.riwayat.slice(0, 12).map(function (r) {
            var isSetor = String(r.jenis).toUpperCase() === 'SETOR';
            return '<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;font-size:12.5px;">' +
              '<div><strong>' + esc(r.jenis) + '</strong> <span style="color:var(--text-muted);">' + esc(r.tanggal) + '</span><div style="font-size:11px;color:var(--text-muted);">' + esc(r.keterangan || '-') + '</div></div>' +
              '<div style="font-weight:800;color:' + (isSetor ? 'var(--emerald)' : 'var(--rose)') + ';" class="tabular">' + (isSetor ? '+' : '-') + esc(rp(r.nominal)) + '</div></div>';
          }).join('') : '<p style="font-size:12.5px;color:var(--text-muted);">Belum ada transaksi.</p>') +
        '</div>' +
      '</div>';
    }
  };

  /* ==================== MODALS ==================== */
  M._modals.ku_tb_form = function (m) {
    var list = (ks.tb.data && ks.tb.data.students) || [];
    return modalShell(m.orig_id ? 'Koreksi Audit Tabungan' : 'Catat Setor / Tarik Tabungan',
      (m.orig_id ? alertBox('warn', 'Koreksi tidak menimpa baris lama — sistem mencatat baris pembalik dan baris baru agar audit trail tetap utuh.') : '') +
      '<form id="kuTbForm" data-orig="' + esc(m.orig_id || '') + '" data-sid="' + esc(m.siswa_id || '') + '">' +
        (m.orig_id || m.siswa_id
          ? '<div class="field"><label style="font-size:12px;font-weight:700;">Siswa</label><input class="input" readonly value="' + esc(m.nama || m.siswa_id) + '" /></div>'
          : '<div class="field"><label style="font-size:12px;font-weight:700;">Siswa</label><select class="input" name="siswa_id" required>' + list.map(function (s) { return '<option value="' + esc(s.siswa_id) + '">' + esc(s.nama_siswa) + ' (' + esc(s.nama_kelas) + ')</option>'; }).join('') + '</select></div>') +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Jenis</label><select class="input" name="jenis"><option value="SETOR"' + (m.jenis === 'TARIK' ? '' : ' selected') + '>SETOR</option><option value="TARIK"' + (m.jenis === 'TARIK' ? ' selected' : '') + '>TARIK</option></select></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(m.tanggal || todayISO()) + '" /></div>' +
        '</div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required value="' + esc(m.nominal || '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Keterangan</label><input class="input" name="keterangan" value="' + esc(m.keterangan || '') + '" placeholder="Opsional" /></div>' +
        (m.orig_id ? '<div class="field"><label style="font-size:12px;font-weight:700;">Alasan Koreksi (wajib)</label><input class="input" name="alasan_koreksi" required placeholder="Contoh: salah input nominal" /></div>' : '') +
        '<button type="submit" class="btn btn-emerald btn-block">' + (m.orig_id ? 'Simpan Koreksi Audit' : 'Simpan Transaksi') + '</button>' +
      '</form>', 'compact');
  };

  M._modals.ku_tb_ledger = function (m) {
    var rows = (m.data && Array.isArray(m.data.items)) ? m.data.items : ((m.data && Array.isArray(m.data.riwayat)) ? m.data.riwayat : []);
    return modalShell('Buku Besar Tabungan: ' + (m.nama || ''),
      '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:12.5px;">' +
      '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:8px 10px;">Tanggal</th><th style="padding:8px 10px;">Jenis</th><th style="padding:8px 10px;text-align:right;">Nominal</th><th style="padding:8px 10px;">Status</th><th style="padding:8px 10px;text-align:right;">Aksi</th></tr></thead>' +
      '<tbody>' + (rows.length ? rows.map(function (r) {
        var st = String(r.status || 'AKTIF').toUpperCase();
        return '<tr><td style="padding:8px 10px;border-bottom:1px solid var(--border);" class="tabular">' + esc(r.tanggal) + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);">' + esc(r.jenis) + '<div style="font-size:11px;color:var(--text-muted);">' + esc(r.keterangan || '') + '</div></td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);text-align:right;font-weight:700;" class="tabular">' + esc(rp(r.nominal)) + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);">' + badge(st, st === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);text-align:right;">' +
            (st === 'AKTIF' ? '<button type="button" class="btn btn-amber btn-xs" data-action="ku-tb-correct" data-orig="' + esc(r.id) + '" data-sid="' + esc(m.siswa_id) + '" data-nama="' + esc(m.nama) + '" data-jenis="' + esc(r.jenis) + '" data-nominal="' + esc(r.nominal) + '" data-tanggal="' + esc(r.tanggal) + '" data-ket="' + esc(r.keterangan || '') + '">Koreksi</button>' : '-') +
          '</td></tr>';
      }).join('') : '<tr><td colspan="5" style="padding:18px;text-align:center;color:var(--text-muted);">Belum ada riwayat transaksi.</td></tr>') +
      '</tbody></table></div>', 'wide');
  };

  M._modals.ku_pay_form = function (m) {
    var list = (ks.prg.data && ks.prg.data.students) || [];
    return modalShell('Catat Pembayaran Program',
      '<form id="kuPayForm" data-sid="' + esc(m.siswa_id || '') + '">' +
        (m.siswa_id
          ? '<div class="field"><label style="font-size:12px;font-weight:700;">Siswa</label><input class="input" readonly value="' + esc(m.nama || m.siswa_id) + '" /></div>'
          : '<div class="field"><label style="font-size:12px;font-weight:700;">Siswa</label><select class="input" name="siswa_id" required>' + list.map(function (s) { return '<option value="' + esc(s.siswa_id) + '">' + esc(s.nama_siswa) + ' (' + esc(s.nama_kelas) + ')</option>'; }).join('') + '</select></div>') +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required /></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Metode</label><select class="input" name="metode"><option value="Tunai">Tunai</option><option value="Transfer">Transfer</option></select></div>' +
        '</div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(todayISO()) + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Catatan</label><input class="input" name="catatan" placeholder="Opsional" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Pembayaran</button>' +
      '</form>', 'compact');
  };

  M._modals.ku_pay_ledger = function (m) {
    var rows = (m.data && Array.isArray(m.data.items)) ? m.data.items : ((m.data && Array.isArray(m.data.riwayat)) ? m.data.riwayat : []);
    return modalShell('Riwayat Pembayaran: ' + (m.nama || ''),
      '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:12.5px;">' +
      '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:8px 10px;">Tanggal</th><th style="padding:8px 10px;">Metode</th><th style="padding:8px 10px;text-align:right;">Nominal</th><th style="padding:8px 10px;">Status</th></tr></thead>' +
      '<tbody>' + (rows.length ? rows.map(function (r) {
        return '<tr><td style="padding:8px 10px;border-bottom:1px solid var(--border);" class="tabular">' + esc(r.tanggal) + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);">' + esc(r.metode || 'Tunai') + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);text-align:right;font-weight:700;" class="tabular">' + esc(rp(r.nominal)) + '</td>' +
          '<td style="padding:8px 10px;border-bottom:1px solid var(--border);">' + badge(r.status || 'AKTIF', r.status === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td></tr>';
      }).join('') : '<tr><td colspan="4" style="padding:18px;text-align:center;color:var(--text-muted);">Belum ada pembayaran.</td></tr>') +
      '</tbody></table></div>', 'wide');
  };

  M._modals.ku_setoran_form = function () {
    var kOpts = (ks.prg.data && ks.prg.data.kelas_options) || [];
    return modalShell('Catat Setoran Manual ke Bendahara',
      '<form id="kuSetoranForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kelas</label><select class="input" name="kelas_id" required>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
        '<div class="grid-2">' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Nominal (Rp)</label><input class="input" type="number" min="100" name="nominal" required /></div>' +
          '<div class="field"><label style="font-size:12px;font-weight:700;">Tanggal</label><input class="input" type="date" name="tanggal" required value="' + esc(todayISO()) + '" /></div>' +
        '</div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Diterima Oleh (Bendahara)</label><input class="input" name="diterima_oleh" required placeholder="Nama penerima fisik" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Catatan</label><input class="input" name="catatan" placeholder="Opsional" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Serah Terima</button>' +
      '</form>', 'compact');
  };

  /* ==================== EVENT HANDLERS (SAFE CHAINING) ==================== */
  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ku-') !== 0) {
      if (typeof prevClick === 'function') prevClick(act, el, evt, state, API);
      return;
    }
    if (act === 'ku-noop') { evt.stopPropagation(); return; }
    if (act === 'ku-tb-filter') {
      var ts = document.getElementById('kuTbSearch');
      var tk = document.getElementById('kuTbKelas');
      if (ts) ks.tb.search = ts.value.trim();
      if (tk && tk.value !== ks.tb.kelasId) { ks.tb.kelasId = tk.value; loadTabungan(state, API); }
      else rerender(true);
    } else if (act === 'ku-tb-export') {
      var list = (ks.tb.data && ks.tb.data.students) || [];
      if (!list.length) return toast('Tidak ada data tabungan.');
      downloadCsv('tabungan-siswa.csv',
        ['NIS', 'Nama Siswa', 'Kelas', 'Total Setor', 'Total Tarik', 'Saldo', 'Terakhir Transaksi'],
        list.map(function (s) { return [s.nis, s.nama_siswa, s.nama_kelas, s.total_setor, s.total_tarik, s.saldo, s.terakhir_transaksi]; })
      );
      toast('CSV tabungan berhasil diunduh.');
    } else if (act === 'ku-tb-new') {
      openModal({ kind: 'ku_tb_form' });
    } else if (act === 'ku-tb-quick') {
      openModal({ kind: 'ku_tb_form', siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama') });
    } else if (act === 'ku-tb-ledger') {
      var sid = el.getAttribute('data-sid');
      var nama = el.getAttribute('data-nama');
      API.getTabunganLedger(sid, true).then(function (res) {
        if (res && res.ok) openModal({ kind: 'ku_tb_ledger', siswa_id: sid, nama: nama, data: res });
        else toast((res && res.message) || 'Gagal memuat buku besar.');
      });
    } else if (act === 'ku-tb-correct') {
      openModal({
        kind: 'ku_tb_form', orig_id: el.getAttribute('data-orig'),
        siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama'),
        jenis: el.getAttribute('data-jenis'), nominal: el.getAttribute('data-nominal'),
        tanggal: el.getAttribute('data-tanggal'), keterangan: el.getAttribute('data-ket')
      });
    } else if (act === 'ku-prg-select') {
      ks.prg.programId = el.getAttribute('data-id') || '';
      loadProgram(state, API);
    } else if (act === 'ku-prg-filter') {
      var ps = document.getElementById('kuPrgSearch');
      var pk = document.getElementById('kuPrgKelas');
      if (ps) ks.prg.search = ps.value.trim();
      if (pk && pk.value !== ks.prg.kelasId) { ks.prg.kelasId = pk.value; loadProgram(state, API); }
      else rerender(true);
    } else if (act === 'ku-pay-new') {
      openModal({ kind: 'ku_pay_form' });
    } else if (act === 'ku-pay-quick') {
      openModal({ kind: 'ku_pay_form', siswa_id: el.getAttribute('data-sid'), nama: el.getAttribute('data-nama') });
    } else if (act === 'ku-pay-ledger') {
      var psid = el.getAttribute('data-sid');
      var pnama = el.getAttribute('data-nama');
      API.getPembayaranLedger(psid, ks.prg.programId, true).then(function (res) {
        if (res && res.ok) openModal({ kind: 'ku_pay_ledger', nama: pnama, data: res });
        else toast((res && res.message) || 'Gagal memuat riwayat pembayaran.');
      });
    } else if (act === 'ku-setoran-new') {
      openModal({ kind: 'ku_setoran_form' });
    }
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('ku') !== 0) {
      if (typeof prevSubmit === 'function') prevSubmit(form, state, API);
      return;
    }
    var fd = new FormData(form);
    if (fid === 'kuTbForm') {
      var origId = form.getAttribute('data-orig');
      var payload = {
        siswa_id: form.getAttribute('data-sid') || String(fd.get('siswa_id') || ''),
        jenis: String(fd.get('jenis') || 'SETOR'),
        nominal: Number(fd.get('nominal')) || 0,
        tanggal: String(fd.get('tanggal') || todayISO()),
        keterangan: String(fd.get('keterangan') || '').trim()
      };
      var req = origId
        ? API.correctTabungan(Object.assign({ orig_id: origId, alasan_koreksi: String(fd.get('alasan_koreksi') || '').trim() }, payload))
        : API.recordTabungan(payload);
      req.then(function (res) {
        toast((res && res.message) || (res && res.ok ? 'Transaksi tabungan tersimpan.' : 'Gagal menyimpan transaksi.'));
        if (res && res.ok) { closeModal(); loadTabungan(state, API); refreshHomeSummary(); }
      });
    } else if (fid === 'kuPayForm') {
      API.recordPembayaranProgram({
        program_id: ks.prg.programId,
        siswa_id: form.getAttribute('data-sid') || String(fd.get('siswa_id') || ''),
        nominal: Number(fd.get('nominal')) || 0,
        metode: String(fd.get('metode') || 'Tunai'),
        tanggal: String(fd.get('tanggal') || todayISO()),
        catatan: String(fd.get('catatan') || '').trim()
      }).then(function (res) {
        toast((res && res.message) || (res && res.ok ? 'Pembayaran tersimpan.' : 'Gagal menyimpan pembayaran.'));
        if (res && res.ok) { closeModal(); loadProgram(state, API); refreshHomeSummary(); }
      });
    } else if (fid === 'kuSetoranForm') {
      API.recordSetoranManual({
        program_id: ks.prg.programId,
        kelas_id: String(fd.get('kelas_id') || ''),
        nominal: Number(fd.get('nominal')) || 0,
        tanggal: String(fd.get('tanggal') || todayISO()),
        diterima_oleh: String(fd.get('diterima_oleh') || '').trim(),
        catatan: String(fd.get('catatan') || '').trim()
      }).then(function (res) {
        toast((res && res.message) || (res && res.ok ? 'Setoran bendahara tersimpan.' : 'Gagal menyimpan setoran.'));
        if (res && res.ok) { closeModal(); loadProgram(state, API); refreshHomeSummary(); }
      });
    }
  };
})();