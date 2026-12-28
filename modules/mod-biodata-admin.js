/**
 * mod-biodata-admin.js — Modul Antarmuka LMS Sekolah (v8.1)
 * Membuka tab: data_siswa, data_anak, akun, kelas_ta, kelola_program, pengaturan
 * Simpan di repository GitHub Pages pada folder: modules/mod-biodata-admin.js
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
  function downloadCsv(filename, headers, rows) {
    var lines = [headers.map(safeCsvCell).join(',')];
    for (var i = 0; i < rows.length; i++) {
      lines.push(rows[i].map(safeCsvCell).join(','));
    }
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function parseCsvRows(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (lines.length < 2) return [];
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
    var hdr = splitLine(lines[0]).map(function (h) { return h.toLowerCase().replace(/[^a-z0-9_]/g, '_'); });
    var items = [];
    for (var r = 1; r < lines.length; r++) {
      var cols = splitLine(lines[r]);
      var obj = {};
      for (var c = 0; c < hdr.length; c++) obj[hdr[c]] = cols[c] != null ? cols[c] : '';
      items.push(obj);
    }
    return items;
  }

  function alertBox(kind, msg) {
    return '<div class="alert-box is-' + kind + '" style="margin-bottom:12px;"><div>' + esc(msg) + '</div></div>';
  }
  function statusBadge(st) {
    var s = String(st || '').toUpperCase();
    var cls = (s === 'AKTIF' || s === 'LENGKAP') ? 'b-emerald'
      : (s === 'ARSIP' || s === 'BELUM_LENGKAP' || s === 'DRAF') ? 'b-amber'
      : (s === 'NONAKTIF') ? 'b-rose' : 'b-muted';
    return '<span class="badge ' + cls + '">' + esc(s || '-') + '</span>';
  }

  var BIO_FIELDS = [
    ['nis', 'NIS', 'text'],
    ['nisn', 'NISN', 'text'],
    ['nama_siswa', 'Nama Lengkap Siswa', 'text'],
    ['tempat_lahir', 'Tempat Lahir', 'text'],
    ['tanggal_lahir', 'Tanggal Lahir', 'date'],
    ['nama_ayah', 'Nama Ayah', 'text'],
    ['pekerjaan_ayah', 'Pekerjaan Ayah', 'text'],
    ['nama_ibu', 'Nama Ibu', 'text'],
    ['pekerjaan_ibu', 'Pekerjaan Ibu', 'text'],
    ['no_hp_ortu', 'No. HP Orang Tua', 'tel'],
    ['no_hp_siswa', 'No. HP Siswa', 'tel'],
    ['alamat_kk', 'Alamat sesuai KK', 'textarea']
  ];

  var ms = {
    bio: { loading: false, loaded: false, error: '', data: null, search: '', status: '', kelasId: '' },
    bioAnak: { loading: false, loaded: false, error: '', data: null, lastSid: '' },
    akun: { loading: false, loaded: false, error: '', items: [], search: '', peran: '', status: '' },
    master: { loading: false, loaded: false, error: '', data: null, subTab: 'ta', selectedTaId: '', guruList: [], siswaList: [] },
    prgMaster: { loading: false, loaded: false, error: '', items: [] },
    settings: { loading: false, loaded: false, error: '', data: null }
  };

  /* ==================== LOADERS ==================== */

  function loadBiodataList(state, API) {
    if (ms.bio.loading) return;
    ms.bio.loading = true; ms.bio.error = '';
    API.getBiodataList({
      search: ms.bio.search,
      status_lengkap: ms.bio.status,
      kelas_id: ms.bio.kelasId
    }).then(function (res) {
      ms.bio.loading = false;
      if (res && res.ok) { ms.bio.data = res; ms.bio.loaded = true; }
      else ms.bio.error = (res && res.message) || 'Gagal memuat data siswa.';
      rerender(true);
    });
  }

  function loadBioAnak(state, API) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    if (!sid || ms.bioAnak.loading) return;
    ms.bioAnak.loading = true; ms.bioAnak.error = ''; ms.bioAnak.lastSid = sid;
    API.getBiodata(sid).then(function (res) {
      ms.bioAnak.loading = false;
      if (res && res.ok) { ms.bioAnak.data = res; ms.bioAnak.loaded = true; }
      else ms.bioAnak.error = (res && res.message) || 'Gagal memuat biodata anak.';
      rerender(true);
    });
  }

  function loadAccounts(state, API) {
    if (ms.akun.loading) return;
    ms.akun.loading = true; ms.akun.error = '';
    API.listAccounts({
      search: ms.akun.search,
      peran: ms.akun.peran,
      status_akun: ms.akun.status
    }).then(function (res) {
      ms.akun.loading = false;
      if (res && res.ok) { ms.akun.items = Array.isArray(res.items) ? res.items : []; ms.akun.loaded = true; }
      else ms.akun.error = (res && res.message) || 'Gagal memuat daftar akun.';
      rerender(true);
    });
  }

  function loadMaster(state, API, taId) {
    if (ms.master.loading) return;
    ms.master.loading = true; ms.master.error = '';
    var targetTa = taId !== undefined ? taId : ms.master.selectedTaId;
    Promise.all([
      API.getMasterOverview(targetTa || ''),
      API.listAccounts({ peran: 'GURU', status_akun: 'AKTIF' }),
      API.listAccounts({ peran: 'SISWA', status_akun: 'AKTIF' })
    ]).then(function (arr) {
      ms.master.loading = false;
      var ov = arr[0];
      if (ov && ov.ok) {
        ms.master.data = ov;
        ms.master.selectedTaId = ov.selected_ta_id || '';
        ms.master.loaded = true;
      } else {
        ms.master.error = (ov && ov.message) || 'Gagal memuat data master kelas & tahun ajaran.';
      }
      ms.master.guruList = (arr[1] && arr[1].ok && Array.isArray(arr[1].items)) ? arr[1].items : [];
      ms.master.siswaList = (arr[2] && arr[2].ok && Array.isArray(arr[2].items)) ? arr[2].items : [];
      rerender(true);
    });
  }

  function loadProgramsMaster(state, API) {
    if (ms.prgMaster.loading) return;
    ms.prgMaster.loading = true; ms.prgMaster.error = '';
    API.listPrograms('').then(function (res) {
      ms.prgMaster.loading = false;
      if (res && res.ok) { ms.prgMaster.items = Array.isArray(res.items) ? res.items : []; ms.prgMaster.loaded = true; }
      else ms.prgMaster.error = (res && res.message) || 'Gagal memuat daftar program.';
      rerender(true);
    });
  }

  function loadSettings(state, API) {
    if (ms.settings.loading) return;
    ms.settings.loading = true; ms.settings.error = '';
    API.getSettings().then(function (res) {
      ms.settings.loading = false;
      if (res && res.ok) { ms.settings.data = res.settings || {}; ms.settings.loaded = true; }
      else ms.settings.error = (res && res.message) || 'Gagal memuat pengaturan sekolah.';
      rerender(true);
    });
  }

  /* ==================== TAB: DATA SISWA (STAFF) ==================== */
  M.data_siswa = {
    onEnter: function (state, API) { loadBiodataList(state, API); },
    render: function (state, API) {
      if (!ms.bio.loaded && !ms.bio.loading && !ms.bio.error) {
        setTimeout(function () { loadBiodataList(state, API); }, 0);
      }
      var d = ms.bio.data;
      var kpi = (d && d.kpi) || { total: 0, lengkap: 0, belum_lengkap: 0 };
      var items = (d && Array.isArray(d.items)) ? d.items : [];
      var kelasOpts = [];
      var seenK = {};
      for (var i = 0; i < items.length; i++) {
        if (items[i].kelas_id && !seenK[items[i].kelas_id]) {
          seenK[items[i].kelas_id] = true;
          kelasOpts.push({ id: items[i].kelas_id, nama: items[i].nama_kelas });
        }
      }
      var rowsHtml = items.length ? items.map(function (it) {
        return '<tr>' +
          '<td class="tabular">' + esc(it.no_absen || '-') + '</td>' +
          '<td><strong>' + esc(it.nama_siswa) + '</strong><div style="font-size:11.5px;color:var(--text-muted);">NIS: ' + esc(it.nis || '-') + ' &bull; NISN: ' + esc(it.nisn || '-') + '</div></td>' +
          '<td>' + esc(it.nama_kelas || '-') + '</td>' +
          '<td>' + esc(it.no_hp_ortu || '-') + '</td>' +
          '<td>' + statusBadge(it.status_lengkap) + '</td>' +
          '<td style="text-align:right;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-bio-open" data-sid="' + esc(it.siswa_id) + '">Lihat / Edit</button></td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">' + (ms.bio.loading ? 'Memuat data siswa...' : 'Belum ada data siswa yang cocok.') + '</td></tr>';

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Data Siswa</h1><p class="page-sub">12 field biodata lengkap dengan penguncian NIS/NISN/Nama bagi Orang Tua.</p></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="ba-bio-export">Ekspor CSV</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="ba-bio-refresh">Muat Ulang</button>' +
          '</div>' +
        '</div>' +
        (ms.bio.error ? alertBox('error', ms.bio.error) : '') +
        '<div class="kpi-grid-3">' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Total Siswa</div><div class="kpi-mini-val tabular">' + kpi.total + '</div><div class="kpi-mini-sub">Pada periode aktif</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Biodata Lengkap</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + kpi.lengkap + '</div><div class="kpi-mini-sub">12 field terisi</div></div>' +
          '<div class="card kpi-mini"><div class="kpi-mini-label">Belum Lengkap</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + kpi.belum_lengkap + '</div><div class="kpi-mini-sub">Perlu dilengkapi wali/ortu</div></div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:190px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Cari Nama / NIS / NISN</label><input type="search" class="input" id="baBioSearch" value="' + esc(ms.bio.search) + '" placeholder="Ketik kata kunci..." /></div>' +
          '<div style="min-width:150px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Status Kelengkapan</label><select class="input" id="baBioStatus"><option value="">Semua Status</option><option value="LENGKAP"' + (ms.bio.status === 'LENGKAP' ? ' selected' : '') + '>Lengkap</option><option value="BELUM_LENGKAP"' + (ms.bio.status === 'BELUM_LENGKAP' ? ' selected' : '') + '>Belum Lengkap</option></select></div>' +
          (kelasOpts.length > 1 ? '<div style="min-width:150px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Kelas</label><select class="input" id="baBioKelas"><option value="">Semua Kelas</option>' + kelasOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ms.bio.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ba-bio-filter">Terapkan</button>' +
        '</div>' +
        '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:11px 12px;">No</th><th style="padding:11px 12px;">Siswa</th><th style="padding:11px 12px;">Kelas</th><th style="padding:11px 12px;">HP Ortu</th><th style="padding:11px 12px;">Status</th><th style="padding:11px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + rowsHtml.replace(/<td/g, '<td style="padding:11px 12px;border-bottom:1px solid var(--border);"') + '</tbody>' +
        '</table></div>' +
      '</div>';
    }
  };

  /* ==================== TAB: DATA ANAK (ORANG TUA MOBILE) ==================== */
  M.data_anak = {
    onEnter: function (state, API) { loadBioAnak(state, API); },
    renderMobile: function (state, API) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ms.bioAnak.loaded || ms.bioAnak.lastSid !== sid) && !ms.bioAnak.loading && !ms.bioAnak.error) {
        setTimeout(function () { loadBioAnak(state, API); }, 0);
      }
      var d = ms.bioAnak.data;
      if (!d) {
        return '<div class="card">' + (ms.bioAnak.error ? alertBox('error', ms.bioAnak.error) : '<p style="font-size:13px;color:var(--text-muted);">Memuat biodata anak...</p>') + '</div>';
      }
      var bio = d.biodata || {};
      var locked = Array.isArray(d.locked_fields) ? d.locked_fields : ['nis', 'nisn', 'nama_siswa'];
      var canEdit = !!d.can_edit;
      var fieldsHtml = BIO_FIELDS.map(function (f) {
        var key = f[0], lbl = f[1], type = f[2];
        var isLocked = locked.indexOf(key) !== -1 || !canEdit;
        var val = bio[key] || '';
        return '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">' + esc(lbl) + (locked.indexOf(key) !== -1 ? ' <span class="badge b-muted">Terkunci</span>' : '') + '</label>' +
          (type === 'textarea'
            ? '<textarea class="input" name="' + key + '" rows="2"' + (isLocked ? ' disabled' : '') + '>' + esc(val) + '</textarea>'
            : '<input class="input" type="' + type + '" name="' + key + '" value="' + esc(val) + '"' + (isLocked ? ' disabled' : '') + ' />') +
        '</div>';
      }).join('');
      return '<div class="card">' +
        '<h3 style="font-size:16px;font-weight:800;margin-bottom:4px;">Biodata Anak</h3>' +
        '<p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">NIS, NISN, dan Nama hanya dapat diubah oleh Admin atau Wali Kelas.</p>' +
        (d.edit_notice ? alertBox('warn', d.edit_notice) : '') +
        '<form id="baBioAnakForm" data-sid="' + esc(bio.siswa_id || sid) + '">' + fieldsHtml +
          (canEdit ? '<button type="submit" class="btn btn-primary btn-block" style="margin-top:8px;">Simpan Perubahan Biodata</button>' : '') +
        '</form>' +
      '</div>';
    }
  };

  /* ==================== TAB: MANAJEMEN AKUN (ADMIN) ==================== */
  M.akun = {
    onEnter: function (state, API) { loadAccounts(state, API); },
    render: function (state, API) {
      if (!ms.akun.loaded && !ms.akun.loading && !ms.akun.error) {
        setTimeout(function () { loadAccounts(state, API); }, 0);
      }
      var items = ms.akun.items;
      var rowsHtml = items.length ? items.map(function (u) {
        var locked = u.terkunci_hingga && new Date(u.terkunci_hingga).getTime() > Date.now();
        return '<tr>' +
          '<td style="padding:11px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(u.nama_lengkap) + '</strong><div style="font-size:11.5px;color:var(--text-muted);">ID: <code>' + esc(u.identifier) + '</code> &bull; ' + esc(u.id) + '</div></td>' +
          '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + statusBadge(u.peran) + '</td>' +
          '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + esc(u.no_hp || '-') + '<div style="font-size:11px;color:var(--text-muted);">' + esc(u.email || '') + '</div></td>' +
          '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + statusBadge(u.status_akun) + (locked ? ' <span class="badge b-amber">Terkunci</span>' : '') + '</td>' +
          '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap;">' +
            '<div style="display:inline-flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="ba-akun-edit" data-id="' + esc(u.id) + '">Edit</button>' +
              '<button type="button" class="btn btn-soft btn-xs" data-action="ba-akun-reset" data-id="' + esc(u.id) + '" data-nama="' + esc(u.nama_lengkap) + '">Reset Sandi</button>' +
              (locked ? '<button type="button" class="btn btn-amber btn-xs" data-action="ba-akun-unlock" data-id="' + esc(u.id) + '">Buka Kunci</button>' : '') +
              (u.status_akun === 'AKTIF'
                ? '<button type="button" class="btn btn-outline btn-xs" data-action="ba-akun-deact" data-id="' + esc(u.id) + '" data-nama="' + esc(u.nama_lengkap) + '">Nonaktifkan</button>'
                : '<button type="button" class="btn btn-emerald btn-xs" data-action="ba-akun-react" data-id="' + esc(u.id) + '">Aktifkan</button>') +
              '<button type="button" class="btn btn-rose btn-xs" data-action="ba-akun-del" data-id="' + esc(u.id) + '" data-nama="' + esc(u.nama_lengkap) + '">Hapus</button>' +
            '</div>' +
          '</td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">' + (ms.akun.loading ? 'Memuat akun...' : 'Tidak ada akun ditemukan.') + '</td></tr>';

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Manajemen Akun</h1><p class="page-sub">Kelola 4 peran, sandi sementara WhatsApp, status aktif, impor CSV, &amp; hapus permanen 2 lapis.</p></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="ba-akun-import">Impor CSV</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="ba-akun-new">+ Tambah Akun</button>' +
          '</div>' +
        '</div>' +
        (ms.akun.error ? alertBox('error', ms.akun.error) : '') +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:190px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Cari Nama / ID Login</label><input type="search" class="input" id="baAkunSearch" value="' + esc(ms.akun.search) + '" placeholder="Cari..." /></div>' +
          '<div style="min-width:140px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Peran</label><select class="input" id="baAkunPeran"><option value="">Semua</option><option value="ADMIN"' + (ms.akun.peran === 'ADMIN' ? ' selected' : '') + '>ADMIN</option><option value="GURU"' + (ms.akun.peran === 'GURU' ? ' selected' : '') + '>GURU</option><option value="SISWA"' + (ms.akun.peran === 'SISWA' ? ' selected' : '') + '>SISWA</option><option value="ORANG_TUA"' + (ms.akun.peran === 'ORANG_TUA' ? ' selected' : '') + '>ORANG_TUA</option></select></div>' +
          '<div style="min-width:140px;"><label style="font-size:11.5px;font-weight:700;color:var(--text-muted);display:block;margin-bottom:4px;">Status</label><select class="input" id="baAkunStatus"><option value="">Semua</option><option value="AKTIF"' + (ms.akun.status === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (ms.akun.status === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ba-akun-filter">Terapkan</button>' +
        '</div>' +
        '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:11px 12px;">Nama &amp; ID Login</th><th style="padding:11px 12px;">Peran</th><th style="padding:11px 12px;">Kontak</th><th style="padding:11px 12px;">Status</th><th style="padding:11px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table></div>' +
      '</div>';
    }
  };

  /* ==================== TAB: KELAS & TAHUN AJARAN (ADMIN) ==================== */
  M.kelas_ta = {
    onEnter: function (state, API) { loadMaster(state, API); },
    render: function (state, API) {
      if (!ms.master.loaded && !ms.master.loading && !ms.master.error) {
        setTimeout(function () { loadMaster(state, API); }, 0);
      }
      var ov = ms.master.data;
      var taList = (ov && Array.isArray(ov.tahun_ajaran)) ? ov.tahun_ajaran : [];
      var kelasList = (ov && Array.isArray(ov.kelas)) ? ov.kelas : [];
      var mapelList = (ov && Array.isArray(ov.mapel)) ? ov.mapel : [];
      var pkList = (ov && Array.isArray(ov.pengajar_kelas)) ? ov.pengajar_kelas : [];
      var akList = (ov && Array.isArray(ov.anggota_kelas)) ? ov.anggota_kelas : [];
      var guruMap = {};
      ms.master.guruList.forEach(function (g) { guruMap[g.id] = g.nama_lengkap; });
      var mapelMap = {};
      mapelList.forEach(function (mp) { mapelMap[mp.id] = mp.nama_mapel; });
      var kelasMap = {};
      kelasList.forEach(function (k) { kelasMap[k.id] = k.nama_kelas; });
      var tab = ms.master.subTab;

      var bodyHtml = '';
      if (tab === 'ta') {
        bodyHtml = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;"><h3 style="font-size:15px;font-weight:800;">Daftar Tahun Ajaran</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-ta-new">+ Buat TA DRAF</button></div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Kode / Nama</th><th style="padding:10px 12px;">Semester</th><th style="padding:10px 12px;">Rentang</th><th style="padding:10px 12px;">Status</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead><tbody>' +
          (taList.length ? taList.map(function (t) {
            return '<tr><td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(t.nama) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(t.kode) + '</div></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(t.semester) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);" class="tabular">' + esc(t.tanggal_mulai) + ' s/d ' + esc(t.tanggal_selesai) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + statusBadge(t.status) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;">' +
                (String(t.status).toUpperCase() === 'DRAF' ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ba-ta-activate" data-id="' + esc(t.id) + '" data-nama="' + esc(t.nama) + '">Aktifkan</button>' : '<span style="font-size:11.5px;color:var(--text-muted);">' + esc(t.status === 'AKTIF' ? 'Aktif saat ini' : 'Read-Only') + '</span>') +
              '</td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:var(--text-muted);">Belum ada tahun ajaran.</td></tr>') +
          '</tbody></table></div></div>';
      } else if (tab === 'kelas') {
        bodyHtml = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;"><h3 style="font-size:15px;font-weight:800;">Kelas &amp; Wali Kelas</h3><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-enroll-new">Atur Rombel Siswa</button><button type="button" class="btn btn-primary btn-xs" data-action="ba-kelas-new">+ Tambah Kelas</button></div></div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:10px 12px;">Kelas</th><th style="padding:10px 12px;">Tingkat</th><th style="padding:10px 12px;">Wali Kelas</th><th style="padding:10px 12px;">Jumlah Siswa</th><th style="padding:10px 12px;text-align:right;">Aksi</th></tr></thead><tbody>' +
          (kelasList.length ? kelasList.map(function (k) {
            var cnt = akList.filter(function (a) { return a.kelas_id === k.id && a.status === 'AKTIF'; }).length;
            return '<tr><td style="padding:10px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(k.nama_kelas) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(k.id) + '</div></td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(k.tingkat_id) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);">' + esc(guruMap[k.wali_kelas_id] || (k.wali_kelas_id || '-')) + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);" class="tabular">' + cnt + '</td>' +
              '<td style="padding:10px 12px;border-bottom:1px solid var(--border);text-align:right;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-wali-assign" data-id="' + esc(k.id) + '" data-nama="' + esc(k.nama_kelas) + '" data-wali="' + esc(k.wali_kelas_id || '') + '">Tetapkan Wali</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="padding:20px;text-align:center;color:var(--text-muted);">Belum ada kelas pada TA ini.</td></tr>') +
          '</tbody></table></div></div>';
      } else {
        bodyHtml = '<div class="grid-2">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Mata Pelajaran</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-mapel-new">+ Mapel</button></div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;"><tbody>' +
          (mapelList.length ? mapelList.map(function (mp) {
            return '<tr><td style="padding:9px 12px;border-bottom:1px solid var(--border);"><code>' + esc(mp.kode) + '</code></td><td style="padding:9px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(mp.nama_mapel) + '</strong></td><td style="padding:9px 12px;border-bottom:1px solid var(--border);">' + statusBadge(mp.status) + '</td></tr>';
          }).join('') : '<tr><td style="padding:18px;text-align:center;color:var(--text-muted);">Belum ada mata pelajaran.</td></tr>') +
          '</tbody></table></div></div>' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Pengajar per Kelas</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-pk-new">+ Atur</button></div>' +
          '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;"><tbody>' +
          (pkList.length ? pkList.map(function (pk) {
            return '<tr><td style="padding:9px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(kelasMap[pk.kelas_id] || pk.kelas_id) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(mapelMap[pk.mapel_id] || pk.mapel_id) + '</div></td><td style="padding:9px 12px;border-bottom:1px solid var(--border);">' + esc(guruMap[pk.guru_id] || pk.guru_id) + '</td></tr>';
          }).join('') : '<tr><td style="padding:18px;text-align:center;color:var(--text-muted);">Belum ada pengajar ditugaskan.</td></tr>') +
          '</tbody></table></div></div></div>';
      }

      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Kelas &amp; Tahun Ajaran</h1><p class="page-sub">Pengaturan semester, wali kelas, rombel siswa, mata pelajaran, &amp; Mode Arsip.</p></div>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ba-master-refresh">Muat Ulang</button>' +
        '</div>' +
        (ms.master.error ? alertBox('error', ms.master.error) : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-sm ' + (tab === 'ta' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="ta">Tahun Ajaran</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'kelas' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="kelas">Kelas &amp; Wali</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'mapel' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="mapel">Mapel &amp; Pengajar</button>' +
        '</div>' +
        bodyHtml +
      '</div>';
    }
  };

  /* ==================== TAB: KELOLA PROGRAM (ADMIN) ==================== */
  M.kelola_program = {
    onEnter: function (state, API) { loadProgramsMaster(state, API); },
    render: function (state, API) {
      if (!ms.prgMaster.loaded && !ms.prgMaster.loading && !ms.prgMaster.error) {
        setTimeout(function () { loadProgramsMaster(state, API); }, 0);
      }
      var items = ms.prgMaster.items;
      return '<div class="view-enter">' +
        '<div class="page-head">' +
          '<div><h1 class="page-title">Kelola Program Sekolah</h1><p class="page-sub">Eksklusif Admin: buat, ubah, dan nonaktifkan program iuran / kegiatan Laci 2.</p></div>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="ba-prg-new"' + (isArchive(state) ? ' disabled' : '') + '>+ Tambah Program</button>' +
        '</div>' +
        (ms.prgMaster.error ? alertBox('error', ms.prgMaster.error) : '') +
        '<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px;">' +
          '<thead><tr style="border-bottom:1px solid var(--border);text-align:left;color:var(--text-muted);font-size:11.5px;"><th style="padding:11px 12px;">Kode</th><th style="padding:11px 12px;">Nama Program</th><th style="padding:11px 12px;">Target per Siswa</th><th style="padding:11px 12px;">Penerima Fisik</th><th style="padding:11px 12px;">Status</th><th style="padding:11px 12px;text-align:right;">Aksi</th></tr></thead>' +
          '<tbody>' + (items.length ? items.map(function (p) {
            return '<tr>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);"><code>' + esc(p.kode) + '</code></td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);"><strong>' + esc(p.nama_program) + '</strong></td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);" class="tabular">' + esc(rp(p.target_nominal)) + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + esc(p.nama_penerima_fisik || '-') + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);">' + statusBadge(p.status) + '</td>' +
              '<td style="padding:11px 12px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap;">' +
                '<button type="button" class="btn btn-outline btn-xs" data-action="ba-prg-edit" data-id="' + esc(p.id) + '">Edit</button> ' +
                '<button type="button" class="btn btn-rose btn-xs" data-action="ba-prg-del" data-id="' + esc(p.id) + '" data-nama="' + esc(p.nama_program) + '">Hapus/Nonaktif</button>' +
              '</td></tr>';
          }).join('') : '<tr><td colspan="6" style="padding:22px;text-align:center;color:var(--text-muted);">' + (ms.prgMaster.loading ? 'Memuat program...' : 'Belum ada program sekolah.') + '</td></tr>') +
          '</tbody></table></div>' +
      '</div>';
    }
  };

  /* ==================== TAB: PENGATURAN & ARSIP (ADMIN) ==================== */
  M.pengaturan = {
    onEnter: function (state, API) { loadSettings(state, API); },
    render: function (state, API) {
      if (!ms.settings.loaded && !ms.settings.loading && !ms.settings.error) {
        setTimeout(function () { loadSettings(state, API); }, 0);
      }
      var s = ms.settings.data || {};
      var cfg = window.LMS_CONFIG || {};
      return '<div class="view-enter">' +
        '<div class="page-head"><div><h1 class="page-title">Pengaturan &amp; Arsip</h1><p class="page-sub">Identitas sekolah, sakelar privasi keuangan siswa, batas edit biodata orang tua, &amp; mode backend.</p></div></div>' +
        (ms.settings.error ? alertBox('error', ms.settings.error) : '') +
        '<div class="grid-2">' +
          '<form id="baSettingsForm" class="card">' +
            '<h3 style="font-size:15px;font-weight:800;margin-bottom:12px;">Pengaturan Sekolah</h3>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Nama Sekolah</label><input class="input" name="nama_sekolah" required value="' + esc(s.nama_sekolah || (state.sekolah && state.sekolah.nama) || '') + '" /></div>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Tampilkan Keuangan ke Siswa</label><select class="input" name="tampilkan_keuangan_siswa"><option value="YA"' + (s.tampilkan_keuangan_siswa === true || String(s.tampilkan_keuangan_siswa).toUpperCase() === 'YA' ? ' selected' : '') + '>YA</option><option value="TIDAK"' + (s.tampilkan_keuangan_siswa === false || String(s.tampilkan_keuangan_siswa).toUpperCase() === 'TIDAK' ? ' selected' : '') + '>TIDAK</option></select></div>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Izinkan Orang Tua Edit Biodata</label><select class="input" name="izinkan_ortu_edit_biodata"><option value="YA"' + (s.izinkan_ortu_edit_biodata === true || String(s.izinkan_ortu_edit_biodata).toUpperCase() === 'YA' ? ' selected' : '') + '>YA</option><option value="TIDAK"' + (s.izinkan_ortu_edit_biodata === false || String(s.izinkan_ortu_edit_biodata).toUpperCase() === 'TIDAK' ? ' selected' : '') + '>TIDAK</option></select></div>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Batas Tanggal Edit Biodata Ortu</label><input class="input" type="date" name="batas_edit_biodata_ortu" value="' + esc(s.batas_edit_biodata_ortu || '') + '" /></div>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Batas Susulan Izin (hari)</label><input class="input" type="number" min="0" max="30" name="batas_susulan_izin_hari" value="' + esc(s.batas_susulan_izin_hari != null ? s.batas_susulan_izin_hari : '3') + '" /></div>' +
            '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Kuota AI Harian per Guru</label><input class="input" type="number" min="0" max="100" name="kuota_ai_harian_per_guru" value="' + esc(s.kuota_ai_harian_per_guru != null ? s.kuota_ai_harian_per_guru : '10') + '" /></div>' +
            '<button type="submit" class="btn btn-primary btn-block">Simpan Pengaturan</button>' +
          '</form>' +
          '<div class="card">' +
            '<h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Arsitektur Backend</h3>' +
            '<p style="font-size:13px;color:var(--text-muted);margin-bottom:10px;">Konfigurasi aktif berasal dari <code>config.js</code>.</p>' +
            '<div style="font-size:13px;display:flex;flex-direction:column;gap:8px;">' +
              '<div><strong>Mode Backend:</strong> <code>' + esc(cfg.BACKEND_MODE || 'gas') + '</code></div>' +
              '<div><strong>Versi Frontend:</strong> <code>' + esc(cfg.VERSION || 'v8.1') + '</code></div>' +
              '<div><strong>Status Endpoint <code>getSettings</code>:</strong> ' + (window.LMS_API && typeof window.LMS_API.getSettings === 'function' ? '<span class="badge b-emerald">Tersedia</span>' : '<span class="badge b-rose">Belum Ada</span>') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  };

  /* ==================== MODALS ==================== */
  function modalShell(title, bodyHtml, widthCls) {
    return '<div class="modal-root" data-action="modal-close"><div class="modal-sheet ' + (widthCls || '') + '" data-action="ba-noop">' +
      '<div class="m-head" style="padding:18px 20px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">' +
        '<h3 style="font-size:16px;font-weight:800;">' + esc(title) + '</h3>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="modal-close">Tutup</button>' +
      '</div>' +
      '<div class="m-body" style="padding:18px 20px;max-height:76vh;overflow-y:auto;">' + bodyHtml + '</div>' +
    '</div></div>';
  }

  M._modals.ba_bio_edit = function (m) {
    var d = m.data || {};
    var bio = d.biodata || {};
    var canEdit = !!d.can_edit;
    var fieldsHtml = BIO_FIELDS.map(function (f) {
      var val = bio[f[0]] || '';
      return '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">' + esc(f[1]) + '</label>' +
        (f[2] === 'textarea'
          ? '<textarea class="input" name="' + f[0] + '" rows="2"' + (!canEdit ? ' disabled' : '') + '>' + esc(val) + '</textarea>'
          : '<input class="input" type="' + f[2] + '" name="' + f[0] + '" value="' + esc(val) + '"' + (!canEdit ? ' disabled' : '') + ' />') +
      '</div>';
    }).join('');
    return modalShell('Biodata Siswa: ' + (bio.nama_siswa || ''),
      (d.edit_notice ? alertBox('warn', d.edit_notice) : '') +
      '<form id="baBioStaffForm" data-sid="' + esc(bio.siswa_id || '') + '"><div class="grid-2">' + fieldsHtml + '</div>' +
      (canEdit ? '<button type="submit" class="btn btn-primary btn-block" style="margin-top:8px;">Simpan Biodata</button>' : '') +
      '</form>', 'wide');
  };

  M._modals.ba_akun_form = function (m) {
    var u = m.user || null;
    return modalShell(u ? 'Edit Akun' : 'Tambah Akun Baru',
      '<form id="baAkunForm" data-id="' + esc(u ? u.id : '') + '">' +
        (u ? '' : '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Peran</label><select class="input" name="peran"><option value="SISWA">SISWA</option><option value="GURU">GURU</option><option value="ORANG_TUA">ORANG_TUA</option><option value="ADMIN">ADMIN</option></select></div>') +
        '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">ID Login (NISN / NIP / Username)</label><input class="input" name="identifier" required value="' + esc(u ? u.identifier : '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Nama Lengkap</label><input class="input" name="nama_lengkap" required value="' + esc(u ? u.nama_lengkap : '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">No. HP / WhatsApp</label><input class="input" name="no_hp" value="' + esc(u ? u.no_hp : '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Email (opsional)</label><input class="input" type="email" name="email" value="' + esc(u ? u.email : '') + '" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">' + (u ? 'Simpan Perubahan' : 'Buat Akun & Sandi Sementara') + '</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_cred_show = function (m) {
    return modalShell(m.title || 'Sandi Sementara (Tampil 1x)',
      alertBox('warn', 'Simpan atau kirimkan sandi ini sekarang. Demi keamanan, sandi sementara tidak akan ditampilkan lagi.') +
      '<div class="field"><label style="font-size:12px;font-weight:700;">Sandi Sementara</label><input class="input" readonly value="' + esc(m.temp_password || '') + '" style="font-family:monospace;font-size:16px;font-weight:700;" /></div>' +
      (m.wa_message ? '<div class="field"><label style="font-size:12px;font-weight:700;">Pesan Siap Kirim WhatsApp</label><textarea class="input" id="baWaText" rows="6" readonly>' + esc(m.wa_message) + '</textarea></div>' +
      '<button type="button" class="btn btn-emerald btn-block" data-action="ba-copy-wa">Salin Pesan WhatsApp</button>' : ''), 'compact');
  };

  M._modals.ba_akun_import = function () {
    return modalShell('Impor Akun Massal (CSV)',
      '<p style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px;">Format kolom: <code>peran,identifier,nama_lengkap,no_hp,email,nis,nisn</code></p>' +
      '<form id="baAkunImportForm">' +
        '<div class="field"><textarea class="input" name="csv" rows="7" placeholder="peran,identifier,nama_lengkap,no_hp,email,nis,nisn&#10;SISWA,0099112233,Budi Santoso,08123456789,,24001,0099112233"></textarea></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Impor Akun Sekarang</button>' +
      '</form>', 'wide');
  };

  M._modals.ba_akun_del = function (m) {
    var phrase = 'HAPUS ' + m.id;
    return modalShell('Hapus Akun Permanen',
      alertBox('error', 'Penghapusan permanen hanya diizinkan untuk akun tanpa riwayat transaksi/nilai. Untuk keamanan, ketik persis: ' + phrase) +
      '<form id="baAkunDelForm" data-id="' + esc(m.id) + '">' +
        '<div class="field"><input class="input" name="confirm_text" required placeholder="' + esc(phrase) + '" /></div>' +
        '<button type="submit" class="btn btn-rose btn-block">Hapus Permanen</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_ta_form = function () {
    return modalShell('Buat Tahun Ajaran (DRAF)',
      '<form id="baTaForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nama TA</label><input class="input" name="nama" required placeholder="2026/2027" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kode Unik</label><input class="input" name="kode" required placeholder="TA-2026-GENAP" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Semester</label><select class="input" name="semester"><option value="GANJIL">GANJIL</option><option value="GENAP">GENAP</option></select></div>' +
        '<div class="grid-2"><div class="field"><label style="font-size:12px;font-weight:700;">Tanggal Mulai</label><input class="input" type="date" name="tanggal_mulai" required /></div><div class="field"><label style="font-size:12px;font-weight:700;">Tanggal Selesai</label><input class="input" type="date" name="tanggal_selesai" required /></div></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan DRAF</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_kelas_form = function () {
    var guruOpts = ms.master.guruList.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nama_lengkap) + '</option>'; }).join('');
    var tktList = (ms.master.data && ms.master.data.tingkat) || [{ id: 'TKT-7', nama_tingkat: 'Kelas 7' }, { id: 'TKT-8', nama_tingkat: 'Kelas 8' }, { id: 'TKT-9', nama_tingkat: 'Kelas 9' }];
    return modalShell('Tambah Kelas Baru',
      '<form id="baKelasForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nama Kelas</label><input class="input" name="nama_kelas" required placeholder="VII-A" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Tingkat</label><select class="input" name="tingkat_id">' + tktList.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.nama_tingkat || t.nama || t.id) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Wali Kelas (opsional)</label><select class="input" name="wali_kelas_id"><option value="">-- Belum Ditetapkan --</option>' + guruOpts + '</select></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Kelas</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_wali_form = function (m) {
    var guruOpts = ms.master.guruList.map(function (g) {
      return '<option value="' + esc(g.id) + '"' + (g.id === m.wali_kelas_id ? ' selected' : '') + '>' + esc(g.nama_lengkap) + '</option>';
    }).join('');
    return modalShell('Tetapkan Wali Kelas: ' + (m.nama || ''),
      '<form id="baWaliForm" data-id="' + esc(m.id) + '">' +
        '<div class="field"><select class="input" name="wali_kelas_id"><option value="">-- Kosongkan --</option>' + guruOpts + '</select></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Wali Kelas</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_enroll_form = function () {
    var kelasList = (ms.master.data && ms.master.data.kelas) || [];
    return modalShell('Atur Rombel Siswa',
      '<form id="baEnrollForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Siswa</label><select class="input" name="siswa_id" required>' + ms.master.siswaList.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.nama_lengkap) + ' (' + esc(s.identifier) + ')</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kelas Tujuan</label><select class="input" name="kelas_id" required>' + kelasList.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">No. Absen (0 = otomatis)</label><input class="input" type="number" name="no_absen" min="0" value="0" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Rombel</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_mapel_form = function () {
    return modalShell('Tambah Mata Pelajaran',
      '<form id="baMapelForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kode Mapel</label><input class="input" name="kode" required placeholder="MTK" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nama Mata Pelajaran</label><input class="input" name="nama_mapel" required placeholder="Matematika" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Mapel</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_pk_form = function () {
    var ov = ms.master.data || {};
    var kOpts = (ov.kelas || []).map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('');
    var mOpts = (ov.mapel || []).map(function (mp) { return '<option value="' + esc(mp.id) + '">' + esc(mp.nama_mapel) + '</option>'; }).join('');
    var gOpts = ms.master.guruList.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nama_lengkap) + '</option>'; }).join('');
    return modalShell('Atur Pengajar Kelas',
      '<form id="baPkForm">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kelas</label><select class="input" name="kelas_id" required>' + kOpts + '</select></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Mata Pelajaran</label><select class="input" name="mapel_id" required>' + mOpts + '</select></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Guru Pengampu</label><select class="input" name="guru_id" required>' + gOpts + '</select></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Pengajar</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_prg_form = function (m) {
    var p = m.program || null;
    return modalShell(p ? 'Edit Program Sekolah' : 'Tambah Program Sekolah',
      '<form id="baPrgForm" data-id="' + esc(p ? p.id : '') + '">' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Kode Program</label><input class="input" name="kode" required value="' + esc(p ? p.kode : '') + '" placeholder="STUDY-TOUR" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nama Program</label><input class="input" name="nama_program" required value="' + esc(p ? p.nama_program : '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Target per Siswa (Rp)</label><input class="input" type="number" min="1000" name="target_nominal" required value="' + esc(p ? p.target_nominal : '') + '" /></div>' +
        '<div class="field"><label style="font-size:12px;font-weight:700;">Nama Penerima Fisik / Bendahara</label><input class="input" name="nama_penerima_fisik" value="' + esc(p ? p.nama_penerima_fisik : '') + '" /></div>' +
        (p ? '<div class="field"><label style="font-size:12px;font-weight:700;">Status</label><select class="input" name="status"><option value="AKTIF"' + (p.status === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (p.status === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' : '') +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Program</button>' +
      '</form>', 'compact');
  };

  /* ==================== EVENT HANDLERS (SAFE CHAINING) ==================== */
  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ba-') !== 0) {
      if (typeof prevClick === 'function') prevClick(act, el, evt, state, API);
      return;
    }
    if (act === 'ba-noop') { evt.stopPropagation(); return; }
    if (act === 'ba-bio-refresh' || act === 'ba-bio-filter') {
      var bs = document.getElementById('baBioSearch');
      var bst = document.getElementById('baBioStatus');
      var bk = document.getElementById('baBioKelas');
      if (bs) ms.bio.search = bs.value.trim();
      if (bst) ms.bio.status = bst.value;
      if (bk) ms.bio.kelasId = bk.value;
      loadBiodataList(state, API);
    } else if (act === 'ba-bio-export') {
      var items = (ms.bio.data && ms.bio.data.items) || [];
      if (!items.length) return toast('Tidak ada data siswa untuk diekspor.');
      downloadCsv('biodata-siswa.csv',
        ['No Absen', 'Kelas', 'NIS', 'NISN', 'Nama Siswa', 'Tempat Lahir', 'Tanggal Lahir', 'Nama Ayah', 'Nama Ibu', 'HP Ortu', 'Alamat KK', 'Status'],
        items.map(function (i) { return [i.no_absen, i.nama_kelas, i.nis, i.nisn, i.nama_siswa, i.tempat_lahir, i.tanggal_lahir, i.nama_ayah, i.nama_ibu, i.no_hp_ortu, i.alamat_kk, i.status_lengkap]; })
      );
      toast('CSV biodata berhasil diunduh.');
    } else if (act === 'ba-bio-open') {
      var sid = el.getAttribute('data-sid');
      API.getBiodata(sid).then(function (res) {
        if (res && res.ok) openModal({ kind: 'ba_bio_edit', data: res });
        else toast((res && res.message) || 'Gagal membuka biodata.');
      });
    } else if (act === 'ba-akun-filter') {
      var as = document.getElementById('baAkunSearch');
      var ap = document.getElementById('baAkunPeran');
      var ast = document.getElementById('baAkunStatus');
      if (as) ms.akun.search = as.value.trim();
      if (ap) ms.akun.peran = ap.value;
      if (ast) ms.akun.status = ast.value;
      loadAccounts(state, API);
    } else if (act === 'ba-akun-new') {
      openModal({ kind: 'ba_akun_form', user: null });
    } else if (act === 'ba-akun-edit') {
      var uid = el.getAttribute('data-id');
      var found = ms.akun.items.filter(function (u) { return u.id === uid; })[0];
      if (found) openModal({ kind: 'ba_akun_form', user: found });
    } else if (act === 'ba-akun-import') {
      openModal({ kind: 'ba_akun_import' });
    } else if (act === 'ba-akun-reset') {
      API.resetPassword(el.getAttribute('data-id')).then(function (res) {
        if (res && res.ok) openModal({ kind: 'ba_cred_show', title: 'Sandi Baru: ' + (el.getAttribute('data-nama') || ''), temp_password: res.temp_password, wa_message: res.wa_message });
        else toast((res && res.message) || 'Gagal reset sandi.');
      });
    } else if (act === 'ba-akun-unlock') {
      API.unlockAccount(el.getAttribute('data-id')).then(function (res) {
        toast((res && res.message) || (res && res.ok ? 'Kunci akun dibuka.' : 'Gagal membuka kunci.'));
        if (res && res.ok) loadAccounts(state, API);
      });
    } else if (act === 'ba-akun-deact') {
      API.deactivateAccount(el.getAttribute('data-id'), 'Dinonaktifkan dari panel Admin').then(function (res) {
        toast((res && res.message) || 'Status akun diperbarui.');
        if (res && res.ok) loadAccounts(state, API);
      });
    } else if (act === 'ba-akun-react') {
      API.reactivateAccount(el.getAttribute('data-id')).then(function (res) {
        toast((res && res.message) || 'Akun diaktifkan kembali.');
        if (res && res.ok) loadAccounts(state, API);
      });
    } else if (act === 'ba-akun-del') {
      openModal({ kind: 'ba_akun_del', id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama') });
    } else if (act === 'ba-copy-wa') {
      var ta = document.getElementById('baWaText');
      if (ta && navigator.clipboard) {
        navigator.clipboard.writeText(ta.value).then(function () { toast('Pesan WhatsApp tersalin.'); });
      }
    } else if (act === 'ba-master-tab') {
      ms.master.subTab = el.getAttribute('data-tab') || 'ta';
      rerender(true);
    } else if (act === 'ba-master-refresh') {
      loadMaster(state, API);
    } else if (act === 'ba-ta-new') {
      openModal({ kind: 'ba_ta_form' });
    } else if (act === 'ba-ta-activate') {
      API.switchTahunAjaran('ACTIVATE', { tahun_ajaran_id: el.getAttribute('data-id') }).then(function (res) {
        toast((res && res.message) || 'Tahun ajaran diperbarui.');
        if (res && res.ok) loadMaster(state, API, '');
      });
    } else if (act === 'ba-kelas-new') {
      openModal({ kind: 'ba_kelas_form' });
    } else if (act === 'ba-wali-assign') {
      openModal({ kind: 'ba_wali_form', id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama'), wali_kelas_id: el.getAttribute('data-wali') });
    } else if (act === 'ba-enroll-new') {
      openModal({ kind: 'ba_enroll_form' });
    } else if (act === 'ba-mapel-new') {
      openModal({ kind: 'ba_mapel_form' });
    } else if (act === 'ba-pk-new') {
      openModal({ kind: 'ba_pk_form' });
    } else if (act === 'ba-prg-new') {
      openModal({ kind: 'ba_prg_form', program: null });
    } else if (act === 'ba-prg-edit') {
      var pid = el.getAttribute('data-id');
      var pf = ms.prgMaster.items.filter(function (x) { return x.id === pid; })[0];
      if (pf) openModal({ kind: 'ba_prg_form', program: pf });
    } else if (act === 'ba-prg-del') {
      API.deleteProgram(el.getAttribute('data-id')).then(function (res) {
        toast((res && res.message) || 'Program diperbarui.');
        if (res && res.ok) loadProgramsMaster(state, API);
      });
    }
  };

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('ba') !== 0) {
      if (typeof prevSubmit === 'function') prevSubmit(form, state, API);
      return;
    }
    var fd = new FormData(form);
    if (fid === 'baBioStaffForm' || fid === 'baBioAnakForm') {
      var sid = form.getAttribute('data-sid');
      var fields = {};
      BIO_FIELDS.forEach(function (f) {
        var inp = form.elements[f[0]];
        if (inp && !inp.disabled) fields[f[0]] = String(inp.value || '').trim();
      });
      API.updateBiodata(sid, fields, '').then(function (res) {
        toast((res && res.message) || (res && res.ok ? 'Biodata tersimpan.' : 'Gagal menyimpan biodata.'));
        if (res && res.ok) {
          if (fid === 'baBioStaffForm') { closeModal(); loadBiodataList(state, API); }
          else loadBioAnak(state, API);
        }
      });
    } else if (fid === 'baAkunForm') {
      var eid = form.getAttribute('data-id');
      var payload = {
        identifier: String(fd.get('identifier') || '').trim(),
        nama_lengkap: String(fd.get('nama_lengkap') || '').trim(),
        no_hp: String(fd.get('no_hp') || '').trim(),
        email: String(fd.get('email') || '').trim()
      };
      if (eid) {
        payload.id = eid;
        API.updateAccount(payload).then(function (res) {
          toast((res && res.message) || 'Akun diperbarui.');
          if (res && res.ok) { closeModal(); loadAccounts(state, API); }
        });
      } else {
        payload.peran = String(fd.get('peran') || 'SISWA');
        API.createAccount(payload).then(function (res) {
          if (res && res.ok) {
            loadAccounts(state, API);
            openModal({ kind: 'ba_cred_show', title: 'Akun Dibuat: ' + payload.nama_lengkap, temp_password: res.temp_password, wa_message: res.wa_message });
          } else toast((res && res.message) || 'Gagal membuat akun.');
        });
      }
    } else if (fid === 'baAkunImportForm') {
      var rows = parseCsvRows(fd.get('csv'));
      if (!rows.length) return toast('CSV kosong atau tidak memiliki baris data.');
      API.importAccounts(rows).then(function (res) {
        if (res && res.ok) {
          toast('Berhasil impor ' + res.imported + ' akun (gagal: ' + res.failed + ').');
          closeModal(); loadAccounts(state, API);
        } else toast((res && res.message) || 'Gagal mengimpor akun.');
      });
    } else if (fid === 'baAkunDelForm') {
      API.deleteAccountPermanent(form.getAttribute('data-id'), String(fd.get('confirm_text') || '').trim()).then(function (res) {
        toast((res && res.message) || 'Proses hapus selesai.');
        if (res && res.ok) { closeModal(); loadAccounts(state, API); }
      });
    } else if (fid === 'baTaForm') {
      API.saveTahunAjaran({
        nama: String(fd.get('nama') || '').trim(),
        kode: String(fd.get('kode') || '').trim(),
        semester: String(fd.get('semester') || 'GANJIL'),
        tanggal_mulai: String(fd.get('tanggal_mulai') || ''),
        tanggal_selesai: String(fd.get('tanggal_selesai') || '')
      }).then(function (res) {
        toast((res && res.message) || 'TA disimpan.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baKelasForm') {
      API.saveKelas({
        tahun_ajaran_id: ms.master.selectedTaId,
        nama_kelas: String(fd.get('nama_kelas') || '').trim(),
        tingkat_id: String(fd.get('tingkat_id') || 'TKT-7'),
        wali_kelas_id: String(fd.get('wali_kelas_id') || '')
      }).then(function (res) {
        toast((res && res.message) || 'Kelas disimpan.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baWaliForm') {
      API.assignWaliKelas(form.getAttribute('data-id'), String(fd.get('wali_kelas_id') || '')).then(function (res) {
        toast((res && res.message) || 'Wali kelas diperbarui.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baEnrollForm') {
      API.setClassEnrollment(String(fd.get('siswa_id') || ''), String(fd.get('kelas_id') || ''), 'ENROLL', Number(fd.get('no_absen')) || 0, ms.master.selectedTaId).then(function (res) {
        toast((res && res.message) || 'Rombel diperbarui.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baMapelForm') {
      API.saveMapel({ kode: String(fd.get('kode') || '').trim(), nama_mapel: String(fd.get('nama_mapel') || '').trim() }).then(function (res) {
        toast((res && res.message) || 'Mapel disimpan.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baPkForm') {
      API.savePengajarKelas({
        tahun_ajaran_id: ms.master.selectedTaId,
        kelas_id: String(fd.get('kelas_id') || ''),
        mapel_id: String(fd.get('mapel_id') || ''),
        guru_id: String(fd.get('guru_id') || '')
      }).then(function (res) {
        toast((res && res.message) || 'Pengajar disimpan.');
        if (res && res.ok) { closeModal(); loadMaster(state, API); }
      });
    } else if (fid === 'baPrgForm') {
      API.saveProgram({
        id: form.getAttribute('data-id') || '',
        kode: String(fd.get('kode') || '').trim(),
        nama_program: String(fd.get('nama_program') || '').trim(),
        target_nominal: Number(fd.get('target_nominal')) || 0,
        nama_penerima_fisik: String(fd.get('nama_penerima_fisik') || '').trim(),
        status: String(fd.get('status') || 'AKTIF')
      }).then(function (res) {
        toast((res && res.message) || 'Program disimpan.');
        if (res && res.ok) { closeModal(); loadProgramsMaster(state, API); }
      });
    } else if (fid === 'baSettingsForm') {
      var settingsPayload = {
        nama_sekolah: String(fd.get('nama_sekolah') || '').trim(),
        tampilkan_keuangan_siswa: String(fd.get('tampilkan_keuangan_siswa') || 'YA'),
        izinkan_ortu_edit_biodata: String(fd.get('izinkan_ortu_edit_biodata') || 'TIDAK'),
        batas_edit_biodata_ortu: String(fd.get('batas_edit_biodata_ortu') || ''),
        batas_susulan_izin_hari: String(fd.get('batas_susulan_izin_hari') || '3'),
        kuota_ai_harian_per_guru: String(fd.get('kuota_ai_harian_per_guru') || '10')
      };
      API.updateSettings(settingsPayload).then(function (res) {
        toast(res && res.ok ? 'Pengaturan sekolah berhasil disimpan.' : ((res && res.message) || 'Gagal menyimpan pengaturan.'));
        if (res && res.ok) {
          ms.settings.data = res.settings || settingsPayload;
          if (settingsPayload.nama_sekolah && settingsPayload.nama_sekolah !== '0') {
            state.sekolah.nama = settingsPayload.nama_sekolah;
            document.title = settingsPayload.nama_sekolah + ' — LMS Sekolah';
          }
          state.pengaturan.tampilkan_keuangan_siswa = settingsPayload.tampilkan_keuangan_siswa === 'YA';
          rerender(true);
        }
      });
    }
  };
})();