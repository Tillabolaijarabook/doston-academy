/**
 * UCELL KORPORATIV RAQAMLAR — OYLIK USHLANMA HISOBI
 * ------------------------------------------------
 * Varaqlar:
 *   🔔 Ogohlantirishlar — bo'shagan (bazada yo'q) xodimlarning hali faol raqamlari
 *   Raqamlar            — asosiy baza: raqam, egasi, tarif, sanalar
 *   Tarif tarixi        — tarif summasi o'zgargan sanalar (kun bo'yicha hisob uchun)
 *   Tariflar            — tarif nomi → oylik narx (yangi raqam qo'shilganda summa avtomatik)
 *   Fakturalar          — Ucell fakturalari havolalari
 *   Xodimlar bazasi     — ishchilar / o'qituvchilar ro'yxatlari havolalari
 *   Ushlanma YYYY-MM    — xodimlar bo'yicha yakuniy ushlanma (skript yaratadi)
 *   Tafsilot YYYY-MM    — raqamlar bo'yicha tafsilot va tekshiruv (skript yaratadi)
 *
 * Hisob qoidasi (M oy uchun):
 *   Ushlanma = M oyning bazaviy to'lovi + (M-1 oy fakturasidagi ИТОГО − M-1 oy bazaviy to'lovi)
 *   - Yangi ulangan raqam: ulangan oyida kun bo'yicha (ulangan kundan oy oxirigacha).
 *   - Tarif o'zgarsa: o'zgargan kungacha eski summa, o'zgargan kundan yangi summa, kun bo'yicha.
 *   - O'chirilgan oyida: to'liq oy olinadi. Keyingi oydan bazaviy to'lov yo'q.
 *   - Chegirma (Скидки) hisobga olinmaydi — faqat to'liq summa.
 *   - Qo'shimcha manfiy chiqsa 0 deb olinadi.
 */

// ====================== SOZLAMALAR ======================
var SH = {
  BELL: '🔔 Ogohlantirishlar',
  NUM: 'Raqamlar',
  HIST: 'Tarif tarixi',
  TARIFF: 'Tariflar',
  INV: 'Fakturalar',
  BASE: 'Xodimlar bazasi'
};

// Raqamlar varag'i ustunlari (1 dan boshlab)
var C = {
  RAQAM: 1,       // A
  FIO: 2,         // B
  TARIF: 3,       // C
  SUMMA: 4,       // D  oylik to'lov (hozirgi)
  FAOL: 5,        // E  faollashtirilgan sana
  OCHIR: 6,       // F  o'chirilgan sana
  BOSH: 7,        // G  xodim bo'shagan sana
  USHLANMASIN: 8, // H  ✓ bo'lsa ushlanmaydi
  ISTISNO: 9,     // I  ✓ bo'lsa xodimlar bazasida tekshirilmaydi
  BAZADA: 10,     // J  skript yozadi: "Bor" / "Bazada yo'q"
  QOSHIMCHA: 11,  // K  skript yozadi: oxirgi faktura bo'yicha qo'shimcha
  IZOH: 12,       // L
  JSHSHIR: 13     // M  skript yozadi (bazadan topilganda)
};
var NUM_HEADERS = ['Raqam', 'FIO (egasi)', 'Tarif', "Oylik to'lov", 'Faollashtirilgan sana',
  "O'chirilgan sana", "Bo'shagan sana", 'Ushlanmasin', 'Bazada tekshirilmasin',
  'Xodimlar bazasida', "Oxirgi qo'shimcha", 'Izoh', 'JSHSHIR'];
var HIST_HEADERS = ['Raqam', "O'zgargan sana", 'Eski tarif', "Eski summa", 'Yangi tarif', 'Yangi summa', 'Kiritilgan', 'Izoh'];
var INV_HEADERS = ['Faktura havolasi', 'Hisob davri', 'Raqamlar soni', 'Jami ИТОГО', 'Holat'];
var BASE_HEADERS = ['Baza nomi', 'Havola (Google Sheets)', 'Holat'];

var BAZADA_YOQ = "Bazada yo'q";
var BAZADA_BOR = 'Bor';
var EGASI_YOQ = 'Egasi aniqlanmagan';
var OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
var TZ = 'Asia/Tashkent';
var PUL_FORMAT = '#,##0.00';
var SANA_FORMAT = 'dd.mm.yyyy';

// ====================== MENYU ======================
function onOpen() {
  var ui = SpreadsheetApp.getUi();
  var n = 0;
  try {
    var bell = SpreadsheetApp.getActive().getSheetByName(SH.BELL);
    if (bell) n = Number(bell.getRange('B2').getValue()) || 0;
  } catch (e) {}

  ui.createMenu('📱 Ucell hisob')
    .addItem('💰 Oylik ushlanmani hisoblash', 'ushlanmaniHisoblash')
    .addItem('📄 Fakturalarni tekshirish (havolalarni o\'qish)', 'fakturalarniTekshirish')
    .addSeparator()
    .addItem('✏️ Tarifni o\'zgartirish', 'tarifOzgartirishOynasi')
    .addItem('➕ Yangi raqam qo\'shish', 'yangiRaqamOynasi')
    .addSeparator()
    .addItem('👥 Xodimlar bazasini tekshirish', 'bazaniTekshirish')
    .addItem('📥 Raqamlarni import qilish (boshqa fayldan)', 'raqamlarniImport')
    .addSeparator()
    .addItem('🧩 O\'rnatish (yangi jadval)', 'ornatish')
    .addItem('⚙️ Formatlarni qayta sozlash', 'sozlash')
    .addToUi();

  ui.createMenu(n > 0 ? ('🔔 Bo\'shaganlar: ' + n) : '🔔')
    .addItem(n > 0 ? (n + ' ta raqam egasi bazada yo\'q — ko\'rish') : 'Ogohlantirish yo\'q', 'ogohlantirishlarniOchish')
    .addItem('Qayta tekshirish', 'bazaniTekshirish')
    .addToUi();
}

function ogohlantirishlarniOchish() {
  var sh = SpreadsheetApp.getActive().getSheetByName(SH.BELL);
  if (sh) SpreadsheetApp.getActive().setActiveSheet(sh);
}

