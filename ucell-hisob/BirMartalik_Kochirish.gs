/**
 * BIR MARTALIK KO'CHIRISH — eski Excel'dagi "Noyabr uchun" varag'idan raqamlar va xodimlarni Raqamlar'ga o'tkazish
 * ------------------------------------------------------------------------------------------------------------
 * 1. Bu faylni Apps Script'ga ALOHIDA fayl qilib qo'ying (UcellHisob.gs yonida), saqlang.
 * 2. Jadvalni yangilang (F5): menyuda "📥 Noyabr ro'yxatini ko'chirish (bir martalik)" paydo bo'ladi.
 * 3. Excel faylni tanlang → raqamlar egalari, tariflari, sanalari bilan Raqamlar varag'iga yoziladi.
 * 4. Tekshirib bo'lgach — BU FAYLNI O'CHIRING (menyudagi tugma ham yo'qoladi).
 *
 * Izohlardan avtomatik olinadi:
 *   "15,10,2026 yildan o'chirildi", "09,11,2026 dan to'xtatildi", "27,11,2026 nomiga o'tirildi" → O'chirilgan sana
 *   "24.09.2026 yangi ulandi"                                                             → Faollashtirilgan sana
 *   "USHLANMASIN", "ushlamaslik kerak"                                                     → Ushlanmasin ✓
 *   Noyabrda 0 + "O'CHIRILGAN" → O'chirilgan sana = oldingi oyning oxirgi kuni (taxminiy, izohda yoziladi)
 *   Noyabrda 0, izohsiz        → Ushlanmasin ✓ (izohda "tekshiring")
 * Izohi bor yoki tekshirish kerak bo'lgan qatorlar sariq rangda bo'ladi.
 */

var KOCHIRISH_VARAQ = 'Noyabr uchun'; // Excel'dagi varaq nomi
var KOCHIRISH_OY = '2026-11';          // shu varaq qaysi oy uchun (YYYY-MM)

// Excel'dagi tarif nomlari → Tariflar varag'idagi nomlar (narx topish uchun)
var TARIF_SINONIM = {
  'MAQSAD PO PRO': 'Maqsad Pro PO', 'BIZNES OVOZI': 'Voice of Business', 'МАКСАД 50 PO': 'Maqsad 50',
  'MAQSAD 50 PO': 'Maqsad 50'
};

function noyabrKochirishOynasi() {
  var html = HtmlService.createHtmlOutput(
    '<style>body{font-family:Arial;font-size:13px}button{margin-top:14px;padding:8px 16px;background:#1f4e79;color:#fff;border:0;border-radius:4px}' +
    '#x{margin-top:10px;white-space:pre-wrap}</style>' +
    '<p>Eski Excel faylni tanlang. Undagi <b>"' + KOCHIRISH_VARAQ + '"</b> varag\'idan raqamlar, egalari, tariflari va izohlardagi sanalar ' +
    '<b>Raqamlar</b> varag\'iga ko\'chiriladi. Bazada bor raqamlar takrorlanmaydi.</p>' +
    '<input type="file" id="f" accept=".xlsx,.xls"><br><button id="b" onclick="yukla()">Ko\'chirish</button><div id="x"></div>' +
    '<script>function yukla(){var f=document.getElementById("f").files[0];if(!f){document.getElementById("x").innerText="Fayl tanlanmagan";return}' +
    'document.getElementById("b").disabled=true;document.getElementById("x").innerText="Ko\'chirilmoqda... (1-2 daqiqa)";' +
    'var r=new FileReader();r.onload=function(){google.script.run.withSuccessHandler(function(m){document.getElementById("x").innerText=m})' +
    '.withFailureHandler(function(e){document.getElementById("x").innerText="❌ "+e.message;document.getElementById("b").disabled=false})' +
    '.noyabrKochirish(f.name,r.result.split(",")[1])};r.readAsDataURL(f)}</script>').setWidth(480).setHeight(330);
  SpreadsheetApp.getUi().showModalDialog(html, '📥 Noyabr ro\'yxatini ko\'chirish');
}

