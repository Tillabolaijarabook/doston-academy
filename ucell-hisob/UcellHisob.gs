/**
 * UCELL USHLANMA TIZIMI — BITTA FAYL (Kod.gs + O'rnatish.gs birlashtirilgan)
 * Apps Script'da shu fayl bo'lsin (bir martalik ko'chirish uchun BirMartalik_Kochirish.gs vaqtincha yonida turishi mumkin).
 */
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
// Kod versiyasi: O'rnatish.gs shu bilan mosligini tekshiradi. Ikkala fayl doim birga yangilanadi.
var KOD_VERSIYA = 5;

var SH = {
  BELL: '🔔 Ogohlantirishlar',
  NUM: 'Raqamlar',
  HIST: 'Tarif tarixi',
  TARIFF: 'Tariflar',
  INV: 'Fakturalar',
  BASE: 'Xodimlar bazasi',
  SERV: "Qo'shimcha xizmatlar",
  USHL: 'Ushlanmasin davrlari',
  ARXIV: 'Ushlanma arxivi'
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
var SERV_HEADERS = ['Raqam', 'Xizmat', 'Oylik summa', 'Boshlanish sanasi', 'Necha oy', 'Tugash oyi', 'Kiritilgan', 'Izoh'];
var USHL_HEADERS = ['Raqam', 'Ushlanmasin (shu kundan)', 'Qayta ochilgan (shu kundan hisob)', 'Sabab'];
var ARXIV_HEADERS = ['Oy', 'Tur', 'Raqam', 'FIO', 'Bazaviy', "Qo'shimcha", 'Tuzatish', 'Jami', 'Hisoblangan'];

// Standart Ucell tariflari (o'rnatishda Tariflar varag'i bo'sh bo'lsa yoziladi; keyin jadvalda o'zgartiriladi)
var STANDART_TARIFLAR = [
  ['Для Бизнеса 25', 25000], ['Для Бизнеса 35', 35000], ['Для Бизнеса 45', 45000], ['Для Бизнеса 65', 65000],
  ['Для Бизнеса 80', 80000], ['Для Бизнеса 100', 100000], ['For Business 25', 25000], ['For Business 45', 45000],
  ['For Business 150', 150000], ['Voice of Business', 20000], ['Biznes ovozi', 20000], ['M2M Humo', 9500],
  ['Maqsad 50', 50000], ['Maqsad Lite PO', 35000], ['Maqsad Pro PO', 70000], ['Maqsad Max PO', 100000],
  ['Vatanparvar 30', 35000], ['Manager', 30000], ['Smart Business XS', 36000], ['MIB S', 50000],
  ['Internet 1', 35000], ['3 Гига', 25000], ['15 Гига', 50000]
];

// Ucell oylik internet to'plamlari (avtomatik yangilanadigan) — Tariflar varag'ining D:E ustunlariga yoziladi
var STANDART_INTERNET = [
  ['1 GB', 10000], ['3 GB', 17000], ['5 GB', 25000], ['10 GB', 40000], ['20 GB', 60000], ['30 GB', 75000],
  ['50 GB', 85000], ['60 GB', 90000], ['75 GB', 99000], ['100 GB', 130000], ['150 GB', 169000],
  ['200 GB', 199000], ['250 GB', 225000]
];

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
    .addItem('📤 Faktura yuklash (Excel)', 'fakturaYuklashOynasi')
    .addItem('📄 Fakturalarni tekshirish (havolalarni o\'qish)', 'fakturalarniTekshirish')
    .addItem('🔍 Fakturani raqamlar bo\'yicha solishtirish', 'fakturaSolishtirMenyu')
    .addSeparator()
    .addItem('✏️ Tarif va xizmat', 'tarifVaXizmatOynasi')
    .addItem('➕ Yangi raqam qo\'shish', 'yangiRaqamOynasi')
    .addItem('🔄 Barcha ma\'lumotlarni yangilash', 'hammasiniYangilash')
    .addSeparator()
    .addItem('👥 Xodimlar bazasini tekshirish', 'bazaniTekshirish')
    .addItem('📥 Raqamlarni import qilish (boshqa fayldan)', 'raqamlarniImport')
    .addSeparator()
    .addItem('🧩 O\'rnatish (yangi jadval)', 'ornatish')
    .addItem('⚙️ Formatlarni qayta sozlash', 'sozlash')
    .addToUi();
  // Bir martalik ko'chirish fayli (BirMartalik_Kochirish.gs) qo'yilgan bo'lsa — alohida menyu
  if (typeof noyabrKochirishOynasi === 'function') {
    ui.createMenu('📥 Ko\'chirish').addItem('📥 Noyabr ro\'yxatini ko\'chirish (bir martalik)', 'noyabrKochirishOynasi').addToUi();
  }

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
  // Tariflar varag'i Raqamlar'dan oldin kerak (tarif ro'yxati uchun); bo'sh bo'lsa standart tariflar yoziladi
  var t0 = varaqOlish_(ss, SH.TARIFF, ['Tarif', 'Oylik narx']);
  if (!t0.getRange('A2').getValue()) t0.getRange(2, 1, STANDART_TARIFLAR.length, 2).setValues(STANDART_TARIFLAR);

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

  // Tariflar (A:B) va internet to'plamlari (D:E)
  var tar = varaqOlish_(ss, SH.TARIFF, ['Tarif', 'Oylik narx']);
  tar.getRange('B2:B').setNumberFormat(PUL_FORMAT);
  if (!tar.getRange('D1').getValue()) tar.getRange('D1:E1').setValues([["Internet to'plami", 'Narx']]);
  tar.getRange('D1:E1').setFontWeight('bold').setBackground('#6a1b9a').setFontColor('#ffffff');
  if (!tar.getRange('D2').getValue()) tar.getRange(2, 4, STANDART_INTERNET.length, 2).setValues(STANDART_INTERNET);
  tar.getRange('E2:E').setNumberFormat(PUL_FORMAT);
  tar.setColumnWidth(1, 180); tar.setColumnWidth(3, 30); tar.setColumnWidth(4, 160);

  // Qo'shimcha xizmatlar, Ushlanmasin davrlari, Ushlanma arxivi
  var serv = varaqOlish_(ss, SH.SERV, SERV_HEADERS);
  serv.getRange('A2:A').setNumberFormat('@'); serv.getRange('C2:C').setNumberFormat(PUL_FORMAT);
  serv.getRange('D2:D').setNumberFormat(SANA_FORMAT); serv.getRange('G2:G').setNumberFormat('dd.mm.yyyy hh:mm');
  serv.setColumnWidth(2, 140); serv.setColumnWidth(8, 300);
  var ushl = varaqOlish_(ss, SH.USHL, USHL_HEADERS);
  ushl.getRange('A2:A').setNumberFormat('@'); ushl.getRange('B2:C').setNumberFormat(SANA_FORMAT);
  ushl.setColumnWidths(2, 2, 180); ushl.setColumnWidth(4, 300);
  var arx = varaqOlish_(ss, SH.ARXIV, ARXIV_HEADERS);
  arx.getRange('C2:C').setNumberFormat('@'); arx.getRange('E2:H').setNumberFormat(PUL_FORMAT);
  arx.getRange('I2:I').setNumberFormat('dd.mm.yyyy hh:mm');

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

  var ui0 = SpreadsheetApp.getUi();
  if (oxirgiRaqamQatori_(num) < 2 && typeof raqamlarniImport === 'function') {
    var imp = ui0.alert('Raqamlar varag\'i bo\'sh',
      'Raqamlar va ularning egalarini (xodimlarni) boshqa fayldan hozir ko\'chiramizmi?\n\n' +
      'Manba: avvalgi "Ucell ushlanma" jadvali (hammasi to\'liq ko\'chadi) yoki oddiy ro\'yxat (Nomer / Tarif / FIO).\n' +
      'Manba fayl shu akkauntga kamida "Ko\'ruvchi" huquqi bilan ochiq bo\'lishi kerak.', ui0.ButtonSet.YES_NO);
    if (imp === ui0.Button.YES) { raqamlarniImport(); return; }
  }
  SpreadsheetApp.getUi().alert('Sozlash tugadi ✅\n\n' +
    '1) "' + SH.BASE + '" varag\'idagi bazalar shu akkauntga ochiq bo\'lishi kerak (kamida Ko\'ruvchi).\n' +
    '2) Ucell fakturasini: 📱 Ucell hisob → 📤 Faktura yuklash (Excel).\n' +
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

// ====================== onEdit: avto summa, tarif tarixi, ushlanmasin davrlari ======================
function onEdit(e) {
  try {
    var sh = e.range.getSheet();
    if (sh.getName() !== SH.NUM || e.range.getLastRow() < 2) return;
    var ss = sh.getParent();
    var r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow(), rn = r2 - r1 + 1;
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    function ichida(c) { return c >= c1 && c <= c2; }
    var bitta = rn === 1 && c1 === c2;

    // 1) Tarif yozildi / nusxalab qo'yildi → oylik to'lov Tariflar'dan
    if (ichida(C.TARIF)) {
      var v = sh.getRange(r1, 1, rn, NUM_HEADERS.length).getValues();
      var narxlar = tariflarXaritasi_(ss), sOut = [], tarixQator = [], ozgardi = false;
      var bugun = new Date(); bugun.setHours(0, 0, 0, 0);
      v.forEach(function (r) {
        var narx = narxlar[tarifKalit(r[C.TARIF - 1])];
        var eski = r[C.SUMMA - 1];
        if (narx === undefined || !r[C.TARIF - 1]) { sOut.push([eski]); return; }
        if (eski === '' || eski === null) { sOut.push([narx]); ozgardi = true; return; }
        if (Number(eski) !== narx && raqamNorm(r[C.RAQAM - 1])) {
          // mavjud raqamning tarifi almashtirildi → summa yangilanadi va tarixga yoziladi (sana: bugun)
          tarixQator.push([raqamNorm(r[C.RAQAM - 1]), bugun, bitta && e.oldValue !== undefined ? e.oldValue : '', Number(eski),
            r[C.TARIF - 1], narx, new Date(), 'Raqamlar varag\'ida tarif almashtirildi — sanani tekshiring']);
          sOut.push([narx]); ozgardi = true; return;
        }
        sOut.push([eski]);
      });
      if (ozgardi) sh.getRange(r1, C.SUMMA, rn, 1).setValues(sOut);
      if (tarixQator.length) {
        var hist = ss.getSheetByName(SH.HIST);
        hist.getRange(hist.getLastRow() + 1, 1, tarixQator.length, tarixQator[0].length).setValues(tarixQator);
        ss.toast(tarixQator.length + ' ta raqamda tarif almashtirildi (sana: bugun). Boshqa sanadan bo\'lsa "' + SH.HIST +
          '" varag\'ida tuzating yoki "✏️ Tarif va xizmat" dan foydalaning.', 'Tarif o\'zgardi', 10);
      }
    }

    // 2) Summa qo'lda o'zgartirildi → tarif tarixiga yoziladi
    if (bitta && c1 === C.SUMMA && e.oldValue !== undefined && e.oldValue !== '' && Number(e.oldValue) !== Number(e.value)) {
      var raqam = raqamNorm(sh.getRange(r1, C.RAQAM).getDisplayValue());
      if (raqam) {
        var bg = new Date(); bg.setHours(0, 0, 0, 0);
        ss.getSheetByName(SH.HIST).appendRow([raqam, bg, sh.getRange(r1, C.TARIF).getValue(), Number(e.oldValue),
          sh.getRange(r1, C.TARIF).getValue(), Number(e.value), new Date(), 'Raqamlar varag\'ida qo\'lda o\'zgartirildi — sanani tekshiring']);
        ss.toast('Tarif tarixi yozildi (sana: bugun). Boshqa sanadan bo\'lsa "' + SH.HIST + '" varag\'ida tuzating.', 'Summa o\'zgardi', 8);
      }
    }

    // 3) Ushlanmasin ✓ qo'yildi / olindi → davr ochiladi / yopiladi
    if (ichida(C.USHLANMASIN)) ushlanmasinDavrlari_(ss, sh.getRange(r1, 1, rn, NUM_HEADERS.length).getValues(),
      bitta ? String(e.oldValue).toUpperCase() === 'TRUE' : null);

    // 4) Egasi yozilsa "Egasi aniqlanmagan" belgisi olinadi
    if (ichida(C.FIO)) {
      var fv = sh.getRange(r1, C.FIO, rn, 1).getValues(), jv = sh.getRange(r1, C.BAZADA, rn, 1).getValues(), oz = false;
      for (var q = 0; q < rn; q++) if (String(fv[q][0]).trim() && jv[q][0] === EGASI_YOQ) { jv[q][0] = ''; oz = true; }
      if (oz) sh.getRange(r1, C.BAZADA, rn, 1).setValues(jv);
    }

    // 5) 🔔 ro'yxati
    if ([C.FIO, C.OCHIR, C.BOSH, C.ISTISNO, C.BAZADA, C.RAQAM].some(ichida)) ogohlantirishniYangilash_(ss);
  } catch (err) {}
}

/**
 * Raqamlar qatorlaridagi Ushlanmasin belgisiga qarab davrlarni ochadi/yopadi.
 * eskiBelgi: bitta katak tahrirlanganda eski qiymat (true/false); bir nechta katakda null —
 * u holda faqat ilgari davri bo'lgan raqamlarga yangi davr ochiladi (eski ✓ larning ma'nosi buzilmasin).
 */
function ushlanmasinDavrlari_(ss, qatorlar, eskiBelgi) {
  var u = ss.getSheetByName(SH.USHL) || varaqOlish_(ss, SH.USHL, USHL_HEADERS);
  var n = u.getLastRow() - 1;
  var v = n > 0 ? u.getRange(2, 1, n, 3).getValues() : [];
  var ochiq = {}, tarixi = {};
  v.forEach(function (r, i) { var k = raqamNorm(r[0]); if (!k) return; tarixi[k] = true; if (!r[2]) ochiq[k] = i + 2; });
  var bugun = new Date(); bugun.setHours(0, 0, 0, 0);
  var yangi = [];
  qatorlar.forEach(function (r) {
    var k = raqamNorm(r[C.RAQAM - 1]);
    if (!k) return;
    var ochilsinmi = eskiBelgi === null || eskiBelgi === undefined ? tarixi[k] : !eskiBelgi;
    if (r[C.USHLANMASIN - 1] === true && !ochiq[k] && ochilsinmi) { yangi.push([k, bugun, '', '']); ochiq[k] = -1; }
    if (r[C.USHLANMASIN - 1] !== true && ochiq[k] > 0) { u.getRange(ochiq[k], 3).setValue(bugun); delete ochiq[k]; }
  });
  if (yangi.length) {
    u.getRange(u.getLastRow() + 1, 1, yangi.length, 1).setNumberFormat('@');
    u.getRange(u.getLastRow() + 1, 1, yangi.length, 4).setValues(yangi);
    ss.toast('Ushlanmasin: bugundan boshlab pul hisoblanmaydi. Sababini "' + SH.USHL + '" varag\'iga yozishingiz mumkin.', 'Ushlanmasin', 8);
  }
}

function tariflarXaritasi_(ss) {
  var t = ss.getSheetByName(SH.TARIFF), x = {};
  if (!t || t.getLastRow() < 2) return x;
  t.getRange(2, 1, t.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (r[0] && r[1] !== '' && !isNaN(Number(r[1]))) x[tarifKalit(r[0])] = Number(r[1]);
  });
  return x;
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

// ====================== TARIF VA XIZMAT OYNASI ======================
function tarifVaXizmatOynasi() {
  var html = HtmlService.createHtmlOutput(formaHtml_('tarif')).setWidth(400).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Tarif va xizmat');
}
function tarifOzgartirishOynasi() { tarifVaXizmatOynasi(); } // eski menyu nomi uchun

function yangiRaqamOynasi() {
  var html = HtmlService.createHtmlOutput(formaHtml_('yangi')).setWidth(400).setHeight(480);
  SpreadsheetApp.getUi().showModalDialog(html, 'Yangi raqam qo\'shish');
}

function tariflarRoyxati() {
  var t = SpreadsheetApp.getActive().getSheetByName(SH.TARIFF);
  if (!t || t.getLastRow() < 2) return { tarif: [], xizmat: [] };
  var v = t.getRange(2, 1, t.getLastRow() - 1, 5).getValues();
  return {
    tarif: v.filter(function (r) { return r[0]; }).map(function (r) { return [String(r[0]), r[1]]; }),
    xizmat: v.filter(function (r) { return r[3]; }).map(function (r) { return [String(r[3]), r[4]]; })
  };
}

function formaHtml_(tur) {
  var bugun = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var css = '<style>body{font-family:Arial;font-size:13px}label{display:block;margin-top:8px;color:#444}' +
    'input,select{width:100%;padding:6px;box-sizing:border-box}button{margin-top:14px;padding:8px 16px;' +
    'background:#1f4e79;color:#fff;border:0;border-radius:4px;cursor:pointer}#x{color:#c00000;margin-top:8px}' +
    '.tab{display:flex;gap:6px;margin-bottom:6px}.tab button{flex:1;margin:0;background:#ddd;color:#222}.tab button.on{background:#1f4e79;color:#fff}' +
    '.yoq{display:none}</style>';
  var js = '<script>var T={tarif:[],xizmat:[]},R="' + tur + '";' +
    'function $(i){return document.getElementById(i)}' +
    'google.script.run.withSuccessHandler(function(t){T=t;' +
    'if($("tarif"))$("tarif").innerHTML="<option></option>"+t.tarif.map(function(r){return "<option>"+r[0]+"</option>"}).join("");' +
    'if($("xizmat"))$("xizmat").innerHTML="<option></option>"+t.xizmat.map(function(r){return "<option>"+r[0]+"</option>"}).join("");}).tariflarRoyxati();' +
    'function narx(ro,sel,inp){var v=$(sel).value;T[ro].forEach(function(r){if(r[0]==v)$(inp).value=r[1]})}' +
    'function rejim(r){R=r;$("bTarif").className=r=="tarif"?"on":"";$("bXizmat").className=r=="xizmat"?"on":"";' +
    '$("qTarif").className=r=="tarif"?"":"yoq";$("qXizmat").className=r=="xizmat"?"":"yoq"}' +
    'function saqla(){var o={tur:R};["raqam","fio","tarif","summa","sana","izoh","xizmat","xsumma","xsana","oylar"].forEach(function(k){if($(k))o[k]=$(k).value});' +
    '$("x").innerText="Saqlanmoqda...";' +
    'google.script.run.withSuccessHandler(function(m){$("x").innerText=m;if(m.indexOf("✅")==0)setTimeout(function(){google.script.host.close()},1500)})' +
    '.withFailureHandler(function(e){$("x").innerText=e.message}).formaniSaqlash(o)}</script>';
  var f;
  if (tur === 'yangi') {
    f = '<label>Raqam</label><input id="raqam" placeholder="998931234567">' +
      '<label>FIO (egasi)</label><input id="fio">' +
      '<label>Tarif</label><select id="tarif" onchange="narx(\'tarif\',\'tarif\',\'summa\')"></select>' +
      '<label>Oylik to\'lov</label><input id="summa" type="number">' +
      '<label>Faollashtirilgan sana</label><input id="sana" type="date" value="' + bugun + '">' +
      '<label>Izoh</label><input id="izoh">';
  } else {
    f = '<div class="tab"><button id="bTarif" class="on" onclick="rejim(\'tarif\')">Tarifni almashtirish</button>' +
      '<button id="bXizmat" onclick="rejim(\'xizmat\')">Xizmat qo\'shish</button></div>' +
      '<label>Raqam</label><input id="raqam" placeholder="998931234567">' +
      '<div id="qTarif"><label>Yangi tarif</label><select id="tarif" onchange="narx(\'tarif\',\'tarif\',\'summa\')"></select>' +
      '<label>Yangi oylik to\'lov</label><input id="summa" type="number">' +
      '<label>Qaysi sanadan</label><input id="sana" type="date" value="' + bugun + '"></div>' +
      '<div id="qXizmat" class="yoq"><label>Xizmat (internet to\'plami)</label><select id="xizmat" onchange="narx(\'xizmat\',\'xizmat\',\'xsumma\')"></select>' +
      '<label>Oylik summa</label><input id="xsumma" type="number">' +
      '<label>Qaysi sanadan</label><input id="xsana" type="date" value="' + bugun + '">' +
      '<label>Necha oyga</label><input id="oylar" type="number" min="1" value="1"></div>' +
      '<label>Izoh</label><input id="izoh">';
  }
  return css + f + '<button onclick="saqla()">Saqlash</button><div id="x"></div>' + js;
}

function xizmatniSaqlash_(ss, raqam, o) {
  if (!o.xizmat) return 'Xizmat tanlanmagan';
  if (!(Number(o.xsumma) > 0)) return 'Summa kiritilmagan';
  if (!o.xsana) return 'Sana kiritilmagan';
  var num = ss.getSheetByName(SH.NUM);
  var bor = num.getLastRow() > 1 && num.getRange(2, C.RAQAM, num.getLastRow() - 1, 1).getValues()
    .some(function (r) { return raqamNorm(r[0]) === raqam; });
  if (!bor) return 'Raqam Raqamlar varag\'ida topilmadi';
  var p = o.xsana.split('-');
  var sana = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  var oylar = Math.max(1, Math.round(Number(o.oylar) || 1));
  var tug = new Date(sana.getFullYear(), sana.getMonth() + oylar - 1, 1);
  var tugOy = Utilities.formatDate(tug, TZ, 'yyyy-MM');
  var serv = ss.getSheetByName(SH.SERV) || varaqOlish_(ss, SH.SERV, SERV_HEADERS);
  var r = serv.getLastRow() + 1;
  serv.getRange(r, 1).setNumberFormat('@');
  serv.getRange(r, 1, 1, SERV_HEADERS.length).setValues([[raqam, o.xizmat, Number(o.xsumma), sana, oylar, tugOy, new Date(), o.izoh || '']]);
  return '✅ Xizmat qo\'shildi: ' + o.xizmat + ' — ' + o.xsumma + ' so\'m × ' + oylar + ' oy (' +
    Utilities.formatDate(sana, TZ, 'MM.yyyy') + ' — ' + Utilities.formatDate(tug, TZ, 'MM.yyyy') + ')';
}

function formaniSaqlash(o) {
  var ss = SpreadsheetApp.getActive();
  var num = ss.getSheetByName(SH.NUM);
  var raqam = raqamNorm(o.raqam);
  if (!raqam) return 'Raqam noto\'g\'ri';
  if (o.tur === 'xizmat') return xizmatniSaqlash_(ss, raqam, o);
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
    num.getRange(r, C.USHLANMASIN, 1, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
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
      var sol = fakturaTekshiruvi_(ss, f);
      xabar.push(f.davr + ': ' + Object.keys(f.raqamlar).length + ' ta raqam' +
        (yangi ? ' — ' + yangi + ' ta YANGI raqam Raqamlar\'ga qo\'shildi (egasi aniqlanmagan 🔔)' : '') +
        ' — ⚠️ farqi bor: ' + sol.soni.farq + ' ta ("' + sol.varaq + '")');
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
    id = excelniOgir_(id, file.getName());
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
  num.getRange(start, C.USHLANMASIN, qatorlar.length, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  num.getRange(start, C.SUMMA, qatorlar.length, 1).setNumberFormat(PUL_FORMAT);
  num.getRange(start, C.FAOL, qatorlar.length, 3).setNumberFormat(SANA_FORMAT);
  num.getRange(start, 1, qatorlar.length, NUM_HEADERS.length).setBackground('#fff3cd');
  ogohlantirishniYangilash_(ss);
  return qatorlar.length;
}

/** Drive'dagi Excel faylni Google Sheets nusxasiga o'giradi, yangi ID qaytaradi (to'liq Drive ruxsati kerak) */
function excelniOgir_(id, nom) {
  var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true', {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ mimeType: MimeType.GOOGLE_SHEETS, name: String(nom).replace(/\.xlsx?$/i, '') + ' (Google Sheets)' }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    var t = res.getContentText();
    throw new Error(/insufficient|scope/i.test(t)
      ? 'Drive ruxsati yetarli emas. Apps Script\'da istalgan funksiyani bir marta ishga tushirib, Google ruxsatini qayta bering.'
      : 'Excel faylni Google Sheets\'ga o\'girib bo\'lmadi: ' + t.slice(0, 200));
  }
  return JSON.parse(res.getContentText()).id;
}

// ====================== 📤 FAKTURA YUKLASH (kompyuterdan Excel) ======================
function fakturaYuklashOynasi() {
  var html = HtmlService.createHtmlOutput(
    '<style>body{font-family:Arial;font-size:13px}button{margin-top:14px;padding:8px 16px;background:#1f4e79;color:#fff;border:0;border-radius:4px}' +
    '#x{margin-top:10px;white-space:pre-wrap}</style>' +
    '<p>Ucell fakturasini tanlang (.xlsx / .xls). Fayl Drive\'ga yuklanadi, Google Sheets\'ga o\'giriladi va "' + SH.INV + '" varag\'iga qo\'shiladi.</p>' +
    '<input type="file" id="f" accept=".xlsx,.xls"><br><button id="b" onclick="yukla()">Yuklash</button><div id="x"></div>' +
    '<script>function yukla(){var f=document.getElementById("f").files[0];if(!f){document.getElementById("x").innerText="Fayl tanlanmagan";return}' +
    'document.getElementById("b").disabled=true;document.getElementById("x").innerText="Yuklanmoqda... (bir oz kuting)";' +
    'var r=new FileReader();r.onload=function(){var b64=r.result.split(",")[1];' +
    'google.script.run.withSuccessHandler(function(m){document.getElementById("x").innerText=m;document.getElementById("b").disabled=false})' +
    '.withFailureHandler(function(e){document.getElementById("x").innerText="❌ "+e.message;document.getElementById("b").disabled=false})' +
    '.fakturaYuklash(f.name,b64)};r.readAsDataURL(f)}</script>').setWidth(460).setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(html, '📤 Faktura yuklash');
}

function fakturaYuklash(nom, b64) {
  var ss = SpreadsheetApp.getActive();
  var mime = /\.xls$/i.test(nom) ? 'application/vnd.ms-excel' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, nom);
  var papka = null;
  try { var it = DriveApp.getFileById(ss.getId()).getParents(); if (it.hasNext()) papka = it.next(); } catch (e) {}
  var file;
  try { file = papka ? papka.createFile(blob) : DriveApp.createFile(blob); } catch (e) { file = DriveApp.createFile(blob); papka = null; }
  var id = excelniOgir_(file.getId(), nom);
  if (papka) { try { DriveApp.getFileById(id).moveTo(papka); } catch (e) {} }
  var url = 'https://docs.google.com/spreadsheets/d/' + id;
  var f = fakturaOqish_(url);
  var inv = ss.getSheetByName(SH.INV);
  var jami = 0; Object.keys(f.raqamlar).forEach(function (k) { jami += f.raqamlar[k].itogo; });
  var qator = inv.getLastRow() + 1;
  if (inv.getLastRow() > 1) inv.getRange(2, 2, inv.getLastRow() - 1, 1).getValues().forEach(function (r, i) {
    if (String(r[0]) === f.davr) qator = i + 2; // shu davr qayta yuklansa — almashtiriladi
  });
  inv.getRange(qator, 1, 1, 5).setValues([[url, f.davr, Object.keys(f.raqamlar).length, jami,
    '✅ Yuklandi ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + ' (' + nom + ')']]);
  inv.getRange(qator, 4).setNumberFormat(PUL_FORMAT);
  var yangi = yangiRaqamlarniQoshish_(ss, f);
  var sol = fakturaTekshiruvi_(ss, f);
  return '✅ ' + oyNomi(f.davr) + ' fakturasi yuklandi: ' + Object.keys(f.raqamlar).length + ' ta raqam, jami ИТОГО ' + pul(jami) +
    '\n\n🔍 Raqamlar bo\'yicha solishtirish: ✅ mos ' + sol.soni.mos + ' ta, ⚠️ farqi bor ' + sol.soni.farq + ' ta' +
    (sol.turlar ? '\n' + sol.turlar : '') + '\nTafsiloti: "' + sol.varaq + '" varag\'ida.' +
    (yangi ? '\n🔔 ' + yangi + ' ta yangi raqam Raqamlar\'ga qo\'shildi (egasi aniqlanmagan).' : '') +
    '\n\nKeyingi qadam: 💰 Oylik ushlanmani hisoblash (' + oyNomi(oyQosh(f.davr, 1)) + ').';
}

/** Fakturani raqamlar bo'yicha solishtirib, "Faktura tekshiruvi YYYY-MM" varag'iga yozadi */
function fakturaTekshiruvi_(ss, f) {
  var num = ss.getSheetByName(SH.NUM);
  var oxir = oxirgiRaqamQatori_(num);
  var raqamlar = oxir >= 2 ? num.getRange(2, 1, oxir - 1, NUM_HEADERS.length).getValues() : [];
  function oqi(nom, ust) { var sh = ss.getSheetByName(nom); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ust).getValues() : []; }
  var tar = ss.getSheetByName(SH.TARIFF);
  var internet = tar && tar.getLastRow() > 1 ? tar.getRange(2, 4, tar.getLastRow() - 1, 2).getValues().filter(function (r) { return r[0]; }) : [];
  var res = fakturaSolishtir(f, raqamlar, { tarixRows: oqi(SH.HIST, 6), xizmatRows: oqi(SH.SERV, 5),
    narxlar: tariflarXaritasi_(ss), internet: internet });

  var nom = 'Faktura tekshiruvi ' + f.davr;
  var eski = ss.getSheetByName(nom); if (eski) ss.deleteSheet(eski);
  var sh = ss.insertSheet(nom);
  sh.getRange('A1').setValue('🔍 ' + oyNomi(f.davr) + ' fakturasi — raqamlar bo\'yicha solishtirish').setFontSize(13).setFontWeight('bold');
  sh.getRange('A2').setValue('✅ mos: ' + res.soni.mos + '   ⚠️ farqi bor: ' + res.soni.farq + '   (tekshirildi: ' +
    Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + ')').setFontColor('#555555');
  var h = ['Holat', 'Raqam', 'FIO', 'Tarif (bazada)', 'Tarif (fakturada)', 'Oylik to\'lov (biz hisoblagan)',
    'Oylik to\'lov (fakturada, Услуги)', 'Farq', 'Izoh'];
  sh.getRange(4, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#ffffff').setWrap(true);
  var v = res.qatorlar.map(function (x) { return [x.holat, x.raqam, x.fio, x.bazaTarif, x.fTarif, x.bizOylik, x.fOylik, x.farq, x.muammo]; });
  if (v.length) {
    sh.getRange(5, 2, v.length, 1).setNumberFormat('@');
    sh.getRange(5, 1, v.length, h.length).setValues(v);
    sh.getRange(5, 6, v.length, 3).setNumberFormat(PUL_FORMAT);
    if (res.soni.farq) sh.getRange(5, 1, res.soni.farq, h.length).setBackground('#fff3cd');
  }
  sh.setFrozenRows(4);
  sh.setColumnWidth(1, 50); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 280); sh.setColumnWidths(4, 2, 140);
  sh.setColumnWidths(6, 3, 120); sh.setColumnWidth(9, 480);
  if (v.length) sh.getRange(4, 1, v.length + 1, h.length).createFilter();

  // Turlar bo'yicha qisqacha
  var tur = {};
  res.qatorlar.forEach(function (x) {
    if (x.holat !== '⚠️') return;
    x.muammo.split('; ').forEach(function (m) {
      var k = /^Tarif o'zgargan/.test(m) ? 'Tarif o\'zgargan' : /^Oylik to'lov farqi/.test(m) ? 'Tarif narxi bazadagidan farq qiladi' :
        /KO'P/.test(m) ? 'Fakturada oylik to\'lov ko\'p' : /KAM/.test(m) ? 'Fakturada oylik to\'lov kam' :
        /fakturasida yo'q/.test(m) ? 'Fakturada yo\'q' : /Bazada yo'q/.test(m) ? 'Bazada yo\'q (yangi)' : 'Boshqa';
      tur[k] = (tur[k] || 0) + 1;
    });
  });
  res.turlar = Object.keys(tur).map(function (k) { return '• ' + k + ': ' + tur[k]; }).join('\n');
  res.varaq = nom;
  return res;
}

function fakturaSolishtirMenyu() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  var inv = ss.getSheetByName(SH.INV);
  var v = inv && inv.getLastRow() > 1 ? inv.getRange(2, 1, inv.getLastRow() - 1, 2).getValues().filter(function (r) { return r[0]; }) : [];
  if (!v.length) { ui.alert('Avval fakturani yuklang: 📤 Faktura yuklash (Excel).'); return; }
  var davrlar = v.map(function (r) { return String(r[1]); }).filter(function (d) { return /^\d{4}-\d{2}$/.test(d); }).sort();
  var std = davrlar[davrlar.length - 1] || '';
  var p = ui.prompt('🔍 Fakturani solishtirish', 'Qaysi oy fakturasi? (YYYY-MM)\nBo\'sh qoldirsangiz: ' + std, ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  var davr = (p.getResponseText() || '').trim() || std;
  var qator = v.filter(function (r) { return String(r[1]) === davr; })[0];
  if (!qator) { ui.alert(davr + ' davri uchun faktura topilmadi.'); return; }
  var f = fakturaOqish_(String(qator[0]));
  var yangi = yangiRaqamlarniQoshish_(ss, f);
  var res = fakturaTekshiruvi_(ss, f);
  ss.setActiveSheet(ss.getSheetByName(res.varaq));
  ui.alert('🔍 ' + oyNomi(f.davr) + ' fakturasi', '✅ mos: ' + res.soni.mos + ' ta\n⚠️ farqi bor: ' + res.soni.farq + ' ta\n' +
    (res.turlar || '') + (yangi ? '\n\n🔔 ' + yangi + ' ta yangi raqam Raqamlar\'ga qo\'shildi.' : ''), ui.ButtonSet.OK);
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

// ====================== 🔄 BARCHA MA'LUMOTLARNI YANGILASH ======================
function hammasiniYangilash() {
  var ss = SpreadsheetApp.getActive();
  var num = ss.getSheetByName(SH.NUM);
  var oxir = oxirgiRaqamQatori_(num);
  var xabar = [];
  if (oxir >= 2) {
    var n = oxir - 1;
    var v = num.getRange(2, 1, n, NUM_HEADERS.length).getValues();
    var narxlar = tariflarXaritasi_(ss);
    var summa = [], holat = [], toldi = 0, egasiz = 0, narxsiz = [];
    v.forEach(function (r) {
      var s0 = r[C.SUMMA - 1], k = tarifKalit(r[C.TARIF - 1]);
      if ((s0 === '' || s0 === null) && r[C.TARIF - 1]) {
        if (narxlar[k] !== undefined) { s0 = narxlar[k]; toldi++; } else if (narxsiz.indexOf(r[C.TARIF - 1]) < 0) narxsiz.push(r[C.TARIF - 1]);
      }
      summa.push([s0]);
      var j = r[C.BAZADA - 1];
      if (raqamNorm(r[C.RAQAM - 1]) && !String(r[C.FIO - 1]).trim()) { j = EGASI_YOQ; egasiz++; }
      else if (j === EGASI_YOQ) j = '';
      holat.push([j]);
    });
    num.getRange(2, C.SUMMA, n, 1).setValues(summa);
    num.getRange(2, C.BAZADA, n, 1).setValues(holat);
    num.getRange(2, C.USHLANMASIN, n, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    xabar.push('Oylik to\'lov to\'ldirildi: ' + toldi + ' ta qator');
    if (narxsiz.length) xabar.push('⚠️ Tariflar varag\'ida narxi yo\'q tariflar: ' + narxsiz.join(', '));
    xabar.push('Egasi aniqlanmagan raqamlar: ' + egasiz);
  }
  var bell = ogohlantirishniYangilash_(ss);
  xabar.push('🔔 Ogohlantirishlar: ' + bell);
  SpreadsheetApp.getUi().alert('🔄 Yangilandi', xabar.join('\n') +
    '\n\nXodimlar bazasini ham tekshirish uchun: 🔔 → Qayta tekshirish.', SpreadsheetApp.getUi().ButtonSet.OK);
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
  function oqi(nom, ust) { var sh = ss.getSheetByName(nom); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ust).getValues() : []; }
  var tar = ss.getSheetByName(SH.TARIFF);
  var internet = tar && tar.getLastRow() > 1 ? tar.getRange(2, 4, tar.getLastRow() - 1, 2).getValues().filter(function (r) { return r[0]; }) : [];
  var arxSh = ss.getSheetByName(SH.ARXIV) || varaqOlish_(ss, SH.ARXIV, ARXIV_HEADERS);
  var arxivRows = oqi(SH.ARXIV, ARXIV_HEADERS.length);
  if (!arxivRows.some(function (r) { return String(r[0]) === oldingi; })) {
    var dv = ui.alert('O\'tgan oy arxivi yo\'q', oyNomi(oldingi) + ' ushlanmasi arxivda topilmadi — o\'tgan oy tuzatishi (tarif arzonlashgani va h.k.) ' +
      'bu safar hisoblanmaydi. Bu birinchi hisob bo\'lsa — normal holat. Davom etamizmi?', ui.ButtonSet.YES_NO);
    if (dv !== ui.Button.YES) return;
  }

  var natija = hisobla(raqamlar, tarix, faktura, oy, {
    xizmatRows: oqi(SH.SERV, 5), ushlRows: oqi(SH.USHL, 3), arxivRows: arxivRows, internet: internet });

  // Arxiv: shu oyning eski yozuvlari o'chiriladi va yangisi yoziladi (keyingi oy tuzatishi uchun)
  var qoldi = arxivRows.filter(function (r) { return String(r[0]) !== oy; });
  var hozir = new Date();
  var yangiArx = qoldi.concat(natija.arxiv.map(function (r) { return r.concat([hozir]); }));
  if (arxSh.getLastRow() > 1) arxSh.getRange(2, 1, arxSh.getLastRow() - 1, ARXIV_HEADERS.length).clearContent();
  if (yangiArx.length) {
    arxSh.getRange(2, 1, yangiArx.length, 1).setNumberFormat('@');
    arxSh.getRange(2, 1, yangiArx.length, ARXIV_HEADERS.length).setValues(yangiArx.map(function (r) { r[0] = String(r[0]); return r; }));
  }

  // Raqamlar varag'idagi "Oxirgi qo'shimcha" ustuni
  if (faktura && raqamlar.length) {
    num.getRange(2, C.QOSHIMCHA, raqamlar.length, 1).setValues(natija.qoshimchaUstun);
    num.getRange(1, C.QOSHIMCHA).setValue("Qo'shimcha (" + oyNomi(oldingi) + ')');
  }

  natijaniYozish_(ss, oy, oldingi, natija, !!faktura);
  ui.alert('✅ ' + oyNomi(oy) + ' ushlanmasi hisoblandi',
    'Xodimlar: ' + natija.xodimlar.length + '\nJami ushlanma: ' + pul(natija.jami.jami) +
    '\n  bazaviy: ' + pul(natija.jami.baza) + '\n  qo\'shimcha (' + oyNomi(oldingi) + '): ' + pul(natija.jami.qosh) +
    (natija.jami.tuz ? '\n  o\'tgan oy tuzatishi: ' + pul(natija.jami.tuz) : '') +
    (natija.jami.oldQarz ? '\n  o\'tgan oydan xodimlarga qarz: ' + pul(natija.jami.oldQarz) : '') +
    (natija.jami.qarz ? '\n  ⚠️ keyingi oyga o\'tgan xodim qarzi: ' + pul(natija.jami.qarz) : '') +
    (natija.xizmatXabar ? '\n\n📶 ' + natija.xizmatXabar + ' ta raqamda fakturadagi qo\'shimcha xizmat ro\'yxatga mos emas (Tekshiruv\'da).' : '') +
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
  var h = ['№', 'FIO', 'Raqamlar', 'Soni', 'Bazaviy (' + oyNomi(oy) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')',
    'O\'tgan oy tuzatishi', 'O\'tgan oydan qarz', 'JAMI USHLANMA', 'Xodimga qarz (keyingi oyga)', 'Izoh'];
  u.getRange(3, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var rows = n.xodimlar.map(function (x, i) {
    return [i + 1, x.fio, x.raqamlar.join(', '), x.raqamlar.length, x.baza, x.qosh, x.tuz, x.oldQarz, x.jami, x.qarz, x.izoh];
  });
  if (rows.length) u.getRange(4, 1, rows.length, h.length).setValues(rows);
  var t = 4 + rows.length;
  u.getRange(t, 1, 1, h.length).setValues([['', 'JAMI', '', n.xodimlar.reduce(function (s, x) { return s + x.raqamlar.length; }, 0),
    n.jami.baza, n.jami.qosh, n.jami.tuz, n.jami.oldQarz, n.jami.jami, n.jami.qarz, '']]).setFontWeight('bold').setBackground('#d9e1f2');
  u.getRange(4, 5, rows.length + 1, 6).setNumberFormat(PUL_FORMAT);
  u.getRange(4, 9, rows.length + 1, 1).setFontWeight('bold');
  u.getRange(4, 10, rows.length + 1, 1).setFontColor('#c00000');
  u.setFrozenRows(3);
  u.setColumnWidth(1, 40); u.setColumnWidth(2, 300); u.setColumnWidth(3, 260); u.setColumnWidth(4, 50);
  u.setColumnWidths(5, 6, 120); u.setColumnWidth(11, 320);
  u.getRange(4, 3, rows.length, 1).setWrap(true);

  // --- Raqamlar bo'yicha tafsilot
  var d = ss.insertSheet(nomT, 2);
  var dh = ['Raqam', 'FIO', 'Tarif', 'Bazaviy (' + oyNomi(oy) + ')', 'Faktura ИТОГО (' + oyNomi(oldingi) + ')',
    'To\'lov (' + oyNomi(oldingi) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')', 'O\'tgan oy tuzatishi', 'JAMI', 'Izoh'];
  d.getRange(1, 1, 1, dh.length).setValues([dh]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var dr = n.tafsilot.map(function (x) { return [x.raqam, x.fio, x.tarif, x.baza, x.itogo, x.bazaOld, x.qosh, x.tuz, x.jami, x.izoh]; });
  if (dr.length) {
    d.getRange(2, 1, dr.length, 1).setNumberFormat('@');
    d.getRange(2, 1, dr.length, dh.length).setValues(dr);
    d.getRange(2, 4, dr.length + 1, 6).setNumberFormat(PUL_FORMAT);
  }
  var tt = 2 + dr.length;
  d.getRange(tt, 1, 1, dh.length).setValues([['JAMI', '', '', n.jami.baza, n.jami.itogo, n.jami.bazaOld, n.jami.qosh, n.jami.tuz,
    n.tafsilot.reduce(function (s, x) { return s + x.jami; }, 0), '']])
    .setFontWeight('bold').setBackground('#d9e1f2');
  d.setFrozenRows(1);
  d.setColumnWidth(1, 120); d.setColumnWidth(2, 280); d.setColumnWidth(3, 140); d.setColumnWidth(10, 360);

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
 * Bitta raqamning berilgan oy uchun to'lovi (tarif + ro'yxatdagi qo'shimcha xizmatlar).
 * row: Raqamlar qatori; tarix: tarif o'zgarishlari [{sana, eski, yangi}]
 * opt.xizmatlar: [{xizmat, summa, boshOy:'YYYY-MM', oylar}] — har oy to'liq summa
 * opt.toxtash: [{dan:Date, gacha:Date|null}] — Ushlanmasin davrlari (dan ≤ kun < gacha hisoblanmaydi)
 * opt.ushlanmasin: Raqamlar'dagi ✓ (davr yozilmagan bo'lsa — butun vaqt hisoblanmaydi)
 * Qaytaradi: summa (ushlanmasin kunlarisiz), toliq (hammasi), tarifToliq, xizmatToliq, ulush, izoh, faol
 */
function oylikBaza(row, tarix, ym, opt) {
  opt = opt || {};
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1;
  var bosh = new Date(y, m, 1), ohir = new Date(y, m + 1, 0), D = ohir.getDate();
  var faol = sanaOl(row[C.FAOL - 1]), ochir = sanaOl(row[C.OCHIR - 1]);
  var bosh0 = { summa: 0, toliq: 0, tarifToliq: 0, xizmatToliq: 0, ulush: 0, faol: false };
  if (faol && faol > ohir) { bosh0.izoh = 'hali ulanmagan'; return bosh0; }
  if (ochir && ochir < bosh) { bosh0.izoh = "o'chirilgan " + sanaMatn(ochir); return bosh0; }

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
  var davrlar = opt.toxtash || [];
  var hammaVaqt = opt.ushlanmasin === true && !davrlar.some(function (d) { return !d.gacha; });
  function toxtatilgan(kun) {
    if (hammaVaqt) return true;
    var sana = new Date(y, m, kun);
    return davrlar.some(function (d) { return d.dan <= sana && (!d.gacha || sana < d.gacha); });
  }
  var tarifToliq = 0, tarifSof = 0, faolKun = 0, sofKun = 0;
  for (var k = birinchiKun; k <= D; k++) {
    var n = narx(k) / D;
    tarifToliq += n; faolKun++;
    if (!toxtatilgan(k)) { tarifSof += n; sofKun++; }
  }
  var ulush = faolKun ? sofKun / faolKun : 0;
  var xizmatToliq = 0, xNomlar = [];
  (opt.xizmatlar || []).forEach(function (x) {
    var farq = (y - Number(x.boshOy.slice(0, 4))) * 12 + (m + 1 - Number(x.boshOy.slice(5, 7)));
    if (farq >= 0 && farq < (Number(x.oylar) || 1)) { xizmatToliq += Number(x.summa) || 0; xNomlar.push(x.xizmat + ' ' + x.summa); }
  });
  if (xNomlar.length) izoh.push('xizmat: ' + xNomlar.join(', '));
  t.forEach(function (x) {
    if (x.sana > bosh && x.sana <= ohir) {
      var kun = x.sana.getDate();
      izoh.push('tarif ' + sanaMatn(x.sana) + ' dan: ' + x.eski + ' → ' + x.yangi + ' (' + (kun - Math.max(birinchiKun, 1)) + '+' + (D - kun + 1) + '/' + D + ' kun)');
    }
  });
  if (sofKun < faolKun) izoh.push(sofKun === 0 ? 'USHLANMASIN (butun oy)' : 'USHLANMASIN: ' + (faolKun - sofKun) + ' kun hisoblanmadi');
  if (ochir && ochir <= ohir) izoh.push("o'chirilgan " + sanaMatn(ochir) + " (to'liq oy)");
  return {
    summa: yaxlit(tarifSof + xizmatToliq * ulush), toliq: yaxlit(tarifToliq + xizmatToliq),
    tarifToliq: yaxlit(tarifToliq), xizmatToliq: yaxlit(xizmatToliq), ulush: ulush, izoh: izoh.join('; '), faol: true
  };
}

/** Faktura varag'i qiymatlari (2D massiv) → {davr:'YYYY-MM', raqamlar:{raqam:{tarif, itogo, usl, fio}}} */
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
  var cR = col(/^MSISDN$/), cT = col(/ТАРИФ/), cF = col(/ФИО/), cI = col(/ИТОГО/), cU = col(/^УСЛУГИ/);
  if (cI < 0) throw new Error('ИТОГО ustuni topilmadi');
  function son(x) { return Number(String(x).replace(/\s/g, '').replace(',', '.')) || 0; }
  var res = {};
  for (var i = hRow + 1; i < v.length; i++) {
    var raqam = raqamNorm(v[i][cR]);
    if (!raqam) continue;
    var it = son(v[i][cI]), us = cU >= 0 ? son(v[i][cU]) : null;
    if (res[raqam]) { res[raqam].itogo += it; if (us !== null) res[raqam].usl += us; continue; }
    res[raqam] = { tarif: cT >= 0 ? String(v[i][cT]) : '', itogo: it, usl: us, fio: cF >= 0 ? String(v[i][cF]) : '' };
  }
  if (!davr) throw new Error('Hisob davri (Расчетный период) topilmadi');
  return { davr: davr, raqamlar: res };
}

/**
 * Fakturani har bir raqam bo'yicha bazadagi ma'lumot bilan solishtiradi (sof funksiya).
 * Tekshiriladi: tarif nomi, fakturadagi tarifning narxi ↔ bizning oylik to'lov,
 * fakturadagi oylik to'lov (Услуги) ↔ biz hisoblagan oylik (tarif + ro'yxatdagi xizmatlar),
 * fakturada yo'q / bazada yo'q raqamlar.
 * opt: { tarixRows, xizmatRows, narxlar: {TARIF_KALIT: narx}, internet }
 * → { qatorlar: [{raqam, fio, bazaTarif, fTarif, bizOylik, fOylik, farq, holat, muammo}], soni: {mos, farq} }
 */
function fakturaSolishtir(faktura, raqamlar, opt) {
  opt = opt || {};
  var P = faktura.davr, fR = faktura.raqamlar;
  var y = Number(P.slice(0, 4)), m = Number(P.slice(5, 7)) - 1;
  var bosh = new Date(y, m, 1), ohir = new Date(y, m + 1, 0);
  var tarix = {}, xizmat = {};
  (opt.tarixRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (k && s) (tarix[k] = tarix[k] || []).push({ sana: s, eskiTarif: r[2], eski: r[3], yangiTarif: r[4], yangi: r[5] });
  });
  (opt.xizmatRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[3]);
    if (!k || !s || !(Number(r[2]) > 0)) return;
    (xizmat[k] = xizmat[k] || []).push({ xizmat: String(r[1]), summa: Number(r[2]), oylar: Number(r[4]) || 1,
      boshOy: s.getFullYear() + '-' + (s.getMonth() < 9 ? '0' : '') + (s.getMonth() + 1) });
  });
  var narxlar = opt.narxlar || {};
  var out = [], bor = {};
  raqamlar.forEach(function (row) {
    var raqam = raqamNorm(row[C.RAQAM - 1]);
    if (!raqam || bor[raqam]) return;
    bor[raqam] = true;
    var fio = String(row[C.FIO - 1] || '').trim();
    var faol = sanaOl(row[C.FAOL - 1]), ochir = sanaOl(row[C.OCHIR - 1]);
    var fi = fR[raqam];
    var bazaTarif = String(row[C.TARIF - 1] || '');
    if ((faol && faol > ohir) || (ochir && ochir < bosh)) {
      if (fi) out.push({ raqam: raqam, fio: fio, bazaTarif: bazaTarif, fTarif: fi.tarif, bizOylik: 0, fOylik: fi.usl, farq: '',
        holat: '⚠️', muammo: ochir && ochir < bosh ? "Bazada o'chirilgan (" + sanaMatn(ochir) + "), lekin fakturada hali bor" : 'Bazada hali ulanmagan, lekin fakturada bor' });
      return;
    }
    var t = tarix[raqam] || [];
    var b = oylikBaza(row, t, P, { xizmatlar: xizmat[raqam] });
    if (!fi) {
      out.push({ raqam: raqam, fio: fio, bazaTarif: bazaTarif, fTarif: '', bizOylik: b.toliq, fOylik: '', farq: '', holat: '⚠️',
        muammo: oyNomi(P) + ' fakturasida yo\'q' });
      return;
    }
    var muammo = [];
    // 1) tarif nomi
    var oyIchidaOzgardi = t.some(function (x) { return x.sana > bosh && x.sana <= ohir; });
    if (fi.tarif && tarifKalit(fi.tarif) !== tarifKalit(bazaTarif))
      muammo.push('Tarif o\'zgargan: bazada "' + bazaTarif + '", fakturada "' + fi.tarif + '"');
    // 2) fakturadagi tarifning narxi ↔ bizning oylik to'lov
    var fNarx = narxlar[tarifKalit(fi.tarif)];
    var bizNarx = Number(row[C.SUMMA - 1]) || 0;
    if (fNarx !== undefined && Math.abs(fNarx - bizNarx) >= 1)
      muammo.push('Oylik to\'lov farqi: bazada ' + bizNarx + ', fakturadagi "' + fi.tarif + '" tarifi narxi ' + fNarx);
    // 3) fakturadagi oylik to'lov (Услуги) ↔ biz hisoblagan oylik
    var farq = '';
    var qisman = (faol && faol > bosh) || (ochir && ochir <= ohir) || oyIchidaOzgardi;
    if (fi.usl !== null && fi.usl !== undefined) {
      farq = yaxlit(fi.usl - b.toliq);
      if (Math.abs(farq) >= 1 && !(ochir && ochir <= ohir && farq < 0)) {
        if (farq > 0) {
          var tx = xizmatTaxmini(farq, opt.internet);
          muammo.push('Fakturada oylik to\'lov ' + farq + ' so\'m KO\'P (' + fi.usl + ' > ' + b.toliq + ')' +
            (tx ? ' — ehtimol xizmat: ' + tx : ' — tarif oshgan yoki xizmat qo\'shilgan'));
        } else {
          muammo.push('Fakturada oylik to\'lov ' + (-farq) + ' so\'m KAM (' + fi.usl + ' < ' + b.toliq + ')' +
            (qisman ? ' — oy ichida ulangan/o\'zgargan, kun bo\'yicha bo\'lishi mumkin' : ' — tarif arzonlashgan bo\'lishi mumkin'));
        }
      }
    }
    out.push({ raqam: raqam, fio: fio, bazaTarif: bazaTarif, fTarif: fi.tarif, bizOylik: b.toliq,
      fOylik: fi.usl === null || fi.usl === undefined ? '' : fi.usl, farq: farq,
      holat: muammo.length ? '⚠️' : '✅', muammo: muammo.length ? muammo.join('; ') : 'Mos' });
  });
  Object.keys(fR).forEach(function (r) {
    if (bor[r]) return;
    out.push({ raqam: r, fio: '', bazaTarif: '', fTarif: fR[r].tarif, bizOylik: '', fOylik: fR[r].usl === null ? '' : fR[r].usl, farq: '',
      holat: '⚠️', muammo: 'Bazada yo\'q — Raqamlar\'ga qo\'shildi, egasi aniqlanmagan' });
  });
  out.sort(function (a, b) { return (a.holat === b.holat ? 0 : a.holat === '⚠️' ? -1 : 1) || (a.fio || 'я').localeCompare(b.fio || 'я') || (a.raqam < b.raqam ? -1 : 1); });
  var mos = out.filter(function (x) { return x.holat === '✅'; }).length;
  return { qatorlar: out, soni: { mos: mos, farq: out.length - mos } };
}

/** Summa qaysi internet to'plam(lar)ga to'g'ri kelishini taxmin qiladi */
function xizmatTaxmini(summa, internet) {
  var L = (internet || []).filter(function (x) { return x[0] && Number(x[1]) > 0; });
  if (!L.length) return '';
  var aniq = L.filter(function (x) { return Math.abs(Number(x[1]) - summa) < 1; });
  if (aniq.length) return aniq.map(function (x) { return x[0]; }).join(' yoki ');
  for (var i = 0; i < L.length; i++) for (var j = i; j < L.length; j++)
    if (Math.abs(Number(L[i][1]) + Number(L[j][1]) - summa) < 1) return L[i][0] + ' + ' + L[j][0];
  return ''; // aniq mos kelmasa — taxmin qilinmaydi (mayda xizmatlar, kontent va h.k.)
}

/**
 * Asosiy hisob.
 * raqamlar: Raqamlar qatorlari; tarixRows: Tarif tarixi qatorlari; faktura: fakturaParse natijasi yoki null; oy: 'YYYY-MM'
 * opt: { xizmatRows, ushlRows, arxivRows (Ushlanma arxivi), internet: [[nom, narx]] }
 */
function hisobla(raqamlar, tarixRows, faktura, oy, opt) {
  opt = opt || {};
  var oldingi = oyQosh(oy, -1);
  var tarix = {}, xizmat = {}, toxtash = {}, arxivR = {}, arxivQ = {};
  tarixRows.forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (!k || !s) return;
    (tarix[k] = tarix[k] || []).push({ sana: s, eskiTarif: r[2], eski: r[3], yangiTarif: r[4], yangi: r[5] });
  });
  (opt.xizmatRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[3]);
    if (!k || !s || !(Number(r[2]) > 0)) return;
    (xizmat[k] = xizmat[k] || []).push({ xizmat: String(r[1]), summa: Number(r[2]), oylar: Number(r[4]) || 1,
      boshOy: s.getFullYear() + '-' + (s.getMonth() < 9 ? '0' : '') + (s.getMonth() + 1) });
  });
  (opt.ushlRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (!k || !s) return;
    (toxtash[k] = toxtash[k] || []).push({ dan: s, gacha: sanaOl(r[2]) });
  });
  (opt.arxivRows || []).forEach(function (r) {
    if (String(r[0]) !== oldingi) return;
    if (r[1] === 'raqam') arxivR[raqamNorm(r[2])] = { baza: Number(r[4]) || 0 };
    if (r[1] === 'qarz' && Number(r[7]) < 0) arxivQ[ismKalit(r[3])] = { fio: r[3], qarz: Number(r[7]) };
  });

  var fR = faktura ? faktura.raqamlar : {};
  var tafsilot = [], tekshiruv = [], xodim = {}, korilgan = {}, arxiv = [];
  var jami = { baza: 0, itogo: 0, bazaOld: 0, qosh: 0, tuz: 0, jami: 0 };
  var qoshimchaUstun = [], xizmatXabar = 0;

  raqamlar.forEach(function (row) {
    var raqam = raqamNorm(row[C.RAQAM - 1]);
    if (!raqam) { qoshimchaUstun.push(['']); return; }
    var fio = String(row[C.FIO - 1] || '').trim();
    var o = { xizmatlar: xizmat[raqam], toxtash: toxtash[raqam], ushlanmasin: row[C.USHLANMASIN - 1] === true };
    var t = tarix[raqam] || [];
    var b = oylikBaza(row, t, oy, o);
    var bo = oylikBaza(row, t, oldingi, o);
    var fi = korilgan[raqam] ? null : fR[raqam];
    var itogo = fi ? fi.itogo : 0;
    var qoshToliq = fi ? Math.max(0, yaxlit(itogo - bo.toliq)) : 0;
    var qosh = yaxlit(qoshToliq * (fi ? bo.ulush : 0));
    var tuz = arxivR[raqam] ? yaxlit(bo.summa - arxivR[raqam].baza) : 0;
    if (Math.abs(tuz) < 1) tuz = 0;
    if (korilgan[raqam]) tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Raqamlar varag\'ida takrorlangan', summa: '' });
    korilgan[raqam] = true;
    qoshimchaUstun.push([faktura ? qosh : '']);

    // 📶 fakturadagi xizmatlar (Услуги) ro'yxat bilan solishtiriladi
    if (fi && fi.usl !== null && fi.usl !== undefined && bo.faol) {
      var ortiq = yaxlit(fi.usl - bo.tarifToliq - bo.xizmatToliq);
      if (ortiq > 100 && bo.xizmatToliq === 0) {
        xizmatXabar++;
        var tx = xizmatTaxmini(ortiq, opt.internet);
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: '📶 Fakturada ' + ortiq + ' so\'m qo\'shimcha xizmat bor (Услуги ' + fi.usl +
          '), ro\'yxatga kiritilmagan' + (tx ? '. Ehtimol: ' + tx : '') + ' — "✏️ Tarif va xizmat" orqali kiriting', summa: ortiq });
      } else if (bo.xizmatToliq > 0 && fi.usl < bo.tarifToliq + bo.xizmatToliq / 2) {
        xizmatXabar++;
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: '📶 Ro\'yxatdagi xizmat (' + bo.xizmatToliq + ') fakturada ko\'rinmadi (Услуги ' + fi.usl + ')', summa: '' });
      }
    }

    if (!b.faol && !fi && !bo.faol && !tuz) return; // eski o'chirilgan, hisobga kirmaydi
    if (!fio) {
      tekshiruv.push({ raqam: raqam, fio: '', muammo: '🔔 ' + EGASI_YOQ + ' — hech kimdan ushlanmadi (bazaviy ' + b.summa +
        ', qo\'shimcha ' + qosh + ')', summa: yaxlit(b.summa + qosh) });
      return;
    }
    var izoh = [];
    if (b.izoh) izoh.push(b.izoh);
    if (fi && itogo - bo.toliq < -1 && !(sanaOl(row[C.OCHIR - 1]) && sanaOl(row[C.OCHIR - 1]) <= new Date(Number(oldingi.slice(0, 4)), Number(oldingi.slice(5, 7)), 0))) {
      izoh.push('faktura bazaviydan kam (' + yaxlit(itogo) + ')');
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Fakturada bazaviydan kam: ' + yaxlit(itogo) + ' < ' + bo.toliq +
        ' — tarif arzonlashgan bo\'lsa "✏️ Tarif va xizmat" orqali kiriting, keyingi oyda farq qaytariladi', summa: yaxlit(itogo - bo.toliq) });
    }
    if (tuz) izoh.push('o\'tgan oy tuzatishi: ' + (tuz > 0 ? '+' : '') + tuz + ' (ushlangan ' + arxivR[raqam].baza + ', aslida ' + bo.summa + ')');
    var jamiR = yaxlit(b.summa + qosh + tuz);
    var boshagan = sanaOl(row[C.BOSH - 1]);
    if (boshagan) izoh.push("xodim bo'shagan " + sanaMatn(boshagan));
    if (row[C.IZOH - 1]) izoh.push(String(row[C.IZOH - 1]));
    arxiv.push([oy, 'raqam', raqam, fio, b.summa, qosh, tuz, jamiR]);
    if (jamiR === 0 && b.summa === 0 && qosh === 0 && !fi) return;

    tafsilot.push({ raqam: raqam, fio: fio, tarif: row[C.TARIF - 1], baza: b.summa, itogo: fi ? yaxlit(itogo) : '',
      bazaOld: fi ? bo.toliq : '', qosh: qosh, tuz: tuz, jami: jamiR, izoh: izoh.join('; ') });
    jami.baza += b.summa; jami.qosh += qosh; jami.tuz += tuz; jami.itogo += fi ? itogo : 0; jami.bazaOld += fi ? bo.toliq : 0;

    var k = ismKalit(fio) || fio;
    var x = xodim[k] = xodim[k] || { fio: fio, raqamlar: [], baza: 0, qosh: 0, tuz: 0, jami: 0, izoh: [] };
    x.raqamlar.push(raqam); x.baza += b.summa; x.qosh += qosh; x.tuz += tuz; x.jami += jamiR;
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

  // O'tgan oydan qolgan xodim qarzi (xodim foydasiga) — shu oy ushlanmasidan ayiriladi
  Object.keys(arxivQ).forEach(function (k) {
    var x = xodim[k] = xodim[k] || { fio: arxivQ[k].fio, raqamlar: [], baza: 0, qosh: 0, tuz: 0, jami: 0, izoh: [] };
    x.oldQarz = arxivQ[k].qarz;
  });
  var jamiQarz = 0, jamiOldQarz = 0;
  var xodimlar = Object.keys(xodim).map(function (k) {
    var x = xodim[k];
    var oq = yaxlit(x.oldQarz || 0);
    var sof = yaxlit(x.jami + oq), qarz = 0;
    if (sof < 0) { qarz = sof; sof = 0; arxiv.push([oy, 'qarz', '', x.fio, 0, 0, 0, qarz]); }
    if (oq) x.izoh.push('o\'tgan oydan xodimga qarz: ' + oq);
    if (qarz) x.izoh.push('xodimga qarz keyingi oyga o\'tadi: ' + qarz);
    jamiQarz += qarz; jamiOldQarz += oq;
    return { fio: x.fio, raqamlar: x.raqamlar, baza: yaxlit(x.baza), qosh: yaxlit(x.qosh), tuz: yaxlit(x.tuz), oldQarz: oq,
      jami: sof, qarz: qarz, izoh: x.izoh.join('; ') };
  }).sort(function (a, b) { return a.fio.localeCompare(b.fio); });
  jami.jami = xodimlar.reduce(function (s, x) { return s + x.jami; }, 0);
  jami.qarz = jamiQarz; jami.oldQarz = jamiOldQarz;
  tafsilot.sort(function (a, b) { return a.fio.localeCompare(b.fio) || (a.raqam < b.raqam ? -1 : 1); });
  Object.keys(jami).forEach(function (k) { jami[k] = yaxlit(jami[k]); });
  return { tafsilot: tafsilot, xodimlar: xodimlar, tekshiruv: tekshiruv, jami: jami, qoshimchaUstun: qoshimchaUstun,
    arxiv: arxiv, xizmatXabar: xizmatXabar };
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