// ====================== SOZLASH ======================
function sozlash() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  if (Session.getScriptTimeZone() !== TZ) {
    SpreadsheetApp.getUi().alert('Diqqat: skript vaqt zonasi ' + Session.getScriptTimeZone() + '.\n' +
      'Apps Script → ⚙️ Loyiha sozlamalari → Vaqt zonasi: (GMT+05:00) Tashkent qilib qo\'ying, aks holda sanalar 1 kunga siljishi mumkin.');
  }

  // Raqamlar
  var num = varaqOlish_(ss, SH.NUM, NUM_HEADERS);
  var maxR = Math.max(num.getMaxRows(), 1000);
  if (num.getMaxRows() < maxR) num.insertRowsAfter(num.getMaxRows(), maxR - num.getMaxRows());
  num.getRange(2, C.RAQAM, maxR - 1, 1).setNumberFormat('@');
  num.getRange(2, C.SUMMA, maxR - 1, 1).setNumberFormat(PUL_FORMAT);
  num.getRange(2, C.QOSHIMCHA, maxR - 1, 1).setNumberFormat(PUL_FORMAT);
  num.getRange(2, C.FAOL, maxR - 1, 3).setNumberFormat(SANA_FORMAT)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false)
      .setHelpText('Sana kiriting: kk.oo.yyyy').build());
  // Belgilash kataklari faqat validatsiya sifatida (bo'sh qatorlarga FALSE yozilmaydi — oxirgi qator buzilmaydi)
  num.getRange(2, C.USHLANMASIN, maxR - 1, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  num.getRange(2, C.TARIF, maxR - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(ss.getRange("'" + SH.TARIFF + "'!A2:A"), true)
      .setAllowInvalid(true).build());
  num.setColumnWidth(C.RAQAM, 120); num.setColumnWidth(C.FIO, 300); num.setColumnWidth(C.TARIF, 150);
  num.setColumnWidth(C.IZOH, 320);
  var all = num.getRange(2, 1, maxR - 1, NUM_HEADERS.length);
  num.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=LEN($F2)>0')
      .setBackground('#e0e0e0').setFontColor('#777777').setRanges([all]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(BAZADA_YOQ)
      .setBackground('#f8d7da').setFontColor('#c00000').setRanges([num.getRange(2, C.BAZADA, maxR - 1, 1)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith("Bo'shagan")
      .setBackground('#f8d7da').setFontColor('#c00000').setRanges([num.getRange(2, C.BAZADA, maxR - 1, 1)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$H2')
      .setBackground('#fff3cd').setRanges([all]).build()
  ]);
  if (!num.getFilter()) num.getRange(1, 1, num.getLastRow(), NUM_HEADERS.length).createFilter();

  // Tarif tarixi
  var hist = varaqOlish_(ss, SH.HIST, HIST_HEADERS);
  hist.getRange('A2:A').setNumberFormat('@');
  hist.getRange('B2:B').setNumberFormat(SANA_FORMAT);
  hist.getRange('D2:D').setNumberFormat(PUL_FORMAT);
  hist.getRange('F2:F').setNumberFormat(PUL_FORMAT);
  hist.getRange('G2:G').setNumberFormat('dd.mm.yyyy hh:mm');

  // Tariflar
  var tar = varaqOlish_(ss, SH.TARIFF, ['Tarif', 'Oylik narx']);
  tar.getRange('B2:B').setNumberFormat(PUL_FORMAT);

  // Fakturalar
  var inv = varaqOlish_(ss, SH.INV, INV_HEADERS);
  inv.setColumnWidth(1, 420); inv.setColumnWidth(5, 380);
  inv.getRange('D2:D').setNumberFormat(PUL_FORMAT);

  // Xodimlar bazasi
  var base = varaqOlish_(ss, SH.BASE, BASE_HEADERS);
  base.setColumnWidth(1, 260); base.setColumnWidth(2, 420); base.setColumnWidth(3, 420);
  num.getRange(2, C.JSHSHIR, maxR - 1, 1).setNumberFormat('@');

  // Ogohlantirishlar
  ogohlantirishVaragi_(ss);

  // Kunlik avtomatik tekshiruv (har kuni 07:00 atrofida)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'bazaniTekshirish') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('bazaniTekshirish').timeBased().everyDays(1).atHour(7).create();

  SpreadsheetApp.getUi().alert('Sozlash tugadi ✅\n\n' +
    '1) "' + SH.BASE + '" varag\'idagi bazalar shu akkauntga ochiq bo\'lishi kerak (kamida Ko\'ruvchi).\n' +
    '2) "' + SH.INV + '" varag\'iga Ucell fakturasi havolasini qo\'ying.\n' +
    '3) Menyu: 📱 Ucell hisob → 💰 Oylik ushlanmani hisoblash.\n\n' +
    'Xodimlar bazasi har kuni soat 07:00 da avtomatik tekshiriladi.');
}

/** Raqamlar varag'idagi raqam yozilgan oxirgi qator (bo'sh belgilash kataklari hisobga olinmaydi) */
function oxirgiRaqamQatori_(num) {
  var lr = num.getLastRow();
  if (lr < 2) return 1;
  var v = num.getRange(2, C.RAQAM, lr - 1, 1).getDisplayValues();
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]).trim()) return i + 2;
  return 1;
}

function varaqOlish_(ss, nom, headers) {
  var sh = ss.getSheetByName(nom) || ss.insertSheet(nom);
  var h = sh.getRange(1, 1, 1, headers.length);
  if (!sh.getRange(1, 1).getValue()) h.setValues([headers]);
  h.setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff').setWrap(true)
    .setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  return sh;
}

function ogohlantirishVaragi_(ss) {
  var sh = ss.getSheetByName(SH.BELL) || ss.insertSheet(SH.BELL, 0);
  sh.clear();
  sh.getRange('A1').setValue('🔔 Xodimlar bazasida topilmagan, lekin raqami hali faol xodimlar')
    .setFontSize(14).setFontWeight('bold');
  sh.getRange('A2').setValue('Soni:').setFontWeight('bold');
  sh.getRange('B2').setFontWeight('bold').setFontColor('#c00000');
  sh.getRange('C2').setValue('Raqamlar varag\'ida "O\'chirilgan sana" yoki "Bo\'shagan sana" yozilsa — bu yerdan o\'zi o\'chadi.')
    .setFontColor('#555555');
  sh.getRange('A4:F4').setValues([['Raqam', 'FIO', 'Tarif', "Oylik to'lov", 'Bazadagi holat', 'Izoh']])
    .setFontWeight('bold').setBackground('#c00000').setFontColor('#ffffff');
  sh.setColumnWidth(1, 120); sh.setColumnWidth(2, 320); sh.setColumnWidth(3, 150); sh.setColumnWidth(5, 200); sh.setColumnWidth(6, 320);
  sh.setFrozenRows(4);
  sh.setTabColor('#c00000');
  ogohlantirishniYangilash_(ss);
  return sh;
}

/** 🔔 varag'idagi ro'yxatni Raqamlar varag'idan qayta yozadi (formulasiz — har qanday til/locale'da ishlaydi) */
function ogohlantirishniYangilash_(ss) {
  var sh = ss.getSheetByName(SH.BELL), num = ss.getSheetByName(SH.NUM);
  if (!sh || !num) return 0;
  var n = num.getLastRow() - 1;
  var v = n > 0 ? num.getRange(2, 1, n, NUM_HEADERS.length).getValues() : [];
  var out = v.filter(function (r) {
    return r[C.RAQAM - 1] && ogohlantirishmi(r[C.BAZADA - 1]) && !r[C.OCHIR - 1] && !r[C.BOSH - 1] && r[C.ISTISNO - 1] !== true;
  }).map(function (r) {
    return [String(r[C.RAQAM - 1]), r[C.FIO - 1], r[C.TARIF - 1], r[C.SUMMA - 1], r[C.BAZADA - 1], r[C.IZOH - 1]];
  });
  var last = sh.getLastRow();
  if (last >= 5) sh.getRange(5, 1, last - 4, 6).clearContent();
  if (out.length) {
    sh.getRange(5, 1, out.length, 1).setNumberFormat('@');
    sh.getRange(5, 1, out.length, 6).setValues(out);
    sh.getRange(5, 4, out.length, 1).setNumberFormat(PUL_FORMAT);
  }
  sh.getRange('B2').setValue(out.length);
  return out.length;
}

// ====================== onEdit: tarif tarixi va avto summa ======================
function onEdit(e) {
  try {
    var sh = e.range.getSheet();
    if (sh.getName() !== SH.NUM || e.range.getLastRow() < 2) return;
    var ss = sh.getParent();
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    if (c1 <= C.FIO && c2 >= C.FIO) {
      // Egasi yozilgan qatorlarda "Egasi aniqlanmagan" belgisi olinadi (keyingi baza tekshiruvida holati aniqlanadi)
      var fr = e.range.getRow(), fn = e.range.getNumRows();
      var fv = sh.getRange(fr, C.FIO, fn, 1).getValues(), jv = sh.getRange(fr, C.BAZADA, fn, 1).getValues();
      var oz = false;
      for (var q = 0; q < fn; q++) if (String(fv[q][0]).trim() && jv[q][0] === EGASI_YOQ) { jv[q][0] = ''; oz = true; }
      if (oz) sh.getRange(fr, C.BAZADA, fn, 1).setValues(jv);
    }
    // O'chirilgan / Bo'shagan sana, istisno, FIO yoki holat o'zgarsa — 🔔 ro'yxati darhol yangilanadi
    [C.FIO, C.OCHIR, C.BOSH, C.ISTISNO, C.BAZADA].some(function (c) { return c >= c1 && c <= c2; }) && ogohlantirishniYangilash_(ss);
    if (e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1 || e.range.getRow() < 2) return;
    var row = e.range.getRow(), col = e.range.getColumn();

    if (col === C.TARIF) {
      var summaCell = sh.getRange(row, C.SUMMA);
      if (summaCell.getValue() === '' || summaCell.getValue() === null) {
        var narx = tarifNarxi_(ss, e.value);
        if (narx !== null) summaCell.setValue(narx);
      } else {
        // bugun shu raqam uchun tarix yozilgan bo'lsa — yangi tarif nomini yangilaymiz
        bugungiTarixgaTarifNomi_(ss, sh.getRange(row, C.RAQAM).getDisplayValue(), e.value);
      }
    }

    if (col === C.SUMMA && e.oldValue !== undefined && e.oldValue !== '' && Number(e.oldValue) !== Number(e.value)) {
      var raqam = raqamNorm(sh.getRange(row, C.RAQAM).getDisplayValue());
      if (!raqam) return;
      var bugun = new Date(); bugun.setHours(0, 0, 0, 0);
      ss.getSheetByName(SH.HIST).appendRow([raqam, bugun, sh.getRange(row, C.TARIF).getValue(), Number(e.oldValue),
        sh.getRange(row, C.TARIF).getValue(), Number(e.value), new Date(),
        'Raqamlar varag\'ida qo\'lda o\'zgartirildi — sanani tekshiring']);
      ss.toast('Tarif tarixi yozildi (sana: bugun). Boshqa sanadan bo\'lsa "' + SH.HIST + '" varag\'ida tuzating.', 'Tarif o\'zgardi', 8);
    }
  } catch (err) {}
}