function noyabrKochirish(nom, b64) {
  var ss = SpreadsheetApp.getActive();
  var mime = /\.xls$/i.test(nom) ? 'application/vnd.ms-excel' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var xlsx = DriveApp.createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, nom));
  var gid = null;
  try {
    gid = excelniOgir_(xlsx.getId(), nom);
    var src = SpreadsheetApp.openById(gid);
    var sh = src.getSheetByName(KOCHIRISH_VARAQ);
    if (!sh) throw new Error('"' + KOCHIRISH_VARAQ + '" varag\'i topilmadi. Fayldagi varaqlar: ' +
      src.getSheets().map(function (s) { return s.getName(); }).join(', '));
    var res = noyabrQatorlari(sh.getDataRange().getValues(), tariflarXaritasi_(ss), KOCHIRISH_OY);

    var num = ss.getSheetByName(SH.NUM);
    var bor = {};
    var oxir = oxirgiRaqamQatori_(num);
    if (oxir >= 2) num.getRange(2, C.RAQAM, oxir - 1, 1).getValues().forEach(function (r) { var k = raqamNorm(r[0]); if (k) bor[k] = true; });
    var yangi = [], sariq = [], takror = 0;
    res.qatorlar.forEach(function (q, i) {
      if (bor[q[C.RAQAM - 1]]) { takror++; return; }
      bor[q[C.RAQAM - 1]] = true;
      if (res.sariq[i]) sariq.push(yangi.length);
      yangi.push(q);
    });
    if (yangi.length) {
      var start = oxir + 1;
      num.getRange(start, C.RAQAM, yangi.length, 1).setNumberFormat('@');
      num.getRange(start, 1, yangi.length, NUM_HEADERS.length).setValues(yangi);
      num.getRange(start, C.USHLANMASIN, yangi.length, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
      num.getRange(start, C.SUMMA, yangi.length, 1).setNumberFormat(PUL_FORMAT);
      num.getRange(start, C.FAOL, yangi.length, 3).setNumberFormat(SANA_FORMAT);
      sariq.forEach(function (i) { num.getRange(start + i, C.IZOH).setBackground('#fff2cc'); });
    }
    ogohlantirishniYangilash_(ss);
    return '✅ Ko\'chirildi: ' + yangi.length + ' ta raqam (' + res.xodimlar + ' ta xodim)' +
      (takror ? '\n' + takror + ' tasi bazada allaqachon bor edi — o\'tkazib yuborildi' : '') +
      '\n\nIzohlardan olindi:\n• O\'chirilgan sana: ' + res.soni.ochir + ' ta' + (res.soni.taxminiy ? ' (' + res.soni.taxminiy + ' tasi taxminiy)' : '') +
      '\n• Faollashtirilgan sana: ' + res.soni.faol + ' ta\n• Ushlanmasin ✓: ' + res.soni.ush + ' ta' +
      '\n• Tekshirish kerak (sariq): ' + sariq.length + ' ta' +
      (res.narxsiz.length ? '\n\n⚠️ Tariflar\'da narxi yo\'q tariflar (summa Noyabr ustunidan olindi): ' + res.narxsiz.join(', ') : '') +
      '\n\nKeyingi qadam: 🔔 → Qayta tekshirish. So\'ng bu ko\'chirish faylini Apps Script\'dan o\'chiring.';
  } finally {
    // vaqtinchalik fayllar savatga
    try { xlsx.setTrashed(true); } catch (e) {}
    try { if (gid) DriveApp.getFileById(gid).setTrashed(true); } catch (e) {}
  }
}

/**
 * "Noyabr uchun" varag'i qiymatlari → Raqamlar qatorlari (sof funksiya, test qilinadi).
 * narxlar: {TARIF_KALIT: narx}; oy: varaq qaysi oy uchun ('YYYY-MM')
 */