/**
 * O'RNATISH — yangi (bo'sh) Google Sheet'ga tizimni noldan o'rnatish
 * -------------------------------------------------------------------
 * Bu fayl Kod.gs bilan BIRGA bitta Apps Script loyihasiga qo'yiladi.
 * Menyu: 📱 Ucell hisob → 🧩 O'rnatish (yangi jadval)
 *
 * Nima qiladi:
 *   1. Barcha varaqlarni yaratadi (mavjud ma'lumotlarga TEGMAYDI)
 *   2. Tariflar ro'yxatini standart Ucell narxlari bilan to'ldiradi (bo'sh bo'lsa)
 *   3. Xodimlar bazasi havolalarini so'raydi (o'tkazib yuborish mumkin)
 *   4. Formatlar, ranglar, belgilash kataklari, kunlik avtomatik tekshiruvni sozlaydi
 *
 * Kodda hech qanday shaxsiy ma'lumot (raqam, ism, havola, email) yo'q —
 * hammasi o'rnatilgandan keyin jadvalning o'ziga kiritiladi.
 */

var STANDART_BAZALAR = [
  ['Ishchi-xizmatchilar (Kadrlar)', ''],
  ['Professor-o\'qituvchilar (PPS)', '']
];

// Funksiya — chunki Apps Script fayllarni ro'yxat tartibida yuklaydi va SH (Kod.gs) hali aniqlanmagan bo'lishi mumkin
function varaqTartibi_() { return [SH.BELL, SH.NUM, SH.HIST, SH.SERV, SH.USHL, SH.TARIFF, SH.INV, SH.BASE, SH.ARXIV]; }