function bugungiTarixgaTarifNomi_(ss, raqamText, yangiTarif) {
  var hist = ss.getSheetByName(SH.HIST);
  var last = hist.getLastRow();
  if (last < 2) return;
  var r = raqamNorm(raqamText);
  var v = hist.getRange(last, 1, 1, 7).getValues()[0];
  var kiritilgan = v[6] instanceof Date ? v[6] : null;
  if (raqamNorm(v[0]) === r && kiritilgan && (new Date() - kiritilgan) < 10 * 60 * 1000) {
    hist.getRange(last, 5).setValue(yangiTarif);
  }
}

function tarifNarxi_(ss, tarif) {
  var t = ss.getSheetByName(SH.TARIFF);
  if (!t || t.getLastRow() < 2) return null;
  var v = t.getRange(2, 1, t.getLastRow() - 1, 2).getValues();
  var k = tarifKalit(tarif);
  for (var i = 0; i < v.length; i++) if (tarifKalit(v[i][0]) === k && v[i][1] !== '') return Number(v[i][1]);
  return null;
}

// ====================== TARIF O'ZGARTIRISH OYNASI ======================
function tarifOzgartirishOynasi() {
  var html = HtmlService.createHtmlOutput(formaHtml_('tarif')).setWidth(380).setHeight(420);
  SpreadsheetApp.getUi().showModalDialog(html, 'Tarifni o\'zgartirish');
}

function yangiRaqamOynasi() {
  var html = HtmlService.createHtmlOutput(formaHtml_('yangi')).setWidth(380).setHeight(470);
  SpreadsheetApp.getUi().showModalDialog(html, 'Yangi raqam qo\'shish');
}

function tariflarRoyxati() {
  var t = SpreadsheetApp.getActive().getSheetByName(SH.TARIFF);
  if (!t || t.getLastRow() < 2) return [];
  return t.getRange(2, 1, t.getLastRow() - 1, 2).getValues().filter(function (r) { return r[0]; });
}

function formaHtml_(tur) {
  var bugun = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var f = tur === 'yangi'
    ? '<label>Raqam</label><input id="raqam" placeholder="998931234567">' +
      '<label>FIO (egasi)</label><input id="fio">' +
      '<label>Tarif</label><select id="tarif" onchange="narxQoy()"></select>' +
      '<label>Oylik to\'lov</label><input id="summa" type="number">' +
      '<label>Faollashtirilgan sana</label><input id="sana" type="date" value="' + bugun + '">' +
      '<label>Izoh</label><input id="izoh">'
    : '<label>Raqam</label><input id="raqam" placeholder="998931234567">' +
      '<label>Yangi tarif</label><select id="tarif" onchange="narxQoy()"></select>' +
      '<label>Yangi oylik to\'lov</label><input id="summa" type="number">' +
      '<label>Qaysi sanadan</label><input id="sana" type="date" value="' + bugun + '">' +
      '<label>Izoh</label><input id="izoh">';
  return '<style>body{font-family:Arial;font-size:13px}label{display:block;margin-top:8px;color:#444}' +
    'input,select{width:100%;padding:6px;box-sizing:border-box}button{margin-top:14px;padding:8px 16px;' +
    'background:#1f4e79;color:#fff;border:0;border-radius:4px;cursor:pointer}#x{color:#c00000;margin-top:8px}</style>' +
    f + '<button onclick="saqla()">Saqlash</button><div id="x"></div>' +
    '<script>var T=[];google.script.run.withSuccessHandler(function(t){T=t;var s=document.getElementById("tarif");' +
    's.innerHTML="<option></option>"+t.map(function(r){return "<option>"+r[0]+"</option>"}).join("");}).tariflarRoyxati();' +
    'function narxQoy(){var v=document.getElementById("tarif").value;T.forEach(function(r){if(r[0]==v)document.getElementById("summa").value=r[1]})}' +
    'function saqla(){var o={tur:"' + tur + '"};["raqam","fio","tarif","summa","sana","izoh"].forEach(function(k){var e=document.getElementById(k);if(e)o[k]=e.value});' +
    'document.getElementById("x").innerText="Saqlanmoqda...";' +
    'google.script.run.withSuccessHandler(function(m){document.getElementById("x").innerText=m;if(m.indexOf("✅")==0)setTimeout(function(){google.script.host.close()},1200)})' +
    '.withFailureHandler(function(e){document.getElementById("x").innerText=e.message}).formaniSaqlash(o)}</script>';
}

function formaniSaqlash(o) {
  var ss = SpreadsheetApp.getActive();
  var num = ss.getSheetByName(SH.NUM);
  var raqam = raqamNorm(o.raqam);
  if (!raqam) return 'Raqam noto\'g\'ri';
  if (!o.summa) return 'Oylik to\'lov kiritilmagan';
  if (!o.sana) return 'Sana kiritilmagan';
  var p = o.sana.split('-');
  var sana = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  var data = num.getLastRow() > 1 ? num.getRange(2, 1, num.getLastRow() - 1, NUM_HEADERS.length).getValues() : [];
  var qator = -1;
  for (var i = 0; i < data.length; i++) if (raqamNorm(data[i][0]) === raqam && !data[i][C.OCHIR - 1]) { qator = i + 2; break; }

  if (o.tur === 'yangi') {
    if (qator > 0) return 'Bu raqam bazada bor (qator ' + qator + ')';
    var row = new Array(NUM_HEADERS.length).fill('');
    row[C.RAQAM - 1] = raqam; row[C.FIO - 1] = o.fio; row[C.TARIF - 1] = o.tarif;
    row[C.SUMMA - 1] = Number(o.summa); row[C.FAOL - 1] = sana; row[C.USHLANMASIN - 1] = false;
    row[C.ISTISNO - 1] = false; row[C.IZOH - 1] = o.izoh || '';
    var r = oxirgiRaqamQatori_(num) + 1;
    num.getRange(r, 1, 1, row.length).setValues([row]);
    num.getRange(r, C.USHLANMASIN, 1, 2).insertCheckboxes();
    return '✅ Qo\'shildi (qator ' + r + ')';
  }

  if (qator < 0) return 'Raqam bazada topilmadi';
  var eskiTarif = num.getRange(qator, C.TARIF).getValue();
  var eskiSumma = num.getRange(qator, C.SUMMA).getValue();
  ss.getSheetByName(SH.HIST).appendRow([raqam, sana, eskiTarif, eskiSumma, o.tarif || eskiTarif, Number(o.summa), new Date(), o.izoh || '']);
  if (o.tarif) num.getRange(qator, C.TARIF).setValue(o.tarif);
  num.getRange(qator, C.SUMMA).setValue(Number(o.summa));
  return '✅ Saqlandi: ' + eskiSumma + ' → ' + o.summa + ' (' + Utilities.formatDate(sana, TZ, 'dd.MM.yyyy') + ' dan)';
}