function noyabrQatorlari(v, narxlar, oy) {
  var hR = -1, cN = -1, cT = -1, cF = -1, cS = -1;
  for (var r = 0; r < Math.min(v.length, 5) && hR < 0; r++) {
    for (var c = 0; c < v[r].length; c++) {
      var h = String(v[r][c]).trim();
      if (/^(nomer|raqam|номер)/i.test(h)) { hR = r; cN = c; }
    }
  }
  if (hR < 0) throw new Error('"Nomer" ustuni topilmadi');
  v[hR].forEach(function (x, c) {
    var h = String(x).trim();
    if (/^tarif/i.test(h) && cT < 0) cT = c;
    else if (/^(fio|ф\.?и\.?о)/i.test(h) && cF < 0) cF = c;
    else if (cS < 0 && h && !/faktur/i.test(h) && c > Math.max(cN, cT, cF) && cT >= 0 && cF >= 0) cS = c; // "Noyabr" (summa)
  });
  var y = Number(oy.slice(0, 4)), m = Number(oy.slice(5, 7)) - 1;
  var oldingiOxiri = new Date(y, m, 0);
  var out = [], sariq = [], narxsiz = [], fiolar = {};
  var soni = { ochir: 0, faol: 0, ush: 0, taxminiy: 0 };
  function sana(dd, mm, yy) { return new Date(Number(yy), Number(mm) - 1, Number(dd)); }
  for (var i = hR + 1; i < v.length; i++) {
    var row = v[i];
    var raqam = raqamNorm(row[cN]);
    if (!raqam) continue;
    var tarif = cT >= 0 ? String(row[cT]).trim() : '';
    var fio = cF >= 0 ? String(row[cF]).trim() : '';
    var nov = cS >= 0 && row[cS] !== '' && row[cS] !== null ? Number(row[cS]) : null;
    // izoh: summa ustunidan keyingi barcha matnli kataklar (0 dan boshqa)
    var izohlar = [];
    for (var c2 = Math.max(cS, cF, cT) + 1; c2 < row.length; c2++) {
      var z = row[c2];
      if (z !== '' && z !== null && z !== 0 && !(z instanceof Date) && isNaN(Number(z))) izohlar.push(String(z).trim());
    }
    var izoh = izohlar.join('; ');
    var up = izoh.toUpperCase().replace(/[`‘’ʻʼ]/g, "'");

    var kalit = tarifKalit(TARIF_SINONIM[tarifKalit(tarif)] || tarif);
    var narx = narxlar[kalit];
    var summa = narx !== undefined ? narx : (nov !== null ? nov : '');
    if (narx === undefined && tarif && narxsiz.indexOf(tarif) < 0) narxsiz.push(tarif);

    var faol = '', ochir = '', ush = false, qoshIzoh = [], belgi = !!izoh;
    var mF = up.match(/(\d{1,2})[.,](\d{1,2})[.,](\d{4})[^;]*YANGI ULANDI/);
    if (mF) { faol = sana(mF[1], mF[2], mF[3]); soni.faol++; }
    var re = /(\d{1,2})[.,](\d{1,2})[.,](\d{4})\s*(?:YIL\w*\s*)?(?:DAN\s*)?(?:O'?CHI|OCHI|TOXTAT|TO'XTAT|NOMER O'?CHI|NOMIGA O'?TIRILDI)/g, mO;
    while ((mO = re.exec(up))) ochir = sana(mO[1], mO[2], mO[3]);
    if (/USHLANMASIN|USHLAMASLIK/.test(up)) ush = true;
    if (nov === 0) {
      belgi = true;
      if (/O'?CHIRILGAN/.test(up) && !ochir) { ochir = oldingiOxiri; soni.taxminiy++; qoshIzoh.push('o\'chirilgan sana taxminiy (' + oyNomi(oy) + 'da 0 edi)'); }
      else if (!ochir) { ush = true; qoshIzoh.push(oyNomi(oy) + 'da 0 edi — tekshiring'); }
    }
    if (ochir) soni.ochir++;
    if (ush) soni.ush++;
    if (narx !== undefined && nov !== null && nov !== 0 && Math.abs(nov - narx) >= 1) qoshIzoh.push(oyNomi(oy) + 'da ushlangan: ' + nov);
    if (narx === undefined && tarif) { qoshIzoh.push('tarif narxi Tariflar\'da yo\'q — summa ' + oyNomi(oy) + ' ustunidan'); belgi = true; }

    var q = new Array(NUM_HEADERS.length).fill('');
    q[C.RAQAM - 1] = raqam; q[C.FIO - 1] = fio; q[C.TARIF - 1] = tarif; q[C.SUMMA - 1] = summa;
    q[C.FAOL - 1] = faol; q[C.OCHIR - 1] = ochir; q[C.USHLANMASIN - 1] = ush; q[C.ISTISNO - 1] = false;
    q[C.BAZADA - 1] = fio ? '' : EGASI_YOQ;
    q[C.IZOH - 1] = [izoh].concat(qoshIzoh).filter(String).join(' | ');
    out.push(q); sariq.push(belgi);
    if (fio) fiolar[ismKalit(fio)] = true;
  }
  return { qatorlar: out, sariq: sariq, soni: soni, narxsiz: narxsiz, xodimlar: Object.keys(fiolar).length };
}

if (typeof module !== 'undefined') module.exports.noyabrQatorlari = noyabrQatorlari;
