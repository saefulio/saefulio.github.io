/**
 * mod-ujian.js — Bank Soal, Ujian, Docx Generator/Parser & Anti-Curang Terpusat (v8.3)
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
  function modalShell(title, body, w, locked) {
    return '<div class="modal-root"' + (locked ? ' data-locked="1"' : ' data-backdrop="1"') + '><div class="modal-sheet ' + (w || '') + '"' + (locked ? ' data-locked="1"' : '') + '><div class="sheet-handle-zone"><div class="sheet-handle"></div></div>' +
      '<div class="m-head"><div><div class="m-title">' + esc(title) + '</div></div>' + (!locked ? '<button type="button" class="m-close" data-action="modal-close">&times;</button>' : '') + '</div>' +
      '<div class="m-body">' + body + '</div></div></div>';
  }

  function callExamAction(methodName, actionName, payload) {
    var api = examApi();
    if (!api) return Promise.resolve({ ok: false, message: 'api.js belum termuat.' });
    if (typeof api[methodName] === 'function') {
      if (methodName === 'deleteExam') return api.deleteExam(payload.ujian_id);
      if (methodName === 'deleteExamSchedule') return api.deleteExamSchedule(payload.jadwal_id);
      return api[methodName](payload);
    }
    if (typeof api.call === 'function') return api.call(actionName, payload || {}, { noCache: true });
    return Promise.resolve({ ok: false, message: 'Endpoint ' + actionName + ' belum tersedia.' });
  }

  var BULAN_IND = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function fmtWibHuman(isoStr) {
    if (!isoStr) return '-';
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    var w = new Date(d.getTime() + (d.getTimezoneOffset() * 60000) + (7 * 3600000));
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return pad(w.getDate()) + ' ' + BULAN_IND[w.getMonth()] + ' ' + w.getFullYear() + ' jam ' + pad(w.getHours()) + '.' + pad(w.getMinutes()) + ' WIB';
  }

  function fmtWibRange(startIso, endIso) {
    if (!startIso || !endIso) return '-';
    var d1 = new Date(startIso), d2 = new Date(endIso);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return startIso + ' s/d ' + endIso;
    var w1 = new Date(d1.getTime() + (d1.getTimezoneOffset() * 60000) + (7 * 3600000));
    var w2 = new Date(d2.getTime() + (d2.getTimezoneOffset() * 60000) + (7 * 3600000));
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var tgl = pad(w1.getDate()) + '-' + pad(w1.getMonth() + 1) + '-' + w1.getFullYear();
    return tgl + ' jam ' + pad(w1.getHours()) + '.' + pad(w1.getMinutes()) + ' - ' + pad(w2.getHours()) + '.' + pad(w2.getMinutes()) + ' WIB';
  }

  function toLocalInputVal(isoStr) {
    var d = isoStr ? new Date(isoStr) : new Date(Date.now() + (new Date().getTimezoneOffset() * 60000) + (7 * 3600000));
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function getDeviceFingerprint() {
    try {
      var key = 'lms_device_fp_v81', fp = window.localStorage.getItem(key);
      if (!fp) { fp = (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0) + '|' + Math.random().toString(36).slice(2, 12); window.localStorage.setItem(key, fp); }
      return fp;
    } catch (e) { return (navigator.userAgent || 'ua') + '|' + (screen.width || 0) + 'x' + (screen.height || 0); }
  }

  /* ==================== PENYIMPANAN LOKAL JAWABAN ==================== */
  function getLocalAnswers(sesiId) {
    try {
      var raw = window.localStorage.getItem('lms_ans_' + sesiId);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function setLocalAnswers(sesiId, answers) {
    try { window.localStorage.setItem('lms_ans_' + sesiId, JSON.stringify(answers || {})); } catch (e) {}
  }
  function clearLocalAnswers(sesiId) {
    try { window.localStorage.removeItem('lms_ans_' + sesiId); } catch (e) {}
  }

  /* ==================== PEMBERSIH & PARSER SOAL BERSIH (DOCX & GAMBAR) ==================== */
  function convertSupSubToUnicode(html) {
    var supMap = {
      '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
      '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ', 'y': 'ʸ', 'a': 'ᵃ', 'b': 'ᵇ', 'm': 'ᵐ'
    };
    var subMap = {
      '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
      '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'x': 'ₓ'
    };
    return String(html || '')
      .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, function (_, inner) {
        var clean = inner.replace(/<[^>]+>/g, '').trim();
        var res = '';
        for (var i = 0; i < clean.length; i++) res += (supMap[clean[i]] || ('^' + clean[i]));
        return res;
      })
      .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, function (_, inner) {
        var clean = inner.replace(/<[^>]+>/g, '').trim();
        var res = '';
        for (var i = 0; i < clean.length; i++) res += (subMap[clean[i]] || ('_' + clean[i]));
        return res;
      });
  }

  function stripHtmlTags(str) {
    var withMath = convertSupSubToUnicode(str);
    return String(withMath || '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<xml[\s\S]*?<\/xml>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseQuestionsFromTextOrHtml(rawContent) {
    var lines = [];

    if (/<[a-z][\s\S]*>/i.test(rawContent)) {
      var div = document.createElement('div');
      div.innerHTML = rawContent;

      var badTags = div.querySelectorAll('style, xml, script, meta, link');
      for (var b = 0; b < badTags.length; b++) badTags[b].remove();

      var pEls = div.querySelectorAll('p, tr, li');
      if (pEls.length) {
        for (var p = 0; p < pEls.length; p++) {
          var el = pEls[p];
          var img = el.querySelector('img');
          var imgSrc = img ? (img.getAttribute('src') || '') : '';
          var txt = stripHtmlTags(el.innerText || el.textContent || '');
          if (txt || imgSrc) lines.push({ text: txt, img: imgSrc });
        }
      }
    }

    if (!lines.length) {
      var rawLines = stripHtmlTags(rawContent).split('\n');
      for (var r = 0; r < rawLines.length; r++) {
        var lt = rawLines[r].trim();
        if (lt) lines.push({ text: lt, img: '' });
      }
    }

    var items = [], cur = null, qCount = 0;
    for (var i = 0; i < lines.length; i++) {
      var itemLine = lines[i];
      var line = itemLine.text;
      var pImg = itemLine.img;

      // Abaikan judul & petunjuk pembuka sampai nomor soal pertama (1.) ditemukan
      if (!cur && !line.match(/^([0-9]{1,3})[\.\)]\s*(.*)/)) {
        continue;
      }

      // Deteksi Nomor Soal: 1. atau 1)
      var mQ = line.match(/^([0-9]{1,3})[\.\)]\s*(.*)/);
      if (mQ && !line.match(/^[A-Ea-e][\.\)]/)) {
        if (cur && cur.teks_soal) items.push(cur);
        qCount++;
        cur = {
          tipe: 'PG',
          urutan: qCount,
          teks_soal: mQ[2].trim(),
          opsi_a: '', opsi_b: '', opsi_c: '', opsi_d: '', opsi_e: '',
          kunci_jawaban: 'A',
          bobot: 1,
          gambar_url: pImg || ''
        };
        continue;
      }

      // Deteksi Pilihan Jawaban: A. / B. / C. / D. / E.
      var mOpt = line.match(/^([A-Ea-e])[\.\)]\s*(.*)/);
      if (mOpt && cur) {
        var key = 'opsi_' + mOpt[1].toLowerCase();
        cur[key] = mOpt[2].trim();
        continue;
      }

      // Deteksi Kunci: KUNCI: A
      var mKey = line.match(/^KUNCI\s*[:=]\s*([A-Ea-e])/i);
      if (mKey && cur) {
        cur.kunci_jawaban = mKey[1].toUpperCase();
        continue;
      }

      // Deteksi Bobot: BOBOT: 1
      var mBobot = line.match(/^BOBOT\s*[:=]\s*([0-9]+)/i);
      if (mBobot && cur) {
        cur.bobot = Number(mBobot[1]) || 1;
        continue;
      }

      // Ambil gambar jika disisipkan di antara soal dan opsi
      if (cur && pImg && !cur.gambar_url) {
        cur.gambar_url = pImg;
      }

      // Teks soal bersambung (baris baru tulisan Arab atau rumus)
      if (cur && !cur.opsi_a && line) {
        cur.teks_soal += '\n' + line;
      }
    }
    if (cur && cur.teks_soal) items.push(cur);
    return items;
  }

  /* ==================== GENERATOR ASLI FILE WORD (.DOCX) ==================== */
  function downloadDocxTemplate() {
    if (!window.JSZip) {
      toast('Library JSZip sedang dimuat, klik kembali dalam 2 detik.');
      return;
    }

    var contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>';

    var rels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    var documentXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' +
      '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1D5EF0"/></w:rPr><w:t>TEMPLATE SOAL UJIAN RESMI</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:i/><w:color w:val="64748B"/></w:rPr><w:t>Petunjuk: Tuliskan pertanyaan dengan format nomor 1. lalu opsi A. B. C. D. dan KUNCI: A di bawahnya. Anda bebas menyisipkan Gambar (Insert > Pictures), rumus matematika, dan tulisan Arab.</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t></w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>1. Hasil dari 15² - 12² adalah...</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>A. 81</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>B. 64</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>C. 49</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>D. 36</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/><w:color w:val="059669"/></w:rPr><w:t>KUNCI: A</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>BOBOT: 1</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t></w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>2. Perhatikan ayat berikut: </w:t></w:r><w:r><w:rPr><w:rtl/><w:rFonts w:ascii="Traditional Arabic" w:hAnsi="Traditional Arabic" w:cs="Traditional Arabic"/><w:sz w:val="32"/></w:rPr><w:t>إِنَّ مَعَ الْعُسْرِ يُسْرًا</w:t></w:r><w:r><w:t>. Arti dari potongan ayat tersebut adalah...</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>A. Bersama kesulitan ada kemudahan</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>B. Pertolongan Allah itu dekat</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>C. Sesungguhnya manusia itu rugi</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>D. Kebajikan itu menghapus dosa</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/><w:color w:val="059669"/></w:rPr><w:t>KUNCI: A</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>BOBOT: 1</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t></w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>3. Hitunglah nilai dari √64 + (6 × 7) / 2:</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>A. 29</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>B. 32</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>C. 24</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>D. 40</w:t></w:r></w:p>' +
      '<w:p><w:r><w:rPr><w:b/><w:color w:val="059669"/></w:rPr><w:t>KUNCI: A</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>BOBOT: 1</w:t></w:r></w:p>' +
      '<w:sectPr/>' +
      '</w:body>' +
      '</w:document>';

    var zip = new window.JSZip();
    zip.file('[Content_Types].xml', contentTypes);
    zip.folder('_rels').file('.rels', rels);
    zip.folder('word').file('document.xml', documentXml);

    zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'Template_Soal_LMS.docx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('Template resmi Word (.docx) berhasil diunduh.');
    });
  }

  function compressQuestionImage(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      var img = new Image();
      var objUrl = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(objUrl);
        var canvas = document.createElement('canvas');
        var maxW = 640, maxH = 480;
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        var scale = Math.min(1, maxW / w, maxH / h);
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = function () { resolve(''); };
      img.src = objUrl;
    });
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
      session: null, timerHandle: null, violationOverlay: null, lastViolationMs: 0
    };
  }
  var us = initUs();
  var listenersBound = false;
  M._resets.push(function () {
    if (us.timerHandle) clearInterval(us.timerHandle);
    us = initUs();
    if (core().state) core().state.examLock = false;
  });

  function loadExamData(state, force) {
    var api = examApi();
    if (!api || typeof api.getExamList !== 'function') { us.error = 'api.js belum mendukung modul ujian.'; rerender(true); return; }
    if (us.loading && !force) return;
    us.loading = true; us.error = '';
    api.getExamList().then(function (r) {
      us.loading = false;
      if (r && r.ok) {
        us.exams = r.exams || []; us.schedules = r.schedules || []; us.loaded = true;
        if (!us.monitorJadwalId && us.schedules.length) us.monitorJadwalId = us.schedules[0].id;
      } else us.error = (r && r.message) || 'Gagal memuat ujian.';
      rerender(true);
    });
    if (state.auth && state.auth.user && (String(state.auth.user.peran).toUpperCase() === 'ADMIN' || String(state.auth.user.peran).toUpperCase() === 'GURU') && typeof api.getMasterOverview === 'function') {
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

  function showViolationOverlay(strikes, limit, alasan) {
    us.violationOverlay = { strikes: strikes, limit: limit, alasan: alasan, showFullscreenBtn: !document.fullscreenElement };
    rerender(true);
    setTimeout(function () {
      if (us.violationOverlay) {
        us.violationOverlay = null;
        rerender(true);
      }
    }, 5500); // Tampil 5,5 detik di tengah layar
  }

  function reportViolation(jenis, detail) {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;

    if (sess.strikes >= sess.strikeLimit) {
      finishLocalExam('TERKUNCI_CURANG', 'Ujian otomatis dikunci karena batas peringatan tercapai.', null);
      return;
    }

    var now = Date.now();
    if (now - us.lastViolationMs < 3500) return; // Debounce 3,5 detik
    us.lastViolationMs = now;

    sess.strikes = Math.min(sess.strikeLimit, sess.strikes + 1);
    showViolationOverlay(sess.strikes, sess.strikeLimit, jenis);

    if (sess.strikes >= sess.strikeLimit) {
      clearLocalAnswers(sess.sesi_id);
      finishLocalExam('TERKUNCI_CURANG', 'Ujian otomatis dikunci karena batas peringatan tercapai.', null);
    }

    examApi().reportExamViolation({ sesi_id: sess.sesi_id, jenis: jenis, detail: String(detail || '').slice(0, 120) }).then(function (r) {
      if (!us.session || us.session.sesi_id !== sess.sesi_id) return;
      if (r && (r.code === 'SUBMITTED' || r.code === 'SESSION_CLOSED')) {
        clearLocalAnswers(sess.sesi_id);
        finishLocalExam('TERKUNCI_CURANG', 'Ujian dikunci oleh server.', r.tampilkan_nilai ? r.nilai_akhir : null);
      }
    });
  }

  function finishLocalExam(status, msg, nilai) {
    if (us.timerHandle) { clearInterval(us.timerHandle); us.timerHandle = null; }
    if (core().state) core().state.examLock = false;
    if (us.session) {
      us.session.status = status;
      us.session.resultMsg = msg;
      us.session.finalScore = nilai;
      clearLocalAnswers(us.session.sesi_id);
    }
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
    rerender(true);
  }

  function submitActiveExam() {
    var sess = us.session;
    if (!sess || sess.status !== 'BERLANGSUNG') return;
    toast('Mengirim jawaban ujian ke server...');
    examApi().submitExamSession({ sesi_id: sess.sesi_id, jawaban: sess.jawaban }).then(function (r) {
      if (r && r.ok) {
        finishLocalExam('SELESAI', 'Jawaban berhasil dikumpulkan dan tersimpan di server.', r.tampilkan_nilai ? r.nilai_akhir : null);
      } else {
        toast((r && r.message) || 'Gagal mengumpulkan. Jawaban tersimpan di memori lokal, silakan klik kirim ulang.');
      }
    });
  }

  function bindAntiCheatListeners() {
    if (listenersBound) return;
    listenersBound = true;

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('PINDAH TAB', 'Meninggalkan halaman ujian');
      }
    });

    window.addEventListener('blur', function () {
      document.documentElement.classList.add('window-blur');
      var act = document.activeElement;
      if (act && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA')) return;
      if (us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('KELUAR JENDELA', 'Fokus layar browser hilang');
      }
    });

    window.addEventListener('focus', function () {
      document.documentElement.classList.remove('window-blur');
    });

    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && us.session && us.session.status === 'BERLANGSUNG') {
        reportViolation('KELUAR MODE LAYAR PENUH', 'Meninggalkan mode fullscreen');
      }
    });

    // Cegah Copy, Cut, Paste, dan Klik Kanan
    ['copy', 'cut', 'paste', 'contextmenu'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        if (us.session && us.session.status === 'BERLANGSUNG') {
          e.preventDefault();
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText('');
          reportViolation(ev.toUpperCase(), 'Aksi ' + ev + ' dilarang');
        }
      });
    });

    // Deteksi Tombol Screenshot & Hitung Menjadi Pelanggaran Resmi
    ['keydown', 'keyup'].forEach(function (evtType) {
      document.addEventListener(evtType, function (e) {
        if (!us.session || us.session.status !== 'BERLANGSUNG') return;
        var k = String(e.key || '').toUpperCase();

        // 1. Tangkap Tombol PrintScreen (PrtScn) Laptop / PC
        if (k === 'PRINTSCREEN' || k === 'SNAPSHOT') {
          e.preventDefault();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(''); // Hapus hasil screenshot dari clipboard
          }
          reportViolation('SCREENSHOT', 'Menekan tombol tangkapan layar (PrintScreen)');
          return;
        }

        // 2. Tangkap Shortcut Snipping Tool & Screenshot (Win+Shift+S / Mac Cmd+Shift+3,4)
        if (
          (e.shiftKey && (e.metaKey || e.ctrlKey) && (k === 'S' || k === '3' || k === '4' || k === '5')) ||
          (e.ctrlKey && (k === 'P' || k === 'S'))
        ) {
          e.preventDefault();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText('');
          }
          reportViolation('SCREENSHOT', 'Mencoba menangkap layar atau mencetak soal');
          return;
        }

        // 3. Pintasan Developer Tools / Inspect Element
        if (
          k === 'F12' ||
          (e.ctrlKey && e.shiftKey && (k === 'I' || k === 'J' || k === 'C')) ||
          (e.ctrlKey && (k === 'U' || k === 'C' || k === 'V' || k === 'X'))
        ) {
          e.preventDefault();
          reportViolation('SHORTCUT DILARANG', 'Pintasan dilarang: ' + k);
        }
      });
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
      if (rem <= 0) {
        clearInterval(us.timerHandle);
        us.timerHandle = null;
        var jitterMs = Math.floor(Math.random() * 8000);
        setTimeout(function () { submitActiveExam(); }, jitterMs);
      }
    }, 1000);
  }

  M.ujian = {
    onEnter: function (s) { loadExamData(s); },
    render: function (s) {
      if (!us.loaded && !us.loading && !us.error) setTimeout(function () { loadExamData(s); }, 0);
      var tab = us.subTab, exMap = {}, kMap = {}, body = '';
      us.exams.forEach(function (ex) { exMap[ex.id] = ex.judul; });
      us.kelasList.forEach(function (k) { kMap[k.id] = k.nama_kelas; });

      if (tab === 'paket') {
        body = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h3 style="font-size:15px;font-weight:800;">Daftar Paket Ujian</h3><button type="button" class="btn btn-primary btn-xs" data-action="uj-exam-new">+ Buat Paket Ujian</button></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>Judul Ujian</th><th>Durasi</th><th>Strike</th><th>Acak / Tampil Nilai</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (us.exams.length ? us.exams.map(function (ex) {
            return '<tr><td><strong>' + esc(ex.judul) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(ex.id) + (ex.deskripsi ? ' &bull; ' + esc(ex.deskripsi) : '') + '</div></td><td class="tabular">' + esc(ex.durasi_menit) + ' mnt</td><td class="tabular">' + esc(ex.batas_peringatan) + 'x</td><td>' + esc(ex.acak_soal) + ' / ' + esc(ex.acak_opsi) + ' / ' + esc(ex.tampilkan_nilai) + '</td><td style="text-align:right;white-space:nowrap;">' +
              '<button type="button" class="btn btn-soft btn-xs" data-action="uj-exam-edit" data-id="' + esc(ex.id) + '">Edit</button> ' +
              '<button type="button" class="btn btn-outline btn-xs" data-action="uj-soal-open" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">Kelola Soal</button> ' +
              '<button type="button" class="btn btn-emerald btn-xs" data-action="uj-jadwal-new" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">+ Jadwal</button> ' +
              '<button type="button" class="btn btn-rose btn-xs" data-action="uj-exam-del" data-id="' + esc(ex.id) + '" data-judul="' + esc(ex.judul) + '">Hapus</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">' + (us.loading ? 'Memuat...' : 'Belum ada paket ujian.') + '</td></tr>') + '</tbody></table></div></div>';
      } else if (tab === 'jadwal') {
        body = '<div class="card"><h3 style="font-size:15px;font-weight:800;margin-bottom:12px;">Jadwal Ujian Aktif</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>Ujian</th><th>Kelas</th><th>Waktu Pelaksanaan</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead><tbody>' +
          (us.schedules.length ? us.schedules.map(function (sc) {
            var namaKls = kMap[sc.kelas_id] || sc.kelas_id;
            return '<tr><td><strong>' + esc(exMap[sc.ujian_id] || sc.ujian_id) + '</strong><div style="font-size:11px;color:var(--text-muted);">' + esc(sc.id) + ' &bull; ' + esc(sc.jenis) + '</div></td><td>' + esc(namaKls) + '</td><td class="tabular" style="font-size:12px;font-weight:600;">' + esc(fmtWibRange(sc.mulai_pada, sc.selesai_pada)) + '</td><td>' + badge(sc.status, sc.status === 'AKTIF' ? 'b-emerald' : 'b-muted') + '</td><td style="text-align:right;white-space:nowrap;">' +
              '<button type="button" class="btn btn-primary btn-xs" data-action="uj-mon-open" data-id="' + esc(sc.id) + '">Pantau</button> ' +
              '<button type="button" class="btn btn-soft btn-xs" data-action="uj-jadwal-edit" data-id="' + esc(sc.id) + '">Edit</button> ' +
              '<button type="button" class="btn btn-rose btn-xs" data-action="uj-jadwal-del" data-id="' + esc(sc.id) + '" data-judul="' + esc(exMap[sc.ujian_id] || 'Jadwal') + '">Hapus</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;padding:20px;">Belum ada jadwal.</td></tr>') + '</tbody></table></div></div>';
      } else {
        body = '<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;"><select class="input" id="ujMonJadwal" style="min-width:220px;width:auto;"><option value="">Semua Jadwal Saya</option>' +
          us.schedules.map(function (sc) { return '<option value="' + esc(sc.id) + '"' + (us.monitorJadwalId === sc.id ? ' selected' : '') + '>' + esc((exMap[sc.ujian_id] || sc.ujian_id) + ' (' + (kMap[sc.kelas_id] || sc.kelas_id) + ')') + '</option>'; }).join('') +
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

      return '<div class="view-enter"><div class="page-head"><div><h1 class="page-title">Bank Soal &amp; Ujian</h1><p class="page-sub">Dukungan Template DOCX (Arab/PAI, Simbol Matematika &amp; Gambar), Timer Server, &amp; Monitor Layar.</p></div><button type="button" class="btn btn-outline btn-sm" data-action="uj-refresh">Muat Ulang</button></div>' +
        (us.error ? alertBox('error', us.error) : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-sm ' + (tab === 'paket' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="paket">Paket &amp; Soal</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'jadwal' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="jadwal">Jadwal &amp; PIN</button>' +
          '<button type="button" class="btn btn-sm ' + (tab === 'monitor' ? 'btn-primary' : 'btn-outline') + '" data-action="uj-tab" data-tab="monitor">Monitor Anti-Curang</button></div>' + body + '</div>';
    },

    renderMobile: function (state) {
      bindAntiCheatListeners();
      var sess = us.session;

      // Overlay Peringatan Curang di Tengah Layar
      var overlayHtml = '';
      if (us.violationOverlay) {
        var vo = us.violationOverlay;
        overlayHtml = '<div style="position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.85);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;">' +
          '<div style="background:var(--surface);border:2px solid var(--rose);border-radius:24px;box-shadow:var(--shadow-lg);max-width:380px;width:100%;padding:28px 20px;text-align:center;animation:modalSpringIn 0.3s ease both;">' +
            '<div style="font-size:42px;margin-bottom:8px;">⚠️</div>' +
            '<div style="font-size:22px;font-weight:900;color:var(--rose);letter-spacing:0.02em;margin-bottom:6px;">ANDA CURANG ' + esc(vo.strikes) + '/' + esc(vo.limit) + '</div>' +
            '<div style="font-size:14px;font-weight:800;color:var(--text);margin-bottom:14px;text-transform:uppercase;">' + esc(vo.alasan) + '</div>' +
            '<p style="font-size:12.5px;color:var(--text-muted);line-height:1.45;margin-bottom:18px;">Ujian Anda akan otomatis dikunci dan nilai didiskualifikasi jika batas peringatan terlampaui.</p>' +
            (vo.showFullscreenBtn ? '<button type="button" class="btn btn-primary btn-block btn-sm" data-action="uj-request-fs">Kembali ke Layar Penuh</button>' : '') +
          '</div></div>';
      }

      if (sess) {
        if (sess.status !== 'BERLANGSUNG') {
          var isLocked = sess.status === 'TERKUNCI_CURANG';
          return overlayHtml + '<div class="card" style="text-align:center;padding:24px 18px;"><h3 style="font-size:17px;font-weight:800;margin-bottom:8px;color:' + (isLocked ? 'var(--rose)' : 'var(--emerald)') + ';">' + (isLocked ? 'Sesi Ujian Dikunci' : 'Ujian Selesai') + '</h3>' +
            '<p style="font-size:13px;color:var(--text-muted);margin-bottom:10px;">' + esc(sess.resultMsg || '') + '</p>' +
            (sess.finalScore != null && sess.finalScore !== '-' ? '<div style="font-size:26px;font-weight:800;color:var(--primary);margin-bottom:14px;" class="tabular">Nilai: ' + esc(sess.finalScore) + '</div>' : '') +
            '<button type="button" class="btn btn-primary btn-sm" data-action="uj-runner-close">Kembali ke Daftar Ujian</button></div>';
        }

        var q = sess.soal[sess.index] || null, curAns = q ? (sess.jawaban[q.id] || '') : '', remMs = sess.deadlineMs - (Date.now() + sess.serverOffsetMs), optsHtml = '';
        if (q && String(q.tipe).toUpperCase() === 'PG') {
          var visualLetters = ['A', 'B', 'C', 'D', 'E'];
          var opsiList = Array.isArray(q.opsi) ? q.opsi : visualLetters.map(function (k) { return { key: k, text: q['opsi_' + k.toLowerCase()] }; }).filter(function (o) { return !!o.text; });
          optsHtml = opsiList.map(function (opt, idx) {
            var active = curAns === opt.key;
            return '<button type="button" class="btn btn-block ' + (active ? 'btn-primary' : 'btn-outline') + '" style="justify-content:flex-start;text-align:left;margin-bottom:8px;white-space:normal;line-height:1.45;" data-action="uj-ans-pick" data-qid="' + esc(q.id) + '" data-val="' + esc(opt.key) + '"><strong>' + (visualLetters[idx] || opt.key) + '.</strong>&nbsp;<span style="display:inline-block;" dir="auto">' + esc(opt.text) + '</span></button>';
          }).join('');
        } else if (q) {
          optsHtml = '<textarea class="input" id="ujEssayInp" data-qid="' + esc(q.id) + '" rows="5" placeholder="Ketik jawaban esai Anda...">' + esc(curAns) + '</textarea>';
        }

        // Palet Nomor Soal di Bagian Bawah
        var paletteHtml = '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">' +
          sess.soal.map(function (sq, sIdx) {
            var isAnswered = !!sess.jawaban[sq.id];
            var isCurrent = sIdx === sess.index;
            var cls = isAnswered ? 'btn-emerald' : 'btn-soft';
            return '<button type="button" class="btn btn-xs ' + cls + '" style="min-width:32px;height:32px;padding:0;' + (isCurrent ? 'outline:2px solid var(--primary);font-weight:900;' : '') + '" data-action="uj-jump-to" data-idx="' + sIdx + '">' + (sIdx + 1) + '</button>';
          }).join('') + '</div>';

        return overlayHtml + '<div style="display:flex;flex-direction:column;gap:10px;user-select:none;">' +
          '<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;"><div><div style="font-size:11px;color:var(--text-muted);">Sisa Waktu</div><div id="ujTimerVal" style="font-size:18px;font-weight:800;" class="tabular">' + esc(fmtRemain(remMs)) + '</div></div>' +
          '<div style="text-align:right;"><div style="font-size:11px;color:var(--text-muted);">Peringatan</div>' + badge(sess.strikes + ' / ' + sess.strikeLimit, sess.strikes > 0 ? 'b-rose' : 'b-emerald') + '</div></div>' +
          (q ? '<div class="card"><div style="font-size:11.5px;color:var(--text-muted);margin-bottom:6px;">Soal ' + (sess.index + 1) + ' / ' + sess.soal.length + ' &bull; ' + esc(q.tipe) + '</div>' +
            (q.gambar_url ? '<div style="margin-bottom:10px;"><img src="' + esc(q.gambar_url) + '" alt="Gambar Soal" style="max-width:100%;max-height:220px;border-radius:12px;border:1px solid var(--border);" /></div>' : '') +
            '<div style="font-size:15px;font-weight:600;line-height:1.6;margin-bottom:16px;white-space:pre-wrap;" dir="auto">' + esc(q.teks_soal) + '</div>' + optsHtml +
            '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:14px;"><button type="button" class="btn btn-outline btn-sm" data-action="uj-prev"' + (sess.index === 0 ? ' disabled' : '') + '>&larr; Sebelumnya</button>' +
            (sess.index < sess.soal.length - 1 ? '<button type="button" class="btn btn-primary btn-sm" data-action="uj-next">Berikutnya &rarr;</button>' : '<button type="button" class="btn btn-emerald btn-sm" data-action="uj-submit-ask">Kumpulkan</button>') + '</div>' +
            paletteHtml + '</div>' : '<div class="card">Tidak ada soal.</div>') +
          '</div>';
      }

      if (!us.loaded && !us.loading && !us.error) setTimeout(function () { loadExamData(state); }, 0);
      return '<div style="display:flex;flex-direction:column;gap:12px;"><div class="card"><h3 style="font-size:16px;font-weight:800;margin-bottom:4px;">Ujian &amp; Kuis Aktif</h3><p style="font-size:12px;color:var(--text-muted);">Jangan berpindah tab atau keluar layar penuh selama ujian.</p></div>' +
        (us.error ? alertBox('error', us.error) : '') +
        (us.schedules.length ? us.schedules.map(function (sc) {
          var closed = sc.status_sesi === 'SELESAI' || sc.status_sesi === 'TERKUNCI_CURANG';
          var nilaiTeks = sc.tampilkan_nilai ? (sc.nilai_akhir != null ? String(sc.nilai_akhir) : '-') : '-';
          return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:start;gap:8px;margin-bottom:8px;"><div><strong>' + esc(sc.judul || sc.ujian_id) + '</strong><div style="font-size:11.5px;color:var(--text-muted);" class="tabular">' + esc(sc.durasi_menit) + ' mnt &bull; Maks strike ' + esc(sc.batas_peringatan) + 'x</div></div>' +
            badge(closed ? sc.status_sesi : (sc.sudah_mulai ? 'DIBUKA' : 'MENUNGGU'), closed ? 'b-muted' : (sc.sudah_mulai ? 'b-emerald' : 'b-amber')) + '</div>' +
            (closed ? '<div style="font-size:13px;font-weight:800;color:var(--primary);margin-bottom:8px;" class="tabular">Nilai Akhir: ' + esc(nilaiTeks) + '</div>' : '') +
            '<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:10px;" class="tabular">' + esc(fmtWibRange(sc.mulai_pada, sc.selesai_pada)) + '</div>' +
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

  M._modals.uj_exam_del_confirm = function (m) {
    return modalShell('Hapus Paket Ujian',
      '<div style="text-align:center;padding:4px 0;">' +
        '<div style="font-size:14px;font-weight:800;margin-bottom:8px;">Hapus paket ujian ini?</div>' +
        '<div style="display:inline-flex;padding:5px 14px;border-radius:999px;background:var(--surface-soft);border:1px solid var(--border-strong);font-weight:700;font-size:13px;margin-bottom:12px;">' + esc(m.judul || '') + '</div>' +
        '<div style="text-align:left;padding:10px 12px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);font-size:12.5px;color:var(--text-sec);margin-bottom:16px;">Paket ujian dan seluruh jadwal terkait akan dinonaktifkan dari sistem.</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="modal-close">Batal</button>' +
          '<button type="button" class="btn btn-rose" data-action="uj-exam-del-exec" data-id="' + esc(m.id) + '">Ya, Hapus</button>' +
        '</div>' +
      '</div>', 'compact');
  };

  M._modals.uj_soal_form = function (m) {
    var qs = Array.isArray(m.questions) ? m.questions : [];
    return modalShell('Kelola Soal: ' + (m.judul || ''),
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
        '<span style="font-size:13px;font-weight:700;">Total Soal Aktif: <strong style="color:var(--primary);">' + qs.length + ' butir</strong></span>' +
        '<button type="button" class="btn btn-outline btn-xs" data-action="uj-download-template">📥 Unduh Template DOCX</button>' +
      '</div>' +

      // KOTAK 1: UNGGAH DOKUMEN WORD (.DOCX)
      '<div style="padding:14px;border-radius:14px;background:var(--surface-elev);border:1px solid var(--border);margin-bottom:14px;">' +
        '<label class="label" style="font-size:12.5px;">Unggah File Template Word (.docx)</label>' +
        '<input type="file" class="input" id="ujDocxFile" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '" accept=".docx" style="margin-bottom:6px;" />' +
        '<div id="ujDocxStatus" style="font-size:11.5px;color:var(--text-muted);">Pilih file DOCX untuk otomatis mengekstrak &amp; menyimpan seluruh soal ke daftar di bawah.</div>' +
      '</div>' +

      // KOTAK 2: DAFTAR SOAL AKTIF (BISA LANGSUNG DIKLIK UNTUK EDIT)
      '<div style="margin-bottom:16px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
          '<strong style="font-size:13.5px;">Daftar Soal Terdaftar (Klik Soal untuk Mengedit)</strong>' +
        '</div>' +
        (qs.length ? '<div style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto;padding-right:2px;">' +
          qs.map(function (q, i) {
            var snippet = esc(String(q.teks_soal || '').slice(0, 95)) + (String(q.teks_soal || '').length > 95 ? '...' : '');
            return '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--surface);cursor:pointer;transition:border-color 0.2s;" data-action="uj-soal-edit" data-id="' + esc(q.id) + '" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '" title="Klik untuk edit soal ini">' +
              '<div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">' +
                '<span class="badge b-primary" style="min-width:28px;justify-content:center;font-weight:800;">#' + (i + 1) + '</span>' +
                (q.gambar_url ? '<img src="' + esc(q.gambar_url) + '" style="width:34px;height:34px;object-fit:cover;border-radius:6px;border:1px solid var(--border);" />' : '') +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" dir="auto">' + snippet + '</div>' +
                  '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Kunci: <strong>' + esc(q.kunci_jawaban || '-') + '</strong> &bull; Bobot: ' + esc(q.bobot || 1) + ' &bull; ' + esc(q.tipe || 'PG') + '</div>' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:4px;flex-shrink:0;">' +
                '<button type="button" class="btn btn-soft btn-xs" data-action="uj-soal-edit" data-id="' + esc(q.id) + '" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">Edit</button>' +
                '<button type="button" class="btn btn-rose btn-xs" data-action="uj-soal-del" data-id="' + esc(q.id) + '" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">Hapus</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>' : '<div style="padding:16px;text-align:center;border:1px dashed var(--border-strong);border-radius:12px;color:var(--text-muted);font-size:12.5px;">Belum ada soal. Silakan unggah file Word di atas atau buat soal manual di bawah.</div>') +
      '</div>' +

      // KOTAK 3: FORM BUAT SOAL MANUAL LENGKAP
      '<div style="border-top:1px solid var(--border);padding-top:14px;">' +
        '<h4 style="font-size:14px;font-weight:800;margin-bottom:10px;color:var(--primary);">+ Buat Soal Manual</h4>' +
        '<form id="ujCreateManualSoalForm" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">' +
          '<div class="grid-2">' +
            '<div class="field"><label class="label">Tipe Soal</label><select class="input" name="tipe"><option value="PG">Pilihan Ganda (PG)</option><option value="ESAI">Esai</option></select></div>' +
            '<div class="field"><label class="label">Bobot Nilai</label><input class="input" type="number" name="bobot" min="1" value="1" required /></div>' +
          '</div>' +
          '<div class="field">' +
            '<label class="label">Teks Soal (Mendukung Teks Arab &amp; Rumus)</label>' +
            '<textarea class="input" name="teks_soal" rows="3" required placeholder="Tuliskan butir pertanyaan di sini..." dir="auto"></textarea>' +
          '</div>' +
          '<div class="field">' +
            '<label class="label">Upload Gambar Soal (Opsional, JPG/PNG)</label>' +
            '<input type="file" class="input" id="ujManualImgFile" accept="image/*" />' +
            '<input type="hidden" name="gambar_url" id="ujManualImgUrl" />' +
            '<div id="ujManualImgPreview" style="margin-top:6px;display:none;">' +
              '<img src="" style="max-height:90px;border-radius:8px;border:1px solid var(--border);vertical-align:middle;" /> ' +
              '<button type="button" class="btn btn-rose btn-xs" data-action="uj-clear-manual-img" style="margin-left:6px;">Hapus Gambar</button>' +
            '</div>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="field"><label class="label">Pilihan A</label><input class="input" name="opsi_a" required placeholder="Pilihan jawaban A" dir="auto" /></div>' +
            '<div class="field"><label class="label">Pilihan B</label><input class="input" name="opsi_b" required placeholder="Pilihan jawaban B" dir="auto" /></div>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="field"><label class="label">Pilihan C</label><input class="input" name="opsi_c" placeholder="Pilihan jawaban C" dir="auto" /></div>' +
            '<div class="field"><label class="label">Pilihan D</label><input class="input" name="opsi_d" placeholder="Pilihan jawaban D" dir="auto" /></div>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="field"><label class="label">Pilihan E (Opsional)</label><input class="input" name="opsi_e" placeholder="Pilihan jawaban E" dir="auto" /></div>' +
            '<div class="field"><label class="label">Kunci Jawaban</label><select class="input" name="kunci_jawaban"><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option><option value="E">E</option></select></div>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-block">+ Tambahkan Soal ke Bank Soal</button>' +
        '</form>' +
      '</div>', 'wide');
  };

  M._modals.uj_soal_edit_single = function (m) {
    var q = m.question || {};
    var hasImg = !!q.gambar_url;
    return modalShell('Edit Soal #' + (q.urutan || ''),
      '<form id="ujEditSingleSoalForm" data-id="' + esc(q.id) + '" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">' +
        '<div class="grid-2">' +
          '<div class="field"><label class="label">Tipe Soal</label><select class="input" name="tipe"><option value="PG"' + (q.tipe === 'PG' ? ' selected' : '') + '>Pilihan Ganda (PG)</option><option value="ESAI"' + (q.tipe === 'ESAI' ? ' selected' : '') + '>Esai</option></select></div>' +
          '<div class="field"><label class="label">Bobot Nilai</label><input class="input" type="number" name="bobot" min="1" value="' + esc(q.bobot || 1) + '" required /></div>' +
        '</div>' +
        '<div class="field">' +
          '<label class="label">Teks Soal (Mendukung Arab &amp; Rumus)</label>' +
          '<textarea class="input" name="teks_soal" rows="4" required dir="auto">' + esc(q.teks_soal || '') + '</textarea>' +
        '</div>' +
        '<div class="field">' +
          '<label class="label">Upload Gambar Soal (Opsional, JPG/PNG)</label>' +
          '<input type="file" class="input" id="ujEditImgFile" accept="image/*" />' +
          '<input type="hidden" name="gambar_url" id="ujEditImgUrl" value="' + esc(q.gambar_url || '') + '" />' +
          '<div id="ujEditImgPreview" style="margin-top:8px;' + (hasImg ? '' : 'display:none;') + '">' +
            '<img src="' + esc(q.gambar_url || '') + '" style="max-height:100px;border-radius:8px;border:1px solid var(--border);vertical-align:middle;" /> ' +
            '<button type="button" class="btn btn-rose btn-xs" data-action="uj-clear-edit-img" style="margin-left:6px;">Hapus Gambar</button>' +
          '</div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label class="label">Pilihan A</label><input class="input" name="opsi_a" value="' + esc(q.opsi_a || '') + '" dir="auto" /></div>' +
          '<div class="field"><label class="label">Pilihan B</label><input class="input" name="opsi_b" value="' + esc(q.opsi_b || '') + '" dir="auto" /></div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label class="label">Pilihan C</label><input class="input" name="opsi_c" value="' + esc(q.opsi_c || '') + '" dir="auto" /></div>' +
          '<div class="field"><label class="label">Pilihan D</label><input class="input" name="opsi_d" value="' + esc(q.opsi_d || '') + '" dir="auto" /></div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field"><label class="label">Pilihan E (Opsional)</label><input class="input" name="opsi_e" value="' + esc(q.opsi_e || '') + '" dir="auto" /></div>' +
          '<div class="field"><label class="label">Kunci Jawaban</label><select class="input" name="kunci_jawaban">' +
            ['A', 'B', 'C', 'D', 'E'].map(function (k) { return '<option value="' + k + '"' + (q.kunci_jawaban === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px;">' +
          '<button type="button" class="btn btn-outline" data-action="uj-back-to-soal-list" data-uid="' + esc(m.ujian_id) + '" data-judul="' + esc(m.judul) + '">Kembali</button>' +
          '<button type="submit" class="btn btn-primary">Simpan Perubahan Soal</button>' +
        '</div>' +
      '</form>', 'compact');
  };

  M._modals.uj_jadwal_form = function (m) {
    var kList = us.kelasList || [];
    var checkBoxesHtml = kList.length ? kList.map(function (k, idx) {
      return '<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface-elev);cursor:pointer;font-size:12.5px;font-weight:600;">' +
        '<input type="checkbox" name="kelas_ids" value="' + esc(k.id) + '"' + (idx === 0 ? ' checked' : '') + ' />' +
        '<span>' + esc(k.nama_kelas) + '</span>' +
      '</label>';
    }).join('') : '<input class="input" name="kelas_id" required placeholder="Contoh: KLS-7A" />';

    var nowLocal = toLocalInputVal();
    return modalShell('Jadwalkan Ujian: ' + (m.judul || ''), '<form id="ujJadwalForm" data-id="' + esc(m.ujian_id) + '">' +
      '<div class="field"><label class="label"><span>Pilih Kelas Target (Centang Banyak Kelas)</span>' + (kList.length > 1 ? '<button type="button" class="btn btn-soft btn-xs" data-action="uj-jadwal-toggle-all-kelas">Pilih Semua</button>' : '') + '</label>' +
        '<div id="ujModalKelasWrap" style="display:flex;flex-wrap:wrap;gap:6px;max-height:140px;overflow-y:auto;padding:4px 0;">' + checkBoxesHtml + '</div>' +
      '</div>' +
      '<div class="grid-2"><div class="field"><label class="label">Jenis Ujian</label><select class="input" name="jenis"><option value="REGULER">REGULER</option><option value="SUSULAN">SUSULAN</option></select></div><div class="field"><label class="label">PIN Ujian (min 4 karakter)</label><input class="input" name="pin_ujian" required minlength="4" /></div></div>' +
      '<div class="field"><label class="label">Target Siswa IDs (opsional, khusus SUSULAN)</label><input class="input" name="target_siswa_ids" placeholder="Kosongkan untuk seluruh kelas" /></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai (WIB)</label><input class="input" type="datetime-local" name="mulai_pada" required value="' + esc(nowLocal) + '" /></div><div class="field"><label class="label">Selesai (WIB)</label><input class="input" type="datetime-local" name="selesai_pada" required value="' + esc(nowLocal) + '" /></div></div>' +
      '<button type="submit" class="btn btn-emerald btn-block">Terbitkan Jadwal &amp; Kunci PIN</button></form>', 'compact');
  };

  M._modals.uj_jadwal_edit = function (m) {
    var sc = m.jadwal || {};
    var startLocal = toLocalInputVal(sc.mulai_pada);
    var endLocal = toLocalInputVal(sc.selesai_pada);
    return modalShell('Edit Jadwal Ujian', '<form id="ujJadwalEditForm" data-id="' + esc(sc.id) + '">' +
      '<div class="grid-2"><div class="field"><label class="label">Jenis</label><select class="input" name="jenis"><option value="REGULER"' + (sc.jenis === 'REGULER' ? ' selected' : '') + '>REGULER</option><option value="SUSULAN"' + (sc.jenis === 'SUSULAN' ? ' selected' : '') + '>SUSULAN</option></select></div><div class="field"><label class="label">Ganti PIN (Kosongkan jika tetap)</label><input class="input" name="pin_ujian" minlength="4" placeholder="Tetap seperti semula" /></div></div>' +
      '<div class="field"><label class="label">Target Siswa IDs (khusus SUSULAN)</label><input class="input" name="target_siswa_ids" value="' + esc(sc.target_siswa_ids || '') + '" /></div>' +
      '<div class="grid-2"><div class="field"><label class="label">Mulai (WIB)</label><input class="input" type="datetime-local" name="mulai_pada" required value="' + esc(startLocal) + '" /></div><div class="field"><label class="label">Selesai (WIB)</label><input class="input" type="datetime-local" name="selesai_pada" required value="' + esc(endLocal) + '" /></div></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Perubahan Jadwal</button></form>', 'compact');
  };

  M._modals.uj_jadwal_del_confirm = function (m) {
    return modalShell('Hapus Jadwal Ujian',
      '<div style="text-align:center;padding:4px 0;">' +
        '<div style="font-size:14px;font-weight:800;margin-bottom:8px;">Hapus jadwal ujian ini?</div>' +
        '<div style="display:inline-flex;padding:5px 14px;border-radius:999px;background:var(--surface-soft);border:1px solid var(--border-strong);font-weight:700;font-size:13px;margin-bottom:12px;">' + esc(m.judul || 'Jadwal') + '</div>' +
        '<div style="text-align:left;padding:10px 12px;border-radius:12px;background:var(--surface-elev);border:1px solid var(--border);font-size:12.5px;color:var(--text-sec);margin-bottom:16px;">Jadwal akan dihapus dan otomatis dibersihkan dari pemantau anti-curang.</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="modal-close">Batal</button>' +
          '<button type="button" class="btn btn-rose" data-action="uj-jadwal-del-exec" data-id="' + esc(m.id) + '">Ya, Hapus</button>' +
        '</div>' +
      '</div>', 'compact');
  };

  M._modals.uj_submit_confirm_modal = function () {
    return modalShell('Konfirmasi Kumpulkan Ujian',
      '<div style="text-align:center;padding:10px 4px;">' +
        '<div style="font-size:42px;margin-bottom:8px;">📝</div>' +
        '<div style="font-size:16px;font-weight:800;margin-bottom:8px;">Yakin ingin mengumpulkan ujian sekarang?</div>' +
        '<p style="font-size:13px;color:var(--text-muted);margin-bottom:18px;">Setelah dikumpulkan, jawaban tidak dapat diubah lagi.</p>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
          '<button type="button" class="btn btn-outline" data-action="uj-submit-modal-cancel">Batal</button>' +
          '<button type="button" class="btn btn-emerald" data-action="uj-submit-modal-go">Ya, Kumpulkan</button>' +
        '</div>' +
      '</div>', 'compact', true);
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

  document.addEventListener('change', function (e) {
    if (!e.target) return;
    var tid = e.target.id;

    // 1. Unggah Template DOCX (Otomatis Ekstrak & Langsung Simpan)
    if (tid === 'ujDocxFile') {
      var file = e.target.files && e.target.files[0];
      var statusEl = document.getElementById('ujDocxStatus');
      var uid = e.target.getAttribute('data-uid');
      var jdl = e.target.getAttribute('data-judul');
      if (!file || !statusEl || !uid) return;

      statusEl.innerHTML = 'Mengekstrak dan menyimpan soal ke database...';
      var reader = new FileReader();
      reader.onload = function (ev) {
        var buf = ev.target.result;
        var pPromise;
        if (window.mammoth && typeof window.mammoth.convertToHtml === 'function') {
          pPromise = window.mammoth.convertToHtml({ arrayBuffer: buf }).then(function (res) {
            return parseQuestionsFromTextOrHtml(res.value || '');
          });
        } else {
          pPromise = Promise.resolve(parseQuestionsFromTextOrHtml(new TextDecoder('utf-8').decode(buf)));
        }

        pPromise.then(function (qs) {
          if (!qs || !qs.length) {
            statusEl.innerHTML = '<span style="color:var(--rose);">Format soal tidak terbaca. Pastikan ada nomor urut (contoh: 1. Soal) dan KUNCI: A.</span>';
            return;
          }
          statusEl.innerHTML = 'Menyimpan ' + qs.length + ' soal...';
          examApi().saveExamQuestions({ ujian_id: uid, questions: qs }).then(function (r) {
            if (r && r.ok) {
              toast(qs.length + ' soal dari Word berhasil ditambahkan!');
              examApi().getExamQuestions(uid).then(function (qRes) {
                openModal({ kind: 'uj_soal_form', ujian_id: uid, judul: jdl, questions: (qRes && qRes.items) || [] });
              });
            } else {
              statusEl.innerHTML = '<span style="color:var(--rose);">Gagal menyimpan: ' + esc((r && r.message) || 'Error server') + '</span>';
            }
          });
        }).catch(function (err) {
          statusEl.innerHTML = '<span style="color:var(--rose);">Gagal membaca Word: ' + esc(err.message || err) + '</span>';
        });
      };
      reader.readAsArrayBuffer(file);
    }

    // 2. Unggah Gambar di Form Buat Soal Manual
    else if (tid === 'ujManualImgFile') {
      var mFile = e.target.files && e.target.files[0];
      if (!mFile) return;
      compressQuestionImage(mFile).then(function (b64) {
        var inpUrl = document.getElementById('ujManualImgUrl');
        var prevWrap = document.getElementById('ujManualImgPreview');
        if (inpUrl) inpUrl.value = b64;
        if (prevWrap) {
          var pImg = prevWrap.querySelector('img');
          if (pImg) pImg.src = b64;
          prevWrap.style.display = b64 ? 'block' : 'none';
        }
      });
    }

    // 3. Unggah Gambar di Form Edit Soal Single
    else if (tid === 'ujEditImgFile') {
      var eFile = e.target.files && e.target.files[0];
      if (!eFile) return;
      compressQuestionImage(eFile).then(function (b64) {
        var eInpUrl = document.getElementById('ujEditImgUrl');
        var ePrevWrap = document.getElementById('ujEditImgPreview');
        if (eInpUrl) eInpUrl.value = b64;
        if (ePrevWrap) {
          var epImg = ePrevWrap.querySelector('img');
          if (epImg) epImg.src = b64;
          ePrevWrap.style.display = b64 ? 'block' : 'none';
        }
      });
    }
  });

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
    } else if (act === 'uj-exam-del') {
      openModal({ kind: 'uj_exam_del_confirm', id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'uj-exam-del-exec') {
      var delUid = el.getAttribute('data-id');
      el.disabled = true; el.classList.add('is-loading');
      callExamAction('deleteExam', 'deleteExam', { ujian_id: delUid }).then(function (r) {
        el.disabled = false; el.classList.remove('is-loading');
        if (r && r.ok) {
          us.exams = us.exams.filter(function (x) { return x.id !== delUid; });
          us.schedules = us.schedules.filter(function (x) { return x.ujian_id !== delUid; });
          us.monitorItems = us.monitorItems.filter(function (x) { return x.ujian_id !== delUid; });
          toast(r.message || 'Paket ujian berhasil dihapus.');
          closeModal();
          loadExamData(state, true);
        } else {
          toast((r && r.message) || 'Gagal menghapus paket ujian.');
        }
      });
    } else if (act === 'uj-download-template') {
      downloadDocxTemplate();
    } else if (act === 'uj-soal-open') {
      var uid = el.getAttribute('data-id'), jdl = el.getAttribute('data-judul');
      api.getExamQuestions(uid).then(function (r) { openModal({ kind: 'uj_soal_form', ujian_id: uid, judul: jdl, questions: (r && r.items) || [] }); });
    } else if (act === 'uj-soal-edit') {
      var soId = el.getAttribute('data-id'), soUid = el.getAttribute('data-uid'), soJdl = el.getAttribute('data-judul');
      api.getExamQuestions(soUid).then(function (r) {
        var foundQ = (r && r.items ? r.items : []).filter(function (x) { return x.id === soId; })[0];
        if (foundQ) openModal({ kind: 'uj_soal_edit_single', ujian_id: soUid, judul: soJdl, question: foundQ });
      });
    } else if (act === 'uj-soal-del') {
      var suid = el.getAttribute('data-uid'), sjdl = el.getAttribute('data-judul');
      api.deleteExamQuestion(el.getAttribute('data-id')).then(function (r) {
        toast((r && r.message) || 'Soal dihapus.');
        api.getExamQuestions(suid).then(function (qRes) { openModal({ kind: 'uj_soal_form', ujian_id: suid, judul: sjdl, questions: (qRes && qRes.items) || [] }); });
      });
    } else if (act === 'uj-clear-manual-img') {
      var mInp = document.getElementById('ujManualImgUrl');
      var mFileInp = document.getElementById('ujManualImgFile');
      var mPrev = document.getElementById('ujManualImgPreview');
      if (mInp) mInp.value = '';
      if (mFileInp) mFileInp.value = '';
      if (mPrev) mPrev.style.display = 'none';
    } else if (act === 'uj-clear-edit-img') {
      var edInp = document.getElementById('ujEditImgUrl');
      var edFileInp = document.getElementById('ujEditImgFile');
      var edPrev = document.getElementById('ujEditImgPreview');
      if (edInp) edInp.value = '';
      if (edFileInp) edFileInp.value = '';
      if (edPrev) edPrev.style.display = 'none';
    } else if (act === 'uj-back-to-soal-list') {
      var bUid = el.getAttribute('data-uid'), bJdl = el.getAttribute('data-judul');
      api.getExamQuestions(bUid).then(function (qRes) {
        openModal({ kind: 'uj_soal_form', ujian_id: bUid, judul: bJdl, questions: (qRes && qRes.items) || [] });
      });
    } else if (act === 'uj-jadwal-new') openModal({ kind: 'uj_jadwal_form', ujian_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'uj-jadwal-edit') {
      var scId = el.getAttribute('data-id');
      var foundSc = us.schedules.filter(function (x) { return x.id === scId; })[0];
      if (foundSc) openModal({ kind: 'uj_jadwal_edit', jadwal: foundSc });
    } else if (act === 'uj-jadwal-del') {
      openModal({ kind: 'uj_jadwal_del_confirm', id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    } else if (act === 'uj-jadwal-del-exec') {
      var delJid = el.getAttribute('data-id');
      el.disabled = true; el.classList.add('is-loading');
      callExamAction('deleteExamSchedule', 'deleteExamSchedule', { jadwal_id: delJid }).then(function (r) {
        el.disabled = false; el.classList.remove('is-loading');
        if (r && r.ok) {
          us.schedules = us.schedules.filter(function (x) { return x.id !== delJid; });
          us.monitorItems = us.monitorItems.filter(function (x) { return x.jadwal_id !== delJid; });
          if (us.monitorJadwalId === delJid) us.monitorJadwalId = us.schedules.length ? us.schedules[0].id : '';
          toast(r.message || 'Jadwal berhasil dihapus.');
          closeModal();
          loadExamData(state, true);
        } else {
          toast((r && r.message) || 'Gagal menghapus jadwal.');
        }
      });
    } else if (act === 'uj-jadwal-toggle-all-kelas') {
      var kWrap = document.getElementById('ujModalKelasWrap');
      if (kWrap) {
        var boxes = kWrap.querySelectorAll('input[name="kelas_ids"]');
        var allChecked = boxes.length > 0 && Array.prototype.every.call(boxes, function (b) { return b.checked; });
        Array.prototype.forEach.call(boxes, function (b) { b.checked = !allChecked; });
        el.textContent = allChecked ? 'Pilih Semua' : 'Batal Semua';
      }
    } else if (act === 'uj-mon-open') { us.monitorJadwalId = el.getAttribute('data-id') || ''; us.subTab = 'monitor'; loadMonitor(us.monitorJadwalId); }
    else if (act === 'uj-mon-refresh') { var sel = document.getElementById('ujMonJadwal'); if (sel) us.monitorJadwalId = sel.value; loadMonitor(us.monitorJadwalId); }
    else if (act === 'uj-grade-open') openModal({ kind: 'uj_grade_form', sesi_id: el.getAttribute('data-id'), nama: el.getAttribute('data-nama'), nilai_esai: el.getAttribute('data-esai') });
    else if (act === 'uj-unlock') {
      api.unlockExamSession(el.getAttribute('data-id'), '').then(function (r) { toast((r && r.message) || 'Selesai.'); if (r && r.ok) loadMonitor(us.monitorJadwalId); });
    } else if (act === 'uj-start-open') openModal({ kind: 'uj_start_pin', jadwal_id: el.getAttribute('data-id'), judul: el.getAttribute('data-judul') });
    else if (act === 'uj-request-fs') {
      try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); } catch (e) {}
      us.violationOverlay = null; rerender(true);
    } else if (act === 'uj-ans-pick' && us.session) {
      us.session.jawaban[el.getAttribute('data-qid')] = el.getAttribute('data-val');
      setLocalAnswers(us.session.sesi_id, us.session.jawaban);
      rerender(true);
    } else if (act === 'uj-jump-to' && us.session) {
      us.session.index = Math.max(0, Math.min(us.session.soal.length - 1, Number(el.getAttribute('data-idx')) || 0));
      rerender(true);
    } else if (act === 'uj-prev' && us.session && us.session.index > 0) { us.session.index--; rerender(true); }
    else if (act === 'uj-next' && us.session && us.session.index < us.session.soal.length - 1) { us.session.index++; rerender(true); }
    else if (act === 'uj-submit-ask' && us.session) { openModal({ kind: 'uj_submit_confirm_modal' }); }
    else if (act === 'uj-submit-modal-cancel') { closeModal(); }
    else if (act === 'uj-submit-modal-go') { closeModal(); submitActiveExam(); }
    else if (act === 'uj-runner-close') { us.session = null; loadExamData(state); }
  };

  var prevInput = M._handleInput;
  M._handleInput = function (t, s, A) {
    if (t && t.id === 'ujEssayInp' && us.session) {
      us.session.jawaban[t.getAttribute('data-qid')] = t.value;
      setLocalAnswers(us.session.sesi_id, us.session.jawaban);
      return;
    }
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
    } // 1. Submit Form Tambah Soal Manual
    else if (fid === 'ujCreateManualSoalForm') {
      var mUid = form.getAttribute('data-uid');
      var mJdl = form.getAttribute('data-judul');
      var qItem = {
        tipe: String(fd.get('tipe') || 'PG'),
        bobot: Number(fd.get('bobot')) || 1,
        teks_soal: String(fd.get('teks_soal') || '').trim(),
        gambar_url: String(fd.get('gambar_url') || '').trim(),
        opsi_a: String(fd.get('opsi_a') || '').trim(),
        opsi_b: String(fd.get('opsi_b') || '').trim(),
        opsi_c: String(fd.get('opsi_c') || '').trim(),
        opsi_d: String(fd.get('opsi_d') || '').trim(),
        opsi_e: String(fd.get('opsi_e') || '').trim(),
        kunci_jawaban: String(fd.get('kunci_jawaban') || 'A').toUpperCase()
      };

      if (!qItem.teks_soal) {
        done();
        return toast('Teks pertanyaan wajib diisi.');
      }

      api.saveExamQuestions({ ujian_id: mUid, questions: [qItem] }).then(function (r) {
        done();
        if (r && r.ok) {
          toast('Soal berhasil ditambahkan ke Bank Soal!');
          api.getExamQuestions(mUid).then(function (qRes) {
            openModal({ kind: 'uj_soal_form', ujian_id: mUid, judul: mJdl, questions: (qRes && qRes.items) || [] });
          });
        } else {
          toast((r && r.message) || 'Gagal menambahkan soal.');
        }
      });
    }

    // 2. Submit Form Edit Soal Single
    else if (fid === 'ujEditSingleSoalForm') {
      var qPayload = {
        soal_id: form.getAttribute('data-id'),
        tipe: String(fd.get('tipe') || 'PG'),
        bobot: Number(fd.get('bobot')) || 1,
        teks_soal: String(fd.get('teks_soal') || '').trim(),
        gambar_url: String(fd.get('gambar_url') || '').trim(),
        opsi_a: String(fd.get('opsi_a') || '').trim(),
        opsi_b: String(fd.get('opsi_b') || '').trim(),
        opsi_c: String(fd.get('opsi_c') || '').trim(),
        opsi_d: String(fd.get('opsi_d') || '').trim(),
        opsi_e: String(fd.get('opsi_e') || '').trim(),
        kunci_jawaban: String(fd.get('kunci_jawaban') || 'A').trim().toUpperCase()
      };
      var sUid = form.getAttribute('data-uid'), sJdl = form.getAttribute('data-judul');
      api.updateExamQuestion(qPayload).then(function (r) {
        done();
        toast((r && r.message) || 'Soal diperbarui.');
        if (r && r.ok) {
          api.getExamQuestions(sUid).then(function (qRes) {
            openModal({ kind: 'uj_soal_form', ujian_id: sUid, judul: sJdl, questions: (qRes && qRes.items) || [] });
          });
        }
      });
    } else if (fid === 'ujJadwalForm') {
      var checkedKelasIds = Array.prototype.slice.call(form.querySelectorAll('input[name="kelas_ids"]:checked')).map(function (c) { return c.value; });
      if (!checkedKelasIds.length && fd.get('kelas_id')) checkedKelasIds.push(String(fd.get('kelas_id')).trim());
      if (!checkedKelasIds.length) { done(); return toast('Pilih minimal 1 kelas target.'); }

      api.createExamSchedule({
        ujian_id: form.getAttribute('data-id'),
        kelas_ids: checkedKelasIds,
        jenis: String(fd.get('jenis') || 'REGULER'),
        target_siswa_ids: String(fd.get('target_siswa_ids') || '').trim(),
        pin_ujian: String(fd.get('pin_ujian') || '').trim(),
        mulai_pada: String(fd.get('mulai_pada') || '') + ':00+07:00',
        selesai_pada: String(fd.get('selesai_pada') || '') + ':00+07:00'
      }).then(function (r) {
        done();
        if (r && r.ok) { loadExamData(state); openModal({ kind: 'uj_unlock_show', kode_unlock_guru: r.kode_unlock_guru }); }
        else toast((r && r.message) || 'Gagal.');
      });
    } else if (fid === 'ujJadwalEditForm') {
      api.updateExamSchedule({
        jadwal_id: form.getAttribute('data-id'),
        jenis: String(fd.get('jenis') || 'REGULER'),
        pin_ujian: String(fd.get('pin_ujian') || '').trim(),
        target_siswa_ids: String(fd.get('target_siswa_ids') || '').trim(),
        mulai_pada: String(fd.get('mulai_pada') || '') + ':00+07:00',
        selesai_pada: String(fd.get('selesai_pada') || '') + ':00+07:00'
      }).then(function (r) {
        done(); toast((r && r.message) || 'Jadwal diperbarui.');
        if (r && r.ok) { closeModal(); loadExamData(state); }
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
        var localAns = getLocalAnswers(r.sesi_id);
        var mergedAns = Object.assign({}, r.jawaban || {}, localAns);
        setLocalAnswers(r.sesi_id, mergedAns);

        us.session = {
          sesi_id: r.sesi_id, judul: judul, soal: r.soal || [],
          jawaban: mergedAns, index: 0,
          deadlineMs: new Date(r.wajib_selesai_pada).getTime(),
          serverOffsetMs: isNaN(sNow) ? 0 : (sNow - Date.now()),
          strikes: Number(r.jumlah_peringatan || 0),
          strikeLimit: Number(r.batas_peringatan || 3),
          status: 'BERLANGSUNG', resultMsg: '', finalScore: null
        };
        state.examLock = true;
        try { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); } catch (e) {}
        startRunnerTimer(); rerender(true);
      });
    }
  };
})();