// ====================== FAKTURALAR ======================
function fakturalarniTekshirish() {
  var ss = SpreadsheetApp.getActive();
  var inv = ss.getSheetByName(SH.INV);
  if (inv.getLastRow() < 2) { SpreadsheetApp.getUi().alert('"' + SH.INV + '" varag\'iga faktura havolasini qo\'ying.'); return; }
  var v = inv.getRange(2, 1, inv.getLastRow() - 1, INV_HEADERS.length).getValues();
  var xabar = [];
  for (var i = 0; i < v.length; i++) {
    if (!v[i][0]) continue;
    try {
      var f = fakturaOqish_(String(v[i][0]));
      var jami = 0; Object.keys(f.raqamlar).forEach(function (k) { jami += f.raqamlar[k].itogo; });
      inv.getRange(i + 2, 2, 1, 4).setValues([[f.davr, Object.keys(f.raqamlar).length, jami,
        '✅ O\'qildi ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + (f.izoh ? ' — ' + f.izoh : '')]]);
      if (f.yangiUrl) inv.getRange(i + 2, 1).setValue(f.yangiUrl);
      var yangi = yangiRaqamlarniQoshish_(ss, f);
      xabar.push(f.davr + ': ' + Object.keys(f.raqamlar).length + ' ta raqam' +
        (yangi ? ' — ' + yangi + ' ta YANGI raqam Raqamlar\'ga qo\'shildi (egasi aniqlanmagan 🔔)' : ''));
    } catch (e) {
      inv.getRange(i + 2, 5).setValue('❌ ' + e.message);
      xabar.push('Qator ' + (i + 2) + ': xato — ' + e.message);
    }
  }
  SpreadsheetApp.getUi().alert('Fakturalar:\n' + xabar.join('\n'));
}

/** Faktura havolasidan ma'lumot o'qiydi. Excel (.xlsx) bo'lsa Google Sheets'ga o'giradi. */
function fakturaOqish_(url) {
  var id = idAjrat_(url);
  if (!id) throw new Error('Havoladan fayl ID topilmadi');
  var izoh = '', yangiUrl = null;
  var file = DriveApp.getFileById(id);
  if (file.getMimeType() !== MimeType.GOOGLE_SHEETS) {
    var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true', {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      payload: JSON.stringify({ mimeType: MimeType.GOOGLE_SHEETS, name: file.getName().replace(/\.xlsx?$/i, '') + ' (Google Sheets)' }),
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) throw new Error('Excel faylni Google Sheets\'ga o\'girib bo\'lmadi: ' + res.getContentText().slice(0, 200));
    id = JSON.parse(res.getContentText()).id;
    yangiUrl = 'https://docs.google.com/spreadsheets/d/' + id;
    izoh = 'Excel fayl Google Sheets\'ga o\'girildi';
  }
  var ss = SpreadsheetApp.openById(id);
  var natija = null;
  ss.getSheets().forEach(function (sh) {
    if (natija) return;
    var v = sh.getDataRange().getValues();
    try { natija = fakturaParse(v); } catch (e) {}
  });
  if (!natija) throw new Error('Faktura formati tanilmadi ("MSISDN" va "ИТОГО" ustunlari topilmadi)');
  natija.izoh = izoh; natija.yangiUrl = yangiUrl;
  return natija;
}

/**
 * Fakturada bor, Raqamlar varag'ida yo'q raqamlarni Raqamlar'ga qo'shadi.
 * Fakturada egasi ko'rsatilmaydi — FIO bo'sh qoladi va 🔔 ro'yxatiga "Egasi aniqlanmagan" bo'lib chiqadi.
 */
function yangiRaqamlarniQoshish_(ss, faktura) {
  var num = ss.getSheetByName(SH.NUM);
  var n = num.getLastRow() - 1;
  var bor = {};
  if (n > 0) num.getRange(2, C.RAQAM, n, 1).getValues().forEach(function (r) { var k = raqamNorm(r[0]); if (k) bor[k] = true; });
  var qatorlar = yangiRaqamQatorlari(faktura, bor, function (t) { return tarifNarxi_(ss, t); });
  if (!qatorlar.length) return 0;
  var start = oxirgiRaqamQatori_(num) + 1;
  num.getRange(start, C.RAQAM, qatorlar.length, 1).setNumberFormat('@');
  num.getRange(start, 1, qatorlar.length, NUM_HEADERS.length).setValues(qatorlar);
  num.getRange(start, C.USHLANMASIN, qatorlar.length, 2).insertCheckboxes();
  num.getRange(start, C.SUMMA, qatorlar.length, 1).setNumberFormat(PUL_FORMAT);
  num.getRange(start, C.FAOL, qatorlar.length, 3).setNumberFormat(SANA_FORMAT);
  num.getRange(start, 1, qatorlar.length, NUM_HEADERS.length).setBackground('#fff3cd');
  ogohlantirishniYangilash_(ss);
  return qatorlar.length;
}

function idAjrat_(url) {
  var m = String(url).match(/[-\w]{25,}/);
  return m ? m[0] : null;
}

// ====================== XODIMLAR BAZASI ======================
/**
 * "Xodimlar bazasi" varag'idagi har bir havola ochiladi va varaqlar sarlavhasiga qarab o'qiladi:
 *   • Kadrlar (Asosiy baza, RJ, Innovatsiya, Muzey, Harbiy Markaz ...): "Ism Sharifi", "JSHIR", "Izox"
 *       — ismi bor qator = ishlaydi; Izox'dagi "FIO dd.mm.yyyy dan bo'shadi" = bo'shagan sana
 *   • Dekretchilar: "Dekretchi F.I.Sh." — ishlaydi (dekretda)
 *   • PPS (Ishlashga YYYY-YYYY): "F.I.Sh", "JSHSHIR", "JAMI SHTAT" — shtat > 0 ishlaydi, 0 bo'lsa bo'shagan
 *   • 🔗 Yagona xodimlar: "F.I.Sh.", "JSHSHIR" — ishlaydi
 * Bir xodim biror joyda ishlayotgan bo'lsa — "Bor" (boshqa joydan bo'shagan bo'lsa ham).
 */
function bazaniTekshirish() {
  var ss = SpreadsheetApp.getActive();
  var base = ss.getSheetByName(SH.BASE);
  var num = ss.getSheetByName(SH.NUM);
  var interaktiv = true;
  try { SpreadsheetApp.getUi(); } catch (e) { interaktiv = false; }

  if (!base || base.getLastRow() < 2) {
    if (interaktiv) SpreadsheetApp.getUi().alert('"' + SH.BASE + '" varag\'iga ishchilar va o\'qituvchilar bazasi havolasini qo\'ying.');
    return;
  }
  var links = base.getRange(2, 1, base.getLastRow() - 1, 2).getValues();
  var varaqlar = [];
  var xato = false;
  links.forEach(function (l, i) {
    if (!l[1]) return;
    try {
      var id = idAjrat_(l[1]);
      if (!id) throw new Error('Havola noto\'g\'ri');
      var tss = SpreadsheetApp.openById(id);
      var soni = 0, nomlar = [];
      tss.getSheets().forEach(function (sh) {
        if (VARAQ_ISTISNO.test(sh.getName())) return;
        var lr = sh.getLastRow(), lc = sh.getLastColumn();
        if (lr < 2 || lc < 2) return;
        var head = sh.getRange(1, 1, Math.min(lr, 8), lc).getDisplayValues();
        if (!varaqTuri(sh.getName(), head)) return;
        varaqlar.push({ fayl: String(l[0] || tss.getName()), nom: sh.getName(), values: sh.getRange(1, 1, lr, lc).getDisplayValues() });
        soni++; nomlar.push(sh.getName());
      });
      if (!soni) throw new Error('Xodimlar varag\'i topilmadi (sarlavhalar tanilmadi)');
      base.getRange(i + 2, 3).setValue('✅ O\'qildi: ' + nomlar.join(', ') + ' — ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm'));
    } catch (e) {
      xato = true;
      base.getRange(i + 2, 3).setValue('❌ ' + e.message + (/access|ruxsat|permission|not found/i.test(e.message)
        ? ' — bu akkauntga bazani ko\'rish huquqi berilmagan bo\'lishi mumkin' : ''));
    }
  });

  var baza = bazaTahlil(varaqlar);
  if (xato || baza.soni < 50) {
    // Baza to'liq o'qilmasa — hammani "bo'shagan" deb belgilab yubormaslik uchun to'xtaymiz
    if (interaktiv) SpreadsheetApp.getUi().alert('Xodimlar bazasini o\'qishda xato. "' + SH.BASE + '" varag\'idagi Holat ustunini ko\'ring.');
    return;
  }

  var n = num.getLastRow() - 1;
  if (n < 1) return;
  var v = num.getRange(2, 1, n, NUM_HEADERS.length).getValues();
  var holat = [], jsh = [];
  v.forEach(function (r) {
    if (!raqamNorm(r[C.RAQAM - 1])) { holat.push(['']); jsh.push([r[C.JSHSHIR - 1] || '']); return; }
    var res = xodimHolati(r[C.FIO - 1], r[C.JSHSHIR - 1], baza);
    holat.push([r[C.ISTISNO - 1] === true ? '—' : res.holat]);
    jsh.push([r[C.JSHSHIR - 1] ? r[C.JSHSHIR - 1] : (res.jsh || '')]);
  });
  num.getRange(2, C.BAZADA, n, 1).setValues(holat);
  num.getRange(2, C.JSHSHIR, n, 1).setNumberFormat('@').setValues(jsh);
  var bell = ogohlantirishniYangilash_(ss);
  if (interaktiv) {
    SpreadsheetApp.getUi().alert('Tekshiruv tugadi. Bazada ' + baza.soni + ' ta ishlayotgan xodim topildi.\n' +
      '🔔 Bo\'shagan / bazada yo\'q, lekin raqami faol: ' + bell + ' ta' +
      '\n\nYuqoridagi 🔔 menyudagi son jadval qayta ochilganda yangilanadi.');
  }
}

// ====================== OYLIK USHLANMA ======================
function ushlanmaniHisoblash() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var tz = TZ;

  // fakturalar ro'yxati
  var inv = ss.getSheetByName(SH.INV);
  var invRows = inv.getLastRow() > 1 ? inv.getRange(2, 1, inv.getLastRow() - 1, INV_HEADERS.length).getValues() : [];
  var standart = Utilities.formatDate(new Date(), tz, 'yyyy-MM');
  var ohirgi = invRows.map(function (r) { return String(r[1]); }).filter(function (d) { return /^\d{4}-\d{2}$/.test(d); }).sort().pop();
  if (ohirgi) standart = oyQosh(ohirgi, 1);

  var javob = ui.prompt('Oylik ushlanma', 'Qaysi oy uchun hisoblaymiz? (YYYY-MM)\nBo\'sh qoldirsangiz: ' + standart + ' (' + oyNomi(standart) + ')\n' +
    'Bazaviy to\'lov shu oy uchun, qo\'shimcha xizmatlar oldingi oy fakturasidan olinadi.', ui.ButtonSet.OK_CANCEL);
  if (javob.getSelectedButton() !== ui.Button.OK) return;
  var oy = (javob.getResponseText() || standart).trim() || standart;
  if (!/^\d{4}-\d{2}$/.test(oy)) { ui.alert('Format: YYYY-MM, masalan ' + standart); return; }
  var oldingi = oyQosh(oy, -1);

  // faktura
  var faktura = null;
  for (var i = 0; i < invRows.length; i++) {
    if (String(invRows[i][1]) === oldingi && invRows[i][0]) { faktura = fakturaOqish_(String(invRows[i][0])); break; }
  }
  if (!faktura) {
    // davri hali yozilmagan havolalarni ham tekshiramiz
    for (var j = 0; j < invRows.length && !faktura; j++) {
      if (invRows[j][0] && !invRows[j][1]) {
        var f = fakturaOqish_(String(invRows[j][0]));
        inv.getRange(j + 2, 2).setValue(f.davr);
        if (f.davr === oldingi) faktura = f;
      }
    }
  }
  if (!faktura) {
    var b = ui.alert(oyNomi(oldingi) + ' fakturasi topilmadi',
      '"' + SH.INV + '" varag\'ida ' + oldingi + ' davri uchun faktura yo\'q.\nFaqat bazaviy to\'lov hisoblansinmi?', ui.ButtonSet.YES_NO);
    if (b !== ui.Button.YES) return;
  }

  var yangiSoni = faktura ? yangiRaqamlarniQoshish_(ss, faktura) : 0;
  var num = ss.getSheetByName(SH.NUM);
  var raqamlar = num.getLastRow() > 1 ? num.getRange(2, 1, num.getLastRow() - 1, NUM_HEADERS.length).getValues() : [];
  var hist = ss.getSheetByName(SH.HIST);
  var tarix = hist && hist.getLastRow() > 1 ? hist.getRange(2, 1, hist.getLastRow() - 1, 6).getValues() : [];

  var natija = hisobla(raqamlar, tarix, faktura, oy);

  // Raqamlar varag'idagi "Oxirgi qo'shimcha" ustuni
  if (faktura && raqamlar.length) {
    num.getRange(2, C.QOSHIMCHA, raqamlar.length, 1).setValues(natija.qoshimchaUstun);
    num.getRange(1, C.QOSHIMCHA).setValue("Qo'shimcha (" + oyNomi(oldingi) + ')');
  }

  natijaniYozish_(ss, oy, oldingi, natija, !!faktura);
  ui.alert('✅ ' + oyNomi(oy) + ' ushlanmasi hisoblandi',
    'Xodimlar: ' + natija.xodimlar.length + '\nJami ushlanma: ' + pul(natija.jami.jami) +
    '\n  bazaviy: ' + pul(natija.jami.baza) + '\n  qo\'shimcha (' + oyNomi(oldingi) + '): ' + pul(natija.jami.qosh) +
    '\n\nTekshiruv: ' + natija.tekshiruv.length + ' ta holat ("Tafsilot ' + oy + '" varag\'i oxirida).' +
    (yangiSoni ? '\n\n🔔 Fakturada ' + yangiSoni + ' ta yangi raqam topildi va Raqamlar\'ga qo\'shildi. ' +
      'Egasi aniqlanmagan — FIO va faollashtirilgan sanani yozing, keyin qayta hisoblang.' : ''), ui.ButtonSet.OK);
}

