/**
 * mod-biodata-admin.js — Data Siswa, Data Anak, Akun, Kelas/TA, Program & Pengaturan (v8.14 Utuh)
 */
(function () {
  'use strict';
  var M = (window.LMS_MODULES = window.LMS_MODULES || {});
  M._modals = M._modals || {};
  M._resets = M._resets || [];
  if (!M._resetAll) M._resetAll = function () { M._resets.forEach(function (f) { try { f(); } catch (e) {} }); };

  function core() { return window.LMS_CORE || {}; }
  function esc(v) { return typeof core().escapeHTML === 'function' ? core().escapeHTML(v) : String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function safeCsvCell(v) { return typeof core().safeCsvCell === 'function' ? core().safeCsvCell(v) : '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function rp(n) { return typeof core().rp === 'function' ? core().rp(n) : ('Rp' + (Number(n) || 0).toLocaleString('id-ID')); }
  function toast(m) { if (typeof core().showToast === 'function') core().showToast(m); }
  function rerender(i) { if (typeof core().render === 'function') core().render(i ? { instant: true } : undefined); }
  function openModal(o) { core().state.modal = o; if (typeof core().renderModal === 'function') core().renderModal(); }
  function closeModal() { if (typeof core().closeModalAnimated === 'function') core().closeModalAnimated(); }
  function isArchive(s) { return !!(s.tahunAjaran && (s.tahunAjaran.is_archive_mode || s.tahunAjaran.is_arsip || s.tahunAjaran.status === 'ARSIP')); }
  function lockSubmit(form, busy) {
    var b = form && form.querySelector('button[type="submit"]');
    if (b) { b.disabled = !!busy; b.classList.toggle('is-loading', !!busy); }
  }

  var TRASH_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>';

  /* ==================== EXCEL HELPERS (ExcelJS Writer + SheetJS Parser) ==================== */
  var LMS_EXCEL = {
    hasLibrary: function () {
      return typeof XLSX !== 'undefined' && typeof XLSX.utils !== 'undefined';
    },

    downloadXlsx: function (filename, sheetName, headers, rows) {
      var fn = filename.replace(/\.(xls|csv)$/i, '') + '.xlsx';

      if (typeof ExcelJS !== 'undefined' && typeof ExcelJS.Workbook === 'function') {
        try {
          var wb = new ExcelJS.Workbook();
          var ws = wb.addWorksheet((sheetName || 'Template').slice(0, 31));

          ws.columns = headers.map(function (h, i) {
            var headerText = String(h);
            var isNumCol = (headerText.toLowerCase() === 'no_absen');
            var maxL = headerText.length;
            rows.forEach(function (r) {
              var l = String(r[i] != null ? r[i] : '').length;
              if (l > maxL) maxL = l;
            });
            return {
              header: headerText,
              key: 'col_' + i,
              width: Math.min(Math.max(maxL + 6, 16), 40),
              style: { numFmt: isNumCol ? '0' : '@' }
            };
          });

          var headerRow = ws.getRow(1);
          headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D5EF0' } };
          headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
          headerRow.height = 24;
          ws.views = [{ state: 'frozen', ySplit: 1 }];

          rows.forEach(function (r) {
            var obj = {};
            headers.forEach(function (h, idx) {
              var isNumCol = (String(h).toLowerCase() === 'no_absen');
              var v = r[idx];
              obj['col_' + idx] = isNumCol ? (Number(v) || '') : (v == null ? '' : String(v));
            });
            var row = ws.addRow(obj);
            headers.forEach(function (h, idx) {
              row.getCell(idx + 1).numFmt = (String(h).toLowerCase() === 'no_absen') ? '0' : '@';
            });
          });

          wb.xlsx.writeBuffer().then(function (buffer) {
            var blob = new Blob([buffer], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = fn;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          }).catch(function (err) {
            toast('Gagal membuat template Excel: ' + ((err && err.message) || err));
          });
          return true;
        } catch (err) {
          console.warn('ExcelJS error:', err);
        }
      }

      toast('ExcelJS belum termuat! Pastikan script CDN ada di index.html lalu tekan Ctrl+F5.');
      if (this.hasLibrary()) {
        try {
          var wb2 = XLSX.utils.book_new();
          var aoa = [headers.map(String)].concat(rows.map(function (r) {
            return headers.map(function (_, idx) { return r[idx] == null ? '' : String(r[idx]); });
          }));
          var ws2 = XLSX.utils.aoa_to_sheet(aoa);
          XLSX.utils.book_append_sheet(wb2, ws2, (sheetName || 'Template').slice(0, 31));
          XLSX.writeFile(wb2, fn);
        } catch (err2) {
          this.downloadCleanCsv(filename.replace(/\.(xlsx|xls)$/i, '.csv'), headers, rows);
        }
      } else {
        this.downloadCleanCsv(filename.replace(/\.(xlsx|xls)$/i, '.csv'), headers, rows);
      }
      return false;
    },

    downloadCleanCsv: function (filename, headers, rows) {
      function escCell(v) {
        return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      }
      var content = 'sep=,\r\n' +
        headers.map(escCell).join(',') + '\r\n' +
        rows.map(function (r) {
          return headers.map(function (_, i) { return escCell(r[i]); }).join(',');
        }).join('\r\n');

      var blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    },

    parseWorkbook: function (file, callback) {
      function normalizeKeyName(k) {
        var clean = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (clean === 'idlogin' || clean === 'idsiswa' || clean === 'id') return 'identifier';
        if (clean === 'namasiswa' || clean === 'nama') return 'nama_lengkap';
        if (clean === 'kelastujuan' || clean === 'kelasbaru' || clean === 'kelas') return 'kelas_tujuan';
        if (clean === 'nohp' || clean === 'nohportu' || clean === 'nohpsiswa' || clean === 'telepon' || clean === 'wa') return 'no_hp';
        if (clean === 'noabsen' || clean === 'absen') return 'no_absen';
        if (clean === 'nisnanak' || clean === 'idanak' || clean === 'anak') return 'nisn_anak';
        return k.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
      }

      function cleanVal(cleanKey, val, role) {
        if (val == null) return '';
        var str = String(val).trim();
        if (str.indexOf("'") === 0) str = str.substring(1).trim();

        if (/^[0-9]+(\.[0-9]+)?e\+[0-9]+$/i.test(str)) {
          try { str = Number(str).toLocaleString('fullwide', { useGrouping: false }); } catch (e) {}
        }
        if (/^\d{1,3}(,\d{3})+$/.test(str) || /^\d{1,3}(\.\d{3})+$/.test(str)) {
          str = str.replace(/[,\.]/g, '');
        }

        if (cleanKey === 'no_hp' || cleanKey === 'no_hp_ortu' || cleanKey === 'no_hp_siswa') {
          if (/^8\d{8,12}$/.test(str)) return '0' + str;
          if (/^628\d{8,12}$/.test(str)) return '0' + str.slice(2);
        }
        if (cleanKey === 'nisn') {
          if (/^\d{5,9}$/.test(str)) {
            while (str.length < 10) str = '0' + str;
            return str;
          }
        }
        if (cleanKey === 'identifier') {
          if (/^8\d{8,12}$/.test(str)) return '0' + str;
          if (/^628\d{8,12}$/.test(str)) return '0' + str.slice(2);
          var rUpper = String(role || '').toUpperCase();
          if ((rUpper === 'SISWA' || !rUpper) && /^\d{6,9}$/.test(str)) {
            while (str.length < 10) str = '0' + str;
            return str;
          }
        }
        if (cleanKey === 'peran') {
          return str.toUpperCase().replace(/\s+/g, '_');
        }
        if (cleanKey === 'nisn_anak') {
          return str.split(/[,;]+/).map(function (t) {
            var s = t.trim().replace(/^'+/, '');
            if (/^\d{6,9}$/.test(s)) { while (s.length < 10) s = '0' + s; }
            return s;
          }).filter(Boolean).join(', ');
        }
        return str;
      }

      if (this.hasLibrary()) {
        var reader = new FileReader();
        reader.onload = function (e) {
          try {
            var data = new Uint8Array(e.target.result);
            var wb = XLSX.read(data, { type: 'array', cellText: true, cellDates: false });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var json = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });

            var filledRows = json.filter(function (row) {
              return Object.keys(row).some(function (k) {
                return String(row[k] || '').trim() !== '';
              });
            });

            var normalized = filledRows.map(function (row) {
              var o = {};
              var detectedRole = '';
              Object.keys(row).forEach(function (k) {
                if (normalizeKeyName(k) === 'peran') detectedRole = String(row[k] || '').trim();
              });
              Object.keys(row).forEach(function (k) {
                var cleanKey = normalizeKeyName(k);
                var rawVal = typeof row[k] === 'string' ? row[k].trim() : String(row[k]);
                o[cleanKey] = cleanVal(cleanKey, rawVal, detectedRole);
              });
              if (o.nama_siswa && !o.nama_lengkap) o.nama_lengkap = o.nama_siswa;
              if (o.nama_lengkap && !o.nama_siswa) o.nama_siswa = o.nama_lengkap;
              return o;
            });

            callback(null, normalized);
          } catch (err) {
            callback(err);
          }
        };
        reader.onerror = function (e) { callback(e); };
        reader.readAsArrayBuffer(file);
      } else {
        var txtReader = new FileReader();
        txtReader.onload = function (e) {
          var rows = parseCsvRows(e.target.result)
            .filter(function (r) {
              return Object.keys(r).some(function (k) { return String(r[k] || '').trim() !== ''; });
            })
            .map(function (row) {
              var o = {};
              var detectedRole = row.peran || '';
              Object.keys(row).forEach(function (k) {
                var cleanKey = normalizeKeyName(k);
                o[cleanKey] = cleanVal(cleanKey, row[k], detectedRole);
              });
              if (o.nama_siswa && !o.nama_lengkap) o.nama_lengkap = o.nama_siswa;
              if (o.nama_lengkap && !o.nama_siswa) o.nama_siswa = o.nama_lengkap;
              return o;
            });
          callback(null, rows);
        };
        txtReader.onerror = function (e) { callback(e); };
        txtReader.readAsText(file);
      }
    }
  };

  function parseCsvRows(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) {
      return l.trim() !== '' && !/^sep\s*=/i.test(l.trim());
    });
    if (lines.length < 2) return [];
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
    var hdr = splitLine(lines[0]).map(function (h) { return h.toLowerCase().replace(/[^a-z0-9_]/g, '_'); });
    return lines.slice(1).map(function (l) {
      var c = splitLine(l), o = {};
      for (var k = 0; k < hdr.length; k++) o[hdr[k]] = c[k] != null ? c[k] : '';
      return o;
    });
  }

  function alertBox(k, m) {
    var cls = k === 'success' ? 'ok' : k;
    return '<div class="alert-box is-' + cls + '" style="margin-bottom:12px;"><div>' + esc(m) + '</div></div>';
  }
  function statusBadge(st) {
    var s = String(st || '').toUpperCase();
    var c = (s === 'AKTIF' || s === 'LENGKAP') ? 'b-emerald' : ((s === 'NONAKTIF' || s === 'KELUAR') ? 'b-rose' : ((s === 'ARSIP' || s === 'BELUM_LENGKAP' || s === 'DRAF' || s === 'SELESAI' || s === 'LULUS') ? 'b-amber' : 'b-muted'));
    return '<span class="badge ' + c + '">' + esc(s || '-') + '</span>';
  }
  function roleLabel(r) {
    var s = String(r || '').toUpperCase();
    return s === 'ORANG_TUA' ? 'ORANG TUA' : s;
  }
  function modalShell(title, body, w) {
    return '<div class="modal-root" data-backdrop="1"><div class="modal-sheet ' + (w || '') + '"><div class="sheet-handle-zone"><div class="sheet-handle"></div></div>' +
      '<div class="m-head"><div><div class="m-title">' + esc(title) + '</div></div><button type="button" class="m-close" data-action="modal-close" aria-label="Tutup">&times;</button></div>' +
      '<div class="m-body">' + body + '</div></div></div>';
  }

  var BIO_FIELDS = [
    ['nis', 'NIS', 'text'], ['nisn', 'NISN', 'text'], ['nama_siswa', 'Nama Lengkap Siswa', 'text'],
    ['tempat_lahir', 'Tempat Lahir', 'text'], ['tanggal_lahir', 'Tanggal Lahir', 'date'],
    ['nama_ayah', 'Nama Ayah', 'text'], ['pekerjaan_ayah', 'Pekerjaan Ayah', 'text'],
    ['nama_ibu', 'Nama Ibu', 'text'], ['pekerjaan_ibu', 'Pekerjaan Ibu', 'text'],
    ['no_hp_ortu', 'No. HP Orang Tua', 'tel'], ['no_hp_siswa', 'No. HP Siswa', 'tel'], ['alamat_kk', 'Alamat sesuai KK', 'textarea']
  ];

  function initMs() {
    return {
      bio: { loading: false, loaded: false, error: '', data: null, allItems: [], search: '', status: '', kelasId: '' },
      bioAnak: { loading: false, loaded: false, error: '', data: null, lastSid: '' },
      akun: { loading: false, loaded: false, error: '', items: [], allItems: [], siswaAll: [], search: '', peran: '', status: '', lastImport: null, excelParsedRows: [] },
      master: { loading: false, loaded: false, error: '', data: null, subTab: 'ta', selectedTaId: '', guruList: [], siswaList: [], excelPromoteRows: [], klsViewTab: 'AKTIF', klsViewSearch: '' },
      prgMaster: { loading: false, loaded: false, error: '', items: [] },
      settings: { loading: false, loaded: false, error: '', data: null }
    };
  }
  var ms = initMs();
  M._resets.push(function () { ms = initMs(); });

  function apiGetCached(action, payload) {
    var raw = window.LMS_API;
    return (raw && typeof raw.getCached === 'function') ? raw.getCached(action, payload || {}) : null;
  }
  function callFresh(action, payload, fallbackFn) {
    var raw = window.LMS_API;
    return (raw && typeof raw.call === 'function')
      ? raw.call(action, payload || {}, { noCache: true })
      : fallbackFn();
  }
  function callApiAction(API, methodName, payload) {
    var real = window.LMS_API || API;
    if (real && typeof real[methodName] === 'function') {
      return (methodName === 'deleteKelas' || methodName === 'deleteMapel' || methodName === 'deletePengajarKelas')
        ? real[methodName](payload.id)
        : real[methodName](payload);
    }
    if (real && typeof real.call === 'function') {
      return real.call(methodName, payload || {});
    }
    return Promise.resolve({ ok: false, code: 'API_NOT_LOADED', message: 'Koneksi api.js belum termuat.' });
  }
  function applyBioFilter() {
    var q = String(ms.bio.search || '').trim().toLowerCase();
    var st = String(ms.bio.status || '').toUpperCase();
    var kid = String(ms.bio.kelasId || '');
    var filtered = (ms.bio.allItems || []).filter(function (i) {
      if (st && String(i.status_lengkap || '').toUpperCase() !== st) return false;
      if (kid && String(i.kelas_id || '') !== kid) return false;
      if (q) {
        var hay = ((i.nama_siswa || '') + ' ' + (i.nis || '') + ' ' + (i.nisn || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var lengkap = filtered.filter(function (i) { return String(i.status_lengkap || '').toUpperCase() === 'LENGKAP'; }).length;
    ms.bio.data = { ok: true, items: filtered, kpi: { total: filtered.length, lengkap: lengkap, belum_lengkap: filtered.length - lengkap } };
  }
  function applyAkunFilter() {
    var q = String(ms.akun.search || '').trim().toLowerCase();
    var pr = String(ms.akun.peran || '').toUpperCase();
    var st = String(ms.akun.status || '').toUpperCase();
    ms.akun.items = (ms.akun.allItems || []).filter(function (u) {
      if (pr && String(u.peran || '').toUpperCase() !== pr) return false;
      if (st && String(u.status_akun || '').toUpperCase() !== st) return false;
      if (q) {
        var hay = ((u.nama_lengkap || '') + ' ' + (u.identifier || '') + ' ' + (u.email || '') + ' ' + (u.id || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  function buildStudentInfoMap() {
    var map = {};
    (ms.akun.allItems || []).forEach(function (u) {
      if (String(u.peran || '').toUpperCase() === 'SISWA') {
        map[u.id] = { id: u.id, nama_lengkap: u.nama_lengkap || u.id, identifier: u.identifier || '-' };
      }
    });
    (ms.bio.allItems || []).forEach(function (b) {
      if (!map[b.siswa_id]) {
        map[b.siswa_id] = { id: b.siswa_id, nama_lengkap: b.nama_siswa || b.siswa_id, identifier: b.nisn || b.nis || '-' };
      }
    });
    (ms.master.siswaList || []).forEach(function (s) {
      map[s.id] = { id: s.id, nama_lengkap: s.nama_lengkap || s.id, identifier: s.identifier || '-' };
    });
    return map;
  }
  function buildEnrollStudentOptions(query, preSiswaId) {
    var q = String(query || '').trim().toLowerCase();
    var ov = ms.master.data || {};
    var kMap = {}, curKelasBySiswa = {};
    (ov.kelas || []).forEach(function (k) { kMap[k.id] = k.nama_kelas; });
    (ov.anggota_kelas || []).forEach(function (a) {
      if (String(a.status || '').toUpperCase() === 'AKTIF') curKelasBySiswa[a.siswa_id] = kMap[a.kelas_id] || a.kelas_id;
    });
    var list = (ms.master.siswaList || []).filter(function (s) {
      if (!q) return true;
      var hay = ((s.nama_lengkap || '') + ' ' + (s.identifier || '') + ' ' + (curKelasBySiswa[s.id] || '')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    return {
      count: list.length,
      html: list.length
        ? list.map(function (s) {
            var kNow = curKelasBySiswa[s.id] ? (' • ' + curKelasBySiswa[s.id]) : ' • Belum ada kelas';
            var sel = (preSiswaId && s.id === preSiswaId) ? ' selected' : '';
            return '<option value="' + esc(s.id) + '"' + sel + '>' + esc(s.nama_lengkap) + ' (' + esc(s.identifier) + esc(kNow) + ')</option>';
          }).join('')
        : '<option value="" disabled>Tidak ada siswa yang cocok</option>'
    };
  }

  function loadBiodataList(state, API, force) {
    if (ms.bio.loading) return;
    if (!force && ms.bio.loaded) return;
    if (!ms.bio.loaded) {
      var hit = apiGetCached('getBiodataList', {});
      if (hit && hit.ok) {
        ms.bio.allItems = hit.items || [];
        applyBioFilter();
        ms.bio.loaded = true;
        rerender(true);
      }
    }
    ms.bio.loading = true; ms.bio.error = '';
    var req = force
      ? callFresh('getBiodataList', {}, function () { return API.getBiodataList({}); })
      : API.getBiodataList({});
    req.then(function (r) {
      ms.bio.loading = false;
      if (r && r.ok) {
        ms.bio.allItems = r.items || [];
        applyBioFilter();
        ms.bio.loaded = true;
      } else if (!ms.bio.loaded) ms.bio.error = (r && r.message) || 'Gagal memuat data siswa.';
      rerender(true);
    });
  }
  function loadBioAnak(state, API, force) {
    var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
    var sid = anak ? (anak.id || anak.siswa_id || '') : '';
    if (!sid || ms.bioAnak.loading) return;
    if (!force && ms.bioAnak.loaded && ms.bioAnak.lastSid === sid) return;
    ms.bioAnak.loading = true; ms.bioAnak.error = ''; ms.bioAnak.lastSid = sid;
    API.getBiodata(sid).then(function (r) {
      ms.bioAnak.loading = false;
      if (r && r.ok) { ms.bioAnak.data = r; ms.bioAnak.loaded = true; } else ms.bioAnak.error = (r && r.message) || 'Gagal memuat biodata anak.';
      rerender(true);
    });
  }
  function loadAccounts(state, API, force) {
    if (ms.akun.loading) return;
    if (!force && ms.akun.loaded) return;
    if (!ms.akun.loaded) {
      var hit = apiGetCached('listAccounts', {});
      if (hit && hit.ok) {
        ms.akun.allItems = hit.items || [];
        ms.akun.siswaAll = ms.akun.allItems.filter(function (u) { return u.peran === 'SISWA' && u.status_akun === 'AKTIF'; });
        applyAkunFilter();
        ms.akun.loaded = true;
        rerender(true);
      }
    }
    ms.akun.loading = true; ms.akun.error = '';
    var req = force
      ? callFresh('listAccounts', {}, function () { return API.listAccounts({}); })
      : API.listAccounts({});
    req.then(function (res) {
      ms.akun.loading = false;
      if (res && res.ok) {
        ms.akun.allItems = res.items || [];
        ms.akun.siswaAll = ms.akun.allItems.filter(function (u) { return u.peran === 'SISWA' && u.status_akun === 'AKTIF'; });
        applyAkunFilter();
        ms.akun.loaded = true;
      } else if (!ms.akun.loaded) ms.akun.error = (res && res.message) || 'Gagal memuat akun.';
      rerender(true);
    });
  }
  function loadMaster(state, API, taId, force) {
    if (ms.master.loading) return;
    var tTa = taId !== undefined ? taId : ms.master.selectedTaId;
    var effectiveForce = !!force || (taId !== undefined && taId !== ms.master.selectedTaId);
    if (!effectiveForce && ms.master.loaded) return;
    if (!ms.master.loaded || effectiveForce) {
      var hit = apiGetCached('getMasterOverview', { tahun_ajaran_id: tTa || '' });
      if (hit && hit.ok) {
        ms.master.data = hit;
        ms.master.selectedTaId = hit.selected_ta_id || '';
        ms.master.guruList = hit.guru_list || [];
        ms.master.siswaList = hit.siswa_list || [];
        ms.master.loaded = true;
        rerender(true);
      }
    }
    ms.master.loading = true; ms.master.error = '';
    var req = force
      ? callFresh('getMasterOverview', { tahun_ajaran_id: tTa || '' }, function () { return API.getMasterOverview(tTa || ''); })
      : API.getMasterOverview(tTa || '');
    req.then(function (ov) {
      ms.master.loading = false;
      if (ov && ov.ok) {
        ms.master.data = ov;
        ms.master.selectedTaId = ov.selected_ta_id || '';
        ms.master.guruList = ov.guru_list || [];
        ms.master.siswaList = ov.siswa_list || [];
        ms.master.loaded = true;
      } else if (!ms.master.loaded) ms.master.error = (ov && ov.message) || 'Gagal memuat master.';
      rerender(true);
    });
  }
  function loadProgramsMaster(state, API, force) {
    if (ms.prgMaster.loading) return;
    if (!force && ms.prgMaster.loaded) return;
    if (!ms.prgMaster.loaded) {
      var hit = apiGetCached('listPrograms', { tahun_ajaran_id: '' });
      if (hit && hit.ok) { ms.prgMaster.items = hit.items || []; ms.prgMaster.loaded = true; rerender(true); }
    }
    ms.prgMaster.loading = true; ms.prgMaster.error = '';
    var req = force
      ? callFresh('listPrograms', { tahun_ajaran_id: '' }, function () { return API.listPrograms(''); })
      : API.listPrograms('');
    req.then(function (r) {
      ms.prgMaster.loading = false;
      if (r && r.ok) { ms.prgMaster.items = r.items || []; ms.prgMaster.loaded = true; } else if (!ms.prgMaster.loaded) ms.prgMaster.error = (r && r.message) || 'Gagal memuat program.';
      rerender(true);
    });
  }
  function loadSettings(state, API, force) {
    if (ms.settings.loading) return;
    if (!force && ms.settings.loaded) return;
    if (!ms.settings.loaded) {
      var hit = apiGetCached('getSettings', {});
      if (hit && hit.ok) { ms.settings.data = hit.settings || {}; ms.settings.loaded = true; rerender(true); }
    }
    ms.settings.loading = true; ms.settings.error = '';
    var req = force
      ? callFresh('getSettings', {}, function () { return API.getSettings(); })
      : API.getSettings();
    req.then(function (r) {
      ms.settings.loading = false;
      if (r && r.ok) { ms.settings.data = r.settings || {}; ms.settings.loaded = true; } else if (!ms.settings.loaded) ms.settings.error = (r && r.message) || 'Gagal memuat pengaturan.';
      rerender(true);
    });
  }

  /* ==================== MODULES / VIEWS ==================== */

  M.data_siswa = {
    onEnter: function (s, A) { loadBiodataList(s, A); },
    render: function (s, A) {
      if (!ms.bio.loaded && !ms.bio.loading && !ms.bio.error) setTimeout(function () { loadBiodataList(s, A); }, 0);
      var d = ms.bio.data, kpi = (d && d.kpi) || { total: 0, lengkap: 0, belum_lengkap: 0 }, items = (d && d.items) || [];
      var kOpts = [], seenK = {};
      (ms.bio.allItems.length ? ms.bio.allItems : items).forEach(function (i) { if (i.kelas_id && !seenK[i.kelas_id]) { seenK[i.kelas_id] = 1; kOpts.push({ id: i.kelas_id, nama: i.nama_kelas }); } });
      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Data Siswa</h1><p class="page-sub">12 field biodata lengkap dengan penguncian NIS/NISN/Nama bagi Orang Tua.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-outline btn-sm" data-action="ba-bio-export">Ekspor Excel/CSV</button><button type="button" class="btn btn-primary btn-sm" data-action="ba-bio-refresh">Muat Ulang</button></div></div>' +
        (ms.bio.error ? alertBox('error', ms.bio.error) : '') +
        '<div class="kpi-grid-3"><div class="card kpi-mini"><div class="kpi-mini-label">Total Siswa</div><div class="kpi-mini-val tabular">' + kpi.total + '</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Lengkap</div><div class="kpi-mini-val tabular" style="color:var(--emerald);">' + kpi.lengkap + '</div></div><div class="card kpi-mini"><div class="kpi-mini-label">Belum Lengkap</div><div class="kpi-mini-val tabular" style="color:var(--amber-text);">' + kpi.belum_lengkap + '</div></div></div>' +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:190px;"><label class="label">Cari Nama / NIS / NISN</label><input type="search" class="input" id="baBioSearch" value="' + esc(ms.bio.search) + '" /></div>' +
          '<div style="min-width:140px;"><label class="label">Status</label><select class="input" id="baBioStatus"><option value="">Semua</option><option value="LENGKAP"' + (ms.bio.status === 'LENGKAP' ? ' selected' : '') + '>Lengkap</option><option value="BELUM_LENGKAP"' + (ms.bio.status === 'BELUM_LENGKAP' ? ' selected' : '') + '>Belum Lengkap</option></select></div>' +
          (kOpts.length > 1 ? '<div style="min-width:140px;"><label class="label">Kelas</label><select class="input" id="baBioKelas"><option value="">Semua</option>' + kOpts.map(function (k) { return '<option value="' + esc(k.id) + '"' + (ms.bio.kelasId === k.id ? ' selected' : '') + '>' + esc(k.nama) + '</option>'; }).join('') + '</select></div>' : '') +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ba-bio-filter">Terapkan</button></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Siswa</th><th>Kelas</th><th>HP Ortu</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (items.length ? items.map(function (it) {
          return '<tr><td class="tabular">' + esc(it.no_absen || '-') + '</td><td><strong>' + esc(it.nama_siswa) + '</strong><div style="font-size:11px;color:var(--text-muted);">NIS: ' + esc(it.nis || '-') + ' &bull; NISN: ' + esc(it.nisn || '-') + '</div></td><td>' + esc(it.nama_kelas || '-') + '</td><td>' + esc(it.no_hp_ortu || '-') + '</td><td>' + statusBadge(it.status_lengkap) + '</td><td style="text-align:right;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-bio-open" data-sid="' + esc(it.siswa_id) + '">Lihat / Edit</button></td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:22px;">' + (ms.bio.loading ? 'Memuat...' : 'Belum ada data siswa.') + '</td></tr>') + '</tbody></table></div></div>';
    }
  };

  M.data_anak = {
    onEnter: function (s, A) { loadBioAnak(s, A); },
    renderMobile: function (s, A) {
      var anak = typeof core().getActiveAnak === 'function' ? core().getActiveAnak() : null;
      var sid = anak ? (anak.id || anak.siswa_id || '') : '';
      if ((!ms.bioAnak.loaded || ms.bioAnak.lastSid !== sid) && !ms.bioAnak.loading && !ms.bioAnak.error) setTimeout(function () { loadBioAnak(s, A); }, 0);
      var d = ms.bioAnak.data;
      if (!d) return '<div class="card">' + (ms.bioAnak.error ? alertBox('error', ms.bioAnak.error) : '<p style="font-size:13px;color:var(--text-muted);">Memuat biodata anak...</p>') + '</div>';
      var bio = d.biodata || {}, locked = d.locked_fields || ['nis', 'nisn', 'nama_siswa'], canEdit = !!d.can_edit;
      return '<div class="card"><h3 style="font-size:16px;font-weight:800;margin-bottom:4px;">Biodata Anak</h3><p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">NIS, NISN, dan Nama hanya dapat diubah oleh Admin atau Wali Kelas.</p>' +
        (d.edit_notice ? alertBox('warn', d.edit_notice) : '') +
        '<form id="baBioAnakForm" data-sid="' + esc(bio.siswa_id || sid) + '">' + BIO_FIELDS.map(function (f) {
          var isL = locked.indexOf(f[0]) !== -1 || !canEdit, val = bio[f[0]] || '';
          return '<div class="field"><label class="label"><span>' + esc(f[1]) + '</span>' + (locked.indexOf(f[0]) !== -1 ? '<span class="badge b-muted">Terkunci</span>' : '') + '</label>' +
            (f[2] === 'textarea' ? '<textarea class="input" name="' + f[0] + '" rows="2"' + (isL ? ' disabled' : '') + '>' + esc(val) + '</textarea>' : '<input class="input" type="' + f[2] + '" name="' + f[0] + '" value="' + esc(val) + '"' + (isL ? ' disabled' : '') + ' />') + '</div>';
        }).join('') + (canEdit ? '<button type="submit" class="btn btn-primary btn-block">Simpan Biodata</button>' : '') + '</form></div>';
    }
  };

  M.akun = {
    onEnter: function (s, A) { loadAccounts(s, A); },
    render: function (s, A) {
      if (!ms.akun.loaded && !ms.akun.loading && !ms.akun.error) setTimeout(function () { loadAccounts(s, A); }, 0);
      var items = ms.akun.items;
      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Manajemen Akun</h1><p class="page-sub">Kelola 4 peran, unduh template &amp; impor massal Excel (.xlsx), sandi sementara, &amp; hapus.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ba-akun-dl-template">Template Excel</button>' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ba-akun-import-open">Impor Excel / CSV</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="ba-akun-new">+ Tambah Akun</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ba-akun-refresh">Muat Ulang</button>' +
        '</div></div>' +
        (ms.akun.error ? alertBox('error', ms.akun.error) : '') +
        '<div class="card" style="margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:end;">' +
          '<div style="flex:1;min-width:180px;"><label class="label">Cari Nama / ID</label><input type="search" class="input" id="baAkunSearch" value="' + esc(ms.akun.search) + '" /></div>' +
          '<div style="min-width:130px;"><label class="label">Peran</label><select class="input" id="baAkunPeran"><option value="">Semua</option><option value="ADMIN"' + (ms.akun.peran === 'ADMIN' ? ' selected' : '') + '>ADMIN</option><option value="GURU"' + (ms.akun.peran === 'GURU' ? ' selected' : '') + '>GURU</option><option value="SISWA"' + (ms.akun.peran === 'SISWA' ? ' selected' : '') + '>SISWA</option><option value="ORANG_TUA"' + (ms.akun.peran === 'ORANG_TUA' ? ' selected' : '') + '>ORANG TUA</option></select></div>' +
          '<div style="min-width:130px;"><label class="label">Status</label><select class="input" id="baAkunStatus"><option value="">Semua</option><option value="AKTIF"' + (ms.akun.status === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (ms.akun.status === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="ba-akun-filter">Terapkan</button></div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Nama &amp; ID</th><th>Peran</th><th>Kontak</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (items.length ? items.map(function (u) {
          var locked = u.terkunci_hingga && new Date(u.terkunci_hingga).getTime() > Date.now();
          var anakInf = (u.peran === 'ORANG_TUA' && Array.isArray(u.anak_ids)) ? (' &bull; ' + u.anak_ids.length + ' anak') : '';
          return '<tr><td><strong>' + esc(u.nama_lengkap) + '</strong><div style="font-size:11px;color:var(--text-muted);"><code>' + esc(u.identifier) + '</code> &bull; ' + esc(u.id) + anakInf + '</div></td><td>' + statusBadge(roleLabel(u.peran)) + '</td><td>' + esc(u.no_hp || '-') + '<div style="font-size:11px;color:var(--text-muted);">' + esc(u.email || '') + '</div></td><td>' + statusBadge(u.status_akun) + (locked ? ' <span class="badge b-amber">Terkunci</span>' : '') + '</td><td style="text-align:right;white-space:nowrap;"><div style="display:inline-flex;gap:4px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-action="ba-akun-edit" data-id="' + esc(u.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="ba-akun-reset" data-id="' + esc(u.id) + '" data-nama="' + esc(u.nama_lengkap) + '">Reset</button>' +
            (locked ? '<button type="button" class="btn btn-amber btn-xs" data-action="ba-akun-unlock" data-id="' + esc(u.id) + '">Buka Kunci</button>' : '') +
            (u.status_akun === 'AKTIF' ? '<button type="button" class="btn btn-outline btn-xs" data-action="ba-akun-deact" data-id="' + esc(u.id) + '">Nonaktif</button>' : '<button type="button" class="btn btn-emerald btn-xs" data-action="ba-akun-react" data-id="' + esc(u.id) + '">Aktifkan</button>') +
            '<button type="button" class="btn btn-rose btn-xs" data-action="ba-akun-del" data-id="' + esc(u.id) + '">Hapus</button></div></td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--text-muted);">' + (ms.akun.loading ? 'Memuat...' : 'Tidak ada akun.') + '</td></tr>') + '</tbody></table></div></div>';
    }
  };

  M.kelas_ta = {
    onEnter: function (s, A) { loadMaster(s, A); },
    render: function (s, A) {
      if (!ms.master.loaded && !ms.master.loading && !ms.master.error) setTimeout(function () { loadMaster(s, A); }, 0);
      var ov = ms.master.data || {}, taList = ov.tahun_ajaran || [], kelasList = ov.kelas || [], mapelList = ov.mapel || [], pkList = ov.pengajar_kelas || [], akList = ov.anggota_kelas || [];
      var gMap = {}, mMap = {}, kMap = {};
      ms.master.guruList.forEach(function (g) { gMap[g.id] = g.nama_lengkap; });
      mapelList.forEach(function (m) { mMap[m.id] = m.nama_mapel; });
      kelasList.forEach(function (k) { kMap[k.id] = k.nama_kelas; });
      var tab = ms.master.subTab, body = '';

      if (tab === 'ta') {
        body = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h3 style="font-size:15px;font-weight:800;">Daftar Tahun Ajaran</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-ta-new">+ Buat TA DRAF</button></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kode / Nama</th><th>Semester</th><th>Rentang</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (taList.length ? taList.map(function (t) {
            return '<tr><td><strong>' + esc(t.nama) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(t.kode) + '</div></td><td>' + esc(t.semester) + '</td><td class="tabular">' + esc(t.tanggal_mulai) + ' s/d ' + esc(t.tanggal_selesai) + '</td><td>' + statusBadge(t.status) + '</td><td style="text-align:right;white-space:nowrap;">' +
              (t.status !== 'ARSIP' ? '<button type="button" class="btn btn-outline btn-xs" data-action="ba-ta-edit" data-id="' + esc(t.id) + '">Edit</button> ' : '') +
              (t.status === 'DRAF' ? '<button type="button" class="btn btn-emerald btn-xs" data-action="ba-ta-activate" data-id="' + esc(t.id) + '">Aktifkan</button>' : '') + '</td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;padding:18px;color:var(--text-muted);">Kosong.</td></tr>') + '</tbody></table></div></div>';
      } else if (tab === 'kelas') {
        body = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;"><h3 style="font-size:15px;font-weight:800;">Kelas, Wali &amp; Rombel</h3>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-action="ba-promote-dl-template">Template Excel Naik Kelas</button>' +
            '<button type="button" class="btn btn-emerald btn-xs" data-action="ba-promote-excel-open">Impor Naik Kelas / Rombel</button>' +
            '<button type="button" class="btn btn-rose btn-xs" data-action="ba-graduate-open">Luluskan Kelas 9</button>' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="ba-enroll-new">Rombel Manual</button>' +
            '<button type="button" class="btn btn-primary btn-xs" data-action="ba-kelas-new">+ Tambah Kelas</button>' +
          '</div></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kelas</th><th>Tingkat</th><th>Wali Kelas</th><th>Siswa</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (kelasList.length ? kelasList.map(function (k) {
            var cnt = akList.filter(function (a) { return a.kelas_id === k.id && String(a.status || '').toUpperCase() === 'AKTIF'; }).length;
            var kSt = String(k.status || 'AKTIF').toUpperCase();
            var isNonaktif = kSt === 'NONAKTIF';
            return '<tr' + (isNonaktif ? ' style="opacity:0.7;"' : '') + '><td><strong>' + esc(k.nama_kelas) + '</strong><div style="font-size:11px;color:var(--text-muted);">ID: ' + esc(k.id) + '</div></td><td>' + esc(k.tingkat_id) + '</td><td>' + esc(gMap[k.wali_kelas_id] || '-') + '</td><td class="tabular"><strong>' + cnt + '</strong> siswa</td><td>' + statusBadge(kSt) + '</td><td style="text-align:right;white-space:nowrap;"><div style="display:inline-flex;gap:4px;">' +
              '<button type="button" class="btn btn-soft btn-xs" data-action="ba-kelas-students" data-id="' + esc(k.id) + '">Lihat</button>' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="ba-kelas-edit" data-id="' + esc(k.id) + '">Edit</button>' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="ba-wali-assign" data-id="' + esc(k.id) + '" data-nama="' + esc(k.nama_kelas) + '" data-wali="' + esc(k.wali_kelas_id || '') + '">Wali</button>' +
              (isNonaktif ? '' : '<button type="button" class="btn btn-rose btn-xs" data-action="ba-kelas-del" data-id="' + esc(k.id) + '" data-nama="' + esc(k.nama_kelas) + '">Hapus</button>') +
            '</div></td></tr>';
          }).join('') : '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">Belum ada kelas pada periode ini.</td></tr>') + '</tbody></table></div></div>';
      } else {
        body = '<div class="grid-2">' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Mata Pelajaran</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-mapel-new">+ Mapel</button></div>' +
          '<div class="table-wrap"><table class="data-table" style="min-width:0;"><tbody>' +
          (mapelList.length ? mapelList.map(function (mp) {
            var isOff = String(mp.status || '').toUpperCase() === 'NONAKTIF';
            return '<tr' + (isOff ? ' style="opacity:0.7;"' : '') + '><td style="width:64px;"><code>' + esc(mp.kode) + '</code></td><td><strong>' + esc(mp.nama_mapel) + '</strong></td><td style="width:72px;">' + statusBadge(mp.status) + '</td><td style="text-align:right;white-space:nowrap;"><div style="display:inline-flex;gap:4px;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-mapel-edit" data-id="' + esc(mp.id) + '">Edit</button>' + (isOff ? '' : '<button type="button" class="btn btn-rose btn-xs" data-action="ba-mapel-del" data-id="' + esc(mp.id) + '" data-nama="' + esc(mp.nama_mapel) + '">Hapus</button>') + '</div></td></tr>';
          }).join('') : '<tr><td style="text-align:center;padding:18px;color:var(--text-muted);">Kosong.</td></tr>') + '</tbody></table></div></div>' +
          '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="font-size:15px;font-weight:800;">Pengajar Kelas</h3><button type="button" class="btn btn-primary btn-xs" data-action="ba-pk-new">+ Atur</button></div>' +
          '<div class="table-wrap"><table class="data-table" style="min-width:0;"><tbody>' +
          (pkList.length ? pkList.map(function (pk) {
            var lbl = (kMap[pk.kelas_id] || pk.kelas_id) + ' — ' + (mMap[pk.mapel_id] || pk.mapel_id);
            return '<tr><td><strong>' + esc(kMap[pk.kelas_id] || pk.kelas_id) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(mMap[pk.mapel_id] || pk.mapel_id) + '</div></td><td>' + esc(gMap[pk.guru_id] || pk.guru_id) + '</td><td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-rose btn-xs" data-action="ba-pk-del" data-id="' + esc(pk.id) + '" data-nama="' + esc(lbl) + '">Hapus</button></td></tr>';
          }).join('') : '<tr><td style="text-align:center;padding:18px;color:var(--text-muted);">Kosong.</td></tr>') + '</tbody></table></div></div></div>';
      }

      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Kelas &amp; Tahun Ajaran</h1><p class="page-sub">Pengaturan semester, wali kelas, rombel, naik kelas massal Excel &amp; Mode Arsip.</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          (taList.length ? '<select class="input" id="baMasterTaSel" style="width:auto;" data-action="ba-ta-switch-view">' + taList.map(function (t) { return '<option value="' + esc(t.id) + '"' + (ms.master.selectedTaId === t.id ? ' selected' : '') + '>' + esc(t.nama + ' (' + t.status + ')') + '</option>'; }).join('') + '</select>' : '') +
          '<button type="button" class="btn btn-outline btn-sm" data-action="ba-master-refresh">Muat Ulang</button></div></div>' +
        (ms.master.error ? alertBox('error', ms.master.error) : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-sm ' + (tab === 'ta' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="ta">Tahun Ajaran</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'kelas' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="kelas">Kelas, Wali &amp; Rombel</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'mapel' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-master-tab" data-tab="mapel">Mapel &amp; Pengajar</button></div>' + body + '</div>';
    }
  };

  M.kelola_program = {
    onEnter: function (s, A) { loadProgramsMaster(s, A); },
    render: function (s, A) {
      if (!ms.prgMaster.loaded && !ms.prgMaster.loading && !ms.prgMaster.error) setTimeout(function () { loadProgramsMaster(s, A); }, 0);
      var items = ms.prgMaster.items;
      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Kelola Program Sekolah</h1><p class="page-sub">Eksklusif Admin: buat, ubah, selesaikan, &amp; nonaktifkan program Laci 2.</p></div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="ba-prg-new"' + (isArchive(s) ? ' disabled' : '') + '>+ Tambah Program</button></div>' +
        (ms.prgMaster.error ? alertBox('error', ms.prgMaster.error) : '') +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>Kode</th><th>Nama Program</th><th>Target / Siswa</th><th>Penerima</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        (items.length ? items.map(function (p) {
          return '<tr><td><code>' + esc(p.kode) + '</code></td><td><strong>' + esc(p.nama_program) + '</strong></td><td class="tabular">' + esc(rp(p.target_nominal)) + '</td><td>' + esc(p.nama_penerima_fisik || '-') + '</td><td>' + statusBadge(p.status) + '</td><td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-outline btn-xs" data-action="ba-prg-edit" data-id="' + esc(p.id) + '">Edit</button> <button type="button" class="btn btn-rose btn-xs" data-action="ba-prg-del" data-id="' + esc(p.id) + '">Hapus/Nonaktif</button></td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:22px;color:var(--text-muted);">' + (ms.prgMaster.loading ? 'Memuat...' : 'Belum ada program.') + '</td></tr>') + '</tbody></table></div></div>';
    }
  };

  M.pengaturan = {
    onEnter: function (s, A) { loadSettings(s, A); },
    render: function (s, A) {
      if (!ms.settings.loaded && !ms.settings.loading && !ms.settings.error) setTimeout(function () { loadSettings(s, A); }, 0);
      var st = ms.settings.data || {}, cfg = window.LMS_CONFIG || {};
      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Pengaturan &amp; Arsip</h1><p class="page-sub">Identitas sekolah, sakelar privasi keuangan siswa, batas edit biodata ortu, &amp; mode backend.</p></div></div>' +
        (ms.settings.error ? alertBox('error', ms.settings.error) : '') +
        '<div class="grid-2"><form id="baSettingsForm" class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:12px;">Pengaturan Sekolah</h3>' +
        '<div class="field"><label class="label">Nama Sekolah</label><input class="input" name="nama_sekolah" required value="' + esc(st.nama_sekolah || (s.sekolah && s.sekolah.nama) || '') + '" /></div>' +
        '<div class="field"><label class="label">Subjudul Halaman Login</label><input class="input" name="subjudul_sekolah" value="' + esc(st.subjudul_sekolah || (s.sekolah && s.sekolah.subjudul) || 'Sistem Pembelajaran & Keuangan Terpadu') + '" /></div>' +
        '<div class="field"><label class="label">Logo Sekolah (URL / Unggah Gambar)</label>' +
          '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">' +
            '<input class="input" id="baLogoInp" name="logo_sekolah" value="' + esc(st.logo_sekolah || (s.sekolah && s.sekolah.logo) || '') + '" placeholder="Tempel URL gambar/Drive atau unggah file..." />' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="ba-logo-clear">Reset</button>' +
          '</div>' +
          '<input type="file" id="baLogoFile" accept="image/png,image/jpeg,image/webp" style="font-size:12px;" />' +
          '<div style="font-size:11px;color:var(--text-muted);margin-top:3px;">Unggahan otomatis dikompres menjadi ikon ringan. Kosongkan untuk memakai ikon topi wisuda standar.</div>' +
        '</div>' +
        '<div class="field"><label class="label">Tampilkan Keuangan ke Siswa</label><select class="input" name="tampilkan_keuangan_siswa"><option value="YA"' + (String(st.tampilkan_keuangan_siswa).toUpperCase() !== 'TIDAK' ? ' selected' : '') + '>YA</option><option value="TIDAK"' + (String(st.tampilkan_keuangan_siswa).toUpperCase() === 'TIDAK' ? ' selected' : '') + '>TIDAK</option></select></div>' +
        '<div class="field"><label class="label">Izinkan Orang Tua Edit Biodata</label><select class="input" name="izinkan_ortu_edit_biodata"><option value="YA"' + (String(st.izinkan_ortu_edit_biodata).toUpperCase() === 'YA' ? ' selected' : '') + '>YA</option><option value="TIDAK"' + (String(st.izinkan_ortu_edit_biodata).toUpperCase() !== 'YA' ? ' selected' : '') + '>TIDAK</option></select></div>' +
        '<div class="field"><label class="label">Batas Tanggal Edit Biodata Ortu</label><input class="input" type="date" name="batas_edit_biodata_ortu" value="' + esc(st.batas_edit_biodata_ortu || '') + '" /></div>' +
        '<div class="field"><label class="label">Batas Susulan Izin (hari)</label><input class="input" type="number" min="0" max="30" name="batas_susulan_izin_hari" value="' + esc(st.batas_susulan_izin_hari != null ? st.batas_susulan_izin_hari : '3') + '" /></div>' +
        '<div class="field"><label class="label">Kuota AI Harian per Guru</label><input class="input" type="number" min="0" max="100" name="kuota_ai_harian_per_guru" value="' + esc(st.kuota_ai_harian_per_guru != null ? st.kuota_ai_harian_per_guru : '10') + '" /></div>' +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Pengaturan</button></form>' +
        '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:8px;">Arsitektur &amp; Pemeliharaan</h3>' +
        '<div style="font-size:13px;display:flex;flex-direction:column;gap:8px;"><div><strong>Mode Backend:</strong> <code>' + esc(cfg.BACKEND_MODE || 'gas') + '</code></div><div><strong>Versi:</strong> <code>' + esc(cfg.VERSION || 'v8.1') + '</code></div><div><strong>Trigger Harian GAS:</strong> Pasang <code>cleanupExpiredSessions()</code> pada pukul 02.00 WIB agar tabel <code>sesi_login</code> tetap ramping.</div></div></div></div></div>';
    }
  };

  /* ==================== MODALS ==================== */

  M._modals.ba_confirm_delete = function (m) {
    return modalShell(m.title || 'Konfirmasi Hapus',
      '<div style="text-align:center;padding:4px 0 2px;">' +
        '<div style="width:56px;height:56px;margin:0 auto 14px;border-radius:18px;background:var(--rose-soft);border:1px solid var(--rose-border);color:var(--rose-text);display:grid;place-items:center;">' + TRASH_ICON + '</div>' +
        '<div style="font-size:14.5px;font-weight:800;color:var(--text);margin-bottom:8px;">' + esc(m.headline || 'Yakin ingin menghapus item ini?') + '</div>' +
        (m.targetName ? '<div style="display:inline-flex;align-items:center;padding:6px 14px;border-radius:999px;background:var(--surface-soft);border:1px solid var(--border-strong);font-size:13px;font-weight:700;color:var(--text);margin-bottom:14px;">' + esc(m.targetName) + '</div>' : '') +
        (m.note ? '<div style="text-align:left;padding:11px 13px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);font-size:12.5px;line-height:1.5;color:var(--text-sec);margin-bottom:18px;">' + esc(m.note) + '</div>' : '') +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="ba-confirm-cancel">Batal</button>' +
          '<button type="button" class="btn btn-rose" id="baConfirmExecBtn" data-action="ba-confirm-exec">' + esc(m.confirmLabel || 'Ya, Hapus') + '</button>' +
        '</div>' +
      '</div>', 'compact');
  };

  M._modals.ba_kelas_students = function (m) {
    var ov = ms.master.data || {};
    var kId = m.kelasId || '';
    var kObj = (ov.kelas || []).filter(function (x) { return x.id === kId; })[0] || { id: kId, nama_kelas: kId, tingkat_id: '-', wali_kelas_id: '', status: 'AKTIF' };
    var gMap = {};
    ms.master.guruList.forEach(function (g) { gMap[g.id] = g.nama_lengkap; });
    var sMap = buildStudentInfoMap();

    var allEnr = (ov.anggota_kelas || []).filter(function (a) { return a.kelas_id === kId; });
    var aktifRows = allEnr.filter(function (a) { return String(a.status || '').toUpperCase() === 'AKTIF'; })
      .sort(function (a, b) { return (Number(a.no_absen) || 999) - (Number(b.no_absen) || 999); });
    var riwayatRows = allEnr.filter(function (a) { return String(a.status || '').toUpperCase() !== 'AKTIF'; })
      .sort(function (a, b) { return (Number(a.no_absen) || 999) - (Number(b.no_absen) || 999); });

    var viewTab = ms.master.klsViewTab === 'RIWAYAT' ? 'RIWAYAT' : 'AKTIF';
    var rows = viewTab === 'RIWAYAT' ? riwayatRows : aktifRows;
    var q = String(ms.master.klsViewSearch || '').trim().toLowerCase();

    var tableRowsHtml = rows.length ? rows.map(function (a) {
      var info = sMap[a.siswa_id] || { id: a.siswa_id, nama_lengkap: a.siswa_id, identifier: '-' };
      var hay = ((info.nama_lengkap || '') + ' ' + (info.identifier || '') + ' ' + (a.siswa_id || '')).toLowerCase();
      var hiddenAttr = (q && hay.indexOf(q) === -1) ? ' style="display:none;"' : '';
      return '<tr class="ba-kls-siswa-row" data-search="' + esc(hay) + '"' + hiddenAttr + '>' +
        '<td class="tabular" style="width:52px;">' + esc(a.no_absen || '-') + '</td>' +
        '<td><strong>' + esc(info.nama_lengkap) + '</strong><div style="font-size:11px;color:var(--text-muted);"><code>' + esc(info.identifier) + '</code></div></td>' +
        '<td style="width:90px;">' + statusBadge(a.status || 'AKTIF') + '</td>' +
        (viewTab === 'AKTIF'
          ? '<td style="text-align:right;white-space:nowrap;"><div style="display:inline-flex;gap:4px;">' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="ba-enroll-move" data-sid="' + esc(a.siswa_id) + '">Pindah</button>' +
              '<button type="button" class="btn btn-rose btn-xs" data-action="ba-enroll-remove" data-kid="' + esc(kId) + '" data-knama="' + esc(kObj.nama_kelas) + '" data-sid="' + esc(a.siswa_id) + '" data-snama="' + esc(info.nama_lengkap) + '">Keluarkan</button>' +
            '</div></td>'
          : '<td style="text-align:right;font-size:11.5px;color:var(--text-muted);">Riwayat</td>') +
      '</tr>';
    }).join('') : '<tr><td colspan="4" style="text-align:center;padding:24px;color:var(--text-muted);">' +
      (viewTab === 'AKTIF' ? 'Belum ada siswa aktif di kelas ini.' : 'Belum ada riwayat siswa keluar / lulus di kelas ini.') +
    '</td></tr>';

    return modalShell('Daftar Siswa — Kelas ' + (kObj.nama_kelas || kId),
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:14px;background:var(--surface-elev);border:1px solid var(--border);margin-bottom:4px;">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          statusBadge(kObj.status || 'AKTIF') +
          '<span class="badge b-primary">' + esc(kObj.tingkat_id || '-') + '</span>' +
          '<span style="font-size:12.5px;color:var(--text-sec);">Wali: <strong>' + esc(gMap[kObj.wali_kelas_id] || '-') + '</strong></span>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="ba-enroll-new">+ Tambah / Atur Siswa</button>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<div style="display:inline-flex;gap:6px;">' +
          '<button type="button" class="btn btn-xs ' + (viewTab === 'AKTIF' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-kls-view-tab" data-tab="AKTIF">Aktif (' + aktifRows.length + ')</button>' +
          '<button type="button" class="btn btn-xs ' + (viewTab === 'RIWAYAT' ? 'btn-primary' : 'btn-outline') + '" data-action="ba-kls-view-tab" data-tab="RIWAYAT">Riwayat (' + riwayatRows.length + ')</button>' +
        '</div>' +
        '<input type="search" class="input" id="baKlsSiswaSearch" value="' + esc(ms.master.klsViewSearch) + '" placeholder="Cari nama / NISN..." style="max-width:240px;padding:7px 11px;font-size:12.5px;" />' +
      '</div>' +
      '<div class="table-wrap" style="max-height:360px;overflow-y:auto;"><table class="data-table" style="min-width:0;"><thead><tr><th>No</th><th>Siswa &amp; NISN</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
        tableRowsHtml +
      '</tbody></table></div>', 'wide');
  };

  M._modals.ba_akun_import_excel = function () {
    return modalShell('Impor Akun Massal (Excel .xlsx)',
      alertBox('info', 'Unduh template jika belum punya. File Excel akan dibaca langsung di browser lalu akun diproses ke database.') +
      '<div style="display:flex;justify-content:flex-end;margin-bottom:10px;">' +
        '<button type="button" class="btn btn-outline btn-xs" data-action="ba-akun-dl-template">Unduh Template Excel Akun</button>' +
      '</div>' +
      '<form id="baAkunExcelForm">' +
        '<div class="field"><label class="label">Pilih File Excel (.xlsx / .xls)</label>' +
          '<input type="file" id="baAkunFileInput" accept=".xlsx, .xls, .csv" required class="input" />' +
        '</div>' +
        '<div id="baAkunFilePreview" style="margin-bottom:12px;display:none;"></div>' +
        '<button type="submit" class="btn btn-primary btn-block" id="baAkunSubmitBtn" disabled>Proses Impor Akun</button>' +
      '</form>', 'wide');
  };

  M._modals.ba_promote_excel = function () {
    var ov = ms.master.data || {};
    var taList = (ov.tahun_ajaran || []).filter(function (t) { return t.status !== 'ARSIP'; });
    var kList = ov.kelas || [];
    var curKInfo = kList.map(function (k) { return k.nama_kelas; }).join(', ') || 'Belum ada kelas';

    return modalShell('Impor Naik Kelas & Rombel (Excel)',
      alertBox('info', 'Mendukung pemetaan otomatis: jika nama kelas tujuan pada file Excel belum ada di TA target, sistem akan otomatis membuatnya. Isi LULUS atau KELUAR di kolom kelas_tujuan untuk mengeluarkan siswa.') +
      '<form id="baPromoteExcelForm">' +
        '<div class="grid-2">' +
          '<div class="field"><label class="label">Tahun Ajaran Target</label>' +
            '<select class="input" name="target_ta_id" required>' +
              taList.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === ms.master.selectedTaId ? ' selected' : '') + '>' + esc(t.nama + ' (' + t.status + ')') + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div class="field"><label class="label">Auto-Buat Kelas Baru</label>' +
            '<select class="input" name="auto_create_kelas"><option value="true" selected>YA (Buat otomatis jika belum ada)</option><option value="false">TIDAK (Tolak jika belum ada)</option></select>' +
          '</div>' +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">Kelas yang sudah terdaftar saat ini: <code>' + esc(curKInfo) + '</code></div>' +
        '<div class="field"><label class="label">Pilih File Excel (.xlsx / .xls)</label>' +
          '<input type="file" id="baPromoteFileInput" accept=".xlsx, .xls, .csv" required class="input" />' +
        '</div>' +
        '<div id="baPromoteFilePreview" style="margin-bottom:12px;display:none;"></div>' +
        '<button type="submit" class="btn btn-emerald btn-block" id="baPromoteSubmitBtn" disabled>Proses Naik Kelas &amp; Rombel</button>' +
      '</form>', 'wide');
  };

  M._modals.ba_import_result = function (m) {
    var creds = m.credentials || [], errs = m.errors || [];
    return modalShell('Hasil Impor Akun (' + creds.length + ' Berhasil, ' + errs.length + ' Gagal)',
      alertBox('warn', 'Segera unduh file Kredensial di bawah ini sebelum menutup modal! Sandi sementara hanya ditampilkan satu kali.') +
      (creds.length ? '<button type="button" class="btn btn-emerald btn-block" style="margin-bottom:12px;" data-action="ba-import-dl">Unduh Kredensial (Excel .xlsx)</button><div class="table-wrap" style="max-height:260px;overflow-y:auto;margin-bottom:12px;"><table class="data-table"><thead><tr><th>Peran</th><th>Nama</th><th>ID Login</th><th>Sandi Sementara</th></tr></thead><tbody>' + creds.map(function (c) { return '<tr><td>' + esc(roleLabel(c.peran)) + '</td><td>' + esc(c.nama_lengkap) + '</td><td><code>' + esc(c.identifier) + '</code></td><td><code>' + esc(c.temp_password) + '</code></td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      (errs.length ? '<div class="alert-box is-error"><div><strong>Baris Gagal (' + errs.length + '):</strong><ul style="margin:6px 0 0 16px;padding:0;line-height:1.5;">' + errs.map(function (e) { return '<li>Baris ' + esc(e.row) + ' (' + esc(e.identifier || '-') + '): ' + esc(e.reason) + '</li>'; }).join('') + '</ul></div></div>' : ''), 'wide');
  };

  M._modals.ba_promote_result = function (m) {
    var errs = m.errors || [];
    var gradHtml = m.graduated ? '<div style="margin-top:4px;"><strong>' + esc(m.graduated) + ' siswa</strong> diluluskan &amp; akun dinonaktifkan.</div>' : '';
    var errHtml = errs.length
      ? '<div class="alert-box is-warn" style="margin-top:12px;"><div><strong>Catatan Baris Dilewati (' + errs.length + '):</strong><ul style="margin:6px 0 0 16px;padding:0;line-height:1.5;">' +
          errs.map(function (e) {
            return '<li>Baris ' + esc(e.row) + ' [' + esc(e.identifier || '-') + ']: ' + esc(e.reason) + '</li>';
          }).join('') +
        '</ul></div></div>'
      : '';
    return modalShell('Hasil Kenaikan Kelas & Rombel',
      '<div class="alert-box is-ok"><div>' +
        '<div><strong>' + esc(m.processed || 0) + ' siswa</strong> berhasil dipromosikan / dimasukkan ke rombel kelas target.</div>' +
        '<div style="margin-top:4px;"><strong>' + esc(m.kelas_baru || 0) + ' kelas baru</strong> otomatis dibuat oleh sistem.</div>' +
        gradHtml +
      '</div></div>' + errHtml +
      '<button type="button" class="btn btn-primary btn-block" style="margin-top:14px;" data-action="modal-close">Tutup</button>', 'compact');
  };

  M._modals.ba_graduate_form = function () {
    var ov = ms.master.data || {};
    var kList = ov.kelas || [];
    var akList = ov.anggota_kelas || [];
    var kChk = kList.length ? kList.map(function (k) {
      var cnt = akList.filter(function (a) { return a.kelas_id === k.id && String(a.status || '').toUpperCase() === 'AKTIF'; }).length;
      var isKls9 = /9/.test(String(k.tingkat_id || '')) || /^(9|IX)\b/i.test(String(k.nama_kelas || '').trim());
      return '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:13px;">' +
        '<input type="checkbox" name="kelas_ids" value="' + esc(k.id) + '" data-is9="' + (isKls9 ? '1' : '0') + '"' + (isKls9 ? ' checked' : '') + ' />' +
        '<span><strong>' + esc(k.nama_kelas) + '</strong> (' + esc(k.tingkat_id) + ') &bull; ' + cnt + ' siswa aktif</span></label>';
    }).join('') : '<div style="font-size:12px;color:var(--text-muted);">Belum ada kelas pada TA ini.</div>';

    return modalShell('Luluskan Siswa Massal (Non-Destruktif)',
      alertBox('warn', 'Riwayat nilai, tabungan, dan kuitansi tetap aman 100%. Siswa keluar dari rombel aktif (status LULUS) dan akun loginnya dinonaktifkan.') +
      '<div id="baGradErrBox"></div>' +
      '<form id="baGraduateForm">' +
        '<div class="field"><label class="label" style="display:flex;justify-content:space-between;align-items:center;"><span>Pilih Kelas yang Diluluskan</span><button type="button" class="btn btn-soft btn-xs" data-action="ba-grad-select9">Centang Semua Kelas 9</button></label>' +
          '<div style="max-height:170px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;">' + kChk + '</div>' +
        '</div>' +
        '<div class="field" style="display:flex;flex-direction:column;gap:6px;">' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;"><input type="checkbox" name="nonaktifkan_siswa" value="1" checked /><span>Nonaktifkan akun login siswa &amp; cabut sesi aktif</span></label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;"><input type="checkbox" name="nonaktifkan_ortu" value="1" /><span>Nonaktifkan juga akun Orang Tua yang tidak punya anak aktif lain</span></label>' +
        '</div>' +
        '<div class="field"><label class="label"><span>Ketik persis <code>LULUS</code> untuk konfirmasi</span></label><input class="input" name="confirm_text" required placeholder="LULUS" autocomplete="off" /></div>' +
        '<button type="submit" class="btn btn-rose btn-block">Proses Kelulusan Massal</button>' +
      '</form>', 'compact');
  };

  M._modals.ba_bio_edit = function (m) {
    var d = m.data || {}, bio = d.biodata || {}, canEdit = !!d.can_edit;
    return modalShell('Biodata Siswa: ' + (bio.nama_siswa || ''), (d.edit_notice ? alertBox('warn', d.edit_notice) : '') +
      '<form id="baBioStaffForm" data-sid="' + esc(bio.siswa_id || '') + '"><div class="grid-2">' + BIO_FIELDS.map(function (f) {
        var v = bio[f[0]] || '';
        return '<div class="field"><label class="label">' + esc(f[1]) + '</label>' + (f[2] === 'textarea' ? '<textarea class="input" name="' + f[0] + '" rows="2"' + (!canEdit ? ' disabled' : '') + '>' + esc(v) + '</textarea>' : '<input class="input" type="' + f[2] + '" name="' + f[0] + '" value="' + esc(v) + '"' + (!canEdit ? ' disabled' : '') + ' />') + '</div>';
      }).join('') + '</div>' + (canEdit ? '<button type="submit" class="btn btn-primary btn-block">Simpan Biodata</button>' : '') + '</form>', 'wide');
  };

  M._modals.ba_akun_form = function (m) {
    var u = m.user || null, role = u ? String(u.peran).toUpperCase() : 'SISWA', linked = (u && Array.isArray(u.anak_ids)) ? u.anak_ids : [];
    var siswaChk = ms.akun.siswaAll.length ? ms.akun.siswaAll.map(function (s) {
      var hay = String((s.nama_lengkap || '') + ' ' + (s.identifier || '')).toLowerCase();
      return '<label class="ba-anak-item" data-search="' + esc(hay) + '" style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12.5px;">' +
        '<input type="checkbox" name="anak_ids" value="' + esc(s.id) + '"' + (linked.indexOf(s.id) !== -1 ? ' checked' : '') + ' />' +
        '<span>' + esc(s.nama_lengkap) + ' <span style="color:var(--text-muted);">(' + esc(s.identifier) + ')</span></span></label>';
    }).join('') : '<div style="font-size:12px;color:var(--text-muted);">Belum ada siswa aktif.</div>';
    return modalShell(u ? 'Edit Akun' : 'Tambah Akun Baru',
      '<form id="baAkunForm" data-id="' + esc(u ? u.id : '') + '" data-role="' + esc(role) + '">' +
        (u ? '<div class="field"><label class="label">Peran</label><input class="input" readonly value="' + esc(roleLabel(role)) + '" /></div>'
           : '<div class="field"><label class="label">Peran</label><select class="input" name="peran" id="baAkunRoleSel" data-action="ba-role-toggle"><option value="SISWA">SISWA</option><option value="GURU">GURU</option><option value="ORANG_TUA">ORANG TUA</option><option value="ADMIN">ADMIN</option></select></div>') +
        '<div class="field"><label class="label">ID Login (NISN / NIP / No. HP Ortu)</label><input class="input" name="identifier" required value="' + esc(u ? u.identifier : '') + '" /></div>' +
        '<div class="field"><label class="label">Nama Lengkap</label><input class="input" name="nama_lengkap" required value="' + esc(u ? u.nama_lengkap : '') + '" /></div>' +
        '<div class="grid-2"><div class="field"><label class="label">No. HP / WA</label><input class="input" name="no_hp" value="' + esc(u ? u.no_hp : '') + '" /></div><div class="field"><label class="label">Email</label><input class="input" type="email" name="email" value="' + esc(u ? u.email : '') + '" /></div></div>' +
        '<div class="field' + (role === 'ORANG_TUA' ? '' : ' hidden') + '" id="baAnakBox"><label class="label">Tautkan Anak (Siswa)</label>' +
          '<input type="search" class="input" id="baAnakSearch" placeholder="Cari nama atau NISN anak..." style="margin-bottom:8px;padding:8px 11px;font-size:12.5px;" />' +
          '<div style="max-height:170px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;">' + siswaChk + '</div></div>' +
        '<button type="submit" class="btn btn-primary btn-block">' + (u ? 'Simpan Perubahan' : 'Buat Akun & Sandi') + '</button></form>', 'compact');
  };

  M._modals.ba_cred_show = function (m) {
    return modalShell(m.title || 'Sandi Sementara (1x Tampil)', alertBox('warn', 'Simpan atau kirim sandi ini sekarang.') +
      '<div class="field"><label class="label">Sandi Sementara</label><div class="wa-secret-box">' + esc(m.temp_password || '') + '</div></div>' +
      (m.wa_message ? '<div class="field"><label class="label">Pesan WhatsApp</label><textarea class="input" id="baWaText" rows="6" readonly>' + esc(m.wa_message) + '</textarea></div><button type="button" class="btn btn-emerald btn-block" data-action="ba-copy-wa">Salin Pesan WhatsApp</button>' : ''), 'compact');
  };

  M._modals.ba_akun_del = function (m) {
    var ph = 'HAPUS ' + m.id;
    return modalShell('Hapus Akun Permanen', alertBox('error', 'Hanya untuk akun tanpa riwayat. Ketik persis: ' + ph) +
      '<form id="baAkunDelForm" data-id="' + esc(m.id) + '"><div class="field"><input class="input" name="confirm_text" required placeholder="' + esc(ph) + '" /></div><button type="submit" class="btn btn-rose btn-block">Hapus Permanen</button></form>', 'compact');
  };

  M._modals.ba_ta_form = function (m) {
    var t = m.ta || null;
    return modalShell(t ? 'Edit Tahun Ajaran' : 'Buat Tahun Ajaran (DRAF)', '<form id="baTaForm" data-id="' + esc(t ? t.id : '') + '">' +
      '<div class="field"><label class="label">Nama TA</label><input class="input" name="nama" required value="' + esc(t ? t.nama : '') + '" /></div>' +
      '<div class="field"><label class="label">Kode Unik</label><input class="input" name="kode" required value="' + esc(t ? t.kode : '') + '" /></div>' +
      '<div class="field"><label class="label">Semester</label><select class="input" name="semester"><option value="GANJIL"' + (!t || t.semester === 'GANJIL' ? ' selected' : '') + '>GANJIL</option><option value="GENAP"' + (t && t.semester === 'GENAP' ? ' selected' : '') + '>GENAP</option></select></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai</label><input class="input" type="date" name="tanggal_mulai" required value="' + esc(t ? t.tanggal_mulai : '') + '" /></div><div class="field"><label class="label">Selesai</label><input class="input" type="date" name="tanggal_selesai" required value="' + esc(t ? t.tanggal_selesai : '') + '" /></div></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan TA</button></form>', 'compact');
  };

  M._modals.ba_kelas_form = function (m) {
    var k = m.kelas || null, gOpts = ms.master.guruList.map(function (g) { return '<option value="' + esc(g.id) + '"' + (k && k.wali_kelas_id === g.id ? ' selected' : '') + '>' + esc(g.nama_lengkap) + '</option>'; }).join('');
    var tkt = (ms.master.data && ms.master.data.tingkat) || [{ id: 'TKT-7', nama: 'Kelas 7' }, { id: 'TKT-8', nama: 'Kelas 8' }, { id: 'TKT-9', nama: 'Kelas 9' }];
    return modalShell(k ? 'Edit Kelas' : 'Tambah Kelas', '<form id="baKelasForm" data-id="' + esc(k ? k.id : '') + '">' +
      '<div class="field"><label class="label">Nama Kelas</label><input class="input" name="nama_kelas" required value="' + esc(k ? k.nama_kelas : '') + '" /></div>' +
      '<div class="field"><label class="label">Tingkat</label><select class="input" name="tingkat_id">' + tkt.map(function (t) { return '<option value="' + esc(t.id) + '"' + (k && k.tingkat_id === t.id ? ' selected' : '') + '>' + esc(t.nama || t.id) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label">Wali Kelas</label><select class="input" name="wali_kelas_id"><option value="">-- Kosong --</option>' + gOpts + '</select></div>' +
      (k ? '<div class="field"><label class="label">Status Kelas</label><select class="input" name="status"><option value="AKTIF"' + (String(k.status || 'AKTIF').toUpperCase() === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (String(k.status || '').toUpperCase() === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' : '') +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Kelas</button></form>', 'compact');
  };

  M._modals.ba_wali_form = function (m) {
    var gOpts = ms.master.guruList.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === m.wali_kelas_id ? ' selected' : '') + '>' + esc(g.nama_lengkap) + '</option>'; }).join('');
    return modalShell('Tetapkan Wali Kelas: ' + (m.nama || ''), '<form id="baWaliForm" data-id="' + esc(m.id) + '"><div class="field"><select class="input" name="wali_kelas_id"><option value="">-- Kosongkan --</option>' + gOpts + '</select></div><button type="submit" class="btn btn-primary btn-block">Simpan</button></form>', 'compact');
  };

  M._modals.ba_enroll_form = function (m) {
    var kList = (ms.master.data && ms.master.data.kelas) || [];
    var optInfo = buildEnrollStudentOptions('', m && m.preSiswaId);
    return modalShell('Atur Rombel Siswa Manual', '<form id="baEnrollForm">' +
      '<div class="field"><label class="label"><span>Cari Siswa (Nama / NISN / Kelas)</span><span id="baEnrollCount" style="font-size:11px;color:var(--text-muted);">' + optInfo.count + ' siswa</span></label>' +
        '<input type="search" class="input" id="baEnrollSearch" placeholder="Ketik nama atau NISN..." style="margin-bottom:8px;padding:9px 11px;font-size:12.5px;" />' +
        '<select class="input" name="siswa_id" id="baEnrollSiswaSel" required>' + optInfo.html + '</select></div>' +
      '<div class="field"><label class="label">Aksi</label><select class="input" name="mode"><option value="ENROLL">Daftarkan / Pindah</option><option value="REMOVE">Keluarkan</option></select></div>' +
      '<div class="field"><label class="label">Kelas</label><select class="input" name="kelas_id">' + kList.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.nama_kelas) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label">No. Absen (0 = otomatis)</label><input class="input" type="number" name="no_absen" min="0" value="0" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Rombel</button></form>', 'compact');
  };

  M._modals.ba_mapel_form = function (m) {
    var mp = m.mapel || null;
    return modalShell(mp ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran', '<form id="baMapelForm" data-id="' + esc(mp ? mp.id : '') + '">' +
      '<div class="field"><label class="label">Kode</label><input class="input" name="kode" required value="' + esc(mp ? mp.kode : '') + '" /></div>' +
      '<div class="field"><label class="label">Nama Mapel</label><input class="input" name="nama_mapel" required value="' + esc(mp ? mp.nama_mapel : '') + '" /></div>' +
      (mp ? '<div class="field"><label class="label">Status</label><select class="input" name="status"><option value="AKTIF"' + (mp.status === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="NONAKTIF"' + (mp.status === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' : '') +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Mapel</button></form>', 'compact');
  };

  M._modals.ba_pk_form = function () {
    var ov = ms.master.data || {};
    var kList = (ov.kelas || []).filter(function (k) {
      return String(k.status || 'AKTIF').toUpperCase() === 'AKTIF';
    }).slice().sort(function (a, b) {
      return String(a.nama_kelas || '').localeCompare(String(b.nama_kelas || ''), 'id', { numeric: true });
    });
    var mList = (ov.mapel || []).filter(function (m) {
      return String(m.status || 'AKTIF').toUpperCase() === 'AKTIF';
    });

    var tktSeen = {}, tktButtons = [];
    kList.forEach(function (k) {
      var t = String(k.tingkat_id || '').trim();
      if (t && !tktSeen[t]) {
        tktSeen[t] = true;
        var lbl = t.replace(/^TKT-/i, 'Kls ');
        tktButtons.push('<button type="button" class="btn btn-soft btn-xs" data-action="ba-pk-toggle-tkt" data-tkt="' + esc(t) + '">' + esc(lbl) + '</button>');
      }
    });

    var kChecks = kList.length ? kList.map(function (k) {
      return '<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface-elev);cursor:pointer;font-size:12.5px;font-weight:600;">' +
        '<input type="checkbox" name="kelas_ids" value="' + esc(k.id) + '" data-tkt="' + esc(k.tingkat_id || '') + '" />' +
        '<span>' + esc(k.nama_kelas) + '</span>' +
      '</label>';
    }).join('') : '<div style="font-size:12px;color:var(--text-muted);">Belum ada kelas aktif pada TA ini.</div>';

    return modalShell('Atur Pengajar Kelas', '<form id="baPkForm">' +
      '<div class="field"><label class="label">Guru</label><select class="input" name="guru_id" required>' + ms.master.guruList.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.nama_lengkap) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label">Mata Pelajaran</label><select class="input" name="mapel_id" required>' + mList.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nama_mapel) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label class="label" style="flex-wrap:wrap;gap:6px;"><span>Target Kelas (pilih 1 atau banyak)</span>' +
        (kList.length > 1 ? '<span style="display:inline-flex;gap:4px;flex-wrap:wrap;">' + tktButtons.join('') + '<button type="button" class="btn btn-soft btn-xs" data-action="ba-pk-toggle-all">Pilih Semua</button></span>' : '') +
      '</label><div id="baPkKelasWrap" style="display:flex;flex-wrap:wrap;gap:6px;max-height:175px;overflow-y:auto;padding:6px;border:1px solid var(--border);border-radius:12px;">' + kChecks + '</div></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Pengajar</button></form>', 'compact');
  };

  M._modals.ba_prg_form = function (m) {
    var p = m.program || null;
    return modalShell(p ? 'Edit Program' : 'Tambah Program', '<form id="baPrgForm" data-id="' + esc(p ? p.id : '') + '">' +
      '<div class="field"><label class="label">Kode</label><input class="input" name="kode" required value="' + esc(p ? p.kode : '') + '" /></div>' +
      '<div class="field"><label class="label">Nama Program</label><input class="input" name="nama_program" required value="' + esc(p ? p.nama_program : '') + '" /></div>' +
      '<div class="field"><label class="label">Target / Siswa (Rp)</label><input class="input" type="number" min="1000" name="target_nominal" required value="' + esc(p ? p.target_nominal : '') + '" /></div>' +
      '<div class="field"><label class="label">Penerima Fisik</label><input class="input" name="nama_penerima_fisik" value="' + esc(p ? p.nama_penerima_fisik : '') + '" /></div>' +
      (p ? '<div class="field"><label class="label">Status</label><select class="input" name="status"><option value="AKTIF"' + (p.status === 'AKTIF' ? ' selected' : '') + '>AKTIF</option><option value="SELESAI"' + (p.status === 'SELESAI' ? ' selected' : '') + '>SELESAI</option><option value="NONAKTIF"' + (p.status === 'NONAKTIF' ? ' selected' : '') + '>NONAKTIF</option></select></div>' : '') +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Program</button></form>', 'compact');
  };

  /* ==================== ACTIONS & EVENT HANDLERS ==================== */

  var prevClick = M._handleClick;
  M._handleClick = function (act, el, evt, state, API) {
    if (act.indexOf('ba-') !== 0) { if (typeof prevClick === 'function') prevClick(act, el, evt, state, API); return; }

    if (act === 'ba-confirm-cancel') {
      var curM = state.modal || {};
      if (curM.returnModal) openModal(curM.returnModal);
      else closeModal();
    } else if (act === 'ba-confirm-exec') {
      var cm = state.modal || {};
      var execBtn = document.getElementById('baConfirmExecBtn');
      if (execBtn) { execBtn.disabled = true; execBtn.classList.add('is-loading'); }
      var p;
      if (cm.confirmType === 'kelas') p = callApiAction(API, 'deleteKelas', { id: cm.targetId });
      else if (cm.confirmType === 'mapel') p = callApiAction(API, 'deleteMapel', { id: cm.targetId });
      else if (cm.confirmType === 'pk') p = callApiAction(API, 'deletePengajarKelas', { id: cm.targetId });
      else if (cm.confirmType === 'remove_siswa') p = API.setClassEnrollment(cm.targetId, cm.kelasId || '', 'REMOVE', 0, ms.master.selectedTaId);
      else { closeModal(); return; }

      p.then(function (r) {
        toast((r && r.message) || 'Selesai.');
        if (r && r.ok) {
          if (cm.returnModal) openModal(cm.returnModal);
          else closeModal();
          loadMaster(state, API, ms.master.selectedTaId, true);
        } else if (execBtn) {
          execBtn.disabled = false;
          execBtn.classList.remove('is-loading');
        }
      });
    } else if (act === 'ba-akun-dl-template') {
      var headers = ['peran', 'identifier', 'nama_lengkap', 'no_hp', 'email', 'nis', 'nisn', 'nisn_anak'];
      var sampleRows = [
        ['SISWA', '0098112233', 'Budi Santoso', '081234567890', 'budi@sekolah.sch.id', '24001', '0098112233', ''],
        ['SISWA', '0098112234', 'Siti Rahma', '081234567891', '', '24002', '0098112234', ''],
        ['GURU', '198501012010011001', 'Drs. Ahmad Junaedi, M.Pd.', '085211223344', 'ahmad@sekolah.sch.id', '', '', ''],
        ['ORANG TUA', '081399887766', 'Santoso Wibowo', '081399887766', 'santoso@gmail.com', '', '', '0098112233, 0098112234']
      ];
      if (LMS_EXCEL.downloadXlsx('template-impor-akun.xlsx', 'Template Akun', headers, sampleRows)) {
        toast('Template Excel Akun (.xlsx) berhasil diunduh.');
      }
    } else if (act === 'ba-akun-import-open') {
      ms.akun.excelParsedRows = [];
      openModal({ kind: 'ba_akun_import_excel' });
    } else if (act === 'ba-import-dl' && ms.akun.lastImport) {
      var credHdrs = ['ID', 'Peran', 'Nama Lengkap', 'ID Login', 'Sandi Sementara'];
      var credData = ms.akun.lastImport.map(function (c) { return [c.id, c.peran, c.nama_lengkap, c.identifier, c.temp_password]; });
      LMS_EXCEL.downloadXlsx('kredensial-impor-akun.xlsx', 'Kredensial', credHdrs, credData);
    } else if (act === 'ba-promote-dl-template') {
      var pHeaders = ['identifier', 'nama_siswa', 'kelas_tujuan', 'tingkat', 'no_absen'];
      var pSample = [
        ['0098112233', 'Budi Santoso', '8A', '8', 1],
        ['0098112234', 'Siti Rahma', '8A', '8', 2],
        ['24003', 'Rian Hidayat', '8B', '8', 1]
      ];
      if (LMS_EXCEL.downloadXlsx('template-naik-kelas-rombel.xlsx', 'Naik Kelas', pHeaders, pSample)) {
        toast('Template Naik Kelas & Rombel (.xlsx) berhasil diunduh.');
      }
    } else if (act === 'ba-promote-excel-open') {
      ms.master.excelPromoteRows = [];
      openModal({ kind: 'ba_promote_excel' });
    } else if (act === 'ba-graduate-open') {
      openModal({ kind: 'ba_graduate_form' });
    } else if (act === 'ba-grad-select9') {
      document.querySelectorAll('#baGraduateForm input[name="kelas_ids"]').forEach(function (b) {
        b.checked = b.getAttribute('data-is9') === '1';
      });
    } else if (act === 'ba-akun-refresh') {
      loadAccounts(state, API, true);
    } else if (act === 'ba-bio-refresh') {
      loadBiodataList(state, API, true);
    } else if (act === 'ba-bio-filter') {
      var bs = document.getElementById('baBioSearch'), bst = document.getElementById('baBioStatus'), bk = document.getElementById('baBioKelas');
      if (bs) ms.bio.search = bs.value.trim(); if (bst) ms.bio.status = bst.value; if (bk) ms.bio.kelasId = bk.value;
      if (ms.bio.loaded) { applyBioFilter(); rerender(true); } else loadBiodataList(state, API, true);
    } else if (act === 'ba-bio-export') {
      var items = (ms.bio.data && ms.bio.data.items) || [];
      if (!items.length) return toast('Tidak ada data.');
      var bHdrs = ['No', 'Kelas', 'NIS', 'NISN', 'Nama', 'Tempat Lahir', 'Tanggal Lahir', 'Ayah', 'Ibu', 'HP Ortu', 'Alamat', 'Status'];
      var bRows = items.map(function (i) { return [i.no_absen, i.nama_kelas, i.nis, i.nisn, i.nama_siswa, i.tempat_lahir, i.tanggal_lahir, i.nama_ayah, i.nama_ibu, i.no_hp_ortu, i.alamat_kk, i.status_lengkap]; });
      LMS_EXCEL.downloadXlsx('biodata-siswa.xlsx', 'Biodata', bHdrs, bRows);
    } else if (act === 'ba-bio-open') {
      API.getBiodata(el.getAttribute('data-sid')).then(function (r) { if (r && r.ok) openModal({ kind: 'ba_bio_edit', data: r }); else toast((r && r.message) || 'Gagal.'); });
    } else if (act === 'ba-akun-filter') {
      var as = document.getElementById('baAkunSearch'), ap = document.getElementById('baAkunPeran'), ast = document.getElementById('baAkunStatus');
      if (as) ms.akun.search = as.value.trim(); if (ap) ms.akun.peran = ap.value; if (ast) ms.akun.status = ast.value;
      if (ms.akun.loaded) { applyAkunFilter(); rerender(true); } else loadAccounts(state, API, true);
    } else if (act === 'ba-akun-new') {
      openModal({ kind: 'ba_akun_form', user: null });
    } else if (act === 'ba-akun-edit') {
      var u = ms.akun.items.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (u) openModal({ kind: 'ba_akun_form', user: u });
    } else if (act === 'ba-role-toggle') {
      var box = document.getElementById('baAnakBox');
      if (box) box.classList.toggle('hidden', el.value !== 'ORANG_TUA');
    } else if (act === 'ba-akun-reset') {
      API.resetPassword(el.getAttribute('data-id')).then(function (r) {
        if (r && r.ok) openModal({ kind: 'ba_cred_show', title: 'Sandi Baru: ' + (el.getAttribute('data-nama') || ''), temp_password: r.temp_password, wa_message: r.wa_message });
        else toast((r && r.message) || 'Gagal.');
      });
    } else if (act === 'ba-akun-unlock') {
      API.unlockAccount(el.getAttribute('data-id')).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAccounts(state, API, true); });
    } else if (act === 'ba-akun-deact') {
      API.deactivateAccount(el.getAttribute('data-id'), 'Dinonaktifkan Admin').then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAccounts(state, API, true); });
    } else if (act === 'ba-akun-react') {
      API.reactivateAccount(el.getAttribute('data-id')).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadAccounts(state, API, true); });
    } else if (act === 'ba-akun-del') {
      openModal({ kind: 'ba_akun_del', id: el.getAttribute('data-id') });
    } else if (act === 'ba-copy-wa') {
      var ta = document.getElementById('baWaText');
      if (ta && navigator.clipboard) navigator.clipboard.writeText(ta.value).then(function () { toast('Pesan WhatsApp tersalin.'); });
    } else if (act === 'ba-master-tab') {
      ms.master.subTab = el.getAttribute('data-tab') || 'ta'; rerender(true);
    } else if (act === 'ba-master-refresh') {
      loadMaster(state, API, ms.master.selectedTaId, true);
    } else if (act === 'ba-ta-new') {
      openModal({ kind: 'ba_ta_form', ta: null });
    } else if (act === 'ba-ta-edit') {
      var tf = ((ms.master.data && ms.master.data.tahun_ajaran) || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (tf) openModal({ kind: 'ba_ta_form', ta: tf });
    } else if (act === 'ba-ta-activate') {
      API.switchTahunAjaran('ACTIVATE', { tahun_ajaran_id: el.getAttribute('data-id') }).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadMaster(state, API, '', true); });
    } else if (act === 'ba-kelas-students') {
      ms.master.klsViewTab = 'AKTIF';
      ms.master.klsViewSearch = '';
      openModal({ kind: 'ba_kelas_students', kelasId: el.getAttribute('data-id') });
    } else if (act === 'ba-kls-view-tab') {
      ms.master.klsViewTab = el.getAttribute('data-tab') || 'AKTIF';
      if (core().renderModal) core().renderModal();
    } else if (act === 'ba-enroll-move') {
      openModal({ kind: 'ba_enroll_form', preSiswaId: el.getAttribute('data-sid') || '' });
    } else if (act === 'ba-enroll-remove') {
      var rmKid = el.getAttribute('data-kid'), rmKNama = el.getAttribute('data-knama') || rmKid;
      openModal({
        kind: 'ba_confirm_delete',
        title: 'Keluarkan dari Rombel',
        headline: 'Keluarkan siswa ini dari kelas ' + rmKNama + '?',
        targetName: el.getAttribute('data-snama') || el.getAttribute('data-sid'),
        note: 'Status rombel siswa akan diubah menjadi KELUAR dan tetap tercatat di tab Riwayat. Akun login serta data nilai/keuangan siswa tidak dihapus.',
        confirmLabel: 'Ya, Keluarkan',
        confirmType: 'remove_siswa',
        targetId: el.getAttribute('data-sid'),
        kelasId: rmKid,
        returnModal: { kind: 'ba_kelas_students', kelasId: rmKid }
      });
    } else if (act === 'ba-kelas-new') {
      openModal({ kind: 'ba_kelas_form', kelas: null });
    } else if (act === 'ba-kelas-edit') {
      var kf = ((ms.master.data && ms.master.data.kelas) || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (kf) openModal({ kind: 'ba_kelas_form', kelas: kf });
    } else if (act === 'ba-kelas-del') {
      openModal({
        kind: 'ba_confirm_delete',
        title: 'Hapus Kelas',
        headline: 'Hapus rombel kelas ini?',
        targetName: 'Kelas ' + (el.getAttribute('data-nama') || el.getAttribute('data-id')),
        note: 'Jika kelas belum memiliki riwayat, data akan dihapus permanen. Jika sudah ada riwayat keuangan/absensi/ujian, status kelas otomatis diubah menjadi NONAKTIF agar audit tetap aman.',
        confirmLabel: 'Ya, Hapus',
        confirmType: 'kelas',
        targetId: el.getAttribute('data-id')
      });
    } else if (act === 'ba-wali-assign') {
      openModal({ kind: 'ba_wali_form', id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama'), wali_kelas_id: el.getAttribute('data-wali') });
    } else if (act === 'ba-enroll-new') {
      openModal({ kind: 'ba_enroll_form' });
    } else if (act === 'ba-mapel-new') {
      openModal({ kind: 'ba_mapel_form', mapel: null });
    } else if (act === 'ba-mapel-edit') {
      var mf = ((ms.master.data && ms.master.data.mapel) || []).filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (mf) openModal({ kind: 'ba_mapel_form', mapel: mf });
    } else if (act === 'ba-mapel-del') {
      openModal({
        kind: 'ba_confirm_delete',
        title: 'Hapus Mata Pelajaran',
        headline: 'Hapus mata pelajaran ini?',
        targetName: el.getAttribute('data-nama') || el.getAttribute('data-id'),
        note: 'Jika mapel sudah dipakai pada materi, tugas, absensi, atau ujian, statusnya otomatis diubah menjadi NONAKTIF agar riwayat akademik tetap utuh.',
        confirmLabel: 'Ya, Hapus',
        confirmType: 'mapel',
        targetId: el.getAttribute('data-id')
      });
    } else if (act === 'ba-pk-new') {
      openModal({ kind: 'ba_pk_form' });
      } else if (act === 'ba-pk-toggle-all') {
      var pkWrap = document.getElementById('baPkKelasWrap');
      if (pkWrap) {
        var boxes = pkWrap.querySelectorAll('input[name="kelas_ids"]');
        var allOn = boxes.length > 0 && Array.prototype.every.call(boxes, function (b) { return b.checked; });
        Array.prototype.forEach.call(boxes, function (b) { b.checked = !allOn; });
        el.textContent = allOn ? 'Pilih Semua' : 'Batal Semua';
      }
    } else if (act === 'ba-pk-toggle-tkt') {
      var tkt = el.getAttribute('data-tkt') || '';
      var pkWrap2 = document.getElementById('baPkKelasWrap');
      if (pkWrap2 && tkt) {
        var tBoxes = pkWrap2.querySelectorAll('input[name="kelas_ids"][data-tkt="' + tkt + '"]');
        var allTktOn = tBoxes.length > 0 && Array.prototype.every.call(tBoxes, function (b) { return b.checked; });
        Array.prototype.forEach.call(tBoxes, function (b) { b.checked = !allTktOn; });
      }
    } else if (act === 'ba-pk-del') {
      openModal({
        kind: 'ba_confirm_delete',
        title: 'Hapus Pengajar Kelas',
        headline: 'Hapus penugasan guru pada kelas ini?',
        targetName: el.getAttribute('data-nama') || el.getAttribute('data-id'),
        note: 'Hanya menghapus relasi mengajar pada Tahun Ajaran terpilih. Riwayat nilai, materi, dan tugas sebelumnya tetap tersimpan.',
        confirmLabel: 'Ya, Hapus',
        confirmType: 'pk',
        targetId: el.getAttribute('data-id')
      });
    } else if (act === 'ba-prg-new') {
      openModal({ kind: 'ba_prg_form', program: null });
    } else if (act === 'ba-prg-edit') {
      var pf = ms.prgMaster.items.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (pf) openModal({ kind: 'ba_prg_form', program: pf });
    } else if (act === 'ba-prg-del') {
      API.deleteProgram(el.getAttribute('data-id')).then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadProgramsMaster(state, API, true); });
    } else if (act === 'ba-logo-clear') {
      var li = document.getElementById('baLogoInp');
      var lf = document.getElementById('baLogoFile');
      if (li) li.value = '';
      if (lf) lf.value = '';
      toast('Logo dikembalikan ke default. Klik Simpan Pengaturan.');
    }
  };

  /* ==================== FILE PARSER, SEARCH & CHANGE LISTENERS ==================== */

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'baMasterTaSel') {
      ms.master.selectedTaId = e.target.value;
      loadMaster(core().state, core().API, e.target.value, true);
    } else if (e.target && e.target.id === 'baAkunRoleSel') {
      var box = document.getElementById('baAnakBox');
      if (box) box.classList.toggle('hidden', e.target.value !== 'ORANG_TUA');
    } else if (e.target && e.target.id === 'baLogoFile') {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var max = 144, ratio = Math.min(max / img.width, max / img.height, 1);
          var w = Math.max(1, Math.round(img.width * ratio)), h = Math.max(1, Math.round(img.height * ratio));
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var dataUrl = cv.toDataURL('image/webp', 0.85);
          if (!/^data:image\/webp/i.test(dataUrl) || dataUrl.length > 42000) dataUrl = cv.toDataURL('image/png');
          if (dataUrl.length > 44000) return toast('Gambar terlalu kompleks. Gunakan file PNG/JPG lebih sederhana atau URL.');
          var inp = document.getElementById('baLogoInp');
          if (inp) inp.value = dataUrl;
          toast('Logo siap disimpan. Klik Simpan Pengaturan.');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    } else if (e.target && e.target.id === 'baAkunFileInput') {
      var f = e.target.files && e.target.files[0];
      var prevBox = document.getElementById('baAkunFilePreview');
      var sBtn = document.getElementById('baAkunSubmitBtn');
      if (!f) return;
      LMS_EXCEL.parseWorkbook(f, function (err, rows) {
        if (err || !rows || !rows.length) {
          if (prevBox) { prevBox.style.display = 'block'; prevBox.innerHTML = alertBox('error', 'Gagal membaca file Excel. Pastikan file valid.'); }
          if (sBtn) sBtn.disabled = true;
          return;
        }
        ms.akun.excelParsedRows = rows;
        if (prevBox) {
          prevBox.style.display = 'block';
          prevBox.innerHTML = '<div class="alert-box is-ok" style="font-size:12px;">' +
            '<strong>' + rows.length + ' baris akun</strong> berhasil dibaca dari file Excel.<br>' +
            'Contoh baris 1: Peran: <code>' + esc(roleLabel(rows[0].peran || 'SISWA')) + '</code> | ID: <code>' + esc(rows[0].identifier || rows[0].nisn || '-') + '</code> | Nama: <strong>' + esc(rows[0].nama_lengkap || '-') + '</strong>' +
            '</div>';
        }
        if (sBtn) sBtn.disabled = false;
      });
    } else if (e.target && e.target.id === 'baPromoteFileInput') {
      var pf = e.target.files && e.target.files[0];
      var pPrev = document.getElementById('baPromoteFilePreview');
      var pBtn = document.getElementById('baPromoteSubmitBtn');
      if (!pf) return;
      LMS_EXCEL.parseWorkbook(pf, function (err, rows) {
        if (err || !rows || !rows.length) {
          if (pPrev) { pPrev.style.display = 'block'; pPrev.innerHTML = alertBox('error', 'Gagal membaca file Excel Naik Kelas.'); }
          if (pBtn) pBtn.disabled = true;
          return;
        }
        ms.master.excelPromoteRows = rows;
        if (pPrev) {
          pPrev.style.display = 'block';
          pPrev.innerHTML = '<div class="alert-box is-ok" style="font-size:12px;">' +
            '<strong>' + rows.length + ' baris siswa</strong> terdeteksi.<br>' +
            'Contoh baris 1: ID/NISN: <code>' + esc(rows[0].identifier || rows[0].nisn || rows[0].nis || '-') + '</code> &rarr; Kelas Tujuan: <strong>' + esc(rows[0].kelas_tujuan || rows[0].nama_kelas || '-') + '</strong>' +
            '</div>';
        }
        if (pBtn) pBtn.disabled = false;
      });
    }
  });

  document.addEventListener('input', function (e) {
    if (!e.target) return;
    if (e.target.id === 'baEnrollSearch') {
      var optInfo = buildEnrollStudentOptions(e.target.value);
      var sel = document.getElementById('baEnrollSiswaSel');
      var cntEl = document.getElementById('baEnrollCount');
      if (sel) sel.innerHTML = optInfo.html;
      if (cntEl) cntEl.textContent = optInfo.count + ' siswa';
      return;
    }
    if (e.target.id === 'baKlsSiswaSearch') {
      ms.master.klsViewSearch = String(e.target.value || '');
      var kq = ms.master.klsViewSearch.trim().toLowerCase();
      document.querySelectorAll('.ba-kls-siswa-row').forEach(function (tr) {
        var hay = tr.getAttribute('data-search') || '';
        tr.style.display = (!kq || hay.indexOf(kq) !== -1) ? '' : 'none';
      });
      return;
    }
    if (e.target.id !== 'baAnakSearch') return;
    var q = String(e.target.value || '').trim().toLowerCase();
    var items = document.querySelectorAll('#baAnakBox .ba-anak-item');
    items.forEach(function (lbl) {
      var chk = lbl.querySelector('input[type="checkbox"]');
      var hay = lbl.getAttribute('data-search') || '';
      var show = !q || (chk && chk.checked) || hay.indexOf(q) !== -1;
      lbl.style.display = show ? 'flex' : 'none';
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target) return;
    if (e.target.id === 'baBioSearch') {
      e.preventDefault();
      var bst = document.getElementById('baBioStatus'), bk = document.getElementById('baBioKelas');
      ms.bio.search = e.target.value.trim();
      if (bst) ms.bio.status = bst.value;
      if (bk) ms.bio.kelasId = bk.value;
      if (ms.bio.loaded) { applyBioFilter(); rerender(true); } else loadBiodataList(core().state, core().API, true);
    } else if (e.target.id === 'baAkunSearch') {
      e.preventDefault();
      var ap = document.getElementById('baAkunPeran'), ast = document.getElementById('baAkunStatus');
      ms.akun.search = e.target.value.trim();
      if (ap) ms.akun.peran = ap.value;
      if (ast) ms.akun.status = ast.value;
      if (ms.akun.loaded) { applyAkunFilter(); rerender(true); } else loadAccounts(core().state, core().API, true);
    }
  });

  /* ==================== FORM SUBMITS ==================== */

  var prevSubmit = M._handleSubmit;
  M._handleSubmit = function (form, state, API) {
    var fid = form.id || '';
    if (fid.indexOf('ba') !== 0) { if (typeof prevSubmit === 'function') prevSubmit(form, state, API); return; }
    var fd = new FormData(form);
    lockSubmit(form, true);
    var done = function () { lockSubmit(form, false); };

    if (fid === 'baAkunExcelForm') {
      var rows = ms.akun.excelParsedRows || [];
      if (!rows.length) { done(); return toast('Pilih file Excel terlebih dahulu.'); }
      API.importAccounts(rows).then(function (r) {
        done();
        if (r && r.ok) {
          ms.akun.lastImport = r.credentials || [];
          loadAccounts(state, API, true);
          openModal({ kind: 'ba_import_result', credentials: r.credentials, errors: r.errors });
        } else {
          toast((r && r.message) || 'Gagal impor akun.');
        }
      });
    } else if (fid === 'baPromoteExcelForm') {
      var pRows = ms.master.excelPromoteRows || [];
      if (!pRows.length) { done(); return toast('Pilih file Excel terlebih dahulu.'); }
      var targetTa = String(fd.get('target_ta_id') || '').trim();
      var autoCreate = fd.get('auto_create_kelas') === 'true';
      var promPayload = { target_ta_id: targetTa, auto_create_kelas: autoCreate, rows: pRows };
      var realAPI = window.LMS_API || API;
      if (!realAPI || (typeof realAPI.importPromosiRombel !== 'function' && typeof realAPI.call !== 'function')) {
        done();
        return toast('Fungsi API tidak ditemukan di window.LMS_API. Cek file api.js.');
      }
      var promReq = (typeof realAPI.importPromosiRombel === 'function')
        ? realAPI.importPromosiRombel(promPayload)
        : realAPI.call('importPromosiRombel', promPayload);

      promReq.then(function (r) {
        done();
        if (r && r.ok) {
          loadMaster(state, API, targetTa, true);
          openModal({ kind: 'ba_promote_result', processed: r.processed, kelas_baru: r.kelas_baru, graduated: r.graduated, errors: r.errors });
        } else {
          var pPrevErr = document.getElementById('baPromoteFilePreview');
          var errMsg = (r && ((r.code ? '[' + r.code + '] ' : '') + (r.message || 'Gagal memproses kenaikan kelas.'))) || 'Gagal memproses kenaikan kelas.';
          if (pPrevErr) {
            pPrevErr.style.display = 'block';
            pPrevErr.innerHTML = alertBox('error', errMsg);
          }
          toast(errMsg);
        }
      });
    } else if (fid === 'baGraduateForm') {
      var kIds = fd.getAll('kelas_ids');
      var gErr = document.getElementById('baGradErrBox');
      if (gErr) gErr.innerHTML = '';
      if (!kIds.length) {
        done();
        if (gErr) gErr.innerHTML = alertBox('error', 'Pilih minimal 1 kelas yang akan diluluskan.');
        return;
      }
      var gradPayload = {
        tahun_ajaran_id: ms.master.selectedTaId,
        kelas_ids: kIds,
        nonaktifkan_siswa: !!fd.get('nonaktifkan_siswa'),
        nonaktifkan_ortu: !!fd.get('nonaktifkan_ortu'),
        confirm_text: String(fd.get('confirm_text') || '').trim()
      };
      var gApi = window.LMS_API || API;
      var gReq = (typeof gApi.graduateClasses === 'function')
        ? gApi.graduateClasses(gradPayload)
        : gApi.call('graduateClasses', gradPayload);
      gReq.then(function (r) {
        done();
        if (r && r.ok) {
          toast(r.message || 'Kelulusan massal berhasil.');
          closeModal();
          loadMaster(state, API, ms.master.selectedTaId, true);
          loadAccounts(state, API, true);
        } else {
          var msg = (r && ((r.code ? '[' + r.code + '] ' : '') + (r.message || 'Gagal memproses kelulusan.'))) || 'Gagal memproses kelulusan.';
          if (gErr) gErr.innerHTML = alertBox('error', msg);
          toast(msg);
        }
      });
    } else if (fid === 'baBioStaffForm' || fid === 'baBioAnakForm') {
      var fields = {};
      BIO_FIELDS.forEach(function (f) { var inp = form.elements[f[0]]; if (inp && !inp.disabled) fields[f[0]] = String(inp.value || '').trim(); });
      API.updateBiodata(form.getAttribute('data-sid'), fields, '').then(function (r) {
        done(); toast((r && r.message) || 'Selesai.');
        if (r && r.ok) { if (fid === 'baBioStaffForm') { closeModal(); loadBiodataList(state, API, true); } else loadBioAnak(state, API, true); }
      });
    } else if (fid === 'baAkunForm') {
      var eid = form.getAttribute('data-id'), role = eid ? form.getAttribute('data-role') : String(fd.get('peran') || 'SISWA');
      var payload = { identifier: String(fd.get('identifier') || '').trim(), nama_lengkap: String(fd.get('nama_lengkap') || '').trim(), no_hp: String(fd.get('no_hp') || '').trim(), email: String(fd.get('email') || '').trim() };
      if (role === 'ORANG_TUA') payload.anak_ids = fd.getAll('anak_ids');
      if (eid) {
        payload.id = eid;
        API.updateAccount(payload).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAccounts(state, API, true); } });
      } else {
        payload.peran = role;
        API.createAccount(payload).then(function (r) {
          done();
          if (r && r.ok) { loadAccounts(state, API, true); openModal({ kind: 'ba_cred_show', title: 'Akun Dibuat', temp_password: r.temp_password, wa_message: r.wa_message }); }
          else toast((r && r.message) || 'Gagal.');
        });
      }
    } else if (fid === 'baAkunDelForm') {
      API.deleteAccountPermanent(form.getAttribute('data-id'), String(fd.get('confirm_text') || '').trim()).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadAccounts(state, API, true); } });
    } else if (fid === 'baTaForm') {
      API.saveTahunAjaran({ id: form.getAttribute('data-id') || '', nama: String(fd.get('nama') || '').trim(), kode: String(fd.get('kode') || '').trim(), semester: String(fd.get('semester') || 'GANJIL'), tanggal_mulai: String(fd.get('tanggal_mulai') || ''), tanggal_selesai: String(fd.get('tanggal_selesai') || '') }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); } });
    } else if (fid === 'baKelasForm') {
      var kPayload = { id: form.getAttribute('data-id') || '', tahun_ajaran_id: ms.master.selectedTaId, nama_kelas: String(fd.get('nama_kelas') || '').trim(), tingkat_id: String(fd.get('tingkat_id') || 'TKT-7'), wali_kelas_id: String(fd.get('wali_kelas_id') || '') };
      if (fd.get('status')) kPayload.status = String(fd.get('status')).toUpperCase();
      API.saveKelas(kPayload).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); } });
    } else if (fid === 'baWaliForm') {
      API.assignWaliKelas(form.getAttribute('data-id'), String(fd.get('wali_kelas_id') || '')).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); } });
    } else if (fid === 'baEnrollForm') {
      API.setClassEnrollment(String(fd.get('siswa_id') || ''), String(fd.get('kelas_id') || ''), String(fd.get('mode') || 'ENROLL'), Number(fd.get('no_absen')) || 0, ms.master.selectedTaId).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); } });
    } else if (fid === 'baMapelForm') {
      API.saveMapel({ id: form.getAttribute('data-id') || '', kode: String(fd.get('kode') || '').trim(), nama_mapel: String(fd.get('nama_mapel') || '').trim(), status: String(fd.get('status') || 'AKTIF') }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); } });
    } else if (fid === 'baPkForm') {
      var pkKelasIds = fd.getAll('kelas_ids');
      if (!pkKelasIds.length) { done(); return toast('Pilih minimal 1 kelas.'); }
      API.savePengajarKelas({
        tahun_ajaran_id: ms.master.selectedTaId,
        kelas_ids: pkKelasIds,
        kelas_id: pkKelasIds[0],
        mapel_id: String(fd.get('mapel_id') || ''),
        guru_id: String(fd.get('guru_id') || '')
      }).then(function (r) {
        done();
        toast((r && r.message) || 'Selesai.');
        if (r && r.ok) { closeModal(); loadMaster(state, API, ms.master.selectedTaId, true); }
      });
    } else if (fid === 'baPrgForm') {
      API.saveProgram({ id: form.getAttribute('data-id') || '', kode: String(fd.get('kode') || '').trim(), nama_program: String(fd.get('nama_program') || '').trim(), target_nominal: Number(fd.get('target_nominal')) || 0, nama_penerima_fisik: String(fd.get('nama_penerima_fisik') || '').trim(), status: String(fd.get('status') || 'AKTIF') }).then(function (r) { done(); toast((r && r.message) || 'Selesai.'); if (r && r.ok) { closeModal(); loadProgramsMaster(state, API, true); } });
    } else if (fid === 'baSettingsForm') {
      var sp = {
        nama_sekolah: String(fd.get('nama_sekolah') || '').trim(),
        subjudul_sekolah: String(fd.get('subjudul_sekolah') || '').trim(),
        logo_sekolah: String(fd.get('logo_sekolah') || '').trim(),
        tampilkan_keuangan_siswa: String(fd.get('tampilkan_keuangan_siswa') || 'YA'),
        izinkan_ortu_edit_biodata: String(fd.get('izinkan_ortu_edit_biodata') || 'TIDAK'),
        batas_edit_biodata_ortu: String(fd.get('batas_edit_biodata_ortu') || ''),
        batas_susulan_izin_hari: String(fd.get('batas_susulan_izin_hari') || '3'),
        kuota_ai_harian_per_guru: String(fd.get('kuota_ai_harian_per_guru') || '10')
      };
      API.updateSettings(sp).then(function (r) {
        done(); toast(r && r.ok ? 'Pengaturan tersimpan.' : ((r && r.message) || 'Gagal.'));
        if (r && r.ok) {
          ms.settings.data = r.settings || sp;
          if (sp.nama_sekolah) {
            state.sekolah.nama = sp.nama_sekolah;
            document.title = sp.nama_sekolah;
          }
          state.sekolah.subjudul = sp.subjudul_sekolah || 'Sistem Pembelajaran & Keuangan Terpadu';
          state.sekolah.logo = sp.logo_sekolah || '';
          if (typeof core().saveUIState === 'function') {
            core().saveUIState({ schoolName: state.sekolah.nama, schoolSub: state.sekolah.subjudul, schoolLogo: state.sekolah.logo });
          }
          state.pengaturan.tampilkan_keuangan_siswa = sp.tampilkan_keuangan_siswa === 'YA';
          state.pengaturan.izinkan_ortu_edit_biodata = sp.izinkan_ortu_edit_biodata === 'YA';
          state.pengaturan.batas_edit_biodata_ortu = sp.batas_edit_biodata_ortu;
          state.pengaturan.kuota_ai_harian_per_guru = Number(sp.kuota_ai_harian_per_guru) || 10;
          rerender(true);
        }
      });
    }
  };
})();