var KERAKLI_KOD_VERSIYA = 5;

/** Kod.gs mavjud va O'rnatish.gs bilan bir xil versiyadami — aks holda tushunarli xabar */
function kodTekshir_() {
  if (typeof KOD_VERSIYA === 'undefined' || KOD_VERSIYA < KERAKLI_KOD_VERSIYA || typeof STANDART_TARIFLAR === 'undefined') {
    var xabar = '"Kod.gs" fayli eski yoki yo\'q.\n\nApps Script\'da Kod.gs ichini YANGI Kod.gs bilan to\'liq almashtiring, ' +
      'saqlang (💾) va qayta urinib ko\'ring. Kod.gs va O\'rnatish.gs doim birga yangilanishi kerak.';
    try { SpreadsheetApp.getUi().alert('⚠️ Kod.gs yangilanmagan', xabar, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
    throw new Error(xabar);
  }
}

function ornatish() {
  kodTekshir_();
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var javob = ui.alert('🧩 O\'rnatish',
    'Bu jadvalga Ucell ushlanma tizimi o\'rnatiladi:\n' +
    '• varaqlar: ' + varaqTartibi_().join(', ') + '\n' +
    '• standart tariflar, formatlar, kunlik avtomatik tekshiruv\n\n' +
    'Mavjud ma\'lumotlar o\'chirilmaydi. Davom etamizmi?', ui.ButtonSet.YES_NO);
  if (javob !== ui.Button.YES) return;

  // 1. Varaqlar (sarlavhalari bilan)
  varaqOlish_(ss, SH.NUM, NUM_HEADERS);
  varaqOlish_(ss, SH.HIST, HIST_HEADERS);
  varaqOlish_(ss, SH.TARIFF, ['Tarif', 'Oylik narx']);
  varaqOlish_(ss, SH.INV, INV_HEADERS);
  varaqOlish_(ss, SH.BASE, BASE_HEADERS);
  if (!ss.getSheetByName(SH.BELL)) ss.insertSheet(SH.BELL, 0);

  // 2. Standart tariflar
  var tar = ss.getSheetByName(SH.TARIFF);
  if (!tar.getRange('A2').getValue()) tar.getRange(2, 1, STANDART_TARIFLAR.length, 2).setValues(STANDART_TARIFLAR);

  // 3. Xodimlar bazasi qatorlari va havolalar
  var base = ss.getSheetByName(SH.BASE);
  if (base.getLastRow() < 2) base.getRange(2, 1, STANDART_BAZALAR.length, 2).setValues(STANDART_BAZALAR);
  var bv = base.getRange(2, 1, base.getLastRow() - 1, 2).getValues();
  for (var i = 0; i < bv.length; i++) {
    if (!bv[i][0] || bv[i][1]) continue;
    var p = ui.prompt('Xodimlar bazasi havolasi',
      '"' + bv[i][0] + '" bazasining Google Sheets havolasini qo\'ying.\n' +
      '(Hozir bo\'lmasa — bo\'sh qoldirib OK bosing, keyin "' + SH.BASE + '" varag\'iga yozasiz.)', ui.ButtonSet.OK_CANCEL);
    if (p.getSelectedButton() !== ui.Button.OK) break;
    var link = (p.getResponseText() || '').trim();
    if (link) base.getRange(i + 2, 2).setValue(link);
  }

  // 4. Bo'sh standart varaqni ("Лист1", "Sheet1", "Varaq1") olib tashlash
  ss.getSheets().forEach(function (sh) {
    if (varaqTartibi_().indexOf(sh.getName()) < 0 && /^(Лист|Sheet|Varaq|Лист )\s?\d+$/i.test(sh.getName()) &&
      sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  // 5. Varaqlar tartibi
  varaqTartibi_().forEach(function (nom, idx) {
    var sh = ss.getSheetByName(nom);
    if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(idx + 1); }
  });

  // 6. Formatlar, ranglar, kunlik trigger (Kod.gs → sozlash). Raqamlar bo'sh bo'lsa — xodimlarni ko'chirish taklif qilinadi
  sozlash();
}

/**
 * Boshqa fayldan raqamlar va egalarini (xodimlarni) ko'chiradi. Mavjud raqamlar takrorlanmaydi.
 * Manba boshqa "Ucell ushlanma" jadvali bo'lsa — qo'shimcha varaqlar ham to'liq ko'chiriladi.
 */
function raqamlarniImport() {
  kodTekshir_();
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var p = ui.prompt('📥 Raqamlar va xodimlarni ko\'chirish',
    'Manba fayl havolasini qo\'ying (Google Sheets yoki Drive\'dagi .xlsx):\n' +
    '• boshqa "Ucell ushlanma" jadvali — hammasi to\'liq ko\'chiriladi;\n' +
    '• oddiy ro\'yxat — "Nomer/Raqam", "Tarif", "FIO", (ixtiyoriy) "Summa", "Faollashtirilgan sana" ustunlari olinadi.',
    ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK || !p.getResponseText().trim()) return;

  var id = idAjrat_(p.getResponseText().trim());
  if (!id) { ui.alert('Havola noto\'g\'ri'); return; }
  if (id === ss.getId()) { ui.alert('Bu shu jadvalning o\'zi — boshqa fayl havolasini qo\'ying.'); return; }
  var file = DriveApp.getFileById(id);
  if (file.getMimeType() !== MimeType.GOOGLE_SHEETS) id = excelniOgir_(id, file.getName());
  var src = SpreadsheetApp.openById(id);

  var num = ss.getSheetByName(SH.NUM);
  var bor = {};
  if (num.getLastRow() > 1) num.getRange(2, C.RAQAM, num.getLastRow() - 1, 1).getValues()
    .forEach(function (r) { var k = raqamNorm(r[0]); if (k) bor[k] = true; });

  var tizim = src.getSheetByName(SH.NUM);
  var manbaVaraqlar = tizim ? [tizim] : src.getSheets();
  var jami = [], xabar = [];
  manbaVaraqlar.forEach(function (sh) {
    if (sh.getLastRow() < 2) return;
    var res = importQatorlari(sh.getDataRange().getValues(), bor, function (t) { return tarifNarxi_(ss, t); });
    if (res.topilmadi) return;
    jami = jami.concat(res.qatorlar);
    xabar.push(sh.getName() + ': ' + res.qatorlar.length + ' ta raqam' + (res.takror ? ' (' + res.takror + ' tasi allaqachon bor)' : ''));
  });
  if (!jami.length && !tizim) { ui.alert('Yangi raqam topilmadi.\n' + (xabar.join('\n') || 'Faylda "Nomer/Raqam" ustuni topilmadi.')); return; }

  if (jami.length) {
    var start = oxirgiRaqamQatori_(num) + 1;
    num.getRange(start, C.RAQAM, jami.length, 1).setNumberFormat('@');
    num.getRange(start, C.JSHSHIR, jami.length, 1).setNumberFormat('@');
    num.getRange(start, 1, jami.length, NUM_HEADERS.length).setValues(jami);
    num.getRange(start, C.USHLANMASIN, jami.length, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    num.getRange(start, C.SUMMA, jami.length, 1).setNumberFormat(PUL_FORMAT);
    num.getRange(start, C.QOSHIMCHA, jami.length, 1).setNumberFormat(PUL_FORMAT);
    num.getRange(start, C.FAOL, jami.length, 3).setNumberFormat(SANA_FORMAT);
  }

  if (tizim) {
    // Qo'shimcha varaqlar: shu jadvalda bo'sh bo'lsa — to'liq ko'chiriladi
    [[SH.HIST, HIST_HEADERS], [SH.SERV, SERV_HEADERS], [SH.USHL, USHL_HEADERS], [SH.ARXIV, ARXIV_HEADERS], [SH.INV, INV_HEADERS]]
      .forEach(function (x) {
        var m = src.getSheetByName(x[0]), d = ss.getSheetByName(x[0]) || varaqOlish_(ss, x[0], x[1]);
        if (!m || m.getLastRow() < 2) return;
        if (d.getLastRow() > 1) { xabar.push(x[0] + ': o\'tkazib yuborildi (bu jadvalda allaqachon ma\'lumot bor)'); return; }
        var v = m.getRange(2, 1, m.getLastRow() - 1, x[1].length).getValues();
        d.getRange(2, 1, v.length, 1).setNumberFormat('@');
        d.getRange(2, 1, v.length, x[1].length).setValues(v);
        xabar.push(x[0] + ': ' + v.length + ' ta qator');
      });
    // Tariflar va internet to'plamlari: yo'qlari qo'shiladi
    var mt = src.getSheetByName(SH.TARIFF), dt = ss.getSheetByName(SH.TARIFF);
    if (mt && mt.getLastRow() > 1 && dt) {
      var dv = dt.getLastRow() > 1 ? dt.getRange(2, 1, dt.getLastRow() - 1, 5).getValues() : [];
      var mv = mt.getRange(2, 1, mt.getLastRow() - 1, 5).getValues();
      [[0, 1], [3, 4]].forEach(function (u) {
        var bor2 = {}; dv.forEach(function (r) { if (r[u[0]]) bor2[tarifKalit(r[u[0]])] = true; });
        var qosh = mv.filter(function (r) { return r[u[0]] && !bor2[tarifKalit(r[u[0]])]; }).map(function (r) { return [r[u[0]], r[u[1]]]; });
        if (!qosh.length) return;
        var oxir = dv.filter(function (r) { return r[u[0]]; }).length + 2;
        dt.getRange(oxir, u[0] + 1, qosh.length, 2).setValues(qosh);
        xabar.push((u[0] ? 'Internet to\'plamlari' : 'Tariflar') + ': ' + qosh.length + ' ta qo\'shildi');
      });
    }
    // Xodimlar bazasi havolalari: bo'sh joylarga
    var mb = src.getSheetByName(SH.BASE), db = ss.getSheetByName(SH.BASE);
    if (mb && mb.getLastRow() > 1 && db) {
      var linklar = mb.getRange(2, 1, mb.getLastRow() - 1, 2).getValues().filter(function (r) { return r[1]; });
      var dbv = db.getLastRow() > 1 ? db.getRange(2, 1, db.getLastRow() - 1, 2).getValues() : [];
      var qoyildi = 0;
      linklar.forEach(function (l) {
        if (dbv.some(function (r) { return idAjrat_(r[1]) && idAjrat_(r[1]) === idAjrat_(l[1]); })) return;
        var bosh = -1;
        for (var i = 0; i < dbv.length; i++) if (!dbv[i][1]) { bosh = i; break; }
        if (bosh >= 0) { db.getRange(bosh + 2, 1, 1, 2).setValues([[dbv[bosh][0] || l[0], l[1]]]); dbv[bosh][1] = l[1]; }
        else { db.appendRow([l[0], l[1], '']); dbv.push([l[0], l[1]]); }
        qoyildi++;
      });
      if (qoyildi) xabar.push('Xodimlar bazasi havolalari: ' + qoyildi + ' ta');
    }
  }

  ogohlantirishniYangilash_(ss);
  ui.alert('✅ Ko\'chirildi: ' + jami.length + ' ta raqam (egalari bilan)\n' + xabar.join('\n') +
    '\n\nKeyingi qadam: 🔔 → Qayta tekshirish (egalari xodimlar bazasida tekshiriladi).');
}

/**
 * Import qilinadigan varaq qiymatlari → Raqamlar qatorlari (sof funksiya, test qilinadi).
 * bor: {raqam:true} — allaqachon bor raqamlar (o'zgartiriladi), narx: tarif → summa|null
 */
function importQatorlari(v, bor, narx) {
  var head = v.slice(0, 5).map(function (r) { return r.map(function (x) { return String(x).replace(/\s+/g, ' ').trim(); }); });
  var hR = sarlavhaTop_(head, /^(nomer|raqam|номер|msisdn|telefon|tel\.? raqam)/i);
  if (!hR) return { topilmadi: true, qatorlar: [] };
  // To'liq rejim: manba ham "Ucell ushlanma" jadvalining Raqamlar varag'i (ustun nomlari bir xil)
  var hq = head[hR.r].map(function (x) { return x.toLowerCase(); });
  var xarita = NUM_HEADERS.map(function (h) { return hq.indexOf(h.toLowerCase()); });
  if (xarita.filter(function (i) { return i >= 0; }).length >= 6) {
    var natija = [], takror0 = 0;
    for (var q = hR.r + 1; q < v.length; q++) {
      var rq = raqamNorm(v[q][hR.c]);
      if (!rq) continue;
      if (bor[rq]) { takror0++; continue; }
      bor[rq] = true;
      var qr = xarita.map(function (i) { return i >= 0 ? v[q][i] : ''; });
      qr[C.RAQAM - 1] = rq;
      qr[C.USHLANMASIN - 1] = qr[C.USHLANMASIN - 1] === true;
      qr[C.ISTISNO - 1] = qr[C.ISTISNO - 1] === true;
      if (qr[C.JSHSHIR - 1] !== '') qr[C.JSHSHIR - 1] = String(qr[C.JSHSHIR - 1]);
      natija.push(qr);
    }
    return { qatorlar: natija, takror: takror0, toliq: true };
  }
  function ust(re) {
    for (var c = 0; c < head[hR.r].length; c++) if (re.test(head[hR.r][c])) return c;
    return -1;
  }
  var cT = ust(/tarif|тариф/i), cF = ust(/^(fio|ф\.?и\.?о|f\.?i\.?sh|egasi|ism)/i),
    cS = ust(/^(summa|oylik to.?lov|сумма)/i), cA = ust(/faollash|ulangan|активац/i);
  var out = [], takror = 0;
  for (var r = hR.r + 1; r < v.length; r++) {
    var raqam = raqamNorm(v[r][hR.c]);
    if (!raqam) continue;
    if (bor[raqam]) { takror++; continue; }
    bor[raqam] = true;
    var tarif = cT >= 0 ? String(v[r][cT]).trim() : '';
    var summa = cS >= 0 && v[r][cS] !== '' ? Number(v[r][cS]) : (narx ? narx(tarif) : null);
    var row = new Array(NUM_HEADERS.length).fill('');
    row[C.RAQAM - 1] = raqam;
    row[C.FIO - 1] = cF >= 0 ? String(v[r][cF]).trim() : '';
    row[C.TARIF - 1] = tarif;
    row[C.SUMMA - 1] = summa === null || summa === undefined || isNaN(summa) ? '' : summa;
    row[C.FAOL - 1] = cA >= 0 ? (sanaOl(v[r][cA]) || '') : '';
    row[C.USHLANMASIN - 1] = false;
    row[C.ISTISNO - 1] = false;
    if (!row[C.FIO - 1]) row[C.BAZADA - 1] = EGASI_YOQ;
    if (row[C.SUMMA - 1] === '') row[C.IZOH - 1] = 'Tarif narxi Tariflar\'da yo\'q — oylik to\'lovni yozing';
    out.push(row);
  }
  return { qatorlar: out, takror: takror };
}

if (typeof module !== 'undefined') module.exports.importQatorlari = importQatorlari;