function natijaniYozish_(ss, oy, oldingi, n, fakturaBor) {
  var nomU = 'Ushlanma ' + oy, nomT = 'Tafsilot ' + oy;
  [nomU, nomT].forEach(function (nm) { var s = ss.getSheetByName(nm); if (s) ss.deleteSheet(s); });

  // --- Xodimlar bo'yicha
  var u = ss.insertSheet(nomU, 1);
  u.getRange('A1').setValue(oyNomi(oy) + ' ushlanmasi — bazaviy: ' + oyNomi(oy) + ', qo\'shimcha: ' +
    (fakturaBor ? oyNomi(oldingi) + ' fakturasi' : 'faktura yo\'q')).setFontSize(13).setFontWeight('bold');
  u.getRange('A2').setValue('Hisoblangan: ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm'))
    .setFontColor('#777777');
  var h = ['№', 'FIO', 'Raqamlar', 'Soni', 'Bazaviy (' + oyNomi(oy) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')', 'JAMI USHLANMA', 'Izoh'];
  u.getRange(3, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var rows = n.xodimlar.map(function (x, i) { return [i + 1, x.fio, x.raqamlar.join(', '), x.raqamlar.length, x.baza, x.qosh, x.jami, x.izoh]; });
  if (rows.length) u.getRange(4, 1, rows.length, h.length).setValues(rows);
  var t = 4 + rows.length;
  u.getRange(t, 1, 1, h.length).setValues([['', 'JAMI', '', n.xodimlar.reduce(function (s, x) { return s + x.raqamlar.length; }, 0),
    n.jami.baza, n.jami.qosh, n.jami.jami, '']]).setFontWeight('bold').setBackground('#d9e1f2');
  u.getRange(4, 5, rows.length + 1, 3).setNumberFormat(PUL_FORMAT);
  u.getRange(4, 7, rows.length + 1, 1).setFontWeight('bold');
  u.setFrozenRows(3);
  u.setColumnWidth(1, 40); u.setColumnWidth(2, 300); u.setColumnWidth(3, 260); u.setColumnWidth(4, 50);
  u.setColumnWidths(5, 3, 130); u.setColumnWidth(8, 300);
  u.getRange(4, 3, rows.length, 1).setWrap(true);

  // --- Raqamlar bo'yicha tafsilot
  var d = ss.insertSheet(nomT, 2);
  var dh = ['Raqam', 'FIO', 'Tarif', 'Bazaviy (' + oyNomi(oy) + ')', 'Faktura ИТОГО (' + oyNomi(oldingi) + ')',
    'Bazaviy (' + oyNomi(oldingi) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')', 'JAMI', 'Izoh'];
  d.getRange(1, 1, 1, dh.length).setValues([dh]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var dr = n.tafsilot.map(function (x) { return [x.raqam, x.fio, x.tarif, x.baza, x.itogo, x.bazaOld, x.qosh, x.jami, x.izoh]; });
  if (dr.length) {
    d.getRange(2, 1, dr.length, 1).setNumberFormat('@');
    d.getRange(2, 1, dr.length, dh.length).setValues(dr);
    d.getRange(2, 4, dr.length + 1, 5).setNumberFormat(PUL_FORMAT);
  }
  var tt = 2 + dr.length;
  d.getRange(tt, 1, 1, dh.length).setValues([['JAMI', '', '', n.jami.baza, n.jami.itogo, n.jami.bazaOld, n.jami.qosh, n.jami.jami, '']])
    .setFontWeight('bold').setBackground('#d9e1f2');
  d.setFrozenRows(1);
  d.setColumnWidth(1, 120); d.setColumnWidth(2, 280); d.setColumnWidth(3, 140); d.setColumnWidth(9, 360);

  // --- Tekshiruv
  var k = tt + 3;
  d.getRange(k, 1).setValue('⚠️ TEKSHIRUV (' + n.tekshiruv.length + ')').setFontWeight('bold').setFontSize(12).setFontColor('#c00000');
  d.getRange(k + 1, 1, 1, 4).setValues([['Raqam', 'FIO', 'Muammo', 'Summa']]).setFontWeight('bold').setBackground('#f8d7da');
  if (n.tekshiruv.length) {
    d.getRange(k + 2, 1, n.tekshiruv.length, 1).setNumberFormat('@');
    d.getRange(k + 2, 1, n.tekshiruv.length, 4).setValues(n.tekshiruv.map(function (x) { return [x.raqam, x.fio, x.muammo, x.summa]; }));
    d.getRange(k + 2, 4, n.tekshiruv.length, 1).setNumberFormat(PUL_FORMAT);
  }
  ss.setActiveSheet(u);
}

// =====================================================================
//            SOF FUNKSIYALAR (Google'ga bog'liq emas, test qilinadi)
// =====================================================================

/** Raqamni 998XXXXXXXXX ko'rinishiga keltiradi */
function raqamNorm(x) {
  var s = String(x === null || x === undefined ? '' : x).replace(/\.0+$/, '').replace(/\D/g, '');
  if (s.length === 9) s = '998' + s;
  return s.length === 12 ? s : '';
}

function tarifKalit(t) {
  return String(t || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

function oyQosh(ym, n) {
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1);
}

function oyNomi(ym) {
  return OYLAR[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
}

function pul(x) {
  return (Math.round(x * 100) / 100).toLocaleString('ru-RU') + ' so\'m';
}

function yaxlit(x) { return Math.round(x * 100) / 100; }

function sanaOl(x) {
  if (x instanceof Date) return new Date(x.getFullYear(), x.getMonth(), x.getDate());
  if (x === '' || x === null || x === undefined) return null;
  var m = String(x).match(/(\d{1,2})[.,\/-](\d{1,2})[.,\/-](\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = String(x).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return null;
}

function sanaMatn(d) {
  return (d.getDate() < 10 ? '0' : '') + d.getDate() + '.' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '.' + d.getFullYear();
}

/**
 * Bitta raqamning berilgan oy uchun bazaviy to'lovi.
 * row: Raqamlar varag'i qatori (massiv), tarix: shu raqamning tarif o'zgarishlari [{sana, eski, yangi, eskiTarif, yangiTarif}]
 */
function oylikBaza(row, tarix, ym) {
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1;
  var bosh = new Date(y, m, 1), ohir = new Date(y, m + 1, 0), D = ohir.getDate();
  var faol = sanaOl(row[C.FAOL - 1]), ochir = sanaOl(row[C.OCHIR - 1]);
  if (faol && faol > ohir) return { summa: 0, izoh: 'hali ulanmagan', faol: false };
  if (ochir && ochir < bosh) return { summa: 0, izoh: "o'chirilgan " + sanaMatn(ochir), faol: false };

  var izoh = [];
  var birinchiKun = 1;
  if (faol && faol >= bosh) {
    birinchiKun = faol.getDate();
    if (birinchiKun > 1) izoh.push('yangi ulangan ' + sanaMatn(faol) + ': ' + (D - birinchiKun + 1) + '/' + D + ' kun');
  }
  var t = (tarix || []).slice().sort(function (a, b) { return a.sana - b.sana; });
  var hozirgi = Number(row[C.SUMMA - 1]) || 0;
  function narx(kun) {
    var sana = new Date(y, m, kun);
    for (var i = 0; i < t.length; i++) {
      if (t[i].sana > sana) return (t[i].eski === '' || t[i].eski === null || isNaN(Number(t[i].eski))) ? hozirgi : Number(t[i].eski);
    }
    return hozirgi;
  }
  var summa = 0;
  for (var k = birinchiKun; k <= D; k++) summa += narx(k) / D;
  t.forEach(function (x) {
    if (x.sana > bosh && x.sana <= ohir) {
      var kun = x.sana.getDate();
      izoh.push('tarif ' + sanaMatn(x.sana) + ' dan: ' + x.eski + ' → ' + x.yangi + ' (' + (kun - Math.max(birinchiKun, 1)) + '+' + (D - kun + 1) + '/' + D + ' kun)');
    }
  });
  if (ochir && ochir <= ohir) izoh.push("o'chirilgan " + sanaMatn(ochir) + " (to'liq oy)");
  return { summa: yaxlit(summa), izoh: izoh.join('; '), faol: true };
}

/** Faktura varag'i qiymatlari (2D massiv) → {davr:'YYYY-MM', raqamlar:{raqam:{tarif, itogo, fio}}} */
function fakturaParse(v) {
  var hRow = -1, davr = null;
  for (var r = 0; r < Math.min(v.length, 30); r++) {
    for (var c = 0; c < v[r].length; c++) {
      var s = String(v[r][c]);
      if (/Расчетный период|Hisob davri|Расчётный период/i.test(s)) {
        var rest = v[r].slice(c).join(' ');
        var m = rest.match(/(\d{4})-(\d{2})-\d{2}/) || rest.match(/\d{1,2}\.(\d{2})\.(\d{4})/);
        if (m) davr = m[1].length === 4 ? m[1] + '-' + m[2] : m[2] + '-' + m[1];
      }
      if (s.trim().toUpperCase() === 'MSISDN') hRow = r;
    }
    if (hRow >= 0) break;
  }
  if (hRow < 0) throw new Error('MSISDN topilmadi');
  var h = v[hRow].map(function (x) { return String(x).replace(/\s+/g, ' ').toUpperCase(); });
  function col(re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) return i; return -1; }
  var cR = col(/^MSISDN$/), cT = col(/ТАРИФ/), cF = col(/ФИО/), cI = col(/ИТОГО/);
  if (cI < 0) throw new Error('ИТОГО ustuni topilmadi');
  var res = {};
  for (var i = hRow + 1; i < v.length; i++) {
    var raqam = raqamNorm(v[i][cR]);
    if (!raqam) continue;
    var it = Number(String(v[i][cI]).replace(/\s/g, '').replace(',', '.')) || 0;
    if (res[raqam]) { res[raqam].itogo += it; continue; }
    res[raqam] = { tarif: cT >= 0 ? String(v[i][cT]) : '', itogo: it, fio: cF >= 0 ? String(v[i][cF]) : '' };
  }
  if (!davr) throw new Error('Hisob davri (Расчетный период) topilmadi');
  return { davr: davr, raqamlar: res };
}

/** Asosiy hisob. raqamlar: Raqamlar varag'i qatorlari, tarixRows: Tarif tarixi qatorlari, faktura: fakturaParse natijasi yoki null */
function hisobla(raqamlar, tarixRows, faktura, oy) {
  var oldingi = oyQosh(oy, -1);
  var tarix = {};
  tarixRows.forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (!k || !s) return;
    (tarix[k] = tarix[k] || []).push({ sana: s, eskiTarif: r[2], eski: r[3], yangiTarif: r[4], yangi: r[5] });
  });
  var fR = faktura ? faktura.raqamlar : {};
  var tafsilot = [], tekshiruv = [], xodim = {}, korilgan = {};
  var jami = { baza: 0, itogo: 0, bazaOld: 0, qosh: 0, jami: 0 };
  var qoshimchaUstun = [];

  raqamlar.forEach(function (row) {
    var raqam = raqamNorm(row[C.RAQAM - 1]);
    if (!raqam) { qoshimchaUstun.push(['']); return; }
    var fio = String(row[C.FIO - 1] || '').trim();
    var t = tarix[raqam] || [];
    var b = oylikBaza(row, t, oy);
    var bo = oylikBaza(row, t, oldingi);
    var fi = fR[raqam];
    var itogo = fi && !korilgan[raqam] ? fi.itogo : 0;
    var qosh = fi && !korilgan[raqam] ? Math.max(0, yaxlit(itogo - bo.summa)) : 0;
    if (korilgan[raqam]) tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Raqamlar varag\'ida takrorlangan', summa: '' });
    korilgan[raqam] = true;
    qoshimchaUstun.push([faktura ? qosh : '']);

    if (!b.faol && !fi && !bo.faol) return; // eski o'chirilgan, hisobga kirmaydi
    if (!fio) {
      tekshiruv.push({ raqam: raqam, fio: '', muammo: '🔔 ' + EGASI_YOQ + ' — hech kimdan ushlanmadi (bazaviy ' + b.summa +
        ', qo\'shimcha ' + qosh + ')', summa: yaxlit(b.summa + qosh) });
      return;
    }
    var izoh = [];
    if (b.izoh) izoh.push(b.izoh);
    if (fi && itogo - bo.summa < -1) izoh.push('faktura bazaviydan kam (' + yaxlit(itogo) + ')');
    var jamiR = yaxlit(b.summa + qosh);
    if (row[C.USHLANMASIN - 1] === true) { izoh.push('USHLANMASIN belgilangan (hisob: ' + jamiR + ')'); jamiR = 0; }
    var boshagan = sanaOl(row[C.BOSH - 1]);
    if (boshagan) izoh.push("xodim bo'shagan " + sanaMatn(boshagan));
    if (row[C.IZOH - 1]) izoh.push(String(row[C.IZOH - 1]));
    if (jamiR === 0 && b.summa === 0 && qosh === 0 && !fi) return;

    var bazaR = row[C.USHLANMASIN - 1] === true ? 0 : b.summa;
    var qoshR = row[C.USHLANMASIN - 1] === true ? 0 : qosh;
    tafsilot.push({ raqam: raqam, fio: fio, tarif: row[C.TARIF - 1], baza: bazaR, itogo: fi ? yaxlit(itogo) : '',
      bazaOld: fi ? bo.summa : '', qosh: qoshR, jami: jamiR, izoh: izoh.join('; ') });
    jami.baza += bazaR; jami.qosh += qoshR; jami.jami += jamiR; jami.itogo += fi ? itogo : 0; jami.bazaOld += fi ? bo.summa : 0;

    var k = ismKalit(fio) || fio;
    var x = xodim[k] = xodim[k] || { fio: fio, raqamlar: [], baza: 0, qosh: 0, jami: 0, izoh: [] };
    x.raqamlar.push(raqam); x.baza += bazaR; x.qosh += qoshR; x.jami += jamiR;
    if (boshagan && x.izoh.indexOf("bo'shagan") < 0) x.izoh.push("bo'shagan " + sanaMatn(boshagan));

    // tekshiruvlar
    if (faktura) {
      if (!fi && bo.faol && !sanaOl(row[C.OCHIR - 1])) tekshiruv.push({ raqam: raqam, fio: fio, muammo: oyNomi(oldingi) + ' fakturasida yo\'q', summa: '' });
      if (fi && fi.tarif && tarifKalit(fi.tarif) !== tarifKalit(row[C.TARIF - 1]))
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Tarif farqi: bazada "' + row[C.TARIF - 1] + '", fakturada "' + fi.tarif + '"', summa: '' });
      var ochir = sanaOl(row[C.OCHIR - 1]);
      if (fi && ochir && ochir < new Date(Number(oldingi.slice(0, 4)), Number(oldingi.slice(5, 7)) - 1, 1))
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: "O'chirilgan (" + sanaMatn(ochir) + "), lekin fakturada hali bor", summa: yaxlit(itogo) });
    }
    if (ogohlantirishmi(row[C.BAZADA - 1]) && !boshagan && !sanaOl(row[C.OCHIR - 1]) && row[C.ISTISNO - 1] !== true)
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: '🔔 ' + row[C.BAZADA - 1] + ' (xodimlar bazasi bo\'yicha)', summa: jamiR });
  });

  Object.keys(fR).forEach(function (r) {
    if (!korilgan[r]) tekshiruv.push({ raqam: r, fio: fR[r].fio || '', muammo: 'Fakturada bor, Raqamlar varag\'ida yo\'q (' + fR[r].tarif + ')', summa: yaxlit(fR[r].itogo) });
  });

  var xodimlar = Object.keys(xodim).map(function (k) {
    var x = xodim[k];
    return { fio: x.fio, raqamlar: x.raqamlar, baza: yaxlit(x.baza), qosh: yaxlit(x.qosh), jami: yaxlit(x.jami), izoh: x.izoh.join('; ') };
  }).sort(function (a, b) { return a.fio.localeCompare(b.fio); });
  tafsilot.sort(function (a, b) { return a.fio.localeCompare(b.fio) || (a.raqam < b.raqam ? -1 : 1); });
  Object.keys(jami).forEach(function (k) { jami[k] = yaxlit(jami[k]); });
  return { tafsilot: tafsilot, xodimlar: xodimlar, tekshiruv: tekshiruv, jami: jami, qoshimchaUstun: qoshimchaUstun };
}

// ---------- Xodimlar bazasini tahlil qilish ----------
var KIRILL = { 'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Ғ': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'YO', 'Ж': 'J', 'З': 'Z', 'И': 'I',
  'Й': 'Y', 'К': 'K', 'Қ': 'Q', 'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O', 'Ў': 'O', 'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T',
  'У': 'U', 'Ф': 'F', 'Х': 'X', 'Ҳ': 'H', 'Ц': 'TS', 'Ч': 'CH', 'Ш': 'SH', 'Щ': 'SH', 'Ъ': '', 'Ы': 'I', 'Ь': '', 'Э': 'E',
  'Ю': 'YU', 'Я': 'YA' };

// Bu varaqlar o'qilmaydi (tarix, o'tgan yil, tekshiruv va h.k. — ularda bo'shaganlar ham bor)
var VARAQ_ISTISNO = /tarix|o.?tgan yil|tashqi|qidiruv|sinxron|tekshir|svod|yillik|statistika|vakant|sozlama|bazaviy|xulosa|boshqaruv|form responses|bekor/i;

/** Ism-sharifni solishtirish kaliti: lotin/kirill, apostroflar, Y/H/Q farqlari tekislanadi */
function ismKalit(s) {
  var u = String(s || '').toUpperCase();
  var o = '';
  for (var i = 0; i < u.length; i++) o += KIRILL.hasOwnProperty(u[i]) ? KIRILL[u[i]] : u[i];
  // Yozilish farqlarini tekislash: ABDULLAYEV=ABDULLAEV, XODJAYEVA=HODJAEVA, QODIROV=KODIROV ...
  return o.replace(/[^A-Z\s]/g, '')
    .replace(/KH/g, 'X').replace(/H/g, 'X').replace(/DJ/g, 'J').replace(/Q/g, 'K').replace(/W/g, 'V').replace(/Y/g, '')
    .replace(/([A-Z])\1+/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

function jshNorm(x) {
  var s = String(x || '').replace(/\D/g, '');
  return s.length === 14 ? s : '';
}

function sarlavhaTop_(head, re) {
  for (var r = 0; r < head.length; r++)
    for (var c = 0; c < head[r].length; c++)
      if (re.test(String(head[r][c]).replace(/\s+/g, ' ').trim())) return { r: r, c: c };
  return null;
}

/** Varaq turini sarlavhalariga qarab aniqlaydi: 'kadr' | 'pps' | 'dekret' | 'yagona' | null */
function varaqTuri(nom, head) {
  if (VARAQ_ISTISNO.test(nom)) return null;
  if (/yagona/i.test(nom) && sarlavhaTop_(head, /^F\.?\s?I\.?\s?Sh\.?$/i)) return 'yagona';
  if (sarlavhaTop_(head, /^Dekretchi F\.?I\.?Sh/i)) return 'dekret';
  if (sarlavhaTop_(head, /F\.?I\.?Sh/i) && sarlavhaTop_(head, /^JAMI SHTAT$/i)) return 'pps';
  if (sarlavhaTop_(head, /^Ism Sharifi$/i)) return 'kadr';
  return null;
}

/**
 * varaqlar: [{fayl, nom, values(2D displayValues)}]
 * → {ishlaydi:{kalit:{fio,jsh,joy}}, jsh:{jsh:kalit}, boshagan:{kalit:{fio,sana,joy}}, soni}
 */
function bazaTahlil(varaqlar) {
  var b = { ishlaydi: {}, jsh: {}, boshagan: {}, uch: {}, soni: 0 };
  function ishlaydi(fio, jsh, joy) {
    var k = ismKalit(fio);
    if (!k || k.split(' ').length < 2 || /^VAKANT|SAKRASHENI|^BOSH$/i.test(k)) return;
    if (!b.ishlaydi[k]) b.soni++;
    b.ishlaydi[k] = { fio: fio, jsh: jsh || (b.ishlaydi[k] && b.ishlaydi[k].jsh) || '', joy: joy };
    if (jsh) b.jsh[jsh] = k;
    var w = k.split(' ');
    if (w.length >= 3) { var u = w.slice(0, 3).join(' '); b.uch[u] = b.uch[u] === undefined ? k : (b.uch[u] === k ? k : null); }
  }
  function boshagan(fio, sana, joy) {
    var k = ismKalit(fio);
    if (!k) return;
    var eski = b.boshagan[k];
    if (!eski || (sanaOl(sana) && (!sanaOl(eski.sana) || sanaOl(sana) > sanaOl(eski.sana)))) b.boshagan[k] = { fio: fio, sana: sana, joy: joy };
  }

  varaqlar.forEach(function (vq) {
    var v = vq.values, head = v.slice(0, 8), tur = varaqTuri(vq.nom, head);
    if (!tur) return;
    var joy = vq.fayl + ' / ' + vq.nom;
    if (tur === 'kadr') {
      var h = sarlavhaTop_(head, /^Ism Sharifi$/i), cJ = sarlavhaTop_(head, /^JSH/i), cI = sarlavhaTop_(head, /^Izo[xh]$/i);
      for (var r = h.r + 1; r < v.length; r++) {
        ishlaydi(v[r][h.c], cJ ? jshNorm(v[r][cJ.c]) : '', joy);
        if (cI && v[r][cI.c]) {
          var m = String(v[r][cI.c]).match(/^\s*(.+?)\s+(\d{1,2}[.,]\d{1,2}[.,]\d{4})\s*(?:yil\w*\s*)?dan\s+bo\W?shadi/i);
          if (m) boshagan(m[1], m[2].replace(/,/g, '.'), joy);
        }
      }
    } else if (tur === 'dekret') {
      var hd = sarlavhaTop_(head, /^Dekretchi F\.?I\.?Sh/i);
      for (var r2 = hd.r + 1; r2 < v.length; r2++) {
        // "A | B", "A / B", "A -> B" — bir katakda bir nechta dekretchi
        String(v[r2][hd.c]).split(/\s*(?:\||\/|->)\s*/).forEach(function (x) { ishlaydi(x, '', joy + ' (dekret)'); });
      }
    } else if (tur === 'yagona') {
      var hy = sarlavhaTop_(head, /^F\.?\s?I\.?\s?Sh\.?$/i), jy = sarlavhaTop_(head, /^JSHSHIR$/i);
      for (var r3 = hy.r + 1; r3 < v.length; r3++) ishlaydi(v[r3][hy.c], jy ? jshNorm(v[r3][jy.c]) : '', joy);
    } else if (tur === 'pps') {
      var hp = sarlavhaTop_(head, /F\.?I\.?Sh/i), jp = sarlavhaTop_(head, /^JSHSHIR$/i), sp = sarlavhaTop_(head, /^JAMI SHTAT$/i);
      var sanaUst = [];
      v[hp.r].forEach(function (x, i) { if (/^sana$/i.test(String(x).trim())) sanaUst.push(i); });
      for (var r4 = hp.r + 1; r4 < v.length; r4++) {
        var fio = v[r4][hp.c];
        if (!fio) continue;
        var shtat = Number(String(v[r4][sp.c]).replace(/\s/g, '').replace(',', '.')) || 0;
        if (shtat > 0) { ishlaydi(fio, jp ? jshNorm(v[r4][jp.c]) : '', joy); continue; }
        var oxirgi = '';
        sanaUst.forEach(function (c) { if (sanaOl(v[r4][c])) oxirgi = String(v[r4][c]).replace(/,/g, '.'); });
        boshagan(fio, oxirgi, joy + ' (shtat 0)');
      }
    }
  });
  return b;
}

/** Raqam egasining bazadagi holati: {holat:'Bor'|"Bo'shagan dd.mm.yyyy"|"Bazada yo'q", jsh} */
function xodimHolati(fio, jsh, baza) {
  if (!String(fio || '').trim()) return { holat: EGASI_YOQ };
  var j = jshNorm(jsh);
  if (j && baza.jsh[j]) return { holat: BAZADA_BOR, jsh: j };
  var k = ismKalit(fio);
  var topildi = baza.ishlaydi[k];
  if (!topildi) {
    var w = k.split(' ');
    if (w.length >= 3 && baza.uch[w.slice(0, 3).join(' ')]) topildi = baza.ishlaydi[baza.uch[w.slice(0, 3).join(' ')]];
  }
  if (topildi) return { holat: BAZADA_BOR, jsh: topildi.jsh || '' };
  var bo = baza.boshagan[k];
  if (bo) return { holat: "Bo'shagan" + (bo.sana ? ' ' + bo.sana : ''), jsh: '' };
  return { holat: BAZADA_YOQ, jsh: '' };
}

/** Fakturadagi yangi raqamlar uchun Raqamlar qatorlari. bor: {raqam:true}, narx: tarif → summa|null */
function yangiRaqamQatorlari(faktura, bor, narx) {
  var out = [];
  Object.keys(faktura.raqamlar).sort().forEach(function (r) {
    if (bor[r]) return;
    var f = faktura.raqamlar[r];
    var summa = narx ? narx(f.tarif) : null;
    var row = new Array(NUM_HEADERS.length).fill('');
    row[C.RAQAM - 1] = r;
    row[C.TARIF - 1] = f.tarif;
    row[C.SUMMA - 1] = summa === null || summa === undefined ? '' : summa;
    row[C.USHLANMASIN - 1] = false;
    row[C.ISTISNO - 1] = false;
    row[C.BAZADA - 1] = EGASI_YOQ;
    row[C.IZOH - 1] = faktura.davr + ' fakturasidan avtomatik qo\'shildi (ИТОГО ' + yaxlit(f.itogo) + ')' +
      (summa === null || summa === undefined ? '; tarif narxi Tariflar\'da yo\'q — oylik to\'lovni yozing' : '') +
      '; egasini va faollashtirilgan sanani yozing';
    out.push(row);
  });
  return out;
}

/** Raqamlar varag'idagi J ustuni qiymati ogohlantirish beradimi */
function ogohlantirishmi(j) {
  return j !== '' && j !== null && j !== undefined && j !== BAZADA_BOR && j !== '—';
}

// Node.js testlari uchun eksport (Google Apps Script'da e'tiborsiz qoladi)
if (typeof module !== 'undefined') {
  module.exports = { raqamNorm: raqamNorm, oylikBaza: oylikBaza, fakturaParse: fakturaParse, hisobla: hisobla,
    ismKalit: ismKalit, yangiRaqamQatorlari: yangiRaqamQatorlari, bazaTahlil: bazaTahlil, xodimHolati: xodimHolati, varaqTuri: varaqTuri, oyQosh: oyQosh, C: C, BAZADA_YOQ: BAZADA_YOQ };
}
